/**
 * Multi-Tenant AI Providers, Local Workers & Non-PII Usage Ledger
 * (`server/db/aiPrivacyProvidersAndWorkers.ts`)
 *
 * Strictly isolated by `company_id`:
 *  - Provider configs encrypt API keys via AES-256-GCM; browser responses ONLY
 *    ever receive `maskedApiKey` & `hasCredential`.
 *  - Local workers authenticate via per-device SHA-256 hashed Bearer tokens bound
 *    strictly to their owning `company_id`.
 *  - Usage ledger stores ZERO student PII and powers Diagnostics, Budget Enforcement,
 *    and PG-042 Waypoint Metrics.
 */
import crypto from "crypto";
import {
  AI_PROVIDER_CATALOG,
  type DataCategoryKey,
} from "../../shared/aiFeatureRegistry";
import type {
  CostPayer,
  LocalWorkerView,
  ProviderSummaryView,
} from "../../shared/aiPrivacyPolicy";
import {
  encryptProviderCredential,
  generateWorkerToken,
  hashWorkerToken,
} from "../services/aiPrivacy/orgAuth";
import { execAiPrivacySql } from "./aiPrivacyPolicy";

export interface UsageLedgerEntry {
  id: number;
  companyId: string;
  featureId: string;
  capability: string;
  executionTarget: "local_worker" | "cloud" | "blocked" | "paused";
  providerId: string;
  model: string;
  actorUserId: number | null;
  actorRole: string;
  surface: "staff_crm" | "parent_portal" | "background_job";
  status: "succeeded" | "failed" | "blocked" | "paused" | "queued";
  blockReason: string | null;
  promptTokens: number | null;
  completionTokens: number | null;
  audioSeconds: number | null;
  estimatedCostCents: number;
  costSource: "estimated" | "verified_billing";
  payer: CostPayer;
  durationMs: number;
  createdAt: string;
}

export interface CompanyUsageRollup {
  companyId: string;
  periodStartIso: string;
  totalOperations: number;
  localOperations: number;
  cloudOperations: number;
  succeededOperations: number;
  failedOperations: number;
  blockedOperations: number;
  pausedOperations: number;
  parentPortalOperations: number;
  croftyOperations: number;
  voiceOperations: number;
  todayRequestCount: number;
  totalPromptTokens: number;
  totalCompletionTokens: number;
  totalAudioSeconds: number;
  estimatedTotalCostCents: number;
  verifiedBillingCostCents: number;
  voiceEstimatedCostCents: number;
  byFeature: Record<
    string,
    { total: number; local: number; cloud: number; blocked: number; failed: number; costCents: number }
  >;
  byProvider: Record<
    string,
    { total: number; failed: number; blocked: number; costCents: number; payer: CostPayer }
  >;
  byModel: Record<string, { total: number; tokens: number; costCents: number }>;
  byActor: Array<{ actorUserId: number | null; actorRole: string; total: number }>;
  recentEvents: UsageLedgerEntry[];
}

