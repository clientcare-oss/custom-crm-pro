/**
 * shared/automationFactoryGraph.ts
 *
 * Canonical Factory Floor data model, operational status classifier,
 * plain-language label translator, and decision-path graph builder.
 *
 * Shared cleanly between server health diagnostics and client Factory Floor UI.
 * Every node, branch, and issue is derived strictly from actual saved workflow
 * definitions and real dependency/execution state — never fabricated.
 */

export type AutomationConfigState = "draft" | "enabled" | "paused" | "archived";

export type AutomationHealthState =
  | "operational"
  | "needs_attention"
  | "missing_connection"
  | "invalid_configuration"
  | "permission_restricted"
  | "unverified";

export type AutomationExecutionState =
  | "idle"
  | "waiting"
  | "scheduled"
  | "running"
  | "completed"
  | "failed"
  | "cancelled";

export type PilotLightColor =
  | "green"
  | "amber"
  | "red"
  | "white"
  | "unlit"
  | "blue";

export type FloorFilterBucket =
  | "all"
  | "running"
  | "draft"
  | "paused"
  | "needs_attention"
  | "archived";

export type MaintenanceIssueCode =
  | "email_disconnected"
  | "missing_template"
  | "missing_smart_file"
  | "invalid_trigger"
  | "missing_date_source"
  | "no_steps"
  | "calendar_unverified"
  | "sms_disconnected"
  | "local_ai_offline"
  | "approval_required"
  | "held_overdue_jobs"
  | "recent_run_failed"
  | "permission_restricted";

export interface AutomationMaintenanceIssue {
  id: string;
  code: MaintenanceIssueCode;
  severity: "warning" | "critical";
  title: string;
  impact: string;
  actionLabel: string;
  actionType: "navigate" | "open_workshop" | "open_activity" | "open_settings";
  actionHref?: string;
  stepIndex?: number;
  nodeId?: string;
  branchId?: string;
}

export type FloorParcelIcon =
  | "inquiry"
  | "calendar"
  | "clock"
  | "mail"
  | "task"
  | "file"
  | "contract"
  | "payment"
  | "stage"
  | "tag"
  | "link"
  | "phone"
  | "approval"
  | "ai"
  | "check"
  | "stop"
  | "zap";

/**
 * Optional structured branching configuration persisted inside `step.config.branching`.
 * Supports binary YES/NO decisions, multi-outcome switches (e.g. Ready to enroll /
 * Needs more time / Not interested / Unable to reach), nested conditions,
 * waiting/approval/action steps, fallback paths, rejoining paths, and stop markers.
 */
export interface StoredBranchNode {
  id: string;
  kind: "action" | "wait" | "approval" | "decision" | "end" | "stop" | "rejoin";
  label: string;
  actionType?: "email" | "task" | "file" | "sms" | "ai" | "calendar" | "approval" | "webhook";
  icon?: FloorParcelIcon;
  detail?: string;
  templateId?: string | number;
  fileId?: string | number;
  assigneeName?: string;
  requiresApproval?: boolean;
  delayValue?: number;
  delayUnit?: string;
  // For nested decision nodes:
  question?: string;
  branchMode?: "binary" | "multi";
  branches?: StoredDecisionBranch[];
  rejoinsMainFlow?: boolean;
}

export interface StoredDecisionBranch {
  id: string;
  label: string; // e.g. "YES", "NO", "Ready to enroll", "Needs more time"
  tone?: "yes" | "no" | "neutral" | "gold" | "teal" | "slate";
  isFallback?: boolean;
  endsWorkflow?: boolean;
  rejoinsMainFlow?: boolean;
  nodes: StoredBranchNode[];
}

export interface StoredStepBranching {
  mode: "binary" | "multi";
  question: string;
  compactSummaryLabel?: string; // e.g. "Link missing"
  compactSummaryIcon?: FloorParcelIcon;
  rejoinsMainFlow?: boolean;
  branches: StoredDecisionBranch[];
}

export interface FloorParcelNode {
  id: string;
  kind: "trigger" | "action" | "wait" | "approval" | "end" | "stop" | "rejoin";
  label: string;
  sublabel?: string;
  icon: FloorParcelIcon;
  stepIndex?: number;
  actionType?: string;
  technicalDetail?: string;
  branchId?: string;
  issues: AutomationMaintenanceIssue[];
}

