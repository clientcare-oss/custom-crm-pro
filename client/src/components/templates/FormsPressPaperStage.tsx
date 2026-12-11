import React from "react";
import { cn } from "@/lib/utils";
import {
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FilePlus2,
  Maximize2,
  Paperclip,
  Pencil,
  Trash2,
} from "lucide-react";
import {
  BrassPaperOutletPull,
  BrassPressRoller,
  BrassPullButton,
} from "./FormsPressHardware";
import { WorksheetSheetRenderer } from "./WorksheetSheetRenderer";
import type {
  PressTabId,
  PurchasableItem,
  SavedWorksheet,
} from "./formsPressTypes";
import { splitWorksheetIntoPages } from "./formsPressTypes";

export interface FormsPressPaperStageProps {
  activeTab: PressTabId;
  selectedEmail: any | null;
  selectedWorksheet: SavedWorksheet | null;
  selectedPurchasable: PurchasableItem | null;
  selectedAgreement: any | null;
  isWorksheetExpanded: boolean;
  worksheetPageIndex: number;
  isPullAnimating: boolean;
  onExpandWorksheet: () => void;
  onBackToTemplates: () => void;
  onPageChange: (nextIndex: number) => void;
  onEditMaster: () => void;
  onDeleteMaster?: () => void;
  onActivatePull: () => void;
  onCreateWorksheet: (templateKey?: string) => void;
  onBuildNewMaster: () => void;
}

const STARTER_WORKSHEETS = [
  { id: "behavior-log", label: "Daily Behavior Log (with Table)" },
  { id: "discovery-call", label: "Discovery Call Intake" },
  { id: "meltdown-reflection", label: "Meltdown Reflection" },
];

