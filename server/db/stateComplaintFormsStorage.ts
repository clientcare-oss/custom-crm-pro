/**
 * server/db/stateComplaintFormsStorage.ts
 *
 * Dual-engine D1/SQLite/Vitest persistence & binary storage layer for
 * PG-020 · State Complaint Forms Reference Desk.
 */

import crypto from "crypto";
import fs from "fs";
import path from "path";
import { queryCloudflareD1, getLocalDbClient } from "../_core/d1Client";
import { storagePut } from "../storage";
import { uploadToR2, downloadFromR2, getR2Config } from "../_core/r2Client";
import type {
  CaseFormAttachmentRecord,
  LinkCheckStatus,
  StateFormVersionRecord,
  StateSourceRecord,
} from "../../shared/stateComplaintForms";

export const MAX_STATE_FORM_UPLOAD_BYTES = 20 * 1024 * 1024; // 20 MB
export const BUILTIN_GADOE_STORAGE_KEY = "builtin:gadoe-formal-complaint-form.pdf";
const MAX_SINGLE_D1_BLOB_BYTES = 620 * 1024;
const FORM_CHUNK_BYTES = 512 * 1024;

export interface RawFormRow {
  id: number;
  stateCode: string;
  title: string;
  issuingAgency: string;
  officialWebpageUrl: string | null;
  directDownloadUrl: string | null;
  webpageLinkStatus: LinkCheckStatus;
  webpageLinkCheckedAt: string | null;
  webpageLinkHttpStatus: number | null;
  downloadLinkStatus: LinkCheckStatus;
  downloadLinkCheckedAt: string | null;
  downloadLinkHttpStatus: number | null;
  currentVersionId: number | null;
  stagedVersionId: number | null;
  reviewIntervalDays: number;
  reviewDueAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RawUsageRow {
  stateCode: string;
  formId: number | null;
  action: string;
  userId: number | null;
  createdAt: string;
}

const SCF_DDL: string[] = [
  `CREATE TABLE IF NOT EXISTS state_complaint_state_sources (
    state_code TEXT PRIMARY KEY,
    issuing_agency TEXT NOT NULL,
    official_webpage_url TEXT DEFAULT NULL,
    direct_download_url TEXT DEFAULT NULL,
    webpage_link_status TEXT NOT NULL DEFAULT 'unchecked',
    webpage_link_checked_at TEXT DEFAULT NULL,
    webpage_link_http_status INTEGER DEFAULT NULL,
    download_link_status TEXT NOT NULL DEFAULT 'unchecked',
    download_link_checked_at TEXT DEFAULT NULL,
    download_link_http_status INTEGER DEFAULT NULL,
    updated_by_user_id INTEGER DEFAULT NULL,
    updated_by_name TEXT DEFAULT NULL,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS state_complaint_forms (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    state_code TEXT NOT NULL,
    title TEXT NOT NULL,
    issuing_agency TEXT NOT NULL,
    official_webpage_url TEXT DEFAULT NULL,
    direct_download_url TEXT DEFAULT NULL,
    webpage_link_status TEXT NOT NULL DEFAULT 'unchecked',
    webpage_link_checked_at TEXT DEFAULT NULL,
    webpage_link_http_status INTEGER DEFAULT NULL,
    download_link_status TEXT NOT NULL DEFAULT 'unchecked',
    download_link_checked_at TEXT DEFAULT NULL,
    download_link_http_status INTEGER DEFAULT NULL,
    current_version_id INTEGER DEFAULT NULL,
    staged_version_id INTEGER DEFAULT NULL,
    review_interval_days INTEGER NOT NULL DEFAULT 180,
    review_due_at TEXT DEFAULT NULL,
    created_by_user_id INTEGER DEFAULT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE INDEX IF NOT EXISTS idx_scf_forms_state_code ON state_complaint_forms(state_code)`,
  `CREATE TABLE IF NOT EXISTS state_complaint_form_versions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    public_id TEXT NOT NULL UNIQUE,
    form_id INTEGER NOT NULL,
    state_code TEXT NOT NULL,
    version_number INTEGER NOT NULL DEFAULT 1,
    status TEXT NOT NULL DEFAULT 'active',
    file_name TEXT NOT NULL,
    mime_type TEXT NOT NULL DEFAULT 'application/pdf',
    file_size INTEGER NOT NULL DEFAULT 0,
    storage_key TEXT NOT NULL,
    official_webpage_url_snapshot TEXT DEFAULT NULL,
    direct_download_url_snapshot TEXT DEFAULT NULL,
    issuing_agency_snapshot TEXT DEFAULT NULL,
    uploaded_by_user_id INTEGER DEFAULT NULL,
    uploaded_by_name TEXT DEFAULT NULL,
    uploaded_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    verified_by_user_id INTEGER DEFAULT NULL,
    verified_by_name TEXT DEFAULT NULL,
    verified_at TEXT DEFAULT NULL,
    published_at TEXT DEFAULT NULL,
    replaced_at TEXT DEFAULT NULL,
    notes TEXT DEFAULT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_scf_versions_form_id ON state_complaint_form_versions(form_id, version_number)`,
  `CREATE INDEX IF NOT EXISTS idx_scf_versions_public_id ON state_complaint_form_versions(public_id)`,
  `CREATE TABLE IF NOT EXISTS state_complaint_form_usage (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    state_code TEXT NOT NULL,
    form_id INTEGER DEFAULT NULL,
    action TEXT NOT NULL DEFAULT 'view_state',
    user_id INTEGER DEFAULT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE INDEX IF NOT EXISTS idx_scf_usage_state_created ON state_complaint_form_usage(state_code, created_at)`,
  `CREATE TABLE IF NOT EXISTS state_complaint_case_form_links (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    draft_key TEXT NOT NULL UNIQUE,
    student_id INTEGER DEFAULT NULL,
    state_code TEXT NOT NULL,
    form_id INTEGER NOT NULL,
    version_id INTEGER NOT NULL,
    version_public_id TEXT NOT NULL,
    attached_by_user_id INTEGER DEFAULT NULL,
    attached_by_name TEXT DEFAULT NULL,
    attached_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE INDEX IF NOT EXISTS idx_scf_case_links_student ON state_complaint_case_form_links(student_id)`,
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
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_vault_file_chunks_key_idx ON vault_file_chunks(file_key, chunk_index)`,
];

export function isScfVitestMemoryMode(): boolean {
  return (
    (process.env.NODE_ENV === "test" || Boolean(process.env.VITEST)) &&
    !(globalThis as any).__CF_ENV_DB__
  );
}

let scfTablesPromise: Promise<void> | null = null;

export async function execScfSql(sql: string, params: unknown[] = []): Promise<any[]> {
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

export async function ensureStateComplaintFormsTables(): Promise<void> {
  if (isScfVitestMemoryMode()) return;
  if (!scfTablesPromise) {
    scfTablesPromise = (async () => {
      for (const ddl of SCF_DDL) {
        try {
          await execScfSql(ddl);
        } catch (err) {
          console.warn("[StateComplaintForms] DDL warning:", err);
        }
      }
    })();
  }
  await scfTablesPromise;
}

// ── In-Memory Stores (Vitest + runtime read-through binary cache) ────────────

export const scfMem = {
  formSeq: 1,
  versionSeq: 1,
  caseLinkSeq: 1,
  seeded: false,
  sourcesByState: new Map<string, StateSourceRecord>(),
  formsById: new Map<number, RawFormRow>(),
  versionsById: new Map<number, StateFormVersionRecord>(),
  versionsByPublicId: new Map<string, StateFormVersionRecord>(),
  usageEvents: [] as RawUsageRow[],
  caseLinksByDraftKey: new Map<string, CaseFormAttachmentRecord>(),
  binariesByKey: new Map<string, { data: Buffer; mimeType: string }>(),
};

export function resetStateComplaintFormsMemory(): void {
  scfMem.formSeq = 1;
  scfMem.versionSeq = 1;
  scfMem.caseLinkSeq = 1;
  scfMem.seeded = false;
  scfMem.sourcesByState.clear();
  scfMem.formsById.clear();
  scfMem.versionsById.clear();
  scfMem.versionsByPublicId.clear();
  scfMem.usageEvents = [];
  scfMem.caseLinksByDraftKey.clear();
  scfMem.binariesByKey.clear();
}

export function generateVersionPublicId(stateCode: string): string {
  const rnd = crypto.randomBytes(6).toString("hex");
  return `scf_${stateCode.toLowerCase()}_${Date.now().toString(36)}_${rnd}`;
}

export function sanitizeFormFileName(raw: string, fallback = "state-complaint-form.pdf"): string {
  const cleaned = String(raw || "")
    .replace(/[\\/:*?"<>|\r\n\t]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return (cleaned || fallback).slice(0, 180);
}

export function normalizeOptionalHttpUrl(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = String(raw).trim();
  if (!trimmed) return null;
  const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const u = new URL(withProto);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    return u.toString();
  } catch {
    return null;
  }
}

export function isSafePublicCheckUrl(urlStr: string): boolean {
  try {
    const u = new URL(urlStr);
    if (u.protocol !== "http:" && u.protocol !== "https:") return false;
    const host = u.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "::1" ||
      host.endsWith(".local") ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      host.startsWith("169.254.")
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export async function probeExternalFormUrl(
  urlStr: string | null
): Promise<{ status: LinkCheckStatus; httpStatus: number | null }> {
  if (!urlStr) return { status: "unchecked", httpStatus: null };
  if (!isSafePublicCheckUrl(urlStr)) {
    return { status: "broken", httpStatus: null };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    let res = await fetch(urlStr, {
      method: "HEAD",
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "User-Agent": "WaypointAdvocates-ComplianceChecker/1.0",
      },
    });
    if (res.status === 405 || res.status === 403 || res.status === 501) {
      res = await fetch(urlStr, {
        method: "GET",
        redirect: "follow",
        signal: controller.signal,
        headers: {
          "User-Agent": "WaypointAdvocates-ComplianceChecker/1.0",
          Range: "bytes=0-1024",
        },
      });
    }
    const ok = res.status >= 200 && res.status < 400;
    return {
      status: ok ? "reachable" : "broken",
      httpStatus: res.status,
    };
  } catch {
    return { status: "broken", httpStatus: null };
  } finally {
    clearTimeout(timer);
  }
}

// ── Binary Storage Helpers ───────────────────────────────────────────────────

export function getBuiltInGadoePdfPath(): string {
  return path.resolve(process.cwd(), "client", "public", "forms", "gadoe-formal-complaint-form.pdf");
}

export function getBuiltInGadoePdfSize(): number {
  try {
    const p = getBuiltInGadoePdfPath();
    if (fs.existsSync(p)) return fs.statSync(p).size;
  } catch {}
  return 223551;
}

export async function persistStateFormBinary(params: {
  storageKey: string;
  publicId: string;
  data: Buffer;
  mimeType: string;
}): Promise<void> {
  const cleanKey = params.storageKey.replace(/^\/+/, "");
  if (!cleanKey.startsWith("state-complaint-forms/")) {
    throw new Error("Invalid State Complaint Form storage key prefix.");
  }
  scfMem.binariesByKey.set(cleanKey, { data: params.data, mimeType: params.mimeType });
  if (isScfVitestMemoryMode()) return;

  await ensureStateComplaintFormsTables();

  // 1. Local disk uploads/ (Express dev)
  try {
    const uploadsRoot = path.resolve(process.cwd(), "uploads");
    const targetPath = path.resolve(uploadsRoot, cleanKey);
    if (targetPath.startsWith(uploadsRoot + path.sep)) {
      fs.mkdirSync(path.dirname(targetPath), { recursive: true });
      fs.writeFileSync(targetPath, params.data);
    }
  } catch {}

  // 2. R2 object storage when configured
  if (getR2Config().configured) {
    try {
      await uploadToR2(cleanKey, params.data, params.mimeType);
    } catch (err) {
      console.warn("[StateComplaintForms] R2 upload warning:", err);
    }
  }

  // 3. D1/SQLite persistence (file_blobs for <= 620KB, chunked vault_file_chunks for larger PDFs)
  if (params.data.length <= MAX_SINGLE_D1_BLOB_BYTES) {
    try {
      await storagePut(cleanKey, params.data, params.mimeType);
      await execScfSql(
        `INSERT INTO file_blobs (key, mime_type, base64_data) VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET base64_data = excluded.base64_data, mime_type = excluded.mime_type`,
        [cleanKey, params.mimeType, params.data.toString("base64")]
      );
    } catch (err) {
      console.warn("[StateComplaintForms] D1 blob persist warning:", err);
    }
  } else {
    const totalChunks = Math.max(1, Math.ceil(params.data.length / FORM_CHUNK_BYTES));
    const nowIso = new Date().toISOString();
    for (let idx = 0; idx < totalChunks; idx++) {
      const slice = params.data.subarray(
        idx * FORM_CHUNK_BYTES,
        Math.min(params.data.length, (idx + 1) * FORM_CHUNK_BYTES)
      );
      await execScfSql(
        `INSERT INTO vault_file_chunks (
          file_key, scan_session_id, student_contact_id, chunk_index, total_chunks,
          total_bytes, mime_type, data_b64, created_at
        ) VALUES (?, ?, 0, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(file_key, chunk_index) DO UPDATE SET
          total_chunks = excluded.total_chunks,
          total_bytes = excluded.total_bytes,
          mime_type = excluded.mime_type,
          data_b64 = excluded.data_b64`,
        [
          cleanKey,
          `scf-${params.publicId}`,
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

export async function readStateFormBinary(
  storageKey: string
): Promise<{ data: Buffer; mimeType: string } | null> {
  if (storageKey === BUILTIN_GADOE_STORAGE_KEY) {
    const cached = scfMem.binariesByKey.get(storageKey);
    if (cached) return cached;
    try {
      const pdfPath = getBuiltInGadoePdfPath();
      if (fs.existsSync(pdfPath)) {
        const data = fs.readFileSync(pdfPath);
        const entry = { data, mimeType: "application/pdf" };
        scfMem.binariesByKey.set(storageKey, entry);
        return entry;
      }
    } catch {}
    // Fallback minimal valid PDF bytes in isolated test/worker environments if asset not on local disk
    const fallback = Buffer.from(
      "%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n",
      "utf8"
    );
    return { data: fallback, mimeType: "application/pdf" };
  }

  const cleanKey = storageKey.replace(/^\/+/, "");
  if (!cleanKey.startsWith("state-complaint-forms/")) return null;

  const memHit = scfMem.binariesByKey.get(cleanKey);
  if (memHit) return memHit;
  if (isScfVitestMemoryMode()) return null;

  // 1. Local disk
  try {
    const uploadsRoot = path.resolve(process.cwd(), "uploads");
    const targetPath = path.resolve(uploadsRoot, cleanKey);
    if (targetPath.startsWith(uploadsRoot + path.sep) && fs.existsSync(targetPath)) {
      const data = fs.readFileSync(targetPath);
      const ext = path.extname(cleanKey).toLowerCase();
      const mimeType =
        ext === ".pdf"
          ? "application/pdf"
          : ext === ".png"
          ? "image/png"
          : ext === ".jpg" || ext === ".jpeg"
          ? "image/jpeg"
          : ext === ".webp"
          ? "image/webp"
          : "application/octet-stream";
      scfMem.binariesByKey.set(cleanKey, { data, mimeType });
      return { data, mimeType };
    }
  } catch {}

  // 2. R2
  if (getR2Config().configured) {
    try {
      const r2Buf = await downloadFromR2(cleanKey);
      if (r2Buf && r2Buf.length > 0) {
        const ext = path.extname(cleanKey).toLowerCase();
        const mimeType =
          ext === ".png"
            ? "image/png"
            : ext === ".jpg" || ext === ".jpeg"
            ? "image/jpeg"
            : ext === ".webp"
            ? "image/webp"
            : "application/pdf";
        scfMem.binariesByKey.set(cleanKey, { data: r2Buf, mimeType });
        return { data: r2Buf, mimeType };
      }
    } catch {}
  }

  // 3. D1 file_blobs
  try {
    const rows = await execScfSql(
      `SELECT mime_type, base64_data FROM file_blobs WHERE key = ? LIMIT 1`,
      [cleanKey]
    );
    if (rows.length > 0 && rows[0].base64_data) {
      const data = Buffer.from(String(rows[0].base64_data), "base64");
      const mimeType = String(rows[0].mime_type || "application/pdf");
      scfMem.binariesByKey.set(cleanKey, { data, mimeType });
      return { data, mimeType };
    }
  } catch {}

  // 4. D1 vault_file_chunks
  try {
    const chunks = await execScfSql(
      `SELECT chunk_index, mime_type, data_b64 FROM vault_file_chunks
       WHERE file_key = ? ORDER BY chunk_index ASC`,
      [cleanKey]
    );
    if (chunks.length > 0) {
      const buffers = chunks.map((c: any) => Buffer.from(String(c.data_b64 || ""), "base64"));
      const data = Buffer.concat(buffers);
      const mimeType = String(chunks[0].mime_type || "application/pdf");
      scfMem.binariesByKey.set(cleanKey, { data, mimeType });
      return { data, mimeType };
    }
  } catch {}

  return null;
}
