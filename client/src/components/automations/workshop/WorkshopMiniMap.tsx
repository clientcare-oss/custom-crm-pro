/**
 * client/src/components/automations/workshop/WorkshopMiniMap.tsx
 *
 * Phase 2 — Viewing State 2: Docked Interactive Mini Map Instrument.
 * Matches approved reference `media_1797045538490_479202a1.jpg`:
 *  - Brushed-brass outer bezel & header with circular compass rose + serif "Mini Map"
 *  - Recessed deep-navy schematic with crisp orthogonal 90° connector lines
 *  - Cool-cyan illuminated selected station + amber/red validation markers
 *  - Draggable brushed-brass viewing frame with riveted L-bracket corners
 *  - Bottom rail: [ - ] [ + ] [ Fit ] · Return to selected/start · [ View full map ↗ ]
 *  - Deterministic (0 AI credits) and synced live with main conveyor & workbench
 */

import React, { useMemo, useRef, useState } from "react";
import {
  ArrowUpRight,
  Compass,
  Crosshair,
  Home,
  Maximize2,
  Minus,
  Plus,
  X,
} from "lucide-react";
import {
  computeWorkshopSchematicLayout,
  type WorkshopValidationIssue,
  type WorkshopWorkflowGraph,
} from "@shared/automationWorkshopGraph";
import { CornerRivets } from "../factory-floor/FactoryHardwarePrimitives";
import type { CanvasViewportMetrics } from "./WorkshopConveyorCanvas";

export interface WorkshopMiniMapProps {
  graph: WorkshopWorkflowGraph;
  issues: WorkshopValidationIssue[];
  selectedStationId: string;
  viewportMetrics: CanvasViewportMetrics;
  zoom: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onZoomReset: () => void;
  onPanToNormalized: (normX: number, normY: number) => void;
  onSelectAndCenterStation: (stationId: string) => void;
  onJumpToStart: () => void;
  onOpenFullMap: () => void;
  onCollapse: () => void;
}

