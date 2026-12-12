/**
 * server/db/automationBlueprintArchive.ts
 *
 * Phase 5 — Automation Factory: Automation Templates ("The Blueprint Archive" · PG-013-TPL)
 *
 * Multi-tenant Blueprint Archive backend service:
 *  - Serves Platform Templates (24 verified blueprints preserving all 11 legacy templates)
 *    + strictly isolated My Company templates per `companyId`
 *  - Dynamically evaluates live company requirements ("Before you use this") against real
 *    CRM connections, AI & Data Privacy Routing Room policy, Local AI Workers, templates, & staff
 *  - Computes deterministic $0-credit Crofty Recommendations (honoring company AI settings)
 *  - Enforces Duplicate Automation & Overlapping Trigger protection before drafting
 *  - Creates independent, inactive drafts in Assembly Workshop (NEVER auto-activates)
 *  - Sanitizes PII, emails, phone numbers, secrets, and hardcoded IDs when Saving as Template
 *  - Manages Template Version History & explicit diff/confirmation updates without silent overwrites
 *  - Stores per-user + per-organization Favorites, Recently Used, and Archive view preferences
 */

import {
  DEFAULT_BLUEPRINT_CATEGORIES,
  type AutomationBlueprintTemplate,
  type BlueprintArchiveEnrichedTemplate,
  type BlueprintArchiveSnapshot,
  type BlueprintCollectionKey,
  type BlueprintDuplicateCheckResult,
  type BlueprintRequirementItem,
  type BlueprintRequirementsEvaluation,
  type BlueprintUserPreferences,
  type SaveAutomationAsTemplateInput,
  type SaveAutomationAsTemplateResult,
  type TemplateVersionDiffSummary,
} from "../../shared/automationBlueprintTemplatesTypes";
import {
  flattenAllStations,
  serializeWorkshopGraphToSavePayload,
  workshopGraphFromAutomation,
  type WorkshopStation,
  type WorkshopWorkflowGraph,
} from "../../shared/automationWorkshopGraph";
import { DEFAULT_PLATFORM_COMPANY_ID } from "../services/aiPrivacy/orgAuth";
import { getCompanyAiPolicy } from "./aiPrivacyPolicy";
import { loadFactoryConnectionSnapshot, type FactoryConnectionSnapshot } from "./automationFactoryHealth";
import {
  getAutomationById,
  listAutomations,
  saveAutomation,
  type AutomationWorkflowRecord,
} from "./automations";
import {
  PLATFORM_BLUEPRINT_CATALOG,
  buildDeterministicBlueprintExplanation,
} from "./automationBlueprintCatalog";

// ─── 1. Strict Multi-Tenant In-Memory Stores (DB-compatible overlay) ─────────

const companyTemplatesStore = new Map<string, AutomationBlueprintTemplate[]>();
const companyCustomCategoriesStore = new Map<string, string[]>();
const companyAiRecsDisabledStore = new Map<string, boolean>();
const userPreferencesStore = new Map<string, BlueprintUserPreferences>();

let nextCompanyTemplateSeq = 1001;

function prefKey(companyId: string, userId: string): string {
  return `${companyId}::${userId}`;
}

function getOrInitUserPrefs(companyId: string, userId: string): BlueprintUserPreferences {
  const key = prefKey(companyId, userId);
  const existing = userPreferencesStore.get(key);
  if (existing) return existing;
  const fresh: BlueprintUserPreferences = {
    favoriteTemplateIds: [],
    recentlyUsedTemplateIds: [],
    lastSelectedCategory: "All categories",
    lastSelectedCollection: "all",
    lastInspectedTemplateId: "tpl-meeting-link-reminder",
    preferredWorkshopView: "conveyor",
  };
  userPreferencesStore.set(key, fresh);
  return fresh;
}

function cloneGraph<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj)) as T;
}

function resolvePlatformBrandName(companyId: string): string {
  return companyId === DEFAULT_PLATFORM_COMPANY_ID ? "Waypoint Platform" : "Platform Library";
}

function resolveCompanyDisplayName(companyId: string): string {
  return companyId === DEFAULT_PLATFORM_COMPANY_ID ? "Waypoint Advocates" : `Organization ${companyId}`;
}

export function __resetBlueprintArchiveForTests(): void {
  companyTemplatesStore.clear();
  companyCustomCategoriesStore.clear();
  companyAiRecsDisabledStore.clear();
  userPreferencesStore.clear();
  nextCompanyTemplateSeq = 1001;
}

export function setCompanyAiRecommendationsEnabled(companyId: string, enabled: boolean): void {
  companyAiRecsDisabledStore.set(companyId, !enabled);
}

// ─── 2. Template Lookup (Platform + Owning Company Only) ─────────────────────

export function listRawBlueprintsForCompany(
  companyId: string,
  includeAdminOnly = true
): AutomationBlueprintTemplate[] {
  const brand = resolvePlatformBrandName(companyId);
  const platformList = PLATFORM_BLUEPRINT_CATALOG.map((tpl) => ({
    ...tpl,
    ownerLabel: brand,
    sourceLabel: `${brand} Blueprint Archive`,
  }));

  const owned = (companyTemplatesStore.get(companyId) || []).filter((tpl) => {
    if (tpl.ownerCompanyId !== companyId) return false;
    if (!includeAdminOnly && tpl.visibility === "company_admins") return false;
    return true;
  });

  // Put company-owned blueprints cleanly alongside platform templates (platform in curated order, company listed clearly)
  return [...owned, ...platformList];
}

export function getRawBlueprintByIdForCompany(
  companyId: string,
  templateId: string,
  includeAdminOnly = true
): AutomationBlueprintTemplate | null {
  const all = listRawBlueprintsForCompany(companyId, includeAdminOnly);
  return (
    all.find((t) => t.id === templateId || (t.legacyTemplateId && t.legacyTemplateId === templateId)) ||
    null
  );
}

// ─── 3. Live Dynamic Requirements Inspection ("Before you use this") ─────────

