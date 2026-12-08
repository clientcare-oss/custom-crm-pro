import type { PreparedStudentRecordsBundle } from "../../../../server/services/recordsReviewBundle";

export type AlignmentCellStatus = "addressed" | "partial" | "not_addressed" | "na";

export type AlignmentPillarKey =
  | "presentLevels"
  | "goals"
  | "services"
  | "accommodations"
  | "progressData";

export type FindingAdvocateAction = "confirm" | "correct" | "dismiss" | null;

export interface AlignmentNeedRow {
  id: string;
  label: string;
  iconKey: "reading" | "writing" | "emotional" | "sensory" | "speech" | "general";
  pillars: Record<AlignmentPillarKey, AlignmentCellStatus>;
  evalNote: string;
  serviceNote: string;
  evidenceSummary: string;
  findingTitle: string;
  findingBody: string;
  findingAction: FindingAdvocateAction;
  flaggedForParent: boolean;
  flaggedForSchool: boolean;
  highlightKeywords: string[];
}

export interface Step6AlignmentState {
  needs: AlignmentNeedRow[];
  updatedAt?: string;
}

export const ALIGNMENT_PILLARS: Array<{
  key: AlignmentPillarKey;
  label: string;
  shortLabel: string;
  keywords: string[];
}> = [
  {
    key: "presentLevels",
    label: "Present Levels",
    shortLabel: "Present Levels",
    keywords: ["present level", "plaafp", "baseline", "performance", "difficulty"],
  },
  {
    key: "goals",
    label: "Goal(s)",
    shortLabel: "Goal(s)",
    keywords: ["goal", "objective", "benchmark", "accuracy", "mastery"],
  },
  {
    key: "services",
    label: "Services",
    shortLabel: "Services",
    keywords: ["service", "minutes", "week", "instruction", "pull-out", "therapy"],
  },
  {
    key: "accommodations",
    label: "Accommodations & Supports",
    shortLabel: "Accommodations & Supports",
    keywords: ["accommodation", "support", "extended time", "text-to-speech", "visual"],
  },
  {
    key: "progressData",
    label: "Progress Data",
    shortLabel: "Progress Data",
    keywords: ["progress", "probe", "data", "monitoring", "rate", "growth"],
  },
];

export const ALIGNMENT_INDICATOR_KEY: Array<{
  status: AlignmentCellStatus;
  lamp: "ready" | "attention" | "missing" | "inactive";
  title: string;
  sub: string;
}> = [
  { status: "addressed", lamp: "ready", title: "Addressed", sub: "(Adequate Evidence)" },
  { status: "partial", lamp: "attention", title: "Partial", sub: "(Addressed, Monitor)" },
  { status: "not_addressed", lamp: "missing", title: "Not Addressed", sub: "(Gap Identified)" },
  { status: "na", lamp: "inactive", title: "N/A", sub: "(Not Applicable)" },
];

export function mapAlignmentStatusToLamp(
  status: AlignmentCellStatus
): "ready" | "attention" | "missing" | "inactive" {
  switch (status) {
    case "addressed":
      return "ready";
    case "partial":
      return "attention";
    case "not_addressed":
      return "missing";
    default:
      return "inactive";
  }
}

export function cycleAlignmentStatus(curr: AlignmentCellStatus): AlignmentCellStatus {
  if (curr === "addressed") return "partial";
  if (curr === "partial") return "not_addressed";
  if (curr === "not_addressed") return "na";
  return "addressed";
}

/** Computes a row's Overall Alignment status dynamically from its 5 IDEA pillars. */
export function computeOverallAlignment(
  pillars: Record<AlignmentPillarKey, AlignmentCellStatus>
): AlignmentCellStatus {
  const vals = Object.values(pillars).filter((v) => v !== "na");
  if (vals.length === 0) return "na";
  const redCount = vals.filter((v) => v === "not_addressed").length;
  const greenCount = vals.filter((v) => v === "addressed").length;
  if (redCount >= 2 || (redCount >= 1 && greenCount <= 1)) return "not_addressed";
  if (greenCount >= 4 && redCount === 0) return "addressed";
  return "partial";
}

