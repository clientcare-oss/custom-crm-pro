export type ActionStatus =
  | "DRAFT_IN_PROGRESS"
  | "NEEDS_YOUR_REVIEW"
  | "READY_FOR_SIGNATURE"
  | "WAITING_ON_WAYPOINT"
  | "READY_TO_SEND"
  | "SENT"
  | "COMPLETED";

export type ActionResponsibility = "CLIENT" | "WAYPOINT" | "SCHOOL" | "NONE";
export type ActionFilterKey = "ALL" | "NEEDS_YOU" | "IN_PROGRESS" | "COMPLETED";

export interface ActionItem {
  id: string;
  title: string;
  category: string;
  description: string;
  status: ActionStatus;
  responsibility: ActionResponsibility;
  lastUpdated: string;
  isCompleted: boolean;
  savedToVault: boolean;
  vaultDocumentTitle?: string;
  vaultCategory?: string;
  isWaypointInitiated?: boolean;
  contentDraft?: string;
  notesFromAdvocate?: string;
  clientNotes?: string;
  signedAt?: string;
  sentAt?: string;
}

export interface PermittedClientAction {
  id: string;
  title: string;
  category: string;
  description: string;
  iconSrc: string;
}

export const ACTION_CENTER_ICONS = {
  briefcase: "/assets/portal-explore/explore-icon-action-center.png",
  vault: "/assets/portal-renewal/renewal-icon-vault.png",
  pen: "/assets/portal-action-center/action-icon-fountain-pen.png",
  dossier: "/assets/portal-action-center/action-icon-sealed-letter.png",
  check: "/assets/portal-explore/explore-icon-tasks.png",
} as const;

