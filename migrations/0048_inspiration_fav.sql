-- Migration 0048 (1.9.51): favourites in Inspiration. A star on a post, the author's profile link, and the people we like.
ALTER TABLE inspiration ADD COLUMN fav INTEGER NOT NULL DEFAULT 0;
ALTER TABLE inspiration ADD COLUMN author_url TEXT;
CREATE TABLE IF NOT EXISTS inspiration_people (
  name_key TEXT PRIMARY KEY,   -- the author's name, lower case, single spaces
  name TEXT NOT NULL,
  added_by TEXT,
  added_at TEXT NOT NULL
);
