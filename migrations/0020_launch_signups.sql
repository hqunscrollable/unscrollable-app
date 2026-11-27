-- site 1.0.0: the launch list from the countdown page at unscrollable.studio.
-- One row per email. The visitor's address is kept only as a short hash, for flood limits.
CREATE TABLE IF NOT EXISTS launch_signups (
  email TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  ip_hash TEXT NOT NULL
);
-- Every signup try, kept one hour, so one address cannot flood the list.
CREATE TABLE IF NOT EXISTS launch_hits (
  ip_hash TEXT NOT NULL,
  at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS launch_hits_ip ON launch_hits(ip_hash, at);
CREATE INDEX IF NOT EXISTS launch_hits_at ON launch_hits(at);
