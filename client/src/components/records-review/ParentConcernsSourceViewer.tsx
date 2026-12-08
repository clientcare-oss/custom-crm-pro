import React from "react";
import {
  ChevronLeft,
  ChevronRight,
  FileText,
  Loader2,
  Mail,
  Phone,
  Pin,
} from "lucide-react";
import type { PreparedStudentRecordsBundle } from "../../../../server/services/recordsReviewBundle";
import {
  formatShortConcernDate,
  type ConcernSourceKind,
  type ParentConcernCallSource,
  type ParentConcernEmailSource,
} from "./parentConcernsData";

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

interface ParentConcernsSourceViewerProps {
  activeTab: ConcernSourceKind;
  onChangeTab: (tab: ConcernSourceKind) => void;
  emails: ParentConcernEmailSource[];
  selectedEmailIdx: number;
  onChangeEmailIdx: (idx: number) => void;
  calls: ParentConcernCallSource[];
  selectedCallIdx: number;
  onChangeCallIdx: (idx: number) => void;
  pdfList: PreparedStudentRecordsBundle["documents"];
  selectedPdfIdx: number;
  onChangePdfIdx: (idx: number) => void;
  pdfPage: number;
  onChangePdfPage: (page: number) => void;
  activeDoc: LoadedPdfDoc | undefined;
  isLoadingDoc: boolean;
  isLoadingSources: boolean;
  highlightKeywords: string[];
  onPinActiveSource: () => void;
}

