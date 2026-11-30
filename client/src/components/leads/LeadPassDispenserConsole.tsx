import React, { useEffect, useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  FileBox,
  FileText,
  Loader2,
  Search,
  Sparkles,
  UserPlus,
  X,
} from "lucide-react";
import { hasUnresolvedMatch } from "@/components/do-not-serve/doNotServeStyles";
import type { WorkspaceStageTab } from "./LeadStageStrip";
import {
  buildFamilyPassPresentation,
  isActiveDispenserLead,
  type DispenserFilterMode,
} from "./leadPassHelpers";
import "@/styles/leadPassDispenser.css";

interface LeadPassDispenserConsoleProps {
  leads: any[];
  isLoading: boolean;
  filterMode: DispenserFilterMode;
  onFilterModeChange: (mode: DispenserFilterMode) => void;
  searchQuery: string;
  onSearchQueryChange: (q: string) => void;
  onSelectLead: (leadId: number, stage: WorkspaceStageTab) => void;
  onAddLead: () => void;
  onManageForms: () => void;
  onOpenAutomations: () => void;
  onAddTestLead: () => void;
  isAddingTestLead: boolean;
}

const DESKTOP_SLOT_INDICES = [0, 1, 2, 3] as const;

export function LeadPassDispenserConsole({
  leads,
  isLoading,
  filterMode,
  onFilterModeChange,
  searchQuery,
  onSearchQueryChange,
  onSelectLead,
  onAddLead,
  onManageForms,
  onOpenAutomations,
  onAddTestLead,
  isAddingTestLead,
}: LeadPassDispenserConsoleProps) {
  const [hoveredVfdLine, setHoveredVfdLine] = useState<string | null>(null);
  const [slotOffset, setSlotOffset] = useState(0);

  const counts = useMemo(() => {
    let active = 0;
    let inquiry = 0;
    let discovery = 0;
    let decision = 0;
    let onboarding = 0;
    let closed = 0;
    for (const l of leads) {
      if (l.isClosed || l.stage === "active") {
        closed += 1;
        continue;
      }
      active += 1;
      if (l.stage === "inquiry") inquiry += 1;
      else if (l.stage === "discovery") discovery += 1;
      else if (l.stage === "decision") decision += 1;
      else if (l.stage === "onboarding") onboarding += 1;
    }
    return { active, inquiry, discovery, decision, onboarding, closed };
  }, [leads]);

  const visibleLeads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return leads
      .filter((l: any) => {
        if (filterMode === "active" && !isActiveDispenserLead(l)) return false;
        if (filterMode === "inquiry" && (l.stage !== "inquiry" || l.isClosed)) return false;
        if (filterMode === "discovery" && (l.stage !== "discovery" || l.isClosed)) return false;
        if (filterMode === "decision" && (l.stage !== "decision" || l.isClosed)) return false;
        if (filterMode === "onboarding" && (l.stage !== "onboarding" || l.isClosed)) return false;
        if (filterMode === "closed" && !(l.isClosed || l.stage === "active")) return false;

        if (!q) return true;
        const hay = [
          l.parentName,
          ...(l.studentNames || []),
          l.parentPhone,
          l.parentEmail,
          l.statusSummary,
          l.nextActionLabel,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return hay.includes(q);
      })
      .sort((a: any, b: any) => (b.id || 0) - (a.id || 0));
  }, [leads, filterMode, searchQuery]);

  // Reset dispenser window when filters/search change; clamp when list shrinks
  useEffect(() => {
    setSlotOffset(0);
  }, [filterMode, searchQuery]);

  const maxOffset = Math.max(0, visibleLeads.length - 4);
  const clampedOffset = Math.min(slotOffset, maxOffset);

  const stepSlots = (delta: number) => {
    setSlotOffset((prev) => Math.max(0, Math.min(maxOffset, prev + delta)));
  };

  const handleBayWheel = (e: React.WheelEvent) => {
    if (visibleLeads.length <= 4) return;
    if (e.deltaY > 0 && clampedOffset < maxOffset) {
      e.preventDefault();
      stepSlots(1);
    } else if (e.deltaY < 0 && clampedOffset > 0) {
      e.preventDefault();
      stepSlots(-1);
    }
  };

  const handleBayKeyDown = (e: React.KeyboardEvent) => {
    if (visibleLeads.length <= 4) return;
    if (e.key === "ArrowDown" && clampedOffset < maxOffset) {
      e.preventDefault();
      stepSlots(1);
    } else if (e.key === "ArrowUp" && clampedOffset > 0) {
      e.preventDefault();
      stepSlots(-1);
    }
  };

  const vfdPrimaryText = useMemo(() => {
    if (filterMode === "active") {
      return `${counts.active} ACTIVE ${counts.active === 1 ? "LEAD" : "LEADS"}`;
    }
    if (filterMode === "inquiry") {
      return `${counts.inquiry} NEW ${counts.inquiry === 1 ? "LEAD" : "LEADS"}`;
    }
    if (filterMode === "discovery") {
      return `${counts.discovery} IN DISCOVERY`;
    }
    if (filterMode === "decision") {
      return `${counts.decision} IN DECISION`;
    }
    if (filterMode === "onboarding") {
      return `${counts.onboarding} ONBOARDING`;
    }
    return `${counts.closed} ARCHIVED`;
  }, [filterMode, counts]);

  const vfdSecondaryText = hoveredVfdLine
    ? hoveredVfdLine
    : searchQuery.trim()
    ? `${visibleLeads.length} MATCHING PASS${visibleLeads.length === 1 ? "" : "ES"}`
    : visibleLeads.length === 0
    ? "PRESS ADD LEAD TO BEGIN"
    : "SELECT A FAMILY PASS";

  const renderPassInner = (lead: any) => {
    const pass = buildFamilyPassPresentation(lead);
    const restricted = hasUnresolvedMatch(lead.doNotServeEvaluation);
    const studentLabel =
      Array.isArray(lead.studentNames) && lead.studentNames.length > 0
        ? lead.studentNames.join(", ")
        : lead.studentName || "";

    return {
      pass,
      button: (
        <button
          type="button"
          onClick={() => onSelectLead(lead.id, pass.targetStage)}
          onMouseEnter={() => setHoveredVfdLine(pass.vfdHoverLine)}
          onMouseLeave={() => setHoveredVfdLine(null)}
          onFocus={() => setHoveredVfdLine(pass.vfdHoverLine)}
          onBlur={() => setHoveredVfdLine(null)}
          className="lpd-photo-pass-btn"
          title={[
            lead.parentName,
            studentLabel ? `Student: ${studentLabel}` : "",
            pass.subtitle,
          ]
            .filter(Boolean)
            .join(" — ")}
          aria-label={`Open ${pass.familyTitle} (${pass.subtitle})`}
        >
          <div className="lpd-pass-eyebrow">
            <span>FAMILY PASS</span>
            {restricted && (
              <FileBox
                className="w-[1.05cqw] h-[1.05cqw] min-w-[11px] min-h-[11px] text-[#7a4b12] shrink-0"
                aria-label="Restricted record alert"
              />
            )}
          </div>
          <div className="lpd-pass-family">{pass.familyTitle}</div>
          <div
            className="lpd-pass-status"
            data-testid={`lead-status-pill-${lead.id}`}
          >
            {pass.subtitle}
          </div>
        </button>
      ),
    };
  };

  return (
    <div className="lpd-cabinet-outer" data-testid="lead-tuner-console">
      {/* ═══════════════════════════════════════════════════════════════════
          DESKTOP: PHOTOREALISTIC 1024×576 FAMILY PASS DISPENSER PHOTO STAGE
          ═══════════════════════════════════════════════════════════════════ */}
      <section
        className="lpd-photo-stage"
        aria-label="Waypoint Lead Center Family Pass Dispenser"
      >
        <img
          src="/images/lead-center/dispenser-cabinet-blank.jpg"
          alt=""
          aria-hidden="true"
          className="lpd-photo-chassis"
          draggable={false}
        />

        {/* Wheel & arrow-key scroll capture zone over the 4 physical pockets */}
        <div
          className="lpd-photo-bay-hit"
          data-testid="stage-working-area-inquiry"
          onWheel={handleBayWheel}
          onKeyDown={handleBayKeyDown}
          role="list"
          aria-label="Family Passes"
        />

        {/* 4 Physical Dispenser Ticket Slots + 4 Physical Brass-Bezel Jewel Lamps */}
        {isLoading ? (
          <div className="lpd-photo-slot lpd-photo-slot-1 flex items-center justify-center gap-2 text-[#d8c49a]">
            <Loader2 className="h-5 w-5 animate-spin text-[#e4be73]" />
            <span className="font-serif text-sm italic">Loading Family Passes...</span>
          </div>
        ) : visibleLeads.length === 0 ? (
          <div className="lpd-photo-slot lpd-photo-slot-0" role="listitem">
            <button
              type="button"
              onClick={searchQuery.trim() ? () => onSearchQueryChange("") : onAddLead}
              className="lpd-photo-pass-btn"
            >
              <div className="lpd-pass-eyebrow">
                <span>FAMILY PASS</span>
              </div>
              <div className="lpd-pass-family">
                {searchQuery.trim() ? "No Matching Passes" : "Dispenser Empty"}
              </div>
              <div className="lpd-pass-status">
                {searchQuery.trim()
                  ? "Click to clear search filter"
                  : "Press ADD LEAD to issue a pass"}
              </div>
            </button>
          </div>
        ) : (
          DESKTOP_SLOT_INDICES.map((slotIdx) => {
            const lead = visibleLeads[clampedOffset + slotIdx];
            if (!lead) return null;
            const { pass, button } = renderPassInner(lead);

            return (
              <React.Fragment key={lead.id}>
                <div
                  role="listitem"
                  data-testid={`lead-row-${lead.id}`}
                  className={`lpd-photo-slot lpd-photo-slot-${slotIdx}`}
                  onWheel={handleBayWheel}
                >
                  {button}
                </div>

                <div
                  className={`lpd-photo-lamp lpd-photo-lamp-${slotIdx}`}
                  title={
                    pass.isGreenLight
                      ? "Discovery scheduled or in progress"
                      : "Discovery not scheduled"
                  }
                  aria-label={
                    pass.isGreenLight
                      ? "Green indicator: Discovery scheduled"
                      : "Red indicator: Discovery not scheduled"
                  }
                >
                  <span
                    className={`lpd-jewel-lens ${
                      pass.isGreenLight ? "lpd-jewel-green" : "lpd-jewel-red"
                    }`}
                  />
                </div>
              </React.Fragment>
            );
          })
        )}

        {/* Right Recessed Cyan Dot-Matrix VFD Readout */}
        <div
          className="lpd-photo-vfd"
          role="status"
          aria-live="polite"
          data-testid="radio-channel-display"
        >
          <div className="lpd-vfd-primary">{vfdPrimaryText}</div>
          <div className="lpd-vfd-secondary">{vfdSecondaryText}</div>
        </div>

        {/* Physical Beveled Satin-Brass ADD LEAD Pushbutton */}
        <button
          type="button"
          onClick={onAddLead}
          data-testid="new-service-inquiry-btn"
          className="lpd-photo-add-btn"
          aria-label="Add Lead"
        >
          <span>ADD</span>
          <span>LEAD</span>
        </button>
      </section>

      {/* ═══════════════════════════════════════════════════════════════════
          MOBILE (< 860px): STACKED PHOTOREALISTIC CARDSTOCK DISPENSER
          ═══════════════════════════════════════════════════════════════════ */}
      <section
        className="lpd-mobile-cabinet"
        aria-label="Waypoint Lead Center Family Pass Dispenser Mobile"
      >
        <div className="lpd-mobile-crown">
          <div className="lpd-mobile-waypoint">WAYPOINT</div>
          <h1 className="lpd-mobile-title">LEAD CENTER</h1>
        </div>

        <div className="lpd-mobile-vfd-row">
          <div className="lpd-mobile-vfd" role="status" aria-live="polite">
            <div className="lpd-vfd-primary">{vfdPrimaryText}</div>
            <div className="lpd-vfd-secondary">{vfdSecondaryText}</div>
          </div>

          <button
            type="button"
            onClick={onAddLead}
            className="lpd-mobile-add-btn"
            aria-label="Add Lead"
          >
            <span>ADD</span>
            <span>LEAD</span>
          </button>
        </div>

        <div className="lpd-mobile-hood" aria-hidden="true" />
        <div className="lpd-mobile-list" role="list" aria-label="Family Passes">
          {isLoading ? (
            <div className="py-10 flex items-center justify-center gap-2 text-[#d8c49a]">
              <Loader2 className="h-5 w-5 animate-spin text-[#e4be73]" />
              <span className="font-serif text-sm italic">Loading Family Passes...</span>
            </div>
          ) : visibleLeads.length === 0 ? (
            <div className="lpd-mobile-slot-row">
              <div className="lpd-mobile-pass-wrap">
                <button
                  type="button"
                  onClick={searchQuery.trim() ? () => onSearchQueryChange("") : onAddLead}
                  className="lpd-photo-pass-btn"
                >
                  <div className="lpd-pass-eyebrow">
                    <span>FAMILY PASS</span>
                  </div>
                  <div className="lpd-pass-family">
                    {searchQuery.trim() ? "No Matching Passes" : "Dispenser Empty"}
                  </div>
                  <div className="lpd-pass-status">
                    {searchQuery.trim()
                      ? "Tap to clear search"
                      : "Tap ADD LEAD to issue a pass"}
                  </div>
                </button>
              </div>
              <div className="lpd-mobile-lamp-bezel" aria-hidden="true" />
            </div>
          ) : (
            visibleLeads.map((lead: any) => {
              const { pass, button } = renderPassInner(lead);
              return (
                <div key={lead.id} role="listitem" className="lpd-mobile-slot-row">
                  <div className="lpd-mobile-pass-wrap">{button}</div>
                  <div
                    className="lpd-mobile-lamp-bezel"
                    title={
                      pass.isGreenLight
                        ? "Discovery scheduled or in progress"
                        : "Discovery not scheduled"
                    }
                  >
                    <span
                      className={`lpd-jewel-lens ${
                        pass.isGreenLight ? "lpd-jewel-green" : "lpd-jewel-red"
                      }`}
                    />
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* ── DISCREET UTILITY STRIP BENEATH DISPENSER (Filters, Pager, Search & Tools) ── */}
      <div className="lpd-utility-bar">
        <div
          className="flex items-center gap-1.5 flex-wrap"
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
              { id: "closed", label: `Closed / Active Clients (${counts.closed})` },
            ] as Array<{ id: DispenserFilterMode; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={filterMode === tab.id}
              onClick={() => onFilterModeChange(tab.id)}
              className={`lpd-filter-pill ${
                filterMode === tab.id ? "lpd-filter-pill-active" : ""
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {visibleLeads.length > 4 && (
            <div
              className="lpd-pager-group hidden md:inline-flex"
              aria-label="Dispenser slot pagination"
            >
              <button
                type="button"
                disabled={clampedOffset === 0}
                onClick={() => stepSlots(-1)}
                className="p-1 text-[#7ce5ff] hover:text-white disabled:opacity-30 cursor-pointer"
                aria-label="Previous Family Pass"
                title="Previous pass"
              >
                <ChevronUp className="w-3.5 h-3.5" />
              </button>
              <span className="lpd-pager-label">
                {clampedOffset + 1}–{Math.min(clampedOffset + 4, visibleLeads.length)} OF{" "}
                {visibleLeads.length}
              </span>
              <button
                type="button"
                disabled={clampedOffset >= maxOffset}
                onClick={() => stepSlots(1)}
                className="p-1 text-[#7ce5ff] hover:text-white disabled:opacity-30 cursor-pointer"
                aria-label="Next Family Pass"
                title="Next pass"
              >
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#8a98b6] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchQueryChange(e.target.value)}
              placeholder="Search families..."
              aria-label="Search family passes"
              className="h-8 w-44 sm:w-52 rounded-lg bg-[#02091a] border border-[#b69252]/35 pl-8 pr-7 text-xs text-[#f3ecda] placeholder:text-[#7c8aa8] focus:outline-none focus:border-[#dfbe77]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchQueryChange("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[#8a98b6] hover:text-white cursor-pointer"
                aria-label="Clear lead search"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onManageForms}
            data-testid="middle-lead-forms-btn"
            className="lpd-filter-pill inline-flex items-center gap-1.5"
          >
            <FileText className="w-3.5 h-3.5 text-[#d8b467]" />
            <span>Lead Forms</span>
          </button>

          <button
            type="button"
            onClick={onOpenAutomations}
            data-testid="middle-followup-automations-btn"
            className="lpd-filter-pill inline-flex items-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#d8b467]" />
            <span>Automations</span>
          </button>

          <button
            type="button"
            disabled={isAddingTestLead}
            onClick={onAddTestLead}
            data-testid="middle-add-test-lead-btn"
            className="lpd-filter-pill inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <UserPlus className="w-3.5 h-3.5 text-[#d8b467]" />
            <span>{isAddingTestLead ? "Adding..." : "Add Test Lead"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
