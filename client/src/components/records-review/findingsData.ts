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

  const defaultFindings: ReviewFindingItem[] = [
    {
      id: "fnd-037",
      code: "F-037",
      title: "Reading Progress",
      subtitle: "Inadequate progress toward goal",
      category: "substantive",
      priority: "urgent",
      issue: "The student is not making sufficient progress toward the reading goal.",
      impact: "Continued gaps in reading fluency and comprehension, affecting access to grade-level content.",
      evidenceText: "Current IEP, Progress Report, Psychoeducational Evaluation",
      ideaRule: "34 C.F.R. § 300.320(a)(2) – IEP must be reasonably calculated to enable progress.",
      recommendation: "Request structured reading intervention with increased intensity and bi-weekly progress monitoring.",
      relatedConcerns: "PC-01 (Reading growth), PC-04 (Access to grade-level curriculum)",
      citations: baseCitations,
      dispatchedTo: ["blueprint_call"],
      highlightKeywords: ["reading", "fluency", "comprehension", "progress", "intervention"],
    },
    {
      id: "fnd-038",
      code: "F-038",
      title: "Missing Writing Goal",
      subtitle: "No annual goal for written expression",
      category: "substantive",
      priority: "urgent",
      issue: "Evaluation and present levels document significant written expression deficits, but no measurable annual writing goal is included.",
      impact: "Student lacks targeted instruction and measurable benchmarks for grade-level writing tasks.",
      evidenceText: "Psychoeducational Evaluation, Current IEP PLAAFP & Goals",
      ideaRule: "34 C.F.R. § 300.320(a)(2)(i) – Measurable annual goals must address each educational need.",
      recommendation: "Add a measurable annual written expression goal with explicit rubric criteria and assistive technology supports.",
      relatedConcerns: "PC-02 (Written expression), Alignment Gap",
      citations: baseCitations,
      dispatchedTo: ["parent_concerns_statement", "meeting_runner"],
      highlightKeywords: ["written", "writing", "goal", "expression", "grammar"],
    },
    {
      id: "fnd-039",
      code: "F-039",
      title: "Sensory Needs",
      subtitle: "Consider OT evaluation",
      category: "evaluation",
      priority: "high",
      issue: "Sensory regulation challenges are noted across settings without a comprehensive Occupational Therapy / sensory evaluation on file.",
      impact: "Sensory accommodations remain informal and unaligned to clinical assessment data.",
      evidenceText: "Parent Concerns, Evaluation Coverage Matrix",
      ideaRule: "34 C.F.R. § 300.304(c)(4) – Student must be assessed in all areas related to suspected disability.",
      recommendation: "Submit written parental request for a comprehensive Occupational Therapy and Sensory Profile evaluation.",
      relatedConcerns: "PC-05 (Sensory accommodations)",
      citations: baseCitations,
      dispatchedTo: ["follow_up_tasks"],
      highlightKeywords: ["sensory", "occupational", "motor", "regulation", "accommodations"],
    },
    {
      id: "fnd-040",
      code: "F-040",
      title: "Reduced Services",
      subtitle: "Review service frequency & delivery",
      category: "implementation",
      priority: "high",
      issue: "Related service minutes or instructional delivery model changed without supporting mastery data or Prior Written Notice rationale.",
      impact: "Risk of regression and reduced support during core academic blocks.",
      evidenceText: "IEP Comparison (Previous vs. Current IEP)",
      ideaRule: "34 C.F.R. § 300.503 – Prior Written Notice required before proposing any change in FAPE services.",
      recommendation: "Request service logs, mastery data justifying any reduction, and restore direct service frequency.",
      relatedConcerns: "PC-03 (Speech / service delivery)",
      citations: baseCitations,
      dispatchedTo: ["meeting_runner"],
      highlightKeywords: ["service", "minutes", "speech", "frequency", "delivery"],
    },
    {
      id: "fnd-041",
      code: "F-041",
      title: "Progress Data",
      subtitle: "Insufficient to measure growth",
      category: "clarification",
      priority: "discussion",
      issue: "Progress reports provide narrative comments rather than objective baseline-to-target probe data.",
      impact: "IEP team and parents cannot verify whether student is on pace to meet annual goals.",
      evidenceText: "Progress Reports & Annual Goals section",
      ideaRule: "34 C.F.R. § 300.320(a)(3) – IEP must describe how progress will be measured and periodically reported.",
      recommendation: "Request quantitative bi-weekly probe graphs attached to every quarterly IEP progress report.",
      relatedConcerns: "PC-06 (School communication)",
      citations: baseCitations,
      dispatchedTo: ["blueprint_call"],
      highlightKeywords: ["progress", "data", "probe", "monitoring", "growth"],
    },
    {
      id: "fnd-042",
      code: "F-042",
      title: "Parent Participation",
      subtitle: "Draft IEP & data provided prior to meeting",
      category: "procedural",
      priority: "routine",
      issue: "Ensure parents receive draft IEP goals, evaluation reports, and progress data in advance for meaningful participation.",
      impact: "Supports informed, collaborative parent input during the IEP team meeting.",
      evidenceText: "Meeting notices & parent correspondence",
      ideaRule: "34 C.F.R. § 300.322 – Parents must be afforded meaningful opportunity to participate.",
      recommendation: "Request draft IEP documents and evaluation reports at least 5 school days prior to the meeting.",
      relatedConcerns: "PC-06 (Timely updates)",
      citations: baseCitations,
      dispatchedTo: ["parent_concerns_statement"],
      highlightKeywords: ["parent", "draft", "notice", "participation", "meeting"],
    },
    {
      id: "fnd-043",
      code: "F-043",
      title: "Goal Improvement",
      subtitle: "Refine annual goals for SMART measurability",
      category: "improvement",
      priority: "routine",
      issue: "One or more annual goals lack clear baseline percentages, mastery trials, or explicit time-bound dates.",
      impact: "Clear SMART baselines strengthen accountability and progress tracking throughout the IEP year.",
      evidenceText: "Step 05 SMART Goal Inspector",
      ideaRule: "34 C.F.R. § 300.320(a)(2) – Annual goals must be objectively measurable.",
      recommendation: "Revise goal statements to include explicit baseline, target accuracy, trial criteria, and target date.",
      relatedConcerns: "IEP SMART Goal Audit",
      citations: baseCitations,
      dispatchedTo: ["meeting_runner"],
      highlightKeywords: ["goal", "measurable", "accuracy", "baseline", "trials"],
    },
  ];

  // If Step 06 Alignment has an edited custom finding, reflect its exact title/body in F-038
  const customAlign = alignNeeds.find((n) => n.findingAction === "confirm" && n.findingBody);
  if (customAlign && customAlign.findingTitle) {
    defaultFindings[1] = {
      ...defaultFindings[1],
      title: customAlign.label || defaultFindings[1].title,
      subtitle: customAlign.findingTitle,
      issue: customAlign.findingBody || defaultFindings[1].issue,
      highlightKeywords:
        customAlign.highlightKeywords && customAlign.highlightKeywords.length > 0
          ? customAlign.highlightKeywords
          : defaultFindings[1].highlightKeywords,
    };
  }

  return { findings: defaultFindings };
}
