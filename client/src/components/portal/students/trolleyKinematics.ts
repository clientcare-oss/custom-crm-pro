export interface StudentWindowSlot {
  id: string;
  centerX: number;
  width: number;
  /** Half-width of the smooth U-shaped viewing window opening beneath this button. */
  windowHalfWidth: number;
}

export interface MechanicalKinematicState {
  /** Signed horizontal position (px) of trolley collar & main gear hub. */
  x: number;
  /** Horizontal shift (px) applied to the repeating helical thread pattern on the brass lead screw. */
  rodPhasePx: number;
  /** Rotation angle (deg) of the main central trolley gear around its axle. */
  mainGearDeg: number;
  /** Counter-rotating angle (deg) of the left & right meshing trolley pinions around their axles. */
  pinionGearDeg: number;
  /** Rotation angle (deg) of the partially visible stationary background gears in every window. */
  windowGearDeg: number;
}

/**
 * Physical gear-ratio constants tying every rotating element strictly to trolley displacement `x`.
 * Because every angle is a deterministic linear function of `x`, gears automatically accelerate,
 * cruise, decelerate, reverse direction on return trips, and freeze dead-still when `dx === 0`.
 */
export const SPIRAL_THREAD_PITCH_PX = 11;
export const ROD_LEAD_PHASE_RATIO = 1.65; // smooth slow swirl-bar rotation — visibly turns faster than slow slider while staying calm & deliberate
export const MAIN_GEAR_DEG_PER_PX = 0.85; // slow deliberate rotation of solid brushed-brass main gear
export const PINION_GEAR_RATIO = -1.75; // smaller meshing upper pinions counter-rotate on pitch circle
export const WINDOW_IDLER_RATIO = -0.78; // stationary background window gears counter-rotate smoothly

/**
 * Computes exact mechanical angles & spiral rod phase purely from horizontal position `x`.
 */
export function computeMechanicalState(x: number): MechanicalKinematicState {
  const mainGearDeg = x * MAIN_GEAR_DEG_PER_PX;
  return {
    x,
    rodPhasePx: x * ROD_LEAD_PHASE_RATIO,
    mainGearDeg,
    pinionGearDeg: mainGearDeg * PINION_GEAR_RATIO,
    windowGearDeg: mainGearDeg * WINDOW_IDLER_RATIO,
  };
}

/**
 * Computes stately, extra-slow carriage travel duration in milliseconds while the
 * spiral swirl bar spins briskly to drive it:
 * - ~3500 ms (3.5 s) between neighboring students (1 slot stride)
 * - ~5600 ms (5.6 s) across two positions (2 slot strides)
 * Scales proportionally for partial mid-travel redirects or wider families.
 */
export function computeTrolleyTravelDurationMs(
  distancePx: number,
  slotStridePx: number
): number {
  const absDist = Math.abs(distancePx);
  if (absDist < 0.5) return 0;
  const safeStride = Math.max(80, slotStridePx);
  const slots = absDist / safeStride;
  // Exact linear fit through (1 slot -> 3500 ms) and (2 slots -> 5600 ms)
  return Math.round(Math.max(1200, Math.min(8200, 1400 + slots * 2100)));
}

/**
 * Monotonic smooth S-curve easing with short acceleration, smooth cruise middle,
 * and gentle zero-overshoot deceleration.
 * Built by solving a unit cubic Bézier (P1=(0.30, 0.00), P2=(0.24, 1.00)) via Newton-Raphson.
 */
export function easeTrolleyMotion(rawT: number): number {
  if (rawT <= 0) return 0;
  if (rawT >= 1) return 1;

  const p1x = 0.30;
  const p1y = 0.0;
  const p2x = 0.24;
  const p2y = 1.0;

  // Solve B_x(u) = rawT for parameter u in [0, 1]
  let u = rawT;
  for (let i = 0; i < 6; i++) {
    const inv = 1 - u;
    const bx = 3 * inv * inv * u * p1x + 3 * inv * u * u * p2x + u * u * u;
    const dbx =
      3 * inv * inv * p1x +
      6 * inv * u * (p2x - p1x) +
      3 * u * u * (1 - p2x);
    const err = bx - rawT;
    if (Math.abs(err) < 1e-5 || Math.abs(dbx) < 1e-6) break;
    u = Math.max(0, Math.min(1, u - err / dbx));
  }

  const inv = 1 - u;
  const by = 3 * inv * inv * u * p1y + 3 * inv * u * u * p2y + u * u * u;
  return Math.max(0, Math.min(1, by));
}

export interface ScallopedFrameGeometry {
  /** Closed SVG path enclosing the matte slate-blue card face below the U-shaped windows. */
  cardFillPathD: string;
  /** Open or closed SVG stroke path tracing the aged brushed antique-brass perimeter rim. */
  brassRimPathD: string;
  /** Top-edge only scalloped path for crisp bevel highlight / contact shadow beneath the rim. */
  topScallopPathD: string;
  /** Left/right/middle solid navy support pillar spans that sit ABOVE and conceal the rod/trolley. */
  supportPillars: Array<{ x: number; width: number }>;
}

