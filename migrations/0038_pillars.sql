-- 1.9.30 Content pillars: 3 to 5 per person or client, one per post. Founders only, the client never sees them.
-- owner_key is 'f:<first name>' for one of us, or 'c:<client id>'.
CREATE TABLE IF NOT EXISTS content_pillars (
  id TEXT PRIMARY KEY,
  owner_key TEXT NOT NULL,
  name TEXT NOT NULL,
  covers TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL,
  created_by TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS content_pillars_owner ON content_pillars(owner_key);
CREATE UNIQUE INDEX IF NOT EXISTS content_pillars_name ON content_pillars(owner_key, lower(name));
-- NULL means no pillar. Old posts stay NULL until someone tags them.
ALTER TABLE posts ADD COLUMN pillar_id TEXT;
