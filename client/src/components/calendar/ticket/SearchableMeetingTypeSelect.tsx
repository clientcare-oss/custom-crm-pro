import React, { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Layers, Search, X } from "lucide-react";
import {
  BLOCK_REASONS,
  CLIENT_SESSION_OPTIONS,
  IEP_MEETINGS,
  INTERNAL_EVENT_OPTIONS,
  OTHER_SCHOOL_MEETINGS,
  SECTION_504_MEETINGS,
  ScheduleMode,
} from "../scheduleDispatchRegistry";

export interface MeetingTypeChoice {
  value: string;
  label: string;
  group: string;
  durationHint?: string;
  subtitle?: string;
}

const BLUEPRINT_TYPE_CHOICES: MeetingTypeChoice[] = [
  {
    value: "Annual IEP Meeting",
    label: "Annual IEP Meeting",
    group: "Blueprint Primary Meeting",
    durationHint: "60–90 min",
  },
  {
    value: "Initial IEP Meeting",
    label: "Initial IEP Meeting",
    group: "Blueprint Primary Meeting",
    durationHint: "60–120 min",
  },
  {
    value: "504 Plan Meeting",
    label: "504 Plan Meeting",
    group: "Blueprint Primary Meeting",
    durationHint: "45–60 min",
  },
  {
    value: "Evaluation Review",
    label: "Evaluation Review",
    group: "Blueprint Primary Meeting",
    durationHint: "60–90 min",
  },
];

const BLOCK_CATEGORY_LABELS: Record<keyof typeof BLOCK_REASONS, string> = {
  OFFICE_CLOSED: "Office Closure",
  PERSONAL_BLACKOUT: "Personal / PTO Blackout",
  AVAILABILITY_BLOCK: "Protected Availability Block",
  RECURRING_BLOCK: "Recurring Weekly Block",
};

export function getChoicesForScheduleMode(mode: ScheduleMode): MeetingTypeChoice[] {
  if (mode === "MEETINGS") {
    return [
      ...IEP_MEETINGS.map((opt) => ({
        value: opt.name,
        label: opt.name,
        group: "IEP Meetings",
        durationHint: opt.typicalDuration,
        subtitle: opt.description,
      })),
      ...SECTION_504_MEETINGS.map((opt) => ({
        value: opt.name,
        label: opt.name,
        group: "504 Meetings",
        durationHint: opt.typicalDuration,
        subtitle: opt.description,
      })),
      ...OTHER_SCHOOL_MEETINGS.map((opt) => ({
        value: opt.name,
        label: opt.name,
        group: "Other School Meetings",
        durationHint: opt.typicalDuration,
        subtitle: opt.description,
      })),
    ];
  }

  if (mode === "CLIENT_SESSIONS") {
    return CLIENT_SESSION_OPTIONS.map((opt) => ({
      value: opt.name,
      label: opt.name,
      group: "Client & Family Sessions",
      durationHint: opt.typicalDuration,
      subtitle: opt.description,
    }));
  }

  if (mode === "HOLDS") {
    return [
      ...IEP_MEETINGS.map((opt) => ({
        value: opt.name,
        label: opt.name,
        group: "IEP Meetings",
        durationHint: opt.typicalDuration,
      })),
      ...SECTION_504_MEETINGS.map((opt) => ({
        value: opt.name,
        label: opt.name,
        group: "504 Meetings",
        durationHint: opt.typicalDuration,
      })),
      ...OTHER_SCHOOL_MEETINGS.map((opt) => ({
        value: opt.name,
        label: opt.name,
        group: "Other School Meetings",
        durationHint: opt.typicalDuration,
      })),
      ...CLIENT_SESSION_OPTIONS.map((opt) => ({
        value: opt.name,
        label: opt.name,
        group: "Client & Family Sessions",
        durationHint: opt.typicalDuration,
      })),
    ];
  }

  if (mode === "INTERNAL") {
    return INTERNAL_EVENT_OPTIONS.map((name) => ({
      value: name,
      label: name,
      group: "Internal Team Events",
      durationHint: "30–60 min",
    }));
  }

  if (mode === "BLOCKS") {
    return (Object.keys(BLOCK_REASONS) as Array<keyof typeof BLOCK_REASONS>).flatMap(
      (catKey) =>
        BLOCK_REASONS[catKey].map((reason) => ({
          value: `${catKey}::${reason}`,
          label: reason,
          group: BLOCK_CATEGORY_LABELS[catKey],
        }))
    );
  }

  return BLUEPRINT_TYPE_CHOICES;
}