/**
 * Generates the exact scalloped antique-brass rim, slate-blue card mask path,
 * and solid navy occlusion pillars for ANY number of students and container width.
 */
export function buildScallopedFrameGeometry(params: {
  width: number;
  height: number;
  deckY: number;
  dipDepth: number;
  cornerRadius?: number;
  inset?: number;
  windows: StudentWindowSlot[];
}): ScallopedFrameGeometry {
  const {
    width,
    height,
    deckY,
    dipDepth,
    cornerRadius = 4,
    inset = 5,
    windows,
  } = params;

  const w = Math.max(200, width);
  const h = Math.max(deckY + dipDepth + 120, height);
  const leftX = inset;
  const rightX = w - inset;
  const bottomY = h - inset;
  const r = Math.min(cornerRadius, 10);
  const dipY = deckY + dipDepth;

  // Sort & clamp windows cleanly inside [leftX + r + 14, rightX - r - 14] so adjacent windows never collide
  const sorted = [...windows]
    .sort((a, b) => a.centerX - b.centerX)
    .map((win) => {
      const maxLeft = Math.max(28, win.centerX - (leftX + r + 16));
      const maxRight = Math.max(28, rightX - r - 16 - win.centerX);
      const hw = Math.max(30, Math.min(win.windowHalfWidth, maxLeft, maxRight));
      return { ...win, hw };
    });

  // Ensure a crisp solid navy support divider (>= 28px) between neighboring windows
  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    const minPillar = 28;
    const maxCombined = b.centerX - a.centerX - minPillar;
    if (a.hw + b.hw > maxCombined && maxCombined > 44) {
      const scale = maxCombined / (a.hw + b.hw);
      a.hw *= scale;
      b.hw *= scale;
    }
  }

  // Build top scalloped contour from left corner to right corner with smooth U-shaped viewing bowls
  const topSegments: string[] = [`M ${(leftX + r).toFixed(1)} ${deckY.toFixed(1)}`];

  for (const win of sorted) {
    const xStart = win.centerX - win.hw;
    const xEnd = win.centerX + win.hw;
    const c1x = win.centerX - win.hw * 0.62;
    const c2x = win.centerX - win.hw * 0.44;
    const c3x = win.centerX + win.hw * 0.44;
    const c4x = win.centerX + win.hw * 0.62;

    topSegments.push(`L ${xStart.toFixed(1)} ${deckY.toFixed(1)}`);
    topSegments.push(
      `C ${c1x.toFixed(1)} ${deckY.toFixed(1)}, ${c2x.toFixed(1)} ${dipY.toFixed(1)}, ${win.centerX.toFixed(1)} ${dipY.toFixed(1)}`
    );
    topSegments.push(
      `C ${c3x.toFixed(1)} ${dipY.toFixed(1)}, ${c4x.toFixed(1)} ${deckY.toFixed(1)}, ${xEnd.toFixed(1)} ${deckY.toFixed(1)}`
    );
  }

  topSegments.push(`L ${(rightX - r).toFixed(1)} ${deckY.toFixed(1)}`);
  const topScallopPathD = topSegments.join(" ");

  // Closed card perimeter path (straight vertical sides & flat bottom, crisp machined corners)
  const closedSegments: string[] = [
    ...topSegments,
    `Q ${rightX.toFixed(1)} ${deckY.toFixed(1)} ${rightX.toFixed(1)} ${(deckY + r).toFixed(1)}`,
    `L ${rightX.toFixed(1)} ${(bottomY - r).toFixed(1)}`,
    `Q ${rightX.toFixed(1)} ${bottomY.toFixed(1)} ${(rightX - r).toFixed(1)} ${bottomY.toFixed(1)}`,
    `L ${(leftX + r).toFixed(1)} ${bottomY.toFixed(1)}`,
    `Q ${leftX.toFixed(1)} ${bottomY.toFixed(1)} ${leftX.toFixed(1)} ${(bottomY - r).toFixed(1)}`,
    `L ${leftX.toFixed(1)} ${(deckY + r).toFixed(1)}`,
    `Q ${leftX.toFixed(1)} ${deckY.toFixed(1)} ${(leftX + r).toFixed(1)} ${deckY.toFixed(1)}`,
    "Z",
  ];
  const closedPath = closedSegments.join(" ");

  // Compute solid navy occlusion pillars between windows and at both outer edges
  const supportPillars: Array<{ x: number; width: number }> = [];
  let cursorX = 0;
  for (const win of sorted) {
    const openLeft = win.centerX - win.hw + 1;
    if (openLeft > cursorX) {
      supportPillars.push({ x: cursorX, width: openLeft - cursorX });
    }
    cursorX = win.centerX + win.hw - 1;
  }
  if (w > cursorX) {
    supportPillars.push({ x: cursorX, width: w - cursorX });
  }

  return {
    cardFillPathD: closedPath,
    brassRimPathD: closedPath,
    topScallopPathD,
    supportPillars,
  };
}
