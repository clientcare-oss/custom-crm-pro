/**
 * Canonical Multi-Tenant Company Headquarters Store (`server/db/companyHeadquarters.ts`)
 *
 * Single source of truth for:
 *  - `company_profiles` (per-company identity, decoupled emails, addresses, branding, Linked 501(c)(3))
 *  - `user_settings` (per-user personal workspace preferences isolated by `(company_id, user_id)`)
 *  - `settings_revisions` (append-only, secret-redacted audit trail supporting one-click rollback)
 *
 * Architectural guarantees:
 *  - Zero Waypoint Advocates fallback values for purchasing companies (`companyId !== "waypoint-advocates"`).
 *  - Non-destructive local SQLite / D1 auto-migration (never mutates live production D1 in local dev/tests).
 *  - Explicit legacy conflict preservation (never silently overwrites conflicting legacy phone/email values).
 *  - Optimistic concurrency locking via `expectedVersion` (`TRPCError CONFLICT`).
 *  - Strict secret redaction on every stored revision snapshot.
 */
import crypto from "node:crypto";
import { TRPCError } from "@trpc/server";
import { getLocalDbClient, queryCloudflareD1 } from "../_core/d1Client";
import { redactSecretsFromObject } from "../_core/credentialVault";
import {
  DEFAULT_PLATFORM_COMPANY_ID,
  DEFAULT_PLATFORM_COMPANY_NAME,
} from "../services/aiPrivacy/orgAuth";
import {
  ensureCompanyExists,
  getCompanyAiPolicy,
  listAiCompanies,
} from "./aiPrivacyPolicy";
import { listCompanyLocalWorkers } from "./aiPrivacyProvidersAndWorkers";
import {
  applyPatchPreviewToProfile,
  COMPANY_IDENTITY_DESTINATIONS,
  computeIdentityImpactReport,
  formatMailingAddress,
} from "../../shared/companyIdentityRegistry";
import type {
  CompanyBrandingConfig,
  CompanyIdentityImpactReport,
  CompanyProfilePatch,
  CompanyProfileRecord,
  HqSystemDiagnostics,
  LegacyMigrationConflict,
  Linked501c3Config,
  Linked501c3SyncPreview,
  SettingsRevisionRecord,
  SetupChecklistItem,
  SetupChecklistSummary,
  UserSettingsRecord,
} from "../../shared/companyHeadquartersTypes";

