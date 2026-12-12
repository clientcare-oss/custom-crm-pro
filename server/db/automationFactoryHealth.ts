/**
 * server/db/automationFactoryHealth.ts
 *
 * Phase 1 — Automation Factory Floor operational health, branch-specific diagnostics,
 * and company-timezone Today execution summary calculator.
 *
 * Strictly uses live local/DB configuration & run state — NEVER triggers paid
 * external API calls or sends outbound messages to compute readiness.
 */

import {
  CANONICAL_TRIGGER_META,
  type AutomationConfigState,
  type AutomationExecutionState,
  type AutomationHealthState,
  type AutomationMaintenanceIssue,
  type FactoryFloorAutomationSummary,
  type FloorFilterBucket,
  type PilotLightColor,
  type StoredBranchNode,
  type StoredStepBranching,
  getTriggerMeta,
} from "../../shared/automationFactoryGraph";
import { getEmailProviderStatus } from "../_core/email";
import {
  BUILTIN_AUTOMATION_EMAIL_TEMPLATES,
  DEFAULT_BUSINESS_TIMEZONE,
  listAvailableSmartFileTemplatesForAutomations,
} from "./automationHelpers";
import { getDb } from "./connection";
import { emailTemplates, quoSettings } from "../../drizzle/schema";
import { DEFAULT_PLATFORM_COMPANY_ID } from "../services/aiPrivacy/orgAuth";
import { listCompanyLocalWorkers } from "./aiPrivacyProvidersAndWorkers";
import type {
  AutomationJobRecord,
  AutomationRunRecord,
  AutomationWorkflowRecord,
} from "./automations";

export interface FactoryConnectionSnapshot {
  emailConfigured: boolean;
  emailSender: string | null;
  emailProvider: string;
  smsConfigured: boolean;
  calendarStatus: "connected" | "unverified" | "disconnected";
  localAiWorkersOnline: number;
  knownEmailTemplateIds: Set<string>;
  knownSmartFileIds: Set<string>;
}

const FRONTEND_LEGACY_EMAIL_TEMPLATE_IDS = new Set([
  "welcome-email",
  "iep-parent-prep",
  "pwn-review",
  "review-request",
]);

const VALID_PROJECT_DATE_SOURCES = new Set([
  "project_start_date",
  "project_end_date",
  "student_renewal_date",
  "service_term_ends_at",
  "plan_expires_at",
]);

export function resolveAutomationCompanyId(auto: AutomationWorkflowRecord): string {
  const fromField = (auto as { companyId?: string }).companyId;
  if (typeof fromField === "string" && fromField.trim()) {
    return fromField.trim();
  }
  const fromCfg = auto.triggerConfig?._companyId;
  if (typeof fromCfg === "string" && fromCfg.trim()) {
    return fromCfg.trim();
  }
  return DEFAULT_PLATFORM_COMPANY_ID;
}

