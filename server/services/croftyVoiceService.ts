/**
 * Crofty the Compass — Realistic Subtly-Scottish Neural Voice Synthesis Service
 *
 * Provider precedence (all fail closed when Scope A `local_only_ai` is enabled):
 *   1. ElevenLabs (`ELEVENLABS_API_KEY`, optional `ELEVENLABS_CROFTY_VOICE_ID`)
 *   2. OpenAI `gpt-4o-mini-tts` (`OPENAI_API_KEY`, voice: "onyx") with
 *      natural-language subtle 50-ish Scottish gentleman instructions
 *   3. Cloudflare Workers AI `@cf/deepgram/aura-1` (`speaker: "angus"`) via native
 *      `env.AI` binding or Cloudflare Workers AI REST API
 *   4. Graceful client fallback (`browser_fallback`) when offline or unconfigured
 *
 * Also handles server-side saved clip caching (`clipId`) and authoritative generation
 * metering into `crofty_voice_generations` so saved replays add ZERO new generations.
 */

import crypto from "crypto";
import { getRreAiPolicyConfig } from "./aiGateway/policyStore";
import { authorizeAiOperation } from "./aiPrivacy/enforcementEngine";
import { recordAiUsageEvent } from "../db/aiPrivacyProvidersAndWorkers";
import { DEFAULT_PLATFORM_COMPANY_ID } from "./aiPrivacy/orgAuth";
import {
  buildCroftyClipId,
  DEFAULT_CUSTOMER_ID,
  getSavedClipFromServerCache,
  insertCroftyVoiceGeneration,
  putSavedClipInServerCache,
  type CroftyVoiceAudience,
  type CroftyVoiceSourceKind,
} from "./croftyVoiceMetricsStore";

export type CroftySynthesizedProvider =
  | "elevenlabs"
  | "openai_gpt4o_mini_tts"
  | "cloudflare_aura_angus"
  | "local_only_blocked"
  | "browser_fallback";

export type CroftyRequestedProvider =
  | "auto"
  | "openai"
  | "cloudflare_aura"
  | "elevenlabs";

export interface CroftyVoiceMeteringContext {
  customerId: string;
  audience: CroftyVoiceAudience;
  listenerHash: string;
  visitId?: string | null;
  playbackAttemptId?: string | null;
  pageId?: string;
  instructionKey?: string | null;
  bypassCache?: boolean;
}

export interface CroftyVoiceResult {
  audioBase64: string | null;
  mimeType: string | null;
  provider: CroftySynthesizedProvider;
  voiceLabel: string;
  clipId: string;
  sourceKind: CroftyVoiceSourceKind | null;
  generationId: string | null;
  estimatedDurationMs: number;
  creditsUsed: number;
  creditsSource: "provider_reported" | "estimated";
  estimatedCostUsd: number;
}

export const CROFTY_SCOTTISH_VOICE_INSTRUCTIONS =
  "Speak as a warm, seasoned Scottish gentleman in his early-to-mid 50s — a steady, grounded baritone voice with a light, natural Edinburgh lilt and gentle weathered warmth. " +
  "Keep the Scottish accent subtle, authentic, and crystal clear — never cartoonish, theatrical, or exaggerated. " +
  "You are Crofty the Compass, an experienced, calm, reassuring navigator helping a special education advocate colleague with unhurried human pacing and quiet confidence.";

/**
 * Strip markdown formatting and normalize text into clean, natural spoken prose.
 */
export function prepareCroftySpeechText(raw: string): string {
  const cleaned = raw
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[*_~#>]+/g, " ")
    .replace(/\bPG-\d{3}(?:-[A-Z0-9]+)?\b/g, "")
    .replace(/\s*\(\s*\)\s*/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (cleaned.length <= 900) return cleaned;
  const sliced = cleaned.slice(0, 895);
  const lastSentence = Math.max(
    sliced.lastIndexOf(". "),
    sliced.lastIndexOf("! "),
    sliced.lastIndexOf("? ")
  );
  return lastSentence > 400 ? sliced.slice(0, lastSentence + 1) : `${sliced}...`;
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(bytes).toString("base64");
  }
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary);
}

