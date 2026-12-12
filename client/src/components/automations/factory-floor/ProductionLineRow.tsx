/**
 * client/src/components/automations/factory-floor/ProductionLineRow.tsx
 *
 * Renders one physical Automation Factory production line:
 *  - Left:  Automation Identification Plate (jeweled pilot light, serif title,
 *           readable status pill, real last-run timestamp, Show/Hide paths, menu)
 *  - Center: Compact 3-parcel conveyor OR in-place Expanded Decision-Path conveyor
 *           (mechanical brass switching gate, diverging S-curve steel rollers,
 *           YES green / NO blue / multi-outcome signs, nested unfolding,
 *           branch-specific maintenance flags & hanging ivory repair tickets)
 *  - Right: Operational Controls Plate (Open workshop + View activity >)
 */

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Archive,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Copy,
  GitBranch,
  Layers,
  MoreHorizontal,
  Pause,
  Pencil,
  Play,
  RotateCcw,
  Trash2,
  Wrench,
} from "lucide-react";
import {
  buildAutomationFloorGraph,
  formatLastRunLabel,
  type AutomationMaintenanceIssue,
  type FactoryFloorAutomationSummary,
  type FloorDecisionBranch,
  type FloorDecisionNode,
  type FloorExpandedItem,
  type FloorParcelNode,
} from "@shared/automationFactoryGraph";
import {
  BranchingRollerJunction,
  BranchSignPlaque,
  BrassFlowArrow,
  CornerRivets,
  DecisionGateAssembly,
  HangingMaintenanceTicket,
  JeweledPilotLight,
  MaintenanceFlag,
  ShippingParcel,
  StraightRollerTrack,
} from "./FactoryHardwarePrimitives";

export interface ProductionLineRowProps {
  automation: FactoryFloorAutomationSummary;
  isExpanded: boolean;
  canEdit: boolean;
  onToggleExpand: (id: number) => void;
  onOpenWorkshop: (automation: FactoryFloorAutomationSummary, focusStepIndex?: number) => void;
  onViewActivity: (automation: FactoryFloorAutomationSummary) => void;
  onRepairIssue: (
    automation: FactoryFloorAutomationSummary,
    issue: AutomationMaintenanceIssue
  ) => void;
  onTogglePauseResume: (automation: FactoryFloorAutomationSummary) => void;
  onRequestRename: (automation: FactoryFloorAutomationSummary) => void;
  onDuplicate: (automation: FactoryFloorAutomationSummary) => void;
  onArchiveToggle: (automation: FactoryFloorAutomationSummary) => void;
  onSaveAsTemplate: (automation: FactoryFloorAutomationSummary) => void;
  onRequestDelete: (automation: FactoryFloorAutomationSummary) => void;
}

// ─── Recursive Nested Branch Track Renderer ──────────────────────────────────

