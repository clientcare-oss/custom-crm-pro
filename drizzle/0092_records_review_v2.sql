-- Phase 01: Records Review Engine v2 Multi-Cycle Schema, Atomic Lease Queue & Immutable Audit Log
-- Preserves drizzle/schema.ts SHA-256 integrity safeguards.

CREATE TABLE IF NOT EXISTS rre_reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  review_code TEXT NOT NULL UNIQUE,
  student_contact_id INTEGER NOT NULL,
  parent_contact_id INTEGER,
  case_id TEXT,
  cycle_number INTEGER NOT NULL DEFAULT 1,
  parent_review_id INTEGER,
  review_kind TEXT NOT NULL DEFAULT 'comprehensive',
  linked_task_id INTEGER,
  linked_task_kind TEXT,
  operating_mode TEXT NOT NULL DEFAULT 'guided',
  trigger_source TEXT NOT NULL DEFAULT 'manual',
  current_step INTEGER NOT NULL DEFAULT 1,
  preparation_status TEXT NOT NULL DEFAULT 'not_started',
  human_verification_status TEXT NOT NULL DEFAULT 'unverified',
  approval_status TEXT NOT NULL DEFAULT 'unapproved',
  release_status TEXT NOT NULL DEFAULT 'unreleased',
  version INTEGER NOT NULL DEFAULT 1,
  source_snapshot_hash TEXT,
  started_by_user_id INTEGER,
  started_by_name TEXT,
  last_edited_by_user_id INTEGER,
  last_edited_by_name TEXT,
  last_edited_at TEXT,
  approved_by_user_id INTEGER,
  approved_by_employee_id TEXT,
  approved_by_name TEXT,
  approved_at TEXT,
  approval_snapshot_hash TEXT,
  finalized_by_user_id INTEGER,
  finalized_by_name TEXT,
  finalized_at TEXT,
  locked_at TEXT,
  handoff_notes TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_rre_reviews_student_cycle ON rre_reviews (student_contact_id, cycle_number);
CREATE INDEX IF NOT EXISTS idx_rre_reviews_student_release ON rre_reviews (student_contact_id, release_status);

CREATE TABLE IF NOT EXISTS rre_source_snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  review_id INTEGER NOT NULL,
  snapshot_version INTEGER NOT NULL DEFAULT 1,
  captured_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  vault_files_json TEXT NOT NULL DEFAULT '[]',
  comm_watermark_at TEXT,
  source_counts_json TEXT NOT NULL DEFAULT '{}',
  snapshot_hash TEXT NOT NULL,
  captured_by_user_id INTEGER
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_rre_source_snapshots_review_ver
  ON rre_source_snapshots (review_id, snapshot_version);

CREATE TABLE IF NOT EXISTS rre_stage_artifacts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  review_id INTEGER NOT NULL,
  stage_number INTEGER NOT NULL,
  stage_key TEXT NOT NULL,
  ai_prepared_json TEXT,
  working_json TEXT NOT NULL DEFAULT '{}',
  preparation_status TEXT NOT NULL DEFAULT 'not_started',
  ai_provider TEXT,
  ai_model TEXT,
  ai_prepared_at TEXT,
  human_verified_count INTEGER NOT NULL DEFAULT 0,
  total_items_count INTEGER NOT NULL DEFAULT 0,
  human_confirmed_by_user_id INTEGER,
  human_confirmed_at TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_rre_stage_artifacts_review_stage
  ON rre_stage_artifacts (review_id, stage_number);

CREATE TABLE IF NOT EXISTS rre_findings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  review_id INTEGER NOT NULL,
  student_contact_id INTEGER NOT NULL,
  finding_code TEXT NOT NULL,
  category TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'discussion',
  title TEXT NOT NULL,
  issue TEXT NOT NULL,
  impact TEXT NOT NULL DEFAULT '',
  evidence_text TEXT NOT NULL DEFAULT '',
  idea_rule TEXT NOT NULL DEFAULT '',
  recommendation TEXT NOT NULL DEFAULT '',
  related_concern_ids_json TEXT NOT NULL DEFAULT '[]',
  citations_json TEXT NOT NULL DEFAULT '[]',
  planned_routes_json TEXT NOT NULL DEFAULT '[]',
  origin TEXT NOT NULL DEFAULT 'ai_prepared',
  human_status TEXT NOT NULL DEFAULT 'pending',
  verified_by_user_id INTEGER,
  verified_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_rre_findings_review_code ON rre_findings (review_id, finding_code);
CREATE INDEX IF NOT EXISTS idx_rre_findings_student ON rre_findings (student_contact_id);

