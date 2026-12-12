/**
 * server/db/automationSimulation.ts
 *
 * Phase 3 — Automation Factory: Isolated Server Simulation & Branch Coverage Store.
 *
 * ARCHITECTURAL SAFEGUARDS:
 *  - Strictly isolated from live runs (`inMemoryRuns`), live jobs (`inMemoryJobs`),
 *    contacts, tasks, appointments, billing, and outbound email/SMS transports.
 *  - Enforces company-level isolation on every simulation log and branch coverage record.
 *  - Tracks branch coverage tied to exact `graphFingerprint` so modifying an automation
 *    immediately flags previously passed branches as outdated.
 */

import {
  advanceSimulationWait,
  computeBranchCoverage,
  createSimulationSession,
  resolveSimulationApproval,
  runSimulationToCompletionOrPause,
  stepSimulationOnce,
  type SimulationBranchCoverageStatus,
  type SimulationEventOutcomeKey,
  type SimulationScenarioConfig,
  type SimulationSessionState,
  type WorkflowBranchCoverageSummary,
} from "../../shared/automationSimulationEngine";
import type { WorkshopWorkflowGraph } from "../../shared/automationWorkshopGraph";
import { loadWorkshopContext } from "./automationWorkshop";

interface StoredBranchRecord {
  status: SimulationBranchCoverageStatus;
  lastTestedAt: string;
  lastScenarioLabel: string;
  testedFingerprint: string;
}

interface StoredSimulationSummaryRecord {
  sessionId: string;
  logNumber: number;
  companyId: string;
  workflowKey: string;
  workflowName: string;
  workflowVersionLabel: string;
  graphFingerprint: string;
  scenarioLabel: string;
  status: SimulationSessionState["status"];
  operationsSimulated: number;
  decisionsEvaluated: number;
  waitsAdvanced: number;
  createdAt: string;
}

const companyLogCounters = new Map<string, number>();
const branchCoverageByWorkflow = new Map<string, Record<string, StoredBranchRecord>>();
const isolatedSimulationSessions = new Map<string, { companyId: string; state: SimulationSessionState }>();
const isolatedSimulationHistory = new Map<string, StoredSimulationSummaryRecord[]>();

function makeWorkflowScopeKey(companyId: string, workflowId?: number, fallbackName?: string): string {
  const wfPart = workflowId ? `wf-${workflowId}` : `draft-${(fallbackName || "untitled").toLowerCase().trim()}`;
  return `${companyId || "waypoint-advocates"}::${wfPart}`;
}

function nextCompanyLogNumber(companyId: string): number {
  const key = companyId || "waypoint-advocates";
  const next = (companyLogCounters.get(key) || 0) + 1;
  companyLogCounters.set(key, next);
  return next;
}

function recordSessionBranchCoverage(companyId: string, state: SimulationSessionState): void {
  const wfKey = makeWorkflowScopeKey(companyId, state.workflowId, state.workflowName);
  const current = { ...(branchCoverageByWorkflow.get(wfKey) || {}) };
  const nowIso = new Date().toISOString();

  for (const [, sel] of Object.entries(state.selectedBranchByDecision)) {
    let status: SimulationBranchCoverageStatus = "passed";
    if (state.status === "failed") {
      // Only mark as failed if this branch was part of the failed execution path
      status = "failed";
    } else if (state.status !== "passed") {
      // Don't prematurely record a branch as passed while the simulation is still mid-flight!
      continue;
    }
    current[sel.branchId] = {
      status,
      lastTestedAt: nowIso,
      lastScenarioLabel: state.scenario.label,
      testedFingerprint: state.graphFingerprint,
    };
  }

  branchCoverageByWorkflow.set(wfKey, current);

  if (state.status === "passed" || state.status === "failed") {
    const histKey = companyId || "waypoint-advocates";
    const list = isolatedSimulationHistory.get(histKey) || [];
    const filtered = list.filter((item) => item.sessionId !== state.sessionId);
    filtered.unshift({
      sessionId: state.sessionId,
      logNumber: state.logNumber,
      companyId: histKey,
      workflowKey: wfKey,
      workflowName: state.workflowName,
      workflowVersionLabel: state.workflowVersionLabel,
      graphFingerprint: state.graphFingerprint,
      scenarioLabel: state.scenario.label,
      status: state.status,
      operationsSimulated: state.summary.operationsSimulated,
      decisionsEvaluated: state.summary.decisionsEvaluated,
      waitsAdvanced: state.summary.waitsAdvanced,
      createdAt: nowIso,
    });
    isolatedSimulationHistory.set(histKey, filtered.slice(0, 100));
  }
}

