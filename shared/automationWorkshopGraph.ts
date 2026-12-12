/**
 * shared/automationWorkshopGraph.ts
 *
 * Phase 2 — Automation Factory: Assembly Workshop (`PG-013-WS`)
 * Single authoritative workflow graph model shared synchronously by:
 *   1. Interactive Assembly Conveyor (visual editor)
 *   2. Lower Engineering Workbench (station configuration)
 *   3. Interactive Mini Map (deterministic overview & brass viewport frame)
 *   4. Full Map Experience (interactive engineering flowchart schematic)
 *   5. Validation Engine & Next Issue Navigation
 *   6. Crofty — Explain My Automation (deterministic 5-level translator)
 *   7. Safe Dry-Run Testing & Phase 3 Traveling Test Package integration
 *   8. Backend Persistence & Production Execution Engine
 */

import {
  CANONICAL_TRIGGER_META,
  CONDITION_FIELD_LABELS,
  getTriggerMeta,
  shortenPlainLabel,
  translateStepLabel,
  translateTriggerParcelLabel,
  type AutomationFloorStepInput,
  type FloorParcelIcon,
  type StoredBranchNode,
  type StoredDecisionBranch,
  type StoredStepBranching,
} from "./automationFactoryGraph";

// ─── 1. Core Authoritative Types ─────────────────────────────────────────────

export type WorkshopStationKind =
  | "trigger"
  | "action"
  | "wait"
  | "decision"
  | "approval"
  | "crofty"
  | "end";

export type WorkshopActionSubtype =
  | "send_email"
  | "create_task"
  | "assign_smart_file"
  | "send_sms"
  | "update_lead"
  | "update_appointment"
  | "update_case"
  | "generate_document"
  | "request_info"
  | "notify_staff";

export type WorkshopWaitMode =
  | "duration"
  | "before_event"
  | "after_event"
  | "until_date"
  | "business_hours"
  | "for_document"
  | "for_response"
  | "for_record_change";

export type WorkshopConditionOperator =
  | "is_present"
  | "is_missing"
  | "equals"
  | "not_equals"
  | "contains";

export interface WorkshopDecisionCriterion {
  id: string;
  field: string;
  operator: WorkshopConditionOperator;
  value: string;
}

export interface WorkshopBranch {
  id: string;
  label: string;
  tone: "yes" | "no" | "gold" | "teal" | "slate" | "neutral";
  isFallback?: boolean;
  endsWorkflow?: boolean;
  rejoinsMainFlow?: boolean;
  stations: WorkshopStation[];
}

export type CroftyExecutionLevel =
  | "observe"
  | "prepare"
  | "request_approval"
  | "execute_authorized";

export interface WorkshopStationConfig {
  // Trigger fields
  triggerEvent?: string;
  meetingType?: string;
  projectDateSource?: string;
  stageTo?: string;
  pastScheduledPolicy?: "skip_past_steps" | "run_immediately";
  googleReviewUrl?: string;

  // Action fields
  actionSubtype?: WorkshopActionSubtype;
  templateId?: string;
  templateName?: string;
  emailSubject?: string;
  emailBody?: string;
  recipientScope?: "parent" | "assigned_advocate" | "team_admin" | "school_contact";
  taskTitle?: string;
  taskPriority?: "low" | "medium" | "high";
  assigneeName?: string;
  createImmediateTaskWithDueDate?: boolean;
  fileId?: string;
  fileName?: string;
  notifyParentByEmail?: boolean;
  smsBody?: string;
  targetField?: string;
  targetValue?: string;
  notes?: string;

  // Wait fields
  waitMode?: WorkshopWaitMode;
  delayValue?: number;
  delayUnit?: "minutes" | "hours" | "days" | "weeks";
  delayAnchor?: "after_trigger" | "after_prev" | "before_event" | "after_event";
  untilDate?: string;
  waitTargetLabel?: string;

  // Decision fields
  question?: string;
  branchMode?: "binary" | "multi";
  criteriaLogic?: "AND" | "OR";
  criteria?: WorkshopDecisionCriterion[];
  compactSummaryLabel?: string;
  branches?: WorkshopBranch[];

  // Approval fields
  approverRole?: "advocate" | "supervisor" | "business_owner" | "authorized_staff";
  approverName?: string;
  approvalInstructions?: string;
  approvalTimeoutHours?: number;
  requireReasonOnReject?: boolean;

  // Ask Crofty fields (Section 20)
  croftyGoal?: string;
  croftyAllowedInputs?: string[];
  croftyInstructionPreset?: string;
  croftyCustomInstructions?: string;
  croftyAllowedResources?: string[];
  croftyOutputFormat?: string;
  croftyDestination?: string;
  croftyReviewer?: string;
  croftyUncertainAction?: "hold_for_human" | "flag_and_continue" | "notify_advocate";
  croftyUnavailableAction?: "pause_and_notify" | "skip_with_warning" | "route_to_advocate";
  croftyExecutionLevel?: CroftyExecutionLevel;

  // End fields
  endOutcome?: "complete_success" | "stop_processing" | "end_branch" | "escalate_human";
  endSummaryNote?: string;
  escalateTo?: string;
}

export interface WorkshopStation {
  id: string;
  kind: WorkshopStationKind;
  name: string;
  icon: FloorParcelIcon;
  config: WorkshopStationConfig;
}

export interface WorkshopWorkflowGraph {
  version: 2;
  id?: number;
  name: string;
  description: string;
  trigger: WorkshopStation;
  stations: WorkshopStation[];
  /** Optional Grid View manual layout coordinates (strictly visual; never alters execution order) */
  gridLayout?: Record<string, { x: number; y: number }>;
}

export type WorkshopEditorViewMode = "conveyor" | "grid";

export interface WorkshopUserPreferences {
  defaultEditor: "conveyor" | "grid" | "remember";
  lastEditor: WorkshopEditorViewMode;
  miniMapOpen: boolean | null;
  snapToGrid: boolean;
  zoomConveyor: number;
  zoomGrid: number;
}

export interface WorkshopSimulationTraceHook {
  isRunning: boolean;
  currentStationId?: string | null;
  visitedStationIds: string[];
  statusByStation: Record<string, "pending" | "active" | "passed" | "warning" | "failed">;
}

export interface WorkshopInsertionTarget {
  /** null = main root sequence; string = branchId of a decision branch */
  parentBranchId: string | null;
  /** human-readable branch label for safe confirmation */
  branchLabel: string;
  /** insertion index within target stations array */
  index: number;
}

export interface WorkshopValidationIssue {
  id: string;
  stationId: string;
  stationName: string;
  code:
    | "missing_trigger"
    | "missing_required_field"
    | "disconnected_operation"
    | "unconfigured_action"
    | "missing_decision_outcome"
    | "invalid_destination"
    | "unsupported_loop"
    | "inaccessible_template"
    | "missing_permission"
    | "unavailable_integration"
    | "prohibited_ai_processing"
    | "unconfigured_approval_recipient";
  severity: "error" | "warning";
  title: string;
  message: string;
  remediation: string;
  actionHref?: string;
  actionLabel?: string;
}

export interface WorkshopEnvironmentContext {
  emailConfigured: boolean;
  emailSender: string | null;
  smsConfigured: boolean;
  calendarConnected: boolean;
  aiEnabled: boolean;
  aiMode: "off" | "local_only" | "cloud_only" | "hybrid";
  localAiWorkersOnline: number;
  canEdit: boolean;
  knownEmailTemplateIds: string[];
  knownSmartFileIds: string[];
}

// ─── 2. Catalogs (Triggers, Actions, Conditions, Crofty Presets) ─────────────

export interface PlainTriggerCategory {
  id: string;
  category: string;
  plainPrompt: string;
  triggers: Array<{
    id: string;
    label: string;
    compactLabel: string;
    icon: FloorParcelIcon;
    description: string;
  }>;
}

export const WORKSHOP_TRIGGER_CATEGORIES: PlainTriggerCategory[] = [
  {
    id: "leads",
    category: "Someone becomes a lead",
    plainPrompt: "Start when a new family reaches out",
    triggers: [
      {
        id: "lead_form_submitted",
        label: "Lead form submitted",
        compactLabel: "New inquiry",
        icon: "inquiry",
        description: "Runs when a family submits a public inquiry or lead form.",
      },
      {
        id: "stage_changed",
        label: "Lead or case stage changed",
        compactLabel: "Stage changed",
        icon: "stage",
        description: "Runs when a family moves to a specific advocacy stage (such as Not yet).",
      },
    ],
  },
  {
    id: "forms",
    category: "A form is submitted",
    plainPrompt: "Start when a parent completes a questionnaire or Smart File",
    triggers: [
      {
        id: "questionnaire_submitted",
        label: "Parent intake questionnaire submitted",
        compactLabel: "Intake submitted",
        icon: "file",
        description: "Runs when a parent submits their special education intake questionnaire.",
      },
      {
        id: "file_completed",
        label: "Smart File or document completed",
        compactLabel: "Document arrived",
        icon: "file",
        description: "Runs when a parent finishes and submits an assigned Smart File.",
      },
    ],
  },
  {
    id: "meetings",
    category: "An appointment is scheduled or approaching",
    plainPrompt: "Start around discovery calls, Blueprint calls, or IEP meetings",
    triggers: [
      {
        id: "meeting_scheduled",
        label: "Meeting scheduled",
        compactLabel: "Meeting scheduled",
        icon: "calendar",
        description: "Runs when a discovery call, Blueprint call, or IEP session is scheduled.",
      },
      {
        id: "session_scheduled",
        label: "Advocacy session booked",
        compactLabel: "Session booked",
        icon: "calendar",
        description: "Runs when a session is booked via the Waypoint calendar.",
      },
      {
        id: "session_starts",
        label: "Meeting or session starts",
        compactLabel: "Meeting approaching",
        icon: "clock",
        description: "Runs automatically when a scheduled meeting start time arrives.",
      },
      {
        id: "session_ends",
        label: "Meeting or session ends",
        compactLabel: "Meeting ended",
        icon: "calendar",
        description: "Runs when a meeting finishes to trigger follow-ups or PWN requests.",
      },
    ],
  },
  {
    id: "agreements",
    category: "A document or agreement is signed",
    plainPrompt: "Start when a family signs an advocacy agreement",
    triggers: [
      {
        id: "contract_signed",
        label: "Service agreement signed",
        compactLabel: "Agreement signed",
        icon: "contract",
        description: "Runs when the parent completes e-signature on an advocacy agreement.",
      },
      {
        id: "all_signatures_collected",
        label: "All required signatures collected",
        compactLabel: "All signed",
        icon: "contract",
        description: "Runs once every required signer finishes signing an agreement.",
      },
    ],
  },
  {
    id: "payments",
    category: "A payment is received",
    plainPrompt: "Start when a family pays a retainer or invoice",
    triggers: [
      {
        id: "first_payment_paid",
        label: "First payment received",
        compactLabel: "First payment",
        icon: "payment",
        description: "Runs once per family account when their initial retainer payment clears.",
      },
      {
        id: "payment_received",
        label: "Any payment received",
        compactLabel: "Payment received",
        icon: "payment",
        description: "Runs on every valid recorded family payment.",
      },
      {
        id: "invoice_paid_in_full",
        label: "Invoice paid in full",
        compactLabel: "Invoice paid",
        icon: "payment",
        description: "Runs when an invoice reaches a $0 balance.",
      },
    ],
  },
  {
    id: "records_schedule",
    category: "A record changes or a key date arrives",
    plainPrompt: "Start on IEP renewal dates, tags, milestones, or manual runs",
    triggers: [
      {
        id: "project_date",
        label: "Scheduled key date arrives",
        compactLabel: "Key date reached",
        icon: "calendar",
        description: "Runs relative to a student renewal date, project date, or service term end.",
      },
      {
        id: "tags_added",
        label: "Tag added to student case",
        compactLabel: "Tag added",
        icon: "tag",
        description: "Runs when a specific tag is newly applied to a student record.",
      },
      {
        id: "review_request_point",
        label: "Milestone meeting completed",
        compactLabel: "Milestone reached",
        icon: "check",
        description: "Runs after a key advocacy milestone completes.",
      },
      {
        id: "manual_trigger",
        label: "Manual run by advocate",
        compactLabel: "Manual start",
        icon: "zap",
        description: "Runs only when an authorized advocate starts it manually.",
      },
    ],
  },
];

