import type { PreparedStudentRecordsBundle } from "../../../../server/services/recordsReviewBundle";

export type IepSectionLampStatus =
  | "compliant"
  | "review"
  | "concern"
  | "improved"
  | "na";

export type AdvocateDeterminationChoice = "confirm" | "clarify" | "dismiss" | null;

export type SmartLetterStatus = "met" | "review" | "missing";

export type KeyChangeDirection =
  | "Increased"
  | "Added"
  | "Changed"
  | "Decreased"
  | "No Change";

export interface IepObservationItem {
  id: string;
  severity: "warning" | "concern" | "ok";
  text: string;
}

export interface IepSectionAnalysisItem {
  id: string;
  shortTitle: string;
  fullTitle: string;
  iconKey:
    | "plaafp"
    | "eligibility"
    | "goals"
    | "progress"
    | "accommodations"
    | "modifications"
    | "aids"
    | "services"
    | "lre"
    | "esy"
    | "transition"
    | "special";
  status: IepSectionLampStatus;
  whatIepSays: string;
  observations: IepObservationItem[];
  determination: AdvocateDeterminationChoice;
  advocateNote: string;
}

export interface SmartGoalItem {
  id: string;
  title: string;
  summary: string;
  S: SmartLetterStatus;
  M: SmartLetterStatus;
  A: SmartLetterStatus;
  R: SmartLetterStatus;
  T: SmartLetterStatus;
}

export interface IepKeyChangeRow {
  id: string;
  category: string;
  description: string;
  direction: KeyChangeDirection;
}

export interface Step5IepAnalysisState {
  currentIepDate: string;
  previousIepDate: string;
  sections: IepSectionAnalysisItem[];
  goals: SmartGoalItem[];
  keyChanges: IepKeyChangeRow[];
  updatedAt?: string;
}

export const IEP_INDICATOR_KEY: Array<{
  status: IepSectionLampStatus;
  lamp: "ready" | "attention" | "missing" | "processing" | "inactive";
  title: string;
}> = [
  { status: "compliant", lamp: "ready", title: "= Compliant / Supported" },
  { status: "review", lamp: "attention", title: "= Review / Clarify" },
  { status: "concern", lamp: "missing", title: "= Concern / Possible Issue" },
  { status: "improved", lamp: "processing", title: "= Improved / Positive Change" },
  { status: "na", lamp: "inactive", title: "= Not Applicable" },
];

export const SMART_CRITERIA: Array<{
  key: "S" | "M" | "A" | "R" | "T";
  label: string;
}> = [
  { key: "S", label: "Specific" },
  { key: "M", label: "Measurable" },
  { key: "A", label: "Achievable" },
  { key: "R", label: "Relevant" },
  { key: "T", label: "Time-bound" },
];

export function mapIepStatusToLamp(
  status: IepSectionLampStatus
): "ready" | "attention" | "missing" | "processing" | "inactive" {
  switch (status) {
    case "compliant":
      return "ready";
    case "review":
      return "attention";
    case "concern":
      return "missing";
    case "improved":
      return "processing";
    default:
      return "inactive";
  }
}

export function mapSmartStatusToLamp(
  status: SmartLetterStatus
): "ready" | "attention" | "missing" {
  if (status === "met") return "ready";
  if (status === "review") return "attention";
  return "missing";
}

export function cycleSmartStatus(curr: SmartLetterStatus): SmartLetterStatus {
  if (curr === "met") return "review";
  if (curr === "review") return "missing";
  return "met";
}

export function cycleKeyChangeDirection(curr: KeyChangeDirection): KeyChangeDirection {
  const order: KeyChangeDirection[] = [
    "Increased",
    "Added",
    "Changed",
    "Decreased",
    "No Change",
  ];
  const idx = order.indexOf(curr);
  return order[(idx + 1) % order.length];
}

