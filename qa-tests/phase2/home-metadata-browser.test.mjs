// Run from the repository root after building Next: node --test qa-tests/phase2/home-metadata-browser.test.mjs
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { createServer } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';
import { chromium } from '../../tools/qa/node_modules/playwright-core/index.mjs';
import { cmsDefaults } from '../../server/cms-defaults.mjs';

const homeTitle = 'VillaCheck | เช็กข้อมูลพูลวิลล่าก่อนโอนมัดจำ';
const homeDescription = 'เช็กข้อมูลพูลวิลล่า ช่องทางจอง และชื่อผู้รับเงินก่อนโอนมัดจำกับ VillaCheck ผ่านโปรไฟล์และ Trust QR เจ้าของพูลวิลล่าทดลองใช้งานฟรี 90 วัน';
const cmsName = 'Synthetic CMS alternate site name';
const home = '/#page=home';
const routes = ['/#page=scan', '/#page=contact', '/#page=privacy', '/search'];

async function startBuiltApp(t) {
  assert.ok(existsSync('.next/BUILD_ID'), 'Build the candidate first');
  const reserve = createServer();
  reserve.listen(0, '127.0.0.1');
  await once(reserve, 'listening');
  const {port} = reserve.address();
  await new Promise((resolve, reject) => reserve.close(error => error ? reject(error) : resolve()));
  const origin = 'http://127.0.0.1:' + port;
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
    /^(path|systemroot|windir|temp|tmp|tmpdir)$/i.test(key)));
  const child = spawn(process.execPath, [
    'node_modules/next/dist/bin/next', 'start', '--hostname', '127.0.0.1', '--port', String(port),
  ], {
    env: {...env, APP_ENV: 'test', NEXT_TELEMETRY_DISABLED: '1'},
    stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
  });
  let error = '', log = '';
  child.on('error', value => { error = value.message; });
  for (const stream of [child.stdout, child.stderr]) stream.on('data', chunk => { log = (log + chunk).slice(-3000); });
  t.after(async () => {
    if (child.exitCode !== null || child.signalCode !== null || !child.pid) return;
    const stopped = once(child, 'exit');
    child.kill();
    await stopped;
  });
  for (let attempt = 0; attempt < 80 && child.exitCode === null && !error; attempt++) {
    try { if ((await fetch(origin, {signal: AbortSignal.timeout(500)})).ok) return origin; } catch {}
    await delay(200);
  }
  assert.fail('Candidate did not start on loopback\n' + (error || log));
}

async function publicMocks(context, origin, cmsGate, {villas = [], home = cmsDefaults.home, navigation = cmsDefaults.navigation, siteName = cmsName, articles = cmsDefaults.articles, presentation = cmsDefaults.presentation} = {}) {
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort('blockedbyclient');
    if (!url.pathname.startsWith('/api/')) return route.continue();
    switch (url.pathname) {
      case '/api/public/cms':
        await cmsGate;
        return route.fulfill({json: {
          revision: 1,
          content: {...cmsDefaults, home, navigation, articles, presentation, site: {...cmsDefaults.site, name: siteName, description: 'Alternate CMS description'}},
        }});
      case '/api/public/villas': return route.fulfill({json: {villas}});
      case '/api/public/advertisements': return route.fulfill({json: {advertisements: []}});
      case '/api/config': return route.fulfill({json: {}});
      default: return route.fulfill({status: 401, json: {error: 'Synthetic guest'}});
    }
  });
}

