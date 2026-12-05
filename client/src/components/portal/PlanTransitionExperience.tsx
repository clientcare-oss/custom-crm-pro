import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { toast } from "sonner";
import ScopedErrorBoundary from "@/components/ScopedErrorBoundary";
import { broadcastPageId } from "@/lib/pageIdRegistry";
import { RenewalConfirmModal } from "./renewal/RenewalConfirmModal";
import { RenewalOptionsSection } from "./renewal/RenewalOptionsSection";
import {
  buildTransitionOptions,
  computeRenewalGaugePercent,
  formatDaysLeftLabel,
  formatStoredRecordsLabel,
  isValidTransitionDirective,
  RENEWAL_COPY,
  RENEWAL_SCALE_TICK_COUNT,
  RENEWAL_WINDOW_DAYS,
  type TransitionDirective,
} from "./renewal/renewalHelpers";
import "@/styles/portalRenewal.css";

export type { TransitionDirective };

interface PlanTransitionExperienceProps {
  displayName?: string;
  effectiveStudent?: {
    id?: number | string;
    firstName?: string;
    lastName?: string;
  } | null;
  studentName?: string;
  studentGrade?: string;
  currentTierName?: string;
  studentId?: string;
  daysRemaining?: number;
  expirationDate?: string;
  storedRecordsCount?: number;
  onNavigateTab?: (tabId: string) => void;
  pageId?: string;
  pageName?: string;
}

/** Authentic 8-pointed golden Waypoint Compass Rose icon */
export function WaypointCompassRose({
  className = "w-6 h-6 text-amber-400",
}: {
  className?: string;
}) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} stroke="currentColor">
      <polygon points="12,2 14,10 12,12 10,10" fill="currentColor" fillOpacity="0.9" />
      <polygon points="12,22 14,14 12,12 10,14" fill="currentColor" fillOpacity="0.9" />
      <polygon points="22,12 14,14 12,12 14,10" fill="currentColor" fillOpacity="0.9" />
      <polygon points="2,12 10,14 12,12 10,10" fill="currentColor" fillOpacity="0.9" />
      <polygon points="18.5,5.5 13.5,10.5 12,12 13.5,13.5" fill="currentColor" fillOpacity="0.5" />
      <polygon points="5.5,18.5 10.5,13.5 12,12 10.5,10.5" fill="currentColor" fillOpacity="0.5" />
      <polygon points="18.5,18.5 13.5,13.5 12,12 10.5,13.5" fill="currentColor" fillOpacity="0.5" />
      <polygon points="5.5,5.5 10.5,10.5 12,12 13.5,10.5" fill="currentColor" fillOpacity="0.5" />
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="0.75" strokeDasharray="1.2 1.5" />
      <circle cx="12" cy="12" r="1.5" fill="#041126" stroke="currentColor" strokeWidth="1" />
    </svg>
  );
}

const RULER_TICKS = Array.from({ length: RENEWAL_SCALE_TICK_COUNT }, (_, idx) => idx);

