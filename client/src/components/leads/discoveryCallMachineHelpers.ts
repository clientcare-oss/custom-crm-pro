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
