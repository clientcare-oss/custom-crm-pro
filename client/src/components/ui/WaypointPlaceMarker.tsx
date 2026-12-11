/**
 * client/src/components/ui/WaypointPlaceMarker.tsx
 *
 * Signature Waypoint Interactive Window Brass Place Marker:
 *  - Recessed slim vertical track in the left inside margin
 *  - Single small right-pointing brushed-brass triangle (no tab stop, no drag)
 *  - Slides smoothly into vertical alignment with the focused section's heading
 *  - Stays steady when moving between fields inside the same section
 *  - Tracks scroll, viewport resize, mobile keyboard resize, and dynamic section changes
 *  - Instant positioning under prefers-reduced-motion: reduce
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

interface WaypointPlaceMarkerContextValue {
  activeSectionId: string | null;
  setActiveSection: (sectionId: string, opts?: { instant?: boolean }) => void;
  syncFromElement: (el: Element | null, opts?: { instant?: boolean }) => void;
  recalculatePosition: (opts?: { instant?: boolean }) => void;
}

const WaypointPlaceMarkerContext = createContext<WaypointPlaceMarkerContextValue | null>(
  null
);

export function useWaypointPlaceMarker(): WaypointPlaceMarkerContextValue | null {
  return useContext(WaypointPlaceMarkerContext);
}

const TRIANGLE_HEIGHT = 16;
const TRIANGLE_HALF = TRIANGLE_HEIGHT / 2;
const TRACK_END_PAD = 10;

function findHeadingForSection(sectionEl: Element): Element {
  const explicit = sectionEl.querySelector("[data-waypoint-heading]");
  if (explicit) return explicit;
  const heading = sectionEl.querySelector("h2, h3, h4, legend");
  return heading || sectionEl;
}

function getAllSections(root: HTMLElement): HTMLElement[] {
  return Array.from(
    root.querySelectorAll<HTMLElement>("[data-waypoint-section]")
  );
}

export interface WaypointMarkerBodyProps {
  children: React.ReactNode;
  /** Optional initial active section id (defaults to first section in DOM). */
  initialSectionId?: string | null;
  /** Optional external ref to the scrolling container. */
  scrollRef?: React.RefObject<HTMLDivElement | null>;
  className?: string;
  contentClassName?: string;
  /** Hide the recessed brass marker rail (e.g., on confirmation / single-section states). */
  hideMarker?: boolean;
}

