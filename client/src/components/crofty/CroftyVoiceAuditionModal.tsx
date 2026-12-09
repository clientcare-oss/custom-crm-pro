import React, { useEffect, useRef, useState } from "react";
import {
  Check,
  Cloud,
  Cpu,
  Globe,
  Headphones,
  Loader2,
  Play,
  Sparkles,
  Square,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { trpc } from "@/lib/trpc";
import { useCrofty } from "@/contexts/CroftyContext";
import {
  getCroftyVoiceAdapter,
  selectPreferredScottishBrowserVoice,
} from "./croftyVoice";
import type { CroftyVoiceProviderId } from "./croftyTypes";
import { cn } from "@/lib/utils";

const AUDITION_LINE =
  "Crofty here! The current IEP is missing. Click Upload Records to get started, and I'll walk you through the rest.";

interface CroftyVoiceAuditionModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

type SampleId =
  | "cloudflare_aura"
  | "piper_scottish"
  | "kokoro_george"
  | "kokoro_lewis"
  | "browser_tts"
  | "openai_onyx"
  | "openai_ash";

export function CroftyVoiceAuditionModal({
  open,
  onOpenChange,
}: CroftyVoiceAuditionModalProps) {
  const { prefs, setVoiceProvider } = useCrofty();
  const [playingId, setPlayingId] = useState<SampleId | null>(null);
  const [loadingId, setLoadingId] = useState<SampleId | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [detectedBrowserVoice, setDetectedBrowserVoice] = useState<string>("System default UK/English");
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const speakMutation = trpc.ai.croftySpeak.useMutation();

  useEffect(() => {
    if (!open || typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const resolveName = () => {
      const v = selectPreferredScottishBrowserVoice(window.speechSynthesis.getVoices());
      if (v) setDetectedBrowserVoice(`${v.name} (${v.lang})`);
    };
    resolveName();
    window.speechSynthesis.addEventListener?.("voiceschanged", resolveName);
    return () => {
      window.speechSynthesis.removeEventListener?.("voiceschanged", resolveName);
    };
  }, [open]);

  const stopAll = () => {
    if (audioRef.current) {
      try {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      } catch {
        // ignore
      }
      audioRef.current = null;
    }
    getCroftyVoiceAdapter("browser_tts").stop();
    setPlayingId(null);
    setLoadingId(null);
  };

  useEffect(() => {
    if (!open) stopAll();
  }, [open]);

  const playAudioUrl = (id: SampleId, url: string) => {
    stopAll();
    setStatusNote(null);
    const audio = new Audio(url);
    audio.volume = 0.95;
    audioRef.current = audio;
    setPlayingId(id);
    audio.onended = () => {
      if (audioRef.current === audio) audioRef.current = null;
      setPlayingId((curr) => (curr === id ? null : curr));
    };
    audio.onerror = () => {
      if (audioRef.current === audio) audioRef.current = null;
      setPlayingId(null);
      setStatusNote("Sample clip could not load—verify static assets are available.");
    };
    audio.play().catch(() => {
      setPlayingId(null);
      setStatusNote("Browser blocked audio playback—click Play again to allow sound.");
    });
  };

  const handlePlaySample = async (id: SampleId) => {
    if (playingId === id || loadingId === id) {
      stopAll();
      return;
    }

    stopAll();
    setStatusNote(null);

    if (id === "browser_tts") {
      setPlayingId("browser_tts");
      getCroftyVoiceAdapter("browser_tts").speak(AUDITION_LINE, () => {
        setPlayingId((curr) => (curr === "browser_tts" ? null : curr));
      });
      return;
    }

    if (id === "piper_scottish") {
      playAudioUrl("piper_scottish", "/assets/crofty/audition/piper-scottish-alan.wav");
      return;
    }
    if (id === "kokoro_george") {
      playAudioUrl("kokoro_george", "/assets/crofty/audition/kokoro-bm-george.wav");
      return;
    }
    if (id === "kokoro_lewis") {
      playAudioUrl("kokoro_lewis", "/assets/crofty/audition/kokoro-bm-lewis.wav");
      return;
    }
    if (id === "openai_onyx") {
      playAudioUrl("openai_onyx", "/assets/crofty/audition/openai-scottish-onyx.mp3");
      return;
    }
    if (id === "openai_ash") {
      playAudioUrl("openai_ash", "/assets/crofty/audition/openai-scottish-ash.mp3");
      return;
    }

    if (id === "cloudflare_aura") {
      setLoadingId("cloudflare_aura");
      try {
        const res = await speakMutation.mutateAsync({
          text: AUDITION_LINE,
          preferredProvider: "cloudflare_aura",
        });
        setLoadingId(null);
        if (res.audioBase64) {
          const dataUrl = `data:${res.mimeType || "audio/mpeg"};base64,${res.audioBase64}`;
          playAudioUrl("cloudflare_aura", dataUrl);
        } else {
          setStatusNote(
            "Cloudflare Aura runs natively via the Cloudflare Workers env.AI binding—click Play on Staging to hear Aura Angus live (your local .env token lacks Workers AI REST scope)."
          );
        }
      } catch {
        setLoadingId(null);
        setStatusNote(
          "Could not reach Cloudflare Aura locally—test on Staging where native Workers AI binding is active."
        );
      }
    }
  };

  const handleSelectActive = (provider: CroftyVoiceProviderId, label: string) => {
    setVoiceProvider(provider);
    setStatusNote(`Active Crofty voice switched to ${label}.`);
  };

  const renderPlayBtn = (id: SampleId, label: string) => {
    const isPlaying = playingId === id;
    const isLoading = loadingId === id;
    return (
      <button
        type="button"
        onClick={() => void handlePlaySample(id)}
        className={cn(
          "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold cursor-pointer transition-all",
          isPlaying
            ? "border-sky-400 bg-sky-950/80 text-sky-200 shadow-[0_0_10px_rgba(56,189,248,0.4)]"
            : "border-[#C5A059]/75 bg-gradient-to-b from-[#112645] to-[#08172E] text-[#FFF4D4] hover:border-[#FFE394]"
        )}
      >
        {isLoading ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : isPlaying ? (
          <Square className="h-3.5 w-3.5 fill-current" />
        ) : (
          <Play className="h-3.5 w-3.5 fill-current" />
        )}
        <span>{isLoading ? "Generating..." : isPlaying ? "Stop" : label}</span>
      </button>
    );
  };

  const renderUseBtn = (provider: CroftyVoiceProviderId, label: string) => {
    const isSelected = prefs.voiceProvider === provider;
    return (
      <button
        type="button"
        onClick={() => handleSelectActive(provider, label)}
        className={cn(
          "inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-bold cursor-pointer transition-all",
          isSelected
            ? "border-emerald-400/80 bg-emerald-950/75 text-emerald-200"
            : "border-[#5B4521] bg-[#040D1B] text-[#D8C7A5] hover:border-[#C5A059] hover:text-[#FFF4D4]"
        )}
      >
        {isSelected && <Check className="h-3.5 w-3.5" />}
        <span>{isSelected ? "Active" : "Use This"}</span>
      </button>
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-[#06152B] border border-[#C5A059]/70 text-[#FFF4D4] max-w-2xl max-h-[88vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-serif text-xl text-[#FFF4D4]">
            <Headphones className="h-5 w-5 text-[#DFBE77]" />
            Crofty Voice Audition Studio
          </DialogTitle>
          <DialogDescription className="text-xs text-[#C6B697]">
            Listen to every voice option reading the exact same Crofty prompt side by side, then pick the one you prefer.
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-lg border border-[#3A2C18] bg-[#030C1A] px-3 py-2 text-xs italic text-[#E6D5B0]">
          &ldquo;{AUDITION_LINE}&rdquo;
        </div>

        <div className="space-y-2.5">
          {/* 1. Cloudflare Free Daily Tier (Aura Angus) */}
          <div className="rounded-xl border border-[#4E3B1D] bg-[#081933]/90 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <Cloud className="h-4 w-4 text-sky-300 shrink-0" />
                  <span className="font-serif text-sm font-bold text-[#FFF4D4]">
                    1. Cloudflare Free Tier — Deepgram Aura (Angus)
                  </span>
                  <span className="rounded-full border border-emerald-400/50 bg-emerald-950/70 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                    FREE ~70–100/day
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#C6B697]">
                  Warm realistic Irish/Celtic neural voice via Cloudflare Workers native AI binding (10,000 free Neurons/day, then $0.015/1k chars).
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {renderPlayBtn("cloudflare_aura", "Play Live")}
                {renderUseBtn("cloudflare_aura", "Cloudflare Aura (Angus)")}
              </div>
            </div>
          </div>

          {/* 2. Local Free Neural — Piper Scottish (Alan) */}
          <div className="rounded-xl border border-[#4E3B1D] bg-[#081933]/90 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <Cpu className="h-4 w-4 text-amber-300 shrink-0" />
                  <span className="font-serif text-sm font-bold text-[#FFF4D4]">
                    2. Local Free Neural — Piper Scottish (Alan · 50s Edinburgh)
                  </span>
                  <span className="rounded-full border border-emerald-400/50 bg-emerald-950/70 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                    $0 FOREVER · OFFLINE
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#C6B697]">
                  Genuine older Edinburgh Scottish male neural voice (60MB ONNX model, runs in ~150ms on your PC with zero cloud fees).
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {renderPlayBtn("piper_scottish", "Play Alan")}
              </div>
            </div>
          </div>

          {/* 3. Local Free Neural — Kokoro-82M (George & Lewis) */}
          <div className="rounded-xl border border-[#4E3B1D] bg-[#081933]/90 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <Cpu className="h-4 w-4 text-amber-300 shrink-0" />
                  <span className="font-serif text-sm font-bold text-[#FFF4D4]">
                    3. Local Free Neural — Kokoro-82M (George · Mature Baritone)
                  </span>
                  <span className="rounded-full border border-emerald-400/50 bg-emerald-950/70 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                    $0 FOREVER · OFFLINE
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#C6B697]">
                  Ultra-natural 82M open-source neural voices running locally on CPU with zero API fees.
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {renderPlayBtn("kokoro_george", "Play George")}
                {renderPlayBtn("kokoro_lewis", "Play Lewis")}
              </div>
            </div>
          </div>

          {/* 4. Browser-Only Free Voice */}
          <div className="rounded-xl border border-[#4E3B1D] bg-[#081933]/90 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <Globe className="h-4 w-4 text-emerald-300 shrink-0" />
                  <span className="font-serif text-sm font-bold text-[#FFF4D4]">
                    4. Browser-Only Free Voice
                  </span>
                  <span className="rounded-full border border-emerald-400/50 bg-emerald-950/70 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                    $0 FOREVER · ZERO SETUP
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#C6B697]">
                  Plays natively in your browser with zero external requests. Detected voice:{" "}
                  <span className="text-[#FFE394]">{detectedBrowserVoice}</span>
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {renderPlayBtn("browser_tts", "Play Live")}
                {renderUseBtn("browser_tts", "Browser-Only Free")}
              </div>
            </div>
          </div>

          {/* 5. OpenAI Subtle Scottish Benchmark */}
          <div className="rounded-xl border border-[#5B4521] bg-[#061327]/90 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <Sparkles className="h-4 w-4 text-[#FFE394] shrink-0" />
                  <span className="font-serif text-sm font-bold text-[#FFF4D4]">
                    Reference: OpenAI 50s Scottish Gentleman (gpt-4o-mini-tts)
                  </span>
                  <span className="rounded-full border border-amber-400/50 bg-amber-950/70 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                    ~$0.001 / line
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#C6B697]">
                  Paid reference (~1,000 prompts per $1) tuned for a warm, seasoned 50-ish gentleman with a subtle Edinburgh lilt.
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                {renderPlayBtn("openai_onyx", "Play Onyx")}
                {renderPlayBtn("openai_ash", "Play Ash")}
                {renderUseBtn("neural_scottish", "OpenAI 50s Scottish (Onyx)")}
              </div>
            </div>
          </div>
        </div>

        {statusNote && (
          <div className="rounded-lg border border-sky-400/40 bg-sky-950/50 px-3 py-2 text-xs text-sky-200">
            {statusNote}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
