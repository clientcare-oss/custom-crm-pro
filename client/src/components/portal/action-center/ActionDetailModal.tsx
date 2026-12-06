import React from "react";
import { CheckCircle2, FileSignature, PenTool, Sparkles } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  ACTION_CENTER_ICONS,
  resolveActionStatusMeta,
  type ActionItem,
} from "./actionCenterTypes";

interface ActionDetailModalProps {
  action: ActionItem | null;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  clientComment: string;
  onChangeClientComment: (val: string) => void;
  signatureName: string;
  onChangeSignatureName: (val: string) => void;
  onApprove: () => void;
  onSign: () => void;
  onSaveDraft: () => void;
  onOpenVault: () => void;
}

export function ActionDetailModal({
  action,
  isOpen,
  onOpenChange,
  clientComment,
  onChangeClientComment,
  signatureName,
  onChangeSignatureName,
  onApprove,
  onSign,
  onSaveDraft,
  onOpenVault,
}: ActionDetailModalProps) {
  const statusMeta = action ? resolveActionStatusMeta(action.status, action.isCompleted) : null;

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="adm-act-modal-plate max-w-2xl p-6 sm:p-7 max-h-[90vh] overflow-y-auto">
        {action && statusMeta && (
          <div className="space-y-5">
            <DialogHeader className="space-y-1.5">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <span className="adm-act-card-category">{action.category}</span>
                <span className={`adm-act-status-pill is-${statusMeta.tone}`}>
                  {statusMeta.label}
                </span>
              </div>
              <DialogTitle
                className="text-2xl font-semibold text-[#FAF3E2]"
                style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
              >
                {action.title}
              </DialogTitle>
              <DialogDescription className="text-[14px] text-[#CFDCEB] leading-relaxed">
                {action.description}
              </DialogDescription>
            </DialogHeader>

            {/* 4-Step Brass Lifecycle Rail */}
            <div className="adm-act-step-rail" aria-label="Document workflow progress">
              <div className="adm-act-step-cell is-done">1. Started</div>
              <div
                className={`adm-act-step-cell ${
                  action.status === "DRAFT_IN_PROGRESS" ? "is-current" : "is-done"
                }`}
              >
                2. Drafted
              </div>
              <div
                className={`adm-act-step-cell ${
                  action.status === "NEEDS_YOUR_REVIEW" ||
                  action.status === "READY_FOR_SIGNATURE"
                    ? "is-current"
                    : action.isCompleted || action.status === "SENT" || action.status === "READY_TO_SEND"
                      ? "is-done"
                      : ""
                }`}
              >
                3. Your Review
              </div>
              <div
                className={`adm-act-step-cell ${action.isCompleted ? "is-done" : ""}`}
              >
                4. Saved in Vault
              </div>
            </div>

            {action.notesFromAdvocate && (
              <div className="adm-act-note !mt-0 flex items-start gap-2.5">
                <Sparkles className="w-4 h-4 text-[#F3D180] shrink-0 mt-0.5" />
                <div>
                  <strong>Note from Waypoint: </strong>
                  {action.notesFromAdvocate}
                </div>
              </div>
            )}

            {/* Archival Cotton Paper Letter Sheet */}
            {action.contentDraft && (
              <div className="space-y-2">
                <label className="text-xs font-semibold uppercase tracking-wider text-[#DFBE76]">
                  Document preview
                </label>
                <div className="adm-act-paper-doc" data-testid="action-paper-preview">
                  {action.contentDraft}
                </div>
              </div>
            )}

            {!action.isCompleted && action.status !== "READY_FOR_SIGNATURE" && (
              <div className="space-y-2">
                <label className="text-xs font-semibold text-[#D8C7A5]">
                  Your notes or requested changes for Waypoint (optional)
                </label>
                <Textarea
                  value={clientComment}
                  onChange={(e) => onChangeClientComment(e.target.value)}
                  placeholder="Share any edits, school names, or points you'd like us to include..."
                  className="bg-[#030C1C] border-[#C5A059]/35 text-[13.5px] text-[#F4EBDA] placeholder:text-[#7E94AE] rounded-lg focus-visible:ring-[#DFBE76]"
                  rows={3}
                />
              </div>
            )}

            {action.status === "READY_FOR_SIGNATURE" && (
              <div className="p-4 rounded-xl bg-[#1C1609]/85 border border-[#E5B85B]/45 space-y-3">
                <div className="flex items-center gap-2 text-[#FCE5A8] text-sm font-semibold">
                  <PenTool className="w-4 h-4" />
                  <span>Electronic signature required</span>
                </div>
                <p className="text-[13px] text-[#E6DFC8] leading-relaxed">
                  Typing your full name below confirms your approval and authorizes Waypoint
                  Advocates to send this document on your family’s behalf.
                </p>
                <Input
                  value={signatureName}
                  onChange={(e) => onChangeSignatureName(e.target.value)}
                  placeholder="Type your full legal name to sign"
                  className="bg-[#030C1C] border-[#DFBE76]/55 text-[#FAF3E2] text-sm rounded-lg h-11"
                />
              </div>
            )}

            {action.isCompleted && (
              <div className="p-4 rounded-xl bg-[#07261C]/75 border border-emerald-400/35 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <img
                    src={ACTION_CENTER_ICONS.vault}
                    alt=""
                    aria-hidden="true"
                    className="w-10 h-10 object-contain shrink-0"
                    draggable={false}
                  />
                  <div>
                    <p className="text-sm font-semibold text-emerald-200">
                      Safely saved in Document Vault
                    </p>
                    <p className="text-xs text-[#C6D5E6]">
                      {action.vaultDocumentTitle || `${action.title} (Final)`}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onOpenVault}
                  className="adm-act-gold-btn is-sm"
                >
                  Open in Vault
                </button>
              </div>
            )}

            <DialogFooter className="flex flex-col sm:flex-row gap-2.5 pt-3 border-t border-[#C5A059]/25">
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                className="adm-act-navy-btn is-lg"
              >
                Close
              </button>

              {!action.isCompleted && action.status === "READY_FOR_SIGNATURE" && (
                <button
                  type="button"
                  onClick={onSign}
                  className="adm-act-gold-btn"
                >
                  <FileSignature className="w-4 h-4" />
                  <span>Sign &amp; Finalize</span>
                </button>
              )}

              {!action.isCompleted && action.status === "NEEDS_YOUR_REVIEW" && (
                <button
                  type="button"
                  onClick={onApprove}
                  className="adm-act-gold-btn"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Approve &amp; Proceed</span>
                </button>
              )}

              {!action.isCompleted &&
                action.status !== "NEEDS_YOUR_REVIEW" &&
                action.status !== "READY_FOR_SIGNATURE" && (
                  <button
                    type="button"
                    onClick={onSaveDraft}
                    className="adm-act-gold-btn"
                  >
                    <span>Save Notes</span>
                  </button>
                )}
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
