import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { test } from 'node:test';
import { existingCustomerOAuth, facebookSelected } from '../../server/customer-oauth-runtime.mjs';
import { stagedProviderEnvironment } from '../../server/staged-provider-configuration.mjs';
import { productionRequestAllowed } from '../../server/production-runtime.mjs';
import { merchantFixture } from './helpers/merchant-test-fixture.mjs';

const appId = '900000000000078';
const secret = 'a42b5e139cf06da87e52bc193fab0821';
const version = 'v24.0';
const provider = '/api/auth/oauth/facebook';
const graph = 'https://graph.facebook.com';
const graphVersionPath = '/' + version;
const item = 'VC-FACEBOOK-QA';
const returnTo = '#page=user-precheck&item=' + item;
const exampleEmail = 'facebook-signup@synthetic.invalid';

const identity = (subject, email) => ({
  profile: {id: subject, name: 'Synthetic Facebook User', ...(email ? {email} : {})},
  inspection: {app_id: appId, user_id: subject, is_valid: true, type: 'USER', expires_at: Math.floor(Date.now() / 1000) + 600},
});
const cookie = (response, name) => response.headers.getSetCookie()
  .map(value => value.split(';', 1)[0]).find(value => value.startsWith(name + '='));

async function fixture(t, {approved = true, ...overrides} = {}) {
  const calls = [];
  let scenario;
  const app = await merchantFixture({
    unifiedAuthEnabled: true,
    facebookLoginEnabled: true,
    facebookClientId: appId,
    facebookClientSecret: secret,
    facebookVersion: version,
    oauthExistingAccountsOnly: true,
    oauthPublicUserRegistration: true,
    ...overrides,
    oauthFetch: async (input, options) => {
      const url = new URL(input);
      const endpoint = url.pathname.startsWith(graphVersionPath + '/') ? url.pathname.slice(graphVersionPath.length) : url.pathname;
      const authorization = new Headers(options.headers).get('authorization');
      calls.push({origin: url.origin, endpoint, method: options.method || 'GET', authorization,
        query: url.searchParams, hasBody: options.body !== undefined, redirect: options.redirect});
      if (url.origin !== graph || !scenario) throw Error('Unexpected synthetic provider request');
      switch (endpoint) {
        case '/oauth/access_token':
          return Response.json(scenario.exchange ?? {access_token: 'synthetic-facebook-token'},
            {status: scenario.exchangeStatus ?? 200});
        case '/debug_token':
          return Response.json({data: scenario.inspection}, {status: scenario.inspectionStatus ?? 200});
        case '/me':
          return Response.json(scenario.profile);
        default:
          throw Error('Unmocked synthetic provider endpoint');
      }
    },
  });
  t.after(app.close);
  await app.db.prepare("INSERT INTO system_settings(key,value) VALUES ('cms_published',?) ON CONFLICT (key) DO UPDATE SET value=excluded.value").run(
    JSON.stringify({revision: 1, content: {business: {facebookLoginEnabled: approved}}}),
  );
  const hit = async (action, query, stateCookie) => {
    const response = await fetch(app.base + provider + '/' + action + '?' + new URLSearchParams(query),
      {redirect: 'manual', headers: stateCookie ? {Cookie: stateCookie} : {}});
    assert.equal(response.status, 302);
    return response;
  };
  const start = async (target = returnTo) => {
    const response = await hit('start', {returnTo: target});
    const authorization = new URL(response.headers.get('location'));
    assert.equal(authorization.origin + authorization.pathname, 'https://www.facebook.com/' + version + '/dialog/oauth');
    assert.equal(authorization.searchParams.get('client_id'), appId);
    assert.equal(authorization.searchParams.get('redirect_uri'), app.config.appUrl + provider + '/callback');
    assert.equal(authorization.searchParams.get('response_type'), 'code');
    assert.deepEqual(new Set(authorization.searchParams.get('scope').split(',')), new Set(['email', 'public_profile']));
    const state = authorization.searchParams.get('state');
    assert.match(state, /^[a-f0-9]{64}$/);
    const stateCookie = cookie(response, 'vc_oauth');
    assert.equal(stateCookie, 'vc_oauth=' + state);
    return {state, stateCookie};
  };
  return {
    ...app, calls, hit, start,
    mock(value) { scenario = value; calls.length = 0; },
    callback: ({state, stateCookie}, query = {code: 'synthetic-code'}) => hit('callback', {state, ...query}, stateCookie),
  };
}

