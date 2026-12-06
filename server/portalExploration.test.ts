import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  computeExplorationProgress,
  EXPLORE_HERO_BG,
  findNextUnexploredModule,
  formatExploredCountLabel,
  resolveExploreModuleIcon,
} from "../client/src/components/portal/onboarding/exploreHelpers";

const ROOT = process.cwd();

describe("Portal Exploration (PG-027-S12) 4K Admiralty helpers & assets", () => {
  it("computes exploration progress, gauge knob position, and completion safely", () => {
    expect(computeExplorationProgress(["explore-portal"], 8)).toEqual({
      exploredCount: 1,
      safeTotal: 8,
      percent: 13,
      knobPercent: 13,
      isAllComplete: false,
    });

    expect(computeExplorationProgress([], 6)).toEqual({
      exploredCount: 0,
      safeTotal: 6,
      percent: 0,
      knobPercent: 4,
      isAllComplete: false,
    });

    expect(
      computeExplorationProgress(["a", "b", "c", "c", "d"], 4)
    ).toEqual({
      exploredCount: 4,
      safeTotal: 4,
      percent: 100,
      knobPercent: 96,
      isAllComplete: true,
    });

    expect(formatExploredCountLabel(3, 8)).toBe("3 of 8 areas visited");
  });

  it("finds the next unvisited portal destination and resolves 4K hardware icons", () => {
    const modules = [
      { id: "explore-portal", name: "Explore Your Portal" },
      { id: "compass", name: "Compass", tourTitle: "Your Compass" },
      { id: "communication", name: "Communication" },
      { id: "tasks", name: "Tasks" },
    ];

    expect(findNextUnexploredModule(modules, ["explore-portal"])?.id).toBe("compass");
    expect(findNextUnexploredModule(modules, ["explore-portal", "compass"])?.id).toBe(
      "communication"
    );
    expect(
      findNextUnexploredModule(modules, ["explore-portal", "compass", "communication", "tasks"])
    ).toBeNull();

    expect(resolveExploreModuleIcon("tasks")).toBe(
      "/assets/portal-explore/explore-icon-tasks.png"
    );
    expect(resolveExploreModuleIcon("files")).toBe(
      "/assets/portal-explore/explore-icon-action-center.png"
    );
    expect(resolveExploreModuleIcon("parking-lot")).toBe(
      "/assets/portal-explore/explore-icon-parking-lot.png"
    );
    expect(resolveExploreModuleIcon("unknown-id")).toBe(
      "/assets/portal-renewal/renewal-icon-advocate.png"
    );
    expect(EXPLORE_HERO_BG).toBe("/assets/portal-explore/explore-compass-hero-bg.jpg");
  });

  it("ships all required 4K Portal Exploration assets and enforces Rule A & Rule F", () => {
    const assets = [
      "client/public/assets/portal-explore/explore-compass-hero-bg.jpg",
      "client/public/assets/portal-explore/explore-icon-tasks.png",
      "client/public/assets/portal-explore/explore-icon-action-center.png",
      "client/public/assets/portal-explore/explore-icon-parking-lot.png",
      "client/public/assets/portal-renewal/renewal-icon-advocate.png",
      "client/public/assets/portal-renewal/renewal-icon-vault.png",
      "client/public/assets/portal-communication/comm-icon-portal-message.png",
      "client/public/assets/portal-tools/tools-icon-waypoint-scan.png",
      "client/public/images/admiralty-navy-patina.png",
    ];
    for (const rel of assets) {
      const full = path.join(ROOT, rel);
      expect(fs.existsSync(full), `Missing asset: ${rel}`).toBe(true);
      expect(fs.statSync(full).size).toBeGreaterThan(10_000);
    }

    const codeFiles = [
      "client/src/components/portal/onboarding/ExplorePortalExperience.tsx",
      "client/src/components/portal/onboarding/TourDiscoveryCard.tsx",
      "client/src/components/portal/onboarding/exploreHelpers.ts",
      "client/src/styles/portalExploration.css",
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
