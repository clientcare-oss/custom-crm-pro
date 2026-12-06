import React, { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { hasUnresolvedMatch } from "@/components/do-not-serve/doNotServeStyles";
import type { WorkspaceStageTab } from "./LeadStageStrip";
import {
  buildFamilyPassPresentation,
  isActiveDispenserLead,
  isDecisionStageLead,
  isOnHoldLead,
  type DispenserFilterMode,
  type PassLedState,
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

interface StageKeyRowItem {
  id: string;
  ledState: Exclude<PassLedState, "off">;
  label: string;
  sublabel?: string;
}

const STAGE_KEY_CONFIG: Record<
  "leads" | "decision" | "on_hold",
  { title: string; items: StageKeyRowItem[] }
> = {
  leads: {
    title: "LEADS",
    items: [
      { id: "disc-active", ledState: "blinking_blue", label: "DISCOVERY ACTIVE" },
      { id: "not-sched", ledState: "flashing_red", label: "NOT SCHEDULED" },
      { id: "call-sched", ledState: "steady_green", label: "DISCOVERY CALL SCHEDULED" },
    ],
  },
  decision: {
    title: "DECISION",
    items: [{ id: "waiting-client", ledState: "steady_yellow", label: "WAITING ON CLIENT" }],
  },
  on_hold: {
    title: "ON HOLD",
    items: [
      {
        id: "did-not-answer",
        ledState: "flashing_red",
        label: "DID NOT ANSWER",
        sublabel: "AUTO FOLLOW-UP / RESCHEDULER",
      },
    ],
  },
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
  const isDecisionMode = filterMode === "decision" || filterMode === "onboarding";
  const rotaryPosition: "leads" | "decision" | "on_hold" = isOnHoldMode
    ? "on_hold"
    : isDecisionMode
      ? "decision"
      : "leads";

  const rotaryStateClass =
    rotaryPosition === "on_hold"
      ? "is-on-hold"
      : rotaryPosition === "decision"
        ? "is-decision"
        : "is-leads";

  const activeStageKey = STAGE_KEY_CONFIG[rotaryPosition];

  const handleCycleRotaryPosition = () => {
    if (rotaryPosition === "leads") onFilterModeChange("decision");
    else if (rotaryPosition === "decision") onFilterModeChange("on_hold");
    else onFilterModeChange("active");
  };

  const handleRotaryKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      if (rotaryPosition === "leads") onFilterModeChange("decision");
      else if (rotaryPosition === "decision") onFilterModeChange("on_hold");
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      if (rotaryPosition === "on_hold") onFilterModeChange("decision");
      else if (rotaryPosition === "decision") onFilterModeChange("active");
    }
  };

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
      } else if (isDecisionStageLead(l)) {
        decision += 1;
      } else {
        active += 1;
      }
      if (l.stage === "inquiry") inquiry += 1;
      else if (l.stage === "discovery") discovery += 1;
      else if (l.stage === "onboarding") onboarding += 1;
    }
    return { active, onHold, inquiry, discovery, decision, onboarding, closed };
  }, [leads]);

  const visibleLeads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return leads
      .filter((l: any) => {
        if (
          filterMode === "active" &&
          (!isActiveDispenserLead(l) || isOnHoldLead(l) || isDecisionStageLead(l))
        ) {
          return false;
        }
        if (filterMode === "on_hold" && !isOnHoldLead(l)) return false;
        if (filterMode === "inquiry" && (l.stage !== "inquiry" || l.isClosed)) return false;
        if (filterMode === "discovery" && (l.stage !== "discovery" || l.isClosed)) return false;
        if (filterMode === "decision" && !isDecisionStageLead(l)) return false;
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
        : isDecisionMode
          ? visibleLeads.length === 0
            ? "NO PENDING OFFERS"
            : "OFFER · SIGNING · PAYMENT"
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
          src="/images/lead-center/dispenser-cabinet-12pocket-4k.webp"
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
                    : isDecisionMode
                      ? "NO DECISION OFFERS"
                      : "PRESS ADD LEAD"
              }
              bannerRightTag={
                searchQuery.trim()
                  ? "NO MATCH"
                  : isOnHoldMode || isDecisionMode
                    ? "ALL CLEAR"
                    : "READY"
              }
              passCode="WP-00000"
              ariaLabel={
                searchQuery.trim()
                  ? "Clear lead search"
                  : isOnHoldMode || isDecisionMode
                    ? "Return to active Leads"
                    : "Add first lead"
              }
              onClick={
                searchQuery.trim()
                  ? () => onSearchQueryChange("")
                  : isOnHoldMode || isDecisionMode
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
              isOnHoldMode || isOnHoldLead(lead)
                ? "flashing_red"
                : isDecisionMode || isDecisionStageLead(lead)
                  ? "steady_yellow"
                  : pass.ledState;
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

        {/* Front Right Hardware Control Bay: Photorealistic 3-Position LEADS / DECISION / ON HOLD Rotary Selector Switch + Backlit Amber ADD LEAD Button */}
        <div className="lpd-front-control-bay">
          {/* Left: Machined Brass-Ring 3-Position Rotary Selector Switch (LEADS ↔ DECISION ↔ ON HOLD) */}
          <div
            className={`lpd-rotary-switch-unit ${rotaryStateClass}`}
            data-testid="lead-center-hold-switch-unit"
            role="radiogroup"
            aria-label="Lead Center Stage Selector"
          >
            <button
              type="button"
              role="radio"
              aria-checked={rotaryPosition === "decision"}
              onClick={() => onFilterModeChange("decision")}
              data-testid="lead-switch-decision-label"
              className={`lpd-rotary-label-btn lpd-rotary-label-top ${rotaryPosition === "decision" ? "is-active" : ""}`}
              title="Show Decision Stage leads (offer sent, waiting for signing & payment)"
            >
              DECISION
            </button>

            <button
              type="button"
              role="radio"
              aria-checked={rotaryPosition === "leads"}
              onClick={() => onFilterModeChange("active")}
              data-testid="lead-switch-leads-label"
              className={`lpd-rotary-label-btn lpd-rotary-label-left ${rotaryPosition === "leads" ? "is-active" : ""}`}
              title="Show active Leads (new inquiries & discovery)"
            >
              LEADS
            </button>

            <button
              type="button"
              role="radio"
              aria-checked={rotaryPosition === "on_hold"}
              onClick={() => onFilterModeChange("on_hold")}
              data-testid="lead-switch-on-hold-label"
              className={`lpd-rotary-label-btn lpd-rotary-label-right ${rotaryPosition === "on_hold" ? "is-active" : ""}`}
              title="Show On Hold leads (no answer / 14-day follow-up automation)"
            >
              ON HOLD
            </button>

            {/* Curved gold 3-stop selector scale arc + 3 radial tick marks flanking the circular brass bezel */}
            <svg
              className="lpd-rotary-arc-svg"
              viewBox="0 0 240 205"
              fill="none"
              aria-hidden="true"
            >
              {/* Left curved gold arc between LEADS (-52°) and DECISION (0°) */}
              <path
                d="M 70.5 76.5 A 74 74 0 0 1 108.5 55.2"
                stroke="#e8c27a"
                strokeWidth="2.1"
                strokeLinecap="round"
                opacity="0.92"
              />
              {/* Right curved gold arc between DECISION (0°) and ON HOLD (+52°) */}
              <path
                d="M 131.5 55.2 A 74 74 0 0 1 169.5 76.5"
                stroke="#e8c27a"
                strokeWidth="2.1"
                strokeLinecap="round"
                opacity="0.92"
              />
              {/* Left radial tick mark pointing toward LEADS (-52°) */}
              <line
                x1="54.5"
                y1="77"
                x2="68.5"
                y2="88"
                stroke={rotaryPosition === "leads" ? "#ffe4a0" : "#cfa864"}
                strokeWidth="4.4"
                strokeLinecap="round"
              />
              {/* Top center vertical tick mark pointing toward DECISION (0°) */}
              <line
                x1="120"
                y1="44"
                x2="120"
                y2="62"
                stroke={rotaryPosition === "decision" ? "#ffe4a0" : "#cfa864"}
                strokeWidth="4.4"
                strokeLinecap="round"
              />
              {/* Right radial tick mark pointing toward ON HOLD (+52°) */}
              <line
                x1="185.5"
                y1="77"
                x2="171.5"
                y2="88"
                stroke={rotaryPosition === "on_hold" ? "#ffe4a0" : "#cfa864"}
                strokeWidth="4.4"
                strokeLinecap="round"
              />
            </svg>

            {/* Interactive physical 3-position rotary dial (stationary brass bezel + rotating sculpted pointer knob) */}
            <button
              type="button"
              data-testid="lead-center-mode-rotary-switch"
              aria-label={
                rotaryPosition === "leads"
                  ? "Leads active — click to switch to Decision (offer sent, signing & payment)"
                  : rotaryPosition === "decision"
                    ? "Decision active — click to switch to On Hold (auto-chase)"
                    : "On Hold active — click to switch back to Leads"
              }
              title={
                rotaryPosition === "leads"
                  ? "Leads active — click dial to turn to Decision"
                  : rotaryPosition === "decision"
                    ? "Decision active (offer sent, signing & payment) — click dial to turn to On Hold"
                    : "On Hold active (auto-chase) — click dial to turn back to Leads"
              }
              onClick={handleCycleRotaryPosition}
              onKeyDown={handleRotaryKeyDown}
              className="lpd-rotary-dial-btn"
            >
              <img
                src="/images/lead-center/lead-center-rotary-bezel-4k.png"
                alt=""
                aria-hidden="true"
                draggable={false}
                className="lpd-rotary-bezel-img"
              />
              <img
                src="/images/lead-center/lead-center-rotary-knob-4k.png"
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
              src="/images/lead-center/lead-center-add-btn-4k.png"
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

        {/* Seamless Photographic Steel Patch Over Leftmost 2 Louvers (keeps 4 center vertical lines untouched) */}
        <svg
          className="lpd-louver-mask-left"
          viewBox="612 418 52 114"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <image
            href="/images/lead-center/dispenser-cabinet-12pocket-4k.webp"
            x="0"
            y="0"
            width="1024"
            height="576"
            preserveAspectRatio="none"
          />
        </svg>

        {/* Single Dynamic Chamfered Brass Stage Key Plaque (swaps automatically per rotary stage) */}
        <div
          className="lpd-stage-key-anchor"
          data-testid="lead-center-stage-key"
          role="region"
          aria-label={`${activeStageKey.title} status indicator key`}
        >
          <div className={`lpd-stage-key-plaque ${rotaryStateClass}`}>
            <div className="lpd-stage-key-inner">
              <div className="lpd-stage-key-title">{activeStageKey.title}</div>
              <div className="lpd-stage-key-rule" aria-hidden="true" />
              <div className="lpd-stage-key-rows">
                {activeStageKey.items.map((item) => (
                  <div key={item.id} className="lpd-stage-key-row">
                    <LeadStatusLedIndicator
                      state={item.ledState}
                      idKey={`desk-key-${rotaryPosition}-${item.id}`}
                      size="legend"
                    />
                    <div className="lpd-stage-key-copy">
                      <span className="lpd-stage-key-label">{item.label}</span>
                      {item.sublabel && (
                        <span className="lpd-stage-key-sublabel">{item.sublabel}</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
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

        {/* Mobile LEADS / DECISION / ON HOLD quick selector strip */}
        <div className="lpd-mobile-mode-row" role="group" aria-label="Rack mode selector">
          <button
            type="button"
            onClick={() => onFilterModeChange("active")}
            aria-pressed={rotaryPosition === "leads"}
            className={`lpd-mobile-mode-pill ${rotaryPosition === "leads" ? "is-active" : ""}`}
          >
            LEADS ({counts.active})
          </button>
          <button
            type="button"
            onClick={() => onFilterModeChange("decision")}
            aria-pressed={rotaryPosition === "decision"}
            className={`lpd-mobile-mode-pill ${rotaryPosition === "decision" ? "is-active is-decision" : ""}`}
          >
            DECISION ({counts.decision})
          </button>
          <button
            type="button"
            onClick={() => onFilterModeChange("on_hold")}
            aria-pressed={rotaryPosition === "on_hold"}
            className={`lpd-mobile-mode-pill ${rotaryPosition === "on_hold" ? "is-active is-on-hold" : ""}`}
          >
            ON HOLD ({counts.onHold})
          </button>
        </div>

        {/* Mobile Single Dynamic Stage Key Plaque */}
        <div className="lpd-mobile-stage-key-wrap">
          <div className={`lpd-stage-key-plaque is-mobile ${rotaryStateClass}`}>
            <div className="lpd-stage-key-inner">
              <div className="lpd-stage-key-title">{activeStageKey.title}</div>
              <div className="lpd-stage-key-rule" aria-hidden="true" />
              <div className="lpd-stage-key-rows">
                {activeStageKey.items.map((item) => (
                  <div key={item.id} className="lpd-stage-key-row">
                    <LeadStatusLedIndicator
                      state={item.ledState}
                      idKey={`mob-key-${rotaryPosition}-${item.id}`}
                      size="legend"
                    />
                    <div className="lpd-stage-key-copy">
                      <span className="lpd-stage-key-label">{item.label}</span>
                      {item.sublabel && (
                        <span className="lpd-stage-key-sublabel">{item.sublabel}</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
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
                isOnHoldMode || isOnHoldLead(lead)
                  ? "flashing_red"
                  : isDecisionMode || isDecisionStageLead(lead)
                    ? "steady_yellow"
                    : pass.ledState;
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
