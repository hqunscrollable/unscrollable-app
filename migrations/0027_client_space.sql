-- Migration 0027 (1.9.13): a client's own sign-in and space, posts she suggests, and posts that go out by themselves.
ALTER TABLE users ADD COLUMN client_id TEXT;                          -- a client account belongs to one client
CREATE INDEX IF NOT EXISTS users_client ON users(client_id);
ALTER TABLE posts ADD COLUMN suggested INTEGER NOT NULL DEFAULT 0;   -- 1 = she suggested it from her calendar (her Draft 1)
ALTER TABLE posts ADD COLUMN auto_tries INTEGER NOT NULL DEFAULT 0;  -- times the timer tried to post it by itself (stops at 3)
