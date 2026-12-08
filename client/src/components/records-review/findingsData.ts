import type { PreparedStudentRecordsBundle } from "../../../../server/services/recordsReviewBundle";

export type FindingCategoryId =
  | "procedural"
  | "substantive"
  | "implementation"
  | "evaluation"
  | "improvement"
  | "clarification";

export type FindingPriorityId =
  | "urgent"
  | "high"
  | "discussion"
  | "routine"
  | "deferred";

export type DispatchRouteId =
  | "blueprint_call"
  | "parent_concerns_statement"
  | "meeting_runner"
  | "follow_up_tasks"
  | "hold_monitor";

export interface FindingCitationRef {
  id: string;
  label: string;
  fileId: number | null;
  pageNumber: number;
}

export interface ReviewFindingItem {
  id: string;
  code: string;
  title: string;
  subtitle: string;
  category: FindingCategoryId;
  priority: FindingPriorityId;
  issue: string;
  impact: string;
  evidenceText: string;
  ideaRule: string;
  recommendation: string;
  relatedConcerns: string;
  citations: FindingCitationRef[];
  dispatchedTo: DispatchRouteId[];
  highlightKeywords: string[];
}

export interface Step7FindingsState {
  findings: ReviewFindingItem[];
  updatedAt?: string;
}

export const FINDING_CATEGORIES: Array<{
  id: FindingCategoryId;
  label: string;
}> = [
  { id: "procedural", label: "Procedural Concern" },
  { id: "substantive", label: "Substantive Concern" },
  { id: "implementation", label: "Implementation Concern" },
  { id: "evaluation", label: "Evaluation Concern" },
  { id: "improvement", label: "Educational Improvement" },
  { id: "clarification", label: "Clarification Needed" },
];

export const FINDING_PRIORITIES: Array<{
  id: FindingPriorityId;
  lamp: "missing" | "attention" | "processing" | "ready" | "inactive";
  label: string;
  shortLabel: string;
  sub: string;
}> = [
  { id: "urgent", lamp: "missing", label: "Urgent", shortLabel: "Urgent", sub: "(Immediate Action)" },
  { id: "high", lamp: "attention", label: "High Priority", shortLabel: "High", sub: "(Address Soon)" },
  { id: "discussion", lamp: "processing", label: "Discussion Needed", shortLabel: "Discussion", sub: "(Meeting Topic)" },
  { id: "routine", lamp: "ready", label: "Routine Improvement", shortLabel: "Routine", sub: "(Enhance Program)" },
  { id: "deferred", lamp: "inactive", label: "Deferred", shortLabel: "Deferred", sub: "(Later / Monitor)" },
];

export const DISPATCH_ROUTES: Array<{
  id: DispatchRouteId;
  line1: string;
  line2: string;
  fullLabel: string;
}> = [
  { id: "blueprint_call", line1: "Blueprint", line2: "Call", fullLabel: "Blueprint Call" },
  {
    id: "parent_concerns_statement",
    line1: "Parent Concerns",
    line2: "Statement",
    fullLabel: "Parent Concerns Statement",
  },
  { id: "meeting_runner", line1: "Meeting", line2: "Runner", fullLabel: "Meeting Runner" },
  { id: "follow_up_tasks", line1: "Follow-Up", line2: "Tasks", fullLabel: "Follow-Up Tasks" },
  { id: "hold_monitor", line1: "Hold", line2: "(Monitor)", fullLabel: "Hold (Monitor)" },
];

export function mapPriorityToLamp(
  p: FindingPriorityId
): "missing" | "attention" | "processing" | "ready" | "inactive" {
  switch (p) {
    case "urgent":
      return "missing";
    case "high":
      return "attention";
    case "discussion":
      return "processing";
    case "routine":
      return "ready";
    default:
      return "inactive";
  }
}

export function getCategoryLabel(cat: FindingCategoryId): string {
  return FINDING_CATEGORIES.find((c) => c.id === cat)?.label ?? "Substantive Concern";
}

export function computeFindingPriorityCounts(
  findings: ReviewFindingItem[]
): Record<FindingPriorityId, number> {
  const counts: Record<FindingPriorityId, number> = {
    urgent: 0,
    high: 0,
    discussion: 0,
    routine: 0,
    deferred: 0,
  };
  for (const f of findings) {
    counts[f.priority] = (counts[f.priority] || 0) + 1;
  }
  return counts;
}

