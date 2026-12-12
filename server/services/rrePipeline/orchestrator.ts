/**
 * Records Review Engine — Shared Pipeline Orchestrator & Blueprint Call Safety Net
 *
 * Powers ALL three operating modes on a single shared engine:
 *  - GUIDED: Advocate advances station-by-station with automatic stage preparation.
 *  - ASSISTED: AI prepares preliminary analysis; advocate reviews exceptions & advances.
 *  - FULLY AUTOMATED: Unattended multi-stage D1 lease-queue execution producing the complete
 *    Records Review & Blueprint Call package without requiring an open browser.
 *
 * Also implements the Blueprint Call Automatic Preparation Safety Net so scheduled
 * Blueprint Calls automatically receive a full preliminary preparation package in advance.
 */
import { queryCloudflareD1, getLocalDbClient } from "../../_core/d1Client";
import { notifyOwner } from "../../_core/notification";
import { getContactById, getStudentsByParentContactId } from "../../db/contacts";
import {
  getOrCreateRecordsReviewSession,
  saveRecordsReviewSessionProgress,
} from "../../db/recordsReviewEngine";
import {
  appendRreAuditLog,
  createRreReviewCycle,
  getRreReviewById,
  getRreStageArtifact,
  listReviewCyclesForStudent,
  listRreQaExceptions,
  type RreActorType,
  type RreOperatingMode,
  type RreReviewRecord,
  type RreTriggerSource,
} from "../../db/rreReviews";
import {
  claimNextRreJobStep,
  completeRreJobStep,
  enqueueRreJob,
  failRreJobStep,
  getRreJobWithSteps,
  markTimedOutLocalStepsUnavailable,
  type RreJobRecord,
  type RreJobStepRecord,
} from "../../db/rreJobs";
import {
  generateParentFriendlyConcernsStatement,
  listParentConcernsForStudent,
} from "../../db/parentConcernsRegistry";
import { enrichTargetWithWaypointVoice } from "../../../shared/blueprintParentVoiceComposer";
import {
  listConcernThreadsForStudent,
  recordBlueprintParentDecision,
  type ConcernParentDecisionStatus,
} from "../../db/concernTracking";
import {
  createWorkspace,
  getWorkspaceByStudentId,
  updateWorkspace,
} from "../../db/meetingWorkspace";
import { getRreAiPolicyConfig } from "../aiGateway/policyStore";
import { AiGatewayError, type RreAiPolicyConfig } from "../aiGateway/types";
import { authorizeAiOperation } from "../aiPrivacy/enforcementEngine";
import { DEFAULT_PLATFORM_COMPANY_ID } from "../aiPrivacy/orgAuth";
import {
  loadStudentPipelineDocuments,
  runStation01RecordsIntake,
  runStation02StudentIntelligence,
  runStation03ParentConcerns,
  runStation04EvaluationObservatory,
} from "./stations01to04";
import {
  listRreDeliverablesForReview,
  runStation05IepInspection,
  runStation06AlignmentCircuit,
  runStation07FindingsDispatch,
  runStation08QualityAssurance,
  runStation09DispatchTerminal,
} from "./stations05to09";
import type {
  RreNormalizedSourceDoc,
  RrePipelineExecutionOptions,
  RreStation1IntakeOutput,
} from "./types";

export interface RreAdvocateNotification {
  id: string;
  reviewId: number;
  studentContactId: number;
  kind: "preparation_complete" | "preparation_with_exceptions" | "worker_unavailable";
  title: string;
  message: string;
  createdAt: string;
}

const recentNotifications: RreAdvocateNotification[] = [];

export function listRecentRreNotifications(
  studentContactId?: number
): RreAdvocateNotification[] {
  return studentContactId
    ? recentNotifications.filter((n) => n.studentContactId === studentContactId)
    : [...recentNotifications];
}

export function clearRreNotificationsForTests(): void {
  recentNotifications.length = 0;
}

async function emitAdvocateNotification(params: {
  reviewId: number;
  studentContactId: number;
  kind: RreAdvocateNotification["kind"];
  title: string;
  message: string;
}): Promise<void> {
  recentNotifications.push({
    id: `rre-notif-${Date.now()}-${recentNotifications.length + 1}`,
    ...params,
    createdAt: new Date().toISOString(),
  });
  if (recentNotifications.length > 100) {
    recentNotifications.splice(0, recentNotifications.length - 100);
  }
  const isTest = process.env.NODE_ENV === "test" || Boolean(process.env.VITEST);
  if (!isTest) {
    void notifyOwner({ title: params.title, content: params.message }).catch(() => {});
  }
}

/** Syncs a stage artifact cleanly into the legacy `records_review_sessions.stepDataJson` so all 9 UI screens show live data. */
async function syncStageToUiSession(params: {
  studentContactId: number;
  stageNumber: number;
  patchKey: string;
  payload: unknown;
  actorUserId?: number | null;
  actorName: string;
  advanceCurrentStep?: boolean;
}): Promise<void> {
  try {
    await getOrCreateRecordsReviewSession({
      studentContactId: params.studentContactId,
      actorUserId: params.actorUserId ?? null,
      actorName: params.actorName,
    });
    await saveRecordsReviewSessionProgress({
      studentContactId: params.studentContactId,
      currentStep: params.advanceCurrentStep ? params.stageNumber : undefined,
      status: "in_progress",
      stepDataPatch: { [params.patchKey]: params.payload },
      actorUserId: params.actorUserId ?? null,
      actorName: params.actorName,
    });
  } catch (err) {
    console.warn("[RRE Orchestrator] UI session sync warning:", err);
  }
}

function parseJsonSafe<T>(raw: string | null | undefined): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

