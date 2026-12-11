/**
 * server/waypointWindow.test.ts
 *
 * Regression & architectural compliance tests for the shared Waypoint
 * Interactive Window Design System, signature Brass Place Marker, and
 * upgraded CRM interactive windows (starting with Lead Center's
 * Create Family Service Inquiry).
 */

import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(process.cwd());

function readWorkspaceFile(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

describe("Waypoint Interactive Window Design System", () => {
  it("centralizes #000820 frame, #122B47 work surface, corner caps, Communication title lockup, brass marker & reduced-motion rules inside @layer components", () => {
    const css = readWorkspaceFile("client/src/styles/waypointWindow.css");
    const indexCss = readWorkspaceFile("client/src/index.css");

    expect(indexCss).toContain('@import "./styles/waypointWindow.css"');
    expect(css).toContain("@layer components");
    expect(css).toContain("#000820");
    expect(css).toContain("#122b47");
    expect(css).toContain(".wp-window-shell");
    expect(css).toContain(".wp-dialog-surface");
    expect(css).toContain(".wp-window-title-lockup");
    expect(css).toContain(".wp-window-title-rule");
    expect(css).toContain(".wp-marker-groove");
    expect(css).toContain(".wp-marker-triangle");
    expect(css).toContain(".wp-brass-press-btn");
    expect(css).toContain("prefers-reduced-motion: reduce");
    // Ensure .wp-window-shell does not declare unlayered position: relative that would break Radix fixed positioning
    const shellBlock = css.match(/\.wp-window-shell\s*\{[^}]*\}/)?.[0] || "";
    expect(shellBlock).not.toMatch(/position\s*:\s*relative/i);
  });

  it("upgrades all shared Radix overlay primitives (Dialog, AlertDialog, Popover, DropdownMenu, Select, Sheet)", () => {
    const dialog = readWorkspaceFile("client/src/components/ui/dialog.tsx");
    const alertDialog = readWorkspaceFile("client/src/components/ui/alert-dialog.tsx");
    const popover = readWorkspaceFile("client/src/components/ui/popover.tsx");
    const dropdown = readWorkspaceFile("client/src/components/ui/dropdown-menu.tsx");
    const select = readWorkspaceFile("client/src/components/ui/select.tsx");
    const sheet = readWorkspaceFile("client/src/components/ui/sheet.tsx");

    expect(dialog).toContain("wp-dialog-surface");
    expect(dialog).toContain("wp-dialog-title-auto");
    expect(dialog).toContain("wp-window-close-btn");

    expect(alertDialog).toContain("wp-dialog-surface");
    expect(alertDialog).toContain("wp-dialog-title-auto");
    expect(alertDialog).toContain("wp-brass-press-btn");

    expect(popover).toContain("wp-popover-surface");
    expect(dropdown).toContain("wp-popover-surface");
    expect(select).toContain("wp-popover-surface");

    expect(sheet).toContain("wp-sheet-surface");
    expect(sheet).toContain("wp-dialog-title-auto");
  });

  it("implements the Brass Place Marker with non-interactive rail, focusin/scroll/resize tracking, and no separate tab stop", () => {
    const marker = readWorkspaceFile("client/src/components/ui/WaypointPlaceMarker.tsx");

    expect(marker).toContain('aria-hidden="true"');
    expect(marker).toContain('data-testid="waypoint-place-marker"');
    expect(marker).toContain("focusin");
    expect(marker).toContain("ResizeObserver");
    expect(marker).toContain("MutationObserver");
    expect(marker).toContain("visualViewport");
    expect(marker).not.toMatch(/tabIndex=\{?0\}?/);
  });

  it("wires Create Family Service Inquiry onto WaypointWindow with brass place marker, always-visible labels, multi-student focus, validation jump, and unsaved guard", () => {
    const inquiry = readWorkspaceFile(
      "client/src/components/leads/NewServiceInquiryModal.tsx"
    );
    const parts = readWorkspaceFile(
      "client/src/components/leads/NewServiceInquiryParts.tsx"
    );
    const combined = `${inquiry}\n${parts}`;

    expect(inquiry).toContain('title="Create Family Service Inquiry"');
    expect(inquiry).toContain("usePlaceMarker");
    expect(combined).toContain('data-waypoint-section="parent"');
    expect(combined).toContain("data-waypoint-section={`student-${student.uid}`}");
    expect(combined).toContain('data-waypoint-section="concerns"');
    expect(combined).toContain('data-waypoint-section="outcome"');
    expect(inquiry).toContain("Create inquiry");
    expect(inquiry).toContain("Add another student");
    expect(inquiry).toContain("focusFieldWithMarker");
    expect(inquiry).toContain("hasUnsavedChanges");
    expect(inquiry).toContain("DoNotServeChannelGuard");
    expect(inquiry).toContain("InquiryMatchAlertBanner");
    expect(combined).toContain("wp-field-label");
  });

  it("migrates high-impact CRM forms, confirmations, compact pickers, and document readers to WaypointWindow", () => {
    const targets = [
      "client/src/components/EditTaskModal.tsx",
      "client/src/components/tasks/ConfirmDeleteTasksDialog.tsx",
      "client/src/components/tools/RequestToolModal.tsx",
      "client/src/components/pwn-decoder/PwnPrintModal.tsx",
      "client/src/components/leads/DiscoveryCallMachineReference.tsx",
      "client/src/components/meeting-workspace/blueprint/ParentFriendlyPreviewModal.tsx",
      "client/src/components/places/WixEmbedModal.tsx",
      "client/src/components/knowledge-base/FederalGuidanceReader.tsx",
      "client/src/components/portal/ParentProfileDrawer.tsx",
      "client/src/components/crew-quarters/EmployeeAvailabilityTab.tsx",
      "client/src/components/crew-quarters/EmployeeTimesheetTab.tsx",
      "client/src/components/complaint/ManagePacketBindersModal.tsx",
    ];

    for (const rel of targets) {
      const src = readWorkspaceFile(rel);
      expect(src, `${rel} must use WaypointWindow or WaypointConfirmDialog`).toMatch(
        /WaypointWindow|WaypointConfirmDialog/
      );
      expect(src, `${rel} must not contain prohibited terminology`).not.toMatch(
        /master\s+(?:iep\s+)?coach(?:ing)?/i
      );
    }
  });

  it("keeps new Waypoint window modules cleanly under Rule A size limits and zero prohibited terminology", () => {
    const newFiles = [
      "client/src/styles/waypointWindow.css",
      "client/src/components/ui/WaypointPlaceMarker.tsx",
      "client/src/components/ui/WaypointWindow.tsx",
      "client/src/components/leads/NewServiceInquiryParts.tsx",
      "client/src/components/leads/NewServiceInquiryModal.tsx",
    ];

    for (const rel of newFiles) {
      const content = readWorkspaceFile(rel);
      const lineCount = content.split(/\r?\n/).length;
      expect(lineCount, `${rel} exceeded soft modular limit (${lineCount} lines)`).toBeLessThanOrEqual(620);
      expect(content).not.toMatch(/master\s+(?:iep\s+)?coach(?:ing)?/i);
    }
  });
});
