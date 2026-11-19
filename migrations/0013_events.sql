-- Migration 0013 (1.8.0): Calendar. Shared team events.
-- Dates that already exist elsewhere (lead next due, task due, client check-in, pilot end) are read from their own tables, not copied here.
-- visible_to_client is stored for the later client door (plan phase 5) and has no screen yet.
CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'event',   -- event, call, meeting, deadline, reminder
  date TEXT NOT NULL,                   -- YYYY-MM-DD, Copenhagen day
  start_time TEXT,                      -- HH:MM, optional
  end_time TEXT,                        -- HH:MM, optional
  owner TEXT,                           -- Tabish, Ali, Mehak, Everyone
  lead_id TEXT,
  client_id TEXT,
  location TEXT,
  notes TEXT,
  visible_to_client INTEGER NOT NULL DEFAULT 0,
  created_by TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS events_date ON events(date);