export function PlanTransitionExperience({
  displayName: _displayName = "Parent Client",
  effectiveStudent,
  studentName: propStudentName,
  studentGrade: _studentGrade = "5th Grade → 6th Grade",
  currentTierName: _currentTierName = "Full IEP Representation (2025–2026)",
  studentId: propStudentId,
  daysRemaining = 48,
  expirationDate = "October 31, 2026",
  storedRecordsCount = 47,
  onNavigateTab,
  pageId = "PG-023-RNW",
  pageName = "Plan Renewal",
}: PlanTransitionExperienceProps) {
  const studentName =
    propStudentName ||
    (effectiveStudent
      ? `${effectiveStudent.firstName || ""} ${effectiveStudent.lastName || ""}`.trim()
      : "Liam Jenkins");
  const studentId = propStudentId || effectiveStudent?.id || 101;
  const storageKey = `waypoint_plan_transition_choice_${studentId}`;

  const [selectedDirective, setSelectedDirective] = useState<TransitionDirective>(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (isValidTransitionDirective(saved)) return saved;
    } catch {
      // ignore storage unavailability
    }
    return "renew-100";
  });

  const [advocacySubTier, setAdvocacySubTier] = useState<"renew-100" | "renew-55">(() => {
    try {
      return localStorage.getItem(storageKey) === "renew-55" ? "renew-55" : "renew-100";
    } catch {
      return "renew-100";
    }
  });

  const [toolsSubTier, setToolsSubTier] = useState<"tools-suite" | "vault-only">(() => {
    try {
      return localStorage.getItem(storageKey) === "vault-only" ? "vault-only" : "tools-suite";
    } catch {
      return "tools-suite";
    }
  });

  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [highlightPulse, setHighlightPulse] = useState(false);
  const optionsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    broadcastPageId({ id: pageId, name: pageName, category: "Portal" });
  }, [pageId, pageName]);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, selectedDirective);
    } catch {
      // ignore storage unavailability
    }
  }, [selectedDirective, storageKey]);

  const transitionOptions = useMemo(() => buildTransitionOptions(expirationDate), [expirationDate]);
  const activeOption = transitionOptions[selectedDirective] || transitionOptions["renew-100"];
  const gaugePercent = computeRenewalGaugePercent(daysRemaining, RENEWAL_WINDOW_DAYS);
  const knobPositionPercent = Math.max(4, Math.min(96, gaugePercent));

  const handleReviewOptionsClick = () => {
    optionsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    setHighlightPulse(true);
    window.setTimeout(() => setHighlightPulse(false), 1800);
  };

  const handleCommitDirective = (directive: TransitionDirective) => {
    setSelectedDirective(directive);
    if (directive === "renew-100" || directive === "renew-55") {
      setAdvocacySubTier(directive);
    } else if (directive === "tools-suite" || directive === "vault-only") {
      setToolsSubTier(directive);
    }
    setShowConfirmModal(true);
  };

  const handleConfirmDirective = () => {
    setIsSubmitting(true);
    window.setTimeout(() => {
      try {
        localStorage.setItem(storageKey, selectedDirective);
        setShowConfirmModal(false);
        toast.success("Plan renewal directive saved", {
          description: `Your preference for "${activeOption.title}" will take effect on ${expirationDate}.`,
        });
      } finally {
        setIsSubmitting(false);
      }
    }, 450);
  };

  return (
    <ScopedErrorBoundary moduleName="Plan Renewal">
      <div className="adm-rnw-page" data-testid="portal-plan-renewal-page">
        {/* ── FIRST-VIEW 4K ADMIRALTY STAGE ── */}
        <div className="adm-rnw-stage">
          {/* Top Header Row: Plan Renewal Heading + Recessed 60-Day Brass Chronometer Gauge */}
          <header className="adm-rnw-header-row">
            <div className="adm-rnw-title-block">
              <div className="adm-rnw-title-wrap">
                <h1 className="adm-rnw-title">{RENEWAL_COPY.title}</h1>
                <span className="adm-rnw-title-rule" aria-hidden="true" />
              </div>
              <p className="adm-rnw-subtitle">{RENEWAL_COPY.subtitle}</p>
            </div>

            <div
              className="adm-rnw-gauge-box"
              role="meter"
              aria-label="60-day renewal window remaining"
              aria-valuemin={0}
              aria-valuemax={RENEWAL_WINDOW_DAYS}
              aria-valuenow={Math.max(0, Math.min(RENEWAL_WINDOW_DAYS, daysRemaining))}
              data-testid="renewal-chronometer-gauge"
            >
              <div className="adm-rnw-gauge-top">
                <span className="adm-rnw-gauge-days">{formatDaysLeftLabel(daysRemaining)}</span>
                <span className="adm-rnw-gauge-pipe" aria-hidden="true" />
                <span className="adm-rnw-gauge-window">{RENEWAL_COPY.windowCaption}</span>
              </div>

              <div className="adm-rnw-ruler-wrap" aria-hidden="true">
                <span className="adm-rnw-ruler-endtick is-left" />
                <span className="adm-rnw-ruler-endtick is-right" />

                <div className="adm-rnw-ruler-groove">
                  <div className="adm-rnw-ruler-fill" style={{ width: `${gaugePercent}%` }} />
                </div>

                <div className="adm-rnw-ruler-ticks">
                  {RULER_TICKS.map((idx) => (
                    <span
                      key={idx}
                      className={`adm-rnw-ruler-tick${idx % 6 === 0 ? " is-major" : ""}`}
                    />
                  ))}
                </div>

                <span
                  className="adm-rnw-brass-knob"
                  style={{ left: `${knobPositionPercent}%` }}
                />
              </div>
            </div>
          </header>

          {/* Centerpiece: Hardcover Midnight-Navy Linen Folio Book + Clipped Cotton Access Card */}
          <section className="adm-rnw-folio-wrap" aria-label="Plan renewal folio overview">
            <div className="adm-rnw-folio-gilt" aria-hidden="true" />

            <div className="adm-rnw-folio">
              {/* Left Cover Panel (~72.2%): Linen Bookcloth + 4K Illuminated Lighthouse + Brushed Brass CTA */}
              <div className="adm-rnw-cover-left">
                <span className="adm-rnw-book-spine" aria-hidden="true" />

                <div className="adm-rnw-cover-copy">
                  <h2 className="adm-rnw-cover-heading">
                    <span>{RENEWAL_COPY.coverHeadingLine1}</span>
                    <span>{RENEWAL_COPY.coverHeadingLine2}</span>
                  </h2>
                  <p className="adm-rnw-cover-body">{RENEWAL_COPY.coverBody}</p>
                </div>

                <button
                  type="button"
                  onClick={handleReviewOptionsClick}
                  className="adm-rnw-brass-cta"
                  data-testid="review-renewal-options-btn"
                >
                  <span>{RENEWAL_COPY.coverCtaLabel}</span>
                  <ArrowRight className="w-[18px] h-[18px] shrink-0" strokeWidth={2.2} />
                </button>
              </div>

              {/* Right Inset Pocket Well (~27.8%): Square-Cornered Cotton Card + Brass Clasp + Angled Linen Pocket */}
              <aside className="adm-rnw-pocket-well" aria-label="Your current access summary">
                <div className="adm-rnw-access-card">
                  <img
                    src="/assets/portal-renewal/renewal-brass-clasp.png"
                    alt=""
                    aria-hidden="true"
                    className="adm-rnw-clasp-img"
                    draggable={false}
                  />

                  <h3 className="adm-rnw-access-title">
                    <span>{RENEWAL_COPY.accessCardHeadingLine1}</span>
                    <span>{RENEWAL_COPY.accessCardHeadingLine2}</span>
                  </h3>

                  <div className="adm-rnw-access-rule" aria-hidden="true" />

                  <div>
                    <p className="adm-rnw-access-label">{RENEWAL_COPY.accessEndLabel}</p>
                    <p className="adm-rnw-access-value" data-testid="renewal-expiration-date">
                      {expirationDate}
                    </p>
                  </div>

                  <div className="adm-rnw-access-rule" aria-hidden="true" />

                  <div>
                    <p className="adm-rnw-access-label">{RENEWAL_COPY.accessVaultLabel}</p>
                    <p className="adm-rnw-access-value" data-testid="renewal-stored-records">
                      {formatStoredRecordsLabel(storedRecordsCount)}
                    </p>
                  </div>
                </div>

                {/* Lower Textured Navy Linen Pocket with 45° Straight Diagonal Corner Cut */}
                <div className="adm-rnw-corner-pocket" aria-hidden="true">
                  <div className="adm-rnw-corner-pocket-fill" />
                  <svg
                    className="adm-rnw-corner-pocket-svg"
                    viewBox="0 0 240 68"
                    preserveAspectRatio="none"
                    focusable="false"
                  >
                    <polyline
                      points="0,23.5 208.8,23.5 240,0.8"
                      fill="none"
                      stroke="rgba(142, 178, 222, 0.36)"
                      strokeWidth="1.2"
                      vectorEffect="non-scaling-stroke"
                    />
                  </svg>
                </div>
              </aside>
            </div>
          </section>
        </div>

        {/* ── QUIET BELOW-THE-FOLD INTERACTIVE RENEWAL OPTIONS ── */}
        <div ref={optionsRef}>
          <RenewalOptionsSection
            selectedDirective={selectedDirective}
            advocacySubTier={advocacySubTier}
            toolsSubTier={toolsSubTier}
            expirationDate={expirationDate}
            highlightPulse={highlightPulse}
            pageId={pageId}
            pageName={pageName}
            onSelectCard={setSelectedDirective}
            onSelectAdvocacyTier={(tier) => {
              setAdvocacySubTier(tier);
              setSelectedDirective(tier);
            }}
            onSelectToolsTier={(tier) => {
              setToolsSubTier(tier);
              setSelectedDirective(tier);
            }}
            onCommitDirective={handleCommitDirective}
            onBackToBilling={onNavigateTab ? () => onNavigateTab("billing") : undefined}
            compassIcon={<WaypointCompassRose className="w-5 h-5 text-[#DFBE76]" />}
          />
        </div>

        {/* ── ADMIRALTY DIRECTIVE CONFIRMATION MODAL ── */}
        <RenewalConfirmModal
          isOpen={showConfirmModal}
          onOpenChange={setShowConfirmModal}
          activeOption={activeOption}
          studentName={studentName}
          expirationDate={expirationDate}
          isSubmitting={isSubmitting}
          onConfirm={handleConfirmDirective}
        />
      </div>
    </ScopedErrorBoundary>
  );
}

export default PlanTransitionExperience;
