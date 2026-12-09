/**
 * Crofty the Compass — Realistic Subtly-Scottish Neural Voice Engine (Instrumented)
 *
 * Plays genuine neural Scottish voice audio from `trpc.ai.croftySpeak`
 * (ElevenLabs -> OpenAI `gpt-4o-mini-tts` 50s Scottish gentleman ->
 * Cloudflare Workers AI Deepgram Aura Angus), with in-memory LRU caching for
 * instant repeats, automatic fallback to the most natural Scottish/UK local
 * browser voice when offline or under Scope A `local_only_ai`, AND full
 * lifecycle telemetry for PG-042 Crofty Voice Usage metrics:
 *   - listen_tap -> playback_start (tap-to-speak latency, saved vs newly generated)
 *   - pause/seek-accurate HeardIntervalTracker -> playback_end
 *   - clean separation of playback_failed vs playback_abandoned
 */
import type { CroftyVoiceProviderId } from "./croftyTypes";
import {
  enqueueCroftyVoiceEvent,
  flushCroftyVoiceEvents,
  getCroftyVisitId,
  hasPlayedInstructionInVisit,
  HeardIntervalTracker,
  makeUniqueId,
  markInstructionPlayedInVisit,
  setActivePlayingUnloadFlush,
  setPendingPlaybackAttempt,
} from "./croftyVoiceTelemetry";

export interface CroftyRemoteSynthRequest {
  text: string;
  preferredProvider?: "auto" | "openai" | "cloudflare_aura" | "elevenlabs";
  visitId?: string;
  playbackAttemptId?: string;
  pageId?: string;
  instructionKey?: string;
}

export interface CroftyRemoteSynthResponse {
  audioBase64: string | null;
  mimeType: string | null;
  provider: string;
  voiceLabel?: string;
  clipId?: string;
  sourceKind?: "saved" | "newly_generated" | null;
  generationId?: string | null;
  estimatedDurationMs?: number;
}

export type CroftyRemoteSynthesizer = (
  req: CroftyRemoteSynthRequest
) => Promise<CroftyRemoteSynthResponse>;

export interface CroftySpeakMetadata {
  pageId?: string;
  instructionKey?: string | null;
  instructionLabel?: string | null;
  taskId?: string | null;
  triggerKind?: "user_initiated" | "automatic";
  isReplay?: boolean;
}

export interface CroftyVoiceAdapter {
  readonly id: CroftyVoiceProviderId;
  isSupported(): boolean;
  speak(text: string, onEnd?: () => void, meta?: CroftySpeakMetadata): void;
  stop(): void;
}

let remoteSynthesizer: CroftyRemoteSynthesizer | null = null;

export function setCroftyRemoteSynthesizer(
  fn: CroftyRemoteSynthesizer | null
): void {
  remoteSynthesizer = fn;
}

/**
 * Selects the most natural seasoned Scottish or mature British male voice installed
 * in the browser when running offline or under `local_only_ai` privacy policy.
 */
export function selectPreferredScottishBrowserVoice(
  voices: SpeechSynthesisVoice[]
): SpeechSynthesisVoice | null {
  if (!voices || voices.length === 0) return null;

  const scoreVoice = (v: SpeechSynthesisVoice): number => {
    const name = (v.name || "").toLowerCase();
    const lang = (v.lang || "").toLowerCase();
    let score = 0;

    if (name.includes("scottish") && !name.includes("fiona")) {
      score += 130;
    }
    if (name.includes("angus") || name.includes("arthur") || name.includes("george")) {
      score += 115;
    }
    if (
      lang.startsWith("en-gb") &&
      (name.includes("google uk english male") ||
        name.includes("microsoft george") ||
        name.includes("microsoft ryan") ||
        name.includes("daniel") ||
        name.includes("oliver") ||
        name.includes("male"))
    ) {
      score += 95;
    }
    if (name.includes("fiona") || lang === "en-gb-scotland" || lang.startsWith("en-ie")) {
      score += 65;
    }
    if (lang.startsWith("en-gb")) {
      score += 45;
    }
    if (name.includes("natural") || name.includes("neural") || name.includes("enhanced")) {
      score += 20;
    }
    if (lang.startsWith("en")) {
      score += 10;
    }
    return score;
  };

  let best: SpeechSynthesisVoice | null = null;
  let bestScore = -1;
  for (const voice of voices) {
    const s = scoreVoice(voice);
    if (s > bestScore) {
      bestScore = s;
      best = voice;
    }
  }
  return bestScore > 0 ? best : null;
}

