import type { PreparedStudentRecordsBundle } from "../../../../server/services/recordsReviewBundle";

export type ReleaseRouteId =
  | "case_records"
  | "parent_portal"
  | "blueprint_call"
  | "follow_up_tasks"
  | "case_compass";

export interface FinalizeDeliverableItem {
  id: string;
  label: string;
  iconKey:
    | "comprehensive"
    | "parent_summary"
    | "profile"
    | "concerns"
    | "recommendations"
    | "evidence"
    | "requests";
  included: boolean;
}

export interface Step9FinalizeState {
  reviewId: string;
  deliverables: FinalizeDeliverableItem[];
  releases: Record<ReleaseRouteId, boolean>;
  finalized: boolean;
  finalizedAt: string | null;
  finalizedByName: string | null;
  updatedAt?: string;
}

export const RELEASE_CONTROL_DEFS: Array<{
  id: ReleaseRouteId;
  title: string;
  subtitle: string;
  chuteLine1: string;
  chuteLine2: string;
}> = [
  {
    id: "case_records",
    title: "Internal Filing",
    subtitle: "(to Case Records)",
    chuteLine1: "Case",
    chuteLine2: "Records",
  },
  {
    id: "parent_portal",
    title: "Parent Portal",
    subtitle: "(Publish Summary)",
    chuteLine1: "Parent",
    chuteLine2: "Portal",
  },
  {
    id: "blueprint_call",
    title: "Blueprint Call",
    subtitle: "(Prepare Advocacy Plan)",
    chuteLine1: "Blueprint",
    chuteLine2: "Call",
  },
  {
    id: "follow_up_tasks",
    title: "Follow-Up Tasks",
    subtitle: "(Create & Assign)",
    chuteLine1: "Follow-Up",
    chuteLine2: "Tasks",
  },
  {
    id: "case_compass",
    title: "Case Compass",
    subtitle: "(Update Status)",
    chuteLine1: "Case",
    chuteLine2: "Compass",
  },
];

export const FINALIZE_INDICATOR_KEY: Array<{
  lamp: "ready" | "attention" | "missing" | "processing" | "inactive";
  title: string;
}> = [
  { lamp: "ready", title: "Ready / Included" },
  { lamp: "attention", title: "Pending Review" },
  { lamp: "missing", title: "Action Needed" },
  { lamp: "processing", title: "Queued / Synced" },
  { lamp: "inactive", title: "Excluded / N/A" },
];

export interface CompiledReviewPackageSummary {
  studentName: string;
  reviewId: string;
  totalVaultDocs: number;
  concernsCount: number;
  evaluationsCount: number;
  alignmentScorePct: number | null;
  findingsCount: number;
  urgentFindingsCount: number;
  approvedByName: string | null;
  approved: boolean;
  topFindings: Array<{ code: string; title: string; recommendation: string }>;
}

