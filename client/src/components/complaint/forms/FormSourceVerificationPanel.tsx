/**
 * client/src/components/complaint/forms/FormSourceVerificationPanel.tsx
 *
 * Right-hand source & verification column matching the approved reference desk:
 * - Issuing agency
 * - Official state complaint webpage + "Open source page"
 * - Direct form / download link (stored & edited separately)
 * - Link availability status (tracked independently from human verification)
 * - Last verified ("Awaiting review" or date + advocate name) + "Verify current copy"
 */

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  Loader2,
  Pencil,
  RefreshCw,
  ShieldCheck,
  X,
} from "lucide-react";
import type {
  LinkCheckStatus,
  StateComplaintFormRecord,
  StateSourceRecord,
} from "@shared/stateComplaintForms";
import { cn } from "@/lib/utils";

interface FormSourceVerificationPanelProps {
  stateName: string;
  stateSource: StateSourceRecord;
  selectedForm: StateComplaintFormRecord | null;
  forceOpenEditSeq?: number;
  isSavingSource: boolean;
  isCheckingLinks: boolean;
  isVerifying: boolean;
  onSaveSource: (payload: {
    issuingAgency: string;
    officialWebpageUrl: string | null;
    directDownloadUrl: string | null;
    webpageLinkStatus?: LinkCheckStatus;
    downloadLinkStatus?: LinkCheckStatus;
  }) => void;
  onCheckLinks: () => void;
  onVerifyCurrentCopy: () => void;
}

