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

type UnlockPhase = "idle" | "error" | "tube" | "ring" | "retract" | "swing";

const KEYPAD_ROWS: Array<Array<string>> = [
  ["1", "2", "3"],
  ["4", "5", "6"],
  ["7", "8", "9"],
  ["BACKSPACE", "0", "SUBMIT"],
];

// Exact 960x962 door coordinates matching precision-aligned vault-lock-door-sockets.png
const DOOR_VB_W = 960;
const DOOR_VB_H = 962;
const DOOR_CX = 439.3; // 45.7604%
const DOOR_CY = 437.8; // 45.5094%
const DOOR_CX_PCT = `${((DOOR_CX / DOOR_VB_W) * 100).toFixed(4)}%`;
const DOOR_CY_PCT = `${((DOOR_CY / DOOR_VB_H) * 100).toFixed(4)}%`;
const RING_R = 335.0; // Exact machined circular optical groove passing dead-center through all 8 square sockets
const SOCK9_X = DOOR_CX - RING_R; // Exact 9 o'clock square socket center (104.3)
const SOCK9_Y = DOOR_CY; // Exact 9 o'clock square socket vertical center (437.8)
const SOCK9_COLLAR_ENTRY_X_PCT = `${(((SOCK9_X - 41.3) / DOOR_VB_W) * 100).toFixed(4)}%`;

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

/**
 * PG-023-VAULT-LCK · Document Vault Lock Screen
 * 4-stage slow mechanical unlock choreography (default passcode: 1148):
 *   1. Beam travels slowly down the brushed-steel conduit pipe (0.00s -> 2.20s)
 *   2. Beam enters the 9 o'clock vault groove and traces clockwise full 360 deg
 *      lighting all 8 centered square sockets until reconnecting (2.16s -> 5.16s)
 *   3. At reconnection (5.20s -> 7.40s): 6-spoke brass handle spins left (-240 deg)
 *      AND all 8 stainless-steel locking bolts retract inward simultaneously
 *   4. Heavy circular vault door swings slowly open on its right hinge (7.45s -> 9.65s)
 *      revealing the dark unlit vault interior before handing off to light flicker & float-up
 */
