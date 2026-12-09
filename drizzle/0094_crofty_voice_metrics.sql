-- Migration 0094: Crofty Voice Usage Analytics, Generation Ledger & Customer Billing Config
-- Strictly technical identifiers & opaque listener hashes (zero PII, zero spoken text, zero audio).
-- Idempotent DDL for Cloudflare D1 / SQLite.

CREATE TABLE IF NOT EXISTS crofty_voice_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id TEXT NOT NULL,
  customer_id TEXT NOT NULL DEFAULT 'waypoint-advocates',
  audience TEXT NOT NULL,
  listener_hash TEXT NOT NULL,
  visit_id TEXT NOT NULL,
  page_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  playback_attempt_id TEXT,
  clip_id TEXT,
  instruction_key TEXT,
  instruction_label TEXT,
  task_id TEXT,
  source_kind TEXT,
  trigger_kind TEXT NOT NULL DEFAULT 'user_initiated',
  is_replay INTEGER NOT NULL DEFAULT 0,
  latency_ms INTEGER,
  audio_duration_ms INTEGER,
  heard_ms INTEGER,
  heard_pct REAL,
  stop_point_pct REAL,
  prompt_length_bucket TEXT,
  outcome TEXT,
  failure_code TEXT,
  provider TEXT,
  occurred_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_crofty_voice_events_event_id
  ON crofty_voice_events (event_id);

CREATE INDEX IF NOT EXISTS idx_crofty_voice_events_customer_time
  ON crofty_voice_events (customer_id, occurred_at);

CREATE INDEX IF NOT EXISTS idx_crofty_voice_events_listener_time
  ON crofty_voice_events (customer_id, listener_hash, occurred_at);

CREATE INDEX IF NOT EXISTS idx_crofty_voice_events_visit_page
  ON crofty_voice_events (customer_id, visit_id, page_id);

CREATE INDEX IF NOT EXISTS idx_crofty_voice_events_task_visit
  ON crofty_voice_events (customer_id, visit_id, task_id);

CREATE TABLE IF NOT EXISTS crofty_voice_generations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  generation_id TEXT NOT NULL,
  customer_id TEXT NOT NULL DEFAULT 'waypoint-advocates',
  audience TEXT NOT NULL,
  listener_hash TEXT NOT NULL,
  visit_id TEXT,
  playback_attempt_id TEXT,
  page_id TEXT NOT NULL DEFAULT 'PG-001',
  clip_id TEXT NOT NULL,
  instruction_key TEXT,
  provider TEXT NOT NULL,
  char_count INTEGER NOT NULL DEFAULT 0,
  estimated_duration_ms INTEGER NOT NULL DEFAULT 0,
  credits_used REAL NOT NULL DEFAULT 0,
  credits_source TEXT NOT NULL DEFAULT 'estimated',
  estimated_cost_usd REAL NOT NULL DEFAULT 0,
  included_in_allowance INTEGER NOT NULL DEFAULT 1,
  extra_charge_usd REAL NOT NULL DEFAULT 0,
  occurred_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_crofty_voice_generations_gen_id
  ON crofty_voice_generations (generation_id);

CREATE INDEX IF NOT EXISTS idx_crofty_voice_generations_customer_time
  ON crofty_voice_generations (customer_id, occurred_at);

CREATE INDEX IF NOT EXISTS idx_crofty_voice_generations_clip
  ON crofty_voice_generations (customer_id, clip_id);

CREATE TABLE IF NOT EXISTS crofty_voice_customer_config (
  customer_id TEXT PRIMARY KEY,
  customer_name TEXT NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'America/New_York',
  week_start_day INTEGER NOT NULL DEFAULT 0,
  billing_cycle_anchor_day INTEGER NOT NULL DEFAULT 1,
  monthly_included_credits REAL NOT NULL DEFAULT 100000,
  monthly_included_usd REAL NOT NULL DEFAULT 15.0,
  overage_usd_per_1k_credits REAL NOT NULL DEFAULT 0.15,
  allow_analytics_export_in_local_only INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
