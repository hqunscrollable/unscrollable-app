-- Migration 0019 (1.9.3): LinkedIn connections and Sign in with LinkedIn. Only adds tables.

-- One LinkedIn connection per person (owner_kind 'user') or per client (owner_kind 'client').
-- member_id is LinkedIn's member id (the sub from its OpenID answer). The access token is encrypted (AES-GCM, the TOTP_KEY secret).
-- signin: only ever 1 for a person; client connections are for posting only.
CREATE TABLE IF NOT EXISTS linkedin_connections (
  id TEXT PRIMARY KEY,
  owner_kind TEXT NOT NULL,
  owner_id TEXT NOT NULL,
  member_id TEXT NOT NULL,
  name TEXT,
  token_enc TEXT NOT NULL,
  scope TEXT,
  expires_at TEXT NOT NULL,
  signin INTEGER NOT NULL DEFAULT 0,
  connected_at TEXT NOT NULL,
  connected_by TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS linkedin_owner ON linkedin_connections(owner_kind, owner_id);
-- One LinkedIn links to one person here.
CREATE UNIQUE INDEX IF NOT EXISTS linkedin_person_member ON linkedin_connections(member_id) WHERE owner_kind = 'user';

-- The state value sent to LinkedIn. Only a hash is kept. One use, 10 minutes, tied to one browser (a cookie) and one purpose.
CREATE TABLE IF NOT EXISTS linkedin_states (
  state_hash TEXT PRIMARY KEY,
  purpose TEXT NOT NULL,
  browser_hash TEXT NOT NULL,
  user_id TEXT,
  owner_kind TEXT,
  owner_id TEXT,
  door_id TEXT,
  ip_hash TEXT,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at TEXT
);
CREATE INDEX IF NOT EXISTS linkedin_states_exp ON linkedin_states(expires_at);
CREATE INDEX IF NOT EXISTS linkedin_states_ip ON linkedin_states(ip_hash, created_at);

-- After a LinkedIn sign-in, a person with two-factor gets a one-use ticket for 5 minutes to type the code. Only a hash is kept.
CREATE TABLE IF NOT EXISTS linkedin_tickets (
  ticket_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at TEXT
);
