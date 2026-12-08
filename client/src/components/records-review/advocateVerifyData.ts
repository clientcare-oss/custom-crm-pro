import type { PreparedStudentRecordsBundle } from "../../../../server/services/recordsReviewBundle";

export type VerifyLampStatus = "verified" | "clarify" | "unsupported" | "updated" | "na";

export interface VerificationInspectionRow {
  id: string;
  label: string;
  iconKey:
    | "completeness"
    | "accuracy"
    | "consistency"
    | "legal"
    | "concerns"
    | "recommendations"
    | "routing"
    | "outstanding";
  status: VerifyLampStatus;
}

export interface VerificationExceptionItem {
  id: string;
  code: string;
  title: string;
  note: string;
  severity: "unsupported" | "clarify" | "resolved";
}

export interface VerificationChecklistItem {
  id: string;
  label: string;
  checked: boolean;
}

export interface Step8VerifyState {
  reviewId: string;
  inspections: VerificationInspectionRow[];
  exceptions: VerificationExceptionItem[];
  checklist: VerificationChecklistItem[];
  newRecordsResolution: "pending" | "incorporated" | "completed_with_limitation";
  approved: boolean;
  approvedByName: string;
  approvedAt: string | null;
  updatedAt?: string;
}

export const VERIFY_INDICATOR_KEY: Array<{
  status: VerifyLampStatus;
  lamp: "ready" | "attention" | "missing" | "processing" | "inactive";
  title: string;
  sub: string;
}> = [
  { status: "verified", lamp: "ready", title: "= Verified", sub: "(Passes)" },
  { status: "clarify", lamp: "attention", title: "= Clarify / Review", sub: "(Attention Needed)" },
  { status: "unsupported", lamp: "missing", title: "= Unsupported / Correct", sub: "(Requires Action)" },
  { status: "updated", lamp: "processing", title: "= Edited / Updated", sub: "(Updated)" },
  { status: "na", lamp: "inactive", title: "= Not Applicable", sub: "(N/A)" },
];

export function mapVerifyStatusToLamp(
  status: VerifyLampStatus
): "ready" | "attention" | "missing" | "processing" | "inactive" {
  switch (status) {
    case "verified":
      return "ready";
    case "clarify":
      return "attention";
    case "unsupported":
      return "missing";
    case "updated":
      return "processing";
    default:
      return "inactive";
  }
}

export function cycleVerifyLampStatus(curr: VerifyLampStatus): VerifyLampStatus {
  const order: VerifyLampStatus[] = ["verified", "clarify", "unsupported", "updated", "na"];
  return order[(order.indexOf(curr) + 1) % order.length];
}

export function cycleExceptionSeverity(
  curr: VerificationExceptionItem["severity"]
): VerificationExceptionItem["severity"] {
  if (curr === "unsupported") return "clarify";
  if (curr === "clarify") return "resolved";
  return "unsupported";
}

export function computeVerificationMetrics(state: Step8VerifyState): {
  scorePct: number;
  needleAngleDeg: number;
  verifiedCount: number;
  clarifyCount: number;
  unsupportedCount: number;
  totalChecks: number;
  openExceptionsCount: number;
} {
  let verifiedCount = 0;
  let clarifyCount = 0;
  let unsupportedCount = 0;
  let totalChecks = 0;

  for (const row of state.inspections) {
    if (row.status === "na") continue;
    totalChecks += 1;
    if (row.status === "verified" || row.status === "updated") verifiedCount += 1;
    else if (row.status === "clarify") clarifyCount += 1;
    else if (row.status === "unsupported") unsupportedCount += 1;
  }

  for (const chk of state.checklist) {
    totalChecks += 1;
    if (chk.checked) verifiedCount += 1;
    else clarifyCount += 1;
  }

  let openExceptionsCount = 0;
  for (const ex of state.exceptions) {
    totalChecks += 1;
    if (ex.severity === "resolved") {
      verifiedCount += 1;
    } else {
      openExceptionsCount += 1;
      if (ex.severity === "unsupported") unsupportedCount += 1;
      else clarifyCount += 1;
    }
  }

  const scorePct = totalChecks > 0 ? Math.round((verifiedCount / totalChecks) * 100) : 100;
  const needleAngleDeg = Math.round((scorePct / 100) * 144 - 72);

  return {
    scorePct,
    needleAngleDeg,
    verifiedCount,
    clarifyCount,
    unsupportedCount,
    totalChecks,
    openExceptionsCount,
  };
}

