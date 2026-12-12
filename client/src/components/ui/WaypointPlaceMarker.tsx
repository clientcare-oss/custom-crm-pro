/**
 * client/src/components/ui/WaypointPlaceMarker.tsx
 *
 * Waypoint Document Holder — Recessed Left Mechanical Track & Row-Tracking Brass Pointer.
 *
 * Behavior:
 *  - Tracks ROW-BY-ROW via [data-waypoint-row] (with seamless fallback to [data-waypoint-section])
 *  - Moving horizontally across fields in the same row keeps the pointer rock-steady
 *  - Moving to another row, adding a student, or hitting validation glides smoothly (210ms)
 *  - On scroll: follows the active row without jitter; if the active row scrolls out of view
 *    without active keyboard focus inside it, updates smoothly to the current visible working row
 *  - Always clamped cleanly inside the recessed vertical track; never obscures document content
 *  - Uses the 4K transparent machined brass pointer asset (/images/waypoint-window/brass-row-pointer-4k.png)
 *  - Respects prefers-reduced-motion: reduce
 */

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { cn } from "@/lib/utils";
import { WaypointPositionIndicator } from "@/components/ui/WaypointPositionIndicator";

export interface WaypointPlaceMarkerContextValue {
  activeSectionId: string | null;
  setActiveSection: (targetId: string, opts?: { instant?: boolean }) => void;
  setActiveTarget: (targetId: string, opts?: { instant?: boolean }) => void;
  syncFromElement: (el: Element | null, opts?: { instant?: boolean }) => void;
  recalculatePosition: (opts?: { instant?: boolean }) => void;
}

const WaypointPlaceMarkerContext =
  createContext<WaypointPlaceMarkerContextValue | null>(null);

export function useWaypointPlaceMarker(): WaypointPlaceMarkerContextValue | null {
  return useContext(WaypointPlaceMarkerContext);
}

export const useWaypointSectionTracker = useWaypointPlaceMarker;

const POINTER_HEIGHT = 38;
const POINTER_HALF = POINTER_HEIGHT / 2;
const TRACK_END_PAD = 18;

/** Return all trackable row targets first; if none exist, fall back to section targets. */
function getTrackTargets(root: HTMLElement): {
  elements: HTMLElement[];
  attr: "data-waypoint-row" | "data-waypoint-section";
} {
  const rows = Array.from(root.querySelectorAll<HTMLElement>("[data-waypoint-row]"));
  if (rows.length > 0) {
    return { elements: rows, attr: "data-waypoint-row" };
  }
  const sections = Array.from(
    root.querySelectorAll<HTMLElement>("[data-waypoint-section]")
  );
  return { elements: sections, attr: "data-waypoint-section" };
}

/** Find the exact vertical anchor element inside a row or section target. */
function findAlignmentAnchor(
  targetEl: HTMLElement,
  attr: "data-waypoint-row" | "data-waypoint-section"
): Element {
  const explicitAnchor = targetEl.querySelector("[data-waypoint-anchor]");
  if (explicitAnchor) return explicitAnchor;

  if (attr === "data-waypoint-row") {
    // Align cleanly to the vertical center of the row's primary input line (or tab/heading when collapsed)
    const firstInput = targetEl.querySelector(
      "input:not([type='hidden']), select, textarea, [role='radiogroup']"
    );
    if (firstInput) return firstInput;
    const explicitHeading = targetEl.querySelector("[data-waypoint-heading]");
    if (explicitHeading) return explicitHeading;
    return targetEl;
  }

  const explicitHeading = targetEl.querySelector("[data-waypoint-heading]");
  if (explicitHeading) return explicitHeading;
  const heading = targetEl.querySelector("h2, h3, h4, legend");
  return heading || targetEl;
}

