import { describe, expect, it } from "vitest";
import {
  buildBillingLedger,
  extractLast4Digits,
  formatCardBrandLabel,
  parseCardExpiration,
  resolveUnpaidInvoices,
  WAYPOINT_ESSENTIALS_PLAN,
} from "../client/src/components/portal/billing/billingHelpers";

describe("Portal Billing & Payments — Admiralty Helpers (PG-023-MBR)", () => {
  it("formats card brands, extracts last-4 digits, and parses expiration dates safely", () => {
    expect(formatCardBrandLabel("visa")).toBe("VISA");
    expect(formatCardBrandLabel("American Express")).toBe("AMEX");
    expect(formatCardBrandLabel("mastercard")).toBe("MASTERCARD");
    expect(formatCardBrandLabel("")).toBe("VISA");

    expect(extractLast4Digits("4242 •••• •••• 9812")).toBe("9812");
    expect(extractLast4Digits("••••", "4242")).toBe("4242");

    expect(parseCardExpiration("08/28")).toEqual({ expMonth: 8, expYear: 2028 });
    expect(parseCardExpiration("12/2029")).toEqual({ expMonth: 12, expYear: 2029 });
    expect(parseCardExpiration("invalid")).toEqual({ expMonth: 8, expYear: 2028 });
  });

  it("prioritizes overdue unpaid invoices first and excludes paid/draft/cancelled records", () => {
    const unpaid = resolveUnpaidInvoices([
      { id: 1, invoiceNumber: "INV-1", status: "Paid", total: 55, amountPaid: 55 },
      { id: 2, invoiceNumber: "INV-2", status: "Draft", total: 75, amountPaid: 0 },
      {
        id: 3,
        invoiceNumber: "INV-3",
        status: "Sent",
        total: 55,
        amountPaid: 0,
        createdAt: "2026-05-01T12:00:00Z",
      },
      {
        id: 4,
        invoiceNumber: "INV-4",
        status: "Overdue",
        total: 200,
        amountPaid: 0,
        createdAt: "2026-04-15T12:00:00Z",
      },
      { id: 5, invoiceNumber: "INV-5", status: "Cancelled", total: 55, amountPaid: 0 },
    ]);

    expect(unpaid.map((i) => i.invoiceNumber)).toEqual(["INV-4", "INV-3"]);
  });

  it("merges live DB invoices ahead of default Waypoint Essentials receipts cleanly", () => {
    const ledger = buildBillingLedger(
      [
        {
          id: 99,
          invoiceNumber: "INV-2026-LIVE",
          title: "IEP Meeting Representation",
          total: 120,
          status: "Sent",
          createdAt: "2026-05-24T12:00:00Z",
        },
      ],
      "Liam Jenkins"
    );

    expect(ledger).toHaveLength(4);
    expect(ledger[0]).toMatchObject({
      id: "db-99",
      invoiceNumber: "INV-2026-LIVE",
      amount: 120,
      status: "Pending",
    });
    expect(ledger[1].status).toBe("Paid");
    expect(ledger[2].description).toContain("Liam Jenkins");
  });

  it("defines Waypoint Essentials ($55/month) cleanly and obeys Rule F (no Master Coach)", () => {
    expect(WAYPOINT_ESSENTIALS_PLAN.name).toBe("Waypoint Essentials");
    expect(WAYPOINT_ESSENTIALS_PLAN.monthlyPrice).toBe(55);
    expect(WAYPOINT_ESSENTIALS_PLAN.renewsText).toBe("Renews on the 1st of each month");

    const serialized = JSON.stringify(WAYPOINT_ESSENTIALS_PLAN).toLowerCase();
    expect(serialized).not.toContain("master coach");
    expect(serialized).not.toContain("master iep coach");
  });
});
