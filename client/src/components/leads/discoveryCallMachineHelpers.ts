export type DiscoveryMachineStep = 1 | 2 | 3;

export type CallAttemptStatus = "not_attempted" | "in_progress" | "attempted";

export interface ResolvedDiscoveryScripts {
  liveAnswer: string;
  voicemail: string;
}

export interface CallAttemptStateSummary {
  status: CallAttemptStatus;
  telemetryLabel: string;
  ticketBadgeLabel: string;
  attemptCount: number;
  lastAttemptText: string | null;
  canRecordOutcome: boolean;
}

const DEFAULT_LIVE_ANSWER_TEMPLATE =
  "Hello, this is [Advocate Name] from Waypoint Advocates. Is now still a good time for your discovery call?";

const DEFAULT_VOICEMAIL_TEMPLATE =
  "Hi [Parent First], this is [Advocate Name] with Waypoint Advocates calling about our discovery conversation for [Student Name]. Please give us a call back or reply when convenient so we can connect and talk through next steps.";

export const STEP_2_ADVOCATE_SCRIPT =
  "Fantastic, let’s get started! We’d love to hear your story first. Tell us a little about what you and your child have been through and where things stand today. Once we’ve had a chance to listen, we’ll be honest with you about whether Waypoint is a good fit for your family and how we can help.";

function cleanValue(raw: unknown): string {
  return String(raw ?? "").trim();
}

function isPlaceholderLike(val: string): boolean {
  return /^\[.*\]$/.test(val) || /^not specified/i.test(val) || /^unknown$/i.test(val);
}

/**
 * Populates Live Answer and Voicemail scripts with real CRM client, student,
 * and advocate names so bracket placeholders never leak when real values exist.
 */
export function resolveDiscoveryCallScripts(params: {
  savedOpeningScript?: string | null;
  savedVoicemailScript?: string | null;
  parentName?: string | null;
  studentName?: string | null;
  advocateName?: string | null;
}): ResolvedDiscoveryScripts {
  const rawParent = cleanValue(params.parentName);
  const parentFull = rawParent && !isPlaceholderLike(rawParent) ? rawParent : "";
  const parentFirst = parentFull ? parentFull.split(/\s+/)[0] : "";

  const rawStudent = cleanValue(params.studentName);
  const student = rawStudent && !isPlaceholderLike(rawStudent) ? rawStudent : "your child";

  const rawAdvocate = cleanValue(params.advocateName);
  const advocate =
    rawAdvocate && !isPlaceholderLike(rawAdvocate) ? rawAdvocate : "your advocate";

  const substitute = (template: string) => {
    let out = template
      .replace(/\[Advocate Name\]/gi, advocate)
      .replace(/\[Your Name\]/gi, advocate)
      .replace(/\[Student Name\]/gi, student)
      .replace(/\[Family Name\]/gi, parentFull || "your family")
      .replace(/\[Parent Name\]/gi, parentFull || "there");

    if (parentFirst) {
      out = out.replace(/\[Parent First\]/gi, parentFirst);
    } else {
      out = out
        .replace(/Hi \[Parent First\],/gi, "Hi,")
        .replace(/\[Parent First\]/gi, "there");
    }

    return out.replace(/\s{2,}/g, " ").trim();
  };

  const savedLive = cleanValue(params.savedOpeningScript);
  const isLegacyDefaultLive =
    /I'm calling to learn about .* and what support your family needs\.?$/i.test(savedLive);
  const liveBase = savedLive && !isLegacyDefaultLive ? savedLive : DEFAULT_LIVE_ANSWER_TEMPLATE;
  const vmBase = cleanValue(params.savedVoicemailScript) || DEFAULT_VOICEMAIL_TEMPLATE;

  return {
    liveAnswer: substitute(liveBase),
    voicemail: substitute(vmBase),
  };
}

/**
 * Derives honest call attempt state from real CRM callAttempts + live dial/attempt session state.
 * Never claims a call was placed unless a real CRM attempt or active call action was logged.
 */
