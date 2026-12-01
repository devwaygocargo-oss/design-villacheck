import assert from 'node:assert/strict';
import test from 'node:test';
import {grantApplies, grantState, selectGrantForVilla} from '../../server/phase2-grant-selection.ts';
import {selectedGrantsForVillas} from '../../server/phase2-grants.mjs';
import {exclusiveSatang, inclusiveSatang} from '../../server/phase2-finance.mjs';
import {bangkokLocalToUtc} from '../../server/phase2-time.mjs';
import {publicVillaFacts, villaFactWarnings} from '../../server/public-villa-facts.ts';
import {thaiProvinces} from '../../server/thai-provinces.mjs';

const seed = 0x20261201;
const now = Date.UTC(2026, 11, 1);
const hour = 3600000;
const iso = ms => new Date(ms).toISOString();

function randomInt() {
  let state = seed;
  return limit => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor(state / 2 ** 32 * limit);
  };
}

// 48fa09e unified the single-property, registry and batch reminder selectors.
test('batch selection matches an independent per-villa scan in storage order (seed 0x20261201)', async () => {
  const next = randomInt();
  const owners = ['A', 'B', 'C'];
  for (let run = 0; run < 192; run++) {
    const villas = Array.from({length: 1 + next(8)}, (_, i) => ({id: 'v' + i, owner_id: owners[next(3)]}));
    const records = Array.from({length: next(32)}, (_, i) => {
      const villa = villas[next(villas.length)], owner = villa.owner_id;
      const bucket = next(6) === 0 ? 'other' : owner;
      const start = now + (next(7)-3)*hour, end = start + (1+next(3))*hour;
      const grant = Object.freeze({id: next(6) ? 'g' + i : 'repeated-id', userId: next(7) === 0 ? 'other' : owner,
        scope: ['VILLA', 'MERCHANT_ACCOUNT', undefined][next(3)], villaId: next(4) ? villa.id : 'unlisted',
        environment: ['PRODUCTION', 'SANDBOX', 'RETIRED'][next(3)], startsAt: iso(start), endsAt: iso(end)});
      return {bucket, grant, start, end};
    });
    const byOwner = new Map();
    for (const {bucket, grant} of records) {
      if (!byOwner.has(bucket)) byOwner.set(bucket, []);
      byOwner.get(bucket).push(grant);
    }
    for (const group of byOwner.values()) Object.freeze(group);
    const selections = new Map();
    for(const villa of villas){
      const mode=next(5);
      if(!mode)continue;
      const grantId=mode===1?'gone':records[next(Math.max(1,records.length))]?.grant.id;
      selections.set(villa.id,{userId:mode===2?'other':villa.owner_id,grantId});
    }
    const storedRows=new Map([...selections].map(([id,value])=>{
      const key='phase2:v1:selection:'+id;
      return [key,{key,value:JSON.stringify(value)}];
    }));
    const db={prepare:()=>({all:(...keys)=>keys.filter(key=>storedRows.has(key)).map(key=>storedRows.get(key))})};
    const indexed = await selectedGrantsForVillas(db,villas,now,byOwner);
    for (const villa of villas) {
      const expected = [];
      for (const record of records) {
        const {bucket, grant}=record;
        const applies = grant.userId === villa.owner_id && ['PRODUCTION','SANDBOX'].includes(grant.environment) &&
          (grant.scope === 'MERCHANT_ACCOUNT' || grant.villaId === villa.id);
        assert.equal(grantApplies(grant, villa), applies, `run ${run}, ${villa.id}, ${grant.id}`);
        if (applies && bucket === villa.owner_id) expected.push(record);
      }
      assert.equal(indexed.has(villa.id), expected.length > 0, `missing key in run ${run}, ${villa.id}`);
      if(!expected.length)continue;
      const selection=selections.get(villa.id);
      const active=expected.filter(record=>record.start<=now && now<record.end);
      const pool=active.length?active:expected;
      const latestStart=Math.max(...pool.map(record=>record.start));
      const chosen=selection ? selection.userId===villa.owner_id && expected.find(record=>record.grant.id===selection.grantId)
        : pool.find(record=>record.start===latestStart);
      assert.equal(indexed.get(villa.id),chosen?chosen.grant:null,`selection in run ${run}, ${villa.id}`);
    }
  }
});

