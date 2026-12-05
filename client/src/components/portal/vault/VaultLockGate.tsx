import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Check, Delete, Lock } from "lucide-react";
import PageIdBadge from "@/components/PageIdBadge";
import { broadcastPageId, PORTAL_TAB_IDS } from "@/lib/pageIdRegistry";
import { getActiveDocumentVaultCode } from "./vaultLockConfig";
import type { VaultDoorMode } from "./AdmiraltyVaultDoor";
import { getVaultSpyStatus, useSpyTypewriter } from "./vaultSpyStatus";

interface VaultLockControllerProps {
  studentFirstName: string;
  studentPossessive: string;
  isUnlocked: boolean;
  externalMode?: VaultDoorMode;
  stageRef: React.RefObject<HTMLDivElement | null>;
  socketRef: React.RefObject<HTMLSpanElement | null>;
  conduitRefreshTick: number;
  onModeChange: (mode: VaultDoorMode) => void;
  onErrorPulse: () => void;
  onUnlockComplete: () => void;
  onLockVault: () => void;
  isSealingPending?: boolean;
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
 * Permanent Horizontal Admiralty Bank-Vault Keypad Console & Direct Steel Conduit Controller
 * Stays mounted cleanly in the top-left header across BOTH locked (PG-023-VAULT-LCK) and
 * unlocked (PG-023-VAULT) states with a direct brushed-steel conduit pipe connecting its
 * right-side antique-brass collar straight into the vault door's 9 o'clock brass metal band.
 */
export function VaultLockGate({
  studentFirstName,
  studentPossessive,
  isUnlocked,
  externalMode,
  stageRef,
  socketRef,
  conduitRefreshTick,
  onModeChange,
  onErrorPulse,
  onUnlockComplete,
  onLockVault,
  isSealingPending = false,
}: VaultLockControllerProps) {
  const expectedCode = getActiveDocumentVaultCode();
  const codeLength = expectedCode.length;

  const [enteredCode, setEnteredCode] = useState("");
  const [phase, setPhase] = useState<VaultDoorMode>(() =>
    isUnlocked ? "open" : externalMode === "closing" || externalMode === "engage" ? externalMode : "locked"
  );
  const [pressedKey, setPressedKey] = useState<string | null>(null);
  const [conduit, setConduit] = useState<ConduitCoords | null>(null);

  const collarRef = useRef<HTMLDivElement>(null);
  const timersRef = useRef<number[]>([]);

  const clearPendingTimers = useCallback(() => {
    timersRef.current.forEach((t) => window.clearTimeout(t));
    timersRef.current = [];
  }, []);

  // Synchronize external open/re-lock phases ("open" / "closing" -> "engage" -> "locked")
  useEffect(() => {
    if (isUnlocked && externalMode === "open") {
      setPhase("open");
      return;
    }
    if (externalMode === "closing" || externalMode === "engage") {
      clearPendingTimers();
      setPhase(externalMode);
      return;
    }
    if (externalMode === "locked" && (phase === "closing" || phase === "engage" || phase === "open")) {
      setPhase("locked");
      setEnteredCode("");
    }
  }, [clearPendingTimers, externalMode, isUnlocked, phase]);

  const isRelocking = phase === "closing" || phase === "engage";
  const isUnlocking =
    phase === "tube" ||
    phase === "ring" ||
    phase === "retract" ||
    phase === "swing" ||
    phase === "flicker";
  const isOpenActive = isUnlocked && phase === "open";
  const isBusy = isUnlocking || isRelocking;
  const keypadDisabled = isBusy || isOpenActive;
  const beamRetracting = phase === "swing" || phase === "flicker";

  const applyPhase = useCallback(
    (next: VaultDoorMode) => {
      setPhase(next);
      onModeChange(next);
    },
    [onModeChange]
  );

  useEffect(() => {
    return () => clearPendingTimers();
  }, [clearPendingTimers]);

  // Register dedicated Sub-Page ID PG-023-VAULT-LCK while locked
  useEffect(() => {
    if (isUnlocked) return;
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
  }, [isUnlocked]);

  // Measure live anchor points for brushed-steel charge tube exiting UNDER the keypad -> routing cleanly into vault 9 o'clock brass band
  const recomputeConduit = useCallback(() => {
    const stage = stageRef.current;
    const collar = collarRef.current;
    const socket = socketRef.current;
    if (!stage || !collar || !socket) return;

    const sr = stage.getBoundingClientRect();
    const cr = collar.getBoundingClientRect();
    const kr = socket.getBoundingClientRect();

    // Hide pipe cleanly on narrow mobile layouts where keypad stacks above vault
    if (kr.left <= cr.right + 14) {
      setConduit(null);
      return;
    }

    setConduit({
      w: sr.width,
      h: sr.height,
      // Terminate 3px inside the bottom keypad brass collar so zero gap/overhang ever appears!
      x1: cr.left + cr.width / 2 - sr.left,
      y1: cr.bottom - sr.top - 3,
      // Terminate dead-inside the vault's 9 o'clock double-ribbed brass metal band!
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
  }, [recomputeConduit, stageRef, conduitRefreshTick, isUnlocked]);

  const flashKeyPress = useCallback((keyId: string) => {
    setPressedKey(keyId);
    const t = window.setTimeout(() => setPressedKey((prev) => (prev === keyId ? null : prev)), 130);
    timersRef.current.push(t);
  }, []);

  const triggerVerify = useCallback(
    (candidate: string) => {
      if (keypadDisabled) return;
      clearPendingTimers();

      if (candidate === expectedCode) {
        // Stage 1: Slow electric-cyan beam travels across brushed-steel conduit pipe (0.00s -> 2.20s)
        applyPhase("tube");

        // Stage 2: Slow 360-deg clockwise circular beam lights all 8 centered square sockets (2.16s -> 5.16s)
        const tRing = window.setTimeout(() => applyPhase("ring"), 2160);

        // Stage 3: Simultaneous left wheel turn (-240deg) & 8-bolt inward retraction (5.20s -> 7.40s)
        const tRetract = window.setTimeout(() => applyPhase("retract"), 5200);

        // Stage 4: Smooth 60fps 3D green-line cylindrical door swings slowly open (7.45s -> 10.15s)
        const tSwing = window.setTimeout(() => applyPhase("swing"), 7450);

        // Stage 5: Overhead ceiling dome light inside THE ONE VAULT flickers on (10.15s -> 11.20s)
        const tFlicker = window.setTimeout(() => applyPhase("flicker"), 10150);

        // Stage 6: Interior light steady ON -> release items below to float smoothly up into place (11.20s)
        const tDone = window.setTimeout(() => {
          applyPhase("open");
          onUnlockComplete();
        }, 11200);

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
    [applyPhase, clearPendingTimers, expectedCode, keypadDisabled, onErrorPulse, onUnlockComplete]
  );

  const handleDigit = useCallback(
    (digit: string) => {
      if (keypadDisabled) return;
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
    [applyPhase, codeLength, flashKeyPress, keypadDisabled, phase, triggerVerify]
  );

  const handleBackspace = useCallback(() => {
    if (keypadDisabled) return;
    flashKeyPress("BACKSPACE");
    if (phase === "error") applyPhase("locked");
    setEnteredCode((prev) => prev.slice(0, -1));
  }, [applyPhase, flashKeyPress, keypadDisabled, phase]);

  const handleSubmit = useCallback(() => {
    if (keypadDisabled) return;
    flashKeyPress("SUBMIT");
    triggerVerify(enteredCode);
  }, [enteredCode, flashKeyPress, keypadDisabled, triggerVerify]);

  // Physical keyboard support (0-9, Backspace, Enter) while locked
  useEffect(() => {
    if (keypadDisabled) return;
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
  }, [handleBackspace, handleDigit, handleSubmit, keypadDisabled]);

  const statusInfo = getVaultSpyStatus(phase, enteredCode, codeLength, isOpenActive);
  const { rendered: typedLcdText, isTyping } = useSpyTypewriter(
    statusInfo.text,
    statusInfo.key,
    statusInfo.speedMs
  );

  // Clean static single-line subtitle under "Document Vault" (e.g. "Liam’s Documents" — never changes or wraps!)
  const cleanFirstName = studentFirstName.trim() || "Student";
  const staticDocsSubtitle = `${cleanFirstName.endsWith("s") ? `${cleanFirstName}’` : `${cleanFirstName}’s`} Documents`;

  // Brushed-steel charge tube routed neatly UNDER the keypad console (clears Main Vault Console below!),
  // turning right, rising cleanly beside the vault door, and entering straight into the 9 o'clock brass band!
  const conduitPathD = (() => {
    if (!conduit) return null;
    const { x1, y1, x2, y2 } = conduit;
    const dropY = y1 + 18;
    const riseX = Math.max(x1 + 96, x2 - 48);
    const r = 12;
    return [
      `M ${x1.toFixed(1)} ${y1.toFixed(1)}`,
      `L ${x1.toFixed(1)} ${(dropY - r).toFixed(1)}`,
      `Q ${x1.toFixed(1)} ${dropY.toFixed(1)} ${(x1 + r).toFixed(1)} ${dropY.toFixed(1)}`,
      `L ${(riseX - r).toFixed(1)} ${dropY.toFixed(1)}`,
      `Q ${riseX.toFixed(1)} ${dropY.toFixed(1)} ${riseX.toFixed(1)} ${(dropY - r).toFixed(1)}`,
      `L ${riseX.toFixed(1)} ${(y2 + r).toFixed(1)}`,
      `Q ${riseX.toFixed(1)} ${y2.toFixed(1)} ${(riseX + r).toFixed(1)} ${y2.toFixed(1)}`,
      `L ${x2.toFixed(1)} ${y2.toFixed(1)}`,
    ].join(" ");
  })();

  const sealBtnLabel =
    isSealingPending || phase === "closing" || phase === "engage"
      ? "Sealing Vault…"
      : isOpenActive
        ? "Seal the Vault"
        : isUnlocking
          ? "Unsealing…"
          : "Vault Sealed";

  return (
    <>
      {!isUnlocked && (
        <div className="sr-only" data-testid="vault-lock-gate" data-page-id="PG-023-VAULT-LCK" data-unlock-phase={phase}>
          <PageIdBadge id="PG-023-VAULT-LCK" name="Document Vault — Lock Screen" />
        </div>
      )}

      {/* Permanent Brushed-Steel Charge Tube (z-23: sits ABOVE keypad wall shadow z-20 so tube is never overshadowed,
          terminating cleanly BEHIND both the z-25 bottom keypad brass grommet AND z-26 vault 9 o'clock brass band!) */}
      {conduit && conduitPathD && (
        <svg
          aria-hidden="true"
          data-testid="vault-conduit-tube"
          width={conduit.w}
          height={conduit.h}
          viewBox={`0 0 ${conduit.w} ${conduit.h}`}
          className="pointer-events-none absolute inset-0 z-[23] overflow-visible hidden sm:block"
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
            <filter
              id="vault-conduit-soft-shadow"
              filterUnits="userSpaceOnUse"
              x="-20"
              y="-20"
              width={conduit.w + 40}
              height={conduit.h + 40}
            >
              <feGaussianBlur stdDeviation="2.2" />
            </filter>
          </defs>

          {/* Grounded shadow directly under horizontal brushed-steel tube (strokeLinecap="butt" -> zero brass collar overhang!) */}
          <path
            d={conduitPathD}
            fill="none"
            stroke="rgba(0, 4, 12, 0.38)"
            strokeWidth="9"
            strokeLinecap="butt"
            strokeLinejoin="round"
            transform="translate(0, 2.5)"
            filter="url(#vault-conduit-soft-shadow)"
          />
          <path d={conduitPathD} fill="none" stroke="#1A2738" strokeWidth="8.4" strokeLinecap="butt" strokeLinejoin="round" />
          <path d={conduitPathD} fill="none" stroke="#4D5C6E" strokeWidth="7.0" strokeLinecap="butt" strokeLinejoin="round" />
          <path d={conduitPathD} fill="none" stroke="#9EAAB8" strokeWidth="3.3" strokeLinecap="butt" strokeLinejoin="round" opacity="0.88" />
          <path d={conduitPathD} fill="none" stroke="#E4ECF5" strokeWidth="1.25" strokeLinecap="butt" strokeLinejoin="round" opacity="0.86" />

          {/* Stage 1: Slow Visible Electric-Cyan Beam Traveling Across Conduit Pipe -> Retracts cleanly as door opens */}
          {isUnlocking && (
            <g className="transition-opacity duration-700" style={{ opacity: beamRetracting ? 0 : 1 }}>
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

      {/* Static Single-Line Subtitle directly under Document Vault (always stays clean & calm: e.g. "Liam’s Documents") */}
      <p
        data-testid="vault-student-subtitle"
        className="relative z-[22] mt-2 h-[22px] inline-flex items-center text-[17px] sm:text-[19px] text-[#E4ECF6]/92 font-normal leading-none whitespace-nowrap truncate max-w-[460px] drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)]"
      >
        {staticDocsSubtitle}
      </p>

      {/* Photorealistic Studio Brushed-Steel Bank-Vault Keypad Console
          NOTE: intentionally no z-index on outer wrapper so chassis sits at z-[20] (shadow behind z-[23] tube)
          and bottom brass grommet sits at z-[25] cleanly ABOVE the z-[23] brushed-steel charge tube! */}
      <div className="mt-3 w-full flex justify-center sm:justify-start">
        <div
          data-testid="vault-keypad"
          className={`adm-vault-keypad ${phase === "error" ? "adm-vault-keypad-shake" : ""}`}
        >
          {/* Real 4K Studio CNC-Milled Brushed Midnight-Navy Steel Chassis + Recessed Phillips Screws + Glossy Obsidian Glass LCD */}
          <img
            src="/assets/vault/vault-keypad-chassis.png?v=7"
            alt=""
            aria-hidden="true"
            draggable={false}
            className="pointer-events-none select-none relative z-[20] block w-full h-full object-fill adm-vault-keypad-chassis-img"
          />

          {/* Bottom-Center Double-Ribbed Machined Antique-Brass Charge Tube Grommet (z-25: cleanly clasps z-23 tube!) */}
          <div
            ref={collarRef}
            aria-hidden="true"
            data-testid="vault-keypad-brass-collar"
            className="adm-vault-conduit-collar-bottom z-[25] hidden sm:block"
          />

          {/* Glossy Obsidian LCD Spy-Typewriter Readout Seated Flush Inside the Studio Glass Pocket */}
          <div
            role="status"
            aria-live="polite"
            data-testid="vault-keypad-dots"
            data-full-phrase={statusInfo.text}
            aria-label={isOpenActive ? "Vault open" : `${enteredCode.length} of ${codeLength} digits entered`}
            className={`adm-vault-keypad-screen z-[21] ${
              phase === "error"
                ? "adm-vault-keypad-screen-error"
                : isUnlocking
                  ? "adm-vault-keypad-screen-success"
                  : isOpenActive
                    ? "adm-vault-keypad-screen-open"
                    : ""
            }`}
          >
            {statusInfo.withPins ? (
              <>
                <div className="relative z-[1] flex items-center justify-center gap-2.5">
                  {Array.from({ length: codeLength }).map((_, idx) => {
                    const filled = idx < enteredCode.length;
                    const dotClass =
                      phase === "error"
                        ? "adm-vault-pin-dot adm-vault-pin-dot-error"
                        : filled
                          ? "adm-vault-pin-dot adm-vault-pin-dot-filled"
                          : "adm-vault-pin-dot";
                    return <span key={idx} className={dotClass} />;
                  })}
                </div>
                <span
                  data-testid={phase === "error" ? "vault-keypad-error" : "vault-lock-status-subline"}
                  className={`relative z-[1] inline-flex items-center gap-1 font-mono text-[10.5px] leading-none font-medium tracking-[0.07em] whitespace-nowrap drop-shadow-[0_0_6px_rgba(0,0,0,0.85)] ${statusInfo.tone}`}
                >
                  <span aria-hidden="true" className="opacity-55 select-none">
                    &gt;
                  </span>
                  <span>{typedLcdText}</span>
                  <span
                    aria-hidden="true"
                    className={`inline-block w-[5.5px] h-[10.5px] rounded-[1px] shrink-0 ${statusInfo.cursorColor} ${
                      isTyping ? "opacity-100" : "adm-vault-spy-cursor"
                    }`}
                  />
                </span>
              </>
            ) : (
              <span
                data-testid={isOpenActive ? "vault-lcd-open" : "vault-keypad-success"}
                className={`relative z-[1] inline-flex items-center gap-1.5 font-mono leading-none whitespace-nowrap drop-shadow-[0_0_8px_rgba(235,245,255,0.28)] ${
                  isOpenActive
                    ? "text-[19px] font-normal tracking-[0.03em]"
                    : "text-[12px] font-medium tracking-[0.07em]"
                } ${statusInfo.tone}`}
              >
                {!isOpenActive && (
                  <span aria-hidden="true" className="opacity-55 select-none">
                    &gt;
                  </span>
                )}
                <span>{typedLcdText}</span>
                {(!isOpenActive || isTyping) && (
                  <span
                    aria-hidden="true"
                    className={`inline-block w-[6px] h-[12px] rounded-[1px] shrink-0 ${statusInfo.cursorColor} ${
                      isTyping ? "opacity-100" : "adm-vault-spy-cursor"
                    }`}
                  />
                )}
              </span>
            )}
          </div>

          {/* Photorealistic Studio Satin Brushed Champagne-Brass Mechanical Action Plate ("Seal the Vault") */}
          <button
            type="button"
            data-testid="vault-relock-btn"
            disabled={!isOpenActive || isSealingPending}
            onClick={isOpenActive && !isSealingPending ? onLockVault : undefined}
            title={
              isSealingPending
                ? "Scrolling to top to seal the vault…"
                : isOpenActive
                  ? "Seal the Vault (requires vault code to re-enter)"
                  : "Vault is currently sealed"
            }
            className={`adm-vault-seal-btn z-[21] ${!isOpenActive || isSealingPending ? "adm-vault-seal-btn-sealed" : ""}`}
          >
            <span className="inline-flex items-center gap-2 min-w-0">
              <Lock className="w-[16px] h-[16px] shrink-0 stroke-[2.4]" />
              <span className="truncate whitespace-nowrap">{sealBtnLabel}</span>
            </span>
            <span
              aria-hidden="true"
              className={`adm-vault-seal-led ${
                isSealingPending || isBusy
                  ? "adm-vault-seal-led-busy animate-pulse"
                  : isOpenActive
                    ? "adm-vault-seal-led-open"
                    : "adm-vault-seal-led-sealed"
              }`}
            />
          </button>

          {/* Photorealistic Studio 3x4 CNC-Milled Charcoal-Bronze Mechanical Key Grid */}
          <div className="adm-vault-key-grid z-[21]">
            {KEYPAD_ROWS.flat().map((keyId) => {
              const isPressed = pressedKey === keyId;
              if (keyId === "BACKSPACE") {
                return (
                  <button
                    key={keyId}
                    type="button"
                    data-testid="vault-key-backspace"
                    aria-label="Delete last digit"
                    disabled={keypadDisabled}
                    onClick={handleBackspace}
                    className={`adm-vault-key ${isPressed ? "is-pressed" : ""}`}
                  >
                    <Delete className="w-[19px] h-[19px] text-[#EFF3F8] stroke-[1.8]" />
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
                    disabled={keypadDisabled}
                    onClick={handleSubmit}
                    className={`adm-vault-key ${isPressed ? "is-pressed" : ""}`}
                  >
                    <Check className="w-[19px] h-[19px] text-[#EFF3F8] stroke-[2.2]" />
                  </button>
                );
              }
              return (
                <button
                  key={keyId}
                  type="button"
                  data-testid={`vault-key-${keyId}`}
                  disabled={keypadDisabled}
                  onClick={() => handleDigit(keyId)}
                  className={`adm-vault-key ${isPressed ? "is-pressed" : ""}`}
                >
                  <span>{keyId}</span>
                  {keyId === "5" && <span aria-hidden="true" className="adm-vault-key-homing-dot" />}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </>
  );
}
