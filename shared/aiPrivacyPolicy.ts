/**
 * Multi-Tenant AI & Data Privacy Policy Contracts, Math & Pure Evaluators
 * (`shared/aiPrivacyPolicy.ts`)
 *
 * Pure deterministic policy evaluation shared identically between:
 *  - Server-side centralized AI gateway & background workers
 *  - Routing Room React UI (live gauge, routing paths, diff review, synthetic preview)
 */
import {
  AI_FEATURE_REGISTRY,
  AI_PROVIDER_CATALOG,
  DATA_CATEGORY_DEFINITIONS,
  DATA_SHARING_RULE_LABELS,
  PRIMARY_ROUTING_FEATURES,
  getRegisteredAiFeature,
  type DataCategoryKey,
  type DataSharingRule,
  type FeatureRouteMode,
} from "./aiFeatureRegistry";

export type CompanyOperatingMode = "on_device_only" | "cloud_ai" | "choose_by_feature";
export type EitherPreference = "prefer_local" | "prefer_cloud" | "ask_before_switch";
export type StorageResidencyMode = "hosted_cloud_storage" | "offline_local_storage_future";
export type AiOrgRole = "platform_owner" | "company_admin" | "staff" | "parent";
export type CostPayer =
  | "crm_platform"
  | "purchasing_company"
  | "company_provider_account"
  | "local_infrastructure";

export interface CompanyBudgetConfig {
  monthlyBudgetCents: number;
  warningThresholdPct: number;
  hardLimitEnforced: boolean;
  voiceMonthlyBudgetCents: number;
  dailyRequestLimit: number;
  perFeatureMonthlyLimitCents: Record<string, number>;
  perProviderMonthlyLimitCents: Record<string, number>;
}

export interface CompanyAiPolicy {
  companyId: string;
  companyName: string;
  version: number;
  operatingMode: CompanyOperatingMode;
  aiEnabled: boolean;
  emergencyPaused: boolean;
  emergencyPausedAt: string | null;
  emergencyPausedBy: string | null;
  emergencyPauseReason: string | null;
  /** Stricter fully local toggle blocking external CRM sync of derived protected findings */
  strictFullyLocalSyncBlock: boolean;
  storageResidencyMode: StorageResidencyMode;
  eitherPreference: EitherPreference;
  /** Automatic cloud fallback is ALWAYS disabled by default */
  allowAutomaticCloudFallback: boolean;
  featureRoutes: Record<string, FeatureRouteMode>;
  featureDataRules: Record<string, Partial<Record<DataCategoryKey, DataSharingRule>>>;
  retentionDays: number;
  retentionPolicyMode: "minimize_and_purge" | "zero_retention_preferred" | "standard_archive";
  budgetConfig: CompanyBudgetConfig;
  updatedByUserId: number | null;
  updatedByName: string | null;
  updatedAt: string;
}

export interface PlatformSafeguards {
  enforceFailClosedLocal: boolean;
  disallowedProviders: string[];
  disallowedFeatures: string[];
  maxRetentionDays: number;
  requireConfirmationForCloudExpansion: boolean;
}

export interface CaseOrUserRestriction {
  id: number;
  companyId: string;
  studentContactId: number | null;
  userId: number | null;
  featureId: string | null;
  maxAllowedRoute: "off" | "on_device_only";
  reason: string | null;
}

export interface ProviderSummaryView {
  providerId: string;
  displayName: string;
  category: "llm" | "ocr" | "stt" | "tts" | "embeddings";
  location: "local" | "cloud";
  deploymentType: "platform_managed" | "company_api_key" | "company_local";
  payer: CostPayer;
  enabled: boolean;
  endpointUrl: string | null;
  defaultModel: string | null;
  authorizedModels: string[];
  approvedFeatures: string[];
  authorizedDataCategories: DataCategoryKey[];
  contextLimit: number;
  reasoningSettings: Record<string, unknown>;
  monthlySpendLimitCents: number | null;
  dailyRequestLimit: number | null;
  fallbackBehavior: "block" | "ask" | "allow_fallback";
  preferredLocation: "local" | "cloud";
  hasCredential: boolean;
  maskedApiKey: string | null;
  credentialVersion: number;
  lastTestedAt: string | null;
  lastTestStatus: "untested" | "ok" | "error";
  lastTestMessage: string | null;
  adapterImplemented: boolean;
  adapterStatusLabel: string;
}

