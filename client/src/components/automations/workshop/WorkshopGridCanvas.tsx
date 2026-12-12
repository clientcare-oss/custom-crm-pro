/**
 * client/src/components/automations/workshop/WorkshopGridCanvas.tsx
 *
 * Phase 2 Addendum — Editable Grid View Drafting Board (`PG-013-MAP` / `PG-013-WS`).
 * Matches approved reference `media_1797045734890_e595059e.jpg` pixel-for-pixel while
 * operating directly on the single authoritative `WorkshopWorkflowGraph`:
 *  - Twin horizontal brushed-brass mounting pipe rails + 3 riveted clamps top & bottom
 *  - Upper control rail: Build on the grid | Undo | Redo | Find a step | Fit workflow | Auto-arrange | Snap | Zoom
 *  - Blueprint grid drafting canvas with:
 *      • Rounded brushed-brass Start & End capsules
 *      • Dimensional navy/brass Action, Wait, Approval, Ask Crofty blocks
 *      • Riveted beveled brushed-brass Decision diamonds (collapsible, error-badged)
 *      • Orthogonal 90° champagne arrows + green YES / blue NO / multi-outcome pills
 *      • Circular brushed-brass `+` insertion controls along connectors (cool-blue glow when selected)
 *      • Small brass connection ports for drag-to-connect & click-to-connect (rejects invalid/cycles)
 *      • Direct dragging & Shift-multi-select group dragging (layout-only; NEVER silently alters execution!)
 *  - Lower 6-key horizontal engineering tool rail: Action | Wait | Decision | Approval | Ask Crofty | End
 *  - Lower smooth warm-ivory configuration strip:
 *      • Insertion mode: e.g. "Insert a wait after Email parent | [ 4 ] [ Hours ] | Cancel | Insert step"
 *      • Selected station mode: quick inline summary + "Open full workbench" expanding the shared WorkshopWorkbench!
 *  - Supports shared Interactive Mini Map synced independently to Grid View's camera!
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  CheckSquare,
  Clock,
  Copy,
  Crosshair,
  Diamond,
  Grid as GridIcon,
  Home,
  LayoutGrid,
  Link2,
  Maximize2,
  Minus,
  Pause,
  Plus,
  Redo2,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  Undo2,
  Users,
  X,
  Zap,
} from "lucide-react";
import {
  WORKSHOP_TRIGGER_CATEGORIES,
  computeWorkshopSchematicLayout,
  createDefaultStation,
  findStationById,
  flattenAllStations,
  type MapLayoutNode,
  type WorkshopInsertionTarget,
  type WorkshopSimulationTraceHook,
  type WorkshopStation,
  type WorkshopStationKind,
  type WorkshopValidationIssue,
  type WorkshopWorkflowGraph,
} from "@shared/automationWorkshopGraph";
import { CornerRivets } from "../factory-floor/FactoryHardwarePrimitives";
import type { CanvasViewportMetrics } from "./WorkshopConveyorCanvas";

export interface GridInsertionSelection {
  target: WorkshopInsertionTarget;
  afterStationName: string;
  edgeId: string;
}

export interface WorkshopGridCanvasProps {
  graph: WorkshopWorkflowGraph;
  issues: WorkshopValidationIssue[];
  selectedStationId: string;
  canEdit: boolean;
  canUndo: boolean;
  canRedo: boolean;
  zoom: number;
  snapToGrid: boolean;
  autoFitSignal: number;
  simulationTrace?: WorkshopSimulationTraceHook;
  onZoomChange: (nextZoom: number) => void;
  onToggleSnapToGrid: () => void;
  onSelectStation: (stationId: string) => void;
  onUndo: () => void;
  onRedo: () => void;
  onInsertStation: (target: WorkshopInsertionTarget, station: WorkshopStation) => void;
  onUpdateGridPositions: (updates: Record<string, { x: number; y: number }>) => void;
  onAutoArrange: () => void;
  onReconnectStations: (afterStationId: string, stationToMoveId: string) => void;
  onDuplicateStation: (stationId: string) => void;
  onRemoveStation: (stationId: string) => void;
  onQuickSelectTrigger: (triggerId: string, label: string, icon: WorkshopStation["icon"]) => void;
  onJumpToNextIssue: () => void;
  onAskCroftyHelp: () => void;
  onOpenFullWorkbench: () => void;
  onViewportMetricsChange: (metrics: CanvasViewportMetrics) => void;
  viewportRef: React.RefObject<HTMLDivElement | null>;
  miniMapDocked?: React.ReactNode;
}

const GRID_TOOLS: Array<{
  kind: Exclude<WorkshopStationKind, "trigger">;
  label: string;
  Icon: React.FC<{ className?: string }>;
}> = [
  { kind: "action", label: "Action", Icon: Square },
  { kind: "wait", label: "Wait", Icon: Pause },
  { kind: "decision", label: "Decision", Icon: Diamond },
  { kind: "approval", label: "Approval", Icon: ShieldCheck },
  { kind: "crofty", label: "Ask Crofty", Icon: Users },
  { kind: "end", label: "End", Icon: CheckSquare },
];

export function WorkshopGridCanvas({
  graph,
  issues,
  selectedStationId,
  canEdit,
  canUndo,
  canRedo,
  zoom,
  snapToGrid,
  autoFitSignal,
  simulationTrace,
  onZoomChange,
  onToggleSnapToGrid,
  onSelectStation,
  onUndo,
  onRedo,
  onInsertStation,
  onUpdateGridPositions,
  onAutoArrange,
  onReconnectStations,
  onDuplicateStation,
  onRemoveStation,
  onQuickSelectTrigger,
  onJumpToNextIssue,
  onAskCroftyHelp,
  onOpenFullWorkbench,
  onViewportMetricsChange,
  viewportRef,
  miniMapDocked,
}: WorkshopGridCanvasProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [branchFilter, setBranchFilter] = useState("all");
  const [collapsedDecisionIds, setCollapsedDecisionIds] = useState<Set<string>>(new Set());
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set([selectedStationId]));

  // Active brass `+` insertion slot + chosen station category + quick inline draft fields
  const [selectedInsertion, setSelectedInsertion] = useState<GridInsertionSelection | null>(null);
  const [insertionKind, setInsertionKind] =
    useState<Exclude<WorkshopStationKind, "trigger">>("wait");
  const [quickWaitValue, setQuickWaitValue] = useState<number>(4);
  const [quickWaitUnit, setQuickWaitUnit] = useState<"minutes" | "hours" | "days" | "weeks">("hours");
  const [quickName, setQuickName] = useState<string>("");
  const [quickActionSubtype, setQuickActionSubtype] = useState<"create_task" | "send_email" | "assign_smart_file">("create_task");

  // Click-to-connect / Drag-to-connect state (Section 10)
  const [connectingFromId, setConnectingFromId] = useState<string | null>(null);
  const [connectPointerSvg, setConnectPointerSvg] = useState<{ x: number; y: number } | null>(null);

  // Node dragging state (layout-only, supports multi-select group move!)
  const [dragPreviewOffsets, setDragPreviewOffsets] = useState<Record<string, { dx: number; dy: number }>>({});
  const dragRef = useRef<{
    anchorIds: string[];
    startClientX: number;
    startClientY: number;
    initialCoords: Record<string, { x: number; y: number }>;
    moved: boolean;
  } | null>(null);

  // Canvas background panning
  const [isPanning, setIsPanning] = useState(false);
  const panOriginRef = useRef<{ x: number; y: number; sl: number; st: number } | null>(null);

  // Keep single selection synced with parent selectedStationId
  useEffect(() => {
    setSelectedIds((prev) => (prev.has(selectedStationId) && prev.size > 1 ? prev : new Set([selectedStationId])));
  }, [selectedStationId]);

  const layout = useMemo(
    () => computeWorkshopSchematicLayout(graph, issues, collapsedDecisionIds, true),
    [graph, issues, collapsedDecisionIds]
  );

  const allFlat = useMemo(() => flattenAllStations(graph), [graph]);

  const branchNames = useMemo(() => {
    const set = new Set<string>();
    for (const item of allFlat) {
      if (item.branchLabel) set.add(item.branchLabel);
    }
    return Array.from(set);
  }, [allFlat]);

  const matchingStationIds = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return null;
    const hits = new Set<string>();
    for (const { station, branchLabel } of allFlat) {
      const hay = [
        station.name,
        station.kind,
        station.config.triggerEvent,
        station.config.actionSubtype,
        station.config.templateName,
        station.config.fileName,
        station.config.assigneeName,
        station.config.approverName,
        station.config.question,
        station.config.taskTitle,
        station.config.croftyGoal,
        branchLabel,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (hay.includes(q)) hits.add(station.id);
    }
    return hits;
  }, [allFlat, searchQuery]);

  const startCapsuleW = 92;
  const startOffsetX = startCapsuleW + 44;
  const totalSvgWidth = layout.width + startOffsetX + 180;
  const totalSvgHeight = Math.max(320, layout.height + 50);

  const terminalNodeIds = useMemo(() => {
    const outgoing = new Set(layout.edges.map((e) => e.fromId));
    return new Set(
      layout.nodes
        .filter((n) => !outgoing.has(n.id) && n.kind !== "end" && n.kind !== "decision")
        .map((n) => n.id)
    );
  }, [layout]);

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
    const onScroll = () => reportMetrics();
    el.addEventListener("scroll", onScroll, { passive: true });
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(reportMetrics) : null;
    ro?.observe(el);
    return () => {
      el.removeEventListener("scroll", onScroll);
      ro?.disconnect();
    };
  }, [reportMetrics, viewportRef, graph, zoom]);

  const fitWorkflow = useCallback(() => {
    const el = viewportRef.current;
    if (!el) return;
    const availW = Math.max(320, el.clientWidth - 48);
    const availH = Math.max(220, el.clientHeight - 40);
    const scaleW = availW / Math.max(1, totalSvgWidth);
    const scaleH = availH / Math.max(1, totalSvgHeight);
    const next = Math.max(0.08, Math.min(1.05, Math.min(scaleW, scaleH)));
    onZoomChange(Number(next.toFixed(2)));
    el.scrollTo({ left: 0, top: 0, behavior: "smooth" });
  }, [viewportRef, totalSvgWidth, totalSvgHeight, onZoomChange]);

  // Trigger Fit Workflow automatically when opened via Mini Map's "View full map" (Section 15)
  const lastFitSigRef = useRef(0);
  useEffect(() => {
    if (autoFitSignal > 0 && autoFitSignal !== lastFitSigRef.current) {
      lastFitSigRef.current = autoFitSignal;
      requestAnimationFrame(() => fitWorkflow());
    }
  }, [autoFitSignal, fitWorkflow]);

  const scrollNodeIntoView = useCallback(
    (nodeId: string) => {
      const node = layout.nodes.find((n) => n.id === nodeId);
      const el = viewportRef.current;
      if (!node || !el) return;
      el.scrollTo({
        left: Math.max(0, (node.x + startOffsetX) * zoom - el.clientWidth * 0.42),
        top: Math.max(0, node.y * zoom - el.clientHeight * 0.42),
        behavior: "smooth",
      });
    },
    [layout.nodes, viewportRef, startOffsetX, zoom]
  );

  // Escape cancels active connection mode or insertion strip
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setConnectingFromId(null);
        setConnectPointerSvg(null);
        setSelectedInsertion(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // ── Insertion Strip Confirmation (Section 11) ──
  const handleConfirmGridInsert = () => {
    if (!selectedInsertion) return;
    let newStation: WorkshopStation;
    if (insertionKind === "wait") {
      const unitLabel = quickWaitValue === 1 ? quickWaitUnit.replace(/s$/, "") : quickWaitUnit;
      newStation = createDefaultStation("wait");
      newStation.name = `Wait ${quickWaitValue} ${unitLabel}`;
      newStation.config = {
        ...newStation.config,
        waitMode: "duration",
        delayValue: Math.max(1, Number(quickWaitValue || 1)),
        delayUnit: quickWaitUnit,
        delayAnchor: "after_prev",
      };
    } else if (insertionKind === "action") {
      newStation = createDefaultStation("action", {
        subtype: quickActionSubtype,
        name: quickName.trim() || undefined,
      });
      if (quickName.trim()) {
        newStation.config.taskTitle = quickName.trim();
      }
    } else if (insertionKind === "decision") {
      newStation = createDefaultStation("decision");
      const q = quickName.trim() || "Condition met?";
      newStation.name = q;
      newStation.config.question = q;
    } else {
      newStation = createDefaultStation(insertionKind);
      if (quickName.trim()) {
        newStation.name = quickName.trim();
      }
    }

    onInsertStation(selectedInsertion.target, newStation);
    setSelectedInsertion(null);
    setQuickName("");
  };

  const handleSelectToolKey = (kind: Exclude<WorkshopStationKind, "trigger">) => {
    setInsertionKind(kind);
    setQuickName("");
    if (kind === "wait") {
      setQuickWaitValue(4);
      setQuickWaitUnit("hours");
    }
    if (!selectedInsertion && graph.trigger.config.triggerEvent) {
      // Auto-target end of main line if user picks a tool before clicking a `+` slot
      const lastRoot = graph.stations[graph.stations.length - 1];
      setSelectedInsertion({
        target: {
          parentBranchId: null,
          branchLabel: "Main line",
          index: graph.stations.length,
        },
        afterStationName: lastRoot?.name || graph.trigger.name,
        edgeId: "append-root",
      });
    }
  };

  // ── Station Pointer Dragging (Layout-Only; supports Shift multi-select group drag!) ──
  const handleNodePointerDown = (e: React.PointerEvent, node: MapLayoutNode) => {
    e.stopPropagation();
    if (connectingFromId) {
      // Complete click-to-connect!
      onReconnectStations(connectingFromId, node.id);
      setConnectingFromId(null);
      setConnectPointerSvg(null);
      return;
    }

    const isShift = e.shiftKey;
    let nextSelected: Set<string>;
    if (isShift) {
      nextSelected = new Set(selectedIds);
      if (nextSelected.has(node.id) && nextSelected.size > 1) nextSelected.delete(node.id);
      else nextSelected.add(node.id);
      setSelectedIds(nextSelected);
    } else if (!selectedIds.has(node.id)) {
      nextSelected = new Set([node.id]);
      setSelectedIds(nextSelected);
    } else {
      nextSelected = selectedIds;
    }

    onSelectStation(node.id);
    setSelectedInsertion(null);

    if (!canEdit) return;
    const anchorIds = Array.from(nextSelected);
    const initialCoords: Record<string, { x: number; y: number }> = {};
    for (const id of anchorIds) {
      const found = layout.nodes.find((n) => n.id === id);
      if (found) initialCoords[id] = { x: found.x, y: found.y };
    }
    dragRef.current = {
      anchorIds,
      startClientX: e.clientX,
      startClientY: e.clientY,
      initialCoords,
      moved: false,
    };
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
  };

  const handleNodePointerMove = (e: React.PointerEvent) => {
    if (!dragRef.current) return;
    const rawDx = (e.clientX - dragRef.current.startClientX) / zoom;
    const rawDy = (e.clientY - dragRef.current.startClientY) / zoom;
    if (!dragRef.current.moved && Math.hypot(rawDx, rawDy) < 5) return;
    dragRef.current.moved = true;
    const previews: Record<string, { dx: number; dy: number }> = {};
    for (const id of dragRef.current.anchorIds) {
      previews[id] = { dx: rawDx, dy: rawDy };
    }
    setDragPreviewOffsets(previews);
  };

  const handleNodePointerUp = (e: React.PointerEvent) => {
    if (!dragRef.current) return;
    const drag = dragRef.current;
    dragRef.current = null;
    try {
      (e.currentTarget as Element).releasePointerCapture(e.pointerId);
    } catch {}

    if (drag.moved) {
      const rawDx = (e.clientX - drag.startClientX) / zoom;
      const rawDy = (e.clientY - drag.startClientY) / zoom;
      const updates: Record<string, { x: number; y: number }> = {};
      for (const id of drag.anchorIds) {
        const orig = drag.initialCoords[id];
        if (!orig) continue;
        updates[id] = { x: orig.x + rawDx, y: orig.y + rawDy };
      }
      onUpdateGridPositions(updates);
    }
    setDragPreviewOffsets({});
  };

  // Background pan + live drag-wire preview
  const handleBgPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (
      (e.target as HTMLElement).closest("[data-grid-node]") ||
      (e.target as HTMLElement).closest("[data-grid-plus]") ||
      (e.target as HTMLElement).closest("[data-grid-port]")
    ) {
      return;
    }
    if (connectingFromId) {
      setConnectingFromId(null);
      setConnectPointerSvg(null);
      return;
    }
    const el = viewportRef.current;
    if (!el) return;
    setIsPanning(true);
    panOriginRef.current = { x: e.clientX, y: e.clientY, sl: el.scrollLeft, st: el.scrollTop };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleBgPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (connectingFromId && viewportRef.current) {
      const rect = viewportRef.current.getBoundingClientRect();
      setConnectPointerSvg({
        x: (e.clientX - rect.left + viewportRef.current.scrollLeft - 24) / zoom,
        y: (e.clientY - rect.top + viewportRef.current.scrollTop - 24) / zoom,
      });
    }
    if (!isPanning || !panOriginRef.current || !viewportRef.current) return;
    viewportRef.current.scrollLeft =
      panOriginRef.current.sl - (e.clientX - panOriginRef.current.x);
    viewportRef.current.scrollTop =
      panOriginRef.current.st - (e.clientY - panOriginRef.current.y);
  };

  const handleBgPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isPanning) {
      setIsPanning(false);
      panOriginRef.current = null;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {}
    }
  };

  const hasTrigger = Boolean((graph.trigger.config.triggerEvent || "").trim());
  const selectedStation = findStationById(graph, selectedStationId) || graph.trigger;
  const triggerNode = layout.nodes[0];
  const isDistantZoom = zoom < 0.52;

  const getNodeBox = (node: MapLayoutNode) => {
    const off = dragPreviewOffsets[node.id];
    return {
      x: node.x + startOffsetX + (off?.dx || 0),
      y: node.y + (off?.dy || 0),
      w: node.width,
      h: node.height,
    };
  };

  const nodeById = useMemo(() => {
    const m = new Map<string, MapLayoutNode>();
    for (const n of layout.nodes) m.set(n.id, n);
    return m;
  }, [layout.nodes]);

  const connectingSourceNode = connectingFromId ? nodeById.get(connectingFromId) : null;

  return (
    <section
      className="awp-fullmap-bay"
      aria-label={`Grid View drafting board — ${graph.name}`}
      data-grid-view-open="true"
    >
      {/* Top Horizontal Machined Brass Pipe Rail + 3 Riveted Mounting Clamps */}
      <div className="relative">
        <div className="awp-brass-pipe-rail" aria-hidden="true" />
        <div className="awp-brass-clamp-row -mt-5" aria-hidden="true">
          <span className="awp-brass-clamp" />
          <span className="awp-brass-clamp" />
          <span className="awp-brass-clamp" />
        </div>
      </div>

      {/* Main Riveted Navy & Brushed-Brass Engineering Drafting Board */}
      <div className="awp-fullmap-frame">
        <CornerRivets />

        {/* 1. UPPER CONTROL RAIL (matches reference: Build on the grid | Undo | Redo ... Find a step | Fit workflow | Auto-arrange | Snap) */}
        <div className="awp-fullmap-topbar">
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <Settings className="w-5 h-5 text-[#ebd094] shrink-0" aria-hidden="true" />
            <h2 className="font-serif text-xl font-semibold text-[#f5df9f] leading-none whitespace-nowrap">
              Build on the grid
            </h2>
            <span className="w-px h-5 bg-[#c8a258]/45" aria-hidden="true" />

            <button
              type="button"
              disabled={!canUndo}
              onClick={onUndo}
              className="awp-rail-btn"
              title="Undo (Ctrl+Z)"
            >
              <Undo2 className="w-3.5 h-3.5 text-[#ebd094]" />
              <span>Undo</span>
            </button>
            <button
              type="button"
              disabled={!canRedo}
              onClick={onRedo}
              className="awp-rail-btn"
              title="Redo (Ctrl+Y)"
            >
              <Redo2 className="w-3.5 h-3.5 text-[#ebd094]" />
              <span>Redo</span>
            </button>

            {selectedIds.size > 1 && (
              <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-[#143058] border border-[#7ce8ff]/60 text-[#8bf0ff]">
                {selectedIds.size} selected (drag to move group)
              </span>
            )}
            {connectingFromId && (
              <span className="text-[11px] font-bold px-2.5 py-0.5 rounded bg-[#1d3b66] border border-[#f5d588] text-[#fff2c9] flex items-center gap-1.5">
                <Link2 className="w-3.5 h-3.5" />
                <span>Click a destination station to connect · Esc to cancel</span>
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Find a step */}
            <div className="relative flex items-center bg-[#040e20] border border-[#c8a258]/60 rounded-full px-3 py-1 min-w-[180px] shadow-inner">
              <Search className="w-3.5 h-3.5 text-[#d6b66f] mr-1.5 shrink-0" aria-hidden="true" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Find a step"
                aria-label="Find a step"
                className="bg-transparent border-0 text-xs text-[#f5efe0] placeholder:text-[#96abc7] outline-none w-full"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="text-[#9eb4d1] hover:text-white cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
              {matchingStationIds && matchingStationIds.size > 0 && (
                <div className="absolute left-0 top-8 z-30 w-68 max-h-56 overflow-y-auto rounded-lg bg-[#08172f] border border-[#c8a258]/75 shadow-2xl p-1.5 space-y-1">
                  {allFlat
                    .filter((f) => matchingStationIds.has(f.station.id))
                    .slice(0, 12)
                    .map((f) => (
                      <button
                        key={f.station.id}
                        type="button"
                        onClick={() => {
                          onSelectStation(f.station.id);
                          scrollNodeIntoView(f.station.id);
                          setSearchQuery("");
                        }}
                        className="w-full text-left px-2.5 py-1.5 rounded hover:bg-[#173561] text-xs text-[#f2eadb] cursor-pointer"
                      >
                        <div className="font-semibold truncate">{f.station.name}</div>
                        <div className="text-[10px] text-[#9eb4d1] truncate">
                          {f.breadcrumb.slice(1).join(" › ")}
                        </div>
                      </button>
                    ))}
                </div>
              )}
            </div>

            {branchNames.length > 0 && (
              <select
                value={branchFilter}
                onChange={(e) => setBranchFilter(e.target.value)}
                aria-label="Filter by branch"
                className="bg-[#0b1e3b] border border-[#c8a258]/55 rounded-md px-2 py-1 text-xs text-[#f3ece0]"
              >
                <option value="all">All branches</option>
                {branchNames.map((bn) => (
                  <option key={bn} value={bn}>
                    Branch: {bn}
                  </option>
                ))}
              </select>
            )}

            <span className="w-px h-5 bg-[#c8a258]/35 hidden sm:inline-block" aria-hidden="true" />

            <button type="button" onClick={fitWorkflow} className="awp-rail-btn">
              <Maximize2 className="w-3.5 h-3.5 text-[#ebd094]" />
              <span>Fit workflow</span>
            </button>

            <button
              type="button"
              onClick={onAutoArrange}
              className="awp-rail-btn"
              title="Auto-arrange blocks into clean non-overlapping rows (undoable)"
            >
              <LayoutGrid className="w-3.5 h-3.5 text-[#ebd094]" />
              <span className="hidden lg:inline">Auto-arrange</span>
            </button>

            <button
              type="button"
              onClick={onToggleSnapToGrid}
              className={`awp-rail-btn ${snapToGrid ? "is-active" : ""}`}
              aria-pressed={snapToGrid}
              title="Toggle Snap to Grid (20px alignment)"
            >
              <GridIcon className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Snap</span>
            </button>

            {/* Compact Zoom & Center Controls */}
            <div className="inline-flex items-center rounded-md bg-[#08162c] border border-[#c8a258]/50 overflow-hidden">
              <button
                type="button"
                onClick={() => onZoomChange(Math.max(0.08, Number((zoom - 0.1).toFixed(2))))}
                className="px-2 py-1 hover:bg-[#173561] cursor-pointer"
                aria-label="Zoom out grid"
              >
                <Minus className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => onZoomChange(1)}
                className="px-2 py-1 text-[11px] font-bold tabular-nums text-[#f3ece0] border-x border-[#c8a258]/35 cursor-pointer"
                title="Reset to 100% actual size"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                onClick={() => onZoomChange(Math.min(1.5, Number((zoom + 0.12).toFixed(2))))}
                className="px-2 py-1 hover:bg-[#173561] cursor-pointer"
                aria-label="Zoom in grid"
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => scrollNodeIntoView(selectedStationId)}
              className="awp-rail-btn px-2"
              title="Center selected step"
              aria-label="Center selected step"
            >
              <Crosshair className="w-3.5 h-3.5 text-[#7ce8ff]" />
            </button>
            <button
              type="button"
              onClick={() => {
                onSelectStation(graph.trigger.id);
                viewportRef.current?.scrollTo({ left: 0, top: 0, behavior: "smooth" });
              }}
              className="awp-rail-btn px-2"
              title="Return to start"
              aria-label="Return to start"
            >
              <Home className="w-3.5 h-3.5 text-[#ebd094]" />
            </button>
          </div>
        </div>

        {/* 2. PRIMARY BLUEPRINT DRAWING SURFACE (+ Optional Shared Docked Mini Map) */}
        <div className="relative flex flex-col lg:flex-row gap-3 px-4 py-3 flex-1 min-h-0">
          <div
            ref={viewportRef}
            className={`awp-fullmap-drafting-well flex-1 !m-0 ${
              isPanning ? "cursor-grabbing" : "cursor-grab"
            }`}
            onPointerDown={handleBgPointerDown}
            onPointerMove={handleBgPointerMove}
            onPointerUp={handleBgPointerUp}
          >
            <CornerRivets />

            {!hasTrigger ? (
              /* Guided Empty Grid Creation Experience (Section 9) */
              <div className="max-w-3xl mx-auto my-8 px-4">
                <div className="rounded-xl bg-[#07162e]/95 border border-[#c8a258]/60 p-5 space-y-4 shadow-2xl">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#c8a258]/30 pb-3">
                    <div className="flex items-center gap-2.5">
                      <Zap className="w-5 h-5 text-[#ebd094]" />
                      <div>
                        <h3 className="font-serif text-lg font-semibold text-[#f7f0e2]">
                          Start building on the grid
                        </h3>
                        <p className="text-xs text-[#b5c6de]">
                          Pick a starting trigger to place your first block on the blueprint.
                        </p>
                      </div>
                    </div>
                    <button type="button" onClick={onAskCroftyHelp} className="awp-rail-btn">
                      <Sparkles className="w-3.5 h-3.5 text-[#ebd094]" />
                      <span>Build with Crofty</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {WORKSHOP_TRIGGER_CATEGORIES.map((cat) => (
                      <div
                        key={cat.id}
                        className="rounded-lg bg-[#0d2242]/90 border border-[#c8a258]/35 p-3 space-y-1.5"
                      >
                        <div className="text-xs font-bold text-[#ecd292]">{cat.category}</div>
                        {cat.triggers.slice(0, 2).map((tr) => (
                          <button
                            key={tr.id}
                            type="button"
                            onClick={() => onQuickSelectTrigger(tr.id, tr.compactLabel, tr.icon)}
                            className="w-full text-left px-2.5 py-1.5 rounded bg-[#07152c] hover:bg-[#173561] border border-[#24426e] text-xs text-[#efe7d8] cursor-pointer"
                          >
                            {tr.label}
                          </button>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div
                className="min-w-full min-h-full flex items-center justify-center p-6"
                style={{
                  width: Math.max(totalSvgWidth * zoom + 36, 360),
                  height: Math.max(totalSvgHeight * zoom + 36, 340),
                }}
              >
                <svg
                  viewBox={`0 0 ${totalSvgWidth} ${totalSvgHeight}`}
                  width={totalSvgWidth * zoom}
                  height={totalSvgHeight * zoom}
                  className="block overflow-visible select-none"
                >
                  <defs>
                    <linearGradient id="gv-brass-pill" x1="0%" y1="0%" x2="0%" y2="100%">
                      <stop offset="0%" stopColor="#f8e5b4" />
                      <stop offset="48%" stopColor="#d8b468" />
                      <stop offset="100%" stopColor="#a78038" />
                    </linearGradient>
                    <linearGradient id="gv-brass-diamond" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#fae9bc" />
                      <stop offset="48%" stopColor="#d9b468" />
                      <stop offset="100%" stopColor="#9f7830" />
                    </linearGradient>
                    <linearGradient id="gv-navy-box" x1="0%" y1="0%" x2="0%" y2="100%">
                      <stop offset="0%" stopColor="#132c52" />
                      <stop offset="100%" stopColor="#07152c" />
                    </linearGradient>
                    <filter id="gv-cyan-glow" x="-40%" y="-40%" width="180%" height="180%">
                      <feDropShadow dx="0" dy="0" stdDeviation="7" floodColor="#6ce9ff" floodOpacity="0.95" />
                    </filter>
                    <marker
                      id="gv-arrow-gold"
                      markerWidth="8"
                      markerHeight="8"
                      refX="6"
                      refY="4"
                      orient="auto"
                    >
                      <path d="M 0 1 L 7 4 L 0 7 Z" fill="#f3dfa8" />
                    </marker>
                  </defs>

                  {/* Start Brass Capsule -> Trigger Arrow */}
                  {triggerNode && (() => {
                    const tb = getNodeBox(triggerNode);
                    return (
                      <g>
                        <rect
                          x="18"
                          y={tb.y + tb.h / 2 - 20}
                          width={startCapsuleW}
                          height="40"
                          rx="20"
                          fill="url(#gv-brass-pill)"
                          stroke="#faeac0"
                          strokeWidth="1.5"
                        />
                        <text
                          x={18 + startCapsuleW / 2}
                          y={tb.y + tb.h / 2 + 5}
                          textAnchor="middle"
                          fontSize="14"
                          fontWeight="800"
                          fill="#0d1729"
                        >
                          Start
                        </text>
                        <line
                          x1={18 + startCapsuleW + 4}
                          y1={tb.y + tb.h / 2}
                          x2={tb.x - 6}
                          y2={tb.y + tb.h / 2}
                          stroke="#f3dfa8"
                          strokeWidth="2.4"
                          markerEnd="url(#gv-arrow-gold)"
                        />
                      </g>
                    );
                  })()}

                  {/* Orthogonal 90° Connectors + Inline Colored YES/NO Pills + Circular Brass `+` Controls */}
                  {layout.edges.map((edge) => {
                    const fromNode = nodeById.get(edge.fromId);
                    const toNode = nodeById.get(edge.toId);
                    if (!fromNode || !toNode) return null;
                    const fb = getNodeBox(fromNode);
                    const tb = getNodeBox(toNode);
                    const x1 = fb.x + fb.w;
                    const y1 = fb.y + fb.h / 2;
                    const x2 = tb.x - 6;
                    const y2 = tb.y + tb.h / 2;

                    const isDimmedByBranch =
                      branchFilter !== "all" && edge.branchLabel && edge.branchLabel !== branchFilter;
                    const isInsertionActive = selectedInsertion?.edgeId === edge.id;
                    const isSimVisited =
                      simulationTrace?.visitedStationIds.includes(edge.fromId) &&
                      simulationTrace?.visitedStationIds.includes(edge.toId);

                    const bendX = Math.round(x1 + Math.min(30, Math.max(14, (x2 - x1) * 0.2)));
                    const d =
                      Math.abs(y1 - y2) < 2
                        ? `M ${x1} ${y1} L ${x2} ${y2}`
                        : `M ${x1} ${y1} L ${bendX} ${y1} L ${bendX} ${y2} L ${x2} ${y2}`;

                    const hasBranchBadge = Boolean(edge.branchLabel && !isDistantZoom);
                    const pillX = hasBranchBadge ? Math.round(bendX + 42) : bendX;
                    const plusX = hasBranchBadge
                      ? Math.round((pillX + 34 + x2) / 2)
                      : Math.round((x1 + x2) / 2);
                    const plusY = y2;

                    const pillFill =
                      edge.branchTone === "yes"
                        ? "#1f7a44"
                        : edge.branchTone === "no"
                          ? "#1f5394"
                          : edge.branchTone === "gold"
                            ? "#b68e42"
                            : "#233c63";

                    return (
                      <g key={edge.id} opacity={isDimmedByBranch ? 0.2 : 1}>
                        <path
                          d={d}
                          fill="none"
                          stroke={
                            isInsertionActive || isSimVisited ? "#7ce8ff" : "#f3dfa8"
                          }
                          strokeWidth={isInsertionActive || isSimVisited ? 3.2 : 2.3}
                          markerEnd="url(#gv-arrow-gold)"
                        />

                        {/* Branch Label Pill (YES / NO / Multi-Outcome) */}
                        {hasBranchBadge && edge.branchLabel && (
                          <g transform={`translate(${pillX}, ${y2})`}>
                            <rect
                              x="-32"
                              y="-12"
                              width="64"
                              height="24"
                              rx="6"
                              fill={pillFill}
                              stroke="#e6cc8c"
                              strokeWidth="1.2"
                            />
                            <text
                              x="0"
                              y="4"
                              textAnchor="middle"
                              fontSize="11"
                              fontWeight="800"
                              fill="#ffffff"
                            >
                              {edge.branchLabel.slice(0, 9)}
                            </text>
                          </g>
                        )}

                        {/* Circular Brushed-Brass `+` Insertion Control directly along connector (Section 11) */}
                        {canEdit && edge.insertionTarget && !isDistantZoom && (
                          <g
                            transform={`translate(${plusX}, ${plusY})`}
                            data-grid-plus={edge.id}
                            data-grid-plus-after={edge.afterStationName || ""}
                            className="cursor-pointer"
                            filter={isInsertionActive ? "url(#gv-cyan-glow)" : undefined}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedInsertion({
                                target: edge.insertionTarget!,
                                afterStationName: edge.afterStationName || "previous step",
                                edgeId: edge.id,
                              });
                            }}
                          >
                            <circle
                              r={isInsertionActive ? 17 : 12.5}
                              fill="url(#gv-brass-pill)"
                              stroke={isInsertionActive ? "#9ff3ff" : "#5a3f12"}
                              strokeWidth={isInsertionActive ? 2.8 : 1.5}
                            />
                            <path
                              d={
                                isInsertionActive
                                  ? "M -6 0 L 6 0 M 0 -6 L 0 6"
                                  : "M -4.5 0 L 4.5 0 M 0 -4.5 L 0 4.5"
                              }
                              stroke="#0e182b"
                              strokeWidth={isInsertionActive ? 2.6 : 2.1}
                              strokeLinecap="round"
                            />
                          </g>
                        )}
                      </g>
                    );
                  })}

                  {/* Temporary Drag-to-Connect Preview Line */}
                  {connectingSourceNode && connectPointerSvg && (() => {
                    const sb = getNodeBox(connectingSourceNode);
                    return (
                      <line
                        x1={sb.x + sb.w}
                        y1={sb.y + sb.h / 2}
                        x2={connectPointerSvg.x}
                        y2={connectPointerSvg.y}
                        stroke="#7ce8ff"
                        strokeWidth="2.5"
                        strokeDasharray="6 4"
                      />
                    );
                  })()}

                  {/* Interactive Flowchart Station Nodes */}
                  {layout.nodes.map((node) => {
                    const box = getNodeBox(node);
                    const isSelected = selectedIds.has(node.id) || node.id === selectedStationId;
                    const isSearchMatch = !matchingStationIds || matchingStationIds.has(node.id);
                    const isBranchMatch =
                      branchFilter === "all" || !node.branchLabel || node.branchLabel === branchFilter;
                    const dimmed = !isSearchMatch || !isBranchMatch;
                    const isSimActive = simulationTrace?.currentStationId === node.id;
                    const isConnectCandidate =
                      Boolean(connectingFromId) &&
                      connectingFromId !== node.id &&
                      node.kind !== "trigger";

                    if (node.kind === "decision") {
                      const cx = box.x + box.w / 2;
                      const cy = box.y + box.h / 2;
                      const rx = Math.max(box.w * 0.56, 62);
                      const ry = Math.max(box.h * 0.64, 48);
                      const pts = `${cx},${cy - ry} ${cx + rx},${cy} ${cx},${cy + ry} ${cx - rx},${cy}`;
                      const isCollapsed = collapsedDecisionIds.has(node.id);

                      return (
                        <g
                          key={node.id}
                          data-grid-node={node.id}
                          data-station-kind="decision"
                          opacity={dimmed ? 0.24 : 1}
                          filter={isSelected || isSimActive ? "url(#gv-cyan-glow)" : undefined}
                          className="cursor-move"
                          onPointerDown={(e) => handleNodePointerDown(e, node)}
                          onPointerMove={handleNodePointerMove}
                          onPointerUp={handleNodePointerUp}
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            setCollapsedDecisionIds((prev) => {
                              const next = new Set(prev);
                              if (next.has(node.id)) next.delete(node.id);
                              else next.add(node.id);
                              return next;
                            });
                          }}
                        >
                          <polygon
                            points={pts}
                            fill="url(#gv-brass-diamond)"
                            stroke={
                              isSelected || isSimActive || isConnectCandidate
                                ? "#8bf0ff"
                                : "#fae9bc"
                            }
                            strokeWidth={isSelected || isSimActive ? 3.5 : 1.8}
                          />
                          <circle cx={cx} cy={cy - ry + 9} r="2.2" fill="#5e4315" />
                          <circle cx={cx} cy={cy + ry - 9} r="2.2" fill="#5e4315" />
                          <circle cx={cx - rx + 11} cy={cy} r="2.2" fill="#5e4315" />
                          <circle cx={cx + rx - 11} cy={cy} r="2.2" fill="#5e4315" />
                          <text
                            x={cx}
                            y={cy + (isDistantZoom ? 4 : -2)}
                            textAnchor="middle"
                            fontSize={isDistantZoom ? "13" : "12.5"}
                            fontWeight="800"
                            fill="#0f1829"
                          >
                            {node.label.slice(0, isDistantZoom ? 10 : 18)}
                          </text>
                          {!isDistantZoom && (
                            <text x={cx} y={cy + 14} textAnchor="middle" fontSize="9.5" fill="#3a2a0d">
                              {isCollapsed ? "Collapsed (dbl-click)" : node.sublabel}
                            </text>
                          )}
                          {(node.hasError || node.hasWarning || node.collapsedHasIssue) && (
                            <g transform={`translate(${cx + rx - 10}, ${cy - ry + 18})`}>
                              <circle
                                r="9"
                                fill={node.hasError ? "#ef4444" : "#f5b942"}
                                stroke="#07152c"
                                strokeWidth="1.6"
                              />
                              <text
                                x="0"
                                y="3.5"
                                textAnchor="middle"
                                fontSize="11"
                                fontWeight="900"
                                fill={node.hasError ? "#fff" : "#111"}
                              >
                                !
                              </text>
                            </g>
                          )}
                        </g>
                      );
                    }

                    if (node.kind === "end") {
                      return (
                        <g
                          key={node.id}
                          data-grid-node={node.id}
                          opacity={dimmed ? 0.24 : 1}
                          filter={isSelected ? "url(#gv-cyan-glow)" : undefined}
                          className="cursor-move"
                          onPointerDown={(e) => handleNodePointerDown(e, node)}
                          onPointerMove={handleNodePointerMove}
                          onPointerUp={handleNodePointerUp}
                        >
                          <rect
                            x={box.x}
                            y={box.y + 8}
                            width={Math.min(box.w, 118)}
                            height="40"
                            rx="20"
                            fill="url(#gv-brass-pill)"
                            stroke={isSelected ? "#8bf0ff" : "#fae9bc"}
                            strokeWidth={isSelected ? 3 : 1.6}
                          />
                          <text
                            x={box.x + Math.min(box.w, 118) / 2}
                            y={box.y + 33}
                            textAnchor="middle"
                            fontSize="13"
                            fontWeight="800"
                            fill="#0d1729"
                          >
                            {node.label.slice(0, 14)}
                          </text>
                        </g>
                      );
                    }

                    const showTrailingPlusAndEnd = terminalNodeIds.has(node.id);
                    const trailEdgeId = `trail-${node.id}`;
                    const isTrailActive = selectedInsertion?.edgeId === trailEdgeId;

                    return (
                      <g
                        key={node.id}
                        data-grid-node={node.id}
                        data-station-kind={node.kind}
                        opacity={dimmed ? 0.24 : 1}
                      >
                        <g
                          className="cursor-move"
                          onPointerDown={(e) => handleNodePointerDown(e, node)}
                          onPointerMove={handleNodePointerMove}
                          onPointerUp={handleNodePointerUp}
                        >
                          <rect
                            x={box.x}
                            y={box.y}
                            width={box.w}
                            height={box.h}
                            rx="8"
                            fill="url(#gv-navy-box)"
                            stroke={
                              isSelected || isSimActive || isConnectCandidate
                                ? "#8bf0ff"
                                : node.hasError
                                  ? "#ef5555"
                                  : node.hasWarning
                                    ? "#f5b942"
                                    : "#dfc07a"
                            }
                            strokeWidth={isSelected || isSimActive ? 3 : 1.8}
                            filter={isSelected || isSimActive ? "url(#gv-cyan-glow)" : undefined}
                          />
                          <text
                            x={box.x + box.w / 2}
                            y={box.y + (isDistantZoom ? box.h / 2 + 5 : 26)}
                            textAnchor="middle"
                            fontSize={isDistantZoom ? "13" : "12.5"}
                            fontWeight="700"
                            fill="#f6f1e4"
                          >
                            {node.label.slice(0, isDistantZoom ? 14 : 21)}
                          </text>
                          {!isDistantZoom && node.sublabel && (
                            <text
                              x={box.x + box.w / 2}
                              y={box.y + 43}
                              textAnchor="middle"
                              fontSize="10"
                              fill="#a4b8d4"
                            >
                              {node.sublabel.slice(0, 24)}
                            </text>
                          )}

                          {/* Small Brass Connection Port on right edge for drag/click-to-connect (Section 10) */}
                          {canEdit && !isDistantZoom && (
                            <circle
                              cx={box.x + box.w}
                              cy={box.y + box.h / 2}
                              r="5"
                              fill="#ecd08b"
                              stroke="#3b290b"
                              strokeWidth="1.2"
                              data-grid-port={node.id}
                              className="cursor-crosshair"
                              onClick={(e) => {
                                e.stopPropagation();
                                setConnectingFromId((cur) => (cur === node.id ? null : node.id));
                                toast.info(`Connecting from "${node.label}" — click any destination block to link.`);
                              }}
                            />
                          )}

                          {(node.hasError || node.hasWarning) && (
                            <g transform={`translate(${box.x + box.w - 4}, ${box.y + 4})`}>
                              <circle
                                r="8"
                                fill={node.hasError ? "#ef4444" : "#f5b942"}
                                stroke="#07152c"
                                strokeWidth="1.5"
                              />
                              <text
                                x="0"
                                y="3.5"
                                textAnchor="middle"
                                fontSize="10"
                                fontWeight="900"
                                fill={node.hasError ? "#fff" : "#111"}
                              >
                                !
                              </text>
                            </g>
                          )}
                        </g>

                        {/* Trailing brass `+` insertion control + Brass End terminal capsule (matches reference!) */}
                        {showTrailingPlusAndEnd && (
                          <g>
                            <line
                              x1={box.x + box.w + 5}
                              y1={box.y + box.h / 2}
                              x2={box.x + box.w + 76}
                              y2={box.y + box.h / 2}
                              stroke={isTrailActive ? "#7ce8ff" : "#f3dfa8"}
                              strokeWidth="2.2"
                              markerEnd="url(#gv-arrow-gold)"
                            />
                            {canEdit && node.appendInsertionTarget && !isDistantZoom && (
                              <g
                                transform={`translate(${box.x + box.w + 38}, ${box.y + box.h / 2})`}
                                data-grid-plus={trailEdgeId}
                                className="cursor-pointer"
                                filter={isTrailActive ? "url(#gv-cyan-glow)" : undefined}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedInsertion({
                                    target: node.appendInsertionTarget!,
                                    afterStationName: node.label,
                                    edgeId: trailEdgeId,
                                  });
                                }}
                              >
                                <circle
                                  r={isTrailActive ? 17 : 12.5}
                                  fill="url(#gv-brass-pill)"
                                  stroke={isTrailActive ? "#9ff3ff" : "#5a3f12"}
                                  strokeWidth={isTrailActive ? 2.8 : 1.5}
                                />
                                <path
                                  d="M -4.5 0 L 4.5 0 M 0 -4.5 L 0 4.5"
                                  stroke="#0e182b"
                                  strokeWidth="2.1"
                                  strokeLinecap="round"
                                />
                              </g>
                            )}
                            <rect
                              x={box.x + box.w + 82}
                              y={box.y + box.h / 2 - 18}
                              width="76"
                              height="36"
                              rx="18"
                              fill="url(#gv-brass-pill)"
                              stroke="#fae9bc"
                              strokeWidth="1.4"
                            />
                            <text
                              x={box.x + box.w + 120}
                              y={box.y + box.h / 2 + 5}
                              textAnchor="middle"
                              fontSize="13"
                              fontWeight="800"
                              fill="#0d1729"
                            >
                              End
                            </text>
                          </g>
                        )}
                      </g>
                    );
                  })}
                </svg>
              </div>
            )}
          </div>

          {/* Shared Docked Mini Map works identically in Grid View (Section 14)! */}
          {miniMapDocked && (
            <div className="lg:w-[388px] shrink-0 flex flex-col">{miniMapDocked}</div>
          )}
        </div>

        {/* 3. LOWER 6-KEY ENGINEERING TOOL RAIL (matches reference: Action | Wait | Decision | Approval | Ask Crofty | End) */}
        <div className="awp-grid-tool-rail" role="toolbar" aria-label="Grid View station tools">
          {GRID_TOOLS.map(({ kind, label, Icon }) => {
            const isActive = Boolean(selectedInsertion) && insertionKind === kind;
            return (
              <button
                key={kind}
                type="button"
                disabled={!canEdit}
                onClick={() => handleSelectToolKey(kind)}
                data-grid-tool={kind}
                className={`awp-grid-tool-key ${isActive ? "is-active" : ""}`}
              >
                {isActive && <CornerRivets small />}
                <Icon className="w-4 h-4 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* 4. LOWER SMOOTH WARM-IVORY CONFIGURATION STRIP (Section 11 & 16 — matches reference!) */}
        <div className="awp-grid-ivory-strip" data-grid-config-strip="true">
          {selectedInsertion ? (
            /* ── INSERTION CONFIGURATION MODE (e.g. "Insert a wait after Email parent | [4] [Hours] | Cancel | Insert step") ── */
            <>
              <div className="flex flex-wrap items-center gap-3 min-w-0">
                <span className="font-serif text-base font-bold text-[#0f192e]">
                  Insert{" "}
                  {insertionKind === "action"
                    ? "an action"
                    : insertionKind === "approval"
                      ? "an approval"
                      : insertionKind === "end"
                        ? "an end point"
                        : insertionKind === "crofty"
                          ? "a Crofty step"
                          : `a ${insertionKind}`}{" "}
                  after <span className="text-[#1b3a6b]">{selectedInsertion.afterStationName}</span>
                </span>

                {insertionKind === "wait" && (
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={1}
                      value={quickWaitValue}
                      onChange={(e) => setQuickWaitValue(Math.max(1, Number(e.target.value || 1)))}
                      aria-label="Wait duration"
                      className="awp-ivory-input w-20 text-center font-bold py-1.5"
                    />
                    <select
                      value={quickWaitUnit}
                      onChange={(e) => setQuickWaitUnit(e.target.value as any)}
                      aria-label="Wait unit"
                      className="awp-ivory-select py-1.5 min-w-[110px]"
                    >
                      <option value="minutes">Minutes</option>
                      <option value="hours">Hours</option>
                      <option value="days">Days</option>
                      <option value="weeks">Weeks</option>
                    </select>
                  </div>
                )}

                {insertionKind === "action" && (
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={quickActionSubtype}
                      onChange={(e) => setQuickActionSubtype(e.target.value as any)}
                      aria-label="Action type"
                      className="awp-ivory-select py-1.5 text-xs"
                    >
                      <option value="create_task">Create task</option>
                      <option value="send_email">Send email</option>
                      <option value="assign_smart_file">Assign Smart File</option>
                    </select>
                    <input
                      type="text"
                      value={quickName}
                      onChange={(e) => setQuickName(e.target.value)}
                      placeholder="Station name (e.g. Create call task)"
                      className="awp-ivory-input py-1.5 text-xs w-56"
                    />
                  </div>
                )}

                {(insertionKind === "decision" ||
                  insertionKind === "approval" ||
                  insertionKind === "crofty" ||
                  insertionKind === "end") && (
                  <input
                    type="text"
                    value={quickName}
                    onChange={(e) => setQuickName(e.target.value)}
                    placeholder={
                      insertionKind === "decision"
                        ? "Decision question (e.g. Link received?)"
                        : insertionKind === "approval"
                          ? "Approval title (e.g. Advocate review)"
                          : insertionKind === "crofty"
                            ? "Crofty task label"
                            : "Completion label (e.g. Complete line)"
                    }
                    className="awp-ivory-input py-1.5 text-xs w-64"
                  />
                )}
              </div>

              <div className="flex items-center gap-2.5 ml-auto">
                <button
                  type="button"
                  onClick={() => setSelectedInsertion(null)}
                  className="awp-ivory-cancel-btn"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!canEdit}
                  onClick={handleConfirmGridInsert}
                  className="awp-ivory-apply-btn"
                >
                  Insert step
                </button>
              </div>
            </>
          ) : (
            /* ── SELECTED STATION COMPACT STRIP + ONE-CLICK EXPAND TO SHARED WORKBENCH ── */
            <>
              <div className="flex flex-wrap items-center gap-3 min-w-0">
                <span className="font-serif text-base font-bold text-[#0f192e]">
                  Selected {selectedStation.kind}:{" "}
                  <span className="text-[#1b3a6b]">
                    {selectedStation.kind === "decision"
                      ? selectedStation.config.question || selectedStation.name
                      : selectedStation.name}
                  </span>
                </span>
                <span className="text-xs text-[#4b5870] hidden md:inline">
                  Click any brass <strong>+</strong> along a wire to insert · Drag blocks to arrange layout without changing execution.
                </span>
                {issues.some((i) => i.stationId === selectedStation.id) && (
                  <button
                    type="button"
                    onClick={onJumpToNextIssue}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#9a4d09] bg-[#fff0c4] border border-[#d69e2e] px-2 py-0.5 rounded cursor-pointer"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>Needs attention</span>
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 ml-auto">
                {canEdit && selectedStation.kind !== "trigger" && (
                  <>
                    <button
                      type="button"
                      onClick={() => onDuplicateStation(selectedStation.id)}
                      className="awp-ivory-cancel-btn px-3 py-1.5 text-xs inline-flex items-center gap-1"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Duplicate</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveStation(selectedStation.id)}
                      className="awp-ivory-cancel-btn px-3 py-1.5 text-xs text-[#991b1b] border-[#d6a3a3] inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove</span>
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={onOpenFullWorkbench}
                  className="awp-ivory-apply-btn text-xs px-4 py-1.5"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Configure station</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Bottom Horizontal Machined Brass Pipe Rail + 3 Riveted Support Brackets */}
      <div className="relative">
        <div className="awp-brass-clamp-row -mb-5" aria-hidden="true">
          <span className="awp-brass-clamp" />
          <span className="awp-brass-clamp" />
          <span className="awp-brass-clamp" />
        </div>
        <div className="awp-brass-pipe-rail" aria-hidden="true" />
      </div>
    </section>
  );
}
