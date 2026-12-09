/**
 * Crofty Voice Usage Telemetry Recorder & Pause/Seek-Accurate Listening Tracker
 *
 * Client-side instrumentation shared across the entire Waypoint CRM and Parent Portal.
 * Privacy guarantee: strictly records technical IDs (visitId, playbackAttemptId, clipId,
 * instructionKey, non-PII generic instructionLabel, taskId, pageId) — NEVER spoken text,
 * student names, documents, emails, or audio.
 */

export type ClientVoiceEventType =
  | "listen_visible"
  | "listen_tap"
  | "playback_start"
  | "playback_progress"
  | "playback_end"
  | "playback_failed"
  | "playback_abandoned"
  | "playback_unknown"
  | "task_completed";

export interface ClientVoiceEventPayload {
  eventId: string;
  visitId: string;
  pageId: string;
  eventType: ClientVoiceEventType;
  playbackAttemptId?: string | null;
  clipId?: string | null;
  instructionKey?: string | null;
  instructionLabel?: string | null;
  taskId?: string | null;
  sourceKind?: "saved" | "newly_generated" | null;
  triggerKind: "user_initiated" | "automatic";
  isReplay: boolean;
  latencyMs?: number | null;
  audioDurationMs?: number | null;
  heardMs?: number | null;
  heardPct?: number | null;
  stopPointPct?: number | null;
  promptLengthBucket?: "short_prompt" | "longer_explanation" | null;
  outcome?: "completed" | "stopped" | "failed" | "abandoned" | "unknown" | null;
  failureCode?: string | null;
  provider?: string | null;
  occurredAt: string;
}

export type VoiceEventBatchSender = (events: ClientVoiceEventPayload[]) => Promise<unknown>;

const VISIT_STORAGE_KEY = "waypoint_crofty_visit_id_v1";
const VISIBLE_DEDUP_STORAGE_KEY = "waypoint_crofty_visible_dedup_v1";

let batchSender: VoiceEventBatchSender | null = null;
let pendingQueue: ClientVoiceEventPayload[] = [];
let flushTimer: ReturnType<typeof setTimeout> | null = null;
const memoryVisibleKeys = new Set<string>();
const playedInstructionKeysThisVisit = new Set<string>();

interface ActiveWaitAttempt {
  attemptId: string;
  pageId: string;
  instructionKey?: string | null;
  instructionLabel?: string | null;
  taskId?: string | null;
  triggerKind: "user_initiated" | "automatic";
  isReplay: boolean;
  started: boolean;
  settled: boolean;
}
let activeWaitAttempt: ActiveWaitAttempt | null = null;
let activeUnloadHandler: (() => void) | null = null;
let unloadBound = false;

export function makeUniqueId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function getCroftyVisitId(): string {
  if (typeof window === "undefined") return "visit_ssr";
  try {
    const existing = window.sessionStorage.getItem(VISIT_STORAGE_KEY);
    if (existing) return existing;
    const created = makeUniqueId("visit");
    window.sessionStorage.setItem(VISIT_STORAGE_KEY, created);
    return created;
  } catch {
    return "visit_ephemeral";
  }
}

export function hasPlayedInstructionInVisit(instructionKey: string): boolean {
  return playedInstructionKeysThisVisit.has(instructionKey);
}

export function markInstructionPlayedInVisit(instructionKey: string): void {
  if (instructionKey) {
    playedInstructionKeysThisVisit.add(instructionKey);
  }
}

export function setCroftyTelemetrySender(sender: VoiceEventBatchSender | null): void {
  batchSender = sender;
  bindLifecycleUnloadHandlers();
  if (sender && pendingQueue.length > 0) {
    void flushCroftyVoiceEvents();
  }
}

export function setPendingPlaybackAttempt(attempt: ActiveWaitAttempt | null): void {
  activeWaitAttempt = attempt;
}

export function setActivePlayingUnloadFlush(handler: (() => void) | null): void {
  activeUnloadHandler = handler;
}

