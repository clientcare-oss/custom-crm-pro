import { beforeEach, describe, expect, it, vi } from "vitest";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";
import {
  clearInMemoryRreReviewsForTest,
  recordHumanReviewApproval,
  getRreReviewById,
  listRreQaExceptions,
} from "./db/rreReviews";
import { clearInMemoryRecordsReviewSessionsForTest } from "./db/recordsReviewEngine";
import { resetRreJobStoreForTests, claimNextRreJobStep, failRreJobStep } from "./db/rreJobs";
import {
  resetParentConcernsRegistryForTests,
  listParentConcernsForStudent,
  upsertOrDeduplicateParentConcern,
} from "./db/parentConcernsRegistry";
import {
  resetConcernTrackingForTests,
  listConcernThreadsForStudent,
  recordAdvocateVerificationOnConcern,
  recordHumanConcernResolution,
  suggestTranscriptFollowUpForConcern,
} from "./db/concernTracking";
import { resetRreAiPolicyStoreForTests } from "./services/aiGateway";
import {
  resetRreDeliverablesForTests,
  listRreDeliverablesForReview,
  getPublishedParentSafeBlueprintSummary,
  enqueueFullRecordsReviewPipeline,
  processRreCloudQueueTick,
  prepareSingleStation,
  runBlueprintCallSafetyNetScan,
  applyBlueprintConcernDecisionAndSync,
  clearRreNotificationsForTests,
  runStation09DispatchTerminal,
  getFullReviewWorkspaceSnapshot,
  QUESTION_BANK_AREAS,
  WAYPOINT_QUESTION_BANK,
  matchQuestionBankCandidates,
  type RreNormalizedSourceDoc,
} from "./services/rrePipeline";
import * as contactsDb from "./db/contacts";
import * as meetingWsDb from "./db/meetingWorkspace";

// In-memory synthetic contacts & meeting workspace store so tests exercise real code paths cleanly
const syntheticContacts = new Map<number, any>();
const syntheticWorkspaces = new Map<number, any>();
let nextWsId = 1;

function seedSyntheticContact(contact: {
  id: number;
  firstName: string;
  lastName: string;
  caseId?: string;
  parentContactId?: number | null;
  gradeLevel?: string;
  schoolName?: string;
  jobTitle?: string;
  challenges?: string;
  email?: string;
}) {
  syntheticContacts.set(contact.id, {
    id: contact.id,
    ownerId: 1,
    firstName: contact.firstName,
    lastName: contact.lastName,
    caseId: contact.caseId ?? `WP-SYN-${contact.id}`,
    parentContactId: contact.parentContactId ?? null,
    gradeLevel: contact.gradeLevel ?? "4th Grade",
    schoolName: contact.schoolName ?? "Peachtree Elementary",
    jobTitle: contact.jobTitle ?? "Student",
    challenges: contact.challenges ?? "",
    email: contact.email ?? `family-${contact.id}@example.test`,
    notes: "",
  });
}

function makeAdvocateCtx(): TrpcContext {
  return {
    user: {
      id: 9060114,
      openId: "user_3HamsO4oLoKLKOnDi9BR16e6RZW",
      email: "byron@waypointadvocates.com",
      name: "Byron Honea",
      role: "admin",
      loginMethod: "clerk",
      createdAt: new Date(),
      updatedAt: new Date(),
      lastSignedIn: new Date(),
    } as any,
    staffAccess: {
      isStaff: true,
      employeeId: "EMP-01",
      primaryRole: "management",
      hasAdminAccess: true,
      accountStatus: "active",
    } as any,
    req: { headers: {} } as any,
    res: { cookie: () => {}, clearCookie: () => {} } as any,
  };
}

function makeCompletionOnlyLogDoc(studentContactId: number, fileId = 5001): RreNormalizedSourceDoc {
  const page1 = [
    "PEACHTREE ELEMENTARY — CLASSROOM WORK COMPLETION LOG",
    "Date: September 24, 2026 | Grade 4 Independent Math & Writing Block",
    "Weekly Summary: Student completed 10/10 independent assignments (100% completion rate).",
    "Report Card Status: Passing grade (A-). All worksheets turned in on time.",
    "Teacher Comment: Finished every assigned page this week.",
  ].join("\n");
  return {
    fileId,
    studentContactId,
    fileName: "Classroom_Work_Completion_Log.pdf",
    fileKey: `students/${studentContactId}/Classroom_Work_Completion_Log.pdf`,
    recordGroup: "progress_report",
    documentType: "Progress Report / Classroom Work Log",
    category: "Progress Report",
    documentDate: "2026-09-24",
    uploadedAt: "2026-09-25T14:00:00.000Z",
    isCurrentPlan: false,
    status: "ready",
    pageCount: 1,
    readablePageCount: 1,
    unreadablePageCount: 0,
    ocrRecoveredPageCount: 0,
    pages: [{ pageNumber: 1, text: page1, readable: true }],
    fullText: `[Page 1]\n${page1}`,
    warningMessage: null,
  };
}

