import { describe, expect, it } from "vitest";
import {
  OFFER_SETUP_CATEGORIES,
  computeDecisionWindowRemainingDays,
  resolveInitialOfferCategory,
  resolveInitialOfferDeliveryMode,
} from "../client/src/components/leads/DecisionDeskPanel";
import { toValidDate } from "./services/leadJourneyActions";

describe("PG-003-DEC Decision Offer Setup Helpers", () => {
  it("defines the 4 Offer Setup plaques in exact order with 14-day decision window", () => {
    expect(OFFER_SETUP_CATEGORIES.map((c) => c.label)).toEqual([
      "Annual Advocacy",
      "Retainer",
      "Single-Use Service",
      "Custom Offer",
    ]);
    expect(OFFER_SETUP_CATEGORIES[0].paymentSelectionLabel).toBe("Client chooses in portal");
    expect(
      OFFER_SETUP_CATEGORIES.every((c) => c.decisionWindowLabel === "14 days from release")
    ).toBe(true);
  });

  it("resolves saved offerCategory or falls back from plan name/key cleanly", () => {
    expect(resolveInitialOfferCategory({ offerCategory: "retainer" }, null)).toBe("retainer");
    expect(resolveInitialOfferCategory({ offerCategory: "single_use" }, null)).toBe("single_use");
    expect(resolveInitialOfferCategory({ offerCategory: "custom_offer" }, null)).toBe(
      "custom_offer"
    );
    expect(
      resolveInitialOfferCategory({}, { selectedPlanName: "Monthly Retainer Package" })
    ).toBe("retainer");
    expect(
      resolveInitialOfferCategory({}, { selectedPlanName: "Single-Use IEP Review" })
    ).toBe("single_use");
    expect(resolveInitialOfferCategory({}, {})).toBe("annual_advocacy");
  });

  it("computes remaining days in the 14-day decision window from release timestamp", () => {
    const now = new Date("2026-12-15T12:00:00Z").getTime();
    expect(computeDecisionWindowRemainingDays(null, now)).toBeNull();
    expect(computeDecisionWindowRemainingDays("2026-12-15T10:00:00Z", now)).toBe(14);
    expect(computeDecisionWindowRemainingDays("2026-12-10T12:00:00Z", now)).toBe(9);
    expect(computeDecisionWindowRemainingDays("2026-11-20T12:00:00Z", now)).toBe(0);
  });

  it("safely rejects Drizzle Invalid Date timestamps without throwing Invalid time value", () => {
    const poisonedDrizzleDate = new Date("2026-12-04T18:30:00.000Z+0000");
    expect(Number.isNaN(poisonedDrizzleDate.getTime())).toBe(true);
    expect(toValidDate(poisonedDrizzleDate)).toBeNull();
    expect(toValidDate("not-a-date")).toBeNull();
    expect(toValidDate("")).toBeNull();
    expect(toValidDate("2026-12-04T18:30:00.000Z")?.toISOString()).toBe(
      "2026-12-04T18:30:00.000Z"
    );
  });

  it("resolves offer delivery mode slider state cleanly (walkthrough vs self_review)", () => {
    expect(resolveInitialOfferDeliveryMode({})).toBe("self_review");
    expect(resolveInitialOfferDeliveryMode({ offerDeliveryMode: "self_review" })).toBe(
      "self_review"
    );
    expect(resolveInitialOfferDeliveryMode({ offerDeliveryMode: "walkthrough" })).toBe(
      "walkthrough"
    );
  });
});
