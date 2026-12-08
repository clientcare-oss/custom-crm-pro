/**
 * Crofty the Compass — Records Review Engine (PG-056) 9-Station Guidance Directives
 *
 * Pure, deterministic directive builder mapping live backend & persisted session state
 * across Stations 01–09 into Crofty's CRM-wide Guidance Engine contract.
 *
 * Operating mode behavior:
 * - GUIDED: Proactive step-by-step direction with highlighted controls & automatic progression.
 * - ASSISTED: Surfaces human judgment points, missing records, and verification exceptions.
 * - FULLY AUTOMATED: Unobtrusive while background pipeline runs; notifies on genuine
 *   exceptions or completed preparation ready for advocate review on Station 08 / Blueprint.
 */

import type {
  CroftyBackgroundProcess,
  CroftyExceptionItem,
  CroftyOperatingMode,
  CroftyPageDirective,
  CroftyStepDirective,
} from "@/components/crofty/croftyTypes";
import type { Step2ProfileState } from "./studentProfileSections";
import type { Step3ConcernsState } from "./parentConcernsData";
import type { Step4EvaluationsState } from "./evaluationsData";
import type { Step5IepAnalysisState } from "./iepAnalysisData";
import type { Step6AlignmentState } from "./alignmentData";
import type { Step7FindingsState } from "./findingsData";
import type { Step8VerifyState } from "./advocateVerifyData";
import type { Step9FinalizeState } from "./finalizeData";

export interface RreCroftyBundleSummary {
  documents: Array<{
    fileId: number;
    fileName: string;
    documentType: string;
    recordGroup: string;
  }>;
  indexedDocuments?: Array<{
    fileId: number;
    status?: string | null;
    overallStatus?: string | null;
    unreadablePageCount?: number | null;
  }>;
}

export interface RreCroftyServerException {
  id: number;
  stageNumber?: number | null;
  severity?: string | null;
  exceptionCode?: string | null;
  title?: string | null;
  message?: string | null;
  description?: string | null;
  status: string;
}

export interface RreCroftyJobSummary {
  id: number;
  status: string;
  progressPercent?: number | null;
  progressLabel?: string | null;
}

export interface RreCroftyDirectiveInput {
  activeStep: number;
  pageId: string;
  pageName: string;
  studentContactId: number;
  studentDisplayName: string;
  caseId?: string | null;
  operatingMode: CroftyOperatingMode;
  aiPolicyMode?: string | null;
  isLockedReadOnly?: boolean;
  reviewApprovalStatus?: string | null;
  reviewReleaseStatus?: string | null;
  sessionStatus?: string | null;
  livingConcernsCount?: number;
  bundle?: RreCroftyBundleSummary | null;
  stepData?: Record<string, unknown> | null;
  openExceptions?: RreCroftyServerException[];
  latestJob?: RreCroftyJobSummary | null;
  onOpenDocumentsTab?: () => void;
  onRunFullReview?: () => void;
  onSelectStep?: (step: number) => void;
  onOpenBlueprintCall?: () => void;
}

function mapJobStatus(
  raw: string | undefined
): CroftyBackgroundProcess["status"] {
  if (raw === "running") return "running";
  if (raw === "completed") return "completed";
  if (raw === "completed_with_exceptions") return "completed_with_exceptions";
  if (raw === "failed") return "failed";
  return "queued";
}