export function WaypointMarkerBody({
  children,
  initialSectionId = null,
  scrollRef: externalScrollRef,
  className,
  contentClassName,
  hideMarker = false,
}: WaypointMarkerBodyProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const internalScrollRef = useRef<HTMLDivElement | null>(null);
  const scrollElRef = externalScrollRef ?? internalScrollRef;
  const railRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);

  const [activeSectionId, setActiveSectionId] = useState<string | null>(
    initialSectionId
  );
  const activeSectionRef = useRef<string | null>(initialSectionId);
  const [markerY, setMarkerY] = useState<number>(18);
  const [hasMeasured, setHasMeasured] = useState<boolean>(false);
  const [instantMove, setInstantMove] = useState<boolean>(true);

  const computeMarkerY = useCallback(
    (sectionId: string | null, instant: boolean) => {
      const scrollEl = scrollElRef.current;
      const railEl = railRef.current;
      if (!scrollEl || !railEl || hideMarker) return;

      const sections = getAllSections(scrollEl);
      if (sections.length === 0) return;

      let targetSection: HTMLElement | undefined;
      if (sectionId) {
        targetSection = sections.find(
          (s) => s.getAttribute("data-waypoint-section") === sectionId
        );
      }
      if (!targetSection) {
        targetSection = sections[0];
        const fallbackId = targetSection.getAttribute("data-waypoint-section");
        if (fallbackId && fallbackId !== activeSectionRef.current) {
          activeSectionRef.current = fallbackId;
          setActiveSectionId(fallbackId);
        }
      }

      const headingEl = findHeadingForSection(targetSection);
      const railRect = railEl.getBoundingClientRect();
      const headingRect = headingEl.getBoundingClientRect();
      if (railRect.height <= 0) return;

      const rawY =
        headingRect.top + headingRect.height / 2 - railRect.top - TRIANGLE_HALF;
      const minY = TRACK_END_PAD;
      const maxY = Math.max(minY, railRect.height - TRIANGLE_HEIGHT - TRACK_END_PAD);
      const clampedY = Math.max(minY, Math.min(maxY, rawY));

      setInstantMove(instant);
      setMarkerY(clampedY);
      setHasMeasured(true);
    },
    [hideMarker, scrollElRef]
  );

  const scheduleMeasure = useCallback(
    (sectionId: string | null, instant: boolean) => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = null;
        computeMarkerY(sectionId, instant);
      });
    },
    [computeMarkerY]
  );

  const setActiveSection = useCallback(
    (sectionId: string, opts?: { instant?: boolean }) => {
      const changed = activeSectionRef.current !== sectionId;
      activeSectionRef.current = sectionId;
      if (changed) {
        setActiveSectionId(sectionId);
      }
      // Smooth glide when switching sections (unless instant requested); steady when same section
      scheduleMeasure(sectionId, opts?.instant ?? !changed);
    },
    [scheduleMeasure]
  );

  const syncFromElement = useCallback(
    (el: Element | null, opts?: { instant?: boolean }) => {
      if (!el) return;
      const sectionEl = el.closest("[data-waypoint-section]");
      if (!sectionEl) return;
      const sectionId = sectionEl.getAttribute("data-waypoint-section");
      if (!sectionId) return;
      setActiveSection(sectionId, opts);
    },
    [setActiveSection]
  );

  const recalculatePosition = useCallback(
    (opts?: { instant?: boolean }) => {
      scheduleMeasure(activeSectionRef.current, opts?.instant ?? true);
    },
    [scheduleMeasure]
  );

  // Initial synchronous layout measurement + re-measure when hideMarker toggles
  useLayoutEffect(() => {
    if (hideMarker) return;
    computeMarkerY(activeSectionRef.current, true);
    const t = window.setTimeout(() => {
      computeMarkerY(activeSectionRef.current, true);
    }, 60);
    return () => window.clearTimeout(t);
  }, [hideMarker, computeMarkerY]);

  // Listen to focusin, scroll, window/visualViewport resize, ResizeObserver, and DOM mutations
  useEffect(() => {
    const scrollEl = scrollElRef.current;
    if (!scrollEl || hideMarker) return;

    const onFocusIn = (e: FocusEvent) => {
      const target = e.target as Element | null;
      syncFromElement(target, { instant: false });
    };

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if (!target) return;
      // Align immediately when clicking any interactive control inside a section
      if (
        target.closest(
          "input, textarea, select, button, [role='combobox'], [role='radio'], [role='checkbox'], [contenteditable='true']"
        )
      ) {
        syncFromElement(target, { instant: false });
      }
    };

    const onScrollOrResize = () => {
      // Zero-lag tracking during manual scroll or window resize
      scheduleMeasure(activeSectionRef.current, true);
    };

    scrollEl.addEventListener("focusin", onFocusIn);
    scrollEl.addEventListener("pointerdown", onPointerDown, { passive: true });
    scrollEl.addEventListener("scroll", onScrollOrResize, { passive: true });
    window.addEventListener("resize", onScrollOrResize, { passive: true });
    window.visualViewport?.addEventListener("resize", onScrollOrResize);
    window.visualViewport?.addEventListener("scroll", onScrollOrResize);

    const resizeObserver = new ResizeObserver(() => {
      scheduleMeasure(activeSectionRef.current, true);
    });
    resizeObserver.observe(scrollEl);
    if (scrollEl.firstElementChild) {
      resizeObserver.observe(scrollEl.firstElementChild);
    }

    const mutationObserver = new MutationObserver(() => {
      scheduleMeasure(activeSectionRef.current, true);
    });
    mutationObserver.observe(scrollEl, { childList: true, subtree: true });

    return () => {
      scrollEl.removeEventListener("focusin", onFocusIn);
      scrollEl.removeEventListener("pointerdown", onPointerDown);
      scrollEl.removeEventListener("scroll", onScrollOrResize);
      window.removeEventListener("resize", onScrollOrResize);
      window.visualViewport?.removeEventListener("resize", onScrollOrResize);
      window.visualViewport?.removeEventListener("scroll", onScrollOrResize);
      resizeObserver.disconnect();
      mutationObserver.disconnect();
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, [hideMarker, scrollElRef, syncFromElement, scheduleMeasure]);

  const contextValue = useMemo<WaypointPlaceMarkerContextValue>(
    () => ({
      activeSectionId,
      setActiveSection,
      syncFromElement,
      recalculatePosition,
    }),
    [activeSectionId, setActiveSection, syncFromElement, recalculatePosition]
  );

  return (
    <WaypointPlaceMarkerContext.Provider value={contextValue}>
      <div
        ref={wrapperRef}
        className={cn(
          "relative flex flex-1 min-h-0 overflow-hidden",
          className
        )}
      >
        {/* Left recessed vertical track + single brushed-brass triangle */}
        {!hideMarker && (
          <div
            ref={railRef}
            className="wp-marker-rail ml-2.5 sm:ml-4 my-1.5"
            aria-hidden="true"
            data-testid="waypoint-place-marker-rail"
          >
            <div className="wp-marker-groove" />
            <div
              data-testid="waypoint-place-marker"
              data-active-section={activeSectionId || ""}
              data-marker-y={Math.round(markerY)}
              className={cn(
                "wp-marker-triangle",
                instantMove ? "wp-marker-triangle--instant" : "wp-marker-triangle--glide",
                hasMeasured ? "opacity-100" : "opacity-0"
              )}
              style={{
                transform: `translate3d(0, ${markerY.toFixed(1)}px, 0)`,
              }}
            >
              <svg
                width="12"
                height="16"
                viewBox="0 0 12 16"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <defs>
                  <linearGradient id="wpBrassMarkerGrad" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#FFF2C6" />
                    <stop offset="46%" stopColor="#DFB766" />
                    <stop offset="100%" stopColor="#8F6722" />
                  </linearGradient>
                </defs>
                <path
                  d="M1 1.4L10.8 8L1 14.6V1.4Z"
                  fill="url(#wpBrassMarkerGrad)"
                  stroke="#6A4A16"
                  strokeWidth="0.9"
                  strokeLinejoin="round"
                />
                <path
                  d="M1.8 2.9L8.9 7.7"
                  stroke="rgba(255,250,232,0.72)"
                  strokeWidth="0.9"
                  strokeLinecap="round"
                />
              </svg>
            </div>
          </div>
        )}

        {/* Scrollable body aligned seamlessly with header & footer right edge */}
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
      </div>
    </WaypointPlaceMarkerContext.Provider>
  );
}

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
