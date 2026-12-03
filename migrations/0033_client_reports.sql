-- Migration 0033 (1.9.25): Reports on the client door. Only adds a table.
-- A founder uploads a PDF report for one client. The client opens or downloads it on their door. The file lives in R2 (uns-files) under r2_key.
-- is_new: a founder marked it new; the door shows a badge until the client opens it. opened / last_opened_at count opens from the door only.
-- file_at: when the current file was uploaded (a replace moves it; a rename does not).
CREATE TABLE IF NOT EXISTS client_reports (
  id TEXT PRIMARY KEY,
  client_id TEXT NOT NULL,
  title TEXT NOT NULL,
  period TEXT,
  name TEXT NOT NULL,
  size INTEGER NOT NULL,
  r2_key TEXT NOT NULL,
  is_new INTEGER NOT NULL DEFAULT 0,
  opened INTEGER NOT NULL DEFAULT 0,
  last_opened_at TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL,
  file_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS client_reports_client ON client_reports(client_id, file_at);
