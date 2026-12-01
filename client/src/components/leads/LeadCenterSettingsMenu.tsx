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
 * Photorealistic bolted gunmetal-steel & antique-brass Settings escutcheon with
 * a recessed circular cylinder lock and rotating physical vintage brass key.
 */
export function LeadCenterSettingsKeySwitch({
  isOpen,
  hasActiveFilter,
  variant = "desktop",
  onToggle,
}: LeadCenterSettingsKeySwitchProps) {
  const gradPrefix = variant === "mobile" ? "lks-mob" : "lks-desk";

  return (
    <button
      type="button"
      onClick={onToggle}
      data-testid={
        variant === "desktop"
          ? "lead-center-settings-key-btn"
          : "lead-center-settings-key-btn-mobile"
      }
      aria-expanded={isOpen}
      aria-haspopup="dialog"
      aria-label={isOpen ? "Close Lead Center Settings" : "Open Lead Center Settings"}
      title={
        isOpen
          ? "Turn key to close Lead Center Settings"
          : hasActiveFilter
          ? "Lead Center Settings (Filter active)"
          : "Turn key to open Lead Center Settings"
      }
      className={`lpd-key-switch-btn ${
        variant === "mobile" ? "lpd-key-switch-mobile" : "lpd-key-switch-desktop"
      } ${isOpen ? "is-open" : ""}`}
    >
      {/* Tiny slotted antique-brass mounting screws on left edge */}
      <span className="lpd-key-screw lpd-key-screw-tl" aria-hidden="true" />
      <span className="lpd-key-screw lpd-key-screw-bl" aria-hidden="true" />

      {/* Engraved SETTINGS brushed-brass label */}
      <span className="lpd-key-plate-label">
        <span className="lpd-key-plate-rule" aria-hidden="true" />
        <span className="lpd-key-plate-text">
          SETTINGS
          {hasActiveFilter && (
            <span
              className="lpd-key-active-dot"
              title="Filter or search active"
              aria-hidden="true"
            />
          )}
        </span>
        <span className="lpd-key-plate-rule" aria-hidden="true" />
      </span>

      {/* Circular machined brass cylinder lock with rotating vintage brass key */}
      <span className="lpd-key-cylinder" aria-hidden="true">
        <svg
          className="lpd-key-cylinder-svg"
          viewBox="0 0 48 48"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <linearGradient id={`${gradPrefix}-bezel`} x1="6" y1="4" x2="42" y2="44" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#f5de9e" />
              <stop offset="28%" stopColor="#c79e54" />
              <stop offset="68%" stopColor="#775825" />
              <stop offset="100%" stopColor="#dfbc75" />
            </linearGradient>
            <radialGradient id={`${gradPrefix}-well`} cx="45%" cy="38%" r="62%">
              <stop offset="0%" stopColor="#26334a" />
              <stop offset="65%" stopColor="#0d1524" />
              <stop offset="100%" stopColor="#04080f" />
            </radialGradient>
            <linearGradient id={`${gradPrefix}-key`} x1="12" y1="8" x2="36" y2="40" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#fff2c4" />
              <stop offset="35%" stopColor="#e4be6e" />
              <stop offset="72%" stopColor="#a77d34" />
              <stop offset="100%" stopColor="#f0ce82" />
            </linearGradient>
          </defs>

          {/* Outer chamfered brass collar */}
          <circle cx="24" cy="24" r="22" fill={`url(#${gradPrefix}-bezel)`} stroke="#2a1d0a" strokeWidth="1.2" />
          {/* Inner brushed steel tumbler well */}
          <circle cx="24" cy="24" r="16.8" fill={`url(#${gradPrefix}-well)`} stroke="#4b3818" strokeWidth="1.1" />
          {/* Fine concentric brushed ring inside cylinder */}
          <circle cx="24" cy="24" r="13.5" stroke="rgba(226,188,112,0.34)" strokeWidth="0.9" strokeDasharray="2 2.4" />
          {/* Recessed vertical keyway slot shadow */}
          <rect x="22" y="13" width="4" height="22" rx="1.6" fill="#030508" stroke="rgba(230,192,115,0.22)" strokeWidth="0.7" />

          {/* Physical vintage antique-brass key bow — rotates 90° when unlocked */}
          <g className="lpd-key-bow-group">
            {/* Soft cast shadow on cylinder face */}
            <path
              d="M20.5 8.5 L27.5 8.5 L31.2 12.6 L31.2 21.8 L27.4 25.4 L27.4 39.2 L20.6 39.2 L20.6 25.4 L16.8 21.8 L16.8 12.6 Z"
              fill="rgba(0,0,0,0.68)"
              transform="translate(1.4, 1.8)"
            />
            {/* Art-Deco stepped antique-brass key bow & blade shoulder */}
            <path
              d="M20.6 7.8 L27.4 7.8 L31.2 12.2 L31.2 21.4 L27.2 25 L27.2 38.8 L20.8 38.8 L20.8 25 L16.8 21.4 L16.8 12.2 Z"
              fill={`url(#${gradPrefix}-key)`}
              stroke="#3a270c"
              strokeWidth="1.15"
            />
            {/* Engraved inner brass highlight line */}
            <path
              d="M21.4 9.5 L26.6 9.5 L29.4 12.8 L29.4 20.6 L25.6 24.1 L25.6 37.2 L22.4 37.2 L22.4 24.1 L18.6 20.6 L18.6 12.8 Z"
              fill="none"
              stroke="rgba(255,248,224,0.58)"
              strokeWidth="0.75"
            />
            {/* Classic key bow grip hole */}
            <circle cx="24" cy="15.8" r="2.7" fill="#0c1526" stroke="#473110" strokeWidth="1" />
            {/* Central ribbed grip groove along key spine */}
            <line x1="24" y1="22.8" x2="24" y2="35.6" stroke="#614418" strokeWidth="1.3" strokeLinecap="round" />
          </g>
        </svg>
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
                { id: "active", label: `All Active (${counts.active})` },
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
