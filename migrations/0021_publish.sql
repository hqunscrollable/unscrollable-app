-- Migration 0021 (1.9.4): Publish now. Only adds columns to posts.
-- li_started_at: a press is sending this post right now (frees itself after 10 minutes). Stops a double press sending it twice.
-- li_unsure: the line dropped after we sent it, so we cannot tell if it went out. Blocks another press until a founder checks LinkedIn.
-- li_urn: LinkedIn's id for the live post. li_error: the last reason LinkedIn gave, never a token.
ALTER TABLE posts ADD COLUMN li_started_at TEXT;
ALTER TABLE posts ADD COLUMN li_unsure INTEGER NOT NULL DEFAULT 0;
ALTER TABLE posts ADD COLUMN li_urn TEXT;
ALTER TABLE posts ADD COLUMN li_error TEXT;