function makeBasicIepDoc(studentContactId: number, fileId = 5002): RreNormalizedSourceDoc {
  const page1 = [
    "INDIVIDUALIZED EDUCATION PROGRAM (IEP)",
    "IEP Date: August 18, 2026 | Annual Review Due: August 17, 2027 | Primary Eligibility: Other Health Impairment (OHI)",
    "Student Strengths: Curious, strong verbal reasoning, finishes classwork accurately once engaged.",
    "Present Levels (PLAAFP): Student completes classroom tasks and maintains passing grades across core subjects.",
    "Annual Goal 1 (Independent Work): By August 2027, student will complete assigned classroom work with 80% accuracy on 4/5 trials.",
    "Accommodations: Preferential seating near instruction; check-ins as needed.",
    "Special Education Services: 30 minutes per week consultative support.",
    "Placement / LRE: General Education Classroom (80%+).",
  ].join("\n");
  return {
    fileId,
    studentContactId,
    fileName: "Current_IEP_2026.pdf",
    fileKey: `students/${studentContactId}/Current_IEP_2026.pdf`,
    recordGroup: "current_iep",
    documentType: "Current IEP",
    category: "IEP",
    documentDate: "2026-08-18",
    uploadedAt: "2026-09-01T10:00:00.000Z",
    isCurrentPlan: true,
    status: "ready",
    pageCount: 1,
    readablePageCount: 1,
    unreadablePageCount: 0,
    ocrRecoveredPageCount: 0,
    pages: [{ pageNumber: 1, text: page1, readable: true }],
    fullText: `[Page 1]\n${page1}`,
    warningMessage: null,
  };
}

function makeContradictorySchoolDoc(studentContactId: number, fileId = 5099): RreNormalizedSourceDoc {
  const page1 = [
    "CLASSROOM TEACHER OBSERVATION NOTE",
    "Date: October 12, 2026 | Grade 4 Classroom Observation",
    "Teacher states: Student completes all work independently with zero prompts needed and 100% independent task completion without any adult assistance.",
  ].join("\n");
  return {
    fileId,
    studentContactId,
    fileName: "Teacher_Observation_Note_Oct2026.pdf",
    fileKey: `students/${studentContactId}/Teacher_Observation_Note_Oct2026.pdf`,
    recordGroup: "other",
    documentType: "Classroom Observation Note",
    category: "Observation",
    documentDate: "2026-10-12",
    uploadedAt: "2026-10-13T09:00:00.000Z",
    isCurrentPlan: false,
    status: "ready",
    pageCount: 1,
    readablePageCount: 1,
    unreadablePageCount: 0,
    ocrRecoveredPageCount: 0,
    pages: [{ pageNumber: 1, text: page1, readable: true }],
    fullText: `[Page 1]\n${page1}`,
    warningMessage: null,
  };
}

