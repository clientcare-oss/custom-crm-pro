/**
 * Crofty the Compass — Reusable Voice Output Interface
 *
 * Architected with a pluggable provider contract so ElevenLabs streaming voice
 * synthesis can be dropped in seamlessly later without modifying UI components.
 * Voice is strictly optional: text guidance works independently when voice is
 * disabled, muted, or unsupported in the browser.
 */
import type { CroftyVoiceProviderId } from "./croftyTypes";

export interface CroftyVoiceAdapter {
  readonly id: CroftyVoiceProviderId;
  isSupported(): boolean;
  speak(text: string, onEnd?: () => void): void;
  stop(): void;
}

/**
 * Clean local Web Speech API adapter used while ElevenLabs backend voice synthesis
 * is not yet provisioned. Never sends confidential student data over external networks.
 */
class BrowserSpeechVoiceAdapter implements CroftyVoiceAdapter {
  readonly id: CroftyVoiceProviderId = "browser_tts";

  isSupported(): boolean {
    return typeof window !== "undefined" && "speechSynthesis" in window;
  }

  speak(text: string, onEnd?: () => void): void {
    if (!this.isSupported() || !text.trim()) {
      onEnd?.();
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 1.02;
      utterance.pitch = 1.0;
      utterance.volume = 0.92;
      utterance.onend = () => onEnd?.();
      utterance.onerror = () => onEnd?.();
      window.speechSynthesis.speak(utterance);
    } catch {
      onEnd?.();
    }
  }

  stop(): void {
    if (!this.isSupported()) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore synthesis cancel errors
    }
  }
}

/**
 * Placeholder adapter for future ElevenLabs voice synthesis integration.
 * Falls back cleanly to browser TTS (or silent text-only mode) until an authorized
 * `/api/crofty/voice` endpoint is configured.
 */
class ElevenLabsFutureVoiceAdapter implements CroftyVoiceAdapter {
  readonly id: CroftyVoiceProviderId = "elevenlabs";
  private readonly fallback = new BrowserSpeechVoiceAdapter();

  isSupported(): boolean {
    return this.fallback.isSupported();
  }

  speak(text: string, onEnd?: () => void): void {
    // Future ElevenLabs audio playback hook goes here (respecting Scope A privacy policy).
    this.fallback.speak(text, onEnd);
  }

  stop(): void {
    this.fallback.stop();
  }
}

const adapters: Record<CroftyVoiceProviderId, CroftyVoiceAdapter> = {
  browser_tts: new BrowserSpeechVoiceAdapter(),
  elevenlabs: new ElevenLabsFutureVoiceAdapter(),
};

export function getCroftyVoiceAdapter(provider: CroftyVoiceProviderId = "browser_tts"): CroftyVoiceAdapter {
  return adapters[provider] ?? adapters.browser_tts;
}