export async function startIsolatedWorkshopSimulation(options: {
  companyId: string;
  canEdit: boolean;
  graph: WorkshopWorkflowGraph;
  scenario: SimulationScenarioConfig;
  workflowVersionLabel: string;
  autoSkipWaits?: boolean;
  skipAnimations?: boolean;
}): Promise<{
  session: SimulationSessionState;
  coverage: WorkflowBranchCoverageSummary;
}> {
  const ctx = await loadWorkshopContext({
    companyId: options.companyId,
    canEdit: options.canEdit,
  });

  const logNumber = nextCompanyLogNumber(options.companyId);
  const session = createSimulationSession({
    graph: options.graph,
    environment: ctx.environment,
    scenario: options.scenario,
    workflowVersionLabel: options.workflowVersionLabel,
    autoSkipWaits: options.autoSkipWaits,
    skipAnimations: options.skipAnimations,
    logNumber,
  });

  isolatedSimulationSessions.set(session.sessionId, {
    companyId: options.companyId,
    state: session,
  });

  const coverage = getWorkflowBranchCoverage({
    companyId: options.companyId,
    graph: options.graph,
  });

  return { session, coverage };
}

export function advanceIsolatedWorkshopSimulation(options: {
  companyId: string;
  sessionId: string;
  action: "step" | "run" | "skip_wait" | "resolve_approval" | "restart" | "toggle_auto_skip";
  eventOutcome?: SimulationEventOutcomeKey;
  approvalDecision?: "approve" | "reject";
  autoSkipWaits?: boolean;
}): {
  session: SimulationSessionState;
  coverage: WorkflowBranchCoverageSummary;
} {
  const stored = isolatedSimulationSessions.get(options.sessionId);
  if (!stored || stored.companyId !== options.companyId) {
    throw new Error("Simulation session not found for this organization.");
  }

  let next = stored.state;

  if (typeof options.autoSkipWaits === "boolean") {
    next = { ...next, autoSkipWaits: options.autoSkipWaits };
  }

  switch (options.action) {
    case "step":
      next = stepSimulationOnce(next);
      break;
    case "run":
      next = runSimulationToCompletionOrPause(next);
      break;
    case "skip_wait":
      next = advanceSimulationWait(next, options.eventOutcome, false);
      break;
    case "resolve_approval":
      next = resolveSimulationApproval(next, options.approvalDecision || "approve");
      break;
    case "restart":
      next = createSimulationSession({
        graph: stored.state.graphSnapshot,
        environment: stored.state.environment,
        scenario: stored.state.scenario,
        workflowVersionLabel: stored.state.workflowVersionLabel,
        autoSkipWaits: next.autoSkipWaits,
        skipAnimations: next.skipAnimations,
        logNumber: stored.state.logNumber,
      });
      next = { ...next, sessionId: stored.state.sessionId };
      break;
    case "toggle_auto_skip":
      break;
  }

  isolatedSimulationSessions.set(options.sessionId, {
    companyId: options.companyId,
    state: next,
  });

  recordSessionBranchCoverage(options.companyId, next);

  const coverage = getWorkflowBranchCoverage({
    companyId: options.companyId,
    graph: next.graphSnapshot,
  });

  return { session: next, coverage };
}

export function getWorkflowBranchCoverage(options: {
  companyId: string;
  graph: WorkshopWorkflowGraph;
}): WorkflowBranchCoverageSummary {
  const wfKey = makeWorkflowScopeKey(options.companyId, options.graph.id, options.graph.name);
  const recorded = branchCoverageByWorkflow.get(wfKey) || {};
  return computeBranchCoverage(options.graph, recorded);
}

export function listIsolatedSimulationHistory(companyId: string): StoredSimulationSummaryRecord[] {
  return [...(isolatedSimulationHistory.get(companyId || "waypoint-advocates") || [])];
}

export function listIsolatedSimulationSessionsForCompany(
  companyId: string
): SimulationSessionState[] {
  const key = companyId || "waypoint-advocates";
  const out: SimulationSessionState[] = [];
  for (const [, entry] of Array.from(isolatedSimulationSessions.entries())) {
    if (entry.companyId === key) {
      out.push(entry.state);
    }
  }
  return out.sort((a, b) => b.logNumber - a.logNumber);
}

export function __resetSimulationStoreForTests(): void {
  companyLogCounters.clear();
  branchCoverageByWorkflow.clear();
  isolatedSimulationSessions.clear();
  isolatedSimulationHistory.clear();
}
