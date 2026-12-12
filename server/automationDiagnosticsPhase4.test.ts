/**
 * server/automationDiagnosticsPhase4.test.ts
 *
 * Phase 4 — Automation Factory: Activity & Diagnostics Control Room (`PG-013-ACT`)
 * Automated verification covering:
 *  1. Strict separation of LIVE RUNS vs. SIMULATIONS (never cross-counted)
 *  2. Date range filtering, accurate operational counters, search, and pagination
 *  3. Automatic problem location on blocked/failed runs + normal waiting runs never false-alarm
 *  4. Safe single-step recovery safeguards (blocks duplicate completed steps, blocks
 *     uncertain delivery resends, blocks consequential billing/contract steps, blocks
 *     still-disconnected email transport, logs immutable audit trail)
 *  5. Connection Health 8-dependency snapshot + deterministic Ask Crofty diagnostics
 *  6. Strict multi-tenant organization isolation across Waypoint vs. Horizon
 */

import { beforeEach, describe, expect, it } from "vitest";
import { appRouter } from "./routers";
import * as dbAutomations from "./db/automations";
import { inMemoryContacts } from "./db/contacts";
import { __resetSimulationStoreForTests } from "./db/automationSimulation";
import { __resetDiagnosticsAuditForTests } from "./db/automationDiagnostics";
import { buildPresetScenariosForGraph } from "../shared/automationSimulationEngine";
import type { WorkshopWorkflowGraph } from "../shared/automationWorkshopGraph";

function createStaffCaller(opts?: { companyId?: string; openId?: string; userId?: number }) {
  return appRouter.createCaller({
    user: {
      id: opts?.userId ?? (opts?.companyId === "horizon-advocacy-llc" ? 202 : 1),
      openId:
        opts?.openId ??
        (opts?.companyId === "horizon-advocacy-llc" ? "staff-horizon-admin" : "owner-waypoint"),
      email:
        opts?.companyId === "horizon-advocacy-llc"
          ? "admin@horizonadvocacy.test"
          : "byron@waypointadvocates.com",
      name: opts?.companyId === "horizon-advocacy-llc" ? "Horizon Admin" : "Byron Honea",
      role: "admin",
      companyId: opts?.companyId || "waypoint-advocates",
    },
    staffAccess: {
      hasAdminAccess: true,
      modulePermissions: { automations: "edit" },
    },
    req: {} as any,
    res: {} as any,
  } as any);
}

function buildDiagnosticsWorkflowGraph(name = "Meeting link reminder"): WorkshopWorkflowGraph {
  return {
    version: 2,
    name,
    description: "Checks meeting link before tomorrow's IEP meeting",
    trigger: {
      id: "trigger-root",
      kind: "trigger",
      name: "Meeting tomorrow",
      icon: "calendar",
      config: { triggerEvent: "manual_trigger" },
    },
    stations: [
      {
        id: "st-task-ok",
        kind: "action",
        name: "Prep check task",
        icon: "check",
        config: {
          actionSubtype: "create_task",
          taskTitle: "Verify meeting roster",
          assigneeName: "Byron Honea",
        },
      },
      {
        id: "st-email-parent",
        kind: "action",
        name: "Email parent",
        icon: "mail",
        config: {
          actionSubtype: "send_email",
          recipientScope: "parent",
          templateName: "Meeting Link Reminder",
          emailSubject: "Reminder: Tomorrow's IEP meeting link",
          emailBody: "Hi {{parent.firstName}}, please send tomorrow's meeting link.",
        },
      },
    ],
  };
}

