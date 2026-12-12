/**
 * shared/automationSimulationEngine.ts
 *
 * Phase 3 — Automation Factory: Isolated Interactive Automation Simulation Engine.
 *
 * ARCHITECTURAL SAFEGUARDS (Section 4):
 *  - Pure deterministic state machine with ZERO side effects:
 *      • NEVER sends emails or SMS
 *      • NEVER writes to contacts, tasks, appointments, invoices, or contracts
 *      • NEVER triggers production automations or schedules live delays
 *      • NEVER calls paid AI endpoints automatically
 *      • NEVER mutates the caller's live or draft `WorkshopWorkflowGraph`
 *  - Single authoritative simulation state subscribed to by BOTH Conveyor Testing View
 *    and Grid Testing View so switching views mid-test preserves every detail without
 *    restarting or duplicating execution.
 */

import {
  computeGraphFingerprint,
  flattenAllStations,
  type WorkshopBranch,
  type WorkshopDecisionCriterion,
  type WorkshopEnvironmentContext,
  type WorkshopSimulationTraceHook,
  type WorkshopStation,
  type WorkshopWorkflowGraph,
} from "./automationWorkshopGraph";

// ─── Types & Contracts ──────────────────────────────────────────────────────

export type SimulationStatus =
  | "setup"
  | "running"
  | "paused"
  | "waiting_clock"
  | "waiting_event"
  | "waiting_approval"
  | "failed"
  | "passed";

export type SimulationBranchCoverageStatus =
  | "passed"
  | "failed"
  | "untested"
  | "blocked"
  | "unable_to_verify";

export type SimulationEventOutcomeKey =
  | "meeting_link_received"
  | "meeting_link_missing"
  | "parent_responded"
  | "parent_no_response"
  | "document_received"
  | "document_missing"
  | "agreement_signed"
  | "agreement_unsigned";

export interface SimulationScenarioConfig {
  id: string;
  label: string;
  description: string;
  /** Synthetic contact & case fields — never real client PII */
  syntheticParentName: string;
  syntheticParentEmail: string;
  syntheticStudentName: string;
  syntheticAdvocateName: string;
  syntheticMeetingTitle: string;
  /** ISO datetime of starting simulated clock */
  startClockIso: string;
  /** ISO datetime of referenced meeting/appointment (for event-relative waits) */
  meetingDateIso: string;
  /** Organization timezone & scheduling rules */
  timezone: string;
  observeBusinessHours: boolean;
  businessHoursStart: number; // e.g. 8 (8:00 AM)
  businessHoursEnd: number; // e.g. 17 (5:00 PM)
  holidaysIso: string[]; // YYYY-MM-DD dates to skip on business-day waits
  /** Synthetic record attributes evaluated by real Decision criteria */
  fields: Record<string, string | number | boolean | null>;
  /** Synthetic attribute updates applied ONLY if user chooses a positive outcome during an event-dependent wait */
  afterWaitFieldUpdates?: Record<string, string | number | boolean | null>;
  /** Default synthetic outcome for event-dependent waits (if auto-skipping or preselected) */
  defaultEventOutcome: SimulationEventOutcomeKey;
  /** Simulated integration availability overrides (explicitly separated from live config) */
  emailIntegrationAvailable: boolean;
  smsIntegrationAvailable: boolean;
  /** Optional synthetic approval decision */
  approvalDecision: "approve" | "reject";
  /** Optional controlled failure injection on a specific station */
  forceFailStationId?: string | null;
  forceFailReason?: string | null;
}

export interface SimulationTimeJump {
  id: string;
  stationId: string;
  stationName: string;
  fromIso: string;
  toIso: string;
  fromLabel: string;
  toLabel: string;
  durationLabel: string;
  shortDialLabel: string;
  addedMinutes: number;
  ruleApplied: string;
  eventOutcomeChosen?: SimulationEventOutcomeKey;
  autoSkipped: boolean;
}

export interface SimulatedEmailPayload {
  kind: "email";
  recipientName: string;
  recipientEmail: string;
  recipientScope: string;
  subject: string;
  body: string;
  templateName: string;
  populatedMergeFields: Array<{ token: string; value: string }>;
  unresolvedMergeFields: string[];
  attachments: string[];
  simulatedDeliveryTime: string;
  approvalRequired: boolean;
  warnings: string[];
}

export interface SimulatedTaskPayload {
  kind: "task";
  taskTitle: string;
  assigneeName: string;
  priority: string;
  dueTimeLabel: string;
  notes: string;
  warnings: string[];
}

export interface SimulatedDecisionPayload {
  kind: "decision";
  question: string;
  logic: "AND" | "OR";
  criteriaEvaluated: Array<{
    field: string;
    operator: string;
    expected: string;
    actualValue: string;
    matched: boolean;
  }>;
  selectedBranchId: string;
  selectedBranchLabel: string;
  unselectedBranches: string[];
  reason: string;
}

export interface SimulatedWaitPayload {
  kind: "wait";
  configuredDurationLabel: string;
  shortDialLabel: string;
  waitMode: string;
  fromLabel: string;
  toLabel: string;
  addedMinutes: number;
  ruleApplied: string;
  isEventDependent: boolean;
  eventOutcomeChosen?: SimulationEventOutcomeKey;
  liveConfigurationUnchanged: true;
}

export interface SimulatedAiPayload {
  kind: "crofty";
  goal: string;
  policyMode: string;
  paidApiCalled: false;
  estimatedLiveCost: string;
  allowedInputs: string[];
  simulatedOutputPreview: string;
  requiresHumanReview: boolean;
  reviewerName: string;
}

export interface SimulatedApprovalPayload {
  kind: "approval";
  approverName: string;
  approverRole: string;
  instructions: string;
  decision: "approved" | "rejected" | "pending";
}

export interface SimulatedFailurePayload {
  kind: "failure";
  category: "configuration" | "simulated_integration" | "policy_blocked" | "missing_data";
  whatFailed: string;
  whyFailed: string;
  missingInfoOrConnection: string;
  howToFix: string;
  remediationHref?: string;
}

export type SimulationReceiptPayload =
  | SimulatedEmailPayload
  | SimulatedTaskPayload
  | SimulatedDecisionPayload
  | SimulatedWaitPayload
  | SimulatedAiPayload
  | SimulatedApprovalPayload
  | SimulatedFailurePayload
  | { kind: "generic"; summary: string; details: Record<string, string> };

export type SimulationReceiptKind =
  | "trigger"
  | "decision"
  | "email"
  | "sms"
  | "task"
  | "smart_file"
  | "wait_start"
  | "wait_advance"
  | "approval"
  | "crofty"
  | "failure"
  | "end"
  | "passed";

export interface SimulationReceiptEntry {
  id: string;
  index: number;
  simulatedTimeIso: string;
  timeLabel: string;
  title: string;
  detail: string;
  kind: SimulationReceiptKind;
  stationId: string;
  status: "ok" | "paused" | "warning" | "failed" | "passed";
  inspectActionLabel?: string;
  payload?: SimulationReceiptPayload;
}

export interface PendingSimulationWait {
  stationId: string;
  stationName: string;
  durationLabel: string;
  shortDialLabel: string;
  explanation: string;
  fromIso: string;
  toIso: string;
  fromLabel: string;
  toLabel: string;
  fromDateTimeLabel: string;
  toDateTimeLabel: string;
  addedMinutes: number;
  ruleApplied: string;
  skipButtonLabel: string;
  isEventDependent: boolean;
  eventPrompt?: string;
  eventOptions?: Array<{ key: SimulationEventOutcomeKey; label: string; positive: boolean }>;
  selectedEventOutcome: SimulationEventOutcomeKey;
  dialAngleDeg: number;
}

export interface PendingSimulationApproval {
  stationId: string;
  stationName: string;
  approverName: string;
  approverRole: string;
  instructions: string;
}

export interface SimulatedFailureDetail {
  stationId: string;
  stationName: string;
  category: "configuration" | "simulated_integration" | "policy_blocked" | "missing_data";
  whatFailed: string;
  whyFailed: string;
  missingInfoOrConnection: string;
  howToFix: string;
  remediationHref?: string;
}

export interface SimulationExecutionFrame {
  station: WorkshopStation;
  branchId: string | null;
  branchLabel: string;
}

export interface SimulationOutcomeSummary {
  operationsSimulated: number;
  decisionsEvaluated: number;
  waitsAdvanced: number;
  emailsSimulated: number;
  tasksSimulated: number;
  aiStepsSimulated: number;
  approvalsSimulated: number;
  verifiedItems: string[];
  unverifiedItems: string[];
}

export interface SimulationSessionState {
  sessionId: string;
  logNumber: number;
  workflowId?: number;
  workflowName: string;
  workflowVersionLabel: string;
  graphFingerprint: string;
  /** Deep frozen snapshot of the graph being tested — live draft is never mutated */
  graphSnapshot: WorkshopWorkflowGraph;
  environment: WorkshopEnvironmentContext;
  scenario: SimulationScenarioConfig;
  status: SimulationStatus;
  autoSkipWaits: boolean;
  skipAnimations: boolean;
  /** Virtual clock */
  clock: {
    startIso: string;
    currentIso: string;
    timezone: string;
    totalAdvancedMinutes: number;
    dialRotationDeg: number;
    timeJumps: SimulationTimeJump[];
  };
  /** Live mutable synthetic attributes during this isolated test run */
  runtimeFields: Record<string, string | number | boolean | null>;
  /** Execution trace shared by Conveyor View and Grid View */
  currentStationId: string | null;
  visitedStationIds: string[];
  completedStationIds: string[];
  selectedBranchByDecision: Record<
    string,
    { branchId: string; branchLabel: string; tone: string; reason: string }
  >;
  unselectedBranchIds: string[];
  /** Remaining execution stack */
  queue: SimulationExecutionFrame[];
  /** Pending interactive stops */
  pendingWait: PendingSimulationWait | null;
  pendingApproval: PendingSimulationApproval | null;
  failure: SimulatedFailureDetail | null;
  /** Mechanical receipt log entries */
  receiptEntries: SimulationReceiptEntry[];
  summary: SimulationOutcomeSummary;
  /** Strictly read-only badge proving isolation */
  safeguardProof: {
    realEmailsSent: 0;
    realSmsSent: 0;
    realTasksCreated: 0;
    realRecordsModified: 0;
    liveSchedulesChanged: 0;
    paidAiCallsMade: 0;
  };
}

