-- Migration 0023 (1.9.7): more post numbers (typed or read from LinkedIn's export file) and the 24 hour reminder.
ALTER TABLE post_stats ADD COLUMN members_reached INTEGER;
ALTER TABLE post_stats ADD COLUMN saves INTEGER;
ALTER TABLE post_stats ADD COLUMN sends INTEGER;
ALTER TABLE post_stats ADD COLUMN video_views INTEGER;
ALTER TABLE post_stats ADD COLUMN watch_seconds INTEGER;
ALTER TABLE post_stats ADD COLUMN followers_gained INTEGER;
ALTER TABLE post_stats ADD COLUMN link_clicks INTEGER;
ALTER TABLE post_stats ADD COLUMN viewers TEXT;        -- who saw it, from the export: JSON list of {cat, value, pct}
ALTER TABLE post_stats ADD COLUMN source TEXT;         -- 'typed' or 'file'
ALTER TABLE post_stats ADD COLUMN file_url TEXT;       -- the post link the export file named
-- When the "add the numbers" reminder went out. Posts already live are marked, so nobody gets reminders for old posts.
ALTER TABLE posts ADD COLUMN numbers_nudged_at TEXT;
UPDATE posts SET numbers_nudged_at = 'before 1.9.7' WHERE status = 'published';
