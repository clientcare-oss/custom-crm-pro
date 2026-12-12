/**
 * server/db/automationWorkshop.ts
 *
 * Phase 2 — Automation Factory: Assembly Workshop (`PG-013-WS`)
 * Backend environment loader, draft vs. published version isolation,
 * safe publish/activation gate, and deterministic privacy-compliant explanation service.
 *
 * Reuses existing `automations`, `automationSteps`, `automationFactoryHealth`,
 * and `aiPrivacyPolicy` infrastructure without creating duplicate engines or tables.
 */

import {
  explainWorkshopGraphDeterministic,
  serializeWorkshopGraphToSavePayload,
  validateWorkshopGraph,
  workshopGraphFromAutomation,
  type CroftyAutomationExplanation,
  type WorkshopEnvironmentContext,
  type WorkshopUserPreferences,
  type WorkshopValidationIssue,
  type WorkshopWorkflowGraph,
} from "../../shared/automationWorkshopGraph";
import { getCompanyAiPolicy } from "./aiPrivacyPolicy";
import { loadFactoryConnectionSnapshot } from "./automationFactoryHealth";
import { BUILTIN_AUTOMATION_EMAIL_TEMPLATES, listAvailableSmartFileTemplatesForAutomations } from "./automationHelpers";
import { getDb } from "./connection";
import { emailTemplates } from "../../drizzle/schema";
import { getAutomationById, saveAutomation } from "./automations";

export interface WorkshopContextPayload {
  environment: WorkshopEnvironmentContext;
  emailTemplates: Array<{ id: string; name: string; subject: string; body: string }>;
  smartFiles: Array<{ id: string; name: string; type: string }>;
  staffDirectory: Array<{ name: string; role: string }>;
}

const DEFAULT_STAFF_DIRECTORY = [
  { name: "Assigned Lead Advocate", role: "Lead Special Education Advocate" },
  { name: "Byron Honea", role: "Practice Owner & Lead Advocate" },
  { name: "Sarah Jenkins", role: "Special Education Advocate" },
  { name: "Marcus Robin", role: "Advocacy Operations Supervisor" },
  { name: "Elena Rostova", role: "Records Review Specialist" },
];

export async function loadWorkshopContext(options: {
  companyId: string;
  canEdit: boolean;
}): Promise<WorkshopContextPayload> {
  const conn = await loadFactoryConnectionSnapshot(options.companyId);

  let aiEnabled = true;
  let aiMode: WorkshopEnvironmentContext["aiMode"] = "hybrid";
  try {
    const policy = await getCompanyAiPolicy(options.companyId);
    aiEnabled = Boolean(policy.aiEnabled && !policy.emergencyPaused);
    if (!aiEnabled) {
      aiMode = "off";
    } else if (policy.operatingMode === "on_device_only") {
      aiMode = "local_only";
    } else if (policy.operatingMode === "cloud_ai") {
      aiMode = "cloud_only";
    } else {
      aiMode = "hybrid";
    }
  } catch {
    // Fallback conservatively without throwing
    aiEnabled = true;
    aiMode = "hybrid";
  }

  const templateMap = new Map<string, { id: string; name: string; subject: string; body: string }>();
  for (const [id, tpl] of Object.entries(BUILTIN_AUTOMATION_EMAIL_TEMPLATES)) {
    templateMap.set(id, {
      id,
      name: tpl.name || tpl.subject || id,
      subject: tpl.subject || "",
      body: tpl.body || "",
    });
  }
  try {
    const db = await getDb();
    if (db) {
      const rows = await db.select().from(emailTemplates);
      for (const r of rows) {
        templateMap.set(String(r.id), {
          id: String(r.id),
          name: r.name || `Template #${r.id}`,
          subject: r.subject || "",
          body: r.body || "",
        });
      }
    }
  } catch {}

  const smartFiles: Array<{ id: string; name: string; type: string }> = [];
  try {
    const catalog = await listAvailableSmartFileTemplatesForAutomations();
    for (const sf of catalog) {
      smartFiles.push({
        id: String(sf.id),
        name: sf.name || `Smart File #${sf.id}`,
        type: sf.category || "smart_file",
      });
    }
  } catch {}

  return {
    environment: {
      emailConfigured: conn.emailConfigured,
      emailSender: conn.emailSender,
      smsConfigured: conn.smsConfigured,
      calendarConnected: conn.calendarStatus === "connected",
      aiEnabled,
      aiMode,
      localAiWorkersOnline: conn.localAiWorkersOnline,
      canEdit: options.canEdit,
      knownEmailTemplateIds: Array.from(conn.knownEmailTemplateIds),
      knownSmartFileIds: Array.from(conn.knownSmartFileIds),
    },
    emailTemplates: Array.from(templateMap.values()),
    smartFiles,
    staffDirectory: DEFAULT_STAFF_DIRECTORY,
  };
}

