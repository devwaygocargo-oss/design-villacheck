import {assertPhase2OrderTerms} from './phase2-finance.mjs';
import {grantState, readVillaGrantSelection, selectedGrantsForVillas} from './phase2-grants.mjs';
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
  const now = config.phase2Clock?.() ?? Date.now();
  const {grants,selected} = await readVillaGrantSelection(db,villa,now);
  if (!grants.length) {
    const sub = await db.prepare('SELECT expires,lifecycle FROM subscriptions WHERE owner_id=?').get(villa.owner_id);
    return legacyVisibility(villa,sub,now);
  }
  return readManagedGrantVisibility(db,villa,selected,now);
}

export async function readManagedGrantVisibility(db,villa,grant,now) {
  const order = grant?.orderId ? await db.prepare('SELECT value FROM system_settings WHERE key=?').get('phase2:v1:order:'+grant.orderId) : undefined;
  return managedVisibility(grant,villa,order,now);
}

// Only the selected order is needed to validate each grant. Keep these reads within one listing request.
export async function batchPaidQrVisibility(db,villas,config,grantsByOwner,subscriptions,selectedGrants) {
  requirePhase2(config);
  requirePhase2Database(db,config);
  const now = config.phase2Clock?.() ?? Date.now();
  const result = new Map();
  const selected = selectedGrants ?? await selectedGrantsForVillas(db,villas,now,grantsByOwner);
  const orderKeys = [];
  for (const grant of selected.values()) {
    if (grant?.orderId) orderKeys.push('phase2:v1:order:'+grant.orderId);
  }
  const orders = await selectByIds(db,'SELECT key,value FROM system_settings WHERE key',orderKeys);
  const orderByKey = new Map(orders.map(row=>[row.key,row]));
  for (const villa of villas) {
    if (!selected.has(villa.id)) {
      result.set(villa.id,legacyVisibility(villa,subscriptions.get(villa.owner_id),now));
      continue;
    }
    const grant=selected.get(villa.id);
    const order=grant?.orderId ? orderByKey.get('phase2:v1:order:'+grant.orderId) : undefined;
    result.set(villa.id,managedVisibility(grant,villa,order,now));
  }
  return result;
}
