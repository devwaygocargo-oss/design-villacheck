import assert from 'node:assert/strict';
import test from 'node:test';
import {generateMetadata} from '../../app/villa/[slug]/page.tsx';
import {adminLoginTarget} from '../../src/navigation.ts';
import {propertySearchHref, readPropertySearch, safePropertySearchReturn} from '../../src/public-search.ts';
import {publicVillaHref, qrReference, villaReferenceFromSlug, villaVerificationUrl} from '../../src/qrReference.ts';
import {homepageMetadata, publicSiteOrigin, sharingMetadata} from '../../src/site-metadata.ts';
import {bannerDisplayStatus, carouselBanners, selectEditorialBanner} from '../../server/banner-display.mjs';
import {bannerMedia, localizedBanner} from '../../server/banner-language.mjs';
import {carouselIntervalMs} from '../../server/carousel-timing.mjs';
import {carouselTimingFromRow} from '../../server/carousel-settings.mjs';
import {companySocialSummary} from '../../server/phase2-latest-decisions.mjs';
import {phase2Capabilities, validatePhase2Policy} from '../../server/phase2-policy.mjs';
import {publicLoginHash, publicLoginReturn} from '../../server/public-login-return.mjs';
import {isVillaReference} from '../../server/villa-reference.mjs';

const names=['บ้านริมทะเล สระว่ายน้ำ','Café Jardin','Κήπος','邸宅','Villa/?#~','', '𐐀'.repeat(71)];
const places=['ภูเก็ต','เชียงใหม่','กระบี่','Phuket','จันทบุรี'];
const groups=['small','medium','large','unknown',''];
const statuses=['ตรวจสอบข้อมูลแล้ว','รอตรวจสอบ',''];
const qrFor=index=>`VC-fixture-${index.toString(36).padStart(4,'0')}`;

test('property links round-trip legacy and canonical QR IDs and preserve only local search filters',()=>{
  for(let index=0;index<84;index++){
    const qr=qrFor(index);
    const name=names[index%names.length];
    const searchableName=Array.from(name).slice(0,34).join('')||'Villa';
    const filters={query:`${searchableName} ${index}`,province:places[(index*3)%places.length],guests:groups[index%groups.length],status:statuses[index%statuses.length],sort:index%2?'A–Z':'ล่าสุด'};
    const from=propertySearchHref(filters);
    const canonical=new URL(publicVillaHref(qr,name,from),publicSiteOrigin);
    const slug=decodeURIComponent(canonical.pathname.split('/').at(-1));

    assert.equal(canonical.origin,publicSiteOrigin);
    assert.equal(canonical.hash,'');
    assert.equal(canonical.pathname.split('/').length,3);
    assert.equal(villaReferenceFromSlug(slug),qr);
    assert.equal(qrReference(canonical.href),qr);
    assert.equal(qrReference(villaVerificationUrl(`${publicSiteOrigin}/old?ignored=1`,qr)),qr);
    assert.equal(safePropertySearchReturn(canonical.searchParams.get('from')),from);
    assert.deepEqual(readPropertySearch(new URL(from,publicSiteOrigin).searchParams),filters);
    assert.equal(new URL(publicVillaHref(qr,name),publicSiteOrigin).search,'');
    assert.equal(safePropertySearchReturn(`${from}${from.includes('?')?'&':'?'}unused=secret`),from);
  }
  for(const target of ['https://different.invalid/search','//different.invalid/search','/admin','/search-other','/%73earch','/search#page=admin','javascript:fixture','/\\different.invalid/search']){
    assert.equal(safePropertySearchReturn(target),'/search',target);
  }
});

test('search URL length limits do not split supplementary Unicode characters',()=>{
  const supplementary=['𐐷','🚲','𠀋','𝒳'];
  for(const [param,field,limit] of [['q','query',120],['province','province',100]]){
    for(const symbol of supplementary){
      const fitting='a'.repeat(limit-2)+symbol;
      const splitPrefix='a'.repeat(limit-1);
      for(const [value,expected] of [[fitting+'tail',fitting],[splitPrefix+symbol+'tail',splitPrefix]]){
        assert.equal(readPropertySearch(new URLSearchParams({[param]:value}))[field],expected);
        const url=new URL(propertySearchHref({[field]:value}),publicSiteOrigin);
        assert.equal(url.searchParams.get(param),expected);
        assert.equal(safePropertySearchReturn(url.pathname+url.search),url.pathname+url.search);
      }
    }
  }
});