test('signup uses the OTP button style and public menus work from canonical and standalone pages', {timeout: 60000}, async t => {
  const origin = await startBuiltApp(t);
  const browser = await chromium.launch({channel: 'chrome', headless: true});
  t.after(() => browser.close());
  const context = await browser.newContext({viewport: {width: 1440, height: 960}});
  t.after(() => context.close());
  await publicMocks(context, origin, Promise.resolve(), {siteName:'VillaCheck'});
  await context.route('**/api/config', route => route.fulfill({json: {otp:{email:true,sms:false}}}));
  let requests=0;
  let allowDelivery;
  const delivery=new Promise(resolve => {allowDelivery=resolve;});
  t.after(() => allowDelivery());
  await context.route('**/api/auth/register-user', async route => {
    requests++;
    assert.equal(route.request().method(), 'POST');
    assert.equal(route.request().postDataJSON().email, 'guest@synthetic.invalid');
    await delivery;
    await route.fulfill({json: {verificationRequired:true,challengeId:'fixture-registration',expiresAt:new Date(Date.now()+300000).toISOString(),resendAfter:60}});
  });
  await context.route('**/api/auth/otp/status?*', route => route.fulfill({json: {state:'READY'}}));
  const page=await context.newPage();
  const menu=page.locator('header.public-editorial-header #public-menu');
  await page.goto(origin+home);
  await menu.locator('button').first().waitFor();
  const labels=await menu.locator('button').allTextContents();
  await page.goto(origin+'/#page=user-registration');
  const signup=page.locator('.password-signup');
  const send=signup.getByRole('button',{name:'ส่งรหัสยืนยัน',exact:true});
  const otp=page.getByRole('button',{name:'รับรหัส OTP',exact:true});
  const passwordMethod=page.getByRole('radio',{name:'สร้างบัญชีด้วยรหัสผ่าน'});
  await send.waitFor();
  assert.equal(await otp.isVisible(),false);
  const appearance=button => button.evaluate(element => {
    const css=getComputedStyle(element);
    return {height:css.height,borderRadius:css.borderRadius,background:css.backgroundColor,fontWeight:css.fontWeight};
  });
  const sendStyle=await appearance(send);
  await signup.locator('input[name="name"]').fill('Synthetic Test');
  await passwordMethod.focus();
  await passwordMethod.press('ArrowRight');
  await otp.waitFor();
  assert.equal(await send.isVisible(),false);
  assert.deepEqual(sendStyle,await appearance(otp),'Signup and OTP calls to action share the same style');
  const activePanel=page.locator('.registration-panel:not([hidden])');
  assert.equal(await activePanel.evaluate(el=>getComputedStyle(el).animationName),'vc-registration-panel-in');
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.getByRole('radio',{name:'เข้าใช้ด้วย OTP'}).press('ArrowLeft');
  await send.waitFor();
  assert.equal(await activePanel.evaluate(el=>getComputedStyle(el).animationName),'none');
  assert.equal(await signup.locator('input[name="name"]').inputValue(),'Synthetic Test');
  await page.emulateMedia({reducedMotion:'no-preference'});
  await signup.locator('input[name="email"]').fill('guest@synthetic.invalid');
  await signup.locator('input[name="password"]').fill('Synthetic123A');
  await send.click();
  const processing=signup.getByRole('button',{name:'กำลังดำเนินการ…'});
  await processing.waitFor();
  assert.equal(await processing.isDisabled(),true);
  allowDelivery();
  const code=signup.locator('.vc-code-field');
  await code.locator('input[autocomplete="one-time-code"]').waitFor();
  assert.equal(await code.evaluate(el=>getComputedStyle(el).animationName),'vc-feedback-enter');
  await page.emulateMedia({reducedMotion:'reduce'});
  assert.equal(await code.evaluate(el=>getComputedStyle(el).animationName),'none');
  assert.equal(await signup.getByRole('button',{name:'ยืนยันและสร้างบัญชี'}).getAttribute('class'),'login-submit');
  assert.equal(requests,1);
  assert.deepEqual(await menu.locator('button').allTextContents(),labels);

  await page.goto(origin+'/search');
  await menu.getByRole('button',{name:'ติดต่อเรา',exact:true}).click();
  await page.waitForURL(url=>url.pathname==='/'&&url.hash==='#page=contact');
  assert.equal(await menu.getByRole('button',{name:'ติดต่อเรา',exact:true}).getAttribute('aria-current'),'page');
  await page.goto(origin+'/data-deletion.html');
  await page.getByRole('heading',{name:'คำแนะนำการลบข้อมูลผู้ใช้ VillaCheck'}).waitFor();
  assert.deepEqual(await menu.locator('button').allTextContents(),labels);
  assert.equal(await page.title(),'คำแนะนำการลบข้อมูล | VillaCheck');
  await page.setViewportSize({width:390,height:844});
  const toggle=page.locator('header.public-editorial-header .mobile-menu-button');
  await toggle.click();
  assert.equal(await toggle.getAttribute('aria-expanded'),'true');
  await page.keyboard.press('Escape');
  assert.equal(await toggle.getAttribute('aria-expanded'),'false');
  assert.equal(await toggle.evaluate(node=>node===document.activeElement),true);
});

async function assertHomeMetadata(page, step) {
  const actual = await page.evaluate(() => {
    const content = selector => [...document.querySelectorAll(selector)].map(node => node.content);
    return {
      title: document.title,
      titleNodes: [...document.querySelectorAll('title')].map(node => node.textContent),
      description: content('meta[name="description"]'),
      openGraph: content('meta[property="og:title"]'),
      twitter: content('meta[name="twitter:title"]'),
    };
  });
  assert.deepEqual(actual, {
    title: homeTitle, titleNodes: [homeTitle], description: [homeDescription],
    openGraph: [homeTitle], twitter: [homeTitle],
  }, step);
}

async function assertRoute(page, origin, to, step) {
  await page.waitForURL(origin + to);
  const isHome = to === '/' || to === home;
  await page.locator('.vc-v2-home').waitFor({state: isHome ? 'visible' : 'detached'});
  await page.locator('.footer-bottom').getByText(cmsName, {exact: false}).waitFor();
  // Let the application effects and title observers flush after the intended content renders.
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  if (isHome) await assertHomeMetadata(page, step);
  else assert.notEqual(await page.title(), homeTitle, step + ' retained the home title');
}

