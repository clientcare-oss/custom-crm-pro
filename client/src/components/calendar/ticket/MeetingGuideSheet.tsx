import React, { useMemo } from "react";
import { CheckSquare, ChevronDown, Clock, ShieldCheck, Square } from "lucide-react";
import {
  CLIENT_SESSION_OPTIONS,
  ScheduleMode,
  getMeetingOptionByName,
} from "../scheduleDispatchRegistry";

export interface MeetingGuideContent {
  badgeHeader: string;
  title: string;
  description: string;
  typicalDuration: string;
  waypointRole: string;
  checklist: string[];
}

export function resolveMeetingGuideContent(
  mode: ScheduleMode,
  selectedType: string
): MeetingGuideContent {
  if (mode === "MEETINGS") {
    const opt = getMeetingOptionByName(selectedType);
    return {
      badgeHeader: "Meeting Guide",
      title: opt?.name || selectedType || "School Meeting",
      description:
        opt?.description ||
        "School-facing meeting attended by Waypoint to advocate for the student's rights and services.",
      typicalDuration: opt?.typicalDuration || "60–120 minutes",
      waypointRole:
        opt?.waypointRole ||
        "Advocate attends alongside the family, guides strategy, ensures parent concerns are addressed, and documents team decisions.",
      checklist: opt?.checklist || [
        "Request draft IEP 3–5 school days prior",
        "Review recent evaluations and progress data",
        "Confirm parent concerns list is finalized",
        "Verify meeting link and recording consent",
      ],
    };
  }

  if (mode === "CLIENT_SESSIONS") {
    const opt = CLIENT_SESSION_OPTIONS.find((c) => c.name === selectedType);
    return {
      badgeHeader: "Session Guide",
      title: opt?.name || selectedType || "Client & Family Session",
      description:
        opt?.description ||
        "Direct consultation, prep, or debrief session between the family and their assigned advocate.",
      typicalDuration: opt?.typicalDuration || "30–60 minutes",
      waypointRole:
        opt?.waypointRole ||
        "Advocate advises parents, reviews educational records, and aligns on clear next steps.",
      checklist: opt?.checklist || [
        "Review intake notes and parent concerns",
        "Assemble relevant case records",
        "Confirm video conference link",
      ],
    };
  }

  if (mode === "HOLDS") {
    return {
      badgeHeader: "Hold Protocol",
      title: `Tentative Hold · ${selectedType || "Meeting"}`,
      description:
        "Places watercolor holds on candidate dates while the school team and family confirm one final time.",
      typicalDuration: "60 minutes per candidate slot",
      waypointRole:
        "Confirming any single candidate slot converts it into a confirmed appointment and automatically releases all sibling holds.",
      checklist: [
        "Propose 2–3 realistic date options",
        "Verify advocate availability across all candidate slots",
        "Note who is being waited on (School, Parent, or Both)",
      ],
    };
  }

  if (mode === "BLOCKS") {
    return {
      badgeHeader: "Block Rules",
      title: selectedType || "Unavailable Calendar Block",
      description:
        "Protects advocate or company availability by blocking scheduling and client booking links during this window.",
      typicalDuration: "Custom duration or All Day",
      waypointRole:
        "Company-wide closures apply across all staff calendars; individual PTO and protected work apply to the selected advocate.",
      checklist: [
        "Verify no confirmed school meetings conflict",
        "Choose Individual Advocate vs. Entire Company scope",
        "Add a clear reason for team visibility",
      ],
    };
  }

  if (mode === "INTERNAL") {
    return {
      badgeHeader: "Internal Event",
      title: selectedType || "Team Meeting",
      description:
        "Internal Waypoint team collaboration, supervision, training, or case review event.",
      typicalDuration: "30–60 minutes",
      waypointRole:
        "Internal team events never appear in the Parent Portal and keep staff calendars coordinated.",
      checklist: [
        "Prepare agenda or case files to review",
        "Confirm participating advocates",
        "Set whether client bookings should be blocked",
      ],
    };
  }

  return {
    badgeHeader: "Blueprint Timeline",
    title: `${selectedType || "Annual IEP Meeting"} Blueprint`,
    description:
      "Schedules the primary Day 0 meeting and aligns pre-meeting prep and post-meeting follow-up milestones.",
    typicalDuration: "90 minutes (Day 0 primary)",
    waypointRole:
      "Keeps draft requests, Blueprint Call prep, and post-IEP follow-ups anchored to the primary meeting date.",
    checklist: [
      "Confirm Day 0 primary meeting date and time",
      "Verify pre-meeting draft IEP request milestone",
      "Include post-meeting PWN and follow-up milestones",
    ],
  };
}

