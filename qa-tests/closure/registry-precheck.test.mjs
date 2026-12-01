import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {createUser} from '../../server/database.mjs'
import {registryPrecheckApi} from '../../server/registry-precheck.mjs'
import {authorizeFixtureFinance} from '../phase2/finance-fixture.mjs'
import {registryPrecheckFixture,registeredAccount,merchantAccount,privatePhone,privateHolder} from './helpers/registry-precheck-fixture.mjs'
const proof=Buffer.from('%PDF-1.4\nSynthetic bank confirmation for automated tests only\n%%EOF'),file={name:'synthetic-bank-confirmation.pdf',type:'application/pdf',data:'data:application/pdf;base64,'+proof.toString('base64')}

async function loginStaff(f,user) {
 const credentials={email:user.email,password:'LocalPassword123',context:'admin'}
 const challenge=await f.expect('/auth/admin-login',credentials,undefined,202)
 assert.equal(challenge.body.mfaRequired,true)
 assert.equal(challenge.cookie,'')
 const message=f.sent.at(-1)
 assert.equal(message?.to,user.email)
 const code=message.text.match(/\b\d{6}\b/)?.[0]
 assert(code)
 const verified=await f.expect('/auth/admin-login',{...credentials,challengeId:challenge.body.challengeId,code})
 assert(verified.cookie)
 return {cookie:verified.cookie,csrf:verified.body.csrf}
}

