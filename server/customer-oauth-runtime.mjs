const targets = {
  staging: {project:'prj_3A3Lygt3Z9Pt3D9p8bk693fTfHiC', url:'https://design-villacheck.vercel.app'},
  production: {project:'prj_AojlAe1eFqvqEnKd3FPENLbr3DtO', url:'https://www.villacheckth.com'},
};

export function facebookSelected(env) {
  const target=targets[env.APP_ENV];
  return Boolean(target) && target.project===env.VERCEL_PROJECT_ID && target.url===env.APP_URL &&
    env.CUSTOMER_OAUTH_EXISTING_ENABLED==='true' && env.FACEBOOK_LOGIN_ENABLED==='true' &&
    (env.APP_ENV==='staging' || (env.APP_ENV==='production' && env.PRODUCTION_RELEASE_MODE==='PRODUCTION')) &&
    (env.CUSTOMER_OAUTH_PROVIDERS || '').split(',').includes('facebook');
}

export function existingCustomerOAuth(raw) {
  for (const key of ['CUSTOMER_OAUTH_EXISTING_ENABLED','CUSTOMER_OAUTH_PUBLIC_USER_REGISTRATION_ENABLED','CUSTOMER_OAUTH_PUBLIC_MERCHANT_REGISTRATION_ENABLED']) {
    if (raw[key]!==undefined && !['true','false'].includes(raw[key])) throw Error('Invalid customer OAuth flag');
  }
  const userSignup=raw.CUSTOMER_OAUTH_PUBLIC_USER_REGISTRATION_ENABLED==='true';
  const merchantSignup=raw.CUSTOMER_OAUTH_PUBLIC_MERCHANT_REGISTRATION_ENABLED==='true';
  if (raw.CUSTOMER_OAUTH_EXISTING_ENABLED!=='true') {
    if (userSignup || merchantSignup) throw Error('Public registration requires protected customer OAuth');
    return {};
  }
  const target=targets[raw.APP_ENV];
  if (!target || raw.VERCEL_PROJECT_ID!==target.project || raw.APP_URL!==target.url ||
      raw.PAYMENT_ACCESS_MODE!=='DISABLED' || raw.COOKIE_SECURE!=='true') throw Error('Customer OAuth target rejected');
  const selected=(raw.CUSTOMER_OAUTH_PROVIDERS ?? 'google,line').split(',');
  if (selected.some(p=>!['google','line','facebook'].includes(p)) || new Set(selected).size!==selected.length)
    throw Error('Customer OAuth provider selection rejected');
  const google=selected.includes('google') && Boolean(raw.GOOGLE_CLIENT_ID || raw.GOOGLE_CLIENT_SECRET);
  const line=selected.includes('line') && Boolean(raw.LINE_CHANNEL_ID || raw.LINE_CHANNEL_SECRET);
  const facebookLoginEnabled=facebookSelected(raw);
  const facebookReady=facebookLoginEnabled && Boolean(raw.FACEBOOK_APP_SECRET) &&
    /^\d+$/.test(raw.FACEBOOK_APP_ID||'') && /^v\d+\.0$/.test(raw.FACEBOOK_GRAPH_VERSION||'');
  if ((google && (!raw.GOOGLE_CLIENT_ID || !raw.GOOGLE_CLIENT_SECRET)) ||
      (line && (!raw.LINE_CHANNEL_ID || !raw.LINE_CHANNEL_SECRET)) || (!google && !line && !facebookLoginEnabled))
    throw Error('Complete customer provider credentials required');
  return {
    oauthExistingAccountsOnly:true, oauthPublicUserRegistration:userSignup, oauthPublicMerchantRegistration:merchantSignup,
    googleClientId:google?raw.GOOGLE_CLIENT_ID:undefined, googleClientSecret:google?raw.GOOGLE_CLIENT_SECRET:undefined,
    lineClientId:line?raw.LINE_CHANNEL_ID:undefined, lineClientSecret:line?raw.LINE_CHANNEL_SECRET:undefined,
    facebookLoginEnabled, facebookClientId:facebookReady?raw.FACEBOOK_APP_ID:undefined,
    facebookClientSecret:facebookReady?raw.FACEBOOK_APP_SECRET:undefined, facebookVersion:facebookReady?raw.FACEBOOK_GRAPH_VERSION:undefined,
  };
}
