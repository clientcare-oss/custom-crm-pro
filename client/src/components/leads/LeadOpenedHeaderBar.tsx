import React from "react";
import { ArrowLeft, History, Plus, Users } from "lucide-react";
import { LeadStageStrip, type WorkspaceStageTab } from "./LeadStageStrip";
import { formatFamilyPassTitle } from "./leadPassHelpers";

interface LeadOpenedHeaderBarProps {
  parentName: string;
  studentSummary: string;
  statusSummary: string;
  nextActionLabel: string;
  isOverdue: boolean;
  isClosed: boolean;
  persistedStage: "inquiry" | "discovery" | "decision" | "onboarding" | "active";
  viewedStage: WorkspaceStageTab;
  historyCount: number;
  openDrawer: "contacts" | "history" | null;
  onBackToDispenser: () => void;
  onSelectStage: (stage: WorkspaceStageTab) => void;
  onToggleDrawer: (drawer: "contacts" | "history") => void;
  onAddLead: () => void;
}

export function LeadOpenedHeaderBar({
  parentName,
  studentSummary,
  statusSummary,
  nextActionLabel,
  isOverdue,
  isClosed,
  persistedStage,
  viewedStage,
  historyCount,
  openDrawer,
  onBackToDispenser,
  onSelectStage,
  onToggleDrawer,
  onAddLead,
}: LeadOpenedHeaderBarProps) {
  const familyPassHeading = formatFamilyPassTitle(parentName);

  return (
    <div className="rounded-xl border border-[#c5a059]/40 bg-[#071126]/95 p-4 sm:p-5 shadow-[0_14px_34px_rgba(0,0,0,0.75)] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#c5a059]/22">
        <div className="flex items-center gap-3 flex-wrap min-w-0">
          <button
            type="button"
            onClick={onBackToDispenser}
            data-testid="back-to-lead-center-btn"
            className="inline-flex items-center gap-2 h-9 px-3.5 rounded-lg text-xs sm:text-sm font-semibold text-[#f5eedb] bg-[#040c20] border border-[#c5a059]/55 hover:border-[#ebd093] hover:bg-[#0b1938] transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4 text-[#dfbe77]" />
            <span>Back to Lead Center</span>
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2
                className="font-serif text-xl sm:text-2xl font-bold text-[#faf2df] leading-tight truncate"
                data-testid="workspace-family-name"
              >
                {familyPassHeading}
              </h2>
              {studentSummary && (
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-[#0c1b3b] border border-[#c5a059]/35 text-[#dfd5bd]">
                  Student: {studentSummary}
                </span>
              )}
            </div>
            <p
              className="text-xs text-[#b5c2db] mt-0.5"
              data-testid="workspace-status-next-summary"
            >
              <span>{parentName}</span>
              <span className="mx-1.5 text-[#c5a059]/60">•</span>
              <span>{statusSummary}</span>
              <span className="mx-1.5 text-[#c5a059]/60">•</span>
              <span className={isOverdue ? "text-rose-300 font-semibold" : "text-[#e5ca8c]"}>
                Next: {nextActionLabel}
              </span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <button
            type="button"
            onClick={() => onToggleDrawer("contacts")}
            data-testid="toggle-contact-drawer-btn"
            className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
              openDrawer === "contacts"
                ? "bg-[#b4904d] text-[#071226] border-[#ebd093]"
                : "bg-[#040c20] text-[#dfd5bd] border-[#c5a059]/35 hover:border-[#dfbe77]"
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Family &amp; Contacts</span>
          </button>

          <button
            type="button"
            onClick={() => onToggleDrawer("history")}
            data-testid="toggle-history-drawer-btn"
            className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
              openDrawer === "history"
                ? "bg-[#b4904d] text-[#071226] border-[#ebd093]"
                : "bg-[#040c20] text-[#dfd5bd] border-[#c5a059]/35 hover:border-[#dfbe77]"
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>History</span>
            <span className="px-1.5 py-0.2 rounded text-[10.5px] font-mono bg-black/25">
              {historyCount}
            </span>
          </button>

          <button
            type="button"
            onClick={onAddLead}
            data-testid="new-service-inquiry-btn"
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg text-xs font-bold bg-gradient-to-b from-[#ebd093] to-[#bc964c] text-[#111521] border border-[#f5e3b4] hover:brightness-105 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>Add Lead</span>
          </button>
        </div>
      </div>

      <LeadStageStrip
        currentPersistedStage={persistedStage}
        viewedStage={viewedStage}
        onSelectStage={onSelectStage}
        isClosed={isClosed}
      />
    </div>
  );
}
