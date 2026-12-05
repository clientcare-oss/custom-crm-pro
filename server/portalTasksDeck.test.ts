import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildDefaultPortalTasks,
  formatPossessive,
  getStudentFirstName,
  inferTaskTypeFromText,
  mapRawPortalTasks,
  resolveTaskCtaLabel,
} from "../client/src/components/portal/tasks/portalTaskTypes";
import {
  computeDocketLayoutMetrics,
  DOCKET_ASPECT_RATIO,
} from "../client/src/components/portal/tasks/docketViewportFit";

describe("Portal Tasks — Admiralty Task Deck Helpers (PG-023-TSK)", () => {
  it("builds 5 default advocacy tasks starting with Task 2 ('Tell the school your advocate will attend') as first active item", () => {
    const tasks = buildDefaultPortalTasks("Liam Jenkins");
    expect(tasks).toHaveLength(5);

    const firstIncompleteIndex = tasks.findIndex((t) => !t.isCompleted);
    expect(firstIncompleteIndex).toBe(1);

    const task2 = tasks[1];
    expect(task2.title).toBe("Tell the school your advocate will attend");
    expect(task2.subtitle).toBe("Use the email we prepared for Liam's school.");
    expect(task2.eyebrow).toBe("Required");
    expect(task2.type).toBe("email");
    expect(resolveTaskCtaLabel(task2)).toBe("Open email template");
    expect(task2.payload?.emailBody).toContain("Liam's");
  });

  it("handles generic student names and names ending in 's' cleanly", () => {
    expect(getStudentFirstName("Student")).toBe("your child");
    expect(formatPossessive("your child")).toBe("your child's");
    expect(formatPossessive("Lucas")).toBe("Lucas'");
    expect(formatPossessive("Liam")).toBe("Liam's");
  });

  it("maps live backend portal task records with inferred action types and completion status", () => {
    const mapped = mapRawPortalTasks(
      [
        { id: 101, title: "Upload Psycho-Ed Evaluation PDF", status: "Done", priority: "High" },
        { id: 102, title: "Email notice that advocate will attend", status: "Todo", priority: "High" },
        { id: 103, title: "Paste Zoom meeting link", status: "In Progress", priority: "Low" },
      ],
      "Maya Brooks"
    );

    expect(mapped).toHaveLength(3);
    expect(mapped[0]).toMatchObject({ dbTaskId: 101, type: "upload", isCompleted: true });
    expect(mapped[1]).toMatchObject({ dbTaskId: 102, type: "email", isCompleted: false });
    expect(mapped[2]).toMatchObject({
      dbTaskId: 103,
      type: "meeting_link",
      eyebrow: "Optional",
      isCompleted: false,
    });
    expect(inferTaskTypeFromText("Review talking points")).toBe("general");
  });

  it("strictly respects Rule F — never outputs prohibited 'Master Coach' terminology", () => {
    const tasks = buildDefaultPortalTasks("Liam Jenkins");
    const serialized = JSON.stringify(tasks).toLowerCase();
    expect(serialized).not.toContain("master coach");
    expect(serialized).not.toContain("master iep coach");
  });

  it("fits the full 999:506 task docket in the first view with breathing room and keeps the next section below the fold", () => {
    const viewports = [
      { viewportHeight: 540, availableWidth: 920, headerHeight: 0, gap: 0 }, // desktop side-by-side
      { viewportHeight: 610, availableWidth: 980, headerHeight: 0, gap: 0 }, // laptop side-by-side
      { viewportHeight: 740, availableWidth: 1080, headerHeight: 0, gap: 0 }, // wide desktop side-by-side
      { viewportHeight: 640, availableWidth: 720, headerHeight: 72, gap: 14 }, // narrow stacked
    ];

    for (const vp of viewports) {
      const topPadding = 16;
      const breathing = 26;
      const metrics = computeDocketLayoutMetrics({
        viewportHeight: vp.viewportHeight,
        availableWidth: vp.availableWidth,
        headerHeight: vp.headerHeight,
        topPadding,
        headerToDocketGap: vp.gap,
        bottomBreathingRoom: breathing,
      });

      // Exact native 999:506 studio proportions preserved (within 1px integer rounding)
      expect(Math.abs(metrics.docketWidth / metrics.docketHeight - DOCKET_ASPECT_RATIO)).toBeLessThan(0.02);

      // Entire docket + breathing room fits cleanly inside first view without scrolling
      const docketBottom = topPadding + vp.headerHeight + vp.gap + metrics.docketHeight;
      expect(docketBottom + breathing).toBeLessThanOrEqual(vp.viewportHeight + 1);

      // Next section begins at or below viewportHeight (zero peeking above the fold)
      expect(topPadding + metrics.firstViewStageMinHeight).toBeGreaterThanOrEqual(vp.viewportHeight);
    }
  });

  it("includes cotton-paper list view and Return to list navigation while keeping TaskPaperListSheet compact", () => {
    const root = process.cwd();
    const listSheet = fs.readFileSync(
      path.join(root, "client/src/components/portal/tasks/TaskPaperListSheet.tsx"),
      "utf8"
    );
    const deck = fs.readFileSync(
      path.join(root, "client/src/components/portal/tasks/AdmiraltyTaskDeck.tsx"),
      "utf8"
    );
    const tab = fs.readFileSync(
      path.join(root, "client/src/components/portal/PortalTasksTab.tsx"),
      "utf8"
    );

    expect(listSheet.split(/\r?\n/).length).toBeLessThanOrEqual(200);
    expect(listSheet).toContain("task-deck-list-view");
    expect(listSheet).toContain("!task.isCompleted");
    expect(listSheet).toContain("adm-task-list-row-title");
    expect(deck).toContain("task-deck-return-list-btn");
    expect(deck).toContain("Back to list");
    expect(deck).toContain("adm-task-top-left-back-btn");
    expect(deck).toContain("adm-task-top-left-back-plate");
    expect(deck).toContain("/assets/portal-tasks/task-back-btn-plate.png");
    expect(deck).toContain("Select a task");
    expect(deck).toContain("to get started");
    expect(tab).toContain("pendingTasks={pendingTasks}");
    expect(tab).toContain("handleSelectFromList");
    expect(tab).toContain("handleReturnToList");

    const backPlatePath = path.join(root, "client/public/assets/portal-tasks/task-back-btn-plate.png");
    expect(fs.existsSync(backPlatePath)).toBe(true);
    expect(fs.statSync(backPlatePath).size).toBeGreaterThan(10_000);
  });
});
