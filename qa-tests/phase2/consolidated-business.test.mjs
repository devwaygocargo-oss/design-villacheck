import {addFixtureFinance} from './finance-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {fixture,approvedTestBilling} from './fixture.mjs';
import {phase2Defaults,phase2Prices,validatePhase2Policy} from '../../server/phase2-policy.mjs';
import {monthlyQuote,assertPhase2OrderTerms,inclusiveSatang} from '../../server/phase2-finance.mjs';
import {permissionForRequest,businessPermissions} from '../../server/business-permissions.mjs';
import {publicPackageVideoAllowed} from '../../server/phase2-latest-decisions.mjs';
const DAY=86400000;
test('Cover lookup supports an approved snapshot after a draft edit and withdraws the original on expiry', async t => {
 const f=await setup(t);
 const villa=f.villas[1];
 async function copyCover(){
  const id=randomUUID();
  await f.db.prepare(`INSERT INTO documents(id,owner_id,name,mime,bytes)
   SELECT ?,owner_id,'villa-photo',mime,bytes FROM documents WHERE id=?`).run(id,villa.photo_url.split('/').at(-1));
  return '/api/public/villa-photo/'+id;
 }
 const approvedPhoto=await copyCover();
 const draftPhoto=await copyCover();
 const snapshotKey='villa_approved:'+villa.id;
 const snapshot=JSON.parse((await f.db.prepare('SELECT value FROM system_settings WHERE key=?').get(snapshotKey)).value);
 snapshot.villa.photo_url=approvedPhoto;
 // The draft URL appearing elsewhere in the snapshot does not make it a published cover.
 snapshot.media.push({url:draftPhoto});
 await f.db.prepare('UPDATE system_settings SET value=? WHERE key=?').run(JSON.stringify(snapshot).replaceAll('/','\\/'),snapshotKey);
 await f.db.prepare('UPDATE villas SET photo_url=? WHERE id=?').run(draftPhoto,villa.id);
 const order=await activate(f,villa);
 async function getCover(path,headers={}){
  const r=await fetch(f.base+path,{headers});
  await r.arrayBuffer();
  return r;
 }
 const response=await getCover(approvedPhoto);
 assert.equal(response.status,200);
 assert.equal(response.headers.get('cache-control'),'private, no-store');
 assert.equal((await getCover(draftPhoto)).status,404);
 assert.equal((await getCover(draftPhoto,{Cookie:f.sessions.foreign.cookie})).status,404);
 assert.equal((await getCover(draftPhoto,{Cookie:f.sessions.merchant.cookie})).status,200);
 const entitlement=await grant(f,order);
 f.advance(Date.parse(entitlement.endsAt)-f.now());
 assert.equal((await getCover(approvedPhoto)).status,404);
});

test('Listing four legacy villas in one batch uses no more reads than listing one', async t => {
 const f=await fixture();
 t.after(f.close);
 const prepare=f.db.prepare.bind(f.db);
 let reads=0;
 f.db.prepare=sql=>{
  const statement=prepare(sql);
  for(const method of ['get','all']){
   const execute=statement[method];
   statement[method]=(...args)=>{reads++;return execute(...args);};
  }
  return statement;
 };
 const list=async expectedCount=>{
  reads=0;
  const response=await f.expect('/public/villas');
  assert.equal(response.villas.length,expectedCount);
  return reads;
 };
 await f.db.prepare("UPDATE villas SET status='pending' WHERE id<>?").run(f.villas[0].id);
 const one=await list(1);
 await f.db.prepare("UPDATE villas SET status='approved'").run();
 const four=await list(4);
 assert(four<=one,`Listing grew from ${one} to ${four} database reads`);
});