function rejected(app, response, reason, targetItem) {
  const location = new URL(response.headers.get('location'));
  assert.equal(location.origin, app.config.appUrl);
  const result = new URLSearchParams(location.hash.slice(1));
  assert.equal(result.get('page'), 'login');
  assert.equal(result.get('oauth_error'), reason);
  if (targetItem) assert.equal(result.get('item'), targetItem);
  assert.equal(cookie(response, 'vc_session'), undefined);
  assert.equal(cookie(response, 'vc_admin_session'), undefined);
}

async function counts(db) {
  return {
    users: Number((await db.prepare('SELECT COUNT(*) AS n FROM users').get()).n),
    identities: Number((await db.prepare("SELECT COUNT(*) AS n FROM oauth_identities WHERE provider='facebook'").get()).n),
    sessions: Number((await db.prepare('SELECT COUNT(*) AS n FROM sessions').get()).n),
  };
}

test('Facebook sign-in remains unavailable without published business approval or configured credentials', async t => {
  for (const [name, overrides, reason] of [
    ['unapproved CMS', {approved: false}, 'pending_approval'],
    ['customer OAuth disabled at runtime', {facebookLoginEnabled: false}, 'pending_approval'],
    ['missing app ID', {facebookClientId: ''}, 'not_configured'],
    ['missing secret', {facebookClientSecret: ''}, 'not_configured'],
    ['invalid Graph version', {facebookVersion: 'unconfigured'}, 'not_configured'],
  ]) {
    await t.test(name, async t => {
      const app = await fixture(t, overrides);
      const {body: config} = await app.expect('/config');
      assert.equal(config.oauth.facebook, false);
      const before = await counts(app.db);
      rejected(app, await app.hit('start', {returnTo}), reason);
      rejected(app, await app.hit('callback', {}), reason);
      assert.equal(app.calls.length, 0);
      assert.deepEqual(await counts(app.db), before);
    });
  }
});

