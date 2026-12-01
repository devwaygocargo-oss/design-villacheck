import {disposablePostgres} from '../helpers/disposable-postgres.mjs';
import {rmSync,mkdirSync} from 'node:fs';
import {spawn} from 'node:child_process';
import {writeCurrentSourceManifest} from '../helpers/current-source-manifest.mjs';
const {dir,port,password,pg}=await disposablePostgres('vc-approval-');
let code=0;
try{
 await pg.initialise();await pg.start();mkdirSync('qa-evidence',{recursive:true});
 const env={PATH:process.env.PATH,HOME:process.env.HOME,TMPDIR:process.env.TMPDIR,APP_ENV:'test',TEST_DATABASE_URL:`postgresql://postgres:${password}@127.0.0.1:${port}/postgres`,NEXT_TELEMETRY_DISABLED:'1',SEED_PUBLIC_DEMO_DATA:'false',SEED_DEMO_ACCOUNTS:'false'};
 for(const key of ['DATABASE_URL','DIRECT_URL','VillaCheck_DATABASE_URL','SMTP_HOST','SMTP_FROM','SMTP_USER','SMTP_PASSWORD','SMTP_PORT','SMTP_SECURE','OTP_SECRET','GOOGLE_CLIENT_ID','GOOGLE_CLIENT_SECRET','LINE_CHANNEL_ID','LINE_CHANNEL_SECRET','FACEBOOK_APP_ID','FACEBOOK_APP_SECRET','THAIBULKSMS_API_KEY','THAIBULKSMS_API_SECRET','THAIBULKSMS_SENDER','THAIBULKSMS_OTP_KEY','THAIBULKSMS_OTP_SECRET','OMISE_TEST_SECRET_KEY','OMISE_TEST_PUBLIC_KEY','CRON_SECRET'])env[key]='';
 const run=args=>new Promise((resolve,reject)=>{const child=spawn(process.execPath,args,{env,stdio:'inherit'});child.once('exit',c=>resolve(c??1));child.once('error',reject);});
 code=(process.argv.includes('--browser-only')||process.argv.includes('--regression-only'))?0:await run(['--test','--test-reporter=tap','qa-tests/approval-hotfix/approval.test.mjs','qa-tests/approval-hotfix/disclosure.test.mjs']);
 if(code===0&&process.argv.includes('--regression')){
  env.VILLACHECK_SECURITY_SOURCE_MANIFEST=writeCurrentSourceManifest(dir+'/current-source.json');
  code=await run(['--test','--test-concurrency=2',...['qa-tests/closure/gap-closure.test.mjs','qa-tests/owner-decisions/registry.test.mjs','qa-tests/closure/privacy-requests.test.mjs','qa-tests/closure/session-expiration.test.mjs','qa-tests/closure/villa-drafts.test.mjs','qa-tests/closure/retained-cleanup-recovery.test.mjs','qa-tests/owner-decisions/future-review-policy.test.mjs','qa-tests/owner-decisions/capability.test.mjs','qa-tests/owner-decisions/delta.test.mjs','qa-tests/closure/auth-providers.test.mjs']]);
 }
 if(code===0&&(process.argv.includes('--browser')||process.argv.includes('--browser-only')))code=await run(['qa-tests/approval-hotfix/browser.mjs',...(process.argv.includes('--baseline')?['--baseline']:[])]);
 if(code===0&&process.argv.includes('--disclosure-browser'))code=await run(['qa-tests/approval-hotfix/disclosure-browser.mjs']);
 if(code===0&&process.argv.includes('--media-ux'))code=await run(['qa-tests/approval-hotfix/media-ux-browser.mjs']);
 if(code===0&&process.argv.includes('--fullstack'))code=await run(['qa-tests/approval-hotfix/fullstack.mjs']);
}finally{await pg.stop().catch(()=>{});rmSync(dir,{recursive:true,force:true});}
process.exit(Number(code));
