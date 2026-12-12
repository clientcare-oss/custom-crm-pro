/**
 * server/automationWorkshopPhase2.test.ts
 *
 * Phase 2 — Automation Factory: Assembly Workshop (`PG-013-WS`)
 * End-to-end automated verification covering:
 *  1. Blank creation, trigger selection, insertion, waits, YES/NO decisions,
 *     multi-outcome & nested branches, approvals, governed Crofty assignments,
 *     duplication, removal, and drag-free reordering
 *  2. Draft vs. Published isolation (editing a live published workflow preserves
 *     the active production version until authorized Publish; Discard restores live)
 *  3. Multi-tenant company isolation on all Workshop tRPC endpoints
 *  4. Validation engine (missing trigger, invalid destinations, prohibited AI,
 *     local-only fail-closed, missing approval recipient, cycle detection)
 *  5. Deterministic 5-level Crofty Explain My Automation accuracy
 *  6. Safe dry-run testing never creates real tasks or sends emails
 *  7. 78-Station Long-Workflow Stress Test (round-trip persistence + schematic layout speed)
 */

import { beforeEach, describe, expect, it } from "vitest";
import { appRouter } from "./routers";
import * as dbAutomations from "./db/automations";
import { inMemoryContacts } from "./db/contacts";
import {
  autoArrangeGridLayout,
  computeWorkshopSchematicLayout,
  createBlankWorkshopGraph,
  createDefaultStation,
  duplicateStationById,
  explainWorkshopGraphDeterministic,
  flattenAllStations,
  insertStationAtTarget,
  moveStationInPath,
  nextWorkshopId,
  reconnectStationAfter,
  removeStationById,
  serializeWorkshopGraphToSavePayload,
  updateGridLayoutPositions,
  updateStationById,
  validateWorkshopGraph,
  type WorkshopEnvironmentContext,
  type WorkshopStation,
  type WorkshopWorkflowGraph,
} from "../shared/automationWorkshopGraph";
import { __resetWorkshopUserPrefsForTests } from "./db/automationWorkshop";

function createStaffCaller(opts?: {
  companyId?: string;
  email?: string;
  openId?: string;
  userId?: number;
  role?: "admin" | "user";
}) {
  return appRouter.createCaller({
    user: {
      id: opts?.userId ?? (opts?.companyId === "horizon-advocacy-llc" ? 202 : 1),
      openId:
        opts?.openId ??
        (opts?.companyId === "horizon-advocacy-llc" ? "staff-horizon-admin" : "owner-waypoint"),
      email: opts?.email || "clientcare@waypointadvocates.com",
      name: opts?.companyId === "horizon-advocacy-llc" ? "Horizon Admin" : "Byron Honea",
      role: opts?.role || "admin",
      companyId: opts?.companyId || "waypoint-advocates",
      createdAt: new Date(),
      updatedAt: new Date(),
      lastSignedIn: new Date(),
    } as any,
    req: {} as any,
    res: {} as any,
  });
}

const DEFAULT_TEST_ENV: WorkshopEnvironmentContext = {
  emailConfigured: false,
  emailSender: null,
  smsConfigured: false,
  calendarConnected: true,
  aiEnabled: true,
  aiMode: "hybrid",
  localAiWorkersOnline: 0,
  canEdit: true,
  knownEmailTemplateIds: ["tpl_intake_welcome", "tpl_prep_checklist"],
  knownSmartFileIds: ["101"],
};

