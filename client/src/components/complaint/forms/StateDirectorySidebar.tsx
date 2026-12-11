/**
 * client/src/components/complaint/forms/StateDirectorySidebar.tsx
 *
 * Left-column "All 50 states" searchable alphabetical directory with short
 * status badges ("On file", "Needs review", "No form on file") and brushed-gold
 * active state selection bar.
 */

import React from "react";
import { Loader2, Search, X } from "lucide-react";
import type {
  StateDirectoryEntry,
  StateFormStatus,
} from "@shared/stateComplaintForms";
import { cn } from "@/lib/utils";

export function StateStatusPill({
  status,
  label,
  isSelected,
}: {
  status: StateFormStatus;
  label: string;
  isSelected: boolean;
}) {
  if (isSelected) {
    return (
      <span className="text-[10.5px] font-semibold px-1.5 py-0.5 rounded bg-[#061326]/18 text-[#061326] shrink-0 whitespace-nowrap">
        {label}
      </span>
    );
  }
  const styles =
    status === "on_file"
      ? "bg-emerald-500/15 text-emerald-300 border border-emerald-400/35"
      : status === "needs_review"
      ? "bg-amber-400/15 text-[#FFE394] border border-[#D4AF5F]/45"
      : "bg-[#0D1E38] text-[#9BB0CC] border border-[#263E62]";

  return (
    <span
      className={cn(
        "text-[10px] font-medium px-1.5 py-0.5 rounded shrink-0 whitespace-nowrap",
        styles
      )}
    >
      {label}
    </span>
  );
}

interface StateDirectorySidebarProps {
  states: StateDirectoryEntry[];
  selectedStateCode: string;
  searchQuery: string;
  isLoading: boolean;
  onSearchChange: (value: string) => void;
  onSelectState: (code: string) => void;
}

export function StateDirectorySidebar({
  states,
  selectedStateCode,
  searchQuery,
  isLoading,
  onSearchChange,
  onSelectState,
}: StateDirectorySidebarProps) {
  return (
    <section
      aria-label="All 50 states directory"
      className="scf-panel w-full lg:w-[295px] xl:w-[315px] shrink-0 flex flex-col overflow-hidden"
      data-testid="scf-directory-panel"
    >
      <div className="p-3.5 pb-2.5 space-y-2.5 border-b border-[#1E3557]">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-serif text-[20px] font-semibold text-[#FFF4D4] leading-tight">
            All 50 states
          </h2>
          <span className="text-[11px] font-mono text-[#96ACC8]">
            {states.length}/50
          </span>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#8FA5C4] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Find a state"
            aria-label="Find a state"
            data-testid="scf-state-search-input"
            className="w-full pl-8 pr-7 py-2 rounded-md bg-[#030C1C] border border-[#2C476D] text-[13px] text-[#FFF4D4] placeholder:text-[#869CB8] focus:outline-none focus:border-[#DFBE77]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              aria-label="Clear state search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#93A9C6] hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <div
        className="scf-scroll overflow-y-auto max-h-[260px] lg:max-h-[calc(100vh-365px)] min-h-[240px] divide-y divide-[#1A3152]/90"
        role="listbox"
        aria-label="All 50 U.S. states"
        data-testid="scf-state-list"
      >
        {isLoading ? (
          <div className="p-6 flex items-center justify-center gap-2 text-xs text-[#A3B6CF]">
            <Loader2 className="w-4 h-4 animate-spin text-[#DFBE77]" />
            <span>Loading 50 states…</span>
          </div>
        ) : states.length === 0 ? (
          <div className="p-6 text-center text-xs text-[#9BB0CC]">
            No states match your filter.
          </div>
        ) : (
          states.map((st) => {
            const isSelected = st.code === selectedStateCode;
            return (
              <button
                key={st.code}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => onSelectState(st.code)}
                data-testid={`scf-state-row-${st.code}`}
                className={cn(
                  "w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer",
                  isSelected
                    ? "scf-gold-plate rounded-none border-x-0"
                    : "hover:bg-[#0D2242]/80 text-[#F1EBD9]"
                )}
              >
                <span
                  className={cn(
                    "font-serif text-[14.5px] truncate",
                    isSelected ? "font-bold text-[#061326]" : "font-normal"
                  )}
                >
                  {st.name}
                </span>
                <StateStatusPill
                  status={st.status}
                  label={st.statusLabel}
                  isSelected={isSelected}
                />
              </button>
            );
          })
        )}
      </div>
    </section>
  );
}
