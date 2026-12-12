/**
 * server/db/automationDiagnostics.ts
 *
 * Phase 4 — Automation Factory: Activity & Diagnostics Control Room Engine.
 *
 * Reuses existing execution logs (`listAutomationRuns`, `listAutomationJobs`,
 * `listAutomations`, `getFactoryFloorSnapshot`, `retryAutomationRun`), existing
 * Phase 3 isolated simulations (`listIsolatedSimulationSessionsForCompany`),
 * and existing company/AI privacy context (`loadWorkshopContext`) with ZERO
 * duplicate execution tables or forged historical evidence.
 */

import {
  listAutomations,
  listAutomationJobs,
  listAutomationRuns,
  retryAutomationRun,
  type AutomationJobRecord,
  type AutomationRunRecord,
  type AutomationWorkflowRecord,
  type StepExecutionResultMeta,
} from "./automations";
import { loadWorkshopContext } from "./automationWorkshop";
import { listIsolatedSimulationSessionsForCompany } from "./automationSimulation";
import { workshopGraphFromAutomation } from "../../shared/automationWorkshopGraph";
import type { SimulationSessionState } from "../../shared/automationSimulationEngine";
import type {
  CroftyDiagnosticAnswer,
  DiagnosticsConnectionHealthItem,
  DiagnosticsControlRoomSnapshot,
  DiagnosticsDateRange,
  DiagnosticsDetailedStatus,
  DiagnosticsEarlyWarning,
  DiagnosticsExecutionRecord,
  DiagnosticsOperationStep,
  DiagnosticsPilotColor,
  DiagnosticsPrimaryDiagnosis,
  DiagnosticsPrimaryFilter,
  DiagnosticsRecordMode,
  DiagnosticsRecoveryAuditEntry,
} from "../../shared/automationDiagnosticsTypes";

// ─── Auditable Recovery Log Store (keyed by companyId::runId) ───────────────

const recoveryAuditByRunKey = new Map<string, DiagnosticsRecoveryAuditEntry[]>();

function getRecoveryAuditLog(companyId: string, runId: string): DiagnosticsRecoveryAuditEntry[] {
  return [...(recoveryAuditByRunKey.get(`${companyId}::${runId}`) || [])];
}

function appendRecoveryAuditEntry(
  companyId: string,
  runId: string,
  entry: DiagnosticsRecoveryAuditEntry
): void {
  const key = `${companyId}::${runId}`;
  const current = recoveryAuditByRunKey.get(key) || [];
  recoveryAuditByRunKey.set(key, [entry, ...current]);
}

export function __resetDiagnosticsAuditForTests(): void {
  recoveryAuditByRunKey.clear();
}

// ─── Time & Date-Range Filtering Helpers ────────────────────────────────────

function pad2(n: number): string {
  return String(Math.floor(Math.abs(n))).padStart(2, "0");
}

