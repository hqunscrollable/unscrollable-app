-- Migration 0017 (1.8.5): images and PDFs on posts. Only adds a table.
-- The bytes live in the R2 bucket uns-files under r2_key. Each draft (version) has its own rows, so an approved draft keeps exactly the files it was approved with.
-- When a new draft is made the rows are copied and point at the same stored file.
CREATE TABLE IF NOT EXISTS post_files (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL,
  version INTEGER NOT NULL,
  kind TEXT NOT NULL,                  -- image or pdf
  mime TEXT NOT NULL,                  -- read from the file's first bytes, never from its name
  size INTEGER NOT NULL,
  name TEXT NOT NULL,                  -- cleaned display name
  r2_key TEXT NOT NULL,                -- posts/<post id>/<file id>
  w INTEGER,                           -- size hint for the preview, from the browser
  h INTEGER,
  position INTEGER NOT NULL DEFAULT 0,
  created_by TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS post_files_post ON post_files(post_id, version, position);