export interface FloorDecisionBranch {
  id: string;
  label: string;
  tone: "yes" | "no" | "neutral" | "gold" | "teal" | "slate";
  isFallback?: boolean;
  endsWorkflow?: boolean;
  rejoinsMainFlow?: boolean;
  items: FloorExpandedItem[];
  issues: AutomationMaintenanceIssue[];
}

export interface FloorDecisionNode {
  id: string;
  kind: "decision";
  question: string;
  mode: "binary" | "multi";
  stepIndex?: number;
  rejoinsMainFlow?: boolean;
  branches: FloorDecisionBranch[];
}

export type FloorExpandedItem = FloorParcelNode | FloorDecisionNode;

export interface FloorCompactModel {
  parcels: FloorParcelNode[];
  hiddenStepsCount: number;
  additionalPathsCount: number;
  hasExpandableContent: boolean;
  hasDecisions: boolean;
  expandSummaryLabel: string | null;
}

export interface AutomationFloorStepInput {
  id?: string | number;
  stepNumber?: number;
  type: "email" | "task" | "file" | string;
  title: string;
  delayValue?: number;
  delayUnit?: string;
  delayAnchor?: string;
  config?: Record<string, any>;
}

export interface AutomationFloorInput {
  id: number | string;
  name: string;
  description?: string;
  triggerEvent: string;
  isActive: boolean;
  triggerConfig?: Record<string, any> | null;
  steps: AutomationFloorStepInput[];
  lastRunAt?: string | null;
  activeRunsCount?: number;
  queuedRunsCount?: number;
  runningRunsCount?: number;
  completedRunsCount?: number;
  failedRunsCount?: number;
  totalRunsCount?: number;
}

export interface FactoryFloorAutomationSummary {
  id: number;
  companyId: string;
  name: string;
  description: string;
  triggerEvent: string;
  triggerLabel: string;
  moduleLabel: string;
  categoryLabel: string;
  isActive: boolean;
  configState: AutomationConfigState;
  healthState: AutomationHealthState;
  executionState: AutomationExecutionState;
  pilotLight: PilotLightColor;
  statusLabel: string;
  filterBucket: Exclude<FloorFilterBucket, "all">;
  lastRunAt: string | null;
  totalRunsCount: number;
  activeRunsCount: number;
  queuedRunsCount: number;
  runningRunsCount: number;
  completedRunsCount: number;
  failedRunsCount: number;
  todaySuccessCount: number;
  todayFailedCount: number;
  triggerConfig: Record<string, any> | null;
  steps: AutomationFloorStepInput[];
  issues: AutomationMaintenanceIssue[];
  createdAt: string;
  updatedAt: string;
}

// ─── Plain-Language Translation Maps ─────────────────────────────────────────

export const CANONICAL_TRIGGER_META: Record<
  string,
  {
    label: string;
    compactLabel: string;
    icon: FloorParcelIcon;
    moduleLabel: string;
    categoryLabel: string;
  }
