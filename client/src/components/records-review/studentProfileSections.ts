import type { PreparedStudentRecordsBundle } from "../../../../server/services/recordsReviewBundle";

export type ProfileSectionId =
  | "identity"
  | "eligibility"
  | "diagnoses"
  | "history"
  | "program"
  | "strengths"
  | "needs"
  | "dates";

export type ProfileSectionStatus =
  | "verified"
  | "in_review"
  | "needs_correction"
  | "insufficient"
  | "not_reviewed";

export interface ProfileSectionFieldDef {
  key: string;
  label: string;
  placeholder: string;
  icon: "user" | "calendar" | "grad" | "school" | "district" | "lang" | "shield" | "heart" | "book" | "star" | "alert" | "clock";
}

export interface ProfileSectionDef {
  id: ProfileSectionId;
  label: string;
  heading: string;
  highlightKeywords: string[];
  fields: ProfileSectionFieldDef[];
}

export interface ProfileSourceCitation {
  fileId: number;
  fileName: string;
  shortLabel: string;
  pageNumber: number;
}

export interface Step2ProfileState {
  statuses: Record<ProfileSectionId, ProfileSectionStatus>;
  values: Record<ProfileSectionId, Record<string, string>>;
  sources: Record<ProfileSectionId, ProfileSourceCitation[]>;
  correctionNotes: Record<ProfileSectionId, string>;
}

export interface RreStudentProfileData {
  id: number;
  firstName: string | null;
  lastName: string | null;
  fullName: string;
  caseId: string | null;
  dateOfBirth?: string | null;
  gradeLevel: string | null;
  schoolName: string | null;
  countyDistrict?: string | null;
  iepEligibility?: string | null;
  diagnosis?: string | null;
  medicalDiagnoses?: string | null;
  challenges?: string | null;
  previousSchool?: string | null;
  goingToSchool?: string | null;
  planType?: string | null;
}

