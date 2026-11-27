-- Migration 0018 (1.9.0): the client door and post numbers. Only adds tables.
-- One private door link per client. Only a hash of the token is stored. A new link switches the old one off.
CREATE TABLE IF NOT EXISTS client_doors (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  client_id TEXT NOT NULL,
  created_by TEXT,
  created_at TEXT NOT NULL,
  revoked INTEGER NOT NULL DEFAULT 0,
  opened INTEGER NOT NULL DEFAULT 0,
  last_opened_at TEXT
);
CREATE INDEX IF NOT EXISTS client_doors_client ON client_doors(client_id);

-- Numbers for a live post, typed in from LinkedIn. One row per post, the latest numbers win.
CREATE TABLE IF NOT EXISTS post_stats (
  post_id TEXT PRIMARY KEY,
  impressions INTEGER,
  reactions INTEGER,
  comments INTEGER,
  reposts INTEGER,
  profile_views INTEGER,
  dms INTEGER,
  updated_by TEXT,
  updated_at TEXT NOT NULL
);
