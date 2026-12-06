import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildTransitionOptions,
  computeRenewalGaugePercent,
  formatDaysLeftLabel,
  formatStoredRecordsLabel,
  isValidTransitionDirective,
  RENEWAL_COPY,
} from "../client/src/components/portal/renewal/renewalHelpers";

const ROOT = process.cwd();

describe("Portal Plan Renewal (PG-023-RNW) helpers & 4K folio assets", () => {
  it("computes the 60-day brass chronometer gauge percentage safely", () => {
    expect(computeRenewalGaugePercent(48, 60)).toBe(80);
    expect(computeRenewalGaugePercent(30, 60)).toBe(50);
    expect(computeRenewalGaugePercent(0, 60)).toBe(0);
    expect(computeRenewalGaugePercent(-5, 60)).toBe(0);
    expect(computeRenewalGaugePercent(90, 60)).toBe(100);
    expect(computeRenewalGaugePercent(Number.NaN, 60)).toBe(0);
  });

  it("formats singular and plural day and record labels cleanly", () => {
    expect(formatDaysLeftLabel(48)).toBe("48 days left");
    expect(formatDaysLeftLabel(1)).toBe("1 day left");
    expect(formatDaysLeftLabel(0)).toBe("0 days left");
    expect(formatDaysLeftLabel(-3)).toBe("0 days left");

    expect(formatStoredRecordsLabel(47)).toBe("47 stored records");
    expect(formatStoredRecordsLabel(1)).toBe("1 stored record");
    expect(formatStoredRecordsLabel(0)).toBe("0 stored records");
  });

  it("validates transition directives and constructs all five continuation options", () => {
    expect(isValidTransitionDirective("renew-100")).toBe(true);
    expect(isValidTransitionDirective("renew-55")).toBe(true);
    expect(isValidTransitionDirective("tools-suite")).toBe(true);
    expect(isValidTransitionDirective("vault-only")).toBe(true);
    expect(isValidTransitionDirective("no-plan")).toBe(true);
    expect(isValidTransitionDirective("invalid")).toBe(false);
    expect(isValidTransitionDirective(null)).toBe(false);

    const options = buildTransitionOptions("October 31, 2026");
    expect(Object.keys(options)).toHaveLength(5);
    expect(options["renew-100"].price).toBe("$100.00");
    expect(options["tools-suite"].price).toBe("$35.00");
    expect(options["vault-only"].price).toBe("$15.00");
    expect(options["no-plan"].highlights[0]).toContain("October 31, 2026");
    expect(RENEWAL_COPY.coverCtaLabel).toBe("Review renewal options");
  });

  it("ships all required 4K Plan Renewal assets and enforces Rule A & Rule F", () => {
    const assets = [
      "client/public/assets/portal-renewal/renewal-linen-lighthouse-cover.jpg",
      "client/public/assets/portal-renewal/renewal-brass-clasp.png",
      "client/public/assets/portal-renewal/renewal-icon-advocate.png",
      "client/public/assets/portal-renewal/renewal-icon-vault.png",
      "client/public/assets/portal-renewal/renewal-icon-end.png",
      "client/public/assets/portal-billing/billing-page-bg.jpg",
      "client/public/assets/portal-referrals/referral-cotton-paper.jpg",
      "client/public/assets/portal-referrals/referral-navy-linen.jpg",
    ];
    for (const rel of assets) {
      const full = path.join(ROOT, rel);
      expect(fs.existsSync(full), `Missing asset: ${rel}`).toBe(true);
      expect(fs.statSync(full).size).toBeGreaterThan(20_000);
    }

    const codeFiles = [
      "client/src/components/portal/PlanTransitionExperience.tsx",
      "client/src/components/portal/renewal/renewalHelpers.ts",
      "client/src/components/portal/renewal/RenewalOptionsSection.tsx",
      "client/src/components/portal/renewal/RenewalConfirmModal.tsx",
      "client/src/styles/portalRenewal.css",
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