export function WorkshopMiniMap({
  graph,
  issues,
  selectedStationId,
  viewportMetrics,
  zoom,
  onZoomIn,
  onZoomOut,
  onZoomReset,
  onPanToNormalized,
  onSelectAndCenterStation,
  onJumpToStart,
  onOpenFullMap,
  onCollapse,
}: WorkshopMiniMapProps) {
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const [draggingFrame, setDraggingFrame] = useState(false);

  const layout = useMemo(
    () => computeWorkshopSchematicLayout(graph, issues),
    [graph, issues]
  );

  // Compute brushed-brass viewing frame rectangle (%) from real conveyor scroll geometry
  const frameRect = useMemo(() => {
    const sw = Math.max(1, viewportMetrics.scrollWidth);
    const sh = Math.max(1, viewportMetrics.scrollHeight);
    const cw = Math.max(1, viewportMetrics.clientWidth);
    const ch = Math.max(1, viewportMetrics.clientHeight);

    const wPct = Math.max(18, Math.min(94, (cw / sw) * 100));
    const hPct = Math.max(30, Math.min(88, (ch / sh) * 100));
    const maxScrollX = Math.max(1, sw - cw);
    const maxScrollY = Math.max(1, sh - ch);

    const xPct =
      sw <= cw + 4
        ? (100 - wPct) / 2
        : (Math.max(0, Math.min(viewportMetrics.scrollLeft, maxScrollX)) / maxScrollX) *
          (100 - wPct);
    const yPct =
      sh <= ch + 4
        ? (100 - hPct) / 2
        : (Math.max(0, Math.min(viewportMetrics.scrollTop, maxScrollY)) / maxScrollY) *
          (100 - hPct);

    return { left: xPct, top: yPct, width: wPct, height: hPct };
  }, [viewportMetrics]);

  const moveViewportToClientPoint = (clientX: number, clientY: number) => {
    const box = canvasRef.current?.getBoundingClientRect();
    if (!box || box.width <= 0 || box.height <= 0) return;
    const relX = Math.max(0, Math.min(1, (clientX - box.left) / box.width));
    const relY = Math.max(0, Math.min(1, (clientY - box.top) / box.height));
    onPanToNormalized(relX, relY);
  };

  const handlePointerDownCanvas = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("[data-minimap-node]")) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDraggingFrame(true);
    moveViewportToClientPoint(e.clientX, e.clientY);
  };

  const handlePointerMoveCanvas = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingFrame) return;
    moveViewportToClientPoint(e.clientX, e.clientY);
  };

  const handlePointerUpCanvas = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingFrame) {
      setDraggingFrame(false);
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {}
    }
  };

  return (
    <aside
      className="awp-minimap-dock"
      aria-label="Interactive workflow Mini Map"
      data-minimap-open="true"
    >
      <CornerRivets small />

      <div className="awp-minimap-inner">
        {/* Top Brushed-Brass Instrument Header (Compass Rose + Serif Mini Map + Expand/Close) */}
        <div className="awp-minimap-header">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-7 h-7 rounded-full bg-gradient-to-b from-[#162f54] to-[#08152b] border-2 border-[#7c5d22] flex items-center justify-center shadow-inner shrink-0">
              <Compass className="w-4 h-4 text-[#f5df9f]" aria-hidden="true" />
            </span>
            <h3 className="awp-minimap-title truncate">Mini Map</h3>
            <span className="text-[11px] font-bold text-[#3b2a0d]/85 tabular-nums whitespace-nowrap">
              ({layout.totalStations})
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onSelectAndCenterStation(selectedStationId)}
              title="Return to selected station"
              aria-label="Return to selected station"
              className="w-7 h-7 rounded bg-[#0c1f3d] hover:bg-[#173561] border border-[#7c5d22] text-[#7ce8ff] flex items-center justify-center cursor-pointer shadow-sm"
            >
              <Crosshair className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onJumpToStart}
              title="Return to beginning"
              aria-label="Return to beginning"
              className="w-7 h-7 rounded bg-[#0c1f3d] hover:bg-[#173561] border border-[#7c5d22] text-[#f5df9f] flex items-center justify-center cursor-pointer shadow-sm"
            >
              <Home className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onOpenFullMap}
              title="Expand to Full Map"
              aria-label="Expand to Full Map"
              className="w-7 h-7 rounded bg-[#0c1f3d] hover:bg-[#173561] border border-[#7c5d22] text-[#f5df9f] flex items-center justify-center cursor-pointer shadow-sm"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onCollapse}
              title="Collapse Mini Map to restore wider workbench"
              aria-label="Collapse Mini Map"
              className="w-7 h-7 rounded bg-[#0c1f3d] hover:bg-[#173561] border border-[#7c5d22] text-[#d7ccb7] flex items-center justify-center cursor-pointer shadow-sm"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Center Recessed Deep-Navy Orthogonal Engineering Schematic */}
        <div
          ref={canvasRef}
          className="awp-minimap-canvas"
          onPointerDown={handlePointerDownCanvas}
          onPointerMove={handlePointerMoveCanvas}
          onPointerUp={handlePointerUpCanvas}
        >
          <svg
            viewBox={`0 0 ${layout.width} ${layout.height}`}
            preserveAspectRatio="xMidYMid meet"
            className="w-full h-full block p-2"
            aria-hidden="true"
          >
            {/* Orthogonal 90° Right-Angle Schematic Connectors */}
            {layout.edges.map((edge) => {
              const midX = Math.round(edge.x1 + (edge.x2 - edge.x1) * 0.45);
              const d =
                Math.abs(edge.y1 - edge.y2) < 2
                  ? `M ${edge.x1} ${edge.y1} L ${edge.x2} ${edge.y2}`
                  : `M ${edge.x1} ${edge.y1} L ${midX} ${edge.y1} L ${midX} ${edge.y2} L ${edge.x2} ${edge.y2}`;
              return (
                <path
                  key={edge.id}
                  d={d}
                  fill="none"
                  stroke="#e5d7b5"
                  strokeWidth="4.5"
                  strokeOpacity="0.88"
                />
              );
            })}

            {/* Miniature Schematic Nodes & Diamonds */}
            {layout.nodes.map((node) => {
              const isSel = node.id === selectedStationId;
              const stroke = isSel
                ? "#7ce8ff"
                : node.hasError
                  ? "#ef5555"
                  : node.hasWarning
                    ? "#f5b942"
                    : "#e8d8b5";
              const fill = isSel ? "#154673" : "#0b1f3f";

              if (node.kind === "decision") {
                const cx = node.x + node.width / 2;
                const cy = node.y + node.height / 2;
                const pts = `${cx},${node.y} ${node.x + node.width},${cy} ${cx},${
                  node.y + node.height
                } ${node.x},${cy}`;
                return (
                  <g
                    key={node.id}
                    data-minimap-node={node.id}
                    className="cursor-pointer"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectAndCenterStation(node.id);
                    }}
                  >
                    <polygon
                      points={pts}
                      fill={fill}
                      stroke={stroke}
                      strokeWidth={isSel ? 9 : 4.5}
                    />
                    {(node.hasError || node.hasWarning) && (
                      <circle
                        cx={node.x + node.width - 8}
                        cy={node.y + 8}
                        r={12}
                        fill={node.hasError ? "#ef4444" : "#f5b942"}
                      />
                    )}
                  </g>
                );
              }

              return (
                <g
                  key={node.id}
                  data-minimap-node={node.id}
                  className="cursor-pointer"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectAndCenterStation(node.id);
                  }}
                >
                  <rect
                    x={node.x}
                    y={node.y}
                    width={node.width}
                    height={node.height}
                    rx={node.kind === "trigger" || node.kind === "end" ? 26 : 10}
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={isSel ? 9 : 4.5}
                  />
                  {(node.hasError || node.hasWarning) && (
                    <circle
                      cx={node.x + node.width - 8}
                      cy={node.y + 8}
                      r={12}
                      fill={node.hasError ? "#ef4444" : "#f5b942"}
                    />
                  )}
                </g>
              );
            })}
          </svg>

          {/* Signature Draggable Brushed-Brass Rectangular Viewing Frame with L-Brackets */}
          <div
            className="awp-minimap-viewport-frame"
            data-minimap-frame="true"
            style={{
              left: `${frameRect.left}%`,
              top: `${frameRect.top}%`,
              width: `${frameRect.width}%`,
              height: `${frameRect.height}%`,
            }}
            title={`Visible conveyor frame (${Math.round(zoom * 100)}%) — drag to pan`}
          >
            <span className="awp-minimap-corner tl" aria-hidden="true" />
            <span className="awp-minimap-corner tr" aria-hidden="true" />
            <span className="awp-minimap-corner bl" aria-hidden="true" />
            <span className="awp-minimap-corner br" aria-hidden="true" />
          </div>
        </div>

        {/* Bottom Brass-Rimmed Control Strip: [ - ] [ + ] [ Fit ]   [ View full map ↗ ] */}
        <div className="awp-minimap-footer">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onZoomOut}
              className="awp-mm-btn px-2.5"
              title="Zoom out conveyor"
              aria-label="Zoom out"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onZoomIn}
              className="awp-mm-btn px-2.5"
              title="Zoom in conveyor"
              aria-label="Zoom in"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onZoomReset}
              className="awp-mm-btn px-3"
              title="Reset zoom / Fit workflow"
            >
              Fit
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenFullMap}
            className="awp-mm-btn px-3"
          >
            <span>View full map</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-[#ebd094]" />
          </button>
        </div>
      </div>
    </aside>
  );
}
