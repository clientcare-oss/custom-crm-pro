/**
 * Crofty Voice Usage Telemetry, Generation Metering & Billing Allowance Schema
 *
 * Dedicated sidecar schema preserving `drizzle/schema.ts` SHA-256 integrity safeguards.
 * Privacy rule: NEVER stores spoken text, student names, parent names, document content,
 * emails, or audio files—strictly technical identifiers and opaque listener hashes.
 */
import { sqliteTable, text, integer, real, uniqueIndex, index } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";

/**
 * 1. Atomic idempotent voice & task lifecycle events (CRM + Parent Portal)
 *    `event_id` is unique so page refreshes and network retries NEVER duplicate counts.
 */
export const croftyVoiceEvents = sqliteTable(
  "crofty_voice_events",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    eventId: text("event_id").notNull(),
    customerId: text("customer_id").notNull().default("waypoint-advocates"),
    audience: text("audience").notNull(), // "parent" | "advocate"
    listenerHash: text("listener_hash").notNull(), // opaque salted HMAC-SHA256
    visitId: text("visit_id").notNull(),
    pageId: text("page_id").notNull(),
    eventType: text("event_type").notNull(),
    // "listen_visible" | "listen_tap" | "playback_start" | "playback_progress" |
    // "playback_end" | "playback_failed" | "playback_abandoned" | "playback_unknown" |
    // "task_completed"
    playbackAttemptId: text("playback_attempt_id"),
    clipId: text("clip_id"),
    instructionKey: text("instruction_key"),
    instructionLabel: text("instruction_label"), // non-PII generic short label only
    taskId: text("task_id"),
    sourceKind: text("source_kind"), // "saved" | "newly_generated" | null
    triggerKind: text("trigger_kind").notNull().default("user_initiated"), // "user_initiated" | "automatic"
    isReplay: integer("is_replay").notNull().default(0),
    latencyMs: integer("latency_ms"),
    audioDurationMs: integer("audio_duration_ms"),
    heardMs: integer("heard_ms"),
    heardPct: real("heard_pct"), // 0..100 excluding skipped seek ranges
    stopPointPct: real("stop_point_pct"), // 0..100 where listener stopped
    promptLengthBucket: text("prompt_length_bucket"), // "short_prompt" | "longer_explanation"
    outcome: text("outcome"), // "completed" | "stopped" | "failed" | "abandoned" | "unknown"
    failureCode: text("failure_code"),
    provider: text("provider"),
    occurredAt: text("occurred_at").notNull(), // ISO-8601 UTC timestamp
    createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  },
  (t) => ({
    uqEventId: uniqueIndex("uq_crofty_voice_events_event_id").on(t.eventId),
    idxCustomerOccurred: index("idx_crofty_voice_events_customer_time").on(
      t.customerId,
      t.occurredAt
    ),
    idxListenerTime: index("idx_crofty_voice_events_listener_time").on(
      t.customerId,
      t.listenerHash,
      t.occurredAt
    ),
    idxVisitPage: index("idx_crofty_voice_events_visit_page").on(
      t.customerId,
      t.visitId,
      t.pageId
    ),
    idxTaskVisit: index("idx_crofty_voice_events_task_visit").on(
      t.customerId,
      t.visitId,
      t.taskId
    ),
  })
);

/**
 * 2. Server-authoritative voice generation ledger.
 *    Each genuine new audio synthesis is recorded ONCE (keyed by generation_id).
 *    Saved clip replays add ZERO rows here.
 */
export const croftyVoiceGenerations = sqliteTable(
  "crofty_voice_generations",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    generationId: text("generation_id").notNull(),
    customerId: text("customer_id").notNull().default("waypoint-advocates"),
    audience: text("audience").notNull(), // "parent" | "advocate"
    listenerHash: text("listener_hash").notNull(),
    visitId: text("visit_id"),
    playbackAttemptId: text("playback_attempt_id"),
    pageId: text("page_id").notNull().default("PG-001"),
    clipId: text("clip_id").notNull(),
    instructionKey: text("instruction_key"),
    provider: text("provider").notNull(),
    // "elevenlabs" | "openai_gpt4o_mini_tts" | "cloudflare_aura_angus" | "local_neural"
    charCount: integer("char_count").notNull().default(0),
    estimatedDurationMs: integer("estimated_duration_ms").notNull().default(0),
    creditsUsed: real("credits_used").notNull().default(0),
    creditsSource: text("credits_source").notNull().default("estimated"), // "provider_reported" | "estimated"
    estimatedCostUsd: real("estimated_cost_usd").notNull().default(0),
    includedInAllowance: integer("included_in_allowance").notNull().default(1),
    extraChargeUsd: real("extra_charge_usd").notNull().default(0),
    occurredAt: text("occurred_at").notNull(),
    createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  },
  (t) => ({
    uqGenerationId: uniqueIndex("uq_crofty_voice_generations_gen_id").on(t.generationId),
    idxGenCustomerTime: index("idx_crofty_voice_generations_customer_time").on(
      t.customerId,
      t.occurredAt
    ),
    idxGenClip: index("idx_crofty_voice_generations_clip").on(t.customerId, t.clipId),
  })
);

/**
 * 3. Per-customer billing-cycle voice allowance, timezone & Local-Only export policy.
 */
export const croftyVoiceCustomerConfig = sqliteTable("crofty_voice_customer_config", {
  customerId: text("customer_id").primaryKey(),
  customerName: text("customer_name").notNull(),
  timezone: text("timezone").notNull().default("America/New_York"),
  weekStartDay: integer("week_start_day").notNull().default(0), // 0 = Sunday (existing CRM convention)
  billingCycleAnchorDay: integer("billing_cycle_anchor_day").notNull().default(1), // 1..28
  monthlyIncludedCredits: real("monthly_included_credits").notNull().default(100000),
  monthlyIncludedUsd: real("monthly_included_usd").notNull().default(15.0),
  overageUsdPer1kCredits: real("overage_usd_per_1k_credits").notNull().default(0.15),
  allowAnalyticsExportInLocalOnly: integer("allow_analytics_export_in_local_only")
    .notNull()
    .default(0),
  updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});
