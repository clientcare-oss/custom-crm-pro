import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  ACTION_CENTER_ICONS,
  computeActionCounts,
  DEFAULT_ACTION_ITEMS,
  filterActionItems,
  itemNeedsClientAttention,
  resolveActionCtaLabel,
  resolveActionItemIcon,
  resolveActionStatusMeta,
  resolveResponsibilityCopy,
} from "../client/src/components/portal/action-center/actionCenterTypes";

const ROOT = process.cwd();

describe("Portal Action Center (PG-023-ACT) 4K Admiralty helpers & assets", () => {
  it("computes counts and filters collaborative action dossiers accurately", () => {
    const counts = computeActionCounts(DEFAULT_ACTION_ITEMS);
    expect(counts).toEqual({
      total: 7,
      needsYou: 3,
      inProgress: 2,
      completed: 2,
    });

    expect(filterActionItems(DEFAULT_ACTION_ITEMS, "NEEDS_YOU", "")).toHaveLength(3);
    expect(filterActionItems(DEFAULT_ACTION_ITEMS, "COMPLETED", "")).toHaveLength(2);
    expect(filterActionItems(DEFAULT_ACTION_ITEMS, "IN_PROGRESS", "")).toHaveLength(5);
    expect(filterActionItems(DEFAULT_ACTION_ITEMS, "ALL", "ferpa")).toHaveLength(1);
    expect(filterActionItems(DEFAULT_ACTION_ITEMS, "ALL", "nonexistent")).toHaveLength(0);
  });

  it("resolves distinct 4K medallions, status tones, responsibility copy, and CTA labels", () => {
    const reviewItem = DEFAULT_ACTION_ITEMS[0]; // NEEDS_YOUR_REVIEW
    const draftItem = DEFAULT_ACTION_ITEMS[1]; // DRAFT_IN_PROGRESS
    const completedItem = DEFAULT_ACTION_ITEMS[3]; // COMPLETED

    expect(itemNeedsClientAttention(reviewItem)).toBe(true);
    expect(resolveActionItemIcon(reviewItem)).toBe(ACTION_CENTER_ICONS.pen);
    expect(resolveActionStatusMeta(reviewItem.status, false)).toEqual({
      label: "Needs Your Review",
      tone: "gold",
    });
    expect(resolveResponsibilityCopy(reviewItem)).toBe("Your review is needed");
    expect(resolveActionCtaLabel(reviewItem)).toBe("Review Document");

    expect(itemNeedsClientAttention(draftItem)).toBe(false);
    expect(resolveActionItemIcon(draftItem)).toBe(ACTION_CENTER_ICONS.dossier);
    expect(resolveResponsibilityCopy(draftItem)).toBe("Waypoint is working on this");

    expect(resolveActionItemIcon(completedItem)).toBe(ACTION_CENTER_ICONS.check);
    expect(resolveActionStatusMeta(completedItem.status, true)).toEqual({
      label: "Completed",
      tone: "emerald",
    });
    expect(resolveResponsibilityCopy(completedItem)).toBe("Saved in Document Vault");
    expect(resolveActionCtaLabel(completedItem)).toBe("View Final");
  });

  it("ships all required 4K Action Center assets and enforces Rule A & Rule F", () => {
    const assets = [
      "client/public/assets/portal-action-center/action-icon-fountain-pen.png",
      "client/public/assets/portal-action-center/action-icon-sealed-letter.png",
      "client/public/assets/portal-explore/explore-icon-action-center.png",
      "client/public/assets/portal-explore/explore-icon-tasks.png",
      "client/public/assets/portal-renewal/renewal-icon-vault.png",
      "client/public/assets/portal-referrals/referral-cotton-paper.jpg",
      "client/public/assets/portal-billing/billing-page-bg.jpg",
      "client/public/images/admiralty-navy-patina.png",
    ];
    for (const rel of assets) {
      const full = path.join(ROOT, rel);
      expect(fs.existsSync(full), `Missing asset: ${rel}`).toBe(true);
      expect(fs.statSync(full).size).toBeGreaterThan(10_000);
    }

    const codeFiles = [
      "client/src/components/portal/PortalActionCenterTab.tsx",
      "client/src/components/portal/action-center/actionCenterTypes.ts",
      "client/src/components/portal/action-center/ActionDetailModal.tsx",
      "client/src/components/portal/action-center/StartActionModal.tsx",
      "client/src/styles/portalActionCenter.css",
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
