import {trustDto} from './catalog.mjs';
import {merchantFreePeriod} from './merchant-free-period.mjs';
import {villaFreeTrial} from './villa-free-trial.mjs';
import {verificationCapabilities} from './package-entitlements.mjs';
import {loadTrustContext} from './villa-read-context.mjs';
import {readEnvironmentGrants, selectedGrantsForVillas} from './phase2-grants.mjs';
import {batchPaidQrVisibility} from './phase2-paid-qr-visibility.mjs';

const includesOwnerProof = packageId => verificationCapabilities[packageId]?.onlineOwnerVerification === true;

function activeLegacyGrant(row, villa, now) {
  if (!row) return false;
  const grant = JSON.parse(row.value);
  return grant?.state === 'APPROVED' && grant.ownerId === villa.owner_id && grant.villaId === villa.id &&
    grant.packageId === villa.package_id && Date.parse(grant.validFrom) <= now && now < Date.parse(grant.validUntil);
}

// The ability to submit or accept evidence is separate from any previously published review.
export async function eligibleOwnerProofIds(db, villas, trustOptions = {}, existingContext) {
  const eligible = new Set();
  const candidates = villas.filter(v => v.status === 'approved' && v.qr && includesOwnerProof(v.package_id));
  if (!candidates.length) return eligible;
  const context = existingContext ?? await loadTrustContext(db, candidates);
  const config = trustOptions.phase2Config;
  const now = config?.phase2Clock?.() ?? Date.now();
  let selected, visibility;
  if (config?.phase2Enabled) {
    const grants = Map.groupBy(await readEnvironmentGrants(db), grant => grant.userId);
    selected = await selectedGrantsForVillas(db, candidates, now, grants);
    visibility = await batchPaidQrVisibility(db, candidates, config, grants, context.subscriptions, selected);
  }
  await Promise.all(candidates.map(async villa => {
    if (visibility && !visibility.get(villa.id)?.visible) return;
    // Public continuity for an expired QR is not a current entitlement to submit evidence.
    const trust = await trustDto(db, villa, context, {requireFiniteExpiry:trustOptions.requireFiniteExpiry});
    if (trust.qrStatus !== 'ACTIVE') return;
    if (selected?.has(villa.id)) {
      if (includesOwnerProof(selected.get(villa.id)?.packageId)) eligible.add(villa.id);
      return;
    }
    if (!(Date.parse(villa.expires) > now)) return;
    const trial = await villaFreeTrial(db, villa, now, context);
    const period = trial ?? await merchantFreePeriod(db, villa.owner_id, now, context);
    if (villa.payments > 0 || period?.state === 'ACTIVE' ||
        activeLegacyGrant(context.settings.get('membership_grant:' + villa.id), villa, now)) eligible.add(villa.id);
  }));
  return eligible;
}
