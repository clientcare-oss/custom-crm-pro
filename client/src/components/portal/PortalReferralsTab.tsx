import React, { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import ScopedErrorBoundary from "@/components/ScopedErrorBoundary";
import { broadcastPageId, PORTAL_TAB_IDS } from "@/lib/pageIdRegistry";
import { trpc } from "@/lib/trpc";
import { ApplyReferralCreditModal } from "./ApplyReferralCreditModal";
import { ReferralActivitySection } from "./referrals/ReferralActivitySection";
import {
  buildReferralShareUrl,
  normalizeReferralStats,
  REFERRAL_OFFER_DEFAULTS,
  resolveApplyCreditActionState,
  type ReferralHistoryEntry,
  type ReferralRecordEntry,
  type UpcomingReferralPayment,
} from "./referrals/referralHelpers";
import "@/styles/portalReferrals.css";

interface PortalReferralsTabProps {
  studentContactId?: number;
  effectiveStudent?: {
    id?: number | string;
    firstName?: string;
    lastName?: string;
  } | null;
  onNavigateTab?: (tabId: string) => void;
  isAdminView?: boolean;
}

export function PortalReferralsTab({
  studentContactId: _studentContactId,
  effectiveStudent: _effectiveStudent,
  onNavigateTab: _onNavigateTab,
  isAdminView: _isAdminView = false,
}: PortalReferralsTabProps) {
  const [copiedLink, setCopiedLink] = useState(false);
  const [isApplyModalOpen, setIsApplyModalOpen] = useState(false);
  const belowFoldRef = useRef<HTMLDivElement>(null);

  // Register PG-023-REF Page ID globally
  useEffect(() => {
    broadcastPageId(
      PORTAL_TAB_IDS.referrals || {
        id: "PG-023-REF",
        name: "Referrals",
        category: "Portal",
      }
    );
  }, []);

  // Live portal referral details and credit balance
  const {
    data: portalData,
    isLoading: isPortalLoading,
    refetch: refetchPortal,
  } = trpc.referrals.getPortalData.useQuery(undefined, {
    staleTime: 1000 * 15,
  });

  // Live upcoming scheduled payment & 5-day cutoff window
  const {
    data: upcomingPaymentData,
    refetch: refetchUpcoming,
  } = trpc.referrals.getUpcomingPayment.useQuery(undefined, {
    staleTime: 1000 * 15,
  });

  const refetchAll = () => {
    void refetchPortal();
    void refetchUpcoming();
  };

  // Client-controlled credit application mutation
  const applyCreditMutation = trpc.referrals.applyToNextPayment.useMutation({
    onSuccess: (res) => {
      toast.success(
        `Applied $${(res.appliedCents / 100).toFixed(2)} referral credit to your next payment.`
      );
      setIsApplyModalOpen(false);
      refetchAll();
    },
    onError: (err) => {
      toast.error(err.message || "Unable to apply referral credit right now.");
    },
  });

  // Cancel / reverse pending credit application mutation
  const cancelCreditMutation = trpc.referrals.cancelCreditApplication.useMutation({
    onSuccess: () => {
      toast.success("Pending credit application cancelled and returned to your balance.");
      refetchAll();
    },
    onError: (err) => {
      toast.error(err.message || "Unable to cancel credit application.");
    },
  });

  const referralCode = portalData?.referralCode || REFERRAL_OFFER_DEFAULTS.defaultReferralCode;
  const origin =
    typeof window !== "undefined" ? window.location.origin : REFERRAL_OFFER_DEFAULTS.fallbackOrigin;
  const referralUrl = buildReferralShareUrl(origin, referralCode);
  const stats = normalizeReferralStats(portalData?.stats);

  const portalBundleUpcoming = (
    portalData as { upcomingPayment?: UpcomingReferralPayment } | undefined
  )?.upcomingPayment;
  const dedicatedUpcoming = upcomingPaymentData as UpcomingReferralPayment | undefined;
  const upcomingPayment = dedicatedUpcoming?.hasUpcomingPayment
    ? dedicatedUpcoming
    : portalBundleUpcoming || dedicatedUpcoming;

  const history = (portalData?.history || []) as ReferralHistoryEntry[];
  const referrals = (portalData?.referrals || []) as ReferralRecordEntry[];

  const handleCopyLink = async () => {
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(referralUrl);
      } else if (typeof document !== "undefined") {
        const tempInput = document.createElement("textarea");
        tempInput.value = referralUrl;
        tempInput.setAttribute("readonly", "");
        tempInput.style.position = "absolute";
        tempInput.style.left = "-9999px";
        document.body.appendChild(tempInput);
        tempInput.select();
        document.execCommand("copy");
        document.body.removeChild(tempInput);
      }
      setCopiedLink(true);
      toast.success("Referral link copied to clipboard.");
      window.setTimeout(() => setCopiedLink(false), 2600);
    } catch {
      toast.error("Could not copy automatically. Your link is available below.");
    }
  };

  const handleShare = async () => {
    const sharePayload = {
      title: "Waypoint Advocates — Family Referral Invitation",
      text: "Join Waypoint Advocates for special education & IEP advocacy. Use my referral link for $25 off your first eligible advocacy service.",
      url: referralUrl,
    };

    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share(sharePayload);
        toast.success("Invitation shared.");
        return;
      } catch (err: unknown) {
        if (err instanceof Error && err.name === "AbortError") return;
      }
    }
    await handleCopyLink();
  };

  const handleApplyCreditClick = () => {
    const actionState = resolveApplyCreditActionState(stats.availableCreditCents, upcomingPayment);
    switch (actionState) {
      case "apply_ready":
        setIsApplyModalOpen(true);
        return;
      case "credit_already_scheduled":
        toast.info("Referral credit is already scheduled for your next payment. You can review or adjust it below.");
        belowFoldRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      case "past_cutoff":
        toast.info(
          upcomingPayment?.cutoffDateFormatted
            ? `Your next payment passed the 5-day cutoff (${upcomingPayment.cutoffDateFormatted}). Your credit remains ready for a future cycle.`
            : "Your next payment is already processing. Your credit remains safe for a future billing cycle."
        );
        return;
      case "no_upcoming_payment":
        toast.info(
          `Your ${stats.availableCreditFormatted} referral credit is banked and ready to apply as soon as your next invoice is scheduled.`
        );
        return;
      case "no_credit":
      default:
        toast.info(
          "Copy and share your referral link to earn $25 in referral credit when another family signs up for an eligible advocacy service."
        );
    }
  };

  const handleConfirmApply = async (amountCents: number, invoiceId?: number) => {
    await applyCreditMutation.mutateAsync({ amountCents, invoiceId });
  };

  const handleCancelCredit = (invoiceId: number) => {
    cancelCreditMutation.mutate({ invoiceId });
  };

  return (
    <ScopedErrorBoundary moduleName="Referrals">
      <div className="adm-ref-page" data-testid="portal-referrals-page">
        {/* ── FIRST-VIEW 4K ADMIRALTY STAGE ── */}
        <div className="adm-ref-stage">
          {/* Raised Champagne-Gold Heading with Tapered Gold Rule Ending Flush with Text */}
          <header className="adm-ref-title-wrap">
            <h1 className="adm-ref-title">Referrals</h1>
            <span className="adm-ref-title-rule" aria-hidden="true" />
          </header>

          {/* Centerpiece: Archival Cotton Letterpress Invitation Nested Inside 4K Woven Navy Linen Sleeve */}
          <section
            className="adm-ref-envelope-assembly"
            aria-label="Invite another family referral card"
          >
            {/* Square-Cornered Heavyweight Cotton Invitation Card */}
            <div className="adm-ref-cotton-card">
              <div className="adm-ref-cotton-deboss" aria-hidden="true" />

              <div className="adm-ref-card-inner">
                {/* Left: 4K Intaglio Coastal Lighthouse & Keeper's Cottage Engraving */}
                <div className="adm-ref-etching-wrap">
                  <img
                    src="/assets/portal-referrals/referral-lighthouse-etching.png"
                    alt="Engraved coastal lighthouse and keeper's cottage on rocks"
                    className="adm-ref-etching-img"
                    draggable={false}
                  />
                </div>

                {/* Subtle Vertical Letterpress Hairline Divider */}
                <div className="adm-ref-card-vrule" aria-hidden="true" />

                {/* Right: Bold Deep-Navy Letterpress Copy */}
                <div className="adm-ref-copy-col">
                  <h2 className="adm-ref-card-heading">{REFERRAL_OFFER_DEFAULTS.headline}</h2>
                  <p className="adm-ref-card-body">
                    <span className="adm-ref-card-body-line">
                      {REFERRAL_OFFER_DEFAULTS.subcopyLine1}
                    </span>
                    <span className="adm-ref-card-body-line">
                      {REFERRAL_OFFER_DEFAULTS.subcopyLine2}
                    </span>
                  </p>
                </div>
              </div>
            </div>

            {/* 4K Textured Midnight-Navy Woven Linen Envelope Pocket Sleeve */}
            <div className="adm-ref-sleeve-wrap">
              {/* Isolated graphic sibling layer so drop-shadow never blurs live button typography */}
              <div className="adm-ref-sleeve-art" aria-hidden="true">
                <div className="adm-ref-sleeve-linen" />
                <svg
                  className="adm-ref-sleeve-bevel-svg"
                  viewBox="0 0 1000 150"
                  preserveAspectRatio="none"
                  focusable="false"
                >
                  {/* Crisp diagonal + horizontal top pocket cut specular highlight */}
                  <polyline
                    points="0,0.8 56,51.3 944,51.3 1000,0.8"
                    fill="none"
                    stroke="rgba(136, 174, 218, 0.42)"
                    strokeWidth="1.4"
                    vectorEffect="non-scaling-stroke"
                  />
                  {/* Subtle recessed dark seam directly below the cut linen lip */}
                  <polyline
                    points="1,2.4 56,52.8 944,52.8 999,2.4"
                    fill="none"
                    stroke="rgba(3, 10, 22, 0.65)"
                    strokeWidth="1.4"
                    vectorEffect="non-scaling-stroke"
                  />
                </svg>
              </div>

              {/* Interactive Button Lane on Lower Flat Band of Linen Sleeve */}
              <div className="adm-ref-sleeve-content">
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className={`adm-ref-copy-btn${copiedLink ? " is-copied" : ""}`}
                  aria-label="Copy referral link"
                  data-testid="copy-referral-link-btn"
                >
                  <span className="adm-ref-copy-btn-face">
                    {copiedLink ? (
                      <Check className="adm-ref-copy-btn-icon" strokeWidth={2.2} />
                    ) : (
                      <Copy className="adm-ref-copy-btn-icon" strokeWidth={1.8} />
                    )}
                    <span>{copiedLink ? "Referral link copied" : REFERRAL_OFFER_DEFAULTS.copyButtonLabel}</span>
                  </span>
                  <span className="adm-ref-copy-btn-cap" aria-hidden="true" />
                </button>
              </div>
            </div>
          </section>

          {/* Bottom Full-Width Horizontal Divider & Single-Row Credit Bar */}
          <div className="adm-ref-bottom-block">
            <div className="adm-ref-hdivider" aria-hidden="true" />

            <div className="adm-ref-credit-bar" data-testid="referral-credit-bar">
              <div className="adm-ref-credit-metrics">
                <span className="adm-ref-credit-label">
                  {REFERRAL_OFFER_DEFAULTS.creditBarLabel}
                </span>
                <span className="adm-ref-credit-pipe" aria-hidden="true" />
                <span className="adm-ref-credit-amount" data-testid="referral-credit-amount">
                  {stats.availableCreditFormatted}
                </span>
                <span className="adm-ref-credit-pipe" aria-hidden="true" />
                <span className="adm-ref-credit-note">
                  {REFERRAL_OFFER_DEFAULTS.creditBarNote}
                </span>
              </div>

              <button
                type="button"
                onClick={handleApplyCreditClick}
                className="adm-ref-apply-btn"
                data-testid="apply-referral-credit-btn"
              >
                {REFERRAL_OFFER_DEFAULTS.applyButtonLabel}
              </button>
            </div>
          </div>
        </div>

        {/* ── QUIET BELOW-THE-FOLD LEDGER & SCHEDULED CREDIT MANAGEMENT ── */}
        <div ref={belowFoldRef}>
          <ReferralActivitySection
            referralCode={referralCode}
            referralUrl={referralUrl}
            stats={stats}
            upcomingPayment={upcomingPayment}
            history={history}
            referrals={referrals}
            isLoading={isPortalLoading}
            onShare={handleShare}
            onCancelCredit={handleCancelCredit}
            isCancelling={cancelCreditMutation.isPending}
          />
        </div>

        {/* ── CLIENT-CONTROLLED CREDIT APPLICATION MODAL ── */}
        <ApplyReferralCreditModal
          isOpen={isApplyModalOpen}
          onClose={() => setIsApplyModalOpen(false)}
          upcomingPayment={upcomingPayment}
          availableCreditCents={stats.availableCreditCents}
          availableCreditFormatted={stats.availableCreditFormatted}
          onConfirm={handleConfirmApply}
          isApplying={applyCreditMutation.isPending}
        />
      </div>
    </ScopedErrorBoundary>
  );
}
