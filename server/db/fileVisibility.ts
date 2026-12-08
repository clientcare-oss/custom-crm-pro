/**
 * Server-Side Client File Visibility Store (Phase 00.5)
 *
 * Enforces strict separation between internal advocate work product (Records Review dossiers,
 * complaint drafts, lawyer prep, BrainDump images, voice uploads, private notes) and
 * parent-visible student documents across:
 *   - portal.getStudentFiles
 *   - portal.getCommunicationFeed (recentAttachments)
 *   - clientFiles.listVault / clientFiles.listByClient
 *   - /storage/* download proxy (Express & Cloudflare Worker)
 */
import { queryCloudflareD1, getLocalDbClient } from "../_core/d1Client";

export type FileVisibilityClassification =
  | "shared"
  | "internal_advocate"
  | "records_review_internal"
  | "legal_prep"
  | "complaint_internal";

export interface ClientFileVisibilityRecord {
  fileKey: string;
  fileId: number | null;
  studentContactId: number | null;
  visibleToClient: boolean;
  classification: FileVisibilityClassification;
  updatedByUserId: number | null;
  updatedAt: string;
}

/** Categories that are ALWAYS restricted to staff unless explicitly overridden to visible_to_client = 1. */
export const INTERNAL_ONLY_FILE_CATEGORIES = new Set<string>([
  "internal",
  "internal-advocate",
  "internal_advocate",
  "advocate-internal",
  "advocate-only",
  "advocate-dossier",
  "records-review-internal",
  "records_review_internal",
  "private-notes",
  "complaint-internal",
  "state-complaint-internal",
  "lawyer-prep",
  "legal-prep",
  "attorney-work-product",
]);

/** Storage key prefixes strictly restricted to Waypoint staff (never downloadable by clients). */
export const INTERNAL_ONLY_KEY_PREFIXES = [
  "braindump-images/",
  "voice-tmp/",
  "advocate-internal/",
  "records-review-internal/",
  "complaint-internal/",
  "lawyer-prep/",
];

const CREATE_TABLE_DDL = `
  CREATE TABLE IF NOT EXISTS client_file_visibility (
    file_key TEXT PRIMARY KEY,
    file_id INTEGER,
    student_contact_id INTEGER,
    visible_to_client INTEGER NOT NULL DEFAULT 1,
    classification TEXT NOT NULL DEFAULT 'shared',
    updated_by_user_id INTEGER,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )
`;

const inMemoryByKey = new Map<string, ClientFileVisibilityRecord>();
const inMemoryByFileId = new Map<number, ClientFileVisibilityRecord>();
let tableEnsured = false;

function isVitestRuntime(): boolean {
  return process.env.NODE_ENV === "test" || Boolean(process.env.VITEST);
}

export function clearInMemoryFileVisibilityForTest(): void {
  inMemoryByKey.clear();
  inMemoryByFileId.clear();
}

