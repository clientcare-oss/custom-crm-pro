/**
 * shared/blueprintParentVoice.ts
 *
 * Permanent Waypoint Blueprint speaking-style rules, accurate item-type
 * classification, concrete IEP team request builder, record-fact extraction,
 * and pre-save read-aloud quality gate.
 *
 * Shared cleanly across both `server/` and `client/src/` so every new
 * Advocate Ready import, Records Review Blueprint build, and script refresh
 * enforces the exact same Waypoint voice and read-aloud standards.
 */

export type ParentScriptStyleType =
  | "auto"
  | "evaluation_update"
  | "academic_baseline"
  | "goal"
  | "missing_goal"
  | "service"
  | "accommodation"
  | "behavior_support"
  | "placement"
  | "transition_esy"
  | "parent_concern"
  | "clarification";

export type ConcreteBlueprintItemType = Exclude<ParentScriptStyleType, "auto">;

export interface BlueprintTargetVoiceInput {
  id?: string;
  externalTargetId?: string;
  targetName?: string;
  iepSection?: string;
  quickAdvocateSayThis?: string;
  fullAdvocateScript?: string;
  putItHereLocation?: string;
  possibleIepWording?: string;
  whyWeWantIt?: string;
  supportingEvidence?: string;
  sources?: string[];
  ifTeamDisagrees?: string;
  parentWhatWeFound?: string;
  parentWhyWeWantIt?: string;
  parentWhatWeWant?: string;
  parentInput?: string;
  parentSupportingEvidence?: string;
  whatToSayToParent?: string;
  whatToSayToParentEdited?: boolean;
  whatToSayToParentStyle?: ParentScriptStyleType;
  concernOriginalWords?: string;
  concernParentCorrection?: string;
  concernWhatWeChecked?: string;
  concernWhatWeFoundOrStillNeed?: string;
  concernWhatYouWantToAsk?: string;
}

export const BLUEPRINT_SCRIPT_STYLE_META: Array<{
  value: ParentScriptStyleType;
  label: string;
  shortLabel: string;
}> = [
  { value: "auto", label: "Auto-Detected", shortLabel: "Auto" },
  { value: "evaluation_update", label: "Evaluation Update", shortLabel: "Evaluation" },
  { value: "academic_baseline", label: "Academic Baseline", shortLabel: "Baseline" },
  { value: "goal", label: "Annual Goal", shortLabel: "Goal" },
  { value: "missing_goal", label: "Missing Goal", shortLabel: "Missing Goal" },
  { value: "service", label: "Related / Special Ed Service", shortLabel: "Service" },
  { value: "accommodation", label: "Possible Accommodation", shortLabel: "Accommodation" },
  { value: "behavior_support", label: "Behavior Support", shortLabel: "Behavior" },
  { value: "placement", label: "Placement / LRE", shortLabel: "Placement" },
  { value: "transition_esy", label: "Transition / ESY", shortLabel: "Transition / ESY" },
  { value: "parent_concern", label: "Parent Concern", shortLabel: "Parent Concern" },
  { value: "clarification", label: "Clarification Needed", shortLabel: "Clarification" },
];

export function getBlueprintItemTypeLabel(type: ParentScriptStyleType): string {
  return (
    BLUEPRINT_SCRIPT_STYLE_META.find((m) => m.value === type)?.label ||
    "IEP Discussion Item"
  );
}

/**
 * Permanent Waypoint Blueprint Voice System Prompt.
 * Deonte's three examples are included strictly as VOICE REFERENCES —
 * never as reusable content for any other child.
 */
