import {bookingContactSettingKey} from './booking-contact.ts';
// Request-scoped batches: no cross-request caching of QR status or permissions.
export async function selectByIds(db, prefix, ids, suffix="") {
  const unique=[...new Set(ids.filter(Boolean))],rows=[];
  for(let offset=0;offset<unique.length;offset+=200){
    const chunk=unique.slice(offset,offset+200);
    rows.push(...await db.prepare(`${prefix} IN (${chunk.map(()=>"?").join(",")})${suffix}`).all(...chunk));
  }
  return rows;
}
export async function loadTrustContext(db,villas,{reviews=false,qr=true,directory=false,publicEvidence=directory,bookingContacts=false,planCache}={}) {
  if(!villas.length)return {subscriptions:new Map(),plans:new Map(),settings:new Map()};
  const keys=villas.flatMap(v=>[
    'villa_archive:'+v.id, 'villa_free_trial:'+v.id, 'merchant_free_period:'+v.owner_id,
    'account_status:'+v.owner_id, 'membership_ledger:'+v.owner_id, 'membership_grant:'+v.id, 'membership_policy:v1',
    ...(directory || (v.package_id==='basic' && v.payments===0 && v.expires===null) ? ['basic_grant:'+v.id] : []),
    ...(directory ? ['villa_approved:'+v.id, 'villa_page:'+v.id] : []),
    ...(publicEvidence ? ['registry_bank_verification:'+v.id,'merchant_receiving_bank:'+v.owner_id,'owner_verification:'+v.id] : []),
    ...(qr ? ['villa_qr:'+v.id] : []),
    ...(reviews ? ['villa_review:'+v.id,'villa_page:'+v.id] : []),
  ]);
  if (bookingContacts || (directory && publicEvidence)) keys.push(bookingContactSettingKey);
  const [subscriptions,plans,settings]=await Promise.all([
    selectByIds(db,"SELECT owner_id,lifecycle,expires FROM subscriptions WHERE owner_id",villas.map(v=>v.owner_id)),
    planCache ? [] : db.prepare("SELECT * FROM package_catalog").all(),
    directory && db.dialect==='postgres' ? db.prepare('SELECT key,value FROM system_settings WHERE key = ANY(?::text[])').all([...new Set(keys)])
              : selectByIds(db,"SELECT key,value FROM system_settings WHERE key",keys),
  ]);
  return {publicEvidence,subscriptions:new Map(subscriptions.map(row=>[row.owner_id,row])),plans:planCache??new Map(plans.map(row=>[row.id,row])),settings:new Map(settings.map(row=>[row.key,row]))};
}
