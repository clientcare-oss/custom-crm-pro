/**
 * Waypoint Concern Question Bank Matcher & Record-Grounded Concern Investigator
 *
 * Uses the 270-example Waypoint Question Bank ONLY for candidate framing,
 * possible interpretations, advocacy question wording, and suggested places to look.
 *
 * ALL findings, partial answers, conflicting accounts, and gaps are derived
 * EXCLUSIVELY from the individual student's own records with exact source citations.
 */
import {
  WAYPOINT_QUESTION_BANK,
  type QuestionBankArea,
  type QuestionBankEntry,
} from "./concernQuestionBankData";
import type { RreNormalizedSourceDoc } from "./types";

export { QUESTION_BANK_AREAS, WAYPOINT_QUESTION_BANK } from "./concernQuestionBankData";
export type { QuestionBankArea, QuestionBankEntry } from "./concernQuestionBankData";

export type ConcernEvidenceStatus =
  | "answered"
  | "partial"
  | "conflicting"
  | "missing_evidence"
  | "unanswered";

export interface QuestionBankMatch {
  bankId: string;
  area: QuestionBankArea;
  score: number;
  parentWording: string;
  whatThisMayMean: string;
  advocacyQuestion: string;
  whatToCheck: string;
  /** Always true — bank items are investigation prompts, NEVER findings. */
  isCandidatePromptOnly: true;
}

export interface ConcernCroftyProposal {
  attributedTo: "crofty_proposal";
  primaryReading: string;
  alternateReadings: string[];
  ambiguityFlag: boolean;
  ambiguityQuestion: string;
  advocacyQuestions: Array<{
    questionKey: string;
    questionText: string;
    whatEvidenceAnswersIt: string;
    whereToLook: string;
    candidateBankId: string | null;
  }>;
  whatEvidenceWouldAnswerIt: string;
  whereToLook: string[];
  questionBankMatches: QuestionBankMatch[];
}

export interface ConcernEvidenceCitation {
  fileId: number | null;
  fileName: string;
  documentVersion: string;
  pageNumber: number | null;
  sectionLabel: string;
  locator: string;
  recordGroup: string;
  excerpt: string;
  perspective: "student_record" | "evaluation" | "iep_planned" | "implementation_log" | "parent_account" | "school_response";
}

export interface ConcernRecordInvestigation {
  concernId: number;
  concernCode: string;
  evidenceStatus: ConcernEvidenceStatus;
  whatWeChecked: string;
  plannedSupportSummary: string;
  documentedDeliverySummary: string;
  whatRecordsShow: string;
  whatRemainsUnknown: string;
  conflictingAccounts: Array<{
    side: string;
    summary: string;
    locator: string;
  }>;
  smallestUsefulRequest: string;
  proposedBlueprintQuestion: string;
  proposedWrittenRequest: string;
  citations: ConcernEvidenceCitation[];
  evaluationFindings: Array<{
    summary: string;
    testingConditionsOrLimits: string;
    locator: string;
    fileId: number | null;
    pageNumber: number | null;
  }>;
  iepFindings: Array<{
    section: string;
    plannedSupport: string;
    documentedDelivery: string;
    locator: string;
    fileId: number | null;
    pageNumber: number | null;
  }>;
  analyzedDocumentIds: number[];
}

const STOP_WORDS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "have", "has", "been",
  "are", "was", "were", "not", "but", "into", "about", "during", "after",
  "before", "they", "them", "their", "then", "than", "when", "what", "which",
  "where", "who", "how", "does", "did", "can", "could", "would", "should",
  "will", "just", "very", "really", "always", "every", "some", "more", "most",
  "him", "her", "his", "she", "our", "out", "all", "get", "got", "one", "two",
]);

const CONCEPT_SYNONYMS: Array<{ pattern: RegExp; tags: string[] }> = [
  {
    pattern: /\b(sit\s+beside|sitting\s+beside|sit\s+with|hover|whole\s+time|next\s+to\s+him|next\s+to\s+her|aide|paraprofessional|prompt|prompts|prompting|adult\s+help|reminders|constant\s+reminders)\b/i,
    tags: ["adult_help", "prompting", "independence", "finishes", "aide"],
  },
  {
    pattern: /\b(start|starting|begin|beginning|get\s+going|gets?\s+started|first\s+step|initiate|initiation|takes?\s+off|stares?\s+at\s+the\s+blank)\b/i,
    tags: ["task_initiation", "starting", "first_cue", "independence"],
  },
  {
    pattern: /\b(finish|finishes|finished|complete|completes|completed|completion|passing\s+grade|straight\s+a|honor\s+roll|redo)\b/i,
    tags: ["completion", "finishes", "hidden_support", "independence"],
  },
  {
    pattern: /\b(keep\s+going|stay\s+with|walks?\s+away|steps?\s+back|sits?\s+there|stops?\s+after|loses?\s+focus|off\s+track)\b/i,
    tags: ["sustaining", "adult_help", "attention", "independence"],
  },
  {
    pattern: /\b(homework|evening|night|turned\s+in|backpack|missing\s+work|zeros)\b/i,
    tags: ["homework", "hidden_support", "organization", "submission"],
  },
  {
    pattern: /\b(read|reading|dyslexia|phonics|decoding|fluency|comprehension|retell|passage|sound)\b/i,
    tags: ["reading", "fluency", "comprehension"],
  },
  {
    pattern: /\b(writ|writing|essay|paragraph|handwriting|spelling|speech-to-text|dictat)\b/i,
    tags: ["writing", "spelling", "written_expression"],
  },
  {
    pattern: /\b(math|word\s+problem|calculation|fraction|number\s+line|calculator|math\s+fact)\b/i,
    tags: ["math", "calculation"],
  },
  {
    pattern: /\b(speech|language|talker|aac|device|stutter|nods|literally|interpreter)\b/i,
    tags: ["speech", "language", "aac"],
  },
  {
    pattern: /\b(sensory|noise|headphones|lunchroom|lights|transition|break|quiet\s+space|chews)\b/i,
    tags: ["sensory", "transitions"],
  },
  {
    pattern: /\b(anxi|cries|stomach|nurse|shuts?\s+down|absent|attendance|car|erases)\b/i,
    tags: ["anxiety", "regulation", "attendance"],
  },
  {
    pattern: /\b(refus|head\s+down|behavior|bip|fba|hits|sticker|suspend|elop|leaves\s+the\s+room|restraint|held|bully|sent\s+home)\b/i,
    tags: ["behavior", "discipline", "safety"],
  },
  {
    pattern: /\b(service|minutes|missed\s+services|vacant|substitute|sub\s+days|small\s+group|as\s+needed|504)\b/i,
    tags: ["services", "implementation"],
  },
  {
    pattern: /\b(eval|evaluation|tested\s+average|outside\s+evaluation|scores|wait\s+and\s+see|diagnosis)\b/i,
    tags: ["evaluation"],
  },
  {
    pattern: /\b(goal|baseline|progress|eighty\s+percent|80%|met|regression|after\s+breaks)\b/i,
    tags: ["goals", "progress"],
  },
  {
    pattern: /\b(bus|transportation|field\s+trip|breakfast|after-school|tutoring)\b/i,
    tags: ["transportation", "activities"],
  },
];