export interface LocalWorkerView {
  workerId: string;
  companyId: string;
  deviceName: string;
  deviceOwner: string;
  status: "online" | "offline" | "paused" | "revoked";
  tokenPrefix: string;
  capabilities: string[];
  availableModels: string[];
  hardwareProfile: {
    cpu?: string;
    ramGb?: number;
    gpu?: string;
    suitability?: "optimal" | "adequate" | "limited";
  };
  workerVersion: string;
  currentWorkload: number;
  queuedJobsCount: number;
  lastHeartbeatAt: string | null;
  createdAt: string;
  revokedAt: string | null;
}

export interface PolicyGaugeMetrics {
  enabledCount: number;
  totalCount: number;
  enabledPct: number;
  counts: Record<FeatureRouteMode, number>;
  percentages: Record<FeatureRouteMode, number>;
  countingRuleSummary: string;
}

export interface PolicyDiffChange {
  featureId: string;
  displayName: string;
  beforeRoute: FeatureRouteMode;
  afterRoute: FeatureRouteMode;
  increasesExternalExposure: boolean;
  becomesUnavailableWithoutWorker: boolean;
  dataRuleChanges: Array<{
    category: DataCategoryKey;
    label: string;
    beforeRule: DataSharingRule;
    afterRule: DataSharingRule;
    increasesExposure: boolean;
  }>;
}

export interface PolicyReviewDiff {
  operatingModeChanged: boolean;
  aiEnabledChanged: boolean;
  emergencyPausedChanged: boolean;
  fallbackChanged: boolean;
  strictLocalSyncChanged: boolean;
  affectedFeatures: PolicyDiffChange[];
  newlyAuthorizedDestinations: string[];
  newlyPermittedDataCategories: string[];
  capabilitiesBecomingUnavailable: string[];
  queuedJobsAffectedCount: number;
  increasesExternalExposure: boolean;
  requiresExplicitConfirmation: boolean;
  estimatedMonthlyDeltaCents: number;
  hasAnyChange: boolean;
}

export interface SyntheticPayloadPreview {
  featureId: string;
  featureName: string;
  effectiveRoute: FeatureRouteMode;
  intendedDestination: string;
  providerName: string;
  modelName: string;
  payerLabel: string;
  includedItems: Array<{ label: string; sampleValue: string; rule: string }>;
  excludedItems: Array<{ label: string; reason: string }>;
  redactedItems: Array<{ label: string; replacement: string }>;
  storageDestination: string;
  retentionSummary: string;
  applicablePermissions: string[];
  requiredManualApprovals: string[];
  isSyntheticOnly: true;
  externalTransmissionOccurs: boolean;
}

export const DEFAULT_PLATFORM_SAFEGUARDS: PlatformSafeguards = {
  enforceFailClosedLocal: true,
  disallowedProviders: [],
  disallowedFeatures: [],
  maxRetentionDays: 365,
  requireConfirmationForCloudExpansion: true,
};

export function buildDefaultFeatureRoutes(): Record<string, FeatureRouteMode> {
  const routes: Record<string, FeatureRouteMode> = {};
  for (const feat of AI_FEATURE_REGISTRY) {
    routes[feat.featureId] = feat.defaultMode;
  }
  return routes;
}

export function buildDefaultDataRules(): Record<
  string,
  Partial<Record<DataCategoryKey, DataSharingRule>>
> {
  const map: Record<string, Partial<Record<DataCategoryKey, DataSharingRule>>> = {};
  for (const feat of AI_FEATURE_REGISTRY) {
    const rules: Partial<Record<DataCategoryKey, DataSharingRule>> = {};
    const isCloud = feat.defaultMode === "cloud_only";
    for (const catKey of feat.dataCategories) {
      const def = DATA_CATEGORY_DEFINITIONS[catKey];
      rules[catKey] = isCloud ? def.defaultCloudRule : def.defaultLocalRule;
    }
    map[feat.featureId] = rules;
  }
  return map;
}

