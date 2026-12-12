/**
 * shared/automationBlueprintTemplatesTypes.ts
 *
 * Phase 5 — Automation Factory: Automation Templates ("The Blueprint Archive" · PG-013-TPL)
 * Authoritative shared types for:
 *  - Platform & Company Blueprint Templates (built on Phase 2 `WorkshopWorkflowGraph`)
 *  - Collections, Categories & Company-Managed Custom Categories
 *  - Live Dynamic Company Requirements Inspection ("Before you use this")
 *  - Plain-Language 8-Point Deterministic Explanations
 *  - Duplicate Automation & Overlapping Trigger Protection
 *  - Sanitized "Save as Template" & Version History / Diff Comparison
 *  - Per-User + Per-Organization Favorites, Recently Used & Archive State Preferences
 *  - Future Commercialization Metadata (owner, source, version, visibility, required features)
 */

import type { WorkshopWorkflowGraph } from "./automationWorkshopGraph";

export type BlueprintCollectionKey =
  | "all"
  | "platform"
  | "company"
  | "favorites"
  | "getting_started"
  | "recently_used"
  | "crofty_recommended";

export const DEFAULT_BLUEPRINT_CATEGORIES = [
  "Lead management",
  "Discovery calls",
  "Enrollment",
  "Agreements",
  "Client onboarding",
  "Document collection",
  "Records Review",
  "Parent concerns",
  "Blueprint preparation",
  "IEP and 504 meetings",
  "Meeting reminders",
  "Meeting follow-up",
  "Client communication",
  "School communication",
  "Billing and payments",
  "Staff assignments",
  "Case monitoring",
  "Client retention",
  "Internal administration",
  "Crofty assignments",
] as const;

export type DefaultBlueprintCategory = (typeof DEFAULT_BLUEPRINT_CATEGORIES)[number];

export type BlueprintRequirementStatus =
  | "ready"
  | "optional"
  | "requires_configuration"
  | "missing_connection"
  | "restricted_by_policy"
  | "unavailable"
  | "unable_to_verify";

export interface BlueprintRequirementItem {
  id: string;
  /** Short crisp label rendered on the ivory "Before you use this" sheet (e.g. "Calendar", "Email") */
  label: string;
  status: BlueprintRequirementStatus;
  /** Short right-column status or link label (e.g. "Connected", "Connect email", "Choose template") */
  statusText: string;
  /** Detailed operational explanation shown when expanded */
  detail: string;
  /** Whether this requirement must be satisfied before production activation (never blocks drafting) */
  mandatoryForActivation: boolean;
  /** Direct corrective link when applicable */
  actionLabel?: string | null;
  actionHref?: string | null;
}

export interface BlueprintRequirementsEvaluation {
  templateId: string;
  canCreateDraft: true;
  readyForImmediateActivation: boolean;
  readyCount: number;
  attentionCount: number;
  optionalCount: number;
  summaryLine: string;
  items: BlueprintRequirementItem[];
}

export interface BlueprintPlainExplanation {
  oneLineSummary: string;
  whenDoesItStart: string;
  whatInfoDoesItCheck: string;
  whoWillBeContacted: string;
  whatWillBeSent: string;
  ifConditionMet: string;
  ifConditionNotMet: string;
  requiresApproval: string;
  whenDoesItStop: string;
  sourceMode: "deterministic" | "crofty_enhanced";
}

export interface BlueprintVersionEntry {
  version: number;
  authorName: string;
  updatedAtIso: string;
  changeSummary: string;
}

export type BlueprintVisibility = "platform_all" | "company_private" | "company_admins";