test('native Facebook customer callback accepts only app-bound user tokens and preserves local account ownership', async t => {
  const app = await fixture(t);
  assert.equal((await app.expect('/config')).body.oauth.facebook, true);
  const subject = '9000000000000121';
  const linkedSubject = '9000000000000125';
  await app.db.prepare('INSERT INTO oauth_identities(provider,subject,user_id) VALUES (?,?,?)').run('facebook', linkedSubject, app.other.id);

  await t.test('new approved signup receives a customer session and returns to the same property', async () => {
    app.mock(identity(subject, exampleEmail));
    const before = await counts(app.db);
    const response = await app.callback(await app.start());
    assert.equal(response.headers.get('location'), app.config.appUrl + '/' + returnTo);
    assert.deepEqual(app.calls.map(call => [call.origin, call.endpoint, call.method, call.redirect]), [
      [graph, '/oauth/access_token', 'GET', 'error'], [graph, '/debug_token', 'GET', 'error'],
      [graph, '/me', 'GET', 'error'],
    ]);
    const [token, inspection, profile] = app.calls;
    assert.equal(token.hasBody, false);
    assert.equal(token.query.get('client_id'), appId);
    assert.equal(token.query.get('client_secret'), secret);
    assert.equal(token.query.get('redirect_uri'), app.config.appUrl + provider + '/callback');
    assert.equal(token.query.get('code'), 'synthetic-code');
    assert.equal(inspection.query.get('input_token'), 'synthetic-facebook-token');
    assert.equal(inspection.authorization, 'Bearer ' + appId + '|' + secret);
    assert.equal(inspection.query.has('access_token'), false);
    assert.equal(profile.authorization, 'Bearer synthetic-facebook-token');
    assert.equal(profile.query.get('appsecret_proof'), createHmac('sha256', secret).update('synthetic-facebook-token').digest('hex'));
    const session = {cookie: cookie(response, 'vc_session')};
    assert.ok(session.cookie);
    assert.equal(cookie(response, 'vc_admin_session'), undefined);
    const {body: {user}} = await app.expect('/auth/me', undefined, session);
    assert.equal(user.role, 'user');
    assert.equal(user.email, exampleEmail);
    assert.equal((await app.db.prepare("SELECT user_id FROM oauth_identities WHERE provider='facebook' AND subject=?").get(subject)).user_id, user.id);
    const registration = await app.db.prepare('SELECT value FROM system_settings WHERE key=?').get('public_oauth_user:' + user.id);
    assert.ok(registration);
    assert.equal(JSON.parse(registration.value).provider, 'facebook');
    assert.deepEqual(await counts(app.db), {users: before.users + 1, identities: before.identities + 1, sessions: before.sessions + 1});
  });

  await t.test('linked identity signs in with no profile email and keeps its original account', async () => {
    app.mock(identity(linkedSubject));
    const before = await counts(app.db);
    const verification = '#page=verify&item=' + item;
    const response = await app.callback(await app.start(verification));
    assert.equal(response.headers.get('location'), app.config.appUrl + '/' + verification);
    const {body: {user}} = await app.expect('/auth/me', undefined, {cookie: cookie(response, 'vc_session')});
    assert.equal(user.id, app.other.id);
    assert.equal(user.email, app.other.email);
    const after = await counts(app.db);
    assert.equal(after.identities, before.identities);
    assert.equal(after.users, before.users);
  });

  await t.test('cancelled consent preserves the property and consumes the state without a provider request', async () => {
    app.mock(identity(subject));
    const before = await counts(app.db);
    const flow = await app.start();
    rejected(app, await app.callback(flow, {error: 'access_denied'}), 'cancelled', 'precheck:' + item);
    rejected(app, await app.callback(flow), 'invalid_state');
    assert.equal(app.calls.length, 0);
    assert.deepEqual(await counts(app.db), before);
  });

  await t.test('unlinked subject cannot inherit an existing email account', async () => {
    const matching = identity('9000000000000122', app.other.email.toUpperCase());
    app.mock(matching);
    const before = await counts(app.db);
    rejected(app, await app.callback(await app.start()), 'email_exists', 'precheck:' + item);
    assert.deepEqual(await counts(app.db), before);
  });

  await t.test('new identity without email must complete another signup method', async () => {
    app.mock(identity('9000000000000123'));
    const before = await counts(app.db);
    rejected(app, await app.callback(await app.start()), 'email_required', 'precheck:' + item);
    assert.deepEqual(await counts(app.db), before);
  });

  for (const [name, mutate, lastEndpoint] of [
    ['exchange rejects credentials', value => { value.exchangeStatus = 401; }, '/oauth/access_token'],
    ['empty access token', value => { value.exchange = {}; }, '/oauth/access_token'],
    ['inspection unavailable', value => { value.inspectionStatus = 502; }, '/debug_token'],
    ['invalid user token', value => { value.inspection.is_valid = false; }, '/debug_token'],
    ['missing app ID in token', value => { delete value.inspection.app_id; }, '/debug_token'],
    ['wrong app ID in token', value => { value.inspection.app_id = '900000000000079'; }, '/debug_token'],
    ['missing token subject', value => { delete value.inspection.user_id; }, '/debug_token'],
    ['expired user token', value => { value.inspection.expires_at = 1; }, '/debug_token'],
    ['missing token expiry', value => { delete value.inspection.expires_at; }, '/debug_token'],
    ['non-user token', value => { value.inspection.type = 'PAGE'; }, '/debug_token'],
    ['profile subject does not match token', value => { value.profile.id = linkedSubject; }, '/me'],
  ]) {
    await t.test(name, async () => {
      const value = identity('9000000000000124', 'unused-facebook@synthetic.invalid');
      mutate(value);
      app.mock(value);
      const before = await counts(app.db);
      rejected(app, await app.callback(await app.start()), 'provider_failed', 'precheck:' + item);
      assert.equal(app.calls.at(-1)?.endpoint, lastEndpoint);
      assert.deepEqual(await counts(app.db), before);
    });
  }
});