test('registry-compatible short QR references round-trip through login, scan and canonical links',()=>{
  for(const suffix of ['A','bc','A-z','a'.repeat(100)]){
    const exact=`VC-${suffix}`;
    assert.equal(isVillaReference(exact),true);
    const alternatePrefix=`vc-${suffix}`;
    assert.equal(isVillaReference(alternatePrefix),false);
    for(const qr of [exact,alternatePrefix]){
      assert.equal(qrReference(qr),qr);
      assert.equal(qrReference(villaVerificationUrl(publicSiteOrigin,qr)),qr);
      assert.equal(qrReference(new URL(publicVillaHref(qr,'Villa'),publicSiteOrigin).href),qr);
      assert.deepEqual(publicLoginReturn(qr),{page:'verify',item:qr});
    }
  }
  for(const invalid of ['VC-','VC-á','VC-/','VC-abc?item=other','VC-'+ 'a'.repeat(101)]){
    assert.equal(isVillaReference(invalid),false);
    assert.equal(qrReference(invalid),null);
    assert.equal(publicVillaHref(invalid,'Villa'),'/search');
    assert.equal(publicLoginReturn(invalid).page,'user-dashboard');
  }
});

test('generated public and staff sign-in destinations stay in their separate route allowlists',()=>{
  const allowed=['admin-dashboard','admin-cms','admin-villa-page','admin-tickets','admin-users'];
  const disallowed=['owner-dashboard','user-precheck','admin-login','admin-unknown','/admin','https://different.invalid','//different.invalid',''];
  for(let index=0;index<35;index++){
    const item=qrFor(index);
    const next=allowed[index%allowed.length];
    const encoded=new URLSearchParams({next,item});
    assert.deepEqual(adminLoginTarget(encoded.toString()),{page:next,item});
    encoded.set('item',`${item}/outside`);
    assert.deepEqual(adminLoginTarget(encoded.toString()),{page:next,item:''});
    encoded.set('next',disallowed[index%disallowed.length]);
    assert.equal(adminLoginTarget(encoded.toString()),null);

    for(const [input,page] of [[item,'verify'],[`precheck:${item}`,'user-precheck']]){
      assert.deepEqual(publicLoginReturn(input),{page,item});
      const restored=new URLSearchParams(publicLoginHash(input).slice(1));
      assert.equal(restored.get('page'),page);
      assert.equal(restored.get('item'),item);
    }
    assert.deepEqual(publicLoginReturn(`precheck:${item}&page=admin`),{page:'user-dashboard',item:''});
  }
  assert.deepEqual(publicLoginReturn('precheck:'),{page:'user-precheck',item:''});
});

test('homepage sharing mirrors the intended title and description in both providers',()=>{
  for(const [index,name] of names.entries()){
    const title=index?`${name} | VillaCheck`:homepageMetadata.title;
    const description=index?`ข้อมูลที่พัก ${places[index%places.length]}`:homepageMetadata.description;
    const {openGraph,twitter}=sharingMetadata(title,description);
    assert.equal(openGraph.title,title);
    assert.equal(twitter.title,title);
    assert.equal(openGraph.description,description);
    assert.equal(twitter.description,description);
    assert.equal(openGraph.images[0].url,twitter.images[0]);
    assert.equal(new URL(openGraph.images[0].url,publicSiteOrigin).origin,publicSiteOrigin);
    assert.equal(openGraph.locale,'th_TH');
  }
});

