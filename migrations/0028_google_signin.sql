-- 1.9.15: Sign in with Google (founders and team). Google proves the email; the Google id is pinned to the user on first use.
ALTER TABLE users ADD COLUMN google_sub TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS users_google_sub ON users(google_sub) WHERE google_sub IS NOT NULL;

-- One row per sign-in attempt: works once, for 10 minutes, in the browser that started it. Only hashes are kept (the nonce is a one-time value).
CREATE TABLE IF NOT EXISTS google_states (
  state_hash TEXT PRIMARY KEY,
  browser_hash TEXT NOT NULL,
  nonce TEXT NOT NULL,
  ip_hash TEXT,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at TEXT
);
CREATE INDEX IF NOT EXISTS google_states_exp ON google_states(expires_at);
CREATE INDEX IF NOT EXISTS google_states_ip ON google_states(ip_hash, created_at);
