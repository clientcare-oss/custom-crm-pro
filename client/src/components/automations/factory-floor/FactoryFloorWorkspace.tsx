/**
 * client/src/components/automations/factory-floor/FactoryFloorWorkspace.tsx
 *
 * Phase 1 — Automation Factory Floor shell & interactive management experience.
 *
 * Renders:
 *  - Header ("Automation Factory" + "+ Build an automation")
 *  - Primary Navigation Rail (Factory Floor | Assembly Workshop | Activity & Diagnostics | Templates | Settings & Safeguards)
 *  - Operational Filter Instrument (All | Running | Draft | Paused | Needs attention + Search automations)
 *  - Four 4K suspended industrial brass task lamps
 *  - Paginated Production Lines (compact 3-parcel view & in-place expanded decision paths)
 *  - Empty & Special States
 *  - Lower Operational Status Rail (Showing X–Y of Z | Previous / Next | Today summary)
 *  - Waypoint Document Holder dialogs for Build Launcher, Rename, and Delete Confirmation
 */

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Layers,
  Loader2,
  PauseCircle,
  Plus,
  RefreshCw,
  Search,
  Wrench,
  X,
} from "lucide-react";
import type {
  AutomationMaintenanceIssue,
  FactoryFloorAutomationSummary,
  FloorFilterBucket,
} from "@shared/automationFactoryGraph";
import { WaypointWindow, WaypointBrassButton, WaypointSecondaryButton } from "@/components/ui/WaypointWindow";
import { CornerRivets, JeweledPilotLight } from "./FactoryHardwarePrimitives";
import { ProductionLineRow } from "./ProductionLineRow";
import { BuildAutomationLauncherModal } from "./BuildAutomationLauncherModal";

export type FactoryNavSection =
  | "factory-floor"
  | "workshop"
  | "activity"
  | "templates"
  | "settings";

export interface FactoryFloorHeaderAndNavProps {
  activeNav: FactoryNavSection;
  onSelectNav: (nav: FactoryNavSection) => void;
  canEdit: boolean;
  onOpenBuildLauncher: () => void;
}

export function FactoryFloorHeaderAndNav({
  activeNav,
  onSelectNav,
  canEdit,
  onOpenBuildLauncher,
}: FactoryFloorHeaderAndNavProps) {
  const navItems: Array<{ id: FactoryNavSection; label: string }> = [
    { id: "factory-floor", label: "Factory Floor" },
    { id: "workshop", label: "Assembly Workshop" },
    { id: "activity", label: "Activity & Diagnostics" },
    { id: "templates", label: "Templates" },
    { id: "settings", label: "Settings & Safeguards" },
  ];

  return (
    <>
      {/* ─── HEADER (~140-155px desktop) ─── */}
      <header className="af-header">
        <div className="af-title-block">
          <h1 className="af-title-heading">Automation Factory</h1>
          <p className="af-subtitle">Open a line to edit it in the workshop.</p>
        </div>

        <button
          type="button"
          onClick={onOpenBuildLauncher}
          disabled={!canEdit}
          title={
            canEdit
              ? "Build a new automation"
              : "View-only permission: ask an administrator to build automations"
          }
          className="af-brass-btn px-5 py-3 text-[0.95rem] shrink-0"
        >
          <CornerRivets small />
          <Plus className="w-4 h-4 stroke-[2.6]" aria-hidden="true" />
          <span>Build an automation</span>
        </button>
      </header>

      {/* ─── PRIMARY NAVIGATION RAIL (~65-75px desktop) ─── */}
      <nav className="af-nav-rail" aria-label="Automation Factory navigation">
        {navItems.map((item, idx) => {
          const isActive = activeNav === item.id;
          return (
            <React.Fragment key={item.id}>
              <button
                type="button"
                onClick={() => onSelectNav(item.id)}
                aria-current={isActive ? "page" : undefined}
                className={`af-nav-item ${isActive ? "is-active" : ""}`}
              >
                {isActive && <CornerRivets small />}
                <span>{item.label}</span>
              </button>
              {idx < navItems.length - 1 && (
                <span className="af-nav-divider" aria-hidden="true" />
              )}
            </React.Fragment>
          );
        })}
      </nav>
    </>
  );
}