/**
 * Loads an existing automation for the Assembly Workshop, exposing BOTH the
 * editable graph (preferring pending unpublished draft edits if any exist)
 * and accurate published/draft metadata so the UI never confuses draft vs. live.
 */
export async function loadWorkshopAutomation(options: {
  id: number;
  companyId: string;
}): Promise<{
  id: number;
  isPublished: boolean;
  hasUnpublishedDraft: boolean;
  publishedUpdatedAt: string;
  draftUpdatedAt: string | null;
  graph: WorkshopWorkflowGraph;
  publishedGraph: WorkshopWorkflowGraph | null;
} | null> {
  const existing = await getAutomationById(options.id, { companyId: options.companyId });
  if (!existing) return null;

  const hasDraftOverlay = Boolean(existing.triggerConfig?._draftVersion);
  const graph = workshopGraphFromAutomation({
    id: existing.id,
    name: existing.name,
    description: existing.description,
    triggerEvent: existing.triggerEvent,
    triggerConfig: existing.triggerConfig,
    steps: existing.steps,
  });

  // Also compute published baseline when an active automation has pending draft edits
  let publishedGraph: WorkshopWorkflowGraph | null = null;
  if (existing.isActive && hasDraftOverlay) {
    const cleanCfg = { ...(existing.triggerConfig || {}) };
    delete cleanCfg._draftVersion;
    publishedGraph = workshopGraphFromAutomation({
      id: existing.id,
      name: existing.name,
      description: existing.description,
      triggerEvent: existing.triggerEvent,
      triggerConfig: cleanCfg,
      steps: existing.steps,
    });
  }

  return {
    id: existing.id,
    isPublished: Boolean(existing.isActive),
    hasUnpublishedDraft: Boolean(existing.isActive && hasDraftOverlay),
    publishedUpdatedAt:
      (existing.updatedAt as any) instanceof Date
        ? (existing.updatedAt as unknown as Date).toISOString()
        : String(existing.updatedAt || ""),
    draftUpdatedAt: existing.triggerConfig?._draftVersion?.updatedAt || null,
    graph,
    publishedGraph,
  };
}

/**
 * Saves an Assembly Workshop draft safely:
 * - New or inactive automation -> persists as draft (`isActive: false`) directly.
 * - Already published/active automation -> preserves the live `triggerEvent`,
 *   live `steps`, and `isActive: true` completely untouched while storing the
 *   revised draft inside `triggerConfig._draftVersion` until authorized publish!
 */