export const PROFILE_SECTIONS: ProfileSectionDef[] = [
  {
    id: "identity",
    label: "Student Identity",
    heading: "STUDENT IDENTITY",
    highlightKeywords: ["student information", "date of birth", "dob", "grade", "school", "district", "language", "student name"],
    fields: [
      { key: "fullName", label: "Full Name", placeholder: "Student full legal name", icon: "user" },
      { key: "dateOfBirth", label: "Date of Birth", placeholder: "e.g. Mar 14, 2014", icon: "calendar" },
      { key: "grade", label: "Grade", placeholder: "e.g. 7th Grade", icon: "grad" },
      { key: "school", label: "School", placeholder: "Current school name", icon: "school" },
      { key: "district", label: "District", placeholder: "School district / county", icon: "district" },
      { key: "primaryLanguage", label: "Primary Language", placeholder: "e.g. English", icon: "lang" },
    ],
  },
  {
    id: "eligibility",
    label: "Eligibility",
    heading: "ELIGIBILITY",
    highlightKeywords: ["eligibility", "primary disability", "secondary", "category", "idea", "504", "eligible"],
    fields: [
      { key: "planType", label: "Plan Type", placeholder: "IEP / 504 Plan / Evaluation Pending", icon: "shield" },
      { key: "primaryCategory", label: "Primary Eligibility", placeholder: "e.g. Specific Learning Disability, OHI, Autism", icon: "shield" },
      { key: "secondaryCategory", label: "Secondary Category", placeholder: "Optional secondary eligibility", icon: "shield" },
      { key: "initialEligibilityDate", label: "Initial Eligibility", placeholder: "Date first found eligible", icon: "calendar" },
    ],
  },
  {
    id: "diagnoses",
    label: "Diagnoses",
    heading: "DIAGNOSES",
    highlightKeywords: ["diagnosis", "diagnoses", "adhd", "autism", "dyslexia", "anxiety", "speech", "medical", "clinical"],
    fields: [
      { key: "medicalDiagnoses", label: "Medical Diagnoses", placeholder: "Clinical / medical diagnoses on record", icon: "heart" },
      { key: "educationalImpact", label: "Educational Impact", placeholder: "How diagnoses affect classroom learning", icon: "alert" },
      { key: "outsideEvaluators", label: "Outside Evaluators", placeholder: "Private psychologists, speech/OT clinics", icon: "user" },
    ],
  },
  {
    id: "history",
    label: "Educational History",
    heading: "EDUCATIONAL HISTORY",
    highlightKeywords: ["history", "previous school", "attendance", "retention", "background", "educational"],
    fields: [
      { key: "currentSchool", label: "Current School", placeholder: "Current school & tenure", icon: "school" },
      { key: "previousSchool", label: "Previous School", placeholder: "Prior school(s) attended", icon: "school" },
      { key: "transitionSchool", label: "Next / Transition", placeholder: "Upcoming grade/school transition", icon: "grad" },
      { key: "historyNotes", label: "History Notes", placeholder: "Attendance, transfers, prior interventions", icon: "book" },
    ],
  },
  {
    id: "program",
    label: "Current Program",
    heading: "CURRENT PROGRAM",
    highlightKeywords: ["placement", "lre", "services", "accommodations", "minutes", "speech", "occupational", "esy", "least restrictive"],
    fields: [
      { key: "lrePlacement", label: "Placement / LRE", placeholder: "General Ed, Co-Taught, Resource, Self-Contained", icon: "book" },
      { key: "coreServices", label: "Special Ed Services", placeholder: "Subject areas, frequency & minutes", icon: "clock" },
      { key: "relatedServices", label: "Related Services", placeholder: "Speech, OT, PT, Counseling, AT", icon: "heart" },
      { key: "esyStatus", label: "ESY / Supports", placeholder: "Extended School Year & key accommodations", icon: "shield" },
    ],
  },
  {
    id: "strengths",
    label: "Strengths",
    heading: "STRENGTHS",
    highlightKeywords: ["strength", "strengths", "interests", "motivators", "excels", "positive", "enjoys"],
    fields: [
      { key: "academicStrengths", label: "Academic Strengths", placeholder: "Subject areas where student excels", icon: "star" },
      { key: "socialStrengths", label: "Social / Emotional", placeholder: "Peer strengths, empathy, creativity", icon: "heart" },
      { key: "motivators", label: "Interests & Motivators", placeholder: "Preferred activities & reinforcers", icon: "star" },
    ],
  },
  {
    id: "needs",
    label: "Areas of Need",
    heading: "AREAS OF NEED",
    highlightKeywords: ["area of need", "areas of need", "deficit", "weakness", "challenge", "concern", "struggle", "below grade"],
    fields: [
      { key: "primaryChallenges", label: "Primary Challenges", placeholder: "Core educational & functional barriers", icon: "alert" },
      { key: "academicNeeds", label: "Academic Needs", placeholder: "Reading, writing, math, processing", icon: "book" },
      { key: "behavioralSensory", label: "Behavior / Sensory", placeholder: "Attention, executive functioning, sensory", icon: "alert" },
    ],
  },
  {
    id: "dates",
    label: "Important Dates",
    heading: "IMPORTANT DATES",
    highlightKeywords: ["annual review", "reevaluation", "triennial", "iep date", "meeting date", "implementation", "duration"],
    fields: [
      { key: "currentIepDate", label: "Current IEP Date", placeholder: "Date of active IEP", icon: "calendar" },
      { key: "annualReviewDue", label: "Annual Review Due", placeholder: "Next annual IEP deadline", icon: "calendar" },
      { key: "triennialDue", label: "Triennial Re-Eval Due", placeholder: "3-year re-evaluation deadline", icon: "clock" },
      { key: "nextMeeting", label: "Next Meeting", placeholder: "Upcoming IEP / 504 meeting date", icon: "calendar" },
    ],
  },
];

export function mapStatusToLamp(
  status: ProfileSectionStatus
): "ready" | "processing" | "attention" | "missing" | "inactive" {
  switch (status) {
    case "verified":
      return "ready";
    case "in_review":
      return "processing";
    case "needs_correction":
      return "attention";
    case "insufficient":
      return "missing";
    default:
      return "inactive";
  }
}

export function formatStatusPillLabel(status: ProfileSectionStatus): string {
  switch (status) {
    case "verified":
      return "Verified";
    case "in_review":
      return "In Review";
    case "needs_correction":
      return "Needs Correction";
    case "insufficient":
      return "Insufficient Info";
    default:
      return "Pending";
  }
}

