import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildStudentToDossierBeamPath,
  formatDossierPhone,
} from "../client/src/components/portal/students/dossierBeamGeometry";

describe("Portal My Students — 4K Mechanical Student Dossier Plate (PG-023-STU)", () => {
  it("builds orthogonal rounded-corner photonic paths from any student LED tile into the left gear-bay port", () => {
    const tiles = [
      { name: "Liam", ledCenterX: 210 },
      { name: "Nora", ledCenterX: 600 },
      { name: "Owen", ledCenterX: 990 },
    ];

    for (const tile of tiles) {
      const result = buildStudentToDossierBeamPath({
        ledCenterX: tile.ledCenterX,
        ledExitY: 196,
        dockBottomY: 214,
        plateTopY: 244,
        plateLeftX: 44,
        portCenterX: 46,
        portCenterY: 470,
      });

      expect(result.channelY).toBeGreaterThan(214);
      expect(result.channelY).toBeLessThan(244);
      expect(result.leftChannelX).toBeLessThan(44);
      expect(result.pathD.startsWith(`M ${tile.ledCenterX} 196`)).toBe(true);
      expect(result.pathD.endsWith("L 46 470")).toBe(true);
      expect(result.pathD).toContain("Q ");
    }
  });

  it("formats phone numbers cleanly for executive ledger display", () => {
    expect(formatDossierPhone("4045550144")).toBe("404-555-0144");
    expect(formatDossierPhone("(478) 696-0726")).toBe("478-696-0726");
    expect(formatDossierPhone("14045550144")).toBe("404-555-0144");
    expect(formatDossierPhone("")).toBe("Not on file");
  });

  it("bundles 4K gear & steel-slate assets, stays modular (Rule A/B), and wires turning gears + 3D letter-fold transition", () => {
    const root = process.cwd();
    const platePath = path.join(
      root,
      "client/src/components/portal/students/StudentDossierPlate.tsx"
    );
    const beamPath = path.join(
      root,
      "client/src/components/portal/students/StudentSwitcherBeamOverlay.tsx"
    );
    const cssPath = path.join(root, "client/src/styles/studentDossierPlate.css");
    const gearAssetPath = path.join(
      root,
      "client/public/assets/portal-students/dossier-brass-gear.png"
    );
    const slateAssetPath = path.join(
      root,
      "client/public/assets/portal-students/dossier-slate-plate-bg.webp"
    );

    const plateSrc = fs.readFileSync(platePath, "utf8");
    const beamSrc = fs.readFileSync(beamPath, "utf8");
    const cssSrc = fs.readFileSync(cssPath, "utf8");

    expect(plateSrc.split(/\r?\n/).length).toBeLessThanOrEqual(500);
    expect(beamSrc.split(/\r?\n/).length).toBeLessThanOrEqual(200);
    expect(plateSrc).toContain("ScopedErrorBoundary");
    expect(plateSrc).toContain("dossier-clockwork-gears");
    expect(plateSrc).toContain("student-dossier-pad-sheet");
    expect(plateSrc).toContain("folding-out");
    expect(plateSrc).toContain("unfolding-in");
    expect(plateSrc).toContain('data-dossier-port="true"');
    expect(beamSrc).toContain("student-dossier-photonic-beam");
    expect(beamSrc).toContain("buildStudentToDossierBeamPath");
    expect(cssSrc).toContain("adm-gear-spin-cw");
    expect(cssSrc).toContain("adm-gear-spin-ccw");
    expect(cssSrc).toContain("adm-dossier-letter-fold-out");
    expect(cssSrc).toContain("adm-dossier-letter-unfold-in");
    expect(cssSrc).toContain("/assets/portal-students/dossier-slate-plate-bg.webp");

    expect(fs.existsSync(gearAssetPath)).toBe(true);
    expect(fs.statSync(gearAssetPath).size).toBeGreaterThan(20_000);
    expect(fs.existsSync(slateAssetPath)).toBe(true);
    expect(fs.statSync(slateAssetPath).size).toBeGreaterThan(20_000);
  });
});
