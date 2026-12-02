import React from "react";
import type { PassLedState } from "./leadPassHelpers";

export interface LeadStatusLedIndicatorProps {
  state: PassLedState;
  idKey: string;
  size?: "slot" | "mobile" | "legend";
  title?: string;
  ariaLabel?: string;
}

const LED_PALETTE: Record<
  Exclude<PassLedState, "off">,
  { core: string; mid: string; edge: string; dim: string }
> = {
  flashing_red: {
    core: "#ff2419",
    mid: "#e60e0e",
    edge: "#a30707",
    dim: "#260707",
  },
  steady_green: {
    core: "#75eb83",
    mid: "#249e40",
    edge: "#0c3d18",
    dim: "#0e2214",
  },
  steady_yellow: {
    core: "#fff566",
    mid: "#f2c618",
    edge: "#9b6f06",
    dim: "#2a1f05",
  },
  blinking_blue: {
    core: "#73d2ff",
    mid: "#1b7fd4",
    edge: "#0a2f5e",
    dim: "#0b1a2d",
  },
};

/**
 * Factory-grade recessed industrial indicator lamp:
 * - Slim machined dark-gunmetal bezel rim with subtle worn metallic edge highlights
 * - Matte recessed diffuser cavity keeping all colored light strictly inside the lens
 * - Fine dark gunmetal wire-mesh screen over the lens that remains visible even when lit
 * - Only the inner colored light layer blinks (slow, even cadence for red & blue; steady
 *   when prefers-reduced-motion is enabled).
 */
