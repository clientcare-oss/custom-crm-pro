/**
 * client/src/components/automations/templates/BlueprintFlowchartPreview.tsx
 *
 * Phase 5 — Automation Templates ("The Blueprint Archive" · PG-013-TPL)
 * Live, Read-Only Engineering Blueprint Flowchart Renderer.
 *
 * Strictly powered by Phase 2's `computeWorkshopSchematicLayout(graph)` so every
 * displayed trigger, action, decision diamond, YES/NO branch, wait, approval,
 * Crofty node, and completion terminal accurately reflects the real executable
 * template configuration — zero fictional paths.
 *
 * Supports:
 *  - Compact Drafting Table mode (matches authoritative reference media_1797047606180_3d2f1edf.jpg)
 *  - Interactive Expanded Blueprint inspection (Zoom, Fit, Search step, Collapse/Expand branches, click-to-inspect)
 */

import React, { useMemo } from "react";
import {
  computeWorkshopSchematicLayout,
  type MapLayoutEdge,
  type MapLayoutNode,
  type WorkshopWorkflowGraph,
} from "@shared/automationWorkshopGraph";

export interface BlueprintFlowchartPreviewProps {
  graph: WorkshopWorkflowGraph;
  /** Compact mode sits inside the Drafting Table; expanded mode enables zoom/search/collapse */
  compact?: boolean;
  zoom?: number;
  selectedNodeId?: string | null;
  highlightedNodeIds?: Set<string>;
  collapsedDecisionIds?: Set<string>;
  onSelectStation?: (stationId: string) => void;
  onToggleDecisionCollapse?: (decisionId: string) => void;
}

function splitTwoLines(text: string, maxChars = 15): string[] {
  const clean = text.trim();
  if (clean.length <= maxChars) return [clean];
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    if (!cur) {
      cur = w;
    } else if ((cur + " " + w).length <= maxChars) {
      cur += " " + w;
    } else {
      lines.push(cur);
      cur = w;
      if (lines.length === 1) break;
    }
  }
  if (cur && lines.length < 2) lines.push(cur);
  if (lines.length === 2 && lines[1].length > maxChars + 4) {
    lines[1] = `${lines[1].slice(0, maxChars + 2)}…`;
  }
  return lines;
}