export function VaultLockGate({ studentFirstName, onUnlockSuccess }: VaultLockGateProps) {
  const expectedCode = getActiveDocumentVaultCode();
  const codeLength = expectedCode.length;

  const [enteredCode, setEnteredCode] = useState("");
  const [phase, setPhase] = useState<UnlockPhase>("idle");
  const [errorPulseId, setErrorPulseId] = useState(0);
  const [pressedKey, setPressedKey] = useState<string | null>(null);
  const [conduit, setConduit] = useState<ConduitCoords | null>(null);

  const stageRef = useRef<HTMLDivElement>(null);
  const collarRef = useRef<HTMLDivElement>(null);
  const socketRef = useRef<HTMLSpanElement>(null);
  const timersRef = useRef<number[]>([]);

  const isUnlocking = phase === "tube" || phase === "ring" || phase === "retract" || phase === "swing";
  const ringStarted = phase === "ring" || phase === "retract" || phase === "swing";
  const boltsRetracting = phase === "retract" || phase === "swing";
  const doorSwinging = phase === "swing";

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

        // Stage 4: Heavy circular vault door swings slowly open on its right hinge revealing dark interior (7.45s -> 10.15s)
        const tSwing = window.setTimeout(() => {
          setPhase("swing");
        }, 7450);

        // Stage 5: Hand off seamlessly to open vault where interior light flickers on & items float up! (10.15s)
        const tDone = window.setTimeout(() => {
          onUnlockSuccess();
        }, 10150);

        timersRef.current.push(tRing, tRetract, tSwing, tDone);
      } else {
        setErrorPulseId((prev) => prev + 1);
        setPhase("error");
        const t = window.setTimeout(() => {
          setEnteredCode("");
          setPhase("idle");
        }, 760);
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
        if (next.length === codeLength) {
          const t = window.setTimeout(() => triggerVerify(next), 220);
          timersRef.current.push(t);
        }
        return next;
      });
    },
    [codeLength, flashKeyPress, isUnlocking, phase, triggerVerify]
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

  const statusSubtitle =
    phase === "tube"
      ? "Sending unlock beam to vault conduit…"
      : phase === "ring"
        ? "Charging lock ring around vault door…"
        : phase === "retract"
          ? `Turning handle & retracting bolts for ${possessiveName} files…`
          : phase === "swing"
            ? `Swinging vault door open for ${possessiveName} records…`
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
        className="relative w-full max-w-[1320px] mx-auto px-5 sm:px-8 lg:px-12 pt-1.5 sm:pt-2.5 lg:pt-3 pb-3 flex-1 flex items-center"
      >
        {/* Conduit Tube Connecting Keypad Brass Port -> 9 O'Clock Brass Union Collar (z-[21] passes cleanly OVER outer rim!) */}
        {conduit && conduitPathD && (
          <svg
            aria-hidden="true"
            width={conduit.w}
            height={conduit.h}
            viewBox={`0 0 ${conduit.w} ${conduit.h}`}
            className={`pointer-events-none absolute inset-0 z-[21] overflow-visible hidden lg:block transition-opacity duration-900 ease-out ${
              doorSwinging ? "opacity-0" : "opacity-100"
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

            {/* Stage 1: Slow Visible Electric-Cyan Beam Traveling Through Conduit Pipe (0.00s -> 2.20s) */}
            {isUnlocking && (
              <g
                className="transition-opacity duration-1000"
                style={{ opacity: doorSwinging ? 0.14 : 1 }}
              >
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
              </g>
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

            <div
              className={`flex flex-col items-center lg:items-start transition-all duration-1000 ease-out ${
                doorSwinging ? "opacity-0 translate-y-4 pointer-events-none" : "opacity-100 translate-y-0"
              }`}
            >
              <p className="mt-2.5 text-[14px] sm:text-[14.5px] text-[#D7E3F3]/88 leading-[1.38] max-w-[330px] drop-shadow-[0_2px_6px_rgba(0,0,0,0.8)]">
                {statusSubtitle}
              </p>

              {/* Machined Navy-Steel Vault Keypad + Bottom Brass Conduit Collar */}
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
          </div>

          {/* RIGHT COLUMN: Multi-Layer Mechanical Admiralty Bank Vault Door
              Layer 0 (z-9):  Dark Unlit Vault Chamber Shelves (revealed as door swings slowly open!)
              Layer 1 (z-12): Stationary Outer Ring Frame, 7 Brass Studs & Heavy Right Hinge
              Layer 2 (z-16): Precision-Centered 8 Square Lock Sockets + 9 O'Clock Brass Collar + Optical Ring
              Layer 3 (z-24): 3D Hinged Door Leaf Group (Inner Door Disk + 8 Retracting Bolts + Central Drum + 6-Spoke Brass Wheel)
                              Swings slowly outward on the right hinge in perspective 3D during phase="swing"! */}
          <div className="relative flex items-center justify-center lg:justify-end">
            <div
              className="adm-vault-door-perspective relative w-full max-w-[min(560px,69vh)] lg:min-w-[360px] aspect-[960/962]"
              data-testid="vault-lock-door-visual"
              data-door-swinging={doorSwinging ? "true" : "false"}
            >
              {/* Ambient glow behind door — cyan when energizing, subtle 2x crimson pulse on bad code entry */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-[8%] rounded-full transition-opacity duration-700"
                style={{
                  opacity: doorSwinging ? 0.12 : boltsRetracting ? 0.88 : ringStarted ? 0.45 : 0,
                  background:
                    "radial-gradient(circle, rgba(56, 224, 255, 0.40) 0%, rgba(28, 130, 220, 0.16) 55%, transparent 78%)",
                }}
              />
              {phase === "error" && (
                <div
                  key={`error-ambient-${errorPulseId}`}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-[8%] rounded-full adm-vault-node-error-flash"
                  style={{
                    background:
                      "radial-gradient(circle, rgba(255, 36, 56, 0.28) 0%, rgba(190, 18, 36, 0.12) 56%, transparent 78%)",
                  }}
                />
              )}

              {/* Layer 0 (z-9): Dark Unlit Vault Chamber Interior (revealed inside doorway aperture as door opens!) */}
              <img
                src="/assets/vault/vault-lock-chamber-dark.png"
                alt=""
                aria-hidden="true"
                draggable={false}
                className="pointer-events-none absolute z-[9] -translate-x-1/2 -translate-y-1/2 object-contain"
                style={{
                  left: DOOR_CX_PCT,
                  top: DOOR_CY_PCT,
                  width: "65.625%",
                  height: "65.489%",
                }}
              />

              {/* Layer 1 (z-12): Stationary Outer Ring Frame, Circular Optical Groove, 7 Brass Studs & Right Hinge */}
              <img
                src="/assets/vault/vault-lock-frame-stationary.png"
                alt="Locked Waypoint Document Vault Door"
                draggable={false}
                onLoad={recomputeConduit}
                className="relative z-[12] w-full h-full object-contain pointer-events-none drop-shadow-[0_24px_42px_rgba(0,2,10,0.88)]"
              />

              {/* Layer 2 (z-22): Precision-Centered 8 Square Lock Sockets + 9 O'Clock Brass Union Collar + Progressive 360-Deg Optical Ring */}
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
                  {/* Admiralty machined dark-navy beveled frame for the 7 perimeter ring lock sockets */}
                  <linearGradient id="vault-socket-navy-frame" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#2E476A" />
                    <stop offset="38%" stopColor="#1C314E" />
                    <stop offset="76%" stopColor="#122238" />
                    <stop offset="100%" stopColor="#0A1525" />
                  </linearGradient>
                </defs>

                {/* Progressive 360-degree clockwise glowing cyan beam inside the circular vault groove
                    Passes cleanly into and out of all 8 square housings centered on exact r = RING_R */}
                {ringStarted && (
                  <g className="transition-opacity duration-1000" style={{ opacity: doorSwinging ? 0.14 : 1 }}>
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
                    {boltsRetracting && !doorSwinging && (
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
                  </g>
                )}

                {/* Always-visible 7 Admiralty Dark-Navy Beveled Square Lock Sockets —
                    each centered 100% dead-on the exact radial axis of its stainless-steel locking pin! */}
                {CLOCKWISE_RING_NODES.filter((node) => node.deg !== 180).map((node) => (
                  <g key={`housing-${node.idx}`} transform={`translate(${node.x} ${node.y}) rotate(${node.deg})`}>
                    {/* Grounding dark shadow seat on navy ring */}
                    <rect x="-20" y="-20" width="40" height="40" rx="3.8" fill="rgba(1, 5, 14, 0.72)" />
                    {/* Machined dark-navy beveled outer square housing */}
                    <rect
                      x="-19"
                      y="-19"
                      width="38"
                      height="38"
                      rx="3"
                      fill="url(#vault-socket-navy-frame)"
                      stroke="#081322"
                      strokeWidth="1.35"
                    />
                    {/* Crisp chamfered steel edge highlight */}
                    <rect
                      x="-17.6"
                      y="-17.6"
                      width="35.2"
                      height="35.2"
                      rx="2.3"
                      fill="none"
                      stroke="rgba(136, 174, 218, 0.36)"
                      strokeWidth="1.05"
                    />
                    {/* Deep recessed dark optical cavity */}
                    <rect
                      x="-12.5"
                      y="-12.5"
                      width="25"
                      height="25"
                      rx="1.8"
                      fill="#071322"
                      stroke="#16334D"
                      strokeWidth="1.2"
                    />
                    {/* Inner recessed cavity rim shadow & dormant teal optical glass glint */}
                    <rect
                      x="-11.3"
                      y="-11.3"
                      width="22.6"
                      height="22.6"
                      rx="1.4"
                      fill="none"
                      stroke="rgba(0, 3, 10, 0.82)"
                      strokeWidth="1.3"
                    />
                    <rect
                      x="-9.8"
                      y="-9.8"
                      width="19.6"
                      height="19.6"
                      rx="1.1"
                      fill="none"
                      stroke="rgba(56, 156, 188, 0.16)"
                      strokeWidth="0.85"
                    />
                  </g>
                ))}

                {/* Always-visible Machined 2-Step Antique-Brass Union Collar + Beveled Steel Square Socket at 9 O'Clock
                    Anchored parametrically at exact (SOCK9_X, SOCK9_Y) = dead-center on the 9 o'clock locking pin! */}
                <g>
                  {/* Soft recessed shadow cast onto outer navy bevel */}
                  <rect x={SOCK9_X - 46.3} y={SOCK9_Y - 21.8} width="69" height="49" rx="5" fill="rgba(0, 4, 12, 0.56)" />

                  {/* Inner narrower brass coupler step entering left wall of square steel housing */}
                  <rect
                    x={SOCK9_X - 31.3}
                    y={SOCK9_Y - 16}
                    width="14"
                    height="32"
                    rx="2"
                    fill="url(#vault-union-brass-inner)"
                    stroke="#2B1A06"
                    strokeWidth="1.2"
                  />

                  {/* Outer wide machined brass compression union collar */}
                  <rect
                    x={SOCK9_X - 48.3}
                    y={SOCK9_Y - 24}
                    width="18.5"
                    height="48"
                    rx="4.2"
                    fill="url(#vault-union-brass-outer)"
                    stroke="#2B1A06"
                    strokeWidth="1.35"
                  />
                  {/* Machined vertical lathe groove down the center of the brass collar */}
                  <line x1={SOCK9_X - 37.8} y1={SOCK9_Y - 22.6} x2={SOCK9_X - 37.8} y2={SOCK9_Y + 22.6} stroke="rgba(40, 22, 4, 0.65)" strokeWidth="1.4" />
                  <line x1={SOCK9_X - 36.3} y1={SOCK9_Y - 22.6} x2={SOCK9_X - 36.3} y2={SOCK9_Y + 22.6} stroke="rgba(255, 244, 198, 0.42)" strokeWidth="0.9" />
                  {/* Crisp left rim brass bevel catch */}
                  <line x1={SOCK9_X - 45.8} y1={SOCK9_Y - 21.3} x2={SOCK9_X - 45.8} y2={SOCK9_Y + 21.2} stroke="rgba(255, 246, 206, 0.36)" strokeWidth="1.0" />

                  {/* Beveled Brushed-Steel 9 O'Clock Square Socket Housing */}
                  <rect
                    x={SOCK9_X - 20}
                    y={SOCK9_Y - 20}
                    width="40"
                    height="40"
                    rx="2.2"
                    fill="url(#vault-socket-steel-frame)"
                    stroke="#1C2430"
                    strokeWidth="1.4"
                  />
                  {/* Crisp bright metallic top chamfer bevel */}
                  <line x1={SOCK9_X - 18.8} y1={SOCK9_Y - 18.7} x2={SOCK9_X + 18.8} y2={SOCK9_Y - 18.7} stroke="rgba(232, 240, 248, 0.72)" strokeWidth="1.4" />
                  {/* Dark recessed square optical interior cavity */}
                  <rect
                    x={SOCK9_X - 13}
                    y={SOCK9_Y - 13}
                    width="26"
                    height="26"
                    rx="1.4"
                    fill="#06101E"
                    stroke="#1D2736"
                    strokeWidth="1.2"
                  />
                  {/* Subtle inner cavity top/left depth shadow */}
                  <path
                    d={`M ${SOCK9_X - 12} ${SOCK9_Y + 12} L ${SOCK9_X - 12} ${SOCK9_Y - 12} L ${SOCK9_X + 12} ${SOCK9_Y - 12}`}
                    fill="none"
                    stroke="rgba(0, 2, 8, 0.85)"
                    strokeWidth="2.2"
                  />
                </g>

                {/* Bad-code alert: all 8 square sockets quick-flash vivid crimson red 2 times simultaneously */}
                {phase === "error" && (
                  <g
                    key={`error-squares-${errorPulseId}`}
                    data-testid="vault-error-squares-flash"
                    className="adm-vault-node-error-flash"
                  >
                    {CLOCKWISE_RING_NODES.map((node) => (
                      <g key={`err-${node.idx}`} transform={`translate(${node.x} ${node.y}) rotate(${node.deg})`}>
                        {/* Glowing crimson-red square lens seated dead-center inside the 25x25 cavity */}
                        <rect
                          x="-12"
                          y="-12"
                          width="24"
                          height="24"
                          rx="2.4"
                          fill="#FF2438"
                          filter="url(#vault-node-glow)"
                        />
                        {/* Crisp hot rose-white inner LED die */}
                        <rect x="-7.2" y="-7.2" width="14.4" height="14.4" rx="1.8" fill="#FFD8DC" />
                      </g>
                    ))}
                  </g>
                )}

                {/* 8 Square Glowing Cyan LED Lock Sockets igniting sequentially dead-center inside each square cavity.
                    As the door swings open, the 7 ring nodes power off while the 9 o'clock entry lens softens into standby! */}
                {ringStarted &&
                  CLOCKWISE_RING_NODES.map((node) => (
                    <g
                      key={node.idx}
                      transform={`translate(${node.x} ${node.y}) rotate(${node.deg})`}
                      className="transition-opacity duration-1000"
                      style={{ opacity: doorSwinging ? (node.deg === 180 ? 0.36 : 0) : 1 }}
                    >
                      <g className="adm-vault-node-lit" style={{ animationDelay: `${node.delayMs}ms` }}>
                        {/* Glowing cyan square lens seated cleanly inside the 25x25 cavity */}
                        <rect
                          x="-12"
                          y="-12"
                          width="24"
                          height="24"
                          rx="2.4"
                          fill="#36D8FF"
                          filter="url(#vault-node-glow)"
                        />
                        {/* Crisp white-cyan inner LED die */}
                        <rect x="-7.2" y="-7.2" width="14.4" height="14.4" rx="1.8" fill="#E6FDFF" />
                      </g>
                    </g>
                  ))}
              </svg>

              {/* Exact 9 O'Clock Brass Collar Entry Anchor Point for Conduit Tube */}
              <span
                ref={socketRef}
                aria-hidden="true"
                className="pointer-events-none absolute z-20 w-2 h-2 -translate-x-1/2 -translate-y-1/2 rounded-[2px]"
                style={{ left: SOCK9_COLLAR_ENTRY_X_PCT, top: DOOR_CY_PCT }}
              />

              {/* Layer 3 (z-24): 3D Hinged Circular Vault Door Leaf Group
                  Contains Inner Door Disk + 8 Retracting Bolts + Central Drum Cap + 6-Spoke Antique-Brass Wheel.
                  Stays flush inside the circular doorway while locked, then slowly swings outward in 3D on the right hinge! */}
              <div
                aria-hidden="true"
                data-testid="vault-door-leaf-swing"
                className={`pointer-events-none absolute inset-0 z-[24] adm-vault-door-leaf-stage ${
                  doorSwinging ? "is-swinging" : ""
                }`}
              >
                {/* Circular Inner Steel Door Slab (r <= 313.5px) */}
                <img
                  src="/assets/vault/vault-lock-door-leaf.png"
                  alt=""
                  draggable={false}
                  className="pointer-events-none absolute inset-0 w-full h-full object-contain"
                />

                {/* 8 Individual Radial Stainless-Steel Locking Bolts (Retract Smoothly Inward at Reconnection!) */}
                <div
                  data-testid="vault-locking-bolts"
                  data-retracted={boltsRetracting ? "true" : "false"}
                  className="pointer-events-none absolute inset-0"
                >
                  {RADIAL_BOLT_ANGLES.map((deg) => (
                    <div
                      key={`arm-${deg}`}
                      className="absolute inset-0"
                      style={{
                        transformOrigin: `${DOOR_CX_PCT} ${DOOR_CY_PCT}`,
                        transform: `rotate(${deg}deg)`,
                      }}
                    >
                      <img
                        src="/assets/vault/vault-lock-bolt.png"
                        alt=""
                        draggable={false}
                        className={`absolute block adm-vault-bolt-slider ${boltsRetracting ? "is-retracted" : ""}`}
                        style={{
                          left: "42.8438%",
                          top: "13.3888%",
                          width: "5.8333%",
                          height: "7.9002%",
                        }}
                      />
                    </div>
                  ))}
                </div>

                {/* Solid Brushed-Navy Central Drum Cap (bolts retract smoothly right behind this face!) */}
                <img
                  src="/assets/vault/vault-lock-drum-cap.png"
                  alt=""
                  draggable={false}
                  className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 object-contain"
                  style={{
                    left: DOOR_CX_PCT,
                    top: DOOR_CY_PCT,
                    width: "53.75%",
                    height: "53.64%",
                  }}
                />

                {/* Isolated 6-Spoke Antique-Brass Vault Handle Wheel (Turns Left Simultaneously with 8-Bolt Retraction!) */}
                <div
                  className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
                  style={{
                    left: DOOR_CX_PCT,
                    top: DOOR_CY_PCT,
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
      </div>

      {/* Peeking Lower Safe-Deposit Drawer Tops (Foreshadowing Vault Folders Behind the Door — gently recede as vault opens) */}
      <div
        aria-hidden="true"
        className={`hidden xl:block w-full max-w-[1320px] mx-auto px-5 sm:px-8 lg:px-12 pt-1 transition-all duration-700 ease-out ${
          doorSwinging ? "opacity-0 translate-y-6" : "opacity-100 translate-y-0"
        }`}
      >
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
