import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { z } from "zod";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";
import {
  resetStaffAccessMemoryToDefaults,
  upsertStaffAccessProfile,
} from "./_core/staffAccess";
import { invokeLLM } from "./_core/llm";
import { authorizeStorageKeyAccess } from "./_core/storageProxy";
import {
  tryWorkersAiToMarkdown,
  tryScannedPdfImageOcr,
} from "./services/pdfOcrFallback";
import {
  AiGatewayError,
  analyzeDocumentStructured,
  assertCloudCallPermitted,
  clearInternalAiTelemetryLogForTests,
  extractOcrPages,
  formatAdminAiPolicyView,
  generateEmbeddings,
  getInternalAiTelemetryLog,
  getRreAiPolicyConfig,
  invokeStructuredWithSchema,
  recordAiTelemetry,
  resetRreAiPolicyStoreForTests,
  resolveExecutionTargetForCapability,
  updateRreAiPolicyConfig,
} from "./services/aiGateway";
import {
  createRreReviewCycle,
  finalizeAndLockRreReview,
  getRreReviewById,
  getRreStageArtifact,
  listReviewCyclesForStudent,
  listRreAuditLog,
  listRreQaExceptions,
  recordHumanReviewApproval,
  recordRreQaException,
  clearInMemoryRreReviewsForTest,
  updateRreReviewWithOptimisticLock,
  upsertRreStageArtifact,
} from "./db/rreReviews";
import {
  claimNextRreJobStep,
  completeRreJobStep,
  enqueueRreJob,
  failRreJobStep,
  getRreJobWithSteps,
  heartbeatRreJobStep,
  markTimedOutLocalStepsUnavailable,
  resetRreJobStoreForTests,
  verifyWorkerArtifactGrant,
} from "./db/rreJobs";
import { handleRreWorkerRequest } from "./routers/rreWorker";

const SYNTHETIC_STUDENT_ID = 910001;
const SYNTHETIC_STUDENT_B_ID = 910002;

function createAdminContext(): TrpcContext {
  return {
    user: {
      id: 9060114,
      openId: "user_3HamsO4oLoKLKOnDi9BR16e6RZW",
      email: "byron@waypointadvocates.com",
      name: "Byron Honea",
      loginMethod: "clerk",
      role: "admin",
      createdAt: new Date(),
      updatedAt: new Date(),
      lastSignedIn: new Date(),
    },
    req: { protocol: "https", headers: {} } as any,
    res: { clearCookie: () => {} } as any,
  };
}

function createCallCenterContext(): TrpcContext {
  return {
    user: {
      id: 9060250,
      openId: "user_3KPhcRBro_wyatt",
      email: "wyatt.smith@waypointadvocates.com",
      name: "Wyatt Smith",
      loginMethod: "clerk",
      role: "user",
      createdAt: new Date(),
      updatedAt: new Date(),
      lastSignedIn: new Date(),
    },
    req: { protocol: "https", headers: {} } as any,
    res: { clearCookie: () => {} } as any,
  };
}

function createAdvocateContext(): TrpcContext {
  return {
    user: {
      id: 9060991,
      openId: "synthetic-advocate-openid",
      email: "synthetic.advocate@waypointadvocates.com",
      name: "Synthetic Advocate",
      loginMethod: "clerk",
      role: "user",
      createdAt: new Date(),
      updatedAt: new Date(),
      lastSignedIn: new Date(),
    },
    req: { protocol: "https", headers: {} } as any,
    res: { clearCookie: () => {} } as any,
  };
}

function createParentClientContext(): TrpcContext {
  return {
    user: {
      id: 5001,
      openId: "synthetic-parent-openid",
      email: "synthetic.parent@example.test",
      name: "Synthetic Parent",
      loginMethod: "clerk",
      role: "client",
      createdAt: new Date(),
      updatedAt: new Date(),
      lastSignedIn: new Date(),
    },
    req: { protocol: "https", headers: {} } as any,
    res: { clearCookie: () => {} } as any,
  };
}

