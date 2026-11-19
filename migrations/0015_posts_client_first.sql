-- Migration 0015 (1.8.3): client-first posts. Only adds columns and an index.
-- A post belongs to a client (client_id) or to one founder (for_founder), never both. ref_no gives the number shown as PO-0042.
-- approved_version is the draft the client approved. An approval counts only while it equals the current version.
ALTER TABLE posts ADD COLUMN ref_no INTEGER;
ALTER TABLE posts ADD COLUMN for_founder TEXT;
ALTER TABLE posts ADD COLUMN post_time TEXT;           -- HH:MM
ALTER TABLE posts ADD COLUMN tz TEXT;                  -- time zone the time is in. Empty means the app time zone
ALTER TABLE posts ADD COLUMN first_comment TEXT;
ALTER TABLE posts ADD COLUMN post_type TEXT NOT NULL DEFAULT 'text';   -- text, image, pdf, carousel, link
ALTER TABLE posts ADD COLUMN approved_version INTEGER;
ALTER TABLE posts ADD COLUMN approved_by TEXT;
ALTER TABLE posts ADD COLUMN approved_at TEXT;
ALTER TABLE posts ADD COLUMN approved_note TEXT;
ALTER TABLE posts ADD COLUMN sent_version INTEGER;     -- the draft that was sent for approval
ALTER TABLE posts ADD COLUMN sent_at TEXT;
UPDATE posts SET ref_no = rowid WHERE ref_no IS NULL;
UPDATE posts SET for_founder = owner WHERE client_id IS NULL;
UPDATE posts SET approved_version = version WHERE status IN ('approved', 'scheduled', 'published');
CREATE UNIQUE INDEX IF NOT EXISTS posts_ref ON posts(ref_no);
ALTER TABLE post_versions ADD COLUMN source TEXT NOT NULL DEFAULT 'us';   -- client (their own words) or us (our edit)