interface SearchableMeetingTypeSelectProps {
  mode: ScheduleMode;
  value: string;
  onChange: (nextValue: string) => void;
  id?: string;
}

/**
 * Compact searchable grouped selector replacing the long expanded meeting-type list
 * while preserving every subtype from scheduleDispatchRegistry.ts.
 */
export const SearchableMeetingTypeSelect: React.FC<SearchableMeetingTypeSelectProps> = ({
  mode,
  value,
  onChange,
  id = "ticket-meeting-type-select",
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const choices = useMemo(() => getChoicesForScheduleMode(mode), [mode]);

  const selectedChoice = useMemo(
    () => choices.find((c) => c.value === value) || choices[0],
    [choices, value]
  );

  const filteredGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matched = q
      ? choices.filter(
          (c) =>
            c.label.toLowerCase().includes(q) ||
            c.group.toLowerCase().includes(q) ||
            (c.subtitle || "").toLowerCase().includes(q)
        )
      : choices;

    const map = new Map<string, MeetingTypeChoice[]>();
    for (const item of matched) {
      const list = map.get(item.group) || [];
      list.push(item);
      map.set(item.group, list);
    }
    return Array.from(map.entries());
  }, [choices, query]);

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => searchInputRef.current?.focus(), 20);
    const handleOutside = (ev: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(ev.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        ev.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      clearTimeout(t);
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        data-testid="ticket-meeting-type-trigger"
        onClick={() => setOpen((prev) => !prev)}
        className="wp-sched-ticket-input flex items-center justify-between gap-2 text-left cursor-pointer"
      >
        <span className="flex items-center gap-2 min-w-0">
          <Layers className="w-3.5 h-3.5 shrink-0 text-[#DFBE77]" />
          <span className="truncate font-medium text-[#FAF3E3]">
            {selectedChoice?.label || value || "Select type"}
          </span>
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 text-[#C5A059] transition-transform duration-150 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          data-testid="ticket-meeting-type-popover"
          className="absolute left-0 right-0 top-[calc(100%+4px)] z-[95] rounded-lg border border-[#C5A059]/75 bg-[#071529] shadow-[0_18px_38px_rgba(0,0,0,0.92)] overflow-hidden"
        >
          <div className="p-2 border-b border-[#C5A059]/25 bg-[#040D1B]">
            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-[#C5A059] absolute left-2.5 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search meeting types..."
                data-testid="ticket-meeting-type-search"
                className="w-full h-7 pl-8 pr-7 rounded bg-[#09182E] border border-[#C5A059]/35 text-xs text-[#FAF3E3] placeholder:text-[#A69371]/70 focus:outline-none focus:border-[#DFBE77]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Clear search"
                  className="absolute right-2 text-[#A69371] hover:text-[#FAF3E3] cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          <div className="max-h-56 overflow-y-auto py-1 wp-ticket-scroll">
            {filteredGroups.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-[#B5A589]">
                No matching types found.
              </div>
            ) : (
              filteredGroups.map(([groupName, groupItems]) => (
                <div key={groupName} className="mb-1 last:mb-0">
                  <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#C5A059]/90 bg-[#051022]/85 sticky top-0">
                    {groupName}
                  </div>
                  {groupItems.map((item) => {
                    const isSelected = item.value === value;
                    return (
                      <button
                        key={item.value}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => {
                          onChange(item.value);
                          setOpen(false);
                          setQuery("");
                        }}
                        className={`w-full px-3 py-1.5 text-left flex items-center justify-between gap-2 text-xs cursor-pointer transition-colors ${
                          isSelected
                            ? "bg-[#152E52] text-[#FFE394] font-semibold"
                            : "text-[#EDE2CC] hover:bg-[#0D213E]"
                        }`}
                      >
                        <span className="truncate">{item.label}</span>
                        <span className="flex items-center gap-1.5 shrink-0">
                          {item.durationHint && (
                            <span className="text-[10px] text-[#A8B7CC] font-mono">
                              {item.durationHint}
                            </span>
                          )}
                          {isSelected && <Check className="w-3.5 h-3.5 text-[#DFBE77]" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