describe("Phase 01: Records Review Engine Architecture Foundation", () => {
  const originalWorkerToken = process.env.RRE_LOCAL_WORKER_TOKEN;
  const originalJwtSecret = process.env.JWT_SECRET;
  const originalRoutingModeEnv = process.env.RRE_AI_ROUTING_MODE;
  const originalCfAi = (globalThis as any).__CF_ENV_AI__;

  beforeEach(() => {
    clearInMemoryRreReviewsForTest();
    resetRreJobStoreForTests();
    resetRreAiPolicyStoreForTests();
    clearInternalAiTelemetryLogForTests();
    resetStaffAccessMemoryToDefaults();
    delete process.env.RRE_LOCAL_WORKER_TOKEN;
    delete process.env.RRE_AI_ROUTING_MODE;
    process.env.JWT_SECRET = "phase01-synthetic-test-jwt-secret-0123456789abcdef";
    delete (globalThis as any).__CF_ENV_AI__;
  });

  afterEach(() => {
    if (originalWorkerToken !== undefined) process.env.RRE_LOCAL_WORKER_TOKEN = originalWorkerToken;
    else delete process.env.RRE_LOCAL_WORKER_TOKEN;
    if (originalJwtSecret !== undefined) process.env.JWT_SECRET = originalJwtSecret;
    else delete process.env.JWT_SECRET;
    if (originalRoutingModeEnv !== undefined) process.env.RRE_AI_ROUTING_MODE = originalRoutingModeEnv;
    else delete process.env.RRE_AI_ROUTING_MODE;
    if (originalCfAi !== undefined) (globalThis as any).__CF_ENV_AI__ = originalCfAi;
    else delete (globalThis as any).__CF_ENV_AI__;
    vi.restoreAllMocks();
  });

  // ─── 1. Multi-Cycle Reviews, Optimistic Locking, Human-Only Approval & Immutability ───

  describe("Multi-Cycle Versioned Review Store & Immutable Audit Log", () => {
    it("enforces optimistic concurrency, human-only approval gate, finalized immutability, and supplemental history", async () => {
      const cycle1 = await createRreReviewCycle({
        studentContactId: SYNTHETIC_STUDENT_ID,
        operatingMode: "fully_automated",
        triggerSource: "blueprint_safety_net",
        actorType: "background_automation",
        actorName: "Blueprint Safety Net",
      });

      expect(cycle1.cycleNumber).toBe(1);
      expect(cycle1.reviewKind).toBe("comprehensive");
      expect(cycle1.version).toBe(1);
      expect(cycle1.humanVerificationStatus).toBe("unverified");
      expect(cycle1.approvalStatus).toBe("unapproved");
      expect(cycle1.releaseStatus).toBe("unreleased");

      // Automated process must NEVER mutate human verification status
      await expect(
        updateRreReviewWithOptimisticLock({
          reviewId: cycle1.id,
          expectedVersion: 1,
          actorType: "background_automation",
          actorName: "Auto Runner",
          patch: { humanVerificationStatus: "verified" },
        })
      ).rejects.toMatchObject({ code: "FORBIDDEN" });

      // Valid human update bumps version to 2
      const v2 = await updateRreReviewWithOptimisticLock({
        reviewId: cycle1.id,
        expectedVersion: 1,
        actorType: "human_advocate",
        actorUserId: 1,
        actorName: "Byron Honea",
        patch: { currentStep: 5, humanVerificationStatus: "in_review" },
      });
      expect(v2.version).toBe(2);

      // Stale version update throws CONFLICT
      await expect(
        updateRreReviewWithOptimisticLock({
          reviewId: cycle1.id,
          expectedVersion: 1,
          actorType: "human_advocate",
          actorUserId: 42,
          actorName: "Wyatt T.",
          patch: { currentStep: 6 },
        })
      ).rejects.toMatchObject({ code: "CONFLICT" });

      // Automated actor cannot approve on Station 08
      await expect(
        recordHumanReviewApproval({
          reviewId: cycle1.id,
          expectedVersion: 2,
          actorType: "background_automation",
          actorUserId: 1,
          actorName: "Background Automation",
          checklistConfirmedCount: 7,
          checklistRequiredCount: 7,
        })
      ).rejects.toMatchObject({ code: "FORBIDDEN" });

      // Incomplete human checklist rejected
      await expect(
        recordHumanReviewApproval({
          reviewId: cycle1.id,
          expectedVersion: 2,
          actorType: "human_advocate",
          actorUserId: 1,
          actorName: "Byron Honea",
          checklistConfirmedCount: 6,
          checklistRequiredCount: 7,
        })
      ).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });

      // Open unsupported exception blocks approval unless documented limitations acknowledged
      await recordRreQaException({
        reviewId: cycle1.id,
        exceptionCode: "EX-TEST-001",
        ruleKey: "missing_evidence",
        severity: "unsupported",
        message: "Missing latest speech progress report",
      });

      await expect(
        recordHumanReviewApproval({
          reviewId: cycle1.id,
          expectedVersion: 2,
          actorType: "human_advocate",
          actorUserId: 1,
          actorName: "Byron Honea",
          checklistConfirmedCount: 7,
          checklistRequiredCount: 7,
        })
      ).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });

      // Cannot finalize before human approval
      await expect(
        finalizeAndLockRreReview({
          reviewId: cycle1.id,
          expectedVersion: 2,
          actorType: "human_advocate",
          actorUserId: 1,
          actorName: "Byron Honea",
        })
      ).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });

      // Human advocate approves with documented limitation -> cryptographic hash recorded
      const approved = await recordHumanReviewApproval({
        reviewId: cycle1.id,
        expectedVersion: 2,
        actorType: "human_advocate",
        actorUserId: 1,
        actorEmployeeId: "emp-01",
        actorName: "Byron Honea",
        checklistConfirmedCount: 7,
        checklistRequiredCount: 7,
        allowDocumentedLimitations: true,
      });
      expect(approved.approvalStatus).toBe("approved");
      expect(approved.humanVerificationStatus).toBe("verified");
      expect(approved.approvalSnapshotHash).toMatch(/^[a-f0-9]{64}$/);
      expect(approved.version).toBe(3);

      // Finalize & lock read-only on Station 09
      const finalized = await finalizeAndLockRreReview({
        reviewId: cycle1.id,
        expectedVersion: 3,
        actorType: "human_advocate",
        actorUserId: 1,
        actorName: "Byron Honea",
      });
      expect(finalized.releaseStatus).toBe("finalized");
      expect(finalized.lockedAt).toBeTruthy();

      // Any mutation to finalized review or its stage artifacts is strictly rejected with CONFLICT
      await expect(
        updateRreReviewWithOptimisticLock({
          reviewId: cycle1.id,
          expectedVersion: finalized.version,
          actorType: "human_advocate",
          actorUserId: 1,
          actorName: "Byron Honea",
          patch: { handoffNotes: "post-lock tamper" },
        })
      ).rejects.toMatchObject({ code: "CONFLICT" });

      await expect(
        upsertRreStageArtifact({
          reviewId: cycle1.id,
          stageNumber: 5,
          stageKey: "iep_analysis",
          actorType: "human_advocate",
          workingPayload: { tampered: true },
        })
      ).rejects.toMatchObject({ code: "CONFLICT" });

      // Supplemental cycle preserves Cycle 1 history & links parentReviewId
      const cycle2 = await createRreReviewCycle({
        studentContactId: SYNTHETIC_STUDENT_ID,
        parentReviewId: cycle1.id,
        operatingMode: "assisted",
        actorType: "human_advocate",
        actorUserId: 1,
        actorName: "Byron Honea",
      });
      expect(cycle2.cycleNumber).toBe(2);
      expect(cycle2.reviewKind).toBe("supplemental");
      expect(cycle2.parentReviewId).toBe(cycle1.id);

      const history = await listReviewCyclesForStudent(SYNTHETIC_STUDENT_ID);
      expect(history).toHaveLength(2);
      expect(history[0].id).toBe(cycle2.id);
      expect(history[1].id).toBe(cycle1.id);
      expect(history[1].lockedAt).toBeTruthy();

      const audit = await listRreAuditLog(cycle1.id);
      expect(audit.map((a) => a.action)).toEqual([
        "review_cycle_created",
        "review_updated",
        "human_review_approved",
        "review_finalized_and_locked",
      ]);
    });

    it("protects human-confirmed stage artifacts from being overwritten by background automation", async () => {
      const review = await createRreReviewCycle({
        studentContactId: SYNTHETIC_STUDENT_ID,
        operatingMode: "assisted",
        actorType: "human_advocate",
        actorUserId: 1,
        actorName: "Byron Honea",
      });

      // Human advocate confirms Stage 05 working content
      await upsertRreStageArtifact({
        reviewId: review.id,
        stageNumber: 5,
        stageKey: "iep_analysis",
        actorType: "human_advocate",
        workingPayload: { verifiedSummary: "Human-verified reading goal deficiency" },
        humanConfirmedByUserId: 1,
      });

      // Background automation cannot spoof humanConfirmedByUserId
      await expect(
        upsertRreStageArtifact({
          reviewId: review.id,
          stageNumber: 5,
          stageKey: "iep_analysis",
          actorType: "background_automation",
          aiPreparedPayload: { draft: "auto" },
          humanConfirmedByUserId: 1,
        })
      ).rejects.toMatchObject({ code: "FORBIDDEN" });

      // Background automation updates aiPreparedJson WITHOUT clobbering human workingJson
      await upsertRreStageArtifact({
        reviewId: review.id,
        stageNumber: 5,
        stageKey: "iep_analysis",
        actorType: "local_worker",
        aiPreparedPayload: { refreshedDraft: "new local worker analysis" },
        workingPayload: { overwritten: true },
        aiProvider: "local_ollama",
        aiModel: "llama3.3:70b",
      });

      const artifact = await getRreStageArtifact(review.id, 5);
      expect(artifact).not.toBeNull();
      expect(JSON.parse(artifact!.workingJson)).toEqual({
        verifiedSummary: "Human-verified reading goal deficiency",
      });
      expect(JSON.parse(artifact!.aiPreparedJson!)).toEqual({
        refreshedDraft: "new local worker analysis",
      });
    });
  });

  // ─── 2. Provider-Independent Fail-Closed AI Gateway & LLM Repair ───

  describe("Fail-Closed Scope A AI Gateway & Repaired LLM Client", () => {
    it("forwards response_format, max_tokens, temperature, tools, and tool_choice on Cloudflare Workers AI binding", async () => {
      const runSpy = vi.fn().mockResolvedValue({
        response: JSON.stringify({ status: "ok", items: 3 }),
        usage: { prompt_tokens: 120, completion_tokens: 45, total_tokens: 165 },
      });
      (globalThis as any).__CF_ENV_AI__ = { run: runSpy };

      const result = await invokeLLM({
        capability: "inference",
        model: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
        messages: [{ role: "user", content: "Return JSON status." }],
        max_tokens: 2048,
        temperature: 0.15,
        response_format: { type: "json_object" },
        tools: [
          {
            type: "function",
            function: {
              name: "record_finding",
              description: "Records a finding",
              parameters: { type: "object", properties: {} },
            },
          },
        ],
        tool_choice: "auto",
      });

      expect(runSpy).toHaveBeenCalledTimes(1);
      const [modelArg, payloadArg] = runSpy.mock.calls[0];
      expect(modelArg).toBe("@cf/meta/llama-3.3-70b-instruct-fp8-fast");
      expect(payloadArg).toMatchObject({
        max_tokens: 2048,
        temperature: 0.15,
        response_format: { type: "json_object" },
        tool_choice: "auto",
      });
      expect(payloadArg.tools).toHaveLength(1);
      expect(result.usage?.total_tokens).toBe(165);
    });

    it("fails closed across ALL 6 AI surfaces in local_only_ai mode with ZERO cloud calls", async () => {
      const cfRunSpy = vi.fn();
      const cfToMdSpy = vi.fn();
      (globalThis as any).__CF_ENV_AI__ = {
        run: cfRunSpy,
        toMarkdown: cfToMdSpy,
      };
      const fetchSpy = vi.spyOn(globalThis, "fetch");

      // Admin attempts to switch to local_only_ai even while passing failClosedOnLocalUnavailable: false
      const policy = await updateRreAiPolicyConfig({
        aiRoutingMode: "local_only_ai",
        failClosedOnLocalUnavailable: false,
        storageResidencyMode: "hosted_cloud_storage",
        updatedByUserId: 1,
      });

      // Hard invariant: local_only_ai ALWAYS enforces failClosed = true and distinguishes Scope A from Scope B
      expect(policy.failClosedOnLocalUnavailable).toBe(true);
      const adminView = formatAdminAiPolicyView(policy);
      expect(adminView.scopeBoundaries.scopeA.activeMode).toBe("local_only_ai");
      expect(adminView.scopeBoundaries.scopeB.activeMode).toBe("hosted_cloud_storage");
      expect(adminView.scopeBoundaries.scopeB.localAiImpliesOfflineStorage).toBe(false);

      const sampleSchema = z.object({ ok: z.boolean() });

      // Surface 1: OCR (gateway + Workers AI toMarkdown + scanned image Vision OCR)
      await expect(extractOcrPages({ pages: [{ pageNumber: 1 }] })).rejects.toMatchObject({
        code: "LOCAL_WORKER_UNAVAILABLE",
      });
      await expect(
        tryWorkersAiToMarkdown(Buffer.from("%PDF-1.4\n"), "scan.pdf")
      ).rejects.toMatchObject({ code: "LOCAL_ONLY_FAIL_CLOSED" });
      await expect(
        tryScannedPdfImageOcr(Buffer.from("%PDF-1.4\n"), [1])
      ).rejects.toMatchObject({ code: "LOCAL_ONLY_FAIL_CLOSED" });

      // Surface 2: Embeddings
      await expect(
        generateEmbeddings({ texts: ["synthetic IEP reading goal"] })
      ).rejects.toMatchObject({ code: "LOCAL_WORKER_UNAVAILABLE" });

      // Surface 3: Extraction
      await expect(
        invokeStructuredWithSchema({
          capability: "extraction",
          schema: sampleSchema,
          messages: [{ role: "user", content: "Extract fields" }],
        })
      ).rejects.toMatchObject({ code: "LOCAL_WORKER_UNAVAILABLE" });

      // Surface 4: Inference (both gateway and direct invokeLLM)
      await expect(
        invokeStructuredWithSchema({
          capability: "inference",
          schema: sampleSchema,
          messages: [{ role: "user", content: "Infer gaps" }],
        })
      ).rejects.toMatchObject({ code: "LOCAL_WORKER_UNAVAILABLE" });
      await expect(
        invokeLLM({ messages: [{ role: "user", content: "Direct cloud bypass attempt" }] })
      ).rejects.toMatchObject({ code: "LOCAL_ONLY_FAIL_CLOSED" });

      // Surface 5: Document Analysis
      await expect(
        analyzeDocumentStructured({
          schema: sampleSchema,
          messages: [{ role: "user", content: "Analyze evaluation" }],
        })
      ).rejects.toMatchObject({ code: "LOCAL_WORKER_UNAVAILABLE" });

      // Surface 6: Telemetry (never leaves internal boundary, strictly rejects student PII)
      expect(resolveExecutionTargetForCapability("telemetry", policy)).toBe(
        "internal_non_pii_only"
      );
      await expect(assertCloudCallPermitted("telemetry", policy)).rejects.toMatchObject({
        code: "LOCAL_ONLY_FAIL_CLOSED",
      });
      expect(() =>
        recordAiTelemetry({
          capability: "inference",
          executionTarget: "local_worker",
          provider: "local",
          model: "llama3",
          durationMs: 120,
          promptTokens: 50,
          completionTokens: 20,
          success: true,
          errorCode: null,
          recordedAt: new Date().toISOString(),
          studentName: "Synthetic Child",
        } as any)
      ).toThrow(AiGatewayError);

      // Verify ZERO cloud calls occurred across all 6 surfaces
      expect(cfRunSpy).not.toHaveBeenCalled();
      expect(cfToMdSpy).not.toHaveBeenCalled();
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it("executes local worker inference with Zod validation and same-target JSON repair retry", async () => {
      await updateRreAiPolicyConfig({ aiRoutingMode: "local_only_ai" });
      const cloudSpy = vi.fn();
      let calls = 0;

      const outputSchema = z.object({
        goalCount: z.number().int().nonnegative(),
        needsReview: z.boolean(),
      });

      const res = await invokeStructuredWithSchema({
        capability: "document_analysis",
        schema: outputSchema,
        messages: [{ role: "user", content: "Analyze synthetic IEP goals" }],
        cloudExecutor: cloudSpy,
        localWorkerExecutor: async () => {
          calls++;
          if (calls === 1) {
            return {
              rawText: "```json\n{\"goalCount\": \"not-a-number\"}\n```",
              provider: "local_ollama",
              model: "qwen2.5:32b",
              promptTokens: 100,
              completionTokens: 25,
            };
          }
          return {
            rawText: "```json\n{\"goalCount\": 4, \"needsReview\": true}\n```",
            provider: "local_ollama",
            model: "qwen2.5:32b",
            promptTokens: 140,
            completionTokens: 20,
          };
        },
      });

      expect(cloudSpy).not.toHaveBeenCalled();
      expect(calls).toBe(2);
      expect(res.repaired).toBe(true);
      expect(res.executionTarget).toBe("local_worker");
      expect(res.data).toEqual({ goalCount: 4, needsReview: true });
      expect(res.promptTokens).toBe(240);

      const telemetry = getInternalAiTelemetryLog();
      expect(telemetry.length).toBeGreaterThanOrEqual(1);
      const last = telemetry[telemetry.length - 1];
      expect(last.success).toBe(true);
      expect(last.executionTarget).toBe("local_worker");
    });

    it("routes per-capability targets cleanly in controlled_hybrid mode", async () => {
      const hybrid = await updateRreAiPolicyConfig({
        aiRoutingMode: "controlled_hybrid",
        capabilityRouting: {
          ocr: "local_worker",
          embeddings: "local_worker",
          extraction: "local_worker",
          inference: "cloud",
          document_analysis: "cloud",
        },
      });

      expect(resolveExecutionTargetForCapability("ocr", hybrid)).toBe("local_worker");
      expect(resolveExecutionTargetForCapability("embeddings", hybrid)).toBe("local_worker");
      expect(resolveExecutionTargetForCapability("extraction", hybrid)).toBe("local_worker");
      expect(resolveExecutionTargetForCapability("inference", hybrid)).toBe("cloud");
      expect(resolveExecutionTargetForCapability("document_analysis", hybrid)).toBe("cloud");
      expect(resolveExecutionTargetForCapability("telemetry", hybrid)).toBe("internal_non_pii_only");
    });
  });

  // ─── 3. D1-Native Atomic Lease Queue & Outbound Local Pull-Worker Protocol ───

  describe("D1 Atomic Lease Queue & Authenticated Outbound Pull-Worker Protocol", () => {
    it("enforces idempotent enqueue, exclusive concurrent claim, step ordering, stale-lease recovery, and never fakes human approval", async () => {
      await updateRreAiPolicyConfig({ aiRoutingMode: "local_only_ai" });

      const review = await createRreReviewCycle({
        studentContactId: SYNTHETIC_STUDENT_ID,
        operatingMode: "fully_automated",
        triggerSource: "blueprint_safety_net",
        actorType: "background_automation",
        actorName: "Blueprint Safety Net",
      });

      const first = await enqueueRreJob({
        reviewId: review.id,
        studentContactId: SYNTHETIC_STUDENT_ID,
        operatingMode: "fully_automated",
        triggerSource: "blueprint_safety_net",
        idempotencyKey: `bp-safety-${review.id}-2026-12-08`,
        steps: [
          {
            stageNumber: 1,
            stepOrder: 0,
            stepKey: "ocr_chunk_1",
            capability: "ocr",
            payload: { fileKey: "client-files/synthetic-iep-910001.pdf", pages: [1, 2, 3] },
          },
          {
            stageNumber: 5,
            stepOrder: 1,
            stepKey: "iep_analysis",
            capability: "infer",
            payload: { stage: 5 },
          },
        ],
      });
      expect(first.deduplicated).toBe(false);
      expect(first.steps.every((s) => s.executionTarget === "local_worker")).toBe(true);

      // Idempotent duplicate enqueue returns exact same job
      const dup = await enqueueRreJob({
        reviewId: review.id,
        studentContactId: SYNTHETIC_STUDENT_ID,
        operatingMode: "fully_automated",
        triggerSource: "blueprint_safety_net",
        idempotencyKey: `bp-safety-${review.id}-2026-12-08`,
        steps: [
          { stageNumber: 1, stepOrder: 0, stepKey: "ocr_chunk_1", capability: "ocr" },
        ],
      });
      expect(dup.deduplicated).toBe(true);
      expect(dup.job.id).toBe(first.job.id);

      // Concurrent race between 2 workers: strictly 1 wins step 0, step 1 stays blocked by ordering
      const t0 = Date.parse("2026-12-08T16:00:00.000Z");
      const [claimA, claimB] = await Promise.all([
        claimNextRreJobStep({
          workerId: "worker-alpha",
          executionTarget: "local_worker",
          leaseTtlSec: 60,
          nowMs: t0,
        }),
        claimNextRreJobStep({
          workerId: "worker-beta",
          executionTarget: "local_worker",
          leaseTtlSec: 60,
          nowMs: t0,
        }),
      ]);
      const winners = [claimA, claimB].filter(Boolean);
      expect(winners).toHaveLength(1);
      const leased0 = winners[0]!;
      expect(leased0.stepKey).toBe("ocr_chunk_1");
      expect(leased0.attemptCount).toBe(1);

      // Hijacked heartbeat with wrong token rejected
      await expect(
        heartbeatRreJobStep({
          stepId: leased0.id,
          workerId: leased0.workerId!,
          leaseToken: "forged-token-0000000000000000",
        })
      ).rejects.toMatchObject({ code: "CONFLICT" });

      // Stale lease recovery: after 61s without heartbeat, worker-gamma reclaims step 0
      const reclaimed = await claimNextRreJobStep({
        workerId: "worker-gamma",
        executionTarget: "local_worker",
        leaseTtlSec: 60,
        nowMs: t0 + 61_000,
      });
      expect(reclaimed).not.toBeNull();
      expect(reclaimed!.id).toBe(leased0.id);
      expect(reclaimed!.workerId).toBe("worker-gamma");
      expect(reclaimed!.attemptCount).toBe(2);
      expect(reclaimed!.leaseToken).not.toBe(leased0.leaseToken);

      // Original worker's stale completion is strictly rejected
      await expect(
        completeRreJobStep({
          stepId: leased0.id,
          workerId: leased0.workerId!,
          leaseToken: leased0.leaseToken!,
          resultPayload: { pages: [] },
        })
      ).rejects.toMatchObject({ code: "CONFLICT" });

      // Reclaiming worker completes step 0 -> unlocks step 1
      await completeRreJobStep({
        stepId: reclaimed!.id,
        workerId: "worker-gamma",
        leaseToken: reclaimed!.leaseToken!,
        resultPayload: { extractedPages: 3 },
      });

      const leased1 = await claimNextRreJobStep({
        workerId: "worker-gamma",
        executionTarget: "local_worker",
        leaseTtlSec: 60,
        nowMs: t0 + 62_000,
      });
      expect(leased1?.stepKey).toBe("iep_analysis");

      await completeRreJobStep({
        stepId: leased1!.id,
        workerId: "worker-gamma",
        leaseToken: leased1!.leaseToken!,
        resultPayload: { findingsCount: 2 },
      });

      const hydrated = await getRreJobWithSteps(first.job.id);
      expect(hydrated?.job.status).toBe("completed");
      expect(hydrated?.job.progressPercent).toBe(100);

      // HARD INVARIANT: Automated job completion prepares the review but NEVER verifies or approves it
      const updatedReview = await getRreReviewById(review.id);
      expect(updatedReview?.preparationStatus).toBe("prepared");
      expect(updatedReview?.humanVerificationStatus).toBe("unverified");
      expect(updatedReview?.approvalStatus).toBe("unapproved");
      expect(updatedReview?.releaseStatus).toBe("unreleased");
    });

    it("emits explicit QA exceptions on terminal failure and unavailable local worker timeout without cloud fallback", async () => {
      await updateRreAiPolicyConfig({
        aiRoutingMode: "local_only_ai",
        localWorkerUnavailableTimeoutSec: 60,
      });

      const review = await createRreReviewCycle({
        studentContactId: SYNTHETIC_STUDENT_ID,
        operatingMode: "fully_automated",
        triggerSource: "manual",
        actorType: "human_advocate",
        actorUserId: 1,
        actorName: "Byron Honea",
      });

      const { job } = await enqueueRreJob({
        reviewId: review.id,
        studentContactId: SYNTHETIC_STUDENT_ID,
        operatingMode: "fully_automated",
        triggerSource: "manual",
        idempotencyKey: `timeout-test-${review.id}`,
        steps: [
          {
            stageNumber: 4,
            stepOrder: 0,
            stepKey: "eval_extraction",
            capability: "extract",
            maxAttempts: 2,
          },
        ],
      });

      // Advance time past localWorkerUnavailableTimeoutSec -> marks worker_unavailable + QA exception
      const timedOut = await markTimedOutLocalStepsUnavailable(Date.now() + 90_000);
      expect(timedOut).toHaveLength(1);
      expect(timedOut[0].status).toBe("worker_unavailable");
      expect(timedOut[0].errorCode).toBe("WORKER_UNAVAILABLE");

      const exceptions = await listRreQaExceptions(review.id);
      expect(exceptions.some((e) => e.ruleKey === "worker_unavailable" && e.severity === "unsupported")).toBe(true);

      const jobState = await getRreJobWithSteps(job.id);
      expect(jobState?.job.status).toBe("failed");

      // Also verify retryable transient failure requeues before terminal failure
      const review2 = await createRreReviewCycle({
        studentContactId: SYNTHETIC_STUDENT_B_ID,
        operatingMode: "assisted",
        actorType: "human_advocate",
        actorUserId: 1,
        actorName: "Byron Honea",
      });
      await enqueueRreJob({
        reviewId: review2.id,
        studentContactId: SYNTHETIC_STUDENT_B_ID,
        operatingMode: "assisted",
        triggerSource: "manual",
        idempotencyKey: `retry-test-${review2.id}`,
        steps: [
          {
            stageNumber: 5,
            stepOrder: 0,
            stepKey: "iep_infer",
            capability: "infer",
            maxAttempts: 2,
          },
        ],
      });

      const firstClaim = await claimNextRreJobStep({
        workerId: "local-1",
        executionTarget: "local_worker",
      });
      const firstFail = await failRreJobStep({
        stepId: firstClaim!.id,
        workerId: "local-1",
        leaseToken: firstClaim!.leaseToken!,
        errorCode: "TRANSIENT_GPU_OOM",
        errorMessage: "Temporary CUDA memory pressure",
        retryable: true,
      });
      expect(firstFail.requeued).toBe(true);
      expect(firstFail.step.status).toBe("queued");

      const secondClaim = await claimNextRreJobStep({
        workerId: "local-1",
        executionTarget: "local_worker",
      });
      const secondFail = await failRreJobStep({
        stepId: secondClaim!.id,
        workerId: "local-1",
        leaseToken: secondClaim!.leaseToken!,
        errorCode: "TRANSIENT_GPU_OOM",
        errorMessage: "Exhausted retries",
        retryable: true,
      });
      expect(secondFail.requeued).toBe(false);
      expect(secondFail.step.status).toBe("failed");
      const ex2 = await listRreQaExceptions(review2.id);
      expect(ex2.some((e) => e.ruleKey === "pipeline_step_failed")).toBe(true);
    });

    it("authenticates /api/rre-worker/* strictly and enforces single-file scoped artifact grants on /storage/*", async () => {
      // 1. Fails closed 503 when RRE_LOCAL_WORKER_TOKEN is not configured
      const unconfiguredRes = await handleRreWorkerRequest(
        new Request("https://crm.waypoint.test/api/rre-worker/claim", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ workerId: "local-mac-studio" }),
        })
      );
      expect(unconfiguredRes.status).toBe(503);

      // 2. Configure token; missing or invalid Bearer token returns 401
      process.env.RRE_LOCAL_WORKER_TOKEN = "rre-worker-synthetic-token-0123456789abcdef";

      const noAuthRes = await handleRreWorkerRequest(
        new Request("https://crm.waypoint.test/api/rre-worker/claim", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ workerId: "local-mac-studio" }),
        })
      );
      expect(noAuthRes.status).toBe(401);

      const badAuthRes = await handleRreWorkerRequest(
        new Request("https://crm.waypoint.test/api/rre-worker/claim", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: "Bearer wrong-token",
          },
          body: JSON.stringify({ workerId: "local-mac-studio" }),
        })
      );
      expect(badAuthRes.status).toBe(401);

      // 3. Enqueue a local_only_ai step bound to Student A's specific fileKey
      await updateRreAiPolicyConfig({ aiRoutingMode: "local_only_ai" });
      const reviewA = await createRreReviewCycle({
        studentContactId: SYNTHETIC_STUDENT_ID,
        operatingMode: "fully_automated",
        actorType: "background_automation",
        actorName: "Queue",
      });
      await enqueueRreJob({
        reviewId: reviewA.id,
        studentContactId: SYNTHETIC_STUDENT_ID,
        operatingMode: "fully_automated",
        triggerSource: "manual",
        idempotencyKey: `worker-http-${reviewA.id}`,
        steps: [
          {
            stageNumber: 1,
            stepOrder: 0,
            stepKey: "ocr_student_a",
            capability: "ocr",
            payload: { fileKey: "client-files/student-a-iep.pdf" },
          },
        ],
      });

      const authHeaders = {
        "content-type": "application/json",
        authorization: `Bearer ${process.env.RRE_LOCAL_WORKER_TOKEN}`,
      };

      // Claim via HTTP
      const claimRes = await handleRreWorkerRequest(
        new Request("https://crm.waypoint.test/api/rre-worker/claim", {
          method: "POST",
          headers: authHeaders,
          body: JSON.stringify({ workerId: "local-mac-studio", capabilities: ["ocr"] }),
        })
      );
      expect(claimRes.status).toBe(200);
      const claimJson = (await claimRes.json()) as any;
      expect(claimJson.step?.stepKey).toBe("ocr_student_a");

      // Cross-student artifact grant request (Student B's file) strictly blocked 403
      const crossFileRes = await handleRreWorkerRequest(
        new Request("https://crm.waypoint.test/api/rre-worker/artifact-grant", {
          method: "POST",
          headers: authHeaders,
          body: JSON.stringify({
            stepId: claimJson.step.id,
            workerId: "local-mac-studio",
            leaseToken: claimJson.step.leaseToken,
            fileKey: "client-files/student-b-private-eval.pdf",
          }),
        })
      );
      expect(crossFileRes.status).toBe(403);

      // Authorized artifact grant for Student A's file succeeds
      const grantRes = await handleRreWorkerRequest(
        new Request("https://crm.waypoint.test/api/rre-worker/artifact-grant", {
          method: "POST",
          headers: authHeaders,
          body: JSON.stringify({
            stepId: claimJson.step.id,
            workerId: "local-mac-studio",
            leaseToken: claimJson.step.leaseToken,
            fileKey: "client-files/student-a-iep.pdf",
          }),
        })
      );
      expect(grantRes.status).toBe(200);
      const grantJson = (await grantRes.json()) as any;
      expect(grantJson.grantToken).toBeTruthy();

      // Storage proxy allows ONLY the granted key and rejects Student B's key
      const allowStorage = await authorizeStorageKeyAccess(
        { headers: { "x-rre-worker-grant": grantJson.grantToken } },
        {},
        "client-files/student-a-iep.pdf"
      );
      expect(allowStorage.status).toBe(200);

      const denyCrossStorage = await authorizeStorageKeyAccess(
        { headers: { "x-rre-worker-grant": grantJson.grantToken } },
        {},
        "client-files/student-b-private-eval.pdf"
      );
      expect(denyCrossStorage.status).toBe(403);

      // Complete step via HTTP -> lease closes -> prior grant is immediately revoked!
      const completeRes = await handleRreWorkerRequest(
        new Request("https://crm.waypoint.test/api/rre-worker/complete", {
          method: "POST",
          headers: authHeaders,
          body: JSON.stringify({
            stepId: claimJson.step.id,
            workerId: "local-mac-studio",
            leaseToken: claimJson.step.leaseToken,
            resultPayload: { pageCount: 4 },
          }),
        })
      );
      expect(completeRes.status).toBe(200);

      const revokedCheck = await verifyWorkerArtifactGrant(
        grantJson.grantToken,
        "client-files/student-a-iep.pdf"
      );
      expect(revokedCheck.valid).toBe(false);

      const postCompleteStorage = await authorizeStorageKeyAccess(
        { headers: { "x-rre-worker-grant": grantJson.grantToken } },
        {},
        "client-files/student-a-iep.pdf"
      );
      expect(postCompleteStorage.status).toBe(403);
    });
  });

  // ─── 4. Staff & Admin tRPC RBAC on Phase 01 Procedures ───

  describe("tRPC Staff/Admin Boundaries on Phase 01 Endpoints", () => {
    it("blocks parent portal and call_center users from internal RRE endpoints, allows advocates to inspect/create cycles, and restricts policy updates to admins", async () => {
      await upsertStaffAccessProfile({
        userId: 9060991,
        openId: "synthetic-advocate-openid",
        employeeId: "emp-synthetic-advocate",
        name: "Synthetic Advocate",
        email: "synthetic.advocate@waypointadvocates.com",
        primaryRole: "advocate",
        additionalRoles: [],
        isProtectedOwner: false,
        hasAdminAccess: false,
        isStaff: true,
        accountStatus: "active",
        modulePermissions: {},
        caseWorkspaceAccess: {},
        permissionOverrides: {},
      });

      const parentCaller = appRouter.createCaller(createParentClientContext());
      const callCenterCaller = appRouter.createCaller(createCallCenterContext());
      const advocateCaller = appRouter.createCaller(createAdvocateContext());
      const adminCaller = appRouter.createCaller(createAdminContext());

      // Parent blocked from all internal RRE policy/audit/job procedures
      await expect(parentCaller.recordsReviewEngine.getAiPolicyConfig()).rejects.toMatchObject({
        code: "FORBIDDEN",
      });
      await expect(
        parentCaller.recordsReviewEngine.updateAiPolicyConfig({ aiRoutingMode: "local_only_ai" })
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
      await expect(
        parentCaller.recordsReviewEngine.listReviewCycles({ studentContactId: SYNTHETIC_STUDENT_ID })
      ).rejects.toMatchObject({ code: "FORBIDDEN" });

      // Call center staff (files: "none") is also blocked from RRE internal views
      await expect(callCenterCaller.recordsReviewEngine.getAiPolicyConfig()).rejects.toMatchObject({
        code: "FORBIDDEN",
      });

      // Non-admin advocate can read policy view & create review cycles, but cannot mutate admin AI policy
      const policyView = await advocateCaller.recordsReviewEngine.getAiPolicyConfig();
      expect(policyView.scopeBoundaries.scopeA.name).toBe("AI Inference Boundary");
      expect(policyView.scopeBoundaries.scopeB.localAiImpliesOfflineStorage).toBe(false);

      const createdCycle = await advocateCaller.recordsReviewEngine.createReviewCycle({
        studentContactId: SYNTHETIC_STUDENT_ID,
        operatingMode: "guided",
      });
      expect(createdCycle.cycleNumber).toBe(1);

      await expect(
        advocateCaller.recordsReviewEngine.updateAiPolicyConfig({ aiRoutingMode: "local_only_ai" })
      ).rejects.toMatchObject({ code: "FORBIDDEN" });

      // Admin updates Scope A policy cleanly
      const updated = await adminCaller.recordsReviewEngine.updateAiPolicyConfig({
        aiRoutingMode: "local_only_ai",
        autoPrepareBlueprintLeadHours: 48,
      });
      expect(updated.aiRoutingMode).toBe("local_only_ai");
      expect(updated.failClosedOnLocalUnavailable).toBe(true);
      expect(updated.autoPrepareBlueprintLeadHours).toBe(48);

      // Verify singleton config persisted cleanly
      const stored = await getRreAiPolicyConfig();
      expect(stored.aiRoutingMode).toBe("local_only_ai");
      expect(stored.updatedByUserId).toBe(9060114);
    });
  });
});