> = {
  lead_form_submitted: {
    label: "Lead form submitted",
    compactLabel: "New inquiry",
    icon: "inquiry",
    moduleLabel: "Lead Center",
    categoryLabel: "Inquiry & Intake",
  },
  questionnaire_submitted: {
    label: "Questionnaire submitted",
    compactLabel: "Intake submitted",
    icon: "file",
    moduleLabel: "Parent Portal",
    categoryLabel: "Inquiry & Intake",
  },
  meeting_scheduled: {
    label: "Meeting scheduled",
    compactLabel: "Meeting scheduled",
    icon: "calendar",
    moduleLabel: "Calendar",
    categoryLabel: "Scheduling & Prep",
  },
  session_scheduled: {
    label: "Session scheduled",
    compactLabel: "Session booked",
    icon: "calendar",
    moduleLabel: "Calendar",
    categoryLabel: "Scheduling & Prep",
  },
  session_starts: {
    label: "Session starts",
    compactLabel: "Session starting",
    icon: "clock",
    moduleLabel: "Calendar",
    categoryLabel: "Session Lifecycle",
  },
  session_ends: {
    label: "Session ends",
    compactLabel: "Meeting ended",
    icon: "calendar",
    moduleLabel: "Meeting Workspace",
    categoryLabel: "Post-Meeting",
  },
  file_completed: {
    label: "File is completed",
    compactLabel: "Document uploaded",
    icon: "file",
    moduleLabel: "Document Vault",
    categoryLabel: "Files & Documents",
  },
  payment_received: {
    label: "Payment received",
    compactLabel: "Payment received",
    icon: "payment",
    moduleLabel: "Billing",
    categoryLabel: "Billing & Enrollment",
  },
  first_payment_paid: {
    label: "First payment paid",
    compactLabel: "First payment",
    icon: "payment",
    moduleLabel: "Billing",
    categoryLabel: "Billing & Enrollment",
  },
  invoice_paid_in_full: {
    label: "Invoice paid in full",
    compactLabel: "Invoice paid",
    icon: "payment",
    moduleLabel: "Invoices",
    categoryLabel: "Billing & Enrollment",
  },
  contract_signed: {
    label: "Contract signed",
    compactLabel: "Contract signed",
    icon: "contract",
    moduleLabel: "Agreements",
    categoryLabel: "Agreements & Onboarding",
  },
  all_signatures_collected: {
    label: "All signatures collected",
    compactLabel: "All signed",
    icon: "contract",
    moduleLabel: "Agreements",
    categoryLabel: "Agreements & Onboarding",
  },
  project_date: {
    label: "Project date",
    compactLabel: "Key date reached",
    icon: "calendar",
    moduleLabel: "Cases & Timeline",
    categoryLabel: "Project Timeline",
  },
  review_request_point: {
    label: "Meeting completed (Review)",
    compactLabel: "Milestone reached",
    icon: "check",
    moduleLabel: "Reviews",
    categoryLabel: "Reviews & Follow-Up",
  },
  stage_changed: {
    label: "Project stage changed",
    compactLabel: "Stage changed",
    icon: "stage",
    moduleLabel: "Advocacy Pipeline",
    categoryLabel: "Pipeline & Status",
  },
  tags_added: {
    label: "Tags added to project",
    compactLabel: "Tag added",
    icon: "tag",
    moduleLabel: "Students",
    categoryLabel: "Pipeline & Status",
  },
  manual_trigger: {
    label: "Manual trigger",
    compactLabel: "Manual run",
    icon: "zap",
    moduleLabel: "Automation Factory",
    categoryLabel: "On-Demand",
  },
  agreement_created: {
    label: "Agreement created",
    compactLabel: "Agreement created",
    icon: "contract",
    moduleLabel: "Agreements",
    categoryLabel: "Agreements & Onboarding",
  },
  agreement_sent: {
    label: "Agreement sent",
    compactLabel: "Agreement sent",
    icon: "contract",
    moduleLabel: "Agreements",
    categoryLabel: "Agreements & Onboarding",
  },
  agreement_viewed: {
    label: "Agreement viewed",
    compactLabel: "Agreement viewed",
    icon: "contract",
    moduleLabel: "Agreements",
    categoryLabel: "Agreements & Onboarding",
  },
  agreement_signed: {
    label: "Agreement signed",
    compactLabel: "Agreement signed",
    icon: "contract",
    moduleLabel: "Agreements",
    categoryLabel: "Agreements & Onboarding",
  },
  agreement_completed: {
    label: "Agreement completed",
    compactLabel: "Agreement signed",
    icon: "contract",
    moduleLabel: "Agreements",
    categoryLabel: "Agreements & Onboarding",
  },
  agreement_voided: {
    label: "Agreement voided",
    compactLabel: "Agreement voided",
    icon: "contract",
    moduleLabel: "Agreements",
    categoryLabel: "Agreements & Onboarding",
  },
};

export const CONDITION_FIELD_LABELS: Record<string, string> = {
  contact_status: "Contact status",
  student_tag: "Student tag",
  student_diagnosis: "Diagnosis",
  iep_eligibility: "IEP eligibility",
  plan_type: "Plan type",
  contract_status: "Contract",
};

export function getTriggerMeta(triggerEvent: string) {
  const found = CANONICAL_TRIGGER_META[triggerEvent];
  if (found) return found;
  const humanized = triggerEvent
    ? triggerEvent
        .replace(/[_-]+/g, " ")
        .trim()
        .replace(/\b\w/g, (m) => m.toUpperCase())
    : "Trigger not set";
  return {
    label: humanized,
    compactLabel: shortenPlainLabel(humanized, 24),
    icon: "zap" as FloorParcelIcon,
    moduleLabel: "Automations",
    categoryLabel: "Custom",
  };
}

