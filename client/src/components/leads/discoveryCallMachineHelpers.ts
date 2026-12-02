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
