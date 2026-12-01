import {provinceSearchKeys} from './thai-provinces.mjs';

// Read directory candidates; callers still enforce publication and live trust decisions.
interface CandidateVilla {
  id: string;
  owner_id: string;
  province: string;
  created: string;
  [field: string]: unknown;
}

interface ReadDatabase {
  dialect?: string;
  prepare(sql: string): { all(...args: (string | number | string[])[]): Promise<CandidateVilla[]> };
}

// Stored snapshots also contain media and free text. A text match is only a prefilter;
// escaped JSON always gets the JS projection check, including old Unicode escapes.
const possibleSnapshotMatch = `EXISTS (
    SELECT 1 FROM system_settings s WHERE s.key = 'villa_approved:' || v.id
    AND (strpos(s.value, to_json(?::text)::text) > 0 OR strpos(s.value, chr(92)) > 0)
  )`;

export function readCoverCandidates(db: ReadDatabase, ownerId: string, photoPath: string, phase2: boolean) {
  if (phase2 && db.dialect === 'sqlite') {
    // SQLite has no to_json(text). Final publication checks inspect the approved snapshot.
    return db.prepare("SELECT v.* FROM villas v WHERE v.owner_id = ? AND v.status = 'approved'").all(ownerId);
  }
  const match = phase2 ? `(v.photo_url = ? OR ${possibleSnapshotMatch})` : 'v.photo_url = ?';
  return db.prepare(`SELECT v.* FROM villas v WHERE v.owner_id = ? AND v.status = 'approved' AND ${match}`)
    .all(ownerId, photoPath, ...(phase2 ? [photoPath] : []));
}

interface BatchOptions {
  cursor?: Pick<CandidateVilla, 'created' | 'id'>;
  limit: number;
  province?: string;
  phase2: boolean;
}

export function readVillaCandidates(db: ReadDatabase, { cursor, limit, province, phase2 }: BatchOptions) {
  const predicates = ["v.status='approved'", "v.qr IS NOT NULL"];
  const params: (string | number | string[])[] = [];
  if (province && db.dialect !== 'sqlite') {
    const keys = provinceSearchKeys(province);
    // Keep this a superset of the JS match, including mixed-case English, Thai prefixes,
    // Unicode compatibility spellings, and escaped provinces inside old snapshots.
    const currentProvince = "lower(regexp_replace(regexp_replace(normalize(v.province, NFKC), '^[[:space:]]+|[[:space:]]+$', '', 'g'), '^จังหวัด[[:space:]]*', '')) = ANY(?::text[])";
    if (phase2) {
      predicates.push(`(${currentProvince} OR EXISTS (
        SELECT 1 FROM system_settings s WHERE s.key = 'villa_approved:' || v.id
        AND (strpos(s.value, chr(92)) > 0 OR EXISTS (
          SELECT 1 FROM unnest(?::text[]) AS lookup(spelling)
          WHERE strpos(lower(normalize(s.value, NFKC)), lookup.spelling) > 0
        ))
      ))`);
      params.push(keys, keys);
    } else {
      predicates.push(currentProvince);
      params.push(keys);
    }
  }
  if (cursor) {
    predicates.push("(v.created, v.id) < (?, ?)");
    params.push(cursor.created, cursor.id);
  }
  params.push(limit);

  return db.prepare(`SELECT v.* FROM villas v WHERE ${predicates.join(' AND ')}
    ORDER BY v.created DESC, v.id DESC LIMIT ?`).all(...params);
}