export function buildDefaultCompanyPolicy(
  companyId: string,
  companyName: string
): CompanyAiPolicy {
  return {
    companyId,
    companyName,
    version: 1,
    operatingMode: "choose_by_feature",
    aiEnabled: true,
    emergencyPaused: false,
    emergencyPausedAt: null,
    emergencyPausedBy: null,
    emergencyPauseReason: null,
    strictFullyLocalSyncBlock: false,
    storageResidencyMode: "hosted_cloud_storage",
    eitherPreference: "prefer_local",
    allowAutomaticCloudFallback: false,
    featureRoutes: buildDefaultFeatureRoutes(),
    featureDataRules: buildDefaultDataRules(),
    retentionDays: 90,
    retentionPolicyMode: "minimize_and_purge",
    budgetConfig: {
      monthlyBudgetCents: 25000, // $250/mo default company guardrail
      warningThresholdPct: 80,
      hardLimitEnforced: true,
      voiceMonthlyBudgetCents: 5000, // $50/mo voice cap
      dailyRequestLimit: 2500,
      perFeatureMonthlyLimitCents: {},
      perProviderMonthlyLimitCents: {},
    },
    updatedByUserId: null,
    updatedByName: "System Default",
    updatedAt: new Date(0).toISOString(),
  };
}

/**
 * Resolves the authoritative effective route for a single feature, strictly enforcing:
 *  1. Unregistered features fail closed (`off`).
 *  2. Platform owner disallowed features fail closed (`off`).
 *  3. Company disabled (`!aiEnabled`) or `emergencyPaused` -> `off`.
 *  4. Operating mode:
 *     - `on_device_only`: any non-`off` feature becomes `on_device_only` (disabled stays `off`).
 *     - `cloud_ai`: any non-`off` feature becomes `cloud_only` — NEVER re-enables disabled features!
 *     - `choose_by_feature`: uses configured per-feature route (validated against `supportedModes`).
 *  5. Case/user restrictions are strictly monotonic (can only tighten to `on_device_only` or `off`).
 */
export function resolveEffectiveFeatureRoute(
  featureId: string,
  policy: CompanyAiPolicy,
  safeguards: PlatformSafeguards = DEFAULT_PLATFORM_SAFEGUARDS,
  restrictions: CaseOrUserRestriction[] = []
): FeatureRouteMode {
  const feat = getRegisteredAiFeature(featureId);
  if (!feat) return "off";
  if (safeguards.disallowedFeatures.includes(featureId)) return "off";
  if (!policy.aiEnabled || policy.emergencyPaused) return "off";

  const configured = policy.featureRoutes[featureId] ?? feat.defaultMode;
  let effective: FeatureRouteMode = feat.supportedModes.includes(configured)
    ? configured
    : "off";

  // Disabled feature MUST NEVER be re-enabled by switching operating mode
  if (effective === "off") return "off";

  if (policy.operatingMode === "on_device_only") {
    effective = feat.supportedModes.includes("on_device_only")
      ? "on_device_only"
      : "off";
  } else if (policy.operatingMode === "cloud_ai") {
    effective = feat.supportedModes.includes("cloud_only")
      ? "cloud_only"
      : "off";
  }

  // Apply monotonic stricter lower-level overrides (never expand!)
  for (const r of restrictions) {
    if (r.featureId && r.featureId !== featureId) continue;
    if (r.maxAllowedRoute === "off") return "off";
    if (r.maxAllowedRoute === "on_device_only") {
      effective =
        effective === "cloud_only"
          ? "off"
          : feat.supportedModes.includes("on_device_only")
          ? "on_device_only"
          : "off";
    }
  }

  return effective;
}

/**
 * Computes exact Company Policy Gauge metrics from the 10 primary features
 * (explicitly avoiding double-counting sub-operations).
 */
