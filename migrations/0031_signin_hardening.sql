-- 1.9.23 Sign-in hardening.
-- totp_pending_enc: a new authenticator waiting for its first code. The one in use keeps working until then.
-- totp_last_step: the 30 second step of the last code used, so the same code cannot sign in twice.
ALTER TABLE credentials ADD COLUMN totp_pending_enc TEXT;
ALTER TABLE credentials ADD COLUMN totp_last_step INTEGER;

-- Tries per address (hashed, never the address itself): sign-in per address and ID, forgot password, wrong reset links.
CREATE TABLE auth_tries (
  k TEXT NOT NULL,
  kind TEXT NOT NULL,
  at TEXT NOT NULL
);
CREATE INDEX auth_tries_k ON auth_tries(kind, k, at);
CREATE INDEX auth_tries_at ON auth_tries(at);
