-- Additive migration 0100: PG-020 State Complaint Forms Reference Desk
-- Stores 50-state official source records, multi-form definitions, immutable
-- version history with staged replacements, real team usage ranking, and
-- immutable complaint-case-to-form-version attachments.
-- Preserves drizzle/schema.ts SHA-256 lock.

CREATE TABLE IF NOT EXISTS state_complaint_state_sources (
  state_code TEXT PRIMARY KEY,
  issuing_agency TEXT NOT NULL,
  official_webpage_url TEXT DEFAULT NULL,
  direct_download_url TEXT DEFAULT NULL,
  webpage_link_status TEXT NOT NULL DEFAULT 'unchecked',
  webpage_link_checked_at TEXT DEFAULT NULL,
  webpage_link_http_status INTEGER DEFAULT NULL,
  download_link_status TEXT NOT NULL DEFAULT 'unchecked',
  download_link_checked_at TEXT DEFAULT NULL,
  download_link_http_status INTEGER DEFAULT NULL,
  updated_by_user_id INTEGER DEFAULT NULL,
  updated_by_name TEXT DEFAULT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS state_complaint_forms (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  state_code TEXT NOT NULL,
  title TEXT NOT NULL,
  issuing_agency TEXT NOT NULL,
  official_webpage_url TEXT DEFAULT NULL,
  direct_download_url TEXT DEFAULT NULL,
  webpage_link_status TEXT NOT NULL DEFAULT 'unchecked',
  webpage_link_checked_at TEXT DEFAULT NULL,
  webpage_link_http_status INTEGER DEFAULT NULL,
  download_link_status TEXT NOT NULL DEFAULT 'unchecked',
  download_link_checked_at TEXT DEFAULT NULL,
  download_link_http_status INTEGER DEFAULT NULL,
  current_version_id INTEGER DEFAULT NULL,
  staged_version_id INTEGER DEFAULT NULL,
  review_interval_days INTEGER NOT NULL DEFAULT 180,
  review_due_at TEXT DEFAULT NULL,
  created_by_user_id INTEGER DEFAULT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_scf_forms_state_code
  ON state_complaint_forms(state_code);

CREATE TABLE IF NOT EXISTS state_complaint_form_versions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  public_id TEXT NOT NULL UNIQUE,
  form_id INTEGER NOT NULL,
  state_code TEXT NOT NULL,
  version_number INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'active',
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL DEFAULT 'application/pdf',
  file_size INTEGER NOT NULL DEFAULT 0,
  storage_key TEXT NOT NULL,
  official_webpage_url_snapshot TEXT DEFAULT NULL,
  direct_download_url_snapshot TEXT DEFAULT NULL,
  issuing_agency_snapshot TEXT DEFAULT NULL,
  uploaded_by_user_id INTEGER DEFAULT NULL,
  uploaded_by_name TEXT DEFAULT NULL,
  uploaded_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  verified_by_user_id INTEGER DEFAULT NULL,
  verified_by_name TEXT DEFAULT NULL,
  verified_at TEXT DEFAULT NULL,
  published_at TEXT DEFAULT NULL,
  replaced_at TEXT DEFAULT NULL,
  notes TEXT DEFAULT NULL
);

CREATE INDEX IF NOT EXISTS idx_scf_versions_form_id
  ON state_complaint_form_versions(form_id, version_number);

CREATE INDEX IF NOT EXISTS idx_scf_versions_public_id
  ON state_complaint_form_versions(public_id);

CREATE TABLE IF NOT EXISTS state_complaint_form_usage (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  state_code TEXT NOT NULL,
  form_id INTEGER DEFAULT NULL,
  action TEXT NOT NULL DEFAULT 'view_state',
  user_id INTEGER DEFAULT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_scf_usage_state_created
  ON state_complaint_form_usage(state_code, created_at);

CREATE TABLE IF NOT EXISTS state_complaint_case_form_links (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  draft_key TEXT NOT NULL UNIQUE,
  student_id INTEGER DEFAULT NULL,
  state_code TEXT NOT NULL,
  form_id INTEGER NOT NULL,
  version_id INTEGER NOT NULL,
  version_public_id TEXT NOT NULL,
  attached_by_user_id INTEGER DEFAULT NULL,
  attached_by_name TEXT DEFAULT NULL,
  attached_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_scf_case_links_student
  ON state_complaint_case_form_links(student_id);
