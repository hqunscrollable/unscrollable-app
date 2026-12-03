-- 1.9.23 Trap layer: one row per hit on a fake scanner target (/.env, /wp-login.php ...).
-- The IP address is kept 14 days at most (the daily cron deletes older rows) and is never shown to clients or sent anywhere but the HQ alert.
-- alerted: 0 no email for this hit, 1 email sent, 2 email tried and failed (still counts toward the one-per-hour limit).
CREATE TABLE IF NOT EXISTS trap_hits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts TEXT NOT NULL,
  path TEXT NOT NULL,
  ip TEXT NOT NULL,
  user_agent TEXT NOT NULL DEFAULT '',
  country TEXT,
  alerted INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS trap_hits_ip_ts ON trap_hits(ip, ts);
CREATE INDEX IF NOT EXISTS trap_hits_ts ON trap_hits(ts);
