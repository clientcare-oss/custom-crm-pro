/**
 * client/src/components/ui/WaypointPositionIndicator.tsx
 *
 * CRM-Wide Signature Component — Waypoint Position Indicator.
 *
 * Dimensional brushed champagne-brass triangular pointer riding a narrow recessed
 * mechanical vertical guide rail with a machined brass mounting carriage.
 *
 * Configurable sizes (Section 10):
 *  - small:    20px (16–22 CSS px) — compact rails, dense receipts
 *  - standard: 28px (24–32 CSS px) — run history boards, report inspection, navigation lists
 *  - large:    38px (34–44 CSS px) — Waypoint Document Holder multi-section forms & dialogs
 *
 * Tracking modes (Section 11):
 *  selected_row | active_section | focused_field | workflow_station |
 *  document_section | selected_evidence | meeting_topic | validation_error |
 *  inspection_point
 *
 * Strictly `pointer-events: none`; never blocks inputs, covers text, or shifts layout.
 * Honors `prefers-reduced-motion: reduce` automatically.
 */

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import "@/styles/waypointPositionIndicator.css";

export type WaypointPositionIndicatorSize = "small" | "standard" | "large";

export type WaypointPositionTrackingMode =
  | "selected_row"
  | "active_section"
  | "focused_field"
  | "workflow_station"
  | "document_section"
  | "selected_evidence"
  | "meeting_topic"
  | "validation_error"
  | "inspection_point";

export type WaypointPositionRailVariant =
  | "recessed-navy"
  | "brass-rod"
  | "receipt-margin"
  | "none";

const SIZE_PX: Record<WaypointPositionIndicatorSize, { h: number; w: number }> = {
  small: { h: 20, w: 18 },
  standard: { h: 28, w: 26 },
  large: { h: 38, w: 34 },
};

export interface WaypointPositionIndicatorProps {
  /** Vertical center Y coordinate (in px) relative to the rail container top */
  y: number;
  /** Whether a valid target has been measured */
  visible?: boolean;
  /** Size tier: small (20px) | standard (28px) | large (38px) */
  size?: WaypointPositionIndicatorSize;
  /** Semantic tracking purpose (exposed on data-tracking-mode for inspection & a11y diagnostics) */
  trackingMode?: WaypointPositionTrackingMode;
  /** Guide rail visual finish */
  railVariant?: WaypointPositionRailVariant;
  /** Show the machined brass mounting carriage attached to the guide rod */
  showCarriage?: boolean;
  /** Reposition immediately without 215ms glide (e.g., on first mount or scroll sync) */
  instant?: boolean;
  /** Active target ID for diagnostic / test visibility */
  activeTargetId?: string | null;
  /** Horizontal offset tweak (px) for fine mechanical alignment */
  offsetX?: number;
  /** Optional ref to the rail element for external measurement */
  railRef?: React.RefObject<HTMLDivElement | null>;
  className?: string;
  "data-testid"?: string;
}

export function WaypointPositionIndicator({
  y,
  visible = true,
  size = "standard",
  trackingMode = "selected_row",
  railVariant = "brass-rod",
  showCarriage = true,
  instant = false,
  activeTargetId = null,
  offsetX = -3,
  railRef,
  className,
  "data-testid": testId = "waypoint-position-indicator",
}: WaypointPositionIndicatorProps) {
  const dims = SIZE_PX[size];
  const topY = y - dims.h / 2;

  return (
    <div
      ref={railRef}
      aria-hidden="true"
      data-position-rail="true"
      data-tracking-mode={trackingMode}
      className={cn(
        "wpi-rail",
        railVariant !== "none" && `wpi-rail--${railVariant}`,
        className
      )}
    >
      {railVariant !== "none" && (
        <>
          <div className="wpi-guide-groove" />
          <div className="wpi-guide-rod" />
        </>
      )}

      <div
        data-testid={testId}
        data-position-indicator="true"
        data-tracking-mode={trackingMode}
        data-indicator-size={size}
        data-active-target={activeTargetId || ""}
        data-marker-y={Math.round(y)}
        className={cn(
          "wpi-pointer",
          `wpi-pointer--${size}`,
          instant ? "wpi-pointer--instant" : "wpi-pointer--glide",
          visible ? "opacity-100" : "opacity-0"
        )}
        style={{
          transform: `translate3d(${offsetX}px, ${topY.toFixed(1)}px, 0)`,
        }}
      >
        {showCarriage && <span className="wpi-carriage" />}

        <svg
          viewBox="0 0 30 28"
          width={dims.w}
          height={dims.h}
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="wpi-tip-svg"
        >
          <defs>
            <linearGradient id={`wpiBrassFace-${size}`} x1="0" y1="0" x2="0.85" y2="1">
              <stop offset="0%" stopColor="#FFF5D6" />
              <stop offset="32%" stopColor="#EAD08A" />
              <stop offset="68%" stopColor="#C89E4A" />
              <stop offset="100%" stopColor="#7C591A" />
            </linearGradient>
            <linearGradient id={`wpiBrassTop-${size}`} x1="0" y1="0" x2="1" y2="0.5">
              <stop offset="0%" stopColor="#FFFBEF" />
              <stop offset="100%" stopColor="#E4C170" />
            </linearGradient>
          </defs>
          {/* Dark lower metallic thickness bevel */}
          <path
            d="M1 3.5L28.5 14.8L1 26.5V3.5Z"
            fill="#563B0E"
          />
          {/* Main aged brushed champagne-brass triangular face */}
          <path
            d="M1 2L28 14L1 25.5V2Z"
            fill={`url(#wpiBrassFace-${size})`}
            stroke="#5A3E10"
            strokeWidth="1.25"
            strokeLinejoin="round"
          />
          {/* Fine polished upper bevel highlight */}
          <path
            d="M2.5 3.8L24.5 13.7"
            stroke={`url(#wpiBrassTop-${size})`}
            strokeWidth="1.6"
            strokeLinecap="round"
            opacity="0.88"
          />
          {/* Precision recessed rivet pin near mounting base */}
          <circle cx="6.2" cy="14" r="2.1" fill="#6F4F18" stroke="#F8E4AD" strokeWidth="0.7" />
        </svg>
      </div>
    </div>
  );
}

