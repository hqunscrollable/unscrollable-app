-- 1.9.28 Approval items on the client door: things that are not posts (an About text, an email signature, an email sequence).
-- status: draft (team only), pending (waiting on the client), changes (client asked for changes), approved (locked; a change is a new version).
CREATE TABLE IF NOT EXISTS client_items (
  id TEXT PRIMARY KEY,
  client_id TEXT NOT NULL,
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft',
  version INTEGER NOT NULL DEFAULT 1,
  parts TEXT NOT NULL DEFAULT '[]',
  created_by TEXT,
  created_by_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  sent_at TEXT,
  answered_at TEXT,
  change_note TEXT,
  approved_at TEXT,
  approved_version INTEGER
);
CREATE INDEX IF NOT EXISTS client_items_client ON client_items(client_id, updated_at);
-- every version the client was shown, so the team can see what was approved
CREATE TABLE IF NOT EXISTS client_item_versions (
  item_id TEXT NOT NULL,
  version INTEGER NOT NULL,
  title TEXT NOT NULL,
  parts TEXT NOT NULL,
  by_name TEXT,
  at TEXT NOT NULL,
  PRIMARY KEY (item_id, version)
);
CREATE TABLE IF NOT EXISTS client_item_files (
  id TEXT PRIMARY KEY,
  item_id TEXT NOT NULL,
  client_id TEXT NOT NULL,
  r2_key TEXT NOT NULL,
  mime TEXT NOT NULL,
  name TEXT,
  size INTEGER NOT NULL,
  created_by TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS client_item_files_item ON client_item_files(item_id);
-- part: the part number the comment is about, or NULL for the whole item. side: client or us.
CREATE TABLE IF NOT EXISTS client_item_comments (
  id TEXT PRIMARY KEY,
  item_id TEXT NOT NULL,
  version INTEGER NOT NULL,
  part INTEGER,
  text TEXT NOT NULL,
  by_name TEXT,
  side TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS client_item_comments_item ON client_item_comments(item_id, created_at);
