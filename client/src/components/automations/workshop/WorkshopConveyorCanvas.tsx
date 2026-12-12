/**
 * client/src/components/automations/workshop/WorkshopConveyorCanvas.tsx
 *
 * Phase 2 — Assembly Workshop Interactive Conveyor Editor.
 * Renders the single authoritative `WorkshopWorkflowGraph` directly on
 * Waypoint Realism machinery:
 *  - 5 hooded brass task lamps overhead
 *  - 4K navy & brass parcels (`parcel-box.png`), brass diamond + 4K pedestal (`switch-pedestal.png`)
 *  - Circular riveted brushed-brass `+` insertion controls between stations & branch ends
 *  - Restrained cool-blue illuminated selection outline + brass selection pointer underneath
 *  - Blank-workshop guided onboarding ("What should start this automation?")
 *  - Synchronized scroll/pan viewport metrics for the Interactive Mini Map
 */

import React, { useCallback, useEffect, useRef } from "react";
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  GitBranch,
  Plus,
  Sparkles,
  Zap,
} from "lucide-react";
import {
  WORKSHOP_TRIGGER_CATEGORIES,
  type WorkshopBranch,
  type WorkshopInsertionTarget,
  type WorkshopSimulationTraceHook,
  type WorkshopStation,
  type WorkshopValidationIssue,
  type WorkshopWorkflowGraph,
} from "@shared/automationWorkshopGraph";
import {
  BranchingRollerJunction,
  BranchSignPlaque,
  BrassFlowArrow,
  DecisionGateAssembly,
  ParcelIcon,
  ShippingParcel,
  StraightRollerTrack,
} from "../factory-floor/FactoryHardwarePrimitives";

export interface CanvasViewportMetrics {
  scrollLeft: number;
  scrollTop: number;
  clientWidth: number;
  clientHeight: number;
  scrollWidth: number;
  scrollHeight: number;
}

export interface WorkshopConveyorCanvasProps {
  graph: WorkshopWorkflowGraph;
  selectedStationId: string;
  activeInsertionTarget: WorkshopInsertionTarget | null;
  pendingToolboxCategory: string | null;
  issues: WorkshopValidationIssue[];
  zoom: number;
  isExpanded: boolean;
  canEdit: boolean;
  simulationTrace?: WorkshopSimulationTraceHook;
  onSelectStation: (stationId: string) => void;
  onSelectInsertionTarget: (target: WorkshopInsertionTarget) => void;
  onQuickSelectTrigger: (triggerId: string, label: string, icon: WorkshopStation["icon"]) => void;
  onAskCroftyHelp: () => void;
  onViewportMetricsChange: (metrics: CanvasViewportMetrics) => void;
  viewportRef: React.RefObject<HTMLDivElement | null>;
  children?: React.ReactNode; // Optional floating Mini Map overlay inside conveyor bay
}

function InsertionPlusButton({
  target,
  activeTarget,
  primed,
  canEdit,
  onClick,
}: {
  target: WorkshopInsertionTarget;
  activeTarget: WorkshopInsertionTarget | null;
  primed: boolean;
  canEdit: boolean;
  onClick: (t: WorkshopInsertionTarget) => void;
}) {
  if (!canEdit) return null;
  const isTargeted =
    activeTarget !== null &&
    activeTarget.parentBranchId === target.parentBranchId &&
    activeTarget.index === target.index;

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick(target);
      }}
      className={`awp-plus-btn ${isTargeted ? "is-targeted" : primed ? "is-primed" : ""}`}
      title={`Insert step here (${target.branchLabel})`}
      aria-label={`Insert step into ${target.branchLabel} at position ${target.index + 1}`}
      aria-pressed={isTargeted}
      data-insert-branch={target.parentBranchId ?? "main"}
      data-insert-index={target.index}
    >
      <Plus className="w-4 h-4 stroke-[2.75]" aria-hidden="true" />
    </button>
  );
}

function StationValidationBadge({
  issues,
}: {
  issues: WorkshopValidationIssue[];
}) {
  if (!issues.length) return null;
  const hasError = issues.some((i) => i.severity === "error");
  return (
    <span
      className={`awp-node-issue-dot ${hasError ? "is-error" : "is-warning"}`}
      title={issues.map((i) => `${i.title}: ${i.message}`).join(" | ")}
      aria-label={`${issues.length} validation ${hasError ? "error" : "warning"}`}
    >
      !
    </span>
  );
}