export const WAYPOINT_BLUEPRINT_VOICE_SYSTEM_PROMPT = `You write "What to Say to the Parent" scripts and concrete "What we want to ask for" requests for a Waypoint special education advocate preparing for a 1-on-1 Blueprint call with ONE parent.

VOICE & TONE (PERMANENT WAYPOINT SPEAKING STYLE):
- Warm, direct, grounded, and specific — written to be read aloud comfortably on the very first try.
- First-person advocate speaking to one parent ("I'd like the team to...", "What I'd like to understand is...", "I'd ask the team to...", "we can ask...").
- Use natural contractions (I'd, he's, she's, doesn't, isn't, there's, we're, can't) and everyday spoken English.
- Keep "What to Say to the Parent" to 3–4 short, breathable sentences (roughly 40–85 words).
- Vary openings across consecutive items so adjacent items sound like one continuous, natural conversation with a parent.

VOICE REFERENCE EXAMPLES (FOR VOICE, RHYTHM & STRUCTURE ONLY — NEVER CARRY DEONTE'S NAME, FEBRUARY REEVALUATION, i-READY, KINDERGARTEN/FIRST-GRADE PLACEMENTS, OR ANY OTHER DETAIL INTO ANOTHER STUDENT'S CASE):
Example A (Evaluation Update):
"Deonte had a reevaluation in February. I'd like the team to walk us through what they learned, look at his more recent results alongside it, and update his IEP so it describes how he's doing today. If there's something those results still don't explain, we can ask what else they need to check. What were you hoping the reevaluation would help explain?"

Example B (Academic Baseline - Reading):
"On i-Ready, Deonte's reading placement came back in the kindergarten range. What I'd like to understand is which parts of reading he can already do on his own and where he starts needing help. I'd ask the team to show us how he sounds out a new word and what he understands once he's read a short passage. When he comes to a word he doesn't know, what do you see him do?"

Example C (Academic Baseline - Math):
"Deonte's i-Ready math placement came back in the first-grade range. I'd like the team to show us a few examples of his work so we can see where things get tricky for him. Working out an answer and figuring out what a word problem is asking are two different skills. Is there a kind of math problem you'd especially like the team to walk us through?"

STRICT NON-NEGOTIABLE RULES:
1. TWO DISTINCT FIELDS:
   - "parentWhatWeWant" ("What we want to ask for"): The actual concrete, actionable request the advocate can bring to the IEP team (keep full technical/measurable detail here, starting with a clear action verb like "Add...", "Update...", "Increase...", "Rewrite..." — no leading "Please" and NEVER just repeat a short vague title like "Foundational Reading Baseline").
   - "whatToSayToParent" ("What to Say to the Parent"): Fresh spoken explanation written from this child's own records and the purpose of the request. Explain (a) why I'm bringing it up from this child's records, (b) what I'd like the SCHOOL team to do in plain spoken words (DO NOT just copy-paste the technical school wording or words like "incorporate", "establish a baseline", "mastery criterion", "Present Levels", or "expressive language skills"), and (c) ONE natural opening for the parent to weigh in.
2. NEVER PASTE SCHOOL-DIRECTED IMPERATIVES OR ASK THE PARENT TO DO THE SCHOOL'S JOB:
   - Never write "please incorporate", "please establish", "please update", "please provide", "please document", "we are requesting that the team...", or "I'm bringing this up because...".
   - NEVER ask the parent to design school tracking, progress monitoring, or IEP wording (e.g., NEVER ask "What do you think would be a good way to track progress?" — tracking progress is the SCHOOL'S job!).
   - The school handles the school action. The parent shares what they see at home, what matters to them, or decides whether we bring it up.
3. ZERO GENERIC FILLER, CLINICAL JARGON, OR COPY-PASTED TECHNICAL TERMS:
   - Never use filler like "to ensure appropriate classroom support", "to better support his/her needs", "to support her needs", "to support educational progress", "to help the student succeed", "to remove educational barriers", "meaningful educational benefit", "FAPE", "PLAAFP", "LRE", "PWN", "SDI", or "under IDEA".
   - Translate technical school phrases into plain talk: say "where she's starting" instead of "establish a baseline in Present Levels", say "how they count mastery" instead of "mastery criterion", say "putting thoughts into words or following multi-step directions" instead of "expressive language skills", say "homework" instead of "tests at home".
   - Say plainly what the information or change will help us understand, see, or decide for THIS child.
4. USE THE ACTUAL ITEM TYPE:
   - Reserve "possible accommodation" strictly for actual accommodations. Never call an evaluation update, academic baseline, annual goal, or therapy service an accommodation.
5. FACTUAL FIDELITY, VARIED OPENINGS & PRONOUN SAFETY:
   - Keep dates, assessment names, scores, service minutes, and missing-data notes 100% faithful to THIS student's records. Never invent scores, dates, or assessments.
   - Describe a test placement as a result ON THAT TEST (e.g., "On STAR Reading, Tessa's score came back at the 12th percentile"), never as an identity label.
   - NEVER start two consecutive items with the same first word or possessive pattern (e.g., do NOT start item 1 with "Caleb's..." and item 2 with "Caleb's...", or item 3 with "Tessa's..." and item 4 with "Tessa's..."). Mix openings naturally: "[Name] had...", "On [Assessment], ...", "Right now, ...", "In [his/her] October [report], ...", "One thing that stood out...", "[Name]'s [test/IEP]...".
   - When information is missing, say plainly what I'd like the team to show us or find out.
   - Never carry Deonte's details into another case. Only use gendered pronouns if explicitly supported in the student's own records; otherwise use the student's first name naturally.
6. ONE NATURAL PARENT-ANSWERABLE QUESTION:
   - End with exactly ONE concrete question the parent can answer from everyday home experience or preference (e.g., "When she hits a longer word while reading at home, what do you see her do?", "When homework feels long or timed, how does he handle it?", "What were you hoping the evaluation would help explain?").
   - If you need the parent's decision instead of an observation, say plainly: "Would you like me to bring that up at the meeting?" (NEVER "Does that sound good to you?" or "Is this something you want us to bring up?").
   - Keep a decision question separate from an observation question — never mash two questions together.
7. APPROVED TERMINOLOGY: Always speak as a Waypoint advocate / Lead Special Education Advocate using plain, collaborative language.`;

// ── Text Cleanup & Generic Filler Detection ─────────────────────────────────

