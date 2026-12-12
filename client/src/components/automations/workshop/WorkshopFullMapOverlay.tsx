/**
 * client/src/components/automations/workshop/WorkshopFullMapOverlay.tsx
 *
 * Phase 2 — Viewing State 3: In-Workshop Full Map Blueprint Experience (`PG-013-MAP`).
 * Matches approved reference `media_1797045473516_1110b392.jpg`:
 *  - Renders directly INSIDE the Assembly Workshop below the Workflow ID rail
 *    (preserving Header, 5-Tab Navigation Rail, and Workflow Identification Rail!)
 *  - Twin horizontal brushed-brass mounting pipe rails + 3 riveted brass clamps top & bottom
 *  - Top Blueprint Toolbar: ⚙ Full Map | <Workflow Name> | 🔍 Find a step | Next issue › | Back to workshop
 *  - Center Blueprint Grid Well with 4 corner brass pins + classic Waypoint flowchart:
 *      • Brushed-brass rounded capsule Start & End pills
 *      • Deep-navy rounded rectangular stations with brushed-brass border
 *      • Riveted beveled brushed-brass Decision diamonds (cool-cyan glow when selected!)
 *      • Orthogonal 90° elbow champagne-gold arrows + inline emerald YES / sapphire NO pills
 *  - Bottom Control & Selection Rail:
 *      • [ − | 100% | + ] | [ Fit workflow ] | [ Return to start ] | Branch filter
 *      • [ Selected <kind> • <name> | Edit in workshop ]
 */

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronRight,
  Minus,
  Plus,
  Search,
  Settings,
  X,
} from "lucide-react";
import {
  computeWorkshopSchematicLayout,
  findStationById,
  flattenAllStations,
  type WorkshopValidationIssue,
  type WorkshopWorkflowGraph,
} from "@shared/automationWorkshopGraph";
import { CornerRivets } from "../factory-floor/FactoryHardwarePrimitives";

export interface WorkshopFullMapOverlayProps {
  graph: WorkshopWorkflowGraph;
  issues: WorkshopValidationIssue[];
  selectedStationId: string;
  onEditInWorkshop: (stationId: string) => void;
  onClose: () => void;
}

const KIND_READABLE: Record<string, string> = {
  trigger: "trigger",
  action: "action",
  wait: "wait",
  decision: "decision",
  approval: "approval",
  crofty: "Crofty job",
  end: "completion",
};

