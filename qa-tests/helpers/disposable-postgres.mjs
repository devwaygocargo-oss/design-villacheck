import EmbeddedPostgres from 'embedded-postgres';
import {spawn,spawnSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {closeSync,existsSync,mkdtempSync,openSync,readFileSync,readdirSync,unlinkSync,writeFileSync} from 'node:fs';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {delimiter,isAbsolute,join} from 'node:path';

function installedWindowsBin() {
  const complete=dir=>['initdb.exe','pg_ctl.exe','postgres.exe'].every(name=>existsSync(join(dir,name)));
  const search=(process.env.PATH||'').split(delimiter).map(dir=>dir.replace(/^"|"$/g,'')).filter(isAbsolute);
  const fromPath=search.find(complete);
  if(fromPath)return fromPath;
  for(const root of new Set([process.env.ProgramW6432,process.env.ProgramFiles,process.env['ProgramFiles(x86)']].filter(Boolean))){
    const base=join(root,'PostgreSQL');
    let entries;
    try { entries=readdirSync(base,{withFileTypes:true}); } catch { continue; }
    const versions=entries.filter(entry=>entry.isDirectory()&&/^\d+(?:\.\d+)*$/.test(entry.name));
    versions.sort((a,b)=>b.name.localeCompare(a.name,'en',{numeric:true}));
    const bin=versions.map(version=>join(base,version.name,'bin')).find(complete);
    if(bin)return bin;
  }
}

function windowsCluster(bin,dir,port,password) {
  const dataDir=join(dir,'db'),serverLog=join(dir,'postgres.log'),toolLog=join(dir,'pg-tools.log');
  const pidFile=join(dataDir,'postmaster.pid'),stopArgs=['-D',dataDir,'-m','fast','-t','30','-w','stop'];
  const stopOnExit=()=>{
    if(existsSync(pidFile))spawnSync(join(bin,'pg_ctl.exe'),stopArgs,{stdio:'ignore',windowsHide:true,timeout:35000});
  };
  function run(tool,args) {
    // pg_ctl forks postgres. Log to a file so the server cannot hold the runner's pipes open.
    const fd=openSync(toolLog,'a');
    let child;
    try { child=spawn(join(bin,tool+'.exe'),args,{windowsHide:true,stdio:['ignore',fd,fd]}); }
    finally { closeSync(fd); }
    return new Promise((resolve,reject)=>{
      child.once('error',reject);
      child.once('exit',code=>{
        if(code===0){resolve();return;}
        const detail=readFileSync(toolLog,'utf8').trimEnd().split(/\r?\n/).slice(-8).join('\n');
        reject(new Error(tool+' exited with code '+code+'\n'+detail));
      });
    });
  }
  return {
    async initialise() {
      const pwfile=join(dir,'initdb-password');
      writeFileSync(pwfile,password+'\n',{flag:'wx',mode:0o600});
      try { await run('initdb',['-D',dataDir,'-U','postgres','--encoding=UTF8','--no-locale','--auth=scram-sha-256','--pwfile='+pwfile]); }
      finally { unlinkSync(pwfile); }
    },
    async start() {
      process.once('exit',stopOnExit);
      await run('pg_ctl',['-D',dataDir,'-l',serverLog,'-o','-h 127.0.0.1 -p '+port,'-t','30','-w','start']);
    },
    async stop() {
      if(existsSync(pidFile))await run('pg_ctl',stopArgs);
      process.removeListener('exit',stopOnExit);
    },
  };
}

export async function disposablePostgres(prefix) {
  const reserve=createServer();
  await new Promise((resolve,reject)=>reserve.once('error',reject).listen(0,'127.0.0.1',resolve));
  const port=reserve.address().port;
  await new Promise((resolve,reject)=>reserve.close(error=>error?reject(error):resolve()));
  const dir=mkdtempSync(join(tmpdir(),prefix));
  const password=randomBytes(24).toString('hex');
  // Installed Windows PostgreSQL handles UTF-8 initdb in non-ASCII user profiles.
  const bin=process.platform==='win32'?installedWindowsBin():null;
  const pg=bin?windowsCluster(bin,dir,port,password):new EmbeddedPostgres({
    databaseDir:join(dir,'db'),user:'postgres',password,port,persistent:false,
    initdbFlags:['--encoding=UTF8','--locale=C'],postgresFlags:['-h','127.0.0.1'],
    onLog:()=>{},onError:()=>{},
  });
  return {dir,pg,port,password};
}
