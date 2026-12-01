import assert from 'node:assert/strict';
import test from 'node:test';
import {fixture} from './fixture.mjs';
import {grantEnvironment, currentReminderEntitlements, selectedPhase2GrantRecord} from '../../server/phase2-grants.mjs';
import {phase2VillaAccess} from '../../server/phase2-access.mjs';

test('Batch reminder lookup preserves single-villa selections, including missing and cross-owner selections',async t=>{
  const f=await fixture();
  t.after(f.close);
  const [shared, specific, orphan, other]=f.villas;
  await f.db.prepare('UPDATE villas SET owner_id=? WHERE id=?').run(f.users.foreign.id,other.id);
  const put=(key,value)=>f.db.prepare('INSERT INTO system_settings(key,value) VALUES (?,?)')
    .run('phase2:v1:'+key,JSON.stringify(value));
  const now=f.now();
  const common={userId:shared.owner_id,environment:grantEnvironment(f.db),startsAt:new Date(now-1000).toISOString(),endsAt:new Date(now+1000).toISOString()};
  await put('grant:account',{...common,id:'account',scope:'MERCHANT_ACCOUNT'});
  await put('grant:villa',{...common,id:'villa',villaId:specific.id,scope:'VILLA'});
  await put('grant:other',{...common,id:'other',scope:'MERCHANT_ACCOUNT',userId:f.users.foreign.id});
  await put('grant:other-env',{...common,id:'other-env',scope:'MERCHANT_ACCOUNT',environment:'PRODUCTION'});
  await put('selection:'+specific.id,{grantId:'villa',userId:shared.owner_id});
  await put('selection:'+orphan.id,{grantId:'missing',userId:shared.owner_id});
  await put('selection:'+other.id,{grantId:'other',userId:shared.owner_id});
  const villas=await f.db.prepare('SELECT id,owner_id FROM villas').all();
  const expected=new Map();
  for(const villa of villas){
    const grant=await selectedPhase2GrantRecord(f.db,villa,now);
    if(grant)expected.set(grant.id,grant);
  }
  assert.deepEqual(new Set(expected.keys()),new Set(['account','villa']));
  const counted=Object.create(f.db);
  let reads=0;
  counted.prepare=sql=>{
    const statement=f.db.prepare(sql);
    const wrap=method=>(...args)=>{reads++;return statement[method](...args);};
    return {get:wrap('get'),all:wrap('all')};
  };
  assert.deepEqual(await currentReminderEntitlements(counted,now),expected);
  assert.equal(reads,3,'One batch of villas, applicable grants and recorded selections');
  assert.equal((await currentReminderEntitlements(f.db,now,f.users.foreign.id)).size,0);

  const matches=await f.expect('/user/precheck/search?q=SYNTHETIC',undefined,f.sessions.reviewer);
  assert.deepEqual(new Set(matches.properties.map(v=>v.id)),new Set([shared.id,specific.id]));
  const excluded=await f.expect('/user/precheck/registry?qr='+orphan.qr,undefined,f.sessions.reviewer);
  assert.equal(excluded.available,false);
  assert.equal(excluded.bank,null);
});

test('A projected future membership still reports QR visibility at the live clock',async t=>{
  const f=await fixture();
  t.after(f.close);
  const villa=f.villas[0], now=f.now(), future=now+2000;
  for(const [id,start,end,orderId] of [['today',now-1000,now+1000,null],['future',future,future+1000,'missing']]){
    await f.db.prepare('INSERT INTO system_settings(key,value) VALUES (?,?)').run('phase2:v1:grant:'+id,JSON.stringify({
      id,userId:villa.owner_id,villaId:villa.id,scope:'VILLA',packageId:'starter',environment:grantEnvironment(f.db),
      startsAt:new Date(start).toISOString(),endsAt:new Date(end).toISOString(),orderId,
    }));
  }
  const access=await phase2VillaAccess(f.db,villa,f.config,future);
  assert.equal(access.grantId,'future');
  assert.equal(access.publicQrVisible,true);
  f.advance(2000);
  assert.equal((await phase2VillaAccess(f.db,villa,f.config)).publicQrVisible,false);
});
