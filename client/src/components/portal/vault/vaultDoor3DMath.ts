/**
 * Exact 3D perspective geometry for the Admiralty Bank Vault cylindrical door slab
 * opening strictly at the GREEN LINE (R = 254.5px — right at the lock-bolt retract
 * nub!) so all 8 lock receiver pockets remain permanently on the stationary frame.
 *
 * Matches CSS `perspective: 5200px` around the right hinge knuckle axis (`x = 846`)
 * so the 3D cylindrical door wall, retracted stainless bolt nubs, crane-hinge arms,
 * and volumetric 3D single-handle wheel move in 100% locked unison from 0 deg -> 58 deg
 * and 58 deg -> 0 deg with ZERO handle swap, ZERO crossfade, and ZERO resize!
 */

export const VAULT_VB_W = 960;
export const VAULT_VB_H = 962;
export const VAULT_CX = 439.3; // 45.7604%
export const VAULT_CY = 437.8; // 45.5094%
export const VAULT_LEAF_R = 254.5; // Exact green-line circular door drum radius (inside the 8 stationary lock slots!)
export const VAULT_HINGE_X = 846.0; // 88.125% — physical right hinge knuckle pivot axis (matches CSS transformOrigin)
export const VAULT_PERSP = 5200.0; // Studio telephoto perspective (true 3D depth with zero size grow!)
export const VAULT_SLAB_DEPTH = 76.0; // Heavy solid cylindrical bank-vault door slab thickness

// Exact 8 original locking bolt angles matching RADIAL_BOLT_ANGLES on the locked door
export const VAULT_BOLT_RIM_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];

export interface Vec2 {
  x: number;
  y: number;
}

export interface ProjectedBoltLug {
  deg: number;
  visible: boolean;
  /** Flush collar ring center on curved outer steel wall (R + 0.5) */
  ring: Vec2;
  /** Physically sunken bolt end-face center recessed inward inside the steel bore (R - 7.5) */
  sunkenBolt: Vec2;
  /** Outer beveled metal collar ring ellipse radii */
  ringRx: number;
  ringRy: number;
  /** Inner recessed circular bore hole radii (0.715x collar) */
  boreRx: number;
  boreRy: number;
  tiltDeg: number;
  z: number;
  alpha: number;
}

export interface ProjectedCylinderFrame {
  sideWallPath: string;
  frontChamferPath: string;
  midGroovePath: string;
  rearRimPath: string;
  doorwayShadowPath: string;
  hingeArmPaths: string[];
  hingeArmHighlightPaths: string[];
  bolts: ProjectedBoltLug[];
}

