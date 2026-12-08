import React from "react";
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  Loader2,
  TrendingUp,
} from "lucide-react";
import type { FindingCitationRef } from "./findingsData";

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

export interface FindingsEvidenceCoords {
  header: React.CSSProperties;
  citationsList: React.CSSProperties;
  paperViewport: React.CSSProperties;
  pagerBar: React.CSSProperties;
}

interface FindingsSupportingEvidencePanelProps {
  coords: FindingsEvidenceCoords;
  citations: FindingCitationRef[];
  activeFileId: number | null;
  viewerPage: number;
  onSelectCitation: (citation: FindingCitationRef) => void;
  onChangeViewerPage: (page: number) => void;
  activeDoc: LoadedPdfDoc | undefined;
  isLoadingDoc: boolean;
  highlightKeywords: string[];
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
        className="bg-[#FEF08A] text-[#0F172A] px-[0.12cqw] rounded-[2px] font-semibold"
      >
        {part}
      </mark>
    );
  });
}

/**
 * Right-side SUPPORTING EVIDENCE sub-panel for PG-056-S07 Findings & Recommendations Station.
 * Displays clickable PDF citations + live native/OCR page text with yellow highlights.
 */
export function FindingsSupportingEvidencePanel({
  coords,
  citations,
  activeFileId,
  viewerPage,
  onSelectCitation,
  onChangeViewerPage,
  activeDoc,
  isLoadingDoc,
  highlightKeywords,
}: FindingsSupportingEvidencePanelProps) {
  const pages = activeDoc?.index?.pages ?? [];
  const totalPages = Math.max(1, activeDoc?.pageCount || pages.length || 1);
  const currentPageObj = pages.find((p) => p.pdfPageNumber === viewerPage) ?? pages[0] ?? null;

  return (
    <>
      <div
        style={coords.header}
        className="pointer-events-none absolute z-20 flex items-center justify-center text-center px-[0.25cqw]"
      >
        <span className="wp-rre-serif font-extrabold text-[clamp(10px,0.86cqw,16px)] tracking-[0.04em] text-[#1A1004] truncate">
          SUPPORTING EVIDENCE
        </span>
      </div>

      <div
        style={coords.citationsList}
        className="absolute z-20 flex flex-col justify-between gap-[0.22cqw] px-[0.28cqw] py-[0.18cqw] overflow-y-auto"
      >
        {citations.map((cit, idx) => {
          const isSelected = activeFileId !== null && cit.fileId === activeFileId;
          const isProgress = /progress/i.test(cit.label);
          return (
            <button
              key={cit.id || idx}
              type="button"
              onClick={() => onSelectCitation(cit)}
              className={`w-full flex-1 rounded-[4px] px-[0.36cqw] py-[0.16cqw] flex items-center justify-between gap-[0.25cqw] text-left cursor-pointer transition-all ${
                isSelected
                  ? "bg-[#FFF5D6] border-[1.5px] border-[#FFE394] text-[#1A1004]"
                  : "bg-[#EFE0BC] hover:bg-[#F9ECCB] border border-[#9E7B42]/75 text-[#1A1004]"
              }`}
            >
              <div className="flex items-center gap-[0.26cqw] min-w-0">
                {isProgress ? (
                  <TrendingUp className="w-[0.95cqw] h-[0.95cqw] text-[#4E3514] shrink-0" />
                ) : (
                  <FileText className="w-[0.95cqw] h-[0.95cqw] text-[#4E3514] shrink-0" />
                )}
                <span className="wp-rre-serif font-bold text-[clamp(10px,0.82cqw,15px)] truncate">
                  {cit.label}
                </span>
              </div>
              <ExternalLink className="w-[0.82cqw] h-[0.82cqw] text-[#5B3E16] shrink-0" />
            </button>
          );
        })}
      </div>

      <section
        style={coords.paperViewport}
        className="absolute z-20 overflow-y-auto px-[0.45cqw] py-[0.32cqw] text-[clamp(10.5px,0.82cqw,15px)] leading-[1.34] text-[#111827]"
      >
        {isLoadingDoc ? (
          <div className="flex items-center gap-[0.25cqw] text-slate-600 pt-1">
            <Loader2 className="w-[0.95cqw] h-[0.95cqw] animate-spin" />
            <span>Loading PDF…</span>
          </div>
        ) : currentPageObj ? (
          <div className="whitespace-pre-wrap">
            {renderHighlighted(
              currentPageObj.extractedText || "No text detected on this page.",
              highlightKeywords
            )}
          </div>
        ) : (
          <div className="h-full flex items-center justify-center text-center text-slate-500 italic px-[0.3cqw]">
            {activeDoc?.message || "Click a cited record above to preview pages."}
          </div>
        )}
      </section>

      <div
        style={coords.pagerBar}
        className="absolute z-20 px-[0.4cqw] flex items-center justify-between text-[#E8EEF7]"
      >
        <button
          type="button"
          disabled={viewerPage <= 1}
          onClick={() => onChangeViewerPage(Math.max(1, viewerPage - 1))}
          className="hover:text-[#FFE394] disabled:opacity-35 cursor-pointer"
        >
          <ChevronLeft className="w-[0.95cqw] h-[0.95cqw]" />
        </button>
        <span className="text-[clamp(10px,0.78cqw,14px)] font-semibold text-[#F3EBD8] tabular-nums">
          Page {viewerPage} of {totalPages}
        </span>
        <button
          type="button"
          disabled={viewerPage >= totalPages}
          onClick={() => onChangeViewerPage(Math.min(totalPages, viewerPage + 1))}
          className="hover:text-[#FFE394] disabled:opacity-35 cursor-pointer"
        >
          <ChevronRight className="w-[0.95cqw] h-[0.95cqw]" />
        </button>
      </div>
    </>
  );
}