test('built homepage preserves its exact metadata through CMS hydration and browser history', {timeout: 120_000}, async t => {
  const origin = await startBuiltApp(t);
  const browser = await chromium.launch({channel: 'chrome', headless: true});
  t.after(() => browser.close());
  const serverOnly = await browser.newContext({javaScriptEnabled: false});
  try {
    await publicMocks(serverOnly, origin, Promise.resolve());
    const page = await serverOnly.newPage();
    await page.goto(origin);
    await assertHomeMetadata(page, 'initial HTML before client code');
  } finally {
    await serverOnly.close();
  }

  for (const [seed, viewport] of [{width: 1280, height: 900}, {width: 390, height: 844}].entries()) {
    await t.test(viewport.width + 'px generated visits, Back and Forward', async () => {
      let publish;
      const publication = new Promise(resolve => { publish = resolve; });
      const context = await browser.newContext({viewport, reducedMotion: 'reduce'});
      try {
        await publicMocks(context, origin, publication);
        const page = await context.newPage();
        await page.goto(origin);
        await page.locator('header.header .home-logo-link').waitFor();
        await assertHomeMetadata(page, 'hydrated before CMS response');
        publish();
        await assertRoute(page, origin, '/', 'hydrated with a different CMS title and description');

        const destinations = routes.map((_, index) => routes[(index + seed * 3) % routes.length]);
        const history = ['/', ...destinations.flatMap(route => [route, home])];
        for (const to of destinations) {
          if (to === '/#page=scan') await page.locator('header .nav-qr-button').click();
          else await page.goto(origin + to);
          await assertRoute(page, origin, to, 'visit ' + to);
          await page.locator('header.header .home-logo-link').click();
          await assertRoute(page, origin, home, 'home from ' + to);
        }
        for (const to of history.slice(0, -1).reverse()) {
          await page.goBack({waitUntil: 'domcontentloaded'});
          await assertRoute(page, origin, to, 'Back to ' + to);
        }
        for (const to of history.slice(1)) {
          await page.goForward({waitUntil: 'domcontentloaded'});
          await assertRoute(page, origin, to, 'Forward to ' + to);
        }
      } finally {
        publish();
        await context.close();
      }
    });
  }
});

test('homepage lookup routes names, registry references and private numbers to their proper destinations', {timeout: 60_000}, async t => {
  const origin = await startBuiltApp(t);
  const browser = await chromium.launch({channel: 'chrome', headless: true});
  t.after(() => browser.close());
  const context = await browser.newContext();
  const legacyNavigation = [{id: 'scan', label: 'ตรวจสอบก่อนโอน', href: '#page=scan', visible: true}];
  await publicMocks(context, origin, Promise.resolve(), {navigation: legacyNavigation});
  const page = await context.newPage();
  const input = page.getByRole('searchbox');
  const qr = 'VC-home-fixture';
  await page.goto(origin);
  await input.waitFor();
  assert.equal(await page.getByRole('searchbox').count(),1);
  assert.equal(await page.getByRole('button',{name:'ค้นหาในทะเบียน',exact:true}).count(),0);
  const ways=page.getByRole('navigation',{name:'ตรวจรูป QR หรือข้อมูลผู้รับเงิน'});
  assert.equal(await ways.getByRole('link',{name:'สแกนจากรูป QR'}).getAttribute('href'),'/#page=scan');
  assert.equal(await ways.getByRole('link',{name:'เทียบเลขบัญชีหรือเบอร์โทร'}).getAttribute('href'),'/#page=user-precheck');
  for (const [value, expected] of [
    ['ชื่อวิลล่า', url => url.pathname === '/search' && url.searchParams.get('q') === 'ชื่อวิลล่า'],
    [qr, url => url.hash.includes('page=verify') && url.hash.includes(qr)],
    [origin + '/villa/example~' + qr, url => url.hash.includes('page=verify') && url.hash.includes(qr)],
    ['012-345-6789', url => url.hash.includes('page=user-precheck') && !/012|345|6789/.test(url.search + url.hash)],
  ]) {
    await page.goto(origin);
    await input.fill(value);
    await input.press('Enter');
    await page.waitForURL(expected);
  }
  await page.goto(origin);
  await input.fill('VC-');
  await input.press('Enter');
  await page.getByRole('alert').filter({hasText: 'อ่านลิงก์หรือรหัสนี้ไม่ได้'}).waitFor();
  assert.equal(await input.getAttribute('aria-invalid'), 'true');
  await page.locator('header nav').getByRole('button', {name: 'ตรวจสอบก่อนโอน'}).click();
  await page.waitForURL(url => url.hash.includes('page=user-precheck'));
});

