import assert from 'node:assert/strict';
import test from 'node:test';
import {normalizeProvince, provinceCode, provinceSearchKeys, thaiProvinces} from '../../server/thai-provinces.mjs';
import {publicVillaFacts, villaFactWarnings} from '../../server/public-villa-facts.ts';
import {fixture} from './fixture.mjs';
import {addFixtureFinance} from './finance-fixture.mjs';

test('all province spellings and codes identify one province; unknown towns remain unassigned', () => {
  assert.equal(thaiProvinces.length, 77);
  assert.equal(new Set(thaiProvinces.map(row => row[2])).size, 77);
  for (const [th, en, code] of thaiProvinces) {
    for (const alias of [th, en.toUpperCase(), code.toLowerCase(), ' จังหวัด '+th+' ']) {
      assert.equal(normalizeProvince(alias), th, alias);
      assert.equal(provinceCode(alias), code);
    }
  }
  assert.equal(provinceCode('Prachuap Khiri Khan'), 'TH-77');
  assert.equal(provinceCode('กทม.'), 'TH-10');
  assert.equal(provinceCode('Hua Hin'), null);
  assert.deepEqual(provinceSearchKeys('Unknown place'), ['unknown place']);
});

test('counts use published structured fields, preserving zeros and explicit unknowns; prose is advisory only', () => {
  const villa = {province:'Prachuap Khiri Khan',guest_capacity:1};
  const details = {guestCapacity:10, bedrooms:1, bathrooms:0, description:'รองรับ 10 คน · ๓ ห้องนอน · 3 bathrooms'};
  const facts = {province:'ประจวบคีรีขันธ์',provinceCode:'TH-77',guestCapacity:10,bedrooms:1,bathrooms:0};
  assert.deepEqual(publicVillaFacts(villa,details),facts);
  assert.deepEqual(villaFactWarnings(villa,details).map(w => [w.field,w.source,w.structuredValue,w.conflictingValue]), [
    ['guestCapacity','legacyCapacity',10,1],['bedrooms','description',1,3],['bathrooms','description',0,3],
  ]);
  assert.deepEqual(publicVillaFacts(villa,{description:'8 bedrooms, 3 bathrooms',guestCapacity:null}), {...facts,guestCapacity:null,bedrooms:null,bathrooms:null});
  assert.equal(publicVillaFacts(villa,null).guestCapacity,1);
  assert.equal(publicVillaFacts(villa,{guestCapacity:'ten'}).guestCapacity,null);
});

