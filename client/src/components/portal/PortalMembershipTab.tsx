import React, { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import PageIdBadge from "@/components/PageIdBadge";
import ScopedErrorBoundary from "@/components/ScopedErrorBoundary";
import { broadcastPageId, PORTAL_TAB_IDS } from "@/lib/pageIdRegistry";
import { trpc } from "@/lib/trpc";
import {
  buildBillingLedger,
  extractLast4Digits,
  formatCardBrandLabel,
  parseCardExpiration,
  resolveUnpaidInvoices,
  WAYPOINT_ESSENTIALS_PLAN,
  type BillingInvoiceItem,
  type RawDbInvoice,
  type RawSavedPaymentMethod,
  type SavedCardDisplay,
} from "@/components/portal/billing/billingHelpers";
import { BillingPlanDetailsModal } from "@/components/portal/billing/BillingPlanDetailsModal";
import {
  FastPaymentModal,
  UpdateCardModal,
} from "@/components/portal/billing/BillingPaymentModals";
import { BillingReceiptsDrawer } from "@/components/portal/billing/BillingReceiptsDrawer";
import "@/styles/portalBilling.css";

interface PortalMembershipTabProps {
  displayName?: string;
  effectiveStudent?: {
    id?: number | string;
    firstName?: string;
    lastName?: string;
    parentContactId?: number | null;
    clientId?: number | null;
    contactId?: number | null;
  } | null;
  parentContactId?: number | null;
  onNavigateTab?: (tabId: string) => void;
}

export function PortalMembershipTab({
  displayName = "Parent Client",
  effectiveStudent,
  parentContactId,
  onNavigateTab,
}: PortalMembershipTabProps) {
  const studentName = effectiveStudent
    ? `${effectiveStudent.firstName || ""} ${effectiveStudent.lastName || ""}`.trim() || "Student"
    : "Student";

  const contactId =
    parentContactId ||
    effectiveStudent?.parentContactId ||
    effectiveStudent?.clientId ||
    effectiveStudent?.contactId ||
    (typeof effectiveStudent?.id === "number" ? effectiveStudent.id : undefined);

  // Register PG-023-MBR Page ID
  useEffect(() => {
    broadcastPageId(
      PORTAL_TAB_IDS.financials || {
        id: "PG-023-MBR",
        name: "Billing & Payments",
        category: "Portal",
      }
    );
  }, []);

  // Live billing queries
  const utils = trpc.useUtils();
  const { data: rawDbInvoices = [], refetch: refetchInvoices } = trpc.invoices.clientList.useQuery(
    { contactId: contactId || 0 },
    { enabled: !!contactId }
  );

  const { refetch: refetchBalance } = trpc.invoices.getFamilyOutstandingBalance.useQuery(
    { contactId: contactId || 0 },
    { enabled: !!contactId }
  );

  const { data: rawSavedMethods = [], refetch: refetchMethods } =
    trpc.invoices.listPaymentMethods.useQuery(
      { contactId: contactId || 0 },
      { enabled: !!contactId }
    );

  const dbInvoices = rawDbInvoices as RawDbInvoice[];
  const savedMethods = rawSavedMethods as RawSavedPaymentMethod[];
  const defaultSavedMethod = savedMethods.find((m) => m.isDefault) || savedMethods[0];

  const [cardData, setCardData] = useState<SavedCardDisplay>({
    brand: formatCardBrandLabel(defaultSavedMethod?.brand),
    last4: defaultSavedMethod?.last4 || "4242",
    expMonth: defaultSavedMethod?.expMonth
      ? String(defaultSavedMethod.expMonth).padStart(2, "0")
      : "08",
    expYear: defaultSavedMethod?.expYear ? String(defaultSavedMethod.expYear) : "2028",
    cardholder: displayName || "Waypoint Member",
    zipCode: "30303",
  });

  useEffect(() => {
    if (!defaultSavedMethod) return;
    setCardData((prev) => ({
      ...prev,
      brand: formatCardBrandLabel(defaultSavedMethod.brand),
      last4: defaultSavedMethod.last4 || "4242",
      expMonth: defaultSavedMethod.expMonth
        ? String(defaultSavedMethod.expMonth).padStart(2, "0")
        : "08",
      expYear: defaultSavedMethod.expYear ? String(defaultSavedMethod.expYear) : "2028",
    }));
  }, [defaultSavedMethod]);

  const [planDetailsOpen, setPlanDetailsOpen] = useState(false);
  const [editCardOpen, setEditCardOpen] = useState(false);
  const [receiptsOpen, setReceiptsOpen] = useState(false);
  const [highlightPaymentMethod, setHighlightPaymentMethod] = useState(false);
  const paymentMethodCardRef = useRef<HTMLDivElement>(null);

  // Fast Payment modal state
  const [fastPayOpen, setFastPayOpen] = useState(false);
  const [activeInvoice, setActiveInvoice] = useState<RawDbInvoice | null>(null);
  const [useDifferentMethod, setUseDifferentMethod] = useState(false);
  const [saveForFuture, setSaveForFuture] = useState(true);
  const [newCardForm, setNewCardForm] = useState({
    cardNumber: "4242 •••• •••• 4242",
    brand: "visa",
    last4: "4242",
    exp: "12/28",
    cvc: "123",
    zipCode: "30303",
  });
  const [paymentSuccessData, setPaymentSuccessData] = useState<{
    invoiceNumber?: string;
    amountPaid?: number | string;
  } | null>(null);

  // Update Card modal form state
  const [cardForm, setCardForm] = useState({
    cardNumber: "•••• •••• •••• 4242",
    cardholder: cardData.cardholder,
    exp: "08/28",
    cvc: "•••",
    zipCode: "30303",
  });

  const triggerHighlightAndScroll = () => {
    setHighlightPaymentMethod(true);
    window.setTimeout(() => {
      paymentMethodCardRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 200);
    window.setTimeout(() => {
      setHighlightPaymentMethod(false);
    }, 5500);
  };

  useEffect(() => {
    let shouldHighlight = false;
    try {
      if (sessionStorage.getItem("waypoint_highlight_payment_method") === "true") {
        shouldHighlight = true;
        sessionStorage.removeItem("waypoint_highlight_payment_method");
      }
    } catch {
      // Ignore storage access restrictions
    }

    if (typeof window !== "undefined" && window.location.hash === "#saved-payment-method") {
      shouldHighlight = true;
    }

    if (shouldHighlight) {
      triggerHighlightAndScroll();
    }

    const handleCustomFocus = () => triggerHighlightAndScroll();
    window.addEventListener("waypoint:focus-payment-method", handleCustomFocus);
    return () => window.removeEventListener("waypoint:focus-payment-method", handleCustomFocus);
  }, []);

  // Live payment mutations
  const paySavedMutation = trpc.invoices.payWithSavedMethod.useMutation({
    onSuccess: (data) => {
      setPaymentSuccessData(data);
      refetchInvoices();
      refetchBalance();
      utils.invoices.getFamilyOutstandingBalance.invalidate();
      toast.success("Payment Successful!", {
        description: `Payment of $${data.amountPaid} confirmed for Invoice ${data.invoiceNumber}.`,
      });
    },
    onError: (err) => {
      toast.error(err.message || "Payment failed");
    },
  });

  const payNewMutation = trpc.invoices.payWithNewMethod.useMutation({
    onSuccess: (data) => {
      setPaymentSuccessData(data);
      refetchInvoices();
      refetchBalance();
      refetchMethods();
      utils.invoices.getFamilyOutstandingBalance.invalidate();
      toast.success("Payment Successful!", {
        description: `Payment of $${data.amountPaid} confirmed for Invoice ${data.invoiceNumber}.`,
      });
    },
    onError: (err) => {
      toast.error(err.message || "Payment failed");
    },
  });

  const addMethodMutation = trpc.invoices.addPaymentMethod.useMutation({
    onSuccess: () => {
      toast.success("Payment method saved successfully!");
      setEditCardOpen(false);
      refetchMethods();
    },
    onError: (err) => {
      toast.error(err.message || "Failed to add payment method");
    },
  });

  const handleOpenPayInvoice = (inv: RawDbInvoice) => {
    setActiveInvoice(inv);
    setUseDifferentMethod(false);
    setPaymentSuccessData(null);
    setFastPayOpen(true);
  };

  // Auto-open fast payment modal when linked directly to a specific invoice
  useEffect(() => {
    try {
      const targetId = sessionStorage.getItem("waypoint_target_invoice_id");
      if (targetId && dbInvoices.length > 0) {
        const found = dbInvoices.find((i) => String(i.id) === targetId);
        if (found) {
          sessionStorage.removeItem("waypoint_target_invoice_id");
          handleOpenPayInvoice(found);
          return;
        }
      }

      if (typeof window !== "undefined") {
        const invParam = new URLSearchParams(window.location.search).get("invoiceId");
        if (invParam && dbInvoices.length > 0) {
          const found = dbInvoices.find((i) => String(i.id) === invParam);
          if (found) handleOpenPayInvoice(found);
        }
      }
    } catch {
      // Ignore storage access errors
    }
  }, [dbInvoices]);

  const unpaidInvoices = useMemo(() => resolveUnpaidInvoices(dbInvoices), [dbInvoices]);
  const invoices = useMemo(
    () => buildBillingLedger(dbInvoices, studentName),
    [dbInvoices, studentName]
  );

  const handleOpenUpdateCard = () => {
    setHighlightPaymentMethod(false);
    setCardForm({
      cardNumber: `•••• •••• •••• ${cardData.last4}`,
      cardholder: cardData.cardholder,
      exp: `${cardData.expMonth}/${cardData.expYear.slice(-2)}`,
      cvc: "•••",
      zipCode: cardData.zipCode,
    });
    setEditCardOpen(true);
  };

  const handleUpdateCard = (e: React.FormEvent) => {
    e.preventDefault();
    const lastFour = extractLast4Digits(cardForm.cardNumber, cardData.last4);
    const { expMonth, expYear } = parseCardExpiration(cardForm.exp);

    setCardData({
      brand: "VISA",
      last4: lastFour,
      expMonth: String(expMonth).padStart(2, "0"),
      expYear: String(expYear),
      cardholder: cardForm.cardholder,
      zipCode: cardForm.zipCode,
    });

    if (contactId) {
      addMethodMutation.mutate({
        contactId,
        brand: "visa",
        last4: lastFour,
        expMonth,
        expYear,
        isDefault: true,
      });
    } else {
      setEditCardOpen(false);
      toast.success("Payment method updated", {
        description: `Card ending in •••• ${lastFour} is now your saved payment method.`,
      });
    }
  };

  const handleDownloadReceipt = (inv: BillingInvoiceItem) => {
    toast.success(`Receipt ${inv.invoiceNumber} downloaded`, {
      description: `${inv.description} — $${inv.amount.toFixed(2)}`,
    });
  };

  const handleExecuteSavedPayment = () => {
    if (!activeInvoice) return;
    paySavedMutation.mutate({
      invoiceId: Number(activeInvoice.id),
      paymentMethodId: defaultSavedMethod?.id ? Number(defaultSavedMethod.id) : undefined,
    });
  };

  const handleExecuteNewPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeInvoice) return;
    const cleanLast4 = extractLast4Digits(newCardForm.cardNumber, "4242");
    payNewMutation.mutate({
      invoiceId: Number(activeInvoice.id),
      brand: newCardForm.brand || "visa",
      last4: cleanLast4,
      saveForFuture,
      setAsDefault: false,
    });
  };

  return (
    <div
      data-testid="portal-billing-page"
      data-page-id="PG-023-MBR"
      className="adm-billing-page text-white animate-in fade-in duration-300"
    >
      {/* Hidden Page ID registration hook (global badge reads broadcastPageId PG-023-MBR) */}
      <div className="sr-only">
        <PageIdBadge id="PG-023-MBR" name="Billing & Payments" />
      </div>

      <div className="adm-billing-stage">
        {/* ── TOP HEADER: RAISED CHAMPAGNE-GOLD SERIF TITLE + FINE GOLD UNDERLINE ── */}
        <header className="adm-billing-title-wrap">
          <h1 data-testid="billing-page-heading" className="adm-billing-title">
            Billing &amp; Payments
          </h1>
          <span aria-hidden="true" className="adm-billing-title-rule" />
        </header>

        {/* ── MAIN TWO-COLUMN SPLIT: CURRENT PLAN (LEFT) | SAVED PAYMENT METHOD (RIGHT) ── */}
        <div className="adm-billing-columns">
          {/* LEFT COLUMN: Current Plan, Price, Autopay Status & Actions */}
          <ScopedErrorBoundary moduleName="Current Plan">
            <section aria-label="Current plan" className="adm-billing-plan-col">
              <p className="adm-billing-eyebrow">Current plan</p>

              <h2 data-testid="billing-plan-name" className="adm-billing-plan-name">
                {WAYPOINT_ESSENTIALS_PLAN.name}
              </h2>

              <div className="adm-billing-price-row">
                <span data-testid="billing-plan-price" className="adm-billing-price-amount">
                  ${WAYPOINT_ESSENTIALS_PLAN.monthlyPrice}
                </span>
                <span className="adm-billing-price-cadence">
                  / {WAYPOINT_ESSENTIALS_PLAN.cadenceLabel}
                </span>
              </div>

              <div className="adm-billing-autopay-row" data-testid="billing-autopay-status">
                <span aria-hidden="true" className="adm-billing-autopay-led" />
                <span className="adm-billing-autopay-text">
                  {WAYPOINT_ESSENTIALS_PLAN.autopayActive ? "Autopay on" : "Autopay paused"}
                </span>
              </div>

              <p className="adm-billing-renews">{WAYPOINT_ESSENTIALS_PLAN.renewsText}</p>

              <div className="adm-billing-plan-actions">
                <button
                  type="button"
                  data-testid="billing-plan-details-btn"
                  onClick={() => setPlanDetailsOpen(true)}
                  className="adm-billing-navy-btn"
                >
                  Plan details
                </button>
                <button
                  type="button"
                  data-testid="billing-change-plan-btn"
                  onClick={() => onNavigateTab?.("renewal")}
                  className="adm-billing-navy-btn"
                >
                  Change plan
                </button>
              </div>
            </section>
          </ScopedErrorBoundary>

          {/* Subtle Vertical Architectural Hairline Divider */}
          <div aria-hidden="true" className="adm-billing-vdivider" />

          {/* RIGHT COLUMN: Saved Payment Method + 4K Metal Lighthouse Card + Machined Brass Shelf */}
          <ScopedErrorBoundary moduleName="Saved Payment Method">
            <section
              id="saved-payment-method"
              ref={paymentMethodCardRef}
              aria-label="Saved payment method"
              className="adm-billing-card-col scroll-mt-20"
            >
              <div className="adm-billing-card-stack">
                <div className="adm-billing-card-eyebrow-row">
                  <p className="adm-billing-eyebrow is-gold">Saved payment method</p>
                </div>

                {/* 4K Etched Navy Metal Lighthouse Card */}
                <div
                  data-testid="billing-metal-card"
                  className={`adm-billing-metal-card ${
                    highlightPaymentMethod ? "is-highlighted" : ""
                  }`}
                >
                  <img
                    src="/assets/portal-billing/billing-lighthouse-card-bg.png?v=1"
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    className="adm-billing-metal-card-bg"
                  />

                  <div data-testid="billing-card-number" className="adm-billing-card-number">
                    <span className="adm-billing-card-dots">••••</span>
                    <span className="adm-billing-card-dots">••••</span>
                    <span className="adm-billing-card-dots">••••</span>
                    <span>{cardData.last4}</span>
                  </div>

                  <span data-testid="billing-card-brand" className="adm-billing-card-brand">
                    {cardData.brand}
                  </span>
                </div>

                {/* 3D Machined Brushed-Brass Card Shelf directly beneath the metal card */}
                <div aria-hidden="true" className="adm-billing-brass-shelf" />

                {/* Update Payment Method Hardware Button centered directly beneath the shelf */}
                <div className="adm-billing-update-wrap">
                  <button
                    type="button"
                    data-testid="billing-update-payment-btn"
                    onClick={handleOpenUpdateCard}
                    className={`adm-billing-navy-btn adm-billing-update-btn ${
                      highlightPaymentMethod ? "is-highlighted" : ""
                    }`}
                  >
                    Update payment method
                  </button>
                </div>
              </div>
            </section>
          </ScopedErrorBoundary>
        </div>

        {/* ── BOTTOM FULL-WIDTH SQUARE-CORNERED "PAYMENT RECEIPTS" DRAWER BAR + 4K BRASS CUP PULL ── */}
        <ScopedErrorBoundary moduleName="Payment Receipts">
          <BillingReceiptsDrawer
            invoices={invoices}
            unpaidCount={unpaidInvoices.length}
            isOpen={receiptsOpen}
            onToggleOpen={() => setReceiptsOpen((open) => !open)}
            onPayInvoice={handleOpenPayInvoice}
            onDownloadReceipt={handleDownloadReceipt}
          />
        </ScopedErrorBoundary>
      </div>

      {/* ── MODALS: PLAN DETAILS, UPDATE PAYMENT METHOD & FAST PAYMENT CHECKOUT ── */}
      <BillingPlanDetailsModal
        open={planDetailsOpen}
        onOpenChange={setPlanDetailsOpen}
        plan={WAYPOINT_ESSENTIALS_PLAN}
        studentName={studentName}
        onChangePlan={() => onNavigateTab?.("renewal")}
      />

      <UpdateCardModal
        open={editCardOpen}
        onOpenChange={setEditCardOpen}
        cardForm={cardForm}
        onChangeCardForm={setCardForm}
        onSubmit={handleUpdateCard}
        isSaving={addMethodMutation.isPending}
      />

      <FastPaymentModal
        open={fastPayOpen}
        onOpenChange={setFastPayOpen}
        activeInvoice={activeInvoice}
        cardData={cardData}
        paymentSuccessData={paymentSuccessData}
        useDifferentMethod={useDifferentMethod}
        onToggleDifferentMethod={setUseDifferentMethod}
        newCardForm={newCardForm}
        onChangeNewCardForm={setNewCardForm}
        saveForFuture={saveForFuture}
        onToggleSaveForFuture={setSaveForFuture}
        onExecuteSavedPayment={handleExecuteSavedPayment}
        onExecuteNewPayment={handleExecuteNewPayment}
        onDownloadReceipt={handleDownloadReceipt}
        isPayingSaved={paySavedMutation.isPending}
        isPayingNew={payNewMutation.isPending}
      />
    </div>
  );
}

export default PortalMembershipTab;