export function shortenPlainLabel(raw: string, maxLen = 28): string {
  const cleaned = (raw || "")
    .replace(/\{\{[^}]+\}\}/g, "")
    .replace(/\s+/g, " ")
    .replace(/^Step\s*\d+\s*:\s*/i, "")
    .trim();
  if (!cleaned) return "Run action";
  if (cleaned.length <= maxLen) return cleaned;
  const words = cleaned.split(" ");
  let out = "";
  for (const w of words) {
    const candidate = out ? `${out} ${w}` : w;
    if (candidate.length > maxLen - 1) break;
    out = candidate;
  }
  return out || cleaned.slice(0, maxLen - 1).trim();
}

export function translateTriggerParcelLabel(auto: AutomationFloorInput): {
  label: string;
  icon: FloorParcelIcon;
} {
  const customLabel = auto.triggerConfig?.compactTriggerLabel;
  const meta = getTriggerMeta(auto.triggerEvent);
  if (typeof customLabel === "string" && customLabel.trim()) {
    return { label: shortenPlainLabel(customLabel.trim(), 24), icon: meta.icon };
  }

  // Contextual plain-language labels based on real trigger config
  if (auto.triggerEvent === "stage_changed") {
    const stageTarget =
      auto.triggerConfig?.stageTo ||
      (auto.name.toLowerCase().includes("not yet") ? "Not yet" : null);
    if (stageTarget) {
      return {
        label: shortenPlainLabel(`Lead marked ${stageTarget}`, 24),
        icon: "inquiry",
      };
    }
  }

  if (
    (auto.triggerEvent === "meeting_scheduled" ||
      auto.triggerEvent === "session_scheduled" ||
      auto.triggerEvent === "session_starts") &&
    auto.steps.some(
      (s) =>
        s.delayAnchor === "before_event" &&
        Number(s.delayValue || 0) === 1 &&
        String(s.delayUnit || "").startsWith("day")
    )
  ) {
    return { label: "Meeting tomorrow", icon: "calendar" };
  }

  return { label: meta.compactLabel, icon: meta.icon };
}

export function translateStepLabel(step: AutomationFloorStepInput): {
  label: string;
  icon: FloorParcelIcon;
} {
  if (step.config?.compactLabel && typeof step.config.compactLabel === "string") {
    return {
      label: shortenPlainLabel(step.config.compactLabel, 24),
      icon: inferStepIcon(step),
    };
  }
  const title = (step.title || "").trim();
  const lower = title.toLowerCase();
  if (step.type === "email") {
    if (lower.includes("welcome")) return { label: "Send welcome email", icon: "mail" };
    if (lower.includes("prep") || lower.includes("checklist"))
      return { label: "Send prep guide", icon: "mail" };
    if (lower.includes("confirm")) return { label: "Send confirmation", icon: "mail" };
    if (lower.includes("review") || lower.includes("testimonial"))
      return { label: "Request review", icon: "mail" };
    if (lower.includes("pwn") || lower.includes("debrief"))
      return { label: "Send debrief email", icon: "mail" };
    if (lower.includes("check-in") || lower.includes("follow"))
      return { label: "Send check-in", icon: "mail" };
    return { label: shortenPlainLabel(title || "Send email", 24), icon: "mail" };
  }
  if (step.type === "file") {
    if (lower.includes("intake") || lower.includes("questionnaire"))
      return { label: "Assign intake form", icon: "file" };
    if (lower.includes("ferpa")) return { label: "Assign FERPA packet", icon: "file" };
    if (lower.includes("pwn")) return { label: "Request PWN upload", icon: "file" };
    return { label: shortenPlainLabel(title || "Assign Smart File", 24), icon: "file" };
  }
  if (step.type === "task") {
    if (lower.includes("call")) return { label: "Create call task", icon: "phone" };
    if (lower.includes("confirm meeting")) return { label: "Confirm meeting", icon: "check" };
    if (lower.includes("questionnaire") || lower.includes("intake"))
      return { label: "Review intake", icon: "task" };
    if (lower.includes("strategy") || lower.includes("brief") || lower.includes("prep"))
      return { label: "Prep meeting brief", icon: "task" };
    if (lower.includes("pwn")) return { label: "Review PWN", icon: "task" };
    if (lower.includes("audit") || lower.includes("review"))
      return { label: shortenPlainLabel(title, 20), icon: "task" };
    return { label: shortenPlainLabel(title || "Create task", 20), icon: "task" };
  }
  return { label: shortenPlainLabel(title || "Run action", 24), icon: inferStepIcon(step) };
}

