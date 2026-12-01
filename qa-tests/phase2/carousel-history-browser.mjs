import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import next from 'next';
import {chromium} from '../../tools/qa/node_modules/playwright-core/index.mjs';
import {cmsDefaults} from '../../server/cms-defaults.mjs';

const start=Date.UTC(2030,0,1,12), interval=2000;
const picture=id=>'/__carousel_fixture__/'+id+'.svg';
function banner(id,overrides={}) {
  return {id,title:'QA '+id,description:'',label:'',href:'',image:picture(id),mobileImage:picture(id+'-mobile'),
    en:{title:'EN '+id,image:picture(id+'-en'),mobileImage:picture(id+'-en-mobile')},
    visible:true,sponsored:true,approved:true,eligible:true,...overrides};
}

const cms=structuredClone(cmsDefaults);
Object.assign(cms.home,{introVisible:true,introImage:picture('intro'),introMobileImage:picture('intro-mobile'),
  title:'QA intro',description:'',slideIntervalMs:interval,banners:[],en:{title:'EN intro',image:picture('intro-en'),mobileImage:picture('intro-en-mobile')}});
cms.presentation.bannerSource='advertisers-first';
const boundary=new Date(start+120_000).toISOString();
const svg='<svg xmlns="http://www.w3.org/2000/svg" width="640" height="320"><rect width="640" height="320" fill="#176374"/></svg>';

