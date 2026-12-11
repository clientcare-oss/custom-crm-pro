/**
 * server/db/mediaLibrary.ts
 *
 * Company-specific Media Library persistence layer (PG-010-MED).
 * - Strictly isolated by `company_id` across all queries and mutations.
 * - Keeps Student Document Vault records (`clientFiles`, `client-files/*`,
 *   `vault_scan_sessions`) completely outside the shared gallery.
 * - Uses immutable `public_id` + `/api/media/asset/:publicId` so moving or
 *   renaming an asset NEVER breaks any existing email, template, agreement cover,
 *   or parent portal reference.
 * - Reuses existing Waypoint storage (`storagePut` / `file_blobs` + chunked D1
 *   `vault_file_chunks` for larger assets + R2 + local `uploads/`).
 */

import crypto from "crypto";
import fs from "fs";
import path from "path";
import { queryCloudflareD1, getLocalDbClient } from "../_core/d1Client";
import { storagePut } from "../storage";
import { uploadToR2, downloadFromR2, getR2Config } from "../_core/r2Client";

export const DEFAULT_MEDIA_COMPANY_ID = "waypoint-advocates";
const MAX_SINGLE_D1_BLOB_BYTES = 620 * 1024;
const MEDIA_CHUNK_BYTES = 512 * 1024;
export const MAX_MEDIA_UPLOAD_BYTES = 20 * 1024 * 1024; // 20 MB per asset

export type MediaAssetKind = "image" | "document";
export type MediaEntityType = "agreement_template" | "agreement" | "email_template";
export type MediaEntityRole = "cover" | "attachment";
export type MediaOverrideMode = "inherit" | "override" | "none";
export type MediaPortalVisibilityOverride = "inherit" | "show" | "hide";
export const MEDIA_CROP_PRESETS = [
  "cover_16_9",
  "cover_3_2",
  "email_banner",
  "square",
  "natural",
] as const;
export type MediaCropPreset = (typeof MEDIA_CROP_PRESETS)[number];