export function FormsPressPaperStage({
  activeTab,
  selectedEmail,
  selectedWorksheet,
  selectedPurchasable,
  selectedAgreement,
  isWorksheetExpanded,
  worksheetPageIndex,
  isPullAnimating,
  onExpandWorksheet,
  onBackToTemplates,
  onPageChange,
  onEditMaster,
  onDeleteMaster,
  onActivatePull,
  onCreateWorksheet,
  onBuildNewMaster,
}: FormsPressPaperStageProps) {
  const worksheetPages = selectedWorksheet
    ? splitWorksheetIntoPages(selectedWorksheet.worksheet)
    : [];
  const totalWorksheetPages = Math.max(1, worksheetPages.length);
  const clampedPage = Math.max(0, Math.min(worksheetPageIndex, totalWorksheetPages - 1));

  const hasSelectedItem =
    (activeTab === "email-templates" && Boolean(selectedEmail)) ||
    (activeTab === "saved-worksheets" && Boolean(selectedWorksheet)) ||
    (activeTab === "purchasables" && Boolean(selectedPurchasable)) ||
    (activeTab === "agreement-templates" && Boolean(selectedAgreement));

  const pullLabel =
    activeTab === "email-templates"
      ? "Start email draft"
      : activeTab === "saved-worksheets"
        ? "Start worksheet"
        : activeTab === "agreement-templates"
          ? "Prepare agreement"
          : null;

  const editMasterBtnCls =
    "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[7px] text-[12px] font-sans font-semibold text-[#182334] bg-[#F7F1E2] border border-[#8F8066] hover:bg-[#EFE4CC] hover:border-[#5D4F38] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#122B47] cursor-pointer transition-colors shadow-[0_1px_3px_rgba(0,0,0,0.12)]";

  return (
    <section
      aria-label="Template preview press"
      data-testid="forms-press-stage"
      data-expanded={isWorksheetExpanded ? "true" : "false"}
      className="min-w-0 flex-1 flex flex-col"
    >
      {/* Upper Turned Brushed-Brass Press Roller */}
      <BrassPressRoller isTurning={isPullAnimating} />

      {/* Warm Ivory Paper Sheet Emerging Underneath Roller */}
      <div
        className={cn(
          "relative mx-auto w-[96%] -mt-[8px] flex-1 flex flex-col transition-all duration-300 motion-reduce:transition-none",
          isWorksheetExpanded ? "max-w-full" : ""
        )}
      >
        <article
          data-testid="forms-press-paper-sheet"
          className={cn(
            "relative flex-1 flex flex-col border-x border-[#B8A889] text-[#172130] shadow-[0_16px_38px_rgba(0,0,0,0.72)] overflow-hidden",
            isWorksheetExpanded
              ? "min-h-[360px] max-h-[calc(100vh-275px)]"
              : "min-h-[385px] max-h-[calc(100vh-285px)]"
          )}
          style={{
            backgroundColor: "#F5EEE0",
            backgroundImage:
              "radial-gradient(ellipse at 50% 0%, rgba(255,253,246,0.78) 0%, rgba(244,235,216,0.94) 68%, rgba(233,222,198,0.98) 100%)",
          }}
        >
          {/* Subtle paper fiber overlay */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-[0.14] mix-blend-multiply"
            style={{
              backgroundImage: "url('/decor/parchment-paper-clean.jpg')",
              backgroundSize: "cover",
            }}
          />
          {/* Cast top shadow from brass roller onto paper */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-5 bg-gradient-to-b from-black/32 via-black/10 to-transparent z-10"
          />

          {/* Scrollable Paper Interior */}
          <div
            data-testid="forms-press-paper-scroll"
            className={cn(
              "relative z-10 flex-1 overflow-y-auto overflow-x-hidden",
              isWorksheetExpanded
                ? "px-6 sm:px-10 lg:px-14 pt-6 pb-8"
                : "px-5 sm:px-8 lg:px-10 pt-6 pb-6"
            )}
          >
            {/* ── 1. EMAIL TEMPLATE PREVIEW ──────────────────────────────── */}
            {activeTab === "email-templates" &&
              (selectedEmail ? (
                <div className="space-y-4">
                  <header className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <h2
                        data-testid="forms-press-preview-title"
                        className="text-[24px] sm:text-[30px] font-bold tracking-tight text-[#121D2E] leading-tight break-words"
                        style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                      >
                        {selectedEmail.name}
                      </h2>
                      <p
                        data-testid="forms-press-email-subject"
                        className="mt-1.5 text-[14.5px] sm:text-[15.5px] text-[#1D283A]"
                        style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}
                      >
                        <strong className="font-bold text-[#0F1B2C]">Subject:</strong>{" "}
                        {selectedEmail.subject || "(No subject)"}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={onEditMaster}
                        data-testid="forms-press-edit-master-btn"
                        className={editMasterBtnCls}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Edit Master</span>
                      </button>
                      {onDeleteMaster && (
                        <button
                          type="button"
                          onClick={onDeleteMaster}
                          title="Delete master template"
                          aria-label="Delete master template"
                          className="p-1.5 rounded-[7px] text-[#7D2B36] bg-[#F7F1E2] border border-[#C7A6AA] hover:bg-[#FBEBED] cursor-pointer transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </header>

                  <hr className="border-t border-[#9B8E76]/75" />

                  <div
                    data-testid="forms-press-email-body"
                    className="text-[15px] sm:text-[16px] leading-[1.72] text-[#1B2536] break-words [&_p]:mb-3.5 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:mb-3 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:mb-3 [&_li]:mb-1 [&_a]:text-[#164178] [&_a]:underline [&_strong]:text-[#0D1726]"
                    style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}
                    dangerouslySetInnerHTML={{
                      __html:
                        selectedEmail.body ||
                        "<p><em>This email template has no body text yet.</em></p>",
                    }}
                  />

                  {Array.isArray(selectedEmail.attachments) &&
                    selectedEmail.attachments.length > 0 && (
                      <div className="pt-3 border-t border-[#CBBFA6] flex flex-wrap items-center gap-2 font-sans">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-[#4E5C70] inline-flex items-center gap-1">
                          <Paperclip className="w-3.5 h-3.5" />
                          Master Attachments:
                        </span>
                        {selectedEmail.attachments.map((att: any) => (
                          <span
                            key={att.publicId || att.name}
                            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#EAE0C9] border border-[#BFA982] text-[11.5px] font-medium text-[#1D283A]"
                          >
                            {att.name}
                          </span>
                        ))}
                      </div>
                    )}
                </div>
              ) : (
                <div className="py-16 text-center space-y-3">
                  <p
                    className="text-[20px] font-bold text-[#1B2638]"
                    style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                  >
                    No email templates match your filter
                  </p>
                  <p className="text-[13.5px] text-[#515F73]">
                    Clear the search box or create a new master email template.
                  </p>
                  <button
                    type="button"
                    onClick={onBuildNewMaster}
                    className={editMasterBtnCls}
                  >
                    Build New Email Template
                  </button>
                </div>
              ))}

            {/* ── 2. SAVED WORKSHEETS PREVIEW (COMPACT & EXPANDED) ───────── */}
            {activeTab === "saved-worksheets" &&
              (selectedWorksheet ? (
                <div className="space-y-4">
                  <header className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#9B8E76]/75">
                    <div className="min-w-0 flex-1">
                      <h2
                        data-testid="forms-press-preview-title"
                        className={cn(
                          "font-bold tracking-tight text-[#121D2E] leading-tight break-words",
                          isWorksheetExpanded
                            ? "text-[26px] sm:text-[32px]"
                            : "text-[22px] sm:text-[26px]"
                        )}
                        style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                      >
                        {selectedWorksheet.name}
                      </h2>
                      <div className="mt-1 flex items-center gap-2.5 flex-wrap font-sans text-[12px] text-[#4C5A6E]">
                        <span>
                          {totalWorksheetPages}{" "}
                          {totalWorksheetPages === 1 ? "page" : "pages"}
                        </span>
                        {selectedWorksheet.updatedAt && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Updated {selectedWorksheet.updatedAt}</span>
                          </>
                        )}
                        <span className="inline-flex items-center px-2 py-0.5 rounded bg-[#EAE1CD] border border-[#C7B797] text-[10.5px] font-semibold text-[#334155]">
                          Read-only master preview
                        </span>
                      </div>
                    </div>

                    {/* Upper-Right Worksheet Actions: Edit Master + Expand worksheet */}
                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                      <button
                        type="button"
                        onClick={onEditMaster}
                        data-testid="forms-press-edit-master-btn"
                        className={editMasterBtnCls}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Edit Master</span>
                      </button>

                      {!isWorksheetExpanded && (
                        <button
                          type="button"
                          onClick={onExpandWorksheet}
                          data-testid="forms-press-expand-worksheet-btn"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[7px] text-[12px] font-sans font-semibold text-[#FAF2DE] bg-[#122B47] border border-[#2C4F7C] hover:bg-[#193A5E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C5A059] cursor-pointer transition-colors shadow-[0_2px_6px_rgba(0,0,0,0.22)]"
                        >
                          <Maximize2 className="w-3.5 h-3.5 text-[#F0D388]" />
                          <span>Expand worksheet</span>
                        </button>
                      )}
                    </div>
                  </header>

                  <WorksheetSheetRenderer
                    worksheetItem={selectedWorksheet}
                    pageIndex={clampedPage}
                    expanded={isWorksheetExpanded}
                  />

                  {/* Subtle inline page indicator in compact preview when multi-page */}
                  {!isWorksheetExpanded && totalWorksheetPages > 1 && (
                    <div className="pt-2 border-t border-[#CBBFA6] flex items-center justify-between gap-2 font-sans text-[12px] text-[#475569]">
                      <span>
                        Showing Page {clampedPage + 1} of {totalWorksheetPages}
                      </span>
                      <button
                        type="button"
                        onClick={onExpandWorksheet}
                        className="font-semibold text-[#122B47] underline underline-offset-2 hover:text-[#1D4ED8] cursor-pointer"
                      >
                        Expand worksheet to read all {totalWorksheetPages} pages
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div
                  data-testid="forms-press-empty-worksheets"
                  className="py-10 text-center space-y-4 max-w-lg mx-auto"
                >
                  <div className="w-12 h-12 rounded-xl bg-[#EAE0C8] border border-[#C3B18E] flex items-center justify-center mx-auto text-[#122B47]">
                    <FilePlus2 className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <h2
                      className="text-[22px] font-bold text-[#121D2E]"
                      style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                    >
                      No saved worksheets yet
                    </h2>
                    <p className="text-[13.5px] text-[#4C5A6E] leading-relaxed">
                      Create a master worksheet in Worksheet Studio and save it to preview, expand, and launch fresh working copies directly from this press.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    {STARTER_WORKSHEETS.map((starter) => (
                      <button
                        key={starter.id}
                        type="button"
                        onClick={() => onCreateWorksheet(starter.id)}
                        className={editMasterBtnCls}
                      >
                        + {starter.label}
                      </button>
                    ))}
                  </div>
                </div>
              ))}

            {/* ── 3. PURCHASABLES PREVIEW ────────────────────────────────── */}
            {activeTab === "purchasables" &&
              (selectedPurchasable ? (
                <div className="space-y-4">
                  <header className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#9B8E76]/75">
                    <div>
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <h2
                          data-testid="forms-press-preview-title"
                          className="text-[24px] sm:text-[28px] font-bold text-[#121D2E] leading-tight"
                          style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                        >
                          {selectedPurchasable.name}
                        </h2>
                        {selectedPurchasable.badge && (
                          <span className="font-sans text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#122B47] text-[#F5DC93]">
                            {selectedPurchasable.badge}
                          </span>
                        )}
                      </div>
                      <p className="font-serif text-[20px] font-bold text-[#7C5A1D] mt-1">
                        {selectedPurchasable.price}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={onEditMaster}
                      data-testid="forms-press-edit-master-btn"
                      className={editMasterBtnCls}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Edit Master</span>
                    </button>
                  </header>

                  <p
                    className="text-[15.5px] leading-[1.7] text-[#1D2737]"
                    style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}
                  >
                    {selectedPurchasable.description}
                  </p>

                  <div className="rounded-md border border-[#C6B799] bg-[#FAF4E7] p-4 space-y-2">
                    <h3 className="font-sans text-[11.5px] font-bold uppercase tracking-wider text-[#152B49]">
                      Included in this resource pack
                    </h3>
                    <ul className="space-y-1.5 text-[14px] text-[#1F2B3D]">
                      {selectedPurchasable.includedItems.map((inc, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <CheckCircle2 className="w-4 h-4 text-[#1E6E4A] shrink-0 mt-0.5" />
                          <span>{inc}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              ) : (
                <div className="py-16 text-center text-[14px] text-[#515F73]">
                  Select a resource pack from the index to inspect its contents.
                </div>
              ))}

            {/* ── 4. AGREEMENT TEMPLATES PREVIEW ─────────────────────────── */}
            {activeTab === "agreement-templates" &&
              (selectedAgreement ? (
                <div className="space-y-4">
                  <header className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#9B8E76]/75">
                    <div className="min-w-0 flex-1">
                      <h2
                        data-testid="forms-press-preview-title"
                        className="text-[24px] sm:text-[28px] font-bold text-[#121D2E] leading-tight"
                        style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                      >
                        {selectedAgreement.name}
                      </h2>
                      <div className="mt-1.5 flex items-center gap-2 flex-wrap font-sans text-[12px]">
                        <span className="px-2 py-0.5 rounded bg-[#122B47] text-[#F5DC93] font-semibold">
                          Version {selectedAgreement.version || 1}
                        </span>
                        {selectedAgreement.status === "active" ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#E0F2E9] border border-[#8AC9AA] text-[#145335] font-semibold">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Approved for Signing Desk
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#EFE6D2] border border-[#C4B089] text-[#5B461F] font-semibold">
                            <Clock className="w-3.5 h-3.5" />
                            Draft (Not yet approved)
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={onEditMaster}
                        data-testid="forms-press-edit-master-btn"
                        className={editMasterBtnCls}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Edit Master</span>
                      </button>
                      {onDeleteMaster && (
                        <button
                          type="button"
                          onClick={onDeleteMaster}
                          title="Archive agreement template"
                          aria-label="Archive agreement template"
                          className="p-1.5 rounded-[7px] text-[#7D2B36] bg-[#F7F1E2] border border-[#C7A6AA] hover:bg-[#FBEBED] cursor-pointer transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </header>

                  <div
                    className="text-[14.5px] sm:text-[15.5px] leading-[1.7] text-[#1B2536] break-words [&_p]:mb-3 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5"
                    style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}
                    dangerouslySetInnerHTML={{
                      __html:
                        selectedAgreement.content ||
                        "<p><em>No agreement wording entered yet.</em></p>",
                    }}
                  />
                </div>
              ) : (
                <div className="py-16 text-center space-y-3">
                  <p
                    className="text-[20px] font-bold text-[#1B2638]"
                    style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                  >
                    No agreement templates yet
                  </p>
                  <p className="text-[13.5px] text-[#515F73]">
                    Create and approve your first service agreement template for the Agreements Signing Desk.
                  </p>
                  <button
                    type="button"
                    onClick={onBuildNewMaster}
                    className={editMasterBtnCls}
                  >
                    Create Agreement Template
                  </button>
                </div>
              ))}
          </div>
        </article>
      </div>

      {/* ── BOTTOM RAIL: Stationary Expanded Worksheet Rail OR Standard Paper Outlet Pull ── */}
      {isWorksheetExpanded && activeTab === "saved-worksheets" && selectedWorksheet ? (
        <div
          data-testid="forms-press-expanded-bottom-rail"
          className="relative z-20 mt-2 rounded-[10px] border border-[#B99345]/75 px-3.5 sm:px-5 lg:pr-20 py-2 shadow-[0_12px_28px_rgba(0,0,0,0.78),inset_0_1px_0_rgba(255,244,208,0.16)] flex flex-col sm:flex-row items-center justify-between gap-2.5"
          style={{
            background: "linear-gradient(180deg, #132C4B 0%, #0A1D35 58%, #061224 100%)",
          }}
        >
          {/* Left: Back to templates */}
          <button
            type="button"
            onClick={onBackToTemplates}
            data-testid="forms-press-back-to-templates-btn"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-[8px] text-[13px] font-semibold text-[#FAF2DE] bg-[#07162B] border border-[#C9A457]/60 hover:border-[#FFE394] hover:text-[#FFE394] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFE394] cursor-pointer transition-colors shrink-0"
          >
            <ArrowLeft className="w-4 h-4 text-[#E5C16C]" />
            <span>Back to templates</span>
          </button>

          {/* Center: Multi-Page Pagination (only shown when > 1 page) */}
          {totalWorksheetPages > 1 ? (
            <div
              data-testid="forms-press-pagination"
              className="flex items-center gap-2.5 shrink-0"
            >
              <button
                type="button"
                disabled={clampedPage === 0}
                onClick={() => onPageChange(clampedPage - 1)}
                data-testid="forms-press-page-prev"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[7px] text-[12.5px] font-semibold text-[#FAF2DE] bg-[#07162B] border border-[#32517B] hover:border-[#D4B062] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFE394]"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Previous</span>
              </button>

              <span
                data-testid="forms-press-page-indicator"
                className="px-3.5 py-1.5 rounded-[7px] text-[12.5px] font-serif font-bold text-[#141C28] border border-[#6E4E17] shadow-[inset_0_1px_0_rgba(255,250,224,0.8)] whitespace-nowrap"
                style={{
                  background:
                    "linear-gradient(180deg, #F5DF9A 0%, #D4AC57 58%, #B28534 100%)",
                }}
              >
                Page {clampedPage + 1} of {totalWorksheetPages}
              </span>

              <button
                type="button"
                disabled={clampedPage >= totalWorksheetPages - 1}
                onClick={() => onPageChange(clampedPage + 1)}
                data-testid="forms-press-page-next"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[7px] text-[12.5px] font-semibold text-[#FAF2DE] bg-[#07162B] border border-[#32517B] hover:border-[#D4B062] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFE394]"
              >
                <span>Next</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="hidden sm:block text-[12px] text-[#C6D4E8]">
              Full worksheet preview · Read-only master
            </div>
          )}

          {/* Right: Centered/Stationary Brass Pull ("Start worksheet") */}
          <BrassPullButton
            label="Start worksheet"
            onClick={onActivatePull}
            isPulling={isPullAnimating}
            testId="forms-press-brass-pull"
            className="shrink-0 py-1.5 px-5 sm:px-6 text-[13.5px]"
          />
        </div>
      ) : pullLabel ? (
        <BrassPaperOutletPull
          label={pullLabel}
          onClick={onActivatePull}
          disabled={!hasSelectedItem}
          isAdvancing={isPullAnimating}
          testId="forms-press-brass-pull"
        />
      ) : (
        /* Clean machined brass press base ledge for Purchasables */
        <div
          aria-hidden="true"
          className="w-full h-[14px] mt-1 rounded-[5px] border border-[#4E3611] shadow-[0_8px_18px_rgba(0,0,0,0.75)]"
          style={{
            background: "linear-gradient(180deg, #D9B462 0%, #9E772E 60%, #6B4D18 100%)",
          }}
        />
      )}
    </section>
  );
}
