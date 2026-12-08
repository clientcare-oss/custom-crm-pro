import React from "react";
import {
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  ExternalLink,
  FileText,
  Plus,
  Target,
} from "lucide-react";
import type { PreparedStudentRecordsBundle } from "../../../../server/services/recordsReviewBundle";
import {
  mapSmartStatusToLamp,
  SMART_CRITERIA,
  type SmartGoalItem,
} from "./iepAnalysisData";

const LAMP_V = "20261208-unified4k";

export interface IepRightColumnCoords {
  studentCard: React.CSSProperties;
  smartHeader: React.CSSProperties;
  smartLampsBay: React.CSSProperties;
  goalSummaryCard: React.CSSProperties;
  evidenceHeader: React.CSSProperties;
  evidenceBody: React.CSSProperties;
}

interface IepSmartGoalAndEvidenceColumnProps {
  coords: IepRightColumnCoords;
  studentFullName: string;
  currentIepDate: string;
  onChangeIepDate: (val: string, commit?: boolean) => void;
  goals: SmartGoalItem[];
  selectedGoalIdx: number;
  onSelectGoalIdx: (idx: number) => void;
  onAddGoal: () => void;
  onCycleSmartLetter: (goalId: string, letter: "S" | "M" | "A" | "R" | "T") => void;
  onUpdateGoalSummary: (goalId: string, summary: string, commit?: boolean) => void;
  evidenceDocs: Array<{
    fileId: number | null;
    label: string;
    date: string;
  }>;
  onOpenEvidenceDoc: (fileId: number | null, label: string) => void;
  bundle?: PreparedStudentRecordsBundle;
}

/**
 * Right column for PG-056-S05 IEP Analysis Station:
 * - Student & IEP Date plaque
 * - Interactive SMART GOAL INSPECTOR with 5 clickable Fresnel S-M-A-R-T pilot lamps
 * - Editable Goal Summary parchment card
 * - Live clickable EVIDENCE & DOCUMENTS vault links
 */