export interface BranchCoverageRecord {
  decisionId: string;
  decisionQuestion: string;
  branchId: string;
  branchLabel: string;
  tone: string;
  status: SimulationBranchCoverageStatus;
  lastTestedAt?: string;
  lastScenarioLabel?: string;
  testedFingerprint?: string;
  isOutdated: boolean;
}

export interface WorkflowBranchCoverageSummary {
  graphFingerprint: string;
  totalBranches: number;
  testedBranches: number;
  passedBranches: number;
  failedBranches: number;
  untestedBranches: number;
  outdatedBranches: number;
  records: BranchCoverageRecord[];
}

// ─── Time & Formatting Utilities ────────────────────────────────────────────

function pad2(n: number): string {
  return String(Math.floor(Math.abs(n))).padStart(2, "0");
}

export function formatClockShort24(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "09:00";
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function formatClock12(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "9:00 AM";
  const h = d.getHours();
  const m = d.getMinutes();
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${pad2(m)} ${suffix}`;
}

export function formatDateTimeReadable(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Dec 12, 9:00 AM";
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${months[d.getMonth()]} ${d.getDate()}, ${formatClock12(iso)}`;
}

function toLocalIsoDate(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function advanceBusinessDays(
  from: Date,
  businessDays: number,
  holidaysIso: string[],
  businessHoursStart: number
): { target: Date; skippedWeekendOrHolidays: number } {
  const holidaySet = new Set(holidaysIso);
  const cursor = new Date(from.getTime());
  let remaining = Math.max(1, Math.round(businessDays));
  let skipped = 0;

  while (remaining > 0) {
    cursor.setDate(cursor.getDate() + 1);
    const dow = cursor.getDay();
    const ymd = toLocalIsoDate(cursor);
    if (dow === 0 || dow === 6 || holidaySet.has(ymd)) {
      skipped++;
      continue;
    }
    remaining--;
  }
  if (cursor.getHours() < businessHoursStart) {
    cursor.setHours(businessHoursStart, 0, 0, 0);
  }
  return { target: cursor, skippedWeekendOrHolidays: skipped };
}

function alignToBusinessHours(
  date: Date,
  scenario: SimulationScenarioConfig
): { aligned: Date; adjusted: boolean } {
  if (!scenario.observeBusinessHours) return { aligned: date, adjusted: false };
  const holidaySet = new Set(scenario.holidaysIso || []);
  const d = new Date(date.getTime());
  let adjusted = false;

  const isOffDay = (dt: Date) =>
    dt.getDay() === 0 || dt.getDay() === 6 || holidaySet.has(toLocalIsoDate(dt));

  while (isOffDay(d)) {
    d.setDate(d.getDate() + 1);
    d.setHours(scenario.businessHoursStart, 0, 0, 0);
    adjusted = true;
  }

  if (d.getHours() < scenario.businessHoursStart) {
    d.setHours(scenario.businessHoursStart, 0, 0, 0);
    adjusted = true;
  } else if (d.getHours() >= scenario.businessHoursEnd) {
    d.setDate(d.getDate() + 1);
    d.setHours(scenario.businessHoursStart, 0, 0, 0);
    while (isOffDay(d)) {
      d.setDate(d.getDate() + 1);
    }
    adjusted = true;
  }
  return { aligned: d, adjusted };
}

export function computeSimulatedWaitStep(
  station: WorkshopStation,
  currentClockIso: string,
  scenario: SimulationScenarioConfig
): PendingSimulationWait {
  const cfg = station.config;
  const fromDate = new Date(currentClockIso);
  const waitMode = cfg.waitMode || "delay";
  const rawValue = Math.max(1, Number(cfg.delayValue ?? (cfg as any).durationValue ?? 4));
  const rawUnit = String(cfg.delayUnit ?? (cfg as any).durationUnit ?? "hours");

  let toDate = new Date(fromDate.getTime());
  let durationLabel = `${rawValue} ${rawUnit}`;
  let shortDialLabel = `${rawValue}h`;
  let ruleApplied = `Organization timezone (${scenario.timezone})`;
  let isEventDependent = false;
  let eventPrompt: string | undefined;
  let eventOptions:
    | Array<{ key: SimulationEventOutcomeKey; label: string; positive: boolean }>
    | undefined;

  const lowerName = `${station.name} ${cfg.waitTargetLabel || ""}`.toLowerCase();

  if (waitMode === "until_date" && cfg.untilDate) {
    const parsed = new Date(cfg.untilDate);
    if (!Number.isNaN(parsed.getTime()) && parsed.getTime() > fromDate.getTime()) {
      toDate = parsed;
    } else {
      toDate = new Date(fromDate.getTime() + 24 * 60 * 60 * 1000);
    }
    const diffDays = Math.max(1, Math.round((toDate.getTime() - fromDate.getTime()) / 86400000));
    durationLabel = `until ${formatDateTimeReadable(toDate.toISOString())}`;
    shortDialLabel = `${diffDays}d`;
    ruleApplied = `Specific target date (${scenario.timezone})`;
  } else if (
    waitMode === "before_event" ||
    waitMode === "after_event" ||
    cfg.delayAnchor === "before_event" ||
    cfg.delayAnchor === "after_event"
  ) {
    const meetingDate = new Date(scenario.meetingDateIso);
    const offsetMs =
      rawUnit === "minutes"
        ? rawValue * 60000
        : rawUnit === "days"
          ? rawValue * 86400000
          : rawUnit === "weeks"
            ? rawValue * 7 * 86400000
            : rawValue * 3600000;
    const candidate =
      waitMode === "before_event" || cfg.delayAnchor === "before_event"
        ? new Date(meetingDate.getTime() - offsetMs)
        : new Date(meetingDate.getTime() + offsetMs);
    toDate =
      candidate.getTime() > fromDate.getTime()
        ? candidate
        : new Date(fromDate.getTime() + offsetMs);
    const unitLetter = rawUnit.startsWith("min")
      ? "m"
      : rawUnit.startsWith("day")
        ? "d"
        : rawUnit.startsWith("week")
          ? "w"
          : "h";
    durationLabel = `${rawValue} ${rawValue === 1 ? rawUnit.replace(/s$/, "") : rawUnit}`;
    shortDialLabel = `${rawValue}${unitLetter}`;
    ruleApplied = `Appointment-relative wait (${scenario.timezone})`;
  } else if (rawUnit === "business_days" || lowerName.includes("business day")) {
    const res = advanceBusinessDays(
      fromDate,
      rawValue,
      scenario.holidaysIso,
      scenario.businessHoursStart
    );
    toDate = res.target;
    durationLabel = `${rawValue} business ${rawValue === 1 ? "day" : "days"}`;
    shortDialLabel = `${rawValue}bd`;
    ruleApplied =
      res.skippedWeekendOrHolidays > 0
        ? `Business days (${res.skippedWeekendOrHolidays} weekend/holiday day${res.skippedWeekendOrHolidays > 1 ? "s" : ""} skipped · ${scenario.timezone})`
        : `Business days (${scenario.timezone})`;
  } else if (rawUnit === "months") {
    toDate = new Date(fromDate.getTime());
    toDate.setMonth(toDate.getMonth() + rawValue);
    durationLabel = `${rawValue} ${rawValue === 1 ? "month" : "months"}`;
    shortDialLabel = `${rawValue}mo`;
    ruleApplied = `Calendar months (${scenario.timezone})`;
  } else if (rawUnit === "weeks") {
    toDate = new Date(fromDate.getTime() + rawValue * 7 * 86400000);
    durationLabel = `${rawValue} ${rawValue === 1 ? "week" : "weeks"}`;
    shortDialLabel = `${rawValue}w`;
    ruleApplied = `Calendar weeks (${scenario.timezone})`;
  } else if (rawUnit === "days") {
    toDate = new Date(fromDate.getTime() + rawValue * 86400000);
    durationLabel = `${rawValue} ${rawValue === 1 ? "day" : "days"}`;
    shortDialLabel = `${rawValue}d`;
    ruleApplied = `Calendar days (${scenario.timezone})`;
  } else if (rawUnit === "minutes") {
    toDate = new Date(fromDate.getTime() + rawValue * 60000);
    durationLabel = `${rawValue} ${rawValue === 1 ? "minute" : "minutes"}`;
    shortDialLabel = `${rawValue}m`;
    ruleApplied = `Exact elapsed minutes (${scenario.timezone})`;
  } else {
    toDate = new Date(fromDate.getTime() + rawValue * 3600000);
    durationLabel = `${rawValue} ${rawValue === 1 ? "hour" : "hours"}`;
    shortDialLabel = `${rawValue}h`;
    ruleApplied = `Exact elapsed hours (${scenario.timezone})`;
  }

  // Respect business-hours alignment if enabled and wait is >= 1 day
  const addedRawMin = Math.max(1, Math.round((toDate.getTime() - fromDate.getTime()) / 60000));
  if (scenario.observeBusinessHours && addedRawMin >= 1440) {
    const bh = alignToBusinessHours(toDate, scenario);
    toDate = bh.aligned;
    if (bh.adjusted) {
      ruleApplied += ` · Aligned to business hours (${scenario.businessHoursStart}:00–${scenario.businessHoursEnd}:00)`;
    }
  }

  // Detect event-dependent waiting periods (Section 8)
  if (
    String(waitMode) === "until_condition" ||
    lowerName.includes("reply") ||
    lowerName.includes("respond") ||
    lowerName.includes("link") ||
    lowerName.includes("document") ||
    lowerName.includes("iep") ||
    lowerName.includes("sign") ||
    lowerName.includes("upload")
  ) {
    isEventDependent = true;
    if (lowerName.includes("link")) {
      eventPrompt = "Did the meeting link arrive during this simulated wait?";
      eventOptions = [
        { key: "meeting_link_received", label: "Meeting link received", positive: true },
        { key: "meeting_link_missing", label: "Meeting link still missing", positive: false },
      ];
    } else if (lowerName.includes("sign") || lowerName.includes("agreement")) {
      eventPrompt = "Was the agreement signed during this simulated wait?";
      eventOptions = [
        { key: "agreement_signed", label: "Agreement signed", positive: true },
        { key: "agreement_unsigned", label: "Agreement not signed yet", positive: false },
      ];
    } else if (lowerName.includes("document") || lowerName.includes("iep") || lowerName.includes("upload")) {
      eventPrompt = "Was the requested document received during this simulated wait?";
      eventOptions = [
        { key: "document_received", label: "Document received", positive: true },
        { key: "document_missing", label: "Document still missing", positive: false },
      ];
    } else {
      eventPrompt = "Did the parent respond during this simulated wait?";
      eventOptions = [
        { key: "parent_responded", label: "Parent responded", positive: true },
        { key: "parent_no_response", label: "Parent did not respond", positive: false },
      ];
    }
  }

  const finalAddedMin = Math.max(1, Math.round((toDate.getTime() - fromDate.getTime()) / 60000));
  const sameDay = toLocalIsoDate(fromDate) === toLocalIsoDate(toDate);
  const fromLabel = sameDay ? formatClock12(fromDate.toISOString()) : formatDateTimeReadable(fromDate.toISOString());
  const toLabel = sameDay ? formatClock12(toDate.toISOString()) : formatDateTimeReadable(toDate.toISOString());

  const skipButtonLabel =
    waitMode === "until_date"
      ? `Advance to target date in test`
      : `Skip ${durationLabel} in test`;

  // Compute mechanical dial rotation angle proportional to elapsed wait
  const dialAngleDeg = Math.min(330, Math.max(45, Math.round((finalAddedMin % 720) * 0.5) || 120));

  // Choose sensible default event outcome matching the active scenario
  let selectedEventOutcome = scenario.defaultEventOutcome;
  if (eventOptions && !eventOptions.some((o) => o.key === selectedEventOutcome)) {
    const wantsPositive = Boolean(scenario.afterWaitFieldUpdates && Object.keys(scenario.afterWaitFieldUpdates).length > 0);
    selectedEventOutcome = (eventOptions.find((o) => o.positive === wantsPositive) || eventOptions[0]).key;
  }

  return {
    stationId: station.id,
    stationName: station.name,
    durationLabel,
    shortDialLabel,
    explanation: `This automation normally waits ${durationLabel}. You can skip the waiting period during testing to see what happens next. Your live automation will still wait the full ${durationLabel}.`,
    fromIso: fromDate.toISOString(),
    toIso: toDate.toISOString(),
    fromLabel,
    toLabel,
    fromDateTimeLabel: formatDateTimeReadable(fromDate.toISOString()),
    toDateTimeLabel: formatDateTimeReadable(toDate.toISOString()),
    addedMinutes: finalAddedMin,
    ruleApplied,
    skipButtonLabel,
    isEventDependent,
    eventPrompt,
    eventOptions,
    selectedEventOutcome,
    dialAngleDeg,
  };
}

// ─── Preset Synthetic Scenario Builder (Section 3) ──────────────────────────

function makeDefaultStartIso(): string {
  // Deterministic crisp 9:00 AM local synthetic timestamp (matches reference 9:00 AM -> 1:00 PM!)
  const now = new Date();
  now.setHours(9, 0, 0, 0);
  return now.toISOString();
}

function makeTomorrowMeetingIso(): string {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(10, 0, 0, 0);
  return tomorrow.toISOString();
}

export function buildPresetScenariosForGraph(
  graph: WorkshopWorkflowGraph
): SimulationScenarioConfig[] {
  const flat = flattenAllStations(graph);
  const allText = flat
    .map((f) =>
      [
        f.station.name,
        f.station.config.question,
        ...(f.station.config.criteria || []).map((c) => `${c.field} ${c.value}`),
      ]
        .filter(Boolean)
        .join(" ")
    )
    .join(" ")
    .toLowerCase();

  const startClockIso = makeDefaultStartIso();
  const meetingDateIso = makeTomorrowMeetingIso();

  const baseScenario: Omit<SimulationScenarioConfig, "id" | "label" | "description" | "fields"> = {
    syntheticParentName: "Nadia Mercer (Test)",
    syntheticParentEmail: "nadia.mercer.test@waypoint.invalid",
    syntheticStudentName: "Owen Mercer (Test)",
    syntheticAdvocateName: "Byron Honea",
    syntheticMeetingTitle: "Annual IEP Review",
    startClockIso,
    meetingDateIso,
    timezone: "America/New_York",
    observeBusinessHours: false,
    businessHoursStart: 8,
    businessHoursEnd: 17,
    holidaysIso: ["2026-12-25", "2027-01-01"],
    defaultEventOutcome: "meeting_link_missing",
    emailIntegrationAvailable: true,
    smsIntegrationAvailable: true,
    approvalDecision: "approve",
    forceFailStationId: null,
    forceFailReason: null,
  };

  const firstEmailStation = flat.find(
    (f) => f.station.kind === "action" && f.station.config.actionSubtype === "send_email"
  );

  // Tailored 5 scenarios when workflow evaluates meeting links (Section 3)
  if (allText.includes("meeting_link") || allText.includes("link received") || allText.includes("link missing")) {
    return [
      {
        ...baseScenario,
        id: "meeting_link_missing",
        label: "Meeting link missing",
        description: "Link is not on file yet — follows NO path, simulates parent email, pauses at wait.",
        fields: {
          meeting_link: "",
          parent_responded: false,
          draft_iep: "present",
          document_received: true,
          agreement_signed: true,
          contact_status: "Active",
        },
        defaultEventOutcome: "meeting_link_missing",
      },
      {
        ...baseScenario,
        id: "meeting_link_already_received",
        label: "Meeting link already received",
        description: "Zoom link is already on file — follows YES confirmation path immediately.",
        fields: {
          meeting_link: "https://zoom.us/j/synthetic-904821",
          parent_responded: true,
          draft_iep: "present",
          document_received: true,
          agreement_signed: true,
          contact_status: "Active",
        },
        defaultEventOutcome: "meeting_link_received",
      },
      {
        ...baseScenario,
        id: "meeting_link_during_wait",
        label: "Meeting link received during waiting period",
        description: "Starts missing (NO), simulates parent email, then link arrives during wait so the second check takes YES.",
        fields: {
          meeting_link: "",
          parent_responded: false,
          draft_iep: "present",
          document_received: true,
          agreement_signed: true,
          contact_status: "Active",
        },
        afterWaitFieldUpdates: {
          meeting_link: "https://zoom.us/j/synthetic-received-1300",
          parent_responded: true,
        },
        defaultEventOutcome: "meeting_link_received",
      },
      {
        ...baseScenario,
        id: "meeting_link_never_received",
        label: "Meeting link never received",
        description: "Link remains missing even after the waiting period — verifies escalation / call task path.",
        fields: {
          meeting_link: "",
          parent_responded: false,
          draft_iep: "",
          document_received: false,
          agreement_signed: true,
          contact_status: "Needs Follow-up",
        },
        defaultEventOutcome: "meeting_link_missing",
      },
      {
        ...baseScenario,
        id: "email_integration_unavailable",
        label: "Email integration unavailable",
        description: "Tests controlled failure inspection when the outbound email connection is offline.",
        fields: {
          meeting_link: "",
          parent_responded: false,
          draft_iep: "",
          document_received: false,
          agreement_signed: false,
          contact_status: "Active",
        },
        emailIntegrationAvailable: false,
        forceFailStationId: firstEmailStation?.station.id ?? null,
        forceFailReason: "Simulated outage: company email connection is offline.",
        defaultEventOutcome: "meeting_link_missing",
      },
    ];
  }

  // General-purpose synthetic scenarios tailored to any workflow
  return [
    {
      ...baseScenario,
      id: "happy_path_yes",
      label: "All requirements met (YES path)",
      description: "Synthetic family has all documents, links, and signed agreements ready.",
      fields: {
        meeting_link: "https://zoom.us/j/synthetic-ready",
        draft_iep: "present",
        document_received: true,
        parent_responded: true,
        agreement_signed: true,
        contact_status: "S1",
        status: "S1",
      },
      defaultEventOutcome: "parent_responded",
    },
    {
      ...baseScenario,
      id: "missing_info_no",
      label: "Missing item / follow-up needed (NO path)",
      description: "Synthetic family is missing requested records — exercises reminder & wait paths.",
      fields: {
        meeting_link: "",
        draft_iep: "",
        document_received: false,
        parent_responded: false,
        agreement_signed: false,
        contact_status: "Pending",
        status: "Pending",
      },
      defaultEventOutcome: "parent_no_response",
    },
    {
      ...baseScenario,
      id: "arrives_during_wait",
      label: "Received during waiting period",
      description: "Starts missing, then parent responds or uploads the record during the simulated wait.",
      fields: {
        meeting_link: "",
        draft_iep: "",
        document_received: false,
        parent_responded: false,
        agreement_signed: false,
        contact_status: "Pending",
        status: "Pending",
      },
      afterWaitFieldUpdates: {
        meeting_link: "https://zoom.us/j/synthetic-received",
        draft_iep: "present",
        document_received: true,
        parent_responded: true,
        agreement_signed: true,
      },
      defaultEventOutcome: "document_received",
    },
    {
      ...baseScenario,
      id: "email_integration_unavailable",
      label: "Email integration unavailable",
      description: "Triggers a controlled simulated failure at the first email station.",
      fields: {
        meeting_link: "",
        draft_iep: "",
        document_received: false,
        parent_responded: false,
        agreement_signed: false,
        contact_status: "Pending",
        status: "Pending",
      },
      emailIntegrationAvailable: false,
      forceFailStationId: firstEmailStation?.station.id ?? null,
      forceFailReason: "Simulated outage: company email connection is offline.",
      defaultEventOutcome: "parent_no_response",
    },
  ];
}

// ─── Criteria & Merge Field Evaluators ──────────────────────────────────────

function resolveFieldValue(
  fields: Record<string, string | number | boolean | null>,
  fieldKey: string
): string | number | boolean | null {
  if (fieldKey in fields) return fields[fieldKey];
  const norm = fieldKey.toLowerCase().replace(/[^a-z0-9]/g, "");
  for (const [k, v] of Object.entries(fields)) {
    if (k.toLowerCase().replace(/[^a-z0-9]/g, "") === norm) return v;
  }
  return null;
}

function evaluateCriterion(
  criterion: WorkshopDecisionCriterion,
  fields: Record<string, string | number | boolean | null>
): { actualValue: string; matched: boolean } {
  const val = resolveFieldValue(fields, criterion.field);
  const strVal = val === null || val === undefined ? "" : String(val).trim();
  const isPresent =
    val !== null &&
    val !== undefined &&
    val !== false &&
    strVal !== "" &&
    strVal.toLowerCase() !== "false" &&
    strVal.toLowerCase() !== "no" &&
    strVal.toLowerCase() !== "missing";

  const expected = String(criterion.value || "").trim();

  switch (String(criterion.operator)) {
    case "is_present":
      return { actualValue: isPresent ? strVal || "present" : "(missing)", matched: isPresent };
    case "is_missing":
      return { actualValue: isPresent ? strVal || "present" : "(missing)", matched: !isPresent };
    case "equals":
      return {
        actualValue: strVal || "(empty)",
        matched: strVal.toLowerCase() === expected.toLowerCase(),
      };
    case "not_equals":
      return {
        actualValue: strVal || "(empty)",
        matched: strVal.toLowerCase() !== expected.toLowerCase(),
      };
    case "contains":
      return {
        actualValue: strVal || "(empty)",
        matched: strVal.toLowerCase().includes(expected.toLowerCase()),
      };
    case "greater_than":
      return {
        actualValue: strVal || "0",
        matched: Number(val) > Number(expected),
      };
    case "less_than":
      return {
        actualValue: strVal || "0",
        matched: Number(val) < Number(expected),
      };
    default:
      return { actualValue: strVal || "(empty)", matched: isPresent };
  }
}

function evaluateDecisionStation(
  station: WorkshopStation,
  fields: Record<string, string | number | boolean | null>
): {
  selectedBranch: WorkshopBranch;
  unselectedBranches: WorkshopBranch[];
  payload: SimulatedDecisionPayload;
} {
  const branches = station.config.branches || [];
  const criteria = station.config.criteria || [];
  const logic = station.config.criteriaLogic || "AND";

  const evaluated = criteria.map((c) => {
    const res = evaluateCriterion(c, fields);
    return {
      field: c.field,
      operator: c.operator,
      expected: c.value || "",
      actualValue: res.actualValue,
      matched: res.matched,
    };
  });

  const overallMatched =
    evaluated.length === 0
      ? false
      : logic === "OR"
        ? evaluated.some((e) => e.matched)
        : evaluated.every((e) => e.matched);

  let selectedBranch: WorkshopBranch | undefined;

  if (branches.length <= 2) {
    // Binary YES / NO
    const yesBranch =
      branches.find((b) => b.tone === "yes" || b.label.toUpperCase() === "YES") || branches[0];
    const noBranch =
      branches.find((b) => b.tone === "no" || b.label.toUpperCase() === "NO") ||
      branches[1] ||
      branches[0];
    selectedBranch = overallMatched ? yesBranch : noBranch;
  } else {
    // Multi-outcome: try matching branch label to field value first, then YES/NO/fallback
    const firstFieldVal = criteria[0]
      ? String(resolveFieldValue(fields, criteria[0].field) ?? "").toLowerCase()
      : "";
    selectedBranch =
      branches.find((b) => firstFieldVal && b.label.toLowerCase() === firstFieldVal) ||
      (overallMatched
        ? branches.find((b) => b.tone === "yes" || b.label.toUpperCase() === "YES") || branches[0]
        : branches.find((b) => b.tone === "no" || b.label.toUpperCase() === "NO") ||
          branches.find((b) => b.isFallback) ||
          branches[branches.length - 1]);
  }

  const finalBranch = selectedBranch || {
    id: `${station.id}-fallback`,
    label: overallMatched ? "YES" : "NO",
    tone: overallMatched ? "yes" : "no",
    stations: [],
  };
  const unselected = branches.filter((b) => b.id !== finalBranch.id);

  const primaryEval = evaluated[0];
  const reason = primaryEval
    ? `${primaryEval.field.replace(/_/g, " ")} is "${primaryEval.actualValue}" (checked ${primaryEval.operator.replace(/_/g, " ")}${primaryEval.expected ? ` "${primaryEval.expected}"` : ""}) → routed to ${finalBranch.label}.`
    : `Evaluated decision "${station.config.question || station.name}" → routed to ${finalBranch.label}.`;

  return {
    selectedBranch: finalBranch,
    unselectedBranches: unselected,
    payload: {
      kind: "decision",
      question: station.config.question || station.name,
      logic,
      criteriaEvaluated: evaluated,
      selectedBranchId: finalBranch.id,
      selectedBranchLabel: finalBranch.label,
      unselectedBranches: unselected.map((u) => u.label),
      reason,
    },
  };
}

function populateMergeTemplate(
  rawText: string,
  scenario: SimulationScenarioConfig,
  runtimeFields: Record<string, string | number | boolean | null>
): {
  rendered: string;
  populated: Array<{ token: string; value: string }>;
  unresolved: string[];
} {
  const firstName = scenario.syntheticParentName.split(" ")[0] || "Parent";
  const tokenMap: Record<string, string> = {
    "parent.firstName": firstName,
    "parent.name": scenario.syntheticParentName,
    "parent.email": scenario.syntheticParentEmail,
    "student.name": scenario.syntheticStudentName,
    "advocate.name": scenario.syntheticAdvocateName,
    "meeting.title": scenario.syntheticMeetingTitle,
    "meeting.date": formatDateTimeReadable(scenario.meetingDateIso),
    "meeting.link": String(runtimeFields.meeting_link || ""),
    "contact.firstName": firstName,
    "contact.name": scenario.syntheticParentName,
  };

  const populated: Array<{ token: string; value: string }> = [];
  const unresolved: string[] = [];

  const rendered = rawText.replace(/\{\{\s*([^}]+?)\s*\}\}/g, (match, keyRaw) => {
    const key = String(keyRaw).trim();
    if (key in tokenMap && tokenMap[key] !== "") {
      populated.push({ token: match, value: tokenMap[key] });
      return tokenMap[key];
    }
    unresolved.push(match);
    return `[UNRESOLVED: ${match}]`;
  });

  return { rendered, populated, unresolved };
}

// ─── Core Session Lifecycle Functions ───────────────────────────────────────

let nextLogCounter = 1;

function cloneGraphFrozen(graph: WorkshopWorkflowGraph): WorkshopWorkflowGraph {
  return JSON.parse(JSON.stringify(graph)) as WorkshopWorkflowGraph;
}

function collectAllBranchIdsInStations(stations: WorkshopStation[]): string[] {
  const out: string[] = [];
  for (const st of stations) {
    if (st.kind === "decision" && st.config.branches) {
      for (const br of st.config.branches) {
        out.push(br.id);
        out.push(...collectAllBranchIdsInStations(br.stations));
      }
    }
  }
  return out;
}

export function createSimulationSession(params: {
  graph: WorkshopWorkflowGraph;
  environment: WorkshopEnvironmentContext;
  scenario: SimulationScenarioConfig;
  workflowVersionLabel: string;
  autoSkipWaits?: boolean;
  skipAnimations?: boolean;
  logNumber?: number;
}): SimulationSessionState {
  const snapshot = cloneGraphFrozen(params.graph);
  const fingerprint = computeGraphFingerprint(snapshot);
  const assignedLog = params.logNumber ?? nextLogCounter++;

  const initialQueue: SimulationExecutionFrame[] = [
    { station: snapshot.trigger, branchId: null, branchLabel: "Trigger" },
    ...snapshot.stations.map((s) => ({ station: s, branchId: null, branchLabel: "Main line" })),
  ];

  return {
    sessionId: `sim-${Date.now()}-${assignedLog}`,
    logNumber: assignedLog,
    workflowId: snapshot.id,
    workflowName: snapshot.name,
    workflowVersionLabel: params.workflowVersionLabel,
    graphFingerprint: fingerprint,
    graphSnapshot: snapshot,
    environment: { ...params.environment },
    scenario: JSON.parse(JSON.stringify(params.scenario)),
    status: "setup",
    autoSkipWaits: Boolean(params.autoSkipWaits),
    skipAnimations: Boolean(params.skipAnimations),
    clock: {
      startIso: params.scenario.startClockIso,
      currentIso: params.scenario.startClockIso,
      timezone: params.scenario.timezone,
      totalAdvancedMinutes: 0,
      dialRotationDeg: 0,
      timeJumps: [],
    },
    runtimeFields: { ...params.scenario.fields },
    currentStationId: snapshot.trigger.id,
    visitedStationIds: [],
    completedStationIds: [],
    selectedBranchByDecision: {},
    unselectedBranchIds: [],
    queue: initialQueue,
    pendingWait: null,
    pendingApproval: null,
    failure: null,
    receiptEntries: [],
    summary: {
      operationsSimulated: 0,
      decisionsEvaluated: 0,
      waitsAdvanced: 0,
      emailsSimulated: 0,
      tasksSimulated: 0,
      aiStepsSimulated: 0,
      approvalsSimulated: 0,
      verifiedItems: [],
      unverifiedItems: [
        "Live external email/SMS delivery (simulated only — no real messages sent)",
        "Untested decision branches not covered by this single scenario",
      ],
    },
    safeguardProof: {
      realEmailsSent: 0,
      realSmsSent: 0,
      realTasksCreated: 0,
      realRecordsModified: 0,
      liveSchedulesChanged: 0,
      paidAiCallsMade: 0,
    },
  };
}

function appendReceipt(
  state: SimulationSessionState,
  entry: Omit<SimulationReceiptEntry, "id" | "index" | "simulatedTimeIso"> & {
    simulatedTimeIso?: string;
  }
): SimulationReceiptEntry[] {
  const index = state.receiptEntries.length + 1;
  return [
    ...state.receiptEntries,
    {
      ...entry,
      id: `rcpt-${state.logNumber}-${index}`,
      index,
      simulatedTimeIso: entry.simulatedTimeIso ?? state.clock.currentIso,
    },
  ];
}

function markSimulationPassed(state: SimulationSessionState): SimulationSessionState {
  const summary: SimulationOutcomeSummary = {
    ...state.summary,
    verifiedItems: [
      `Workflow trigger and ${state.summary.operationsSimulated} operation${state.summary.operationsSimulated === 1 ? "" : "s"} executed in order`,
      ...(state.summary.decisionsEvaluated > 0
        ? [`${state.summary.decisionsEvaluated} decision gate${state.summary.decisionsEvaluated === 1 ? "" : "s"} evaluated against synthetic data`]
        : []),
      ...(state.summary.waitsAdvanced > 0
        ? [`${state.summary.waitsAdvanced} waiting period${state.summary.waitsAdvanced === 1 ? "" : "s"} simulated without altering saved schedule`]
        : []),
      "Zero real emails, tasks, or production changes performed",
    ],
    unverifiedItems: [
      "Live provider delivery (email/SMS transports are isolated in test mode)",
      "Other decision paths not exercised by this scenario",
    ],
  };

  return {
    ...state,
    status: "passed",
    pendingWait: null,
    pendingApproval: null,
    failure: null,
    summary,
    receiptEntries: appendReceipt(state, {
      timeLabel: formatClockShort24(state.clock.currentIso),
      title: "TEST PASSED",
      detail: `${summary.operationsSimulated} operations simulated · ${summary.decisionsEvaluated} decisions · ${summary.waitsAdvanced} waits advanced · No real messages sent.`,
      kind: "passed",
      stationId: state.currentStationId || state.graphSnapshot.trigger.id,
      status: "passed",
    }),
  };
}

/**
 * Advances the isolated simulation by exactly ONE operation!
 * Returns a brand-new immutable `SimulationSessionState`.
 */
export function stepSimulationOnce(prev: SimulationSessionState): SimulationSessionState {
  // If already terminal or awaiting an explicit human simulation action, do not silently bypass
  if (prev.status === "passed" || prev.status === "failed") return prev;
  if (prev.status === "waiting_clock" || prev.status === "waiting_event") {
    if (prev.autoSkipWaits && prev.pendingWait) {
      return advanceSimulationWait(prev, prev.pendingWait.selectedEventOutcome, true);
    }
    return prev;
  }
  if (prev.status === "waiting_approval" && prev.pendingApproval) {
    return resolveSimulationApproval(prev, prev.scenario.approvalDecision);
  }

  if (prev.queue.length === 0) {
    return markSimulationPassed(prev);
  }

  const [frame, ...restQueue] = prev.queue;
  const st = frame.station;
  const timeLabel = formatClockShort24(prev.clock.currentIso);
  const visitedStationIds = prev.visitedStationIds.includes(st.id)
    ? prev.visitedStationIds
    : [...prev.visitedStationIds, st.id];

  // Controlled failure injection check (Section 13)
  if (prev.scenario.forceFailStationId && prev.scenario.forceFailStationId === st.id) {
    const reason =
      prev.scenario.forceFailReason ||
      `Simulated integration outage at "${st.name}".`;
    const failure: SimulatedFailureDetail = {
      stationId: st.id,
      stationName: st.name,
      category: "simulated_integration",
      whatFailed: `${st.name} could not execute during the simulated run.`,
      whyFailed: reason,
      missingInfoOrConnection: "Outbound email integration is simulated as unavailable.",
      howToFix: "Reconnect the company email integration in Integrations or test with an operational email connection.",
      remediationHref: "/integrations",
    };
    return {
      ...prev,
      status: "failed",
      currentStationId: st.id,
      visitedStationIds,
      queue: restQueue,
      failure,
      receiptEntries: appendReceipt(prev, {
        timeLabel,
        title: `${st.name} · FAILED`,
        detail: reason,
        kind: "failure",
        stationId: st.id,
        status: "failed",
        inspectActionLabel: "Inspect failure",
        payload: {
          kind: "failure",
          category: failure.category,
          whatFailed: failure.whatFailed,
          whyFailed: failure.whyFailed,
          missingInfoOrConnection: failure.missingInfoOrConnection,
          howToFix: failure.howToFix,
          remediationHref: failure.remediationHref,
        },
      }),
    };
  }

  const nextCompleted = prev.completedStationIds.includes(st.id)
    ? prev.completedStationIds
    : [...prev.completedStationIds, st.id];

  // 1. TRIGGER STATION
  if (st.kind === "trigger") {
    if (!st.config.triggerEvent) {
      const failure: SimulatedFailureDetail = {
        stationId: st.id,
        stationName: st.name,
        category: "configuration",
        whatFailed: "Starting trigger is not configured.",
        whyFailed: "No trigger event has been chosen on the starting station.",
        missingInfoOrConnection: "Trigger event selection is empty.",
        howToFix: "Click 'Edit this step' and pick a starting trigger before testing.",
      };
      return {
        ...prev,
        status: "failed",
        currentStationId: st.id,
        visitedStationIds,
        queue: restQueue,
        failure,
        receiptEntries: appendReceipt(prev, {
          timeLabel,
          title: "Trigger missing · FAILED",
          detail: failure.whyFailed,
          kind: "failure",
          stationId: st.id,
          status: "failed",
          inspectActionLabel: "Inspect failure",
          payload: {
            kind: "failure",
            category: failure.category,
            whatFailed: failure.whatFailed,
            whyFailed: failure.whyFailed,
            missingInfoOrConnection: failure.missingInfoOrConnection,
            howToFix: failure.howToFix,
          },
        }),
      };
    }

    const next: SimulationSessionState = {
      ...prev,
      status: prev.status === "setup" ? "running" : prev.status,
      currentStationId: st.id,
      visitedStationIds,
      completedStationIds: nextCompleted,
      queue: restQueue,
      summary: {
        ...prev.summary,
        operationsSimulated: prev.summary.operationsSimulated + 1,
      },
      receiptEntries: appendReceipt(prev, {
        timeLabel,
        title: st.name,
        detail: `Started simulation for ${prev.scenario.syntheticParentName} (${prev.scenario.label}).`,
        kind: "trigger",
        stationId: st.id,
        status: "ok",
      }),
    };
    return restQueue.length === 0 ? markSimulationPassed(next) : next;
  }

  // 2. DECISION STATION
  if (st.kind === "decision") {
    const evalResult = evaluateDecisionStation(st, prev.runtimeFields);
    const branchFrames: SimulationExecutionFrame[] = evalResult.selectedBranch.stations.map((child) => ({
      station: child,
      branchId: evalResult.selectedBranch.id,
      branchLabel: evalResult.selectedBranch.label,
    }));

    const newlyUnselected: string[] = [];
    for (const ub of evalResult.unselectedBranches) {
      newlyUnselected.push(ub.id);
      newlyUnselected.push(...collectAllBranchIdsInStations(ub.stations));
    }

    const combinedQueue = [...branchFrames, ...restQueue];
    const compactLabel =
      evalResult.selectedBranch.tone === "no" && st.config.compactSummaryLabel
        ? `${st.config.compactSummaryLabel} · ${evalResult.selectedBranch.label}`
        : `${st.config.question || st.name} · ${evalResult.selectedBranch.label}`;

    const next: SimulationSessionState = {
      ...prev,
      status: prev.status === "setup" ? "running" : prev.status,
      currentStationId: st.id,
      visitedStationIds,
      completedStationIds: nextCompleted,
      selectedBranchByDecision: {
        ...prev.selectedBranchByDecision,
        [st.id]: {
          branchId: evalResult.selectedBranch.id,
          branchLabel: evalResult.selectedBranch.label,
          tone: evalResult.selectedBranch.tone,
          reason: evalResult.payload.reason,
        },
      },
      unselectedBranchIds: Array.from(new Set([...prev.unselectedBranchIds, ...newlyUnselected])),
      queue: combinedQueue,
      summary: {
        ...prev.summary,
        operationsSimulated: prev.summary.operationsSimulated + 1,
        decisionsEvaluated: prev.summary.decisionsEvaluated + 1,
      },
      receiptEntries: appendReceipt(prev, {
        timeLabel,
        title: compactLabel,
        detail: evalResult.payload.reason,
        kind: "decision",
        stationId: st.id,
        status: "ok",
        inspectActionLabel: "Inspect decision",
        payload: evalResult.payload,
      }),
    };
    return combinedQueue.length === 0 ? markSimulationPassed(next) : next;
  }

  // 3. WAIT STATION (Sections 7, 8, 9)
  if (st.kind === "wait") {
    const pendingWait = computeSimulatedWaitStep(st, prev.clock.currentIso, prev.scenario);
    const waitStartedState: SimulationSessionState = {
      ...prev,
      status: pendingWait.isEventDependent ? "waiting_event" : "waiting_clock",
      currentStationId: st.id,
      visitedStationIds,
      queue: restQueue,
      pendingWait,
      receiptEntries: appendReceipt(prev, {
        timeLabel,
        title: "Wait started",
        detail: `${st.name} (${pendingWait.fromLabel} → ${pendingWait.toLabel})`,
        kind: "wait_start",
        stationId: st.id,
        status: "paused",
        inspectActionLabel: "Inspect wait",
        payload: {
          kind: "wait",
          configuredDurationLabel: pendingWait.durationLabel,
          shortDialLabel: pendingWait.shortDialLabel,
          waitMode: st.config.waitMode || "delay",
          fromLabel: pendingWait.fromLabel,
          toLabel: pendingWait.toLabel,
          addedMinutes: pendingWait.addedMinutes,
          ruleApplied: pendingWait.ruleApplied,
          isEventDependent: pendingWait.isEventDependent,
          liveConfigurationUnchanged: true,
        },
      }),
    };

    // If user enabled session-only "Automatically skip all waiting periods during this test" (Section 8)
    if (prev.autoSkipWaits) {
      return advanceSimulationWait(waitStartedState, pendingWait.selectedEventOutcome, true);
    }

    return waitStartedState;
  }

  // 4. ACTION STATION (Email, Task, Smart File, SMS, Update Field)
  if (st.kind === "action") {
    const subtype = st.config.actionSubtype || "create_task";

    if (subtype === "send_email") {
      // Check simulated email integration availability first (distinct from live config)
      if (!prev.scenario.emailIntegrationAvailable) {
        const failure: SimulatedFailureDetail = {
          stationId: st.id,
          stationName: st.name,
          category: "simulated_integration",
          whatFailed: `Simulated email "${st.name}" was blocked because email integration is unavailable in this test scenario.`,
          whyFailed: "Outbound email delivery requires an active company email connection.",
          missingInfoOrConnection: "Company email transport (simulated disconnected).",
          howToFix: "Verify your email integration in Settings → Integrations, or test with an online email connection.",
          remediationHref: "/integrations",
        };
        return {
          ...prev,
          status: "failed",
          currentStationId: st.id,
          visitedStationIds,
          queue: restQueue,
          failure,
          receiptEntries: appendReceipt(prev, {
            timeLabel,
            title: "Email failed · Disconnected",
            detail: failure.whyFailed,
            kind: "failure",
            stationId: st.id,
            status: "failed",
            inspectActionLabel: "Inspect failure",
            payload: {
              kind: "failure",
              category: failure.category,
              whatFailed: failure.whatFailed,
              whyFailed: failure.whyFailed,
              missingInfoOrConnection: failure.missingInfoOrConnection,
              howToFix: failure.howToFix,
              remediationHref: failure.remediationHref,
            },
          }),
        };
      }

      const rawSubject =
        st.config.emailSubject ||
        (st.config as any).subject ||
        (st.config.templateName ? `${st.config.templateName}` : `${st.name} — {{student.name}}`);
      const rawBody =
        st.config.emailBody ||
        (st.config as any).body ||
        `Hello {{parent.firstName}},\n\nThis is a reminder regarding {{meeting.title}} for {{student.name}} scheduled on {{meeting.date}}.\n\nWarm regards,\n{{advocate.name}}\nWaypoint Advocates`;

      // Configuration error check: explicitly blank subject AND no template
      if (!rawSubject.trim() && !st.config.templateId && !st.config.templateName) {
        const failure: SimulatedFailureDetail = {
          stationId: st.id,
          stationName: st.name,
          category: "configuration",
          whatFailed: `Email station "${st.name}" is missing an email template or subject line.`,
          whyFailed: "No template or custom subject is configured on this station.",
          missingInfoOrConnection: "Email template or subject line.",
          howToFix: "Click 'Edit this step' to pick an approved email template or enter a subject and body.",
        };
        return {
          ...prev,
          status: "failed",
          currentStationId: st.id,
          visitedStationIds,
          queue: restQueue,
          failure,
          receiptEntries: appendReceipt(prev, {
            timeLabel,
            title: `${st.name} · Config missing`,
            detail: failure.whyFailed,
            kind: "failure",
            stationId: st.id,
            status: "failed",
            inspectActionLabel: "Inspect failure",
            payload: {
              kind: "failure",
              category: failure.category,
              whatFailed: failure.whatFailed,
              whyFailed: failure.whyFailed,
              missingInfoOrConnection: failure.missingInfoOrConnection,
              howToFix: failure.howToFix,
            },
          }),
        };
      }

      const subjRes = populateMergeTemplate(rawSubject, prev.scenario, prev.runtimeFields);
      const bodyRes = populateMergeTemplate(rawBody, prev.scenario, prev.runtimeFields);
      const unresolved = Array.from(new Set([...subjRes.unresolved, ...bodyRes.unresolved]));
      const warnings: string[] = [];
      if (!prev.environment.emailConfigured) {
        warnings.push(
          "Live company email transport is currently not configured. This simulation verified workflow logic only — reconnect email before activating."
        );
      }
      if (unresolved.length > 0) {
        warnings.push(`Unresolved merge fields detected: ${unresolved.join(", ")}`);
      }

      const emailPayload: SimulatedEmailPayload = {
        kind: "email",
        recipientName:
          st.config.recipientScope === "assigned_advocate"
            ? prev.scenario.syntheticAdvocateName
            : prev.scenario.syntheticParentName,
        recipientEmail:
          st.config.recipientScope === "assigned_advocate"
            ? "advocate.test@waypoint.invalid"
            : prev.scenario.syntheticParentEmail,
        recipientScope: st.config.recipientScope || "parent",
        subject: subjRes.rendered,
        body: bodyRes.rendered,
        templateName: st.config.templateName || "Custom message",
        populatedMergeFields: [...subjRes.populated, ...bodyRes.populated],
        unresolvedMergeFields: unresolved,
        attachments: st.config.fileName ? [st.config.fileName] : [],
        simulatedDeliveryTime: formatDateTimeReadable(prev.clock.currentIso),
        approvalRequired: false,
        warnings,
      };

      const next: SimulationSessionState = {
        ...prev,
        status: prev.status === "setup" ? "running" : prev.status,
        currentStationId: st.id,
        visitedStationIds,
        completedStationIds: nextCompleted,
        queue: restQueue,
        summary: {
          ...prev.summary,
          operationsSimulated: prev.summary.operationsSimulated + 1,
          emailsSimulated: prev.summary.emailsSimulated + 1,
        },
        receiptEntries: appendReceipt(prev, {
          timeLabel,
          title: "Email simulated",
          detail: `To ${emailPayload.recipientName} — "${emailPayload.subject}" (NOT SENT)`,
          kind: "email",
          stationId: st.id,
          status: warnings.length > 0 ? "warning" : "ok",
          inspectActionLabel: "Inspect email",
          payload: emailPayload,
        }),
      };
      return restQueue.length === 0 ? markSimulationPassed(next) : next;
    }

    if (subtype === "create_task") {
      const taskTitle = st.config.taskTitle || st.name;
      const taskPayload: SimulatedTaskPayload = {
        kind: "task",
        taskTitle,
        assigneeName: st.config.assigneeName || prev.scenario.syntheticAdvocateName,
        priority: st.config.taskPriority || "medium",
        dueTimeLabel: formatDateTimeReadable(
          new Date(new Date(prev.clock.currentIso).getTime() + 24 * 3600000).toISOString()
        ),
        notes: st.config.notes || `Simulated task for ${prev.scenario.syntheticStudentName} — no live task created.`,
        warnings: [],
      };
      const next: SimulationSessionState = {
        ...prev,
        status: prev.status === "setup" ? "running" : prev.status,
        currentStationId: st.id,
        visitedStationIds,
        completedStationIds: nextCompleted,
        queue: restQueue,
        summary: {
          ...prev.summary,
          operationsSimulated: prev.summary.operationsSimulated + 1,
          tasksSimulated: prev.summary.tasksSimulated + 1,
        },
        receiptEntries: appendReceipt(prev, {
          timeLabel,
          title: `Task simulated · ${st.name}`,
          detail: `Assigned to ${taskPayload.assigneeName} (${taskPayload.priority} priority) — NOT CREATED`,
          kind: "task",
          stationId: st.id,
          status: "ok",
          inspectActionLabel: "Inspect task",
          payload: taskPayload,
        }),
      };
      return restQueue.length === 0 ? markSimulationPassed(next) : next;
    }

    // Other action subtypes (Smart File, SMS, Update Record)
    const next: SimulationSessionState = {
      ...prev,
      status: prev.status === "setup" ? "running" : prev.status,
      currentStationId: st.id,
      visitedStationIds,
      completedStationIds: nextCompleted,
      queue: restQueue,
      summary: {
        ...prev.summary,
        operationsSimulated: prev.summary.operationsSimulated + 1,
      },
      receiptEntries: appendReceipt(prev, {
        timeLabel,
        title: `${st.name} simulated`,
        detail: `Action "${subtype.replace(/_/g, " ")}" evaluated cleanly in test mode — no live change performed.`,
        kind: subtype === "send_sms" ? "sms" : "smart_file",
        stationId: st.id,
        status: "ok",
      }),
    };
    return restQueue.length === 0 ? markSimulationPassed(next) : next;
  }

  // 5. APPROVAL STATION
  if (st.kind === "approval") {
    const approverName = st.config.approverName || prev.scenario.syntheticAdvocateName;
    const approverRole = st.config.approverRole || "advocate";
    if (!approverName.trim()) {
      const failure: SimulatedFailureDetail = {
        stationId: st.id,
        stationName: st.name,
        category: "configuration",
        whatFailed: `Approval gate "${st.name}" has no assigned approver.`,
        whyFailed: "Every human approval station requires an explicit approver.",
        missingInfoOrConnection: "Approver assignment.",
        howToFix: "Click 'Edit this step' and assign an authorized advocate or supervisor.",
      };
      return {
        ...prev,
        status: "failed",
        currentStationId: st.id,
        visitedStationIds,
        queue: restQueue,
        failure,
        receiptEntries: appendReceipt(prev, {
          timeLabel,
          title: "Approval missing approver",
          detail: failure.whyFailed,
          kind: "failure",
          stationId: st.id,
          status: "failed",
          inspectActionLabel: "Inspect failure",
          payload: {
            kind: "failure",
            category: failure.category,
            whatFailed: failure.whatFailed,
            whyFailed: failure.whyFailed,
            missingInfoOrConnection: failure.missingInfoOrConnection,
            howToFix: failure.howToFix,
          },
        }),
      };
    }

    const approved = prev.scenario.approvalDecision !== "reject";
    const payload: SimulatedApprovalPayload = {
      kind: "approval",
      approverName,
      approverRole,
      instructions: st.config.approvalInstructions || "Human review required before continuing.",
      decision: approved ? "approved" : "rejected",
    };

    const next: SimulationSessionState = {
      ...prev,
      status: prev.status === "setup" ? "running" : prev.status,
      currentStationId: st.id,
      visitedStationIds,
      completedStationIds: nextCompleted,
      queue: approved ? restQueue : [],
      summary: {
        ...prev.summary,
        operationsSimulated: prev.summary.operationsSimulated + 1,
        approvalsSimulated: prev.summary.approvalsSimulated + 1,
      },
      receiptEntries: appendReceipt(prev, {
        timeLabel,
        title: `Approval ${approved ? "granted" : "declined"} (simulated)`,
        detail: `${approverName} (${approverRole.replace(/_/g, " ")}) — synthetic review outcome.`,
        kind: "approval",
        stationId: st.id,
        status: approved ? "ok" : "warning",
        inspectActionLabel: "Inspect approval",
        payload,
      }),
    };
    return next.queue.length === 0 ? markSimulationPassed(next) : next;
  }

  // 6. ASK CROFTY (AI) STATION — strictly honors AI & Data Privacy Policy, ZERO paid AI calls!
  if (st.kind === "crofty") {
    if (!prev.environment.aiEnabled || prev.environment.aiMode === "off") {
      const failure: SimulatedFailureDetail = {
        stationId: st.id,
        stationName: st.name,
        category: "policy_blocked",
        whatFailed: `Crofty step "${st.name}" is blocked by company AI & Data Privacy policy.`,
        whyFailed: "AI processing is turned off for this organization.",
        missingInfoOrConnection: "Authorized AI processing policy.",
        howToFix: "Update your AI & Data Privacy Routing Room policy or replace this step with a manual station.",
        remediationHref: "/settings?section=ai-privacy",
      };
      return {
        ...prev,
        status: "failed",
        currentStationId: st.id,
        visitedStationIds,
        queue: restQueue,
        failure,
        receiptEntries: appendReceipt(prev, {
          timeLabel,
          title: "Crofty step · Policy blocked",
          detail: failure.whyFailed,
          kind: "failure",
          stationId: st.id,
          status: "failed",
          inspectActionLabel: "Inspect failure",
          payload: {
            kind: "failure",
            category: failure.category,
            whatFailed: failure.whatFailed,
            whyFailed: failure.whyFailed,
            missingInfoOrConnection: failure.missingInfoOrConnection,
            howToFix: failure.howToFix,
            remediationHref: failure.remediationHref,
          },
        }),
      };
    }

    if (prev.environment.aiMode === "local_only" && prev.environment.localAiWorkersOnline <= 0) {
      const failure: SimulatedFailureDetail = {
        stationId: st.id,
        stationName: st.name,
        category: "policy_blocked",
        whatFailed: `Crofty step "${st.name}" failed closed under Local-Only AI policy.`,
        whyFailed: "Company policy requires on-device processing and zero local AI workers are currently online.",
        missingInfoOrConnection: "Active local AI worker connection.",
        howToFix: "Start your local AI worker or configure a fallback action on this station.",
        remediationHref: "/settings?section=ai-privacy",
      };
      return {
        ...prev,
        status: "failed",
        currentStationId: st.id,
        visitedStationIds,
        queue: restQueue,
        failure,
        receiptEntries: appendReceipt(prev, {
          timeLabel,
          title: "Crofty · Local worker offline",
          detail: failure.whyFailed,
          kind: "failure",
          stationId: st.id,
          status: "failed",
          inspectActionLabel: "Inspect failure",
          payload: {
            kind: "failure",
            category: failure.category,
            whatFailed: failure.whatFailed,
            whyFailed: failure.whyFailed,
            missingInfoOrConnection: failure.missingInfoOrConnection,
            howToFix: failure.howToFix,
            remediationHref: failure.remediationHref,
          },
        }),
      };
    }

    const aiPayload: SimulatedAiPayload = {
      kind: "crofty",
      goal: st.config.croftyGoal || (st.config as any).croftyPrompt || st.name,
      policyMode: prev.environment.aiMode,
      paidApiCalled: false,
      estimatedLiveCost: "$0.00 during test (simulated locally — live run uses authorized company model)",
      allowedInputs: st.config.croftyAllowedInputs || ["Synthetic student summary", "Meeting context"],
      simulatedOutputPreview: `[SIMULATED CROFTY DRAFT — NO PAID AI CALLED]\nPrepared concise advocate notes for ${prev.scenario.syntheticStudentName} ahead of ${prev.scenario.syntheticMeetingTitle}. Ready for human review by ${st.config.croftyReviewer || prev.scenario.syntheticAdvocateName}.`,
      requiresHumanReview: String(st.config.croftyExecutionLevel || "") !== "auto_execute",
      reviewerName: st.config.croftyReviewer || prev.scenario.syntheticAdvocateName,
    };

    const next: SimulationSessionState = {
      ...prev,
      status: prev.status === "setup" ? "running" : prev.status,
      currentStationId: st.id,
      visitedStationIds,
      completedStationIds: nextCompleted,
      queue: restQueue,
      summary: {
        ...prev.summary,
        operationsSimulated: prev.summary.operationsSimulated + 1,
        aiStepsSimulated: prev.summary.aiStepsSimulated + 1,
      },
      receiptEntries: appendReceipt(prev, {
        timeLabel,
        title: `Crofty simulated · ${st.name}`,
        detail: "Simulated locally ($0 AI cost) — respects company AI privacy rules.",
        kind: "crofty",
        stationId: st.id,
        status: "ok",
        inspectActionLabel: "Inspect AI response",
        payload: aiPayload,
      }),
    };
    return restQueue.length === 0 ? markSimulationPassed(next) : next;
  }

  // 7. END STATION
  const endNext: SimulationSessionState = {
    ...prev,
    currentStationId: st.id,
    visitedStationIds,
    completedStationIds: nextCompleted,
    queue: [],
    summary: {
      ...prev.summary,
      operationsSimulated: prev.summary.operationsSimulated + 1,
    },
    receiptEntries: appendReceipt(prev, {
      timeLabel,
      title: st.name || "End reached",
      detail: st.config.endSummaryNote || "Workflow branch reached completion cleanly.",
      kind: "end",
      stationId: st.id,
      status: "ok",
    }),
  };
  return markSimulationPassed(endNext);
}

/**
 * Advances the virtual clock across a paused waiting period ONLY inside this test session.
 * Never alters any saved workflow delay configuration.
 */
export function advanceSimulationWait(
  prev: SimulationSessionState,
  chosenEventOutcome?: SimulationEventOutcomeKey,
  autoSkipped = false
): SimulationSessionState {
  const pw = prev.pendingWait;
  if (!pw) return prev;

  const outcome = chosenEventOutcome ?? pw.selectedEventOutcome;
  const nextFields = { ...prev.runtimeFields };

  // Apply synthetic event outcome updates ONLY when the user selects a positive outcome (Section 8)
  if (pw.isEventDependent) {
    if (outcome === "meeting_link_received") {
      nextFields.meeting_link =
        prev.scenario.afterWaitFieldUpdates?.meeting_link || "https://zoom.us/j/synthetic-received";
      nextFields.parent_responded = true;
    } else if (outcome === "meeting_link_missing") {
      nextFields.meeting_link = "";
    } else if (outcome === "parent_responded") {
      nextFields.parent_responded = true;
    } else if (outcome === "parent_no_response") {
      nextFields.parent_responded = false;
    } else if (outcome === "document_received") {
      nextFields.document_received = true;
      nextFields.draft_iep = "present";
    } else if (outcome === "document_missing") {
      nextFields.document_received = false;
      nextFields.draft_iep = "";
    } else if (outcome === "agreement_signed") {
      nextFields.agreement_signed = true;
    } else if (outcome === "agreement_unsigned") {
      nextFields.agreement_signed = false;
    }
  } else if (prev.scenario.afterWaitFieldUpdates) {
    // Non-event wait with explicit scenario post-wait state transition (e.g. "Meeting link received during waiting period")
    Object.assign(nextFields, prev.scenario.afterWaitFieldUpdates);
  }

  const jump: SimulationTimeJump = {
    id: `jump-${prev.clock.timeJumps.length + 1}`,
    stationId: pw.stationId,
    stationName: pw.stationName,
    fromIso: pw.fromIso,
    toIso: pw.toIso,
    fromLabel: pw.fromLabel,
    toLabel: pw.toLabel,
    durationLabel: pw.durationLabel,
    shortDialLabel: pw.shortDialLabel,
    addedMinutes: pw.addedMinutes,
    ruleApplied: pw.ruleApplied,
    eventOutcomeChosen: pw.isEventDependent ? outcome : undefined,
    autoSkipped,
  };

  const nextCompleted = prev.completedStationIds.includes(pw.stationId)
    ? prev.completedStationIds
    : [...prev.completedStationIds, pw.stationId];

  const eventNote = pw.isEventDependent
    ? ` · Outcome: ${outcome.replace(/_/g, " ")}`
    : "";

  const advanced: SimulationSessionState = {
    ...prev,
    status: "running",
    completedStationIds: nextCompleted,
    pendingWait: null,
    runtimeFields: nextFields,
    clock: {
      ...prev.clock,
      currentIso: pw.toIso,
      totalAdvancedMinutes: prev.clock.totalAdvancedMinutes + pw.addedMinutes,
      dialRotationDeg: prev.clock.dialRotationDeg + pw.dialAngleDeg,
      timeJumps: [...prev.clock.timeJumps, jump],
    },
    summary: {
      ...prev.summary,
      operationsSimulated: prev.summary.operationsSimulated + 1,
      waitsAdvanced: prev.summary.waitsAdvanced + 1,
    },
    receiptEntries: appendReceipt(
      {
        ...prev,
        clock: { ...prev.clock, currentIso: pw.toIso },
      },
      {
        simulatedTimeIso: pw.toIso,
        timeLabel: `+${pw.shortDialLabel}`,
        title: "Test time advanced",
        detail: `${pw.fromLabel} → ${pw.toLabel} (${pw.ruleApplied}${eventNote})`,
        kind: "wait_advance",
        stationId: pw.stationId,
        status: "ok",
        inspectActionLabel: "Inspect wait",
        payload: {
          kind: "wait",
          configuredDurationLabel: pw.durationLabel,
          shortDialLabel: pw.shortDialLabel,
          waitMode: "simulated_jump",
          fromLabel: pw.fromLabel,
          toLabel: pw.toLabel,
          addedMinutes: pw.addedMinutes,
          ruleApplied: pw.ruleApplied,
          isEventDependent: pw.isEventDependent,
          eventOutcomeChosen: pw.isEventDependent ? outcome : undefined,
          liveConfigurationUnchanged: true,
        },
      }
    ),
  };

  return advanced.queue.length === 0 ? markSimulationPassed(advanced) : advanced;
}

export function resolveSimulationApproval(
  prev: SimulationSessionState,
  decision: "approve" | "reject"
): SimulationSessionState {
  if (!prev.pendingApproval) return prev;
  return {
    ...prev,
    scenario: { ...prev.scenario, approvalDecision: decision },
    pendingApproval: null,
    status: "running",
  };
}

/**
 * Runs the simulation rapidly to the next pause point (or completion when autoSkipWaits is on).
 * Bounded by `maxSteps` to guarantee termination even on very long workflows.
 */
export function runSimulationToCompletionOrPause(
  initial: SimulationSessionState,
  maxSteps = 200
): SimulationSessionState {
  let state: SimulationSessionState = { ...initial, status: "running" };
  let guard = 0;
  while (guard < maxSteps) {
    guard++;
    const next = stepSimulationOnce(state);
    state = next;
    if (
      state.status === "passed" ||
      state.status === "failed" ||
      state.status === "waiting_clock" ||
      state.status === "waiting_event" ||
      state.status === "waiting_approval"
    ) {
      break;
    }
  }
  return state;
}

// ─── Shared Trace Hook Projector (Section 6 — Single State -> Conveyor + Grid) ─

export function projectSimulationToTraceHook(
  session: SimulationSessionState | null
): WorkshopSimulationTraceHook | undefined {
  if (!session) return undefined;
  const statusByStation: WorkshopSimulationTraceHook["statusByStation"] = {};
  for (const id of session.completedStationIds) statusByStation[id] = "passed";
  if (session.currentStationId) {
    statusByStation[session.currentStationId] =
      session.status === "failed"
        ? "failed"
        : session.status === "passed"
          ? "passed"
          : "active";
  }
  return {
    isRunning: session.status === "running",
    currentStationId: session.currentStationId,
    visitedStationIds: session.visitedStationIds,
    statusByStation,
  };
}

// ─── Branch Coverage Tracker (Section 15) ───────────────────────────────────

export function computeBranchCoverage(
  graph: WorkshopWorkflowGraph,
  recordedByBranchId: Record<
    string,
    {
      status: SimulationBranchCoverageStatus;
      lastTestedAt: string;
      lastScenarioLabel: string;
      testedFingerprint: string;
    }
  >
): WorkflowBranchCoverageSummary {
  const currentFingerprint = computeGraphFingerprint(graph);
  const flat = flattenAllStations(graph);
  const records: BranchCoverageRecord[] = [];

  for (const item of flat) {
    if (item.station.kind !== "decision") continue;
    const branches = item.station.config.branches || [];
    for (const br of branches) {
      const existing = recordedByBranchId[br.id];
      const isOutdated = Boolean(
        existing && existing.testedFingerprint && existing.testedFingerprint !== currentFingerprint
      );
      records.push({
        decisionId: item.station.id,
        decisionQuestion: item.station.config.question || item.station.name,
        branchId: br.id,
        branchLabel: br.label,
        tone: br.tone,
        status: existing ? existing.status : "untested",
        lastTestedAt: existing?.lastTestedAt,
        lastScenarioLabel: existing?.lastScenarioLabel,
        testedFingerprint: existing?.testedFingerprint,
        isOutdated,
      });
    }
  }

  const passedBranches = records.filter((r) => r.status === "passed" && !r.isOutdated).length;
  const failedBranches = records.filter((r) => r.status === "failed" && !r.isOutdated).length;
  const outdatedBranches = records.filter((r) => r.isOutdated).length;
  const testedBranches = records.filter(
    (r) => (r.status === "passed" || r.status === "failed") && !r.isOutdated
  ).length;
  const untestedBranches = records.length - testedBranches;

  return {
    graphFingerprint: currentFingerprint,
    totalBranches: records.length,
    testedBranches,
    passedBranches,
    failedBranches,
    untestedBranches,
    outdatedBranches,
    records,
  };
}

export function buildScenarioForUntestedBranch(
  graph: WorkshopWorkflowGraph,
  decisionId: string,
  branchId: string
): SimulationScenarioConfig {
  const presets = buildPresetScenariosForGraph(graph);
  const base = presets[0];
  const flat = flattenAllStations(graph);
  const decision = flat.find((f) => f.station.id === decisionId)?.station;
  const targetBranch = decision?.config.branches?.find((b) => b.id === branchId);

  const fields: Record<string, string | number | boolean | null> = { ...base.fields };
  const crit = decision?.config.criteria?.[0];
  if (crit && targetBranch) {
    const wantsMatch =
      targetBranch.tone === "yes" || targetBranch.label.toUpperCase() === "YES";
    if (crit.operator === "is_present") {
      fields[crit.field] = wantsMatch ? `synthetic-${crit.field}-present` : "";
    } else if (crit.operator === "is_missing") {
      fields[crit.field] = wantsMatch ? "" : `synthetic-${crit.field}-present`;
    } else if (crit.operator === "equals") {
      fields[crit.field] = wantsMatch ? crit.value || targetBranch.label : "__other__";
    } else {
      fields[crit.field] = targetBranch.label;
    }
  }

  return {
    ...base,
    id: `branch-target-${branchId}`,
    label: `Test branch: ${decision?.config.question || decision?.name || "Decision"} → ${targetBranch?.label || "Branch"}`,
    description: `Synthetic scenario prepared specifically to exercise the "${targetBranch?.label || "selected"}" path.`,
    fields,
  };
}

// ─── Exportable Watermarked Simulation Report Builder (Section 10 & 14) ─────

export function generateSimulationReportText(
  session: SimulationSessionState,
  coverage?: WorkflowBranchCoverageSummary
): string {
  const lines: string[] = [
    "======================================================================",
    "WAYPOINT ADVOCATES — AUTOMATION SIMULATION REPORT (TEST MODE ONLY)",
    "======================================================================",
    "NOTICE: THIS IS A SYNTHETIC SIMULATION REPORT — NOT A LIVE RUN.",
    "No real emails, SMS, tasks, appointments, payments, or client records",
    "were sent, modified, or scheduled during this simulation.",
    "----------------------------------------------------------------------",
    `Test Log:         #${String(session.logNumber).padStart(3, "0")}`,
    `Automation:       ${session.workflowName}`,
    `Workflow Version: ${session.workflowVersionLabel} (fingerprint: ${session.graphFingerprint})`,
    `Scenario:         ${session.scenario.label}`,
    `Outcome:          ${session.status.toUpperCase()}`,
    `Simulated Clock:  ${formatDateTimeReadable(session.clock.startIso)} -> ${formatDateTimeReadable(session.clock.currentIso)} (${session.clock.timezone})`,
    `Synthetic Record: ${session.scenario.syntheticParentName} / ${session.scenario.syntheticStudentName}`,
    "----------------------------------------------------------------------",
    "SUMMARY METRICS",
    `  Operations simulated:  ${session.summary.operationsSimulated}`,
    `  Decisions evaluated:   ${session.summary.decisionsEvaluated}`,
    `  Waiting periods jumped:${session.summary.waitsAdvanced}`,
    `  Emails simulated:      ${session.summary.emailsSimulated} (0 actually sent)`,
    `  Tasks simulated:       ${session.summary.tasksSimulated} (0 actually created)`,
    `  Crofty steps simulated:${session.summary.aiStepsSimulated} ($0 paid AI spent)`,
  ];

  if (coverage) {
    lines.push(
      `  Branch coverage:       ${coverage.testedBranches} of ${coverage.totalBranches} decision paths tested (${coverage.outdatedBranches} outdated)`
    );
  }

  lines.push("----------------------------------------------------------------------");
  lines.push("CHRONOLOGICAL RECEIPT LOG");
  for (const entry of session.receiptEntries) {
    lines.push(
      `  [${entry.timeLabel.padEnd(6)}] ${entry.title} — ${entry.detail}`
    );
  }

  if (session.clock.timeJumps.length > 0) {
    lines.push("----------------------------------------------------------------------");
    lines.push("SIMULATED TIME ADVANCEMENTS (LIVE DELAYS UNCHANGED)");
    for (const jump of session.clock.timeJumps) {
      lines.push(
        `  • ${jump.stationName}: ${jump.fromLabel} -> ${jump.toLabel} (+${jump.durationLabel}) [${jump.ruleApplied}]`
      );
    }
  }

  if (session.failure) {
    lines.push("----------------------------------------------------------------------");
    lines.push("FAILURE DIAGNOSTICS");
    lines.push(`  Station:     ${session.failure.stationName}`);
    lines.push(`  Category:    ${session.failure.category}`);
    lines.push(`  What failed: ${session.failure.whatFailed}`);
    lines.push(`  Why:         ${session.failure.whyFailed}`);
    lines.push(`  How to fix:  ${session.failure.howToFix}`);
  }

  lines.push("----------------------------------------------------------------------");
  lines.push("VERIFIED IN THIS SIMULATION");
  for (const item of session.summary.verifiedItems) {
    lines.push(`  [x] ${item}`);
  }
  lines.push("NOT VERIFIED BY THIS SIMULATION");
  for (const item of session.summary.unverifiedItems) {
    lines.push(`  [ ] ${item}`);
  }
  lines.push("======================================================================");

  return lines.join("\n");
}