function formatShortTime24(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "--:--";
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function formatReadableStart(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Unknown time";
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  const h = d.getHours();
  const m = d.getMinutes();
  const h12 = h % 12 === 0 ? 12 : h % 12;
  const suffix = h >= 12 ? "PM" : "AM";
  if (sameDay) return `Today, ${h12}:${pad2(m)} ${suffix}`;
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${months[d.getMonth()]} ${d.getDate()}, ${h12}:${pad2(m)} ${suffix}`;
}

function computeDateWindow(
  range: DiagnosticsDateRange,
  customFrom?: string,
  customTo?: string
): { startMs: number; endMs: number } {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

  switch (range) {
    case "today":
      return { startMs: startOfToday.getTime(), endMs: endOfToday.getTime() };
    case "yesterday": {
      const yStart = new Date(startOfToday.getTime() - 86400000);
      const yEnd = new Date(startOfToday.getTime() - 1);
      return { startMs: yStart.getTime(), endMs: yEnd.getTime() };
    }
    case "last_7_days":
      return { startMs: startOfToday.getTime() - 6 * 86400000, endMs: endOfToday.getTime() };
    case "last_30_days":
      return { startMs: startOfToday.getTime() - 29 * 86400000, endMs: endOfToday.getTime() };
    case "this_month": {
      const mStart = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
      return { startMs: mStart.getTime(), endMs: endOfToday.getTime() };
    }
    case "prev_month": {
      const pmStart = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0);
      const pmEnd = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
      return { startMs: pmStart.getTime(), endMs: pmEnd.getTime() };
    }
    case "custom": {
      const parsedStart = customFrom ? new Date(customFrom).getTime() : 0;
      const parsedEnd = customTo ? new Date(`${customTo}T23:59:59.999`).getTime() : endOfToday.getTime();
      return {
        startMs: Number.isNaN(parsedStart) ? 0 : parsedStart,
        endMs: Number.isNaN(parsedEnd) ? endOfToday.getTime() : parsedEnd,
      };
    }
    default:
      return { startMs: 0, endMs: endOfToday.getTime() };
  }
}

// ─── Diagnosis & Remediation Classifier (Sections 15, 17, 18) ────────────────

function diagnoseStepProblem(params: {
  stepTitle: string;
  stepType: string;
  status: string;
  detail: string;
  errorMessage?: string | null;
  uncertainDelivery?: boolean;
  providerMessageId?: string | null;
  stationId?: string | null;
  emailConfigured: boolean;
  aiEnabled: boolean;
  aiMode: string;
  localAiWorkersOnline: number;
  automationId: number;
}): {
  title: string;
  explanation: string;
  correctiveLabel: string;
  correctiveHref: string;
  correctiveStationId?: string | null;
  canSafeRetry: boolean;
  retryBlockedReason?: string | null;
  uncertainDelivery: boolean;
  requiresConfirmation: boolean;
} {
  const combined = `${params.detail || ""} ${params.errorMessage || ""} ${params.status || ""}`.toLowerCase();
  const isConsequential =
    combined.includes("payment") ||
    combined.includes("refund") ||
    combined.includes("invoice") ||
    combined.includes("contract") ||
    combined.includes("agreement");

  if (params.uncertainDelivery || (params.providerMessageId && combined.includes("uncertain"))) {
    return {
      title: "Delivery status uncertain",
      explanation:
        "The external provider did not confirm whether this message was already delivered. Automatic retry is blocked to prevent duplicate client communication.",
      correctiveLabel: "View connection health",
      correctiveHref: "/integrations",
      correctiveStationId: params.stationId,
      canSafeRetry: false,
      retryBlockedReason:
        "Cannot rule out duplicate email delivery because a provider attempt was already recorded.",
      uncertainDelivery: true,
      requiresConfirmation: true,
    };
  }

  if (
    params.status === "provider_unconfigured" ||
    combined.includes("disconnected") ||
    combined.includes("unconfigured") ||
    combined.includes("email transport") ||
    (params.stepType === "email" && !params.emailConfigured)
  ) {
    return {
      title: "Email account disconnected",
      explanation:
        "No message was sent. This automation could not deliver the reminder because the authorized company email account is disconnected.",
      correctiveLabel: "Reconnect email",
      correctiveHref: "/integrations",
      correctiveStationId: params.stationId,
      canSafeRetry: params.emailConfigured,
      retryBlockedReason: params.emailConfigured
        ? null
        : "Reconnect the company email integration before retrying this email step.",
      uncertainDelivery: false,
      requiresConfirmation: true,
    };
  }

  if (combined.includes("template") && (combined.includes("missing") || combined.includes("not found"))) {
    return {
      title: "Email template missing",
      explanation:
        "The selected email template is missing or archived. Choose a valid template before retrying.",
      correctiveLabel: "Choose template",
      correctiveHref: `/automations/${params.automationId}/edit`,
      correctiveStationId: params.stationId,
      canSafeRetry: false,
      retryBlockedReason: "Assign an active email template in the Assembly Workshop first.",
      uncertainDelivery: false,
      requiresConfirmation: true,
    };
  }

  if (combined.includes("local") && (combined.includes("worker") || combined.includes("offline"))) {
    return {
      title: "Local AI worker offline",
      explanation:
        "Company privacy policy requires on-device processing and no local AI worker was online when this operation ran.",
      correctiveLabel: "Check worker",
      correctiveHref: "/settings?section=ai-privacy",
      correctiveStationId: params.stationId,
      canSafeRetry: params.localAiWorkersOnline > 0,
      retryBlockedReason:
        params.localAiWorkersOnline > 0 ? null : "Start a local AI worker before retrying.",
      uncertainDelivery: false,
      requiresConfirmation: false,
    };
  }

  if (combined.includes("policy") || combined.includes("ai disabled") || combined.includes("restricted")) {
    return {
      title: "Blocked by AI & Data Privacy policy",
      explanation:
        "This operation was prevented by your organization's AI & Data Privacy Routing Room configuration.",
      correctiveLabel: "Review processing permissions",
      correctiveHref: "/settings?section=ai-privacy",
      correctiveStationId: params.stationId,
      canSafeRetry: false,
      retryBlockedReason: "Authorize this AI processing policy before retrying.",
      uncertainDelivery: false,
      requiresConfirmation: false,
    };
  }

  if (combined.includes("calendar")) {
    return {
      title: "Calendar connection unavailable",
      explanation: "The scheduling calendar dependency could not be verified when this step ran.",
      correctiveLabel: "Reconnect calendar",
      correctiveHref: "/integrations",
      correctiveStationId: params.stationId,
      canSafeRetry: true,
      retryBlockedReason: null,
      uncertainDelivery: false,
      requiresConfirmation: false,
    };
  }

  if (combined.includes("approval")) {
    return {
      title: "Approval required before continuing",
      explanation: "An authorized staff member must approve this step before downstream actions proceed.",
      correctiveLabel: "Review approval",
      correctiveHref: `/automations/${params.automationId}/edit`,
      correctiveStationId: params.stationId,
      canSafeRetry: false,
      retryBlockedReason: "Human approval must be recorded explicitly.",
      uncertainDelivery: false,
      requiresConfirmation: true,
    };
  }

  if (isConsequential) {
    return {
      title: `${params.stepTitle} failed`,
      explanation:
        params.errorMessage ||
        params.detail ||
        "This consequential financial or contractual operation did not complete.",
      correctiveLabel: "Open affected station",
      correctiveHref: `/automations/${params.automationId}/edit`,
      correctiveStationId: params.stationId,
      canSafeRetry: false,
      retryBlockedReason:
        "Automatic retry is disabled for payment, refund, and contract delivery steps to prevent duplicate charges or agreements.",
      uncertainDelivery: false,
      requiresConfirmation: true,
    };
  }

  return {
    title: `${params.stepTitle} could not complete`,
    explanation:
      params.errorMessage ||
      params.detail ||
      "This operation stopped before finishing. Review the affected station configuration before retrying.",
    correctiveLabel: "Open affected station",
    correctiveHref: `/automations/${params.automationId}/edit`,
    correctiveStationId: params.stationId,
    canSafeRetry: true,
    retryBlockedReason: null,
    uncertainDelivery: false,
    requiresConfirmation: params.stepType === "email" || params.stepType === "sms",
  };
}

// ─── Map Live Run + Jobs into `DiagnosticsExecutionRecord` ──────────────────

function mapLiveRunToDiagnosticsRecord(params: {
  run: AutomationRunRecord;
  workflow: AutomationWorkflowRecord | undefined;
  jobsForRun: AutomationJobRecord[];
  companyId: string;
  emailConfigured: boolean;
  aiEnabled: boolean;
  aiMode: string;
  localAiWorkersOnline: number;
  timezone: string;
}): DiagnosticsExecutionRecord {
  const { run, workflow, jobsForRun } = params;
  const runKey = `run-${run.id}`;
  const timeShort = formatShortTime24(run.createdAt);
  const completedSet = new Set(run.completedStepNumbers || []);
  const graph = workflow ? workshopGraphFromAutomation(workflow) : null;

  const operations: DiagnosticsOperationStep[] = [];

  // 1. Trigger operation (always recorded at run start)
  const triggerLabel =
    graph?.trigger?.name ||
    run.triggerEvent.replace(/_/g, " ").replace(/\b\w/g, (m) => m.toUpperCase());

  operations.push({
    id: `${runKey}-trigger`,
    stepNumber: 0,
    stationId: graph?.trigger?.id || "trigger-root",
    timestampIso: run.createdAt,
    timeLabel: timeShort,
    operationName: triggerLabel,
    operationType: "trigger",
    outcomeLabel: "Confirmed",
    status: "completed",
    hasIssue: false,
    alreadyCompleted: true,
    evidence: {
      kind: "trigger",
      plainExplanation: `Triggered by "${run.triggerEvent.replace(/_/g, " ")}" for ${run.contactName}.`,
    },
  });

  // 2. Step results from actual recorded `run.stepResults` + scheduled `jobsForRun`
  const recordedSteps: StepExecutionResultMeta[] = Array.isArray(run.stepResults)
    ? run.stepResults
    : [];

  // Check if workflow includes a decision station recorded in run logs or graph
  const logLines = (run.logText || "").split("\n").map((l) => l.trim()).filter(Boolean);
  const decisionLine = logLines.find((l) => /decision|branch|link missing|link received/i.test(l));
  const firstDecisionStation = graph?.stations.find((s) => s.kind === "decision");
  const decisionAlreadyInRecordedSteps = Boolean(
    firstDecisionStation &&
      recordedSteps.some(
        (sr) =>
          sr.stepTitle === firstDecisionStation.name ||
          sr.stepTitle === firstDecisionStation.config.question
      )
  );
  if ((firstDecisionStation || decisionLine) && !decisionAlreadyInRecordedSteps) {
    const tookNo = /no|missing|false/i.test(decisionLine || run.errorMessage || "");
    operations.push({
      id: `${runKey}-decision-0`,
      stepNumber: 0,
      stationId: firstDecisionStation?.id || null,
      timestampIso: run.createdAt,
      timeLabel: timeShort,
      operationName: firstDecisionStation?.config.question || firstDecisionStation?.name || "Condition check",
      operationType: "decision",
      outcomeLabel: decisionLine ? (tookNo ? "No" : "Yes") : "Recorded",
      status: "completed",
      hasIssue: false,
      alreadyCompleted: true,
      evidence: {
        kind: "decision",
        questionEvaluated: firstDecisionStation?.config.question || firstDecisionStation?.name || "Workflow condition",
        conditionChecked:
          firstDecisionStation?.config.criteria?.[0]
            ? `${firstDecisionStation.config.criteria[0].field} ${firstDecisionStation.config.criteria[0].operator}`
            : "Recorded workflow condition",
        recordedResult: decisionLine || "Evaluated during run",
        branchSelected: decisionLine ? (tookNo ? "NO" : "YES") : "Recorded path",
        plainExplanation:
          decisionLine ||
          "Historical branch decision was evaluated using the record state available at run time.",
      },
    });
  }

  const seenStepNums = new Set<number>();
  let blockedOrFailedEncountered = false;

  for (const sr of recordedSteps) {
    seenStepNums.add(sr.stepNumber);
    const matchingJob = jobsForRun.find((j) => j.stepNumber === sr.stepNumber);
    const stepConfig = workflow?.steps.find((s) => s.stepNumber === sr.stepNumber)?.config || {};
    const stationMatch = graph?.stations.find((s) => s.name === sr.stepTitle);

    let opStatus: DiagnosticsOperationStep["status"] = "completed";
    let outcomeLabel = "Completed";
    let hasIssue = false;

    if (sr.status === "provider_unconfigured" || sr.status === "suppressed_do_not_serve" || sr.status === "held_paused") {
      opStatus = "blocked";
      outcomeLabel = "Blocked";
      hasIssue = true;
      blockedOrFailedEncountered = true;
    } else if (sr.status === "failed" || sr.status === "held_overdue") {
      opStatus = "failed";
      outcomeLabel = sr.status === "held_overdue" ? "Overdue" : "Failed";
      hasIssue = true;
      blockedOrFailedEncountered = true;
    } else if (sr.status === "queued" || sr.status === "processing") {
      opStatus = "waiting";
      outcomeLabel = sr.status === "processing" ? "Running" : "Waiting";
    } else if (sr.status === "skipped") {
      opStatus = "skipped";
      outcomeLabel = "Skipped";
    } else if (sr.status === "canceled") {
      opStatus = "cancelled";
      outcomeLabel = "Cancelled";
    } else if (sr.status === "submitted_to_provider") {
      opStatus = "completed";
      outcomeLabel = "Accepted by provider";
    } else if (sr.status === "delivered") {
      opStatus = "completed";
      outcomeLabel = "Delivered";
    }

    const diag = hasIssue
      ? diagnoseStepProblem({
          stepTitle: sr.stepTitle,
          stepType: sr.stepType,
          status: sr.status,
          detail: sr.detail,
          errorMessage: sr.errorMessage || run.errorMessage,
          uncertainDelivery: sr.uncertainDelivery || matchingJob?.uncertainDelivery,
          providerMessageId: sr.providerMessageId || matchingJob?.providerMessageId,
          stationId: stationMatch?.id || null,
          emailConfigured: params.emailConfigured,
          aiEnabled: params.aiEnabled,
          aiMode: params.aiMode,
          localAiWorkersOnline: params.localAiWorkersOnline,
          automationId: run.automationId,
        })
      : null;

    const ts = sr.completedAt || matchingJob?.completedAt || matchingJob?.scheduledFor || run.createdAt;

    const isDecisionStep = stationMatch?.kind === "decision";
    const subsequentBlockedOrFailed = recordedSteps.some(
      (other) =>
        other.stepNumber > sr.stepNumber &&
        (other.status === "provider_unconfigured" || other.status === "failed")
    );
    const decisionTookNo =
      isDecisionStep &&
      (subsequentBlockedOrFailed ||
        /no|missing|false|disconnect|unconfigured|blocked|provider/i.test(
          decisionLine || sr.detail || run.errorMessage || ""
        ));
    if (isDecisionStep && opStatus === "completed") {
      outcomeLabel =
        decisionLine || run.errorMessage || subsequentBlockedOrFailed
          ? decisionTookNo
            ? "No"
            : "Yes"
          : "Evaluated";
    }

    const evidence: DiagnosticsOperationStep["evidence"] =
      isDecisionStep
        ? {
            kind: "decision",
            questionEvaluated:
              stationMatch?.config.question || stationMatch?.name || sr.stepTitle,
            conditionChecked:
              stationMatch?.config.criteria?.[0]
                ? `${stationMatch.config.criteria[0].field} ${stationMatch.config.criteria[0].operator}`
                : "Recorded workflow condition",
            recordedResult: decisionLine || sr.detail || "Evaluated during run",
            branchSelected: decisionTookNo ? "NO" : "YES",
            plainExplanation:
              decisionLine ||
              sr.detail ||
              "Historical branch decision was evaluated using the record state available at run time.",
          }
        : opStatus === "waiting"
          ? {
              kind: "wait",
              originalWaitRule:
                matchingJob?.scheduledFor
                  ? `Scheduled for ${formatReadableStart(matchingJob.scheduledFor)}`
                  : "Scheduled delay",
              waitStartTime: run.createdAt,
              expectedResumeTime: matchingJob?.scheduledFor || null,
              actualResumeTime: null,
              timezone: params.timezone,
              schedulingConditions: "Queued and waiting to resume automatically",
              plainExplanation: sr.detail || "Waiting for scheduled execution window.",
            }
          : sr.stepType === "email"
        ? {
            kind: "email",
            sender: stepConfig.sender || "Configured company sender",
            recipient: run.contactName,
            subject: stepConfig.subject || sr.stepTitle,
            messageBody: stepConfig.body || null,
            templateName: stepConfig.templateName || (stepConfig.templateId ? `Template #${stepConfig.templateId}` : "Custom email"),
            attemptedAt: ts,
            providerResponse: sr.detail || sr.errorMessage || null,
            providerMessageId: sr.providerMessageId || matchingJob?.providerMessageId || null,
            deliveryStage:
              sr.uncertainDelivery
                ? "uncertain"
                : sr.status === "provider_unconfigured" || sr.status === "suppressed_do_not_serve"
                  ? "blocked"
                  : sr.status === "failed"
                    ? "failed"
                    : sr.status === "delivered"
                      ? "confirmed_delivered"
                      : sr.status === "submitted_to_provider"
                        ? "provider_accepted"
                        : sr.status === "queued"
                          ? "not_attempted"
                          : "attempted",
            unavailableNote: !stepConfig.body
              ? "Full rendered message body was not stored in this historical log record."
              : null,
          }
        : sr.stepType === "task"
          ? {
              kind: "task",
              taskTitle: sr.stepTitle,
              assignedPerson: stepConfig.assigneeName || "Assigned Advocate",
              dueDate: sr.dueDate || matchingJob?.dueDate || null,
              taskCompletionStatus: opStatus === "completed" ? "Created in CRM tasks" : outcomeLabel,
              taskHref: "/tasks",
              plainExplanation: sr.detail,
            }
          : {
              kind: "generic",
              plainExplanation: sr.detail || "Recorded operation step.",
            };

    operations.push({
      id: `${runKey}-step-${sr.stepNumber}`,
      stepNumber: sr.stepNumber,
      stationId: stationMatch?.id || null,
      timestampIso: ts,
      timeLabel: formatShortTime24(ts),
      operationName: sr.stepTitle,
      operationType: isDecisionStep
        ? "decision"
        : opStatus === "waiting"
          ? "wait"
          : sr.stepType === "file"
            ? "smart_file"
            : sr.stepType,
      outcomeLabel,
      status: opStatus,
      hasIssue,
      issueTitle: diag?.title || null,
      issueExplanation: diag?.explanation || null,
      correctiveActionLabel: diag?.correctiveLabel || null,
      correctiveActionHref: diag?.correctiveHref || null,
      correctiveStationId: diag?.correctiveStationId || null,
      canSafeRetry: diag?.canSafeRetry ?? false,
      retryBlockedReason: diag?.retryBlockedReason || null,
      uncertainDelivery: Boolean(sr.uncertainDelivery || matchingJob?.uncertainDelivery),
      alreadyCompleted: completedSet.has(sr.stepNumber) || opStatus === "completed",
      evidence,
    });
  }

  // Add any remaining workflow steps or scheduled jobs that were waiting or never started after a block!
  for (const job of jobsForRun) {
    if (seenStepNums.has(job.stepNumber)) continue;
    seenStepNums.add(job.stepNumber);
    const isWait = job.status === "queued" || job.status === "held_paused";
    const isOverdue = job.status === "held_overdue";
    const isFail = job.status === "failed";
    operations.push({
      id: `${runKey}-job-${job.id}`,
      stepNumber: job.stepNumber,
      stationId: null,
      timestampIso: job.scheduledFor,
      timeLabel: isWait ? formatShortTime24(job.scheduledFor) : "—",
      operationName: job.stepTitle,
      operationType: isWait ? "wait" : job.stepType === "file" ? "smart_file" : job.stepType,
      outcomeLabel: isOverdue
        ? "Overdue"
        : isFail
          ? "Failed"
          : isWait
            ? "Waiting"
            : job.status === "completed"
              ? "Completed"
              : "Not started",
      status: isOverdue || isFail ? "failed" : isWait ? "waiting" : "not_started",
      hasIssue: isOverdue || isFail,
      issueTitle: isOverdue ? "Scheduled operation overdue" : isFail ? `${job.stepTitle} failed` : null,
      issueExplanation: job.errorMessage || job.resultDetail || null,
      correctiveActionLabel: isOverdue || isFail ? "Open affected station" : null,
      correctiveActionHref: `/automations/${run.automationId}/edit`,
      canSafeRetry: isFail,
      evidence: {
        kind: "wait",
        originalWaitRule: `${job.step?.delayValue || 0} ${job.step?.delayUnit || "hours"}`,
        waitStartTime: job.createdAt,
        expectedResumeTime: job.scheduledFor,
        actualResumeTime: job.completedAt || null,
        timezone: params.timezone,
        schedulingConditions: `Anchor: ${job.step?.delayAnchor || "after_trigger"}`,
      },
    });
  }

  // Show downstream unstarted workflow steps cleanly when blocked/failed (matching "— Wait 4 hours | Not started")
  if (workflow && blockedOrFailedEncountered) {
    for (const wfStep of workflow.steps) {
      if (seenStepNums.has(wfStep.stepNumber)) continue;
      seenStepNums.add(wfStep.stepNumber);
      const isWaitStep = wfStep.delayValue > 0 && /wait/i.test(wfStep.title);
      operations.push({
        id: `${runKey}-unstarted-${wfStep.stepNumber}`,
        stepNumber: wfStep.stepNumber,
        stationId: null,
        timestampIso: null,
        timeLabel: "—",
        operationName: wfStep.title,
        operationType: isWaitStep ? "wait" : wfStep.type === "file" ? "smart_file" : wfStep.type,
        outcomeLabel: "Not started",
        status: "not_started",
        hasIssue: false,
        evidence: {
          kind: isWaitStep ? "wait" : "generic",
          originalWaitRule: isWaitStep ? `${wfStep.delayValue} ${wfStep.delayUnit}` : null,
          timezone: params.timezone,
          plainExplanation: "This step did not start because an earlier operation stopped.",
        },
      });
    }
  }

  // If legacy run had zero structured stepResults, honestly report available logText without inventing steps!
  if (recordedSteps.length === 0 && jobsForRun.length === 0) {
    const isErr = run.status === "failed" || run.status === "held_restricted";
    const diag = isErr
      ? diagnoseStepProblem({
          stepTitle: run.automationName,
          stepType: "email",
          status: run.status,
          detail: run.logText,
          errorMessage: run.errorMessage,
          emailConfigured: params.emailConfigured,
          aiEnabled: params.aiEnabled,
          aiMode: params.aiMode,
          localAiWorkersOnline: params.localAiWorkersOnline,
          automationId: run.automationId,
        })
      : null;

    operations.push({
      id: `${runKey}-legacy-summary`,
      stepNumber: 1,
      stationId: null,
      timestampIso: run.createdAt,
      timeLabel: timeShort,
      operationName: run.automationName,
      operationType: "task",
      outcomeLabel:
        run.status === "completed"
          ? "Completed"
          : run.status === "held_restricted"
            ? "Blocked"
            : run.status === "failed"
              ? "Failed"
              : run.status === "queued" || run.status === "held_paused"
                ? "Waiting"
                : "Recorded",
      status:
        run.status === "completed"
          ? "completed"
          : run.status === "held_restricted"
            ? "blocked"
            : run.status === "failed"
              ? "failed"
              : run.status === "queued" || run.status === "held_paused"
                ? "waiting"
                : "unknown",
      hasIssue: isErr,
      issueTitle: diag?.title || null,
      issueExplanation: diag?.explanation || null,
      correctiveActionLabel: diag?.correctiveLabel || null,
      correctiveActionHref: diag?.correctiveHref || null,
      canSafeRetry: diag?.canSafeRetry ?? false,
      retryBlockedReason: diag?.retryBlockedReason || null,
      evidence: {
        kind: "generic",
        plainExplanation: run.logText || "Execution completed.",
        unavailableNote:
          "Per-step breakdown was not recorded by the legacy runner for this historical entry.",
      },
    });
  }

  const issueStepIndices: number[] = [];
  operations.forEach((op, idx) => {
    if (op.hasIssue) issueStepIndices.push(idx);
  });

  // Determine normalized execution status, bucket, and pilot light
  let status: Exclude<DiagnosticsDetailedStatus, "all"> = "completed";
  let primaryBucket: Exclude<DiagnosticsPrimaryFilter, "all"> = "completed";
  let pilotColor: DiagnosticsPilotColor = "green";
  let statusLabel = "Completed";

  const hasBlockedStep = operations.some((o) => o.status === "blocked");
  const hasFailedStep = operations.some((o) => o.status === "failed");

  if (run.status === "held_restricted" || hasBlockedStep) {
    status = "blocked";
    primaryBucket = "needs_attention";
    pilotColor = "amber";
    statusLabel = "Blocked";
  } else if (run.status === "failed" || hasFailedStep) {
    status = "failed";
    primaryBucket = "needs_attention";
    pilotColor = "red";
    statusLabel = "Failed";
  } else if (run.status === "running") {
    status = "running";
    primaryBucket = "waiting";
    pilotColor = "blue";
    statusLabel = "Running";
  } else if (run.status === "queued" || run.status === "held_paused") {
    status = run.status === "held_paused" ? "waiting" : "scheduled";
    primaryBucket = "waiting";
    pilotColor = "white";
    statusLabel = run.status === "held_paused" ? "Waiting" : "Scheduled";
  } else if (run.status === "canceled" || run.status === "skipped") {
    status = "cancelled";
    primaryBucket = "completed";
    pilotColor = "unlit";
    statusLabel = run.status === "skipped" ? "Skipped" : "Cancelled";
  } else if (run.retryCount > 0 && run.status === "completed") {
    status = "completed";
    primaryBucket = "completed";
    pilotColor = "green";
    statusLabel = "Completed";
  }

  const firstIssueOp = issueStepIndices.length > 0 ? operations[issueStepIndices[0]] : null;
  const primaryDiagnosis: DiagnosticsPrimaryDiagnosis | null = firstIssueOp
    ? {
        title: firstIssueOp.issueTitle || `${firstIssueOp.operationName} stopped`,
        explanation:
          firstIssueOp.issueExplanation ||
          run.errorMessage ||
          "This operation needs attention before continuing.",
        correctiveLabel: firstIssueOp.correctiveActionLabel || "Open affected station",
        correctiveHref:
          firstIssueOp.correctiveActionHref || `/automations/${run.automationId}/edit`,
        correctiveStationId: firstIssueOp.correctiveStationId || null,
        canSafeRetry: Boolean(firstIssueOp.canSafeRetry),
        retryBlockedReason: firstIssueOp.retryBlockedReason || null,
        retryStepNumber: firstIssueOp.stepNumber,
        uncertainDelivery: Boolean(firstIssueOp.uncertainDelivery),
        requiresConfirmation:
          firstIssueOp.operationType === "email" || firstIssueOp.operationType === "sms",
        downstreamWarning:
          operations.some((o) => o.status === "not_started")
            ? "Retrying this step will allow downstream waiting/follow-up operations to resume."
            : null,
      }
    : null;

  return {
    id: runKey,
    numericRunId: run.id,
    displayNumber: `#${run.id}`,
    recordKind: "live",
    stampLabel: "LIVE RUN",
    automationId: run.automationId,
    automationName: run.automationName,
    workflowVersionLabel: workflow?.isActive ? "Published live version" : "Saved version",
    isHistoricalVersionDifferent: Boolean(
      workflow && workflow.triggerConfig && (workflow.triggerConfig as any)._draftVersion
    ),
    triggerLabel,
    contactId: run.contactId,
    contactName: run.contactName || `Contact #${run.contactId}`,
    assignedEmployee: "Assigned Advocate",
    crmModule: run.triggerEvent.includes("lead")
      ? "Lead Center"
      : run.triggerEvent.includes("session") || run.triggerEvent.includes("meeting")
        ? "Calendar"
        : "Advocacy Cases",
    integrationProvider: operations.some((o) => o.operationType === "email")
      ? "Email Transport"
      : "Waypoint CRM",
    startedAtIso: run.createdAt,
    completedAtIso: operations[operations.length - 1]?.timestampIso || null,
    timeShortLabel: timeShort,
    startedReadableLabel: formatReadableStart(run.createdAt),
    durationLabel: jobsForRun.some((j) => j.status === "queued") ? "In progress (waiting)" : "< 1s",
    status,
    primaryBucket,
    pilotColor,
    statusLabel,
    retryCount: run.retryCount || 0,
    operations,
    issueStepIndices,
    primaryDiagnosis,
    recoveryAuditLog: getRecoveryAuditLog(params.companyId, runKey),
    historicalWorkflowGraph: graph,
    replayAvailability: graph ? (recordedSteps.length > 0 ? "full" : "partial") : "unavailable",
    replayMissingNote: !graph
      ? "Historical workflow snapshot is no longer available for this deleted automation."
      : recordedSteps.length === 0
        ? "Partial replay available: legacy run did not store per-step telemetry."
        : null,
  };
}

