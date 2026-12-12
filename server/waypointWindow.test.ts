/**
 * server/waypointWindow.test.ts
 *
 * Regression & architectural compliance tests for the shared Waypoint
 * Document Holder Interactive Window System:
 *  - 4K brass spring document clip & row-tracking brass pointer assets
 *  - Midnight-navy holder (#000820 / #122B47 / #071326) + illuminated warm-ivory sheet (#F4ECDE)
 *  - Row-by-row tracking brass pointer ([data-waypoint-row] with [data-waypoint-section] fallback)
 *  - Tactile selection keys, file-tabbed repeatable documents, permanent lower action ledge
 *  - Confirmed server-side completion sequence & untouched toast/system notification isolation
 *  - Full CRM-wide interactive window migration coverage
 */

import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(process.cwd());

function readWorkspaceFile(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

describe("Waypoint Document Holder — Shared Interactive Window System", () => {
  it("ships 4K transparent PNG hardware assets for the brass spring clip and row pointer", () => {
    const clipPath = path.join(ROOT, "client/public/images/waypoint-window/brass-document-clip-4k.png");
    const ptrPath = path.join(ROOT, "client/public/images/waypoint-window/brass-row-pointer-4k.png");

    expect(fs.existsSync(clipPath)).toBe(true);
    expect(fs.existsSync(ptrPath)).toBe(true);
    expect(fs.statSync(clipPath).size).toBeGreaterThan(20_000);
    expect(fs.statSync(ptrPath).size).toBeGreaterThan(10_000);
  });

  it("centralizes Document Holder navy/ivory/brass materials, corner brackets, clip, row track, selection keys, file tabs, action ledge & reduced-motion inside @layer components", () => {
    const css = readWorkspaceFile("client/src/styles/waypointWindow.css");
    const indexCss = readWorkspaceFile("client/src/index.css");

    expect(indexCss).toContain('@import "./styles/waypointWindow.css"');
    expect(css).toContain("@layer components");
    expect(css).toContain("#000820");
    expect(css).toContain("#122b47");
    expect(css).toContain("#071326");
    expect(css).toContain("#f4ecde");
    expect(css).toContain("#fcfaf6");
    expect(css).toContain("#101a30");
    expect(css).toContain(".wp-window-shell");
    expect(css).toContain(".wp-dialog-surface");
    expect(css).toContain(".wp-holder-header");
    expect(css).toContain(".wp-doc-clip-img");
    expect(css).toContain(".wp-doc-sheet-frame");
    expect(css).toContain(".wp-marker-rod");
    expect(css).toContain(".wp-marker-triangle");
    expect(css).toContain(".wp-selection-key");
    expect(css).toContain(".wp-repeatable-tab");
    expect(css).toContain(".wp-action-ledge");
    expect(css).toContain(".wp-emerald-lens");
    expect(css).toContain(".wp-brass-press-btn");
    expect(css).toContain("prefers-reduced-motion: reduce");

    // Ensure .wp-window-shell never declares position: relative (would break Radix fixed centering)
    const shellBlock = css.match(/\.wp-window-shell\s*\{[^}]*\}/)?.[0] || "";
    expect(shellBlock).not.toMatch(/position\s*:\s*relative/i);
  });

  it("upgrades shared Radix overlay primitives with high z-index popovers so dropdowns/datepickers are never clipped", () => {
    const dialog = readWorkspaceFile("client/src/components/ui/dialog.tsx");
    const alertDialog = readWorkspaceFile("client/src/components/ui/alert-dialog.tsx");
    const popover = readWorkspaceFile("client/src/components/ui/popover.tsx");
    const dropdown = readWorkspaceFile("client/src/components/ui/dropdown-menu.tsx");
    const select = readWorkspaceFile("client/src/components/ui/select.tsx");
    const sheet = readWorkspaceFile("client/src/components/ui/sheet.tsx");

    expect(dialog).toContain("wp-dialog-surface");
    expect(dialog).toContain("wp-dialog-title-auto");
    expect(dialog).toContain("wp-window-close-btn");
    expect(dialog).toContain("backdrop-blur-[4px]");

    expect(alertDialog).toContain("wp-dialog-surface");
    expect(alertDialog).toContain("wp-dialog-title-auto");
    expect(alertDialog).toContain("wp-brass-press-btn");

    expect(popover).toContain("wp-popover-surface");
    expect(popover).toContain("z-[70]");
    expect(dropdown).toContain("wp-popover-surface");
    expect(select).toContain("wp-popover-surface");
    expect(select).toContain("z-[70]");

    expect(sheet).toContain("wp-sheet-surface");
    expect(sheet).toContain("wp-dialog-title-auto");
  });

  it("implements row-by-row tracking brass pointer ([data-waypoint-row] + [data-waypoint-section] fallback) with no separate tab stop", () => {
    const marker = readWorkspaceFile("client/src/components/ui/WaypointPlaceMarker.tsx");

    expect(marker).toContain('aria-hidden="true"');
    expect(marker).toContain('data-testid="waypoint-place-marker"');
    expect(marker).toContain("data-waypoint-row");
    expect(marker).toContain("data-waypoint-section");
    expect(marker).toContain("brass-row-pointer-4k.png");
    expect(marker).toContain("onFocusCapture");
    expect(marker).toContain("ResizeObserver");
    expect(marker).toContain("MutationObserver");
    expect(marker).toContain("visualViewport");
    expect(marker).not.toMatch(/tabIndex=\{?0\}?/);
  });

  it("exports the complete reusable Waypoint Document Holder component family and variants", () => {
    const win = readWorkspaceFile("client/src/components/ui/WaypointWindow.tsx");

    for (const symbol of [
      "WaypointWindow",
      "WaypointDialog",
      "WaypointDialogHeader",
      "WaypointDocumentSurface",
      "WaypointDocumentClip",
      "WaypointFormSection",
      "WaypointField",
      "WaypointSelectionKeys",
      "WaypointRepeatableDocument",
      "WaypointActionLedge",
      "WaypointPrimaryAction",
      "WaypointConfirmDialog",
    ]) {
      expect(win, `WaypointWindow.tsx must export ${symbol}`).toContain(symbol);
    }
  });

  it("wires Create Family Service Inquiry onto the Document Holder with row tracking, tactile keys, file-tabbed students, validation jump, and confirmed completion sequence", () => {
    const inquiry = readWorkspaceFile("client/src/components/leads/NewServiceInquiryModal.tsx");
    const parts = readWorkspaceFile("client/src/components/leads/NewServiceInquiryParts.tsx");
    const combined = `${inquiry}\n${parts}`;

    expect(inquiry).toContain('title="Create Family Service Inquiry"');
    expect(inquiry).toContain('variant="large"');
    expect(inquiry).toContain('surface="ivory"');
    expect(inquiry).toContain("showClip");
    expect(inquiry).toContain("usePlaceMarker");
    expect(inquiry).toContain("handleConfirmedSuccess");
    expect(inquiry).toContain('completionState={isPending ? "saving" : completionState}');
    expect(combined).toContain('data-waypoint-row="parent-identity"');
    expect(combined).toContain('data-waypoint-row="parent-reach"');
    expect(combined).toContain("rowId={`student-${student.uid}`}");
    expect(combined).toContain('data-waypoint-row="concerns"');
    expect(parts).toContain("WaypointSelectionKeys");
    expect(parts).toContain("WaypointRepeatableDocument");
    expect(parts).toContain("`Student ${index + 1} · ${cleanFirst}`");
    expect(inquiry).toContain("Create inquiry");
    expect(inquiry).toContain("Add another student");
    expect(inquiry).toContain("focusFieldWithMarker");
    expect(inquiry).toContain("hasUnsavedChanges");
    expect(inquiry).toContain("DoNotServeChannelGuard");
    expect(inquiry).toContain("InquiryMatchAlertBanner");
    expect(combined).toContain("wp-input");
  });

  it("migrates applicable interactive CRM windows across Leads, Contacts, Students, Tasks, Calendar, Services, Team, Billing, BrainDump, Knowledge Base & Portal", () => {
    const targets = [
      "client/src/components/leads/NewServiceInquiryModal.tsx",
      "client/src/components/leads/LeadModal.tsx",
      "client/src/components/leads/DiscoveryCallMachineReference.tsx",
      "client/src/pages/Contacts.tsx",
      "client/src/components/callCenter/AddNewContactModal.tsx",
      "client/src/pages/Students.tsx",
      "client/src/components/portal/students/AddStudentPlanDialog.tsx",
      "client/src/components/EditTaskModal.tsx",
      "client/src/components/tasks/ConfirmDeleteTasksDialog.tsx",
      "client/src/components/braindump/BrainDumpConvertToTaskDialog.tsx",
      "client/src/components/braindump/BrainDumpEditDialog.tsx",
      "client/src/components/crew-quarters/MessageToTaskModal.tsx",
      "client/src/components/crew-quarters/ActionRequestModal.tsx",
      "client/src/components/calendar/CreateProposedMeetingModal.tsx",
      "client/src/components/services/CategoryModal.tsx",
      "client/src/components/services/ServiceDetailModal.tsx",
      "client/src/components/team/AddEmployeeModal.tsx",
      "client/src/components/bill-guardian/ReportIssueModal.tsx",
      "client/src/components/knowledge-base/SaveToCaseNoteModal.tsx",
      "client/src/components/knowledge-base/FederalGuidanceReader.tsx",
      "client/src/components/tools/RequestToolModal.tsx",
      "client/src/components/pwn-decoder/PwnPrintModal.tsx",
      "client/src/components/meeting-workspace/blueprint/ParentFriendlyPreviewModal.tsx",
      "client/src/components/places/WixEmbedModal.tsx",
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

  it("keeps new Waypoint Document Holder React modules cleanly under Rule A hard cap and zero prohibited terminology", () => {
    const newModules = [
      "client/src/components/ui/WaypointHardwareAssets.tsx",
      "client/src/components/ui/WaypointPlaceMarker.tsx",
      "client/src/components/ui/WaypointDocumentPrimitives.tsx",
      "client/src/components/ui/WaypointWindow.tsx",
      "client/src/components/leads/NewServiceInquiryParts.tsx",
      "client/src/components/leads/NewServiceInquiryModal.tsx",
    ];

    for (const rel of newModules) {
      const content = readWorkspaceFile(rel);
      const lineCount = content.split(/\r?\n/).length;
      expect(lineCount, `${rel} exceeded Rule A modular limit (${lineCount} lines)`).toBeLessThanOrEqual(750);
      expect(content).not.toMatch(/master\s+(?:iep\s+)?coach(?:ing)?/i);
    }
  });
});
