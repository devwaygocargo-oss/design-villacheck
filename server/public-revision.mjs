import {paidQrVisibility,batchPaidQrVisibility} from './phase2-paid-qr-visibility.mjs';
import {readEnvironmentGrants} from './phase2-grants.mjs';
import {requirePhase2,requirePhase2Database} from './phase2-policy.mjs';
import {readVillaCandidates} from './public-villa-candidates.ts';
import {loadTrustContext,selectByIds} from './villa-read-context.mjs';
import {archivedVilla} from './villa-archive.mjs';
import {publicCover} from './cover-review.mjs';
import {isVillaReference} from './villa-reference.mjs';
import {demoVillaVisibilityKey,demoVillasVisibleValue,isDemoVilla,isAllocatedTestListing,isProductionCleanupTestListing} from "./demo-villa-visibility.mjs"
// Approved public state is independent of the mutable draft. Never return private snapshots directly.
export async function publicRevision(db,current,context,options){
 if (!current) return null;
 const visibility = context?.visibility?.get(current.id) ?? await paidQrVisibility(db,current,options?.phase2Config);
 if (!visibility.visible) return null;
 if (isProductionCleanupTestListing(current)) return {...current,status:'pending'};
 const archived = context ? context.archived?.has(current.id) : await archivedVilla(db,current.id);
 if (archived) return {...current,status:'archived'};
 if (!['approved','pending','changes','rejected'].includes(current.status)) return current;
 const reversed = context ? context.holds.has(current.id)
  : await db.prepare("SELECT id FROM invoices WHERE villa_id=? AND status='paid' AND payment_status='FAILED' LIMIT 1").get(current.id);
 if (reversed) return {...current,status:'pending'};
 if (current.status !== 'approved') return current;
 if (visibility.reason !== 'ENTITLEMENT_ACTIVE') return {...current,photo_url:publicCover(current)};

 // A missing approved snapshot must not expose the mutable draft on a managed plan.
 const snapshot = context?.snapshots ? context.snapshots.get(current.id)
  : JSON.parse((await db.prepare('SELECT value FROM system_settings WHERE key=?').get('villa_approved:'+current.id))?.value || 'null');
 const approved = snapshot?.villa;
 if (!approved || approved.id !== current.id || approved.owner_id !== current.owner_id ||
     approved.status !== 'approved' || !Array.isArray(snapshot.media)) {
  return {...current,status:'pending',photo_url:''};
 }
 return {...approved,qr:current.qr,expires:current.expires,_approvedSnapshot:snapshot,photo_url:publicCover(approved)};
}
export async function resolvePublicQr(db,qr,options={}){
 const {includeInactive=false}=options;
 let current=await db.prepare("SELECT * FROM villas WHERE qr=?").get(qr)
 if(!current){const alias=await db.prepare("SELECT value FROM system_settings WHERE key=?").get("qr_alias:"+qr);if(alias)current=await db.prepare("SELECT * FROM villas WHERE id=?").get(JSON.parse(alias.value).villaId)}
 if(!current&&isVillaReference(qr)){
  const history=await db.prepare("SELECT value FROM system_settings WHERE key LIKE 'villa_approved_history:%' AND value LIKE ?").all('%"qr":"'+qr+'"%')
  const snapshot=history.map(r=>JSON.parse(r.value)).find(s=>s.villa.qr===qr)
  if(snapshot)current=await db.prepare("SELECT * FROM villas WHERE id=?").get(snapshot.villa.id)
 }
 const published=await publicRevision(db,current,undefined,options)
 return published?.status==="approved"?published:includeInactive&&published?.qr&&!isProductionCleanupTestListing(published)&&["pending","changes","rejected"].includes(published.status)?published:null
}
export async function publishedVillas(db,options){
 const result=[];
 for await (const batch of publishedVillaBatches(db,options)) result.push(...batch);
 return result;
}

export function isDirectoryVilla(villa, showDemo) {
 return villa?.status==='approved' && (showDemo || !isDemoVilla(villa)) && !isAllocatedTestListing(villa);
}

// Seek by the same two fields used for display. Hidden rows never consume the caller's result limit.
export async function* publishedVillaBatches(db,options,initialSize=100){
 for await(const batch of readPublicDirectoryBatches(db,options,{initialSize,includeTrust:false}))yield batch.villas;
}

async function loadPublicationRows(db,villas,phase2){
 const [settings,subscriptions]=await Promise.all([
  selectByIds(db,'SELECT key,value FROM system_settings WHERE key',villas.flatMap(v=>['villa_archive:'+v.id,'villa_approved:'+v.id])),
  phase2 ? selectByIds(db,'SELECT owner_id,expires,lifecycle FROM subscriptions WHERE owner_id',villas.map(v=>v.owner_id)) : [],
 ]);
 return {settings:new Map(settings.map(row=>[row.key,row])),subscriptions:new Map(subscriptions.map(row=>[row.owner_id,row]))};
}

export async function* readPublicDirectoryBatches(db,options,{initialSize=100,province='',includeTrust=true,publicEvidence=true}={}){
 const config=options?.phase2Config;
 let cursor,grantsByOwner,planCache;
 let batchSize=initialSize;
 const demoFlag=await db.prepare('SELECT value FROM system_settings WHERE key=?').get(demoVillaVisibilityKey);
 const showDemo=demoVillasVisibleValue(demoFlag);
 while(true){
  const current=await readVillaCandidates(db,{
   cursor,limit:batchSize,province,phase2:config?.phase2Enabled===true,
  });
  if(!current.length)return;
  const [trustContext,blocked]=await Promise.all([
   includeTrust ? loadTrustContext(db,current,{directory:true,publicEvidence,planCache}) : loadPublicationRows(db,current,config?.phase2Enabled),
   selectByIds(db,"SELECT DISTINCT villa_id FROM invoices WHERE status='paid' AND payment_status='FAILED' AND villa_id",current.map(v=>v.id)),
  ]);
  planCache=trustContext.plans;
  const context={archived:new Set(),holds:new Set(blocked.map(row=>row.villa_id)),snapshots:new Map()};
  for(const v of current){
   const archive=trustContext.settings.get('villa_archive:'+v.id);
   if(archive && JSON.parse(archive.value).state==='ARCHIVED')context.archived.add(v.id);
   const snapshot=trustContext.settings.get('villa_approved:'+v.id);
   if(snapshot)context.snapshots.set(v.id,JSON.parse(snapshot.value));
  }
  if(config?.phase2Enabled){
   if(!grantsByOwner){
    requirePhase2(config);
    requirePhase2Database(db,config);
    grantsByOwner=Map.groupBy(await readEnvironmentGrants(db),grant=>grant.userId);
   }
   context.visibility=await batchPaidQrVisibility(db,current,config,grantsByOwner,trustContext.subscriptions);
  }
  const projected=await Promise.all(current.map(v=>publicRevision(db,v,context,options)));
  const villas=projected.filter(v=>isDirectoryVilla(v,showDemo));
  yield {villas,trustContext};
  if(current.length<batchSize)return;
  cursor=current.at(-1);
  batchSize=Math.min(batchSize*2,100);
 }
}
export async function rememberQr(db,villa){
 if(!villa?.qr)return
 await db.prepare("INSERT INTO system_settings(key,value) VALUES (?,?) ON CONFLICT(key) DO NOTHING").run("qr_alias:"+villa.qr,JSON.stringify({villaId:villa.id}))
}
