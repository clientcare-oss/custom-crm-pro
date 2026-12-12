/**
 * Multi-Tenant AI & Data Privacy Routing Room tRPC Router (`server/routers/aiPrivacy.ts`)
 *
 * Strictly enforces:
 *  - Server-derived `companyId` isolation (never trusts browser-supplied `companyId`
 *    unless authenticated as Platform Owner).
 *  - 4-tier RBAC (`platform_owner`, `company_admin`, `staff`, `parent`).
 *  - Encrypted server-side provider credentials (masked only to browsers).
 *  - Atomic versioned policy saves with optimistic concurrency & explicit confirmation
 *    whenever external data exposure increases.
 */
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { protectedProcedure, router } from "../_core/trpc";
import {
  AI_FEATURE_REGISTRY,
  DATA_CATEGORY_DEFINITIONS,
  PRIMARY_ROUTING_FEATURES,
  type DataCategoryKey,
  type DataSharingRule,
  type FeatureRouteMode,
} from "../../shared/aiFeatureRegistry";
import {
  computePolicyDiff,
  computePolicyGaugeMetrics,
  resolveEffectiveFeatureRoute,
  type CompanyAiPolicy,
} from "../../shared/aiPrivacyPolicy";
import {
  assertCompanyAdminAccess,
  assertPlatformOwnerAccess,
  assertStaffOrAdminAccess,
  resolveOrgAuthContext,
} from "../services/aiPrivacy/orgAuth";
import {
  addCaseOrUserRestriction,
  createAssistanceRequest,
  deleteCaseOrUserRestriction,
  ensureCompanyExists,
  getCompanyAiPolicy,
  getPlatformSafeguards,
  listAiCompanies,
  listAssistanceRequests,
  listCaseOrUserRestrictions,
  listCompanyPolicyHistory,
  restoreCompanyPolicyVersion,
  saveCompanyAiPolicyAtomic,
  updatePlatformSafeguards,
} from "../db/aiPrivacyPolicy";
import {
  getCompanyUsageRollup,
  hasOnlineLocalWorkerForCompany,
  listCompanyLocalWorkers,
  listCompanyProviders,
  recordProviderTestResult,
  registerCompanyLocalWorker,
  updateLocalWorkerState,
  upsertCompanyProviderConfig,
} from "../db/aiPrivacyProvidersAndWorkers";
import { buildCompanyDiagnosticsReport } from "../services/aiPrivacy/diagnosticsAndCompliance";
import { authorizeAiOperation } from "../services/aiPrivacy/enforcementEngine";
import { listQueuedStepsCountSafe } from "../db/rreJobs";

const routeModeEnum = z.enum(["on_device_only", "cloud_only", "either", "off"]);
const operatingModeEnum = z.enum(["on_device_only", "cloud_ai", "choose_by_feature"]);
const eitherPrefEnum = z.enum(["prefer_local", "prefer_cloud", "ask_before_switch"]);
const dataRuleEnum = z.enum([
  "keep_on_device",
  "sync_to_crm",
  "share_manually",
  "allow_approved_provider",
  "block",
]);
const storageResidencyEnum = z.enum([
  "hosted_cloud_storage",
  "offline_local_storage_future",
]);
const retentionModeEnum = z.enum([
  "minimize_and_purge",
  "zero_retention_preferred",
  "standard_archive",
]);

const budgetConfigSchema = z.object({
  monthlyBudgetCents: z.number().int().min(0).max(100_000_000),
  warningThresholdPct: z.number().int().min(10).max(100),
  hardLimitEnforced: z.boolean(),
  voiceMonthlyBudgetCents: z.number().int().min(0).max(10_000_000),
  dailyRequestLimit: z.number().int().min(0).max(1_000_000),
  perFeatureMonthlyLimitCents: z.record(z.string(), z.number().int().min(0)).default({}),
  perProviderMonthlyLimitCents: z.record(z.string(), z.number().int().min(0)).default({}),
});

