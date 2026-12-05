export type CallLogStatusKind = "completed" | "missed" | "voicemail" | "callback_requested";

export interface CallCommunicationInsightsInput {
  summary?: string | null;
  transcript?: string | null;
  voicemailTranscript?: string | null;
  rawPayload?: Record<string, unknown> | null;
  isMissed?: boolean;
  isVoicemail?: boolean;
  isCallbackRequest?: boolean;
  callbackStatus?: string | null;
  linkedTaskTitles?: string[];
  durationSeconds?: number | null;
  direction?: "inbound" | "outbound";
}

export interface CallCommunicationInsights {
  shortSummary: string;
  tasksNeeded: string[];
  priorityItems: string[];
  callStatus: CallLogStatusKind;
  callDirectionLabel: string;
  durationLabel: string | null;
}

const PRIORITY_TRIGGER_RE =
  /\b(urgent|priority|asap|immediately|critical|deadline|due\s+(?:today|tomorrow|by|on)|within\s+\d+\s+(?:business\s+)?days?|before\s+the\s+(?:iep|meeting)|iep\s+meeting|due\s+process|state\s+complaint|prior\s+written\s+notice|\bpwn\b|suspension|manifestation|fape|evaluation\s+(?:timeline|consent)|emergency|high\s+priority)\b/i;

const TASK_ACTION_RE =
  /\b(need(?:s)?\s+to|please\s+(?:send|upload|sign|share|review|submit|email|call)|follow[\s-]?up|upload|sign\s+(?:and\s+return|the)|schedule|send\s+(?:the|over|a)|request\s+(?:an?|the)|email\s+(?:the\s+)?school|return\s+call|confirm\s+(?:attendance|date|time)|submit\s+(?:the|a)|prepare\s+(?:for|the))\b/i;

export function formatCallDuration(durationSeconds?: number | null): string | null {
  if (typeof durationSeconds !== "number" || !Number.isFinite(durationSeconds) || durationSeconds <= 0) {
    return null;
  }
  const total = Math.round(durationSeconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;

  if (hours > 0) {
    return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  }
  if (minutes > 0) {
    return seconds > 0 ? `${minutes}m ${seconds}s` : `${minutes}m`;
  }
  return `${seconds}s`;
}

function cleanLine(raw: string): string {
  return raw
    .replace(/^[\s•*\-–—\d.)\]]+/, "")
    .replace(/\s+/g, " ")
    .trim();
}

function pushUnique(target: string[], candidate: string, maxItems: number): void {
  if (target.length >= maxItems) return;
  const cleaned = cleanLine(candidate);
  if (cleaned.length < 4) return;
  const key = cleaned.toLowerCase();
  if (target.some((item) => item.toLowerCase() === key)) return;
  target.push(cleaned.length > 140 ? `${cleaned.slice(0, 137).trimEnd()}...` : cleaned);
}

function toStringArray(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  const out: string[] = [];
  for (const item of val) {
    if (typeof item === "string" && item.trim()) {
      out.push(item.trim());
    } else if (item && typeof item === "object") {
      const obj = item as Record<string, unknown>;
      const text = obj.title ?? obj.text ?? obj.description ?? obj.label ?? obj.task;
      if (typeof text === "string" && text.trim()) out.push(text.trim());
    }
  }
  return out;
}

function parseLabeledSections(rawSummary: string): {
  overviewLines: string[];
  actionLines: string[];
  priorityLines: string[];
  takeawayLines: string[];
} {
  const overviewLines: string[] = [];
  const actionLines: string[] = [];
  const priorityLines: string[] = [];
  const takeawayLines: string[] = [];

  let mode: "overview" | "actions" | "priorities" | "takeaways" = "overview";
  for (const rawLine of rawSummary.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;

    if (/^(action\s*items?|tasks?(?:\s+needed)?|next\s*steps?|to[\s-]*do|follow[\s-]*ups?)\s*:?\s*$/i.test(line)) {
      mode = "actions";
      continue;
    }
    if (/^(priorit(?:y|ies)(?:\s+items?)?|urgent(?:\s+items?)?|important)\s*:?\s*$/i.test(line)) {
      mode = "priorities";
      continue;
    }
    if (/^(key\s*takeaways?|notes?|highlights?)\s*:?\s*$/i.test(line)) {
      mode = "takeaways";
      continue;
    }

    // Inline labeled prefix e.g. "Priority: IEP meeting Friday" or "Task: Upload signed consent"
    const inlinePriority = line.match(/^(?:priority|urgent|high\s*priority)\s*:\s*(.+)$/i);
    if (inlinePriority) {
      priorityLines.push(inlinePriority[1]);
      continue;
    }
    const inlineTask = line.match(/^(?:task|action\s*item|next\s*step|follow[\s-]*up)\s*:\s*(.+)$/i);
    if (inlineTask) {
      actionLines.push(inlineTask[1]);
      continue;
    }

    if (mode === "actions") actionLines.push(line);
    else if (mode === "priorities") priorityLines.push(line);
    else if (mode === "takeaways") takeawayLines.push(line);
    else overviewLines.push(line);
  }

  return { overviewLines, actionLines, priorityLines, takeawayLines };
}