test('property metadata uses fixed-origin published records and fails closed for hidden, invalid and wrong-target data',async t=>{
  const saved={APP_ENV:process.env.APP_ENV,APP_URL:process.env.APP_URL};
  t.after(()=>{
    for(const [key,value] of Object.entries(saved)){
      if(value===undefined)delete process.env[key];else process.env[key]=value;
    }
  });
  process.env.APP_ENV='production';
  process.env.APP_URL=publicSiteOrigin;
  const imagePath='/api/public/villa-photo/11111111-aaaa-4bbb-8ccc-222222222222';
  const slugFor=qr=>({params:Promise.resolve({slug:qr})});
  let body, redirectFrom;
  const mockFetch=t.mock.method(globalThis,'fetch',async (url,options)=>{
    assert.equal(url.origin,publicSiteOrigin);
    assert.equal(options.cache,'no-store');
    assert.equal(options.redirect,'manual');
    if(url.pathname===`/api/public/qr/${redirectFrom}`){
      return new Response(null,{status:307,headers:{Location:`/api/public/qr/${body.qr}`}});
    }
    assert.equal(url.pathname,`/api/public/qr/${body.qr}`);
    return Response.json(body);
  });
  for(let index=0;index<21;index++){
    const qr=qrFor(index);
    const name=names[index%names.length]||'Villa';
    const next=['VC-A','VC-b2','VC-C3z'][index]||qrFor(index+90);
    body={qr:next,name,nameEn:'Fixture House',province:places[index%places.length],status:'approved',valid:true,qrStatus:'ACTIVE',photoUrl:index%2?imagePath:'https://outside.invalid/image.jpg'};
    redirectFrom=qr;
    const meta=await generateMetadata(slugFor(qr));
    assert.equal(meta.alternates.canonical,new URL(publicVillaHref(next,'Fixture House'),publicSiteOrigin).href);
    assert.equal(meta.openGraph.url.href,meta.alternates.canonical);
    assert.equal(meta.title,`${name} | VillaCheck`);
    assert.equal(meta.openGraph.title,meta.twitter.title);
    assert.equal(meta.openGraph.images[0]?.url,index%2?publicSiteOrigin+imagePath:undefined);

    for(const hidden of [{status:'pending'},{valid:false},{qrStatus:'SUSPENDED'},{demoImage:true},{name:' '}]){
      const active=body;
      body={...active,...hidden};
      const hiddenMeta=await generateMetadata(slugFor(qr));
      assert.deepEqual(hiddenMeta.robots,{index:false,follow:false});
      assert.equal(hiddenMeta.openGraph,undefined);
      assert.equal(hiddenMeta.alternates,undefined);
      body=active;
    }
  }
  const count=mockFetch.mock.callCount();
  for(const target of ['https://outside.invalid','https://www.villacheckth.com/special','http://127.0.0.1:54321','https://demo:metadata@www.villacheckth.com']){
    process.env.APP_URL=target;
    assert.equal((await generateMetadata(slugFor(qrFor(1)))).robots.index,false);
  }
  assert.equal(mockFetch.mock.callCount(),count,'A wrong origin must never be fetched');
});

test('generated editorial and ad schedules use half-open timing, approval, entitlement and hero visibility',()=>{
  const start=Date.parse('2026-11-23T01:00:00Z');
  for(let index=0;index<36;index++){
    const duration=(index+1)*1000;
    const ad={id:`ad-${index}`,kind:'ad',category:'home',placement:'home',order:0,visible:true,approved:true,eligible:true,startsAt:new Date(start).toISOString(),endsAt:new Date(start+duration).toISOString()};
    const hidden=[{...ad,id:'unapproved',approved:false},{...ad,id:'no-rights',eligible:false},{...ad,id:'turned-off',visible:false}];
    const home={images:['/banner.jpg'],title:'Estate',description:'Editorial',sections:[{id:'hero',visible:true}],introVisible:index%2===0};
    const mode={bannerSource:'mixed'};
    const ads=[...hidden,ad];
    for(const [now,visible] of [[start-1,false],[start,true],[start+duration-1,true],[start+duration,false]]){
      const output=carouselBanners(home,mode,ads,now);
      assert.equal(output.some(banner=>banner.id===ad.id),visible);
      assert(output.every(banner=>!hidden.some(item=>item.id===banner.id)));
      assert.equal(bannerDisplayStatus(ad,home,mode,ads,now)==='อยู่ในชุด Carousel',visible);
      assert.deepEqual(carouselBanners({...home,sections:[{id:'hero',visible:false}]},mode,ads,now),[]);
      assert(carouselBanners(home,{bannerSource:'editorial-first'},ads,now).every(banner=>banner.id!==ad.id));
      for(const bannerSource of ['advertisers-first','mixed','editorial-first']){
        const ids=carouselBanners({...home,introVisible:true},{bannerSource},ads,now).map(banner=>banner.id);
        assert.deepEqual(ids,visible&&bannerSource!=='editorial-first'?['villacheck-intro',ad.id]:['villacheck-intro']);
      }
    }
    const editorial=selectEditorialBanner(home,'legacy-slide-0');
    assert.equal(editorial.introVisible,false);
    assert.equal(editorial.banners.filter(banner=>banner.visible).length,1);
  }
});

