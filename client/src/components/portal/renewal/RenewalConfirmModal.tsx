import React from "react";
import { CheckCircle2, Info } from "lucide-react";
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
  const isEnding = activeOption.id === "no-plan";

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="adm-rnw-modal-plate max-w-lg p-7">
        <DialogHeader className="space-y-1.5">
          <DialogTitle
            className="text-2xl font-semibold text-[#FAF3E2]"
            style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
          >
            Confirm your choice
          </DialogTitle>
          <DialogDescription className="text-[14.5px] text-[#CFDCEB] leading-relaxed">
            Review your plan choice for <strong className="text-[#FFF6DF]">{studentName}</strong>.
            You can change this anytime before {expirationDate}.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 my-3">
          <div className="adm-rnw-modal-summary">
            <div className="adm-rnw-modal-row">
              <span>Your choice</span>
              <strong className="text-[#FCE7B2]">{activeOption.title}</strong>
            </div>
            <div className="adm-rnw-modal-row">
              <span>Monthly cost</span>
              <strong className="text-[#FAF3E2] tabular-nums">
                {isEnding ? "$0 (No further billing)" : `${activeOption.price} / month`}
              </strong>
            </div>
            <div className="adm-rnw-modal-row">
              <span>Starts on</span>
              <strong className="text-[#FAF3E2]">{expirationDate}</strong>
            </div>
            <div className="adm-rnw-modal-row">
              <span>Your records</span>
              <strong className="text-emerald-300 inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{isEnding ? `Available through ${expirationDate}` : "Safely saved"}</span>
              </strong>
            </div>
          </div>

          <div className="adm-rnw-modal-note">
            <Info className="w-4 h-4 text-[#E8CA82] shrink-0 mt-0.5" />
            <span>
              Nothing is charged today. We will save your preference now, and you can update it
              anytime from your portal.
            </span>
          </div>
        </div>

        <DialogFooter className="flex flex-col sm:flex-row gap-3 pt-3 border-t border-[#C5A059]/25">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="adm-rnw-option-cta flex-1"
          >
            Go back
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isSubmitting}
            className="adm-rnw-option-cta is-primary flex-1 disabled:opacity-60"
          >
            {isSubmitting ? "Saving choice..." : "Save my choice"}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
