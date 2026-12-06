import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_APPT_BG_TEST_SETTINGS,
  loadApptBgTestSettings,
} from "../client/src/components/compass/CompassApptBgTestEditor";

describe("Case Compass — Appointment Box Background Test Editor (PG-023-CMP)", () => {
  it("provides safe defaults when running outside browser storage", () => {
    expect(DEFAULT_APPT_BG_TEST_SETTINGS).toEqual({
      variant: "current",
      scope: "all",
      brightness: 100,
      saturate: 100,
      contrast: 100,
    });
    expect(loadApptBgTestSettings()).toEqual(DEFAULT_APPT_BG_TEST_SETTINGS);
  });

  it("bundles 4K new-blue plate & swatch assets, stays modular (Rule A/B/F), and wires live A/B toggle in CaseCompassCard", () => {
    const root = process.cwd();
    const editorPath = path.join(root, "client/src/components/compass/CompassApptBgTestEditor.tsx");
    const compassPath = path.join(root, "client/src/components/CaseCompassCard.tsx");
    const cssPath = path.join(root, "client/src/styles/caseCompass.css");
    const platePath = path.join(root, "client/public/images/compass-session-card-plate-blue-test.png");
    const swatchPath = path.join(root, "client/public/images/admiralty-blue-swatch-test.png");

    const editorSrc = fs.readFileSync(editorPath, "utf8");
    const compassSrc = fs.readFileSync(compassPath, "utf8");
    const cssSrc = fs.readFileSync(cssPath, "utf8");

    // Rule A & Rule B & Rule F
    expect(editorSrc.split(/\r?\n/).length).toBeLessThanOrEqual(500);
    expect(editorSrc).toContain("ScopedErrorBoundary");
    expect(editorSrc.toLowerCase()).not.toContain("master coach");
    expect(editorSrc).toContain("compass-bg-option-current");
    expect(editorSrc).toContain("compass-bg-option-new-blue");
    expect(editorSrc).toContain("compass-bg-quick-flip-btn");

    // Wired cleanly in CaseCompassCard + caseCompass.css
    expect(compassSrc).toContain("compass-appt-bg-test-btn");
    expect(compassSrc).toContain("CompassApptBgTestEditor");
    expect(compassSrc).toContain("data-appt-bg-mode");
    expect(cssSrc).toContain("compass-session-card-plate-blue-test.png");
    expect(cssSrc).toContain("admiralty-blue-swatch-test.png");

    // Generated 4K assets exist and are substantial
    expect(fs.existsSync(platePath)).toBe(true);
    expect(fs.statSync(platePath).size).toBeGreaterThan(80_000);
    expect(fs.existsSync(swatchPath)).toBe(true);
    expect(fs.statSync(swatchPath).size).toBeGreaterThan(30_000);
  });
});