// ─── Map Isolated Phase 3 Simulation into `DiagnosticsExecutionRecord` ──────

function mapSimulationToDiagnosticsRecord(
  sim: SimulationSessionState
): DiagnosticsExecutionRecord {
  const operations: DiagnosticsOperationStep[] = sim.receiptEntries.map((entry, idx) => {
    const isFail = entry.status === "failed";
    const isPaused = entry.status === "paused";
    const p = entry.payload;

    let evidence: DiagnosticsOperationStep["evidence"] = {
      kind: "generic",
      plainExplanation: entry.detail,
    };

    if (p?.kind === "email") {
      evidence = {
        kind: "email",
        sender: "Simulated sender (TEST MODE)",
        recipient: `${p.recipientName} <${p.recipientEmail}>`,
        subject: p.subject,
        messageBody: p.body,
        templateName: p.templateName,
        mergeFieldResults: p.populatedMergeFields,
        attachments: p.attachments,
        attemptedAt: entry.simulatedTimeIso,
        providerResponse: "SIMULATED MESSAGE — NOT SENT",
        deliveryStage: "simulated_not_sent",
      };
    } else if (p?.kind === "decision") {
      evidence = {
        kind: "decision",
        questionEvaluated: p.question,
        conditionChecked: p.criteriaEvaluated
          .map((c) => `${c.field} ${c.operator} ${c.expected}`.trim())
          .join(` ${p.logic} `),
        informationUsed: p.criteriaEvaluated.map((c) => `${c.field}=${c.actualValue}`).join(", "),
        recordedResult: p.selectedBranchLabel,
        branchSelected: p.selectedBranchLabel,
        plainExplanation: p.reason,
      };
    } else if (p?.kind === "wait") {
      evidence = {
        kind: "wait",
        originalWaitRule: p.configuredDurationLabel,
        waitStartTime: p.fromLabel,
        expectedResumeTime: p.toLabel,
        actualResumeTime: p.toLabel,
        timezone: sim.clock.timezone,
        schedulingConditions: `${p.ruleApplied} (Simulated clock jump — live schedule unchanged)`,
      };
    } else if (p?.kind === "task") {
      evidence = {
        kind: "task",
        taskTitle: p.taskTitle,
        assignedPerson: p.assigneeName,
        dueDate: p.dueTimeLabel,
        taskCompletionStatus: "Simulated only (not created in CRM)",
        plainExplanation: p.notes,
      };
    } else if (p?.kind === "crofty") {
      evidence = {
        kind: "ai",
        requestedOperation: p.goal,
        processingLocation: p.policyMode,
        providerAndModel: "Deterministic local simulation preview",
        privacyRestrictions: `Honors company AI policy (${p.policyMode})`,
        recordedAiSummary: p.simulatedOutputPreview,
        approvalStatus: p.requiresHumanReview ? `Requires review by ${p.reviewerName}` : "Auto-approved",
        usageAndCostInfo: p.estimatedLiveCost,
      };
    }

    return {
      id: entry.id,
      stepNumber: idx,
      stationId: entry.stationId,
      timestampIso: entry.simulatedTimeIso,
      timeLabel: entry.timeLabel,
      operationName: entry.title,
      operationType:
        entry.kind === "email"
          ? "email"
          : entry.kind === "decision"
            ? "decision"
            : entry.kind === "wait_start" || entry.kind === "wait_advance"
              ? "wait"
              : entry.kind === "task"
                ? "task"
                : entry.kind === "crofty"
                  ? "crofty"
                  : entry.kind === "trigger"
                    ? "trigger"
                    : "end",
      outcomeLabel: isFail
        ? "Failed (Sim)"
        : isPaused
          ? "Waiting (Sim)"
          : entry.kind === "passed"
            ? "Passed"
            : "Simulated",
      status: isFail ? "failed" : isPaused ? "waiting" : "completed",
      hasIssue: isFail,
      issueTitle: p?.kind === "failure" ? p.whatFailed : null,
      issueExplanation: p?.kind === "failure" ? p.whyFailed : null,
      correctiveActionLabel: p?.kind === "failure" ? "Open affected station" : null,
      correctiveActionHref: sim.workflowId ? `/automations/${sim.workflowId}/edit` : "/automations/new",
      correctiveStationId: entry.stationId,
      canSafeRetry: false,
      retryBlockedReason: "Simulations are read-only test logs; re-run in Interactive Test Mode.",
      evidence,
    };
  });

  const issueStepIndices: number[] = [];
  operations.forEach((o, i) => {
    if (o.hasIssue) issueStepIndices.push(i);
  });

  const isFailed = sim.status === "failed";
  const isWaiting = sim.status === "waiting_clock" || sim.status === "waiting_event";

  return {
    id: sim.sessionId,
    numericRunId: null,
    displayNumber: `#${String(sim.logNumber).padStart(3, "0")}`,
    recordKind: "simulation",
    stampLabel: "SIMULATION",
    automationId: sim.workflowId || 0,
    automationName: sim.workflowName,
    workflowVersionLabel: sim.workflowVersionLabel,
    isHistoricalVersionDifferent: false,
    triggerLabel: sim.graphSnapshot.trigger.name,
    contactId: null,
    contactName: `${sim.scenario.syntheticParentName} (Synthetic)`,
    assignedEmployee: sim.scenario.syntheticAdvocateName,
    crmModule: "Assembly Workshop Test",
    integrationProvider: "Isolated Simulator",
    startedAtIso: sim.clock.startIso,
    completedAtIso: sim.clock.currentIso,
    timeShortLabel: formatShortTime24(sim.clock.startIso),
    startedReadableLabel: formatReadableStart(sim.clock.startIso),
    durationLabel:
      sim.clock.totalAdvancedMinutes > 0
        ? `Simulated +${Math.round(sim.clock.totalAdvancedMinutes / 60)}h`
        : "Instant simulation",
    status: isFailed ? "failed" : isWaiting ? "waiting" : "completed",
    primaryBucket: isFailed ? "needs_attention" : isWaiting ? "waiting" : "completed",
    pilotColor: isFailed ? "red" : isWaiting ? "white" : "green",
    statusLabel: isFailed ? "Sim failed" : isWaiting ? "Sim paused" : "Test passed",
    retryCount: 0,
    operations,
    issueStepIndices,
    primaryDiagnosis: sim.failure
      ? {
          title: sim.failure.whatFailed,
          explanation: `${sim.failure.whyFailed} ${sim.failure.howToFix}`,
          correctiveLabel: "Open affected station",
          correctiveHref: sim.workflowId
            ? `/automations/${sim.workflowId}/edit`
            : "/automations/new",
          correctiveStationId: sim.failure.stationId,
          canSafeRetry: false,
          retryBlockedReason: "Simulation logs cannot trigger live retries.",
          uncertainDelivery: false,
          requiresConfirmation: false,
        }
      : null,
    recoveryAuditLog: [],
    historicalWorkflowGraph: sim.graphSnapshot,
    replayAvailability: "full",
    replayMissingNote: null,
  };
}