export interface AutomationBlueprintTemplate {
  id: string;
  /** Legacy ID preserved when upgraded from `PREMADE_AUTOMATION_TEMPLATES` / `SMART_SUGGESTED_AUTOMATIONS` */
  legacyTemplateId?: string | null;
  name: string;
  /** Compact crisp tube plate label (matches ivory identification plate cleanly) */
  tubeLabel: string;
  category: string;
  description: string;
  intendedPurpose: string;
  instructions: string;
  tags: string[];
  requiredIntegrations: string[];
  /** Ownership & future commercialization metadata (Section 22) */
  ownerType: "platform" | "company";
  ownerCompanyId: string | null;
  ownerLabel: string;
  sourceLabel: string;
  visibility: BlueprintVisibility;
  requiredSubscriptionFeatures: string[];
  availableCapabilities: string[];
  /** Collections & recommendation flags */
  isGettingStarted: boolean;
  involvesCrofty: boolean;
  recommendedPriority?: number;
  /** Version management (Section 19) */
  version: number;
  versionHistory: BlueprintVersionEntry[];
  createdByName: string;
  createdAtIso: string;
  updatedAtIso: string;
  /** Authoritative executable workflow graph rendered live on the Drafting Table & Expansion & Phase 3 Preview Test */
  graph: WorkshopWorkflowGraph;
}

export interface BlueprintArchiveEnrichedTemplate extends AutomationBlueprintTemplate {
  isFavorite: boolean;
  lastViewedAtIso: string | null;
  isCroftyRecommended: boolean;
  croftyRecommendationReason: string | null;
  requirements: BlueprintRequirementsEvaluation;
  explanation: BlueprintPlainExplanation;
  existingInstallations: Array<{
    automationId: number;
    automationName: string;
    isActive: boolean;
    installedTemplateVersion: number | null;
    hasNewerTemplateVersion: boolean;
    overlapReason: string;
  }>;
}

export interface BlueprintUserPreferences {
  favoriteTemplateIds: string[];
  recentlyUsedTemplateIds: string[];
  lastSelectedCategory: string;
  lastSelectedCollection: BlueprintCollectionKey;
  lastInspectedTemplateId: string | null;
  preferredWorkshopView: "conveyor" | "grid";
}

export interface BlueprintArchiveSnapshot {
  companyId: string;
  companyName: string;
  platformBrandName: string;
  canEdit: boolean;
  canManageCategories: boolean;
  aiRecommendationsEnabled: boolean;
  aiPolicyMode: "off" | "local_only" | "cloud_only" | "hybrid";
  categories: string[];
  customCategories: string[];
  collectionCounts: Record<BlueprintCollectionKey, number>;
  totalMatching: number;
  page: number;
  pageSize: number;
  totalPages: number;
  templates: BlueprintArchiveEnrichedTemplate[];
  preferences: BlueprintUserPreferences;
}

export interface BlueprintDuplicateCheckResult {
  hasExactTemplateMatch: boolean;
  hasOverlappingTriggerMatch: boolean;
  noticeTitle: string | null;
  noticeBody: string | null;
  matches: Array<{
    automationId: number;
    automationName: string;
    isActive: boolean;
    matchType: "same_template" | "overlapping_trigger";
    warningDetail: string;
    installedVersion: number | null;
    latestVersion: number;
  }>;
}

export interface SaveAutomationAsTemplateInput {
  automationId?: number | null;
  graph?: WorkshopWorkflowGraph;
  /** Optional template ID when revising an existing company template (creates a new version) */
  reviseTemplateId?: string | null;
  name: string;
  category: string;
  description: string;
  intendedPurpose: string;
  requiredIntegrations: string[];
  instructions: string;
  tags: string[];
  visibility: "company_private" | "company_admins";
  changeSummary?: string;
}

export interface SaveAutomationAsTemplateResult {
  template: AutomationBlueprintTemplate;
  sanitizedCount: number;
  sanitizedItems: string[];
}

export interface TemplateVersionDiffSummary {
  templateId: string;
  templateName: string;
  latestVersion: number;
  installedVersion: number | null;
  automationId: number;
  automationName: string;
  hasDifferences: boolean;
  changes: string[];
  latestChangeSummary: string;
}
