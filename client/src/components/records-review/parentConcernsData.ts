import type { PreparedStudentRecordsBundle } from "../../../../server/services/recordsReviewBundle";

export type ParentConcernStatus =
  | "unaddressed"
  | "in_progress"
  | "awaiting_implementation"
  | "resolved"
  | "archived";

export type ParentConcernPriority = "High" | "Medium" | "Low";

export type ConcernSourceKind = "email" | "call" | "report";

export interface ConcernEvidenceLink {
  id: string;
  kind: ConcernSourceKind;
  label: string;
  date: string;
  refId?: string;
  fileId?: number;
  pageNumber?: number;
}

export interface ParentConcernItem {
  id: string;
  registryId?: number;
  concernCode?: string;
  title: string;
  subtitle: string;
  priority: ParentConcernPriority;
  status: ParentConcernStatus;
  firstRaised: string;
  lastDiscussed: string;
  advocateNotes: string;
  evidence: ConcernEvidenceLink[];
  highlightKeywords: string[];
  // 4-part end-to-end concern tracking fields (populated from ConcernThread)
  originalWords?: string;
  originalSpeaker?: string;
  originalAttributionKind?: "direct_quote" | "parent_written" | "transcript_excerpt" | "advocate_summary";
  croftyProposedInterpretation?: string;
  croftyAlternateReadings?: string[];
  advocateInterpretation?: string;
  advocacyQuestions?: Array<{
    questionKey: string;
    questionText: string;
    whatEvidenceAnswersIt: string;
    whereToLook: string;
    candidateBankId: string | null;
  }>;
  whatEvidenceWouldAnswerIt?: string;
  whereToLook?: string[];
  ambiguityFlag?: boolean;
  ambiguityQuestion?: string;
  evidenceStatus?: "answered" | "partial" | "conflicting" | "missing_evidence" | "unanswered";
  whatWeChecked?: string;
  whatRecordsShow?: string;
  whatRemainsUnknown?: string;
  smallestUsefulRequest?: string;
  proposedBlueprintQuestion?: string;
  proposedWrittenRequest?: string;
  advocateVerificationStatus?: "unverified" | "verified" | "needs_revision";
  parentDecisionStatus?: "pending_discussion" | "confirmed" | "corrected_and_confirmed" | "deferred" | "declined";
  parentCorrectionText?: string;
  parentConfirmedQuestion?: string;
  parentConfirmedWrittenRequest?: string;
  resolutionStatus?: "open" | "awaiting_school_response" | "implementation_pending" | "resolved" | "archived";
  reopenedForReview?: boolean;
  reopenedReason?: string;
  linkedFindingCodes?: string[];
}

export interface Step3ConcernsState {
  concerns: ParentConcernItem[];
  updatedAt?: string;
}

export interface ParentConcernEmailSource {
  id: string;
  from: string;
  date: string;
  subject: string;
  bodyText: string;
  snippet: string;
}

export interface ParentConcernCallSource {
  id: string;
  kind: "discovery_call" | "phone_call";
  title: string;
  date: string;
  participants: string;
  bodyText: string;
}

export interface ParentConcernSourcesPayload {
  studentContactId: number;
  parentName: string | null;
  parentEmail: string | null;
  crmChallenges: string | null;
  crmNotes: string | null;
  emails: ParentConcernEmailSource[];
  calls: ParentConcernCallSource[];
}

export const CONCERN_INDICATOR_KEY: Array<{
  status: ParentConcernStatus;
  lamp: "missing" | "processing" | "attention" | "ready" | "inactive";
  title: string;
  sub: string;
}> = [
  {
    status: "unaddressed",
    lamp: "missing",
    title: "Unaddressed",
    sub: "(Requires Action)",
  },
  {
    status: "in_progress",
    lamp: "processing",
    title: "In Progress",
    sub: "(Currently Being Addressed)",
  },
  {
    status: "awaiting_implementation",
    lamp: "attention",
    title: "Awaiting Implementation",
    sub: "(Agreed, Not Verified)",
  },
  {
    status: "resolved",
    lamp: "ready",
    title: "Resolved",
    sub: "(Verified Complete)",
  },
  {
    status: "archived",
    lamp: "inactive",
    title: "Archived",
    sub: "(No Longer Applicable)",
  },
];

export function mapConcernStatusToLamp(
  status: ParentConcernStatus
): "missing" | "processing" | "attention" | "ready" | "inactive" {
  switch (status) {
    case "unaddressed":
      return "missing";
    case "in_progress":
      return "processing";
    case "awaiting_implementation":
      return "attention";
    case "resolved":
      return "ready";
    default:
      return "inactive";
  }
}