export function formatShortAuditDate(raw: string | Date | null | undefined): string {
  if (!raw) {
    return new Date().toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  }
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return String(raw);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export function buildSourceVersionSummary(
  bundle: PreparedStudentRecordsBundle | undefined
): string {
  const docs = bundle?.documents ?? [];
  const iepCount = docs.filter(
    (d) => d.recordGroup === "current_iep" || d.recordGroup === "historical_iep"
  ).length;
  const evalCount = docs.filter(
    (d) => d.recordGroup === "school_evaluation" || d.recordGroup === "outside_evaluation"
  ).length;
  const progCount = docs.filter(
    (d) => /progress/i.test(d.fileName) || /progress/i.test(d.documentType)
  ).length;
  return `IEP v${Math.max(1, iepCount)}, Eval v${Math.max(1, evalCount)}, Progress v${Math.max(1, progCount)}`;
}

/**
 * Hydrates Step 08 Advocate Verification state from saved session JSON, or initializes
 * live QA checks and exceptions from Step 07 Findings + current advocate identity.
 */
export function buildInitialStep8VerifyState(
  savedRaw: unknown,
  stepDataRoot: Record<string, unknown> | null,
  studentId: number,
  defaultApproverName: string
): Step8VerifyState {
  if (savedRaw && typeof savedRaw === "object") {
    const obj = savedRaw as Partial<Step8VerifyState>;
    if (Array.isArray(obj.inspections) && obj.inspections.length > 0) {
      return {
        reviewId: obj.reviewId || `RR-${new Date().getFullYear()}-${String(1000 + studentId)}`,
        inspections: obj.inspections,
        exceptions: Array.isArray(obj.exceptions) ? obj.exceptions : [],
        checklist:
          Array.isArray(obj.checklist) && obj.checklist.length > 0
            ? obj.checklist
            : buildDefaultChecklist(),
        newRecordsResolution: obj.newRecordsResolution ?? "pending",
        approved: Boolean(obj.approved),
        approvedByName: obj.approvedByName || defaultApproverName,
        approvedAt: obj.approvedAt ?? null,
        updatedAt: obj.updatedAt,
      };
    }
  }

  // Pull real findings from Step 07 to build live Exceptions tray
  const step7Findings = Array.isArray((stepDataRoot?.step_7_findings as any)?.findings)
    ? ((stepDataRoot?.step_7_findings as any).findings as Array<{
        id?: string;
        code?: string;
        title?: string;
        subtitle?: string;
        priority?: string;
        dispatchedTo?: string[];
      }>)
    : [];

  const derivedExceptions: VerificationExceptionItem[] =
    step7Findings.length > 0
      ? step7Findings
          .filter(
            (f) =>
              f.priority === "high" ||
              f.priority === "discussion" ||
              !f.dispatchedTo ||
              f.dispatchedTo.length === 0
          )
          .slice(0, 4)
          .map((f, idx) => ({
            id: `ex-${f.id || idx}`,
            code: String(f.code || `F-0${39 + idx}`),
            title: String(f.title || "Finding Check"),
            note: String(f.subtitle || "Verify supporting citation & routing"),
            severity: idx === 0 ? "unsupported" : "clarify",
          }))
      : [
          {
            id: "ex-1",
            code: "F-039",
            title: "Sensory Needs",
            note: "Confirm OT evaluation citation",
            severity: "unsupported",
          },
          {
            id: "ex-2",
            code: "F-041",
            title: "Progress Data",
            note: "Clarify data source & probe dates",
            severity: "clarify",
          },
          {
            id: "ex-3",
            code: "F-042",
            title: "Parent Participation",
            note: "Confirm draft IEP timeline",
            severity: "clarify",
          },
          {
            id: "ex-4",
            code: "F-043",
            title: "Goal Improvement",
            note: "Refine SMART measurement criteria",
            severity: "clarify",
          },
        ];

  return {
    reviewId: `RR-${new Date().getFullYear()}-${String(1000 + studentId)}`,
    inspections: [
      { id: "insp-comp", label: "Completeness", iconKey: "completeness", status: "verified" },
      { id: "insp-acc", label: "Accuracy", iconKey: "accuracy", status: "verified" },
      { id: "insp-cons", label: "Consistency", iconKey: "consistency", status: "verified" },
      { id: "insp-leg", label: "Legal References", iconKey: "legal", status: "verified" },
      { id: "insp-pc", label: "Parent Concerns", iconKey: "concerns", status: "verified" },
      { id: "insp-rec", label: "Recommendations", iconKey: "recommendations", status: "verified" },
      { id: "insp-rt", label: "Routing & Actions", iconKey: "routing", status: "verified" },
      {
        id: "insp-out",
        label: "Outstanding Items",
        iconKey: "outstanding",
        status: derivedExceptions.length > 0 ? "clarify" : "verified",
      },
    ],
    exceptions: derivedExceptions,
    checklist: buildDefaultChecklist(),
    newRecordsResolution: "pending",
    approved: false,
    approvedByName: defaultApproverName,
    approvedAt: null,
  };
}

function buildDefaultChecklist(): VerificationChecklistItem[] {
  return [
    { id: "chk-1", label: "All applicable records reviewed.", checked: true },
    { id: "chk-2", label: "Findings are supported by source documents.", checked: true },
    { id: "chk-3", label: "Conclusions are consistent across sections.", checked: true },
    { id: "chk-4", label: "Legal citations are current and applicable.", checked: true },
    { id: "chk-5", label: "Parent concerns were considered and addressed.", checked: true },
    { id: "chk-6", label: "Recommendations are clear and actionable.", checked: true },
    { id: "chk-7", label: "Findings have been routed to the correct next steps.", checked: true },
    { id: "chk-8", label: "Exceptions resolved or documented with limitations.", checked: false },
  ];
}
