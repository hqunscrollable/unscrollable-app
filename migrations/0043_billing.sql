-- 1.9.36: Billing. Client plans, invoices (with a private PDF link), payments and expenses. Money is whole cents.
-- A plan is what a client pays each month. One row per client.
CREATE TABLE IF NOT EXISTS client_plans (
  client_id TEXT PRIMARY KEY,
  amount_cents INTEGER NOT NULL,
  currency TEXT NOT NULL,
  day INTEGER NOT NULL,
  start_date TEXT,
  note TEXT NOT NULL DEFAULT '',
  updated_by TEXT,
  updated_at TEXT NOT NULL
);
-- An invoice. seq is the running number (UNS-0001 is seq 1), never reused, so a void invoice keeps its number.
-- status here is draft, sent or void. Paid, part paid and overdue are worked out from paid_cents and the due date.
-- token is the unlisted link, iv_ then 48 hex characters. Voiding or deleting ends the link.
CREATE TABLE IF NOT EXISTS invoices (
  id TEXT PRIMARY KEY,
  seq INTEGER NOT NULL UNIQUE,
  number TEXT NOT NULL UNIQUE,
  token TEXT NOT NULL UNIQUE,
  client_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft',
  issued TEXT NOT NULL,
  due TEXT NOT NULL,
  currency TEXT NOT NULL,
  items TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  total_cents INTEGER NOT NULL,
  paid_cents INTEGER NOT NULL DEFAULT 0,
  sent_at TEXT,
  opens INTEGER NOT NULL DEFAULT 0,
  last_opened_at TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS invoices_client ON invoices(client_id, issued);
CREATE INDEX IF NOT EXISTS invoices_status ON invoices(status, due);
CREATE TABLE IF NOT EXISTS invoice_payments (
  id TEXT PRIMARY KEY,
  invoice_id TEXT NOT NULL,
  date TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  currency TEXT NOT NULL,
  method TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_by TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS invoice_payments_inv ON invoice_payments(invoice_id, date);
CREATE INDEX IF NOT EXISTS invoice_payments_date ON invoice_payments(date);
-- Money we spent: a tool, a contractor, a bank fee.
CREATE TABLE IF NOT EXISTS expenses (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  currency TEXT NOT NULL,
  category TEXT NOT NULL,
  vendor TEXT NOT NULL,
  paid_by TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_by TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS expenses_date ON expenses(date);