export interface ActionCapabilitySpec {
  subtype: WorkshopActionSubtype;
  label: string;
  shortLabel: string;
  icon: FloorParcelIcon;
  description: string;
  engineSupported: boolean;
  requiresIntegration?: "email" | "sms";
  unavailableReason?: string;
}

export const WORKSHOP_ACTION_CATALOG: ActionCapabilitySpec[] = [
  {
    subtype: "send_email",
    label: "Send email",
    shortLabel: "Email parent",
    icon: "mail",
    description: "Send a templated or customized email via your connected company inbox.",
    engineSupported: true,
    requiresIntegration: "email",
  },
  {
    subtype: "create_task",
    label: "Create or assign task",
    shortLabel: "Create task",
    icon: "task",
    description: "Create a prioritized task in the CRM task queue for the assigned advocate.",
    engineSupported: true,
  },
  {
    subtype: "assign_smart_file",
    label: "Assign Smart File / Form",
    shortLabel: "Assign form",
    icon: "file",
    description: "Assign an intake form, FERPA release, or checklist directly to the Parent Portal.",
    engineSupported: true,
  },
  {
    subtype: "send_sms",
    label: "Send SMS reminder",
    shortLabel: "Send SMS",
    icon: "phone",
    description: "Send a text message through your company Quo SMS line.",
    engineSupported: false,
    requiresIntegration: "sms",
    unavailableReason: "Automated SMS dispatch is queued for Quo Messaging engine wiring (currently logged as an advocate task fallback).",
  },
  {
    subtype: "update_lead",
    label: "Update lead stage",
    shortLabel: "Update lead",
    icon: "stage",
    description: "Update the family's pipeline stage or follow-up status.",
    engineSupported: true,
  },
  {
    subtype: "update_appointment",
    label: "Confirm or update appointment",
    shortLabel: "Confirm meeting",
    icon: "check",
    description: "Confirm meeting readiness or update calendar appointment status.",
    engineSupported: true,
  },
  {
    subtype: "update_case",
    label: "Update case information",
    shortLabel: "Update case",
    icon: "tag",
    description: "Log a structured case update or tag on the student record.",
    engineSupported: true,
  },
  {
    subtype: "notify_staff",
    label: "Send internal staff notification",
    shortLabel: "Notify advocate",
    icon: "inquiry",
    description: "Alert the assigned advocate or supervisor inside the workspace.",
    engineSupported: true,
  },
];

export const WORKSHOP_CONDITION_FIELDS: Array<{
  id: string;
  label: string;
  operators: WorkshopConditionOperator[];
  placeholder: string;
}> = [
  {
    id: "meeting_link",
    label: "Meeting link",
    operators: ["is_present", "is_missing", "contains"],
    placeholder: "zoom.us / meet.google.com",
  },
  {
    id: "parent_response",
    label: "Parent response",
    operators: ["is_present", "is_missing", "contains"],
    placeholder: "replied / confirmed",
  },
  {
    id: "contract_status",
    label: "Agreement status",
    operators: ["equals", "not_equals", "is_present"],
    placeholder: "signed / awaiting_signature",
  },
  {
    id: "payment_status",
    label: "Payment received",
    operators: ["equals", "not_equals", "is_present"],
    placeholder: "paid / pending",
  },
  {
    id: "document_uploaded",
    label: "Requested document",
    operators: ["is_present", "is_missing", "contains"],
    placeholder: "IEP / Evaluation / PWN",
  },
  {
    id: "appointment_confirmed",
    label: "Appointment confirmed",
    operators: ["equals", "not_equals", "is_present"],
    placeholder: "confirmed",
  },
  {
    id: "contact_status",
    label: "Lead or client stage",
    operators: ["equals", "not_equals", "contains"],
    placeholder: "Not yet / Ready to enroll / Active",
  },
  {
    id: "student_tag",
    label: "Student tag",
    operators: ["contains", "equals", "not_equals"],
    placeholder: "High Priority / Bilingual",
  },
  {
    id: "plan_type",
    label: "Plan type (IEP / 504)",
    operators: ["equals", "not_equals"],
    placeholder: "IEP",
  },
  {
    id: "student_diagnosis",
    label: "Documented diagnosis",
    operators: ["contains", "equals", "not_equals"],
    placeholder: "Dyslexia / ADHD / Autism",
  },
  {
    id: "iep_eligibility",
    label: "IEP eligibility category",
    operators: ["equals", "contains", "not_equals"],
    placeholder: "SLD / OHI / Speech",
  },
];

export const CONDITION_OPERATOR_LABELS: Record<WorkshopConditionOperator, string> = {
  is_present: "is present",
  is_missing: "is missing",
  equals: "equals",
  not_equals: "does not equal",
  contains: "contains",
};

export const CROFTY_JOB_PRESETS: Array<{
  id: string;
  label: string;
  goal: string;
  outputFormat: string;
  recommendedLevel: CroftyExecutionLevel;
}> = [
  {
    id: "summarize_intake",
    label: "Summarize parent intake & top concerns",
    goal: "Summarize the submitted intake questionnaire and highlight the parent's top three concerns for the advocate.",
    outputFormat: "Internal case briefing note",
    recommendedLevel: "prepare",
  },
  {
    id: "draft_parent_email",
    label: "Prepare a draft parent email for review",
    goal: "Draft a warm, clear follow-up email using the family's verified meeting details and company tone guidelines.",
    outputFormat: "Editable draft email (unsent)",
    recommendedLevel: "request_approval",
  },
  {
    id: "check_missing_records",
    label: "Check for missing IEP or evaluation records",
    goal: "Inspect the student's Document Vault metadata to identify missing current IEPs, evaluations, or PWNs before a meeting.",
    outputFormat: "Missing-records checklist",
    recommendedLevel: "observe",
  },
  {
    id: "categorize_reply",
    label: "Categorize parent response & suggest next step",
    goal: "Classify the family's reply (ready, needs time, rescheduled, or question) and recommend the matching follow-up path.",
    outputFormat: "Structured recommendation card",
    recommendedLevel: "prepare",
  },
  {
    id: "internal_briefing",
    label: "Generate pre-meeting advocate briefing",
    goal: "Compile upcoming meeting date, open concerns, and pending tasks into a concise internal briefing for the advocate.",
    outputFormat: "Advocate prep brief",
    recommendedLevel: "prepare",
  },
];

// ─── 3. Deterministic ID & Station Factory Helpers ───────────────────────────