function buildStep1Intake(input: RreCroftyDirectiveInput, missingInfo: string[]): {
  purpose: string;
  steps: CroftyStepDirective[];
  suggestedQuestions: string[];
} {
  const docs = input.bundle?.documents ?? [];
  const indexed = input.bundle?.indexedDocuments ?? [];
  const hasCurrentIep = docs.some((d) => d.recordGroup === "current_iep");
  const hasEval = docs.some(
    (d) =>
      (d.recordGroup === "school_evaluation" ||
        d.recordGroup === "outside_evaluation") &&
      !/progress/i.test(d.fileName) &&
      !/progress/i.test(d.documentType)
  );
  const unreadableCount = indexed.filter(
    (idx) =>
      idx.status === "unavailable" ||
      idx.overallStatus === "failed" ||
      (idx.unreadablePageCount ?? 0) > 0
  ).length;
  const hasRunOrAdvanced =
    input.latestJob?.status === "running" ||
    input.latestJob?.status === "completed" ||
    input.latestJob?.status === "completed_with_exceptions" ||
    Boolean(input.stepData?.step_2_profile);

  if (!hasCurrentIep) {
    missingInfo.push("Current IEP (Latest) is missing from the Document Vault");
  }
  if (!hasEval) {
    missingInfo.push("No evaluation reports uploaded yet (optional if unavailable)");
  }
  if (unreadableCount > 0) {
    missingInfo.push(
      `${unreadableCount} indexed record(s) have unreadable/OCR pages needing verification`
    );
  }

  const steps: CroftyStepDirective[] = [
    {
      id: "rre-s01-current-iep",
      title: "Upload Current IEP",
      instruction:
        "The current IEP is missing. Click Upload Records to get started.",
      stuckReason:
        "Station 01 scanned this student's Document Vault and did not find a file classified as the Current IEP. Upload the latest IEP PDF under Manage Documents, then return here.",
      targetControlId: "rre-upload-records",
      completed: hasCurrentIep,
      severity: hasCurrentIep ? "normal" : "blocker",
      actionLabel: "Upload Records",
      onAction: input.onOpenDocumentsTab,
      nextDestination: {
        label: "Student Documents",
        path: `/students/${input.studentContactId}?tab=documents`,
      },
    },
    {
      id: "rre-s01-master-key",
      title: "Confirm Automation Mode",
      instruction:
        input.operatingMode === "fully_automated"
          ? "Master Automation Key is set to Fully Automated. Click Run Full Review to prepare all 9 stations and the Blueprint Call draft."
          : "Verify your Master Automation Key position (Guided, Assisted, or Fully Automated), then click Run Full Review or Begin Records Review.",
      stuckReason:
        "Guided walks you step by step, Assisted highlights exceptions for judgment, and Fully Automated prepares all stations in the background while keeping human approval required on Station 08.",
      targetControlId:
        input.operatingMode === "fully_automated"
          ? "rre-run-full-review"
          : "rre-master-key",
      completed: hasRunOrAdvanced,
      actionLabel:
        input.operatingMode === "fully_automated"
          ? "Run Full Review"
          : "Begin Records Review",
      onAction:
        input.operatingMode === "fully_automated"
          ? input.onRunFullReview
          : () => input.onSelectStep?.(2),
    },
    {
      id: "rre-s01-advance",
      title: "Proceed to Station 02: Student Intelligence",
      instruction:
        "Records are indexed. Click Begin Records Review to verify the Student Profile on Station 02.",
      targetControlId: "rre-begin-review",
      completed: Boolean(input.stepData?.step_2_profile),
      actionLabel: "Open Station 02",
      onAction: () => input.onSelectStep?.(2),
    },
  ];

  return {
    purpose:
      "Gather, verify, and index the student's IEP, evaluations, progress reports, and living parent concerns before analysis.",
    steps,
    suggestedQuestions: [
      "What records are missing before I run this review?",
      "Which Master Automation Key mode should I pick?",
      "Can I leave the page while Run Full Review executes?",
    ],
  };
}