export function evaluateBlueprintRequirements(params: {
  template: AutomationBlueprintTemplate;
  conn: FactoryConnectionSnapshot;
  aiEnabled: boolean;
  aiMode: "off" | "local_only" | "cloud_only" | "hybrid";
}): BlueprintRequirementsEvaluation {
  const { template, conn, aiEnabled, aiMode } = params;
  const flat = flattenAllStations(template.graph);
  const stations: WorkshopStation[] = flat.map((f) => f.station);
  const reqSet = new Set(template.requiredIntegrations.map((r) => r.toLowerCase()));

  const triggerEv = String(template.graph.trigger.config.triggerEvent || "").toLowerCase();
  const usesCalendar =
    reqSet.has("calendar") ||
    triggerEv.includes("meeting") ||
    triggerEv.includes("session") ||
    triggerEv.includes("project_date");
  const emailStations = stations.filter(
    (s) => s.kind === "action" && s.config.actionSubtype === "send_email"
  );
  const usesEmail = reqSet.has("email") || emailStations.length > 0;
  const smsStations = stations.filter(
    (s) => s.kind === "action" && s.config.actionSubtype === "send_sms"
  );
  const usesSms = reqSet.has("sms") || smsStations.length > 0;
  const fileStations = stations.filter(
    (s) => s.kind === "action" && s.config.actionSubtype === "assign_smart_file"
  );
  const taskStations = stations.filter(
    (s) => s.kind === "action" && s.config.actionSubtype === "create_task"
  );
  const approvalStations = stations.filter((s) => s.kind === "approval");
  const croftyStations = stations.filter((s) => s.kind === "crofty");
  const usesAi = reqSet.has("ai") || template.involvesCrofty || croftyStations.length > 0;

  const items: BlueprintRequirementItem[] = [];

  // 1. Calendar
  if (usesCalendar) {
    if (conn.calendarStatus === "connected") {
      items.push({
        id: "req-calendar",
        label: "Calendar",
        status: "ready",
        statusText: "Connected",
        detail: "Company scheduling and meeting triggers are connected and ready.",
        mandatoryForActivation: true,
        actionLabel: null,
        actionHref: null,
      });
    } else if (conn.calendarStatus === "unverified") {
      items.push({
        id: "req-calendar",
        label: "Calendar",
        status: "unable_to_verify",
        statusText: "Check calendar",
        detail: "Calendar connection could not be verified. Open Calendar settings to confirm.",
        mandatoryForActivation: false,
        actionLabel: "Connect calendar",
        actionHref: "/calendar",
      });
    } else {
      items.push({
        id: "req-calendar",
        label: "Calendar",
        status: "missing_connection",
        statusText: "Connect calendar",
        detail: "This blueprint triggers from scheduled meetings. Connect Calendar before activation.",
        mandatoryForActivation: true,
        actionLabel: "Connect calendar",
        actionHref: "/calendar",
      });
    }
  }

  // 2. Email
  if (usesEmail) {
    if (conn.emailConfigured) {
      items.push({
        id: "req-email",
        label: "Email",
        status: "ready",
        statusText: "Connected",
        detail: `Outbound email is active via ${conn.emailProvider || "company email provider"}.`,
        mandatoryForActivation: true,
        actionLabel: null,
        actionHref: null,
      });
    } else {
      items.push({
        id: "req-email",
        label: "Email",
        status: "missing_connection",
        statusText: "Connect email",
        detail: "No outbound company email provider is connected. You can still create a draft, then connect email before activating.",
        mandatoryForActivation: true,
        actionLabel: "Connect email",
        actionHref: "/integrations",
      });
    }
  }

  // 3. SMS
  if (usesSms) {
    if (conn.smsConfigured) {
      items.push({
        id: "req-sms",
        label: "SMS",
        status: "ready",
        statusText: "Connected",
        detail: "Company SMS messaging is connected and authorized.",
        mandatoryForActivation: true,
      });
    } else {
      items.push({
        id: "req-sms",
        label: "SMS",
        status: "missing_connection",
        statusText: "Connection required",
        detail: "Connect your SMS messaging integration before activating text notifications.",
        mandatoryForActivation: true,
        actionLabel: "Connect SMS",
        actionHref: "/integrations",
      });
    }
  }

  // 4. Crofty / AI Processing / Local AI Worker
  if (usesAi) {
    if (!aiEnabled || aiMode === "off") {
      items.push({
        id: "req-ai-policy",
        label: "AI processing",
        status: "restricted_by_policy",
        statusText: "Company approval required",
        detail: "AI processing is currently disabled or paused in Settings → AI & Data Privacy.",
        mandatoryForActivation: true,
        actionLabel: "Review AI policy",
        actionHref: "/settings?section=ai-privacy",
      });
    } else if (aiMode === "local_only" && conn.localAiWorkersOnline <= 0) {
      items.push({
        id: "req-local-worker",
        label: "Local AI worker",
        status: "unavailable",
        statusText: "Offline",
        detail:
          "Your organization uses Local-Only AI mode, and no Local AI Worker is currently online. Fail-closed protection prevents cloud fallback.",
        mandatoryForActivation: true,
        actionLabel: "Check local worker",
        actionHref: "/settings?section=ai-privacy",
      });
    } else {
      items.push({
        id: "req-crofty",
        label: "Crofty",
        status: "ready",
        statusText: "Available",
        detail:
          aiMode === "local_only"
            ? `Crofty is authorized on ${conn.localAiWorkersOnline} online Local AI Worker(s).`
            : "Crofty AI assistance is authorized under your company's AI & Data Privacy policy.",
        mandatoryForActivation: true,
        actionLabel: "Review AI policy",
        actionHref: "/settings?section=ai-privacy",
      });
    }
  }

  // 5. Email Template configuration check
  if (emailStations.length > 0) {
    const missingTemplate = emailStations.some((s) => {
      const tid = String(s.config.templateId || "").trim();
      const hasBody = Boolean(String(s.config.emailBody || "").trim());
      return !hasBody && (!tid || !conn.knownEmailTemplateIds.has(tid));
    });
    if (missingTemplate) {
      items.push({
        id: "req-email-template",
        label: "Email template",
        status: "requires_configuration",
        statusText: "Choose template",
        detail: "Select or review your company email template inside the Assembly Workshop before activating.",
        mandatoryForActivation: true,
        actionLabel: "Choose template",
        actionHref: "/templates",
      });
    }
  }

  // 6. Smart File configuration check
  if (fileStations.length > 0) {
    const allKnown = fileStations.every(
      (s) => s.config.fileId && conn.knownSmartFileIds.has(String(s.config.fileId))
    );
    items.push({
      id: "req-smart-files",
      label: "Smart File",
      status: allKnown ? "ready" : "requires_configuration",
      statusText: allKnown ? "Ready" : "Choose Smart File",
      detail: allKnown
        ? "Assigned Smart File template is available in your Smart Files Suite."
        : "Confirm which company Smart File should be delivered in the Parent Portal.",
      mandatoryForActivation: false,
      actionLabel: allKnown ? null : "Open Smart Files",
      actionHref: allKnown ? null : "/smart-files",
    });
  }

  // 7. Staff Assignment check (generic placeholder assignee vs explicit staff)
  if (taskStations.length > 0) {
    const needsStaffChoice = taskStations.some((s) => {
      const a = String(s.config.assigneeName || "").trim();
      return !a || /^select\s|^unassigned$/i.test(a);
    });
    if (needsStaffChoice) {
      items.push({
        id: "req-staff",
        label: "Staff assignment",
        status: "requires_configuration",
        statusText: "Select employee",
        detail: "Assign a specific team member or role in Assembly Workshop before activation.",
        mandatoryForActivation: true,
        actionLabel: "Review team",
        actionHref: "/team",
      });
    } else if (!usesCalendar && !usesEmail && !usesAi) {
      items.push({
        id: "req-staff",
        label: "Staff assignment",
        status: "ready",
        statusText: "Ready",
        detail: "Tasks route automatically to the student's Assigned Lead Advocate.",
        mandatoryForActivation: false,
      });
    }
  }

  // 8. Approval Workflow check
  if (approvalStations.length > 0) {
    const hasApprover = approvalStations.every((s) => Boolean(String(s.config.approverName || "").trim()));
    items.push({
      id: "req-approval",
      label: "Approval workflow",
      status: hasApprover ? "ready" : "requires_configuration",
      statusText: hasApprover ? "Configured" : "Configuration needed",
      detail: hasApprover
        ? "Human approval checkpoint is configured so nothing sends without sign-off."
        : "Choose an authorized reviewer for the approval station before activating.",
      mandatoryForActivation: true,
      actionLabel: hasApprover ? null : "Review permissions",
      actionHref: hasApprover ? null : "/team",
    });
  }

  // Ensure every blueprint always shows at least one honest readiness row
  if (items.length === 0) {
    items.push({
      id: "req-crm-ready",
      label: "CRM workspace",
      status: "ready",
      statusText: "Ready",
      detail: "Uses built-in CRM task and workflow tracking — no external integration required.",
      mandatoryForActivation: false,
    });
  }

  const readyCount = items.filter((i) => i.status === "ready").length;
  const optionalCount = items.filter((i) => i.status === "optional").length;
  const attentionItems = items.filter(
    (i) =>
      i.status === "missing_connection" ||
      i.status === "requires_configuration" ||
      i.status === "restricted_by_policy" ||
      i.status === "unavailable" ||
      i.status === "unable_to_verify"
  );
  const mandatoryUnmet = items.filter(
    (i) => i.mandatoryForActivation && i.status !== "ready" && i.status !== "optional"
  );

  const summaryLine =
    mandatoryUnmet.length === 0
      ? `All ${readyCount} requirement${readyCount === 1 ? "" : "s"} ready for activation.`
      : `${mandatoryUnmet.length} item${mandatoryUnmet.length === 1 ? "" : "s"} to complete before activation (drafting is always open).`;

  return {
    templateId: template.id,
    canCreateDraft: true,
    readyForImmediateActivation: mandatoryUnmet.length === 0,
    readyCount,
    attentionCount: attentionItems.length,
    optionalCount,
    summaryLine,
    items,
  };
}