export function deriveCallAttemptState(params: {
  journey?: any;
  sessionAttemptLogged: boolean;
  isDialing: boolean;
  isInLiveSession?: boolean;
}): CallAttemptStateSummary {
  const rawAttempts: any[] = Array.isArray(params.journey?.callAttempts)
    ? params.journey.callAttempts
    : [];
  const crmCount = rawAttempts.length;
  const hasAttempted = crmCount > 0 || params.sessionAttemptLogged;
  const effectiveCount = Math.max(crmCount, params.sessionAttemptLogged ? 1 : 0);

  let lastAttemptText: string | null = null;
  if (rawAttempts.length > 0) {
    const latest = rawAttempts[0];
    const tsRaw = latest?.timestamp || latest?.createdAt || null;
    if (tsRaw) {
      const dt = new Date(String(tsRaw));
      if (!Number.isNaN(dt.getTime())) {
        lastAttemptText = dt.toLocaleTimeString("en-US", {
          hour: "numeric",
          minute: "2-digit",
        });
      }
    }
  }

  if (params.isDialing) {
    return {
      status: "in_progress",
      telemetryLabel: "In Progress",
      ticketBadgeLabel: hasAttempted ? "CALL IN PROGRESS" : "DIALING...",
      attemptCount: effectiveCount,
      lastAttemptText,
      canRecordOutcome: true,
    };
  }

  if (hasAttempted) {
    return {
      status: params.isInLiveSession ? "in_progress" : "attempted",
      telemetryLabel: params.isInLiveSession ? "In Progress" : "Call Attempted",
      ticketBadgeLabel:
        effectiveCount > 1 ? `ATTEMPTED (${effectiveCount})` : "CALL ATTEMPTED",
      attemptCount: effectiveCount,
      lastAttemptText,
      canRecordOutcome: true,
    };
  }

  return {
    status: "not_attempted",
    telemetryLabel: "Not Yet Attempted",
    ticketBadgeLabel: "NOT YET CONTACTED",
    attemptCount: 0,
    lastAttemptText: null,
    canRecordOutcome: true,
  };
}

/**
 * Restores the active 3-step machine stage without silently skipping ahead on fresh leads.
 */
export function getInitialMachineStep(params: {
  savedStepId?: number | null;
  hasAttempted: boolean;
  hasExistingNotes: boolean;
}): DiscoveryMachineStep {
  if (params.savedStepId === 3) return 3;
  if (params.savedStepId === 2) return 2;
  if (params.hasAttempted && params.hasExistingNotes) return 2;
  return 1;
}

/** Strips formatting from a phone number for tel: href links */
export function normalizeDialablePhone(raw?: string | null): string | null {
  const digits = String(raw || "").replace(/[^\d+]/g, "");
  return digits.length >= 7 ? digits : null;
}

export interface QuoCallLogRowView {
  id: string | number;
  attemptLabel: string;
  startedLabel: string;
  durationLabel: string;
  timestampMs: number;
  durationSeconds: number;
}

export interface QuoSessionLogSummary {
  rows: QuoCallLogRowView[];
  loggedCount: number;
  isMatched: boolean;
  statusLine: string;
  gapLabel: string | null;
  isHistoricalFallback: boolean;
}

