import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Check, Delete } from "lucide-react";
import PageIdBadge from "@/components/PageIdBadge";
import { broadcastPageId, PORTAL_TAB_IDS } from "@/lib/pageIdRegistry";
import { getActiveDocumentVaultCode } from "./vaultLockConfig";
import type { VaultDoorMode } from "./AdmiraltyVaultDoor";
import { getVaultSpyStatus, useSpyTypewriter } from "./vaultSpyStatus";

interface VaultLockControllerProps {
  studentFirstName: string;
  externalMode?: VaultDoorMode;
  stageRef: React.RefObject<HTMLDivElement | null>;
  socketRef: React.RefObject<HTMLSpanElement | null>;
  conduitRefreshTick: number;
  onModeChange: (mode: VaultDoorMode) => void;
  onErrorPulse: () => void;
  onUnlockComplete: () => void;
}

interface ConduitCoords {
  w: number;
  h: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

const KEYPAD_ROWS: Array<Array<string>> = [
  ["1", "2", "3"],
  ["4", "5", "6"],
  ["7", "8", "9"],
  ["BACKSPACE", "0", "SUBMIT"],
];

/**
 * PG-023-VAULT-LCK · Tactile Vault Keypad & Brushed-Steel Conduit Controller
 * Drives the single permanent <AdmiraltyVaultDoor /> through every stage without swapping images:
 *   locked -> error (2x red double-flash on all 8 squares)
 *   -> tube (0.00s..2.20s) -> ring (2.16s..5.16s) -> retract (5.20s..7.40s)
 *   -> swing (7.45s..10.15s) -> flicker (10.15s..12.15s) -> open (12.15s: float items up!)
 */
export function VaultLockGate({
  studentFirstName,
  externalMode,
  stageRef,
  socketRef,
  conduitRefreshTick,
  onModeChange,
  onErrorPulse,
  onUnlockComplete,
}: VaultLockControllerProps) {
  const expectedCode = getActiveDocumentVaultCode();
  const codeLength = expectedCode.length;

  const [enteredCode, setEnteredCode] = useState("");
  const [phase, setPhase] = useState<VaultDoorMode>(() =>
    externalMode === "closing" || externalMode === "engage" ? externalMode : "locked"
  );
  const [pressedKey, setPressedKey] = useState<string | null>(null);
  const [conduit, setConduit] = useState<ConduitCoords | null>(null);

  const collarRef = useRef<HTMLDivElement>(null);
  const timersRef = useRef<number[]>([]);

  // Synchronize external mechanical re-lock phases ("closing" -> "engage" -> "locked") when Lock Vault is clicked
  useEffect(() => {
    if (externalMode === "closing" || externalMode === "engage") {
      setPhase(externalMode);
    } else if (externalMode === "locked" && (phase === "closing" || phase === "engage")) {
      setPhase("locked");
      setEnteredCode("");
    }
  }, [externalMode, phase]);

  const isRelocking = phase === "closing" || phase === "engage";
  const isUnlocking =
    phase === "tube" ||
    phase === "ring" ||
    phase === "retract" ||
    phase === "swing" ||
    phase === "flicker";
  const isBusy = isUnlocking || isRelocking;
  const doorOpening = phase === "swing" || phase === "flicker" || phase === "closing";

  const applyPhase = useCallback(
    (next: VaultDoorMode) => {
      setPhase(next);
      onModeChange(next);
    },
    [onModeChange]
  );

  const clearPendingTimers = useCallback(() => {
    timersRef.current.forEach((t) => window.clearTimeout(t));
    timersRef.current = [];
  }, []);

  useEffect(() => {
    return () => clearPendingTimers();
  }, [clearPendingTimers]);

  // Register dedicated Sub-Page ID PG-023-VAULT-LCK while locked
  useEffect(() => {
    const lockPageInfo = PORTAL_TAB_IDS["vault-locked"] || {
      id: "PG-023-VAULT-LCK",
      name: "Document Vault — Lock Screen",
      category: "Portal",
      description: "PIN-protected bank vault gateway guarding student IEP and family records",
    };
    broadcastPageId(lockPageInfo);
    const rafId = window.requestAnimationFrame(() => broadcastPageId(lockPageInfo));
    const timerId = window.setTimeout(() => broadcastPageId(lockPageInfo), 60);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
    };
  }, []);

