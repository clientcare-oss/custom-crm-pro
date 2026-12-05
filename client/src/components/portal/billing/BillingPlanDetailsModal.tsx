import React from "react";
import { ArrowRight, CheckCircle2, ShieldCheck } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import type { BillingPlanDetails } from "./billingHelpers";

interface BillingPlanDetailsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  plan: BillingPlanDetails;
  studentName: string;
  onChangePlan: () => void;
}

/**
 * Admiralty Plan Details Modal opened from the "Plan details" button on PG-023-MBR.
 */
export function BillingPlanDetailsModal({
  open,
  onOpenChange,
  plan,
  studentName,
  onChangePlan,
}: BillingPlanDetailsModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-[#081A33] border border-[#C5A059]/45 text-white max-w-lg shadow-[0_24px_60px_rgba(0,2,12,0.92)] rounded-xl p-6">
        <DialogHeader className="border-b border-white/10 pb-3.5">
          <span className="text-[10.5px] uppercase tracking-[0.16em] text-[#C8BDA5] font-medium block">
            Current Plan · {studentName}
          </span>
          <DialogTitle className="font-serif text-2xl font-semibold text-[#FAF3E0] flex items-baseline justify-between gap-3 pt-0.5">
            <span>{plan.name}</span>
            <span className="text-xl font-serif text-[#F1D287]">
              ${plan.monthlyPrice}
              <span className="text-xs font-normal text-[#B8CCE2]"> / {plan.cadenceLabel}</span>
            </span>
          </DialogTitle>
          <DialogDescription className="text-xs text-[#B6CAE0] pt-1">
            {plan.tagline}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="rounded-lg bg-[#051224]/90 border border-[#C5A059]/25 p-4 space-y-2.5">
            <p className="text-[11px] uppercase tracking-[0.14em] text-[#D3BE8D] font-semibold">
              Included Advocacy Coverage
            </p>
            <ul className="space-y-2">
              {plan.benefits.map((b, idx) => (
                <li
                  key={idx}
                  className={`flex items-start gap-2.5 text-xs sm:text-[13px] leading-snug ${
                    b.highlight ? "text-[#FFF4D4] font-semibold" : "text-[#CFDCEB]"
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4 text-[#5CE082] shrink-0 mt-0.5" />
                  <span>{b.label}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-lg bg-[#051224]/80 border border-white/10 p-3">
              <span className="text-[10px] uppercase tracking-wider text-[#9FB7D4] block">
                Billing Cycle
              </span>
              <span className="text-[#FAF3E0] font-medium block mt-1">{plan.renewsText}</span>
              <span className="text-[11px] text-[#9EB5CF] block mt-0.5">{plan.termSummary}</span>
            </div>
            <div className="rounded-lg bg-[#051224]/80 border border-white/10 p-3">
              <span className="text-[10px] uppercase tracking-wider text-[#9FB7D4] block">
                State Complaint Prep
              </span>
              <span className="text-[#F1D287] font-semibold block mt-1">
                {plan.stateComplaintFee}
              </span>
              <span className="text-[11px] text-[#6CE28D] flex items-center gap-1 mt-0.5">
                <ShieldCheck className="w-3 h-3" />
                {plan.autopayActive ? "Autopay active" : "Manual billing"}
              </span>
            </div>
          </div>
        </div>

        <DialogFooter className="border-t border-white/10 pt-3.5 gap-2 sm:justify-between">
          <Button
            type="button"
            variant="ghost"
            onClick={() => onOpenChange(false)}
            className="text-xs text-[#C2D4E8] hover:text-white hover:bg-white/10 cursor-pointer"
          >
            Close
          </Button>
          <Button
            type="button"
            onClick={() => {
              onOpenChange(false);
              onChangePlan();
            }}
            className="bg-gradient-to-r from-[#DFBE77] via-[#C5A059] to-[#9E7D3B] hover:brightness-110 text-[#07162B] font-bold text-xs px-4 rounded-lg cursor-pointer inline-flex items-center gap-1.5"
          >
            <span>Explore Plan Options</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