test('homepage uses each published property once and only offers provinces with real properties', {timeout: 60_000}, async t => {
  const origin = await startBuiltApp(t);
  const browser = await chromium.launch({channel: 'chrome', headless: true});
  t.after(() => browser.close());
  const context = await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce'});
  const row = {qrStatus:'ACTIVE',nameEn:'',photoUrl:'',isDemo:false,guestCapacity:8,bedrooms:2,bathrooms:3,
    trustSummary:{qr:{status:'VERIFIED'},owner:{status:'NO_DATA'},bank:{status:'REGISTERED'}}};
  const villas = [
    {...row, id: 'one', qr: 'VC-one', name: 'บ้านหนึ่ง', province: 'จันทบุรี'},
    {...row, id: 'two', qr: 'VC-two', name: 'บ้านสอง', province: 'เชียงราย'},
    {...row, id: 'demo', qr: 'VC-demo', name: 'บ้านตัวอย่าง', province: 'ภูเก็ต', isDemo: true},
    ...[4,5,6].map(id=>({...row,id:String(id),qr:'VC-'+id,name:'ที่พัก '+id,province:'เชียงราย'})),
  ];
  await publicMocks(context, origin, Promise.resolve(), {villas, siteName:'VillaCheck',presentation:{...cmsDefaults.presentation,showcaseLimit:8}});
  const page = await context.newPage();
  const reads = [];
  page.on('request', request => {
    const url = new URL(request.url());
    if (url.pathname === '/api/public/villas') reads.push(url);
  });
  await page.goto(origin);
  const featured = page.locator('.home-property-card');
  await featured.getByText('บ้านหนึ่ง').waitFor();
  const logo = page.locator('header.home-hero-header .vc-wordmark');
  await page.locator('header.is-hero-top').waitFor();
  assert.equal(await logo.getAttribute('src'), '/brand/villacheck-horizontal.png');
  await page.waitForFunction(() => getComputedStyle(document.querySelector('header.home-hero-header')).backgroundColor
    === 'rgba(0, 0, 0, 0)');
  const menuStyle = await page.locator('#public-menu > button').first().evaluate(node => ({
    text:getComputedStyle(node).color, border:getComputedStyle(node).borderTopWidth,
    divider:getComputedStyle(node.closest('header'), '::after').content,
  }));
  assert.deepEqual(menuStyle,{text:'rgb(255, 255, 255)',border:'0px',divider:'none'});
  await page.locator('.home-scene').scrollIntoViewIfNeeded();
  await page.locator('header.home-hero-header:not(.is-hero-top)').waitFor();
  assert.equal(await logo.getAttribute('src'), '/brand/villacheck-horizontal.png');
  await page.waitForFunction(() => getComputedStyle(document.querySelector('header.home-hero-header')).backgroundColor
    !== 'rgba(0, 0, 0, 0)');
  await page.locator('.home-frame-count[aria-label="ที่พัก 1–5 จาก 6"]').waitFor();
  assert.equal(await featured.count(),6);
  assert.equal(await featured.first().locator('.home-property-facts dd').allTextContents().then(values=>values.join(',')),'8 คน,2 ห้อง,3 ห้อง');
  assert.deepEqual(await featured.first().locator('.property-trust li').evaluateAll(rows=>rows.map(r=>r.dataset.state)),['VERIFIED','NO_DATA','REGISTERED']);
  const arrowPositions = await page.locator('.home-showcase-cards').evaluate(cards => {
    const bounds = cards.getBoundingClientRect();
    const track = cards.querySelector('.home-property-track').getBoundingClientRect();
    return [...cards.querySelectorAll('.home-slide-arrow')].map((button, index) => {
      const r = button.getBoundingClientRect();
      return {width:r.width,height:r.height,space:index===0?track.left-r.right:r.left-track.right,center:r.y+r.height/2-bounds.y-bounds.height/2};
    });
  });
  assert.equal(arrowPositions.length,2);
  for (const r of arrowPositions) {
    assert.ok(r.width>=44 && r.height>=44 && r.space>=4 && r.space<=14 && Math.abs(r.center)<1,
      'Carousel controls sit on the center line outside the cards');
  }
  const provinceLinks = page.getByRole('navigation', {name: 'ค้นหาตามจังหวัด'}).getByRole('link');
  assert.deepEqual(await provinceLinks.allTextContents(), ['จันทบุรี', 'เชียงราย']);
  const next = page.getByRole('button', {name: 'ที่พักถัดไป'});
  await next.click();
  await page.locator('.home-frame-count[aria-label="ที่พัก 2–6 จาก 6"]').waitFor();
  await next.click();
  await page.locator('.home-frame-count[aria-label="ที่พัก 1–5 จาก 6"]').waitFor();
  for (const name of ['บ้านสอง', 'บ้านตัวอย่าง', 'บ้านหนึ่ง'])
    assert.equal(await page.getByRole('main').getByRole('link', {name:new RegExp(name)}).count(),1);
  assert.ok(reads.length > 0 && reads.every(url => url.searchParams.has('limit')), 'The complete sample supplies the province links');
  await provinceLinks.first().click();
  await page.waitForURL(url => url.pathname === '/search' && url.searchParams.get('province') === 'จันทบุรี');
  await page.goto(origin);
  await page.getByLabel('จังหวัด', {exact: true}).selectOption('เชียงราย');
  await page.getByRole('search').getByRole('button', {name:'ค้นหา',exact:true}).click();
  await page.waitForURL(url => url.pathname === '/search' && url.searchParams.get('province') === 'เชียงราย');
});

test('homepage news shows the three archived covers and gives CMS images precedence', {timeout: 60_000}, async t => {
  const origin = await startBuiltApp(t);
  const browser = await chromium.launch({channel: 'chrome', headless: true});
  t.after(() => browser.close());
  const covers = ['/home/news/prepayment-checklist.webp', '/home/news/qr-verification.webp', '/home/news/official-booking-contacts.webp'];
  for (const custom of [false, true]) {
    const context = await browser.newContext({viewport: {width: custom ? 390 : 1280, height: 900}});
    try {
      const override = '/brand/villacheck-symbol.png';
      const articles = cmsDefaults.articles.map(article => custom && article.id === 'guide-2' ? {...article,image:override} : article);
      await publicMocks(context, origin, Promise.resolve(), {articles});
      const page = await context.newPage();
      await page.goto(origin);
      await page.locator('.home-journal').scrollIntoViewIfNeeded();
      if (custom) await page.locator(`.home-article-link img[src="${override}"]`).waitFor();
      const photos = page.locator('.home-article-link img');
      assert.deepEqual(await photos.evaluateAll(nodes => nodes.map(node => node.getAttribute('src'))),
        custom ? [covers[0], override, covers[2]] : covers);
      await photos.evaluateAll(nodes => Promise.all(nodes.map(image => image.decode())));
    } finally {
      await context.close();
    }
  }
});

