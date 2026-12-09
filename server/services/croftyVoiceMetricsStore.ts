/**
 * Crofty Voice Usage Persistence Store & Opaque Identity Helpers
 *
 * Persists idempotent voice lifecycle events (`crofty_voice_events`), server-side new
 * voice generations (`crofty_voice_generations`), and per-customer billing/timezone
 * configuration (`crofty_voice_customer_config`) across Cloudflare D1, local SQLite,
 * and deterministic in-memory Vitest runs.
 *
 * Strictly zero PII: never stores spoken text, student names, documents, emails, or audio.
 */
import crypto from "crypto";
import { queryCloudflareD1, getLocalDbClient } from "../_core/d1Client";
import { getCookieSecret } from "../_core/env";

export type CroftyVoiceAudience = "parent" | "advocate";

export type CroftyVoiceEventType =
  | "listen_visible"
  | "listen_tap"
  | "playback_start"
  | "playback_progress"
  | "playback_end"
  | "playback_failed"
  | "playback_abandoned"
  | "playback_unknown"
  | "task_completed";

export type CroftyVoiceSourceKind = "saved" | "newly_generated";
export type CroftyVoiceTriggerKind = "user_initiated" | "automatic";
export type CroftyPromptLengthBucket = "short_prompt" | "longer_explanation";
export type CroftyPlaybackOutcome =
  | "completed"
  | "stopped"
  | "failed"
  | "abandoned"
  | "unknown";

export interface CroftyVoiceEventRecord {
  eventId: string;
  customerId: string;
  audience: CroftyVoiceAudience;
  listenerHash: string;
  visitId: string;
  pageId: string;
  eventType: CroftyVoiceEventType;
  playbackAttemptId?: string | null;
  clipId?: string | null;
  instructionKey?: string | null;
  instructionLabel?: string | null;
  taskId?: string | null;
  sourceKind?: CroftyVoiceSourceKind | null;
  triggerKind: CroftyVoiceTriggerKind;
  isReplay: boolean;
  latencyMs?: number | null;
  audioDurationMs?: number | null;
  heardMs?: number | null;
  heardPct?: number | null;
  stopPointPct?: number | null;
  promptLengthBucket?: CroftyPromptLengthBucket | null;
  outcome?: CroftyPlaybackOutcome | null;
  failureCode?: string | null;
  provider?: string | null;
  occurredAt: string;
}

export interface CroftyVoiceGenerationRecord {
  generationId: string;
  customerId: string;
  audience: CroftyVoiceAudience;
  listenerHash: string;
  visitId?: string | null;
  playbackAttemptId?: string | null;
  pageId: string;
  clipId: string;
  instructionKey?: string | null;
  provider: string;
  charCount: number;
  estimatedDurationMs: number;
  creditsUsed: number;
  creditsSource: "provider_reported" | "estimated";
  estimatedCostUsd: number;
  includedInAllowance: boolean;
  extraChargeUsd: number;
  occurredAt: string;
}

export interface CroftyVoiceCustomerConfigRecord {
  customerId: string;
  customerName: string;
  timezone: string;
  weekStartDay: number;
  billingCycleAnchorDay: number;
  monthlyIncludedCredits: number;
  monthlyIncludedUsd: number;
  overageUsdPer1kCredits: number;
  allowAnalyticsExportInLocalOnly: boolean;
  updatedAt: string;
}

export const DEFAULT_CUSTOMER_ID = "waypoint-advocates";
export const DEFAULT_CUSTOMER_NAME = "Waypoint Advocates";

const TABLES_DDL: string[] = [
  `CREATE TABLE IF NOT EXISTS crofty_voice_events (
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
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS uq_crofty_voice_events_event_id ON crofty_voice_events (event_id)`,
  `CREATE INDEX IF NOT EXISTS idx_crofty_voice_events_customer_time ON crofty_voice_events (customer_id, occurred_at)`,
  `CREATE INDEX IF NOT EXISTS idx_crofty_voice_events_listener_time ON crofty_voice_events (customer_id, listener_hash, occurred_at)`,
  `CREATE TABLE IF NOT EXISTS crofty_voice_generations (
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
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS uq_crofty_voice_generations_gen_id ON crofty_voice_generations (generation_id)`,
  `CREATE INDEX IF NOT EXISTS idx_crofty_voice_generations_customer_time ON crofty_voice_generations (customer_id, occurred_at)`,
  `CREATE TABLE IF NOT EXISTS crofty_voice_customer_config (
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
  )`,
];

