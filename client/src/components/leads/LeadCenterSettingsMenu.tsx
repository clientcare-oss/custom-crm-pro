import React, { useEffect, useRef } from "react";
import {
  ChevronDown,
  ChevronUp,
  FileText,
  KeyRound,
  RotateCcw,
  Search,
  Sparkles,
  UserPlus,
  X,
} from "lucide-react";
import type { DispenserFilterMode } from "./leadPassHelpers";
import { LeadStatusLedIndicator } from "./LeadStatusLedIndicator";

export interface LeadCenterCounts {
  active: number;
  onHold: number;
  inquiry: number;
  discovery: number;
  decision: number;
  onboarding: number;
  closed: number;
}

interface LeadCenterSettingsKeySwitchProps {
  isOpen: boolean;
  hasActiveFilter: boolean;
  variant?: "desktop" | "mobile";
  onToggle: () => void;
}

/**
 * Flush-mounted antique-brass key-switch lock cylinder with inserted 3D physical key
 * and paired circular machined-brass pilot LED bezel mounted directly on the Lead Center
 * header fascia (zero text, real hardware rotation + live multi-state glass-dome LED).
 */
export function LeadCenterSettingsKeySwitch({
  isOpen,
  hasActiveFilter,
  variant = "desktop",
  onToggle,
}: LeadCenterSettingsKeySwitchProps) {
  const ledState = isOpen ? "open" : hasActiveFilter ? "filtered" : "standby";

  return (
    <button
      type="button"
      onClick={onToggle}
      data-testid={
        variant === "desktop"
          ? "lead-center-settings-key-btn"
          : "lead-center-settings-key-btn-mobile"
      }
      data-led-state={ledState}
      aria-expanded={isOpen}
      aria-haspopup="dialog"
      aria-label={isOpen ? "Close Lead Center Settings" : "Open Lead Center Settings"}
      title={
        isOpen
          ? "Turn key to lock Lead Center Settings"
          : hasActiveFilter
          ? "Turn key for Lead Center Settings (Filter active)"
          : "Turn key to unlock Lead Center Settings"
      }
      className={`lpd-key-switch-btn ${
        variant === "mobile" ? "lpd-key-switch-mobile" : "lpd-key-switch-desktop"
      } ${isOpen ? "is-open" : ""} ${hasActiveFilter ? "has-filter" : ""}`}
    >
      {/* Stepped lathe-turned antique-brass lock cylinder with inserted 3D key */}
      <span className="lpd-key-cylinder-socket" aria-hidden="true">
        <img
          src="/images/lead-center/key-switch-cylinder.png"
          alt=""
          draggable={false}
          className="lpd-key-cylinder-img"
        />
      </span>

      {/* Paired machined brass bezel ring with recessed optical glass-dome pilot LED */}
      <span
        className={`lpd-key-led-socket is-led-${ledState}`}
        data-testid={
          variant === "desktop"
            ? "lead-center-settings-led"
            : "lead-center-settings-led-mobile"
        }
        aria-hidden="true"
      >
        <span className="lpd-key-led-lens" />
        <img
          src="/images/lead-center/key-switch-led-bezel.png"
          alt=""
          draggable={false}
          className="lpd-key-led-bezel-img"
        />
      </span>
    </button>
  );
}

interface LeadCenterSettingsPanelProps {
  isOpen: boolean;
  onClose: () => void;
  counts: LeadCenterCounts;
  filterMode: DispenserFilterMode;
  onFilterModeChange: (mode: DispenserFilterMode) => void;
  searchQuery: string;
  onSearchQueryChange: (q: string) => void;
  visibleCount: number;
  slotOffset: number;
  maxOffset: number;
  slotCount: number;
  onStepSlots: (delta: number) => void;
  onManageForms: () => void;
  onOpenAutomations: () => void;
  onAddTestLead: () => void;
  isAddingTestLead: boolean;
}