/** Formats duration seconds into crisp MM:SS hardware display (e.g., 38 -> "00:38") */
export function formatCallDurationMmSs(seconds?: number | null): string {
  const safe = Math.max(0, Math.floor(Number(seconds) || 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

/** Formats call timestamp into compact local time (e.g., "4:16 PM") */
export function formatQuoStartTime(raw?: string | Date | null): string {
  if (!raw) return "--:--";
  const dt = raw instanceof Date ? raw : new Date(String(raw));
  if (Number.isNaN(dt.getTime())) return "--:--";
  return dt.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
}

/** Formats elapsed spacing between earliest and latest call attempt in the session */
export function formatCallGapLabel(firstMs: number, lastMs: number): string | null {
  if (!Number.isFinite(firstMs) || !Number.isFinite(lastMs) || lastMs <= firstMs) return null;
  const diffSec = Math.round((lastMs - firstMs) / 1000);
  if (diffSec < 60) return "< 1 min apart";
  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) return `${diffMin} min apart`;
  const hrs = Math.floor(diffMin / 60);
  const remMin = diffMin % 60;
  return remMin > 0 ? `${hrs}h ${remMin}m apart` : `${hrs} hr apart`;
}

/** Builds deterministic TSK-XXXXX task code from a linked task ID or fallback lead ID */
export function formatDiscoveryTaskCode(
  taskId?: number | null,
  leadId?: number | null
): string {
  const idNum = Number(taskId || leadId || 0);
  if (!Number.isFinite(idNum) || idNum <= 0) return "TSK-00001";
  return `TSK-${String(Math.floor(idNum)).padStart(5, "0")}`;
}

export const REQUIRED_NO_ANSWER_CALLS = 2;

export interface NoAnswerReadinessResult {
  isReady: boolean;
  hasMinimumCalls: boolean;
  needsReason: boolean;
  dotTone: "ready" | "error";
  statusText: string;
}

/**
 * Enforces the 2-call minimum policy (and No-Voicemail reason rule)
 * before Mark Task Complete can be clicked on the No Answer console.
 */
export function evaluateNoAnswerReadiness(params: {
  sessionCallCount: number;
  leftVoicemail: boolean;
  noVoicemailReason: "mailbox_full" | "not_set_up" | "other" | null;
  customNoVoicemailReason: string;
  isCompleting?: boolean;
}): NoAnswerReadinessResult {
  const count = Math.max(0, Math.floor(Number(params.sessionCallCount) || 0));
  const hasMinimumCalls = count >= REQUIRED_NO_ANSWER_CALLS;
  const hasValidReason =
    params.noVoicemailReason === "mailbox_full" ||
    params.noVoicemailReason === "not_set_up" ||
    (params.noVoicemailReason === "other" && params.customNoVoicemailReason.trim().length > 0);
  const needsReason = !params.leftVoicemail && !hasValidReason;
  const isReady = hasMinimumCalls && !needsReason;

  if (params.isCompleting) {
    return {
      isReady: false,
      hasMinimumCalls,
      needsReason,
      dotTone: "ready",
      statusText: "Completing task…",
    };
  }

  if (!hasMinimumCalls) {
    return {
      isReady: false,
      hasMinimumCalls: false,
      needsReason,
      dotTone: "error",
      statusText: `Call 2 times required (${count} of ${REQUIRED_NO_ANSWER_CALLS})`,
    };
  }

  if (needsReason) {
    return {
      isReady: false,
      hasMinimumCalls: true,
      needsReason: true,
      dotTone: "error",
      statusText: "Reason required",
    };
  }

  return {
    isReady: true,
    hasMinimumCalls: true,
    needsReason: false,
    dotTone: "ready",
    statusText: "Ready to complete",
  };
}

/**
 * Extracts real Quo voice calls for the current discovery session (filtering out SMS)
 * and computes live reconciliation status against the advocate's session call counter.
 */
export function buildSessionQuoCallSummary(params: {
  callLogs?: any[];
  discoveryStartedAt?: string | null;
  expectedCallCount: number;
  nowMs?: number;
}): QuoSessionLogSummary {
  const rawLogs = Array.isArray(params.callLogs) ? params.callLogs : [];
  const nowMs = params.nowMs ?? Date.now();

  const voiceCalls = rawLogs
    .filter((log: any) => {
      if (!log) return false;
      const evt = String(log.eventType || "").toLowerCase();
      if (evt.startsWith("message.") || Boolean(log.smsBody)) return false;
      return true;
    })
    .map((log: any, idx: number) => {
      const tsRaw = log.createdAt || log.startedAt || log.timestamp || null;
      const dt = tsRaw ? new Date(String(tsRaw)) : null;
      const timestampMs = dt && !Number.isNaN(dt.getTime()) ? dt.getTime() : 0;
      const durationSeconds = Math.max(0, Math.floor(Number(log.durationSeconds ?? log.duration ?? 0)));
      return {
        id: log.id ?? log.quoCallId ?? `quo_${idx}`,
        timestampMs,
        tsRaw,
        durationSeconds,
      };
    })
    .filter((c) => c.timestampMs > 0);

  // Session window: 30 min prior to discovery start (or last 6 hours if not started)
  const startedMs = params.discoveryStartedAt ? new Date(params.discoveryStartedAt).getTime() : NaN;
  const sessionCutoffMs = Number.isFinite(startedMs)
    ? startedMs - 30 * 60 * 1000
    : nowMs - 6 * 60 * 60 * 1000;

  let selected = voiceCalls.filter((c) => c.timestampMs >= sessionCutoffMs);
  let isHistoricalFallback = false;

  if (selected.length === 0 && voiceCalls.length > 0) {
    // Show most recent 3 calls on file if none occurred in the active session window
    selected = [...voiceCalls].sort((a, b) => b.timestampMs - a.timestampMs).slice(0, 3);
    isHistoricalFallback = true;
  }

  // Chronological ascending so Call 1 is earliest, Call 2 is second, etc.
  selected.sort((a, b) => a.timestampMs - b.timestampMs);

  const rows: QuoCallLogRowView[] = selected.map((c, idx) => ({
    id: c.id,
    attemptLabel: `Call ${idx + 1}`,
    startedLabel: formatQuoStartTime(c.tsRaw),
    durationLabel: formatCallDurationMmSs(c.durationSeconds),
    timestampMs: c.timestampMs,
    durationSeconds: c.durationSeconds,
  }));

  const loggedCount = rows.length;
  const expected = Math.max(loggedCount, Math.max(0, Math.floor(params.expectedCallCount || 0)));
  const gapLabel =
    rows.length >= 2
      ? formatCallGapLabel(rows[0].timestampMs, rows[rows.length - 1].timestampMs)
      : null;

  let statusLine = "No Quo calls logged yet";
  if (loggedCount > 0) {
    const noun = expected === 1 ? "call" : "calls";
    const base = `${loggedCount} of ${expected} ${noun} logged`;
    if (gapLabel) {
      statusLine = `${base} · ${gapLabel}`;
    } else if (isHistoricalFallback) {
      statusLine = `${base} · Prior call history`;
    } else {
      statusLine = base;
    }
  }

  return {
    rows,
    loggedCount,
    isMatched: loggedCount > 0 && loggedCount >= Math.max(1, params.expectedCallCount || 0),
    statusLine,
    gapLabel,
    isHistoricalFallback,
  };
}

export interface ApprovalOfferOption {
  key: string;
  label: string;
  planName: string;
  monthlyPrice: number;
  annualPrice: number;
  enrollmentMode: "standard" | "custom";
  backendPlanKey: string;
}

const DEFAULT_APPROVAL_OFFERS: ApprovalOfferOption[] = [
  {
    key: "annual_advocacy",
    label: "Annual Advocacy Plan",
    planName: "Annual Advocacy",
    monthlyPrice: 103.5,
    annualPrice: 1242,
    enrollmentMode: "custom",
    backendPlanKey: "anchor",
  },
  {
    key: "navigator",
    label: "Navigator Plan",
    planName: "Navigator",
    monthlyPrice: 55,
    annualPrice: 660,
    enrollmentMode: "standard",
    backendPlanKey: "navigator",
  },
  {
    key: "anchor",
    label: "Anchor Plan",
    planName: "Anchor",
    monthlyPrice: 105,
    annualPrice: 1260,
    enrollmentMode: "standard",
    backendPlanKey: "anchor",
  },
  {
    key: "family",
    label: "Family Plan",
    planName: "Family",
    monthlyPrice: 135,
    annualPrice: 1620,
    enrollmentMode: "standard",
    backendPlanKey: "family",
  },
];

/**
 * Resolves the Family Portal Sign-Up offer dropdown options from real published enrollment plans,
 * preserving "Annual Advocacy Plan" as the primary default option.
 */
export function resolveApprovalOfferOptions(
  publishedPlans?: any[] | null
): ApprovalOfferOption[] {
  const byKey = new Map<string, ApprovalOfferOption>();
  byKey.set("annual_advocacy", DEFAULT_APPROVAL_OFFERS[0]);

  if (Array.isArray(publishedPlans) && publishedPlans.length > 0) {
    for (const p of publishedPlans) {
      if (!p?.key) continue;
      const key = String(p.key);
      const rawName = String(p.name || key).trim();
      const label = /plan$/i.test(rawName) ? rawName : `${rawName} Plan`;
      const monthly = Number(p.monthlyPrice) || 105;
      const annual = Number(p.annualPrice) || Number((monthly * 12).toFixed(2));
      byKey.set(key, {
        key,
        label,
        planName: rawName,
        monthlyPrice: monthly,
        annualPrice: annual,
        enrollmentMode: key === "annual_advocacy" ? "custom" : "standard",
        backendPlanKey: key === "annual_advocacy" ? "anchor" : key,
      });
    }
  } else {
    for (const def of DEFAULT_APPROVAL_OFFERS) {
      byKey.set(def.key, def);
    }
  }

  return Array.from(byKey.values());
}

/**
 * Builds the authenticated staff preview URL for the Family Portal sign-up experience.
 */
export function buildFamilyPortalPreviewUrl(params: {
  leadId: number;
  studentContactId?: number | null;
  parentContactId?: number | null;
  offerKey?: string;
}): string {
  const qs = new URLSearchParams();
  qs.set("preview", "true");
  const contactId = params.studentContactId || params.parentContactId || null;
  if (contactId && Number.isFinite(contactId) && contactId > 0) {
    qs.set("contactId", String(contactId));
  }
  if (params.leadId && Number.isFinite(params.leadId) && params.leadId > 0) {
    qs.set("leadId", String(params.leadId));
  }
  if (params.offerKey) {
    qs.set("plan", params.offerKey);
  }
  qs.set("tab", "contracts");
  return `/portal?${qs.toString()}`;
}

export type FollowUpMethodOption = "Phone" | "Text / SMS" | "Email" | "Video Call";

export const FOLLOW_UP_METHOD_OPTIONS: readonly FollowUpMethodOption[] = [
  "Phone",
  "Text / SMS",
  "Email",
  "Video Call",
];

export const FOLLOW_UP_TIME_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: "08:00", label: "8:00 AM" },
  { value: "08:30", label: "8:30 AM" },
  { value: "09:00", label: "9:00 AM" },
  { value: "09:30", label: "9:30 AM" },
  { value: "10:00", label: "10:00 AM" },
  { value: "10:30", label: "10:30 AM" },
  { value: "11:00", label: "11:00 AM" },
  { value: "11:30", label: "11:30 AM" },
  { value: "12:00", label: "12:00 PM" },
  { value: "12:30", label: "12:30 PM" },
  { value: "13:00", label: "1:00 PM" },
  { value: "13:30", label: "1:30 PM" },
  { value: "14:00", label: "2:00 PM" },
  { value: "14:30", label: "2:30 PM" },
  { value: "15:00", label: "3:00 PM" },
  { value: "15:30", label: "3:30 PM" },
  { value: "16:00", label: "4:00 PM" },
  { value: "16:30", label: "4:30 PM" },
  { value: "17:00", label: "5:00 PM" },
  { value: "17:30", label: "5:30 PM" },
  { value: "18:00", label: "6:00 PM" },
];

