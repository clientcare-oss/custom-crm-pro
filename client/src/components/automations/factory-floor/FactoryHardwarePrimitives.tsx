/**
 * client/src/components/automations/factory-floor/FactoryHardwarePrimitives.tsx
 *
 * Reusable Waypoint Realism industrial hardware components for the Automation Factory:
 *  - JeweledPilotLight (crosshatched faceted jewel + aged brass riveted bezel)
 *  - StraightRollerTrack (precision brushed-steel cylindrical roller track + stanchions)
 *  - BranchingRollerJunction (curved S-bend steel roller tracks adapting to 2..N branches)
 *  - ShippingParcel (4K navy & brass parcel with live icon + plain-language label)
 *  - MaintenanceFlag (raised brass pole + amber pennant with !)
 *  - HangingMaintenanceTicket (ivory ticket on twin brass hooks + corrective CTA)
 *  - DecisionGateAssembly (raised beveled brass diamond atop 4K machined switch pedestal)
 *  - BranchSignPlaque (engraved YES green, NO blue, or multi-outcome riveted signs)
 */

import React, { useState } from "react";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Clock,
  Cpu,
  FileSignature,
  FileText,
  Link2,
  Mail,
  OctagonX,
  Phone,
  ShieldCheck,
  Tag,
  Users,
  Wallet,
  Waypoints,
  Zap,
} from "lucide-react";
import type {
  AutomationMaintenanceIssue,
  FloorParcelIcon,
  PilotLightColor,
} from "@shared/automationFactoryGraph";

// ─── 1. Corner Rivets Helper ─────────────────────────────────────────────────

export function CornerRivets({ small = false }: { small?: boolean }) {
  const cls = small ? "af-rivet af-rivet-sm" : "af-rivet";
  const inset = small ? "4px" : "6px";
  return (
    <>
      <span className={cls} style={{ top: inset, left: inset }} aria-hidden="true" />
      <span className={cls} style={{ top: inset, right: inset }} aria-hidden="true" />
      <span className={cls} style={{ bottom: inset, left: inset }} aria-hidden="true" />
      <span className={cls} style={{ bottom: inset, right: inset }} aria-hidden="true" />
    </>
  );
}

// ─── 2. Jeweled Crosshatched Industrial Pilot Light ──────────────────────────

const PILOT_PALETTES: Record<
  PilotLightColor,
  { core: string; mid: string; edge: string; glow: string; label: string }
> = {
  green: {
    core: "#b8ffd2",
    mid: "#2fd172",
    edge: "#0a4c25",
    glow: "rgba(47, 209, 114, 0.52)",
    label: "Operational",
  },
  amber: {
    core: "#fff1be",
    mid: "#f0a52c",
    edge: "#6e3f05",
    glow: "rgba(240, 165, 44, 0.56)",
    label: "Needs attention",
  },
  red: {
    core: "#ffd0d0",
    mid: "#e54545",
    edge: "#691010",
    glow: "rgba(229, 69, 69, 0.56)",
    label: "Critical failure",
  },
  white: {
    core: "#ffffff",
    mid: "#ebe3d0",
    edge: "#736a58",
    glow: "rgba(240, 232, 212, 0.42)",
    label: "Draft",
  },
  blue: {
    core: "#d0ebff",
    mid: "#3c95f2",
    edge: "#0d386b",
    glow: "rgba(60, 149, 242, 0.52)",
    label: "Processing",
  },
  unlit: {
    core: "#4c5c75",
    mid: "#233248",
    edge: "#0b1322",
    glow: "transparent",
    label: "Paused",
  },
};

