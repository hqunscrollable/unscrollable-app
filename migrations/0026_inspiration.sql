-- Migration 0026 (1.9.12): Inspiration. Posts we like from anyone on LinkedIn, saved with the Save to UNS button.
-- Kept apart from our posts: never on a client door, never in our numbers.
CREATE TABLE IF NOT EXISTS inspiration (
  id TEXT PRIMARY KEY,
  url TEXT NOT NULL,
  author TEXT,
  text TEXT,
  posted_at TEXT,          -- from the LinkedIn post id
  tag TEXT,                -- hook, format, topic or visual
  note TEXT,               -- why we liked it, up to 500 characters
  saved_by TEXT,
  saved_at TEXT NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS inspiration_saved ON inspiration(deleted, saved_at);
CREATE TABLE IF NOT EXISTS inspiration_files (
  id TEXT PRIMARY KEY,
  insp_id TEXT NOT NULL,
  mime TEXT NOT NULL,
  size INTEGER NOT NULL,
  r2_key TEXT NOT NULL,
  w INTEGER,
  h INTEGER,
  position INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS inspiration_files_insp ON inspiration_files(insp_id);
-- A draft started from an idea remembers it.
ALTER TABLE posts ADD COLUMN inspiration_id TEXT;
