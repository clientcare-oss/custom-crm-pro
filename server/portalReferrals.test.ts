import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildReferralShareUrl,
  extractUpcomingInvoiceId,
  formatReferralActivityDate,
  formatReferralCurrency,
  hasScheduledReferralCredit,
  normalizeReferralStats,
  REFERRAL_OFFER_DEFAULTS,
  resolveApplyCreditActionState,
} from "../client/src/components/portal/referrals/referralHelpers";

const ROOT = process.cwd();

describe("Portal Referrals (PG-023-REF) helpers & 4K assets", () => {
  it("formats currency values safely and normalizes referral stats", () => {
    expect(formatReferralCurrency(5000)).toBe("$50.00");
    expect(formatReferralCurrency(2500)).toBe("$25.00");
    expect(formatReferralCurrency(0)).toBe("$0.00");
    expect(formatReferralCurrency(-500)).toBe("$0.00");
    expect(formatReferralCurrency(Number.NaN)).toBe("$0.00");

    const normalized = normalizeReferralStats({
      referredCount: 3,
      convertedCount: 2,
      availableCreditCents: 5000,
      totalEarnedCents: 5000,
    });
    expect(normalized.availableCreditFormatted).toBe("$50.00");
    expect(normalized.pendingCreditFormatted).toBe("$0.00");
    expect(normalized.convertedCount).toBe(2);
    expect(normalized.totalUsedCents).toBe(0);
  });

  it("builds normalized shareable referral URLs", () => {
    expect(buildReferralShareUrl("https://portal.waypointadvocates.com/", " wp-demo1 ")).toBe(
      "https://portal.waypointadvocates.com/get-started?ref=WP-DEMO1"
    );
    expect(buildReferralShareUrl(undefined, undefined)).toBe(
      `${REFERRAL_OFFER_DEFAULTS.fallbackOrigin}/get-started?ref=${REFERRAL_OFFER_DEFAULTS.defaultReferralCode}`
    );
  });

  it("resolves upcoming invoice IDs and client-controlled credit action states", () => {
    expect(extractUpcomingInvoiceId({ invoice: { id: 42 }, invoiceId: 99 })).toBe(42);
    expect(extractUpcomingInvoiceId({ invoiceId: 999 })).toBe(999);
    expect(extractUpcomingInvoiceId(null)).toBeUndefined();

    expect(
      resolveApplyCreditActionState(5000, {
        hasUpcomingPayment: true,
        isPastCutoff: false,
        referralCreditAppliedCents: 0,
      })
    ).toBe("apply_ready");

    expect(
      resolveApplyCreditActionState(5000, {
        hasUpcomingPayment: true,
        creditStatus: "pending_application",
      })
    ).toBe("credit_already_scheduled");

    expect(
      hasScheduledReferralCredit({
        hasUpcomingPayment: true,
        referralCreditAppliedCents: 2500,
      })
    ).toBe(true);

    expect(
      resolveApplyCreditActionState(5000, {
        hasUpcomingPayment: true,
        isPastCutoff: true,
      })
    ).toBe("past_cutoff");

    expect(resolveApplyCreditActionState(5000, { hasUpcomingPayment: false })).toBe(
      "no_upcoming_payment"
    );
    expect(resolveApplyCreditActionState(0, { hasUpcomingPayment: true })).toBe("no_credit");
  });

  it("formats activity dates cleanly with invalid fallback", () => {
    expect(formatReferralActivityDate("2026-10-15T12:00:00.000Z")).toContain("2026");
    expect(formatReferralActivityDate("not-a-date")).toBe("—");
    expect(formatReferralActivityDate(undefined)).toBe("—");
  });

  it("ships all required 4K Referrals visual assets and enforces Rule A & Rule F", () => {
    const assets = [
      "client/public/assets/portal-referrals/referral-lighthouse-etching.png",
      "client/public/assets/portal-referrals/referral-cotton-paper.jpg",
      "client/public/assets/portal-referrals/referral-navy-linen.jpg",
    ];
    for (const rel of assets) {
      const full = path.join(ROOT, rel);
      expect(fs.existsSync(full), `Missing asset: ${rel}`).toBe(true);
      expect(fs.statSync(full).size).toBeGreaterThan(20_000);
    }

    const codeFiles = [
      "client/src/components/portal/PortalReferralsTab.tsx",
      "client/src/components/portal/ApplyReferralCreditModal.tsx",
      "client/src/components/portal/referrals/referralHelpers.ts",
      "client/src/components/portal/referrals/ReferralActivitySection.tsx",
      "client/src/styles/portalReferrals.css",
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