export interface WaypointMarkerBodyProps {
  children: React.ReactNode;
  /** Optional initial active row or section id (defaults to first target in DOM). */
  initialSectionId?: string | null;
  /** Optional external ref to the scrolling container. */
  scrollRef?: React.RefObject<HTMLDivElement | null>;
  className?: string;
  contentClassName?: string;
  sheetClassName?: string;
  /** Render the illuminated ivory document sheet (default true) or legacy navy body. */
  ivorySurface?: boolean;
  /** Whether a brass document clip sits above the sheet (reserves generous top clearance). */
  hasClip?: boolean;
  /** Completion state for opening / confirmed-save sheet motion. */
  sheetPhase?: "entering" | "idle" | "withdrawing";
  /** Hide the recessed brass marker rail (e.g., on confirmation / compact states). */
  hideMarker?: boolean;
}

export function WaypointSectionTracker({
  children,
  initialSectionId = null,
  scrollRef: externalScrollRef,
  className,
  contentClassName,
  sheetClassName,
  ivorySurface = true,
  hasClip = false,
  sheetPhase = "idle",
  hideMarker = false,
}: WaypointMarkerBodyProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const internalScrollRef = useRef<HTMLDivElement | null>(null);
  const scrollElRef = externalScrollRef ?? internalScrollRef;
  const railRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);

  const [activeTargetId, setActiveTargetId] = useState<string | null>(
    initialSectionId
  );
  const activeTargetRef = useRef<string | null>(initialSectionId);
  const [markerY, setMarkerY] = useState<number>(44);
  const [hasMeasured, setHasMeasured] = useState<boolean>(false);
  const [instantMove, setInstantMove] = useState<boolean>(true);

  const computeMarkerY = useCallback(
    (requestedId: string | null, instant: boolean, allowScrollSwitch = false) => {
      const scrollEl = scrollElRef.current;
      const railEl = railRef.current;
      if (!scrollEl || !railEl || hideMarker) return;

      const { elements, attr } = getTrackTargets(scrollEl);
      if (elements.length === 0) return;

      const railRect = railEl.getBoundingClientRect();
      const scrollRect = scrollEl.getBoundingClientRect();
      if (railRect.height <= 0) return;

      let targetEl: HTMLElement | undefined;
      if (requestedId) {
        targetEl =
          elements.find((el) => el.getAttribute(attr) === requestedId) ||
          scrollEl.querySelector<HTMLElement>(
            `[data-waypoint-row="${CSS.escape(requestedId)}"], [data-waypoint-section="${CSS.escape(requestedId)}"]`
          ) ||
          undefined;
      }

      // If scrolling and no focused control is currently inside the active target,
      // switch cleanly to the visible working row when the active row leaves the viewport
      if (allowScrollSwitch && targetEl) {
        const activeEl = document.activeElement;
        const focusInsideTarget = activeEl && targetEl.contains(activeEl);
        const tRect = targetEl.getBoundingClientRect();
        const isOutOfView =
          tRect.bottom < scrollRect.top + 28 || tRect.top > scrollRect.bottom - 28;

        if (isOutOfView && !focusInsideTarget) {
          const visibleCandidate = elements.find((el) => {
            const r = el.getBoundingClientRect();
            return r.bottom >= scrollRect.top + 36 && r.top <= scrollRect.bottom - 36;
          });
          if (visibleCandidate) {
            targetEl = visibleCandidate;
            const nextId = visibleCandidate.getAttribute(attr);
            if (nextId && nextId !== activeTargetRef.current) {
              activeTargetRef.current = nextId;
              setActiveTargetId(nextId);
            }
          }
        }
      }

      if (!targetEl) {
        targetEl = elements[0];
        const fallbackId = targetEl.getAttribute(attr);
        if (fallbackId && fallbackId !== activeTargetRef.current) {
          activeTargetRef.current = fallbackId;
          setActiveTargetId(fallbackId);
        }
      }

      const anchorEl = findAlignmentAnchor(targetEl, attr);
      const anchorRect = anchorEl.getBoundingClientRect();
      const rawY =
        anchorRect.top + anchorRect.height / 2 - railRect.top - POINTER_HALF;
      const minY = TRACK_END_PAD;
      const maxY = Math.max(
        minY,
        railRect.height - POINTER_HEIGHT - TRACK_END_PAD
      );
      const clampedY = Math.max(minY, Math.min(maxY, rawY));

      setInstantMove(instant);
      setMarkerY(clampedY);
      setHasMeasured(true);
    },
    [hideMarker, scrollElRef]
  );

  const scheduleMeasure = useCallback(
    (targetId: string | null, instant: boolean, allowScrollSwitch = false) => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = null;
        computeMarkerY(targetId, instant, allowScrollSwitch);
      });
    },
    [computeMarkerY]
  );

  const setActiveTarget = useCallback(
    (targetId: string, opts?: { instant?: boolean }) => {
      const changed = activeTargetRef.current !== targetId;
      activeTargetRef.current = targetId;
      if (changed) {
        setActiveTargetId(targetId);
      }
      // Smooth mechanical glide on row change; rock-steady inside the same row
      scheduleMeasure(targetId, opts?.instant ?? !changed, false);
    },
    [scheduleMeasure]
  );

  const syncFromElement = useCallback(
    (el: Element | null, opts?: { instant?: boolean }) => {
      if (!el) return;
      const rowEl = el.closest("[data-waypoint-row]");
      if (rowEl) {
        const rowId = rowEl.getAttribute("data-waypoint-row");
        if (rowId) {
          setActiveTarget(rowId, opts);
          return;
        }
      }
      const sectionEl = el.closest("[data-waypoint-section]");
      if (sectionEl) {
        const sectionId = sectionEl.getAttribute("data-waypoint-section");
        if (sectionId) {
          setActiveTarget(sectionId, opts);
        }
      }
    },
    [setActiveTarget]
  );

  const recalculatePosition = useCallback(
    (opts?: { instant?: boolean }) => {
      scheduleMeasure(activeTargetRef.current, opts?.instant ?? true, false);
    },
    [scheduleMeasure]
  );

  // Synchronous initial positioning + settle measurement after opening animation
  useLayoutEffect(() => {
    if (hideMarker) return;
    computeMarkerY(activeTargetRef.current, true, false);
    const t1 = window.setTimeout(() => {
      computeMarkerY(activeTargetRef.current, true, false);
    }, 80);
    const t2 = window.setTimeout(() => {
      computeMarkerY(activeTargetRef.current, true, false);
    }, 360);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [hideMarker, computeMarkerY]);

  useEffect(() => {
    const scrollEl = scrollElRef.current;
    if (!scrollEl || hideMarker) return;

    const onFocusIn = (e: FocusEvent) => {
      syncFromElement(e.target as Element | null, { instant: false });
    };

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if (!target) return;
      if (
        target.closest(
          "input, textarea, select, button, label, [role='combobox'], [role='radio'], [role='checkbox'], [contenteditable='true']"
        )
      ) {
        syncFromElement(target, { instant: false });
      }
    };

    const onScroll = () => {
      scheduleMeasure(activeTargetRef.current, true, true);
    };

    const onResize = () => {
      scheduleMeasure(activeTargetRef.current, true, false);
    };

    scrollEl.addEventListener("focusin", onFocusIn);
    scrollEl.addEventListener("pointerdown", onPointerDown, { passive: true });
    scrollEl.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });
    window.visualViewport?.addEventListener("resize", onResize);
    window.visualViewport?.addEventListener("scroll", onResize);

    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(scrollEl);
    if (scrollEl.firstElementChild) {
      resizeObserver.observe(scrollEl.firstElementChild);
    }

    const mutationObserver = new MutationObserver(() => {
      scheduleMeasure(activeTargetRef.current, true, false);
    });
    mutationObserver.observe(scrollEl, { childList: true, subtree: true });

    return () => {
      scrollEl.removeEventListener("focusin", onFocusIn);
      scrollEl.removeEventListener("pointerdown", onPointerDown);
      scrollEl.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      window.visualViewport?.removeEventListener("resize", onResize);
      window.visualViewport?.removeEventListener("scroll", onResize);
      resizeObserver.disconnect();
      mutationObserver.disconnect();
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, [hideMarker, scrollElRef, syncFromElement, scheduleMeasure]);

  const contextValue = useMemo<WaypointPlaceMarkerContextValue>(
    () => ({
      activeSectionId: activeTargetId,
      setActiveSection: setActiveTarget,
      setActiveTarget,
      syncFromElement,
      recalculatePosition,
    }),
    [activeTargetId, setActiveTarget, syncFromElement, recalculatePosition]
  );

  const handleInteractiveSync = useCallback(
    (target: EventTarget | null) => {
      const el = target as Element | null;
      if (!el || hideMarker) return;
      if (
        el.closest(
          "input, textarea, select, button, label, [role='combobox'], [role='radio'], [role='checkbox'], [contenteditable='true']"
        )
      ) {
        syncFromElement(el, { instant: false });
      }
    },
    [hideMarker, syncFromElement]
  );

  return (
    <WaypointPlaceMarkerContext.Provider value={contextValue}>
      <div
        ref={wrapperRef}
        onFocusCapture={(e) => {
          if (!hideMarker) syncFromElement(e.target as Element | null, { instant: false });
        }}
        onClickCapture={(e) => handleInteractiveSync(e.target)}
        className={cn(
          ivorySurface ? "wp-holder-bay wp-surface-ivory" : "relative flex flex-1 min-h-0 overflow-hidden wp-surface-navy",
          className
        )}
      >
        {/* Left recessed vertical mechanical track + shared CRM-wide WaypointPositionIndicator */}
        {!hideMarker && (
          <div
            ref={railRef}
            className="wp-marker-rail"
            aria-hidden="true"
            data-testid="waypoint-place-marker-rail"
          >
            <WaypointPositionIndicator
              y={markerY + POINTER_HALF}
              visible={hasMeasured}
              size="large"
              trackingMode="focused_field"
              railVariant="recessed-navy"
              showCarriage={true}
              instant={instantMove}
              activeTargetId={activeTargetId}
              offsetX={-4}
              className="h-full w-full"
              data-testid="waypoint-place-marker"
            />
          </div>
        )}

        {/* Working document surface (illuminated warm ivory sheet OR dark navy body) */}
        {ivorySurface ? (
          <div
            className={cn(
              "wp-doc-sheet-frame",
              sheetPhase === "entering" && "wp-doc-sheet-frame--entering",
              sheetPhase === "withdrawing" && "wp-doc-sheet-frame--withdrawing",
              sheetClassName
            )}
          >
            <div
              ref={scrollElRef}
              className={cn(
                "wp-doc-scroll",
                hasClip ? "wp-doc-scroll--clipped" : "wp-doc-scroll--unclipped",
                contentClassName
              )}
            >
              {children}
            </div>
          </div>
        ) : (
          <div
            ref={scrollElRef}
            className={cn(
              "wp-window-scroll flex-1 min-w-0 overflow-y-auto py-4 pr-4 sm:pr-7",
              hideMarker ? "pl-4 sm:pl-7" : "pl-2 sm:pl-3",
              contentClassName
            )}
          >
            {children}
          </div>
        )}
      </div>
    </WaypointPlaceMarkerContext.Provider>
  );
}

/** Backwards-compatible export alias */
export const WaypointMarkerBody = WaypointSectionTracker;

export interface WaypointMarkerSectionProps
  extends React.HTMLAttributes<HTMLElement> {
  sectionId: string;
  heading?: React.ReactNode;
  headingAs?: "h3" | "h4";
  headerRight?: React.ReactNode;
  headingClassName?: string;
}

export function WaypointMarkerSection({
  sectionId,
  heading,
  headingAs = "h3",
  headerRight,
  headingClassName,
  className,
  children,
  ...rest
}: WaypointMarkerSectionProps) {
  const HeadingTag = headingAs;
  return (
    <section
      data-waypoint-section={sectionId}
      className={cn("space-y-3", className)}
      {...rest}
    >
      {heading && (
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <HeadingTag
            data-waypoint-heading
            className={cn("wp-section-heading", headingClassName)}
          >
            {heading}
          </HeadingTag>
          {headerRight}
        </div>
      )}
      {children}
    </section>
  );
}