test('photo banner waits for the cover, respects motion preferences and leaves the lookup stationary', {timeout: 60_000}, async t => {
  const origin = await startBuiltApp(t);
  const browser = await chromium.launch({channel: 'chrome', headless: true});
  t.after(() => browser.close());
  const context = await browser.newContext({viewport: {width: 390, height: 844}, reducedMotion: 'no-preference'});
  const villas = ['one', 'two'].map((id, index) => ({
    id, qr: 'VC-' + id, qrStatus: 'ACTIVE', name: index ? 'เรือนพักริมทะเล วิลล่าสำหรับครอบครัว จันทบุรี' : 'บ้านหนึ่ง',
    province: index ? 'ประจวบคีรีขันธ์' : 'จันทบุรี', nameEn: index ? 'Long Beach Family Pool Villa by the Coast' : 'Seaview',
    trustSummary: {qr:{status:'VERIFIED'},owner:{status:'NO_DATA'},bank:{status:'REGISTERED'}},
    photoUrl: '/api/public/villa-photo/00000000-0000-4000-8000-00000000000' + index,
  }));
  await publicMocks(context, origin, Promise.resolve(), {villas});
  let allowFirst;
  const firstCover = new Promise(resolve => {allowFirst = resolve;});
  t.after(() => allowFirst());
  const photos = [];
  await context.route('**/api/public/villa-photo/*', async route => {
    const pathname = new URL(route.request().url()).pathname;
    photos.push(pathname);
    if (pathname === villas[0].photoUrl) await firstCover;
    await route.fulfill({contentType:'image/svg+xml', body:'<svg xmlns="http://www.w3.org/2000/svg" width="500" height="300"><rect width="500" height="300" fill="navy"/></svg>'});
  });
  const page = await context.newPage();
  await page.clock.install();
  await page.goto(origin, {waitUntil: 'domcontentloaded'});
  const original = page.locator('.home-property-card').getByRole('heading', {name:villas[0].name, exact:true});
  const second = page.locator('.home-property-card').getByRole('heading', {name:villas[1].name, exact:true});
  const input = page.getByRole('searchbox');
  await original.waitFor();
  await page.locator('.home-scene').scrollIntoViewIfNeeded();
  const showing = (n) => page.locator(`.home-frame-count[aria-label="ที่พัก ${n} จาก 2"]`);
  await page.locator('.home-frame-count[aria-live="off"]').waitFor();
  await page.clock.fastForward(16000);
  assert.ok(photos.includes(villas[0].photoUrl));
  assert.ok(await showing(1).isVisible(), 'The current slide waits for the slow cover');
  const before = await input.boundingBox();
  allowFirst();
  await page.waitForFunction(source => [...document.querySelectorAll('.home-property-card img')].some(img=>img.getAttribute('src')===source&&img.naturalWidth>0),villas[0].photoUrl);
  await page.clock.fastForward(8100);
  await second.waitFor();
  await showing(2).waitFor();
  assert.deepEqual(await input.boundingBox(), before);

  await input.fill('search kept in place');
  await page.clock.fastForward(18000);
  assert.ok(await showing(2).isVisible());
  assert.equal(await input.inputValue(), 'search kept in place');
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.locator('.home-gallery-controls button[aria-label="หยุดสไลด์ที่พัก"]').waitFor({state:'detached'});
  await page.locator('.home-scene').focus();
  await page.keyboard.press('Home');
  await original.waitFor();
  await showing(1).waitFor();
  await page.clock.fastForward(18000);
  assert.ok(await showing(1).isVisible());
  await page.keyboard.press('ArrowLeft');
  await second.waitFor();
  await showing(2).waitFor();
  assert.equal(await input.inputValue(), 'search kept in place');

  await page.setViewportSize({width:320, height:568});
  await page.emulateMedia({reducedMotion:'no-preference'});
  const menu = page.locator('.mobile-menu-button');
  await menu.click();
  await page.getByRole('button', {name:'ภาษาอังกฤษ', exact:true}).filter({visible:true}).click();
  if (await menu.getAttribute('aria-expanded') === 'true') await menu.click();
  await page.locator('.home-property-card').getByRole('heading',{name:villas[1].nameEn}).waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => window.scrollTo(0, 0));
  const compact = await input.boundingBox();
  assert.ok(compact.y + compact.height <= 568, 'The English lookup fits on a short phone');
  await page.getByRole('button', {name:'Next property'}).click();
  await page.locator('.home-property-card').getByRole('heading',{name:villas[0].nameEn}).waitFor();
  await page.locator('.home-frame-count[aria-label="Properties 1 of 2"]').waitFor();
  await page.evaluate(() => window.scrollTo(0, 0));
  assert.deepEqual(await input.boundingBox(), compact, 'Different caption lengths cannot move the English lookup');
});

