import React, { useState, useEffect, useMemo } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CreditCard } from "lucide-react";
import { toast } from "sonner";
import {
  extractUpcomingInvoiceId,
  formatReferralCurrency,
  type UpcomingReferralPayment,
} from "./referrals/referralHelpers";

interface ApplyReferralCreditModalProps {
  isOpen: boolean;
  onClose: () => void;
  upcomingPayment?: UpcomingReferralPayment | null;
  availableCreditCents: number;
  availableCreditFormatted: string;
  onConfirm: (amountCents: number, invoiceId?: number) => Promise<void>;
  isApplying: boolean;
}

export function ApplyReferralCreditModal({
  isOpen,
  onClose,
  upcomingPayment,
  availableCreditCents,
  availableCreditFormatted,
  onConfirm,
  isApplying,
}: ApplyReferralCreditModalProps) {
  const scheduledAmountCents = useMemo(() => {
    if (!upcomingPayment) return 0;
    return (
      upcomingPayment.regularPlanAmountCents ||
      upcomingPayment.regularAmountCents ||
      upcomingPayment.scheduledChargeCents ||
      0
    );
  }, [upcomingPayment]);

  const maxApplicableCents = useMemo(() => {
    if (scheduledAmountCents <= 0) return availableCreditCents;
    return Math.min(availableCreditCents, scheduledAmountCents);
  }, [availableCreditCents, scheduledAmountCents]);

  const [inputDollars, setInputDollars] = useState("");

  useEffect(() => {
    if (isOpen) {
      if (maxApplicableCents > 0) {
        const defaultCents = Math.min(2500, maxApplicableCents);
        setInputDollars((defaultCents / 100).toFixed(2));
      } else {
        setInputDollars("0.00");
      }
    }
  }, [isOpen, maxApplicableCents]);

  const selectedCents = useMemo(() => {
    const val = parseFloat(inputDollars);
    if (Number.isNaN(val) || val <= 0) return 0;
    return Math.round(val * 100);
  }, [inputDollars]);

  const isValidAmount = selectedCents > 0 && selectedCents <= maxApplicableCents;
  const newPaymentCents = Math.max(0, scheduledAmountCents - selectedCents);
  const remainingCreditCents = Math.max(0, availableCreditCents - selectedCents);

  const handleQuickSelect = (cents: number) => {
    const clamped = Math.min(cents, maxApplicableCents);
    setInputDollars((clamped / 100).toFixed(2));
  };

  const handleSubmit = async () => {
    if (!isValidAmount) {
      toast.error(
        `Please enter an amount between $0.01 and ${formatReferralCurrency(maxApplicableCents)}`
      );
      return;
    }
    await onConfirm(selectedCents, extractUpcomingInvoiceId(upcomingPayment));
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="bg-[#06152B] border border-[#C5A059]/45 text-[#F4EBDA] rounded-xl max-w-lg p-6 shadow-[0_22px_50px_rgba(2,8,18,0.92)]">
        <DialogHeader className="space-y-1.5">
          <DialogTitle
            className="text-xl font-semibold text-[#FFF4D4] flex items-center gap-2.5"
            style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
          >
            <CreditCard className="w-5 h-5 text-[#DFBE76]" />
            <span>Apply referral credit to next payment</span>
          </DialogTitle>
          <DialogDescription className="text-xs text-[#B6C5D8]">
            Choose how much of your available referral credit to apply toward your next eligible Waypoint payment.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {/* Summary Grid */}
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-[#030C1C] p-3.5 rounded-lg border border-[#C5A059]/25">
              <span className="text-[10px] uppercase font-semibold text-[#C6B697] tracking-[0.14em] block mb-1">
                Available credit
              </span>
              <p
                className="text-2xl font-bold text-[#FCE7B2] tabular-nums"
                style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
              >
                {availableCreditFormatted}
              </p>
            </div>
            <div className="bg-[#030C1C] p-3.5 rounded-lg border border-[#C5A059]/25">
              <span className="text-[10px] uppercase font-semibold text-[#C6B697] tracking-[0.14em] block mb-1">
                Next scheduled payment
              </span>
              <p className="text-sm font-semibold text-[#FAF3E3]">
                {upcomingPayment?.dueDateFormatted ||
                  upcomingPayment?.paymentDateFormatted ||
                  "Upcoming billing cycle"}
              </p>
              <p className="text-xs font-mono text-[#B8C7D9] mt-0.5">
                Current: {formatReferralCurrency(scheduledAmountCents)}
              </p>
            </div>
          </div>

          {/* Amount Selector */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-medium text-[#E7DEC9]">
                Apply referral credit ($)
              </Label>
              <span className="text-[11px] text-[#B6C5D8]">
                Max applicable:{" "}
                <strong className="text-[#FAF3E3] font-mono">
                  {formatReferralCurrency(maxApplicableCents)}
                </strong>
              </span>
            </div>

            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-[#DFBE76] font-semibold">
                $
              </span>
              <Input
                type="number"
                step="1"
                min="1"
                max={(maxApplicableCents / 100).toFixed(2)}
                value={inputDollars}
                onChange={(e) => setInputDollars(e.target.value)}
                placeholder="25.00"
                className="bg-[#030C1C] border-[#C5A059]/35 text-[#FAF3E3] pl-8 rounded-lg h-11 text-base font-mono focus:border-[#DFBE76]"
              />
            </div>

            {/* Quick Select Chips */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {maxApplicableCents >= 2500 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleQuickSelect(2500)}
                  className="h-7 px-2.5 text-xs bg-[#0B203B] border-[#C5A059]/35 text-[#E7DEC9] hover:text-[#FFF7E8] hover:bg-[#132E52] rounded-md"
                >
                  $25.00
                </Button>
              )}
              {maxApplicableCents >= 5000 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleQuickSelect(5000)}
                  className="h-7 px-2.5 text-xs bg-[#0B203B] border-[#C5A059]/35 text-[#E7DEC9] hover:text-[#FFF7E8] hover:bg-[#132E52] rounded-md"
                >
                  $50.00
                </Button>
              )}
              {maxApplicableCents >= 7500 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleQuickSelect(7500)}
                  className="h-7 px-2.5 text-xs bg-[#0B203B] border-[#C5A059]/35 text-[#E7DEC9] hover:text-[#FFF7E8] hover:bg-[#132E52] rounded-md"
                >
                  $75.00
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleQuickSelect(maxApplicableCents)}
                className="h-7 px-2.5 text-xs bg-[#1E190F] border-[#C5A059]/55 text-[#F4D992] hover:bg-[#2C2415] rounded-md ml-auto font-medium"
              >
                Max ({formatReferralCurrency(maxApplicableCents)})
              </Button>
            </div>
          </div>

          {/* Live Payment Preview */}
          <div className="rounded-lg bg-[#030C1C] border border-[#C5A059]/30 p-4 space-y-2.5">
            <p className="text-[10.5px] uppercase font-semibold text-[#DFBE76] tracking-[0.14em]">
              Upcoming payment preview
            </p>

            <div className="space-y-1.5 text-xs text-[#C4D1E1] divide-y divide-[#C5A059]/15">
              <div className="flex justify-between py-1">
                <span>Original scheduled amount</span>
                <span className="font-mono text-[#FAF3E3]">
                  {formatReferralCurrency(scheduledAmountCents)}
                </span>
              </div>
              <div className="flex justify-between py-1 text-emerald-300 font-semibold">
                <span>Referral credit applied</span>
                <span className="font-mono">- {formatReferralCurrency(selectedCents)}</span>
              </div>
              <div className="flex justify-between pt-2 text-sm font-bold">
                <span className="text-[#FAF3E3]">New payment amount</span>
                <span className="font-mono text-base text-[#FCE7B2]">
                  {newPaymentCents === 0
                    ? "$0.00 (Covered by credit)"
                    : formatReferralCurrency(newPaymentCents)}
                </span>
              </div>
            </div>

            <div className="pt-1 text-[11px] text-[#9EB2C8] flex justify-between">
              <span>Remaining referral credit</span>
              <span className="font-mono text-[#DFBE76] font-semibold">
                {formatReferralCurrency(remainingCreditCents)}
              </span>
            </div>
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-2 pt-3 border-t border-[#C5A059]/20">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            className="border-[#C5A059]/35 bg-[#081A33] text-[#D8C7A5] hover:bg-[#0F2749] hover:text-[#FFF7E8] rounded-md text-xs h-10"
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={handleSubmit}
            disabled={!isValidAmount || isApplying}
            className="bg-gradient-to-r from-[#DFBE77] via-[#C5A059] to-[#9E7D3B] hover:brightness-110 disabled:opacity-50 text-[#07162B] font-bold border border-[#FFE394]/50 rounded-md text-xs px-5 h-10 shadow-[0_4px_14px_rgba(0,0,0,0.65)] cursor-pointer"
          >
            {isApplying
              ? "Applying..."
              : `Confirm & apply ${formatReferralCurrency(selectedCents)}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
