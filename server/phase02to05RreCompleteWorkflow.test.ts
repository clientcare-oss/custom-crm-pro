import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";
import { inMemoryContacts } from "./db/contacts";
import { getCaseCompassDrafts } from "./db/compass";
import { getWorkspaceByStudentId } from "./db/meetingWorkspace";
import {
  clearInMemoryRecordsReviewSessionsForTest,
  getOrCreateRecordsReviewSession,
} from "./db/recordsReviewEngine";
import {
  clearInMemoryRreReviewsForTest,
  createRreReviewCycle,
  getRreReviewById,
  getRreStageArtifact,
  listReviewCyclesForStudent,
  listRreAuditLog,
  listRreQaExceptions,
  recordHumanReviewApproval,
  updateRreReviewWithOptimisticLock,
} from "./db/rreReviews";
import {
  claimNextRreJobStep,
  completeRreJobStep,
  getRreJobWithSteps,
  listRreJobsForReview,
  resetRreJobStoreForTests,
} from "./db/rreJobs";
import {
  combineParentConcerns,
  listParentConcernsForStudent,
  resetParentConcernsRegistryForTests,
  updateParentConcern,
  upsertOrDeduplicateParentConcern,
} from "./db/parentConcernsRegistry";
import {
  clearInternalAiTelemetryLogForTests,
  resetRreAiPolicyStoreForTests,
  updateRreAiPolicyConfig,
} from "./services/aiGateway";
import {
  clearRreNotificationsForTests,
  enqueueFullRecordsReviewPipeline,
  executeLeasedRreStep,
  getPublishedParentSafeBlueprintSummary,
  listRecentRreNotifications,
  listRreDeliverablesForReview,
  persistVerifiedStudentProfileToCrm,
  prepareSingleStation,
  processRreCloudQueueTick,
  resetRreDeliverablesForTests,
  runBlueprintCallSafetyNetScan,
  runLocalPullWorkerPollOnce,
  runStation09DispatchTerminal,
  type RreNormalizedSourceDoc,
} from "./services/rrePipeline";
import { handleRreWorkerRequest } from "./routers/rreWorker";
import {
  resetStaffAccessMemoryToDefaults,
  upsertStaffAccessProfile,
} from "./_core/staffAccess";

const PARENT_FAMILY_ID = 92000;
const STUDENT_A_ID = 92001;
const STUDENT_B_ID = 92002;

function seedSyntheticFamilyContacts() {
  inMemoryContacts.set(PARENT_FAMILY_ID, {
    id: PARENT_FAMILY_ID,
    firstName: "Elena",
    lastName: "Synthetic",
    email: "elena.synthetic@example.test",
    jobTitle: "Parent",
    parentContactId: null,
    caseId: "CASE-SYN-92000",
  } as any);

  inMemoryContacts.set(STUDENT_A_ID, {
    id: STUDENT_A_ID,
    firstName: "Liam",
    lastName: "Synthetic",
    email: "elena.synthetic@example.test",
    jobTitle: "Student",
    parentContactId: PARENT_FAMILY_ID,
    caseId: "CASE-SYN-92001",
    dateOfBirth: "2014-03-14",
    gradeLevel: "7th Grade",
    schoolName: "North Synthetic Middle",
    countyDistrict: "Synthetic County",
    planType: "IEP",
    iepEligibility: "Specific Learning Disability",
    medicalDiagnoses: "Dyslexia, ADHD",
    challenges:
      "Reading fluency below grade level; Written expression needs explicit structured goal; Sensory overwhelm in noisy hallways",
    notes: "Parent requested speech-to-text and reading intervention review",
  } as any);

  inMemoryContacts.set(STUDENT_B_ID, {
    id: STUDENT_B_ID,
    firstName: "Maya",
    lastName: "Synthetic",
    email: "elena.synthetic@example.test",
    jobTitle: "Student",
    parentContactId: PARENT_FAMILY_ID,
    caseId: "CASE-SYN-92002",
    dateOfBirth: "2016-09-22",
    gradeLevel: "4th Grade",
    schoolName: "North Synthetic Elementary",
    countyDistrict: "Synthetic County",
    planType: "IEP",
    iepEligibility: "Speech or Language Impairment",
    medicalDiagnoses: "Expressive Language Disorder",
    challenges: "Speech articulation and expressive language therapy minutes reduced",
    notes: "Separate sibling case — must never mix with Student A records",
  } as any);
}

