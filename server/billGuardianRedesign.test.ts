import { beforeEach, describe, expect, it } from "vitest";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";
import { __resetBillGuardianMemoryForTests } from "./db/billGuardianReviews";
import { shiftMonth } from "../shared/billGuardianMath";

function makeStaffContext(userId = 701): TrpcContext {
  return {
    user: {
      id: userId,
      openId: `staff-bg-${userId}`,
      email: `advocate${userId}@waypointadvocates.com`,
      name: "Byron Honea",
      loginMethod: "clerk",
      role: "admin",
      createdAt: new Date(),
      updatedAt: new Date(),
      lastSignedIn: new Date(),
    } as any,
    req: {
      protocol: "http",
      headers: {},
    } as any,
    res: {
      clearCookie: () => {},
    } as any,
  };
}

describe("Bill Guardian PG-022 — Mechanical Month Wheel, Projections & Brass Ledger Stamp", () => {
  beforeEach(() => {
    __resetBillGuardianMemoryForTests();
  });

  async function seedCompleteScenario(caller: ReturnType<typeof appRouter.createCaller>) {
    await caller.billGuardian.addAccount({
      bankName: "Found Bank",
      accountName: "Operating Checking ****4421",
      accountType: "checking",
    });

    // 1. Cleared payment on time: Google Workspace ($60 due Dec 3, cleared Dec 3 at $60)
    await caller.billGuardian.createBill({
      vendorName: "Google Workspace",
      vendorAliases: ["GOOGLE *WORKSPACE", "GOOGLE LLC"],
      expectedAmount: "60.00",
      dueDay: 3,
      frequency: "monthly",
      category: "Software & SaaS",
      autopay: true,
      priority: "critical",
    });

    // 2. Paid charge with price increase: Quo ($25 expected due Dec 8, cleared Dec 8 at $29)
    await caller.billGuardian.createBill({
      vendorName: "Quo",
      vendorAliases: ["QUO PHONE", "OPENPHONE"],
      expectedAmount: "25.00",
      dueDay: 8,
      frequency: "monthly",
      category: "Software & SaaS",
      autopay: true,
      priority: "high",
    });

    // 3. Past-due bill: Adobe ($35 due Dec 5, no bank charge yet)
    await caller.billGuardian.createBill({
      vendorName: "Adobe Creative Cloud",
      vendorAliases: ["ADOBE *CREATIVE", "ADOBE INC"],
      expectedAmount: "35.00",
      dueDay: 5,
      frequency: "monthly",
      category: "Software & SaaS",
      autopay: false,
      priority: "medium",
    });

    // 4. Upcoming bills: Zoom ($17 due Dec 16) + Internet ($60 due Dec 28)
    await caller.billGuardian.createBill({
      vendorName: "Zoom",
      vendorAliases: ["ZOOM.US"],
      expectedAmount: "17.00",
      dueDay: 16,
      frequency: "monthly",
      category: "Software & SaaS",
      autopay: true,
      priority: "medium",
    });
    await caller.billGuardian.createBill({
      vendorName: "Internet",
      vendorAliases: ["COMCAST BUSINESS", "XFINITY"],
      expectedAmount: "60.00",
      dueDay: 28,
      frequency: "monthly",
      category: "Utilities",
      autopay: true,
      priority: "high",
    });

    // Import December 2026 bank transactions
    await caller.billGuardian.importTransactions({
      transactions: [
        {
          description: "GOOGLE *WORKSPACE",
          amount: "60.00",
          transactionDate: "2026-12-03",
          category: "Software & SaaS",
          bankAccountId: 1,
        },
        {
          description: "QUO PHONE COMMUNICATIONS",
          amount: "29.00",
          transactionDate: "2026-12-08",
          category: "Software & SaaS",
          bankAccountId: 1,
        },
      ],
    });

    const matchRes = await caller.billGuardian.runMatching();
    expect(matchRes.ok).toBe(true);
    expect(matchRes.matched).toBe(2);
  }

  it("computes accurate projections, single-counts matched bills, separates upcoming & past due, and flags price increases on both dashboard and calendar", async () => {
    const caller = appRouter.createCaller(makeStaffContext(701));
    await seedCompleteScenario(caller);

    const dec = await caller.billGuardian.getMonthlyWorkspace({
      year: 2026,
      month: 12,
      todayIso: "2026-12-11",
    });

    // Paid = $60 (Google Workspace) + $29 (Quo actual cleared, counted ONCE!) = $89.00
    expect(dec.totals.paidCents).toBe(8900);
    // Upcoming = $17 (Zoom) + $60 (Internet) = $77.00
    expect(dec.totals.upcomingCents).toBe(7700);
    // Past due = $35 (Adobe due Dec 5)
    expect(dec.totals.pastDueCents).toBe(3500);
    // Projected = $89 + $77 + $35 = $201.00
    expect(dec.totals.projectedCents).toBe(20100);
    expect(dec.totals.projectedFormatted).toBe("$201.00");

    // Must NOT claim all bills cleared when Adobe ($35) is past due
    expect(dec.paymentStatus.tone).toBe("warning");
    expect(dec.paymentStatus.message).toContain("past due");
    expect(dec.paymentStatus.message).not.toContain("All bills due so far have cleared");

    // Most actionable open issue in plain sight is Quo (+$4)
    expect(dec.openIssueCount).toBe(2); // Quo price_increase + Adobe past_due
    const quoIssue = dec.openIssues[0];
    expect(quoIssue.issueType).toBe("price_increase");
    expect(quoIssue.headline).toBe("Quo charged $4 more than expected");
    expect(quoIssue.subtitle).toBe("Expected $25 · Charged $29");

    // Calendar entry for Quo on Dec 8 shows BOTH Paid and Review +$4, linked to exact same issueKey
    const quoCal = dec.calendarEntries.find((e) => e.vendorName === "Quo");
    expect(quoCal).toBeDefined();
    expect(quoCal?.dateIso).toBe("2026-12-08");
    expect(quoCal?.paymentState).toBe("paid");
    expect(quoCal?.amountCents).toBe(2900);
    expect(quoCal?.reviewBadge).toBe("Review +$4");
    expect(quoCal?.issueKey).toBe(quoIssue.issueKey);

    // Calendar also contains Google Workspace (Paid), Adobe (Past due), Zoom & Internet (Upcoming)
    expect(dec.calendarEntries.find((e) => e.vendorName === "Google Workspace")?.paymentState).toBe("paid");
    expect(dec.calendarEntries.find((e) => e.vendorName === "Adobe Creative Cloud")?.paymentState).toBe("past_due");
    expect(dec.calendarEntries.find((e) => e.vendorName === "Zoom")?.paymentState).toBe("upcoming");
    expect(dec.calendarEntries.find((e) => e.vendorName === "Internet")?.paymentState).toBe("upcoming");
  });

  it("shows 'All bills due so far have cleared.' ONLY when bank records exist and zero due bills remain unpaid", async () => {
    const caller = appRouter.createCaller(makeStaffContext(702));
    await seedCompleteScenario(caller);

    // Clear the past-due Adobe bill in December 2026
    await caller.billGuardian.importTransactions({
      transactions: [
        {
          description: "ADOBE *CREATIVE CLOUD",
          amount: "35.00",
          transactionDate: "2026-12-05",
          bankAccountId: 1,
        },
      ],
    });
    await caller.billGuardian.runMatching();

    const decCleared = await caller.billGuardian.getMonthlyWorkspace({
      year: 2026,
      month: 12,
      todayIso: "2026-12-11",
    });
    expect(decCleared.totals.pastDueCents).toBe(0);
    expect(decCleared.totals.paidCents).toBe(12400); // $60 + $29 + $35
    expect(decCleared.totals.upcomingCents).toBe(7700); // $17 + $60
    expect(decCleared.paymentStatus.tone).toBe("clear");
    expect(decCleared.paymentStatus.message).toBe("All bills due so far have cleared.");

    // Check November 2026 (past month with ZERO imported bank transactions) -> incomplete bank data!
    const nov = await caller.billGuardian.getMonthlyWorkspace({
      year: 2026,
      month: 11,
      todayIso: "2026-12-11",
    });
    expect(nov.paymentStatus.bankDataState).toBe("missing_for_month");
    expect(nov.paymentStatus.tone).toBe("warning");
    expect(nov.paymentStatus.message).toContain("haven't been imported for November 2026");
  });

  it("turns cleanly across a year boundary (Dec 2026 -> Jan 2027 -> Dec 2026) with synchronized totals, issues, and calendar", async () => {
    const caller = appRouter.createCaller(makeStaffContext(703));
    await seedCompleteScenario(caller);

    const next = shiftMonth(2026, 12, 1);
    expect(next).toEqual({ year: 2027, month: 1 });

    const jan2027 = await caller.billGuardian.getMonthlyWorkspace({
      year: next.year,
      month: next.month,
      todayIso: "2026-12-11",
    });

    expect(jan2027.monthKey).toBe("2027-01");
    expect(jan2027.monthLabel).toBe("January 2027");
    expect(jan2027.totals.paidCents).toBe(0);
    // Expected bills for Jan 2027: $60 + $25 + $35 + $17 + $60 = $197.00
    expect(jan2027.totals.upcomingCents).toBe(19700);
    expect(jan2027.totals.pastDueCents).toBe(0);
    expect(jan2027.totals.projectedCents).toBe(19700);
    expect(jan2027.openIssueCount).toBe(0);
    expect(jan2027.calendarEntries.every((e) => e.dateIso.startsWith("2027-01-"))).toBe(true);

    // Step back across year boundary to Dec 2026
    const back = shiftMonth(next.year, next.month, -1);
    expect(back).toEqual({ year: 2026, month: 12 });

    const decAgain = await caller.billGuardian.getMonthlyWorkspace({
      year: back.year,
      month: back.month,
      todayIso: "2026-12-11",
    });
    expect(decAgain.totals.projectedCents).toBe(20100);
    expect(decAgain.openIssueCount).toBe(2);
  });

  it("supports Follow up, stamping a review without mutating paid total or recurring price, refresh persistence, Undo, and explicit opt-in price update", async () => {
    const caller = appRouter.createCaller(makeStaffContext(704));
    await seedCompleteScenario(caller);

    const initial = await caller.billGuardian.getMonthlyWorkspace({
      year: 2026,
      month: 12,
      todayIso: "2026-12-11",
    });
    const quoIssue = initial.openIssues.find((i) => i.vendorName === "Quo")!;
    expect(quoIssue).toBeDefined();

    // 1. Follow up keeps the issue OPEN
    await caller.billGuardian.markFollowUp({
      monthKey: "2026-12",
      issueKey: quoIssue.issueKey,
      billId: quoIssue.billId,
      transactionId: quoIssue.transactionId,
      issueType: quoIssue.issueType,
      notes: "Check Quo invoice email first",
    });

    const afterFollowUp = await caller.billGuardian.getMonthlyWorkspace({
      year: 2026,
      month: 12,
      todayIso: "2026-12-11",
    });
    expect(afterFollowUp.openIssueCount).toBe(2);
    const quoAfterFu = afterFollowUp.openIssues.find((i) => i.issueKey === quoIssue.issueKey)!;
    expect(quoAfterFu.status).toBe("follow_up");
    expect(afterFollowUp.calendarEntries.find((e) => e.vendorName === "Quo")?.reviewBadge).toBe(
      "Review +$4"
    );

    // 2. Stamp reviewed (accept increase) WITHOUT updating recurring price
    const stampRes = await caller.billGuardian.stampReview({
      monthKey: "2026-12",
      issueKey: quoIssue.issueKey,
      billId: quoIssue.billId,
      transactionId: quoIssue.transactionId,
      issueType: quoIssue.issueType,
      vendorName: "Quo",
      diffCents: 400,
      resolutionCode: "accept_increase",
      updateRecurringExpectedAmount: false,
    });
    expect(stampRes.ok).toBe(true);
    expect(stampRes.priceUpdated).toBe(false);

    // 3. Simulated page refresh: verify persistence, paid total intact, recurring bill still $25, calendar updated
    const afterStamp = await caller.billGuardian.getMonthlyWorkspace({
      year: 2026,
      month: 12,
      todayIso: "2026-12-11",
    });
    expect(afterStamp.totals.paidCents).toBe(8900); // Paid total UNCHANGED!
    expect(afterStamp.openIssueCount).toBe(1); // Dropped from 2 -> 1!
    expect(afterStamp.latestReviewedIssue?.issueKey).toBe(quoIssue.issueKey);
    expect(afterStamp.latestReviewedIssue?.resolutionSummary).toBe(
      "You accepted the $4 increase."
    );
    const quoCalStamped = afterStamp.calendarEntries.find((e) => e.vendorName === "Quo")!;
    expect(quoCalStamped.paymentState).toBe("paid");
    expect(quoCalStamped.amountCents).toBe(2900);
    expect(quoCalStamped.reviewBadge).toBeNull();
    expect(quoCalStamped.reviewState).toBe("reviewed");

    // Verify Quo's recurring bill expectedAmount was NOT silently updated
    const billsAfterStamp = await caller.billGuardian.listBills();
    const quoBillAfterStamp = billsAfterStamp.find((b) => b.vendorName === "Quo")!;
    expect(quoBillAfterStamp.expectedAmount).toBe("25.00");

    // Verify original bank transaction is untouched
    const txsAfterStamp = await caller.billGuardian.listTransactions();
    const quoTx = txsAfterStamp.find((t) => t.description.includes("QUO"))!;
    expect(quoTx.amount).toBe("29.00");

    // 4. Undo review -> reopens issue & restores calendar marker across refresh
    await caller.billGuardian.undoReview({
      monthKey: "2026-12",
      issueKey: quoIssue.issueKey,
    });
    const afterUndo = await caller.billGuardian.getMonthlyWorkspace({
      year: 2026,
      month: 12,
      todayIso: "2026-12-11",
    });
    expect(afterUndo.openIssueCount).toBe(2);
    expect(afterUndo.latestReviewedIssue).toBeNull();
    expect(afterUndo.calendarEntries.find((e) => e.vendorName === "Quo")?.reviewBadge).toBe(
      "Review +$4"
    );

    // 5. Explicit opt-in recurring price update DOES update future expected price
    const optInRes = await caller.billGuardian.stampReview({
      monthKey: "2026-12",
      issueKey: quoIssue.issueKey,
      billId: quoIssue.billId,
      transactionId: quoIssue.transactionId,
      issueType: quoIssue.issueType,
      vendorName: "Quo",
      diffCents: 400,
      resolutionCode: "accept_increase",
      updateRecurringExpectedAmount: true,
      newExpectedAmount: "29.00",
    });
    expect(optInRes.priceUpdated).toBe(true);

    const billsAfterOptIn = await caller.billGuardian.listBills();
    expect(billsAfterOptIn.find((b) => b.vendorName === "Quo")?.expectedAmount).toBe("29.00");

    const jan2027Updated = await caller.billGuardian.getMonthlyWorkspace({
      year: 2027,
      month: 1,
      todayIso: "2026-12-11",
    });
    expect(jan2027Updated.totals.projectedCents).toBe(20100); // $197 + $4 increase
  });

  it("supports duplicate detection, manual 'Report an issue' on clean months, and strict per-owner isolation", async () => {
    const callerA = appRouter.createCaller(makeStaffContext(705));
    const callerB = appRouter.createCaller(makeStaffContext(706));

    await callerA.billGuardian.createBill({
      vendorName: "Google Workspace",
      vendorAliases: ["GOOGLE *WORKSPACE"],
      expectedAmount: "60.00",
      dueDay: 3,
      frequency: "monthly",
      category: "Software & SaaS",
      autopay: true,
      priority: "critical",
    });

    // Two Google Workspace charges in Dec 2026 -> duplicate detection
    await callerA.billGuardian.importTransactions({
      transactions: [
        { description: "GOOGLE *WORKSPACE", amount: "60.00", transactionDate: "2026-12-03" },
        { description: "GOOGLE *WORKSPACE", amount: "60.00", transactionDate: "2026-12-04" },
      ],
    });
    await callerA.billGuardian.runMatching();

    const decA = await callerA.billGuardian.getMonthlyWorkspace({
      year: 2026,
      month: 12,
      todayIso: "2026-12-11",
    });
    expect(decA.totals.paidCents).toBe(12000); // Both cleared bank charges counted
    expect(decA.openIssues.some((i) => i.issueType === "duplicate")).toBe(true);

    // Manual "Report an issue" on a clean future month (Jan 2027)
    const reported = await callerA.billGuardian.reportIssue({
      monthKey: "2027-01",
      title: "Verify upcoming annual seat renewal",
      description: "Check whether 2 seats should be removed before Jan 3",
      expectedAmount: "60.00",
    });
    expect(reported.ok).toBe(true);

    const janA = await callerA.billGuardian.getMonthlyWorkspace({
      year: 2027,
      month: 1,
      todayIso: "2026-12-11",
    });
    expect(janA.openIssueCount).toBe(1);
    expect(janA.openIssues[0].headline).toBe("Verify upcoming annual seat renewal");

    // User B sees completely isolated workspace (zero data from User A)
    const decB = await callerB.billGuardian.getMonthlyWorkspace({
      year: 2026,
      month: 12,
      todayIso: "2026-12-11",
    });
    expect(decB.totals.projectedCents).toBe(0);
    expect(decB.openIssueCount).toBe(0);
    expect(decB.calendarEntries.length).toBe(0);
  });
});
