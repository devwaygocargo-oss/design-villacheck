import {disposablePostgres} from '../helpers/disposable-postgres.mjs';
import {rmSync,mkdirSync} from 'node:fs';
import {spawn} from 'node:child_process';
const {dir,port,password,pg}=await disposablePostgres('vc-p2-');
let code=0;
try{
 await pg.initialise();await pg.start();mkdirSync('qa-evidence',{recursive:true});
 const env={PATH:process.env.PATH,HOME:process.env.HOME,TMPDIR:process.env.TMPDIR,APP_ENV:'test',TEST_DATABASE_URL:`postgresql://postgres:${password}@127.0.0.1:${port}/postgres`,NEXT_TELEMETRY_DISABLED:'1',SEED_PUBLIC_DEMO_DATA:'false',SEED_DEMO_ACCOUNTS:'false'};
 for(const key of ['DATABASE_URL','DIRECT_URL','VillaCheck_DATABASE_URL','SMTP_HOST','SMTP_FROM','SMTP_USER','SMTP_PASSWORD','SMTP_PORT','SMTP_SECURE','OTP_SECRET','GOOGLE_CLIENT_ID','GOOGLE_CLIENT_SECRET','LINE_CHANNEL_ID','LINE_CHANNEL_SECRET','FACEBOOK_APP_ID','FACEBOOK_APP_SECRET','THAIBULKSMS_API_KEY','THAIBULKSMS_API_SECRET','THAIBULKSMS_SENDER','THAIBULKSMS_OTP_KEY','THAIBULKSMS_OTP_SECRET','OMISE_TEST_SECRET_KEY','OMISE_TEST_PUBLIC_KEY','CRON_SECRET'])env[key]='';
 const run=args=>new Promise((resolve,reject)=>{const child=spawn(process.execPath,args,{env,stdio:'inherit'});child.once('exit',c=>resolve(c??1));child.once('error',reject);});
 const properties=['qa-tests/phase2/*.property.test.mjs','qa-tests/phase2/owner-context-client.test.ts'];
 const regression=[
  'qa-tests/phase2/consolidated-business.test.mjs','qa-tests/phase2/grant-reads.test.mjs',
  'qa-tests/phase2/business-permissions.test.mjs','qa-tests/phase2/production-owner-three.test.mjs',
  'qa-tests/phase2/public-villa-facts.test.mjs','qa-tests/phase2/ux-proposal.test.mjs',
  'qa-tests/closure/contact-inquiries.test.mjs','qa-tests/closure/facebook-oauth.test.mjs',
 ];
 code=await run(['--import','tsx','--test','--test-concurrency=3',
  ...(process.argv.includes('--properties') ? properties : [...regression,...properties]),
 ]);
}finally{await pg.stop().catch(()=>{});rmSync(dir,{recursive:true,force:true});}
process.exit(Number(code));