function buildSyntheticStudentADocs(opts?: { includeNewEval?: boolean }): RreNormalizedSourceDoc[] {
  const docs: RreNormalizedSourceDoc[] = [
    {
      fileId: 8001,
      studentContactId: STUDENT_A_ID,
      fileName: "Current_IEP_Oct_2026.pdf",
      fileKey: "iep-documents/92001_current_iep.pdf",
      recordGroup: "current_iep",
      documentType: "Current IEP",
      category: "IEP",
      documentDate: "2026-10-30",
      uploadedAt: "2026-11-01T12:00:00.000Z",
      isCurrentPlan: true,
      status: "ready",
      pageCount: 3,
      readablePageCount: 3,
      unreadablePageCount: 0,
      ocrRecoveredPageCount: 0,
      warningMessage: null,
      pages: [
        {
          pageNumber: 1,
          readable: true,
          text: "IEP Date: Oct 30, 2026\nStudent: Liam Synthetic\nGrade: 7th Grade\nPrimary Eligibility: Specific Learning Disability\nPresent Levels (PLAAFP): Liam reads at a 5th grade fluency level and demonstrates significant difficulty in written expression and sensory regulation.\nParent Concerns: Parent is concerned about slow reading fluency growth and missing written expression support.",
        },
        {
          pageNumber: 2,
          readable: true,
          text: "Annual Goal 1: Given grade-level passages, Liam will improve reading comprehension from 70% to 85% accuracy on weekly probes by May 30, 2027.\nAnnual Goal 2: Liam will improve writing paragraph structure.\nProgress Monitoring: Weekly reading probes reported quarterly.\nAccommodations: Extended time, text-to-speech, preferential seating.",
        },
        {
          pageNumber: 3,
          readable: true,
          text: "Special Education Services: Reading specialized instruction 5x/week 45 min.\nRelated Services: Speech therapy 1x/week 30 min.\nPlacement / LRE: General Education with resource pull-out.\nESY: Not eligible for Extended School Year.\nSpecial Factors: Assistive technology considered.",
        },
      ],
      fullText: "",
    },
    {
      fileId: 8002,
      studentContactId: STUDENT_A_ID,
      fileName: "Previous_IEP_May_2026.pdf",
      fileKey: "iep-documents/92001_prev_iep.pdf",
      recordGroup: "historical_iep",
      documentType: "Previous IEP",
      category: "IEP",
      documentDate: "2026-05-01",
      uploadedAt: "2026-05-05T12:00:00.000Z",
      isCurrentPlan: false,
      status: "ready",
      pageCount: 1,
      readablePageCount: 1,
      unreadablePageCount: 0,
      ocrRecoveredPageCount: 0,
      warningMessage: null,
      pages: [
        {
          pageNumber: 1,
          readable: true,
          text: "Previous IEP Date: May 1, 2026\nSpecial Education Services: Reading specialized instruction 3x/week 45 min.\nRelated Services: Speech therapy 2x/week 30 min.\nAnnual Goal 1: Liam will read passages with 75% accuracy by May 2026.",
        },
      ],
      fullText: "",
    },
    {
      fileId: 8003,
      studentContactId: STUDENT_A_ID,
      fileName: "Psychoeducational_Evaluation_2026.pdf",
      fileKey: "client-files/92001_psychoed_2026.pdf",
      recordGroup: "school_evaluation",
      documentType: "Psychoeducational Evaluation",
      category: "Evaluation",
      documentDate: "2026-04-14",
      uploadedAt: "2026-04-20T12:00:00.000Z",
      isCurrentPlan: false,
      status: "ready",
      pageCount: 2,
      readablePageCount: 2,
      unreadablePageCount: 0,
      ocrRecoveredPageCount: 0,
      warningMessage: null,
      pages: [
        {
          pageNumber: 1,
          readable: true,
          text: "Evaluator: Dr. Morgan Reed, School Psychologist\nReading Fluency: Standard Score 76 (5th percentile)\nWritten Expression: Standard Score 74 (4th percentile)\nVerbal Comprehension: Standard Score 108 (70th percentile)",
        },
        {
          pageNumber: 2,
          readable: true,
          text: "Strengths: Strong oral reasoning and collaborative peer engagement.\nAreas of Need: Structured literacy decoding, reading fluency, and written expression organization.\nRecommendations: Provide explicit multisensory reading instruction and written expression goal with assistive technology.",
        },
      ],
      fullText: "",
    },
    {
      fileId: 8004,
      studentContactId: STUDENT_A_ID,
      fileName: "IEP_Progress_Report_Fall_2026.pdf",
      fileKey: "client-files/92001_progress_fall_2026.pdf",
      recordGroup: "progress_report",
      documentType: "Progress Report",
      category: "Progress Report",
      documentDate: "2026-11-15",
      uploadedAt: "2026-11-16T12:00:00.000Z",
      isCurrentPlan: false,
      status: "ready",
      pageCount: 1,
      readablePageCount: 1,
      unreadablePageCount: 0,
      ocrRecoveredPageCount: 0,
      warningMessage: null,
      pages: [
        {
          pageNumber: 1,
          readable: true,
          text: "Progress Report Fall 2026: Reading fluency progress is below expected rate (currently 71% vs 85% target; insufficient progress toward goal).",
        },
      ],
      fullText: "",
    },
  ];

  if (opts?.includeNewEval) {
    docs.push({
      fileId: 8005,
      studentContactId: STUDENT_A_ID,
      fileName: "Private_OT_Sensory_Evaluation_Dec_2026.pdf",
      fileKey: "client-files/92001_ot_eval_dec_2026.pdf",
      recordGroup: "outside_evaluation",
      documentType: "Occupational Therapy Evaluation",
      category: "Evaluation",
      documentDate: "2026-12-05",
      uploadedAt: "2026-12-07T12:00:00.000Z",
      isCurrentPlan: false,
      status: "ready",
      pageCount: 1,
      readablePageCount: 1,
      unreadablePageCount: 0,
      ocrRecoveredPageCount: 0,
      warningMessage: null,
      pages: [
        {
          pageNumber: 1,
          readable: true,
          text: "Evaluator: Outside OT Clinic\nSensory Processing: Standard Score 72 (3rd percentile)\nRecommendations: Direct OT 1x/week 30 min and noise-canceling headphones.",
        },
      ],
      fullText: "",
    });
  }

  for (const d of docs) {
    d.fullText = d.pages.map((p) => `[Page ${p.pageNumber}]\n${p.text}`).join("\n\n");
  }
  return docs;
}

function buildSyntheticStudentBDocs(): RreNormalizedSourceDoc[] {
  const doc: RreNormalizedSourceDoc = {
    fileId: 8101,
    studentContactId: STUDENT_B_ID,
    fileName: "Maya_Current_IEP_Nov_2026.pdf",
    fileKey: "iep-documents/92002_maya_iep.pdf",
    recordGroup: "current_iep",
    documentType: "Current IEP",
    category: "IEP",
    documentDate: "2026-11-10",
    uploadedAt: "2026-11-12T12:00:00.000Z",
    isCurrentPlan: true,
    status: "ready",
    pageCount: 1,
    readablePageCount: 1,
    unreadablePageCount: 0,
    ocrRecoveredPageCount: 0,
    warningMessage: null,
    pages: [
      {
        pageNumber: 1,
        readable: true,
        text: "IEP Date: Nov 10, 2026\nStudent: Maya Synthetic\nPrimary Eligibility: Speech or Language Impairment\nPresent Levels (PLAAFP): Maya shows expressive language and speech articulation needs.\nAnnual Goal 1: Maya will produce target speech phonemes with 85% accuracy across 4 consecutive probes by Nov 2027.\nRelated Services: Speech therapy 2x/week 30 min.",
      },
    ],
    fullText: "",
  };
  doc.fullText = `[Page 1]\n${doc.pages[0].text}`;
  return [doc];
}

function createParentCtx(): TrpcContext {
  return {
    user: {
      id: PARENT_FAMILY_ID,
      openId: "synthetic-elena-parent",
      email: "elena.synthetic@example.test",
      name: "Elena Synthetic",
      loginMethod: "clerk",
      role: "client",
      createdAt: new Date(),
      updatedAt: new Date(),
      lastSignedIn: new Date(),
    },
    portalContactId: PARENT_FAMILY_ID,
    req: { protocol: "https", headers: {} } as any,
    res: { clearCookie: () => {} } as any,
  } as any;
}