const DDL_EXTRA: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS ai_provider_configs (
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
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS uq_ai_provider_company_id
    ON ai_provider_configs(company_id, provider_id)`,
  `CREATE TABLE IF NOT EXISTS ai_local_workers (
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
  )`,
  `CREATE TABLE IF NOT EXISTS ai_usage_ledger (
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
  )`,
];

let extraTablesEnsured = false;

interface StoredProviderRow extends ProviderSummaryView {
  encryptedApiKey: string | null;
}

interface StoredWorkerRow extends LocalWorkerView {
  tokenHash: string;
}

const memProviders = new Map<string, Map<string, StoredProviderRow>>();
const memWorkers = new Map<string, StoredWorkerRow>();
const memUsage: UsageLedgerEntry[] = [];
let memUsageSeq = 1;

function useMemoryStore(): boolean {
  return (process.env.NODE_ENV === "test" || Boolean(process.env.VITEST)) && !(globalThis as any).__CF_ENV_DB__;
}

export function resetAiProvidersWorkersStoreForTests(): void {
  extraTablesEnsured = false;
  memProviders.clear();
  memWorkers.clear();
  memUsage.length = 0;
  memUsageSeq = 1;
}

async function ensureExtraTables(): Promise<void> {
  if (extraTablesEnsured) return;
  if (useMemoryStore()) {
    extraTablesEnsured = true;
    return;
  }
  for (const ddl of DDL_EXTRA) {
    await execAiPrivacySql(ddl);
  }
  extraTablesEnsured = true;
}

function safeJson<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== "string" || !raw.trim()) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function buildDefaultProvidersForCompany(): StoredProviderRow[] {
  return AI_PROVIDER_CATALOG.map((cat) => {
    const isDefaultEnabled =
      cat.providerId === "cloudflare_workers_ai" ||
      cat.providerId === "ollama" ||
      cat.providerId === "local_whisper" ||
      cat.providerId === "local_piper_tts";
    return {
      providerId: cat.providerId,
      displayName: cat.displayName,
      category: cat.category,
      location: cat.location,
      deploymentType:
        cat.location === "local"
          ? "company_local"
          : cat.supportsPlatformManaged
          ? "platform_managed"
          : "company_api_key",
      payer:
        cat.location === "local"
          ? "local_infrastructure"
          : cat.supportsPlatformManaged
          ? "crm_platform"
          : "company_provider_account",
      enabled: isDefaultEnabled,
      endpointUrl: cat.defaultEndpointUrl,
      defaultModel: cat.defaultModels[0] ?? null,
      authorizedModels: [...cat.defaultModels],
      approvedFeatures: [],
      authorizedDataCategories: [],
      contextLimit: 32768,
      reasoningSettings: {},
      monthlySpendLimitCents: null,
      dailyRequestLimit: null,
      fallbackBehavior: "block",
      preferredLocation: cat.location,
      hasCredential: false,
      maskedApiKey: null,
      credentialVersion: 0,
      lastTestedAt: null,
      lastTestStatus: "untested",
      lastTestMessage: null,
      adapterImplemented: cat.adapterImplemented,
      adapterStatusLabel: cat.adapterStatusLabel,
      encryptedApiKey: null,
    };
  });
}

function toSafeProviderView(row: StoredProviderRow): ProviderSummaryView {
  const { encryptedApiKey: _neverExpose, ...safe } = row;
  return safe;
}

export async function listCompanyProviders(companyId: string): Promise<ProviderSummaryView[]> {
  const defaults = buildDefaultProvidersForCompany();

  if (useMemoryStore()) {
    let map = memProviders.get(companyId);
    if (!map) {
      map = new Map(defaults.map((d) => [d.providerId, d]));
      memProviders.set(companyId, map);
    }
    return Array.from(map.values()).map(toSafeProviderView);
  }

  await ensureExtraTables();
  const rows = await execAiPrivacySql(
    `SELECT * FROM ai_provider_configs WHERE company_id = ?`,
    [companyId]
  );
  const byId = new Map<string, any>(rows.map((r) => [String(r.provider_id), r]));

  return defaults.map((def) => {
    const r = byId.get(def.providerId);
    if (!r) return toSafeProviderView(def);
    return {
      ...toSafeProviderView(def),
      displayName: String(r.display_name || def.displayName),
      deploymentType:
        r.deployment_type === "company_api_key" ||
        r.deployment_type === "company_local" ||
        r.deployment_type === "platform_managed"
          ? r.deployment_type
          : def.deploymentType,
      payer:
        r.payer === "purchasing_company" ||
        r.payer === "company_provider_account" ||
        r.payer === "local_infrastructure" ||
        r.payer === "crm_platform"
          ? r.payer
          : def.payer,
      enabled: Number(r.enabled ?? 0) !== 0,
      endpointUrl: r.endpoint_url ? String(r.endpoint_url) : def.endpointUrl,
      defaultModel: r.default_model ? String(r.default_model) : def.defaultModel,
      authorizedModels: safeJson<string[]>(r.authorized_models_json, def.authorizedModels),
      approvedFeatures: safeJson<string[]>(r.approved_features_json, []),
      authorizedDataCategories: safeJson<DataCategoryKey[]>(
        r.authorized_data_categories_json,
        []
      ),
      contextLimit: Math.max(1024, Number(r.context_limit ?? def.contextLimit)),
      reasoningSettings: safeJson<Record<string, unknown>>(r.reasoning_settings_json, {}),
      monthlySpendLimitCents:
        r.monthly_spend_limit_cents != null ? Number(r.monthly_spend_limit_cents) : null,
      dailyRequestLimit: r.daily_request_limit != null ? Number(r.daily_request_limit) : null,
      fallbackBehavior:
        r.fallback_behavior === "ask" || r.fallback_behavior === "allow_fallback"
          ? r.fallback_behavior
          : "block",
      preferredLocation: r.preferred_location === "cloud" ? "cloud" : "local",
      hasCredential: Boolean(r.encrypted_api_key),
      maskedApiKey: r.masked_api_key ? String(r.masked_api_key) : null,
      credentialVersion: Number(r.credential_version ?? 0),
      lastTestedAt: r.last_tested_at ? String(r.last_tested_at) : null,
      lastTestStatus:
        r.last_test_status === "ok" || r.last_test_status === "error"
          ? r.last_test_status
          : "untested",
      lastTestMessage: r.last_test_message ? String(r.last_test_message) : null,
    };
  });
}

export interface UpsertCompanyProviderInput {
  companyId: string;
  providerId: string;
  enabled?: boolean;
  deploymentType?: "platform_managed" | "company_api_key" | "company_local";
  payer?: CostPayer;
  endpointUrl?: string | null;
  defaultModel?: string | null;
  authorizedModels?: string[];
  approvedFeatures?: string[];
  authorizedDataCategories?: DataCategoryKey[];
  contextLimit?: number;
  reasoningSettings?: Record<string, unknown>;
  monthlySpendLimitCents?: number | null;
  dailyRequestLimit?: number | null;
  fallbackBehavior?: "block" | "ask" | "allow_fallback";
  preferredLocation?: "local" | "cloud";
  /** Optional new API key (encrypted server-side; never returned unmasked) */
  newApiKey?: string | null;
  revokeCredential?: boolean;
}

export async function upsertCompanyProviderConfig(
  input: UpsertCompanyProviderInput
): Promise<ProviderSummaryView> {
  const catalog = AI_PROVIDER_CATALOG.find((c) => c.providerId === input.providerId);
  if (!catalog) {
    throw new Error(`Unsupported providerId: ${input.providerId}`);
  }
  const existingList = await listCompanyProviders(input.companyId);
  const existing = existingList.find((p) => p.providerId === input.providerId)!;
  const now = new Date().toISOString();

  let encryptedKey: string | null = null;
  let maskedKey: string | null = existing.maskedApiKey;
  let credVersion = existing.credentialVersion;

  if (useMemoryStore()) {
    const stored = memProviders.get(input.companyId)?.get(input.providerId);
    encryptedKey = stored?.encryptedApiKey ?? null;
  } else {
    await ensureExtraTables();
    const rows = await execAiPrivacySql(
      `SELECT encrypted_api_key, masked_api_key, credential_version FROM ai_provider_configs
       WHERE company_id = ? AND provider_id = ? LIMIT 1`,
      [input.companyId, input.providerId]
    );
    if (rows.length > 0) {
      encryptedKey = rows[0].encrypted_api_key ? String(rows[0].encrypted_api_key) : null;
      maskedKey = rows[0].masked_api_key ? String(rows[0].masked_api_key) : null;
      credVersion = Number(rows[0].credential_version ?? 0);
    }
  }

  if (input.revokeCredential) {
    encryptedKey = null;
    maskedKey = null;
    credVersion += 1;
  } else if (input.newApiKey && input.newApiKey.trim()) {
    const enc = encryptProviderCredential(input.companyId, input.newApiKey);
    encryptedKey = enc.encrypted;
    maskedKey = enc.masked;
    credVersion += 1;
  }

  const next: StoredProviderRow = {
    ...existing,
    enabled: input.enabled ?? existing.enabled,
    deploymentType: input.deploymentType ?? existing.deploymentType,
    payer: input.payer ?? existing.payer,
    endpointUrl: input.endpointUrl !== undefined ? input.endpointUrl : existing.endpointUrl,
    defaultModel: input.defaultModel !== undefined ? input.defaultModel : existing.defaultModel,
    authorizedModels: input.authorizedModels ?? existing.authorizedModels,
    approvedFeatures: input.approvedFeatures ?? existing.approvedFeatures,
    authorizedDataCategories: input.authorizedDataCategories ?? existing.authorizedDataCategories,
    contextLimit: input.contextLimit ?? existing.contextLimit,
    reasoningSettings: input.reasoningSettings ?? existing.reasoningSettings,
    monthlySpendLimitCents:
      input.monthlySpendLimitCents !== undefined
        ? input.monthlySpendLimitCents
        : existing.monthlySpendLimitCents,
    dailyRequestLimit:
      input.dailyRequestLimit !== undefined
        ? input.dailyRequestLimit
        : existing.dailyRequestLimit,
    fallbackBehavior: input.fallbackBehavior ?? existing.fallbackBehavior,
    preferredLocation: input.preferredLocation ?? existing.preferredLocation,
    hasCredential: Boolean(encryptedKey),
    maskedApiKey: maskedKey,
    credentialVersion: credVersion,
    encryptedApiKey: encryptedKey,
  };

  if (useMemoryStore()) {
    let map = memProviders.get(input.companyId);
    if (!map) {
      map = new Map(buildDefaultProvidersForCompany().map((d) => [d.providerId, d]));
      memProviders.set(input.companyId, map);
    }
    map.set(input.providerId, next);
    return toSafeProviderView(next);
  }

  await ensureExtraTables();
  await execAiPrivacySql(
    `INSERT INTO ai_provider_configs (
      company_id, provider_id, display_name, category, deployment_type, payer, enabled,
      endpoint_url, default_model, authorized_models_json, approved_features_json,
      authorized_data_categories_json, context_limit, reasoning_settings_json,
      monthly_spend_limit_cents, daily_request_limit, fallback_behavior, preferred_location,
      encrypted_api_key, masked_api_key, credential_version, last_tested_at, last_test_status,
      last_test_message, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(company_id, provider_id) DO UPDATE SET
      deployment_type = excluded.deployment_type,
      payer = excluded.payer,
      enabled = excluded.enabled,
      endpoint_url = excluded.endpoint_url,
      default_model = excluded.default_model,
      authorized_models_json = excluded.authorized_models_json,
      approved_features_json = excluded.approved_features_json,
      authorized_data_categories_json = excluded.authorized_data_categories_json,
      context_limit = excluded.context_limit,
      reasoning_settings_json = excluded.reasoning_settings_json,
      monthly_spend_limit_cents = excluded.monthly_spend_limit_cents,
      daily_request_limit = excluded.daily_request_limit,
      fallback_behavior = excluded.fallback_behavior,
      preferred_location = excluded.preferred_location,
      encrypted_api_key = excluded.encrypted_api_key,
      masked_api_key = excluded.masked_api_key,
      credential_version = excluded.credential_version,
      updated_at = excluded.updated_at`,
    [
      input.companyId,
      next.providerId,
      next.displayName,
      next.category,
      next.deploymentType,
      next.payer,
      next.enabled ? 1 : 0,
      next.endpointUrl,
      next.defaultModel,
      JSON.stringify(next.authorizedModels),
      JSON.stringify(next.approvedFeatures),
      JSON.stringify(next.authorizedDataCategories),
      next.contextLimit,
      JSON.stringify(next.reasoningSettings),
      next.monthlySpendLimitCents,
      next.dailyRequestLimit,
      next.fallbackBehavior,
      next.preferredLocation,
      next.encryptedApiKey,
      next.maskedApiKey,
      next.credentialVersion,
      next.lastTestedAt,
      next.lastTestStatus,
      next.lastTestMessage,
      now,
    ]
  );

  return toSafeProviderView(next);
}

export async function recordProviderTestResult(
  companyId: string,
  providerId: string,
  status: "ok" | "error",
  message: string
): Promise<void> {
  const now = new Date().toISOString();
  if (useMemoryStore()) {
    const map = memProviders.get(companyId);
    const existing = map?.get(providerId);
    if (existing) {
      existing.lastTestedAt = now;
      existing.lastTestStatus = status;
      existing.lastTestMessage = message;
    }
    return;
  }
  await ensureExtraTables();
  await execAiPrivacySql(
    `UPDATE ai_provider_configs
     SET last_tested_at = ?, last_test_status = ?, last_test_message = ?, updated_at = ?
     WHERE company_id = ? AND provider_id = ?`,
    [now, status, message, now, companyId, providerId]
  );
}

// ── Multi-Tenant Local Workers ──────────────────────────────────────────────

const WORKER_STALE_MS = 3 * 60 * 1000; // 3 minutes without heartbeat => offline

function computeWorkerLiveStatus(w: StoredWorkerRow): LocalWorkerView["status"] {
  if (w.revokedAt || w.status === "revoked") return "revoked";
  if (w.status === "paused") return "paused";
  if (w.status === "offline") return "offline";
  if (!w.lastHeartbeatAt) return "offline";
  const ageMs = Date.now() - Date.parse(w.lastHeartbeatAt);
  return Number.isFinite(ageMs) && ageMs <= WORKER_STALE_MS ? "online" : "offline";
}

function toSafeWorkerView(w: StoredWorkerRow): LocalWorkerView {
  const { tokenHash: _hidden, ...safe } = w;
  return { ...safe, status: computeWorkerLiveStatus(w) };
}

export async function listCompanyLocalWorkers(companyId: string): Promise<LocalWorkerView[]> {
  if (useMemoryStore()) {
    return Array.from(memWorkers.values())
      .filter((w) => w.companyId === companyId)
      .map(toSafeWorkerView);
  }
  await ensureExtraTables();
  const rows = await execAiPrivacySql(
    `SELECT * FROM ai_local_workers WHERE company_id = ? ORDER BY created_at DESC`,
    [companyId]
  );
  return rows.map((r) =>
    toSafeWorkerView({
      workerId: String(r.worker_id),
      companyId: String(r.company_id),
      deviceName: String(r.device_name),
      deviceOwner: String(r.device_owner),
      status: (r.status || "offline") as LocalWorkerView["status"],
      tokenHash: String(r.token_hash || ""),
      tokenPrefix: String(r.token_prefix || "wk_"),
      capabilities: safeJson<string[]>(r.capabilities_json, []),
      availableModels: safeJson<string[]>(r.available_models_json, []),
      hardwareProfile: safeJson<LocalWorkerView["hardwareProfile"]>(r.hardware_profile_json, {}),
      workerVersion: String(r.worker_version || "1.0.0"),
      currentWorkload: Number(r.current_workload ?? 0),
      queuedJobsCount: Number(r.queued_jobs_count ?? 0),
      lastHeartbeatAt: r.last_heartbeat_at ? String(r.last_heartbeat_at) : null,
      createdAt: String(r.created_at || ""),
      revokedAt: r.revoked_at ? String(r.revoked_at) : null,
    })
  );
}

export async function registerCompanyLocalWorker(input: {
  companyId: string;
  deviceName: string;
  deviceOwner: string;
  capabilities?: string[];
  availableModels?: string[];
  hardwareProfile?: LocalWorkerView["hardwareProfile"];
  workerVersion?: string;
  markOnlineNow?: boolean;
  registeredByUserId: number | null;
}): Promise<{ worker: LocalWorkerView; oneTimeBearerToken: string }> {
  const workerId = `lw_${crypto.randomBytes(8).toString("hex")}`;
  const { rawToken, tokenHash, tokenPrefix } = generateWorkerToken();
  const now = new Date().toISOString();
  const status: LocalWorkerView["status"] = input.markOnlineNow ? "online" : "offline";

  const stored: StoredWorkerRow = {
    workerId,
    companyId: input.companyId,
    deviceName: input.deviceName.trim(),
    deviceOwner: input.deviceOwner.trim(),
    status,
    tokenHash,
    tokenPrefix,
    capabilities:
      input.capabilities && input.capabilities.length > 0
        ? input.capabilities
        : ["intake", "ocr", "extract", "infer", "embed", "compile", "dispatch_draft", "stt", "tts"],
    availableModels:
      input.availableModels && input.availableModels.length > 0
        ? input.availableModels
        : ["llama3.1:8b", "nomic-embed-text", "whisper-small-en"],
    hardwareProfile: input.hardwareProfile ?? {
      cpu: "Company Workstation",
      ramGb: 32,
      gpu: "Local Accelerator",
      suitability: "optimal",
    },
    workerVersion: input.workerVersion || "2.0.0",
    currentWorkload: 0,
    queuedJobsCount: 0,
    lastHeartbeatAt: input.markOnlineNow ? now : null,
    createdAt: now,
    revokedAt: null,
  };

  if (useMemoryStore()) {
    memWorkers.set(workerId, stored);
  } else {
    await ensureExtraTables();
    await execAiPrivacySql(
      `INSERT INTO ai_local_workers (
        worker_id, company_id, device_name, device_owner, status, token_hash, token_prefix,
        capabilities_json, available_models_json, hardware_profile_json, worker_version,
        current_workload, queued_jobs_count, last_heartbeat_at, registered_by_user_id, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, ?)`,
      [
        stored.workerId,
        stored.companyId,
        stored.deviceName,
        stored.deviceOwner,
        stored.status,
        stored.tokenHash,
        stored.tokenPrefix,
        JSON.stringify(stored.capabilities),
        JSON.stringify(stored.availableModels),
        JSON.stringify(stored.hardwareProfile),
        stored.workerVersion,
        stored.lastHeartbeatAt,
        input.registeredByUserId,
        now,
      ]
    );
  }

  return { worker: toSafeWorkerView(stored), oneTimeBearerToken: rawToken };
}

export async function authenticateRegisteredWorkerToken(rawToken: string): Promise<{
  workerId: string;
  companyId: string;
} | null> {
  const digest = hashWorkerToken(rawToken);
  if (useMemoryStore()) {
    for (const w of Array.from(memWorkers.values())) {
      if (!w.revokedAt && w.status !== "revoked" && w.tokenHash === digest) {
        return { workerId: w.workerId, companyId: w.companyId };
      }
    }
    return null;
  }
  await ensureExtraTables();
  const rows = await execAiPrivacySql(
    `SELECT worker_id, company_id FROM ai_local_workers
     WHERE token_hash = ? AND revoked_at IS NULL AND status != 'revoked' LIMIT 1`,
    [digest]
  );
  if (rows.length === 0) return null;
  return {
    workerId: String(rows[0].worker_id),
    companyId: String(rows[0].company_id),
  };
}

export async function updateLocalWorkerState(input: {
  companyId: string;
  workerId: string;
  status?: "online" | "offline" | "paused" | "revoked";
  currentWorkload?: number;
  queuedJobsCount?: number;
  availableModels?: string[];
  capabilities?: string[];
  workerVersion?: string;
}): Promise<LocalWorkerView | null> {
  const now = new Date().toISOString();
  if (useMemoryStore()) {
    const w = memWorkers.get(input.workerId);
    if (!w || w.companyId !== input.companyId) return null;
    if (input.status) w.status = input.status;
    if (input.status === "online") w.lastHeartbeatAt = now;
    if (input.status === "offline") w.lastHeartbeatAt = null;
    if (input.status === "revoked") w.revokedAt = now;
    if (input.currentWorkload !== undefined) w.currentWorkload = input.currentWorkload;
    if (input.queuedJobsCount !== undefined) w.queuedJobsCount = input.queuedJobsCount;
    if (input.availableModels) w.availableModels = input.availableModels;
    if (input.capabilities) w.capabilities = input.capabilities;
    if (input.workerVersion) w.workerVersion = input.workerVersion;
    return toSafeWorkerView(w);
  }

  await ensureExtraTables();
  const workers = await listCompanyLocalWorkers(input.companyId);
  const existing = workers.find((w) => w.workerId === input.workerId);
  if (!existing) return null;

  const nextStatus = input.status ?? existing.status;
  const nextHb =
    nextStatus === "online"
      ? now
      : nextStatus === "offline"
      ? null
      : existing.lastHeartbeatAt;
  const nextRevoked = nextStatus === "revoked" ? now : existing.revokedAt;

  await execAiPrivacySql(
    `UPDATE ai_local_workers
     SET status = ?, current_workload = ?, queued_jobs_count = ?,
         available_models_json = ?, capabilities_json = ?, worker_version = ?,
         last_heartbeat_at = ?, revoked_at = ?
     WHERE worker_id = ? AND company_id = ?`,
    [
      nextStatus,
      input.currentWorkload ?? existing.currentWorkload,
      input.queuedJobsCount ?? existing.queuedJobsCount,
      JSON.stringify(input.availableModels ?? existing.availableModels),
      JSON.stringify(input.capabilities ?? existing.capabilities),
      input.workerVersion ?? existing.workerVersion,
      nextHb,
      nextRevoked,
      input.workerId,
      input.companyId,
    ]
  );

  const updated = await listCompanyLocalWorkers(input.companyId);
  return updated.find((w) => w.workerId === input.workerId) ?? null;
}

export async function hasOnlineLocalWorkerForCompany(
  companyId: string,
  requiredCapability?: string
): Promise<boolean> {
  const workers = await listCompanyLocalWorkers(companyId);
  return workers.some(
    (w) =>
      w.status === "online" &&
      (!requiredCapability ||
        w.capabilities.length === 0 ||
        w.capabilities.includes(requiredCapability))
  );
}

// ── Non-PII Usage & Cost Ledger ─────────────────────────────────────────────

export async function recordAiUsageEvent(
  input: Omit<UsageLedgerEntry, "id" | "createdAt"> & { createdAt?: string }
): Promise<UsageLedgerEntry> {
  const entry: UsageLedgerEntry = {
    ...input,
    id: memUsageSeq++,
    // Strict non-PII guard: truncate blockReason and never accept arbitrary payloads
    blockReason: input.blockReason ? String(input.blockReason).slice(0, 240) : null,
    createdAt: input.createdAt || new Date().toISOString(),
  };

  if (useMemoryStore()) {
    memUsage.unshift(entry);
    if (memUsage.length > 2000) memUsage.pop();
    return entry;
  }

  await ensureExtraTables();
  await execAiPrivacySql(
    `INSERT INTO ai_usage_ledger (
      company_id, feature_id, capability, execution_target, provider_id, model,
      actor_user_id, actor_role, surface, status, block_reason,
      prompt_tokens, completion_tokens, audio_seconds, estimated_cost_cents,
      cost_source, payer, duration_ms, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      entry.companyId,
      entry.featureId,
      entry.capability,
      entry.executionTarget,
      entry.providerId,
      entry.model,
      entry.actorUserId,
      entry.actorRole,
      entry.surface,
      entry.status,
      entry.blockReason,
      entry.promptTokens,
      entry.completionTokens,
      entry.audioSeconds,
      entry.estimatedCostCents,
      entry.costSource,
      entry.payer,
      entry.durationMs,
      entry.createdAt,
    ]
  );
  return entry;
}

