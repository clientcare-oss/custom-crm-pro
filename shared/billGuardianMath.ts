/**
 * shared/billGuardianMath.ts
 *
 * Pure, deterministic monthly expense projection, vendor-alias matching,
 * anomaly detection, calendar layout, and billing review state engine
 * shared by the Bill Guardian backend (server/routers/billGuardian.ts)
 * and UI (client/src/components/bill-guardian/*).
 *
 * All money math uses integer cents to prevent floating-point drift.
 */

export type BillGuardianFrequency = "monthly" | "quarterly" | "annual" | "weekly";
export type BillGuardianPriority = "critical" | "high" | "medium" | "low";
export type BillGuardianTxMatchStatus =
  | "matched"
  | "duplicate"
  | "increased"
  | "needs_review"
  | "unmatched"
  | "ignored";

export type BillingIssueType =
  | "price_increase"
  | "duplicate"
  | "needs_review"
  | "past_due"
  | "manual_issue";

export type BillingReviewStatus = "open" | "follow_up" | "reviewed";

export type BillingResolutionCode =
  | "accept_increase"
  | "one_time_charge"
  | "dispute_vendor"
  | "duplicate_error"
  | "paid_elsewhere"
  | "rescheduled_waived"
  | "confirmed_resolved";

export interface BillInputRecord {
  id: number;
  vendorName: string;
  vendorAliases?: string | string[] | null;
  expectedAmount: string | number;
  dueDay: number;
  frequency: string;
  category: string;
  autopay: boolean;
  priority: string;
  notes?: string | null;
  paymentLink?: string | null;
  paymentLinkNote?: string | null;
  manuallyPaid?: boolean;
  paymentStatus?: string | null;
  isActive?: boolean;
  createdAt?: string | Date | null;
}

export interface TransactionInputRecord {
  id: number;
  bankAccountId?: number | null;
  description: string;
  amount: string | number;
  transactionDate: string | Date;
  category?: string | null;
  matchedBillId?: number | null;
  matchStatus: string;
  matchConfidence?: number | null;
  matchNotes?: string | null;
  isManuallyVerified?: boolean;
}

export interface AccountInputRecord {
  id: number;
  bankName: string;
  accountName: string;
  accountType: string;
}

