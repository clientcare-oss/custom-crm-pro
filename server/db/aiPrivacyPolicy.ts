/**
 * Multi-Tenant AI & Data Privacy Policy Store (`server/db/aiPrivacyPolicy.ts`)
 *
 * Persists organization-scoped AI policies, immutable change history, platform
 * minimum safeguards, monotonic case/user overrides, and staff assistance requests.
 * - Uses Cloudflare D1 / local SQLite in dev/prod and fast O(1) in-memory maps in Vitest.
 * - Keeps the legacy `rre_ai_policy_config` singleton synced for the default platform
 *   organization (`waypoint-advocates`) so existing RRE code & tests remain 100% compatible.
 */
import { TRPCError } from "@trpc/server";
import { queryCloudflareD1, getLocalDbClient } from "../_core/d1Client";
import {
  DEFAULT_PLATFORM_COMPANY_ID,
  DEFAULT_PLATFORM_COMPANY_NAME,
} from "../services/aiPrivacy/orgAuth";
import {
  DEFAULT_PLATFORM_SAFEGUARDS,
  buildDefaultCompanyPolicy,
  computePolicyDiff,
  type CaseOrUserRestriction,
  type CompanyAiPolicy,
  type CompanyOperatingMode,
  type EitherPreference,
  type PlatformSafeguards,
  type PolicyReviewDiff,
} from "../../shared/aiPrivacyPolicy";
import {
  AI_FEATURE_REGISTRY,
  type DataCategoryKey,
  type DataSharingRule,
  type FeatureRouteMode,
} from "../../shared/aiFeatureRegistry";
import { updateRreAiPolicyConfig } from "../services/aiGateway/policyStore";
import type { AiRoutingMode } from "../services/aiGateway/types";

export interface CompanyRecord {
  companyId: string;
  displayName: string;
  slug: string;
  planTier: string;
  status: string;
  createdAt: string;
}

export interface PolicyHistoryEntry {
  id: number;
  companyId: string;
  version: number;
  previousPolicy: CompanyAiPolicy;
  newPolicy: CompanyAiPolicy;
  diffSummary: PolicyReviewDiff;
  expandedExternalExposure: boolean;
  changedByUserId: number | null;
  changedByName: string;
  approvalConfirmed: boolean;
  changeNote: string | null;
  createdAt: string;
}

export interface AssistanceRequestEntry {
  id: number;
  companyId: string;
  userId: number | null;
  userName: string;
  featureId: string;
  reason: string;
  status: "open" | "resolved";
  createdAt: string;
}

