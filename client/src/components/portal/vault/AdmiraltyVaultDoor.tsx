import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  computeProjectedVaultCylinder,
  VAULT_CX,
  VAULT_CY,
  VAULT_HINGE_X,
  VAULT_PERSP,
  VAULT_VB_H,
  VAULT_VB_W,
} from "./vaultDoor3DMath";

export type VaultDoorMode =
  | "locked"
  | "error"
  | "tube"
  | "ring"
  | "retract"
  | "swing"
  | "flicker"
  | "open"
  | "closing"
  | "engage";

const VAULT_ASSET_VER = "v=6";

interface AdmiraltyVaultDoorProps {
  mode: VaultDoorMode;
  errorPulseId?: number;
  socketRef?: React.RefObject<HTMLSpanElement | null>;
  onFrameLoad?: () => void;
}

// Exact 960x962 vault coordinate space shared continuously across EVERY state (locked -> swing -> flicker -> open)
const DOOR_CX_PCT = `${((VAULT_CX / VAULT_VB_W) * 100).toFixed(4)}%`;
const DOOR_CY_PCT = `${((VAULT_CY / VAULT_VB_H) * 100).toFixed(4)}%`;
const HINGE_X_PCT = `${((VAULT_HINGE_X / VAULT_VB_W) * 100).toFixed(4)}%`;
const RING_R = 335.0; // Exact circular machined optical groove passing dead-center through all 8 squares
const SOCK9_X = VAULT_CX - RING_R; // 104.3
const SOCK9_Y = VAULT_CY; // 437.8
// Conduit pipe terminates cleanly 2.5px INSIDE the left lip of the compact double-ribbed brass metal band (x = 67.3..84.3)
const SOCK9_BAND_ENTRY_X = SOCK9_X - 34.5; // 69.8
const SOCK9_BAND_ENTRY_X_PCT = `${((SOCK9_BAND_ENTRY_X / VAULT_VB_W) * 100).toFixed(4)}%`;

// Target smooth 3D open angle in degrees (matches native 57.1 deg raytraced perspective of vault-open-drum-wheel-real.png!)
const OPEN_SWING_TARGET_DEG = 58.0;
const OPEN_SWING_DURATION_MS = 2600;
const CLOSE_SWING_DURATION_MS = 1550;

// 8 square LED lock sockets ordered clockwise starting at 9 o'clock entry socket (180 deg)
const CLOCKWISE_RING_NODES = [180, 225, 270, 315, 0, 45, 90, 135].map((deg, idx) => {
  const rad = (deg * Math.PI) / 180;
  return {
    idx,
    deg,
    x: VAULT_CX + RING_R * Math.cos(rad),
    y: VAULT_CY + RING_R * Math.sin(rad),
    delayMs: Math.round(idx * 375),
    retractDelayMs: Math.round((7 - idx) * 115),
  };
});

// 8 radial stainless-steel locking bolts spaced every 45 deg around center (0 deg = 12 o'clock)
const RADIAL_BOLT_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];

// Volumetric rounded-cross-section 3D single-handle layers (100% derived from vault-lock-wheel.png — ZERO swap!)
// Rounded lathe profile: deep curved underside -> banding-free burnished barrel -> studio core -> bulging domed brass crowns!
const AXLE_PEDESTAL_SLICES = [
  { z: 2.5, shade: 0.56 },
  { z: 5.0, shade: 0.64 },
  { z: 7.5, shade: 0.72 },
  { z: 10.0, shade: 0.80 },
  { z: 12.5, shade: 0.88 },
  { z: 15.0, shade: 0.96 },
  { z: 17.2, shade: 1.0 },
];

const WHEEL_DEEP_BACK_SLICES = [
  { z: 18.0, brightness: 0.64 },
  { z: 19.3, brightness: 0.70 },
  { z: 20.6, brightness: 0.76 },
  { z: 21.9, brightness: 0.82 },
];

const WHEEL_MID_BARREL_SLICES = [
  { z: 23.2, brightness: 0.76 },
  { z: 24.5, brightness: 0.80 },
  { z: 25.8, brightness: 0.84 },
  { z: 27.1, brightness: 0.88 },
  { z: 28.4, brightness: 0.92 },
  { z: 29.7, brightness: 0.96 },
  { z: 31.0, brightness: 1.0 },
];

const WHEEL_CROWN_MID_SLICES = [
  { z: 33.8, brightness: 0.96 },
  { z: 35.0, brightness: 0.99 },
  { z: 36.2, brightness: 1.02 },
  { z: 37.4, brightness: 1.04 },
];

const BOSS_RIM_SLICES = [
  { z: 34.0, brightness: 0.78 },
  { z: 35.1, brightness: 0.83 },
  { z: 36.2, brightness: 0.88 },
  { z: 37.3, brightness: 0.93 },
  { z: 38.4, brightness: 0.97 },
  { z: 39.5, brightness: 1.01 },
];

const WHEEL_CROWN_PEAK_SLICES = [
  { z: 38.6, brightness: 0.99 },
  { z: 39.8, brightness: 1.02 },
  { z: 41.0, brightness: 1.04 },
  { z: 42.2, brightness: 1.06 },
];

// Horizontal brushed-steel conduit pipe stays permanently attached between keypad right brass collar & vault 9 o'clock brass band!

