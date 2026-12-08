/**
 * RRE AI Policy Store — Scope A (AI Inference) vs Scope B (Storage Residency)
 *
 * Persists `rre_ai_policy_config` in Cloudflare D1 / SQLite (with fast O(1) in-memory
 * store in Vitest) and enforces fail-closed cloud-blocking across all 6 AI surfaces.
 */
import { queryCloudflareD1, getLocalDbClient } from "../../_core/d1Client";
import {
  AiGatewayError,
  type AdminAiPolicyView,
  type AiCapability,
  type AiExecutionTarget,
  type AiRoutingMode,
  type CapabilityRoutingMap,
  type RreAiPolicyConfig,
  type StorageResidencyMode,
} from "./types";

const POLICY_DDL = `CREATE TABLE IF NOT EXISTS rre_ai_policy_config (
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
  updated_at TEXT NOT NULL
)`;

export const DEFAULT_CAPABILITY_ROUTING: CapabilityRoutingMap = {
  ocr: "cloud",
  embeddings: "cloud",
  extraction: "cloud",
  inference: "cloud",
  document_analysis: "cloud",
  telemetry: "internal_non_pii_only",
};

function makeDefaultPolicyConfig(): RreAiPolicyConfig {
  return {
    id: 1,
    aiRoutingMode: "cloud_approved",
    storageResidencyMode: "hosted_cloud_storage",
    failClosedOnLocalUnavailable: true,
    capabilityRouting: { ...DEFAULT_CAPABILITY_ROUTING },
    localWorkerLeaseTtlSec: 120,
    localWorkerUnavailableTimeoutSec: 600,
    autoPrepareBlueprintEnabled: true,
    autoPrepareBlueprintLeadHours: 72,
    updatedByUserId: null,
    updatedAt: new Date(0).toISOString(),
  };
}

let policyTableEnsured = false;
let memPolicyConfig: RreAiPolicyConfig = makeDefaultPolicyConfig();

function isVitestRuntime(): boolean {
  return process.env.NODE_ENV === "test" || Boolean(process.env.VITEST);
}

export function resetRreAiPolicyStoreForTests(): void {
  policyTableEnsured = false;
  memPolicyConfig = makeDefaultPolicyConfig();
}

async function execPolicySql(sql: string, params: unknown[] = []): Promise<any[]> {
  const cfDb = (globalThis as any).__CF_ENV_DB__;
  if (cfDb) {
    const stmt = cfDb.prepare(sql).bind(...params);
    const res = await stmt.all();
    return Array.isArray(res?.results) ? res.results : [];
  }
  const localClient = await getLocalDbClient();
  if (localClient) {
    const res = await localClient.execute({ sql, args: params as any[] });
    return (res.rows as any[]) || [];
  }
  return await queryCloudflareD1(sql, params);
}

async function ensurePolicyTable(): Promise<void> {
  if (policyTableEnsured) return;
  if (isVitestRuntime() && !(globalThis as any).__CF_ENV_DB__) {
    policyTableEnsured = true;
    return;
  }
  await execPolicySql(POLICY_DDL);
  policyTableEnsured = true;
}

function normalizeCapabilityRouting(
  raw: Partial<CapabilityRoutingMap> | string | null | undefined,
  mode: AiRoutingMode
): CapabilityRoutingMap {
  let parsed: Record<string, unknown> = {};
  if (typeof raw === "string") {
    try {
      const maybe = JSON.parse(raw);
      if (maybe && typeof maybe === "object") parsed = maybe as Record<string, unknown>;
    } catch {}
  } else if (raw && typeof raw === "object") {
    parsed = raw as Record<string, unknown>;
  }

  const pick = (key: keyof Omit<CapabilityRoutingMap, "telemetry">): AiExecutionTarget => {
    if (mode === "local_only_ai") return "local_worker";
    if (mode === "cloud_approved") return "cloud";
    const val = parsed[key];
    return val === "cloud" || val === "local_worker" ? val : "local_worker";
  };

  return {
    ocr: pick("ocr"),
    embeddings: pick("embeddings"),
    extraction: pick("extraction"),
    inference: pick("inference"),
    document_analysis: pick("document_analysis"),
    telemetry: "internal_non_pii_only",
  };
}