const DDL_STATEMENTS: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS ai_companies (
    company_id TEXT PRIMARY KEY,
    display_name TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    plan_tier TEXT NOT NULL DEFAULT 'enterprise',
    status TEXT NOT NULL DEFAULT 'active',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS ai_company_memberships (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id TEXT NOT NULL,
    user_id INTEGER DEFAULT NULL,
    user_open_id TEXT DEFAULT NULL,
    user_email TEXT DEFAULT NULL,
    role TEXT NOT NULL DEFAULT 'staff',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS ai_platform_safeguards (
    id INTEGER PRIMARY KEY,
    enforce_fail_closed_local INTEGER NOT NULL DEFAULT 1,
    disallowed_providers_json TEXT NOT NULL DEFAULT '[]',
    disallowed_features_json TEXT NOT NULL DEFAULT '[]',
    max_retention_days INTEGER NOT NULL DEFAULT 365,
    require_confirmation_for_cloud_expansion INTEGER NOT NULL DEFAULT 1,
    updated_by_user_id INTEGER DEFAULT NULL,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS ai_company_policies (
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
  )`,
  `CREATE TABLE IF NOT EXISTS ai_company_policy_history (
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
  )`,
  `CREATE TABLE IF NOT EXISTS ai_case_policy_overrides (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id TEXT NOT NULL,
    student_contact_id INTEGER DEFAULT NULL,
    user_id INTEGER DEFAULT NULL,
    feature_id TEXT DEFAULT NULL,
    max_allowed_route TEXT NOT NULL DEFAULT 'on_device_only',
    reason TEXT DEFAULT NULL,
    created_by_user_id INTEGER DEFAULT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS ai_assistance_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id TEXT NOT NULL,
    user_id INTEGER DEFAULT NULL,
    user_name TEXT NOT NULL,
    feature_id TEXT NOT NULL,
    reason TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
];

let tablesEnsured = false;

// Fast in-memory stores for Vitest (isolated per companyId)
const memCompanies = new Map<string, CompanyRecord>();
const memPolicies = new Map<string, CompanyAiPolicy>();
const memHistory = new Map<string, PolicyHistoryEntry[]>();
const memOverrides = new Map<string, CaseOrUserRestriction[]>();
const memAssistance = new Map<string, AssistanceRequestEntry[]>();
const memExplicitlySaved = new Set<string>();
let memSafeguards: PlatformSafeguards = { ...DEFAULT_PLATFORM_SAFEGUARDS };
let memSeq = 1;

function useMemoryStore(): boolean {
  return (process.env.NODE_ENV === "test" || Boolean(process.env.VITEST)) && !(globalThis as any).__CF_ENV_DB__;
}

export function hasExplicitSavedCompanyPolicy(companyId: string): boolean {
  if (!useMemoryStore()) return true;
  return memExplicitlySaved.has(companyId);
}

export function resetAiPrivacyPolicyStoreForTests(): void {
  tablesEnsured = false;
  memCompanies.clear();
  memPolicies.clear();
  memHistory.clear();
  memOverrides.clear();
  memAssistance.clear();
  memExplicitlySaved.clear();
  memSafeguards = { ...DEFAULT_PLATFORM_SAFEGUARDS };
  memSeq = 1;
}

export async function execAiPrivacySql(sql: string, params: unknown[] = []): Promise<any[]> {
  const cfDb = (globalThis as any).__CF_ENV_DB__;
  if (cfDb) {
    const res = await cfDb.prepare(sql).bind(...params).all();
    return Array.isArray(res?.results) ? res.results : [];
  }
  const localClient = await getLocalDbClient();
  if (localClient) {
    const res = await localClient.execute({ sql, args: params as any[] });
    return (res.rows as any[]) || [];
  }
  return await queryCloudflareD1(sql, params);
}

export async function ensureAiPrivacyPolicyTables(): Promise<void> {
  if (tablesEnsured) return;
  if (useMemoryStore()) {
    tablesEnsured = true;
    return;
  }
  for (const ddl of DDL_STATEMENTS) {
    await execAiPrivacySql(ddl);
  }
  tablesEnsured = true;
}

function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== "string" || !raw.trim()) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function ensureCompanyExists(
  companyId: string,
  displayName?: string
): Promise<CompanyRecord> {
  const id = companyId.trim() || DEFAULT_PLATFORM_COMPANY_ID;
  const resolvedName =
    displayName?.trim() ||
    (id === DEFAULT_PLATFORM_COMPANY_ID ? DEFAULT_PLATFORM_COMPANY_NAME : id);
  const slug = id.toLowerCase().replace(/[^a-z0-9-]+/g, "-");
  const now = new Date().toISOString();

  if (useMemoryStore()) {
    const existing = memCompanies.get(id);
    if (existing) return existing;
    const rec: CompanyRecord = {
      companyId: id,
      displayName: resolvedName,
      slug,
      planTier: "enterprise",
      status: "active",
      createdAt: now,
    };
    memCompanies.set(id, rec);
    return rec;
  }

  await ensureAiPrivacyPolicyTables();
  const rows = await execAiPrivacySql(
    `SELECT * FROM ai_companies WHERE company_id = ? LIMIT 1`,
    [id]
  );
  if (rows.length > 0) {
    return {
      companyId: String(rows[0].company_id),
      displayName: String(rows[0].display_name),
      slug: String(rows[0].slug),
      planTier: String(rows[0].plan_tier || "enterprise"),
      status: String(rows[0].status || "active"),
      createdAt: String(rows[0].created_at || now),
    };
  }

  await execAiPrivacySql(
    `INSERT OR IGNORE INTO ai_companies (company_id, display_name, slug, plan_tier, status, created_at, updated_at)
     VALUES (?, ?, ?, 'enterprise', 'active', ?, ?)`,
    [id, resolvedName, slug, now, now]
  );

  return {
    companyId: id,
    displayName: resolvedName,
    slug,
    planTier: "enterprise",
    status: "active",
    createdAt: now,
  };
}

export async function listAiCompanies(): Promise<CompanyRecord[]> {
  await ensureCompanyExists(DEFAULT_PLATFORM_COMPANY_ID, DEFAULT_PLATFORM_COMPANY_NAME);
  if (useMemoryStore()) {
    return Array.from(memCompanies.values());
  }
  const rows = await execAiPrivacySql(`SELECT * FROM ai_companies ORDER BY created_at ASC`);
  return rows.map((r) => ({
    companyId: String(r.company_id),
    displayName: String(r.display_name),
    slug: String(r.slug),
    planTier: String(r.plan_tier || "enterprise"),
    status: String(r.status || "active"),
    createdAt: String(r.created_at || ""),
  }));
}

export async function getPlatformSafeguards(): Promise<PlatformSafeguards> {
  if (useMemoryStore()) {
    return {
      ...memSafeguards,
      disallowedProviders: [...memSafeguards.disallowedProviders],
      disallowedFeatures: [...memSafeguards.disallowedFeatures],
    };
  }
  await ensureAiPrivacyPolicyTables();
  const rows = await execAiPrivacySql(`SELECT * FROM ai_platform_safeguards WHERE id = 1 LIMIT 1`);
  if (rows.length === 0) return { ...DEFAULT_PLATFORM_SAFEGUARDS };
  const r = rows[0];
  return {
    enforceFailClosedLocal: Number(r.enforce_fail_closed_local ?? 1) !== 0,
    disallowedProviders: safeJsonParse<string[]>(r.disallowed_providers_json, []),
    disallowedFeatures: safeJsonParse<string[]>(r.disallowed_features_json, []),
    maxRetentionDays: Math.max(7, Number(r.max_retention_days ?? 365)),
    requireConfirmationForCloudExpansion:
      Number(r.require_confirmation_for_cloud_expansion ?? 1) !== 0,
  };
}

export async function updatePlatformSafeguards(
  patch: Partial<PlatformSafeguards>,
  updatedByUserId: number | null
): Promise<PlatformSafeguards> {
  const current = await getPlatformSafeguards();
  const next: PlatformSafeguards = {
    enforceFailClosedLocal: patch.enforceFailClosedLocal ?? current.enforceFailClosedLocal,
    disallowedProviders: patch.disallowedProviders ?? current.disallowedProviders,
    disallowedFeatures: patch.disallowedFeatures ?? current.disallowedFeatures,
    maxRetentionDays: Math.max(7, patch.maxRetentionDays ?? current.maxRetentionDays),
    requireConfirmationForCloudExpansion:
      patch.requireConfirmationForCloudExpansion ?? current.requireConfirmationForCloudExpansion,
  };
  const now = new Date().toISOString();

  if (useMemoryStore()) {
    memSafeguards = next;
    return { ...next };
  }

  await ensureAiPrivacyPolicyTables();
  await execAiPrivacySql(
    `INSERT INTO ai_platform_safeguards (
       id, enforce_fail_closed_local, disallowed_providers_json, disallowed_features_json,
       max_retention_days, require_confirmation_for_cloud_expansion, updated_by_user_id, updated_at
     ) VALUES (1, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       enforce_fail_closed_local = excluded.enforce_fail_closed_local,
       disallowed_providers_json = excluded.disallowed_providers_json,
       disallowed_features_json = excluded.disallowed_features_json,
       max_retention_days = excluded.max_retention_days,
       require_confirmation_for_cloud_expansion = excluded.require_confirmation_for_cloud_expansion,
       updated_by_user_id = excluded.updated_by_user_id,
       updated_at = excluded.updated_at`,
    [
      next.enforceFailClosedLocal ? 1 : 0,
      JSON.stringify(next.disallowedProviders),
      JSON.stringify(next.disallowedFeatures),
      next.maxRetentionDays,
      next.requireConfirmationForCloudExpansion ? 1 : 0,
      updatedByUserId,
      now,
    ]
  );
  return next;
}

function hydratePolicyRow(row: any, company: CompanyRecord): CompanyAiPolicy {
  const base = buildDefaultCompanyPolicy(company.companyId, company.displayName);
  const savedRoutes = safeJsonParse<Record<string, FeatureRouteMode>>(row.feature_routes_json, {});
  const savedData = safeJsonParse<
    Record<string, Partial<Record<DataCategoryKey, DataSharingRule>>>
  >(row.feature_data_rules_json, {});
  const savedBudget = safeJsonParse<Partial<CompanyAiPolicy["budgetConfig"]>>(
    row.budget_config_json,
    {}
  );

  const mergedRoutes: Record<string, FeatureRouteMode> = { ...base.featureRoutes };
  for (const feat of AI_FEATURE_REGISTRY) {
    const candidate = savedRoutes[feat.featureId];
    if (candidate && feat.supportedModes.includes(candidate)) {
      mergedRoutes[feat.featureId] = candidate;
    }
  }

  const mergedData: CompanyAiPolicy["featureDataRules"] = { ...base.featureDataRules };
  for (const feat of AI_FEATURE_REGISTRY) {
    mergedData[feat.featureId] = {
      ...(base.featureDataRules[feat.featureId] || {}),
      ...(savedData[feat.featureId] || {}),
    };
  }

  const opMode: CompanyOperatingMode =
    row.operating_mode === "on_device_only" ||
    row.operating_mode === "cloud_ai" ||
    row.operating_mode === "choose_by_feature"
      ? row.operating_mode
      : base.operatingMode;

  const eitherPref: EitherPreference =
    row.either_preference === "prefer_local" ||
    row.either_preference === "prefer_cloud" ||
    row.either_preference === "ask_before_switch"
      ? row.either_preference
      : "prefer_local";

  return {
    companyId: company.companyId,
    companyName: company.displayName,
    version: Math.max(1, Number(row.version ?? 1)),
    operatingMode: opMode,
    aiEnabled: Number(row.ai_enabled ?? 1) !== 0,
    emergencyPaused: Number(row.emergency_paused ?? 0) !== 0,
    emergencyPausedAt: row.emergency_paused_at ? String(row.emergency_paused_at) : null,
    emergencyPausedBy: row.emergency_paused_by ? String(row.emergency_paused_by) : null,
    emergencyPauseReason: row.emergency_pause_reason ? String(row.emergency_pause_reason) : null,
    strictFullyLocalSyncBlock: Number(row.strict_fully_local_sync_block ?? 0) !== 0,
    storageResidencyMode:
      row.storage_residency_mode === "offline_local_storage_future"
        ? "offline_local_storage_future"
        : "hosted_cloud_storage",
    eitherPreference: eitherPref,
    allowAutomaticCloudFallback: Number(row.allow_automatic_cloud_fallback ?? 0) !== 0,
    featureRoutes: mergedRoutes,
    featureDataRules: mergedData,
    retentionDays: Math.max(1, Number(row.retention_days ?? 90)),
    retentionPolicyMode:
      row.retention_policy_mode === "zero_retention_preferred" ||
      row.retention_policy_mode === "standard_archive"
        ? row.retention_policy_mode
        : "minimize_and_purge",
    budgetConfig: {
      ...base.budgetConfig,
      ...savedBudget,
      perFeatureMonthlyLimitCents: {
        ...(savedBudget.perFeatureMonthlyLimitCents || {}),
      },
      perProviderMonthlyLimitCents: {
        ...(savedBudget.perProviderMonthlyLimitCents || {}),
      },
    },
    updatedByUserId: row.updated_by_user_id != null ? Number(row.updated_by_user_id) : null,
    updatedByName: row.updated_by_name ? String(row.updated_by_name) : "System Default",
    updatedAt: String(row.updated_at || base.updatedAt),
  };
}

export async function getCompanyAiPolicy(companyId: string): Promise<CompanyAiPolicy> {
  const company = await ensureCompanyExists(companyId);

  if (useMemoryStore()) {
    const existing = memPolicies.get(company.companyId);
    if (existing) return structuredClone(existing);
    const fresh = buildDefaultCompanyPolicy(company.companyId, company.displayName);
    memPolicies.set(company.companyId, fresh);
    return structuredClone(fresh);
  }

  await ensureAiPrivacyPolicyTables();
  const rows = await execAiPrivacySql(
    `SELECT * FROM ai_company_policies WHERE company_id = ? LIMIT 1`,
    [company.companyId]
  );
  if (rows.length === 0) {
    const fresh = buildDefaultCompanyPolicy(company.companyId, company.displayName);
    await persistPolicyRow(fresh);
    return fresh;
  }
  return hydratePolicyRow(rows[0], company);
}

async function persistPolicyRow(policy: CompanyAiPolicy): Promise<void> {
  if (useMemoryStore()) {
    memPolicies.set(policy.companyId, structuredClone(policy));
    return;
  }
  await ensureAiPrivacyPolicyTables();
  await execAiPrivacySql(
    `INSERT INTO ai_company_policies (
      company_id, version, operating_mode, ai_enabled, emergency_paused,
      emergency_paused_at, emergency_paused_by, emergency_pause_reason,
      strict_fully_local_sync_block, storage_residency_mode,
      either_preference, allow_automatic_cloud_fallback,
      feature_routes_json, feature_data_rules_json,
      retention_days, retention_policy_mode, budget_config_json,
      updated_by_user_id, updated_by_name, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(company_id) DO UPDATE SET
      version = excluded.version,
      operating_mode = excluded.operating_mode,
      ai_enabled = excluded.ai_enabled,
      emergency_paused = excluded.emergency_paused,
      emergency_paused_at = excluded.emergency_paused_at,
      emergency_paused_by = excluded.emergency_paused_by,
      emergency_pause_reason = excluded.emergency_pause_reason,
      strict_fully_local_sync_block = excluded.strict_fully_local_sync_block,
      storage_residency_mode = excluded.storage_residency_mode,
      either_preference = excluded.either_preference,
      allow_automatic_cloud_fallback = excluded.allow_automatic_cloud_fallback,
      feature_routes_json = excluded.feature_routes_json,
      feature_data_rules_json = excluded.feature_data_rules_json,
      retention_days = excluded.retention_days,
      retention_policy_mode = excluded.retention_policy_mode,
      budget_config_json = excluded.budget_config_json,
      updated_by_user_id = excluded.updated_by_user_id,
      updated_by_name = excluded.updated_by_name,
      updated_at = excluded.updated_at`,
    [
      policy.companyId,
      policy.version,
      policy.operatingMode,
      policy.aiEnabled ? 1 : 0,
      policy.emergencyPaused ? 1 : 0,
      policy.emergencyPausedAt,
      policy.emergencyPausedBy,
      policy.emergencyPauseReason,
      policy.strictFullyLocalSyncBlock ? 1 : 0,
      policy.storageResidencyMode,
      policy.eitherPreference,
      policy.allowAutomaticCloudFallback ? 1 : 0,
      JSON.stringify(policy.featureRoutes),
      JSON.stringify(policy.featureDataRules),
      policy.retentionDays,
      policy.retentionPolicyMode,
      JSON.stringify(policy.budgetConfig),
      policy.updatedByUserId,
      policy.updatedByName,
      policy.updatedAt,
    ]
  );
}

async function syncLegacyRreSingletonIfDefaultCompany(policy: CompanyAiPolicy): Promise<void> {
  if (policy.companyId !== DEFAULT_PLATFORM_COMPANY_ID) return;
  const rreRoute = policy.featureRoutes["records_review"] ?? "on_device_only";
  let legacyMode: AiRoutingMode = "cloud_approved";
  if (
    !policy.aiEnabled ||
    policy.emergencyPaused ||
    policy.operatingMode === "on_device_only" ||
    (policy.operatingMode === "choose_by_feature" && rreRoute === "on_device_only")
  ) {
    legacyMode = "local_only_ai";
  } else if (policy.operatingMode === "choose_by_feature" && rreRoute === "either") {
    legacyMode = "controlled_hybrid";
  }
  await updateRreAiPolicyConfig({
    aiRoutingMode: legacyMode,
    storageResidencyMode: policy.storageResidencyMode,
    failClosedOnLocalUnavailable: !policy.allowAutomaticCloudFallback,
    updatedByUserId: policy.updatedByUserId,
  });
}

export interface SaveCompanyPolicyInput {
  companyId: string;
  expectedVersion: number;
  operatingMode: CompanyOperatingMode;
  aiEnabled: boolean;
  emergencyPaused: boolean;
  emergencyPauseReason?: string | null;
  strictFullyLocalSyncBlock: boolean;
  storageResidencyMode: CompanyAiPolicy["storageResidencyMode"];
  eitherPreference: EitherPreference;
  allowAutomaticCloudFallback: boolean;
  featureRoutes: Record<string, FeatureRouteMode>;
  featureDataRules: CompanyAiPolicy["featureDataRules"];
  retentionDays: number;
  retentionPolicyMode: CompanyAiPolicy["retentionPolicyMode"];
  budgetConfig: CompanyAiPolicy["budgetConfig"];
  confirmExternalExposureExpansion?: boolean;
  changeNote?: string | null;
  actorUserId: number | null;
  actorName: string;
  queuedJobsCount?: number;
  localWorkerOnline?: boolean;
}

export async function saveCompanyAiPolicyAtomic(input: SaveCompanyPolicyInput): Promise<{
  policy: CompanyAiPolicy;
  diff: PolicyReviewDiff;
  historyEntry: PolicyHistoryEntry;
}> {
  const current = await getCompanyAiPolicy(input.companyId);
  const safeguards = await getPlatformSafeguards();

  // Optimistic concurrency protection against simultaneous conflicting admin edits
  if (input.expectedVersion !== current.version) {
    throw new TRPCError({
      code: "CONFLICT",
      message: `Policy version conflict: expected v${input.expectedVersion}, but company policy is already at v${current.version}. Reload before saving.`,
    });
  }

  const now = new Date().toISOString();
  const clampedRetention = Math.min(
    Math.max(1, input.retentionDays),
    safeguards.maxRetentionDays
  );

  // Merge routes safely — reject unknown feature IDs silently or validate registered set
  const nextRoutes: Record<string, FeatureRouteMode> = { ...current.featureRoutes };
  for (const feat of AI_FEATURE_REGISTRY) {
    const requested = input.featureRoutes[feat.featureId];
    if (requested && feat.supportedModes.includes(requested)) {
      nextRoutes[feat.featureId] = requested;
    }
  }

  const nextPolicy: CompanyAiPolicy = {
    companyId: current.companyId,
    companyName: current.companyName,
    version: current.version + 1,
    operatingMode: input.operatingMode,
    aiEnabled: input.aiEnabled,
    emergencyPaused: input.emergencyPaused,
    emergencyPausedAt: input.emergencyPaused
      ? current.emergencyPausedAt || now
      : null,
    emergencyPausedBy: input.emergencyPaused
      ? current.emergencyPausedBy || input.actorName
      : null,
    emergencyPauseReason: input.emergencyPaused
      ? input.emergencyPauseReason || current.emergencyPauseReason || "Administrator emergency pause"
      : null,
    strictFullyLocalSyncBlock: input.strictFullyLocalSyncBlock,
    storageResidencyMode: input.storageResidencyMode,
    eitherPreference: input.eitherPreference,
    allowAutomaticCloudFallback:
      input.operatingMode === "on_device_only" ? false : input.allowAutomaticCloudFallback,
    featureRoutes: nextRoutes,
    featureDataRules: {
      ...current.featureDataRules,
      ...input.featureDataRules,
    },
    retentionDays: clampedRetention,
    retentionPolicyMode: input.retentionPolicyMode,
    budgetConfig: {
      ...current.budgetConfig,
      ...input.budgetConfig,
    },
    updatedByUserId: input.actorUserId,
    updatedByName: input.actorName,
    updatedAt: now,
  };

  const diff = computePolicyDiff(
    current,
    nextPolicy,
    input.queuedJobsCount ?? 0,
    input.localWorkerOnline ?? true
  );

  if (
    diff.increasesExternalExposure &&
    safeguards.requireConfirmationForCloudExpansion &&
    !input.confirmExternalExposureExpansion
  ) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message:
        "EXPLICIT_PRIVACY_CONFIRMATION_REQUIRED: This change expands external data exposure and requires explicit administrator confirmation.",
    });
  }

  await persistPolicyRow(nextPolicy);
  if (useMemoryStore()) {
    memExplicitlySaved.add(current.companyId);
  }
  await syncLegacyRreSingletonIfDefaultCompany(nextPolicy);

  const historyEntry: PolicyHistoryEntry = {
    id: memSeq++,
    companyId: current.companyId,
    version: nextPolicy.version,
    previousPolicy: current,
    newPolicy: nextPolicy,
    diffSummary: diff,
    expandedExternalExposure: diff.increasesExternalExposure,
    changedByUserId: input.actorUserId,
    changedByName: input.actorName,
    approvalConfirmed: Boolean(input.confirmExternalExposureExpansion),
    changeNote: input.changeNote?.trim() || null,
    createdAt: now,
  };

  if (useMemoryStore()) {
    const arr = memHistory.get(current.companyId) || [];
    arr.unshift(historyEntry);
    memHistory.set(current.companyId, arr);
  } else {
    await execAiPrivacySql(
      `INSERT INTO ai_company_policy_history (
        company_id, version, previous_policy_json, new_policy_json, diff_summary_json,
        expanded_external_exposure, changed_by_user_id, changed_by_name,
        approval_confirmed, change_note, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        current.companyId,
        nextPolicy.version,
        JSON.stringify(current),
        JSON.stringify(nextPolicy),
        JSON.stringify(diff),
        diff.increasesExternalExposure ? 1 : 0,
        input.actorUserId,
        input.actorName,
        input.confirmExternalExposureExpansion ? 1 : 0,
        historyEntry.changeNote,
        now,
      ]
    );
  }

  return { policy: nextPolicy, diff, historyEntry };
}

export async function listCompanyPolicyHistory(
  companyId: string,
  limit = 40
): Promise<PolicyHistoryEntry[]> {
  if (useMemoryStore()) {
    return (memHistory.get(companyId) || []).slice(0, limit).map((e) => structuredClone(e));
  }
  await ensureAiPrivacyPolicyTables();
  const rows = await execAiPrivacySql(
    `SELECT * FROM ai_company_policy_history WHERE company_id = ? ORDER BY version DESC LIMIT ?`,
    [companyId, limit]
  );
  return rows.map((r) => ({
    id: Number(r.id),
    companyId: String(r.company_id),
    version: Number(r.version),
    previousPolicy: safeJsonParse<CompanyAiPolicy>(
      r.previous_policy_json,
      buildDefaultCompanyPolicy(companyId, companyId)
    ),
    newPolicy: safeJsonParse<CompanyAiPolicy>(
      r.new_policy_json,
      buildDefaultCompanyPolicy(companyId, companyId)
    ),
    diffSummary: safeJsonParse<PolicyReviewDiff>(r.diff_summary_json, {
      operatingModeChanged: false,
      aiEnabledChanged: false,
      emergencyPausedChanged: false,
      fallbackChanged: false,
      strictLocalSyncChanged: false,
      affectedFeatures: [],
      newlyAuthorizedDestinations: [],
      newlyPermittedDataCategories: [],
      capabilitiesBecomingUnavailable: [],
      queuedJobsAffectedCount: 0,
      increasesExternalExposure: false,
      requiresExplicitConfirmation: false,
      estimatedMonthlyDeltaCents: 0,
      hasAnyChange: false,
    }),
    expandedExternalExposure: Number(r.expanded_external_exposure ?? 0) !== 0,
    changedByUserId: r.changed_by_user_id != null ? Number(r.changed_by_user_id) : null,
    changedByName: String(r.changed_by_name || "Admin"),
    approvalConfirmed: Number(r.approval_confirmed ?? 0) !== 0,
    changeNote: r.change_note ? String(r.change_note) : null,
    createdAt: String(r.created_at || ""),
  }));
}

export async function listCaseOrUserRestrictions(
  companyId: string,
  filter?: { studentContactId?: number | null; userId?: number | null }
): Promise<CaseOrUserRestriction[]> {
  if (useMemoryStore()) {
    const all = memOverrides.get(companyId) || [];
    return all.filter((r) => {
      if (filter?.studentContactId != null && r.studentContactId != null && r.studentContactId !== filter.studentContactId) {
        return false;
      }
      if (filter?.userId != null && r.userId != null && r.userId !== filter.userId) {
        return false;
      }
      return true;
    });
  }
  await ensureAiPrivacyPolicyTables();
  const rows = await execAiPrivacySql(
    `SELECT * FROM ai_case_policy_overrides WHERE company_id = ? ORDER BY id DESC`,
    [companyId]
  );
  return rows
    .map((r) => ({
      id: Number(r.id),
      companyId: String(r.company_id),
      studentContactId: r.student_contact_id != null ? Number(r.student_contact_id) : null,
      userId: r.user_id != null ? Number(r.user_id) : null,
      featureId: r.feature_id ? String(r.feature_id) : null,
      maxAllowedRoute: (r.max_allowed_route === "off" ? "off" : "on_device_only") as
        | "off"
        | "on_device_only",
      reason: r.reason ? String(r.reason) : null,
    }))
    .filter((r) => {
      if (filter?.studentContactId != null && r.studentContactId != null && r.studentContactId !== filter.studentContactId) {
        return false;
      }
      if (filter?.userId != null && r.userId != null && r.userId !== filter.userId) {
        return false;
      }
      return true;
    });
}

export async function addCaseOrUserRestriction(input: {
  companyId: string;
  studentContactId?: number | null;
  userId?: number | null;
  featureId?: string | null;
  maxAllowedRoute: "off" | "on_device_only";
  reason?: string | null;
  createdByUserId: number | null;
}): Promise<CaseOrUserRestriction> {
  const now = new Date().toISOString();
  if (useMemoryStore()) {
    const entry: CaseOrUserRestriction = {
      id: memSeq++,
      companyId: input.companyId,
      studentContactId: input.studentContactId ?? null,
      userId: input.userId ?? null,
      featureId: input.featureId ?? null,
      maxAllowedRoute: input.maxAllowedRoute,
      reason: input.reason ?? null,
    };
    const arr = memOverrides.get(input.companyId) || [];
    arr.push(entry);
    memOverrides.set(input.companyId, arr);
    return entry;
  }
  await ensureAiPrivacyPolicyTables();
  await execAiPrivacySql(
    `INSERT INTO ai_case_policy_overrides (
      company_id, student_contact_id, user_id, feature_id, max_allowed_route,
      reason, created_by_user_id, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.companyId,
      input.studentContactId ?? null,
      input.userId ?? null,
      input.featureId ?? null,
      input.maxAllowedRoute,
      input.reason ?? null,
      input.createdByUserId,
      now,
    ]
  );
  const rows = await execAiPrivacySql(
    `SELECT * FROM ai_case_policy_overrides WHERE company_id = ? ORDER BY id DESC LIMIT 1`,
    [input.companyId]
  );
  const r = rows[0];
  return {
    id: Number(r.id),
    companyId: String(r.company_id),
    studentContactId: r.student_contact_id != null ? Number(r.student_contact_id) : null,
    userId: r.user_id != null ? Number(r.user_id) : null,
    featureId: r.feature_id ? String(r.feature_id) : null,
    maxAllowedRoute: r.max_allowed_route === "off" ? "off" : "on_device_only",
    reason: r.reason ? String(r.reason) : null,
  };
}