describe("Waypoint End-to-End Parent Concern Tracking (9 Stations -> Blueprint Call -> Meeting Runner)", () => {
  beforeEach(() => {
    clearInMemoryRreReviewsForTest();
    clearInMemoryRecordsReviewSessionsForTest();
    resetRreJobStoreForTests();
    resetParentConcernsRegistryForTests();
    resetConcernTrackingForTests();
    resetRreAiPolicyStoreForTests();
    resetRreDeliverablesForTests();
    clearRreNotificationsForTests();
    syntheticContacts.clear();
    syntheticWorkspaces.clear();
    nextWsId = 1;

    vi.restoreAllMocks();
    vi.spyOn(contactsDb, "getContactById").mockImplementation(async (id: number) => {
      return syntheticContacts.get(id) ?? null;
    });
    vi.spyOn(contactsDb, "getStudentsByParentContactId").mockImplementation(async (parentId: number) => {
      return Array.from(syntheticContacts.values()).filter(
        (c) => Number(c.parentContactId) === Number(parentId)
      );
    });
    vi.spyOn(meetingWsDb, "getWorkspaceByStudentId").mockImplementation(async (studentId: number) => {
      return syntheticWorkspaces.get(studentId) ?? null;
    });
    vi.spyOn(meetingWsDb, "createWorkspace").mockImplementation(async (data: any) => {
      const ws = { id: nextWsId++, ...data };
      syntheticWorkspaces.set(Number(data.studentContactId), ws);
      return ws;
    });
    vi.spyOn(meetingWsDb, "updateWorkspace").mockImplementation(async (id: number, patch: any) => {
      for (const [sid, ws] of Array.from(syntheticWorkspaces.entries())) {
        if (ws.id === id) {
          const merged = { ...ws, ...patch };
          syntheticWorkspaces.set(sid, merged);
          return merged;
        }
      }
      return null;
    });
  });

  it("loads all 270 Question Bank examples across 27 areas as candidate prompts only (never findings)", () => {
    expect(QUESTION_BANK_AREAS).toHaveLength(27);
    expect(WAYPOINT_QUESTION_BANK).toHaveLength(270);

    const matches = matchQuestionBankCandidates(
      "He finishes his work, but I sit beside him the whole time.",
      "",
      3
    );
    expect(matches.length).toBeGreaterThanOrEqual(1);
    expect(matches[0].area).toBe("Independence and adult help");
    expect(matches[0].isCandidatePromptOnly).toBe(true);
    expect(matches[0].advocacyQuestion.toLowerCase()).toContain("prompt");
  });

  it("proves the synthetic task-initiation case end-to-end across Guided & Unattended Full Review, Blueprint Parent Correction, Meeting Runner, and Zero-Duplicate Reruns", async () => {
    const parentId = 81000;
    const studentId = 81001;
    seedSyntheticContact({ id: parentId, firstName: "Elena", lastName: "Vance", jobTitle: "Parent", gradeLevel: "" });
    seedSyntheticContact({ id: studentId, firstName: "Leo", lastName: "Vance", parentContactId: parentId, caseId: "WP-2026-SYN-81001" });

    const discoveryWords = "He finishes his work, but I sit beside him the whole time.";
    const docs = [makeBasicIepDoc(studentId, 5002), makeCompletionOnlyLogDoc(studentId, 5001)];
    const discoverySignal = {
      sourceKind: "discovery_call" as const,
      sourceRefId: "disc-call-901",
      sourceLabel: "Discovery Call — Sep 20, 2026",
      sourceDate: "2026-09-20T15:00:00.000Z",
      text: discoveryWords,
      priority: "High" as const,
      speaker: "Elena Vance (Parent)",
      attributionKind: "direct_quote" as const,
      timestampRef: "04:18",
    };

    // ── A. Unattended Run Full Review (all 9 stages through atomic lease queue) ──
    const enqueued = await enqueueFullRecordsReviewPipeline({
      studentContactId: studentId,
      operatingMode: "fully_automated",
      triggerSource: "manual",
      actorType: "human_advocate",
      actorUserId: 9060114,
      actorName: "Byron Honea",
      documentsOverride: docs,
      enableAiSynthesis: false,
    });
    const tick = await processRreCloudQueueTick({
      workerId: "test-worker-full",
      maxSteps: 12,
      documentsOverride: docs,
      extraConcernSignals: [discoverySignal],
      enableAiSynthesis: false,
    });
    expect(tick.processedSteps).toBe(9);

    // Inspect persisted Living Concern + 4-part ConcernThread
    const livingConcerns = await listParentConcernsForStudent(studentId);
    expect(livingConcerns).toHaveLength(1);
    const concern = livingConcerns[0];
    expect(concern.concernCode).toBe("PC-01");

    const threads = await listConcernThreadsForStudent(studentId);
    expect(threads).toHaveLength(1);
    const thread = threads[0];

    // 1. Original parent account & source preserved verbatim
    expect(thread.originalWords).toBe(discoveryWords);
    expect(thread.originalSpeaker).toBe("Elena Vance (Parent)");
    expect(thread.originalAttributionKind).toBe("direct_quote");
    expect(thread.caseId).toBe("WP-2026-SYN-81001");

    // 2. Crofty's interpretation separately attributed + multiple plausible readings + ambiguity
    expect(thread.croftyProposedInterpretation.toLowerCase()).toContain("prompting");
    expect(thread.croftyAlternateReadings.length).toBeGreaterThanOrEqual(2);
    expect(thread.ambiguityFlag).toBe(true);
    expect(thread.advocateInterpretation).toBe("");

    // 3. Completion-only school log MUST leave amount of adult prompting UNKNOWN (never falsely answered!)
    expect(thread.evidenceStatus).toBe("partial");
    expect(thread.whatRecordsShow).toContain("Classroom_Work_Completion_Log.pdf");
    expect(thread.whatRemainsUnknown.toLowerCase()).toContain("amount of adult prompting");
    expect(thread.whatRemainsUnknown.toLowerCase()).toContain("unknown");
    expect(thread.proposedBlueprintQuestion.toLowerCase()).toContain("getting started");
    expect(thread.proposedBlueprintQuestion.toLowerCase()).toContain("staying with it");

    // Exact student-scoped evidence citation recorded
    expect(thread.evidenceLinks.some((e) => e.fileName === "Classroom_Work_Completion_Log.pdf" && e.pageNumber === 1)).toBe(true);

    // Permanent Finding ID linked back to concern
    expect(thread.linkedFindingCodes.length).toBeGreaterThanOrEqual(1);
    const snap = await getFullReviewWorkspaceSnapshot(enqueued.review.id);
    const step7Data = (snap?.stageArtifacts[7] as any)?.workingData;
    const linkedFinding = step7Data.findings.find((f: any) =>
      (f.relatedConcernCodes || []).includes("PC-01")
    );
    expect(linkedFinding).toBeTruthy();
    expect(linkedFinding.code).toMatch(/^F-\d{3}$/);

    // Hard human-only separation: automation did NOT verify, confirm, or resolve!
    expect(thread.advocateVerificationStatus).toBe("unverified");
    expect(thread.parentDecisionStatus).toBe("pending_discussion");
    expect(thread.resolutionStatus).toBe("open");
    const reviewAfterAuto = await getRreReviewById(enqueued.review.id);
    expect(reviewAfterAuto?.approvalStatus).toBe("unapproved");

    // Verify Guided Mode produces the exact same concern-driven gap outcome on a second synthetic student
    const guidedStudentId = 81002;
    seedSyntheticContact({ id: guidedStudentId, firstName: "Sam", lastName: "Lane", caseId: "WP-SYN-81002" });
    const guidedDocs = [makeBasicIepDoc(guidedStudentId, 6002), makeCompletionOnlyLogDoc(guidedStudentId, 6001)];
    const guidedCycle = await enqueueFullRecordsReviewPipeline({
      studentContactId: guidedStudentId,
      operatingMode: "guided",
      triggerSource: "manual",
      actorType: "human_advocate",
      actorUserId: 9060114,
      actorName: "Byron Honea",
      documentsOverride: guidedDocs,
    });
    for (let stage = 1; stage <= 9; stage++) {
      await prepareSingleStation({
        reviewId: guidedCycle.review.id,
        studentContactId: guidedStudentId,
        stageNumber: stage,
        operatingMode: "guided",
        actorUserId: 9060114,
        actorName: "Byron Honea",
        documentsOverride: guidedDocs,
        extraConcernSignals: [{ ...discoverySignal, sourceRefId: "disc-guided-902" }],
        enableAiSynthesis: false,
      });
    }
    const guidedThreads = await listConcernThreadsForStudent(guidedStudentId);
    expect(guidedThreads).toHaveLength(1);
    expect(guidedThreads[0].evidenceStatus).toBe("partial");
    expect(guidedThreads[0].whatRemainsUnknown.toLowerCase()).toContain("adult prompting");

    // ── B. Blueprint Call: Enter Parent's Exact Correction ──
    const parentCorrection = "Starting is the hard part. Once he starts, he finishes.";
    const decisionResult = await applyBlueprintConcernDecisionAndSync({
      studentContactId: studentId,
      concernId: concern.id,
      actorUserId: 9060114,
      actorName: "Byron Honea",
      decision: "corrected_and_confirmed",
      parentCorrectionText: parentCorrection,
      priorityRank: 1,
      note: "Parent clarified during Blueprint Call that starting is the bottleneck.",
    });

    // Written request & MeetingTarget now specifically address task initiation!
    expect(decisionResult.thread.parentCorrectionText).toBe(parentCorrection);
    expect(decisionResult.thread.parentDecisionStatus).toBe("corrected_and_confirmed");
    expect(decisionResult.thread.parentConfirmedWrittenRequest.toLowerCase()).toContain("start");
    expect(decisionResult.thread.parentConfirmedWrittenRequest.toLowerCase()).toContain("first cue");
    expect(decisionResult.parentConcernsStatement.toLowerCase()).toContain("how long leo takes to start");
    expect(decisionResult.parentConcernsStatement.toLowerCase()).toContain("first cue");

    // Original wording & completion log citation remain 100% intact & traceable + revision history!
    expect(decisionResult.thread.originalWords).toBe(discoveryWords);
    expect(decisionResult.thread.evidenceLinks.some((e) => e.fileName === "Classroom_Work_Completion_Log.pdf")).toBe(true);
    expect(decisionResult.thread.revisions.map((r) => r.eventType)).toEqual(
      expect.arrayContaining(["original_captured", "crofty_proposed", "parent_corrected"])
    );

    // Meeting Runner target carried cleanly with agreed ask & final_meeting_plan destination!
    const ws = syntheticWorkspaces.get(studentId);
    const targets = JSON.parse(ws.meetingTargets);
    const concernTargets = targets.filter((t: any) => Number(t.linkedConcernId) === concern.id);
    expect(concernTargets).toHaveLength(1);
    expect(concernTargets[0].targetName.toLowerCase()).toContain("task initiation");
    expect(concernTargets[0].quickAdvocateSayThis.toLowerCase()).toContain("how long leo takes to start");
    expect(concernTargets[0].possibleIepWording.toLowerCase()).toContain("first cue");
    expect(concernTargets[0].concernOriginalWords).toBe(discoveryWords);
    expect(concernTargets[0].concernParentCorrection).toBe(parentCorrection);
    expect(concernTargets[0].blueprintDestination).toBe("final_meeting_plan");
    expect(concernTargets[0].meetingStatus).toBe("NOT_DISCUSSED");

    // ── C. Separate Human Decision Axes (Automation Blocked from Verify & Resolve; Transcript Suggests Only) ──
    await expect(
      recordAdvocateVerificationOnConcern({
        studentContactId: studentId,
        concernId: concern.id,
        actorType: "background_automation",
        actorUserId: null,
        actorName: "Automation",
        status: "verified",
      })
    ).rejects.toThrow(/cannot verify/i);

    const verifiedThread = await recordAdvocateVerificationOnConcern({
      studentContactId: studentId,
      concernId: concern.id,
      actorType: "human_advocate",
      actorUserId: 9060114,
      actorName: "Byron Honea",
      status: "verified",
    });
    expect(verifiedThread.advocateVerificationStatus).toBe("verified");
    expect(verifiedThread.resolutionStatus).toBe("open");

    // Transcript match suggests follow-up WITHOUT auto-resolving!
    const withSuggestion = await suggestTranscriptFollowUpForConcern({
      studentContactId: studentId,
      concernId: concern.id,
      transcriptRef: "IEP-Meeting-Oct2026#12:40",
      excerpt: "Teacher agreed to log start time and first cue for two weeks.",
      schoolResponseSummary: "School verbally agreed to collect a 2-week start-latency log.",
      suggestedStatus: "implementation_pending",
    });
    expect(withSuggestion.resolutionStatus).toBe("implementation_pending");
    expect(withSuggestion.proposedTranscriptMatch?.awaitingHumanConfirmation).toBe(true);

    // Automation cannot mark resolved
    await expect(
      recordHumanConcernResolution({
        studentContactId: studentId,
        concernId: concern.id,
        actorType: "background_automation",
        actorUserId: null,
        actorName: "Automation",
        resolutionStatus: "resolved",
      })
    ).rejects.toThrow(/human confirmation/i);

    // ── D. Rerun & Retry After Interruption Creates ZERO Duplicates & Preserves Parent Wording ──
    const targetCountBeforeRerun = targets.length;
    const rerun = await enqueueFullRecordsReviewPipeline({
      studentContactId: studentId,
      reviewId: enqueued.review.id,
      operatingMode: "fully_automated",
      triggerSource: "manual",
      actorType: "human_advocate",
      actorUserId: 9060114,
      actorName: "Byron Honea",
      idempotencyKey: `retry-test-${studentId}`,
      documentsOverride: docs,
      enableAiSynthesis: false,
    });
    // Simulate mid-flight failure on step 1 then safe retry recovery
    const claimed = await claimNextRreJobStep({ workerId: "crash-worker", executionTarget: "cloud" });
    expect(claimed).not.toBeNull();
    await failRreJobStep({
      stepId: claimed!.id,
      workerId: "crash-worker",
      leaseToken: claimed!.leaseToken!,
      errorCode: "TRANSIENT_TIMEOUT",
      errorMessage: "Simulated interruption",
      retryable: true,
    });
    await processRreCloudQueueTick({
      workerId: "recovery-worker",
      maxSteps: 12,
      documentsOverride: docs,
      extraConcernSignals: [discoverySignal],
      enableAiSynthesis: false,
    });

    expect(await listParentConcernsForStudent(studentId)).toHaveLength(1);
    const threadsAfterRerun = await listConcernThreadsForStudent(studentId);
    expect(threadsAfterRerun).toHaveLength(1);
    expect(threadsAfterRerun[0].originalWords).toBe(discoveryWords);
    expect(threadsAfterRerun[0].parentCorrectionText).toBe(parentCorrection);

    const targetsAfterRerun = JSON.parse(syntheticWorkspaces.get(studentId).meetingTargets);
    expect(targetsAfterRerun).toHaveLength(targetCountBeforeRerun);
    expect(
      targetsAfterRerun.filter((t: any) => Number(t.linkedConcernId) === concern.id)
    ).toHaveLength(1);

    // ── E. Later Contradictory Document Reopens Question Without Overwriting Parent Wording ──
    const docsWithConflict = [...docs, makeContradictorySchoolDoc(studentId, 5099)];
    const conflictRun = await enqueueFullRecordsReviewPipeline({
      studentContactId: studentId,
      reviewId: rerun.review.id,
      operatingMode: "fully_automated",
      triggerSource: "manual",
      actorType: "human_advocate",
      actorUserId: 9060114,
      actorName: "Byron Honea",
      idempotencyKey: `conflict-rerun-${studentId}`,
      documentsOverride: docsWithConflict,
      enableAiSynthesis: false,
    });
    await processRreCloudQueueTick({
      workerId: "conflict-worker",
      maxSteps: 12,
      documentsOverride: docsWithConflict,
      extraConcernSignals: [discoverySignal],
      priorFileIds: docs.map((d) => d.fileId),
      enableAiSynthesis: false,
    });

    const reopenedThreads = await listConcernThreadsForStudent(studentId);
    expect(reopenedThreads[0].evidenceStatus).toBe("conflicting");
    expect(reopenedThreads[0].reopenedForReview).toBe(true);
    expect(reopenedThreads[0].advocateVerificationStatus).toBe("needs_revision");
    expect(reopenedThreads[0].conflictingAccounts.length).toBeGreaterThanOrEqual(2);
    // Original wording AND parent correction MUST NOT be overwritten!
    expect(reopenedThreads[0].originalWords).toBe(discoveryWords);
    expect(reopenedThreads[0].parentCorrectionText).toBe(parentCorrection);
    expect(reopenedThreads[0].revisions.some((r) => r.eventType === "document_reopened")).toBe(true);

    const qaExceptions = await listRreQaExceptions(conflictRun.review.id);
    expect(qaExceptions.some((e) => e.exceptionCode === "EX-CONCERN-REOPENED-PC-01")).toBe(true);
    expect(qaExceptions.some((e) => e.exceptionCode === "EX-CONCERN-CONFLICT-PC-01")).toBe(true);
  });

  it("enforces sibling isolation, scheduled Blueprint fallback, Local-Only fail-closed, and family publication separation", async () => {
    const parentId = 82000;
    const siblingA = 82001;
    const siblingB = 82002;
    seedSyntheticContact({ id: parentId, firstName: "Maya", lastName: "Brooks", jobTitle: "Parent", gradeLevel: "" });
    seedSyntheticContact({ id: siblingA, firstName: "Noah", lastName: "Brooks", parentContactId: parentId, caseId: "WP-SYN-A" });
    seedSyntheticContact({ id: siblingB, firstName: "Chloe", lastName: "Brooks", parentContactId: parentId, caseId: "WP-SYN-B" });

    // Seed distinct concerns & distinct docs per sibling
    await upsertOrDeduplicateParentConcern({
      studentContactId: siblingA,
      parentContactId: parentId,
      title: "Independent Work & Adult Prompting",
      subtitle: "He finishes his work, but I sit beside him the whole time.",
      priority: "High",
      actorType: "human_advocate",
      actorUserId: 9060114,
      source: {
        sourceKind: "discovery_call",
        sourceRefId: "disc-sib-a",
        sourceLabel: "Discovery Call — Noah",
        sourceDate: "2026-09-20T12:00:00.000Z",
        excerpt: "He finishes his work, but I sit beside him the whole time.",
      },
    });
    await upsertOrDeduplicateParentConcern({
      studentContactId: siblingB,
      parentContactId: parentId,
      title: "Bus Ride Length",
      subtitle: "The bus ride is so long she's worn out before school starts.",
      priority: "Medium",
      actorType: "human_advocate",
      actorUserId: 9060114,
      source: {
        sourceKind: "discovery_call",
        sourceRefId: "disc-sib-b",
        sourceLabel: "Discovery Call — Chloe",
        sourceDate: "2026-09-20T12:00:00.000Z",
        excerpt: "The bus ride is so long she's worn out before school starts.",
      },
    });

    const docsMap = new Map<number, RreNormalizedSourceDoc[]>([
      [siblingA, [makeBasicIepDoc(siblingA, 7101), makeCompletionOnlyLogDoc(siblingA, 7102)]],
      [siblingB, [makeBasicIepDoc(siblingB, 7201)]],
    ]);

    // 1. Scheduled Blueprint Call Safety Net automatically prepares BOTH siblings independently!
    const nowMs = Date.parse("2026-10-01T12:00:00.000Z");
    const safetyScan = await runBlueprintCallSafetyNetScan({
      nowMs,
      upcomingAppointmentsOverride: [
        {
          id: 9901,
          title: "IEP Blueprint Call — Brooks Family",
          contactId: parentId,
          startTime: "2026-10-02T14:00:00.000Z",
          status: "Scheduled",
        },
      ],
      documentsByStudentOverride: docsMap,
      executeCloudStepsImmediately: true,
    });
    expect(safetyScan.triggeredCount).toBe(2);

    const threadsA = await listConcernThreadsForStudent(siblingA);
    const threadsB = await listConcernThreadsForStudent(siblingB);
    expect(threadsA).toHaveLength(1);
    expect(threadsB).toHaveLength(1);
    expect(threadsA[0].originalWords).toContain("sit beside him");
    expect(threadsB[0].originalWords).toContain("bus ride");
    expect(threadsA[0].evidenceLinks.every((e) => e.fileId !== 7201)).toBe(true);
    expect(threadsB[0].evidenceLinks.every((e) => e.fileId !== 7102)).toBe(true);

    // 2. Family-View Publication Separation: unpublished automated draft MUST NOT appear to family!
    expect(await getPublishedParentSafeBlueprintSummary(siblingA)).toBeNull();

    // Human advocate approves Station 08 & publishes Station 09 parent portal release
    const reviewAId = safetyScan.triggered.find((t) => t.studentContactId === siblingA)!.reviewId;
    const revA = (await getRreReviewById(reviewAId))!;
    const approvedA = await recordHumanReviewApproval({
      reviewId: reviewAId,
      expectedVersion: revA.version,
      actorType: "human_advocate",
      actorUserId: 9060114,
      actorName: "Byron Honea",
      checklistConfirmedCount: 8,
      checklistRequiredCount: 8,
      allowDocumentedLimitations: true,
    });
    const snapA = (await getFullReviewWorkspaceSnapshot(reviewAId))!;
    await runStation09DispatchTerminal(
      {
        reviewId: reviewAId,
        studentContactId: siblingA,
        operatingMode: "fully_automated",
        actorType: "human_advocate",
        actorUserId: 9060114,
        actorName: "Byron Honea",
      },
      {
        intake: (snapA.stageArtifacts[1] as any).workingData,
        step2Profile: (snapA.stageArtifacts[2] as any).workingData,
        concerns: await listParentConcernsForStudent(siblingA),
        step5Iep: (snapA.stageArtifacts[5] as any).workingData,
        step6Alignment: (snapA.stageArtifacts[6] as any).workingData,
        step7Findings: (snapA.stageArtifacts[7] as any).workingData,
        isFinalRelease: true,
        expectedVersion: approvedA.version,
        releases: {
          case_records: true,
          parent_portal: true,
          blueprint_call: true,
          follow_up_tasks: true,
          case_compass: true,
        },
      }
    );

    const parentSummary = await getPublishedParentSafeBlueprintSummary(siblingA);
    expect(parentSummary).not.toBeNull();
    expect(parentSummary!.concernGuides).toHaveLength(1);
    expect(parentSummary!.concernGuides[0].yourWords).toBe(
      "He finishes his work, but I sit beside him the whole time."
    );
    expect(parentSummary!.concernGuides[0].whatWeFoundOrStillNeed.toLowerCase()).toContain("unknown");
    // ZERO internal AI/Crofty/QA metadata in family view!
    const serializedParentView = JSON.stringify(parentSummary);
    expect(serializedParentView).not.toMatch(/Crofty|AI-prepared|QA exception|local_worker|human-verified/i);

    // Post-publication parent correction retains earlier published snapshot version in history!
    const afterPubCorrection = await applyBlueprintConcernDecisionAndSync({
      studentContactId: siblingA,
      concernId: threadsA[0].concernId,
      actorUserId: 9060114,
      actorName: "Byron Honea",
      decision: "corrected_and_confirmed",
      parentCorrectionText: "Starting is the hard part. Once he starts, he finishes.",
    });
    expect(afterPubCorrection.thread.publishedSnapshotVersion).toBe(1);
    expect(afterPubCorrection.thread.publishedWordingHistory.length).toBeGreaterThanOrEqual(1);
    expect(afterPubCorrection.thread.advocateVerificationStatus).toBe("needs_revision");

    // All 8 deliverables exist on the finalized review
    const deliverables = await listRreDeliverablesForReview(reviewAId);
    expect(deliverables).toHaveLength(8);

    // 3. Local-Only AI Fail-Closed: Station 05/07 MUST fail closed (never silently fallback to cloud!)
    const localStudentId = 82003;
    seedSyntheticContact({ id: localStudentId, firstName: "Owen", lastName: "Park", caseId: "WP-SYN-LOCAL" });
    const localDocs = [makeBasicIepDoc(localStudentId, 7301), makeCompletionOnlyLogDoc(localStudentId, 7302)];
    const localCycle = await enqueueFullRecordsReviewPipeline({
      studentContactId: localStudentId,
      operatingMode: "guided",
      triggerSource: "manual",
      actorType: "human_advocate",
      actorUserId: 9060114,
      actorName: "Byron Honea",
      documentsOverride: localDocs,
    });
    await expect(
      prepareSingleStation({
        reviewId: localCycle.review.id,
        studentContactId: localStudentId,
        stageNumber: 5,
        operatingMode: "guided",
        actorUserId: 9060114,
        actorName: "Byron Honea",
        documentsOverride: localDocs,
        enableAiSynthesis: true,
        policyOverride: {
          aiRoutingMode: "local_only_ai",
          storageResidencyMode: "hosted_cloud_storage",
          failClosedOnLocalUnavailable: true,
          capabilityRouting: {
            ocr: "local_worker",
            embeddings: "local_worker",
            extraction: "local_worker",
            inference: "local_worker",
            document_analysis: "local_worker",
          },
          localWorkerLeaseTtlSec: 120,
          localWorkerUnavailableTimeoutSec: 600,
          autoPrepareBlueprintEnabled: true,
          autoPrepareBlueprintLeadHours: 72,
          updatedByUserId: 9060114,
          updatedAt: new Date().toISOString(),
        },
      })
    ).rejects.toThrow();

    // 4. Live tRPC router end-to-end check (`listConcernThreads`, `searchQuestionBank`, `recordBlueprintConcernDecision`)
    const caller = appRouter.createCaller(makeAdvocateCtx());
    const qbRes = await caller.recordsReviewEngine.searchQuestionBank({
      query: "He finishes his work, but I sit beside him the whole time.",
      limit: 3,
    });
    expect(qbRes.areas).toHaveLength(27);
    expect(qbRes.matches[0].area).toBe("Independence and adult help");

    const listed = await caller.recordsReviewEngine.listConcernThreads({
      studentContactId: siblingA,
    });
    expect(listed.items).toHaveLength(1);
    expect(listed.items[0].thread.originalWords).toContain("sit beside him");
  });

  it("treats passing grades and listed IEP services without delivery logs as partial/unverified and enforces staff-only tRPC boundaries", async () => {
    const studentId = 83001;
    seedSyntheticContact({ id: studentId, firstName: "Milo", lastName: "Reed", caseId: "WP-SYN-83001" });

    const iepWithListedSupport: RreNormalizedSourceDoc = {
      fileId: 8301,
      studentContactId: studentId,
      fileName: "Milo_IEP_2026.pdf",
      category: "current_iep",
      recordGroup: "current_iep",
      uploadedAt: "2026-09-01T10:00:00.000Z",
      isCurrentPlan: true,
      status: "ready",
      pageCount: 2,
      readablePageCount: 2,
      unreadablePageCount: 0,
      ocrRecoveredPageCount: 0,
      pages: [
        {
          pageNumber: 1,
          text: "ANNUAL IEP — Milo Reed. Services: Specialized reading instruction 150 minutes per week. Accommodations: Extended time, graphic organizer, check-ins for understanding.",
          readable: true,
        },
        {
          pageNumber: 2,
          text: "Quarter 1 Report Card Summary: ELA Grade B (84% passing). Math Grade B+ (88% passing). No service delivery log or accommodation implementation data attached.",
          readable: true,
        },
      ],
      fullText:
        "[Page 1]\nANNUAL IEP — Milo Reed. Services: Specialized reading instruction 150 minutes per week. Accommodations: Extended time, graphic organizer, check-ins for understanding.\n[Page 2]\nQuarter 1 Report Card Summary: ELA Grade B (84% passing). Math Grade B+ (88% passing). No service delivery log or accommodation implementation data attached.",
      warningMessage: null,
    };

    const enqueued = await enqueueFullRecordsReviewPipeline({
      studentContactId: studentId,
      operatingMode: "fully_automated",
      triggerSource: "manual",
      actorType: "human_advocate",
      actorUserId: 9060114,
      actorName: "Byron Honea",
      documentsOverride: [iepWithListedSupport],
      enableAiSynthesis: false,
    });
    await processRreCloudQueueTick({
      workerId: "test-worker-delivery",
      maxSteps: 12,
      documentsOverride: [iepWithListedSupport],
      extraConcernSignals: [
        {
          sourceKind: "parent_email",
          sourceRefId: "email-8301",
          sourceLabel: "Parent Email — Oct 2, 2026",
          sourceDate: "2026-10-02T14:00:00.000Z",
          text: "He has a B in reading, but the IEP lists reading services and accommodations and he says he never gets them in class.",
          priority: "High",
          speaker: "Parent",
          attributionKind: "parent_written",
        },
      ],
      enableAiSynthesis: false,
    });

    const threads = await listConcernThreadsForStudent(studentId);
    expect(threads).toHaveLength(1);
    expect(threads[0].evidenceStatus).toBe("partial");
    expect(threads[0].plannedVsDelivered.plannedSupportSummary).toBeTruthy();
    expect((threads[0].plannedVsDelivered.documentedDeliverySummary || "").toLowerCase()).toContain(
      "no classroom implementation"
    );
    expect(threads[0].whatRemainsUnknown.toLowerCase()).toMatch(
      /service|accommodation|delivery|implementation|undocumented|passing/
    );

    // Advocate can execute Blueprint decision, advocate verification, and human resolution through tRPC
    const advocateCaller = appRouter.createCaller(makeAdvocateCtx());
    const decisionRes = await advocateCaller.recordsReviewEngine.recordBlueprintConcernDecision({
      studentContactId: studentId,
      concernId: threads[0].concernId,
      decision: "confirmed",
      priorityRank: 1,
      note: "Parent confirmed asking for actual service delivery logs.",
    });
    expect(decisionRes.thread.parentDecisionStatus).toBe("confirmed");

    const verifiedRes = await advocateCaller.recordsReviewEngine.verifyConcernAsAdvocate({
      studentContactId: studentId,
      concernId: threads[0].concernId,
      status: "verified",
    });
    expect(verifiedRes.advocateVerificationStatus).toBe("verified");

    const resolvedRes = await advocateCaller.recordsReviewEngine.resolveConcernAsHuman({
      studentContactId: studentId,
      concernId: threads[0].concernId,
      resolutionStatus: "awaiting_school_response",
      schoolResponseSummary: "Requested monthly service logs and accommodation fidelity sheet.",
    });
    expect(resolvedRes.resolutionStatus).toBe("awaiting_school_response");
    expect(enqueued.review.id).toBeGreaterThan(0);

    // Non-staff parent caller MUST be blocked from advocate concern-tracking internals
    const parentCtx: TrpcContext = {
      ...makeAdvocateCtx(),
      staffAccess: null,
      user: {
        ...makeAdvocateCtx().user!,
        id: 999999,
        openId: "parent-portal-user-999999",
        role: "client",
        name: "Parent Portal User",
        email: "parent@example.com",
      },
    };
    const parentCaller = appRouter.createCaller(parentCtx);
    await expect(
      parentCaller.recordsReviewEngine.listConcernThreads({ studentContactId: studentId })
    ).rejects.toThrow();
    await expect(
      parentCaller.recordsReviewEngine.verifyConcernAsAdvocate({
        studentContactId: studentId,
        concernId: threads[0].concernId,
        status: "verified",
      })
    ).rejects.toThrow();
  });
});