function mapPolicyRow(row: any): RreAiPolicyConfig {
  const mode: AiRoutingMode =
    row.ai_routing_mode === "local_only_ai" ||
    row.ai_routing_mode === "controlled_hybrid" ||
    row.ai_routing_mode === "cloud_approved"
      ? row.ai_routing_mode
      : "cloud_approved";

  const storageMode: StorageResidencyMode =
    row.storage_residency_mode === "offline_local_storage_future"
      ? "offline_local_storage_future"
      : "hosted_cloud_storage";

  const failClosed =
    mode === "local_only_ai" ? true : Number(row.fail_closed_local_only ?? 1) !== 0;

  return {
    id: Number(row.id ?? 1),
    aiRoutingMode: mode,
    storageResidencyMode: storageMode,
    failClosedOnLocalUnavailable: failClosed,
    capabilityRouting: normalizeCapabilityRouting(row.hybrid_capability_map_json, mode),
    localWorkerLeaseTtlSec: Math.max(
      30,
      Number(row.local_worker_lease_ttl_sec ?? 120)
    ),
    localWorkerUnavailableTimeoutSec: Math.max(
      30,
      Number(row.local_worker_unavailable_timeout_sec ?? 600)
    ),
    autoPrepareBlueprintEnabled: Number(row.blueprint_safety_net_enabled ?? 1) !== 0,
    autoPrepareBlueprintLeadHours: Math.max(
      1,
      Number(row.blueprint_safety_net_lead_hours ?? 72)
    ),
    updatedByUserId:
      row.updated_by_user_id != null ? Number(row.updated_by_user_id) : null,
    updatedAt: String(row.updated_at || new Date().toISOString()),
  };
}

/** Returns the active RRE AI policy configuration. Fast O(1) in Vitest. */
export async function getRreAiPolicyConfig(): Promise<RreAiPolicyConfig> {
  if (isVitestRuntime() && !(globalThis as any).__CF_ENV_DB__) {
    return {
      ...memPolicyConfig,
      capabilityRouting: { ...memPolicyConfig.capabilityRouting },
    };
  }

  try {
    await ensurePolicyTable();
    const rows = await execPolicySql(
      `SELECT * FROM rre_ai_policy_config ORDER BY id ASC LIMIT 1`
    );
    if (rows.length === 0) {
      return makeDefaultPolicyConfig();
    }
    return mapPolicyRow(rows[0]);
  } catch (err) {
    // Safety rule: if the environment explicitly pinned local_only_ai via env var, never fall open to cloud!
    if (process.env.RRE_AI_ROUTING_MODE === "local_only_ai") {
      return {
        ...makeDefaultPolicyConfig(),
        aiRoutingMode: "local_only_ai",
        failClosedOnLocalUnavailable: true,
        capabilityRouting: normalizeCapabilityRouting(null, "local_only_ai"),
      };
    }
    console.warn("[RreAiPolicyStore] Fallback to default policy config:", err);
    return makeDefaultPolicyConfig();
  }
}

export interface UpdateRreAiPolicyInput {
  aiRoutingMode?: AiRoutingMode;
  storageResidencyMode?: StorageResidencyMode;
  failClosedOnLocalUnavailable?: boolean;
  capabilityRouting?: Partial<Omit<CapabilityRoutingMap, "telemetry">>;
  localWorkerLeaseTtlSec?: number;
  localWorkerUnavailableTimeoutSec?: number;
  autoPrepareBlueprintEnabled?: boolean;
  autoPrepareBlueprintLeadHours?: number;
  updatedByUserId?: number | null;
}