export async function createAssistanceRequest(input: {
  companyId: string;
  userId: number | null;
  userName: string;
  featureId: string;
  reason: string;
}): Promise<AssistanceRequestEntry> {
  const now = new Date().toISOString();
  if (useMemoryStore()) {
    const entry: AssistanceRequestEntry = {
      id: memSeq++,
      companyId: input.companyId,
      userId: input.userId,
      userName: input.userName,
      featureId: input.featureId,
      reason: input.reason,
      status: "open",
      createdAt: now,
    };
    const arr = memAssistance.get(input.companyId) || [];
    arr.unshift(entry);
    memAssistance.set(input.companyId, arr);
    return entry;
  }
  await ensureAiPrivacyPolicyTables();
  await execAiPrivacySql(
    `INSERT INTO ai_assistance_requests (company_id, user_id, user_name, feature_id, reason, status, created_at)
     VALUES (?, ?, ?, ?, ?, 'open', ?)`,
    [input.companyId, input.userId, input.userName, input.featureId, input.reason, now]
  );
  return {
    id: Date.now(),
    companyId: input.companyId,
    userId: input.userId,
    userName: input.userName,
    featureId: input.featureId,
    reason: input.reason,
    status: "open",
    createdAt: now,
  };
}

export async function listAssistanceRequests(companyId: string): Promise<AssistanceRequestEntry[]> {
  if (useMemoryStore()) {
    return [...(memAssistance.get(companyId) || [])];
  }
  await ensureAiPrivacyPolicyTables();
  const rows = await execAiPrivacySql(
    `SELECT * FROM ai_assistance_requests WHERE company_id = ? ORDER BY id DESC LIMIT 50`,
    [companyId]
  );
  return rows.map((r) => ({
    id: Number(r.id),
    companyId: String(r.company_id),
    userId: r.user_id != null ? Number(r.user_id) : null,
    userName: String(r.user_name || "Staff"),
    featureId: String(r.feature_id),
    reason: String(r.reason),
    status: r.status === "resolved" ? "resolved" : "open",
    createdAt: String(r.created_at || ""),
  }));
}