// ─── 4. Duplicate Automation & Overlapping Trigger Detection (Section 17) ────

function findExistingInstallationsForTemplate(
  template: AutomationBlueprintTemplate,
  companyAutomations: AutomationWorkflowRecord[]
): BlueprintArchiveEnrichedTemplate["existingInstallations"] {
  const results: BlueprintArchiveEnrichedTemplate["existingInstallations"] = [];
  const tplTrigger = String(template.graph.trigger.config.triggerEvent || "").trim().toLowerCase();
  const tplStations = flattenAllStations(template.graph).map((f) => f.station);
  const tplSendsEmail = tplStations.some(
    (s) => s.kind === "action" && s.config.actionSubtype === "send_email"
  );

  for (const auto of companyAutomations) {
    const tc = (auto.triggerConfig || {}) as Record<string, any>;
    if (tc.archived) continue;

    const originId = String(tc.originTemplateId || tc.templateOriginId || "").trim();
    const installedVersion =
      typeof tc.originTemplateVersion === "number" ? tc.originTemplateVersion : null;

    const exactMatch =
      (originId && (originId === template.id || originId === template.legacyTemplateId)) ||
      auto.name.trim().toLowerCase() === template.name.trim().toLowerCase();

    if (exactMatch) {
      results.push({
        automationId: auto.id,
        automationName: auto.name,
        isActive: auto.isActive,
        installedTemplateVersion: installedVersion,
        hasNewerTemplateVersion:
          installedVersion !== null && template.version > installedVersion,
        overlapReason: "Created from this same blueprint template.",
      });
      continue;
    }

    // Overlapping trigger + same external email communication warning
    const autoTrigger = String(auto.triggerEvent || "").trim().toLowerCase();
    const autoSendsEmail = (auto.steps || []).some((s) => s.type === "email");
    if (
      tplTrigger &&
      tplTrigger !== "manual_trigger" &&
      autoTrigger === tplTrigger &&
      tplSendsEmail &&
      autoSendsEmail &&
      auto.isActive
    ) {
      results.push({
        automationId: auto.id,
        automationName: auto.name,
        isActive: auto.isActive,
        installedTemplateVersion: installedVersion,
        hasNewerTemplateVersion: false,
        overlapReason: `Active automation "${auto.name}" also sends an email on the same trigger (${tplTrigger.replace(/_/g, " ")}).`,
      });
    }
  }

  return results;
}