/** Builds the canonical 9-stage durable step plan shared across cloud, hybrid, and local-only modes. */
export function buildFullPipelineSteps(params: {
  fileKeys?: string[];
  enableAiSynthesis?: boolean;
}) {
  const sharedPayload: Record<string, unknown> = {
    enableAiSynthesis: Boolean(params.enableAiSynthesis),
    ...(params.fileKeys && params.fileKeys.length > 0
      ? { fileKeys: params.fileKeys, fileKey: params.fileKeys[0] }
      : {}),
  };

  return [
    {
      stageNumber: 1,
      stepOrder: 0,
      stepKey: "station_01_records_intake",
      capability: "intake" as const,
      payload: sharedPayload,
    },
    {
      stageNumber: 2,
      stepOrder: 1,
      stepKey: "station_02_student_intelligence",
      capability: "extract" as const,
      payload: sharedPayload,
    },
    {
      stageNumber: 3,
      stepOrder: 2,
      stepKey: "station_03_parent_concerns",
      capability: "intake" as const,
      payload: sharedPayload,
    },
    {
      stageNumber: 4,
      stepOrder: 3,
      stepKey: "station_04_evaluation_observatory",
      capability: "compile" as const,
      payload: sharedPayload,
    },
    {
      stageNumber: 5,
      stepOrder: 4,
      stepKey: "station_05_iep_inspection",
      capability: "infer" as const,
      payload: sharedPayload,
    },
    {
      stageNumber: 6,
      stepOrder: 5,
      stepKey: "station_06_alignment_circuit",
      capability: "compile" as const,
      payload: sharedPayload,
    },
    {
      stageNumber: 7,
      stepOrder: 6,
      stepKey: "station_07_findings_dispatch",
      capability: "compile" as const,
      payload: sharedPayload,
    },
    {
      stageNumber: 8,
      stepOrder: 7,
      stepKey: "station_08_quality_assurance",
      capability: "intake" as const,
      payload: sharedPayload,
    },
    {
      stageNumber: 9,
      stepOrder: 8,
      stepKey: "station_09_package_blueprint_drafts",
      capability: "dispatch_draft" as const,
      payload: sharedPayload,
    },
  ];
}

/**
 * Ensures an unlocked review cycle exists for the student (or creates a supplemental cycle
 * if the latest review is finalized and `createSupplementalIfFinalized` is true).
 */
export async function getOrInitializeActiveReviewCycle(params: {
  studentContactId: number;
  operatingMode: RreOperatingMode;
  triggerSource: RreTriggerSource;
  actorType: RreActorType;
  actorUserId?: number | null;
  actorName: string;
  createSupplementalIfFinalized?: boolean;
}): Promise<RreReviewRecord> {
  const cycles = await listReviewCyclesForStudent(params.studentContactId);
  const latest = cycles[0] ?? null;

  if (latest && !latest.lockedAt && latest.releaseStatus !== "finalized") {
    return latest;
  }

  const student = await getContactById(params.studentContactId).catch(() => null);
  return await createRreReviewCycle({
    studentContactId: params.studentContactId,
    parentContactId: student?.parentContactId ?? null,
    caseId: student?.caseId ?? null,
    parentReviewId: latest && params.createSupplementalIfFinalized ? latest.id : null,
    reviewKind: latest && params.createSupplementalIfFinalized ? "supplemental" : "comprehensive",
    operatingMode: params.operatingMode,
    triggerSource: params.triggerSource,
    actorType: params.actorType,
    actorUserId: params.actorUserId ?? null,
    actorName: params.actorName,
  });
}

/**
 * Enqueues a full 9-stage Records Review + Blueprint Call preparation pipeline idempotently.
 * Safe to invoke from Station 01 "Run Full Review", Blueprint Safety Net, or automations.
 */
export async function enqueueFullRecordsReviewPipeline(params: {
  studentContactId: number;
  reviewId?: number;
  operatingMode: RreOperatingMode;
  triggerSource: RreTriggerSource;
  actorType: RreActorType;
  actorUserId?: number | null;
  actorName: string;
  idempotencyKey?: string;
  policyOverride?: RreAiPolicyConfig;
  enableAiSynthesis?: boolean;
  documentsOverride?: RreNormalizedSourceDoc[];
}): Promise<{
  review: RreReviewRecord;
  job: RreJobRecord;
  steps: RreJobStepRecord[];
  deduplicated: boolean;
}> {
  const review = params.reviewId
    ? (await getRreReviewById(params.reviewId)) ||
      (await getOrInitializeActiveReviewCycle({
        studentContactId: params.studentContactId,
        operatingMode: params.operatingMode,
        triggerSource: params.triggerSource,
        actorType: params.actorType,
        actorUserId: params.actorUserId,
        actorName: params.actorName,
        createSupplementalIfFinalized: true,
      }))
    : await getOrInitializeActiveReviewCycle({
        studentContactId: params.studentContactId,
        operatingMode: params.operatingMode,
        triggerSource: params.triggerSource,
        actorType: params.actorType,
        actorUserId: params.actorUserId,
        actorName: params.actorName,
        createSupplementalIfFinalized: true,
      });

  const docs = await loadStudentPipelineDocuments(params.studentContactId, {
    documentsOverride: params.documentsOverride,
  });
  const fileKeys = docs
    .map((d) => d.fileKey)
    .filter((k): k is string => Boolean(k && k.trim()));

  const idempotencyKey =
    params.idempotencyKey ||
    `rre-full-${review.id}-${params.operatingMode}-${params.triggerSource}`;

  const enqueued = await enqueueRreJob({
    reviewId: review.id,
    studentContactId: params.studentContactId,
    operatingMode: params.operatingMode,
    triggerSource: params.triggerSource,
    requestedByUserId: params.actorUserId ?? null,
    idempotencyKey,
    policyOverride: params.policyOverride,
    steps: buildFullPipelineSteps({
      fileKeys,
      enableAiSynthesis: params.enableAiSynthesis,
    }),
  });

  return {
    review,
    job: enqueued.job,
    steps: enqueued.steps,
    deduplicated: enqueued.deduplicated,
  };
}

/**
 * Executes a single leased step from `rre_job_steps`, hydrating prior stage artifacts from DB
 * so execution can safely pause, resume after browser closure, or recover across worker restarts.
 */