function normalizeForMatch(text: string): string {
  return String(text || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[’'`"]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenize(text: string): string[] {
  return normalizeForMatch(text)
    .split(" ")
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
}

function extractConceptTags(text: string): Set<string> {
  const tags = new Set<string>();
  for (const rule of CONCEPT_SYNONYMS) {
    if (rule.pattern.test(text)) {
      for (const t of rule.tags) tags.add(t);
    }
  }
  return tags;
}

/**
 * Matches parent words + optional context against the 270-example Waypoint Question Bank.
 * Returns ranked candidate prompts ONLY (never student findings).
 */
export function matchQuestionBankCandidates(
  parentWords: string,
  contextText = "",
  limit = 3
): QuestionBankMatch[] {
  const combined = `${parentWords} ${contextText}`.trim();
  const normQuery = normalizeForMatch(parentWords);
  const queryTokens = new Set(tokenize(combined));
  const queryTags = extractConceptTags(combined);

  const scored: Array<{ entry: QuestionBankEntry; score: number }> = [];

  for (const entry of WAYPOINT_QUESTION_BANK) {
    const entryWordingNorm = normalizeForMatch(entry.parentWording);
    const entryAll = `${entry.area} ${entry.parentWording} ${entry.whatThisMayMean} ${entry.advocacyQuestion} ${entry.whatToCheck}`;
    const entryTokens = tokenize(entryAll);
    const entryWordingTokens = tokenize(entry.parentWording);
    const entryTags = extractConceptTags(entryAll);

    let score = 0;

    // Exact or near-exact wording overlap (highest signal)
    if (normQuery.length >= 10 && (entryWordingNorm.includes(normQuery) || normQuery.includes(entryWordingNorm))) {
      score += 40;
    }

    // Wording token overlap
    for (const tok of entryWordingTokens) {
      if (queryTokens.has(tok)) score += 4.5;
    }

    // Full entry token overlap
    const seen = new Set<string>();
    for (const tok of entryTokens) {
      if (seen.has(tok)) continue;
      seen.add(tok);
      if (queryTokens.has(tok)) score += 1.5;
    }

    // Concept tag alignment
    for (const tag of Array.from(queryTags)) {
      if (entryTags.has(tag)) score += 6;
    }

    // Specific boost for task-initiation vs adult-prompting nuance
    if (
      /\b(start|starting|once\s+(?:he|she|they)\s+starts?|get\s+(?:him|her|them)\s+going|first\s+step)\b/i.test(parentWords) &&
      /\b(start|starting|get\s+her\s+going|first\s+step|first\s+cue)\b/i.test(entryAll)
    ) {
      score += 18;
    }
    if (
      /\b(sit\s+beside|sitting\s+beside|whole\s+time)\b/i.test(parentWords) &&
      /\b(sit\s+beside|whole\s+time|prompts?\s+marked)\b/i.test(entryAll)
    ) {
      score += 22;
    }

    if (score > 0) {
      scored.push({ entry, score });
    }
  }

  scored.sort((a, b) => b.score - a.score);

  const top = scored.slice(0, Math.max(1, limit));
  if (top.length === 0) {
    // Fallback to general family communication / goals prompt without fabricating
    const fallback = WAYPOINT_QUESTION_BANK[249]; // "What specific question or action does the parent want the team to address..."
    return [
      {
        bankId: fallback.id,
        area: fallback.area,
        score: 1,
        parentWording: fallback.parentWording,
        whatThisMayMean: fallback.whatThisMayMean,
        advocacyQuestion: fallback.advocacyQuestion,
        whatToCheck: fallback.whatToCheck,
        isCandidatePromptOnly: true,
      },
    ];
  }

  return top.map(({ entry, score }) => ({
    bankId: entry.id,
    area: entry.area,
    score: Math.round(score * 10) / 10,
    parentWording: entry.parentWording,
    whatThisMayMean: entry.whatThisMayMean,
    advocacyQuestion: entry.advocacyQuestion,
    whatToCheck: entry.whatToCheck,
    isCandidatePromptOnly: true,
  }));
}

/**
 * Generates Crofty's editable, separately-attributed proposed interpretation,
 * plausible alternate readings, ambiguity prompt, and targeted investigation plan
 * from the parent's original words + 270-example Question Bank candidates.
 */
export function proposeCroftyConcernFraming(params: {
  parentWords: string;
  studentFirstName?: string;
  contextNotes?: string;
}): ConcernCroftyProposal {
  const words = String(params.parentWords || "").trim();
  const matches = matchQuestionBankCandidates(words, params.contextNotes || "", 3);
  const primary = matches[0];
  const isPromptingOrSittingBeside =
    /\b(sit\s+beside|sitting\s+beside|sit\s+with|whole\s+time|prompt|aide|adult\s+help|reminders)\b/i.test(
      words
    ) && /\b(finish|complete|work|homework|do\s+it|done)\b/i.test(words);
  const isTaskInitiationExplicit =
    /\b(starting\s+is\s+the\s+hard\s+part|once\s+(?:he|she|they)\s+starts?|hard\s+to\s+start|getting\s+started|task\s+initiation|first\s+step|first\s+cue)\b/i.test(
      words
    );

  if (isTaskInitiationExplicit) {
    const startBank =
      WAYPOINT_QUESTION_BANK.find((e) => e.id === "qb-002") || primary;
    return {
      attributedTo: "crofty_proposal",
      primaryReading:
        "Starting the task (task initiation) is the primary sticking point; once started, the student can follow through to completion.",
      alternateReadings: [
        "Whether specific first-step cues or written/visual starters reduce start latency.",
        "Whether independent starting varies by subject, setting, or direction format.",
      ],
      ambiguityFlag: false,
      ambiguityQuestion:
        "Would you like us to ask the team to track how long it takes to start after directions and which first cue helps begin?",
      advocacyQuestions: [
        {
          questionKey: "q-task-initiation",
          questionText:
            "During independent work, how long does the student take to start after directions end, and which first cue, if any, helps them begin?",
          whatEvidenceAnswersIt:
            "Independent work logs recording elapsed time from directions to first step (start latency) and exact first cue used.",
          whereToLook: startBank.whatToCheck,
          candidateBankId: "id" in startBank ? startBank.id : startBank.bankId,
        },
      ],
      whatEvidenceWouldAnswerIt:
        "Timed start-latency notes and first-cue logs during independent classroom tasks (distinguishing starting from completing).",
      whereToLook: [
        "Independent work start-time and first-cue logs",
        "Classroom observation notes",
        "Current IEP present levels, goals, and accommodations for task initiation",
        "Psychoeducational / executive-functioning evaluation observations",
      ],
      questionBankMatches: matches,
    };
  }

  if (isPromptingOrSittingBeside) {
    const q1 = WAYPOINT_QUESTION_BANK.find((e) => e.id === "qb-001") || primary;
    const q2 = WAYPOINT_QUESTION_BANK.find((e) => e.id === "qb-002") || matches[1] || primary;
    const q3 = WAYPOINT_QUESTION_BANK.find((e) => e.id === "qb-003") || matches[2] || primary;

    return {
      attributedTo: "crofty_proposal",
      primaryReading:
        "Work completion may depend on substantial adult proximity or prompting — it is unclear how much help is needed to get started vs. keep going.",
      alternateReadings: [
        "Getting started (task initiation) may be the primary sticking point, after which the student finishes independently.",
        "Staying engaged once an adult steps back (sustained independent persistence) may require ongoing check-ins or prompts.",
      ],
      ambiguityFlag: true,
      ambiguityQuestion:
        "Would you like us to ask about getting started, staying with it, or both?",
      advocacyQuestions: [
        {
          questionKey: "q-prompting-level",
          questionText:
            "Which steps are completed independently, and how many adult prompts of what kind are needed to start and finish?",
          whatEvidenceAnswersIt:
            "Classroom work logs or assignments with adult prompt counts, prompt types (verbal, gestural, proximity), and independent steps marked.",
          whereToLook: q1.whatToCheck,
          candidateBankId: "id" in q1 ? q1.id : q1.bankId,
        },
        {
          questionKey: "q-start-vs-sustain",
          questionText:
            "Does the student need a first cue to start after directions, ongoing adult presence to stay with the task, or both?",
          whatEvidenceAnswersIt:
            "Start-time / first-cue notes paired with aide-proximity or check-in observations during independent work.",
          whereToLook: `${q2.whatToCheck} ${q3.whatToCheck}`,
          candidateBankId: "id" in q2 ? q2.id : q2.bankId,
        },
      ],
      whatEvidenceWouldAnswerIt:
        "Classroom assignments or work logs that explicitly record adult prompting level, start-up cues, and independent vs. assisted steps (not completion counts alone).",
      whereToLook: [
        "Teacher work completion & prompting logs",
        "Classroom observation notes & aide proximity data",
        "Current IEP PLAAFP, annual goals, accommodations, and progress reports",
        "Evaluation observations of independent vs. prompted performance",
      ],
      questionBankMatches: matches,
    };
  }

  // General case: driven by top Question Bank candidate matches + ambiguity check when multiple distinct areas/readings match
  const distinctAlts = matches
    .slice(1)
    .filter((m) => m.whatThisMayMean.toLowerCase() !== primary.whatThisMayMean.toLowerCase())
    .map((m) => m.whatThisMayMean);

  const hasMultipleReadings = distinctAlts.length > 0 && (matches[1]?.score ?? 0) >= primary.score * 0.55;

  const advocacyQuestions = [
    {
      questionKey: `q-${primary.bankId}`,
      questionText: primary.advocacyQuestion,
      whatEvidenceAnswersIt: `Student-specific records directly addressing: ${primary.whatThisMayMean}`,
      whereToLook: primary.whatToCheck,
      candidateBankId: primary.bankId,
    },
    ...(hasMultipleReadings && matches[1]
      ? [
          {
            questionKey: `q-${matches[1].bankId}`,
            questionText: matches[1].advocacyQuestion,
            whatEvidenceAnswersIt: `Student-specific records addressing: ${matches[1].whatThisMayMean}`,
            whereToLook: matches[1].whatToCheck,
            candidateBankId: matches[1].bankId,
          },
        ]
      : []),
  ];

  return {
    attributedTo: "crofty_proposal",
    primaryReading: primary.whatThisMayMean,
    alternateReadings: distinctAlts,
    ambiguityFlag: hasMultipleReadings,
    ambiguityQuestion: hasMultipleReadings
      ? `Did I understand what you want answered — is the main priority ${primary.whatThisMayMean.replace(/\.$/, "").toLowerCase()}, or ${distinctAlts[0].replace(/\.$/, "").toLowerCase()}?`
      : `Did I understand what you want answered: ${primary.advocacyQuestion}`,
    advocacyQuestions,
    whatEvidenceWouldAnswerIt: primary.whatToCheck,
    whereToLook: Array.from(
      new Set([
        primary.whatToCheck,
        ...matches.slice(1).map((m) => m.whatToCheck),
        "Current IEP present levels, goals, services, accommodations, and progress data",
      ])
    ),
    questionBankMatches: matches,
  };
}

/** Formats an exact stable document/page citation locator. */
export function formatDocLocator(doc: RreNormalizedSourceDoc, pageNumber: number, section?: string): string {
  const versionTag = doc.documentDate ? `date ${doc.documentDate}` : `file #${doc.fileId}`;
  const sec = section ? `, ${section}` : "";
  return `${doc.fileName} (${versionTag}, p. ${pageNumber}${sec})`;
}

/** Detects whether text reports completion / passing grades WITHOUT documenting prompting/adult help details. */
function analyzeCompletionVsPromptingInDoc(
  doc: RreNormalizedSourceDoc
): {
  hasCompletionSignal: boolean;
  hasPromptingDetail: boolean;
  claimsIndependentNoPrompts: boolean;
  claimsHeavyPrompting: boolean;
  hasStartLatencyOrFirstCueData: boolean;
  bestPageNumber: number;
  bestExcerpt: string;
} {
  let hasCompletionSignal = false;
  let hasPromptingDetail = false;
  let claimsIndependentNoPrompts = false;
  let claimsHeavyPrompting = false;
  let hasStartLatencyOrFirstCueData = false;
  let bestPageNumber = 1;
  let bestExcerpt = "";

  const completionRe =
    /\b(complet(?:ed|ion|es)|finished|turned\s+in|\d+\s*(?:\/|of)\s*\d+\s*(?:assignments?|tasks?|worksheets?|items?)|100%|passing\s+grade|grade\s*[:\-]?\s*[AB]|work\s+log|assignment\s+log)\b/i;
  const promptingDetailRe =
    /\b(\d+\s*(?:verbal|visual|gestural|physical|adult)?\s*prompts?|prompt(?:ing|ed)\s+(?:level|count|frequency|type)|minimal\s+prompts?|moderate\s+prompts?|maximum\s+prompts?|hand-over-hand|1:1\s+adult\s+(?:support|prompting|proximity)|independent\s+with\s+\d+|without\s+(?:any\s+)?(?:adult\s+)?prompts?|no\s+(?:adult\s+)?prompts?\s+(?:needed|required|used)|independently\s+without\s+assistance)\b/i;
  const independentClaimRe =
    /\b(without\s+(?:any\s+)?(?:adult\s+)?(?:prompts?|prompting|assistance|help)|zero\s+prompts?|0\s+prompts?|100%\s+independent|completes?\s+(?:all\s+)?work\s+independently|starts?\s+(?:tasks?|work)\s+independently\s+within)\b/i;
  const heavyPromptClaimRe =
    /\b(requires?\s+(?:constant|frequent|continuous|1:1|hand-over-hand|repeated)\s+(?:adult\s+)?(?:prompts?|prompting|redirection|proximity|support)|unable\s+to\s+(?:start|initiate|begin)\s+without|took\s+\d+\s+minutes?\s+to\s+start|needed\s+\d+\s+prompts?\s+to\s+(?:start|begin|finish))\b/i;
  const startLatencyRe =
    /\b(start\s+latency|minutes?\s+to\s+start|seconds?\s+to\s+start|first\s+cue|initiation\s+cue|time\s+to\s+initiate|elapsed\s+time\s+before\s+starting)\b/i;

  for (const page of doc.pages) {
    const txt = page.text || "";
    const compMatch = completionRe.exec(txt);
    const promptMatch = promptingDetailRe.exec(txt);
    if (compMatch) {
      hasCompletionSignal = true;
      if (!bestExcerpt) {
        bestPageNumber = page.pageNumber;
        const start = Math.max(0, compMatch.index - 45);
        const end = Math.min(txt.length, compMatch.index + 180);
        bestExcerpt = txt.slice(start, end).replace(/\s+/g, " ").trim();
      }
    }
    if (promptMatch) {
      hasPromptingDetail = true;
      bestPageNumber = page.pageNumber;
      const start = Math.max(0, promptMatch.index - 45);
      const end = Math.min(txt.length, promptMatch.index + 180);
      bestExcerpt = txt.slice(start, end).replace(/\s+/g, " ").trim();
    }
    if (independentClaimRe.test(txt)) claimsIndependentNoPrompts = true;
    if (heavyPromptClaimRe.test(txt)) claimsHeavyPrompting = true;
    if (startLatencyRe.test(txt)) hasStartLatencyOrFirstCueData = true;
  }

  return {
    hasCompletionSignal,
    hasPromptingDetail,
    claimsIndependentNoPrompts,
    claimsHeavyPrompting,
    hasStartLatencyOrFirstCueData,
    bestPageNumber,
    bestExcerpt,
  };
}

/**
 * Investigates ONE specific parent concern across ALL student-scoped records (Evaluations,
 * Current/Prior IEPs, Progress Reports, School Logs, Observations) so the concern actively
 * changes what the engine checks across Stations 04, 05, 06, 07, 08, and 09.
 */
export function investigateConcernAgainstStudentRecords(params: {
  concernId: number;
  concernCode: string;
  studentContactId: number;
  studentFirstName: string;
  originalWords: string;
  advocacyQuestion: string;
  parentCorrection?: string | null;
  croftyProposal: ConcernCroftyProposal;
  docs: RreNormalizedSourceDoc[];
}): ConcernRecordInvestigation {
  // Defense-in-depth sibling isolation: NEVER read any doc belonging to another student
  const studentDocs = params.docs.filter(
    (d) => Number(d.studentContactId) === Number(params.studentContactId) && d.status === "ready"
  );

  const effectiveText = `${params.originalWords} ${params.parentCorrection || ""} ${params.advocacyQuestion}`;
  const isPromptingOrInitiationConcern =
    /\b(sit\s+beside|sitting\s+beside|prompt|adult\s+help|aide|start|starting|begin|initiate|initiation|finish|finishes|keep\s+going|independent|independently|first\s+cue|reminders)\b/i.test(
      effectiveText
    );
  const isInitiationFocused =
    /\b(starting\s+is\s+the\s+hard\s+part|once\s+(?:he|she|they)\s+starts?|task\s+initiation|how\s+long.*start|first\s+cue|getting\s+started)\b/i.test(
      `${params.parentCorrection || ""} ${params.advocacyQuestion}`
    );

  const citations: ConcernEvidenceCitation[] = [];
  const evaluationFindings: ConcernRecordInvestigation["evaluationFindings"] = [];
  const iepFindings: ConcernRecordInvestigation["iepFindings"] = [];
  const conflictingAccounts: ConcernRecordInvestigation["conflictingAccounts"] = [];
  const analyzedDocumentIds: number[] = [];

  // Build concern-driven search keywords from the parent's words + question
  const searchKeywords = Array.from(
    new Set([
      ...tokenize(params.originalWords),
      ...tokenize(params.parentCorrection || ""),
      ...tokenize(params.advocacyQuestion),
    ])
  ).slice(0, 14);
  const keywordRegex =
    searchKeywords.length > 0
      ? new RegExp(`\\b(${searchKeywords.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "i")
      : null;

  // Classify and inspect every student document
  const evalDocs = studentDocs.filter(
    (d) => d.recordGroup === "school_evaluation" || d.recordGroup === "outside_evaluation"
  );
  const iepDocs = studentDocs.filter(
    (d) => d.recordGroup === "current_iep" || d.recordGroup === "historical_iep"
  );
  const logAndProgressDocs = studentDocs.filter(
    (d) => d.recordGroup === "progress_report" || d.recordGroup === "other"
  );

  let anyCompletionOnlyLog = false;
  let completionOnlyLogDoc: RreNormalizedSourceDoc | null = null;
  let completionOnlyCitation: ConcernEvidenceCitation | null = null;
  let independentClaimCite: ConcernEvidenceCitation | null = null;
  let heavyPromptCite: ConcernEvidenceCitation | null = null;
  let hasStartLatencyData = false;
  let hasPromptingDetailAnywhere = false;
  let hasIepPlannedSupport = false;
  let hasDocumentedDelivery = false;

  // 1. Inspect Progress Reports, Classroom Logs & Other School Records
  for (const doc of logAndProgressDocs) {
    analyzedDocumentIds.push(doc.fileId);
    const analysis = analyzeCompletionVsPromptingInDoc(doc);

    if (analysis.hasStartLatencyOrFirstCueData) hasStartLatencyData = true;
    if (analysis.hasPromptingDetail) hasPromptingDetailAnywhere = true;

    if (analysis.hasCompletionSignal) {
      const locator = formatDocLocator(doc, analysis.bestPageNumber, "Work / Progress Log");
      const cite: ConcernEvidenceCitation = {
        fileId: doc.fileId,
        fileName: doc.fileName,
        documentVersion: doc.documentDate || `file-${doc.fileId}`,
        pageNumber: analysis.bestPageNumber,
        sectionLabel: "Work / Progress Log",
        locator,
        recordGroup: doc.recordGroup,
        excerpt: analysis.bestExcerpt || doc.pages[0]?.text.slice(0, 200) || "",
        perspective: "implementation_log",
      };
      citations.push(cite);

      if (analysis.claimsIndependentNoPrompts) {
        independentClaimCite = cite;
      }
      if (analysis.claimsHeavyPrompting) {
        heavyPromptCite = cite;
        hasDocumentedDelivery = true;
      }
      if (!analysis.hasPromptingDetail) {
        anyCompletionOnlyLog = true;
        completionOnlyLogDoc = doc;
        completionOnlyCitation = cite;
      } else {
        hasDocumentedDelivery = true;
      }
    } else if (keywordRegex) {
      for (const page of doc.pages) {
        const m = keywordRegex.exec(page.text);
        if (m) {
          const start = Math.max(0, m.index - 40);
          const end = Math.min(page.text.length, m.index + 170);
          const excerpt = page.text.slice(start, end).replace(/\s+/g, " ").trim();
          const locator = formatDocLocator(doc, page.pageNumber, "Classroom / Progress Record");
          const cite: ConcernEvidenceCitation = {
            fileId: doc.fileId,
            fileName: doc.fileName,
            documentVersion: doc.documentDate || `file-${doc.fileId}`,
            pageNumber: page.pageNumber,
            sectionLabel: "Classroom / Progress Record",
            locator,
            recordGroup: doc.recordGroup,
            excerpt,
            perspective: "implementation_log",
          };
          citations.push(cite);
          if (analysis.claimsIndependentNoPrompts) independentClaimCite = cite;
          if (analysis.claimsHeavyPrompting) heavyPromptCite = cite;
          break;
        }
      }
    }
  }

  // 2. Inspect Evaluations (Station 04 concern-driven pass)
  for (const doc of evalDocs) {
    analyzedDocumentIds.push(doc.fileId);
    const analysis = analyzeCompletionVsPromptingInDoc(doc);
    if (analysis.hasStartLatencyOrFirstCueData) hasStartLatencyData = true;
    if (analysis.hasPromptingDetail) hasPromptingDetailAnywhere = true;

    let matchedPage: { pageNumber: number; excerpt: string } | null = null;
    for (const page of doc.pages) {
      const m =
        (isPromptingOrInitiationConcern &&
          /\b(prompt|independent|initiat|start|attention|executive|1:1|one-on-one|testing\s+conditions?|adult\s+support|task)\b/i.exec(
            page.text
          )) ||
        (keywordRegex ? keywordRegex.exec(page.text) : null);
      if (m) {
        const start = Math.max(0, m.index - 40);
        const end = Math.min(page.text.length, m.index + 180);
        matchedPage = {
          pageNumber: page.pageNumber,
          excerpt: page.text.slice(start, end).replace(/\s+/g, " ").trim(),
        };
        break;
      }
    }

    if (matchedPage) {
      const locator = formatDocLocator(doc, matchedPage.pageNumber, "Evaluation Observation");
      const testingCondMatch =
        /(?:testing\s+conditions?|one-on-one|1:1|quiet\s+setting|limitations?|validity)[^.\n]{0,160}/i.exec(
          doc.fullText
        );
      const cite: ConcernEvidenceCitation = {
        fileId: doc.fileId,
        fileName: doc.fileName,
        documentVersion: doc.documentDate || `file-${doc.fileId}`,
        pageNumber: matchedPage.pageNumber,
        sectionLabel: "Evaluation Observation",
        locator,
        recordGroup: doc.recordGroup,
        excerpt: matchedPage.excerpt,
        perspective: "evaluation",
      };
      citations.push(cite);
      evaluationFindings.push({
        summary: matchedPage.excerpt,
        testingConditionsOrLimits: testingCondMatch
          ? testingCondMatch[0].trim()
          : "Confirm whether 1:1 evaluation testing conditions generalize to independent classroom work.",
        locator,
        fileId: doc.fileId,
        pageNumber: matchedPage.pageNumber,
      });
      if (analysis.claimsIndependentNoPrompts) independentClaimCite = independentClaimCite ?? cite;
      if (analysis.claimsHeavyPrompting) heavyPromptCite = heavyPromptCite ?? cite;
    }
  }

  // 3. Inspect Current & Previous IEPs (Station 05 concern-driven pass — planned vs documented delivery!)
  for (const doc of iepDocs) {
    analyzedDocumentIds.push(doc.fileId);
    const analysis = analyzeCompletionVsPromptingInDoc(doc);
    if (analysis.hasStartLatencyOrFirstCueData) hasStartLatencyData = true;
    if (analysis.hasPromptingDetail) hasPromptingDetailAnywhere = true;

    const iepSectionChecks: Array<{ section: string; re: RegExp }> = [
      { section: "Present Levels (PLAAFP)", re: /present\s+levels?|plaafp|independent|prompt|initiat/i },
      { section: "Annual Goals", re: /annual\s+goal|will\s+(?:initiate|start|complete|independently|read|write|solve)/i },
      { section: "Accommodations & Supports", re: /accommodations?|supplementary\s+aids?|check-?in|cue|visual\s+checklist|prompt/i },
      { section: "Services", re: /special\s+education\s+services?|related\s+services?|paraprofessional|aide|minutes/i },
    ];

    for (const sc of iepSectionChecks) {
      for (const page of doc.pages) {
        const m = sc.re.exec(page.text);
        if (!m) continue;
        // Require concern relevance unless it's PLAAFP/Accommodations on an initiation/prompting concern
        const snippetStart = Math.max(0, m.index - 35);
        const snippetEnd = Math.min(page.text.length, m.index + 190);
        const excerpt = page.text.slice(snippetStart, snippetEnd).replace(/\s+/g, " ").trim();
        const isRelevant =
          (keywordRegex && keywordRegex.test(excerpt)) ||
          (isPromptingOrInitiationConcern &&
            /\b(independent|prompt|initiat|start|cue|check-?in|aide|support|work|task|complet)\b/i.test(excerpt));
        if (!isRelevant) continue;

        hasIepPlannedSupport = true;
        const locator = formatDocLocator(doc, page.pageNumber, sc.section);
        const cite: ConcernEvidenceCitation = {
          fileId: doc.fileId,
          fileName: doc.fileName,
          documentVersion: doc.documentDate || `file-${doc.fileId}`,
          pageNumber: page.pageNumber,
          sectionLabel: sc.section,
          locator,
          recordGroup: doc.recordGroup,
          excerpt,
          perspective: "iep_planned",
        };
        if (!citations.some((c) => c.locator === locator)) {
          citations.push(cite);
        }
        iepFindings.push({
          section: sc.section,
          plannedSupport: excerpt,
          documentedDelivery: hasDocumentedDelivery
            ? "Delivery data located in accompanying logs; verify frequency and prompt level."
            : "Planned in IEP text, but classroom implementation/prompting delivery data is not documented.",
          locator,
          fileId: doc.fileId,
          pageNumber: page.pageNumber,
        });
        break;
      }
    }
  }

  // 4. Determine Evidence Status & Conflict / Gap Semantics (Station 06 concern-level alignment!)
  let evidenceStatus: ConcernEvidenceStatus = "unanswered";
  let whatRecordsShow = "";
  let whatRemainsUnknown = "";
  let smallestUsefulRequest = "";
  let proposedBlueprintQuestion = params.croftyProposal.ambiguityQuestion;
  let proposedWrittenRequest = "";

  const checkedDocsSummary =
    studentDocs.length > 0
      ? studentDocs.map((d) => `${d.fileName} (${d.recordGroup.replace(/_/g, " ")})`).join(", ")
      : "student vault records (no readable records on file yet)";

  const whatWeChecked = isPromptingOrInitiationConcern
    ? `We checked ${checkedDocsSummary} for how completed work was recorded, whether adult prompting or start-up cues were documented, and how planned IEP supports compare to actual classroom delivery.`
    : `We checked ${checkedDocsSummary} for evidence directly answering: "${params.advocacyQuestion}"`;

  // Check for explicit contradiction (e.g., later school record says "100% independent / 0 prompts" contradicting parent account or another log)
  const hasConflictBetweenRecordsOrAccounts =
    (Boolean(independentClaimCite) && Boolean(heavyPromptCite)) ||
    (Boolean(independentClaimCite) &&
      /\b(sit\s+beside|sitting\s+beside|whole\s+time|hard\s+part|cannot\s+start|can't\s+start|needs?\s+(?:constant|heavy|adult)\s+help)\b/i.test(
        `${params.originalWords} ${params.parentCorrection || ""}`
      ));

  if (studentDocs.length === 0) {
    evidenceStatus = "missing_evidence";
    whatRecordsShow = "No readable student records are currently on file for this question.";
    whatRemainsUnknown =
      "Both classroom performance and level of adult support remain unknown until school records or work samples are uploaded.";
    smallestUsefulRequest =
      params.croftyProposal.whatEvidenceWouldAnswerIt ||
      "Request recent classroom work samples and progress data tied to this concern.";
    proposedWrittenRequest = `Please provide recent classroom records and observation data addressing: ${params.advocacyQuestion}`;
  } else if (hasConflictBetweenRecordsOrAccounts && independentClaimCite) {
    evidenceStatus = "conflicting";
    conflictingAccounts.push({
      side: heavyPromptCite ? `Record: ${heavyPromptCite.fileName}` : "Parent Account",
      summary: heavyPromptCite
        ? heavyPromptCite.excerpt
        : `${params.originalWords}${params.parentCorrection ? ` (Clarified: ${params.parentCorrection})` : ""}`,
      locator: heavyPromptCite ? heavyPromptCite.locator : "Living Parent Concern (Original Words)",
    });
    conflictingAccounts.push({
      side: `School Record: ${independentClaimCite.fileName}`,
      summary: independentClaimCite.excerpt,
      locator: independentClaimCite.locator,
    });
    if (completionOnlyCitation && completionOnlyCitation.locator !== independentClaimCite.locator) {
      conflictingAccounts.push({
        side: `Earlier Log: ${completionOnlyCitation.fileName}`,
        summary: completionOnlyCitation.excerpt,
        locator: completionOnlyCitation.locator,
      });
    }

    whatRecordsShow = `Conflicting accounts were found: ${independentClaimCite.locator} reports independent completion without prompts ("${independentClaimCite.excerpt}"), which conflicts with ${heavyPromptCite ? heavyPromptCite.locator : "the parent's account"}.`;
    whatRemainsUnknown =
      "Why independent performance differs across observers or settings (home vs. classroom, task type, or unrecorded initial cues) has not been reconciled.";
    smallestUsefulRequest = isInitiationFocused
      ? `Collect a 5-day classroom observation logging exact time to start after directions, any verbal/visual/gestural first cue given, and independent vs. prompted completion alongside a home-school comparison.`
      : `Compare dated classroom work samples with prompts marked by step against home observations so both accounts can be reconciled directly.`;
    proposedBlueprintQuestion =
      "A school record reports independent completion with no prompts, which conflicts with what you described — how would you like us to reconcile both accounts with the team?";
    proposedWrittenRequest = isInitiationFocused
      ? `During independent work, could the team record how long ${params.studentFirstName} takes to start after directions and which first cue, if any, helps ${params.studentFirstName} begin, so we can reconcile classroom observations with what we see at home?`
      : `Could the team collect step-by-step prompting data during independent classroom work so we can reconcile the school's report of independent completion with what we observe at home?`;
  } else if (isPromptingOrInitiationConcern && anyCompletionOnlyLog && !hasPromptingDetailAnywhere) {
    // EXACT CORE CASE: Completion-only log leaves amount of adult prompting UNKNOWN!
    evidenceStatus = "partial";
    const logRef = completionOnlyCitation?.locator || completionOnlyLogDoc?.fileName || "school work log";
    whatRecordsShow = `The school log (${logRef}) shows that ${params.studentFirstName} finished/completed the assigned work ("${completionOnlyCitation?.excerpt || "completion recorded"}").`;
    whatRemainsUnknown = isInitiationFocused
      ? `The amount of adult prompting — specifically how long ${params.studentFirstName} takes to start after directions and which first cue helps begin — is unknown because the log records completion only.`
      : `The amount of adult prompting is unknown: the log shows completion only and does not tell us who got ${params.studentFirstName} started or whether adult help was needed to keep going.`;
    smallestUsefulRequest = isInitiationFocused
      ? `A brief 1-week independent-work tally noting elapsed time to start after directions and which first cue, if any, helps ${params.studentFirstName} begin.`
      : `A recent classroom assignment or 1-week work log with adult prompts marked by step (distinguishing starting the task from staying with it).`;
    proposedBlueprintQuestion = isInitiationFocused
      ? `Would you like us to ask the team to record how long ${params.studentFirstName} takes to start after directions and which first cue helps begin?`
      : "Would you like us to ask about getting started, staying with it, or both?";
    proposedWrittenRequest = isInitiationFocused
      ? `During independent work, could the team record how long ${params.studentFirstName} takes to start after directions and which first cue, if any, helps ${params.studentFirstName} begin?`
      : `During independent work, could the team record which steps ${params.studentFirstName} completes independently and how many adult prompts (and of what kind) are needed to get started and finish?`;
  } else if (isPromptingOrInitiationConcern && isInitiationFocused && !hasStartLatencyData) {
    evidenceStatus = citations.length > 0 ? "partial" : "missing_evidence";
    whatRecordsShow =
      citations.length > 0
        ? `Related records were found (${citations[0].locator}), but none record start latency or first-step cues.`
        : "No classroom records documenting task initiation or first-step cues were found in this student's vault.";
    whatRemainsUnknown = `How long ${params.studentFirstName} takes to start after directions end and which first cue helps begin remains unknown.`;
    smallestUsefulRequest = `During independent work, log elapsed time to start after directions and the first cue used over 5 school days.`;
    proposedBlueprintQuestion = `Would you like us to request start-time and first-cue data during independent classroom work?`;
    proposedWrittenRequest = `During independent work, could the team record how long ${params.studentFirstName} takes to start after directions and which first cue, if any, helps ${params.studentFirstName} begin?`;
  } else if (hasIepPlannedSupport && !hasDocumentedDelivery) {
    evidenceStatus = "partial";
    const iepCite = citations.find((c) => c.perspective === "iep_planned") || citations[0];
    whatRecordsShow = `The IEP lists planned language/supports (${iepCite?.locator || "Current IEP"}), but records do not document actual delivery or classroom outcome data.`;
    whatRemainsUnknown =
      "Whether the planned IEP supports are consistently delivered in class and how the student performs under real classroom conditions remains undocumented.";
    smallestUsefulRequest =
      params.croftyProposal.whatEvidenceWouldAnswerIt ||
      "Request dated implementation logs and work samples showing actual support delivery.";
    proposedWrittenRequest = `Please share dated implementation records and work samples showing how the planned IEP supports are delivered for: ${params.advocacyQuestion}`;
  } else if (citations.length > 0 && hasDocumentedDelivery && (!isPromptingOrInitiationConcern || hasPromptingDetailAnywhere)) {
    evidenceStatus = "answered";
    whatRecordsShow = `Student records directly address this question (${citations[0].locator}): "${citations[0].excerpt}".`;
    whatRemainsUnknown = "Verify with the family whether current classroom data matches home observations.";
    smallestUsefulRequest = "Confirm accuracy with the parent during the Blueprint Call.";
    proposedWrittenRequest = `Review documented progress data (${citations[0].locator}) and confirm next-step supports for: ${params.advocacyQuestion}`;
  } else if (citations.length > 0) {
    evidenceStatus = "partial";
    whatRecordsShow = `Records mention related information (${citations[0].locator}), but leave the specific advocacy question only partially answered.`;
    whatRemainsUnknown = `Specific classroom data directly answering "${params.advocacyQuestion}" is not yet in the file.`;
    smallestUsefulRequest = params.croftyProposal.whatEvidenceWouldAnswerIt;
    proposedWrittenRequest = `Please provide specific student data answering: ${params.advocacyQuestion} (Suggested record: ${params.croftyProposal.whatEvidenceWouldAnswerIt})`;
  } else {
    evidenceStatus = "missing_evidence";
    whatRecordsShow = `Inspected ${studentDocs.length} student record(s), and none contained information directly answering this concern.`;
    whatRemainsUnknown = `No record on file answers: "${params.advocacyQuestion}".`;
    smallestUsefulRequest = params.croftyProposal.whatEvidenceWouldAnswerIt;
    proposedWrittenRequest = `Because current school records do not address this question, please collect and share: ${params.croftyProposal.whatEvidenceWouldAnswerIt} (${params.advocacyQuestion})`;
  }

  return {
    concernId: params.concernId,
    concernCode: params.concernCode,
    evidenceStatus,
    whatWeChecked,
    plannedSupportSummary:
      iepFindings.length > 0
        ? iepFindings.map((f) => `${f.section}: ${f.plannedSupport} [${f.locator}]`).join(" | ")
        : "No directly matched IEP support language documented for this specific question.",
    documentedDeliverySummary:
      completionOnlyCitation
        ? `Completion recorded only (${completionOnlyCitation.locator}) — adult prompting/initiation delivery not documented.`
        : hasDocumentedDelivery
        ? `Delivery/observation data located (${citations.filter((c) => c.perspective === "implementation_log").map((c) => c.locator).join("; ")}).`
        : "No classroom implementation or prompting delivery log on file.",
    whatRecordsShow,
    whatRemainsUnknown,
    conflictingAccounts,
    smallestUsefulRequest,
    proposedBlueprintQuestion,
    proposedWrittenRequest,
    citations,
    evaluationFindings,
    iepFindings,
    analyzedDocumentIds: Array.from(new Set(analyzedDocumentIds)),
  };
}

/**
 * Generates a revised, parent-confirmed written request and MeetingTarget framing
 * when the parent corrects the concern meaning at the Blueprint Call, preserving
 * the original statement and linking cleanly to the 270-example Question Bank.
 */
export function deriveRevisedRequestFromParentCorrection(params: {
  studentFirstName: string;
  originalWords: string;
  parentCorrection: string;
  customConfirmedWording?: string | null;
}): {
  revisedAdvocacyQuestion: string;
  revisedWrittenRequest: string;
  revisedMeetingTargetName: string;
  revisedIepSection: string;
  matchedBankEntry: QuestionBankMatch | null;
} {
  const corr = String(params.parentCorrection || "").trim();
  const custom = String(params.customConfirmedWording || "").trim();
  const student = params.studentFirstName || "the student";
  const matches = matchQuestionBankCandidates(corr || params.originalWords, "", 2);
  const top = matches[0] ?? null;

  const isTaskInitiation =
    /\b(start|starting|begin|beginning|once\s+(?:he|she|they)\s+starts?|gets?\s+going|first\s+step|first\s+cue|initiat)\b/i.test(
      corr
    );

  if (isTaskInitiation) {
    const defaultRequest = `During independent work, could the team record how long ${student} takes to start after directions and which first cue, if any, helps ${student} begin?`;
    return {
      revisedAdvocacyQuestion:
        `After directions end during independent work, how long does ${student} take to start, and which first cue gets ${student} to the first step?`,
      revisedWrittenRequest: custom || defaultRequest,
      revisedMeetingTargetName: "Task Initiation & First-Cue Support During Independent Work",
      revisedIepSection: "Accommodations / Supports",
      matchedBankEntry:
        top ||
        ({
          bankId: "qb-002",
          area: "Independence and adult help",
          score: 50,
          parentWording: WAYPOINT_QUESTION_BANK[1].parentWording,
          whatThisMayMean: WAYPOINT_QUESTION_BANK[1].whatThisMayMean,
          advocacyQuestion: WAYPOINT_QUESTION_BANK[1].advocacyQuestion,
          whatToCheck: WAYPOINT_QUESTION_BANK[1].whatToCheck,
          isCandidatePromptOnly: true,
        } satisfies QuestionBankMatch),
    };
  }

  const question = top?.advocacyQuestion || `How will the team measure and address: ${corr || params.originalWords}?`;
  const writtenRequest =
    custom ||
    `Based on parent clarification ("${corr || params.originalWords}"), we request that the team address the following question with student-specific data: ${question}`;

  return {
    revisedAdvocacyQuestion: question,
    revisedWrittenRequest: writtenRequest,
    revisedMeetingTargetName: top?.area
      ? `${top.area} — Parent-Confirmed Ask`
      : "Parent-Confirmed IEP Request",
    revisedIepSection: "Present Levels (PLAAFP)",
    matchedBankEntry: top,
  };
}