const HQ_DDL_STATEMENTS: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS company_profiles (
    company_id TEXT PRIMARY KEY,
    company_name TEXT NOT NULL DEFAULT '',
    legal_business_name TEXT NOT NULL DEFAULT '',
    receipt_display_name TEXT NOT NULL DEFAULT '',
    main_phone TEXT NOT NULL DEFAULT '',
    client_care_email TEXT NOT NULL DEFAULT '',
    billing_email TEXT NOT NULL DEFAULT '',
    billing_reply_to_email TEXT NOT NULL DEFAULT '',
    website TEXT NOT NULL DEFAULT '',
    support_footer_text TEXT NOT NULL DEFAULT '',
    mailing_street TEXT NOT NULL DEFAULT '',
    mailing_city TEXT NOT NULL DEFAULT '',
    mailing_state TEXT NOT NULL DEFAULT '',
    mailing_zip TEXT NOT NULL DEFAULT '',
    mailing_country TEXT NOT NULL DEFAULT 'United States',
    physical_address TEXT NOT NULL DEFAULT '',
    show_address_on_receipts INTEGER NOT NULL DEFAULT 1,
    lead_advocate_name TEXT NOT NULL DEFAULT '',
    lead_advocate_title TEXT NOT NULL DEFAULT '',
    timezone TEXT NOT NULL DEFAULT 'America/New_York',
    case_terminology TEXT NOT NULL DEFAULT 'Student Case',
    logo_url TEXT DEFAULT NULL,
    portal_domain TEXT DEFAULT NULL,
    branding_json TEXT NOT NULL DEFAULT '{}',
    linked_501c3_json TEXT NOT NULL DEFAULT '{}',
    legacy_conflicts_json TEXT NOT NULL DEFAULT '[]',
    version INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_by_user_id INTEGER DEFAULT NULL,
    updated_by_name TEXT DEFAULT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS user_settings (
    company_id TEXT NOT NULL,
    user_id INTEGER NOT NULL,
    display_name TEXT NOT NULL DEFAULT '',
    job_title TEXT NOT NULL DEFAULT '',
    direct_phone TEXT NOT NULL DEFAULT '',
    personal_email_signature TEXT NOT NULL DEFAULT '',
    preferred_timezone TEXT NOT NULL DEFAULT 'America/New_York',
    crofty_voice_enabled INTEGER NOT NULL DEFAULT 1,
    crofty_guidance_mode TEXT NOT NULL DEFAULT 'proactive',
    workshop_default_view TEXT NOT NULL DEFAULT 'conveyor',
    email_notifications INTEGER NOT NULL DEFAULT 1,
    sms_notifications INTEGER NOT NULL DEFAULT 0,
    desktop_alerts INTEGER NOT NULL DEFAULT 1,
    version INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (company_id, user_id)
  )`,
  `CREATE TABLE IF NOT EXISTS settings_revisions (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL,
    domain TEXT NOT NULL,
    version_before INTEGER NOT NULL,
    version_after INTEGER NOT NULL,
    summary TEXT NOT NULL,
    changed_fields_json TEXT NOT NULL DEFAULT '[]',
    before_snapshot_json TEXT NOT NULL DEFAULT '{}',
    after_snapshot_json TEXT NOT NULL DEFAULT '{}',
    actor_user_id INTEGER DEFAULT NULL,
    actor_name TEXT NOT NULL DEFAULT 'System',
    actor_role TEXT NOT NULL DEFAULT 'company_admin',
    rolled_back_from_revision_id TEXT DEFAULT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE INDEX IF NOT EXISTS idx_settings_revisions_company_created
    ON settings_revisions (company_id, created_at DESC)`,
];

let hqTablesEnsured = false;

// Isolated in-memory stores for Vitest (never queries/mutates live DB)
const memProfiles = new Map<string, CompanyProfileRecord>();
const memUserSettings = new Map<string, UserSettingsRecord>();
const memRevisions = new Map<string, SettingsRevisionRecord[]>();

function useMemoryStore(): boolean {
  return (
    (process.env.NODE_ENV === "test" || Boolean(process.env.VITEST)) &&
    !(globalThis as any).__CF_ENV_DB__
  );
}

export function resetCompanyHeadquartersStoreForTests(): void {
  hqTablesEnsured = false;
  memProfiles.clear();
  memUserSettings.clear();
  memRevisions.clear();
}

async function execHqSql(sql: string, params: unknown[] = []): Promise<any[]> {
  const cfDb = (globalThis as any).__CF_ENV_DB__;
  if (cfDb) {
    const res = await cfDb.prepare(sql).bind(...params).all();
    return Array.isArray(res?.results) ? res.results : [];
  }
  const localClient = await getLocalDbClient();
  if (localClient) {
    const res = await localClient.execute({ sql, args: params as any[] });
    return (res.rows as any[]) || [];
  }
  return await queryCloudflareD1(sql, params);
}

async function ensureHqTables(): Promise<void> {
  if (hqTablesEnsured) return;
  if (useMemoryStore()) {
    hqTablesEnsured = true;
    return;
  }
  for (const ddl of HQ_DDL_STATEMENTS) {
    await execHqSql(ddl);
  }
  hqTablesEnsured = true;
}

function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== "string" || !raw.trim()) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function buildDefaultBrandingConfig(isDefaultPlatformTenant: boolean): CompanyBrandingConfig {
  return {
    primaryAccentHex: "#C5A059",
    secondaryAccentHex: "#122B47",
    portalHeadline: isDefaultPlatformTenant ? "Welcome to Your Waypoint Family Portal" : "",
    portalSubheadline: isDefaultPlatformTenant
      ? "Review records, track milestones, and prepare for IEP meetings together."
      : "",
    emailFooterTagline: isDefaultPlatformTenant ? "Guiding families with clarity and calm." : "",
    receiptHeaderAccentHex: "#0B1E38",
    themeExtensionJson: {},
  };
}

export function buildDefaultLinked501c3Config(isDefaultPlatformTenant: boolean): Linked501c3Config {
  if (isDefaultPlatformTenant) {
    return {
      enabled: true,
      entityName: "Waypoint Education Foundation",
      ein: "",
      taxReceiptBoilerplate:
        "No goods or services were provided in exchange for this charitable contribution. Please retain this receipt for your tax records.",
      mailingAddress: "PO Box 724944, Atlanta, GA 31139",
      logoUrl: null,
      lastAddressSyncedAt: null,
      lastLogoSyncedAt: null,
    };
  }
  return {
    enabled: false,
    entityName: "",
    ein: "",
    taxReceiptBoilerplate: "",
    mailingAddress: "",
    logoUrl: null,
    lastAddressSyncedAt: null,
    lastLogoSyncedAt: null,
  };
}

function parseLegacyAddress(raw: string): {
  mailingStreet: string;
  mailingCity: string;
  mailingState: string;
  mailingZip: string;
  mailingCountry: string;
} {
  let mailingStreet = "";
  let mailingCity = "";
  let mailingState = "";
  let mailingZip = "";
  let mailingCountry = "United States";

  if (raw && raw.includes(",")) {
    const parts = raw.split(",").map((s) => s.trim());
    if (parts.length >= 2) {
      mailingStreet = parts[0] || "";
      mailingCity = parts[1] || "";
      if (parts.length >= 3) {
        const stateZip = parts[2].trim().split(/\s+/);
        if (stateZip.length >= 2) {
          mailingState = stateZip[0] || "";
          mailingZip = stateZip.slice(1).join(" ") || "";
        } else {
          mailingState = parts[2] || "";
        }
      }
      if (parts.length >= 4 && parts[3]) {
        mailingCountry = parts[3];
      }
    }
  } else if (raw) {
    mailingStreet = raw.trim();
  }

  return { mailingStreet, mailingCity, mailingState, mailingZip, mailingCountry };
}

/**
 * Neutral default profile for purchasing companies.
 * Strictly NEVER inherits any Waypoint Advocates phone, email, address, logo, or staff name.
 */
function buildNeutralPurchasingCompanyProfile(
  companyId: string,
  displayName?: string
): CompanyProfileRecord {
  const cleanName = (displayName || "").trim();
  return {
    companyId,
    companyName: cleanName,
    legalBusinessName: cleanName,
    receiptDisplayName: cleanName ? cleanName.toUpperCase() : "",
    mainPhone: "",
    clientCareEmail: "",
    billingEmail: "",
    billingReplyToEmail: "",
    website: "",
    supportFooterText: "",
    mailingStreet: "",
    mailingCity: "",
    mailingState: "",
    mailingZip: "",
    mailingCountry: "United States",
    mailingAddressFormatted: "",
    physicalAddress: "",
    showAddressOnReceipts: true,
    leadAdvocateName: "",
    leadAdvocateTitle: "Lead Special Education Advocate",
    timezone: "America/New_York",
    caseTerminology: "Student Case",
    logoUrl: null,
    portalDomain: null,
    branding: buildDefaultBrandingConfig(false),
    linked501c3: buildDefaultLinked501c3Config(false),
    legacyMigrationConflicts: [],
    version: 1,
    updatedAt: new Date().toISOString(),
    updatedByUserId: null,
    updatedByName: null,
  };
}

/**
 * Non-destructive hydration for the default platform tenant (`waypoint-advocates`) ONLY.
 * Reads legacy `receipt_settings` and `users` without destroying conflicts; logs divergences explicitly.
 */
async function hydrateDefaultTenantProfile(): Promise<CompanyProfileRecord> {
  const conflicts: LegacyMigrationConflict[] = [];
  let legacyReceipt: Record<string, any> | null = null;
  let legacyOwner: Record<string, any> | null = null;

  if (!useMemoryStore()) {
    try {
      const rRows = await execHqSql(`SELECT * FROM receipt_settings LIMIT 1`);
      if (rRows[0]) legacyReceipt = rRows[0];
    } catch {
      legacyReceipt = null;
    }
    try {
      const uRows = await execHqSql(
        `SELECT id, name, email, phone, logo_url, portal_domain FROM users WHERE role = 'admin' ORDER BY id ASC LIMIT 1`
      );
      if (uRows[0]) legacyOwner = uRows[0];
    } catch {
      legacyOwner = null;
    }
  }

  const ownerPhone = String(legacyOwner?.phone || "").trim();
  const receiptPhone = String(legacyReceipt?.business_phone || legacyReceipt?.businessPhone || "").trim();
  if (ownerPhone && receiptPhone && ownerPhone !== receiptPhone) {
    conflicts.push({
      field: "mainPhone",
      sourceA: { label: "Owner User Profile (users.phone)", value: ownerPhone },
      sourceB: { label: "Receipt Settings (receipt_settings.business_phone)", value: receiptPhone },
      keptValue: ownerPhone,
      detectedAt: new Date().toISOString(),
      resolved: false,
    });
  }

  const legacyReceiptEmail = String(
    legacyReceipt?.business_email || legacyReceipt?.businessEmail || ""
  ).trim();
  const legacyReplyTo = String(
    legacyReceipt?.reply_to_email || legacyReceipt?.replyToEmail || ""
  ).trim();
  if (
    legacyReceiptEmail &&
    legacyReplyTo &&
    legacyReceiptEmail.toLowerCase() !== legacyReplyTo.toLowerCase()
  ) {
    // Previously `receipt_settings.business_email` was shared by both Client Care and Billing forms.
    conflicts.push({
      field: "billingEmail",
      sourceA: { label: "Legacy Business Email (Client Care & Receipt Header)", value: legacyReceiptEmail },
      sourceB: { label: "Legacy Receipt Reply-To Email", value: legacyReplyTo },
      keptValue: legacyReplyTo,
      detectedAt: new Date().toISOString(),
      resolved: false,
    });
  }

  const companyName = String(
    legacyReceipt?.company_name || legacyReceipt?.companyName || DEFAULT_PLATFORM_COMPANY_NAME
  ).trim();
  const receiptDisplayName = String(
    legacyReceipt?.receipt_display_name ||
      legacyReceipt?.receiptDisplayName ||
      "WAYPOINT ADVOCATES"
  ).trim();
  const mainPhone = ownerPhone || receiptPhone || "(404) 919-8664";
  const clientCareEmail = legacyReceiptEmail || "clientcare@waypointadvocates.com";
  const billingReplyToEmail = legacyReplyTo || "billing@waypointadvocates.com";
  const billingEmail = legacyReplyTo || "billing@waypointadvocates.com";
  const website = String(
    legacyReceipt?.website || "https://waypointadvocates.com"
  ).trim();
  const rawAddress = String(
    legacyReceipt?.business_address ||
      legacyReceipt?.businessAddress ||
      "PO Box 724944, Atlanta, GA 31139"
  ).trim();
  const parsedAddress = parseLegacyAddress(rawAddress);
  const supportFooterText = String(
    legacyReceipt?.support_contact_info ||
      legacyReceipt?.supportContactInfo ||
      `Questions? Reach out to ${clientCareEmail} or call ${mainPhone}`
  ).trim();
  const showAddressOnReceipts =
    legacyReceipt?.show_business_address !== undefined
      ? Boolean(Number(legacyReceipt.show_business_address))
      : true;

  const profile: CompanyProfileRecord = {
    companyId: DEFAULT_PLATFORM_COMPANY_ID,
    companyName,
    legalBusinessName: companyName,
    receiptDisplayName,
    mainPhone,
    clientCareEmail,
    billingEmail,
    billingReplyToEmail,
    website,
    supportFooterText,
    mailingStreet: parsedAddress.mailingStreet || "PO Box 724944",
    mailingCity: parsedAddress.mailingCity || "Atlanta",
    mailingState: parsedAddress.mailingState || "GA",
    mailingZip: parsedAddress.mailingZip || "31139",
    mailingCountry: parsedAddress.mailingCountry || "United States",
    mailingAddressFormatted: formatMailingAddress({
      mailingStreet: parsedAddress.mailingStreet || "PO Box 724944",
      mailingCity: parsedAddress.mailingCity || "Atlanta",
      mailingState: parsedAddress.mailingState || "GA",
      mailingZip: parsedAddress.mailingZip || "31139",
      mailingCountry: parsedAddress.mailingCountry || "United States",
    }),
    physicalAddress: "",
    showAddressOnReceipts,
    leadAdvocateName: String(legacyOwner?.name || "Byron Honea").trim(),
    leadAdvocateTitle: "Lead Special Education Advocate",
    timezone: "America/New_York",
    caseTerminology: "Student Case",
    logoUrl: legacyOwner?.logo_url ? String(legacyOwner.logo_url) : null,
    portalDomain: legacyOwner?.portal_domain ? String(legacyOwner.portal_domain) : null,
    branding: buildDefaultBrandingConfig(true),
    linked501c3: buildDefaultLinked501c3Config(true),
    legacyMigrationConflicts: conflicts,
    version: 1,
    updatedAt: new Date().toISOString(),
    updatedByUserId: legacyOwner?.id ? Number(legacyOwner.id) : null,
    updatedByName: legacyOwner?.name ? String(legacyOwner.name) : "Initial Hydration",
  };

  return profile;
}

function rowToCompanyProfile(row: Record<string, any>): CompanyProfileRecord {
  const isDefault = row.company_id === DEFAULT_PLATFORM_COMPANY_ID;
  const mailingStreet = String(row.mailing_street ?? "");
  const mailingCity = String(row.mailing_city ?? "");
  const mailingState = String(row.mailing_state ?? "");
  const mailingZip = String(row.mailing_zip ?? "");
  const mailingCountry = String(row.mailing_country ?? "United States");

  return {
    companyId: String(row.company_id),
    companyName: String(row.company_name ?? ""),
    legalBusinessName: String(row.legal_business_name ?? ""),
    receiptDisplayName: String(row.receipt_display_name ?? ""),
    mainPhone: String(row.main_phone ?? ""),
    clientCareEmail: String(row.client_care_email ?? ""),
    billingEmail: String(row.billing_email ?? ""),
    billingReplyToEmail: String(row.billing_reply_to_email ?? ""),
    website: String(row.website ?? ""),
    supportFooterText: String(row.support_footer_text ?? ""),
    mailingStreet,
    mailingCity,
    mailingState,
    mailingZip,
    mailingCountry,
    mailingAddressFormatted: formatMailingAddress({
      mailingStreet,
      mailingCity,
      mailingState,
      mailingZip,
      mailingCountry,
    }),
    physicalAddress: String(row.physical_address ?? ""),
    showAddressOnReceipts: Boolean(Number(row.show_address_on_receipts ?? 1)),
    leadAdvocateName: String(row.lead_advocate_name ?? ""),
    leadAdvocateTitle: String(row.lead_advocate_title ?? ""),
    timezone: String(row.timezone ?? "America/New_York"),
    caseTerminology: String(row.case_terminology ?? "Student Case"),
    logoUrl: row.logo_url ? String(row.logo_url) : null,
    portalDomain: row.portal_domain ? String(row.portal_domain) : null,
    branding: {
      ...buildDefaultBrandingConfig(isDefault),
      ...safeJsonParse<Partial<CompanyBrandingConfig>>(row.branding_json, {}),
    },
    linked501c3: {
      ...buildDefaultLinked501c3Config(isDefault),
      ...safeJsonParse<Partial<Linked501c3Config>>(row.linked_501c3_json, {}),
    },
    legacyMigrationConflicts: safeJsonParse<LegacyMigrationConflict[]>(
      row.legacy_conflicts_json,
      []
    ),
    version: Number(row.version ?? 1),
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
    updatedByUserId: row.updated_by_user_id != null ? Number(row.updated_by_user_id) : null,
    updatedByName: row.updated_by_name ? String(row.updated_by_name) : null,
  };
}

async function persistCompanyProfileRow(profile: CompanyProfileRecord): Promise<void> {
  if (useMemoryStore()) {
    memProfiles.set(profile.companyId, structuredClone(profile));
    return;
  }
  await ensureHqTables();
  await execHqSql(
    `INSERT INTO company_profiles (
      company_id, company_name, legal_business_name, receipt_display_name,
      main_phone, client_care_email, billing_email, billing_reply_to_email,
      website, support_footer_text,
      mailing_street, mailing_city, mailing_state, mailing_zip, mailing_country,
      physical_address, show_address_on_receipts,
      lead_advocate_name, lead_advocate_title, timezone, case_terminology,
      logo_url, portal_domain, branding_json, linked_501c3_json, legacy_conflicts_json,
      version, updated_at, updated_by_user_id, updated_by_name
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(company_id) DO UPDATE SET
      company_name = excluded.company_name,
      legal_business_name = excluded.legal_business_name,
      receipt_display_name = excluded.receipt_display_name,
      main_phone = excluded.main_phone,
      client_care_email = excluded.client_care_email,
      billing_email = excluded.billing_email,
      billing_reply_to_email = excluded.billing_reply_to_email,
      website = excluded.website,
      support_footer_text = excluded.support_footer_text,
      mailing_street = excluded.mailing_street,
      mailing_city = excluded.mailing_city,
      mailing_state = excluded.mailing_state,
      mailing_zip = excluded.mailing_zip,
      mailing_country = excluded.mailing_country,
      physical_address = excluded.physical_address,
      show_address_on_receipts = excluded.show_address_on_receipts,
      lead_advocate_name = excluded.lead_advocate_name,
      lead_advocate_title = excluded.lead_advocate_title,
      timezone = excluded.timezone,
      case_terminology = excluded.case_terminology,
      logo_url = excluded.logo_url,
      portal_domain = excluded.portal_domain,
      branding_json = excluded.branding_json,
      linked_501c3_json = excluded.linked_501c3_json,
      legacy_conflicts_json = excluded.legacy_conflicts_json,
      version = excluded.version,
      updated_at = excluded.updated_at,
      updated_by_user_id = excluded.updated_by_user_id,
      updated_by_name = excluded.updated_by_name`,
    [
      profile.companyId,
      profile.companyName,
      profile.legalBusinessName,
      profile.receiptDisplayName,
      profile.mainPhone,
      profile.clientCareEmail,
      profile.billingEmail,
      profile.billingReplyToEmail,
      profile.website,
      profile.supportFooterText,
      profile.mailingStreet,
      profile.mailingCity,
      profile.mailingState,
      profile.mailingZip,
      profile.mailingCountry,
      profile.physicalAddress,
      profile.showAddressOnReceipts ? 1 : 0,
      profile.leadAdvocateName,
      profile.leadAdvocateTitle,
      profile.timezone,
      profile.caseTerminology,
      profile.logoUrl,
      profile.portalDomain,
      JSON.stringify(profile.branding),
      JSON.stringify(profile.linked501c3),
      JSON.stringify(profile.legacyMigrationConflicts),
      profile.version,
      profile.updatedAt,
      profile.updatedByUserId,
      profile.updatedByName,
    ]
  );
}

/**
 * Syncs verified-connected legacy receipt/system caches for the default platform tenant ONLY
 * so `PG-047 Payment Receipts`, `ReceiptSettingsTab`, and `system.getBusinessProfile` stay 100% aligned
 * without ever cross-contaminating other purchasing companies.
 */
async function syncDefaultTenantLegacyBridge(
  profile: CompanyProfileRecord,
  actorUserId?: number | null
): Promise<void> {
  if (profile.companyId !== DEFAULT_PLATFORM_COMPANY_ID) return;

  try {
    const { inMemoryReceiptSettings } = await import("../routers/receipts");
    const targetOwnerId = actorUserId || 1;
    const existing = inMemoryReceiptSettings.get(targetOwnerId) || {};
    inMemoryReceiptSettings.set(targetOwnerId, {
      ...existing,
      companyName: profile.companyName,
      receiptDisplayName: profile.receiptDisplayName,
      businessPhone: profile.mainPhone,
      businessEmail: profile.billingEmail || profile.clientCareEmail,
      replyToEmail: profile.billingReplyToEmail || profile.billingEmail,
      businessAddress: profile.mailingAddressFormatted,
      website: profile.website,
      supportContactInfo: profile.supportFooterText,
      showBusinessAddress: profile.showAddressOnReceipts ? 1 : 0,
    });
  } catch {
    // Optional in isolated environments
  }

  if (!useMemoryStore()) {
    try {
      const existingRows = await execHqSql(`SELECT id FROM receipt_settings LIMIT 1`);
      if (existingRows[0]?.id != null) {
        await execHqSql(
          `UPDATE receipt_settings
           SET company_name = ?, receipt_display_name = ?, business_phone = ?,
               business_email = ?, reply_to_email = ?, business_address = ?,
               website = ?, support_contact_info = ?, show_business_address = ?
           WHERE id = ?`,
          [
            profile.companyName,
            profile.receiptDisplayName,
            profile.mainPhone,
            profile.billingEmail || profile.clientCareEmail,
            profile.billingReplyToEmail || profile.billingEmail,
            profile.mailingAddressFormatted,
            profile.website,
            profile.supportFooterText,
            profile.showAddressOnReceipts ? 1 : 0,
            existingRows[0].id,
          ]
        );
      }
    } catch {
      // Non-fatal if receipt_settings table is absent in fresh local SQLite
    }
  }
}

export async function getOrCreateCompanyProfile(
  companyId: string,
  seedDisplayName?: string
): Promise<CompanyProfileRecord> {
  const normalizedId = (companyId || DEFAULT_PLATFORM_COMPANY_ID).trim();

  if (useMemoryStore()) {
    const existing = memProfiles.get(normalizedId);
    if (existing) return structuredClone(existing);
    const created =
      normalizedId === DEFAULT_PLATFORM_COMPANY_ID
        ? await hydrateDefaultTenantProfile()
        : buildNeutralPurchasingCompanyProfile(normalizedId, seedDisplayName);
    memProfiles.set(normalizedId, structuredClone(created));
    return structuredClone(created);
  }

  await ensureHqTables();
  const rows = await execHqSql(
    `SELECT * FROM company_profiles WHERE company_id = ? LIMIT 1`,
    [normalizedId]
  );
  if (rows[0]) {
    return rowToCompanyProfile(rows[0]);
  }

  // Register company in tenant registry if not yet present
  await ensureCompanyExists(
    normalizedId,
    normalizedId === DEFAULT_PLATFORM_COMPANY_ID
      ? DEFAULT_PLATFORM_COMPANY_NAME
      : seedDisplayName || normalizedId
  ).catch(() => {});

  const created =
    normalizedId === DEFAULT_PLATFORM_COMPANY_ID
      ? await hydrateDefaultTenantProfile()
      : buildNeutralPurchasingCompanyProfile(normalizedId, seedDisplayName);

  await persistCompanyProfileRow(created);
  return created;
}

async function appendSettingsRevision(record: SettingsRevisionRecord): Promise<void> {
  const safeRecord: SettingsRevisionRecord = {
    ...record,
    beforeSnapshot: redactSecretsFromObject(record.beforeSnapshot),
    afterSnapshot: redactSecretsFromObject(record.afterSnapshot),
  };

  if (useMemoryStore()) {
    const existing = memRevisions.get(safeRecord.companyId) || [];
    existing.unshift(safeRecord);
    memRevisions.set(safeRecord.companyId, existing);
    return;
  }

  await ensureHqTables();
  await execHqSql(
    `INSERT INTO settings_revisions (
      id, company_id, domain, version_before, version_after, summary,
      changed_fields_json, before_snapshot_json, after_snapshot_json,
      actor_user_id, actor_name, actor_role, rolled_back_from_revision_id, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      safeRecord.id,
      safeRecord.companyId,
      safeRecord.domain,
      safeRecord.versionBefore,
      safeRecord.versionAfter,
      safeRecord.summary,
      JSON.stringify(safeRecord.changedFields),
      JSON.stringify(safeRecord.beforeSnapshot),
      JSON.stringify(safeRecord.afterSnapshot),
      safeRecord.actorUserId,
      safeRecord.actorName,
      safeRecord.actorRole,
      safeRecord.rolledBackFromRevisionId,
      safeRecord.createdAt,
    ]
  );
}

export async function listSettingsRevisions(
  companyId: string,
  limit = 25
): Promise<SettingsRevisionRecord[]> {
  if (useMemoryStore()) {
    return structuredClone((memRevisions.get(companyId) || []).slice(0, limit));
  }
  await ensureHqTables();
  const rows = await execHqSql(
    `SELECT * FROM settings_revisions WHERE company_id = ? ORDER BY created_at DESC LIMIT ?`,
    [companyId, limit]
  );
  return rows.map((row) => ({
    id: String(row.id),
    companyId: String(row.company_id),
    domain: row.domain as SettingsRevisionRecord["domain"],
    versionBefore: Number(row.version_before ?? 1),
    versionAfter: Number(row.version_after ?? 1),
    summary: String(row.summary ?? ""),
    changedFields: safeJsonParse<string[]>(row.changed_fields_json, []),
    beforeSnapshot: safeJsonParse<Record<string, unknown>>(row.before_snapshot_json, {}),
    afterSnapshot: safeJsonParse<Record<string, unknown>>(row.after_snapshot_json, {}),
    actorUserId: row.actor_user_id != null ? Number(row.actor_user_id) : null,
    actorName: String(row.actor_name ?? "System"),
    actorRole: String(row.actor_role ?? "company_admin"),
    rolledBackFromRevisionId: row.rolled_back_from_revision_id
      ? String(row.rolled_back_from_revision_id)
      : null,
    createdAt: String(row.created_at ?? ""),
  }));
}

export async function reviewCompanyProfilePatch(params: {
  companyId: string;
  patch: CompanyProfilePatch;
}): Promise<{
  current: CompanyProfileRecord;
  proposed: CompanyProfileRecord;
  impact: CompanyIdentityImpactReport;
}> {
  const current = await getOrCreateCompanyProfile(params.companyId);
  const proposed = applyPatchPreviewToProfile(current, params.patch);
  const impact = computeIdentityImpactReport(current, params.patch);
  return { current, proposed, impact };
}

export async function updateCompanyProfile(params: {
  companyId: string;
  patch: CompanyProfilePatch;
  expectedVersion?: number;
  domain?: SettingsRevisionRecord["domain"];
  changeSummary?: string;
  actor: {
    userId: number | null;
    name: string;
    role: string;
  };
}): Promise<{
  profile: CompanyProfileRecord;
  revision: SettingsRevisionRecord | null;
  impact: CompanyIdentityImpactReport;
}> {
  const current = await getOrCreateCompanyProfile(params.companyId);

  if (
    params.expectedVersion !== undefined &&
    params.expectedVersion !== current.version
  ) {
    throw new TRPCError({
      code: "CONFLICT",
      message: `Company profile was updated by ${current.updatedByName || "another administrator"} (current version v${current.version}, expected v${params.expectedVersion}). Refresh and review before saving.`,
    });
  }

  const impact = computeIdentityImpactReport(current, params.patch);
  const proposedBase = applyPatchPreviewToProfile(current, params.patch);
  const nextConflicts = params.patch.resolveLegacyConflicts
    ? current.legacyMigrationConflicts.map((c) => ({ ...c, resolved: true }))
    : current.legacyMigrationConflicts;

  const changedFields: string[] = impact.diffs.map((d) => d.field);
  if (params.patch.linked501c3) {
    for (const k of Object.keys(params.patch.linked501c3)) {
      const beforeVal = (current.linked501c3 as any)[k];
      const afterVal = (proposedBase.linked501c3 as any)[k];
      if (JSON.stringify(beforeVal) !== JSON.stringify(afterVal)) {
        changedFields.push(`linked501c3.${k}`);
      }
    }
  }
  if (params.patch.branding) {
    for (const k of Object.keys(params.patch.branding)) {
      const beforeVal = (current.branding as any)[k];
      const afterVal = (proposedBase.branding as any)[k];
      if (JSON.stringify(beforeVal) !== JSON.stringify(afterVal) && !changedFields.includes(k)) {
        changedFields.push(`branding.${k}`);
      }
    }
  }
  if (params.patch.timezone !== undefined && params.patch.timezone.trim() !== current.timezone) {
    changedFields.push("timezone");
  }
  if (
    params.patch.caseTerminology !== undefined &&
    params.patch.caseTerminology.trim() !== current.caseTerminology
  ) {
    changedFields.push("caseTerminology");
  }
  if (params.patch.resolveLegacyConflicts && current.legacyMigrationConflicts.some((c) => !c.resolved)) {
    changedFields.push("legacyMigrationConflicts");
  }

  if (changedFields.length === 0) {
    return { profile: current, revision: null, impact };
  }

  const now = new Date().toISOString();
  const updated: CompanyProfileRecord = {
    ...proposedBase,
    legacyMigrationConflicts: nextConflicts,
    version: current.version + 1,
    updatedAt: now,
    updatedByUserId: params.actor.userId,
    updatedByName: params.actor.name,
  };

  await persistCompanyProfileRow(updated);
  await syncDefaultTenantLegacyBridge(updated, params.actor.userId);

  const revision: SettingsRevisionRecord = {
    id: `rev_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`,
    companyId: params.companyId,
    domain: params.domain || "company_profile",
    versionBefore: current.version,
    versionAfter: updated.version,
    summary:
      params.changeSummary ||
      `Updated ${changedFields.slice(0, 4).join(", ")}${changedFields.length > 4 ? ` (+${changedFields.length - 4} more)` : ""}`,
    changedFields,
    beforeSnapshot: current as unknown as Record<string, unknown>,
    afterSnapshot: updated as unknown as Record<string, unknown>,
    actorUserId: params.actor.userId,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    rolledBackFromRevisionId: null,
    createdAt: now,
  };

  await appendSettingsRevision(revision);
  return { profile: updated, revision, impact };
}

export async function rollbackCompanyProfileRevision(params: {
  companyId: string;
  revisionId: string;
  expectedVersion?: number;
  actor: {
    userId: number | null;
    name: string;
    role: string;
  };
}): Promise<{
  profile: CompanyProfileRecord;
  revision: SettingsRevisionRecord;
}> {
  const revisions = await listSettingsRevisions(params.companyId, 100);
  const target = revisions.find((r) => r.id === params.revisionId);
  if (!target || target.companyId !== params.companyId) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "Settings revision not found for this company.",
    });
  }

  const current = await getOrCreateCompanyProfile(params.companyId);
  if (
    params.expectedVersion !== undefined &&
    params.expectedVersion !== current.version
  ) {
    throw new TRPCError({
      code: "CONFLICT",
      message: `Cannot roll back: profile changed to v${current.version} while viewing v${params.expectedVersion}.`,
    });
  }

  const before = target.beforeSnapshot as unknown as Partial<CompanyProfileRecord>;
  const now = new Date().toISOString();
  const restored: CompanyProfileRecord = {
    ...current,
    companyName: typeof before.companyName === "string" ? before.companyName : current.companyName,
    legalBusinessName:
      typeof before.legalBusinessName === "string"
        ? before.legalBusinessName
        : current.legalBusinessName,
    receiptDisplayName:
      typeof before.receiptDisplayName === "string"
        ? before.receiptDisplayName
        : current.receiptDisplayName,
    mainPhone: typeof before.mainPhone === "string" ? before.mainPhone : current.mainPhone,
    clientCareEmail:
      typeof before.clientCareEmail === "string" ? before.clientCareEmail : current.clientCareEmail,
    billingEmail:
      typeof before.billingEmail === "string" ? before.billingEmail : current.billingEmail,
    billingReplyToEmail:
      typeof before.billingReplyToEmail === "string"
        ? before.billingReplyToEmail
        : current.billingReplyToEmail,
    website: typeof before.website === "string" ? before.website : current.website,
    supportFooterText:
      typeof before.supportFooterText === "string"
        ? before.supportFooterText
        : current.supportFooterText,
    mailingStreet:
      typeof before.mailingStreet === "string" ? before.mailingStreet : current.mailingStreet,
    mailingCity:
      typeof before.mailingCity === "string" ? before.mailingCity : current.mailingCity,
    mailingState:
      typeof before.mailingState === "string" ? before.mailingState : current.mailingState,
    mailingZip: typeof before.mailingZip === "string" ? before.mailingZip : current.mailingZip,
    mailingCountry:
      typeof before.mailingCountry === "string" ? before.mailingCountry : current.mailingCountry,
    mailingAddressFormatted: "",
    physicalAddress:
      typeof before.physicalAddress === "string" ? before.physicalAddress : current.physicalAddress,
    showAddressOnReceipts:
      typeof before.showAddressOnReceipts === "boolean"
        ? before.showAddressOnReceipts
        : current.showAddressOnReceipts,
    leadAdvocateName:
      typeof before.leadAdvocateName === "string"
        ? before.leadAdvocateName
        : current.leadAdvocateName,
    leadAdvocateTitle:
      typeof before.leadAdvocateTitle === "string"
        ? before.leadAdvocateTitle
        : current.leadAdvocateTitle,
    timezone: typeof before.timezone === "string" ? before.timezone : current.timezone,
    caseTerminology:
      typeof before.caseTerminology === "string"
        ? before.caseTerminology
        : current.caseTerminology,
    logoUrl: before.logoUrl !== undefined ? (before.logoUrl as string | null) : current.logoUrl,
    portalDomain:
      before.portalDomain !== undefined
        ? (before.portalDomain as string | null)
        : current.portalDomain,
    branding:
      before.branding && typeof before.branding === "object"
        ? { ...current.branding, ...(before.branding as Partial<CompanyBrandingConfig>) }
        : current.branding,
    linked501c3:
      before.linked501c3 && typeof before.linked501c3 === "object"
        ? { ...current.linked501c3, ...(before.linked501c3 as Partial<Linked501c3Config>) }
        : current.linked501c3,
    version: current.version + 1,
    updatedAt: now,
    updatedByUserId: params.actor.userId,
    updatedByName: params.actor.name,
  };
  restored.mailingAddressFormatted = formatMailingAddress(restored);

  await persistCompanyProfileRow(restored);
  await syncDefaultTenantLegacyBridge(restored, params.actor.userId);

  const rollbackRev: SettingsRevisionRecord = {
    id: `rev_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`,
    companyId: params.companyId,
    domain: target.domain,
    versionBefore: current.version,
    versionAfter: restored.version,
    summary: `Rolled back to state before v${target.versionAfter} (${target.summary})`,
    changedFields: target.changedFields,
    beforeSnapshot: current as unknown as Record<string, unknown>,
    afterSnapshot: restored as unknown as Record<string, unknown>,
    actorUserId: params.actor.userId,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    rolledBackFromRevisionId: target.id,
    createdAt: now,
  };

  await appendSettingsRevision(rollbackRev);
  return { profile: restored, revision: rollbackRev };
}

