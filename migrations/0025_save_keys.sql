-- Migration 0025 (1.9.10): keys for the Save to UNS Chrome button. Only a hash is kept; the key is shown once.
CREATE TABLE IF NOT EXISTS save_keys (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  key_hash TEXT NOT NULL UNIQUE,
  label TEXT,
  created_at TEXT NOT NULL,
  last_used_at TEXT,
  revoked INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS save_keys_user ON save_keys(user_id);