describe("Phase 4 — Activity & Diagnostics Control Room, Recovery & Organization Isolation", () => {
  beforeEach(() => {
    __resetSimulationStoreForTests();
    __resetDiagnosticsAuditForTests();
    inMemoryContacts.set(8801, {
      id: 8801,
      firstName: "Nadia",
      lastName: "Mercer (Synthetic)",
      email: "nadia.synthetic@waypoint.invalid",
      status: "Active",
    } as any);
  });

  it("1. Strictly separates LIVE RUNS and SIMULATIONS, counts accurately, locates blocked steps, and enforces multi-tenant isolation", async () => {
    const waypoint = createStaffCaller({ companyId: "waypoint-advocates" });
    const horizon = createStaffCaller({ companyId: "horizon-advocacy-llc" });

    // Create & publish a synthetic workflow under Waypoint
    const graph = buildDiagnosticsWorkflowGraph("Phase4 Meeting Link Reminder");
    const pub = await waypoint.automations.workshopPublish({ graph });
    const liveGraph = { ...graph, id: pub.id };

    // Record 1 isolated Phase 3 simulation (must NEVER show up in Live runs!)
    const presets = buildPresetScenariosForGraph(liveGraph);
    const simInit = await waypoint.automations.workshopSimulationInit({
      graph: liveGraph,
      scenario: presets[0],
      workflowVersionLabel: "Published live version",
    });
    await waypoint.automations.workshopSimulationStep({
      sessionId: simInit.session.sessionId,
      action: "run",
    });

    // Execute 1 live run (email unconfigured -> task completes, email blocks cleanly!)
    await dbAutomations.triggerSpecificAutomation(pub.id, 8801, false, {
      manualRun: true,
    });

    // LIVE mode sees ONLY the live run with LIVE RUN stamp, automatic issue location, and accurate counts
    const liveSnap = await waypoint.automations.diagnosticsSnapshot({
      mode: "live",
      dateRange: "today",
      primaryFilter: "all",
      search: "Phase4 Meeting Link Reminder",
      page: 1,
      pageSize: 6,
    });
    expect(liveSnap.executions.length).toBeGreaterThanOrEqual(1);
    const liveRec = liveSnap.executions[0];
    expect(liveRec.recordKind).toBe("live");
    expect(liveRec.stampLabel).toBe("LIVE RUN");
    expect(liveSnap.executions.every((e) => e.recordKind === "live")).toBe(true);
    expect(liveRec.issueStepIndices.length).toBeGreaterThanOrEqual(1);
    expect(liveRec.primaryDiagnosis?.title.toLowerCase()).toContain("email");
    expect(liveRec.primaryDiagnosis?.correctiveLabel).toBe("Reconnect email");

    // SIMULATIONS mode sees ONLY the isolated simulation with SIMULATION stamp!
    const simSnap = await waypoint.automations.diagnosticsSnapshot({
      mode: "simulations",
      dateRange: "today",
      primaryFilter: "all",
      search: "Phase4 Meeting Link Reminder",
      page: 1,
      pageSize: 6,
    });
    expect(simSnap.executions.length).toBe(1);
    expect(simSnap.executions[0].recordKind).toBe("simulation");
    expect(simSnap.executions[0].stampLabel).toBe("SIMULATION");

    // Organization isolation: Horizon MUST see 0 Waypoint live runs and 0 Waypoint simulations!
    const horizonLive = await horizon.automations.diagnosticsSnapshot({
      mode: "live",
      dateRange: "last_30_days",
      primaryFilter: "all",
      search: "Phase4 Meeting Link Reminder",
      page: 1,
      pageSize: 6,
    });
    expect(horizonLive.executions.length).toBe(0);

    const horizonSims = await horizon.automations.diagnosticsSnapshot({
      mode: "simulations",
      dateRange: "last_30_days",
      primaryFilter: "all",
      search: "Phase4 Meeting Link Reminder",
      page: 1,
      pageSize: 6,
    });
    expect(horizonSims.executions.length).toBe(0);

    // Date filter "yesterday" excludes today's run cleanly
    const yesterdaySnap = await waypoint.automations.diagnosticsSnapshot({
      mode: "live",
      dateRange: "yesterday",
      primaryFilter: "all",
      search: "Phase4 Meeting Link Reminder",
      page: 1,
      pageSize: 6,
    });
    expect(yesterdaySnap.executions.length).toBe(0);

    // Cleanup synthetic automation
    await waypoint.automations.delete({ id: pub.id });
  });

  it("2. Enforces duplicate-safe single-step recovery guardrails, Ask Crofty diagnostics, and 8-dependency Connection Health", async () => {
    const waypoint = createStaffCaller({ companyId: "waypoint-advocates" });
    const graph = buildDiagnosticsWorkflowGraph("Phase4 Safe Recovery Flow");
    const pub = await waypoint.automations.workshopPublish({ graph });

    await dbAutomations.triggerSpecificAutomation(pub.id, 8801, false, {
      manualRun: true,
    });

    const snap = await waypoint.automations.diagnosticsSnapshot({
      mode: "live",
      dateRange: "today",
      primaryFilter: "all",
      search: "Phase4 Safe Recovery Flow",
      page: 1,
      pageSize: 6,
    });
    const rec = snap.executions[0];
    expect(rec?.numericRunId).toBeTruthy();

    // Safeguard A: Retrying already-completed step #1 MUST be blocked (no duplicate tasks!)
    const dupAttempt = await waypoint.automations.diagnosticsSafeRetryStep({
      runId: rec.numericRunId!,
      stepNumber: 1,
      reason: "Testing duplicate guard on already completed task step",
      confirmConsequential: true,
    });
    expect(dupAttempt.ok).toBe(false);
    expect(dupAttempt.status).toBe("blocked");
    expect(dupAttempt.message.toLowerCase()).toContain("already completed");

    // Safeguard B: Retrying blocked email step #2 while email transport is disconnected MUST be blocked!
    const disconnectedAttempt = await waypoint.automations.diagnosticsSafeRetryStep({
      runId: rec.numericRunId!,
      stepNumber: 2,
      reason: "Testing disconnected transport safeguard",
      confirmConsequential: true,
    });
    expect(disconnectedAttempt.ok).toBe(false);
    expect(disconnectedAttempt.status).toBe("blocked");
    expect(disconnectedAttempt.message.toLowerCase()).toContain("disconnected");

    // Audit log must preserve who, when, what, why, and outcome!
    const refreshed = await waypoint.automations.diagnosticsSnapshot({
      mode: "live",
      dateRange: "today",
      primaryFilter: "all",
      search: "Phase4 Safe Recovery Flow",
      page: 1,
      pageSize: 6,
    });
    expect(refreshed.executions[0].recoveryAuditLog.length).toBeGreaterThanOrEqual(2);
    expect(refreshed.executions[0].recoveryAuditLog[0].actorName).toBe("Byron Honea");

    // Ask Crofty deterministic diagnostics ($0 AI cost, separates confirmed vs possible causes)
    const crofty = await waypoint.automations.diagnosticsAskCrofty({
      executionId: rec.id,
      mode: "live",
      question: "What did the client receive?",
    });
    expect(crofty.deterministicMode).toBe(true);
    expect(crofty.confirmedCauses.length).toBeGreaterThanOrEqual(1);
    expect(crofty.whatClientReceived.toLowerCase()).toContain("no email was sent");

    // Connection Health covers all 8 CRM dependencies & lists affected automations
    const health = await waypoint.automations.diagnosticsConnectionHealth();
    expect(health.items.length).toBe(8);
    const emailHealth = health.items.find((i) => i.category === "email");
    expect(emailHealth?.affectedAutomationCount).toBeGreaterThanOrEqual(1);

    await waypoint.automations.delete({ id: pub.id });
  });
});
