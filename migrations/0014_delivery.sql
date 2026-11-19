-- Migration 0014 (1.8.2): Delivery group. Posts, templates, inbox, audits. Only adds tables, never changes existing ones.
-- Client review of posts waits for the client door (plan phase 5). Until then a founder logs the client's answer by hand.
CREATE TABLE IF NOT EXISTS posts (
  id TEXT PRIMARY KEY,
  client_id TEXT,                          -- optional: our own posts have no client
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft',    -- draft, review, feedback, approved, scheduled, published
  owner TEXT NOT NULL,                     -- Tabish, Ali, Mehak
  scheduled_date TEXT,                     -- YYYY-MM-DD, app day. Feeds the calendar until the post is published
  url TEXT,                                -- live LinkedIn link, set when published
  version INTEGER NOT NULL DEFAULT 1,
  published_at TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS posts_date ON posts(scheduled_date);
CREATE TABLE IF NOT EXISTS post_versions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id TEXT NOT NULL,
  n INTEGER NOT NULL,
  body TEXT NOT NULL,
  at TEXT NOT NULL,
  by TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS post_versions_n ON post_versions(post_id, n);

CREATE TABLE IF NOT EXISTS templates (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,                      -- First reply, Welcome, Follow-up, Audit, Other
  title TEXT NOT NULL,
  owner TEXT NOT NULL,                     -- Tabish, Ali, Mehak, Both
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft',    -- draft, approved (only Tabish approves)
  approved_by TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS inbox_items (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,                      -- reply, feedback, approved, note
  text TEXT NOT NULL,
  post_id TEXT,
  lead_id TEXT,
  client_id TEXT,
  read INTEGER NOT NULL DEFAULT 0,
  created_by TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS inbox_at ON inbox_items(created_at);

CREATE TABLE IF NOT EXISTS audits (
  id TEXT PRIMARY KEY,
  lead_id TEXT NOT NULL,
  fixes TEXT NOT NULL DEFAULT '[]',        -- JSON list of three short texts
  angle TEXT NOT NULL DEFAULT '',
  out TEXT NOT NULL,                       -- the one-pager text, built on the server
  logged INTEGER NOT NULL DEFAULT 0,       -- 1 once it was logged on the lead and the lead moved to Audit
  created_by TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS audits_lead ON audits(lead_id);