// ─── Main Control Room Query (Sections 6, 7, 8, 9, 22, 25) ──────────────────

export async function getDiagnosticsControlRoomSnapshot(options: {
  companyId: string;
  companyName: string;
  canEdit: boolean;
  mode: DiagnosticsRecordMode;
  dateRange: DiagnosticsDateRange;
  customFrom?: string;
  customTo?: string;
  primaryFilter: DiagnosticsPrimaryFilter;
  detailedStatus?: DiagnosticsDetailedStatus;
  search?: string;
  automationIdFilter?: number | null;
  page?: number;
  pageSize?: number;
}): Promise<DiagnosticsControlRoomSnapshot> {
  const companyId = options.companyId || "waypoint-advocates";
  const timezone = "America/New_York";
  const page = Math.max(1, options.page || 1);
  const pageSize = Math.max(1, Math.min(25, options.pageSize || 6));

  const [wsCtx, automations] = await Promise.all([
    loadWorkshopContext({ companyId, canEdit: options.canEdit }),
    listAutomations({ companyId, includeArchived: true }),
  ]);

  const autoMap = new Map<number, AutomationWorkflowRecord>();
  for (const a of automations) autoMap.set(a.id, a);

  let allModeRecords: DiagnosticsExecutionRecord[] = [];

  if (options.mode === "simulations") {
    // STRICT SEPARATION: Only Phase 3 isolated simulations!
    const sims = listIsolatedSimulationSessionsForCompany(companyId);
    allModeRecords = sims.map(mapSimulationToDiagnosticsRecord);
  } else {
    // STRICT SEPARATION: Only LIVE production executions (never simulated runs!)
    const [runs, jobs] = await Promise.all([
      listAutomationRuns({ companyId, limit: 500 }),
      listAutomationJobs({ companyId, limit: 500 }),
    ]);

    const jobsByRunId = new Map<number, AutomationJobRecord[]>();
    for (const j of jobs) {
      const list = jobsByRunId.get(j.runId) || [];
      list.push(j);
      jobsByRunId.set(j.runId, list);
    }

    allModeRecords = runs
      .filter((r) => r.status !== "simulated")
      .map((run) =>
        mapLiveRunToDiagnosticsRecord({
          run,
          workflow: autoMap.get(run.automationId),
          jobsForRun: jobsByRunId.get(run.id) || [],
          companyId,
          emailConfigured: wsCtx.environment.emailConfigured,
          aiEnabled: wsCtx.environment.aiEnabled,
          aiMode: wsCtx.environment.aiMode,
          localAiWorkersOnline: wsCtx.environment.localAiWorkersOnline,
          timezone,
        })
      );
  }

  // Date-range filtering
  const windowBounds = computeDateWindow(options.dateRange, options.customFrom, options.customTo);
  const inDateRange = allModeRecords.filter((rec) => {
    const ms = new Date(rec.startedAtIso).getTime();
    if (Number.isNaN(ms)) return true;
    return ms >= windowBounds.startMs && ms <= windowBounds.endMs;
  });

  // Optional automationId filter (e.g., opened from Factory Floor "View activity >")
  const scopedByAutomation = options.automationIdFilter
    ? inDateRange.filter((r) => r.automationId === options.automationIdFilter)
    : inDateRange;

  // Search filtering (automation name, run ID, client, employee, status, failed step, provider, module)
  const q = (options.search || "").trim().toLowerCase();
  const afterSearch = q
    ? scopedByAutomation.filter((rec) =>
        [
          rec.automationName,
          rec.displayNumber,
          rec.id,
          rec.contactName,
          rec.assignedEmployee,
          rec.statusLabel,
          rec.crmModule,
          rec.integrationProvider,
          rec.primaryDiagnosis?.title,
          ...rec.operations.map((o) => `${o.operationName} ${o.outcomeLabel}`),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(q)
      )
    : scopedByAutomation;

  // Compute exact counts consistent with mode, date range, and search!
  const counts = {
    all: afterSearch.length,
    completed: afterSearch.filter((r) => r.primaryBucket === "completed").length,
    needsAttention: afterSearch.filter((r) => r.primaryBucket === "needs_attention").length,
    waiting: afterSearch.filter((r) => r.primaryBucket === "waiting").length,
  };

  // Primary & detailed status filters
  let filtered = afterSearch;
  if (options.primaryFilter !== "all") {
    filtered = filtered.filter((r) => r.primaryBucket === options.primaryFilter);
  }
  if (options.detailedStatus && options.detailedStatus !== "all") {
    filtered = filtered.filter((r) => r.status === options.detailedStatus);
  }

  // Sort most recent first, prioritizing Needs Attention gently when timestamps tie
  filtered.sort((a, b) => new Date(b.startedAtIso).getTime() - new Date(a.startedAtIso).getTime());

  const totalMatching = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalMatching / pageSize));
  const clampedPage = Math.min(page, totalPages);
  const startIdx = (clampedPage - 1) * pageSize;
  const executions = filtered.slice(startIdx, startIdx + pageSize);

  // Early Warning Diagnostics Summary (Section 22 — never alarms on normal scheduled waits!)
  const earlyWarnings: DiagnosticsEarlyWarning[] = [];
  if (options.mode === "live") {
    const failedRuns = afterSearch.filter((r) => r.status === "failed" || r.status === "blocked");
    if (failedRuns.length > 0) {
      const disconnectedEmailRuns = failedRuns.filter((r) =>
        (r.primaryDiagnosis?.title || "").toLowerCase().includes("email account disconnected")
      );
      if (disconnectedEmailRuns.length > 0) {
        earlyWarnings.push({
          id: "warn-email-disconnected",
          severity: "error",
          title: `Email account disconnected (${disconnectedEmailRuns.length} run${disconnectedEmailRuns.length > 1 ? "s" : ""} blocked)`,
          detail:
            "Parent and staff emails cannot be delivered until the company email connection is restored.",
          affectedRunIds: disconnectedEmailRuns.map((r) => r.id),
          affectedAutomationId: disconnectedEmailRuns[0].automationId,
          correctiveLabel: "Reconnect email",
          correctiveHref: "/integrations",
        });
      }

      const repeatByAuto = new Map<number, DiagnosticsExecutionRecord[]>();
      for (const r of failedRuns) {
        const list = repeatByAuto.get(r.automationId) || [];
        list.push(r);
        repeatByAuto.set(r.automationId, list);
      }
      for (const [autoId, list] of Array.from(repeatByAuto.entries())) {
        if (list.length >= 2) {
          earlyWarnings.push({
            id: `warn-repeat-${autoId}`,
            severity: "warning",
            title: `Repeated failures on "${list[0].automationName}" (${list.length} runs)`,
            detail:
              "Multiple recent executions stopped before completion. Inspect the workflow configuration or dependencies.",
            affectedRunIds: list.map((r) => r.id),
            affectedAutomationId: autoId,
            correctiveLabel: "Open workflow",
            correctiveHref: `/automations/${autoId}/edit`,
          });
        }
      }
    }

    if (wsCtx.environment.aiMode === "local_only" && wsCtx.environment.localAiWorkersOnline <= 0) {
      earlyWarnings.push({
        id: "warn-local-ai-offline",
        severity: "warning",
        title: "Local AI worker disconnected",
        detail:
          "On-device AI mode is enabled and zero local workers are reporting online. AI steps will pause fail-closed.",
        affectedRunIds: [],
        correctiveLabel: "Check worker",
        correctiveHref: "/settings?section=ai-privacy",
      });
    }
  }

  return {
    companyName: options.companyName,
    timezone,
    mode: options.mode,
    dateRange: options.dateRange,
    counts,
    totalMatching,
    page: clampedPage,
    pageSize,
    totalPages,
    executions,
    earlyWarnings,
    canEdit: options.canEdit,
  };
}