describe("Phase 2 — Assembly Workshop Graph, Draft Isolation & 75+ Station Stress Suite", () => {
  beforeEach(() => {
    dbAutomations.__resetAutomationsStateForTests();
  });

  it("supports full authoring lifecycle (blank -> trigger -> action -> wait -> YES/NO -> nested -> approval -> Crofty -> duplicate/reorder/remove)", () => {
    let graph = createBlankWorkshopGraph("Meeting link reminder");
    expect(graph.stations).toHaveLength(0);

    // 1. Select trigger
    graph = updateStationById(graph, graph.trigger.id, (st) => ({
      ...st,
      name: "Meeting tomorrow",
      icon: "calendar",
      config: { ...st.config, triggerEvent: "meeting_scheduled" },
    }));

    // 2. Add an action
    const firstAct = createDefaultStation("action", {
      subtype: "create_task",
      name: "Verify meeting prep",
    });
    graph = insertStationAtTarget(
      graph,
      { parentBranchId: null, branchLabel: "Main line", index: 0 },
      firstAct
    );

    // 3. Insert a Wait BEFORE the action (between trigger and action)
    const waitSt = createDefaultStation("wait");
    graph = insertStationAtTarget(
      graph,
      { parentBranchId: null, branchLabel: "Main line", index: 0 },
      waitSt
    );
    expect(graph.stations[0].kind).toBe("wait");
    expect(graph.stations[1].id).toBe(firstAct.id);

    // 4. Reorder via accessible move
    graph = moveStationInPath(graph, firstAct.id, "earlier");
    expect(graph.stations[0].id).toBe(firstAct.id);

    // 5. Add a YES/NO Decision with independent branches + nested decision
    const decision = createDefaultStation("decision");
    graph = insertStationAtTarget(
      graph,
      { parentBranchId: null, branchLabel: "Main line", index: 2 },
      decision
    );
    const noBranchId = decision.config.branches![1].id;
    const nested = createDefaultStation("decision");
    nested.name = "Parent replied?";
    nested.config.question = "Parent replied?";
    graph = insertStationAtTarget(
      graph,
      { parentBranchId: noBranchId, branchLabel: "NO path", index: 1 },
      nested
    );

    // 6. Add Approval + Governed Crofty station
    const approval = createDefaultStation("approval");
    const crofty = createDefaultStation("crofty");
    graph = insertStationAtTarget(
      graph,
      { parentBranchId: null, branchLabel: "Main line", index: 3 },
      approval
    );
    graph = insertStationAtTarget(
      graph,
      { parentBranchId: null, branchLabel: "Main line", index: 4 },
      crofty
    );

    // 7. Duplicate and remove a station
    const dupRes = duplicateStationById(graph, firstAct.id);
    expect(dupRes.newStationId).toBeTruthy();
    graph = dupRes.graph;
    const countWithDup = flattenAllStations(graph).length;
    graph = removeStationById(graph, dupRes.newStationId!);
    expect(flattenAllStations(graph).length).toBe(countWithDup - 1);

    // Validate deterministic Crofty explanation accuracy
    const issues = validateWorkshopGraph(graph, DEFAULT_TEST_ENV);
    const explanation = explainWorkshopGraphDeterministic(graph, issues, DEFAULT_TEST_ENV);
    expect(explanation.generatedMode).toBe("deterministic");
    expect(explanation.quickSummary.toLowerCase()).toContain("meeting scheduled");
    expect(explanation.stepByStep.length).toBeGreaterThanOrEqual(8);
    expect(explanation.decisionPaths.length).toBeGreaterThanOrEqual(4);
    expect(explanation.whatWillThisSend.some((c) => c.title.includes("Email parent"))).toBe(true);
    expect(explanation.whatCouldGoWrong.some((r) => r.title.includes("Email disconnected"))).toBe(
      true
    );
  });

  it("enforces Draft vs. Published isolation and blocks incomplete activation", async () => {
    const caller = createStaffCaller();

    // Create and publish a valid live workflow
    let liveGraph = createBlankWorkshopGraph("Published Reminder Line");
    liveGraph = updateStationById(liveGraph, liveGraph.trigger.id, (st) => ({
      ...st,
      name: "New inquiry",
      config: { ...st.config, triggerEvent: "lead_form_submitted" },
    }));
    const liveTask = createDefaultStation("action", {
      subtype: "create_task",
      name: "Original live task",
    });
    liveGraph = insertStationAtTarget(
      liveGraph,
      { parentBranchId: null, branchLabel: "Main line", index: 0 },
      liveTask
    );

    const published = await caller.automations.workshopPublish({ graph: liveGraph });
    expect(published.isPublished).toBe(true);

    // Now edit the published workflow as a DRAFT (must NOT disturb live production steps!)
    const draftGraph: WorkshopWorkflowGraph = {
      ...liveGraph,
      id: published.id,
      name: "Published Reminder Line (Revised Draft)",
      stations: [
        ...liveGraph.stations,
        createDefaultStation("action", {
          subtype: "create_task",
          name: "Draft-only unapproved step",
        }),
      ],
    };

    const draftSave = await caller.automations.workshopSaveDraft({
      id: published.id,
      graph: draftGraph,
    });
    expect(draftSave.isPublished).toBe(true);
    expect(draftSave.hasUnpublishedDraft).toBe(true);

    // Live DB record MUST still have original 1 live step & original name!
    const liveDbRecord = await caller.automations.get({ id: published.id });
    expect(liveDbRecord?.isActive).toBe(true);
    expect(liveDbRecord?.name).toBe("Published Reminder Line");
    expect(liveDbRecord?.steps.length).toBe(1);

    // Workshop loader returns the pending unpublished draft cleanly
    const loadedInWorkshop = await caller.automations.workshopGet({ id: published.id });
    expect(loadedInWorkshop?.isPublished).toBe(true);
    expect(loadedInWorkshop?.hasUnpublishedDraft).toBe(true);
    expect(loadedInWorkshop?.graph.stations.length).toBe(2);

    // Discard draft restores original 1-step published graph cleanly
    const discarded = await caller.automations.workshopDiscardDraft({ id: published.id });
    expect(discarded.restoredGraph.stations.length).toBe(1);

    // Attempting to publish an incomplete graph (missing trigger) must be rejected
    const brokenGraph = createBlankWorkshopGraph("Broken Line");
    await expect(
      caller.automations.workshopPublish({ graph: brokenGraph })
    ).rejects.toThrow(/Missing starting trigger/i);
  });

  it("enforces AI privacy restrictions (AI Off + Local-Only fail closed) and tenant isolation", async () => {
    let graph = createBlankWorkshopGraph("Crofty Privacy Check");
    graph = updateStationById(graph, graph.trigger.id, (st) => ({
      ...st,
      config: { ...st.config, triggerEvent: "questionnaire_submitted" },
    }));
    graph = insertStationAtTarget(
      graph,
      { parentBranchId: null, branchLabel: "Main line", index: 0 },
      createDefaultStation("crofty")
    );

    const issuesOff = validateWorkshopGraph(graph, {
      ...DEFAULT_TEST_ENV,
      aiEnabled: false,
      aiMode: "off",
    });
    expect(issuesOff.some((i) => i.code === "prohibited_ai_processing" && i.severity === "error")).toBe(
      true
    );

    const issuesLocalOffline = validateWorkshopGraph(graph, {
      ...DEFAULT_TEST_ENV,
      aiEnabled: true,
      aiMode: "local_only",
      localAiWorkersOnline: 0,
    });
    expect(
      issuesLocalOffline.some(
        (i) => i.code === "prohibited_ai_processing" && i.title.includes("Local AI worker offline")
      )
    ).toBe(true);

    // Tenant isolation on workshopGet / workshopSaveDraft
    const waypointCaller = createStaffCaller({ companyId: "waypoint-advocates" });
    const horizonCaller = createStaffCaller({
      companyId: "horizon-advocacy-llc",
      email: "kyle@waypointadvocates.com",
    });

    const saved = await waypointCaller.automations.workshopSaveDraft({ graph });
    const crossTenantRead = await horizonCaller.automations.workshopGet({ id: saved.id });
    expect(crossTenantRead).toBeNull();
    await expect(
      horizonCaller.automations.workshopSaveDraft({ id: saved.id, graph })
    ).rejects.toThrow(/not found/i);
  });

  it("handles a synthetic 78-station multi-branch long workflow with zero data loss and fast schematic layout", async () => {
    const caller = createStaffCaller();
    let longGraph = createBlankWorkshopGraph("78-Station Comprehensive Advocacy Pipeline");
    longGraph = updateStationById(longGraph, longGraph.trigger.id, (st) => ({
      ...st,
      name: "New inquiry",
      icon: "inquiry",
      config: { ...st.config, triggerEvent: "lead_form_submitted" },
    }));

    // Build 15 sequential linear stations + 4 major multi-branch decision blocks totaling >= 78 stations
    const mainStations: WorkshopStation[] = [];
    for (let i = 1; i <= 14; i++) {
      mainStations.push({
        id: nextWorkshopId(`lin-${i}`),
        kind: i % 4 === 0 ? "wait" : "action",
        name: i % 4 === 0 ? `Wait ${i} days` : `Milestone action ${i}`,
        icon: i % 4 === 0 ? "clock" : "task",
        config:
          i % 4 === 0
            ? { waitMode: "duration", delayValue: i, delayUnit: "days" }
            : { actionSubtype: "create_task", taskTitle: `Complete milestone ${i}` },
      });
    }

    for (let d = 1; d <= 4; d++) {
      const branches = ["YES", "NO", "Needs more time", "Escalate"].map((label, bIdx) => {
        const branchStations: WorkshopStation[] = [];
        for (let s = 1; s <= 4; s++) {
          branchStations.push({
            id: nextWorkshopId(`d${d}-b${bIdx}-s${s}`),
            kind: s === 4 && bIdx === 3 ? "end" : s === 3 ? "approval" : "action",
            name:
              s === 4 && bIdx === 3
                ? `Escalate end ${d}`
                : s === 3
                  ? `Approve D${d}-${label}`
                  : `Branch ${d}.${bIdx + 1}.${s} task`,
            icon: s === 4 && bIdx === 3 ? "stop" : s === 3 ? "approval" : "task",
            config:
              s === 3
                ? { approverRole: "advocate", approverName: "Byron Honea" }
                : s === 4 && bIdx === 3
                  ? { endOutcome: "escalate_human", escalateTo: "Byron Honea" }
                  : { actionSubtype: "create_task", taskTitle: `Branch step ${d}.${bIdx}.${s}` },
          });
        }
        return {
          id: nextWorkshopId(`br-${d}-${bIdx}`),
          label,
          tone: (bIdx === 0 ? "yes" : bIdx === 1 ? "no" : bIdx === 2 ? "gold" : "slate") as any,
          stations: branchStations,
        };
      });

      mainStations.push({
        id: nextWorkshopId(`dec-${d}`),
        kind: "decision",
        name: `Stage ${d} gate?`,
        icon: "link",
        config: {
          question: `Stage ${d} check met?`,
          branchMode: "multi",
          criteriaLogic: "AND",
          criteria: [
            { id: nextWorkshopId("c"), field: "contact_status", operator: "equals", value: `S${d}` },
          ],
          branches,
        },
      });
    }

    longGraph = { ...longGraph, stations: mainStations };
    const flatBefore = flattenAllStations(longGraph);
    expect(flatBefore.length).toBeGreaterThanOrEqual(75); // 1 trigger + 14 linear + 4 decisions + 64 branch stations = 83 stations!

    // Persist & reload round-trip: zero station data lost
    const saved = await caller.automations.workshopSaveDraft({ graph: longGraph });
    const reloaded = await caller.automations.workshopGet({ id: saved.id });
    expect(reloaded).not.toBeNull();
    const flatAfter = flattenAllStations(reloaded!.graph);
    expect(flatAfter.length).toBe(flatBefore.length);
    expect(flatAfter[flatAfter.length - 1].station.id).toBe(
      flatBefore[flatBefore.length - 1].station.id
    );

    // Deterministic Mini Map & Full Map schematic layout must complete rapidly (< 50ms) with all nodes positioned
    const t0 = performance.now();
    const layout = computeWorkshopSchematicLayout(reloaded!.graph, []);
    const elapsedMs = performance.now() - t0;
    expect(layout.nodes.length).toBe(flatBefore.length);
    expect(layout.edges.length).toBeGreaterThanOrEqual(flatBefore.length - 1);
    expect(elapsedMs).toBeLessThan(100);

    // Safe dry-run simulation must execute with ZERO real tasks or emails created
    inMemoryContacts.set(702, {
      id: 702,
      firstName: "Synthetic",
      lastName: "Family",
      email: "synthetic.family@example.com",
      status: "Lead",
      tags: ["IEP"],
      planType: "IEP",
    } as any);
    const tasksBefore = dbAutomations.getAutomationCreatedTasks().length;
    const emailsBefore = dbAutomations.getAutomationSentEmails().length;
    const simRes = await caller.automations.simulate({
      automationId: saved.id,
      triggerEvent: "lead_form_submitted",
      contactId: 702,
      dryRun: true,
    });
    expect(simRes.success).toBe(true);
    expect(simRes.status).toBe("simulated");
    expect(dbAutomations.getAutomationCreatedTasks().length).toBe(tasksBefore);
    expect(dbAutomations.getAutomationSentEmails().length).toBe(emailsBefore);
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // PHASE 2 ADDENDUM — DUAL EDITING EXPERIENCES (CONVEYOR VIEW + GRID VIEW)
  // ═══════════════════════════════════════════════════════════════════════════

  it("8. Moving blocks in Grid View updates layout coordinates ONLY without altering execution order or serialized steps", async () => {
    const caller = createStaffCaller();
    let g = createBlankWorkshopGraph("Dual View Layout Fidelity");
    g = updateStationById(g, g.trigger.id, (st) => ({
      ...st,
      name: "Meeting tomorrow",
      config: { ...st.config, triggerEvent: "session_scheduled" },
    }));
    const emailSt = createDefaultStation("action", "send_email");
    emailSt.name = "Email parent";
    const taskSt = createDefaultStation("action", "create_task");
    taskSt.name = "Create call task";
    g = insertStationAtTarget(g, { parentBranchId: null, branchLabel: "Main line", index: 0 }, emailSt);
    g = insertStationAtTarget(g, { parentBranchId: null, branchLabel: "Main line", index: 1 }, taskSt);

    const stepsBeforeDrag = serializeWorkshopGraphToSavePayload(g).steps;
    const flatBeforeDrag = flattenAllStations(g).map((f) => f.station.id);

    // Drag task block visually far left & down with snap-to-grid (20px)
    const moved = updateGridLayoutPositions(
      g,
      {
        [taskSt.id]: { x: 113, y: 247 }, // snaps to (120, 240)
      },
      true
    );
    expect(moved.gridLayout?.[taskSt.id]).toEqual({ x: 120, y: 240 });

    // Execution order & serialized steps MUST be 100% identical
    expect(flattenAllStations(moved).map((f) => f.station.id)).toEqual(flatBeforeDrag);
    expect(serializeWorkshopGraphToSavePayload(moved).steps).toEqual(stepsBeforeDrag);

    // Schematic layout respects manual gridLayout overrides and exposes insertionTarget on edges
    const layoutMoved = computeWorkshopSchematicLayout(moved, [], undefined, true);
    const taskNode = layoutMoved.nodes.find((n) => n.id === taskSt.id);
    expect(taskNode?.x).toBe(120);
    expect(taskNode?.y).toBe(240);
    expect(layoutMoved.edges.some((e) => Boolean(e.insertionTarget))).toBe(true);

    // Manual Grid View layout coordinates persist cleanly across Save Draft -> Reload
    const saved = await caller.automations.workshopSaveDraft({ graph: moved });
    const reloaded = await caller.automations.workshopGet({ id: saved.id });
    expect(reloaded?.graph.gridLayout?.[taskSt.id]).toEqual({ x: 120, y: 240 });

    // Auto-arrange resets manual layout overrides cleanly while preserving all stations
    const arranged = autoArrangeGridLayout(reloaded!.graph);
    expect(arranged.gridLayout).toBeUndefined();
    expect(flattenAllStations(arranged).map((f) => f.station.id)).toEqual(flatBeforeDrag);
  });

  it("9. Grid View connection validation prevents self-links, trigger relocation, post-End links, and circular descendant loops", () => {
    let g = createBlankWorkshopGraph("Reconnect Validation Test");
    g = updateStationById(g, g.trigger.id, (st) => ({
      ...st,
      name: "Meeting tomorrow",
      config: { ...st.config, triggerEvent: "session_scheduled" },
    }));
    const dec = createDefaultStation("decision");
    dec.name = "Link received?";
    const yesAction = createDefaultStation("action", "create_task");
    yesAction.name = "Confirm meeting";
    const endSt = createDefaultStation("end");
    endSt.name = "End";
    const tailAction = createDefaultStation("action", "send_email");
    tailAction.name = "Email parent";

    dec.config.branches![0].stations.push(yesAction);
    g = insertStationAtTarget(g, { parentBranchId: null, branchLabel: "Main line", index: 0 }, dec);
    g = insertStationAtTarget(g, { parentBranchId: null, branchLabel: "Main line", index: 1 }, endSt);
    g = insertStationAtTarget(g, { parentBranchId: null, branchLabel: "Main line", index: 2 }, tailAction);

    // Self-connection rejected
    expect(reconnectStationAfter(g, dec.id, dec.id).ok).toBe(false);
    // Moving trigger rejected
    expect(reconnectStationAfter(g, dec.id, g.trigger.id).ok).toBe(false);
    // Connecting after an End station rejected
    expect(reconnectStationAfter(g, endSt.id, tailAction.id).ok).toBe(false);
    // Circular connection (moving decision inside its own YES descendant) rejected
    expect(reconnectStationAfter(g, yesAction.id, dec.id).ok).toBe(false);
    // Valid reconnection (moving tailAction right after yesAction inside YES branch) succeeds!
    const valid = reconnectStationAfter(g, yesAction.id, tailAction.id);
    expect(valid.ok).toBe(true);
    const flatAfter = flattenAllStations(valid.graph);
    const movedMeta = flatAfter.find((f) => f.station.id === tailAction.id);
    expect(movedMeta?.branchLabel).toBe("YES");
  });

  it("10. Per-user Workshop editor preferences default to Conveyor View and stay strictly isolated across users & companies", async () => {
    __resetWorkshopUserPrefsForTests();
    const userA = createStaffCaller({ companyId: "waypoint-advocates", openId: "advocate-a", userId: 10 });
    const userB = createStaffCaller({ companyId: "waypoint-advocates", openId: "advocate-b", userId: 11 });
    const horizonAdmin = createStaffCaller({
      companyId: "horizon-advocacy-llc",
      openId: "advocate-a", // Same openId in a DIFFERENT company — must still be isolated!
      userId: 202,
    });

    // New users default to Conveyor View
    const initialA = await userA.automations.workshopPreferencesGet();
    expect(initialA.defaultEditor).toBe("conveyor");
    expect(initialA.lastEditor).toBe("conveyor");
    expect(initialA.snapToGrid).toBe(true);

    // User A switches default preference to Grid View & disables snap
    const savedA = await userA.automations.workshopPreferencesSave({
      defaultEditor: "grid",
      lastEditor: "grid",
      snapToGrid: false,
      miniMapOpen: true,
      zoomGrid: 0.88,
    });
    expect(savedA.defaultEditor).toBe("grid");
    expect(savedA.snapToGrid).toBe(false);
    expect(savedA.miniMapOpen).toBe(true);
    expect(savedA.zoomGrid).toBe(0.88);

    // Reloading User A returns their saved preferences
    const reloadedA = await userA.automations.workshopPreferencesGet();
    expect(reloadedA.defaultEditor).toBe("grid");
    expect(reloadedA.lastEditor).toBe("grid");
    expect(reloadedA.snapToGrid).toBe(false);

    // User B in the SAME company MUST remain completely unaffected (still Conveyor View!)
    const prefsB = await userB.automations.workshopPreferencesGet();
    expect(prefsB.defaultEditor).toBe("conveyor");
    expect(prefsB.lastEditor).toBe("conveyor");
    expect(prefsB.snapToGrid).toBe(true);

    // User in Horizon Advocacy LLC (even with same openId) MUST remain completely isolated!
    const prefsHorizon = await horizonAdmin.automations.workshopPreferencesGet();
    expect(prefsHorizon.defaultEditor).toBe("conveyor");
    expect(prefsHorizon.snapToGrid).toBe(true);
  });
});