export async function executeLeasedRreStep(
  step: RreJobStepRecord,
  runtimeOpts?: {
    companyId?: string;
    documentsOverride?: RreNormalizedSourceDoc[];
    extraConcernSignals?: RrePipelineExecutionOptions["extraConcernSignals"];
    policyOverride?: RreAiPolicyConfig;
    localWorkerExecutor?: RrePipelineExecutionOptions["localWorkerExecutor"];
    cloudExecutor?: RrePipelineExecutionOptions["cloudExecutor"];
    enableAiSynthesis?: boolean;
    priorFileIds?: number[];
  }
): Promise<{ step: RreJobStepRecord; job: RreJobRecord | null }> {
  const payload = parseJsonSafe<Record<string, unknown>>(step.payloadJson) || {};
  const review = await getRreReviewById(step.reviewId);
  const enableAiSynthesis =
    runtimeOpts?.enableAiSynthesis ?? Boolean(payload.enableAiSynthesis);

  // Live company policy revalidation at step execution time (never trusts stale enqueue-time policy!)
  // Note: `intake` & `dispatch_draft` are deterministic DB operations (no AI inference);
  // when a local worker executor is actively executing a leased step, honor live policy without false offline block.
  if (
    !runtimeOpts?.policyOverride &&
    step.capability !== "intake" &&
    step.capability !== "dispatch_draft" &&
    !runtimeOpts?.localWorkerExecutor
  ) {
    const companyId =
      runtimeOpts?.companyId ||
      (typeof payload.companyId === "string" ? payload.companyId : DEFAULT_PLATFORM_COMPANY_ID);
    const liveAuth = await authorizeAiOperation({
      companyId,
      featureId: "records_review",
      capability: step.capability === "ocr" ? "ocr" : "document_analysis",
      requestedTarget: step.executionTarget === "cloud" ? "cloud" : "local_worker",
      actorRole: "system",
      surface: "background_job",
      studentContactId: step.studentContactId,
    });
    if (!liveAuth.allowed) {
      return failRreJobStep({
        stepId: step.id,
        workerId: step.workerId || "policy-guard",
        leaseToken: step.leaseToken || "",
        errorCode: liveAuth.denyCode || "POLICY_PAUSED",
        errorMessage:
          liveAuth.denyMessage ||
          "Records Review step paused by active company AI & Data Privacy policy (zero cloud fallback).",
        retryable: liveAuth.resolvedTarget === "paused",
      });
    }
  }

  const actorType: RreActorType =
    step.executionTarget === "local_worker" ? "local_worker" : "background_automation";
  const actorName = step.workerId || "Records Review Automation";

  const execOpts: RrePipelineExecutionOptions = {
    reviewId: step.reviewId,
    studentContactId: step.studentContactId,
    operatingMode: review?.operatingMode ?? "fully_automated",
    actorType,
    actorUserId: null,
    actorName,
    documentsOverride: runtimeOpts?.documentsOverride,
    extraConcernSignals: runtimeOpts?.extraConcernSignals,
    policyOverride: runtimeOpts?.policyOverride,
    localWorkerExecutor: runtimeOpts?.localWorkerExecutor,
    cloudExecutor: runtimeOpts?.cloudExecutor,
    enableAiSynthesis,
    priorFileIds: runtimeOpts?.priorFileIds,
  };

  try {
    const docs = await loadStudentPipelineDocuments(step.studentContactId, {
      documentsOverride: runtimeOpts?.documentsOverride,
    });

    let stepResult: Record<string, unknown> = {};

    if (step.stepKey === "station_01_records_intake") {
      // Auto-hydrate priorFileIds from any prior finalized/previous cycle if caller didn't pass them
      let resolvedPriorFileIds = execOpts.priorFileIds;
      if (!resolvedPriorFileIds || resolvedPriorFileIds.length === 0) {
        const cycles = await listReviewCyclesForStudent(step.studentContactId);
        const priorCycle = cycles.find((c) => c.id !== step.reviewId);
        if (priorCycle) {
          const priorArt1 = await getRreStageArtifact(priorCycle.id, 1);
          const priorIntake = parseJsonSafe<RreStation1IntakeOutput>(priorArt1?.workingJson);
          if (priorIntake?.documents?.length) {
            resolvedPriorFileIds = priorIntake.documents.map((d) => d.fileId);
          }
        }
      }
      const res = await runStation01RecordsIntake({
        ...execOpts,
        priorFileIds: resolvedPriorFileIds,
      });
      stepResult = {
        sourceSnapshotHash: res.intake.sourceSnapshotHash,
        readinessPercent: res.intake.readinessPercent,
        missingCount: res.intake.missingRecords.length,
        unreadableCount: res.intake.unreadableRecords.length,
      };
      await syncStageToUiSession({
        studentContactId: step.studentContactId,
        stageNumber: 1,
        patchKey: "step_1_intake",
        payload: res.intake,
        actorName,
      });
    } else if (step.stepKey === "station_02_student_intelligence") {
      const step2 = await runStation02StudentIntelligence(execOpts, docs);
      stepResult = { sectionsPrepared: Object.keys(step2.statuses).length };
      await syncStageToUiSession({
        studentContactId: step.studentContactId,
        stageNumber: 2,
        patchKey: "step_2_profile",
        payload: step2,
        actorName,
      });
    } else if (step.stepKey === "station_03_parent_concerns") {
      const res = await runStation03ParentConcerns(execOpts, docs);
      stepResult = {
        concernsCount: res.registryConcerns.length,
        addedCount: res.addedCount,
        deduplicatedCount: res.deduplicatedCount,
      };
      await syncStageToUiSession({
        studentContactId: step.studentContactId,
        stageNumber: 3,
        patchKey: "step_3_concerns",
        payload: res.step3State,
        actorName,
      });
    } else if (step.stepKey === "station_04_evaluation_observatory") {
      const concerns = await listParentConcernsForStudent(step.studentContactId);
      const step4 = await runStation04EvaluationObservatory(execOpts, docs, concerns);
      stepResult = {
        evaluationsTracked: step4.evaluations.length,
        gapsIdentified: step4.evaluations.filter((e) => e.status === "gap").length,
      };
      await syncStageToUiSession({
        studentContactId: step.studentContactId,
        stageNumber: 4,
        patchKey: "step_4_evaluations",
        payload: step4,
        actorName,
      });
    } else if (step.stepKey === "station_05_iep_inspection") {
      const art1 = await getRreStageArtifact(step.reviewId, 1);
      const concerns = await listParentConcernsForStudent(step.studentContactId);
      const intake =
        parseJsonSafe<RreStation1IntakeOutput>(art1?.workingJson) ||
        (await runStation01RecordsIntake(execOpts)).intake;
      const step5 = await runStation05IepInspection(execOpts, docs, intake, concerns);
      stepResult = {
        sectionsAnalyzed: step5.sections.length,
        goalsExtracted: step5.goals.length,
        keyChanges: step5.keyChanges.length,
      };
      await syncStageToUiSession({
        studentContactId: step.studentContactId,
        stageNumber: 5,
        patchKey: "step_5_iep_analysis",
        payload: step5,
        actorName,
      });
    } else if (step.stepKey === "station_06_alignment_circuit") {
      const art4 = await getRreStageArtifact(step.reviewId, 4);
      const art5 = await getRreStageArtifact(step.reviewId, 5);
      const concerns = await listParentConcernsForStudent(step.studentContactId);
      const step4 = parseJsonSafe<any>(art4?.workingJson) || { evaluations: [] };
      const step5 = parseJsonSafe<any>(art5?.workingJson) || { goals: [], sections: [] };
      const step6 = await runStation06AlignmentCircuit(
        execOpts,
        docs,
        step4,
        step5,
        concerns
      );
      stepResult = { needsMapped: step6.needs.length };
      await syncStageToUiSession({
        studentContactId: step.studentContactId,
        stageNumber: 6,
        patchKey: "step_6_alignment",
        payload: step6,
        actorName,
      });
    } else if (step.stepKey === "station_07_findings_dispatch") {
      const art1 = await getRreStageArtifact(step.reviewId, 1);
      const art4 = await getRreStageArtifact(step.reviewId, 4);
      const art5 = await getRreStageArtifact(step.reviewId, 5);
      const art6 = await getRreStageArtifact(step.reviewId, 6);
      const concerns = await listParentConcernsForStudent(step.studentContactId);
      const intake =
        parseJsonSafe<RreStation1IntakeOutput>(art1?.workingJson) ||
        (await runStation01RecordsIntake(execOpts)).intake;
      const step7 = await runStation07FindingsDispatch(
        execOpts,
        docs,
        intake,
        parseJsonSafe<any>(art4?.workingJson) || { evaluations: [] },
        parseJsonSafe<any>(art5?.workingJson) || { goals: [], keyChanges: [] },
        parseJsonSafe<any>(art6?.workingJson) || { needs: [] },
        concerns
      );
      stepResult = { findingsCount: step7.findings.length };
      await syncStageToUiSession({
        studentContactId: step.studentContactId,
        stageNumber: 7,
        patchKey: "step_7_findings",
        payload: step7,
        actorName,
      });
    } else if (step.stepKey === "station_08_quality_assurance") {
      const art1 = await getRreStageArtifact(step.reviewId, 1);
      const art7 = await getRreStageArtifact(step.reviewId, 7);
      const concerns = await listParentConcernsForStudent(step.studentContactId);
      const intake =
        parseJsonSafe<RreStation1IntakeOutput>(art1?.workingJson) ||
        (await runStation01RecordsIntake(execOpts)).intake;
      const step8 = await runStation08QualityAssurance(
        execOpts,
        intake,
        parseJsonSafe<any>(art7?.workingJson) || { findings: [] },
        concerns
      );
      stepResult = {
        exceptionsCount: step8.exceptions.length,
        approved: false,
      };
      await syncStageToUiSession({
        studentContactId: step.studentContactId,
        stageNumber: 8,
        patchKey: "step_8_verify",
        payload: step8,
        actorName,
      });
    } else if (step.stepKey === "station_09_package_blueprint_drafts") {
      const art1 = await getRreStageArtifact(step.reviewId, 1);
      const art2 = await getRreStageArtifact(step.reviewId, 2);
      const art5 = await getRreStageArtifact(step.reviewId, 5);
      const art6 = await getRreStageArtifact(step.reviewId, 6);
      const art7 = await getRreStageArtifact(step.reviewId, 7);
      const concerns = await listParentConcernsForStudent(step.studentContactId);
      const intake =
        parseJsonSafe<RreStation1IntakeOutput>(art1?.workingJson) ||
        (await runStation01RecordsIntake(execOpts)).intake;

      const res = await runStation09DispatchTerminal(execOpts, {
        intake,
        step2Profile: parseJsonSafe<any>(art2?.workingJson) || {},
        concerns,
        step5Iep: parseJsonSafe<any>(art5?.workingJson) || { currentIepDate: "", goals: [] },
        step6Alignment: parseJsonSafe<any>(art6?.workingJson) || { needs: [] },
        step7Findings: parseJsonSafe<any>(art7?.workingJson) || { findings: [] },
        isFinalRelease: false,
      });
      stepResult = {
        blueprintCallPackageReady: true,
        caseCompassDraftId: res.caseCompassDraftId,
        meetingWorkspaceSynced: res.meetingWorkspaceSynced,
      };
      await syncStageToUiSession({
        studentContactId: step.studentContactId,
        stageNumber: 9,
        patchKey: "step_9_finalize",
        payload: res.step9State,
        actorName,
      });

      const openExceptions = (await listRreQaExceptions(step.reviewId)).filter(
        (e) => e.status === "open"
      );
      await emitAdvocateNotification({
        reviewId: step.reviewId,
        studentContactId: step.studentContactId,
        kind:
          openExceptions.length > 0
            ? "preparation_with_exceptions"
            : "preparation_complete",
        title: `Records Review Ready for Verification — ${intake.studentFullName}`,
        message:
          openExceptions.length > 0
            ? `Full Records Review & Blueprint Call draft package prepared with ${openExceptions.length} exception(s) requiring advocate attention on Station 08.`
            : `Full Records Review & Blueprint Call draft package prepared. Ready for human advocate verification on Station 08.`,
      });
    } else {
      throw new Error(`Unknown RRE pipeline step key: ${step.stepKey}`);
    }

    return await completeRreJobStep({
      stepId: step.id,
      workerId: step.workerId || actorName,
      leaseToken: step.leaseToken!,
      resultPayload: stepResult,
    });
  } catch (err: any) {
    const isAiErr = err instanceof AiGatewayError;
    const errorCode = isAiErr ? err.code : "STAGE_EXECUTION_ERROR";
    const retryable = isAiErr
      ? err.retryable && err.code !== "LOCAL_ONLY_FAIL_CLOSED"
      : true;

    const failed = await failRreJobStep({
      stepId: step.id,
      workerId: step.workerId || actorName,
      leaseToken: step.leaseToken!,
      errorCode,
      errorMessage: err?.message || "Pipeline step execution failed",
      retryable,
    });

    if (!failed.requeued) {
      await emitAdvocateNotification({
        reviewId: step.reviewId,
        studentContactId: step.studentContactId,
        kind:
          errorCode === "LOCAL_WORKER_UNAVAILABLE"
            ? "worker_unavailable"
            : "preparation_with_exceptions",
        title: `Records Review Processing Exception — Review #${step.reviewId}`,
        message: `Stage ${step.stageNumber} (${step.stepKey}) halted with ${errorCode}: ${err?.message || "unknown error"}. Earlier completed stages remain safely persisted.`,
      });
    }

    return { step: failed.step, job: failed.job };
  }
}

