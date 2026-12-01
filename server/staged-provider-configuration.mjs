import {facebookSelected} from './customer-oauth-runtime.mjs';
export const stagedProviderKeys=Object.freeze(['FACEBOOK_APP_ID','FACEBOOK_APP_SECRET','LINE_CHANNEL_ID','LINE_CHANNEL_SECRET','GOOGLE_CLIENT_ID','GOOGLE_CLIENT_SECRET','THAIBULKSMS_OTP_KEY','THAIBULKSMS_OTP_SECRET','THAIBULKSMS_API_KEY','THAIBULKSMS_API_SECRET','THAIBULKSMS_SENDER','THAIBULKSMS_EMAIL_OTP_TEMPLATE_ID','SMTP_HOST','SMTP_PORT','SMTP_USER','SMTP_PASSWORD','SMTP_FROM','SMTP_SECURE']);
export function stagedProviderEnvironment(raw) {
 if (raw.PROVIDER_CONFIGURATION_STAGED!==undefined && !['true','false'].includes(raw.PROVIDER_CONFIGURATION_STAGED))
  throw Error('Invalid staged provider flag');
 const staged=raw.PROVIDER_CONFIGURATION_STAGED==='true';
 if (!staged && !facebookSelected(raw)) return raw;
 if (staged && (raw.CURRENT_PHASE_FEATURES_ENABLED==='true' || raw.CUSTOMER_AUTH_ENABLED==='true'))
  throw Error('Staged provider secrets cannot be activated implicitly');
 // startServer captured the selected customer provider before preparing the generic runtime.
 const env={...raw};
 for (const key of staged ? stagedProviderKeys : ['FACEBOOK_APP_ID','FACEBOOK_APP_SECRET']) delete env[key];
 return env;
}
