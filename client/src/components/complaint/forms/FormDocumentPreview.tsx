/**
 * client/src/components/complaint/forms/FormDocumentPreview.tsx
 *
 * Warm-ivory paper reader for State Complaint Forms (PDF page-by-page rendering
 * via pdfjs-dist, image preview, and safe file fallback) with:
 * - Page navigation (Previous · Page X of Y · Next)
 * - Expanded full-screen reading view with zoom controls
 * - Direct "Open saved file" action
 */

import React, { useEffect, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  Loader2,
  Maximize2,
  X,
  ZoomIn,
  ZoomOut,
  Download,
} from "lucide-react";
import { convertPdfToPageImages, type ImportedPdfPage } from "@/lib/pdfImporter";
import type { StateFormVersionRecord } from "@shared/stateComplaintForms";
import { cn } from "@/lib/utils";

interface FormDocumentPreviewProps {
  version: StateFormVersionRecord | null;
  label?: string;
  compact?: boolean;
  /** Controlled page number (1-indexed) for synchronized comparison mode */
  controlledPage?: number;
  onPageChange?: (page: number, total: number) => void;
  hideExpand?: boolean;
  emptyStateNode?: React.ReactNode;
  testIdPrefix?: string;
}

const pageCache = new Map<string, ImportedPdfPage[]>();

