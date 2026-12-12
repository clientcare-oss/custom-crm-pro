import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";
import { inMemoryContacts } from "./db/contacts";
import { __setMockEmailTransportForTests } from "./_core/email";
import {
  __resetAutomationsStateForTests,
  triggerSpecificAutomation,
} from "./db/automations";
import {
  buildAutomationFloorGraph,
  formatLastRunLabel,
  type StoredStepBranching,
} from "../shared/automationFactoryGraph";

function createTestContext(user: {
  id: number;
  openId: string;
  name: string;
  email: string;
  role: "admin" | "user" | "client";
  companyId?: string;
}): TrpcContext {
  return {
    user: {
      ...user,
      loginMethod: "clerk",
      createdAt: new Date(),
      updatedAt: new Date(),
      lastSignedIn: new Date(),
    } as any,
    req: { headers: {}, cookies: {} } as any,
    res: { clearCookie: () => {}, cookie: () => {} } as any,
  };
}

describe("Automation Factory Uplift — Phase 1: Factory Floor Acceptance Suite", () => {
  const waypointAdmin = appRouter.createCaller(
    createTestContext({
      id: 9060114,
      openId: "user_3HamsO4oLoKLKOnDi9BR16e6RZW",
      name: "Byron Honea",
      email: "byron@waypointadvocates.com",
      role: "admin",
      companyId: "waypoint-advocates",
    })
  );

  const otherCompanyAdmin = appRouter.createCaller(
    createTestContext({
      id: 9060249,
      openId: "user_3HELy6EVi_kyle_atkins",
      name: "Dana Mercer",
      email: "kyle@waypointadvocates.com",
      role: "admin",
      companyId: "horizon-advocacy-llc",
    })
  );

  const clientCaller = appRouter.createCaller(
    createTestContext({
      id: 77701,
      openId: "parent-portal-77701",
      name: "Parent Portal User",
      email: "parent@example.com",
      role: "client",
      companyId: "waypoint-advocates",
    })
  );

  beforeEach(() => {
    __resetAutomationsStateForTests();
    __setMockEmailTransportForTests(null);
    inMemoryContacts.set(999101, {
      id: 999101,
      ownerId: 9060114,
      firstName: "Synthetic",
      lastName: "Family",
      email: "synthetic.family@example.invalid",
      contactType: "student",
      timezone: "America/New_York",
    } as any);
  });

  afterEach(() => {
    __setMockEmailTransportForTests(null);
    inMemoryContacts.delete(999101);
  });

  it("1. Enforces strict company-level isolation and never populates new companies with fictional active workflows", async () => {
    const wpFloor = await waypointAdmin.automations.factoryFloor();
    expect(wpFloor.companyId).toBe("waypoint-advocates");
    expect(wpFloor.automations.length).toBeGreaterThanOrEqual(9);
    expect(wpFloor.canEdit).toBe(true);

    // Brand-new purchasing company starts with an empty, quiet production floor
    const otherFloor = await otherCompanyAdmin.automations.factoryFloor();
    expect(otherFloor.companyId).toBe("horizon-advocacy-llc");
    expect(otherFloor.automations.length).toBe(0);
    expect(otherFloor.counts.all).toBe(0);
    expect(otherFloor.counts.running).toBe(0);

    // Create a workflow in otherCompanyAdmin and confirm complete isolation both ways
    const createdOther = await otherCompanyAdmin.automations.save({
      name: "Horizon Intake Line",
      description: "Private to Horizon",
      triggerEvent: "lead_form_submitted",
      isActive: false,
      steps: [
        {
          type: "task",
          title: "Review Horizon inquiry",
          delayValue: 0,
          delayUnit: "minutes",
          delayAnchor: "after_trigger",
          config: { taskTitle: "Review inquiry", taskPriority: "high" },
        },
      ],
    });

    const otherFloorAfter = await otherCompanyAdmin.automations.factoryFloor();
    expect(otherFloorAfter.automations.map((a) => a.name)).toEqual(["Horizon Intake Line"]);
    expect(otherFloorAfter.counts.draft).toBe(1);

    // Waypoint cannot see Horizon's line
    const wpFloorAfter = await waypointAdmin.automations.factoryFloor();
    expect(wpFloorAfter.automations.some((a) => a.id === createdOther.id)).toBe(false);

    // Horizon cannot read, rename, archive, or delete Waypoint's line #1001
    const crossGet = await otherCompanyAdmin.automations.get({ id: 1001 });
    expect(crossGet).toBeNull();
    await expect(
      otherCompanyAdmin.automations.rename({ id: 1001, name: "Hijacked" })
    ).rejects.toThrow();
    await expect(otherCompanyAdmin.automations.delete({ id: 1001 })).rejects.toThrow();

    // Parent portal user is strictly blocked from Factory Floor
    await expect(clientCaller.automations.factoryFloor()).rejects.toThrow();
  });

  it("2. Reports branch-specific maintenance health honestly and never gives a broken enabled workflow a green light", async () => {
    const branchingConfig: StoredStepBranching = {
      mode: "binary",
      question: "Link received?",
      compactSummaryLabel: "Link missing",
      compactSummaryIcon: "link",
      branches: [
        {
          id: "yes",
          label: "YES",
          tone: "yes",
          nodes: [
            {
              id: "node-confirm-meeting",
              kind: "action",
              label: "Confirm meeting",
              actionType: "task",
              icon: "check",
            },
          ],
        },
        {
          id: "no",
          label: "NO",
          tone: "no",
          nodes: [
            {
              id: "node-email-parent",
              kind: "action",
              label: "Email parent",
              actionType: "email",
              icon: "mail",
            },
          ],
        },
      ],
    };

    const saved = await otherCompanyAdmin.automations.save({
      name: "Meeting link reminder",
      description: "Checks whether the video meeting link was received before tomorrow's session.",
      triggerEvent: "meeting_scheduled",
      isActive: true,
      triggerConfig: { compactTriggerLabel: "Meeting tomorrow" },
      steps: [
        {
          type: "email",
          title: "Link received check",
          delayValue: 1,
          delayUnit: "days",
          delayAnchor: "before_event",
          config: { branching: branchingConfig },
        },
      ],
    });

    // Without Gmail configured: enabled workflow MUST be Amber / Needs attention, NOT Green!
    const floorDisconnected = await otherCompanyAdmin.automations.factoryFloor();
    const line = floorDisconnected.automations.find((a) => a.id === saved.id)!;
    expect(line).toBeDefined();
    expect(line.configState).toBe("enabled");
    expect(line.healthState).toBe("missing_connection");
    expect(line.pilotLight).toBe("amber");
    expect(line.statusLabel).toBe("Needs attention");
    expect(line.filterBucket).toBe("needs_attention");
    expect(floorDisconnected.counts.needsAttention).toBe(1);
    expect(floorDisconnected.counts.running).toBe(0);

    // Verify branch-specific attachment: ONLY NO branch carries Email disconnected; YES stays healthy
    const graph = buildAutomationFloorGraph(line, line.issues);
    expect(graph.compact.hasExpandableContent).toBe(true);
    expect(graph.compact.hasDecisions).toBe(true);
    const decision = graph.expanded.find((i) => i.kind === "decision");
    expect(decision && decision.kind === "decision").toBe(true);
    if (decision && decision.kind === "decision") {
      expect(decision.question).toBe("Link received?");
      const yesBranch = decision.branches.find((b) => b.label === "YES")!;
      const noBranch = decision.branches.find((b) => b.label === "NO")!;
      expect(yesBranch.tone).toBe("yes");
      expect(noBranch.tone).toBe("no");
      expect(yesBranch.issues.length).toBe(0);
      expect(noBranch.issues.length).toBe(1);
      expect(noBranch.issues[0].code).toBe("email_disconnected");
      expect(noBranch.issues[0].actionHref).toBe("/integrations?returnTo=/automations");
    }

    // Once email transport is configured, maintenance flag clears and line becomes Green / Running
    __setMockEmailTransportForTests(async () => ({
      sent: true,
      status: "submitted_to_provider",
      messageId: "mock-id",
    }));
    const floorConnected = await otherCompanyAdmin.automations.factoryFloor();
    const lineHealthy = floorConnected.automations.find((a) => a.id === saved.id)!;
    expect(lineHealthy.pilotLight).toBe("green");
    expect(lineHealthy.statusLabel).toBe("Running");
    expect(lineHealthy.issues.length).toBe(0);
    expect(floorConnected.counts.running).toBe(1);
    expect(floorConnected.counts.needsAttention).toBe(0);
  });

  it("3. Supports multi-outcome decisions, nested conditions, and existing hasCondition without inventing fake branches", () => {
    // A. Pure linear 2-step workflow -> ZERO invented decision gates
    const linearGraph = buildAutomationFloorGraph({
      id: 1,
      name: "Simple linear intake",
      triggerEvent: "lead_form_submitted",
      isActive: true,
      steps: [
        { type: "email", title: "Send welcome email", delayValue: 0, delayUnit: "minutes", delayAnchor: "after_trigger" },
        { type: "file", title: "Assign intake form", delayValue: 0, delayUnit: "minutes", delayAnchor: "after_trigger" },
      ],
    });
    expect(linearGraph.compact.hasDecisions).toBe(false);
    expect(linearGraph.compact.parcels.map((p) => p.label)).toEqual([
      "New inquiry",
      "Send welcome email",
      "Assign intake form",
    ]);

    // B. Existing step filter `hasCondition: true` -> faithful binary YES/NO gate
    const condGraph = buildAutomationFloorGraph({
      id: 2,
      name: "IEP tag follow-up",
      triggerEvent: "tags_added",
      isActive: true,
      steps: [
        {
          type: "task",
          title: "Prepare IEP audit",
          delayValue: 0,
          delayUnit: "minutes",
          delayAnchor: "after_trigger",
          config: {
            hasCondition: true,
            conditionField: "student_tag",
            conditionOperator: "contains",
            conditionValue: "IEP",
          },
        },
      ],
    });
    expect(condGraph.compact.hasDecisions).toBe(true);
    const condDecision = condGraph.expanded.find((i) => i.kind === "decision");
    expect(condDecision && condDecision.kind === "decision").toBe(true);
    if (condDecision && condDecision.kind === "decision") {
      expect(condDecision.question).toBe("Student tag has IEP?");
      expect(condDecision.branches.map((b) => b.label)).toEqual(["YES", "NO"]);
    }

    // C. Multi-outcome + Nested condition workflow
    const multiBranching: StoredStepBranching = {
      mode: "multi",
      question: "Discovery outcome?",
      branches: [
        {
          id: "enroll",
          label: "Ready to enroll",
          tone: "yes",
          nodes: [
            {
              id: "n-send-agreement",
              kind: "action",
              label: "Send agreement",
              actionType: "file",
              icon: "contract",
            },
          ],
        },
        {
          id: "needs-time",
          label: "Needs more time",
          tone: "gold",
          nodes: [
            { id: "n-wait-14", kind: "wait", label: "Wait 14 days", icon: "clock" },
            {
              id: "n-nested-check",
              kind: "decision",
              label: "Replied?",
              question: "Replied to check-in?",
              branchMode: "binary",
              branches: [
                {
                  id: "nested-yes",
                  label: "YES",
                  tone: "yes",
                  nodes: [{ id: "n-book", kind: "action", label: "Book follow-up", actionType: "task", icon: "calendar" }],
                },
                {
                  id: "nested-no",
                  label: "NO",
                  tone: "no",
                  endsWorkflow: true,
                  nodes: [{ id: "n-call", kind: "action", label: "Create call task", actionType: "task", icon: "phone" }],
                },
              ],
            },
          ],
        },
        {
          id: "not-interested",
          label: "Not interested",
          tone: "slate",
          endsWorkflow: true,
          nodes: [],
        },
        {
          id: "unable-reach",
          label: "Unable to reach",
          tone: "no",
          isFallback: true,
          nodes: [{ id: "n-retry-call", kind: "action", label: "Create callback task", actionType: "task", icon: "phone" }],
        },
      ],
    };

    const multiGraph = buildAutomationFloorGraph({
      id: 3,
      name: "Discovery follow-up router",
      triggerEvent: "stage_changed",
      isActive: true,
      steps: [{ type: "task", title: "Route discovery outcome", config: { branching: multiBranching } }],
    });

    const multiDec = multiGraph.expanded.find((i) => i.kind === "decision");
    expect(multiDec && multiDec.kind === "decision").toBe(true);
    if (multiDec && multiDec.kind === "decision") {
      expect(multiDec.mode).toBe("multi");
      expect(multiDec.branches.length).toBe(4);
      expect(multiDec.branches.map((b) => b.label)).toEqual([
        "Ready to enroll",
        "Needs more time",
        "Not interested",
        "Unable to reach",
      ]);
      // Empty branch gets explicit completion marker
      const notInt = multiDec.branches[2];
      expect(notInt.items[0].kind).toBe("end");
      // Nested decision preserved inside "Needs more time"
      const nested = multiDec.branches[1].items.find((i) => i.kind === "decision");
      expect(nested && nested.kind === "decision" && nested.question).toBe("Replied to check-in?");
    }
  });

  it("4. Supports Pause/Resume, Rename, Archive, and calculates real Today stats & Last Run timestamps", async () => {
    expect(formatLastRunLabel(null)).toBe("Never run");

    const saved = await otherCompanyAdmin.automations.save({
      name: "Manual check task",
      description: "Creates an internal check task.",
      triggerEvent: "manual_trigger",
      isActive: true,
      steps: [
        {
          type: "task",
          title: "Create follow-up task",
          delayValue: 0,
          delayUnit: "minutes",
          delayAnchor: "after_trigger",
          config: { taskTitle: "Follow up on case", taskPriority: "medium" },
        },
      ],
    });

    // Execute 1 live internal task run (zero external emails sent!)
    await triggerSpecificAutomation(saved.id, 999101, false, {
      eventKey: "test-today-run-1",
    });
    // Execute 1 simulated dry-run (must NOT inflate Today stats!)
    await triggerSpecificAutomation(saved.id, 999101, true, {
      eventKey: "test-dry-run-1",
    });

    const floor1 = await otherCompanyAdmin.automations.factoryFloor();
    expect(floor1.todaySummary.successfulRuns).toBe(1);
    expect(floor1.todaySummary.failedRuns).toBe(0);
    const line1 = floor1.automations.find((a) => a.id === saved.id)!;
    expect(line1.lastRunAt).not.toBeNull();
    expect(line1.todaySuccessCount).toBe(1);

    // Pause -> becomes Paused (unlit pilot light), NOT Draft
    await otherCompanyAdmin.automations.toggleActive({ id: saved.id, isActive: false });
    const floorPaused = await otherCompanyAdmin.automations.factoryFloor();
    const pausedLine = floorPaused.automations.find((a) => a.id === saved.id)!;
    expect(pausedLine.configState).toBe("paused");
    expect(pausedLine.pilotLight).toBe("unlit");
    expect(floorPaused.counts.paused).toBe(1);

    // Rename
    await otherCompanyAdmin.automations.rename({ id: saved.id, name: "Renamed check task" });
    const floorRenamed = await otherCompanyAdmin.automations.factoryFloor();
    expect(floorRenamed.automations.find((a) => a.id === saved.id)?.name).toBe(
      "Renamed check task"
    );

    // Archive -> excluded from `counts.all`, counted in `counts.archived`
    await otherCompanyAdmin.automations.archive({ id: saved.id, archived: true });
    const floorArchived = await otherCompanyAdmin.automations.factoryFloor();
    expect(floorArchived.counts.all).toBe(0);
    expect(floorArchived.counts.archived).toBe(1);
  });
});