function buildStep2Profile(input: RreCroftyDirectiveInput): {
  purpose: string;
  steps: CroftyStepDirective[];
  suggestedQuestions: string[];
} {
  const s2 = input.stepData?.step_2_profile as Step2ProfileState | undefined;
  const statuses = s2?.statuses ? Object.values(s2.statuses) : [];
  const totalSections = statuses.length || 8;
  const verifiedCount = statuses.filter((st) => st === "verified").length;
  const needsAttention = statuses.filter(
    (st) => st === "needs_correction" || st === "insufficient"
  ).length;
  const confirmed = Boolean(s2 && verifiedCount >= Math.min(totalSections, 6));

  return {
    purpose:
      "Verify the student's identity, IDEA eligibility category, diagnoses, school history, and core learning profile against source records.",
    steps: [
      {
        id: "rre-s02-confirm-profile",
        title: "Verify & Confirm Student Profile",
        instruction:
          needsAttention > 0
            ? `${needsAttention} profile section(s) need correction or more evidence. Review them, then click Confirm Student Profile.`
            : `${verifiedCount} of ${totalSections} profile sections verified. Review the dossier and click Confirm Student Profile to advance to Parent Concerns.`,
        stuckReason:
          "Compare each left-hand section against the source document preview on the right. Any confirmed corrections save directly back to the student's CRM record.",
        targetControlId: "rre-s02-confirm",
        completed: confirmed,
        severity: needsAttention > 0 ? "attention" : "normal",
        actionLabel: "Next: Parent Concerns",
        onAction: () => input.onSelectStep?.(3),
      },
    ],
    suggestedQuestions: [
      "Which Student Profile fields still need verification?",
      "How do profile corrections sync to the CRM record?",
    ],
  };
}

function buildStep3Concerns(input: RreCroftyDirectiveInput): {
  purpose: string;
  steps: CroftyStepDirective[];
  suggestedQuestions: string[];
} {
  const s3 = input.stepData?.step_3_concerns as Step3ConcernsState | undefined;
  const concerns = s3?.concerns ?? [];
  const unaddressedCount = concerns.filter((c) => c.status === "unaddressed").length;
  const hasConfirmed = Boolean(s3?.updatedAt) && concerns.length > 0;

  return {
    purpose:
      "Review, prioritize, and confirm the family's living parent concerns from discovery notes, emails, and records.",
    steps: [
      {
        id: "rre-s03-confirm-concerns",
        title: "Confirm Parent Concerns",
        instruction:
          concerns.length === 0
            ? "No parent concerns are captured yet. Add the family's primary concerns or run preparation, then click Confirm Parent Concerns."
            : unaddressedCount > 0
            ? `${unaddressedCount} parent concern(s) are marked Unaddressed. Verify priorities and click Confirm Parent Concerns.`
            : `${concerns.length} parent concern(s) are organized. Click Confirm Parent Concerns to move to Station 04: Evaluations.`,
        stuckReason:
          "Each concern carries over into IEP alignment and the Blueprint Call discussion so no parent priority is overlooked.",
        targetControlId: "rre-s03-confirm",
        completed: hasConfirmed,
        severity: concerns.length === 0 ? "attention" : "normal",
        actionLabel: "Next: Evaluations",
        onAction: () => input.onSelectStep?.(4),
      },
    ],
    suggestedQuestions: [
      "Which parent concerns have the highest priority?",
      "How do parent concerns connect to IEP alignment?",
    ],
  };
}