interface MeetingGuideSheetProps {
  mode: ScheduleMode;
  selectedType: string;
  isOpen: boolean;
  onToggle: () => void;
  checkedItems: Record<string, boolean>;
  onToggleCheck: (itemKey: string) => void;
}

/**
 * Expandable "Meeting guide & checklist" that unfolds like a warm-ivory reference sheet
 * inside the Scheduling Ticket without discarding entered form fields.
 */
export const MeetingGuideSheet: React.FC<MeetingGuideSheetProps> = ({
  mode,
  selectedType,
  isOpen,
  onToggle,
  checkedItems,
  onToggleCheck,
}) => {
  const guide = useMemo(
    () => resolveMeetingGuideContent(mode, selectedType),
    [mode, selectedType]
  );

  const completedCount = guide.checklist.filter(
    (item) => checkedItems[`${mode}:${selectedType}:${item}`]
  ).length;

  return (
    <div className="space-y-1.5">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        data-testid="ticket-guide-toggle"
        className="wp-sched-ticket-accordion"
      >
        <span className="flex items-center gap-2 min-w-0">
          <CheckSquare className="w-3.5 h-3.5 shrink-0 text-[#DFBE77]" />
          <span className="truncate">Meeting guide &amp; checklist</span>
          {completedCount > 0 && (
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#142B4D] text-[#FFE394] border border-[#C5A059]/40">
              {completedCount}/{guide.checklist.length}
            </span>
          )}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 text-[#C5A059] transition-transform duration-150 ${
            isOpen ? "rotate-180" : ""
          }`}
        />
      </button>

      {isOpen && (
        <div
          data-testid="ticket-guide-sheet"
          className="wp-sched-guide-sheet p-3 space-y-2.5 text-xs"
        >
          <div className="relative z-[1] flex items-start justify-between gap-2 border-b border-[#B99A63]/45 pb-2">
            <div className="min-w-0">
              <div className="text-[9.5px] font-bold uppercase tracking-wider text-[#7A5721]">
                {guide.badgeHeader}
              </div>
              <div className="font-serif font-bold text-[#142338] text-sm leading-snug">
                {guide.title}
              </div>
            </div>
            <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#E9DAB9] border border-[#C19E5F]/70 text-[#2E2212] text-[10px] font-semibold">
              <Clock className="w-3 h-3 text-[#7A5721]" />
              {guide.typicalDuration}
            </span>
          </div>

          <p className="relative z-[1] text-[11.5px] leading-relaxed text-[#25344A]">
            {guide.description}
          </p>

          <div className="relative z-[1] rounded bg-[#EDE2C6]/85 border border-[#C5A059]/45 px-2.5 py-2">
            <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#6D4D1A] mb-0.5">
              <ShieldCheck className="w-3 h-3 text-[#8C6422]" />
              Waypoint&apos;s Role
            </div>
            <p className="text-[11px] leading-relaxed text-[#1E2E45]">{guide.waypointRole}</p>
          </div>

          <div className="relative z-[1] space-y-1">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#6D4D1A]">
              Preparation Checklist
            </div>
            <ul className="space-y-1">
              {guide.checklist.map((step) => {
                const key = `${mode}:${selectedType}:${step}`;
                const checked = Boolean(checkedItems[key]);
                return (
                  <li key={step}>
                    <button
                      type="button"
                      onClick={() => onToggleCheck(key)}
                      className="w-full flex items-start gap-2 text-left py-0.5 px-1 rounded hover:bg-[#E7D8B6]/70 cursor-pointer transition-colors"
                    >
                      {checked ? (
                        <CheckSquare className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#3F6A2E]" />
                      ) : (
                        <Square className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#7A5721]" />
                      )}
                      <span
                        className={`text-[11.5px] leading-snug ${
                          checked ? "line-through text-[#5B6472]" : "text-[#16263D]"
                        }`}
                      >
                        {step}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};
