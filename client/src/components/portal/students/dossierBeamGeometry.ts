export interface DossierBeamAnchorPoints {
  /** Horizontal center (px, relative to shared stage) of the active student's glowing LED pill. */
  ledCenterX: number;
  /** Vertical center/bottom (px, relative to shared stage) where the beam exits the active LED pill. */
  ledExitY: number;
  /** Bottom Y (px) of the machined student switcher bezel. */
  dockBottomY: number;
  /** Top Y (px) of the Student Dossier Plate's top brass header bar. */
  plateTopY: number;
  /** Left X (px) of the Student Dossier Plate's main outer vertical rim. */
  plateLeftX: number;
  /** Horizontal center (px) of the dossier plate's left U-notch crystal LED socket. */
  portCenterX: number;
  /** Vertical center (px) of the dossier plate's left U-notch crystal LED socket. */
  portCenterY: number;
}

export interface DossierBeamGeometryResult {
  /** Crisp orthogonal SVG path with smooth rounded 90-degree corners from active LED -> dossier LED port. */
  pathD: string;
  /** Y coordinate of the horizontal conduit channel running between the switcher bezel and dossier plate. */
  channelY: number;
  /** X coordinate of the vertical exterior conduit running cleanly beside the left brass gears. */
  leftChannelX: number;
}

/**
 * Builds the exact orthogonal rounded-corner photonic conduit path that drops
 * out of the currently selected student's LED bar, runs horizontally left above
 * the dossier plate's brushed-brass top rail, drops down outside the left brass
 * gear bay, and plugs straight right into the U-notch crystal LED socket.
 */
export function buildStudentToDossierBeamPath(
  pts: DossierBeamAnchorPoints
): DossierBeamGeometryResult {
  const gap = Math.max(12, pts.plateTopY - pts.dockBottomY);
  const channelY = Math.round(pts.dockBottomY + gap * 0.52);
  const leftChannelX = Math.max(8, Math.round(pts.plateLeftX - 24));

  const startX = Math.round(pts.ledCenterX);
  const startY = Math.round(pts.ledExitY);
  const portX = Math.round(pts.portCenterX);
  const portY = Math.round(pts.portCenterY);

  const dropDy = Math.max(4, channelY - startY);
  const horizDx = Math.max(8, startX - leftChannelX);
  const sideDy = Math.max(12, portY - channelY);
  const entryDx = Math.max(8, portX - leftChannelX);

  const baseR = 10;
  const r1 = Math.max(2, Math.min(baseR, dropDy * 0.45, horizDx * 0.35));
  const r2 = Math.max(2, Math.min(baseR, horizDx * 0.35, sideDy * 0.35));
  const r3 = Math.max(2, Math.min(baseR, sideDy * 0.35, entryDx * 0.45));

  const pathD = [
    `M ${startX} ${startY}`,
    `L ${startX} ${(channelY - r1).toFixed(1)}`,
    `Q ${startX} ${channelY} ${(startX - r1).toFixed(1)} ${channelY}`,
    `L ${(leftChannelX + r2).toFixed(1)} ${channelY}`,
    `Q ${leftChannelX} ${channelY} ${leftChannelX} ${(channelY + r2).toFixed(1)}`,
    `L ${leftChannelX} ${(portY - r3).toFixed(1)}`,
    `Q ${leftChannelX} ${portY} ${(leftChannelX + r3).toFixed(1)} ${portY}`,
    `L ${portX} ${portY}`,
  ].join(" ");

  return {
    pathD,
    channelY,
    leftChannelX,
  };
}

/**
 * Formats a 10-digit US phone string cleanly as "404-555-0144" to match
 * executive dossier styling while preserving non-standard international strings.
 */
export function formatDossierPhone(raw?: string | null): string {
  if (!raw) return "Not on file";
  const digits = String(raw).replace(/\D/g, "");
  if (digits.length === 10) {
    return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
  }
  if (digits.length === 11 && digits.startsWith("1")) {
    return `${digits.slice(1, 4)}-${digits.slice(4, 7)}-${digits.slice(7)}`;
  }
  return String(raw).trim();
}