export function WorkshopFullMapOverlay({
  graph,
  issues,
  selectedStationId,
  onEditInWorkshop,
  onClose,
}: WorkshopFullMapOverlayProps) {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [searchQuery, setSearchQuery] = useState("");
  const [branchFilter, setBranchFilter] = useState<string>("all");
  const [collapsedDecisionIds, setCollapsedDecisionIds] = useState<Set<string>>(new Set());
  const [focusedStationId, setFocusedStationId] = useState<string>(selectedStationId);
  const [issueIdx, setIssueIdx] = useState(0);
  const [isPanning, setIsPanning] = useState(false);
  const panOriginRef = useRef<{ x: number; y: number; sl: number; st: number } | null>(null);

  const layout = useMemo(
    () => computeWorkshopSchematicLayout(graph, issues, collapsedDecisionIds),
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

  const focusedStation = useMemo(
    () => findStationById(graph, focusedStationId) || graph.trigger,
    [graph, focusedStationId]
  );

  // Add visual Start capsule left of trigger and End capsules after terminal nodes for crisp old-school flowchart clarity
  const startCapsuleW = 94;
  const startOffsetX = startCapsuleW + 44;
  const terminalNodeIds = useMemo(() => {
    const outgoing = new Set(layout.edges.map((e) => e.fromId));
    return new Set(
      layout.nodes
        .filter((n) => !outgoing.has(n.id) && n.kind !== "end" && n.kind !== "decision")
        .map((n) => n.id)
    );
  }, [layout]);

  const totalSvgWidth = layout.width + startOffsetX + 140;
  const totalSvgHeight = Math.max(360, layout.height + 40);

  const scrollNodeIntoView = (nodeId: string, overrideZoom?: number) => {
    const node = layout.nodes.find((n) => n.id === nodeId);
    const el = scrollContainerRef.current;
    if (!node || !el) return;
    const z = overrideZoom ?? zoom;
    el.scrollTo({
      left: Math.max(0, (node.x + startOffsetX) * z - el.clientWidth * 0.42),
      top: Math.max(0, node.y * z - el.clientHeight * 0.42),
      behavior: "smooth",
    });
  };

  const fitWorkflow = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const availW = Math.max(320, el.clientWidth - 48);
    const availH = Math.max(240, el.clientHeight - 48);
    const scaleW = availW / Math.max(1, totalSvgWidth);
    const scaleH = availH / Math.max(1, totalSvgHeight);
    const next = Math.max(0.28, Math.min(1.08, Math.min(scaleW, scaleH)));
    setZoom(Number(next.toFixed(2)));
    el.scrollTo({ left: 0, top: 0, behavior: "smooth" });
  };

  const returnToStart = () => {
    setFocusedStationId(graph.trigger.id);
    const el = scrollContainerRef.current;
    el?.scrollTo({ left: 0, top: 0, behavior: "smooth" });
  };

  const handleNextIssue = () => {
    if (issues.length === 0) return;
    const target = issues[issueIdx % issues.length];
    setIssueIdx((i) => (i + 1) % issues.length);
    setFocusedStationId(target.stationId);
    scrollNodeIntoView(target.stationId);
  };

  const toggleCollapseDecision = (id: string) => {
    setCollapsedDecisionIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const handlePanStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("[data-fullmap-node]")) return;
    const el = scrollContainerRef.current;
    if (!el) return;
    setIsPanning(true);
    panOriginRef.current = { x: e.clientX, y: e.clientY, sl: el.scrollLeft, st: el.scrollTop };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePanMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isPanning || !panOriginRef.current || !scrollContainerRef.current) return;
    scrollContainerRef.current.scrollLeft =
      panOriginRef.current.sl - (e.clientX - panOriginRef.current.x);
    scrollContainerRef.current.scrollTop =
      panOriginRef.current.st - (e.clientY - panOriginRef.current.y);
  };

  const handlePanEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isPanning) {
      setIsPanning(false);
      panOriginRef.current = null;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {}
    }
  };

  const isDistantZoom = zoom < 0.52;
  const triggerNode = layout.nodes[0];
  const focusedDisplayName =
    focusedStation.kind === "decision"
      ? focusedStation.config.question || focusedStation.name
      : focusedStation.name;

  return (
    <section
      className="awp-fullmap-bay"
      aria-label={`Full Map Schematic — ${graph.name}`}
      data-fullmap-open="true"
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

      {/* Main Riveted Navy & Brushed-Brass Blueprint Frame */}
      <div className="awp-fullmap-frame">
        <CornerRivets />

        {/* 1. Top Blueprint Header Toolbar (matches reference exactly!) */}
        <div className="awp-fullmap-topbar">
          <div className="flex flex-wrap items-center gap-3 min-w-0">
            <Settings className="w-6 h-6 text-[#ebd094] shrink-0" aria-hidden="true" />
            <h2 className="font-serif text-2xl font-semibold text-[#f5df9f] leading-none">
              Full Map
            </h2>
            <span className="w-px h-6 bg-[#c8a258]/45" aria-hidden="true" />
            <span className="font-serif text-lg font-medium text-[#f3ece0] truncate max-w-[340px]">
              {graph.name}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Find a step search pill */}
            <div className="relative flex items-center bg-[#040e20] border border-[#c8a258]/60 rounded-full px-3.5 py-1.5 min-w-[200px] shadow-inner">
              <Search className="w-4 h-4 text-[#d6b66f] mr-2 shrink-0" aria-hidden="true" />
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

              {/* Instant search match popover */}
              {matchingStationIds && matchingStationIds.size > 0 && (
                <div className="absolute left-0 top-9 z-30 w-72 max-h-56 overflow-y-auto rounded-lg bg-[#08172f] border border-[#c8a258]/75 shadow-2xl p-1.5 space-y-1">
                  {allFlat
                    .filter((f) => matchingStationIds.has(f.station.id))
                    .slice(0, 12)
                    .map((f) => (
                      <button
                        key={f.station.id}
                        type="button"
                        onClick={() => {
                          setFocusedStationId(f.station.id);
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
                aria-label="Follow branch"
                className="bg-[#0b1e3b] border border-[#c8a258]/55 rounded-md px-2.5 py-1.5 text-xs text-[#f3ece0]"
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

            <button
              type="button"
              disabled={issues.length === 0}
              onClick={handleNextIssue}
              className="af-navy-btn text-xs py-1.5 px-3.5"
              title={
                issues.length > 0
                  ? `Jump to next issue (${issues.length} found)`
                  : "No validation issues detected"
              }
            >
              <span>Next issue{issues.length > 0 ? ` (${issues.length})` : ""}</span>
              <ChevronRight className="w-3.5 h-3.5 text-[#ebd094]" />
            </button>

            <button
              type="button"
              onClick={onClose}
              className="af-brass-btn text-xs py-2 px-4"
            >
              <CornerRivets small />
              <span>Back to workshop</span>
            </button>
          </div>
        </div>

        {/* 2. Center Blueprint Drafting Grid Well */}
        <div
          ref={scrollContainerRef}
          className={`awp-fullmap-drafting-well ${isPanning ? "cursor-grabbing" : "cursor-grab"}`}
          onPointerDown={handlePanStart}
          onPointerMove={handlePanMove}
          onPointerUp={handlePanEnd}
        >
          {/* Four Decorative Brass Blueprint Corner Pins */}
          <CornerRivets />

          <div
            className="min-w-full min-h-full flex items-center justify-center p-6"
            style={{
              width: Math.max(totalSvgWidth * zoom + 48, 760),
              height: Math.max(totalSvgHeight * zoom + 48, 390),
            }}
          >
            <svg
              viewBox={`0 0 ${totalSvgWidth} ${totalSvgHeight}`}
              width={totalSvgWidth * zoom}
              height={totalSvgHeight * zoom}
              className="block overflow-visible"
            >
              <defs>
                <linearGradient id="fm-brass-pill" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#f8e5b4" />
                  <stop offset="48%" stopColor="#d8b468" />
                  <stop offset="100%" stopColor="#a78038" />
                </linearGradient>
                <linearGradient id="fm-brass-diamond" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#fae9bc" />
                  <stop offset="48%" stopColor="#d9b468" />
                  <stop offset="100%" stopColor="#9f7830" />
                </linearGradient>
                <linearGradient id="fm-navy-box" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#12294c" />
                  <stop offset="100%" stopColor="#07152c" />
                </linearGradient>
                <filter id="fm-cyan-glow" x="-30%" y="-30%" width="160%" height="160%">
                  <feDropShadow dx="0" dy="0" stdDeviation="6" floodColor="#68e6ff" floodOpacity="0.88" />
                </filter>
                <marker
                  id="fm-arrow-champagne"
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
              {triggerNode && (
                <g>
                  <rect
                    x="18"
                    y={triggerNode.y + triggerNode.height / 2 - 20}
                    width={startCapsuleW}
                    height="40"
                    rx="20"
                    fill="url(#fm-brass-pill)"
                    stroke="#faeac0"
                    strokeWidth="1.5"
                  />
                  <text
                    x={18 + startCapsuleW / 2}
                    y={triggerNode.y + triggerNode.height / 2 + 5}
                    textAnchor="middle"
                    fontSize="14"
                    fontWeight="800"
                    fill="#0d1729"
                  >
                    Start
                  </text>
                  <line
                    x1={18 + startCapsuleW + 4}
                    y1={triggerNode.y + triggerNode.height / 2}
                    x2={triggerNode.x + startOffsetX - 6}
                    y2={triggerNode.y + triggerNode.height / 2}
                    stroke="#f3dfa8"
                    strokeWidth="2.4"
                    markerEnd="url(#fm-arrow-champagne)"
                  />
                </g>
              )}

              {/* Orthogonal 90° Elbow Blueprint Connectors + Inline Colored YES/NO Pills */}
              {layout.edges.map((edge) => {
                const isDimmedByBranch =
                  branchFilter !== "all" && edge.branchLabel && edge.branchLabel !== branchFilter;
                const x1 = edge.x1 + startOffsetX;
                const y1 = edge.y1;
                const x2 = edge.x2 + startOffsetX - 6;
                const y2 = edge.y2;
                const bendX = Math.round(x1 + Math.min(34, (x2 - x1) * 0.32));
                const d =
                  Math.abs(y1 - y2) < 2
                    ? `M ${x1} ${y1} L ${x2} ${y2}`
                    : `M ${x1} ${y1} L ${bendX} ${y1} L ${bendX} ${y2} L ${x2} ${y2}`;

                const pillX = Math.round((bendX + x2) / 2);
                const pillFill =
                  edge.branchTone === "yes"
                    ? "#1f7a44"
                    : edge.branchTone === "no"
                      ? "#1f5394"
                      : edge.branchTone === "gold"
                        ? "#b68e42"
                        : "#233c63";

                return (
                  <g key={edge.id} opacity={isDimmedByBranch ? 0.2 : 0.96}>
                    <path
                      d={d}
                      fill="none"
                      stroke="#f3dfa8"
                      strokeWidth="2.4"
                      markerEnd="url(#fm-arrow-champagne)"
                    />
                    {edge.branchLabel && !isDistantZoom && (
                      <g transform={`translate(${pillX - 6}, ${y2})`}>
                        <rect
                          x="-34"
                          y="-12"
                          width="68"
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
                          {edge.branchLabel.slice(0, 10)}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}

              {/* Classic Waypoint Blueprint Nodes */}
              {layout.nodes.map((node) => {
                const nx = node.x + startOffsetX;
                const ny = node.y;
                const isSelected = node.id === focusedStationId;
                const isSearchMatch = !matchingStationIds || matchingStationIds.has(node.id);
                const isBranchMatch =
                  branchFilter === "all" || !node.branchLabel || node.branchLabel === branchFilter;
                const dimmed = !isSearchMatch || !isBranchMatch;

                if (node.kind === "decision") {
                  const cx = nx + node.width / 2;
                  const cy = ny + node.height / 2;
                  const rx = Math.max(node.width * 0.56, 62);
                  const ry = Math.max(node.height * 0.64, 48);
                  const pts = `${cx},${cy - ry} ${cx + rx},${cy} ${cx},${cy + ry} ${cx - rx},${cy}`;
                  const isCollapsed = collapsedDecisionIds.has(node.id);

                  return (
                    <g
                      key={node.id}
                      data-fullmap-node={node.id}
                      opacity={dimmed ? 0.24 : 1}
                      filter={isSelected ? "url(#fm-cyan-glow)" : undefined}
                      className="cursor-pointer"
                      onClick={() => setFocusedStationId(node.id)}
                      onDoubleClick={() => toggleCollapseDecision(node.id)}
                    >
                      <polygon
                        points={pts}
                        fill="url(#fm-brass-diamond)"
                        stroke={isSelected ? "#8bf0ff" : "#fae9bc"}
                        strokeWidth={isSelected ? 3.5 : 1.8}
                      />
                      {/* Micro brass rivets inside diamond corners */}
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
                    </g>
                  );
                }

                if (node.kind === "end") {
                  return (
                    <g
                      key={node.id}
                      data-fullmap-node={node.id}
                      opacity={dimmed ? 0.24 : 1}
                      filter={isSelected ? "url(#fm-cyan-glow)" : undefined}
                      className="cursor-pointer"
                      onClick={() => setFocusedStationId(node.id)}
                    >
                      <rect
                        x={nx}
                        y={ny + 8}
                        width={Math.min(node.width, 118)}
                        height="40"
                        rx="20"
                        fill="url(#fm-brass-pill)"
                        stroke={isSelected ? "#8bf0ff" : "#fae9bc"}
                        strokeWidth={isSelected ? 3 : 1.6}
                      />
                      <text
                        x={nx + Math.min(node.width, 118) / 2}
                        y={ny + 33}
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

                const showTerminalEnd = terminalNodeIds.has(node.id);

                return (
                  <g
                    key={node.id}
                    data-fullmap-node={node.id}
                    opacity={dimmed ? 0.24 : 1}
                    className="cursor-pointer"
                    onClick={() => setFocusedStationId(node.id)}
                  >
                    <rect
                      x={nx}
                      y={ny}
                      width={node.width}
                      height={node.height}
                      rx="8"
                      fill="url(#fm-navy-box)"
                      stroke={
                        isSelected
                          ? "#8bf0ff"
                          : node.hasError
                            ? "#ef5555"
                            : node.hasWarning
                              ? "#f5b942"
                              : "#dfc07a"
                      }
                      strokeWidth={isSelected ? 3 : 1.8}
                      filter={isSelected ? "url(#fm-cyan-glow)" : undefined}
                    />
                    <text
                      x={nx + node.width / 2}
                      y={ny + (isDistantZoom ? node.height / 2 + 5 : 26)}
                      textAnchor="middle"
                      fontSize={isDistantZoom ? "13" : "12.5"}
                      fontWeight="700"
                      fill="#f6f1e4"
                    >
                      {node.label.slice(0, isDistantZoom ? 14 : 21)}
                    </text>
                    {!isDistantZoom && node.sublabel && (
                      <text
                        x={nx + node.width / 2}
                        y={ny + 43}
                        textAnchor="middle"
                        fontSize="10"
                        fill="#a4b8d4"
                      >
                        {node.sublabel.slice(0, 24)}
                      </text>
                    )}

                    {(node.hasError || node.hasWarning) && (
                      <g transform={`translate(${nx + node.width - 4}, ${ny + 4})`}>
                        <circle r="8" fill={node.hasError ? "#ef4444" : "#f5b942"} stroke="#07152c" strokeWidth="1.5" />
                        <text x="0" y="3.5" textAnchor="middle" fontSize="10" fontWeight="900" fill={node.hasError ? "#fff" : "#111"}>
                          !
                        </text>
                      </g>
                    )}

                    {/* Brass End pill after leaf stations for clean classic flowchart termination */}
                    {showTerminalEnd && (
                      <g>
                        <line
                          x1={nx + node.width + 2}
                          y1={ny + node.height / 2}
                          x2={nx + node.width + 38}
                          y2={ny + node.height / 2}
                          stroke="#f3dfa8"
                          strokeWidth="2.2"
                          markerEnd="url(#fm-arrow-champagne)"
                        />
                        <rect
                          x={nx + node.width + 44}
                          y={ny + node.height / 2 - 18}
                          width="76"
                          height="36"
                          rx="18"
                          fill="url(#fm-brass-pill)"
                          stroke="#fae9bc"
                          strokeWidth="1.4"
                        />
                        <text
                          x={nx + node.width + 82}
                          y={ny + node.height / 2 + 5}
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
        </div>

        {/* 3. Bottom Blueprint Navigation & Selection Bar (matches reference exactly!) */}
        <div className="awp-fullmap-bottombar">
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Unified Zoom Stepper: [ − | 100% | + ] */}
            <div className="inline-flex items-center rounded-md bg-[#0a1a34] border border-[#c8a258]/60 overflow-hidden shadow-sm">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.28, Number((z - 0.12).toFixed(2))))}
                className="px-2.5 py-1.5 hover:bg-[#173561] text-[#f3ece0] cursor-pointer"
                aria-label="Zoom out map"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="px-3 py-1.5 text-xs font-bold tabular-nums text-[#f5efe0] border-x border-[#c8a258]/40">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(1.5, Number((z + 0.12).toFixed(2))))}
                className="px-2.5 py-1.5 hover:bg-[#173561] text-[#f3ece0] cursor-pointer"
                aria-label="Zoom in map"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            <button type="button" onClick={fitWorkflow} className="awp-mm-btn px-3.5 py-1.5">
              Fit workflow
            </button>

            <button type="button" onClick={returnToStart} className="awp-mm-btn px-3.5 py-1.5">
              Return to start
            </button>
          </div>

          {/* Right Selected Station Bar + Brass "Edit in workshop" CTA */}
          <div className="awp-fullmap-selection-bar">
            <span className="text-sm font-serif font-semibold text-[#f4ede0] flex items-center gap-2">
              <span>Selected {KIND_READABLE[focusedStation.kind] || focusedStation.kind}</span>
              <span className="text-[#c8a258]" aria-hidden="true">•</span>
              <span className="text-[#f8e6b5]">{focusedDisplayName}</span>
            </span>

            <button
              type="button"
              onClick={() => onEditInWorkshop(focusedStation.id)}
              className="af-brass-btn text-xs py-2 px-5"
            >
              <CornerRivets small />
              <span>Edit in workshop</span>
            </button>
          </div>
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
