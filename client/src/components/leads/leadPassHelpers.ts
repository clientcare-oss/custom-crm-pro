import type { WorkspaceStageTab } from "./LeadStageStrip";

export type DispenserFilterMode =
  | "active"
  | "inquiry"
  | "discovery"
  | "decision"
  | "onboarding"
  | "closed";

export interface FamilyPassPresentation {
  familyTitle: string;
  subtitle: string;
  isGreenLight: boolean;
  vfdHoverLine: string;
  targetStage: WorkspaceStageTab;
}

/**
 * Formats a lead's parent name into the authentic "Morgan Family" pass heading
 * while keeping full parent name gracefully when single-word or already formatted.
 */
export function formatFamilyPassTitle(parentName: string | null | undefined): string {
  const cleaned = String(parentName || "")
    .replace(/^\[TEST\]\s*/i, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return "Family Pass";
  if (/\bfamily$/i.test(cleaned)) return cleaned;
  const parts = cleaned.split(" ").filter(Boolean);
  if (parts.length >= 2) {
    const surname = parts[parts.length - 1];
    return `${surname} Family`;
  }
  return `${cleaned} Family`;
}

function formatPassDateTime(raw: string | Date | null | undefined): string | null {
  if (!raw) return null;
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return null;
  const datePart = dt.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const hasTime = dt.getHours() !== 0 || dt.getMinutes() !== 0;
  if (!hasTime) return datePart;
  const timePart = dt.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  return `${datePart}, ${timePart}`;
}

/**
 * Computes each Family Pass ticket's display copy, red/green jewel lamp state,
 * VFD hover readout, and target workspace stage using live hydrated lead data.
 */
export function buildFamilyPassPresentation(lead: any): FamilyPassPresentation {
  const familyTitle = formatFamilyPassTitle(lead.parentName);
  const targetStage: WorkspaceStageTab =
    lead.stage === "active"
      ? "onboarding"
      : (lead.stage as WorkspaceStageTab) || "inquiry";

  const scheduledRaw =
    lead.scheduledAppointment?.startTime ||
    lead.scheduledAppointment?.scheduledAt ||
    lead.discoveryCallDate ||
    null;
  const formattedDiscovery = formatPassDateTime(scheduledRaw);

  const aptState =
    lead.appointmentState ||
    (lead.scheduledAppointment
      ? "scheduled"
      : lead.schedulingLinkSent
      ? "awaiting_booking"
      : "needs_scheduling");

  const hasScheduledDiscovery =
    aptState === "scheduled" ||
    Boolean(formattedDiscovery) ||
    Boolean(lead.hasStartedDiscovery);

  let subtitle = "Discovery not scheduled";
  let isGreenLight = false;

  if (lead.stage === "active") {
    subtitle = "Active Client • Onboarding Complete";
    isGreenLight = true;
  } else if (lead.isClosed) {
    subtitle = lead.statusSummary || "Closed • Not proceeding";
    isGreenLight = false;
  } else if (lead.stage === "onboarding") {
    subtitle = `Onboarding • ${lead.statusSummary || "Setup in progress"}`;
    isGreenLight = true;
  } else if (lead.stage === "decision") {
    subtitle = `Decision • ${lead.decisionStatusLabel || lead.statusSummary || "Reviewing plan"}`;
    isGreenLight = true;
  } else if (hasScheduledDiscovery) {
    subtitle = formattedDiscovery
      ? `Discovery • ${formattedDiscovery}`
      : `Discovery • ${lead.statusSummary || "Scheduled"}`;
    isGreenLight = true;
  } else if (aptState === "awaiting_booking") {
    subtitle = "Discovery not scheduled • Link sent";
    isGreenLight = false;
  } else {
    subtitle = "Discovery not scheduled";
    isGreenLight = false;
  }

  const studentText =
    Array.isArray(lead.studentNames) && lead.studentNames.length > 0
      ? lead.studentNames[0]
      : lead.studentName || "";
  const vfdHoverLine = studentText
    ? `${String(lead.parentName || familyTitle).toUpperCase()} • ${studentText.toUpperCase()}`
    : `${String(lead.parentName || familyTitle).toUpperCase()} • ${String(
        lead.stageLabel || targetStage
      ).toUpperCase()}`;

  return {
    familyTitle,
    subtitle,
    isGreenLight,
    vfdHoverLine,
    targetStage,
  };
}

export function isActiveDispenserLead(lead: any): boolean {
  return Boolean(lead && !lead.isClosed && lead.stage !== "active");
}