// Serve the built homepage and static chunks. All API data and banner images stay in this fixture.
process.env.NEXT_TELEMETRY_DISABLED='1';
const web=next({dev:false,hostname:'127.0.0.1'}), handle=web.getRequestHandler();
let browser,server,ads=[];
try {
  await web.prepare();
  server=createServer((req,res)=>{
    const {pathname}=new URL(req.url,'http://localhost');
    if(pathname.startsWith('/__carousel_fixture__/')){res.writeHead(200,{'Content-Type':'image/svg+xml'});res.end(svg);return;}
    const data={
      '/api/public/cms':{revision:1,carouselTimingVersion:1,content:cms},'/api/public/advertisements':{advertisements:ads},
      '/api/public/villas':{villas:[]},'/api/config':{businessFeaturesEnabled:true},'/api/auth/me':{error:'Guest'},
    };
    if(pathname.startsWith('/api/')){res.writeHead(pathname==='/api/auth/me'?401:pathname in data?200:404,{'Content-Type':'application/json'});res.end(JSON.stringify(data[pathname]??{}));return;}
    if(pathname==='/'||pathname.startsWith('/_next/static/')){void handle(req,res);return;}
    res.writeHead(404);res.end();
  });
  server.listen(0,'127.0.0.1');await once(server,'listening');
  const base='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({headless:true,channel:'chrome'});
  for(const [width,offset] of [[320,0],[390,3],[1440,7]]) {
    const eligible=Array.from({length:12},(_,i)=>banner('campaign-'+(1+(i+offset)%12),i===0?{endsAt:boundary}:{}));
    ads=[...eligible,banner('starts-later',{startsAt:boundary}),banner('expired',{endsAt:new Date(start-1000).toISOString()}),banner('unapproved',{approved:false}),banner('ineligible',{eligible:false})];
    const expected=eligible.map(item=>item.id);
    const context=await browser.newContext({viewport:{width,height:844},reducedMotion:'no-preference'});
    try {
      await context.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
      const page=await context.newPage();page.setDefaultTimeout(8000);
      await page.clock.install({time:new Date(start)});
      await page.goto(base);
      const hero=page.locator('.vc-banner'), slides=hero.locator('article[data-banner-id]'), dots=hero.locator('.vc-banner-dots button');
      const toggle=hero.locator('.vc-banner-pause'), current=()=>hero.locator('article[aria-hidden="false"]').getAttribute('data-banner-id');
      await dots.nth(expected.length-1).waitFor({state:'attached'});
      assert.deepEqual(await slides.evaluateAll(rows=>rows.map(el=>el.dataset.bannerId)),expected);
      await page.waitForFunction(()=>document.querySelector('.vc-banner .active img')?.naturalWidth>0);
      await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now()+500)));
      const initial=await current();
      await page.clock.runFor(interval+20);
      assert.equal(await current(),expected[(expected.indexOf(initial)+1)%expected.length],'automatic order at '+width);
      await toggle.click();assert.equal(await toggle.getAttribute('aria-pressed'),'true');
      const paused=await current();await page.clock.runFor(interval*2+20);assert.equal(await current(),paused,'pause at '+width);
      await toggle.click();assert.equal(await toggle.getAttribute('aria-pressed'),'false');
      await page.clock.runFor(interval+20);assert.equal(await current(),expected[(expected.indexOf(paused)+1)%expected.length],'explicit resume while focused at '+width);
      await page.emulateMedia({reducedMotion:'reduce'});await page.waitForFunction(()=>document.querySelector('.vc-banner-pause')?.disabled);
      const reduced=await current();await page.clock.runFor(interval*2+20);assert.equal(await current(),reduced,'reduced motion at '+width);
      await dots.last().click();assert.equal(await current(),expected.at(-1));assert.equal(await dots.last().getAttribute('aria-current'),'true');
      const active=hero.locator('article[aria-hidden="false"] img');
      await page.waitForFunction(()=>document.querySelector('.vc-banner .active img')?.naturalWidth>0);
      assert.equal(new URL(await active.evaluate(img=>img.currentSrc)).pathname,picture(expected.at(-1)+(width<768?'-mobile':'')));
      const room=await hero.evaluate(el=>{
        const bounds=el.getBoundingClientRect(),ctrl=el.querySelector('.vc-banner-pause').getBoundingClientRect();
        const dot=el.querySelector('[aria-current=true]').getBoundingClientRect(),track=el.querySelector('.vc-banner-dots'),strip=track.getBoundingClientRect();
        const overflow=[...document.querySelectorAll('main *')].filter(node=>node.clientWidth&&node.getBoundingClientRect().right>innerWidth+1).slice(0,14).map(node=>[node.tagName,node.getAttribute('class'),Math.round(node.getBoundingClientRect().right)]);
        return {viewport:document.documentElement.clientWidth,documentWidth:document.documentElement.scrollWidth,bannerRight:bounds.right,overflow,
          toggleWithin:ctrl.left>=bounds.left-1&&ctrl.right<=bounds.right+1&&ctrl.top>=bounds.top-1&&ctrl.bottom<=bounds.bottom+1,
          stripScrolled:track.scrollWidth>track.clientWidth&&track.scrollLeft>0,dotVisible:dot.left>=strip.left-1&&dot.right<=strip.right+1};
      });
      assert.ok(room.documentWidth<=room.viewport+1&&room.bannerRight<=room.viewport+1&&room.toggleWithin&&room.stripScrolled&&room.dotVisible,JSON.stringify({width,...room}));
      if(width<=1050) await page.locator('.mobile-menu-button').click();
      await page.getByRole('button',{name:'ภาษาอังกฤษ',exact:true}).filter({visible:true}).click();
      if(width<=1050) await page.locator('.mobile-menu-button').click();
      const english=picture(expected.at(-1)+'-en'+(width<768?'-mobile':''));
      await page.waitForFunction(want=>{const img=document.querySelector('.vc-banner .active img');return img?.naturalWidth>0&&new URL(img.currentSrc).pathname===want;},english);
      assert.equal(await current(),expected.at(-1),'selected campaign survives locale change');
      await dots.first().click();await page.clock.fastForward(120_000);
      await slides.filter({hasText:'EN starts-later'}).waitFor({state:'attached'});
      const scheduled=[...expected.slice(1),'starts-later'];
      assert.deepEqual(await slides.evaluateAll(rows=>rows.map(el=>el.dataset.bannerId)),scheduled);
      assert.equal(await current(),scheduled[0],'the first eligible campaign replaces the expired selection');
      await page.reload();
      await dots.nth(scheduled.length-1).waitFor({state:'attached'});
      assert.ok(await toggle.isDisabled(),'initial reduced-motion preference at '+width);
      const reopened=await current();await page.clock.runFor(interval*2+20);assert.equal(await current(),reopened);
      console.log('PASS '+width+'px · rotation, pause/resume, initial/live reduced motion, locale, schedule and layout');
    }finally{await context.close();}
  }
}finally{
  await browser?.close();
  if(server){server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
  await web.close();
}