/**
 * Processes queued/reclaimable `"cloud"` RRE job steps inside Worker Cron, Node scheduler,
 * or immediate `waitUntil` dispatch. NEVER touches `"local_worker"` steps!
 */
export async function processRreCloudQueueTick(params?: {
  workerId?: string;
  maxSteps?: number;
  nowMs?: number;
  documentsOverride?: RreNormalizedSourceDoc[];
  extraConcernSignals?: RrePipelineExecutionOptions["extraConcernSignals"];
  policyOverride?: RreAiPolicyConfig;
  cloudExecutor?: RrePipelineExecutionOptions["cloudExecutor"];
  enableAiSynthesis?: boolean;
  priorFileIds?: number[];
}): Promise<{ processedSteps: number; timedOutLocalSteps: number }> {
  const workerId = params?.workerId || `rre-cloud-worker-${Date.now()}`;
  const maxSteps = Math.max(1, Math.min(20, params?.maxSteps ?? 9));
  let processedSteps = 0;

  for (let i = 0; i < maxSteps; i++) {
    const claimed = await claimNextRreJobStep({
      workerId,
      executionTarget: "cloud",
      nowMs: params?.nowMs,
    });
    if (!claimed) break;

    await executeLeasedRreStep(claimed, {
      documentsOverride: params?.documentsOverride,
      extraConcernSignals: params?.extraConcernSignals,
      policyOverride: params?.policyOverride,
      cloudExecutor: params?.cloudExecutor,
      enableAiSynthesis: params?.enableAiSynthesis,
      priorFileIds: params?.priorFileIds,
    });
    processedSteps++;
  }

  const timedOut = await markTimedOutLocalStepsUnavailable(
    params?.nowMs ?? Date.now(),
    params?.policyOverride
  );

  return { processedSteps, timedOutLocalSteps: timedOut.length };
}

