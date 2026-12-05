import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Check, Delete } from "lucide-react";
import PageIdBadge from "@/components/PageIdBadge";
import { broadcastPageId, PORTAL_TAB_IDS } from "@/lib/pageIdRegistry";
import { getActiveDocumentVaultCode } from "./vaultLockConfig";

interface VaultLockGateProps {
  studentFirstName: string;
  onUnlockSuccess: () => void;
}

interface ConduitCoords {
  w: number;
  h: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

type UnlockPhase = "idle" | "error" | "tube" | "ring" | "retract";

const KEYPAD_ROWS: Array<Array<string>> = [
  ["1", "2", "3"],
  ["4", "5", "6"],
  ["7", "8", "9"],
  ["BACKSPACE", "0", "SUBMIT"],
];

// Exact 960x962 door coordinates matching vault-lock-door-sockets.png
const DOOR_VB_W = 960;
const DOOR_VB_H = 962;
const DOOR_CX = 439.3; // 45.76%
const DOOR_CY = 437.8; // 45.51%
const RING_R = 332.0; // Exact optical groove radius passing through all 8 square sockets

// 8 square LED lock nodes ordered clockwise starting at 9 o'clock entry socket (180 deg)
const CLOCKWISE_RING_NODES = [180, 225, 270, 315, 0, 45, 90, 135].map((deg, idx) => {
  const rad = (deg * Math.PI) / 180;
  return {
    idx,
    deg,
    x: DOOR_CX + RING_R * Math.cos(rad),
    y: DOOR_CY + RING_R * Math.sin(rad),
    // Exact arrival delay as the slow 3000ms circular beam sweeps clockwise across each 45-deg octant (375ms per octant)
    delayMs: Math.round(idx * 375),
  };
});

// 8 radial stainless-steel locking bolts spaced every 45 deg around center (0 deg = 12 o'clock)
const RADIAL_BOLT_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];

/** Warm antique-gold sculpted padlock icon matching the Admiralty Vault lock mockup */
function AdmiraltyGoldPadlockIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 28 32"
      className="w-[24px] h-[27px] shrink-0 drop-shadow-[0_2px_6px_rgba(0,0,0,0.8)]"
      fill="none"
    >
      <defs>
        <linearGradient id="vault-padlock-shackle" x1="6" y1="2" x2="22" y2="16" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F5DA92" />
          <stop offset="52%" stopColor="#C49A4A" />
          <stop offset="100%" stopColor="#805C20" />
        </linearGradient>
        <linearGradient id="vault-padlock-body" x1="4" y1="13" x2="24" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F0D182" />
          <stop offset="38%" stopColor="#C89E4E" />
          <stop offset="78%" stopColor="#9A712A" />
          <stop offset="100%" stopColor="#724F19" />
        </linearGradient>
      </defs>
      <path
        d="M8.2 14V9.6C8.2 6.05 10.8 3.4 14 3.4C17.2 3.4 19.8 6.05 19.8 9.6V14"
        stroke="url(#vault-padlock-shackle)"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <rect
        x="4.2"
        y="13.2"
        width="19.6"
        height="15.8"
        rx="2.6"
        fill="url(#vault-padlock-body)"
        stroke="#5A3E12"
        strokeWidth="0.9"
      />
      <line x1="6.4" y1="14.5" x2="21.6" y2="14.5" stroke="rgba(255,248,216,0.58)" strokeWidth="0.9" strokeLinecap="round" />
      <circle cx="14" cy="20" r="2.1" fill="#0B1628" />
      <path d="M12.9 21.2L12.4 25.4H15.6L15.1 21.2H12.9Z" fill="#0B1628" />
    </svg>
  );
}

/**
 * PG-023-VAULT-LCK · Document Vault Lock Screen
 * 3-stage slow mechanical unlock choreography (default passcode: 1148):
 *   1. Beam travels visibly down the brushed-steel conduit pipe (0.00s -> 1.35s)
 *   2. Beam enters the 9 o'clock vault groove and traces clockwise full 360 deg
 *      lighting all 8 square sockets until reconnecting with itself (1.32s -> 3.12s)
 *   3. At reconnection (3.15s -> 4.55s): 6-spoke brass handle spins AND all 8
 *      stainless-steel locking bolts physically retract inward simultaneously!
 */