export function LeadStatusLedIndicator({
  state,
  idKey,
  size = "slot",
  title,
  ariaLabel,
}: LeadStatusLedIndicatorProps) {
  const safeId = idKey.replace(/[^a-zA-Z0-9_-]/g, "");
  const clipId = `lpd-ind-clip-${safeId}`;
  const rimGradId = `lpd-ind-rim-${safeId}`;
  const glowGradId = `lpd-ind-glow-${safeId}`;
  const meshPatId = `lpd-ind-mesh-${safeId}`;
  const shadowGradId = `lpd-ind-shd-${safeId}`;

  const palette = state === "off" ? null : LED_PALETTE[state];
  const isRedFlash = state === "flashing_red";
  const isLegend = size === "legend";
  const isBlinking = !isLegend && (isRedFlash || state === "blinking_blue");
  const useBrightMesh = isRedFlash || isLegend;

  return (
    <span
      className={`lpd-ind-wrap lpd-ind-size-${size} lpd-ind-state-${state}`}
      title={title}
      role={ariaLabel ? "img" : undefined}
      aria-label={ariaLabel}
    >
      <svg
        className="lpd-ind-svg"
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <defs>
          <clipPath id={clipId}>
            <circle cx="18" cy="18" r="12.2" />
          </clipPath>

          {/* Slim machined dark gunmetal rim with subtle natural edge wear */}
          <linearGradient id={rimGradId} x1="4" y1="3" x2="32" y2="33" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#5a5f66" />
            <stop offset="22%" stopColor="#2e333c" />
            <stop offset="52%" stopColor="#1b2028" />
            <stop offset="78%" stopColor="#3b3e42" />
            <stop offset="100%" stopColor="#14181f" />
          </linearGradient>

          {/* Matte internal diffuser glow — vivid jewel brightness in legend & red alert */}
          {palette && (
            <radialGradient id={glowGradId} cx="50%" cy="50%" r="54%">
              <stop offset="0%" stopColor={palette.core} />
              <stop offset={useBrightMesh ? "64%" : "54%"} stopColor={palette.mid} />
              <stop offset="90%" stopColor={palette.edge} />
              <stop offset="100%" stopColor={palette.dim} />
            </radialGradient>
          )}

          {/* Subtle recessed shadow wall around perimeter of mesh */}
          <radialGradient id={shadowGradId} cx="50%" cy="50%" r="50%">
            <stop offset="68%" stopColor="rgba(0,0,0,0)" />
            <stop offset="90%" stopColor={useBrightMesh ? "rgba(2,4,8,0.24)" : "rgba(2,4,8,0.48)"} />
            <stop offset="100%" stopColor={useBrightMesh ? "rgba(2,4,8,0.56)" : "rgba(2,4,8,0.88)"} />
          </radialGradient>

          {/* Fine dark gunmetal industrial wire mesh (stays visible when lamp is lit) */}
          <pattern
            id={meshPatId}
            width="3.2"
            height="3.2"
            patternUnits="userSpaceOnUse"
          >
            {/* Dark gunmetal wire strands */}
            <path
              d="M 3.2 0 L 0 0 0 3.2"
              fill="none"
              stroke="#0f1319"
              strokeOpacity={useBrightMesh ? 0.46 : 1}
              strokeWidth={useBrightMesh ? "0.84" : "1.22"}
            />
            {/* Faint matte machined wire-crossing micro-highlight */}
            <rect
              x="0"
              y="0"
              width="0.7"
              height="0.7"
              fill={useBrightMesh ? "rgba(184,196,214,0.18)" : "rgba(154,164,178,0.28)"}
            />
          </pattern>
        </defs>

        {/* Deep faceplate mounting recess groove */}
        <circle cx="18" cy="18" r="17.2" fill="#04070d" />
        {/* Faint top faceplate bevel catch */}
        <path
          d="M 4.8 29 A 17 17 0 0 0 31.2 29"
          stroke="rgba(148,168,198,0.14)"
          strokeWidth="0.7"
          fill="none"
        />

        {/* Slim machined gunmetal bezel ring */}
        <circle
          cx="18"
          cy="18"
          r="15.3"
          fill={`url(#${rimGradId})`}
          stroke="#0a0e15"
          strokeWidth="0.9"
        />

        {/* Subtle worn metal rub-marks on edges (natural factory patina, matte) */}
        <path
          d="M 7.6 10.6 A 13.4 13.4 0 0 1 16.5 4.7"
          stroke="rgba(182,174,158,0.42)"
          strokeWidth="1.05"
          strokeLinecap="round"
          fill="none"
        />
        <path
          d="M 27.6 25.8 A 13.4 13.4 0 0 1 22.8 30.2"
          stroke="rgba(164,158,144,0.28)"
          strokeWidth="0.85"
          strokeLinecap="round"
          fill="none"
        />

        {/* Inner recessed dark housing seat */}
        <circle cx="18" cy="18" r="13.2" fill="#080b10" stroke="#020305" strokeWidth="0.8" />

        {/* Recessed matte lens interior (clipped strictly inside rim) */}
        <g clipPath={`url(#${clipId})`}>
          {/* Dark unlit matte diffuser base (always visible underneath when dim/off) */}
          <circle
            cx="18"
            cy="18"
            r="12.2"
            fill={palette ? palette.dim : "#131820"}
          />

          {/* Colored matte LED emitter — ONLY this inner glow layer blinks */}
          {palette && (
            <circle
              cx="18"
              cy="18"
              r="12.2"
              fill={`url(#${glowGradId})`}
              className={
                !isBlinking
                  ? "lpd-ind-emitter-steady"
                  : isRedFlash
                    ? "lpd-ind-emitter-red-blink"
                    : "lpd-ind-emitter-blink"
              }
            />
          )}

          {/* Fine dark gunmetal mesh overlay — always visible over the colored glow */}
          <rect
            x="5.5"
            y="5.5"
            width="25"
            height="25"
            fill={`url(#${meshPatId})`}
          />

          {/* Matte recessed rim shadow keeping light deeply seated inside the bezel */}
          <circle cx="18" cy="18" r="12.2" fill={`url(#${shadowGradId})`} />
        </g>

        {/* Crisp slim inner rim edge framing the mesh */}
        <circle
          cx="18"
          cy="18"
          r="12.35"
          fill="none"
          stroke="rgba(12,16,22,0.92)"
          strokeWidth="0.95"
        />
      </svg>
    </span>
  );
}