test('Directory limit counts visible province matches across tied creation times and refreshes membership on the next request', async t => {
 const f = await fixture();
 t.after(f.close);
 const [expired, suspended, elsewhere, match] = await f.db.prepare(
  'SELECT id FROM villas ORDER BY created DESC,id DESC'
 ).all();
 await f.db.prepare('UPDATE villas SET expires=? WHERE id=?').run(new Date(f.now()).toISOString(),expired.id);
 await f.db.prepare('INSERT INTO system_settings(key,value) VALUES (?,?)').run('villa_qr:'+suspended.id,'SUSPENDED');
 await f.db.prepare('UPDATE villas SET province=? WHERE id=?').run('เชียงใหม่',elsewhere.id);
 const path='/public/villas?province='+encodeURIComponent('ภูเก็ต');
 const list=async url=>(await f.expect(url)).villas;
 const all=await list(path);
 assert.deepEqual(all.map(v=>v.id),[match.id]);
 assert.deepEqual(await list(path+'&limit=1'),all);
 await f.db.prepare('DELETE FROM system_settings WHERE key=?').run('villa_qr:'+suspended.id);
 assert.deepEqual((await list(path+'&limit=1')).map(v=>v.id),[suspended.id]);
 assert.deepEqual((await list(path)).map(v=>v.id),[suspended.id,match.id]);
});

