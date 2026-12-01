import {phase2ProductionTarget} from './phase2-production.mjs';
import {selectByIds} from './villa-read-context.mjs';
import {grantApplies, grantState, selectOwnerGrants, selectGrantForVilla} from './phase2-grant-selection.ts';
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
  const relevant = villas.filter(villa => grantsByOwner.get(villa.owner_id)?.length);
  if (!relevant.length) return result;
  const prefix = 'phase2:v1:selection:';
  const rows = await selectByIds(db,'SELECT key,value FROM system_settings WHERE key',relevant.map(v=>prefix+v.id));
  const selections = new Map(rows.map(row=>[row.key.slice(prefix.length),row]));
  const owners = Map.groupBy(relevant,v=>v.owner_id);
  for (const [owner, owned] of owners) {
    selectOwnerGrants(owned,grantsByOwner.get(owner),selections,now,result);
  }
  if (owners.size === 1) return result;
  // Keep the caller's villa order for reminder enumeration even when owners interleave.
  const ordered = new Map();
  for (const villa of relevant) if (result.has(villa.id)) ordered.set(villa.id,result.get(villa.id));
  return ordered;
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
