import React from "react";
import { Pause, Play } from "lucide-react";
import {
  VOYAGE_PARTICIPANT_ASSETS,
  type VoyageRecording,
  type VoyageSlideChapter,
} from "./voyageLogTypes";

interface VoyageProjectionScreenProps {
  recording: VoyageRecording;
  activeChapter: VoyageSlideChapter;
  isPlaying: boolean;
  screenHeightPx?: number;
  onTogglePlay: () => void;
  screenContainerRef?: React.RefObject<HTMLDivElement | null>;
}

/**
 * Photorealistic Nautical Pull-Down Projection Screen (PG-023-VOY)
 * Top cylindrical dark-navy roller with 3D machined brass end-caps, crisp split-view
 * presentation slide + 3-tile 4K video-call participant stack (or live Cloudflare
 * Stream playback when linked), and bottom weighted bar with brass pull-ring handle.
 */
export function VoyageProjectionScreen({
  recording,
  activeChapter,
  isPlaying,
  screenHeightPx,
  onTogglePlay,
  screenContainerRef,
}: VoyageProjectionScreenProps) {
  const hasCloudflareStream = Boolean(
    recording.cloudflareStreamId && recording.cloudflareStreamId.trim().length > 0
  );

  return (
    <div ref={screenContainerRef} className="adm-voyage-screen-unit" data-testid="voyage-projection-screen">
      {/* Top Straight Brushed-Navy Bar + Continuous Upper Old-Gold Hairline + Crisp Angled Gold End Caps */}
      <div className="adm-voyage-roller-top" aria-hidden="true">
        <span className="adm-voyage-roller-top-hairline" />
        <span className="adm-voyage-roller-cap is-left" />
        <span className="adm-voyage-roller-tube" />
        <span className="adm-voyage-roller-cap is-right" />
      </div>

      {/* Main Pull-Down Projection Canvas */}
      <div
        role="button"
        tabIndex={0}
        aria-label={isPlaying ? `Pause ${recording.title}` : `Play ${recording.title}`}
        onClick={onTogglePlay}
        onKeyDown={(e) => {
          if (e.key === " " || e.key === "Enter") {
            e.preventDefault();
            onTogglePlay();
          }
        }}
        className="adm-voyage-screen-frame"
        style={screenHeightPx ? { height: `${screenHeightPx}px`, aspectRatio: "auto" } : undefined}
      >
        <div className="adm-voyage-screen-roller-shadow" aria-hidden="true" />
        <div className="adm-voyage-screen-vignette" aria-hidden="true" />

        {hasCloudflareStream ? (
          <iframe
            title={recording.title}
            src={`https://iframe.videodelivery.net/${encodeURIComponent(recording.cloudflareStreamId || "")}`}
            className="w-full h-full border-0"
            allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture"
            allowFullScreen
          />
        ) : (
          <div className="adm-voyage-meeting-canvas">
            {/* Left ~71.5%: Live Shared Slide Deck / IEP Presentation Window */}
            <div className="adm-voyage-slide-pane">
              <div className="adm-voyage-slide-chrome" aria-hidden="true">
                <div className="adm-voyage-chrome-dots">
                  <span className="adm-voyage-chrome-dot bg-[#EC6A5E]" />
                  <span className="adm-voyage-chrome-dot bg-[#F4BF4F]" />
                  <span className="adm-voyage-chrome-dot bg-[#61C554]" />
                </div>
                <span className="adm-voyage-chrome-meta">100%</span>
              </div>

              <div className="adm-voyage-slide-sheet" data-testid="voyage-active-slide">
                <h3 className="adm-voyage-slide-deck-title">{activeChapter.deckTitle}</h3>
                <div className="adm-voyage-slide-divider" aria-hidden="true" />

                <div className="adm-voyage-slide-section-banner">
                  <h4 className="adm-voyage-slide-section-title">{activeChapter.sectionTitle}</h4>
                </div>

                <ul className="adm-voyage-slide-bullets">
                  {activeChapter.bullets.map((bullet, idx) => (
                    <li key={idx} className="adm-voyage-slide-bullet">
                      <span className="adm-voyage-slide-bullet-dot" aria-hidden="true" />
                      <span>{bullet}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Right ~28.5%: 3 Photorealistic 4K Video-Call Participant Tiles */}
            <div className="adm-voyage-participants-col">
              <div
                className={`adm-voyage-participant-tile ${
                  isPlaying && activeChapter.activeSpeaker === "advocate" ? "is-speaking" : ""
                }`}
              >
                <img
                  src={VOYAGE_PARTICIPANT_ASSETS.advocate}
                  alt="Waypoint special education advocate on video call"
                  draggable={false}
                />
              </div>
              <div
                className={`adm-voyage-participant-tile ${
                  isPlaying && activeChapter.activeSpeaker === "specialist" ? "is-speaking" : ""
                }`}
              >
                <img
                  src={VOYAGE_PARTICIPANT_ASSETS.specialist}
                  alt="Reading specialist presenting on video call"
                  draggable={false}
                />
              </div>
              <div
                className={`adm-voyage-participant-tile ${
                  isPlaying && activeChapter.activeSpeaker === "director" ? "is-speaking" : ""
                }`}
              >
                <img
                  src={VOYAGE_PARTICIPANT_ASSETS.director}
                  alt="IEP chairperson listening on video call"
                  draggable={false}
                />
              </div>
            </div>
          </div>
        )}

        {/* Discreet center Play/Pause indicator visible only on hover */}
        {!hasCloudflareStream && (
          <div className="adm-voyage-screen-play-hover" aria-hidden="true">
            <span className="adm-voyage-screen-play-badge">
              {isPlaying ? (
                <Pause className="w-6 h-6 text-[#F5D88F] fill-[#F5D88F]" />
              ) : (
                <Play className="w-6 h-6 text-[#F5D88F] fill-[#F5D88F] ml-0.5" />
              )}
            </span>
          </div>
        )}
      </div>

      {/* Bottom Weighted Pull-Down Hem Bar + Centered 3D Brass Pull-Ring Handle */}
      <div className="adm-voyage-hem-bottom" aria-hidden="true">
        <span className="adm-voyage-hem-cap is-left" />
        <span className="adm-voyage-hem-bar">
          <span className="adm-voyage-pull-ring" />
        </span>
        <span className="adm-voyage-hem-cap is-right" />
      </div>
    </div>
  );
}