export function LeadCenterSettingsPanel({
  isOpen,
  onClose,
  counts,
  filterMode,
  onFilterModeChange,
  searchQuery,
  onSearchQueryChange,
  visibleCount,
  slotOffset,
  maxOffset,
  slotCount,
  onStepSlots,
  onManageForms,
  onOpenAutomations,
  onAddTestLead,
  isAddingTestLead,
}: LeadCenterSettingsPanelProps) {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (panelRef.current?.contains(target)) return;
      if (target.closest(".lpd-key-switch-btn")) return;
      onClose();
    };
    window.addEventListener("keydown", handleKey);
    document.addEventListener("mousedown", handleOutside);
    return () => {
      window.removeEventListener("keydown", handleKey);
      document.removeEventListener("mousedown", handleOutside);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const hasCustomFilter = filterMode !== "active" || searchQuery.trim().length > 0;

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-label="Lead Center Settings"
      data-testid="lead-center-settings-panel"
      className="lpd-settings-panel"
    >
      {/* Admiralty Brass-Trimmed Header */}
      <div className="lpd-settings-header">
        <div className="flex items-center gap-2 min-w-0">
          <span className="lpd-settings-key-badge" aria-hidden="true">
            <KeyRound className="w-3.5 h-3.5 text-[#f0d08a]" />
          </span>
          <div className="min-w-0">
            <h2 className="lpd-settings-title">LEAD CENTER SETTINGS</h2>
            <p className="lpd-settings-sub">Filters, Search, Rack Controls &amp; Tools</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {hasCustomFilter && (
            <button
              type="button"
              onClick={() => {
                onFilterModeChange("active");
                onSearchQueryChange("");
              }}
              className="lpd-settings-reset-btn"
              title="Reset filter and search"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="lpd-settings-close-btn"
            aria-label="Close Lead Center Settings"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="lpd-settings-body">
        {/* Search Families */}
        <div className="lpd-settings-section">
          <label className="lpd-settings-label" htmlFor="lpd-settings-search">
            Search Families
          </label>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#8a98b6] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="lpd-settings-search"
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchQueryChange(e.target.value)}
              placeholder="Search parent, student, phone, or email..."
              aria-label="Search family cards"
              className="h-9 w-full rounded-lg bg-[#02091a] border border-[#b69252]/40 pl-8.5 pr-8 text-xs text-[#f3ecda] placeholder:text-[#7c8aa8] focus:outline-none focus:border-[#dfbe77]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchQueryChange("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8a98b6] hover:text-white cursor-pointer"
                aria-label="Clear lead search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Stage Filter Tabs */}
        <div className="lpd-settings-section">
          <div className="lpd-settings-label">Stage Filter</div>
          <div
            className="grid grid-cols-2 gap-1.5"
            role="tablist"
            aria-label="Filter leads by stage"
          >
            {(
              [
                { id: "active", label: `Leads (${counts.active})` },
                { id: "on_hold", label: `On Hold (${counts.onHold})` },
                { id: "inquiry", label: `New Leads (${counts.inquiry})` },
                { id: "discovery", label: `Discovery (${counts.discovery})` },
                { id: "decision", label: `Decision (${counts.decision})` },
                { id: "onboarding", label: `Onboarding (${counts.onboarding})` },
                { id: "closed", label: `Closed / Active (${counts.closed})` },
              ] as Array<{ id: DispenserFilterMode; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={filterMode === tab.id}
                onClick={() => onFilterModeChange(tab.id)}
                className={`lpd-filter-pill text-left truncate ${
                  filterMode === tab.id ? "lpd-filter-pill-active" : ""
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Card Rack Slot Pager (when > 6 leads match) */}
        {visibleCount > slotCount && (
          <div className="lpd-settings-section">
            <div className="flex items-center justify-between gap-2">
              <span className="lpd-settings-label !mb-0">Rack Slot Window</span>
              <div className="lpd-pager-group" aria-label="Card rack slot pagination">
                <button
                  type="button"
                  disabled={slotOffset === 0}
                  onClick={() => onStepSlots(-1)}
                  className="p-1 text-[#7ce5ff] hover:text-white disabled:opacity-30 cursor-pointer"
                  aria-label="Previous Family Card"
                  title="Previous card"
                >
                  <ChevronUp className="w-3.5 h-3.5" />
                </button>
                <span className="lpd-pager-label">
                  {slotOffset + 1}–{Math.min(slotOffset + slotCount, visibleCount)} OF{" "}
                  {visibleCount}
                </span>
                <button
                  type="button"
                  disabled={slotOffset >= maxOffset}
                  onClick={() => onStepSlots(1)}
                  className="p-1 text-[#7ce5ff] hover:text-white disabled:opacity-30 cursor-pointer"
                  aria-label="Next Family Card"
                  title="Next card"
                >
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Lead Tools */}
        <div className="lpd-settings-section">
          <div className="lpd-settings-label">Lead Center Tools</div>
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() => {
                onClose();
                onManageForms();
              }}
              data-testid="middle-lead-forms-btn"
              className="lpd-filter-pill inline-flex items-center justify-center gap-1.5 py-2"
            >
              <FileText className="w-3.5 h-3.5 text-[#d8b467] shrink-0" />
              <span className="truncate">Lead Forms</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAutomations();
              }}
              data-testid="middle-followup-automations-btn"
              className="lpd-filter-pill inline-flex items-center justify-center gap-1.5 py-2"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#d8b467] shrink-0" />
              <span className="truncate">Automations</span>
            </button>

            <button
              type="button"
              disabled={isAddingTestLead}
              onClick={() => {
                onAddTestLead();
                onClose();
              }}
              data-testid="middle-add-test-lead-btn"
              className="lpd-filter-pill inline-flex items-center justify-center gap-1.5 py-2 disabled:opacity-50"
            >
              <UserPlus className="w-3.5 h-3.5 text-[#d8b467] shrink-0" />
              <span className="truncate">{isAddingTestLead ? "Adding..." : "Test Lead"}</span>
            </button>
          </div>
        </div>

        {/* Factory Indicator Lamp Legend */}
        <div className="lpd-settings-legend">
          <div className="flex items-center gap-2 text-[11px] text-[#c7d3ea]">
            <LeadStatusLedIndicator state="flashing_red" idKey="leg-red" size="legend" />
            <span>
              <strong className="text-[#f4e4bc]">Flashing Red — New Request:</strong> No discovery call booked
            </span>
          </div>
          <div className="flex items-center gap-2 text-[11px] text-[#c7d3ea]">
            <LeadStatusLedIndicator state="steady_green" idKey="leg-grn" size="legend" />
            <span>
              <strong className="text-[#f4e4bc]">Steady Green — Call Scheduled:</strong> Booked &amp; waiting (or post-discovery)
            </span>
          </div>
          <div className="flex items-center gap-2 text-[11px] text-[#c7d3ea]">
            <LeadStatusLedIndicator state="blinking_blue" idKey="leg-blu" size="legend" />
            <span>
              <strong className="text-[#f4e4bc]">Blinking Blue — In Discovery:</strong> Call actively in progress
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
