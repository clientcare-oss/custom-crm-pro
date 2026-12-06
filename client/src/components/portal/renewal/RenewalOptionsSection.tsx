import React from "react";
import { ArrowLeft, ArrowRight, Check, Minus } from "lucide-react";
import PageIdBadge from "@/components/PageIdBadge";
import {
  ADVOCACY_TIER_POINTS,
  RENEWAL_CHOICE_ICONS,
  TOOLS_TIER_POINTS,
  type TransitionDirective,
} from "./renewalHelpers";

interface RenewalOptionsSectionProps {
  selectedDirective: TransitionDirective;
  advocacySubTier: "renew-100" | "renew-55";
  toolsSubTier: "tools-suite" | "vault-only";
  expirationDate: string;
  highlightPulse: boolean;
  pageId: string;
  pageName: string;
  onSelectCard: (directive: TransitionDirective) => void;
  onSelectAdvocacyTier: (tier: "renew-100" | "renew-55") => void;
  onSelectToolsTier: (tier: "tools-suite" | "vault-only") => void;
  onCommitDirective: (directive: TransitionDirective) => void;
  onBackToBilling?: () => void;
  compassIcon: React.ReactNode;
}

export function RenewalOptionsSection({
  selectedDirective,
  advocacySubTier,
  toolsSubTier,
  expirationDate,
  highlightPulse,
  pageId,
  pageName,
  onSelectCard,
  onSelectAdvocacyTier,
  onSelectToolsTier,
  onCommitDirective,
  onBackToBilling,
  compassIcon,
}: RenewalOptionsSectionProps) {
  const isAdvocacySelected = selectedDirective === "renew-100" || selectedDirective === "renew-55";
  const isToolsSelected = selectedDirective === "tools-suite" || selectedDirective === "vault-only";
  const isNoPlanSelected = selectedDirective === "no-plan";

  const advocacyPrice = advocacySubTier === "renew-100" ? "$100" : "$55";
  const toolsPrice = toolsSubTier === "tools-suite" ? "$35" : "$15";
  const advocacyPoints = ADVOCACY_TIER_POINTS[advocacySubTier];
  const toolsPoints = TOOLS_TIER_POINTS[toolsSubTier];

  return (
    <section
      className="adm-rnw-below-fold"
      aria-label="Continuation and renewal options"
      data-testid="renewal-options-section"
    >
      <div className="adm-rnw-section-head">
        <div>
          <h2 className="adm-rnw-section-title">Choose your plan</h2>
          <p className="adm-rnw-section-sub">
            Your choice takes effect on {expirationDate}. You can change it anytime before then.
          </p>
        </div>

        {onBackToBilling && (
          <button
            type="button"
            onClick={onBackToBilling}
            className="adm-rnw-back-btn"
          >
            <ArrowLeft className="w-4 h-4 text-[#EBC46E] shrink-0" />
            <span>Billing &amp; Payments</span>
          </button>
        )}
      </div>

      <div className={`adm-rnw-options-grid${highlightPulse ? " is-highlighted" : ""}`}>
        {/* ── CHOICE 1: KEEP AN ADVOCATE ── */}
        <div
          onClick={() => onSelectCard(advocacySubTier)}
          className={`adm-rnw-option-card${isAdvocacySelected ? " is-selected" : ""}`}
          role="button"
          tabIndex={0}
          aria-pressed={isAdvocacySelected}
          data-testid="renewal-choice-advocacy"
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onSelectCard(advocacySubTier);
            }
          }}
        >
          <div className="adm-rnw-card-body">
            <div className="adm-rnw-card-top">
              <img
                src={RENEWAL_CHOICE_ICONS.advocate}
                alt=""
                aria-hidden="true"
                className="adm-rnw-card-medallion"
                draggable={false}
              />
              <div className="min-w-0 flex-1">
                <span className={`adm-rnw-plaque-tag${isAdvocacySelected ? " is-selected" : ""}`}>
                  {isAdvocacySelected ? "Selected · Recommended" : "Recommended"}
                </span>
                <h3 className="adm-rnw-card-title">Keep an Advocate</h3>
              </div>
            </div>

            <div className="adm-rnw-price-row">
              <span className="adm-rnw-price-amount">{advocacyPrice}</span>
              <span className="adm-rnw-price-unit">/ month</span>
            </div>

            <p className="adm-rnw-card-desc">
              Your advocate stays by your side for meetings, questions, and IEP support.
            </p>

            <div className="adm-rnw-tier-switch" role="group" aria-label="Advocacy level">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectAdvocacyTier("renew-100");
                }}
                className={`adm-rnw-tier-pill${
                  advocacySubTier === "renew-100" && isAdvocacySelected ? " is-active" : ""
                }`}
              >
                <span className="adm-rnw-tier-name">Full Support</span>
                <span className="adm-rnw-tier-cost">$100/mo</span>
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectAdvocacyTier("renew-55");
                }}
                className={`adm-rnw-tier-pill${
                  advocacySubTier === "renew-55" && isAdvocacySelected ? " is-active" : ""
                }`}
              >
                <span className="adm-rnw-tier-name">Advisory</span>
                <span className="adm-rnw-tier-cost">$55/mo</span>
              </button>
            </div>

            <div className="adm-rnw-brass-divider" aria-hidden="true" />

            <ul className="adm-rnw-points-list">
              {advocacyPoints.map((item) => (
                <li key={item} className="adm-rnw-point-item">
                  <span className="adm-rnw-point-mark" aria-hidden="true">
                    <Check className="w-3.5 h-3.5" strokeWidth={2.6} />
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onCommitDirective(advocacySubTier);
            }}
            className={`adm-rnw-option-cta${isAdvocacySelected ? " is-primary" : ""}`}
          >
            <span>{isAdvocacySelected ? "Continue with Advocate" : "Choose This Plan"}</span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </button>
        </div>

        {/* ── CHOICE 2: KEEP YOUR RECORDS & TOOLS ── */}
        <div
          onClick={() => onSelectCard(toolsSubTier)}
          className={`adm-rnw-option-card${isToolsSelected ? " is-selected" : ""}`}
          role="button"
          tabIndex={0}
          aria-pressed={isToolsSelected}
          data-testid="renewal-choice-tools"
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onSelectCard(toolsSubTier);
            }
          }}
        >
          <div className="adm-rnw-card-body">
            <div className="adm-rnw-card-top">
              <img
                src={RENEWAL_CHOICE_ICONS.vault}
                alt=""
                aria-hidden="true"
                className="adm-rnw-card-medallion"
                draggable={false}
              />
              <div className="min-w-0 flex-1">
                <span className={`adm-rnw-plaque-tag${isToolsSelected ? " is-selected" : ""}`}>
                  {isToolsSelected ? "Selected" : "Self-Service"}
                </span>
                <h3 className="adm-rnw-card-title">Keep Records &amp; Tools</h3>
              </div>
            </div>

            <div className="adm-rnw-price-row">
              <span className="adm-rnw-price-amount">{toolsPrice}</span>
              <span className="adm-rnw-price-unit">/ month</span>
            </div>

            <p className="adm-rnw-card-desc">
              Keep your Document Vault safe and use Waypoint tools on your own.
            </p>

            <div className="adm-rnw-tier-switch" role="group" aria-label="Records and tools level">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectToolsTier("tools-suite");
                }}
                className={`adm-rnw-tier-pill${
                  toolsSubTier === "tools-suite" && isToolsSelected ? " is-active" : ""
                }`}
              >
                <span className="adm-rnw-tier-name">Tools &amp; Vault</span>
                <span className="adm-rnw-tier-cost">$35/mo</span>
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectToolsTier("vault-only");
                }}
                className={`adm-rnw-tier-pill${
                  toolsSubTier === "vault-only" && isToolsSelected ? " is-active" : ""
                }`}
              >
                <span className="adm-rnw-tier-name">Vault Only</span>
                <span className="adm-rnw-tier-cost">$15/mo</span>
              </button>
            </div>

            <div className="adm-rnw-brass-divider" aria-hidden="true" />

            <ul className="adm-rnw-points-list">
              {toolsPoints.map((item) => (
                <li key={item} className="adm-rnw-point-item">
                  <span className="adm-rnw-point-mark" aria-hidden="true">
                    <Check className="w-3.5 h-3.5" strokeWidth={2.6} />
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onCommitDirective(toolsSubTier);
            }}
            className={`adm-rnw-option-cta${isToolsSelected ? " is-primary" : ""}`}
          >
            <span>{isToolsSelected ? "Keep Records & Tools" : "Choose This Plan"}</span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </button>
        </div>

        {/* ── CHOICE 3: END MY PLAN ── */}
        <div
          onClick={() => onSelectCard("no-plan")}
          className={`adm-rnw-option-card is-muted${isNoPlanSelected ? " is-selected" : ""}`}
          role="button"
          tabIndex={0}
          aria-pressed={isNoPlanSelected}
          data-testid="renewal-choice-end"
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onSelectCard("no-plan");
            }
          }}
        >
          <div className="adm-rnw-card-body">
            <div className="adm-rnw-card-top">
              <img
                src={RENEWAL_CHOICE_ICONS.end}
                alt=""
                aria-hidden="true"
                className="adm-rnw-card-medallion"
                draggable={false}
              />
              <div className="min-w-0 flex-1">
                <span className={`adm-rnw-plaque-tag${isNoPlanSelected ? " is-selected" : ""}`}>
                  {isNoPlanSelected ? "Selected" : "No Renewal"}
                </span>
                <h3 className="adm-rnw-card-title">End My Plan</h3>
              </div>
            </div>

            <div className="adm-rnw-price-row">
              <span className="adm-rnw-price-amount">$0</span>
              <span className="adm-rnw-price-unit">No further billing</span>
            </div>

            <p className="adm-rnw-card-desc">
              Your plan will close calmly on your end date with no further charges.
            </p>

            <div className="adm-rnw-end-date-plate">
              Ends on <strong>{expirationDate}</strong>
            </div>

            <div className="adm-rnw-brass-divider" aria-hidden="true" />

            <ul className="adm-rnw-points-list is-muted">
              <li className="adm-rnw-point-item">
                <span className="adm-rnw-point-mark is-muted" aria-hidden="true">
                  <Minus className="w-3.5 h-3.5" strokeWidth={2.5} />
                </span>
                <span>Advocacy ends on {expirationDate}</span>
              </li>
              <li className="adm-rnw-point-item">
                <span className="adm-rnw-point-mark is-muted" aria-hidden="true">
                  <Minus className="w-3.5 h-3.5" strokeWidth={2.5} />
                </span>
                <span>Download any files you want before that date</span>
              </li>
              <li className="adm-rnw-point-item">
                <span className="adm-rnw-point-mark is-muted" aria-hidden="true">
                  <Minus className="w-3.5 h-3.5" strokeWidth={2.5} />
                </span>
                <span>You are always welcome to return later</span>
              </li>
            </ul>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onCommitDirective("no-plan");
            }}
            className={`adm-rnw-option-cta${isNoPlanSelected ? " is-primary" : ""}`}
          >
            <span>{isNoPlanSelected ? "End My Plan" : "Choose No Renewal"}</span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </button>
        </div>
      </div>

      {/* Calm Admiralty Reassurance Plaque */}
      <div className="adm-rnw-reassurance">
        <div className="flex items-start sm:items-center gap-4">
          <div className="adm-rnw-reassurance-badge">{compassIcon}</div>
          <div className="space-y-1">
            <p className="adm-rnw-reassurance-title">
              Not sure yet? <span>You can change your choice anytime.</span>
            </p>
            <p className="adm-rnw-reassurance-copy">
              Your records stay safe through {expirationDate}, and you can restart full advocacy
              whenever your family needs us again.
            </p>
          </div>
        </div>
        <div className="shrink-0">
          <PageIdBadge id={pageId} name={pageName} />
        </div>
      </div>
    </section>
  );
}