CREATE TABLE IF NOT EXISTS rre_qa_exceptions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  review_id INTEGER NOT NULL,
  finding_id INTEGER,
  exception_code TEXT NOT NULL,
  rule_key TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'clarify',
  status TEXT NOT NULL DEFAULT 'open',
  message TEXT NOT NULL,
  resolution_note TEXT,
  resolved_by_user_id INTEGER,
  resolved_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_rre_qa_exceptions_review_status ON rre_qa_exceptions (review_id, status);

CREATE TABLE IF NOT EXISTS rre_deliverables (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  review_id INTEGER NOT NULL,
  deliverable_key TEXT NOT NULL,
  audience TEXT NOT NULL DEFAULT 'advocate_internal',
  included INTEGER NOT NULL DEFAULT 1,
  storage_key TEXT,
  file_id INTEGER,
  content_hash TEXT,
  generated_at TEXT,
  published_to_portal_at TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_rre_deliverables_review_key ON rre_deliverables (review_id, deliverable_key);

CREATE TABLE IF NOT EXISTS rre_dispatch_executions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  review_id INTEGER NOT NULL,
  route_key TEXT NOT NULL,
  dispatch_cycle INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'pending',
  target_refs_json TEXT NOT NULL DEFAULT '{}',
  executed_by_user_id INTEGER,
  executed_at TEXT,
  error_message TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_rre_dispatch_review_route_cycle
  ON rre_dispatch_executions (review_id, route_key, dispatch_cycle);

CREATE TABLE IF NOT EXISTS rre_jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  review_id INTEGER NOT NULL,
  student_contact_id INTEGER NOT NULL,
  operating_mode TEXT NOT NULL DEFAULT 'fully_automated',
  trigger_source TEXT NOT NULL DEFAULT 'manual',
  ai_policy_mode TEXT NOT NULL DEFAULT 'cloud_approved',
  status TEXT NOT NULL DEFAULT 'queued',
  current_stage INTEGER NOT NULL DEFAULT 1,
  progress_percent INTEGER NOT NULL DEFAULT 0,
  progress_label TEXT NOT NULL DEFAULT 'Queued for preparation',
  idempotency_key TEXT NOT NULL UNIQUE,
  error_code TEXT,
  error_message TEXT,
  requested_by_user_id INTEGER,
  started_at TEXT,
  completed_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_rre_jobs_review_status ON rre_jobs (review_id, status);

CREATE TABLE IF NOT EXISTS rre_job_steps (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  job_id INTEGER NOT NULL,
  review_id INTEGER NOT NULL,
  student_contact_id INTEGER NOT NULL,
  stage_number INTEGER NOT NULL,
  step_order INTEGER NOT NULL DEFAULT 0,
  step_key TEXT NOT NULL,
  capability TEXT NOT NULL,
  execution_target TEXT NOT NULL DEFAULT 'cloud',
  payload_json TEXT NOT NULL DEFAULT '{}',
  result_json TEXT,
  status TEXT NOT NULL DEFAULT 'queued',
  attempt_count INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 3,
  worker_id TEXT,
  lease_token TEXT,
  lease_expires_at TEXT,
  last_heartbeat_at TEXT,
  error_code TEXT,
  error_message TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_rre_job_steps_claim
  ON rre_job_steps (status, execution_target, capability, lease_expires_at);
CREATE INDEX IF NOT EXISTS idx_rre_job_steps_job_order ON rre_job_steps (job_id, step_order);

CREATE TABLE IF NOT EXISTS rre_ai_policy_config (
  id INTEGER PRIMARY KEY,
  ai_routing_mode TEXT NOT NULL DEFAULT 'cloud_approved',
  hybrid_capability_map_json TEXT NOT NULL DEFAULT '{}',
  fail_closed_local_only INTEGER NOT NULL DEFAULT 1,
  local_worker_lease_ttl_sec INTEGER NOT NULL DEFAULT 120,
  local_worker_unavailable_timeout_sec INTEGER NOT NULL DEFAULT 600,
  storage_residency_mode TEXT NOT NULL DEFAULT 'hosted_cloud_storage',
  blueprint_safety_net_enabled INTEGER NOT NULL DEFAULT 1,
  blueprint_safety_net_lead_hours INTEGER NOT NULL DEFAULT 72,
  updated_by_user_id INTEGER,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS rre_audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  review_id INTEGER NOT NULL,
  student_contact_id INTEGER NOT NULL,
  actor_type TEXT NOT NULL,
  actor_user_id INTEGER,
  actor_employee_id TEXT,
  actor_name TEXT NOT NULL,
  action TEXT NOT NULL,
  stage_number INTEGER,
  summary TEXT NOT NULL,
  diff_json TEXT,
  snapshot_hash TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_rre_audit_log_review_created ON rre_audit_log (review_id, created_at);
CREATE INDEX IF NOT EXISTS idx_rre_audit_log_student ON rre_audit_log (student_contact_id);
