import React, { useId, useRef, useState } from "react";
import {
  computeFilmstripPositionPct,
  formatVoyageTime,
  resolveActiveFilmFrameIndex,
  secondsFromFilmstripRatio,
  VOYAGE_PARTICIPANT_ASSETS,
  type VoyageFilmFrame,
} from "./voyageLogTypes";

interface VoyageFilmstripScrubberProps {
  frames: VoyageFilmFrame[];
  currentTime: number;
  durationSeconds: number;
  beamZoneHeight?: number;
  filmstripHeight?: number;
  onSeek: (seconds: number) => void;
  onScrubStart?: () => void;
  onScrubEnd?: (seconds: number) => void;
}

const SPROCKET_COUNT = 28;

/**
 * Interactive 4K Brushed Champagne-Brass Projector Scrubber & Screen-Anchored Beam (PG-023-VOY)
 * - The one-piece brushed champagne-brass projector itself slides along the filmstrip's top edge,
 *   with its integrated downward gold triangular tip aimed at the exact linear playback position.
 * - Both upper corners of the translucent SVG light beam stay anchored to the lower-left (0%)
 *   and lower-right (100%) corners of the video screen while the narrow origin moves with the lens.
 * - Supports continuous mouse, touch, and keyboard scrubbing between thumbnails and resumes or
 *   holds playback cleanly on release.
 */