let tablesEnsured = false;
const memEvents = new Map<string, CroftyVoiceEventRecord>();
const memGenerations = new Map<string, CroftyVoiceGenerationRecord>();
const memCustomerConfigs = new Map<string, CroftyVoiceCustomerConfigRecord>();

// Server-side saved audio clip cache (bounded LRU) so repeated synthesis requests
// for identical clips serve saved audio with ZERO additional provider generations.
interface CachedAudioClip {
  clipId: string;
  audioBase64: string;
  mimeType: string;
  provider: string;
  voiceLabel: string;
  estimatedDurationMs: number;
}
const savedClipAudioCache = new Map<string, CachedAudioClip>();
const MAX_SERVER_SAVED_CLIPS = 128;

function isVitestMemoryMode(): boolean {
  return (
    (process.env.NODE_ENV === "test" || Boolean(process.env.VITEST)) &&
    !(globalThis as Record<string, unknown>).__CF_ENV_DB__
  );
}

export function resetCroftyVoiceMetricsStoreForTests(): void {
  tablesEnsured = false;
  memEvents.clear();
  memGenerations.clear();
  memCustomerConfigs.clear();
  savedClipAudioCache.clear();
}

export function getSavedClipFromServerCache(cacheKey: string): CachedAudioClip | null {
  const hit = savedClipAudioCache.get(cacheKey);
  if (!hit) return null;
  // refresh LRU order
  savedClipAudioCache.delete(cacheKey);
  savedClipAudioCache.set(cacheKey, hit);
  return hit;
}

export function putSavedClipInServerCache(cacheKey: string, clip: CachedAudioClip): void {
  if (savedClipAudioCache.has(cacheKey)) {
    savedClipAudioCache.delete(cacheKey);
  }
  savedClipAudioCache.set(cacheKey, clip);
  if (savedClipAudioCache.size > MAX_SERVER_SAVED_CLIPS) {
    const oldest = savedClipAudioCache.keys().next().value;
    if (oldest) savedClipAudioCache.delete(oldest);
  }
}

/**
 * Generates an opaque, non-reversible listener identifier scoped to a customer so
 * repeat-visit counts work across days/months without storing user IDs or emails.
 */
export function buildOpaqueListenerHash(customerId: string, rawSubject: string): string {
  const salt = getCookieSecret() || "waypoint-crofty-listener-salt-v1";
  return crypto
    .createHmac("sha256", salt)
    .update(`${customerId}::${rawSubject}`)
    .digest("hex")
    .slice(0, 32);
}

/**
 * Deterministic technical fingerprint for a spoken clip (zero spoken text stored).
 */
export function buildCroftyClipId(normalizedText: string, voiceScope: string): string {
  return (
    "clip_" +
    crypto
      .createHash("sha256")
      .update(`${voiceScope}::${normalizedText}`)
      .digest("hex")
      .slice(0, 20)
  );
}

/**
 * Strips any potential freeform PII from technical label strings before persistence.
 */
export function sanitizeTechnicalLabel(raw: string | null | undefined, maxLen = 96): string | null {
  if (!raw) return null;
  const cleaned = raw
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[redacted]")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return null;
  return cleaned.slice(0, maxLen);
}

async function execSql(sqlText: string, params: unknown[] = []): Promise<Array<Record<string, unknown>>> {
  const cfDb = (globalThis as Record<string, unknown>).__CF_ENV_DB__ as
    | {
        prepare: (q: string) => {
          bind: (...args: unknown[]) => { all: () => Promise<{ results?: unknown[] }> };
        };
      }
    | undefined;
  if (cfDb) {
    const res = await cfDb.prepare(sqlText).bind(...params).all();
    return Array.isArray(res?.results) ? (res.results as Array<Record<string, unknown>>) : [];
  }
  const localClient = await getLocalDbClient();
  if (localClient) {
    const res = await localClient.execute({ sql: sqlText, args: params as any[] });
    return ((res.rows as unknown) as Array<Record<string, unknown>>) || [];
  }
  const rows = await queryCloudflareD1(sqlText, params);
  return Array.isArray(rows) ? (rows as Array<Record<string, unknown>>) : [];
}