test('mobile registry cards prioritize verification and profile comparison keeps the selected property', {timeout: 55_000}, async t => {
  const origin=await startBuiltApp(t);
  const browser=await chromium.launch({channel:'chrome',headless:true});
  t.after(()=>browser.close());
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:'no-preference'});
  await context.addInitScript(()=>{
    Object.defineProperty(navigator,'share',{value:undefined,configurable:true});
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async()=>{
      if(sessionStorage.getItem('qa-deny-clipboard'))throw new DOMException('Blocked clipboard','NotAllowedError');
    }},configurable:true});
  });
  const when='2026-11-19T09:15:00.000Z';
  const trustSummary={
    qr:{status:'VERIFIED',checkedAt:when}, bank:{status:'REGISTERED',checkedAt:null}, owner:{status:'NO_DATA',checkedAt:null},
  };
  const villa={qr:'VC-mobile-fixture',name:'บ้านทดสอบริมทะเล',province:'จันทบุรี',qrStatus:'ACTIVE',guestCapacity:8,
    photoUrl:'/villa-placeholder.svg',updated:when,trustSummary};
  await publicMocks(context,origin,Promise.resolve(),{
    villas:[villa,{...villa,qr:'VC-mobile-other',name:'บ้านทดสอบอีกหลัง'}],
    presentation:{...cmsDefaults.presentation,copy:{'directory.title':'ค้นหาวิลล่าที่ไว้ใจได้'}},
  });
  await context.route('**/api/public/qr/'+villa.qr,route=>route.fulfill({json:{
    ...villa, valid:true, locked:false, bookingContact:{phone:'0800000000'},
  }}));
  const page=await context.newPage();
  await page.goto(origin+'/search');
  await page.getByRole('heading',{name:'ค้นหาที่พักในทะเบียน'}).waitFor();
  const cards=page.locator('.directory-grid .villa-card');
  await cards.nth(1).waitFor();
  await cards.first().locator('.card-image img').evaluate(img=>img.decode());
  const searchResults=page.locator('.directory-results-content');
  assert.equal(await searchResults.evaluate(el=>getComputedStyle(el).animationName),'vc-feedback-enter');
  const thumbnail=await cards.first().locator('.card-image').boundingBox();
  const details=await cards.first().locator('.card-body').boundingBox();
  assert.ok(thumbnail.x + thumbnail.width < details.x, 'The mobile preview puts a thumbnail beside the property details');
  const secondTitle=await cards.nth(1).getByRole('heading').boundingBox();
  assert.ok(secondTitle.y + secondTitle.height < 844,'Two property names are visible without scrolling');
  await cards.first().click();

  const overview=page.locator('.property-trust-overview');
  await overview.getByText('ใช้งานได้',{exact:true}).waitFor();
  assert.deepEqual(await overview.locator('.property-trust-state').allTextContents(),['ใช้งานได้','รอยืนยัน','ไม่มีข้อมูล']);
  const preflight=await overview.boundingBox();
  for(const selector of ['.vc-profile-gallery','.vc-property-actions']){
    const next=await page.locator(selector).boundingBox();
    assert.ok(preflight.y + preflight.height < next.y,'All checks appear before the gallery and booking actions');
  }

  const share=page.locator('.vc-property-actions').getByRole('button',{name:'แชร์'});
  await share.click();
  const toast=page.locator('.vc-toast-region').getByText('คัดลอกลิงก์แล้ว',{exact:true});
  await toast.waitFor();
  const notice=await toast.boundingBox();
  const sticky=await page.locator('.vc-property-mobile-action').boundingBox();
  assert.ok(notice.y + notice.height < sticky.y,'Toast stays above the sticky comparison button');
  assert.equal(await share.evaluate(el=>document.activeElement===el),true,'The toast preserves focus');
  await toast.waitFor({state:'hidden',timeout:5500});
  await page.evaluate(()=>sessionStorage.setItem('qa-deny-clipboard','1'));
  await share.click();
  const manualLink=page.getByRole('textbox',{name:'คัดลอกลิงก์ที่พัก',exact:true});
  await manualLink.waitFor();
  assert.ok((await manualLink.inputValue()).includes(villa.qr));
  assert.equal(await toast.count(),0,'A denied clipboard does not show success');

  const open=page.locator('.vc-mobile-status');
  await open.click();
  const sheet=page.getByRole('dialog',{name:'ผลตรวจก่อนโอน'});
  await sheet.waitFor();
  assert.equal(await sheet.evaluate(el=>getComputedStyle(el).animationName),'vc-proof-sheet-in');
  assert.equal(await sheet.locator('[data-trust-field="qr"] time').getAttribute('datetime'),when);
  await page.keyboard.press('Escape');
  await sheet.waitFor({state:'hidden'});
  assert.equal(await open.evaluate(el=>document.activeElement===el),true);
  await page.emulateMedia({reducedMotion:'reduce'});
  await open.click();
  await sheet.waitFor();
  assert.equal(await sheet.evaluate(el=>getComputedStyle(el).animationName),'none');
  await sheet.getByRole('button',{name:'เทียบเลขบัญชีที่ได้รับ'}).click();
  await page.locator('.guest-check-property').getByText(villa.name,{exact:true}).waitFor();

  await page.goto(origin+'/#page=scan');
  const scanner=page.locator('.scanner-reference');
  await scanner.getByRole('textbox').fill(villa.qr);
  const resultingHash=await scanner.evaluate(form=>{
    form.requestSubmit();
    return location.hash;
  });
  assert.ok(resultingHash.includes('page=verify'),'Reading a QR opens its profile without an artificial wait');
  await overview.waitFor();
  assert.equal(await overview.evaluate(el=>getComputedStyle(el).animationName),'none');
});