export async function getCompanyUsageRollup(
  companyId: string,
  daysBack = 30
): Promise<CompanyUsageRollup> {
  const sinceMs = Date.now() - Math.max(1, daysBack) * 24 * 60 * 60 * 1000;
  const periodStartIso = new Date(sinceMs).toISOString();
  const todayPrefix = new Date().toISOString().slice(0, 10);

  let entries: UsageLedgerEntry[] = [];
  if (useMemoryStore()) {
    entries = memUsage.filter(
      (e) => e.companyId === companyId && e.createdAt >= periodStartIso
    );
  } else {
    await ensureExtraTables();
    const rows = await execAiPrivacySql(
      `SELECT * FROM ai_usage_ledger
       WHERE company_id = ? AND created_at >= ?
       ORDER BY created_at DESC LIMIT 1000`,
      [companyId, periodStartIso]
    );
    entries = rows.map((r) => ({
      id: Number(r.id),
      companyId: String(r.company_id),
      featureId: String(r.feature_id),
      capability: String(r.capability),
      executionTarget: (r.execution_target || "blocked") as UsageLedgerEntry["executionTarget"],
      providerId: String(r.provider_id || "none"),
      model: String(r.model || "none"),
      actorUserId: r.actor_user_id != null ? Number(r.actor_user_id) : null,
      actorRole: String(r.actor_role || "staff"),
      surface: (r.surface || "staff_crm") as UsageLedgerEntry["surface"],
      status: (r.status || "succeeded") as UsageLedgerEntry["status"],
      blockReason: r.block_reason ? String(r.block_reason) : null,
      promptTokens: r.prompt_tokens != null ? Number(r.prompt_tokens) : null,
      completionTokens: r.completion_tokens != null ? Number(r.completion_tokens) : null,
      audioSeconds: r.audio_seconds != null ? Number(r.audio_seconds) : null,
      estimatedCostCents: Number(r.estimated_cost_cents ?? 0),
      costSource: r.cost_source === "verified_billing" ? "verified_billing" : "estimated",
      payer: (r.payer || "crm_platform") as CostPayer,
      durationMs: Number(r.duration_ms ?? 0),
      createdAt: String(r.created_at || ""),
    }));
  }

  const rollup: CompanyUsageRollup = {
    companyId,
    periodStartIso,
    totalOperations: entries.length,
    localOperations: 0,
    cloudOperations: 0,
    succeededOperations: 0,
    failedOperations: 0,
    blockedOperations: 0,
    pausedOperations: 0,
    parentPortalOperations: 0,
    croftyOperations: 0,
    voiceOperations: 0,
    todayRequestCount: 0,
    totalPromptTokens: 0,
    totalCompletionTokens: 0,
    totalAudioSeconds: 0,
    estimatedTotalCostCents: 0,
    verifiedBillingCostCents: 0,
    voiceEstimatedCostCents: 0,
    byFeature: {},
    byProvider: {},
    byModel: {},
    byActor: [],
    recentEvents: entries.slice(0, 40),
  };

  const actorMap = new Map<string, { actorUserId: number | null; actorRole: string; total: number }>();

  for (const e of entries) {
    if (e.executionTarget === "local_worker") rollup.localOperations++;
    if (e.executionTarget === "cloud") rollup.cloudOperations++;
    if (e.status === "succeeded") rollup.succeededOperations++;
    if (e.status === "failed") rollup.failedOperations++;
    if (e.status === "blocked") rollup.blockedOperations++;
    if (e.status === "paused") rollup.pausedOperations++;
    if (e.surface === "parent_portal") rollup.parentPortalOperations++;
    if (e.featureId === "crofty_general_help" || e.featureId === "voice_narration") {
      rollup.croftyOperations++;
    }
    if (e.featureId === "voice_narration" || e.capability === "tts") {
      rollup.voiceOperations++;
      rollup.voiceEstimatedCostCents += e.estimatedCostCents;
    }
    if (e.createdAt.startsWith(todayPrefix)) rollup.todayRequestCount++;
    rollup.totalPromptTokens += e.promptTokens ?? 0;
    rollup.totalCompletionTokens += e.completionTokens ?? 0;
    rollup.totalAudioSeconds += e.audioSeconds ?? 0;
    if (e.costSource === "verified_billing") {
      rollup.verifiedBillingCostCents += e.estimatedCostCents;
    } else {
      rollup.estimatedTotalCostCents += e.estimatedCostCents;
    }

    const fBucket = (rollup.byFeature[e.featureId] ||= {
      total: 0,
      local: 0,
      cloud: 0,
      blocked: 0,
      failed: 0,
      costCents: 0,
    });
    fBucket.total++;
    if (e.executionTarget === "local_worker") fBucket.local++;
    if (e.executionTarget === "cloud") fBucket.cloud++;
    if (e.status === "blocked" || e.status === "paused") fBucket.blocked++;
    if (e.status === "failed") fBucket.failed++;
    fBucket.costCents += e.estimatedCostCents;

    const pBucket = (rollup.byProvider[e.providerId] ||= {
      total: 0,
      failed: 0,
      blocked: 0,
      costCents: 0,
      payer: e.payer,
    });
    pBucket.total++;
    if (e.status === "failed") pBucket.failed++;
    if (e.status === "blocked") pBucket.blocked++;
    pBucket.costCents += e.estimatedCostCents;

    const mBucket = (rollup.byModel[e.model] ||= { total: 0, tokens: 0, costCents: 0 });
    mBucket.total++;
    mBucket.tokens += (e.promptTokens ?? 0) + (e.completionTokens ?? 0);
    mBucket.costCents += e.estimatedCostCents;

    const actorKey = `${e.actorUserId ?? "system"}:${e.actorRole}`;
    const aBucket = actorMap.get(actorKey) || {
      actorUserId: e.actorUserId,
      actorRole: e.actorRole,
      total: 0,
    };
    aBucket.total++;
    actorMap.set(actorKey, aBucket);
  }

  rollup.byActor = Array.from(actorMap.values()).sort((a, b) => b.total - a.total);
  return rollup;
}