export function inferStepIcon(step: AutomationFloorStepInput): FloorParcelIcon {
  const lower = `${step.title || ""} ${step.config?.taskTitle || ""}`.toLowerCase();
  if (step.type === "email") return "mail";
  if (step.type === "file") return "file";
  if (step.type === "task") {
    if (lower.includes("call") || lower.includes("phone")) return "phone";
    if (lower.includes("confirm")) return "check";
    return "task";
  }
  return "zap";
}

export function formatWaitLabel(
  delayValue?: number,
  delayUnit?: string,
  delayAnchor?: string
): string | null {
  const val = Number(delayValue || 0);
  if (val <= 0) return null;
  const unitRaw = (delayUnit || "days").toLowerCase();
  const singular = unitRaw.endsWith("s") ? unitRaw.slice(0, -1) : unitRaw;
  const unit = val === 1 ? singular : `${singular}s`;
  if (delayAnchor === "before_event") return `${val} ${unit} before`;
  if (delayAnchor === "after_event") return `Wait ${val} ${unit}`;
  return `Wait ${val} ${unit}`;
}

export function buildConditionQuestion(step: AutomationFloorStepInput): string {
  const cfg = step.config || {};
  if (typeof cfg.conditionQuestion === "string" && cfg.conditionQuestion.trim()) {
    return cfg.conditionQuestion.trim();
  }
  const fieldLabel = CONDITION_FIELD_LABELS[cfg.conditionField] || "Condition";
  const val = String(cfg.conditionValue || "").trim();
  const op = cfg.conditionOperator || "equals";
  if (!val) return `${fieldLabel} matched?`;
  if (op === "not_equals") return `${fieldLabel} not ${val}?`;
  if (op === "contains") return `${fieldLabel} has ${val}?`;
  return `${fieldLabel} is ${val}?`;
}

// ─── Relative Timestamp Formatting (Section 10) ──────────────────────────────

