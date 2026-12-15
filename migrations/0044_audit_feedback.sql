-- 1.9.39: feedback after an audit. A founder makes a private link; the person answers once; the founders approve a quote and track the LinkedIn recommendation ask.
CREATE TABLE IF NOT EXISTS audit_feedback (
  id TEXT PRIMARY KEY,
  token TEXT NOT NULL UNIQUE,
  lead_id TEXT,
  doc_id TEXT,
  name TEXT NOT NULL,
  answers TEXT,
  score INTEGER,
  permission TEXT,
  quote TEXT,
  quote_final TEXT,
  use_state TEXT NOT NULL DEFAULT 'new',
  rec_state TEXT NOT NULL DEFAULT 'none',
  rec_text TEXT,
  rec_at TEXT,
  opens INTEGER NOT NULL DEFAULT 0,
  created_by TEXT,
  created_at TEXT NOT NULL,
  submitted_at TEXT
);
CREATE INDEX IF NOT EXISTS audit_feedback_created ON audit_feedback(created_at);
CREATE INDEX IF NOT EXISTS audit_feedback_lead ON audit_feedback(lead_id);
