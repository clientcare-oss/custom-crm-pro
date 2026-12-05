import { useEffect, useState } from "react";
import type { VaultDoorMode } from "./AdmiraltyVaultDoor";

const CIPHER_GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#/_-";

export interface VaultSpyStatusSpec {
  key: string;
  text: string;
  tone: string;
  cursorColor: string;
  dot: string;
  speedMs: number;
}

/**
 * Returns crisp, single-line spy-thriller security terminal readouts for every
 * vault lock, unlock, bad-code, and mechanical re-lock stage.
 */
export function getVaultSpyStatus(
  phase: VaultDoorMode,
  enteredCode: string,
  codeLength: number,
  studentFirstName: string
): VaultSpyStatusSpec {
  const cleanFirstName = (studentFirstName.trim() || "STUDENT").toUpperCase();
  const possessiveUpper = cleanFirstName.endsWith("S") ? `${cleanFirstName}’` : `${cleanFirstName}’S`;

  if (phase === "error") {
    return {
      key: `error-${enteredCode}`,
      text: "ACCESS DENIED — VAULT SEAL INTACT",
      tone: "text-rose-300",
      cursorColor: "bg-rose-400 shadow-[0_0_8px_rgba(251,113,133,0.95)]",
      dot: "bg-rose-400 shadow-[0_0_8px_rgba(251,113,133,0.9)]",
      speedMs: 16,
    };
  }
  if (phase === "tube") {
    return {
      key: "tube",
      text: "CLEARANCE CONFIRMED — ROUTING POWER…",
      tone: "text-[#8EEBFF]",
      cursorColor: "bg-[#5CE8FF] shadow-[0_0_8px_rgba(92,232,255,0.95)]",
      dot: "bg-[#38E0FF] shadow-[0_0_8px_rgba(56,224,255,0.95)]",
      speedMs: 24,
    };
  }
  if (phase === "ring") {
    return {
      key: "ring",
      text: "CHARGING OPTICAL RING — 8 SEALS…",
      tone: "text-[#8EEBFF]",
      cursorColor: "bg-[#5CE8FF] shadow-[0_0_8px_rgba(92,232,255,0.95)]",
      dot: "bg-[#38E0FF] shadow-[0_0_8px_rgba(56,224,255,0.95)]",
      speedMs: 26,
    };
  }
  if (phase === "retract") {
    return {
      key: "retract",
      text: "DISENGAGING 8 STEEL LOCKING BOLTS…",
      tone: "text-[#F7DC94]",
      cursorColor: "bg-[#F5D073] shadow-[0_0_8px_rgba(245,208,115,0.95)]",
      dot: "bg-[#F0C866] shadow-[0_0_8px_rgba(240,200,102,0.95)]",
      speedMs: 26,
    };
  }
  if (phase === "swing") {
    return {
      key: "swing",
      text: "UNSEALING VAULT — SWINGING DOOR OPEN…",
      tone: "text-[#F7DC94]",
      cursorColor: "bg-[#F5D073] shadow-[0_0_8px_rgba(245,208,115,0.95)]",
      dot: "bg-[#F0C866] shadow-[0_0_8px_rgba(240,200,102,0.95)]",
      speedMs: 26,
    };
  }
  if (phase === "flicker") {
    return {
      key: "flicker",
      text: "CHAMBER CLEAR — LAMPS COMING ONLINE…",
      tone: "text-[#FFF0C2]",
      cursorColor: "bg-[#FFE699] shadow-[0_0_10px_rgba(255,230,153,0.95)]",
      dot: "bg-[#FFE082] shadow-[0_0_10px_rgba(255,224,130,0.95)]",
      speedMs: 24,
    };
  }
  if (phase === "closing") {
    return {
      key: "closing",
      text: "SECURING ARCHIVE — CLOSING VAULT DOOR…",
      tone: "text-[#F7DC94]",
      cursorColor: "bg-[#F5D073] shadow-[0_0_8px_rgba(245,208,115,0.95)]",
      dot: "bg-[#F0C866] shadow-[0_0_8px_rgba(240,200,102,0.95)]",
      speedMs: 22,
    };
  }
  if (phase === "engage") {
    return {
      key: "engage",
      text: "RE-ENGAGING 8 STEEL LOCKING BOLTS…",
      tone: "text-[#F7DC94]",
      cursorColor: "bg-[#F5D073] shadow-[0_0_8px_rgba(245,208,115,0.95)]",
      dot: "bg-[#F0C866] shadow-[0_0_8px_rgba(240,200,102,0.95)]",
      speedMs: 24,
    };
  }
  if (enteredCode.length === 1) {
    return {
      key: "d1",
      text: "TUMBLER 01 ENGAGED…",
      tone: "text-[#CFE6FA]",
      cursorColor: "bg-[#67D4FF] shadow-[0_0_7px_rgba(103,212,255,0.85)]",
      dot: "bg-[#67D4FF]/85 shadow-[0_0_6px_rgba(103,212,255,0.75)]",
      speedMs: 18,
    };
  }
  if (enteredCode.length === 2) {
    return {
      key: "d2",
      text: "CIPHER SEQUENCE 2/4 LOCKED…",
      tone: "text-[#CFE6FA]",
      cursorColor: "bg-[#67D4FF] shadow-[0_0_7px_rgba(103,212,255,0.85)]",
      dot: "bg-[#67D4FF]/90 shadow-[0_0_6px_rgba(103,212,255,0.8)]",
      speedMs: 18,
    };
  }
  if (enteredCode.length === 3) {
    return {
      key: "d3",
      text: "FINAL DIGIT TO CLEAR SEAL…",
      tone: "text-[#EFE0B5]",
      cursorColor: "bg-[#E8C56E] shadow-[0_0_7px_rgba(232,197,110,0.85)]",
      dot: "bg-[#E6C16C]/90 shadow-[0_0_6px_rgba(230,193,108,0.8)]",
      speedMs: 18,
    };
  }
  if (enteredCode.length >= codeLength) {
    return {
      key: "d4",
      text: "AUTHENTICATING CLEARANCE…",
      tone: "text-[#8EEBFF]",
      cursorColor: "bg-[#5CE8FF] shadow-[0_0_8px_rgba(92,232,255,0.95)]",
      dot: "bg-[#38E0FF] shadow-[0_0_8px_rgba(56,224,255,0.9)]",
      speedMs: 14,
    };
  }

  return {
    key: `idle-${cleanFirstName}`,
    text: `AWAITING VAULT CODE — ${possessiveUpper} FILES`,
    tone: "text-[#C9DAEE]/90",
    cursorColor: "bg-[#D9B669]/80 shadow-[0_0_6px_rgba(217,182,105,0.55)]",
    dot: "bg-[#D9B669]/75 shadow-[0_0_5px_rgba(217,182,105,0.5)]",
    speedMs: 22,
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
      // Show a crisp cipher-decode glyph right on the active typing head during the first 48% of its slot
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
