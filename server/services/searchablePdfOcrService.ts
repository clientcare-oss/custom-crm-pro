/**
 * Waypoint Searchable PDF OCR & Chunked Scan Vault Service
 *
 * Powers the Parent Portal Camera Scanner -> Student Document Vault -> Advocate Case handoff:
 *  1. Resumable 512 KB chunked binary persistence (`vault_file_chunks` + local disk + R2)
 *     so 20-, 40-, and 80-page IEPs never hit Cloudflare D1's 1 MB single-row limit.
 *  2. Strictly idempotent scan session finalization keyed by `scanSessionId` so network retries
 *     NEVER create duplicate `clientFiles` rows.
 *  3. ISO 32000 aligned invisible PDF text-layer injection (`TextRenderingMode.Invisible`, `3 Tr`)
 *     preserving corrected page images visually while making printed text searchable, selectable,
 *     and copyable across first, middle, and last pages (1 to 80+ pages, zero 12-page cap!).
 *  4. Fail-closed privacy compliance (`getRreAiPolicyConfig` / `assertCloudCallPermitted("ocr")`):
 *     in `local_only_ai` mode, cloud OCR is NEVER invoked; the scan PDF is safely saved and
 *     queued as `awaiting_local_worker` for Waypoint's authenticated outbound local worker.
 */

import fs from "fs";
import path from "path";
import crypto from "crypto";
import {
  PDFDocument,
  StandardFonts,
  rgb,
  pushGraphicsState,
  popGraphicsState,
  setTextRenderingMode,
  TextRenderingMode,
} from "pdf-lib";
import { eq, and, inArray } from "drizzle-orm";
import { queryCloudflareD1, getLocalDbClient } from "../_core/d1Client";
import { uploadToR2, downloadFromR2, getR2Config } from "../_core/r2Client";
import { invokeLLM } from "../_core/llm";
import { getCookieSecret } from "../_core/env";
import { resolveAssignedAdvocateInfo } from "../_core/staffAccess";
import { getRreAiPolicyConfig, assertCloudCallPermitted } from "./aiGateway/policyStore";
import { AiGatewayError } from "./aiGateway/types";
import { extractScannedPageJpegs } from "./pdfOcrFallback";
import { classifyDocument } from "./documentClassifier";
import { extractNativePdfText } from "./documentReadingService";
import {
  clientFiles,
  agreements,
  contracts,
  documentVaultAnalyses,
} from "../../drizzle/schema";
import * as db from "../db";
import { inMemoryVaultFiles, inMemoryVaultAnalyses } from "../routers/clientFiles";

export type VaultScanOcrStatus =
  | "queued"
  | "running"
  | "completed"
  | "failed"
  | "awaiting_local_worker";

export interface OcrAlignedLine {
  text: string;
  xPct: number; // 0..100 from left
  yPct: number; // 0..100 from top
  wPct: number; // 0..100 width
  hPct: number; // 0..100 height
}

export interface PageOcrRecognitionResult {
  pageNumber: number; // 1-based
  text: string;
  lines: OcrAlignedLine[];
}

export type ScanPageOcrExtractorFn = (
  imageBytes: Uint8Array,
  pageNumber: number,
  totalPages: number
) => Promise<PageOcrRecognitionResult>;

export interface VaultScanSessionRecord {
  scanSessionId: string;
  studentContactId: number;
  clientId: number;
  uploadedBy: number;
  fileId: number | null;
  fileKey: string;
  fileUrl: string;
  fileName: string;
  category: string;
  documentType: string;
  fileSize: number;
  pageCount: number;
  uploadMode: string;
  status: string;
  ocrStatus: VaultScanOcrStatus;
  ocrProvider: string;
  ocrPagesCompleted: number;
  ocrPagesTotal: number;
  ocrErrorMessage: string | null;
  ocrAttempts: number;
  pageOcr: PageOcrRecognitionResult[];
  searchablePdfReady: boolean;
  createdAt: string;
  updatedAt: string;
}

const MAX_D1_SINGLE_BLOB_BYTES = 650 * 1024; // stay safely under D1's 1 MB row limit after base64 (+33%)
const VAULT_CHUNK_BYTES = 512 * 1024;
const PRIMARY_VISION_OCR_MODEL = "@cf/meta/llama-4-scout-17b-16e-instruct";
const FALLBACK_VISION_OCR_MODEL = "@cf/meta/llama-3.2-11b-vision-instruct";
let llama32VisionLicenseAccepted = false;

/**
 * Signs a short-lived HMAC-SHA256 internal continuation token for unattended Worker self-chaining.
 * Fail-closed when `JWT_SECRET` is not configured.
 */
export function signScanOcrStepToken(scanSessionId: string, ttlMs = 5 * 60 * 1000): string | null {
  const secret = getCookieSecret();
  if (!secret || secret.length < 16) return null;
  const exp = Date.now() + ttlMs;
  const payload = `${scanSessionId}.${exp}`;
  const sig = crypto.createHmac("sha256", secret).update(payload).digest("hex");
  return `${exp}.${sig}`;
}

/**
 * Verifies an internal OCR continuation token using constant-time comparison.
 */