/**
 * Shared single-station preparation helper for GUIDED & ASSISTED modes.
 * Runs the exact same analysis services used by Fully Automated mode.
 */
export async function prepareSingleStation(params: {
  reviewId: number;
  studentContactId: number;
  stageNumber: number;
  operatingMode: RreOperatingMode;
  actorUserId?: number | null;
  actorName: string;
  documentsOverride?: RreNormalizedSourceDoc[];
  extraConcernSignals?: RrePipelineExecutionOptions["extraConcernSignals"];
  policyOverride?: RreAiPolicyConfig;
  localWorkerExecutor?: RrePipelineExecutionOptions["localWorkerExecutor"];
  cloudExecutor?: RrePipelineExecutionOptions["cloudExecutor"];
  enableAiSynthesis?: boolean;
  priorFileIds?: number[];
}): Promise<Record<string, unknown>> {
  const execOpts: RrePipelineExecutionOptions = {
    reviewId: params.reviewId,
    studentContactId: params.studentContactId,
    operatingMode: params.operatingMode,
    actorType: "human_advocate",
    actorUserId: params.actorUserId ?? null,
    actorName: params.actorName,
    documentsOverride: params.documentsOverride,
    extraConcernSignals: params.extraConcernSignals,
    policyOverride: params.policyOverride,
    localWorkerExecutor: params.localWorkerExecutor,
    cloudExecutor: params.cloudExecutor,
    enableAiSynthesis: params.enableAiSynthesis,
    priorFileIds: params.priorFileIds,
  };

  const docs = await loadStudentPipelineDocuments(params.studentContactId, {
    documentsOverride: params.documentsOverride,
  });

  switch (params.stageNumber) {
    case 1: {
      const res = await runStation01RecordsIntake(execOpts);
      await syncStageToUiSession({
        studentContactId: params.studentContactId,
        stageNumber: 1,
        patchKey: "step_1_intake",
        payload: res.intake,
        actorUserId: params.actorUserId,
        actorName: params.actorName,
      });
      return { stageNumber: 1, artifact: res.intake };
    }
    case 2: {
      const step2 = await runStation02StudentIntelligence(execOpts, docs);
      await syncStageToUiSession({
        studentContactId: params.studentContactId,
        stageNumber: 2,
        patchKey: "step_2_profile",
        payload: step2,
        actorUserId: params.actorUserId,
        actorName: params.actorName,
      });
      return { stageNumber: 2, artifact: step2 };
    }
    case 3: {
      const res = await runStation03ParentConcerns(execOpts, docs);
      await syncStageToUiSession({
        studentContactId: params.studentContactId,
        stageNumber: 3,
        patchKey: "step_3_concerns",
        payload: res.step3State,
        actorUserId: params.actorUserId,
        actorName: params.actorName,
      });
      return { stageNumber: 3, artifact: res.step3State, registryConcerns: res.registryConcerns };
    }
    case 4: {
      const concerns = await listParentConcernsForStudent(params.studentContactId);
      const step4 = await runStation04EvaluationObservatory(execOpts, docs, concerns);
      await syncStageToUiSession({
        studentContactId: params.studentContactId,
        stageNumber: 4,
        patchKey: "step_4_evaluations",
        payload: step4,
        actorUserId: params.actorUserId,
        actorName: params.actorName,
      });
      return { stageNumber: 4, artifact: step4 };
    }
    case 5: {
      const art1 = await getRreStageArtifact(params.reviewId, 1);
      const concerns = await listParentConcernsForStudent(params.studentContactId);
      const intake =
        parseJsonSafe<RreStation1IntakeOutput>(art1?.workingJson) ||
        (await runStation01RecordsIntake(execOpts)).intake;
      const step5 = await runStation05IepInspection(execOpts, docs, intake, concerns);
      await syncStageToUiSession({
        studentContactId: params.studentContactId,
        stageNumber: 5,
        patchKey: "step_5_iep_analysis",
        payload: step5,
        actorUserId: params.actorUserId,
        actorName: params.actorName,
      });
      return { stageNumber: 5, artifact: step5 };
    }
    case 6: {
      const art4 = await getRreStageArtifact(params.reviewId, 4);
      const art5 = await getRreStageArtifact(params.reviewId, 5);
      const concerns = await listParentConcernsForStudent(params.studentContactId);
      const step6 = await runStation06AlignmentCircuit(
        execOpts,
        docs,
        parseJsonSafe<any>(art4?.workingJson) || { evaluations: [] },
        parseJsonSafe<any>(art5?.workingJson) || { goals: [], sections: [] },
        concerns
      );
      await syncStageToUiSession({
        studentContactId: params.studentContactId,
        stageNumber: 6,
        patchKey: "step_6_alignment",
        payload: step6,
        actorUserId: params.actorUserId,
        actorName: params.actorName,
      });
      return { stageNumber: 6, artifact: step6 };
    }
    case 7: {
      const art1 = await getRreStageArtifact(params.reviewId, 1);
      const art4 = await getRreStageArtifact(params.reviewId, 4);
      const art5 = await getRreStageArtifact(params.reviewId, 5);
      const art6 = await getRreStageArtifact(params.reviewId, 6);
      const concerns = await listParentConcernsForStudent(params.studentContactId);
      const intake =
        parseJsonSafe<RreStation1IntakeOutput>(art1?.workingJson) ||
        (await runStation01RecordsIntake(execOpts)).intake;
      const step7 = await runStation07FindingsDispatch(
        execOpts,
        docs,
        intake,
        parseJsonSafe<any>(art4?.workingJson) || { evaluations: [] },
        parseJsonSafe<any>(art5?.workingJson) || { goals: [], keyChanges: [] },
        parseJsonSafe<any>(art6?.workingJson) || { needs: [] },
        concerns
      );
      await syncStageToUiSession({
        studentContactId: params.studentContactId,
        stageNumber: 7,
        patchKey: "step_7_findings",
        payload: step7,
        actorUserId: params.actorUserId,
        actorName: params.actorName,
      });
      return { stageNumber: 7, artifact: step7 };
    }
    case 8: {
      const art1 = await getRreStageArtifact(params.reviewId, 1);
      const art7 = await getRreStageArtifact(params.reviewId, 7);
      const concerns = await listParentConcernsForStudent(params.studentContactId);
      const intake =
        parseJsonSafe<RreStation1IntakeOutput>(art1?.workingJson) ||
        (await runStation01RecordsIntake(execOpts)).intake;
      const step8 = await runStation08QualityAssurance(
        execOpts,
        intake,
        parseJsonSafe<any>(art7?.workingJson) || { findings: [] },
        concerns
      );
      await syncStageToUiSession({
        studentContactId: params.studentContactId,
        stageNumber: 8,
        patchKey: "step_8_verify",
        payload: step8,
        actorUserId: params.actorUserId,
        actorName: params.actorName,
      });
      return { stageNumber: 8, artifact: step8 };
    }
    default: {
      const art1 = await getRreStageArtifact(params.reviewId, 1);
      const art2 = await getRreStageArtifact(params.reviewId, 2);
      const art5 = await getRreStageArtifact(params.reviewId, 5);
      const art6 = await getRreStageArtifact(params.reviewId, 6);
      const art7 = await getRreStageArtifact(params.reviewId, 7);
      const concerns = await listParentConcernsForStudent(params.studentContactId);
      const intake =
        parseJsonSafe<RreStation1IntakeOutput>(art1?.workingJson) ||
        (await runStation01RecordsIntake(execOpts)).intake;
      const res = await runStation09DispatchTerminal(execOpts, {
        intake,
        step2Profile: parseJsonSafe<any>(art2?.workingJson) || {},
        concerns,
        step5Iep: parseJsonSafe<any>(art5?.workingJson) || { currentIepDate: "", goals: [] },
        step6Alignment: parseJsonSafe<any>(art6?.workingJson) || { needs: [] },
        step7Findings: parseJsonSafe<any>(art7?.workingJson) || { findings: [] },
        isFinalRelease: false,
      });
      await syncStageToUiSession({
        studentContactId: params.studentContactId,
        stageNumber: 9,
        patchKey: "step_9_finalize",
        payload: res.step9State,
        actorUserId: params.actorUserId,
        actorName: params.actorName,
      });
      return { stageNumber: 9, artifact: res.step9State, package: res.blueprintCallPackage };
    }
  }
}

