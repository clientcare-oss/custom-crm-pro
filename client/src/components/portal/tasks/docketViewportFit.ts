export const DOCKET_ASPECT_WIDTH = 999;
export const DOCKET_ASPECT_HEIGHT = 506;
export const DOCKET_ASPECT_RATIO = DOCKET_ASPECT_WIDTH / DOCKET_ASPECT_HEIGHT;

export interface DocketViewportInput {
  /** Visible height of the portal scroll viewport (.adm-portal-scroller clientHeight). */
  viewportHeight: number;
  /** Usable horizontal width inside the tasks page content column. */
  availableWidth: number;
  /** Measured height of the Tasks heading row above the docket. */
  headerHeight: number;
  /** Top padding above the header inside the first-view stage. */
  topPadding?: number;
  /** Vertical gap between the Tasks header and the top of the docket. */
  headerToDocketGap?: number;
  /** Clean breathing room reserved directly beneath the docket's bottom border (includes soft shadow clearance). */
  bottomBreathingRoom?: number;
  /** Maximum docket width cap on ultra-wide monitors so typography remains well-proportioned. */
  maxWidthCap?: number;
}

export interface DocketViewportMetrics {
  /** Exact docket width (px) maximizing size while fitting 100% in the first view at native 999:506 ratio. */
  docketWidth: number;
  /** Exact docket height (px) at native 999:506 ratio. */
  docketHeight: number;
  /** Exact first-view min-height (px) including top padding. */
  firstViewMinHeight: number;
  /** Exact min-height (px) for the inner first-view stage below page top padding so next section stays strictly below the fold. */
  firstViewStageMinHeight: number;
}

/**
 * Computes the largest possible Task Docket dimensions that preserve its exact
 * native 999:506 studio proportions while fitting completely inside the first
 * viewport (including both paging arrows, task count, bottom border, and subtle
 * breathing room below) with the next section pushed strictly below the fold.
 */
export function computeDocketLayoutMetrics({
  viewportHeight,
  availableWidth,
  headerHeight,
  topPadding = 12,
  headerToDocketGap = 16,
  bottomBreathingRoom = 26,
  maxWidthCap = 1220,
}: DocketViewportInput): DocketViewportMetrics {
  const safeViewportH = Math.max(360, viewportHeight);
  const safeAvailW = Math.max(280, Math.min(availableWidth, maxWidthCap));
  const reservedVertical = topPadding + Math.max(0, headerHeight) + headerToDocketGap + bottomBreathingRoom;
  const maxDocketH = Math.max(180, safeViewportH - reservedVertical);

  const widthFromHeight = maxDocketH * DOCKET_ASPECT_RATIO;
  const docketWidth = Math.floor(Math.min(safeAvailW, widthFromHeight));
  const docketHeight = Math.round(docketWidth / DOCKET_ASPECT_RATIO);

  // Guarantee first-view stage spans at least the full visible portal viewport
  // so nothing from the Completed tasks section below can peek into the initial screen.
  const minRequiredH = topPadding + Math.max(0, headerHeight) + headerToDocketGap + docketHeight + bottomBreathingRoom;
  const firstViewMinHeight = Math.max(Math.ceil(safeViewportH), Math.ceil(minRequiredH));
  const firstViewStageMinHeight = Math.max(0, firstViewMinHeight - Math.ceil(topPadding));

  return {
    docketWidth,
    docketHeight,
    firstViewMinHeight,
    firstViewStageMinHeight,
  };
}
