-- Migration 0022 (1.9.5): Comments with set times. Adds one table and copies the old first comments into it.
-- One row per planned comment: its text, minutes after the post goes live, and whether to pin it.
-- reminded_at / nudged_at: the 5-minute run sent the reminder / the one nudge (each is claimed once, so two runs never send twice).
-- done_at / pinned_at: ticked by a founder or by the client on her door.
CREATE TABLE IF NOT EXISTS post_comment_plan (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL,
  n INTEGER NOT NULL,
  text TEXT NOT NULL,
  after_min INTEGER NOT NULL DEFAULT 2,
  pin INTEGER NOT NULL DEFAULT 0,
  reminded_at TEXT,
  nudged_at TEXT,
  done_at TEXT,
  done_by TEXT,
  pinned_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS post_comment_plan_n ON post_comment_plan(post_id, n);
CREATE INDEX IF NOT EXISTS post_comment_plan_open ON post_comment_plan(done_at, reminded_at);

-- Old first comments become comment 1, 2 minutes after live. Posts already live are marked done, so nobody gets reminders for old posts.
INSERT INTO post_comment_plan(id, post_id, n, text, after_min, pin, reminded_at, nudged_at, done_at, done_by, created_at, updated_at)
SELECT 'cp_' || lower(hex(randomblob(6))), id, 1, first_comment, 2, 0,
  CASE WHEN status = 'published' THEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now') END,
  CASE WHEN status = 'published' THEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now') END,
  CASE WHEN status = 'published' THEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now') END,
  CASE WHEN status = 'published' THEN 'before 1.9.5' END,
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
FROM posts WHERE first_comment IS NOT NULL AND trim(first_comment) <> '';
