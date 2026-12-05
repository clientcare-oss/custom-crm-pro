import { useEffect, useState } from "react";
import type { VaultDoorMode } from "./AdmiraltyVaultDoor";

const CIPHER_GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#/_-";

export interface VaultSpyStatusSpec {
  key: string;
  text: string;
  tone: string;
  cursorColor: string;
  speedMs: number;
  /** Compact single-line LCD mode (below PIN dots) vs centered full LCD readout */
  withPins: boolean;
}

/**
 * Returns crisp, single-line spy-movie LCD terminal readouts tailored to fit cleanly
 * inside the recessed obsidian glass keypad screen for every lock, unlock, and seal stage.
 */
export function getVaultSpyStatus(
  phase: VaultDoorMode,
  enteredCode: string,
  codeLength: number,
  isOpenActive: boolean
): VaultSpyStatusSpec {
  if (isOpenActive) {
    return {
      key: "open",
      text: "Vault open",
      tone: "text-[#F4F7FB]",
      cursorColor: "bg-[#E4EEF9]/75 shadow-[0_0_6px_rgba(228,238,249,0.5)]",
      speedMs: 28,
      withPins: false,
    };
  }
  if (phase === "error") {
    return {
      key: `error-${enteredCode}`,
      text: "ACCESS DENIED",
      tone: "text-rose-300",
      cursorColor: "bg-rose-400 shadow-[0_0_8px_rgba(251,113,133,0.95)]",
      speedMs: 16,
      withPins: true,
    };
  }
  if (phase === "tube") {
    return {
      key: "tube",
      text: "ROUTING POWER…",
      tone: "text-[#8EEBFF]",
      cursorColor: "bg-[#5CE8FF] shadow-[0_0_8px_rgba(92,232,255,0.95)]",
      speedMs: 22,
      withPins: false,
    };
  }
  if (phase === "ring") {
    return {
      key: "ring",
      text: "CHARGING 8 SEALS…",
      tone: "text-[#8EEBFF]",
      cursorColor: "bg-[#5CE8FF] shadow-[0_0_8px_rgba(92,232,255,0.95)]",
      speedMs: 24,
      withPins: false,
    };
  }
  if (phase === "retract") {
    return {
      key: "retract",
      text: "DRAWING 8 BOLTS…",
      tone: "text-[#F7DC94]",
      cursorColor: "bg-[#F5D073] shadow-[0_0_8px_rgba(245,208,115,0.95)]",
      speedMs: 24,
      withPins: false,
    };
  }
  if (phase === "swing") {
    return {
      key: "swing",
      text: "UNSEALING VAULT…",
      tone: "text-[#F7DC94]",
      cursorColor: "bg-[#F5D073] shadow-[0_0_8px_rgba(245,208,115,0.95)]",
      speedMs: 24,
      withPins: false,
    };
  }
  if (phase === "flicker") {
    return {
      key: "flicker",
      text: "LAMPS ONLINE…",
      tone: "text-[#FFF0C2]",
      cursorColor: "bg-[#FFE699] shadow-[0_0_10px_rgba(255,230,153,0.95)]",
      speedMs: 24,
      withPins: false,
    };
  }
  if (phase === "closing") {
    return {
      key: "closing",
      text: "SEALING VAULT…",
      tone: "text-[#F7DC94]",
      cursorColor: "bg-[#F5D073] shadow-[0_0_8px_rgba(245,208,115,0.95)]",
      speedMs: 22,
      withPins: false,
    };
  }
  if (phase === "engage") {
    return {
      key: "engage",
      text: "LOCKING 8 BOLTS…",
      tone: "text-[#F7DC94]",
      cursorColor: "bg-[#F5D073] shadow-[0_0_8px_rgba(245,208,115,0.95)]",
      speedMs: 24,
      withPins: false,
    };
  }
  if (enteredCode.length === 1) {
    return {
      key: "d1",
      text: "TUMBLER 01 SET…",
      tone: "text-[#CFE6FA]",
      cursorColor: "bg-[#67D4FF] shadow-[0_0_7px_rgba(103,212,255,0.85)]",
      speedMs: 16,
      withPins: true,
    };
  }
  if (enteredCode.length === 2) {
    return {
      key: "d2",
      text: "CIPHER 2/4 LOCKED",
      tone: "text-[#CFE6FA]",
      cursorColor: "bg-[#67D4FF] shadow-[0_0_7px_rgba(103,212,255,0.85)]",
      speedMs: 16,
      withPins: true,
    };
  }
  if (enteredCode.length === 3) {
    return {
      key: "d3",
      text: "FINAL DIGIT…",
      tone: "text-[#EFE0B5]",
      cursorColor: "bg-[#E8C56E] shadow-[0_0_7px_rgba(232,197,110,0.85)]",
      speedMs: 16,
      withPins: true,
    };
  }
  if (enteredCode.length >= codeLength) {
    return {
      key: "d4",
      text: "AUTHENTICATING…",
      tone: "text-[#8EEBFF]",
      cursorColor: "bg-[#5CE8FF] shadow-[0_0_8px_rgba(92,232,255,0.95)]",
      speedMs: 14,
      withPins: true,
    };
  }

  return {
    key: "idle",
    text: "AWAITING CODE…",
    tone: "text-[#B5CBE4]/85",
    cursorColor: "bg-[#D9B669]/80 shadow-[0_0_6px_rgba(217,182,105,0.55)]",
    speedMs: 22,
    withPins: true,
  };
}

/**
 * Spy-movie character-by-character typewriter driven by exact wall-clock RAF timing
 * (immune to setTimeout throttling): crisp ~20ms/char teletype with live cipher-glyph
 * decode flicker on the active leading character and a blinking terminal block cursor.
 */
export function useSpyTypewriter(
  targetText: string,
  triggerKey: string,
  charDelayMs = 20
): { rendered: string; isTyping: boolean } {
  const [rendered, setRendered] = useState(targetText);
  const [isTyping, setIsTyping] = useState(false);

  useEffect(() => {
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    if (prefersReduced || !targetText) {
      setRendered(targetText);
      setIsTyping(false);
      return;
    }

    let rafId = 0;
    const startTs = performance.now();
    const totalLen = targetText.length;
    const msPerChar = Math.max(12, charDelayMs);
    setIsTyping(true);
    setRendered("");

    const tick = (now: number) => {
      const elapsed = Math.max(0, now - startTs);
      const exactChars = elapsed / msPerChar;
      const lockedCount = Math.floor(exactChars);

      if (lockedCount >= totalLen) {
        setRendered(targetText);
        setIsTyping(false);
        return;
      }

      const frac = exactChars - lockedCount;
      const headCh = targetText[lockedCount];
      if (frac < 0.48 && /[A-Z0-9]/i.test(headCh)) {
        const glyphIdx =
          (lockedCount * 7 + triggerKey.length * 13 + Math.floor(elapsed / 28)) % CIPHER_GLYPHS.length;
        setRendered(targetText.slice(0, lockedCount) + CIPHER_GLYPHS[glyphIdx]);
      } else {
        setRendered(targetText.slice(0, lockedCount + 1));
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [targetText, triggerKey, charDelayMs]);

  return { rendered, isTyping };
}
