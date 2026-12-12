export type HqTierId = "my_settings" | "company_settings" | "platform_admin";

export type HqCompanyDepartmentId =
  | "business_profile"
  | "team_access"
  | "scheduling"
  | "payments_receipts"
  | "client_portal"
  | "branding"
  | "integrations"
  | "ai_privacy"
  | "automations"
  | "advanced_tools";

export type HqMySettingsSectionId =
  | "profile_account"
  | "security_lock"
  | "availability"
  | "crofty_workshop"
  | "notifications";

export type HqPlatformAdminSectionId =
  | "tenant_organizations"
  | "platform_ai_defaults"
  | "design_tokens"
  | "archived_workspaces";

export type BusinessProfileTabId =
  | "contact"
  | "address"
  | "business_details"
  | "logo";

export type CompanyIdentityFieldKey =
  | "companyName"
  | "legalBusinessName"
  | "receiptDisplayName"
  | "mainPhone"
  | "clientCareEmail"
  | "billingEmail"
  | "billingReplyToEmail"
  | "website"
  | "supportFooterText"
  | "mailingStreet"
  | "mailingCity"
  | "mailingState"
  | "mailingZip"
  | "mailingCountry"
  | "physicalAddress"
  | "showAddressOnReceipts"
  | "logoUrl"
  | "portalDomain"
  | "leadAdvocateName"
  | "leadAdvocateTitle"
  | "primaryAccentHex"
  | "secondaryAccentHex"
  | "portalHeadline";

export interface LegacyMigrationConflict {
  field: string;
  sourceA: { label: string; value: string };
  sourceB: { label: string; value: string };
  keptValue: string;
  detectedAt: string;
  resolved: boolean;
}

export interface Linked501c3Config {
  enabled: boolean;
  entityName: string;
  ein: string;
  taxReceiptBoilerplate: string;
  mailingAddress: string;
  logoUrl: string | null;
  lastAddressSyncedAt: string | null;
  lastLogoSyncedAt: string | null;
}

export interface CompanyBrandingConfig {
  primaryAccentHex: string;
  secondaryAccentHex: string;
  portalHeadline: string;
  portalSubheadline: string;
  emailFooterTagline: string;
  receiptHeaderAccentHex: string;
  /** Extensible JSON hook for future white-label tiers without rewriting core Admiralty theme */
  themeExtensionJson: Record<string, string | boolean | number | null>;
}

export interface CompanyProfileRecord {
  companyId: string;
  companyName: string;
  legalBusinessName: string;
  receiptDisplayName: string;
  mainPhone: string;
  clientCareEmail: string;
  billingEmail: string;
  billingReplyToEmail: string;
  website: string;
  supportFooterText: string;
  mailingStreet: string;
  mailingCity: string;
  mailingState: string;
  mailingZip: string;
  mailingCountry: string;
  mailingAddressFormatted: string;
  physicalAddress: string;
  showAddressOnReceipts: boolean;
  leadAdvocateName: string;
  leadAdvocateTitle: string;
  timezone: string;
  caseTerminology: string;
  logoUrl: string | null;
  portalDomain: string | null;
  branding: CompanyBrandingConfig;
  linked501c3: Linked501c3Config;
  legacyMigrationConflicts: LegacyMigrationConflict[];
  version: number;
  updatedAt: string;
  updatedByUserId: number | null;
  updatedByName: string | null;
}

export type CompanyProfilePatch = Partial<
  Omit<
    CompanyProfileRecord,
    | "companyId"
    | "mailingAddressFormatted"
    | "version"
    | "updatedAt"
    | "updatedByUserId"
    | "updatedByName"
    | "branding"
    | "linked501c3"
    | "legacyMigrationConflicts"
  >
> & {
  branding?: Partial<CompanyBrandingConfig>;
  linked501c3?: Partial<Linked501c3Config>;
  resolveLegacyConflicts?: boolean;
};

export interface UserSettingsRecord {
  companyId: string;
  userId: number;
  displayName: string;
  jobTitle: string;
  directPhone: string;
  personalEmailSignature: string;
  preferredTimezone: string;
  croftyVoiceEnabled: boolean;
  croftyGuidanceMode: "proactive" | "on_request" | "minimal";
  workshopDefaultView: "conveyor" | "grid";
  emailNotifications: boolean;
  smsNotifications: boolean;
  desktopAlerts: boolean;
  version: number;
  updatedAt: string;
}

