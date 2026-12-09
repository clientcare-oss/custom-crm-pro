-- Migration 0095: Waypoint End-to-End Parent Concern Tracking Workflow & Package Deliverables
-- Additive sidecar tables preserving drizzle/schema.ts SHA-256 lock and backward compatibility.

CREATE TABLE IF NOT EXISTS rre_concern_threads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  concern_id INTEGER NOT NULL UNIQUE,
  concern_code TEXT NOT NULL,
  student_contact_id INTEGER NOT NULL,
  case_id TEXT,
  original_words TEXT NOT NULL,
  original_speaker TEXT NOT NULL DEFAULT 'Parent',
  original_attribution_kind TEXT NOT NULL DEFAULT 'direct_quote',
  original_source_kind TEXT NOT NULL DEFAULT 'discovery_call',
  original_source_ref_id TEXT NOT NULL DEFAULT '',
  original_source_label TEXT NOT NULL DEFAULT 'Discovery Call',
  original_source_date TEXT NOT NULL,
  original_timestamp_ref TEXT,
  crofty_proposed_interpretation TEXT NOT NULL DEFAULT '',
  crofty_alternate_readings_json TEXT NOT NULL DEFAULT '[]',
  question_bank_matches_json TEXT NOT NULL DEFAULT '[]',
  advocate_interpretation TEXT NOT NULL DEFAULT '',
  advocacy_questions_json TEXT NOT NULL DEFAULT '[]',
  what_evidence_would_answer_it TEXT NOT NULL DEFAULT '',
  where_to_look_json TEXT NOT NULL DEFAULT '[]',
  ambiguity_flag INTEGER NOT NULL DEFAULT 0,
  ambiguity_question TEXT NOT NULL DEFAULT '',
  student_context_json TEXT NOT NULL DEFAULT '{}',
  evidence_status TEXT NOT NULL DEFAULT 'unanswered',
  what_we_checked TEXT NOT NULL DEFAULT '',
  what_records_show TEXT NOT NULL DEFAULT '',
  what_remains_unknown TEXT NOT NULL DEFAULT '',
  planned_vs_delivered_json TEXT NOT NULL DEFAULT '{}',
  conflicting_accounts_json TEXT NOT NULL DEFAULT '[]',
  smallest_useful_request TEXT NOT NULL DEFAULT '',
  proposed_blueprint_question TEXT NOT NULL DEFAULT '',
  proposed_written_request TEXT NOT NULL DEFAULT '',
  linked_finding_codes_json TEXT NOT NULL DEFAULT '[]',
  analyzed_doc_ids_json TEXT NOT NULL DEFAULT '[]',
  last_analyzed_snapshot_hash TEXT,
  reopened_for_review INTEGER NOT NULL DEFAULT 0,
  reopened_reason TEXT NOT NULL DEFAULT '',
  reopened_at TEXT,
  advocate_verification_status TEXT NOT NULL DEFAULT 'unverified',
  advocate_verified_by_user_id INTEGER,
  advocate_verified_by_name TEXT,
  advocate_verified_at TEXT,
  parent_decision_status TEXT NOT NULL DEFAULT 'pending_discussion',
  parent_priority_rank INTEGER,
  parent_correction_text TEXT NOT NULL DEFAULT '',
  parent_confirmed_question TEXT NOT NULL DEFAULT '',
  parent_confirmed_written_request TEXT NOT NULL DEFAULT '',
  parent_decision_note TEXT NOT NULL DEFAULT '',
  parent_decided_at TEXT,
  parent_decision_recorded_by_user_id INTEGER,
  parent_decision_recorded_by_name TEXT,
  published_snapshot_version INTEGER NOT NULL DEFAULT 0,
  published_wording_history_json TEXT NOT NULL DEFAULT '[]',
  resolution_status TEXT NOT NULL DEFAULT 'open',
  school_response_summary TEXT NOT NULL DEFAULT '',
  implementation_evidence_summary TEXT NOT NULL DEFAULT '',
  proposed_transcript_match_json TEXT,
  linked_meeting_target_id TEXT,
  resolved_by_user_id INTEGER,
  resolved_by_name TEXT,
  resolved_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_rre_concern_threads_student_code
  ON rre_concern_threads (student_contact_id, concern_code);

CREATE INDEX IF NOT EXISTS idx_rre_concern_threads_student
  ON rre_concern_threads (student_contact_id, evidence_status);

CREATE TABLE IF NOT EXISTS rre_concern_revisions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  concern_id INTEGER NOT NULL,
  student_contact_id INTEGER NOT NULL,
  revision_number INTEGER NOT NULL,
  event_type TEXT NOT NULL,
  actor_type TEXT NOT NULL,
  actor_user_id INTEGER,
  actor_name TEXT NOT NULL,
  summary TEXT NOT NULL,
  previous_value_json TEXT,
  new_value_json TEXT,
  source_locator TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_rre_concern_revisions_concern
  ON rre_concern_revisions (concern_id, revision_number);

CREATE INDEX IF NOT EXISTS idx_rre_concern_revisions_student
  ON rre_concern_revisions (student_contact_id);

CREATE TABLE IF NOT EXISTS rre_concern_evidence_links (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  concern_id INTEGER NOT NULL,
  student_contact_id INTEGER NOT NULL,
  file_id INTEGER,
  file_name TEXT NOT NULL,
  document_version TEXT NOT NULL DEFAULT '',
  page_number INTEGER,
  section_label TEXT NOT NULL DEFAULT '',
  locator TEXT NOT NULL,
  record_group TEXT NOT NULL DEFAULT 'other',
  perspective TEXT NOT NULL DEFAULT 'student_record',
  excerpt TEXT NOT NULL DEFAULT '',
  review_id INTEGER,
  created_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_rre_concern_evidence_dedup
  ON rre_concern_evidence_links (concern_id, locator);

CREATE INDEX IF NOT EXISTS idx_rre_concern_evidence_student_file
  ON rre_concern_evidence_links (student_contact_id, file_id);

CREATE TABLE IF NOT EXISTS rre_package_deliverables (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  review_id INTEGER NOT NULL,
  student_contact_id INTEGER NOT NULL,
  deliverable_key TEXT NOT NULL,
  audience TEXT NOT NULL DEFAULT 'internal_advocate',
  approval_state TEXT NOT NULL DEFAULT 'internal_draft',
  title TEXT NOT NULL,
  content_json TEXT NOT NULL,
  file_key TEXT,
  file_url TEXT,
  created_by_actor TEXT NOT NULL,
  published_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_rre_package_deliverables_review_key
  ON rre_package_deliverables (review_id, deliverable_key);

CREATE INDEX IF NOT EXISTS idx_rre_package_deliverables_student_pub
  ON rre_package_deliverables (student_contact_id, audience, approval_state);
