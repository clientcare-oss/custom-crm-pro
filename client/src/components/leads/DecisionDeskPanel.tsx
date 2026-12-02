import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Check,
  ExternalLink,
  FileText,
  Loader2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import "@/styles/decisionOfferSetup.css";

export type OfferSetupCategoryId =
  | "annual_advocacy"
  | "retainer"
  | "single_use"
  | "custom_offer";

export type OfferDeliveryMode = "walkthrough" | "self_review";

export function resolveInitialOfferDeliveryMode(savedDecision: any): OfferDeliveryMode {
  return savedDecision?.offerDeliveryMode === "walkthrough" ? "walkthrough" : "self_review";
}

export interface OfferCategoryDefinition {
  id: OfferSetupCategoryId;
  label: string;
  paymentSelectionLabel: string;
  decisionWindowLabel: string;
  defaultMonthlyPrice: number;
  backendPlanKey: string;
  enrollmentMode: "standard" | "custom";
}

export const OFFER_SETUP_CATEGORIES: ReadonlyArray<OfferCategoryDefinition> = [
  {
    id: "annual_advocacy",
    label: "Annual Advocacy",
    paymentSelectionLabel: "Client chooses in portal",
    decisionWindowLabel: "14 days from release",
    defaultMonthlyPrice: 103.5,
    backendPlanKey: "anchor",
    enrollmentMode: "custom",
  },
  {
    id: "retainer",
    label: "Retainer",
    paymentSelectionLabel: "Client chooses in portal",
    decisionWindowLabel: "14 days from release",
    defaultMonthlyPrice: 165,
    backendPlanKey: "compass",
    enrollmentMode: "custom",
  },
  {
    id: "single_use",
    label: "Single-Use Service",
    paymentSelectionLabel: "One-time payment in portal",
    decisionWindowLabel: "14 days from release",
    defaultMonthlyPrice: 250,
    backendPlanKey: "anchor",
    enrollmentMode: "custom",
  },
  {
    id: "custom_offer",
    label: "Custom Offer",
    paymentSelectionLabel: "Client chooses in portal",
    decisionWindowLabel: "14 days from release",
    defaultMonthlyPrice: 150,
    backendPlanKey: "custom_offer",
    enrollmentMode: "custom",
  },
];

export function resolveInitialOfferCategory(
  savedDecision: any,
  activeOffer: any
): OfferSetupCategoryId {
  const direct = String(savedDecision?.offerCategory || "").toLowerCase();
  if (
    direct === "annual_advocacy" ||
    direct === "retainer" ||
    direct === "single_use" ||
    direct === "custom_offer"
  ) {
    return direct;
  }
  const combined = `${savedDecision?.selectedPlanName || ""} ${
    activeOffer?.selectedPlanName || ""
  } ${savedDecision?.selectedPlanKey || ""} ${activeOffer?.selectedPlanKey || ""}`.toLowerCase();
  if (combined.includes("retainer")) return "retainer";
  if (combined.includes("single") || combined.includes("one-time")) return "single_use";
  if (combined.includes("custom_offer") || combined.includes("custom advocacy")) {
    return "custom_offer";
  }
  return "annual_advocacy";
}

export function computeDecisionWindowRemainingDays(
  offerSentAt: string | Date | null | undefined,
  nowMs: number = Date.now()
): number | null {
  if (!offerSentAt) return null;
  const ts = new Date(offerSentAt).getTime();
  if (Number.isNaN(ts)) return null;
  const elapsedDays = Math.floor((nowMs - ts) / (1000 * 60 * 60 * 24));
  return Math.max(0, 14 - Math.max(0, elapsedDays));
}

export interface DecisionDeskPanelProps {
  workspace: any;
  onRefresh: () => void;
  onOpenFullDecision: () => void;
  onBackToRack?: () => void;
  onOpenPassSheet?: () => void;
  onNavigateOnboarding?: () => void;
  onToggleDrawer?: (drawer: "contacts" | "history") => void;
  openDrawer?: "contacts" | "history" | null;
  historyCount?: number;
}

/**
 * PG-003-DEC · Waypoint Advocates Decision Stage — Photorealistic Offer Setup Console
 * Full edge-to-edge (100% × 100svh, zero border buffers) studio-lit hardware shell with
 * real swappable antique-brass & brushed-steel offer plaques, brass-clamped parchment
 * offer sheet, special conditions agreement panel, live preview modal, and portal release rail.
 */
