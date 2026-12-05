import React from "react";
import { ArrowLeft, Ban, CheckCircle2, Folder, RefreshCw, Star, XCircle } from "lucide-react";
import PageIdBadge from "@/components/PageIdBadge";
import {
  ADVOCACY_RENEWAL_HIGHLIGHTS,
  TOOLS_ACCESS_HIGHLIGHTS,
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

  return (
    <section
      className="adm-rnw-below-fold"
      aria-label="Continuation and renewal options"
      data-testid="renewal-options-section"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] uppercase tracking-[0.18em] text-[#C9B382] font-semibold">
            Renewal &amp; Continuity Options
          </p>
          <h2
            className="text-2xl sm:text-3xl font-semibold text-[#F7EEDB] mt-1"
            style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
          >
            Select how you want to continue after {expirationDate}
          </h2>
        </div>
        {onBackToBilling && (
          <button
            type="button"
            onClick={onBackToBilling}
            className="inline-flex items-center gap-2 text-xs font-medium text-[#C5D2E3] hover:text-[#F4D992] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Billing &amp; Payments</span>
          </button>
        )}
      </div>

      <div className={`adm-rnw-options-grid${highlightPulse ? " is-highlighted" : ""}`}>
        {/* ── OPTION 1: RENEW FULL ADVOCACY ── */}
        <div
          onClick={() => onSelectCard(advocacySubTier)}
          className={`adm-rnw-option-card${isAdvocacySelected ? " is-selected" : ""}`}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") onSelectCard(advocacySubTier); }}
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[#E8CA82]">
                <Star className="w-4 h-4 fill-[#E8CA82] text-[#E8CA82]" />
                <span className="text-xs font-mono font-bold uppercase tracking-wider">
                  Renew Full Advocacy
                </span>
              </div>
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[#DFBE76]/20 border border-[#DFBE76]/50 text-[#FCE7B2]">
                Recommended
              </span>
            </div>

            <p className="text-xs text-[#C4D2E2]">
              Continue your advocacy partnership without interruption.
            </p>

            <div className="adm-rnw-tier-switch">
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); onSelectAdvocacyTier("renew-100"); }}
                className={`adm-rnw-tier-pill${advocacySubTier === "renew-100" && isAdvocacySelected ? " is-active" : ""}`}
              >
                $100/mo · Full Rep
              </button>
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); onSelectAdvocacyTier("renew-55"); }}
                className={`adm-rnw-tier-pill${advocacySubTier === "renew-55" && isAdvocacySelected ? " is-active" : ""}`}
              >
                $55/mo · Advisory
              </button>
            </div>

            <ul className="space-y-2.5 text-xs text-[#E4DEC8]">
              {ADVOCACY_RENEWAL_HIGHLIGHTS.map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#DFBE76] shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onCommitDirective(advocacySubTier); }}
            className={`adm-rnw-option-cta${isAdvocacySelected ? " is-primary" : ""}`}
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{isAdvocacySelected ? "Renew Full Advocacy →" : "Select Full Advocacy"}</span>
          </button>
        </div>

        {/* ── OPTION 2: TOOLS ACCESS ── */}
        <div
          onClick={() => onSelectCard(toolsSubTier)}
          className={`adm-rnw-option-card${isToolsSelected ? " is-selected" : ""}`}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") onSelectCard(toolsSubTier); }}
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[#D4E3F6]">
                <Folder className="w-4 h-4 text-[#DFBE76]" />
                <span className="text-xs font-mono font-bold uppercase tracking-wider">
                  Tools Access
                </span>
              </div>
              {isToolsSelected && (
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[#DFBE76] text-[#07162B]">
                  Selected
                </span>
              )}
            </div>

            <p className="text-xs text-[#C4D2E2]">
              Keep your Document Vault and essential self-service tools active.
            </p>

            <div className="adm-rnw-tier-switch">
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); onSelectToolsTier("tools-suite"); }}
                className={`adm-rnw-tier-pill${toolsSubTier === "tools-suite" && isToolsSelected ? " is-active" : ""}`}
              >
                $35/mo · Tools &amp; AI
              </button>
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); onSelectToolsTier("vault-only"); }}
                className={`adm-rnw-tier-pill${toolsSubTier === "vault-only" && isToolsSelected ? " is-active" : ""}`}
              >
                $15/mo · Vault Only
              </button>
            </div>

            <ul className="space-y-2.5 text-xs text-[#E4DEC8]">
              {TOOLS_ACCESS_HIGHLIGHTS.map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#DFBE76] shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onCommitDirective(toolsSubTier); }}
            className={`adm-rnw-option-cta${isToolsSelected ? " is-primary" : ""}`}
          >
            <Folder className="w-3.5 h-3.5" />
            <span>{isToolsSelected ? "Keep Tools Access →" : "Select Tools Access"}</span>
          </button>
        </div>

        {/* ── OPTION 3: NO PLAN SELECTED ── */}
        <div
          onClick={() => onSelectCard("no-plan")}
          className={`adm-rnw-option-card is-muted${isNoPlanSelected ? " is-selected" : ""}`}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") onSelectCard("no-plan"); }}
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[#B8C4D4]">
                <Ban className="w-4 h-4" />
                <span className="text-xs font-mono font-bold uppercase tracking-wider">
                  No Plan Selected
                </span>
              </div>
              {isNoPlanSelected && (
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[#DFBE76] text-[#07162B]">
                  Selected
                </span>
              )}
            </div>

            <p className="text-xs text-[#9FB0C4]">
              If you do nothing, access concludes on your term date.
            </p>

            <div className="py-1.5 px-3 rounded-md bg-[#030C1C]/80 border border-[#C5A059]/20 text-[11px] font-mono text-center text-[#C6B697]">
              Term concludes on {expirationDate}
            </div>

            <ul className="space-y-2.5 text-xs text-[#9FB0C4]">
              <li className="flex items-start gap-2">
                <XCircle className="w-3.5 h-3.5 text-[#8899AE] shrink-0 mt-0.5" />
                <span>Advocacy services end on {expirationDate}</span>
              </li>
              <li className="flex items-start gap-2">
                <XCircle className="w-3.5 h-3.5 text-[#8899AE] shrink-0 mt-0.5" />
                <span>Access to your Document Vault and tools may expire</span>
              </li>
              <li className="flex items-start gap-2">
                <XCircle className="w-3.5 h-3.5 text-[#8899AE] shrink-0 mt-0.5" />
                <span>You may not be able to view, download, or upload records</span>
              </li>
              <li className="flex items-start gap-2">
                <XCircle className="w-3.5 h-3.5 text-[#8899AE] shrink-0 mt-0.5" />
                <span>You can return anytime, though documents may need re-uploading</span>
              </li>
            </ul>
          </div>

          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onCommitDirective("no-plan"); }}
            className={`adm-rnw-option-cta${isNoPlanSelected ? " is-primary" : ""}`}
          >
            <span>{isNoPlanSelected ? "Conclude Without Renewal →" : "Select No Plan"}</span>
          </button>
        </div>
      </div>

      {/* Reassurance Strip & Quiet Footer */}
      <div className="adm-rnw-reassurance">
        <div className="flex items-start sm:items-center gap-3.5">
          <div className="w-9 h-9 rounded-lg bg-[#0A1E3A] border border-[#C5A059]/35 flex items-center justify-center shrink-0">
            {compassIcon}
          </div>
          <div className="space-y-0.5">
            <p className="text-xs sm:text-sm font-semibold text-[#F4E9D2]">
              Need advocacy later? <span className="text-[#DFBE76]">You can renew anytime.</span>
            </p>
            <p className="text-xs text-[#A9BCD2] leading-relaxed">
              Keeping Tools Access or Document Vault active preserves all stored IEPs, evaluations,
              and progress reports so you never have to re-upload documents if you return.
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
