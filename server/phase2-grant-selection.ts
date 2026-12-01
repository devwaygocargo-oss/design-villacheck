interface VillaIdentity {
  id: string;
  owner_id: string;
}

interface Grant {
  id: string;
  userId: string;
  villaId?: string;
  scope?: string;
  environment: string;
  startsAt: string;
  endsAt: string;
}

export function grantState(grant: Grant | null | undefined, now: number) {
  if (!grant) return 'NOT_STARTED';
  if (now < Date.parse(grant.startsAt)) return 'SCHEDULED';
  return now < Date.parse(grant.endsAt) ? 'ACTIVE' : 'EXPIRED';
}

export function grantApplies(grant: Grant, villa: VillaIdentity) {
  return (grant.environment === 'SANDBOX' || grant.environment === 'PRODUCTION') &&
    grant.userId === villa.owner_id && (grant.scope === 'MERCHANT_ACCOUNT' || grant.villaId === villa.id);
}

export function selectGrantForVilla<T extends Grant>(
  grants: readonly T[], row: { value: string } | undefined, villa: VillaIdentity, now: number,
): T | null {
  if (row) {
    // An explicit selection is authoritative, even when it no longer resolves.
    const {userId, grantId}: {userId?: unknown; grantId?: unknown} = JSON.parse(row.value);
    if (userId !== villa.owner_id) return null;
    return grants.find(grant => grant.id === grantId) ?? null;
  }
  const active = grants.filter(grant => grantState(grant, now) === 'ACTIVE');
  const candidates = active.length ? active : [...grants];
  return candidates.sort((a,b) => Date.parse(b.startsAt) - Date.parse(a.startsAt))[0] ?? null;
}

/** Preserve the storage order, including ties between account-wide and property grants. */
export function grantsForBatch<T extends Grant>(villas: readonly VillaIdentity[], byOwner: ReadonlyMap<string, readonly T[]>) {
  const villaIdsByOwner = new Map<string, Set<string>>();
  for (const villa of villas) {
    if (!byOwner.has(villa.owner_id)) continue;
    const ids = villaIdsByOwner.get(villa.owner_id);
    if (ids) ids.add(villa.id);
    else villaIdsByOwner.set(villa.owner_id, new Set([villa.id]));
  }
  const result = new Map<string, T[]>();
  for (const [owner, ids] of villaIdsByOwner) {
    for (const grant of byOwner.get(owner) ?? []) {
      if (grant.userId !== owner || (grant.environment !== 'PRODUCTION' && grant.environment !== 'SANDBOX')) continue;
      if (grant.scope === 'MERCHANT_ACCOUNT') {
        for (const id of ids) append(id, grant);
      } else if (grant.villaId && ids.has(grant.villaId)) {
        append(grant.villaId, grant);
      }
    }
  }
  return result;

  function append(id: string, grant: T) {
    const grants = result.get(id);
    if (grants) grants.push(grant);
    else result.set(id, [grant]);
  }
}