export async function checkBlueprintDuplicateInstallations(options: {
  companyId: string;
  templateId: string;
}): Promise<BlueprintDuplicateCheckResult> {
  const template = getRawBlueprintByIdForCompany(options.companyId, options.templateId, true);
  if (!template) {
    throw new Error(`Blueprint template "${options.templateId}" not found.`);
  }
  const companyAutomations = await listAutomations({ companyId: options.companyId });
  const existing = findExistingInstallationsForTemplate(template, companyAutomations);

  const exactMatches = existing.filter((m) =>
    m.overlapReason.includes("same blueprint template")
  );
  const overlapMatches = existing.filter(
    (m) => !m.overlapReason.includes("same blueprint template")
  );

  const hasExactTemplateMatch = exactMatches.length > 0;
  const hasOverlappingTriggerMatch = overlapMatches.length > 0;

  let noticeTitle: string | null = null;
  let noticeBody: string | null = null;

  if (hasExactTemplateMatch) {
    noticeTitle = "Your company already uses this automation.";
    noticeBody = `An existing workflow ("${exactMatches[0].automationName}") was already created from "${template.name}". You can open it directly or create a separate new draft without overwriting it.`;
  } else if (hasOverlappingTriggerMatch) {
    noticeTitle = "Overlapping active automation detected.";
    noticeBody = `${overlapMatches[0].overlapReason} Review both workflows before activating to avoid duplicate parent communications.`;
  }

  return {
    hasExactTemplateMatch,
    hasOverlappingTriggerMatch,
    noticeTitle,
    noticeBody,
    matches: existing.map((m) => ({
      automationId: m.automationId,
      automationName: m.automationName,
      isActive: m.isActive,
      matchType: m.overlapReason.includes("same blueprint template")
        ? "same_template"
        : "overlapping_trigger",
      warningDetail: m.overlapReason,
      installedVersion: m.installedTemplateVersion,
      latestVersion: template.version,
    })),
  };
}

// ─── 5. Main Archive Snapshot Query ──────────────────────────────────────────

export async function getBlueprintArchiveSnapshot(options: {
  companyId: string;
  userId: string;
  canEdit: boolean;
  canManageCategories?: boolean;
  collection?: BlueprintCollectionKey;
  category?: string;
  search?: string;
  favoritesOnly?: boolean;
  page?: number;
  pageSize?: number;
}): Promise<BlueprintArchiveSnapshot> {
  const { companyId, userId, canEdit } = options;
  const prefs = getOrInitUserPrefs(companyId, userId);

  const [conn, companyAutomations] = await Promise.all([
    loadFactoryConnectionSnapshot(companyId),
    listAutomations({ companyId }),
  ]);

  let aiEnabled = true;
  let aiMode: "off" | "local_only" | "cloud_only" | "hybrid" = "hybrid";
  try {
    const policy = await getCompanyAiPolicy(companyId);
    aiEnabled = Boolean(policy.aiEnabled && !policy.emergencyPaused);
    if (!aiEnabled) aiMode = "off";
    else if (policy.operatingMode === "on_device_only") aiMode = "local_only";
    else if (policy.operatingMode === "cloud_ai") aiMode = "cloud_only";
    else aiMode = "hybrid";
  } catch {
    aiEnabled = true;
    aiMode = "hybrid";
  }

  const aiRecommendationsEnabled =
    aiEnabled && !companyAiRecsDisabledStore.get(companyId);

  const rawTemplates = listRawBlueprintsForCompany(companyId, canEdit);
  const favSet = new Set(prefs.favoriteTemplateIds);
  const recentOrder = new Map<string, number>();
  prefs.recentlyUsedTemplateIds.forEach((id, idx) => recentOrder.set(id, idx));

  // Enrich every template deterministically ($0 AI credit cost)
  const enrichedAll: BlueprintArchiveEnrichedTemplate[] = rawTemplates.map((tpl) => {
    const requirements = evaluateBlueprintRequirements({
      template: tpl,
      conn,
      aiEnabled,
      aiMode,
    });
    const explanation = buildDeterministicBlueprintExplanation(tpl);
    const existingInstallations = findExistingInstallationsForTemplate(tpl, companyAutomations);
    const alreadyInstalled = existingInstallations.some((e) =>
      e.overlapReason.includes("same blueprint template")
    );

    // Deterministic Crofty Recommendation (honors company disable toggle!)
    let isCroftyRecommended = false;
    let croftyRecommendationReason: string | null = null;
    if (aiRecommendationsEnabled && !alreadyInstalled) {
      if ((tpl.recommendedPriority ?? 50) >= 91) {
        isCroftyRecommended = true;
        croftyRecommendationReason = requirements.readyForImmediateActivation
          ? "Ready with your current CRM connections and fills a high-impact gap in your active automations."
          : "High-value workflow for advocacy practices — ready to draft now and activate once connections are complete.";
      } else if (tpl.involvesCrofty && aiEnabled) {
        isCroftyRecommended = true;
        croftyRecommendationReason =
          "Uses Crofty with mandatory advocate approval under your company's AI privacy rules.";
      }
    }

    const recentIdx = recentOrder.get(tpl.id);
    return {
      ...tpl,
      isFavorite: favSet.has(tpl.id),
      lastViewedAtIso:
        recentIdx !== undefined
          ? new Date(Date.now() - recentIdx * 60000).toISOString()
          : null,
      isCroftyRecommended,
      croftyRecommendationReason,
      requirements,
      explanation,
      existingInstallations,
    };
  });

  // Compute accurate collection counts across the full visible library
  const collectionCounts: Record<BlueprintCollectionKey, number> = {
    all: enrichedAll.length,
    platform: enrichedAll.filter((t) => t.ownerType === "platform").length,
    company: enrichedAll.filter((t) => t.ownerType === "company").length,
    favorites: enrichedAll.filter((t) => t.isFavorite).length,
    getting_started: enrichedAll.filter((t) => t.isGettingStarted).length,
    recently_used: enrichedAll.filter((t) => recentOrder.has(t.id)).length,
    crofty_recommended: enrichedAll.filter((t) => t.isCroftyRecommended).length,
  };

  // Apply active filters
  const collection: BlueprintCollectionKey = options.collection || "all";
  const category = (options.category || "All categories").trim();
  const search = (options.search || "").trim().toLowerCase();
  const favoritesOnly = Boolean(options.favoritesOnly);

  let filtered = enrichedAll.filter((t) => {
    if (favoritesOnly && !t.isFavorite) return false;
    if (collection === "platform" && t.ownerType !== "platform") return false;
    if (collection === "company" && t.ownerType !== "company") return false;
    if (collection === "favorites" && !t.isFavorite) return false;
    if (collection === "getting_started" && !t.isGettingStarted) return false;
    if (collection === "recently_used" && !recentOrder.has(t.id)) return false;
    if (collection === "crofty_recommended" && !t.isCroftyRecommended) return false;

    if (category && category !== "All categories" && t.category.toLowerCase() !== category.toLowerCase()) {
      return false;
    }

    if (search) {
      const hay = [
        t.name,
        t.tubeLabel,
        t.category,
        t.description,
        t.intendedPurpose,
        ...t.tags,
        t.graph.trigger.name,
      ]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });

  if (collection === "recently_used") {
    filtered = [...filtered].sort(
      (a, b) => (recentOrder.get(a.id) ?? 999) - (recentOrder.get(b.id) ?? 999)
    );
  } else if (collection === "crofty_recommended") {
    filtered = [...filtered].sort(
      (a, b) => (b.recommendedPriority ?? 0) - (a.recommendedPriority ?? 0)
    );
  }

  const pageSize = Math.max(1, Math.min(24, options.pageSize || 6));
  const totalMatching = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalMatching / pageSize));
  const page = Math.max(1, Math.min(totalPages, options.page || 1));
  const start = (page - 1) * pageSize;
  const templates = filtered.slice(start, start + pageSize);

  const customCategories = companyCustomCategoriesStore.get(companyId) || [];
  const categories = Array.from(
    new Set<string>([...DEFAULT_BLUEPRINT_CATEGORIES, ...customCategories])
  );

  return {
    companyId,
    companyName: resolveCompanyDisplayName(companyId),
    platformBrandName: resolvePlatformBrandName(companyId),
    canEdit,
    canManageCategories: options.canManageCategories ?? canEdit,
    aiRecommendationsEnabled,
    aiPolicyMode: aiMode,
    categories,
    customCategories,
    collectionCounts,
    totalMatching,
    page,
    pageSize,
    totalPages,
    templates,
    preferences: { ...prefs },
  };
}