function BranchTrackContent({
  branch,
  depth,
  onRepairIssue,
  onOpenWorkshop,
}: {
  branch: FloorDecisionBranch;
  depth: number;
  onRepairIssue: (issue: AutomationMaintenanceIssue) => void;
  onOpenWorkshop: (stepIndex?: number) => void;
}) {
  const [unfoldedNestedIds, setUnfoldedNestedIds] = useState<Record<string, boolean>>({});

  const parcels = branch.items.filter((i): i is FloorParcelNode => i.kind !== "decision");
  const nestedDecisions = branch.items.filter((i): i is FloorDecisionNode => i.kind === "decision");

  return (
    <div className="flex flex-col min-w-0 w-full">
      {/* Main horizontal track for this branch */}
      <div className="relative flex flex-col justify-end min-w-0">
        <div className="flex flex-wrap md:flex-nowrap items-end gap-2.5 px-2 pb-0.5 relative z-[2] min-w-0">
          <div className="flex items-center gap-2 mb-6 shrink-0">
            <BranchSignPlaque label={branch.label} tone={branch.tone} />
            {branch.isFallback && (
              <span className="text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#0c1d38] border border-[#c5a059]/45 text-[#d9c392]">
                Fallback
              </span>
            )}
            <BrassFlowArrow size={18} />
          </div>

          {parcels.map((parcel, pIdx) => {
            const parcelIssue = parcel.issues[0];
            return (
              <React.Fragment key={parcel.id}>
                {parcel.kind === "end" || parcel.kind === "stop" || parcel.kind === "rejoin" ? (
                  <div
                    className="mb-5 inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-[#0a1a34]/95 border border-[#c5a059]/45 text-xs font-semibold text-[#e6dfd0] shadow-md shrink-0"
                    title={parcel.technicalDetail}
                  >
                    <span className="w-2 h-2 rounded-full bg-[#c8a258]" aria-hidden="true" />
                    <span>{parcel.label}</span>
                  </div>
                ) : (
                  <ShippingParcel
                    label={parcel.label}
                    icon={parcel.icon}
                    technicalDetail={parcel.technicalDetail}
                    compact
                    flagIssue={parcelIssue}
                    flagPosition="right"
                  />
                )}
                {pIdx < parcels.length - 1 && (
                  <div className="mb-7 shrink-0">
                    <BrassFlowArrow size={16} />
                  </div>
                )}
              </React.Fragment>
            );
          })}

          {nestedDecisions.map((nested) => {
            const isOpen = Boolean(unfoldedNestedIds[nested.id]);
            return (
              <React.Fragment key={nested.id}>
                <div className="mb-7 shrink-0">
                  <BrassFlowArrow size={16} />
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setUnfoldedNestedIds((prev) => ({ ...prev, [nested.id]: !prev[nested.id] }))
                  }
                  className="mb-5 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#172d50] hover:bg-[#1e3963] border border-[#d6b36a]/70 text-xs font-semibold text-[#f6e8c3] cursor-pointer shadow-md shrink-0"
                  aria-expanded={isOpen}
                >
                  <GitBranch className="w-3.5 h-3.5 text-[#e4c37b]" aria-hidden="true" />
                  <span>{nested.question}</span>
                  {isOpen ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              </React.Fragment>
            );
          })}
        </div>

        {/* Continuous steel roller bed directly beneath this branch */}
        <div className="-mt-3.5 relative z-[1]">
          <StraightRollerTrack height={19} showLegs={false} />
        </div>
      </div>

      {/* Branch-specific hanging maintenance ticket directly beneath ONLY this affected branch */}
      {branch.issues.length > 0 && (
        <div className="flex justify-start pl-3 mb-1">
          <HangingMaintenanceTicket
            issues={branch.issues}
            compact
            onAction={onRepairIssue}
          />
        </div>
      )}

      {/* Progressively unfolded nested decision branches (supports deep nesting cleanly) */}
      {nestedDecisions.map((nested) => {
        if (!unfoldedNestedIds[nested.id]) return null;
        if (depth >= 3) {
          return (
            <div
              key={`${nested.id}-deep`}
              className="mt-2 ml-4 p-2.5 rounded-lg bg-[#08172f]/90 border border-[#c5a059]/45 flex items-center justify-between gap-3 text-xs text-[#dfd6c3]"
            >
              <span>Deeply nested decision: &ldquo;{nested.question}&rdquo;</span>
              <button
                type="button"
                onClick={() => onOpenWorkshop(nested.stepIndex)}
                className="af-brass-btn text-xs px-2.5 py-1"
              >
                Inspect in workshop
              </button>
            </div>
          );
        }
        return (
          <div
            key={`${nested.id}-unfolded`}
            className="mt-2 ml-4 pl-3 border-l-2 border-[#c8a258]/55 space-y-2.5"
          >
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#e2c482] flex items-center gap-1.5">
              <GitBranch className="w-3.5 h-3.5" />
              <span>Nested condition: {nested.question}</span>
            </div>
            {nested.branches.map((subBranch) => (
              <BranchTrackContent
                key={subBranch.id}
                branch={subBranch}
                depth={depth + 1}
                onRepairIssue={onRepairIssue}
                onOpenWorkshop={onOpenWorkshop}
              />
            ))}
          </div>
        );
      })}
    </div>
  );
}

// ─── Main Production Line Component ──────────────────────────────────────────

