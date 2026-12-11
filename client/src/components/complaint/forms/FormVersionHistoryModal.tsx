/**
 * client/src/components/complaint/forms/FormVersionHistoryModal.tsx
 *
 * Displays active and archived versions of a State Complaint Form, preserving
 * each version's file, source link snapshots, verification details, and
 * replacement date, with instant reopen/preview support.
 */

import React, { useState } from "react";
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  History,
  X,
} from "lucide-react";
import type {
  StateComplaintFormRecord,
  StateFormVersionRecord,
} from "@shared/stateComplaintForms";
import { FormDocumentPreview } from "./FormDocumentPreview";
import { cn } from "@/lib/utils";

interface FormVersionHistoryModalProps {
  isOpen: boolean;
  form: StateComplaintFormRecord;
  onClose: () => void;
}

function fmtDate(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function FormVersionHistoryModal({
  isOpen,
  form,
  onClose,
}: FormVersionHistoryModalProps) {
  const [previewVersion, setPreviewVersion] = useState<StateFormVersionRecord | null>(
    null
  );

  if (!isOpen) return null;

  const versions = form.historyVersions;

  return (
    <div
      className="fixed inset-0 z-[130] bg-[#000616]/90 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`Version history for ${form.title}`}
      data-testid="scf-version-history-modal"
    >
      <div className="scf-panel flex flex-col w-full max-w-5xl max-h-[90vh] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-[#2B466C] bg-[#06162E]">
          <div className="flex items-center gap-2.5 min-w-0">
            <History className="w-4 h-4 text-[#DFBE77] shrink-0" />
            <div className="min-w-0">
              <h2 className="font-serif text-lg font-semibold text-[#FFF4D4] truncate">
                Version history — {form.title}
              </h2>
              <p className="text-xs text-[#9FB4CF]">
                Archived copies retain their original file, source links, verification record, and replacement date. Existing complaint cases stay pinned to their original version.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close version history"
            className="scf-navy-btn p-1.5 rounded-md cursor-pointer"
          >
            <X className="w-4 h-4 text-[#DFBE77]" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 bg-[#020A18] space-y-4">
          {previewVersion ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-[#E4DEC9]">
                  Reopening <strong className="text-[#FFE394]">Version {previewVersion.versionNumber}</strong> ({previewVersion.fileName})
                </span>
                <button
                  type="button"
                  onClick={() => setPreviewVersion(null)}
                  className="scf-navy-btn px-3 py-1 rounded text-xs cursor-pointer"
                >
                  Back to version list
                </button>
              </div>
              <FormDocumentPreview
                version={previewVersion}
                label={`Version ${previewVersion.versionNumber}${previewVersion.status === "archived" ? " · Archived" : " · Active"}`}
                testIdPrefix="scf-history-preview"
              />
            </div>
          ) : versions.length === 0 ? (
            <div className="scf-subpanel p-8 text-center text-sm text-[#A5B8D2]">
              No saved versions on file yet.
            </div>
          ) : (
            <div className="space-y-3">
              {versions.map((v) => {
                const isActive = v.id === form.currentVersionId;
                return (
                  <div
                    key={v.id}
                    data-testid={`scf-history-row-v${v.versionNumber}`}
                    className={cn(
                      "scf-subpanel p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3",
                      isActive && "border-[#D4AF5F]/75"
                    )}
                  >
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-serif text-base font-semibold text-[#FFF4D4]">
                          Version {v.versionNumber}
                        </span>
                        <span
                          className={cn(
                            "px-2 py-0.5 rounded text-[10.5px] font-semibold uppercase tracking-wide",
                            isActive
                              ? "bg-[#DFBE77]/20 text-[#FFE394] border border-[#DFBE77]/50"
                              : "bg-[#102442] text-[#A8BCD6] border border-[#2B466C]"
                          )}
                        >
                          {isActive ? "Current active" : "Archived"}
                        </span>
                        <span className="text-xs text-[#D1DCEB] truncate">
                          {v.fileName}
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#A9BCD6]">
                        <span>
                          Published: <strong className="text-[#E6DFCE]">{fmtDate(v.publishedAt || v.uploadedAt)}</strong>
                        </span>
                        {v.replacedAt && (
                          <span className="inline-flex items-center gap-1 text-amber-200/90">
                            <Clock className="w-3 h-3" />
                            Replaced: <strong>{fmtDate(v.replacedAt)}</strong>
                          </span>
                        )}
                        {v.verifiedAt ? (
                          <span className="inline-flex items-center gap-1 text-emerald-300">
                            <CheckCircle2 className="w-3 h-3" />
                            Verified {fmtDate(v.verifiedAt)} by {v.verifiedByName || "Advocate"}
                          </span>
                        ) : (
                          <span className="italic text-[#B9C5D8]">Verification: Awaiting review</span>
                        )}
                      </div>

                      {(v.officialWebpageUrlSnapshot || v.directDownloadUrlSnapshot) && (
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#8CA4C4] pt-0.5">
                          {v.officialWebpageUrlSnapshot && (
                            <a
                              href={v.officialWebpageUrlSnapshot}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="hover:text-[#FFE394] underline underline-offset-2 truncate max-w-[320px]"
                            >
                              Source webpage snapshot
                            </a>
                          )}
                          {v.directDownloadUrlSnapshot && (
                            <a
                              href={v.directDownloadUrlSnapshot}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="hover:text-[#FFE394] underline underline-offset-2 truncate max-w-[320px]"
                            >
                              Direct download snapshot
                            </a>
                          )}
                        </div>
                      )}

                      {v.notes && (
                        <p className="text-xs text-[#C6B697] italic pt-0.5">{v.notes}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setPreviewVersion(v)}
                        data-testid={`scf-history-preview-btn-v${v.versionNumber}`}
                        className="scf-navy-btn px-3 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5 text-[#DFBE77]" />
                        <span>Preview copy</span>
                      </button>

                      <a
                        href={v.fileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        data-testid={`scf-history-open-btn-v${v.versionNumber}`}
                        className="scf-navy-btn px-3 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5"
                      >
                        <ExternalLink className="w-3.5 h-3.5 text-[#DFBE77]" />
                        <span>Open file</span>
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
