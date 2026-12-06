export interface FamilyHeaderStudentRecord {
  id: number | string;
  firstName?: string | null;
  lastName?: string | null;
  dateOfBirth?: string | Date | null;
  age?: string | number | null;
  gradeLevel?: string | null;
  planType?: string | null;
  caseType?: string | null;
  jobTitle?: string | null;
  serviceTier?: string | null;
  retainerTier?: string | null;
}

export interface FamilyInvoiceBalanceSummary {
  count: number;
  totalBalance: number;
  hasOverdue?: boolean;
  invoices?: Array<{
    id?: number;
    invoiceNumber?: string;
    remainingBalance?: number | string | null;
    total?: number | string | null;
    status?: string | null;
    isOverdue?: boolean;
    dueDate?: string | Date | null;
  }>;
}

export interface FamilyBillingNoticeState {
  visible: boolean;
  label: string;
  statusText: string;
  actionText: string;
  mode: "declined" | "overdue" | "invoice" | "none";
  primaryInvoiceId?: number;
}

function cleanNameToken(raw?: string | null): string {
  if (!raw) return "";
  return String(raw)
    .replace(/\[[^\]]*\]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Resolves the stately Admiralty family heading (e.g. "The Jenkins Family")
 * dynamically from parent contact or active student surname while stripping
 * internal dev placeholders.
 */
export function resolveFamilyTitle(input: {
  parentLastName?: string | null;
  studentLastName?: string | null;
  parentFullName?: string | null;
}): string {
  const candidates = [
    cleanNameToken(input.parentLastName),
    cleanNameToken(input.studentLastName),
  ];

  const cleanFull = cleanNameToken(input.parentFullName);
  if (cleanFull) {
    const tokens = cleanFull.split(" ").filter(Boolean);
    if (tokens.length >= 2) {
      const last = tokens[tokens.length - 1];
      if (last.toLowerCase() === "family" && tokens.length >= 2) {
        candidates.push(tokens[tokens.length - 2]);
      } else {
        candidates.push(last);
      }
    }
  }

  for (const rawCandidate of candidates) {
    if (!rawCandidate) continue;
    const stripped = rawCandidate.replace(/\bfamily\b/gi, "").trim();
    if (!stripped || stripped.toLowerCase() === "client" || stripped.toLowerCase() === "student") {
      continue;
    }
    return `The ${stripped} Family`;
  }

  return "Your Family";
}

/**
 * Resolves the exact subtitle beneath the gold rule:
 * - Multi-student family: "Choose a student to view their portal."
 * - Single-student family: "You’re viewing Liam’s portal."
 */
export function resolveFamilySubtitle(
  studentCount: number,
  activeStudentFirstName?: string | null
): string {
  if (studentCount > 1) {
    return "Choose a student to view their portal.";
  }
  const cleanFirst = cleanNameToken(activeStudentFirstName);
  if (!cleanFirst || cleanFirst.toLowerCase() === "student") {
    return "You’re viewing your student’s portal.";
  }
  const possessive = cleanFirst.endsWith("s") || cleanFirst.endsWith("S")
    ? `${cleanFirst}’`
    : `${cleanFirst}’s`;
  return `You’re viewing ${possessive} portal.`;
}

/**
 * Computes clean "Age 14" label for each machined student switcher tile.
 */
export function resolveStudentAgeLine(
  student: FamilyHeaderStudentRecord,
  fallbackAge?: string | number | null
): string | null {
  const dobRaw = student?.dateOfBirth;
  if (dobRaw) {
    const birthDate = new Date(dobRaw);
    if (!Number.isNaN(birthDate.getTime())) {
      const today = new Date();
      let age = today.getFullYear() - birthDate.getFullYear();
      const monthDiff = today.getMonth() - birthDate.getMonth();
      if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
        age -= 1;
      }
      if (age > 0 && age < 100) {
        return `Age ${age}`;
      }
    }
  }

  const rawAge = student?.age ?? fallbackAge;
  if (rawAge !== undefined && rawAge !== null && String(rawAge).trim() !== "") {
    const normalized = String(rawAge).replace(/^age\s*/i, "").trim();
    if (normalized) return `Age ${normalized}`;
  }

  if (student?.gradeLevel && String(student.gradeLevel).trim()) {
    return String(student.gradeLevel).trim();
  }

  return null;
}

/**
 * Builds the calm representation metadata string ("IEP · Full representation")
 * while enforcing Rule F (strictly prohibiting "Master Coach" terminology).
 */
export function resolveRepresentationSummary(
  student?: FamilyHeaderStudentRecord | null,
  planTypeFallback?: string | null,
  caseTypeFallback?: string | null
): string {
  const rawPlan = cleanNameToken(student?.planType || planTypeFallback || "IEP");
  const safePlan = rawPlan || "IEP";

  const rawTier = cleanNameToken(
    student?.serviceTier ||
      student?.retainerTier ||
      (student?.caseType &&
      student.caseType.toLowerCase() !== "student" &&
      student.caseType.toLowerCase() !== "student support"
        ? student.caseType
        : "") ||
      (caseTypeFallback &&
      caseTypeFallback.toLowerCase() !== "student" &&
      caseTypeFallback.toLowerCase() !== "student support"
        ? caseTypeFallback
        : "")
  );

  // Rule F guardrail: strip prohibited legacy terms if ever encountered in legacy DB records
  const sanitizedTier = rawTier.replace(/master\s+(iep\s+)?coach(ing)?/gi, "Full representation").trim();
  const representationLabel = sanitizedTier || "Full representation";

  return `${safePlan} · ${representationLabel}`;
}

/**
 * Computes the dignified Family Billing footer line beneath the Student Profile bar.
 */
export function resolveFamilyBillingNotice(input: {
  paymentDeclined: boolean;
  balanceData?: FamilyInvoiceBalanceSummary | null;
}): FamilyBillingNoticeState {
  if (input.paymentDeclined) {
    return {
      visible: true,
      label: "Family billing",
      statusText: "Payment declined",
      actionText: "Update payment method",
      mode: "declined",
    };
  }

  const balance = input.balanceData;
  if (balance && balance.count > 0) {
    const invoices = balance.invoices ?? [];
    const primaryInvoice = invoices[0];
    const hasOverdue = Boolean(
      balance.hasOverdue ||
        invoices.some(
          (inv) =>
            inv.isOverdue ||
            inv.status === "Overdue" ||
            (inv.dueDate && new Date(inv.dueDate).getTime() < Date.now())
        )
    );
    const amount = Number(
      balance.count === 1
        ? primaryInvoice?.remainingBalance ?? primaryInvoice?.total ?? balance.totalBalance
        : balance.totalBalance
    );
    const formattedAmount = Number.isFinite(amount) ? `$${amount.toFixed(2)}` : "";

    return {
      visible: true,
      label: "Family billing",
      statusText: hasOverdue
        ? `Invoice overdue${formattedAmount ? ` · ${formattedAmount}` : ""}`
        : `Invoice ready${formattedAmount ? ` · ${formattedAmount}` : ""}`,
      actionText: hasOverdue ? "Pay overdue invoice" : "View & pay invoice",
      mode: hasOverdue ? "overdue" : "invoice",
      primaryInvoiceId: primaryInvoice?.id,
    };
  }

  return {
    visible: false,
    label: "Family billing",
    statusText: "",
    actionText: "",
    mode: "none",
  };
}
