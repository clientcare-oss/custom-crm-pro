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

  // Never fabricate sample alignment needs — derive only from real Step 03 concerns until pipeline analysis runs
  const seededNeeds: AlignmentNeedRow[] = step3Concerns.slice(0, 6).map((c, idx) => {
    const label = String(c?.title || "").trim() || `Documented Need ${idx + 1}`;
    return {
      id: `need-s3-${idx + 1}`,
      label,
      iconKey: inferIcon(label),
      pillars: {
        presentLevels: "na",
        goals: "na",
        services: "na",
        accommodations: "na",
        progressData: "na",
      },
      evalNote: "Awaiting Station 06 alignment analysis",
      serviceNote: "Click Auto-Prepare Station 06 or Run Full Review",
      evidenceSummary: evidenceBase || "Pending records analysis",
      findingTitle: `${label} – Pending Alignment Analysis`,
      findingBody: `Run alignment analysis to evaluate whether Present Levels, Annual Goals, Services, Accommodations, and Progress Monitoring address "${label}".`,
      findingAction: null,
      flaggedForParent: false,
      flaggedForSchool: false,
      highlightKeywords: label.split(/\s+/).filter((w) => w.length >= 3),
    };
  });

  return { needs: seededNeeds };
}
