/**
 * shared/automationDiagnosticsTypes.ts
 *
 * Phase 4 — Automation Factory: Activity & Diagnostics (`PG-013-ACT`)
 * Shared authoritative types for Live Runs, Isolated Simulations, Automatic
 * Problem Location, Operation Evidence Inspection, Safe Step Recovery,
 * Historical Replay, Crofty Diagnostics, Connection Health, and Early Warnings.
 */

import type { WorkshopWorkflowGraph } from "./automationWorkshopGraph";

export type DiagnosticsRecordMode = "live" | "simulations";

export type DiagnosticsDateRange =
  | "today"
  | "yesterday"
  | "last_7_days"
  | "last_30_days"
  | "this_month"
  | "prev_month"
  | "custom";

export type DiagnosticsPrimaryFilter =
  | "all"
  | "completed"
  | "needs_attention"
  | "waiting";

export type DiagnosticsDetailedStatus =
  | "all"
  | "completed"
  | "running"
  | "waiting"
  | "scheduled"
  | "failed"
  | "blocked"
  | "cancelled"
  | "approval_required"
  | "partially_completed"
  | "retrying";

export type DiagnosticsPilotColor =
  | "green"
  | "amber"
  | "red"
  | "blue"
  | "white"
  | "unlit";

export type DiagnosticsOperationStatus =
  | "completed"
  | "failed"
  | "blocked"
  | "skipped"
  | "waiting"
  | "not_started"
  | "branch_not_selected"
  | "cancelled"
  | "unknown";

export interface DiagnosticsOperationEvidence {
  kind: "email" | "decision" | "wait" | "task" | "ai" | "trigger" | "generic";
  /** Email evidence (explicitly distinguishes attempted vs accepted vs confirmed delivered) */
  sender?: string | null;
  recipient?: string | null;
  subject?: string | null;
  messageBody?: string | null;
  templateName?: string | null;
  mergeFieldResults?: Array<{ token: string; value: string }>;
  attachments?: string[];
  attemptedAt?: string | null;
  providerResponse?: string | null;
  deliveryStage?:
    | "not_attempted"
    | "attempted"
    | "provider_accepted"
    | "confirmed_delivered"
    | "blocked"
    | "failed"
    | "uncertain"
    | "simulated_not_sent";
  providerMessageId?: string | null;
  /** Decision evidence */
  questionEvaluated?: string | null;
  conditionChecked?: string | null;
  informationUsed?: string | null;
  recordedResult?: string | null;
  branchSelected?: string | null;
  plainExplanation?: string | null;
  /** Wait evidence */
  originalWaitRule?: string | null;
  waitStartTime?: string | null;
  expectedResumeTime?: string | null;
  actualResumeTime?: string | null;
  timezone?: string | null;
  schedulingConditions?: string | null;
  /** Task evidence */
  taskTitle?: string | null;
  assignedPerson?: string | null;
  dueDate?: string | null;
  taskCompletionStatus?: string | null;
  taskHref?: string | null;
  /** AI evidence (respecting AI & Data Privacy Routing Room) */
  requestedOperation?: string | null;
  processingLocation?: string | null;
  providerAndModel?: string | null;
  privacyRestrictions?: string | null;
  recordedAiSummary?: string | null;
  approvalStatus?: string | null;
  usageAndCostInfo?: string | null;
  /** Honest disclosure when historical evidence was not recorded */
  unavailableNote?: string | null;
}

export interface DiagnosticsOperationStep {
  id: string;
  stepNumber: number;
  stationId?: string | null;
  timestampIso?: string | null;
  timeLabel: string;
  operationName: string;
  operationType:
    | "trigger"
    | "decision"
    | "email"
    | "sms"
    | "task"
    | "smart_file"
    | "wait"
    | "approval"
    | "crofty"
    | "end";
  outcomeLabel: string;
  status: DiagnosticsOperationStatus;
  hasIssue: boolean;
  issueTitle?: string | null;
  issueExplanation?: string | null;
  correctiveActionLabel?: string | null;
  correctiveActionHref?: string | null;
  correctiveStationId?: string | null;
  canSafeRetry?: boolean;
  retryBlockedReason?: string | null;
  uncertainDelivery?: boolean;
  alreadyCompleted?: boolean;
  evidence: DiagnosticsOperationEvidence;
}