export function FormDocumentPreview({
  version,
  label,
  compact = false,
  controlledPage,
  onPageChange,
  hideExpand = false,
  emptyStateNode,
  testIdPrefix = "scf-preview",
}: FormDocumentPreviewProps) {
  const [pages, setPages] = useState<ImportedPdfPage[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [internalPage, setInternalPage] = useState(1);
  const [isExpanded, setIsExpanded] = useState(false);
  const [expandedZoom, setExpandedZoom] = useState(100);

  const currentPage = controlledPage ?? internalPage;

  useEffect(() => {
    setInternalPage(1);
    setLoadError(null);

    if (!version) {
      setPages([]);
      setLoading(false);
      return;
    }

    const cacheKey = `${version.publicId}:${version.fileSize}`;
    const cached = pageCache.get(cacheKey);
    if (cached) {
      setPages(cached);
      setLoading(false);
      onPageChange?.(1, cached.length);
      return;
    }

    let cancelled = false;
    const mime = (version.mimeType || "").toLowerCase();
    const isImage =
      mime.startsWith("image/") || /\.(png|jpe?g|webp|gif)$/i.test(version.fileName);
    const isPdf = mime.includes("pdf") || /\.pdf$/i.test(version.fileName);

    if (isImage) {
      const single: ImportedPdfPage[] = [
        { pageNumber: 1, dataUrl: version.fileUrl, width: 816, height: 1056 },
      ];
      pageCache.set(cacheKey, single);
      setPages(single);
      setLoading(false);
      onPageChange?.(1, 1);
      return;
    }

    if (!isPdf) {
      setPages([]);
      setLoading(false);
      onPageChange?.(1, 1);
      return;
    }

    setLoading(true);
    (async () => {
      try {
        const res = await fetch(version.fileUrl, { credentials: "include" });
        if (!res.ok) {
          throw new Error(`Could not load saved form (HTTP ${res.status})`);
        }
        const buf = await res.arrayBuffer();
        const rendered = await convertPdfToPageImages(buf, compact ? 1.45 : 1.75);
        if (cancelled) return;
        pageCache.set(cacheKey, rendered);
        setPages(rendered);
        setLoading(false);
        onPageChange?.(1, rendered.length);
      } catch (err: any) {
        if (cancelled) return;
        setLoadError(err?.message || "Unable to render PDF preview.");
        setPages([]);
        setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [version?.publicId, version?.fileSize]);

  const totalPages = Math.max(1, pages.length);
  const clampedPage = Math.max(1, Math.min(totalPages, currentPage));
  const activePageData = pages[clampedPage - 1] ?? null;

  const goToPage = (next: number) => {
    const clamped = Math.max(1, Math.min(totalPages, next));
    setInternalPage(clamped);
    onPageChange?.(clamped, totalPages);
  };

  if (!version) {
    return (
      <div className="scf-ivory-stage flex flex-col items-center justify-center p-5 min-h-[340px]">
        {emptyStateNode ?? (
          <div className="scf-ivory-sheet rounded-md px-6 py-8 max-w-md w-full text-center space-y-2">
            <FileText className="w-8 h-8 mx-auto text-[#8A6D3B]" />
            <p className="font-serif font-semibold text-base text-[#1A1610]">
              No form file on file
            </p>
            <p className="text-xs text-[#4F4636]">
              Upload the state’s official complaint form to preview and verify it here.
            </p>
          </div>
        )}
      </div>
    );
  }

  const isPdfOrImage =
    (version.mimeType || "").toLowerCase().includes("pdf") ||
    (version.mimeType || "").toLowerCase().startsWith("image/") ||
    /\.(pdf|png|jpe?g|webp|gif)$/i.test(version.fileName);

  return (
    <>
      <div
        className="scf-ivory-stage flex flex-col overflow-hidden"
        data-testid={`${testIdPrefix}-container`}
      >
        {/* Compact document control strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-[#041024] border-b border-[#1D3558]/80 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            {label && (
              <span className="px-2 py-0.5 rounded bg-[#0E2447] border border-[#9A7D48]/50 text-[#FFE394] font-serif font-semibold text-[11px] shrink-0">
                {label}
              </span>
            )}
            <span
              className="text-[#D4DFEE] truncate font-medium text-[11.5px]"
              title={version.fileName}
            >
              {version.fileName}
            </span>
            <span className="text-[10.5px] font-mono text-[#8CA2C0] shrink-0">
              v{version.versionNumber}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {pages.length > 1 && (
              <div
                className="flex items-center gap-1 bg-[#020A18] border border-[#243E63] rounded px-1.5 py-0.5"
                data-testid={`${testIdPrefix}-pagination`}
              >
                <button
                  type="button"
                  onClick={() => goToPage(clampedPage - 1)}
                  disabled={clampedPage <= 1}
                  aria-label="Previous page"
                  className="p-0.5 text-[#DFBE77] hover:text-[#FFF4D4] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="font-mono text-[11px] text-[#E6DFCE] px-1">
                  Page {clampedPage} of {totalPages}
                </span>
                <button
                  type="button"
                  onClick={() => goToPage(clampedPage + 1)}
                  disabled={clampedPage >= totalPages}
                  aria-label="Next page"
                  className="p-0.5 text-[#DFBE77] hover:text-[#FFF4D4] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {!hideExpand && (
              <button
                type="button"
                onClick={() => setIsExpanded(true)}
                data-testid={`${testIdPrefix}-expand-btn`}
                className="scf-navy-btn inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium cursor-pointer"
                title="Open expanded reading view"
              >
                <Maximize2 className="w-3 h-3 text-[#DFBE77]" />
                <span>Expand</span>
              </button>
            )}

            <a
              href={version.fileUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-testid={`${testIdPrefix}-open-file-link`}
              className="scf-navy-btn inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium cursor-pointer"
              title="Open saved file in a new browser tab"
            >
              <ExternalLink className="w-3 h-3 text-[#DFBE77]" />
              <span>Open saved file</span>
            </a>
          </div>
        </div>

        {/* Center warm-ivory paper display frame */}
        <div
          className={cn(
            "relative flex-1 flex items-center justify-center p-2 sm:p-2.5 overflow-auto",
            compact ? "min-h-[280px] max-h-[52vh]" : "min-h-[220px] max-h-[38vh]"
          )}
        >
          {loading ? (
            <div className="scf-ivory-sheet rounded-md px-8 py-10 flex flex-col items-center gap-3 w-full max-w-[440px]">
              <Loader2 className="w-6 h-6 animate-spin text-[#8C6A2E]" />
              <span className="text-xs font-medium text-[#4A3F2E]">
                Rendering saved state form…
              </span>
            </div>
          ) : activePageData ? (
            <div className="scf-ivory-sheet rounded-[3px] overflow-hidden max-w-full flex items-center justify-center">
              <img
                src={activePageData.dataUrl}
                alt={`${version.fileName} — Page ${clampedPage} of ${totalPages}`}
                className={cn(
                  "block w-auto h-auto max-w-full object-contain",
                  compact ? "max-h-[46vh]" : "max-h-[35.5vh]"
                )}
                style={{ mixBlendMode: "multiply" }}
                draggable={false}
              />
            </div>
          ) : (
            <div className="scf-ivory-sheet rounded-md px-6 py-8 max-w-md w-full text-center space-y-3">
              <FileText className="w-9 h-9 mx-auto text-[#8A6D3B]" />
              <div className="space-y-1">
                <p className="font-serif font-semibold text-base text-[#1A1610]">
                  {version.fileName}
                </p>
                <p className="text-xs text-[#4F4636]">
                  {loadError
                    ? loadError
                    : isPdfOrImage
                    ? "Preview is unavailable in this frame. Open the saved file directly."
                    : "Saved document is ready to open or download."}
                </p>
              </div>
              <div className="flex items-center justify-center gap-2 pt-1">
                <a
                  href={version.fileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#0A1F3E] text-[#FFF4D4] text-xs font-medium hover:brightness-110"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-[#DFBE77]" />
                  Open saved file
                </a>
                <a
                  href={`${version.fileUrl}?download=1`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[#9A7D48] text-[#1A1610] text-xs font-medium hover:bg-[#ECE3CE]"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download
                </a>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Expanded Reading View Modal */}
      {isExpanded && (
        <div
          className="fixed inset-0 z-[120] bg-[#000616]/90 backdrop-blur-xs flex flex-col p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={`Expanded reading view: ${version.fileName}`}
          data-testid={`${testIdPrefix}-expanded-modal`}
        >
          <div className="scf-panel flex flex-col flex-1 overflow-hidden max-w-5xl w-full mx-auto">
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-[#2A4266] bg-[#06162E]">
              <div className="flex items-center gap-2.5 min-w-0">
                <FileText className="w-4 h-4 text-[#DFBE77] shrink-0" />
                <span className="font-serif text-base font-semibold text-[#FFF4D4] truncate">
                  {version.fileName}
                </span>
                <span className="text-xs font-mono text-[#9CB3D1] shrink-0">
                  Version {version.versionNumber}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {pages.length > 1 && (
                  <div className="flex items-center gap-1 bg-[#030C1C] border border-[#2B466C] rounded px-2 py-1 text-xs">
                    <button
                      type="button"
                      onClick={() => goToPage(clampedPage - 1)}
                      disabled={clampedPage <= 1}
                      className="text-[#DFBE77] disabled:opacity-35 cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <span className="font-mono text-[#FFF4D4] px-1.5">
                      Page {clampedPage} of {totalPages}
                    </span>
                    <button
                      type="button"
                      onClick={() => goToPage(clampedPage + 1)}
                      disabled={clampedPage >= totalPages}
                      className="text-[#DFBE77] disabled:opacity-35 cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                )}

                <div className="flex items-center gap-1 bg-[#030C1C] border border-[#2B466C] rounded px-2 py-1 text-xs">
                  <button
                    type="button"
                    onClick={() => setExpandedZoom((z) => Math.max(60, z - 15))}
                    aria-label="Zoom out"
                    className="text-[#DFBE77] cursor-pointer"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <span className="font-mono text-[#FFF4D4] px-1">{expandedZoom}%</span>
                  <button
                    type="button"
                    onClick={() => setExpandedZoom((z) => Math.min(200, z + 15))}
                    aria-label="Zoom in"
                    className="text-[#DFBE77] cursor-pointer"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                </div>

                <a
                  href={version.fileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="scf-navy-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-[#DFBE77]" />
                  Open saved file
                </a>

                <button
                  type="button"
                  onClick={() => setIsExpanded(false)}
                  aria-label="Close expanded reading view"
                  className="scf-navy-btn inline-flex items-center gap-1 px-2.5 py-1.5 rounded text-xs cursor-pointer"
                >
                  <X className="w-4 h-4 text-[#DFBE77]" />
                  Close
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto bg-[#020A18] p-4 sm:p-6 flex justify-center items-start">
              {activePageData ? (
                <div
                  className="scf-ivory-sheet rounded-[3px] overflow-hidden"
                  style={{ width: `${Math.round((780 * expandedZoom) / 100)}px`, maxWidth: "100%" }}
                >
                  <img
                    src={activePageData.dataUrl}
                    alt={`${version.fileName} — Page ${clampedPage}`}
                    className="w-full h-auto block"
                    style={{ mixBlendMode: "multiply" }}
                    draggable={false}
                  />
                </div>
              ) : (
                <div className="scf-ivory-sheet rounded-md p-8 text-center max-w-md my-auto space-y-3">
                  <FileText className="w-10 h-10 mx-auto text-[#8A6D3B]" />
                  <p className="font-serif text-base font-semibold text-[#1A1610]">
                    {version.fileName}
                  </p>
                  <a
                    href={version.fileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-[#0A1F3E] text-[#FFF4D4] text-xs font-medium"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-[#DFBE77]" />
                    Open saved file
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