export const GENERIC_FILLER_PATTERNS: RegExp[] = [
  /\bto\s+ensure\s+appropriate\s+(classroom\s+)?support\b/i,
  /\bto\s+ensure\s+appropriate\s+support\b/i,
  /\bto\s+(?:better\s+)?support\s+(?:his|her|their|\w+'s)\s+(?:needs|learning\s+needs)\b/i,
  /\bto\s+support\s+(student\s+)?(educational\s+)?progress\b/i,
  /\bto\s+help\s+(the\s+student|your\s+child)\s+succeed\s+in\s+school\b/i,
  /\bto\s+remove\s+educational\s+barriers\b/i,
  /\bto\s+ensure\s+(necessary\s+)?accommodations\s+and\s+supports\b/i,
  /\bto\s+protect\s+the\s+student'?s\s+educational\s+access\b/i,
  /\bensure\s+(comprehensive\s+)?compliance\b/i,
  /\bensure\s+(all\s+)?needs\s+are\s+met\b/i,
  /\bmeaningful\s+educational\s+benefit\b/i,
  /\bmaximize\s+(his|her|their|\w+'s)\s+potential\b/i,
  /\bbest\s+practices\b/i,
  /\bdocumented\s+(observations\s+and\s+records|case\s+records)\b/i,
  /\bpromote\s+academic\s+success\b/i,
  /\bfoster\s+independence\s+and\s+growth\b/i,
  /\bhave\s+the\s+right\s+day-to-day\s+support\s+in\s+class\b/i,
  /\bfeel\s+supported\s+and\s+make\s+steady\s+progress\s+in\s+class\b/i,
  /\bcan\s+have\s+better\s+support\s*\(/i,
  /\bI['’]m\s+bringing\s+this\s+up\s+because\b/i,
  /\bthis\s+will\s+ensure\s+(?:he|she|they|\w+)\s+gets\s+support\b/i,
  /\bthis\s+will\s+help\s+everyone\s+stay\s+current\b/i,
];

export const SCHOOL_IMPERATIVE_LEAK_PATTERNS: RegExp[] = [
  /\bplease\s+(incorporate|establish|update|add|provide|document|verify|correct|obtain|rewrite|align|replace|make|decide|specify|identify|include|implement|conduct|schedule|ensure|consider|review|confirm|clarify)\b/i,
  /^\s*we\s+(are|'re)\s+requesting\s+(that\s+)?/i,
  /\b(can|could|will|would)\s+you\s+(update|establish|incorporate|add|write|rewrite|document|conduct|provide|deliver|put|modify|revise|schedule|collect|verify|correct)\s+(the\s+iep|his\s+iep|her\s+iep|their\s+iep|the\s+bip|the\s+goal|a\s+baseline|the\s+baseline|an\s+evaluation|the\s+service|the\s+accommodation|data|present\s+levels)\b/i,
  /\bwhat\s+do\s+you\s+think\s+would\s+be\s+a\s+good\s+way\s+to\s+(?:track|measure|monitor|document|evaluate)\b/i,
  /\bhow\s+would\s+you\s+(?:track|measure|monitor|write|draft|assess)\s+(?:his|her|their|\w+'s)?\s*(?:progress|goal|baseline|iep)\b/i,
  /\bhow\s+do\s+you\s+feel\s+about\s+\w+\s+working\s+on\b.*\bat\s+home\b/i,
  /\bwe\s+found\s+a\s+possible\s+accommodation\s+that\s+may\s+help\s+with\b/i,
];

export const UNEXPLAINED_JARGON_PATTERNS: RegExp[] = [
  /\bPLAAFP\b/,
  /\bPWN\b/,
  /\bFAPE\b/,
  /\bLRE\b/,
  /\bSDIs?\b/,
  /\b34\s*C\.?F\.?R\.?/i,
  /\bIDEA\s+requires\b/i,
  /\bmastery\s+criterion\b/i,
  /\bexpressive\s+language\s+skills\s+in\s+your\s+everyday\s+activities\b/i,
  /\bincorporate\s+the\s+new\s+evaluation\s+results\s+into\s+(?:his|her|their)\s+Present\s+Levels\b/i,
  /\bestablish\s+a\s+current\s+baseline\b/i,
];

export const ROBOTIC_LEGACY_PATTERNS: RegExp[] = [
  /Does\s+that\s+sound\s+helpful\s+based\s+on\s+what\s+you\s+see\?/i,
  /Is\s+this\s+something\s+you\s+want\s+us\s+to\s+bring\s+up\?/i,
  /Does\s+that\s+sound\s+good\s+to\s+you\?/i,
  /\btests\s+at\s+home\b/i,
  /We\s+found\s+something\s+we[’']d\s+like\s+the\s+team\s+to\s+explain\s+more\s+clearly\./i,
  /We\s+noticed\s+the\s+IEP\s+describes\b/i,
];

export function stripOuterQuotes(text: string): string {
  return String(text || "")
    .trim()
    .replace(/^["'“”‘’]+|["'“”‘’]+$/g, "")
    .trim();
}

export function normalizeCompareKey(text: string): string {
  return String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function isGenericFillerText(text: string | undefined | null): boolean {
  const cleaned = String(text || "").trim();
  if (!cleaned) return true;
  if (cleaned.length < 14) return true;
  return GENERIC_FILLER_PATTERNS.some((re) => re.test(cleaned));
}

export function replaceJargonForParentSpeech(raw: string): string {
  return String(raw || "")
    .replace(/\bPLAAFP\b/gi, "present levels")
    .replace(/\bPWN\b/gi, "written explanation from the school")
    .replace(/\bFAPE\b/gi, "the support the IEP is supposed to provide")
    .replace(/\bLRE\b/gi, "classroom setting")
    .replace(/\bFBA\b/gi, "functional behavior assessment")
    .replace(/\bBIP\b/gi, "behavior support plan")
    .replace(/\bESY\b/gi, "extended school year")
    .replace(/\bSDIs?\b/gi, "specialized instruction")
    .replace(/\bIEE\b/gi, "independent evaluation")
    .replace(/\b34\s*C\.?F\.?R\.?\s*§?\s*[\d.()a-z-]+/gi, "the IEP process")
    .replace(/\bmastery\s+criterion\b/gi, "how mastery is counted")
    .replace(/\bmastery\s+criteria\b/gi, "how mastery is counted")
    .replace(/\bviolates?\b/gi, "leaves out")
    .replace(/\bviolation\b/gi, "gap")
    .replace(/\bnon-?compliant\b/gi, "incomplete")
    .replace(/\s+/g, " ")
    .trim();
}

// ── Accurate Item-Type Classifier (Rule 3) ──────────────────────────────────

export function detectBlueprintItemType(
  target: Partial<BlueprintTargetVoiceInput>
): ConcreteBlueprintItemType {
  if (
    target.whatToSayToParentStyle &&
    target.whatToSayToParentStyle !== "auto"
  ) {
    return target.whatToSayToParentStyle;
  }

  const title = (target.targetName || "").toLowerCase();
  const section = (target.iepSection || "").toLowerCase();
  const request = (
    target.quickAdvocateSayThis ||
    target.parentWhatWeWant ||
    target.fullAdvocateScript ||
    ""
  ).toLowerCase();
  const detail = [
    target.parentWhatWeFound,
    target.whyWeWantIt,
    target.supportingEvidence,
    target.possibleIepWording,
    target.putItHereLocation,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  const primary = `${title} ${request} ${section}`;
  const combined = `${primary} ${detail}`;

  // 1. Evaluation / Reevaluation Updates (check BEFORE accommodations & baselines!)
  if (
    /\b(reevaluation|re-evaluation|re-eligibility|eligibility\s+date|evaluation\s+results?|psychoeducational\s+eval|updated\s+eval|triennial|independent\s+educational\s+evaluation|\biee\b|evaluation\s+report|reeval)\b/i.test(
      primary
    ) ||
    (/\b(reevaluation|re-evaluation|re-eligibility)\b/i.test(combined) &&
      /\b(update|incorporate|verify|correct|walk|review|results|date)\b/i.test(primary))
  ) {
    return "evaluation_update";
  }

  // 2. Missing Goal vs. Existing Annual Goal
  const explicitlyMissingGoal =
    /\b(missing\s+goal|no\s+(?:annual\s+)?(?:\w+\s+)?goal|without\s+a\s+(?:\w+\s+)?goal|does\s+not\s+include\s+a\s+(?:\w+\s+)?goal|doesn['’]t\s+include\s+a\s+(?:\w+\s+)?goal|add\s+a\s+(?:measurable\s+)?(?:\w+\s+)?goal|adding\s+a\s+(?:measurable\s+)?(?:\w+\s+)?goal)\b/i.test(
      combined
    );
  if (explicitlyMissingGoal) {
    return "missing_goal";
  }
  if (
    section.includes("annual goal") ||
    section.includes("objective/benchmark") ||
    section === "goals" ||
    /\b(annual\s+goal|measurable\s+(?:\w+\s+)?goal|reading\s+goal|math\s+goal|writing\s+goal|speech\s+goal|communication\s+goal|behavior\s+goal|mastery\s+count|mastery\s+criterion|math\s+criterion|short-term\s+objective|benchmark\s+criterion)\b/i.test(
      primary
    )
  ) {
    return "goal";
  }

  // 3. Related Services & Special Education Services
  if (
    section.includes("related service") ||
    section.includes("special education service") ||
    /\b(speech[- ]language\s+therapy|speech\s+therapy|occupational\s+therapy|\bot\s+frequency\b|\bot\s+session\b|\bpt\s+session\b|physical\s+therapy|counseling\s+services?|service\s+minutes|minutes\s+(?:per|a)\s+(?:week|month|day)|minutes\s+(?:weekly|monthly|daily)|min\s*\/\s*(?:week|month|day)|session\s+each\s+semester|direct\s+therapy|specialized\s+instruction|pull-?out\s+instruction|resource\s+room\s+support|co-?taught|paraprofessional|dedicated\s+adult\s+assistance|1:1\s+aide|one-to-one\s+(?:aide|assistance)|staff[- ]training\s+plan|at\s+consultation|assistive\s+technology\s+consultation)\b/i.test(
      primary
    )
  ) {
    return "service";
  }

  // 4. Explicit Clarification in Title / Request (when NOT a baseline/eval/goal/service/accommodation)
  if (
    /\b(clarification|clarify|explain\s+more\s+clearly|contradict|discrepancy|inconsistent)\b/i.test(
      `${title} ${request}`
    ) &&
    !/\b(baseline|i-?ready|map\s+growth|dibels|star\s+(?:reading|math)|work\s+samples?|reading\s+level|math\s+level)\b/i.test(
      `${title} ${request}`
    )
  ) {
    return "clarification";
  }

  // 5. Academic Baseline / Present Levels (check BEFORE accommodations!)
  if (
    /\b(baseline|i-?ready|map\s+growth|dibels|star\s+reading|star\s+math|placement\s+came\s+back|print[- ]concepts|foundational\s+reading|foundational\s+math|reading\s+baseline|math\s+baseline|writing\s+baseline|aac\s+baseline|behavior\s+baseline|current\s+performance|work\s+samples?)\b/i.test(
      primary
    ) &&
    !/\b(accommodation|headphones|seating|timer|graphic\s+organizer|checklist|speech-to-text|extended\s+time|extra\s+time|help\s+signal|sensory\s+break|visual\s+scaffolding|calculator|read-aloud)\b/i.test(
      primary
    )
  ) {
    return "academic_baseline";
  }

  // 5. Behavior Support (FBA / BIP / Crisis)
  if (
    /\b(\bfba\b|\bbip\b|behavior\s+function|behavior\s+tracking|crisis\s+response|behavior\s+intervention\s+plan|behavior\s+support\s+plan|mindset\s+techniques|de-escalation|throwing\s+items|elopement)\b/i.test(
      primary
    )
  ) {
    return "behavior_support";
  }

  // 6. Placement / LRE / Peer Participation
  if (
    section.includes("placement") ||
    section.includes("lre") ||
    /\b(nondisabled\s+peers|peer\s+participation|least\s+restrictive|general\s+education\s+placement|placement\s+setting|mainstream|inclusion\s+time)\b/i.test(
      primary
    )
  ) {
    return "placement";
  }

  // 7. Transition, ESY, Transportation, GAA
  if (
    section.includes("transition") ||
    section.includes("esy") ||
    section.includes("extended school year") ||
    section.includes("transportation") ||
    section.includes("gaa") ||
    /\b(transition\s+assessment|postschool|post-?secondary|age[- ]18|turns?\s+18|transfer\s+of\s+rights|\besy\b|extended\s+school\s+year|bus\s+driver|bus\s+transportation|gaa\s+participation|gaa\s+evidence)\b/i.test(
      primary
    )
  ) {
    return "transition_esy";
  }

  // 8. Actual Accommodations / Classroom & Testing Supports / Assistive Tech
  if (
    /\b(accommodation|headphones|noise[- ](?:canceling|reducing)|seating|preferential\s+seating|extended\s+time|extra\s+time|sensory\s+break|movement\s+break|visual\s+schedule|visual\s+timer|countdown\s+timer|transition\s+warning|graphic\s+organizer|visual\s+checklist|visual\s+scaffolding|speech-to-text|dictation|read-?aloud|audio\s+read|calculator|wobble\s+stool|movement\s+cushion|flexible\s+seating|help\s+signal|non-?verbal\s+signal|chunked|low-?tech\s+aac|aac\s+backup|quiet\s+(?:room|space|setting)|separate\s+setting|copy\s+of\s+notes|emergency\s+evacuation|staff\s+buddy|pencil-and-paper\s+fatigue)\b/i.test(
      primary
    ) ||
    ((section.includes("accommodation") || section.includes("testing") || section.includes("student support")) &&
      !/\b(clarif|unclear|contradict|inconsistent|discrepancy|staffing\s+concern|parent\s+concern)\b/i.test(
        primary
      ))
  ) {
    return "accommodation";
  }

  // 9. Parent Concerns / Home-School Communication
  if (
    section.includes("parent concern") ||
    /\b(parent[- ]concerns?|guardian'?s?\s+documented\s+concern|home[- ]school\s+(?:aac|communication)|communication\s+log|staffing\s+concern)\b/i.test(
      primary
    )
  ) {
    return "parent_concern";
  }

  // 10. Clarification Needed (explicit discrepancies, missing explanations, open questions)
  if (
    /\b(clarif|unclear|isn['’]t\s+clear|is\s+not\s+clear|not\s+clear|explain\s+more\s+clearly|contradict|inconsistent|discrepancy|conflict|how\s+often|whether)\b/i.test(
      combined
    ) ||
    request.trim().endsWith("?")
  ) {
    return "clarification";
  }

  // 11. Present Levels fallback -> academic_baseline; otherwise clarification (NEVER default to accommodation!)
  if (section.includes("present level") || section.includes("academic")) {
    return "academic_baseline";
  }

  return "clarification";
}

// ── Concrete "What We Want to Ask For" Builder (Distinct Field #1) ──────────

export function isVagueTitleOnlyRequest(
  candidate: string | undefined | null,
  targetName: string | undefined | null
): boolean {
  const req = stripOuterQuotes(candidate || "");
  if (!req) return true;
  const normReq = normalizeCompareKey(req);
  const normTitle = normalizeCompareKey(targetName || "");
  if (!normReq) return true;
  if (normTitle && (normReq === normTitle || normTitle.includes(normReq))) {
    return true;
  }
  const wordCount = normReq.split(/\s+/).filter(Boolean).length;
  // Short noun phrase (< 6 words) with no action verb is a title, not an actionable IEP request
  const hasActionVerb =
    /\b(add|update|include|provide|document|establish|clarify|specify|verify|correct|rewrite|align|replace|obtain|review|walk|show|share|increase|adjust|measure|track|implement|incorporate|confirm|conduct|schedule|decide|make|give|use|allow|offer|create|build|write|put|set)\b/i.test(
      req
    );
  if (wordCount <= 5 && !hasActionVerb) return true;
  if (isGenericFillerText(req)) return true;
  return false;
}

/**
 * Produces the concrete, actionable IEP team request for "What we want to ask for".
 * Never returns just a bare title like "Foundational Reading Baseline" when concrete
 * school-request wording exists in `quickAdvocateSayThis`, `fullAdvocateScript`, or `possibleIepWording`.
 */
export function buildConcreteTeamRequest(
  target: Partial<BlueprintTargetVoiceInput>
): string {
  const title = stripOuterQuotes(target.targetName || "");
  const existingParentAsk = stripOuterQuotes(target.parentWhatWeWant || "");

  // If `parentWhatWeWant` is already a concrete, non-title, non-filler request, keep it!
  if (existingParentAsk && !isVagueTitleOnlyRequest(existingParentAsk, title)) {
    return existingParentAsk;
  }

  const candidates = [
    target.concernWhatYouWantToAsk,
    target.quickAdvocateSayThis,
    target.fullAdvocateScript,
    target.possibleIepWording,
  ]
    .map((c) => stripOuterQuotes(c || ""))
    .filter((c) => c.length > 0);

  for (const raw of candidates) {
    // Convert formal "Please ..." or "We are requesting..." into a crisp, concrete team request
    let cleaned = raw
      .replace(/^We\s+(?:are|'re)\s+requesting\s+that\s+the\s+(?:IEP\s+)?team\s+(?:document|include):\s*/i, "")
      .replace(/^We\s+(?:are|'re)\s+requesting\s+(?:that\s+)?/i, "")
      .replace(/^We\s+request\s+(?:that\s+the\s+team\s+(?:document|include):\s*|that\s+)?/i, "")
      .replace(/^Please\s+/i, "")
      .replace(/^["'“”]+|["'“”]+$/g, "")
      .trim();

    if (!cleaned) continue;
    cleaned = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
    if (!/[.?!]$/.test(cleaned)) {
      cleaned = `${cleaned}.`;
    }

    if (!isVagueTitleOnlyRequest(cleaned, title)) {
      return cleaned;
    }
  }

  // Last-resort synthesis from section + title + why (still concrete, never bare title)
  const why = stripOuterQuotes(target.whyWeWantIt || "");
  if (why && !isGenericFillerText(why)) {
    const firstSentence = why.split(/(?<=[.?!])\s+/)[0]?.trim() || why;
    if (title) {
      return `Review and update ${title} in the IEP based on current records (${firstSentence.replace(/[.?!]+$/, "")}).`;
    }
    return firstSentence;
  }

  return existingParentAsk || title || "Review this item with the IEP team and document a clear plan in the IEP.";
}

/**
 * Produces plain-language "What we found" strictly from actual evidence/rationale —
 * NEVER falls back to school-directed imperatives like `fullAdvocateScript` ("Please incorporate...").
 */
export function buildPlainWhatWeFound(
  target: Partial<BlueprintTargetVoiceInput>
): string {
  const candidates = [
    target.parentWhatWeFound,
    target.concernWhatWeFoundOrStillNeed,
    target.supportingEvidence,
    target.parentSupportingEvidence,
    target.whyWeWantIt,
  ];

  for (const raw of candidates) {
    const cleaned = stripOuterQuotes(raw || "")
      .replace(/^[•*-]\s*/gm, "")
      .replace(/\s*\n+\s*/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (!cleaned) continue;
    if (isGenericFillerText(cleaned)) continue;
    if (SCHOOL_IMPERATIVE_LEAK_PATTERNS.some((re) => re.test(cleaned))) continue;
    if (/^imported\s+advocate/i.test(cleaned)) continue;
    return cleaned;
  }

  const fallbackWhy = stripOuterQuotes(target.whyWeWantIt || "");
  if (fallbackWhy && !SCHOOL_IMPERATIVE_LEAK_PATTERNS.some((re) => re.test(fallbackWhy))) {
    return fallbackWhy;
  }

  return "";
}

/**
 * Produces plain-language "Why it matters" without bureaucratic filler.
 */
export function buildPlainWhyItMatters(
  target: Partial<BlueprintTargetVoiceInput>
): string {
  const candidates = [
    target.parentWhyWeWantIt,
    target.whyWeWantIt,
  ];
  for (const raw of candidates) {
    const cleaned = stripOuterQuotes(raw || "")
      .replace(/\s+/g, " ")
      .trim();
    if (!cleaned) continue;
    if (isGenericFillerText(cleaned)) continue;
    return cleaned;
  }
  return "";
}

// ── Student Name, Pronoun Safety & Record Fact Extraction ───────────────────

export interface ExtractedStudentFacts {
  studentFirstName: string;
  pronouns: {
    subject: string; // "he" | "she" | "<FirstName>"
    object: string; // "him" | "her" | "<FirstName>"
    possessive: string; // "his" | "her" | "<FirstName>'s"
    isGendered: boolean;
  };
  dates: string[];
  assessments: string[];
  placements: string[];
  scoresAndMetrics: string[];
  serviceAmounts: string[];
  missingFacts: string[];
  evidenceBullets: string[];
  whySentences: string[];
  combinedSourceText: string;
}

export function resolveStudentFirstName(
  studentName?: string,
  sourceText?: string
): string {
  const raw = String(studentName || "").trim();
  if (
    raw &&
    !/^(student|your child|the student|client|unknown)$/i.test(raw)
  ) {
    return raw.split(/\s+/)[0].replace(/[^A-Za-z'-]/g, "") || "your child";
  }

  // Try to detect a possessive student first name from the record itself (e.g., "Jeremiah's IEP")
  if (sourceText) {
    const m = sourceText.match(
      /\b([A-Z][a-z]{2,16})['’]s\s+(?:IEP|reading|math|writing|communication|behavior|present\s+levels|i-?Ready|MAP|evaluation|reevaluation|primary\s+device|documented|classroom)\b/
    );
    if (m && !/^(Parent|Guardian|Teacher|School|Team|Student|District|State|Georgia|Fulton)$/i.test(m[1])) {
      return m[1];
    }
  }

  return "your child";
}

function inferPronounsFromRecords(
  studentFirstName: string,
  sourceText: string
): ExtractedStudentFacts["pronouns"] {
  const heMatches = (sourceText.match(/\b(he|him|his|himself)\b/gi) || []).length;
  const sheMatches = (sourceText.match(/\b(she|her|hers|herself)\b/gi) || []).length;

  if (sheMatches >= 1 && sheMatches > heMatches) {
    return { subject: "she", object: "her", possessive: "her", isGendered: true };
  }
  if (heMatches >= 1 && heMatches > sheMatches) {
    return { subject: "he", object: "him", possessive: "his", isGendered: true };
  }

  const possessive =
    studentFirstName === "your child"
      ? "your child's"
      : studentFirstName.endsWith("s")
      ? `${studentFirstName}'`
      : `${studentFirstName}'s`;

  return {
    subject: studentFirstName,
    object: studentFirstName,
    possessive,
    isGendered: false,
  };
}

export function extractStudentContextFacts(
  target: Partial<BlueprintTargetVoiceInput>,
  studentName?: string
): ExtractedStudentFacts {
  const evidenceRaw = String(target.supportingEvidence || target.parentSupportingEvidence || "");
  const whyRaw = String(target.whyWeWantIt || target.parentWhyWeWantIt || "");
  const foundRaw = String(target.parentWhatWeFound || target.concernWhatWeFoundOrStillNeed || "");
  const askRaw = String(
    target.quickAdvocateSayThis ||
      target.parentWhatWeWant ||
      target.fullAdvocateScript ||
      target.possibleIepWording ||
      ""
  );

  const combinedSourceText = [
    target.targetName,
    target.iepSection,
    foundRaw,
    whyRaw,
    evidenceRaw,
    askRaw,
    target.possibleIepWording,
    ...(target.sources || []),
  ]
    .filter(Boolean)
    .join(" ");

  const studentFirstName = resolveStudentFirstName(studentName, combinedSourceText);
  const pronouns = inferPronounsFromRecords(studentFirstName, combinedSourceText);

  const dates = Array.from(
    new Set(
      combinedSourceText.match(
        /\b(?:(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2},?\s+\d{4}|(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4}|(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2}|\d{1,2}\/\d{1,2}\/\d{2,4}|in\s+(?:January|February|March|April|May|June|July|August|September|October|November|December))\b/gi
      ) || []
    )
  ).map((d) => d.replace(/^in\s+/i, "").trim());

  const assessments = Array.from(
    new Set(
      combinedSourceText.match(
        /\b(?:i-?Ready|MAP\s+Growth|MAP|DIBELS|WISC-V|WIAT-(?:III|IV|4)|Woodcock-Johnson|WJ-IV|BASC-3|Conners|STAR\s+(?:Reading|Math)|GAA\s*2?\.?0?|CELF-5|BOT-2|Beery\s+VMI|Vineland|ABAS-3|GORT-5|CTOPP-2|KTEA-3|FBA)\b/gi
      ) || []
    )
  );

  const placements = Array.from(
    new Set(
      combinedSourceText.match(
        /\b(?:kindergarten|first[- ]grade|second[- ]grade|third[- ]grade|fourth[- ]grade|fifth[- ]grade|sixth[- ]grade|seventh[- ]grade|eighth[- ]grade|K-\d|\d+(?:st|nd|rd|th)[- ]grade)\s+(?:range|level|placement|band)\b/gi
      ) || []
    )
  );

  const scoresAndMetrics = Array.from(
    new Set(
      combinedSourceText.match(
        /\b(?:\d{1,3}(?:st|nd|rd|th)\s+percentile|\d+\s+words?\s+per\s+minute|\d+\s+of\s+\d+(?:\s+trials|\s+opportunities)?|\d{1,3}%|\b(?:VCI|VSI|FRI|WMI|PSI|FSIQ)\s*(?:=|of|:)?\s*\d{2,3}|\bscore(?:d|s)?\s+(?:of\s+)?\d{2,3})\b/gi
      ) || []
    )
  );

  const serviceAmounts = Array.from(
    new Set(
      combinedSourceText.match(
        /\b(?:one\s+\d+[- ]minute\s+[\w\s]{2,20}each\s+(?:semester|month|week)|\d+\s*(?:minutes?|min\.?)\s*(?:per|a|\/|each)?\s*(?:week|weekly|month|monthly|day|daily|semester)|\d+\s*(?:times?|sessions?)\s*(?:per|a|each)\s*(?:week|month|semester)|1:1|one-to-one)\b/gi
      ) || []
    )
  );

  const evidenceBullets = evidenceRaw
    .split(/\r?\n|(?<=[.?!])\s+/)
    .map((line) => line.replace(/^[•*-]\s*/, "").trim())
    .filter((line) => line.length >= 12 && !isGenericFillerText(line));

  const whySentences = whyRaw
    .split(/\r?\n|(?<=[.?!])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 12 && !isGenericFillerText(s));

  const missingFacts = [...evidenceBullets, ...whySentences].filter((s) =>
    /\b(not\s+provided|missing|no\s+(?:current|recent|measurable|defined|baseline|goal|data)|does\s+not\s+(?:include|have|list|specify|show|identify)|doesn['’]t\s+(?:include|have|list|specify|show|identify)|was\s+not\s+included|without\s+a|needs?\s+verification|unclear|isn['’]t\s+clear)\b/i.test(
      s
    )
  );

  return {
    studentFirstName,
    pronouns,
    dates,
    assessments,
    placements,
    scoresAndMetrics,
    serviceAmounts,
    missingFacts,
    evidenceBullets,
    whySentences,
    combinedSourceText,
  };
}

// ── Pre-Save Read-Aloud Quality Gate ────────────────────────────────────────

export interface ReadAloudAuditIssue {
  code:
    | "empty_script"
    | "asks_parent_to_do_school_job"
    | "repeats_title_as_request"
    | "generic_reason_any_child"
    | "cross_student_leakage"
    | "mislabeled_item_type"
    | "unexplained_jargon"
    | "question_discipline"
    | "repetitive_opening"
    | "length_or_readability"
    | "prohibited_terminology";
  message: string;
}

export interface ReadAloudAuditResult {
  passed: boolean;
  issues: ReadAloudAuditIssue[];
  openingStem: string;
}

export function extractOpeningStem(script: string): string {
  const words = String(script || "")
    .trim()
    .replace(/^["'“”]+/, "")
    .toLowerCase()
    .replace(/[^a-z0-9'\s-]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return words.slice(0, 3).join(" ");
}

function splitSentences(text: string): string[] {
  return String(text || "")
    .trim()
    .split(/(?<=[.?!])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Mandatory pre-save check before ANY generated Blueprint script is persisted.
 * Verifies whether the advocate can read the script aloud to a parent as written:
 * - Does not ask the parent to do the school's job or paste school imperatives
 * - Does not repeat the item title as the request
 * - Does not give a generic reason that could apply to any child
 * - Does not carry Deonte's details into another child's case
 * - Uses the actual item type (reserves "possible accommodation" for accommodations)
 * - Ends with one natural, parent-answerable question (observation OR decision, not mashed)
 * - Varies openings across consecutive items
 */
export function auditBlueprintParentScript(params: {
  script: string;
  whatWeWant: string;
  targetName: string;
  studentFirstName: string;
  itemType: ConcreteBlueprintItemType;
  sourceContextText: string;
  previousOpenings?: string[];
}): ReadAloudAuditResult {
  const issues: ReadAloudAuditIssue[] = [];
  const script = String(params.script || "").trim();
  const whatWeWant = String(params.whatWeWant || "").trim();
  const targetName = String(params.targetName || "").trim();
  const studentFirst = String(params.studentFirstName || "").trim();
  const sourceLower = String(params.sourceContextText || "").toLowerCase();
  const openingStem = extractOpeningStem(script);

  if (!script || script.length < 30) {
    issues.push({
      code: "empty_script",
      message: "Generated parent script is missing or too short to read aloud.",
    });
    return { passed: false, issues, openingStem };
  }

  // Rule F: strict brand terminology guardrail
  const prohibitedTitleRe = new RegExp("\\bmast" + "er\\s+(?:iep\\s+)?coa" + "ch(?:ing)?\\b", "i");
  if (prohibitedTitleRe.test(script) || prohibitedTitleRe.test(whatWeWant)) {
    issues.push({
      code: "prohibited_terminology",
      message: "Script contains prohibited brand terminology.",
    });
  }

  // 1. Asks parent to do school's job / pastes school imperatives
  for (const re of SCHOOL_IMPERATIVE_LEAK_PATTERNS) {
    if (re.test(script)) {
      issues.push({
        code: "asks_parent_to_do_school_job",
        message: "Parent script pastes a school-directed instruction or asks the parent to do the school's job.",
      });
      break;
    }
  }

  // 2. Repeats item title as the request
  if (isVagueTitleOnlyRequest(whatWeWant, targetName)) {
    issues.push({
      code: "repeats_title_as_request",
      message: `"What we want to ask for" repeats the vague title ("${targetName}") instead of stating the actual IEP team request.`,
    });
  }
  const normTitle = normalizeCompareKey(targetName);
  if (
    normTitle &&
    normTitle.split(" ").length >= 2 &&
    new RegExp(
      `\\b(?:consider|about|for|add)\\s+${targetName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`,
      "i"
    ).test(script) &&
    script.split(/\s+/).length < 28
  ) {
    issues.push({
      code: "repeats_title_as_request",
      message: "Parent script echoes the item title as the request without explaining what the school would actually do.",
    });
  }

  // 3. Generic filler / robotic template / unexplained jargon
  if (
    GENERIC_FILLER_PATTERNS.some((re) => re.test(script)) ||
    ROBOTIC_LEGACY_PATTERNS.some((re) => re.test(script))
  ) {
    issues.push({
      code: "generic_reason_any_child",
      message: "Script uses generic filler or a robotic template that could apply to any child.",
    });
  }

  if (UNEXPLAINED_JARGON_PATTERNS.some((re) => re.test(script))) {
    issues.push({
      code: "unexplained_jargon",
      message: "Script contains unexplained IEP/legal acronyms instead of everyday spoken words.",
    });
  }

  // Check child-specific grounding when student has a real name or specific facts
  if (
    studentFirst &&
    studentFirst.toLowerCase() !== "your child" &&
    !new RegExp(`\\b${studentFirst.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(script)
  ) {
    issues.push({
      code: "generic_reason_any_child",
      message: `Script never mentions ${studentFirst} by name — feels generic rather than written for this child.`,
    });
  }

  // 4. Cross-student leakage (Deonte's details MUST NEVER carry into another case!)
  if (studentFirst.toLowerCase() !== "deonte" && /\bdeonte\b/i.test(script)) {
    issues.push({
      code: "cross_student_leakage",
      message: "Cross-student leakage detected: mentions 'Deonte' in another student's script.",
    });
  }
  const deonteSignatures: Array<{ phrase: RegExp; key: string }> = [
    { phrase: /\breevaluation\s+in\s+february\b/i, key: "february" },
    { phrase: /\bi-?ready\b/i, key: "ready" },
    { phrase: /\bkindergarten\s+range\b/i, key: "kindergarten" },
    { phrase: /\bfirst[- ]grade\s+range\b/i, key: "first-grade" },
  ];
  for (const sig of deonteSignatures) {
    if (sig.phrase.test(script) && !sourceLower.includes(sig.key)) {
      issues.push({
        code: "cross_student_leakage",
        message: `Script contains ungrounded reference-example detail ("${sig.key}") absent from this child's records.`,
      });
    }
  }

  // 5. Mislabeled item type ("possible accommodation" reserved ONLY for actual accommodations)
  if (
    params.itemType !== "accommodation" &&
    /\bpossible\s+accommodation\b/i.test(script)
  ) {
    issues.push({
      code: "mislabeled_item_type",
      message: `Item type is "${params.itemType}", not an accommodation — do not label it "possible accommodation".`,
    });
  }

  // 6. Question discipline (exactly ONE natural parent-answerable question, separating observation vs decision)
  const questionCount = (script.match(/\?/g) || []).length;
  const sentences = splitSentences(script);
  const lastSentence = sentences[sentences.length - 1] || "";

  if (questionCount !== 1 || !lastSentence.endsWith("?")) {
    issues.push({
      code: "question_discipline",
      message: `Script should end with exactly one parent-answerable question (found ${questionCount}).`,
    });
  } else if (
    /\band\s+(would\s+you\s+like|do\s+you\s+want)\s+me\s+to\s+bring\b/i.test(lastSentence) ||
    /\?\s*.+\?/.test(script)
  ) {
    issues.push({
      code: "question_discipline",
      message: "Keep the parent's observation question separate from asking for a meeting decision.",
    });
  }

  // 7. Length, readability & consecutive opening variety
  const wordCount = script.split(/\s+/).filter(Boolean).length;
  if (sentences.length < 2 || sentences.length > 6 || wordCount < 24 || wordCount > 125) {
    issues.push({
      code: "length_or_readability",
      message: `Script length (${sentences.length} sentences, ${wordCount} words) is outside comfortable read-aloud range.`,
    });
  }

  const recentOpenings = (params.previousOpenings || []).slice(-2);
  const immediatePrev = (params.previousOpenings || []).slice(-1)[0] || "";
  const normalizeStarter = (stem: string) =>
    (stem.split(" ")[0] || "").replace(/['’]s$/i, "");
  const currentFirstWord = normalizeStarter(openingStem);
  const prevFirstWord = normalizeStarter(immediatePrev);
  if (
    openingStem &&
    (recentOpenings.includes(openingStem) ||
      (currentFirstWord && prevFirstWord && currentFirstWord === prevFirstWord))
  ) {
    issues.push({
      code: "repetitive_opening",
      message: `Opening "${openingStem}..." repeats the immediately preceding item's opening starter ("${prevFirstWord}"). Vary how consecutive items open.`,
    });
  }

  return {
    passed: issues.length === 0,
    issues,
    openingStem,
  };
}