test('Directory filters the approved snapshot and validates the selected order on every request', async t => {
 const f=await setup(t);
 const v=f.villas[1];
 const approved=await activate(f,v);
 await f.db.prepare('UPDATE villas SET province=? WHERE id=?').run('เชียงใหม่',v.id);
 const snapshotKey='villa_approved:'+v.id;
 const current=await f.db.prepare('SELECT value FROM system_settings WHERE key=?').get(snapshotKey);
 const escapedProvince=[...v.province].map(c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0')).join('');
 await f.db.prepare('UPDATE system_settings SET value=? WHERE key=?').run(current.value.replaceAll(v.province,escapedProvince),snapshotKey);
 const query=province=>'/public/villas?province='+encodeURIComponent(province);
 assert((await f.expect(query(v.province))).villas.some(item=>item.id===v.id));
 assert(!(await f.expect(query('เชียงใหม่'))).villas.some(item=>item.id===v.id));
 const key='phase2:v1:order:'+approved.id;
 const row=await f.db.prepare('SELECT value FROM system_settings WHERE key=?').get(key);
 const differentOwner={...JSON.parse(row.value),userId:f.users.foreign.id};
 await f.db.prepare('UPDATE system_settings SET value=? WHERE key=?').run(JSON.stringify(differentOwner),key);
 assert(!(await f.expect('/public/villas')).villas.some(item=>item.id===v.id));
 await f.db.prepare('UPDATE system_settings SET value=? WHERE key=?').run(row.value,key);
 assert((await f.expect('/public/villas')).villas.some(item=>item.id===v.id));
});

async function setup(t){const f=await fixture();t.after(f.close);await addFixtureFinance(f);await f.setPolicy({...approvedTestBilling,vatBasisPoints:700,vatMode:'EXCLUSIVE',paidStartRule:'COMPANY_APPROVAL'});return f;}
const decide=(f,o,decision='APPROVED',session=f.sessions.finance)=>f.request('/phase2/company-decisions',{orderId:o.id,revision:o.companyRevision,decision,reason:'Synthetic authorized company review'},session);
async function activate(f,v,plan='starter'){const {order}=await f.buy(v,plan);const paid=(await f.settle(order,'succeeded')).order;const r=await decide(f,paid);assert.equal(r.status,200,JSON.stringify(r.body));return r.body.order;}
async function grant(f,o){return JSON.parse((await f.db.prepare('SELECT value FROM system_settings WHERE key=?').get('phase2:v1:grant:'+o.grantId)).value);}
test('Approved terms:30 days/company approval/exclusive VAT; reject conflicting policy; keep old monetary snapshots valid',()=>{const p={...phase2Defaults,...approvedTestBilling,vatMode:'EXCLUSIVE',paidStartRule:'COMPANY_APPROVAL',vatBasisPoints:700};const q=monthlyQuote('basic',phase2Prices,p);assert.equal(q.netSatang,99000);assert.equal(q.totalSatang,105930);assert.equal(q.billingDays,30);assert.equal(q.companyApprovalRequired,true);assertPhase2OrderTerms(q);for(const change of [{vatMode:'INCLUSIVE'},{billingDays:31},{paidStartRule:'AFTER_TRIAL_OR_SETTLEMENT'},{premiumChannels:['instagram']}])assert.throws(()=>validatePhase2Policy({...p,...change,approvalReference:'CONSOLIDATED_GAME_20261123'}));const old={...q,termsVersion:undefined,vatMode:'INCLUSIVE',...inclusiveSatang(99000,700,'HALF_UP')};assertPhase2OrderTerms(old);assert.throws(()=>monthlyQuote('basic',phase2Prices,{...p,vatBasisPoints:null}));});
test('Payment verification alone cannot grant; Admin company approval starts exactly30 days immediately despite trial; duplicate is idempotent',async t=>{const f=await setup(t),v=f.villas[1];await f.expect('/phase2/trial',{villaId:v.id},f.sessions.admin);const {order}=await f.buy(v,'premium');const paid=(await f.settle(order,'succeeded')).order;assert.equal(paid.grantId,null);assert.equal(paid.companyStatus,'PENDING_REVIEW');f.advance(DAY);const at=f.now(),approved=await decide(f,paid);assert.equal(approved.status,200);const o=approved.body.order,g=await grant(f,o);assert.equal(Date.parse(g.startsAt),at);assert.equal(Date.parse(g.endsAt)-at,30*DAY);assert.equal(g.billingStartsAt,g.startsAt);const retry=await decide(f,paid);assert.equal(retry.body.duplicate,true);assert.equal(retry.body.order.grantId,o.grantId);const a=(await f.db.prepare("SELECT value FROM system_settings WHERE key LIKE 'decision_audit:%'").all()).map(x=>JSON.parse(x.value)).find(x=>x.resourceType==='PACKAGE_COMPANY_APPROVAL');assert.equal(a.actorId,f.users.finance.id);assert.equal(a.targetId,o.id);assert.equal(a.result,'APPROVED');assert(a.at&&a.action);});
test('Company decision rejects unpaid, merchant, foreign account, forged fields, CSRF and conflicting revision; rejection never grants',async t=>{const f=await setup(t),{order}=await f.buy(f.villas[0],'basic');assert.equal((await decide(f,order)).status,409);for(const s of [f.sessions.merchant,f.sessions.foreign])assert.equal((await decide(f,order,'APPROVED',s)).status,403);assert.equal((await f.request('/phase2/company-decisions',{orderId:order.id,decision:'APPROVED',revision:0,reason:'synthetic',approvedAt:new Date().toISOString()},f.sessions.finance)).status,400);const bad={...f.sessions.finance,csrf:'INVALID'};assert.equal((await decide(f,order,'REJECTED',bad)).status,403);const rejected=await decide(f,order,'REJECTED');assert.equal(rejected.status,200);assert.equal(rejected.body.order.grantId,null);assert.equal((await decide(f,order)).status,409);});
test('Expiry blocks current QR, alias, lists, detail and media for guests; pending renewal cannot restore; company approval restores same QR',async t=>{const f=await setup(t),v=f.villas[1],o=await activate(f,v),g=await grant(f,o),alias='VC-'+randomUUID();await f.db.prepare('INSERT INTO system_settings(key,value) VALUES (?,?)').run('qr_alias:'+alias,JSON.stringify({villaId:v.id}));f.advance(Date.parse(g.endsAt)-f.now());for(const qr of [v.qr,alias])await f.expect('/public/qr/'+qr,undefined,undefined,404);assert(!(await f.expect('/public/villas')).villas.some(x=>x.id===v.id));assert.equal((await f.expect('/phase2/public?villaId='+v.id)).qr,null);await f.expect('/public/property-media?qr='+v.qr,undefined,undefined,404);await f.expect('/public/property-media-file/'+v.photo_url.split('/').at(-1),undefined,undefined,404);const {order}=await f.buy(v,'basic');const paid=(await f.settle(order,'succeeded')).order;await f.expect('/public/qr/'+v.qr,undefined,undefined,404);assert.equal((await decide(f,paid)).status,200);assert.equal((await f.expect('/public/qr/'+v.qr)).qr,v.qr);assert.equal((await f.db.prepare('SELECT qr FROM villas WHERE id=?').get(v.id)).qr,v.qr);});
test('Expired shared trial and invalid selection cannot fall back to legacy Villa expiry or another grant',async t=>{const f=await setup(t),v=f.villas[0];const {trial}=await f.expect('/phase2/trial',{villaId:v.id},f.sessions.admin);f.advance(Date.parse(trial.endsAt)-f.now());await f.expect('/public/qr/'+v.qr,undefined,undefined,404);await f.db.prepare('INSERT INTO system_settings(key,value) VALUES (?,?)').run('phase2:v1:selection:'+v.id,JSON.stringify({userId:v.owner_id,grantId:'missing'}));await f.expect('/public/qr/'+v.qr,undefined,undefined,404);});
test('Downgrade blocks public video bytes and metadata without deleting files; current no-video package governs backend',async t=>{const f=await setup(t),v=f.villas[1];await activate(f,v,'starter');assert.equal(await publicPackageVideoAllowed(f.db,v,f.config),true);const id=randomUUID(),url='/api/public/property-media-file/'+id,bytes=Buffer.from('SYNTHETIC_VIDEO_BYTES');await f.db.prepare('INSERT INTO documents VALUES (?,?,?,?,?)').run(id,v.owner_id,'property-media','video/mp4',bytes);const record={id,villaId:v.id,url,kind:'video',reviewedAt:new Date(f.now()).toISOString()};await f.db.prepare('INSERT INTO system_settings(key,value) VALUES (?,?)').run('property_media:'+v.id+':'+id,JSON.stringify(record));const snapshot=JSON.parse((await f.db.prepare('SELECT value FROM system_settings WHERE key=?').get('villa_approved:'+v.id)).value);snapshot.media.push(record);await f.db.prepare('UPDATE system_settings SET value=? WHERE key=?').run(JSON.stringify(snapshot),'villa_approved:'+v.id);await activate(f,v,'basic');assert.equal(await publicPackageVideoAllowed(f.db,v,f.config),false);await f.expect('/public/property-media-file/'+id,undefined,undefined,404);assert(!(await f.expect('/public/property-media?qr='+v.qr)).media.some(x=>x.id===id));assert.deepEqual((await f.db.prepare('SELECT bytes FROM documents WHERE id=?').get(id)).bytes,bytes);});
test('Document staff cannot change package entitlements; finance staff can review and update them',async t=>{const f=await setup(t);const access=await businessPermissions(f.db,f.users.admin,f.config);assert(!access.permissions.includes('entitlements.manage'));for(const path of ['/api/admin/receiving-bank','/api/admin/packages/basic','/api/admin/settings','/api/admin/access-roles','/api/admin/payment-gateway'])assert(!access.permissions.includes(permissionForRequest('POST',path,f.users.admin)));assert.equal(permissionForRequest('POST','/api/admin/package-entitlements/basic'),'entitlements.manage');await f.expect('/admin/package-entitlements/basic',undefined,f.sessions.admin,403);const current=await f.expect('/admin/package-entitlements/basic',undefined,f.sessions.finance);await f.expect('/admin/package-entitlements/basic',{revision:current.revision,reviewModerationRequired:true,guarantee:null},f.sessions.finance);});
test('Facebook only for company promotion; merchant cannot select homepage banner and company social writes are audited',async t=>{const f=await setup(t),v=f.villas[2];await activate(f,v,'pro');const social={villaId:v.id,source:'PACKAGE',kind:'image',channel:'instagram',month:new Date(f.now()).toISOString().slice(0,7),status:'scheduled'};assert.equal((await f.request('/phase2/social',social,f.sessions.admin)).status,400);social.channel='facebook';assert.equal((await f.request('/phase2/social',social,f.sessions.admin)).status,200);assert.equal((await f.request('/phase2/social',social,f.sessions.merchant)).status,403);const promotion={villaId:v.id,placement:'home',source:'TEAM',startsAt:new Date(f.now()).toISOString(),endsAt:new Date(f.now()+DAY).toISOString(),approved:true};assert.equal((await f.request('/phase2/promotions',promotion,f.sessions.merchant)).status,403);assert.equal((await f.request('/phase2/promotions',promotion,f.sessions.admin)).status,200);});
test('Renewal/switch has no carryover or historical rewrite; seven-day reminder is single and tied to new approval expiry',async t=>{const f=await setup(t),v=f.villas[1],old=await activate(f,v,'starter'),before=await grant(f,old);f.advance(DAY);const now=f.now(),o=await activate(f,v,'premium'),g=await grant(f,o);assert.equal(Date.parse(g.startsAt),now);assert.equal(Date.parse(g.endsAt),now+30*DAY);assert.deepEqual(await grant(f,old),before);assert.equal(g.switchingPolicy.unusedDaysCarryover,0);assert.equal(g.switchingPolicy.balanceCarryoverSatang,0);f.advance(23*DAY);const first=await f.expect('/phase2/notices',{action:'generate'},f.sessions.admin),second=await f.expect('/phase2/notices',{action:'generate'},f.sessions.admin);assert.equal(first.created.filter(n=>n.grantId===g.id).length,1);assert.equal(second.created.length,0);const notices=(await f.db.prepare("SELECT value FROM system_settings WHERE key LIKE 'phase2:v1:notice:%'").all()).map(x=>JSON.parse(x.value)).filter(x=>x.grantId===g.id);assert.equal(notices.length,1);assert.equal(notices[0].offsetDays,7);assert.equal(Date.parse(notices[0].scheduledFor),Date.parse(g.endsAt)-7*DAY);});
test('Explicit Finance price configuration affects new catalog/quotes only; Admin cannot edit price; original media table capabilities retained',async t=>{const f=await setup(t);f.config.phase2OwnerCapabilityCandidateEnabled=true;f.config.phase2OwnerCapabilityApprovalReference='SYNTHETIC_PERMISSION_MODEL_NOT_APPROVAL';const {changeIndependentOwnerGrant}=await import('../../server/phase2-owner-capability.mjs');const actor={...f.users.admin,token_hash:(await f.db.prepare('SELECT token_hash FROM sessions WHERE user_id=? AND expires>?').get(f.users.admin.id,Date.now())).token_hash};await changeIndependentOwnerGrant(f.db,actor,f.config,{accountId:f.users.reviewer.id,slot:'dew',grantReference:'SYNTHETIC_LOCAL_PERMISSION_TEST',action:'grant'});await f.expect('/phase2/owner-session',{},f.sessions.reviewer);const {order}=await f.buy(f.villas[0],'basic');assert.equal((await f.request('/admin/packages/basic',{price:1090},f.sessions.admin)).status,403);await f.expect('/admin/packages/basic',{price:1090},f.sessions.reviewer,403);await f.expect('/admin/packages/basic',{price:1090},f.sessions.finance);const catalog=await f.expect('/phase2/catalog',undefined,f.sessions.merchant);assert.equal(catalog.packages.find(x=>x.id==='basic').amountSatang,109000);assert.equal(catalog.packages.find(x=>x.id==='basic').capabilities.video,false);for(const id of ['starter','pro','premium'])assert.equal(catalog.packages.find(x=>x.id===id).capabilities.video,true);const {order:newOrder}=await f.buy(f.villas[0],'basic');assert.equal(newOrder.netSatang,109000);const stored=JSON.parse((await f.db.prepare('SELECT value FROM system_settings WHERE key=?').get('phase2:v1:order:'+order.id)).value);assert.equal(stored.netSatang,99000);const paid=(await f.settle(newOrder,'succeeded')).order;const approved=await decide(f,paid,'APPROVED',f.sessions.finance);assert.equal(approved.status,200);const audits=(await f.db.prepare("SELECT value FROM system_settings WHERE key LIKE 'decision_audit:%'").all()).map(x=>JSON.parse(x.value));assert(audits.some(x=>x.targetId===paid.id&&x.actorId===f.users.finance.id&&x.effectivePermission==='payments.review'));});
test('Company records Facebook publication link for Merchant and controls actual public homepage selection',async t=>{const f=await setup(t),v=f.villas[2];await activate(f,v,'pro');const now=f.now(),month=new Date(now+7*3600000).toISOString().slice(0,7);const {job}=await f.expect('/phase2/social',{villaId:v.id,source:'PACKAGE',kind:'image',channel:'facebook',month,status:'published',postUrl:'https://www.facebook.com/synthetic/posts/123?utm_source=qa',publishedAt:new Date(now).toISOString()},f.sessions.admin);const workspace=await f.expect('/phase2/workspace',undefined,f.sessions.merchant);assert.equal(workspace.companySocial.find(x=>x.villaId===v.id).publications[0].postUrl,'https://facebook.com/synthetic/posts/123');assert.equal(job.channel,'facebook');await f.setPolicy({publicPromotions:true,homeSlots:1,homeRotation:'STABLE_SESSION'});await f.expect('/phase2/promotions',{villaId:v.id,placement:'home',source:'TEAM',startsAt:new Date(now).toISOString(),endsAt:new Date(now+DAY).toISOString(),approved:true},f.sessions.admin);const publicView=await f.expect('/phase2/public?placement=home');assert.equal(publicView.promotions.length,1);assert.equal(publicView.promotions[0].villaId,v.id);});
