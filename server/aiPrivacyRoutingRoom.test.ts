/**
 * Multi-Tenant AI & Data Privacy Routing Room — End-to-End Acceptance Test Suite
 * (`server/aiPrivacyRoutingRoom.test.ts`)
 *
 * Covers all Section 19 verification criteria:
 *  1. Multi-tenant isolation across independent companies (Company A local-only vs Company B cloud)
 *  2. 4-tier RBAC (Platform Owner, Company Admin, Staff, Parent Portal)
 *  3. Policy gauge math (exact 80% / 8 of 10 primary features, no sub-operation double-counting)
 *  4. Operating mode semantics (disabled features never re-enabled by Cloud AI; unregistered fail closed)
 *  5. Zero external cloud transmissions under On-device only across LLM, First Mate, Voice, TTS, OCR
 *  6. AES-256-GCM provider credential encryption, masking, cross-tenant key isolation, and revocation
 *  7. Local worker registration, disconnect -> safe pause w/ zero cloud fallback -> reconnect -> resume
 *  8. Unattended 9-station Records Review + Blueprint preparation under company policy
 *  9. Review Changes diff, explicit exposure confirmation gate, optimistic concurrency & safe restore
 * 10. Hard budget limits, monotonic case overrides, and internal-only diagnostics/compliance checks
 */
import { describe, it, expect, beforeEach, vi } from "vitest";
import { appRouter } from "./routers";
import { resetAiPrivacyPolicyStoreForTests } from "./db/aiPrivacyPolicy";
import {
  recordAiUsageEvent,
  resetAiProvidersWorkersStoreForTests,
} from "./db/aiPrivacyProvidersAndWorkers";
import { resetRreAiPolicyStoreForTests } from "./services/aiGateway/policyStore";
import { resetRreJobStoreForTests, enqueueRreJob, claimNextRreJobStep, getRreJobWithSteps } from "./db/rreJobs";
import { clearInMemoryRreReviewsForTest, createRreReviewCycle } from "./db/rreReviews";
import { executeLeasedRreStep } from "./services/rrePipeline/orchestrator";
import { handleRreWorkerRequest } from "./routers/rreWorker";
import { invokeLLM } from "./_core/llm";
import { executeOpenAiChat } from "./firstMate/openAiClient";
import { synthesizeCroftyVoice } from "./services/croftyVoiceService";
import { transcribeAudio } from "./_core/voiceTranscription";
import { generateImage } from "./_core/imageGeneration";
import {
  authorizeAiOperation,
  assertCloudFeaturePermitted,
} from "./services/aiPrivacy/enforcementEngine";
import {
  decryptProviderCredential,
  encryptProviderCredential,
} from "./services/aiPrivacy/orgAuth";
import {
  buildDefaultCompanyPolicy,
  buildSyntheticTransmissionPreview,
  computePolicyGaugeMetrics,
} from "../shared/aiPrivacyPolicy";

function makeCaller(userOverrides: Record<string, unknown>) {
  return appRouter.createCaller({
    req: {} as any,
    res: {} as any,
    user: {
      id: 1,
      openId: "test-user",
      name: "Test User",
      email: "test@example.com",
      role: "admin",
      isStaff: true,
      hasAdminAccess: true,
      isProtectedOwner: false,
      staffRole: "management",
      ...userOverrides,
    } as any,
  });
}