const directory = (f,province) => f.expect('/public/villas?'+new URLSearchParams({province,limit:'1'}));
const put = (f,key,value) => f.db.prepare('INSERT INTO system_settings(key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key,JSON.stringify(value));

test('directory and QR use the same canonical facts and evidence for legacy and managed publication', async t => {
  const f = await fixture();
  t.after(f.close);
  const v = f.villas[1];
  const details = {guestCapacity:10,bedrooms:1,bathrooms:null,description:'3 ห้องนอน 3 ห้องน้ำ',amenities:[],rules:[]};
  await f.db.prepare('UPDATE villas SET province=?,guest_capacity=1 WHERE id=?').run(' PrAcHuAp Khiri Khan ',v.id);
  await put(f,'villa_page:'+v.id,{details});
  await put(f,'merchant_receiving_bank:'+v.owner_id,{bankName:'Synthetic Bank',accountName:'Private Fixture',accountNumber:'0900000001',revision:1});
  assert.equal((await f.expect('/public/qr/'+v.qr)).trustSummary.owner.status,'NO_DATA');
  await put(f,'owner_verification:'+v.id,{status:'pending'});
  const check = async () => {
    const qr = await f.expect('/public/qr/'+v.qr);
    for (const alias of ['ประจวบคีรีขันธ์','Prachuap Khiri Khan','th-77']) {
      const {villas} = await directory(f,alias);
      assert.deepEqual(villas.map(row => row.id),[v.id]);
      const [row] = villas;
      const {villas:[choice]}=await f.expect('/public/villas?'+new URLSearchParams({province:alias,view:'selector',limit:'1'}));
      assert.deepEqual(choice,{id:row.id,qr:row.qr,name:row.name,nameEn:row.nameEn,province:row.province,isDemo:row.isDemo,qrStatus:row.qrStatus});
      assert.equal(row.qrStatus,qr.qrStatus);
      for (const key of ['guestCapacity','bedrooms','bathrooms','province','provinceCode','trustSummary']) assert.deepEqual(row[key],qr[key],key);
      assert.deepEqual([row.guestCapacity,row.bedrooms,row.bathrooms,row.provinceCode],[10,1,null,'TH-77']);
      assert.deepEqual([row.trustSummary.qr.status,row.trustSummary.owner.status,row.trustSummary.bank.status],['VERIFIED','PENDING','REGISTERED']);
      assert.ok(!JSON.stringify([row,qr]).includes('0900000001'));
      for (const key of ['guestCapacity','bedrooms','bathrooms']) assert.equal(qr.propertyDetails[key],row[key]);
      assert.ok(!Object.hasOwn(row,'factWarnings') && !Object.hasOwn(qr,'factWarnings'));
    }
  };
  await check();
  const editor = (await f.expect('/admin/villa-pages?villaId='+v.id,undefined,f.sessions.admin)).villas[0];
  assert.deepEqual(editor.factWarnings.map(w => w.source),['legacyCapacity','description']);
  // Select a synthetic already-active grant without exercising billing or its role policy.
  const grant = {id:'test-facts',scope:'VILLA',userId:v.owner_id,villaId:v.id,packageId:'starter',environment:'SANDBOX',
    startsAt:new Date(f.now()-60000).toISOString(),endsAt:new Date(f.now()+86400000).toISOString()};
  await put(f,'phase2:v1:grant:'+grant.id,grant);
  await put(f,'phase2:v1:selection:'+v.id,{grantId:grant.id,userId:v.owner_id});
  const snapshot = JSON.parse((await f.db.prepare('SELECT value FROM system_settings WHERE key=?').get('villa_approved:'+v.id)).value);
  snapshot.villa.province = 'Prachuap Khiri Khan';
  snapshot.villa.guest_capacity = 1;
  snapshot.propertyDetails = {details};
  await put(f,'villa_approved:'+v.id,snapshot);
  await f.db.prepare('UPDATE villas SET province=?,guest_capacity=99 WHERE id=?').run('Rayong',v.id);
  await put(f,'villa_page:'+v.id,{details:{guestCapacity:88,bedrooms:9,bathrooms:9,description:'private change'}});
  await check();
  assert.deepEqual((await directory(f,'ระยอง')).villas,[]);
});

test('approved Online Verify trial publishes independent QR, owner and bank checks only after their reviews', async t => {
  const f = await fixture();
  t.after(f.close);
  await addFixtureFinance(f);
  const [basic, villa, missingTrial, expiredTrial] = f.villas;
  const {admin:staff, finance, merchant, foreign} = f.sessions;
  const province = 'ประจวบคีรีขันธ์';
  const day = 86_400_000;
  const account = {bankName:'Synthetic Property Bank',accountName:'Synthetic Private Payee',accountNumber:'0700000991'};
  const ownerName = 'Synthetic Private Owner';
  const ownerPath = '/merchant/owner-verification';
  const staffOwnerPath = '/admin/owner-verification';
  const bankPath = '/admin/registry-bank-verification';
  const readSetting = async key => JSON.parse((await f.db.prepare('SELECT value FROM system_settings WHERE key=?').get(key)).value);
  const syntheticFile = (name,type,bytes) => ({name,type,data:'data:'+type+';base64,'+bytes.toString('base64')});
  const image = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADElEQVQImWNQyWoGAAHHARL84KomAAAAAElFTkSuQmCC','base64');
  const pdf = Buffer.from('%PDF-1.4\n% Synthetic evidence for a local integration test\n%%EOF');
  const face = syntheticFile('synthetic-face.png','image/png',image);
  const house = syntheticFile('synthetic-residency.pdf','application/pdf',pdf);
  const bankFile = syntheticFile('synthetic-bank-confirmation.pdf','application/pdf',pdf);

  await put(f,'merchant_free_period:'+villa.owner_id,{
    version:3,days:90,packageId:'starter',packageName:'Online Verify',ownerId:villa.owner_id,
    registeredAt:villa.created,startTrigger:'PROPERTY_AND_DOCUMENTS_APPROVED',startsAt:null,endsAt:null,
  });
  await f.db.prepare("INSERT INTO subscriptions(owner_id,package_id,created,lifecycle) VALUES (?, 'starter', ?, 'ACTIVE')")
    .run(villa.owner_id,villa.created);
  await put(f,'merchant_receiving_bank:'+villa.owner_id,{
    bankName:'Synthetic Merchant Default Bank',accountName:'Synthetic Fallback Payee',accountNumber:'0700000992',revision:1,
  });
  async function seedVillaTrial(target,start) {
    const startsAt = new Date(start).toISOString();
    const endsAt = new Date(start+90*day).toISOString();
    await put(f,'villa_free_trial:'+target.id,{
      version:1,villaId:target.id,ownerId:target.owner_id,days:90,packageId:'starter',amount:0,startsAt,endsAt,
      startTrigger:'PROPERTY_AND_DOCUMENTS_APPROVED',approvedBy:f.users.admin.id,approvedDocumentId:target.document_id,
    });
    await f.db.prepare("UPDATE villas SET package_id='starter',payments=0,expires=? WHERE id=?").run(endsAt,target.id);
  }
  await seedVillaTrial(villa,f.now()-day);
  await seedVillaTrial(expiredTrial,f.now()-91*day);
  await f.db.prepare('UPDATE villas SET province=?,bank_name=?,account_name=?,account_number=? WHERE id=?')
    .run(province,account.bankName,account.accountName,account.accountNumber,villa.id);
  const snapshot = await readSetting('villa_approved:'+villa.id);
  snapshot.villa = await f.db.prepare('SELECT * FROM villas WHERE id=?').get(villa.id);
  await put(f,'villa_approved:'+villa.id,snapshot);
  assert.equal(snapshot.villa.payments,0);
  assert.equal(snapshot.villa.package_id,'starter');

  function proofRequest(path,actor) {
    assert.match(path,/^\/api\/admin\/documents\/[a-f\d-]{36}(?:\?preview=1)?$/i);
    return fetch(f.base+path,{redirect:'manual',headers:{Cookie:actor.cookie,'X-VillaCheck-Portal':actor.role}});
  }
  async function assertPublished(owner,bank,checkedCount) {
    const qr = await f.expect('/public/qr/'+villa.qr);
    const {villas:[row]} = await directory(f,province);
    assert.equal(row.id,villa.id);
    assert.equal(row.qr,villa.qr);
    assert.equal(qr.valid,true);
    assert.deepEqual(qr.trustSummary,{
      qr:{status:'VERIFIED',checkedAt:villa.reviewed_at},owner,bank,
    });
    if (owner.status==='VERIFIED') {
      assert.equal(qr.ownerVerification?.status,'accepted');
      assert.equal(qr.ownerVerification.reviewedAt,owner.checkedAt);
    } else {
      assert.equal(qr.ownerVerification,null);
    }
    assert.deepEqual(row.trustSummary,qr.trustSummary);
    assert.equal(Object.values(qr.trustSummary).filter(check=>check.status==='VERIFIED').length,checkedCount);
    const publicData = JSON.stringify({qr,row});
    for (const value of [ownerName,account.accountName,account.accountNumber,face.name,house.name,bankFile.name]) {
      assert.ok(!publicData.includes(value),'Private evidence fields must not appear in public projections');
    }
  }
  const noOwner = {status:'NO_DATA',checkedAt:null};
  const registeredBank = {status:'REGISTERED',checkedAt:null};
  const pending = {status:'PENDING',checkedAt:null};
  await assertPublished(noOwner,registeredBank,1);

  const ownerRows = await f.expect(ownerPath,undefined,merchant);
  assert.deepEqual(Object.fromEntries(ownerRows.villas.map(row=>[row.id,row.eligible])),{
    [basic.id]:false,[villa.id]:true,[missingTrial.id]:false,[expiredTrial.id]:false,
  });
  assert.deepEqual(await f.expect(ownerPath+'?villaId='+villa.id,undefined,foreign),{villas:[],submissions:[]});
  for (const target of [basic,missingTrial,expiredTrial]) {
    await f.expect(ownerPath,{villaId:target.id,action:'upload',expectedRevision:0,slot:'face',file:face},merchant,403);
  }
  const eligibilityFor = async target => (await f.expect(ownerPath+'?villaId='+target.id,undefined,merchant)).villas[0].eligible;
  const legacy = {
    state:'APPROVED',ownerId:missingTrial.owner_id,villaId:missingTrial.id,packageId:missingTrial.package_id,
    validFrom:new Date(f.now()-day).toISOString(),validUntil:new Date(f.now()+day).toISOString(),
  };
  await put(f,'membership_grant:'+missingTrial.id,{...legacy,ownerId:f.users.foreign.id});
  assert.equal(await eligibilityFor(missingTrial),false);
  await put(f,'membership_grant:'+missingTrial.id,legacy);
  assert.equal(await eligibilityFor(missingTrial),true);
  const managedBasic = {
    id:'synthetic-owner-proof-basic',scope:'VILLA',userId:missingTrial.owner_id,villaId:missingTrial.id,
    environment:'SANDBOX',packageId:'basic',startsAt:legacy.validFrom,endsAt:legacy.validUntil,
  };
  await put(f,'phase2:v1:grant:'+managedBasic.id,managedBasic);
  await put(f,'phase2:v1:selection:'+missingTrial.id,{grantId:managedBasic.id,userId:missingTrial.owner_id});
  assert.equal(await eligibilityFor(missingTrial),false);
  const basicProjection = await f.expect('/public/qr/'+missingTrial.qr);
  assert.equal(basicProjection.valid,true);
  assert.equal(basicProjection.trustSummary.qr.status,'VERIFIED');
  assert.equal(basicProjection.ownerVerification,null);

  const uploadOwner = (slot,file,expectedRevision) =>
    f.expect(ownerPath,{villaId:villa.id,action:'upload',slot,file,expectedRevision},merchant);
  const first = (await uploadOwner('face',face,0)).submission;
  await f.expect(ownerPath,{
    villaId:villa.id,action:'submit',expectedRevision:first.revision,consent:true,ownerName,
  },merchant,400);
  const second = (await uploadOwner('house',house,first.revision)).submission;
  const submitted = (await f.expect(ownerPath,{
    villaId:villa.id,action:'submit',expectedRevision:second.revision,consent:true,ownerName,
  },merchant)).submission;
  assert.equal(submitted.status,'pending');
  await assertPublished(pending,registeredBank,1);
  for (const slot of ['face','house']) {
    const reference = submitted.files[slot].url.replace('/api/documents/','/api/admin/documents/')+'?preview=1';
    const response = await proofRequest(reference,staff);
    assert.equal(response.status,200);
    assert.deepEqual(Buffer.from(await response.arrayBuffer()),slot==='face'?image:pdf);
  }
  const approveOwner = {
    villaId:villa.id,action:'review',status:'accepted',expectedRevision:submitted.revision,
    faceMatched:true,houseMatched:true,ownerConfirmed:true,
  };
  await f.expect(staffOwnerPath,{...approveOwner,houseMatched:false},staff,400);
  await assertPublished(pending,registeredBank,1);
  // A recorded checkbox cannot make a missing or inconsistent original publishable.
  await f.db.prepare("UPDATE documents SET mime='text/plain' WHERE id=?").run(submitted.files.house.id);
  await f.expect(staffOwnerPath,approveOwner,staff,409);
  assert.equal((await readSetting('owner_verification:'+villa.id)).revision,submitted.revision);
  await f.db.prepare("UPDATE documents SET mime='application/pdf' WHERE id=?").run(submitted.files.house.id);
  const acceptedOwner = (await f.expect(staffOwnerPath,approveOwner,staff)).submission;
  assert.equal(acceptedOwner.status,'accepted');
  assert.ok(Number.isFinite(Date.parse(acceptedOwner.reviewedAt)));
  const verifiedOwner = {status:'VERIFIED',checkedAt:acceptedOwner.reviewedAt};
  await assertPublished(verifiedOwner,registeredBank,2);

  const bankTarget = bankPath+'?villaId='+villa.id;
  await f.expect(bankTarget,undefined,staff,403);
  await f.expect(bankTarget,undefined,merchant,403);
  const bankView = await f.expect(bankTarget,undefined,finance);
  assert.equal(bankView.bank.source,'PROPERTY');
  assert.equal(bankView.bank.accountNumber,account.accountNumber);
  const uploaded = await f.expect(bankPath,{
    villaId:villa.id,action:'upload',revision:bankView.revision,evidenceType:'BANK_CONFIRMATION',file:bankFile,
  },finance);
  assert.equal(uploaded.record.status,'pending');
  await assertPublished(verifiedOwner,pending,2);
  const approveBank = {
    villaId:villa.id,action:'accept',revision:uploaded.revision,
    bankMatched:true,accountHolderMatched:true,accountNumberMatched:true,
  };
  await f.expect(bankPath,approveBank,staff,403);
  await f.expect(bankPath,approveBank,finance,409);
  const forbiddenProof = await proofRequest(uploaded.record.evidenceUrl,staff);
  assert.equal(forbiddenProof.status,403);
  await forbiddenProof.body?.cancel();
  const bankProof = await proofRequest(uploaded.record.evidenceUrl,finance);
  assert.equal(bankProof.status,200);
  assert.deepEqual(Buffer.from(await bankProof.arrayBuffer()),pdf);
  await f.expect(bankPath,{...approveBank,accountHolderMatched:false},finance,400);
  await assertPublished(verifiedOwner,pending,2);
  const concurrent=await Promise.all([f.request(bankPath,approveBank,finance),f.request(bankPath,approveBank,finance)]);
  assert.deepEqual(concurrent.map(reply=>reply.status).sort(),[200,409]);
  const acceptedBank = concurrent.find(reply=>reply.status===200).body;
  assert.equal(acceptedBank.record.status,'accepted');
  assert.ok(Number.isFinite(Date.parse(acceptedBank.record.reviewedAt)));
  assert.equal(acceptedBank.verification.lastVerifiedAt,acceptedBank.record.reviewedAt);
  await assertPublished(verifiedOwner,{status:'VERIFIED',checkedAt:acceptedBank.record.reviewedAt},3);

  await f.expect(bankPath,{
    villaId:villa.id,action:'revoke',revision:acceptedBank.revision,reason:'Synthetic evidence withdrawn',
  },finance);
  await assertPublished(verifiedOwner,registeredBank,2);

  const ownerChanges = (await f.expect(staffOwnerPath,{
    villaId:villa.id,action:'review',status:'changes',expectedRevision:acceptedOwner.revision,
    reason:'Synthetic updated evidence requested',
  },staff)).submission;
  assert.equal(ownerChanges.status,'changes');
  await assertPublished(noOwner,registeredBank,1);

  await f.db.prepare("UPDATE subscriptions SET lifecycle='SUSPENDED' WHERE owner_id=?").run(villa.owner_id);
  assert.equal(await eligibilityFor(villa),false);
  await f.expect(ownerPath,{
    villaId:villa.id,action:'upload',slot:'face',expectedRevision:ownerChanges.revision,file:face,
  },merchant,403);
});