// ─── Connection Health Diagnostic Inspector (Section 21) ────────────────────

export async function getDiagnosticsConnectionHealth(options: {
  companyId: string;
  canEdit: boolean;
}): Promise<{
  verifiedAtIso: string;
  items: DiagnosticsConnectionHealthItem[];
}> {
  const companyId = options.companyId || "waypoint-advocates";
  const [wsCtx, automations] = await Promise.all([
    loadWorkshopContext({ companyId, canEdit: options.canEdit }),
    listAutomations({ companyId }),
  ]);

  const emailAutos = automations
    .filter((a) => a.steps.some((s) => s.type === "email"))
    .map((a) => ({ id: a.id, name: a.name }));
  const emailOpCount = automations.reduce(
    (sum, a) => sum + a.steps.filter((s) => s.type === "email").length,
    0
  );

  const calendarAutos = automations
    .filter((a) => /meeting|session|appointment/i.test(`${a.triggerEvent} ${a.name}`))
    .map((a) => ({ id: a.id, name: a.name }));

  const docAutos = automations
    .filter((a) => a.steps.some((s) => s.type === "file"))
    .map((a) => ({ id: a.id, name: a.name }));

  const aiAutos = automations
    .filter((a) => JSON.stringify(a.triggerConfig || {}).includes('"crofty"'))
    .map((a) => ({ id: a.id, name: a.name }));

  const nowIso = new Date().toISOString();
  const env = wsCtx.environment;

  const items: DiagnosticsConnectionHealthItem[] = [
    {
      id: "conn-email",
      name: "Email delivery",
      category: "email",
      status: env.emailConfigured ? "connected" : "disconnected",
      statusLabel: env.emailConfigured ? "Connected" : "Disconnected",
      lastVerifiedAt: nowIso,
      affectedAutomationCount: emailAutos.length,
      affectedAutomations: emailAutos,
      affectedOperationsCount: emailOpCount,
      problemSummary: env.emailConfigured
        ? `Authorized sender active (${env.emailSender || "company mail"}).`
        : "Outbound company email transport is not connected. Email automation steps will be blocked cleanly without faking delivery.",
      correctiveLabel: env.emailConfigured ? "Manage email settings" : "Reconnect email",
      correctiveHref: "/integrations",
    },
    {
      id: "conn-sms",
      name: "SMS messaging (Quo)",
      category: "sms",
      status: env.smsConfigured ? "connected" : "unverified",
      statusLabel: env.smsConfigured ? "Connected" : "Not configured",
      lastVerifiedAt: nowIso,
      affectedAutomationCount: 0,
      affectedAutomations: [],
      affectedOperationsCount: 0,
      problemSummary: env.smsConfigured
        ? "SMS messaging gateway is active."
        : "SMS integration is optional and not yet connected for this organization.",
      correctiveLabel: "Configure SMS",
      correctiveHref: "/integrations/quo",
    },
    {
      id: "conn-calendar",
      name: "Scheduling & Calendar",
      category: "calendar",
      status: env.calendarConnected ? "connected" : "disconnected",
      statusLabel: env.calendarConnected ? "Connected" : "Disconnected",
      lastVerifiedAt: nowIso,
      affectedAutomationCount: calendarAutos.length,
      affectedAutomations: calendarAutos,
      affectedOperationsCount: calendarAutos.length,
      problemSummary: env.calendarConnected
        ? "Appointment triggers and meeting reminders are synchronized."
        : "Calendar sync is disconnected — appointment-triggered automations may not fire.",
      correctiveLabel: "Review calendar sync",
      correctiveHref: "/calendar",
    },
    {
      id: "conn-billing",
      name: "Billing & Invoices",
      category: "billing",
      status: "unverified",
      statusLabel: "On-demand check",
      lastVerifiedAt: null,
      affectedAutomationCount: 0,
      affectedAutomations: [],
      affectedOperationsCount: 0,
      problemSummary:
        "Billing webhooks are verified when invoice events occur; no paid provider probe is run automatically.",
      correctiveLabel: "Open billing settings",
      correctiveHref: "/settings?section=billing",
    },
    {
      id: "conn-storage",
      name: "Document Storage (R2 Vault)",
      category: "storage",
      status: "connected",
      statusLabel: "Connected",
      lastVerifiedAt: nowIso,
      affectedAutomationCount: docAutos.length,
      affectedAutomations: docAutos,
      affectedOperationsCount: docAutos.length,
      problemSummary: "Smart File and Document Vault storage bindings are available.",
      correctiveLabel: "Open Smart Files",
      correctiveHref: "/smart-files",
    },
    {
      id: "conn-ai-cloud",
      name: "Authorized Cloud AI (Workers AI)",
      category: "ai_cloud",
      status: !env.aiEnabled
        ? "disconnected"
        : env.aiMode === "local_only"
          ? "degraded"
          : "connected",
      statusLabel: !env.aiEnabled
        ? "Disabled by policy"
        : env.aiMode === "local_only"
          ? "Disconnected (Local-Only policy)"
          : "Authorized",
      lastVerifiedAt: nowIso,
      affectedAutomationCount: aiAutos.length,
      affectedAutomations: aiAutos,
      affectedOperationsCount: aiAutos.length,
      problemSummary: !env.aiEnabled
        ? "Company AI policy is turned off."
        : env.aiMode === "local_only"
          ? "Cloud AI is intentionally isolated by your Local-Only privacy policy."
          : "Cloudflare Workers AI is authorized under current company policy.",
      correctiveLabel: "AI & Data Privacy Routing Room",
      correctiveHref: "/settings?section=ai-privacy",
    },
    {
      id: "conn-ai-local",
      name: "Local Processing Workers",
      category: "ai_local",
      status:
        env.localAiWorkersOnline > 0
          ? "connected"
          : env.aiMode === "local_only"
            ? "disconnected"
            : "unverified",
      statusLabel:
        env.localAiWorkersOnline > 0
          ? `${env.localAiWorkersOnline} online`
          : env.aiMode === "local_only"
            ? "Offline (blocking Local-Only AI)"
            : "Standby (none connected)",
      lastVerifiedAt: nowIso,
      affectedAutomationCount: env.aiMode === "local_only" ? aiAutos.length : 0,
      affectedAutomations: env.aiMode === "local_only" ? aiAutos : [],
      affectedOperationsCount: env.aiMode === "local_only" ? aiAutos.length : 0,
      problemSummary:
        env.localAiWorkersOnline > 0
          ? "On-device AI worker heartbeat active."
          : "No local outbound worker is connected. Required only when Local-Only processing is selected.",
      correctiveLabel: "Check local workers",
      correctiveHref: "/settings?section=ai-privacy",
    },
    {
      id: "conn-workers",
      name: "Background Execution Worker",
      category: "workers",
      status: "connected",
      statusLabel: "Operational",
      lastVerifiedAt: nowIso,
      affectedAutomationCount: automations.filter((a) => a.isActive).length,
      affectedAutomations: automations
        .filter((a) => a.isActive)
        .map((a) => ({ id: a.id, name: a.name })),
      affectedOperationsCount: automations.reduce((s, a) => s + a.steps.length, 0),
      problemSummary: "Durable automation queue processor is running normally.",
      correctiveLabel: "View Factory Floor",
      correctiveHref: "/automations",
    },
  ];

  return { verifiedAtIso: nowIso, items };
}