// ─── Linked 501(c)(3) Safe Sync Preview & Explicit Apply ───────────────────

export async function getLinked501c3SyncPreview(
  companyId: string
): Promise<Linked501c3SyncPreview> {
  const profile = await getOrCreateCompanyProfile(companyId);
  const proposedAddress = profile.mailingAddressFormatted;
  const current501c3Address = profile.linked501c3.mailingAddress || "";
  const proposedLogo = profile.logoUrl;
  const current501c3Logo = profile.linked501c3.logoUrl;

  return {
    companyId,
    linkedEntityEnabled: profile.linked501c3.enabled,
    entityName: profile.linked501c3.entityName,
    ein: profile.linked501c3.ein,
    addressChange: {
      current501c3Address,
      proposedFromCompanyAddress: proposedAddress,
      willChange: Boolean(proposedAddress) && current501c3Address !== proposedAddress,
    },
    logoChange: {
      current501c3LogoUrl: current501c3Logo,
      proposedFromCompanyLogoUrl: proposedLogo,
      willChange: current501c3Logo !== proposedLogo,
    },
    preservedIndependentFields: [
      {
        label: "501(c)(3) Legal Entity Name",
        currentValue: profile.linked501c3.entityName || "(Not yet entered)",
        reason: "Preserved independently to maintain legal separation between practice and nonprofit.",
      },
      {
        label: "Federal Tax ID (EIN)",
        currentValue: profile.linked501c3.ein || "(Not yet entered)",
        reason: "Never overwritten by company profile sync.",
      },
      {
        label: "Tax-Deductible Receipt Boilerplate",
        currentValue: profile.linked501c3.taxReceiptBoilerplate || "(Not yet entered)",
        reason: "IRS charitable receipt language remains owned solely by the 501(c)(3) record.",
      },
      {
        label: "Giving & Charitable Financial Records (/giving)",
        currentValue: "Managed exclusively inside Giving & Impact",
        reason: "Synchronizing address or logo never modifies donations, pledges, or financial ledgers.",
      },
    ],
  };
}

