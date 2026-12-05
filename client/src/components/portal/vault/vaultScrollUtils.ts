export interface GentleScrollHandle {
  didScroll: boolean;
  cancel: () => void;
}

type ScrolledTarget =
  | { kind: "element"; element: HTMLElement; startTop: number }
  | { kind: "window"; startTop: number };

const SCROLL_TOP_TOLERANCE_PX = 2;
const DEFAULT_SETTLE_DELAY_MS = 120;

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function getWindowScrollTop(): number {
  if (typeof window === "undefined") return 0;
  const docEl = document.scrollingElement || document.documentElement;
  return Math.max(
    window.scrollY || 0,
    window.pageYOffset || 0,
    docEl ? docEl.scrollTop : 0,
    document.body ? document.body.scrollTop : 0
  );
}

function collectScrolledTargets(anchorEl: HTMLElement | null): ScrolledTarget[] {
  const targets: ScrolledTarget[] = [];
  if (typeof window === "undefined") return targets;

  let current = anchorEl?.parentElement ?? null;
  while (current && current !== document.body && current !== document.documentElement) {
    if (current.scrollTop > SCROLL_TOP_TOLERANCE_PX) {
      targets.push({
        kind: "element",
        element: current,
        startTop: current.scrollTop,
      });
    }
    current = current.parentElement;
  }

  const windowTop = getWindowScrollTop();
  if (windowTop > SCROLL_TOP_TOLERANCE_PX) {
    targets.push({ kind: "window", startTop: windowTop });
  }

  return targets;
}

function setTargetScrollTop(target: ScrolledTarget, top: number): void {
  const clampedTop = Math.max(0, top);
  if (target.kind === "window") {
    if (typeof window.scrollTo === "function") {
      try {
        window.scrollTo({ top: clampedTop, behavior: "instant" });
        return;
      } catch {
        window.scrollTo(0, clampedTop);
      }
    }
    if (document.scrollingElement) {
      document.scrollingElement.scrollTop = clampedTop;
    }
    return;
  }

  if (typeof target.element.scrollTo === "function") {
    try {
      target.element.scrollTo({ top: clampedTop, behavior: "instant" });
      return;
    } catch {
      // Fallback below
    }
  }
  target.element.scrollTop = clampedTop;
}

/**
 * Gently scrolls the page (both any scrolled ancestor container such as the portal
 * viewport and the window/document root) smoothly back to the top (0px), then
 * invokes `onComplete`. If already at the top of the page, `onComplete` runs
 * immediately with zero delay.
 */
export function gentleScrollToPageTop(
  anchorEl: HTMLElement | null,
  onComplete: () => void,
  settleDelayMs = DEFAULT_SETTLE_DELAY_MS
): GentleScrollHandle {
  const targets = collectScrolledTargets(anchorEl);
  if (targets.length === 0) {
    onComplete();
    return { didScroll: false, cancel: () => {} };
  }

  const prefersReducedMotion =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (prefersReducedMotion || typeof window.requestAnimationFrame !== "function") {
    targets.forEach((t) => setTargetScrollTop(t, 0));
    onComplete();
    return { didScroll: false, cancel: () => {} };
  }

  const maxDistance = Math.max(...targets.map((t) => t.startTop));
  const durationMs = Math.round(Math.min(900, Math.max(420, 340 + maxDistance * 0.75)));

  let cancelled = false;
  let rafId: number | null = null;
  let settleTimerId: number | null = null;
  let startTime: number | null = null;

  const step = (now: number) => {
    if (cancelled) return;
    if (startTime === null) {
      startTime = now;
    }

    const progress = Math.min(1, (now - startTime) / durationMs);
    const eased = easeInOutCubic(progress);

    for (const target of targets) {
      setTargetScrollTop(target, target.startTop * (1 - eased));
    }

    if (progress < 1) {
      rafId = window.requestAnimationFrame(step);
      return;
    }

    rafId = null;
    for (const target of targets) {
      setTargetScrollTop(target, 0);
    }

    if (settleDelayMs > 0) {
      settleTimerId = window.setTimeout(() => {
        settleTimerId = null;
        if (!cancelled) onComplete();
      }, settleDelayMs);
    } else {
      onComplete();
    }
  };

  rafId = window.requestAnimationFrame(step);

  return {
    didScroll: true,
    cancel: () => {
      cancelled = true;
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (settleTimerId !== null) {
        window.clearTimeout(settleTimerId);
        settleTimerId = null;
      }
    },
  };
}