export async function saveWorkshopDraft(options: {
  id?: number;
  graph: WorkshopWorkflowGraph;
  companyId: string;
  actorName?: string;
}): Promise<{
  id: number;
  isPublished: boolean;
  hasUnpublishedDraft: boolean;
  savedAt: string;
}> {
  const nowIso = new Date().toISOString();
  const existing = options.id
    ? await getAutomationById(options.id, { companyId: options.companyId })
    : null;

  if (options.id && !existing) {
    throw new Error("Automation not found in your organization.");
  }

  const serialized = serializeWorkshopGraphToSavePayload(
    options.graph,
    existing?.triggerConfig || null
  );

  // CRITICAL SECTION 23 PROTECTION: Never overwrite a live published workflow on draft save!
  if (existing && existing.isActive) {
    const nextTriggerConfig = {
      ...(existing.triggerConfig || {}),
      _draftVersion: {
        name: serialized.name,
        description: serialized.description,
        triggerEvent: serialized.triggerEvent,
        triggerConfig: {
          ...serialized.triggerConfig,
          _draftVersion: undefined,
        },
        steps: serialized.steps,
        workshopGraph: {
          ...options.graph,
          id: existing.id,
          name: serialized.name,
        },
        updatedAt: nowIso,
        updatedBy: options.actorName || "Waypoint Staff",
      },
    };

    const res = await saveAutomation(
      {
        id: existing.id,
        name: existing.name,
        description: existing.description,
        triggerEvent: existing.triggerEvent,
        isActive: true,
        triggerConfig: nextTriggerConfig,
        steps: existing.steps,
        companyId: options.companyId,
      },
      { companyId: options.companyId }
    );

    return {
      id: res.id,
      isPublished: true,
      hasUnpublishedDraft: true,
      savedAt: nowIso,
    };
  }

  // New or inactive draft automation: save cleanly as draft without activating
  const draftTriggerConfig = {
    ...serialized.triggerConfig,
    _draftVersion: undefined,
    lifecycleState:
      existing?.triggerConfig?.wasPreviouslyActivated ? "paused" : "draft",
  };

  const res = await saveAutomation(
    {
      id: existing?.id,
      name: serialized.name,
      description: serialized.description,
      triggerEvent: serialized.triggerEvent,
      isActive: false,
      triggerConfig: draftTriggerConfig,
      steps: serialized.steps,
      companyId: options.companyId,
    },
    { companyId: options.companyId }
  );

  return {
    id: res.id,
    isPublished: false,
    hasUnpublishedDraft: false,
    savedAt: nowIso,
  };
}

/**
 * Discards unpublished draft changes on an active automation and restores the live version.
 */
export async function discardWorkshopDraft(options: {
  id: number;
  companyId: string;
}): Promise<{ id: number; restoredGraph: WorkshopWorkflowGraph }> {
  const existing = await getAutomationById(options.id, { companyId: options.companyId });
  if (!existing) {
    throw new Error("Automation not found in your organization.");
  }

  const nextTriggerConfig = { ...(existing.triggerConfig || {}) };
  delete nextTriggerConfig._draftVersion;

  await saveAutomation(
    {
      id: existing.id,
      name: existing.name,
      description: existing.description,
      triggerEvent: existing.triggerEvent,
      isActive: existing.isActive,
      triggerConfig: nextTriggerConfig,
      steps: existing.steps,
      companyId: options.companyId,
    },
    { companyId: options.companyId }
  );

  const restoredGraph = workshopGraphFromAutomation({
    id: existing.id,
    name: existing.name,
    description: existing.description,
    triggerEvent: existing.triggerEvent,
    triggerConfig: nextTriggerConfig,
    steps: existing.steps,
  });

  return { id: existing.id, restoredGraph };
}

/**
 * Validates and publishes/activates an Assembly Workshop workflow into live production.
 * Blocks activation whenever blocking configuration errors exist (never lets incomplete
 * configurations appear operational).
 */
export async function publishWorkshopAutomation(options: {
  id?: number;
  graph: WorkshopWorkflowGraph;
  companyId: string;
  canEdit: boolean;
  actorName?: string;
}): Promise<{
  id: number;
  isPublished: true;
  publishedAt: string;
  warnings: WorkshopValidationIssue[];
}> {
  const ctx = await loadWorkshopContext({
    companyId: options.companyId,
    canEdit: options.canEdit,
  });
  const issues = validateWorkshopGraph(options.graph, ctx.environment);
  const blockingErrors = issues.filter((i) => i.severity === "error");
  if (blockingErrors.length > 0) {
    throw new Error(
      `Cannot activate yet: ${blockingErrors[0].title} — ${blockingErrors[0].message}`
    );
  }

  const existing = options.id
    ? await getAutomationById(options.id, { companyId: options.companyId })
    : null;

  if (options.id && !existing) {
    throw new Error("Automation not found in your organization.");
  }

  const nowIso = new Date().toISOString();
  const serialized = serializeWorkshopGraphToSavePayload(
    options.graph,
    existing?.triggerConfig || null
  );

  const liveTriggerConfig: Record<string, any> = {
    ...serialized.triggerConfig,
    archived: false,
    lifecycleState: "enabled",
    wasPreviouslyActivated: true,
    lastPublishedAt: nowIso,
    lastPublishedBy: options.actorName || "Waypoint Staff",
  };
  delete liveTriggerConfig._draftVersion;

  const res = await saveAutomation(
    {
      id: existing?.id,
      name: serialized.name,
      description: serialized.description,
      triggerEvent: serialized.triggerEvent,
      isActive: true,
      triggerConfig: liveTriggerConfig,
      steps: serialized.steps,
      companyId: options.companyId,
    },
    { companyId: options.companyId }
  );

  return {
    id: res.id,
    isPublished: true,
    publishedAt: nowIso,
    warnings: issues.filter((i) => i.severity === "warning"),
  };
}

