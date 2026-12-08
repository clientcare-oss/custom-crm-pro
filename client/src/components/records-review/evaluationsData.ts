import type { PreparedStudentRecordsBundle } from "../../../../server/services/recordsReviewBundle";

export type EvalStatus = "verified" | "in_review" | "consider" | "gap" | "na";

export type EvalCategoryId =
  | "psychoeducational"
  | "speech_language"
  | "occupational_therapy"
  | "functional_behavior"
  | "assistive_technology"
  | "other_clinical";

export type EvalTabId = "results" | "strengths" | "needs" | "recommendations" | "limitations";

export type ScoreClassification =
  | "Below Average"
  | "Low Average"
  | "Average"
  | "Above Average";

export interface EvalScoreRow {
  id: string;
  area: string;
  standardScore: number | null;
  percentile: string;
  classification: ScoreClassification;
  previousScore: number | null;
  previousPercentile: string;
  previousDate: string;
}

export interface EvaluationRecordItem {
  id: EvalCategoryId;
  shortTitle: string;
  fullTitle: string;
  evaluator: string;
  date: string;
  status: EvalStatus;
  linkedFileId?: number | null;
  results: EvalScoreRow[];
  strengths: string;
  needs: string;
  recommendations: string;
  limitations: string;
  summaryEligibility: string;
  summaryNeeds: string;
  summaryRecommendations: string;
  summaryLimitations: string;
  highlightKeywords: string[];
}

export type CoverageItemStatus = "completed" | "consider" | "discuss" | "gap" | "not_indicated";

export interface EvaluationCoverageRow {
  id: string;
  label: string;
  detail: string;
  status: CoverageItemStatus;
}

export interface Step4EvaluationsState {
  evaluations: EvaluationRecordItem[];
  coverage: EvaluationCoverageRow[];
  updatedAt?: string;
}

export const EVAL_INDICATOR_KEY: Array<{
  status: EvalStatus;
  lamp: "ready" | "processing" | "attention" | "missing" | "inactive";
  title: string;
  sub: string;
}> = [
  { status: "verified", lamp: "ready", title: "Verified", sub: "(Reviewed & Confirmed)" },
  { status: "in_review", lamp: "processing", title: "In Review", sub: "(Currently Analyzing)" },
  { status: "consider", lamp: "attention", title: "Consider", sub: "(Needs Discussion)" },
  { status: "gap", lamp: "missing", title: "Gap", sub: "(Not Evaluated)" },
  { status: "na", lamp: "inactive", title: "N/A", sub: "(Not Applicable)" },
];

export function mapEvalStatusToLamp(
  status: EvalStatus
): "ready" | "processing" | "attention" | "missing" | "inactive" {
  switch (status) {
    case "verified":
      return "ready";
    case "in_review":
      return "processing";
    case "consider":
      return "attention";
    case "gap":
      return "missing";
    default:
      return "inactive";
  }
}

export function classifyStandardScore(score: number | null): ScoreClassification {
  if (score === null || !Number.isFinite(score)) return "Average";
  if (score < 80) return "Below Average";
  if (score < 90) return "Low Average";
  if (score <= 110) return "Average";
  return "Above Average";
}