// ─── Recursive Horizontal Conveyor Sequence Renderer ─────────────────────────

function ConveyorStationSequence({
  stations,
  parentBranchId,
  branchLabel,
  selectedStationId,
  activeInsertionTarget,
  pendingToolboxCategory,
  issuesByStation,
  canEdit,
  depth,
  onSelectStation,
  onSelectInsertionTarget,
}: {
  stations: WorkshopStation[];
  parentBranchId: string | null;
  branchLabel: string;
  selectedStationId: string;
  activeInsertionTarget: WorkshopInsertionTarget | null;
  pendingToolboxCategory: string | null;
  issuesByStation: Map<string, WorkshopValidationIssue[]>;
  canEdit: boolean;
  depth: number;
  onSelectStation: (stationId: string) => void;
  onSelectInsertionTarget: (target: WorkshopInsertionTarget) => void;
}) {
  return (
    <div className="inline-flex items-center gap-2">
      {stations.map((station, idx) => {
        const isSelected = selectedStationId === station.id;
        const stIssues = issuesByStation.get(station.id) || [];

        if (station.kind === "decision") {
          const branches: WorkshopBranch[] = station.config.branches || [];
          const junctionHeight = Math.max(156, branches.length * 116);

          return (
            <React.Fragment key={station.id}>
              <div className="inline-flex items-center shrink-0">
                {/* Decision Gate Diamond + 4K Switch Pedestal */}
                <button
                  type="button"
                  onClick={() => onSelectStation(station.id)}
                  data-station-id={station.id}
                  data-station-kind="decision"
                  aria-label={`Decision station: ${station.config.question || station.name}`}
                  aria-current={isSelected ? "step" : undefined}
                  className={`awp-station-selectable awp-station-btn bg-transparent border-0 p-0 ${
                    isSelected ? "is-selected" : ""
                  }`}
                >
                  <StationValidationBadge issues={stIssues} />
                  <DecisionGateAssembly question={station.config.question || station.name} />
                  {isSelected && <span className="awp-selection-pointer" aria-hidden="true" />}
                </button>

                {/* Curved S-Bend Steel Roller Junction */}
                {branches.length > 0 && (
                  <BranchingRollerJunction
                    branchCount={branches.length}
                    height={junctionHeight}
                  />
                )}

                {/* Diverging Branch Roller Tracks */}
                <div className="flex flex-col justify-center gap-4">
                  {branches.map((branch) => (
                    <div key={branch.id} className="relative flex flex-col justify-end">
                      <div className="inline-flex items-end gap-2.5 px-2 pb-0.5 relative z-[2]">
                        <div className="flex items-center gap-2 mb-6 shrink-0">
                          <BranchSignPlaque label={branch.label} tone={branch.tone} />
                          {branch.isFallback && (
                            <span className="text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#0c1d38] border border-[#c5a059]/45 text-[#d9c392]">
                              Fallback
                            </span>
                          )}
                          <BrassFlowArrow size={18} />
                        </div>

                        {branch.stations.length === 0 ? (
                          <div className="mb-5 inline-flex items-center gap-2">
                            <InsertionPlusButton
                              target={{
                                parentBranchId: branch.id,
                                branchLabel: `${branch.label} path`,
                                index: 0,
                              }}
                              activeTarget={activeInsertionTarget}
                              primed={Boolean(pendingToolboxCategory)}
                              canEdit={canEdit}
                              onClick={onSelectInsertionTarget}
                            />
                            <span className="text-xs text-[#b5c4da] italic whitespace-nowrap">
                              Add step to {branch.label}
                            </span>
                          </div>
                        ) : (
                          <ConveyorStationSequence
                            stations={branch.stations}
                            parentBranchId={branch.id}
                            branchLabel={`${branch.label} path`}
                            selectedStationId={selectedStationId}
                            activeInsertionTarget={activeInsertionTarget}
                            pendingToolboxCategory={pendingToolboxCategory}
                            issuesByStation={issuesByStation}
                            canEdit={canEdit}
                            depth={depth + 1}
                            onSelectStation={onSelectStation}
                            onSelectInsertionTarget={onSelectInsertionTarget}
                          />
                        )}
                      </div>

                      <div className="-mt-3.5 relative z-[1] min-w-[260px]">
                        <StraightRollerTrack height={19} showLegs={false} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Trailing insertion point after decision (if workflow continues or can append) */}
              {idx < stations.length - 1 ? (
                <div className="inline-flex items-center gap-1.5 mb-2 shrink-0">
                  <InsertionPlusButton
                    target={{
                      parentBranchId,
                      branchLabel,
                      index: idx + 1,
                    }}
                    activeTarget={activeInsertionTarget}
                    primed={Boolean(pendingToolboxCategory)}
                    canEdit={canEdit}
                    onClick={onSelectInsertionTarget}
                  />
                  <BrassFlowArrow size={18} />
                </div>
              ) : null}
            </React.Fragment>
          );
        }

        // Non-decision station (Action, Wait, Approval, Ask Crofty, End)
        return (
          <React.Fragment key={station.id}>
            <div
              className={`relative inline-flex flex-col justify-end shrink-0 ${
                depth === 0 ? "w-[244px]" : ""
              }`}
            >
              <div className="inline-flex items-end justify-center gap-2 relative z-[2]">
                <button
                  type="button"
                  onClick={() => onSelectStation(station.id)}
                  data-station-id={station.id}
                  data-station-kind={station.kind}
                  aria-label={`${station.kind} station: ${station.name}`}
                  aria-current={isSelected ? "step" : undefined}
                  className={`awp-station-selectable awp-station-btn bg-transparent border-0 p-0 ${
                    isSelected ? "is-selected" : ""
                  }`}
                >
                  <StationValidationBadge issues={stIssues} />
                  {station.kind === "end" ? (
                    <div className="awp-end-capsule mb-3 inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-gradient-to-b from-[#173054] to-[#0a1a33] border-2 border-[#c9a359] text-xs font-bold text-[#f6eedb] shadow-[0_8px_16px_rgba(0,4,14,0.85)]">
                      <ParcelIcon icon="stop" className="w-4 h-4 text-[#ebd094]" />
                      <span className="whitespace-nowrap">{station.name}</span>
                    </div>
                  ) : (
                    <ShippingParcel
                      label={station.name}
                      icon={station.icon}
                      technicalDetail={`${station.kind.toUpperCase()}: ${station.name}`}
                      compact={depth > 0}
                    />
                  )}
                  {isSelected && <span className="awp-selection-pointer" aria-hidden="true" />}
                </button>

                {/* Circular brass + button immediately following station */}
                {station.kind !== "end" && (
                  <div className="mb-7 inline-flex items-center gap-1.5 shrink-0">
                    <InsertionPlusButton
                      target={{
                        parentBranchId,
                        branchLabel,
                        index: idx + 1,
                      }}
                      activeTarget={activeInsertionTarget}
                      primed={Boolean(pendingToolboxCategory)}
                      canEdit={canEdit}
                      onClick={onSelectInsertionTarget}
                    />
                    {idx < stations.length - 1 && <BrassFlowArrow size={18} />}
                  </div>
                )}
              </div>

              {/* Roller track segment underneath root linear stations */}
              {depth === 0 && (
                <div className="-mt-3.5 relative z-[1] w-full">
                  <StraightRollerTrack height={22} showLegs />
                </div>
              )}
            </div>
          </React.Fragment>
        );
      })}
    </div>
  );
}

// ─── Main Assembly Conveyor Canvas Component ─────────────────────────────────

export function WorkshopConveyorCanvas({
  graph,
  selectedStationId,
  activeInsertionTarget,
  pendingToolboxCategory,
  issues,
  zoom,
  isExpanded,
  canEdit,
  onSelectStation,
  onSelectInsertionTarget,
  onQuickSelectTrigger,
  onAskCroftyHelp,
  onViewportMetricsChange,
  viewportRef,
  children,
}: WorkshopConveyorCanvasProps) {
  const rafRef = useRef<number | null>(null);

  const issuesByStation = React.useMemo(() => {
    const map = new Map<string, WorkshopValidationIssue[]>();
    for (const iss of issues) {
      const arr = map.get(iss.stationId) || [];
      arr.push(iss);
      map.set(iss.stationId, arr);
    }
    return map;
  }, [issues]);

  const reportMetrics = useCallback(() => {
    const el = viewportRef.current;
    if (!el) return;
    onViewportMetricsChange({
      scrollLeft: el.scrollLeft,
      scrollTop: el.scrollTop,
      clientWidth: el.clientWidth,
      clientHeight: el.clientHeight,
      scrollWidth: el.scrollWidth,
      scrollHeight: el.scrollHeight,
    });
  }, [onViewportMetricsChange, viewportRef]);

  useEffect(() => {
    reportMetrics();
    const el = viewportRef.current;
    if (!el) return;
    const onScroll = () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(reportMetrics);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(reportMetrics) : null;
    ro?.observe(el);
    return () => {
      el.removeEventListener("scroll", onScroll);
      ro?.disconnect();
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [reportMetrics, viewportRef, graph, zoom, isExpanded]);

  const hasTrigger = Boolean((graph.trigger.config.triggerEvent || "").trim());
  const triggerIssues = issuesByStation.get(graph.trigger.id) || [];
  const isTriggerSelected = selectedStationId === graph.trigger.id;

  return (
    <section
      className={`awp-conveyor-bay ${isExpanded ? "is-expanded" : ""}`}
      aria-label="Interactive assembly conveyor"
    >
      {/* 5 Overhead Hooded Brass Industrial Task Lamps (matches reference lighting) */}
      <div className="awp-lamp-bar-5" aria-hidden="true">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="af-lamp-unit">
            <img
              src="/images/automations/factory-floor/task-lamp.png"
              alt=""
              className="af-lamp-img"
              draggable={false}
            />
            <div className="af-lamp-pool" />
          </div>
        ))}
      </div>

      {/* Main Scrollable / Pannable Conveyor Canvas */}
      <div ref={viewportRef} className="awp-canvas-viewport">
        {!hasTrigger ? (
          /* ── SECTION 21: GUIDED BLANK-WORKSHOP ONBOARDING ── */
          <div className="max-w-4xl mx-auto py-2 px-3">
            <div className="rounded-xl bg-[#091933]/92 border border-[#c8a258]/55 p-5 shadow-[0_14px_30px_rgba(0,4,14,0.88)] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#c8a258]/30 pb-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-gradient-to-b from-[#ebd295] to-[#b1883c] text-[#0c1628] flex items-center justify-center shadow-md">
                    <Zap className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="font-serif text-lg font-semibold text-[#f7f0e2]">
                      What should start this automation?
                    </h2>
                    <p className="text-xs text-[#b9c8de]">
                      Pick a plain-language CRM event below to mount your starting station on the conveyor.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onAskCroftyHelp}
                  className="awp-rail-btn"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#ebd094]" />
                  <span>Ask Crofty to help</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {WORKSHOP_TRIGGER_CATEGORIES.map((cat) => (
                  <div
                    key={cat.id}
                    className="rounded-lg bg-[#0d2242]/90 border border-[#c8a258]/35 p-3 space-y-2"
                  >
                    <div className="text-xs font-bold text-[#ecd292]">{cat.category}</div>
                    <div className="space-y-1">
                      {cat.triggers.slice(0, 2).map((tr) => (
                        <button
                          key={tr.id}
                          type="button"
                          onClick={() => onQuickSelectTrigger(tr.id, tr.compactLabel, tr.icon)}
                          className="w-full text-left px-2.5 py-1.5 rounded bg-[#07152c] hover:bg-[#15315c] border border-[#24426e] hover:border-[#d4b064]/70 text-xs text-[#efe7d8] flex items-center justify-between gap-2 cursor-pointer transition-colors"
                        >
                          <span className="truncate">{tr.label}</span>
                          <ChevronRight className="w-3.5 h-3.5 text-[#d4b064] shrink-0" />
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          /* ── LIVE INTERACTIVE CONVEYOR (DESKTOP HORIZONTAL + MOBILE VERTICAL) ── */
          <>
            {/* Desktop Horizontal Industrial Conveyor */}
            <div
              className="hidden md:inline-flex items-center min-w-full justify-center py-2"
              style={{
                transform: zoom !== 1 ? `scale(${zoom})` : undefined,
                transformOrigin: "left center",
              }}
            >
              <div className="inline-flex items-center gap-1.5 px-4">
                {/* 1. Starting Trigger Parcel + Straight Roller Conveyor + First `+` */}
                <div className="relative inline-flex flex-col justify-end shrink-0 w-[264px]">
                  <div className="inline-flex items-end justify-end gap-2.5 pl-2 pr-1.5 relative z-[2]">
                    <button
                      type="button"
                      onClick={() => onSelectStation(graph.trigger.id)}
                      data-station-id={graph.trigger.id}
                      data-station-kind="trigger"
                      aria-label={`Starting trigger: ${graph.trigger.name}`}
                      aria-current={isTriggerSelected ? "step" : undefined}
                      className={`awp-station-selectable awp-station-btn bg-transparent border-0 p-0 ${
                        isTriggerSelected ? "is-selected" : ""
                      }`}
                    >
                      <StationValidationBadge issues={triggerIssues} />
                      <ShippingParcel
                        label={graph.trigger.name}
                        icon={graph.trigger.icon}
                        technicalDetail={`Trigger: ${graph.trigger.config.triggerEvent}`}
                      />
                      {isTriggerSelected && (
                        <span className="awp-selection-pointer" aria-hidden="true" />
                      )}
                    </button>

                    <div className="mb-8 inline-flex items-center gap-2 shrink-0">
                      <InsertionPlusButton
                        target={{
                          parentBranchId: null,
                          branchLabel: "Main line (after trigger)",
                          index: 0,
                        }}
                        activeTarget={activeInsertionTarget}
                        primed={Boolean(pendingToolboxCategory)}
                        canEdit={canEdit}
                        onClick={onSelectInsertionTarget}
                      />
                      {graph.stations.length > 0 && <BrassFlowArrow size={20} />}
                    </div>
                  </div>

                  <div className="-mt-3.5 relative z-[1] w-full">
                    <StraightRollerTrack height={22} showLegs />
                  </div>
                </div>

                {/* 2. Guided prompt when trigger is selected but no stations exist yet */}
                {graph.stations.length === 0 ? (
                  <div className="ml-2 px-4 py-3 rounded-lg bg-[#0a1c38]/90 border border-[#d4b064]/55 shadow-lg max-w-xs space-y-1">
                    <div className="text-sm font-serif font-semibold text-[#f6ebd3]">
                      What should happen next?
                    </div>
                    <p className="text-xs text-[#b8c8df]">
                      Click the brass <strong>+</strong> button or pick a station from{" "}
                      <strong>Add a step</strong> below to build your production line.
                    </p>
                  </div>
                ) : (
                  <ConveyorStationSequence
                    stations={graph.stations}
                    parentBranchId={null}
                    branchLabel="Main line"
                    selectedStationId={selectedStationId}
                    activeInsertionTarget={activeInsertionTarget}
                    pendingToolboxCategory={pendingToolboxCategory}
                    issuesByStation={issuesByStation}
                    canEdit={canEdit}
                    depth={0}
                    onSelectStation={onSelectStation}
                    onSelectInsertionTarget={onSelectInsertionTarget}
                  />
                )}
              </div>
            </div>

            {/* Mobile / Narrow-Screen Readable Vertical Sequence (Section 25, zero page overflow) */}
            <div className="flex md:hidden flex-col items-stretch gap-3 px-1 py-1">
              <div className="flex flex-col items-center gap-2">
                <button
                  type="button"
                  onClick={() => onSelectStation(graph.trigger.id)}
                  data-station-id={graph.trigger.id}
                  className={`awp-station-selectable bg-transparent border-0 p-0 ${
                    isTriggerSelected ? "is-selected" : ""
                  }`}
                >
                  <StationValidationBadge issues={triggerIssues} />
                  <ShippingParcel label={graph.trigger.name} icon={graph.trigger.icon} compact />
                </button>
                <div className="flex items-center gap-2">
                  <ChevronDown className="w-4 h-4 text-[#d4b064]" />
                  <InsertionPlusButton
                    target={{ parentBranchId: null, branchLabel: "Main line", index: 0 }}
                    activeTarget={activeInsertionTarget}
                    primed={Boolean(pendingToolboxCategory)}
                    canEdit={canEdit}
                    onClick={onSelectInsertionTarget}
                  />
                </div>
              </div>

              {graph.stations.map((st, idx) => (
                <MobileStationCard
                  key={st.id}
                  station={st}
                  index={idx}
                  parentBranchId={null}
                  branchLabel="Main line"
                  selectedStationId={selectedStationId}
                  activeInsertionTarget={activeInsertionTarget}
                  pendingToolboxCategory={pendingToolboxCategory}
                  issuesByStation={issuesByStation}
                  canEdit={canEdit}
                  onSelectStation={onSelectStation}
                  onSelectInsertionTarget={onSelectInsertionTarget}
                />
              ))}
            </div>
          </>
        )}
      </div>

      {/* Floating Mini Map Instrument Slot */}
      {children}
    </section>
  );
}

function MobileStationCard({
  station,
  index,
  parentBranchId,
  branchLabel,
  selectedStationId,
  activeInsertionTarget,
  pendingToolboxCategory,
  issuesByStation,
  canEdit,
  onSelectStation,
  onSelectInsertionTarget,
}: {
  station: WorkshopStation;
  index: number;
  parentBranchId: string | null;
  branchLabel: string;
  selectedStationId: string;
  activeInsertionTarget: WorkshopInsertionTarget | null;
  pendingToolboxCategory: string | null;
  issuesByStation: Map<string, WorkshopValidationIssue[]>;
  canEdit: boolean;
  onSelectStation: (id: string) => void;
  onSelectInsertionTarget: (target: WorkshopInsertionTarget) => void;
}) {
  const isSelected = selectedStationId === station.id;
  const stIssues = issuesByStation.get(station.id) || [];

  if (station.kind === "decision") {
    return (
      <div className="rounded-lg bg-[#08172f]/90 border border-[#c8a258]/45 p-3 space-y-3">
        <div className="flex flex-col items-center">
          <button
            type="button"
            onClick={() => onSelectStation(station.id)}
            className={`awp-station-selectable bg-transparent border-0 p-0 ${
              isSelected ? "is-selected" : ""
            }`}
          >
            <StationValidationBadge issues={stIssues} />
            <DecisionGateAssembly question={station.config.question || station.name} />
          </button>
        </div>

        <div className="space-y-2.5 pl-2 border-l-2 border-[#c8a258]/50">
          {(station.config.branches || []).map((br) => (
            <div
              key={br.id}
              className="rounded-md bg-[#0c1f3c]/90 border border-[#24406b] p-2.5 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <BranchSignPlaque label={br.label} tone={br.tone} />
                <InsertionPlusButton
                  target={{
                    parentBranchId: br.id,
                    branchLabel: `${br.label} path`,
                    index: br.stations.length,
                  }}
                  activeTarget={activeInsertionTarget}
                  primed={Boolean(pendingToolboxCategory)}
                  canEdit={canEdit}
                  onClick={onSelectInsertionTarget}
                />
              </div>
              <div className="space-y-2">
                {br.stations.map((child, cIdx) => (
                  <MobileStationCard
                    key={child.id}
                    station={child}
                    index={cIdx}
                    parentBranchId={br.id}
                    branchLabel={`${br.label} path`}
                    selectedStationId={selectedStationId}
                    activeInsertionTarget={activeInsertionTarget}
                    pendingToolboxCategory={pendingToolboxCategory}
                    issuesByStation={issuesByStation}
                    canEdit={canEdit}
                    onSelectStation={onSelectStation}
                    onSelectInsertionTarget={onSelectInsertionTarget}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-1.5">
      <button
        type="button"
        onClick={() => onSelectStation(station.id)}
        className={`w-full rounded-lg px-3 py-2.5 flex items-center justify-between gap-2 text-left border cursor-pointer ${
          isSelected
            ? "bg-[#15315c] border-[#7ce8ff] shadow-[0_0_12px_rgba(82,214,255,0.4)]"
            : "bg-[#0b1d38] border-[#c8a258]/45"
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <ParcelIcon icon={station.icon} className="w-4 h-4 text-[#ebd094] shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-bold text-[#f6efe0] truncate">{station.name}</div>
            <div className="text-[10px] uppercase tracking-wider text-[#9db3cf]">
              {station.kind}
            </div>
          </div>
        </div>
        {stIssues.length > 0 && (
          <AlertTriangle className="w-4 h-4 text-[#f5b942] shrink-0" />
        )}
      </button>
      {station.kind !== "end" && (
        <div className="flex items-center gap-2">
          <ChevronDown className="w-3.5 h-3.5 text-[#d4b064]" />
          <InsertionPlusButton
            target={{ parentBranchId, branchLabel, index: index + 1 }}
            activeTarget={activeInsertionTarget}
            primed={Boolean(pendingToolboxCategory)}
            canEdit={canEdit}
            onClick={onSelectInsertionTarget}
          />
        </div>
      )}
    </div>
  );
}
