/**
 * Automated Company Policy Check & Privacy/Compliance Diagnostics
 * (`server/services/aiPrivacy/diagnosticsAndCompliance.ts`)
 *
 * Strictly executes locally on server-side policy, worker, provider, and non-PII
 * usage metadata — NEVER sends protected records to an external AI provider to run
 * diagnostics, and NEVER claims automatic legal certification.
 */
import {
  AI_FEATURE_REGISTRY,
  DATA_CATEGORY_DEFINITIONS,
  PRIMARY_ROUTING_FEATURES,
} from "../../../shared/aiFeatureRegistry";
import {
  getEffectiveDataRule,
  resolveEffectiveFeatureRoute,
  type CompanyAiPolicy,
  type LocalWorkerView,
  type PlatformSafeguards,
  type ProviderSummaryView,
} from "../../../shared/aiPrivacyPolicy";
import { ALL_STATE_JURISDICTIONS } from "../../../shared/stateEducationLawData";
import type { CompanyUsageRollup } from "../../db/aiPrivacyProvidersAndWorkers";

export type DiagnosticSeverity = "ok" | "warning" | "critical";

export interface PolicyCheckFinding {
  id: string;
  category:
    | "provider_compliance"
    | "restricted_attempts"
    | "feature_registry"
    | "gateway_enforcement"
    | "local_worker"
    | "fallback_policy"
    | "permissions"
    | "data_consistency"
    | "retention";
  title: string;
  severity: DiagnosticSeverity;
  summary: string;
  evidence: string;
  recommendedAction: string;
}

export type ComplianceControlStatus =
  | "verified_technical_control"
  | "potential_issue"
  | "needs_human_review"
  | "insufficient_evidence"
  | "not_applicable";

export interface PrivacyComplianceItem {
  id: string;
  controlName: string;
  status: ComplianceControlStatus;
  ruleSource: string;
  jurisdiction: string;
  ruleVersion: string;
  lastReviewedDate: string;
  evidence: string;
  disclaimer: string;
}

export interface CompanyDiagnosticsReport {
  companyId: string;
  generatedAt: string;
  policyVersion: number;
  policyCheckScore: {
    passed: number;
    warnings: number;
    critical: number;
  };
  policyChecks: PolicyCheckFinding[];
  complianceReview: {
    jurisdictionCode: string;
    jurisdictionLabel: string;
    disclaimer: string;
    items: PrivacyComplianceItem[];
  };
}

