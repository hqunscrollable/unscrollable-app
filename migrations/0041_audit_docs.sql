-- 1.9.35: the standard profile audit as a UNS PDF with a link (Delivery, Audits).
-- doc is the audit text as JSON (checked by cleanAuditDoc). token is the unlisted link, ad_ then 48 hex characters. Deleting a row ends the link.
CREATE TABLE IF NOT EXISTS audit_docs (
  id TEXT PRIMARY KEY,
  token TEXT NOT NULL UNIQUE,
  lead_id TEXT,
  name TEXT NOT NULL,
  doc TEXT NOT NULL,
  opens INTEGER NOT NULL DEFAULT 0,
  last_opened_at TEXT,
  logged INTEGER NOT NULL DEFAULT 0,
  created_by TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS audit_docs_created ON audit_docs(created_at);