test('Facebook is an explicit customer provider on the company target and exposes only sign-in, callback and protected link',()=>{
  const raw={APP_ENV:'production',PRODUCTION_RELEASE_MODE:'PRODUCTION',APP_URL:'https://www.villacheckth.com',
    VERCEL_PROJECT_ID:'prj_AojlAe1eFqvqEnKd3FPENLbr3DtO',COOKIE_SECURE:'true',PAYMENT_ACCESS_MODE:'DISABLED',
    CUSTOMER_OAUTH_EXISTING_ENABLED:'true',CUSTOMER_OAUTH_PROVIDERS:'google,line,facebook',
    GOOGLE_CLIENT_ID:'test-google',GOOGLE_CLIENT_SECRET:'test-google-secret',LINE_CHANNEL_ID:'test-line',LINE_CHANNEL_SECRET:'test-line-secret',
    FACEBOOK_APP_ID:appId,FACEBOOK_APP_SECRET:secret,FACEBOOK_GRAPH_VERSION:version,FACEBOOK_LOGIN_ENABLED:'true'};
  for(const staged of ['true','false']){
    const env={...raw,PROVIDER_CONFIGURATION_STAGED:staged}, c=existingCustomerOAuth(env), safe=stagedProviderEnvironment(env);
    assert.equal(c.facebookClientId,appId);assert.equal(c.facebookClientSecret,secret);
    assert.equal(c.googleClientId,raw.GOOGLE_CLIENT_ID);assert.equal(c.lineClientId,raw.LINE_CHANNEL_ID);
    assert.equal(safe.FACEBOOK_APP_SECRET,undefined);assert.equal(env.FACEBOOK_APP_SECRET,secret);
  }
  for(const overrides of [{FACEBOOK_LOGIN_ENABLED:'false'},{CUSTOMER_OAUTH_PROVIDERS:'google,line'},{PRODUCTION_RELEASE_MODE:'PHASE1_PUBLIC'}]){
    const config=existingCustomerOAuth({...raw,...overrides});
    assert.equal(config.facebookClientSecret,undefined);assert.equal(config.facebookLoginEnabled,false);
  }
  for(const key of ['FACEBOOK_APP_ID','FACEBOOK_APP_SECRET','FACEBOOK_GRAPH_VERSION']){
    const config=existingCustomerOAuth({...raw,[key]:''});assert.equal(config.facebookClientSecret,undefined);assert.ok(config.googleClientId);
  }
  assert.throws(()=>existingCustomerOAuth({...raw,APP_URL:'https://wrong.invalid'}));
  const policy={facebookCustomerOAuthEnabled:facebookSelected(raw)};
  for(const [method,action] of [['GET','start'],['GET','callback'],['POST','link']]){
    assert(productionRequestAllowed(method,provider+'/'+action,'PRODUCTION',policy));
    assert(!productionRequestAllowed(method,provider+'/'+action,'PRODUCTION',{}));
  }
  assert(!productionRequestAllowed('POST',provider+'/reauth','PRODUCTION',policy));
});

test('a customer links Facebook to the signed-in account and the linked subject can sign in again',async t=>{
  const app=await fixture(t), session=await app.login(app.other), subject='9000000000000777';
  app.mock(identity(subject,app.other.email));
  const link=await app.expect(provider.slice(4)+'/link',{currentPassword:'LocalPassword123'},session);
  const state=new URL(link.body.authorizeUrl).searchParams.get('state');
  assert.match(state,/^[a-f0-9]{64}$/);
  const response=await app.hit('callback',{state,code:'synthetic-link-code'},session.cookie+'; '+link.cookie);
  assert.equal(new URL(response.headers.get('location')).hash,'#page=user-profile');
  const issued={cookie:cookie(response,'vc_session')};
  assert.equal((await app.expect('/auth/me',undefined,issued)).body.user.id,app.other.id);
  const status=(await app.expect('/auth/oauth/status',undefined,issued)).body;
  assert(status.providers.includes('facebook'));assert.equal(status.providerVerificationReady,false);
  app.mock(identity(subject));
  const again=await app.callback(await app.start());
  assert.equal((await app.expect('/auth/me',undefined,{cookie:cookie(again,'vc_session')})).body.user.id,app.other.id);
});