export interface DiagnosticsRecoveryAuditEntry {
  id: string;
  actorName: string;
  timestampIso: string;
  stepTitle: string;
  stepNumber: number;
  reason: string;
  outcome: string;
  status: "succeeded" | "blocked" | "failed";
}

export interface DiagnosticsPrimaryDiagnosis {
  title: string;
  explanation: string;
  correctiveLabel: string;
  correctiveHref: string;
  correctiveStationId?: string | null;
  canSafeRetry: boolean;
  retryBlockedReason?: string | null;
  retryStepNumber?: number | null;
  uncertainDelivery: boolean;
  requiresConfirmation: boolean;
  downstreamWarning?: string | null;
}

export interface DiagnosticsExecutionRecord {
  id: string;
  numericRunId?: number | null;
  displayNumber: string;
  recordKind: "live" | "simulation";
  stampLabel: "LIVE RUN" | "SIMULATION";
  automationId: number;
  automationName: string;
  workflowVersionLabel: string;
  isHistoricalVersionDifferent: boolean;
  triggerLabel: string;
  contactId?: number | null;
  contactName: string;
  assignedEmployee: string;
  crmModule: string;
  integrationProvider: string;
  startedAtIso: string;
  completedAtIso?: string | null;
  timeShortLabel: string;
  startedReadableLabel: string;
  durationLabel: string;
  status: Exclude<DiagnosticsDetailedStatus, "all">;
  primaryBucket: Exclude<DiagnosticsPrimaryFilter, "all">;
  pilotColor: DiagnosticsPilotColor;
  statusLabel: string;
  retryCount: number;
  operations: DiagnosticsOperationStep[];
  issueStepIndices: number[];
  primaryDiagnosis?: DiagnosticsPrimaryDiagnosis | null;
  recoveryAuditLog: DiagnosticsRecoveryAuditEntry[];
  /** Read-only historical workflow snapshot for Historical Execution Replay (Section 19) */
  historicalWorkflowGraph?: WorkshopWorkflowGraph | null;
  replayAvailability: "full" | "partial" | "unavailable";
  replayMissingNote?: string | null;
}

export interface DiagnosticsFilterCounts {
  all: number;
  completed: number;
  needsAttention: number;
  waiting: number;
}

export interface DiagnosticsConnectionHealthItem {
  id: string;
  name: string;
  category:
    | "email"
    | "sms"
    | "calendar"
    | "billing"
    | "storage"
    | "ai_cloud"
    | "ai_local"
    | "workers";
  status: "connected" | "disconnected" | "degraded" | "unverified";
  statusLabel: string;
  lastVerifiedAt: string | null;
  affectedAutomationCount: number;
  affectedAutomations: Array<{ id: number; name: string }>;
  affectedOperationsCount: number;
  problemSummary: string;
  correctiveLabel: string;
  correctiveHref: string;
}

export interface DiagnosticsEarlyWarning {
  id: string;
  severity: "error" | "warning";
  title: string;
  detail: string;
  affectedRunIds: string[];
  affectedAutomationId?: number | null;
  correctiveLabel: string;
  correctiveHref: string;
}

export interface DiagnosticsControlRoomSnapshot {
  companyName: string;
  timezone: string;
  mode: DiagnosticsRecordMode;
  dateRange: DiagnosticsDateRange;
  counts: DiagnosticsFilterCounts;
  totalMatching: number;
  page: number;
  pageSize: number;
  totalPages: number;
  executions: DiagnosticsExecutionRecord[];
  earlyWarnings: DiagnosticsEarlyWarning[];
  canEdit: boolean;
}

export interface CroftyDiagnosticAnswer {
  question: string;
  headline: string;
  confirmedCauses: string[];
  possibleCauses: string[];
  whatWasSupposedToHappen: string;
  whatClientReceived: string;
  howToFix: string[];
  safeRetryAssessment: string;
  preventionRecommendations: string[];
  otherAffectedAutomations: Array<{ id: number; name: string }>;
  deterministicMode: true;
  aiPolicyRespected: string;
}
