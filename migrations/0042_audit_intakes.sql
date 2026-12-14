-- 1.9.36: the audit intake form. A founder makes a private link for a lead; the lead answers once; the answers wait in Audits.
CREATE TABLE IF NOT EXISTS audit_intakes (
  id TEXT PRIMARY KEY,
  token TEXT NOT NULL UNIQUE,
  lead_id TEXT,
  name TEXT NOT NULL,
  answers TEXT,
  opens INTEGER NOT NULL DEFAULT 0,
  created_by TEXT,
  created_at TEXT NOT NULL,
  submitted_at TEXT
);
CREATE INDEX IF NOT EXISTS audit_intakes_created ON audit_intakes(created_at);
