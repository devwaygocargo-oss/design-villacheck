export const ownerProofFileTypes = {
  face: ['image/jpeg','image/png','video/mp4'],
  house: ['application/pdf','image/jpeg','image/png'],
};

export async function ownerProofFilesMatch(db, villa, files) {
  const face = files?.face?.id, house = files?.house?.id;
  if (!face || !house || face === house) return false;
  const rows = await db.prepare('SELECT id,owner_id,mime FROM documents WHERE id IN (?,?)').all(face, house);
  return ['face','house'].every(slot => {
    const row = rows.find(file => file.id === files[slot].id);
    return Boolean(row && row.owner_id === villa.owner_id && ownerProofFileTypes[slot].includes(row.mime));
  });
}