export async function deleteCaseOrUserRestriction(
  companyId: string,
  restrictionId: number
): Promise<boolean> {
  if (useMemoryStore()) {
    const arr = memOverrides.get(companyId) || [];
    const next = arr.filter((r) => r.id !== restrictionId);
    memOverrides.set(companyId, next);
    return next.length !== arr.length;
  }
  await ensureAiPrivacyPolicyTables();
  await execAiPrivacySql(
    `DELETE FROM ai_case_policy_overrides WHERE id = ? AND company_id = ?`,
    [restrictionId, companyId]
  );
  return true;
}

export async function restoreCompanyPolicyVersion(input: {
  companyId: string;
  targetVersion: number;
  expectedVersion: number;
  confirmExternalExposureExpansion?: boolean;
  actorUserId: number | null;
  actorName: string;
  queuedJobsCount?: number;
  localWorkerOnline?: boolean;
}): Promise<{
  policy: CompanyAiPolicy;
  diff: PolicyReviewDiff;
  historyEntry: PolicyHistoryEntry;
}> {
  const history = await listCompanyPolicyHistory(input.companyId, 100);
  const targetEntry = history.find((h) => h.version === input.targetVersion);
  if (!targetEntry) {
    // Allow restoring v1 initial baseline from the earliest previousPolicy
    const oldest = history[history.length - 1];
    if (oldest && oldest.previousPolicy.version === input.targetVersion) {
      const snap = oldest.previousPolicy;
      return saveCompanyAiPolicyAtomic({
        companyId: input.companyId,
        expectedVersion: input.expectedVersion,
        operatingMode: snap.operatingMode,
        aiEnabled: snap.aiEnabled,
        emergencyPaused: snap.emergencyPaused,
        emergencyPauseReason: snap.emergencyPauseReason,
        strictFullyLocalSyncBlock: snap.strictFullyLocalSyncBlock,
        storageResidencyMode: snap.storageResidencyMode,
        eitherPreference: snap.eitherPreference,
        allowAutomaticCloudFallback: snap.allowAutomaticCloudFallback,
        featureRoutes: snap.featureRoutes,
        featureDataRules: snap.featureDataRules,
        retentionDays: snap.retentionDays,
        retentionPolicyMode: snap.retentionPolicyMode,
        budgetConfig: snap.budgetConfig,
        confirmExternalExposureExpansion: input.confirmExternalExposureExpansion,
        changeNote: `Restored policy baseline v${input.targetVersion}`,
        actorUserId: input.actorUserId,
        actorName: input.actorName,
        queuedJobsCount: input.queuedJobsCount,
        localWorkerOnline: input.localWorkerOnline,
      });
    }
    throw new TRPCError({
      code: "NOT_FOUND",
      message: `Policy version v${input.targetVersion} was not found in company history.`,
    });
  }

  const snap = targetEntry.newPolicy;
  return saveCompanyAiPolicyAtomic({
    companyId: input.companyId,
    expectedVersion: input.expectedVersion,
    operatingMode: snap.operatingMode,
    aiEnabled: snap.aiEnabled,
    emergencyPaused: snap.emergencyPaused,
    emergencyPauseReason: snap.emergencyPauseReason,
    strictFullyLocalSyncBlock: snap.strictFullyLocalSyncBlock,
    storageResidencyMode: snap.storageResidencyMode,
    eitherPreference: snap.eitherPreference,
    allowAutomaticCloudFallback: snap.allowAutomaticCloudFallback,
    featureRoutes: snap.featureRoutes,
    featureDataRules: snap.featureDataRules,
    retentionDays: snap.retentionDays,
    retentionPolicyMode: snap.retentionPolicyMode,
    budgetConfig: snap.budgetConfig,
    confirmExternalExposureExpansion: input.confirmExternalExposureExpansion,
    changeNote: `Restored policy from v${input.targetVersion}`,
    actorUserId: input.actorUserId,
    actorName: input.actorName,
    queuedJobsCount: input.queuedJobsCount,
    localWorkerOnline: input.localWorkerOnline,
  });
}