function buildStep4Evaluations(input: RreCroftyDirectiveInput, missingInfo: string[]): {
  purpose: string;
  steps: CroftyStepDirective[];
  suggestedQuestions: string[];
} {
  const s4 = input.stepData?.step_4_evaluations as Step4EvaluationsState | undefined;
  const evals = s4?.evaluations ?? [];
  const gapCount = evals.filter((e) => e.status === "gap").length;
  const verifiedCount = evals.filter((e) => e.status === "verified").length;
  if (gapCount > 0) {
    missingInfo.push(`${gapCount} evaluation domain(s) marked as Evaluation Gap`);
  }

  return {
    purpose:
      "Inspect psychoeducational, speech, OT, and behavioral evaluation scores, strengths, needs, and missing evaluation domains.",
    steps: [
      {
        id: "rre-s04-confirm-evals",
        title: "Confirm Evaluation Findings",
        instruction:
          gapCount > 0
            ? `${gapCount} evaluation domain(s) show a testing gap. Review the recommendations and click Confirm Evaluation Findings.`
            : `${verifiedCount} evaluation domain(s) verified. Click Confirm Evaluation Findings to inspect the IEP on Station 05.`,
        stuckReason:
          "Use the evaluation tabs to compare standard scores against prior testing and flag missing domains that warrant an IEE or reevaluation request.",
        targetControlId: "rre-s04-confirm",
        completed: Boolean(s4?.updatedAt),
        severity: gapCount > 0 ? "attention" : "normal",
        actionLabel: "Next: IEP Analysis",
        onAction: () => input.onSelectStep?.(5),
      },
    ],
    suggestedQuestions: [
      "Which evaluation domains show gaps or missing assessments?",
      "What should I double-check before confirming evaluations?",
    ],
  };
}

function buildStep5IepAnalysis(input: RreCroftyDirectiveInput): {
  purpose: string;
  steps: CroftyStepDirective[];
  suggestedQuestions: string[];
} {
  const s5 = input.stepData?.step_5_iep_analysis as Step5IepAnalysisState | undefined;
  const sections = s5?.sections ?? [];
  const concernCount = sections.filter((s) => s.status === "concern").length;
  const reviewCount = sections.filter((s) => s.status === "review").length;
  const goals = s5?.goals ?? [];
  const nonSmartCount = goals.filter(
    (g) => g.S === "missing" || g.M === "missing" || g.A === "missing" || g.R === "missing" || g.T === "missing"
  ).length;

  return {
    purpose:
      "Inspect every section of the current IEP, evaluate SMART goal measurability, and compare changes against prior IEPs.",
    steps: [
      {
        id: "rre-s05-confirm-iep",
        title: "Confirm IEP Analysis",
        instruction:
          concernCount > 0 || nonSmartCount > 0
            ? `Review ${concernCount} flagged IEP section(s) and ${nonSmartCount} goal(s) missing SMART criteria, then click Confirm IEP Analysis.`
            : reviewCount > 0
            ? `${reviewCount} IEP section(s) need quick clarification. Verify your determinations and click Confirm IEP Analysis.`
            : "IEP inspection looks solid. Click Confirm IEP Analysis to cross-check alignment on Station 06.",
        stuckReason:
          "Click any red or amber section to inspect exact IEP excerpts and set Confirm, Clarify, or Dismiss before advancing.",
        targetControlId: "rre-s05-confirm",
        completed: Boolean(s5?.updatedAt),
        severity: concernCount > 0 ? "attention" : "normal",
        actionLabel: "Next: Alignment",
        onAction: () => input.onSelectStep?.(6),
      },
    ],
    suggestedQuestions: [
      "Which IEP sections or goals have compliance concerns?",
      "What makes an IEP goal SMART?",
    ],
  };
}

function buildStep6Alignment(input: RreCroftyDirectiveInput): {
  purpose: string;
  steps: CroftyStepDirective[];
  suggestedQuestions: string[];
} {
  const s6 = input.stepData?.step_6_alignment as Step6AlignmentState | undefined;
  const needs = s6?.needs ?? [];
  const gapRows = needs.filter((row) =>
    Object.values(row.pillars).some((st) => st === "not_addressed")
  ).length;

  return {
    purpose:
      "Verify that every documented student need connects across Present Levels, Goals, Services, Accommodations, and Progress Data.",
    steps: [
      {
        id: "rre-s06-confirm-alignment",
        title: "Confirm Alignment Findings",
        instruction:
          gapRows > 0
            ? `${gapRows} student need area(s) have unaddressed IEP alignment gaps. Confirm or adjust each finding, then click Confirm Alignment Findings.`
            : "Alignment matrix is reviewed. Click Confirm Alignment Findings to route priorities on Station 07.",
        stuckReason:
          "Red cells mark where a documented evaluation or parent need lacks matching IEP goals, services, or progress monitoring.",
        targetControlId: "rre-s06-confirm",
        completed: Boolean(s6?.updatedAt),
        severity: gapRows > 0 ? "attention" : "normal",
        actionLabel: "Next: Findings",
        onAction: () => input.onSelectStep?.(7),
      },
    ],
    suggestedQuestions: [
      "Which student needs are not aligned to goals or services?",
      "How do alignment gaps feed into Station 07 Findings?",
    ],
  };
}