export function VoyageFilmstripScrubber({
  frames,
  currentTime,
  durationSeconds,
  beamZoneHeight,
  filmstripHeight,
  onSeek,
  onScrubStart,
  onScrubEnd,
}: VoyageFilmstripScrubberProps) {
  const framesGridRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const lastSeekSecondsRef = useRef<number>(currentTime);
  const gradUid = useId().replace(/:/g, "");

  const playheadPct = computeFilmstripPositionPct(currentTime, durationSeconds);
  const activeFrameIdx = resolveActiveFilmFrameIndex(
    currentTime,
    durationSeconds,
    frames.length
  );

  // Beam origin in 0..1000 SVG viewBox matching the 6px filmstrip side inset (~1% per side)
  const beamOriginX = 10 + playheadPct * 9.8;
  const halfLens = 14;
  const fanLeft = Math.max(0, beamOriginX - halfLens);
  const fanRight = Math.min(1000, beamOriginX + halfLens);
  const coreLeft = Math.max(0, beamOriginX - 7);
  const coreRight = Math.min(1000, beamOriginX + 7);
  const fanPoints = `0,0 1000,0 ${fanRight.toFixed(1)},100 ${fanLeft.toFixed(1)},100`;
  const corePoints = `0,0 1000,0 ${coreRight.toFixed(1)},100 ${coreLeft.toFixed(1)},100`;

  // Keep timestamp safely inside visible edges while tracking directly beneath the gold pointer tip
  const readoutPct = Math.min(96.5, Math.max(3.5, playheadPct));

  const scrubFromClientX = (clientX: number): number => {
    const grid = framesGridRef.current;
    if (!grid) return currentTime;
    const rect = grid.getBoundingClientRect();
    if (rect.width <= 0) return currentTime;
    const ratio = (clientX - rect.left) / rect.width;
    const nextSeconds = secondsFromFilmstripRatio(ratio, durationSeconds);
    lastSeekSecondsRef.current = nextSeconds;
    onSeek(nextSeconds);
    return nextSeconds;
  };

  const startScrub = (e: React.PointerEvent<HTMLElement>, syncImmediately: boolean) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    lastSeekSecondsRef.current = currentTime;
    onScrubStart?.();
    if (syncImmediately) {
      scrubFromClientX(e.clientX);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (!isDragging) return;
    scrubFromClientX(e.clientX);
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLElement>) => {
    if (!isDragging) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setIsDragging(false);
    onScrubEnd?.(lastSeekSecondsRef.current);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    const step = e.shiftKey ? 30 : 5;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      onSeek(Math.max(0, currentTime - step));
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      onSeek(Math.min(durationSeconds, currentTime + step));
    } else if (e.key === "Home") {
      e.preventDefault();
      onSeek(0);
    } else if (e.key === "End") {
      e.preventDefault();
      onSeek(durationSeconds);
    }
  };

  const zoneStyle = {
    ...(beamZoneHeight ? { "--voyage-beam-h": `${beamZoneHeight}px` } : {}),
    ...(filmstripHeight ? { "--voyage-filmstrip-h": `${filmstripHeight}px` } : {}),
  } as React.CSSProperties;

  return (
    <div
      className="adm-voyage-filmstrip-zone"
      style={zoneStyle}
      data-testid="voyage-filmstrip-scrubber"
      data-dragging={isDragging ? "true" : "false"}
    >
      {/* Dynamic Full-Width Translucent Beam Anchored to Screen Lower-Left & Lower-Right Corners */}
      <svg
        aria-hidden="true"
        data-testid="voyage-projector-beam"
        viewBox="0 0 1000 100"
        preserveAspectRatio="none"
        className="adm-voyage-beam-svg"
      >
        <defs>
          <radialGradient
            id={`beamFan-${gradUid}`}
            gradientUnits="userSpaceOnUse"
            cx={beamOriginX}
            cy={100}
            r={620}
          >
            <stop offset="0%" stopColor="#FFFDF5" stopOpacity="0.62" />
            <stop offset="14%" stopColor="#F5ECD8" stopOpacity="0.42" />
            <stop offset="36%" stopColor="#D7E6F7" stopOpacity="0.24" />
            <stop offset="70%" stopColor="#B0CCE8" stopOpacity="0.13" />
            <stop offset="100%" stopColor="#98BBE0" stopOpacity="0.07" />
          </radialGradient>

          <radialGradient
            id={`beamCore-${gradUid}`}
            gradientUnits="userSpaceOnUse"
            cx={beamOriginX}
            cy={100}
            r={230}
          >
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.72" />
            <stop offset="34%" stopColor="#FFF6DF" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#DCEAF9" stopOpacity="0" />
          </radialGradient>

          <linearGradient id={`beamTopFade-${gradUid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.72" />
            <stop offset="18%" stopColor="#FFFFFF" stopOpacity="0.96" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="1" />
          </linearGradient>

          <mask id={`beamMask-${gradUid}`}>
            <rect x="0" y="0" width="1000" height="100" fill={`url(#beamTopFade-${gradUid})`} />
          </mask>
        </defs>

        <g mask={`url(#beamMask-${gradUid})`}>
          <polygon points={fanPoints} fill={`url(#beamFan-${gradUid})`} />
          <polygon points={corePoints} fill={`url(#beamCore-${gradUid})`} />
        </g>
      </svg>

      {/* Aligned Track Layer (matches 8-frame grid horizontal bounds so 0..100% aligns pixel-exact with gold tip) */}
      <div className="adm-voyage-projector-track">
        {/* Soft Warm-White Optical Aperture Bloom sitting directly on the projector lens */}
        <div
          aria-hidden="true"
          className={`adm-voyage-lens-bloom ${isDragging ? "is-dragging" : ""}`}
          style={{ left: `${playheadPct.toFixed(3)}%` }}
        />

        {/* Draggable One-Piece Brushed Champagne-Brass Projector Scrubber with Integrated Downward Gold Tip */}
        <button
          type="button"
          role="slider"
          aria-label="Scrub recording timeline"
          aria-valuemin={0}
          aria-valuemax={durationSeconds}
          aria-valuenow={Math.floor(currentTime)}
          aria-valuetext={formatVoyageTime(currentTime)}
          data-testid="voyage-projector-scrubber"
          data-playhead-pct={playheadPct.toFixed(2)}
          onPointerDown={(e) => startScrub(e, false)}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          onKeyDown={handleKeyDown}
          className={`adm-voyage-projector-carriage ${isDragging ? "is-dragging" : ""}`}
          style={{ left: `${playheadPct.toFixed(3)}%` }}
        >
          <img
            src="/assets/portal-voyage/voyage-projector-scrubber.png?v=3"
            alt=""
            aria-hidden="true"
            draggable={false}
          />
        </button>
      </div>

      {/* Perforated Dark-Navy 35mm Filmstrip Track (Direct click/drag anywhere along the strip also scrubs cleanly) */}
      <div
        onPointerDown={(e) => startScrub(e, true)}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        className={`adm-voyage-filmstrip-rail ${isDragging ? "is-dragging" : ""}`}
      >
        {/* Top 35mm Sprocket Perforations */}
        <div className="adm-voyage-sprockets is-top" aria-hidden="true">
          {Array.from({ length: SPROCKET_COUNT }).map((_, i) => (
            <span key={i} className="adm-voyage-sprocket-hole" />
          ))}
        </div>

        {/* 8 Interactive Frame Thumbnails */}
        <div ref={framesGridRef} className="adm-voyage-frames-grid">
          {frames.map((frame, idx) => {
            const isActive = idx === activeFrameIdx;
            return (
              <div
                key={frame.id}
                data-testid={`voyage-film-frame-${idx}`}
                data-active={isActive ? "true" : "false"}
                title={`${formatVoyageTime(frame.seconds)} · ${frame.label}`}
                className={`adm-voyage-frame-cell ${isActive ? "is-active" : ""}`}
              >
                {frame.kind === "slide" ? (
                  <div className="adm-voyage-mini-slide">
                    <span className="adm-voyage-mini-slide-title">
                      {frame.slideSubheading || frame.slideHeading}
                    </span>
                    <span className="adm-voyage-mini-slide-bar" />
                    <span className="adm-voyage-mini-slide-line" />
                    <span className="adm-voyage-mini-slide-line is-short" />
                  </div>
                ) : (
                  <img
                    src={VOYAGE_PARTICIPANT_ASSETS[frame.kind]}
                    alt=""
                    draggable={false}
                  />
                )}
              </div>
            );
          })}
        </div>

        {/* Bottom 35mm Sprocket Perforations */}
        <div className="adm-voyage-sprockets is-bottom" aria-hidden="true">
          {Array.from({ length: SPROCKET_COUNT }).map((_, i) => (
            <span key={i} className="adm-voyage-sprocket-hole" />
          ))}
        </div>
      </div>

      {/* Live Tracking Champagne-Gold Timestamp Directly Beneath the Gold Pointer Tip */}
      <div className="adm-voyage-scrub-time-row">
        <span
          data-testid="voyage-scrub-time"
          className={`adm-voyage-scrub-time-readout ${isDragging ? "is-dragging" : ""}`}
          style={{ left: `${readoutPct.toFixed(3)}%` }}
        >
          {formatVoyageTime(currentTime)}
        </span>
      </div>
    </div>
  );
}