export interface MediaFolderRecord {
  id: number;
  companyId: string;
  parentFolderId: number | null;
  name: string;
  createdBy: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface MediaAssetRecord {
  id: number;
  publicId: string;
  companyId: string;
  folderId: number | null;
  name: string;
  originalFileName: string;
  mimeType: string;
  assetKind: MediaAssetKind;
  fileSize: number;
  width: number | null;
  height: number | null;
  storageKey: string;
  /** Stable immutable URL that survives asset rename and folder move */
  url: string;
  uploadedBy: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface MediaEntityLinkRecord {
  id: number;
  companyId: string;
  entityType: MediaEntityType;
  entityId: number;
  role: MediaEntityRole;
  assetPublicId: string;
  showInParentPortal: boolean;
  overrideMode: MediaOverrideMode;
  portalVisibilityOverride: MediaPortalVisibilityOverride;
  cropPreset: MediaCropPreset;
  sortOrder: number;
  updatedBy: number | null;
  updatedAt: string;
}

export interface ResolvedCoverConfig {
  source: "agreement_override" | "template_default" | "none";
  asset: MediaAssetRecord | null;
  assetPublicId: string | null;
  assetUrl: string | null;
  showInParentPortal: boolean;
  overrideMode: MediaOverrideMode;
  portalVisibilityOverride: MediaPortalVisibilityOverride;
  cropPreset: MediaCropPreset;
  templateDefaultAsset: MediaAssetRecord | null;
  templateDefaultShowInPortal: boolean;
}

export function buildStableMediaAssetUrl(publicId: string): string {
  return `/api/media/asset/${encodeURIComponent(publicId)}`;
}

export function sanitizeCompanyId(raw?: string | null): string {
  const cleaned = String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  return cleaned || DEFAULT_MEDIA_COMPANY_ID;
}

export function resolveMediaCompanyId(ctx?: {
  user?: Record<string, any> | null;
  staffAccess?: Record<string, any> | null;
  req?: { headers?: Record<string, any> | { get?: (k: string) => string | null } } | null;
}): string {
  const explicitFromUser = ctx?.user?.companyId || ctx?.user?.organizationId || ctx?.user?.tenantId;
  if (explicitFromUser) return sanitizeCompanyId(String(explicitFromUser));

  const explicitFromStaff =
    ctx?.staffAccess?.companyId ||
    ctx?.staffAccess?.organizationId ||
    ctx?.staffAccess?.tenantId;
  if (explicitFromStaff) return sanitizeCompanyId(String(explicitFromStaff));

  const headers = ctx?.req?.headers;
  if (headers) {
    const hVal =
      typeof (headers as any).get === "function"
        ? (headers as any).get("x-waypoint-company-id")
        : (headers as Record<string, any>)["x-waypoint-company-id"];
    if (hVal) return sanitizeCompanyId(String(hVal));
  }

  return DEFAULT_MEDIA_COMPANY_ID;
}

export function inferAssetKind(mimeType: string, fileName: string): MediaAssetKind {
  const m = String(mimeType || "").toLowerCase();
  const ext = path.extname(fileName || "").toLowerCase();
  if (
    m.startsWith("image/") ||
    [".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg", ".avif"].includes(ext)
  ) {
    return "image";
  }
  return "document";
}

export function sanitizeMediaDisplayName(rawName: string, fallback = "Untitled File"): string {
  const trimmed = String(rawName || "")
    .replace(/[\\/:*?"<>|\r\n\t]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return (trimmed || fallback).slice(0, 180);
}

// ── Runtime DDL & Dual-Engine SQL Execution (D1 + SQLite + Vitest In-Memory) ─

const MEDIA_LIBRARY_DDL: string[] = [
  `CREATE TABLE IF NOT EXISTS media_library_folders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id TEXT NOT NULL DEFAULT 'waypoint-advocates',
    parent_folder_id INTEGER DEFAULT NULL,
    name TEXT NOT NULL,
    created_by INTEGER DEFAULT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE INDEX IF NOT EXISTS idx_media_folders_company_parent
    ON media_library_folders(company_id, parent_folder_id)`,
  `CREATE TABLE IF NOT EXISTS media_library_assets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    public_id TEXT NOT NULL UNIQUE,
    company_id TEXT NOT NULL DEFAULT 'waypoint-advocates',
    folder_id INTEGER DEFAULT NULL,
    name TEXT NOT NULL,
    original_file_name TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    asset_kind TEXT NOT NULL DEFAULT 'image',
    file_size INTEGER NOT NULL DEFAULT 0,
    width INTEGER DEFAULT NULL,
    height INTEGER DEFAULT NULL,
    storage_key TEXT NOT NULL,
    uploaded_by INTEGER DEFAULT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE INDEX IF NOT EXISTS idx_media_assets_company_folder
    ON media_library_assets(company_id, folder_id)`,
  `CREATE INDEX IF NOT EXISTS idx_media_assets_company_name
    ON media_library_assets(company_id, name)`,
  `CREATE TABLE IF NOT EXISTS media_library_entity_links (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id TEXT NOT NULL DEFAULT 'waypoint-advocates',
    entity_type TEXT NOT NULL,
    entity_id INTEGER NOT NULL,
    role TEXT NOT NULL,
    asset_public_id TEXT NOT NULL,
    show_in_parent_portal INTEGER NOT NULL DEFAULT 1,
    override_mode TEXT NOT NULL DEFAULT 'inherit',
    portal_visibility_override TEXT NOT NULL DEFAULT 'inherit',
    crop_preset TEXT NOT NULL DEFAULT 'cover_16_9',
    sort_order INTEGER NOT NULL DEFAULT 0,
    updated_by INTEGER DEFAULT NULL,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_media_entity_links_unique
    ON media_library_entity_links(company_id, entity_type, entity_id, role, asset_public_id)`,
  `CREATE INDEX IF NOT EXISTS idx_media_entity_links_lookup
    ON media_library_entity_links(company_id, entity_type, entity_id, role)`,
  `CREATE TABLE IF NOT EXISTS file_blobs (
    key TEXT PRIMARY KEY,
    mime_type TEXT NOT NULL,
    base64_data TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS vault_file_chunks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    file_key TEXT NOT NULL,
    scan_session_id TEXT NOT NULL,
    student_contact_id INTEGER NOT NULL DEFAULT 0,
    chunk_index INTEGER NOT NULL,
    total_chunks INTEGER NOT NULL,
    total_bytes INTEGER NOT NULL DEFAULT 0,
    mime_type TEXT NOT NULL DEFAULT 'application/octet-stream',
    data_b64 TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_vault_file_chunks_key_idx
    ON vault_file_chunks(file_key, chunk_index)`,
];

function isVitestWithoutCfDb(): boolean {
  return (
    (process.env.NODE_ENV === "test" || Boolean(process.env.VITEST)) &&
    !(globalThis as any).__CF_ENV_DB__
  );
}

let tablesEnsured = false;

async function execMediaSql(sql: string, params: unknown[] = []): Promise<any[]> {
  const cfDb = (globalThis as any).__CF_ENV_DB__;
  if (cfDb) {
    const stmt = cfDb.prepare(sql);
    const bound = params.length > 0 ? stmt.bind(...params) : stmt;
    const isSelect = /^\s*(SELECT|PRAGMA|WITH)\b/i.test(sql);
    if (isSelect) {
      const res = await bound.all();
      return Array.isArray(res?.results) ? res.results : [];
    }
    await bound.run();
    return [];
  }

  const localDb = await getLocalDbClient();
  if (localDb) {
    const res = await localDb.execute({ sql, args: params as any[] });
    return Array.isArray(res?.rows) ? res.rows : [];
  }

  return await queryCloudflareD1(sql, params);
}

export async function ensureMediaLibraryTables(): Promise<void> {
  if (tablesEnsured || isVitestWithoutCfDb()) return;
  for (const ddl of MEDIA_LIBRARY_DDL) {
    try {
      await execMediaSql(ddl);
    } catch (err) {
      console.warn("[MediaLibrary] DDL warning:", err);
    }
  }
  tablesEnsured = true;
}

// ── In-Memory Stores (Fast Vitest execution + runtime write-through cache) ──

let memFolderSeq = 1;
let memAssetSeq = 1;
let memLinkSeq = 1;
const memFolders = new Map<number, MediaFolderRecord>();
const memAssetsByPublicId = new Map<string, MediaAssetRecord>();
const memLinks = new Map<number, MediaEntityLinkRecord>();
const memBinariesByStorageKey = new Map<string, { data: Buffer; mimeType: string }>();

export function __resetMediaLibraryMemoryForTests(): void {
  memFolderSeq = 1;
  memAssetSeq = 1;
  memLinkSeq = 1;
  memFolders.clear();
  memAssetsByPublicId.clear();
  memLinks.clear();
  memBinariesByStorageKey.clear();
}

export function setMediaAssetBinaryMemoryForTests(
  storageKey: string,
  data: Buffer,
  mimeType: string
): void {
  memBinariesByStorageKey.set(storageKey, { data, mimeType });
}

function mapFolderRow(r: any): MediaFolderRecord {
  return {
    id: Number(r.id),
    companyId: String(r.company_id || DEFAULT_MEDIA_COMPANY_ID),
    parentFolderId: r.parent_folder_id != null ? Number(r.parent_folder_id) : null,
    name: String(r.name || "Untitled Folder"),
    createdBy: r.created_by != null ? Number(r.created_by) : null,
    createdAt: String(r.created_at || new Date().toISOString()),
    updatedAt: String(r.updated_at || new Date().toISOString()),
  };
}

function mapAssetRow(r: any): MediaAssetRecord {
  const publicId = String(r.public_id);
  return {
    id: Number(r.id),
    publicId,
    companyId: String(r.company_id || DEFAULT_MEDIA_COMPANY_ID),
    folderId: r.folder_id != null ? Number(r.folder_id) : null,
    name: String(r.name || r.original_file_name || "Untitled"),
    originalFileName: String(r.original_file_name || r.name || "file"),
    mimeType: String(r.mime_type || "application/octet-stream"),
    assetKind: (r.asset_kind === "image" ? "image" : "document") as MediaAssetKind,
    fileSize: Number(r.file_size || 0),
    width: r.width != null ? Number(r.width) : null,
    height: r.height != null ? Number(r.height) : null,
    storageKey: String(r.storage_key || ""),
    url: buildStableMediaAssetUrl(publicId),
    uploadedBy: r.uploaded_by != null ? Number(r.uploaded_by) : null,
    createdAt: String(r.created_at || new Date().toISOString()),
    updatedAt: String(r.updated_at || new Date().toISOString()),
  };
}

function mapLinkRow(r: any): MediaEntityLinkRecord {
  return {
    id: Number(r.id),
    companyId: String(r.company_id || DEFAULT_MEDIA_COMPANY_ID),
    entityType: String(r.entity_type) as MediaEntityType,
    entityId: Number(r.entity_id),
    role: String(r.role) as MediaEntityRole,
    assetPublicId: String(r.asset_public_id || ""),
    showInParentPortal: Number(r.show_in_parent_portal ?? 1) === 1,
    overrideMode: (r.override_mode || "inherit") as MediaOverrideMode,
    portalVisibilityOverride: (r.portal_visibility_override || "inherit") as MediaPortalVisibilityOverride,
    cropPreset: (r.crop_preset || "cover_16_9") as MediaCropPreset,
    sortOrder: Number(r.sort_order || 0),
    updatedBy: r.updated_by != null ? Number(r.updated_by) : null,
    updatedAt: String(r.updated_at || new Date().toISOString()),
  };
}

// ── Binary Storage Helpers (Reusing existing file_blobs / vault_file_chunks / R2 / uploads) ─

export async function persistMediaAssetBinary(params: {
  storageKey: string;
  publicId: string;
  data: Buffer;
  mimeType: string;
}): Promise<void> {
  const cleanKey = params.storageKey.replace(/^\/+/, "");
  if (!cleanKey.startsWith("media-library/")) {
    throw new Error("Invalid Media Library storage key prefix.");
  }

  memBinariesByStorageKey.set(cleanKey, { data: params.data, mimeType: params.mimeType });
  if (isVitestWithoutCfDb()) return;

  await ensureMediaLibraryTables();

  // 1. Local disk `uploads/<key>` (Express dev)
  try {
    const uploadsRoot = path.resolve(process.cwd(), "uploads");
    const targetPath = path.resolve(uploadsRoot, cleanKey);
    if (targetPath.startsWith(uploadsRoot + path.sep)) {
      fs.mkdirSync(path.dirname(targetPath), { recursive: true });
      fs.writeFileSync(targetPath, params.data);
    }
  } catch {}

  // 2. R2 object store when configured
  if (getR2Config().configured) {
    try {
      await uploadToR2(cleanKey, params.data, params.mimeType);
    } catch (err) {
      console.warn("[MediaLibrary] R2 upload warning:", err);
    }
  }

  // 3. D1/SQLite persistence (file_blobs for <= 620 KB, chunked vault_file_chunks for larger files!)
  if (params.data.length <= MAX_SINGLE_D1_BLOB_BYTES) {
    try {
      await storagePut(cleanKey, params.data, params.mimeType);
      // Note: storagePut appends a hash suffix, so ALSO store under exact deterministic cleanKey in file_blobs
      await execMediaSql(
        `INSERT INTO file_blobs (key, mime_type, base64_data) VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET base64_data = excluded.base64_data, mime_type = excluded.mime_type`,
        [cleanKey, params.mimeType, params.data.toString("base64")]
      );
    } catch (err) {
      console.warn("[MediaLibrary] D1 file_blobs persist warning:", err);
    }
  } else {
    const totalChunks = Math.max(1, Math.ceil(params.data.length / MEDIA_CHUNK_BYTES));
    const nowIso = new Date().toISOString();
    for (let idx = 0; idx < totalChunks; idx++) {
      const slice = params.data.subarray(
        idx * MEDIA_CHUNK_BYTES,
        Math.min(params.data.length, (idx + 1) * MEDIA_CHUNK_BYTES)
      );
      await execMediaSql(
        `INSERT INTO vault_file_chunks (
          file_key, scan_session_id, student_contact_id, chunk_index, total_chunks,
          total_bytes, mime_type, data_b64, created_at
        ) VALUES (?, ?, 0, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(file_key, chunk_index) DO UPDATE SET
          data_b64 = excluded.data_b64,
          total_chunks = excluded.total_chunks,
          total_bytes = excluded.total_bytes`,
        [
          cleanKey,
          `media:${params.publicId}`,
          idx,
          totalChunks,
          params.data.length,
          params.mimeType,
          slice.toString("base64"),
          nowIso,
        ]
      );
    }
  }
}

export async function readMediaAssetBinary(
  storageKey: string
): Promise<{ data: Buffer; mimeType: string } | null> {
  const cleanKey = String(storageKey || "").replace(/^\/+/, "");
  if (!cleanKey.startsWith("media-library/")) {
    // Hard boundary: NEVER read student Vault or arbitrary paths through Media Library!
    return null;
  }

  const mem = memBinariesByStorageKey.get(cleanKey);
  if (mem) return mem;
  if (isVitestWithoutCfDb()) return null;

  await ensureMediaLibraryTables();

  // 1. Local disk (Express dev)
  try {
    const uploadsRoot = path.resolve(process.cwd(), "uploads");
    const targetPath = path.resolve(uploadsRoot, cleanKey);
    if (targetPath.startsWith(uploadsRoot + path.sep) && fs.existsSync(targetPath)) {
      const data = fs.readFileSync(targetPath);
      return { data, mimeType: "application/octet-stream" };
    }
  } catch {}

  // 2. D1 `file_blobs`
  try {
    const rows = await execMediaSql(
      `SELECT mime_type, base64_data FROM file_blobs WHERE key = ? LIMIT 1`,
      [cleanKey]
    );
    if (rows.length > 0 && rows[0].base64_data) {
      const buf = Buffer.from(String(rows[0].base64_data), "base64");
      const mime = String(rows[0].mime_type || "application/octet-stream");
      memBinariesByStorageKey.set(cleanKey, { data: buf, mimeType: mime });
      return { data: buf, mimeType: mime };
    }
  } catch {}

  // 3. Chunked D1 `vault_file_chunks`
  try {
    const chunks = await execMediaSql(
      `SELECT chunk_index, mime_type, data_b64 FROM vault_file_chunks WHERE file_key = ? ORDER BY chunk_index ASC`,
      [cleanKey]
    );
    if (chunks.length > 0) {
      const parts = chunks.map((c: any) => Buffer.from(String(c.data_b64 || ""), "base64"));
      const buf = Buffer.concat(parts);
      const mime = String(chunks[0].mime_type || "application/octet-stream");
      memBinariesByStorageKey.set(cleanKey, { data: buf, mimeType: mime });
      return { data: buf, mimeType: mime };
    }
  } catch {}

  // 4. R2 fallback
  if (getR2Config().configured) {
    try {
      const r2Buf = await downloadFromR2(cleanKey);
      if (r2Buf && r2Buf.length > 0) {
        return { data: r2Buf, mimeType: "application/octet-stream" };
      }
    } catch {}
  }

  return null;
}

// ── Folder CRUD (Company-Isolated, Supports Nested Subfolders) ──────────────

export async function listMediaFolders(companyId: string): Promise<MediaFolderRecord[]> {
  const cid = sanitizeCompanyId(companyId);
  if (isVitestWithoutCfDb()) {
    return Array.from(memFolders.values())
      .filter((f) => f.companyId === cid)
      .sort((a, b) => a.name.localeCompare(b.name));
  }
  await ensureMediaLibraryTables();
  const rows = await execMediaSql(
    `SELECT * FROM media_library_folders WHERE company_id = ? ORDER BY name ASC`,
    [cid]
  );
  return rows.map(mapFolderRow);
}

export async function getMediaFolderById(
  companyId: string,
  folderId: number
): Promise<MediaFolderRecord | null> {
  const cid = sanitizeCompanyId(companyId);
  if (isVitestWithoutCfDb()) {
    const f = memFolders.get(folderId);
    return f && f.companyId === cid ? f : null;
  }
  await ensureMediaLibraryTables();
  const rows = await execMediaSql(
    `SELECT * FROM media_library_folders WHERE id = ? AND company_id = ? LIMIT 1`,
    [folderId, cid]
  );
  return rows.length > 0 ? mapFolderRow(rows[0]) : null;
}

export async function createMediaFolder(params: {
  companyId: string;
  name: string;
  parentFolderId?: number | null;
  createdBy?: number | null;
}): Promise<MediaFolderRecord> {
  const cid = sanitizeCompanyId(params.companyId);
  const name = sanitizeMediaDisplayName(params.name, "New Folder");
  const parentId = params.parentFolderId ?? null;

  if (parentId !== null) {
    const parent = await getMediaFolderById(cid, parentId);
    if (!parent) {
      throw new Error("Parent folder not found in this company's Media Library.");
    }
  }

  const nowIso = new Date().toISOString();
  if (isVitestWithoutCfDb()) {
    const rec: MediaFolderRecord = {
      id: memFolderSeq++,
      companyId: cid,
      parentFolderId: parentId,
      name,
      createdBy: params.createdBy ?? null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    memFolders.set(rec.id, rec);
    return rec;
  }

  await ensureMediaLibraryTables();
  await execMediaSql(
    `INSERT INTO media_library_folders (company_id, parent_folder_id, name, created_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [cid, parentId, name, params.createdBy ?? null, nowIso, nowIso]
  );
  const rows = await execMediaSql(
    `SELECT * FROM media_library_folders WHERE company_id = ? AND name = ? ORDER BY id DESC LIMIT 1`,
    [cid, name]
  );
  return mapFolderRow(rows[0]);
}

export async function renameMediaFolder(params: {
  companyId: string;
  folderId: number;
  name: string;
}): Promise<MediaFolderRecord> {
  const cid = sanitizeCompanyId(params.companyId);
  const existing = await getMediaFolderById(cid, params.folderId);
  if (!existing) throw new Error("Folder not found in this company's Media Library.");
  const nextName = sanitizeMediaDisplayName(params.name, existing.name);
  const nowIso = new Date().toISOString();

  if (isVitestWithoutCfDb()) {
    const updated = { ...existing, name: nextName, updatedAt: nowIso };
    memFolders.set(existing.id, updated);
    return updated;
  }

  await ensureMediaLibraryTables();
  await execMediaSql(
    `UPDATE media_library_folders SET name = ?, updated_at = ? WHERE id = ? AND company_id = ?`,
    [nextName, nowIso, params.folderId, cid]
  );
  return { ...existing, name: nextName, updatedAt: nowIso };
}

export async function deleteMediaFolder(params: {
  companyId: string;
  folderId: number;
}): Promise<{ deleted: boolean; reassignedToParentId: number | null }> {
  const cid = sanitizeCompanyId(params.companyId);
  const existing = await getMediaFolderById(cid, params.folderId);
  if (!existing) throw new Error("Folder not found in this company's Media Library.");
  const targetParent = existing.parentFolderId ?? null;
  const nowIso = new Date().toISOString();

  // Safely reparent child folders and assets to the deleted folder's parent (NEVER orphan or delete live assets!)
  if (isVitestWithoutCfDb()) {
    for (const f of Array.from(memFolders.values())) {
      if (f.companyId === cid && f.parentFolderId === existing.id) {
        memFolders.set(f.id, { ...f, parentFolderId: targetParent, updatedAt: nowIso });
      }
    }
    for (const a of Array.from(memAssetsByPublicId.values())) {
      if (a.companyId === cid && a.folderId === existing.id) {
        memAssetsByPublicId.set(a.publicId, { ...a, folderId: targetParent, updatedAt: nowIso });
      }
    }
    memFolders.delete(existing.id);
    return { deleted: true, reassignedToParentId: targetParent };
  }

  await ensureMediaLibraryTables();
  await execMediaSql(
    `UPDATE media_library_folders SET parent_folder_id = ?, updated_at = ? WHERE company_id = ? AND parent_folder_id = ?`,
    [targetParent, nowIso, cid, existing.id]
  );
  await execMediaSql(
    `UPDATE media_library_assets SET folder_id = ?, updated_at = ? WHERE company_id = ? AND folder_id = ?`,
    [targetParent, nowIso, cid, existing.id]
  );
  await execMediaSql(
    `DELETE FROM media_library_folders WHERE id = ? AND company_id = ?`,
    [existing.id, cid]
  );
  return { deleted: true, reassignedToParentId: targetParent };
}

// ── Asset CRUD (Company-Isolated, Immutable Public ID, Rename & Move Safe) ──

export async function createMediaAsset(params: {
  companyId: string;
  folderId?: number | null;
  fileName: string;
  mimeType: string;
  data: Buffer;
  width?: number | null;
  height?: number | null;
  uploadedBy?: number | null;
}): Promise<MediaAssetRecord> {
  const cid = sanitizeCompanyId(params.companyId);
  if (params.data.length === 0) {
    throw new Error("Uploaded file is empty.");
  }
  if (params.data.length > MAX_MEDIA_UPLOAD_BYTES) {
    throw new Error(`File exceeds maximum Media Library size (${Math.round(MAX_MEDIA_UPLOAD_BYTES / (1024 * 1024))} MB).`);
  }

  const folderId = params.folderId ?? null;
  if (folderId !== null) {
    const folder = await getMediaFolderById(cid, folderId);
    if (!folder) {
      throw new Error("Target folder not found in this company's Media Library.");
    }
  }

  const safeName = sanitizeMediaDisplayName(params.fileName, "Uploaded File");
  const ext = (path.extname(safeName).replace(/[^a-zA-Z0-9.]/g, "") || ".bin").toLowerCase();
  const publicId = `med_${crypto.randomBytes(12).toString("hex")}`;
  const storageKey = `media-library/${cid}/${publicId}${ext}`;
  const assetKind = inferAssetKind(params.mimeType, safeName);
  const nowIso = new Date().toISOString();

  await persistMediaAssetBinary({
    storageKey,
    publicId,
    data: params.data,
    mimeType: params.mimeType || "application/octet-stream",
  });

  if (isVitestWithoutCfDb()) {
    const rec: MediaAssetRecord = {
      id: memAssetSeq++,
      publicId,
      companyId: cid,
      folderId,
      name: safeName,
      originalFileName: safeName,
      mimeType: params.mimeType || "application/octet-stream",
      assetKind,
      fileSize: params.data.length,
      width: params.width ?? null,
      height: params.height ?? null,
      storageKey,
      url: buildStableMediaAssetUrl(publicId),
      uploadedBy: params.uploadedBy ?? null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    memAssetsByPublicId.set(publicId, rec);
    return rec;
  }

  await ensureMediaLibraryTables();
  await execMediaSql(
    `INSERT INTO media_library_assets (
      public_id, company_id, folder_id, name, original_file_name, mime_type,
      asset_kind, file_size, width, height, storage_key, uploaded_by, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      publicId,
      cid,
      folderId,
      safeName,
      safeName,
      params.mimeType || "application/octet-stream",
      assetKind,
      params.data.length,
      params.width ?? null,
      params.height ?? null,
      storageKey,
      params.uploadedBy ?? null,
      nowIso,
      nowIso,
    ]
  );

  const rows = await execMediaSql(
    `SELECT * FROM media_library_assets WHERE public_id = ? LIMIT 1`,
    [publicId]
  );
  const mapped = mapAssetRow(rows[0]);
  memAssetsByPublicId.set(mapped.publicId, mapped);
  return mapped;
}

export async function listMediaAssets(params: {
  companyId: string;
  folderId?: number | null;
  includeAllFolders?: boolean;
  search?: string;
  kind?: "all" | MediaAssetKind;
}): Promise<MediaAssetRecord[]> {
  const cid = sanitizeCompanyId(params.companyId);
  const searchNorm = String(params.search || "").trim().toLowerCase();
  const kindFilter = params.kind && params.kind !== "all" ? params.kind : null;

  let all: MediaAssetRecord[];
  if (isVitestWithoutCfDb()) {
    all = Array.from(memAssetsByPublicId.values()).filter((a) => a.companyId === cid);
  } else {
    await ensureMediaLibraryTables();
    const rows = await execMediaSql(
      `SELECT * FROM media_library_assets WHERE company_id = ? ORDER BY created_at DESC, id DESC`,
      [cid]
    );
    all = rows.map(mapAssetRow);
  }

  return all
    .filter((a) => {
      // Defensive Student Vault exclusion — NEVER allow non-media-library keys into the shared gallery
      if (!a.storageKey.startsWith(`media-library/${cid}/`)) return false;
      if (kindFilter && a.assetKind !== kindFilter) return false;
      if (searchNorm) {
        return (
          a.name.toLowerCase().includes(searchNorm) ||
          a.originalFileName.toLowerCase().includes(searchNorm)
        );
      }
      if (!params.includeAllFolders) {
        const targetFolder = params.folderId ?? null;
        return a.folderId === targetFolder;
      }
      return true;
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id);
}

export async function getMediaAssetByPublicId(
  publicId: string,
  companyId?: string
): Promise<MediaAssetRecord | null> {
  const pid = String(publicId || "").trim();
  if (!pid) return null;

  let found: MediaAssetRecord | null = null;
  if (isVitestWithoutCfDb()) {
    found = memAssetsByPublicId.get(pid) || null;
  } else {
    await ensureMediaLibraryTables();
    const rows = await execMediaSql(
      `SELECT * FROM media_library_assets WHERE public_id = ? LIMIT 1`,
      [pid]
    );
    if (rows.length > 0) {
      found = mapAssetRow(rows[0]);
      memAssetsByPublicId.set(found.publicId, found);
    }
  }

  if (!found) return null;
  if (companyId && found.companyId !== sanitizeCompanyId(companyId)) {
    return null; // Strict company isolation!
  }
  return found;
}

export async function renameMediaAsset(params: {
  companyId: string;
  publicId: string;
  name: string;
}): Promise<MediaAssetRecord> {
  const cid = sanitizeCompanyId(params.companyId);
  const existing = await getMediaAssetByPublicId(params.publicId, cid);
  if (!existing) {
    throw new Error("Media asset not found in this company's Media Library.");
  }
  const nextName = sanitizeMediaDisplayName(params.name, existing.name);
  const nowIso = new Date().toISOString();

  // NOTE: `publicId`, `storageKey`, and `url` are IMMUTABLE — renaming preserves 100% of existing uses!
  if (isVitestWithoutCfDb()) {
    const updated = { ...existing, name: nextName, updatedAt: nowIso };
    memAssetsByPublicId.set(existing.publicId, updated);
    return updated;
  }

  await ensureMediaLibraryTables();
  await execMediaSql(
    `UPDATE media_library_assets SET name = ?, updated_at = ? WHERE public_id = ? AND company_id = ?`,
    [nextName, nowIso, existing.publicId, cid]
  );
  const updated = { ...existing, name: nextName, updatedAt: nowIso };
  memAssetsByPublicId.set(updated.publicId, updated);
  return updated;
}

export async function moveMediaAsset(params: {
  companyId: string;
  publicId: string;
  targetFolderId: number | null;
}): Promise<MediaAssetRecord> {
  const cid = sanitizeCompanyId(params.companyId);
  const existing = await getMediaAssetByPublicId(params.publicId, cid);
  if (!existing) {
    throw new Error("Media asset not found in this company's Media Library.");
  }
  if (params.targetFolderId !== null) {
    const destFolder = await getMediaFolderById(cid, params.targetFolderId);
    if (!destFolder) {
      throw new Error("Destination folder not found in this company's Media Library.");
    }
  }

  const nowIso = new Date().toISOString();

  // NOTE: `publicId`, `storageKey`, and `url` are IMMUTABLE — moving preserves 100% of existing uses!
  if (isVitestWithoutCfDb()) {
    const updated = { ...existing, folderId: params.targetFolderId, updatedAt: nowIso };
    memAssetsByPublicId.set(existing.publicId, updated);
    return updated;
  }

  await ensureMediaLibraryTables();
  await execMediaSql(
    `UPDATE media_library_assets SET folder_id = ?, updated_at = ? WHERE public_id = ? AND company_id = ?`,
    [params.targetFolderId, nowIso, existing.publicId, cid]
  );
  const updated = { ...existing, folderId: params.targetFolderId, updatedAt: nowIso };
  memAssetsByPublicId.set(updated.publicId, updated);
  return updated;
}

export async function deleteMediaAsset(params: {
  companyId: string;
  publicId: string;
}): Promise<{ deleted: boolean }> {
  const cid = sanitizeCompanyId(params.companyId);
  const existing = await getMediaAssetByPublicId(params.publicId, cid);
  if (!existing) {
    throw new Error("Media asset not found in this company's Media Library.");
  }

  if (isVitestWithoutCfDb()) {
    memAssetsByPublicId.delete(existing.publicId);
    memBinariesByStorageKey.delete(existing.storageKey);
    for (const [id, link] of Array.from(memLinks.entries())) {
      if (link.companyId === cid && link.assetPublicId === existing.publicId) {
        memLinks.delete(id);
      }
    }
    return { deleted: true };
  }

  await ensureMediaLibraryTables();
  await execMediaSql(
    `DELETE FROM media_library_entity_links WHERE company_id = ? AND asset_public_id = ?`,
    [cid, existing.publicId]
  );
  await execMediaSql(
    `DELETE FROM media_library_assets WHERE public_id = ? AND company_id = ?`,
    [existing.publicId, cid]
  );
  memAssetsByPublicId.delete(existing.publicId);
  return { deleted: true };
}

export async function countMediaAssetUsages(
  companyId: string,
  publicId: string
): Promise<number> {
  const cid = sanitizeCompanyId(companyId);
  if (isVitestWithoutCfDb()) {
    return Array.from(memLinks.values()).filter(
      (l) => l.companyId === cid && l.assetPublicId === publicId
    ).length;
  }
  await ensureMediaLibraryTables();
  const rows = await execMediaSql(
    `SELECT COUNT(*) AS cnt FROM media_library_entity_links WHERE company_id = ? AND asset_public_id = ?`,
    [cid, publicId]
  );
  return Number(rows?.[0]?.cnt || 0);
}

// ── Entity Links: Contract Template Covers, Agreement Overrides & Template Attachments ─

export async function getEntityMediaLinks(params: {
  companyId: string;
  entityType: MediaEntityType;
  entityId: number;
  role: MediaEntityRole;
}): Promise<MediaEntityLinkRecord[]> {
  const cid = sanitizeCompanyId(params.companyId);
  if (isVitestWithoutCfDb()) {
    return Array.from(memLinks.values())
      .filter(
        (l) =>
          l.companyId === cid &&
          l.entityType === params.entityType &&
          l.entityId === params.entityId &&
          l.role === params.role
      )
      .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
  }
  await ensureMediaLibraryTables();
  const rows = await execMediaSql(
    `SELECT * FROM media_library_entity_links
     WHERE company_id = ? AND entity_type = ? AND entity_id = ? AND role = ?
     ORDER BY sort_order ASC, id ASC`,
    [cid, params.entityType, params.entityId, params.role]
  );
  return rows.map(mapLinkRow);
}

export async function setContractTemplateCover(params: {
  companyId: string;
  templateId: number;
  assetPublicId: string | null;
  showInParentPortal?: boolean;
  cropPreset?: MediaCropPreset;
  updatedBy?: number | null;
}): Promise<ResolvedCoverConfig> {
  const cid = sanitizeCompanyId(params.companyId);
  const show = params.showInParentPortal ?? true;
  const crop = params.cropPreset || "cover_16_9";
  const nowIso = new Date().toISOString();

  if (params.assetPublicId) {
    const asset = await getMediaAssetByPublicId(params.assetPublicId, cid);
    if (!asset) {
      throw new Error("Selected cover image does not belong to this company's Media Library.");
    }
  }

  if (isVitestWithoutCfDb()) {
    for (const [id, l] of Array.from(memLinks.entries())) {
      if (l.companyId === cid && l.entityType === "agreement_template" && l.entityId === params.templateId && l.role === "cover") {
        memLinks.delete(id);
      }
    }
    if (params.assetPublicId) {
      const rec: MediaEntityLinkRecord = {
        id: memLinkSeq++,
        companyId: cid,
        entityType: "agreement_template",
        entityId: params.templateId,
        role: "cover",
        assetPublicId: params.assetPublicId,
        showInParentPortal: show,
        overrideMode: "override",
        portalVisibilityOverride: show ? "show" : "hide",
        cropPreset: crop,
        sortOrder: 0,
        updatedBy: params.updatedBy ?? null,
        updatedAt: nowIso,
      };
      memLinks.set(rec.id, rec);
    }
  } else {
    await ensureMediaLibraryTables();
    await execMediaSql(
      `DELETE FROM media_library_entity_links
       WHERE company_id = ? AND entity_type = 'agreement_template' AND entity_id = ? AND role = 'cover'`,
      [cid, params.templateId]
    );
    if (params.assetPublicId) {
      await execMediaSql(
        `INSERT INTO media_library_entity_links (
          company_id, entity_type, entity_id, role, asset_public_id,
          show_in_parent_portal, override_mode, portal_visibility_override,
          crop_preset, sort_order, updated_by, updated_at
        ) VALUES (?, 'agreement_template', ?, 'cover', ?, ?, 'override', ?, ?, 0, ?, ?)`,
        [cid, params.templateId, params.assetPublicId, show ? 1 : 0, show ? "show" : "hide", crop, params.updatedBy ?? null, nowIso]
      );
    }
  }

  return await resolveAgreementCover({ companyId: cid, templateId: params.templateId });
}

export async function setAgreementCoverOverride(params: {
  companyId: string;
  agreementId: number;
  templateId?: number | null;
  overrideMode: MediaOverrideMode;
  assetPublicId?: string | null;
  portalVisibilityOverride?: MediaPortalVisibilityOverride;
  cropPreset?: MediaCropPreset;
  updatedBy?: number | null;
}): Promise<ResolvedCoverConfig> {
  const cid = sanitizeCompanyId(params.companyId);
  const nowIso = new Date().toISOString();
  const mode = params.overrideMode;
  const portalVis = params.portalVisibilityOverride || "inherit";
  const crop = params.cropPreset || "cover_16_9";
  const assetKey = mode === "override" ? String(params.assetPublicId || "") : "";

  if (mode === "override") {
    if (!assetKey) {
      throw new Error("Please select an image from the Media Library when overriding an agreement cover.");
    }
    const asset = await getMediaAssetByPublicId(assetKey, cid);
    if (!asset) {
      throw new Error("Selected cover image does not belong to this company's Media Library.");
    }
  }

  if (isVitestWithoutCfDb()) {
    for (const [id, l] of Array.from(memLinks.entries())) {
      if (l.companyId === cid && l.entityType === "agreement" && l.entityId === params.agreementId && l.role === "cover") {
        memLinks.delete(id);
      }
    }
    if (mode !== "inherit" || portalVis !== "inherit") {
      const rec: MediaEntityLinkRecord = {
        id: memLinkSeq++,
        companyId: cid,
        entityType: "agreement",
        entityId: params.agreementId,
        role: "cover",
        assetPublicId: assetKey || "__inherit__",
        showInParentPortal: portalVis !== "hide",
        overrideMode: mode,
        portalVisibilityOverride: portalVis,
        cropPreset: crop,
        sortOrder: 0,
        updatedBy: params.updatedBy ?? null,
        updatedAt: nowIso,
      };
      memLinks.set(rec.id, rec);
    }
  } else {
    await ensureMediaLibraryTables();
    await execMediaSql(
      `DELETE FROM media_library_entity_links
       WHERE company_id = ? AND entity_type = 'agreement' AND entity_id = ? AND role = 'cover'`,
      [cid, params.agreementId]
    );
    if (mode !== "inherit" || portalVis !== "inherit") {
      await execMediaSql(
        `INSERT INTO media_library_entity_links (
          company_id, entity_type, entity_id, role, asset_public_id,
          show_in_parent_portal, override_mode, portal_visibility_override,
          crop_preset, sort_order, updated_by, updated_at
        ) VALUES (?, 'agreement', ?, 'cover', ?, ?, ?, ?, ?, 0, ?, ?)`,
        [
          cid,
          params.agreementId,
          assetKey || "__inherit__",
          portalVis === "hide" ? 0 : 1,
          mode,
          portalVis,
          crop,
          params.updatedBy ?? null,
          nowIso,
        ]
      );
    }
  }

  return await resolveAgreementCover({
    companyId: cid,
    agreementId: params.agreementId,
    templateId: params.templateId ?? null,
  });
}

export async function resolveAgreementCover(params: {
  companyId?: string;
  agreementId?: number | null;
  templateId?: number | null;
}): Promise<ResolvedCoverConfig> {
  const cid = sanitizeCompanyId(params.companyId);

  const templateLinks = params.templateId
    ? await getEntityMediaLinks({
        companyId: cid,
        entityType: "agreement_template",
        entityId: params.templateId,
        role: "cover",
      })
    : [];
  const tplLink = templateLinks[0] || null;
  const tplAsset =
    tplLink && tplLink.assetPublicId && tplLink.assetPublicId !== "__inherit__"
      ? await getMediaAssetByPublicId(tplLink.assetPublicId, cid)
      : null;
  const tplShow = tplLink ? tplLink.showInParentPortal : true;

  const agreementLinks = params.agreementId
    ? await getEntityMediaLinks({
        companyId: cid,
        entityType: "agreement",
        entityId: params.agreementId,
        role: "cover",
      })
    : [];
  const agrLink = agreementLinks[0] || null;

  const overrideMode: MediaOverrideMode = agrLink?.overrideMode || "inherit";
  const portalVisibilityOverride: MediaPortalVisibilityOverride =
    agrLink?.portalVisibilityOverride || "inherit";

  let effectiveAsset: MediaAssetRecord | null = null;
  let source: ResolvedCoverConfig["source"] = "none";

  if (overrideMode === "override" && agrLink?.assetPublicId && agrLink.assetPublicId !== "__inherit__") {
    effectiveAsset = await getMediaAssetByPublicId(agrLink.assetPublicId, cid);
    if (effectiveAsset) source = "agreement_override";
  } else if (overrideMode === "none") {
    effectiveAsset = null;
    source = "none";
  } else if (tplAsset) {
    effectiveAsset = tplAsset;
    source = "template_default";
  }

  const effectiveShowInPortal =
    portalVisibilityOverride === "show"
      ? true
      : portalVisibilityOverride === "hide"
      ? false
      : tplShow;

  return {
    source,
    asset: effectiveAsset,
    assetPublicId: effectiveAsset?.publicId || null,
    assetUrl: effectiveAsset?.url || null,
    showInParentPortal: Boolean(effectiveAsset) && effectiveShowInPortal,
    overrideMode,
    portalVisibilityOverride,
    cropPreset: agrLink?.cropPreset || tplLink?.cropPreset || "cover_16_9",
    templateDefaultAsset: tplAsset,
    templateDefaultShowInPortal: tplShow,
  };
}

/**
 * Resolves the agreement cover for an ALREADY ownership-verified Parent Portal view.
 * Parents may authenticate via portal_session or Clerk without an explicit company header;
 * if the default company has no cover link for this agreement/template, resolves strictly
 * within the owning company recorded on that agreement's or template's cover link.
 */
export async function resolveAgreementCoverForPortal(params: {
  companyIdHint?: string | null;
  agreementId: number;
  templateId?: number | null;
}): Promise<ResolvedCoverConfig> {
  const hintCid = sanitizeCompanyId(params.companyIdHint);
  const direct = await resolveAgreementCover({
    companyId: hintCid,
    agreementId: params.agreementId,
    templateId: params.templateId ?? null,
  });
  if (
    direct.source !== "none" ||
    direct.overrideMode !== "inherit" ||
    direct.portalVisibilityOverride !== "inherit"
  ) {
    return direct;
  }

  // Locate owning company from the agreement or template cover link
  let owningCompanyId: string | null = null;
  if (isVitestWithoutCfDb()) {
    const agrMatch = Array.from(memLinks.values()).find(
      (l) => l.entityType === "agreement" && l.entityId === params.agreementId && l.role === "cover"
    );
    const tplMatch = params.templateId
      ? Array.from(memLinks.values()).find(
          (l) =>
            l.entityType === "agreement_template" &&
            l.entityId === params.templateId &&
            l.role === "cover"
        )
      : undefined;
    owningCompanyId = agrMatch?.companyId || tplMatch?.companyId || null;
  } else {
    await ensureMediaLibraryTables();
    const agrRows = await execMediaSql(
      `SELECT company_id FROM media_library_entity_links
       WHERE entity_type = 'agreement' AND entity_id = ? AND role = 'cover' LIMIT 1`,
      [params.agreementId]
    );
    if (agrRows[0]?.company_id) {
      owningCompanyId = String(agrRows[0].company_id);
    } else if (params.templateId) {
      const tplRows = await execMediaSql(
        `SELECT company_id FROM media_library_entity_links
         WHERE entity_type = 'agreement_template' AND entity_id = ? AND role = 'cover' LIMIT 1`,
        [params.templateId]
      );
      if (tplRows[0]?.company_id) {
        owningCompanyId = String(tplRows[0].company_id);
      }
    }
  }

  if (owningCompanyId && owningCompanyId !== hintCid) {
    return await resolveAgreementCover({
      companyId: owningCompanyId,
      agreementId: params.agreementId,
      templateId: params.templateId ?? null,
    });
  }

  return direct;
}

export async function setEmailTemplateAttachments(params: {
  companyId: string;
  emailTemplateId: number;
  assetPublicIds: string[];
  updatedBy?: number | null;
}): Promise<MediaAssetRecord[]> {
  const cid = sanitizeCompanyId(params.companyId);
  const uniqueIds = Array.from(new Set(params.assetPublicIds.map((s) => s.trim()).filter(Boolean)));
  const resolvedAssets: MediaAssetRecord[] = [];

  for (const pid of uniqueIds) {
    const asset = await getMediaAssetByPublicId(pid, cid);
    if (!asset) {
      throw new Error(`Attachment '${pid}' does not belong to this company's Media Library.`);
    }
    resolvedAssets.push(asset);
  }

  const nowIso = new Date().toISOString();
  if (isVitestWithoutCfDb()) {
    for (const [id, l] of Array.from(memLinks.entries())) {
      if (l.companyId === cid && l.entityType === "email_template" && l.entityId === params.emailTemplateId && l.role === "attachment") {
        memLinks.delete(id);
      }
    }
    resolvedAssets.forEach((asset, idx) => {
      const rec: MediaEntityLinkRecord = {
        id: memLinkSeq++,
        companyId: cid,
        entityType: "email_template",
        entityId: params.emailTemplateId,
        role: "attachment",
        assetPublicId: asset.publicId,
        showInParentPortal: false,
        overrideMode: "override",
        portalVisibilityOverride: "inherit",
        cropPreset: "natural",
        sortOrder: idx,
        updatedBy: params.updatedBy ?? null,
        updatedAt: nowIso,
      };
      memLinks.set(rec.id, rec);
    });
  } else {
    await ensureMediaLibraryTables();
    await execMediaSql(
      `DELETE FROM media_library_entity_links
       WHERE company_id = ? AND entity_type = 'email_template' AND entity_id = ? AND role = 'attachment'`,
      [cid, params.emailTemplateId]
    );
    for (let idx = 0; idx < resolvedAssets.length; idx++) {
      await execMediaSql(
        `INSERT INTO media_library_entity_links (
          company_id, entity_type, entity_id, role, asset_public_id,
          show_in_parent_portal, override_mode, portal_visibility_override,
          crop_preset, sort_order, updated_by, updated_at
        ) VALUES (?, 'email_template', ?, 'attachment', ?, 0, 'override', 'inherit', 'natural', ?, ?, ?)`,
        [cid, params.emailTemplateId, resolvedAssets[idx].publicId, idx, params.updatedBy ?? null, nowIso]
      );
    }
  }

  return resolvedAssets;
}

export async function getEmailTemplateAttachments(
  companyId: string,
  emailTemplateId: number
): Promise<MediaAssetRecord[]> {
  const links = await getEntityMediaLinks({
    companyId,
    entityType: "email_template",
    entityId: emailTemplateId,
    role: "attachment",
  });
  const out: MediaAssetRecord[] = [];
  for (const link of links) {
    const asset = await getMediaAssetByPublicId(link.assetPublicId, companyId);
    if (asset) out.push(asset);
  }
  return out;
}