export interface FactoryFloorWorkspaceProps {
  automations: FactoryFloorAutomationSummary[];
  counts: {
    all: number;
    running: number;
    draft: number;
    paused: number;
    needsAttention: number;
    archived: number;
  };
  todaySummary: {
    successfulRuns: number;
    failedRuns: number;
    timezone: string;
    dateLabel: string;
  };
  canEdit: boolean;
  isLoading: boolean;
  errorMessage?: string | null;
  onRetryLoad: () => void;

  // Persistent filter / view state (managed by parent so returning restores exact position)
  statusFilter: FloorFilterBucket;
  onStatusFilterChange: (next: FloorFilterBucket) => void;
  searchQuery: string;
  onSearchQueryChange: (q: string) => void;
  expandedIds: number[];
  onToggleExpand: (id: number) => void;
  currentPage: number;
  onPageChange: (page: number) => void;

  // Actions
  buildModalOpen: boolean;
  onBuildModalOpenChange: (open: boolean) => void;
  onBuildWithCrofty: () => void;
  onStartFromTemplate: () => void;
  onBuildFromScratch: () => void;
  onOpenWorkshop: (automation: FactoryFloorAutomationSummary, focusStepIndex?: number) => void;
  onViewActivity: (automation: FactoryFloorAutomationSummary) => void;
  onRepairIssue: (
    automation: FactoryFloorAutomationSummary,
    issue: AutomationMaintenanceIssue
  ) => void;
  onTogglePauseResume: (automation: FactoryFloorAutomationSummary) => void;
  onRename: (id: number, newName: string) => Promise<void>;
  onDuplicate: (automation: FactoryFloorAutomationSummary) => void;
  onArchiveToggle: (automation: FactoryFloorAutomationSummary) => void;
  onSaveAsTemplate: (automation: FactoryFloorAutomationSummary) => void;
  onDelete: (id: number) => Promise<void>;
}

const PAGE_SIZE = 3;

