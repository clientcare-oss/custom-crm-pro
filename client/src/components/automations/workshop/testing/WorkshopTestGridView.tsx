/**
 * client/src/components/automations/workshop/testing/WorkshopTestGridView.tsx
 *
 * Phase 3 — IMAGE 2: Grid Testing Experience (Section 6).
 * Reuses the twin-brass-rail engineering blueprint canvas & schematic layout from Phase 2,
 * subscribing to the EXACT SAME authoritative `SimulationSessionState`:
 *  - Illuminated cool-blue execution pathway along completed connectors
 *  - Animated moving cool-blue tracking orb highlighting the current active station
 *  - Visible decision outcomes (YES / NO / multi-outcome)
 *  - Subdued unselected branches
 *  - Crimson failure highlight + maintenance flag on failed station
 *  - Emerald QC completion indicator on passed terminal station
 *  - Fit workflow & Zoom controls so 75+ station workflows remain legible in Test Mode
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Crosshair, Maximize2, Minus, Plus } from "lucide-react";
import type { SimulationSessionState } from "@shared/automationSimulationEngine";
import { computeWorkshopSchematicLayout } from "@shared/automationWorkshopGraph";
import { CornerRivets } from "../../factory-floor/FactoryHardwarePrimitives";

export interface WorkshopTestGridViewProps {
  session: SimulationSessionState;
  onInspectStation: (stationId: string) => void;
}

export function WorkshopTestGridView({
  session,
  onInspectStation,
}: WorkshopTestGridViewProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [zoom, setZoom] = useState<number>(1);

  const layout = useMemo(
    () => computeWorkshopSchematicLayout(session.graphSnapshot, [], undefined, true),
    [session.graphSnapshot]
  );

  const startCapsuleW = 86;
  const startOffsetX = startCapsuleW + 40;
  const totalSvgWidth = layout.width + startOffsetX + 160;
  const totalSvgHeight = Math.max(290, layout.height + 44);

  const visitedSet = useMemo(() => new Set(session.visitedStationIds), [session.visitedStationIds]);
  const unselectedBranchSet = useMemo(
    () => new Set(session.unselectedBranchIds),
    [session.unselectedBranchIds]
  );

  const fitWorkflow = useCallback(() => {
    const el = viewportRef.current;
    if (!el) return;
    const availW = Math.max(320, el.clientWidth - 44);
    const availH = Math.max(200, el.clientHeight - 36);
    const next = Math.max(
      0.1,
      Math.min(1.05, Math.min(availW / Math.max(1, totalSvgWidth), availH / Math.max(1, totalSvgHeight)))
    );
    setZoom(Number(next.toFixed(2)));
    el.scrollTo({ left: 0, top: 0, behavior: "smooth" });
  }, [totalSvgWidth, totalSvgHeight]);

  // Fit smoothly once on mount so the blueprint pathway is framed cleanly
  useEffect(() => {
    const id = requestAnimationFrame(() => fitWorkflow());
    return () => cancelAnimationFrame(id);
  }, [fitWorkflow]);

  const scrollToActiveNode = useCallback(() => {
    const el = viewportRef.current;
    if (!el || !session.currentStationId) return;
    const target = el.querySelector(
      `[data-test-grid-node="${CSS.escape(session.currentStationId)}"]`
    ) as HTMLElement | null;
    if (target) {
      target.scrollIntoView({
        behavior: session.skipAnimations ? "auto" : "smooth",
        block: "center",
        inline: "center",
      });
    }
  }, [session.currentStationId, session.skipAnimations]);

  useEffect(() => {
    scrollToActiveNode();
  }, [scrollToActiveNode]);

  const triggerNode = layout.nodes.find((n) => n.kind === "trigger");
  const activeNode = layout.nodes.find((n) => n.id === session.currentStationId);

  const terminalNodeIds = useMemo(() => {
    const outgoing = new Set(layout.edges.map((e) => e.fromId));
    return new Set(
      layout.nodes
        .filter((n) => !outgoing.has(n.id) && n.kind !== "end" && n.kind !== "decision")
        .map((n) => n.id)
    );
  }, [layout]);

  return (
    <section
      className="awp-fullmap-bay !min-h-0 !flex-none py-1.5"
      aria-label="Grid Testing Experience"
      data-test-grid-view="true"
    >
      {/* Top Twin Horizontal Machined Brass Pipe Rail */}
      <div className="relative">
        <div className="awp-brass-pipe-rail" aria-hidden="true" />
        <div className="awp-brass-clamp-row -mt-5" aria-hidden="true">
          <span className="awp-brass-clamp" />
          <span className="awp-brass-clamp" />
          <span className="awp-brass-clamp" />
        </div>
      </div>

      {/* Main Blueprint Execution Board */}
      <div className="awp-fullmap-frame !flex-none">
        <CornerRivets />

        {/* Compact Top Grid Testing Bar */}
        <div className="awp-fullmap-topbar py-2">
          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <span className="font-serif text-base font-semibold text-[#f5df9f]">
              Execution Pathway — Grid Test
            </span>
            <span className="w-px h-4 bg-[#c8a258]/40" aria-hidden="true" />
            <span className="text-[#9beeff] font-semibold">
              {session.visitedStationIds.length} station
              {session.visitedStationIds.length === 1 ? "" : "s"} traversed
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button type="button" onClick={fitWorkflow} className="awp-rail-btn py-1 px-2.5 text-xs">
              <Maximize2 className="w-3.5 h-3.5 text-[#ebd094]" />
              <span>Fit workflow</span>
            </button>
            <div className="inline-flex items-center rounded-md bg-[#08162c] border border-[#c8a258]/50 overflow-hidden">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.1, Number((z - 0.1).toFixed(2))))}
                className="px-2 py-1 hover:bg-[#173561] cursor-pointer"
                aria-label="Zoom out grid test"
              >
                <Minus className="w-3 h-3" />
              </button>
              <span className="px-2 py-1 text-[11px] font-bold tabular-nums text-[#f3ece0] border-x border-[#c8a258]/35">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(1.4, Number((z + 0.1).toFixed(2))))}
                className="px-2 py-1 hover:bg-[#173561] cursor-pointer"
                aria-label="Zoom in grid test"
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>
            <button
              type="button"
              onClick={scrollToActiveNode}
              className="awp-rail-btn px-2 py-1"
              title="Center active test step"
              aria-label="Center active test step"
            >
              <Crosshair className="w-3.5 h-3.5 text-[#7ce8ff]" />
            </button>
          </div>
        </div>

        {/* Blueprint Well */}
        <div
          ref={viewportRef}
          className="awp-fullmap-drafting-well !min-h-[245px] !max-h-[285px] !my-2"
        >
          <CornerRivets />
          <div
            className="min-w-full min-h-full flex items-center justify-center p-4"
            style={{
              width: Math.max(totalSvgWidth * zoom + 32, 360),
              height: Math.max(totalSvgHeight * zoom + 28, 230),
            }}
          >
            <svg
              viewBox={`0 0 ${totalSvgWidth} ${totalSvgHeight}`}
              width={totalSvgWidth * zoom}
              height={totalSvgHeight * zoom}
              className="block overflow-visible select-none"
            >
              <defs>
                <linearGradient id="gt-brass-pill" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#f8e5b4" />
                  <stop offset="50%" stopColor="#d8b468" />
                  <stop offset="100%" stopColor="#a78038" />
                </linearGradient>
                <linearGradient id="gt-brass-diamond" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#fae9bc" />
                  <stop offset="50%" stopColor="#d9b468" />
                  <stop offset="100%" stopColor="#9f7830" />
                </linearGradient>
                <linearGradient id="gt-navy-box" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#142f58" />
                  <stop offset="100%" stopColor="#07152c" />
                </linearGradient>
                <filter id="gt-blue-glow" x="-40%" y="-40%" width="180%" height="180%">
                  <feDropShadow dx="0" dy="0" stdDeviation="6.5" floodColor="#5ee8ff" floodOpacity="0.95" />
                </filter>
                <filter id="gt-red-glow" x="-40%" y="-40%" width="180%" height="180%">
                  <feDropShadow dx="0" dy="0" stdDeviation="6.5" floodColor="#f87171" floodOpacity="0.95" />
                </filter>
                <filter id="gt-green-glow" x="-40%" y="-40%" width="180%" height="180%">
                  <feDropShadow dx="0" dy="0" stdDeviation="6" floodColor="#4ade80" floodOpacity="0.9" />
                </filter>
                <marker id="gt-arrow-blue" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">
                  <path d="M 0 1 L 7 4 L 0 7 Z" fill="#6deeff" />
                </marker>
                <marker id="gt-arrow-dim" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">
                  <path d="M 0 1 L 7 4 L 0 7 Z" fill="#8ea3c2" />
                </marker>
              </defs>

              {/* Start Capsule -> Trigger Illuminated Pipe */}
              {triggerNode && (
                <g>
                  <rect
                    x="14"
                    y={triggerNode.y + triggerNode.height / 2 - 19}
                    width={startCapsuleW}
                    height="38"
                    rx="19"
                    fill="url(#gt-brass-pill)"
                    stroke="#faeac0"
                    strokeWidth="1.5"
                  />
                  <text
                    x={14 + startCapsuleW / 2}
                    y={triggerNode.y + triggerNode.height / 2 + 5}
                    textAnchor="middle"
                    fontSize="13.5"
                    fontWeight="800"
                    fill="#0d1729"
                  >
                    Start
                  </text>
                  {visitedSet.has(triggerNode.id) && (
                    <line
                      x1={14 + startCapsuleW}
                      y1={triggerNode.y + triggerNode.height / 2}
                      x2={triggerNode.x + startOffsetX - 6}
                      y2={triggerNode.y + triggerNode.height / 2}
                      stroke="#4ce2ff"
                      strokeWidth="9"
                      strokeOpacity="0.28"
                      strokeLinecap="round"
                    />
                  )}
                  <line
                    x1={14 + startCapsuleW}
                    y1={triggerNode.y + triggerNode.height / 2}
                    x2={triggerNode.x + startOffsetX - 6}
                    y2={triggerNode.y + triggerNode.height / 2}
                    stroke={visitedSet.has(triggerNode.id) ? "#7cf0ff" : "#b8a378"}
                    strokeWidth={visitedSet.has(triggerNode.id) ? 3.2 : 2}
                    markerEnd={
                      visitedSet.has(triggerNode.id) ? "url(#gt-arrow-blue)" : "url(#gt-arrow-dim)"
                    }
                  />
                </g>
              )}

              {/* Connector Pathways (Cool-blue illuminated on traversed path, subdued on unselected!) */}
              {layout.edges.map((edge) => {
                const isTraversed = visitedSet.has(edge.fromId) && visitedSet.has(edge.toId);
                const decisionSel = session.selectedBranchByDecision[edge.fromId];
                const isSelectedBranchEdge =
                  Boolean(edge.branchLabel) &&
                  decisionSel &&
                  decisionSel.branchLabel.toLowerCase() === edge.branchLabel!.toLowerCase();
                const isSubdued =
                  (Boolean(edge.branchLabel) && Boolean(decisionSel) && !isSelectedBranchEdge) ||
                  (!isTraversed && session.visitedStationIds.length > 0 && !isSelectedBranchEdge);

                const x1 = edge.x1 + startOffsetX;
                const y1 = edge.y1;
                const x2 = edge.x2 + startOffsetX;
                const y2 = edge.y2;
                const midX = x1 + Math.max(24, (x2 - x1) * 0.34);
                const d =
                  Math.abs(y1 - y2) < 2
                    ? `M ${x1} ${y1} L ${x2} ${y2}`
                    : `M ${x1} ${y1} L ${midX} ${y1} L ${midX} ${y2} L ${x2} ${y2}`;

                const pillBg =
                  edge.branchTone === "yes"
                    ? "#1a7a3f"
                    : edge.branchTone === "no"
                      ? "#1b4e9c"
                      : edge.branchTone === "gold"
                        ? "#9b6c18"
                        : "#334766";

                const lit = isTraversed || Boolean(isSelectedBranchEdge);

                return (
                  <g
                    key={edge.id}
                    opacity={isSubdued ? 0.34 : 1}
                    data-test-grid-edge-lit={lit ? "true" : "false"}
                  >
                    {lit && (
                      <path
                        d={d}
                        fill="none"
                        stroke="#4ce2ff"
                        strokeWidth={9}
                        strokeOpacity={0.28}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    )}
                    <path
                      d={d}
                      fill="none"
                      stroke={lit ? "#7cf0ff" : "#c9b07a"}
                      strokeWidth={lit ? 3.2 : 2}
                      strokeLinejoin="round"
                      markerEnd={lit ? "url(#gt-arrow-blue)" : "url(#gt-arrow-dim)"}
                    />
                    {edge.branchLabel && (
                      <g transform={`translate(${midX + 16}, ${y2 - 12})`}>
                        <rect
                          x="0"
                          y="0"
                          width={Math.max(46, edge.branchLabel.length * 8 + 18)}
                          height="24"
                          rx="6"
                          fill={pillBg}
                          stroke={lit ? "#9bf2ff" : "#ebd094"}
                          strokeWidth={lit ? 1.8 : 1.1}
                        />
                        <text
                          x={Math.max(46, edge.branchLabel.length * 8 + 18) / 2}
                          y="16"
                          textAnchor="middle"
                          fontSize="11"
                          fontWeight="800"
                          fill="#ffffff"
                        >
                          {edge.branchLabel}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}

              {/* Station Blocks & Riveted Decision Diamonds */}
              {layout.nodes.map((node) => {
                const bx = node.x + startOffsetX;
                const by = node.y;
                const bw = node.width;
                const bh = node.height;
                const isCurrent = session.currentStationId === node.id;
                const isVisited = visitedSet.has(node.id);
                const isFailed =
                  session.status === "failed" && session.failure?.stationId === node.id;
                const isPassedEnd = session.status === "passed" && isCurrent;
                const isSubdued =
                  Boolean(node.parentBranchId && unselectedBranchSet.has(node.parentBranchId)) ||
                  (!isVisited && !isCurrent && session.visitedStationIds.length > 0 && Boolean(node.parentBranchId));

                const showTrailingEnd = terminalNodeIds.has(node.id);

                if (node.kind === "decision") {
                  const cx = bx + bw / 2;
                  const cy = by + bh / 2;
                  const halfW = bw / 2 + 8;
                  const halfH = bh / 2 + 12;
                  const pts = `${cx},${cy - halfH} ${cx + halfW},${cy} ${cx},${cy + halfH} ${cx - halfW},${cy}`;
                  return (
                    <g
                      key={node.id}
                      data-test-grid-node={node.id}
                      data-test-grid-active={isCurrent ? "true" : "false"}
                      opacity={isSubdued ? 0.34 : 1}
                      className="cursor-pointer"
                      onClick={() => onInspectStation(node.id)}
                    >
                      <polygon
                        points={pts}
                        fill="url(#gt-brass-diamond)"
                        stroke={isFailed ? "#f87171" : isCurrent || isVisited ? "#8df2ff" : "#5a3f12"}
                        strokeWidth={isCurrent || isFailed ? 3.2 : 1.8}
                        filter={
                          isFailed
                            ? "url(#gt-red-glow)"
                            : isCurrent || isVisited
                              ? "url(#gt-blue-glow)"
                              : undefined
                        }
                      />
                      <text
                        x={cx}
                        y={cy + 4}
                        textAnchor="middle"
                        fontSize="12.5"
                        fontWeight="800"
                        fill="#0f1728"
                      >
                        {node.label.length > 18 ? `${node.label.slice(0, 17)}…` : node.label}
                      </text>
                    </g>
                  );
                }

                return (
                  <g key={node.id} opacity={isSubdued ? 0.34 : 1}>
                    <g
                      data-test-grid-node={node.id}
                      data-test-grid-active={isCurrent ? "true" : "false"}
                      className="cursor-pointer"
                      onClick={() => onInspectStation(node.id)}
                    >
                      <rect
                        x={bx}
                        y={by}
                        width={bw}
                        height={bh}
                        rx={node.kind === "end" ? bh / 2 : 9}
                        fill={node.kind === "end" ? "url(#gt-brass-pill)" : "url(#gt-navy-box)"}
                        stroke={
                          isFailed
                            ? "#f87171"
                            : isPassedEnd
                              ? "#4ade80"
                              : isCurrent || isVisited
                                ? "#7ceeff"
                                : "#d7b46a"
                        }
                        strokeWidth={isCurrent || isFailed || isPassedEnd ? 3 : 1.6}
                        filter={
                          isFailed
                            ? "url(#gt-red-glow)"
                            : isPassedEnd
                              ? "url(#gt-green-glow)"
                              : isCurrent
                                ? "url(#gt-blue-glow)"
                                : undefined
                        }
                      />
                      <text
                        x={bx + bw / 2}
                        y={by + bh / 2 + 4}
                        textAnchor="middle"
                        fontSize="12.5"
                        fontWeight="700"
                        fill={node.kind === "end" ? "#0d1729" : "#f8f1e1"}
                      >
                        {node.label.length > 21 ? `${node.label.slice(0, 20)}…` : node.label}
                      </text>
                      {isFailed && (
                        <g transform={`translate(${bx + bw - 6}, ${by + 4})`}>
                          <circle r="9" fill="#ef4444" stroke="#fff" strokeWidth="1.5" />
                          <text x="0" y="3.5" textAnchor="middle" fontSize="11" fontWeight="900" fill="#fff">
                            !
                          </text>
                        </g>
                      )}
                    </g>

                    {/* Trailing Brass End Capsule */}
                    {showTrailingEnd && (
                      <g>
                        <line
                          x1={bx + bw}
                          y1={by + bh / 2}
                          x2={bx + bw + 44}
                          y2={by + bh / 2}
                          stroke={isPassedEnd ? "#4ade80" : isVisited ? "#6deeff" : "#b8a378"}
                          strokeWidth={isVisited ? 2.6 : 1.8}
                          markerEnd={isVisited ? "url(#gt-arrow-blue)" : "url(#gt-arrow-dim)"}
                        />
                        <rect
                          x={bx + bw + 50}
                          y={by + bh / 2 - 17}
                          width="70"
                          height="34"
                          rx="17"
                          fill="url(#gt-brass-pill)"
                          stroke={isPassedEnd ? "#4ade80" : "#fae9bc"}
                          strokeWidth={isPassedEnd ? 2.5 : 1.4}
                          filter={isPassedEnd ? "url(#gt-green-glow)" : undefined}
                        />
                        <text
                          x={bx + bw + 85}
                          y={by + bh / 2 + 5}
                          textAnchor="middle"
                          fontSize="12.5"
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

              {/* Moving Cool-Blue Tracking Indicator Orb at Active Station (Section 6) */}
              {activeNode && (
                <g
                  transform={`translate(${activeNode.x + startOffsetX + activeNode.width / 2}, ${
                    activeNode.y - 12
                  })`}
                  data-test-grid-orb="true"
                >
                  <circle
                    r="8"
                    fill={
                      session.status === "failed"
                        ? "#f87171"
                        : session.status === "passed"
                          ? "#4ade80"
                          : "#5ee8ff"
                    }
                    stroke="#ffffff"
                    strokeWidth="2.2"
                    className={session.skipAnimations ? "" : "awt-grid-tracking-orb"}
                    filter={
                      session.status === "failed"
                        ? "url(#gt-red-glow)"
                        : session.status === "passed"
                          ? "url(#gt-green-glow)"
                          : "url(#gt-blue-glow)"
                    }
                  />
                </g>
              )}
            </svg>
          </div>
        </div>
      </div>

      {/* Bottom Twin Horizontal Machined Brass Pipe Rail */}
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
