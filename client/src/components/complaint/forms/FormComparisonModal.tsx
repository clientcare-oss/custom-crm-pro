/**
 * client/src/components/complaint/forms/FormComparisonModal.tsx
 *
 * Side-by-side comparison workspace opened via the brass "Compare copies" pull.
 * Clearly labels "Current copy" and "Proposed replacement", supports desktop
 * dual-pane view and small-screen copy switching, and exposes "Use this version"
 * and "Cancel" actions.
 */

import React, { useState } from "react";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  GitCompare,
  Link2,
  Loader2,
  X,
} from "lucide-react";
import type { StateComplaintFormRecord } from "@shared/stateComplaintForms";
import { FormDocumentPreview } from "./FormDocumentPreview";
import { cn } from "@/lib/utils";

interface FormComparisonModalProps {
  isOpen: boolean;
  form: StateComplaintFormRecord;
  isPublishing: boolean;
  isCanceling: boolean;
  onUseThisVersion: () => void;
  onCancelReplacement: () => void;
  onClose: () => void;
}

export function FormComparisonModal({
  isOpen,
  form,
  isPublishing,
  isCanceling,
  onUseThisVersion,
  onCancelReplacement,
  onClose,
}: FormComparisonModalProps) {
  const [mobilePane, setMobilePane] = useState<"current" | "proposed">("proposed");
  const [syncPages, setSyncPages] = useState(true);
  const [sharedPage, setSharedPage] = useState(1);
  const [currentTotal, setCurrentTotal] = useState(1);
  const [proposedTotal, setProposedTotal] = useState(1);

  if (!isOpen || !form.stagedVersion) return null;

  const maxSyncedPages = Math.max(currentTotal, proposedTotal);
  const busy = isPublishing || isCanceling;

  return (
    <div
      className="fixed inset-0 z-[130] bg-[#000616]/92 backdrop-blur-xs flex items-center justify-center p-2 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Compare current copy and proposed replacement"
      data-testid="scf-comparison-modal"
    >
      <div className="scf-panel flex flex-col w-full max-w-[1360px] max-h-[94vh] overflow-hidden">
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b border-[#2B466C] bg-[#06162E]">
          <div className="flex items-center gap-2.5 min-w-0">
            <GitCompare className="w-4 h-4 text-[#DFBE77] shrink-0" />
            <div className="min-w-0">
              <h2 className="font-serif text-base sm:text-lg font-semibold text-[#FFF4D4] truncate">
                Compare copies — {form.title}
              </h2>
              <p className="text-[11.5px] text-[#A8BCD6]">
                Review both copies before publishing. Publishing archives the current version in Version history and preserves older case attachments.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {maxSyncedPages > 1 && (
              <div className="hidden md:flex items-center gap-2 bg-[#030C1C] border border-[#29446B] rounded-md px-2.5 py-1 text-xs">
                <label className="inline-flex items-center gap-1.5 text-[#D8E2F0] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={syncPages}
                    onChange={(e) => setSyncPages(e.target.checked)}
                    className="accent-[#D4AF5F] cursor-pointer"
                  />
                  <Link2 className="w-3 h-3 text-[#DFBE77]" />
                  <span>Sync pages</span>
                </label>
                {syncPages && (
                  <div className="flex items-center gap-1 pl-2 border-l border-[#233B5E]">
                    <button
                      type="button"
                      onClick={() => setSharedPage((p) => Math.max(1, p - 1))}
                      disabled={sharedPage <= 1}
                      className="text-[#DFBE77] disabled:opacity-35 cursor-pointer"
                      aria-label="Previous synced page"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <span className="font-mono text-[11px] text-[#FFF4D4]">
                      {sharedPage} / {maxSyncedPages}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSharedPage((p) => Math.min(maxSyncedPages, p + 1))}
                      disabled={sharedPage >= maxSyncedPages}
                      className="text-[#DFBE77] disabled:opacity-35 cursor-pointer"
                      aria-label="Next synced page"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              aria-label="Close comparison"
              className="scf-navy-btn p-1.5 rounded-md cursor-pointer"
            >
              <X className="w-4 h-4 text-[#DFBE77]" />
            </button>
          </div>
        </div>

        {/* Mobile / Narrow-screen switcher between Current copy & Proposed replacement */}
        <div className="flex lg:hidden border-b border-[#233B5E] bg-[#041024] p-2 gap-2">
          <button
            type="button"
            onClick={() => setMobilePane("current")}
            data-testid="scf-compare-mobile-current"
            className={cn(
              "flex-1 py-1.5 px-3 rounded-md text-xs font-semibold transition-all cursor-pointer",
              mobilePane === "current"
                ? "scf-gold-plate"
                : "scf-navy-btn text-[#C9D6E8]"
            )}
          >
            Current copy
          </button>
          <button
            type="button"
            onClick={() => setMobilePane("proposed")}
            data-testid="scf-compare-mobile-proposed"
            className={cn(
              "flex-1 py-1.5 px-3 rounded-md text-xs font-semibold transition-all cursor-pointer",
              mobilePane === "proposed"
                ? "scf-gold-plate"
                : "scf-navy-btn text-[#C9D6E8]"
            )}
          >
            Proposed replacement
          </button>
        </div>

        {/* Dual-pane comparison canvas */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 bg-[#020A18]">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Left: Current copy */}
            <div
              className={cn(
                "flex flex-col gap-2 min-w-0",
                mobilePane !== "current" && "hidden lg:flex"
              )}
              data-testid="scf-compare-pane-current"
            >
              <div className="flex items-center justify-between px-1">
                <span className="font-serif text-sm font-semibold text-[#FFF4D4]">
                  Current copy
                </span>
                <span className="text-[11px] text-[#9EB4D1]">
                  {form.currentVersion
                    ? `Version ${form.currentVersion.versionNumber} · ${
                        form.currentVersion.verifiedAt
                          ? `Verified ${new Date(form.currentVersion.verifiedAt).toLocaleDateString()}`
                          : "Awaiting review"
                      }`
                    : "No active file"}
                </span>
              </div>
              <FormDocumentPreview
                version={form.currentVersion}
                label="Current copy"
                compact
                hideExpand
                controlledPage={syncPages ? Math.min(sharedPage, currentTotal) : undefined}
                onPageChange={(p, total) => {
                  setCurrentTotal(total);
                  if (syncPages) setSharedPage(p);
                }}
                testIdPrefix="scf-compare-current"
              />
            </div>

            {/* Right: Proposed replacement */}
            <div
              className={cn(
                "flex flex-col gap-2 min-w-0",
                mobilePane !== "proposed" && "hidden lg:flex"
              )}
              data-testid="scf-compare-pane-proposed"
            >
              <div className="flex items-center justify-between px-1">
                <span className="font-serif text-sm font-semibold text-[#FFE394]">
                  Proposed replacement
                </span>
                <span className="text-[11px] text-[#C8B27C]">
                  Version {form.stagedVersion.versionNumber} · Uploaded{" "}
                  {new Date(form.stagedVersion.uploadedAt).toLocaleDateString()}
                </span>
              </div>
              <FormDocumentPreview
                version={form.stagedVersion}
                label="Proposed replacement"
                compact
                hideExpand
                controlledPage={syncPages ? Math.min(sharedPage, proposedTotal) : undefined}
                onPageChange={(p, total) => {
                  setProposedTotal(total);
                  if (syncPages) setSharedPage(p);
                }}
                testIdPrefix="scf-compare-proposed"
              />
            </div>
          </div>
        </div>

        {/* Footer decision bar: "Use this version" & "Cancel" */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-t border-[#2B466C] bg-[#06162E]">
          <p className="text-xs text-[#AFC2DC]">
            Choosing <strong className="text-[#FFF4D4]">Use this version</strong> makes the proposed copy current for future use while keeping earlier case attachments intact.
          </p>

          <div className="flex items-center gap-2.5 ml-auto">
            <button
              type="button"
              disabled={busy}
              onClick={onCancelReplacement}
              data-testid="scf-compare-cancel-btn"
              className="scf-navy-btn px-4 py-2 rounded-md text-xs sm:text-sm font-medium cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5"
            >
              {isCanceling && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Cancel</span>
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={onUseThisVersion}
              data-testid="scf-compare-use-version-btn"
              className="scf-gold-plate px-5 py-2 rounded-md text-xs sm:text-sm font-bold cursor-pointer hover:brightness-105 disabled:opacity-50 inline-flex items-center gap-1.5"
            >
              {isPublishing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              <span>Use this version</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
