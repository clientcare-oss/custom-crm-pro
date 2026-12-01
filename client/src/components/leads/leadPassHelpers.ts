import type { WorkspaceStageTab } from "./LeadStageStrip";

export type DispenserFilterMode =
  | "active"
  | "inquiry"
  | "discovery"
  | "decision"
  | "onboarding"
  | "closed";

export type PassLedState = "flashing_red" | "steady_green" | "blinking_blue" | "off";

export interface FamilyPassPresentation {
  familyTitle: string;
  subtitle: string;
  bannerTag: string;
  ledState: PassLedState;
  ledTitle: string;
  ledAriaLabel: string;
  /** @deprecated Legacy convenience boolean derived from ledState */
  isGreenLight: boolean;
  vfdHoverPrimary: string;
  vfdHoverStudentLine: string;
  vfdHoverDateLine: string;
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
 * Extracts a short uppercase month + day label (e.g. "DEC 2") from the booked
 * appointment's timezone-formatted summary or ISO start timestamp.
 */
function formatShortAppointmentDate(
  formattedShort: string | null | undefined,
  rawStart: string | Date | null | undefined
): string | null {
  if (formattedShort) {
    const match = String(formattedShort)
      .trim()
      .match(/^([A-Za-z]{3,4}\s+\d{1,2})\b/);
    if (match?.[1]) {
      return match[1].replace(/\s+/g, " ").toUpperCase();
    }
  }
  if (!rawStart) return null;
  const dt = new Date(rawStart);
  if (Number.isNaN(dt.getTime())) return null;
  return dt
    .toLocaleDateString("en-US", { month: "short", day: "numeric" })
    .toUpperCase();
}

/**
 * Computes each Family Pass ticket's display copy, synchronized factory LED state,
 * 3-line VFD hover readout (Family Name, Student Name, Discovery Call Date),
 * and target workspace stage using live hydrated lead data.
 *
 * Discovery status & LED synchronization contract:
 *  - FLASHING RED  — NEW REQUEST: No discovery call booked (including canceled/missed
 *                    calls with no replacement booking).
 *  - STEADY GREEN  — CALL SCHEDULED · <MMM D>: Discovery call booked and waiting to happen.
 *                    Reaching the scheduled time alone NEVER turns the LED blue.
 *  - BLINKING BLUE — IN DISCOVERY: Staff explicitly started the discovery call and it is
 *                    actively in progress. Ending the call transitions to completion workflow.
 */
export function buildFamilyPassPresentation(lead: any): FamilyPassPresentation {
  const familyTitle = formatFamilyPassTitle(lead.parentName);
  const targetStage: WorkspaceStageTab =
    lead.stage === "active"
      ? "onboarding"
      : (lead.stage as WorkspaceStageTab) || "inquiry";

  const aptState: string =
    lead.appointmentState ||
    (lead.scheduledAppointment
      ? "scheduled"
      : lead.schedulingLinkSent
        ? "awaiting_booking"
        : "needs_scheduling");

  const outcome = String(lead.discoveryOutcome || "").toLowerCase();
  const isCanceledOrMissed =
    aptState === "needs_rescheduling" ||
    outcome === "cancelled" ||
    outcome === "no_answer" ||
    outcome === "reschedule_needed" ||
    outcome === "follow_up_later";

  // Only treat a discovery booking as active when appointmentState is "scheduled"
  // (never fall back to a stale discoveryCallDate after a cancellation!).
  const hasActiveScheduledBooking =
    aptState === "scheduled" &&
    Boolean(
      lead.scheduledAppointment?.startTime ||
      lead.scheduledAppointment?.scheduledAt ||
      lead.scheduledAppointment?.formattedShort ||
      lead.discoveryCallDate
    );

  const activeScheduledRaw = hasActiveScheduledBooking
    ? lead.scheduledAppointment?.startTime ||
    lead.scheduledAppointment?.scheduledAt ||
    lead.discoveryCallDate ||
    null
    : null;

  const formattedDiscoveryFull = hasActiveScheduledBooking
    ? lead.scheduledAppointment?.formattedShort || formatPassDateTime(activeScheduledRaw)
    : null;

  const shortBookedDate = hasActiveScheduledBooking
    ? formatShortAppointmentDate(lead.scheduledAppointment?.formattedShort, activeScheduledRaw)
    : null;

  // Actively started discovery ONLY when staff explicitly started the call and it is
  // currently in progress (not canceled, missed, or completed). Never time-triggered.
  const isActivelyInDiscovery =
    !lead.isClosed &&
    lead.stage !== "active" &&
    lead.stage !== "decision" &&
    lead.stage !== "onboarding" &&
    (lead.discoveryState === "in_progress" ||
      (!lead.discoveryState &&
        lead.stage === "discovery" &&
        Boolean(lead.hasStartedDiscovery) &&
        !isCanceledOrMissed));

  const studentList =
    Array.isArray(lead.studentNames) && lead.studentNames.length > 0
      ? lead.studentNames.filter(Boolean).join(", ")
      : lead.studentName || "";

  let subtitle = "No discovery call booked";
  let bannerTag = "NEW REQUEST";
  let ledState: PassLedState = "flashing_red";
  let ledTitle = "New Request — No discovery call booked";
  let ledAriaLabel = "Flashing red indicator: New Request — No discovery call booked";
  let vfdHoverDateLine = "CALL: NOT SCHEDULED";

  if (lead.stage === "active") {
    subtitle = "Active Client • Onboarding Complete";
    bannerTag = "ACTIVE CLIENT";
    ledState = "steady_green";
    ledTitle = "Active Client — Onboarding Complete";
    ledAriaLabel = "Steady green indicator: Active Client";
    vfdHoverDateLine = formattedDiscoveryFull
      ? `CALL: ${formattedDiscoveryFull.toUpperCase()}`
      : "ACTIVE CLIENT";
  } else if (lead.isClosed) {
    subtitle = lead.statusSummary || "Closed • Not proceeding";
    bannerTag = "CLOSED";
    ledState = "off";
    ledTitle = "Closed / Archived";
    ledAriaLabel = "Unlit indicator: Closed";
    vfdHoverDateLine = "CLOSED";
  } else if (lead.stage === "onboarding") {
    const cleanOnboardingStatus = String(lead.statusSummary || "")
      .replace(/^Onboarding\s*[•·\-]\s*/i, "")
      .trim();
    subtitle = cleanOnboardingStatus
      ? `Onboarding • ${cleanOnboardingStatus}`
      : "Onboarding Stage";
    bannerTag = "ONBOARDING";
    ledState = "steady_green";
    ledTitle = "Onboarding Stage";
    ledAriaLabel = "Steady green indicator: Onboarding Stage";
    vfdHoverDateLine = "ONBOARDING STAGE";
  } else if (lead.stage === "decision") {
    subtitle = "Decision Stage";
    bannerTag = "DECISION STAGE";
    ledState = "steady_green";
    ledTitle = "Decision Stage — Discovery Completed";
    ledAriaLabel = "Steady green indicator: Decision Stage";
    vfdHoverDateLine = formattedDiscoveryFull
      ? `CALL: ${formattedDiscoveryFull.toUpperCase()}`
      : "DECISION STAGE";
  } else if (isActivelyInDiscovery) {
    subtitle = formattedDiscoveryFull
      ? `In Discovery • ${formattedDiscoveryFull}`
      : "Discovery call in progress";
    bannerTag = "IN DISCOVERY";
    ledState = "blinking_blue";
    ledTitle = "In Discovery — Call actively in progress";
    ledAriaLabel = "Blinking blue indicator: In Discovery";
    vfdHoverDateLine = formattedDiscoveryFull
      ? `CALL: ${formattedDiscoveryFull.toUpperCase()}`
      : "DISCOVERY IN PROGRESS";
  } else if (hasActiveScheduledBooking) {
    subtitle = formattedDiscoveryFull
      ? `Call Scheduled • ${formattedDiscoveryFull}`
      : "Discovery Call Scheduled";
    bannerTag = shortBookedDate
      ? `CALL SCHEDULED · ${shortBookedDate}`
      : "CALL SCHEDULED";
    ledState = "steady_green";
    ledTitle = formattedDiscoveryFull
      ? `Call Scheduled — ${formattedDiscoveryFull}`
      : "Discovery Call Scheduled";
    ledAriaLabel = shortBookedDate
      ? `Steady green indicator: Call Scheduled ${shortBookedDate}`
      : "Steady green indicator: Call Scheduled";
    vfdHoverDateLine = formattedDiscoveryFull
      ? `CALL: ${formattedDiscoveryFull.toUpperCase()}`
      : "CALL SCHEDULED";
  } else if (aptState === "awaiting_booking") {
    subtitle = "No discovery call booked • Link sent";
    bannerTag = "NEW REQUEST";
    ledState = "flashing_red";
    ledTitle = "New Request — Scheduling link sent, no booking yet";
    ledAriaLabel = "Flashing red indicator: New Request — No discovery call booked";
    vfdHoverDateLine = "CALL: LINK SENT";
  } else {
    subtitle =
      aptState === "needs_rescheduling"
        ? "Call canceled — No replacement booking"
        : "No discovery call booked";
    bannerTag = "NEW REQUEST";
    ledState = "flashing_red";
    ledTitle =
      aptState === "needs_rescheduling"
        ? "New Request — Call canceled with no replacement booking"
        : "New Request — No discovery call booked";
    ledAriaLabel = "Flashing red indicator: New Request — No discovery call booked";
    vfdHoverDateLine =
      aptState === "needs_rescheduling"
        ? "CALL: NEEDS RESCHEDULING"
        : "CALL: NOT SCHEDULED";
  }

  const vfdHoverPrimary = familyTitle.toUpperCase();
  const vfdHoverStudentLine = studentList
    ? `STUDENT: ${studentList.toUpperCase()}`
    : "STUDENT: NOT LISTED";

  return {
    familyTitle,
    subtitle,
    bannerTag,
    ledState,
    ledTitle,
    ledAriaLabel,
    isGreenLight: ledState === "steady_green",
    vfdHoverPrimary,
    vfdHoverStudentLine,
    vfdHoverDateLine,
    targetStage,
  };
}

export function isActiveDispenserLead(lead: any): boolean {
  return Boolean(lead && !lead.isClosed && lead.stage !== "active");
}