function truncateAtWord(text: string, maxLen: number): string {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (cleaned.length <= maxLen) return cleaned;
  const cut = cleaned.slice(0, maxLen);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > maxLen * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}...`;
}

export function extractCallCommunicationInsights(
  input: CallCommunicationInsightsInput
): CallCommunicationInsights {
  const payload = input.rawPayload || {};
  const callData = ((payload.data as Record<string, unknown> | undefined)?.resource ||
    (payload.data as Record<string, unknown> | undefined)?.object ||
    (payload.data as Record<string, unknown> | undefined) ||
    (payload.call as Record<string, unknown> | undefined) ||
    {}) as Record<string, unknown>;
  const callSummaryObj = ((callData.callSummary ||
    callData.summary ||
    payload.callSummary ||
    (typeof payload.summary === "object" ? payload.summary : null)) ||
    {}) as Record<string, unknown>;

  const callStatus: CallLogStatusKind = input.isCallbackRequest
    ? "callback_requested"
    : input.isVoicemail
      ? "voicemail"
      : input.isMissed
        ? "missed"
        : "completed";

  const callDirectionLabel =
    callStatus === "callback_requested"
      ? "Callback Request"
      : callStatus === "voicemail"
        ? "Voicemail"
        : callStatus === "missed"
          ? "Missed Call"
          : input.direction === "outbound"
            ? "Outgoing Call"
            : "Incoming Call";

  const rawSummary = (input.summary || "").trim();
  const parsed = parseLabeledSections(rawSummary);

  const tasksNeeded: string[] = [];
  const priorityItems: string[] = [];

  // 1. Linked CRM tasks + explicit structured payload arrays
  for (const title of input.linkedTaskTitles || []) pushUnique(tasksNeeded, title, 5);
  for (const item of [
    ...toStringArray(callSummaryObj.actionItems),
    ...toStringArray(payload.actionItems),
    ...toStringArray(payload.tasks),
    ...toStringArray(payload.nextSteps),
    ...toStringArray(payload.followUps),
    ...parsed.actionLines,
  ]) {
    pushUnique(tasksNeeded, item, 5);
  }

  for (const item of [
    ...toStringArray(payload.priorities),
    ...toStringArray(payload.priorityItems),
    ...toStringArray(payload.urgentItems),
    ...toStringArray(payload.highPriority),
    ...toStringArray(callSummaryObj.priorities),
    ...parsed.priorityLines,
  ]) {
    pushUnique(priorityItems, item, 4);
  }

  // 2. Scan takeaways, summary sentences, and voicemail for priority cues & implied action tasks
  const corpus = [
    ...parsed.takeawayLines,
    ...parsed.overviewLines,
    ...(input.voicemailTranscript ? [input.voicemailTranscript] : []),
  ]
    .join(" ")
    .split(/(?<=[.!?])\s+/);

  for (const sentence of corpus) {
    const trimmed = cleanLine(sentence);
    if (trimmed.length < 8) continue;
    if (PRIORITY_TRIGGER_RE.test(trimmed)) {
      pushUnique(priorityItems, trimmed, 4);
    }
    if (tasksNeeded.length < 3 && TASK_ACTION_RE.test(trimmed)) {
      pushUnique(tasksNeeded, trimmed, 4);
    }
  }

  // Also promote urgent tasks into priority items so critical deadlines stand out clearly
  for (const task of tasksNeeded) {
    if (PRIORITY_TRIGGER_RE.test(task)) {
      pushUnique(priorityItems, task, 4);
    }
  }

  // Callback & missed call fallbacks
  const preferredTime = typeof payload.preferredTime === "string" ? payload.preferredTime : "";
  if (callStatus === "callback_requested") {
    if (/asap|earliest|urgent/i.test(preferredTime)) {
      pushUnique(priorityItems, `Callback requested (${preferredTime})`, 4);
    }
    if (tasksNeeded.length === 0) {
      pushUnique(tasksNeeded, "Return parent callback request", 5);
    }
  } else if (callStatus === "missed" && input.callbackStatus === "pending" && tasksNeeded.length === 0) {
    pushUnique(tasksNeeded, "Follow up on missed call", 5);
  }

  // 3. Build concise short summary
  let shortSummary = "";
  if (parsed.overviewLines.length > 0) {
    shortSummary = parsed.overviewLines.join(" ");
  } else if (typeof payload.note === "string" && payload.note.trim()) {
    shortSummary = payload.note.trim();
  } else if (input.voicemailTranscript?.trim()) {
    shortSummary = `Voicemail: ${input.voicemailTranscript.trim()}`;
  } else if (parsed.takeawayLines.length > 0) {
    shortSummary = parsed.takeawayLines.join(" ");
  } else if (input.transcript?.trim()) {
    shortSummary = input.transcript.trim();
  } else if (callStatus === "callback_requested") {
    shortSummary = preferredTime
      ? `Callback requested for ${preferredTime}.`
      : "Callback requested with Waypoint Advocates.";
  } else if (callStatus === "voicemail") {
    shortSummary = "Voicemail message received.";
  } else if (callStatus === "missed") {
    shortSummary = "Missed phone call.";
  } else {
    shortSummary = "Phone call with Waypoint Advocates.";
  }

  return {
    shortSummary: truncateAtWord(shortSummary, 220),
    tasksNeeded,
    priorityItems,
    callStatus,
    callDirectionLabel,
    durationLabel: formatCallDuration(input.durationSeconds),
  };
}
