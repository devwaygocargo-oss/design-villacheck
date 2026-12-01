ALTER TABLE leads
  ADD COLUMN IF NOT EXISTS subject TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS message TEXT NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS contact_inquiry_attachments (
  lead_id TEXT PRIMARY KEY REFERENCES leads(id) ON DELETE CASCADE,
  mime TEXT NOT NULL CHECK (mime IN ('application/pdf','image/jpeg','image/png')),
  bytes BYTEA NOT NULL CHECK (length(bytes) BETWEEN 1 AND 1048576)
);
