import React, { useEffect, useRef } from "react";

interface OverheadPneumaticCarriersProps {
  /** Incrementing signal (e.g. step switch or vault refresh) to gently dispatch a carrier. */
  dispatchTrigger?: number;
}

interface TubeSample {
  x: number;
  y: number;
  angleDeg: number;
  cumDist: number;
}

interface ActiveCarrier {
  id: number;
  startTime: number;
  durationMs: number;
  direction: 1 | -1; // 1 = left -> right, -1 = right -> left
  hueFilter: string;
}

const CARRIER_SPRITE_URL = "/assets/records-review/pneumatic-carrier-4k.png?v=20261208-carrier4k";

function evalQuad(
  p0: [number, number],
  p1: [number, number],
  p2: [number, number],
  t: number
): [number, number] {
  const u = 1 - t;
  return [
    u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0],
    u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1],
  ];
}

/** Precomputes a dense arc-length-parameterized table along the overhead 1920x1080 tube centerline. */
function buildTubePolyline(): { samples: TubeSample[]; totalLength: number } {
  const rawPts: Array<[number, number]> = [];

  // 1. Left vertical ascent
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    rawPts.push([30 + 7 * t, 256 - 104 * t]);
  }
  // 2. Top-left 90-degree borosilicate bend
  for (let i = 1; i <= 28; i++) {
    rawPts.push(evalQuad([37, 152], [56, 72], [132, 72], i / 28));
  }
  // 3. Overhead horizontal straightaway (y = 72)
  for (let i = 1; i <= 64; i++) {
    const t = i / 64;
    rawPts.push([132 + (1786 - 132) * t, 72]);
  }
  // 4. Top-right 90-degree borosilicate bend
  for (let i = 1; i <= 28; i++) {
    rawPts.push(evalQuad([1786, 72], [1862, 72], [1880, 154], i / 28));
  }
  // 5. Right vertical descent
  for (let i = 1; i <= 12; i++) {
    const t = i / 12;
    rawPts.push([1880 + 7 * t, 154 + 102 * t]);
  }

  const samples: TubeSample[] = [];
  let cumDist = 0;

  for (let i = 0; i < rawPts.length; i++) {
    const [x, y] = rawPts[i];
    if (i > 0) {
      const [px, py] = rawPts[i - 1];
      cumDist += Math.hypot(x - px, y - py);
    }
    const prev = rawPts[Math.max(0, i - 1)];
    const next = rawPts[Math.min(rawPts.length - 1, i + 1)];
    const angleDeg = (Math.atan2(next[1] - prev[1], next[0] - prev[0]) * 180) / Math.PI;
    samples.push({ x, y, angleDeg, cumDist });
  }

  return { samples, totalLength: cumDist };
}

const TUBE_PATH = buildTubePolyline();

function sampleTubeAtProgress(progress: number): { x: number; y: number; angleDeg: number } {
  const clamped = Math.max(0, Math.min(1, progress));
  const targetDist = clamped * TUBE_PATH.totalLength;
  const { samples } = TUBE_PATH;

  let lo = 0;
  let hi = samples.length - 1;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].cumDist <= targetDist) lo = mid;
    else hi = mid;
  }

  const a = samples[lo];
  const b = samples[hi];
  const span = Math.max(0.0001, b.cumDist - a.cumDist);
  const f = (targetDist - a.cumDist) / span;

  // Shortest-arc angle interpolation around curves
  let dAng = b.angleDeg - a.angleDeg;
  if (dAng > 180) dAng -= 360;
  if (dAng < -180) dAng += 360;

  return {
    x: a.x + (b.x - a.x) * f,
    y: a.y + (b.y - a.y) * f,
    angleDeg: a.angleDeg + dAng * f,
  };
}

// Slight pneumatic ease: brisk suction acceleration into the straightaway, gentle bend deceleration
function pneumaticEase(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5
    ? 0.5 * Math.pow(2 * c, 1.08)
    : 1 - 0.5 * Math.pow(2 * (1 - c), 1.08);
}

const CARRIER_TINTS = [
  "none", // Classic Navy-Gold scroll
  "sepia(0.14) saturate(1.12)", // Warm Amber evaluation scroll
  "hue-rotate(-14deg) saturate(1.08)", // Aged Parchment archival scroll
];

