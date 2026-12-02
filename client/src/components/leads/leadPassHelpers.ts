import type { WorkspaceStageTab } from "./LeadStageStrip";

export type DispenserFilterMode =
  | "active"
  | "on_hold"
  | "inquiry"
  | "discovery"
  | "decision"
  | "onboarding"
  | "closed";

export type PassLedState =
  | "flashing_red"
  | "steady_green"
  | "steady_yellow"
  | "blinking_blue"
  | "off";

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
    const signed = Boolean(lead.agreementSigned);
    const paid = Boolean(lead.paymentCompleted);
    const sent = Boolean(lead.offerSent || lead.agreementSent);
    if (signed && paid) {
      subtitle = "Decision • Signed & Paid — Ready to activate";
      bannerTag = "READY TO START";
      ledState = "steady_yellow";
      ledTitle = "Decision Stage — Signed & Paid, ready to activate";
      ledAriaLabel = "Steady yellow indicator: Signed and paid, ready to activate";
      vfdHoverDateLine = "SIGNED & PAID · ACTIVATE";
    } else if (signed && !paid) {
      subtitle = "Decision • Agreement signed, waiting for payment";
      bannerTag = "AWAITING PAY";
      ledState = "steady_yellow";
      ledTitle = "Waiting on Client — Agreement signed, awaiting payment";
      ledAriaLabel = "Steady yellow indicator: Waiting on client for payment";
      vfdHoverDateLine = "SIGNED · WAITING PAYMENT";
    } else if (sent) {
      subtitle = "Decision • Offer sent, waiting for signing & payment";
      bannerTag = "OFFER SENT";
      ledState = "steady_yellow";
      ledTitle = "Waiting on Client — Offer sent, awaiting signing & payment";
      ledAriaLabel = "Steady yellow indicator: Waiting on client for signing and payment";
      vfdHoverDateLine = "OFFER SENT · SIGN & PAY";
    } else {
      subtitle = cleanOnboardingStatus
        ? `Onboarding • ${cleanOnboardingStatus}`
        : "Onboarding Stage";
      bannerTag = "ONBOARDING";
      ledState = "steady_yellow";
      ledTitle = "Waiting on Client — Onboarding setup";
      ledAriaLabel = "Steady yellow indicator: Waiting on client";
      vfdHoverDateLine = "ONBOARDING STAGE";
    }
  } else if (isFollowUpDecisionLead(lead)) {
    subtitle = "On Hold • No purchase within 14 days";
    bannerTag = "ON HOLD";
    ledState = "flashing_red";
    ledTitle = "On Hold — No purchase within 14 days, automation following up";
    ledAriaLabel = "Flashing red indicator: On Hold — Follow-up automation active";
    vfdHoverDateLine = "ON HOLD · 14D FOLLOW-UP";
  } else if (lead.stage === "decision") {
    const signed = Boolean(lead.agreementSigned);
    const paid = Boolean(lead.paymentCompleted);
    const sent = Boolean(lead.offerSent || lead.agreementSent);
    if (signed && paid) {
      subtitle = "Decision • Signed & Paid — Ready to activate";
      bannerTag = "READY TO START";
      ledState = "steady_yellow";
      ledTitle = "Decision Stage — Signed & Paid";
      ledAriaLabel = "Steady yellow indicator: Decision Stage signed and paid";
      vfdHoverDateLine = "SIGNED & PAID · ACTIVATE";
    } else if (signed && !paid) {
      subtitle = "Decision • Agreement signed, waiting for payment";
      bannerTag = "AWAITING PAY";
      ledState = "steady_yellow";
      ledTitle = "Waiting on Client — Agreement signed, awaiting payment";
      ledAriaLabel = "Steady yellow indicator: Waiting on client for payment";
      vfdHoverDateLine = "SIGNED · WAITING PAYMENT";
    } else if (sent) {
      subtitle = "Decision • Offer sent, waiting for signing & payment";
      bannerTag = "OFFER SENT";
      ledState = "steady_yellow";
      ledTitle = "Waiting on Client — Offer sent, awaiting signing & payment";
      ledAriaLabel = "Steady yellow indicator: Waiting on client for signing and payment";
      vfdHoverDateLine = "OFFER SENT · SIGN & PAY";
    } else {
      subtitle = "Decision Stage • Waiting on client";
      bannerTag = "DECISION STAGE";
      ledState = "steady_yellow";
      ledTitle = "Decision Stage — Waiting on client";
      ledAriaLabel = "Steady yellow indicator: Waiting on client";
      vfdHoverDateLine = formattedDiscoveryFull
        ? `CALL: ${formattedDiscoveryFull.toUpperCase()}`
        : "DECISION STAGE";
    }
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
  } else if (
    outcome === "no_answer" ||
    outcome === "reschedule_needed" ||
    outcome === "follow_up_later" ||
    String(lead.callStatusLabel || "").toLowerCase() === "no answer" ||
    String(lead.status || "").toLowerCase() === "on hold"
  ) {
    subtitle = "On Hold • Automation chasing reschedule";
    bannerTag = "ON HOLD";
    ledState = "flashing_red";
    ledTitle = "On Hold — No answer, automation chasing reschedule";
    ledAriaLabel = "Flashing red indicator: On Hold — Automation chasing reschedule";
    vfdHoverDateLine = "ON HOLD · AUTO-CHASE";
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

/**
 * Returns true when a Decision Stage lead has aged 14+ days without purchase
 * or is explicitly marked into a timed follow-up cadence (e.g. "Needs time",
 * "14 Day Follow-up", "30 Day Follow-up").
 */
export function isFollowUpDecisionLead(lead: any): boolean {
  if (!lead || lead.isClosed || lead.stage === "active" || lead.stage === "onboarding") {
    return false;
  }
  const rawStatus = String(lead.status || "").toLowerCase();
  const decisionChoice = String(
    lead.decisionChoice || lead.decision?.choice || lead.journey?.decision?.choice || ""
  ).toLowerCase();

  if (/\b(14|30|60|90)\s*day\s*follow/i.test(rawStatus)) {
    return true;
  }
  if (lead.stage === "decision" && decisionChoice === "needs_time") {
    return true;
  }
  if (lead.stage === "decision") {
    const refTs =
      lead.offerSentAt ||
      lead.journey?.offerSentAt ||
      lead.journey?.decision?.savedAt ||
      lead.discoveryCompletedAt ||
      null;
    if (refTs) {
      const elapsedDays = (Date.now() - new Date(refTs).getTime()) / (1000 * 60 * 60 * 24);
      if (Number.isFinite(elapsedDays) && elapsedDays >= 14) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Returns true when a lead is in the "On Hold" auto-chase / follow-up bucket:
 *  - Families who didn't answer / missed / canceled their discovery call (no replacement booking yet), OR
 *  - Families in Decision Stage with no purchase within 14 days / timed follow-up cadence.
 */
export function isOnHoldLead(lead: any): boolean {
  if (!lead || lead.isClosed || lead.stage === "active") return false;
  if (lead.stage === "onboarding" || lead.discoveryState === "in_progress") {
    return false;
  }
  if (isFollowUpDecisionLead(lead)) {
    return true;
  }
  if (lead.stage === "decision") {
    return false;
  }
  const aptState = String(lead.appointmentState || "").toLowerCase();
  if (aptState === "scheduled") return false;

  const outcome = String(lead.discoveryOutcome || "").toLowerCase();
  const callLabel = String(lead.callStatusLabel || "").toLowerCase();
  const rawStatus = String(lead.status || "").toLowerCase();

  return (
    aptState === "needs_rescheduling" ||
    outcome === "no_answer" ||
    outcome === "reschedule_needed" ||
    outcome === "follow_up_later" ||
    outcome === "cancelled" ||
    callLabel === "no answer" ||
    callLabel === "reschedule needed" ||
    callLabel === "canceled" ||
    rawStatus === "on hold" ||
    rawStatus === "no answer"
  );
}

export interface FollowUpStepItem {
  id: string;
  label: string;
  status: "complete" | "up_next" | "pending";
  statusLabel: "Complete" | "Up next" | "Pending";
  actionDate: string;
}

export interface FollowUpDeskState {
  scenario: "no_answer_discovery" | "no_purchase_14_days";
  onHoldReason: string;
  nextStepLabel: string;
  steps: FollowUpStepItem[];
  completedCount: number;
  totalCount: number;
  progressText: string;
  nextAutomationAction: {
    label: string;
    timing: string;
  };
}

function formatStepActionDate(raw: unknown): string {
  if (!raw) return "—";
  const dt = new Date(String(raw));
  if (Number.isNaN(dt.getTime())) return "—";
  const datePart = dt.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
  const hasTime = dt.getHours() !== 0 || dt.getMinutes() !== 0;
  if (!hasTime) return datePart;
  const timePart = dt.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
  return `${datePart} · ${timePart}`;
}

function addCadenceDays(baseDate: Date, daysOffset: number, hour = 10, minute = 0): Date {
  const dt = new Date(baseDate.getTime() + daysOffset * 24 * 60 * 60 * 1000);
  if (daysOffset > 0) {
    dt.setHours(hour, minute, 0, 0);
  }
  return dt;
}

function formatAutomationTiming(raw: unknown): string {
  if (!raw) return "Queued automatically";
  const dt = new Date(String(raw));
  if (Number.isNaN(dt.getTime())) return "Queued automatically";
  const now = new Date();
  const sameDay = dt.toDateString() === now.toDateString();
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  const isTomorrow = dt.toDateString() === tomorrow.toDateString();
  const timePart = dt.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
  if (sameDay) return `Today · ${timePart}`;
  if (isTomorrow) return `Tomorrow · ${timePart}`;
  const datePart = dt.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
  return `${datePart} · ${timePart}`;
}

/**
 * Computes the Follow-Up Desk reason, 4-step automation progress checklist
 * with per-row automation action dates, Boarding Pass next step, and next action.
 */
export function buildFollowUpDeskState(
  workspace: any,
  completedOverrideIds: string[] = []
): FollowUpDeskState {
  const lead = workspace?.lead || {};
  const journey = workspace?.journey || {};
  const jobs: any[] = Array.isArray(workspace?.automationJobs) ? workspace.automationJobs : [];
  const history: any[] = Array.isArray(journey?.sharedHistory) ? journey.sharedHistory : [];
  const callAttempts: any[] = Array.isArray(journey?.callAttempts) ? journey.callAttempts : [];
  const overrideSet = new Set(completedOverrideIds);

  const syntheticLead = {
    ...lead,
    stage: journey?.stage || lead?.stage,
    appointmentState: journey?.appointmentState,
    discoveryState: journey?.discoveryState,
    discoveryOutcome: journey?.discoveryOutcome,
    decisionChoice: journey?.decision?.choice,
    offerSentAt: journey?.offerSentAt,
    journey,
  };

  const isDecisionFollowUp = isFollowUpDecisionLead(syntheticLead);

  const completedJobsText = jobs
    .filter((j) => ["completed", "sent", "done", "succeeded"].includes(String(j.status || "").toLowerCase()))
    .map((j) => `${j.stepTitle || ""} ${j.automationName || ""} ${j.channel || ""}`.toLowerCase())
    .join(" ");

  const historyText = history
    .map((h) => `${h.title || ""} ${h.detail || ""}`.toLowerCase())
    .join(" ");

  const combinedSentLog = `${completedJobsText} ${historyText}`;

  // Anchor timestamp for realistic automation schedule dates when explicit DB job rows don't exist yet
  const rawAnchor =
    callAttempts[0]?.createdAt ||
    journey?.schedulingLinkSentAt ||
    journey?.offerSentAt ||
    journey?.decision?.savedAt ||
    lead?.updatedAt ||
    lead?.createdAt ||
    null;
  const parsedAnchor = rawAnchor ? new Date(String(rawAnchor)) : new Date();
  const anchorDate = Number.isNaN(parsedAnchor.getTime()) ? new Date() : parsedAnchor;

  const findMatchingJobDate = (pattern: RegExp): string | null => {
    const match = jobs.find((j) =>
      pattern.test(`${j.stepTitle || ""} ${j.automationName || ""} ${j.channel || ""}`)
    );
    const raw = match?.completedAt || match?.executedAt || match?.scheduledFor || match?.runAt || null;
    return raw ? formatStepActionDate(raw) : null;
  };

  const rawSteps: Array<{ id: string; label: string; completed: boolean; actionDate: string }> =
    isDecisionFollowUp
      ? [
          {
            id: "confirm_14d",
            label: "Confirm 14 days without purchase",
            completed: true,
            actionDate: formatStepActionDate(
              journey?.offerSentAt
                ? addCadenceDays(new Date(String(journey.offerSentAt)), 14, 9, 0)
                : anchorDate
            ),
          },
          {
            id: "email_enrollment",
            label: "Email the family about enrollment",
            completed:
              overrideSet.has("email_enrollment") ||
              /enrollment.*email|email.*enrollment|follow.?up.*email/i.test(combinedSentLog),
            actionDate:
              findMatchingJobDate(/enrollment|email/i) ||
              formatStepActionDate(
                journey?.decision?.followUpDate || addCadenceDays(anchorDate, 1, 10, 0)
              ),
          },
          {
            id: "followup_text",
            label: "Send a follow-up text",
            completed:
              overrideSet.has("followup_text") ||
              /follow.?up.*text|sms.*follow|text.*sent/i.test(combinedSentLog),
            actionDate:
              findMatchingJobDate(/text|sms/i) ||
              formatStepActionDate(addCadenceDays(anchorDate, 3, 10, 0)),
          },
          {
            id: "flag_advocate",
            label: "Flag for advocate review",
            completed:
              overrideSet.has("flag_advocate") ||
              /flag.*advocate|advocate.*review/i.test(combinedSentLog),
            actionDate:
              findMatchingJobDate(/flag|review|advocate/i) ||
              formatStepActionDate(addCadenceDays(anchorDate, 5, 9, 0)),
          },
        ]
      : [
          {
            id: "record_unanswered",
            label: "Record unanswered call",
            completed: true,
            actionDate: formatStepActionDate(callAttempts[0]?.createdAt || anchorDate),
          },
          {
            id: "send_reschedule_link",
            label: "Send rescheduling link",
            completed:
              overrideSet.has("send_reschedule_link") ||
              Boolean(journey?.schedulingLinkSent) ||
              /reschedul.*link|scheduling.*link/i.test(combinedSentLog),
            actionDate:
              findMatchingJobDate(/reschedul|link/i) ||
              formatStepActionDate(
                journey?.schedulingLinkSentAt ||
                  new Date(anchorDate.getTime() + 5 * 60 * 1000)
              ),
          },
          {
            id: "send_reminder_text",
            label: "Send reminder text",
            completed:
              overrideSet.has("send_reminder_text") ||
              /reminder.*text|sms.*reminder/i.test(combinedSentLog),
            actionDate:
              findMatchingJobDate(/reminder|text|sms/i) ||
              formatStepActionDate(addCadenceDays(anchorDate, 1, 10, 0)),
          },
          {
            id: "send_followup_email",
            label: "Send follow-up email",
            completed:
              overrideSet.has("send_followup_email") ||
              /follow.?up.*email/i.test(combinedSentLog),
            actionDate:
              findMatchingJobDate(/follow.?up.*email|email/i) ||
              formatStepActionDate(addCadenceDays(anchorDate, 3, 10, 0)),
          },
        ];

  let foundUpNext = false;
  const steps: FollowUpStepItem[] = rawSteps.map((s) => {
    if (s.completed) {
      return {
        id: s.id,
        label: s.label,
        status: "complete",
        statusLabel: "Complete",
        actionDate: s.actionDate,
      };
    }
    if (!foundUpNext) {
      foundUpNext = true;
      return {
        id: s.id,
        label: s.label,
        status: "up_next",
        statusLabel: "Up next",
        actionDate: s.actionDate,
      };
    }
    return {
      id: s.id,
      label: s.label,
      status: "pending",
      statusLabel: "Pending",
      actionDate: s.actionDate,
    };
  });

  const completedCount = steps.filter((s) => s.status === "complete").length;
  const totalCount = steps.length;
  const upNextStep = steps.find((s) => s.status === "up_next") || null;

  // Prefer real queued automation job if one exists in the database; otherwise mirror the "Up next" step
  const nextQueuedJob = jobs
    .filter((j) => ["queued", "pending", "scheduled"].includes(String(j.status || "").toLowerCase()))
    .sort((a, b) => {
      const ta = new Date(a.scheduledFor || a.runAt || 0).getTime();
      const tb = new Date(b.scheduledFor || b.runAt || 0).getTime();
      return ta - tb;
    })[0];

  const nextAutomationAction = nextQueuedJob
    ? {
        label: String(nextQueuedJob.stepTitle || nextQueuedJob.automationName || upNextStep?.label || "Automated follow-up"),
        timing: formatAutomationTiming(nextQueuedJob.scheduledFor || nextQueuedJob.runAt),
      }
    : upNextStep
      ? {
          label: upNextStep.label,
          timing: journey?.decision?.followUpDate
            ? formatAutomationTiming(journey.decision.followUpDate)
            : "Auto-queued next",
        }
      : {
          label: "All automation steps complete",
          timing: "Ready for advocate review",
        };

  return {
    scenario: isDecisionFollowUp ? "no_purchase_14_days" : "no_answer_discovery",
    onHoldReason: isDecisionFollowUp
      ? "No purchase within 14 days"
      : "No answer at discovery call",
    nextStepLabel: isDecisionFollowUp
      ? "Check in on enrollment"
      : "Schedule discovery call",
    steps,
    completedCount,
    totalCount,
    progressText: `${completedCount} of ${totalCount} complete`,
    nextAutomationAction,
  };
}

/**
 * Returns true when a lead belongs in the Lead Center's DECISION rotary position:
 * approved after discovery, offer prepared/sent, waiting for agreement signing,
 * waiting for initial payment, or finishing onboarding activation (excludes
 * closed, active clients, and 14-day/needs-time On Hold follow-up leads).
 */
export function isDecisionStageLead(lead: any): boolean {
  if (!lead || lead.isClosed || lead.stage === "active") return false;
  if (isOnHoldLead(lead)) return false;
  return (
    lead.stage === "decision" ||
    lead.stage === "onboarding" ||
    Boolean(lead.offerSent) ||
    Boolean(lead.agreementSent) ||
    Boolean(lead.agreementSigned)
  );
}

export function isActiveDispenserLead(lead: any): boolean {
  return Boolean(lead && !lead.isClosed && lead.stage !== "active");
}