/** Updates the active RRE AI policy configuration (admin-only at router layer). */
export async function updateRreAiPolicyConfig(
  input: UpdateRreAiPolicyInput
): Promise<RreAiPolicyConfig> {
  const current = await getRreAiPolicyConfig();
  const nextMode: AiRoutingMode = input.aiRoutingMode ?? current.aiRoutingMode;
  const nextStorage: StorageResidencyMode =
    input.storageResidencyMode ?? current.storageResidencyMode;

  // Hard invariant: local_only_ai ALWAYS forces failClosedOnLocalUnavailable = true
  const nextFailClosed =
    nextMode === "local_only_ai"
      ? true
      : input.failClosedOnLocalUnavailable ?? current.failClosedOnLocalUnavailable;

  const mergedRawRouting: Partial<CapabilityRoutingMap> = {
    ...current.capabilityRouting,
    ...(input.capabilityRouting ?? {}),
  };
  const nextRouting = normalizeCapabilityRouting(mergedRawRouting, nextMode);
  const nowIso = new Date().toISOString();

  const updated: RreAiPolicyConfig = {
    id: 1,
    aiRoutingMode: nextMode,
    storageResidencyMode: nextStorage,
    failClosedOnLocalUnavailable: nextFailClosed,
    capabilityRouting: nextRouting,
    localWorkerLeaseTtlSec: Math.max(
      30,
      input.localWorkerLeaseTtlSec ?? current.localWorkerLeaseTtlSec
    ),
    localWorkerUnavailableTimeoutSec: Math.max(
      30,
      input.localWorkerUnavailableTimeoutSec ?? current.localWorkerUnavailableTimeoutSec
    ),
    autoPrepareBlueprintEnabled:
      input.autoPrepareBlueprintEnabled ?? current.autoPrepareBlueprintEnabled,
    autoPrepareBlueprintLeadHours: Math.max(
      1,
      input.autoPrepareBlueprintLeadHours ?? current.autoPrepareBlueprintLeadHours
    ),
    updatedByUserId: input.updatedByUserId ?? current.updatedByUserId,
    updatedAt: nowIso,
  };

  if (isVitestRuntime() && !(globalThis as any).__CF_ENV_DB__) {
    memPolicyConfig = {
      ...updated,
      capabilityRouting: { ...updated.capabilityRouting },
    };
    return {
      ...memPolicyConfig,
      capabilityRouting: { ...memPolicyConfig.capabilityRouting },
    };
  }

  await ensurePolicyTable();
  await execPolicySql(
    `INSERT INTO rre_ai_policy_config (
      id, ai_routing_mode, hybrid_capability_map_json, fail_closed_local_only,
      local_worker_lease_ttl_sec, local_worker_unavailable_timeout_sec,
      storage_residency_mode, blueprint_safety_net_enabled, blueprint_safety_net_lead_hours,
      updated_by_user_id, updated_at
    ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      ai_routing_mode = excluded.ai_routing_mode,
      hybrid_capability_map_json = excluded.hybrid_capability_map_json,
      fail_closed_local_only = excluded.fail_closed_local_only,
      local_worker_lease_ttl_sec = excluded.local_worker_lease_ttl_sec,
      local_worker_unavailable_timeout_sec = excluded.local_worker_unavailable_timeout_sec,
      storage_residency_mode = excluded.storage_residency_mode,
      blueprint_safety_net_enabled = excluded.blueprint_safety_net_enabled,
      blueprint_safety_net_lead_hours = excluded.blueprint_safety_net_lead_hours,
      updated_by_user_id = excluded.updated_by_user_id,
      updated_at = excluded.updated_at`,
    [
      updated.aiRoutingMode,
      JSON.stringify(updated.capabilityRouting),
      updated.failClosedOnLocalUnavailable ? 1 : 0,
      updated.localWorkerLeaseTtlSec,
      updated.localWorkerUnavailableTimeoutSec,
      updated.storageResidencyMode,
      updated.autoPrepareBlueprintEnabled ? 1 : 0,
      updated.autoPrepareBlueprintLeadHours,
      updated.updatedByUserId,
      updated.updatedAt,
    ]
  );

  return updated;
}

/**
 * Resolves the authorized execution target for any AI capability under active policy.
 * - `telemetry` NEVER routes to external cloud AI.
 * - `local_only_ai` ALWAYS forces `"local_worker"` for all 5 AI processing capabilities.
 */
