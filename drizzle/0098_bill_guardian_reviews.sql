-- Additive migration 0098: Bill Guardian monthly billing review decisions & manual issues
-- Preserves drizzle/schema.ts SHA-256 lock while persisting brass ledger stamp reviews,
-- follow-up states, undo history, and user-reported billing issues across refreshes.

CREATE TABLE IF NOT EXISTS bill_guardian_review_decisions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id INTEGER NOT NULL,
  month_key TEXT NOT NULL,
  issue_key TEXT NOT NULL,
  bill_id INTEGER DEFAULT NULL,
  transaction_id INTEGER DEFAULT NULL,
  issue_type TEXT NOT NULL DEFAULT 'price_increase',
  status TEXT NOT NULL DEFAULT 'open',
  resolution_code TEXT DEFAULT NULL,
  resolution_summary TEXT DEFAULT NULL,
  notes TEXT DEFAULT NULL,
  expected_amount TEXT DEFAULT NULL,
  charged_amount TEXT DEFAULT NULL,
  price_updated_flag INTEGER NOT NULL DEFAULT 0,
  reviewed_by INTEGER DEFAULT NULL,
  reviewed_at TEXT DEFAULT NULL,
  undone_at TEXT DEFAULT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_bg_reviews_owner_month_issue
  ON bill_guardian_review_decisions(owner_id, month_key, issue_key);

CREATE INDEX IF NOT EXISTS idx_bg_reviews_owner_month
  ON bill_guardian_review_decisions(owner_id, month_key);

CREATE TABLE IF NOT EXISTS bill_guardian_manual_issues (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id INTEGER NOT NULL,
  month_key TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT DEFAULT NULL,
  bill_id INTEGER DEFAULT NULL,
  transaction_id INTEGER DEFAULT NULL,
  expected_amount TEXT DEFAULT NULL,
  charged_amount TEXT DEFAULT NULL,
  created_by INTEGER DEFAULT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_bg_manual_issues_owner_month
  ON bill_guardian_manual_issues(owner_id, month_key);
