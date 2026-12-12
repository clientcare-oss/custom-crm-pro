import type {
  CompanyIdentityDestination,
  CompanyIdentityFieldKey,
  CompanyIdentityImpactReport,
  CompanyProfilePatch,
  CompanyProfileRecord,
  IdentityFieldDiff,
} from "./companyHeadquartersTypes";

export const COMPANY_IDENTITY_FIELD_LABELS: Record<CompanyIdentityFieldKey, string> = {
  companyName: "Company name",
  legalBusinessName: "Legal business name",
  receiptDisplayName: "Receipt display name",
  mainPhone: "Main phone",
  clientCareEmail: "Client care email",
  billingEmail: "Billing email",
  billingReplyToEmail: "Billing reply-to",
  website: "Website",
  supportFooterText: "Support contact footer",
  mailingStreet: "Mailing street / PO Box",
  mailingCity: "Mailing city",
  mailingState: "Mailing state",
  mailingZip: "Mailing ZIP code",
  mailingCountry: "Mailing country",
  physicalAddress: "Physical office address",
  showAddressOnReceipts: "Show address on receipts & footers",
  logoUrl: "Company logo",
  portalDomain: "Custom portal domain",
  leadAdvocateName: "Lead advocate / owner name",
  leadAdvocateTitle: "Lead advocate title",
  primaryAccentHex: "Client brand primary accent",
  secondaryAccentHex: "Client brand secondary accent",
  portalHeadline: "Client portal welcome headline",
};

const PROSPECTIVE_POLICY_STANDARD =
  "Applies prospectively to new previews and future client-facing documents. Previously issued receipts, signed agreements, and historical messages remain unchanged for legal and audit integrity.";

/**
 * Authoritative Company Identity Consumer Registry.
 * Every status is strictly truthful based on verified repository wiring:
 * - verified_connected: live consumer reads directly from the canonical company profile or synchronized bridge today.
 * - partially_connected: some fields are live-wired; remaining fields are scheduled for Phase 3 propagation.
 * - disconnected_pending_phase3: registered consumer still uses legacy/module-local strings and will be wired in Phase 3.
 */