function buildStep7Findings(input: RreCroftyDirectiveInput): {
  purpose: string;
  steps: CroftyStepDirective[];
  suggestedQuestions: string[];
} {
  const s7 = input.stepData?.step_7_findings as Step7FindingsState | undefined;
  const findings = s7?.findings ?? [];
  const urgentOrHigh = findings.filter(
    (f) => f.priority === "urgent" || f.priority === "high"
  ).length;

  return {
    purpose:
      "Verify evidence-backed advocacy findings, check IDEA citations, and choose dispatch targets such as Blueprint Call and Follow-Up Tasks.",
    steps: [
      {
        id: "rre-s07-confirm-findings",
        title: "Confirm Findings & Recommendations",
        instruction:
          urgentOrHigh > 0
            ? `${urgentOrHigh} urgent/high-priority finding(s) are ready. Verify evidence citations and dispatch switches, then click Confirm Findings & Recommendations.`
            : `${findings.length} finding(s) compiled. Verify recommendations and click Confirm Findings & Recommendations to move to Quality Assurance.`,
        stuckReason:
          "Confirm every finding has source citations and the right dispatch switches (Blueprint Call, Parent Concerns Statement, Meeting Runner, or Follow-Up Tasks) before Station 08.",
        targetControlId: "rre-s07-confirm",
        completed: Boolean(s7?.updatedAt),
        actionLabel: "Next: Advocate Verify",
        onAction: () => input.onSelectStep?.(8),
      },
    ],
    suggestedQuestions: [
      "Which findings are highest priority for the Blueprint Call?",
      "How do dispatch switches affect Station 09?",
    ],
  };
}

function buildStep8Verify(
  input: RreCroftyDirectiveInput,
  serverExceptions: RreCroftyServerException[]
): {
  purpose: string;
  steps: CroftyStepDirective[];
  suggestedQuestions: string[];
} {
  const s8 = input.stepData?.step_8_verify as Step8VerifyState | undefined;
  const localOpenExceptions = (s8?.exceptions ?? []).filter(
    (e) => e.severity !== "resolved"
  );
  const totalOpenExceptions = Math.max(
    localOpenExceptions.length,
    serverExceptions.length
  );
  const checklist = s8?.checklist ?? [];
  const checkedCount = checklist.filter((c) => c.checked).length;
  const checklistTotal = checklist.length || 8;
  const checklistDone = checklist.length > 0 && checkedCount === checklist.length;
  const isApproved =
    Boolean(s8?.approved) || input.reviewApprovalStatus === "approved";

  const steps: CroftyStepDirective[] = [
    {
      id: "rre-s08-resolve-exceptions",
      title: "Resolve Open Exceptions",
      instruction:
        totalOpenExceptions > 0
          ? `${totalOpenExceptions} open exception(s) need your advocate review. Click each item in the Exceptions list to clarify or resolve it.`
          : "All verification exceptions are resolved.",
      stuckReason:
        "Station 08 enforces human verification. Click an exception item to cycle Unsupported -> Clarify -> Resolved once you have verified the source evidence.",
      targetControlId: "rre-s08-exceptions",
      completed: totalOpenExceptions === 0,
      severity: totalOpenExceptions > 0 ? "attention" : "normal",
    },
    {
      id: "rre-s08-complete-checklist",
      title: "Complete 8-Item Verification Checklist",
      instruction: `Complete the Review Verification checklist (${checkedCount}/${checklistTotal} confirmed) before stamping approval.`,
      stuckReason:
        "All 8 human verification checklist items must be confirmed so AI-prepared drafts are never mistaken for unverified advocacy advice.",
      targetControlId: "rre-s08-checklist",
      completed: checklistDone,
      severity: checklistDone ? "normal" : "attention",
    },
    {
      id: "rre-s08-approve-review",
      title: "Stamp Advocate Approval Seal",
      instruction:
        "Verification checklist is ready. Click Approve Records Review to stamp your seal and unlock Station 09 Finalize.",
      stuckReason:
        "If approval is blocked, confirm every checklist box is checked and any blocking exceptions are resolved or documented with limitations.",
      targetControlId: "rre-s08-approve",
      completed: isApproved,
      actionLabel: isApproved ? "Open Station 09" : undefined,
      onAction: isApproved ? () => input.onSelectStep?.(9) : undefined,
    },
  ];

  return {
    purpose:
      "Perform mandatory human quality assurance, clear verification exceptions, and stamp formal advocate approval prior to final dispatch.",
    steps,
    suggestedQuestions: [
      "What is still blocking Advocate Approval?",
      "Can I open the preliminary Blueprint Call before approving?",
    ],
  };
}

