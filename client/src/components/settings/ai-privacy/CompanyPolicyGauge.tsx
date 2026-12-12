import React, { useState } from "react";
import type { FeatureRouteMode } from "@shared/aiFeatureRegistry";
import type { PolicyGaugeMetrics } from "@shared/aiPrivacyPolicy";

interface UsageSlice {
  localOperations: number;
  cloudOperations: number;
  blockedOperations: number;
  totalOperations: number;
}

interface CompanyPolicyGaugeProps {
  metrics: PolicyGaugeMetrics;
  usage: UsageSlice;
  hasPendingChanges: boolean;
  activeRouteFilter: FeatureRouteMode | "all";
  onSelectRouteFilter: (filter: FeatureRouteMode | "all") => void;
}

const SEGMENT_META: Array<{
  mode: FeatureRouteMode;
  label: string;
  swatch: string;
  gradStart: string;
  gradEnd: string;
}> = [
  {
    mode: "on_device_only",
    label: "On-device only",
    swatch: "#19B5C9",
    gradStart: "#32D4E6",
    gradEnd: "#0E7791",
  },
  {
    mode: "cloud_only",
    label: "Cloud only",
    swatch: "#DFBE77",
    gradStart: "#F2D78F",
    gradEnd: "#B4862E",
  },
  {
    mode: "either",
    label: "Either",
    swatch: "#7BA566",
    gradStart: "#96C27D",
    gradEnd: "#517841",
  },
  {
    mode: "off",
    label: "Off",
    swatch: "#6E7B8B",
    gradStart: "#8390A0",
    gradEnd: "#4B5563",
  },
];

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function describeArc(
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number
) {
  const sweep = endAngle - startAngle;
  if (sweep <= 0.2) return "";
  // Prevent full 360 degenerate SVG arc
  const safeEnd = sweep >= 359.8 ? startAngle + 359.5 : endAngle;
  const start = polarToCartesian(cx, cy, r, safeEnd);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArc = safeEnd - startAngle <= 180 ? "0" : "1";
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 0 ${end.x.toFixed(
    2
  )} ${end.y.toFixed(2)}`;
}

export function CompanyPolicyGauge({
  metrics,
  usage,
  hasPendingChanges,
  activeRouteFilter,
  onSelectRouteFilter,
}: CompanyPolicyGaugeProps) {
  const [viewMode, setViewMode] = useState<"policy" | "usage">("policy");

  // Compute arc spans for configured permissions (clockwise from 12 o'clock: Teal -> Gold -> Green -> Gray)
  const segments = (() => {
    if (viewMode === "usage" && usage.totalOperations > 0) {
      const total = usage.totalOperations;
      const values: Record<FeatureRouteMode, number> = {
        on_device_only: usage.localOperations,
        cloud_only: usage.cloudOperations,
        either: 0,
        off: usage.blockedOperations,
      };
      let cursor = 0;
      return SEGMENT_META.map((meta) => {
        const val = values[meta.mode];
        const frac = val / total;
        const start = cursor;
        const end = cursor + frac * 360;
        cursor = end;
        return {
          ...meta,
          startAngle: start,
          endAngle: end,
          pct: Math.round(frac * 100),
          count: val,
        };
      });
    }

    // Order matching reference visual: On-device only (right/bottom cyan) -> Cloud only (lower-left gold) -> Either (mid-left sage) -> Off (upper-left slate)
    let cursor = 0;
    return SEGMENT_META.map((meta) => {
      const count = metrics.counts[meta.mode];
      const frac = metrics.totalCount > 0 ? count / metrics.totalCount : 0;
      const start = cursor;
      const end = cursor + frac * 360;
      cursor = end;
      return {
        ...meta,
        startAngle: start,
        endAngle: end,
        pct: metrics.percentages[meta.mode],
        count,
      };
    });
  })();

  const centerPct =
    viewMode === "usage"
      ? usage.totalOperations > 0
        ? Math.round(
            ((usage.localOperations + usage.cloudOperations) / usage.totalOperations) * 100
          )
        : 0
      : metrics.enabledPct;

  const centerSubtitle = viewMode === "usage" ? "Executed" : "AI enabled";
  const centerDetail =
    viewMode === "usage"
      ? `${usage.totalOperations} ops (30d)`
      : `${metrics.enabledCount} of ${metrics.totalCount} features`;

  return (
    <div className="flex flex-col h-full justify-between" data-testid="company-policy-gauge">
      <div>
        <div className="flex items-center justify-between gap-2">
          <h2 className="ai-section-heading">Company policy</h2>
          <div className="inline-flex rounded bg-[#040E1E] border border-[#C5A059]/35 p-0.5 text-[10px]">
            <button
              type="button"
              onClick={() => setViewMode("policy")}
              className={`px-1.5 py-0.5 rounded transition-colors ${
                viewMode === "policy"
                  ? "bg-[#C5A059]/25 text-[#F6E1A9] font-semibold"
                  : "text-[#9AA8B8] hover:text-[#E8DEC8]"
              }`}
            >
              Policy
            </button>
            <button
              type="button"
              onClick={() => setViewMode("usage")}
              className={`px-1.5 py-0.5 rounded transition-colors ${
                viewMode === "usage"
                  ? "bg-[#C5A059]/25 text-[#F6E1A9] font-semibold"
                  : "text-[#9AA8B8] hover:text-[#E8DEC8]"
              }`}
            >
              Usage
            </button>
          </div>
        </div>
        <div className="ai-section-rule" />
      </div>

      {/* Circular Brass Pedestal Gauge */}
      <div className="flex flex-col items-center justify-center my-1" title={metrics.countingRuleSummary}>
        <svg
          viewBox="0 0 240 248"
          className="w-full max-w-[218px] h-auto select-none overflow-visible"
          role="img"
          aria-label={`Company policy gauge: ${centerPct}% ${centerSubtitle}, ${centerDetail}`}
        >
          <defs>
            <linearGradient id="brassRimOuter" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FAF0CC" />
              <stop offset="35%" stopColor="#D7B160" />
              <stop offset="72%" stopColor="#8E6723" />
              <stop offset="100%" stopColor="#DFBE77" />
            </linearGradient>
            <linearGradient id="brassPedestal" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#5C4115" />
              <stop offset="28%" stopColor="#E6C67C" />
              <stop offset="55%" stopColor="#FFF0C4" />
              <stop offset="80%" stopColor="#B88D3B" />
              <stop offset="100%" stopColor="#4A3310" />
            </linearGradient>
            <radialGradient id="dialInnerBg" cx="50%" cy="38%" r="65%">
              <stop offset="0%" stopColor="#142C4A" />
              <stop offset="65%" stopColor="#09182E" />
              <stop offset="100%" stopColor="#040C1A" />
            </radialGradient>
            {SEGMENT_META.map((m) => (
              <linearGradient key={m.mode} id={`seg-${m.mode}`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor={m.gradStart} />
                <stop offset="100%" stopColor={m.gradEnd} />
              </linearGradient>
            ))}
          </defs>

          {/* Pedestal Stem & Turned Base */}
          <rect x="108" y="198" width="24" height="18" rx="2" fill="url(#brassPedestal)" />
          <ellipse cx="120" cy="218" rx="40" ry="7.5" fill="url(#brassPedestal)" stroke="#5E4316" strokeWidth="1" />
          <path
            d="M 74 221 Q 120 232 166 221 L 166 229 Q 120 240 74 229 Z"
            fill="url(#brassPedestal)"
            stroke="#3C290B"
            strokeWidth="1"
          />
          <ellipse cx="120" cy="233" rx="52" ry="6" fill="rgba(0,0,0,0.65)" />

          {/* Outer Machined Brass Bezel */}
          <circle
            cx="120"
            cy="106"
            r="96"
            fill="#051022"
            stroke="url(#brassRimOuter)"
            strokeWidth="7.5"
          />
          <circle cx="120" cy="106" r="90.5" fill="none" stroke="#1E1508" strokeWidth="2" />

          {/* Track Background */}
          <circle cx="120" cy="106" r="78" fill="none" stroke="#0C1C34" strokeWidth="21" />

          {/* Live Dynamic Segments */}
          {segments.map((seg) => {
            if (seg.endAngle - seg.startAngle < 1) return null;
            const d = describeArc(120, 106, 78, seg.startAngle + 1.2, seg.endAngle - 1.2);
            const isHighlighted = activeRouteFilter === "all" || activeRouteFilter === seg.mode;
            return (
              <path
                key={seg.mode}
                d={d}
                fill="none"
                stroke={`url(#seg-${seg.mode})`}
                strokeWidth={activeRouteFilter === seg.mode ? 24 : 21}
                opacity={isHighlighted ? 1 : 0.35}
                className="cursor-pointer transition-all duration-300"
                onClick={() =>
                  onSelectRouteFilter(activeRouteFilter === seg.mode ? "all" : seg.mode)
                }
              >
                <title>{`${seg.label}: ${seg.pct}% (${seg.count})`}</title>
              </path>
            );
          })}

          {/* Inner Brass Bezel + Recessed Navy Dial */}
          <circle
            cx="120"
            cy="106"
            r="65"
            fill="url(#dialInnerBg)"
            stroke="url(#brassRimOuter)"
            strokeWidth="3.5"
          />

          {/* 4 Cardinal Brass Notches (12, 3, 6, 9 o'clock) */}
          {[0, 90, 180, 270].map((deg) => (
            <rect
              key={deg}
              x="116.5"
              y="7"
              width="7"
              height="10"
              rx="1.5"
              fill="url(#brassRimOuter)"
              stroke="#3C290B"
              strokeWidth="0.7"
              transform={`rotate(${deg} 120 106)`}
            />
          ))}

          {/* Center Numeric Readout */}
          <text
            x="120"
            y="102"
            textAnchor="middle"
            fill="#F7E8C3"
            style={{
              fontFamily: "'Playfair Display', Georgia, serif",
              fontSize: "40px",
              fontWeight: 600,
            }}
            data-testid="gauge-enabled-pct"
          >
            {centerPct}%
          </text>
          <text
            x="120"
            y="124"
            textAnchor="middle"
            fill="#E7DBC2"
            style={{ fontSize: "13px", fontWeight: 500 }}
          >
            {centerSubtitle}
          </text>
          <text
            x="120"
            y="142"
            textAnchor="middle"
            fill="#A9B7C8"
            style={{ fontSize: "11px" }}
            data-testid="gauge-feature-count"
          >
            {centerDetail}
          </text>

          {/* Subtle Pending Draft Indicator */}
          {hasPendingChanges && (
            <g>
              <rect
                x="84"
                y="151"
                width="72"
                height="15"
                rx="7.5"
                fill="rgba(223,190,119,0.2)"
                stroke="#DFBE77"
                strokeWidth="0.8"
              />
              <text
                x="120"
                y="161.5"
                textAnchor="middle"
                fill="#F7E4B0"
                style={{ fontSize: "8.5px", fontWeight: 600, letterSpacing: "0.04em" }}
              >
                PENDING
              </text>
            </g>
          )}
        </svg>
      </div>

      {/* 4-Row Breakdown Legend matching reference */}
      <div className="rounded-md bg-[#040D1E]/90 border border-[#C5A059]/30 px-3 py-2 space-y-1">
        {segments.map((seg) => {
          const isActive = activeRouteFilter === seg.mode;
          return (
            <button
              key={seg.mode}
              type="button"
              onClick={() =>
                onSelectRouteFilter(isActive ? "all" : seg.mode)
              }
              className={`w-full flex items-center justify-between text-xs py-0.5 px-1 rounded transition-colors ${
                isActive
                  ? "bg-[#163457] text-[#FFF4D6] font-semibold"
                  : "text-[#E4DAC3] hover:bg-[#0D213B]"
              }`}
              data-testid={`gauge-legend-${seg.mode}`}
            >
              <span className="flex items-center gap-2">
                <span
                  className="w-3 h-2.5 rounded-[2px] border border-black/40 shrink-0"
                  style={{ backgroundColor: seg.swatch }}
                />
                <span>{seg.label}</span>
              </span>
              <span className="tabular-nums font-medium text-[#F5E6C4]">{seg.pct}%</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
