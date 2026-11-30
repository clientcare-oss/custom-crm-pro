import React, { useEffect, useRef } from "react";

interface SteamRibbonSpec {
  baseX: number; // Normalized 0..1 origin across mug opening
  driftX: number; // Subtle rightward draft as vapor rises
  amp1: number; // Primary S-curve amplitude
  freq1: number; // Primary spatial frequency
  speed1: number; // Upward wave travel speed (slow & calm)
  amp2: number; // Secondary organic curl amplitude
  freq2: number;
  speed2: number;
  phase: number;
  breathSpeed: number;
  breathPhase: number;
  minWidth: number;
  maxWidth: number;
  peakAlpha: number;
  maxHeight: number; // 0..1 portion of canvas height this ribbon reaches
}

const CANVAS_W = 148;
const CANVAS_H = 196;
const SEGMENTS = 26;

// 4 delicate, staggered ribbons tuned to rise gently out of the coffee mug
// and drift subtly up-right toward the lighthouse ocean window without glare.
const STEAM_RIBBONS: SteamRibbonSpec[] = [
  {
    baseX: 0.41,
    driftX: 0.16,
    amp1: 0.068,
    freq1: 6.2,
    speed1: 0.92,
    amp2: 0.026,
    freq2: 11.4,
    speed2: 1.48,
    phase: 0.3,
    breathSpeed: 0.42,
    breathPhase: 0.0,
    minWidth: 4.5,
    maxWidth: 19,
    peakAlpha: 0.18,
    maxHeight: 0.88,
  },
  {
    baseX: 0.49,
    driftX: 0.21,
    amp1: 0.075,
    freq1: 5.4,
    speed1: 0.78,
    amp2: 0.032,
    freq2: 10.2,
    speed2: 1.26,
    phase: 2.25,
    breathSpeed: 0.36,
    breathPhase: 1.9,
    minWidth: 5.5,
    maxWidth: 24,
    peakAlpha: 0.16,
    maxHeight: 0.95,
  },
  {
    baseX: 0.56,
    driftX: 0.13,
    amp1: 0.055,
    freq1: 7.1,
    speed1: 1.05,
    amp2: 0.022,
    freq2: 13.0,
    speed2: 1.65,
    phase: 4.1,
    breathSpeed: 0.5,
    breathPhase: 3.4,
    minWidth: 3.8,
    maxWidth: 16,
    peakAlpha: 0.14,
    maxHeight: 0.76,
  },
  {
    baseX: 0.46,
    driftX: 0.24,
    amp1: 0.082,
    freq1: 4.6,
    speed1: 0.64,
    amp2: 0.028,
    freq2: 8.8,
    speed2: 1.08,
    phase: 5.3,
    breathSpeed: 0.31,
    breathPhase: 4.8,
    minWidth: 7.0,
    maxWidth: 30,
    peakAlpha: 0.095,
    maxHeight: 0.98,
  },
];

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function drawSteamFrame(ctx: CanvasRenderingContext2D, tSec: number) {
  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  for (const r of STEAM_RIBBONS) {
    // Slow organic waxing/waning breath so wisps feel genuinely alive
    const breath = 0.72 + 0.28 * Math.sin(tSec * r.breathSpeed + r.breathPhase);

    // Precompute flowing spine points from the coffee surface (u=0) upward (u=1)
    const pts: Array<{ x: number; y: number; u: number }> = [];
    for (let i = 0; i <= SEGMENTS; i++) {
      const u = i / SEGMENTS;
      const spread = smoothstep(0.0, 0.72, u);
      const wave1 = Math.sin(u * r.freq1 - tSec * r.speed1 + r.phase) * r.amp1 * spread;
      const wave2 = Math.sin(u * r.freq2 - tSec * r.speed2 + r.phase * 1.7) * r.amp2 * spread;
      const nx = r.baseX + r.driftX * Math.pow(u, 1.35) + wave1 + wave2;
      const ny = 0.96 - u * r.maxHeight * 0.92;
      pts.push({ x: nx * CANVAS_W, y: ny * CANVAS_H, u });
    }

    // Draw smooth overlapping vapor segments with continuous width + alpha + warm-to-cool tint
    for (let i = 0; i < SEGMENTS; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const uMid = (p0.u + p1.u) * 0.5;

      // Soft emergence right above coffee liquid, gentle peak, whisper-soft dissolve at top
      const fadeIn = smoothstep(0.0, 0.16, uMid);
      const fadeOut = 1 - smoothstep(0.36, 0.96, uMid);
      // Subtle traveling density ripple along the tendril so you perceive upward flow
      const densityRipple = 0.74 + 0.26 * Math.sin(uMid * 8.5 - tSec * (r.speed1 * 1.55) + r.phase);
      const alpha = r.peakAlpha * breath * fadeIn * fadeOut * densityRipple;
      if (alpha < 0.004) continue;

      const width = r.minWidth + (r.maxWidth - r.minWidth) * Math.pow(uMid, 1.15);

      // Warm lantern-lit cream near the coffee rim, cooling gently toward ocean-window mist above
      const red = Math.round(249 - uMid * 22);
      const green = Math.round(236 - uMid * 12);
      const blue = Math.round(214 + uMid * 14);

      // Outer wispy halo
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.strokeStyle = `rgba(${red}, ${green}, ${blue}, ${(alpha * 0.55).toFixed(4)})`;
      ctx.lineWidth = width * 1.55;
      ctx.stroke();

      // Delicate inner vapor core
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.strokeStyle = `rgba(${red}, ${green}, ${blue}, ${alpha.toFixed(4)})`;
      ctx.lineWidth = width * 0.72;
      ctx.stroke();
    }
  }
}

/**
 * Ultra-subtle, continuously flowing organic coffee cup steam rendered on a lightweight
 * canvas positioned directly over the Waypoint lighthouse coffee mug opening.
 */
export function CoffeeCupSteam() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced) {
      drawSteamFrame(ctx, 2.4);
      return;
    }

    let rafId = 0;
    let startTime = performance.now();

    const loop = (now: number) => {
      const elapsedSec = (now - startTime) / 1000;
      drawSteamFrame(ctx, elapsedSec);
      rafId = window.requestAnimationFrame(loop);
    };

    startTime = performance.now();
    rafId = window.requestAnimationFrame(loop);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      width={CANVAS_W}
      height={CANVAS_H}
      className="wp-wz-coffee-steam-canvas"
      aria-hidden="true"
    />
  );
}