test('registry precheck uses real records, independent bank evidence and protected optional comparison',async t=>{
 const f=await registryPrecheckFixture({staffMfaRequired:true});t.after(()=>f.close());
 const financeUser=await createUser(f.db,'registry-finance@synthetic.invalid','LocalPassword123','Synthetic finance reviewer','admin')
 await authorizeFixtureFinance(f.db,financeUser)
 const user=await f.login(f.other),admin=await loginStaff(f,f.admin),finance=await loginStaff(f,financeUser),merchant=await f.login(f.legacy),v=f.villas,bankPath='/admin/registry-bank-verification',detail=async(qr,actor=user)=>(await f.expect('/user/precheck/registry?qr='+qr,undefined,actor)).body
 const unchanged=await f.db.prepare('SELECT id,owner_id,phone,bank_name,account_name,account_number FROM villas ORDER BY id').all(),merchantBefore=(await f.db.prepare('SELECT value FROM system_settings WHERE key=?').get('merchant_receiving_bank:'+f.legacy.id)).value
 let record,view
 await t.test('authenticated explicit bilingual search returns bounded public suggestions and multiple matching properties',async()=>{
  await f.expect('/user/precheck/search?q=Starlight',undefined,null,401);await f.expect('/user/precheck/search?q=Starlight',undefined,merchant,403)
  for(const q of ['Starlight','แสงดาว']){const data=(await f.expect('/user/precheck/search?q='+encodeURIComponent(q),undefined,user)).body;assert.equal(data.properties.length,5);assert(data.properties.every(p=>p.name&&p.nameEn&&p.province&&p.photoUrl));for(const secret of [registeredAccount,merchantAccount,privatePhone,privateHolder,'PRIVATE DRAFT BANK'])assert(!JSON.stringify(data).includes(secret));assert(!data.properties.some(p=>[v.pending.id,v.suspended.id].includes(p.id)));assert.equal(data.selected,undefined)}
  assert.equal((await f.expect('/user/precheck/search?q=x',undefined,user)).body.properties.length,0)
  await f.expect('/user/precheck/search?q=Starlight&q=other',undefined,user,400);await f.expect('/user/precheck/search?q=Starlight&cursor=-1',undefined,user,400)
 })
 await t.test('authorized User sees the registered values, while public QR and the explicit private projection withhold full account and phone data',async()=>{
  view=await detail(v.sea.qr);assert.equal(view.available,true);assert.equal(view.property.merchantName,'Synthetic Registered Merchant');assert.equal(view.bank.bankName,'Synthetic Bank');assert.equal(view.bank.source,'PROPERTY');assert.equal(view.verification.status,'REGISTERED_NOT_INDEPENDENTLY_VERIFIED');assert.equal(view.verification.lastVerifiedAt,null);assert.equal(view.bank.accountNameDisclosure,'AUTHORIZED_FULL');assert.equal(view.guarantee,false)
  assert.equal(view.bank.accountName,privateHolder);assert.equal(view.bank.accountNumber,registeredAccount);assert.equal(view.bank.accountNumberDisclosure,'AUTHORIZED_FULL');assert.equal(view.contact.phone,privatePhone);assert.equal(view.contact.disclosure,'AUTHORIZED_FULL');
  for(const actor of [null,merchant,admin]){const denied=await f.expect('/user/precheck/registry?qr='+v.sea.qr,undefined,actor,actor?403:401);for(const secret of [registeredAccount,privatePhone])assert(!JSON.stringify(denied.body).includes(secret))}
  for(const actor of [null,user,merchant]){
   const publicQr=(await f.expect('/public/qr/'+v.sea.qr,undefined,actor)).body
   assert.equal(publicQr.locked,true)
   for(const secret of [registeredAccount,privatePhone,privateHolder])assert(!JSON.stringify(publicQr).includes(secret))
  }
  const path='/api/user/precheck/registry', url=new URL(path+'?qr='+v.sea.qr,f.base)
  const withheld=await registryPrecheckApi(f.db,f.other,{method:'GET'},path,url,undefined,undefined,{privateRegistryDetails:true})
  assert.equal(withheld.available,true)
  assert.equal(withheld.bank.source,'PROPERTY')
  assert.equal(withheld.bank.bankName,null)
  assert.equal(withheld.bank.accountName,null)
  assert.equal(withheld.bank.accountNumber,null)
  assert.equal(withheld.bank.hasAccountNumber,true)
  assert.equal(withheld.bank.accountNameDisclosure,'WITHHELD')
  assert.equal(withheld.bank.accountNumberDisclosure,'WITHHELD')
  assert.equal(withheld.contact.phone,null)
  assert.equal(withheld.contact.disclosure,'WITHHELD')
  for(const secret of [registeredAccount,merchantAccount,privatePhone,privateHolder,'evidenceId'])assert(!JSON.stringify(withheld).includes(secret))
  for(const secret of [merchantAccount,'reviewedBy','evidenceId'])assert(!JSON.stringify(view).includes(secret));assert(view.viewToken)
  const fallback=await detail(v.default.qr);assert.equal(fallback.bank.source,'MERCHANT');assert.equal(fallback.bank.bankName,'Merchant Default Bank');assert.equal(fallback.bank.accountNumber,merchantAccount);assert.equal(fallback.bank.accountNumberDisclosure,'AUTHORIZED_FULL');const partial=await detail(v.partial.qr);assert.equal(partial.bank.source,'PROPERTY');assert.equal(partial.bank.hasAccountNumber,false);assert.equal(partial.bank.accountName,null)
  const missing=await detail(v.missing.qr);assert.equal(missing.verification.status,'NO_REGISTERED_INFORMATION');assert.equal(missing.bank.bankName,null);assert.equal(missing.contact.phone,null)
  for(const [name,status]of [['pending','PENDING_VERIFICATION'],['suspended','SUSPENDED_UNAVAILABLE']]){const data=await detail(v[name].qr);assert.equal(data.verification.status,status);assert.equal(data.available,false);assert.equal(data.property,null);assert.equal(data.bank,null);assert.equal(data.contact,null);assert(!JSON.stringify(data).includes(privateHolder))}
 })
 await t.test('compares on backend without persisting input, rejects overwrites, CSRF and cross-user/stale views',async()=>{
  const endpoint='/user/precheck/compare',input={qr:v.sea.qr,viewToken:view.viewToken,account:registeredAccount}
  const compared=(await f.expect(endpoint,input,user)).body;assert.equal(compared.result,'MATCH');assert.match(compared.reference,/^RGC-/);const history=(await f.expect('/user/precheck/history',undefined,user)).body.history;assert(history.some(r=>r.reference===compared.reference&&r.result==='MATCH'));for(const secret of [registeredAccount,privatePhone,privateHolder])assert(!JSON.stringify(history).includes(secret));assert.equal((await f.expect(endpoint,{...input,account:'1111111111'},user)).body.result,'MISMATCH');assert.equal((await f.expect(endpoint,{...input,account:'135-791-3579'},user)).body.result,'MATCH')
  await f.expect(endpoint,input,{...user,csrf:'invalid'},403);await f.expect(endpoint,{...input,accountNumber:'9999999999'},user,400);await f.expect(endpoint,{...input,account:{value:registeredAccount}},user,400);await f.expect(endpoint,{...input,qr:v.garden.qr},user,409)
  const other=await createUser(f.db,'registry-other-user@synthetic.invalid','LocalPassword123','Another user','user'),otherSession=await f.login(other);await f.expect(endpoint,input,otherSession,409);assert.deepEqual((await f.expect('/user/precheck/history',undefined,otherSession)).body.history,[]);await f.expect('/user/precheck/history?userId='+other.id,undefined,user,400);for(const actor of [null,merchant,admin])await f.expect('/user/precheck/history',undefined,actor,actor?403:401)
  assert.equal((await f.db.prepare('SELECT COUNT(*) AS n FROM user_checks').get()).n,0);assert.equal((await f.db.prepare("SELECT COUNT(*) AS n FROM system_settings WHERE value LIKE '%1111111111%'").get()).n,0)
  const audits=await f.db.prepare("SELECT action,target_id FROM audits WHERE action LIKE 'registry.%'").all();assert(audits.some(a=>a.action==='registry.precheck.compare.match'));assert(!JSON.stringify(audits).includes(registeredAccount));assert(!JSON.stringify(audits).includes(privatePhone));assert(!JSON.stringify(audits).includes(privateHolder))
  assert.deepEqual(await f.db.prepare('SELECT id,owner_id,phone,bank_name,account_name,account_number FROM villas ORDER BY id').all(),unchanged);assert.equal((await f.db.prepare('SELECT value FROM system_settings WHERE key=?').get('merchant_receiving_bank:'+f.legacy.id)).value,merchantBefore)
 })
 await t.test('only Finance can review evidence; acceptance requires opening the actual file and completing all checks',async()=>{
  const upload={villaId:v.sea.id,action:'upload',revision:0,evidenceType:'BANK_CONFIRMATION',file}
  await f.expect(bankPath+'?villaId='+v.sea.id,undefined,user,403)
  await f.expect(bankPath+'?villaId='+v.sea.id,undefined,admin,403)
  await f.expect(bankPath,upload,merchant,403)
  await f.expect(bankPath,upload,admin,403)
  record=(await f.expect(bankPath,upload,finance)).body;assert.equal(record.verification.status,'PENDING_VERIFICATION');assert.equal((await detail(v.sea.qr)).verification.lastVerifiedAt,null)
  const accept={villaId:v.sea.id,action:'accept',revision:record.revision,bankMatched:true,accountHolderMatched:true,accountNumberMatched:true};await f.expect(bankPath,accept,finance,409)
  const path=record.record.evidenceUrl.replace('/api','');await f.expect(path,undefined,user,403);await f.expect(path.replace('/admin/documents/','/documents/'),undefined,merchant,404);await f.expect(path,undefined,admin,403);await f.expect(path,undefined,finance);await f.expect(bankPath,{...accept,bankMatched:false},finance,400)
  record=(await f.expect(bankPath,accept,finance)).body;assert.equal(record.verification.status,'VERIFIED');const projected=await detail(v.sea.qr);assert.equal(projected.verification.status,'VERIFIED');assert.equal(projected.verification.lastVerifiedAt,record.verification.lastVerifiedAt);assert.equal(projected.verification.method,'DOCUMENTARY_REVIEW');assert.equal(projected.guarantee,false);assert.equal(projected.bank.accountNumber,registeredAccount);assert.equal(projected.contact.phone,privatePhone);assert(!JSON.stringify(projected).includes('evidenceId'))
 })
 await t.test('account or source version changes invalidate verification and an open view; revocation and missing/changed proof cannot remain verified',async()=>{
  const old=await detail(v.sea.qr);await f.db.prepare('UPDATE villas SET account_number=? WHERE id=?').run('0000000000',v.sea.id);assert.equal((await detail(v.sea.qr)).verification.status,'REGISTERED_NOT_INDEPENDENTLY_VERIFIED');await f.expect('/user/precheck/compare',{qr:v.sea.qr,viewToken:old.viewToken,account:registeredAccount},user,409);await f.db.prepare('UPDATE villas SET account_number=? WHERE id=?').run(registeredAccount,v.sea.id)
  const evidenceId=record.record.evidenceUrl.match(/documents\/([^?]+)/)[1];await f.db.prepare('UPDATE documents SET bytes=? WHERE id=?').run(Buffer.from('%PDF-1.4 changed'),evidenceId);assert.equal((await detail(v.sea.qr)).verification.status,'REGISTERED_NOT_INDEPENDENTLY_VERIFIED');await f.db.prepare('UPDATE documents SET bytes=? WHERE id=?').run(proof,evidenceId)
  record=(await f.expect(bankPath,{villaId:v.sea.id,action:'revoke',revision:record.revision,reason:'Synthetic evidence review withdrawn'},finance)).body;assert.equal((await detail(v.sea.qr)).verification.status,'REGISTERED_NOT_INDEPENDENTLY_VERIFIED');assert.equal(record.verification.lastVerifiedAt,null)
 })
 await t.test('Production finite-expiry policy is identical for public QR and new registry/search endpoints',async()=>{
  const prod=await registryPrecheckFixture({appEnvironment:'production'});try{
   // The fixture stays loopback-only, but the Production policy rejects its usual synthetic account marker.
   for(const table of ['users','villas'])await prod.db.prepare(`UPDATE ${table} SET email=replace(email,'@synthetic.invalid','@local-qa.invalid')`).run()
   prod.other.email=prod.other.email.replace('@synthetic.invalid','@local-qa.invalid')
   const session=await prod.login(prod.other),villa=prod.villas.sea
   const activeQr=(await prod.expect('/public/qr/'+villa.qr)).body
   assert.equal(activeQr.valid,true)
   const activeRegistry=(await prod.expect('/user/precheck/registry?qr='+villa.qr,undefined,session)).body
   assert.equal(activeRegistry.available,true)
   await prod.db.prepare('UPDATE villas SET expires=NULL,payments=0 WHERE id=?').run(villa.id)
   const qr=(await prod.expect('/public/qr/'+villa.qr)).body,registry=(await prod.expect('/user/precheck/registry?qr='+villa.qr,undefined,session)).body
   assert.equal(qr.valid,false);assert.equal(registry.available,false);assert.equal(registry.verification.status,'SUSPENDED_UNAVAILABLE');assert.equal(registry.bank,null)
   const matches=(await prod.expect('/user/precheck/search?q=Starlight',undefined,session)).body.properties
   assert(!matches.some(v=>v.id===villa.id))
  }finally{await prod.close()}
 })
 await t.test('owner verification alone does not verify a bank; rate limits persist and legacy User/Merchant reads still work',async()=>{
  const separate=await detail(v.sea.qr);assert.equal(separate.propertyVerification.status,'VERIFIED');assert.equal(separate.verification.status,'REGISTERED_NOT_INDEPENDENTLY_VERIFIED')
  let ownerBank=(await f.expect(bankPath,{villaId:v.default.id,action:'upload',revision:0,evidenceType:'BANK_CONFIRMATION',file},finance)).body;await f.expect(ownerBank.record.evidenceUrl.replace('/api',''),undefined,finance);ownerBank=(await f.expect(bankPath,{villaId:v.default.id,action:'accept',revision:ownerBank.revision,bankMatched:true,accountHolderMatched:true,accountNumberMatched:true},finance)).body;assert.equal(ownerBank.verification.status,'VERIFIED');const bank=JSON.parse(merchantBefore);await f.db.prepare('UPDATE system_settings SET value=? WHERE key=?').run(JSON.stringify({...bank,revision:2}),'merchant_receiving_bank:'+f.legacy.id);assert.equal((await detail(v.default.qr)).verification.status,'REGISTERED_NOT_INDEPENDENTLY_VERIFIED')
  await f.expect('/user/summary',undefined,user);await f.expect('/user/checks',undefined,user);await f.expect('/merchant/profile',undefined,merchant)
  const limitingUser=await createUser(f.db,'registry-rate-user@synthetic.invalid','LocalPassword123','Rate fixture','user'),session=await f.login(limitingUser),data=await detail(v.sea.qr,session)
  for(let i=0;i<10;i++)await f.expect('/user/precheck/compare',{qr:v.sea.qr,viewToken:data.viewToken,account:'1111111111'},session)
  await f.expect('/user/precheck/compare',{qr:v.sea.qr,viewToken:data.viewToken,account:'1111111111'},session,429)
  const key=createHash('sha256').update(JSON.stringify(['registry-precheck','registry',limitingUser.id])).digest('hex');await f.db.prepare('INSERT INTO rate_limits(key,count,expires) VALUES (?,30,?) ON CONFLICT(key) DO UPDATE SET count=30,expires=excluded.expires').run(key,Date.now()+60000);await f.expect('/user/precheck/registry?qr='+v.sea.qr,undefined,session,429)
 })
})