export function formatIepDate(raw: string | null | undefined, fallback: string): string {
  if (!raw || !raw.trim()) return fallback;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw.trim();
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

/**
 * Hydrates Step 05 IEP Analysis from saved session JSON, or initializes all 12 IDEA IEP
 * sections, SMART Goals, and IEP Comparison metadata from the student's live Vault records.
 */
export function buildInitialStep5IepAnalysisState(
  savedRaw: unknown,
  student:
    | {
        firstName?: string | null;
        fullName?: string | null;
        gradeLevel?: string | null;
        iepEligibility?: string | null;
        challenges?: string | null;
      }
    | undefined,
  bundle: PreparedStudentRecordsBundle | undefined
): Step5IepAnalysisState {
  if (savedRaw && typeof savedRaw === "object") {
    const obj = savedRaw as Partial<Step5IepAnalysisState>;
    if (Array.isArray(obj.sections) && obj.sections.length > 0) {
      return {
        currentIepDate: obj.currentIepDate || "Current IEP",
        previousIepDate: obj.previousIepDate || "Previous IEP",
        sections: obj.sections,
        goals: Array.isArray(obj.goals) && obj.goals.length > 0 ? obj.goals : buildDefaultGoals(student),
        keyChanges:
          Array.isArray(obj.keyChanges) && obj.keyChanges.length > 0
            ? obj.keyChanges
            : buildDefaultKeyChanges(),
        updatedAt: obj.updatedAt,
      };
    }
  }

  const docs = bundle?.documents ?? [];
  const currentIep = docs.find((d) => d.recordGroup === "current_iep");
  const prevIep = docs.find((d) => d.recordGroup === "historical_iep");

  const firstName = student?.firstName?.trim() || student?.fullName?.split(" ")[0] || "The student";
  const grade = student?.gradeLevel?.trim() || "current grade";
  const eligibility = student?.iepEligibility?.trim() || "Verify IDEA eligibility category";
  const challenges =
    student?.challenges?.trim() ||
    "reading comprehension, written expression, and structured explicit instruction";

  const sections: IepSectionAnalysisItem[] = [
    {
      id: "plaafp",
      shortTitle: "Present Levels (PLAAFP)",
      fullTitle: "Present Levels of Academic Achievement and Functional Performance (PLAAFP)",
      iconKey: "plaafp",
      status: "compliant",
      whatIepSays: `${firstName} works in ${grade} with supports, demonstrates needs in ${challenges}, and benefits from structured, explicit instruction and visual supports.`,
      observations: [
        {
          id: "obs-1",
          severity: "warning",
          text: "Need area is noted, but exact baseline impact on grade-level standards should be quantified with recent data.",
        },
        {
          id: "obs-2",
          severity: "warning",
          text: "Check whether work samples, progress probe scores, and current performance levels are included for every identified need.",
        },
        {
          id: "obs-3",
          severity: "ok",
          text: "Student strengths are documented and connect to evaluation findings.",
        },
      ],
      determination: "confirm",
      advocateNote: "",
    },
    {
      id: "eligibility",
      shortTitle: "Eligibility",
      fullTitle: "IDEA Disability Category & Eligibility Determination",
      iconKey: "eligibility",
      status: "compliant",
      whatIepSays: `Primary eligibility on file: ${eligibility}. Confirm secondary eligibility categories match all evaluation findings.`,
      observations: [
        {
          id: "el-1",
          severity: "ok",
          text: "Primary eligibility category is documented in the student profile.",
        },
        {
          id: "el-2",
          severity: "warning",
          text: "Verify whether all areas of suspected disability from outside or school evaluations are reflected.",
        },
      ],
      determination: null,
      advocateNote: "",
    },
    {
      id: "annual_goals",
      shortTitle: "Annual Goals",
      fullTitle: "Measurable Annual IEP Goals & Benchmarks",
      iconKey: "goals",
      status: "review",
      whatIepSays: "Inspect each annual goal using the SMART Goal Inspector on the right to verify baseline data, measurable criteria, mastery schedule, and alignment to PLAAFP needs.",
      observations: [
        {
          id: "ag-1",
          severity: "warning",
          text: "Check whether every goal specifies an objective baseline, target percentage/accuracy, and measurement instrument.",
        },
        {
          id: "ag-2",
          severity: "concern",
          text: "Confirm no identified area of need in PLAAFP is missing a corresponding measurable annual goal.",
        },
      ],
      determination: null,
      advocateNote: "",
    },
    {
      id: "progress_monitoring",
      shortTitle: "Progress Monitoring",
      fullTitle: "Progress Monitoring Method & Parent Reporting Schedule",
      iconKey: "progress",
      status: "compliant",
      whatIepSays: "Progress toward annual goals is reported concurrently with report cards via curriculum-based probes and work samples.",
      observations: [
        {
          id: "pm-1",
          severity: "ok",
          text: "Reporting frequency aligns with district grading periods.",
        },
        {
          id: "pm-2",
          severity: "warning",
          text: "Confirm raw probe data graphs (not narrative-only summaries) are shared with parents.",
        },
      ],
      determination: null,
      advocateNote: "",
    },
    {
      id: "accommodations",
      shortTitle: "Accommodations",
      fullTitle: "Classroom & Statewide Testing Accommodations",
      iconKey: "accommodations",
      status: "compliant",
      whatIepSays: "Extended time, read-aloud/text-to-speech, graphic organizers, preferential seating, and chunked assignments across instructional & assessment settings.",
      observations: [
        {
          id: "ac-1",
          severity: "ok",
          text: "Key accommodations are listed; verify exact frequency, location, and testing parity.",
        },
        {
          id: "ac-2",
          severity: "warning",
          text: "Check for vague terms like 'as needed' or 'when appropriate' that weaken enforceability.",
        },
      ],
      determination: null,
      advocateNote: "",
    },
    {
      id: "modifications",
      shortTitle: "Modifications",
      fullTitle: "Program Modifications & Curriculum Alterations",
      iconKey: "modifications",
      status: "na",
      whatIepSays: "Student participates in standard grade-level curriculum with accommodations; no diploma-track curriculum modifications indicated unless specified.",
      observations: [
        {
          id: "md-1",
          severity: "ok",
          text: "Verify modifications are not unintentionally reducing grade-level standards or diploma access.",
        },
      ],
      determination: null,
      advocateNote: "",
    },
    {
      id: "supplementary_aids",
      shortTitle: "Supplementary Aids",
      fullTitle: "Supplementary Aids, Services & Supports for School Personnel",
      iconKey: "aids",
      status: "compliant",
      whatIepSays: "Visual schedules, sensory tools, assistive technology supports, and consultative staff coaching/training supports.",
      observations: [
        {
          id: "sa-1",
          severity: "warning",
          text: "Verify staff training supports requested by parents or evaluators are explicitly written in this section.",
        },
      ],
      determination: null,
      advocateNote: "",
    },
    {
      id: "services",
      shortTitle: "Services (SPED & Related)",
      fullTitle: "Special Education & Related Services Delivery Grid",
      iconKey: "services",
      status: "compliant",
      whatIepSays: "Review exact minutes/sessions per week, setting (push-in vs. pull-out), provider role, start/end dates, and related services (SLP, OT, PT, counseling).",
      observations: [
        {
          id: "sv-1",
          severity: "warning",
          text: "Check that service frequency and duration match evaluator intensity recommendations.",
        },
      ],
      determination: null,
      advocateNote: "",
    },
    {
      id: "placement_lre",
      shortTitle: "Placement / LRE",
      fullTitle: "Placement Continuum & Least Restrictive Environment (LRE)",
      iconKey: "lre",
      status: "compliant",
      whatIepSays: "General education classroom with specialized pull-out/co-taught supports; review LRE justification statement.",
      observations: [
        {
          id: "lr-1",
          severity: "ok",
          text: "Verify removal from general education is clearly justified and strictly necessary for FAPE.",
        },
      ],
      determination: null,
      advocateNote: "",
    },
    {
      id: "esy",
      shortTitle: "ESY",
      fullTitle: "Extended School Year (ESY) Eligibility & Data Review",
      iconKey: "esy",
      status: "na",
      whatIepSays: "Confirm IEP team considered regression/recoupment data, emerging skills, and critical point of instruction rather than blankly checking 'No'.",
      observations: [
        {
          id: "es-1",
          severity: "warning",
          text: "Verify individualized regression/recoupment data was documented for ESY decision.",
        },
      ],
      determination: null,
      advocateNote: "",
    },
    {
      id: "transition",
      shortTitle: "Transition Planning",
      fullTitle: "Secondary Transition Assessment, Postsecondary Goals & Services",
      iconKey: "transition",
      status: "review",
      whatIepSays: "Required by age 16 federally (or younger by state law — e.g., age 14/grade 8 in many states). Confirm age-appropriate transition assessments.",
      observations: [
        {
          id: "tr-1",
          severity: "warning",
          text: "Confirm whether state transition age threshold applies for this student's grade/DOB.",
        },
      ],
      determination: null,
      advocateNote: "",
    },
    {
      id: "special_factors",
      shortTitle: "Special Factors",
      fullTitle: "IDEA Special Factors (Behavior, LEP, Blind/Deaf, Communication, AT)",
      iconKey: "special",
      status: "compliant",
      whatIepSays: "Verify each statutory Special Factor under 34 C.F.R. §300.324(a)(2) (Behavior/BIP, Assistive Technology, Communication) is accurately checked and addressed.",
      observations: [
        {
          id: "sf-1",
          severity: "ok",
          text: "Confirm Assistive Technology and Behavioral Supports checkboxes match student needs.",
        },
      ],
      determination: null,
      advocateNote: "",
    },
  ];

  return {
    currentIepDate: currentIep ? formatIepDate(currentIep.documentDate, "Current IEP") : "Current IEP",
    previousIepDate: prevIep ? formatIepDate(prevIep.documentDate, "Prior IEP") : "Prior IEP",
    sections,
    goals: buildDefaultGoals(student),
    keyChanges: buildDefaultKeyChanges(),
  };
}

function buildDefaultGoals(
  student: { firstName?: string | null; fullName?: string | null } | undefined
): SmartGoalItem[] {
  const firstName = student?.firstName?.trim() || student?.fullName?.split(" ")[0] || "Student";
  return [
    {
      id: "goal-1",
      title: "Reading Decoding & Fluency",
      summary: `${firstName} will read grade-level instructional passages with 92% decoding accuracy and 110 WCPM on 4 of 5 bi-weekly curriculum probes by annual review.`,
      S: "met",
      M: "met",
      A: "met",
      R: "met",
      T: "met",
    },
    {
      id: "goal-2",
      title: "Reading Comprehension",
      summary: `${firstName} will improve reading comprehension from 70% to 85% accuracy on grade-level passages, as measured by weekly probes, by the annual IEP review date.`,
      S: "met",
      M: "met",
      A: "review",
      R: "met",
      T: "missing",
    },
    {
      id: "goal-3",
      title: "Written Expression",
      summary: `${firstName} will plan and compose a structured 3-paragraph response with topic sentence, supporting details, and conventions scoring 80% on rubric in 3 of 4 trials.`,
      S: "met",
      M: "review",
      A: "met",
      R: "met",
      T: "review",
    },
    {
      id: "goal-4",
      title: "Self-Regulation & Task Initiation",
      summary: `${firstName} will independently initiate classroom tasks within 3 minutes using a visual checklist and approved break card in 4 of 5 observed sessions.`,
      S: "met",
      M: "met",
      A: "met",
      R: "met",
      T: "review",
    },
  ];
}

function buildDefaultKeyChanges(): IepKeyChangeRow[] {
  return [
    {
      id: "chg-services",
      category: "Services",
      description: "Reading support frequency / minutes",
      direction: "Increased",
    },
    {
      id: "chg-accomm",
      category: "Accommodations",
      description: "Added text-to-speech & extended time",
      direction: "Added",
    },
    {
      id: "chg-goals",
      category: "Annual Goals",
      description: "Review revised, new, and discontinued goals",
      direction: "Changed",
    },
    {
      id: "chg-placement",
      category: "Placement",
      description: "Remains General Education (LRE)",
      direction: "No Change",
    },
  ];
}