export function computePolicyGaugeMetrics(
  policy: CompanyAiPolicy,
  safeguards: PlatformSafeguards = DEFAULT_PLATFORM_SAFEGUARDS
): PolicyGaugeMetrics {
  const counts: Record<FeatureRouteMode, number> = {
    on_device_only: 0,
    cloud_only: 0,
    either: 0,
    off: 0,
  };

  for (const feat of PRIMARY_ROUTING_FEATURES) {
    const eff = resolveEffectiveFeatureRoute(feat.featureId, policy, safeguards);
    counts[eff]++;
  }

  const totalCount = PRIMARY_ROUTING_FEATURES.length;
  const enabledCount = totalCount - counts.off;
  const pct = (n: number) => (totalCount > 0 ? Math.round((n / totalCount) * 100) : 0);

  return {
    enabledCount,
    totalCount,
    enabledPct: pct(enabledCount),
    counts,
    percentages: {
      on_device_only: pct(counts.on_device_only),
      cloud_only: pct(counts.cloud_only),
      either: pct(counts.either),
      off: pct(counts.off),
    },
    countingRuleSummary: `Calculated across the ${totalCount} primary CRM AI features. Internal sub-operations (e.g. individual Records Review stations) inherit their parent feature and are never double-counted.`,
  };
}

function exposureRank(mode: FeatureRouteMode): number {
  switch (mode) {
    case "off":
      return 0;
    case "on_device_only":
      return 1;
    case "either":
      return 2;
    case "cloud_only":
      return 3;
  }
}

function dataRuleExposureRank(rule: DataSharingRule): number {
  switch (rule) {
    case "block":
      return 0;
    case "keep_on_device":
      return 1;
    case "share_manually":
      return 2;
    case "sync_to_crm":
      return 3;
    case "allow_approved_provider":
      return 4;
  }
}

export function getEffectiveDataRule(
  featureId: string,
  category: DataCategoryKey,
  policy: CompanyAiPolicy
): DataSharingRule {
  const feat = getRegisteredAiFeature(featureId);
  const def = DATA_CATEGORY_DEFINITIONS[category];
  const raw =
    policy.featureDataRules[featureId]?.[category] ??
    (policy.featureRoutes[featureId] === "cloud_only"
      ? def.defaultCloudRule
      : def.defaultLocalRule);

  const effRoute = resolveEffectiveFeatureRoute(featureId, policy);
  // Strict local-only invariant: protected info cannot be sent to external cloud providers when on_device_only/off
  if (effRoute === "off") return "block";
  if (effRoute === "on_device_only" && raw === "allow_approved_provider") {
    return "keep_on_device";
  }
  if (
    policy.strictFullyLocalSyncBlock &&
    def.containsProtectedInfo &&
    (raw === "sync_to_crm" || raw === "allow_approved_provider")
  ) {
    return "keep_on_device";
  }
  if (feat && !feat.dataCategories.includes(category)) return "block";
  return raw;
}