export function formatEvalDate(raw: string | null | undefined, fallback = "No recent evaluation"): string {
  if (!raw || !raw.trim()) return fallback;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw.trim();
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export function cycleCoverageStatus(curr: CoverageItemStatus): {
  status: CoverageItemStatus;
  detail: string;
} {
  switch (curr) {
    case "completed":
      return { status: "consider", detail: "Consider" };
    case "consider":
      return { status: "discuss", detail: "Discuss — No Eval" };
    case "discuss":
      return { status: "gap", detail: "Gap — Request Eval" };
    case "gap":
      return { status: "not_indicated", detail: "Not Indicated" };
    default:
      return { status: "completed", detail: "Completed" };
  }
}

function matchVaultEvalDoc(
  docs: PreparedStudentRecordsBundle["documents"],
  pattern: RegExp
) {
  return (
    docs.find(
      (d) =>
        (d.recordGroup === "school_evaluation" || d.recordGroup === "outside_evaluation") &&
        (pattern.test(d.fileName) || pattern.test(d.documentType))
    ) ??
    docs.find((d) => pattern.test(d.fileName) || pattern.test(d.documentType)) ??
    null
  );
}

/**
 * Hydrates Step 04 Evaluation Analysis state from saved session JSON, or initializes from
 * the student's live Vault evaluation documents + CRM eligibility/diagnosis fields.
 */
export function buildInitialStep4EvaluationsState(
  savedRaw: unknown,
  student:
    | {
        iepEligibility?: string | null;
        diagnosis?: string | null;
        medicalDiagnoses?: string | null;
        challenges?: string | null;
      }
    | undefined,
  bundle: PreparedStudentRecordsBundle | undefined
): Step4EvaluationsState {
  if (savedRaw && typeof savedRaw === "object") {
    const obj = savedRaw as Partial<Step4EvaluationsState>;
    if (Array.isArray(obj.evaluations) && obj.evaluations.length > 0) {
      return {
        evaluations: obj.evaluations,
        coverage:
          Array.isArray(obj.coverage) && obj.coverage.length > 0
            ? obj.coverage
            : buildDefaultCoverage(bundle),
        updatedAt: obj.updatedAt,
      };
    }
  }

  const docs = bundle?.documents ?? [];
  const psychDoc = matchVaultEvalDoc(docs, /psych|psychoed|eligib|wiat|wisc|woodcock|eval/i);
  const slpDoc = matchVaultEvalDoc(docs, /speech|slp|language|celf|artic/i);
  const otDoc = matchVaultEvalDoc(docs, /occupational|\bot\b|sensory|motor/i);
  const fbaDoc = matchVaultEvalDoc(docs, /fba|behavior|bip|basc|conners/i);
  const atDoc = matchVaultEvalDoc(docs, /assistive|\bat\b|aac|technology/i);
  const otherDoc = matchVaultEvalDoc(docs, /neuro|clinical|medical|pt|physical|audiolog|vision/i);

  const eligibilityText =
    student?.iepEligibility?.trim() ||
    student?.diagnosis?.trim() ||
    "Review eligibility documentation";
  const needsText =
    student?.challenges?.trim() || "Reading decoding, fluency, and written expression";

  const buildEmptyEval = (
    id: EvalCategoryId,
    shortTitle: string,
    fullTitle: string,
    doc: PreparedStudentRecordsBundle["documents"][number] | null,
    keywords: string[]
  ): EvaluationRecordItem => ({
    id,
    shortTitle,
    fullTitle,
    evaluator: doc ? `From ${doc.fileName.replace(/\.pdf$/i, "")}` : "Not on file",
    date: doc ? formatEvalDate(doc.documentDate, "On File") : "No recent evaluation",
    status: doc ? "in_review" : "na",
    linkedFileId: doc?.fileId ?? null,
    results: [],
    strengths: doc
      ? "Awaiting Station 04 analysis — click Auto-Prepare or Run Full Review."
      : "",
    needs: doc
      ? "Awaiting Station 04 analysis — click Auto-Prepare or Run Full Review."
      : "",
    recommendations: doc
      ? "Awaiting Station 04 analysis — click Auto-Prepare or Run Full Review."
      : "",
    limitations: doc
      ? "Awaiting Station 04 analysis."
      : `No ${shortTitle} evaluation currently uploaded in student vault.`,
    summaryEligibility: doc ? eligibilityText : "Not on file",
    summaryNeeds: doc ? "Pending analysis" : "None uploaded",
    summaryRecommendations: doc ? "Pending analysis" : "None",
    summaryLimitations: doc ? "Pending analysis" : "No report on file",
    highlightKeywords: keywords,
  });

  const evaluations: EvaluationRecordItem[] = [
    buildEmptyEval("psychoeducational", "Psychoeducational", "Psychoeducational Evaluation", psychDoc, [
      "reading",
      "decoding",
      "fluency",
      "comprehension",
      "written",
      "standard score",
      "percentile",
    ]),
    buildEmptyEval("speech_language", "Speech & Language", "Speech & Language Evaluation", slpDoc, [
      "speech",
      "language",
      "receptive",
      "expressive",
      "pragmatic",
      "articulation",
    ]),
    buildEmptyEval("occupational_therapy", "Occupational Therapy", "Occupational Therapy Evaluation", otDoc, [
      "occupational",
      "sensory",
      "motor",
      "handwriting",
      "visual-motor",
      "regulation",
    ]),
    buildEmptyEval("functional_behavior", "Functional Behavior", "Functional Behavior Assessment (FBA)", fbaDoc, [
      "behavior",
      "fba",
      "bip",
      "antecedent",
      "consequence",
      "regulation",
    ]),
    buildEmptyEval("assistive_technology", "Assistive Technology", "Assistive Technology Evaluation", atDoc, [
      "assistive",
      "technology",
      "speech-to-text",
      "audiobook",
      "keyboard",
      "aac",
    ]),
    buildEmptyEval("other_clinical", "Other / Clinical", "Outside / Clinical Evaluation", otherDoc, [
      "neuropsych",
      "clinical",
      "diagnosis",
      "recommendation",
      "iee",
      "medical",
    ]),
  ];

  return {
    evaluations,
    coverage: buildDefaultCoverage(bundle),
  };
}

function buildDefaultCoverage(
  bundle: PreparedStudentRecordsBundle | undefined
): EvaluationCoverageRow[] {
  const docs = bundle?.documents ?? [];
  const hasPsych = Boolean(matchVaultEvalDoc(docs, /psych|psychoed|eligib|wiat|wisc|eval/i));
  const hasSlp = Boolean(matchVaultEvalDoc(docs, /speech|slp|language/i));
  const hasFba = Boolean(matchVaultEvalDoc(docs, /fba|behavior|bip/i));
  const hasOt = Boolean(matchVaultEvalDoc(docs, /occupational|\bot\b|motor/i));
  const hasPt = Boolean(matchVaultEvalDoc(docs, /physical therapy|\bpt\b|gross motor/i));
  const hasSensory = Boolean(matchVaultEvalDoc(docs, /sensory/i));

  return [
    {
      id: "cov-cog",
      label: "Cognitive / Academic",
      detail: hasPsych ? "Completed" : "Consider",
      status: hasPsych ? "completed" : "consider",
    },
    {
      id: "cov-slp",
      label: "Speech & Language",
      detail: hasSlp ? "Completed" : "Consider",
      status: hasSlp ? "completed" : "consider",
    },
    {
      id: "cov-beh",
      label: "Behavior",
      detail: hasFba ? "Completed" : "Consider",
      status: hasFba ? "completed" : "consider",
    },
    {
      id: "cov-ot",
      label: "Occupational Therapy",
      detail: hasOt ? "Completed" : "Consider",
      status: hasOt ? "completed" : "consider",
    },
    {
      id: "cov-pt",
      label: "Physical Therapy",
      detail: hasPt ? "Completed" : "Not Indicated",
      status: hasPt ? "completed" : "not_indicated",
    },
    {
      id: "cov-sen",
      label: "Sensory",
      detail: hasSensory ? "Completed" : "Discuss — No OT Eval",
      status: hasSensory ? "completed" : "discuss",
    },
  ];
}