export function computeFindingCategoryCounts(
  findings: ReviewFindingItem[]
): Record<FindingCategoryId, number> {
  const counts: Record<FindingCategoryId, number> = {
    procedural: 0,
    substantive: 0,
    implementation: 0,
    evaluation: 0,
    improvement: 0,
    clarification: 0,
  };
  for (const f of findings) {
    counts[f.category] = (counts[f.category] || 0) + 1;
  }
  return counts;
}

/**
 * Hydrates Step 07 Findings from saved session JSON, or consolidates initial findings
 * from Step 06 Alignment gaps, Step 03 Parent Concerns, and live Vault PDFs.
 */
export function buildInitialStep7FindingsState(
  savedRaw: unknown,
  stepDataRoot: Record<string, unknown> | null,
  bundle: PreparedStudentRecordsBundle | undefined
): Step7FindingsState {
  if (savedRaw && typeof savedRaw === "object") {
    const obj = savedRaw as Partial<Step7FindingsState>;
    if (Array.isArray(obj.findings) && obj.findings.length > 0) {
      return { findings: obj.findings, updatedAt: obj.updatedAt };
    }
  }

  const docs = bundle?.documents ?? [];
  const iepPdf = docs.find((d) => d.isPdf && d.recordGroup === "current_iep") ?? docs.find((d) => d.isPdf) ?? null;
  const evalPdf =
    docs.find(
      (d) =>
        d.isPdf &&
        (d.recordGroup === "school_evaluation" || d.recordGroup === "outside_evaluation")
    ) ?? null;
  const progPdf =
    docs.find((d) => d.isPdf && (/progress/i.test(d.fileName) || /progress/i.test(d.documentType))) ??
    null;

  const baseCitations: FindingCitationRef[] = [
    { id: "cit-iep", label: "IEP – p. 1", fileId: iepPdf?.fileId ?? null, pageNumber: 1 },
    {
      id: "cit-prog",
      label: progPdf ? "Progress Report – p. 1" : "Progress Data",
      fileId: progPdf?.fileId ?? iepPdf?.fileId ?? null,
      pageNumber: 1,
    },
    {
      id: "cit-eval",
      label: evalPdf ? "Evaluation – p. 1" : "Evaluation Summary",
      fileId: evalPdf?.fileId ?? iepPdf?.fileId ?? null,
      pageNumber: 1,
    },
  ];

  // Check if Step 06 Alignment already has confirmed/unaddressed findings to seed seamlessly
  const alignNeeds = Array.isArray((stepDataRoot?.step_6_alignment as any)?.needs)
    ? ((stepDataRoot?.step_6_alignment as any).needs as Array<{
        id?: string;
        label?: string;
        findingTitle?: string;
        findingBody?: string;
        findingAction?: string | null;
        highlightKeywords?: string[];
      }>)
    : [];

  // Never fabricate sample findings (F-037..F-043) when no real analysis has been run yet
  const derivedFromAlign: ReviewFindingItem[] = alignNeeds
    .filter((n) => n.findingAction === "confirm" && n.findingTitle && n.findingBody)
    .map((n, idx) => ({
      id: `fnd-align-${n.id || idx + 1}`,
      code: `F-${String(idx + 1).padStart(3, "0")}`,
      title: n.label || n.findingTitle || "Alignment Finding",
      subtitle: n.findingTitle || "Confirmed alignment gap",
      category: "substantive" as const,
      priority: "high" as const,
      issue: n.findingBody || "",
      impact: "Documented student need is not fully aligned across IEP goals, services, or progress data.",
      evidenceText: iepPdf ? `Current IEP (${iepPdf.fileName})` : "Step 06 Alignment Matrix",
      ideaRule: "34 C.F.R. § 300.320(a)(2) – Measurable annual goals must address each educational need.",
      recommendation: `Address ${n.label || "this need"} with measurable IEP goals, aligned services, and progress monitoring.`,
      relatedConcerns: "Step 06 Alignment Circuit",
      citations: baseCitations.filter((c) => c.fileId !== null),
      dispatchedTo: ["blueprint_call", "meeting_runner"],
      highlightKeywords:
        n.highlightKeywords && n.highlightKeywords.length > 0
          ? n.highlightKeywords
          : ["alignment", "goal"],
    }));

  return { findings: derivedFromAlign };
}
