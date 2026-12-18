-- Migration 0046 (1.9.47): who sees a client's content, from LinkedIn's big analytics export. Only adds a table.
-- One row for each client (the newest file replaces the last). The lists are for the whole account over the period, never for one post.
-- viewers and followers are JSON lists of { cat, value, pct, small }, checked and cut short by src/liaudience.js before they are stored.
CREATE TABLE IF NOT EXISTS client_audience (
  client_id TEXT PRIMARY KEY,
  from_day TEXT,
  to_day TEXT,
  viewers TEXT NOT NULL DEFAULT '[]',
  followers TEXT NOT NULL DEFAULT '[]',
  updated_at TEXT NOT NULL,
  updated_by TEXT NOT NULL
);
