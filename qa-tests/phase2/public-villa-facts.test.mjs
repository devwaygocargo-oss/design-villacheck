import assert from 'node:assert/strict';
import test from 'node:test';
import {normalizeProvince, provinceCode, provinceSearchKeys, thaiProvinces} from '../../server/thai-provinces.mjs';
import {publicVillaFacts, villaFactWarnings} from '../../server/public-villa-facts.ts';
import {fixture} from './fixture.mjs';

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