export function computePolicyDiff(
  current: CompanyAiPolicy,
  proposed: CompanyAiPolicy,
  queuedJobsCount = 0,
  localWorkerOnline = true
): PolicyReviewDiff {
  const affectedFeatures: PolicyDiffChange[] = [];
  const newlyAuthorizedDestinations = new Set<string>();
  const newlyPermittedDataCategories = new Set<string>();
  const capabilitiesBecomingUnavailable = new Set<string>();
  let increasesExternalExposure = false;
  let estimatedMonthlyDeltaCents = 0;

  for (const feat of AI_FEATURE_REGISTRY) {
    const beforeRoute = resolveEffectiveFeatureRoute(feat.featureId, current);
    const afterRoute = resolveEffectiveFeatureRoute(feat.featureId, proposed);
    const routeIncExposure = exposureRank(afterRoute) > exposureRank(beforeRoute) && afterRoute !== "on_device_only";

    const dataRuleChanges: PolicyDiffChange["dataRuleChanges"] = [];
    for (const cat of feat.dataCategories) {
      const beforeRule = getEffectiveDataRule(feat.featureId, cat, current);
      const afterRule = getEffectiveDataRule(feat.featureId, cat, proposed);
      if (beforeRule !== afterRule) {
        const inc = dataRuleExposureRank(afterRule) > dataRuleExposureRank(beforeRule);
        dataRuleChanges.push({
          category: cat,
          label: DATA_CATEGORY_DEFINITIONS[cat].label,
          beforeRule,
          afterRule,
          increasesExposure: inc,
        });
        if (inc && DATA_CATEGORY_DEFINITIONS[cat].containsProtectedInfo) {
          increasesExternalExposure = true;
          newlyPermittedDataCategories.add(`${feat.displayName}: ${DATA_CATEGORY_DEFINITIONS[cat].label} (${DATA_SHARING_RULE_LABELS[afterRule]})`);
        }
      }
    }

    if (beforeRoute !== afterRoute || dataRuleChanges.length > 0) {
      if (routeIncExposure) {
        increasesExternalExposure = true;
        if (afterRoute === "cloud_only" || afterRoute === "either") {
          newlyAuthorizedDestinations.add(`${feat.displayName} → Approved Cloud AI`);
        }
      }
      const becomesUnavailableWithoutWorker =
        afterRoute === "on_device_only" && !localWorkerOnline;
      if (becomesUnavailableWithoutWorker) {
        capabilitiesBecomingUnavailable.add(
          `${feat.displayName} (paused until local worker reconnects)`
        );
      }
      if (beforeRoute !== "off" && afterRoute === "off") {
        capabilitiesBecomingUnavailable.add(`${feat.displayName} (AI disabled)`);
      }

      const beforeCloudCost =
        beforeRoute === "cloud_only"
          ? feat.estimatedCostPerRunCents * feat.estimatedMonthlyRuns
          : beforeRoute === "either"
          ? Math.round(feat.estimatedCostPerRunCents * feat.estimatedMonthlyRuns * 0.25)
          : 0;
      const afterCloudCost =
        afterRoute === "cloud_only"
          ? feat.estimatedCostPerRunCents * feat.estimatedMonthlyRuns
          : afterRoute === "either"
          ? Math.round(feat.estimatedCostPerRunCents * feat.estimatedMonthlyRuns * 0.25)
          : 0;
      estimatedMonthlyDeltaCents += afterCloudCost - beforeCloudCost;

      affectedFeatures.push({
        featureId: feat.featureId,
        displayName: feat.displayName,
        beforeRoute,
        afterRoute,
        increasesExternalExposure: routeIncExposure || dataRuleChanges.some((d) => d.increasesExposure),
        becomesUnavailableWithoutWorker,
        dataRuleChanges,
      });
    }
  }

  const fallbackChanged =
    current.allowAutomaticCloudFallback !== proposed.allowAutomaticCloudFallback;
  if (!current.allowAutomaticCloudFallback && proposed.allowAutomaticCloudFallback) {
    increasesExternalExposure = true;
    newlyAuthorizedDestinations.add("Automatic cloud fallback enabled for 'Either' features");
  }

  const strictLocalSyncChanged =
    current.strictFullyLocalSyncBlock !== proposed.strictFullyLocalSyncBlock;
  if (current.strictFullyLocalSyncBlock && !proposed.strictFullyLocalSyncBlock) {
    increasesExternalExposure = true;
    newlyAuthorizedDestinations.add("CRM synchronization of reviewed findings allowed");
  }

  const operatingModeChanged = current.operatingMode !== proposed.operatingMode;
  const aiEnabledChanged = current.aiEnabled !== proposed.aiEnabled;
  const emergencyPausedChanged = current.emergencyPaused !== proposed.emergencyPaused;
  const budgetChanged =
    JSON.stringify(current.budgetConfig) !== JSON.stringify(proposed.budgetConfig);
  const retentionChanged =
    current.retentionDays !== proposed.retentionDays ||
    current.retentionPolicyMode !== proposed.retentionPolicyMode;
  const eitherPrefChanged = current.eitherPreference !== proposed.eitherPreference;

  const hasAnyChange =
    operatingModeChanged ||
    aiEnabledChanged ||
    emergencyPausedChanged ||
    fallbackChanged ||
    strictLocalSyncChanged ||
    eitherPrefChanged ||
    budgetChanged ||
    retentionChanged ||
    affectedFeatures.length > 0;

  return {
    operatingModeChanged,
    aiEnabledChanged,
    emergencyPausedChanged,
    fallbackChanged,
    strictLocalSyncChanged,
    affectedFeatures,
    newlyAuthorizedDestinations: Array.from(newlyAuthorizedDestinations),
    newlyPermittedDataCategories: Array.from(newlyPermittedDataCategories),
    capabilitiesBecomingUnavailable: Array.from(capabilitiesBecomingUnavailable),
    queuedJobsAffectedCount: hasAnyChange ? queuedJobsCount : 0,
    increasesExternalExposure,
    requiresExplicitConfirmation: increasesExternalExposure,
    estimatedMonthlyDeltaCents,
    hasAnyChange,
  };
}