function formatDateShort(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function LinkStatusChip({
  status,
  httpStatus,
}: {
  status: LinkCheckStatus;
  httpStatus?: number | null;
}) {
  if (status === "reachable") {
    return (
      <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-emerald-300">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
        Link reachable{httpStatus ? ` (${httpStatus})` : ""}
      </span>
    );
  }
  if (status === "broken") {
    return (
      <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-rose-300">
        <AlertTriangle className="w-3 h-3 text-rose-400" />
        Broken link{httpStatus ? ` (${httpStatus})` : ""}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[10.5px] text-[#95ABC7]">
      <span className="w-1.5 h-1.5 rounded-full bg-[#647E9E]" />
      Link not checked
    </span>
  );
}

export function FormSourceVerificationPanel({
  stateName,
  stateSource,
  selectedForm,
  forceOpenEditSeq = 0,
  isSavingSource,
  isCheckingLinks,
  isVerifying,
  onSaveSource,
  onCheckLinks,
  onVerifyCurrentCopy,
}: FormSourceVerificationPanelProps) {
  const activeAgency = selectedForm?.issuingAgency || stateSource.issuingAgency;
  const activeWebpage = selectedForm
    ? selectedForm.officialWebpageUrl
    : stateSource.officialWebpageUrl;
  const activeDownload = selectedForm
    ? selectedForm.directDownloadUrl
    : stateSource.directDownloadUrl;
  const webLinkStatus = selectedForm
    ? selectedForm.webpageLinkStatus
    : stateSource.webpageLinkStatus;
  const webHttpStatus = selectedForm
    ? selectedForm.webpageLinkHttpStatus
    : stateSource.webpageLinkHttpStatus;
  const dlLinkStatus = selectedForm
    ? selectedForm.downloadLinkStatus
    : stateSource.downloadLinkStatus;
  const dlHttpStatus = selectedForm
    ? selectedForm.downloadLinkHttpStatus
    : stateSource.downloadLinkHttpStatus;

  const [isEditing, setIsEditing] = useState(false);
  const [agencyInput, setAgencyInput] = useState(activeAgency);
  const [webpageInput, setWebpageInput] = useState(activeWebpage || "");
  const [downloadInput, setDownloadInput] = useState(activeDownload || "");
  const [markWebBroken, setMarkWebBroken] = useState(webLinkStatus === "broken");
  const [markDlBroken, setMarkDlBroken] = useState(dlLinkStatus === "broken");

  useEffect(() => {
    setAgencyInput(activeAgency);
    setWebpageInput(activeWebpage || "");
    setDownloadInput(activeDownload || "");
    setMarkWebBroken(webLinkStatus === "broken");
    setMarkDlBroken(dlLinkStatus === "broken");
    setIsEditing(false);
  }, [
    stateName,
    selectedForm?.id,
    activeAgency,
    activeWebpage,
    activeDownload,
    webLinkStatus,
    dlLinkStatus,
  ]);

  useEffect(() => {
    if (forceOpenEditSeq > 0) {
      setIsEditing(true);
    }
  }, [forceOpenEditSeq]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const webTrim = webpageInput.trim() || null;
    const dlTrim = downloadInput.trim() || null;
    onSaveSource({
      issuingAgency: agencyInput.trim() || activeAgency,
      officialWebpageUrl: webTrim,
      directDownloadUrl: dlTrim,
      webpageLinkStatus: markWebBroken
        ? "broken"
        : webLinkStatus === "broken"
        ? "unchecked"
        : undefined,
      downloadLinkStatus: markDlBroken
        ? "broken"
        : dlLinkStatus === "broken"
        ? "unchecked"
        : undefined,
    });
    setIsEditing(false);
  };

  const currentVer = selectedForm?.currentVersion ?? null;

  return (
    <aside
      className="scf-subpanel p-3 flex flex-col justify-between gap-2.5 min-w-0"
      data-testid="scf-source-panel"
    >
      {/* ── OFFICIAL SOURCE SECTION ──────────────────────────────── */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-serif text-[16px] font-semibold text-[#FFF4D4] tracking-tight">
            Official source
          </h3>
          {!isEditing && (
            <button
              type="button"
              onClick={() => setIsEditing(true)}
              data-testid="scf-edit-source-btn"
              className="text-[11.5px] text-[#DFBE77] hover:text-[#FFF4D4] inline-flex items-center gap-1 cursor-pointer"
            >
              <Pencil className="w-3 h-3" />
              <span>Edit</span>
            </button>
          )}
        </div>

        {isEditing ? (
          <form onSubmit={handleSave} className="space-y-2.5" data-testid="scf-edit-source-form">
            <div>
              <label className="block text-[11px] text-[#B8C7DC] mb-1">
                Issuing agency
              </label>
              <input
                type="text"
                value={agencyInput}
                onChange={(e) => setAgencyInput(e.target.value)}
                required
                data-testid="scf-source-agency-input"
                className="w-full px-2.5 py-1.5 rounded bg-[#030C1C] border border-[#2C476D] text-xs text-[#FFF4D4] focus:outline-none focus:border-[#DFBE77]"
              />
            </div>

            <div>
              <label className="block text-[11px] text-[#B8C7DC] mb-1">
                Official state complaint webpage
              </label>
              <input
                type="text"
                value={webpageInput}
                onChange={(e) => setWebpageInput(e.target.value)}
                placeholder="https://agency.gov/special-education/complaints"
                data-testid="scf-source-webpage-input"
                className="w-full px-2.5 py-1.5 rounded bg-[#030C1C] border border-[#2C476D] text-xs text-[#FFF4D4] placeholder:text-[#637B9B] focus:outline-none focus:border-[#DFBE77]"
              />
              <label className="mt-1 inline-flex items-center gap-1.5 text-[10.5px] text-[#B8C7DC] cursor-pointer">
                <input
                  type="checkbox"
                  checked={markWebBroken}
                  onChange={(e) => setMarkWebBroken(e.target.checked)}
                  className="accent-rose-500"
                />
                <span>Flag webpage link as broken</span>
              </label>
            </div>

            <div>
              <label className="block text-[11px] text-[#B8C7DC] mb-1">
                Direct form or download link (optional)
              </label>
              <input
                type="text"
                value={downloadInput}
                onChange={(e) => setDownloadInput(e.target.value)}
                placeholder="https://agency.gov/forms/complaint-form.pdf"
                data-testid="scf-source-download-input"
                className="w-full px-2.5 py-1.5 rounded bg-[#030C1C] border border-[#2C476D] text-xs text-[#FFF4D4] placeholder:text-[#637B9B] focus:outline-none focus:border-[#DFBE77]"
              />
              <label className="mt-1 inline-flex items-center gap-1.5 text-[10.5px] text-[#B8C7DC] cursor-pointer">
                <input
                  type="checkbox"
                  checked={markDlBroken}
                  onChange={(e) => setMarkDlBroken(e.target.checked)}
                  className="accent-rose-500"
                />
                <span>Flag download link as broken</span>
              </label>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={isSavingSource}
                data-testid="scf-save-source-btn"
                className="scf-gold-plate flex-1 py-1.5 px-3 rounded text-xs font-bold cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-1"
              >
                {isSavingSource && <Loader2 className="w-3 h-3 animate-spin" />}
                <span>Save source</span>
              </button>
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                className="scf-navy-btn py-1.5 px-2.5 rounded text-xs cursor-pointer"
                aria-label="Cancel source edits"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </form>
        ) : (
          <>
            <p
              className="text-[13px] leading-snug text-[#DCE5F2]"
              data-testid="scf-issuing-agency-text"
            >
              {activeAgency}
            </p>

            {/* Primary agency webpage action */}
            {activeWebpage ? (
              <div className="space-y-1.5">
                <a
                  href={activeWebpage}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="scf-open-source-page-link"
                  className="scf-navy-btn w-full py-2 px-3 rounded-md text-[13px] font-medium inline-flex items-center justify-center gap-2"
                >
                  <span>Open source page</span>
                  <ExternalLink className="w-3.5 h-3.5 text-[#DFBE77]" />
                </a>
                <div className="flex items-center justify-between gap-2 px-0.5">
                  <LinkStatusChip status={webLinkStatus} httpStatus={webHttpStatus} />
                  {selectedForm && (
                    <button
                      type="button"
                      onClick={onCheckLinks}
                      disabled={isCheckingLinks}
                      data-testid="scf-check-links-btn"
                      className="text-[10.5px] text-[#C9D6E8] hover:text-[#FFE394] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      title="Check whether the source URLs respond (separate from human form verification)"
                    >
                      <RefreshCw
                        className={cn("w-3 h-3", isCheckingLinks && "animate-spin")}
                      />
                      <span>Check links</span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setIsEditing(true)}
                data-testid="scf-add-source-inline-btn"
                className="scf-navy-btn w-full py-2 px-3 rounded-md text-xs font-medium cursor-pointer"
              >
                Add official source
              </button>
            )}

            {/* Direct form / download link (stored separately from agency webpage) */}
            {activeDownload && (
              <div className="pt-2 border-t border-[#1D3455] space-y-1.5">
                <div className="text-[11px] uppercase tracking-wider text-[#9BB0CC] font-semibold">
                  Direct form download
                </div>
                <a
                  href={activeDownload}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="scf-direct-download-link"
                  className="scf-navy-btn w-full py-1.5 px-3 rounded-md text-xs font-medium inline-flex items-center justify-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5 text-[#DFBE77]" />
                  <span>Open direct form link</span>
                </a>
                <LinkStatusChip status={dlLinkStatus} httpStatus={dlHttpStatus} />
              </div>
            )}
          </>
        )}
      </div>

      {/* ── HUMAN VERIFICATION SECTION ───────────────────────────── */}
      <div className="pt-2.5 border-t border-[#1D3455] space-y-2">
        <h4 className="font-serif text-[16px] font-semibold text-[#FFF4D4] tracking-tight">
          Last verified
        </h4>

        {currentVer?.verifiedAt ? (
          <div className="space-y-1" data-testid="scf-verified-meta">
            <div className="flex items-center gap-1.5 text-[13px] font-medium text-emerald-300">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>{formatDateShort(currentVer.verifiedAt)}</span>
            </div>
            <p className="text-xs text-[#C7D4E6]">
              Verified by{" "}
              <strong className="text-[#FFF4D4]">
                {currentVer.verifiedByName || "Waypoint Advocate"}
              </strong>
            </p>
            {selectedForm?.reviewDueAt && (
              <p className="text-[11px] text-[#8EA6C4]">
                Next check due {formatDateShort(selectedForm.reviewDueAt)}
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-1" data-testid="scf-awaiting-review">
            <p className="font-serif italic text-[14px] text-[#E4DEC9]">
              Awaiting review
            </p>
            <p className="text-[11px] text-[#95ABC7] leading-snug">
              A working link alone does not confirm the saved form is current. Check the official source and verify below.
            </p>
          </div>
        )}

        {selectedForm && currentVer && (
          <button
            type="button"
            disabled={isVerifying}
            onClick={onVerifyCurrentCopy}
            data-testid="scf-verify-current-copy-btn"
            className="scf-navy-btn w-full py-2 px-3 rounded-md text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {isVerifying ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#DFBE77]" />
            ) : (
              <ShieldCheck className="w-3.5 h-3.5 text-[#DFBE77]" />
            )}
            <span>Verify current copy</span>
          </button>
        )}
      </div>
    </aside>
  );
}