export interface SettingsRevisionRecord {
  id: string;
  companyId: string;
  domain: "company_profile" | "branding" | "linked_501c3" | "user_settings";
  versionBefore: number;
  versionAfter: number;
  summary: string;
  changedFields: string[];
  beforeSnapshot: Record<string, unknown>;
  afterSnapshot: Record<string, unknown>;
  actorUserId: number | null;
  actorName: string;
  actorRole: string;
  rolledBackFromRevisionId: string | null;
  createdAt: string;
}

export interface Linked501c3SyncPreview {
  companyId: string;
  linkedEntityEnabled: boolean;
  entityName: string;
  ein: string;
  addressChange: {
    current501c3Address: string;
    proposedFromCompanyAddress: string;
    willChange: boolean;
  };
  logoChange: {
    current501c3LogoUrl: string | null;
    proposedFromCompanyLogoUrl: string | null;
    willChange: boolean;
  };
  preservedIndependentFields: Array<{
    label: string;
    currentValue: string;
    reason: string;
  }>;
}

export type DestinationConnectionStatus =
  | "verified_connected"
  | "partially_connected"
  | "disconnected_pending_phase3";

export type PreviewTemplateKind =
  | "client_portal"
  | "receipt"
  | "email_footer"
  | "agreement"
  | "invoice"
  | "booking"
  | "automation"
  | "intake_form";

export interface CompanyIdentityDestination {
  id: string;
  name: string;
  shortLabel: string;
  pageId: string;
  route: string;
  previewKind: PreviewTemplateKind;
  consumedFields: CompanyIdentityFieldKey[];
  connectionStatus: DestinationConnectionStatus;
  connectionNote: string;
  prospectivePolicyNote: string;
  preservesHistoricalRecords: boolean;
}

export interface IdentityFieldDiff {
  field: CompanyIdentityFieldKey;
  label: string;
  currentValue: string;
  proposedValue: string;
  affectedDestinationIds: string[];
}

export interface CompanyIdentityImpactReport {
  companyId: string;
  currentVersion: number;
  diffs: IdentityFieldDiff[];
  totalAffectedDestinations: number;
  verifiedConnectedCount: number;
  partiallyConnectedCount: number;
  disconnectedPendingPhase3Count: number;
  affectedDestinations: CompanyIdentityDestination[];
  prospectiveNotice: string;
}

export type SetupChecklistStatus =
  | "complete"
  | "incomplete"
  | "not_configured"
  | "needs_attention";

export interface SetupChecklistItem {
  id: string;
  title: string;
  description: string;
  status: SetupChecklistStatus;
  verifiedSource: string;
  statusDetail: string;
  targetTier: HqTierId;
  targetDepartment: HqCompanyDepartmentId | HqMySettingsSectionId | HqPlatformAdminSectionId;
  targetTab?: BusinessProfileTabId;
  targetFieldId?: string;
}

export interface SetupChecklistSummary {
  companyId: string;
  completedCount: number;
  totalCount: number;
  verifiedAt: string;
  items: SetupChecklistItem[];
}

export interface HqSystemDiagnostics {
  companyId: string;
  checkedAt: string;
  checks: Array<{
    id: string;
    label: string;
    status: "verified" | "not_configured" | "attention" | "unavailable";
    detail: string;
    source: string;
  }>;
}

export interface SettingsSearchEntry {
  id: string;
  title: string;
  description: string;
  tier: HqTierId;
  tierLabel: string;
  departmentId: HqCompanyDepartmentId | HqMySettingsSectionId | HqPlatformAdminSectionId;
  departmentLabel: string;
  tabId?: BusinessProfileTabId;
  fieldId?: string;
  externalRoute?: string;
  keywords: string[];
  requiredRole: "any" | "staff" | "company_admin" | "platform_owner";
}

export interface CompanyHqBootstrapPayload {
  companyId: string;
  companyDisplayName: string;
  actorRole: "platform_owner" | "company_admin" | "staff" | "client";
  canEditCompanySettings: boolean;
  canAccessPlatformAdmin: boolean;
  isDefaultTenant: boolean;
  profile: CompanyProfileRecord;
  userSettings: UserSettingsRecord;
  aiPrivacySummary: {
    globalAiEnabled: boolean;
    defaultProcessingMode: string;
    localOnlyCount: number;
    cloudAllowedCount: number;
    disabledFeatureCount: number;
    onlineWorkersCount: number;
    strictFailClosed: boolean;
    recentBlockedEvents: number;
  };
  setupSummary: {
    completedCount: number;
    totalCount: number;
  };
  recentRevisionsCount: number;
}