/**
 * Generates an accurate plain-language Crofty explanation for a workshop graph.
 * Deterministic by default (zero AI credits, works even when AI is Off or Local-Only).
 */
export async function explainWorkshopAutomationServer(options: {
  graph: WorkshopWorkflowGraph;
  companyId: string;
  canEdit: boolean;
}): Promise<CroftyAutomationExplanation> {
  const ctx = await loadWorkshopContext({
    companyId: options.companyId,
    canEdit: options.canEdit,
  });
  const issues = validateWorkshopGraph(options.graph, ctx.environment);
  return explainWorkshopGraphDeterministic(options.graph, issues, ctx.environment);
}

// ─── Per-User Isolated Workshop Editor Preferences (Section 18) ──────────────

const DEFAULT_USER_WORKSHOP_PREFS: WorkshopUserPreferences = {
  defaultEditor: "conveyor",
  lastEditor: "conveyor",
  miniMapOpen: null,
  snapToGrid: true,
  zoomConveyor: 1,
  zoomGrid: 1,
};

const inMemoryWorkshopUserPrefs = new Map<string, WorkshopUserPreferences>();

function buildUserPrefKey(companyId: string, userKey: string): string {
  return `${companyId.trim().toLowerCase()}::${userKey.trim().toLowerCase()}`;
}

export function getWorkshopUserPreferences(options: {
  companyId: string;
  userKey: string;
}): WorkshopUserPreferences {
  const key = buildUserPrefKey(options.companyId, options.userKey);
  const existing = inMemoryWorkshopUserPrefs.get(key);
  return existing ? { ...existing } : { ...DEFAULT_USER_WORKSHOP_PREFS };
}

export function saveWorkshopUserPreferences(options: {
  companyId: string;
  userKey: string;
  patch: Partial<WorkshopUserPreferences>;
}): WorkshopUserPreferences {
  const key = buildUserPrefKey(options.companyId, options.userKey);
  const current = getWorkshopUserPreferences({
    companyId: options.companyId,
    userKey: options.userKey,
  });
  const next: WorkshopUserPreferences = {
    defaultEditor: options.patch.defaultEditor ?? current.defaultEditor,
    lastEditor: options.patch.lastEditor ?? current.lastEditor,
    miniMapOpen:
      options.patch.miniMapOpen !== undefined ? options.patch.miniMapOpen : current.miniMapOpen,
    snapToGrid:
      typeof options.patch.snapToGrid === "boolean"
        ? options.patch.snapToGrid
        : current.snapToGrid,
    zoomConveyor:
      typeof options.patch.zoomConveyor === "number"
        ? Math.max(0.65, Math.min(1.25, options.patch.zoomConveyor))
        : current.zoomConveyor,
    zoomGrid:
      typeof options.patch.zoomGrid === "number"
        ? Math.max(0.08, Math.min(1.5, options.patch.zoomGrid))
        : current.zoomGrid,
  };
  inMemoryWorkshopUserPrefs.set(key, next);
  return { ...next };
}

export function __resetWorkshopUserPrefsForTests(): void {
  inMemoryWorkshopUserPrefs.clear();
}
