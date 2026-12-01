import test, {type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import {currentAccount,api,ApiError,authenticate} from '../../src/api';
// Synthetic HTTP boundary only; never reads browser sessions or external services.
test('Owner routes use Admin account and explicit bind; errors never become successful bindings',async()=>{
 const originalFetch=globalThis.fetch;
 const originalWindow=globalThis.window;
 const originalDocument=globalThis.document;
 globalThis.document={documentElement:{lang:"th"}} as unknown as Document;
 const calls:{path:string;portal:string|null;method:string}[]=[];
 let status=200;
 globalThis.window={location:{pathname:'/owner',search:'',hash:''}} as unknown as Window & typeof globalThis;
 globalThis.fetch=async(input,options)=>{
  calls.push({path:String(input),portal:new Headers(options?.headers).get('X-VillaCheck-Portal'),method:options?.method||'GET'});
  return new Response(JSON.stringify(status===200?{user:{id:'synthetic',role:'admin'},csrf:'synthetic-local-only',bound:true}:{error:status===401?'กรุณาเข้าสู่ระบบ':'Forbidden'}),{status,headers:{'content-type':'application/json'}});
 };
 try{
  for(const path of ['/owner','/owner/login','/admin']){
   window.location.pathname=path;
   await currentAccount();
   assert.equal(calls.at(-1)?.path,'/api/auth/admin-me');
   assert.equal(calls.at(-1)?.portal,'admin');
  }
  window.location.pathname='/owner';window.location.search='?context=admin';
  await currentAccount();await api('/phase2/owner-session',{});
  assert.deepEqual(calls.at(-1),{path:'/api/phase2/owner-session',portal:'admin',method:'POST'});
  for(status of [401,403]){
   await assert.rejects(currentAccount(),e=>e instanceof ApiError&&e.status===status);
   await assert.rejects(api('/phase2/owner-session',{}),e=>e instanceof ApiError&&e.status===status);
  }
  status=200;window.location.pathname='/dashboard';window.location.search='';await currentAccount();
  assert.equal(calls.at(-1)?.path,'/api/auth/me');assert.equal(calls.at(-1)?.portal,'user');
 }finally{globalThis.fetch=originalFetch;globalThis.window=originalWindow;globalThis.document=originalDocument;}
});

type Portal = 'user'|'merchant'|'admin';
type Route = {url:string;portal:Portal};
const routes:Route[]=[
  {url:'/',portal:'user'},{url:'/search',portal:'user'},{url:'/#page=owner-guide',portal:'user'},
  {url:'/#page=owner-auth',portal:'user'},{url:'/#page=owner-registration',portal:'user'},
  {url:'/dashboard#page=user-precheck',portal:'user'},{url:'/merchant',portal:'merchant'},
  {url:'/#page=owner-dashboard',portal:'merchant'},{url:'/admin/login',portal:'admin'},
  {url:'/admin#page=admin-leads',portal:'admin'},{url:'/owner',portal:'admin'},
  {url:'/owner?context=admin',portal:'admin'},{url:'/owner/login',portal:'admin'},
];
const accountPath=(portal:Portal)=>portal==='admin'?'/api/auth/admin-me':'/api/auth/me';
const tokenFor=(portal:Portal)=>portal==='admin'?'synthetic-staff-context':'synthetic-customer-context';
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});
function identity(portal:Portal,id=portal==='admin'?'fixture-staff':'fixture-member') {
 return {user:{id,role:portal==='admin'?'admin':'user',primaryRole:portal==='admin'?'admin':'user',
   unifiedAuthEnabled:true,capabilities:{user:portal!=='admin',merchant:portal!=='admin'}},csrf:tokenFor(portal)};
}
function browser(t:TestContext) {
 const previousWindow=globalThis.window, previousDocument=globalThis.document, previousFetch=globalThis.fetch;
 const local=Object.assign(new EventTarget(),{location:new URL('http://fixture.invalid/')});
 globalThis.window=local as unknown as Window & typeof globalThis;
 globalThis.document={documentElement:{lang:'en'}} as unknown as Document;
 t.after(()=>{globalThis.fetch=previousFetch;globalThis.document=previousDocument;globalThis.window=previousWindow;});
 return (url:string)=>{local.location=new URL(url,'http://fixture.invalid');};
}

