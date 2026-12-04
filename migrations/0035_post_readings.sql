-- 1.9.27: the button upgrade.
-- linkedin_slug: the short name in a client's LinkedIn profile link (linkedin.com/in/<slug>/), so the Save to UNS button
-- knows their posts even when their name on LinkedIn differs from the app. One client per profile.
ALTER TABLE clients ADD COLUMN linkedin_slug TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS clients_li_slug ON clients(linkedin_slug) WHERE linkedin_slug IS NOT NULL;
-- post_stat_readings: every time numbers are saved on a live post (typed, from the export file, or from the analytics
-- page), so the post's growth can be seen. post_stats keeps only the latest.
CREATE TABLE IF NOT EXISTS post_stat_readings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id TEXT NOT NULL,
  at TEXT NOT NULL,
  by TEXT,
  source TEXT NOT NULL,                  -- typed, file or page
  numbers TEXT NOT NULL                  -- JSON: the numbers as saved
);
CREATE INDEX IF NOT EXISTS post_stat_readings_post ON post_stat_readings(post_id, id);
