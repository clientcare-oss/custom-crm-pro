import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildScallopedFrameGeometry,
  computeMechanicalState,
  computeTrolleyTravelDurationMs,
  easeTrolleyMotion,
  MAIN_GEAR_DEG_PER_PX,
  PINION_GEAR_RATIO,
  ROD_LEAD_PHASE_RATIO,
  WINDOW_IDLER_RATIO,
} from "../client/src/components/portal/students/trolleyKinematics";

describe("Portal My Students — Unified Mechanical Selector & Profile Assembly (PG-023-STU)", () => {
  it("computes extra-slow slider travel (~3500 ms neighbor, ~5600 ms across two positions) while spiral swirl bar spins briskly", () => {
    const stride = 330;
    expect(computeTrolleyTravelDurationMs(0, stride)).toBe(0);
    expect(computeTrolleyTravelDurationMs(stride, stride)).toBe(3500);
    expect(computeTrolleyTravelDurationMs(-stride, stride)).toBe(3500);
    expect(computeTrolleyTravelDurationMs(stride * 2, stride)).toBe(5600);
    expect(computeTrolleyTravelDurationMs(-stride * 2, stride)).toBe(5600);

    // Lead-screw swirl bar turns smoothly & visibly faster than the extra-slow linear carriage crawl
    expect(ROD_LEAD_PHASE_RATIO).toBeGreaterThan(1.4);
    expect(ROD_LEAD_PHASE_RATIO).toBeLessThan(2.5);

    // Partial mid-travel redirect stays smoothly bounded
    const partial = computeTrolleyTravelDurationMs(stride * 0.45, stride);
    expect(partial).toBeGreaterThanOrEqual(1200);
    expect(partial).toBeLessThan(3500);
  });

  it("eases with short acceleration, smooth cruise, gentle deceleration, and zero overshoot or bounce", () => {
    expect(easeTrolleyMotion(0)).toBe(0);
    expect(easeTrolleyMotion(1)).toBe(1);
    expect(easeTrolleyMotion(-0.2)).toBe(0);
    expect(easeTrolleyMotion(1.2)).toBe(1);

    let prev = 0;
    const samples: number[] = [];
    for (let i = 0; i <= 100; i++) {
      const val = easeTrolleyMotion(i / 100);
      expect(val).toBeGreaterThanOrEqual(prev);
      expect(val).toBeLessThanOrEqual(1);
      samples.push(val);
      prev = val;
    }

    // Gentle start & gentle settle compared to mid-trip velocity
    const earlyDelta = samples[5] - samples[0];
    const midDelta = samples[50] - samples[45];
    const lateDelta = samples[100] - samples[95];
    expect(midDelta).toBeGreaterThan(earlyDelta * 1.4);
    expect(midDelta).toBeGreaterThan(lateDelta * 2.0);
  });

  it("couples spiral rod phase, main gear, counter-rotating pinions, and window gears strictly to signed travel", () => {
    const owenX = 860;
    const liamX = 180;
    const noraX = 520;

    const atOwen = computeMechanicalState(owenX);
    const atLiam = computeMechanicalState(liamX);
    const atNora = computeMechanicalState(noraX);

    // Identical position => zero delta (completely still at rest)
    expect(computeMechanicalState(owenX)).toEqual(atOwen);

    // Owen -> Liam (moving left, dx < 0)
    const dMainLeft = atLiam.mainGearDeg - atOwen.mainGearDeg;
    const dPinionLeft = atLiam.pinionGearDeg - atOwen.pinionGearDeg;
    const dWindowLeft = atLiam.windowGearDeg - atOwen.windowGearDeg;
    const dRodLeft = atLiam.rodPhasePx - atOwen.rodPhasePx;

    expect(dMainLeft).toBeCloseTo((liamX - owenX) * MAIN_GEAR_DEG_PER_PX, 5);
    expect(dMainLeft).toBeLessThan(0);
    expect(dRodLeft).toBeLessThan(0);
    // Meshing pinions and window idlers counter-rotate relative to main gear
    expect(dPinionLeft).toBeCloseTo(dMainLeft * PINION_GEAR_RATIO, 5);
    expect(dPinionLeft).toBeGreaterThan(0);
    expect(dWindowLeft).toBeCloseTo(dMainLeft * WINDOW_IDLER_RATIO, 5);
    expect(dWindowLeft).toBeGreaterThan(0);

    // Return trip: Liam -> Nora (moving right, dx > 0) reverses EVERY rotation cleanly!
    const dMainRight = atNora.mainGearDeg - atLiam.mainGearDeg;
    const dPinionRight = atNora.pinionGearDeg - atLiam.pinionGearDeg;
    const dWindowRight = atNora.windowGearDeg - atLiam.windowGearDeg;
    const dRodRight = atNora.rodPhasePx - atLiam.rodPhasePx;

    expect(dMainRight).toBeGreaterThan(0);
    expect(dRodRight).toBeGreaterThan(0);
    expect(dPinionRight).toBeLessThan(0);
    expect(dWindowRight).toBeLessThan(0);
    // Half the distance => exactly half the magnitude of rotation
    expect(Math.abs(dMainRight)).toBeCloseTo(Math.abs(dMainLeft) * 0.5, 5);
  });

  it("builds dynamic scalloped U-windows and solid navy occlusion pillars for 1, 2, 3, and 4 students", () => {
    for (const count of [1, 2, 3, 4]) {
      const width = 1040;
      const colW = width / count;
      const windows = Array.from({ length: count }, (_, idx) => ({
        id: `stu-${idx + 1}`,
        centerX: colW * idx + colW / 2,
        width: colW - 14,
        windowHalfWidth: Math.min((colW - 14) * 0.34, 114),
      }));

      const geom = buildScallopedFrameGeometry({
        width,
        height: 550,
        deckY: 100,
        dipDepth: 52,
        windows,
      });

      expect(geom.cardFillPathD.endsWith("Z")).toBe(true);
      expect(geom.brassRimPathD).toBe(geom.cardFillPathD);
      // 2 cubic curves per U-window
      expect((geom.topScallopPathD.match(/\bC /g) || []).length).toBe(count * 2);
      // Outer left + outer right + (count - 1) inter-button solid navy dividers
      expect(geom.supportPillars.length).toBe(count + 1);
      for (const pillar of geom.supportPillars) {
        expect(pillar.width).toBeGreaterThan(10);
      }
    }
  });

  it("enforces Rule A/B/E/F compliance, reduced motion, keyboard accessibility, and clean mount in PortalStudentDetailsTab", () => {
    const root = process.cwd();
    const filesToCheck = [
      "client/src/components/portal/students/trolleyKinematics.ts",
      "client/src/components/portal/students/MechanicalTrolleyTrack.tsx",
      "client/src/components/portal/students/ScallopedBrassFrameOverlay.tsx",
      "client/src/components/portal/students/StudentMechanicalAssembly.tsx",
      "client/src/components/portal/students/StudentSelectorTray.tsx",
      "client/src/components/portal/students/StudentProfileCardBody.tsx",
      "client/src/components/portal/students/AddStudentPlanDialog.tsx",
      "client/src/components/portal/students/studentProfileMapper.ts",
    ];

    for (const rel of filesToCheck) {
      const full = path.join(root, rel);
      const src = fs.readFileSync(full, "utf8");
      const lines = src.split(/\r?\n/).length;
      expect(lines, `${rel} exceeded 500-line Rule A soft limit (${lines})`).toBeLessThanOrEqual(500);
      // Rule F: never introduce forbidden terminology
      expect(src.toLowerCase()).not.toContain("master coach");
      expect(src.toLowerCase()).not.toContain("master iep coach");
    }

    const assemblySrc = fs.readFileSync(
      path.join(root, "client/src/components/portal/students/StudentMechanicalAssembly.tsx"),
      "utf8"
    );
    const trackSrc = fs.readFileSync(
      path.join(root, "client/src/components/portal/students/MechanicalTrolleyTrack.tsx"),
      "utf8"
    );
    const tabSrc = fs.readFileSync(
      path.join(root, "client/src/components/portal/PortalStudentDetailsTab.tsx"),
      "utf8"
    );

    expect(assemblySrc).toContain("ScopedErrorBoundary");
    expect(assemblySrc).toContain('data-page-id="PG-023-STU"');
    expect(assemblySrc).toContain("prefers-reduced-motion: reduce");
    expect(assemblySrc).toContain("ResizeObserver");
    expect(assemblySrc).toContain("ArrowRight");
    expect(assemblySrc).toContain("ArrowLeft");

    expect(trackSrc).toContain("spiral-rod-pattern");
    expect(trackSrc).toContain("traveling-gear-trolley");
    expect(trackSrc).toContain("trolley-occlusion-pillar-");
    expect(trackSrc).toContain("window-idler-gear-");
    expect(trackSrc).toContain("/assets/portal-students/mech-trolley-yoke.png");

    // Verify all 4K photorealistic hardware assets exist on disk
    for (const assetName of [
      "mech-antique-brass-4k.webp",
      "mech-spiral-rod-tile.png",
      "mech-trolley-yoke.png",
      "dossier-brass-gear.png",
      "dossier-slate-plate-bg.webp",
    ]) {
      const assetPath = path.join(root, "client/public/assets/portal-students", assetName);
      expect(fs.existsSync(assetPath), `Missing 4K asset ${assetName}`).toBe(true);
      expect(fs.statSync(assetPath).size).toBeGreaterThan(15_000);
    }

    expect(tabSrc).toContain("<StudentMechanicalAssembly");
    expect(tabSrc).not.toContain("<StudentDossierPlate");
    expect(tabSrc).not.toContain("<StudentSwitcherBeamOverlay");
  });
});