/**
 * Generates a strictly synthetic transmission preview for "Preview what gets sent →".
 * Never sends a live AI request and never reads real student records.
 */
export function buildSyntheticTransmissionPreview(
  featureId: string,
  policy: CompanyAiPolicy,
  providers: ProviderSummaryView[]
): SyntheticPayloadPreview {
  const feat = getRegisteredAiFeature(featureId) ?? PRIMARY_ROUTING_FEATURES[0];
  const effRoute = resolveEffectiveFeatureRoute(feat.featureId, policy);

  const matchingProvider =
    effRoute === "on_device_only"
      ? providers.find((p) => p.location === "local" && p.enabled && feat.approvedProviders.includes(p.providerId)) ??
        providers.find((p) => p.location === "local")
      : effRoute === "cloud_only"
      ? providers.find((p) => p.location === "cloud" && p.enabled && feat.approvedProviders.includes(p.providerId)) ??
        providers.find((p) => p.location === "cloud")
      : effRoute === "either"
      ? providers.find(
          (p) =>
            p.location === (policy.eitherPreference === "prefer_cloud" ? "cloud" : "local") &&
            p.enabled
        ) ?? providers[0]
      : null;

  const fallbackCatalog =
    AI_PROVIDER_CATALOG.find((c) => feat.approvedProviders.includes(c.providerId)) ??
    AI_PROVIDER_CATALOG[0];

  const destination =
    effRoute === "off"
      ? "Blocked — AI disabled for this feature"
      : effRoute === "on_device_only"
      ? "Company Local Processor (Zero External Cloud AI)"
      : effRoute === "cloud_only"
      ? "Approved Cloud AI Provider"
      : policy.eitherPreference === "prefer_cloud"
      ? "Either (Prefer Approved Cloud AI)"
      : policy.eitherPreference === "ask_before_switch"
      ? "Either (Local First · Ask Before Switching)"
      : policy.allowAutomaticCloudFallback
      ? "Either (Local First · Authorized Cloud Fallback)"
      : "Either (Local First · Cloud Fallback Blocked)";

  const sampleValues: Record<DataCategoryKey, string> = {
    original_files: "Synthetic_Student_IEP_2026.pdf (24 pages)",
    original_page_images: "Rendered raster scan pages 1–24",
    extracted_text: "“Present levels: reads 74 wcpm on grade-level passage...”",
    student_identifiers: "Synthetic Student (Jordan Sample, Case WP-2026-0000)",
    review_findings: "Reading fluency baseline lacks measurement method (F-001)",
    page_references: "IEP p. 8, Evaluation p. 14",
    exact_quotes: "“Student will improve reading fluency by annual review.”",
    generated_recommendations: "Ask team to define weekly CBM progress monitoring.",
    embeddings: "768-dim semantic search vectors",
    processing_metadata: "featureId, latencyMs, tokenCount (non-PII)",
    audio_streams: "Synthetic 16kHz audio turn chunk (12s)",
    meeting_transcripts: "“Parent asked how reading progress will be tracked.”",
  };

  const includedItems: SyntheticPayloadPreview["includedItems"] = [];
  const excludedItems: SyntheticPayloadPreview["excludedItems"] = [];
  const redactedItems: SyntheticPayloadPreview["redactedItems"] = [];

  for (const cat of feat.dataCategories) {
    const def = DATA_CATEGORY_DEFINITIONS[cat];
    const rule = getEffectiveDataRule(feat.featureId, cat, policy);

    if (effRoute === "off" || rule === "block") {
      excludedItems.push({
        label: def.label,
        reason: effRoute === "off" ? "Feature AI processing is turned off." : "Blocked by company data rule.",
      });
    } else if (rule === "keep_on_device") {
      if (effRoute === "on_device_only" || (effRoute === "either" && policy.eitherPreference !== "prefer_cloud")) {
        includedItems.push({
          label: def.label,
          sampleValue: sampleValues[cat],
          rule: "Processed strictly on local device — never transmitted to cloud",
        });
      } else {
        excludedItems.push({
          label: def.label,
          reason: "Restricted to on-device only; excluded from cloud payloads.",
        });
      }
    } else if (rule === "share_manually") {
      excludedItems.push({
        label: def.label,
        reason: "Manual sharing only — withheld unless an authorized person shares it.",
      });
    } else if (cat === "student_identifiers" && effRoute === "cloud_only") {
      redactedItems.push({
        label: def.label,
        replacement: "[SYNTHETIC_STUDENT_1]",
      });
    } else {
      includedItems.push({
        label: def.label,
        sampleValue: sampleValues[cat],
        rule: DATA_SHARING_RULE_LABELS[rule],
      });
    }
  }

  const payerLabelMap: Record<CostPayer, string> = {
    crm_platform: "CRM Platform Included",
    purchasing_company: "Purchasing Company Account",
    company_provider_account: "Company-Owned Provider API",
    local_infrastructure: "Company Local Hardware & Power",
  };

  return {
    featureId: feat.featureId,
    featureName: feat.displayName,
    effectiveRoute: effRoute,
    intendedDestination: destination,
    providerName:
      effRoute === "off"
        ? "None (Disabled)"
        : matchingProvider?.displayName ?? fallbackCatalog.displayName,
    modelName:
      effRoute === "off"
        ? "None"
        : matchingProvider?.defaultModel ?? feat.approvedModels[0] ?? "Configured default",
    payerLabel:
      effRoute === "off"
        ? "None"
        : matchingProvider
        ? payerLabelMap[matchingProvider.payer]
        : effRoute === "on_device_only"
        ? payerLabelMap.local_infrastructure
        : payerLabelMap.crm_platform,
    includedItems,
    excludedItems,
    redactedItems,
    storageDestination:
      policy.strictFullyLocalSyncBlock
        ? "Local device only (CRM sync of derived protected outputs blocked)"
        : policy.storageResidencyMode === "offline_local_storage_future"
        ? "Local storage target (Scope B — future offline architecture)"
        : "Hosted Company CRM Storage (tenant-isolated D1/R2)",
    retentionSummary: `${policy.retentionDays} days · ${
      policy.retentionPolicyMode === "zero_retention_preferred"
        ? "Zero retention preferred on providers"
        : policy.retentionPolicyMode === "minimize_and_purge"
        ? "Minimize & schedule purge"
        : "Standard company archive"
    }`,
    applicablePermissions: [
      `Role required: ${feat.requiredPermission}`,
      `Audience: ${feat.audience === "both" ? "Staff & permitted Parent Portal" : feat.audience === "parent" ? "Parent Portal" : "Authorized Staff only"}`,
    ],
    requiredManualApprovals:
      feat.featureId === "records_review"
        ? [
            "Station 08 Human Advocate Verification required before family release",
            "Exact student quotes require manual sharing authorization",
          ]
        : feat.featureId === "meeting_recap"
        ? ["Case Compass drafts remain pending until human advocate approval"]
        : ["Human review required before sending external communications"],
    isSyntheticOnly: true,
    externalTransmissionOccurs: effRoute === "cloud_only",
  };
}