// ─── BLUEPRINT CALL AUTOMATIC PREPARATION SAFETY NET ───

export interface UpcomingBlueprintAppointment {
  id: number;
  title: string;
  contactId: number | null;
  studentContactId?: number | null;
  startTime: string;
  status: string;
}

/**
 * Automatic Safety Net: Scans upcoming scheduled Blueprint Call appointments within the
 * configured lead window (default 72h). Whenever a student lacks an adequate prepared
 * Records Review & Blueprint Call package, automatically initiates unattended full
 * preparation so the advocate arrives with a complete preliminary package waiting.
 */
export async function runBlueprintCallSafetyNetScan(params?: {
  nowMs?: number;
  upcomingAppointmentsOverride?: UpcomingBlueprintAppointment[];
  documentsByStudentOverride?: Map<number, RreNormalizedSourceDoc[]>;
  policyOverride?: RreAiPolicyConfig;
  executeCloudStepsImmediately?: boolean;
}): Promise<{
  scannedAppointments: number;
  triggeredCount: number;
  skippedAlreadyPreparedCount: number;
  triggered: Array<{
    appointmentId: number;
    studentContactId: number;
    reviewId: number;
    jobId: number;
    deduplicated: boolean;
  }>;
}> {
  const policy = params?.policyOverride ?? (await getRreAiPolicyConfig());
  if (!policy.autoPrepareBlueprintEnabled) {
    return {
      scannedAppointments: 0,
      triggeredCount: 0,
      skippedAlreadyPreparedCount: 0,
      triggered: [],
    };
  }

  const nowMs = params?.nowMs ?? Date.now();
  const horizonMs = nowMs + policy.autoPrepareBlueprintLeadHours * 3600 * 1000;
  let appointmentsList: UpcomingBlueprintAppointment[] = [];

  if (params?.upcomingAppointmentsOverride) {
    appointmentsList = params.upcomingAppointmentsOverride;
  } else {
    const isTest = process.env.NODE_ENV === "test" || Boolean(process.env.VITEST);
    if (!isTest || (globalThis as any).__CF_ENV_DB__) {
      try {
        const cfDb = (globalThis as any).__CF_ENV_DB__;
        const sql = `SELECT id, title, clientId, parentContactId, startTime, status, meetingType
                     FROM appointments
                     WHERE LOWER(COALESCE(status, '')) IN ('scheduled', 'confirmed', 'pending')
                       AND (LOWER(COALESCE(title, '')) LIKE '%blueprint%' OR LOWER(COALESCE(meetingType, '')) LIKE '%blueprint%')
                     ORDER BY startTime ASC LIMIT 50`;
        let rows: any[] = [];
        if (cfDb) {
          const res = await cfDb.prepare(sql).all();
          rows = Array.isArray(res?.results) ? res.results : [];
        } else {
          const local = await getLocalDbClient();
          if (local) {
            const res = await local.execute({ sql, args: [] });
            rows = (res.rows as any[]) || [];
          } else {
            rows = await queryCloudflareD1(sql, []);
          }
        }
        appointmentsList = rows.map((r: any) => ({
          id: Number(r.id),
          title: String(r.title || r.meetingType || "Blueprint Call"),
          contactId:
            r.clientId != null
              ? Number(r.clientId)
              : r.parentContactId != null
              ? Number(r.parentContactId)
              : null,
          startTime: String(r.startTime || ""),
          status: String(r.status || "scheduled"),
        }));
      } catch (err) {
        console.warn("[Blueprint Safety Net] Appointment query warning:", err);
      }
    }
  }

  let scannedAppointments = 0;
  let skippedAlreadyPreparedCount = 0;
  const triggered: Array<{
    appointmentId: number;
    studentContactId: number;
    reviewId: number;
    jobId: number;
    deduplicated: boolean;
  }> = [];

  for (const appt of appointmentsList) {
    if (!/blueprint/i.test(appt.title || "")) continue;
    if (!["scheduled", "confirmed", "pending"].includes(String(appt.status || "").toLowerCase())) {
      continue;
    }
    const startMs = Date.parse(appt.startTime);
    if (Number.isNaN(startMs) || startMs < nowMs - 3600 * 1000 || startMs > horizonMs) {
      continue;
    }
    scannedAppointments++;

    // Resolve target student(s) cleanly — if appointment is linked to a parent with multiple children, prepare each child separately without mixing records!
    let targetStudentIds: number[] = [];
    if (appt.studentContactId && appt.studentContactId > 0) {
      targetStudentIds = [appt.studentContactId];
    } else if (appt.contactId && appt.contactId > 0) {
      try {
        const children = await getStudentsByParentContactId(appt.contactId);
        if (children.length > 0) {
          targetStudentIds = children.map((c) => Number(c.id));
        } else {
          targetStudentIds = [appt.contactId];
        }
      } catch {
        targetStudentIds = [appt.contactId];
      }
    }

    for (const studentContactId of targetStudentIds) {
      // Check if an adequate Blueprint Call package already exists for this student
      const existingCycles = await listReviewCyclesForStudent(studentContactId);
      const latest = existingCycles[0] ?? null;
      let hasAdequatePackage = false;
      if (
        latest &&
        (latest.preparationStatus === "prepared" || latest.releaseStatus === "finalized")
      ) {
        const deliverables = await listRreDeliverablesForReview(latest.id);
        if (deliverables.some((d) => d.deliverableKey === "blueprint_call_package")) {
          hasAdequatePackage = true;
        }
      }

      if (hasAdequatePackage) {
        skippedAlreadyPreparedCount++;
        continue;
      }

      const docsOverride = params?.documentsByStudentOverride?.get(studentContactId);
      const enqueued = await enqueueFullRecordsReviewPipeline({
        studentContactId,
        operatingMode: "fully_automated",
        triggerSource: "blueprint_safety_net",
        actorType: "background_automation",
        actorName: "Blueprint Call Safety Net",
        idempotencyKey: `blueprint-safety-appt-${appt.id}-student-${studentContactId}`,
        policyOverride: policy,
        documentsOverride: docsOverride,
      });

      if (!enqueued.deduplicated) {
        await appendRreAuditLog({
          reviewId: enqueued.review.id,
          studentContactId,
          actorType: "background_automation",
          actorName: "Blueprint Call Safety Net",
          action: "blueprint_safety_net_triggered",
          summary: `Automatically initiated unattended Records Review preparation ahead of scheduled appointment #${appt.id} (${appt.title} at ${appt.startTime}).`,
        });
      }

      if (params?.executeCloudStepsImmediately) {
        await processRreCloudQueueTick({
          workerId: `blueprint-safety-worker-${appt.id}`,
          maxSteps: 10,
          nowMs,
          documentsOverride: docsOverride,
          policyOverride: policy,
        });
      }

      triggered.push({
        appointmentId: appt.id,
        studentContactId,
        reviewId: enqueued.review.id,
        jobId: enqueued.job.id,
        deduplicated: enqueued.deduplicated,
      });
    }
  }

  return {
    scannedAppointments,
    triggeredCount: triggered.filter((t) => !t.deduplicated).length,
    skippedAlreadyPreparedCount,
    triggered,
  };
}