export function formatTimeZoneShort(rawTimeZone?: string | null): string {
  const tz = String(rawTimeZone || "").trim().toLowerCase();
  if (tz.includes("central") || tz === "ct" || tz === "cst" || tz === "cdt") return "CT";
  if (tz.includes("mountain") || tz === "mt" || tz === "mst" || tz === "mdt") return "MT";
  if (tz.includes("pacific") || tz === "pt" || tz === "pst" || tz === "pdt") return "PT";
  return "ET";
}

export function buildFollowUpCheckInIso(dateStr: string, timeStr: string): string | null {
  const cleanDate = String(dateStr || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) return null;
  const cleanTime = /^\d{2}:\d{2}$/.test(String(timeStr || "").trim())
    ? String(timeStr).trim()
    : "10:00";
  const dt = new Date(`${cleanDate}T${cleanTime}:00`);
  return Number.isNaN(dt.getTime()) ? null : dt.toISOString();
}

export const DECLINE_CLOSING_REASONS: readonly string[] = [
  "Family declined services",
  "Not a fit for Waypoint services",
  "Cost / budget constraints",
  "Chose another advocate or attorney",
  "Resolved issue with school directly",
  "Outside service scope / legal referral needed",
  "No longer needs support",
  "Other reason",
];

export const DEFAULT_RESCHEDULE_SLOTS: readonly string[] = [
  "10:00",
  "11:30",
  "14:30",
  "16:00",
];

