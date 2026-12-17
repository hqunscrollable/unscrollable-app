-- Migration 0045 (1.9.43): a link for one approval item. Only adds columns to client_doors.
-- A door row with an item_id opens that one item and nothing else, until expires_at. Rows from before keep item_id empty (the whole space).
ALTER TABLE client_doors ADD COLUMN item_id TEXT;
ALTER TABLE client_doors ADD COLUMN expires_at TEXT;
-- the link code sealed with the server key (like the LinkedIn tokens), so asking for the message again shows the same link. token_hash stays the only way to check a link.
ALTER TABLE client_doors ADD COLUMN token_enc TEXT;
CREATE INDEX IF NOT EXISTS client_doors_item ON client_doors(item_id);