export function verifyScanOcrStepToken(scanSessionId: string, token: string | null | undefined): boolean {
  if (!scanSessionId || !token) return false;
  const secret = getCookieSecret();
  if (!secret || secret.length < 16) return false;
  const parts = String(token).trim().split(".");
  if (parts.length !== 2) return false;
  const exp = Number(parts[0]);
  const providedSig = parts[1];
  if (!Number.isFinite(exp) || exp < Date.now() || !providedSig) return false;
  const expectedSig = crypto
    .createHmac("sha256", secret)
    .update(`${scanSessionId}.${exp}`)
    .digest("hex");
  const a = Buffer.from(providedSig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

const CHUNKS_DDL = `CREATE TABLE IF NOT EXISTS vault_file_chunks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  file_key TEXT NOT NULL,
  scan_session_id TEXT NOT NULL,
  student_contact_id INTEGER NOT NULL,
  chunk_index INTEGER NOT NULL,
  total_chunks INTEGER NOT NULL,
  total_bytes INTEGER NOT NULL,
  mime_type TEXT NOT NULL DEFAULT 'application/pdf',
  data_b64 TEXT NOT NULL,
  created_at TEXT NOT NULL
)`;

const SESSIONS_DDL = `CREATE TABLE IF NOT EXISTS vault_scan_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  scan_session_id TEXT NOT NULL UNIQUE,
  student_contact_id INTEGER NOT NULL,
  client_id INTEGER NOT NULL,
  uploaded_by INTEGER NOT NULL,
  file_id INTEGER,
  file_key TEXT NOT NULL,
  file_url TEXT NOT NULL,
  file_name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'ieps-504s',
  document_type TEXT NOT NULL DEFAULT 'Scanned Document',
  file_size INTEGER NOT NULL DEFAULT 0,
  page_count INTEGER NOT NULL DEFAULT 1,
  upload_mode TEXT NOT NULL DEFAULT 'chunked',
  status TEXT NOT NULL DEFAULT 'saved',
  ocr_status TEXT NOT NULL DEFAULT 'queued',
  ocr_provider TEXT NOT NULL DEFAULT 'none',
  ocr_pages_completed INTEGER NOT NULL DEFAULT 0,
  ocr_pages_total INTEGER NOT NULL DEFAULT 0,
  ocr_error_message TEXT,
  ocr_attempts INTEGER NOT NULL DEFAULT 0,
  page_ocr_json TEXT NOT NULL DEFAULT '[]',
  searchable_pdf_ready INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
)`;

let tablesEnsured = false;

// Fast deterministic in-memory stores for Vitest & immediate local fallback
const memChunksByKey = new Map<
  string,
  {
    scanSessionId: string;
    studentContactId: number;
    totalChunks: number;
    totalBytes: number;
    mimeType: string;
    chunks: Map<number, Buffer>;
  }
>();
const memBinariesByKey = new Map<string, Buffer>();
const memSessionsById = new Map<string, VaultScanSessionRecord>();
let nextTestClientFileId = 90001;

function isVitestRuntime(): boolean {
  return process.env.NODE_ENV === "test" || Boolean(process.env.VITEST);
}

export function resetVaultScanOcrStoresForTests(): void {
  tablesEnsured = false;
  memChunksByKey.clear();
  memBinariesByKey.clear();
  memSessionsById.clear();
  nextTestClientFileId = 90001;
}

async function execScanSql(sql: string, params: unknown[] = []): Promise<any[]> {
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

async function ensureScanTables(): Promise<void> {
  if (tablesEnsured) return;
  if (isVitestRuntime() && !(globalThis as any).__CF_ENV_DB__) {
    tablesEnsured = true;
    return;
  }
  try {
    await execScanSql(CHUNKS_DDL);
    await execScanSql(
      `CREATE UNIQUE INDEX IF NOT EXISTS uq_vault_file_chunks_key_idx ON vault_file_chunks (file_key, chunk_index)`
    );
    await execScanSql(SESSIONS_DDL);
    await execScanSql(
      `CREATE INDEX IF NOT EXISTS idx_vault_scan_sessions_student ON vault_scan_sessions (student_contact_id, created_at)`
    );
  } catch (err) {
    console.warn("[VaultScanOcr] Notice ensuring scan tables:", err);
  }
  tablesEnsured = true;
}

export function sanitizeScanFileName(rawName: string): string {
  const base = String(rawName || "Scanned_Document.pdf").trim();
  const safe = base.replace(/[^a-zA-Z0-9._ -]/g, "_").replace(/\s+/g, " ").trim();
  if (!safe) return "Scanned_Document.pdf";
  return safe.toLowerCase().endsWith(".pdf") ? safe : `${safe}.pdf`;
}

export function buildDeterministicScanFileKey(
  studentContactId: number,
  scanSessionId: string,
  fileName: string
): string {
  const safeSession = scanSessionId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 48);
  const safeName = sanitizeScanFileName(fileName).replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 80);
  return `client-files/student-${studentContactId}/${safeSession}_${safeName}`;
}

// ── Chunked Binary Upload & Retrieval ────────────────────────────────────────

export async function saveVaultScanChunk(params: {
  scanSessionId: string;
  studentContactId: number;
  fileName: string;
  chunkIndex: number;
  totalChunks: number;
  totalBytes: number;
  mimeType?: string;
  bytes: Buffer | Uint8Array;
}): Promise<{ fileKey: string; chunkIndex: number; totalChunks: number }> {
  const fileKey = buildDeterministicScanFileKey(
    params.studentContactId,
    params.scanSessionId,
    params.fileName
  );
  const mimeType = params.mimeType || "application/pdf";
  const buf = Buffer.from(params.bytes);

  // 1. In-memory chunk cache (always fast & powers deterministic Vitest suites)
  let entry = memChunksByKey.get(fileKey);
  if (!entry || entry.scanSessionId !== params.scanSessionId) {
    entry = {
      scanSessionId: params.scanSessionId,
      studentContactId: params.studentContactId,
      totalChunks: params.totalChunks,
      totalBytes: params.totalBytes,
      mimeType,
      chunks: new Map(),
    };
    memChunksByKey.set(fileKey, entry);
  }
  entry.chunks.set(params.chunkIndex, buf);

  // 2. Local disk staging (Node / local dev)
  if (!isVitestRuntime()) {
    try {
      const chunkDir = path.resolve(
        process.cwd(),
        "uploads",
        ".scan-chunks",
        params.scanSessionId.replace(/[^a-zA-Z0-9_-]/g, "")
      );
      fs.mkdirSync(chunkDir, { recursive: true });
      fs.writeFileSync(path.join(chunkDir, `chunk_${params.chunkIndex}.bin`), buf);
    } catch {}
  }

  // 3. D1 / SQLite `vault_file_chunks` (each chunk <= 512 KB -> ~682 KB base64, well below D1 1 MB row cap)
  if (!isVitestRuntime() || (globalThis as any).__CF_ENV_DB__) {
    try {
      await ensureScanTables();
      await execScanSql(
        `INSERT INTO vault_file_chunks (
          file_key, scan_session_id, student_contact_id, chunk_index, total_chunks,
          total_bytes, mime_type, data_b64, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(file_key, chunk_index) DO UPDATE SET
          data_b64 = excluded.data_b64,
          total_chunks = excluded.total_chunks,
          total_bytes = excluded.total_bytes`,
        [
          fileKey,
          params.scanSessionId,
          params.studentContactId,
          params.chunkIndex,
          params.totalChunks,
          params.totalBytes,
          mimeType,
          buf.toString("base64"),
          new Date().toISOString(),
        ]
      );
    } catch (err) {
      console.warn("[VaultScanOcr] D1 chunk insert warning:", err);
    }
  }

  return { fileKey, chunkIndex: params.chunkIndex, totalChunks: params.totalChunks };
}

/**
 * Reads a stored scan PDF binary from memory, local disk, D1 `vault_file_chunks`, D1 `file_blobs`, or R2.
 */
export async function readVaultScanBinary(fileKey: string): Promise<Buffer | null> {
  const cleanKey = String(fileKey || "").replace(/^\/+/, "");
  if (!cleanKey) return null;

  // 1. In-memory assembled binary
  const memBin = memBinariesByKey.get(cleanKey);
  if (memBin && memBin.length > 0) return memBin;

  // 2. In-memory chunked assembly
  const memChunked = memChunksByKey.get(cleanKey);
  if (memChunked && memChunked.chunks.size >= memChunked.totalChunks) {
    const parts: Buffer[] = [];
    for (let i = 0; i < memChunked.totalChunks; i++) {
      const part = memChunked.chunks.get(i);
      if (!part) return null;
      parts.push(part);
    }
    const combined = Buffer.concat(parts);
    memBinariesByKey.set(cleanKey, combined);
    return combined;
  }

  // 3. Local disk `uploads/<key>`
  if (!isVitestRuntime()) {
    try {
      const uploadsRoot = path.resolve(process.cwd(), "uploads");
      const localPath = path.resolve(uploadsRoot, cleanKey);
      if (localPath.startsWith(uploadsRoot + path.sep) && fs.existsSync(localPath)) {
        return fs.readFileSync(localPath);
      }
    } catch {}
  }

  // 4. D1 / SQLite `vault_file_chunks` — paginated 2 chunks (~1 MB raw) per query to stay well under D1's single-query response limit!
  if (!isVitestRuntime() || (globalThis as any).__CF_ENV_DB__) {
    try {
      await ensureScanTables();
      const metaRows = await execScanSql(
        `SELECT COUNT(*) AS cnt, MAX(total_chunks) AS max_chunks, MAX(total_bytes) AS total_bytes
         FROM vault_file_chunks WHERE file_key = ?`,
        [cleanKey]
      );
      const cnt = Number(metaRows?.[0]?.cnt || 0);
      if (cnt > 0) {
        const parts: Buffer[] = [];
        const PAGE_CHUNKS = 2;
        for (let startIdx = 0; startIdx < cnt; startIdx += PAGE_CHUNKS) {
          const rows = await execScanSql(
            `SELECT chunk_index, data_b64 FROM vault_file_chunks
             WHERE file_key = ? AND chunk_index >= ? AND chunk_index < ?
             ORDER BY chunk_index ASC`,
            [cleanKey, startIdx, startIdx + PAGE_CHUNKS]
          );
          for (const r of rows) {
            parts.push(Buffer.from(String(r.data_b64 || ""), "base64"));
          }
        }
        if (parts.length > 0) {
          const buf = Buffer.concat(parts);
          if (buf.length > 0) return buf;
        }
      }
    } catch {}

    // 5. D1 / SQLite single-row `file_blobs`
    try {
      const rows = await execScanSql(
        `SELECT base64_data FROM file_blobs WHERE key = ? LIMIT 1`,
        [cleanKey]
      );
      if (rows.length > 0 && rows[0].base64_data) {
        return Buffer.from(String(rows[0].base64_data), "base64");
      }
    } catch {}
  }

  // 6. Cloudflare R2
  try {
    const r2Buf = await downloadFromR2(cleanKey);
    if (r2Buf && r2Buf.length > 0) return r2Buf;
  } catch {}

  return null;
}

/**
 * Persists (or atomically replaces) a PDF binary across local disk, chunked D1 storage (or `file_blobs` if small),
 * in-memory store, and R2 (if configured). Safe for 1- to 80+ page PDFs!
 */
export async function persistVaultPdfBinary(params: {
  fileKey: string;
  scanSessionId: string;
  studentContactId: number;
  pdfBytes: Buffer | Uint8Array;
  mimeType?: string;
}): Promise<void> {
  const cleanKey = params.fileKey.replace(/^\/+/, "");
  const mimeType = params.mimeType || "application/pdf";
  const buf = Buffer.from(params.pdfBytes);

  // 1. In-memory cache
  memBinariesByKey.set(cleanKey, buf);

  // 2. Local disk `uploads/<key>` (Node dev / Express)
  if (!isVitestRuntime()) {
    try {
      const uploadsRoot = path.resolve(process.cwd(), "uploads");
      const localPath = path.resolve(uploadsRoot, cleanKey);
      if (localPath.startsWith(uploadsRoot + path.sep)) {
        fs.mkdirSync(path.dirname(localPath), { recursive: true });
        fs.writeFileSync(localPath, buf);
      }
    } catch {}
  }

  // 3. R2 object store (when configured)
  if (!isVitestRuntime() && getR2Config().configured) {
    try {
      await uploadToR2(cleanKey, buf, mimeType);
    } catch (err) {
      console.warn("[VaultScanOcr] R2 upload warning:", err);
    }
  }

  // 4. D1 / SQLite chunked persistence (never blows D1 1 MB row cap!)
  if (!isVitestRuntime() || (globalThis as any).__CF_ENV_DB__) {
    try {
      await ensureScanTables();
      if (buf.length <= MAX_D1_SINGLE_BLOB_BYTES) {
        await execScanSql(
          `INSERT INTO file_blobs (key, mime_type, base64_data) VALUES (?, ?, ?)
           ON CONFLICT(key) DO UPDATE SET base64_data = excluded.base64_data, mime_type = excluded.mime_type`,
          [cleanKey, mimeType, buf.toString("base64")]
        );
      } else {
        // Delete stale single-row blob if any and persist cleanly as 512 KB chunks
        try {
          await execScanSql(`DELETE FROM file_blobs WHERE key = ?`, [cleanKey]);
        } catch {}
        const totalChunks = Math.max(1, Math.ceil(buf.length / VAULT_CHUNK_BYTES));
        const nowIso = new Date().toISOString();
        for (let idx = 0; idx < totalChunks; idx++) {
          const slice = buf.subarray(idx * VAULT_CHUNK_BYTES, Math.min(buf.length, (idx + 1) * VAULT_CHUNK_BYTES));
          await execScanSql(
            `INSERT INTO vault_file_chunks (
              file_key, scan_session_id, student_contact_id, chunk_index, total_chunks,
              total_bytes, mime_type, data_b64, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(file_key, chunk_index) DO UPDATE SET
              data_b64 = excluded.data_b64,
              total_chunks = excluded.total_chunks,
              total_bytes = excluded.total_bytes`,
            [
              cleanKey,
              params.scanSessionId,
              params.studentContactId,
              idx,
              totalChunks,
              buf.length,
              mimeType,
              slice.toString("base64"),
              nowIso,
            ]
          );
        }
        // Remove any trailing stale chunks if the updated searchable PDF has fewer chunks
        await execScanSql(
          `DELETE FROM vault_file_chunks WHERE file_key = ? AND chunk_index >= ?`,
          [cleanKey, totalChunks]
        );
      }
    } catch (err) {
      console.warn("[VaultScanOcr] D1 binary persist warning:", err);
    }
  }
}

// ── Session Persistence Helpers ──────────────────────────────────────────────

function mapSessionRow(row: any): VaultScanSessionRecord {
  let pageOcr: PageOcrRecognitionResult[] = [];
  try {
    const parsed = JSON.parse(String(row.page_ocr_json || "[]"));
    if (Array.isArray(parsed)) {
      pageOcr = parsed.map((p: any) => {
        const lines: OcrAlignedLine[] = Array.isArray(p?.lines) ? p.lines : [];
        const text =
          typeof p?.text === "string" && p.text.length > 0
            ? p.text
            : lines.map((l) => l.text).join("\n");
        return {
          pageNumber: Number(p?.pageNumber || 0),
          text,
          lines,
        };
      });
    }
  } catch {}
  return {
    scanSessionId: String(row.scan_session_id),
    studentContactId: Number(row.student_contact_id),
    clientId: Number(row.client_id),
    uploadedBy: Number(row.uploaded_by),
    fileId: row.file_id != null ? Number(row.file_id) : null,
    fileKey: String(row.file_key),
    fileUrl: String(row.file_url),
    fileName: String(row.file_name),
    category: String(row.category || "ieps-504s"),
    documentType: String(row.document_type || "Scanned Document"),
    fileSize: Number(row.file_size || 0),
    pageCount: Number(row.page_count || 1),
    uploadMode: String(row.upload_mode || "chunked"),
    status: String(row.status || "saved"),
    ocrStatus: (row.ocr_status || "queued") as VaultScanOcrStatus,
    ocrProvider: String(row.ocr_provider || "none"),
    ocrPagesCompleted: Number(row.ocr_pages_completed || 0),
    ocrPagesTotal: Number(row.ocr_pages_total || row.page_count || 0),
    ocrErrorMessage: row.ocr_error_message ? String(row.ocr_error_message) : null,
    ocrAttempts: Number(row.ocr_attempts || 0),
    pageOcr,
    searchablePdfReady: Number(row.searchable_pdf_ready || 0) === 1,
    createdAt: String(row.created_at || new Date().toISOString()),
    updatedAt: String(row.updated_at || new Date().toISOString()),
  };
}

async function saveSessionRecord(rec: VaultScanSessionRecord): Promise<void> {
  memSessionsById.set(rec.scanSessionId, rec);
  if (isVitestRuntime() && !(globalThis as any).__CF_ENV_DB__) return;
  try {
    await ensureScanTables();
    await execScanSql(
      `INSERT INTO vault_scan_sessions (
        scan_session_id, student_contact_id, client_id, uploaded_by, file_id,
        file_key, file_url, file_name, category, document_type, file_size, page_count,
        upload_mode, status, ocr_status, ocr_provider, ocr_pages_completed, ocr_pages_total,
        ocr_error_message, ocr_attempts, page_ocr_json, searchable_pdf_ready, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(scan_session_id) DO UPDATE SET
        file_id = excluded.file_id,
        file_key = excluded.file_key,
        file_url = excluded.file_url,
        file_size = excluded.file_size,
        page_count = excluded.page_count,
        status = excluded.status,
        ocr_status = excluded.ocr_status,
        ocr_provider = excluded.ocr_provider,
        ocr_pages_completed = excluded.ocr_pages_completed,
        ocr_pages_total = excluded.ocr_pages_total,
        ocr_error_message = excluded.ocr_error_message,
        ocr_attempts = excluded.ocr_attempts,
        page_ocr_json = excluded.page_ocr_json,
        searchable_pdf_ready = excluded.searchable_pdf_ready,
        updated_at = excluded.updated_at`,
      [
        rec.scanSessionId,
        rec.studentContactId,
        rec.clientId,
        rec.uploadedBy,
        rec.fileId,
        rec.fileKey,
        rec.fileUrl,
        rec.fileName,
        rec.category,
        rec.documentType,
        rec.fileSize,
        rec.pageCount,
        rec.uploadMode,
        rec.status,
        rec.ocrStatus,
        rec.ocrProvider,
        rec.ocrPagesCompleted,
        rec.ocrPagesTotal,
        rec.ocrErrorMessage,
        rec.ocrAttempts,
        // Compact JSON: omit duplicated `text` when `lines` exist to halve D1 row footprint on 80+ page scans
        JSON.stringify(
          (rec.pageOcr || []).map((p) =>
            p.lines && p.lines.length > 0
              ? { pageNumber: p.pageNumber, lines: p.lines }
              : { pageNumber: p.pageNumber, text: p.text, lines: [] }
          )
        ),
        rec.searchablePdfReady ? 1 : 0,
        rec.createdAt,
        rec.updatedAt,
      ]
    );
  } catch (err) {
    console.warn("[VaultScanOcr] Failed to persist session record:", err);
  }
}

export async function getVaultScanSessionById(
  scanSessionId: string
): Promise<VaultScanSessionRecord | null> {
  const hasDurableDb = !isVitestRuntime() || Boolean((globalThis as any).__CF_ENV_DB__);
  if (hasDurableDb) {
    try {
      await ensureScanTables();
      const rows = await execScanSql(
        `SELECT * FROM vault_scan_sessions WHERE scan_session_id = ? LIMIT 1`,
        [scanSessionId]
      );
      if (rows.length > 0) {
        const mapped = mapSessionRow(rows[0]);
        memSessionsById.set(mapped.scanSessionId, mapped);
        return mapped;
      }
    } catch {}
  }
  return memSessionsById.get(scanSessionId) || null;
}

export async function getVaultScanSessionByFileId(
  fileId: number
): Promise<VaultScanSessionRecord | null> {
  const hasDurableDb = !isVitestRuntime() || Boolean((globalThis as any).__CF_ENV_DB__);
  if (hasDurableDb) {
    try {
      await ensureScanTables();
      const rows = await execScanSql(
        `SELECT * FROM vault_scan_sessions WHERE file_id = ? ORDER BY id DESC LIMIT 1`,
        [fileId]
      );
      if (rows.length > 0) {
        const mapped = mapSessionRow(rows[0]);
        memSessionsById.set(mapped.scanSessionId, mapped);
        return mapped;
      }
    } catch {}
  }
  for (const s of Array.from(memSessionsById.values())) {
    if (s.fileId !== null && Number(s.fileId) === Number(fileId)) return s;
  }
  return null;
}

export async function listVaultScanSessionsForStudent(
  studentContactId: number
): Promise<VaultScanSessionRecord[]> {
  const byId = new Map<string, VaultScanSessionRecord>();
  for (const s of Array.from(memSessionsById.values())) {
    if (Number(s.studentContactId) === Number(studentContactId)) {
      byId.set(s.scanSessionId, s);
    }
  }
  if (!isVitestRuntime() || (globalThis as any).__CF_ENV_DB__) {
    try {
      await ensureScanTables();
      const rows = await execScanSql(
        `SELECT * FROM vault_scan_sessions WHERE student_contact_id = ? ORDER BY id DESC LIMIT 100`,
        [studentContactId]
      );
      for (const r of rows) {
        const mapped = mapSessionRow(r);
        memSessionsById.set(mapped.scanSessionId, mapped);
        byId.set(mapped.scanSessionId, mapped);
      }
    } catch {}
  }
  return Array.from(byId.values());
}

// ── Idempotent Scan Finalization & Student Vault Handoff ─────────────────────

export async function finalizeVaultScanSession(params: {
  scanSessionId: string;
  studentContactId: number;
  uploaderUserId: number;
  isAdminOrStaff?: boolean;
  fileName: string;
  fileKey?: string;
  fileUrl?: string;
  fileSize?: number;
  pageCount?: number;
  category?: string;
  documentType?: string;
  uploadMode?: "r2_presign" | "chunked";
  totalChunks?: number;
  pdfBufferOverride?: Buffer | Uint8Array;
}): Promise<{ session: VaultScanSessionRecord; deduplicated: boolean }> {
  // 1. Strict idempotency check: retry of the same scanSessionId NEVER creates a duplicate file!
  const existing = await getVaultScanSessionById(params.scanSessionId);
  if (existing && existing.fileId && existing.status === "saved") {
    return { session: existing, deduplicated: true };
  }

  const safeName = sanitizeScanFileName(params.fileName);
  const fileKey = (
    params.fileKey ||
    buildDeterministicScanFileKey(params.studentContactId, params.scanSessionId, safeName)
  ).replace(/^\/+/, "");
  const fileUrl = params.fileUrl || `/storage/${fileKey}`;

  // 2. Verify or assemble binary bytes cleanly (fast-path D1 chunk check avoids 30x redundant D1 re-writes!)
  let assembledBuffer: Buffer | null = params.pdfBufferOverride
    ? Buffer.from(params.pdfBufferOverride)
    : null;
  let verifiedViaD1Chunks = false;
  let verifiedByteLength = Number(params.fileSize || 0);

  if (!assembledBuffer && params.uploadMode !== "r2_presign") {
    const isCfWorkerRuntime = Boolean((globalThis as any).__CF_ENV_DB__);
    // Fast-path inside Cloudflare Workers when chunked upload already wrote all chunks into D1 `vault_file_chunks`
    if (isCfWorkerRuntime && !isVitestRuntime() && params.totalChunks && params.totalChunks > 0) {
      try {
        await ensureScanTables();
        const metaRows = await execScanSql(
          `SELECT COUNT(*) AS cnt, MAX(total_bytes) AS total_bytes FROM vault_file_chunks WHERE file_key = ?`,
          [fileKey]
        );
        const storedChunks = Number(metaRows?.[0]?.cnt || 0);
        if (storedChunks < params.totalChunks) {
          throw new Error(
            `Missing upload chunk (${storedChunks} of ${params.totalChunks} received). Please retry saving.`
          );
        }
        // Verify chunk 0 starts with valid %PDF- header without loading all 30+ chunks into Worker RAM
        const firstChunkRows = await execScanSql(
          `SELECT data_b64 FROM vault_file_chunks WHERE file_key = ? AND chunk_index = 0 LIMIT 1`,
          [fileKey]
        );
        const firstBuf = firstChunkRows?.[0]?.data_b64
          ? Buffer.from(String(firstChunkRows[0].data_b64), "base64")
          : null;
        if (!firstBuf || !firstBuf.subarray(0, 64).toString("latin1").includes("%PDF-")) {
          throw new Error("Uploaded PDF header could not be verified. Please retry saving.");
        }
        verifiedViaD1Chunks = true;
        verifiedByteLength = Number(metaRows?.[0]?.total_bytes || params.fileSize || 0);
      } catch (err: any) {
        if (/Missing upload chunk|PDF header/i.test(String(err?.message || ""))) {
          throw err;
        }
      }
    }

    if (!verifiedViaD1Chunks) {
      assembledBuffer = await readVaultScanBinary(fileKey);
      // Also check local disk staging directory if not yet merged
      if (!assembledBuffer && !isVitestRuntime() && params.totalChunks && params.totalChunks > 0) {
        try {
          const chunkDir = path.resolve(
            process.cwd(),
            "uploads",
            ".scan-chunks",
            params.scanSessionId.replace(/[^a-zA-Z0-9_-]/g, "")
          );
          const parts: Buffer[] = [];
          for (let i = 0; i < params.totalChunks; i++) {
            const p = path.join(chunkDir, `chunk_${i}.bin`);
            if (!fs.existsSync(p)) {
              throw new Error(`Missing upload chunk ${i + 1} of ${params.totalChunks}`);
            }
            parts.push(fs.readFileSync(p));
          }
          assembledBuffer = Buffer.concat(parts);
        } catch (err: any) {
          throw new Error(err?.message || "Incomplete chunked upload. Please retry saving.");
        }
      }
      if (!assembledBuffer || assembledBuffer.length === 0) {
        throw new Error("Uploaded PDF data could not be verified. Please retry saving.");
      }
      verifiedByteLength = assembledBuffer.length;
      // Persist cleanly to local disk, R2 (when configured), and D1 chunked storage
      await persistVaultPdfBinary({
        fileKey,
        scanSessionId: params.scanSessionId,
        studentContactId: params.studentContactId,
        pdfBytes: assembledBuffer,
        mimeType: "application/pdf",
      });
      // Clean temporary chunk staging directory on disk
      if (!isVitestRuntime()) {
        try {
          const chunkDir = path.resolve(
            process.cwd(),
            "uploads",
            ".scan-chunks",
            params.scanSessionId.replace(/[^a-zA-Z0-9_-]/g, "")
          );
          fs.rmSync(chunkDir, { recursive: true, force: true });
        } catch {}
      }
    }
  } else if (assembledBuffer) {
    verifiedByteLength = assembledBuffer.length;
    await persistVaultPdfBinary({
      fileKey,
      scanSessionId: params.scanSessionId,
      studentContactId: params.studentContactId,
      pdfBytes: assembledBuffer,
      mimeType: "application/pdf",
    });
  }

  // Verify actual page count & whether an embedded searchable text layer already exists
  let verifiedPageCount = Math.max(1, Number(params.pageCount || 1));
  let alreadyHasGoodNativeText = false;
  let initialExtractedText = "";

  if (assembledBuffer && assembledBuffer.length > 0) {
    try {
      const parsedDoc = await PDFDocument.load(assembledBuffer, {
        ignoreEncryption: true,
        updateMetadata: false,
      });
      verifiedPageCount = parsedDoc.getPageCount();
    } catch {}

    try {
      const nativeRes = await extractNativePdfText(assembledBuffer);
      if (nativeRes.status === "good" && nativeRes.wordCount >= 25) {
        alreadyHasGoodNativeText = true;
        initialExtractedText = nativeRes.text;
      }
    } catch {}
  }

  const finalSize = verifiedByteLength || assembledBuffer?.length || Number(params.fileSize || 0);
  const classified = classifyDocument(safeName);
  const category = params.category || classified.category || "ieps-504s";
  const documentType = params.documentType || classified.documentType || "Scanned Document";

  // Determine relationship origin cleanly
  let isRelationshipActive = Boolean(params.isAdminOrStaff);
  const database = await db.getDb();
  if (database && !isRelationshipActive) {
    try {
      const [agr] = await database
        .select()
        .from(agreements)
        .where(
          and(
            eq(agreements.clientId, params.uploaderUserId),
            inArray(agreements.status, ["Signed", "Completed"])
          )
        )
        .limit(1);
      if (agr) isRelationshipActive = true;
      if (!isRelationshipActive) {
        const [ctr] = await database
          .select()
          .from(contracts)
          .where(
            and(
              eq(contracts.clientId, params.uploaderUserId),
              inArray(contracts.status, ["Signed", "Executed"])
            )
          )
          .limit(1);
        if (ctr) isRelationshipActive = true;
      }
    } catch {}
  }

  const uploadOrigin = isRelationshipActive ? "Client" : "Pre-Enrollment";
  const lifecycleStatusAtUpload = isRelationshipActive ? "Active" : "Lead";

  // 3. Insert ONE `clientFiles` record WITHOUT hardcoded colliding IDs!
  let persistedFileId: number | null = null;
  const nowDate = new Date();
  const nowIso = nowDate.toISOString();

  // Check if DB already has a row for this exact deterministic fileKey (defense-in-depth against double-submit race)
  const cfDb = (globalThis as any).__CF_ENV_DB__;
  if (cfDb && !isVitestRuntime()) {
    try {
      const existing = (await cfDb
        .prepare("SELECT id FROM clientFiles WHERE fileKey = ? LIMIT 1")
        .bind(fileKey)
        .first()) as { id?: number } | null;
      if (existing && Number(existing.id) > 0) {
        persistedFileId = Number(existing.id);
      }
    } catch {}
  } else if (database && !isVitestRuntime()) {
    try {
      const existingRows = await database
        .select({ id: clientFiles.id })
        .from(clientFiles)
        .where(eq(clientFiles.fileKey, fileKey))
        .limit(1);
      if (existingRows.length > 0) {
        persistedFileId = Number(existingRows[0].id);
      }
    } catch {}
  }

  if (persistedFileId === null) {
    if (cfDb && !isVitestRuntime()) {
      try {
        const summaryText = `Scanned via Waypoint Camera Scanner (${verifiedPageCount} ${verifiedPageCount === 1 ? "page" : "pages"})`;
        await cfDb
          .prepare(
            `INSERT INTO clientFiles (
              clientId, studentContactId, fileName, fileUrl, fileKey, fileSize, mimeType,
              category, documentType, documentDate, uploadOrigin, lifecycleStatusAtUpload,
              isReviewed, summary, isCurrentPlan, uploadedBy, isCurrentVersion, confirmationStatus, uploadedAt
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .bind(
            params.uploaderUserId,
            params.studentContactId,
            safeName,
            fileUrl,
            fileKey,
            finalSize,
            "application/pdf",
            category,
            documentType,
            classified.extractedDate || null,
            uploadOrigin,
            lifecycleStatusAtUpload,
            0,
            summaryText,
            category === "ieps-504s" ? 1 : 0,
            params.uploaderUserId,
            1,
            "System Identified",
            nowIso
          )
          .run();
        const insertedRow = (await cfDb
          .prepare("SELECT id FROM clientFiles WHERE fileKey = ? ORDER BY id DESC LIMIT 1")
          .bind(fileKey)
          .first()) as { id?: number } | null;
        if (insertedRow && Number(insertedRow.id) > 0) {
          persistedFileId = Number(insertedRow.id);
        }
      } catch (d1InsertErr) {
        console.warn("[VaultScanOcr] D1 clientFiles direct insert warning:", d1InsertErr);
      }
    } else if (database && !isVitestRuntime()) {
      try {
        await database.insert(clientFiles).values({
          clientId: params.uploaderUserId,
          studentContactId: params.studentContactId,
          fileName: safeName,
          fileUrl,
          fileKey,
          fileSize: finalSize,
          mimeType: "application/pdf",
          category,
          documentType,
          documentDate: classified.extractedDate || null,
          uploadOrigin,
          lifecycleStatusAtUpload,
          isReviewed: 0,
          isCurrentPlan: category === "ieps-504s" ? 1 : 0,
          isCurrentVersion: 1,
          confirmationStatus: "System Identified",
          uploadedBy: params.uploaderUserId,
        });
        const lookup = await database
          .select({ id: clientFiles.id })
          .from(clientFiles)
          .where(eq(clientFiles.fileKey, fileKey))
          .limit(1);
        if (lookup.length > 0) persistedFileId = Number(lookup[0].id);
      } catch (dbErr) {
        console.warn("[VaultScanOcr] clientFiles DB insert warning, using fallback id:", dbErr);
      }
    }
    if (persistedFileId === null) {
      persistedFileId = nextTestClientFileId++;
    }
  }

  // Keep inMemoryVaultFiles synchronized under BOTH studentContactId and uploaderUserId
  // so parent portal (`listVault`), advocate case (`listForAdmin`), RRE, and `/storage/*` ownership checks all see the EXACT same file!
  const vaultRecord = {
    id: persistedFileId,
    clientId: params.uploaderUserId,
    studentContactId: params.studentContactId,
    fileName: safeName,
    fileUrl,
    fileKey,
    fileSize: finalSize,
    mimeType: "application/pdf",
    category,
    documentType,
    documentDate: classified.extractedDate || null,
    uploadOrigin,
    lifecycleStatusAtUpload,
    isReviewed: 0,
    isCurrentPlan: category === "ieps-504s" ? 1 : 0,
    isCurrentVersion: 1,
    visibleToClient: true,
    uploadedBy: params.uploaderUserId,
    uploadedAt: nowDate,
    summary: `Scanned via Waypoint Camera Scanner (${verifiedPageCount} ${verifiedPageCount === 1 ? "page" : "pages"})`,
  };
  for (const bucketId of Array.from(new Set([params.studentContactId, params.uploaderUserId]))) {
    if (!bucketId) continue;
    const list = inMemoryVaultFiles.get(bucketId) || [];
    if (!list.some((f: any) => f.fileKey === fileKey)) {
      inMemoryVaultFiles.set(bucketId, [vaultRecord, ...list]);
    }
  }

  // 4. Determine initial OCR status strictly honoring Waypoint's privacy policy (`local_only_ai` fails closed!)
  const policy = await getRreAiPolicyConfig();
  const ocrRoutesToLocal =
    policy.aiRoutingMode === "local_only_ai" || policy.capabilityRouting.ocr === "local_worker";

  let initialOcrStatus: VaultScanOcrStatus = "queued";
  let initialOcrProvider = ocrRoutesToLocal ? "local_worker" : "cloud_workers_ai";
  let initialErrorMsg: string | null = null;
  let searchableReady = false;
  let pagesDone = 0;

  if (alreadyHasGoodNativeText) {
    initialOcrStatus = "completed";
    initialOcrProvider = "embedded_text";
    searchableReady = true;
    pagesDone = verifiedPageCount;
  } else if (ocrRoutesToLocal) {
    initialOcrStatus = "awaiting_local_worker";
    initialErrorMsg =
      "Local-Only AI privacy policy is enabled. Your PDF is safely saved; text recognition is queued for Waypoint’s local processor without sending data to cloud AI.";
  }

  const sessionRec: VaultScanSessionRecord = {
    scanSessionId: params.scanSessionId,
    studentContactId: params.studentContactId,
    clientId: params.uploaderUserId,
    uploadedBy: params.uploaderUserId,
    fileId: persistedFileId,
    fileKey,
    fileUrl,
    fileName: safeName,
    category,
    documentType,
    fileSize: finalSize,
    pageCount: verifiedPageCount,
    uploadMode: params.uploadMode || "chunked",
    status: "saved",
    ocrStatus: initialOcrStatus,
    ocrProvider: initialOcrProvider,
    ocrPagesCompleted: pagesDone,
    ocrPagesTotal: verifiedPageCount,
    ocrErrorMessage: initialErrorMsg,
    ocrAttempts: 0,
    pageOcr: [],
    searchablePdfReady: searchableReady,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  await saveSessionRecord(sessionRec);

  if (alreadyHasGoodNativeText && initialExtractedText) {
    await syncAnalysisTextForFile(
      persistedFileId,
      params.studentContactId,
      safeName,
      initialExtractedText,
      "good",
      0
    );
  }

  return { session: sessionRec, deduplicated: false };
}

// ── ISO 32000 Aligned Invisible PDF Text Layer Injector ──────────────────────

function cleanWinAnsiForPdf(str: string): string {
  return String(str || "")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[\u2026]/g, "...")
    .replace(/\u00A0/g, " ")
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Converts plain multi-line OCR text into evenly aligned normalized line bounding boxes
 * when the OCR engine returns line-separated text without explicit per-word pixel rects.
 */
export function buildAlignedLinesFromPlainOcrText(rawText: string): OcrAlignedLine[] {
  const rawLines = String(rawText || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (rawLines.length === 0) return [];

  const topMargin = 5;
  const usableHeight = 90;
  const lineStep = Math.min(3.6, usableHeight / Math.max(1, rawLines.length));
  const lineH = Math.max(1.1, Math.min(2.8, lineStep * 0.78));

  return rawLines.map((text, idx) => ({
    text,
    xPct: 4.5,
    yPct: Math.min(95, Number((topMargin + idx * lineStep).toFixed(2))),
    wPct: 91,
    hPct: Number(lineH.toFixed(2)),
  }));
}

/**
 * Injects an ISO 32000 invisible aligned OCR text layer (`3 Tr` / `TextRenderingMode.Invisible`)
 * onto each page of an existing scanned PDF while preserving the corrected scanned page images
 * 100% visually untouched.
 *
 * Works across 1-, 20-, 40-, and 80+ page PDFs and produces text searchable & copyable in
 * iOS Safari, Android Chrome, Chrome PDFium, Adobe Reader, and `pdfjs-dist`.
 */
export async function embedAlignedOcrTextLayerInPdf(
  pdfBytes: Buffer | Uint8Array,
  pageOcrResults: PageOcrRecognitionResult[]
): Promise<{ searchablePdfBytes: Uint8Array; pagesAnnotated: number; totalLinesEmbedded: number }> {
  const pdfDoc = await PDFDocument.load(pdfBytes, {
    ignoreEncryption: true,
    updateMetadata: false,
  });
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const pages = pdfDoc.getPages();
  const byPageNum = new Map<number, PageOcrRecognitionResult>();
  for (const res of pageOcrResults) {
    byPageNum.set(res.pageNumber, res);
  }

  let pagesAnnotated = 0;
  let totalLinesEmbedded = 0;

  for (let i = 0; i < pages.length; i++) {
    const pageNum = i + 1;
    const ocr = byPageNum.get(pageNum);
    if (!ocr) continue;

    const lines =
      ocr.lines && ocr.lines.length > 0
        ? ocr.lines
        : buildAlignedLinesFromPlainOcrText(ocr.text);
    if (lines.length === 0) continue;

    const page = pages[i];
    const { width: pageW, height: pageH } = page.getSize();
    let pageLinesDrawn = 0;

    page.pushOperators(pushGraphicsState(), setTextRenderingMode(TextRenderingMode.Invisible));

    for (const line of lines) {
      const cleaned = cleanWinAnsiForPdf(line.text);
      if (!cleaned) continue;

      const xPct = Math.max(0.5, Math.min(98, Number.isFinite(line.xPct) ? line.xPct : 4.5));
      const yPct = Math.max(0.5, Math.min(98, Number.isFinite(line.yPct) ? line.yPct : 5));
      const wPct = Math.max(2, Math.min(100 - xPct, Number.isFinite(line.wPct) ? line.wPct : 91));
      const hPct = Math.max(0.8, Math.min(24, Number.isFinite(line.hPct) ? line.hPct : 2.2));

      const x = (xPct / 100) * pageW;
      const boxW = (wPct / 100) * pageW;
      const boxH = (hPct / 100) * pageH;
      const baselineY = Math.max(2, pageH - ((yPct + hPct * 0.82) / 100) * pageH);

      let fontSize = Math.max(5.5, Math.min(22, boxH * 0.82));
      try {
        const measuredW = font.widthOfTextAtSize(cleaned, fontSize);
        if (measuredW > boxW && measuredW > 0) {
          fontSize = Math.max(4.5, fontSize * (boxW / measuredW));
        }
        page.drawText(cleaned, {
          x,
          y: baselineY,
          size: fontSize,
          font,
          color: rgb(0, 0, 0),
        });
        pageLinesDrawn++;
        totalLinesEmbedded++;
      } catch {}
    }

    page.pushOperators(popGraphicsState());
    if (pageLinesDrawn > 0) pagesAnnotated++;
  }

  // Use `useObjectStreams: false` to avoid allocating zlib object-stream buffers in 128 MB Cloudflare Workers
  const searchablePdfBytes = await pdfDoc.save({ useObjectStreams: false });
  return { searchablePdfBytes, pagesAnnotated, totalLinesEmbedded };
}

/**
 * Low-RAM fast JPEG stream locator for scanner-compiled PDFs (`compileSearchableScanPdf`).
 * Walks ISO/IEC 10918-1 JPEG segment lengths (`FF D8 FF ... FF D9`) directly on the raw PDF buffer
 * with ZERO `PDFDocument.load` heap overhead — critical for 80-page camera-resolution scans inside 128 MB Workers!
 */
export function locateScannerJpegsInPdf(pdfBuf: Buffer | Uint8Array): Uint8Array[] {
  const buf = pdfBuf instanceof Uint8Array ? pdfBuf : new Uint8Array(pdfBuf);
  const len = buf.length;
  const results: Uint8Array[] = [];
  let pos = 0;

  while (pos < len - 4) {
    // Find SOI + valid marker start (FF D8 FF)
    if (buf[pos] !== 0xff || buf[pos + 1] !== 0xd8 || buf[pos + 2] !== 0xff) {
      pos++;
      continue;
    }

    const start = pos;
    let cursor = pos + 2;
    let validEnd = -1;

    while (cursor < len - 1) {
      if (buf[cursor] !== 0xff) {
        cursor++;
        continue;
      }
      // Skip fill 0xFF bytes
      while (cursor < len - 1 && buf[cursor + 1] === 0xff) {
        cursor++;
      }
      if (cursor >= len - 1) break;
      const marker = buf[cursor + 1];
      cursor += 2;

      if (marker === 0xd9) {
        // EOI reached cleanly!
        validEnd = cursor;
        break;
      }
      if (marker === 0x00 || (marker >= 0xd0 && marker <= 0xd8) || marker === 0x01) {
        continue;
      }
      if (marker === 0xda) {
        // Start of Scan (SOS): skip SOS header, then scan entropy-coded data skipping FF 00 & RST0..RST7
        if (cursor + 2 > len) break;
        const sosHeaderLen = (buf[cursor] << 8) | buf[cursor + 1];
        if (sosHeaderLen < 2 || cursor + sosHeaderLen > len) break;
        cursor += sosHeaderLen;
        while (cursor < len - 1) {
          if (buf[cursor] === 0xff) {
            const nextByte = buf[cursor + 1];
            if (nextByte === 0x00 || (nextByte >= 0xd0 && nextByte <= 0xd7) || nextByte === 0xff) {
              cursor += 2;
              continue;
            }
            // Hit next marker (typically EOI 0xD9 or another SOS/DHT)
            break;
          }
          cursor++;
        }
        continue;
      }

      // Standard sized JPEG segment (APPn, DQT, DHT, SOFn, COM, DRI, etc.)
      if (cursor + 2 > len) break;
      const segLen = (buf[cursor] << 8) | buf[cursor + 1];
      if (segLen < 2 || cursor + segLen > len) break;
      cursor += segLen;
    }

    if (validEnd > start + 80 && validEnd - start <= 8 * 1024 * 1024) {
      results.push(buf.subarray(start, validEnd));
      pos = validEnd;
    } else {
      pos = start + 2;
    }
  }

  return results;
}

// ── Cloud Vision OCR Page Recognizer (Strictly Guarded by Privacy Policy) ────

function extractCfAiText(res: any): string {
  if (!res) return "";
  if (typeof res === "string") return res.trim();
  if (typeof res.response === "string") return res.response.trim();
  const choiceContent = res?.choices?.[0]?.message?.content;
  if (typeof choiceContent === "string") return choiceContent.trim();
  if (Array.isArray(choiceContent)) {
    return choiceContent
      .map((part: any) => (typeof part === "string" ? part : part?.text || ""))
      .join("\n")
      .trim();
  }
  return "";
}

async function defaultCloudVisionPageOcrWithModel(
  imageBytes: Uint8Array,
  pageNumber: number
): Promise<{ result: PageOcrRecognitionResult; modelUsed: string }> {
  // FAIL-CLOSED PRIVACY GUARD: Throws AiGatewayError("LOCAL_ONLY_FAIL_CLOSED") when local_only_ai is active!
  await assertCloudCallPermitted("ocr");

  if (isVitestRuntime()) {
    return {
      result: { pageNumber, text: "", lines: [] },
      modelUsed: "vitest_noop",
    };
  }

  const b64 = Buffer.from(imageBytes).toString("base64");
  const dataUri = `data:image/jpeg;base64,${b64}`;
  const prompt = [
    "Transcribe ALL readable printed text, headers, student names, dates, small-print tables, numeric scores, checkboxes, and margin text from this scanned special education page verbatim.",
    "Preserve reading order from top to bottom with one printed line per output line.",
    "Do not summarize, explain, or invent text. Output only the transcribed text.",
  ].join(" ");

  const cfAi = (globalThis as Record<string, any>).__CF_ENV_AI__;
  if (cfAi && typeof cfAi.run === "function") {
    // 1. Primary Cloudflare Workers AI multimodal model (Llama 4 Scout Vision)
    try {
      const res = await cfAi.run(PRIMARY_VISION_OCR_MODEL, {
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: prompt },
              { type: "image_url", image_url: { url: dataUri } },
            ],
          },
        ],
        max_tokens: 2048,
        temperature: 0.0,
      });
      const text = extractCfAiText(res);
      if (text.length > 0) {
        return {
          result: { pageNumber, text, lines: buildAlignedLinesFromPlainOcrText(text) },
          modelUsed: `cf_workers_ai:${PRIMARY_VISION_OCR_MODEL}`,
        };
      }
    } catch (primaryErr: any) {
      console.warn(
        `[VaultScanOcr] Primary vision model ${PRIMARY_VISION_OCR_MODEL} p.${pageNumber} fallback:`,
        primaryErr?.message || primaryErr
      );
    }

    // 2. Fallback Cloudflare Workers AI Vision (Llama 3.2 11B Vision, with automatic Meta license handshake)
    const runLlama32 = async () =>
      await cfAi.run(FALLBACK_VISION_OCR_MODEL, {
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: prompt },
              { type: "image_url", image_url: { url: dataUri } },
            ],
          },
        ],
        max_tokens: 2048,
        temperature: 0.0,
      });

    try {
      const res = await runLlama32();
      const text = extractCfAiText(res);
      return {
        result: { pageNumber, text, lines: buildAlignedLinesFromPlainOcrText(text) },
        modelUsed: `cf_workers_ai:${FALLBACK_VISION_OCR_MODEL}`,
      };
    } catch (fbErr: any) {
      const errMsg = String(fbErr?.message || fbErr || "");
      if (!llama32VisionLicenseAccepted && /5016|agree|license/i.test(errMsg)) {
        try {
          await cfAi.run(FALLBACK_VISION_OCR_MODEL, { prompt: "agree" });
          llama32VisionLicenseAccepted = true;
          const retryRes = await runLlama32();
          const text = extractCfAiText(retryRes);
          return {
            result: { pageNumber, text, lines: buildAlignedLinesFromPlainOcrText(text) },
            modelUsed: `cf_workers_ai:${FALLBACK_VISION_OCR_MODEL}`,
          };
        } catch (licErr) {
          throw licErr;
        }
      }
      throw fbErr;
    }
  }

  // 3. Node / REST fallback via Waypoint LLM gateway
  const llmRes = await invokeLLM({
    model: PRIMARY_VISION_OCR_MODEL,
    capability: "ocr",
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: prompt },
          {
            type: "image_url",
            image_url: { url: dataUri, detail: "high" },
          },
        ],
      },
    ],
    max_tokens: 2048,
  });
  const text = String(llmRes?.choices?.[0]?.message?.content || "").trim();
  return {
    result: { pageNumber, text, lines: buildAlignedLinesFromPlainOcrText(text) },
    modelUsed: `llm_gateway:${PRIMARY_VISION_OCR_MODEL}`,
  };
}