export function BlueprintFlowchartPreview({
  graph,
  compact = true,
  zoom = 1,
  selectedNodeId = null,
  highlightedNodeIds,
  collapsedDecisionIds,
  onSelectStation,
  onToggleDecisionCollapse,
}: BlueprintFlowchartPreviewProps) {
  const layout = useMemo(() => computeWorkshopSchematicLayout(graph), [graph]);

  // Filter out the redundant synthetic "Start" capsule in compact Drafting Table view
  // so simple branching workflows mirror the crisp reference: [Meeting tomorrow] -> <Link received?> -> YES/NO -> [Finish / Email parent]
  const visibleNodes = useMemo(() => {
    const collapsed = collapsedDecisionIds || new Set<string>();
    const hiddenSet = new Set<string>();

    if (collapsed.size > 0) {
      // Hide downstream children of collapsed decision diamonds
      const childrenBySrc = new Map<string, string[]>();
      for (const e of layout.edges) {
        const arr = childrenBySrc.get(e.fromId) || [];
        arr.push(e.toId);
        childrenBySrc.set(e.fromId, arr);
      }
      const walk = (id: string) => {
        for (const nextId of childrenBySrc.get(id) || []) {
          if (!hiddenSet.has(nextId)) {
            hiddenSet.add(nextId);
            walk(nextId);
          }
        }
      };
      collapsed.forEach((decId) => walk(decId));
    }

    return layout.nodes.filter((n) => {
      if (hiddenSet.has(n.id)) return false;
      if (compact && (n.id === "map-start" || n.label.toLowerCase() === "start")) return false;
      if (compact && n.kind === "end" && n.id.startsWith("map-end") && layout.nodes.some((x) => x.kind === "decision")) {
        return false;
      }
      return true;
    });
  }, [layout, compact, collapsedDecisionIds]);

  const visibleNodeIdSet = useMemo(
    () => new Set(visibleNodes.map((n) => n.id)),
    [visibleNodes]
  );

  const visibleEdges = useMemo(
    () => layout.edges.filter((e) => visibleNodeIdSet.has(e.fromId) && visibleNodeIdSet.has(e.toId)),
    [layout.edges, visibleNodeIdSet]
  );

  // Compute tight viewBox around visible nodes
  const bounds = useMemo(() => {
    if (visibleNodes.length === 0) {
      return { minX: 0, minY: 0, width: 680, height: 190 };
    }
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const n of visibleNodes) {
      minX = Math.min(minX, n.x - 16);
      minY = Math.min(minY, n.y - 16);
      maxX = Math.max(maxX, n.x + n.width + 16);
      maxY = Math.max(maxY, n.y + n.height + 16);
    }
    const padX = compact ? 18 : 38;
    const padY = compact ? 14 : 34;
    return {
      minX: minX - padX,
      minY: minY - padY,
      width: Math.max(460, maxX - minX + padX * 2),
      height: Math.max(compact ? 156 : 240, maxY - minY + padY * 2),
    };
  }, [visibleNodes, compact]);

  const scaledW = Math.round(bounds.width * zoom);
  const scaledH = Math.round(bounds.height * zoom);

  const renderEdge = (edge: MapLayoutEdge) => {
    const fromNode = visibleNodes.find((n) => n.id === edge.fromId);
    const toNode = visibleNodes.find((n) => n.id === edge.toId);
    if (!fromNode || !toNode) return null;

    const x1 = fromNode.x + fromNode.width;
    const y1 = fromNode.y + fromNode.height / 2;
    const x2 = toNode.x - 3;
    const y2 = toNode.y + toNode.height / 2;

    const midX = Math.round(x1 + Math.min(34, Math.max(18, (x2 - x1) * 0.28)));
    const isStraight = Math.abs(y1 - y2) < 4;

    const pathD = isStraight
      ? `M ${x1} ${y1} L ${x2} ${y2}`
      : `M ${x1} ${y1} L ${midX} ${y1} Q ${midX + 8} ${y1} ${midX + 8} ${y1 + (y2 > y1 ? 8 : -8)} L ${midX + 8} ${y2 - (y2 > y1 ? 8 : -8)} Q ${midX + 8} ${y2} ${midX + 16} ${y2} L ${x2} ${y2}`;

    const badgeText = edge.branchLabel?.trim();
    const badgeTone = edge.branchTone || "neutral";
    const badgeW = Math.max(46, (badgeText?.length || 2) * 8 + 20);
    const badgeX = isStraight
      ? Math.round((x1 + x2) / 2 - badgeW / 2)
      : Math.round(midX + 16 + Math.max(8, (x2 - (midX + 16) - badgeW) * 0.36));
    const badgeY = Math.round(y2 - 13);

    const badgeFill =
      badgeTone === "yes"
        ? "url(#bpYesGrad)"
        : badgeTone === "no"
          ? "url(#bpNoGrad)"
          : "#1d375c";
    const badgeStroke =
      badgeTone === "yes"
        ? "#8ef0aa"
        : badgeTone === "no"
          ? "#8dc5ff"
          : "#e3c57b";

    return (
      <g key={edge.id}>
        <path
          d={pathD}
          fill="none"
          stroke="#e8eff9"
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
          markerEnd="url(#bpArrowHead)"
          opacity={0.94}
        />
        {badgeText && (
          <g>
            <rect
              x={badgeX}
              y={badgeY}
              width={badgeW}
              height={26}
              rx={6}
              fill={badgeFill}
              stroke={badgeStroke}
              strokeWidth={1.35}
            />
            <text
              x={badgeX + badgeW / 2}
              y={badgeY + 17.5}
              textAnchor="middle"
              fill="#ffffff"
              fontSize={12.5}
              fontWeight={800}
              fontFamily="Inter, system-ui, sans-serif"
              letterSpacing="0.05em"
            >
              {badgeText}
            </text>
          </g>
        )}
      </g>
    );
  };

  const renderNode = (node: MapLayoutNode) => {
    const isSyntheticTerminal = node.id === "map-start" || node.id.startsWith("map-end");
    const isSelected = Boolean(selectedNodeId && node.id === selectedNodeId);
    const isHighlighted = Boolean(highlightedNodeIds && highlightedNodeIds.has(node.id));
    const isCollapsed = Boolean(collapsedDecisionIds && collapsedDecisionIds.has(node.id));
    const clickable = Boolean(onSelectStation && !isSyntheticTerminal);

    const handleClick = () => {
      if (!isSyntheticTerminal && onSelectStation) {
        onSelectStation(node.id);
      }
    };

    if (node.kind === "decision") {
      const cx = node.x + node.width / 2;
      const cy = node.y + node.height / 2;
      const rx = node.width / 2 + 4;
      const ry = node.height / 2 + 6;
      const pts = `${cx},${cy - ry} ${cx + rx},${cy} ${cx},${cy + ry} ${cx - rx},${cy}`;
      const lines = splitTwoLines(node.label, 12);

      return (
        <g
          key={node.id}
          onClick={handleClick}
          style={{ cursor: clickable ? "pointer" : "default" }}
          data-blueprint-node-kind="decision"
          data-blueprint-node-label={node.label}
        >
          <polygon
            points={pts}
            fill="url(#bpBrassDiamond)"
            stroke={isSelected || isHighlighted ? "#7cd2ff" : "#fff0c4"}
            strokeWidth={isSelected || isHighlighted ? 2.8 : 1.9}
            filter="url(#bpDropShadow)"
          />
          {lines.map((line, i) => (
            <text
              key={i}
              x={cx}
              y={cy + (lines.length === 1 ? 5 : i === 0 ? -4 : 15)}
              textAnchor="middle"
              fill="#0d182b"
              fontSize={14}
              fontWeight={800}
              fontFamily="'Playfair Display', Georgia, serif"
            >
              {line}
            </text>
          ))}
          {!compact && onToggleDecisionCollapse && (
            <g
              onClick={(e) => {
                e.stopPropagation();
                onToggleDecisionCollapse(node.id);
              }}
              style={{ cursor: "pointer" }}
            >
              <circle cx={cx} cy={cy + ry - 2} r={9} fill="#081b38" stroke="#ebd08c" strokeWidth={1.3} />
              <text
                x={cx}
                y={cy + ry + 2}
                textAnchor="middle"
                fill="#f8e5b0"
                fontSize={12}
                fontWeight={700}
              >
                {isCollapsed ? "+" : "−"}
              </text>
            </g>
          )}
        </g>
      );
    }

    const isTerminal = isSyntheticTerminal || node.kind === "end";
    const isCrofty = node.kind === "crofty";
    const isApproval = node.kind === "approval";
    const isWait = node.kind === "wait";
    const lines = splitTwoLines(node.label, 16);

    const fill = isCrofty
      ? "url(#bpCroftyBlock)"
      : isApproval
        ? "url(#bpApprovalBlock)"
        : "url(#bpNavyBlock)";

    const stroke =
      isSelected || isHighlighted
        ? "#7cd2ff"
        : isCrofty || isApproval || isWait
          ? "#e6c477"
          : "#e8effa";

    return (
      <g
        key={node.id}
        onClick={handleClick}
        style={{ cursor: clickable ? "pointer" : "default" }}
        data-blueprint-node-kind={node.kind}
        data-blueprint-node-label={node.label}
      >
        <rect
          x={node.x}
          y={node.y}
          width={node.width}
          height={node.height}
          rx={isTerminal ? 12 : 10}
          fill={fill}
          stroke={stroke}
          strokeWidth={isSelected || isHighlighted ? 2.6 : 1.8}
          filter="url(#bpDropShadow)"
        />
        {lines.map((line, i) => (
          <text
            key={i}
            x={node.x + node.width / 2}
            y={node.y + node.height / 2 + (lines.length === 1 ? 5 : i === 0 ? -4 : 15)}
            textAnchor="middle"
            fill="#f7f2e7"
            fontSize={14}
            fontWeight={700}
            fontFamily="Inter, system-ui, sans-serif"
          >
            {line}
          </text>
        ))}
        {!compact && node.sublabel && (
          <text
            x={node.x + node.width / 2}
            y={node.y + node.height + 13}
            textAnchor="middle"
            fill="#b6cde8"
            fontSize={10.5}
            fontWeight={600}
            fontFamily="Inter, system-ui, sans-serif"
          >
            {node.sublabel.slice(0, 26)}
          </text>
        )}
      </g>
    );
  };

  return (
    <svg
      role="img"
      aria-label={`Engineering blueprint flowchart for ${graph.name}`}
      viewBox={`${bounds.minX} ${bounds.minY} ${bounds.width} ${bounds.height}`}
      width={compact ? "100%" : scaledW}
      height={compact ? undefined : scaledH}
      style={
        compact
          ? { maxHeight: 225, width: "100%", height: "auto", display: "block" }
          : { display: "block", flexShrink: 0 }
      }
      data-blueprint-flowchart="true"
    >
      <defs>
        <marker
          id="bpArrowHead"
          viewBox="0 0 10 10"
          refX="8.5"
          refY="5"
          markerWidth="6.5"
          markerHeight="6.5"
          orient="auto-start-reverse"
        >
          <path d="M 0 1.2 L 9 5 L 0 8.8 z" fill="#e8eff9" />
        </marker>
        <linearGradient id="bpNavyBlock" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#14325c" />
          <stop offset="100%" stopColor="#091b38" />
        </linearGradient>
        <linearGradient id="bpCroftyBlock" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1c3c6b" />
          <stop offset="100%" stopColor="#0d2244" />
        </linearGradient>
        <linearGradient id="bpApprovalBlock" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1e3657" />
          <stop offset="100%" stopColor="#0e1e36" />
        </linearGradient>
        <linearGradient id="bpBrassDiamond" x1="0" y1="0" x2="0.85" y2="1">
          <stop offset="0%" stopColor="#fff3cc" />
          <stop offset="35%" stopColor="#e8c87a" />
          <stop offset="72%" stopColor="#c59944" />
          <stop offset="100%" stopColor="#8d651d" />
        </linearGradient>
        <linearGradient id="bpYesGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#2ea24f" />
          <stop offset="100%" stopColor="#176d30" />
        </linearGradient>
        <linearGradient id="bpNoGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#2668c7" />
          <stop offset="100%" stopColor="#13418c" />
        </linearGradient>
        <filter id="bpDropShadow" x="-15%" y="-15%" width="135%" height="145%">
          <feDropShadow dx="0" dy="4" stdDeviation="4" floodColor="#000514" floodOpacity="0.62" />
        </filter>
      </defs>

      {visibleEdges.map(renderEdge)}
      {visibleNodes.map(renderNode)}
    </svg>
  );
}