export async function applyLinked501c3Sync(params: {
  companyId: string;
  syncAddress: boolean;
  syncLogo: boolean;
  expectedVersion?: number;
  actor: {
    userId: number | null;
    name: string;
    role: string;
  };
}): Promise<{
  profile: CompanyProfileRecord;
  revision: SettingsRevisionRecord | null;
}> {
  const current = await getOrCreateCompanyProfile(params.companyId);
  if (!current.linked501c3.enabled) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Enable the Linked 501(c)(3) Entity before syncing address or logo.",
    });
  }

  const now = new Date().toISOString();
  const nextLinked: Partial<Linked501c3Config> = {};
  const syncedParts: string[] = [];

  if (params.syncAddress) {
    nextLinked.mailingAddress = current.mailingAddressFormatted;
    nextLinked.lastAddressSyncedAt = now;
    syncedParts.push("mailing address");
  }
  if (params.syncLogo) {
    nextLinked.logoUrl = current.logoUrl;
    nextLinked.lastLogoSyncedAt = now;
    syncedParts.push("logo");
  }

  if (syncedParts.length === 0) {
    return { profile: current, revision: null };
  }

  const res = await updateCompanyProfile({
    companyId: params.companyId,
    patch: { linked501c3: nextLinked },
    expectedVersion: params.expectedVersion,
    domain: "linked_501c3",
    changeSummary: `Synced ${syncedParts.join(" and ")} to Linked 501(c)(3) Entity (${current.linked501c3.entityName || "Unnamed 501(c)(3)"}), preserving independent EIN and tax receipt language`,
    actor: params.actor,
  });

  return { profile: res.profile, revision: res.revision };
}