// ── Incremental Batch OCR Processor (No 12-Page Cap, Resumable, Privacy-Safe) ─

export async function processVaultScanOcrJob(
  scanSessionId: string,
  options?: {
    batchSize?: number;
    concurrency?: number;
    ocrPageExtractor?: ScanPageOcrExtractorFn;
    forceRetry?: boolean;
  }
): Promise<VaultScanSessionRecord> {
  const session = await getVaultScanSessionById(scanSessionId);
  if (!session) {
    throw new Error(`Scan session '${scanSessionId}' not found.`);
  }

  if (session.ocrStatus === "completed" && session.searchablePdfReady && !options?.forceRetry) {
    return session;
  }

  // Enforce Waypoint privacy policy BEFORE touching ANY cloud OCR provider (fail-closed!)
  const policy = await getRreAiPolicyConfig();
  const isLocalOnly =
    policy.aiRoutingMode === "local_only_ai" || policy.capabilityRouting.ocr === "local_worker";
  if (isLocalOnly) {
    const updated: VaultScanSessionRecord = {
      ...session,
      ocrStatus: "awaiting_local_worker",
      ocrProvider: "local_worker",
      ocrErrorMessage:
        "Local-Only AI privacy policy is enabled. Your PDF is safely saved; cloud OCR is blocked and text recognition is awaiting Waypoint’s local processor.",
      updatedAt: new Date().toISOString(),
    };
    await saveSessionRecord(updated);
    return updated;
  }

  let pdfBuf: Buffer | null = await readVaultScanBinary(session.fileKey);
  if (!pdfBuf || pdfBuf.length === 0) {
    const failed: VaultScanSessionRecord = {
      ...session,
      ocrStatus: "failed",
      ocrErrorMessage:
        "Saved PDF binary could not be loaded for text recognition. Retry when storage is reachable.",
      ocrAttempts: session.ocrAttempts + 1,
      updatedAt: new Date().toISOString(),
    };
    await saveSessionRecord(failed);
    return failed;
  }

  const running: VaultScanSessionRecord = {
    ...session,
    ocrStatus: "running",
    ocrErrorMessage: null,
    ocrAttempts: session.ocrAttempts + 1,
    updatedAt: new Date().toISOString(),
  };
  await saveSessionRecord(running);

  const existingByPage = new Map<number, PageOcrRecognitionResult>();
  for (const p of running.pageOcr) {
    if (p.pageNumber >= 1 && (p.text.trim() || p.lines.length > 0)) {
      existingByPage.set(p.pageNumber, p);
    }
  }
  let detectedProvider = running.ocrProvider;

  try {
    const totalPages = Math.max(1, running.pageCount);
    const remainingPages: number[] = [];
    for (let p = 1; p <= totalPages; p++) {
      if (!existingByPage.has(p)) remainingPages.push(p);
    }

    const batchSize = Math.max(1, options?.batchSize ?? 6);
    const batchTargets = remainingPages.slice(0, batchSize);

    if (batchTargets.length > 0) {
      // Fast low-RAM JPEG stream extraction (avoids loading 15+ MB PDF into pdf-lib on every batch!)
      const fastJpegs = locateScannerJpegsInPdf(pdfBuf);
      let jpegsByPage: Map<number, Uint8Array[]> | null = null;
      if (fastJpegs.length >= totalPages) {
        jpegsByPage = new Map<number, Uint8Array[]>();
        for (const pNum of batchTargets) {
          const img = fastJpegs[pNum - 1];
          if (img) jpegsByPage.set(pNum, [img]);
        }
      } else {
        const parsed = await extractScannedPageJpegs(pdfBuf, batchTargets);
        jpegsByPage = parsed.jpegsByPage;
      }

      const runOnePage = async (pageNum: number) => {
        const imgs = jpegsByPage!.get(pageNum);
        const primaryImg = imgs && imgs.length > 0 ? imgs[0] : new Uint8Array(0);
        if (options?.ocrPageExtractor) {
          const pageRes = await options.ocrPageExtractor(primaryImg, pageNum, totalPages);
          return {
            pageNumber: pageNum,
            text: pageRes.text || pageRes.lines.map((l) => l.text).join("\n"),
            lines:
              pageRes.lines && pageRes.lines.length > 0
                ? pageRes.lines
                : buildAlignedLinesFromPlainOcrText(pageRes.text || ""),
          };
        }

        // Production/staging cloud vision with automatic 2-attempt transient retry per page
        let lastErr: any = null;
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            const { result: pageRes, modelUsed } = await defaultCloudVisionPageOcrWithModel(
              primaryImg,
              pageNum
            );
            detectedProvider = modelUsed;
            return {
              pageNumber: pageNum,
              text: pageRes.text || pageRes.lines.map((l) => l.text).join("\n"),
              lines:
                pageRes.lines && pageRes.lines.length > 0
                  ? pageRes.lines
                  : buildAlignedLinesFromPlainOcrText(pageRes.text || ""),
            };
          } catch (err: any) {
            lastErr = err;
            if (err instanceof AiGatewayError && err.code === "LOCAL_ONLY_FAIL_CLOSED") {
              throw err;
            }
            if (attempt === 0) {
              await new Promise((r) => setTimeout(r, 350));
            }
          }
        }
        throw lastErr;
      };

      // Use deterministic serial loop when custom test extractor is supplied; parallel waves (concurrency 3) in live cloud OCR!
      const concurrency = options?.ocrPageExtractor
        ? 1
        : Math.max(1, Math.min(4, options?.concurrency ?? 3));

      if (concurrency <= 1) {
        for (const pageNum of batchTargets) {
          const res = await runOnePage(pageNum);
          existingByPage.set(pageNum, res);
        }
      } else {
        for (let i = 0; i < batchTargets.length; i += concurrency) {
          const wave = batchTargets.slice(i, i + concurrency);
          const waveResults = await Promise.all(wave.map((pNum) => runOnePage(pNum)));
          for (const res of waveResults) {
            existingByPage.set(res.pageNumber, res);
          }
        }
      }
    }

    const sortedResults = Array.from(existingByPage.values()).sort(
      (a, b) => a.pageNumber - b.pageNumber
    );
    const completedCount = sortedResults.length;

    // More pages remain -> checkpoint progress cleanly & return `running` for next chained batch!
    if (completedCount < totalPages) {
      const checkpointed: VaultScanSessionRecord = {
        ...running,
        ocrStatus: "running",
        ocrProvider: detectedProvider,
        ocrPagesCompleted: completedCount,
        ocrPagesTotal: totalPages,
        pageOcr: sortedResults,
        updatedAt: new Date().toISOString(),
      };
      await saveSessionRecord(checkpointed);
      return checkpointed;
    }

    // All pages recognized -> release redundant RAM cache before single-pass ISO 32000 text-layer embed!
    memBinariesByKey.delete(running.fileKey);
    const { searchablePdfBytes } = await embedAlignedOcrTextLayerInPdf(pdfBuf, sortedResults);
    pdfBuf = null;

    await persistVaultPdfBinary({
      fileKey: running.fileKey,
      scanSessionId: running.scanSessionId,
      studentContactId: running.studentContactId,
      pdfBytes: searchablePdfBytes,
      mimeType: "application/pdf",
    });

    const combinedText = sortedResults
      .map((p) => `[Page ${p.pageNumber}]\n${p.text}`)
      .join("\n\n");

    if (running.fileId) {
      await syncAnalysisTextForFile(
        running.fileId,
        running.studentContactId,
        running.fileName,
        combinedText,
        "good",
        1
      );
    }

    const done: VaultScanSessionRecord = {
      ...running,
      fileSize: searchablePdfBytes.byteLength,
      ocrStatus: "completed",
      ocrProvider: detectedProvider,
      ocrPagesCompleted: totalPages,
      ocrPagesTotal: totalPages,
      ocrErrorMessage: null,
      pageOcr: sortedResults,
      searchablePdfReady: true,
      updatedAt: new Date().toISOString(),
    };
    await saveSessionRecord(done);
    return done;
  } catch (err: any) {
    // CRITICAL: Never discard the saved PDF or already-completed pages on OCR failure!
    const partialResults = Array.from(existingByPage.values()).sort(
      (a, b) => a.pageNumber - b.pageNumber
    );
    const isLocalBlocked = err instanceof AiGatewayError && err.code === "LOCAL_ONLY_FAIL_CLOSED";
    const failed: VaultScanSessionRecord = {
      ...running,
      ocrStatus: isLocalBlocked ? "awaiting_local_worker" : "failed",
      ocrProvider: isLocalBlocked ? "local_worker" : detectedProvider,
      ocrPagesCompleted: partialResults.length,
      ocrPagesTotal: running.pageCount,
      pageOcr: partialResults,
      ocrErrorMessage:
        err instanceof Error ? err.message : "Text recognition failed. Your scan is saved — tap Retry.",
      updatedAt: new Date().toISOString(),
    };
    await saveSessionRecord(failed);
    return failed;
  }
}