/**
 * Estimate spoken duration (~14.5 chars/sec for unhurried warm cadence) and transparent
 * provider credits / USD cost when upstream does not return a billing header.
 */
function estimateSpeechMetrics(
  provider: CroftySynthesizedProvider,
  charCount: number,
  reportedCredits?: number | null
): {
  estimatedDurationMs: number;
  creditsUsed: number;
  creditsSource: "provider_reported" | "estimated";
  estimatedCostUsd: number;
} {
  const estimatedDurationMs = Math.max(1200, Math.round((charCount / 14.5) * 1000));
  const durationMinutes = estimatedDurationMs / 60000;

  if (provider === "elevenlabs") {
    const credits =
      reportedCredits != null && Number.isFinite(reportedCredits)
        ? reportedCredits
        : charCount;
    // Standard ElevenLabs Turbo v2.5: ~0.5 credits/char or ~$0.15 per 1k credits
    return {
      estimatedDurationMs,
      creditsUsed: Math.round(credits * 10) / 10,
      creditsSource: reportedCredits != null ? "provider_reported" : "estimated",
      estimatedCostUsd: Math.round((credits / 1000) * 0.15 * 100000) / 100000,
    };
  }

  if (provider === "openai_gpt4o_mini_tts") {
    // OpenAI gpt-4o-mini-tts: ~$0.015/min (~$0.00025/sec)
    const usd = Math.round(durationMinutes * 0.015 * 100000) / 100000;
    return {
      estimatedDurationMs,
      creditsUsed: charCount,
      creditsSource: "estimated",
      estimatedCostUsd: usd,
    };
  }

  if (provider === "cloudflare_aura_angus") {
    // Cloudflare Workers AI @cf/deepgram/aura-1: 1,363.64 Neurons / 1,000 chars (~$0.015/1k chars beyond free daily 10k)
    const neurons = Math.round((charCount / 1000) * 1363.64 * 10) / 10;
    const usd = Math.round((charCount / 1000) * 0.015 * 100000) / 100000;
    return {
      estimatedDurationMs,
      creditsUsed: neurons,
      creditsSource: "estimated",
      estimatedCostUsd: usd,
    };
  }

  return {
    estimatedDurationMs,
    creditsUsed: 0,
    creditsSource: "estimated",
    estimatedCostUsd: 0,
  };
}

async function normalizeBinaryOutput(raw: unknown): Promise<Uint8Array | null> {
  if (!raw) return null;
  if (raw instanceof Uint8Array) return raw.byteLength > 0 ? raw : null;
  if (raw instanceof ArrayBuffer) return raw.byteLength > 0 ? new Uint8Array(raw) : null;
  if (typeof Response !== "undefined" && raw instanceof Response) {
    const ab = await raw.arrayBuffer();
    return ab.byteLength > 0 ? new Uint8Array(ab) : null;
  }
  if (typeof (raw as ReadableStream<Uint8Array>).getReader === "function") {
    const reader = (raw as ReadableStream<Uint8Array>).getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        total += value.byteLength;
      }
    }
    if (total === 0) return null;
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) {
      merged.set(c, offset);
      offset += c.byteLength;
    }
    return merged;
  }
  if (typeof raw === "object" && "audio" in (raw as Record<string, unknown>)) {
    const inner = (raw as { audio: unknown }).audio;
    if (typeof inner === "string" && inner.length > 0 && typeof Buffer !== "undefined") {
      return new Uint8Array(Buffer.from(inner, "base64"));
    }
  }
  return null;
}

function getEnvString(key: string): string {
  const cfEnv = (globalThis as Record<string, unknown>).__CF_ENV__ as
    | Record<string, unknown>
    | undefined;
  const fromCf = cfEnv?.[key];
  if (typeof fromCf === "string" && fromCf.trim()) return fromCf.trim();
  const fromProc = process.env[key];
  return typeof fromProc === "string" ? fromProc.trim() : "";
}