export function formatLastRunLabel(
  lastRunAt: string | null | undefined,
  nowMs: number = Date.now()
): string {
  if (!lastRunAt) return "Never run";
  const ts = new Date(lastRunAt).getTime();
  if (Number.isNaN(ts)) return "Never run";
  const diffMs = Math.max(0, nowMs - ts);
  const diffMin = Math.floor(diffMs / 60_000);
  if (diffMin < 1) return "Last run just now";
  if (diffMin < 60) return `Last run ${diffMin} min ago`;
  const diffHrs = Math.floor(diffMin / 60);
  if (diffHrs < 24) return `Last run ${diffHrs} ${diffHrs === 1 ? "hour" : "hours"} ago`;
  const diffDays = Math.floor(diffHrs / 24);
  if (diffDays === 1) return "Last run yesterday";
  if (diffDays < 30) return `Last run ${diffDays} days ago`;
  const d = new Date(ts);
  return `Last run ${d.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
}

// ─── Graph Normalization (Compact & Expanded Decision Trees) ─────────────────

function convertStoredBranchNode(
  node: StoredBranchNode,
  stepIndex: number,
  branchId: string,
  allIssues: AutomationMaintenanceIssue[]
): FloorExpandedItem {
  if (node.kind === "decision" && Array.isArray(node.branches) && node.branches.length > 0) {
    return {
      id: node.id,
      kind: "decision",
      question: node.question || node.label || "Condition met?",
      mode: node.branchMode || (node.branches.length === 2 ? "binary" : "multi"),
      stepIndex,
      rejoinsMainFlow: Boolean(node.rejoinsMainFlow),
      branches: node.branches.map((br) => convertStoredDecisionBranch(br, stepIndex, allIssues)),
    };
  }

  const nodeIssues = allIssues.filter(
    (iss) => iss.nodeId === node.id || (iss.branchId === branchId && !iss.nodeId && iss.stepIndex === stepIndex)
  );

  const icon: FloorParcelIcon =
    node.icon ||
    (node.kind === "wait"
      ? "clock"
      : node.kind === "approval"
        ? "approval"
        : node.kind === "end" || node.kind === "stop"
          ? "stop"
          : node.actionType === "email"
            ? "mail"
            : node.actionType === "file"
              ? "file"
              : node.actionType === "sms"
                ? "phone"
                : node.actionType === "ai"
                  ? "ai"
                  : node.actionType === "calendar"
                    ? "calendar"
                    : "check");

  return {
    id: node.id,
    kind:
      node.kind === "wait"
        ? "wait"
        : node.kind === "approval"
          ? "approval"
          : node.kind === "end"
            ? "end"
            : node.kind === "stop"
              ? "stop"
              : node.kind === "rejoin"
                ? "rejoin"
                : "action",
    label: shortenPlainLabel(node.label, 28),
    sublabel: node.detail,
    icon,
    stepIndex,
    actionType: node.actionType,
    technicalDetail: node.detail,
    branchId,
    issues: nodeIssues,
  };
}

function convertStoredDecisionBranch(
  br: StoredDecisionBranch,
  stepIndex: number,
  allIssues: AutomationMaintenanceIssue[]
): FloorDecisionBranch {
  const tone: FloorDecisionBranch["tone"] =
    br.tone ||
    (br.label.trim().toUpperCase() === "YES"
      ? "yes"
      : br.label.trim().toUpperCase() === "NO"
        ? "no"
        : br.isFallback
          ? "slate"
          : "teal");

  const items: FloorExpandedItem[] = (br.nodes || []).map((n) =>
    convertStoredBranchNode(n, stepIndex, br.id, allIssues)
  );

  if (items.length === 0) {
    items.push({
      id: `${br.id}-end`,
      kind: "end",
      label: br.endsWorkflow ? "End workflow" : "No further action",
      icon: "stop",
      stepIndex,
      branchId: br.id,
      issues: [],
    });
  } else if (br.rejoinsMainFlow && !items.some((i) => i.kind === "rejoin")) {
    items.push({
      id: `${br.id}-rejoin`,
      kind: "rejoin",
      label: "Rejoins main line",
      icon: "check",
      stepIndex,
      branchId: br.id,
      issues: [],
    });
  }

  // Collect all issues belonging to this branch (including nested)
  const branchIssues = collectIssuesFromItems(items);
  // Also include branch-level issues without a specific child nodeId
  for (const iss of allIssues) {
    if (iss.branchId === br.id && !branchIssues.some((existing) => existing.id === iss.id)) {
      branchIssues.push(iss);
    }
  }

  return {
    id: br.id,
    label: br.label,
    tone,
    isFallback: br.isFallback,
    endsWorkflow: br.endsWorkflow,
    rejoinsMainFlow: br.rejoinsMainFlow,
    items,
    issues: branchIssues,
  };
}

function collectIssuesFromItems(items: FloorExpandedItem[]): AutomationMaintenanceIssue[] {
  const out: AutomationMaintenanceIssue[] = [];
  const seen = new Set<string>();
  const walk = (list: FloorExpandedItem[]) => {
    for (const item of list) {
      if (item.kind === "decision") {
        for (const br of item.branches) {
          walk(br.items);
        }
      } else {
        for (const iss of item.issues) {
          if (!seen.has(iss.id)) {
            seen.add(iss.id);
            out.push(iss);
          }
        }
      }
    }
  };
  walk(items);
  return out;
}

function countDecisionsAndPaths(items: FloorExpandedItem[]): {
  decisionsCount: number;
  totalBranches: number;
} {
  let decisionsCount = 0;
  let totalBranches = 0;
  const walk = (list: FloorExpandedItem[]) => {
    for (const item of list) {
      if (item.kind === "decision") {
        decisionsCount += 1;
        totalBranches += item.branches.length;
        for (const br of item.branches) {
          walk(br.items);
        }
      }
    }
  };
  walk(items);
  return { decisionsCount, totalBranches };
}

/**
 * Builds BOTH the compact conveyor summary AND the full expanded decision-path
 * graph for a saved automation — strictly from its real saved data.
 */
export function buildAutomationFloorGraph(
  auto: AutomationFloorInput,
  issues: AutomationMaintenanceIssue[] = []
): {
  compact: FloorCompactModel;
  expanded: FloorExpandedItem[];
} {
  const triggerTranslated = translateTriggerParcelLabel(auto);
  const triggerIssues = issues.filter(
    (iss) => iss.stepIndex === undefined && !iss.nodeId && iss.code !== "recent_run_failed"
  );

  const triggerParcel: FloorParcelNode = {
    id: `auto-${auto.id}-trigger`,
    kind: "trigger",
    label: triggerTranslated.label,
    sublabel: getTriggerMeta(auto.triggerEvent).label,
    icon: triggerTranslated.icon,
    technicalDetail: `Trigger: ${auto.triggerEvent || "(unset)"}`,
    issues: triggerIssues,
  };

  const expanded: FloorExpandedItem[] = [triggerParcel];
  const compactCandidates: FloorParcelNode[] = [triggerParcel];

  const sortedSteps = [...(auto.steps || [])].sort(
    (a, b) => Number(a.stepNumber ?? 0) - Number(b.stepNumber ?? 0)
  );

  sortedSteps.forEach((step, idx) => {
    const stepIssues = issues.filter((iss) => iss.stepIndex === idx);
    const branching = step.config?.branching as StoredStepBranching | undefined;

    // 1. Optional Wait parcel if delay > 0 and not already represented inside branching
    const waitLabel = formatWaitLabel(step.delayValue, step.delayUnit, step.delayAnchor);
    if (
      waitLabel &&
      !branching &&
      !(step.type === "task" && step.config?.createImmediateTaskWithDueDate !== false && step.delayAnchor === "after_trigger" && Number(step.delayValue) <= 2 && step.delayUnit === "hours")
    ) {
      const customWaitLabel =
        typeof step.config?.waitLabel === "string" && step.config.waitLabel.trim()
          ? shortenPlainLabel(step.config.waitLabel.trim(), 24)
          : waitLabel;
      const waitNode: FloorParcelNode = {
        id: `auto-${auto.id}-wait-${idx}`,
        kind: "wait",
        label: customWaitLabel,
        icon: "clock",
        stepIndex: idx,
        technicalDetail: `${step.delayValue} ${step.delayUnit} (${step.delayAnchor || "after_trigger"})`,
        issues: [],
      };
      expanded.push(waitNode);
      if (compactCandidates.length < 3 && (step.delayValue || 0) >= 1 && (step.delayUnit === "days" || step.delayUnit === "weeks")) {
        compactCandidates.push(waitNode);
      }
    }

    // 2. Structured Branching Decision Gate (`step.config.branching`)
    if (branching && Array.isArray(branching.branches) && branching.branches.length > 0) {
      const decisionNode: FloorDecisionNode = {
        id: `auto-${auto.id}-decision-${idx}`,
        kind: "decision",
        question: branching.question || step.title || "Condition met?",
        mode: branching.mode || (branching.branches.length === 2 ? "binary" : "multi"),
        stepIndex: idx,
        rejoinsMainFlow: Boolean(branching.rejoinsMainFlow),
        branches: branching.branches.map((br) => convertStoredDecisionBranch(br, idx, issues)),
      };
      expanded.push(decisionNode);

      // Compact summary parcel for the decision + primary/affected branch action
      const compactCondLabel =
        branching.compactSummaryLabel || shortenPlainLabel(branching.question, 22);
      const compactCondIcon: FloorParcelIcon = branching.compactSummaryIcon || "link";

      compactCandidates.push({
        id: `auto-${auto.id}-compact-dec-${idx}`,
        kind: "action",
        label: compactCondLabel,
        icon: compactCondIcon,
        stepIndex: idx,
        technicalDetail: `Decision: ${branching.question} (${branching.branches.length} paths)`,
        issues: [],
      });

      // Surface the branch with an issue first (so maintenance flag attaches accurately on compact view), else first branch's first action
      const branchWithIssue = decisionNode.branches.find((b) => b.issues.length > 0);
      const featuredBranch = branchWithIssue || decisionNode.branches[0];
      const featuredFirstParcel = featuredBranch?.items.find(
        (it): it is FloorParcelNode => it.kind !== "decision"
      );
      if (featuredFirstParcel) {
        compactCandidates.push({
          ...featuredFirstParcel,
          id: `auto-${auto.id}-compact-branch-${idx}`,
          issues: featuredBranch.issues.length > 0 ? featuredBranch.issues : stepIssues,
        });
      }
      return;
    }

    // 3. Existing Engine Step Filter Condition (`step.config.hasCondition === true`)
    const stepTranslated = translateStepLabel(step);
    const stepParcel: FloorParcelNode = {
      id: `auto-${auto.id}-step-${idx}`,
      kind: step.config?.requiresApproval ? "approval" : "action",
      label: stepTranslated.label,
      sublabel: step.title,
      icon: stepTranslated.icon,
      stepIndex: idx,
      actionType: step.type,
      technicalDetail: `${String(step.type).toUpperCase()}: ${step.title}`,
      issues: stepIssues,
    };

    if (step.config?.hasCondition) {
      const question = buildConditionQuestion(step);
      const hasMoreStepsAfter = idx < sortedSteps.length - 1;
      const condDecision: FloorDecisionNode = {
        id: `auto-${auto.id}-cond-${idx}`,
        kind: "decision",
        question,
        mode: "binary",
        stepIndex: idx,
        rejoinsMainFlow: hasMoreStepsAfter,
        branches: [
          {
            id: `cond-${idx}-yes`,
            label: "YES",
            tone: "yes",
            rejoinsMainFlow: hasMoreStepsAfter,
            items: [
              {
                ...stepParcel,
                branchId: `cond-${idx}-yes`,
              },
            ],
            issues: stepIssues,
          },
          {
            id: `cond-${idx}-no`,
            label: "NO",
            tone: "no",
            endsWorkflow: !hasMoreStepsAfter,
            rejoinsMainFlow: hasMoreStepsAfter,
            items: [
              {
                id: `auto-${auto.id}-skip-${idx}`,
                kind: hasMoreStepsAfter ? "rejoin" : "end",
                label: hasMoreStepsAfter ? "Skip step" : "End path",
                icon: "stop",
                stepIndex: idx,
                branchId: `cond-${idx}-no`,
                issues: [],
              },
            ],
            issues: [],
          },
        ],
      };
      expanded.push(condDecision);
      compactCandidates.push(stepParcel);
      return;
    }

    // 4. Plain linear step
    expanded.push(stepParcel);
    compactCandidates.push(stepParcel);
  });

  // Compact parcels: always show at most 3 parcels so the straight conveyor matches Image 1/2 cleanly
  const compactParcels = compactCandidates.slice(0, 3);
  const hiddenStepsCount = Math.max(0, compactCandidates.length - compactParcels.length);
  const { decisionsCount, totalBranches } = countDecisionsAndPaths(expanded);
  const additionalPathsCount = Math.max(0, totalBranches - 1);
  const hasDecisions = decisionsCount > 0;
  const hasHiddenWaitOrSteps =
    hiddenStepsCount > 0 || expanded.length > compactParcels.length;
  const hasExpandableContent = hasDecisions || hasHiddenWaitOrSteps;

  // Ensure any issue on a hidden step is still represented on the compact line
  const representedIssueIds = new Set(
    compactParcels.flatMap((p) => p.issues.map((i) => i.id))
  );
  const unrepresentedIssues = issues.filter(
    (iss) => !representedIssueIds.has(iss.id) && iss.stepIndex !== undefined
  );
  if (unrepresentedIssues.length > 0 && compactParcels.length > 0) {
    const lastParcel = compactParcels[compactParcels.length - 1];
    lastParcel.issues = [...lastParcel.issues, ...unrepresentedIssues];
  }

  let expandSummaryLabel: string | null = null;
  if (hasDecisions && additionalPathsCount > 0) {
    expandSummaryLabel =
      additionalPathsCount === 1
        ? "1 alternate path"
        : `${additionalPathsCount} additional paths`;
  } else if (hiddenStepsCount > 0) {
    expandSummaryLabel = `+ ${hiddenStepsCount} more ${hiddenStepsCount === 1 ? "step" : "steps"}`;
  }

  return {
    compact: {
      parcels: compactParcels,
      hiddenStepsCount,
      additionalPathsCount,
      hasExpandableContent,
      hasDecisions,
      expandSummaryLabel,
    },
    expanded,
  };
}
