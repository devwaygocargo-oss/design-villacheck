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

type SelectionRow = {value:string};
type Ranked<T> = {grant:T; active:boolean; start:number; position:number};
type Scope<T> = {best?:Ranked<T>; requested?:Map<string,Ranked<T>>};

function intervalState(start:number, end:number, now:number) {
  if (!Number.isFinite(now) || !Number.isFinite(start) || !Number.isFinite(end) || start >= end) return 'EXPIRED';
  return now < start ? 'SCHEDULED' : now < end ? 'ACTIVE' : 'EXPIRED';
}

export function grantState(grant: Grant | null | undefined, now:number) {
  return grant ? intervalState(Date.parse(grant.startsAt), Date.parse(grant.endsAt), now) : 'NOT_STARTED';
}

function supportedEnvironment(grant:Grant) {
  return grant.environment === 'SANDBOX' || grant.environment === 'PRODUCTION';
}

export function grantApplies(grant:Grant, villa:VillaIdentity) {
  return supportedEnvironment(grant) && grant.userId === villa.owner_id &&
    (grant.scope === 'MERCHANT_ACCOUNT' || grant.villaId === villa.id);
}

function rank<T extends Grant>(grant:T, position:number, now:number):Ranked<T> {
  const start = Date.parse(grant.startsAt);
  return {grant, position, active:intervalState(start, Date.parse(grant.endsAt), now) === 'ACTIVE',
    start:Number.isFinite(start) ? start : -Infinity};
}

// Prefer an active grant, then the latest start, then the first record in storage order.
function preferred<T>(a:Ranked<T>|undefined, b:Ranked<T>|undefined) {
  if (!a || !b) return a ?? b;
  if (a.active !== b.active) return a.active ? a : b;
  if (a.start !== b.start) return a.start > b.start ? a : b;
  return a.position < b.position ? a : b;
}

function selectionId(row:SelectionRow, villa:VillaIdentity):string|null {
  try {
    const value = JSON.parse(row.value);
    return value?.userId === villa.owner_id && typeof value.grantId === 'string' ? value.grantId : null;
  } catch {
    return null; // A damaged explicit selection must never enable a fallback grant.
  }
}

export function selectGrantForVilla<T extends Grant>(
  grants: readonly T[], row: SelectionRow | undefined, villa: VillaIdentity, now:number,
): T|null {
  if (row) {
    const id = selectionId(row, villa);
    return grants.find(grant => grant.id === id) ?? null;
  }
  let best:Ranked<T>|undefined;
  for (const [i, grant] of grants.entries()) best = preferred(best, rank(grant, i, now));
  return best?.grant ?? null;
}

/** Evaluate account history once per owner. No list of shared grants is copied onto each villa. */
export function selectOwnerGrants<T extends Grant>(
  villas:readonly VillaIdentity[], grants:readonly T[], rows:ReadonlyMap<string,SelectionRow>, now:number,
  result:Map<string,T|null>,
) {
  if (!villas.length || !grants.length) return;
  if (grants.length === 1) {
    const grant = grants[0];
    for (const villa of villas) {
      if (!grantApplies(grant,villa)) continue;
      const row = rows.get(villa.id);
      result.set(villa.id,!row || selectionId(row,villa) === grant.id ? grant : null);
    }
    return;
  }
  const owner = villas[0].owner_id;
  const local = new Map<string,Scope<T>>(villas.map(v => [v.id,{}]));
  const selected = new Map<string,string|null>();
  const requested = new Set<string>();
  const account:Scope<T> = {};
  for (const villa of villas) {
    const row = rows.get(villa.id);
    if (!row) continue;
    const id = selectionId(row,villa);
    selected.set(villa.id,id);
    if (id !== null) requested.add(id);
  }
  for (const [position, grant] of grants.entries()) {
    if (grant.userId !== owner || !supportedEnvironment(grant)) continue;
    const scope = grant.scope === 'MERCHANT_ACCOUNT' ? account : local.get(grant.villaId ?? '');
    if (!scope) continue;
    const candidate = rank(grant,position,now);
    scope.best = preferred(scope.best,candidate);
    if (requested.has(grant.id)) {
      scope.requested ??= new Map();
      if (!scope.requested.has(grant.id)) scope.requested.set(grant.id,candidate);
    }
  }
  for (const villa of villas) {
    const scope = local.get(villa.id)!;
    if (!scope.best && !account.best) continue;
    const id = selected.get(villa.id);
    if (id === undefined) {
      result.set(villa.id,preferred(scope.best,account.best)!.grant);
      continue;
    }
    const shared = id === null ? undefined : account.requested?.get(id);
    const own = id === null ? undefined : scope.requested?.get(id);
    const first = shared && own ? (shared.position < own.position ? shared : own) : shared ?? own;
    result.set(villa.id,first?.grant ?? null);
  }
}