function bindLifecycleUnloadHandlers(): void {
  if (unloadBound || typeof window === "undefined") return;
  unloadBound = true;

  const handleDepart = () => {
    if (activeWaitAttempt && !activeWaitAttempt.started && !activeWaitAttempt.settled) {
      activeWaitAttempt.settled = true;
      enqueueCroftyVoiceEvent({
        eventId: `aband_${activeWaitAttempt.attemptId}`,
        visitId: getCroftyVisitId(),
        pageId: activeWaitAttempt.pageId,
        eventType: "playback_abandoned",
        playbackAttemptId: activeWaitAttempt.attemptId,
        instructionKey: activeWaitAttempt.instructionKey ?? null,
        instructionLabel: activeWaitAttempt.instructionLabel ?? null,
        taskId: activeWaitAttempt.taskId ?? null,
        triggerKind: activeWaitAttempt.triggerKind,
        isReplay: activeWaitAttempt.isReplay,
        outcome: "abandoned",
        failureCode: "page_departed",
        occurredAt: new Date().toISOString(),
      });
    }
    if (activeUnloadHandler) {
      try {
        activeUnloadHandler();
      } catch {
        // ignore unload errors
      }
    }
    void flushCroftyVoiceEvents();
  };

  window.addEventListener("pagehide", handleDepart);
}

export function enqueueCroftyVoiceEvent(event: ClientVoiceEventPayload): void {
  pendingQueue.push(event);
  if (pendingQueue.length >= 10) {
    void flushCroftyVoiceEvents();
    return;
  }
  if (!flushTimer) {
    flushTimer = setTimeout(() => {
      flushTimer = null;
      void flushCroftyVoiceEvents();
    }, 600);
  }
}

export async function flushCroftyVoiceEvents(): Promise<void> {
  if (!batchSender || pendingQueue.length === 0) return;
  const batch = pendingQueue.splice(0, 50);
  try {
    await batchSender(batch);
  } catch {
    // Re-queue once on transient failure (capped so memory never grows unbounded)
    if (pendingQueue.length < 100) {
      pendingQueue = [...batch, ...pendingQueue].slice(0, 100);
    }
  }
}

/**
 * Records idempotent `listen_visible` once per (visitId, pageId, taskId) so refreshes
 * never duplicate eligible visit counts.
 */
export function recordCroftyListenVisible(params: {
  pageId: string;
  taskId?: string | null;
  instructionKey?: string | null;
  instructionLabel?: string | null;
}): void {
  if (!params.pageId) return;
  const visitId = getCroftyVisitId();
  const dedupKey = `vis::${visitId}::${params.pageId}::${params.taskId ?? "page"}`;
  if (memoryVisibleKeys.has(dedupKey)) return;

  if (typeof window !== "undefined") {
    try {
      const storedRaw = window.sessionStorage.getItem(VISIBLE_DEDUP_STORAGE_KEY);
      const storedSet = new Set<string>(storedRaw ? (JSON.parse(storedRaw) as string[]) : []);
      if (storedSet.has(dedupKey)) {
        memoryVisibleKeys.add(dedupKey);
        return;
      }
      storedSet.add(dedupKey);
      window.sessionStorage.setItem(
        VISIBLE_DEDUP_STORAGE_KEY,
        JSON.stringify(Array.from(storedSet).slice(-120))
      );
    } catch {
      // ignore storage quota errors
    }
  }

  memoryVisibleKeys.add(dedupKey);
  enqueueCroftyVoiceEvent({
    eventId: dedupKey,
    visitId,
    pageId: params.pageId,
    eventType: "listen_visible",
    taskId: params.taskId ?? null,
    instructionKey: params.instructionKey ?? null,
    instructionLabel: params.instructionLabel ?? null,
    triggerKind: "user_initiated",
    isReplay: false,
    occurredAt: new Date().toISOString(),
  });
}

/**
 * Records idempotent `task_completed` tied to the current visit so PG-042 can compare
 * task completion after listening vs. visible-but-never-played in the same visit.
 */
export function recordCroftyTaskCompleted(params: {
  pageId: string;
  taskId: string;
  instructionKey?: string | null;
  instructionLabel?: string | null;
}): void {
  if (!params.taskId) return;
  const visitId = getCroftyVisitId();
  enqueueCroftyVoiceEvent({
    eventId: `taskdone::${visitId}::${params.taskId}`,
    visitId,
    pageId: params.pageId || "PG-001",
    eventType: "task_completed",
    taskId: params.taskId,
    instructionKey: params.instructionKey ?? null,
    instructionLabel: params.instructionLabel ?? null,
    triggerKind: "user_initiated",
    isReplay: false,
    occurredAt: new Date().toISOString(),
  });
  void flushCroftyVoiceEvents();
}

/**
 * Pure played-interval merger: merges overlapping `[start, end]` intervals (in seconds)
 * so pauses add 0s, seeking/skipping forward leaves a gap that is NOT counted as heard,
 * and re-listening to a segment never inflates heard % above 100%.
 */