function buildClientClipFingerprint(cleanText: string, provider: string): string {
  // Fast deterministic non-PII technical hash (FNV-1a 64-bit pair) for browser-only fallback clips
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  const input = `${provider}::${cleanText}`;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `clip_b_${(h1 >>> 0).toString(16)}${(h2 >>> 0).toString(16)}`;
}

/**
 * Local Web Speech API fallback (zero external network calls).
 * Used automatically under `local_only_ai` policy, when offline, or in Browser-Only mode.
 */
class BrowserSpeechVoiceAdapter implements CroftyVoiceAdapter {
  readonly id: CroftyVoiceProviderId = "browser_tts";
  private activeAttemptEndFlush: (() => void) | null = null;

  isSupported(): boolean {
    return typeof window !== "undefined" && "speechSynthesis" in window;
  }

  speak(
    text: string,
    onEnd?: () => void,
    meta?: CroftySpeakMetadata,
    inheritedAttempt?: {
      attemptId: string;
      tapTimestampMs: number;
      clipId?: string;
      alreadyRecordedTap?: boolean;
    }
  ): void {
    const clean = text.replace(/[*_`#>-]/g, " ").replace(/\s+/g, " ").trim();
    if (!this.isSupported() || !clean) {
      onEnd?.();
      return;
    }

    this.stop();
    const visitId = getCroftyVisitId();
    const pageId = meta?.pageId || "PG-001";
    const triggerKind = meta?.triggerKind || "user_initiated";
    const instructionKey = meta?.instructionKey ?? null;
    const isReplay =
      Boolean(meta?.isReplay) ||
      (triggerKind === "user_initiated" &&
        Boolean(instructionKey) &&
        hasPlayedInstructionInVisit(instructionKey!));
    const attemptId = inheritedAttempt?.attemptId || makeUniqueId("att");
    const tapTs = inheritedAttempt?.tapTimestampMs || Date.now();
    const clipId = inheritedAttempt?.clipId || buildClientClipFingerprint(clean, "browser_tts");
    const estDurationMs = Math.max(1500, Math.round((clean.length / 13.5) * 1000));

    if (!inheritedAttempt?.alreadyRecordedTap && triggerKind === "user_initiated") {
      enqueueCroftyVoiceEvent({
        eventId: `tap_${attemptId}`,
        visitId,
        pageId,
        eventType: "listen_tap",
        playbackAttemptId: attemptId,
        clipId,
        instructionKey,
        instructionLabel: meta?.instructionLabel ?? null,
        taskId: meta?.taskId ?? null,
        triggerKind,
        isReplay,
        provider: "browser_tts",
        occurredAt: new Date(tapTs).toISOString(),
      });
    }

    let startedAtMs: number | null = null;
    let settled = false;

    const finalize = (outcome: "completed" | "stopped" | "failed", failureCode?: string) => {
      if (settled) return;
      settled = true;
      this.activeAttemptEndFlush = null;
      setActivePlayingUnloadFlush(null);
      if (outcome === "failed" && startedAtMs === null) {
        enqueueCroftyVoiceEvent({
          eventId: `fail_${attemptId}`,
          visitId,
          pageId,
          eventType: "playback_failed",
          playbackAttemptId: attemptId,
          clipId,
          instructionKey,
          instructionLabel: meta?.instructionLabel ?? null,
          taskId: meta?.taskId ?? null,
          triggerKind,
          isReplay,
          outcome: "failed",
          failureCode: failureCode || "speech_synthesis_error",
          provider: "browser_tts",
          occurredAt: new Date().toISOString(),
        });
      } else if (startedAtMs !== null) {
        const heardMs =
          outcome === "completed"
            ? estDurationMs
            : Math.min(estDurationMs, Math.max(0, Date.now() - startedAtMs));
        const heardPct = Math.round((heardMs / estDurationMs) * 1000) / 10;
        enqueueCroftyVoiceEvent({
          eventId: `end_${attemptId}`,
          visitId,
          pageId,
          eventType: "playback_end",
          playbackAttemptId: attemptId,
          clipId,
          instructionKey,
          instructionLabel: meta?.instructionLabel ?? null,
          taskId: meta?.taskId ?? null,
          sourceKind: "saved",
          triggerKind,
          isReplay,
          audioDurationMs: estDurationMs,
          heardMs,
          heardPct,
          stopPointPct: heardPct,
          promptLengthBucket: estDurationMs <= 15000 ? "short_prompt" : "longer_explanation",
          outcome,
          provider: "browser_tts",
          occurredAt: new Date().toISOString(),
        });
      }
      void flushCroftyVoiceEvents();
      onEnd?.();
    };

    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(clean);
      const preferred = selectPreferredScottishBrowserVoice(
        window.speechSynthesis.getVoices()
      );
      if (preferred) {
        utterance.voice = preferred;
        utterance.lang = preferred.lang;
      } else {
        utterance.lang = "en-GB";
      }
      utterance.rate = 0.93;
      utterance.pitch = 0.86;
      utterance.volume = 0.94;

      utterance.onstart = () => {
        startedAtMs = Date.now();
        if (instructionKey) markInstructionPlayedInVisit(instructionKey);
        enqueueCroftyVoiceEvent({
          eventId: `start_${attemptId}`,
          visitId,
          pageId,
          eventType: "playback_start",
          playbackAttemptId: attemptId,
          clipId,
          instructionKey,
          instructionLabel: meta?.instructionLabel ?? null,
          taskId: meta?.taskId ?? null,
          sourceKind: "saved",
          triggerKind,
          isReplay,
          latencyMs: Math.max(0, startedAtMs - tapTs),
          audioDurationMs: estDurationMs,
          provider: "browser_tts",
          occurredAt: new Date(startedAtMs).toISOString(),
        });
      };

      utterance.onend = () => finalize("completed");
      utterance.onerror = () => finalize("failed", "speech_synthesis_error");

      this.activeAttemptEndFlush = () => finalize("stopped");
      setActivePlayingUnloadFlush(this.activeAttemptEndFlush);
      window.speechSynthesis.speak(utterance);
    } catch {
      finalize("failed", "speech_synthesis_throw");
    }
  }

  stop(): void {
    if (this.activeAttemptEndFlush) {
      this.activeAttemptEndFlush();
    }
    if (!this.isSupported()) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore synthesis cancel errors
    }
  }
}

function base64ToBlobUrl(base64: string, mimeType: string): string {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType || "audio/mpeg" });
  return URL.createObjectURL(blob);
}

interface ClientCachedClip {
  url: string;
  clipId: string;
  provider: string;
  estimatedDurationMs: number;
}

/**
 * Primary realistic neural Scottish voice adapter backed by `trpc.ai.croftySpeak`.
 * Records accurate tap-to-speak latency, saved vs newly generated audio, pause/seek-
 * accurate listening depth, failed vs abandoned plays, and instant local repeats.
 */
class NeuralScottishVoiceAdapter implements CroftyVoiceAdapter {
  readonly id: CroftyVoiceProviderId;
  private readonly fallback = new BrowserSpeechVoiceAdapter();
  private readonly cache = new Map<string, ClientCachedClip>();
  private readonly maxCacheEntries = 24;
  private activeAudio: HTMLAudioElement | null = null;
  private activeStopFlush: (() => void) | null = null;
  private activeWaitingCancel: (() => void) | null = null;
  private playbackToken = 0;

  constructor(id: CroftyVoiceProviderId = "neural_scottish") {
    this.id = id;
  }

  isSupported(): boolean {
    if (typeof window === "undefined") return false;
    return typeof Audio !== "undefined" || this.fallback.isSupported();
  }

  private rememberClip(key: string, entry: ClientCachedClip): void {
    if (this.cache.has(key)) {
      this.cache.delete(key);
    }
    this.cache.set(key, entry);
    if (this.cache.size > this.maxCacheEntries) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey) {
        const oldEntry = this.cache.get(oldestKey);
        this.cache.delete(oldestKey);
        if (oldEntry?.url && typeof URL !== "undefined") {
          try {
            URL.revokeObjectURL(oldEntry.url);
          } catch {
            // ignore revoke errors
          }
        }
      }
    }
  }

  private playUrl(params: {
    url: string;
    token: number;
    fallbackText: string;
    attemptId: string;
    tapTs: number;
    clipId: string;
    sourceKind: "saved" | "newly_generated";
    provider: string;
    estimatedDurationMs: number;
    pageId: string;
    instructionKey: string | null;
    instructionLabel: string | null;
    taskId: string | null;
    triggerKind: "user_initiated" | "automatic";
    isReplay: boolean;
    onEnd?: () => void;
    meta?: CroftySpeakMetadata;
  }): void {
    if (params.token !== this.playbackToken || typeof Audio === "undefined") {
      params.onEnd?.();
      return;
    }

    const visitId = getCroftyVisitId();
    const audio = new Audio(params.url);
    audio.volume = 0.94;
    this.activeAudio = audio;

    const tracker = new HeardIntervalTracker();
    let hasRecordedStart = false;
    let hasRecordedEnd = false;

    const emitEnd = (outcome: "completed" | "stopped") => {
      if (hasRecordedEnd || !hasRecordedStart) return;
      hasRecordedEnd = true;
      setActivePlayingUnloadFlush(null);
      this.activeStopFlush = null;
      const durSec =
        Number.isFinite(audio.duration) && audio.duration > 0
          ? audio.duration
          : params.estimatedDurationMs / 1000;
      tracker.onPause(outcome === "completed" ? durSec : audio.currentTime);
      const summary = tracker.getSummary(durSec);
      enqueueCroftyVoiceEvent({
        eventId: `end_${params.attemptId}`,
        visitId,
        pageId: params.pageId,
        eventType: "playback_end",
        playbackAttemptId: params.attemptId,
        clipId: params.clipId,
        instructionKey: params.instructionKey,
        instructionLabel: params.instructionLabel,
        taskId: params.taskId,
        sourceKind: params.sourceKind,
        triggerKind: params.triggerKind,
        isReplay: params.isReplay,
        audioDurationMs: summary.audioDurationMs,
        heardMs: summary.heardMs,
        heardPct: summary.heardPct,
        stopPointPct: outcome === "completed" ? 100 : summary.stopPointPct,
        promptLengthBucket: summary.promptLengthBucket,
        outcome,
        provider: params.provider,
        occurredAt: new Date().toISOString(),
      });
      void flushCroftyVoiceEvents();
    };

    const cleanup = () => {
      if (this.activeAudio === audio) {
        this.activeAudio = null;
      }
      this.activeStopFlush = null;
      setActivePlayingUnloadFlush(null);
    };

    audio.addEventListener("playing", () => {
      tracker.onPlay(audio.currentTime);
      if (!hasRecordedStart) {
        hasRecordedStart = true;
        setPendingPlaybackAttempt(null);
        this.activeWaitingCancel = null;
        if (params.instructionKey) markInstructionPlayedInVisit(params.instructionKey);
        const startMs = Date.now();
        const durMs =
          Number.isFinite(audio.duration) && audio.duration > 0
            ? Math.round(audio.duration * 1000)
            : params.estimatedDurationMs;
        enqueueCroftyVoiceEvent({
          eventId: `start_${params.attemptId}`,
          visitId,
          pageId: params.pageId,
          eventType: "playback_start",
          playbackAttemptId: params.attemptId,
          clipId: params.clipId,
          instructionKey: params.instructionKey,
          instructionLabel: params.instructionLabel,
          taskId: params.taskId,
          sourceKind: params.sourceKind,
          triggerKind: params.triggerKind,
          isReplay: params.isReplay,
          latencyMs: Math.max(0, startMs - params.tapTs),
          audioDurationMs: durMs,
          promptLengthBucket: durMs <= 15000 ? "short_prompt" : "longer_explanation",
          provider: params.provider,
          occurredAt: new Date(startMs).toISOString(),
        });
      }
    });

    audio.addEventListener("timeupdate", () => {
      tracker.onTimeUpdate(audio.currentTime);
    });
    audio.addEventListener("seeking", () => tracker.onSeeking());
    audio.addEventListener("seeked", () => tracker.onSeeked(audio.currentTime));
    audio.addEventListener("pause", () => {
      if (!audio.ended) tracker.onPause(audio.currentTime);
    });

    audio.onended = () => {
      emitEnd("completed");
      cleanup();
      if (params.token === this.playbackToken) params.onEnd?.();
    };

    audio.onerror = () => {
      cleanup();
      setPendingPlaybackAttempt(null);
      if (!hasRecordedStart) {
        enqueueCroftyVoiceEvent({
          eventId: `fail_${params.attemptId}`,
          visitId,
          pageId: params.pageId,
          eventType: "playback_failed",
          playbackAttemptId: params.attemptId,
          clipId: params.clipId,
          instructionKey: params.instructionKey,
          instructionLabel: params.instructionLabel,
          taskId: params.taskId,
          sourceKind: params.sourceKind,
          triggerKind: params.triggerKind,
          isReplay: params.isReplay,
          outcome: "failed",
          failureCode: "audio_element_error",
          provider: params.provider,
          occurredAt: new Date().toISOString(),
        });
        void flushCroftyVoiceEvents();
      }
      if (params.token === this.playbackToken) {
        params.onEnd?.();
      }
    };

    this.activeStopFlush = () => emitEnd("stopped");
    setActivePlayingUnloadFlush(this.activeStopFlush);

    audio.play().catch((err) => {
      cleanup();
      setPendingPlaybackAttempt(null);
      const code =
        err instanceof DOMException && err.name === "NotAllowedError"
          ? "autoplay_blocked"
          : "audio_play_rejected";
      if (!hasRecordedStart) {
        enqueueCroftyVoiceEvent({
          eventId: `fail_${params.attemptId}`,
          visitId,
          pageId: params.pageId,
          eventType: "playback_failed",
          playbackAttemptId: params.attemptId,
          clipId: params.clipId,
          instructionKey: params.instructionKey,
          instructionLabel: params.instructionLabel,
          taskId: params.taskId,
          sourceKind: params.sourceKind,
          triggerKind: params.triggerKind,
          isReplay: params.isReplay,
          outcome: "failed",
          failureCode: code,
          provider: params.provider,
          occurredAt: new Date().toISOString(),
        });
        void flushCroftyVoiceEvents();
      }
      if (params.token === this.playbackToken) {
        params.onEnd?.();
      }
    });
  }

  speak(text: string, onEnd?: () => void, meta?: CroftySpeakMetadata): void {
    const clean = text.replace(/[*_`#>-]/g, " ").replace(/\s+/g, " ").trim();
    if (!this.isSupported() || !clean) {
      onEnd?.();
      return;
    }

    this.stop();
    const token = ++this.playbackToken;
    const visitId = getCroftyVisitId();
    const pageId = meta?.pageId || "PG-001";
    const instructionKey = meta?.instructionKey ?? null;
    const instructionLabel = meta?.instructionLabel ?? null;
    const taskId = meta?.taskId ?? null;
    const triggerKind = meta?.triggerKind || "user_initiated";
    const isReplay =
      Boolean(meta?.isReplay) ||
      (triggerKind === "user_initiated" &&
        Boolean(instructionKey) &&
        hasPlayedInstructionInVisit(instructionKey!));
    const attemptId = makeUniqueId("att");
    const tapTs = Date.now();

    if (triggerKind === "user_initiated") {
      enqueueCroftyVoiceEvent({
        eventId: `tap_${attemptId}`,
        visitId,
        pageId,
        eventType: "listen_tap",
        playbackAttemptId: attemptId,
        instructionKey,
        instructionLabel,
        taskId,
        triggerKind,
        isReplay,
        provider: this.id,
        occurredAt: new Date(tapTs).toISOString(),
      });
    }

    // Track in-flight wait so leaving/cancelling records playback_abandoned (never a play!)
    const waitState = {
      attemptId,
      pageId,
      instructionKey,
      instructionLabel,
      taskId,
      triggerKind,
      isReplay,
      started: false,
      settled: false,
    };
    setPendingPlaybackAttempt(waitState);
    this.activeWaitingCancel = () => {
      if (!waitState.started && !waitState.settled) {
        waitState.settled = true;
        setPendingPlaybackAttempt(null);
        enqueueCroftyVoiceEvent({
          eventId: `aband_${attemptId}`,
          visitId,
          pageId,
          eventType: "playback_abandoned",
          playbackAttemptId: attemptId,
          instructionKey,
          instructionLabel,
          taskId,
          triggerKind,
          isReplay,
          outcome: "abandoned",
          failureCode: "user_cancelled_while_waiting",
          occurredAt: new Date().toISOString(),
        });
        void flushCroftyVoiceEvents();
      }
    };

    // 1. Instant replay from client memory cache -> `sourceKind: "saved"`, 0 new generations!
    const cacheKey = `${this.id}::${clean}`;
    const cached = this.cache.get(cacheKey);
    if (cached) {
      this.playUrl({
        url: cached.url,
        token,
        fallbackText: clean,
        attemptId,
        tapTs,
        clipId: cached.clipId,
        sourceKind: "saved",
        provider: cached.provider,
        estimatedDurationMs: cached.estimatedDurationMs,
        pageId,
        instructionKey,
        instructionLabel,
        taskId,
        triggerKind,
        isReplay,
        onEnd,
        meta,
      });
      return;
    }

    if (!remoteSynthesizer) {
      waitState.settled = true;
      setPendingPlaybackAttempt(null);
      this.activeWaitingCancel = null;
      this.fallback.speak(clean, onEnd, meta, {
        attemptId,
        tapTimestampMs: tapTs,
        alreadyRecordedTap: triggerKind === "user_initiated",
      });
      return;
    }

    const requested =
      this.id === "cloudflare_aura"
        ? "cloudflare_aura"
        : this.id === "elevenlabs"
        ? "elevenlabs"
        : "auto";

    remoteSynthesizer({
      text: clean,
      preferredProvider: requested,
      visitId,
      playbackAttemptId: attemptId,
      pageId,
      instructionKey: instructionKey ?? undefined,
    })
      .then((res) => {
        if (token !== this.playbackToken) return;
        if (res?.audioBase64) {
          const url = base64ToBlobUrl(res.audioBase64, res.mimeType || "audio/mpeg");
          const clipId = res.clipId || buildClientClipFingerprint(clean, res.provider);
          const estMs = res.estimatedDurationMs || Math.max(1500, Math.round((clean.length / 14.5) * 1000));
          this.rememberClip(cacheKey, {
            url,
            clipId,
            provider: res.provider,
            estimatedDurationMs: estMs,
          });
          this.playUrl({
            url,
            token,
            fallbackText: clean,
            attemptId,
            tapTs,
            clipId,
            sourceKind: res.sourceKind === "saved" ? "saved" : "newly_generated",
            provider: res.provider,
            estimatedDurationMs: estMs,
            pageId,
            instructionKey,
            instructionLabel,
            taskId,
            triggerKind,
            isReplay,
            onEnd,
            meta,
          });
        } else {
          // Graceful local fallback (e.g., local_only_ai or offline)
          waitState.settled = true;
          setPendingPlaybackAttempt(null);
          this.activeWaitingCancel = null;
          this.fallback.speak(clean, onEnd, meta, {
            attemptId,
            tapTimestampMs: tapTs,
            clipId: res?.clipId,
            alreadyRecordedTap: triggerKind === "user_initiated",
          });
        }
      })
      .catch(() => {
        if (token !== this.playbackToken) return;
        waitState.settled = true;
        setPendingPlaybackAttempt(null);
        this.activeWaitingCancel = null;
        enqueueCroftyVoiceEvent({
          eventId: `fail_${attemptId}`,
          visitId,
          pageId,
          eventType: "playback_failed",
          playbackAttemptId: attemptId,
          instructionKey,
          instructionLabel,
          taskId,
          triggerKind,
          isReplay,
          outcome: "failed",
          failureCode: "tts_request_failed",
          provider: this.id,
          occurredAt: new Date().toISOString(),
        });
        void flushCroftyVoiceEvents();
        onEnd?.();
      });
  }

  stop(): void {
    this.playbackToken += 1;
    if (this.activeWaitingCancel) {
      this.activeWaitingCancel();
      this.activeWaitingCancel = null;
    }
    if (this.activeStopFlush) {
      this.activeStopFlush();
      this.activeStopFlush = null;
    }
    if (this.activeAudio) {
      try {
        this.activeAudio.pause();
        this.activeAudio.currentTime = 0;
      } catch {
        // ignore audio stop errors
      }
      this.activeAudio = null;
    }
    this.fallback.stop();
  }
}

const adapters: Record<CroftyVoiceProviderId, CroftyVoiceAdapter> = {
  neural_scottish: new NeuralScottishVoiceAdapter("neural_scottish"),
  cloudflare_aura: new NeuralScottishVoiceAdapter("cloudflare_aura"),
  elevenlabs: new NeuralScottishVoiceAdapter("elevenlabs"),
  browser_tts: new BrowserSpeechVoiceAdapter(),
};

export function getCroftyVoiceAdapter(
  provider: CroftyVoiceProviderId = "neural_scottish"
): CroftyVoiceAdapter {
  return adapters[provider] ?? adapters.neural_scottish;
}