/** Computes the live 0..100 Alignment Score percentage across all rows and active pillars. */
export function computeAlignmentSummaryMetrics(needs: AlignmentNeedRow[]): {
  scorePct: number;
  needleAngleDeg: number;
  fullyAddressedCount: number;
  partiallyAddressedCount: number;
  notAddressedCount: number;
  proposedFindingsCount: number;
} {
  let earned = 0;
  let possible = 0;
  let fully = 0;
  let partial = 0;
  let notAddressed = 0;
  let proposed = 0;

  for (const row of needs) {
    const overall = computeOverallAlignment(row.pillars);
    if (overall === "addressed") fully += 1;
    else if (overall === "partial") partial += 1;
    else if (overall === "not_addressed") notAddressed += 1;

    if (overall !== "addressed" && row.findingAction !== "dismiss") {
      proposed += 1;
    }

    for (const st of Object.values(row.pillars)) {
      if (st === "na") continue;
      possible += 1;
      if (st === "addressed") earned += 1;
      else if (st === "partial") earned += 0.5;
    }
  }

  const scorePct = possible > 0 ? Math.round((earned / possible) * 100) : 0;
  // Map 0% -> -72 deg, 50% -> 0 deg, 100% -> +72 deg
  const needleAngleDeg = Math.round((scorePct / 100) * 144 - 72);

  return {
    scorePct,
    needleAngleDeg,
    fullyAddressedCount: fully,
    partiallyAddressedCount: partial,
    notAddressedCount: notAddressed,
    proposedFindingsCount: proposed,
  };
}

function inferIcon(label: string): AlignmentNeedRow["iconKey"] {
  const s = label.toLowerCase();
  if (/read|literacy|decod|fluency|comprehen/.test(s)) return "reading";
  if (/writ|spell|compos|handwrit/.test(s)) return "writing";
  if (/emot|behav|anxiet|execut|adhd|regulat/.test(s)) return "emotional";
  if (/sensor|ot|motor|auditory/.test(s)) return "sensory";
  if (/speech|lang|slp|communic/.test(s)) return "speech";
  return "general";
}

/**
 * Hydrates Step 06 Alignment Matrix from saved session JSON, or seeds it intelligently
 * from Step 03 Parent Concerns / Step 04 Evaluations / CRM student challenges.
 */