export function formatConcernStatusLabel(status: ParentConcernStatus): string {
  switch (status) {
    case "unaddressed":
      return "Unaddressed";
    case "in_progress":
      return "In Progress";
    case "awaiting_implementation":
      return "Awaiting Implementation";
    case "resolved":
      return "Resolved";
    case "archived":
      return "Archived";
  }
}

export function formatShortConcernDate(raw: string | Date | null | undefined): string {
  if (!raw) {
    return new Date().toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  }
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return String(raw);
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function summarizeConcernSources(evidence: ConcernEvidenceLink[]): string {
  if (!evidence.length) return "Intake Notes";
  const labels = Array.from(
    new Set(
      evidence.map((e) => {
        if (e.kind === "email") return "Parent Email";
        if (e.kind === "call") return e.label.toLowerCase().includes("discovery") ? "Discovery Call" : "Parent Call";
        return e.label.split("—")[0]?.trim() || "Student Record";
      })
    )
  );
  return labels.join(", ");
}

function deriveKeywords(title: string, subtitle: string): string[] {
  const stop = new Set([
    "lack",
    "need",
    "plan",
    "more",
    "with",
    "from",
    "that",
    "this",
    "have",
    "into",
    "expected",
    "current",
    "student",
    "parent",
    "school",
    "support",
    "supports",
  ]);
  const words = `${title} ${subtitle}`
    .split(/[^a-zA-Z0-9]+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 4 && !stop.has(w.toLowerCase()));
  return Array.from(new Set([title.trim(), ...words])).slice(0, 6);
}

const DEFAULT_IEP_CONCERN_TEMPLATES: Array<{
  title: string;
  subtitle: string;
  priority: ParentConcernPriority;
  status: ParentConcernStatus;
  notes: string;
}> = [
  {
    title: "Reading Progress",
    subtitle: "Lack of expected growth in reading despite intervention",
    priority: "High",
    status: "unaddressed",
    notes: "Review baseline reading data, fidelity of intervention, and need for increased instructional intensity or supports.",
  },
  {
    title: "Behavior Supports",
    subtitle: "Inconsistent implementation across settings",
    priority: "High",
    status: "in_progress",
    notes: "Verify BIP/positive behavior supports are implemented consistently across core classes and transitions.",
  },
  {
    title: "Speech Therapy",
    subtitle: "Review service minutes and delivery model",
    priority: "Medium",
    status: "awaiting_implementation",
    notes: "Confirm speech-language minutes, direct vs. consultative delivery, and progress monitoring logs.",
  },
  {
    title: "1:1 / Adult Support",
    subtitle: "Need for increased adult prompting and supervision",
    priority: "High",
    status: "unaddressed",
    notes: "Evaluate classroom observation data and safety/independence triggers requiring dedicated adult support.",
  },
  {
    title: "Sensory Accommodations",
    subtitle: "Update and expand sensory breaks and tools",
    priority: "Medium",
    status: "resolved",
    notes: "Check OT recommendations and confirm sensory accommodations appear clearly in the IEP accommodations page.",
  },
  {
    title: "Communication at School",
    subtitle: "More timely parent-school progress updates",
    priority: "Medium",
    status: "in_progress",
    notes: "Request consistent weekly communication log or check-in cadence with case manager.",
  },
  {
    title: "Training for Staff",
    subtitle: "Disability-specific understanding across staff",
    priority: "Medium",
    status: "awaiting_implementation",
    notes: "Document staff training supports under IDEA Supplementary Aids & Services / Supports for School Personnel.",
  },
  {
    title: "Placement / LRE",
    subtitle: "Evaluate appropriateness of current setting",
    priority: "Low",
    status: "archived",
    notes: "Review continuum of services and verify student receives FAPE in the Least Restrictive Environment.",
  },
];

/**
 * Hydrates Step 03 Parent Concerns from saved session JSON, or initializes from
 * real CRM challenges + synced emails/calls/vault PDFs so the advocate starts with live context.
 */
export function buildInitialStep3ConcernsState(
  savedRaw: unknown,
  sources: ParentConcernSourcesPayload | undefined,
  bundle: PreparedStudentRecordsBundle | undefined
): Step3ConcernsState {
  if (savedRaw && typeof savedRaw === "object") {
    const obj = savedRaw as Partial<Step3ConcernsState>;
    if (Array.isArray(obj.concerns) && obj.concerns.length > 0) {
      return {
        concerns: obj.concerns.map((c, idx) => ({
          ...c,
          id: String(c.id || `concern-${idx + 1}`),
          registryId: typeof c.registryId === "number" ? c.registryId : undefined,
          concernCode: c.concernCode ? String(c.concernCode) : undefined,
          title: String(c.title || "Parent Concern"),
          subtitle: String(c.subtitle || ""),
          priority: c.priority === "High" || c.priority === "Low" ? c.priority : "Medium",
          status:
            c.status === "unaddressed" ||
            c.status === "in_progress" ||
            c.status === "awaiting_implementation" ||
            c.status === "resolved" ||
            c.status === "archived"
              ? c.status
              : "unaddressed",
          firstRaised: String(c.firstRaised || formatShortConcernDate(new Date())),
          lastDiscussed: String(c.lastDiscussed || formatShortConcernDate(new Date())),
          advocateNotes: String(c.advocateNotes || ""),
          evidence: Array.isArray(c.evidence) ? c.evidence : [],
          highlightKeywords:
            Array.isArray(c.highlightKeywords) && c.highlightKeywords.length > 0
              ? c.highlightKeywords
              : deriveKeywords(String(c.title || ""), String(c.subtitle || "")),
        })),
        updatedAt: obj.updatedAt,
      };
    }
  }

  const today = formatShortConcernDate(new Date());
  const firstEmail = sources?.emails?.[0];
  const firstCall = sources?.calls?.[0];
  const firstPdf =
    bundle?.documents.find((d) => d.isPdf && /progress|concern/i.test(d.fileName)) ??
    bundle?.documents.find((d) => d.isPdf && d.recordGroup === "current_iep") ??
    bundle?.documents.find((d) => d.isPdf);

  const defaultEvidence: ConcernEvidenceLink[] = [];
  if (firstEmail) {
    defaultEvidence.push({
      id: `ev-email-${firstEmail.id}`,
      kind: "email",
      label: `Email — ${formatShortConcernDate(firstEmail.date)}`,
      date: formatShortConcernDate(firstEmail.date),
      refId: firstEmail.id,
    });
  }
  if (firstCall) {
    defaultEvidence.push({
      id: `ev-call-${firstCall.id}`,
      kind: "call",
      label: `${firstCall.kind === "discovery_call" ? "Discovery Call" : "Parent Call"} — ${formatShortConcernDate(firstCall.date)}`,
      date: formatShortConcernDate(firstCall.date),
      refId: firstCall.id,
    });
  }
  if (firstPdf) {
    const shortDoc = /progress/i.test(firstPdf.fileName)
      ? "Progress Report"
      : firstPdf.recordGroup === "current_iep"
      ? "Current IEP"
      : firstPdf.documentType || "Student Record";
    defaultEvidence.push({
      id: `ev-rep-${firstPdf.fileId}`,
      kind: "report",
      label: `${shortDoc} — ${firstPdf.documentDate || today}`,
      date: firstPdf.documentDate || today,
      fileId: firstPdf.fileId,
      pageNumber: 1,
    });
  }

  // Parse student's real CRM challenges if recorded (comma / semicolon / newline separated)
  const rawChallenges = (sources?.crmChallenges || "")
    .split(/[\n;]+|,\s+(?=[A-Z0-9])/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 3);

  const items: ParentConcernItem[] = [];
  const usedTitles = new Set<string>();

  for (let i = 0; i < rawChallenges.length && items.length < 8; i++) {
    const raw = rawChallenges[i];
    const title = raw.length > 42 ? `${raw.slice(0, 39).trim()}…` : raw;
    usedTitles.add(title.toLowerCase());
    items.push({
      id: `crm-concern-${i + 1}`,
      title,
      subtitle: raw.length > 42 ? raw : "Logged from student intake profile",
      priority: i < 2 ? "High" : "Medium",
      status: "unaddressed",
      firstRaised: firstEmail ? formatShortConcernDate(firstEmail.date) : today,
      lastDiscussed: firstCall ? formatShortConcernDate(firstCall.date) : today,
      advocateNotes: sources?.crmNotes
        ? `Intake context: ${sources.crmNotes.slice(0, 260)}`
        : "Document parent concern in their own voice and verify whether current IEP goals, services, and accommodations address it.",
      evidence: i === 0 ? defaultEvidence : defaultEvidence.slice(0, 1),
      highlightKeywords: deriveKeywords(title, raw),
    });
  }

  // Never fabricate default template concerns (or pre-resolved concerns) when none exist yet
  return { concerns: items };
}