test('a failed public startup can retry in place while the public navigation stays available', {timeout: 55_000}, async t => {
  const origin=await startBuiltApp(t);
  const browser=await chromium.launch({channel:'chrome',headless:true});
  t.after(()=>browser.close());
  const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});
  await publicMocks(context,origin,Promise.resolve());
  let respond, attempts=0;
  const first=new Promise(resolve=>{respond=resolve;});
  t.after(()=>respond());
  await context.route('**/api/config', async route=>{
    if(++attempts===1){await first;return route.fulfill({status:503,json:{error:'Test connection interrupted'}});}
    return route.fulfill({json:{}});
  });
  const page=await context.newPage();
  await page.goto(origin+'/search',{waitUntil:'domcontentloaded'});
  await page.locator('.vc-boot-public .vc-route-feedback[data-state="loading"]').waitFor({state:'attached'});
  const header=page.locator('header .home-logo-link');
  assert.ok(await header.isVisible());
  assert.equal(await page.locator('.vc-boot-public .vc-feedback-ring').count(),0);
  respond();
  await page.locator('.vc-boot-public').getByRole('button',{name:'ลองอีกครั้ง'}).click();
  await page.locator('.vc-v2-directory .vc-v2-directory-empty').waitFor();
  assert.ok(await header.isVisible());
  assert.equal(new URL(page.url()).pathname,'/search');
});

test('CMS announces draft and publish separately after the save or publish response succeeds', {timeout:55_000}, async t=>{
  const origin=await startBuiltApp(t);
  const browser=await chromium.launch({channel:'chrome',headless:true});
  t.after(()=>browser.close());
  const context=await browser.newContext({viewport:{width:1280,height:900},reducedMotion:'reduce'});
  await publicMocks(context,origin,Promise.resolve());
  const admin={id:'cms-reviewer',role:'admin',name:'CMS fixture',email:'cms@synthetic.invalid',businessPermissions:['dashboard.read','system.configure']};
  await context.route('**/api/auth/admin-me',route=>route.fulfill({json:{user:admin,csrf:'local-fixture'}}));
  await context.route('**/api/phase2/workspaces',route=>route.fulfill({json:{workspaces:[{id:'admin',href:'/admin'}]}}));
  await context.route('**/api/admin/cms/media',route=>route.fulfill({json:{media:[]}}));
  const base={revision:1,content:cmsDefaults};
  let state={draft:base,published:base};
  await context.route('**/api/admin/cms',route=>route.fulfill({json:state}));
  await context.route('**/api/admin/cms/save',route=>{
    const body=route.request().postDataJSON();
    assert.equal(body.revision,1);
    state={...state,draft:{revision:2,content:body.content}};
    return route.fulfill({json:state});
  });
  let publishAttempts=0;
  await context.route('**/api/admin/cms/publish',route=>{
    publishAttempts++;
    assert.equal(route.request().postDataJSON().revision,2);
    if(publishAttempts===1)return route.fulfill({status:409,json:{error:'Synthetic publish conflict'}});
    state={...state,published:state.draft};
    return route.fulfill({json:state});
  });
  const page=await context.newPage();
  await page.goto(origin+'/admin#page=admin-cms');
  await page.getByRole('heading',{name:'จัดการเว็บไซต์ CMS',exact:true}).waitFor();
  await page.locator('#cms-intro-banner textarea').first().fill('Synthetic draft only');
  const toast=page.locator('.vc-toast-region');
  await page.getByRole('button',{name:'บันทึกร่าง',exact:true}).click();
  await toast.getByText('บันทึกร่างแล้ว',{exact:true}).waitFor();
  assert.equal(await page.locator('.cms-status-badge').innerText(),'มีร่างรอเผยแพร่');
  assert.equal(await toast.locator('.vc-toast').evaluate(el=>getComputedStyle(el).animationName),'none');
  const publish=async()=>{
    await page.getByRole('button',{name:'เผยแพร่',exact:true}).click();
    await page.getByRole('dialog').getByRole('button',{name:'ยืนยัน',exact:true}).click();
  };
  await publish();
  await page.getByRole('alert').filter({hasText:'Synthetic publish conflict'}).waitFor();
  assert.equal(await toast.getByText('เผยแพร่เว็บไซต์แล้ว',{exact:true}).count(),0);
  await publish();
  await toast.getByText('เผยแพร่เว็บไซต์แล้ว',{exact:true}).waitFor();
  assert.equal(await page.locator('.cms-status-badge').innerText(),'เผยแพร่ล่าสุดแล้ว');
});

test('staff can reach daily work but a direct finance URL cannot mount the receiving account screen', {timeout: 55_000}, async t => {
  const origin=await startBuiltApp(t);
  const browser=await chromium.launch({channel:'chrome',headless:true});
  t.after(()=>browser.close());
  const context=await browser.newContext();
  await publicMocks(context,origin,Promise.resolve());
  const staff={id:'staff-fixture',role:'admin',name:'Document reviewer',email:'reviewer@synthetic.invalid',businessPermissions:['dashboard.read','kyc.review','villas.manage']};
  await context.route('**/api/auth/admin-me', route=>route.fulfill({json:{user:staff,csrf:'local-fixture'}}));
  await context.route('**/api/phase2/workspaces',route=>route.fulfill({json:{workspaces:[{id:'admin',href:'/admin'}]}}));
  await context.route('**/api/phase2/catalog',route=>route.fulfill({json:{canBindOwner:false}}));
  let bankReads=0;
  await context.route('**/api/admin/receiving-bank',route=>{bankReads++;return route.fulfill({status:403,json:{error:'Forbidden'}});});
  const page=await context.newPage();
  await page.goto(origin+'/admin#page=admin-receiving-bank');
  await page.getByRole('heading',{name:'พื้นที่นี้ต้องใช้สิทธิ์เพิ่มเติม'}).waitFor();
  assert.equal(bankReads,0);
  const nav=page.locator('#portal-menu');
  assert.ok(await nav.getByRole('button',{name:'คิวตรวจเอกสาร'}).isVisible());
  assert.equal(await nav.locator('[data-page="admin-receiving-bank"]').count(),0);
  assert.equal(await nav.locator('[data-page="admin-payments"]').count(),0);
});