export async function getFullReviewWorkspaceSnapshot(reviewId: number) {
  const review = await getRreReviewById(reviewId);
  if (!review) return null;
  const [deliverables, exceptions, jobs, concernThreads] = await Promise.all([
    listRreDeliverablesForReview(reviewId),
    listRreQaExceptions(reviewId),
    (async () => {
      const { listRreJobsForReview } = await import("../../db/rreJobs");
      return listRreJobsForReview(reviewId);
    })(),
    listConcernThreadsForStudent(review.studentContactId),
  ]);
  const latestJob = jobs[0] ?? null;
  const stageArtifacts: Record<number, unknown> = {};
  for (let s = 1; s <= 9; s++) {
    const art = await getRreStageArtifact(reviewId, s);
    if (art) {
      stageArtifacts[s] = {
        ...art,
        workingData: parseJsonSafe(art.workingJson),
        aiPreparedData: parseJsonSafe(art.aiPreparedJson),
      };
    }
  }
  return {
    review,
    stageArtifacts,
    deliverables,
    exceptions,
    concernThreads,
    latestJob,
    allJobs: jobs,
  };
}

/**
 * Blueprint Call 1-by-1 Decision -> Single-Source Sync:
 * Records the parent's correction, confirmation, priority, or deferral on the ConcernThread,
 * preserves original words & revision history, updates the parent-confirmed written request
 * (PCS), and carries agreed asks straight into Meeting Runner (`meeting_workspaces.meetingTargets`)
 * with ZERO duplicate targets!
 */