export function getCalendarDayKey(date: Date, timeZone: string): string {
  try {
    const fmt = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    return fmt.format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function computeTodaySummaryForRuns(
  runs: AutomationRunRecord[],
  allowedAutomationIds: Set<number>,
  businessTimeZone: string = DEFAULT_BUSINESS_TIMEZONE,
  now: Date = new Date()
): {
  successfulRuns: number;
  failedRuns: number;
  timezone: string;
  dateLabel: string;
  perAutomationToday: Map<number, { success: number; failed: number }>;
} {
  const todayKey = getCalendarDayKey(now, businessTimeZone);
  let successfulRuns = 0;
  let failedRuns = 0;
  const perAutomationToday = new Map<number, { success: number; failed: number }>();

  for (const run of runs) {
    if (run.status === "simulated") continue;
    if (!allowedAutomationIds.has(run.automationId)) continue;
    const created = new Date(run.createdAt);
    if (Number.isNaN(created.getTime())) continue;
    if (getCalendarDayKey(created, businessTimeZone) !== todayKey) continue;

    const bucket = perAutomationToday.get(run.automationId) || { success: 0, failed: 0 };
    if (run.status === "completed") {
      successfulRuns += 1;
      bucket.success += 1;
    } else if (run.status === "failed") {
      failedRuns += 1;
      bucket.failed += 1;
    }
    perAutomationToday.set(run.automationId, bucket);
  }

  let dateLabel = todayKey;
  try {
    dateLabel = new Intl.DateTimeFormat("en-US", {
      timeZone: businessTimeZone,
      month: "short",
      day: "numeric",
    }).format(now);
  } catch {}

  return {
    successfulRuns,
    failedRuns,
    timezone: businessTimeZone,
    dateLabel,
    perAutomationToday,
  };
}

export async function loadFactoryConnectionSnapshot(
  companyId: string
): Promise<FactoryConnectionSnapshot> {
  const emailProviderStatus = await getEmailProviderStatus();

  const knownEmailTemplateIds = new Set<string>([
    ...Object.keys(BUILTIN_AUTOMATION_EMAIL_TEMPLATES),
    ...Array.from(FRONTEND_LEGACY_EMAIL_TEMPLATE_IDS),
  ]);

  const knownSmartFileIds = new Set<string>();
  try {
    const sfCatalog = await listAvailableSmartFileTemplatesForAutomations();
    for (const sf of sfCatalog) {
      if (sf?.id !== undefined && sf?.id !== null) {
        knownSmartFileIds.add(String(sf.id));
      }
    }
  } catch {}

  let smsConfigured = false;
  try {
    const db = await getDb();
    if (db) {
      try {
        const dbTemplates = await db.select({ id: emailTemplates.id }).from(emailTemplates);
        for (const t of dbTemplates) {
          knownEmailTemplateIds.add(String(t.id));
        }
      } catch {}

      try {
        const quoRows = await db.select().from(quoSettings).limit(5);
        smsConfigured = quoRows.some(
          (row: any) =>
            String(row.status || "").toLowerCase() === "connected" || Boolean(row.hasApiKey)
        );
      } catch {}
    }
  } catch {}

  let localAiWorkersOnline = 0;
  try {
    const workers = await listCompanyLocalWorkers(companyId);
    const nowMs = Date.now();
    localAiWorkersOnline = workers.filter((w: any) => {
      if (String(w.status || "").toLowerCase() !== "online") return false;
      if (!w.lastHeartbeatAt) return true;
      const hb = new Date(w.lastHeartbeatAt).getTime();
      return !Number.isNaN(hb) && nowMs - hb < 15 * 60_000;
    }).length;
  } catch {}

  // Calendar runs natively inside Waypoint CRM (external Google Calendar 2-way sync is unverified without live OAuth check)
  const calendarStatus: FactoryConnectionSnapshot["calendarStatus"] = "connected";

  return {
    emailConfigured: Boolean(emailProviderStatus.configured),
    emailSender: emailProviderStatus.senderEmail,
    emailProvider: emailProviderStatus.provider,
    smsConfigured,
    calendarStatus,
    localAiWorkersOnline,
    knownEmailTemplateIds,
    knownSmartFileIds,
  };
}

function inspectStoredBranchNodes(
  nodes: StoredBranchNode[],
  stepIndex: number,
  branchId: string,
  autoId: number,
  conn: FactoryConnectionSnapshot,
  issues: AutomationMaintenanceIssue[]
) {
  for (const node of nodes || []) {
    if (node.kind === "decision" && Array.isArray(node.branches)) {
      for (const br of node.branches) {
        inspectStoredBranchNodes(br.nodes || [], stepIndex, br.id, autoId, conn, issues);
      }
      continue;
    }

    if (node.actionType === "email" && !conn.emailConfigured) {
      issues.push({
        id: `auto-${autoId}-node-${node.id}-email`,
        code: "email_disconnected",
        severity: "warning",
        title: "Email disconnected",
        impact: "This automation can't send emails.",
        actionLabel: "Reconnect email",
        actionType: "navigate",
        actionHref: "/integrations?returnTo=/automations",
        stepIndex,
        nodeId: node.id,
        branchId,
      });
    } else if (node.actionType === "email" && node.templateId) {
      const tid = String(node.templateId);
      if (!conn.knownEmailTemplateIds.has(tid)) {
        issues.push({
          id: `auto-${autoId}-node-${node.id}-tpl`,
          code: "missing_template",
          severity: "warning",
          title: "Missing template",
          impact: "Selected email template could not be found.",
          actionLabel: "Choose template",
          actionType: "open_workshop",
          stepIndex,
          nodeId: node.id,
          branchId,
        });
      }
    }

    if (node.actionType === "file" && node.fileId) {
      const fid = String(node.fileId);
      if (conn.knownSmartFileIds.size > 0 && !conn.knownSmartFileIds.has(fid)) {
        issues.push({
          id: `auto-${autoId}-node-${node.id}-file`,
          code: "missing_smart_file",
          severity: "warning",
          title: "Missing template",
          impact: "Assigned Smart File template is missing or archived.",
          actionLabel: "Choose template",
          actionType: "open_workshop",
          stepIndex,
          nodeId: node.id,
          branchId,
        });
      }
    }

    if (node.actionType === "sms" && !conn.smsConfigured) {
      issues.push({
        id: `auto-${autoId}-node-${node.id}-sms`,
        code: "sms_disconnected",
        severity: "warning",
        title: "SMS disconnected",
        impact: "Quo messaging is not connected for automated texts.",
        actionLabel: "Reconnect Quo",
        actionType: "navigate",
        actionHref: "/integrations?returnTo=/automations",
        stepIndex,
        nodeId: node.id,
        branchId,
      });
    }

    if (node.actionType === "ai" && conn.localAiWorkersOnline === 0) {
      issues.push({
        id: `auto-${autoId}-node-${node.id}-ai`,
        code: "local_ai_offline",
        severity: "warning",
        title: "Local AI worker offline",
        impact: "No online local AI processor is currently reporting.",
        actionLabel: "Check worker",
        actionType: "navigate",
        actionHref: "/settings?section=ai-privacy&returnTo=/automations",
        stepIndex,
        nodeId: node.id,
        branchId,
      });
    }

    if (node.kind === "approval" || node.requiresApproval) {
      // Informational unless pending approval blocks an active run; only flag if explicitly marked awaiting
    }
  }
}

export function evaluateSingleAutomationForFloor(params: {
  auto: AutomationWorkflowRecord;
  companyId: string;
  runs: AutomationRunRecord[];
  jobs: AutomationJobRecord[];
  conn: FactoryConnectionSnapshot;
  todayCounts?: { success: number; failed: number };
}): FactoryFloorAutomationSummary {
  const { auto, companyId, runs, jobs, conn, todayCounts } = params;
  const triggerCfg = auto.triggerConfig || {};
  const runsForAuto = runs.filter(
    (r) => r.automationId === auto.id && r.status !== "simulated"
  );
  const jobsForAuto = jobs.filter((j) => j.automationId === auto.id);

  // 1. Determine Configuration State
  let configState: AutomationConfigState = "draft";
  if (triggerCfg.archived === true) {
    configState = "archived";
  } else if (auto.isActive) {
    configState = "enabled";
  } else if (
    triggerCfg.lifecycleState === "paused" ||
    triggerCfg.wasPreviouslyActivated === true ||
    runsForAuto.length > 0
  ) {
    configState = "paused";
  } else {
    configState = "draft";
  }

  // 2. Collect Real Dependency & Step/Branch Issues
  const issues: AutomationMaintenanceIssue[] = [];

  if (!auto.triggerEvent || !CANONICAL_TRIGGER_META[auto.triggerEvent]) {
    issues.push({
      id: `auto-${auto.id}-invalid-trigger`,
      code: "invalid_trigger",
      severity: "critical",
      title: !auto.triggerEvent ? "Trigger not configured" : "Unrecognized trigger",
      impact: "This automation cannot start until a valid trigger is selected.",
      actionLabel: "Fix trigger",
      actionType: "open_workshop",
    });
  }

  if (auto.triggerEvent === "project_date") {
    const src = String(triggerCfg.projectDateSource || "");
    if (!src || !VALID_PROJECT_DATE_SOURCES.has(src)) {
      issues.push({
        id: `auto-${auto.id}-missing-date-source`,
        code: "missing_date_source",
        severity: "critical",
        title: "Missing date source",
        impact: "Select a valid case or renewal date field before running.",
        actionLabel: "Configure trigger",
        actionType: "open_workshop",
      });
    }
  }

  const sortedSteps = [...(auto.steps || [])].sort(
    (a, b) => Number(a.stepNumber ?? 0) - Number(b.stepNumber ?? 0)
  );

  if (sortedSteps.length === 0) {
    issues.push({
      id: `auto-${auto.id}-no-steps`,
      code: "no_steps",
      severity: "warning",
      title: "No actions configured",
      impact: "Add at least one action step in the workshop.",
      actionLabel: "Open workshop",
      actionType: "open_workshop",
    });
  }

  sortedSteps.forEach((step, idx) => {
    const cfg = step.config || {};
    const branching = cfg.branching as StoredStepBranching | undefined;

    if (branching && Array.isArray(branching.branches) && branching.branches.length > 0) {
      for (const br of branching.branches) {
        inspectStoredBranchNodes(br.nodes || [], idx, br.id, auto.id, conn, issues);
      }
      return;
    }

    const nodeId = `auto-${auto.id}-step-${idx}`;
    const branchId = cfg.hasCondition ? `cond-${idx}-yes` : undefined;

    if (step.type === "email") {
      if (!conn.emailConfigured) {
        issues.push({
          id: `auto-${auto.id}-step-${idx}-email-disc`,
          code: "email_disconnected",
          severity: "warning",
          title: "Email disconnected",
          impact: "This automation can't send emails.",
          actionLabel: "Reconnect email",
          actionType: "navigate",
          actionHref: "/integrations?returnTo=/automations",
          stepIndex: idx,
          nodeId,
          branchId,
        });
      } else {
        const hasCustom = Boolean(cfg.emailBody && String(cfg.emailBody).trim());
        const tid = cfg.templateId ? String(cfg.templateId) : "";
        if (!hasCustom && tid && !conn.knownEmailTemplateIds.has(tid)) {
          issues.push({
            id: `auto-${auto.id}-step-${idx}-missing-tpl`,
            code: "missing_template",
            severity: "warning",
            title: "Missing template",
            impact: "The selected email template is no longer available.",
            actionLabel: "Choose template",
            actionType: "open_workshop",
            stepIndex: idx,
            nodeId,
            branchId,
          });
        }
      }
    } else if (step.type === "file") {
      const fid = cfg.fileId ? String(cfg.fileId) : "";
      if (fid && conn.knownSmartFileIds.size > 0 && !conn.knownSmartFileIds.has(fid)) {
        issues.push({
          id: `auto-${auto.id}-step-${idx}-missing-sf`,
          code: "missing_smart_file",
          severity: "warning",
          title: "Missing template",
          impact: "The assigned Smart File template could not be found.",
          actionLabel: "Choose template",
          actionType: "open_workshop",
          stepIndex: idx,
          nodeId,
          branchId,
        });
      }
      if (cfg.notifyParentByEmail && !conn.emailConfigured) {
        issues.push({
          id: `auto-${auto.id}-step-${idx}-sf-email-disc`,
          code: "email_disconnected",
          severity: "warning",
          title: "Email disconnected",
          impact: "Parent email notification for this Smart File cannot send.",
          actionLabel: "Reconnect email",
          actionType: "navigate",
          actionHref: "/integrations?returnTo=/automations",
          stepIndex: idx,
          nodeId,
          branchId,
        });
      }
    }
  });

  // Check real held overdue / restricted jobs and failed recent runs
  const heldOverdueJobs = jobsForAuto.filter((j) => j.status === "held_overdue");
  if (heldOverdueJobs.length > 0) {
    issues.push({
      id: `auto-${auto.id}-held-overdue`,
      code: "held_overdue_jobs",
      severity: "warning",
      title: `${heldOverdueJobs.length} overdue ${heldOverdueJobs.length === 1 ? "step" : "steps"} held`,
      impact: "Review overdue paused messages before sending or skipping.",
      actionLabel: "Review queue",
      actionType: "open_activity",
    });
  }

  const sortedRuns = [...runsForAuto].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  const latestRun = sortedRuns[0] || null;
  if (latestRun && latestRun.status === "failed") {
    issues.push({
      id: `auto-${auto.id}-latest-failed`,
      code: "recent_run_failed",
      severity: "critical",
      title: "Last execution failed",
      impact: latestRun.errorMessage || "Inspect activity log and retry failed steps.",
      actionLabel: "Inspect failure",
      actionType: "open_activity",
    });
  }

  // 3. Determine Execution State
  const queuedRunsCount =
    runsForAuto.filter((r) => r.status === "queued" || r.status === "held_paused").length ||
    jobsForAuto.filter(
      (j) => j.status === "queued" || j.status === "held_paused" || j.status === "held_overdue"
    ).length;
  const runningRunsCount =
    runsForAuto.filter((r) => r.status === "running").length ||
    jobsForAuto.filter((j) => j.status === "processing").length;
  const completedRunsCount = runsForAuto.filter((r) => r.status === "completed").length;
  const failedRunsCount = runsForAuto.filter((r) => r.status === "failed").length;

  let executionState: AutomationExecutionState = "idle";
  if (runningRunsCount > 0) executionState = "running";
  else if (queuedRunsCount > 0) executionState = "scheduled";
  else if (latestRun?.status === "failed") executionState = "failed";
  else if (latestRun?.status === "canceled") executionState = "cancelled";
  else if (latestRun?.status === "completed") executionState = "completed";
  else if (configState === "enabled") executionState = "waiting";

  // 4. Determine Operational Health State (never falsely green when enabled & broken!)
  let healthState: AutomationHealthState = "operational";
  const hasMissingConn = issues.some(
    (i) =>
      i.code === "email_disconnected" ||
      i.code === "sms_disconnected" ||
      i.code === "local_ai_offline"
  );
  const hasInvalidCfg = issues.some(
    (i) =>
      i.code === "invalid_trigger" ||
      i.code === "missing_date_source" ||
      i.code === "missing_template" ||
      i.code === "missing_smart_file" ||
      i.code === "no_steps"
  );
  const hasCriticalFailure = issues.some((i) => i.severity === "critical");

  if (hasMissingConn) {
    healthState = "missing_connection";
  } else if (hasInvalidCfg) {
    healthState = "invalid_configuration";
  } else if (issues.length > 0) {
    healthState = "needs_attention";
  } else {
    healthState = "operational";
  }

  // 5. Pilot Light, Status Label & Filter Bucket
  let pilotLight: PilotLightColor = "green";
  let statusLabel = "Running";
  let filterBucket: Exclude<FloorFilterBucket, "all"> = "running";

  if (configState === "archived") {
    pilotLight = "unlit";
    statusLabel = "Archived";
    filterBucket = "archived";
  } else if (configState === "draft") {
    pilotLight = "white";
    statusLabel = "Draft";
    filterBucket = "draft";
  } else if (configState === "paused") {
    pilotLight = issues.length > 0 && heldOverdueJobs.length > 0 ? "amber" : "unlit";
    statusLabel = heldOverdueJobs.length > 0 ? "Needs attention" : "Paused";
    filterBucket = heldOverdueJobs.length > 0 ? "needs_attention" : "paused";
  } else {
    // Enabled workflow: inspect real operational health before awarding Green!
    if (issues.length > 0) {
      pilotLight = hasCriticalFailure && !hasMissingConn ? "red" : "amber";
      statusLabel = hasCriticalFailure && !hasMissingConn ? "Failed" : "Needs attention";
      filterBucket = "needs_attention";
    } else if (executionState === "running") {
      pilotLight = "blue";
      statusLabel = "Processing";
      filterBucket = "running";
    } else {
      pilotLight = "green";
      statusLabel = "Running";
      filterBucket = "running";
    }
  }

  const trigMeta = getTriggerMeta(auto.triggerEvent);

  return {
    id: auto.id,
    companyId,
    name: auto.name,
    description: auto.description || "",
    triggerEvent: auto.triggerEvent,
    triggerLabel: trigMeta.label,
    moduleLabel: trigMeta.moduleLabel,
    categoryLabel: trigMeta.categoryLabel,
    isActive: auto.isActive,
    configState,
    healthState,
    executionState,
    pilotLight,
    statusLabel,
    filterBucket,
    lastRunAt: latestRun?.createdAt || null,
    totalRunsCount: runsForAuto.length,
    activeRunsCount: queuedRunsCount + runningRunsCount,
    queuedRunsCount,
    runningRunsCount,
    completedRunsCount,
    failedRunsCount,
    todaySuccessCount: todayCounts?.success ?? 0,
    todayFailedCount: todayCounts?.failed ?? 0,
    triggerConfig: auto.triggerConfig || null,
    steps: sortedSteps,
    issues,
    createdAt:
      auto.createdAt instanceof Date ? auto.createdAt.toISOString() : String(auto.createdAt),
    updatedAt:
      auto.updatedAt instanceof Date ? auto.updatedAt.toISOString() : String(auto.updatedAt),
  };
}