export const COMPANY_IDENTITY_DESTINATIONS: readonly CompanyIdentityDestination[] = [
  {
    id: "payment_receipts",
    name: "Payment Receipts & Tax Letters",
    shortLabel: "Receipts",
    pageId: "PG-047",
    route: "/settings?section=payments_receipts",
    previewKind: "receipt",
    consumedFields: [
      "companyName",
      "receiptDisplayName",
      "mainPhone",
      "billingEmail",
      "billingReplyToEmail",
      "mailingStreet",
      "mailingCity",
      "mailingState",
      "mailingZip",
      "mailingCountry",
      "showAddressOnReceipts",
      "website",
      "supportFooterText",
      "logoUrl",
      "primaryAccentHex",
    ],
    connectionStatus: "verified_connected",
    connectionNote:
      "Live-connected to Business Profile & Receipt Settings. Changes appear immediately on newly generated payment receipts.",
    prospectivePolicyNote: PROSPECTIVE_POLICY_STANDARD,
    preservesHistoricalRecords: true,
  },
  {
    id: "public_intake_forms",
    name: "Public Intake & Lead Forms",
    shortLabel: "Intake forms",
    pageId: "PG-028",
    route: "/intake",
    previewKind: "intake_form",
    consumedFields: ["companyName", "mainPhone", "logoUrl", "website"],
    connectionStatus: "verified_connected",
    connectionNote:
      "Live-connected through system business profile queries for the company logo and 'Save our number' notice.",
    prospectivePolicyNote: PROSPECTIVE_POLICY_STANDARD,
    preservesHistoricalRecords: true,
  },
  {
    id: "client_portal",
    name: "Client Portal Header & Support Card",
    shortLabel: "Client portal",
    pageId: "PG-023",
    route: "/portal",
    previewKind: "client_portal",
    consumedFields: [
      "companyName",
      "logoUrl",
      "portalDomain",
      "mainPhone",
      "clientCareEmail",
      "supportFooterText",
      "primaryAccentHex",
      "secondaryAccentHex",
      "portalHeadline",
    ],
    connectionStatus: "partially_connected",
    connectionNote:
      "Logo and custom domain are live-connected. Portal support footer contact copy and accent variables complete propagation in Phase 3.",
    prospectivePolicyNote: PROSPECTIVE_POLICY_STANDARD,
    preservesHistoricalRecords: true,
  },
  {
    id: "email_footer",
    name: "Transactional Email Footers & Signatures",
    shortLabel: "Email footer",
    pageId: "PG-011",
    route: "/templates",
    previewKind: "email_footer",
    consumedFields: [
      "companyName",
      "mainPhone",
      "clientCareEmail",
      "billingReplyToEmail",
      "website",
      "mailingStreet",
      "mailingCity",
      "mailingState",
      "mailingZip",
      "supportFooterText",
      "logoUrl",
    ],
    connectionStatus: "disconnected_pending_phase3",
    connectionNote:
      "Registered consumer pending Phase 3 wiring — transactional email templates still reference legacy sender footers until Phase 3 propagation.",
    prospectivePolicyNote: PROSPECTIVE_POLICY_STANDARD,
    preservesHistoricalRecords: true,
  },
  {
    id: "agreements_contracts",
    name: "Agreements & Service Contracts",
    shortLabel: "Agreements",
    pageId: "PG-046",
    route: "/agreements",
    previewKind: "agreement",
    consumedFields: [
      "companyName",
      "legalBusinessName",
      "mainPhone",
      "clientCareEmail",
      "mailingStreet",
      "mailingCity",
      "mailingState",
      "mailingZip",
      "leadAdvocateName",
      "leadAdvocateTitle",
      "logoUrl",
    ],
    connectionStatus: "disconnected_pending_phase3",
    connectionNote:
      "Registered consumer pending Phase 3 wiring — service agreements currently use stored template header blocks; Phase 3 binds live company tokens.",
    prospectivePolicyNote:
      "Only newly drafted future agreements will adopt updated company details. All previously signed family agreements remain immutable.",
    preservesHistoricalRecords: true,
  },
  {
    id: "client_invoices",
    name: "Client Invoices",
    shortLabel: "Invoices",
    pageId: "PG-005",
    route: "/invoices",
    previewKind: "invoice",
    consumedFields: [
      "companyName",
      "legalBusinessName",
      "billingEmail",
      "billingReplyToEmail",
      "mainPhone",
      "mailingStreet",
      "mailingCity",
      "mailingState",
      "mailingZip",
      "logoUrl",
    ],
    connectionStatus: "disconnected_pending_phase3",
    connectionNote:
      "Registered consumer pending Phase 3 wiring — invoice headers currently fall back to legacy invoice defaults until Phase 3 propagation.",
    prospectivePolicyNote: PROSPECTIVE_POLICY_STANDARD,
    preservesHistoricalRecords: true,
  },
  {
    id: "scheduling_booking",
    name: "Scheduling & Public Booking Pages",
    shortLabel: "Booking pages",
    pageId: "PG-029",
    route: "/book",
    previewKind: "booking",
    consumedFields: ["companyName", "mainPhone", "clientCareEmail", "logoUrl", "website"],
    connectionStatus: "disconnected_pending_phase3",
    connectionNote:
      "Registered consumer pending Phase 3 wiring — booking confirmation copy still uses local contact strings until Phase 3 propagation.",
    prospectivePolicyNote: PROSPECTIVE_POLICY_STANDARD,
    preservesHistoricalRecords: true,
  },
  {
    id: "automated_communications",
    name: "Automation Factory Outbound Messages",
    shortLabel: "Automations",
    pageId: "PG-013",
    route: "/automations",
    previewKind: "automation",
    consumedFields: [
      "companyName",
      "mainPhone",
      "clientCareEmail",
      "billingReplyToEmail",
      "website",
      "supportFooterText",
    ],
    connectionStatus: "disconnected_pending_phase3",
    connectionNote:
      "Registered consumer pending Phase 3 wiring — automation step templates will pull live company tokens in Phase 3.",
    prospectivePolicyNote: PROSPECTIVE_POLICY_STANDARD,
    preservesHistoricalRecords: true,
  },
] as const;

export function getDestinationsForField(
  field: CompanyIdentityFieldKey
): CompanyIdentityDestination[] {
  return COMPANY_IDENTITY_DESTINATIONS.filter((d) => d.consumedFields.includes(field));
}

export function formatMailingAddress(parts: {
  mailingStreet?: string;
  mailingCity?: string;
  mailingState?: string;
  mailingZip?: string;
  mailingCountry?: string;
}): string {
  const street = (parts.mailingStreet || "").trim();
  const city = (parts.mailingCity || "").trim();
  const state = (parts.mailingState || "").trim();
  const zip = (parts.mailingZip || "").trim();
  const country = (parts.mailingCountry || "").trim();
  const stateZip = [state, zip].filter(Boolean).join(" ");
  const segments = [
    street,
    city,
    stateZip,
    country && country.toLowerCase() !== "united states" && country.toLowerCase() !== "usa"
      ? country
      : "",
  ].filter(Boolean);
  return segments.join(", ");
}

function readIdentityFieldValue(
  profile: CompanyProfileRecord,
  field: CompanyIdentityFieldKey
): string {
  if (field === "primaryAccentHex") return profile.branding.primaryAccentHex;
  if (field === "secondaryAccentHex") return profile.branding.secondaryAccentHex;
  if (field === "portalHeadline") return profile.branding.portalHeadline;
  if (field === "showAddressOnReceipts") {
    return profile.showAddressOnReceipts ? "Shown on receipts & footers" : "Hidden on receipts";
  }
  const raw = (profile as unknown as Record<string, unknown>)[field];
  if (raw === null || raw === undefined) return "";
  return String(raw);
}

