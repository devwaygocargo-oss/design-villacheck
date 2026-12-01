import {phase2ProductionTarget} from './phase2-production.mjs';
import {selectByIds} from './villa-read-context.mjs';
import {grantApplies, grantState, grantsForBatch, selectGrantForVilla} from './phase2-grant-selection.ts';
export {grantApplies, grantState, selectGrantForVilla};
export const grantEnvironment=db=>db.connectionIdentity?.host?.replace('-pooler.','.')===phase2ProductionTarget.host?'PRODUCTION':'SANDBOX';
export async function readEnvironmentGrants(db){
 const rows=await db.prepare("SELECT value FROM system_settings WHERE key LIKE 'phase2:v1:grant:%'").all();
 const environment=grantEnvironment(db);
 return rows.map(row=>JSON.parse(row.value)).filter(grant=>grant.environment===environment);
}
export async function phase2VillaGrants(db,villa){
 return (await readEnvironmentGrants(db)).filter(grant=>grantApplies(grant,villa));
}
export async function readVillaGrantSelection(db, villa, now) {
  const grants = await phase2VillaGrants(db, villa);
  if (!grants.length) return {grants, selected:null, selectionRow:undefined};
  const row = await db.prepare('SELECT value FROM system_settings WHERE key=?').get('phase2:v1:selection:'+villa.id);
  return {grants, selected:selectGrantForVilla(grants,row,villa,now), selectionRow:row};
}
export async function selectedPhase2GrantRecord(db,villa,now){
 return (await readVillaGrantSelection(db,villa,now)).selected;
}
export async function selectedPhase2Grant(db,villa,now){const g=await selectedPhase2GrantRecord(db,villa,now);return grantState(g,now)==='ACTIVE'?g:null;}

// Missing key = no applicable grants. A present key with null = managed, but no valid selection.
export async function selectedGrantsForVillas(db, villas, now, grantsByOwner) {
  const result = new Map();
  if (!grantsByOwner.size || !villas.length) return result;
  const applicable = grantsForBatch(villas,grantsByOwner);
  if (!applicable.size) return result;
  const keys = Array.from(applicable.keys(), id=>'phase2:v1:selection:'+id);
  const rows = await selectByIds(db,'SELECT key,value FROM system_settings WHERE key',keys);
  const selections = new Map(rows.map(row=>[row.key,row]));
  for (const villa of villas) {
    const grants = applicable.get(villa.id);
    if (grants) result.set(villa.id,selectGrantForVilla(grants,selections.get('phase2:v1:selection:'+villa.id),villa,now));
  }
  return result;
}

export async function currentReminderEntitlements(db, now, ownerId) {
  const villas = ownerId
    ? await db.prepare('SELECT id,owner_id FROM villas WHERE owner_id=?').all(ownerId)
    : await db.prepare('SELECT id,owner_id FROM villas').all();
  const current = new Map();
  if (!villas.length) return current;
  const grants = await readEnvironmentGrants(db);
  const selected = await selectedGrantsForVillas(db,villas,now,Map.groupBy(grants,grant=>grant.userId));
  for (const grant of selected.values()) {
    if (grant) current.set(grant.id,grant);
  }
  return current;
}