/** Project a 3D point (x, y, z) on the door after swinging outward by `angleDeg` around x = VAULT_HINGE_X */
export function projectVaultPoint(
  x: number,
  y: number,
  z: number,
  angleDeg: number
): { x: number; y: number; z: number; scale: number } {
  const rad = (angleDeg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const dx = x - VAULT_HINGE_X;
  const xr = VAULT_HINGE_X + dx * c + z * s;
  const yr = y;
  const zr = -dx * s + z * c;
  const scale = VAULT_PERSP / (VAULT_PERSP - zr);
  const px = VAULT_VB_W * 0.5;
  const py = VAULT_CY;
  return {
    x: px + (xr - px) * scale,
    y: py + (yr - py) * scale,
    z: zr,
    scale,
  };
}

function buildPath(pts: Vec2[], close = false): string {
  if (pts.length === 0) return "";
  const segs = pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`);
  return close ? `${segs.join(" ")} Z` : segs.join(" ");
}

export function computeProjectedVaultCylinder(angleDeg: number): ProjectedCylinderFrame {
  if (angleDeg <= 0.35) {
    return {
      sideWallPath: "",
      frontChamferPath: "",
      midGroovePath: "",
      rearRimPath: "",
      doorwayShadowPath: "",
      hingeArmPaths: [],
      hingeArmHighlightPaths: [],
      bolts: [],
    };
  }

  const R = VAULT_LEAF_R;
  const D = VAULT_SLAB_DEPTH;
  const steps = 40;

  // 1. SOLID CYLINDRICAL BANK-VAULT DOOR SLAB AT EXACT GREEN-LINE RADIUS (R = 254.5, z = 0 .. -76)
  const startDeg = 86;
  const endDeg = 274;
  const frontArc: Vec2[] = [];
  const midArc: Vec2[] = [];
  const rearArc: Vec2[] = [];

  for (let i = 0; i <= steps; i++) {
    const phi = ((startDeg + ((endDeg - startDeg) * i) / steps) * Math.PI) / 180;
    const cx = VAULT_CX + R * Math.cos(phi);
    const cy = VAULT_CY + R * Math.sin(phi);
    const pf = projectVaultPoint(cx, cy, 0, angleDeg);
    const pm = projectVaultPoint(cx, cy, -D * 0.48, angleDeg);
    const pr = projectVaultPoint(cx, cy, -D, angleDeg);
    frontArc.push({ x: pf.x, y: pf.y });
    midArc.push({ x: pm.x, y: pm.y });
    rearArc.push({ x: pr.x, y: pr.y });
  }

  const sideWallPath = buildPath([...frontArc, ...[...rearArc].reverse()], true);
  const frontChamferPath = buildPath(frontArc, false);
  const midGroovePath = buildPath(midArc, false);
  const rearRimPath = buildPath(rearArc, false);

  const shadowArc: Vec2[] = rearArc.map((p) => ({
    x: p.x - Math.min(34, angleDeg * 0.54),
    y: p.y + 4,
  }));
  const doorwayShadowPath = buildPath([...rearArc, ...shadowArc.reverse()], true);

  // 2. TWO HEAVY MACHINED CRANE-HINGE LINK ARMS bridging right rim of R=254.5 door cleanly to stationary hinge barrel (x=846)
  const hingeArmPaths: string[] = [];
  const hingeArmHighlightPaths: string[] = [];
  for (const hDeg of [-24.5, 24.5]) {
    const hRad = (hDeg * Math.PI) / 180;
    const y0 = VAULT_CY + R * Math.sin(hRad);
    const x0 = VAULT_CX + (R - 6) * Math.cos(hRad);
    const pTop = projectVaultPoint(x0, y0 - 25, -D * 0.42, angleDeg);
    const pBot = projectVaultPoint(x0, y0 + 25, -D * 0.42, angleDeg);
    const hx = VAULT_HINGE_X + 4;
    hingeArmPaths.push(
      `M ${pTop.x.toFixed(1)} ${pTop.y.toFixed(1)} L ${hx} ${(y0 - 27).toFixed(1)} L ${hx} ${(y0 + 27).toFixed(1)} L ${pBot.x.toFixed(1)} ${pBot.y.toFixed(1)} Z`
    );
    hingeArmHighlightPaths.push(
      `M ${pTop.x.toFixed(1)} ${(pTop.y + 4).toFixed(1)} L ${hx - 2} ${(y0 - 22).toFixed(1)}`
    );
  }

  // 3. ALL 5 VISIBLE ORIGINAL-POSITION RECESSED STAINLESS-STEEL BOLTS SUNKEN INSIDE MACHINED METAL BORE RINGS
  const angRad = (angleDeg * Math.PI) / 180;
  const bolts: ProjectedBoltLug[] = VAULT_BOLT_RIM_ANGLES.map((deg) => {
    const phi = (deg * Math.PI) / 180;
    const nx = Math.cos(phi);
    const ny = Math.sin(phi);
    const facingZ = -nx * Math.sin(angRad);
    const isExposedLeftHalf = nx <= 0.08;
    const visible = isExposedLeftHalf && angleDeg > 3.5;

    // Collar ring sits flush on the thick cylindrical steel wall; bolt face sits physically SUNKEN 8px inward inside the bore!
    const ringP = projectVaultPoint(VAULT_CX + (R + 0.5) * nx, VAULT_CY + (R + 0.5) * ny, -D * 0.48, angleDeg);
    const sunkenP = projectVaultPoint(VAULT_CX + (R - 7.5) * nx, VAULT_CY + (R - 7.5) * ny, -D * 0.48, angleDeg);

    const collarRadius = 31.5 * ringP.scale;
    const foreshorten = Math.max(0.26, Math.min(0.94, 0.22 + Math.abs(facingZ) * 0.72));
    const tiltDeg = (Math.atan2(ny, nx * Math.cos(angRad)) * 180) / Math.PI;
    const alpha = Math.max(0, Math.min(1, (angleDeg - 3) / 12));

    const ringRx = collarRadius * foreshorten;
    const ringRy = collarRadius * 0.96;

    return {
      deg,
      visible,
      ring: { x: ringP.x, y: ringP.y },
      sunkenBolt: { x: sunkenP.x, y: sunkenP.y },
      ringRx,
      ringRy,
      boreRx: ringRx * 0.71,
      boreRy: ringRy * 0.71,
      tiltDeg,
      z: ringP.z,
      alpha,
    };
  })
    .filter((b) => b.visible)
    .sort((a, b) => a.z - b.z);

  return {
    sideWallPath,
    frontChamferPath,
    midGroovePath,
    rearRimPath,
    doorwayShadowPath,
    hingeArmPaths,
    hingeArmHighlightPaths,
    bolts,
  };
}