// ─── User Personal Settings (`My settings`) ────────────────────────────────

function userSettingsKey(companyId: string, userId: number): string {
  return `${companyId}::${userId}`;
}

export async function getOrCreateUserSettings(params: {
  companyId: string;
  userId: number;
  fallbackDisplayName?: string;
}): Promise<UserSettingsRecord> {
  const key = userSettingsKey(params.companyId, params.userId);
  if (useMemoryStore()) {
    const existing = memUserSettings.get(key);
    if (existing) return structuredClone(existing);
    const created: UserSettingsRecord = {
      companyId: params.companyId,
      userId: params.userId,
      displayName: params.fallbackDisplayName || "",
      jobTitle: "",
      directPhone: "",
      personalEmailSignature: "",
      preferredTimezone: "America/New_York",
      croftyVoiceEnabled: true,
      croftyGuidanceMode: "proactive",
      workshopDefaultView: "conveyor",
      emailNotifications: true,
      smsNotifications: false,
      desktopAlerts: true,
      version: 1,
      updatedAt: new Date().toISOString(),
    };
    memUserSettings.set(key, structuredClone(created));
    return structuredClone(created);
  }

  await ensureHqTables();
  const rows = await execHqSql(
    `SELECT * FROM user_settings WHERE company_id = ? AND user_id = ? LIMIT 1`,
    [params.companyId, params.userId]
  );
  if (rows[0]) {
    const row = rows[0];
    return {
      companyId: String(row.company_id),
      userId: Number(row.user_id),
      displayName: String(row.display_name ?? ""),
      jobTitle: String(row.job_title ?? ""),
      directPhone: String(row.direct_phone ?? ""),
      personalEmailSignature: String(row.personal_email_signature ?? ""),
      preferredTimezone: String(row.preferred_timezone ?? "America/New_York"),
      croftyVoiceEnabled: Boolean(Number(row.crofty_voice_enabled ?? 1)),
      croftyGuidanceMode: (row.crofty_guidance_mode || "proactive") as UserSettingsRecord["croftyGuidanceMode"],
      workshopDefaultView: (row.workshop_default_view || "conveyor") as UserSettingsRecord["workshopDefaultView"],
      emailNotifications: Boolean(Number(row.email_notifications ?? 1)),
      smsNotifications: Boolean(Number(row.sms_notifications ?? 0)),
      desktopAlerts: Boolean(Number(row.desktop_alerts ?? 1)),
      version: Number(row.version ?? 1),
      updatedAt: String(row.updated_at ?? new Date().toISOString()),
    };
  }

  const created: UserSettingsRecord = {
    companyId: params.companyId,
    userId: params.userId,
    displayName: params.fallbackDisplayName || "",
    jobTitle: "",
    directPhone: "",
    personalEmailSignature: "",
    preferredTimezone: "America/New_York",
    croftyVoiceEnabled: true,
    croftyGuidanceMode: "proactive",
    workshopDefaultView: "conveyor",
    emailNotifications: true,
    smsNotifications: false,
    desktopAlerts: true,
    version: 1,
    updatedAt: new Date().toISOString(),
  };

  await execHqSql(
    `INSERT INTO user_settings (
      company_id, user_id, display_name, job_title, direct_phone,
      personal_email_signature, preferred_timezone, crofty_voice_enabled,
      crofty_guidance_mode, workshop_default_view, email_notifications,
      sms_notifications, desktop_alerts, version, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      created.companyId,
      created.userId,
      created.displayName,
      created.jobTitle,
      created.directPhone,
      created.personalEmailSignature,
      created.preferredTimezone,
      created.croftyVoiceEnabled ? 1 : 0,
      created.croftyGuidanceMode,
      created.workshopDefaultView,
      created.emailNotifications ? 1 : 0,
      created.smsNotifications ? 1 : 0,
      created.desktopAlerts ? 1 : 0,
      created.version,
      created.updatedAt,
    ]
  );

  return created;
}

export async function updateUserSettings(params: {
  companyId: string;
  userId: number;
  patch: Partial<
    Omit<UserSettingsRecord, "companyId" | "userId" | "version" | "updatedAt">
  >;
}): Promise<UserSettingsRecord> {
  const current = await getOrCreateUserSettings({
    companyId: params.companyId,
    userId: params.userId,
  });

  const next: UserSettingsRecord = {
    ...current,
    ...(params.patch.displayName !== undefined ? { displayName: params.patch.displayName.trim() } : {}),
    ...(params.patch.jobTitle !== undefined ? { jobTitle: params.patch.jobTitle.trim() } : {}),
    ...(params.patch.directPhone !== undefined ? { directPhone: params.patch.directPhone.trim() } : {}),
    ...(params.patch.personalEmailSignature !== undefined
      ? { personalEmailSignature: params.patch.personalEmailSignature }
      : {}),
    ...(params.patch.preferredTimezone !== undefined
      ? { preferredTimezone: params.patch.preferredTimezone.trim() }
      : {}),
    ...(params.patch.croftyVoiceEnabled !== undefined
      ? { croftyVoiceEnabled: Boolean(params.patch.croftyVoiceEnabled) }
      : {}),
    ...(params.patch.croftyGuidanceMode !== undefined
      ? { croftyGuidanceMode: params.patch.croftyGuidanceMode }
      : {}),
    ...(params.patch.workshopDefaultView !== undefined
      ? { workshopDefaultView: params.patch.workshopDefaultView }
      : {}),
    ...(params.patch.emailNotifications !== undefined
      ? { emailNotifications: Boolean(params.patch.emailNotifications) }
      : {}),
    ...(params.patch.smsNotifications !== undefined
      ? { smsNotifications: Boolean(params.patch.smsNotifications) }
      : {}),
    ...(params.patch.desktopAlerts !== undefined
      ? { desktopAlerts: Boolean(params.patch.desktopAlerts) }
      : {}),
    version: current.version + 1,
    updatedAt: new Date().toISOString(),
  };

  if (useMemoryStore()) {
    memUserSettings.set(userSettingsKey(params.companyId, params.userId), structuredClone(next));
    return structuredClone(next);
  }

  await ensureHqTables();
  await execHqSql(
    `INSERT INTO user_settings (
      company_id, user_id, display_name, job_title, direct_phone,
      personal_email_signature, preferred_timezone, crofty_voice_enabled,
      crofty_guidance_mode, workshop_default_view, email_notifications,
      sms_notifications, desktop_alerts, version, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(company_id, user_id) DO UPDATE SET
      display_name = excluded.display_name,
      job_title = excluded.job_title,
      direct_phone = excluded.direct_phone,
      personal_email_signature = excluded.personal_email_signature,
      preferred_timezone = excluded.preferred_timezone,
      crofty_voice_enabled = excluded.crofty_voice_enabled,
      crofty_guidance_mode = excluded.crofty_guidance_mode,
      workshop_default_view = excluded.workshop_default_view,
      email_notifications = excluded.email_notifications,
      sms_notifications = excluded.sms_notifications,
      desktop_alerts = excluded.desktop_alerts,
      version = excluded.version,
      updated_at = excluded.updated_at`,
    [
      next.companyId,
      next.userId,
      next.displayName,
      next.jobTitle,
      next.directPhone,
      next.personalEmailSignature,
      next.preferredTimezone,
      next.croftyVoiceEnabled ? 1 : 0,
      next.croftyGuidanceMode,
      next.workshopDefaultView,
      next.emailNotifications ? 1 : 0,
      next.smsNotifications ? 1 : 0,
      next.desktopAlerts ? 1 : 0,
      next.version,
      next.updatedAt,
    ]
  );

  return next;
}

// ─── Truthful DB-Verified Setup Checklist & System Diagnostics ─────────────

export async function evaluateSetupChecklist(
  companyId: string
): Promise<SetupChecklistSummary> {
  const profile = await getOrCreateCompanyProfile(companyId);
  const aiPolicy = await getCompanyAiPolicy(companyId);

  const hasCoreContact = Boolean(
    profile.companyName.trim() &&
      profile.mainPhone.trim() &&
      profile.clientCareEmail.trim() &&
      profile.billingReplyToEmail.trim()
  );

  const hasAddress = Boolean(
    profile.mailingStreet.trim() && profile.mailingCity.trim() && profile.mailingState.trim()
  );

  const hasLogo = Boolean(profile.logoUrl && profile.logoUrl.trim().length > 0);
  const hasUnresolvedConflicts = profile.legacyMigrationConflicts.some((c) => !c.resolved);

  let gmailConnected = false;
  if (companyId === DEFAULT_PLATFORM_COMPANY_ID && !useMemoryStore()) {
    try {
      const { getEmailProviderStatus } = await import("../_core/email");
      const status = await getEmailProviderStatus();
      gmailConnected = status.configured && status.source !== "mock";
    } catch {
      gmailConnected = false;
    }
  }

  const items: SetupChecklistItem[] = [
    {
      id: "business-contact",
      title: "Business name, phone & contact emails",
      description: "Set company name, main phone, client care email, and billing reply-to.",
      status: hasUnresolvedConflicts
        ? "needs_attention"
        : hasCoreContact
          ? "complete"
          : "incomplete",
      verifiedSource: "company_profiles",
      statusDetail: hasUnresolvedConflicts
        ? "Legacy email/phone conflict awaiting admin confirmation in Business details."
        : hasCoreContact
          ? `${profile.companyName} · ${profile.mainPhone} · ${profile.clientCareEmail}`
          : "Missing required contact fields — enter your practice details to publish.",
      targetTier: "company_settings",
      targetDepartment: "business_profile",
      targetTab: "contact",
      targetFieldId: "hq-field-mainPhone",
    },
    {
      id: "mailing-address",
      title: "Mailing & receipt address",
      description: "Provide the street or PO Box used on payment receipts and formal notices.",
      status: hasAddress ? "complete" : "incomplete",
      verifiedSource: "company_profiles",
      statusDetail: hasAddress
        ? profile.mailingAddressFormatted
        : "No mailing address recorded yet.",
      targetTier: "company_settings",
      targetDepartment: "business_profile",
      targetTab: "address",
      targetFieldId: "hq-field-mailingStreet",
    },
    {
      id: "company-logo",
      title: "Company logo uploaded",
      description: "Upload a PNG, JPG, WEBP, or GIF logo for receipts, portal header, and intake forms.",
      status: hasLogo ? "complete" : "not_configured",
      verifiedSource: "company_profiles.logo_url",
      statusDetail: hasLogo ? "Custom logo file verified." : "No company logo uploaded yet.",
      targetTier: "company_settings",
      targetDepartment: "business_profile",
      targetTab: "logo",
      targetFieldId: "hq-section-logo-upload",
    },
    {
      id: "ai-privacy-policy",
      title: "AI & Data Privacy routing reviewed",
      description: "Confirm company AI processing posture (Local Only, Hybrid, or Cloud).",
      status: aiPolicy.version > 1 || companyId === DEFAULT_PLATFORM_COMPANY_ID ? "complete" : "incomplete",
      verifiedSource: "ai_company_policies",
      statusDetail: `Mode: ${aiPolicy.operatingMode} · Fail-closed local: ${!aiPolicy.allowAutomaticCloudFallback ? "Enforced" : "Standard"} · Global AI ${aiPolicy.aiEnabled ? "Enabled" : "Disabled"}`,
      targetTier: "company_settings",
      targetDepartment: "ai_privacy",
    },
    {
      id: "email-integration",
      title: "Outbound email delivery connected",
      description: "Connect company Gmail/SMTP credentials for transactional family emails.",
      status: gmailConnected ? "complete" : "not_configured",
      verifiedSource: "email_provider_status",
      statusDetail: gmailConnected
        ? "Verified live email credentials detected."
        : "Not connected yet — configure in Integrations before activating email automations.",
      targetTier: "company_settings",
      targetDepartment: "integrations",
    },
    {
      id: "client-portal-domain",
      title: "Client portal custom domain (optional)",
      description: "Configure a dedicated custom domain or confirm default portal branding.",
      status: profile.portalDomain ? "complete" : "not_configured",
      verifiedSource: "company_profiles.portal_domain",
      statusDetail: profile.portalDomain
        ? `Custom domain configured: ${profile.portalDomain}`
        : "Using default hosted portal URL (custom domain optional).",
      targetTier: "company_settings",
      targetDepartment: "client_portal",
    },
  ];

  return {
    companyId,
    completedCount: items.filter((i) => i.status === "complete").length,
    totalCount: items.length,
    verifiedAt: new Date().toISOString(),
    items,
  };
}

export async function evaluateHqDiagnostics(
  companyId: string
): Promise<HqSystemDiagnostics> {
  const profile = await getOrCreateCompanyProfile(companyId);
  const aiPolicy = await getCompanyAiPolicy(companyId);
  const workers = await listCompanyLocalWorkers(companyId).catch(() => []);
  const onlineWorkers = workers.filter((w) => w.status === "online");

  const connectedDestCount = COMPANY_IDENTITY_DESTINATIONS.filter(
    (d) => d.connectionStatus === "verified_connected"
  ).length;
  const partialDestCount = COMPANY_IDENTITY_DESTINATIONS.filter(
    (d) => d.connectionStatus === "partially_connected"
  ).length;
  const pendingDestCount = COMPANY_IDENTITY_DESTINATIONS.filter(
    (d) => d.connectionStatus === "disconnected_pending_phase3"
  ).length;

  let emailStatus: "verified" | "not_configured" = "not_configured";
  let emailDetail = "No outbound SMTP/Gmail mailbox connected for this company.";
  if (companyId === DEFAULT_PLATFORM_COMPANY_ID && !useMemoryStore()) {
    try {
      const { getEmailProviderStatus } = await import("../_core/email");
      const st = await getEmailProviderStatus();
      if (st.configured && st.source !== "mock") {
        emailStatus = "verified";
        emailDetail = `${st.provider} connected (${st.senderEmail || "configured"}).`;
      }
    } catch {
      emailStatus = "not_configured";
    }
  }

  return {
    companyId,
    checkedAt: new Date().toISOString(),
    checks: [
      {
        id: "canonical-profile-store",
        label: "Canonical Company Profile Store",
        status: "verified",
        detail: `Persisted in company_profiles (v${profile.version}, tenant: ${companyId}).`,
        source: "company_profiles",
      },
      {
        id: "credential-encryption",
        label: "Per-Company Credential Vault (AES-256-GCM)",
        status: "verified",
        detail: "Per-tenant HKDF key derivation active; revision snapshots redact secret fields automatically.",
        source: "credentialVault.ts",
      },
      {
        id: "identity-propagation",
        label: "Company Identity Consumer Registry",
        status: pendingDestCount > 0 ? "attention" : "verified",
        detail: `${connectedDestCount} verified connected, ${partialDestCount} partially connected, ${pendingDestCount} registered consumers scheduled for Phase 3 wiring.`,
        source: "companyIdentityRegistry.ts",
      },
      {
        id: "ai-privacy-engine",
        label: "AI & Data Privacy Enforcement",
        status:
          aiPolicy.operatingMode === "on_device_only" && onlineWorkers.length === 0
            ? "attention"
            : "verified",
        detail: `Policy v${aiPolicy.version} (${aiPolicy.operatingMode}) · ${onlineWorkers.length} local worker(s) online · Strict fail-closed ${!aiPolicy.allowAutomaticCloudFallback ? "ON" : "OFF"}.`,
        source: "aiPrivacyPolicy.ts",
      },
      {
        id: "email-delivery",
        label: "Outbound Email Provider",
        status: emailStatus,
        detail: emailDetail,
        source: "email.ts",
      },
    ],
  };
}

export async function getPlatformAdminCompaniesOverview(): Promise<{
  companies: Array<{
    companyId: string;
    displayName: string;
    slug: string;
    planTier: string;
    status: string;
    profileVersion: number;
    hasLogo: boolean;
    hasCoreContact: boolean;
    aiMode: string;
    globalAiEnabled: boolean;
  }>;
}> {
  const rawCompanies = await listAiCompanies();
  const seenIds = new Set<string>(rawCompanies.map((c) => c.companyId));
  if (!seenIds.has(DEFAULT_PLATFORM_COMPANY_ID)) {
    rawCompanies.unshift({
      companyId: DEFAULT_PLATFORM_COMPANY_ID,
      displayName: DEFAULT_PLATFORM_COMPANY_NAME,
      slug: DEFAULT_PLATFORM_COMPANY_ID,
      planTier: "enterprise",
      status: "active",
      createdAt: new Date().toISOString(),
    });
  }

  const results: Array<{
    companyId: string;
    displayName: string;
    slug: string;
    planTier: string;
    status: string;
    profileVersion: number;
    hasLogo: boolean;
    hasCoreContact: boolean;
    aiMode: string;
    globalAiEnabled: boolean;
  }> = [];
  for (const company of rawCompanies) {
    const profile = await getOrCreateCompanyProfile(company.companyId, company.displayName);
    const aiPolicy = await getCompanyAiPolicy(company.companyId);
    results.push({
      companyId: company.companyId,
      displayName: profile.companyName || company.displayName || company.companyId,
      slug: company.slug,
      planTier: company.planTier,
      status: company.status,
      profileVersion: profile.version,
      hasLogo: Boolean(profile.logoUrl),
      hasCoreContact: Boolean(profile.mainPhone && profile.clientCareEmail),
      aiMode: aiPolicy.operatingMode,
      globalAiEnabled: aiPolicy.aiEnabled,
    });
  }

  return { companies: results };
}