// ─── 6. Use Template → Create Independent Inactive Draft (Section 16) ────────

export async function installBlueprintAsDraft(options: {
  companyId: string;
  userId: string;
  templateId: string;
  actorName: string;
  customName?: string;
}): Promise<{
  automation: AutomationWorkflowRecord;
  originTemplateId: string;
  originTemplateVersion: number;
  preferredWorkshopView: "conveyor" | "grid";
}> {
  const template = getRawBlueprintByIdForCompany(options.companyId, options.templateId, true);
  if (!template) {
    throw new Error(`Blueprint template "${options.templateId}" not found.`);
  }

  // Deep-clone graph so original template is NEVER mutated
  const draftGraph: WorkshopWorkflowGraph = cloneGraph(template.graph);
  const existingAutos = await listAutomations({ companyId: options.companyId });
  const baseName = (options.customName || template.name).trim() || template.name;

  // Ensure a clean distinct name if creating an additional copy
  const exactCount = existingAutos.filter(
    (a) => a.name.trim().toLowerCase() === baseName.toLowerCase()
  ).length;
  const finalName = exactCount > 0 && !options.customName ? `${baseName} (Copy ${exactCount + 1})` : baseName;

  draftGraph.name = finalName;
  draftGraph.id = undefined;

  const serialized = serializeWorkshopGraphToSavePayload(draftGraph, {
    existingTriggerConfig: {
      originTemplateId: template.id,
      originTemplateVersion: template.version,
      originTemplateName: template.name,
      originTemplateOwnerType: template.ownerType,
      installedByName: options.actorName,
      installedAtIso: new Date().toISOString(),
    },
    isActive: false,
    lifecycleState: "draft",
  });

  const savedMeta = await saveAutomation(
    {
      name: finalName,
      description: serialized.description || template.description,
      triggerEvent: serialized.triggerEvent,
      isActive: false, // STRICT: NEVER automatically enable!
      triggerConfig: {
        ...serialized.triggerConfig,
        lifecycleState: "draft",
        originTemplateId: template.id,
        originTemplateVersion: template.version,
        originTemplateName: template.name,
        originTemplateOwnerType: template.ownerType,
        workshopDraftGraph: draftGraph,
      },
      steps: serialized.steps,
    },
    { companyId: options.companyId }
  );

  const saved = await getAutomationById(savedMeta.id, { companyId: options.companyId });
  if (!saved) {
    throw new Error("Draft automation was created but could not be reloaded.");
  }

  // Record in user's recently used blueprints
  const prefs = getOrInitUserPrefs(options.companyId, options.userId);
  prefs.recentlyUsedTemplateIds = [
    template.id,
    ...prefs.recentlyUsedTemplateIds.filter((id) => id !== template.id),
  ].slice(0, 20);
  prefs.lastInspectedTemplateId = template.id;

  return {
    automation: saved,
    originTemplateId: template.id,
    originTemplateVersion: template.version,
    preferredWorkshopView: prefs.preferredWorkshopView,
  };
}

// ─── 7. Sanitized "Save as Template" & Company Versioning (Sections 18 & 19) ─

