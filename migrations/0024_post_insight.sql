-- Migration 0024 (1.9.8): the seven post types, posts logged after the fact, and the takeaway after the numbers.
ALTER TABLE posts ADD COLUMN logged INTEGER NOT NULL DEFAULT 0;   -- 1 = added after it went live (Log a past post), so no comment plan
UPDATE posts SET logged = 1 WHERE numbers_nudged_at = 'logged';
ALTER TABLE posts ADD COLUMN verdict TEXT;        -- hit, ok or miss, from the person who posted
ALTER TABLE posts ADD COLUMN takeaway TEXT;       -- what to do next, up to 500 characters. Ours only, never on the client door
ALTER TABLE posts ADD COLUMN takeaway_by TEXT;
ALTER TABLE posts ADD COLUMN takeaway_at TEXT;
-- Old type names move to the closest new one: image is a static visual, a PDF is a carousel.
UPDATE posts SET post_type = 'static' WHERE post_type = 'image';
UPDATE posts SET post_type = 'carousel' WHERE post_type = 'pdf';
