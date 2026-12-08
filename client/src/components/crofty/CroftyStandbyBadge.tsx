import React from "react";
import { cn } from "@/lib/utils";

interface CroftyStandbyBadgeProps {
  isExpanded: boolean;
  isActiveGuidance: boolean;
  isChatOpen: boolean;
  hasAttentionAlert: boolean;
  isProcessing: boolean;
  hasActiveTimer: boolean;
  firstMateState: "ALERT" | "LIVE" | "PAUSED" | "READY";
  onClick: () => void;
}

/**
 * Official 4K Standby Appearance for Crofty the Compass.
 * Preserves his entire character (eyes, compass face, arms, feet, circular navy housing,
 * brass bezel, screws, and cardinal diamond lugs) at ~84px desktop / 68px compact mobile.
 */
export function CroftyStandbyBadge({
  isExpanded,
  isActiveGuidance,
  isChatOpen,
  hasAttentionAlert,
  isProcessing,
  hasActiveTimer,
  firstMateState,
  onClick,
}: CroftyStandbyBadgeProps) {
  const isIlluminated = isExpanded || isActiveGuidance || isChatOpen || isProcessing;

  return (
    <button
      type="button"
      onClick={onClick}
      data-crofty-target="crofty-standby-badge"
      aria-label={isExpanded ? "Collapse Crofty the Compass controls" : "Open Crofty the Compass"}
      aria-expanded={isExpanded}
      title={
        isExpanded
          ? "Crofty the Compass — Click to collapse"
          : "Crofty the Compass — Click for What's Next, Guide Me, I'm Stuck, Ask Crofty & CRM utilities"
      }
      className={cn(
        "group relative flex items-center justify-center shrink-0 rounded-full cursor-pointer select-none",
        "h-[68px] w-[68px] sm:h-[84px] sm:w-[84px]",
        "transition-transform duration-200 ease-out hover:scale-[1.04] active:scale-[0.97]",
        "focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/80"
      )}
    >
      {/* Restrained cool-blue active illumination halo (never garish neon) */}
      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute inset-[3px] rounded-full transition-all duration-300",
          isIlluminated
            ? "shadow-[0_0_16px_2px_rgba(56,189,248,0.42),0_10px_24px_rgba(0,0,0,0.75)]"
            : "shadow-[0_8px_20px_rgba(0,0,0,0.65)] group-hover:shadow-[0_0_12px_1px_rgba(197,160,89,0.38),0_10px_24px_rgba(0,0,0,0.75)]"
        )}
      />

      {/* Official full-character transparent Crofty asset */}
      <img
        src="/assets/crofty/crofty-badge.png"
        alt="Crofty the Compass"
        draggable={false}
        className="relative z-10 h-full w-full object-contain drop-shadow-[0_6px_12px_rgba(0,0,0,0.75)]"
      />

      {/* Restrained operational status pip (top-right rim) */}
      {firstMateState === "ALERT" || hasAttentionAlert ? (
        <span
          title={
            firstMateState === "ALERT"
              ? "First Mate live alert detected"
              : "Crofty has an exception requiring attention"
          }
          className="pointer-events-none absolute top-1 right-1 z-20 flex h-3 w-3 items-center justify-center"
        >
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400 opacity-65" />
          <span className="relative inline-flex h-2.5 w-2.5 rounded-full border border-[#1A1004] bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.9)]" />
        </span>
      ) : isProcessing || firstMateState === "LIVE" ? (
        <span
          title={firstMateState === "LIVE" ? "First Mate Live" : "Background process running"}
          className="pointer-events-none absolute top-1 right-1 z-20 flex h-3 w-3 items-center justify-center"
        >
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-sky-400 opacity-60" />
          <span className="relative inline-flex h-2.5 w-2.5 rounded-full border border-[#031326] bg-sky-400 shadow-[0_0_6px_rgba(56,189,248,0.9)]" />
        </span>
      ) : hasActiveTimer ? (
        <span
          title="Advocate stopwatch running"
          className="pointer-events-none absolute top-1 right-1 z-20 h-2.5 w-2.5 rounded-full border border-[#031326] bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.9)] animate-pulse"
        />
      ) : null}
    </button>
  );
}
