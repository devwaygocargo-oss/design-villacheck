import assert from 'node:assert/strict';
import test from 'node:test';
import {fixture} from './fixture.mjs';
import {selectedGrantsForVillas,selectGrantForVilla} from '../../server/phase2-grants.mjs';
import {forDocumentStaff} from '../../server/staff-finance-view.mjs';

test('registry suggestions follow the published name across draft edits, approval and expiry',async t=>{
  const f=await fixture(); t.after(f.close);
  const villa=f.villas[1], key='villa_approved:'+villa.id;
  const read=async query=>(await f.expect('/user/precheck/search?'+new URLSearchParams({q:query}),undefined,f.sessions.reviewer)).properties;
  const upsert=(key,record)=>f.db.prepare('INSERT INTO system_settings(key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key,JSON.stringify(record));
  const grant={id:'history',userId:villa.owner_id,villaId:villa.id,environment:'SANDBOX',scope:'VILLA',packageId:'starter',
    startsAt:new Date(f.now()-86400000).toISOString(),endsAt:new Date(f.now()+86400000).toISOString()};
  await upsert('phase2:v1:grant:history',grant);
  const approved=JSON.parse((await f.db.prepare('SELECT value FROM system_settings WHERE key=?').get(key)).value);
  const names=['ชบา Private draft','Palm Mixed CASE','Café เกาะ','บ้านสวน 🏡'];
  for(const [i,draft] of names.entries()){
    const current='Published Island '+i;
    approved.villa.name=current; approved.villa.name_en=current;
    await upsert(key,approved);
    await f.db.prepare('UPDATE villas SET name=?,name_en=? WHERE id=?').run(draft,draft,villa.id);
    assert.deepEqual((await read(draft)).map(v=>v.id),[]);
    assert.deepEqual((await read(current.toUpperCase())).map(v=>[v.id,v.name]),[[villa.id,current]]);
  }
  await upsert('phase2:v1:grant:history',{...grant,endsAt:new Date(f.now()).toISOString()});
  assert.deepEqual(await read('Published Island'),[]);
});

test('a selection for an empty or unrelated group does no database work',async()=>{
  const db={prepare(){throw Error('Unexpected database call');}};
  for(const size of [0,1,7,200,241]){
    const villas=Array.from({length:size},(_,i)=>({id:'v'+i,owner_id:'u'+i}));
    for(const owners of [new Map(),new Map([['another',[{}]]]),new Map(villas.map(v=>[v.owner_id,[]]))])
      assert.equal((await selectedGrantsForVillas(db,villas,0,owners)).size,0);
  }
});

test('document-staff projections preserve public structure, omit financial data and are idempotent at every nesting level',()=>{
  let source={publicLabel:'Listing 12',account_number:'fixture-account',paymentInstructions:'fixture-instruction',
    invoices:[{amount:123}],paymentConfigured:true,history:[{action:'villa.review',id:7},{action:'bank.review',id:8}]};
  let expected={publicLabel:'Listing 12',invoices:[],paymentConfigured:false,history:[{action:'villa.review',id:7}]};
  for(let depth=0;depth<12;depth++){
    const immutable=structuredClone(source);
    const filtered=forDocumentStaff(source);
    assert.deepEqual(JSON.parse(JSON.stringify(filtered)),expected);
    assert.deepEqual(forDocumentStaff(filtered),filtered);
    assert.deepEqual(source,immutable);
    source={records:[source],label:depth};expected={records:[expected],label:depth};
  }
});

test('an unreadable explicit choice keeps managed membership inactive in both read modes',async()=>{
  const v={id:'local',owner_id:'o'},now=Date.UTC(2026,0,1);
  const grant={id:'a',userId:'o',scope:'MERCHANT_ACCOUNT',environment:'SANDBOX',startsAt:'2020-01-01',endsAt:'2030-01-01'};
  for(const grants of [[grant],[grant,{...grant,id:'b'}]]){
    for(const value of ['{','null','false','[]','{}','{"grantId":"a"}','{"userId":"o","grantId":false}']){
      const row={key:'phase2:v1:selection:local',value}, db={prepare:()=>({all:async()=>[row]})};
      assert.equal(selectGrantForVilla(grants,row,v,now),null);
      const selected=await selectedGrantsForVillas(db,[v],now,new Map([['o',grants]]));
      assert.equal(selected.has(v.id),true);
      assert.equal(selected.get(v.id),null);
    }
  }
});