let _wsCounter = 1;
export function nextWorkshopId(prefix: string): string {
  _wsCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${_wsCounter.toString(36)}`;
}

export function createBlankWorkshopGraph(name = "Untitled automation"): WorkshopWorkflowGraph {
  return {
    version: 2,
    name,
    description: "",
    trigger: {
      id: "trigger-root",
      kind: "trigger",
      name: "Choose a starting trigger",
      icon: "zap",
      config: {
        triggerEvent: "",
      },
    },
    stations: [],
  };
}

export function createDefaultStation(
  kind: Exclude<WorkshopStationKind, "trigger">,
  preset?: { subtype?: WorkshopActionSubtype; name?: string }
): WorkshopStation {
  switch (kind) {
    case "action": {
      const subtype = preset?.subtype || "create_task";
      const spec = WORKSHOP_ACTION_CATALOG.find((a) => a.subtype === subtype);
      return {
        id: nextWorkshopId("act"),
        kind: "action",
        name: preset?.name || spec?.shortLabel || "Create task",
        icon: spec?.icon || "task",
        config: {
          actionSubtype: subtype,
          taskTitle: subtype === "create_task" ? "Follow up with family" : undefined,
          taskPriority: "medium",
          recipientScope: "parent",
          templateId: subtype === "send_email" ? "tpl_intake_welcome" : undefined,
          templateName:
            subtype === "send_email"
              ? "Welcome to Waypoint Advocates — Next Steps & Portal Access"
              : undefined,
        },
      };
    }
    case "wait":
      return {
        id: nextWorkshopId("wait"),
        kind: "wait",
        name: "Wait 1 day",
        icon: "clock",
        config: {
          waitMode: "duration",
          delayValue: 1,
          delayUnit: "days",
          delayAnchor: "after_prev",
        },
      };
    case "decision":
      return {
        id: nextWorkshopId("dec"),
        kind: "decision",
        name: "Condition met?",
        icon: "link",
        config: {
          question: "Link received?",
          branchMode: "binary",
          criteriaLogic: "AND",
          criteria: [
            {
              id: nextWorkshopId("crit"),
              field: "meeting_link",
              operator: "is_present",
              value: "",
            },
          ],
          compactSummaryLabel: "Link check",
          branches: [
            {
              id: nextWorkshopId("br-yes"),
              label: "YES",
              tone: "yes",
              stations: [
                {
                  id: nextWorkshopId("act"),
                  kind: "action",
                  name: "Confirm meeting",
                  icon: "check",
                  config: {
                    actionSubtype: "update_appointment",
                    taskTitle: "Confirm meeting readiness",
                    taskPriority: "medium",
                  },
                },
              ],
            },
            {
              id: nextWorkshopId("br-no"),
              label: "NO",
              tone: "no",
              stations: [
                {
                  id: nextWorkshopId("act"),
                  kind: "action",
                  name: "Email parent",
                  icon: "mail",
                  config: {
                    actionSubtype: "send_email",
                    recipientScope: "parent",
                    templateId: "tpl_prep_checklist",
                    templateName: "IEP Meeting Prep Checklist",
                  },
                },
              ],
            },
          ],
        },
      };
    case "approval":
      return {
        id: nextWorkshopId("appr"),
        kind: "approval",
        name: "Advocate approval",
        icon: "approval",
        config: {
          approverRole: "advocate",
          approverName: "Assigned Lead Advocate",
          approvalInstructions: "Review proposed communication before continuing this line.",
          approvalTimeoutHours: 24,
          requireReasonOnReject: true,
        },
      };
    case "crofty":
      return {
        id: nextWorkshopId("crofty"),
        kind: "crofty",
        name: "Ask Crofty",
        icon: "ai",
        config: {
          croftyGoal: CROFTY_JOB_PRESETS[0].goal,
          croftyAllowedInputs: ["Case timeline", "Parent concerns", "Submitted form answers"],
          croftyInstructionPreset: CROFTY_JOB_PRESETS[0].id,
          croftyCustomInstructions: "",
          croftyAllowedResources: ["Company templates", "Waypoint Knowledge Base"],
          croftyOutputFormat: CROFTY_JOB_PRESETS[0].outputFormat,
          croftyDestination: "Advocate internal task note",
          croftyReviewer: "Assigned Lead Advocate",
          croftyUncertainAction: "hold_for_human",
          croftyUnavailableAction: "route_to_advocate",
          croftyExecutionLevel: "prepare",
        },
      };
    case "end":
      return {
        id: nextWorkshopId("end"),
        kind: "end",
        name: "Complete line",
        icon: "stop",
        config: {
          endOutcome: "complete_success",
          endSummaryNote: "Automation path completed cleanly.",
        },
      };
  }
}

// ─── 4. Bidirectional Conversion (Existing DB Records <-> Authoritative Graph)

function storedBranchNodeToWorkshopStation(node: StoredBranchNode): WorkshopStation {
  if (node.kind === "decision" && Array.isArray(node.branches)) {
    return {
      id: node.id,
      kind: "decision",
      name: node.question || node.label || "Condition met?",
      icon: "link",
      config: {
        question: node.question || node.label || "Condition met?",
        branchMode: node.branchMode || (node.branches.length === 2 ? "binary" : "multi"),
        criteriaLogic: "AND",
        criteria: [
          {
            id: `${node.id}-crit-0`,
            field: "parent_response",
            operator: "is_present",
            value: "",
          },
        ],
        branches: node.branches.map((br) => ({
          id: br.id,
          label: br.label,
          tone: br.tone || (br.label.toUpperCase() === "YES" ? "yes" : br.label.toUpperCase() === "NO" ? "no" : "teal"),
          isFallback: br.isFallback,
          endsWorkflow: br.endsWorkflow,
          rejoinsMainFlow: br.rejoinsMainFlow,
          stations: (br.nodes || []).map(storedBranchNodeToWorkshopStation),
        })),
      },
    };
  }

  if (node.kind === "wait") {
    return {
      id: node.id,
      kind: "wait",
      name: node.label || "Wait",
      icon: "clock",
      config: {
        waitMode: "duration",
        delayValue: Number(node.delayValue ?? 1),
        delayUnit: (node.delayUnit as any) || "days",
        delayAnchor: "after_prev",
      },
    };
  }

  if (node.kind === "approval") {
    return {
      id: node.id,
      kind: "approval",
      name: node.label || "Staff approval",
      icon: "approval",
      config: {
        approverRole: "advocate",
        approverName: node.assigneeName || "Assigned Lead Advocate",
        approvalInstructions: node.detail || "Review before proceeding.",
      },
    };
  }

  if (node.kind === "end" || node.kind === "stop") {
    return {
      id: node.id,
      kind: "end",
      name: node.label || "End branch",
      icon: "stop",
      config: {
        endOutcome: node.kind === "stop" ? "stop_processing" : "end_branch",
        endSummaryNote: node.detail || "",
      },
    };
  }

  if (node.actionType === "ai") {
    return {
      id: node.id,
      kind: "crofty",
      name: node.label || "Ask Crofty",
      icon: "ai",
      config: {
        croftyGoal: node.detail || node.label || "Prepare summary for advocate",
        croftyExecutionLevel: "prepare",
        croftyReviewer: node.assigneeName || "Assigned Lead Advocate",
        croftyUncertainAction: "hold_for_human",
        croftyUnavailableAction: "route_to_advocate",
        croftyAllowedInputs: ["Case timeline"],
        croftyAllowedResources: ["Company templates"],
      },
    };
  }

  const subtype: WorkshopActionSubtype =
    node.actionType === "email"
      ? "send_email"
      : node.actionType === "file"
        ? "assign_smart_file"
        : node.actionType === "sms"
          ? "send_sms"
          : node.actionType === "calendar"
            ? "update_appointment"
            : "create_task";

  return {
    id: node.id,
    kind: "action",
    name: node.label || "Run action",
    icon: node.icon || (subtype === "send_email" ? "mail" : subtype === "assign_smart_file" ? "file" : "check"),
    config: {
      actionSubtype: subtype,
      templateId: node.templateId != null ? String(node.templateId) : undefined,
      fileId: node.fileId != null ? String(node.fileId) : undefined,
      taskTitle: subtype === "create_task" ? node.label : undefined,
      assigneeName: node.assigneeName,
      notes: node.detail,
    },
  };
}

export function workshopGraphFromAutomation(record: {
  id?: number;
  name: string;
  description?: string;
  triggerEvent: string;
  triggerConfig?: Record<string, any> | null;
  steps?: AutomationFloorStepInput[];
}): WorkshopWorkflowGraph {
  const cfg = record.triggerConfig || {};
  // Prefer pending unpublished draft graph when editing an active automation
  const draftVersion = cfg._draftVersion as
    | {
        name?: string;
        description?: string;
        triggerEvent?: string;
        triggerConfig?: Record<string, any> | null;
        steps?: AutomationFloorStepInput[];
        workshopGraph?: WorkshopWorkflowGraph;
      }
    | undefined;

  if (draftVersion?.workshopGraph && draftVersion.workshopGraph.version === 2) {
    return {
      ...draftVersion.workshopGraph,
      id: record.id ?? draftVersion.workshopGraph.id,
      name: draftVersion.name || draftVersion.workshopGraph.name || record.name,
    };
  }

  if (cfg._workshopGraph && cfg._workshopGraph.version === 2) {
    return {
      ...(cfg._workshopGraph as WorkshopWorkflowGraph),
      id: record.id ?? cfg._workshopGraph.id,
      name: record.name || cfg._workshopGraph.name,
    };
  }

  const steps = draftVersion?.steps || record.steps || [];
  const triggerEvent = draftVersion?.triggerEvent ?? record.triggerEvent ?? "";
  const effectiveTriggerCfg = draftVersion?.triggerConfig || cfg;

  const triggerMeta = translateTriggerParcelLabel({
    id: record.id || 0,
    name: record.name,
    triggerEvent,
    isActive: false,
    triggerConfig: effectiveTriggerCfg,
    steps,
  });

  const triggerStation: WorkshopStation = {
    id: "trigger-root",
    kind: "trigger",
    name: triggerEvent ? triggerMeta.label : "Choose a starting trigger",
    icon: triggerEvent ? triggerMeta.icon : "zap",
    config: {
      triggerEvent,
      meetingType: effectiveTriggerCfg.meetingType,
      projectDateSource: effectiveTriggerCfg.projectDateSource,
      stageTo: effectiveTriggerCfg.stageTo,
      pastScheduledPolicy: effectiveTriggerCfg.pastScheduledPolicy,
      googleReviewUrl: effectiveTriggerCfg.googleReviewUrl,
    },
  };

  const stations: WorkshopStation[] = [];
  const sortedSteps = [...steps].sort(
    (a, b) => Number(a.stepNumber ?? 0) - Number(b.stepNumber ?? 0)
  );

  sortedSteps.forEach((step, idx) => {
    const branching = step.config?.branching as StoredStepBranching | undefined;
    const stepDelay = Number(step.delayValue || 0);

    // Explicit wait station when delay > 0 and not already a branching container
    if (stepDelay > 0 && !branching) {
      const unitRaw = String(step.delayUnit || "days");
      const label =
        step.delayAnchor === "before_event"
          ? `${stepDelay} ${unitRaw} before`
          : `Wait ${stepDelay} ${unitRaw}`;
      stations.push({
        id: `step-${idx}-wait`,
        kind: "wait",
        name: label,
        icon: "clock",
        config: {
          waitMode:
            step.delayAnchor === "before_event"
              ? "before_event"
              : step.delayAnchor === "after_event"
                ? "after_event"
                : "duration",
          delayValue: stepDelay,
          delayUnit: (unitRaw as any) || "days",
          delayAnchor: (step.delayAnchor as any) || "after_trigger",
        },
      });
    }

    if (branching && Array.isArray(branching.branches) && branching.branches.length > 0) {
      const fieldGuess =
        branching.question.toLowerCase().includes("link")
          ? "meeting_link"
          : branching.question.toLowerCase().includes("outcome")
            ? "contact_status"
            : "contact_status";
      stations.push({
        id: `step-${idx}-decision`,
        kind: "decision",
        name: branching.question || step.title || "Condition met?",
        icon: branching.compactSummaryIcon || "link",
        config: {
          question: branching.question || step.title || "Condition met?",
          branchMode: branching.mode || (branching.branches.length === 2 ? "binary" : "multi"),
          criteriaLogic: "AND",
          compactSummaryLabel: branching.compactSummaryLabel,
          criteria: [
            {
              id: `step-${idx}-crit-0`,
              field: fieldGuess,
              operator: fieldGuess === "meeting_link" ? "is_present" : "equals",
              value: "",
            },
          ],
          branches: branching.branches.map((br) => ({
            id: br.id,
            label: br.label,
            tone:
              br.tone ||
              (br.label.toUpperCase() === "YES"
                ? "yes"
                : br.label.toUpperCase() === "NO"
                  ? "no"
                  : "teal"),
            isFallback: br.isFallback,
            endsWorkflow: br.endsWorkflow,
            rejoinsMainFlow: br.rejoinsMainFlow,
            stations: (br.nodes || []).map(storedBranchNodeToWorkshopStation),
          })),
        },
      });
      return;
    }

    const translated = translateStepLabel(step);
    const subtype: WorkshopActionSubtype =
      step.type === "email"
        ? "send_email"
        : step.type === "file"
          ? "assign_smart_file"
          : "create_task";

    const actionStation: WorkshopStation = {
      id: `step-${idx}-node`,
      kind: "action",
      name: translated.label,
      icon: translated.icon,
      config: {
        actionSubtype: subtype,
        templateId: step.config?.templateId != null ? String(step.config.templateId) : undefined,
        templateName: step.config?.templateName,
        emailSubject: step.config?.emailSubject,
        emailBody: step.config?.emailBody,
        recipientScope: "parent",
        taskTitle: step.config?.taskTitle || step.title,
        taskPriority: step.config?.taskPriority || "medium",
        createImmediateTaskWithDueDate: step.config?.createImmediateTaskWithDueDate,
        fileId: step.config?.fileId != null ? String(step.config.fileId) : undefined,
        fileName: step.config?.fileName,
        notifyParentByEmail: step.config?.notifyParentByEmail,
      },
    };

    if (step.config?.hasCondition) {
      const condField = step.config.conditionField || "student_tag";
      const condOp = (step.config.conditionOperator as WorkshopConditionOperator) || "equals";
      const condVal = String(step.config.conditionValue || "");
      const q = `${CONDITION_FIELD_LABELS[condField] || "Condition"} ${
        CONDITION_OPERATOR_LABELS[condOp] || condOp
      }${condVal ? ` ${condVal}` : ""}?`;

      stations.push({
        id: `step-${idx}-cond`,
        kind: "decision",
        name: shortenPlainLabel(q, 28),
        icon: "link",
        config: {
          question: shortenPlainLabel(q, 32),
          branchMode: "binary",
          criteriaLogic: "AND",
          criteria: [
            {
              id: `step-${idx}-crit`,
              field: condField,
              operator: condOp,
              value: condVal,
            },
          ],
          branches: [
            {
              id: `step-${idx}-yes`,
              label: "YES",
              tone: "yes",
              stations: [actionStation],
            },
            {
              id: `step-${idx}-no`,
              label: "NO",
              tone: "no",
              endsWorkflow: idx === sortedSteps.length - 1,
              rejoinsMainFlow: idx < sortedSteps.length - 1,
              stations: [
                {
                  id: `step-${idx}-no-end`,
                  kind: "end",
                  name: idx < sortedSteps.length - 1 ? "Skip step" : "End branch",
                  icon: "stop",
                  config: { endOutcome: "end_branch" },
                },
              ],
            },
          ],
        },
      });
      return;
    }

    stations.push(actionStation);
  });

  return {
    version: 2,
    id: record.id,
    name: draftVersion?.name || record.name,
    description: draftVersion?.description ?? record.description ?? "",
    trigger: triggerStation,
    stations,
  };
}

function workshopStationToStoredBranchNode(station: WorkshopStation): StoredBranchNode {
  if (station.kind === "decision") {
    return {
      id: station.id,
      kind: "decision",
      label: station.config.question || station.name,
      question: station.config.question || station.name,
      branchMode: station.config.branchMode || "binary",
      branches: (station.config.branches || []).map(workshopBranchToStoredBranch),
    };
  }
  if (station.kind === "wait") {
    return {
      id: station.id,
      kind: "wait",
      label: station.name,
      icon: "clock",
      delayValue: station.config.delayValue,
      delayUnit: station.config.delayUnit,
    };
  }
  if (station.kind === "approval") {
    return {
      id: station.id,
      kind: "approval",
      label: station.name,
      icon: "approval",
      assigneeName: station.config.approverName,
      requiresApproval: true,
      detail: station.config.approvalInstructions,
    };
  }
  if (station.kind === "end") {
    return {
      id: station.id,
      kind: station.config.endOutcome === "stop_processing" ? "stop" : "end",
      label: station.name,
      icon: "stop",
      detail: station.config.endSummaryNote,
    };
  }
  if (station.kind === "crofty") {
    return {
      id: station.id,
      kind: "action",
      actionType: "ai",
      label: station.name,
      icon: "ai",
      assigneeName: station.config.croftyReviewer,
      requiresApproval: station.config.croftyExecutionLevel === "request_approval",
      detail: station.config.croftyGoal,
    };
  }
  const subtype = station.config.actionSubtype || "create_task";
  const actionType =
    subtype === "send_email"
      ? "email"
      : subtype === "assign_smart_file"
        ? "file"
        : subtype === "send_sms"
          ? "sms"
          : subtype === "update_appointment"
            ? "calendar"
            : "task";

  return {
    id: station.id,
    kind: "action",
    actionType,
    label: station.name,
    icon: station.icon,
    templateId: station.config.templateId,
    fileId: station.config.fileId,
    assigneeName: station.config.assigneeName,
    detail: station.config.taskTitle || station.config.emailSubject || station.config.notes,
  };
}

function workshopBranchToStoredBranch(br: WorkshopBranch): StoredDecisionBranch {
  return {
    id: br.id,
    label: br.label,
    tone: br.tone,
    isFallback: br.isFallback,
    endsWorkflow: br.endsWorkflow,
    rejoinsMainFlow: br.rejoinsMainFlow,
    nodes: br.stations.map(workshopStationToStoredBranchNode),
  };
}

/**
 * Serializes the authoritative WorkshopWorkflowGraph back into the existing
 * `automations` + `automationSteps` payload so Phase 1 Factory Floor and the
 * live execution engine read the exact same structure with zero drift.
 */
export function serializeWorkshopGraphToSavePayload(
  graph: WorkshopWorkflowGraph,
  existingTriggerConfig?: Record<string, any> | null
): {
  name: string;
  description: string;
  triggerEvent: string;
  triggerConfig: Record<string, any>;
  steps: Array<{
    type: "email" | "task" | "file";
    title: string;
    delayValue: number;
    delayUnit: string;
    delayAnchor: string;
    config: Record<string, any>;
  }>;
} {
  const steps: Array<{
    type: "email" | "task" | "file";
    title: string;
    delayValue: number;
    delayUnit: string;
    delayAnchor: string;
    config: Record<string, any>;
  }> = [];

  let pendingDelay: {
    delayValue: number;
    delayUnit: string;
    delayAnchor: string;
  } | null = null;

  for (const st of graph.stations) {
    if (st.kind === "wait") {
      pendingDelay = {
        delayValue: Number(st.config.delayValue ?? 1),
        delayUnit: st.config.delayUnit || "days",
        delayAnchor:
          st.config.waitMode === "before_event"
            ? "before_event"
            : st.config.waitMode === "after_event"
              ? "after_event"
              : st.config.delayAnchor || "after_prev",
      };
      continue;
    }

    const delay = pendingDelay || {
      delayValue: 0,
      delayUnit: "minutes",
      delayAnchor: "after_trigger",
    };
    pendingDelay = null;

    if (st.kind === "decision") {
      const storedBranching: StoredStepBranching = {
        mode: st.config.branchMode || ((st.config.branches?.length || 0) > 2 ? "multi" : "binary"),
        question: st.config.question || st.name,
        compactSummaryLabel: st.config.compactSummaryLabel || shortenPlainLabel(st.config.question || st.name, 20),
        compactSummaryIcon: st.icon || "link",
        branches: (st.config.branches || []).map(workshopBranchToStoredBranch),
      };
      steps.push({
        type: "task",
        title: st.config.question || st.name,
        delayValue: delay.delayValue,
        delayUnit: delay.delayUnit,
        delayAnchor: delay.delayAnchor,
        config: {
          compactLabel: st.config.question || st.name,
          workshopStationId: st.id,
          branching: storedBranching,
        },
      });
      continue;
    }

    if (st.kind === "approval") {
      steps.push({
        type: "task",
        title: st.name || "Advocate approval",
        delayValue: delay.delayValue,
        delayUnit: delay.delayUnit,
        delayAnchor: delay.delayAnchor,
        config: {
          compactLabel: st.name,
          workshopStationId: st.id,
          requiresApproval: true,
          taskTitle: `Approval Required: ${st.name} (${st.config.approverName || "Advocate"})`,
          taskPriority: "high",
        },
      });
      continue;
    }

    if (st.kind === "crofty") {
      steps.push({
        type: "task",
        title: st.name || "Ask Crofty",
        delayValue: delay.delayValue,
        delayUnit: delay.delayUnit,
        delayAnchor: delay.delayAnchor,
        config: {
          compactLabel: st.name,
          workshopStationId: st.id,
          requiresAi: true,
          croftyJob: { ...st.config },
          taskTitle: `Crofty Job (${st.config.croftyExecutionLevel || "prepare"}): ${st.config.croftyGoal || st.name}`,
          taskPriority: "medium",
        },
      });
      continue;
    }

    if (st.kind === "end") {
      continue;
    }

    // Standard action station
    const subtype = st.config.actionSubtype || "create_task";
    const engineType: "email" | "task" | "file" =
      subtype === "send_email"
        ? "email"
        : subtype === "assign_smart_file"
          ? "file"
          : "task";

    steps.push({
      type: engineType,
      title: st.config.taskTitle || st.name,
      delayValue: delay.delayValue,
      delayUnit: delay.delayUnit,
      delayAnchor: delay.delayAnchor,
      config: {
        compactLabel: st.name,
        workshopStationId: st.id,
        actionSubtype: subtype,
        templateId: st.config.templateId,
        templateName: st.config.templateName,
        emailSubject: st.config.emailSubject,
        emailBody: st.config.emailBody,
        taskTitle: st.config.taskTitle || st.name,
        taskPriority: st.config.taskPriority || "medium",
        assigneeName: st.config.assigneeName,
        fileId: st.config.fileId,
        fileName: st.config.fileName,
        notifyParentByEmail: st.config.notifyParentByEmail,
        createImmediateTaskWithDueDate: st.config.createImmediateTaskWithDueDate,
      },
    });
  }

  const triggerConfig: Record<string, any> = {
    ...(existingTriggerConfig || {}),
    meetingType: graph.trigger.config.meetingType,
    projectDateSource: graph.trigger.config.projectDateSource,
    stageTo: graph.trigger.config.stageTo,
    pastScheduledPolicy: graph.trigger.config.pastScheduledPolicy,
    googleReviewUrl: graph.trigger.config.googleReviewUrl,
    compactTriggerLabel: graph.trigger.name,
    _workshopGraph: graph,
  };

  return {
    name: graph.name.trim() || "Untitled automation",
    description: graph.description || "",
    triggerEvent: graph.trigger.config.triggerEvent || "",
    triggerConfig,
    steps,
  };
}

// ─── 5. Immutable Graph Operations (Insert, Update, Duplicate, Delete, Move) ─

export function flattenAllStations(graph: WorkshopWorkflowGraph): Array<{
  station: WorkshopStation;
  breadcrumb: string[];
  parentBranchId: string | null;
  branchLabel: string | null;
  indexInList: number;
  siblingCount: number;
}> {
  const out: Array<{
    station: WorkshopStation;
    breadcrumb: string[];
    parentBranchId: string | null;
    branchLabel: string | null;
    indexInList: number;
    siblingCount: number;
  }> = [
    {
      station: graph.trigger,
      breadcrumb: [graph.name || "Automation", graph.trigger.name],
      parentBranchId: null,
      branchLabel: null,
      indexInList: -1,
      siblingCount: 1,
    },
  ];

  const walk = (
    list: WorkshopStation[],
    trail: string[],
    parentBranchId: string | null,
    branchLabel: string | null
  ) => {
    list.forEach((st, idx) => {
      const nextTrail = [...trail, st.kind === "decision" ? st.config.question || st.name : st.name];
      out.push({
        station: st,
        breadcrumb: nextTrail,
        parentBranchId,
        branchLabel,
        indexInList: idx,
        siblingCount: list.length,
      });
      if (st.kind === "decision" && Array.isArray(st.config.branches)) {
        for (const br of st.config.branches) {
          walk(br.stations || [], [...nextTrail, br.label], br.id, br.label);
        }
      }
    });
  };

  walk(graph.stations, [graph.name || "Automation"], null, null);
  return out;
}

export function findStationById(
  graph: WorkshopWorkflowGraph,
  stationId: string
): WorkshopStation | null {
  if (graph.trigger.id === stationId) return graph.trigger;
  const search = (list: WorkshopStation[]): WorkshopStation | null => {
    for (const st of list) {
      if (st.id === stationId) return st;
      if (st.kind === "decision" && Array.isArray(st.config.branches)) {
        for (const br of st.config.branches) {
          const hit = search(br.stations || []);
          if (hit) return hit;
        }
      }
    }
    return null;
  };
  return search(graph.stations);
}

export function updateStationById(
  graph: WorkshopWorkflowGraph,
  stationId: string,
  updater: (st: WorkshopStation) => WorkshopStation
): WorkshopWorkflowGraph {
  if (graph.trigger.id === stationId) {
    return { ...graph, trigger: updater(graph.trigger) };
  }
  const mapList = (list: WorkshopStation[]): WorkshopStation[] =>
    list.map((st) => {
      if (st.id === stationId) return updater(st);
      if (st.kind === "decision" && Array.isArray(st.config.branches)) {
        return {
          ...st,
          config: {
            ...st.config,
            branches: st.config.branches.map((br) => ({
              ...br,
              stations: mapList(br.stations || []),
            })),
          },
        };
      }
      return st;
    });
  return { ...graph, stations: mapList(graph.stations) };
}

export function insertStationAtTarget(
  graph: WorkshopWorkflowGraph,
  target: WorkshopInsertionTarget,
  newStation: WorkshopStation
): WorkshopWorkflowGraph {
  if (target.parentBranchId === null) {
    const next = [...graph.stations];
    const safeIdx = Math.max(0, Math.min(target.index, next.length));
    next.splice(safeIdx, 0, newStation);
    return { ...graph, stations: next };
  }

  const insertInBranches = (list: WorkshopStation[]): WorkshopStation[] =>
    list.map((st) => {
      if (st.kind !== "decision" || !Array.isArray(st.config.branches)) return st;
      return {
        ...st,
        config: {
          ...st.config,
          branches: st.config.branches.map((br) => {
            if (br.id === target.parentBranchId) {
              const nextStations = [...(br.stations || [])];
              const safeIdx = Math.max(0, Math.min(target.index, nextStations.length));
              nextStations.splice(safeIdx, 0, newStation);
              return { ...br, stations: nextStations };
            }
            return { ...br, stations: insertInBranches(br.stations || []) };
          }),
        },
      };
    });

  return { ...graph, stations: insertInBranches(graph.stations) };
}

function deepCloneStationWithNewIds(station: WorkshopStation): WorkshopStation {
  const cloned: WorkshopStation = {
    ...station,
    id: nextWorkshopId(station.kind),
    name: `${station.name} (Copy)`,
    config: {
      ...station.config,
      criteria: station.config.criteria?.map((c) => ({ ...c, id: nextWorkshopId("crit") })),
      branches: station.config.branches?.map((br) => ({
        ...br,
        id: nextWorkshopId("br"),
        stations: (br.stations || []).map((child) => ({
          ...deepCloneStationWithNewIds(child),
          name: child.name,
        })),
      })),
    },
  };
  return cloned;
}

export function duplicateStationById(
  graph: WorkshopWorkflowGraph,
  stationId: string
): { graph: WorkshopWorkflowGraph; newStationId: string | null } {
  if (graph.trigger.id === stationId) return { graph, newStationId: null };
  let createdId: string | null = null;

  const dupInList = (list: WorkshopStation[]): WorkshopStation[] => {
    const out: WorkshopStation[] = [];
    for (const st of list) {
      if (st.id === stationId) {
        out.push(st);
        const copy = deepCloneStationWithNewIds(st);
        createdId = copy.id;
        out.push(copy);
      } else if (st.kind === "decision" && Array.isArray(st.config.branches)) {
        out.push({
          ...st,
          config: {
            ...st.config,
            branches: st.config.branches.map((br) => ({
              ...br,
              stations: dupInList(br.stations || []),
            })),
          },
        });
      } else {
        out.push(st);
      }
    }
    return out;
  };

  return { graph: { ...graph, stations: dupInList(graph.stations) }, newStationId: createdId };
}

export function removeStationById(
  graph: WorkshopWorkflowGraph,
  stationId: string
): WorkshopWorkflowGraph {
  if (graph.trigger.id === stationId) return graph;
  const removeFromList = (list: WorkshopStation[]): WorkshopStation[] =>
    list
      .filter((st) => st.id !== stationId)
      .map((st) => {
        if (st.kind === "decision" && Array.isArray(st.config.branches)) {
          return {
            ...st,
            config: {
              ...st.config,
              branches: st.config.branches.map((br) => ({
                ...br,
                stations: removeFromList(br.stations || []),
              })),
            },
          };
        }
        return st;
      });
  return { ...graph, stations: removeFromList(graph.stations) };
}

export function moveStationInPath(
  graph: WorkshopWorkflowGraph,
  stationId: string,
  direction: "earlier" | "later"
): WorkshopWorkflowGraph {
  if (graph.trigger.id === stationId) return graph;
  const moveInList = (list: WorkshopStation[]): WorkshopStation[] => {
    const idx = list.findIndex((s) => s.id === stationId);
    if (idx >= 0) {
      const targetIdx = direction === "earlier" ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= list.length) return list;
      const copy = [...list];
      const [item] = copy.splice(idx, 1);
      copy.splice(targetIdx, 0, item);
      return copy;
    }
    return list.map((st) => {
      if (st.kind === "decision" && Array.isArray(st.config.branches)) {
        return {
          ...st,
          config: {
            ...st.config,
            branches: st.config.branches.map((br) => ({
              ...br,
              stations: moveInList(br.stations || []),
            })),
          },
        };
      }
      return st;
    });
  };
  return { ...graph, stations: moveInList(graph.stations) };
}

// ─── 6. Comprehensive Validation Engine (Section 24) ─────────────────────────

export function validateWorkshopGraph(
  graph: WorkshopWorkflowGraph,
  env: WorkshopEnvironmentContext
): WorkshopValidationIssue[] {
  const issues: WorkshopValidationIssue[] = [];
  const seenIds = new Set<string>();

  // 1. Trigger validation
  const triggerEvent = (graph.trigger.config.triggerEvent || "").trim();
  if (!triggerEvent) {
    issues.push({
      id: "val-missing-trigger",
      stationId: graph.trigger.id,
      stationName: graph.trigger.name,
      code: "missing_trigger",
      severity: "error",
      title: "Missing starting trigger",
      message: "Choose what starts this automation before activating it.",
      remediation: "Select the starting station and pick a trigger event.",
    });
  } else if (!CANONICAL_TRIGGER_META[triggerEvent]) {
    issues.push({
      id: "val-invalid-trigger",
      stationId: graph.trigger.id,
      stationName: graph.trigger.name,
      code: "missing_trigger",
      severity: "error",
      title: "Unsupported trigger event",
      message: `The trigger "${triggerEvent}" is not recognized by the automation engine.`,
      remediation: "Select one of the supported Waypoint CRM triggers.",
    });
  }

  if (triggerEvent === "project_date" && !graph.trigger.config.projectDateSource) {
    issues.push({
      id: "val-missing-date-source",
      stationId: graph.trigger.id,
      stationName: graph.trigger.name,
      code: "missing_required_field",
      severity: "error",
      title: "Date source not selected",
      message: "Key-date automations require choosing which student or case date anchors the timeline.",
      remediation: "Open the trigger station and choose a Date Source field.",
    });
  }

  if (!env.canEdit) {
    issues.push({
      id: "val-perm-readonly",
      stationId: graph.trigger.id,
      stationName: graph.trigger.name,
      code: "missing_permission",
      severity: "warning",
      title: "Read-only permission",
      message: "Your role can inspect this automation but cannot save or publish changes.",
      remediation: "Ask an organization administrator to save or activate revisions.",
    });
  }

  if (graph.stations.length === 0) {
    issues.push({
      id: "val-no-steps",
      stationId: graph.trigger.id,
      stationName: graph.trigger.name,
      code: "disconnected_operation",
      severity: "error",
      title: "No actions configured",
      message: "This automation has a starting point but no stations after it yet.",
      remediation: "Use the + button or Add a step toolbox to insert at least one action.",
    });
  }

  const walk = (list: WorkshopStation[], depth: number) => {
    if (depth > 10) {
      issues.push({
        id: `val-loop-depth-${depth}`,
        stationId: list[0]?.id || graph.trigger.id,
        stationName: list[0]?.name || "Deep branch",
        code: "unsupported_loop",
        severity: "error",
        title: "Nesting depth exceeded",
        message: "This branch exceeds the safe maximum depth (10 nested decisions), which could indicate an unsupported loop.",
        remediation: "Simplify the branch structure or split into a separate automation.",
      });
      return;
    }

    list.forEach((st, idx) => {
      if (seenIds.has(st.id)) {
        issues.push({
          id: `val-dup-id-${st.id}`,
          stationId: st.id,
          stationName: st.name,
          code: "unsupported_loop",
          severity: "error",
          title: "Circular station reference",
          message: `Station "${st.name}" references an existing station ID, forming an unsupported loop.`,
          remediation: "Remove or recreate the duplicate station.",
        });
        return;
      }
      seenIds.add(st.id);

      // Unreachable station after an End station in the same sequence
      if (idx > 0 && list[idx - 1].kind === "end") {
        issues.push({
          id: `val-unreachable-${st.id}`,
          stationId: st.id,
          stationName: st.name,
          code: "disconnected_operation",
          severity: "warning",
          title: "Unreachable station",
          message: `"${st.name}" sits after an End station and will never execute.`,
          remediation: "Move this station earlier in the path or remove the preceding End station.",
        });
      }

      if (st.kind === "action") {
        const subtype = st.config.actionSubtype;
        if (!subtype) {
          issues.push({
            id: `val-unconf-act-${st.id}`,
            stationId: st.id,
            stationName: st.name,
            code: "unconfigured_action",
            severity: "error",
            title: "Unconfigured action",
            message: `Action station "${st.name}" does not have an operation selected.`,
            remediation: "Choose what this station should do in the lower workbench.",
          });
        } else if (subtype === "send_email") {
          if (!env.emailConfigured) {
            issues.push({
              id: `val-email-disc-${st.id}`,
              stationId: st.id,
              stationName: st.name,
              code: "unavailable_integration",
              severity: "warning",
              title: "Email disconnected",
              message: `"${st.name}" cannot send messages until company email is connected.`,
              remediation: "Reconnect Gmail or SMTP under Integrations before activating.",
              actionHref: "/integrations?returnTo=/automations",
              actionLabel: "Reconnect email",
            });
          }
          const tplId = (st.config.templateId || "").trim();
          const hasCustom = Boolean(st.config.emailSubject?.trim() && st.config.emailBody?.trim());
          if (!tplId && !hasCustom) {
            issues.push({
              id: `val-email-tpl-missing-${st.id}`,
              stationId: st.id,
              stationName: st.name,
              code: "missing_required_field",
              severity: "error",
              title: "Email template or body required",
              message: `"${st.name}" needs an email template or custom subject and message.`,
              remediation: "Select an email template or write custom content in the workbench.",
            });
          } else if (
            tplId &&
            env.knownEmailTemplateIds.length > 0 &&
            !env.knownEmailTemplateIds.includes(tplId)
          ) {
            issues.push({
              id: `val-email-tpl-inacc-${st.id}`,
              stationId: st.id,
              stationName: st.name,
              code: "inaccessible_template",
              severity: "warning",
              title: "Template not found",
              message: `Template "${st.config.templateName || tplId}" could not be verified in your company library.`,
              remediation: "Choose an active company email template in the workbench.",
            });
          }
        } else if (subtype === "assign_smart_file") {
          const fid = (st.config.fileId || "").trim();
          if (!fid) {
            issues.push({
              id: `val-file-missing-${st.id}`,
              stationId: st.id,
              stationName: st.name,
              code: "missing_required_field",
              severity: "error",
              title: "Smart File not selected",
              message: `"${st.name}" needs a Smart File or intake packet to assign.`,
              remediation: "Pick an available Smart File in the workbench.",
            });
          } else if (
            env.knownSmartFileIds.length > 0 &&
            !env.knownSmartFileIds.includes(fid)
          ) {
            issues.push({
              id: `val-file-inacc-${st.id}`,
              stationId: st.id,
              stationName: st.name,
              code: "inaccessible_template",
              severity: "warning",
              title: "Smart File unavailable",
              message: `Assigned file "${st.config.fileName || fid}" was not found in the active catalog.`,
              remediation: "Select a valid Smart File from your company catalog.",
            });
          }
        } else if (subtype === "send_sms" && !env.smsConfigured) {
          issues.push({
            id: `val-sms-disc-${st.id}`,
            stationId: st.id,
            stationName: st.name,
            code: "unavailable_integration",
            severity: "warning",
            title: "SMS connection unavailable",
            message: `"${st.name}" requires Quo SMS integration, which is not connected yet.`,
            remediation: "Connect Quo SMS or switch this step to an email or call task.",
            actionHref: "/integrations/quo",
            actionLabel: "Open Quo settings",
          });
        } else if (subtype === "create_task" && !(st.config.taskTitle || st.name).trim()) {
          issues.push({
            id: `val-task-title-${st.id}`,
            stationId: st.id,
            stationName: st.name,
            code: "missing_required_field",
            severity: "error",
            title: "Task title required",
            message: "Describe the task that should be created for the advocate.",
            remediation: "Enter a clear task title in the lower workbench.",
          });
        }
      }

      if (st.kind === "wait") {
        if (st.config.waitMode === "duration" && Number(st.config.delayValue || 0) <= 0) {
          issues.push({
            id: `val-wait-zero-${st.id}`,
            stationId: st.id,
            stationName: st.name,
            code: "missing_required_field",
            severity: "warning",
            title: "Wait duration is 0",
            message: `"${st.name}" has a zero duration and will advance immediately.`,
            remediation: "Set a duration greater than 0 or remove the Wait station.",
          });
        }
        if (st.config.waitMode === "until_date" && !st.config.untilDate) {
          issues.push({
            id: `val-wait-date-${st.id}`,
            stationId: st.id,
            stationName: st.name,
            code: "missing_required_field",
            severity: "error",
            title: "Target date required",
            message: `"${st.name}" is set to wait until a specific date, but no date is entered.`,
            remediation: "Choose a target calendar date in the workbench.",
          });
        }
      }

      if (st.kind === "decision") {
        const branches = st.config.branches || [];
        if (!(st.config.question || st.name).trim()) {
          issues.push({
            id: `val-dec-q-${st.id}`,
            stationId: st.id,
            stationName: st.name,
            code: "missing_required_field",
            severity: "error",
            title: "Decision question missing",
            message: "Give this switching gate a clear plain-language question.",
            remediation: "Enter a question such as \"Link received?\" in the workbench.",
          });
        }
        if (branches.length < 2) {
          issues.push({
            id: `val-dec-outcomes-${st.id}`,
            stationId: st.id,
            stationName: st.config.question || st.name,
            code: "missing_decision_outcome",
            severity: "error",
            title: "Missing decision outcomes",
            message: "A decision station needs at least two paths (for example, YES and NO).",
            remediation: "Add another outcome branch in the decision editor.",
          });
        }
        branches.forEach((br) => {
          if (!br.stations || br.stations.length === 0) {
            issues.push({
              id: `val-br-empty-${st.id}-${br.id}`,
              stationId: st.id,
              stationName: st.config.question || st.name,
              code: "invalid_destination",
              severity: "warning",
              title: `Empty "${br.label}" path`,
              message: `The "${br.label}" branch has no station configured yet.`,
              remediation: `Click the + button on the ${br.label} conveyor to add an action or End station.`,
            });
          } else {
            walk(br.stations, depth + 1);
          }
        });
      }

      if (st.kind === "approval") {
        if (!st.config.approverName?.trim() && !st.config.approverRole) {
          issues.push({
            id: `val-appr-recip-${st.id}`,
            stationId: st.id,
            stationName: st.name,
            code: "unconfigured_approval_recipient",
            severity: "error",
            title: "Approval recipient not set",
            message: `"${st.name}" requires an authorized advocate or supervisor recipient.`,
            remediation: "Select an approver role and recipient in the workbench.",
          });
        }
      }

      if (st.kind === "crofty") {
        if (!st.config.croftyGoal?.trim()) {
          issues.push({
            id: `val-crofty-goal-${st.id}`,
            stationId: st.id,
            stationName: st.name,
            code: "missing_required_field",
            severity: "error",
            title: "Crofty job goal missing",
            message: "Specify what Crofty should inspect or prepare at this station.",
            remediation: "Fill out \"What should Crofty do?\" in the lower workbench.",
          });
        }
        if (!env.aiEnabled || env.aiMode === "off") {
          issues.push({
            id: `val-crofty-off-${st.id}`,
            stationId: st.id,
            stationName: st.name,
            code: "prohibited_ai_processing",
            severity: "error",
            title: "AI processing disabled by company policy",
            message: `"${st.name}" is blocked because your company AI & Data Privacy policy currently disables AI features.`,
            remediation: "Enable authorized AI processing in Settings → AI & Data Privacy, or remove this station.",
            actionHref: "/settings/ai-privacy",
            actionLabel: "Open AI & Data Privacy",
          });
        } else if (env.aiMode === "local_only" && env.localAiWorkersOnline === 0) {
          issues.push({
            id: `val-crofty-local-${st.id}`,
            stationId: st.id,
            stationName: st.name,
            code: "prohibited_ai_processing",
            severity: "warning",
            title: "Local AI worker offline",
            message: `Company policy requires Local-Only AI processing, and no local worker is currently online. "${st.name}" will fail closed.`,
            remediation: "Start your company's local AI worker or configure the fallback action.",
            actionHref: "/settings/ai-privacy",
            actionLabel: "Check local workers",
          });
        }
      }
    });
  };

  walk(graph.stations, 0);
  return issues;
}

// ─── 7. Deterministic Layout Engine (Mini Map & Full Map, 75–200+ Stations) ─

export interface MapLayoutNode {
  id: string;
  kind: WorkshopStationKind;
  label: string;
  sublabel?: string;
  icon: FloorParcelIcon;
  x: number;
  y: number;
  width: number;
  height: number;
  branchLabel?: string;
  branchTone?: WorkshopBranch["tone"];
  parentBranchId: string | null;
  indexInBranch: number;
  depth: number;
  hasError: boolean;
  hasWarning: boolean;
  collapsedHasIssue?: boolean;
  appendInsertionTarget?: WorkshopInsertionTarget;
}

export interface MapLayoutEdge {
  id: string;
  fromId: string;
  toId: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  branchLabel?: string;
  branchTone?: WorkshopBranch["tone"];
  insertionTarget?: WorkshopInsertionTarget;
  afterStationName?: string;
}

export interface WorkshopSchematicLayout {
  nodes: MapLayoutNode[];
  edges: MapLayoutEdge[];
  width: number;
  height: number;
  totalStations: number;
  branchCount: number;
}

const MAP_NODE_W = 166;
const MAP_NODE_H = 56;
const MAP_DIAMOND_W = 132;
const MAP_DIAMOND_H = 76;
const MAP_GAP_X = 94;
const MAP_GAP_Y = 44;

function subtreeHasValidationIssue(
  st: WorkshopStation,
  issueMap: Map<string, { error: boolean; warning: boolean }>
): boolean {
  if (issueMap.has(st.id)) return true;
  if (st.kind === "decision" && Array.isArray(st.config.branches)) {
    for (const br of st.config.branches) {
      for (const child of br.stations || []) {
        if (subtreeHasValidationIssue(child, issueMap)) return true;
      }
    }
  }
  return false;
}

export function computeWorkshopSchematicLayout(
  graph: WorkshopWorkflowGraph,
  issues: WorkshopValidationIssue[] = [],
  collapsedDecisionIds: Set<string> = new Set(),
  applyManualLayout: boolean = true
): WorkshopSchematicLayout {
  const issueMap = new Map<string, { error: boolean; warning: boolean }>();
  for (const iss of issues) {
    const cur = issueMap.get(iss.stationId) || { error: false, warning: false };
    if (iss.severity === "error") cur.error = true;
    else cur.warning = true;
    issueMap.set(iss.stationId, cur);
  }

  // Recursive subtree height calculation so branches never collide even at 100+ stations
  const measureList = (list: WorkshopStation[]): { width: number; height: number } => {
    if (list.length === 0) return { width: 118, height: MAP_NODE_H };
    let totalW = 0;
    let maxH = MAP_NODE_H;
    list.forEach((st, idx) => {
      const m = measureStation(st);
      totalW += m.width + (idx > 0 ? MAP_GAP_X : 0);
      if (m.height > maxH) maxH = m.height;
    });
    return { width: totalW, height: maxH };
  };

  const measureStation = (st: WorkshopStation): { width: number; height: number } => {
    if (st.kind === "decision" && !collapsedDecisionIds.has(st.id)) {
      const branches = st.config.branches || [];
      if (branches.length === 0) return { width: MAP_DIAMOND_W, height: MAP_DIAMOND_H };
      let maxBranchW = 160;
      let sumBranchH = 0;
      branches.forEach((br, idx) => {
        const bm = measureList(br.stations || []);
        if (bm.width > maxBranchW) maxBranchW = bm.width;
        sumBranchH += bm.height + (idx > 0 ? MAP_GAP_Y : 0);
      });
      return {
        width: MAP_DIAMOND_W + MAP_GAP_X + 64 + maxBranchW,
        height: Math.max(MAP_DIAMOND_H, sumBranchH),
      };
    }
    return {
      width: st.kind === "decision" ? MAP_DIAMOND_W : MAP_NODE_W,
      height: st.kind === "decision" ? MAP_DIAMOND_H : MAP_NODE_H,
    };
  };

  const nodes: MapLayoutNode[] = [];
  const edges: MapLayoutEdge[] = [];
  let branchCount = 0;

  const rootMetric = measureList(graph.stations);
  const startX = 40;
  const totalHeight = Math.max(250, rootMetric.height + 100);
  const rootCenterY = totalHeight / 2;

  const trigFlags = issueMap.get(graph.trigger.id) || { error: false, warning: false };
  const triggerNode: MapLayoutNode = {
    id: graph.trigger.id,
    kind: "trigger",
    label: graph.trigger.name,
    sublabel: graph.trigger.config.triggerEvent
      ? getTriggerMeta(graph.trigger.config.triggerEvent).label
      : "Unconfigured",
    icon: graph.trigger.icon,
    x: startX,
    y: rootCenterY - MAP_NODE_H / 2,
    width: MAP_NODE_W,
    height: MAP_NODE_H,
    parentBranchId: null,
    indexInBranch: -1,
    depth: 0,
    hasError: trigFlags.error,
    hasWarning: trigFlags.warning,
    appendInsertionTarget:
      graph.stations.length === 0
        ? { parentBranchId: null, branchLabel: "Main line", index: 0 }
        : undefined,
  };
  nodes.push(triggerNode);

  const placeList = (
    list: WorkshopStation[],
    originX: number,
    centerY: number,
    depth: number,
    parentBranchId: string | null,
    parentBranchLabel: string,
    incomingFrom: { id: string; name: string; x: number; y: number } | null,
    incomingBranch?: { label: string; tone: WorkshopBranch["tone"] }
  ): { endX: number } => {
    let cursorX = originX;
    let prevAnchor = incomingFrom;
    let pendingBranch = incomingBranch;

    list.forEach((st, idx) => {
      const flags = issueMap.get(st.id) || { error: false, warning: false };
      const isLastInList = idx === list.length - 1;
      const incomingInsertTarget: WorkshopInsertionTarget = {
        parentBranchId,
        branchLabel: parentBranchLabel,
        index: idx,
      };

      if (st.kind === "decision") {
        const isCollapsed = collapsedDecisionIds.has(st.id);
        const dNode: MapLayoutNode = {
          id: st.id,
          kind: "decision",
          label: st.config.question || st.name,
          sublabel: isCollapsed
            ? `${st.config.branches?.length || 0} paths (collapsed)`
            : `${st.config.branches?.length || 0} paths`,
          icon: st.icon,
          x: cursorX,
          y: centerY - MAP_DIAMOND_H / 2,
          width: MAP_DIAMOND_W,
          height: MAP_DIAMOND_H,
          branchLabel: pendingBranch?.label,
          branchTone: pendingBranch?.tone,
          parentBranchId,
          indexInBranch: idx,
          depth,
          hasError: flags.error,
          hasWarning: flags.warning,
          collapsedHasIssue: isCollapsed ? subtreeHasValidationIssue(st, issueMap) : false,
        };
        nodes.push(dNode);

        if (prevAnchor) {
          edges.push({
            id: `edge-${prevAnchor.id}-${dNode.id}`,
            fromId: prevAnchor.id,
            toId: dNode.id,
            x1: prevAnchor.x,
            y1: prevAnchor.y,
            x2: dNode.x,
            y2: dNode.y + dNode.height / 2,
            branchLabel: pendingBranch?.label,
            branchTone: pendingBranch?.tone,
            insertionTarget: incomingInsertTarget,
            afterStationName: prevAnchor.name,
          });
        }
        pendingBranch = undefined;

        const branches = st.config.branches || [];
        if (branches.length > 0 && !isCollapsed) {
          branchCount += branches.length;
          const branchMetrics = branches.map((br) => measureList(br.stations || []));
          const totalBrH =
            branchMetrics.reduce((acc, m) => acc + m.height, 0) +
            Math.max(0, branches.length - 1) * MAP_GAP_Y;
          let branchTopY = centerY - totalBrH / 2;
          let maxEndX = cursorX + MAP_DIAMOND_W;

          branches.forEach((br, bIdx) => {
            const bm = branchMetrics[bIdx];
            const brCenterY = branchTopY + bm.height / 2;
            const branchStartX = cursorX + MAP_DIAMOND_W + MAP_GAP_X + 64;

            if ((br.stations || []).length > 0) {
              const placed = placeList(
                br.stations,
                branchStartX,
                brCenterY,
                depth + 1,
                br.id,
                `${br.label} path`,
                {
                  id: dNode.id,
                  name: `${st.config.question || st.name} (${br.label})`,
                  x: dNode.x + dNode.width,
                  y: dNode.y + dNode.height / 2,
                },
                { label: br.label, tone: br.tone }
              );
              if (placed.endX > maxEndX) maxEndX = placed.endX;
            } else {
              const emptyId = `${br.id}-empty`;
              nodes.push({
                id: emptyId,
                kind: "end",
                label: `${br.label} (empty)`,
                icon: "stop",
                x: branchStartX,
                y: brCenterY - 20,
                width: 118,
                height: 40,
                branchLabel: br.label,
                branchTone: br.tone,
                parentBranchId: br.id,
                indexInBranch: 0,
                depth: depth + 1,
                hasError: false,
                hasWarning: true,
              });
              edges.push({
                id: `edge-${dNode.id}-${emptyId}`,
                fromId: dNode.id,
                toId: emptyId,
                x1: dNode.x + dNode.width,
                y1: dNode.y + dNode.height / 2,
                x2: branchStartX,
                y2: brCenterY,
                branchLabel: br.label,
                branchTone: br.tone,
                insertionTarget: {
                  parentBranchId: br.id,
                  branchLabel: `${br.label} path`,
                  index: 0,
                },
                afterStationName: `${st.config.question || st.name} (${br.label})`,
              });
              if (branchStartX + 118 > maxEndX) maxEndX = branchStartX + 118;
            }
            branchTopY += bm.height + MAP_GAP_Y;
          });

          cursorX = maxEndX + MAP_GAP_X;
          prevAnchor = {
            id: dNode.id,
            name: st.config.question || st.name,
            x: maxEndX,
            y: centerY,
          };
        } else {
          cursorX += MAP_DIAMOND_W + MAP_GAP_X;
          prevAnchor = {
            id: dNode.id,
            name: st.config.question || st.name,
            x: dNode.x + dNode.width,
            y: centerY,
          };
        }
      } else {
        const nNode: MapLayoutNode = {
          id: st.id,
          kind: st.kind,
          label: st.name,
          sublabel:
            st.kind === "wait"
              ? "Wait"
              : st.kind === "approval"
                ? st.config.approverName || "Approval"
                : st.kind === "crofty"
                  ? `Crofty · ${st.config.croftyExecutionLevel || "prepare"}`
                  : st.kind === "end"
                    ? "End path"
                    : st.config.actionSubtype?.replace(/_/g, " "),
          icon: st.icon,
          x: cursorX,
          y: centerY - MAP_NODE_H / 2,
          width: MAP_NODE_W,
          height: MAP_NODE_H,
          branchLabel: pendingBranch?.label,
          branchTone: pendingBranch?.tone,
          parentBranchId,
          indexInBranch: idx,
          depth,
          hasError: flags.error,
          hasWarning: flags.warning,
          appendInsertionTarget:
            isLastInList && st.kind !== "end"
              ? {
                  parentBranchId,
                  branchLabel: parentBranchLabel,
                  index: idx + 1,
                }
              : undefined,
        };
        nodes.push(nNode);

        if (prevAnchor) {
          edges.push({
            id: `edge-${prevAnchor.id}-${nNode.id}`,
            fromId: prevAnchor.id,
            toId: nNode.id,
            x1: prevAnchor.x,
            y1: prevAnchor.y,
            x2: nNode.x,
            y2: nNode.y + nNode.height / 2,
            branchLabel: pendingBranch?.label,
            branchTone: pendingBranch?.tone,
            insertionTarget: incomingInsertTarget,
            afterStationName: prevAnchor.name,
          });
        }
        pendingBranch = undefined;
        cursorX += MAP_NODE_W + MAP_GAP_X;
        prevAnchor = { id: nNode.id, name: st.name, x: nNode.x + nNode.width, y: centerY };
      }
    });

    return { endX: Math.max(originX, cursorX - MAP_GAP_X) };
  };

  const placedRoot = placeList(
    graph.stations,
    triggerNode.x + triggerNode.width + MAP_GAP_X,
    rootCenterY,
    0,
    null,
    "Main line",
    {
      id: triggerNode.id,
      name: triggerNode.label,
      x: triggerNode.x + triggerNode.width,
      y: rootCenterY,
    }
  );

  // Apply persisted Grid View manual visual offsets WITHOUT altering execution graph order
  if (applyManualLayout && graph.gridLayout) {
    const nodeById = new Map<string, MapLayoutNode>();
    for (const n of nodes) {
      const override = graph.gridLayout[n.id];
      if (
        override &&
        typeof override.x === "number" &&
        typeof override.y === "number" &&
        Number.isFinite(override.x) &&
        Number.isFinite(override.y)
      ) {
        n.x = Math.max(20, override.x);
        n.y = Math.max(20, override.y);
      }
      nodeById.set(n.id, n);
    }
    for (const edge of edges) {
      const from = nodeById.get(edge.fromId);
      const to = nodeById.get(edge.toId);
      if (from && to) {
        edge.x1 = from.x + from.width;
        edge.y1 = from.y + from.height / 2;
        edge.x2 = to.x;
        edge.y2 = to.y + to.height / 2;
      }
    }
  }

  const maxX = Math.max(
    720,
    placedRoot.endX + 80,
    ...nodes.map((n) => n.x + n.width + 80)
  );
  const maxY = Math.max(
    280,
    totalHeight,
    ...nodes.map((n) => n.y + n.height + 60)
  );

  return {
    nodes,
    edges,
    width: maxX,
    height: maxY,
    totalStations: flattenAllStations(graph).length,
    branchCount,
  };
}

/**
 * Updates visual grid coordinates for one or more stations (layout-only — zero change to execution order).
 */
export function updateGridLayoutPositions(
  graph: WorkshopWorkflowGraph,
  updates: Record<string, { x: number; y: number }>,
  snapToGrid = false
): WorkshopWorkflowGraph {
  const nextLayout: Record<string, { x: number; y: number }> = {
    ...(graph.gridLayout || {}),
  };
  for (const [id, pos] of Object.entries(updates)) {
    const x = snapToGrid ? Math.round(pos.x / 20) * 20 : Math.round(pos.x);
    const y = snapToGrid ? Math.round(pos.y / 20) * 20 : Math.round(pos.y);
    nextLayout[id] = { x: Math.max(20, x), y: Math.max(20, y) };
  }
  return { ...graph, gridLayout: nextLayout };
}

/**
 * Auto-arranges the Grid View by resetting manual coordinate overrides (undoable through shared Undo stack).
 */
export function autoArrangeGridLayout(graph: WorkshopWorkflowGraph): WorkshopWorkflowGraph {
  const next = { ...graph };
  delete next.gridLayout;
  return next;
}

/**
 * Safely reconnects a station so `stationToMoveId` executes immediately after `afterStationId`
 * (or rejects invalid / circular / trigger-target connections cleanly with an explanation).
 */
export function reconnectStationAfter(
  graph: WorkshopWorkflowGraph,
  afterStationId: string,
  stationToMoveId: string
): { ok: true; graph: WorkshopWorkflowGraph } | { ok: false; reason: string } {
  if (afterStationId === stationToMoveId) {
    return { ok: false, reason: "A station cannot connect to itself." };
  }
  if (stationToMoveId === graph.trigger.id) {
    return { ok: false, reason: "The starting trigger must remain the entry point of the automation." };
  }
  const moving = findStationById(graph, stationToMoveId);
  const anchor = findStationById(graph, afterStationId);
  if (!moving || !anchor) {
    return { ok: false, reason: "Selected station could not be found." };
  }
  if (anchor.kind === "end") {
    return { ok: false, reason: "Cannot connect another station after an End terminal." };
  }
  // Prevent circular nesting (cannot connect a decision into one of its own descendants)
  const isDescendant = (parent: WorkshopStation, targetId: string): boolean => {
    if (parent.kind !== "decision") return false;
    for (const br of parent.config.branches || []) {
      for (const child of br.stations || []) {
        if (child.id === targetId || isDescendant(child, targetId)) return true;
      }
    }
    return false;
  };
  if (isDescendant(moving, afterStationId)) {
    return {
      ok: false,
      reason: "Circular execution loops are not supported by the automation engine.",
    };
  }

  // Remove moving station from its old spot and insert cleanly right after anchor
  const stripped = removeStationById(graph, stationToMoveId);
  if (afterStationId === stripped.trigger.id) {
    return {
      ok: true,
      graph: insertStationAtTarget(
        stripped,
        { parentBranchId: null, branchLabel: "Main line", index: 0 },
        moving
      ),
    };
  }
  const flat = flattenAllStations(stripped);
  const anchorMeta = flat.find((f) => f.station.id === afterStationId);
  if (!anchorMeta) {
    return { ok: false, reason: "Target connection point is no longer reachable." };
  }
  return {
    ok: true,
    graph: insertStationAtTarget(
      stripped,
      {
        parentBranchId: anchorMeta.parentBranchId,
        branchLabel: anchorMeta.branchLabel || "Main line",
        index: anchorMeta.indexInList + 1,
      },
      moving
    ),
  };
}

// ─── 8. Crofty — Deterministic 5-Level Explain My Automation (Section 19) ────

export interface CroftyExplanationItem {
  id: string;
  stationId: string;
  title: string;
  detail: string;
  badge?: string;
  severity?: "info" | "warning" | "error";
}

export interface CroftyAutomationExplanation {
  generatedMode: "deterministic" | "ai_enhanced";
  fingerprint: string;
  quickSummary: string;
  stepByStep: CroftyExplanationItem[];
  decisionPaths: CroftyExplanationItem[];
  whatCouldGoWrong: CroftyExplanationItem[];
  whatWillThisSend: CroftyExplanationItem[];
}

export function computeGraphFingerprint(graph: WorkshopWorkflowGraph): string {
  const raw = JSON.stringify(graph);
  let hash = 5381;
  for (let i = 0; i < raw.length; i++) {
    hash = (hash * 33) ^ raw.charCodeAt(i);
  }
  return `wf-${(hash >>> 0).toString(16)}`;
}

export function explainWorkshopGraphDeterministic(
  graph: WorkshopWorkflowGraph,
  issues: WorkshopValidationIssue[],
  env: WorkshopEnvironmentContext
): CroftyAutomationExplanation {
  const triggerEvent = graph.trigger.config.triggerEvent || "";
  const triggerPhrase = triggerEvent
    ? getTriggerMeta(triggerEvent).label.toLowerCase()
    : "no starting trigger is selected yet";

  const stepByStep: CroftyExplanationItem[] = [
    {
      id: `exp-step-${graph.trigger.id}`,
      stationId: graph.trigger.id,
      title: `Starts when: ${graph.trigger.name}`,
      detail: triggerEvent
        ? `This automation begins automatically when ${triggerPhrase}.`
        : "No starting trigger has been configured yet.",
      badge: "Trigger",
    },
  ];
  const decisionPaths: CroftyExplanationItem[] = [];
  const whatWillThisSend: CroftyExplanationItem[] = [];

  const describeStationPlain = (st: WorkshopStation): string => {
    if (st.kind === "wait") {
      if (st.config.waitMode === "before_event") {
        return `Pauses until ${st.config.delayValue || 1} ${st.config.delayUnit || "days"} before the scheduled event.`;
      }
      if (st.config.waitMode === "until_date" && st.config.untilDate) {
        return `Waits until ${st.config.untilDate}.`;
      }
      return `Waits ${st.config.delayValue || 1} ${st.config.delayUnit || "days"} before moving to the next station.`;
    }
    if (st.kind === "decision") {
      const q = st.config.question || st.name;
      const brLabels = (st.config.branches || []).map((b) => b.label).join(", ");
      return `Checks "${q}" and routes the line down one of ${st.config.branches?.length || 0} paths (${brLabels || "none yet"}).`;
    }
    if (st.kind === "approval") {
      return `Holds for ${st.config.approverName || "an authorized advocate"} to review and approve before continuing.`;
    }
    if (st.kind === "crofty") {
      const levelLabel =
        st.config.croftyExecutionLevel === "observe"
          ? "observe only"
          : st.config.croftyExecutionLevel === "request_approval"
            ? "prepare and request human approval"
            : st.config.croftyExecutionLevel === "execute_authorized"
              ? "run an explicitly authorized task"
              : "prepare an internal draft";
      return `Crofty will ${levelLabel}: ${st.config.croftyGoal || st.name}. Reviewer: ${st.config.croftyReviewer || "Assigned advocate"}.`;
    }
    if (st.kind === "end") {
      return st.config.endSummaryNote || `Ends this path (${st.config.endOutcome?.replace(/_/g, " ") || "complete"}).`;
    }
    const sub = st.config.actionSubtype || "create_task";
    if (sub === "send_email") {
      return `Sends an email to the ${st.config.recipientScope || "parent"} using "${st.config.templateName || st.config.emailSubject || "selected template"}".`;
    }
    if (sub === "assign_smart_file") {
      return `Assigns "${st.config.fileName || st.name}" to the family's Parent Portal${st.config.notifyParentByEmail ? " and notifies the parent by email" : ""}.`;
    }
    if (sub === "send_sms") {
      return `Queues an SMS reminder via Quo messaging.`;
    }
    if (sub === "update_appointment") {
      return `Confirms or updates the scheduled appointment record (${st.name}).`;
    }
    return `Creates an internal advocate task: "${st.config.taskTitle || st.name}".`;
  };

  let seqNum = 1;
  const walk = (list: WorkshopStation[], branchPrefix: string | null) => {
    for (const st of list) {
      const labelPrefix = branchPrefix ? `[${branchPrefix}] ` : "";
      stepByStep.push({
        id: `exp-step-${st.id}-${seqNum}`,
        stationId: st.id,
        title: `${seqNum}. ${labelPrefix}${st.kind === "decision" ? st.config.question || st.name : st.name}`,
        detail: describeStationPlain(st),
        badge: st.kind.toUpperCase(),
      });
      seqNum += 1;

      if (st.kind === "action") {
        const sub = st.config.actionSubtype;
        if (sub === "send_email") {
          whatWillThisSend.push({
            id: `exp-send-${st.id}`,
            stationId: st.id,
            title: `${labelPrefix}Email: ${st.name}`,
            detail: `Recipient: ${st.config.recipientScope || "Parent / Guardian"} · Template: ${st.config.templateName || st.config.emailSubject || "(not selected)"} · Sender: ${env.emailConfigured ? env.emailSender || "Connected company email" : "Disconnected (blocked until reconnected)"}`,
            badge: env.emailConfigured ? "Email" : "Blocked",
            severity: env.emailConfigured ? "info" : "warning",
          });
        } else if (sub === "assign_smart_file") {
          whatWillThisSend.push({
            id: `exp-send-${st.id}`,
            stationId: st.id,
            title: `${labelPrefix}Parent Portal Assignment: ${st.config.fileName || st.name}`,
            detail: `Published to the student's Parent Portal.${st.config.notifyParentByEmail ? " Also sends an email alert to the parent." : " No external email sent."}`,
            badge: "Portal",
            severity: "info",
          });
        } else if (sub === "send_sms") {
          whatWillThisSend.push({
            id: `exp-send-${st.id}`,
            stationId: st.id,
            title: `${labelPrefix}SMS Message: ${st.name}`,
            detail: env.smsConfigured
              ? "Sends an SMS through your connected Quo line."
              : "Blocked — Quo SMS is not currently connected.",
            badge: env.smsConfigured ? "SMS" : "Unavailable",
            severity: "warning",
          });
        }
      }

      if (st.kind === "decision") {
        const q = st.config.question || st.name;
        const critSummary = (st.config.criteria || [])
          .map((c) => {
            const fLabel =
              WORKSHOP_CONDITION_FIELDS.find((f) => f.id === c.field)?.label || c.field;
            const opLabel = CONDITION_OPERATOR_LABELS[c.operator] || c.operator;
            return `${fLabel} ${opLabel}${c.value ? ` "${c.value}"` : ""}`;
          })
          .join(` ${st.config.criteriaLogic || "AND"} `);

        for (const br of st.config.branches || []) {
          const actionsText =
            br.stations.length > 0
              ? br.stations
                  .map((s) => (s.kind === "decision" ? `checks "${s.config.question || s.name}"` : s.name))
                  .join(" → ")
              : "no stations configured yet";
          decisionPaths.push({
            id: `exp-dec-${st.id}-${br.id}`,
            stationId: st.id,
            title: `When "${q}" is ${br.label}${br.isFallback ? " (Fallback)" : ""}`,
            detail: `${critSummary ? `Condition checked: ${critSummary}. ` : ""}Path executes: ${actionsText}.`,
            badge: br.label,
          });
          walk(br.stations || [], branchPrefix ? `${branchPrefix} › ${br.label}` : br.label);
        }
      }
    }
  };

  walk(graph.stations, null);

  // Build crisp business-language Quick Summary directly from actual configured nodes
  const quickParts: string[] = [];
  if (!triggerEvent) {
    quickParts.push("This draft does not have a starting trigger yet.");
  } else {
    quickParts.push(`When ${triggerPhrase}, "${graph.name}" starts automatically.`);
  }
  const firstDecision = graph.stations.find((s) => s.kind === "decision");
  if (firstDecision && firstDecision.config.branches?.length) {
    const q = (firstDecision.config.question || firstDecision.name).replace(/\?$/, "");
    const branchClauses = firstDecision.config.branches.slice(0, 3).map((br) => {
      const firstAct = br.stations[0]?.name || "takes no further action";
      return `when ${q.toLowerCase()} is ${br.label}, it runs "${firstAct}"`;
    });
    quickParts.push(`At the decision gate, ${branchClauses.join("; ")}.`);
  } else if (graph.stations.length > 0) {
    const names = graph.stations
      .slice(0, 3)
      .map((s) => `"${s.name}"`)
      .join(", then ");
    quickParts.push(
      `It runs ${names}${graph.stations.length > 3 ? `, plus ${graph.stations.length - 3} more station(s)` : ""}.`
    );
  }
  if (whatWillThisSend.length === 0) {
    quickParts.push("No external emails or parent messages are sent by this configuration.");
  } else {
    quickParts.push(
      `It includes ${whatWillThisSend.length} external or parent-visible communication step${whatWillThisSend.length === 1 ? "" : "s"}.`
    );
  }

  const whatCouldGoWrong: CroftyExplanationItem[] = issues.map((iss) => ({
    id: `exp-err-${iss.id}`,
    stationId: iss.stationId,
    title: `${iss.title} (${iss.stationName})`,
    detail: `${iss.message} ${iss.remediation}`,
    badge: iss.severity === "error" ? "Blocking" : "Attention",
    severity: iss.severity,
  }));

  return {
    generatedMode: "deterministic",
    fingerprint: computeGraphFingerprint(graph),
    quickSummary: quickParts.join(" "),
    stepByStep,
    decisionPaths,
    whatCouldGoWrong,
    whatWillThisSend,
  };
}