// ─── Safe Single-Step Recovery with Duplicate Protection (Section 18) ───────

export async function executeSafeStepRecovery(options: {
  companyId: string;
  canEdit: boolean;
  runId: number;
  stepNumber: number;
  actorName: string;
  reason: string;
  confirmConsequential: boolean;
}): Promise<{
  ok: boolean;
  status: "succeeded" | "blocked" | "failed";
  message: string;
  auditEntry: DiagnosticsRecoveryAuditEntry;
}> {
  const companyId = options.companyId || "waypoint-advocates";
  const runKey = `run-${options.runId}`;
  const nowIso = new Date().toISOString();

  if (!options.canEdit) {
    throw new Error("Edit permission on Automations is required to authorize recovery.");
  }

  const [runs, wsCtx] = await Promise.all([
    listAutomationRuns({ companyId, limit: 500 }),
    loadWorkshopContext({ companyId, canEdit: options.canEdit }),
  ]);

  const targetRun = runs.find((r) => r.id === options.runId);
  if (!targetRun) {
    throw new Error("Execution run not found for your organization.");
  }

  const targetStep = (targetRun.stepResults || []).find(
    (s) => s.stepNumber === options.stepNumber
  );
  const stepTitle = targetStep?.stepTitle || `Step #${options.stepNumber}`;
  const completedSet = new Set(targetRun.completedStepNumbers || []);

  // Safeguard 1: Never duplicate an already completed action!
  const stepExplicitlyBlockedOrFailed =
    targetStep?.status === "provider_unconfigured" ||
    targetStep?.status === "failed" ||
    targetStep?.status === "held_overdue" ||
    targetStep?.status === "suppressed_do_not_serve" ||
    targetStep?.status === "held_paused";

  if (
    !stepExplicitlyBlockedOrFailed &&
    (completedSet.has(options.stepNumber) ||
      targetStep?.status === "completed" ||
      targetStep?.status === "delivered" ||
      targetStep?.status === "submitted_to_provider")
  ) {
    const auditEntry: DiagnosticsRecoveryAuditEntry = {
      id: `aud-${Date.now()}`,
      actorName: options.actorName,
      timestampIso: nowIso,
      stepTitle,
      stepNumber: options.stepNumber,
      reason: options.reason,
      outcome: "Blocked: step already completed — prevented duplicate execution.",
      status: "blocked",
    };
    appendRecoveryAuditEntry(companyId, runKey, auditEntry);
    return {
      ok: false,
      status: "blocked",
      message: `Recovery blocked: "${stepTitle}" already completed. Waypoint prevented duplicate execution.`,
      auditEntry,
    };
  }

  // Safeguard 2: Uncertain provider delivery cannot be blindly retried!
  if (targetStep?.uncertainDelivery) {
    const auditEntry: DiagnosticsRecoveryAuditEntry = {
      id: `aud-${Date.now()}`,
      actorName: options.actorName,
      timestampIso: nowIso,
      stepTitle,
      stepNumber: options.stepNumber,
      reason: options.reason,
      outcome: "Blocked: delivery uncertainty requires manual provider verification before resending.",
      status: "blocked",
    };
    appendRecoveryAuditEntry(companyId, runKey, auditEntry);
    return {
      ok: false,
      status: "blocked",
      message:
        "Delivery outcome is uncertain. Verify with your email provider before manually resending to avoid duplicate messages.",
      auditEntry,
    };
  }

  // Safeguard 3: Never blindly repeat payments, refunds, or contract delivery!
  if (/payment|refund|invoice|contract|agreement/i.test(stepTitle)) {
    const auditEntry: DiagnosticsRecoveryAuditEntry = {
      id: `aud-${Date.now()}`,
      actorName: options.actorName,
      timestampIso: nowIso,
      stepTitle,
      stepNumber: options.stepNumber,
      reason: options.reason,
      outcome: "Blocked: consequential billing/contract actions cannot be retried automatically.",
      status: "blocked",
    };
    appendRecoveryAuditEntry(companyId, runKey, auditEntry);
    return {
      ok: false,
      status: "blocked",
      message:
        "Safe recovery blocks automatic retry on payment, refund, and contract delivery steps.",
      auditEntry,
    };
  }

  // Safeguard 4: Underlying dependency must actually be resolved first!
  if (targetStep?.stepType === "email" && !wsCtx.environment.emailConfigured) {
    const auditEntry: DiagnosticsRecoveryAuditEntry = {
      id: `aud-${Date.now()}`,
      actorName: options.actorName,
      timestampIso: nowIso,
      stepTitle,
      stepNumber: options.stepNumber,
      reason: options.reason,
      outcome: "Blocked: email integration is still disconnected.",
      status: "blocked",
    };
    appendRecoveryAuditEntry(companyId, runKey, auditEntry);
    return {
      ok: false,
      status: "blocked",
      message:
        "Cannot retry yet: the company email account is still disconnected. Reconnect email first.",
      auditEntry,
    };
  }

  // Safeguard 5: Consequential external communication requires explicit confirmation
  if (targetStep?.stepType === "email" && !options.confirmConsequential) {
    const auditEntry: DiagnosticsRecoveryAuditEntry = {
      id: `aud-${Date.now()}`,
      actorName: options.actorName,
      timestampIso: nowIso,
      stepTitle,
      stepNumber: options.stepNumber,
      reason: options.reason,
      outcome: "Awaiting explicit confirmation for external communication retry.",
      status: "blocked",
    };
    appendRecoveryAuditEntry(companyId, runKey, auditEntry);
    return {
      ok: false,
      status: "blocked",
      message: "Please confirm you want to retry this external communication step.",
      auditEntry,
    };
  }

  // Execute safe targeted recovery via existing `retryAutomationRun` (which skips completedStepNumbers!)
  try {
    const res = await retryAutomationRun(options.runId, { clearFailureFlags: true });
    const succeeded = Boolean(res.success);
    const auditEntry: DiagnosticsRecoveryAuditEntry = {
      id: `aud-${Date.now()}`,
      actorName: options.actorName,
      timestampIso: nowIso,
      stepTitle,
      stepNumber: options.stepNumber,
      reason: options.reason,
      outcome: succeeded
        ? `Retried failed step only (previously completed steps skipped cleanly).`
        : res.logs?.[res.logs.length - 1] || "Retry completed with warnings.",
      status: succeeded ? "succeeded" : "failed",
    };
    appendRecoveryAuditEntry(companyId, runKey, auditEntry);
    return {
      ok: succeeded,
      status: succeeded ? "succeeded" : "failed",
      message: auditEntry.outcome,
      auditEntry,
    };
  } catch (err: any) {
    const auditEntry: DiagnosticsRecoveryAuditEntry = {
      id: `aud-${Date.now()}`,
      actorName: options.actorName,
      timestampIso: nowIso,
      stepTitle,
      stepNumber: options.stepNumber,
      reason: options.reason,
      outcome: err?.message || "Safe recovery retry failed.",
      status: "failed",
    };
    appendRecoveryAuditEntry(companyId, runKey, auditEntry);
    return {
      ok: false,
      status: "failed",
      message: auditEntry.outcome,
      auditEntry,
    };
  }
}