/**
 * Ambient 4K Pneumatic Tube Carriers zipping occasionally through the overhead
 * borosilicate glass dispatch tube across all 9 Records Review Engine screens.
 * Strictly occluded behind brass sconces, brass collars, and navy plaques via
 * exact glass-bore clipping windows, with zero idle CPU usage between dispatches.
 */
export function OverheadPneumaticCarriers({
  dispatchTrigger = 0,
}: OverheadPneumaticCarriersProps) {
  const slotRefs = useRef<Array<SVGGElement | null>>([null, null]);
  const sheenRef = useRef<SVGGElement | null>(null);
  const activeRef = useRef<ActiveCarrier[]>([]);
  const rafRef = useRef<number | null>(null);
  const nextTimerRef = useRef<number | null>(null);
  const lastManualTriggerRef = useRef<number>(0);
  const nextIdRef = useRef<number>(1);
  const prevTriggerPropRef = useRef<number>(dispatchTrigger);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion) return;

    const tick = (now: number) => {
      const stillActive: ActiveCarrier[] = [];

      for (const c of activeRef.current) {
        const rawT = (now - c.startTime) / c.durationMs;
        if (rawT < 1.04) {
          stillActive.push(c);
        }
      }
      activeRef.current = stillActive;

      // Update up to 2 concurrent SVG carrier slots directly (zero React re-renders)
      for (let slotIdx = 0; slotIdx < 2; slotIdx++) {
        const g = slotRefs.current[slotIdx];
        if (!g) continue;
        const carrier = stillActive[slotIdx];
        if (!carrier) {
          g.style.opacity = "0";
          continue;
        }

        const rawT = (now - carrier.startTime) / carrier.durationMs;
        if (rawT < 0 || rawT > 1) {
          g.style.opacity = "0";
          continue;
        }

        const eased = pneumaticEase(rawT);
        const pathProgress = carrier.direction === 1 ? eased : 1 - eased;
        const pose = sampleTubeAtProgress(pathProgress);
        const heading = carrier.direction === 1 ? pose.angleDeg : pose.angleDeg + 180;

        g.style.opacity = "0.96";
        g.style.filter = carrier.hueFilter;
        g.setAttribute(
          "transform",
          `translate(${pose.x.toFixed(1)} ${pose.y.toFixed(1)}) rotate(${heading.toFixed(1)})`
        );
      }

      if (sheenRef.current) {
        sheenRef.current.style.opacity = stillActive.length > 0 ? "1" : "0";
      }

      if (stillActive.length > 0) {
        rafRef.current = window.requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
      }
    };

    const ensureLoop = () => {
      if (rafRef.current === null) {
        rafRef.current = window.requestAnimationFrame(tick);
      }
    };

    const launchCarrier = (allowConvoy: boolean) => {
      if (document.hidden) return;
      const now = performance.now();
      const direction: 1 | -1 = Math.random() < 0.66 ? 1 : -1;
      const durationMs = 2150 + Math.random() * 520;
      const hueFilter = CARRIER_TINTS[Math.floor(Math.random() * CARRIER_TINTS.length)];

      if (activeRef.current.length < 2) {
        activeRef.current.push({
          id: nextIdRef.current++,
          startTime: now,
          durationMs,
          direction,
          hueFilter,
        });
      }

      // Occasional lively 2-carrier dispatch convoy (~22% chance)
      if (allowConvoy && activeRef.current.length < 2 && Math.random() < 0.22) {
        activeRef.current.push({
          id: nextIdRef.current++,
          startTime: now + 680,
          durationMs: durationMs + 140,
          direction,
          hueFilter: CARRIER_TINTS[(Math.floor(Math.random() * CARRIER_TINTS.length) + 1) % CARRIER_TINTS.length],
        });
      }

      ensureLoop();
    };

    const scheduleNext = (delayMs: number) => {
      if (nextTimerRef.current !== null) {
        window.clearTimeout(nextTimerRef.current);
      }
      nextTimerRef.current = window.setTimeout(() => {
        launchCarrier(true);
        // Natural intermittent dispatch cadence every 11–24 seconds
        const nextDelay = 11000 + Math.random() * 13000;
        scheduleNext(nextDelay);
      }, delayMs);
    };

    // Initial subtle welcome dispatch ~3.2s after entering Records Review Engine
    scheduleNext(3200);

    // Expose trigger helper on ref via custom event listener for step switches
    const handleStepDispatch = () => {
      const now = performance.now();
      if (now - lastManualTriggerRef.current < 2600) return;
      lastManualTriggerRef.current = now;
      launchCarrier(false);
    };
    window.addEventListener("wp:rre-pneumatic-dispatch", handleStepDispatch);

    return () => {
      window.removeEventListener("wp:rre-pneumatic-dispatch", handleStepDispatch);
      if (nextTimerRef.current !== null) window.clearTimeout(nextTimerRef.current);
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    };
  }, []);

  // Trigger a carrier dispatch gently when advocate changes step or rescans vault
  useEffect(() => {
    if (dispatchTrigger !== prevTriggerPropRef.current) {
      prevTriggerPropRef.current = dispatchTrigger;
      if (typeof window !== "undefined") {
        window.dispatchEvent(new Event("wp:rre-pneumatic-dispatch"));
      }
    }
  }, [dispatchTrigger]);

  return (
    <svg
      viewBox="0 0 1920 1080"
      preserveAspectRatio="none"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 w-full h-full z-[15]"
    >
      <defs>
        {/* Exact unobstructed borosilicate glass bore openings — strictly hides carriers behind brass sconces, collars & plaques */}
        <clipPath id="wpRreOverheadGlassClip">
          {/* 1. Left lower vertical glass bore (below left brass collar) */}
          <path d="M 14,174 L 46,174 L 44,246 L 12,246 Z" />
          {/* 2. Left curved 90-degree glass bore (above left brass collar, left of left Edison sconce) */}
          <path d="M 18,146 Q 28,51 118,51 L 118,91 Q 63,91 54,146 Z" />
          {/* 3. Wide right horizontal clear glass bore (right of top-center brass flange to mid coupler) */}
          <rect x="1328" y="51" width="236" height="42" rx="3" />
          {/* 4. Secondary right horizontal clear glass bore (mid coupler to left edge of right Edison sconce) */}
          <rect x="1592" y="51" width="52" height="42" rx="3" />
          {/* 5. Right curved 90-degree glass bore (right of right Edison sconce, above right brass collar) */}
          <path d="M 1794,51 Q 1889,51 1899,150 L 1861,150 Q 1852,91 1794,91 Z" />
          {/* 6. Right lower vertical glass bore (below right brass collar) */}
          <path d="M 1871,176 L 1902,176 L 1905,246 L 1874,246 Z" />
        </clipPath>

        {/* Cylindrical borosilicate glass sheen rendered OVER the moving carrier */}
        <linearGradient id="wpRreTubeGlassSheenH" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#000000" stopOpacity="0.46" />
          <stop offset="22%" stopColor="#FFF7DF" stopOpacity="0.34" />
          <stop offset="46%" stopColor="#FFFFFF" stopOpacity="0.04" />
          <stop offset="76%" stopColor="#FFE5A3" stopOpacity="0.14" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.52" />
        </linearGradient>

        {/* Subtle pneumatic suction wake trailing behind the carrier */}
        <linearGradient id="wpRreCarrierWake" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#FFE9B0" stopOpacity="0" />
          <stop offset="100%" stopColor="#FFE9B0" stopOpacity="0.32" />
        </linearGradient>
      </defs>

      <g clipPath="url(#wpRreOverheadGlassClip)">
        {[0, 1].map((slotIdx) => (
          <g
            key={slotIdx}
            ref={(el) => {
              slotRefs.current[slotIdx] = el;
            }}
            style={{ opacity: 0 }}
          >
            {/* Subtle warm suction air wake trailing behind the brass capsule */}
            <rect
              x="-110"
              y="-13"
              width="66"
              height="26"
              rx="10"
              fill="url(#wpRreCarrierWake)"
            />
            {/* 4K Photorealistic Knurled Brass & Parchment Pneumatic Carrier Capsule (94x34 inside 42px bore) */}
            <image
              href={CARRIER_SPRITE_URL}
              x="-47"
              y="-17"
              width="94"
              height="34"
              preserveAspectRatio="xMidYMid meet"
            />
          </g>
        ))}

        {/* Optical borosilicate glass tube highlight overlay (active only during transit) */}
        <g ref={sheenRef} style={{ opacity: 0, transition: "opacity 220ms ease" }}>
          <rect x="1328" y="51" width="236" height="42" fill="url(#wpRreTubeGlassSheenH)" />
          <rect x="1592" y="51" width="52" height="42" fill="url(#wpRreTubeGlassSheenH)" />
        </g>
      </g>
    </svg>
  );
}