export function VaultLockGate({ studentFirstName, onUnlockSuccess }: VaultLockGateProps) {
  const expectedCode = getActiveDocumentVaultCode();
  const codeLength = expectedCode.length;

  const [enteredCode, setEnteredCode] = useState("");
  const [phase, setPhase] = useState<UnlockPhase>("idle");
  const [pressedKey, setPressedKey] = useState<string | null>(null);
  const [conduit, setConduit] = useState<ConduitCoords | null>(null);

  const stageRef = useRef<HTMLDivElement>(null);
  const collarRef = useRef<HTMLDivElement>(null);
  const socketRef = useRef<HTMLSpanElement>(null);
  const timersRef = useRef<number[]>([]);

  const isUnlocking = phase === "tube" || phase === "ring" || phase === "retract";
  const ringStarted = phase === "ring" || phase === "retract";
  const boltsRetracting = phase === "retract";

  const clearPendingTimers = useCallback(() => {
    timersRef.current.forEach((t) => window.clearTimeout(t));
    timersRef.current = [];
  }, []);

  useEffect(() => {
    return () => clearPendingTimers();
  }, [clearPendingTimers]);

  // Register dedicated Sub-Page ID PG-023-VAULT-LCK (wins cleanly after parent ClientPortal tab broadcast)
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

  // Measure live pixel anchor points for the conduit tube connecting keypad -> 9 o'clock vault socket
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
  }, []);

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
  }, [recomputeConduit]);

  const flashKeyPress = useCallback((keyId: string) => {
    setPressedKey(keyId);
    const t = window.setTimeout(() => setPressedKey((prev) => (prev === keyId ? null : prev)), 130);
    timersRef.current.push(t);
  }, []);

  const triggerVerify = useCallback(
    (candidate: string) => {
      if (isUnlocking) return;
      clearPendingTimers();

      if (candidate === expectedCode) {
        // Stage 1: Beam travels slowly through steel tube (0.00s -> 2.20s)
        setPhase("tube");

        // Stage 2: Beam hits 9 o'clock socket & slowly sweeps clockwise 360 deg around groove (2.16s -> 5.16s)
        const tRing = window.setTimeout(() => {
          setPhase("ring");
        }, 2160);

        // Stage 3: Full circle reconnects -> simultaneous slow wheel unlock spin + all 8 steel bolts retract! (5.20s -> 7.40s)
        const tRetract = window.setTimeout(() => {
          setPhase("retract");
        }, 5200);

        // Stage 4: Hold briefly on fully retracted unlocked vault, then swing into open Document Vault (8.20s)
        const tDone = window.setTimeout(() => {
          onUnlockSuccess();
        }, 8200);

        timersRef.current.push(tRing, tRetract, tDone);
      } else {
        setPhase("error");
        const t = window.setTimeout(() => {
          setEnteredCode("");
          setPhase("idle");
        }, 720);
        timersRef.current.push(t);
      }
    },
    [clearPendingTimers, expectedCode, isUnlocking, onUnlockSuccess]
  );

  const handleDigit = useCallback(
    (digit: string) => {
      if (isUnlocking) return;
      flashKeyPress(digit);
      setPhase("idle");

      setEnteredCode((prev) => {
        const base = phase === "error" ? "" : prev;
        if (base.length >= codeLength) return base;
        const next = base + digit;
        if (next.length === codeLength && next === expectedCode) {
          const t = window.setTimeout(() => triggerVerify(next), 240);
          timersRef.current.push(t);
        }
        return next;
      });
    },
    [codeLength, expectedCode, flashKeyPress, isUnlocking, phase, triggerVerify]
  );

  const handleBackspace = useCallback(() => {
    if (isUnlocking) return;
    flashKeyPress("BACKSPACE");
    setPhase("idle");
    setEnteredCode((prev) => prev.slice(0, -1));
  }, [flashKeyPress, isUnlocking]);

  const handleSubmit = useCallback(() => {
    if (isUnlocking) return;
    flashKeyPress("SUBMIT");
    triggerVerify(enteredCode);
  }, [enteredCode, flashKeyPress, isUnlocking, triggerVerify]);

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

  const cleanFirstName = studentFirstName.trim() || "your student";
  const possessiveName = cleanFirstName.endsWith("s") ? `${cleanFirstName}’` : `${cleanFirstName}’s`;

  const statusHeading =
    phase === "retract"
      ? "Vault unlocked"
      : isUnlocking
        ? "Vault unlocking…"
        : "Vault locked";

  const statusSubtitle =
    phase === "tube"
      ? "Sending unlock beam to vault conduit…"
      : phase === "ring"
        ? "Charging lock ring around vault door…"
        : phase === "retract"
          ? `Turning handle & retracting bolts for ${possessiveName} files…`
          : `Enter your code on the vault keypad to view ${possessiveName} files.`;

  const conduitPathD = (() => {
    if (!conduit) return null;
    const { x1, y1, x2, y2 } = conduit;
    const dropY = y1 + 26;
    const riseX = Math.max(x1 + 110, x2 - 78);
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
    <div
      data-testid="vault-lock-gate"
      data-page-id="PG-023-VAULT-LCK"
      data-vault-status={isUnlocking ? "unlocking" : phase}
      data-unlock-phase={phase}
      className="relative w-full min-h-[calc(100vh-76px)] flex flex-col justify-between overflow-x-clip select-none"
    >
      {/* Dedicated Sub-Page ID registration for the Locked Vault Gateway */}
      <div className="sr-only">
        <PageIdBadge id="PG-023-VAULT-LCK" name="Document Vault — Lock Screen" />
      </div>

      {/* Main Locked Vault Stage — Compact Viewport-Safe Framing (Full Keypad + Full Vault Door Visible On Open) */}
      <div
        ref={stageRef}
        className="relative w-full max-w-[1320px] mx-auto px-5 sm:px-8 lg:px-12 pt-3 sm:pt-4 lg:pt-5 pb-4 flex-1 flex items-center"
      >
        {/* Conduit Tube Connecting Keypad Brass Port -> 9 O'Clock Brass Union Collar (z-[21] passes cleanly OVER outer rim!) */}
        {conduit && conduitPathD && (
          <svg
            aria-hidden="true"
            width={conduit.w}
            height={conduit.h}
            viewBox={`0 0 ${conduit.w} ${conduit.h}`}
            className="pointer-events-none absolute inset-0 z-[21] overflow-visible hidden lg:block"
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

            {/* Cast shadow under brushed stainless-steel conduit */}
            <path
              d={conduitPathD}
              fill="none"
              stroke="rgba(0, 4, 12, 0.88)"
              strokeWidth="12.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              transform="translate(0, 5)"
            />

            {/* Dormant Brushed Stainless-Steel Cylindrical Conduit Pipe (matching open-vault steel pipe finish) */}
            <path d={conduitPathD} fill="none" stroke="#101A28" strokeWidth="9.2" strokeLinecap="round" strokeLinejoin="round" />
            <path d={conduitPathD} fill="none" stroke="#4D5C6E" strokeWidth="6.8" strokeLinecap="round" strokeLinejoin="round" />
            <path d={conduitPathD} fill="none" stroke="#9EAAB8" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" opacity="0.88" />
            <path d={conduitPathD} fill="none" stroke="#E4ECF5" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" opacity="0.86" />

            {/* Stage 1: Slow Visible Electric-Cyan Beam Traveling Through Conduit Pipe (0.00s -> 1.35s) */}
            {isUnlocking && (
              <>
                <path
                  d={conduitPathD}
                  pathLength={100}
                  fill="none"
                  stroke="#1FB8FF"
                  strokeWidth="11"
                  strokeLinecap="round"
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
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="adm-vault-conduit-ignite"
                />
                <path
                  d={conduitPathD}
                  pathLength={100}
                  fill="none"
                  stroke="#5CE8FF"
                  strokeWidth="3.4"
                  strokeLinecap="round"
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
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="adm-vault-conduit-ignite"
                />
                {/* Blazing white-hot leading comet head tracking visibly through every elbow */}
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
              </>
            )}
          </svg>
        )}

        {/* Two-Column Locked Stage (shares stacking context with conduit z-[21] so pipe passes OVER rim z-10 and INTO brass collar z-[22]!) */}
        <div className="relative w-full grid grid-cols-1 lg:grid-cols-[minmax(360px,455px)_1fr] gap-6 lg:gap-4 items-center">
          {/* LEFT COLUMN: Big Engraved Gold Single-Line Heading + Brass Rule, Lock Status & Compact Tactile Keypad */}
          <div className="relative z-[22] flex flex-col items-center lg:items-start text-center lg:text-left">
            <div className="inline-flex flex-col items-stretch">
              <h1
                data-testid="vault-lock-heading"
                className="adm-vault-engraved-title text-[36px] sm:text-[44px] lg:text-[48px] xl:text-[52px] whitespace-nowrap"
              >
                Document Vault
              </h1>
              <span aria-hidden="true" className="adm-vault-engraved-rule" />
            </div>

            <div className="mt-3 flex items-center gap-2">
              <AdmiraltyGoldPadlockIcon />
              <span
                className="text-[19px] sm:text-[21px] font-bold text-[#FAF6EC] tracking-[0.005em] leading-none drop-shadow-[0_2px_8px_rgba(0,0,0,0.8)]"
                style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
              >
                {statusHeading}
              </span>
            </div>

            <p className="mt-1.5 text-[14px] sm:text-[14.5px] text-[#D7E3F3]/88 leading-[1.38] max-w-[330px] drop-shadow-[0_2px_6px_rgba(0,0,0,0.8)]">
              {statusSubtitle}
            </p>

            {/* Machined Navy-Steel Vault Keypad + Bottom Brass Conduit Collar */}
            <div className="mt-3.5 flex flex-col items-center">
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
                    <span
                      data-testid="vault-keypad-error"
                      className="text-[10.5px] font-semibold tracking-wide text-rose-300"
                    >
                      Incorrect code — try again
                    </span>
                  ) : isUnlocking ? (
                    <span
                      data-testid="vault-keypad-success"
                      className="text-[10.5px] font-semibold tracking-wide text-cyan-300"
                    >
                      {phase === "retract" ? "Bolts released" : "Access verified"}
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
                          disabled={isUnlocking}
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
                          disabled={isUnlocking}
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
                        disabled={isUnlocking}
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

          {/* RIGHT COLUMN: Multi-Layer Mechanical Admiralty Bank Vault Door
              Layer 1 (z-10): Outer Ring & Empty Dark Bolt Sockets (vault-lock-door-sockets.png)
              Layer 2 (z-14): 8 Live Sliding Stainless-Steel Locking Bolts (physically retract inward!)
              Layer 3 (z-18): Solid Circular Brushed-Navy Central Drum Cap (bolts slide cleanly underneath it!)
              Layer 4 (z-20): Progressive 360-Deg Circular Cyan Optical Ring & 8 Sequential Square LED Nodes
              Layer 5 (z-24): Isolated 6-Spoke Antique-Brass Vault Handle Wheel (spins as bolts retract!) */}
          <div className="relative flex items-center justify-center lg:justify-end">
            <div
              className="relative w-full max-w-[min(560px,69vh)] lg:min-w-[360px] aspect-[960/962]"
              data-testid="vault-lock-door-visual"
            >
              {/* Ambient cyan glow behind door — illuminates progressively once circular ring energizes */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-[8%] rounded-full transition-opacity duration-700"
                style={{
                  opacity: boltsRetracting ? 0.88 : ringStarted ? 0.45 : 0,
                  background:
                    "radial-gradient(circle, rgba(56, 224, 255, 0.40) 0%, rgba(28, 130, 220, 0.16) 55%, transparent 78%)",
                }}
              />

              {/* Layer 1 (z-10): Base Unlit Circular Vault Door with Hollow Recessed Bolt Pockets */}
              <img
                src="/assets/vault/vault-lock-door-sockets.png"
                alt="Locked Waypoint Document Vault Door"
                draggable={false}
                onLoad={recomputeConduit}
                className="relative z-10 w-full h-full object-contain pointer-events-none drop-shadow-[0_24px_42px_rgba(0,2,10,0.88)]"
              />

              {/* Layer 2 (z-14): 8 Individual Radial Stainless-Steel Locking Bolts (Retract Smoothly Inward at Reconnection!) */}
              <div
                aria-hidden="true"
                data-testid="vault-locking-bolts"
                data-retracted={boltsRetracting ? "true" : "false"}
                className="pointer-events-none absolute inset-0 z-[14]"
              >
                {/* Full-bounds rotated radial arms so percentage dimensions stay 100% responsive at every screen width */}
                {RADIAL_BOLT_ANGLES.map((deg) => (
                  <div
                    key={`arm-${deg}`}
                    className="absolute inset-0"
                    style={{
                      transformOrigin: "45.76% 45.51%",
                      transform: `rotate(${deg}deg)`,
                    }}
                  >
                    <img
                      src="/assets/vault/vault-lock-bolt.png"
                      alt=""
                      draggable={false}
                      className={`absolute block adm-vault-bolt-slider ${boltsRetracting ? "is-retracted" : ""}`}
                      style={{
                        // Centered at cx (45.76%), top at (437.8 - 309) / 962 = 13.39%, width = 56/960 = 5.833%, height = 76/962 = 7.90%
                        left: "42.84%",
                        top: "13.39%",
                        width: "5.833%",
                        height: "7.90%",
                      }}
                    />
                  </div>
                ))}
              </div>

              {/* Layer 3 (z-18): Solid Brushed-Navy Central Drum Cap (bolts retract smoothly right behind this face!) */}
              <img
                src="/assets/vault/vault-lock-drum-cap.png"
                alt=""
                aria-hidden="true"
                draggable={false}
                className="pointer-events-none absolute z-[18] -translate-x-1/2 -translate-y-1/2 object-contain"
                style={{
                  left: "45.76%",
                  top: "45.51%",
                  width: "53.75%",
                  height: "53.64%",
                }}
              />

              {/* Layer 4 (z-[22]): Machined 9 O'Clock Brass Union Collar + Beveled Steel Square Socket + Progressive 360-Deg Optical Ring */}
              <svg
                aria-hidden="true"
                viewBox={`0 0 ${DOOR_VB_W} ${DOOR_VB_H}`}
                className="pointer-events-none absolute inset-0 z-[22] w-full h-full overflow-visible"
              >
                <defs>
                  <filter id="vault-ring-glow" filterUnits="userSpaceOnUse" x="-40" y="-40" width={DOOR_VB_W + 80} height={DOOR_VB_H + 80}>
                    <feGaussianBlur stdDeviation="8" result="bLg" />
                    <feGaussianBlur stdDeviation="3" result="bSm" />
                    <feMerge>
                      <feMergeNode in="bLg" />
                      <feMergeNode in="bSm" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                  <filter id="vault-node-glow" filterUnits="userSpaceOnUse" x="-40" y="-40" width={DOOR_VB_W + 80} height={DOOR_VB_H + 80}>
                    <feGaussianBlur stdDeviation="7" result="nLg" />
                    <feGaussianBlur stdDeviation="2.5" result="nSm" />
                    <feMerge>
                      <feMergeNode in="nLg" />
                      <feMergeNode in="nSm" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                  {/* Vertical brushed antique-brass cylindrical sheen for 9 o'clock compression union collar */}
                  <linearGradient id="vault-union-brass-outer" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#6B4A18" />
                    <stop offset="16%" stopColor="#C99D4A" />
                    <stop offset="32%" stopColor="#FFF0B6" />
                    <stop offset="50%" stopColor="#D6A84F" />
                    <stop offset="72%" stopColor="#8F6320" />
                    <stop offset="88%" stopColor="#4F330D" />
                    <stop offset="100%" stopColor="#261705" />
                  </linearGradient>
                  <linearGradient id="vault-union-brass-inner" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#563910" />
                    <stop offset="22%" stopColor="#C19442" />
                    <stop offset="40%" stopColor="#F8E29D" />
                    <stop offset="65%" stopColor="#946722" />
                    <stop offset="100%" stopColor="#2E1C06" />
                  </linearGradient>
                  <linearGradient id="vault-socket-steel-frame" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#AEB7C2" />
                    <stop offset="22%" stopColor="#7C8591" />
                    <stop offset="68%" stopColor="#58616D" />
                    <stop offset="100%" stopColor="#3B434E" />
                  </linearGradient>
                </defs>

                {/* Always-visible Machined 2-Step Antique-Brass Union Collar + Beveled Steel Square Socket at 9 O'Clock
                    (Matches the open vault junction in vault-door-open-admiralty.png 100%) */}
                <g>
                  {/* Soft recessed shadow cast onto outer navy bevel */}
                  <rect x="61" y="416" width="69" height="49" rx="5" fill="rgba(0, 4, 12, 0.56)" />

                  {/* Inner narrower brass coupler step entering left wall of square steel housing */}
                  <rect
                    x="76"
                    y="421.8"
                    width="14"
                    height="32"
                    rx="2"
                    fill="url(#vault-union-brass-inner)"
                    stroke="#2B1A06"
                    strokeWidth="1.2"
                  />

                  {/* Outer wide machined brass compression union collar */}
                  <rect
                    x="59"
                    y="413.8"
                    width="18.5"
                    height="48"
                    rx="4.2"
                    fill="url(#vault-union-brass-outer)"
                    stroke="#2B1A06"
                    strokeWidth="1.35"
                  />
                  {/* Machined vertical lathe groove down the center of the brass collar */}
                  <line x1="69.5" y1="415.2" x2="69.5" y2="460.4" stroke="rgba(40, 22, 4, 0.65)" strokeWidth="1.4" />
                  <line x1="71.0" y1="415.2" x2="71.0" y2="460.4" stroke="rgba(255, 244, 198, 0.42)" strokeWidth="0.9" />
                  {/* Crisp left rim brass bevel catch */}
                  <line x1="61.5" y1="416.5" x2="61.5" y2="459" stroke="rgba(255, 246, 206, 0.36)" strokeWidth="1.0" />

                  {/* Beveled Brushed-Steel 9 O'Clock Square Socket Housing */}
                  <rect
                    x="87.3"
                    y="417.8"
                    width="40"
                    height="40"
                    rx="2.2"
                    fill="url(#vault-socket-steel-frame)"
                    stroke="#1C2430"
                    strokeWidth="1.4"
                  />
                  {/* Crisp bright metallic top chamfer bevel */}
                  <line x1="88.5" y1="419.1" x2="126.1" y2="419.1" stroke="rgba(232, 240, 248, 0.72)" strokeWidth="1.4" />
                  {/* Dark recessed square optical interior cavity */}
                  <rect
                    x="94.3"
                    y="424.8"
                    width="26"
                    height="26"
                    rx="1.4"
                    fill="#06101E"
                    stroke="#1D2736"
                    strokeWidth="1.2"
                  />
                  {/* Subtle inner cavity top/left depth shadow */}
                  <path
                    d="M 95.3 449.8 L 95.3 425.8 L 119.3 425.8"
                    fill="none"
                    stroke="rgba(0, 2, 8, 0.85)"
                    strokeWidth="2.2"
                  />
                </g>

                {ringStarted && (
                  <>
                    {/* Progressive 360-degree clockwise glowing cyan beam inside the circular vault groove
                        Starts at 9 o'clock (rotate 180 deg around center) -> sweeps full circle until reconnecting at 9 o'clock! */}
                    <g transform={`rotate(180 ${DOOR_CX} ${DOOR_CY})`}>
                      {/* Wide soft cyan outer bloom */}
                      <circle
                        cx={DOOR_CX}
                        cy={DOOR_CY}
                        r={RING_R}
                        pathLength={100}
                        fill="none"
                        stroke="#1FB8FF"
                        strokeWidth="8.5"
                        strokeLinecap="round"
                        opacity="0.62"
                        filter="url(#vault-ring-glow)"
                        className="adm-vault-ring-trace"
                      />
                      {/* Crisp machined electric cyan main groove beam */}
                      <circle
                        cx={DOOR_CX}
                        cy={DOOR_CY}
                        r={RING_R}
                        pathLength={100}
                        fill="none"
                        stroke="#58EBFF"
                        strokeWidth="3.8"
                        strokeLinecap="round"
                        filter="url(#vault-ring-glow)"
                        className="adm-vault-ring-trace"
                      />
                      {/* Razor-sharp white-cyan optical filament core */}
                      <circle
                        cx={DOOR_CX}
                        cy={DOOR_CY}
                        r={RING_R}
                        pathLength={100}
                        fill="none"
                        stroke="#ECFEFF"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                        className="adm-vault-ring-trace"
                      />
                      {/* Blazing white-hot leading tip locked seamlessly to the advancing beam front */}
                      <circle
                        cx={DOOR_CX}
                        cy={DOOR_CY}
                        r={RING_R}
                        pathLength={100}
                        fill="none"
                        stroke="#FFFFFF"
                        strokeWidth="5.4"
                        strokeLinecap="round"
                        filter="url(#vault-ring-glow)"
                        className="adm-vault-ring-comet"
                      />
                    </g>

                    {/* Full-circle completion flash burst right as the beam reconnects with itself at 9 o'clock */}
                    {boltsRetracting && (
                      <circle
                        cx={DOOR_CX}
                        cy={DOOR_CY}
                        r={RING_R}
                        fill="none"
                        stroke="#72F2FF"
                        strokeWidth="12"
                        filter="url(#vault-ring-glow)"
                        className="adm-vault-ring-reconnect-flash"
                      />
                    )}

                    {/* 8 Square Glowing Cyan LED Lock Sockets igniting sequentially as the beam passes each one */}
                    {CLOCKWISE_RING_NODES.map((node) => (
                      <g
                        key={node.idx}
                        transform={`translate(${node.x} ${node.y}) rotate(${node.deg})`}
                      >
                        <g
                          className="adm-vault-node-lit"
                          style={{ animationDelay: `${node.delayMs}ms` }}
                        >
                          {/* Glowing cyan square lens */}
                          <rect
                            x="-12.5"
                            y="-12.5"
                            width="25"
                            height="25"
                            rx="3.2"
                            fill="#36D8FF"
                            filter="url(#vault-node-glow)"
                          />
                          {/* Crisp white-cyan inner LED die */}
                          <rect
                            x="-7.5"
                            y="-7.5"
                            width="15"
                            height="15"
                            rx="2"
                            fill="#E6FDFF"
                          />
                        </g>
                      </g>
                    ))}
                  </>
                )}
              </svg>

              {/* Exact 9 O'Clock Brass Collar Entry Anchor Point for Conduit Tube (x=66/960=6.88%, y=437.8/962=45.51%) */}
              <span
                ref={socketRef}
                aria-hidden="true"
                className="pointer-events-none absolute z-20 w-2 h-2 -translate-x-1/2 -translate-y-1/2 rounded-[2px]"
                style={{ left: "6.88%", top: "45.51%" }}
              />

              {/* Layer 5 (z-24): Isolated 6-Spoke Antique-Brass Vault Handle Wheel (Spins Simultaneously with 8-Bolt Retraction!) */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute z-[24] -translate-x-1/2 -translate-y-1/2"
                style={{
                  left: "45.76%",
                  top: "45.51%",
                  width: "50.91%",
                  aspectRatio: "1 / 1",
                }}
              >
                <img
                  src="/assets/vault/vault-lock-wheel.png"
                  alt=""
                  draggable={false}
                  className={`w-full h-full object-contain adm-vault-wheel-img ${
                    boltsRetracting ? "adm-vault-wheel-spinning" : ""
                  }`}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Peeking Lower Safe-Deposit Drawer Tops (Foreshadowing Vault Folders Behind the Door — visible on taller screens) */}
      <div aria-hidden="true" className="hidden xl:block w-full max-w-[1320px] mx-auto px-5 sm:px-8 lg:px-12 pt-1">
        <div className="adm-vault-peek-cabinet">
          <div className="grid grid-cols-2 gap-2.5">
            <div className="adm-vault-peek-drawer h-[40px]">
              <div className="adm-vault-handle scale-90">
                <span className="adm-vault-handle-recess block" />
              </div>
            </div>
            <div className="adm-vault-peek-drawer h-[40px]">
              <div className="adm-vault-handle scale-90">
                <span className="adm-vault-handle-recess block" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
