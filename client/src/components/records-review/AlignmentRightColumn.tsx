import React from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileText,
  Loader2,
} from "lucide-react";
import type { PreparedStudentRecordsBundle } from "../../../../server/services/recordsReviewBundle";

interface LoadedPdfDoc {
  fileId: number;
  fileName: string;
  pageCount?: number;
  message?: string | null;
  index?: {
    pages?: Array<{
      pdfPageNumber: number;
      extractedText: string;
      extractionMethod?: string;
    }>;
  } | null;
}

export interface AlignmentRightColumnCoords {
  gaugeTitle: React.CSSProperties;
  gaugePivot: React.CSSProperties;
  gaugeScore: React.CSSProperties;
  summaryHeader: React.CSSProperties;
  summaryBody: React.CSSProperties;
  evidenceHeader: React.CSSProperties;
  evidencePaper: React.CSSProperties;
  evidencePager: React.CSSProperties;
}

interface AlignmentRightColumnProps {
  coords: AlignmentRightColumnCoords;
  scorePct: number;
  needleAngleDeg: number;
  fullyAddressedCount: number;
  partiallyAddressedCount: number;
  notAddressedCount: number;
  proposedFindingsCount: number;
  pdfList: PreparedStudentRecordsBundle["documents"];
  selectedPdfIdx: number;
  onChangePdfIdx: (idx: number) => void;
  viewerPage: number;
  onChangeViewerPage: (page: number) => void;
  activeDoc: LoadedPdfDoc | undefined;
  isLoadingDoc: boolean;
  highlightKeywords: string[];
  onJumpToFindings: () => void;
}

function renderHighlighted(text: string, terms: string[]): React.ReactNode {
  const clean = terms.map((t) => t.trim()).filter((t) => t.length >= 3);
  if (!clean.length || !text) return text;
  const escaped = clean.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const regex = new RegExp(`(${escaped.join("|")})`, "gi");
  const parts = text.split(regex);
  return parts.map((part, idx) => {
    const hit = clean.some((t) => part.toLowerCase() === t.toLowerCase());
    if (!hit) return <React.Fragment key={idx}>{part}</React.Fragment>;
    return (
      <mark
        key={idx}
        className="bg-[#FEF08A] text-[#0F172A] px-[0.14cqw] rounded-[2px] font-semibold"
      >
        {part}
      </mark>
    );
  });
}

/**
 * Right column for PG-056-S06 Alignment Station:
 * - Live ALIGNMENT SCORE semicircular brass needle gauge & percentage readout
 * - Live ANALYSIS SUMMARY breakdown counts
 * - Live EVIDENCE VIEWER reading student Vault PDFs with yellow highlights
 */
