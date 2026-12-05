export interface RawDbInvoice {
  id: number | string;
  invoiceNumber?: string | null;
  title?: string | null;
  notes?: string | null;
  clientNotes?: string | null;
  serviceDescription?: string | null;
  total?: number | string | null;
  amount?: number | string | null;
  amountPaid?: number | string | null;
  status?: string | null;
  dueDate?: string | Date | null;
  createdAt?: string | Date | null;
  stripePaymentUrl?: string | null;
}

export interface RawSavedPaymentMethod {
  id?: number | string;
  brand?: string | null;
  last4?: string | null;
  expMonth?: number | string | null;
  expYear?: number | string | null;
  isDefault?: boolean | null;
}

export interface BillingInvoiceItem {
  id: string;
  invoiceNumber: string;
  date: string;
  description: string;
  amount: number;
  status: "Paid" | "Pending" | "Draft";
  receiptUrl?: string;
  stripePaymentUrl?: string | null;
  rawInvoice?: RawDbInvoice;
}

export interface SavedCardDisplay {
  brand: string;
  last4: string;
  expMonth: string;
  expYear: string;
  cardholder: string;
  zipCode: string;
}

export interface BillingPlanDetails {
  name: string;
  monthlyPrice: number;
  cadenceLabel: string;
  autopayActive: boolean;
  renewsText: string;
  termSummary: string;
  tagline: string;
  benefits: Array<{ label: string; highlight?: boolean }>;
  stateComplaintFee: string;
}

export const WAYPOINT_ESSENTIALS_PLAN: BillingPlanDetails = {
  name: "Waypoint Essentials",
  monthlyPrice: 55,
  cadenceLabel: "month",
  autopayActive: true,
  renewsText: "Renews on the 1st of each month",
  termSummary: "12 months · $660 total",
  tagline: "Dedicated special education advocacy support at every important moment.",
  benefits: [
    { label: "4 IEP / 504 meetings per year included", highlight: true },
    { label: "IEP / 504 document review & compliance check" },
    { label: "Structured pre-meeting preparation & talking points" },
    { label: "Evaluation & school progress data review" },
    { label: "Ongoing advocacy strategy with your Waypoint advocate" },
    { label: "Encrypted Document Vault & Voyage Log recordings" },
  ],
  stateComplaintFee: "$200 member rate",
};

export function formatCardBrandLabel(brand?: string | null): string {
  const clean = (brand || "VISA").trim().toUpperCase();
  if (!clean) return "VISA";
  if (clean === "AMERICAN EXPRESS" || clean === "AMEX") return "AMEX";
  if (clean === "MASTERCARD" || clean === "MC") return "MASTERCARD";
  return clean;
}

export function extractLast4Digits(cardNumber: string, fallback = "4242"): string {
  const digits = (cardNumber || "").replace(/\D/g, "");
  return digits.length >= 4 ? digits.slice(-4) : fallback;
}

export function parseCardExpiration(exp: string): { expMonth: number; expYear: number } {
  const [rawM, rawY] = (exp || "").split("/");
  const parsedM = Number.parseInt((rawM || "").trim(), 10);
  const expMonth = !Number.isNaN(parsedM) && parsedM >= 1 && parsedM <= 12 ? parsedM : 8;
  const cleanY = (rawY || "").replace(/\D/g, "");
  let expYear = 2028;
  if (cleanY.length === 2) {
    expYear = Number.parseInt(`20${cleanY}`, 10);
  } else if (cleanY.length === 4) {
    expYear = Number.parseInt(cleanY, 10);
  }
  if (Number.isNaN(expYear) || expYear < 2024) expYear = 2028;
  return { expMonth, expYear };
}

export function resolveUnpaidInvoices(dbInvoices: RawDbInvoice[]): RawDbInvoice[] {
  return [...dbInvoices]
    .filter((inv) => {
      if (
        inv.status === "Draft" ||
        inv.status === "Paid" ||
        inv.status === "Voided" ||
        inv.status === "Cancelled"
      ) {
        return false;
      }
      const total = Number(inv.total || inv.amount || 0);
      const paid = Number(inv.amountPaid || 0);
      if (paid >= total && total > 0) return false;
      return (
        inv.status === "Sent" ||
        inv.status === "Overdue" ||
        inv.status === "Open" ||
        total > paid
      );
    })
    .sort((a, b) => {
      const now = Date.now();
      const aOverdue =
        a.status === "Overdue" || (Boolean(a.dueDate) && new Date(a.dueDate!).getTime() < now);
      const bOverdue =
        b.status === "Overdue" || (Boolean(b.dueDate) && new Date(b.dueDate!).getTime() < now);
      if (aOverdue && !bOverdue) return -1;
      if (!aOverdue && bOverdue) return 1;
      return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
    });
}

export function buildBillingLedger(
  dbInvoices: RawDbInvoice[],
  studentName: string
): BillingInvoiceItem[] {
  const safeStudent = studentName.trim() || "Student";
  const defaultInvoices: BillingInvoiceItem[] = [
    {
      id: "inv-sc-75",
      invoiceNumber: "INV-2026-SC75",
      date: "May 20, 2026",
      description: "State Complaint Drafting & Formal Filing Support",
      amount: 75.0,
      status: "Paid",
    },
    {
      id: "inv-mb-55-1",
      invoiceNumber: "INV-2026-MB55",
      date: "May 1, 2026",
      description: `Waypoint Essentials Monthly Membership (${safeStudent})`,
      amount: 55.0,
      status: "Paid",
    },
    {
      id: "inv-mb-55-0",
      invoiceNumber: "INV-2026-MB54",
      date: "April 1, 2026",
      description: `Waypoint Essentials Monthly Membership (${safeStudent})`,
      amount: 55.0,
      status: "Paid",
    },
  ];

  const formattedDb: BillingInvoiceItem[] = dbInvoices.map((inv) => {
    const dt = inv.createdAt ? new Date(inv.createdAt) : null;
    const formattedDate =
      dt && !Number.isNaN(dt.getTime())
        ? dt.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
        : "Recent";
    return {
      id: `db-${inv.id}`,
      invoiceNumber: inv.invoiceNumber || `INV-${inv.id}`,
      date: formattedDate,
      description: inv.title || inv.notes || "Special Education Advocacy Statement",
      amount: Number(inv.total || inv.amount || 0),
      status: inv.status === "Paid" ? "Paid" : "Pending",
      stripePaymentUrl: inv.stripePaymentUrl ?? null,
      rawInvoice: inv,
    };
  });

  return [...formattedDb, ...defaultInvoices];
}
