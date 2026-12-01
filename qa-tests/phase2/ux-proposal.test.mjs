import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {fixture,syntheticPassword} from './fixture.mjs';
import {changeIndependentOwnerGrant} from '../../server/phase2-owner-capability.mjs';
import {productionRequestAllowed} from '../../server/production-runtime.mjs';
import {validateCms} from '../../server/cms.mjs';
import {cmsDefaults} from '../../server/cms-defaults.mjs';
const ownerConfig={phase2OwnerCapabilityCandidateEnabled:true,phase2OwnerCapabilityApprovalReference:'SYNTHETIC_OWNER_UX'};

function excludesFixtureValues(payload,values) {
 const serialized=JSON.stringify(payload);
 for(const value of values)assert.ok(!serialized.includes(value),'Unexpected private fixture value: '+value);
}

test('Anonymous booking contacts come only from the active published property; listings, login identities and bank details stay separate',async t=>{
 const f=await fixture();t.after(f.close);
 const [missing,villa]=f.villas;
 const published={operator:'Synthetic booking desk',phone:'0896102703',email:'villa-bookings@synthetic.invalid'};
 const draft={operator:'Unpublished operator',phone:'0896102704',email:'draft-bookings@synthetic.invalid'};
 const bank={name:'Synthetic private bank',holder:'Synthetic private account holder',number:'7123456789'};
 const user=f.users.merchant,profilePhone='0896102705';
 const login={userId:user.id,role:user.role,email:'login-only@synthetic.invalid',phone:'+66896102706'};
 const privateValues=[user.email,user.name,profilePhone,login.email,login.phone,bank.name,bank.holder,bank.number];
 const put=(key,record)=>f.db.prepare('INSERT INTO system_settings(key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key,JSON.stringify(record));
 await f.db.prepare('UPDATE users SET phone=? WHERE id=?').run(profilePhone,user.id);
 await put('public_otp_account:'+user.id,login);
 await f.db.prepare('UPDATE villas SET merchant=?,phone=?,email=?,bank_name=?,account_name=?,account_number=? WHERE id=?')
  .run(published.operator,published.phone,published.email,bank.name,bank.holder,bank.number,villa.id);
 await f.db.prepare("UPDATE villas SET merchant='',phone='',email='' WHERE id=?").run(missing.id);

 const checkPublished=async()=>{
  const result=await f.expect('/public/qr/'+villa.qr);
  assert.equal(result.viewerRole,'guest');
  assert.equal(result.valid,true);
  assert.equal(result.locked,true);
  assert.deepEqual(result.bookingContact,published);
  excludesFixtureValues(result,[...privateValues,...Object.values(draft)]);
  for(const key of ['accountNumber','accountName','bankName','phone','email'])assert.ok(!Object.hasOwn(result,key),key);
 };
 await checkPublished();
 const noContact=await f.expect('/public/qr/'+missing.qr);
 assert.equal(noContact.valid,true);
 assert.ok(!Object.hasOwn(noContact,'bookingContact'));
 excludesFixtureValues(noContact,privateValues);
 for(const listPath of ['/public/villas','/public/villas?view=selector']){
  const {villas}=await f.expect(listPath);
  assert.ok(villas.some(row=>row.id===villa.id),'The property must actually appear in '+listPath);
  for(const row of villas){
   for(const field of ['bookingContact','phone','email','accountNumber','accountName'])assert.ok(!Object.hasOwn(row,field),listPath+' '+field);
  }
  excludesFixtureValues(villas,[published.phone,published.email,...privateValues]);
 }

 // Managed publication must read the last approved snapshot even after the stored draft changes.
 const snapshotKey='villa_approved:'+villa.id;
 const snapshot=JSON.parse((await f.db.prepare('SELECT value FROM system_settings WHERE key=?').get(snapshotKey)).value);
 Object.assign(snapshot.villa,{merchant:published.operator,phone:published.phone,email:published.email,bank_name:bank.name,account_name:bank.holder,account_number:bank.number});
 await put(snapshotKey,snapshot);
 const grant={id:randomUUID(),scope:'VILLA',userId:villa.owner_id,villaId:villa.id,packageId:villa.package_id,environment:'SANDBOX',
  startsAt:new Date(f.now()-1000).toISOString(),endsAt:new Date(f.now()+86400000).toISOString()};
 await put('phase2:v1:grant:'+grant.id,grant);
 await put('phase2:v1:selection:'+villa.id,{grantId:grant.id,userId:villa.owner_id});
 await f.db.prepare('UPDATE villas SET merchant=?,phone=?,email=? WHERE id=?').run(draft.operator,draft.phone,draft.email,villa.id);
 await checkPublished();

 const qrFlag='villa_qr:'+villa.id;
 for(const qrStatus of ['INACTIVE','SUSPENDED']){
  await f.db.prepare('INSERT INTO system_settings(key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(qrFlag,qrStatus);
  const inactive=await f.expect('/public/qr/'+villa.qr);
  assert.equal(inactive.valid,false);
  assert.ok(!Object.hasOwn(inactive,'bookingContact'));
  excludesFixtureValues(inactive,[...Object.values(published),...Object.values(draft),...privateValues]);
 }
 await f.db.prepare("UPDATE villas SET status='pending' WHERE id=?").run(villa.id);
 const unpublished=await f.expect('/public/qr/'+villa.qr,undefined,undefined,404);
 excludesFixtureValues(unpublished,[...Object.values(published),...Object.values(draft),...privateValues]);
});

test('Only system configuration authority can change global booking-contact visibility; mixed or invalid writes do not change settings',async t=>{
 const f=await fixture(ownerConfig);t.after(f.close);
 const actor={...f.users.admin,token_hash:(await f.db.prepare('SELECT token_hash FROM sessions WHERE user_id=?').get(f.users.admin.id)).token_hash};
 await changeIndependentOwnerGrant(f.db,actor,f.config,{accountId:f.users.reviewer.id,slot:'dew',grantReference:'SYNTHETIC_BOOKING_SETTING',action:'grant'});
 const owner=f.sessions.reviewer;
 await f.expect('/phase2/owner-session',{},owner);
 const path='/admin/settings';
 const contacts=await Promise.all(f.villas.slice(0,2).map(async(v,index)=>{
  const contact={operator:'Synthetic reservation team '+index,phone:'089620270'+index,email:'reservation-'+index+'@synthetic.invalid'};
  await f.db.prepare('UPDATE villas SET merchant=?,phone=?,email=? WHERE id=?').run(contact.operator,contact.phone,contact.email,v.id);
  return {qr:v.qr,contact};
 }));
 const check=async visible=>{
  assert.equal((await f.expect(path,undefined,owner)).publicBookingContactsVisible,visible);
  for(const {qr,contact} of contacts){
   const result=await f.expect('/public/qr/'+qr);
   assert.equal(result.valid,true);
   if(visible)assert.deepEqual(result.bookingContact,contact);
   else{
    assert.ok(!Object.hasOwn(result,'bookingContact'));
    excludesFixtureValues(result,Object.values(contact));
   }
  }
 };
 const persisted=async()=>({
  settings:await f.db.prepare("SELECT key,value FROM system_settings WHERE key IN ('public_booking_contacts_visible','demo_mode','payment_verification_mode') ORDER BY key").all(),
  writes:await f.db.prepare("SELECT count(*)::int AS n FROM audits WHERE action='public-booking-contacts.visibility'").get(),
 });
 await check(true);
 const before=await persisted();
 await f.expect(path,{publicBookingContactsVisible:false},f.sessions.admin,403);
 assert.ok([401,403].includes((await f.request(path,{publicBookingContactsVisible:false})).status));
 for(const invalid of [{publicBookingContactsVisible:'false'},{publicBookingContactsVisible:null},
  {publicBookingContactsVisible:false,paymentVerificationMode:'MANUAL',demoMode:true}]){
  await f.expect(path,invalid,owner,400);
 }
 assert.deepEqual(await persisted(),before);
 await check(true);
 for(const visible of [false,true]){
  assert.equal((await f.expect(path,{publicBookingContactsVisible:visible},owner)).publicBookingContactsVisible,visible);
  await check(visible);
 }
});

test('Guest comparison returns only an outcome, protects inactive records and limits attempts',async t=>{
 const f=await fixture();t.after(f.close);
 const v=f.villas[0],num='1234567899',phone='0811111122';
 await f.db.prepare("UPDATE villas SET bank_name='Test bank',account_name='Test holder',account_number=?,phone=? WHERE id=?").run(num,phone,v.id);
 const check=(kind,value)=>f.request('/public/precheck',{qr:v.qr,kind,value});
 assert.deepEqual((await check('account',num)).body,{result:'MATCH'});
 assert.deepEqual((await check('account','1234567898')).body,{result:'MISMATCH'});
 assert.deepEqual((await check('phone','+66 811111122')).body,{result:'MATCH'});
 await f.db.prepare("UPDATE villas SET status='pending' WHERE id=?").run(v.id);
 assert.deepEqual((await check('account',num)).body,{result:'NO_DATA'});
 for(let i=4;i<10;i++)assert.equal((await check('account',num)).status,200);
 assert.equal((await check('account',num)).status,429);
 assert.equal((await f.db.prepare("SELECT count(*)::int AS n FROM system_settings WHERE key LIKE 'registry_precheck_result:%'").get()).n,0);
 assert.equal(productionRequestAllowed('POST','/api/public/precheck','PRELAUNCH',{}),false);
 assert.equal(productionRequestAllowed('POST','/api/public/precheck','PHASE1_PUBLIC',{adminOnly:true}),false);
});

test('Owner can issue and revoke staff invitations; acceptance binds to a verified mailbox and does not enable finance',async t=>{
 const f=await fixture(ownerConfig);t.after(f.close);
 const staff=f.users.admin,manager=f.users.reviewer,recipient=f.users.unverified;
 const actor={...staff,token_hash:(await f.db.prepare('SELECT token_hash FROM sessions WHERE user_id=?').get(staff.id)).token_hash};
 await changeIndependentOwnerGrant(f.db,actor,f.config,{accountId:manager.id,slot:'dew',grantReference:'UAT_OWNER',action:'grant'});
 await f.expect('/phase2/owner-session',{},f.sessions.reviewer);
 const adminPath='/admin/staff-invitations',userPath='/account/staff-invitations/accept';
 const create={action:'create',email:recipient.email};
 await f.expect(adminPath,create,f.sessions.admin,403);
 const cancelled=await f.expect(adminPath,create,f.sessions.reviewer);
 await f.expect(adminPath,{action:'revoke',id:cancelled.id},f.sessions.reviewer);
 await f.expect(userPath,{token:cancelled.token},f.sessions.unverified,400);
 const expired=await f.expect(adminPath,create,f.sessions.reviewer);
 const key='staff_invitation:'+expired.id;
 const record=JSON.parse((await f.db.prepare('SELECT value FROM system_settings WHERE key=?').get(key)).value);
 await f.db.prepare('UPDATE system_settings SET value=? WHERE key=?').run(JSON.stringify({...record,expiresAt:new Date(0).toISOString()}),key);
 assert.equal((await f.expect(adminPath,undefined,f.sessions.reviewer)).invitations.find(i=>i.id===expired.id).state,'EXPIRED');
 await f.expect(userPath,{token:expired.token},f.sessions.unverified,400);
 const first=await f.expect(adminPath,create,f.sessions.reviewer);
 const next=await f.expect(adminPath,create,f.sessions.reviewer);
 const list=await f.expect(adminPath,undefined,f.sessions.reviewer);
 assert(!JSON.stringify(list).includes(next.token));
 assert.equal(list.invitations.find(i=>i.id===first.id).state,'REVOKED');
 await f.expect(userPath,{token:first.token},f.sessions.unverified,400);
 await f.expect(userPath,{token:next.token},f.sessions.foreign,400);
 await f.expect(userPath,{token:next.token},f.sessions.unverified,403);
 await f.db.prepare('INSERT INTO system_settings(key,value) VALUES (?,?)').run('verified_email:'+recipient.id+':'+recipient.email,'{"method":"EMAIL_OTP"}');
 const accepted=await Promise.all([f.request(userPath,{token:next.token},f.sessions.unverified),f.request(userPath,{token:next.token},f.sessions.unverified)]);
 assert.deepEqual(accepted.map(r=>r.status).sort(),[200,400]);
 const login=await f.request('/auth/admin-login',{email:recipient.email,password:syntheticPassword});
 assert.equal(login.status,200);
 const reviewSession={cookie:login.cookie,csrf:login.body.csrf,role:'admin'};
 const villa=f.villas[0],slipId=randomUUID(),privateBank='TEST_ONLY_00112233';
 await f.db.prepare('UPDATE villas SET account_number=? WHERE id=?').run(privateBank,villa.id);
 await f.db.prepare('INSERT INTO documents(id,owner_id,name,mime,bytes) VALUES (?,?,?,?,?)').run(slipId,villa.owner_id,'document.pdf','application/pdf',Buffer.from('%PDF-SYNTHETIC'));
 await f.db.prepare("INSERT INTO invoices(id,villa_id,amount,months,status,proof_id,created,package_id) VALUES (?,?,1200,1,'submitted',?,?,?)").run(randomUUID(),villa.id,slipId,new Date().toISOString(),villa.package_id);
 const staffState=await f.expect('/state',undefined,reviewSession);
 assert(!JSON.stringify(staffState).includes(privateBank));assert(!JSON.stringify(staffState).includes(slipId));
 for(const path of ['/documents/'+slipId,'/admin/documents/'+slipId])await f.expect(path,undefined,reviewSession,403);
 const kyc=await fetch(f.base+'/api/admin/documents/'+villa.document_id,{headers:{Cookie:reviewSession.cookie}});
 assert.equal(kyc.status,200);await kyc.arrayBuffer();
 for(const path of ['/admin/payments','/admin/receiving-bank','/phase2/orders'])await f.expect(path,undefined,reviewSession,403);
 const money={action:'grant',accountId:recipient.id,capability:'FINANCE',reason:'Synthetic assignment'};
 await f.expect('/admin/access-roles',money,reviewSession,403);
 await f.expect('/admin/access-roles',money,f.sessions.reviewer);
 await f.expect('/phase2/orders',undefined,reviewSession);
 const slip=await fetch(f.base+'/api/admin/documents/'+slipId,{headers:{Cookie:reviewSession.cookie}});
 assert.equal(slip.status,200);await slip.arrayBuffer();
 await f.expect('/admin/access-roles',{...money,action:'revoke'},f.sessions.reviewer);
 await f.expect('/phase2/orders',undefined,reviewSession,403);
 await f.expect('/admin/documents/'+slipId,undefined,reviewSession,403);
});

test('Staff password sign-in issues a session only after one valid second factor',async t=>{
 const f=await fixture();t.after(f.close);
 let code,count=0;
 f.config.staffMfaRequired=true;
 f.config.adminPasswordSetupFrom='staff@synthetic.invalid';
 f.config.adminPasswordSetupTransport={sendMail:async message=>{assert.equal(message.to,f.users.admin.email);count++;code=message.text.match(/\d{6}/)[0];return {accepted:[message.to]};}};
 const creds={email:f.users.admin.email,password:syntheticPassword,context:'owner'};
 const challenge=await f.request('/auth/admin-login',creds);
 assert.equal(challenge.status,202);
 assert.equal(challenge.cookie,'');
 assert.equal(challenge.body.mfaRequired,true);
 const retry=await f.request('/auth/admin-login',creds);
 assert.equal(retry.body.challengeId,challenge.body.challengeId);assert.equal(count,1);
 const input={...creds,challengeId:challenge.body.challengeId,code};
 await f.expect('/auth/admin-login',{...input,code:code==='999999'?'888888':'999999'},undefined,401);
 await f.expect('/auth/admin-me',undefined,f.sessions.admin,401);
 await f.expect('/auth/admin-login',{...input,context:'admin'},undefined,401);
 const r=await f.request('/auth/admin-login',input);assert.equal(r.status,200);
 await f.expect('/auth/admin-me',undefined,{cookie:r.cookie,csrf:r.body.csrf,role:'admin'});
 await f.expect('/auth/admin-login',input,undefined,401);
});

test('CMS keeps optional company and author information absent on old releases and validates supplied facts',()=>{
 const draft=structuredClone(cmsDefaults);
 const legacy=validateCms(draft);
 assert(!legacy.site.registrationNumber);
 assert(!legacy.articles[0].publishedOn);
 Object.assign(draft.site,{legalName:'Synthetic Co',registrationNumber:'1234567890123',registeredAddress:'Local fixture',teamContact:'Test team'});
 Object.assign(draft.articles[0],{author:'Fixture author',publishedOn:'2024-02-29'});
 const validated=validateCms(draft);
 assert.equal(validated.site.registrationNumber,'1234567890123');
 assert.equal(validated.site.registeredAddress,'Local fixture');
 assert.equal(validated.articles[0].author,'Fixture author');
 assert.equal(validated.articles[0].publishedOn,'2024-02-29');
 draft.site.registrationNumber='12';
 assert.throws(()=>validateCms(draft),error=>error.status===400);
 draft.site.registrationNumber='';
 draft.articles[0].publishedOn='2026-02-29';
 assert.throws(()=>validateCms(draft),error=>error.status===400);
});