export function DecisionDeskPanel({
  workspace,
  onRefresh,
  onBackToRack,
  onOpenPassSheet,
}: DecisionDeskPanelProps) {
  const utils = trpc.useUtils();
  const { lead, journey, enrollment, students } = workspace;
  const savedDecision = journey?.decision || {};
  const activeOffer = enrollment?.activeOffer || {};

  const [selectedCategory, setSelectedCategory] = useState<OfferSetupCategoryId>(() =>
    resolveInitialOfferCategory(savedDecision, activeOffer)
  );
  const [deliveryMode, setDeliveryMode] = useState<OfferDeliveryMode>(() =>
    resolveInitialOfferDeliveryMode(savedDecision)
  );
  const [customOfferTitle, setCustomOfferTitle] = useState<string>(
    savedDecision?.selectedPlanName &&
      !["Annual Advocacy", "Retainer", "Single-Use Service"].includes(
        savedDecision.selectedPlanName
      )
      ? savedDecision.selectedPlanName
      : "Custom Advocacy Plan"
  );
  const [customOfferPrice, setCustomOfferPrice] = useState<string>(() => {
    const p = Number(savedDecision?.selectedPlanPrice || activeOffer?.selectedPlanPrice || 150);
    return Number.isFinite(p) && p > 0 ? p.toFixed(2) : "150.00";
  });
  const [specialConditions, setSpecialConditions] = useState<string>(
    String(savedDecision?.specialConditions || "")
  );
  const [notifyFamilyNow, setNotifyFamilyNow] = useState<boolean>(true);
  const [agreementPreviewOpen, setAgreementPreviewOpen] = useState<boolean>(false);

  useEffect(() => {
    setSelectedCategory(resolveInitialOfferCategory(savedDecision, activeOffer));
    setDeliveryMode(resolveInitialOfferDeliveryMode(savedDecision));
    setSpecialConditions(String(savedDecision?.specialConditions || ""));
  }, [lead.id, savedDecision?.savedAt]);

  const activeCategoryDef = useMemo(
    () =>
      OFFER_SETUP_CATEGORIES.find((c) => c.id === selectedCategory) ||
      OFFER_SETUP_CATEGORIES[0],
    [selectedCategory]
  );

  const displayOfferTitle =
    selectedCategory === "custom_offer"
      ? customOfferTitle.trim() || "Custom Offer"
      : activeCategoryDef.label;

  const resolvedMonthlyPrice =
    selectedCategory === "custom_offer"
      ? Math.max(0, Number.parseFloat(customOfferPrice) || 150)
      : activeCategoryDef.defaultMonthlyPrice;

  const parentDisplayName = lead.parentName || "Family Contact";
  const studentListLabel = useMemo(() => {
    if (Array.isArray(students) && students.length > 0) {
      return students
        .map((s: any) => `${s.firstName || ""} ${s.lastName || ""}`.trim())
        .filter(Boolean)
        .join(", ");
    }
    return lead.studentName || "";
  }, [students, lead.studentName]);

  const isOfferAlreadyOpen = Boolean(journey?.offerSent || enrollment?.offerSent);
  const remainingDays = computeDecisionWindowRemainingDays(
    journey?.offerSentAt || activeOffer?.invitationSentAt
  );

  const saveDecisionMutation = trpc.leads.saveDecision.useMutation({
    onError: (err) => toast.error(err.message || "Could not save offer setup"),
  });

  const openPortalOfferMutation = trpc.leads.advanceOnboarding.useMutation({
    onError: (err) => toast.error(err.message || "Could not open offer in client portal"),
  });

  const isBusy = saveDecisionMutation.isPending || openPortalOfferMutation.isPending;

  const handleSendOfferToPortal = async () => {
    const trimmedConditions = specialConditions.trim();
    const recipient = lead.parentEmail || lead.parentPhone || parentDisplayName;
    const modeLabel =
      deliveryMode === "walkthrough"
        ? "Walk through with client"
        : "Client reads on their own";
    try {
      await saveDecisionMutation.mutateAsync({
        leadId: lead.id,
        choice: "considering",
        offerCategory: selectedCategory,
        offerDeliveryMode: deliveryMode,
        selectedPlanKey: activeCategoryDef.backendPlanKey,
        enrollmentMode: activeCategoryDef.enrollmentMode,
        customPlanName: displayOfferTitle,
        customMonthlyPrice: Number(resolvedMonthlyPrice.toFixed(2)),
        paymentStructure: "monthly_autopay",
        billingArrangement: "autopay",
        specialConditions: trimmedConditions,
        note: trimmedConditions
          ? `Offer Setup: ${displayOfferTitle} (${modeLabel}) · Special conditions: ${trimmedConditions}`
          : `Offer Setup: ${displayOfferTitle} (${modeLabel} · ${activeCategoryDef.paymentSelectionLabel})`,
      });

      await openPortalOfferMutation.mutateAsync({
        leadId: lead.id,
        action: notifyFamilyNow ? "send_offer" : "prepare_offer",
        planKey: activeCategoryDef.backendPlanKey,
        paymentStructure: "monthly_autopay",
        recipient,
        messageContent: notifyFamilyNow
          ? `Sent ${displayOfferTitle} to client portal (${modeLabel}) and notified ${recipient}. 14-day decision window started.${
              trimmedConditions ? ` Special conditions: ${trimmedConditions}` : ""
            }`
          : `Sent ${displayOfferTitle} to client portal (${modeLabel}, without family notification).`,
      });

      await Promise.all([
        utils.leads.getWorkspace.invalidate({ leadId: lead.id }),
        utils.leads.listHydrated.invalidate(),
      ]);
      onRefresh();

      if (deliveryMode === "walkthrough") {
        handleOpenFamilyPortalPreviewTab("walkthrough");
        toast.success(
          notifyFamilyNow
            ? `${displayOfferTitle} sent to client portal · Walkthrough opened & family notified`
            : `${displayOfferTitle} sent to client portal · Walkthrough opened`
        );
      } else {
        toast.success(
          notifyFamilyNow
            ? `${displayOfferTitle} sent to client portal · Family notified to read on their own`
            : `${displayOfferTitle} sent to client portal (ready for client self-review)`
        );
      }
    } catch {
      // Handled by mutation onError toasts
    }
  };

  const handleOpenFamilyPortalPreviewTab = (modeOverride?: OfferDeliveryMode) => {
    const resolvedMode = modeOverride || deliveryMode;
    const url = `/portal?preview=true&mode=${encodeURIComponent(
      resolvedMode
    )}&plan=${encodeURIComponent(
      activeCategoryDef.backendPlanKey
    )}&offer=${encodeURIComponent(displayOfferTitle)}&leadId=${encodeURIComponent(
      String(lead.id)
    )}`;
    if (typeof window !== "undefined") {
      window.open(url, "_blank", "noopener,noreferrer");
    }
  };

  return (
    <div className="dos-shell" data-testid="decision-desk-panel">
      {/* ═══════════════════════════════════════════════════════════════════
          DESKTOP (>= 900px): FULL EDGE-TO-EDGE PHOTOREALISTIC HARDWARE CONSOLE
          ═══════════════════════════════════════════════════════════════════ */}
      <section
        className="dos-hw-stage"
        data-testid="decision-offer-setup-console"
        aria-label="Waypoint Advocates Decision Offer Setup"
      >
        <img
          src="/images/decision-console/decision-chassis-blank.jpg"
          alt=""
          aria-hidden="true"
          draggable={false}
          className="dos-hw-bg"
        />

        {/* 1. Top Masthead Bar */}
        <div className="dos-hw-nav-left">
          {onBackToRack && (
            <button
              type="button"
              onClick={onBackToRack}
              data-testid="desk-back-to-rack-btn"
              className="dos-hw-nav-pill"
            >
              <ArrowLeft className="w-[0.9cqw] h-[0.9cqw] text-[#e8c678]" aria-hidden="true" />
              <span>Rack</span>
            </button>
          )}
          {onOpenPassSheet && (
            <button
              type="button"
              onClick={onOpenPassSheet}
              className="dos-hw-nav-pill"
              title="View Family Boarding Pass & Intake Responses"
            >
              <span>Pass</span>
            </button>
          )}
        </div>

        <div className="dos-hw-brand">WAYPOINT ADVOCATES</div>

        {/* 2. Offer Setup Heading + Photorealistic Delivery Mode Hardware Slider */}
        <h1 className="dos-hw-title">Offer Setup</h1>

        <div
          className="dos-hw-mode-bay"
          data-testid="decision-delivery-mode-slider"
          role="group"
          aria-label="Client offer review mode"
        >
          <div className="dos-hw-mode-callouts">
            <button
              type="button"
              onClick={() => setDeliveryMode("walkthrough")}
              aria-pressed={deliveryMode === "walkthrough"}
              data-testid="decision-mode-walkthrough-btn"
              title="Walk through the offer live with the client"
              className={`dos-hw-mode-lbl is-left ${
                deliveryMode === "walkthrough" ? "is-active" : ""
              }`}
            >
              <span>WALK THROUGH</span>
              <span className="dos-hw-mode-bracket is-left" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setDeliveryMode("self_review")}
              aria-pressed={deliveryMode === "self_review"}
              data-testid="decision-mode-self-review-btn"
              title="Allow the client to read the offer on their own for now"
              className={`dos-hw-mode-lbl is-right ${
                deliveryMode === "self_review" ? "is-active" : ""
              }`}
            >
              <span className="dos-hw-mode-bracket is-right" aria-hidden="true" />
              <span>READ ON OWN</span>
            </button>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={deliveryMode === "self_review"}
            aria-label={
              deliveryMode === "walkthrough"
                ? "Walk through with client (click to switch to Read on own)"
                : "Read on own (click to switch to Walk through with client)"
            }
            data-testid="decision-mode-slider-track"
            onClick={() =>
              setDeliveryMode((prev) =>
                prev === "walkthrough" ? "self_review" : "walkthrough"
              )
            }
            className={`dos-hw-slider-track ${
              deliveryMode === "walkthrough" ? "is-walkthrough" : "is-self-review"
            }`}
          >
            <img
              src="/images/decision-console/decision-slider-track.png"
              alt=""
              aria-hidden="true"
              draggable={false}
              className="dos-hw-slider-track-img"
            />
            <img
              src="/images/decision-console/decision-slider-thumb.png"
              alt=""
              aria-hidden="true"
              draggable={false}
              className="dos-hw-slider-thumb-img"
            />
          </button>
        </div>

        {/* 3. Four Swappable Photorealistic Hardware Offer Selector Plaques */}
        <div role="tablist" aria-label="Advocacy offer type">
          {OFFER_SETUP_CATEGORIES.map((cat, idx) => {
            const isSelected = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                data-testid={`decision-offer-tab-${cat.id}`}
                onClick={() => setSelectedCategory(cat.id)}
                className={`dos-hw-tab-btn is-slot-${idx} ${isSelected ? "is-selected" : ""}`}
              >
                <span className="dos-hw-tab-plate" aria-hidden="true">
                  <img
                    src={`/images/decision-console/decision-tab-${isSelected ? "active" : "idle"}-left.png`}
                    alt=""
                    draggable={false}
                    className="dos-hw-tab-cap"
                  />
                  <img
                    src={`/images/decision-console/decision-tab-${isSelected ? "active" : "idle"}-mid.png`}
                    alt=""
                    draggable={false}
                    className="dos-hw-tab-mid"
                  />
                  <img
                    src={`/images/decision-console/decision-tab-${isSelected ? "active" : "idle"}-right.png`}
                    alt=""
                    draggable={false}
                    className="dos-hw-tab-cap"
                  />
                </span>
                <span className="dos-hw-tab-label">{cat.label}</span>
              </button>
            );
          })}
        </div>

        {/* 4. Left Brass-Clamped Archival Parchment Offer Typography */}
        <div className="dos-hw-offer-body" data-testid="decision-parchment-offer-card">
          <h2 className="dos-hw-offer-heading">Advocacy offer</h2>
          <div className="dos-hw-offer-rule" aria-hidden="true" />
          <p className="dos-hw-offer-prepared" data-testid="decision-prepared-for">
            Prepared for {parentDisplayName}
          </p>

          {selectedCategory === "custom_offer" ? (
            <div className="dos-hw-custom-fields">
              <input
                type="text"
                value={customOfferTitle}
                onChange={(e) => setCustomOfferTitle(e.target.value)}
                placeholder="Custom offer name"
                aria-label="Custom offer name"
                data-testid="decision-custom-offer-title-input"
                className="dos-hw-parchment-input"
              />
              <input
                type="number"
                min="0"
                step="0.50"
                value={customOfferPrice}
                onChange={(e) => setCustomOfferPrice(e.target.value)}
                placeholder="USD"
                aria-label="Custom offer amount (USD)"
                data-testid="decision-custom-offer-price-input"
                className="dos-hw-parchment-input"
              />
            </div>
          ) : (
            <div className="dos-hw-offer-plan" data-testid="decision-term-plan">
              {displayOfferTitle}
            </div>
          )}

          <div className="dos-hw-spec-table">
            <div className="dos-hw-spec-row">
              <span className="dos-hw-spec-key">Payment selection</span>
              <span className="dos-hw-spec-vsep" aria-hidden="true" />
              <span className="dos-hw-spec-val" data-testid="decision-term-option">
                {activeCategoryDef.paymentSelectionLabel}
              </span>
            </div>
            <div className="dos-hw-spec-row">
              <span className="dos-hw-spec-key">Decision window</span>
              <span className="dos-hw-spec-vsep" aria-hidden="true" />
              <span className="dos-hw-spec-val is-regular">
                {activeCategoryDef.decisionWindowLabel}
              </span>
            </div>
          </div>

          {isOfferAlreadyOpen && remainingDays !== null && (
            <div className="dos-hw-released-stamp">
              Active in client portal · {remainingDays}{" "}
              {remainingDays === 1 ? "day" : "days"} remaining
            </div>
          )}
        </div>

        {/* 5. Right Riveted Parchment Panel: Special Conditions + Preview Button */}
        <div className="dos-hw-cond-header">
          <h2 className="dos-hw-cond-title">Special conditions for the agreement</h2>
          <span className="dos-hw-cond-pill">INCLUDED IN THE FAMILY-FACING AGREEMENT</span>
        </div>

        <textarea
          value={specialConditions}
          onChange={(e) => setSpecialConditions(e.target.value)}
          placeholder="Add an offer or condition..."
          aria-label="Special conditions for the agreement"
          data-testid="decision-special-conditions-textarea"
          className="dos-hw-cond-textarea"
        />

        <p className="dos-hw-cond-caption">Included in the agreement preview.</p>

        <button
          type="button"
          onClick={() => setAgreementPreviewOpen(true)}
          data-testid="decision-preview-agreement-btn"
          className="dos-hw-preview-btn"
        >
          <FileText className="w-[1.55cqw] h-[1.55cqw] text-[#e8cb88]" aria-hidden="true" />
          <span className="dos-hw-preview-sep" aria-hidden="true" />
          <span>Preview agreement</span>
        </button>

        {/* 6. Bottom Riveted Control Rail */}
        <button
          type="button"
          role="checkbox"
          aria-checked={notifyFamilyNow}
          onClick={() => setNotifyFamilyNow((v) => !v)}
          data-testid="decision-notify-family-checkbox"
          className="dos-hw-notify-btn"
        >
          <span className="dos-hw-checkbox" aria-hidden="true">
            {notifyFamilyNow && <Check className="w-[1.15cqw] h-[1.15cqw] stroke-[2.8]" />}
          </span>
          <span>Notify family now</span>
        </button>

        <button
          type="button"
          disabled={isBusy}
          onClick={handleSendOfferToPortal}
          data-testid="decision-open-portal-offer-btn"
          className="dos-hw-open-btn"
        >
          {isBusy && <Loader2 className="w-[1.5cqw] h-[1.5cqw] animate-spin" aria-hidden="true" />}
          <span>Send offer to client portal</span>
        </button>

        <p className="dos-hw-footer-caption">
          The 14-day decision window starts when you send the offer.
        </p>
      </section>

      {/* ═══════════════════════════════════════════════════════════════════
          MOBILE / NARROW (< 900px): RESPONSIVE ADMIRALTY STACK
          ═══════════════════════════════════════════════════════════════════ */}
      <section className="dos-mobile-stage" aria-label="Decision Offer Setup Mobile">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {onBackToRack && (
            <button
              type="button"
              onClick={onBackToRack}
              className="inline-flex items-center gap-1.5 rounded border border-[#c5a059]/45 bg-[#09172e] px-2.5 py-1.5 text-xs font-semibold text-[#ecd59d]"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Rack</span>
            </button>
          )}
          <span className="font-serif text-xs tracking-[0.22em] text-[#e6cb8c]">
            WAYPOINT ADVOCATES
          </span>
        </div>

        <h1 className="font-serif text-2xl font-bold text-[#f6f2e8]">Offer Setup</h1>

        <div className="rounded-lg border border-[#c5a059]/45 bg-[#071428] p-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setDeliveryMode("walkthrough")}
            className={`flex-1 rounded py-2 text-xs font-bold tracking-wider uppercase border ${
              deliveryMode === "walkthrough"
                ? "bg-gradient-to-b from-[#ecd090] to-[#b58d40] text-[#140f06] border-[#fff0c4]"
                : "bg-[#051022] text-[#c7b690] border-[#c5a059]/30"
            }`}
          >
            Walk Through
          </button>
          <button
            type="button"
            onClick={() => setDeliveryMode("self_review")}
            className={`flex-1 rounded py-2 text-xs font-bold tracking-wider uppercase border ${
              deliveryMode === "self_review"
                ? "bg-gradient-to-b from-[#ecd090] to-[#b58d40] text-[#140f06] border-[#fff0c4]"
                : "bg-[#051022] text-[#c7b690] border-[#c5a059]/30"
            }`}
          >
            Read On Own
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {OFFER_SETUP_CATEGORIES.map((cat) => {
            const isSelected = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`rounded-md px-3 py-2.5 font-serif text-sm font-bold border ${
                  isSelected
                    ? "bg-gradient-to-b from-[#ecd090] to-[#b58d40] text-[#140f06] border-[#fff0c4]"
                    : "bg-[#0b182c] text-[#ece6d8] border-[#c5a059]/45"
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        <div className="rounded-lg border border-[#c5a059]/60 bg-[#f2e8d4] p-5 text-center text-[#16130f] space-y-2">
          <h2 className="font-serif italic text-2xl font-semibold">Advocacy offer</h2>
          <p className="font-serif italic text-sm text-[#32291c]">
            Prepared for {parentDisplayName}
          </p>
          <div className="font-serif text-xl font-bold">{displayOfferTitle}</div>
          <div className="pt-2 border-t border-[#5a482c]/25 text-xs font-serif space-y-1">
            <div>
              <span className="italic">Payment selection:</span>{" "}
              <strong>{activeCategoryDef.paymentSelectionLabel}</strong>
            </div>
            <div>
              <span className="italic">Decision window:</span>{" "}
              {activeCategoryDef.decisionWindowLabel}
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-[#c5a059]/60 bg-[#f2e8d4] p-4 text-[#16130f] space-y-2.5">
          <h3 className="font-serif text-base font-bold text-center">
            Special conditions for the agreement
          </h3>
          <textarea
            value={specialConditions}
            onChange={(e) => setSpecialConditions(e.target.value)}
            placeholder="Add an offer or condition..."
            rows={4}
            className="w-full rounded border border-[#6e5836]/40 bg-[#faf6ec] p-2.5 font-serif text-sm text-[#16130f]"
          />
          <button
            type="button"
            onClick={() => setAgreementPreviewOpen(true)}
            className="w-full rounded-md border border-[#c5a059]/60 bg-[#0d1c33] py-2.5 font-serif text-sm font-semibold text-[#f4eedf] inline-flex items-center justify-center gap-2"
          >
            <FileText className="w-4 h-4 text-[#e8cb88]" />
            <span>Preview agreement</span>
          </button>
        </div>

        <div className="rounded-lg border border-[#3a4f72] bg-[#081428] p-4 space-y-3">
          <button
            type="button"
            onClick={() => setNotifyFamilyNow((v) => !v)}
            className="inline-flex items-center gap-2.5 font-serif text-base text-[#f3ede0]"
          >
            <span className="w-5 h-5 rounded border border-[#dfc07a] inline-flex items-center justify-center">
              {notifyFamilyNow && <Check className="w-3.5 h-3.5" />}
            </span>
            <span>Notify family now</span>
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={handleSendOfferToPortal}
            className="w-full rounded-md bg-gradient-to-b from-[#ecd090] to-[#a98137] py-3 font-serif text-lg font-bold text-[#140f06]"
          >
            Send offer to client portal
          </button>
          <p className="text-center font-serif italic text-xs text-[#d6d0c0]">
            The 14-day decision window starts when you send the offer.
          </p>
        </div>
      </section>

      {/* FAMILY-FACING ARCHIVAL AGREEMENT PREVIEW MODAL */}
      {agreementPreviewOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Family-Facing Advocacy Agreement Preview"
          data-testid="decision-agreement-preview-modal"
          onClick={() => setAgreementPreviewOpen(false)}
        >
          <div
            className="relative w-full max-w-2xl rounded-xl border border-[#c5a059]/70 bg-[#071326] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between gap-3 border-b border-[#c5a059]/30 pb-3">
              <div>
                <div className="font-serif text-xs uppercase tracking-[0.2em] text-[#dfbe77]">
                  WAYPOINT ADVOCATES · FAMILY-FACING PREVIEW
                </div>
                <h3 className="font-serif text-xl font-bold text-[#fff8e6]">
                  Educational Advocacy Services Agreement
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setAgreementPreviewOpen(false)}
                className="rounded-lg border border-[#3a4f74] bg-[#0b1b34] p-1.5 text-[#cbd5e1] hover:text-white cursor-pointer"
                aria-label="Close agreement preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-lg border border-[#9e7d3b]/55 bg-[#f3ead8] p-6 text-[#171410] space-y-4 max-h-[65vh] overflow-y-auto">
              <div className="text-center border-b border-[#5a482c]/35 pb-3">
                <div className="font-serif text-xs uppercase tracking-[0.22em] text-[#5e4a29]">
                  Waypoint Advocates
                </div>
                <h4 className="font-serif text-2xl font-bold italic text-[#16130f]">
                  Advocacy Offer &amp; Service Agreement
                </h4>
                <p className="font-serif italic text-sm text-[#3b3021] mt-1">
                  Prepared for {parentDisplayName}
                  {studentListLabel ? ` · Student: ${studentListLabel}` : ""}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm font-serif border-b border-[#5a482c]/25 pb-3">
                <div>
                  <span className="italic text-[#4f412c] block text-xs">Selected Offer</span>
                  <strong className="text-base">{displayOfferTitle}</strong>
                </div>
                <div>
                  <span className="italic text-[#4f412c] block text-xs">Payment Selection</span>
                  <strong className="text-base">{activeCategoryDef.paymentSelectionLabel}</strong>
                </div>
                <div>
                  <span className="italic text-[#4f412c] block text-xs">Decision Window</span>
                  <span>{activeCategoryDef.decisionWindowLabel}</span>
                </div>
                <div>
                  <span className="italic text-[#4f412c] block text-xs">Review Mode</span>
                  <span>
                    {deliveryMode === "walkthrough"
                      ? "Walk through with client"
                      : "Client reads on their own"}
                  </span>
                </div>
                <div>
                  <span className="italic text-[#4f412c] block text-xs">Lead Advocate</span>
                  <span>{journey?.assignedAdvocate || "Byron Honea"}</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#5c4828]">
                  Special Conditions Included in Agreement
                </div>
                <div className="rounded border border-[#6b5532]/35 bg-[#faf6ec] p-3.5 font-serif text-sm leading-relaxed text-[#1a1610] whitespace-pre-wrap">
                  {specialConditions.trim() ||
                    "Standard Waypoint Advocates educational advocacy terms apply. No additional special conditions entered."}
                </div>
              </div>

              <div className="pt-3 border-t border-[#5a482c]/25 flex items-center justify-between text-xs font-serif italic text-[#4a3d29]">
                <span>Family electronic signature &amp; payment selection completed in Client Portal</span>
                <span>14-day window upon release</span>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => handleOpenFamilyPortalPreviewTab()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#c5a059]/55 bg-[#0c1d38] px-3.5 py-2 text-xs font-semibold text-[#f3dfad] hover:brightness-110 cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open Live Portal Preview</span>
              </button>
              <button
                type="button"
                onClick={() => setAgreementPreviewOpen(false)}
                className="rounded-lg bg-gradient-to-b from-[#ecd090] to-[#b58d40] px-5 py-2 font-serif text-sm font-bold text-[#140f06] hover:brightness-105 cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
