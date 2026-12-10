/**
 * Stage 4: Verified Vault Save Confirmation & Separate Live Text Recognition (OCR) Status
 * Displayed ONLY AFTER the finished PDF has been durably saved on the server to the student's
 * Document Vault and shared with the assigned advocate.
 */

import React from "react";
import { Button } from "@/components/ui/button";
import {
  Check,
  Download,
  ExternalLink,
  FileSearch,
  Loader2,
  AlertTriangle,
  RefreshCw,
  ShieldCheck,
  Lock,
} from "lucide-react";
import type { FinalizedVaultScanResult } from "@/lib/vaultScanUploadClient";
import { trpc } from "@/lib/trpc";

interface WaypointScanStage4FinishProps {
  firstPageThumbUrl: string | null;
  studentName?: string;
  workspaceName: string;
  savedResult: FinalizedVaultScanResult;
  onViewPdf: () => void;
  onDownloadCopy?: () => void;
  onClose: () => void;
}

export function WaypointScanStage4Finish({
  firstPageThumbUrl,
  studentName,
  workspaceName,
  savedResult,
  onViewPdf,
  onDownloadCopy,
  onClose,
}: WaypointScanStage4FinishProps) {
  const statusQuery = trpc.clientFiles.getScanStatus.useQuery(
    { scanSessionId: savedResult.scanSessionId },
    {
      enabled: Boolean(savedResult.scanSessionId),
      refetchInterval: (query) => {
        const st = query.state.data?.ocrStatus ?? savedResult.ocrStatus;
        return st === "queued" || st === "running" ? 2500 : false;
      },
      retry: false,
    }
  );

  const retryOcrMutation = trpc.clientFiles.retryScanOcr.useMutation({
    onSuccess: () => {
      statusQuery.refetch();
    },
  });

  const live = statusQuery.data;
  const ocrStatus = live?.ocrStatus ?? savedResult.ocrStatus;
  const ocrPagesCompleted = live?.ocrPagesCompleted ?? savedResult.ocrPagesCompleted;
  const ocrPagesTotal = live?.ocrPagesTotal ?? savedResult.ocrPagesTotal ?? savedResult.pageCount;
  const ocrErrorMessage = live?.ocrErrorMessage ?? savedResult.ocrErrorMessage;
  const searchableReady = live?.searchablePdfReady ?? savedResult.searchablePdfReady;
  const accessibleToAdvocate =
    live?.accessibleToAdvocate ?? savedResult.accessibleToAdvocate ?? Boolean(savedResult.fileId);
  const finalSizeBytes = live?.fileSize ?? savedResult.fileSize;
  const sizeLabel =
    finalSizeBytes >= 1024 * 1024
      ? `${(finalSizeBytes / (1024 * 1024)).toFixed(1)} MB`
      : `${Math.max(1, Math.round(finalSizeBytes / 1024))} KB`;

  return (
    <div
      data-testid="scanner-finish-confirmation"
      className="flex-1 flex flex-col items-center justify-center min-h-0 py-3 px-3 sm:px-6 w-full max-w-2xl mx-auto gap-4 overflow-y-auto"
    >
      {/* 1. Verified Document Vault Save Confirmation */}
      <div className="w-full p-4 sm:p-5 rounded-2xl bg-[#091D3C]/95 border border-emerald-400/50 shadow-2xl flex items-start gap-3.5 text-left">
        <div className="w-11 h-11 rounded-xl bg-emerald-400 text-slate-950 flex items-center justify-center shrink-0 shadow-md">
          <Check className="w-6 h-6 stroke-[3]" />
        </div>
        <div className="flex-1 min-w-0 space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h4
              data-testid="scanner-saved-vault-heading"
              className="text-sm sm:text-base font-black text-white leading-tight"
            >
              Saved to your Document Vault
            </h4>
            {accessibleToAdvocate && (
              <span
                data-testid="scanner-advocate-available-badge"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/40"
              >
                <ShieldCheck className="w-3 h-3" />
                Available to your advocate.
              </span>
            )}
          </div>
          {studentName && (
            <p className="text-[11px] text-emerald-200/80 font-medium">
              Student record: {studentName}
            </p>
          )}
          <p
            data-testid="scanner-saved-filename"
            className="text-xs sm:text-sm font-bold text-amber-300 break-all"
          >
            {savedResult.fileName}
          </p>
          <p className="text-xs text-blue-200/80">
            <span data-testid="scanner-saved-pagecount" className="font-bold text-white">
              {savedResult.pageCount} {savedResult.pageCount === 1 ? "page" : "pages"}
            </span>{" "}
            · {sizeLabel} · Folder: {workspaceName}
          </p>
        </div>
      </div>

      {/* 2. Separate Real-Time Text Recognition (OCR) Processing Status */}
      <div
        data-testid="scanner-ocr-status-card"
        className={`w-full p-3.5 sm:p-4 rounded-2xl border text-left flex items-start justify-between gap-3 ${
          ocrStatus === "completed" && searchableReady
            ? "bg-emerald-950/35 border-emerald-500/40"
            : ocrStatus === "failed"
            ? "bg-red-950/35 border-red-400/45"
            : ocrStatus === "awaiting_local_worker"
            ? "bg-amber-950/30 border-amber-400/45"
            : "bg-[#081A35]/90 border-sky-400/40"
        }`}
      >
        <div className="flex items-start gap-2.5 min-w-0 flex-1">
          <div className="mt-0.5 shrink-0">
            {ocrStatus === "completed" && searchableReady ? (
              <FileSearch className="w-4 h-4 text-emerald-400" />
            ) : ocrStatus === "failed" ? (
              <AlertTriangle className="w-4 h-4 text-red-300" />
            ) : ocrStatus === "awaiting_local_worker" ? (
              <Lock className="w-4 h-4 text-amber-300" />
            ) : (
              <Loader2 className="w-4 h-4 text-sky-300 animate-spin" />
            )}
          </div>
          <div className="min-w-0 space-y-0.5">
            <p data-testid="scanner-ocr-status-heading" className="text-xs font-bold text-white">
              {ocrStatus === "completed" && searchableReady
                ? "Searchable text ready"
                : ocrStatus === "failed"
                ? "Text recognition needs retry (PDF safely saved)"
                : ocrStatus === "awaiting_local_worker"
                ? "Preparing searchable text (Local-Only queue)"
                : "Preparing searchable text"}
            </p>
            <p className="text-[11px] text-blue-200/80 leading-relaxed">
              {ocrStatus === "completed" && searchableReady
                ? "Your advocate can now search, select, and copy printed text across every page."
                : ocrStatus === "failed"
                ? ocrErrorMessage ||
                  "Your PDF is safely stored in the vault, but text recognition encountered an error. You can retry without re-scanning."
                : ocrStatus === "awaiting_local_worker"
                ? ocrErrorMessage ||
                  "Waypoint’s Local-Only privacy setting is active. Cloud OCR was not called; your PDF is safely saved and queued for local processing."
                : `Page ${ocrPagesCompleted} of ${ocrPagesTotal} · Your PDF is already saved and available to your advocate. You can safely close this window while searchable text finishes automatically.`}
            </p>
          </div>
        </div>

        {ocrStatus === "failed" && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={retryOcrMutation.isPending}
            onClick={() => retryOcrMutation.mutate({ scanSessionId: savedResult.scanSessionId })}
            className="shrink-0 h-8 px-2.5 text-[11px] font-bold border-amber-400/50 bg-[#0A1E3E] text-amber-200 hover:bg-amber-400 hover:text-slate-950 rounded-xl gap-1 cursor-pointer"
          >
            <RefreshCw className={`w-3 h-3 ${retryOcrMutation.isPending ? "animate-spin" : ""}`} />
            <span>Retry OCR</span>
          </Button>
        )}
      </div>

      {/* 3. Preview Thumbnail + Primary Actions ("View PDF" + Return to Vault) */}
      <div className="w-full flex flex-col sm:flex-row items-center gap-5 pt-1">
        <div className="relative w-36 sm:w-40 aspect-[3/4] bg-white rounded-none shadow-2xl overflow-hidden border border-slate-300 shrink-0">
          {firstPageThumbUrl ? (
            <img
              src={firstPageThumbUrl}
              alt={savedResult.fileName}
              className="w-full h-full object-contain pointer-events-none block"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-xs font-bold text-slate-500">
              PDF
            </div>
          )}
          <div className="absolute top-2 right-2 px-1.5 py-0.5 rounded bg-slate-950 text-white font-black text-[10px]">
            {savedResult.pageCount}p PDF
          </div>
        </div>

        <div className="w-full flex-1 space-y-2.5">
          <Button
            type="button"
            data-testid="scanner-view-saved-pdf-btn"
            onClick={onViewPdf}
            className="w-full bg-gradient-to-r from-[#E5C67E] via-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 font-black text-sm h-12 rounded-2xl gap-2 shadow-[0_0_20px_rgba(245,181,68,0.3)] cursor-pointer"
          >
            <ExternalLink className="w-4 h-4 stroke-[2.5]" />
            <span>View PDF</span>
          </Button>

          {onDownloadCopy && (
            <Button
              type="button"
              variant="outline"
              onClick={onDownloadCopy}
              className="w-full bg-[#091D3C]/90 hover:bg-[#0E2954] border border-blue-700/60 text-white font-bold text-xs sm:text-sm h-11 rounded-2xl gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4 text-amber-400" />
              <span>Download Copy to Device</span>
            </Button>
          )}

          <Button
            type="button"
            variant="ghost"
            onClick={onClose}
            className="w-full text-blue-200 hover:text-white hover:bg-white/10 font-semibold text-xs h-10 rounded-xl cursor-pointer"
          >
            Done & Return to Document Vault
          </Button>
        </div>
      </div>
    </div>
  );
}

export default WaypointScanStage4Finish;