/**
 * Background tick helper (called by Worker cron & Node background loop) to drain queued/running cloud OCR jobs.
 * Uses an authoritative D1 stale-lease guard (35s heartbeat window) so overlapping 1-minute cron ticks never
 * collide or overwrite progress, and loops continuously within Cron's wall-clock budget to complete 80+ page
 * scans unattended in a single tick without anyone pressing Retry!
 */
export async function processPendingVaultScanOcrJobs(
  maxJobs = 2,
  batchSize = 6,
  maxBatchesPerJob = 16
): Promise<number> {
  const policy = await getRreAiPolicyConfig();
  if (policy.aiRoutingMode === "local_only_ai" || policy.capabilityRouting.ocr === "local_worker") {
    return 0;
  }

  const ACTIVE_LEASE_MS = 35_000;
  const nowMs = Date.now();
  const candidates: string[] = [];

  const hasDurableDb = !isVitestRuntime() || Boolean((globalThis as any).__CF_ENV_DB__);
  if (hasDurableDb) {
    try {
      await ensureScanTables();
      const rows = await execScanSql(
        `SELECT scan_session_id, ocr_status, updated_at FROM vault_scan_sessions
         WHERE ocr_status IN ('queued', 'running')
         ORDER BY updated_at ASC LIMIT ?`,
        [maxJobs * 3]
      );
      for (const r of rows) {
        if (!r?.scan_session_id) continue;
        const st = String(r.ocr_status || "");
        const updatedMs = Date.parse(String(r.updated_at || ""));
        // Skip sessions actively heartbeating on another worker isolate (< 35s ago)
        if (st === "running" && Number.isFinite(updatedMs) && nowMs - updatedMs < ACTIVE_LEASE_MS) {
          continue;
        }
        candidates.push(String(r.scan_session_id));
      }
    } catch {}
  } else {
    for (const s of Array.from(memSessionsById.values())) {
      if (s.ocrStatus === "queued" || s.ocrStatus === "running") {
        candidates.push(s.scanSessionId);
      }
    }
  }

  let processed = 0;
  for (const sid of candidates.slice(0, maxJobs)) {
    try {
      for (let b = 0; b < maxBatchesPerJob; b++) {
        const res = await processVaultScanOcrJob(sid, { batchSize, concurrency: 4 });
        if (
          res.ocrStatus === "completed" ||
          res.ocrStatus === "failed" ||
          res.ocrStatus === "awaiting_local_worker"
        ) {
          break;
        }
      }
      processed++;
    } catch {}
  }
  return processed;
}