export async function applyBlueprintConcernDecisionAndSync(params: {
  studentContactId: number;
  concernId: number;
  actorUserId: number;
  actorName: string;
  decision: Exclude<ConcernParentDecisionStatus, "pending_discussion">;
  parentCorrectionText?: string;
  confirmedQuestion?: string;
  confirmedWrittenRequest?: string;
  priorityRank?: number | null;
  note?: string;
}) {
  const student = await getContactById(params.studentContactId).catch(() => null);
  const studentFullName = student
    ? `${student.firstName || ""} ${student.lastName || ""}`.trim() ||
      `Student #${params.studentContactId}`
    : `Student #${params.studentContactId}`;
  const studentFirstName = student?.firstName?.trim() || studentFullName.split(/\s+/)[0] || "the student";

  const decisionRes = await recordBlueprintParentDecision({
    studentContactId: params.studentContactId,
    concernId: params.concernId,
    studentFirstName,
    actorType: "human_advocate",
    actorUserId: params.actorUserId,
    actorName: params.actorName,
    decision: params.decision,
    parentCorrectionText: params.parentCorrectionText,
    confirmedQuestion: params.confirmedQuestion,
    confirmedWrittenRequest: params.confirmedWrittenRequest,
    priorityRank: params.priorityRank,
    note: params.note,
  });

  const { thread, revisedTargetName, revisedIepSection } = decisionRes;
  const allConcerns = await listParentConcernsForStudent(params.studentContactId);
  const allThreads = await listConcernThreadsForStudent(params.studentContactId);
  const threadsByConcernId = new Map(allThreads.map((t) => [t.concernId, t]));

  const updatedPcs = generateParentFriendlyConcernsStatement(
    studentFullName,
    allConcerns,
    threadsByConcernId,
    { requireAdvocateReviewForConfirmed: false }
  );

  // Sync directly into the student's existing Meeting Workspace target (zero duplicates!)
  const stableTargetId =
    thread.linkedMeetingTargetId ||
    `rre-concern-${params.studentContactId}-${thread.concernCode}`;
  const existingWs = await getWorkspaceByStudentId(params.studentContactId);
  let targets: any[] = [];
  if (existingWs?.meetingTargets) {
    try {
      const parsed = JSON.parse(existingWs.meetingTargets);
      if (Array.isArray(parsed)) targets = parsed;
    } catch {}
  }

  const isConfirmed =
    params.decision === "confirmed" || params.decision === "corrected_and_confirmed";
  const nextDestination = isConfirmed
    ? "final_meeting_plan"
    : params.decision === "deferred"
    ? "set_aside"
    : "parent_doesnt_want";
  const nextReviewStatus = isConfirmed ? "parent_approved" : "review_with_parent";
  const activeAsk =
    thread.parentConfirmedWrittenRequest ||
    thread.parentConfirmedQuestion ||
    thread.proposedWrittenRequest;
  const sourceList =
    thread.evidenceLinks.length > 0
      ? thread.evidenceLinks.map((e) => e.locator)
      : [thread.originalSourceLabel];
  const whatWeFoundText = [thread.whatRecordsShow, thread.whatRemainsUnknown]
    .filter(Boolean)
    .join(" ");

  const matchIdx = targets.findIndex(
    (t) => t?.id === stableTargetId || Number(t?.linkedConcernId) === thread.concernId
  );
  const prev = matchIdx >= 0 ? targets[matchIdx] : null;
  const updatedTarget = {
    ...(prev || {}),
    id: prev?.id || stableTargetId,
    externalTargetId: thread.linkedFindingCodes[0] || thread.concernCode,
    targetName:
      params.parentCorrectionText?.trim()
        ? `${thread.concernCode}: ${revisedTargetName}`
        : prev?.targetName || `${thread.concernCode}: ${revisedTargetName}`,
    iepSection: revisedIepSection || prev?.iepSection || "Accommodations / Supports",
    sectionOrder: prev?.sectionOrder ?? targets.length + 1,
    targetOrder: params.priorityRank ?? prev?.targetOrder ?? targets.length + 1,
    quickAdvocateSayThis: activeAsk,
    fullAdvocateScript: `${thread.concernCode} · Original Parent Words: "${thread.originalWords}".${thread.parentCorrectionText ? ` Parent Correction: "${thread.parentCorrectionText}".` : ""} Evidence (${thread.evidenceStatus}): ${whatWeFoundText} Confirmed ask: ${activeAsk}`,
    putItHereLocation: prev?.putItHereLocation || revisedIepSection,
    possibleIepWording: activeAsk,
    whyWeWantIt: `Parent-confirmed priority addressing ${thread.concernCode}.`,
    supportingEvidence: `${whatWeFoundText} (${sourceList.join("; ")})`,
    sources: sourceList,
    ifTeamDisagrees:
      prev?.ifTeamDisagrees ||
      "Request Prior Written Notice (34 C.F.R. § 300.503) and attach the family's parent-confirmed written request to the IEP.",
    linkedConcernId: thread.concernId,
    linkedConcernCode: thread.concernCode,
    concernOriginalWords: thread.originalWords,
    concernOriginalSpeaker: thread.originalSpeaker,
    concernOriginalAttributionKind: thread.originalAttributionKind,
    concernParentCorrection: thread.parentCorrectionText || undefined,
    concernWhatWeChecked: thread.whatWeChecked,
    concernWhatWeFoundOrStillNeed: whatWeFoundText,
    concernWhatYouWantToAsk: activeAsk,
    concernEvidenceStatus: thread.evidenceStatus,
    concernParentDecisionStatus: thread.parentDecisionStatus,
    concernAdvocateVerificationStatus: thread.advocateVerificationStatus,
    concernResolutionStatus: thread.resolutionStatus,
    concernReopenedForReview: thread.reopenedForReview,
    concernConflictingAccounts: thread.conflictingAccounts,
    concernSmallestUsefulRequest: thread.smallestUsefulRequest,
    concernRevisionCount: thread.revisions.length,
    parentWhatWeFound: whatWeFoundText,
    parentWhyWeWantIt: `Based on your words ("${thread.originalWords}")${thread.parentCorrectionText ? ` and clarification ("${thread.parentCorrectionText}")` : ""}.`,
    parentWhatWeWant: activeAsk,
    parentInput: thread.parentCorrectionText || params.note || prev?.parentInput || "",
    parentSupportingEvidence: sourceList.join(" · "),
    parentReviewStatus: nextReviewStatus,
    blueprintDestination: nextDestination,
    parentPriorityOrder: params.priorityRank ?? prev?.parentPriorityOrder,
    requestRaised: Boolean(prev?.requestRaised ?? false),
    meetingStatus: prev?.meetingStatus || "NOT_DISCUSSED",
    pwnNeeded: Boolean(prev?.pwnNeeded ?? false),
    addedToIep: Boolean(prev?.addedToIep ?? false),
    followUpNeeded: Boolean(prev?.followUpNeeded ?? false),
  };

  const voicedConcernTarget = enrichTargetWithWaypointVoice(updatedTarget, {
    studentName: studentFullName,
    itemIndex: matchIdx >= 0 ? matchIdx : targets.length,
    forceOverwriteEdited: false,
  }).updatedTarget;

  if (matchIdx >= 0) {
    targets[matchIdx] = voicedConcernTarget;
  } else {
    targets.push(voicedConcernTarget);
  }

  if (existingWs) {
    await updateWorkspace(existingWs.id, {
      parentConcernStatement: updatedPcs,
      meetingTargets: JSON.stringify(targets),
    });
  } else {
    await createWorkspace({
      studentContactId: params.studentContactId,
      title: `Blueprint Call & IEP Prep — ${studentFullName}`,
      status: "PREPARING",
      parentConcernStatement: updatedPcs,
      pcsApproved: false,
      meetingTargets: JSON.stringify(targets),
    });
  }

  return {
    thread,
    updatedTarget,
    parentConcernsStatement: updatedPcs,
    meetingTargetsCount: targets.length,
  };
}

export { getRreJobWithSteps };