export function IepSmartGoalAndEvidenceColumn({
  coords,
  studentFullName,
  currentIepDate,
  onChangeIepDate,
  goals,
  selectedGoalIdx,
  onSelectGoalIdx,
  onAddGoal,
  onCycleSmartLetter,
  onUpdateGoalSummary,
  evidenceDocs,
  onOpenEvidenceDoc,
}: IepSmartGoalAndEvidenceColumnProps) {
  const activeGoal = goals[selectedGoalIdx] ?? goals[0] ?? null;

  return (
    <>
      {/* ── TOP-RIGHT STUDENT & IEP DATE PLAQUE ── */}
      <div
        style={coords.studentCard}
        className="absolute z-20 flex items-center gap-[0.55cqw] px-[0.65cqw] py-[0.25cqw] text-[#1A1004]"
      >
        <ClipboardList className="w-[1.95cqw] h-[1.95cqw] text-[#2A1906] stroke-[1.9] shrink-0" />
        <div className="min-w-0 flex-1 space-y-[0.06cqw] leading-[1.18]">
          <div className="flex items-center gap-[0.3cqw] text-[clamp(11.5px,0.94cqw,17.5px)] truncate">
            <strong className="wp-rre-serif shrink-0">Student:</strong>
            <span className="font-bold truncate">{studentFullName}</span>
          </div>
          <div className="flex items-center gap-[0.3cqw] text-[clamp(11px,0.9cqw,17px)]">
            <strong className="wp-rre-serif shrink-0">IEP Date:</strong>
            <input
              type="text"
              value={currentIepDate}
              onChange={(e) => onChangeIepDate(e.target.value, false)}
              onBlur={() => onChangeIepDate(currentIepDate, true)}
              className="flex-1 min-w-0 bg-transparent hover:bg-[#FFF9EB]/65 focus:bg-white rounded px-[0.18cqw] font-semibold focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* ── SMART GOAL INSPECTOR HEADER (< SMART GOAL INSPECTOR · Goal X of N >) ── */}
      <div
        style={coords.smartHeader}
        className="absolute z-20 flex items-center justify-between px-[0.45cqw] gap-[0.22cqw]"
      >
        <button
          type="button"
          disabled={goals.length <= 1}
          onClick={() => onSelectGoalIdx((selectedGoalIdx - 1 + goals.length) % Math.max(1, goals.length))}
          title="Previous IEP goal"
          className="text-[#FFE49C] hover:text-white disabled:opacity-35 cursor-pointer shrink-0"
        >
          <ChevronLeft className="w-[1.15cqw] h-[1.15cqw] stroke-[2.6]" />
        </button>

        <div className="flex flex-col items-center justify-center text-center leading-[1.06] min-w-0">
          <span className="wp-rre-serif font-extrabold text-[clamp(11px,0.94cqw,17.5px)] tracking-[0.04em] text-[#1A1004] truncate">
            SMART GOAL INSPECTOR
          </span>
          <span className="text-[clamp(10px,0.78cqw,14.5px)] font-bold text-[#3B260A]">
            (Goal {goals.length > 0 ? selectedGoalIdx + 1 : 0} of {goals.length})
          </span>
        </div>

        <div className="flex items-center gap-[0.12cqw] shrink-0">
          <button
            type="button"
            disabled={goals.length <= 1}
            onClick={() => onSelectGoalIdx((selectedGoalIdx + 1) % Math.max(1, goals.length))}
            title="Next IEP goal"
            className="text-[#FFE49C] hover:text-white disabled:opacity-35 cursor-pointer"
          >
            <ChevronRight className="w-[1.15cqw] h-[1.15cqw] stroke-[2.6]" />
          </button>
          <button
            type="button"
            onClick={onAddGoal}
            title="Add another Annual Goal to inspect"
            className="w-[1.25cqw] h-[1.25cqw] rounded bg-[#1A1004]/85 hover:bg-[#1A1004] text-[#FFE598] flex items-center justify-center cursor-pointer"
          >
            <Plus className="w-[0.82cqw] h-[0.82cqw] stroke-[2.6]" />
          </button>
        </div>
      </div>

      {/* ── 5 GLOWING INTERACTIVE S-M-A-R-T FRESNEL PILOT LAMPS ── */}
      <div
        style={coords.smartLampsBay}
        className="absolute z-20 grid grid-cols-5 gap-[0.22cqw] items-center px-[0.35cqw]"
      >
        {SMART_CRITERIA.map((crit) => {
          const status = activeGoal ? activeGoal[crit.key] : "review";
          const lamp = mapSmartStatusToLamp(status);
          return (
            <button
              key={crit.key}
              type="button"
              disabled={!activeGoal}
              onClick={() => activeGoal && onCycleSmartLetter(activeGoal.id, crit.key)}
              title={`${crit.label}: ${status === "met" ? "Met" : status === "review" ? "Needs Review" : "Missing"} — click to toggle`}
              className="h-full flex flex-col items-center justify-center text-center group cursor-pointer focus:outline-none"
            >
              <div className="relative w-[3.35cqw] h-[3.35cqw] flex items-center justify-center group-hover:scale-105 transition-transform">
                <img
                  src={`/assets/records-review/lamps/lamp-${lamp}.png?v=${LAMP_V}`}
                  alt={`${crit.label} ${status}`}
                  draggable={false}
                  className={`wp-rre-lamp wp-rre-lamp-${lamp} w-full h-full`}
                />
                <span className="pointer-events-none absolute inset-0 flex items-center justify-center wp-rre-serif font-extrabold text-[clamp(14px,1.35cqw,25px)] text-[#FFFDF5] drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]">
                  {crit.key}
                </span>
              </div>
              <span className="mt-[0.22cqw] text-[clamp(9.5px,0.74cqw,13.5px)] font-bold text-[#EFE6D2] leading-[1.06] text-center drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                {crit.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* ── GOAL SUMMARY PARCHMENT CARD ── */}
      <div
        style={coords.goalSummaryCard}
        className="absolute z-20 px-[0.65cqw] py-[0.42cqw] text-[#1A1004] flex flex-col overflow-hidden"
      >
        <div className="flex items-center justify-between gap-[0.3cqw] pb-[0.2cqw] shrink-0">
          <div className="flex items-center gap-[0.35cqw] min-w-0">
            <Target className="w-[1.4cqw] h-[1.4cqw] text-[#35230C] stroke-[2.1] shrink-0" />
            <span className="wp-rre-serif font-extrabold text-[clamp(12px,1.02cqw,19px)] text-[#1A1004] truncate">
              Goal Summary
            </span>
          </div>
          {evidenceDocs[0] && (
            <button
              type="button"
              onClick={() => onOpenEvidenceDoc(evidenceDocs[0].fileId, evidenceDocs[0].label)}
              title="Open Current IEP PDF"
              className="p-[0.14cqw] rounded hover:bg-[#1C1206]/10 text-[#4A3210] cursor-pointer shrink-0"
            >
              <ExternalLink className="w-[0.95cqw] h-[0.95cqw]" />
            </button>
          )}
        </div>

        {activeGoal ? (
          <textarea
            value={activeGoal.summary}
            onChange={(e) => onUpdateGoalSummary(activeGoal.id, e.target.value, false)}
            onBlur={() => onUpdateGoalSummary(activeGoal.id, activeGoal.summary, true)}
            placeholder="Paste or edit the exact annual goal text from the IEP…"
            className="wp-rre-parchment-scroll flex-1 w-full resize-none bg-transparent hover:bg-[#FFF9EB]/55 focus:bg-[#FFFDF5] rounded px-[0.22cqw] py-[0.12cqw] text-[clamp(11.5px,0.92cqw,17px)] leading-[1.34] font-medium text-[#1A1004] focus:outline-none"
          />
        ) : (
          <p className="text-[clamp(11.5px,0.9cqw,16px)] text-[#5C4321] italic">
            Click + to add an IEP goal.
          </p>
        )}
      </div>

      {/* ── LOWER-RIGHT HEADER: EVIDENCE & DOCUMENTS ── */}
      <div
        style={coords.evidenceHeader}
        className="pointer-events-none absolute z-20 flex items-center justify-center text-center px-[0.3cqw]"
      >
        <span className="wp-rre-serif font-extrabold text-[clamp(11.5px,0.96cqw,18px)] tracking-[0.04em] text-[#1A1004] truncate drop-shadow-[0_1px_0_rgba(255,246,216,0.6)]">
          EVIDENCE &amp; DOCUMENTS
        </span>
      </div>

      {/* ── LOWER-RIGHT BODY: CLICKABLE VAULT IEP / EVAL DOCUMENT LINKS ── */}
      <section
        style={coords.evidenceBody}
        className="wp-rre-parchment-scroll absolute z-20 overflow-y-auto px-[0.45cqw] py-[0.35cqw] flex flex-col justify-between gap-[0.24cqw]"
      >
        {evidenceDocs.map((doc, idx) => (
          <button
            key={`${doc.fileId ?? idx}-${doc.label}`}
            type="button"
            onClick={() => onOpenEvidenceDoc(doc.fileId, doc.label)}
            className="w-full flex-1 flex items-center justify-between gap-[0.32cqw] px-[0.42cqw] py-[0.22cqw] rounded-[4px] bg-[#FFFBF0]/80 hover:bg-[#FFF2CE] border border-[#9E7B42]/55 text-left cursor-pointer transition-colors"
          >
            <div className="flex items-center gap-[0.32cqw] min-w-0">
              <FileText className="w-[1.05cqw] h-[1.05cqw] text-[#4E3514] shrink-0" />
              <span className="text-[clamp(11.5px,0.9cqw,16.5px)] font-bold text-[#1A1004] truncate">
                {doc.label}
                {doc.date ? ` – ${doc.date}` : ""}
              </span>
            </div>
            <ExternalLink className="w-[0.9cqw] h-[0.9cqw] text-[#5B3E16] shrink-0" />
          </button>
        ))}
      </section>
    </>
  );
}
