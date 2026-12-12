-- Additive migration 0101: Multi-Tenant AI & Data Privacy Routing Room (PG-024-AIP)
-- Preserves drizzle/schema.ts SHA-256 lock while delivering organization-isolated
-- AI operating modes, per-feature routing, provider credentials, local workers,
-- monotonic case/user overrides, immutable policy history, and non-PII usage/budget telemetry.

CREATE TABLE IF NOT EXISTS ai_companies (
  company_id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  plan_tier TEXT NOT NULL DEFAULT 'enterprise',
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS ai_company_memberships (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id TEXT NOT NULL,
  user_id INTEGER DEFAULT NULL,
  user_open_id TEXT DEFAULT NULL,
  user_email TEXT DEFAULT NULL,
  role TEXT NOT NULL DEFAULT 'staff',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_ai_memberships_company
  ON ai_company_memberships(company_id);

CREATE INDEX IF NOT EXISTS idx_ai_memberships_user
  ON ai_company_memberships(user_id, user_open_id);

CREATE TABLE IF NOT EXISTS ai_platform_safeguards (
  id INTEGER PRIMARY KEY,
  enforce_fail_closed_local INTEGER NOT NULL DEFAULT 1,
  disallowed_providers_json TEXT NOT NULL DEFAULT '[]',
  disallowed_features_json TEXT NOT NULL DEFAULT '[]',
  max_retention_days INTEGER NOT NULL DEFAULT 365,
  require_confirmation_for_cloud_expansion INTEGER NOT NULL DEFAULT 1,
  updated_by_user_id INTEGER DEFAULT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS ai_company_policies (
  company_id TEXT PRIMARY KEY,
  version INTEGER NOT NULL DEFAULT 1,
  operating_mode TEXT NOT NULL DEFAULT 'choose_by_feature',
  ai_enabled INTEGER NOT NULL DEFAULT 1,
  emergency_paused INTEGER NOT NULL DEFAULT 0,
  emergency_paused_at TEXT DEFAULT NULL,
  emergency_paused_by TEXT DEFAULT NULL,
  emergency_pause_reason TEXT DEFAULT NULL,
  strict_fully_local_sync_block INTEGER NOT NULL DEFAULT 0,
  storage_residency_mode TEXT NOT NULL DEFAULT 'hosted_cloud_storage',
  either_preference TEXT NOT NULL DEFAULT 'prefer_local',
  allow_automatic_cloud_fallback INTEGER NOT NULL DEFAULT 0,
  feature_routes_json TEXT NOT NULL DEFAULT '{}',
  feature_data_rules_json TEXT NOT NULL DEFAULT '{}',
  retention_days INTEGER NOT NULL DEFAULT 90,
  retention_policy_mode TEXT NOT NULL DEFAULT 'minimize_and_purge',
  budget_config_json TEXT NOT NULL DEFAULT '{}',
  updated_by_user_id INTEGER DEFAULT NULL,
  updated_by_name TEXT DEFAULT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS ai_company_policy_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id TEXT NOT NULL,
  version INTEGER NOT NULL,
  previous_policy_json TEXT NOT NULL,
  new_policy_json TEXT NOT NULL,
  diff_summary_json TEXT NOT NULL,
  expanded_external_exposure INTEGER NOT NULL DEFAULT 0,
  changed_by_user_id INTEGER DEFAULT NULL,
  changed_by_name TEXT NOT NULL DEFAULT 'System',
  approval_confirmed INTEGER NOT NULL DEFAULT 0,
  change_note TEXT DEFAULT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_ai_policy_history_company_ver
  ON ai_company_policy_history(company_id, version DESC);

CREATE TABLE IF NOT EXISTS ai_provider_configs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id TEXT NOT NULL,
  provider_id TEXT NOT NULL,
  display_name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'llm',
  deployment_type TEXT NOT NULL DEFAULT 'platform_managed',
  payer TEXT NOT NULL DEFAULT 'crm_platform',
  enabled INTEGER NOT NULL DEFAULT 0,
  endpoint_url TEXT DEFAULT NULL,
  default_model TEXT DEFAULT NULL,
  authorized_models_json TEXT NOT NULL DEFAULT '[]',
  approved_features_json TEXT NOT NULL DEFAULT '[]',
  authorized_data_categories_json TEXT NOT NULL DEFAULT '[]',
  context_limit INTEGER NOT NULL DEFAULT 32768,
  reasoning_settings_json TEXT NOT NULL DEFAULT '{}',
  monthly_spend_limit_cents INTEGER DEFAULT NULL,
  daily_request_limit INTEGER DEFAULT NULL,
  fallback_behavior TEXT NOT NULL DEFAULT 'block',
  preferred_location TEXT NOT NULL DEFAULT 'local',
  encrypted_api_key TEXT DEFAULT NULL,
  masked_api_key TEXT DEFAULT NULL,
  credential_version INTEGER NOT NULL DEFAULT 0,
  last_tested_at TEXT DEFAULT NULL,
  last_test_status TEXT NOT NULL DEFAULT 'untested',
  last_test_message TEXT DEFAULT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_ai_provider_company_id
  ON ai_provider_configs(company_id, provider_id);

CREATE TABLE IF NOT EXISTS ai_local_workers (
  worker_id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL,
  device_name TEXT NOT NULL,
  device_owner TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'offline',
  token_hash TEXT NOT NULL,
  token_prefix TEXT NOT NULL DEFAULT 'wk_',
  capabilities_json TEXT NOT NULL DEFAULT '[]',
  available_models_json TEXT NOT NULL DEFAULT '[]',
  hardware_profile_json TEXT NOT NULL DEFAULT '{}',
  worker_version TEXT NOT NULL DEFAULT '1.0.0',
  current_workload INTEGER NOT NULL DEFAULT 0,
  queued_jobs_count INTEGER NOT NULL DEFAULT 0,
  last_heartbeat_at TEXT DEFAULT NULL,
  registered_by_user_id INTEGER DEFAULT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  revoked_at TEXT DEFAULT NULL
);

CREATE INDEX IF NOT EXISTS idx_ai_local_workers_company
  ON ai_local_workers(company_id, status);

CREATE TABLE IF NOT EXISTS ai_case_policy_overrides (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id TEXT NOT NULL,
  student_contact_id INTEGER DEFAULT NULL,
  user_id INTEGER DEFAULT NULL,
  feature_id TEXT DEFAULT NULL,
  max_allowed_route TEXT NOT NULL DEFAULT 'on_device_only',
  reason TEXT DEFAULT NULL,
  created_by_user_id INTEGER DEFAULT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_ai_case_overrides_lookup
  ON ai_case_policy_overrides(company_id, student_contact_id, user_id);

CREATE TABLE IF NOT EXISTS ai_usage_ledger (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id TEXT NOT NULL,
  feature_id TEXT NOT NULL,
  capability TEXT NOT NULL,
  execution_target TEXT NOT NULL,
  provider_id TEXT NOT NULL,
  model TEXT NOT NULL,
  actor_user_id INTEGER DEFAULT NULL,
  actor_role TEXT NOT NULL DEFAULT 'staff',
  surface TEXT NOT NULL DEFAULT 'staff_crm',
  status TEXT NOT NULL DEFAULT 'succeeded',
  block_reason TEXT DEFAULT NULL,
  prompt_tokens INTEGER DEFAULT NULL,
  completion_tokens INTEGER DEFAULT NULL,
  audio_seconds INTEGER DEFAULT NULL,
  estimated_cost_cents INTEGER NOT NULL DEFAULT 0,
  cost_source TEXT NOT NULL DEFAULT 'estimated',
  payer TEXT NOT NULL DEFAULT 'crm_platform',
  duration_ms INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_ai_usage_ledger_company_created
  ON ai_usage_ledger(company_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_ai_usage_ledger_company_feature
  ON ai_usage_ledger(company_id, feature_id, status);

CREATE TABLE IF NOT EXISTS ai_assistance_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id TEXT NOT NULL,
  user_id INTEGER DEFAULT NULL,
  user_name TEXT NOT NULL,
  feature_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_ai_assistance_company
  ON ai_assistance_requests(company_id, status);