const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const PHONE_REGEX = /(?:\+?1[-.\s]?)?(?:\(\d{3}\)|\d{3})[-.\s]\d{3}[-.\s]\d{4}/g;
const SECRET_REGEX =
  /\b(?:sk-[a-zA-Z0-9_-]{12,}|pk_(?:live|test)_[a-zA-Z0-9_-]{12,}|Bearer\s+[a-zA-Z0-9._-]{12,}|ghp_[a-zA-Z0-9]{20,}|re_[a-zA-Z0-9_]{16,})\b/g;
const CLIENT_ID_REGEX = /\b(?:WP|STU|CASE|DOC|CL)[-_]?\d{4,10}\b/gi;

function sanitizeTextForTemplate(
  raw: string,
  fieldLabel: string,
  findings: string[]
): string {
  let out = raw;
  if (SECRET_REGEX.test(out)) {
    SECRET_REGEX.lastIndex = 0;
    out = out.replace(SECRET_REGEX, "[REDACTED_CREDENTIAL]");
    findings.push(`Removed credential/API key from ${fieldLabel}`);
  }
  if (EMAIL_REGEX.test(out)) {
    EMAIL_REGEX.lastIndex = 0;
    out = out.replace(EMAIL_REGEX, "{{parent.email}}");
    findings.push(`Replaced email address with {{parent.email}} in ${fieldLabel}`);
  }
  if (PHONE_REGEX.test(out)) {
    PHONE_REGEX.lastIndex = 0;
    out = out.replace(PHONE_REGEX, "{{parent.phone}}");
    findings.push(`Replaced phone number with {{parent.phone}} in ${fieldLabel}`);
  }
  if (CLIENT_ID_REGEX.test(out)) {
    CLIENT_ID_REGEX.lastIndex = 0;
    out = out.replace(CLIENT_ID_REGEX, "{{student.caseId}}");
    findings.push(`Replaced client/document ID with {{student.caseId}} in ${fieldLabel}`);
  }
  return out;
}