export function computeAgeFromDob(dob: string | null | undefined): string | null {
  if (!dob) return null;
  const d = new Date(dob);
  if (Number.isNaN(d.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - d.getFullYear();
  const m = now.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) age -= 1;
  return age >= 0 && age < 35 ? String(age) : null;
}

export function buildInitialStep2State(
  student: RreStudentProfileData | undefined,
  bundle: PreparedStudentRecordsBundle | undefined,
  savedRaw: unknown
): Step2ProfileState {
  const currentIep = bundle?.documents.find((d) => d.recordGroup === "current_iep") ?? bundle?.documents[0];
  const defaultSource: ProfileSourceCitation[] = currentIep
    ? [
        {
          fileId: currentIep.fileId,
          fileName: currentIep.fileName,
          shortLabel:
            currentIep.recordGroup === "current_iep"
              ? "IEP (Current)"
              : currentIep.documentType || "Student Record",
          pageNumber: 1,
        },
      ]
    : [];

  const defaultValues: Record<ProfileSectionId, Record<string, string>> = {
    identity: {
      fullName: student?.fullName || "",
      dateOfBirth: student?.dateOfBirth || "",
      grade: student?.gradeLevel || "",
      school: student?.schoolName || "",
      district: student?.countyDistrict || "",
      primaryLanguage: "English",
    },
    eligibility: {
      planType: student?.planType || "",
      primaryCategory: student?.iepEligibility || "",
      secondaryCategory: "",
      initialEligibilityDate: "",
    },
    diagnoses: {
      medicalDiagnoses: student?.medicalDiagnoses || student?.diagnosis || "",
      educationalImpact: student?.challenges || "",
      outsideEvaluators: "",
    },
    history: {
      currentSchool: student?.schoolName || "",
      previousSchool: student?.previousSchool || "",
      transitionSchool: student?.goingToSchool || "",
      historyNotes: "",
    },
    program: {
      lrePlacement: "",
      coreServices: "",
      relatedServices: "",
      esyStatus: "",
    },
    strengths: {
      academicStrengths: "",
      socialStrengths: "",
      motivators: "",
    },
    needs: {
      primaryChallenges: student?.challenges || "",
      academicNeeds: "",
      behavioralSensory: "",
    },
    dates: {
      currentIepDate: currentIep?.documentDate || "",
      annualReviewDue: "",
      triennialDue: "",
      nextMeeting: "",
    },
  };

  const defaultStatuses: Record<ProfileSectionId, ProfileSectionStatus> = {
    identity: "in_review",
    eligibility: "not_reviewed",
    diagnoses: "not_reviewed",
    history: "not_reviewed",
    program: "not_reviewed",
    strengths: "not_reviewed",
    needs: "not_reviewed",
    dates: "not_reviewed",
  };

  const defaultSources: Record<ProfileSectionId, ProfileSourceCitation[]> = {
    identity: [...defaultSource],
    eligibility: [...defaultSource],
    diagnoses: [...defaultSource],
    history: [],
    program: [...defaultSource],
    strengths: [],
    needs: [],
    dates: [...defaultSource],
  };

  const defaultNotes: Record<ProfileSectionId, string> = {
    identity: "",
    eligibility: "",
    diagnoses: "",
    history: "",
    program: "",
    strengths: "",
    needs: "",
    dates: "",
  };

  if (!savedRaw || typeof savedRaw !== "object") {
    return {
      statuses: defaultStatuses,
      values: defaultValues,
      sources: defaultSources,
      correctionNotes: defaultNotes,
    };
  }

  const s = savedRaw as Partial<Step2ProfileState>;
  const mergedValues = { ...defaultValues };
  for (const sec of PROFILE_SECTIONS) {
    mergedValues[sec.id] = {
      ...defaultValues[sec.id],
      ...(s.values?.[sec.id] || {}),
    };
  }

  return {
    statuses: { ...defaultStatuses, ...(s.statuses || {}) },
    values: mergedValues,
    sources: { ...defaultSources, ...(s.sources || {}) },
    correctionNotes: { ...defaultNotes, ...(s.correctionNotes || {}) },
  };
}