export async function ensureCroftyVoiceMetricsTables(): Promise<void> {
  if (tablesEnsured) return;
  if (isVitestMemoryMode()) {
    tablesEnsured = true;
    return;
  }
  for (const ddl of TABLES_DDL) {
    await execSql(ddl);
  }
  tablesEnsured = true;
}

export function makeDefaultCustomerConfig(
  customerId: string = DEFAULT_CUSTOMER_ID,
  customerName?: string
): CroftyVoiceCustomerConfigRecord {
  return {
    customerId,
    customerName:
      customerName ||
      (customerId === DEFAULT_CUSTOMER_ID ? DEFAULT_CUSTOMER_NAME : customerId),
    timezone: "America/New_York",
    weekStartDay: 0,
    billingCycleAnchorDay: 1,
    monthlyIncludedCredits: 100000,
    monthlyIncludedUsd: 15.0,
    overageUsdPer1kCredits: 0.15,
    allowAnalyticsExportInLocalOnly: false,
    updatedAt: new Date().toISOString(),
  };
}

export async function insertCroftyVoiceEvents(
  events: CroftyVoiceEventRecord[]
): Promise<{ accepted: number; deduplicated: number }> {
  if (events.length === 0) return { accepted: 0, deduplicated: 0 };
  await ensureCroftyVoiceMetricsTables();

  let accepted = 0;
  let deduplicated = 0;

  if (isVitestMemoryMode()) {
    for (const ev of events) {
      if (memEvents.has(ev.eventId)) {
        deduplicated += 1;
      } else {
        memEvents.set(ev.eventId, { ...ev });
        accepted += 1;
      }
    }
    return { accepted, deduplicated };
  }

  for (const ev of events) {
    const existing = await execSql(
      `SELECT event_id FROM crofty_voice_events WHERE event_id = ? LIMIT 1`,
      [ev.eventId]
    );
    if (existing.length > 0) {
      deduplicated += 1;
      continue;
    }
    await execSql(
      `INSERT OR IGNORE INTO crofty_voice_events (
        event_id, customer_id, audience, listener_hash, visit_id, page_id, event_type,
        playback_attempt_id, clip_id, instruction_key, instruction_label, task_id,
        source_kind, trigger_kind, is_replay, latency_ms, audio_duration_ms,
        heard_ms, heard_pct, stop_point_pct, prompt_length_bucket, outcome,
        failure_code, provider, occurred_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        ev.eventId,
        ev.customerId,
        ev.audience,
        ev.listenerHash,
        ev.visitId,
        ev.pageId,
        ev.eventType,
        ev.playbackAttemptId ?? null,
        ev.clipId ?? null,
        ev.instructionKey ?? null,
        sanitizeTechnicalLabel(ev.instructionLabel),
        ev.taskId ?? null,
        ev.sourceKind ?? null,
        ev.triggerKind,
        ev.isReplay ? 1 : 0,
        ev.latencyMs ?? null,
        ev.audioDurationMs ?? null,
        ev.heardMs ?? null,
        ev.heardPct ?? null,
        ev.stopPointPct ?? null,
        ev.promptLengthBucket ?? null,
        ev.outcome ?? null,
        ev.failureCode ?? null,
        ev.provider ?? null,
        ev.occurredAt,
      ]
    );
    accepted += 1;
  }

  return { accepted, deduplicated };
}

export async function insertCroftyVoiceGeneration(
  gen: CroftyVoiceGenerationRecord
): Promise<{ inserted: boolean }> {
  await ensureCroftyVoiceMetricsTables();

  if (isVitestMemoryMode()) {
    if (memGenerations.has(gen.generationId)) return { inserted: false };
    memGenerations.set(gen.generationId, { ...gen });
    return { inserted: true };
  }

  const existing = await execSql(
    `SELECT generation_id FROM crofty_voice_generations WHERE generation_id = ? LIMIT 1`,
    [gen.generationId]
  );
  if (existing.length > 0) return { inserted: false };

  await execSql(
    `INSERT OR IGNORE INTO crofty_voice_generations (
      generation_id, customer_id, audience, listener_hash, visit_id, playback_attempt_id,
      page_id, clip_id, instruction_key, provider, char_count, estimated_duration_ms,
      credits_used, credits_source, estimated_cost_usd, included_in_allowance,
      extra_charge_usd, occurred_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      gen.generationId,
      gen.customerId,
      gen.audience,
      gen.listenerHash,
      gen.visitId ?? null,
      gen.playbackAttemptId ?? null,
      gen.pageId,
      gen.clipId,
      gen.instructionKey ?? null,
      gen.provider,
      gen.charCount,
      gen.estimatedDurationMs,
      gen.creditsUsed,
      gen.creditsSource,
      gen.estimatedCostUsd,
      gen.includedInAllowance ? 1 : 0,
      gen.extraChargeUsd,
      gen.occurredAt,
    ]
  );
  return { inserted: true };
}

export async function upsertCroftyCustomerConfig(
  cfg: Partial<CroftyVoiceCustomerConfigRecord> & { customerId: string }
): Promise<CroftyVoiceCustomerConfigRecord> {
  await ensureCroftyVoiceMetricsTables();
  const prev = await getCroftyCustomerConfig(cfg.customerId);
  const next: CroftyVoiceCustomerConfigRecord = {
    ...prev,
    ...cfg,
    updatedAt: new Date().toISOString(),
  };

  if (isVitestMemoryMode()) {
    memCustomerConfigs.set(next.customerId, next);
    return next;
  }

  await execSql(
    `INSERT INTO crofty_voice_customer_config (
      customer_id, customer_name, timezone, week_start_day, billing_cycle_anchor_day,
      monthly_included_credits, monthly_included_usd, overage_usd_per_1k_credits,
      allow_analytics_export_in_local_only, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(customer_id) DO UPDATE SET
      customer_name = excluded.customer_name,
      timezone = excluded.timezone,
      week_start_day = excluded.week_start_day,
      billing_cycle_anchor_day = excluded.billing_cycle_anchor_day,
      monthly_included_credits = excluded.monthly_included_credits,
      monthly_included_usd = excluded.monthly_included_usd,
      overage_usd_per_1k_credits = excluded.overage_usd_per_1k_credits,
      allow_analytics_export_in_local_only = excluded.allow_analytics_export_in_local_only,
      updated_at = excluded.updated_at`,
    [
      next.customerId,
      next.customerName,
      next.timezone,
      next.weekStartDay,
      next.billingCycleAnchorDay,
      next.monthlyIncludedCredits,
      next.monthlyIncludedUsd,
      next.overageUsdPer1kCredits,
      next.allowAnalyticsExportInLocalOnly ? 1 : 0,
      next.updatedAt,
    ]
  );

  return next;
}

export async function getCroftyCustomerConfig(
  customerId: string = DEFAULT_CUSTOMER_ID
): Promise<CroftyVoiceCustomerConfigRecord> {
  await ensureCroftyVoiceMetricsTables();
  if (isVitestMemoryMode()) {
    return memCustomerConfigs.get(customerId) ?? makeDefaultCustomerConfig(customerId);
  }
  const rows = await execSql(
    `SELECT * FROM crofty_voice_customer_config WHERE customer_id = ? LIMIT 1`,
    [customerId]
  );
  if (rows.length === 0) return makeDefaultCustomerConfig(customerId);
  const r = rows[0]!;
  return {
    customerId: String(r.customer_id),
    customerName: String(r.customer_name || customerId),
    timezone: String(r.timezone || "America/New_York"),
    weekStartDay: Number(r.week_start_day ?? 0),
    billingCycleAnchorDay: Number(r.billing_cycle_anchor_day ?? 1),
    monthlyIncludedCredits: Number(r.monthly_included_credits ?? 100000),
    monthlyIncludedUsd: Number(r.monthly_included_usd ?? 15.0),
    overageUsdPer1kCredits: Number(r.overage_usd_per_1k_credits ?? 0.15),
    allowAnalyticsExportInLocalOnly: Number(r.allow_analytics_export_in_local_only ?? 0) === 1,
    updatedAt: String(r.updated_at || new Date().toISOString()),
  };
}

export async function listCroftyCustomerConfigs(): Promise<CroftyVoiceCustomerConfigRecord[]> {
  await ensureCroftyVoiceMetricsTables();
  if (isVitestMemoryMode()) {
    const map = new Map<string, CroftyVoiceCustomerConfigRecord>();
    map.set(DEFAULT_CUSTOMER_ID, makeDefaultCustomerConfig(DEFAULT_CUSTOMER_ID));
    for (const c of Array.from(memCustomerConfigs.values())) map.set(c.customerId, c);
    for (const e of Array.from(memEvents.values())) {
      if (!map.has(e.customerId)) map.set(e.customerId, makeDefaultCustomerConfig(e.customerId));
    }
    for (const g of Array.from(memGenerations.values())) {
      if (!map.has(g.customerId)) map.set(g.customerId, makeDefaultCustomerConfig(g.customerId));
    }
    return Array.from(map.values());
  }

  const map = new Map<string, CroftyVoiceCustomerConfigRecord>();
  map.set(DEFAULT_CUSTOMER_ID, makeDefaultCustomerConfig(DEFAULT_CUSTOMER_ID));
  const cfgRows = await execSql(`SELECT * FROM crofty_voice_customer_config`);
  for (const r of cfgRows) {
    const cid = String(r.customer_id);
    map.set(cid, {
      customerId: cid,
      customerName: String(r.customer_name || cid),
      timezone: String(r.timezone || "America/New_York"),
      weekStartDay: Number(r.week_start_day ?? 0),
      billingCycleAnchorDay: Number(r.billing_cycle_anchor_day ?? 1),
      monthlyIncludedCredits: Number(r.monthly_included_credits ?? 100000),
      monthlyIncludedUsd: Number(r.monthly_included_usd ?? 15.0),
      overageUsdPer1kCredits: Number(r.overage_usd_per_1k_credits ?? 0.15),
      allowAnalyticsExportInLocalOnly: Number(r.allow_analytics_export_in_local_only ?? 0) === 1,
      updatedAt: String(r.updated_at || new Date().toISOString()),
    });
  }
  const distEv = await execSql(`SELECT DISTINCT customer_id FROM crofty_voice_events`);
  const distGen = await execSql(`SELECT DISTINCT customer_id FROM crofty_voice_generations`);
  for (const r of [...distEv, ...distGen]) {
    const cid = String(r.customer_id || "");
    if (cid && !map.has(cid)) map.set(cid, makeDefaultCustomerConfig(cid));
  }
  return Array.from(map.values());
}

export async function queryCroftyVoiceEvents(params: {
  customerId?: string; // omitted or "all" => cross-customer
  startUtcIso?: string;
  endUtcIso?: string;
}): Promise<CroftyVoiceEventRecord[]> {
  await ensureCroftyVoiceMetricsTables();

  if (isVitestMemoryMode()) {
    return Array.from(memEvents.values())
      .filter((e) => {
        if (params.customerId && params.customerId !== "all" && e.customerId !== params.customerId) {
          return false;
        }
        if (params.startUtcIso && e.occurredAt < params.startUtcIso) return false;
        if (params.endUtcIso && e.occurredAt > params.endUtcIso) return false;
        return true;
      })
      .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
  }

  const clauses: string[] = [];
  const args: unknown[] = [];
  if (params.customerId && params.customerId !== "all") {
    clauses.push("customer_id = ?");
    args.push(params.customerId);
  }
  if (params.startUtcIso) {
    clauses.push("occurred_at >= ?");
    args.push(params.startUtcIso);
  }
  if (params.endUtcIso) {
    clauses.push("occurred_at <= ?");
    args.push(params.endUtcIso);
  }
  const where = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
  const rows = await execSql(
    `SELECT * FROM crofty_voice_events ${where} ORDER BY occurred_at ASC`,
    args
  );

  return rows.map((r) => ({
    eventId: String(r.event_id),
    customerId: String(r.customer_id),
    audience: r.audience === "parent" ? "parent" : "advocate",
    listenerHash: String(r.listener_hash),
    visitId: String(r.visit_id),
    pageId: String(r.page_id),
    eventType: String(r.event_type) as CroftyVoiceEventType,
    playbackAttemptId: r.playback_attempt_id ? String(r.playback_attempt_id) : null,
    clipId: r.clip_id ? String(r.clip_id) : null,
    instructionKey: r.instruction_key ? String(r.instruction_key) : null,
    instructionLabel: r.instruction_label ? String(r.instruction_label) : null,
    taskId: r.task_id ? String(r.task_id) : null,
    sourceKind:
      r.source_kind === "saved" || r.source_kind === "newly_generated"
        ? (r.source_kind as CroftyVoiceSourceKind)
        : null,
    triggerKind: r.trigger_kind === "automatic" ? "automatic" : "user_initiated",
    isReplay: Number(r.is_replay ?? 0) === 1,
    latencyMs: r.latency_ms != null ? Number(r.latency_ms) : null,
    audioDurationMs: r.audio_duration_ms != null ? Number(r.audio_duration_ms) : null,
    heardMs: r.heard_ms != null ? Number(r.heard_ms) : null,
    heardPct: r.heard_pct != null ? Number(r.heard_pct) : null,
    stopPointPct: r.stop_point_pct != null ? Number(r.stop_point_pct) : null,
    promptLengthBucket:
      r.prompt_length_bucket === "short_prompt" ||
      r.prompt_length_bucket === "longer_explanation"
        ? (r.prompt_length_bucket as CroftyPromptLengthBucket)
        : null,
    outcome: r.outcome ? (String(r.outcome) as CroftyPlaybackOutcome) : null,
    failureCode: r.failure_code ? String(r.failure_code) : null,
    provider: r.provider ? String(r.provider) : null,
    occurredAt: String(r.occurred_at),
  }));
}

export async function queryCroftyVoiceGenerations(params: {
  customerId?: string;
  startUtcIso?: string;
  endUtcIso?: string;
}): Promise<CroftyVoiceGenerationRecord[]> {
  await ensureCroftyVoiceMetricsTables();

  if (isVitestMemoryMode()) {
    return Array.from(memGenerations.values())
      .filter((g) => {
        if (params.customerId && params.customerId !== "all" && g.customerId !== params.customerId) {
          return false;
        }
        if (params.startUtcIso && g.occurredAt < params.startUtcIso) return false;
        if (params.endUtcIso && g.occurredAt > params.endUtcIso) return false;
        return true;
      })
      .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
  }

  const clauses: string[] = [];
  const args: unknown[] = [];
  if (params.customerId && params.customerId !== "all") {
    clauses.push("customer_id = ?");
    args.push(params.customerId);
  }
  if (params.startUtcIso) {
    clauses.push("occurred_at >= ?");
    args.push(params.startUtcIso);
  }
  if (params.endUtcIso) {
    clauses.push("occurred_at <= ?");
    args.push(params.endUtcIso);
  }
  const where = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
  const rows = await execSql(
    `SELECT * FROM crofty_voice_generations ${where} ORDER BY occurred_at ASC`,
    args
  );

  return rows.map((r) => ({
    generationId: String(r.generation_id),
    customerId: String(r.customer_id),
    audience: r.audience === "parent" ? "parent" : "advocate",
    listenerHash: String(r.listener_hash),
    visitId: r.visit_id ? String(r.visit_id) : null,
    playbackAttemptId: r.playback_attempt_id ? String(r.playback_attempt_id) : null,
    pageId: String(r.page_id || "PG-001"),
    clipId: String(r.clip_id),
    instructionKey: r.instruction_key ? String(r.instruction_key) : null,
    provider: String(r.provider),
    charCount: Number(r.char_count ?? 0),
    estimatedDurationMs: Number(r.estimated_duration_ms ?? 0),
    creditsUsed: Number(r.credits_used ?? 0),
    creditsSource:
      r.credits_source === "provider_reported" ? "provider_reported" : "estimated",
    estimatedCostUsd: Number(r.estimated_cost_usd ?? 0),
    includedInAllowance: Number(r.included_in_allowance ?? 1) === 1,
    extraChargeUsd: Number(r.extra_charge_usd ?? 0),
    occurredAt: String(r.occurred_at),
  }));
}
