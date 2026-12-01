// Read directory candidates; callers still enforce publication and live trust decisions.
interface CandidateVilla {
  id: string;
  owner_id: string;
  province: string;
  created: string;
  [field: string]: unknown;
}

interface ReadDatabase {
  prepare(sql: string): { all(...args: (string | number)[]): Promise<CandidateVilla[]> };
}

// Stored snapshots also contain media and free text. A text match is only a prefilter;
// escaped JSON always gets the JS projection check, including old Unicode escapes.
const possibleSnapshotMatch = `EXISTS (
    SELECT 1 FROM system_settings s WHERE s.key = 'villa_approved:' || v.id
    AND (strpos(s.value, to_json(?::text)::text) > 0 OR strpos(s.value, chr(92)) > 0)
  )`;

export function readCoverCandidates(db: ReadDatabase, ownerId: string, photoPath: string, phase2: boolean) {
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
  const params: (string | number)[] = [];
  if (province) {
    // An approved snapshot may still have the old province after a draft edit.
    // Include both candidates; the API checks the actual published province again.
    if (phase2) {
      predicates.push(`(v.province = ? OR ${possibleSnapshotMatch})`);
      params.push(province, province);
    } else {
      predicates.push("v.province = ?");
      params.push(province);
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