export function sanitizeWorkflowGraphForTemplate(
  rawGraph: WorkshopWorkflowGraph,
  explicitProtectedNames: string[] = []
): { graph: WorkshopWorkflowGraph; sanitizedItems: string[] } {
  const graph = cloneGraph(rawGraph);
  const findings: string[] = [];

  // Strip instance-specific IDs
  delete graph.id;

  const cleanNamePatterns = explicitProtectedNames
    .map((n) => n.trim())
    .filter((n) => n.length >= 3);

  const scrubString = (val: unknown, label: string): string | undefined => {
    if (typeof val !== "string") return undefined;
    let next = sanitizeTextForTemplate(val, label, findings);
    for (const nm of cleanNamePatterns) {
      const rx = new RegExp(nm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
      if (rx.test(next)) {
        next = next.replace(rx, "{{studentName}}");
        findings.push(`Replaced client-specific name in ${label}`);
      }
    }
    return next;
  };

  const scrubStation = (st: WorkshopStation): void => {
    st.name = scrubString(st.name, `station "${st.name}"`) || st.name;
    const cfg = st.config;
    if (cfg.emailSubject) cfg.emailSubject = scrubString(cfg.emailSubject, `email subject in "${st.name}"`);
    if (cfg.emailBody) cfg.emailBody = scrubString(cfg.emailBody, `email body in "${st.name}"`);
    if (cfg.smsBody) cfg.smsBody = scrubString(cfg.smsBody, `SMS text in "${st.name}"`);
    if (cfg.taskTitle) cfg.taskTitle = scrubString(cfg.taskTitle, `task title in "${st.name}"`);
    if (cfg.notes) cfg.notes = scrubString(cfg.notes, `notes in "${st.name}"`);
    if (cfg.approvalInstructions) {
      cfg.approvalInstructions = scrubString(cfg.approvalInstructions, `approval instructions in "${st.name}"`);
    }
    if (cfg.croftyCustomInstructions) {
      cfg.croftyCustomInstructions = scrubString(
        cfg.croftyCustomInstructions,
        `Crofty instructions in "${st.name}"`
      );
    }
    if (cfg.endSummaryNote) {
      cfg.endSummaryNote = scrubString(cfg.endSummaryNote, `completion note in "${st.name}"`);
    }
    // Strip any hardcoded personal email or document URLs from unknown extra keys
    for (const [k, v] of Object.entries(cfg as Record<string, unknown>)) {
      if (
        typeof v === "string" &&
        /(?:token|secret|key|password|contactId|studentId|clientEmail|documentUrl)/i.test(k)
      ) {
        delete (cfg as Record<string, unknown>)[k];
        findings.push(`Removed protected property "${k}" from "${st.name}"`);
      }
    }
    if (Array.isArray(cfg.branches)) {
      for (const b of cfg.branches) {
        for (const child of b.stations || []) {
          scrubStation(child);
        }
      }
    }
  };

  scrubStation(graph.trigger);
  for (const st of graph.stations) {
    scrubStation(st);
  }

  const deduped = Array.from(new Set(findings));
  return { graph, sanitizedItems: deduped };
}

export async function saveAutomationAsCompanyTemplate(options: {
  companyId: string;
  actorName: string;
  input: SaveAutomationAsTemplateInput;
  protectedNamesToStrip?: string[];
}): Promise<SaveAutomationAsTemplateResult> {
  const { companyId, actorName, input } = options;

  let sourceGraph: WorkshopWorkflowGraph | null = input.graph ? cloneGraph(input.graph) : null;
  if (!sourceGraph && input.automationId != null) {
    const auto = await getAutomationById(input.automationId, { companyId });
    if (!auto) {
      throw new Error(`Automation #${input.automationId} not found in this organization.`);
    }
    const tc = (auto.triggerConfig || {}) as Record<string, any>;
    sourceGraph = tc.workshopDraftGraph
      ? cloneGraph(tc.workshopDraftGraph as WorkshopWorkflowGraph)
      : workshopGraphFromAutomation({
          id: auto.id,
          name: auto.name,
          description: auto.description,
          triggerEvent: auto.triggerEvent,
          triggerConfig: auto.triggerConfig,
          steps: auto.steps,
        });
  }

  if (!sourceGraph) {
    throw new Error("A workflow or graph is required to save a reusable blueprint template.");
  }

  const { graph: cleanGraph, sanitizedItems } = sanitizeWorkflowGraphForTemplate(
    sourceGraph,
    options.protectedNamesToStrip
  );
  const cleanName = sanitizeTextForTemplate(input.name.trim(), "template name", sanitizedItems);
  const cleanDesc = sanitizeTextForTemplate(input.description.trim(), "description", sanitizedItems);
  const cleanPurpose = sanitizeTextForTemplate(
    (input.intendedPurpose || input.description).trim(),
    "intended purpose",
    sanitizedItems
  );
  const cleanInstructions = sanitizeTextForTemplate(
    (input.instructions || "").trim(),
    "setup instructions",
    sanitizedItems
  );

  cleanGraph.name = cleanName;
  cleanGraph.description = cleanDesc;

  const flat = flattenAllStations(cleanGraph).map((f) => f.station);
  const involvesCrofty = flat.some((s) => s.kind === "crofty");

  const list = companyTemplatesStore.get(companyId) || [];
  const nowIso = new Date().toISOString();

  // Check if revising an existing company template (Section 19: increments version, never overwrites active workflows)
  if (input.reviseTemplateId) {
    const existingIdx = list.findIndex(
      (t) => t.id === input.reviseTemplateId && t.ownerCompanyId === companyId
    );
    if (existingIdx === -1) {
      throw new Error("Company template to revise was not found in this organization.");
    }
    const prev = list[existingIdx];
    const nextVersion = prev.version + 1;
    const updated: AutomationBlueprintTemplate = {
      ...prev,
      name: cleanName,
      tubeLabel: cleanName.length > 28 ? `${cleanName.slice(0, 26)}…` : cleanName,
      category: input.category.trim() || prev.category,
      description: cleanDesc,
      intendedPurpose: cleanPurpose,
      instructions: cleanInstructions,
      tags: input.tags.filter(Boolean),
      requiredIntegrations: input.requiredIntegrations.filter(Boolean),
      visibility: input.visibility,
      involvesCrofty,
      version: nextVersion,
      versionHistory: [
        {
          version: nextVersion,
          authorName: actorName,
          updatedAtIso: nowIso,
          changeSummary:
            input.changeSummary?.trim() || `Updated blueprint to v${nextVersion}.`,
        },
        ...prev.versionHistory,
      ],
      updatedAtIso: nowIso,
      graph: cleanGraph,
    };
    list[existingIdx] = updated;
    companyTemplatesStore.set(companyId, list);
    return {
      template: updated,
      sanitizedCount: sanitizedItems.length,
      sanitizedItems,
    };
  }

  const newId = `cmp-tpl-${nextCompanyTemplateSeq++}`;
  const created: AutomationBlueprintTemplate = {
    id: newId,
    legacyTemplateId: null,
    name: cleanName,
    tubeLabel: cleanName.length > 28 ? `${cleanName.slice(0, 26)}…` : cleanName,
    category: input.category.trim() || "Internal administration",
    description: cleanDesc,
    intendedPurpose: cleanPurpose,
    instructions: cleanInstructions || "Review settings and activate inside Assembly Workshop.",
    tags: input.tags.filter(Boolean),
    requiredIntegrations: input.requiredIntegrations.filter(Boolean),
    ownerType: "company",
    ownerCompanyId: companyId,
    ownerLabel: resolveCompanyDisplayName(companyId),
    sourceLabel: "My Company Blueprint",
    visibility: input.visibility,
    requiredSubscriptionFeatures: ["automations"],
    availableCapabilities: ["drafting", "simulation", "customization", "versioning"],
    isGettingStarted: false,
    involvesCrofty,
    recommendedPriority: 70,
    version: 1,
    versionHistory: [
      {
        version: 1,
        authorName: actorName,
        updatedAtIso: nowIso,
        changeSummary: input.changeSummary?.trim() || "Saved from company automation workflow.",
      },
    ],
    createdByName: actorName,
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
    graph: cleanGraph,
  };

  companyTemplatesStore.set(companyId, [created, ...list]);
  return {
    template: created,
    sanitizedCount: sanitizedItems.length,
    sanitizedItems,
  };
}

// ─── 8. Template Version Diff & Explicit Confirmation Update (Section 19) ────

export async function compareTemplateVersionToWorkflow(options: {
  companyId: string;
  templateId: string;
  automationId: number;
}): Promise<TemplateVersionDiffSummary> {
  const template = getRawBlueprintByIdForCompany(options.companyId, options.templateId, true);
  if (!template) {
    throw new Error(`Template "${options.templateId}" not found.`);
  }
  const auto = await getAutomationById(options.automationId, { companyId: options.companyId });
  if (!auto) {
    throw new Error(`Automation #${options.automationId} not found.`);
  }

  const tc = (auto.triggerConfig || {}) as Record<string, any>;
  const installedVersion =
    typeof tc.originTemplateVersion === "number" ? tc.originTemplateVersion : null;

  const currentGraph: WorkshopWorkflowGraph = tc.workshopDraftGraph
    ? (tc.workshopDraftGraph as WorkshopWorkflowGraph)
    : workshopGraphFromAutomation({
        id: auto.id,
        name: auto.name,
        description: auto.description,
        triggerEvent: auto.triggerEvent,
        triggerConfig: auto.triggerConfig,
        steps: auto.steps,
      });

  const tplStations = flattenAllStations(template.graph).map((f) => f.station.name);
  const autoStations = flattenAllStations(currentGraph).map((f) => f.station.name);

  const changes: string[] = [];
  if (installedVersion !== template.version) {
    changes.push(
      `Template version updated from v${installedVersion ?? 1} to v${template.version}.`
    );
  }
  if (template.graph.trigger.name !== currentGraph.trigger.name) {
    changes.push(
      `Trigger changed: "${currentGraph.trigger.name}" → "${template.graph.trigger.name}".`
    );
  }
  const added = tplStations.filter((n) => !autoStations.includes(n));
  const removed = autoStations.filter((n) => !tplStations.includes(n));
  if (added.length > 0) changes.push(`Added station(s): ${added.join(", ")}.`);
  if (removed.length > 0) {
    changes.push(`Custom/removed station(s) in your workflow: ${removed.join(", ")}.`);
  }

  return {
    templateId: template.id,
    templateName: template.name,
    latestVersion: template.version,
    installedVersion,
    automationId: auto.id,
    automationName: auto.name,
    hasDifferences: changes.length > 0,
    changes,
    latestChangeSummary: template.versionHistory[0]?.changeSummary || "Latest blueprint revision.",
  };
}

export async function applyTemplateUpdateToWorkflow(options: {
  companyId: string;
  templateId: string;
  automationId: number;
  actorName: string;
  confirmed: boolean;
}): Promise<AutomationWorkflowRecord> {
  if (!options.confirmed) {
    throw new Error("Explicit confirmation is required before applying a template update.");
  }
  const template = getRawBlueprintByIdForCompany(options.companyId, options.templateId, true);
  if (!template) {
    throw new Error(`Template "${options.templateId}" not found.`);
  }
  const auto = await getAutomationById(options.automationId, { companyId: options.companyId });
  if (!auto) {
    throw new Error(`Automation #${options.automationId} not found.`);
  }

  const nextGraph = cloneGraph(template.graph);
  nextGraph.id = auto.id;
  nextGraph.name = auto.name; // Preserve company's customized workflow name

  const serialized = serializeWorkshopGraphToSavePayload(nextGraph, {
    existingTriggerConfig: {
      ...(auto.triggerConfig || {}),
      originTemplateId: template.id,
      originTemplateVersion: template.version,
      lastTemplateSyncBy: options.actorName,
      lastTemplateSyncAtIso: new Date().toISOString(),
    },
    isActive: auto.isActive,
    lifecycleState: auto.isActive ? "enabled" : "draft",
  });

  await saveAutomation(
    {
      id: auto.id,
      name: auto.name,
      description: serialized.description || auto.description,
      triggerEvent: serialized.triggerEvent,
      isActive: auto.isActive,
      triggerConfig: {
        ...(auto.triggerConfig || {}),
        ...serialized.triggerConfig,
        originTemplateId: template.id,
        originTemplateVersion: template.version,
        lastTemplateSyncBy: options.actorName,
        lastTemplateSyncAtIso: new Date().toISOString(),
        workshopDraftGraph: nextGraph,
      },
      steps: serialized.steps,
    },
    { companyId: options.companyId }
  );

  const reloaded = await getAutomationById(auto.id, { companyId: options.companyId });
  if (!reloaded) {
    throw new Error("Updated workflow could not be reloaded.");
  }
  return reloaded;
}

// ─── 9. Per-User Favorites, Recently Used & Custom Categories ────────────────

export function toggleBlueprintFavorite(options: {
  companyId: string;
  userId: string;
  templateId: string;
}): { templateId: string; isFavorite: boolean; favoriteTemplateIds: string[] } {
  const prefs = getOrInitUserPrefs(options.companyId, options.userId);
  const exists = prefs.favoriteTemplateIds.includes(options.templateId);
  if (exists) {
    prefs.favoriteTemplateIds = prefs.favoriteTemplateIds.filter((id) => id !== options.templateId);
  } else {
    prefs.favoriteTemplateIds = [options.templateId, ...prefs.favoriteTemplateIds];
  }
  return {
    templateId: options.templateId,
    isFavorite: !exists,
    favoriteTemplateIds: [...prefs.favoriteTemplateIds],
  };
}

export function updateBlueprintUserPreferences(options: {
  companyId: string;
  userId: string;
  lastSelectedCategory?: string;
  lastSelectedCollection?: BlueprintCollectionKey;
  lastInspectedTemplateId?: string | null;
  recordViewedTemplateId?: string;
  preferredWorkshopView?: "conveyor" | "grid";
}): BlueprintUserPreferences {
  const prefs = getOrInitUserPrefs(options.companyId, options.userId);
  if (options.lastSelectedCategory !== undefined) {
    prefs.lastSelectedCategory = options.lastSelectedCategory;
  }
  if (options.lastSelectedCollection !== undefined) {
    prefs.lastSelectedCollection = options.lastSelectedCollection;
  }
  if (options.lastInspectedTemplateId !== undefined) {
    prefs.lastInspectedTemplateId = options.lastInspectedTemplateId;
  }
  if (options.preferredWorkshopView !== undefined) {
    prefs.preferredWorkshopView = options.preferredWorkshopView;
  }
  if (options.recordViewedTemplateId) {
    prefs.recentlyUsedTemplateIds = [
      options.recordViewedTemplateId,
      ...prefs.recentlyUsedTemplateIds.filter((id) => id !== options.recordViewedTemplateId),
    ].slice(0, 20);
    prefs.lastInspectedTemplateId = options.recordViewedTemplateId;
  }
  return { ...prefs };
}

export function manageCompanyBlueprintCategory(options: {
  companyId: string;
  action: "add" | "remove";
  categoryName: string;
}): { categories: string[]; customCategories: string[] } {
  const clean = options.categoryName.trim();
  if (!clean) {
    throw new Error("Category name cannot be empty.");
  }
  const existing = companyCustomCategoriesStore.get(options.companyId) || [];
  let next: string[];
  if (options.action === "add") {
    const existsLower = [...DEFAULT_BLUEPRINT_CATEGORIES, ...existing].some(
      (c) => c.toLowerCase() === clean.toLowerCase()
    );
    next = existsLower ? existing : [...existing, clean];
  } else {
    next = existing.filter((c) => c.toLowerCase() !== clean.toLowerCase());
  }
  companyCustomCategoriesStore.set(options.companyId, next);
  return {
    categories: Array.from(new Set<string>([...DEFAULT_BLUEPRINT_CATEGORIES, ...next])),
    customCategories: [...next],
  };
}
