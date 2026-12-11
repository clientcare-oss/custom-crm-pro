import React, { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import {
  formatMoneyCompact,
  formatMoneyDecimalString,
  formatMoneyExact,
  type BillingIssueItem,
  type BillingResolutionCode,
} from "@shared/billGuardianMath";
import { AlertCircle, Building2, Calendar, CheckCircle2, Clock, CreditCard, RotateCcw } from "lucide-react";
import { BrassLedgerStamp, ReviewedInkImpression } from "./BrassLedgerStamp";

interface ResolutionChoice {
  code: BillingResolutionCode;
  label: string;
  description: string;
}

function getResolutionChoices(issue: BillingIssueItem): ResolutionChoice[] {
  switch (issue.issueType) {
    case "price_increase":
      return [
        {
          code: "accept_increase",
          label: "Accept increase",
          description: "Approve this charge and keep the paid total intact.",
        },
        {
          code: "one_time_charge",
          label: "One-time extra charge",
          description: "Treat the difference as a one-off fee or proration.",
        },
        {
          code: "dispute_vendor",
          label: "Dispute with vendor",
          description: "Record that you are challenging the higher charge.",
        },
        {
          code: "duplicate_error",
          label: "Billing error",
          description: "Mark as an incorrect billing amount from the vendor.",
        },
      ];
    case "duplicate":
      return [
        {
          code: "duplicate_error",
          label: "Confirm duplicate charge",
          description: "Flag as a duplicate billing error for refund follow-through.",
        },
        {
          code: "dispute_vendor",
          label: "Dispute with vendor",
          description: "Record that you contacted the vendor or bank to reverse it.",
        },
        {
          code: "one_time_charge",
          label: "Separate valid charge",
          description: "Confirm both transactions were intentional this month.",
        },
      ];
    case "past_due":
      return [
        {
          code: "paid_elsewhere",
          label: "Paid through another account",
          description: "Confirm the bill was paid outside this imported statement.",
        },
        {
          code: "rescheduled_waived",
          label: "Rescheduled or waived",
          description: "Note that the vendor moved or waived this billing cycle.",
        },
        {
          code: "confirmed_resolved",
          label: "Resolved",
          description: "Mark this past-due alert as reviewed and closed.",
        },
      ];
    default:
      return [
        {
          code: "confirmed_resolved",
          label: "Confirm & resolve",
          description: "Record this billing issue as reviewed and resolved.",
        },
        {
          code: "one_time_charge",
          label: "One-time variance",
          description: "Approve as an expected one-time variance.",
        },
        {
          code: "dispute_vendor",
          label: "Dispute with vendor",
          description: "Record that you are disputing this charge with the vendor.",
        },
      ];
  }
}

interface ChargeReviewModalProps {
  issue: BillingIssueItem | null;
  open: boolean;
  onClose: () => void;
  onStampReview: (payload: {
    issue: BillingIssueItem;
    resolutionCode: BillingResolutionCode;
    notes: string;
    updateRecurringExpectedAmount: boolean;
    newExpectedAmount?: string;
  }) => Promise<void>;
  onMarkFollowUp: (payload: { issue: BillingIssueItem; notes: string }) => Promise<void>;
  onUndoReview: (issue: BillingIssueItem) => Promise<void>;
  isStamping?: boolean;
  isMarkingFollowUp?: boolean;
  isUndoing?: boolean;
}

export function ChargeReviewModal({
  issue,
  open,
  onClose,
  onStampReview,
  onMarkFollowUp,
  onUndoReview,
  isStamping = false,
  isMarkingFollowUp = false,
  isUndoing = false,
}: ChargeReviewModalProps) {
  const [selectedCode, setSelectedCode] = useState<BillingResolutionCode | null>(null);
  const [notes, setNotes] = useState("");
  const [updatePriceChecked, setUpdatePriceChecked] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [localStamped, setLocalStamped] = useState(false);
  const [animateStrike, setAnimateStrike] = useState(false);

  useEffect(() => {
    if (!issue) return;
    setSelectedCode(issue.resolutionCode ?? null);
    setNotes(issue.notes ?? "");
    setUpdatePriceChecked(false);
    setSaveError(null);
    setLocalStamped(issue.status === "reviewed");
    setAnimateStrike(false);
  }, [issue?.issueKey, open]);

  if (!issue) return null;

  const choices = getResolutionChoices(issue);
  const canUpdateRecurringPrice =
    Boolean(issue.billId) &&
    issue.expectedCents !== null &&
    issue.chargedCents !== null &&
    issue.chargedCents !== issue.expectedCents &&
    issue.chargedCents > 0;

  const isAlreadyReviewed = issue.status === "reviewed" || localStamped;

  const handleStampClick = async () => {
    if (!selectedCode || isStamping || isAlreadyReviewed) return;
    setSaveError(null);
    try {
      await onStampReview({
        issue,
        resolutionCode: selectedCode,
        notes,
        updateRecurringExpectedAmount: canUpdateRecurringPrice && updatePriceChecked,
        newExpectedAmount:
          canUpdateRecurringPrice && updatePriceChecked && issue.chargedCents !== null
            ? formatMoneyDecimalString(issue.chargedCents)
            : undefined,
      });
      setLocalStamped(true);
      setAnimateStrike(true);
      // Allow the user to see the stamp strike down and green REVIEWED impression land
      window.setTimeout(() => {
        onClose();
      }, 650);
    } catch (err: any) {
      // Preserve selection, note, and checkbox so the user can retry cleanly
      setSaveError(
        err?.message || "Could not save your review decision. Your selection was preserved — try again."
      );
    }
  };

  const handleFollowUpClick = async () => {
    if (isMarkingFollowUp) return;
    setSaveError(null);
    try {
      await onMarkFollowUp({ issue, notes });
      onClose();
    } catch (err: any) {
      setSaveError(err?.message || "Could not save follow-up status. Try again.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => !nextOpen && onClose()}>
      <DialogContent
        data-testid="bg-charge-review-modal"
        className="max-w-2xl bg-[#07162B] border border-[#C9A457]/65 text-[#FAF2DE] shadow-[0_28px_72px_rgba(0,0,0,0.92)] p-0 overflow-hidden"
      >
        <div
          className="px-5 pt-4 pb-3 border-b border-[#223F66]"
          style={{
            background: "linear-gradient(180deg, #122B47 0%, #091A31 100%)",
          }}
        >
          <DialogHeader>
            <div className="flex items-center justify-between gap-3 flex-wrap pr-6">
              <div>
                <div className="text-[11px] uppercase tracking-[0.16em] text-[#D4B062] font-semibold">
                  Billing Review · {issue.monthKey}
                </div>
                <DialogTitle
                  className="text-[20px] font-bold text-[#FAF2DE] mt-0.5"
                  style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                >
                  {issue.headline}
                </DialogTitle>
              </div>
              {issue.diffCents !== null && issue.diffCents > 0 && (
                <span className="px-2.5 py-0.5 rounded-full text-[12px] font-bold bg-[#2B1F0E] border border-[#D4B062] text-[#FFE394]">
                  +{formatMoneyExact(issue.diffCents)} over expected
                </span>
              )}
            </div>
          </DialogHeader>
        </div>

        <div className="px-5 py-3 space-y-3 max-h-[82vh] overflow-y-auto">
          {/* Bill & Bank Transaction Comparison Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="rounded-lg bg-[#000820]/85 border border-[#24436D] p-3 space-y-1">
              <div className="flex items-center gap-1.5 text-[10.5px] uppercase tracking-wider text-[#B6C8DF] font-semibold">
                <CreditCard className="w-3.5 h-3.5 text-[#D4B062]" />
                <span>Recurring Bill</span>
              </div>
              <div className="text-[15px] font-bold text-[#FAF2DE]">{issue.vendorName}</div>
              <div className="text-[12.5px] text-[#CBD8EA]">
                Expected:{" "}
                <strong className="text-[#FFE394]">
                  {issue.expectedCents !== null ? formatMoneyExact(issue.expectedCents) : "—"}
                </strong>
              </div>
              <div className="text-[11.5px] text-[#9EB4CF] flex items-center gap-1.5 flex-wrap">
                {issue.dueDateIso && (
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="w-3 h-3" />
                    Due {issue.dueDateIso}
                  </span>
                )}
                {issue.billCategory && <span>· {issue.billCategory}</span>}
                {issue.billAutopay && <span>· Autopay</span>}
              </div>
            </div>

            <div className="rounded-lg bg-[#000820]/85 border border-[#24436D] p-3 space-y-1">
              <div className="flex items-center gap-1.5 text-[10.5px] uppercase tracking-wider text-[#B6C8DF] font-semibold">
                <Building2 className="w-3.5 h-3.5 text-[#7FB3F5]" />
                <span>Related Bank Transaction</span>
              </div>
              {issue.chargedCents !== null ? (
                <>
                  <div className="text-[13.5px] font-semibold text-[#FAF2DE] truncate">
                    {issue.transactionDescription || issue.vendorName}
                  </div>
                  <div className="text-[12.5px] text-[#CBD8EA]">
                    Cleared:{" "}
                    <strong className="text-[#9EE6B8]">
                      {formatMoneyExact(issue.chargedCents)}
                    </strong>
                    <span className="ml-1.5 text-[11px] text-[#7BD9A0]">(Paid status intact)</span>
                  </div>
                  <div className="text-[11.5px] text-[#9EB4CF]">
                    Cleared on {issue.clearedDateIso || "—"}
                    {issue.bankAccountLabel ? ` · ${issue.bankAccountLabel}` : ""}
                  </div>
                </>
              ) : (
                <div className="text-[12.5px] text-[#A9BED8] pt-1">
                  No cleared bank transaction matched for this bill in {issue.monthKey}.
                </div>
              )}
            </div>
          </div>

          {/* Already Reviewed State inside Modal */}
          {isAlreadyReviewed ? (
            <div className="rounded-xl bg-[#0B223B] border border-[#2E7D5B]/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#4ADE80]" />
                  <span className="text-[14px] font-bold text-[#FAF2DE]">
                    {issue.reviewedHeadline}
                  </span>
                </div>
                <p className="text-[13px] text-[#D8E2F0]">
                  {issue.resolutionSummary || "Review decision stamped."}
                </p>
                {issue.notes && (
                  <p className="text-[12px] text-[#A9BED8] italic">Note: {issue.notes}</p>
                )}
                <div className="pt-1 flex items-center gap-3">
                  <ReviewedInkImpression compact justStamped={animateStrike} />
                  <button
                    type="button"
                    disabled={isUndoing}
                    onClick={async () => {
                      await onUndoReview(issue);
                      setLocalStamped(false);
                      setAnimateStrike(false);
                    }}
                    className="inline-flex items-center gap-1 text-[13px] font-medium text-[#EFE3C8] hover:text-[#FFE394] underline underline-offset-4 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{isUndoing ? "Undoing…" : "Undo review"}</span>
                  </button>
                </div>
              </div>
              <BrassLedgerStamp mode="display" animateStrike={animateStrike} />
            </div>
          ) : (
            <>
              {/* Resolution Choices */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[13px] font-semibold text-[#EFE3C8]">
                    Record a resolution
                  </label>
                  <span className="text-[11.5px] text-[#9EB4CF]">
                    Closing without stamping leaves this issue open.
                  </span>
                </div>
                <div
                  role="radiogroup"
                  aria-label="Billing review resolution"
                  className="grid grid-cols-1 sm:grid-cols-2 gap-2"
                >
                  {choices.map((choice) => {
                    const active = selectedCode === choice.code;
                    return (
                      <button
                        key={choice.code}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        data-testid={`bg-resolution-${choice.code}`}
                        onClick={() => {
                          setSelectedCode(choice.code);
                          setSaveError(null);
                        }}
                        className={cn(
                          "text-left rounded-lg px-3 py-2 border transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFE394]",
                          active
                            ? "bg-[#122B47] border-[#E5C16C] shadow-[0_0_0_1px_rgba(229,193,108,0.4)]"
                            : "bg-[#040E22] border-[#223F66] hover:border-[#4C709E]"
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[13px] font-bold text-[#FAF2DE]">
                            {choice.label}
                          </span>
                          <span
                            className={cn(
                              "w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0",
                              active
                                ? "border-[#FFE394] bg-[#D4B062]"
                                : "border-[#547299] bg-transparent"
                            )}
                          >
                            {active && <span className="w-1.5 h-1.5 rounded-full bg-[#07162B]" />}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#B6C8DF] mt-0.5 leading-snug">
                          {choice.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Optional Reviewer Note */}
              <div className="space-y-1">
                <label
                  htmlFor="bg-review-notes"
                  className="text-[12px] font-semibold text-[#D6E0EE]"
                >
                  Review note (optional)
                </label>
                <input
                  id="bg-review-notes"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Add context for your ledger record or follow-up…"
                  className="w-full rounded-lg bg-[#000820] border border-[#24436D] px-3 py-1.5 text-[12.5px] text-[#FAF2DE] placeholder:text-[#6680A3] focus:outline-none focus:border-[#D4B062]"
                />
              </div>

              {/* Explicit Separate Opt-In for Updating Future Recurring Expected Price */}
              {canUpdateRecurringPrice &&
                issue.expectedCents !== null &&
                issue.chargedCents !== null && (
                  <div className="rounded-lg bg-[#040F23] border border-[#2C4B74] px-3.5 py-2.5">
                    <label className="flex items-start gap-2.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={updatePriceChecked}
                        onChange={(e) => setUpdatePriceChecked(e.target.checked)}
                        data-testid="bg-update-recurring-price-checkbox"
                        className="mt-0.5 h-4 w-4 rounded border-[#C9A457] bg-[#000820] accent-[#D4B062] cursor-pointer"
                      />
                      <span className="text-[12.5px] leading-snug">
                        <span className="font-semibold text-[#FAF2DE] block">
                          Also update {issue.vendorName}&apos;s future expected price from{" "}
                          {formatMoneyCompact(issue.expectedCents)} to{" "}
                          {formatMoneyCompact(issue.chargedCents)}
                        </span>
                        <span className="text-[11.5px] text-[#9EB4CF]">
                          Optional. Stamping this review leaves the recurring bill at{" "}
                          {formatMoneyCompact(issue.expectedCents)} unless you check this box.
                        </span>
                      </span>
                    </label>
                  </div>
                )}

              {/* Inline Retryable Error Banner */}
              {saveError && (
                <div
                  role="alert"
                  className="rounded-lg bg-[#35171F] border border-[#C05663] px-3.5 py-2.5 text-[12.5px] text-[#FFD7DC] flex items-center gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 text-[#F87171]" />
                  <span>{saveError}</span>
                </div>
              )}

              {/* Footer Action Bar with Follow Up & Physical Brass Stamp */}
              <div className="pt-2 border-t border-[#1E3B63] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    disabled={isMarkingFollowUp || isStamping}
                    onClick={handleFollowUpClick}
                    data-testid="bg-follow-up-btn"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-[13px] font-semibold bg-[#102642] border border-[#3B5E8C] text-[#E3EDF9] hover:border-[#C9A457] hover:text-[#FFE394] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E6C374] cursor-pointer disabled:opacity-50 transition-colors"
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>{isMarkingFollowUp ? "Saving…" : "Follow up"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-3 py-2 text-[13px] text-[#A9BED8] hover:text-[#FAF2DE] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>

                <BrassLedgerStamp
                  mode="interactive"
                  label="Stamp reviewed"
                  disabled={!selectedCode}
                  isPending={isStamping}
                  stamped={localStamped}
                  animateStrike={animateStrike}
                  onStamp={handleStampClick}
                />
              </div>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