test('generated timing versions and localized banner assets preserve the intended published carousel media',()=>{
  const timings=[1999,2000,2501,3000,6010,59999,60000,60001,2999.5,'2500',null,NaN];
  for(const [index,value] of timings.entries()){
    const valid=Number.isInteger(value)&&value>=2000&&value<=60000;
    assert.equal(carouselIntervalMs(value),valid?value:3000);
    assert.deepEqual(carouselTimingFromRow(undefined,value),{version:0,intervalMs:valid?value:3000});
    const row={value:JSON.stringify({version:index+1,intervalMs:value})};
    if(valid)assert.deepEqual(carouselTimingFromRow(row,6000),{version:index+1,intervalMs:value});
    else assert.throws(()=>carouselTimingFromRow(row,6000),{status:503});
  }
  for(const value of ['{invalid','',null,'null','[]','true','"3000"',JSON.stringify({version:'1',intervalMs:3000})]){
    assert.throws(()=>carouselTimingFromRow({value},3000),{status:503,message:'Carousel timing configuration invalid'});
  }
  for(let index=0;index<24;index++){
    const englishDesktop=index%2===0?`/eng-${index}.jpg`:'';
    const englishMobile=index%3===0?`/eng-mobile-${index}.jpg`:'';
    const thai={image:`/th-${index}.jpg`,mobileImage:`/th-mobile-${index}.jpg`,title:'ชื่อภาษาไทย',en:{title:index%2?'English title':'',image:englishDesktop,mobileImage:englishMobile}};
    const english=localizedBanner(thai,'en');
    assert.equal(localizedBanner(thai,'th'),thai);
    assert.equal(english.image,englishDesktop||thai.image);
    assert.equal(english.mobileImage,englishMobile||(englishDesktop?'':thai.mobileImage));
    assert.equal(english.title,thai.en.title);
    assert.deepEqual(bannerMedia(thai),[thai.image,thai.mobileImage,englishDesktop,englishMobile].filter(Boolean));
  }
});

test('generated social publication records remain Facebook-only and scoped to an eligible published row',async()=>{
  const approved={approvalReference:'SYNTHETIC_POLICY_FOR_TEST'};
  for(const channels of [[],['facebook']])assert.deepEqual(validatePhase2Policy({...approved,premiumChannels:channels}).premiumChannels,channels);
  for(const channels of [['instagram'],['facebook','youtube'],['facebook','facebook'],['Facebook'],['tiktok']])assert.throws(()=>validatePhase2Policy({...approved,premiumChannels:channels}),{status:400});
  for(const plan of ['basic','starter','pro','premium','unrecognized']){
    const cap=phase2Capabilities(plan);
    assert.equal(cap.socialImage,['pro','premium'].includes(plan)?1:0);
    assert.equal(cap.socialVideo,plan==='premium'?1:0);
  }

  const now=Date.parse('2026-11-23T01:00:00Z');
  const villa={id:'fixture-property',owner_id:'fixture-owner'};
  const jobs=Array.from({length:16},(_,index)=>({id:`allowed-${index}`,villaId:villa.id,ownerId:villa.owner_id,postUrl:`https://${index%2?'www.':''}facebook.com/posts/${index}`,channel:'facebook',kind:index%2?'image':'video',status:'published',publishedAt:new Date(now-index*1000).toISOString()}));
  const invalid=[{ownerId:'different-owner'},{villaId:'different-property'},{channel:'instagram'},{status:'scheduled'},{publishedAt:new Date(now+1).toISOString()},{publishedAt:'unknown'},{postUrl:'http://facebook.com/fixture'},{postUrl:'https://login:fixture@facebook.com/fixture'},{postUrl:'https://facebook.com.different.invalid/fixture'}];
  const rows=[...jobs,...jobs.flatMap((job,index)=>invalid.map((change,i)=>({...job,...change,id:`blocked-${index}-${i}`})))];
  const db={prepare(sql){
    if(sql.includes('phase2:v1:social:%'))return {all:async()=>rows.map(job=>({value:JSON.stringify(job)}))};
    if(sql.includes('phase2:v1:grant:%'))return {all:async()=>[]};
    assert.fail(`Unexpected query in synthetic read fixture: ${sql}`);
  }};
  const [result]=await companySocialSummary(db,[villa],{},approved,now);
  assert.equal(result.fulfillment,'COMPANY_MANAGED');
  assert.deepEqual(result.publications.map(publication=>publication.id),jobs.map(job=>job.id));
  assert(result.publications.every(publication=>Object.keys(publication).sort().join(',')==='channel,id,kind,postUrl,publishedAt'));
});