export function normalizeVisibilityStorageKey(rawKey?: string | null, rawUrl?: string | null): string {
  const fromKey = String(rawKey || "").trim().replace(/^\/+/, "");
  if (fromKey) return fromKey;
  const fromUrl = String(rawUrl || "").trim();
  if (fromUrl.startsWith("/storage/")) {
    try {
      return decodeURIComponent(fromUrl.replace(/^\/storage\//, "")).replace(/^\/+/, "");
    } catch {
      return fromUrl.replace(/^\/storage\//, "").replace(/^\/+/, "");
    }
  }
  if (fromUrl.startsWith("/api/storage/")) {
    try {
      return decodeURIComponent(fromUrl.replace(/^\/api\/storage\//, "")).replace(/^\/+/, "");
    } catch {
      return fromUrl.replace(/^\/api\/storage\//, "").replace(/^\/+/, "");
    }
  }
  return "";
}

export function isIntrinsicInternalFile(params: {
  fileKey?: string | null;
  fileUrl?: string | null;
  category?: string | null;
}): boolean {
  const key = normalizeVisibilityStorageKey(params.fileKey, params.fileUrl).toLowerCase();
  if (key && INTERNAL_ONLY_KEY_PREFIXES.some((prefix) => key.startsWith(prefix))) {
    return true;
  }
  const cat = String(params.category || "").trim().toLowerCase();
  if (cat && INTERNAL_ONLY_FILE_CATEGORIES.has(cat)) {
    return true;
  }
  return false;
}

async function ensureVisibilityTable(): Promise<void> {
  if (isVitestRuntime() || tableEnsured) return;
  try {
    const cfDb = (globalThis as Record<string, any>).__CF_ENV_DB__;
    if (cfDb) {
      await cfDb.prepare(CREATE_TABLE_DDL).run();
      tableEnsured = true;
      return;
    }
  } catch {}
  try {
    await queryCloudflareD1(CREATE_TABLE_DDL, []);
    tableEnsured = true;
  } catch {}
  try {
    const local = getLocalDbClient();
    await local.execute(CREATE_TABLE_DDL);
    tableEnsured = true;
  } catch {}
}

export async function setClientFileVisibility(params: {
  fileKey?: string | null;
  fileUrl?: string | null;
  fileId?: number | null;
  studentContactId?: number | null;
  visibleToClient: boolean;
  classification?: FileVisibilityClassification;
  updatedByUserId?: number | null;
}): Promise<ClientFileVisibilityRecord> {
  const normalizedKey =
    normalizeVisibilityStorageKey(params.fileKey, params.fileUrl) ||
    (params.fileId ? `file-id:${params.fileId}` : "");
  const nowIso = new Date().toISOString();
  const record: ClientFileVisibilityRecord = {
    fileKey: normalizedKey,
    fileId: params.fileId ?? null,
    studentContactId: params.studentContactId ?? null,
    visibleToClient: Boolean(params.visibleToClient),
    classification:
      params.classification ??
      (params.visibleToClient ? "shared" : "internal_advocate"),
    updatedByUserId: params.updatedByUserId ?? null,
    updatedAt: nowIso,
  };

  if (normalizedKey) {
    inMemoryByKey.set(normalizedKey, record);
  }
  if (record.fileId && record.fileId > 0) {
    inMemoryByFileId.set(record.fileId, record);
  }

  if (!isVitestRuntime() && normalizedKey) {
    await ensureVisibilityTable();
    const sql = `
      INSERT INTO client_file_visibility (
        file_key, file_id, student_contact_id, visible_to_client,
        classification, updated_by_user_id, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(file_key) DO UPDATE SET
        file_id = COALESCE(excluded.file_id, client_file_visibility.file_id),
        student_contact_id = COALESCE(excluded.student_contact_id, client_file_visibility.student_contact_id),
        visible_to_client = excluded.visible_to_client,
        classification = excluded.classification,
        updated_by_user_id = excluded.updated_by_user_id,
        updated_at = excluded.updated_at
    `;
    const args = [
      record.fileKey,
      record.fileId,
      record.studentContactId,
      record.visibleToClient ? 1 : 0,
      record.classification,
      record.updatedByUserId,
      record.updatedAt,
    ];

    const cfDb = (globalThis as Record<string, any>).__CF_ENV_DB__;
    if (cfDb) {
      try {
        await cfDb.prepare(sql).bind(...args).run();
      } catch {}
    } else {
      try {
        await queryCloudflareD1(sql, args);
      } catch {}
    }
  }

  return record;
}

export async function lookupClientFileVisibilityRecord(params: {
  fileKey?: string | null;
  fileUrl?: string | null;
  fileId?: number | null;
}): Promise<ClientFileVisibilityRecord | null> {
  const key = normalizeVisibilityStorageKey(params.fileKey, params.fileUrl);
  if (key && inMemoryByKey.has(key)) {
    return inMemoryByKey.get(key)!;
  }
  if (params.fileId && inMemoryByFileId.has(Number(params.fileId))) {
    return inMemoryByFileId.get(Number(params.fileId))!;
  }

  if (isVitestRuntime()) return null;

  await ensureVisibilityTable();

  const conditions: string[] = [];
  const args: any[] = [];
  if (key) {
    conditions.push("file_key = ?");
    args.push(key);
  }
  if (params.fileId && Number(params.fileId) > 0) {
    conditions.push("file_id = ?");
    args.push(Number(params.fileId));
  }
  if (conditions.length === 0) return null;

  const sql = `SELECT file_key, file_id, student_contact_id, visible_to_client, classification, updated_by_user_id, updated_at
               FROM client_file_visibility
               WHERE ${conditions.join(" OR ")}
               LIMIT 1`;

  const parseRow = (row: any): ClientFileVisibilityRecord => ({
    fileKey: String(row.file_key ?? row.fileKey ?? key),
    fileId: row.file_id != null ? Number(row.file_id) : null,
    studentContactId: row.student_contact_id != null ? Number(row.student_contact_id) : null,
    visibleToClient: Number(row.visible_to_client ?? row.visibleToClient ?? 1) !== 0,
    classification: String(row.classification || "shared") as FileVisibilityClassification,
    updatedByUserId: row.updated_by_user_id != null ? Number(row.updated_by_user_id) : null,
    updatedAt: String(row.updated_at ?? row.updatedAt ?? ""),
  });

  const cfDb = (globalThis as Record<string, any>).__CF_ENV_DB__;
  if (cfDb) {
    try {
      const row = await cfDb.prepare(sql).bind(...args).first();
      if (row) return parseRow(row);
    } catch {}
    return null;
  }

  try {
    const rows = await queryCloudflareD1(sql, args);
    if (Array.isArray(rows) && rows.length > 0) return parseRow(rows[0]);
  } catch {}

  return null;
}

/**
 * Authoritative server-side check determining whether a document is permitted
 * to be listed or downloaded by a non-staff client/parent account.
 */
export async function isFileVisibleToClient(params: {
  id?: number | null;
  fileId?: number | null;
  fileKey?: string | null;
  fileUrl?: string | null;
  category?: string | null;
  visibleToClient?: boolean | number | null;
}): Promise<boolean> {
  // Explicit inline property (e.g., in-memory vault records in tests or newly uploaded metadata)
  if (params.visibleToClient === false || params.visibleToClient === 0) {
    return false;
  }

  const key = normalizeVisibilityStorageKey(params.fileKey, params.fileUrl);
  // Staff-only storage key prefixes can NEVER be exposed to clients regardless of DB rows
  if (key && INTERNAL_ONLY_KEY_PREFIXES.some((prefix) => key.toLowerCase().startsWith(prefix))) {
    return false;
  }

  const record = await lookupClientFileVisibilityRecord({
    fileKey: key,
    fileUrl: params.fileUrl,
    fileId: params.fileId ?? params.id ?? null,
  });
  if (record) {
    return record.visibleToClient;
  }

  if (isIntrinsicInternalFile({ fileKey: key, fileUrl: params.fileUrl, category: params.category })) {
    return false;
  }

  return true;
}

/** Filters an array of clientFiles records down to strictly client-visible items. */
export async function filterFilesVisibleToClient<
  T extends {
    id?: number | null;
    fileKey?: string | null;
    fileUrl?: string | null;
    category?: string | null;
    visibleToClient?: boolean | number | null;
  }
>(files: T[]): Promise<T[]> {
  if (!Array.isArray(files) || files.length === 0) return [];
  const results: T[] = [];
  for (const f of files) {
    const allowed = await isFileVisibleToClient({
      id: f.id,
      fileKey: f.fileKey,
      fileUrl: f.fileUrl,
      category: f.category,
      visibleToClient: f.visibleToClient,
    });
    if (allowed) {
      results.push(f);
    }
  }
  return results;
}
