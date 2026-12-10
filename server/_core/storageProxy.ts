import type { Express } from "express";
import fs from "fs";
import path from "path";
import { eq, or } from "drizzle-orm";
import { getR2SignedDownloadUrl } from "./r2Client";
import { createContext } from "./context";
import {
  resolveStaffAccess,
  checkBackendCaseAccess,
  isStaffAssignedToStudentCase,
} from "./staffAccess";
import { isClientOwnedContactId, resolveValidPortalSessionContactId } from "./trpc";
import { getDb } from "../db";
import { clientFiles, iepDocuments, draftIepHistory, portalSessions, agreements } from "../../drizzle/schema";
import { inMemoryVaultFiles } from "../routers/clientFiles";
import { isFileVisibleToClient } from "../db/fileVisibility";
import { verifyWorkerArtifactGrant } from "../db/rreJobs";

function extractWorkerGrantFromReq(req: any): string | undefined {
  const headerGrant =
    typeof req?.headers?.get === "function"
      ? req.headers.get("x-rre-worker-grant")
      : req?.headers?.["x-rre-worker-grant"];
  return headerGrant ? String(headerGrant).trim() : undefined;
}

function extractPortalTokenFromReq(req: any): string | undefined {
  const cookieToken = req?.cookies?.portal_session;
  if (cookieToken) return cookieToken;
  const cookieHeader =
    typeof req?.headers?.get === "function"
      ? req.headers.get("cookie")
      : req?.headers?.cookie;
  if (cookieHeader) {
    const match = String(cookieHeader).match(/portal_session=([^;]+)/);
    if (match) return match[1];
  }
  const headerToken =
    typeof req?.headers?.get === "function"
      ? req.headers.get("x-portal-token")
      : req?.headers?.["x-portal-token"];
  if (headerToken) return String(headerToken);
  return undefined;
}