test('pre-payment desk shows the public result and opens only role-appropriate evidence for the selected villa', {timeout: 65_000}, async t => {
  const origin=await startBuiltApp(t);
  const browser=await chromium.launch({channel:'chrome',headless:true});
  t.after(()=>browser.close());
  const villa={id:'villa-flat',qr:'VC-owned-fixture',name:'ที่พักตัวอย่าง',nameEn:'Fixture villa',province:'จันทบุรี',qrStatus:'ACTIVE'};
  const when='2024-11-17T09:15:00.000Z';
  for(const finance of [false,true]){
    const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});
    await publicMocks(context,origin,Promise.resolve(),{villas:[villa]});
    const perms=['villas.manage','kyc.review',...(finance?['bank.manage','payments.review']:[])];
    await context.route('**/api/auth/admin-me',route=>route.fulfill({json:{user:{id:'staff',name:'QA',email:'staff@synthetic.invalid',role:'admin',businessPermissions:perms},csrf:'local'}}));
    await context.route('**/api/phase2/workspaces',route=>route.fulfill({json:{workspaces:[{id:'admin',href:'/admin'}]}}));
    await context.route('**/api/phase2/catalog',route=>route.fulfill({json:{canBindOwner:false}}));
    let checked=false,bankReads=0,bankWrites=0,openedProof=false;
    const proof='/api/admin/documents/10000000-0000-4000-8000-000000000009?preview=1';
    await context.route('**/api/admin/documents/*',route=>{
      openedProof=finance&&route.request().url()===origin+proof;
      return route.fulfill({status:openedProof?200:403,contentType:'text/plain',body:'Synthetic bank confirmation'});
    });
    await context.route('**/api/public/qr/'+villa.qr,route=>route.fulfill({json:{valid:true,qr:villa.qr,ownerVerificationRequired:true,
      trustSummary:{qr:{status:'VERIFIED',checkedAt:when},owner:{status:'NO_DATA',checkedAt:null},bank:{status:checked?'VERIFIED':'PENDING',checkedAt:checked?when:null}}}}));
    await context.route('**/api/admin/owner-verification?*',route=>route.fulfill({json:{villas:[{id:villa.id,name:villa.name,packageId:'starter',eligible:true}],submissions:[]}}));
    await context.route('**/api/admin/registry-bank-verification*',async route=>{
      if(route.request().method()==='GET')bankReads++;
      else{
        const body=route.request().postDataJSON();assert.equal(body.villaId,villa.id);
        assert.equal(body.action,'accept');assert.equal(body.revision,1);
        assert.ok(openedProof&&body.bankMatched&&body.accountNumberMatched&&body.accountHolderMatched);
        checked=true;bankWrites++;
      }
      await route.fulfill({json:{villaId:villa.id,propertyName:villa.name,revision:checked?2:1,
        bank:{source:'PROPERTY',revision:when,bankName:'Synthetic bank',accountName:'Synthetic payee',accountNumber:'1234567890'},
        verification:{status:checked?'VERIFIED':'PENDING_VERIFICATION',lastVerifiedAt:checked?when:null},
        record:{status:checked?'accepted':'pending',evidenceType:'BANK_CONFIRMATION',evidenceName:'Synthetic.pdf',evidenceUrl:proof,uploadedAt:when,reviewedAt:checked?when:null,reason:''}}});
    });
    const page=await context.newPage();
    await page.goto(origin+'/admin#page=admin-property-trust&item='+villa.id);
    const summary=page.locator('.staff-trust-results .property-trust');
    await summary.getByText('ยืนยันแล้ว 1 จาก 3',{exact:true}).waitFor();
    assert.equal(bankReads,0,'opening a status summary must not request private bank details');
    await summary.getByRole('button',{name:'ตรวจหลักฐานเจ้าของ'}).click();
    await page.locator('.staff-trust-evidence .owner-verification').waitFor();
    const bankButton=summary.getByRole('button',{name:'ตรวจหลักฐานบัญชีรับเงิน'});
    if(finance){
      await bankButton.click();
      const form=page.locator('.registry-evidence-review');
      await form.waitFor();
      assert.ok((await form.getByRole('button').isDisabled()) && bankReads>0);
      const tab=page.waitForEvent('popup');
      await page.locator('.registry-bank-evidence a').click();
      const file=await tab;await file.waitForLoadState();await file.close();
      for(const box of await form.getByRole('checkbox').all())await box.check();
      page.once('dialog',dialog=>dialog.accept());
      await form.getByRole('button').click();
      await summary.getByText('ยืนยันแล้ว 2 จาก 3',{exact:true}).waitFor();
      assert.equal(await summary.locator('[data-trust-field="bank"] time').getAttribute('datetime'),when);
      assert.equal(bankWrites,1);
    }else{
      assert.equal(await bankButton.count(),0);
      assert.equal(bankReads+bankWrites,0);
    }
    await context.close();
  }
});
