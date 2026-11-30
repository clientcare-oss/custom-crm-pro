/**
 * Structured task metadata helper for internalTasks.
 *
 * Stores optional priority, estimatedMinutes, progressPercent, and stuckReason
 * safely inside internalTasks.resources JSON using a reserved sentinel object
 * (`{ __wpMeta: true, ... }`) so production D1 tables require zero ad-hoc ALTERs
 * while keeping normal task resource lists (`{ id, label, url }`) 100% clean.
 */

export type TaskPriorityLevel = "High" | "Medium" | "Low";

export interface TaskResourceEntry {
  id: number;
  label: string;
  url: string;
}

export interface InternalTaskMeta {
  priority: TaskPriorityLevel | null;
  estimatedMinutes: number | null;
  progressPercent: number | null;
  stuckReason: string | null;
}

interface StoredMetaEnvelope {
  __wpMeta: true;
  priority?: TaskPriorityLevel | null;
  estimatedMinutes?: number | null;
  progressPercent?: number | null;
  stuckReason?: string | null;
}

function isStoredMeta(item: unknown): item is StoredMetaEnvelope {
  return Boolean(item && typeof item === "object" && (item as StoredMetaEnvelope).__wpMeta === true);
}

function normalizePriority(val: unknown): TaskPriorityLevel | null {
  if (val === "High" || val === "Medium" || val === "Low") return val;
  return null;
}

function normalizeMinutes(val: unknown): number | null {
  if (val === null || val === undefined || val === "") return null;
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n);
}

function normalizeProgress(val: unknown): number | null {
  if (val === null || val === undefined || val === "") return null;
  const n = Number(val);
  if (!Number.isFinite(n)) return null;
  return Math.max(0, Math.min(100, Math.round(n)));
}

function normalizeStuckReason(val: unknown): string | null {
  if (typeof val !== "string") return null;
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed.slice(0, 400) : null;
}

function safeParseRawArray(raw: string | null | undefined): unknown[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function extractTaskMeta(rawResources: string | null | undefined): {
  resources: TaskResourceEntry[];
  meta: InternalTaskMeta;
} {
  const arr = safeParseRawArray(rawResources);
  const resources: TaskResourceEntry[] = [];
  const meta: InternalTaskMeta = {
    priority: null,
    estimatedMinutes: null,
    progressPercent: null,
    stuckReason: null,
  };

  for (const item of arr) {
    if (isStoredMeta(item)) {
      meta.priority = normalizePriority(item.priority);
      meta.estimatedMinutes = normalizeMinutes(item.estimatedMinutes);
      meta.progressPercent = normalizeProgress(item.progressPercent);
      meta.stuckReason = normalizeStuckReason(item.stuckReason);
    } else if (item && typeof item === "object") {
      const entry = item as Partial<TaskResourceEntry>;
      if (typeof entry.label === "string" && typeof entry.url === "string") {
        resources.push({
          id: typeof entry.id === "number" ? entry.id : Date.now(),
          label: entry.label,
          url: entry.url,
        });
      }
    }
  }

  return { resources, meta };
}

function serializeResourcesWithMeta(
  resources: TaskResourceEntry[],
  meta: InternalTaskMeta
): string {
  const hasMeta =
    meta.priority !== null ||
    meta.estimatedMinutes !== null ||
    meta.progressPercent !== null ||
    meta.stuckReason !== null;

  const payload: unknown[] = [...resources];
  if (hasMeta) {
    const envelope: StoredMetaEnvelope = { __wpMeta: true };
    if (meta.priority !== null) envelope.priority = meta.priority;
    if (meta.estimatedMinutes !== null) envelope.estimatedMinutes = meta.estimatedMinutes;
    if (meta.progressPercent !== null) envelope.progressPercent = meta.progressPercent;
    if (meta.stuckReason !== null) envelope.stuckReason = meta.stuckReason;
    payload.push(envelope);
  }
  return JSON.stringify(payload);
}

export function mergeTaskMeta(
  rawResources: string | null | undefined,
  patch: Partial<InternalTaskMeta>
): string {
  const { resources, meta } = extractTaskMeta(rawResources);
  const nextMeta: InternalTaskMeta = {
    priority: patch.priority !== undefined ? normalizePriority(patch.priority) : meta.priority,
    estimatedMinutes:
      patch.estimatedMinutes !== undefined
        ? normalizeMinutes(patch.estimatedMinutes)
        : meta.estimatedMinutes,
    progressPercent:
      patch.progressPercent !== undefined
        ? normalizeProgress(patch.progressPercent)
        : meta.progressPercent,
    stuckReason:
      patch.stuckReason !== undefined
        ? normalizeStuckReason(patch.stuckReason)
        : meta.stuckReason,
  };
  return serializeResourcesWithMeta(resources, nextMeta);
}

export function addResourcePreservingMeta(
  rawResources: string | null | undefined,
  entry: TaskResourceEntry
): string {
  const { resources, meta } = extractTaskMeta(rawResources);
  return serializeResourcesWithMeta([...resources, entry], meta);
}

export function removeResourcePreservingMeta(
  rawResources: string | null | undefined,
  resourceId: number
): string {
  const { resources, meta } = extractTaskMeta(rawResources);
  return serializeResourcesWithMeta(
    resources.filter((r) => r.id !== resourceId),
    meta
  );
}