export interface ReviewDecisionRecord {
  id: number;
  ownerId: number;
  monthKey: string;
  issueKey: string;
  billId: number | null;
  transactionId: number | null;
  issueType: BillingIssueType;
  status: BillingReviewStatus;
  resolutionCode: BillingResolutionCode | null;
  resolutionSummary: string | null;
  notes: string | null;
  expectedAmount: string | null;
  chargedAmount: string | null;
  priceUpdatedFlag: boolean;
  reviewedBy: number | null;
  reviewedAt: string | null;
  undoneAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ManualIssueRecord {
  id: number;
  ownerId: number;
  monthKey: string;
  title: string;
  description: string | null;
  billId: number | null;
  transactionId: number | null;
  expectedAmount: string | null;
  chargedAmount: string | null;
  createdBy: number | null;
  createdAt: string;
}

export interface BillingIssueItem {
  issueKey: string;
  monthKey: string;
  issueType: BillingIssueType;
  status: BillingReviewStatus;
  priorityRank: number;
  vendorName: string;
  headline: string;
  reviewedHeadline: string;
  subtitle: string;
  calendarBadge: string | null;
  billId: number | null;
  transactionId: number | null;
  expectedCents: number | null;
  chargedCents: number | null;
  diffCents: number | null;
  dueDateIso: string | null;
  clearedDateIso: string | null;
  transactionDescription: string | null;
  bankAccountLabel: string | null;
  billCategory: string | null;
  billDueDay: number | null;
  billFrequency: string | null;
  billAutopay: boolean;
  resolutionCode: BillingResolutionCode | null;
  resolutionSummary: string | null;
  notes: string | null;
  priceUpdatedFlag: boolean;
  reviewedAt: string | null;
}

export interface CalendarBillEntry {
  entryKey: string;
  dateIso: string;
  dayOfMonth: number;
  billId: number | null;
  transactionId: number | null;
  vendorName: string;
  amountCents: number;
  expectedCents: number | null;
  paymentState: "paid" | "upcoming" | "past_due";
  statusLabel: "Paid" | "Upcoming" | "Past due";
  reviewBadge: string | null;
  reviewState: "none" | "open" | "follow_up" | "reviewed";
  issueKey: string | null;
  category: string;
  autopay: boolean;
  dueDateIso: string | null;
  clearedDateIso: string | null;
  transactionDescription: string | null;
}

export interface MonthlyTotals {
  projectedCents: number;
  paidCents: number;
  upcomingCents: number;
  pastDueCents: number;
  projectedFormatted: string;
  paidFormatted: string;
  upcomingFormatted: string;
  pastDueFormatted: string;
}

export interface PaymentStatusSummary {
  tone: "clear" | "warning" | "info";
  message: string;
  bankDataState: "complete" | "missing_for_month" | "future_month" | "empty";
  importedTxCount: number;
  latestTxDateIso: string | null;
  billsDueSoFarCount: number;
  pastDueBillsCount: number;
}

export interface MonthlyBillGuardianWorkspace {
  year: number;
  month: number;
  monthKey: string;
  monthLabel: string;
  todayIso: string;
  totals: MonthlyTotals;
  paymentStatus: PaymentStatusSummary;
  issues: BillingIssueItem[];
  openIssues: BillingIssueItem[];
  reviewedIssues: BillingIssueItem[];
  openIssueCount: number;
  latestReviewedIssue: BillingIssueItem | null;
  calendarEntries: CalendarBillEntry[];
  counts: {
    activeBills: number;
    monthTransactions: number;
    accounts: number;
  };
}

export interface CalendarDayCell {
  dateIso: string | null;
  dayNumber: number | null;
  isToday: boolean;
}

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

export function shiftMonth(
  year: number,
  month: number,
  delta: number
): { year: number; month: number } {
  const zeroBased = year * 12 + (month - 1) + delta;
  const nextYear = Math.floor(zeroBased / 12);
  const nextMonth = ((zeroBased % 12) + 12) % 12 + 1;
  return { year: nextYear, month: nextMonth };
}

export function formatMonthKey(year: number, month: number): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}`;
}

export function formatMonthLabel(year: number, month: number): string {
  const idx = Math.min(11, Math.max(0, month - 1));
  return `${MONTH_NAMES[idx]} ${year}`;
}

export function getDaysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function clampDueDay(year: number, month: number, dueDay: number): number {
  const maxDay = getDaysInMonth(year, month);
  const normalized = Number.isFinite(dueDay) ? Math.floor(dueDay) : 1;
  return Math.min(maxDay, Math.max(1, normalized));
}

export function extractDateIso(raw: string | Date | null | undefined): string {
  if (!raw) return "";
  if (typeof raw === "string") {
    const isoMatch = raw.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString().slice(0, 10);
    }
    return "";
  }
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return raw.toISOString().slice(0, 10);
  }
  return "";
}

export function getLocalTodayIso(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function buildCalendarGrid(
  year: number,
  month: number,
  todayIso: string
): CalendarDayCell[][] {
  const firstWeekday = new Date(Date.UTC(year, month - 1, 1)).getUTCDay(); // 0=Sun..6=Sat
  const daysInMonth = getDaysInMonth(year, month);
  const monthKey = formatMonthKey(year, month);
  const cells: CalendarDayCell[] = [];

  for (let i = 0; i < firstWeekday; i++) {
    cells.push({ dateIso: null, dayNumber: null, isToday: false });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const dateIso = `${monthKey}-${String(d).padStart(2, "0")}`;
    cells.push({
      dateIso,
      dayNumber: d,
      isToday: dateIso === todayIso,
    });
  }
  while (cells.length % 7 !== 0) {
    cells.push({ dateIso: null, dayNumber: null, isToday: false });
  }

  const weeks: CalendarDayCell[][] = [];
  for (let i = 0; i < cells.length; i += 7) {
    weeks.push(cells.slice(i, i + 7));
  }
  return weeks;
}

export function parseMoneyCents(value: string | number | null | undefined): number {
  if (value === null || value === undefined || value === "") return 0;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return 0;
    return Math.round(Math.abs(value) * 100);
  }
  const cleaned = String(value).replace(/[$,\s]/g, "");
  const num = Number(cleaned);
  if (!Number.isFinite(num)) return 0;
  return Math.round(Math.abs(num) * 100);
}

export function formatMoneyExact(cents: number): string {
  const safe = Math.max(0, Math.round(cents));
  const dollars = Math.floor(safe / 100);
  const rem = safe % 100;
  const formattedDollars = dollars.toLocaleString("en-US");
  return `$${formattedDollars}.${String(rem).padStart(2, "0")}`;
}

export function formatMoneyCompact(cents: number): string {
  const safe = Math.max(0, Math.round(cents));
  if (safe % 100 === 0) {
    return `$${Math.floor(safe / 100).toLocaleString("en-US")}`;
  }
  return formatMoneyExact(safe);
}

export function formatMoneyDecimalString(cents: number): string {
  return (Math.max(0, Math.round(cents)) / 100).toFixed(2);
}

export function parseVendorAliases(raw: string | string[] | null | undefined): string[] {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw.map((s) => String(s).trim()).filter(Boolean);
  }
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.map((s) => String(s).trim()).filter(Boolean);
    }
  } catch {
    // fallback comma-split
    return String(raw)
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

function normalizeMatchText(raw: string): string {
  return String(raw || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export interface DeterministicMatchResult {
  transactionId: number;
  billId: number | null;
  matchStatus: BillGuardianTxMatchStatus;
  confidence: number;
  notes: string;
}

/**
 * Deterministic vendor-alias, fee-increase, and duplicate matcher.
 * Runs cleanly offline (and before/alongside LLM matching) so reconciliation
 * never breaks without external AI credentials.
 */
export function runDeterministicBillMatching(
  bills: BillInputRecord[],
  transactions: TransactionInputRecord[]
): DeterministicMatchResult[] {
  const activeBills = bills.filter((b) => b.isActive !== false);
  const preparedBills = activeBills.map((bill) => {
    const tokens = [bill.vendorName, ...parseVendorAliases(bill.vendorAliases)]
      .map(normalizeMatchText)
      .filter((t) => t.length >= 2);
    return {
      bill,
      tokens,
      expectedCents: parseMoneyCents(bill.expectedAmount),
    };
  });

  // Track occurrences per (billId, YYYY-MM) to flag duplicates deterministically
  const billMonthSeen = new Map<string, number>();

  // Sort transactions chronologically so first charge is primary and 2nd+ is duplicate
  const sortedTxs = [...transactions].sort((a, b) => {
    const da = extractDateIso(a.transactionDate);
    const db = extractDateIso(b.transactionDate);
    if (da !== db) return da.localeCompare(db);
    return a.id - b.id;
  });

  const results: DeterministicMatchResult[] = [];

  for (const tx of sortedTxs) {
    if (tx.matchStatus === "ignored") {
      results.push({
        transactionId: tx.id,
        billId: tx.matchedBillId ?? null,
        matchStatus: "ignored",
        confidence: 100,
        notes: tx.matchNotes || "Ignored by user",
      });
      continue;
    }

    const txDescNorm = normalizeMatchText(tx.description);
    const txCents = parseMoneyCents(tx.amount);
    const txDateIso = extractDateIso(tx.transactionDate);
    const txMonthKey = txDateIso.slice(0, 7);

    // If manually verified, preserve bill linkage & check status
    let chosen: { bill: BillInputRecord; expectedCents: number; score: number } | null = null;

    if (tx.matchedBillId) {
      const existing = preparedBills.find((p) => p.bill.id === tx.matchedBillId);
      if (existing) {
        chosen = { bill: existing.bill, expectedCents: existing.expectedCents, score: 98 };
      }
    }

    if (!chosen) {
      for (const candidate of preparedBills) {
        let bestTokenLen = 0;
        for (const token of candidate.tokens) {
          if (txDescNorm.includes(token) || (txDescNorm.length >= 3 && token.includes(txDescNorm))) {
            if (token.length > bestTokenLen) bestTokenLen = token.length;
          }
        }
        if (bestTokenLen === 0) continue;

        const diffRatio =
          candidate.expectedCents > 0
            ? Math.abs(txCents - candidate.expectedCents) / candidate.expectedCents
            : 1;
        const score = 70 + Math.min(20, bestTokenLen * 2) + (diffRatio <= 0.02 ? 10 : diffRatio <= 0.25 ? 5 : 0);

        if (!chosen || score > chosen.score) {
          chosen = { bill: candidate.bill, expectedCents: candidate.expectedCents, score };
        }
      }
    }

    if (!chosen) {
      results.push({
        transactionId: tx.id,
        billId: null,
        matchStatus: tx.matchStatus === "needs_review" ? "needs_review" : "unmatched",
        confidence: 0,
        notes: tx.matchNotes || "No matching recurring bill found",
      });
      continue;
    }

    const seenKey = `${chosen.bill.id}:${txMonthKey}`;
    const priorCount = billMonthSeen.get(seenKey) || 0;
    billMonthSeen.set(seenKey, priorCount + 1);

    let matchStatus: BillGuardianTxMatchStatus = "matched";
    let notes = `Matched ${chosen.bill.vendorName}`;

    if (priorCount >= 1) {
      matchStatus = "duplicate";
      notes = `Possible duplicate charge for ${chosen.bill.vendorName} in ${txMonthKey}`;
    } else if (txCents > chosen.expectedCents + 1) {
      matchStatus = "increased";
      const diff = txCents - chosen.expectedCents;
      notes = `${chosen.bill.vendorName} charged ${formatMoneyCompact(diff)} more than expected (${formatMoneyCompact(chosen.expectedCents)} vs ${formatMoneyCompact(txCents)})`;
    } else if (chosen.expectedCents > 0 && txCents < chosen.expectedCents * 0.5) {
      matchStatus = "needs_review";
      notes = `Amount (${formatMoneyCompact(txCents)}) is much lower than expected (${formatMoneyCompact(chosen.expectedCents)})`;
    }

    results.push({
      transactionId: tx.id,
      billId: chosen.bill.id,
      matchStatus,
      confidence: Math.min(99, Math.round(chosen.score)),
      notes,
    });
  }

  return results;
}

export function buildResolutionSummary(
  code: BillingResolutionCode,
  vendorName: string,
  diffCents: number | null,
  customNote?: string | null
): string {
  const diffLabel = diffCents && diffCents > 0 ? formatMoneyCompact(diffCents) : null;
  switch (code) {
    case "accept_increase":
      return diffLabel
        ? `You accepted the ${diffLabel} increase.`
        : `You accepted the updated charge from ${vendorName}.`;
    case "one_time_charge":
      return diffLabel
        ? `You marked the ${diffLabel} difference as a one-time charge.`
        : `You marked this as a one-time charge.`;
    case "dispute_vendor":
      return diffLabel
        ? `You flagged the ${diffLabel} difference to dispute with ${vendorName}.`
        : `You flagged this charge to dispute with ${vendorName}.`;
    case "duplicate_error":
      return `You marked this as a duplicate or billing error from ${vendorName}.`;
    case "paid_elsewhere":
      return `You confirmed ${vendorName} was paid through another account.`;
    case "rescheduled_waived":
      return `You recorded that ${vendorName} was rescheduled or waived this month.`;
    case "confirmed_resolved":
    default:
      return customNote?.trim()
        ? customNote.trim()
        : `You reviewed and resolved this ${vendorName} item.`;
  }
}

function billAppliesToMonth(bill: BillInputRecord, year: number, month: number): boolean {
  if (bill.isActive === false) return false;
  const freq = (bill.frequency || "monthly").toLowerCase();
  if (freq === "monthly" || freq === "weekly") return true;

  const createdIso = extractDateIso(bill.createdAt);
  const anchorMonth = createdIso ? Number(createdIso.slice(5, 7)) : month;
  if (freq === "annual") {
    return anchorMonth === month;
  }
  if (freq === "quarterly") {
    return ((month - anchorMonth) % 3 + 3) % 3 === 0;
  }
  return true;
}

export function computeMonthlyBillGuardianState(params: {
  year: number;
  month: number;
  todayIso: string;
  bills: BillInputRecord[];
  transactions: TransactionInputRecord[];
  accounts: AccountInputRecord[];
  reviewDecisions: ReviewDecisionRecord[];
  manualIssues: ManualIssueRecord[];
}): MonthlyBillGuardianWorkspace {
  const {
    year,
    month,
    todayIso,
    bills,
    transactions,
    accounts,
    reviewDecisions,
    manualIssues,
  } = params;

  const monthKey = formatMonthKey(year, month);
  const monthLabel = formatMonthLabel(year, month);
  const todayYear = Number(todayIso.slice(0, 4));
  const todayMonth = Number(todayIso.slice(5, 7));
  const isFutureMonth = year > todayYear || (year === todayYear && month > todayMonth);
  const isCurrentMonth = year === todayYear && month === todayMonth;

  const accountById = new Map<number, AccountInputRecord>();
  for (const acc of accounts) accountById.set(acc.id, acc);

  const decisionByKey = new Map<string, ReviewDecisionRecord>();
  for (const d of reviewDecisions) {
    if (d.monthKey === monthKey) {
      decisionByKey.set(d.issueKey, d);
    }
  }

  const activeBills = bills.filter((b) => billAppliesToMonth(b, year, month));

  // Filter transactions strictly to the selected month (and non-ignored for math)
  const monthTransactions = transactions.filter((tx) => {
    const dIso = extractDateIso(tx.transactionDate);
    return dIso.startsWith(`${monthKey}-`);
  });

  const nonIgnoredMonthTxs = monthTransactions.filter((tx) => tx.matchStatus !== "ignored");

  // Deterministically match any unlinked transactions in this month without mutating DB
  const deterministicMatches = runDeterministicBillMatching(activeBills, nonIgnoredMonthTxs);
  const matchByTxId = new Map<number, DeterministicMatchResult>();
  for (const m of deterministicMatches) {
    matchByTxId.set(m.transactionId, m);
  }

  const txsByBillId = new Map<number, TransactionInputRecord[]>();
  const unmatchedTxs: TransactionInputRecord[] = [];

  for (const tx of nonIgnoredMonthTxs) {
    const resolvedBillId = tx.matchedBillId ?? matchByTxId.get(tx.id)?.billId ?? null;
    if (resolvedBillId && activeBills.some((b) => b.id === resolvedBillId)) {
      const list = txsByBillId.get(resolvedBillId) || [];
      list.push(tx);
      txsByBillId.set(resolvedBillId, list);
    } else {
      unmatchedTxs.push(tx);
    }
  }

  let paidCents = 0;
  let upcomingCents = 0;
  let pastDueCents = 0;
  let billsDueSoFarCount = 0;
  let pastDueBillsCount = 0;

  const issues: BillingIssueItem[] = [];
  const calendarEntries: CalendarBillEntry[] = [];

  const applyDecisionToIssue = (base: Omit<BillingIssueItem, "status" | "resolutionCode" | "resolutionSummary" | "notes" | "priceUpdatedFlag" | "reviewedAt">): BillingIssueItem => {
    const decision = decisionByKey.get(base.issueKey);
    const status: BillingReviewStatus = decision?.status || "open";
    return {
      ...base,
      status,
      resolutionCode: decision?.resolutionCode ?? null,
      resolutionSummary: decision?.resolutionSummary ?? null,
      notes: decision?.notes ?? null,
      priceUpdatedFlag: decision?.priceUpdatedFlag ?? false,
      reviewedAt: decision?.reviewedAt ?? null,
    };
  };

  for (const bill of activeBills) {
    const expectedCents = parseMoneyCents(bill.expectedAmount);
    const dueDay = clampDueDay(year, month, bill.dueDay);
    const dueDateIso = `${monthKey}-${String(dueDay).padStart(2, "0")}`;
    const isDueSoFar = dueDateIso <= todayIso;
    const isSkipped = bill.paymentStatus === "skipped";
    if (isDueSoFar && !isSkipped) {
      billsDueSoFarCount++;
    }

    const matchedTxs = (txsByBillId.get(bill.id) || []).sort((a, b) => {
      const da = extractDateIso(a.transactionDate);
      const db = extractDateIso(b.transactionDate);
      if (da !== db) return da.localeCompare(db);
      return a.id - b.id;
    });

    if (matchedTxs.length > 0) {
      // Count matched bill + cleared transaction(s) ONCE using actual cleared amount(s)
      matchedTxs.forEach((tx, idx) => {
        const chargedCents = parseMoneyCents(tx.amount);
        const clearedDateIso = extractDateIso(tx.transactionDate) || dueDateIso;
        const clearedDay = Number(clearedDateIso.slice(8, 10)) || dueDay;
        const detMatch = matchByTxId.get(tx.id);
        const effectiveMatchStatus =
          tx.matchStatus === "duplicate" || tx.matchStatus === "increased" || tx.matchStatus === "needs_review"
            ? tx.matchStatus
            : detMatch?.matchStatus || tx.matchStatus;

        paidCents += chargedCents;

        const acc = tx.bankAccountId ? accountById.get(tx.bankAccountId) : null;
        const bankAccountLabel = acc ? `${acc.bankName} · ${acc.accountName}` : null;

        let issueItem: BillingIssueItem | null = null;
        const diffCents = chargedCents - expectedCents;

        if (idx > 0 || effectiveMatchStatus === "duplicate") {
          const issueKey = `duplicate:bill:${bill.id}:tx:${tx.id}`;
          issueItem = applyDecisionToIssue({
            issueKey,
            monthKey,
            issueType: "duplicate",
            priorityRank: 20,
            vendorName: bill.vendorName,
            headline: `Possible duplicate ${bill.vendorName} charge`,
            reviewedHeadline: `${bill.vendorName} duplicate reviewed`,
            subtitle: `Expected ${formatMoneyCompact(expectedCents)} · Charged ${formatMoneyCompact(chargedCents)} again`,
            calendarBadge: "Review dup",
            billId: bill.id,
            transactionId: tx.id,
            expectedCents,
            chargedCents,
            diffCents: chargedCents,
            dueDateIso,
            clearedDateIso,
            transactionDescription: tx.description,
            bankAccountLabel,
            billCategory: bill.category,
            billDueDay: bill.dueDay,
            billFrequency: bill.frequency,
            billAutopay: Boolean(bill.autopay),
          });
          issues.push(issueItem);
        } else if (diffCents > 1 || effectiveMatchStatus === "increased") {
          const absDiff = Math.max(0, diffCents);
          const issueKey = `price_increase:bill:${bill.id}:tx:${tx.id}`;
          issueItem = applyDecisionToIssue({
            issueKey,
            monthKey,
            issueType: "price_increase",
            priorityRank: 10,
            vendorName: bill.vendorName,
            headline: `${bill.vendorName} charged ${formatMoneyCompact(absDiff)} more than expected`,
            reviewedHeadline: `${bill.vendorName} increase reviewed`,
            subtitle: `Expected ${formatMoneyCompact(expectedCents)} · Charged ${formatMoneyCompact(chargedCents)}`,
            calendarBadge: `Review +${formatMoneyCompact(absDiff)}`,
            billId: bill.id,
            transactionId: tx.id,
            expectedCents,
            chargedCents,
            diffCents: absDiff,
            dueDateIso,
            clearedDateIso,
            transactionDescription: tx.description,
            bankAccountLabel,
            billCategory: bill.category,
            billDueDay: bill.dueDay,
            billFrequency: bill.frequency,
            billAutopay: Boolean(bill.autopay),
          });
          issues.push(issueItem);
        } else if (effectiveMatchStatus === "needs_review") {
          const issueKey = `needs_review:bill:${bill.id}:tx:${tx.id}`;
          issueItem = applyDecisionToIssue({
            issueKey,
            monthKey,
            issueType: "needs_review",
            priorityRank: 30,
            vendorName: bill.vendorName,
            headline: `${bill.vendorName} charge needs review`,
            reviewedHeadline: `${bill.vendorName} charge reviewed`,
            subtitle: `Expected ${formatMoneyCompact(expectedCents)} · Charged ${formatMoneyCompact(chargedCents)}`,
            calendarBadge: "Review",
            billId: bill.id,
            transactionId: tx.id,
            expectedCents,
            chargedCents,
            diffCents,
            dueDateIso,
            clearedDateIso,
            transactionDescription: tx.description,
            bankAccountLabel,
            billCategory: bill.category,
            billDueDay: bill.dueDay,
            billFrequency: bill.frequency,
            billAutopay: Boolean(bill.autopay),
          });
          issues.push(issueItem);
        }

        const reviewState: CalendarBillEntry["reviewState"] = !issueItem
          ? "none"
          : issueItem.status === "reviewed"
            ? "reviewed"
            : issueItem.status === "follow_up"
              ? "follow_up"
              : "open";

        calendarEntries.push({
          entryKey: `bill:${bill.id}:tx:${tx.id}`,
          dateIso: clearedDateIso,
          dayOfMonth: clearedDay,
          billId: bill.id,
          transactionId: tx.id,
          vendorName: bill.vendorName,
          amountCents: chargedCents,
          expectedCents,
          paymentState: "paid",
          statusLabel: "Paid",
          reviewBadge:
            issueItem && issueItem.status !== "reviewed"
              ? issueItem.calendarBadge
              : null,
          reviewState,
          issueKey: issueItem?.issueKey ?? null,
          category: bill.category,
          autopay: Boolean(bill.autopay),
          dueDateIso,
          clearedDateIso,
          transactionDescription: tx.description,
        });
      });
      continue;
    }

    // No bank transaction matched this bill in this month
    if (isSkipped) {
      continue;
    }

    // Only honor legacy manuallyPaid / paymentStatus="paid" in the CURRENT month when no bank tx exists
    const isLegacyManualPaid =
      isCurrentMonth && (bill.manuallyPaid === true || bill.paymentStatus === "paid");

    if (isLegacyManualPaid) {
      paidCents += expectedCents;
      calendarEntries.push({
        entryKey: `bill:${bill.id}:manual-paid`,
        dateIso: dueDateIso,
        dayOfMonth: dueDay,
        billId: bill.id,
        transactionId: null,
        vendorName: bill.vendorName,
        amountCents: expectedCents,
        expectedCents,
        paymentState: "paid",
        statusLabel: "Paid",
        reviewBadge: null,
        reviewState: "none",
        issueKey: null,
        category: bill.category,
        autopay: Boolean(bill.autopay),
        dueDateIso,
        clearedDateIso: dueDateIso,
        transactionDescription: null,
      });
      continue;
    }

    const isPastDue = !isFutureMonth && dueDateIso < todayIso;
    if (isPastDue) {
      pastDueCents += expectedCents;
      pastDueBillsCount++;

      const issueKey = `past_due:bill:${bill.id}`;
      const issueItem = applyDecisionToIssue({
        issueKey,
        monthKey,
        issueType: "past_due",
        priorityRank: 45,
        vendorName: bill.vendorName,
        headline: `${bill.vendorName} hasn't cleared yet`,
        reviewedHeadline: `${bill.vendorName} past-due reviewed`,
        subtitle: `Expected ${formatMoneyCompact(expectedCents)} · Due ${dueDateIso}`,
        calendarBadge: "Past due",
        billId: bill.id,
        transactionId: null,
        expectedCents,
        chargedCents: null,
        diffCents: null,
        dueDateIso,
        clearedDateIso: null,
        transactionDescription: null,
        bankAccountLabel: null,
        billCategory: bill.category,
        billDueDay: bill.dueDay,
        billFrequency: bill.frequency,
        billAutopay: Boolean(bill.autopay),
      });
      issues.push(issueItem);

      calendarEntries.push({
        entryKey: `bill:${bill.id}:past-due`,
        dateIso: dueDateIso,
        dayOfMonth: dueDay,
        billId: bill.id,
        transactionId: null,
        vendorName: bill.vendorName,
        amountCents: expectedCents,
        expectedCents,
        paymentState: "past_due",
        statusLabel: "Past due",
        reviewBadge: issueItem.status === "reviewed" ? null : "Review",
        reviewState: issueItem.status,
        issueKey: issueItem.issueKey,
        category: bill.category,
        autopay: Boolean(bill.autopay),
        dueDateIso,
        clearedDateIso: null,
        transactionDescription: null,
      });
    } else {
      upcomingCents += expectedCents;
      calendarEntries.push({
        entryKey: `bill:${bill.id}:upcoming`,
        dateIso: dueDateIso,
        dayOfMonth: dueDay,
        billId: bill.id,
        transactionId: null,
        vendorName: bill.vendorName,
        amountCents: expectedCents,
        expectedCents,
        paymentState: "upcoming",
        statusLabel: "Upcoming",
        reviewBadge: null,
        reviewState: "none",
        issueKey: null,
        category: bill.category,
        autopay: Boolean(bill.autopay),
        dueDateIso,
        clearedDateIso: null,
        transactionDescription: null,
      });
    }
  }

  // Unmatched non-ignored cleared transactions in this month still count toward actual paid expenses
  for (const tx of unmatchedTxs) {
    const chargedCents = parseMoneyCents(tx.amount);
    const clearedDateIso = extractDateIso(tx.transactionDate);
    const clearedDay = Number(clearedDateIso.slice(8, 10)) || 1;
    paidCents += chargedCents;

    const acc = tx.bankAccountId ? accountById.get(tx.bankAccountId) : null;
    const bankAccountLabel = acc ? `${acc.bankName} · ${acc.accountName}` : null;

    let issueItem: BillingIssueItem | null = null;
    if (tx.matchStatus === "needs_review" || tx.matchStatus === "duplicate") {
      const issueKey = `needs_review:tx:${tx.id}`;
      issueItem = applyDecisionToIssue({
        issueKey,
        monthKey,
        issueType: tx.matchStatus === "duplicate" ? "duplicate" : "needs_review",
        priorityRank: 35,
        vendorName: tx.description,
        headline: `${tx.description} needs review`,
        reviewedHeadline: `${tx.description} reviewed`,
        subtitle: `Charged ${formatMoneyCompact(chargedCents)} on ${clearedDateIso}`,
        calendarBadge: "Review",
        billId: null,
        transactionId: tx.id,
        expectedCents: null,
        chargedCents,
        diffCents: null,
        dueDateIso: null,
        clearedDateIso,
        transactionDescription: tx.description,
        bankAccountLabel,
        billCategory: tx.category || "Uncategorized",
        billDueDay: null,
        billFrequency: null,
        billAutopay: false,
      });
      issues.push(issueItem);
    }

    calendarEntries.push({
      entryKey: `tx:${tx.id}:unmatched`,
      dateIso: clearedDateIso,
      dayOfMonth: clearedDay,
      billId: null,
      transactionId: tx.id,
      vendorName: tx.description,
      amountCents: chargedCents,
      expectedCents: null,
      paymentState: "paid",
      statusLabel: "Paid",
      reviewBadge:
        issueItem && issueItem.status !== "reviewed"
          ? issueItem.calendarBadge
          : null,
      reviewState: !issueItem ? "none" : issueItem.status,
      issueKey: issueItem?.issueKey ?? null,
      category: tx.category || "Uncategorized",
      autopay: false,
      dueDateIso: null,
      clearedDateIso,
      transactionDescription: tx.description,
    });
  }

  // User-reported manual issues for this month
  for (const m of manualIssues) {
    if (m.monthKey !== monthKey) continue;
    const linkedBill = m.billId ? bills.find((b) => b.id === m.billId) : null;
    const linkedTx = m.transactionId ? transactions.find((t) => t.id === m.transactionId) : null;
    const expectedCents = m.expectedAmount ? parseMoneyCents(m.expectedAmount) : null;
    const chargedCents = m.chargedAmount ? parseMoneyCents(m.chargedAmount) : null;
    const diffCents =
      expectedCents !== null && chargedCents !== null ? chargedCents - expectedCents : null;

    const issueKey = `manual:${m.id}`;
    const subtitleParts: string[] = [];
    if (expectedCents !== null) subtitleParts.push(`Expected ${formatMoneyCompact(expectedCents)}`);
    if (chargedCents !== null) subtitleParts.push(`Charged ${formatMoneyCompact(chargedCents)}`);
    const subtitle =
      subtitleParts.length > 0
        ? subtitleParts.join(" · ")
        : m.description?.trim() || `Reported for ${monthLabel}`;

    issues.push(
      applyDecisionToIssue({
        issueKey,
        monthKey,
        issueType: "manual_issue",
        priorityRank: 25,
        vendorName: linkedBill?.vendorName || m.title,
        headline: m.title,
        reviewedHeadline: `${m.title} reviewed`,
        subtitle,
        calendarBadge: "Review",
        billId: m.billId ?? null,
        transactionId: m.transactionId ?? null,
        expectedCents,
        chargedCents,
        diffCents,
        dueDateIso: linkedBill
          ? `${monthKey}-${String(clampDueDay(year, month, linkedBill.dueDay)).padStart(2, "0")}`
          : null,
        clearedDateIso: linkedTx ? extractDateIso(linkedTx.transactionDate) : null,
        transactionDescription: linkedTx?.description ?? m.description ?? null,
        bankAccountLabel: null,
        billCategory: linkedBill?.category ?? "Reported Issue",
        billDueDay: linkedBill?.dueDay ?? null,
        billFrequency: linkedBill?.frequency ?? null,
        billAutopay: Boolean(linkedBill?.autopay),
      })
    );
  }

  // Sort issues by priority rank then issueKey for stable deterministic ordering
  issues.sort((a, b) => {
    if (a.priorityRank !== b.priorityRank) return a.priorityRank - b.priorityRank;
    return a.issueKey.localeCompare(b.issueKey);
  });

  const openIssues = issues.filter((i) => i.status === "open" || i.status === "follow_up");
  const reviewedIssues = issues
    .filter((i) => i.status === "reviewed")
    .sort((a, b) => String(b.reviewedAt || "").localeCompare(String(a.reviewedAt || "")));

  // Sort calendar entries by date then open issues first then vendor name
  calendarEntries.sort((a, b) => {
    if (a.dateIso !== b.dateIso) return a.dateIso.localeCompare(b.dateIso);
    const aNeeds = a.reviewState === "open" || a.reviewState === "follow_up" ? 0 : 1;
    const bNeeds = b.reviewState === "open" || b.reviewState === "follow_up" ? 0 : 1;
    if (aNeeds !== bNeeds) return aNeeds - bNeeds;
    return a.vendorName.localeCompare(b.vendorName);
  });

  const projectedCents = paidCents + upcomingCents + pastDueCents;

  // Determine honest bank-data completeness & plain-language payment status line
  const latestTxDateIso =
    monthTransactions.length > 0
      ? monthTransactions
          .map((t) => extractDateIso(t.transactionDate))
          .filter(Boolean)
          .sort()
          .pop() || null
      : null;

  let paymentStatus: PaymentStatusSummary;
  if (isFutureMonth) {
    paymentStatus = {
      tone: "info",
      message:
        upcomingCents > 0
          ? `No bills due yet for ${monthLabel} — ${formatMoneyExact(upcomingCents)} upcoming.`
          : `No recurring bills scheduled for ${monthLabel}.`,
      bankDataState: "future_month",
      importedTxCount: monthTransactions.length,
      latestTxDateIso,
      billsDueSoFarCount,
      pastDueBillsCount,
    };
  } else if (activeBills.length === 0 && monthTransactions.length === 0) {
    paymentStatus = {
      tone: "info",
      message: `Add recurring bills or import bank transactions to track ${monthLabel}.`,
      bankDataState: "empty",
      importedTxCount: 0,
      latestTxDateIso: null,
      billsDueSoFarCount: 0,
      pastDueBillsCount: 0,
    };
  } else if (monthTransactions.length === 0 && billsDueSoFarCount > 0) {
    paymentStatus = {
      tone: "warning",
      message: `Bank transactions haven't been imported for ${monthLabel} yet — payment clearance cannot be confirmed.`,
      bankDataState: "missing_for_month",
      importedTxCount: 0,
      latestTxDateIso: null,
      billsDueSoFarCount,
      pastDueBillsCount,
    };
  } else if (pastDueBillsCount > 0) {
    paymentStatus = {
      tone: "warning",
      message:
        pastDueBillsCount === 1
          ? `1 bill due so far hasn't cleared (${formatMoneyCompact(pastDueCents)} past due).`
          : `${pastDueBillsCount} bills due so far haven't cleared (${formatMoneyCompact(pastDueCents)} past due).`,
      bankDataState: "complete",
      importedTxCount: monthTransactions.length,
      latestTxDateIso,
      billsDueSoFarCount,
      pastDueBillsCount,
    };
  } else if (monthTransactions.length > 0 && (billsDueSoFarCount > 0 || paidCents > 0)) {
    paymentStatus = {
      tone: "clear",
      message: "All bills due so far have cleared.",
      bankDataState: "complete",
      importedTxCount: monthTransactions.length,
      latestTxDateIso,
      billsDueSoFarCount,
      pastDueBillsCount: 0,
    };
  } else {
    paymentStatus = {
      tone: "info",
      message:
        upcomingCents > 0
          ? `No bills are due yet in ${monthLabel} — ${formatMoneyExact(upcomingCents)} upcoming.`
          : `No bills due yet in ${monthLabel}.`,
      bankDataState: monthTransactions.length > 0 ? "complete" : "missing_for_month",
      importedTxCount: monthTransactions.length,
      latestTxDateIso,
      billsDueSoFarCount,
      pastDueBillsCount: 0,
    };
  }

  return {
    year,
    month,
    monthKey,
    monthLabel,
    todayIso,
    totals: {
      projectedCents,
      paidCents,
      upcomingCents,
      pastDueCents,
      projectedFormatted: formatMoneyExact(projectedCents),
      paidFormatted: formatMoneyCompact(paidCents),
      upcomingFormatted: formatMoneyCompact(upcomingCents),
      pastDueFormatted: formatMoneyCompact(pastDueCents),
    },
    paymentStatus,
    issues,
    openIssues,
    reviewedIssues,
    openIssueCount: openIssues.length,
    latestReviewedIssue: reviewedIssues[0] ?? null,
    calendarEntries,
    counts: {
      activeBills: activeBills.length,
      monthTransactions: monthTransactions.length,
      accounts: accounts.length,
    },
  };
}
