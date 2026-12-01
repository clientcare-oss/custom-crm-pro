import React, { useEffect, useMemo, useState } from "react";
import { Check, ExternalLink, Loader2, Pencil } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";

export interface DecisionDeskPlanOption {
  key: string;
  name: string;
  monthlyPrice: number;
  annualPrice?: number;
}

const DEFAULT_DECISION_PLANS: DecisionDeskPlanOption[] = [
  { key: "annual_advocacy", name: "Annual Advocacy", monthlyPrice: 103.5, annualPrice: 1242 },
  { key: "navigator", name: "Navigator", monthlyPrice: 55, annualPrice: 660 },
  { key: "anchor", name: "Anchor", monthlyPrice: 105, annualPrice: 1260 },
  { key: "family", name: "Family", monthlyPrice: 135, annualPrice: 1620 },
];

function formatMoney(amount: number): string {
  if (!Number.isFinite(amount) || amount < 0) return "$0.00";
  return amount.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

interface DecisionDeskPanelProps {
  workspace: any;
  onRefresh: () => void;
  onOpenFullDecision: () => void;
}

/**
 * Focused Art-Deco Decision Desk screen opened immediately after "Approve for Decision":
 *   Left:  "Terms discussed" (Plan, Payment option, Monthly/Total payment + Edit terms)
 *   Right: Archival cream parchment "ADVOCACY AGREEMENT" preview + "Send to <email>" & "Send Agreement"
 */
export function DecisionDeskPanel({
  workspace,
  onRefresh,
  onOpenFullDecision,
}: DecisionDeskPanelProps) {
  const utils = trpc.useUtils();
  const { lead, journey, enrollment } = workspace;
  const savedDecision = journey?.decision || {};
  const activeOffer = enrollment?.activeOffer || {};

  // Combine Annual Advocacy default with published catalog plans without duplicates
  const planOptions = useMemo<DecisionDeskPlanOption[]>(() => {
    const published: any[] = Array.isArray(enrollment?.publishedPlans)
      ? enrollment.publishedPlans
      : [];
    const byKey = new Map<string, DecisionDeskPlanOption>();
    byKey.set("annual_advocacy", DEFAULT_DECISION_PLANS[0]);
    for (const p of published) {
      if (!p?.key) continue;
      const monthly = Number(p.monthlyPrice) || 105;
      byKey.set(String(p.key), {
        key: String(p.key),
        name: String(p.name || p.key),
        monthlyPrice: monthly,
        annualPrice: Number(p.annualPrice) || Number((monthly * 12).toFixed(2)),
      });
    }
    if (byKey.size === 1) {
      for (const d of DEFAULT_DECISION_PLANS) byKey.set(d.key, d);
    }
    return Array.from(byKey.values());
  }, [enrollment?.publishedPlans]);

  // Resolve initial plan, payment option, and price cleanly from saved decision / offer
  const resolveInitialPlanKey = () => {
    if (savedDecision?.enrollmentMode === "custom") return "custom";
    const key = activeOffer?.selectedPlanKey || savedDecision?.selectedPlanKey;
    if (key && planOptions.some((p) => p.key === key)) return String(key);
    return "annual_advocacy";
  };

  const [selectedPlanKey, setSelectedPlanKey] = useState<string>(resolveInitialPlanKey);
  const [customPlanName, setCustomPlanName] = useState<string>(
    savedDecision?.customPlanName ||
      activeOffer?.selectedPlanName ||
      "Annual Advocacy"
  );
  const [paymentStructure, setPaymentStructure] = useState<"monthly_autopay" | "pay_in_full">(
    savedDecision?.paymentStructure === "pay_in_full" ? "pay_in_full" : "monthly_autopay"
  );
  const [customPriceInput, setCustomPriceInput] = useState<string>(() => {
    const savedPrice =
      savedDecision?.customMonthlyPrice ||
      activeOffer?.selectedPlanPrice ||
      103.5;
    return String(Number(savedPrice).toFixed(2));
  });

  const [isEditingTerms, setIsEditingTerms] = useState(false);
  const [recipientEmail, setRecipientEmail] = useState<string>(
    journey?.agreementRecipient || lead.parentEmail || ""
  );
  const [isEditingEmail, setIsEditingEmail] = useState(false);
  const [agreementSentLocal, setAgreementSentLocal] = useState<boolean>(
    Boolean(journey?.agreementSent)
  );

  useEffect(() => {
    setRecipientEmail(journey?.agreementRecipient || lead.parentEmail || "");
    setAgreementSentLocal(Boolean(journey?.agreementSent));
  }, [lead.id, lead.parentEmail, journey?.agreementRecipient, journey?.agreementSent]);

  const activeCatalogPlan = planOptions.find((p) => p.key === selectedPlanKey);
  const displayPlanName =
    selectedPlanKey === "custom"
      ? customPlanName.trim() || "Annual Advocacy"
      : activeCatalogPlan?.name || "Annual Advocacy";

  const baseMonthlyPrice =
    selectedPlanKey === "custom"
      ? Math.max(0, Number.parseFloat(customPriceInput) || 0)
      : activeCatalogPlan?.monthlyPrice ?? 103.5;

  const displayAmount =
    paymentStructure === "pay_in_full"
      ? selectedPlanKey === "custom"
        ? baseMonthlyPrice * 12
        : activeCatalogPlan?.annualPrice ?? baseMonthlyPrice * 12
      : baseMonthlyPrice;

  const paymentOptionLabel =
    paymentStructure === "pay_in_full" ? "Pay in full" : "Monthly";
  const paymentAmountHeading =
    paymentStructure === "pay_in_full" ? "Annual payment" : "Monthly payment";
  const agreementPlanSummary =
    paymentStructure === "pay_in_full"
      ? `${displayPlanName} · Annual plan`
      : `${displayPlanName} · Monthly plan`;

  const saveDecisionMutation = trpc.leads.saveDecision.useMutation({
    onSuccess: () => {
      utils.leads.getWorkspace.invalidate({ leadId: lead.id });
      utils.leads.listHydrated.invalidate();
      onRefresh();
    },
    onError: (err) => toast.error(err.message || "Could not save terms"),
  });

  const sendAgreementMutation = trpc.leads.advanceOnboarding.useMutation({
    onSuccess: () => {
      setAgreementSentLocal(true);
      utils.leads.getWorkspace.invalidate({ leadId: lead.id });
      utils.leads.listHydrated.invalidate();
      onRefresh();
      toast.success(
        `Advocacy Agreement sent to ${recipientEmail || lead.parentName || "family"}`
      );
    },
    onError: (err) => toast.error(err.message || "Could not send agreement"),
  });

  const isAnnualAdvocacyCustom =
    selectedPlanKey === "annual_advocacy" || selectedPlanKey === "custom";

  const buildSavePayload = () => ({
    leadId: lead.id,
    choice: "considering" as const,
    selectedPlanKey: isAnnualAdvocacyCustom ? "anchor" : selectedPlanKey,
    enrollmentMode: isAnnualAdvocacyCustom ? ("custom" as const) : ("standard" as const),
    customPlanName: displayPlanName,
    customMonthlyPrice: Number(baseMonthlyPrice.toFixed(2)),
    paymentStructure,
    billingArrangement: "autopay" as const,
    note: `Terms discussed: ${displayPlanName} (${paymentOptionLabel} · ${formatMoney(displayAmount)})`,
  });

  const handleSaveTerms = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await saveDecisionMutation.mutateAsync(buildSavePayload());
      setIsEditingTerms(false);
      toast.success("Terms updated");
    } catch {
      // handled in mutation onError
    }
  };

  const handleSendAgreement = async () => {
    const targetEmail = recipientEmail.trim();
    if (!targetEmail) {
      setIsEditingEmail(true);
      toast.error("Please enter a recipient email address before sending the agreement.");
      return;
    }

    try {
      await saveDecisionMutation.mutateAsync(buildSavePayload());
      await sendAgreementMutation.mutateAsync({
        leadId: lead.id,
        action: "send_agreement",
        planKey: isAnnualAdvocacyCustom ? "anchor" : selectedPlanKey,
        paymentStructure,
        recipient: targetEmail,
        messageContent: `Sent Advocacy Agreement (${agreementPlanSummary} · ${formatMoney(displayAmount)}) to ${targetEmail}.`,
      });
    } catch {
      // errors surfaced via mutation onError
    }
  };

  const isBusy = saveDecisionMutation.isPending || sendAgreementMutation.isPending;
  const parentDisplayName = lead.parentName || "Family Contact";

  return (
    <div className="dd-decision-grid" data-testid="decision-desk-panel">
      {/* ── LEFT COLUMN: TERMS DISCUSSED ── */}
      <div className="dd-decision-left">
        <h2 className="dd-section-heading !mb-1">Terms discussed</h2>

        {isEditingTerms ? (
          <form onSubmit={handleSaveTerms} className="dd-term-stack" data-testid="decision-edit-terms-form">
            <div className="dd-term-card">
              <label className="dd-term-label" htmlFor="dd-dec-plan">Plan</label>
              <select
                id="dd-dec-plan"
                value={selectedPlanKey}
                onChange={(e) => {
                  const next = e.target.value;
                  setSelectedPlanKey(next);
                  const found = planOptions.find((p) => p.key === next);
                  if (found) {
                    setCustomPlanName(found.name);
                    setCustomPriceInput(found.monthlyPrice.toFixed(2));
                  }
                }}
                className="dd-field-input mt-1"
              >
                {planOptions.map((p) => (
                  <option key={p.key} value={p.key}>
                    {p.name} (${p.monthlyPrice.toFixed(2)}/mo)
                  </option>
                ))}
                <option value="custom">Custom plan…</option>
              </select>
              {selectedPlanKey === "custom" && (
                <input
                  type="text"
                  value={customPlanName}
                  onChange={(e) => setCustomPlanName(e.target.value)}
                  placeholder="Plan name"
                  className="dd-field-input mt-2"
                />
              )}
            </div>

            <div className="dd-term-card">
              <label className="dd-term-label" htmlFor="dd-dec-payopt">Payment option</label>
              <select
                id="dd-dec-payopt"
                value={paymentStructure}
                onChange={(e) =>
                  setPaymentStructure(
                    e.target.value === "pay_in_full" ? "pay_in_full" : "monthly_autopay"
                  )
                }
                className="dd-field-input mt-1"
              >
                <option value="monthly_autopay">Monthly</option>
                <option value="pay_in_full">Pay in full</option>
              </select>
            </div>

            <div className="dd-term-card">
              <label className="dd-term-label" htmlFor="dd-dec-price">
                Monthly rate (USD)
              </label>
              <input
                id="dd-dec-price"
                type="number"
                step="0.50"
                min="0"
                value={
                  selectedPlanKey === "custom"
                    ? customPriceInput
                    : baseMonthlyPrice.toFixed(2)
                }
                onChange={(e) => {
                  if (selectedPlanKey !== "custom") {
                    setCustomPlanName(displayPlanName);
                    setSelectedPlanKey("custom");
                  }
                  setCustomPriceInput(e.target.value);
                }}
                className="dd-field-input mt-1"
              />
            </div>

            <div className="flex items-center gap-2 pt-2">
              <button
                type="submit"
                disabled={saveDecisionMutation.isPending}
                className="dd-btn-brass !min-h-[40px] !text-[14.5px]"
              >
                {saveDecisionMutation.isPending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Check className="w-4 h-4" />
                )}
                <span>Save terms</span>
              </button>
              <button
                type="button"
                onClick={() => setIsEditingTerms(false)}
                className="dd-btn-navy !min-h-[40px] !text-[13.5px]"
              >
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <>
            <div className="dd-term-stack">
              <div className="dd-term-card">
                <span className="dd-term-label">Plan</span>
                <span className="dd-term-value" data-testid="decision-term-plan">
                  {displayPlanName}
                </span>
              </div>

              <div className="dd-term-card">
                <span className="dd-term-label">Payment option</span>
                <span className="dd-term-value" data-testid="decision-term-option">
                  {paymentOptionLabel}
                </span>
              </div>

              <div className="dd-term-card">
                <span className="dd-term-label">{paymentAmountHeading}</span>
                <span className="dd-term-value" data-testid="decision-term-amount">
                  {formatMoney(displayAmount)}
                </span>
              </div>
            </div>

            <div className="dd-edit-terms-wrap">
              <button
                type="button"
                onClick={() => setIsEditingTerms(true)}
                data-testid="decision-edit-terms-btn"
                className="dd-btn-navy dd-edit-terms-btn"
              >
                Edit terms
              </button>
            </div>
          </>
        )}
      </div>

      {/* ── RIGHT COLUMN: ARCHIVAL PARCHMENT AGREEMENT PREVIEW ── */}
      <div className="dd-decision-right">
        <div>
          <div className="flex items-center justify-between gap-3 mb-3.5">
            <h2 className="dd-section-heading !mb-0">Agreement preview</h2>
            <button
              type="button"
              onClick={onOpenFullDecision}
              className="text-xs text-[#cbb483] hover:text-[#fff2cc] inline-flex items-center gap-1 cursor-pointer"
            >
              <span>All decision options</span>
              <ExternalLink className="w-3 h-3" />
            </button>
          </div>

          <div className="dd-agreement-well">
            <div className="dd-agreement-parchment" data-testid="decision-agreement-preview">
              <svg
                className="dd-agreement-border-svg"
                viewBox="0 0 560 270"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <path
                  d="M 15,2 L 545,2 L 558,15 L 558,255 L 545,268 L 15,268 L 2,255 L 2,15 Z"
                  fill="none"
                  stroke="#c59c4d"
                  strokeWidth="1.8"
                />
                <path
                  d="M 18,6 L 542,6 L 554,18 L 554,252 L 542,264 L 18,264 L 6,252 L 6,18 Z"
                  fill="none"
                  stroke="#a47c32"
                  strokeWidth="0.9"
                  opacity="0.72"
                />
              </svg>

              <h3 className="dd-agreement-title">ADVOCACY AGREEMENT</h3>
              <div className="dd-agreement-rule" aria-hidden="true" />
              <p className="dd-agreement-prepared">Prepared for {parentDisplayName}</p>
              <p className="dd-agreement-planline">{agreementPlanSummary}</p>

              <div className="dd-agreement-sig-row">
                <span className="dd-agreement-sig-label">Signature</span>
                <span className="dd-agreement-sig-line" aria-hidden="true" />
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Send Row: Send to <email> | [Send Agreement] */}
        <div className="dd-send-bar">
          <div className="dd-send-to">
            <span>Send to</span>
            {isEditingEmail ? (
              <input
                type="email"
                value={recipientEmail}
                onChange={(e) => setRecipientEmail(e.target.value)}
                onBlur={() => setIsEditingEmail(false)}
                autoFocus
                placeholder="parent@example.com"
                className="dd-field-input !w-[230px] !h-[32px]"
              />
            ) : (
              <>
                <span className="dd-send-to-email" data-testid="decision-send-email">
                  {recipientEmail || "Add email address"}
                </span>
                <button
                  type="button"
                  onClick={() => setIsEditingEmail(true)}
                  className="text-[#cbb483] hover:text-[#fff2cc] p-1 cursor-pointer"
                  aria-label="Edit recipient email"
                  title="Edit recipient email"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>

          <button
            type="button"
            disabled={isBusy}
            onClick={handleSendAgreement}
            data-testid="decision-send-agreement-btn"
            className="dd-btn-brass dd-send-btn"
          >
            {isBusy ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : agreementSentLocal ? (
              <Check className="w-4 h-4" />
            ) : null}
            <span>{agreementSentLocal ? "Resend Agreement" : "Send Agreement"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