test('ordered route transitions select the account and role belonging to the destination',async t=>{
 const go=browser(t);
 let expected:Portal='user';
 globalThis.fetch=async(input,options)=>{
   assert.equal(String(input),accountPath(expected));
   assert.equal(options?.method,'GET');
   assert.equal(options?.credentials,'same-origin');
   assert.equal(new Headers(options?.headers).get('X-VillaCheck-Portal'),expected);
   return json(identity(expected));
 };
 for(const from of routes)for(const to of routes)for(const route of [from,to]){
   expected=route.portal;go(route.url);
   const account=await currentAccount();
   assert.equal(account.role,route.portal,`${from.url} → ${route.url}`);
   assert.equal(account.id,route.portal==='admin'?'fixture-staff':'fixture-member');
 }
});

type HeldRead = {path:string;portal:Portal;respond:(response:Response)=>void};
function holdReads(onWrite?:(path:string,headers:Headers)=>Response) {
 const reads:HeldRead[]=[];
 globalThis.fetch=(input,options)=>{
   const path=String(input),headers=new Headers(options?.headers),portal=headers.get('X-VillaCheck-Portal') as Portal;
   if(options?.method==='POST' && onWrite)return Promise.resolve(onWrite(path,headers));
   assert.equal(options?.method,'GET');
   return new Promise(resolve=>reads.push({path,portal,respond:resolve}));
 };
 return reads;
}

test('in-flight reads project for their caller and identical simultaneous reads coalesce',async t=>{
 const go=browser(t);
 for(const [from,to] of [[routes[0],routes[6]],[routes[6],routes[0]],[routes[10],routes[9]]]){
   const reads=holdReads();
   go(from.url);const first=currentAccount(),same=currentAccount();
   assert.equal(reads.length,1,'two identical reads should share the request');
   go(to.url);const last=currentAccount();
   for(const read of [...reads].reverse())read.respond(json(identity(read.portal)));
   assert.equal((await first).role,from.portal);
   assert.equal((await same).role,from.portal);
   assert.equal((await last).role,to.portal);
 }
});

test('older member and staff reads do not break normal follow-up actions in the current workspace',async t=>{
 const go=browser(t);
 const switches: [Route,Route,string][]=[
   [{url:'/dashboard',portal:'user'},{url:'/owner?context=admin',portal:'admin'},'/phase2/owner-session'],
   [{url:'/owner',portal:'admin'},{url:'/merchant',portal:'merchant'},'/merchant/profile'],
 ];
 for(const [from,to,action] of switches){
   const reads=holdReads((path,headers)=>{
     assert.equal(path,'/api'+action);
     const matches=headers.get('X-VillaCheck-Portal')===to.portal && headers.get('X-CSRF-Token')===tokenFor(to.portal);
     return matches?json({ok:true}):json({error:'Fixture workspace changed'},403);
   });
   go(from.url);const old=currentAccount().then(account=>account.role,error=>error);
   go(to.url);const current=currentAccount();
   assert.equal(reads.length,2);
   const latest=reads.find(read=>read.path===accountPath(to.portal))!;
   const earlier=reads.find(read=>read.path===accountPath(from.portal))!;
   latest.respond(json(identity(to.portal)));assert.equal((await current).role,to.portal);
   earlier.respond(json(identity(from.portal)));
   const stale=await old;
   assert.ok(stale===from.portal || stale instanceof ApiError && stale.status===409);
   assert.equal((await api<{ok:boolean}>(action,{})).ok,true,`${from.url} → ${to.url}`);
 }
});

test('read errors can be retried and a pre-sign-in response cannot replace the new account',async t=>{
 const go=browser(t);
 for(const route of [routes[0],routes[6],routes[10],routes[9]])for(const status of [401,403,503]){
   go(route.url);
   const reads=holdReads();
   const failed=assert.rejects(currentAccount(),e=>e instanceof ApiError && e.status===status);
   reads[0].respond(json({error:'Synthetic unavailable'},status));await failed;
   const fresh=currentAccount();assert.equal(reads.length,2);
   reads[1].respond(json(identity(route.portal)));assert.equal((await fresh).role,route.portal);
 }
 go('/dashboard');
 const reads=holdReads(path=>{assert.equal(path,'/api/auth/login');return json(identity('user','new-member'));});
 const stale=assert.rejects(currentAccount(),e=>e instanceof ApiError && e.status===409);
 await authenticate('fixture@example.test','synthetic-local-only-password');
 const fresh=currentAccount();assert.equal(reads.length,2);
 reads[1].respond(json(identity('user','new-member')));assert.equal((await fresh).id,'new-member');
 reads[0].respond(json(identity('user','previous-member')));await stale;
});
