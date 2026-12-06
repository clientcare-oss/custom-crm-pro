import React from "react";
import { ChevronRight } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  PERMITTED_CLIENT_ACTIONS,
  type PermittedClientAction,
} from "./actionCenterTypes";

interface StartActionModalProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onSelectTemplate: (template: PermittedClientAction) => void;
}

export function StartActionModal({
  isOpen,
  onOpenChange,
  onSelectTemplate,
}: StartActionModalProps) {
  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="adm-act-modal-plate max-w-xl p-6 sm:p-7 max-h-[88vh] overflow-y-auto">
        <DialogHeader className="space-y-1.5">
          <DialogTitle
            className="text-2xl font-semibold text-[#FAF3E2]"
            style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
          >
            Start an Action
          </DialogTitle>
          <DialogDescription className="text-[14px] text-[#CFDCEB] leading-relaxed">
            Choose a guided letter, request, or parent statement to start with Waypoint Advocates.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 my-3">
          {PERMITTED_CLIENT_ACTIONS.map((action) => (
            <button
              key={action.id}
              type="button"
              onClick={() => onSelectTemplate(action)}
              className="adm-act-start-row"
              data-testid={`start-action-${action.id}`}
            >
              <img
                src={action.iconSrc}
                alt=""
                aria-hidden="true"
                className="w-11 h-11 object-contain shrink-0"
                draggable={false}
              />
              <div className="flex-1 min-w-0">
                <h4
                  className="text-[17px] font-semibold text-[#FAF3E2] leading-snug"
                  style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                >
                  {action.title}
                </h4>
                <p className="text-[13px] text-[#CCD9E8] mt-0.5 leading-snug">
                  {action.description}
                </p>
              </div>
              <ChevronRight className="w-4 h-4 text-[#E8CA82] shrink-0" />
            </button>
          ))}
        </div>

        <DialogFooter className="pt-3 border-t border-[#C5A059]/25">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="adm-act-navy-btn is-lg w-full sm:w-auto"
          >
            Cancel
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