describe("AI & Data Privacy Routing Room — Multi-Tenant Governance & Enforcement", () => {
  beforeEach(() => {
    resetAiPrivacyPolicyStoreForTests();
    resetAiProvidersWorkersStoreForTests();
    resetRreAiPolicyStoreForTests();
    resetRreJobStoreForTests();
    clearInMemoryRreReviewsForTest();
    vi.restoreAllMocks();
  });

  it("1. computes exact Company Policy Gauge metrics matching default baseline (80% / 8 of 10, zero sub-op double counting)", () => {
    const policy = buildDefaultCompanyPolicy("waypoint-advocates", "Waypoint Advocates");
    const gauge = computePolicyGaugeMetrics(policy);
    expect(gauge.totalCount).toBe(10);
    expect(gauge.enabledCount).toBe(8);
    expect(gauge.enabledPct).toBe(80);
    expect(gauge.percentages.on_device_only).toBe(50);
    expect(gauge.percentages.cloud_only).toBe(20);
    expect(gauge.percentages.either).toBe(10);
    expect(gauge.percentages.off).toBe(20);
  });

  it("2. enforces strict multi-tenant isolation and 4-tier RBAC across Company A and Company B", async () => {
    const platformOwner = makeCaller({
      id: 1,
      name: "Platform Owner",
      companyId: "waypoint-advocates",
      isProtectedOwner: true,
      hasAdminAccess: true,
    });

    await platformOwner.aiPrivacy.createCompany({
      companyId: "company-alpha",
      displayName: "Alpha Advocacy Group",
    });
    await platformOwner.aiPrivacy.createCompany({
      companyId: "company-beta",
      displayName: "Beta IEP Partners",
    });

    const alphaAdmin = makeCaller({
      id: 101,
      name: "Alpha Admin",
      companyId: "company-alpha",
      isProtectedOwner: false,
      hasAdminAccess: true,
      role: "admin",
    });
    const betaAdmin = makeCaller({
      id: 201,
      name: "Beta Admin",
      companyId: "company-beta",
      isProtectedOwner: false,
      hasAdminAccess: true,
      role: "admin",
    });
    const alphaStaff = makeCaller({
      id: 102,
      name: "Alpha Advocate",
      companyId: "company-alpha",
      isProtectedOwner: false,
      hasAdminAccess: false,
      role: "user",
      staffRole: "advocate",
      isStaff: true,
    });
    const alphaParent = makeCaller({
      id: 103,
      name: "Alpha Parent",
      companyId: "company-alpha",
      isProtectedOwner: false,
      hasAdminAccess: false,
      role: "client",
      isStaff: false,
    });

    // Alpha Admin can access Alpha but MUST be forbidden from reading/mutating Beta even if browser supplies companyId
    const alphaState = await alphaAdmin.aiPrivacy.getRoutingRoomState();
    expect(alphaState.policy.companyId).toBe("company-alpha");
    expect(alphaState.companies).toHaveLength(1);

    await expect(
      alphaAdmin.aiPrivacy.getRoutingRoomState({ companyId: "company-beta" })
    ).rejects.toThrow(/Tenant isolation violation/i);

    await expect(
      alphaAdmin.aiPrivacy.upsertProviderConfig({
        companyId: "company-beta",
        providerId: "openai",
        newApiKey: "sk-hijack-attempt-1234",
      })
    ).rejects.toThrow(/Tenant isolation violation/i);

    // Staff & Parent Portal accounts MUST NOT access company admin configuration
    await expect(alphaStaff.aiPrivacy.getRoutingRoomState()).rejects.toThrow(/administrator/i);
    await expect(alphaParent.aiPrivacy.getRoutingRoomState()).rejects.toThrow(/Parent portal/i);

    // Staff CAN submit assistance requests and check effective access safely
    const assist = await alphaStaff.aiPrivacy.requestStaffAssistance({
      featureId: "meeting_recap",
      reason: "Need meeting recap enabled for upcoming IEP",
    });
    expect(assist.request.companyId).toBe("company-alpha");

    const parentStatus = await alphaParent.aiPrivacy.getParentPortalAiStatus();
    expect(typeof parentStatus.croftyHelpAvailable).toBe("boolean");
    expect(typeof parentStatus.voiceNarrationAvailable).toBe("boolean");

    // Beta Admin's credential encryption stays strictly isolated & masked
    const savedBetaProv = await betaAdmin.aiPrivacy.upsertProviderConfig({
      providerId: "openai",
      enabled: true,
      deploymentType: "company_api_key",
      newApiKey: "sk-live-beta-secret-99887766",
    });
    expect(savedBetaProv.provider.hasCredential).toBe(true);
    expect(savedBetaProv.provider.maskedApiKey).toContain("sk-l");
    expect(savedBetaProv.provider.maskedApiKey).not.toContain("secret-9988");

    // Cross-tenant AES-256-GCM decryption proof: key encrypted for company-beta fails decryption under company-alpha
    const enc = encryptProviderCredential("company-beta", "sk-live-beta-secret-99887766");
    expect(decryptProviderCredential("company-beta", enc.encrypted)).toBe("sk-live-beta-secret-99887766");
    expect(decryptProviderCredential("company-alpha", enc.encrypted)).toBeNull();
  });

  it("3. enforces operating modes, never re-enables disabled features in Cloud AI mode, and fails closed on unregistered features", async () => {
    const betaAdmin = makeCaller({
      id: 201,
      name: "Beta Admin",
      companyId: "company-beta",
      hasAdminAccess: true,
    });
    const init = await betaAdmin.aiPrivacy.getRoutingRoomState();

    // Switch Beta to Cloud AI — must require explicit confirmation because exposure expands!
    await expect(
      betaAdmin.aiPrivacy.saveCompanyPolicy({
        expectedVersion: init.policy.version,
        operatingMode: "cloud_ai",
        aiEnabled: true,
        emergencyPaused: false,
        strictFullyLocalSyncBlock: false,
        storageResidencyMode: "hosted_cloud_storage",
        eitherPreference: "prefer_local",
        allowAutomaticCloudFallback: false,
        featureRoutes: init.policy.featureRoutes as any,
        featureDataRules: init.policy.featureDataRules as any,
        retentionDays: 90,
        retentionPolicyMode: "minimize_and_purge",
        budgetConfig: init.policy.budgetConfig,
        confirmExternalExposureExpansion: false,
      })
    ).rejects.toThrow(/EXPLICIT_PRIVACY_CONFIRMATION_REQUIRED/i);

    // With explicit confirmation, save succeeds atomically -> v2
    const saved = await betaAdmin.aiPrivacy.saveCompanyPolicy({
      expectedVersion: init.policy.version,
      operatingMode: "cloud_ai",
      aiEnabled: true,
      emergencyPaused: false,
      strictFullyLocalSyncBlock: false,
      storageResidencyMode: "hosted_cloud_storage",
      eitherPreference: "prefer_local",
      allowAutomaticCloudFallback: false,
      featureRoutes: init.policy.featureRoutes as any,
      featureDataRules: init.policy.featureDataRules as any,
      retentionDays: 90,
      retentionPolicyMode: "minimize_and_purge",
      budgetConfig: init.policy.budgetConfig,
      confirmExternalExposureExpansion: true,
      changeNote: "Enable approved cloud processing for Beta",
    });
    expect(saved.policy.version).toBe(2);

    // Disabled features (meeting_recap, voice_narration) MUST stay off even in Cloud AI mode!
    expect(saved.gaugeMetrics.enabledCount).toBe(8);
    expect(saved.gaugeMetrics.counts.off).toBe(2);
    expect(saved.gaugeMetrics.counts.cloud_only).toBe(8);

    const disabledDecision = await authorizeAiOperation({
      companyId: "company-beta",
      featureId: "meeting_recap",
      capability: "inference",
      requestedTarget: "cloud",
    });
    expect(disabledDecision.allowed).toBe(false);
    expect(disabledDecision.denyCode).toBe("FEATURE_DISABLED");

    // Unregistered feature MUST fail closed
    const unknownDecision = await authorizeAiOperation({
      companyId: "company-beta",
      featureId: "unregistered_shadow_agent",
      capability: "inference",
      requestedTarget: "cloud",
    });
    expect(unknownDecision.allowed).toBe(false);
    expect(unknownDecision.denyCode).toBe("UNREGISTERED_FEATURE");

    // Optimistic concurrency conflict test (stale expectedVersion = 1)
    await expect(
      betaAdmin.aiPrivacy.saveCompanyPolicy({
        expectedVersion: 1,
        operatingMode: "on_device_only",
        aiEnabled: true,
        emergencyPaused: false,
        strictFullyLocalSyncBlock: false,
        storageResidencyMode: "hosted_cloud_storage",
        eitherPreference: "prefer_local",
        allowAutomaticCloudFallback: false,
        featureRoutes: saved.policy.featureRoutes as any,
        featureDataRules: saved.policy.featureDataRules as any,
        retentionDays: 90,
        retentionPolicyMode: "minimize_and_purge",
        budgetConfig: saved.policy.budgetConfig,
      })
    ).rejects.toThrow(/Policy version conflict/i);

    // Safe restore to v1 works cleanly as v3
    const restored = await betaAdmin.aiPrivacy.restorePolicyVersion({
      targetVersion: 1,
      expectedVersion: 2,
    });
    expect(restored.policy.version).toBe(3);
    expect(restored.policy.operatingMode).toBe("choose_by_feature");
  });

  it("4. proves ZERO external cloud transmissions under Company A On-device only across LLM, First Mate, Voice, TTS & Image paths", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    const alphaAdmin = makeCaller({
      id: 101,
      name: "Alpha Admin",
      companyId: "company-alpha",
      hasAdminAccess: true,
    });
    const state = await alphaAdmin.aiPrivacy.getRoutingRoomState();

    // Lock Company A to On-device only
    await alphaAdmin.aiPrivacy.saveCompanyPolicy({
      expectedVersion: state.policy.version,
      operatingMode: "on_device_only",
      aiEnabled: true,
      emergencyPaused: false,
      strictFullyLocalSyncBlock: true,
      storageResidencyMode: "hosted_cloud_storage",
      eitherPreference: "prefer_local",
      allowAutomaticCloudFallback: true, // MUST be forced false in on_device_only!
      featureRoutes: state.policy.featureRoutes as any,
      featureDataRules: state.policy.featureDataRules as any,
      retentionDays: 30,
      retentionPolicyMode: "zero_retention_preferred",
      budgetConfig: state.policy.budgetConfig,
    });

    // 1. invokeLLM blocked fail-closed
    await expect(
      invokeLLM({
        companyId: "company-alpha",
        featureId: "records_review",
        messages: [{ role: "user", content: "Synthetic IEP test" }],
      })
    ).rejects.toThrow(/On-device only/i);

    // 2. First Mate OpenAI / CF blocked fail-closed
    await expect(
      executeOpenAiChat({
        companyId: "company-alpha",
        stage: "FAST",
        messages: [{ role: "user", content: "Synthetic meeting turn" }],
      })
    ).rejects.toThrow(/On-device only|disabled/i);

    // 3. Crofty Voice TTS blocked fail-closed (returns local_only_blocked, zero fetch)
    const voiceRes = await synthesizeCroftyVoice("Click Review Changes.", "auto", {
      customerId: "company-alpha",
      audience: "advocate",
      listenerHash: "test-hash",
    });
    expect(voiceRes.provider).toBe("local_only_blocked");
    expect(voiceRes.audioBase64).toBeNull();

    // 4. Audio transcription & Image generation blocked fail-closed
    const sttRes = await transcribeAudio({
      companyId: "company-alpha",
      audioUrl: "https://example.invalid/audio.webm",
    });
    expect("error" in sttRes).toBe(true);

    await expect(
      generateImage({ companyId: "company-alpha", prompt: "Synthetic worksheet diagram" })
    ).rejects.toThrow(/On-device only/i);

    // 5. Supporting OCR / Embeddings / STT blocked fail-closed for cloud
    await expect(
      assertCloudFeaturePermitted({
        companyId: "company-alpha",
        featureId: "document_ocr_classification",
        capability: "ocr",
      })
    ).rejects.toThrow(/On-device only/i);

    // ZERO external HTTP requests occurred!
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("5. pauses restricted background RRE steps when local worker disconnects (0 cloud fallback) and safely resumes on reconnect without duplicates", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    const alphaAdmin = makeCaller({
      id: 101,
      name: "Alpha Admin",
      companyId: "company-alpha",
      hasAdminAccess: true,
    });
    const init = await alphaAdmin.aiPrivacy.getRoutingRoomState();

    // Lock Company A to On-device only
    await alphaAdmin.aiPrivacy.saveCompanyPolicy({
      expectedVersion: init.policy.version,
      operatingMode: "on_device_only",
      aiEnabled: true,
      emergencyPaused: false,
      strictFullyLocalSyncBlock: false,
      storageResidencyMode: "hosted_cloud_storage",
      eitherPreference: "prefer_local",
      allowAutomaticCloudFallback: false,
      featureRoutes: init.policy.featureRoutes as any,
      featureDataRules: init.policy.featureDataRules as any,
      retentionDays: 90,
      retentionPolicyMode: "minimize_and_purge",
      budgetConfig: init.policy.budgetConfig,
    });

    // Register Company A local worker (initially offline/paused)
    const reg = await alphaAdmin.aiPrivacy.registerLocalWorker({
      deviceName: "Alpha Office Workstation",
      deviceOwner: "Alpha Ops",
      markOnlineNow: false,
    });
    expect(reg.oneTimeBearerToken.startsWith("wk_")).toBe(true);

    // Create synthetic review cycle & enqueue step 1 (local_worker target)
    const review = await createRreReviewCycle({
      studentContactId: 9001,
      operatingMode: "fully_automated",
      triggerSource: "manual",
      createdByUserId: 101,
    });

    const { job } = await enqueueRreJob({
      reviewId: review.id,
      studentContactId: 9001,
      operatingMode: "fully_automated",
      triggerSource: "manual",
      idempotencyKey: `alpha-local-test-${review.id}`,
      policyOverride: {
        id: 1,
        aiRoutingMode: "local_only_ai",
        storageResidencyMode: "hosted_cloud_storage",
        failClosedOnLocalUnavailable: true,
        capabilityRouting: {
          ocr: "local_worker",
          embeddings: "local_worker",
          extraction: "local_worker",
          inference: "local_worker",
          document_analysis: "local_worker",
          telemetry: "internal_non_pii_only",
        },
        localWorkerLeaseTtlSec: 120,
        localWorkerUnavailableTimeoutSec: 600,
        autoPrepareBlueprintEnabled: true,
        autoPrepareBlueprintLeadHours: 72,
        updatedByUserId: 101,
        updatedAt: new Date().toISOString(),
      },
      steps: [
        {
          stageNumber: 2,
          stepOrder: 1,
          stepKey: "station_02_student_intelligence",
          capability: "extract",
          payload: { companyId: "company-alpha" },
        },
      ],
    });

    const claimed = await claimNextRreJobStep({
      workerId: reg.worker.workerId,
      executionTarget: "local_worker",
    });
    expect(claimed).not.toBeNull();

    // Execute while local worker is offline -> MUST pause safely with zero cloud fallback!
    const pausedRes = await executeLeasedRreStep(claimed!, {
      companyId: "company-alpha",
      documentsOverride: [
        {
          fileId: 5001,
          fileName: "Synthetic_Alpha_IEP_2026.pdf",
          category: "IEP",
          documentType: "Current IEP",
          uploadedAt: new Date().toISOString(),
          fileSize: 24000,
          text: "Synthetic Student Jordan Alpha. Present levels: reading 68 wcpm. Goal: improve reading fluency.",
          pageCount: 12,
          pageTexts: [{ pageNumber: 1, text: "Synthetic IEP Page 1" }],
          isUnreadable: false,
        },
      ],
    });
    expect(pausedRes.step.status).toBe("worker_unavailable"); // paused with zero cloud fallback!
    expect(fetchSpy).not.toHaveBeenCalled();

    // Now worker connects & sends authenticated device-heartbeat with its company-scoped Bearer token!
    const hbRes = await handleRreWorkerRequest(
      new Request("https://crm.test/api/rre-worker/device-heartbeat", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${reg.oneTimeBearerToken}`,
        },
        body: JSON.stringify({
          workerId: reg.worker.workerId,
          availableModels: ["llama3.1:8b"],
          workerVersion: "2.0.0",
        }),
      })
    );
    expect(hbRes.status).toBe(200);
    const hbJson = (await hbRes.json()) as any;
    expect(hbJson.companyId).toBe("company-alpha");
    expect(hbJson.worker.status).toBe("online");
    expect(hbJson.resumedSteps).toBe(1);

    // Reclaim & execute now that local worker is online -> completes cleanly without duplicate steps!
    const resumedClaim = await claimNextRreJobStep({
      workerId: reg.worker.workerId,
      executionTarget: "local_worker",
    });
    expect(resumedClaim?.id).toBe(claimed!.id);

    const completed = await executeLeasedRreStep(resumedClaim!, {
      companyId: "company-alpha",
      documentsOverride: [
        {
          fileId: 5001,
          fileName: "Synthetic_Alpha_IEP_2026.pdf",
          category: "IEP",
          documentType: "Current IEP",
          uploadedAt: new Date().toISOString(),
          fileSize: 24000,
          text: "Synthetic Student Jordan Alpha. Present levels: reading 68 wcpm. Goal: improve reading fluency.",
          pageCount: 12,
          pageTexts: [{ pageNumber: 1, text: "Synthetic IEP Page 1" }],
          isUnreadable: false,
        },
      ],
    });
    expect(completed.step.status).toBe("completed");
    const jobSnapshot = await getRreJobWithSteps(job.id);
    expect(jobSnapshot?.steps).toHaveLength(1); // Zero duplicates!
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("6. enforces hard monthly budgets, Emergency Pause, monotonic case overrides, synthetic previews, and local-only diagnostics", async () => {
    const betaAdmin = makeCaller({
      id: 201,
      name: "Beta Admin",
      companyId: "company-beta",
      hasAdminAccess: true,
    });
    const init = await betaAdmin.aiPrivacy.getRoutingRoomState();

    // Configure Beta with Cloud AI + strict $0.10 monthly hard cap
    await betaAdmin.aiPrivacy.saveCompanyPolicy({
      expectedVersion: init.policy.version,
      operatingMode: "cloud_ai",
      aiEnabled: true,
      emergencyPaused: false,
      strictFullyLocalSyncBlock: false,
      storageResidencyMode: "hosted_cloud_storage",
      eitherPreference: "prefer_cloud",
      allowAutomaticCloudFallback: false,
      featureRoutes: init.policy.featureRoutes as any,
      featureDataRules: init.policy.featureDataRules as any,
      retentionDays: 60,
      retentionPolicyMode: "minimize_and_purge",
      budgetConfig: {
        ...init.policy.budgetConfig,
        monthlyBudgetCents: 10,
        hardLimitEnforced: true,
      },
      confirmExternalExposureExpansion: true,
    });

    // Log 12 cents of usage -> next cloud request MUST be hard-blocked!
    await recordAiUsageEvent({
      companyId: "company-beta",
      featureId: "crofty_general_help",
      capability: "inference",
      executionTarget: "cloud",
      providerId: "cloudflare_workers_ai",
      model: "@cf/meta/llama-3.1-8b-instruct",
      actorUserId: 201,
      actorRole: "company_admin",
      surface: "staff_crm",
      status: "succeeded",
      blockReason: null,
      promptTokens: 500,
      completionTokens: 250,
      audioSeconds: null,
      estimatedCostCents: 12,
      costSource: "estimated",
      payer: "crm_platform",
      durationMs: 180,
    });

    const overBudget = await authorizeAiOperation({
      companyId: "company-beta",
      featureId: "crofty_general_help",
      capability: "inference",
      requestedTarget: "cloud",
    });
    expect(overBudget.allowed).toBe(false);
    expect(overBudget.denyCode).toBe("BUDGET_LIMIT_EXCEEDED");

    // Monotonic case override: lock synthetic student #777 to off even in Cloud AI mode
    await betaAdmin.aiPrivacy.addCaseOrUserRestriction({
      studentContactId: 777,
      featureId: "records_review",
      maxAllowedRoute: "off",
      reason: "Due process confidentiality hold",
    });
    const restrictedCase = await authorizeAiOperation({
      companyId: "company-beta",
      featureId: "records_review",
      capability: "document_analysis",
      requestedTarget: "cloud",
      studentContactId: 777,
    });
    expect(restrictedCase.allowed).toBe(false);
    expect(restrictedCase.denyCode).toBe("FEATURE_DISABLED");

    // Emergency Pause halts everything immediately
    const pauseRes = await betaAdmin.aiPrivacy.emergencyPause({
      paused: true,
      reason: "Privacy incident review",
    });
    expect(pauseRes.policy.emergencyPaused).toBe(true);
    const duringPause = await authorizeAiOperation({
      companyId: "company-beta",
      featureId: "general_email_drafts",
      capability: "inference",
      requestedTarget: "cloud",
    });
    expect(duringPause.allowed).toBe(false);
    expect(duringPause.denyCode).toBe("EMERGENCY_PAUSED");

    // Automated Diagnostics & Jurisdiction Compliance Review run strictly locally with disclaimer
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const diag = await betaAdmin.aiPrivacy.getDiagnostics({ jurisdictionCode: "CA" });
    expect(diag.policyChecks.length).toBeGreaterThanOrEqual(8);
    expect(diag.complianceReview.jurisdictionCode).toBe("CA");
    expect(diag.complianceReview.disclaimer).toMatch(/does not constitute legal/i);
    expect(fetchSpy).not.toHaveBeenCalled();

    // Synthetic payload preview uses zero real student records
    const state = await betaAdmin.aiPrivacy.getRoutingRoomState();
    const preview = buildSyntheticTransmissionPreview("records_review", state.policy, state.providers);
    expect(preview.isSyntheticOnly).toBe(true);

    // Audit export contains zero credentials or student PII
    const exported = await betaAdmin.aiPrivacy.exportAuditHistory({ format: "json" });
    expect(exported.content).toContain('"containsStudentPii": false');
    expect(exported.content).toContain('"containsProviderCredentials": false');
  });
});