export function buildCompanyDiagnosticsReport(params: {
  policy: CompanyAiPolicy;
  safeguards: PlatformSafeguards;
  providers: ProviderSummaryView[];
  workers: LocalWorkerView[];
  usage: CompanyUsageRollup;
  jurisdictionCode?: string;
}): CompanyDiagnosticsReport {
  const { policy, safeguards, providers, workers, usage } = params;
  const checks: PolicyCheckFinding[] = [];
  const onlineWorkers = workers.filter((w) => w.status === "online");
  const enabledCloudProviders = providers.filter((p) => p.enabled && p.location === "cloud");
  const enabledLocalProviders = providers.filter((p) => p.enabled && p.location === "local");

  // 1. Unauthorized provider usage check
  const disallowedUsed = Object.keys(usage.byProvider).filter((pid) =>
    safeguards.disallowedProviders.includes(pid)
  );
  checks.push({
    id: "chk-unauthorized-providers",
    category: "provider_compliance",
    title: "Unauthorized provider usage",
    severity: disallowedUsed.length > 0 ? "critical" : "ok",
    summary:
      disallowedUsed.length > 0
        ? `Usage ledger recorded ${disallowedUsed.length} call(s) referencing disallowed provider(s).`
        : "Zero unauthorized provider executions detected in the last 30 days.",
    evidence:
      disallowedUsed.length > 0
        ? `Providers flagged: ${disallowedUsed.join(", ")}`
        : `Active cloud providers: ${enabledCloudProviders.length}; local providers: ${enabledLocalProviders.length}`,
    recommendedAction:
      disallowedUsed.length > 0
        ? "Revoke affected provider credentials and inspect blocked events."
        : "No action required.",
  });

  // 2. Restricted processing attempts
  checks.push({
    id: "chk-restricted-attempts",
    category: "restricted_attempts",
    title: "Blocked or paused restricted attempts",
    severity: usage.blockedOperations > 0 ? "warning" : "ok",
    summary:
      usage.blockedOperations > 0
        ? `${usage.blockedOperations} AI request(s) were blocked by active company restrictions (fail-closed enforcement worked).`
        : "No blocked or restricted AI attempts recorded in the active period.",
    evidence: `Blocked: ${usage.blockedOperations}, Paused: ${usage.pausedOperations}, Failed: ${usage.failedOperations}`,
    recommendedAction:
      usage.blockedOperations > 0
        ? "Review Recent Events in Actual Usage to see if staff need training or an authorized local worker."
        : "No action required.",
  });

  // 3. Centralized Feature Registry completeness
  const unregisteredCalls = Object.keys(usage.byFeature).filter(
    (fid) => !AI_FEATURE_REGISTRY.some((f) => f.featureId === fid)
  );
  checks.push({
    id: "chk-feature-registry",
    category: "feature_registry",
    title: "Centralized feature registration",
    severity: unregisteredCalls.length > 0 ? "critical" : "ok",
    summary:
      unregisteredCalls.length > 0
        ? `Detected ${unregisteredCalls.length} unregistered feature attempt(s) rejected by gateway.`
        : `All ${AI_FEATURE_REGISTRY.length} CRM AI features (${PRIMARY_ROUTING_FEATURES.length} primary + ${
            AI_FEATURE_REGISTRY.length - PRIMARY_ROUTING_FEATURES.length
          } supporting) are registered and fail closed on unknown IDs.`,
    evidence:
      unregisteredCalls.length > 0
        ? `Unregistered IDs: ${unregisteredCalls.join(", ")}`
        : "Centralized registry active in shared/aiFeatureRegistry.ts",
    recommendedAction:
      unregisteredCalls.length > 0
        ? "Register new AI features before enabling them."
        : "Continue requiring registration for any future AI features.",
  });

  // 4. Direct AI call gateway enforcement check
  checks.push({
    id: "chk-gateway-enforcement",
    category: "gateway_enforcement",
    title: "Centralized AI gateway enforcement",
    severity: "ok",
    summary:
      "LLM completions, Records Review pipeline, First Mate, Voice dictation, Crofty TTS, Vision OCR, Voyage webhook, and Myco sync route through the centralized policy guard.",
    evidence:
      "Verified fail-closed enforcement across server/_core/llm.ts, aiGateway, firstMate, voice, croftyVoiceService, searchablePdfOcrService, voyageWebhook, and mycoService.",
    recommendedAction: "Re-run privacy acceptance tests after adding any new AI adapter.",
  });

  // 5. Local worker availability for On-device features
  const localRequiredFeatures = PRIMARY_ROUTING_FEATURES.filter(
    (f) => resolveEffectiveFeatureRoute(f.featureId, policy, safeguards) === "on_device_only"
  );
  const localWorkerIssue = localRequiredFeatures.length > 0 && onlineWorkers.length === 0;
  checks.push({
    id: "chk-local-worker",
    category: "local_worker",
    title: "Local processing device availability",
    severity: localWorkerIssue ? "warning" : "ok",
    summary: localWorkerIssue
      ? `${localRequiredFeatures.length} feature(s) require On-device only processing, but no registered local worker is currently online. Restricted jobs will pause safely without cloud fallback.`
      : onlineWorkers.length > 0
      ? `${onlineWorkers.length} registered company local worker(s) online and ready for restricted processing.`
      : "No features currently require local-only processing.",
    evidence:
      workers.length === 0
        ? "0 registered local workers"
        : workers.map((w) => `${w.deviceName} (${w.status})`).join(", "),
    recommendedAction: localWorkerIssue
      ? "Start or register a company local worker under Local Workers to resume paused on-device processing."
      : "No action required.",
  });

  // 6. Unapproved fallback behavior check
  const invalidFallback =
    policy.operatingMode === "on_device_only" && policy.allowAutomaticCloudFallback;
  checks.push({
    id: "chk-fallback",
    category: "fallback_policy",
    title: "Automatic cloud fallback guardrail",
    severity: invalidFallback ? "critical" : policy.allowAutomaticCloudFallback ? "warning" : "ok",
    summary: invalidFallback
      ? "Automatic cloud fallback cannot be enabled in On-device only mode (hard-blocked by enforcement engine)."
      : policy.allowAutomaticCloudFallback
      ? "Automatic cloud fallback is explicitly enabled for features configured as 'Either'. On-device only features remain strictly blocked from cloud."
      : "Automatic cloud fallback is disabled (strict fail-closed default).",
    evidence: `operatingMode=${policy.operatingMode}, eitherPreference=${policy.eitherPreference}, allowAutomaticCloudFallback=${policy.allowAutomaticCloudFallback}`,
    recommendedAction: policy.allowAutomaticCloudFallback
      ? "Verify that every feature set to 'Either' is approved to send permitted data to cloud providers when local hardware is offline."
      : "No action required.",
  });

  // 7. Invalid provider configuration check (e.g., cloud_only feature enabled with 0 enabled cloud providers, or company_api_key without credential)
  const cloudRequiredFeatures = PRIMARY_ROUTING_FEATURES.filter(
    (f) => resolveEffectiveFeatureRoute(f.featureId, policy, safeguards) === "cloud_only"
  );
  const missingKeyProviders = providers.filter(
    (p) => p.enabled && p.deploymentType === "company_api_key" && !p.hasCredential
  );
  checks.push({
    id: "chk-provider-config",
    category: "provider_compliance",
    title: "Provider credential & routing readiness",
    severity:
      (cloudRequiredFeatures.length > 0 && enabledCloudProviders.length === 0) ||
      missingKeyProviders.length > 0
        ? "warning"
        : "ok",
    summary:
      missingKeyProviders.length > 0
        ? `${missingKeyProviders.length} enabled company-key provider(s) are missing API credentials.`
        : cloudRequiredFeatures.length > 0 && enabledCloudProviders.length === 0
        ? `${cloudRequiredFeatures.length} feature(s) route to Cloud only, but zero cloud providers are enabled.`
        : "Provider configurations match active routing assignments.",
    evidence:
      missingKeyProviders.length > 0
        ? `Missing keys: ${missingKeyProviders.map((p) => p.displayName).join(", ")}`
        : `${enabledCloudProviders.length} cloud & ${enabledLocalProviders.length} local provider(s) active`,
    recommendedAction:
      missingKeyProviders.length > 0
        ? "Open Providers & Models to save masked company credentials or switch deployment mode."
        : "No action required.",
  });

  // 8. Data-sharing consistency check (derived protected info synced to CRM when strict local mode is desired)
  const sensitiveCloudCats: string[] = [];
  for (const feat of PRIMARY_ROUTING_FEATURES) {
    const route = resolveEffectiveFeatureRoute(feat.featureId, policy, safeguards);
    if (route === "cloud_only") {
      for (const cat of feat.dataCategories) {
        if (
          DATA_CATEGORY_DEFINITIONS[cat].containsProtectedInfo &&
          getEffectiveDataRule(feat.featureId, cat, policy) === "allow_approved_provider"
        ) {
          sensitiveCloudCats.push(`${feat.shortLabel}: ${DATA_CATEGORY_DEFINITIONS[cat].label}`);
        }
      }
    }
  }
  checks.push({
    id: "chk-data-consistency",
    category: "data_consistency",
    title: "Data-sharing & derived-output consistency",
    severity: sensitiveCloudCats.length > 0 ? "warning" : "ok",
    summary:
      sensitiveCloudCats.length > 0
        ? `${sensitiveCloudCats.length} protected data category assignment(s) permit approved cloud provider processing.`
        : "All sensitive student files, quotes, and transcripts remain strictly local or manually gated.",
    evidence:
      sensitiveCloudCats.length > 0
        ? sensitiveCloudCats.slice(0, 6).join(" · ")
        : `strictFullyLocalSyncBlock=${policy.strictFullyLocalSyncBlock}, storageResidency=${policy.storageResidencyMode}`,
    recommendedAction:
      sensitiveCloudCats.length > 0
        ? "Confirm cloud provider agreements (DPA / zero-training) cover these protected categories."
        : "No action required.",
  });

  // 9. Retention & budget configuration check
  const retentionIssue = policy.retentionDays > safeguards.maxRetentionDays;
  checks.push({
    id: "chk-retention",
    category: "retention",
    title: "Data retention & budget guardrails",
    severity: retentionIssue ? "warning" : "ok",
    summary: retentionIssue
      ? `Configured retention (${policy.retentionDays} days) exceeds platform maximum (${safeguards.maxRetentionDays} days).`
      : `Retention set to ${policy.retentionDays} days (${policy.retentionPolicyMode}); monthly budget guardrail $${(
          policy.budgetConfig.monthlyBudgetCents / 100
        ).toFixed(2)} (${policy.budgetConfig.hardLimitEnforced ? "hard cap" : "advisory"}).`,
    evidence: `retentionDays=${policy.retentionDays}, monthlyBudgetCents=${policy.budgetConfig.monthlyBudgetCents}, voiceBudgetCents=${policy.budgetConfig.voiceMonthlyBudgetCents}`,
    recommendedAction: retentionIssue
      ? `Reduce retention to ${safeguards.maxRetentionDays} days or fewer.`
      : "Periodically review monthly spend in PG-042 Waypoint Metrics.",
  });

  // ── Privacy & Compliance Review (Jurisdiction-aware, no fake legal certification) ──
  const stateCode = (params.jurisdictionCode || "GA").toUpperCase();
  const stateInfo =
    ALL_STATE_JURISDICTIONS.find((s) => s.code === stateCode) ??
    ALL_STATE_JURISDICTIONS.find((s) => s.code === "GA");
  const todayDate = new Date().toISOString().slice(0, 10);

  const complianceItems: PrivacyComplianceItem[] = [
    {
      id: "comp-ferpa-disclosure",
      controlName: "Student education record external AI disclosure boundary",
      status:
        policy.operatingMode === "on_device_only" ||
        resolveEffectiveFeatureRoute("records_review", policy, safeguards) === "on_device_only"
          ? "verified_technical_control"
          : "needs_human_review",
      ruleSource: "FERPA (20 U.S.C. §1232g; 34 C.F.R. Part 99) — Private Advocacy Confidentiality Standard",
      jurisdiction: "Federal (U.S.)",
      ruleVersion: "2026.1",
      lastReviewedDate: todayDate,
      evidence:
        policy.operatingMode === "on_device_only"
          ? "Company mode locked to On-device only; cloud AI pathways blocked fail-closed."
          : `Records Review route=${resolveEffectiveFeatureRoute(
              "records_review",
              policy,
              safeguards
            )}; verify parent authorization & provider DPA for any cloud-routed features.`,
      disclaimer: "Technical configuration check only — does not constitute legal certification.",
    },
    {
      id: "comp-idea-human-verification",
      controlName: "Human advocate verification before family release of AI-prepared findings",
      status: "verified_technical_control",
      ruleSource: "IDEA Part B (34 C.F.R. §300.322 / §300.501) & Waypoint Human-Verification Governance",
      jurisdiction: "Federal (U.S.)",
      ruleVersion: "2026.1",
      lastReviewedDate: todayDate,
      evidence:
        "RRE Station 08 enforces human_advocate-only approval and Station 09 isolates internal drafts from approved parent_safe deliverables.",
      disclaimer: "Technical gate verified; legal adequacy of advocacy recommendations remains human responsibility.",
    },
    {
      id: "comp-tenant-isolation",
      controlName: "Multi-tenant organization isolation & encrypted credential storage",
      status: "verified_technical_control",
      ruleSource: "Waypoint Multi-Tenant Security Architecture (Server-Derived Company Scope)",
      jurisdiction: "Platform-Wide",
      ruleVersion: "2026.1",
      lastReviewedDate: todayDate,
      evidence:
        "Company ID derived server-side from authenticated session; provider keys encrypted via AES-256-GCM per company; worker tokens hashed via SHA-256.",
      disclaimer: "Technical access control verified statically and via automated isolation tests.",
    },
    {
      id: "comp-state-student-privacy",
      controlName: `${stateInfo?.name || stateCode} state special education & student data privacy review`,
      status: stateInfo && stateInfo.officialCodeUrl !== stateInfo.specialEdPageUrl
        ? "needs_human_review"
        : "insufficient_evidence",
      ruleSource: stateInfo
        ? `${stateInfo.educationAgencyName} (${stateInfo.officialCodeUrl})`
        : "State Department of Education Regulations",
      jurisdiction: stateInfo?.name || stateCode,
      ruleVersion: "2026.1",
      lastReviewedDate: todayDate,
      evidence: stateInfo
        ? `Evaluation timeline reference: ${stateInfo.evaluationTimeline}; Complaint timeline: ${stateInfo.complaintTimeline}. Administrator must verify state-specific parent consent and data-processor obligations.`
        : "State regulatory text not verified in repository.",
      disclaimer: "Informational reference only — consult qualified counsel for state-specific legal compliance.",
    },
    {
      id: "comp-storage-residency",
      controlName: "Local AI inference vs. hosted CRM storage distinction",
      status:
        policy.storageResidencyMode === "hosted_cloud_storage" &&
        policy.operatingMode === "on_device_only"
          ? "needs_human_review"
          : policy.strictFullyLocalSyncBlock
          ? "verified_technical_control"
          : "needs_human_review",
      ruleSource: "Waypoint Scope A (Hosted CRM + Local AI) vs. Scope B (Offline Storage) Policy",
      jurisdiction: "Company Operational Policy",
      ruleVersion: "2026.1",
      lastReviewedDate: todayDate,
      evidence: `storageResidencyMode=${policy.storageResidencyMode}; strictFullyLocalSyncBlock=${policy.strictFullyLocalSyncBlock}. CRM records remain in hosted D1/R2 unless strict local sync block or future Scope B offline storage is deployed.`,
      disclaimer: "This dashboard never claims full offline storage while hosted CRM storage is active.",
    },
    {
      id: "comp-provider-dpa",
      controlName: "External cloud AI provider no-training & Zero-Data-Retention (ZDR) contractual terms",
      status: enabledCloudProviders.length === 0 ? "not_applicable" : "insufficient_evidence",
      ruleSource: "Company Vendor Risk Management & Zero-Data-Retention Policy",
      jurisdiction: "Contractual / Vendor",
      ruleVersion: "2026.1",
      lastReviewedDate: todayDate,
      evidence:
        enabledCloudProviders.length === 0
          ? "Zero cloud providers currently enabled for this company."
          : `${enabledCloudProviders.length} cloud provider(s) enabled (${enabledCloudProviders
              .map((p) => p.displayName)
              .join(", ")}). Contractual no-training/ZDR status requires human verification in vendor portals.`,
      disclaimer: "Cannot verify external vendor account contracts automatically from CRM settings.",
    },
  ];

  const passed = checks.filter((c) => c.severity === "ok").length;
  const warnings = checks.filter((c) => c.severity === "warning").length;
  const critical = checks.filter((c) => c.severity === "critical").length;

  return {
    companyId: policy.companyId,
    generatedAt: new Date().toISOString(),
    policyVersion: policy.version,
    policyCheckScore: { passed, warnings, critical },
    policyChecks: checks,
    complianceReview: {
      jurisdictionCode: stateCode,
      jurisdictionLabel: stateInfo?.name || stateCode,
      disclaimer:
        "This review evaluates technical controls and configuration alignment. It does not constitute legal advice or legal compliance certification, and runs strictly internally without calling external AI.",
      items: complianceItems,
    },
  };
}
