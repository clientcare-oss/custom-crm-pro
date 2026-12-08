import React from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Circle,
  FileText,
  Loader2,
  Search,
} from "lucide-react";
import type { PreparedStudentRecordsBundle } from "../../../../server/services/recordsReviewBundle";
import type { CoverageItemStatus, EvaluationCoverageRow } from "./evaluationsData";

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

export interface EvalRightColumnCoords {
  viewerHeader: React.CSSProperties;
  viewerPaper: React.CSSProperties;
  viewerPager: React.CSSProperties;
  coverageHeader: React.CSSProperties;
  coverageBody: React.CSSProperties;
}

interface EvaluationsRightColumnProps {
  coords: EvalRightColumnCoords;
  studentFullName: string;
  pdfList: PreparedStudentRecordsBundle["documents"];
  selectedPdfIdx: number;
  onChangePdfIdx: (idx: number) => void;
  viewerPage: number;
  onChangeViewerPage: (page: number) => void;
  searchOpen: boolean;
  onToggleSearch: () => void;
  searchTerm: string;
  onChangeSearchTerm: (term: string) => void;
  searchHits: Array<{ pdfPageNumber: number; contextSnippet: string }> | undefined;
  searchTotalMatches: number;
  activeDoc: LoadedPdfDoc | undefined;
  isLoadingDoc: boolean;
  highlightKeywords: string[];
  coverage: EvaluationCoverageRow[];
  onCycleCoverage: (coverageId: string) => void;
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

function renderCoverageIcon(status: CoverageItemStatus) {
  const cls = "w-[1.15cqw] h-[1.15cqw] shrink-0";
  switch (status) {
    case "completed":
      return <CheckCircle2 className={`${cls} text-[#15803D] fill-[#DCFCE7]`} />;
    case "consider":
    case "discuss":
      return <AlertCircle className={`${cls} text-[#B45309] fill-[#FEF3C7]`} />;
    case "gap":
      return <AlertCircle className={`${cls} text-[#B91C1C] fill-[#FEE2E2]`} />;
    default:
      return <Circle className={`${cls} text-[#64748B] fill-[#E2E8F0]`} />;
  }
}

/**
 * Right column for PG-056-S04:
 * - Upper bay: < DOCUMENT VIEWER > live Vault PDF/OCR page reader with yellow highlights
 * - Lower bay: Interactive EVALUATION COVERAGE matrix
 */
export function EvaluationsRightColumn({
  coords,
  studentFullName,
  pdfList,
  selectedPdfIdx,
  onChangePdfIdx,
  viewerPage,
  onChangeViewerPage,
  searchOpen,
  onToggleSearch,
  searchTerm,
  onChangeSearchTerm,
  searchHits,
  searchTotalMatches,
  activeDoc,
  isLoadingDoc,
  highlightKeywords,
  coverage,
  onCycleCoverage,
}: EvaluationsRightColumnProps) {
  const activePdf = pdfList[selectedPdfIdx] ?? pdfList[0] ?? null;
  const pages = activeDoc?.index?.pages ?? [];
  const totalPages = Math.max(1, activeDoc?.pageCount || pages.length || 1);
  const currentPageObj = pages.find((p) => p.pdfPageNumber === viewerPage) ?? pages[0] ?? null;

  return (
    <>
      {/* ── TOP-RIGHT HEADER BAR: < DOCUMENT VIEWER > ── */}
      <div
        style={coords.viewerHeader}
        className="absolute z-20 flex items-center justify-between px-[0.35cqw] gap-[0.25cqw]"
      >
        <button
          type="button"
          disabled={pdfList.length <= 1}
          onClick={() => {
            onChangePdfIdx((selectedPdfIdx - 1 + pdfList.length) % Math.max(1, pdfList.length));
            onChangeViewerPage(1);
          }}
          title="Previous evaluation PDF"
          className="text-[#FFE49C] hover:text-white disabled:opacity-35 cursor-pointer transition-colors"
        >
          <ChevronLeft className="w-[1.15cqw] h-[1.15cqw] stroke-[2.5]" />
        </button>

        <span
          title={activePdf?.fileName || "Evaluation Document Viewer"}
          className="wp-rre-serif font-extrabold text-[clamp(11.5px,0.98cqw,18px)] tracking-[0.05em] text-[#1A1004] truncate drop-shadow-[0_1px_0_rgba(255,246,216,0.6)]"
        >
          DOCUMENT VIEWER
        </span>

        <button
          type="button"
          disabled={pdfList.length <= 1}
          onClick={() => {
            onChangePdfIdx((selectedPdfIdx + 1) % Math.max(1, pdfList.length));
            onChangeViewerPage(1);
          }}
          title="Next evaluation PDF"
          className="text-[#FFE49C] hover:text-white disabled:opacity-35 cursor-pointer transition-colors"
        >
          <ChevronRight className="w-[1.15cqw] h-[1.15cqw] stroke-[2.5]" />
        </button>
      </div>

      {/* ── TOP-RIGHT WHITE PAPER VIEWPORT ── */}
      <section
        style={coords.viewerPaper}
        className="absolute z-20 flex flex-col overflow-hidden text-[#111827]"
      >
        {searchOpen && (
          <div className="px-[0.45cqw] py-[0.22cqw] bg-[#EEF2F7] border-b border-slate-300 flex items-center gap-[0.25cqw] shrink-0">
            <Search className="w-[0.88cqw] h-[0.88cqw] text-slate-500 shrink-0" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => onChangeSearchTerm(e.target.value)}
              placeholder="Search evaluation pages…"
              autoFocus
              className="flex-1 bg-white rounded border border-slate-300 px-[0.38cqw] h-[1.85cqw] text-[clamp(11.5px,0.9cqw,16px)] focus:outline-none"
            />
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-[0.65cqw] py-[0.48cqw] text-[clamp(12px,0.96cqw,17.5px)] leading-[1.38] text-[#111827]">
          {isLoadingDoc ? (
            <div className="flex items-center gap-[0.35cqw] text-slate-600 pt-2">
              <Loader2 className="w-[1.05cqw] h-[1.05cqw] animate-spin" />
              <span>Resolving &amp; indexing PDF…</span>
            </div>
          ) : searchTerm.trim().length >= 2 && searchHits ? (
            <div className="space-y-[0.3cqw]">
              <div className="font-bold text-[clamp(11.5px,0.9cqw,16px)] text-sky-900">
                {searchTotalMatches} match(es) in {activePdf?.fileName}
              </div>
              {searchHits.slice(0, 5).map((hit, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    onChangeViewerPage(hit.pdfPageNumber);
                    onToggleSearch();
                  }}
                  className="w-full text-left p-[0.34cqw] rounded bg-[#FEF08A]/75 hover:bg-[#FEF08A] border border-amber-400 cursor-pointer"
                >
                  <span className="font-bold">p.{hit.pdfPageNumber}:</span> {hit.contextSnippet}
                </button>
              ))}
            </div>
          ) : currentPageObj ? (
            <div className="space-y-[0.28cqw]">
              <div className="border-b border-slate-300 pb-[0.24cqw] space-y-[0.08cqw]">
                <div className="font-bold text-[clamp(12.5px,0.98cqw,18px)] text-center text-[#0F172A] truncate">
                  {activeDoc?.fileName || activePdf?.fileName}
                </div>
                <div className="flex items-center justify-between text-[clamp(10.5px,0.82cqw,14.5px)] text-slate-600">
                  <span className="truncate">Student: {studentFullName}</span>
                  <span className="shrink-0 pl-[0.3cqw]">
                    Page: {viewerPage} of {totalPages}
                  </span>
                </div>
              </div>
              {currentPageObj.extractionMethod === "ocr_fallback" && (
                <span className="inline-block px-[0.35cqw] py-[0.06cqw] rounded bg-sky-100 text-sky-900 font-bold text-[clamp(10.5px,0.76cqw,13.5px)]">
                  OCR Scanned Page
                </span>
              )}
              <div className="whitespace-pre-wrap">
                {renderHighlighted(
                  currentPageObj.extractedText || "No text detected on this page.",
                  highlightKeywords
                )}
              </div>
            </div>
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-center text-slate-500 px-[0.6cqw] gap-[0.3cqw]">
              <FileText className="w-[1.8cqw] h-[1.8cqw] text-slate-400" />
              <p className="text-[clamp(12px,0.94cqw,17px)] font-medium">
                {activeDoc?.message || "No evaluation PDFs uploaded yet for this student."}
              </p>
            </div>
          )}
        </div>
      </section>

      {/* ── DOCUMENT VIEWER DARK NAVY PAGER BAR ── */}
      <div
        style={coords.viewerPager}
        className="absolute z-20 px-[0.5cqw] flex items-center justify-between text-[#E8EEF7]"
      >
        <div className="flex items-center gap-[0.28cqw]">
          <button
            type="button"
            onClick={() => onChangeViewerPage(1)}
            disabled={viewerPage <= 1}
            title="First page"
            className="hover:text-[#FFE394] disabled:opacity-35 cursor-pointer"
          >
            <ChevronsLeft className="w-[1.0cqw] h-[1.0cqw]" />
          </button>
          <button
            type="button"
            onClick={() => onChangeViewerPage(Math.max(1, viewerPage - 1))}
            disabled={viewerPage <= 1}
            title="Previous page"
            className="hover:text-[#FFE394] disabled:opacity-35 cursor-pointer"
          >
            <ChevronLeft className="w-[1.05cqw] h-[1.05cqw]" />
          </button>
        </div>

        <span className="text-[clamp(11.5px,0.9cqw,16px)] font-semibold tracking-wide text-[#F3EBD8] tabular-nums">
          Page {viewerPage} of {totalPages}
        </span>

        <div className="flex items-center gap-[0.28cqw]">
          <button
            type="button"
            onClick={() => onChangeViewerPage(Math.min(totalPages, viewerPage + 1))}
            disabled={viewerPage >= totalPages}
            title="Next page"
            className="hover:text-[#FFE394] disabled:opacity-35 cursor-pointer"
          >
            <ChevronRight className="w-[1.05cqw] h-[1.05cqw]" />
          </button>
          <button
            type="button"
            onClick={() => onChangeViewerPage(totalPages)}
            disabled={viewerPage >= totalPages}
            title="Last page"
            className="hover:text-[#FFE394] disabled:opacity-35 cursor-pointer"
          >
            <ChevronsRight className="w-[1.0cqw] h-[1.0cqw]" />
          </button>
          <button
            type="button"
            onClick={onToggleSearch}
            title="Search PDF text"
            className={`hover:text-[#FFE394] cursor-pointer ml-[0.15cqw] ${
              searchOpen ? "text-[#FFE394]" : "text-[#CBD5E1]"
            }`}
          >
            <Search className="w-[0.95cqw] h-[0.95cqw]" />
          </button>
        </div>
      </div>

      {/* ── LOWER-RIGHT HEADER: EVALUATION COVERAGE ── */}
      <div
        style={coords.coverageHeader}
        className="pointer-events-none absolute z-20 flex items-center justify-center text-center px-[0.3cqw]"
      >
        <span className="wp-rre-serif font-extrabold text-[clamp(11.5px,0.96cqw,18px)] tracking-[0.04em] text-[#1A1004] truncate drop-shadow-[0_1px_0_rgba(255,246,216,0.6)]">
          EVALUATION COVERAGE
        </span>
      </div>

      {/* ── LOWER-RIGHT BODY: 6 INTERACTIVE COVERAGE ROWS ── */}
      <section
        style={coords.coverageBody}
        className="absolute z-20 flex flex-col justify-between px-[0.42cqw] py-[0.38cqw] gap-[0.22cqw] overflow-y-auto"
      >
        {coverage.map((row) => {
          const highlightAmber = row.status === "consider" || row.status === "discuss";
          const highlightRed = row.status === "gap";
          return (
            <button
              key={row.id}
              type="button"
              onClick={() => onCycleCoverage(row.id)}
              title="Click to cycle evaluation coverage status"
              className={`w-full flex-1 flex items-center gap-[0.34cqw] px-[0.36cqw] py-[0.16cqw] rounded-[4px] text-left cursor-pointer transition-colors ${
                highlightAmber
                  ? "bg-[#FEF08A]/75 border border-[#D97706]/55 hover:bg-[#FEF08A]"
                  : highlightRed
                  ? "bg-[#FEE2E2]/80 border border-[#DC2626]/55 hover:bg-[#FECACA]"
                  : "hover:bg-[#FFF9EB]/65 border border-transparent"
              }`}
            >
              {renderCoverageIcon(row.status)}
              <span className="text-[clamp(11px,0.86cqw,16px)] font-bold text-[#1A1004] leading-tight truncate">
                {row.label}{" "}
                <span className="font-semibold text-[#4B3212]">({row.detail})</span>
              </span>
            </button>
          );
        })}
      </section>
    </>
  );
}