test('grant selection exhausts chronology, order ties and authoritative recorded selections', () => {
  const villa = {id:'v',owner_id:'A'};
  // Relative hours supply an independently labelled state and two equal-start active grants.
  const periods = [{start:-3,end:-1,active:false}, {start:-1,end:1,active:true}, {start:1,end:2,active:false},
    {start:-1,end:2,active:true}, {start:0,end:1,active:true}];
  const orders = [[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]];
  for (const a of periods) for (const b of periods) for (const c of periods) for (const order of orders) {
    const input = Object.freeze(order.map(index => {
      const period = [a,b,c][index];
      return Object.freeze({id:'g'+index,userId:'A',villaId:'v',environment:'SANDBOX',period,
        startsAt:iso(now + period.start * hour),endsAt:iso(now + period.end * hour)});
    }));
    const active = input.filter(g => g.period.active);
    const candidates = active.length ? active : input;
    const winner = candidates.reduce((best, item) => item.period.start > best.period.start ? item : best);
    const describe = JSON.stringify({periods:[a,b,c],order});
    assert.equal(selectGrantForVilla(input, undefined, villa, now), winner, describe);
    for (const grant of input) {
      const selected = {value:JSON.stringify({userId:'A',grantId:grant.id})};
      assert.equal(selectGrantForVilla(input, selected, villa, now), grant, describe);
    }
    for (const selection of [{userId:'B',grantId:'g0'},{userId:'A',grantId:'gone'}]) {
      assert.equal(selectGrantForVilla(input, {value:JSON.stringify(selection)}, villa, now), null, describe);
    }
  }
  assert.equal(selectGrantForVilla([],undefined,villa,now),null);
});

// Paid QR history in 8d464bd retains an inclusive start and exclusive expiry instant.
test('grant interval boundaries hold at the millisecond and malformed intervals cannot grant access', () => {
  const next = randomInt();
  assert.equal(grantState(null,now),'NOT_STARTED');
  for (let i=0; i<256; i++) {
    const start=now+next(60*24*hour),end=start+1+next(31*24*hour);
    const grant={startsAt:iso(start),endsAt:iso(end)};
    for (const [instant, expected] of [[start-1,'SCHEDULED'],[start,'ACTIVE'],[end-1,'ACTIVE'],[end,'EXPIRED'],[end+1,'EXPIRED']])
      assert.equal(grantState(grant,instant),expected,JSON.stringify({start,end,instant}));
  }
  for (const [startsAt,endsAt] of [['unparseable',iso(now+hour)],[iso(now+hour),'unparseable'],[iso(now+hour),iso(now)],[iso(now+hour),iso(now+hour)]])
    assert.equal(grantState({startsAt,endsAt},now),'EXPIRED',JSON.stringify({startsAt,endsAt}));
  for (const instant of [NaN,Infinity,-Infinity])
    assert.equal(grantState({startsAt:iso(now-hour),endsAt:iso(now+hour)},instant),'EXPIRED',String(instant));
});

