import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture, approvedTestBilling} from './fixture.mjs';
import {addFixtureFinance} from './finance-fixture.mjs';
import {publicReviewPage} from '../../server/review-presentation.mjs';
import {productionRequestAllowed, productionRuntimePolicy} from '../../server/production-runtime.mjs';
import {requirePhase2, requirePhase2Database} from '../../server/phase2-policy.mjs';
import {phase2ProductionTarget, productionOwnerApproval, productionOperationsApproval, productionOwnerGrantsApproval} from '../../server/phase2-production.mjs';

const day = 86400000;
const choices = [false,true];
function randomInt(seed) {
  let state = seed;
  return max => {
    state = (Math.imul(state,1664525) + 1013904223) >>> 0;
    return Math.floor(state / 2**32 * max);
  };
}

test('public review pages partition published ratings without changing aggregate totals (seed 0x245435e)', () => {
  const next=randomInt(0x245435e), statuses=['pending','published','published','changes','rejected'];
  for(let run=0;run<20;run++){
    const records=Array.from({length:10+next(40)},(_,i)=>Object.freeze({
      id:`review-${run}-${i}`,rating:1+next(5),status:statuses[next(statuses.length)],content:`Comment ${i}`,
      createdAt:new Date(Date.UTC(2026,0,1)+i*1000).toISOString(), author:`Synthetic author ${i}`,
      userId:`fixture-${i}`, history:['internal moderation record'],
    }));
    Object.freeze(records);
    const published=records.filter(r=>r.status==='published');
    const total=published.reduce((n,r)=>n+r.rating,0);
    const distribution=Object.fromEntries([1,2,3,4,5].map(stars=>[stars,published.filter(r=>r.rating===stars).length]));
    for(const sort of ['oldest','newest','highest','lowest']) for(const rating of [null,1,2,3,4,5]){
      const wanted=published.filter(r=>rating===null||r.rating===rating);
      wanted.sort((a,b)=>{
        if(sort==='highest' && a.rating!==b.rating)return b.rating-a.rating;
        if(sort==='lowest' && a.rating!==b.rating)return a.rating-b.rating;
        return sort==='oldest'?a.createdAt.localeCompare(b.createdAt):b.createdAt.localeCompare(a.createdAt);
      });
      const size=1+next(6),seen=[],pageCount=Math.ceil(wanted.length/size);
      for(let page=1;page<=pageCount+1;page++){
        const params=new URLSearchParams({page:String(page),pageSize:String(size),sort});
        if(rating!==null)params.set('rating',String(rating));
        const view=publicReviewPage(records,params);
        assert.deepEqual(view.summary,{count:published.length,average:published.length?Math.round(10*total/published.length)/10:null,distribution});
        assert.deepEqual(view.pagination,{page,pageSize:size,total:wanted.length,totalPages:pageCount,hasNext:page<pageCount});
        for(const review of view.reviews){
          assert.equal(review.author,'S…');
          assert.equal(Object.hasOwn(review,'userId'),false);
          assert.equal(Object.hasOwn(review,'history'),false);
          seen.push(review.id);
        }
      }
      assert.deepEqual(seen,wanted.map(r=>r.id),`run=${run} rating=${rating} sort=${sort}`);
    }
  }
});

