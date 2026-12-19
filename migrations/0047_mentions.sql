-- Migration 0047 (1.9.48): the team's mention list for the post editor. Only adds a table.
-- A saved name with an urn becomes a real LinkedIn tag when "Publish now" sends a post that has @Name in it.
-- Without an urn the name stays plain text (the link, if any, is kept so a person can tag by hand).
CREATE TABLE IF NOT EXISTS mentions (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  kind TEXT NOT NULL,          -- 'person' or 'organization'
  urn TEXT,                    -- urn:li:person:... or urn:li:organization:..., empty when only a link is known
  url TEXT,                    -- the LinkedIn address, when that is all we have
  created_by TEXT,
  created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS mentions_name ON mentions(name COLLATE NOCASE);
