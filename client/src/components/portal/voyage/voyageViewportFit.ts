export const VOYAGE_SCREEN_ASPECT_RATIO = 2.05;

export interface VoyageViewportInput {
  /** Visible height of the portal content scroller (.adm-portal-scroller clientHeight). */
  viewportHeight: number;
  /** Visible width of the portal content scroller (.adm-portal-scroller clientWidth). */
  viewportWidth: number;
  /** Horizontal page padding (left + right combined). */
  horizontalPadding?: number;
  /** Top + bottom vertical breathing padding inside the first view. */
  verticalPadding?: number;
  /** Horizontal gap between the 1/3 meeting list and 2/3 viewer column. */
  columnGap?: number;
}

export interface VoyageViewportMetrics {
  /** True on desktop widths where left 1/3 list + right 2/3 viewer sit side by side. */
  isDesktopSplit: boolean;
  /** Exact width (px) of the left meeting list column (~1/3 of content width). */
  listColumnWidth: number;
  /** Exact fitted width (px) of the right cinema viewer unit (fills the full ~2/3 viewer column). */
  viewerWidth: number;
  /** Exact fitted height (px) of the projection screen canvas (maximized to fit the complete player above the fold). */
  screenHeight: number;
  /** Height (px) reserved between bottom screen bar and filmstrip so the soft projector light beam is clearly visible. */
  beamZoneHeight: number;
  /** Total height (px) of the 35mm perforated filmstrip rail. */
  filmstripHeight: number;
  /** Compact mode flag for tighter laptop viewports (e.g., Pic 1's ~420px scroller height). */
  isCompactHeight: boolean;
  /** Guaranteed first-view stage min-height (px) so nothing below the fold peeks in. */
  firstViewMinHeight: number;
}

/**
 * Computes exact side-by-side 1/3 list + 2/3 viewer proportions so the projection
 * screen fills the full two-thirds viewer column width while keeping the complete
 * Voyage Log player (title row through bottom playback controls) above the fold.
 */
export function computeVoyageViewportMetrics({
  viewportHeight,
  viewportWidth,
  horizontalPadding = 36,
  verticalPadding = 14,
  columnGap = 28,
}: VoyageViewportInput): VoyageViewportMetrics {
  const safeH = Math.max(340, viewportHeight);
  const safeW = Math.max(320, viewportWidth);
  const innerW = Math.max(280, safeW - horizontalPadding);
  const isDesktopSplit = safeW >= 820;
  const isCompactHeight = safeH < 520;

  // ~1/3 meeting list, ~2/3 full-width cinema viewer on desktop
  const effectiveGap = safeW >= 1200 ? Math.max(columnGap, 38) : Math.min(columnGap, 26);
  const listColumnWidth = isDesktopSplit
    ? Math.round(Math.min(368, Math.max(228, (innerW - effectiveGap) * 0.32)))
    : innerW;
  const maxViewerColumnW = isDesktopSplit
    ? Math.max(360, innerW - listColumnWidth - effectiveGap)
    : innerW;

  // Tight vertical chrome on compact laptop viewports so the screen stays as large as possible
  const titleRowH = isCompactHeight ? 38 : safeH < 640 ? 48 : 56;
  const topBarH = isCompactHeight ? 9 : 13;
  const bottomBarH = isCompactHeight ? 8 : 11;
  const beamZoneHeight = isCompactHeight
    ? Math.round(Math.max(22, Math.min(28, safeH * 0.056)))
    : Math.round(Math.max(30, Math.min(44, safeH * 0.068)));
  const filmstripHeight = isCompactHeight
    ? Math.round(Math.max(40, Math.min(46, safeH * 0.102)))
    : Math.round(Math.max(52, Math.min(68, safeH * 0.114)));
  const timestampRowH = isCompactHeight ? 14 : 18;
  const controlsRowH = isCompactHeight ? 26 : 34;

  const nonScreenVertical =
    verticalPadding +
    titleRowH +
    topBarH +
    bottomBarH +
    beamZoneHeight +
    filmstripHeight +
    timestampRowH +
    controlsRowH;

  const maxScreenH = Math.max(170, safeH - nonScreenVertical);

  // Fill the full 2/3 viewer column width (up to 980px on ultra-wide 4K) so the screen never shrinks into a narrow box
  const viewerWidth = Math.floor(Math.min(maxViewerColumnW, 980));
  const naturalScreenH = Math.round(viewerWidth / VOYAGE_SCREEN_ASPECT_RATIO);
  const screenHeight = Math.max(170, Math.min(naturalScreenH, maxScreenH));

  const totalViewerHeight =
    titleRowH +
    topBarH +
    screenHeight +
    bottomBarH +
    beamZoneHeight +
    filmstripHeight +
    timestampRowH +
    controlsRowH;

  const firstViewMinHeight = Math.max(
    Math.ceil(safeH),
    Math.ceil(totalViewerHeight + verticalPadding)
  );

  return {
    isDesktopSplit,
    listColumnWidth,
    viewerWidth,
    screenHeight,
    beamZoneHeight,
    filmstripHeight,
    isCompactHeight,
    firstViewMinHeight,
  };
}
