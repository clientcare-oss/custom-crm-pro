/**
 * Pure Vault Binary Resolver (Zero router imports — safe for Worker & D1/SQLite layers)
 *
 * Normalizes storage keys across `/storage/...`, `/api/storage/...`, `fileKey`, and file names,
 * and resolves PDF binaries across memory, inline data URLs, local disk, D1/SQLite `file_blobs` (`key`),
 * Cloudflare R2 signed downloads, and direct HTTPS URLs.
 */

import { queryCloudflareD1, getLocalDbClient } from "../_core/d1Client";
import { downloadFromR2 } from "../_core/r2Client";

export type BinaryResolutionSource =
  | "memory"
  | "data_url"
  | "local_disk"
  | "d1_file_blobs"
  | "sqlite_file_blobs"
  | "r2"
  | "remote_url";

export interface ResolvedVaultBinary {
  buffer: Buffer;
  source: BinaryResolutionSource;
  matchedKey: string | null;
}

const MAX_REMOTE_FETCH_BYTES = 60 * 1024 * 1024;

function safeDecodeUriComponent(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/** Collects normalized candidate object/storage keys from a vault record in priority order. */
export function buildCandidateStorageKeys(fileRecord: {
  fileName?: string | null;
  fileKey?: string | null;
  fileUrl?: string | null;
}): string[] {
  const keys = new Set<string>();
  const addKey = (val: string | null | undefined) => {
    const cleaned = String(val || "").trim().replace(/^\/+/, "");
    if (cleaned && !cleaned.startsWith("data:")) {
      keys.add(cleaned);
    }
  };

  if (fileRecord.fileKey) {
    addKey(fileRecord.fileKey);
  }

  if (fileRecord.fileUrl) {
    const urlStr = String(fileRecord.fileUrl).trim();
    if (urlStr.startsWith("/api/storage/")) {
      addKey(safeDecodeUriComponent(urlStr.replace(/^\/api\/storage\//, "")));
    } else if (urlStr.startsWith("/storage/")) {
      addKey(safeDecodeUriComponent(urlStr.replace(/^\/storage\//, "")));
    } else if (/^https?:\/\//i.test(urlStr)) {
      try {
        const parsed = new URL(urlStr);
        if (parsed.pathname.startsWith("/api/storage/")) {
          addKey(safeDecodeUriComponent(parsed.pathname.replace(/^\/api\/storage\//, "")));
        } else if (parsed.pathname.startsWith("/storage/")) {
          addKey(safeDecodeUriComponent(parsed.pathname.replace(/^\/storage\//, "")));
        }
      } catch {}
    } else if (urlStr.startsWith("/") && !urlStr.startsWith("data:")) {
      addKey(safeDecodeUriComponent(urlStr));
    }
  }

  if (fileRecord.fileName && String(fileRecord.fileName).trim()) {
    const rawName = String(fileRecord.fileName).trim();
    const normalizedName = rawName.replace(/\s+/g, "_");
    addKey(`iep-documents/${normalizedName}`);
    addKey(`iep-documents/${rawName}`);
    addKey(`client-files/${normalizedName}`);
    addKey(`client-files/${rawName}`);
  }

  return Array.from(keys);
}

function extractBlobBuffer(row: Record<string, unknown> | undefined | null): Buffer | null {
  if (!row) return null;
  const blobBase64 = row.base64_data ?? row.data ?? row.blob_data;
  if (!blobBase64 || typeof blobBase64 !== "string" || !blobBase64.trim()) return null;
  const buf = Buffer.from(blobBase64.trim(), "base64");
  return buf.length > 0 ? buf : null;
}

/** Resolves a student vault file binary across memory, data URLs, disk, D1/SQLite file_blobs, and R2. */
export async function resolveStudentVaultFileBinary(
  fileRecord: {
    id: number;
    fileName?: string | null;
    fileKey?: string | null;
    fileUrl?: string | null;
    pdfBuffer?: Buffer | Uint8Array;
    base64Data?: string;
  },
  options?: {
    r2Downloader?: (key: string) => Promise<Buffer | null>;
    skipR2?: boolean;
  }
): Promise<ResolvedVaultBinary | null> {
  // 1. In-memory buffers (unit tests / immediate uploads)
  if (fileRecord.pdfBuffer && fileRecord.pdfBuffer.length > 0) {
    return {
      buffer: Buffer.from(fileRecord.pdfBuffer),
      source: "memory",
      matchedKey: fileRecord.fileKey ?? null,
    };
  }
  if (fileRecord.base64Data && fileRecord.base64Data.trim()) {
    const buf = Buffer.from(fileRecord.base64Data.trim(), "base64");
    if (buf.length > 0) {
      return { buffer: buf, source: "memory", matchedKey: fileRecord.fileKey ?? null };
    }
  }

  // 2. Inline data:<mime>;base64,... URI
  if (fileRecord.fileUrl && String(fileRecord.fileUrl).trim().startsWith("data:")) {
    const match = String(fileRecord.fileUrl).trim().match(/^data:[^;,]+;base64,([A-Za-z0-9+/=\r\n]+)$/);
    if (match?.[1]) {
      const buf = Buffer.from(match[1].replace(/\s+/g, ""), "base64");
      if (buf.length > 0) {
        return { buffer: buf, source: "data_url", matchedKey: null };
      }
    }
  }

  const candidateKeys = buildCandidateStorageKeys(fileRecord);

  // 3. Local uploads/ directory (when running on Node filesystem with traversal guard)
  try {
    const fs = await import("fs");
    const path = await import("path");
    const uploadsBase = path.resolve(process.cwd(), "uploads");
    for (const key of candidateKeys) {
      const safeRel = key.replace(/\.\./g, "");
      const candidatePath = path.resolve(uploadsBase, safeRel);
      if (
        candidatePath.startsWith(uploadsBase) &&
        fs.existsSync(candidatePath) &&
        fs.statSync(candidatePath).isFile()
      ) {
        const buf = fs.readFileSync(candidatePath);
        if (buf.length > 0) {
          return { buffer: buf, source: "local_disk", matchedKey: key };
        }
      }
    }
  } catch {}

  // 4. Native Cloudflare Worker D1 binding (`key` column)
  const cfDb = (globalThis as Record<string, any>).__CF_ENV_DB__;
  if (cfDb) {
    for (const key of candidateKeys) {
      try {
        const row = await cfDb
          .prepare("SELECT mime_type, base64_data FROM file_blobs WHERE key = ? LIMIT 1")
          .bind(key)
          .first();
        const buf = extractBlobBuffer(row as Record<string, unknown> | undefined);
        if (buf) return { buffer: buf, source: "d1_file_blobs", matchedKey: key };
      } catch {}
    }
  }

  // 5. D1 HTTP API / SQLite proxy via queryCloudflareD1 (`key` column)
  for (const key of candidateKeys) {
    try {
      const rows = await queryCloudflareD1(
        "SELECT mime_type, base64_data FROM file_blobs WHERE key = ? LIMIT 1",
        [key]
      );
      const buf = extractBlobBuffer(rows?.[0] as Record<string, unknown> | undefined);
      if (buf) return { buffer: buf, source: "d1_file_blobs", matchedKey: key };
    } catch {}
  }

  // 6. Local SQLite file_blobs direct lookup
  try {
    const local = getLocalDbClient();
    for (const key of candidateKeys) {
      try {
        const res = await local.execute({
          sql: "SELECT mime_type, base64_data FROM file_blobs WHERE key = ? LIMIT 1",
          args: [key],
        });
        const buf = extractBlobBuffer(res.rows?.[0] as Record<string, unknown> | undefined);
        if (buf) return { buffer: buf, source: "sqlite_file_blobs", matchedKey: key };
      } catch {}
    }
  } catch {}

  // 6b. Chunked Vault Scanned PDFs (`vault_file_chunks` in D1 / SQLite / memory)
  try {
    const { readVaultScanBinary } = await import("./searchablePdfOcrService");
    for (const key of candidateKeys) {
      const scanBuf = await readVaultScanBinary(key);
      if (scanBuf && scanBuf.length > 0) {
        return { buffer: scanBuf, source: "d1_file_blobs", matchedKey: key };
      }
    }
  } catch {}

  // 7. Cloudflare R2 live fallback (presigned R2 uploads stored directly in bucket)
  if (!options?.skipR2) {
    const downloader = options?.r2Downloader ?? downloadFromR2;
    for (const key of candidateKeys) {
      try {
        const r2Buf = await downloader(key);
        if (r2Buf && r2Buf.length > 0) {
          return { buffer: r2Buf, source: "r2", matchedKey: key };
        }
      } catch {}
    }
  }

  // 8. Direct HTTPS remote URL fallback (outside test mode)
  const isVitest = process.env.NODE_ENV === "test" || Boolean(process.env.VITEST);
  if (!isVitest && fileRecord.fileUrl && /^https:\/\//i.test(String(fileRecord.fileUrl).trim())) {
    try {
      const res = await fetch(String(fileRecord.fileUrl).trim());
      const ct = (res.headers.get("content-type") || "").toLowerCase();
      if (res.ok && !ct.includes("text/html")) {
        const len = Number(res.headers.get("content-length") || 0);
        if (len <= MAX_REMOTE_FETCH_BYTES) {
          const ab = await res.arrayBuffer();
          if (ab.byteLength > 0 && ab.byteLength <= MAX_REMOTE_FETCH_BYTES) {
            return {
              buffer: Buffer.from(ab),
              source: "remote_url",
              matchedKey: fileRecord.fileKey ?? null,
            };
          }
        }
      }
    } catch {}
  }

  return null;
}

/** Verifies whether a clientFiles record is linked directly or via parent/IEP table to a student. */
export async function isStudentLinkedVaultFile(
  fileRecord: {
    id?: number;
    clientId?: number | null;
    studentContactId?: number | null;
    fileKey?: string | null;
  },
  studentContactId: number
): Promise<boolean> {
  if (!fileRecord || !studentContactId) return false;
  if (
    Number(fileRecord.studentContactId) === Number(studentContactId) ||
    Number(fileRecord.clientId) === Number(studentContactId)
  ) {
    return true;
  }

  try {
    const contactRows = await queryCloudflareD1(
      "SELECT id, parentContactId FROM contacts WHERE id = ? LIMIT 1",
      [studentContactId]
    );
    const studentRow = contactRows?.[0] as Record<string, unknown> | undefined;
    if (
      studentRow?.parentContactId &&
      Number(fileRecord.clientId) === Number(studentRow.parentContactId) &&
      (!fileRecord.studentContactId ||
        Number(fileRecord.studentContactId) === Number(studentContactId))
    ) {
      return true;
    }

    if (fileRecord.studentContactId) {
      const linkedRows = await queryCloudflareD1(
        `SELECT 1 FROM clientFiles cf2
         INNER JOIN iepDocuments iep ON (iep.currentFileKey = cf2.fileKey OR iep.previousFileKey = cf2.fileKey)
         WHERE iep.contactId = ? AND cf2.studentContactId = ?
         LIMIT 1`,
        [studentContactId, fileRecord.studentContactId]
      );
      if (linkedRows && linkedRows.length > 0) {
        return true;
      }
    }
  } catch {}

  return false;
}