/**
 * Reusable measurement hook that computes the exact vertical center coordinate `y`
 * of `activeTargetId` inside `containerRef` relative to `railRef` across selection,
 * scroll, resize, and DOM updates (zero jitter, automatic clamping).
 */
export function useWaypointPositionTracker(options: {
  containerRef: React.RefObject<HTMLElement | null>;
  railRef: React.RefObject<HTMLElement | null>;
  activeTargetId: string | null;
  targetAttribute?: string;
  padding?: number;
  /** Optional per-user sessionStorage key to remember position when leaving & returning */
  persistKey?: string;
}): {
  y: number;
  visible: boolean;
  instant: boolean;
  recalculate: (instant?: boolean) => void;
} {
  const {
    containerRef,
    railRef,
    activeTargetId,
    targetAttribute = "data-position-id",
    padding = 14,
    persistKey,
  } = options;

  const [y, setY] = useState<number>(28);
  const [visible, setVisible] = useState<boolean>(false);
  const [instant, setInstant] = useState<boolean>(true);
  const prevTargetRef = useRef<string | null>(null);

  const measure = useCallback(
    (forceInstant = false) => {
      const container = containerRef.current;
      const rail = railRef.current;
      if (!container || !rail || !activeTargetId) {
        setVisible(false);
        return;
      }

      const railRect = rail.getBoundingClientRect();
      if (railRect.height <= 0) return;

      const targetEl = container.querySelector<HTMLElement>(
        `[${targetAttribute}="${CSS.escape(activeTargetId)}"]`
      );
      if (!targetEl) {
        setVisible(false);
        return;
      }

      const anchor =
        targetEl.querySelector<HTMLElement>("[data-position-anchor]") || targetEl;
      const anchorRect = anchor.getBoundingClientRect();
      const rawCenterY = anchorRect.top + anchorRect.height / 2 - railRect.top;
      const clampedY = Math.max(
        padding,
        Math.min(Math.max(padding, railRect.height - padding), rawCenterY)
      );

      setInstant(forceInstant);
      setY(clampedY);
      setVisible(true);
    },
    [containerRef, railRef, activeTargetId, targetAttribute, padding]
  );

  // Persist active position per user/browser session if requested
  useEffect(() => {
    if (!persistKey || !activeTargetId) return;
    try {
      sessionStorage.setItem(persistKey, activeTargetId);
    } catch {}
  }, [persistKey, activeTargetId]);

  useLayoutEffect(() => {
    const isInitial = prevTargetRef.current === null;
    prevTargetRef.current = activeTargetId;
    measure(isInitial);
    const raf = requestAnimationFrame(() => measure(isInitial));
    return () => cancelAnimationFrame(raf);
  }, [activeTargetId, measure]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const onSyncInstant = () => measure(true);
    container.addEventListener("scroll", onSyncInstant, { passive: true });
    window.addEventListener("resize", onSyncInstant, { passive: true });
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(onSyncInstant) : null;
    ro?.observe(container);
    if (railRef.current) ro?.observe(railRef.current);
    const mo =
      typeof MutationObserver !== "undefined"
        ? new MutationObserver(() => {
            requestAnimationFrame(() => measure(false));
          })
        : null;
    mo?.observe(container, { childList: true, subtree: false });

    return () => {
      container.removeEventListener("scroll", onSyncInstant);
      window.removeEventListener("resize", onSyncInstant);
      ro?.disconnect();
      mo?.disconnect();
    };
  }, [containerRef, railRef, measure]);

  return { y, visible, instant, recalculate: measure };
}