export const DEFAULT_ACTION_ITEMS: ActionItem[] = [
  {
    id: "act-1",
    title: "Notify School of Advocate",
    category: "Advocate Notice",
    description:
      "Formal written notice to the principal and IEP team confirming Waypoint Advocates as your designated advocate.",
    status: "NEEDS_YOUR_REVIEW",
    responsibility: "CLIENT",
    lastUpdated: "Sep 2, 2026",
    isCompleted: false,
    savedToVault: false,
    notesFromAdvocate:
      "Please review the school contacts and confirm you are comfortable with Waypoint speaking directly with the case manager.",
    contentDraft: `To: Principal & Special Education Department
School District: Fulton County Schools
Student: Liam Jenkins (DOB: 05/14/2016)

Dear IEP Team Members,

This letter serves as formal notification that we have retained Waypoint Advocates (Lead Special Education Advocates) to assist our family with all educational planning, ARD/IEP committee meetings, and 504 accommodation reviews.

Please include Waypoint Advocates (clientcare@waypointadvocates.com) on all written notices, meeting invitations, evaluations, and progress reports regarding Liam.

Sincerely,
The Jenkins Family`,
  },
  {
    id: "act-2",
    title: "Request an Evaluation",
    category: "Evaluation Request",
    description:
      "Written request for a comprehensive psychoeducational and occupational therapy evaluation in all areas of suspected disability.",
    status: "DRAFT_IN_PROGRESS",
    responsibility: "WAYPOINT",
    lastUpdated: "Sep 1, 2026",
    isCompleted: false,
    savedToVault: false,
    notesFromAdvocate:
      "Waypoint is compiling the IDEA 34 CFR § 300.304 citations and sensory processing concerns for your review.",
    contentDraft:
      "Comprehensive evaluation request is currently being prepared by Waypoint Advocates so all suspected sensory and executive-functioning needs are evaluated under state timeline guidelines.",
  },
  {
    id: "act-3",
    title: "Parent Concerns Statement",
    category: "Parent Statement",
    description:
      "Your family observations, sensory triggers, and academic priorities to be added directly into the IEP.",
    status: "NEEDS_YOUR_REVIEW",
    responsibility: "CLIENT",
    lastUpdated: "Aug 31, 2026",
    isCompleted: false,
    savedToVault: false,
    notesFromAdvocate:
      "We organized your initial notes into clear IEP language. Look it over and add any recent observations from home.",
    contentDraft: `Parent Observations & Priorities:
1. Math Anxiety: Struggles with timed multi-step math problems; needs scheduled sensory breaks.
2. Sensory Needs: Noise-canceling headphones needed during hallway transitions and lunchroom periods.
3. Reading Fluency: Requesting specialized Orton-Gillingham methodology fidelity.`,
  },
  {
    id: "act-4",
    title: "Advocacy Membership Agreement",
    category: "Terms & Retainer",
    description: "Annual advocacy representation agreement and client rights disclosure.",
    status: "COMPLETED",
    responsibility: "NONE",
    lastUpdated: "Aug 28, 2026",
    isCompleted: true,
    savedToVault: true,
    vaultDocumentTitle: "Signed Advocacy Retainer Agreement - 2026-2027",
    vaultCategory: "Agreements & Retainers",
    signedAt: "Aug 28, 2026",
  },
  {
    id: "act-5",
    title: "Request IEP / 504 Review Meeting",
    category: "Meeting Request",
    description:
      "Formal letter requesting a 30-day IEP review meeting to update sensory accommodations.",
    status: "SENT",
    responsibility: "SCHOOL",
    lastUpdated: "Aug 25, 2026",
    isCompleted: false,
    savedToVault: false,
    sentAt: "Aug 25, 2026",
    notesFromAdvocate:
      "Delivered via certified email to Principal Davis and Case Manager Miller. The 30-day response window is active.",
  },
  {
    id: "act-6",
    title: "Cumulative Records Request (FERPA)",
    category: "Records Request",
    description:
      "Request for full educational records, progress monitoring charts, and teacher logs.",
    status: "COMPLETED",
    responsibility: "NONE",
    lastUpdated: "Aug 15, 2026",
    isCompleted: true,
    savedToVault: true,
    vaultDocumentTitle: "Complete Cumulative School Records (2024-2026)",
    vaultCategory: "School Records & Evaluations",
    sentAt: "Aug 15, 2026",
  },
  {
    id: "act-7",
    title: "State Complaint (Part B Resolution)",
    category: "Formal Resolution",
    description:
      "Formal state educational agency complaint prepared by Waypoint regarding missed speech therapy minutes.",
    status: "NEEDS_YOUR_REVIEW",
    responsibility: "CLIENT",
    lastUpdated: "Aug 30, 2026",
    isCompleted: false,
    savedToVault: false,
    isWaypointInitiated: true,
    notesFromAdvocate:
      "Waypoint reviewed the missed speech minutes log and prepared this resolution packet for your final approval.",
    contentDraft: `State Department of Education - Division of Special Education Services
Formal Complaint Notice

Complainant: Jenkins Family (Represented by Waypoint Advocates)
Respondent District: Fulton County School District

Allegations: Failure to implement speech-language pathology services in accordance with IEP page 8 (120 missed minutes between March and May 2026).`,
  },
];

export const PERMITTED_CLIENT_ACTIONS: PermittedClientAction[] = [
  {
    id: "parent-concerns",
    title: "Parent Concerns Statement",
    category: "Parent Statement",
    description:
      "Share your observations, homework struggles, and priorities to be added into the IEP.",
    iconSrc: ACTION_CENTER_ICONS.pen,
  },
  {
    id: "request-evaluation",
    title: "Request an Evaluation",
    category: "Evaluation Request",
    description:
      "Written request for an initial or comprehensive school evaluation in all areas of need.",
    iconSrc: ACTION_CENTER_ICONS.dossier,
  },
  {
    id: "request-meeting",
    title: "Request IEP / 504 Meeting",
    category: "Meeting Request",
    description:
      "Formal letter requesting an IEP committee meeting to review accommodations or goals.",
    iconSrc: ACTION_CENTER_ICONS.briefcase,
  },
  {
    id: "notify-advocate",
    title: "Notify School of Advocate",
    category: "Advocate Notice",
    description:
      "Let the school principal and case manager know Waypoint Advocates is representing your family.",
    iconSrc: ACTION_CENTER_ICONS.dossier,
  },
  {
    id: "records-request",
    title: "Records Request (FERPA)",
    category: "Records Request",
    description:
      "Request your child’s complete school file, evaluations, and behavior logs.",
    iconSrc: ACTION_CENTER_ICONS.vault,
  },
];

