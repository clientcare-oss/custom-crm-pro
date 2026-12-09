/**
 * Crofty the Compass — CRM-Wide Contextual Intelligence & Guidance Engine Types
 *
 * Shared contract enabling any Waypoint CRM page or workflow (Records Review Engine,
 * Meeting Workspace, Lead Discovery, Student Workspace, Tasks, etc.) to register
 * live operational state, required action sequences, control highlight targets,
 * and genuine exceptions without fabricating progress or leaking confidential PII.
 */

export type CroftyOperatingMode = "guided" | "assisted" | "fully_automated";

export type CroftyQuickIntent = "whats_next" | "guide_me" | "im_stuck" | "ask";

export type CroftyVoiceProviderId =
  | "neural_scottish"
  | "cloudflare_aura"
  | "elevenlabs"
  | "browser_tts";

export interface CroftyDestination {
  label: string;
  path: string;
}

export interface CroftyStepDirective {
  /** Stable identifier for persistence and step-change completion tracking */
  id: string;
  /** Short human-readable title (e.g., "Upload Current IEP") */
  title: string;
  /** Short conversational instruction shown in Crofty's speech bubble */
  instruction: string;
  /** Explanation surfaced when the employee clicks "I'm Stuck" on this step */
  stuckReason?: string;
  /** Optional stable control selector matching `data-crofty-target="<id>"` in the DOM */
  targetControlId?: string;
  /** True strictly when actual application/backend state confirms completion */
  completed: boolean;
  /** Whether this step can be skipped without blocking progression */
  optional?: boolean;
  /** Visual & priority severity */
  severity?: "normal" | "attention" | "blocker";
  /** Optional direct action button inside Crofty's speech bubble */
  actionLabel?: string;
  /** Optional callback triggered by the speech bubble action button */
  onAction?: () => void;
  /** Optional destination route if completing/continuing navigates elsewhere */
  nextDestination?: CroftyDestination;
}

export interface CroftyExceptionItem {
  id: string;
  severity: "blocker" | "attention" | "info";
  title: string;
  detail: string;
  targetControlId?: string;
  actionLabel?: string;
  onAction?: () => void;
}

export interface CroftyBackgroundProcess {
  id: string;
  label: string;
  status: "queued" | "running" | "completed" | "completed_with_exceptions" | "failed";
  progressPercent?: number;
}

/**
 * Sanitized student/family reference — strictly avoids confidential clinical/IEP payloads
 * so Crofty's contextual bridge never leaks unnecessary sensitive data to external AI providers.
 */
export interface CroftySanitizedStudentRef {
  studentContactId: number;
  /** Display name inside local authenticated UI (first name/case code only sent to AI) */
  displayName: string;
  caseId?: string | null;
}

export interface CroftyPageDirective {
  /** Canonical Waypoint Page ID (e.g., "PG-056-S01", "PG-001") */
  pageId: string;
  /** Human-friendly page name */
  pageName: string;
  /** Workflow family identifier (e.g., "records_review_engine", "meeting_workspace", "crm_general") */
  workflowId: string;
  /** Optional multi-station workflow index (e.g., 1..9 for Records Review Engine) */
  stationNumber?: number;
  /** Operating mode controlling proactive behavior */
  operatingMode?: CroftyOperatingMode;
  /** Brief statement of why this page exists */
  purpose: string;
  /** Current employee assignment or responsibility on this screen */
  assignment?: string;
  /** Ordered required actions with live `completed` booleans driven by real state */
  steps: CroftyStepDirective[];
  /** Genuine active exceptions, missing records, or approval blockers */
  exceptions?: CroftyExceptionItem[];
  /** Missing information items derived from real vault/record checks */
  missingInformation?: string[];
  /** Active or recently completed background jobs visible to the user */
  activeBackgroundProcesses?: CroftyBackgroundProcess[];
  /** Next workflow destination once current page requirements are satisfied */
  nextWorkflowDestination?: CroftyDestination;
  /** Current student/family context (sanitized) */
  student?: CroftySanitizedStudentRef | null;
  /** Optional previous workflow progress note (actual persisted history) */
  previousProgressSummary?: string | null;
  /** Active AI routing policy mode when known ("cloud_approved" | "local_only_ai" | "controlled_hybrid") */
  aiPolicyMode?: string | null;
  /** Optional contextual quick-ask suggestions for Ask Crofty chat */
  suggestedQuestions?: string[];
}

export interface CroftySpeechBubbleState {
  id: string;
  heading: string;
  message: string;
  intent: CroftyQuickIntent | "proactive" | "notification";
  severity?: "normal" | "attention" | "blocker" | "success";
  stepIndex?: number;
  totalSteps?: number;
  targetControlId?: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
  createdAt: number;
}

export interface CroftyPreferences {
  dockExpanded: boolean;
  guidanceActive: boolean;
  voiceEnabled: boolean;
  voiceMuted: boolean;
  chatOpen: boolean;
  voiceProvider: CroftyVoiceProviderId;
}

/**
 * Sanitized context payload transmitted to `trpc.ai.chat` when Ask Crofty is used.
 * Intentionally excludes raw IEP text, medical diagnoses, DOB, and full clinical content.
 */
export interface CroftySanitizedAiContext {
  pageId: string;
  pageName: string;
  workflowId: string;
  stationNumber?: number;
  operatingMode?: CroftyOperatingMode;
  purpose: string;
  assignment?: string;
  completedStepCount: number;
  totalStepCount: number;
  nextStepTitle?: string;
  outstandingRequirements: string[];
  missingInformation: string[];
  openExceptions: string[];
  activeProcesses: string[];
  studentLabel?: string;
  caseId?: string;
  employeeRole?: string;
  intent?: CroftyQuickIntent;
}