export function mergePlayedIntervals(
  intervals: Array<[number, number]>
): Array<[number, number]> {
  const valid = intervals
    .filter(([s, e]) => Number.isFinite(s) && Number.isFinite(e) && e > s)
    .map(([s, e]): [number, number] => [Math.max(0, s), Math.max(0, e)])
    .sort((a, b) => a[0] - b[0]);

  if (valid.length === 0) return [];
  const merged: Array<[number, number]> = [[valid[0]![0], valid[0]![1]]];
  for (let i = 1; i < valid.length; i += 1) {
    const [s, e] = valid[i]!;
    const last = merged[merged.length - 1]!;
    if (s <= last[1] + 0.05) {
      last[1] = Math.max(last[1], e);
    } else {
      merged.push([s, e]);
    }
  }
  return merged;
}

/**
 * Pause- and seek-aware tracker for HTMLAudioElement playback.
 * Prevents skipped audio from counting as heard and keeps pause/resume as one play.
 */
export class HeardIntervalTracker {
  private readonly intervals: Array<[number, number]> = [];
  private activeSegStart: number | null = null;
  private lastKnownTime = 0;
  private stopPointSec = 0;
  private isPlayingNow = false;

  onPlay(currentTimeSec: number): void {
    const t = Math.max(0, currentTimeSec || 0);
    this.isPlayingNow = true;
    this.activeSegStart = t;
    this.lastKnownTime = t;
    this.stopPointSec = t;
  }

  onTimeUpdate(currentTimeSec: number): void {
    const t = Math.max(0, currentTimeSec || 0);
    if (!this.isPlayingNow) {
      this.lastKnownTime = t;
      return;
    }
    if (this.activeSegStart === null) {
      this.activeSegStart = t;
      this.lastKnownTime = t;
      this.stopPointSec = t;
      return;
    }
    const delta = t - this.lastKnownTime;
    if (delta >= 0 && delta <= 1.5) {
      // Natural continuous playback
      this.lastKnownTime = t;
      this.stopPointSec = t;
    } else {
      // Discontinuity (seek / skip): close previous played segment without counting the gap!
      if (this.lastKnownTime > this.activeSegStart) {
        this.intervals.push([this.activeSegStart, this.lastKnownTime]);
      }
      this.activeSegStart = t;
      this.lastKnownTime = t;
      this.stopPointSec = t;
    }
  }

  onSeeking(): void {
    if (this.activeSegStart !== null && this.lastKnownTime > this.activeSegStart) {
      this.intervals.push([this.activeSegStart, this.lastKnownTime]);
    }
    this.activeSegStart = null;
  }

  onSeeked(currentTimeSec: number): void {
    const t = Math.max(0, currentTimeSec || 0);
    this.lastKnownTime = t;
    this.stopPointSec = t;
    this.activeSegStart = this.isPlayingNow ? t : null;
  }

  onPause(currentTimeSec: number): void {
    const t = Math.max(0, currentTimeSec || 0);
    if (this.isPlayingNow && this.activeSegStart !== null) {
      const segEnd = t >= this.activeSegStart && t - this.lastKnownTime <= 1.5 ? t : this.lastKnownTime;
      if (segEnd > this.activeSegStart) {
        this.intervals.push([this.activeSegStart, segEnd]);
      }
    }
    this.isPlayingNow = false;
    this.activeSegStart = null;
    this.lastKnownTime = t;
    this.stopPointSec = t;
  }

  getSummary(durationSec: number): {
    audioDurationMs: number;
    heardMs: number;
    heardPct: number;
    stopPointPct: number;
    promptLengthBucket: "short_prompt" | "longer_explanation";
  } {
    const safeDur = Math.max(0.1, durationSec || 0.1);
    const snapshot: Array<[number, number]> = [...this.intervals];
    if (this.isPlayingNow && this.activeSegStart !== null && this.lastKnownTime > this.activeSegStart) {
      snapshot.push([this.activeSegStart, this.lastKnownTime]);
    }
    const merged = mergePlayedIntervals(snapshot);
    const heardSec = Math.min(
      safeDur,
      merged.reduce((sum, [s, e]) => sum + Math.max(0, Math.min(safeDur, e) - Math.min(safeDur, s)), 0)
    );
    const audioDurationMs = Math.round(safeDur * 1000);
    const heardMs = Math.round(heardSec * 1000);
    const heardPct = Math.round((heardSec / safeDur) * 1000) / 10;
    const stopPointPct = Math.round((Math.min(safeDur, this.stopPointSec) / safeDur) * 1000) / 10;

    return {
      audioDurationMs,
      heardMs,
      heardPct,
      stopPointPct,
      promptLengthBucket: audioDurationMs <= 15000 ? "short_prompt" : "longer_explanation",
    };
  }
}
