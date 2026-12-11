import React, { useMemo, useState } from "react";
import { useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import PageIdBadge from "@/components/PageIdBadge";
import { ScopedErrorBoundary } from "@/components/ScopedErrorBoundary";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  formatMoneyDecimalString,
  formatMoneyExact,
  formatMonthKey,
  formatMonthLabel,
  getLocalTodayIso,
  shiftMonth,
  type BillingIssueItem,
  type BillingResolutionCode,
  type CalendarBillEntry,
} from "@shared/billGuardianMath";
import { BrassExpenseCounter } from "@/components/bill-guardian/BrassExpenseCounter";
import { BillingReviewPanel } from "@/components/bill-guardian/BillingReviewPanel";
import { ChargeReviewModal } from "@/components/bill-guardian/ChargeReviewModal";
import { ReportIssueModal } from "@/components/bill-guardian/ReportIssueModal";
import { BillMonthCalendar } from "@/components/bill-guardian/BillMonthCalendar";
import {
  AccountsTab,
  AddBillDialog,
  BillsTab,
  ImportTransactionsDialog,
  TransactionsTab,
} from "@/components/bill-guardian/BillGuardianTabs";
import {
  AlertCircle,
  Check,
  ChevronLeft,
  FileText,
  Info,
  Landmark,
  Plus,
  RefreshCw,
  ShieldCheck,
  Upload,
} from "lucide-react";

type ActiveTab = "dashboard" | "bills" | "transactions" | "accounts";

function readInitialDateSelection(): {
  year: number;
  month: number;
  todayOverride?: string;
} {
  const now = new Date();
  let year = now.getFullYear();
  let month = now.getMonth() + 1;
  let todayOverride: string | undefined;

  if (typeof window !== "undefined") {
    const params = new URLSearchParams(window.location.search);
    const ym = params.get("month");
    if (ym && /^\d{4}-\d{2}$/.test(ym)) {
      const y = Number(ym.slice(0, 4));
      const m = Number(ym.slice(5, 7));
      if (y >= 2000 && y <= 2100 && m >= 1 && m <= 12) {
        year = y;
        month = m;
      }
    }
    const todayParam = params.get("today");
    if (todayParam && /^\d{4}-\d{2}-\d{2}$/.test(todayParam)) {
      todayOverride = todayParam;
    }
  }

  return { year, month, todayOverride };
}