export function FactoryFloorWorkspace({
  automations,
  counts,
  todaySummary,
  canEdit,
  isLoading,
  errorMessage,
  onRetryLoad,
  statusFilter,
  onStatusFilterChange,
  searchQuery,
  onSearchQueryChange,
  expandedIds,
  onToggleExpand,
  currentPage,
  onPageChange,
  buildModalOpen,
  onBuildModalOpenChange,
  onBuildWithCrofty,
  onStartFromTemplate,
  onBuildFromScratch,
  onOpenWorkshop,
  onViewActivity,
  onRepairIssue,
  onTogglePauseResume,
  onRename,
  onDuplicate,
  onArchiveToggle,
  onSaveAsTemplate,
  onDelete,
}: FactoryFloorWorkspaceProps) {
  const [renameTarget, setRenameTarget] = useState<FactoryFloorAutomationSummary | null>(null);
  const [renameInput, setRenameInput] = useState("");
  const [isRenaming, setIsRenaming] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<FactoryFloorAutomationSummary | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const expandedSet = useMemo(() => new Set(expandedIds), [expandedIds]);

  // Filter & Search matching name, description, trigger, CRM module, and workflow category (Section 8)
  const filteredAutomations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return automations.filter((item) => {
      if (statusFilter === "all") {
        if (item.configState === "archived") return false;
      } else if (statusFilter === "archived") {
        if (item.configState !== "archived") return false;
      } else {
        if (item.filterBucket !== statusFilter) return false;
      }

      if (!q) return true;
      const haystack = [
        item.name,
        item.description,
        item.triggerEvent,
        item.triggerLabel,
        item.moduleLabel,
        item.categoryLabel,
        item.statusLabel,
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [automations, statusFilter, searchQuery]);

  // Stable pagination (never drops or skips items when a production line expands!)
  const totalFiltered = filteredAutomations.length;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / PAGE_SIZE));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startIdx = (safePage - 1) * PAGE_SIZE;
  const visibleAutomations = filteredAutomations.slice(startIdx, startIdx + PAGE_SIZE);
  const rangeStart = totalFiltered === 0 ? 0 : startIdx + 1;
  const rangeEnd = Math.min(totalFiltered, startIdx + visibleAutomations.length);

  // Today execution totals respond accurately to active filter/search (Section 20)
  const isFiltered = statusFilter !== "all" || searchQuery.trim().length > 0;
  const displayedTodayStats = useMemo(() => {
    if (!isFiltered) {
      return {
        successfulRuns: todaySummary.successfulRuns,
        failedRuns: todaySummary.failedRuns,
      };
    }
    return filteredAutomations.reduce(
      (acc, a) => ({
        successfulRuns: acc.successfulRuns + Number(a.todaySuccessCount || 0),
        failedRuns: acc.failedRuns + Number(a.todayFailedCount || 0),
      }),
      { successfulRuns: 0, failedRuns: 0 }
    );
  }, [isFiltered, todaySummary, filteredAutomations]);

  const allPausedState =
    counts.all > 0 &&
    counts.running === 0 &&
    counts.needsAttention === 0 &&
    counts.paused === counts.all &&
    statusFilter === "all" &&
    !searchQuery.trim();

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameTarget || !renameInput.trim()) return;
    setIsRenaming(true);
    try {
      await onRename(renameTarget.id, renameInput.trim());
      setRenameTarget(null);
    } finally {
      setIsRenaming(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      await onDelete(deleteTarget.id);
      setDeleteTarget(null);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <>
      <div className="af-bay-frame">
        {/* ─── OPERATIONAL FILTER INSTRUMENT (~80-95px desktop) ─── */}
        <section
          className="af-filter-bar"
          aria-label="Operational status filters and search"
        >
          <CornerRivets />

          <div className="af-filter-group" role="tablist" aria-label="Filter by operational status">
            <button
              type="button"
              role="tab"
              aria-selected={statusFilter === "all"}
              onClick={() => {
                onStatusFilterChange("all");
                onPageChange(1);
              }}
              className={`af-filter-item ${statusFilter === "all" ? "is-active" : ""}`}
            >
              {statusFilter === "all" && <CornerRivets small />}
              <span>All</span>
              <span className="af-filter-count">{counts.all}</span>
            </button>

            <span className="af-nav-divider hidden sm:inline-block" aria-hidden="true" />

            <button
              type="button"
              role="tab"
              aria-selected={statusFilter === "running"}
              onClick={() => {
                onStatusFilterChange("running");
                onPageChange(1);
              }}
              className={`af-filter-item ${statusFilter === "running" ? "is-active" : ""}`}
            >
              {statusFilter === "running" && <CornerRivets small />}
              <JeweledPilotLight color="green" size={20} title="Operational" />
              <span>Running</span>
              <span className="af-filter-count">{counts.running}</span>
            </button>

            <span className="af-nav-divider hidden sm:inline-block" aria-hidden="true" />

            <button
              type="button"
              role="tab"
              aria-selected={statusFilter === "draft"}
              onClick={() => {
                onStatusFilterChange("draft");
                onPageChange(1);
              }}
              className={`af-filter-item ${statusFilter === "draft" ? "is-active" : ""}`}
            >
              {statusFilter === "draft" && <CornerRivets small />}
              <JeweledPilotLight color="white" size={20} title="Draft" />
              <span>Draft</span>
              <span className="af-filter-count">{counts.draft}</span>
            </button>

            <span className="af-nav-divider hidden sm:inline-block" aria-hidden="true" />

            <button
              type="button"
              role="tab"
              aria-selected={statusFilter === "paused"}
              onClick={() => {
                onStatusFilterChange("paused");
                onPageChange(1);
              }}
              className={`af-filter-item ${statusFilter === "paused" ? "is-active" : ""}`}
            >
              {statusFilter === "paused" && <CornerRivets small />}
              <JeweledPilotLight color="unlit" size={20} title="Paused" />
              <span>Paused</span>
              <span className="af-filter-count">{counts.paused}</span>
            </button>

            <span className="af-nav-divider hidden sm:inline-block" aria-hidden="true" />

            <button
              type="button"
              role="tab"
              aria-selected={statusFilter === "needs_attention"}
              onClick={() => {
                onStatusFilterChange("needs_attention");
                onPageChange(1);
              }}
              className={`af-filter-item ${statusFilter === "needs_attention" ? "is-active" : ""}`}
            >
              {statusFilter === "needs_attention" && <CornerRivets small />}
              <JeweledPilotLight color="amber" size={20} title="Needs attention" />
              <span>Needs attention</span>
              <span className="af-filter-count">{counts.needsAttention}</span>
            </button>

            {counts.archived > 0 && (
              <>
                <span className="af-nav-divider hidden sm:inline-block" aria-hidden="true" />
                <button
                  type="button"
                  role="tab"
                  aria-selected={statusFilter === "archived"}
                  onClick={() => {
                    onStatusFilterChange("archived");
                    onPageChange(1);
                  }}
                  className={`af-filter-item ${statusFilter === "archived" ? "is-active" : ""}`}
                >
                  {statusFilter === "archived" && <CornerRivets small />}
                  <span>Archived</span>
                  <span className="af-filter-count">{counts.archived}</span>
                </button>
              </>
            )}
          </div>

          {/* Recessed Search Field */}
          <div className="af-search-well">
            <label htmlFor="af-floor-search" className="sr-only">
              Search automations
            </label>
            <input
              id="af-floor-search"
              type="search"
              value={searchQuery}
              onChange={(e) => {
                onSearchQueryChange(e.target.value);
                onPageChange(1);
              }}
              placeholder="Search automations"
              className="af-search-input"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => {
                  onSearchQueryChange("");
                  onPageChange(1);
                }}
                className="text-[#9cb2d0] hover:text-[#fff5da] ml-1.5 cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-4 h-4" />
              </button>
            ) : (
              <Search className="w-4 h-4 text-[#c2b291] ml-1.5 shrink-0" aria-hidden="true" />
            )}
          </div>
        </section>

        {/* ─── FOUR SUSPENDED 4K INDUSTRIAL BRASS TASK LAMPS ─── */}
        <div className="af-lamp-strip hidden md:grid" aria-hidden="true">
          {[0, 1, 2, 3].map((lampIdx) => (
            <div key={lampIdx} className="af-lamp-unit">
              <img
                src="/images/automations/factory-floor/task-lamp.png"
                alt=""
                className="af-lamp-img"
                draggable={false}
              />
              <span className="af-lamp-pool" />
            </div>
          ))}
        </div>

        {/* ─── SPECIAL BANNER: ALL AUTOMATIONS PAUSED ─── */}
        {allPausedState && (
          <div className="mb-4 af-metal-plate px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[#dce4f0]">
            <div className="flex items-center gap-2.5">
              <PauseCircle className="w-4 h-4 text-[#e2c27c] shrink-0" />
              <span>
                All production lines are currently paused. Resume any line from its menu or in the Assembly Workshop.
              </span>
            </div>
          </div>
        )}

        {/* ─── PRODUCTION LINES FLOOR ─── */}
        <section aria-label="Automation production lines" className="min-h-[380px]">
          {isLoading ? (
            <div className="space-y-5 py-6">
              {[0, 1, 2].map((skeletonIdx) => (
                <div
                  key={skeletonIdx}
                  className="af-metal-plate h-[132px] p-5 flex items-center gap-4 animate-pulse"
                >
                  <div className="w-9 h-9 rounded-full bg-[#1a3357]" />
                  <div className="space-y-2.5 flex-1">
                    <div className="h-4 w-48 rounded bg-[#1a3357]" />
                    <div className="h-3 w-32 rounded bg-[#132847]" />
                  </div>
                  <div className="h-10 w-32 rounded bg-[#1a3357]" />
                </div>
              ))}
              <div className="flex items-center justify-center gap-2 text-xs text-[#c7d3e3]">
                <Loader2 className="w-4 h-4 animate-spin text-[#dfc078]" />
                <span>Inspecting production lines and live connections...</span>
              </div>
            </div>
          ) : errorMessage ? (
            <div className="af-metal-plate p-10 my-6 text-center space-y-4 max-w-xl mx-auto">
              <CornerRivets />
              <AlertTriangle className="w-9 h-9 text-[#eab24d] mx-auto" />
              <div className="space-y-1">
                <h2 className="font-serif text-lg font-semibold text-[#f5efe0]">
                  Unable to retrieve automation lines
                </h2>
                <p className="text-xs text-[#b8c6db]">{errorMessage}</p>
              </div>
              <button
                type="button"
                onClick={onRetryLoad}
                className="af-brass-btn text-xs px-4 py-2"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry connection</span>
              </button>
            </div>
          ) : counts.all === 0 && statusFilter !== "archived" ? (
            /* ── QUIET EMPTY PRODUCTION FLOOR (New Company / Zero Saved Workflows) ── */
            <div className="af-metal-plate p-10 sm:p-14 my-6 text-center space-y-5 max-w-2xl mx-auto">
              <CornerRivets />
              <div className="w-12 h-12 rounded-full bg-[#0c1f3d] border border-[#c8a258]/55 flex items-center justify-center mx-auto">
                <Wrench className="w-5 h-5 text-[#e4c37b]" />
              </div>
              <div className="space-y-2">
                <h2 className="font-serif text-2xl font-semibold text-[#f5efe0]">
                  Your Factory Floor is quiet
                </h2>
                <p className="text-sm text-[#c2cde0] max-w-md mx-auto leading-relaxed">
                  No automations have been built for this organization yet. Start with a proven blueprint or assemble your first custom production line.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => onBuildModalOpenChange(true)}
                    className="af-brass-btn px-5 py-2.5 text-sm"
                  >
                    <CornerRivets small />
                    <Plus className="w-4 h-4 stroke-[2.5]" />
                    <span>Build your first automation</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onStartFromTemplate}
                  className="af-navy-btn px-4 py-2.5 text-sm"
                >
                  <Layers className="w-4 h-4 text-[#dfc078]" />
                  <span>Browse templates</span>
                </button>
              </div>
            </div>
          ) : visibleAutomations.length === 0 ? (
            /* ── NO SEARCH RESULTS OR NO MATCHING FILTER ── */
            <div className="af-metal-plate p-10 my-6 text-center space-y-4 max-w-xl mx-auto">
              <CornerRivets />
              <Search className="w-8 h-8 text-[#c8a258] mx-auto opacity-85" />
              <div className="space-y-1.5">
                <h2 className="font-serif text-lg font-semibold text-[#f5efe0]">
                  {searchQuery.trim()
                    ? `No automations match "${searchQuery.trim()}"`
                    : `No automations in "${statusFilter.replace("_", " ")}"`}
                </h2>
                <p className="text-xs text-[#b8c6db]">
                  Try clearing your search query or switching back to All production lines.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onSearchQueryChange("");
                  onStatusFilterChange("all");
                  onPageChange(1);
                }}
                className="af-brass-btn text-xs px-4 py-2"
              >
                <span>Show all automations</span>
              </button>
            </div>
          ) : (
            <div className="space-y-1">
              {visibleAutomations.map((auto) => (
                <ProductionLineRow
                  key={auto.id}
                  automation={auto}
                  isExpanded={expandedSet.has(auto.id)}
                  canEdit={canEdit}
                  onToggleExpand={onToggleExpand}
                  onOpenWorkshop={onOpenWorkshop}
                  onViewActivity={onViewActivity}
                  onRepairIssue={onRepairIssue}
                  onTogglePauseResume={onTogglePauseResume}
                  onRequestRename={(item) => {
                    setRenameTarget(item);
                    setRenameInput(item.name);
                  }}
                  onDuplicate={onDuplicate}
                  onArchiveToggle={onArchiveToggle}
                  onSaveAsTemplate={onSaveAsTemplate}
                  onRequestDelete={(item) => setDeleteTarget(item)}
                />
              ))}
            </div>
          )}
        </section>
      </div>

      {/* ─── LOWER OPERATIONAL STATUS RAIL (~70-85px desktop) ─── */}
      <footer className="af-footer-rail" aria-label="Pagination and today's execution summary">
        {/* Left: Visible range & total matching */}
        <div className="text-sm text-[#dce4f0] font-medium tabular-nums">
          {totalFiltered === 0
            ? "Showing 0 of 0"
            : `Showing ${rangeStart}–${rangeEnd} of ${totalFiltered}`}
        </div>

        {/* Center: Previous / Next Pagination */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => onPageChange(Math.max(1, safePage - 1))}
            className="af-navy-btn"
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            <span>Previous</span>
          </button>

          <span className="af-nav-divider" aria-hidden="true" />

          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => onPageChange(Math.min(totalPages, safePage + 1))}
            className="af-navy-btn border-[#c8a258]/75 text-[#fff4d4]"
          >
            <span>Next</span>
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Right: Today's actual execution summary (company timezone) */}
        <div
          className="flex flex-wrap items-center gap-3 text-sm tabular-nums"
          title={`Execution counts for today (${todaySummary.dateLabel}, ${todaySummary.timezone})${
            isFiltered ? " across matching automations" : ""
          }`}
        >
          <span className="text-[#b8c6db] font-medium">Today</span>
          <span className="text-[#f5efe0] font-semibold">
            {displayedTodayStats.successfulRuns}{" "}
            {displayedTodayStats.successfulRuns === 1 ? "successful run" : "successful runs"}
          </span>
          <span
            className={
              displayedTodayStats.failedRuns > 0
                ? "text-[#f27c7c] font-semibold"
                : "text-[#9cb2d0] font-medium"
            }
          >
            {displayedTodayStats.failedRuns} failed
          </span>
        </div>
      </footer>

      {/* ─── MODALS (Approved Waypoint Document Holder System) ─── */}
      <BuildAutomationLauncherModal
        open={buildModalOpen}
        onOpenChange={onBuildModalOpenChange}
        onBuildWithCrofty={onBuildWithCrofty}
        onStartFromTemplate={onStartFromTemplate}
        onBuildFromScratch={onBuildFromScratch}
      />

      {/* Rename Modal */}
      <WaypointWindow
        open={Boolean(renameTarget)}
        onOpenChange={(open) => {
          if (!open) setRenameTarget(null);
        }}
        variant="small"
        title="Rename automation"
        description="Update how this production line appears on the Factory Floor."
        footer={
          <div className="flex items-center justify-end gap-2.5 w-full">
            <WaypointSecondaryButton
              type="button"
              onClick={() => setRenameTarget(null)}
              disabled={isRenaming}
            >
              Cancel
            </WaypointSecondaryButton>
            <WaypointBrassButton
              type="submit"
              form="af-rename-form"
              disabled={isRenaming || !renameInput.trim()}
            >
              {isRenaming ? "Saving..." : "Save name"}
            </WaypointBrassButton>
          </div>
        }
      >
        <form id="af-rename-form" onSubmit={handleRenameSubmit} className="space-y-3">
          <label htmlFor="af-rename-input" className="block text-xs font-bold text-[#101a30]">
            Automation name
          </label>
          <input
            id="af-rename-input"
            type="text"
            value={renameInput}
            onChange={(e) => setRenameInput(e.target.value)}
            maxLength={200}
            autoFocus
            className="w-full rounded-md border border-[#b8a27b] bg-[#fcfaf6] px-3 py-2 text-sm text-[#101a30] focus:border-[#9e7428] focus:outline-none focus:ring-2 focus:ring-[#c8a258]/30"
          />
        </form>
      </WaypointWindow>

      {/* Delete Confirmation Modal */}
      <WaypointWindow
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        variant="confirm"
        title="Delete automation?"
        footer={
          <div className="flex items-center justify-end gap-2.5 w-full">
            <WaypointSecondaryButton
              type="button"
              onClick={() => setDeleteTarget(null)}
              disabled={isDeleting}
            >
              Keep line
            </WaypointSecondaryButton>
            <button
              type="button"
              disabled={isDeleting}
              onClick={handleDeleteConfirm}
              className="px-4 py-2 rounded-md bg-[#9f2424] hover:bg-[#b52c2c] text-white text-xs font-bold border border-[#e07070]/60 cursor-pointer disabled:opacity-50"
            >
              {isDeleting ? "Deleting..." : "Delete automation"}
            </button>
          </div>
        }
      >
        <div className="space-y-2 text-sm text-[#e6dfd0]">
          <p>
            Are you sure you want to delete{" "}
            <strong className="text-[#fff3d2]">{deleteTarget?.name}</strong>?
          </p>
          <p className="text-xs text-[#b8c6db] leading-relaxed">
            Any queued future steps for this line will be canceled. Completed execution history will remain preserved in Activity &amp; Diagnostics.
          </p>
        </div>
      </WaypointWindow>
    </>
  );
}
