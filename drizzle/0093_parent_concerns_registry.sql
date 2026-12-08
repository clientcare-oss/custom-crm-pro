-- Migration 0093: Persistent Living Parent Concerns Registry
-- Idempotent DDL for Cloudflare D1 / SQLite

CREATE TABLE IF NOT EXISTS rre_parent_concerns (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  concern_code TEXT NOT NULL,
  student_contact_id INTEGER NOT NULL,
  parent_contact_id INTEGER,
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL DEFAULT '',
  normalized_key TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'general',
  priority TEXT NOT NULL DEFAULT 'Medium',
  status TEXT NOT NULL DEFAULT 'active',
  first_raised_at TEXT NOT NULL,
  last_discussed_at TEXT NOT NULL,
  advocate_notes TEXT NOT NULL DEFAULT '',
  highlight_keywords_json TEXT NOT NULL DEFAULT '[]',
  verified_by_user_id INTEGER,
  verified_at TEXT,
  resolved_by_user_id INTEGER,
  resolved_at TEXT,
  merged_into_concern_id INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_rre_parent_concerns_student_code
  ON rre_parent_concerns (student_contact_id, concern_code);

CREATE INDEX IF NOT EXISTS idx_rre_parent_concerns_student_status
  ON rre_parent_concerns (student_contact_id, status);

CREATE TABLE IF NOT EXISTS rre_parent_concern_sources (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  concern_id INTEGER NOT NULL,
  student_contact_id INTEGER NOT NULL,
  source_kind TEXT NOT NULL,
  source_ref_id TEXT NOT NULL,
  source_label TEXT NOT NULL,
  source_date TEXT NOT NULL,
  excerpt TEXT NOT NULL DEFAULT '',
  file_id INTEGER,
  page_number INTEGER,
  created_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_rre_parent_concern_sources_dedup
  ON rre_parent_concern_sources (concern_id, source_kind, source_ref_id);

CREATE INDEX IF NOT EXISTS idx_rre_parent_concern_sources_student
  ON rre_parent_concern_sources (student_contact_id, concern_id);
