/**
 * client/src/components/ui/WaypointHardwareAssets.tsx
 *
 * Physical 4K & scalable machined brushed-brass hardware components for the
 * Waypoint Document Holder interactive window family:
 *  - WaypointCornerCaps   (4 solid folded machined brushed-brass corner brackets)
 *  - WaypointDocumentClip (centered 4K brushed-brass spring clip straddling header & ivory sheet)
 */

import React, { useId, useState } from "react";
import { cn } from "@/lib/utils";

/* ── 1. Machined Brushed-Brass Protective Corner Brackets ──────────────────── */
export function WaypointCornerCaps({ compact = false }: { compact?: boolean }) {
  const uid = useId().replace(/:/g, "");
  const capCls = cn("wp-corner-cap", compact && "wp-corner-cap--sm");

  return (
    <>
      {/* Top-Left */}
      <svg
        className={cn(capCls, "-top-[1px] -left-[1px]")}
        viewBox="0 0 36 36"
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`${uid}-tl`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FFF7DA" />
            <stop offset="32%" stopColor="#E4C170" />
            <stop offset="72%" stopColor="#BC9140" />
            <stop offset="100%" stopColor="#7C591C" />
          </linearGradient>
        </defs>
        <path
          d="M0 34V11C0 4.925 4.925 0 11 0H34V7.5H13C9.686 7.5 7.5 9.686 7.5 13V34H0Z"
          fill={`url(#${uid}-tl)`}
          stroke="#634514"
          strokeWidth="1"
        />
        <path
          d="M1.8 32.2V11.2C1.8 6.01 6.01 1.8 11.2 1.8H32.2"
          stroke="rgba(255,252,238,0.82)"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      </svg>

      {/* Top-Right */}
      <svg
        className={cn(capCls, "-top-[1px] -right-[1px]")}
        viewBox="0 0 36 36"
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`${uid}-tr`} x1="1" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFF7DA" />
            <stop offset="32%" stopColor="#E4C170" />
            <stop offset="72%" stopColor="#BC9140" />
            <stop offset="100%" stopColor="#7C591C" />
          </linearGradient>
        </defs>
        <path
          d="M36 34V11C36 4.925 31.075 0 25 0H2V7.5H23C26.314 7.5 28.5 9.686 28.5 13V34H36Z"
          fill={`url(#${uid}-tr)`}
          stroke="#634514"
          strokeWidth="1"
        />
        <path
          d="M34.2 32.2V11.2C34.2 6.01 29.99 1.8 24.8 1.8H3.8"
          stroke="rgba(255,252,238,0.82)"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      </svg>

      {/* Bottom-Left */}
      <svg
        className={cn(capCls, "-bottom-[1px] -left-[1px]")}
        viewBox="0 0 36 36"
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`${uid}-bl`} x1="0" y1="1" x2="1" y2="0">
            <stop offset="0%" stopColor="#FFF4D0" />
            <stop offset="34%" stopColor="#DFBA67" />
            <stop offset="74%" stopColor="#B88D3D" />
            <stop offset="100%" stopColor="#7A571B" />
          </linearGradient>
        </defs>
        <path
          d="M0 2V25C0 31.075 4.925 36 11 36H34V28.5H13C9.686 28.5 7.5 26.314 7.5 23V2H0Z"
          fill={`url(#${uid}-bl)`}
          stroke="#634514"
          strokeWidth="1"
        />
        <path
          d="M1.8 3.8V24.8C1.8 29.99 6.01 34.2 11.2 34.2H32.2"
          stroke="rgba(255,250,230,0.76)"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      </svg>

      {/* Bottom-Right */}
      <svg
        className={cn(capCls, "-bottom-[1px] -right-[1px]")}
        viewBox="0 0 36 36"
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`${uid}-br`} x1="1" y1="1" x2="0" y2="0">
            <stop offset="0%" stopColor="#FFF4D0" />
            <stop offset="34%" stopColor="#DFBA67" />
            <stop offset="74%" stopColor="#B88D3D" />
            <stop offset="100%" stopColor="#7A571B" />
          </linearGradient>
        </defs>
        <path
          d="M36 2V25C36 31.075 31.075 36 25 36H2V28.5H23C26.314 28.5 28.5 26.314 28.5 23V2H36Z"
          fill={`url(#${uid}-br)`}
          stroke="#634514"
          strokeWidth="1"
        />
        <path
          d="M34.2 3.8V24.8C34.2 29.99 29.99 34.2 24.8 34.2H3.8"
          stroke="rgba(255,250,230,0.76)"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      </svg>
    </>
  );
}

/* ── 2. Centered 4K Brushed-Brass Spring Document Clip ─────────────────────── */
export function WaypointDocumentClip({
  size = "large",
  phase = "idle",
}: {
  size?: "large" | "medium";
  phase?: "entering" | "idle" | "releasing";
}) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div
      className="wp-doc-clip-anchor"
      aria-hidden="true"
      data-testid="waypoint-document-clip"
      data-clip-phase={phase}
    >
      {!imgFailed ? (
        <img
          src="/images/waypoint-window/brass-document-clip-4k.png"
          alt=""
          draggable={false}
          onError={() => setImgFailed(true)}
          className={cn(
            "wp-doc-clip-img",
            size === "medium" && "wp-doc-clip-img--medium",
            phase === "entering" && "wp-doc-clip-img--entering",
            phase === "releasing" && "wp-doc-clip-img--releasing"
          )}
        />
      ) : (
        <svg
          viewBox="0 0 268 58"
          fill="none"
          className={cn(
            "wp-doc-clip-img",
            size === "medium" && "wp-doc-clip-img--medium",
            phase === "entering" && "wp-doc-clip-img--entering",
            phase === "releasing" && "wp-doc-clip-img--releasing"
          )}
        >
          <defs>
            <linearGradient id="wpClipFallbackBar" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#9C7838" />
              <stop offset="28%" stopColor="#F8E7B6" />
              <stop offset="56%" stopColor="#D3AD5D" />
              <stop offset="86%" stopColor="#8C6625" />
              <stop offset="100%" stopColor="#B89143" />
            </linearGradient>
          </defs>
          <rect x="98" y="3" width="72" height="17" rx="4" fill="#6E4F1B" stroke="#D9B566" />
          <rect
            x="4"
            y="18"
            width="260"
            height="34"
            rx="12"
            fill="url(#wpClipFallbackBar)"
            stroke="#6A4B16"
            strokeWidth="1.2"
          />
          <circle cx="22" cy="35" r="4.5" fill="#7D5A1E" stroke="#F4DC9A" strokeWidth="1.2" />
          <circle cx="246" cy="35" r="4.5" fill="#7D5A1E" stroke="#F4DC9A" strokeWidth="1.2" />
        </svg>
      )}
    </div>
  );
}