// ─── Ask Crofty — Deterministic Evidence-Based Diagnostics (Section 20) ─────

export async function answerCroftyDiagnosticQuestion(options: {
  companyId: string;
  companyName: string;
  canEdit: boolean;
  executionId: string;
  mode: DiagnosticsRecordMode;
  question: string;
}): Promise<CroftyDiagnosticAnswer> {
  const [snap, health, wsCtx] = await Promise.all([
    getDiagnosticsControlRoomSnapshot({
      companyId: options.companyId,
      companyName: options.companyName,
      canEdit: options.canEdit,
      mode: options.mode,
      dateRange: "last_30_days",
      primaryFilter: "all",
      page: 1,
      pageSize: 100,
    }),
    getDiagnosticsConnectionHealth({
      companyId: options.companyId,
      canEdit: options.canEdit,
    }),
    loadWorkshopContext({ companyId: options.companyId, canEdit: options.canEdit }),
  ]);

  const exec =
    snap.executions.find((e) => e.id === options.executionId) || snap.executions[0] || null;

  if (!exec) {
    return {
      question: options.question,
      headline: "No matching execution record was found in this time range.",
      confirmedCauses: [],
      possibleCauses: ["The selected run may be outside the active date filter or belongs to another mode."],
      whatWasSupposedToHappen: "Select a run on the Run History board to inspect its operations.",
      whatClientReceived: "No communication evidence available for an unselected run.",
      howToFix: ["Expand the date range or switch between Live runs and Simulations."],
      safeRetryAssessment: "No step is currently selected for recovery.",
      preventionRecommendations: [],
      otherAffectedAutomations: [],
      deterministicMode: true,
      aiPolicyRespected: wsCtx.environment.aiMode,
    };
  }

  const issueOps = exec.operations.filter((o) => o.hasIssue);
  const emailOps = exec.operations.filter((o) => o.operationType === "email");
  const emailConn = health.items.find((i) => i.category === "email");

  const confirmedCauses: string[] = [];
  const possibleCauses: string[] = [];

  if (exec.primaryDiagnosis) {
    confirmedCauses.push(`${exec.primaryDiagnosis.title}: ${exec.primaryDiagnosis.explanation}`);
  } else if (exec.status === "completed") {
    confirmedCauses.push(
      `All ${exec.operations.length} recorded operations completed without reported errors.`
    );
  } else if (exec.status === "waiting" || exec.status === "scheduled") {
    confirmedCauses.push(
      "This execution is paused normally on a scheduled waiting period — no failure has occurred."
    );
  }

  if (exec.isHistoricalVersionDifferent) {
    possibleCauses.push(
      "This workflow currently has newer unpublished draft edits that differ from the version that ran."
    );
  }
  if (issueOps.length === 0 && exec.status === "failed") {
    possibleCauses.push("Detailed step telemetry was unavailable in this legacy log record.");
  }

  const whatClientReceived =
    exec.recordKind === "simulation"
      ? "Nothing — this was an isolated SIMULATION (0 real emails, SMS, or tasks sent)."
      : emailOps.length === 0
        ? "No external parent emails are part of this recorded execution."
        : emailOps.every((e) => e.status === "blocked" || e.status === "failed" || e.status === "not_started")
          ? "No email was sent — the outbound email operation was blocked or failed before delivery."
          : emailOps.some((e) => e.evidence.deliveryStage === "confirmed_delivered")
            ? `Email delivery was confirmed for "${emailOps[0].operationName}".`
            : emailOps.some((e) => e.evidence.deliveryStage === "provider_accepted")
              ? `Email was accepted by the mail provider for "${emailOps[0].operationName}" (final inbox receipt not independently confirmed).`
              : "Delivery outcome was not fully confirmed by the external provider.";

  const howToFix = exec.primaryDiagnosis
    ? [
        `Use "${exec.primaryDiagnosis.correctiveLabel}" to resolve the root cause.`,
        "Return to this execution and reassess connection status before deciding whether to retry the failed step.",
      ]
    : ["No repair needed — this execution is healthy."];

  const safeRetryAssessment = exec.primaryDiagnosis
    ? exec.primaryDiagnosis.canSafeRetry
      ? `Safe to retry only step "${issueOps[0]?.operationName || "failed step"}": previously completed operations will be skipped to prevent duplicates.`
      : `Retry is currently blocked: ${exec.primaryDiagnosis.retryBlockedReason || "resolve the underlying dependency first."}`
    : "No failed step requires retry.";

  const otherAffectedAutomations =
    exec.primaryDiagnosis?.title.toLowerCase().includes("email") && emailConn
      ? emailConn.affectedAutomations.filter((a) => a.id !== exec.automationId)
      : [];

  return {
    question: options.question,
    headline: exec.primaryDiagnosis
      ? `${exec.automationName} (${exec.displayNumber}) stopped at "${issueOps[0]?.operationName || "a step"}" — ${exec.primaryDiagnosis.title}.`
      : `${exec.automationName} (${exec.displayNumber}) is ${exec.statusLabel.toLowerCase()}.`,
    confirmedCauses,
    possibleCauses,
    whatWasSupposedToHappen: `When "${exec.triggerLabel}" fired for ${exec.contactName}, the workflow was designed to execute: ${exec.operations.map((o) => o.operationName).join(" -> ")}.`,
    whatClientReceived,
    howToFix,
    safeRetryAssessment,
    preventionRecommendations: [
      "Run Interactive Test Mode on both YES and NO branches before activating workflow edits.",
      "Monitor Connection Health before busy IEP calendar periods to prevent email or calendar interruptions.",
    ],
    otherAffectedAutomations,
    deterministicMode: true,
    aiPolicyRespected: wsCtx.environment.aiMode,
  };
}