// 245435e joined the two public inventories. 109a2fc made the one-review rule span both writers.
test('mixed writer and moderation histories retain one review per reviewer/property and publish the modelled subset',async t=>{
  const f=await fixture({reviewAccessMode:'ENABLED'});t.after(f.close);
  await f.setPolicy({reviewsEnabled:true,publicReviews:true});
  await f.db.prepare("INSERT INTO oauth_identities(provider,subject,user_id) VALUES ('google',?,?)").run('local-reviewer-'+f.users.unverified.id,f.users.unverified.id);
  const next=randomInt(0x109a2fc), model=[];
  const submit=(source,villa,session,rating,content)=>source==='legacy'
    ? f.request('/reviews',{qr:villa.qr,rating,content},session)
    : f.request('/phase2/reviews',{villaId:villa.id,rating,content},session);
  async function moderate(record,status){
    const payload={status,reason:'Synthetic editorial decision',...(status==='published'?{}:{reasonCode:'privacy'})};
    if(record.source==='legacy')await f.expect('/admin/reviews/'+record.id+'/moderate',payload,f.sessions.admin);
    else await f.expect('/phase2/moderate',{...payload,id:record.id},f.sessions.admin);
    record.published=status==='published';
  }
  async function assertPublic(villa,legacy,phase2){
    const expected=model.filter(r=>r.villa===villa && r.published && (r.source==='legacy'?legacy:phase2));
    const view=await f.expect('/public/reviews?qr='+villa.qr);
    assert.deepEqual(view.reviews.map(r=>r.id).sort(),expected.map(r=>r.id).sort(),`${villa.package_id}, legacy=${legacy}, phase2=${phase2}`);
    assert.equal(view.summary.count,expected.length);
    for(const r of view.reviews){
      const original=expected.find(entry=>entry.id===r.id);
      assert.equal(r.content,original.content);assert.equal(r.rating,original.rating);
      assert.equal(r.author,original.source==='legacy'?'S…':'Member');
      assert.equal(Object.hasOwn(r,'history'),false);
      assert.equal(Object.hasOwn(r,'reviewedBy'),false);
      assert.equal(Object.hasOwn(r,'userId'),false);
    }
  }
  for(const [index,villa] of f.villas.entries()){
    for(const [actor,session] of [f.sessions.reviewer,f.sessions.unverified].entries()){
      const source=(index+actor)%2?'modern':'legacy', rating=1+next(5), content=`Synthetic ${source} ${index}-${actor}`;
      const first=await submit(source,villa,session,rating,content);
      assert.equal(first.status,200);
      model.push({id:first.body.review.id,source,villa,session,rating,content,published:false});
      const duplicate=await submit(source==='legacy'?'modern':'legacy',villa,session,rating,'Synthetic second submission');
      assert.equal(duplicate.status,409);
    }
    await assertPublic(villa,true,true);
  }
  for(const record of model)await moderate(record,'published');
  for(const villa of f.villas)await assertPublic(villa,true,true);
  for(const [index,record] of model.entries()){
    if(index%3===0){
      await moderate(record,record.source==='legacy'?'more_info':'changes');
      assert.equal((await submit(record.source==='legacy'?'modern':'legacy',record.villa,record.session,record.rating,record.content)).status,409);
      await moderate(record,'published');
    }else if(index%3===1)await moderate(record,'rejected');
  }
  for(const reviewsEnabled of choices)for(const publicReviews of choices){
    await f.setPolicy({reviewsEnabled,publicReviews});
    for(const legacy of choices){
      f.config.reviewAccessMode=legacy?'ENABLED':'DISABLED';
      for(const villa of f.villas)await assertPublic(villa,legacy,reviewsEnabled && publicReviews);
    }
  }
  const stored=await f.db.prepare("SELECT value FROM system_settings WHERE key LIKE 'customer_review:%' OR key LIKE 'phase2:v1:review:%'").all();
  assert.deepEqual(stored.map(r=>JSON.parse(r.value).id).sort(),model.map(r=>r.id).sort());
});

// 8d464bd made company approval the sole start of each new, 30-day paid entitlement.
for(const [i,offset] of [-1,0,1].entries())test(`renewal and rejection preserve history at expiry ${offset} ms`,async t=>{
  const f=await fixture();t.after(f.close);await addFixtureFinance(f);
  await f.setPolicy({...approvedTestBilling,vatMode:'EXCLUSIVE',vatBasisPoints:700,paidStartRule:'COMPANY_APPROVAL'});
  const villa=f.villas[i+1], grants=new Map();
  const decide=(o,decision)=>f.request('/phase2/company-decisions',{orderId:o.id,decision,revision:o.companyRevision,reason:'Synthetic company review'},f.sessions.finance);
  const savedGrant=async id=>JSON.parse((await f.db.prepare('SELECT value FROM system_settings WHERE key=?').get('phase2:v1:grant:'+id)).value);
  async function assertQr(expiry){
    const response=await f.request('/public/qr/'+villa.qr);
    assert.equal(response.status,f.now()<expiry?200:404);
    if(response.status===200)assert.equal(response.body.qr,villa.qr);
  }
  async function approve(order){
    const at=f.now(),result=await decide(order,'APPROVED');
    assert.equal(result.status,200);
    const id=result.body.order.grantId, grant=await savedGrant(id);
    assert.equal(grant.orderId,order.id);
    assert.equal(Date.parse(grant.startsAt),at);assert.equal(Date.parse(grant.billingStartsAt),at);
    assert.equal(Date.parse(grant.endsAt),at+30*day);
    assert.equal(grant.switchingPolicy.unusedDaysCarryover,0);assert.equal(grant.switchingPolicy.balanceCarryoverSatang,0);
    const replay=await decide(order,'APPROVED');
    assert.equal(replay.status,200);assert.equal(replay.body.duplicate,true);assert.equal(replay.body.order.grantId,id);
    grants.set(id,grant);
    return at+30*day;
  }
  const first=(await f.buy(villa,'starter')).order;
  assert.equal((await decide(first,'APPROVED')).status,409);
  const paid=(await f.settle(first,'succeeded')).order;
  assert.equal(paid.grantId,null);
  f.advance(1000+i);const oldExpiry=await approve(paid);
  f.advance(oldExpiry+offset-f.now());await assertQr(oldExpiry);
  const rejected=(await f.buy(villa,'pro')).order;
  const unpaid=(await f.settle(rejected,['failed','cancelled','pending'][i])).order;
  assert.equal((await decide(unpaid,'APPROVED')).status,409);
  const declined=await decide(unpaid,'REJECTED');
  assert.equal(declined.status,200);assert.equal(declined.body.order.grantId,null);
  assert.equal((await decide(unpaid,'REJECTED')).body.duplicate,true);
  await assertQr(oldExpiry);
  const renewal=(await f.buy(villa,['basic','pro','premium'][i])).order;
  const pending=(await f.settle(renewal,'pending')).order;assert.equal(pending.grantId,null);
  f.advance(11+i);await assertQr(oldExpiry);
  const settled=(await f.settle(renewal,'succeeded')).order;
  assert.equal(settled.grantId,null);await assertQr(oldExpiry);
  f.advance(900+i);const newExpiry=await approve(settled);await assertQr(newExpiry);
  for(const [id,snapshot] of grants)assert.deepEqual(await savedGrant(id),snapshot);
  const rows=await f.db.prepare("SELECT value FROM system_settings WHERE key LIKE 'phase2:v1:grant:%'").all();
  assert.deepEqual(rows.map(r=>JSON.parse(r.value)).filter(g=>g.villaId===villa.id).map(g=>g.id).sort(),[...grants.keys()].sort());
  f.advance(newExpiry-f.now()-1);await assertQr(newExpiry);
  f.advance(1);await assertQr(newExpiry);
});