/** Heavy hydraulic bank-vault easing: deliberate weighted acceleration, silky deceleration into rest */
function easeHydraulicVault(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.35
    ? (c / 0.35) * (c / 0.35) * 0.24
    : 0.24 + (1 - Math.pow(1 - (c - 0.35) / 0.65, 2.8)) * 0.76;
}

/**
 * Single Permanent Admiralty Bank Vault Door used continuously across EVERY state:
 *   locked -> error (2x red flash) -> tube -> ring -> retract (left wheel + 8 bolts)
 *   -> swing (smooth 60fps 3D thick extruded cylinder with all original-position bolts — ZERO grow/resize!)
 *   -> flicker (overhead ceiling bulb flickers on) -> open (same vault, zero image swap!)
 */
export function AdmiraltyVaultDoor({
  mode,
  errorPulseId = 0,
  socketRef,
  onFrameLoad,
}: AdmiraltyVaultDoorProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [boxWidth, setBoxWidth] = useState(374);
  const [swingDeg, setSwingDeg] = useState<number>(() =>
    mode === "flicker" || mode === "open" ? OPEN_SWING_TARGET_DEG : 0
  );

  // Measure live CSS pixel width so CSS perspective matches SVG 3D cylinder projection 1:1 at every screen width!
  useLayoutEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const update = () => {
      const w = el.getBoundingClientRect().width;
      if (w > 40) setBoxWidth(w);
    };
    update();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(update) : null;
    ro?.observe(el);
    window.addEventListener("resize", update);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", update);
    };
  }, []);

  // Drive buttery 60fps 3D door opening (0 -> 58 deg) AND mechanical re-lock closing (58 -> 0 deg) — ZERO grow/resize/swap!
  useEffect(() => {
    if (mode === "flicker" || mode === "open") {
      setSwingDeg(OPEN_SWING_TARGET_DEG);
      return;
    }
    if (mode !== "swing" && mode !== "closing") {
      setSwingDeg(0);
      return;
    }

    const isClosingAnim = mode === "closing";
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    if (prefersReduced) {
      setSwingDeg(isClosingAnim ? 0 : OPEN_SWING_TARGET_DEG);
      return;
    }

    const duration = isClosingAnim ? CLOSE_SWING_DURATION_MS : OPEN_SWING_DURATION_MS;
    let rafId = 0;
    const startTs = performance.now();
    const tick = (now: number) => {
      const elapsed = now - startTs;
      const progress = Math.min(1, elapsed / duration);
      const eased = easeHydraulicVault(progress);
      setSwingDeg(isClosingAnim ? OPEN_SWING_TARGET_DEG * (1 - eased) : OPEN_SWING_TARGET_DEG * eased);
      if (progress < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [mode]);

  const ringStarted = mode === "ring" || mode === "retract" || mode === "swing";
  const boltsRetracting =
    mode === "retract" ||
    mode === "swing" ||
    mode === "flicker" ||
    mode === "open" ||
    mode === "closing";
  const isSwinging = mode === "swing";
  const isClosing = mode === "closing";
  const isFlickering = mode === "flicker";
  const isOpenSettled = mode === "open";
  const isDoorOpenOrOpening = isSwinging || isFlickering || isOpenSettled || isClosing;
  const showStandbyLed = isFlickering || isOpenSettled;

  // Exact pixel-scaled CSS perspective matching VAULT_PERSP (5200) in 960x962 SVG coordinate space
  const cssScale = boxWidth / VAULT_VB_W;
  const cssPerspectivePx = VAULT_PERSP * cssScale;

  // Exact 3D cylindrical steel door at green-line radius (R=254.5) + 5 retracted stainless bolt nubs!
  const cylinder3D = useMemo(() => computeProjectedVaultCylinder(swingDeg), [swingDeg]);
  // Flat 2D front-plane bolt nubs smoothly hand off to 3D cylindrical side-wall bolt nubs as door opens (0 deg -> 11 deg)
  const flatBoltsOpacity = swingDeg <= 0.5 ? 1 : Math.max(0, 1 - swingDeg / 11);
  // Smooth directional shadow offset cast onto the brushed-navy door face behind the proud 3D wheel
  const wheelShadowShiftX = (swingDeg / OPEN_SWING_TARGET_DEG) * 19 * cssScale;
  const wheelShadowShiftY = (3 + (swingDeg / OPEN_SWING_TARGET_DEG) * 7) * cssScale;
  // Smoothly ramp front-crown relief opacity from 0 -> 1 over the first 10 deg so 0 deg locked stays 100% untouched
  const wheelCrownOpacity = Math.min(1, swingDeg / 10);

  return (
    <div
      ref={rootRef}
      className="relative w-full aspect-[960/962] overflow-visible"
      data-testid="vault-lock-door-visual"
      data-vault-door-mode={mode}
      data-door-swinging={isSwinging ? "true" : "false"}
      data-swing-deg={swingDeg.toFixed(1)}
    >
      {/* Subtle crimson pulse behind door ONLY on bad code entry (zero cyan wash tinting the steel vault collar!) */}
      {mode === "error" && (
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

      {/* Layer 0A (z-9): Dark Unlit Vault Chamber Shelves (framed cleanly behind the stationary R=253px doorway opening!) */}
      <img
        src={`/assets/vault/vault-lock-chamber-dark.png?${VAULT_ASSET_VER}`}
        alt=""
        aria-hidden="true"
        draggable={false}
        className="pointer-events-none absolute z-[9] -translate-x-1/2 -translate-y-1/2 object-contain"
        style={{
          left: DOOR_CX_PCT,
          top: DOOR_CY_PCT,
          width: "63.2%",
          height: "63.07%",
          opacity: isDoorOpenOrOpening ? 1 : 0,
        }}
      />

      {/* Layer 0B (z-10): Golden-Lit Vault Chamber Shelves + Recessed Ceiling Light (flickers on once door is open!) */}
      <img
        src={`/assets/vault/vault-lock-chamber-lit.png?${VAULT_ASSET_VER}`}
        alt=""
        aria-hidden="true"
        data-testid="vault-open-interior-lit"
        draggable={false}
        className={`pointer-events-none absolute z-[10] -translate-x-1/2 -translate-y-1/2 object-contain transition-opacity duration-200 ${
          isFlickering ? "adm-vault-interior-light-flicker" : ""
        }`}
        style={{
          left: DOOR_CX_PCT,
          top: DOOR_CY_PCT,
          width: "63.2%",
          height: "63.07%",
          opacity: isOpenSettled ? 1 : isFlickering ? undefined : 0,
        }}
      />

      {/* Layer 0C (z-11): Warm Incandescent Overhead Ceiling Bulb Flare synchronized with light flicker-on */}
      {(isFlickering || isOpenSettled) && (
        <span
          aria-hidden="true"
          data-testid="vault-open-ceiling-flare"
          className={`pointer-events-none absolute z-[11] block ${
            isFlickering ? "adm-vault-ceiling-bulb-flare" : "adm-vault-ceiling-bulb-steady"
          }`}
          style={{
            left: "43.38%",
            top: "21.49%",
          }}
        />
      )}

      {/* Layer 1 (z-12): Stationary Outer Ring Frame + Solid Brushed-Steel 8-Slot Lock Collar + Heavy Right Hinge */}
      <img
        src={`/assets/vault/vault-lock-frame-stationary.png?${VAULT_ASSET_VER}`}
        alt="Waypoint Document Vault Door"
        draggable={false}
        onLoad={onFrameLoad}
        className="relative z-[12] w-full h-full object-contain pointer-events-none drop-shadow-[0_24px_42px_rgba(0,2,10,0.88)]"
      />

      {/* Layer 2B (z-18): Circular Optical Ring Beam + 7 Perimeter Dark-Navy Beveled Squares + Ring LEDs */}
      <svg
        aria-hidden="true"
        viewBox={`0 0 ${VAULT_VB_W} ${VAULT_VB_H}`}
        className="pointer-events-none absolute inset-0 z-[18] w-full h-full overflow-visible"
      >
        <defs>
          <filter
            id="vault-ring-glow"
            filterUnits="userSpaceOnUse"
            x="-40"
            y="-40"
            width={VAULT_VB_W + 80}
            height={VAULT_VB_H + 80}
          >
            <feGaussianBlur stdDeviation="8" result="bLg" />
            <feGaussianBlur stdDeviation="3" result="bSm" />
            <feMerge>
              <feMergeNode in="bLg" />
              <feMergeNode in="bSm" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter
            id="vault-node-glow"
            filterUnits="userSpaceOnUse"
            x="-40"
            y="-40"
            width={VAULT_VB_W + 80}
            height={VAULT_VB_H + 80}
          >
            <feGaussianBlur stdDeviation="7" result="nLg" />
            <feGaussianBlur stdDeviation="2.5" result="nSm" />
            <feMerge>
              <feMergeNode in="nLg" />
              <feMergeNode in="nSm" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <linearGradient id="vault-socket-navy-frame" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#2E476A" />
            <stop offset="38%" stopColor="#1C314E" />
            <stop offset="76%" stopColor="#122238" />
            <stop offset="100%" stopColor="#0A1525" />
          </linearGradient>
        </defs>

        {/* Progressive 360-degree clockwise optical beam engaging around groove -> crisp reverse retract on swing! */}
        {ringStarted && (
          <g>
            <g transform={`rotate(180 ${VAULT_CX} ${VAULT_CY})`}>
              <circle
                cx={VAULT_CX}
                cy={VAULT_CY}
                r={RING_R}
                pathLength={100}
                fill="none"
                stroke="#1FB8FF"
                strokeWidth="8.5"
                strokeLinecap="round"
                opacity="0.62"
                filter="url(#vault-ring-glow)"
                className={isSwinging ? "adm-vault-ring-retract" : "adm-vault-ring-trace"}
              />
              <circle
                cx={VAULT_CX}
                cy={VAULT_CY}
                r={RING_R}
                pathLength={100}
                fill="none"
                stroke="#58EBFF"
                strokeWidth="3.8"
                strokeLinecap="round"
                filter="url(#vault-ring-glow)"
                className={isSwinging ? "adm-vault-ring-retract" : "adm-vault-ring-trace"}
              />
              <circle
                cx={VAULT_CX}
                cy={VAULT_CY}
                r={RING_R}
                pathLength={100}
                fill="none"
                stroke="#ECFEFF"
                strokeWidth="1.6"
                strokeLinecap="round"
                className={isSwinging ? "adm-vault-ring-retract" : "adm-vault-ring-trace"}
              />
              {!isSwinging && (
                <circle
                  cx={VAULT_CX}
                  cy={VAULT_CY}
                  r={RING_R}
                  pathLength={100}
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth="5.4"
                  strokeLinecap="round"
                  filter="url(#vault-ring-glow)"
                  className="adm-vault-ring-comet"
                />
              )}
            </g>

            {boltsRetracting && !isSwinging && (
              <circle
                cx={VAULT_CX}
                cy={VAULT_CY}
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

        {/* Always-visible 7 Admiralty Dark-Navy Beveled Square Lock Sockets centered 100% on their pins */}
        {CLOCKWISE_RING_NODES.filter((node) => node.deg !== 180).map((node) => (
          <g key={`housing-${node.idx}`} transform={`translate(${node.x} ${node.y}) rotate(${node.deg})`}>
            <rect x="-20" y="-20" width="40" height="40" rx="3.8" fill="rgba(1, 5, 14, 0.72)" />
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

        {/* Bad-code alert on the 7 outer squares */}
        {mode === "error" && (
          <g key={`error-outer-${errorPulseId}`} className="adm-vault-node-error-flash">
            {CLOCKWISE_RING_NODES.filter((n) => n.deg !== 180).map((node) => (
              <g key={`err-${node.idx}`} transform={`translate(${node.x} ${node.y}) rotate(${node.deg})`}>
                <rect x="-12" y="-12" width="24" height="24" rx="2.4" fill="#FF2438" filter="url(#vault-node-glow)" />
                <rect x="-7.2" y="-7.2" width="14.4" height="14.4" rx="1.8" fill="#FFD8DC" />
              </g>
            ))}
          </g>
        )}

        {/* 7 Outer Glowing Cyan Square LEDs — ignite clockwise on engage, extinguish cleanly counterclockwise on retract */}
        {ringStarted &&
          CLOCKWISE_RING_NODES.filter((n) => n.deg !== 180).map((node) => (
            <g key={node.idx} transform={`translate(${node.x} ${node.y}) rotate(${node.deg})`}>
              <g
                className={isSwinging ? "adm-vault-node-extinguish" : "adm-vault-node-lit"}
                style={{ animationDelay: `${isSwinging ? node.retractDelayMs : node.delayMs}ms` }}
              >
                <rect x="-12" y="-12" width="24" height="24" rx="2.4" fill="#36D8FF" filter="url(#vault-node-glow)" />
                <rect x="-7.2" y="-7.2" width="14.4" height="14.4" rx="1.8" fill="#E6FDFF" />
              </g>
            </g>
          ))}
      </svg>

      {/* Layer 2C (z-26): 9 O'Clock Compact Machined Double-Ribbed Brass Metal Band + Beveled Steel Square Socket
          Strictly ABOVE both conduit SVGs (z-14 / z-16) so the pipe enters cleanly BEHIND the brass band with ZERO overlap! */}
      <svg
        aria-hidden="true"
        viewBox={`0 0 ${VAULT_VB_W} ${VAULT_VB_H}`}
        className="pointer-events-none absolute inset-0 z-[26] w-full h-full overflow-visible"
      >
        <defs>
          <filter
            id="vault-node9-glow"
            filterUnits="userSpaceOnUse"
            x="-40"
            y="-40"
            width={VAULT_VB_W + 80}
            height={VAULT_VB_H + 80}
          >
            <feGaussianBlur stdDeviation="7" result="nLg" />
            <feGaussianBlur stdDeviation="2.5" result="nSm" />
            <feMerge>
              <feMergeNode in="nLg" />
              <feMergeNode in="nSm" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          {/* Rich vertical lathe-turned brushed antique-brass cylindrical sheen matching reference Pic 2 */}
          <linearGradient id="vault-metal-band-brass" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#5C3B10" />
            <stop offset="14%" stopColor="#B88837" />
            <stop offset="30%" stopColor="#FFF0B2" />
            <stop offset="44%" stopColor="#E6B95E" />
            <stop offset="68%" stopColor="#8E5F1C" />
            <stop offset="86%" stopColor="#4A2E0A" />
            <stop offset="100%" stopColor="#221304" />
          </linearGradient>
          <linearGradient id="vault-socket-steel-frame" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#C4CCD6" />
            <stop offset="20%" stopColor="#8A93A0" />
            <stop offset="66%" stopColor="#5D6774" />
            <stop offset="100%" stopColor="#3B434E" />
          </linearGradient>
        </defs>

        <g data-testid="vault-9oclock-connection">
          {/* Grounding shadow directly behind the brass band + steel square housing */}
          <rect
            x={SOCK9_X - 38}
            y={SOCK9_Y - 19}
            width="60"
            height="42"
            rx="4"
            fill="rgba(0, 4, 12, 0.52)"
          />

          {/* Compact Double-Ribbed Machined Antique-Brass Metal Band seated flush against left edge of steel square */}
          {/* Left curved brass compression rib */}
          <rect
            x={SOCK9_X - 37}
            y={SOCK9_Y - 17}
            width="9.2"
            height="34"
            rx="2.6"
            fill="url(#vault-metal-band-brass)"
            stroke="#2B1906"
            strokeWidth="1.2"
          />
          {/* Right curved brass compression rib flush into left steel square wall */}
          <rect
            x={SOCK9_X - 28.4}
            y={SOCK9_Y - 17}
            width="9.2"
            height="34"
            rx="1.8"
            fill="url(#vault-metal-band-brass)"
            stroke="#2B1906"
            strokeWidth="1.2"
          />
          {/* Deep central lathe groove between the two brass ribs + crisp bright chamfer catch */}
          <line
            x1={SOCK9_X - 28.1}
            y1={SOCK9_Y - 16}
            x2={SOCK9_X - 28.1}
            y2={SOCK9_Y + 16}
            stroke="rgba(28, 15, 3, 0.82)"
            strokeWidth="1.6"
          />
          <line
            x1={SOCK9_X - 26.7}
            y1={SOCK9_Y - 15.5}
            x2={SOCK9_X - 26.7}
            y2={SOCK9_Y + 15.5}
            stroke="rgba(255, 245, 200, 0.45)"
            strokeWidth="0.9"
          />
          <line
            x1={SOCK9_X - 35.1}
            y1={SOCK9_Y - 15.2}
            x2={SOCK9_X - 35.1}
            y2={SOCK9_Y + 15.2}
            stroke="rgba(255, 246, 208, 0.42)"
            strokeWidth="0.95"
          />

          {/* Beveled Brushed-Steel 9 O'Clock Square Socket Housing */}
          <rect
            x={SOCK9_X - 20}
            y={SOCK9_Y - 20}
            width="40"
            height="40"
            rx="3.0"
            fill="url(#vault-socket-steel-frame)"
            stroke="#1A222E"
            strokeWidth="1.4"
          />
          {/* Crisp bright metallic top & inner bevel highlight */}
          <line
            x1={SOCK9_X - 18.2}
            y1={SOCK9_Y - 18.6}
            x2={SOCK9_X + 18.2}
            y2={SOCK9_Y - 18.6}
            stroke="rgba(238, 244, 250, 0.78)"
            strokeWidth="1.4"
          />
          {/* Dark recessed square optical interior cavity */}
          <rect
            x={SOCK9_X - 13}
            y={SOCK9_Y - 13}
            width="26"
            height="26"
            rx="1.6"
            fill="#06101E"
            stroke="#1D2736"
            strokeWidth="1.2"
          />
          <path
            d={`M ${SOCK9_X - 12} ${SOCK9_Y + 12} L ${SOCK9_X - 12} ${SOCK9_Y - 12} L ${SOCK9_X + 12} ${SOCK9_Y - 12}`}
            fill="none"
            stroke="rgba(0, 2, 8, 0.85)"
            strokeWidth="2.2"
          />
        </g>

        {/* 9 O'Clock Bad-code 2x red flash (completes all 8 squares!) */}
        {mode === "error" && (
          <g
            key={`error-9oc-${errorPulseId}`}
            data-testid="vault-error-squares-flash"
            className="adm-vault-node-error-flash"
          >
            <g transform={`translate(${SOCK9_X} ${SOCK9_Y})`}>
              <rect x="-12" y="-12" width="24" height="24" rx="2.4" fill="#FF2438" filter="url(#vault-node9-glow)" />
              <rect x="-7.2" y="-7.2" width="14.4" height="14.4" rx="1.8" fill="#FFD8DC" />
            </g>
          </g>
        )}

        {/* 9 O'Clock Cyan Unlock Charge LED */}
        {ringStarted && (
          <g
            transform={`translate(${SOCK9_X} ${SOCK9_Y})`}
            className="transition-opacity duration-1000"
            style={{ opacity: isSwinging ? 0.28 : 1 }}
          >
            <g className="adm-vault-node-lit">
              <rect x="-12" y="-12" width="24" height="24" rx="2.4" fill="#36D8FF" filter="url(#vault-node9-glow)" />
              <rect x="-7.2" y="-7.2" width="14.4" height="14.4" rx="1.8" fill="#E6FDFF" />
            </g>
          </g>
        )}
      </svg>

      {/* Very Dim Gently Pulsing Frosted Fresnel Cyan Standby Lens inside the 9 O'Clock Square Cavity while Unlocked */}
      {showStandbyLed && (
        <span
          aria-hidden="true"
          data-testid="vault-open-standby-led"
          className="adm-vault-open-standby-led pointer-events-none absolute z-[27] block"
          style={{
            left: `${((SOCK9_X - 12.2) / VAULT_VB_W) * 100}%`,
            top: `${((SOCK9_Y - 12.2) / VAULT_VB_H) * 100}%`,
            width: `${(24.4 / VAULT_VB_W) * 100}%`,
            height: `${(24.4 / VAULT_VB_H) * 100}%`,
          }}
        />
      )}

      {/* Exact 9 O'Clock Brass Metal Band Entry Anchor Point for Locked-State Keypad Conduit Tube */}
      <span
        ref={socketRef}
        aria-hidden="true"
        className="pointer-events-none absolute z-20 w-2 h-2 -translate-x-1/2 -translate-y-1/2 rounded-[2px]"
        style={{ left: SOCK9_BAND_ENTRY_X_PCT, top: DOOR_CY_PCT }}
      />

      {/* Layer 3A (z-23): Live 60fps 3D Extruded Cylindrical Steel Side Wall + Hinge Link Arms + All Original-Position Stainless Bolt Caps! */}
      {swingDeg > 0.35 && (
        <svg
          aria-hidden="true"
          data-testid="vault-3d-cylinder-rim"
          viewBox={`0 0 ${VAULT_VB_W} ${VAULT_VB_H}`}
          className="pointer-events-none absolute inset-0 z-[23] w-full h-full overflow-visible"
        >
          <defs>
            <filter id="vault-3d-door-shadow-blur" filterUnits="userSpaceOnUse" x="0" y="0" width={VAULT_VB_W} height={VAULT_VB_H}>
              <feGaussianBlur stdDeviation="7" />
            </filter>
            {/* Cylindrical brushed-navy steel side-wall metallic gradient (top highlight -> deep navy belly -> shadowed underside) */}
            <linearGradient id="vault-3d-rim-steel" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#5F7896" />
              <stop offset="14%" stopColor="#354F70" />
              <stop offset="34%" stopColor="#203652" />
              <stop offset="56%" stopColor="#142740" />
              <stop offset="80%" stopColor="#0D1C31" />
              <stop offset="100%" stopColor="#060F1D" />
            </linearGradient>
            {/* Deep recessed cylindrical steel bore throat interior gradient */}
            <linearGradient id="vault-3d-bore-cavity" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#02050B" />
              <stop offset="55%" stopColor="#060E1A" />
              <stop offset="100%" stopColor="#17273C" />
            </linearGradient>
            <linearGradient id="vault-3d-hinge-arm" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#3B5474" />
              <stop offset="50%" stopColor="#1A2E48" />
              <stop offset="100%" stopColor="#0B1626" />
            </linearGradient>
            {/* Per-bolt bore clip paths so each sunken stainless bolt face sits strictly INSIDE its recessed metal ring! */}
            {cylinder3D.bolts.map((bolt) => (
              <clipPath key={`bore-clip-${bolt.deg}`} id={`vault-bolt-bore-clip-${bolt.deg}`}>
                <ellipse
                  cx={bolt.ring.x}
                  cy={bolt.ring.y}
                  rx={bolt.boreRx}
                  ry={bolt.boreRy}
                  transform={`rotate(${bolt.tiltDeg.toFixed(1)} ${bolt.ring.x.toFixed(1)} ${bolt.ring.y.toFixed(1)})`}
                />
              </clipPath>
            ))}
          </defs>

          {/* Soft diffused ambient shadow thrown into the doorway chamber by the thick swinging steel slab */}
          <path
            d={cylinder3D.doorwayShadowPath}
            fill="rgba(0, 3, 10, 0.56)"
            filter="url(#vault-3d-door-shadow-blur)"
          />

          {/* Heavy machined steel crane-hinge arms connecting swinging R=254.5 door solidly to stationary right hinge barrel */}
          <g opacity={Math.min(1, swingDeg / 14)}>
            {cylinder3D.hingeArmPaths.map((d, i) => (
              <g key={`arm-${i}`}>
                <path d={d} fill="url(#vault-3d-hinge-arm)" stroke="#081220" strokeWidth="2.2" />
                <path
                  d={cylinder3D.hingeArmHighlightPaths[i]}
                  fill="none"
                  stroke="rgba(164, 198, 236, 0.38)"
                  strokeWidth="2.0"
                  strokeLinecap="round"
                />
              </g>
            ))}
          </g>

          {/* Solid Thick Brushed-Navy Cylindrical Door Side Wall */}
          <path d={cylinder3D.sideWallPath} fill="url(#vault-3d-rim-steel)" stroke="#081322" strokeWidth="2.4" />
          {/* Crisp machined steel front-edge bevel highlight + mid-wall groove + dark rear rim */}
          <path d={cylinder3D.frontChamferPath} fill="none" stroke="rgba(164, 196, 232, 0.56)" strokeWidth="3.2" strokeLinecap="round" />
          <path d={cylinder3D.midGroovePath} fill="none" stroke="rgba(5, 13, 25, 0.62)" strokeWidth="2.2" />
          <path d={cylinder3D.rearRimPath} fill="none" stroke="rgba(2, 7, 15, 0.88)" strokeWidth="2.6" />

          {/* Original-Position Brushed-Stainless Locking Bolts Sunken Inside Machined Beveled Metal Bore Rings! */}
          {cylinder3D.bolts.map((bolt) => {
            const ringW = (bolt.ringRx * 2) / 0.96;
            const ringH = (bolt.ringRy * 2) / 0.96;
            const boltW = (bolt.boreRx * 2) / 0.96;
            const boltH = (bolt.boreRy * 2) / 0.96;
            return (
              <g key={`rim-bolt-${bolt.deg}`} opacity={bolt.alpha}>
                {/* 1. Deep Recessed Cylindrical Steel Bore Cavity */}
                <ellipse
                  cx={bolt.ring.x}
                  cy={bolt.ring.y}
                  rx={bolt.boreRx * 1.03}
                  ry={bolt.boreRy * 1.03}
                  transform={`rotate(${bolt.tiltDeg.toFixed(1)} ${bolt.ring.x.toFixed(1)} ${bolt.ring.y.toFixed(1)})`}
                  fill="url(#vault-3d-bore-cavity)"
                />
                {/* 2. Physically Sunken Lathe-Turned Brushed-Stainless Steel Bolt End-Face (clipped inside bore!) */}
                <g clipPath={`url(#vault-bolt-bore-clip-${bolt.deg})`}>
                  <image
                    href={`/assets/vault/vault-bolt-steel-face.png?${VAULT_ASSET_VER}`}
                    x={bolt.sunkenBolt.x - boltW * 0.5}
                    y={bolt.sunkenBolt.y - boltH * 0.5}
                    width={boltW}
                    height={boltH}
                    preserveAspectRatio="none"
                    transform={`rotate(${bolt.tiltDeg.toFixed(1)} ${bolt.sunkenBolt.x.toFixed(1)} ${bolt.sunkenBolt.y.toFixed(1)})`}
                  />
                </g>
                {/* 3. Flush Beveled Machined Metal Bore Collar Ring + Inward Recess Shadow overhanging the sunken bolt! */}
                <image
                  href={`/assets/vault/vault-bolt-collar-ring.png?${VAULT_ASSET_VER}`}
                  x={bolt.ring.x - ringW * 0.5}
                  y={bolt.ring.y - ringH * 0.5}
                  width={ringW}
                  height={ringH}
                  preserveAspectRatio="none"
                  transform={`rotate(${bolt.tiltDeg.toFixed(1)} ${bolt.ring.x.toFixed(1)} ${bolt.ring.y.toFixed(1)})`}
                />
              </g>
            );
          })}
        </svg>
      )}

      {/* Layer 3B (z-24): Single Permanent Green-Line Door Face + 8 Live Bolts + Volumetric 3D Extruded Single Handle!
          NOTE: NO CSS `filter` on any preserve-3d ancestor so Chrome preserves true hardware 3D depth from 0 deg <-> 58 deg! */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[24]"
        style={{
          perspective: `${cssPerspectivePx.toFixed(1)}px`,
          perspectiveOrigin: `50% ${DOOR_CY_PCT}`,
        }}
      >
        <div
          data-testid="vault-door-leaf-swing"
          className="pointer-events-none absolute inset-0"
          style={{
            transformOrigin: `${HINGE_X_PCT} ${DOOR_CY_PCT}`,
            transformStyle: "preserve-3d",
            transform: `rotateY(${swingDeg.toFixed(2)}deg)`,
          }}
        >
          {/* 8 Live Sliding Stainless-Steel Locking Bolts extending across the 8 stationary frame lock slots when locked,
              retracting cleanly to sleek stainless nubs at the R=254.5 green line, then handing off seamlessly to 3D rim bolts! */}
          <div
            data-testid="vault-locking-bolts"
            data-retracted={boltsRetracting ? "true" : "false"}
            className="pointer-events-none absolute inset-0"
            style={{ opacity: flatBoltsOpacity }}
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

          {/* 1. Permanent Green-Line Circular Brushed-Navy Steel Door Slab (R = 254.5px, z = 0, NEVER fades or swaps!) */}
          <img
            src={`/assets/vault/vault-lock-drum-cap.png?${VAULT_ASSET_VER}`}
            alt=""
            draggable={false}
            className="pointer-events-none absolute object-contain"
            style={{
              left: DOOR_CX_PCT,
              top: DOOR_CY_PCT,
              width: "53.75%",
              height: "53.64%",
              transform: "translate(-50%, -50%)",
            }}
          />

          {/* 2. True Grounded Cast Shadow of the Raised 6-Spoke Handle Projected onto the Brushed-Navy Door Face (z = 1.2) */}
          <div
            className="pointer-events-none absolute"
            style={{
              left: DOOR_CX_PCT,
              top: DOOR_CY_PCT,
              width: "50.91%",
              aspectRatio: "1 / 1",
              transform: `translate(-50%, -50%) translate3d(${wheelShadowShiftX.toFixed(2)}px, ${wheelShadowShiftY.toFixed(2)}px, ${(1.2 * cssScale).toFixed(2)}px)`,
            }}
          >
            <img
              src="/assets/vault/vault-lock-wheel.png"
              alt=""
              draggable={false}
              className={`w-full h-full object-contain adm-vault-wheel-shadow ${
                boltsRetracting ? "adm-vault-wheel-spinning" : ""
              }`}
              style={{
                opacity: 0.56 + (swingDeg / OPEN_SWING_TARGET_DEG) * 0.24,
              }}
            />
          </div>

          {/* 3. Solid 3D Machined Brushed-Steel Central Axle Column connecting Door Face (z = 0) solidly to Wheel Hub (z = 18)! */}
          {swingDeg > 0.35 &&
            AXLE_PEDESTAL_SLICES.map((slice) => (
              <div
                key={`axle-${slice.z}`}
                className="pointer-events-none absolute rounded-full"
                style={{
                  left: DOOR_CX_PCT,
                  top: DOOR_CY_PCT,
                  width: "23.2%",
                  aspectRatio: "1 / 1",
                  transform: `translate(-50%, -50%) translateZ(${(slice.z * cssScale).toFixed(2)}px)`,
                  background:
                    "radial-gradient(circle at 32% 28%, #324A6B 0%, #192C46 52%, #0A1526 100%)",
                  border: "1px solid rgba(5, 11, 22, 0.92)",
                  filter: `brightness(${slice.shade.toFixed(2)})`,
                }}
              />
            ))}

          {/* 4. ONE SINGLE PERMANENT 3D VOLUMETRIC 6-SPOKE ANTIQUE-BRASS HANDLE (`vault-lock-wheel.png`)
              Spins in 100% locked unison with its solid extruded brass/gunmetal thickness + raised 3D gold boss cap!
              ZERO image swap, ZERO crossfade, ZERO glitch across locked -> retract -> swing -> open -> closing -> engage! */}
          <div
            data-testid="vault-single-3d-wheel"
            className="pointer-events-none absolute"
            style={{
              left: DOOR_CX_PCT,
              top: DOOR_CY_PCT,
              width: "50.91%",
              aspectRatio: "1 / 1",
              transform: "translate(-50%, -50%)",
              transformStyle: "preserve-3d",
            }}
          >
            <div
              className={`relative w-full h-full adm-vault-wheel-rotator ${
                boltsRetracting ? "adm-vault-wheel-spinning" : ""
              }`}
              style={{ transformStyle: "preserve-3d" }}
            >
              {/* 4A. Smooth Rounded Back Underside of All 6 Spokes & Flared Brass Grips (z = 18.0..21.9) */}
              {swingDeg > 0.35 &&
                WHEEL_DEEP_BACK_SLICES.map((slice) => (
                  <img
                    key={`wheel-back-${slice.z}`}
                    src={`/assets/vault/vault-wheel-barrel-deep.png?${VAULT_ASSET_VER}`}
                    alt=""
                    draggable={false}
                    className="pointer-events-none absolute inset-0 w-full h-full object-contain"
                    style={{
                      transform: `translateZ(${(slice.z * cssScale).toFixed(2)}px)`,
                      filter: `brightness(${slice.brightness.toFixed(2)}) saturate(1.12)`,
                    }}
                  />
                ))}

              {/* 4B. Silky Banding-Free Burnished-Bronze & Gunmetal Cylindrical Mid-Barrel (z = 23.2..31.0) */}
              {swingDeg > 0.35 &&
                WHEEL_MID_BARREL_SLICES.map((slice) => (
                  <img
                    key={`wheel-mid-${slice.z}`}
                    src={`/assets/vault/vault-wheel-barrel-mid.png?${VAULT_ASSET_VER}`}
                    alt=""
                    draggable={false}
                    className="pointer-events-none absolute inset-0 w-full h-full object-contain"
                    style={{
                      transform: `translateZ(${(slice.z * cssScale).toFixed(2)}px)`,
                      filter: `brightness(${slice.brightness.toFixed(2)}) saturate(1.14)`,
                    }}
                  />
                ))}

              {/* 4C. Primary Original Studio-Lit Face of the Permanent 6-Spoke Handle (z = 32.4, NEVER fades or swaps!) */}
              <img
                src="/assets/vault/vault-lock-wheel.png"
                alt=""
                draggable={false}
                className="pointer-events-none absolute inset-0 w-full h-full object-contain"
                style={{
                  transform: `translateZ(${(32.4 * cssScale).toFixed(2)}px)`,
                }}
              />

              {/* 4D. Silky Banding-Free Cylindrical Brass Boss Rim (z = 34.0..39.5, zero coin-stack serration!) */}
              {swingDeg > 0.35 &&
                BOSS_RIM_SLICES.map((slice) => (
                  <img
                    key={`boss-rim-${slice.z}`}
                    src={`/assets/vault/vault-wheel-barrel-mid.png?${VAULT_ASSET_VER}`}
                    alt=""
                    draggable={false}
                    className="pointer-events-none absolute inset-0 w-full h-full object-contain"
                    style={{
                      transform: `translateZ(${(slice.z * cssScale).toFixed(2)}px)`,
                      clipPath: "circle(19.2% at 50% 50%)",
                      filter: `brightness(${slice.brightness.toFixed(2)}) saturate(1.18)`,
                      opacity: wheelCrownOpacity,
                    }}
                  />
                ))}

              {/* 4E. Rounded Upper Front Barrel Contour pulling all 6 spokes & flared grips proudly forward (z = 33.8..37.4) */}
              {swingDeg > 0.35 &&
                WHEEL_CROWN_MID_SLICES.map((slice) => (
                  <img
                    key={`crown-mid-${slice.z}`}
                    src={`/assets/vault/vault-wheel-crown-mid.png?${VAULT_ASSET_VER}`}
                    alt=""
                    draggable={false}
                    className="pointer-events-none absolute inset-0 w-full h-full object-contain"
                    style={{
                      transform: `translateZ(${(slice.z * cssScale).toFixed(2)}px)`,
                      filter: `brightness(${slice.brightness.toFixed(2)})`,
                      opacity: wheelCrownOpacity,
                    }}
                  />
                ))}

              {/* 4F. Proud Bulging Domed Antique-Brass Handle Tips & Studio Radial-Brushed Gold Medallion (z = 38.6..42.2) */}
              {swingDeg > 0.35 &&
                WHEEL_CROWN_PEAK_SLICES.map((slice) => (
                  <img
                    key={`crown-peak-${slice.z}`}
                    src={`/assets/vault/vault-wheel-crown-peak.png?${VAULT_ASSET_VER}`}
                    alt=""
                    draggable={false}
                    className="pointer-events-none absolute inset-0 w-full h-full object-contain"
                    style={{
                      transform: `translateZ(${(slice.z * cssScale).toFixed(2)}px)`,
                      filter: `brightness(${slice.brightness.toFixed(2)})`,
                      opacity: wheelCrownOpacity,
                    }}
                  />
                ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
