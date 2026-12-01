import {assertPhase2OrderTerms} from './phase2-finance.mjs';
import {grantApplies, grantState, phase2VillaGrants, selectGrantForVilla} from './phase2-grants.mjs';
import {requirePhase2, requirePhase2Database} from './phase2-policy.mjs';
import {selectByIds} from './villa-read-context.mjs';

function legacyVisibility(villa, subscription, now) {
  const expiry = subscription?.expires || villa.expires;
  if (!expiry) return {scoped:true, visible:false, reason:'NO_CONFIRMED_ENTITLEMENT'};
  const visible = now < Date.parse(expiry) && !['SUSPENDED','CANCELLED'].includes(subscription?.lifecycle);
  return {scoped:true, visible, reason:visible ? 'LEGACY_ACTIVE' : 'LEGACY_EXPIRED'};
}

function validOrder(grant, villa, row) {
  try {
    const order = JSON.parse(row.value);
    assertPhase2OrderTerms(order);
    if (order.status !== 'succeeded' || order.grantId !== grant.id || order.userId !== villa.owner_id ||
        order.villaId !== villa.id || order.packageId !== grant.packageId || order.environment !== grant.environment) return false;
    if (grant.source !== 'COMPANY_APPROVED_ORDER') return true;
    return order.companyStatus === 'APPROVED' && order.companyDecidedAt === grant.startsAt &&
      order.companyDecidedBy === grant.approvedBy && Date.parse(grant.endsAt) - Date.parse(grant.startsAt) === 30*86400000;
  } catch {
    return false;
  }
}

function managedVisibility(grant, villa, orderRow, now) {
  const visible = Boolean(grant && Number.isFinite(Date.parse(grant.startsAt)) &&
    Number.isFinite(Date.parse(grant.endsAt)) && grantState(grant,now) === 'ACTIVE' &&
    (!grant.orderId || validOrder(grant,villa,orderRow)));
  return {scoped:true, visible, reason:visible ? 'ENTITLEMENT_ACTIVE' : 'ENTITLEMENT_INACTIVE'};
}

export async function paidQrVisibility(db,villa,config) {
  if (!villa || config?.phase2Enabled !== true) return {scoped:false,visible:true,reason:'EXISTING_POLICY_RETAINED'};
  requirePhase2(config);
  requirePhase2Database(db,config);
  const grants = await phase2VillaGrants(db,villa);
  const now = config.phase2Clock?.() ?? Date.now();
  if (!grants.length) {
    const sub = await db.prepare('SELECT expires,lifecycle FROM subscriptions WHERE owner_id=?').get(villa.owner_id);
    return legacyVisibility(villa,sub,now);
  }
  const selection = await db.prepare('SELECT value FROM system_settings WHERE key=?').get('phase2:v1:selection:'+villa.id);
  const grant = selectGrantForVilla(grants,selection,villa,now);
  const order = grant?.orderId && await db.prepare('SELECT value FROM system_settings WHERE key=?').get('phase2:v1:order:'+grant.orderId);
  return managedVisibility(grant,villa,order,now);
}

// Only the selected order is needed to validate each grant. Keep these reads within one listing request.
export async function batchPaidQrVisibility(db,villas,config,grantsByOwner,subscriptions) {
  requirePhase2(config);
  requirePhase2Database(db,config);
  const now = config.phase2Clock?.() ?? Date.now();
  const result = new Map();
  const managed = [];
  for (const villa of villas) {
    const grants = (grantsByOwner.get(villa.owner_id) || []).filter(g=>grantApplies(g,villa));
    if (grants.length) managed.push({villa,grants});
    else result.set(villa.id,legacyVisibility(villa,subscriptions.get(villa.owner_id),now));
  }
  const prefix = 'SELECT key,value FROM system_settings WHERE key';
  const selections = await selectByIds(db,prefix,managed.map(({villa})=>'phase2:v1:selection:'+villa.id));
  const selectionByKey = new Map(selections.map(row=>[row.key,row]));
  const selected = managed.map(({villa,grants})=>({
    villa,
    grant:selectGrantForVilla(grants,selectionByKey.get('phase2:v1:selection:'+villa.id),villa,now)
  }));
  const orderKeys = selected.filter(({grant})=>grant?.orderId).map(({grant})=>'phase2:v1:order:'+grant.orderId);
  const orders = await selectByIds(db,prefix,orderKeys);
  const orderByKey = new Map(orders.map(row=>[row.key,row]));
  for (const {villa,grant} of selected) {
    result.set(villa.id,managedVisibility(grant,villa,orderByKey.get('phase2:v1:order:'+grant?.orderId),now));
  }
  return result;
}