test('Bangkok civil minutes round-trip across UTC days and each Gregorian leap-year case', () => {
  const format = new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  const next=randomInt();
  for(let i=0;i<384;i++){
    const utc=Date.UTC(2000+next(81),next(12),1+next(28),next(24),next(60));
    const parts=Object.fromEntries(format.formatToParts(utc).map(({type,value})=>[type,value]));
    const wall=`${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
    assert.equal(bangkokLocalToUtc(wall),iso(utc),wall);
  }
  for(let year=2000;year<2400;year++){
    const wall=`${year}-02-29T00:00`;
    if(year%4===0 && (year%100!==0 || year%400===0))assert.equal(bangkokLocalToUtc(wall),iso(Date.UTC(year,1,28,17)),wall);
    else assert.throws(()=>bangkokLocalToUtc(wall), undefined, wall);
  }
});

// Historical VAT-inclusive orders and their VAT-exclusive successors share satang arithmetic.
test('inclusive and exclusive VAT conserve satang and satisfy each rounding rule', () => {
  const next=randomInt();
  const amounts=[0,1,2,3,99,100,101,Math.floor(Number.MAX_SAFE_INTEGER/2),
    ...Array.from({length:160},()=>next(1_000_000_000))];
  for(const amount of amounts)for(const rate of [0,1,699,700,2500,5000,9999,10000]){
    for(const rounding of ['DOWN','HALF_UP','HALF_EVEN'])for(const inclusive of [true,false]){
      const result=(inclusive?inclusiveSatang:exclusiveSatang)(amount,rate,rounding);
      const note=JSON.stringify({amount,rate,rounding,inclusive});
      assert.ok(Object.values(result).every(n=>Number.isSafeInteger(n)&&n>=0),note);
      assert.equal(result.netSatang+result.vatSatang,result.totalSatang,note);
      assert.equal(inclusive?result.totalSatang:result.netSatang,amount,note);
      const denominator=BigInt(inclusive?10000+rate:10000);
      const error=BigInt(result.vatSatang)*denominator-BigInt(amount)*BigInt(rate);
      const absolute=error<0n?-error:error;
      if(rounding==='DOWN')assert.ok(error<=0n&&absolute<denominator,note);
      else{
        assert.ok(2n*absolute<=denominator,note);
        if(2n*absolute===denominator)assert.ok(rounding==='HALF_UP'?error>0n:result.vatSatang%2===0,note);
      }
    }
  }
});

test('approved structured counts override legacy values and advisory prose across province aliases', () => {
  const samples=[[undefined,null],[null,null],['',null],[0,0],[' 007 ',7],[10000,10000],[10001,null],[-1,null],[3.5,null],['three',null]];
  const next=randomInt();
  for(const [legacy,legacyCount] of samples)for(const [published,publishedCount] of samples){
    const [thai,english,code]=thaiProvinces[next(thaiProvinces.length)];
    for(const province of [thai,english.toUpperCase(),code.toLowerCase()]){
      const villa={province,guest_capacity:legacy},other={bedrooms:0,bathrooms:null,description:'Sleeps 999. 99 bedrooms.'};
      const expected={province:thai,provinceCode:code,bedrooms:0,bathrooms:null};
      assert.deepEqual(publicVillaFacts(villa,other),{...expected,guestCapacity:legacyCount});
      assert.deepEqual(publicVillaFacts(villa,{...other,guestCapacity:published}),{...expected,guestCapacity:publishedCount});
    }
  }
});

test('editorial warnings distinguish a single integer from a range or fractional claim', () => {
  const villa={province:'Phuket'};
  for(const [field,label] of [['guestCapacity','Sleeps'],['bedrooms','Bedrooms:'],['bathrooms','Bathrooms:']]){
    for(let lo=1;lo<=24;lo++){
      const hi=lo+2, details={[field]:hi};
      for(const claim of [`${lo}-${hi}`,`${lo}–${hi}`,`${lo}.5`]){
        const description=label+' '+claim;
        assert.deepEqual(villaFactWarnings(villa,{...details,description}),[],description);
      }
      const description=`${label} ${lo}–${hi}. ${label} ${lo+1}. Contact the property.`;
      assert.deepEqual(villaFactWarnings(villa,{...details,description}),[
        {field,source:'description',structuredValue:hi,conflictingValue:lo+1},
      ],description);
    }
  }
});