function buildStep9Finalize(input: RreCroftyDirectiveInput): {
  purpose: string;
  steps: CroftyStepDirective[];
  suggestedQuestions: string[];
} {
  const s9 = input.stepData?.step_9_finalize as Step9FinalizeState | undefined;
  const s8 = input.stepData?.step_8_verify as Step8VerifyState | undefined;
  const isApproved =
    input.reviewApprovalStatus === "approved" || Boolean(s8?.approved);
  const isFinalized =
    Boolean(s9?.finalized) ||
    input.reviewReleaseStatus === "finalized" ||
    input.sessionStatus === "completed";

  const steps: CroftyStepDirective[] = [
    {
      id: "rre-s09-approval-gate",
      title: "Confirm Station 08 Approval",
      instruction:
        "Station 08 advocate approval is required before final release. Return to Station 08 to verify and stamp approval, or open the preliminary Blueprint Call.",
      stuckReason:
        "Final dispatch is intentionally locked until an advocate signs off on Station 08. You can still preview preliminary Blueprint discussion topics right away.",
      targetControlId: "rre-s09-open-blueprint",
      completed: isApproved,
      severity: isApproved ? "normal" : "blocker",
      actionLabel: "Go to Station 08",
      onAction: () => input.onSelectStep?.(8),
    },
    {
      id: "rre-s09-finalize",
      title: "Finalize & Dispatch Records Review",
      instruction: isFinalized
        ? "Records Review is finalized and archived read-only. Click Open Blueprint Call to walk through recommendations with the family."
        : "Confirm your release toggles (Case Compass creates a pending approval draft) and click Finalize Records Review.",
      stuckReason:
        "Finalizing locks this cycle read-only for audit history, creates any pending Case Compass drafts for separate approval, and unlocks parent-ready release.",
      targetControlId: isFinalized
        ? "rre-s09-open-blueprint"
        : "rre-s09-finalize",
      completed: isFinalized,
      actionLabel: isFinalized ? "Open Blueprint Call" : undefined,
      onAction: isFinalized ? input.onOpenBlueprintCall : undefined,
      nextDestination: {
        label: "Blueprint Call",
        path: `/meeting-workspace/${input.studentContactId}?tab=blueprint`,
      },
    },
  ];

  return {
    purpose:
      "Compile the approved Records Review package, dispatch downstream drafts (Blueprint Call, Tasks, pending Case Compass draft), and lock the finalized cycle.",
    steps,
    suggestedQuestions: [
      "What happens when I click Finalize Records Review?",
      "Does Case Compass publish automatically or create a pending draft?",
    ],
  };
}

