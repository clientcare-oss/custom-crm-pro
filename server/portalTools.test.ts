import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildPrimaryPortalTools,
  buildSecondaryPortalTools,
  extractStudentFirstName,
  formatToolsSubtitle,
  resolveCompareTargetPath,
  TOOLS_COPY,
} from "../client/src/components/portal/tools/toolsHelpers";

const ROOT = process.cwd();

describe("Portal Tools (PG-023-TLS) helpers & 4K app icon assets", () => {
  it("extracts student first name and formats personalized subtitle cleanly", () => {
    expect(extractStudentFirstName("Liam Jenkins")).toBe("Liam");
    expect(extractStudentFirstName("  Maya  ")).toBe("Maya");
    expect(extractStudentFirstName("")).toBe("your student");
    expect(extractStudentFirstName(null)).toBe("your student");
    expect(formatToolsSubtitle("Liam Jenkins")).toBe("Choose an app for Liam.");
  });

  it("builds primary Browse apps items and secondary portal tools accurately", () => {
    const primary = buildPrimaryPortalTools();
    expect(primary).toHaveLength(2);
    expect(primary[0].title).toBe("Waypoint Scan");
    expect(primary[0].ctaLabel).toBe("Open");
    expect(primary[1].title).toBe("Waypoint Compare");
    expect(primary[1].ctaLabel).toBe("View");
    expect(TOOLS_COPY.heroCtaLabel).toBe("Open Scanner");

    const secondary = buildSecondaryPortalTools("Liam Jenkins");
    expect(secondary).toHaveLength(2);
    expect(secondary[0].description).toContain("Liam");

    expect(resolveCompareTargetPath(42, true)).toEqual({
      mode: "comparator",
      path: "/tools/iep-comparator?contactId=42",
    });
    expect(resolveCompareTargetPath(42, false)).toEqual({
      mode: "vault",
      path: "/portal?tab=smart-docs",
    });
  });

  it("ships all required 4K Tools assets and enforces Rule A & Rule F", () => {
    const assets = [
      "client/public/assets/portal-tools/tools-icon-waypoint-scan.png",
      "client/public/assets/portal-tools/tools-icon-waypoint-compare.png",
      "client/public/assets/portal-tools/tools-banner-linen-bg.jpg",
      "client/public/assets/portal-billing/billing-page-bg.jpg",
    ];
    for (const rel of assets) {
      const full = path.join(ROOT, rel);
      expect(fs.existsSync(full), `Missing asset: ${rel}`).toBe(true);
      expect(fs.statSync(full).size).toBeGreaterThan(20_000);
    }

    const codeFiles = [
      "client/src/components/portal/PortalToolsContent.tsx",
      "client/src/components/portal/tools/toolsHelpers.ts",
      "client/src/styles/portalTools.css",
    ];

    for (const rel of codeFiles) {
      const content = fs.readFileSync(path.join(ROOT, rel), "utf8");
      const lineCount = content.split(/\r?\n/).length;
      expect(lineCount, `${rel} exceeds 500-line Rule A soft limit`).toBeLessThanOrEqual(500);
      expect(content, `${rel} violates Rule F terminology guardrail`).not.toMatch(
        /master\s+(?:iep\s+)?coach/i
      );
    }
  });
});