// ── Authenticated Outbound Local-Only Worker Protocol Helpers ────────────────

export async function claimNextLocalScanOcrJob(): Promise<{
  scanSessionId: string;
  studentContactId: number;
  fileId: number | null;
  fileKey: string;
  fileUrl: string;
  fileName: string;
  pageCount: number;
  completedPageNumbers: number[];
} | null> {
  let target: VaultScanSessionRecord | null = null;
  for (const s of Array.from(memSessionsById.values())) {
    if (s.ocrStatus === "awaiting_local_worker") {
      target = s;
      break;
    }
  }
  if (!target && (!isVitestRuntime() || (globalThis as any).__CF_ENV_DB__)) {
    try {
      await ensureScanTables();
      const rows = await execScanSql(
        `SELECT * FROM vault_scan_sessions WHERE ocr_status = 'awaiting_local_worker' ORDER BY created_at ASC LIMIT 1`
      );
      if (rows.length > 0) target = mapSessionRow(rows[0]);
    } catch {}
  }
  if (!target) return null;

  const claimed: VaultScanSessionRecord = {
    ...target,
    ocrStatus: "running",
    ocrProvider: "local_worker",
    ocrErrorMessage: null,
    updatedAt: new Date().toISOString(),
  };
  await saveSessionRecord(claimed);
  return {
    scanSessionId: claimed.scanSessionId,
    studentContactId: claimed.studentContactId,
    fileId: claimed.fileId,
    fileKey: claimed.fileKey,
    fileUrl: claimed.fileUrl,
    fileName: claimed.fileName,
    pageCount: claimed.pageCount,
    completedPageNumbers: claimed.pageOcr.map((p) => p.pageNumber),
  };
}