export function resolveExecutionTargetForCapability(
  capability: AiCapability,
  config: RreAiPolicyConfig
): AiExecutionTarget | "internal_non_pii_only" {
  if (capability === "telemetry") {
    return "internal_non_pii_only";
  }

  // Env-level hard lock takes precedence if explicitly enabled
  if (process.env.RRE_AI_ROUTING_MODE === "local_only_ai") {
    return "local_worker";
  }

  if (config.aiRoutingMode === "local_only_ai") {
    return "local_worker";
  }
  if (config.aiRoutingMode === "cloud_approved") {
    return "cloud";
  }
  // controlled_hybrid: consult explicit capability map, defaulting safely to local_worker
  return config.capabilityRouting[capability] === "cloud" ? "cloud" : "local_worker";
}

/**
 * Strict fail-closed barrier invoked BEFORE any external cloud AI call
 * (Cloudflare Workers AI binding, Cloudflare REST, OpenAI, Vision OCR, toMarkdown, embeddings).
 *
 * Throws `AiGatewayError("LOCAL_ONLY_FAIL_CLOSED")` whenever cloud inference is disallowed.
 */
export async function assertCloudCallPermitted(
  capability: AiCapability,
  configOverride?: RreAiPolicyConfig
): Promise<RreAiPolicyConfig> {
  const config = configOverride ?? (await getRreAiPolicyConfig());
  const target = resolveExecutionTargetForCapability(capability, config);

  if (capability === "telemetry") {
    throw new AiGatewayError({
      code: "LOCAL_ONLY_FAIL_CLOSED",
      capability,
      routingMode: config.aiRoutingMode,
      message:
        "External cloud telemetry is prohibited. Processing telemetry must stay internal and contain zero student PII.",
    });
  }

  if (target !== "cloud") {
    throw new AiGatewayError({
      code: "LOCAL_ONLY_FAIL_CLOSED",
      capability,
      routingMode: config.aiRoutingMode,
      message: `Cloud AI call blocked (fail-closed): capability '${capability}' is routed to '${target}' under '${config.aiRoutingMode}' policy. Silent fallback to Cloudflare Workers AI, OpenAI, or external cloud APIs is forbidden.`,
    });
  }

  return config;
}

/** Formats an administrative policy response that explicitly distinguishes Scope A from Scope B. */
export function formatAdminAiPolicyView(config: RreAiPolicyConfig): AdminAiPolicyView {
  const scopeASummary =
    config.aiRoutingMode === "local_only_ai"
      ? "Scope A (Local-Only AI Inference): All OCR, embeddings, extraction, inference, and document analysis execute exclusively on an authenticated local pull-worker. Cloud AI fallback is disabled (fail-closed)."
      : config.aiRoutingMode === "controlled_hybrid"
      ? "Scope A (Controlled Hybrid AI Inference): Selected capabilities route to an authenticated local pull-worker while approved capabilities execute on Cloudflare Workers AI."
      : "Scope A (Approved Cloud AI Inference): AI processing executes on Cloudflare Workers AI under Waypoint's configured cloud policy.";

  const scopeBSummary =
    config.storageResidencyMode === "offline_local_storage_future"
      ? "Scope B (Future Offline Local Storage): Reserved architecture marker for future self-hosted local-only database & file storage deployment."
      : "Scope B (Hosted Cloud CRM Storage): Student records, review state, and vault documents remain stored in Waypoint's hosted Cloudflare D1 and R2 storage. Local-Only AI Inference (Scope A) does NOT mean fully offline data storage.";

  return {
    ...config,
    scopeBoundaries: {
      scopeA: {
        name: "AI Inference Boundary",
        activeMode: config.aiRoutingMode,
        failClosedEnforced: config.aiRoutingMode === "local_only_ai" ? true : config.failClosedOnLocalUnavailable,
        summary: scopeASummary,
      },
      scopeB: {
        name: "Data Storage Residency Boundary",
        activeMode: config.storageResidencyMode,
        localAiImpliesOfflineStorage: false,
        summary: scopeBSummary,
      },
    },
  };
}
