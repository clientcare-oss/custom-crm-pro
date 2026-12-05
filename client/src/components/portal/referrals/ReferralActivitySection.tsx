import React from "react";
import { Share2, Clock, CheckCircle2, Undo2, ShieldCheck, Users, History } from "lucide-react";
import PageIdBadge from "@/components/PageIdBadge";
import {
  extractUpcomingInvoiceId,
  formatReferralActivityDate,
  formatReferralCurrency,
  hasScheduledReferralCredit,
  type ReferralHistoryEntry,
  type ReferralRecordEntry,
  type ReferralStats,
  type UpcomingReferralPayment,
} from "./referralHelpers";

interface ReferralActivitySectionProps {
  referralCode: string;
  referralUrl: string;
  stats: ReferralStats;
  upcomingPayment?: UpcomingReferralPayment | null;
  history: ReferralHistoryEntry[];
  referrals: ReferralRecordEntry[];
  isLoading: boolean;
  onShare: () => void;
  onCancelCredit: (invoiceId: number) => void;
  isCancelling: boolean;
}

export function ReferralActivitySection({
  referralCode,
  referralUrl,
  stats,
  upcomingPayment,
  history,
  referrals,
  isLoading,
  onShare,
  onCancelCredit,
  isCancelling,
}: ReferralActivitySectionProps) {
  const isCreditScheduled = hasScheduledReferralCredit(upcomingPayment);
  const upcomingInvoiceId = extractUpcomingInvoiceId(upcomingPayment);

  return (
    <section
      className="adm-ref-below-fold"
      aria-label="Referral details and credit ledger"
      data-testid="referral-below-fold"
    >
      {/* Scheduled Credit Banner (only visible when credit is actively queued on next invoice) */}
      {isCreditScheduled && upcomingPayment && (
        <div className="adm-ref-ledger-panel border-emerald-400/35">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <h3 className="adm-ref-ledger-title">Referral credit scheduled for next payment</h3>
              </div>
              <p className="text-xs text-[#AFC0D4]">
                Your credit will automatically reduce your upcoming Waypoint charge on{" "}
                <strong className="text-[#F4E9D2]">
                  {upcomingPayment.dueDateFormatted || upcomingPayment.paymentDateFormatted || "your next billing date"}
                </strong>
                .
              </p>
            </div>
            {typeof upcomingInvoiceId === "number" && (
              <button
                type="button"
                onClick={() => onCancelCredit(upcomingInvoiceId)}
                disabled={isCancelling}
                className="adm-ref-share-btn"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span>{isCancelling ? "Cancelling..." : "Cancel credit application"}</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#030D1E]/80 border border-[#C5A059]/20 rounded-lg p-3.5 text-xs">
            <div>
              <span className="block text-[10px] uppercase tracking-wider text-[#9FB2C9]">Regular payment</span>
              <span className="font-mono font-semibold text-[#F4E9D2] text-sm">
                {upcomingPayment.regularPlanAmountFormatted || upcomingPayment.regularAmountFormatted || "$0.00"}
              </span>
            </div>
            <div>
              <span className="block text-[10px] uppercase tracking-wider text-emerald-300/80">Credit applied</span>
              <span className="font-mono font-semibold text-emerald-300 text-sm">
                - {upcomingPayment.referralCreditAppliedFormatted || formatReferralCurrency(upcomingPayment.creditAppliedCents || 0)}
              </span>
            </div>
            <div>
              <span className="block text-[10px] uppercase tracking-wider text-[#DFBE76]">Scheduled charge</span>
              <span className="font-mono font-bold text-[#FCE7B2] text-sm">
                {upcomingPayment.scheduledChargeCents === 0
                  ? "$0.00 (Covered)"
                  : upcomingPayment.scheduledChargeFormatted || "$0.00"}
              </span>
            </div>
            <div>
              <span className="block text-[10px] uppercase tracking-wider text-[#9FB2C9]">Remaining balance</span>
              <span className="font-mono font-semibold text-[#F4E9D2] text-sm">
                {stats.availableCreditFormatted}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Personal Code & Native Share Bar */}
      <div className="adm-ref-code-strip">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="uppercase tracking-[0.14em] text-[#C5B28D] font-semibold text-[10.5px]">
            Personal referral code
          </span>
          <span className="font-mono font-bold text-[#F5D993] bg-[#0B203B] border border-[#C5A059]/35 px-2.5 py-0.5 rounded">
            {referralCode}
          </span>
          <span className="text-[#8DA5C0] font-mono truncate max-w-[340px] sm:max-w-[440px] select-all">
            {referralUrl}
          </span>
        </div>
        <button type="button" onClick={onShare} className="adm-ref-share-btn">
          <Share2 className="w-3.5 h-3.5 text-[#DFBE76]" />
          <span>Share invitation</span>
        </button>
      </div>

      {/* Two-Column Admiralty Referral & Credit Ledger */}
      <div className="adm-ref-ledger-grid">
        {/* Column 1: Invited Families (Privacy-Protected) */}
        <div className="adm-ref-ledger-panel">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-[#DFBE76]" />
              <h3 className="adm-ref-ledger-title">Your referrals</h3>
            </div>
            <span className="adm-ref-ledger-meta">
              {stats.convertedCount} converted · {referrals.length} total
            </span>
          </div>

          {isLoading ? (
            <p className="py-6 text-center text-xs text-[#8FA4BE]">Loading referral records...</p>
          ) : referrals.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#9AB0C8] border border-dashed border-[#C5A059]/20 rounded-md">
              No referrals recorded yet. Copy your referral link above to invite another family.
            </p>
          ) : (
            <div>
              {referrals.map((ref) => {
                const isRewarded = ref.status === "rewarded";
                const isQualified = ref.status === "qualified";
                return (
                  <div key={ref.id} className="adm-ref-ledger-row">
                    <div>
                      <p className="text-sm font-semibold text-[#F4E9D2]">{ref.displayName}</p>
                      <p className="text-[11.5px] text-[#9AB0C8] flex items-center gap-1.5 mt-0.5">
                        {isRewarded || isQualified ? (
                          <span>Eligible advocacy enrollment</span>
                        ) : (
                          <>
                            <Clock className="w-3 h-3 text-[#C5A059]" />
                            <span>Pending first eligible payment</span>
                          </>
                        )}
                      </p>
                    </div>
                    <span
                      className={`text-xs font-mono font-semibold px-2.5 py-0.5 rounded border ${
                        isRewarded
                          ? "text-emerald-300 bg-emerald-950/60 border-emerald-500/35"
                          : isQualified
                            ? "text-[#F5D993] bg-[#2B2212]/60 border-[#C5A059]/40"
                            : "text-[#AFC2D8] bg-[#0B203B]/70 border-[#9AB0C8]/25"
                      }`}
                    >
                      {isRewarded ? "+$25.00 credit" : isQualified ? "Qualified" : "Pending"}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Column 2: Credit Ledger */}
        <div className="adm-ref-ledger-panel">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-[#DFBE76]" />
              <h3 className="adm-ref-ledger-title">Credit activity</h3>
            </div>
            <span className="adm-ref-ledger-meta">
              Earned {formatReferralCurrency(stats.totalEarnedCents)} · Used{" "}
              {formatReferralCurrency(stats.totalUsedCents)}
            </span>
          </div>

          {history.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#9AB0C8] border border-dashed border-[#C5A059]/20 rounded-md">
              No credit transactions recorded yet.
            </p>
          ) : (
            <div>
              {history.map((tx) => {
                const isPositive = tx.amountCents > 0;
                return (
                  <div key={tx.id} className="adm-ref-ledger-row">
                    <div>
                      <p className="text-sm font-medium text-[#F4E9D2]">{tx.note}</p>
                      <p className="text-[11.5px] text-[#9AB0C8] mt-0.5">
                        {formatReferralActivityDate(tx.date)} ·{" "}
                        <span className="capitalize">{(tx.status || "recorded").replace(/_/g, " ")}</span>
                      </p>
                    </div>
                    <span
                      className={`text-xs font-mono font-semibold px-2.5 py-0.5 rounded border ${
                        isPositive
                          ? "text-emerald-300 bg-emerald-950/60 border-emerald-500/35"
                          : "text-[#F5D993] bg-[#2B2212]/60 border-[#C5A059]/40"
                      }`}
                    >
                      {tx.amountFormatted}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Quiet Policy Note & Page ID Badge */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-[11.5px] text-[#8DA3BC]">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-3.5 h-3.5 text-[#C5A059] shrink-0" />
          <span>
            Referral credits have no cash value and may be applied toward eligible Waypoint Advocates services.
          </span>
        </div>
        <PageIdBadge id="PG-023-REF" name="Referrals" />
      </div>
    </section>
  );
}
