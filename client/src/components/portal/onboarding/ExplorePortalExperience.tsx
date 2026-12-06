import React, { useEffect } from "react";
import { ArrowRight, Check, CheckCircle2, Compass } from "lucide-react";
import PageIdBadge from "@/components/PageIdBadge";
import ScopedErrorBoundary from "@/components/ScopedErrorBoundary";
import { broadcastPageId } from "@/lib/pageIdRegistry";
import { TOUR_MODULES } from "../portalModuleRegistry";
import {
  computeExplorationProgress,
  EXPLORE_SCALE_TICK_COUNT,
  findNextUnexploredModule,
  formatExploredCountLabel,
  resolveExploreModuleIcon,
} from "./exploreHelpers";
import "@/styles/portalExploration.css";

interface ExplorePortalExperienceProps {
  onContinueExploring: () => void;
  onFinishTour: () => void;
  onNavigateTab: (tabId: string) => void;
  exploredModuleIds: string[];
}

const RULER_TICKS = Array.from({ length: EXPLORE_SCALE_TICK_COUNT }, (_, idx) => idx);

export function ExplorePortalExperience({
  onContinueExploring,
  onFinishTour,
  onNavigateTab,
  exploredModuleIds,
}: ExplorePortalExperienceProps) {
  useEffect(() => {
    broadcastPageId({
      id: "PG-027-S12",
      name: "Explore Portal Tour",
      category: "Portal Stage",
    });
  }, []);

  const progress = computeExplorationProgress(exploredModuleIds, TOUR_MODULES.length || 6);
  const nextArea = findNextUnexploredModule(TOUR_MODULES, exploredModuleIds);

  const handleContinue = () => {
    if (nextArea) {
      onNavigateTab(nextArea.id);
    } else {
      onContinueExploring();
    }
  };

  return (
    <ScopedErrorBoundary moduleName="Explore Your Portal">
      <div className="adm-exp-page" data-testid="portal-exploration-page">
        <div className="adm-exp-stage">
          {/* Top Header Row: Engraved Champagne-Gold Heading + Brass Exploration Chronometer */}
          <header className="adm-exp-header-row">
            <div className="adm-exp-title-block">
              <div className="adm-exp-title-wrap">
                <h1 className="adm-exp-title">
                  {progress.isAllComplete ? "You’ve Got It!" : "Explore Your Portal"}
                </h1>
                <span className="adm-exp-title-rule" aria-hidden="true" />
              </div>
              <p className="adm-exp-subtitle">
                {progress.isAllComplete
                  ? "You’ve visited every area of your Waypoint portal."
                  : "Take a relaxed look around at your own pace."}
              </p>
            </div>

            <div
              className="adm-exp-gauge-box"
              role="meter"
              aria-label="Portal exploration progress"
              aria-valuemin={0}
              aria-valuemax={progress.safeTotal}
              aria-valuenow={progress.exploredCount}
              data-testid="explore-progress-gauge"
            >
              <div className="adm-exp-gauge-top">
                <span className="adm-exp-gauge-count">
                  {formatExploredCountLabel(progress.exploredCount, progress.safeTotal)}
                </span>
                <span
                  className={`adm-exp-gauge-status${progress.isAllComplete ? " is-complete" : ""}`}
                >
                  {progress.isAllComplete ? "Complete" : `${progress.percent}%`}
                </span>
              </div>

              <div className="adm-exp-ruler-wrap" aria-hidden="true">
                <span className="adm-exp-ruler-endtick is-left" />
                <span className="adm-exp-ruler-endtick is-right" />
                <div className="adm-exp-ruler-groove">
                  <div
                    className="adm-exp-ruler-fill"
                    style={{ width: `${Math.max(8, progress.percent)}%` }}
                  />
                </div>
                <div className="adm-exp-ruler-ticks">
                  {RULER_TICKS.map((idx) => (
                    <span
                      key={idx}
                      className={`adm-exp-ruler-tick${idx % 6 === 0 ? " is-major" : ""}`}
                    />
                  ))}
                </div>
                <span
                  className="adm-exp-brass-knob"
                  style={{ left: `${progress.knobPercent}%` }}
                />
              </div>
            </div>
          </header>

          {/* Centerpiece: 4K Admiralty Woven-Linen & Antique Brass Pocket-Compass Hero Folio */}
          <section className="adm-exp-hero" aria-label="Portal tour overview">
            <div className="adm-exp-hero-copy">
              <span className={`adm-exp-hero-kicker${progress.isAllComplete ? " is-complete" : ""}`}>
                <Compass className="w-4 h-4 shrink-0" />
                <span>
                  {progress.isAllComplete ? "Exploration complete" : "Self-guided portal tour"}
                </span>
              </span>

              <h2 className="adm-exp-hero-heading">
                {progress.isAllComplete
                  ? "Your portal is ready whenever you are."
                  : "Everything for your family, organized in one calm place."}
              </h2>

              <p className="adm-exp-hero-body">
                {progress.isAllComplete
                  ? "You’ve seen how each part of Waypoint works together. Jump back into any area below whenever you need it."
                  : "Click any room below to look around. Each area you open checks itself off automatically, and you can stop the tour anytime."}
              </p>
            </div>

            <div className="adm-exp-hero-actions">
              {!progress.isAllComplete ? (
                <>
                  <button
                    type="button"
                    onClick={handleContinue}
                    className="adm-exp-gold-btn"
                    data-testid="explore-continue-btn"
                  >
                    <span>
                      {nextArea
                        ? `Visit ${nextArea.tourTitle || nextArea.name}`
                        : "Continue Exploring"}
                    </span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={onFinishTour}
                    className="adm-exp-navy-btn"
                    data-testid="explore-ready-btn"
                  >
                    <span>I’m Ready</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={onFinishTour}
                  className="adm-exp-gold-btn"
                  data-testid="explore-finish-btn"
                >
                  <Check className="w-4 h-4 shrink-0" strokeWidth={2.5} />
                  <span>Finish Exploring</span>
                </button>
              )}
            </div>
          </section>

          {/* Realistic Weathered-Brass & Patina-Navy Portal Destination Plaques */}
          <section className="adm-exp-areas-section" aria-label="Portal areas to explore">
            <div className="adm-exp-areas-header">
              <div>
                <h2 className="adm-exp-areas-title">Areas to Explore</h2>
                <p className="adm-exp-areas-hint">
                  Choose any area below to open it and see how it supports your family.
                </p>
              </div>
              <PageIdBadge id="PG-027-S12" name="Explore Portal Tour" />
            </div>

            <div className="adm-exp-areas-grid" data-testid="explore-areas-grid">
              {TOUR_MODULES.map((m) => {
                const isVisited = exploredModuleIds.includes(m.id);
                const iconSrc = resolveExploreModuleIcon(m.id);

                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onNavigateTab(m.id)}
                    className={`adm-exp-area-card${isVisited ? " is-visited" : ""}`}
                    data-testid={`explore-area-${m.id}`}
                  >
                    <img
                      src={iconSrc}
                      alt=""
                      aria-hidden="true"
                      className="adm-exp-area-icon"
                      draggable={false}
                    />

                    <div className="adm-exp-area-text">
                      <h3 className="adm-exp-area-name">{m.tourTitle || m.name}</h3>
                      <p className="adm-exp-area-desc">{m.tourDescription || m.description}</p>
                    </div>

                    <span
                      className={`adm-exp-area-status ${isVisited ? "is-visited" : "is-open"}`}
                    >
                      {isVisited ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>Visited</span>
                        </>
                      ) : (
                        <>
                          <span>Visit</span>
                          <ArrowRight className="w-4 h-4 shrink-0" />
                        </>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </ScopedErrorBoundary>
  );
}
