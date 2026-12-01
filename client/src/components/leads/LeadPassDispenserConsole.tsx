import React, { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { hasUnresolvedMatch } from "@/components/do-not-serve/doNotServeStyles";
import type { WorkspaceStageTab } from "./LeadStageStrip";
import {
  buildFamilyPassPresentation,
  isActiveDispenserLead,
  isOnHoldLead,
  type DispenserFilterMode,
} from "./leadPassHelpers";
import { LeadBoardingPassCard } from "./LeadBoardingPassCard";
import { LeadStatusLedIndicator } from "./LeadStatusLedIndicator";
import {
  LeadCenterSettingsKeySwitch,
  LeadCenterSettingsPanel,
} from "./LeadCenterSettingsMenu";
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

const DESKTOP_SLOT_COUNT = 12;
const DESKTOP_SLOT_INDICES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] as const;

const STAGE_SHORT_LABELS: Record<WorkspaceStageTab, string> = {
  inquiry: "NEW REQUEST",
  discovery: "IN DISCOVERY",
  decision: "DECISION STAGE",
  onboarding: "ONBOARDING",
};

function formatPassNumber(leadId: number): string {
  const num = Number.isFinite(leadId) && leadId > 0 ? 10000 + leadId : 10001;
  return `WP-${num}`;
}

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
  const [hoveredVfd, setHoveredVfd] = useState<{
    familyLine: string;
    studentLine: string;
    dateLine: string;
  } | null>(null);
  const [slotOffset, setSlotOffset] = useState(0);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const hasActiveFilter = filterMode !== "active" || searchQuery.trim().length > 0;

  const isOnHoldMode = filterMode === "on_hold";

  const counts = useMemo(() => {
    let active = 0;
    let onHold = 0;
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
      if (isOnHoldLead(l)) {
        onHold += 1;
      } else {
        active += 1;
      }
      if (l.stage === "inquiry") inquiry += 1;
      else if (l.stage === "discovery") discovery += 1;
      else if (l.stage === "decision") decision += 1;
      else if (l.stage === "onboarding") onboarding += 1;
    }
    return { active, onHold, inquiry, discovery, decision, onboarding, closed };
  }, [leads]);

  const visibleLeads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return leads
      .filter((l: any) => {
        if (filterMode === "active" && (!isActiveDispenserLead(l) || isOnHoldLead(l))) return false;
        if (filterMode === "on_hold" && !isOnHoldLead(l)) return false;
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

  // Reset rack scroll window when filters/search change; clamp when list shrinks
  useEffect(() => {
    setSlotOffset(0);
  }, [filterMode, searchQuery]);

  const maxOffset = Math.max(0, visibleLeads.length - DESKTOP_SLOT_COUNT);
  const clampedOffset = Math.min(slotOffset, maxOffset);

  const stepSlots = (delta: number) => {
    setSlotOffset((prev) => Math.max(0, Math.min(maxOffset, prev + delta)));
  };

  const handleBayWheel = (e: React.WheelEvent) => {
    if (visibleLeads.length <= DESKTOP_SLOT_COUNT) return;
    if (e.deltaY > 0 && clampedOffset < maxOffset) {
      e.preventDefault();
      stepSlots(1);
    } else if (e.deltaY < 0 && clampedOffset > 0) {
      e.preventDefault();
      stepSlots(-1);
    }
  };

  const handleBayKeyDown = (e: React.KeyboardEvent) => {
    if (visibleLeads.length <= DESKTOP_SLOT_COUNT) return;
    if (e.key === "ArrowDown" && clampedOffset < maxOffset) {
      e.preventDefault();
      stepSlots(1);
    } else if (e.key === "ArrowUp" && clampedOffset > 0) {
      e.preventDefault();
      stepSlots(-1);
    }
  };

  const vfdPrimaryText = useMemo(() => {
    if (filterMode === "on_hold") {
      return `${counts.onHold} ON HOLD`;
    }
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

  const vfdSecondaryText = searchQuery.trim()
      ? `${visibleLeads.length} MATCHING PASS${visibleLeads.length === 1 ? "" : "ES"}`
      : filterMode === "on_hold"
        ? visibleLeads.length === 0
          ? "NO LEADS ON HOLD"
          : "AUTO-CHASE RESCHEDULE"
        : visibleLeads.length === 0
          ? "PRESS ADD LEAD TO BEGIN"
          : "SELECT A FAMILY PASS";

  return (
    <div className="lpd-cabinet-outer" data-testid="lead-tuner-console">
      {/* ═══════════════════════════════════════════════════════════════════
          DESKTOP: PHOTOREALISTIC 12-POCKET UPRIGHT BOARDING PASS STAGE (16:9)
          ═══════════════════════════════════════════════════════════════════ */}
      <section
        className="lpd-photo-stage"
        aria-label="Waypoint Lead Center 12-Pocket Upright Boarding Pass Rack"
      >
        <img
          src="/images/lead-center/dispenser-cabinet-12pocket-v2.jpg"
          alt=""
          aria-hidden="true"
          className="lpd-photo-chassis"
          draggable={false}
        />

        {/* Wheel & arrow-key scroll capture zone over all 12 dual-column pockets */}
        <div
          className="lpd-photo-bay-hit"
          data-testid="stage-working-area-inquiry"
          onWheel={handleBayWheel}
          onKeyDown={handleBayKeyDown}
          role="list"
          aria-label="Family Cards"
        />

        {/* 12 Physical Angled Card Pockets (2×6) + 12 Recessed Factory Mesh Lamps */}
        {isLoading ? (
          <div className="lpd-rack-pocket lpd-rack-pocket-1 flex items-center justify-center gap-2 text-[#d8c49a]">
            <Loader2 className="h-4 w-4 animate-spin text-[#e4be73]" />
            <span className="font-serif text-xs italic">Loading Family Cards...</span>
          </div>
        ) : visibleLeads.length === 0 ? (
          <div className="lpd-rack-pocket lpd-rack-pocket-0" role="listitem">
            <LeadBoardingPassCard
              variant="desktop"
              idKey="empty"
              familyTitle={
                searchQuery.trim()
                  ? "CLEAR SEARCH"
                  : isOnHoldMode
                    ? "NO ON HOLD LEADS"
                    : "PRESS ADD LEAD"
              }
              bannerRightTag={
                searchQuery.trim()
                  ? "NO MATCH"
                  : isOnHoldMode
                    ? "ALL CLEAR"
                    : "READY"
              }
              passCode="WP-00000"
              ariaLabel={
                searchQuery.trim()
                  ? "Clear lead search"
                  : isOnHoldMode
                    ? "Return to active Leads"
                    : "Add first lead"
              }
              onClick={
                searchQuery.trim()
                  ? () => onSearchQueryChange("")
                  : isOnHoldMode
                    ? () => onFilterModeChange("active")
                    : onAddLead
              }
            />
          </div>
        ) : (
          DESKTOP_SLOT_INDICES.map((slotIdx) => {
            const lead = visibleLeads[clampedOffset + slotIdx];
            if (!lead) {
              return (
                <div
                  key={`empty-lamp-${slotIdx}`}
                  className={`lpd-photo-lamp lpd-photo-lamp-${slotIdx}`}
                  aria-hidden="true"
                >
                  <LeadStatusLedIndicator
                    state="off"
                    idKey={`desk-empty-${slotIdx}`}
                    size="slot"
                  />
                </div>
              );
            }

            const pass = buildFamilyPassPresentation(lead);
            const effectiveLedState =
              isOnHoldMode || isOnHoldLead(lead) ? "flashing_red" : pass.ledState;
            const restricted = hasUnresolvedMatch(lead.doNotServeEvaluation);
            const studentLabel =
              Array.isArray(lead.studentNames) && lead.studentNames.length > 0
                ? lead.studentNames.join(", ")
                : lead.studentName || "";
            const bannerRightTag =
              isOnHoldMode && pass.bannerTag === "NEW REQUEST"
                ? "ON HOLD"
                : pass.bannerTag || STAGE_SHORT_LABELS[pass.targetStage] || "NEW REQUEST";
            const passCode = formatPassNumber(Number(lead.id));

            return (
              <React.Fragment key={lead.id}>
                <div
                  role="listitem"
                  data-testid={`lead-row-${lead.id}`}
                  className={`lpd-rack-pocket lpd-rack-pocket-${slotIdx}`}
                  onWheel={handleBayWheel}
                >
                  <LeadBoardingPassCard
                    variant="desktop"
                    idKey={`s${slotIdx}-${lead.id}`}
                    leadId={lead.id}
                    familyTitle={pass.familyTitle}
                    bannerRightTag={bannerRightTag}
                    passCode={passCode}
                    studentName={studentLabel}
                    restricted={restricted}
                    titleAttr={[
                      lead.parentName,
                      studentLabel ? `Student: ${studentLabel}` : "",
                      pass.subtitle,
                    ]
                      .filter(Boolean)
                      .join(" — ")}
                    ariaLabel={`Open ${pass.familyTitle} Boarding Pass ${passCode} (${pass.subtitle})`}
                    onClick={() => onSelectLead(lead.id, pass.targetStage)}
                    onHoverChange={(hovering) =>
                      setHoveredVfd(
                        hovering
                          ? {
                              familyLine: pass.vfdHoverPrimary,
                              studentLine: pass.vfdHoverStudentLine,
                              dateLine:
                                isOnHoldMode || isOnHoldLead(lead)
                                  ? "ON HOLD · AUTO-CHASE"
                                  : pass.vfdHoverDateLine,
                            }
                          : null
                      )
                    }
                  />
                </div>

                <div
                  className={`lpd-photo-lamp lpd-photo-lamp-${slotIdx}`}
                  data-testid={`lead-led-${lead.id}`}
                  data-led-state={effectiveLedState}
                >
                  <LeadStatusLedIndicator
                    state={effectiveLedState}
                    idKey={`desk-${slotIdx}-${lead.id}`}
                    size="slot"
                    title={
                      isOnHoldMode || isOnHoldLead(lead)
                        ? "On Hold — No answer, automation chasing reschedule"
                        : pass.ledTitle
                    }
                    ariaLabel={
                      isOnHoldMode || isOnHoldLead(lead)
                        ? "Flashing red indicator: On Hold — Automation chasing reschedule"
                        : pass.ledAriaLabel
                    }
                  />
                </div>
              </React.Fragment>
            );
          })
        )}

        {/* Top-Right Bolted Metal Settings Key Switch */}
        <LeadCenterSettingsKeySwitch
          variant="desktop"
          isOpen={settingsOpen}
          hasActiveFilter={hasActiveFilter}
          onToggle={() => setSettingsOpen((prev) => !prev)}
        />

        {/* Right Recessed Cyan Dot-Matrix VFD Readout */}
        <div
          className={`lpd-photo-vfd ${hoveredVfd ? "is-hover-card" : ""}`}
          role="status"
          aria-live="polite"
          data-testid="radio-channel-display"
        >
          {hoveredVfd ? (
            <>
              <div className="lpd-vfd-primary">{hoveredVfd.familyLine}</div>
              <div className="lpd-vfd-secondary">{hoveredVfd.studentLine}</div>
              <div className="lpd-vfd-tertiary">{hoveredVfd.dateLine}</div>
            </>
          ) : (
            <>
              <div className="lpd-vfd-primary">{vfdPrimaryText}</div>
              {visibleLeads.length > DESKTOP_SLOT_COUNT ? (
                <div className="lpd-vfd-pager-row">
                  <button
                    type="button"
                    disabled={clampedOffset === 0}
                    onClick={() => stepSlots(-1)}
                    className="lpd-vfd-pager-btn"
                    aria-label="Previous Family Card"
                    title="Previous card"
                  >
                    <ChevronLeft className="w-[1.45cqw] h-[1.45cqw] min-w-[14px] min-h-[14px]" />
                  </button>
                  <span className="lpd-vfd-secondary">
                    SLOTS {clampedOffset + 1}–
                    {Math.min(clampedOffset + DESKTOP_SLOT_COUNT, visibleLeads.length)} OF{" "}
                    {visibleLeads.length}
                  </span>
                  <button
                    type="button"
                    disabled={clampedOffset >= maxOffset}
                    onClick={() => stepSlots(1)}
                    className="lpd-vfd-pager-btn"
                    aria-label="Next Family Card"
                    title="Next card"
                  >
                    <ChevronRight className="w-[1.45cqw] h-[1.45cqw] min-w-[14px] min-h-[14px]" />
                  </button>
                </div>
              ) : (
                <div className="lpd-vfd-secondary">{vfdSecondaryText}</div>
              )}
            </>
          )}
        </div>

        {/* Front Right Hardware Control Bay: Photorealistic LEADS / ON HOLD Rotary Selector Switch + Backlit Amber ADD LEAD Button */}
        <div className="lpd-front-control-bay">
          {/* Left: Machined Brass-Ring Rotary Selector Switch (LEADS ↔ ON HOLD) */}
          <div
            className={`lpd-rotary-switch-unit ${isOnHoldMode ? "is-on-hold" : "is-leads"}`}
            data-testid="lead-center-hold-switch-unit"
          >
            <div className="lpd-rotary-labels-row">
              <button
                type="button"
                onClick={() => onFilterModeChange("active")}
                data-testid="lead-switch-leads-label"
                aria-pressed={!isOnHoldMode}
                className={`lpd-rotary-label-btn lpd-rotary-label-left ${!isOnHoldMode ? "is-active" : ""}`}
                title="Show active Leads"
              >
                LEADS
              </button>
              <button
                type="button"
                onClick={() => onFilterModeChange("on_hold")}
                data-testid="lead-switch-on-hold-label"
                aria-pressed={isOnHoldMode}
                className={`lpd-rotary-label-btn lpd-rotary-label-right ${isOnHoldMode ? "is-active" : ""}`}
                title="Show On Hold leads (no answer — automation chasing reschedule)"
              >
                ON HOLD
              </button>
            </div>

            {/* Curved gold selector scale arc + tick marks flanking the circular brass bezel */}
            <svg
              className="lpd-rotary-arc-svg"
              viewBox="0 0 220 185"
              fill="none"
              aria-hidden="true"
            >
              {/* Curved gold selector arc between -36° and +36° with crisp air gap beside each tick */}
              <path
                d="M 70 43 A 75 75 0 0 1 150 43"
                stroke="#e8c27a"
                strokeWidth="2.1"
                strokeLinecap="round"
                opacity="0.92"
              />
              {/* Left tick mark pointing toward LEADS (-36°) */}
              <line
                x1="48"
                y1="28"
                x2="62"
                y2="46"
                stroke={!isOnHoldMode ? "#ffe4a0" : "#cfa864"}
                strokeWidth="4.4"
                strokeLinecap="round"
              />
              {/* Right tick mark pointing toward ON HOLD (+36°) */}
              <line
                x1="172"
                y1="28"
                x2="158"
                y2="46"
                stroke={isOnHoldMode ? "#ffe4a0" : "#cfa864"}
                strokeWidth="4.4"
                strokeLinecap="round"
              />
            </svg>

            {/* Interactive physical rotary dial (stationary brass bezel + rotating sculpted pointer knob) */}
            <button
              type="button"
              role="switch"
              aria-checked={isOnHoldMode}
              data-testid="lead-center-mode-rotary-switch"
              aria-label={
                isOnHoldMode
                  ? "Switch from On Hold back to Active Leads"
                  : "Switch from Active Leads to On Hold (No Answer Auto-Chase)"
              }
              title={
                isOnHoldMode
                  ? "On Hold active (no-answer auto-chase) — click to switch back to Leads"
                  : "Leads active — click to switch to On Hold (no-answer auto-chase)"
              }
              onClick={() => onFilterModeChange(isOnHoldMode ? "active" : "on_hold")}
              className="lpd-rotary-dial-btn"
            >
              <img
                src="/images/lead-center/lead-center-rotary-bezel.png"
                alt=""
                aria-hidden="true"
                draggable={false}
                className="lpd-rotary-bezel-img"
              />
              <img
                src="/images/lead-center/lead-center-rotary-knob.png"
                alt=""
                aria-hidden="true"
                draggable={false}
                className="lpd-rotary-knob-img"
              />
            </button>
          </div>

          {/* Right: Glowing Backlit Warm-Amber Square ADD LEAD Pushbutton */}
          <button
            type="button"
            onClick={onAddLead}
            data-testid="new-service-inquiry-btn"
            className="lpd-photo-add-btn"
            aria-label="Add Lead"
          >
            <img
              src="/images/lead-center/lead-center-add-btn-blank.png"
              alt=""
              aria-hidden="true"
              draggable={false}
              className="lpd-photo-add-btn-img"
            />
            <span className="lpd-photo-add-btn-text">
              <span>ADD</span>
              <span>LEAD</span>
            </span>
          </button>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════════════════
          MOBILE (< 860px): STACKED PHOTOREALISTIC FAMILY CARD RACK
          ═══════════════════════════════════════════════════════════════════ */}
      <section
        className="lpd-mobile-cabinet"
        aria-label="Waypoint Lead Center Family Card Rack Mobile"
      >
        <div className="lpd-mobile-crown">
          <div className="lpd-mobile-crown-titles">
            <div className="lpd-mobile-waypoint">WAYPOINT</div>
            <h1 className="lpd-mobile-title">LEAD CENTER</h1>
          </div>
          <LeadCenterSettingsKeySwitch
            variant="mobile"
            isOpen={settingsOpen}
            hasActiveFilter={hasActiveFilter}
            onToggle={() => setSettingsOpen((prev) => !prev)}
          />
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

        {/* Mobile LEADS / ON HOLD quick selector strip */}
        <div className="lpd-mobile-mode-row" role="group" aria-label="Rack mode selector">
          <button
            type="button"
            onClick={() => onFilterModeChange("active")}
            aria-pressed={!isOnHoldMode}
            className={`lpd-mobile-mode-pill ${!isOnHoldMode ? "is-active" : ""}`}
          >
            LEADS ({counts.active})
          </button>
          <button
            type="button"
            onClick={() => onFilterModeChange("on_hold")}
            aria-pressed={isOnHoldMode}
            className={`lpd-mobile-mode-pill ${isOnHoldMode ? "is-active is-on-hold" : ""}`}
          >
            ON HOLD ({counts.onHold})
          </button>
        </div>

        <div className="lpd-mobile-hood" aria-hidden="true" />
        <div className="lpd-mobile-list" role="list" aria-label="Family Cards">
          {isLoading ? (
            <div className="py-10 flex items-center justify-center gap-2 text-[#d8c49a]">
              <Loader2 className="h-5 w-5 animate-spin text-[#e4be73]" />
              <span className="font-serif text-sm italic">Loading Family Cards...</span>
            </div>
          ) : visibleLeads.length === 0 ? (
            <div className="lpd-mobile-slot-row">
              <LeadBoardingPassCard
                variant="mobile"
                idKey="mobile-empty"
                familyTitle={searchQuery.trim() ? "NO MATCHING FAMILIES" : "CARD RACK EMPTY"}
                bannerRightTag={searchQuery.trim() ? "CLEAR" : "READY"}
                subtitle={searchQuery.trim() ? "Tap to clear search" : "Tap ADD LEAD to file a card"}
                passCode="WP-00000"
                ariaLabel={searchQuery.trim() ? "Clear search" : "Add Lead"}
                onClick={searchQuery.trim() ? () => onSearchQueryChange("") : onAddLead}
              />
              <LeadStatusLedIndicator
                state="off"
                idKey="mob-empty"
                size="mobile"
              />
            </div>
          ) : (
            visibleLeads.map((lead: any) => {
              const pass = buildFamilyPassPresentation(lead);
              const effectiveLedState =
                isOnHoldMode || isOnHoldLead(lead) ? "flashing_red" : pass.ledState;
              const mobileTag =
                isOnHoldMode && pass.bannerTag === "NEW REQUEST"
                  ? "ON HOLD"
                  : pass.bannerTag || STAGE_SHORT_LABELS[pass.targetStage] || "NEW REQUEST";
              const passCode = formatPassNumber(Number(lead.id));
              return (
                <div key={lead.id} role="listitem" className="lpd-mobile-slot-row">
                  <LeadBoardingPassCard
                    variant="mobile"
                    idKey={`m-${lead.id}`}
                    leadId={lead.id}
                    familyTitle={pass.familyTitle}
                    bannerRightTag={mobileTag}
                    subtitle={
                      isOnHoldMode || isOnHoldLead(lead)
                        ? "On Hold • Automation chasing reschedule"
                        : pass.subtitle
                    }
                    passCode={passCode}
                    ariaLabel={`Open ${pass.familyTitle} Boarding Pass ${passCode}`}
                    onClick={() => onSelectLead(lead.id, pass.targetStage)}
                  />
                  <div className="shrink-0" data-led-state={effectiveLedState}>
                    <LeadStatusLedIndicator
                      state={effectiveLedState}
                      idKey={`mob-${lead.id}`}
                      size="mobile"
                      title={
                        isOnHoldMode || isOnHoldLead(lead)
                          ? "On Hold — No answer, automation chasing reschedule"
                          : pass.ledTitle
                      }
                      ariaLabel={
                        isOnHoldMode || isOnHoldLead(lead)
                          ? "Flashing red indicator: On Hold — Automation chasing reschedule"
                          : pass.ledAriaLabel
                      }
                    />
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* ── LEAD CENTER SETTINGS PANEL (UNLOCKED BY TOP-RIGHT METAL KEY SWITCH) ── */}
      <LeadCenterSettingsPanel
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        counts={counts}
        filterMode={filterMode}
        onFilterModeChange={onFilterModeChange}
        searchQuery={searchQuery}
        onSearchQueryChange={onSearchQueryChange}
        visibleCount={visibleLeads.length}
        slotOffset={clampedOffset}
        maxOffset={maxOffset}
        slotCount={DESKTOP_SLOT_COUNT}
        onStepSlots={stepSlots}
        onManageForms={onManageForms}
        onOpenAutomations={onOpenAutomations}
        onAddTestLead={onAddTestLead}
        isAddingTestLead={isAddingTestLead}
      />
    </div>
  );
}