function renderHighlighted(text: string, keywords: string[]): React.ReactNode {
  const clean = keywords.map((k) => k.trim()).filter((k) => k.length >= 3);
  if (!clean.length || !text) return text;
  const escaped = clean.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const regex = new RegExp(`(${escaped.join("|")})`, "gi");
  const parts = text.split(regex);
  return parts.map((part, idx) => {
    const hit = clean.some((k) => part.toLowerCase() === k.toLowerCase());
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
 * Right-column SOURCE VIEWER for PG-056-S03 (Email / Call / Report tabs + live highlighted paper reader).
 */
export function ParentConcernsSourceViewer({
  activeTab,
  onChangeTab,
  emails,
  selectedEmailIdx,
  onChangeEmailIdx,
  calls,
  selectedCallIdx,
  onChangeCallIdx,
  pdfList,
  selectedPdfIdx,
  onChangePdfIdx,
  pdfPage,
  onChangePdfPage,
  activeDoc,
  isLoadingDoc,
  isLoadingSources,
  highlightKeywords,
  onPinActiveSource,
}: ParentConcernsSourceViewerProps) {
  const activeEmail = emails[selectedEmailIdx] ?? emails[0] ?? null;
  const activeCall = calls[selectedCallIdx] ?? calls[0] ?? null;
  const activePdf = pdfList[selectedPdfIdx] ?? pdfList[0] ?? null;
  const pdfPages = activeDoc?.index?.pages ?? [];
  const totalPdfPages = Math.max(1, activeDoc?.pageCount || pdfPages.length || 1);
  const currentPdfPage =
    pdfPages.find((p) => p.pdfPageNumber === pdfPage) ?? pdfPages[0] ?? null;

  const canPin =
    (activeTab === "email" && Boolean(activeEmail)) ||
    (activeTab === "call" && Boolean(activeCall)) ||
    (activeTab === "report" && Boolean(activePdf));

  return (
    <>
      {/* Top Brushed Brass Header Plaque: SOURCE VIEWER */}
      <div
        style={{ left: "78.6%", top: "23.2%", width: "16.0%", height: "4.4%" }}
        className="pointer-events-none absolute z-20 flex items-center justify-center text-center"
      >
        <span className="wp-rre-serif font-extrabold text-[clamp(12px,1.08cqw,20px)] tracking-[0.06em] text-[#1A1004] drop-shadow-[0_1px_0_rgba(255,246,216,0.6)]">
          SOURCE VIEWER
        </span>
      </div>

      {/* 3 Segmented Admiralty Tabs: Email | Call | Report */}
      <div
        style={{ left: "75.2%", top: "29.4%", width: "22.6%", height: "6.4%" }}
        className="absolute z-20 grid grid-cols-3 gap-[0.3cqw] items-end"
      >
        {(
          [
            { id: "email", label: "Email", icon: Mail, count: emails.length },
            { id: "call", label: "Call", icon: Phone, count: calls.length },
            { id: "report", label: "Report", icon: FileText, count: pdfList.length },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const isSelected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChangeTab(tab.id)}
              className={`h-[90%] rounded-t-[6px] flex items-center justify-center gap-[0.28cqw] px-[0.25cqw] cursor-pointer transition-all ${
                isSelected
                  ? "wp-rre-s03-tab-active text-[#1A1004] font-extrabold"
                  : "wp-rre-s03-tab-idle text-[#E5ECF7] hover:text-[#FFF4D4] font-semibold"
              }`}
            >
              <Icon className="w-[0.98cqw] h-[0.98cqw] shrink-0" />
              <span className="wp-rre-serif text-[clamp(11.5px,0.96cqw,18px)] truncate">
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* Crisp Off-White Paper Viewport */}
      <section
        style={{ left: "75.2%", top: "36.8%", width: "22.6%", height: "35.2%" }}
        className="absolute z-20 flex flex-col overflow-hidden text-[#141A24]"
      >
        <div className="flex-1 overflow-y-auto px-[0.78cqw] py-[0.58cqw] text-[clamp(12.5px,1.0cqw,18px)] leading-[1.42]">
          {activeTab === "email" ? (
            isLoadingSources ? (
              <div className="flex items-center gap-[0.35cqw] text-slate-600 pt-2">
                <Loader2 className="w-[1.05cqw] h-[1.05cqw] animate-spin" />
                <span>Loading synced emails…</span>
              </div>
            ) : activeEmail ? (
              <div className="space-y-[0.42cqw]">
                <div className="border-b border-slate-300/90 pb-[0.35cqw] space-y-[0.12cqw] text-[clamp(11.5px,0.92cqw,16.5px)]">
                  <div className="truncate">
                    <strong className="text-[#0F172A]">From:</strong> {activeEmail.from}
                  </div>
                  <div className="truncate">
                    <strong className="text-[#0F172A]">Date:</strong>{" "}
                    {formatShortConcernDate(activeEmail.date)}
                  </div>
                  <div className="truncate">
                    <strong className="text-[#0F172A]">Subject:</strong> {activeEmail.subject}
                  </div>
                </div>
                <div className="whitespace-pre-wrap text-[#1B2432]">
                  {renderHighlighted(activeEmail.bodyText || activeEmail.snippet, highlightKeywords)}
                </div>
              </div>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center text-slate-500 px-[0.6cqw] gap-[0.35cqw]">
                <Mail className="w-[1.8cqw] h-[1.8cqw] text-slate-400" />
                <p className="text-[clamp(12px,0.95cqw,17px)] font-medium">
                  No synced parent emails linked to this student yet.
                </p>
              </div>
            )
          ) : activeTab === "call" ? (
            isLoadingSources ? (
              <div className="flex items-center gap-[0.35cqw] text-slate-600 pt-2">
                <Loader2 className="w-[1.05cqw] h-[1.05cqw] animate-spin" />
                <span>Loading discovery &amp; phone calls…</span>
              </div>
            ) : activeCall ? (
              <div className="space-y-[0.42cqw]">
                <div className="border-b border-slate-300/90 pb-[0.35cqw] space-y-[0.12cqw] text-[clamp(11.5px,0.92cqw,16.5px)]">
                  <div className="truncate">
                    <strong className="text-[#0F172A]">Call:</strong> {activeCall.title}
                  </div>
                  <div className="truncate">
                    <strong className="text-[#0F172A]">Date:</strong>{" "}
                    {formatShortConcernDate(activeCall.date)}
                  </div>
                  <div className="truncate">
                    <strong className="text-[#0F172A]">Participant:</strong>{" "}
                    {activeCall.participants}
                  </div>
                </div>
                <div className="whitespace-pre-wrap text-[#1B2432]">
                  {renderHighlighted(activeCall.bodyText, highlightKeywords)}
                </div>
              </div>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center text-slate-500 px-[0.6cqw] gap-[0.35cqw]">
                <Phone className="w-[1.8cqw] h-[1.8cqw] text-slate-400" />
                <p className="text-[clamp(12px,0.95cqw,17px)] font-medium">
                  No discovery calls or phone transcripts logged yet.
                </p>
              </div>
            )
          ) : isLoadingDoc ? (
            <div className="flex items-center gap-[0.35cqw] text-slate-600 pt-2">
              <Loader2 className="w-[1.05cqw] h-[1.05cqw] animate-spin" />
              <span>Resolving &amp; indexing PDF…</span>
            </div>
          ) : activePdf && currentPdfPage ? (
            <div className="space-y-[0.35cqw]">
              <div className="border-b border-slate-300 pb-[0.25cqw] flex items-center justify-between gap-[0.3cqw]">
                <span className="font-bold text-[clamp(12px,0.95cqw,17px)] text-[#0F172A] truncate">
                  {activeDoc?.fileName || activePdf.fileName}
                </span>
                {pdfList.length > 1 && (
                  <div className="flex items-center gap-[0.18cqw] shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        onChangePdfIdx((selectedPdfIdx - 1 + pdfList.length) % pdfList.length);
                        onChangePdfPage(1);
                      }}
                      title="Previous student PDF"
                      className="p-[0.1cqw] rounded hover:bg-slate-200 cursor-pointer"
                    >
                      <ChevronLeft className="w-[0.95cqw] h-[0.95cqw]" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onChangePdfIdx((selectedPdfIdx + 1) % pdfList.length);
                        onChangePdfPage(1);
                      }}
                      title="Next student PDF"
                      className="p-[0.1cqw] rounded hover:bg-slate-200 cursor-pointer"
                    >
                      <ChevronRight className="w-[0.95cqw] h-[0.95cqw]" />
                    </button>
                  </div>
                )}
              </div>
              {currentPdfPage.extractionMethod === "ocr_fallback" && (
                <span className="inline-block px-[0.35cqw] py-[0.06cqw] rounded bg-sky-100 text-sky-900 font-bold text-[clamp(10.5px,0.78cqw,13.5px)]">
                  OCR Scanned Page
                </span>
              )}
              <div className="whitespace-pre-wrap text-[#1B2432]">
                {renderHighlighted(
                  currentPdfPage.extractedText || "No text detected on this page.",
                  highlightKeywords
                )}
              </div>
            </div>
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-center text-slate-500 px-[0.6cqw] gap-[0.35cqw]">
              <FileText className="w-[1.8cqw] h-[1.8cqw] text-slate-400" />
              <p className="text-[clamp(12px,0.95cqw,17px)] font-medium">
                {activeDoc?.message || "No PDF reports uploaded yet for this student."}
              </p>
            </div>
          )}
        </div>

        {/* Sleek Footer Strip: Source Pager + Link Evidence Pin */}
        <div className="h-[2.35cqw] bg-[#07182E] border-t border-[#C5A059]/45 px-[0.5cqw] flex items-center justify-between gap-[0.3cqw] text-[#EFE6D2] shrink-0">
          {activeTab === "email" ? (
            <div className="flex items-center gap-[0.28cqw] text-[clamp(11px,0.86cqw,15.5px)]">
              <button
                type="button"
                disabled={emails.length <= 1}
                onClick={() => onChangeEmailIdx((selectedEmailIdx - 1 + emails.length) % Math.max(1, emails.length))}
                className="hover:text-[#FFE394] disabled:opacity-35 cursor-pointer"
              >
                <ChevronLeft className="w-[1.0cqw] h-[1.0cqw]" />
              </button>
              <span className="tabular-nums font-semibold">
                {emails.length > 0 ? `${selectedEmailIdx + 1} / ${emails.length}` : "0 / 0"}
              </span>
              <button
                type="button"
                disabled={emails.length <= 1}
                onClick={() => onChangeEmailIdx((selectedEmailIdx + 1) % Math.max(1, emails.length))}
                className="hover:text-[#FFE394] disabled:opacity-35 cursor-pointer"
              >
                <ChevronRight className="w-[1.0cqw] h-[1.0cqw]" />
              </button>
            </div>
          ) : activeTab === "call" ? (
            <div className="flex items-center gap-[0.28cqw] text-[clamp(11px,0.86cqw,15.5px)]">
              <button
                type="button"
                disabled={calls.length <= 1}
                onClick={() => onChangeCallIdx((selectedCallIdx - 1 + calls.length) % Math.max(1, calls.length))}
                className="hover:text-[#FFE394] disabled:opacity-35 cursor-pointer"
              >
                <ChevronLeft className="w-[1.0cqw] h-[1.0cqw]" />
              </button>
              <span className="tabular-nums font-semibold">
                {calls.length > 0 ? `${selectedCallIdx + 1} / ${calls.length}` : "0 / 0"}
              </span>
              <button
                type="button"
                disabled={calls.length <= 1}
                onClick={() => onChangeCallIdx((selectedCallIdx + 1) % Math.max(1, calls.length))}
                className="hover:text-[#FFE394] disabled:opacity-35 cursor-pointer"
              >
                <ChevronRight className="w-[1.0cqw] h-[1.0cqw]" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-[0.28cqw] text-[clamp(11px,0.86cqw,15.5px)]">
              <button
                type="button"
                disabled={pdfPage <= 1}
                onClick={() => onChangePdfPage(Math.max(1, pdfPage - 1))}
                className="hover:text-[#FFE394] disabled:opacity-35 cursor-pointer"
              >
                <ChevronLeft className="w-[1.0cqw] h-[1.0cqw]" />
              </button>
              <span className="tabular-nums font-semibold">
                p.{pdfPage} / {totalPdfPages}
              </span>
              <button
                type="button"
                disabled={pdfPage >= totalPdfPages}
                onClick={() => onChangePdfPage(Math.min(totalPdfPages, pdfPage + 1))}
                className="hover:text-[#FFE394] disabled:opacity-35 cursor-pointer"
              >
                <ChevronRight className="w-[1.0cqw] h-[1.0cqw]" />
              </button>
            </div>
          )}

          {canPin && (
            <button
              type="button"
              onClick={onPinActiveSource}
              className="inline-flex items-center gap-[0.22cqw] px-[0.45cqw] py-[0.12cqw] rounded bg-[#DFBE77] hover:bg-[#F0D182] text-[#07162B] font-bold text-[clamp(10.5px,0.82cqw,14.5px)] cursor-pointer transition-colors"
            >
              <Pin className="w-[0.82cqw] h-[0.82cqw]" />
              <span>Link Evidence</span>
            </button>
          )}
        </div>
      </section>
    </>
  );
}