function createAdminCtx(): TrpcContext {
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

describe("Records Review Engine (PG-056) — 15 Mandatory End-to-End Synthetic Scenarios", () => {
  const originalWorkerToken = process.env.RRE_LOCAL_WORKER_TOKEN;
  const originalJwtSecret = process.env.JWT_SECRET;
  const originalCfAi = (globalThis as any).__CF_ENV_AI__;

  beforeEach(() => {
    clearInMemoryRreReviewsForTest();
    clearInMemoryRecordsReviewSessionsForTest();
    resetRreJobStoreForTests();
    resetRreAiPolicyStoreForTests();
    resetParentConcernsRegistryForTests();
    resetRreDeliverablesForTests();
    clearInternalAiTelemetryLogForTests();
    clearRreNotificationsForTests();
    resetStaffAccessMemoryToDefaults();
    inMemoryContacts.delete(PARENT_FAMILY_ID);
    inMemoryContacts.delete(STUDENT_A_ID);
    inMemoryContacts.delete(STUDENT_B_ID);
    seedSyntheticFamilyContacts();
    process.env.JWT_SECRET = "phase06-synthetic-jwt-secret-0123456789abcdef";
    process.env.RRE_LOCAL_WORKER_TOKEN = "phase06-local-worker-token-0123456789abcdef";
    delete (globalThis as any).__CF_ENV_AI__;
  });

  afterEach(() => {
    if (originalWorkerToken !== undefined) process.env.RRE_LOCAL_WORKER_TOKEN = originalWorkerToken;
    else delete process.env.RRE_LOCAL_WORKER_TOKEN;
    if (originalJwtSecret !== undefined) process.env.JWT_SECRET = originalJwtSecret;
    else delete process.env.JWT_SECRET;
    if (originalCfAi !== undefined) (globalThis as any).__CF_ENV_AI__ = originalCfAi;
    else delete (globalThis as any).__CF_ENV_AI__;
    vi.restoreAllMocks();
  });

  it("Scenario 1: Complete Guided Records Review (Stations 01 -> 09, CRM profile persist, human approval, pending Case Compass draft & lock)", async () => {
    const docs = buildSyntheticStudentADocs();
    const review = await createRreReviewCycle({
      studentContactId: STUDENT_A_ID,
      parentContactId: PARENT_FAMILY_ID,
      operatingMode: "guided",
      triggerSource: "manual",
      actorType: "human_advocate",
      actorUserId: 9060114,
      actorName: "Byron Honea",
    });

    // Advance sequentially through Stations 01 -> 08
    for (let s = 1; s <= 8; s++) {
      await prepareSingleStation({
        reviewId: review.id,
        studentContactId: STUDENT_A_ID,
        stageNumber: s,
        operatingMode: "guided",
        actorUserId: 9060114,
        actorName: "Byron Honea",
        documentsOverride: docs,
      });
    }

    // Verify Station 02 verified profile persists cleanly back into CRM contact
    const art2 = await getRreStageArtifact(review.id, 2);
    const step2 = JSON.parse(art2!.workingJson);
    const crmSync = await persistVerifiedStudentProfileToCrm({
      studentContactId: STUDENT_A_ID,
      reviewId: review.id,
      actorUserId: 9060114,
      actorName: "Byron Honea",
      values: {
        ...step2.values,
        identity: { ...step2.values.identity, grade: "8th Grade" },
      },
    });
    expect(crmSync.updatedFields).toContain("gradeLevel");

    // Verify Station 05 detected historical speech reduction (2x -> 1x) and SMART goals
    const art5 = await getRreStageArtifact(review.id, 5);
    const step5 = JSON.parse(art5!.workingJson);
    expect(step5.goals.length).toBeGreaterThanOrEqual(2);
    expect(step5.keyChanges.some((c: any) => c.direction === "Decreased")).toBe(true);

    // Verify Station 07 consolidated deduplicated findings with permanent Finding IDs (F-001...)
    const art7 = await getRreStageArtifact(review.id, 7);
    const step7 = JSON.parse(art7!.workingJson);
    expect(step7.findings.length).toBeGreaterThanOrEqual(2);
    expect(step7.findings[0].code).toBe("F-001");

    // Human advocate approves on Station 08
    const currentBeforeApproval = (await getRreReviewById(review.id))!;
    const approved = await recordHumanReviewApproval({
      reviewId: review.id,
      expectedVersion: currentBeforeApproval.version,
      actorType: "human_advocate",
      actorUserId: 9060114,
      actorName: "Byron Honea",
      checklistConfirmedCount: 7,
      checklistRequiredCount: 7,
      allowDocumentedLimitations: true,
    });
    expect(approved.approvalStatus).toBe("approved");

    // Final dispatch on Station 09 locks read-only, creates pending Case Compass draft, syncs Meeting Workspace
    const art1 = JSON.parse((await getRreStageArtifact(review.id, 1))!.workingJson);
    const art6 = JSON.parse((await getRreStageArtifact(review.id, 6))!.workingJson);
    const concerns = await listParentConcernsForStudent(STUDENT_A_ID);

    const dispatched = await runStation09DispatchTerminal(
      {
        reviewId: review.id,
        studentContactId: STUDENT_A_ID,
        operatingMode: "guided",
        actorType: "human_advocate",
        actorUserId: 9060114,
        actorName: "Byron Honea",
      },
      {
        intake: art1,
        step2Profile: step2,
        concerns,
        step5Iep: step5,
        step6Alignment: art6,
        step7Findings: step7,
        isFinalRelease: true,
        expectedVersion: approved.version,
        releases: {
          case_records: true,
          parent_portal: true,
          blueprint_call: true,
          follow_up_tasks: true,
          case_compass: true,
        },
      }
    );

    expect(dispatched.review.releaseStatus).toBe("finalized");
    expect(dispatched.review.lockedAt).toBeTruthy();
    expect(dispatched.meetingWorkspaceSynced).toBe(true);
    expect(dispatched.caseCompassDraftId).toBeTruthy();

    const drafts = await getCaseCompassDrafts("CASE-SYN-92001", STUDENT_A_ID);
    expect(drafts.some((d) => d.status === "pending" && d.sourceType === "records_review_engine")).toBe(true);
  });

  it("Scenario 2: Complete Assisted Records Review with Living Parent Concerns deduplication, combine preserving sources & no auto-resolve", async () => {
    const docs = buildSyntheticStudentADocs();
    const review = await createRreReviewCycle({
      studentContactId: STUDENT_A_ID,
      operatingMode: "assisted",
      actorType: "human_advocate",
      actorUserId: 9060114,
      actorName: "Byron Honea",
    });

    // Duplicate reading concerns arriving across Discovery Call & Email
    await prepareSingleStation({
      reviewId: review.id,
      studentContactId: STUDENT_A_ID,
      stageNumber: 3,
      operatingMode: "assisted",
      actorUserId: 9060114,
      actorName: "Byron Honea",
      documentsOverride: docs,
      extraConcernSignals: [
        {
          sourceKind: "discovery_call",
          sourceRefId: "disc-101",
          sourceLabel: "Discovery Call Transcript",
          sourceDate: "2026-10-01T10:00:00.000Z",
          text: "Reading fluency below grade level despite pull-out support",
          priority: "High",
        },
        {
          sourceKind: "email",
          sourceRefId: "email-202",
          sourceLabel: "Email from Parent: Reading Help",
          sourceDate: "2026-11-12T15:00:00.000Z",
          text: "Reading fluency below grade level still not improving in class",
          priority: "High",
        },
      ],
    });

    const concerns = await listParentConcernsForStudent(STUDENT_A_ID);
    const readingConcern = concerns.find((c) => c.category === "reading");
    expect(readingConcern).toBeDefined();
    // Deduplicated while preserving ALL original sources!
    expect(readingConcern!.sources.length).toBeGreaterThanOrEqual(2);

    // Automation MUST NEVER mark a concern resolved merely because it was discussed
    await expect(
      updateParentConcern({
        concernId: readingConcern!.id,
        studentContactId: STUDENT_A_ID,
        actorType: "background_automation",
        patch: { status: "resolved" },
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    // Human advocate manually adds & combines a duplicate concern without losing sources
    const extra = await upsertOrDeduplicateParentConcern({
      studentContactId: STUDENT_A_ID,
      title: "Homework Reading Frustration",
      subtitle: "Takes 2 hours nightly",
      actorType: "human_advocate",
      actorUserId: 9060114,
      source: {
        sourceKind: "advocate_note",
        sourceRefId: "note-999",
        sourceLabel: "Advocate Follow-Up Note",
        sourceDate: "2026-11-20T10:00:00.000Z",
      },
    });
    const merged = await combineParentConcerns({
      studentContactId: STUDENT_A_ID,
      primaryConcernId: readingConcern!.id,
      duplicateConcernIds: [extra.concern.id],
      actorUserId: 9060114,
    });
    expect(merged.sources.some((s) => s.sourceRefId === "note-999")).toBe(true);
  });

  it("Scenario 3: Complete Unattended Automated Records Review produces full Records Review + Blueprint Call package without faking human verification", async () => {
    const docs = buildSyntheticStudentADocs();
    const { review, job } = await enqueueFullRecordsReviewPipeline({
      studentContactId: STUDENT_A_ID,
      operatingMode: "fully_automated",
      triggerSource: "manual",
      actorType: "human_advocate",
      actorUserId: 9060114,
      actorName: "Byron Honea",
      idempotencyKey: "scenario-3-unattended-full",
      documentsOverride: docs,
    });

    const tick = await processRreCloudQueueTick({
      workerId: "unattended-cloud-1",
      maxSteps: 12,
      documentsOverride: docs,
    });
    expect(tick.processedSteps).toBe(9);

    const jobState = await getRreJobWithSteps(job.id);
    expect(jobState?.job.status).toBe("completed");
    expect(jobState?.job.progressPercent).toBe(100);

    // Complete deliverables generated (not abbreviated!)
    const deliverables = await listRreDeliverablesForReview(review.id);
    expect(deliverables.length).toBe(8);
    expect(deliverables.some((d) => d.deliverableKey === "blueprint_call_package")).toBe(true);
    expect(deliverables.every((d) => d.approvalState === "internal_draft")).toBe(true);

    // HARD INVARIANT: Automated run never records human verification or publishes to parents!
    const refreshedReview = (await getRreReviewById(review.id))!;
    expect(refreshedReview.preparationStatus).toBe("prepared");
    expect(refreshedReview.humanVerificationStatus).toBe("unverified");
    expect(refreshedReview.approvalStatus).toBe("unapproved");
    expect(refreshedReview.releaseStatus).toBe("draft_packaged");

    // Meeting Workspace draft populated + advocate notified
    const ws = await getWorkspaceByStudentId(STUDENT_A_ID);
    expect(ws).not.toBeNull();
    expect(ws!.pcsApproved).toBe(false);
    expect(listRecentRreNotifications(STUDENT_A_ID).length).toBeGreaterThanOrEqual(1);
  });

  it("Scenario 4: Browser Closure During Processing — pipeline persists & completes across detached worker ticks", async () => {
    const docs = buildSyntheticStudentADocs();
    const { review, job } = await enqueueFullRecordsReviewPipeline({
      studentContactId: STUDENT_A_ID,
      operatingMode: "fully_automated",
      triggerSource: "manual",
      actorType: "human_advocate",
      actorUserId: 9060114,
      actorName: "Byron Honea",
      idempotencyKey: "scenario-4-browser-closed",
      documentsOverride: docs,
    });

    // Tick 1: first 3 stages execute while browser is open
    await processRreCloudQueueTick({ workerId: "worker-tab-open", maxSteps: 3, documentsOverride: docs });
    const midJob = await getRreJobWithSteps(job.id);
    expect(midJob?.steps.filter((s) => s.status === "completed")).toHaveLength(3);

    // Advocate closes browser -> detached background cron ticks complete remaining 6 stages
    await processRreCloudQueueTick({ workerId: "worker-bg-cron-1", maxSteps: 3, documentsOverride: docs });
    await processRreCloudQueueTick({ workerId: "worker-bg-cron-2", maxSteps: 6, documentsOverride: docs });

    const finalJob = await getRreJobWithSteps(job.id);
    expect(finalJob?.job.status).toBe("completed");

    // Advocate returns in a fresh browser session -> UI session & all 9 artifacts are durably persisted
    const session = await getOrCreateRecordsReviewSession({ studentContactId: STUDENT_A_ID });
    const stepData = JSON.parse(session.stepDataJson || "{}");
    expect(stepData.step_2_profile).toBeDefined();
    expect(stepData.step_5_iep_analysis).toBeDefined();
    expect(stepData.step_7_findings).toBeDefined();
    expect(stepData.step_9_finalize).toBeDefined();
    expect(await getRreStageArtifact(review.id, 9)).not.toBeNull();
  });

  it("Scenario 5: Interrupted Processing & Stale-Lease Recovery", async () => {
    const docs = buildSyntheticStudentADocs();
    const { job } = await enqueueFullRecordsReviewPipeline({
      studentContactId: STUDENT_A_ID,
      operatingMode: "fully_automated",
      triggerSource: "manual",
      actorType: "background_automation",
      actorName: "Auto",
      idempotencyKey: "scenario-5-crash-recovery",
      documentsOverride: docs,
    });

    const t0 = Date.parse("2026-12-08T18:00:00.000Z");
    const claimedByCrashedWorker = await claimNextRreJobStep({
      workerId: "worker-crashed",
      executionTarget: "cloud",
      leaseTtlSec: 60,
      nowMs: t0,
    });
    expect(claimedByCrashedWorker?.stepKey).toBe("station_01_records_intake");

    // Worker crashes without completing -> 65 seconds later recovery worker reclaims step & finishes entire pipeline
    const recoveredTick = await processRreCloudQueueTick({
      workerId: "worker-recovery",
      maxSteps: 12,
      nowMs: t0 + 65_000,
      documentsOverride: docs,
    });
    expect(recoveredTick.processedSteps).toBe(9);

    // Late zombie completion from crashed worker rejected with CONFLICT
    await expect(
      completeRreJobStep({
        stepId: claimedByCrashedWorker!.id,
        workerId: "worker-crashed",
        leaseToken: claimedByCrashedWorker!.leaseToken!,
        resultPayload: { zombie: true },
      })
    ).rejects.toMatchObject({ code: "CONFLICT" });

    const finalJob = await getRreJobWithSteps(job.id);
    expect(finalJob?.job.status).toBe("completed");
  });

  it("Scenario 6: Missing or Unreadable Documents produce explicit exceptions & zero fabricated findings", async () => {
    const brokenDocs: RreNormalizedSourceDoc[] = [
      {
        fileId: 8099,
        studentContactId: STUDENT_A_ID,
        fileName: "Corrupted_Scan_Eval.pdf",
        fileKey: "client-files/92001_corrupted.pdf",
        recordGroup: "school_evaluation",
        documentType: "Evaluation",
        category: "Evaluation",
        documentDate: "2026-09-01",
        uploadedAt: "2026-09-02T00:00:00.000Z",
        isCurrentPlan: false,
        status: "unavailable",
        pageCount: 5,
        readablePageCount: 0,
        unreadablePageCount: 5,
        ocrRecoveredPageCount: 0,
        pages: [],
        fullText: "",
        warningMessage: "Scanned PDF binary unreadable / zero extractable text",
      },
    ];

    const { review, job } = await enqueueFullRecordsReviewPipeline({
      studentContactId: STUDENT_A_ID,
      operatingMode: "fully_automated",
      triggerSource: "manual",
      actorType: "background_automation",
      actorName: "Auto",
      idempotencyKey: "scenario-6-missing-unreadable",
      documentsOverride: brokenDocs,
    });

    await processRreCloudQueueTick({
      workerId: "missing-docs-worker",
      maxSteps: 12,
      documentsOverride: brokenDocs,
    });

    const exceptions = await listRreQaExceptions(review.id);
    expect(exceptions.some((e) => e.exceptionCode === "EX-MISSING-CURRENT-IEP")).toBe(true);
    expect(exceptions.some((e) => e.exceptionCode === "EX-UNREADABLE-DOC-8099")).toBe(true);

    // Job finishes with explicit exceptions rather than false clean completion
    const jobState = await getRreJobWithSteps(job.id);
    expect(jobState?.job.status).toBe("completed_with_exceptions");

    // Station 05 did NOT fabricate IEP goals
    const art5 = JSON.parse((await getRreStageArtifact(review.id, 5))!.workingJson);
    expect(art5.goals).toHaveLength(0);
    expect(art5.sections[0].whatIepSays).toContain("Current IEP document is missing");
  });

  it("Scenario 7: Newly Uploaded Records detected & surfaced on Station 08", async () => {
    const initialDocs = buildSyntheticStudentADocs({ includeNewEval: false });
    const updatedDocs = buildSyntheticStudentADocs({ includeNewEval: true });

    const review = await createRreReviewCycle({
      studentContactId: STUDENT_A_ID,
      operatingMode: "assisted",
      actorType: "human_advocate",
      actorUserId: 9060114,
      actorName: "Byron Honea",
    });

    const initialIntake = await prepareSingleStation({
      reviewId: review.id,
      studentContactId: STUDENT_A_ID,
      stageNumber: 1,
      operatingMode: "assisted",
      actorUserId: 9060114,
      actorName: "Byron Honea",
      documentsOverride: initialDocs,
    });
    const priorIds = initialDocs.map((d) => d.fileId);

    // New OT Evaluation uploaded mid-review -> re-run intake & QA with priorFileIds
    const refreshedIntake = await prepareSingleStation({
      reviewId: review.id,
      studentContactId: STUDENT_A_ID,
      stageNumber: 1,
      operatingMode: "assisted",
      actorUserId: 9060114,
      actorName: "Byron Honea",
      documentsOverride: updatedDocs,
      priorFileIds: priorIds,
    });
    expect((refreshedIntake.artifact as any).newDocumentsDetected).toHaveLength(1);
    expect((refreshedIntake.artifact as any).newDocumentsDetected[0].fileName).toBe(
      "Private_OT_Sensory_Evaluation_Dec_2026.pdf"
    );
    expect((refreshedIntake.artifact as any).sourceSnapshotHash).not.toBe(
      (initialIntake.artifact as any).sourceSnapshotHash
    );

    const qa = await prepareSingleStation({
      reviewId: review.id,
      studentContactId: STUDENT_A_ID,
      stageNumber: 8,
      operatingMode: "assisted",
      actorUserId: 9060114,
      actorName: "Byron Honea",
      documentsOverride: updatedDocs,
    });
    expect((qa.artifact as any).newRecordsResolution).toBe("pending");
    const ex = await listRreQaExceptions(review.id);
    expect(ex.some((e) => e.ruleKey === "new_records_received")).toBe(true);
  });

  it("Scenario 8: Historical Review Preservation & Supplemental Review Cycle", async () => {
    const docs = buildSyntheticStudentADocs();
    const c1 = await createRreReviewCycle({
      studentContactId: STUDENT_A_ID,
      operatingMode: "guided",
      actorType: "human_advocate",
      actorUserId: 9060114,
      actorName: "Byron Honea",
    });
    const c1Approved = await recordHumanReviewApproval({
      reviewId: c1.id,
      expectedVersion: c1.version,
      actorType: "human_advocate",
      actorUserId: 9060114,
      actorName: "Byron Honea",
      checklistConfirmedCount: 7,
      checklistRequiredCount: 7,
    });
    await runStation09DispatchTerminal(
      {
        reviewId: c1.id,
        studentContactId: STUDENT_A_ID,
        operatingMode: "guided",
        actorType: "human_advocate",
        actorUserId: 9060114,
        actorName: "Byron Honea",
      },
      {
        intake: (await prepareSingleStation({
          reviewId: c1.id,
          studentContactId: STUDENT_A_ID,
          stageNumber: 1,
          operatingMode: "guided",
          actorUserId: 9060114,
          actorName: "Byron Honea",
          documentsOverride: docs,
        })).artifact as any,
        step2Profile: {},
        concerns: [],
        step5Iep: { currentIepDate: "2026-10-30", goals: [] },
        step6Alignment: { needs: [] },
        step7Findings: { findings: [] },
        isFinalRelease: true,
        expectedVersion: c1Approved.version,
      }
    );

    // Cycle 1 is now permanently locked read-only
    const c1Locked = (await getRreReviewById(c1.id))!;
    expect(c1Locked.lockedAt).toBeTruthy();
    await expect(
      updateRreReviewWithOptimisticLock({
        reviewId: c1.id,
        expectedVersion: c1Locked.version,
        actorType: "human_advocate",
        actorUserId: 9060114,
        actorName: "Byron Honea",
        patch: { handoffNotes: "attempt edit" },
      })
    ).rejects.toMatchObject({ code: "CONFLICT" });

    // Start Supplemental Cycle 2 preserving parentReviewId provenance
    const c2 = await createRreReviewCycle({
      studentContactId: STUDENT_A_ID,
      parentReviewId: c1.id,
      operatingMode: "assisted",
      actorType: "human_advocate",
      actorUserId: 9060114,
      actorName: "Byron Honea",
    });
    expect(c2.cycleNumber).toBe(2);
    expect(c2.reviewKind).toBe("supplemental");
    expect(c2.parentReviewId).toBe(c1.id);

    const history = await listReviewCyclesForStudent(STUDENT_A_ID);
    expect(history).toHaveLength(2);
    expect(history[1].lockedAt).toBeTruthy();
  });

  it("Scenario 9: Blueprint Call Automatic Preparation Safety Net initiates full preliminary package ahead of scheduled call", async () => {
    const docs = buildSyntheticStudentADocs();
    const nowMs = Date.parse("2026-12-08T15:00:00.000Z");
    const docsMap = new Map<number, RreNormalizedSourceDoc[]>([[STUDENT_A_ID, docs]]);

    const scan1 = await runBlueprintCallSafetyNetScan({
      nowMs,
      upcomingAppointmentsOverride: [
        {
          id: 7701,
          title: "Blueprint Call — Liam Synthetic",
          contactId: STUDENT_A_ID,
          studentContactId: STUDENT_A_ID,
          startTime: "2026-12-09T18:00:00.000Z", // 27h away (inside 72h lead window)
          status: "scheduled",
        },
      ],
      documentsByStudentOverride: docsMap,
      executeCloudStepsImmediately: true,
    });

    expect(scan1.scannedAppointments).toBe(1);
    expect(scan1.triggeredCount).toBe(1);
    const reviewId = scan1.triggered[0].reviewId;
    const deliverables = await listRreDeliverablesForReview(reviewId);
    expect(deliverables.some((d) => d.deliverableKey === "blueprint_call_package")).toBe(true);

    // Running safety net again skips because adequate Blueprint package is already prepared
    const scan2 = await runBlueprintCallSafetyNetScan({
      nowMs: nowMs + 60_000,
      upcomingAppointmentsOverride: [
        {
          id: 7701,
          title: "Blueprint Call — Liam Synthetic",
          contactId: STUDENT_A_ID,
          studentContactId: STUDENT_A_ID,
          startTime: "2026-12-09T18:00:00.000Z",
          status: "scheduled",
        },
      ],
      documentsByStudentOverride: docsMap,
      executeCloudStepsImmediately: true,
    });
    expect(scan2.triggeredCount).toBe(0);
    expect(scan2.skippedAlreadyPreparedCount).toBe(1);
  });

  it("Scenario 10: Local AI Processing via Authenticated Outbound Pull-Worker with ZERO external cloud AI calls", async () => {
    const cfRunSpy = vi.fn();
    (globalThis as any).__CF_ENV_AI__ = { run: cfRunSpy };
    await updateRreAiPolicyConfig({ aiRoutingMode: "local_only_ai" });

    const docs = buildSyntheticStudentADocs();
    const { job } = await enqueueFullRecordsReviewPipeline({
      studentContactId: STUDENT_A_ID,
      operatingMode: "fully_automated",
      triggerSource: "manual",
      actorType: "background_automation",
      actorName: "Local Pipeline Test",
      idempotencyKey: "scenario-10-local-worker-e2e",
      enableAiSynthesis: true,
      documentsOverride: docs,
    });

    const localLlmSpy = vi.fn().mockResolvedValue({
      rawText: JSON.stringify({
        primaryEligibility: "Specific Learning Disability",
        strengths: "Oral reasoning",
        needs: "Reading fluency & writing",
        keyWeaknesses: ["Missing writing goal"],
      }),
      provider: "local_ollama",
      model: "llama3.1:8b",
      promptTokens: 200,
      completionTokens: 60,
    });

    // Interleave deterministic cloud CRM steps (intake/qa/dispatch_draft) and outbound local AI pull-worker polls
    for (let round = 0; round < 10; round++) {
      await processRreCloudQueueTick({
        workerId: "hosted-crm-step-runner",
        maxSteps: 3,
        documentsOverride: docs,
        enableAiSynthesis: true,
      });
      await runLocalPullWorkerPollOnce({
        crmBaseUrl: "https://crm.waypoint.test",
        workerToken: process.env.RRE_LOCAL_WORKER_TOKEN!,
        workerId: "advocate-mac-studio-local",
        fetchFn: (input, init) => handleRreWorkerRequest(new Request(input, init)),
        localWorkerExecutor: localLlmSpy,
        documentsOverride: docs,
      });
    }

    const finalJob = await getRreJobWithSteps(job.id);
    expect(finalJob?.job.status).toBe("completed");
    expect(localLlmSpy).toHaveBeenCalled();
    // STRICT INVARIANT: ZERO Cloudflare Workers AI calls occurred!
    expect(cfRunSpy).not.toHaveBeenCalled();
  });

  it("Scenario 11: Local-Only Provider Failure Without Cloud Fallback preserves prior progress & emits explicit worker_unavailable exception", async () => {
    const cfRunSpy = vi.fn();
    (globalThis as any).__CF_ENV_AI__ = { run: cfRunSpy };
    await updateRreAiPolicyConfig({
      aiRoutingMode: "local_only_ai",
      localWorkerUnavailableTimeoutSec: 60,
    });

    const docs = buildSyntheticStudentADocs();
    const { review, job } = await enqueueFullRecordsReviewPipeline({
      studentContactId: STUDENT_A_ID,
      operatingMode: "fully_automated",
      triggerSource: "manual",
      actorType: "background_automation",
      actorName: "Local Failure Test",
      idempotencyKey: "scenario-11-local-fail-closed",
      documentsOverride: docs,
    });

    // Step 0 (deterministic CRM intake) completes; Step 1 (extract) waits for local_worker (cloud NEVER steals it!)
    await processRreCloudQueueTick({
      workerId: "hosted-crm-runner",
      maxSteps: 5,
      documentsOverride: docs,
    });
    const midJob = await getRreJobWithSteps(job.id);
    expect(midJob?.steps[0].status).toBe("completed"); // Prior progress preserved!
    expect(midJob?.steps[1].status).toBe("queued"); // Waiting strictly on local_worker

    // Advance clock past localWorkerUnavailableTimeoutSec with NO local worker online
    const timedOutTick = await processRreCloudQueueTick({
      workerId: "hosted-crm-runner",
      maxSteps: 5,
      nowMs: Date.now() + 90_000,
      documentsOverride: docs,
    });
    expect(timedOutTick.timedOutLocalSteps).toBe(1);

    const exceptions = await listRreQaExceptions(review.id);
    expect(exceptions.some((e) => e.ruleKey === "worker_unavailable")).toBe(true);
    expect(cfRunSpy).not.toHaveBeenCalled();
  });

  it("Scenario 12: Parent and Advocate Information Isolation (neutral parent language, zero internal metadata, server RBAC enforced)", async () => {
    const docs = buildSyntheticStudentADocs();
    const { review } = await enqueueFullRecordsReviewPipeline({
      studentContactId: STUDENT_A_ID,
      operatingMode: "fully_automated",
      triggerSource: "manual",
      actorType: "background_automation",
      actorName: "Auto",
      idempotencyKey: "scenario-12-isolation",
      documentsOverride: docs,
    });
    await processRreCloudQueueTick({ workerId: "w-iso", maxSteps: 12, documentsOverride: docs });

    const parentCaller = appRouter.createCaller(createParentCtx());

    // Parent cannot access ANY internal RRE advocate endpoint
    await expect(
      parentCaller.recordsReviewEngine.getWorkspaceState({ studentContactId: STUDENT_A_ID })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      parentCaller.recordsReviewEngine.getAuditLog({ reviewId: review.id })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    // Before human approval & parent_portal release, parent receives null (unapproved draft stays hidden!)
    const prePublish = await parentCaller.recordsReviewEngine.getParentSafeBlueprintSummary({
      studentContactId: STUDENT_A_ID,
    });
    expect(prePublish).toBeNull();

    // Human advocate approves & publishes clean parent-safe summary
    const rev = (await getRreReviewById(review.id))!;
    const approved = await recordHumanReviewApproval({
      reviewId: review.id,
      expectedVersion: rev.version,
      actorType: "human_advocate",
      actorUserId: 9060114,
      actorName: "Byron Honea",
      checklistConfirmedCount: 7,
      checklistRequiredCount: 7,
      allowDocumentedLimitations: true,
    });
    const art1 = JSON.parse((await getRreStageArtifact(review.id, 1))!.workingJson);
    const art2 = JSON.parse((await getRreStageArtifact(review.id, 2))!.workingJson);
    const art5 = JSON.parse((await getRreStageArtifact(review.id, 5))!.workingJson);
    const art6 = JSON.parse((await getRreStageArtifact(review.id, 6))!.workingJson);
    const art7 = JSON.parse((await getRreStageArtifact(review.id, 7))!.workingJson);

    await runStation09DispatchTerminal(
      {
        reviewId: review.id,
        studentContactId: STUDENT_A_ID,
        operatingMode: "fully_automated",
        actorType: "human_advocate",
        actorUserId: 9060114,
        actorName: "Byron Honea",
      },
      {
        intake: art1,
        step2Profile: art2,
        concerns: await listParentConcernsForStudent(STUDENT_A_ID),
        step5Iep: art5,
        step6Alignment: art6,
        step7Findings: art7,
        isFinalRelease: true,
        expectedVersion: approved.version,
        releases: {
          case_records: true,
          parent_portal: true,
          blueprint_call: true,
          follow_up_tasks: true,
          case_compass: true,
        },
      }
    );

    const published = await parentCaller.recordsReviewEngine.getParentSafeBlueprintSummary({
      studentContactId: STUDENT_A_ID,
    });
    expect(published?.available).toBe(true);
    expect(published!.discussionTopics.length).toBeGreaterThan(0);
    // Strict zero leakage of internal AI/QA/automation labels
    const serialized = JSON.stringify(published);
    expect(serialized).not.toMatch(/AI-generated|human-verified|local_worker|QA exception|aiRoutingMode/i);
  });

  it("Scenario 13: Multiple Students Within One Family remain strictly isolated across vaults, concerns, reviews & Blueprint packages", async () => {
    const docsA = buildSyntheticStudentADocs();
    const docsB = buildSyntheticStudentBDocs();

    const enqA = await enqueueFullRecordsReviewPipeline({
      studentContactId: STUDENT_A_ID,
      operatingMode: "fully_automated",
      triggerSource: "manual",
      actorType: "background_automation",
      actorName: "Auto",
      idempotencyKey: "scenario-13-sib-a",
      documentsOverride: [...docsA, ...docsB], // Deliberately pass both siblings' docs to prove strict filtering!
    });
    const enqB = await enqueueFullRecordsReviewPipeline({
      studentContactId: STUDENT_B_ID,
      operatingMode: "fully_automated",
      triggerSource: "manual",
      actorType: "background_automation",
      actorName: "Auto",
      idempotencyKey: "scenario-13-sib-b",
      documentsOverride: [...docsA, ...docsB],
    });

    await processRreCloudQueueTick({
      workerId: "sib-worker",
      maxSteps: 20,
      documentsOverride: [...docsA, ...docsB],
    });

    const art1A = JSON.parse((await getRreStageArtifact(enqA.review.id, 1))!.workingJson);
    const art1B = JSON.parse((await getRreStageArtifact(enqB.review.id, 1))!.workingJson);

    expect(art1A.studentFullName).toBe("Liam Synthetic");
    expect(art1A.documents.every((d: any) => !d.fileName.includes("Maya"))).toBe(true);
    expect(art1A.siblingStudentIds).toContain(STUDENT_B_ID);

    expect(art1B.studentFullName).toBe("Maya Synthetic");
    expect(art1B.documents.every((d: any) => d.fileName.includes("Maya"))).toBe(true);
    expect(art1B.siblingStudentIds).toContain(STUDENT_A_ID);

    const concernsA = await listParentConcernsForStudent(STUDENT_A_ID);
    const concernsB = await listParentConcernsForStudent(STUDENT_B_ID);
    expect(concernsA.every((c) => c.studentContactId === STUDENT_A_ID)).toBe(true);
    expect(concernsB.every((c) => c.studentContactId === STUDENT_B_ID)).toBe(true);
  });

  it("Scenario 14: Advocate Handoff and Workflow Resumption preserves multi-advocate audit lineage & optimistic concurrency", async () => {
    await upsertStaffAccessProfile({
      userId: 9060888,
      openId: "synthetic-advocate-2",
      employeeId: "emp-advocate-2",
      name: "Jordan Advocate",
      email: "jordan.advocate@waypointadvocates.com",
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

    const docs = buildSyntheticStudentADocs();
    const review = await createRreReviewCycle({
      studentContactId: STUDENT_A_ID,
      operatingMode: "guided",
      actorType: "human_advocate",
      actorUserId: 9060888,
      actorName: "Jordan Advocate",
    });

    // Advocate 1 prepares Stages 01–04 and leaves handoff notes
    for (let s = 1; s <= 4; s++) {
      await prepareSingleStation({
        reviewId: review.id,
        studentContactId: STUDENT_A_ID,
        stageNumber: s,
        operatingMode: "guided",
        actorUserId: 9060888,
        actorName: "Jordan Advocate",
        documentsOverride: docs,
      });
    }
    const handedOff = await updateRreReviewWithOptimisticLock({
      reviewId: review.id,
      expectedVersion: review.version,
      actorType: "human_advocate",
      actorUserId: 9060888,
      actorName: "Jordan Advocate",
      patch: { currentStep: 5, handoffNotes: "Stages 1-4 reviewed; please complete IEP & QA." },
    });

    // Advocate 2 (Byron) resumes from Stage 05 -> 08 and approves
    for (let s = 5; s <= 8; s++) {
      await prepareSingleStation({
        reviewId: review.id,
        studentContactId: STUDENT_A_ID,
        stageNumber: s,
        operatingMode: "guided",
        actorUserId: 9060114,
        actorName: "Byron Honea",
        documentsOverride: docs,
      });
    }
    await recordHumanReviewApproval({
      reviewId: review.id,
      expectedVersion: handedOff.version,
      actorType: "human_advocate",
      actorUserId: 9060114,
      actorName: "Byron Honea",
      checklistConfirmedCount: 7,
      checklistRequiredCount: 7,
      allowDocumentedLimitations: true,
    });

    const audit = await listRreAuditLog(review.id);
    const actors = new Set(audit.map((a) => a.actorName));
    expect(actors.has("Jordan Advocate")).toBe(true);
    expect(actors.has("Byron Honea")).toBe(true);
    expect((await getRreReviewById(review.id))?.handoffNotes).toContain("Stages 1-4 reviewed");
  });

  it("Scenario 15: Duplicate Job Prevention guarantees idempotency on repeated Run Full Review or Safety Net triggers", async () => {
    const docs = buildSyntheticStudentADocs();
    const first = await enqueueFullRecordsReviewPipeline({
      studentContactId: STUDENT_A_ID,
      operatingMode: "fully_automated",
      triggerSource: "manual",
      actorType: "human_advocate",
      actorUserId: 9060114,
      actorName: "Byron Honea",
      idempotencyKey: "scenario-15-dedup-key",
      documentsOverride: docs,
    });
    const second = await enqueueFullRecordsReviewPipeline({
      studentContactId: STUDENT_A_ID,
      operatingMode: "fully_automated",
      triggerSource: "manual",
      actorType: "human_advocate",
      actorUserId: 9060114,
      actorName: "Byron Honea",
      idempotencyKey: "scenario-15-dedup-key",
      documentsOverride: docs,
    });

    expect(first.deduplicated).toBe(false);
    expect(second.deduplicated).toBe(true);
    expect(second.job.id).toBe(first.job.id);

    const jobs = await listRreJobsForReview(first.review.id);
    expect(jobs).toHaveLength(1);
    expect(jobs[0].steps).toHaveLength(9);
  });

  it("Admin tRPC end-to-end smoke check: getWorkspaceState & setOperatingMode work cleanly", async () => {
    const adminCaller = appRouter.createCaller(createAdminCtx());
    const state = await adminCaller.recordsReviewEngine.getWorkspaceState({
      studentContactId: STUDENT_A_ID,
    });
    expect(state.review?.studentContactId).toBe(STUDENT_A_ID);
    expect(state.aiPolicy.scopeBoundaries.scopeB.localAiImpliesOfflineStorage).toBe(false);

    const updated = await adminCaller.recordsReviewEngine.setOperatingMode({
      reviewId: state.review!.id,
      expectedVersion: state.review!.version,
      operatingMode: "fully_automated",
    });
    expect(updated.operatingMode).toBe("fully_automated");
  });
});
