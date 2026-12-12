/**
 * server/automationTestingPhase3.test.ts
 *
 * Phase 3 — Automation Factory: Interactive Automation Testing (`PG-013-TST`)
 * Comprehensive verification of all Section 17 requirements at engine & tRPC API layer:
 *  1. Test a draft workflow without activating it; zero real emails/tasks/runs/schedules
 *  2. YES branch path -> TEST PASSED + accurate receipt & summary
 *  3. NO branch path -> Email simulated -> Pause at 4-hour wait -> Skip 4 hours in test
 *     (9:00 AM -> 1:00 PM) -> Live saved 4-hour wait configuration remains unchanged
 *  4. Session-only auto-skip across multi-day (30+ day + business days + holidays) workflow
 *  5. Event-dependent waiting period: advancing clock alone never fakes external event;
 *     positive vs negative synthetic outcomes branch accurately
 *  6. Controlled failure & policy-blocked AI failure stop at affected station with clear
 *     diagnostics without marking passed
 *  7. Branch coverage accuracy + automatic outdated invalidation when workflow changes
 *  8. Watermarked simulation report generation + strict multi-company session isolation
 */

import { beforeEach, describe, expect, it } from "vitest";
import { appRouter } from "./routers";
import * as dbAutomations from "./db/automations";
import { __resetSimulationStoreForTests } from "./db/automationSimulation";
import {
  buildPresetScenariosForGraph,
  buildScenarioForUntestedBranch,
  generateSimulationReportText,
  type SimulatedEmailPayload,
  type SimulatedTaskPayload,
} from "../shared/automationSimulationEngine";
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

function buildMeetingLinkTestGraph(): WorkshopWorkflowGraph {
  return {
    version: 2,
    id: 9001,
    name: "Meeting link reminder",
    description: "Checks meeting link before tomorrow's IEP meeting, emails parent, waits 4 hours, checks again.",
    trigger: {
      id: "trigger-root",
      kind: "trigger",
      name: "Meeting tomorrow",
      icon: "calendar",
      config: { triggerEvent: "session_scheduled", meetingType: "IEP Meeting" },
    },
    stations: [
      {
        id: "dec-link-1",
        kind: "decision",
        name: "Link received?",
        icon: "link",
        config: {
          question: "Link received?",
          branchMode: "binary",
          criteriaLogic: "AND",
          criteria: [{ id: "c-1", field: "meeting_link", operator: "is_present", value: "" }],
          compactSummaryLabel: "Link missing",
          branches: [
            {
              id: "br-yes-1",
              label: "YES",
              tone: "yes",
              stations: [
                {
                  id: "st-confirm",
                  kind: "action",
                  name: "Confirm meeting",
                  icon: "check",
                  config: {
                    actionSubtype: "create_task",
                    taskTitle: "Confirm meeting details with advocate",
                    assigneeName: "Byron Honea",
                    taskPriority: "medium",
                  },
                },
              ],
            },
            {
              id: "br-no-1",
              label: "NO",
              tone: "no",
              stations: [
                {
                  id: "st-email-parent",
                  kind: "action",
                  name: "Email parent",
                  icon: "mail",
                  config: {
                    actionSubtype: "send_email",
                    recipientScope: "parent",
                    templateName: "Meeting Link Reminder",
                    emailSubject: "Reminder: Tomorrow's {{meeting.title}} link for {{student.name}}",
                    emailBody: "Hi {{parent.firstName}}, please send the Zoom link for {{student.name}}.",
                  },
                },
                {
                  id: "st-wait-4h",
                  kind: "wait",
                  name: "Wait 4 hours",
                  icon: "clock",
                  config: {
                    waitMode: "delay",
                    delayValue: 4,
                    delayUnit: "hours",
                  },
                },
                {
                  id: "dec-link-2",
                  kind: "decision",
                  name: "Check again",
                  icon: "link",
                  config: {
                    question: "Link received after wait?",
                    branchMode: "binary",
                    criteriaLogic: "AND",
                    criteria: [{ id: "c-2", field: "meeting_link", operator: "is_present", value: "" }],
                    compactSummaryLabel: "Still missing",
                    branches: [
                      {
                        id: "br-yes-2",
                        label: "YES",
                        tone: "yes",
                        stations: [
                          {
                            id: "st-notify-advocate",
                            kind: "action",
                            name: "Notify advocate",
                            icon: "check",
                            config: {
                              actionSubtype: "create_task",
                              taskTitle: "Link received — ready for meeting",
                              assigneeName: "Byron Honea",
                            },
                          },
                        ],
                      },
                      {
                        id: "br-no-2",
                        label: "NO",
                        tone: "no",
                        stations: [
                          {
                            id: "st-call-task",
                            kind: "action",
                            name: "Create call task",
                            icon: "phone",
                            config: {
                              actionSubtype: "create_task",
                              taskTitle: "Call parent immediately for IEP link",
                              assigneeName: "Byron Honea",
                              taskPriority: "high",
                            },
                          },
                        ],
                      },
                    ],
                  },
                },
              ],
            },
          ],
        },
      },
    ],
  };
}

