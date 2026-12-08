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

  const evaluations: EvaluationRecordItem[] = [
    {
      id: "psychoeducational",
      shortTitle: "Psychoeducational",
      fullTitle: "Psychoeducational Evaluation",
      evaluator: psychDoc ? `From ${psychDoc.fileName.replace(/\.pdf$/i, "")}` : "School Psychologist / Evaluator",
      date: psychDoc ? formatEvalDate(psychDoc.documentDate, "On File") : "No recent evaluation",
      status: psychDoc ? "verified" : "in_review",
      linkedFileId: psychDoc?.fileId ?? null,
      results: [
        {
          id: "psych-1",
          area: "Reading (Composite)",
          standardScore: 78,
          percentile: "7th",
          classification: "Below Average",
          previousScore: 82,
          previousPercentile: "12th",
          previousDate: "Prior Evaluation",
        },
        {
          id: "psych-2",
          area: "Reading Fluency",
          standardScore: 76,
          percentile: "5th",
          classification: "Below Average",
          previousScore: 79,
          previousPercentile: "8th",
          previousDate: "Prior Evaluation",
        },
        {
          id: "psych-3",
          area: "Reading Comprehension",
          standardScore: 80,
          percentile: "9th",
          classification: "Low Average",
          previousScore: 83,
          previousPercentile: "13th",
          previousDate: "Prior Evaluation",
        },
        {
          id: "psych-4",
          area: "Written Expression",
          standardScore: 83,
          percentile: "13th",
          classification: "Low Average",
          previousScore: 85,
          previousPercentile: "16th",
          previousDate: "Prior Evaluation",
        },
        {
          id: "psych-5",
          area: "Math Problem Solving",
          standardScore: 92,
          percentile: "30th",
          classification: "Average",
          previousScore: 90,
          previousPercentile: "25th",
          previousDate: "Prior Evaluation",
        },
      ],
      strengths: "Strong oral reasoning, conceptual problem-solving, and engagement with visual supports.",
      needs: needsText,
      recommendations: "Structured literacy (Orton-Gillingham), extended time, read-aloud accommodations, and bi-weekly progress monitoring.",
      limitations: "Confirm whether all areas of suspected disability were comprehensively assessed.",
      summaryEligibility: eligibilityText,
      summaryNeeds: needsText,
      summaryRecommendations: "Structured literacy, accommodations, progress monitoring",
      summaryLimitations: "Verify no testing gaps or outdated norms",
      highlightKeywords: ["reading", "decoding", "fluency", "comprehension", "written", "standard score", "percentile"],
    },
    {
      id: "speech_language",
      shortTitle: "Speech & Language",
      fullTitle: "Speech & Language Evaluation",
      evaluator: slpDoc ? `From ${slpDoc.fileName.replace(/\.pdf$/i, "")}` : "Speech-Language Pathologist",
      date: slpDoc ? formatEvalDate(slpDoc.documentDate, "On File") : "No recent evaluation",
      status: slpDoc ? "in_review" : "consider",
      linkedFileId: slpDoc?.fileId ?? null,
      results: [
        {
          id: "slp-1",
          area: "Receptive Language",
          standardScore: 84,
          percentile: "14th",
          classification: "Low Average",
          previousScore: 86,
          previousPercentile: "18th",
          previousDate: "Prior Evaluation",
        },
        {
          id: "slp-2",
          area: "Expressive Language",
          standardScore: 79,
          percentile: "8th",
          classification: "Below Average",
          previousScore: 82,
          previousPercentile: "12th",
          previousDate: "Prior Evaluation",
        },
        {
          id: "slp-3",
          area: "Pragmatic / Social Language",
          standardScore: 81,
          percentile: "10th",
          classification: "Low Average",
          previousScore: 81,
          previousPercentile: "10th",
          previousDate: "Prior Evaluation",
        },
      ],
      strengths: "Motivated communicator in 1:1 structured settings.",
      needs: "Expressive formulation, multi-step auditory directions, and pragmatic turn-taking.",
      recommendations: "Direct in-person speech-language therapy minutes and visual direction supports in class.",
      limitations: slpDoc ? "Review testing environment and pragmatics observation." : "No recent SLP evaluation found in vault.",
      summaryEligibility: "Speech-Language Impairment / Related Service",
      summaryNeeds: "Expressive & pragmatic language supports",
      summaryRecommendations: "Direct SLP minutes + classroom visual cues",
      summaryLimitations: slpDoc ? "Check norm currency" : "Evaluation not yet uploaded",
      highlightKeywords: ["speech", "language", "receptive", "expressive", "pragmatic", "articulation"],
    },
    {
      id: "occupational_therapy",
      shortTitle: "Occupational Therapy",
      fullTitle: "Occupational Therapy Evaluation",
      evaluator: otDoc ? `From ${otDoc.fileName.replace(/\.pdf$/i, "")}` : "Occupational Therapist",
      date: otDoc ? formatEvalDate(otDoc.documentDate, "On File") : "No recent evaluation",
      status: otDoc ? "verified" : "consider",
      linkedFileId: otDoc?.fileId ?? null,
      results: [
        {
          id: "ot-1",
          area: "Visual-Motor Integration",
          standardScore: 82,
          percentile: "12th",
          classification: "Low Average",
          previousScore: 84,
          previousPercentile: "14th",
          previousDate: "Prior Evaluation",
        },
        {
          id: "ot-2",
          area: "Fine Motor Precision",
          standardScore: 85,
          percentile: "16th",
          classification: "Low Average",
          previousScore: 83,
          previousPercentile: "13th",
          previousDate: "Prior Evaluation",
        },
      ],
      strengths: "Responds positively to structured sensory breaks and keyboarding tools.",
      needs: "Handwriting stamina, fine-motor fatigue, and sensory regulation during noisy transitions.",
      recommendations: "Sensory diet/accommodations, graphic organizers, and typing/speech-to-text access.",
      limitations: otDoc ? "Confirm sensory profile rating scales were completed by both parent and teacher." : "Consider requesting an OT / Sensory evaluation if handwriting or sensory needs impact access.",
      summaryEligibility: "Related Service — Occupational Therapy",
      summaryNeeds: "Visual-motor & sensory regulation",
      summaryRecommendations: "Sensory tools, keyboarding, reduced copying",
      summaryLimitations: otDoc ? "Verify parent sensory profile included" : "No OT eval on file",
      highlightKeywords: ["occupational", "sensory", "motor", "handwriting", "visual-motor", "regulation"],
    },
    {
      id: "functional_behavior",
      shortTitle: "Functional Behavior",
      fullTitle: "Functional Behavior Assessment (FBA)",
      evaluator: fbaDoc ? `From ${fbaDoc.fileName.replace(/\.pdf$/i, "")}` : "BCBA / Behavior Specialist",
      date: fbaDoc ? formatEvalDate(fbaDoc.documentDate, "On File") : "No recent evaluation",
      status: fbaDoc ? "consider" : "gap",
      linkedFileId: fbaDoc?.fileId ?? null,
      results: [
        {
          id: "fba-1",
          area: "Executive / Behavioral Regulation",
          standardScore: 77,
          percentile: "6th",
          classification: "Below Average",
          previousScore: 80,
          previousPercentile: "9th",
          previousDate: "Prior Evaluation",
        },
      ],
      strengths: "De-escalates effectively with trusted adult check-ins and predictable visual schedules.",
      needs: "Antecedent supports for task frustration and transition warnings.",
      recommendations: "Data-driven Behavior Intervention Plan (BIP) with positive replacement behaviors and fidelity tracking.",
      limitations: fbaDoc ? "Check ABC observation frequency across multiple instructional blocks." : "No FBA on file — request FBA if behavior impedes learning.",
      summaryEligibility: "Special Factors — Behavior (IDEA §300.324)",
      summaryNeeds: "Proactive behavioral & transition supports",
      summaryRecommendations: "FBA-informed BIP + staff fidelity checks",
      summaryLimitations: fbaDoc ? "Review ABC data sufficiency" : "FBA not yet conducted",
      highlightKeywords: ["behavior", "fba", "bip", "antecedent", "consequence", "regulation", "attention"],
    },
    {
      id: "assistive_technology",
      shortTitle: "Assistive Technology",
      fullTitle: "Assistive Technology Evaluation",
      evaluator: atDoc ? `From ${atDoc.fileName.replace(/\.pdf$/i, "")}` : "AT Specialist",
      date: atDoc ? formatEvalDate(atDoc.documentDate, "On File") : "No recent evaluation",
      status: atDoc ? "verified" : "consider",
      linkedFileId: atDoc?.fileId ?? null,
      results: [
        {
          id: "at-1",
          area: "AT Access & Independence",
          standardScore: 88,
          percentile: "21st",
          classification: "Low Average",
          previousScore: 82,
          previousPercentile: "12th",
          previousDate: "Prior Evaluation",
        },
      ],
      strengths: "Quickly adopts digital audiobooks and speech-to-text drafting tools.",
      needs: "Consistent access to text-to-speech, word prediction, and digital note-taking across classes.",
      recommendations: "Include explicit AT device/service trial and home-school carryover inside the IEP.",
      limitations: atDoc ? "Verify AT consideration was documented on IEP Special Factors page." : "Consider formal SETT framework AT evaluation.",
      summaryEligibility: "Special Factors — Assistive Technology",
      summaryNeeds: "Text-to-speech & speech-to-text access",
      summaryRecommendations: "Explicit IEP AT tools + staff training",
      summaryLimitations: atDoc ? "Confirm home carryover" : "AT assessment not yet documented",
      highlightKeywords: ["assistive", "technology", "speech-to-text", "audiobook", "keyboard", "aac"],
    },
    {
      id: "other_clinical",
      shortTitle: "Other / Clinical",
      fullTitle: "Outside / Clinical Evaluation",
      evaluator: otherDoc ? `From ${otherDoc.fileName.replace(/\.pdf$/i, "")}` : "Outside Clinician / Specialist",
      date: otherDoc ? formatEvalDate(otherDoc.documentDate, "On File") : "No recent evaluation",
      status: otherDoc ? "in_review" : "na",
      linkedFileId: otherDoc?.fileId ?? null,
      results: [
        {
          id: "oth-1",
          area: "Clinical / Neuropsychological Domain",
          standardScore: null,
          percentile: "—",
          classification: "Average",
          previousScore: null,
          previousPercentile: "—",
          previousDate: "Prior Evaluation",
        },
      ],
      strengths: "Enter key clinical strengths reported by outside providers.",
      needs: student?.medicalDiagnoses?.trim() || "Document outside medical or IEE findings here.",
      recommendations: "Ensure IEP team formally considers all Independent Educational Evaluation (IEE) & clinical recommendations under 34 C.F.R. §300.502.",
      limitations: otherDoc ? "Verify district documented formal consideration in PWN." : "No outside or clinical evaluation uploaded yet.",
      summaryEligibility: student?.medicalDiagnoses?.trim() || "Outside / IEE Consideration",
      summaryNeeds: "Cross-check clinical diagnoses vs. school IEP",
      summaryRecommendations: "Document formal IEP team consideration",
      summaryLimitations: otherDoc ? "Confirm PWN records consideration" : "No outside report uploaded",
      highlightKeywords: ["neuropsych", "clinical", "diagnosis", "recommendation", "iee", "medical"],
    },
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
