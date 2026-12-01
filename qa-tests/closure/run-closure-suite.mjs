// Disposable loopback PostgreSQL only; no .env files or remote connection values.
import {disposablePostgres} from '../helpers/disposable-postgres.mjs';
import {rmSync} from 'node:fs';
import {spawn} from 'node:child_process';
import {writeCurrentSourceManifest} from '../helpers/current-source-manifest.mjs';

export async function runClosure(server, browser=server) {
  const {dir,port,password,pg:db}=await disposablePostgres('vc-three-bugs-pg-');
  try{
    await db.initialise();await db.start();
    const env={PATH:process.env.PATH,HOME:process.env.HOME,TMPDIR:process.env.TMPDIR,APP_ENV:'test',TEST_DATABASE_URL:`postgresql://postgres:${password}@127.0.0.1:${port}/postgres`};
    for(const key of ['SMTP_HOST','SMTP_FROM','SMTP_USER','SMTP_PASSWORD','SMTP_PORT','SMTP_SECURE','OTP_SECRET','GOOGLE_CLIENT_ID','GOOGLE_CLIENT_SECRET','LINE_CHANNEL_ID','LINE_CHANNEL_SECRET','FACEBOOK_APP_ID','FACEBOOK_APP_SECRET','THAIBULKSMS_API_KEY','THAIBULKSMS_API_SECRET','THAIBULKSMS_SENDER','THAIBULKSMS_OTP_KEY','THAIBULKSMS_OTP_SECRET','THAIBULKSMS_EMAIL_OTP_TEMPLATE_ID','OMISE_TEST_SECRET_KEY','OMISE_TEST_PUBLIC_KEY','CRON_SECRET'])env[key]='';
    env.SEED_DEMO_ACCOUNTS='false';env.SEED_PUBLIC_DEMO_DATA='false';env.NEXT_TELEMETRY_DISABLED='1';
    env.VILLACHECK_SECURITY_SOURCE_MANIFEST=writeCurrentSourceManifest(dir+'/source.json');
    const tests=process.argv.includes('--browser') ? browser : server;
    const child=spawn(process.execPath,['--test','--test-concurrency=2',...tests],{env,stdio:'inherit'});
    const code=await new Promise((resolve,reject)=>{child.once('exit',code=>resolve(code??1));child.once('error',reject)});
    if(code)throw Error('Regression failure; inspect sanitized log');
  }finally{await db.stop().catch(()=>{});rmSync(dir,{recursive:true,force:true});}
}
