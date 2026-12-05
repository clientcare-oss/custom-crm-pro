import React from "react";
import { CheckCircle2, Info, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { TransitionOption } from "./renewalHelpers";

interface RenewalConfirmModalProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  activeOption: TransitionOption;
  studentName: string;
  expirationDate: string;
  isSubmitting: boolean;
  onConfirm: () => void;
}

export function RenewalConfirmModal({
  isOpen,
  onOpenChange,
  activeOption,
  studentName,
  expirationDate,
  isSubmitting,
  onConfirm,
}: RenewalConfirmModalProps) {
  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg bg-[#06152B] border border-[#C5A059]/45 text-[#F4EBDA] rounded-xl p-6 shadow-[0_22px_50px_rgba(2,8,18,0.92)]">
        <DialogHeader>
          <div className="flex items-center gap-2 mb-1">
            <Badge className="bg-gradient-to-r from-[#DFBE77] to-[#B88D3E] text-[#07162B] font-bold text-[10px] font-mono uppercase tracking-wider">
              Confirm Plan Directive
            </Badge>
          </div>
          <DialogTitle
            className="text-lg sm:text-xl font-semibold text-[#FFF4D4] flex items-center gap-2"
            style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
          >
            <RefreshCw className="w-5 h-5 text-[#DFBE76]" />
            <span>Confirm: {activeOption.title}</span>
          </DialogTitle>
          <DialogDescription className="text-xs text-[#B6C5D8] mt-1 leading-relaxed">
            Review your continuity preference for {studentName}. You can update this choice anytime before{" "}
            {expirationDate}.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3.5 my-3 text-xs">
          <div className="p-4 rounded-lg bg-[#030C1C] border border-[#C5A059]/25 space-y-2">
            <div className="flex justify-between items-center text-[#B8C7D9]">
              <span>Selected path</span>
              <span className="font-semibold text-[#FCE7B2]">{activeOption.title}</span>
            </div>
            <div className="flex justify-between items-center text-[#B8C7D9]">
              <span>Investment</span>
              <span className="font-mono font-bold text-[#FAF3E3]">
                {activeOption.price} {activeOption.cadence}
              </span>
            </div>
            <div className="flex justify-between items-center text-[#B8C7D9]">
              <span>Effective date</span>
              <span className="font-mono font-semibold text-[#FAF3E3]">{expirationDate}</span>
            </div>
            <div className="flex justify-between items-center text-[#B8C7D9]">
              <span>Records preservation</span>
              <span className="font-semibold text-emerald-300 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Zero-Trust Encrypted
              </span>
            </div>
          </div>

          <div className="p-3 rounded-lg bg-[#091D38]/70 border border-[#C5A059]/20 flex items-start gap-2.5 text-[#C2D0E0] leading-relaxed">
            <Info className="w-4 h-4 text-[#DFBE76] shrink-0 mt-0.5" />
            <span>
              Waypoint will record your directive immediately. You can adjust your plan or re-engage live
              advocacy anytime from your portal.
            </span>
          </div>
        </div>

        <DialogFooter className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-[#C5A059]/20">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="border-[#C5A059]/35 bg-[#081A33] text-[#D8C7A5] hover:bg-[#0F2749] hover:text-[#FFF7E8] text-xs rounded-md h-10"
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={onConfirm}
            disabled={isSubmitting}
            className="bg-gradient-to-r from-[#DFBE77] via-[#C5A059] to-[#9E7D3B] hover:brightness-110 text-[#07162B] font-bold border border-[#FFE394]/50 text-xs rounded-md gap-1.5 h-10 cursor-pointer"
          >
            {isSubmitting ? "Saving directive..." : "Confirm & save directive"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