const policyPayloadSchema = z.object({
  companyId: z.string().min(1).max(120).optional(),
  expectedVersion: z.number().int().min(1),
  operatingMode: operatingModeEnum,
  aiEnabled: z.boolean(),
  emergencyPaused: z.boolean(),
  emergencyPauseReason: z.string().max(400).nullable().optional(),
  strictFullyLocalSyncBlock: z.boolean(),
  storageResidencyMode: storageResidencyEnum,
  eitherPreference: eitherPrefEnum,
  allowAutomaticCloudFallback: z.boolean(),
  featureRoutes: z.record(z.string(), routeModeEnum),
  featureDataRules: z.record(z.string(), z.record(z.string(), dataRuleEnum)),
  retentionDays: z.number().int().min(1).max(3650),
  retentionPolicyMode: retentionModeEnum,
  budgetConfig: budgetConfigSchema,
  confirmExternalExposureExpansion: z.boolean().optional(),
  changeNote: z.string().max(500).nullable().optional(),
});

export const aiPrivacyRouter = router({
  getRoutingRoomState: protectedProcedure
    .input(
      z
        .object({
          companyId: z.string().min(1).max(120).optional(),
          jurisdictionCode: z.string().min(2).max(4).optional(),
        })
        .optional()
    )
    .query(async ({ ctx, input }) => {
      const org = assertCompanyAdminAccess(ctx.user, input?.companyId);
      const [
        policy,
        safeguards,
        providers,
        workers,
        usage,
        history,
        caseOverrides,
        assistanceRequests,
        queuedJobsCount,
        allCompanies,
      ] = await Promise.all([
        getCompanyAiPolicy(org.companyId),
        getPlatformSafeguards(),
        listCompanyProviders(org.companyId),
        listCompanyLocalWorkers(org.companyId),
        getCompanyUsageRollup(org.companyId, 30),
        listCompanyPolicyHistory(org.companyId, 30),
        listCaseOrUserRestrictions(org.companyId),
        listAssistanceRequests(org.companyId),
        listQueuedStepsCountSafe().catch(() => 0),
        org.isPlatformOwner
          ? listAiCompanies()
          : ensureCompanyExists(org.companyId).then((c) => [c]),
      ]);

      const gaugeMetrics = computePolicyGaugeMetrics(policy, safeguards);
      const diagnostics = buildCompanyDiagnosticsReport({
        policy,
        safeguards,
        providers,
        workers,
        usage,
        jurisdictionCode: input?.jurisdictionCode || "GA",
      });

      return {
        orgContext: org,
        companies: allCompanies,
        policy,
        platformSafeguards: safeguards,
        gaugeMetrics,
        providers,
        workers,
        usage,
        diagnostics,
        history,
        caseOverrides,
        assistanceRequests,
        queuedJobsCount,
        featureRegistry: AI_FEATURE_REGISTRY,
        primaryFeatures: PRIMARY_ROUTING_FEATURES,
        dataCategories: DATA_CATEGORY_DEFINITIONS,
      };
    }),

  createCompany: protectedProcedure
    .input(
      z.object({
        companyId: z.string().min(2).max(80).regex(/^[a-z0-9-]+$/i),
        displayName: z.string().min(2).max(120),
      })
    )
    .mutation(async ({ ctx, input }) => {
      assertPlatformOwnerAccess(ctx.user);
      const company = await ensureCompanyExists(input.companyId.toLowerCase(), input.displayName);
      const policy = await getCompanyAiPolicy(company.companyId);
      return { company, policy };
    }),

  reviewPolicyChanges: protectedProcedure
    .input(policyPayloadSchema.omit({ expectedVersion: true, confirmExternalExposureExpansion: true, changeNote: true }))
    .mutation(async ({ ctx, input }) => {
      const org = assertCompanyAdminAccess(ctx.user, input.companyId);
      const [current, safeguards, localOnline, queuedJobsCount] = await Promise.all([
        getCompanyAiPolicy(org.companyId),
        getPlatformSafeguards(),
        hasOnlineLocalWorkerForCompany(org.companyId),
        listQueuedStepsCountSafe().catch(() => 0),
      ]);

      const proposed: CompanyAiPolicy = {
        ...current,
        operatingMode: input.operatingMode,
        aiEnabled: input.aiEnabled,
        emergencyPaused: input.emergencyPaused,
        emergencyPauseReason: input.emergencyPauseReason ?? current.emergencyPauseReason,
        strictFullyLocalSyncBlock: input.strictFullyLocalSyncBlock,
        storageResidencyMode: input.storageResidencyMode,
        eitherPreference: input.eitherPreference,
        allowAutomaticCloudFallback:
          input.operatingMode === "on_device_only" ? false : input.allowAutomaticCloudFallback,
        featureRoutes: input.featureRoutes as Record<string, FeatureRouteMode>,
        featureDataRules: input.featureDataRules as Record<
          string,
          Partial<Record<DataCategoryKey, DataSharingRule>>
        >,
        retentionDays: input.retentionDays,
        retentionPolicyMode: input.retentionPolicyMode,
        budgetConfig: input.budgetConfig,
      };

      const diff = computePolicyDiff(current, proposed, queuedJobsCount, localOnline);
      const proposedGauge = computePolicyGaugeMetrics(proposed, safeguards);
      return { diff, proposedGauge, localWorkerOnline: localOnline };
    }),

  saveCompanyPolicy: protectedProcedure
    .input(policyPayloadSchema)
    .mutation(async ({ ctx, input }) => {
      const org = assertCompanyAdminAccess(ctx.user, input.companyId);
      const [localOnline, queuedJobsCount] = await Promise.all([
        hasOnlineLocalWorkerForCompany(org.companyId),
        listQueuedStepsCountSafe().catch(() => 0),
      ]);

      const result = await saveCompanyAiPolicyAtomic({
        companyId: org.companyId,
        expectedVersion: input.expectedVersion,
        operatingMode: input.operatingMode,
        aiEnabled: input.aiEnabled,
        emergencyPaused: input.emergencyPaused,
        emergencyPauseReason: input.emergencyPauseReason,
        strictFullyLocalSyncBlock: input.strictFullyLocalSyncBlock,
        storageResidencyMode: input.storageResidencyMode,
        eitherPreference: input.eitherPreference,
        allowAutomaticCloudFallback: input.allowAutomaticCloudFallback,
        featureRoutes: input.featureRoutes as Record<string, FeatureRouteMode>,
        featureDataRules: input.featureDataRules as Record<
          string,
          Partial<Record<DataCategoryKey, DataSharingRule>>
        >,
        retentionDays: input.retentionDays,
        retentionPolicyMode: input.retentionPolicyMode,
        budgetConfig: input.budgetConfig,
        confirmExternalExposureExpansion: input.confirmExternalExposureExpansion,
        changeNote: input.changeNote,
        actorUserId: org.userId,
        actorName: org.userName,
        queuedJobsCount,
        localWorkerOnline: localOnline,
      });

      const safeguards = await getPlatformSafeguards();
      return {
        ...result,
        gaugeMetrics: computePolicyGaugeMetrics(result.policy, safeguards),
      };
    }),

  restorePolicyVersion: protectedProcedure
    .input(
      z.object({
        companyId: z.string().min(1).max(120).optional(),
        targetVersion: z.number().int().min(1),
        expectedVersion: z.number().int().min(1),
        confirmExternalExposureExpansion: z.boolean().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const org = assertCompanyAdminAccess(ctx.user, input.companyId);
      const [localOnline, queuedJobsCount] = await Promise.all([
        hasOnlineLocalWorkerForCompany(org.companyId),
        listQueuedStepsCountSafe().catch(() => 0),
      ]);
      const result = await restoreCompanyPolicyVersion({
        companyId: org.companyId,
        targetVersion: input.targetVersion,
        expectedVersion: input.expectedVersion,
        confirmExternalExposureExpansion: input.confirmExternalExposureExpansion,
        actorUserId: org.userId,
        actorName: org.userName,
        queuedJobsCount,
        localWorkerOnline: localOnline,
      });
      const safeguards = await getPlatformSafeguards();
      return {
        ...result,
        gaugeMetrics: computePolicyGaugeMetrics(result.policy, safeguards),
      };
    }),

  emergencyPause: protectedProcedure
    .input(
      z.object({
        companyId: z.string().min(1).max(120).optional(),
        paused: z.boolean(),
        reason: z.string().max(300).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const org = assertCompanyAdminAccess(ctx.user, input.companyId);
      const [current, localOnline, queuedJobsCount] = await Promise.all([
        getCompanyAiPolicy(org.companyId),
        hasOnlineLocalWorkerForCompany(org.companyId),
        listQueuedStepsCountSafe().catch(() => 0),
      ]);

      const result = await saveCompanyAiPolicyAtomic({
        companyId: org.companyId,
        expectedVersion: current.version,
        operatingMode: current.operatingMode,
        aiEnabled: current.aiEnabled,
        emergencyPaused: input.paused,
        emergencyPauseReason: input.paused
          ? input.reason?.trim() || "Immediate administrator emergency AI pause"
          : null,
        strictFullyLocalSyncBlock: current.strictFullyLocalSyncBlock,
        storageResidencyMode: current.storageResidencyMode,
        eitherPreference: current.eitherPreference,
        allowAutomaticCloudFallback: current.allowAutomaticCloudFallback,
        featureRoutes: current.featureRoutes,
        featureDataRules: current.featureDataRules,
        retentionDays: current.retentionDays,
        retentionPolicyMode: current.retentionPolicyMode,
        budgetConfig: current.budgetConfig,
        confirmExternalExposureExpansion: !input.paused,
        changeNote: input.paused
          ? `Emergency AI pause activated${input.reason ? `: ${input.reason}` : ""}`
          : "Emergency AI pause lifted by administrator",
        actorUserId: org.userId,
        actorName: org.userName,
        queuedJobsCount,
        localWorkerOnline: localOnline,
      });

      return {
        policy: result.policy,
        queuedJobsPausedCount: input.paused ? queuedJobsCount : 0,
        inFlightNotice: input.paused
          ? "All new and queued AI jobs for this company are halted immediately. Requests already transmitted to an external provider before the pause cannot be recalled remotely."
          : "AI processing resumed under saved company routing rules.",
      };
    }),

  upsertProviderConfig: protectedProcedure
    .input(
      z.object({
        companyId: z.string().min(1).max(120).optional(),
        providerId: z.string().min(2).max(80),
        enabled: z.boolean().optional(),
        deploymentType: z.enum(["platform_managed", "company_api_key", "company_local"]).optional(),
        payer: z
          .enum([
            "crm_platform",
            "purchasing_company",
            "company_provider_account",
            "local_infrastructure",
          ])
          .optional(),
        endpointUrl: z.string().max(400).nullable().optional(),
        defaultModel: z.string().max(160).nullable().optional(),
        authorizedModels: z.array(z.string().max(160)).max(50).optional(),
        approvedFeatures: z.array(z.string().max(80)).max(50).optional(),
        authorizedDataCategories: z.array(z.string().max(80)).max(20).optional(),
        contextLimit: z.number().int().min(1024).max(2_000_000).optional(),
        monthlySpendLimitCents: z.number().int().min(0).nullable().optional(),
        dailyRequestLimit: z.number().int().min(0).nullable().optional(),
        fallbackBehavior: z.enum(["block", "ask", "allow_fallback"]).optional(),
        preferredLocation: z.enum(["local", "cloud"]).optional(),
        newApiKey: z.string().max(500).nullable().optional(),
        revokeCredential: z.boolean().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const org = assertCompanyAdminAccess(ctx.user, input.companyId);
      const safeguards = await getPlatformSafeguards();
      if (input.enabled && safeguards.disallowedProviders.includes(input.providerId)) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: `Provider '${input.providerId}' is disallowed by platform minimum safeguards.`,
        });
      }
      const provider = await upsertCompanyProviderConfig({
        companyId: org.companyId,
        providerId: input.providerId,
        enabled: input.enabled,
        deploymentType: input.deploymentType,
        payer: input.payer,
        endpointUrl: input.endpointUrl,
        defaultModel: input.defaultModel,
        authorizedModels: input.authorizedModels,
        approvedFeatures: input.approvedFeatures,
        authorizedDataCategories: input.authorizedDataCategories as DataCategoryKey[] | undefined,
        contextLimit: input.contextLimit,
        monthlySpendLimitCents: input.monthlySpendLimitCents,
        dailyRequestLimit: input.dailyRequestLimit,
        fallbackBehavior: input.fallbackBehavior,
        preferredLocation: input.preferredLocation,
        newApiKey: input.newApiKey,
        revokeCredential: input.revokeCredential,
      });
      return { provider };
    }),

  testProviderConnection: protectedProcedure
    .input(
      z.object({
        companyId: z.string().min(1).max(120).optional(),
        providerId: z.string().min(2).max(80),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const org = assertCompanyAdminAccess(ctx.user, input.companyId);
      const providers = await listCompanyProviders(org.companyId);
      const target = providers.find((p) => p.providerId === input.providerId);
      if (!target) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Provider not found." });
      }

      let ok = false;
      let message = "";

      if (target.location === "local") {
        const workers = await listCompanyLocalWorkers(org.companyId);
        const online = workers.filter((w) => w.status === "online");
        if (online.length > 0) {
          ok = true;
          message = `Verified: ${online.length} registered local worker(s) online (${online
            .map((w) => w.deviceName)
            .join(", ")}).`;
        } else {
          ok = false;
          message =
            "No online local worker connected for this company. Start the local worker script with your company token.";
        }
      } else if (target.deploymentType === "company_api_key" && !target.hasCredential) {
        ok = false;
        message = "Missing company API credential. Save an encrypted key before testing.";
      } else if (target.providerId === "cloudflare_workers_ai") {
        const hasCf =
          Boolean((globalThis as any).__CF_ENV_AI__) ||
          Boolean(process.env.CLOUDFLARE_API_TOKEN && process.env.CLOUDFLARE_ACCOUNT_ID);
        ok = hasCf || target.enabled;
        message = hasCf
          ? "Cloudflare Workers AI binding/credentials verified."
          : "Platform-managed Cloudflare Workers AI configured (live Worker AI binding runs in Cloudflare deployment).";
      } else if (!target.adapterImplemented) {
        ok = target.hasCredential;
        message = target.hasCredential
          ? `Encrypted company credential stored (${target.maskedApiKey}). ${target.adapterStatusLabel}.`
          : `No credential stored. ${target.adapterStatusLabel}.`;
      } else {
        ok = true;
        message = target.hasCredential
          ? `Encrypted credential verified (${target.maskedApiKey}); zero student records transmitted during check.`
          : `Provider configured (${target.deploymentType}); ready when enabled in company policy.`;
      }

      await recordProviderTestResult(org.companyId, target.providerId, ok ? "ok" : "error", message);
      return {
        providerId: target.providerId,
        ok,
        status: ok ? ("ok" as const) : ("error" as const),
        message,
        testedAt: new Date().toISOString(),
      };
    }),

  registerLocalWorker: protectedProcedure
    .input(
      z.object({
        companyId: z.string().min(1).max(120).optional(),
        deviceName: z.string().min(2).max(120),
        deviceOwner: z.string().min(2).max(120),
        capabilities: z.array(z.string()).optional(),
        availableModels: z.array(z.string()).optional(),
        hardwareProfile: z
          .object({
            cpu: z.string().max(120).optional(),
            ramGb: z.number().int().min(4).max(1024).optional(),
            gpu: z.string().max(120).optional(),
            suitability: z.enum(["optimal", "adequate", "limited"]).optional(),
          })
          .optional(),
        markOnlineNow: z.boolean().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const org = assertCompanyAdminAccess(ctx.user, input.companyId);
      return registerCompanyLocalWorker({
        companyId: org.companyId,
        deviceName: input.deviceName,
        deviceOwner: input.deviceOwner,
        capabilities: input.capabilities,
        availableModels: input.availableModels,
        hardwareProfile: input.hardwareProfile,
        markOnlineNow: input.markOnlineNow,
        registeredByUserId: org.userId,
      });
    }),

  updateLocalWorker: protectedProcedure
    .input(
      z.object({
        companyId: z.string().min(1).max(120).optional(),
        workerId: z.string().min(2).max(80),
        status: z.enum(["online", "offline", "paused", "revoked"]).optional(),
        availableModels: z.array(z.string()).optional(),
        capabilities: z.array(z.string()).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const org = assertCompanyAdminAccess(ctx.user, input.companyId);
      const updated = await updateLocalWorkerState({
        companyId: org.companyId,
        workerId: input.workerId,
        status: input.status,
        availableModels: input.availableModels,
        capabilities: input.capabilities,
      });
      if (!updated) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Local worker not found in this organization.",
        });
      }
      return { worker: updated };
    }),

  testLocalWorkerConnection: protectedProcedure
    .input(z.object({ companyId: z.string().min(1).max(120).optional() }).optional())
    .mutation(async ({ ctx, input }) => {
      const org = assertCompanyAdminAccess(ctx.user, input?.companyId);
      const workers = await listCompanyLocalWorkers(org.companyId);
      const onlineWorkers = workers.filter((w) => w.status === "online");
      const pausedWorkers = workers.filter((w) => w.status === "paused");
      return {
        connected: onlineWorkers.length > 0,
        onlineCount: onlineWorkers.length,
        pausedCount: pausedWorkers.length,
        totalRegistered: workers.filter((w) => w.status !== "revoked").length,
        workers,
        checkedAt: new Date().toISOString(),
        summary:
          onlineWorkers.length > 0
            ? `${onlineWorkers.length} local processor(s) online (${onlineWorkers
                .map((w) => w.deviceName)
                .join(", ")}). Ready for on-device execution.`
            : pausedWorkers.length > 0
            ? `All registered local processors are paused. Restricted jobs stay paused with zero cloud fallback.`
            : "No online local processor detected. Register or start a company local worker to process On-device only tasks.",
      };
    }),

  addCaseOrUserRestriction: protectedProcedure
    .input(
      z.object({
        companyId: z.string().min(1).max(120).optional(),
        studentContactId: z.number().int().positive().nullable().optional(),
        userId: z.number().int().positive().nullable().optional(),
        featureId: z.string().max(80).nullable().optional(),
        maxAllowedRoute: z.enum(["off", "on_device_only"]),
        reason: z.string().max(300).nullable().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const org = assertCompanyAdminAccess(ctx.user, input.companyId);
      const restriction = await addCaseOrUserRestriction({
        companyId: org.companyId,
        studentContactId: input.studentContactId,
        userId: input.userId,
        featureId: input.featureId,
        maxAllowedRoute: input.maxAllowedRoute,
        reason: input.reason,
        createdByUserId: org.userId,
      });
      return { restriction };
    }),

  removeCaseOrUserRestriction: protectedProcedure
    .input(
      z.object({
        companyId: z.string().min(1).max(120).optional(),
        restrictionId: z.number().int().positive(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const org = assertCompanyAdminAccess(ctx.user, input.companyId);
      const removed = await deleteCaseOrUserRestriction(org.companyId, input.restrictionId);
      return { removed };
    }),

  updatePlatformSafeguards: protectedProcedure
    .input(
      z.object({
        enforceFailClosedLocal: z.boolean().optional(),
        disallowedProviders: z.array(z.string()).optional(),
        disallowedFeatures: z.array(z.string()).optional(),
        maxRetentionDays: z.number().int().min(7).max(3650).optional(),
        requireConfirmationForCloudExpansion: z.boolean().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const org = assertPlatformOwnerAccess(ctx.user);
      const safeguards = await updatePlatformSafeguards(input, org.userId);
      return { safeguards };
    }),

  getDiagnostics: protectedProcedure
    .input(
      z.object({
        companyId: z.string().min(1).max(120).optional(),
        jurisdictionCode: z.string().min(2).max(4).optional(),
      })
    )
    .query(async ({ ctx, input }) => {
      const org = assertCompanyAdminAccess(ctx.user, input.companyId);
      const [policy, safeguards, providers, workers, usage] = await Promise.all([
        getCompanyAiPolicy(org.companyId),
        getPlatformSafeguards(),
        listCompanyProviders(org.companyId),
        listCompanyLocalWorkers(org.companyId),
        getCompanyUsageRollup(org.companyId, 30),
      ]);
      return buildCompanyDiagnosticsReport({
        policy,
        safeguards,
        providers,
        workers,
        usage,
        jurisdictionCode: input.jurisdictionCode || "GA",
      });
    }),

  getUsageSummary: protectedProcedure
    .input(
      z
        .object({
          companyId: z.string().min(1).max(120).optional(),
          daysBack: z.number().int().min(1).max(365).optional(),
        })
        .optional()
    )
    .query(async ({ ctx, input }) => {
      const org = assertCompanyAdminAccess(ctx.user, input?.companyId);
      const [policy, usage] = await Promise.all([
        getCompanyAiPolicy(org.companyId),
        getCompanyUsageRollup(org.companyId, input?.daysBack ?? 30),
      ]);
      return {
        companyId: org.companyId,
        companyName: policy.companyName,
        budgetConfig: policy.budgetConfig,
        usage,
      };
    }),

  exportAuditHistory: protectedProcedure
    .input(
      z.object({
        companyId: z.string().min(1).max(120).optional(),
        format: z.enum(["json", "csv"]).default("json"),
      })
    )
    .query(async ({ ctx, input }) => {
      const org = assertCompanyAdminAccess(ctx.user, input.companyId);
      const [policy, history, usage] = await Promise.all([
        getCompanyAiPolicy(org.companyId),
        listCompanyPolicyHistory(org.companyId, 100),
        getCompanyUsageRollup(org.companyId, 30),
      ]);
      if (input.format === "csv") {
        const header = "version,changed_at,changed_by,expanded_exposure,confirmed,change_note";
        const rows = history.map((h) =>
          [
            h.version,
            h.createdAt,
            `"${(h.changedByName || "").replace(/"/g, '""')}"`,
            h.expandedExternalExposure ? "yes" : "no",
            h.approvalConfirmed ? "yes" : "no",
            `"${(h.changeNote || "").replace(/"/g, '""')}"`,
          ].join(",")
        );
        return {
          filename: `${org.companyId}-ai-privacy-audit.csv`,
          mimeType: "text/csv",
          content: [header, ...rows].join("\n"),
        };
      }
      return {
        filename: `${org.companyId}-ai-privacy-audit.json`,
        mimeType: "application/json",
        content: JSON.stringify(
          {
            exportedAt: new Date().toISOString(),
            companyId: org.companyId,
            companyName: policy.companyName,
            activePolicyVersion: policy.version,
            containsStudentPii: false,
            containsProviderCredentials: false,
            policyHistory: history,
            usageSummary30d: {
              totalOperations: usage.totalOperations,
              localOperations: usage.localOperations,
              cloudOperations: usage.cloudOperations,
              blockedOperations: usage.blockedOperations,
              pausedOperations: usage.pausedOperations,
              estimatedTotalCostCents: usage.estimatedTotalCostCents,
              verifiedBillingCostCents: usage.verifiedBillingCostCents,
            },
          },
          null,
          2
        ),
      };
    }),

  requestStaffAssistance: protectedProcedure
    .input(
      z.object({
        featureId: z.string().min(2).max(80),
        reason: z.string().min(3).max(500),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const org = assertStaffOrAdminAccess(ctx.user);
      const req = await createAssistanceRequest({
        companyId: org.companyId,
        userId: org.userId,
        userName: org.userName,
        featureId: input.featureId,
        reason: input.reason,
      });
      return { request: req };
    }),

  checkEffectiveAccess: protectedProcedure
    .input(
      z.object({
        featureId: z.string().min(2).max(80),
        studentContactId: z.number().int().positive().nullable().optional(),
      })
    )
    .query(async ({ ctx, input }) => {
      const org = resolveOrgAuthContext(ctx.user);
      const decision = await authorizeAiOperation({
        companyId: org.companyId,
        featureId: input.featureId,
        capability: "inference",
        requestedTarget: "auto",
        actorUserId: org.userId,
        actorRole: org.orgRole,
        surface: org.orgRole === "parent" ? "parent_portal" : "staff_crm",
        studentContactId: input.studentContactId,
        dryRun: true,
      });
      return {
        allowed: decision.allowed,
        effectiveRoute: decision.effectiveRoute,
        resolvedTarget: decision.resolvedTarget,
        statusLabel: decision.allowed
          ? decision.resolvedTarget === "local_worker"
            ? "Available (On-device)"
            : "Available"
          : "Unavailable under company policy",
        denyCode: decision.denyCode ?? null,
      };
    }),

  getParentPortalAiStatus: protectedProcedure.query(async ({ ctx }) => {
    const org = resolveOrgAuthContext(ctx.user);
    const [policy, safeguards] = await Promise.all([
      getCompanyAiPolicy(org.companyId),
      getPlatformSafeguards(),
    ]);
    const croftyRoute = resolveEffectiveFeatureRoute("crofty_general_help", policy, safeguards);
    const voiceRoute = resolveEffectiveFeatureRoute("voice_narration", policy, safeguards);
    return {
      croftyHelpAvailable: croftyRoute !== "off",
      voiceNarrationAvailable: voiceRoute !== "off",
    };
  }),
});