interface RawSynthOutput {
  audioBase64: string;
  mimeType: string;
  provider: CroftySynthesizedProvider;
  voiceLabel: string;
  reportedCredits?: number | null;
}

async function tryElevenLabs(text: string): Promise<RawSynthOutput | null> {
  const apiKey = getEnvString("ELEVENLABS_API_KEY");
  if (!apiKey) return null;
  const voiceId = getEnvString("ELEVENLABS_CROFTY_VOICE_ID") || "JBFqnCBsd6RMkjVDRZzb";
  try {
    const res = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`,
      {
        method: "POST",
        headers: {
          "xi-api-key": apiKey,
          "Content-Type": "application/json",
          Accept: "audio/mpeg",
        },
        body: JSON.stringify({
          text,
          model_id: "eleven_turbo_v2_5",
          voice_settings: {
            stability: 0.52,
            similarity_boost: 0.78,
            style: 0.28,
            use_speaker_boost: true,
          },
        }),
      }
    );
    if (!res.ok) return null;
    const headerCost = res.headers.get("character-cost");
    const reportedCredits = headerCost && Number.isFinite(Number(headerCost))
      ? Number(headerCost)
      : null;
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.byteLength < 256) return null;
    return {
      audioBase64: bytesToBase64(bytes),
      mimeType: "audio/mpeg",
      provider: "elevenlabs",
      voiceLabel: "Crofty Neural Voice (ElevenLabs)",
      reportedCredits,
    };
  } catch {
    return null;
  }
}

async function tryOpenAiScottishTts(text: string): Promise<RawSynthOutput | null> {
  const apiKey = getEnvString("OPENAI_API_KEY");
  if (!apiKey) return null;
  const voice = getEnvString("OPENAI_CROFTY_VOICE") || "onyx";
  try {
    const res = await fetch("https://api.openai.com/v1/audio/speech", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "gpt-4o-mini-tts",
        voice,
        input: text,
        instructions: CROFTY_SCOTTISH_VOICE_INSTRUCTIONS,
        response_format: "mp3",
        speed: 1.0,
      }),
    });
    if (!res.ok) return null;
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.byteLength < 256) return null;
    return {
      audioBase64: bytesToBase64(bytes),
      mimeType: "audio/mpeg",
      provider: "openai_gpt4o_mini_tts",
      voiceLabel: "Crofty Subtle Scottish Neural Voice",
    };
  } catch {
    return null;
  }
}

async function tryCloudflareAuraAngus(text: string): Promise<RawSynthOutput | null> {
  const cfAi = (globalThis as Record<string, unknown>).__CF_ENV_AI__ as
    | { run?: (model: string, input: Record<string, unknown>) => Promise<unknown> }
    | undefined;
  if (cfAi && typeof cfAi.run === "function") {
    try {
      const raw = await cfAi.run("@cf/deepgram/aura-1", {
        text,
        speaker: "angus",
        encoding: "mp3",
      });
      const bytes = await normalizeBinaryOutput(raw);
      if (bytes && bytes.byteLength >= 256) {
        return {
          audioBase64: bytesToBase64(bytes),
          mimeType: "audio/mpeg",
          provider: "cloudflare_aura_angus",
          voiceLabel: "Crofty Celtic Neural Voice (Aura Angus)",
        };
      }
    } catch {
      // fall through
    }
  }

  const accountId = getEnvString("CLOUDFLARE_ACCOUNT_ID");
  const apiToken = getEnvString("CLOUDFLARE_API_TOKEN");
  if (!accountId || !apiToken) return null;

  try {
    const res = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/@cf/deepgram/aura-1`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          text,
          speaker: "angus",
          encoding: "mp3",
        }),
      }
    );
    if (!res.ok) return null;
    const contentType = res.headers.get("content-type") || "";
    if (!contentType.includes("audio") && !contentType.includes("octet-stream")) {
      return null;
    }
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.byteLength < 256) return null;
    return {
      audioBase64: bytesToBase64(bytes),
      mimeType: "audio/mpeg",
      provider: "cloudflare_aura_angus",
      voiceLabel: "Crofty Celtic Neural Voice (Aura Angus)",
    };
  } catch {
    return null;
  }
}

