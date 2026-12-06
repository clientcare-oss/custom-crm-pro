export type ContinuousBookingSection = "appointments" | "compass";

export interface BookingCompassScrollMetrics {
  /** Currently active sidebar section ("appointments" = Book a Session, "compass" = Case Compass). */
  currentSection: ContinuousBookingSection;
  /** Distance (px) from top of visible scroll viewport to top of the Case Compass section. */
  compassTopOffset: number;
  /** Visible height (px) of the portal scroll container. */
  viewportHeight: number;
  /** Current scrollTop (px) of the portal scroll container. */
  scrollTop: number;
  /** Total scrollable content height (px) of the portal scroll container. */
  scrollHeight: number;
}

/**
 * Downward entry threshold: Case Compass becomes active once its top rises
 * into the upper 42% of the visible viewport (clearly scrolled past Book a Session).
 */
export const COMPASS_ENTER_VIEWPORT_RATIO = 0.42;

/**
 * Upward return threshold: Book a Session becomes active again once the user
 * scrolls back up far enough above Case Compass that its top drops below 62%
 * of the viewport (leaving Book a Session clearly in command of the screen).
 */
export const BOOK_RETURN_VIEWPORT_RATIO = 0.62;

/**
 * Resolves which continuous sidebar section ("appointments" vs "compass") should
 * own the sidebar monorail slider during manual scrolling, using an asymmetric
 * hysteresis deadband so the slider glides gently without ever jittering.
 */
export function resolveBookingCompassScrollSection({
  currentSection,
  compassTopOffset,
  viewportHeight,
  scrollTop,
  scrollHeight,
}: BookingCompassScrollMetrics): ContinuousBookingSection {
  const safeViewportH = Math.max(240, viewportHeight);
  const reachedBottom =
    scrollHeight > safeViewportH + 40 && scrollTop + safeViewportH >= scrollHeight - 36;

  if (currentSection === "appointments") {
    if (compassTopOffset <= safeViewportH * COMPASS_ENTER_VIEWPORT_RATIO || reachedBottom) {
      return "compass";
    }
    return "appointments";
  }

  // Currently on "compass": only slide back up to "appointments" once scrolled clearly above Case Compass
  if (scrollTop <= 48 || compassTopOffset >= safeViewportH * BOOK_RETURN_VIEWPORT_RATIO) {
    return "appointments";
  }

  return "compass";
}
