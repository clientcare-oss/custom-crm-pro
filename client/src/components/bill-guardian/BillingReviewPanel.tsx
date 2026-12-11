import React, { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Clock, RotateCcw } from "lucide-react";
import type { BillingIssueItem } from "@shared/billGuardianMath";
import { BrassLedgerStamp, ReviewedInkImpression } from "./BrassLedgerStamp";

interface BillingReviewPanelProps {
  monthLabel: string;
  openIssues: BillingIssueItem[];
  reviewedIssues: BillingIssueItem[];
  latestReviewedIssue: BillingIssueItem | null;
  recentlyStampedIssueKey: string | null;
  onDismissStampedBanner: () => void;
  onOpenReview: (issue: BillingIssueItem) => void;
  onUndoReview: (issue: BillingIssueItem) => void;
  isUndoing?: boolean;
  onOpenReportIssue: () => void;
}

export function BillingReviewPanel({
  monthLabel,
  openIssues,
  reviewedIssues,
  latestReviewedIssue,
  recentlyStampedIssueKey,
  onDismissStampedBanner,
  onOpenReview,
  onUndoReview,
  isUndoing = false,
  onOpenReportIssue,
}: BillingReviewPanelProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [viewingReviewedKey, setViewingReviewedKey] = useState<string | null>(null);

  // Keep active index bounded whenever month or issue list changes
  useEffect(() => {
    setActiveIndex(0);
    setViewingReviewedKey(null);
  }, [monthLabel]);

  useEffect(() => {
    if (activeIndex >= openIssues.length && openIssues.length > 0) {
      setActiveIndex(0);
    }
  }, [openIssues.length, activeIndex]);

  // Determine which completed review (if any) to display
  const stampedIssueToShow =
    (recentlyStampedIssueKey
      ? reviewedIssues.find((i) => i.issueKey === recentlyStampedIssueKey)
      : null) ||
    (viewingReviewedKey
      ? reviewedIssues.find((i) => i.issueKey === viewingReviewedKey)
      : null) ||
    (openIssues.length === 0 ? latestReviewedIssue : null);

  // ── Completed Stamped State (matches Brass Ledger Stamp mockup) ─────────────
  if (stampedIssueToShow) {
    const justStamped = stampedIssueToShow.issueKey === recentlyStampedIssueKey;

    return (
      <div
        data-testid="bg-review-panel-stamped"
        className="flex items-center justify-between gap-4 h-full min-h-[126px] px-1"
      >
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[13px] font-medium tracking-wide text-[#CBD6E6]">
              Billing review
            </span>
            {openIssues.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  onDismissStampedBanner();
                  setViewingReviewedKey(null);
                }}
                className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#122B47] border border-[#C9A457]/60 text-[#FFE394] hover:border-[#FFE394] cursor-pointer transition-colors"
              >
                {openIssues.length} open {openIssues.length === 1 ? "issue" : "issues"} remaining →
              </button>
            )}
          </div>

          <h2
            data-testid="bg-stamped-headline"
            className="text-[20px] sm:text-[22px] font-bold text-[#FAF2DE] leading-snug mt-0.5"
            style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
          >
            {stampedIssueToShow.reviewedHeadline}
          </h2>

          <p
            data-testid="bg-stamped-summary"
            className="text-[13.5px] text-[#D8E2F0] mt-0.5 leading-snug"
          >
            {stampedIssueToShow.resolutionSummary || "Reviewed and recorded."}
            {stampedIssueToShow.priceUpdatedFlag && (
              <span className="ml-1.5 text-[#E8C87A]">· Future expected price updated.</span>
            )}
          </p>

          <div className="mt-3 flex items-center gap-4 flex-wrap">
            <ReviewedInkImpression justStamped={justStamped} />

            <button
              type="button"
              disabled={isUndoing}
              onClick={() => {
                setViewingReviewedKey(null);
                onUndoReview(stampedIssueToShow);
              }}
              data-testid="bg-undo-review-btn"
              className="inline-flex items-center gap-1 text-[13.5px] font-medium text-[#EFE3C8] hover:text-[#FFE394] underline underline-offset-4 decoration-[#C9A457]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E6C374] rounded px-0.5 cursor-pointer disabled:opacity-50 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{isUndoing ? "Undoing…" : "Undo"}</span>
            </button>

            <button
              type="button"
              onClick={onOpenReportIssue}
              data-testid="bg-report-issue-link"
              className="text-[13.5px] font-medium text-[#D6E0EE] hover:text-[#FFF4D4] underline underline-offset-4 decoration-[#7B96B8]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E6C374] rounded px-0.5 cursor-pointer transition-colors"
            >
              Report an issue
            </button>
          </div>
        </div>

        <BrassLedgerStamp mode="display" animateStrike={justStamped} />
      </div>
    );
  }

  // ── Open Issue State (matches Mechanical Counter mockup) ────────────────────
  if (openIssues.length > 0) {
    const activeIssue = openIssues[Math.min(activeIndex, openIssues.length - 1)];
    const actionLabel =
      activeIssue.issueType === "price_increase" ||
      activeIssue.issueType === "duplicate" ||
      activeIssue.issueType === "needs_review"
        ? "Review charge"
        : "Review issue";

    return (
      <div
        data-testid="bg-review-panel-open"
        className="flex flex-col justify-center h-full min-h-[126px] px-1"
      >
        <div className="flex items-center justify-between gap-2 mb-1">
          <div className="flex items-center gap-2">
            {openIssues.length > 1 && (
              <span
                data-testid="bg-open-issue-counter"
                className="inline-flex items-center gap-1 text-[11.5px] font-semibold px-2 py-0.5 rounded-full bg-[#091A31] border border-[#C9A457]/55 text-[#F6DA92]"
              >
                {activeIndex + 1} of {openIssues.length} open issues
              </span>
            )}
            {activeIssue.status === "follow_up" && (
              <span
                data-testid="bg-followup-badge"
                className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#1B3354] border border-[#7DA4D4]/55 text-[#CFE3FF]"
              >
                <Clock className="w-3 h-3" />
                Follow up open
              </span>
            )}
          </div>

          {openIssues.length > 1 && (
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                aria-label="Previous open issue"
                onClick={() =>
                  setActiveIndex((idx) => (idx - 1 + openIssues.length) % openIssues.length)
                }
                className="w-6 h-6 rounded border border-[#2C4B74] bg-[#071528] text-[#D7E3F3] hover:border-[#C9A457] hover:text-[#FFE394] flex items-center justify-center cursor-pointer transition-colors"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="Next open issue"
                onClick={() => setActiveIndex((idx) => (idx + 1) % openIssues.length)}
                className="w-6 h-6 rounded border border-[#2C4B74] bg-[#071528] text-[#D7E3F3] hover:border-[#C9A457] hover:text-[#FFE394] flex items-center justify-center cursor-pointer transition-colors"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        <h2
          data-testid="bg-open-issue-headline"
          className="text-[20px] sm:text-[22px] font-bold text-[#FAF2DE] leading-snug"
          style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
        >
          {activeIssue.headline}
        </h2>

        <p
          data-testid="bg-open-issue-subtitle"
          className="text-[14px] text-[#D6E0EE] mt-1 tracking-wide"
        >
          {activeIssue.subtitle}
        </p>

        <div className="mt-3.5 flex items-center gap-5 flex-wrap">
          <button
            type="button"
            onClick={() => onOpenReview(activeIssue)}
            data-testid="bg-review-charge-btn"
            className="px-6 py-2 rounded-[8px] font-bold text-[14.5px] text-[#081529] border border-[#F8E0A1] cursor-pointer transition-all hover:brightness-105 active:translate-y-[1px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFF0BA] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B1C34]"
            style={{
              background:
                "linear-gradient(180deg, #F4DA92 0%, #DBB45F 52%, #B88D3B 100%)",
              boxShadow:
                "0 4px 14px rgba(0,0,0,0.65), inset 0 1px 0 rgba(255,250,232,0.7)",
              fontFamily: "'Playfair Display', Georgia, serif",
            }}
          >
            {actionLabel}
          </button>

          <button
            type="button"
            onClick={onOpenReportIssue}
            data-testid="bg-report-issue-link"
            className="text-[14px] font-medium text-[#E5ECF5] hover:text-[#FFE394] underline underline-offset-4 decoration-[#8EA7C8]/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E6C374] rounded px-0.5 cursor-pointer transition-colors"
          >
            Report an issue
          </button>

          {latestReviewedIssue && (
            <button
              type="button"
              onClick={() => setViewingReviewedKey(latestReviewedIssue.issueKey)}
              className="text-[12px] text-[#B8CAE0] hover:text-[#FFE394] underline underline-offset-4 decoration-[#537096] cursor-pointer transition-colors"
            >
              Last stamped ({reviewedIssues.length})
            </button>
          )}
        </div>
      </div>
    );
  }

  // ── Clean / No Issues Flagged State ─────────────────────────────────────────
  return (
    <div
      data-testid="bg-review-panel-clear"
      className="flex items-center justify-between gap-4 h-full min-h-[126px] px-1"
    >
      <div className="flex-1 min-w-0">
        <div className="text-[13px] font-medium tracking-wide text-[#CBD6E6]">
          Billing review
        </div>
        <h2
          className="text-[20px] sm:text-[21px] font-bold text-[#FAF2DE] leading-snug mt-0.5"
          style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
        >
          No open billing issues
        </h2>
        <p className="text-[13.5px] text-[#C8D6E8] mt-1">
          Nothing flagged for {monthLabel}. You can still log a billing concern anytime.
        </p>
        <div className="mt-3">
          <button
            type="button"
            onClick={onOpenReportIssue}
            data-testid="bg-report-issue-link"
            className="text-[14px] font-medium text-[#EFE3C8] hover:text-[#FFE394] underline underline-offset-4 decoration-[#C9A457]/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E6C374] rounded px-0.5 cursor-pointer transition-colors"
          >
            Report an issue
          </button>
        </div>
      </div>

      <div className="opacity-85">
        <BrassLedgerStamp mode="display" />
      </div>
    </div>
  );
}
