import {paidQrVisibility, readManagedGrantVisibility} from './phase2-paid-qr-visibility.mjs';
import {createHash} from 'node:crypto';
import {readVillaGrantSelection,selectGrantForVilla,grantState} from './phase2-grants.mjs';
import {requirePhase2,requirePhase2Database,phase2Defaults} from './phase2-policy.mjs';
const DAY=86400000;
export async function phase2VillaAccess(db,villa,config,now=config?.phase2Clock?.()??Date.now()){
 if(!config?.phase2Enabled)return null;
 return (await readVillaMembership(db,villa,config,now)).access;
}

async function sevenDayReminder(db, grant, state, now) {
 if (!grant?.endsAt) return null;
 const row=await db.prepare('SELECT value FROM system_settings WHERE key=?').get('phase2:v1:policy');
 const policy={...phase2Defaults,...(row ? JSON.parse(row.value) : {})};
 if (!policy.remindersEnabled || !policy.noticeChannels?.includes('IN_APP')) return null;
 const expiryHash=createHash('sha256').update(JSON.stringify(grant.endsAt)).digest('hex');
 const noticeRow=await db.prepare('SELECT value FROM system_settings WHERE key=?')
  .get(`phase2:v1:notice:${grant.id}:${expiryHash}:7`);
 const notice=noticeRow && JSON.parse(noticeRow.value);
 if (notice?.offsetDays!==7 || notice.status==='CANCELLED' ||
     !(Date.parse(notice.createdAt)<=Date.parse(notice.scheduledFor))) return null;
 return {
  id:notice.id, scheduledFor:notice.scheduledFor, expiresAt:grant.endsAt,
  available:state==='ACTIVE' && Date.parse(notice.scheduledFor)<=now,
 };
}

export async function readVillaMembership(db,villa,config,now){
 requirePhase2(config);
 requirePhase2Database(db,config);
 const {grants,selected:grant,selectionRow}=await readVillaGrantSelection(db,villa,now);
 if(!grants.length)return {grants,selected:null,access:null};
 const state=grantState(grant,now),expiresAt=grant?.endsAt||null;
 const reminder=await sevenDayReminder(db,grant,state,now);
 const visibleAt=config.phase2Clock?.()??Date.now();
 const qrGrant=visibleAt===now ? grant : selectGrantForVilla(grants,selectionRow,villa,visibleAt);
 const qrVisibility=await readManagedGrantVisibility(db,villa,qrGrant,visibleAt);
 const access={
  paidQrExpiryScoped:true, publicQrVisible:qrVisibility.visible, reminder, managed:true,
  grantId:grant?.id||null, packageId:grant?.packageId||null, state, expiresAt,
  serverNow:new Date(now).toISOString(),
  remainingDays:expiresAt?Math.max(0,Math.ceil((Date.parse(expiresAt)-now)/DAY)):null,
  canEdit:state!=='EXPIRED', qrRetainedAfterExpiry:true,
 };
 return {grants,selected:grant,access};
}
export async function assertPhase2VillaEditing(db,actor,villa,config){
 if(!config?.phase2Enabled||actor?.role==='admin'||actor?.admin)return;
 if(!villa||villa.owner_id!==actor?.id)throw Object.assign(Error('ไม่พบที่พัก'),{status:404});
 const access=await phase2VillaAccess(db,villa,config);
 if(access?.state==='EXPIRED')throw Object.assign(Error('แพ็กเกจหมดอายุ ไม่สามารถแก้ไขที่พักได้ กรุณาต่ออายุ / Subscription expired; property editing disabled'),{status:403,code:'PHASE2_SUBSCRIPTION_EXPIRED'});
}
// Public continuity never changes internal entitlement/verification status.
export async function phase2PublicContinuity(db,villa,config){
 if(!config?.phase2Enabled||config.publicPublicationDisabled||villa.status!=='approved'||!villa.qr)return false;
 const visibility=await paidQrVisibility(db,villa,config);
 if(visibility.reason!=='ENTITLEMENT_ACTIVE')return false;
 const row=await db.prepare('SELECT value FROM system_settings WHERE key=?').get('villa_approved:'+villa.id);let s;try{s=row&&JSON.parse(row.value)}catch{return false}
 return s?.villa?.id===villa.id&&s.villa.owner_id===villa.owner_id&&s.villa.status==='approved'&&Array.isArray(s.media);
}

export const isPublicQrActive=trust=>(trust.publicQrStatus||trust.qrStatus)==='ACTIVE';