export function itemNeedsClientAttention(item: ActionItem): boolean {
  return (
    !item.isCompleted &&
    (item.responsibility === "CLIENT" ||
      item.status === "NEEDS_YOUR_REVIEW" ||
      item.status === "READY_FOR_SIGNATURE")
  );
}

export function resolveActionItemIcon(item: ActionItem): string {
  if (item.isCompleted || item.status === "COMPLETED") return ACTION_CENTER_ICONS.check;
  if (itemNeedsClientAttention(item)) return ACTION_CENTER_ICONS.pen;
  if (item.savedToVault || /records|retainer/i.test(item.category)) return ACTION_CENTER_ICONS.vault;
  return ACTION_CENTER_ICONS.dossier;
}

export function resolveActionStatusMeta(
  status: ActionStatus,
  isCompleted: boolean
): { label: string; tone: "gold" | "emerald" | "slate" | "teal" } {
  if (isCompleted || status === "COMPLETED") return { label: "Completed", tone: "emerald" };
  switch (status) {
    case "NEEDS_YOUR_REVIEW":
      return { label: "Needs Your Review", tone: "gold" };
    case "READY_FOR_SIGNATURE":
      return { label: "Ready to Sign", tone: "gold" };
    case "DRAFT_IN_PROGRESS":
      return { label: "Draft in Progress", tone: "slate" };
    case "WAITING_ON_WAYPOINT":
      return { label: "With Waypoint", tone: "slate" };
    case "READY_TO_SEND":
      return { label: "Approved to Send", tone: "teal" };
    case "SENT":
      return { label: "Sent to School", tone: "teal" };
    default:
      return { label: "In Progress", tone: "slate" };
  }
}

export function resolveResponsibilityCopy(item: ActionItem): string {
  if (item.isCompleted || item.status === "COMPLETED") return "Saved in Document Vault";
  if (itemNeedsClientAttention(item)) return "Your review is needed";
  if (item.responsibility === "SCHOOL" || item.status === "SENT") return "Waiting on the school";
  return "Waypoint is working on this";
}

export function resolveActionCtaLabel(item: ActionItem): string {
  if (item.isCompleted) return "View Final";
  if (item.status === "NEEDS_YOUR_REVIEW") return "Review Document";
  if (item.status === "READY_FOR_SIGNATURE") return "Sign Document";
  if (item.status === "READY_TO_SEND") return "Review & Send";
  if (item.responsibility === "CLIENT") return "Continue";
  return "View Details";
}

export function computeActionCounts(items: ActionItem[]) {
  const needsYou = items.filter(itemNeedsClientAttention).length;
  const completed = items.filter((i) => i.isCompleted).length;
  const inProgress = items.filter((i) => !i.isCompleted && !itemNeedsClientAttention(i)).length;
  return { total: items.length, needsYou, inProgress, completed };
}

export function filterActionItems(
  items: ActionItem[],
  filter: ActionFilterKey,
  searchQuery: string
): ActionItem[] {
  const q = searchQuery.trim().toLowerCase();
  return items.filter((item) => {
    if (q) {
      const hay = `${item.title} ${item.description} ${item.category}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (filter === "NEEDS_YOU") return itemNeedsClientAttention(item);
    if (filter === "IN_PROGRESS") return !item.isCompleted;
    if (filter === "COMPLETED") return item.isCompleted;
    return true;
  });
}