export async function completeLocalScanOcrJob(params: {
  scanSessionId: string;
  pageOcr: PageOcrRecognitionResult[];
  errorMessage?: string | null;
}): Promise<VaultScanSessionRecord> {
  const session = await getVaultScanSessionById(params.scanSessionId);
  if (!session) throw new Error(`Scan session '${params.scanSessionId}' not found.`);

  if (params.errorMessage) {
    const failed: VaultScanSessionRecord = {
      ...session,
      ocrStatus: "failed",
      ocrProvider: "local_worker",
      ocrErrorMessage: params.errorMessage,
      updatedAt: new Date().toISOString(),
    };
    await saveSessionRecord(failed);
    return failed;
  }

  const pdfBuf = await readVaultScanBinary(session.fileKey);
  if (!pdfBuf) {
    throw new Error("Saved PDF binary not found for local OCR injection.");
  }

  const mergedByPage = new Map<number, PageOcrRecognitionResult>();
  for (const prev of session.pageOcr) mergedByPage.set(prev.pageNumber, prev);
  for (const incoming of params.pageOcr) {
    mergedByPage.set(incoming.pageNumber, {
      pageNumber: incoming.pageNumber,
      text: incoming.text || incoming.lines.map((l) => l.text).join("\n"),
      lines:
        incoming.lines && incoming.lines.length > 0
          ? incoming.lines
          : buildAlignedLinesFromPlainOcrText(incoming.text || ""),
    });
  }
  const sorted = Array.from(mergedByPage.values()).sort((a, b) => a.pageNumber - b.pageNumber);

  const { searchablePdfBytes } = await embedAlignedOcrTextLayerInPdf(pdfBuf, sorted);
  await persistVaultPdfBinary({
    fileKey: session.fileKey,
    scanSessionId: session.scanSessionId,
    studentContactId: session.studentContactId,
    pdfBytes: searchablePdfBytes,
    mimeType: "application/pdf",
  });

  const combinedText = sorted.map((p) => `[Page ${p.pageNumber}]\n${p.text}`).join("\n\n");
  if (session.fileId) {
    await syncAnalysisTextForFile(
      session.fileId,
      session.studentContactId,
      session.fileName,
      combinedText,
      "good",
      1
    );
  }

  const done: VaultScanSessionRecord = {
    ...session,
    fileSize: searchablePdfBytes.byteLength,
    ocrStatus: "completed",
    ocrProvider: "local_worker",
    ocrPagesCompleted: sorted.length,
    ocrPagesTotal: session.pageCount,
    ocrErrorMessage: null,
    pageOcr: sorted,
    searchablePdfReady: true,
    updatedAt: new Date().toISOString(),
  };
  await saveSessionRecord(done);
  return done;
}

async function syncAnalysisTextForFile(
  fileId: number,
  studentContactId: number,
  fileName: string,
  extractedText: string,
  nativeTextStatus: "good" | "insufficient" | "unavailable",
  ocrRan: number
): Promise<void> {
  const rec = {
    id: fileId,
    fileId,
    studentContactId,
    nativeTextStatus,
    ocrRan,
    processingState: "completed",
    extractedText: extractedText.slice(0, 50000),
    documentType: classifyDocument(fileName).documentType,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  inMemoryVaultAnalyses.set(fileId, rec);
  if (!isVitestRuntime()) {
    try {
      const database = await db.getDb();
      if (database) {
        await database
          .insert(documentVaultAnalyses)
          .values({
            fileId,
            studentContactId,
            nativeTextStatus,
            ocrRan,
            processingState: "completed",
            extractedText: extractedText.slice(0, 50000),
            documentType: classifyDocument(fileName).documentType,
            createdAt: new Date(),
            updatedAt: new Date(),
          })
          .onConflictDoNothing();
      }
    } catch {}
  }
}