  // Measure live anchor points for conduit pipe connecting keypad brass collar -> 9 o'clock brass metal band
  const recomputeConduit = useCallback(() => {
    const stage = stageRef.current;
    const collar = collarRef.current;
    const socket = socketRef.current;
    if (!stage || !collar || !socket) return;

    const sr = stage.getBoundingClientRect();
    const cr = collar.getBoundingClientRect();
    const kr = socket.getBoundingClientRect();

    if (kr.left <= cr.right + 16) {
      setConduit(null);
      return;
    }

    setConduit({
      w: sr.width,
      h: sr.height,
      x1: cr.left + cr.width / 2 - sr.left,
      y1: cr.bottom - sr.top - 2,
      x2: kr.left + kr.width / 2 - sr.left,
      y2: kr.top + kr.height / 2 - sr.top,
    });
  }, [stageRef, socketRef]);

  useLayoutEffect(() => {
    recomputeConduit();
    const stage = stageRef.current;
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(recomputeConduit) : null;
    if (stage && ro) ro.observe(stage);
    window.addEventListener("resize", recomputeConduit);
    const t = window.setTimeout(recomputeConduit, 180);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", recomputeConduit);
      window.clearTimeout(t);
    };
  }, [recomputeConduit, stageRef, conduitRefreshTick]);

  const flashKeyPress = useCallback((keyId: string) => {
    setPressedKey(keyId);
    const t = window.setTimeout(() => setPressedKey((prev) => (prev === keyId ? null : prev)), 130);
    timersRef.current.push(t);
  }, []);

  const triggerVerify = useCallback(
    (candidate: string) => {
      if (isBusy) return;
      clearPendingTimers();

      if (candidate === expectedCode) {
        // Stage 1: Slow electric-cyan beam travels down brushed-steel conduit pipe (0.00s -> 2.20s)
        applyPhase("tube");

        // Stage 2: Slow 360-deg clockwise circular beam lights all 8 centered square sockets (2.16s -> 5.16s)
        const tRing = window.setTimeout(() => applyPhase("ring"), 2160);

        // Stage 3: Simultaneous left wheel turn (-240deg) & 8-bolt inward retraction (5.20s -> 7.40s)
        const tRetract = window.setTimeout(() => applyPhase("retract"), 5200);

        // Stage 4: Smooth 60fps 3D thick cylindrical door swings slowly open (7.45s -> 10.15s)
        const tSwing = window.setTimeout(() => applyPhase("swing"), 7450);

        // Stage 5: Overhead ceiling dome light inside THE ONE VAULT flickers on (10.15s -> 12.15s)
        const tFlicker = window.setTimeout(() => applyPhase("flicker"), 10150);

        // Stage 6: Interior light steady ON -> release items below to float smoothly up into place (12.15s)
        const tDone = window.setTimeout(() => {
          applyPhase("open");
          onUnlockComplete();
        }, 12150);

        timersRef.current.push(tRing, tRetract, tSwing, tFlicker, tDone);
      } else {
        onErrorPulse();
        applyPhase("error");
        const t = window.setTimeout(() => {
          setEnteredCode("");
          applyPhase("locked");
        }, 760);
        timersRef.current.push(t);
      }
    },
    [applyPhase, clearPendingTimers, expectedCode, isBusy, onErrorPulse, onUnlockComplete]
  );

  const handleDigit = useCallback(
    (digit: string) => {
      if (isBusy) return;
      flashKeyPress(digit);
      if (phase === "error") applyPhase("locked");

      setEnteredCode((prev) => {
        const base = phase === "error" ? "" : prev;
        if (base.length >= codeLength) return base;
        const next = base + digit;
        if (next.length === codeLength) {
          const t = window.setTimeout(() => triggerVerify(next), 220);
          timersRef.current.push(t);
        }
        return next;
      });
    },
    [applyPhase, codeLength, flashKeyPress, isBusy, phase, triggerVerify]
  );

  const handleBackspace = useCallback(() => {
    if (isBusy) return;
    flashKeyPress("BACKSPACE");
    if (phase === "error") applyPhase("locked");
    setEnteredCode((prev) => prev.slice(0, -1));
  }, [applyPhase, flashKeyPress, isBusy, phase]);

  const handleSubmit = useCallback(() => {
    if (isBusy) return;
    flashKeyPress("SUBMIT");
    triggerVerify(enteredCode);
  }, [enteredCode, flashKeyPress, isBusy, triggerVerify]);

  // Physical keyboard support (0-9, Backspace, Enter) while locked
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) {
        return;
      }
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        handleDigit(e.key);
      } else if (e.key === "Backspace") {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === "Enter") {
        e.preventDefault();
        handleSubmit();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleBackspace, handleDigit, handleSubmit]);

  const statusInfo = getVaultSpyStatus(phase, enteredCode, codeLength, studentFirstName);
  const { rendered: typedStatusText, isTyping } = useSpyTypewriter(
    statusInfo.text,
    statusInfo.key,
    statusInfo.speedMs
  );

  const conduitPathD = (() => {
    if (!conduit) return null;
    const { x1, y1, x2, y2 } = conduit;
    const dropY = y1 + 24;
    const riseX = Math.max(x1 + 96, x2 - 48);
    const r = 14;
    return [
      `M ${x1} ${y1}`,
      `L ${x1} ${dropY - r}`,
      `Q ${x1} ${dropY} ${x1 + r} ${dropY}`,
      `L ${riseX - r} ${dropY}`,
      `Q ${riseX} ${dropY} ${riseX} ${dropY - r}`,
      `L ${riseX} ${y2 + r}`,
      `Q ${riseX} ${y2} ${riseX + r} ${y2}`,
      `L ${x2} ${y2}`,
    ].join(" ");
  })();

  return (
    <>
      <div className="sr-only" data-testid="vault-lock-gate" data-page-id="PG-023-VAULT-LCK" data-unlock-phase={phase}>
        <PageIdBadge id="PG-023-VAULT-LCK" name="Document Vault — Lock Screen" />
      </div>

      {/* Brushed-Steel Conduit Pipe (z-15: passes OVER outer rim z-12, terminates cleanly BEHIND 9 o'clock brass metal band z-26!) */}
      {conduit && conduitPathD && (
        <svg
          aria-hidden="true"
          width={conduit.w}
          height={conduit.h}
          viewBox={`0 0 ${conduit.w} ${conduit.h}`}
          className={`pointer-events-none absolute inset-0 z-[15] overflow-visible hidden sm:block transition-opacity duration-900 ease-out ${
            doorOpening ? "opacity-0" : "opacity-100"
          }`}
        >
          <defs>
            <filter
              id="vault-conduit-glow"
              filterUnits="userSpaceOnUse"
              x="-40"
              y="-40"
              width={conduit.w + 80}
              height={conduit.h + 80}
            >
              <feGaussianBlur stdDeviation="5.5" result="blurLg" />
              <feGaussianBlur stdDeviation="2.2" result="blurSm" />
              <feMerge>
                <feMergeNode in="blurLg" />
                <feMergeNode in="blurSm" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Cast shadow under conduit (strokeLinecap="butt" -> zero rounded overhang onto brass band!) */}
          <path
            d={conduitPathD}
            fill="none"
            stroke="rgba(0, 4, 12, 0.88)"
            strokeWidth="12.5"
            strokeLinecap="butt"
            strokeLinejoin="round"
            transform="translate(0, 5)"
          />
          <path d={conduitPathD} fill="none" stroke="#101A28" strokeWidth="9.2" strokeLinecap="butt" strokeLinejoin="round" />
          <path d={conduitPathD} fill="none" stroke="#4D5C6E" strokeWidth="6.8" strokeLinecap="butt" strokeLinejoin="round" />
          <path d={conduitPathD} fill="none" stroke="#9EAAB8" strokeWidth="3.2" strokeLinecap="butt" strokeLinejoin="round" opacity="0.88" />
          <path d={conduitPathD} fill="none" stroke="#E4ECF5" strokeWidth="1.25" strokeLinecap="butt" strokeLinejoin="round" opacity="0.86" />

          {/* Stage 1: Slow Visible Electric-Cyan Beam Traveling Through Conduit Pipe */}
          {isUnlocking && (
            <g className="transition-opacity duration-900" style={{ opacity: doorOpening ? 0 : 1 }}>
              <path
                d={conduitPathD}
                pathLength={100}
                fill="none"
                stroke="#1FB8FF"
                strokeWidth="11"
                strokeLinecap="butt"
                strokeLinejoin="round"
                opacity="0.82"
                filter="url(#vault-conduit-glow)"
                className="adm-vault-conduit-ignite"
              />
              <path
                d={conduitPathD}
                pathLength={100}
                fill="none"
                stroke="#1E96FF"
                strokeWidth="6.4"
                strokeLinecap="butt"
                strokeLinejoin="round"
                className="adm-vault-conduit-ignite"
              />
              <path
                d={conduitPathD}
                pathLength={100}
                fill="none"
                stroke="#5CE8FF"
                strokeWidth="3.4"
                strokeLinecap="butt"
                strokeLinejoin="round"
                filter="url(#vault-conduit-glow)"
                className="adm-vault-conduit-ignite"
              />
              <path
                d={conduitPathD}
                pathLength={100}
                fill="none"
                stroke="#E8FDFF"
                strokeWidth="1.4"
                strokeLinecap="butt"
                strokeLinejoin="round"
                className="adm-vault-conduit-ignite"
              />
              <path
                d={conduitPathD}
                pathLength={100}
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="5.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                filter="url(#vault-conduit-glow)"
                className="adm-vault-conduit-comet"
              />
            </g>
          )}
        </svg>
      )}

      {/* Spy-Movie Typed-Out Single-Line Security Console Readout (NEVER wraps to 2 lines, stays alive through unlock & re-lock!) */}
      <p
        data-testid="vault-lock-status-subline"
        data-full-phrase={statusInfo.text}
        aria-live="polite"
        className={`relative z-[22] mt-2 h-[22px] inline-flex items-center gap-2 whitespace-nowrap font-mono text-[12px] sm:text-[12.5px] leading-none font-medium tracking-[0.08em] drop-shadow-[0_2px_6px_rgba(0,0,0,0.88)] ${statusInfo.tone}`}
      >
        <span aria-hidden="true" className={`inline-block w-1.5 h-1.5 rounded-full shrink-0 animate-pulse ${statusInfo.dot}`} />
        <span aria-hidden="true" className="opacity-55 select-none">
          &gt;
        </span>
        <span>{typedStatusText}</span>
        <span
          aria-hidden="true"
          className={`inline-block w-[7px] h-[13px] rounded-[1px] shrink-0 ${statusInfo.cursorColor} ${
            isTyping ? "opacity-100" : "adm-vault-spy-cursor"
          }`}
        />
      </p>

      {/* Full-Size Tactile Keypad directly beneath the live subline (fades cleanly out as the 3D vault door swings open) */}
      <div
        className={`relative z-[22] flex flex-col items-center sm:items-start transition-all duration-900 ease-out ${
          doorOpening ? "opacity-0 translate-y-4 pointer-events-none" : "opacity-100 translate-y-0"
        }`}
      >
        {/* Machined Navy-Steel Vault Keypad + Bottom Brass Conduit Collar (100% Full Size) */}
        <div className="mt-3 flex flex-col items-center">
          <div
            data-testid="vault-keypad"
            className={`adm-vault-keypad ${phase === "error" ? "adm-vault-keypad-shake" : ""}`}
          >
            {/* Keypad Header Bar: Two Slotted Brass Screws + "Vault code" */}
            <div className="flex items-center justify-between px-1 pb-2">
              <span aria-hidden="true" className="adm-vault-screw" />
              <span
                className="text-[16.5px] font-semibold text-[#F6F1E4] tracking-[0.01em] drop-shadow-[0_1.5px_3px_rgba(0,0,0,0.85)]"
                style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
              >
                Vault code
              </span>
              <span aria-hidden="true" className="adm-vault-screw" />
            </div>

            {/* Recessed Obsidian PIN Dot Readout Screen */}
            <div
              role="status"
              aria-live="polite"
              data-testid="vault-keypad-dots"
              aria-label={`${enteredCode.length} of ${codeLength} digits entered`}
              className={`adm-vault-keypad-screen ${
                phase === "error"
                  ? "adm-vault-keypad-screen-error"
                  : isUnlocking
                    ? "adm-vault-keypad-screen-success"
                    : ""
              }`}
            >
              {Array.from({ length: codeLength }).map((_, idx) => {
                const filled = idx < enteredCode.length;
                const dotClass =
                  phase === "error"
                    ? "adm-vault-pin-dot adm-vault-pin-dot-error"
                    : isUnlocking
                      ? "adm-vault-pin-dot adm-vault-pin-dot-success"
                      : filled
                        ? "adm-vault-pin-dot adm-vault-pin-dot-filled"
                        : "adm-vault-pin-dot";
                return <span key={idx} className={dotClass} />;
              })}
            </div>

            {/* Fixed-Height Status Line */}
            <div className="h-[15px] flex items-center justify-center mt-1 mb-1">
              {phase === "error" ? (
                <span data-testid="vault-keypad-error" className="text-[10.5px] font-semibold tracking-wide text-rose-300">
                  Incorrect code — try again
                </span>
              ) : isUnlocking ? (
                <span data-testid="vault-keypad-success" className="text-[10.5px] font-semibold tracking-wide text-cyan-300">
                  {phase === "retract" || doorOpening ? "Bolts released" : "Access verified"}
                </span>
              ) : (
                <span className="text-[10px] font-mono tracking-[0.12em] uppercase text-[#9CB4D4]/55">
                  {enteredCode.length === 0 ? "Enter 4-digit code" : `${enteredCode.length} / ${codeLength}`}
                </span>
              )}
            </div>

            {/* 3x4 Tactile Mechanical Steel & Gold Key Grid */}
            <div className="grid grid-cols-3 gap-1.5">
              {KEYPAD_ROWS.flat().map((keyId) => {
                const isPressed = pressedKey === keyId;
                if (keyId === "BACKSPACE") {
                  return (
                    <button
                      key={keyId}
                      type="button"
                      data-testid="vault-key-backspace"
                      aria-label="Delete last digit"
                      disabled={isBusy}
                      onClick={handleBackspace}
                      className={`adm-vault-key ${isPressed ? "is-pressed" : ""}`}
                    >
                      <Delete className="w-[20px] h-[20px] text-[#EEF3FA] stroke-[2]" />
                    </button>
                  );
                }
                if (keyId === "SUBMIT") {
                  return (
                    <button
                      key={keyId}
                      type="button"
                      data-testid="vault-key-submit"
                      aria-label="Unlock vault"
                      disabled={isBusy}
                      onClick={handleSubmit}
                      className={`adm-vault-key adm-vault-key-submit ${isPressed ? "is-pressed" : ""}`}
                    >
                      <Check className="w-[22px] h-[22px] text-[#0A1322] stroke-[3]" />
                    </button>
                  );
                }
                return (
                  <button
                    key={keyId}
                    type="button"
                    data-testid={`vault-key-${keyId}`}
                    disabled={isBusy}
                    onClick={() => handleDigit(keyId)}
                    className={`adm-vault-key ${isPressed ? "is-pressed" : ""}`}
                  >
                    {keyId}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Brass Conduit Collar Anchor Mounted Beneath Bottom Center of Keypad */}
          <div ref={collarRef} aria-hidden="true" className="adm-vault-conduit-collar" />
        </div>
      </div>
    </>
  );
}