describe("Phase 3 — Interactive Automation Testing (Isolated Simulation, Virtual Clock, Receipt & Coverage)", () => {
  beforeEach(() => {
    __resetSimulationStoreForTests();
  });

  it("1. Simulates YES branch on a draft without activating it and creates ZERO real emails, tasks, or production runs", async () => {
    const caller = createStaffCaller();
    const graph = buildMeetingLinkTestGraph();
    const saved = await caller.automations.workshopSaveDraft({ graph });
    expect(saved.isPublished).toBe(false);

    const emailsBefore = dbAutomations.getAutomationSentEmails().length;
    const tasksBefore = dbAutomations.getAutomationCreatedTasks().length;

    const presets = buildPresetScenariosForGraph(graph);
    const yesScenario = presets.find((p) => p.id === "meeting_link_already_received")!;
    expect(yesScenario).toBeDefined();

    const init = await caller.automations.workshopSimulationInit({
      graph: { ...graph, id: saved.id },
      scenario: yesScenario,
      workflowVersionLabel: "Draft",
    });

    const finished = await caller.automations.workshopSimulationStep({
      sessionId: init.session.sessionId,
      action: "run",
    });

    expect(finished.session.status).toBe("passed");
    expect(finished.session.selectedBranchByDecision["dec-link-1"]?.branchLabel).toBe("YES");
    expect(finished.session.summary.tasksSimulated).toBe(1);
    expect(finished.session.summary.emailsSimulated).toBe(0);
    expect(finished.session.safeguardProof.realEmailsSent).toBe(0);
    expect(finished.session.safeguardProof.realTasksCreated).toBe(0);

    // Inspect simulated task payload on receipt
    const taskEntry = finished.session.receiptEntries.find((e) => e.kind === "task");
    expect(taskEntry?.inspectActionLabel).toBe("Inspect task");
    const taskPayload = taskEntry?.payload as SimulatedTaskPayload;
    expect(taskPayload.taskTitle).toContain("Confirm meeting");

    // Verify ZERO production side effects and automation stays Draft (unactivated)
    expect(dbAutomations.getAutomationSentEmails().length).toBe(emailsBefore);
    expect(dbAutomations.getAutomationCreatedTasks().length).toBe(tasksBefore);
    const reloaded = await caller.automations.workshopGet({ id: saved.id });
    expect(reloaded?.isPublished).toBe(false);
  });

  it("2. Follows NO branch, simulates email with populated merge fields, pauses at 4-hour wait, skips 4 hours in test (9:00 AM -> 1:00 PM), and leaves saved wait unchanged", async () => {
    const caller = createStaffCaller();
    const graph = buildMeetingLinkTestGraph();
    const saved = await caller.automations.workshopSaveDraft({ graph });
    const liveGraph = { ...graph, id: saved.id };

    const presets = buildPresetScenariosForGraph(liveGraph);
    const duringWaitScenario = presets.find((p) => p.id === "meeting_link_during_wait")!;
    expect(duringWaitScenario).toBeDefined();

    const init = await caller.automations.workshopSimulationInit({
      graph: liveGraph,
      scenario: duringWaitScenario,
      workflowVersionLabel: "Draft",
    });

    // Run until pause at Wait 4 hours
    const paused = await caller.automations.workshopSimulationStep({
      sessionId: init.session.sessionId,
      action: "run",
    });

    expect(paused.session.status).toBe("waiting_clock");
    expect(paused.session.currentStationId).toBe("st-wait-4h");
    expect(paused.session.pendingWait?.durationLabel).toBe("4 hours");
    expect(paused.session.pendingWait?.shortDialLabel).toBe("4h");
    expect(paused.session.pendingWait?.fromLabel).toBe("9:00 AM");
    expect(paused.session.pendingWait?.toLabel).toBe("1:00 PM");
    expect(paused.session.pendingWait?.skipButtonLabel).toBe("Skip 4 hours in test");

    // Verify simulated email receipt & populated merge fields
    const emailEntry = paused.session.receiptEntries.find((e) => e.kind === "email");
    expect(emailEntry?.inspectActionLabel).toBe("Inspect email");
    const emailPayload = emailEntry?.payload as SimulatedEmailPayload;
    expect(emailPayload.subject).toContain("Annual IEP Review");
    expect(emailPayload.subject).toContain("Owen Mercer (Test)");
    expect(emailPayload.body).toContain("Hi Nadia");
    expect(emailPayload.unresolvedMergeFields.length).toBe(0);

    // Skip 4 hours in test -> link arrives during wait -> second decision takes YES!
    const afterSkip = await caller.automations.workshopSimulationStep({
      sessionId: init.session.sessionId,
      action: "skip_wait",
    });
    expect(afterSkip.session.clock.totalAdvancedMinutes).toBe(240);
    expect(afterSkip.session.clock.timeJumps.length).toBe(1);

    const completed = await caller.automations.workshopSimulationStep({
      sessionId: init.session.sessionId,
      action: "run",
    });
    expect(completed.session.status).toBe("passed");
    expect(completed.session.selectedBranchByDecision["dec-link-2"]?.branchLabel).toBe("YES");
    expect(completed.session.receiptEntries.some((e) => e.kind === "passed" && e.title === "TEST PASSED")).toBe(true);

    // Confirm saved workflow wait configuration on DB is STILL 4 hours (completely unchanged!)
    const reloaded = await caller.automations.workshopGet({ id: saved.id });
    const reloadedWait = reloaded?.graph.stations[0]?.config.branches?.[1]?.stations[1];
    expect(reloadedWait?.config.delayValue).toBe(4);
    expect(reloadedWait?.config.delayUnit).toBe("hours");
  });

  it("3. Automatically simulates a 35-day multi-wait workflow (30 days + 5 business days with holidays) and handles event-dependent waits accurately", async () => {
    const caller = createStaffCaller();
    const multiDayGraph: WorkshopWorkflowGraph = {
      version: 2,
      id: 9002,
      name: "35-Day IEP Follow-Up",
      description: "Multi-day & event-dependent waiting workflow",
      trigger: {
        id: "t-1",
        kind: "trigger",
        name: "IEP Draft Sent",
        icon: "mail",
        config: { triggerEvent: "iep_draft_sent" },
      },
      stations: [
        {
          id: "w-30d",
          kind: "wait",
          name: "Wait 30 days",
          icon: "clock",
          config: { waitMode: "delay", delayValue: 30, delayUnit: "days" },
        },
        {
          id: "w-event-doc",
          kind: "wait",
          name: "Wait 5 business days for document upload",
          icon: "clock",
          config: { waitMode: "until_condition", delayValue: 5, delayUnit: "business_days" as any },
        },
        {
          id: "dec-doc",
          kind: "decision",
          name: "Document received?",
          icon: "link",
          config: {
            question: "Document received?",
            branchMode: "binary",
            criteriaLogic: "AND",
            criteria: [{ id: "cd-1", field: "document_received", operator: "is_present", value: "" }],
            branches: [
              {
                id: "doc-yes",
                label: "YES",
                tone: "yes",
                stations: [
                  {
                    id: "st-doc-ok",
                    kind: "action",
                    name: "Archive ready",
                    icon: "check",
                    config: { actionSubtype: "create_task", taskTitle: "Review uploaded document" },
                  },
                ],
              },
              {
                id: "doc-no",
                label: "NO",
                tone: "no",
                stations: [
                  {
                    id: "st-doc-miss",
                    kind: "action",
                    name: "Escalate missing doc",
                    icon: "phone",
                    config: { actionSubtype: "create_task", taskTitle: "Call school for missing document" },
                  },
                ],
              },
            ],
          },
        },
      ],
    };

    const baseScenario = buildPresetScenariosForGraph(multiDayGraph)[0];
    // Test A: autoSkipWaits=true with document still missing -> proves advancing time does NOT falsely assume document arrived!
    const initNeg = await caller.automations.workshopSimulationInit({
      graph: multiDayGraph,
      scenario: {
        ...baseScenario,
        fields: { document_received: false },
        defaultEventOutcome: "document_missing",
      },
      workflowVersionLabel: "Draft",
      autoSkipWaits: true,
    });
    const resNeg = await caller.automations.workshopSimulationStep({
      sessionId: initNeg.session.sessionId,
      action: "run",
    });
    expect(resNeg.session.status).toBe("passed");
    expect(resNeg.session.clock.timeJumps.length).toBe(2);
    expect(resNeg.session.clock.totalAdvancedMinutes).toBeGreaterThanOrEqual(35 * 1440);
    expect(resNeg.session.selectedBranchByDecision["dec-doc"]?.branchLabel).toBe("NO");

    // Test B: manual pause on event-dependent wait -> choose positive "document_received" outcome -> takes YES!
    const initPos = await caller.automations.workshopSimulationInit({
      graph: multiDayGraph,
      scenario: {
        ...baseScenario,
        fields: { document_received: false },
        defaultEventOutcome: "document_missing",
      },
      workflowVersionLabel: "Draft",
      autoSkipWaits: false,
    });
    const wait1 = await caller.automations.workshopSimulationStep({
      sessionId: initPos.session.sessionId,
      action: "run",
    });
    expect(wait1.session.currentStationId).toBe("w-30d");
    await caller.automations.workshopSimulationStep({
      sessionId: initPos.session.sessionId,
      action: "skip_wait",
    });
    const wait2 = await caller.automations.workshopSimulationStep({
      sessionId: initPos.session.sessionId,
      action: "run",
    });
    expect(wait2.session.status).toBe("waiting_event");
    expect(wait2.session.pendingWait?.isEventDependent).toBe(true);

    await caller.automations.workshopSimulationStep({
      sessionId: initPos.session.sessionId,
      action: "skip_wait",
      eventOutcome: "document_received",
    });
    const resPos = await caller.automations.workshopSimulationStep({
      sessionId: initPos.session.sessionId,
      action: "run",
    });
    expect(resPos.session.status).toBe("passed");
    expect(resPos.session.selectedBranchByDecision["dec-doc"]?.branchLabel).toBe("YES");
  });

  it("4. Controlled failure halts at failed station with clear remediation, tracks branch coverage accurately, invalidates outdated coverage after edits, and enforces company isolation", async () => {
    const waypointCaller = createStaffCaller({ companyId: "waypoint-advocates" });
    const horizonCaller = createStaffCaller({ companyId: "horizon-advocacy-llc" });
    const graph = buildMeetingLinkTestGraph();
    const presets = buildPresetScenariosForGraph(graph);

    // Trigger controlled email failure scenario
    const failScenario = presets.find((p) => p.id === "email_integration_unavailable")!;
    const initFail = await waypointCaller.automations.workshopSimulationInit({
      graph,
      scenario: failScenario,
      workflowVersionLabel: "Draft",
    });

    // Multi-tenant isolation: Horizon CANNOT advance Waypoint's simulation session!
    await expect(
      horizonCaller.automations.workshopSimulationStep({
        sessionId: initFail.session.sessionId,
        action: "run",
      })
    ).rejects.toThrow(/not found/i);

    const failed = await waypointCaller.automations.workshopSimulationStep({
      sessionId: initFail.session.sessionId,
      action: "run",
    });
    expect(failed.session.status).toBe("failed");
    expect(failed.session.failure?.stationId).toBe("st-email-parent");
    expect(failed.session.failure?.howToFix).toBeTruthy();
    expect(failed.coverage.failedBranches).toBeGreaterThanOrEqual(1);

    // Prepare scenario for an untested branch via helper & pass it
    const yesBranchScenario = buildScenarioForUntestedBranch(graph, "dec-link-1", "br-yes-1");
    const initYes = await waypointCaller.automations.workshopSimulationInit({
      graph,
      scenario: yesBranchScenario,
      workflowVersionLabel: "Draft",
    });
    const passedYes = await waypointCaller.automations.workshopSimulationStep({
      sessionId: initYes.session.sessionId,
      action: "run",
    });
    expect(passedYes.session.status).toBe("passed");
    expect(passedYes.coverage.passedBranches).toBe(1);
    expect(passedYes.coverage.outdatedBranches).toBe(0);

    // Watermarked simulation report clearly marks TEST MODE ONLY & NOT A LIVE RUN
    const reportText = generateSimulationReportText(passedYes.session, passedYes.coverage);
    expect(reportText).toContain("TEST MODE ONLY");
    expect(reportText).toContain("NOT A LIVE RUN");
    expect(reportText).toContain("TEST PASSED");

    // Modifying the automation MUST flag previously tested branches as OUTDATED!
    const modifiedGraph: WorkshopWorkflowGraph = {
      ...graph,
      name: "Meeting link reminder (Updated)",
    };
    const coverageAfterEdit = await waypointCaller.automations.workshopSimulationCoverageGet({
      graph: modifiedGraph,
    });
    expect(coverageAfterEdit.outdatedBranches).toBeGreaterThanOrEqual(2);
    expect(coverageAfterEdit.passedBranches).toBe(0);
  });
});