/** Summarizes all saved step payloads (Steps 02–08) for the printable Portfolio Preview modal & Finalization Summary. */
export function compileReviewPackageSummary(
  studentName: string,
  studentId: number,
  stepDataRoot: Record<string, unknown> | null,
  bundle: PreparedStudentRecordsBundle | undefined
): CompiledReviewPackageSummary {
  const step3 = stepDataRoot?.step_3_concerns as { concerns?: unknown[] } | undefined;
  const step4 = stepDataRoot?.step_4_evaluations as { evaluations?: unknown[] } | undefined;
  const step6 = stepDataRoot?.step_6_alignment as
    | { needs?: Array<{ pillars?: Record<string, string> }> }
    | undefined;
  const step7 = stepDataRoot?.step_7_findings as
    | {
        findings?: Array<{
          code?: string;
          title?: string;
          priority?: string;
          recommendation?: string;
        }>;
      }
    | undefined;
  const step8 = stepDataRoot?.step_8_verify as
    | { reviewId?: string; approved?: boolean; approvedByName?: string }
    | undefined;

  let alignmentScorePct: number | null = null;
  if (Array.isArray(step6?.needs) && step6.needs.length > 0) {
    let earned = 0;
    let possible = 0;
    for (const n of step6.needs) {
      for (const st of Object.values(n.pillars ?? {})) {
        if (st === "na") continue;
        possible += 1;
        if (st === "addressed") earned += 1;
        else if (st === "partial") earned += 0.5;
      }
    }
    if (possible > 0) alignmentScorePct = Math.round((earned / possible) * 100);
  }

  const findings = Array.isArray(step7?.findings) ? step7.findings : [];

  return {
    studentName,
    reviewId:
      step8?.reviewId || `RR-${new Date().getFullYear()}-${String(1000 + studentId)}`,
    totalVaultDocs: bundle?.summary.totalDocuments ?? 0,
    concernsCount: Array.isArray(step3?.concerns) ? step3.concerns.length : 0,
    evaluationsCount: Array.isArray(step4?.evaluations) ? step4.evaluations.length : 0,
    alignmentScorePct,
    findingsCount: findings.length,
    urgentFindingsCount: findings.filter((f) => f.priority === "urgent").length,
    approvedByName: step8?.approvedByName ?? null,
    approved: Boolean(step8?.approved),
    topFindings: findings.slice(0, 6).map((f, idx) => ({
      code: String(f.code || `F-${String(idx + 1).padStart(3, "0")}`),
      title: String(f.title || "Finding"),
      recommendation: String(f.recommendation || "Review with IEP team."),
    })),
  };
}

export function buildInitialStep9FinalizeState(
  savedRaw: unknown,
  stepDataRoot: Record<string, unknown> | null,
  studentId: number
): Step9FinalizeState {
  const step8ReviewId = (stepDataRoot?.step_8_verify as { reviewId?: string } | undefined)?.reviewId;
  const defaultReviewId =
    step8ReviewId || `RR-${new Date().getFullYear()}-${String(1000 + studentId)}`;

  if (savedRaw && typeof savedRaw === "object") {
    const obj = savedRaw as Partial<Step9FinalizeState>;
    if (Array.isArray(obj.deliverables) && obj.deliverables.length > 0) {
      return {
        reviewId: obj.reviewId || defaultReviewId,
        deliverables: obj.deliverables,
        releases: {
          case_records: obj.releases?.case_records ?? true,
          parent_portal: obj.releases?.parent_portal ?? true,
          blueprint_call: obj.releases?.blueprint_call ?? true,
          follow_up_tasks: obj.releases?.follow_up_tasks ?? true,
          case_compass: obj.releases?.case_compass ?? true,
        },
        finalized: Boolean(obj.finalized),
        finalizedAt: obj.finalizedAt ?? null,
        finalizedByName: obj.finalizedByName ?? null,
        updatedAt: obj.updatedAt,
      };
    }
  }

  return {
    reviewId: defaultReviewId,
    deliverables: [
      { id: "del-comp", label: "Comprehensive Records Review", iconKey: "comprehensive", included: true },
      { id: "del-par", label: "Parent-Friendly Review Summary", iconKey: "parent_summary", included: true },
      { id: "del-prof", label: "Updated Student Profile", iconKey: "profile", included: true },
      { id: "del-pc", label: "Updated Parent Concerns", iconKey: "concerns", included: true },
      { id: "del-rec", label: "Advocacy Recommendations", iconKey: "recommendations", included: true },
      { id: "del-ev", label: "Supporting Evidence (Vault)", iconKey: "evidence", included: true },
      { id: "del-req", label: "Outstanding Information Requests", iconKey: "requests", included: true },
    ],
    releases: {
      case_records: true,
      parent_portal: true,
      blueprint_call: true,
      follow_up_tasks: true,
      case_compass: true,
    },
    finalized: false,
    finalizedAt: null,
    finalizedByName: null,
  };
}
