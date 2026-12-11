import React from "react";
import { cn } from "@/lib/utils";
import type {
  SavedWorksheet,
  WorksheetSection,
} from "./formsPressTypes";
import { splitWorksheetIntoPages } from "./formsPressTypes";

interface WorksheetSheetRendererProps {
  worksheetItem: SavedWorksheet;
  /** 0-based active page index for multi-page worksheets */
  pageIndex: number;
  expanded?: boolean;
}

/**
 * Pure read-only renderer for Saved Worksheets on the warm ivory Forms Press sheet.
 * Renders every section type faithfully — including structured tables, checkboxes,
 * prompts, multi-line response fields, document checklists, and rating scales —
 * with comfortable reading typography and zero horizontal overflow.
 */
export function WorksheetSheetRenderer({
  worksheetItem,
  pageIndex,
  expanded = false,
}: WorksheetSheetRendererProps) {
  const doc = worksheetItem.worksheet;
  const fill = worksheetItem.fill || {};
  const pages = splitWorksheetIntoPages(doc);
  const clampedPageIdx = Math.max(0, Math.min(pageIndex, Math.max(0, pages.length - 1)));
  const pageSections: WorksheetSection[] = pages[clampedPageIdx] || [];
  const isFirstPage = clampedPageIdx === 0;

  return (
    <div
      data-testid="worksheet-sheet-preview"
      data-page-number={clampedPageIdx + 1}
      data-page-count={pages.length}
      className={cn(
        "w-full text-[#192230] select-text",
        expanded ? "space-y-6 text-[15px] leading-[1.68]" : "space-y-4 text-[13.5px] leading-[1.6]"
      )}
      style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}
    >
      {/* Page 1 Header Metadata, Intro & Reassurance Box */}
      {isFirstPage && (
        <div className="space-y-3.5">
          {doc.docTagline && (
            <p className="text-[13.5px] italic text-[#425066] -mt-1">{doc.docTagline}</p>
          )}

          {Array.isArray(doc.metaFields) && doc.metaFields.length > 0 && (
            <div
              className={cn(
                "grid gap-x-5 gap-y-2.5 rounded-md border border-[#C8BBA0] bg-[#EFE7D5]/80 px-3.5 py-2.5",
                expanded ? "grid-cols-1 sm:grid-cols-3" : "grid-cols-1 sm:grid-cols-2"
              )}
            >
              {doc.metaFields.map((mf, i) => {
                const val = fill[mf.valueKey] || fill[`meta_${mf.valueKey}`] || "";
                return (
                  <div key={`${mf.valueKey}-${i}`} className="flex items-baseline gap-2 min-w-0">
                    <span className="font-sans text-[11px] font-bold uppercase tracking-wider text-[#334155] shrink-0">
                      {mf.label}
                    </span>
                    <span className="flex-1 min-w-0 border-b border-[#8C7F66] pb-0.5 text-[13px] text-[#111827] truncate">
                      {val || "\u00A0"}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {doc.introText && (
            <p className="text-[#253042] leading-relaxed">{doc.introText}</p>
          )}

          {doc.dontNeedTo && (
            <div className="rounded-md border border-[#C6B697] bg-[#EAE0C8]/75 px-4 py-3 space-y-1.5">
              <p className="font-sans text-[11px] font-bold uppercase tracking-wider text-[#1C2A40]">
                {doc.dontNeedTo.title}
              </p>
              <ul className="list-disc pl-5 space-y-0.5 text-[13px] text-[#283447]">
                {(doc.dontNeedTo.items || []).map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
              {doc.dontNeedTo.script && (
                <p className="pt-1 italic text-[13px] text-[#3B4B62] whitespace-pre-line">
                  {doc.dontNeedTo.script}
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* Multi-page continuation indicator for Page 2+ */}
      {!isFirstPage && (
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#CBBFA6] font-sans text-[11px] font-semibold uppercase tracking-wider text-[#556275]">
          <span className="truncate">{doc.docMainTitle || worksheetItem.name}</span>
          <span className="shrink-0">
            Page {clampedPageIdx + 1} of {pages.length}
          </span>
        </div>
      )}

      {/* Worksheet Sections on Active Page */}
      {pageSections.length === 0 ? (
        <div className="rounded-md border border-dashed border-[#BEB095] py-8 px-4 text-center text-[13px] text-[#5B6678]">
          This worksheet page has no sections yet.
        </div>
      ) : (
        <div className={cn(expanded ? "space-y-6" : "space-y-4")}>
          {pageSections.map((section, sIdx) => (
            <WorksheetSectionBlock
              key={section.id || `sec-${sIdx}`}
              section={section}
              fill={fill}
              expanded={expanded}
            />
          ))}
        </div>
      )}

      {/* Closing Quote on Final Page */}
      {clampedPageIdx === pages.length - 1 && doc.quote && (
        <div className="pt-3 border-t border-[#CBBFA6] text-center italic text-[13px] text-[#475569]">
          &ldquo;{doc.quote}&rdquo;
        </div>
      )}
    </div>
  );
}

function WorksheetSectionBlock({
  section,
  fill,
  expanded,
}: {
  section: WorksheetSection;
  fill: Record<string, any>;
  expanded: boolean;
}) {
  const fillValKey = `section_${section.id}`;
  const rawFill = fill[fillValKey];

  return (
    <section
      data-testid={`worksheet-section-${section.type}`}
      className="space-y-2.5"
    >
      {section.title && (
        <div className="border-b border-[#C6B89D] pb-1">
          <h3 className="font-sans text-[12px] sm:text-[13px] font-extrabold uppercase tracking-[0.06em] text-[#11243E]">
            {section.title}
          </h3>
          {section.subtitle && (
            <p className="text-[12.5px] sm:text-[13px] text-[#465368] mt-0.5 leading-snug">
              {section.subtitle}
            </p>
          )}
        </div>
      )}

      {/* 1. Structured Table (events_table or generic table) */}
      {(section.type === "events_table" || section.type === "table") && (
        <div className="w-full overflow-x-auto rounded-md border border-[#A6977B]">
          <table
            data-testid="worksheet-preview-table"
            className="w-full border-collapse table-fixed text-left"
          >
            <thead>
              <tr className="bg-[#122B47] text-[#FAF2DE]">
                {(section.headers && section.headers.length > 0
                  ? section.headers
                  : ["Time", "Situation", "Student Response", "Support / Notes"]
                ).map((hdr, idx) => (
                  <th
                    key={idx}
                    className="font-sans text-[10.5px] sm:text-[11px] font-bold uppercase tracking-wider px-2.5 py-2 border-r border-[#2B4B74] last:border-r-0 break-words"
                  >
                    {hdr}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#C4B598] bg-[#FAF6EC]">
              {(() => {
                const headers =
                  section.headers && section.headers.length > 0
                    ? section.headers
                    : ["Time", "Situation", "Student Response", "Support / Notes"];
                const existingRows: string[][] = Array.isArray(section.rows)
                  ? section.rows
                  : Array.isArray(rawFill)
                    ? rawFill
                    : [];
                const displayRows =
                  existingRows.length > 0
                    ? existingRows
                    : Array.from({ length: expanded ? 4 : 3 }, () =>
                        headers.map(() => "")
                      );
                return displayRows.map((row, rIdx) => (
                  <tr key={rIdx} className="align-top odd:bg-[#F7F1E3]">
                    {headers.map((_, cIdx) => {
                      const cellText =
                        Array.isArray(row) && row[cIdx]
                          ? String(row[cIdx])
                          : fill[`${fillValKey}_row_${rIdx}_col_${cIdx}`] || "";
                      return (
                        <td
                          key={cIdx}
                          className={cn(
                            "px-2.5 py-2 border-r border-[#C4B598] last:border-r-0 text-[#1D2533] break-words",
                            expanded ? "min-h-[34px] text-[13px]" : "min-h-[28px] text-[12px]"
                          )}
                        >
                          {cellText || (
                            <span className="inline-block h-4 text-[#94A3B8]">&nbsp;</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ));
              })()}
            </tbody>
          </table>
        </div>
      )}

      {/* 2. Checkbox Groups */}
      {section.type === "checkbox_groups" && (
        <div
          className={cn(
            "grid gap-3",
            expanded ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1 sm:grid-cols-2"
          )}
        >
          {(section.categories || []).map((cat, cIdx) => (
            <div
              key={cat.id || `cat-${cIdx}`}
              className="rounded-md border border-[#CBBFA5] bg-[#FAF5E9] p-3 space-y-2"
            >
              <div className="font-sans text-[11px] font-bold uppercase tracking-wider text-[#152B49] border-b border-[#DCD1B9] pb-1">
                {cat.title}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1.5">
                {(cat.items || []).map((item, iIdx) => {
                  const isChecked = Boolean(
                    fill[`${fillValKey}_${cat.id}_${item}`] ||
                      fill[`${section.id}_${cat.id}_${iIdx}`]
                  );
                  return (
                    <div
                      key={`${item}-${iIdx}`}
                      className="flex items-start gap-2 text-[12.5px] text-[#222C3C] leading-snug"
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          "mt-[2px] w-[14px] h-[14px] rounded-[2px] border flex items-center justify-center shrink-0 font-sans text-[10px] font-bold",
                          isChecked
                            ? "bg-[#122B47] border-[#122B47] text-[#FAF2DE]"
                            : "bg-white border-[#8E8168] text-transparent"
                        )}
                      >
                        ✓
                      </span>
                      <span className="break-words">{item}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 3. Text Prompts & Numbered Questions */}
      {(section.type === "text_prompts" || section.type === "questions") && (
        <div className="space-y-2.5">
          {(section.prompts || []).map((prompt, pIdx) => {
            const answer =
              fill[`${fillValKey}_${pIdx}`] ||
              fill[`${section.id}_prompt_${pIdx}`] ||
              "";
            return (
              <div key={pIdx} className="space-y-1">
                <p className="font-sans text-[12.5px] font-semibold text-[#18263A]">
                  {section.type === "questions" ? `${pIdx + 1}. ` : ""}
                  {prompt}
                </p>
                <div className="min-h-[34px] rounded-[4px] border border-[#C6B99E] bg-[#FCF9F1] px-3 py-1.5 text-[13px] text-[#1D2533]">
                  {answer ? (
                    <span>{answer}</span>
                  ) : (
                    <span className="block border-b border-dotted border-[#C0B39A] mt-3" />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 4. Open Multi-Line Response Field (text_area) */}
      {section.type === "text_area" && (
        <div className="min-h-[76px] rounded-[5px] border border-[#BEB095] bg-[#FCF9F1] px-3.5 py-2.5 text-[13.5px] text-[#1D2533] space-y-4">
          {typeof rawFill === "string" && rawFill.trim() ? (
            <p className="whitespace-pre-wrap">{rawFill}</p>
          ) : (
            <>
              <div className="border-b border-[#D2C6AF] h-4" />
              <div className="border-b border-[#D2C6AF] h-4" />
              <div className="border-b border-[#D2C6AF] h-4" />
            </>
          )}
        </div>
      )}

      {/* 5. Document Request Checklist */}
      {section.type === "document_request" && (
        <div className="space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {(section.items || []).map((docName, idx) => (
              <div
                key={idx}
                className="flex items-center gap-2 text-[12.5px] text-[#222C3C]"
              >
                <span
                  aria-hidden="true"
                  className="w-[14px] h-[14px] rounded-[2px] border border-[#8E8168] bg-white shrink-0"
                />
                <span>{docName}</span>
              </div>
            ))}
          </div>
          {section.bubbleText && (
            <div className="rounded-md border border-[#C8BA9F] bg-[#EFE6D2] px-3.5 py-2 text-[12.5px] italic text-[#364459]">
              {section.bubbleText}
            </div>
          )}
        </div>
      )}

      {/* 6. Smiley Overview & Recovery Progress Scales */}
      {section.type === "smiley_overview" && (
        <div className="flex flex-wrap items-center gap-3 pt-1">
          {["Great Day", "Okay / Mixed Day", "Challenging Day"].map((opt) => (
            <span
              key={opt}
              className="inline-flex items-center gap-2 rounded-full border border-[#B8AA8F] bg-[#FCF9F1] px-3 py-1 font-sans text-[12px] text-[#253143]"
            >
              <span className="w-3 h-3 rounded-full border border-[#8E8168]" />
              {opt}
            </span>
          ))}
        </div>
      )}

      {section.type === "recovery_progress" && (
        <div className="flex flex-wrap items-center gap-3 pt-1">
          {["Needs Support", "Stabilizing", "Calm & Regulated"].map((stage) => (
            <span
              key={stage}
              className="inline-flex items-center gap-2 rounded-md border border-[#B8AA8F] bg-[#FCF9F1] px-3 py-1 font-sans text-[12px] text-[#253143]"
            >
              <span className="w-3 h-3 rounded-[2px] border border-[#8E8168]" />
              {stage}
            </span>
          ))}
        </div>
      )}
    </section>
  );
}
