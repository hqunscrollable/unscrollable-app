-- Migration 0016 (1.8.4): approval links and post comments. Only adds tables.
-- A link is tied to one draft (version), lasts 24 hours and can be stopped. Only a hash of the token is stored, so the link itself cannot be read back.
CREATE TABLE IF NOT EXISTS post_links (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  post_id TEXT NOT NULL,
  version INTEGER NOT NULL,                -- the draft this link is about
  created_by TEXT,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,                -- created_at plus 24 hours
  revoked INTEGER NOT NULL DEFAULT 0,
  opened INTEGER NOT NULL DEFAULT 0,
  last_opened_at TEXT
);
CREATE INDEX IF NOT EXISTS post_links_post ON post_links(post_id);

CREATE TABLE IF NOT EXISTS post_comments (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL,
  version INTEGER NOT NULL,                -- the draft the comment was made on
  parent_id TEXT,                          -- set for a reply
  quote TEXT,                              -- the highlighted words, when the comment is about a line
  text TEXT NOT NULL,
  by_name TEXT NOT NULL,                   -- a name the client typed, or the founder's name
  side TEXT NOT NULL,                      -- client or us
  resolved INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS post_comments_post ON post_comments(post_id);

-- Wrong link guesses, so one address cannot try thousands of tokens. Only a hash of the address is kept, for an hour.
CREATE TABLE IF NOT EXISTS public_hits (
  ip_hash TEXT NOT NULL,
  at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS public_hits_ip ON public_hits(ip_hash, at);