export function buildRreCroftyDirective(
  input: RreCroftyDirectiveInput
): CroftyPageDirective {
  const step = Math.max(1, Math.min(9, Math.trunc(input.activeStep || 1)));
  const missingInfo: string[] = [];
  const serverOpenExceptions = (input.openExceptions ?? []).filter(
    (e) => e.status === "open"
  );

  let built: {
    purpose: string;
    steps: CroftyStepDirective[];
    suggestedQuestions: string[];
  };

  switch (step) {
    case 1:
      built = buildStep1Intake(input, missingInfo);
      break;
    case 2:
      built = buildStep2Profile(input);
      break;
    case 3:
      built = buildStep3Concerns(input);
      break;
    case 4:
      built = buildStep4Evaluations(input, missingInfo);
      break;
    case 5:
      built = buildStep5IepAnalysis(input);
      break;
    case 6:
      built = buildStep6Alignment(input);
      break;
    case 7:
      built = buildStep7Findings(input);
      break;
    case 8:
      built = buildStep8Verify(input, serverOpenExceptions);
      break;
    default:
      built = buildStep9Finalize(input);
      break;
  }

  const exceptions: CroftyExceptionItem[] = serverOpenExceptions
    .slice(0, 6)
    .map((ex) => {
      const label =
        ex.title ||
        (ex.exceptionCode ? `${ex.exceptionCode}: ${ex.message || "Exception"}` : ex.message) ||
        "Verification exception";
      return {
        id: `rre-ex-${ex.id}`,
        severity:
          ex.severity === "blocker" || ex.severity === "high"
            ? "blocker"
            : "attention",
        title: label,
        detail:
          ex.description ||
          ex.message ||
          `Open exception on Station ${String(ex.stageNumber ?? step).padStart(2, "0")}.`,
        targetControlId: step === 8 ? "rre-s08-exceptions" : undefined,
        actionLabel: step !== 8 ? "Review on Station 08" : undefined,
        onAction: step !== 8 ? () => input.onSelectStep?.(8) : undefined,
      };
    });

  const activeBackgroundProcesses: CroftyBackgroundProcess[] = input.latestJob
    ? [
        {
          id: `rre-job-${input.latestJob.id}`,
          label:
            input.latestJob.progressLabel ||
            "Records Review automated analysis pipeline",
          status: mapJobStatus(input.latestJob.status),
          progressPercent: input.latestJob.progressPercent ?? undefined,
        },
      ]
    : [];

  return {
    pageId: input.pageId,
    pageName: input.pageName,
    workflowId: "records_review_engine",
    stationNumber: step,
    operatingMode: input.operatingMode,
    purpose: built.purpose,
    assignment: `Station 0${step} of 09 · ${input.operatingMode.replace(/_/g, " ").toUpperCase()}${input.isLockedReadOnly ? " (Finalized Read-Only)" : ""}`,
    steps: built.steps,
    exceptions,
    missingInformation: missingInfo,
    activeBackgroundProcesses,
    nextWorkflowDestination:
      step < 9
        ? {
            label: `Station 0${step + 1}`,
            path: `/students/${input.studentContactId}/records-review/step/${step + 1}`,
          }
        : {
            label: "Blueprint Call",
            path: `/meeting-workspace/${input.studentContactId}?tab=blueprint`,
          },
    student: {
      studentContactId: input.studentContactId,
      displayName: input.studentDisplayName,
      caseId: input.caseId ?? null,
    },
    previousProgressSummary: input.sessionStatus
      ? `Review status: ${input.sessionStatus.replace(/_/g, " ")}`
      : null,
    aiPolicyMode: input.aiPolicyMode ?? null,
    suggestedQuestions: built.suggestedQuestions,
  };
}