function BillGuardianContent() {
  const [, setLocation] = useLocation();
  const initial = useMemo(() => readInitialDateSelection(), []);

  const [activeTab, setActiveTab] = useState<ActiveTab>("dashboard");
  const [selectedPeriod, setSelectedPeriod] = useState({
    year: initial.year,
    month: initial.month,
  });

  const [showAddBill, setShowAddBill] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [showReportIssue, setShowReportIssue] = useState(false);

  const [reviewingIssueKey, setReviewingIssueKey] = useState<string | null>(null);
  const [recentlyStampedIssueKey, setRecentlyStampedIssueKey] = useState<string | null>(null);
  const [inspectingEntry, setInspectingEntry] = useState<CalendarBillEntry | null>(null);

  const utils = trpc.useUtils();
  const todayIso = initial.todayOverride || getLocalTodayIso();

  const workspaceQuery = trpc.billGuardian.getMonthlyWorkspace.useQuery(
    {
      year: selectedPeriod.year,
      month: selectedPeriod.month,
      todayIso,
    },
    {
      placeholderData: (prev) => prev,
    }
  );

  const { data: billsList } = trpc.billGuardian.listBills.useQuery();

  const invalidateWorkspace = () => {
    utils.billGuardian.getMonthlyWorkspace.invalidate();
    utils.billGuardian.getDashboard.invalidate();
    utils.billGuardian.getAlertSummary.invalidate();
    utils.billGuardian.listBills.invalidate();
    utils.billGuardian.listTransactions.invalidate();
  };

  const stampReviewMut = trpc.billGuardian.stampReview.useMutation({
    onSuccess: (_res, vars) => {
      setRecentlyStampedIssueKey(vars.issueKey);
      invalidateWorkspace();
      toast.success("Billing review stamped ✓ REVIEWED");
    },
  });

  const markFollowUpMut = trpc.billGuardian.markFollowUp.useMutation({
    onSuccess: () => {
      invalidateWorkspace();
      toast.info("Kept open for follow-up");
    },
  });

  const undoReviewMut = trpc.billGuardian.undoReview.useMutation({
    onSuccess: () => {
      setRecentlyStampedIssueKey(null);
      invalidateWorkspace();
      toast.success("Review undone — issue reopened");
    },
    onError: (e) => toast.error(e.message || "Could not undo review"),
  });

  const reportIssueMut = trpc.billGuardian.reportIssue.useMutation({
    onSuccess: () => {
      setRecentlyStampedIssueKey(null);
      invalidateWorkspace();
      toast.success("Billing issue added for review");
    },
    onError: (e) => toast.error(e.message || "Could not report issue"),
  });

  const monthKey = formatMonthKey(selectedPeriod.year, selectedPeriod.month);
  const monthLabel = formatMonthLabel(selectedPeriod.year, selectedPeriod.month);

  const workspace = workspaceQuery.data ?? {
    year: selectedPeriod.year,
    month: selectedPeriod.month,
    monthKey,
    monthLabel,
    todayIso,
    totals: {
      projectedCents: 0,
      paidCents: 0,
      upcomingCents: 0,
      pastDueCents: 0,
      projectedFormatted: "$0.00",
      paidFormatted: "$0",
      upcomingFormatted: "$0",
      pastDueFormatted: "$0",
    },
    paymentStatus: {
      tone: "info" as const,
      message: `Loading ${monthLabel} ledger…`,
      bankDataState: "empty" as const,
      importedTxCount: 0,
      latestTxDateIso: null,
      billsDueSoFarCount: 0,
      pastDueBillsCount: 0,
    },
    issues: [] as BillingIssueItem[],
    openIssues: [] as BillingIssueItem[],
    reviewedIssues: [] as BillingIssueItem[],
    openIssueCount: 0,
    latestReviewedIssue: null as BillingIssueItem | null,
    calendarEntries: [] as CalendarBillEntry[],
    counts: { activeBills: 0, monthTransactions: 0, accounts: 0 },
  };

  const reviewingIssue = useMemo(() => {
    if (!reviewingIssueKey) return null;
    return workspace.issues.find((i) => i.issueKey === reviewingIssueKey) || null;
  }, [reviewingIssueKey, workspace.issues]);

  const handleStepMonth = (delta: number) => {
    setRecentlyStampedIssueKey(null);
    setSelectedPeriod((prev) => shiftMonth(prev.year, prev.month, delta));
  };

  const handleJumpToday = () => {
    setRecentlyStampedIssueKey(null);
    const currentY = Number(todayIso.slice(0, 4));
    const currentM = Number(todayIso.slice(5, 7));
    setSelectedPeriod({ year: currentY, month: currentM });
  };

  const handleSelectCalendarEntry = (entry: CalendarBillEntry) => {
    if (entry.issueKey) {
      const matchedIssue = workspace.issues.find((i) => i.issueKey === entry.issueKey);
      if (matchedIssue) {
        setReviewingIssueKey(matchedIssue.issueKey);
        return;
      }
    }
    setInspectingEntry(entry);
  };

  const navTabs: Array<{ id: ActiveTab; label: string; icon: React.ReactNode }> = [
    { id: "dashboard", label: "Dashboard", icon: <ShieldCheck className="w-4 h-4" /> },
    { id: "bills", label: "Recurring Bills", icon: <RefreshCw className="w-4 h-4" /> },
    { id: "transactions", label: "Transactions", icon: <FileText className="w-4 h-4" /> },
    { id: "accounts", label: "Bank Accounts", icon: <Landmark className="w-4 h-4" /> },
  ];

  return (
    <div
      data-testid="bill-guardian-page"
      className="min-h-screen w-full overflow-x-clip text-[#FAF2DE] flex flex-col"
      style={{
        backgroundColor: "#000820",
        backgroundImage:
          "radial-gradient(ellipse 90% 45% at 50% 0%, rgba(18,43,71,0.72) 0%, rgba(4,14,34,0.92) 52%, #000820 100%)",
      }}
    >
      <PageIdBadge id="PG-022" name="Bill Guardian" />

      <div className="w-full max-w-[1600px] mx-auto px-3 sm:px-5 lg:px-7 pt-2.5 pb-14 lg:pb-4 flex-1 flex flex-col">
        {/* ── Compact Full-Width Top Header ───────────────────────────────────── */}
        <header className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] items-center gap-2 pb-2">
          {/* Left: Clean Back-to-CRM Navigation (no mockup logo) */}
          <div className="flex items-center justify-between md:justify-start gap-2.5">
            <button
              type="button"
              onClick={() => setLocation("/")}
              className="group inline-flex items-center gap-1.5 text-[14px] font-medium text-[#D6E0EE] hover:text-[#FFE394] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C16C] rounded-md px-1.5 py-1 cursor-pointer transition-colors"
              title="Return to Waypoint CRM"
            >
              <ChevronLeft className="w-4 h-4 text-[#C9A457] group-hover:-translate-x-0.5 transition-transform" />
              <span>CRM</span>
            </button>

            {/* Mobile Quick Actions */}
            <div className="flex md:hidden items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowImport(true)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[12px] font-semibold bg-[#122B47] border border-[#325482] text-[#E6EFFA] cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Import</span>
              </button>
              <button
                type="button"
                onClick={() => setShowAddBill(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[12px] font-bold text-[#081529] border border-[#F8E0A1] cursor-pointer"
                style={{
                  background: "linear-gradient(180deg, #F4DA92 0%, #DBB45F 55%, #B88D3B 100%)",
                }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Bill</span>
              </button>
            </div>
          </div>

          {/* Center: Raised Champagne-Gold Serif Title with Fine Underline Ending at Title Edge */}
          <div className="flex justify-center">
            <div className="inline-flex flex-col items-center">
              <h1
                className="text-[27px] sm:text-[31px] font-bold tracking-wide leading-none pb-1 text-[#F0D388] flex items-start"
                style={{
                  fontFamily: "'Playfair Display', Georgia, serif",
                  textShadow:
                    "0 1px 0 rgba(255,248,220,0.28), 0 2px 5px rgba(0,0,0,0.9)",
                }}
              >
                <span>Bill Guardian</span>
                <span className="text-[12px] font-semibold leading-none mt-1 ml-0.5 text-[#E5C16C]">
                  ™
                </span>
              </h1>
              <span
                aria-hidden="true"
                className="block w-full h-[1.5px]"
                style={{
                  background:
                    "linear-gradient(90deg, rgba(201,164,87,0.78) 0%, #F4DA92 50%, rgba(201,164,87,0.78) 100%)",
                }}
              />
            </div>
          </div>

          {/* Right: Desktop Primary Actions */}
          <div className="hidden md:flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setShowImport(true)}
              data-testid="bg-import-transactions-btn"
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-[8px] text-[13px] font-semibold bg-[#122B47]/90 border border-[#3B5E8C] text-[#ECF3FB] hover:border-[#C9A457] hover:text-[#FFE394] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C16C] cursor-pointer transition-colors shadow-[0_3px_10px_rgba(0,0,0,0.5)]"
            >
              <Upload className="w-3.5 h-3.5 text-[#C5DAF5]" />
              <span>Import Transactions</span>
            </button>

            <button
              type="button"
              onClick={() => setShowAddBill(true)}
              data-testid="bg-add-bill-btn"
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-[8px] text-[13px] font-bold text-[#081529] border border-[#F8E0A1] hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFF0BA] cursor-pointer transition-all shadow-[0_4px_12px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,250,232,0.7)]"
              style={{
                background: "linear-gradient(180deg, #F4DA92 0%, #DBB45F 52%, #B88D3B 100%)",
              }}
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>Add Recurring Bill</span>
            </button>
          </div>
        </header>

        {/* ── Centered Navigation Tabs ────────────────────────────────────────── */}
        <nav
          aria-label="Bill Guardian sections"
          className="flex items-center justify-center gap-2 sm:gap-2.5 flex-wrap pb-2.5"
        >
          {navTabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                data-testid={`bg-tab-${tab.id}`}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "inline-flex items-center gap-2 px-4 sm:px-5 py-1.5 rounded-[8px] text-[13px] sm:text-[13.5px] font-semibold border transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C16C]",
                  isActive
                    ? "text-[#FAF2DE] border-[#6EA0DC] shadow-[0_4px_14px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(202,228,255,0.45)]"
                    : "bg-[#09182D]/90 text-[#CBD8EA] border-[#264266] hover:border-[#4D73A3] hover:text-[#FAF2DE]"
                )}
                style={
                  isActive
                    ? {
                        background:
                          "linear-gradient(180deg, #1E4472 0%, #122B47 58%, #0C2038 100%)",
                      }
                    : undefined
                }
              >
                <span className={isActive ? "text-[#F2D180]" : "text-[#9AB5D8]"}>{tab.icon}</span>
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        {/* ── Active Tab Content ──────────────────────────────────────────────── */}
        {activeTab === "dashboard" ? (
          <main className="flex-1 flex flex-col min-h-0">
            {/* Hero Split Panel: Mechanical Counter Left | Billing Review & Stamp Right */}
            <section
              aria-label="Monthly expense counter and billing review"
              className="rounded-[12px] border border-[#2C4B74] px-4 sm:px-5 py-2.5 shadow-[0_14px_34px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(182,212,248,0.12)]"
              style={{
                background:
                  "linear-gradient(180deg, rgba(18,43,71,0.92) 0%, rgba(9,26,49,0.96) 55%, rgba(5,16,33,0.98) 100%)",
              }}
            >
              <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.2fr)_1px_minmax(0,1fr)] items-center gap-4 lg:gap-6">
                <BrassExpenseCounter
                  monthKey={workspace.monthKey}
                  monthLabel={workspace.monthLabel}
                  totals={workspace.totals}
                  onStepMonth={handleStepMonth}
                  onJumpToday={handleJumpToday}
                  isLoading={workspaceQuery.isFetching}
                />

                {/* Vertical Brass Divider */}
                <div
                  aria-hidden="true"
                  className="hidden lg:block w-[1px] h-[118px]"
                  style={{
                    background:
                      "linear-gradient(180deg, transparent 0%, rgba(212,176,98,0.78) 20%, rgba(212,176,98,0.78) 80%, transparent 100%)",
                  }}
                />
                <div
                  aria-hidden="true"
                  className="lg:hidden h-[1px] w-full"
                  style={{
                    background:
                      "linear-gradient(90deg, transparent 0%, rgba(212,176,98,0.65) 50%, transparent 100%)",
                  }}
                />

                <BillingReviewPanel
                  monthLabel={workspace.monthLabel}
                  openIssues={workspace.openIssues}
                  reviewedIssues={workspace.reviewedIssues}
                  latestReviewedIssue={workspace.latestReviewedIssue}
                  recentlyStampedIssueKey={recentlyStampedIssueKey}
                  onDismissStampedBanner={() => setRecentlyStampedIssueKey(null)}
                  onOpenReview={(issue) => setReviewingIssueKey(issue.issueKey)}
                  onUndoReview={(issue) =>
                    undoReviewMut.mutate({
                      monthKey: issue.monthKey,
                      issueKey: issue.issueKey,
                    })
                  }
                  isUndoing={undoReviewMut.isPending}
                  onOpenReportIssue={() => setShowReportIssue(true)}
                />
              </div>
            </section>

            {/* Single Plain-Language Payment Status Line */}
            <div
              data-testid="bg-payment-status-line"
              className="py-2 px-1 flex items-center gap-2 text-[13.5px] font-medium"
            >
              {workspace.paymentStatus.tone === "clear" ? (
                <span
                  aria-hidden="true"
                  className="w-[17px] h-[17px] rounded-full bg-[#22C55E] text-[#041B0D] flex items-center justify-center shrink-0 shadow-[0_0_8px_rgba(34,197,94,0.45)]"
                >
                  <Check className="w-3 h-3 stroke-[3.4]" />
                </span>
              ) : workspace.paymentStatus.tone === "warning" ? (
                <AlertCircle className="w-[17px] h-[17px] text-[#F5B041] shrink-0" />
              ) : (
                <Info className="w-[17px] h-[17px] text-[#7FB3F5] shrink-0" />
              )}
              <span
                className={cn(
                  workspace.paymentStatus.tone === "clear"
                    ? "text-[#EFF4FB]"
                    : workspace.paymentStatus.tone === "warning"
                      ? "text-[#FBE1B2]"
                      : "text-[#CBD8EA]"
                )}
              >
                {workspace.paymentStatus.message}
              </span>
            </div>

            {/* Fine Full-Width Brushed-Gold Rule */}
            <div
              aria-hidden="true"
              className="w-full h-[1px] mb-2.5"
              style={{
                background:
                  "linear-gradient(90deg, rgba(212,176,98,0.85) 0%, rgba(212,176,98,0.55) 55%, rgba(212,176,98,0.85) 100%)",
              }}
            />

            {/* Full-Width 7-Column Month Calendar */}
            <BillMonthCalendar
              year={workspace.year}
              month={workspace.month}
              monthLabel={workspace.monthLabel}
              todayIso={workspace.todayIso}
              entries={workspace.calendarEntries}
              onOpenBillRegister={() => setActiveTab("bills")}
              onSelectEntry={handleSelectCalendarEntry}
            />
          </main>
        ) : (
          <main className="flex-1 pt-1">
            {activeTab === "bills" && <BillsTab onAdd={() => setShowAddBill(true)} />}
            {activeTab === "transactions" && (
              <TransactionsTab onImport={() => setShowImport(true)} />
            )}
            {activeTab === "accounts" && <AccountsTab />}
          </main>
        )}
      </div>

      {/* ── Modals & Drawers ────────────────────────────────────────────────── */}
      <ChargeReviewModal
        issue={reviewingIssue}
        open={Boolean(reviewingIssue)}
        onClose={() => setReviewingIssueKey(null)}
        onStampReview={async ({
          issue,
          resolutionCode,
          notes,
          updateRecurringExpectedAmount,
          newExpectedAmount,
        }) => {
          await stampReviewMut.mutateAsync({
            monthKey: issue.monthKey,
            issueKey: issue.issueKey,
            billId: issue.billId,
            transactionId: issue.transactionId,
            issueType: issue.issueType,
            vendorName: issue.vendorName,
            diffCents: issue.diffCents,
            resolutionCode: resolutionCode as BillingResolutionCode,
            notes,
            expectedAmount:
              issue.expectedCents !== null
                ? formatMoneyDecimalString(issue.expectedCents)
                : null,
            chargedAmount:
              issue.chargedCents !== null
                ? formatMoneyDecimalString(issue.chargedCents)
                : null,
            updateRecurringExpectedAmount,
            newExpectedAmount,
          });
        }}
        onMarkFollowUp={async ({ issue, notes }) => {
          await markFollowUpMut.mutateAsync({
            monthKey: issue.monthKey,
            issueKey: issue.issueKey,
            billId: issue.billId,
            transactionId: issue.transactionId,
            issueType: issue.issueType,
            notes,
            expectedAmount:
              issue.expectedCents !== null
                ? formatMoneyDecimalString(issue.expectedCents)
                : null,
            chargedAmount:
              issue.chargedCents !== null
                ? formatMoneyDecimalString(issue.chargedCents)
                : null,
          });
        }}
        onUndoReview={async (issue) => {
          await undoReviewMut.mutateAsync({
            monthKey: issue.monthKey,
            issueKey: issue.issueKey,
          });
        }}
        isStamping={stampReviewMut.isPending}
        isMarkingFollowUp={markFollowUpMut.isPending}
        isUndoing={undoReviewMut.isPending}
      />

      <ReportIssueModal
        open={showReportIssue}
        monthKey={workspace.monthKey}
        monthLabel={workspace.monthLabel}
        bills={(billsList || []).map((b) => ({
          id: b.id,
          vendorName: b.vendorName,
          expectedAmount: String(b.expectedAmount),
        }))}
        onClose={() => setShowReportIssue(false)}
        onSubmit={async (payload) => {
          await reportIssueMut.mutateAsync(payload);
        }}
        isPending={reportIssueMut.isPending}
      />

      {/* Lightweight Detail Modal for Non-Issue Calendar Bills */}
      <Dialog
        open={inspectingEntry !== null}
        onOpenChange={(nextOpen) => !nextOpen && setInspectingEntry(null)}
      >
        <DialogContent className="max-w-md bg-[#07162B] border border-[#C9A457]/60 text-[#FAF2DE]">
          {inspectingEntry && (
            <>
              <DialogHeader>
                <DialogTitle
                  className="text-xl font-bold text-[#FAF2DE]"
                  style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                >
                  {inspectingEntry.vendorName}
                </DialogTitle>
              </DialogHeader>
              <div className="space-y-2.5 py-1 text-[13.5px] text-[#D6E0EE]">
                <div className="rounded-lg bg-[#000820] border border-[#24436D] p-3.5 space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-[#9EB4CF]">Amount</span>
                    <strong className="text-[#FFE394]">
                      {formatMoneyExact(inspectingEntry.amountCents)}
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#9EB4CF]">Status</span>
                    <strong className="text-[#FAF2DE]">{inspectingEntry.statusLabel}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#9EB4CF]">Date</span>
                    <span>{inspectingEntry.dateIso}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#9EB4CF]">Category</span>
                    <span>{inspectingEntry.category}</span>
                  </div>
                  {inspectingEntry.transactionDescription && (
                    <div className="pt-1 border-t border-[#1D3554] text-[12px] text-[#A9BED8]">
                      Bank entry: {inspectingEntry.transactionDescription}
                    </div>
                  )}
                </div>
              </div>
              <DialogFooter className="border-t border-[#1E3B63] pt-3">
                <button
                  type="button"
                  onClick={() => {
                    setInspectingEntry(null);
                    setShowReportIssue(true);
                  }}
                  className="px-3.5 py-2 rounded-lg text-[13px] font-semibold bg-[#122B47] border border-[#325482] text-[#E6EFFA] hover:border-[#C9A457] cursor-pointer"
                >
                  Report an issue
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setInspectingEntry(null);
                    setActiveTab("bills");
                  }}
                  className="px-4 py-2 rounded-lg text-[13px] font-bold text-[#081529] border border-[#F8E0A1] cursor-pointer"
                  style={{
                    background:
                      "linear-gradient(180deg, #F4DA92 0%, #DBB45F 52%, #B88D3B 100%)",
                  }}
                >
                  Open bill register
                </button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <AddBillDialog open={showAddBill} onClose={() => setShowAddBill(false)} />
      <ImportTransactionsDialog open={showImport} onClose={() => setShowImport(false)} />
    </div>
  );
}

export default function BillGuardian() {
  return (
    <ScopedErrorBoundary moduleName="Bill Guardian">
      <BillGuardianContent />
    </ScopedErrorBoundary>
  );
}