export function AlignmentRightColumn({
  coords,
  scorePct,
  needleAngleDeg,
  fullyAddressedCount,
  partiallyAddressedCount,
  notAddressedCount,
  proposedFindingsCount,
  pdfList,
  selectedPdfIdx,
  onChangePdfIdx,
  viewerPage,
  onChangeViewerPage,
  activeDoc,
  isLoadingDoc,
  highlightKeywords,
  onJumpToFindings,
}: AlignmentRightColumnProps) {
  const activePdf = pdfList[selectedPdfIdx] ?? pdfList[0] ?? null;
  const pages = activeDoc?.index?.pages ?? [];
  const totalPages = Math.max(1, activeDoc?.pageCount || pages.length || 1);
  const currentPageObj = pages.find((p) => p.pdfPageNumber === viewerPage) ?? pages[0] ?? null;

  return (
    <>
      {/* ── TOP-RIGHT: ALIGNMENT SCORE GAUGE LABEL, 3D BRASS NEEDLE & LIVE % ── */}
      <div
        style={coords.gaugeTitle}
        className="pointer-events-none absolute z-20 flex items-center justify-center text-center"
      >
        <span className="wp-rre-serif font-extrabold text-[clamp(10px,0.84cqw,15.5px)] tracking-[0.06em] text-[#1A1004] drop-shadow-[0_1px_0_rgba(255,246,216,0.6)]">
          ALIGNMENT SCORE
        </span>
      </div>

      {/* Live 3D Machined Brass Needle */}
      <div
        style={coords.gaugePivot}
        className="pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-1/2"
      >
        <div
          className="w-full h-full transition-transform duration-700 ease-out"
          style={{ transform: `rotate(${needleAngleDeg}deg)` }}
        >
          <svg
            viewBox="-14 -88 28 106"
            className="overflow-visible w-full h-full"
            style={{
              position: "absolute",
              left: "50%",
              top: "50%",
              width: "min(1.8cqw, 3.2cqh)",
              height: "min(6.4cqw, 11.4cqh)",
              transform: "translate(-50%, -82%)",
              filter: "drop-shadow(0 2px 4px rgba(0, 0, 0, 0.85))",
            }}
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="wpRreAlignNeedleL" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#FFF9DC" />
                <stop offset="60%" stopColor="#F0C765" />
                <stop offset="100%" stopColor="#B8832A" />
              </linearGradient>
              <linearGradient id="wpRreAlignNeedleR" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#A8721D" />
                <stop offset="100%" stopColor="#422806" />
              </linearGradient>
              <radialGradient id="wpRreAlignHub" cx="38%" cy="32%" r="68%">
                <stop offset="0%" stopColor="#FFF5C8" />
                <stop offset="50%" stopColor="#D8A94B" />
                <stop offset="100%" stopColor="#3B2406" />
              </radialGradient>
            </defs>
            <polygon points="0,-82 -4.2,10 0,14" fill="url(#wpRreAlignNeedleL)" />
            <polygon points="0,-82 0,14 4.2,10" fill="url(#wpRreAlignNeedleR)" />
            <circle cx="0" cy="0" r="8" fill="url(#wpRreAlignHub)" stroke="#3D2607" strokeWidth="1.2" />
          </svg>
        </div>
      </div>

      {/* Live Percentage Readout Inside Dark Cutout */}
      <div
        style={coords.gaugeScore}
        className="pointer-events-none absolute z-30 flex items-center justify-center text-center"
      >
        <span className="wp-rre-serif font-extrabold text-[clamp(16px,1.52cqw,28px)] leading-none text-[#FFF4D2] tabular-nums drop-shadow-[0_2px_5px_rgba(0,0,0,0.95)]">
          {scorePct}%
        </span>
      </div>

      {/* ── MIDDLE-RIGHT: ANALYSIS SUMMARY ── */}
      <div
        style={coords.summaryHeader}
        className="pointer-events-none absolute z-20 flex items-center justify-center text-center"
      >
        <span className="wp-rre-serif font-extrabold text-[clamp(11px,0.94cqw,17.5px)] tracking-[0.04em] text-[#1A1004] drop-shadow-[0_1px_0_rgba(255,246,216,0.6)]">
          ANALYSIS SUMMARY
        </span>
      </div>

      <section
        style={coords.summaryBody}
        className="absolute z-20 px-[0.48cqw] py-[0.35cqw] flex flex-col justify-between gap-[0.22cqw] text-[#1A1004]"
      >
        <div className="flex-1 flex items-center gap-[0.35cqw] border-b border-[#8C6D3B]/25">
          <CheckCircle2 className="w-[1.2cqw] h-[1.2cqw] text-[#15803D] fill-[#DCFCE7] shrink-0" />
          <span className="wp-rre-serif font-bold text-[clamp(11px,0.9cqw,16.5px)] truncate">
            {fullyAddressedCount} {fullyAddressedCount === 1 ? "Need" : "Needs"} Fully Addressed
          </span>
        </div>

        <div className="flex-1 flex items-center gap-[0.35cqw] border-b border-[#8C6D3B]/25">
          <AlertCircle className="w-[1.2cqw] h-[1.2cqw] text-[#B45309] fill-[#FEF3C7] shrink-0" />
          <span className="wp-rre-serif font-bold text-[clamp(11px,0.9cqw,16.5px)] truncate">
            {partiallyAddressedCount} Partially Addressed
          </span>
        </div>

        <div className="flex-1 flex items-center gap-[0.35cqw] border-b border-[#8C6D3B]/25">
          <AlertCircle className="w-[1.2cqw] h-[1.2cqw] text-[#B91C1C] fill-[#FEE2E2] shrink-0" />
          <span className="wp-rre-serif font-bold text-[clamp(11px,0.9cqw,16.5px)] truncate">
            {notAddressedCount} Not Adequately Addressed
          </span>
        </div>

        <button
          type="button"
          onClick={onJumpToFindings}
          className="flex-1 flex items-center gap-[0.35cqw] text-left hover:bg-[#FFF9EB]/65 rounded px-[0.15cqw] cursor-pointer transition-colors"
        >
          <FileText className="w-[1.15cqw] h-[1.15cqw] text-[#35230C] shrink-0" />
          <span className="wp-rre-serif font-bold text-[clamp(11px,0.9cqw,16.5px)] truncate underline decoration-[#8C6D3B]/55">
            {proposedFindingsCount} Proposed {proposedFindingsCount === 1 ? "Finding" : "Findings"}
          </span>
        </button>
      </section>

      {/* ── LOWER-RIGHT: EVIDENCE VIEWER ── */}
      <div
        style={coords.evidenceHeader}
        className="absolute z-20 flex items-center justify-between px-[0.45cqw] gap-[0.2cqw]"
      >
        <button
          type="button"
          disabled={pdfList.length <= 1}
          onClick={() => {
            onChangePdfIdx((selectedPdfIdx - 1 + pdfList.length) % Math.max(1, pdfList.length));
            onChangeViewerPage(1);
          }}
          title="Previous student PDF"
          className="text-[#2A1906] hover:text-black disabled:opacity-30 cursor-pointer"
        >
          <ChevronLeft className="w-[1.0cqw] h-[1.0cqw] stroke-[2.5]" />
        </button>
        <span className="wp-rre-serif font-extrabold text-[clamp(11px,0.94cqw,17.5px)] tracking-[0.04em] text-[#1A1004] truncate">
          EVIDENCE VIEWER
        </span>
        <button
          type="button"
          disabled={pdfList.length <= 1}
          onClick={() => {
            onChangePdfIdx((selectedPdfIdx + 1) % Math.max(1, pdfList.length));
            onChangeViewerPage(1);
          }}
          title="Next student PDF"
          className="text-[#2A1906] hover:text-black disabled:opacity-30 cursor-pointer"
        >
          <ChevronRight className="w-[1.0cqw] h-[1.0cqw] stroke-[2.5]" />
        </button>
      </div>

      <section
        style={coords.evidencePaper}
        className="absolute z-20 overflow-y-auto px-[0.6cqw] py-[0.42cqw] text-[clamp(11.5px,0.92cqw,17px)] leading-[1.36] text-[#111827]"
      >
        {isLoadingDoc ? (
          <div className="flex items-center gap-[0.32cqw] text-slate-600 pt-1">
            <Loader2 className="w-[1.0cqw] h-[1.0cqw] animate-spin" />
            <span>Loading PDF…</span>
          </div>
        ) : currentPageObj ? (
          <div className="space-y-[0.25cqw]">
            <div className="font-bold text-[clamp(11.5px,0.94cqw,17px)] text-[#0F172A] border-b border-slate-300 pb-[0.18cqw] truncate">
              {activeDoc?.fileName || activePdf?.fileName} (p. {viewerPage})
            </div>
            <div className="whitespace-pre-wrap">
              {renderHighlighted(
                currentPageObj.extractedText || "No text detected on this page.",
                highlightKeywords
              )}
            </div>
          </div>
        ) : (
          <div className="h-full flex items-center justify-center text-center text-slate-500 italic px-[0.4cqw]">
            {activeDoc?.message || "Upload IEP or Evaluation PDFs to inspect cited passages."}
          </div>
        )}
      </section>

      <div
        style={coords.evidencePager}
        className="absolute z-20 px-[0.55cqw] flex items-center justify-between text-[#E8EEF7]"
      >
        <button
          type="button"
          disabled={viewerPage <= 1}
          onClick={() => onChangeViewerPage(Math.max(1, viewerPage - 1))}
          className="hover:text-[#FFE394] disabled:opacity-35 cursor-pointer"
        >
          <ChevronLeft className="w-[1.05cqw] h-[1.05cqw]" />
        </button>
        <span className="text-[clamp(11px,0.88cqw,16px)] font-semibold text-[#F3EBD8] tabular-nums">
          Page {viewerPage} of {totalPages}
        </span>
        <button
          type="button"
          disabled={viewerPage >= totalPages}
          onClick={() => onChangeViewerPage(Math.min(totalPages, viewerPage + 1))}
          className="hover:text-[#FFE394] disabled:opacity-35 cursor-pointer"
        >
          <ChevronRight className="w-[1.05cqw] h-[1.05cqw]" />
        </button>
      </div>
    </>
  );
}
