export interface ReferralStats {
  referredCount: number;
  convertedCount: number;
  availableCreditCents: number;
  availableCreditFormatted: string;
  pendingCreditCents: number;
  pendingCreditFormatted: string;
  totalEarnedCents: number;
  totalUsedCents: number;
}

export interface ReferralHistoryEntry {
  id: number;
  amountCents: number;
  amountFormatted: string;
  note: string;
  status: string;
  transactionType?: string;
  date: string | Date;
}

export interface ReferralRecordEntry {
  id: number;
  displayName: string;
  status: string;
  creditEarnedCents?: number;
  createdAt?: string | Date;
  rewardedAt?: string | Date | null;
}

export interface UpcomingReferralPayment {
  hasUpcomingPayment?: boolean;
  invoiceId?: number;
  invoice?: { id?: number } | null;
  invoiceNumber?: string;
  dueDateFormatted?: string;
  paymentDateFormatted?: string;
  cutoffDateFormatted?: string;
  regularPlanAmountCents?: number;
  regularPlanAmountFormatted?: string;
  regularAmountCents?: number;
  regularAmountFormatted?: string;
  referralCreditAppliedCents?: number;
  referralCreditAppliedFormatted?: string;
  creditAppliedCents?: number;
  scheduledChargeCents?: number;
  scheduledChargeFormatted?: string;
  isPastCutoff?: boolean;
  isInsideCutoff?: boolean;
  creditStatus?: string;
  cutoffWarningMessage?: string;
  message?: string;
}

export type ApplyCreditActionState =
  | "apply_ready"
  | "credit_already_scheduled"
  | "past_cutoff"
  | "no_upcoming_payment"
  | "no_credit";

export const REFERRAL_OFFER_DEFAULTS = {
  discountDollars: 25,
  creditDollars: 25,
  defaultReferralCode: "WP-WAYPT",
  fallbackOrigin: "https://app.waypointadvocates.com",
  headline: "Invite another family",
  subcopyLine1: "When they sign up for an eligible advocacy service,",
  subcopyLine2: "they get $25 off and you earn $25 in referral credit.",
  creditBarLabel: "Your referral credit",
  creditBarNote: "You choose when to use your credit.",
  copyButtonLabel: "Copy referral link",
  applyButtonLabel: "Apply to next payment",
} as const;

export function formatReferralCurrency(cents: number): string {
  const safeCents = Number.isFinite(cents) ? Math.max(0, Math.round(cents)) : 0;
  return `$${(safeCents / 100).toFixed(2)}`;
}

export function buildReferralShareUrl(origin: string | undefined, referralCode: string | undefined): string {
  const normalizedOrigin = (origin || REFERRAL_OFFER_DEFAULTS.fallbackOrigin).replace(/\/+$/, "");
  const normalizedCode = (referralCode || REFERRAL_OFFER_DEFAULTS.defaultReferralCode).trim().toUpperCase();
  return `${normalizedOrigin}/get-started?ref=${encodeURIComponent(normalizedCode)}`;
}

export function normalizeReferralStats(raw?: Partial<ReferralStats> | null): ReferralStats {
  const availableCreditCents =
    typeof raw?.availableCreditCents === "number" && Number.isFinite(raw.availableCreditCents)
      ? Math.max(0, Math.round(raw.availableCreditCents))
      : 0;
  const pendingCreditCents =
    typeof raw?.pendingCreditCents === "number" && Number.isFinite(raw.pendingCreditCents)
      ? Math.max(0, Math.round(raw.pendingCreditCents))
      : 0;

  return {
    referredCount: raw?.referredCount ?? 0,
    convertedCount: raw?.convertedCount ?? 0,
    availableCreditCents,
    availableCreditFormatted:
      raw?.availableCreditFormatted && raw.availableCreditFormatted.trim().length > 0
        ? raw.availableCreditFormatted
        : formatReferralCurrency(availableCreditCents),
    pendingCreditCents,
    pendingCreditFormatted:
      raw?.pendingCreditFormatted && raw.pendingCreditFormatted.trim().length > 0
        ? raw.pendingCreditFormatted
        : formatReferralCurrency(pendingCreditCents),
    totalEarnedCents: raw?.totalEarnedCents ?? 0,
    totalUsedCents: raw?.totalUsedCents ?? 0,
  };
}

export function extractUpcomingInvoiceId(
  upcomingPayment?: UpcomingReferralPayment | null
): number | undefined {
  if (!upcomingPayment) return undefined;
  if (typeof upcomingPayment.invoice?.id === "number") {
    return upcomingPayment.invoice.id;
  }
  if (typeof upcomingPayment.invoiceId === "number") {
    return upcomingPayment.invoiceId;
  }
  return undefined;
}

export function hasScheduledReferralCredit(
  upcomingPayment?: UpcomingReferralPayment | null
): boolean {
  if (!upcomingPayment) return false;
  const applied =
    upcomingPayment.referralCreditAppliedCents ?? upcomingPayment.creditAppliedCents ?? 0;
  return applied > 0 || upcomingPayment.creditStatus === "pending_application";
}

export function resolveApplyCreditActionState(
  availableCreditCents: number,
  upcomingPayment?: UpcomingReferralPayment | null
): ApplyCreditActionState {
  if (hasScheduledReferralCredit(upcomingPayment)) {
    return "credit_already_scheduled";
  }
  if (availableCreditCents <= 0) {
    return "no_credit";
  }
  if (!upcomingPayment || !upcomingPayment.hasUpcomingPayment) {
    return "no_upcoming_payment";
  }
  if (upcomingPayment.isPastCutoff || upcomingPayment.isInsideCutoff) {
    return "past_cutoff";
  }
  return "apply_ready";
}

export function formatReferralActivityDate(value: string | Date | undefined): string {
  if (!value) return "—";
  const parsed = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}
