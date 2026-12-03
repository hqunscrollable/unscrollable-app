-- Migration 0032 (1.9.24): UNS Sign. Only adds tables.
-- An agreement PDF lives in the private R2 bucket (uns-files, under sign/). Its SHA-256 is kept so every signer can prove which file they signed.
CREATE TABLE IF NOT EXISTS sign_docs (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  file_name TEXT NOT NULL,
  r2_key TEXT NOT NULL,                 -- the original PDF, never changed
  size INTEGER NOT NULL,
  sha256 TEXT NOT NULL,                 -- of the original PDF bytes
  pages INTEGER NOT NULL,
  email_code INTEGER NOT NULL DEFAULT 0, -- 1: each signer types a code sent to their email before signing
  status TEXT NOT NULL DEFAULT 'out',   -- out, completed, void
  created_by TEXT,
  created_at TEXT NOT NULL,
  completed_at TEXT,
  final_key TEXT,                       -- the signed PDF (original plus certificate page)
  final_sha256 TEXT,
  final_size INTEGER,
  voided_at TEXT,
  voided_by TEXT
);

-- One row per signer. Only a hash of the link token is stored, so the link cannot be read back.
CREATE TABLE IF NOT EXISTS sign_signers (
  id TEXT PRIMARY KEY,
  doc_id TEXT NOT NULL,
  n INTEGER NOT NULL,                   -- order on the certificate
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  token_hash TEXT UNIQUE,               -- null until a link is made
  link_at TEXT,
  expires_at TEXT,
  revoked INTEGER NOT NULL DEFAULT 0,
  opened INTEGER NOT NULL DEFAULT 0,
  first_opened_at TEXT,
  last_opened_at TEXT,
  otp_hash TEXT,                        -- the email code, hashed
  otp_expires_at TEXT,
  otp_tries INTEGER NOT NULL DEFAULT 0,
  otp_sends INTEGER NOT NULL DEFAULT 0,
  otp_window TEXT,
  otp_ok_at TEXT,                       -- when the email code was checked
  -- evidence, set once when this person signs
  signed_at TEXT,
  signed_name TEXT,                     -- the full name they typed
  consent_at TEXT,                      -- when they ticked "I agree to sign this electronically"
  doc_sha256 TEXT,                      -- the hash of the PDF their page showed
  ip TEXT,
  user_agent TEXT,
  sig_key TEXT,                         -- the drawn signature (JPEG) in R2
  sig_sha256 TEXT
);
CREATE INDEX IF NOT EXISTS sign_signers_doc ON sign_signers(doc_id);

-- Links that were replaced by a newer one, so an old link says "switched off" instead of "not valid". Hash only.
CREATE TABLE IF NOT EXISTS sign_old_links (
  token_hash TEXT PRIMARY KEY,
  signer_id TEXT NOT NULL,
  at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS sign_old_links_signer ON sign_old_links(signer_id);