async function resolveStorageKeyScanOwners(cleanKey: string): Promise<number[]> {
  const ids = new Set<number>();
  const studentPrefixMatch = cleanKey.match(/^client-files\/student-(\d+)\//i);
  if (studentPrefixMatch && Number(studentPrefixMatch[1]) > 0) {
    ids.add(Number(studentPrefixMatch[1]));
  }
  const cfDb = (globalThis as Record<string, any>).__CF_ENV_DB__;
  if (cfDb) {
    try {
      const row = (await cfDb
        .prepare("SELECT student_contact_id, client_id FROM vault_scan_sessions WHERE file_key = ? LIMIT 1")
        .bind(cleanKey)
        .first()) as any;
      if (row) {
        if (Number(row.student_contact_id) > 0) ids.add(Number(row.student_contact_id));
        if (Number(row.client_id) > 0) ids.add(Number(row.client_id));
      }
    } catch {}
  }
  return Array.from(ids);
}

async function resolveStorageKeyOwnerContactIds(cleanKey: string): Promise<number[]> {
  const targetUrl = `/storage/${cleanKey}`;
  const ids = new Set<number>(await resolveStorageKeyScanOwners(cleanKey));

  for (const files of Array.from(inMemoryVaultFiles.values())) {
    for (const f of files) {
      if (
        f.fileKey === cleanKey ||
        f.fileUrl === targetUrl ||
        (typeof f.fileUrl === "string" && f.fileUrl.endsWith(`/${cleanKey}`))
      ) {
        if (Number(f.studentContactId) > 0) ids.add(Number(f.studentContactId));
        if (Number(f.studentId) > 0) ids.add(Number(f.studentId));
        if (Number(f.clientId) > 0) ids.add(Number(f.clientId));
      }
    }
  }

  const conn = await getDb();
  if (conn) {
    try {
      const dbFiles = await conn
        .select()
        .from(clientFiles)
        .where(or(eq(clientFiles.fileKey, cleanKey), eq(clientFiles.fileUrl, targetUrl)));
      for (const f of dbFiles) {
        if (Number(f.studentContactId) > 0) ids.add(Number(f.studentContactId));
        if (Number(f.clientId) > 0) ids.add(Number(f.clientId));
      }
    } catch {}

    try {
      const dbIeps = await conn
        .select()
        .from(iepDocuments)
        .where(
          or(
            eq(iepDocuments.currentFileKey, cleanKey),
            eq(iepDocuments.currentFileUrl, targetUrl),
            eq(iepDocuments.previousFileKey, cleanKey),
            eq(iepDocuments.previousFileUrl, targetUrl)
          )
        );
      for (const d of dbIeps) {
        if (Number(d.contactId) > 0) ids.add(Number(d.contactId));
      }
    } catch {}

    try {
      const dbDrafts = await conn
        .select()
        .from(draftIepHistory)
        .where(or(eq(draftIepHistory.fileKey, cleanKey), eq(draftIepHistory.fileUrl, targetUrl)));
      for (const d of dbDrafts) {
        if (Number(d.contactId) > 0) ids.add(Number(d.contactId));
      }
    } catch {}
  }

  return Array.from(ids);
}

export async function authorizeStorageKeyAccess(
  req: any,
  res: any,
  key: string
): Promise<{ status: 200 | 401 | 403; message?: string }> {
  const cleanKey = String(key || "").replace(/^\/+/, "");
  const hasTraversalSegment = cleanKey.split(/[\\/]/).some((seg) => seg === "..");
  if (!cleanKey || hasTraversalSegment) {
    return { status: 403, message: "Invalid storage key" };
  }

  // Scoped short-lived artifact download grant for an authenticated local AI pull-worker
  const workerGrant = extractWorkerGrantFromReq(req);
  if (workerGrant) {
    const verified = await verifyWorkerArtifactGrant(workerGrant, cleanKey);
    if (verified.valid) {
      return { status: 200 };
    }
    return { status: 403, message: verified.reason || "Invalid worker artifact grant" };
  }

  const ctx = await createContext({ req, res } as any);
  const user = (req as any)?.user || ctx.user;

  let portalContactId: number | null = null;
  const portalToken = extractPortalTokenFromReq(req);
  if (!user && portalToken) {
    portalContactId = await resolveValidPortalSessionContactId(portalToken);
  }

  if (!user && !portalContactId) {
    return { status: 401, message: "Authentication required to access stored documents" };
  }

  // Non-PHI Waypoint Radio audio library is accessible to any authenticated staff or portal client
  if (cleanKey.startsWith("Waypoint Radio/")) {
    if (user) {
      const staffAccess = await resolveStaffAccess(user);
      if (
        staffAccess.accountStatus === "inactive" ||
        Number(user.id) === 9060031 ||
        user.openId === "katkins-admin-openid"
      ) {
        return { status: 403, message: "Account is deactivated or unauthorized" };
      }
    }
    return { status: 200 };
  }

  if (user) {
    const staffAccess = await resolveStaffAccess(user);
    if (
      staffAccess.accountStatus === "inactive" ||
      Number(user.id) === 9060031 ||
      user.openId === "katkins-admin-openid"
    ) {
      return { status: 403, message: "Account is deactivated or unauthorized" };
    }

    if (staffAccess.isStaff) {
      const filesLevel = checkBackendCaseAccess(staffAccess, "files");
      if (filesLevel === "none") {
        return {
          status: 403,
          message: "Staff role does not have case document access ('files' permission is 'none')",
        };
      }
      // Enforce strict assigned-advocate isolation for non-admin advocates on student/client files
      if (staffAccess.primaryRole === "advocate" && !staffAccess.hasAdminAccess) {
        const staffTargetIds = await resolveStorageKeyOwnerContactIds(cleanKey);
        if (staffTargetIds.length > 0) {
          const assigned = await isStaffAssignedToStudentCase(staffAccess, staffTargetIds);
          if (!assigned) {
            return {
              status: 403,
              message: "Access denied: you are not assigned to this student case",
            };
          }
        } else if (
          cleanKey.startsWith("client-files/") ||
          cleanKey.startsWith("iep-documents/")
        ) {
          return {
            status: 403,
            message: "Access denied: student case assignment could not be verified for this document",
          };
        }
      }
      return { status: 200 };
    }
  }

  // Client / parent caller: first block internal-only storage prefixes or visibility-restricted keys
  const baseKeyVisible = await isFileVisibleToClient({ fileKey: cleanKey, fileUrl: `/storage/${cleanKey}` });
  if (!baseKeyVisible) {
    return {
      status: 403,
      message: "Access denied: document is restricted to authorized Waypoint staff",
    };
  }

  // Client / parent caller: must own the file record matching this storage key AND it must be client-visible
  const targetUrl = `/storage/${cleanKey}`;
  const candidateOwnerIds = new Set<number>();
  let matchedExplicitlyHidden = false;

  for (const files of Array.from(inMemoryVaultFiles.values())) {
    for (const f of files) {
      if (
        f.fileKey === cleanKey ||
        f.fileUrl === targetUrl ||
        (typeof f.fileUrl === "string" && f.fileUrl.endsWith(`/${cleanKey}`))
      ) {
        const visible = await isFileVisibleToClient({
          id: f.id,
          fileKey: f.fileKey || cleanKey,
          fileUrl: f.fileUrl || targetUrl,
          category: f.category,
          visibleToClient: (f as any).visibleToClient,
        });
        if (!visible) {
          matchedExplicitlyHidden = true;
          continue;
        }
        if (Number(f.clientId) > 0) candidateOwnerIds.add(Number(f.clientId));
        if (Number(f.studentId) > 0) candidateOwnerIds.add(Number(f.studentId));
        if (Number(f.studentContactId) > 0) candidateOwnerIds.add(Number(f.studentContactId));
      }
    }
  }

  const conn = await getDb();
  if (conn) {
    try {
      const dbFiles = await conn
        .select()
        .from(clientFiles)
        .where(or(eq(clientFiles.fileKey, cleanKey), eq(clientFiles.fileUrl, targetUrl)));
      for (const f of dbFiles) {
        const visible = await isFileVisibleToClient({
          id: f.id,
          fileKey: f.fileKey || cleanKey,
          fileUrl: f.fileUrl || targetUrl,
          category: f.category,
        });
        if (!visible) {
          matchedExplicitlyHidden = true;
          continue;
        }
        if (Number(f.clientId) > 0) candidateOwnerIds.add(Number(f.clientId));
        if (Number(f.studentContactId) > 0) candidateOwnerIds.add(Number(f.studentContactId));
        if (Number((f as any).studentId) > 0) candidateOwnerIds.add(Number((f as any).studentId));
      }
    } catch {}

    try {
      const dbIepDocs = await conn
        .select()
        .from(iepDocuments)
        .where(
          or(
            eq(iepDocuments.currentFileKey, cleanKey),
            eq(iepDocuments.currentFileUrl, targetUrl),
            eq(iepDocuments.previousFileKey, cleanKey),
            eq(iepDocuments.previousFileUrl, targetUrl)
          )
        );
      for (const d of dbIepDocs) {
        if (Number(d.contactId) > 0) candidateOwnerIds.add(Number(d.contactId));
      }
    } catch {}

    try {
      const dbDraftDocs = await conn
        .select()
        .from(draftIepHistory)
        .where(or(eq(draftIepHistory.fileKey, cleanKey), eq(draftIepHistory.fileUrl, targetUrl)));
      for (const d of dbDraftDocs) {
        if (Number(d.contactId) > 0) candidateOwnerIds.add(Number(d.contactId));
      }
    } catch {}

    try {
      const dbAgreements = await conn
        .select()
        .from(agreements)
        .where(
          or(
            eq(agreements.signedPdfKey, cleanKey),
            eq(agreements.signedPdfUrl, targetUrl),
            eq(agreements.signatureKey, cleanKey),
            eq(agreements.signatureUrl, targetUrl)
          )
        );
      for (const ag of dbAgreements) {
        if (Number(ag.clientId) > 0) candidateOwnerIds.add(Number(ag.clientId));
        if (Number(ag.studentContactId) > 0) candidateOwnerIds.add(Number(ag.studentContactId));
      }
    } catch {}
  }

  // Also include deterministic student key owner & vault_scan_sessions (covers freshly uploaded scans!)
  const extraScanOwners = await resolveStorageKeyScanOwners(cleanKey);
  for (const oid of extraScanOwners) {
    candidateOwnerIds.add(oid);
  }

  if (matchedExplicitlyHidden && candidateOwnerIds.size === 0) {
    return {
      status: 403,
      message: "Access denied: document is restricted to authorized Waypoint staff",
    };
  }

  if (candidateOwnerIds.size === 0) {
    return { status: 403, message: "Access denied: document ownership could not be verified" };
  }

  for (const ownerId of Array.from(candidateOwnerIds)) {
    const owns = await isClientOwnedContactId(
      {
        user: user || (portalContactId ? { id: portalContactId, contactId: portalContactId } : null),
        portalContactId,
      },
      ownerId
    );
    if (owns) {
      return { status: 200 };
    }
  }

  return {
    status: 403,
    message: "You do not have permission to download another family's document",
  };
}

export function registerStorageProxy(app: Express) {
  const handler = async (req: any, res: any) => {
    const rawKey = (req.params as Record<string, string>)[0];
    if (!rawKey) {
      res.status(400).send("Missing storage key");
      return;
    }
    let key = rawKey;
    try {
      key = decodeURIComponent(rawKey);
    } catch {
      key = rawKey;
    }

    const authResult = await authorizeStorageKeyAccess(req, res, key);
    if (authResult.status !== 200) {
      res.status(authResult.status).json({ error: authResult.message || "Access denied" });
      return;
    }

    try {
      // 0. Check local disk in uploads/ (strictly confined inside uploads directory)
      const uploadsRoot = path.resolve(process.cwd(), "uploads");
      const localFilePath = path.resolve(uploadsRoot, key);
      if (
        localFilePath.startsWith(uploadsRoot + path.sep) &&
        fs.existsSync(localFilePath) &&
        fs.statSync(localFilePath).isFile()
      ) {
        const ext = path.extname(localFilePath).toLowerCase();
        const mimeTypes: Record<string, string> = {
          ".pdf": "application/pdf",
          ".png": "image/png",
          ".jpg": "image/jpeg",
          ".jpeg": "image/jpeg",
          ".webp": "image/webp",
          ".txt": "text/plain",
          ".mp3": "audio/mpeg",
          ".wav": "audio/wav",
        };
        res.set("Content-Type", mimeTypes[ext] || "application/octet-stream");
        if (ext === ".pdf") {
          res.set("Content-Disposition", "inline");
        }
        res.set("Cache-Control", key.startsWith("Waypoint Radio/") ? "private, max-age=3600" : "private, no-store");
        res.set("Vary", "Cookie, Authorization");
        res.sendFile(localFilePath);
        return;
      }

      // 0b. Check bundled Waypoint Radio audio in client/public/radio-audio/ (strictly confined)
      if (key.startsWith("Waypoint Radio/")) {
        const publicRadioRoot = path.resolve(process.cwd(), "client", "public", "radio-audio");
        const publicAudioPath = path.resolve(publicRadioRoot, key);
        if (
          publicAudioPath.startsWith(publicRadioRoot + path.sep) &&
          fs.existsSync(publicAudioPath) &&
          fs.statSync(publicAudioPath).isFile()
        ) {
          const ext = path.extname(publicAudioPath).toLowerCase();
          res.set("Content-Type", ext === ".wav" ? "audio/wav" : "audio/mpeg");
          res.set("Accept-Ranges", "bytes");
          res.set("Access-Control-Allow-Origin", "*");
          res.set("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS");
          res.set("Cache-Control", "private, max-age=3600");
          res.sendFile(publicAudioPath);
          return;
        }
      }

      // 1. Check Cloudflare D1 / SQLite file_blobs
      const { queryCloudflareD1 } = await import("./d1Client");
      const rows = await queryCloudflareD1(
        "SELECT mime_type, base64_data FROM file_blobs WHERE key = ?",
        [key]
      );
      if (rows && rows.length > 0 && rows[0].base64_data) {
        const buffer = Buffer.from(rows[0].base64_data, "base64");
        const ct = rows[0].mime_type || "application/pdf";
        res.set("Content-Type", ct);
        if (String(ct).includes("pdf")) {
          res.set("Content-Disposition", "inline");
        }
        res.set("Cache-Control", key.startsWith("Waypoint Radio/") ? "private, max-age=3600" : "private, no-store");
        res.set("Vary", "Cookie, Authorization");
        res.send(buffer);
        return;
      }

      // 1a. Check chunked Vault Scanned PDFs in D1 / SQLite vault_file_chunks or memory
      try {
        const { readVaultScanBinary } = await import("../services/searchablePdfOcrService");
        const scanBuf = await readVaultScanBinary(key);
        if (scanBuf && scanBuf.length > 0) {
          res.set("Content-Type", "application/pdf");
          res.set("Content-Disposition", "inline");
          res.set("Cache-Control", "private, no-store");
          res.set("Vary", "Cookie, Authorization");
          res.send(scanBuf);
          return;
        }
      } catch {}

      // 1b. Check chunked Waypoint Radio audio in D1 / SQLite radio_audio_chunks
      try {
        const chunkRows = await queryCloudflareD1(
          "SELECT chunk_index, mime_type, data_b64 FROM radio_audio_chunks WHERE file_key = ? ORDER BY chunk_index ASC",
          [key]
        );
        if (chunkRows && chunkRows.length > 0) {
          const parts = chunkRows.map((r: any) => Buffer.from(String(r.data_b64 || ""), "base64"));
          const buffer = Buffer.concat(parts);
          res.set("Content-Type", String(chunkRows[0]?.mime_type || "audio/mpeg"));
          res.set("Accept-Ranges", "bytes");
          res.set("Access-Control-Allow-Origin", "*");
          res.set("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS");
          res.set("Cache-Control", "private, max-age=3600");
          res.send(buffer);
          return;
        }
      } catch {
        // table may not exist yet; continue to R2 fallback
      }

      // 2. Fall back to R2 signed URL
      const signedUrl = await getR2SignedDownloadUrl(key);
      res.set("Cache-Control", "private, no-store");
      res.set("Vary", "Cookie, Authorization");
      res.redirect(307, signedUrl);
    } catch (err) {
      console.error("[StorageProxy] failed:", err);
      res.status(502).send("Storage proxy error");
    }
  };

  app.get("/storage/*", handler);
  app.get("/manus-storage/*", handler);
}