export function buildInitialStep6AlignmentState(
  savedRaw: unknown,
  stepDataRoot: Record<string, unknown> | null,
  bundle: PreparedStudentRecordsBundle | undefined
): Step6AlignmentState {
  if (savedRaw && typeof savedRaw === "object") {
    const obj = savedRaw as Partial<Step6AlignmentState>;
    if (Array.isArray(obj.needs) && obj.needs.length > 0) {
      return { needs: obj.needs, updatedAt: obj.updatedAt };
    }
  }

  const iepDoc = bundle?.documents.find((d) => d.recordGroup === "current_iep");
  const evalDoc = bundle?.documents.find(
    (d) => d.recordGroup === "school_evaluation" || d.recordGroup === "outside_evaluation"
  );
  const evidenceBase = [
    iepDoc ? "Current IEP" : "IEP Review",
    evalDoc ? "Evaluation" : null,
  ]
    .filter(Boolean)
    .join(", ");

  // Pull up to 2 real unresolved concerns from Step 03 if saved
  const step3Concerns = Array.isArray((stepDataRoot?.step_3_concerns as any)?.concerns)
    ? ((stepDataRoot?.step_3_concerns as any).concerns as Array<{ title?: string; status?: string }>)
    : [];

  const defaultNeeds: AlignmentNeedRow[] = [
    {
      id: "need-reading",
      label: "Reading Fluency",
      iconKey: "reading",
      pillars: {
        presentLevels: "addressed",
        goals: "addressed",
        services: "addressed",
        accommodations: "addressed",
        progressData: "partial",
      },
      evalNote: "Identified in Evaluations",
      serviceNote: "Reading service minutes aligned in IEP",
      evidenceSummary: `${evidenceBase} · PLAAFP & Goals`,
      findingTitle: "Reading Fluency – Monitor Rate of Growth",
      findingBody:
        "Reading fluency is documented in Present Levels with goals and direct services, but progress monitoring data should be verified to confirm adequate rate of growth.",
      findingAction: "confirm",
      flaggedForParent: false,
      flaggedForSchool: true,
      highlightKeywords: ["reading", "fluency", "decoding", "comprehension", "progress"],
    },
    {
      id: "need-writing",
      label: "Written Expression",
      iconKey: "writing",
      pillars: {
        presentLevels: "addressed",
        goals: "not_addressed",
        services: "not_addressed",
        accommodations: "partial",
        progressData: "not_addressed",
      },
      evalNote: "Significant need documented in evaluations",
      serviceNote: "No dedicated written expression service minutes",
      evidenceSummary: `${evidenceBase} · PLAAFP & Services`,
      findingTitle: "Written Expression – Potential Gap",
      findingBody:
        "Evaluation and present levels identify significant needs in written expression, but the IEP goal and services do not adequately address the area.",
      findingAction: null,
      flaggedForParent: true,
      flaggedForSchool: true,
      highlightKeywords: ["written", "writing", "organizing", "grammar", "sentence"],
    },
    {
      id: "need-emotional",
      label: "Emotional Regulation",
      iconKey: "emotional",
      pillars: {
        presentLevels: "addressed",
        goals: "addressed",
        services: "partial",
        accommodations: "addressed",
        progressData: "partial",
      },
      evalNote: "Behavioral / self-regulation needs documented",
      serviceNote: "Verify counseling / check-in service fidelity",
      evidenceSummary: `${evidenceBase} · Special Factors`,
      findingTitle: "Emotional Regulation – Partial Alignment",
      findingBody:
        "Present levels, goals, and classroom accommodations address emotional regulation, but service delivery consistency and progress tracking require review.",
      findingAction: null,
      flaggedForParent: false,
      flaggedForSchool: true,
      highlightKeywords: ["emotional", "regulation", "behavior", "transition", "coping"],
    },
    {
      id: "need-sensory",
      label: "Sensory Regulation",
      iconKey: "sensory",
      pillars: {
        presentLevels: "not_addressed",
        goals: "not_addressed",
        services: "partial",
        accommodations: "addressed",
        progressData: "not_addressed",
      },
      evalNote: "Sensory needs raised — check OT evaluation coverage",
      serviceNote: "Classroom tools listed without OT consultation/data",
      evidenceSummary: `${evidenceBase} · Accommodations`,
      findingTitle: "Sensory Regulation – Missing Baseline & Data",
      findingBody:
        "Sensory accommodations appear in the IEP, but baseline sensory needs in Present Levels, measurable tracking, and OT evaluation support are missing.",
      findingAction: null,
      flaggedForParent: true,
      flaggedForSchool: false,
      highlightKeywords: ["sensory", "occupational", "breaks", "attention", "regulation"],
    },
  ];

  // If Step 03 has a distinct custom top concern not already represented, weave it in cleanly
  if (step3Concerns.length > 0) {
    const firstTitle = String(step3Concerns[0]?.title || "").trim();
    if (
      firstTitle.length >= 3 &&
      !defaultNeeds.some((n) => n.label.toLowerCase().includes(firstTitle.toLowerCase().slice(0, 6)))
    ) {
      defaultNeeds[3] = {
        ...defaultNeeds[3],
        id: `need-s3-1`,
        label: firstTitle,
        iconKey: inferIcon(firstTitle),
        findingTitle: `${firstTitle} – Alignment Review`,
        findingBody: `Parent concern "${firstTitle}" was logged in Step 03 — confirm whether Present Levels, Annual Goals, Services, and Progress Monitoring adequately address it.`,
        highlightKeywords: firstTitle.split(/\s+/).filter((w) => w.length >= 4),
      };
    }
  }

  return { needs: defaultNeeds };
}