export function ProductionLineRow({
  automation,
  isExpanded,
  canEdit,
  onToggleExpand,
  onOpenWorkshop,
  onViewActivity,
  onRepairIssue,
  onTogglePauseResume,
  onRequestRename,
  onDuplicate,
  onArchiveToggle,
  onSaveAsTemplate,
  onRequestDelete,
}: ProductionLineRowProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  const graph = useMemo(
    () => buildAutomationFloorGraph(automation, automation.issues),
    [automation]
  );

  const lastRunText = useMemo(
    () => formatLastRunLabel(automation.lastRunAt),
    [automation.lastRunAt]
  );

  const firstDecisionIndex = graph.expanded.findIndex((it) => it.kind === "decision");
  const primaryDecision: FloorDecisionNode | null =
    firstDecisionIndex >= 0
      ? (graph.expanded[firstDecisionIndex] as FloorDecisionNode)
      : null;
  const leadingItemsBeforeDecision: FloorParcelNode[] =
    firstDecisionIndex > 0
      ? graph.expanded
          .slice(0, firstDecisionIndex)
          .filter((i): i is FloorParcelNode => i.kind !== "decision")
      : [];
  const trailingItemsAfterDecision: FloorExpandedItem[] =
    firstDecisionIndex >= 0 ? graph.expanded.slice(firstDecisionIndex + 1) : [];

  // Issues NOT attached to any specific branch (workflow-level issues like invalid trigger or failed run)
  const branchOwnedIssueIds = useMemo(() => {
    const ids = new Set<string>();
    if (primaryDecision) {
      for (const br of primaryDecision.branches) {
        for (const iss of br.issues) ids.add(iss.id);
      }
    }
    return ids;
  }, [primaryDecision]);

  const topLevelExpandedIssues = automation.issues.filter(
    (iss) => !branchOwnedIssueIds.has(iss.id)
  );

  // Screen-reader plain-language sequence summary
  const screenReaderSummary = useMemo(() => {
    const parts = graph.compact.parcels.map((p) => p.label).join(", then ");
    const issueNote =
      automation.issues.length > 0
        ? ` Issues needing attention: ${automation.issues.map((i) => i.title).join("; ")}.`
        : " Operational.";
    return `${automation.name}. Status: ${automation.statusLabel}. ${lastRunText}. Flow: ${parts}.${issueNote}`;
  }, [automation, graph.compact.parcels, lastRunText]);

  const panelId = `af-line-expanded-${automation.id}`;

  return (
    <article
      className="af-line-wrapper"
      aria-label={`Automation production line: ${automation.name}`}
      data-automation-id={automation.id}
      data-expanded={isExpanded ? "true" : "false"}
    >
      <span className="sr-only">{screenReaderSummary}</span>

      <div className="af-line-grid">
        {/* ═══ LEFT — AUTOMATION IDENTIFICATION PLATE (~25%) ═══ */}
        <div className="af-metal-plate af-id-plate">
          <CornerRivets />

          {/* Jeweled Pilot Light Column */}
          <div className="af-pilot-well">
            <JeweledPilotLight
              color={automation.pilotLight}
              size={36}
              title={`${automation.statusLabel} (${automation.healthState.replace(/_/g, " ")})`}
            />
          </div>

          {/* Identification Metadata & Controls */}
          <div className="flex-1 min-w-0 flex flex-col justify-center gap-2.5 text-left py-0.5">
            {/* Restrained Management Menu pinned top-right so expanded content stays tightly grouped */}
            <div className="absolute top-2.5 right-2.5 z-20" ref={menuRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((o) => !o)}
                aria-label={`Manage ${automation.name}`}
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                className="w-7 h-7 rounded-md flex items-center justify-center text-[#b7c4d8] hover:text-[#fff5da] hover:bg-[#19355c]/80 border border-transparent hover:border-[#c8a258]/40 cursor-pointer transition-colors"
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 top-8 z-40 w-48 rounded-lg bg-[#091830] border border-[#c8a258]/60 shadow-[0_14px_30px_rgba(0,4,14,0.92)] py-1.5 text-xs text-[#ece5d5]"
                >
                  {canEdit && automation.configState !== "archived" && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        onTogglePauseResume(automation);
                      }}
                      className="w-full px-3.5 py-2 text-left hover:bg-[#163058] flex items-center gap-2 cursor-pointer"
                    >
                      {automation.isActive ? (
                        <>
                          <Pause className="w-3.5 h-3.5 text-[#e4c37b]" />
                          <span>Pause automation</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-3.5 h-3.5 text-[#4ade80]" />
                          <span>
                            {automation.configState === "draft"
                              ? "Enable automation"
                              : "Resume automation"}
                          </span>
                        </>
                      )}
                    </button>
                  )}

                  {canEdit && (
                    <>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuOpen(false);
                          onRequestRename(automation);
                        }}
                        className="w-full px-3.5 py-2 text-left hover:bg-[#163058] flex items-center gap-2 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5 text-[#d6b36a]" />
                        <span>Rename</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuOpen(false);
                          onDuplicate(automation);
                        }}
                        className="w-full px-3.5 py-2 text-left hover:bg-[#163058] flex items-center gap-2 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5 text-[#93c5fd]" />
                        <span>Duplicate as draft</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuOpen(false);
                          onSaveAsTemplate(automation);
                        }}
                        className="w-full px-3.5 py-2 text-left hover:bg-[#163058] flex items-center gap-2 cursor-pointer"
                      >
                        <Layers className="w-3.5 h-3.5 text-[#d6b36a]" />
                        <span>Save as template</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuOpen(false);
                          onArchiveToggle(automation);
                        }}
                        className="w-full px-3.5 py-2 text-left hover:bg-[#163058] flex items-center gap-2 cursor-pointer"
                      >
                        {automation.configState === "archived" ? (
                          <>
                            <RotateCcw className="w-3.5 h-3.5 text-[#93c5fd]" />
                            <span>Restore from archive</span>
                          </>
                        ) : (
                          <>
                            <Archive className="w-3.5 h-3.5 text-[#c7d3e3]" />
                            <span>Archive</span>
                          </>
                        )}
                      </button>
                      <div className="my-1 border-t border-[#1e3558]" />
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuOpen(false);
                          onRequestDelete(automation);
                        }}
                        className="w-full px-3.5 py-2 text-left text-rose-300 hover:bg-rose-950/55 flex items-center gap-2 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                        <span>Delete</span>
                      </button>
                    </>
                  )}

                  {!canEdit && (
                    <div className="px-3.5 py-2 text-[11px] text-[#9fb2cc]">
                      View-only permission · Contact an administrator to modify this line.
                    </div>
                  )}
                </div>
              )}
            </div>

            <h3 className="af-automation-name break-words pr-6">{automation.name}</h3>

            {/* Readable Status Pill + Actual Last Run Timestamp */}
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`af-status-pill tone-${automation.pilotLight}`}>
                  {automation.statusLabel}
                </span>
                {automation.issues.length > 1 && (
                  <span className="text-[11px] font-semibold text-[#f1cb77]">
                    {automation.issues.length} issues
                  </span>
                )}
              </div>
              <p className="text-[0.8rem] text-[#c2cde0] font-normal leading-snug">
                {lastRunText}
              </p>
            </div>

            {/* Expand / Collapse Control (shown whenever branches or hidden steps exist) */}
            {graph.compact.hasExpandableContent && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => onToggleExpand(automation.id)}
                  aria-expanded={isExpanded}
                  aria-controls={panelId}
                  className="inline-flex items-center gap-1.5 text-[0.82rem] font-semibold text-[#efe6d2] hover:text-[#f7dc9b] cursor-pointer transition-colors"
                >
                  <span>{isExpanded ? "Hide paths" : "Show all paths"}</span>
                  {isExpanded ? (
                    <ChevronUp className="w-3.5 h-3.5 text-[#d8b76e]" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5 text-[#d8b76e]" />
                  )}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* ═══ CENTER — PHYSICAL WORKFLOW CONVEYOR (~59%) ═══ */}
        <div className="af-conveyor-zone" id={panelId}>
          {!isExpanded ? (
            /* ── COMPACT VIEW (Matches IMAGE 2) ── */
            <div className="af-expand-shell flex flex-col justify-center w-full">
              {/* Desktop Horizontal Straight Roller Conveyor */}
              <div className="hidden md:flex flex-col w-full">
                <div className="flex items-end justify-center gap-2.5 lg:gap-3.5 px-3 relative z-[2]">
                  {/* Prominent physical Maintenance Flag on left entry if workflow has verified issue */}
                  {automation.issues.length > 0 && (
                    <div className="mb-1 shrink-0">
                      <MaintenanceFlag
                        severity={
                          automation.issues.some((i) => i.severity === "critical")
                            ? "critical"
                            : "warning"
                        }
                        title={`${automation.issues[0].title}: ${automation.issues[0].impact}`}
                        position="left"
                      />
                    </div>
                  )}

                  {graph.compact.parcels.map((parcel, pIdx) => (
                    <React.Fragment key={parcel.id}>
                      <ShippingParcel
                        label={parcel.label}
                        icon={parcel.icon}
                        technicalDetail={parcel.technicalDetail}
                        muted={
                          automation.configState === "paused" ||
                          automation.configState === "archived"
                        }
                      />
                      {pIdx < graph.compact.parcels.length - 1 && (
                        <div className="mb-9">
                          <BrassFlowArrow size={22} />
                        </div>
                      )}
                    </React.Fragment>
                  ))}

                  {/* Hidden steps / alternate paths indicator (never silently omit!) */}
                  {graph.compact.expandSummaryLabel && (
                    <button
                      type="button"
                      onClick={() => onToggleExpand(automation.id)}
                      className="mb-7 ml-1 px-2.5 py-1 rounded-md bg-[#0a1b36]/95 hover:bg-[#142c52] border border-[#c8a258]/60 text-[11px] font-semibold text-[#f1da9e] whitespace-nowrap cursor-pointer shadow-md transition-colors"
                      title="Expand production line to inspect all steps and decision paths"
                    >
                      {graph.compact.expandSummaryLabel}
                    </button>
                  )}
                </div>

                {/* Full-span Brushed Steel Roller Conveyor directly beneath parcels */}
                <div className="-mt-4 relative z-[1]">
                  <StraightRollerTrack height={24} showLegs={automation.issues.length === 0} />
                </div>

                {/* Hanging Ivory Maintenance Ticket suspended directly beneath roller track */}
                {automation.issues.length > 0 && (
                  <div className="flex justify-center px-3">
                    <HangingMaintenanceTicket
                      issues={automation.issues}
                      onAction={(iss) => onRepairIssue(automation, iss)}
                    />
                  </div>
                )}
              </div>

              {/* Mobile / Narrow-Screen Vertical Sequence */}
              <div className="flex md:hidden flex-col items-stretch gap-2 px-2 py-2 bg-[#071429]/80 border border-[#c8a258]/35 rounded-lg">
                <div className="flex flex-col items-center gap-2">
                  {graph.compact.parcels.map((parcel, pIdx) => (
                    <React.Fragment key={parcel.id}>
                      <ShippingParcel
                        label={parcel.label}
                        icon={parcel.icon}
                        technicalDetail={parcel.technicalDetail}
                        compact
                        flagIssue={pIdx === 0 ? automation.issues[0] : undefined}
                        flagPosition="right"
                      />
                      {pIdx < graph.compact.parcels.length - 1 && (
                        <ChevronDown className="w-4 h-4 text-[#d6b36a]" aria-hidden="true" />
                      )}
                    </React.Fragment>
                  ))}
                  {graph.compact.expandSummaryLabel && (
                    <button
                      type="button"
                      onClick={() => onToggleExpand(automation.id)}
                      className="px-3 py-1 rounded bg-[#102546] border border-[#c8a258]/55 text-xs font-semibold text-[#f1da9e]"
                    >
                      {graph.compact.expandSummaryLabel} · Show all paths
                    </button>
                  )}
                </div>
                {automation.issues.length > 0 && (
                  <div className="flex justify-center">
                    <HangingMaintenanceTicket
                      issues={automation.issues}
                      compact
                      onAction={(iss) => onRepairIssue(automation, iss)}
                    />
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* ── EXPANDED DECISION-PATH VIEW (Matches IMAGE 1) ── */
            <div className="af-expand-shell flex flex-col justify-center w-full py-2">
              {primaryDecision ? (
                <>
                  {/* Desktop Horizontal Mechanical Switching Gate & Diverging Roller Tracks */}
                  <div className="hidden md:flex flex-col w-full gap-3">
                    <div className="flex items-center w-full min-w-0">
                      {/* 1. Incoming Straight Conveyor + Trigger/Leading Parcel (explicit compact width so outgoing tracks stay single-row) */}
                      <div
                        className={`flex flex-col justify-end shrink-0 relative ${
                          leadingItemsBeforeDecision.length > 1
                            ? "w-[360px]"
                            : "w-[214px]"
                        }`}
                      >
                        <div className="flex items-end justify-end gap-2 pl-2 pr-1.5 relative z-[2]">
                          {leadingItemsBeforeDecision.slice(0, 2).map((item, idx) => (
                            <React.Fragment key={item.id}>
                              <ShippingParcel
                                label={item.label}
                                icon={item.icon}
                                technicalDetail={item.technicalDetail}
                                compact
                                flagIssue={item.issues[0]}
                                flagPosition="left"
                              />
                              {idx < Math.min(leadingItemsBeforeDecision.length, 2) - 1 && (
                                <div className="mb-8 shrink-0">
                                  <BrassFlowArrow size={18} />
                                </div>
                              )}
                            </React.Fragment>
                          ))}
                          <div className="mb-8 shrink-0">
                            <BrassFlowArrow size={20} />
                          </div>
                        </div>
                        <div className="-mt-3.5 relative z-[1] w-full overflow-hidden">
                          <StraightRollerTrack height={22} showLegs />
                        </div>
                      </div>

                      {/* 2. Raised Brushed-Brass Diamond + 4K Machined Switching Pedestal */}
                      <DecisionGateAssembly question={primaryDecision.question} />

                      {/* 3. Precision S-Curve Steel Roller Junction (2..N Tracks) */}
                      <BranchingRollerJunction
                        branchCount={primaryDecision.branches.length}
                        height={primaryDecision.branches.length * 116}
                      />

                      {/* 4. Diverging Outgoing Branch Conveyors (YES / NO / Multi-Outcome) */}
                      <div className="flex-1 min-w-0 flex flex-col justify-center gap-3.5 pr-1">
                        {primaryDecision.branches.map((branch) => (
                          <BranchTrackContent
                            key={branch.id}
                            branch={branch}
                            depth={0}
                            onRepairIssue={(iss) => onRepairIssue(automation, iss)}
                            onOpenWorkshop={(stepIdx) => onOpenWorkshop(automation, stepIdx)}
                          />
                        ))}
                      </div>
                    </div>

                    {/* Trailing steps after decision (if workflow rejoins or continues) */}
                    {trailingItemsAfterDecision.length > 0 && (
                      <div className="px-4 pt-2 border-t border-[#c8a258]/25 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#d6ccb7]">
                          <span className="uppercase tracking-wider font-semibold text-[10px] text-[#dfbe77]">
                            Continues with:
                          </span>
                          {trailingItemsAfterDecision.slice(0, 3).map((it) => (
                            <span
                              key={it.id}
                              className="px-2.5 py-1 rounded bg-[#0c1f3d] border border-[#c8a258]/40 text-[#efe8d8] font-medium"
                            >
                              {it.kind === "decision" ? `Decision: ${it.question}` : it.label}
                            </span>
                          ))}
                          {trailingItemsAfterDecision.length > 3 && (
                            <span className="text-[#b8c6db]">
                              + {trailingItemsAfterDecision.length - 3} more
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => onOpenWorkshop(automation)}
                          className="text-xs font-semibold text-[#e8ca85] hover:underline cursor-pointer"
                        >
                          View full sequence in workshop →
                        </button>
                      </div>
                    )}

                    {/* Workflow-level issues not owned by a specific branch */}
                    {topLevelExpandedIssues.length > 0 && (
                      <div className="flex justify-center px-3">
                        <HangingMaintenanceTicket
                          issues={topLevelExpandedIssues}
                          onAction={(iss) => onRepairIssue(automation, iss)}
                        />
                      </div>
                    )}
                  </div>

                  {/* Mobile / Narrow-Screen Expanded Vertical Branch Tree */}
                  <div className="flex md:hidden flex-col gap-3 px-2 py-2.5 bg-[#071429]/85 border border-[#c8a258]/45 rounded-lg">
                    <div className="flex flex-col items-center gap-2">
                      {leadingItemsBeforeDecision.map((item) => (
                        <ShippingParcel
                          key={item.id}
                          label={item.label}
                          icon={item.icon}
                          technicalDetail={item.technicalDetail}
                          compact
                        />
                      ))}
                      <ChevronDown className="w-4 h-4 text-[#d6b36a]" aria-hidden="true" />
                      <DecisionGateAssembly question={primaryDecision.question} />
                    </div>

                    <div className="space-y-3 pl-2 border-l-2 border-[#c8a258]/50">
                      {primaryDecision.branches.map((branch) => (
                        <div
                          key={branch.id}
                          className="bg-[#0b1d38]/85 border border-[#223b63] rounded-lg p-2.5 space-y-2"
                        >
                          <BranchTrackContent
                            branch={branch}
                            depth={0}
                            onRepairIssue={(iss) => onRepairIssue(automation, iss)}
                            onOpenWorkshop={(stepIdx) => onOpenWorkshop(automation, stepIdx)}
                          />
                        </div>
                      ))}
                    </div>

                    {topLevelExpandedIssues.length > 0 && (
                      <div className="flex justify-center">
                        <HangingMaintenanceTicket
                          issues={topLevelExpandedIssues}
                          compact
                          onAction={(iss) => onRepairIssue(automation, iss)}
                        />
                      </div>
                    )}
                  </div>
                </>
              ) : (
                /* ── EXPANDED LONG LINEAR WORKFLOW (All Waits & Steps Unfolded, No Invented Gate) ── */
                <div className="flex flex-col gap-3 px-3">
                  <div className="flex flex-wrap items-end justify-start gap-2.5 relative z-[2]">
                    {graph.expanded
                      .filter((it): it is FloorParcelNode => it.kind !== "decision")
                      .map((parcel, idx, arr) => (
                        <React.Fragment key={parcel.id}>
                          <ShippingParcel
                            label={parcel.label}
                            icon={parcel.icon}
                            technicalDetail={parcel.technicalDetail}
                            compact
                            flagIssue={parcel.issues[0]}
                            flagPosition="right"
                          />
                          {idx < arr.length - 1 && (
                            <div className="mb-8">
                              <BrassFlowArrow size={18} />
                            </div>
                          )}
                        </React.Fragment>
                      ))}
                  </div>
                  <div className="-mt-4 relative z-[1]">
                    <StraightRollerTrack height={22} showLegs />
                  </div>
                  {automation.issues.length > 0 && (
                    <div className="flex justify-center">
                      <HangingMaintenanceTicket
                        issues={automation.issues}
                        onAction={(iss) => onRepairIssue(automation, iss)}
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* ═══ RIGHT — OPERATIONAL CONTROLS PLATE (~16%) ═══ */}
        <div className="af-metal-plate af-controls-plate">
          <CornerRivets />

          <button
            type="button"
            onClick={() => onOpenWorkshop(automation)}
            className="af-brass-btn w-full py-2.5 px-3.5 text-[0.84rem]"
          >
            <CornerRivets small />
            <Wrench className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Open workshop</span>
          </button>

          <button
            type="button"
            onClick={() => onViewActivity(automation)}
            className="inline-flex items-center gap-1 text-[0.84rem] font-medium text-[#efe7d4] hover:text-[#f7dc9b] pb-0.5 border-b border-[#efe7d4]/35 hover:border-[#f7dc9b]/75 cursor-pointer transition-colors"
          >
            <span>View activity</span>
            <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Structural shelf beam separating production lines */}
      <div className="af-line-shelf-beam" aria-hidden="true" />
    </article>
  );
}