export function JeweledPilotLight({
  color,
  size = 34,
  title,
}: {
  color: PilotLightColor;
  size?: number;
  title?: string;
}) {
  const pal = PILOT_PALETTES[color];
  const uid = React.useId().replace(/:/g, "");
  return (
    <span
      className="inline-flex items-center justify-center shrink-0"
      style={{
        width: size,
        height: size,
        filter: pal.glow !== "transparent" ? `drop-shadow(0 0 ${Math.round(size * 0.28)}px ${pal.glow})` : undefined,
      }}
      title={title || pal.label}
      aria-hidden="true"
    >
      <svg viewBox="0 0 44 44" width={size} height={size} className="block">
        <defs>
          <linearGradient id={`af-bez-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#f2db9f" />
            <stop offset="35%" stopColor="#b99044" />
            <stop offset="70%" stopColor="#694c1c" />
            <stop offset="100%" stopColor="#d8b56c" />
          </linearGradient>
          <radialGradient id={`af-lens-${uid}`} cx="38%" cy="34%" r="64%">
            <stop offset="0%" stopColor={pal.core} />
            <stop offset="42%" stopColor={pal.mid} />
            <stop offset="100%" stopColor={pal.edge} />
          </radialGradient>
          <pattern
            id={`af-facet-${uid}`}
            width="5"
            height="5"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <path
              d="M 0 0 L 5 0 M 0 0 L 0 5"
              stroke="rgba(255,255,255,0.28)"
              strokeWidth="0.7"
              fill="none"
            />
          </pattern>
          <clipPath id={`af-clip-${uid}`}>
            <circle cx="22" cy="22" r="14.2" />
          </clipPath>
        </defs>
        {/* Outer riveted brass retaining ring */}
        <circle cx="22" cy="22" r="20.5" fill={`url(#af-bez-${uid})`} stroke="#2b1e0a" strokeWidth="1" />
        <circle cx="22" cy="22" r="16.4" fill="#091220" stroke="#62471b" strokeWidth="0.9" />
        {/* Bezel bolts */}
        <circle cx="22" cy="4.2" r="1.15" fill="#46310f" />
        <circle cx="22" cy="39.8" r="1.15" fill="#46310f" />
        <circle cx="4.2" cy="22" r="1.15" fill="#46310f" />
        <circle cx="39.8" cy="22" r="1.15" fill="#46310f" />
        {/* Faceted jewel lens */}
        <circle cx="22" cy="22" r="14.2" fill={`url(#af-lens-${uid})`} />
        <rect
          x="7"
          y="7"
          width="30"
          height="30"
          fill={`url(#af-facet-${uid})`}
          clipPath={`url(#af-clip-${uid})`}
          opacity={color === "unlit" ? 0.22 : 0.65}
        />
        {/* Specular dome glint */}
        <ellipse
          cx="17.5"
          cy="15.8"
          rx="4.6"
          ry="2.6"
          transform="rotate(-24 17.5 15.8)"
          fill="rgba(255,255,255,0.68)"
          opacity={color === "unlit" ? 0.25 : 0.85}
        />
        <circle cx="22" cy="22" r="14.2" fill="none" stroke="rgba(0,0,0,0.45)" strokeWidth="1.2" />
      </svg>
    </span>
  );
}

// ─── 3. Parcel Icon Resolver ─────────────────────────────────────────────────

export function ParcelIcon({
  icon,
  className = "w-4 h-4 shrink-0 text-[#12223d]",
}: {
  icon: FloorParcelIcon;
  className?: string;
}) {
  switch (icon) {
    case "inquiry":
      return <Users className={className} />;
    case "calendar":
      return <Calendar className={className} />;
    case "clock":
      return <Clock className={className} />;
    case "mail":
      return <Mail className={className} />;
    case "file":
      return <FileText className={className} />;
    case "contract":
      return <FileSignature className={className} />;
    case "payment":
      return <Wallet className={className} />;
    case "stage":
      return <Waypoints className={className} />;
    case "tag":
      return <Tag className={className} />;
    case "link":
      return <Link2 className={className} />;
    case "phone":
      return <Phone className={className} />;
    case "approval":
      return <ShieldCheck className={className} />;
    case "ai":
      return <Cpu className={className} />;
    case "check":
      return <CheckCircle2 className={className} />;
    case "stop":
      return <OctagonX className={className} />;
    case "task":
      return <CheckSquare className={className} />;
    default:
      return <Zap className={className} />;
  }
}

// ─── 4. Brass Directional Arrow ──────────────────────────────────────────────

export function BrassFlowArrow({ size = 22 }: { size?: number }) {
  const uid = React.useId().replace(/:/g, "");
  return (
    <svg
      viewBox="0 0 28 18"
      width={size}
      height={Math.round(size * 0.65)}
      className="shrink-0 drop-shadow-[0_2px_4px_rgba(0,4,14,0.9)]"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`af-arrow-gold-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#f5de9f" />
          <stop offset="50%" stopColor="#cfab5f" />
          <stop offset="100%" stopColor="#8c6827" />
        </linearGradient>
      </defs>
      <path
        d="M 2 9 L 20 9 M 15 3 L 23 9 L 15 15"
        fill="none"
        stroke={`url(#af-arrow-gold-${uid})`}
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

// ─── 5. Physical Maintenance Flag (!) ────────────────────────────────────────

export function MaintenanceFlag({
  severity = "warning",
  title,
  position = "right",
}: {
  severity?: "warning" | "critical";
  title?: string;
  position?: "left" | "right";
}) {
  const isCritical = severity === "critical";
  const uid = React.useId().replace(/:/g, "");
  return (
    <span
      className={`inline-flex items-end shrink-0 select-none ${
        position === "left" ? "mr-1" : "ml-1"
      }`}
      title={title || "Requires maintenance"}
      aria-label={title || "Maintenance issue flagged"}
    >
      <svg
        viewBox="0 0 42 56"
        width="34"
        height="46"
        className="block drop-shadow-[0_5px_8px_rgba(0,4,14,0.9)]"
      >
        <defs>
          <linearGradient id={`af-pole-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#866224" />
            <stop offset="45%" stopColor="#f5dfa2" />
            <stop offset="100%" stopColor="#7a571e" />
          </linearGradient>
          <linearGradient id={`af-pennant-warn-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#f8cf6a" />
            <stop offset="52%" stopColor="#dda12b" />
            <stop offset="100%" stopColor="#a86f12" />
          </linearGradient>
          <linearGradient id={`af-pennant-crit-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#f07272" />
            <stop offset="52%" stopColor="#cc3636" />
            <stop offset="100%" stopColor="#851919" />
          </linearGradient>
        </defs>
        {/* Brass base socket */}
        <rect x="4" y="47" width="12" height="7" rx="1.5" fill={`url(#af-pole-${uid})`} stroke="#2b1e0a" strokeWidth="1" />
        {/* Vertical brass pole + finial */}
        <rect x="8.2" y="6" width="3.6" height="42" fill={`url(#af-pole-${uid})`} />
        <circle cx="10" cy="5.5" r="3" fill={`url(#af-pole-${uid})`} stroke="#3b280c" strokeWidth="0.8" />
        {/* Swallowtail/pennant physical metal flag */}
        <path
          d="M 11.5 10 L 39 11 L 34 21 L 39 31 L 11.5 32 Z"
          fill={isCritical ? `url(#af-pennant-crit-${uid})` : `url(#af-pennant-warn-${uid})`}
          stroke="#46300e"
          strokeWidth="1.2"
        />
        <text
          x="23.5"
          y="26"
          textAnchor="middle"
          fontSize="16"
          fontWeight="900"
          fill={isCritical ? "#fff5f5" : "#121822"}
          fontFamily="system-ui, sans-serif"
        >
          !
        </text>
      </svg>
    </span>
  );
}

// ─── 6. Straight Brushed-Steel Roller Conveyor Track ─────────────────────────

export function StraightRollerTrack({
  height = 22,
  showLegs = true,
}: {
  height?: number;
  showLegs?: boolean;
}) {
  const uid = React.useId().replace(/:/g, "");
  return (
    <div className="relative w-full pointer-events-none select-none" aria-hidden="true">
      <svg
        viewBox="0 0 600 26"
        preserveAspectRatio="none"
        className="w-full block drop-shadow-[0_6px_12px_rgba(0,4,14,0.88)]"
        style={{ height }}
      >
        <defs>
          <linearGradient id={`af-rail-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#354b6e" />
            <stop offset="35%" stopColor="#162845" />
            <stop offset="100%" stopColor="#071020" />
          </linearGradient>
          <linearGradient id={`af-roller-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#3a4a60" />
            <stop offset="32%" stopColor="#d4dee9" />
            <stop offset="56%" stopColor="#889ab2" />
            <stop offset="100%" stopColor="#263347" />
          </linearGradient>
          <pattern id={`af-rollers-${uid}`} width="16" height="16" patternUnits="userSpaceOnUse">
            <rect x="0" y="0" width="16" height="16" fill="#07101f" />
            <rect
              x="2"
              y="1"
              width="11"
              height="14"
              rx="2.5"
              fill={`url(#af-roller-${uid})`}
            />
          </pattern>
        </defs>
        {/* Top frame lip */}
        <rect x="0" y="0" width="600" height="4" fill={`url(#af-rail-${uid})`} />
        <line x1="0" y1="0.8" x2="600" y2="0.8" stroke="rgba(220,192,128,0.45)" strokeWidth="1" />
        {/* Brushed steel roller bed */}
        <rect x="0" y="4" width="600" height="15" fill={`url(#af-rollers-${uid})`} />
        {/* Bottom navy steel side-rail with brass trim */}
        <rect x="0" y="19" width="600" height="7" fill={`url(#af-rail-${uid})`} />
        <line x1="0" y1="19.5" x2="600" y2="19.5" stroke="rgba(220,192,128,0.42)" strokeWidth="0.9" />
        <line x1="0" y1="25.2" x2="600" y2="25.2" stroke="rgba(20,36,64,0.8)" strokeWidth="1" />
      </svg>
      {showLegs && (
        <div className="flex justify-between px-12 -mt-[1px]">
          <div className="w-2.5 h-3.5 bg-gradient-to-r from-[#5a431b] via-[#b89146] to-[#4a3513] border-x border-[#1e1508] opacity-85" />
          <div className="w-2.5 h-3.5 bg-gradient-to-r from-[#5a431b] via-[#b89146] to-[#4a3513] border-x border-[#1e1508] opacity-85" />
        </div>
      )}
    </div>
  );
}

// ─── 7. Precision S-Curve Branching Roller Junction (Adapts to 2..N Tracks) ─

export function BranchingRollerJunction({
  branchCount,
  height,
}: {
  branchCount: number;
  height: number;
}) {
  const uid = React.useId().replace(/:/g, "");
  const count = Math.max(2, branchCount);
  const w = 82;
  const h = Math.max(150, height);
  const entryY = h * 0.52;

  // Distribute outgoing track centerlines to align with the steel roller beds of each branch row
  const targetYs = Array.from({ length: count }, (_, i) => {
    if (count === 2) {
      return i === 0 ? h * 0.30 : h * 0.72;
    }
    const slotH = h / count;
    return slotH * i + slotH * 0.56;
  });

  // Sample cylindrical roller ticks along each cubic Bezier curve
  const buildPath = (ty: number) =>
    `M 0 ${entryY} C ${w * 0.48} ${entryY}, ${w * 0.44} ${ty}, ${w} ${ty}`;

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      width={w}
      height={h}
      className="shrink-0 block overflow-visible pointer-events-none select-none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`af-jrail-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#3c5478" />
          <stop offset="50%" stopColor="#142642" />
          <stop offset="100%" stopColor="#071122" />
        </linearGradient>
      </defs>
      {targetYs.map((ty, idx) => {
        const d = buildPath(ty);
        return (
          <g key={idx}>
            {/* Outer navy rail housing */}
            <path
              d={d}
              fill="none"
              stroke={`url(#af-jrail-${uid})`}
              strokeWidth="20"
              strokeLinecap="butt"
            />
            {/* Brass edge highlight */}
            <path
              d={d}
              fill="none"
              stroke="rgba(210,176,104,0.45)"
              strokeWidth="19"
              strokeDasharray="0"
              opacity="0.35"
            />
            {/* Dark roller trough */}
            <path d={d} fill="none" stroke="#081223" strokeWidth="14" />
            {/* Individual metallic cylindrical steel rollers curving along track */}
            <path
              d={d}
              fill="none"
              stroke="#b7c6d9"
              strokeWidth="11.5"
              strokeDasharray="6 4.5"
            />
            <path
              d={d}
              fill="none"
              stroke="#eef5fc"
              strokeWidth="4"
              strokeDasharray="3 7.5"
              opacity="0.65"
            />
          </g>
        );
      })}
    </svg>
  );
}

// ─── 8. Physical 4K Navy & Brass Shipping Parcel ─────────────────────────────

export function ShippingParcel({
  label,
  icon,
  technicalDetail,
  compact = false,
  muted = false,
  flagIssue,
  flagPosition = "right",
}: {
  label: string;
  icon: FloorParcelIcon;
  technicalDetail?: string;
  compact?: boolean;
  muted?: boolean;
  flagIssue?: AutomationMaintenanceIssue;
  flagPosition?: "left" | "right";
}) {
  return (
    <div
      className="relative inline-flex items-end shrink-0"
      title={technicalDetail ? `${label} — ${technicalDetail}` : label}
    >
      {flagIssue && flagPosition === "left" && (
        <div className="mb-1 -mr-1 z-10">
          <MaintenanceFlag
            severity={flagIssue.severity}
            title={`${flagIssue.title}: ${flagIssue.impact}`}
            position="left"
          />
        </div>
      )}

      <div
        className={`af-parcel-card ${compact ? "is-compact-sm" : ""} ${
          muted ? "opacity-75 saturate-75" : ""
        }`}
      >
        <img
          src="/images/automations/factory-floor/parcel-box.png"
          alt=""
          className="af-parcel-img"
          draggable={false}
        />
        <div className="af-parcel-face">
          <ParcelIcon icon={icon} className="w-3.5 h-3.5 shrink-0 text-[#132340]" />
          <span className="af-parcel-label">{label}</span>
        </div>
      </div>

      {flagIssue && flagPosition === "right" && (
        <div className="mb-1 -ml-1 z-10">
          <MaintenanceFlag
            severity={flagIssue.severity}
            title={`${flagIssue.title}: ${flagIssue.impact}`}
            position="right"
          />
        </div>
      )}
    </div>
  );
}

// ─── 9. Mechanical Switching Gate (Brass Diamond + 4K Switch Pedestal) ───────

export function DecisionGateAssembly({ question }: { question: string }) {
  return (
    <div className="relative flex flex-col items-center justify-center shrink-0 select-none z-10 -mx-1">
      {/* Raised beveled brushed-brass diamond plaque */}
      <div className="af-diamond-plaque">
        <div className="af-diamond-bg" aria-hidden="true" />
        <span className="af-diamond-text">{question}</span>
      </div>
      {/* 4K photorealistic machined brass switch gearbox, gear arc & lever */}
      <img
        src="/images/automations/factory-floor/switch-pedestal.png"
        alt="Mechanical switching gate"
        className="w-[74px] h-auto -mt-5 relative z-[2] drop-shadow-[0_10px_14px_rgba(0,4,14,0.92)] pointer-events-none"
        draggable={false}
      />
    </div>
  );
}

// ─── 10. Engraved Branch Sign Plaque ─────────────────────────────────────────

export function BranchSignPlaque({
  label,
  tone,
}: {
  label: string;
  tone: "yes" | "no" | "neutral" | "gold" | "teal" | "slate";
}) {
  return (
    <span className={`af-branch-sign tone-${tone}`}>
      <CornerRivets small />
      <span>{label}</span>
    </span>
  );
}

// ─── 11. Hanging Ivory Maintenance Ticket (Twin Brass Hooks) ─────────────────

export function HangingMaintenanceTicket({
  issues,
  compact = false,
  onAction,
}: {
  issues: AutomationMaintenanceIssue[];
  compact?: boolean;
  onAction: (issue: AutomationMaintenanceIssue) => void;
}) {
  const [idx, setIdx] = useState(0);
  if (!issues.length) return null;
  const safeIdx = Math.min(idx, issues.length - 1);
  const current = issues[safeIdx];

  const isEmailIssue = current.code === "email_disconnected";
  const isCritical = current.severity === "critical";

  return (
    <div className="af-ticket-wrap" role="status" aria-live="polite">
      <div className="af-ticket-hooks" aria-hidden="true">
        <span className="af-ticket-hook" />
        <span className="af-ticket-hook" />
      </div>
      <div className="af-ticket-body">
        <CornerRivets small />
        <div className="flex items-center gap-2.5 min-w-0">
          {isEmailIssue ? (
            <Mail className="w-4 h-4 shrink-0 text-[#b42c2c]" aria-hidden="true" />
          ) : (
            <AlertTriangle
              className={`w-4 h-4 shrink-0 ${isCritical ? "text-[#b42c2c]" : "text-[#a66608]"}`}
              aria-hidden="true"
            />
          )}
          <span className="font-bold text-[0.86rem] text-[#111b2e] whitespace-nowrap">
            {current.title}
          </span>
          {!compact && current.impact && (
            <>
              <span className="w-px h-4 bg-[#b9a57e] hidden sm:inline-block" aria-hidden="true" />
              <span className="text-[0.8rem] text-[#2a3448] font-medium hidden sm:inline">
                {current.impact}
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {issues.length > 1 && (
            <div className="inline-flex items-center gap-1 text-[0.72rem] font-semibold text-[#3f4a5e] bg-[#e5d9be] border border-[#bfa56f] rounded px-1.5 py-0.5">
              <button
                type="button"
                onClick={() => setIdx((i) => (i - 1 + issues.length) % issues.length)}
                className="p-0.5 hover:text-[#0d1628] cursor-pointer"
                aria-label="Previous maintenance issue"
              >
                <ChevronLeft className="w-3 h-3" />
              </button>
              <span className="tabular-nums">
                {safeIdx + 1}/{issues.length}
              </span>
              <button
                type="button"
                onClick={() => setIdx((i) => (i + 1) % issues.length)}
                className="p-0.5 hover:text-[#0d1628] cursor-pointer"
                aria-label="Next maintenance issue"
              >
                <ChevronRight className="w-3 h-3" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => onAction(current)}
            className="af-brass-btn text-xs px-3 py-1.5"
          >
            <Link2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{current.actionLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