// 38d6420 carried the target-bound configuration through both pure policy layers.
// These connection descriptions are values only. No database driver or request uses them.
test('release configuration propagates owner and operational capabilities for each approved target representation',()=>{
  const target=phase2ProductionTarget;
  for(const release of ['PRODUCTION','PHASE1_PUBLIC'])for(const enabled of choices)for(const owner of choices)
  for(const operations of choices)for(const grants of choices)for(const pooled of choices)for(const ssl of ['require','verify-full']){
    const host=pooled?target.host.replace('.', '-pooler.'):target.host;
    const env={NODE_ENV:'production',APP_ENV:'production',VERCEL_ENV:'production',VERCEL_PROJECT_ID:target.projectId,
      APP_URL:'https://www.villacheckth.com',DATABASE_URL:`postgresql://${target.role}:fixture-only@${host}/${target.database}?sslmode=${ssl}`,
      PRODUCTION_RELEASE_MODE:release,PUBLIC_PHASE1_RELEASE_APPROVAL:'OWNER_DIRECTIVE:SYNTHETIC_LOCAL_TEST',
      BUSINESS_INITIALIZATION_MODE:'EXISTING_CATALOG',PAYMENT_ACCESS_MODE:'DISABLED',OMISE_TEST_ENABLED:'false',DEMO_MODE:'false',
      SEED_DEMO_ACCOUNTS:'false',SEED_PUBLIC_DEMO_DATA:'false',COOKIE_SECURE:'true',OTP_SECRET:'SYNTHETIC_LOCAL_ONLY_'.repeat(2),
      PHASE2_ENABLED:String(enabled),PHASE2_SANDBOX_ENABLED:'false',PHASE2_EMAIL_ENABLED:'false',PHASE2_OWNER_QA_READ_ENABLED:'false',
      PHASE2_OWNER_CAPABILITY_CANDIDATE_ENABLED:String(owner),
      PHASE2_PRODUCTION_RELEASE_APPROVAL:owner?productionOwnerApproval:'USER_REQUEST:PHASE2_RELEASE_20261118',
      ...(owner?{PHASE2_PRODUCTION_OWNER_APPROVAL:productionOwnerApproval,PHASE2_OWNER_CAPABILITY_APPROVAL_REFERENCE:productionOwnerApproval}:{}),
      PHASE2_PRODUCTION_OPERATIONS_APPROVAL:operations?productionOperationsApproval:'',
      PHASE2_PRODUCTION_OWNER_GRANTS_APPROVAL:grants?productionOwnerGrantsApproval:''};
    const p=productionRuntimePolicy(env),ctx=JSON.stringify({release,enabled,owner,operations,grants,pooled,ssl});
    assert.equal(p.releaseMode,release,ctx);
    assert.equal(Boolean(p.phase2ProductionCoreOnly),enabled,ctx);
    assert.equal(Boolean(p.phase2ProductionOwnerMode),enabled&&owner,ctx);
    assert.equal(Boolean(p.phase2ProductionOperationalManagement),enabled&&owner&&operations,ctx);
    assert.equal(Boolean(p.phase2ProductionOwnerGrantsApproved),enabled&&owner&&grants,ctx);
    for(const [method,resource,expected] of [
      ['GET','catalog',enabled],['HEAD','reviews',enabled],['POST','owner-session',enabled&&owner],
      ['POST','moderate',enabled&&owner&&operations],['POST','company-decisions',false],['POST','orders',false],
    ])assert.equal(productionRequestAllowed(method,'/api/phase2/'+resource,release,p),expected,ctx+' '+resource);
    if(enabled){
      const inner={...p,appEnvironment:'production',productionRuntime:true,phase2SandboxEnabled:false};
      requirePhase2(inner);
      requirePhase2Database({dialect:'postgres',connectionIdentity:{host,database:target.database,role:target.role}},inner);
      assert.throws(()=>requirePhase2Database({dialect:'postgres',connectionIdentity:{host,database:'different-fixture',role:target.role}},inner));
      assert.throws(()=>productionRuntimePolicy({...env,VERCEL_PROJECT_ID:'different-fixture'}));
    }
  }
});