export function applyPatchPreviewToProfile(
  current: CompanyProfileRecord,
  patch: CompanyProfilePatch
): CompanyProfileRecord {
  const next: CompanyProfileRecord = {
    ...current,
    ...(patch.companyName !== undefined ? { companyName: patch.companyName.trim() } : {}),
    ...(patch.legalBusinessName !== undefined
      ? { legalBusinessName: patch.legalBusinessName.trim() }
      : {}),
    ...(patch.receiptDisplayName !== undefined
      ? { receiptDisplayName: patch.receiptDisplayName.trim() }
      : {}),
    ...(patch.mainPhone !== undefined ? { mainPhone: patch.mainPhone.trim() } : {}),
    ...(patch.clientCareEmail !== undefined
      ? { clientCareEmail: patch.clientCareEmail.trim() }
      : {}),
    ...(patch.billingEmail !== undefined ? { billingEmail: patch.billingEmail.trim() } : {}),
    ...(patch.billingReplyToEmail !== undefined
      ? { billingReplyToEmail: patch.billingReplyToEmail.trim() }
      : {}),
    ...(patch.website !== undefined ? { website: patch.website.trim() } : {}),
    ...(patch.supportFooterText !== undefined
      ? { supportFooterText: patch.supportFooterText.trim() }
      : {}),
    ...(patch.mailingStreet !== undefined ? { mailingStreet: patch.mailingStreet.trim() } : {}),
    ...(patch.mailingCity !== undefined ? { mailingCity: patch.mailingCity.trim() } : {}),
    ...(patch.mailingState !== undefined ? { mailingState: patch.mailingState.trim() } : {}),
    ...(patch.mailingZip !== undefined ? { mailingZip: patch.mailingZip.trim() } : {}),
    ...(patch.mailingCountry !== undefined ? { mailingCountry: patch.mailingCountry.trim() } : {}),
    ...(patch.physicalAddress !== undefined
      ? { physicalAddress: patch.physicalAddress.trim() }
      : {}),
    ...(patch.showAddressOnReceipts !== undefined
      ? { showAddressOnReceipts: Boolean(patch.showAddressOnReceipts) }
      : {}),
    ...(patch.leadAdvocateName !== undefined
      ? { leadAdvocateName: patch.leadAdvocateName.trim() }
      : {}),
    ...(patch.leadAdvocateTitle !== undefined
      ? { leadAdvocateTitle: patch.leadAdvocateTitle.trim() }
      : {}),
    ...(patch.timezone !== undefined ? { timezone: patch.timezone.trim() } : {}),
    ...(patch.caseTerminology !== undefined
      ? { caseTerminology: patch.caseTerminology.trim() }
      : {}),
    ...(patch.logoUrl !== undefined ? { logoUrl: patch.logoUrl } : {}),
    ...(patch.portalDomain !== undefined
      ? {
          portalDomain: patch.portalDomain
            ? patch.portalDomain.replace(/^https?:\/\//i, "").replace(/\/+$/, "").trim()
            : null,
        }
      : {}),
    branding: {
      ...current.branding,
      ...(patch.branding ?? {}),
      themeExtensionJson: {
        ...current.branding.themeExtensionJson,
        ...(patch.branding?.themeExtensionJson ?? {}),
      },
    },
    linked501c3: {
      ...current.linked501c3,
      ...(patch.linked501c3 ?? {}),
    },
  };
  next.mailingAddressFormatted = formatMailingAddress(next);
  return next;
}

export function computeIdentityImpactReport(
  current: CompanyProfileRecord,
  patch: CompanyProfilePatch
): CompanyIdentityImpactReport {
  const proposed = applyPatchPreviewToProfile(current, patch);
  const allFields = Object.keys(COMPANY_IDENTITY_FIELD_LABELS) as CompanyIdentityFieldKey[];
  const diffs: IdentityFieldDiff[] = [];
  const affectedDestinationMap = new Map<string, CompanyIdentityDestination>();

  for (const field of allFields) {
    const beforeVal = readIdentityFieldValue(current, field);
    const afterVal = readIdentityFieldValue(proposed, field);
    if (beforeVal !== afterVal) {
      const destinations = getDestinationsForField(field);
      for (const dest of destinations) {
        affectedDestinationMap.set(dest.id, dest);
      }
      diffs.push({
        field,
        label: COMPANY_IDENTITY_FIELD_LABELS[field],
        currentValue: beforeVal,
        proposedValue: afterVal,
        affectedDestinationIds: destinations.map((d) => d.id),
      });
    }
  }

  const affectedDestinations = Array.from(affectedDestinationMap.values());
  const verifiedConnectedCount = affectedDestinations.filter(
    (d) => d.connectionStatus === "verified_connected"
  ).length;
  const partiallyConnectedCount = affectedDestinations.filter(
    (d) => d.connectionStatus === "partially_connected"
  ).length;
  const disconnectedPendingPhase3Count = affectedDestinations.filter(
    (d) => d.connectionStatus === "disconnected_pending_phase3"
  ).length;

  return {
    companyId: current.companyId,
    currentVersion: current.version,
    diffs,
    totalAffectedDestinations: affectedDestinations.length,
    verifiedConnectedCount,
    partiallyConnectedCount,
    disconnectedPendingPhase3Count,
    affectedDestinations,
    prospectiveNotice: PROSPECTIVE_POLICY_STANDARD,
  };
}