export async function synthesizeCroftyVoice(
  rawText: string,
  preferredProvider: CroftyRequestedProvider = "auto",
  metering?: CroftyVoiceMeteringContext
): Promise<CroftyVoiceResult> {
  const cleanText = prepareCroftySpeechText(rawText);
  const voiceScope = `${preferredProvider}:${getEnvString("OPENAI_CROFTY_VOICE") || "onyx"}`;
  const clipId = buildCroftyClipId(cleanText || "empty", voiceScope);
  const customerId = metering?.customerId || DEFAULT_CUSTOMER_ID;
  const cacheKey = `${customerId}::${clipId}`;

  if (!cleanText) {
    return {
      audioBase64: null,
      mimeType: null,
      provider: "browser_fallback",
      voiceLabel: "Silent",
      clipId,
      sourceKind: null,
      generationId: null,
      estimatedDurationMs: 0,
      creditsUsed: 0,
      creditsSource: "estimated",
      estimatedCostUsd: 0,
    };
  }

  // Fail-closed privacy guard: check BOTH centralized multi-tenant policy AND legacy Scope A policy
  // Never fall open on error!
  let policyBlocked = false;
  let resolvedPayer: "crm_platform" | "purchasing_company" | "company_provider_account" | "local_infrastructure" =
    "crm_platform";
  try {
    const companyIdForAuth =
      customerId && customerId !== DEFAULT_CUSTOMER_ID ? customerId : DEFAULT_PLATFORM_COMPANY_ID;
    const legacyPolicy = await getRreAiPolicyConfig();
    if (legacyPolicy?.aiRoutingMode === "local_only_ai") {
      policyBlocked = true;
    } else {
      const decision = await authorizeAiOperation({
        companyId: companyIdForAuth,
        featureId: "voice_narration",
        capability: "tts",
        requestedTarget: "cloud",
        actorRole: metering?.audience === "parent" ? "parent" : "staff",
        surface: metering?.audience === "parent" ? "parent_portal" : "staff_crm",
      });
      if (!decision.allowed) {
        policyBlocked = true;
      } else {
        resolvedPayer = decision.payer;
      }
    }
  } catch {
    // Fail closed if policy resolution itself fails
    policyBlocked = true;
  }

  if (policyBlocked) {
    return {
      audioBase64: null,
      mimeType: null,
      provider: "local_only_blocked",
      voiceLabel: "Local Browser Voice (Company AI Policy)",
      clipId,
      sourceKind: null,
      generationId: null,
      estimatedDurationMs: Math.max(1200, Math.round((cleanText.length / 14.5) * 1000)),
      creditsUsed: 0,
      creditsSource: "estimated",
      estimatedCostUsd: 0,
    };
  }

  // 1. Check server-side saved clip cache FIRST -> serves saved clip with ZERO new generations!
  if (!metering?.bypassCache) {
    const cached = getSavedClipFromServerCache(cacheKey);
    if (cached) {
      return {
        audioBase64: cached.audioBase64,
        mimeType: cached.mimeType,
        provider: cached.provider as CroftySynthesizedProvider,
        voiceLabel: cached.voiceLabel,
        clipId: cached.clipId,
        sourceKind: "saved",
        generationId: null,
        estimatedDurationMs: cached.estimatedDurationMs,
        creditsUsed: 0,
        creditsSource: "estimated",
        estimatedCostUsd: 0,
      };
    }
  }

  // 2. Synthesize new audio clip from configured provider chain
  let synthesized: RawSynthOutput | null = null;
  if (preferredProvider === "cloudflare_aura") {
    synthesized = await tryCloudflareAuraAngus(cleanText);
  } else if (preferredProvider === "openai") {
    synthesized = await tryOpenAiScottishTts(cleanText);
  } else if (preferredProvider === "elevenlabs") {
    synthesized = await tryElevenLabs(cleanText);
  } else {
    synthesized =
      (await tryElevenLabs(cleanText)) ||
      (await tryOpenAiScottishTts(cleanText)) ||
      (await tryCloudflareAuraAngus(cleanText));
  }

  if (!synthesized) {
    return {
      audioBase64: null,
      mimeType: null,
      provider: "browser_fallback",
      voiceLabel:
        preferredProvider === "cloudflare_aura"
          ? "Cloudflare Aura unavailable locally (runs natively on Cloudflare Workers)"
          : "Local Scottish/UK Browser Voice",
      clipId,
      sourceKind: null,
      generationId: null,
      estimatedDurationMs: Math.max(1200, Math.round((cleanText.length / 14.5) * 1000)),
      creditsUsed: 0,
      creditsSource: "estimated",
      estimatedCostUsd: 0,
    };
  }

  const metrics = estimateSpeechMetrics(
    synthesized.provider,
    cleanText.length,
    synthesized.reportedCredits
  );
  const generationId = `gen_${crypto.randomUUID()}`;

  // Cache synthesized clip so subsequent plays are saved with ZERO additional generations
  putSavedClipInServerCache(cacheKey, {
    clipId,
    audioBase64: synthesized.audioBase64,
    mimeType: synthesized.mimeType,
    provider: synthesized.provider,
    voiceLabel: synthesized.voiceLabel,
    estimatedDurationMs: metrics.estimatedDurationMs,
  });

  // Authoritatively persist the new generation record (zero spoken text stored!)
  if (metering) {
    await insertCroftyVoiceGeneration({
      generationId,
      customerId,
      audience: metering.audience,
      listenerHash: metering.listenerHash,
      visitId: metering.visitId ?? null,
      playbackAttemptId: metering.playbackAttemptId ?? null,
      pageId: metering.pageId || "PG-001",
      clipId,
      instructionKey: metering.instructionKey ?? null,
      provider: synthesized.provider,
      charCount: cleanText.length,
      estimatedDurationMs: metrics.estimatedDurationMs,
      creditsUsed: metrics.creditsUsed,
      creditsSource: metrics.creditsSource,
      estimatedCostUsd: metrics.estimatedCostUsd,
      includedInAllowance: true,
      extraChargeUsd: 0,
      occurredAt: new Date().toISOString(),
    }).catch(() => {
      // never fail speech delivery on telemetry write hiccup
    });
  }

  // Record unified non-PII ledger entry for AI & Data Privacy usage / budget enforcement
  await recordAiUsageEvent({
    companyId: customerId && customerId !== DEFAULT_CUSTOMER_ID ? customerId : DEFAULT_PLATFORM_COMPANY_ID,
    featureId: "voice_narration",
    capability: "tts",
    executionTarget: "cloud",
    providerId:
      synthesized.provider === "elevenlabs"
        ? "elevenlabs"
        : synthesized.provider === "openai_gpt4o_mini_tts"
        ? "openai"
        : "cloudflare_workers_ai",
    model: synthesized.provider,
    actorUserId: null,
    actorRole: metering?.audience === "parent" ? "parent" : "staff",
    surface: metering?.audience === "parent" ? "parent_portal" : "staff_crm",
    status: "succeeded",
    blockReason: null,
    promptTokens: null,
    completionTokens: null,
    audioSeconds: Math.max(1, Math.round(metrics.estimatedDurationMs / 1000)),
    estimatedCostCents: Math.max(0, Math.round(metrics.estimatedCostUsd * 100)),
    costSource: metrics.creditsSource === "provider_reported" ? "verified_billing" : "estimated",
    payer: resolvedPayer,
    durationMs: metrics.estimatedDurationMs,
  }).catch(() => {});

  return {
    audioBase64: synthesized.audioBase64,
    mimeType: synthesized.mimeType,
    provider: synthesized.provider,
    voiceLabel: synthesized.voiceLabel,
    clipId,
    sourceKind: "newly_generated",
    generationId,
    estimatedDurationMs: metrics.estimatedDurationMs,
    creditsUsed: metrics.creditsUsed,
    creditsSource: metrics.creditsSource,
    estimatedCostUsd: metrics.estimatedCostUsd,
  };
}