const WEEKLY_HOURS_DAY_KEYS = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
] as const;

export function parseWeeklyAvailableDayIndices(weeklyHoursRaw?: string | null): Set<number> {
  if (!weeklyHoursRaw) return new Set([1, 2, 3, 4, 5]);
  try {
    const parsed = JSON.parse(weeklyHoursRaw) as Record<string, unknown>;
    const days = new Set<number>();
    WEEKLY_HOURS_DAY_KEYS.forEach((key, idx) => {
      const entry = parsed?.[key];
      if (Array.isArray(entry) && entry.length > 0) {
        days.add(idx);
      }
    });
    return days.size > 0 ? days : new Set([1, 2, 3, 4, 5]);
  } catch {
    return new Set([1, 2, 3, 4, 5]);
  }
}

export function formatTime24To12(time24: string): string {
  const clean = String(time24 || "").trim();
  if (/am|pm/i.test(clean)) return clean;
  const match = clean.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return clean || "10:00 AM";
  const h = Number(match[1]);
  const m = match[2];
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${m} ${suffix}`;
}

export function parseLocalDateYmd(dateYmd: string): Date | null {
  const match = String(dateYmd || "").trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const dt = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12, 0, 0);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

export function toLocalDateYmd(year: number, monthIndex: number, day: number): string {
  const mm = String(monthIndex + 1).padStart(2, "0");
  const dd = String(day).padStart(2, "0");
  return `${year}-${mm}-${dd}`;
}

export function formatRescheduleDateLong(dateYmd: string): string {
  const dt = parseLocalDateYmd(dateYmd);
  if (!dt) return "Select a date";
  return dt.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

export function formatRescheduleSummaryChip(
  dateYmd: string,
  time24: string,
  tzShort: string
): string {
  const dt = parseLocalDateYmd(dateYmd);
  const datePart = dt
    ? dt.toLocaleDateString("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
      })
    : "Select date";
  const timePart = formatTime24To12(time24);
  return `${datePart} · ${timePart} ${tzShort || "ET"}`;
}

/**
 * Builds a Monday-first calendar grid (matching M T W T F S S layout) for the given month.
 */
export function buildMondayFirstMonthGrid(year: number, monthIndex: number): Array<number | null> {
  const firstDowSun0 = new Date(year, monthIndex, 1).getDay(); // 0=Sun..6=Sat
  const leadingBlanks = (firstDowSun0 + 6) % 7; // 0=Mon..6=Sun
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const cells: Array<number | null> = [];
  for (let i = 0; i < leadingBlanks; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  return cells;
}
