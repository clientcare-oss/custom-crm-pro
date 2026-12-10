import type { Express, Request as ExpressRequest, Response as ExpressResponse } from "express";
import { eq } from "drizzle-orm";
import { getR2SignedUploadUrl } from "./_core/r2Client";
import { createClientFile, getDb } from "./db";
import { createContext } from "./_core/context";
import {
  resolveStaffAccess,
  checkBackendCaseAccess,
  isStaffAssignedToStudentCase,
} from "./_core/staffAccess";
import { isClientOwnedContactId, resolveValidPortalSessionContactId } from "./_core/trpc";
import { portalSessions } from "../drizzle/schema";
import {
  saveVaultScanChunk,
  finalizeVaultScanSession,
  processVaultScanOcrJob,
  signScanOcrStepToken,
  verifyScanOcrStepToken,
} from "./services/searchablePdfOcrService";

function extractPortalToken(req: any): string | undefined {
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

export async function authorizeFileUploadRequest(
  req: any,
  res: any,
  opts?: { targetContactId?: number | null; requireTargetOwnershipForClient?: boolean }
): Promise<{
  status: 200 | 401 | 403;
  message?: string;
  uploaderUserId?: number;
  isStaff?: boolean;
}> {
  const ctx = await createContext({ req, res } as any);
  const user = (req as any)?.user || ctx.user;

  let portalContactId: number | null = null;
  const portalToken = extractPortalToken(req);
  if (!user && portalToken) {
    portalContactId = await resolveValidPortalSessionContactId(portalToken);
  }

  if (!user && !portalContactId) {
    return { status: 401, message: "Authentication required to upload files" };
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
      if (filesLevel !== "edit" && filesLevel !== "manage") {
        return {
          status: 403,
          message: "Staff role does not have document upload permission ('files' edit access required)",
        };
      }
      const targetId = Number(opts?.targetContactId || 0);
      if (
        staffAccess.primaryRole === "advocate" &&
        !staffAccess.hasAdminAccess &&
        targetId > 0
      ) {
        const assigned = await isStaffAssignedToStudentCase(staffAccess, [targetId]);
        if (!assigned) {
          return {
            status: 403,
            message: "Access denied: you are not assigned to this student case",
          };
        }
      }
      return { status: 200, uploaderUserId: Number(user.id), isStaff: true };
    }
  }

  // Client / parent caller: verify target contact ownership if provided or required
  const targetId = Number(opts?.targetContactId || 0);
  if (opts?.requireTargetOwnershipForClient && targetId <= 0) {
    return { status: 403, message: "Valid student/client ID is required to upload files" };
  }

  if (targetId > 0) {
    const owns = await isClientOwnedContactId(
      {
        user: user || (portalContactId ? { id: portalContactId, contactId: portalContactId } : null),
        portalContactId,
      },
      targetId
    );
    if (!owns) {
      return {
        status: 403,
        message: "You do not have permission to upload files to another family's record",
      };
    }
  }

  return {
    status: 200,
    uploaderUserId: Number(user?.id || portalContactId || targetId || 0),
    isStaff: false,
  };
}

function triggerBackgroundScanOcr(
  scanSessionId: string,
  originUrl?: string | null,
  hopCount = 0
): void {
  const isVitest = process.env.NODE_ENV === "test" || Boolean(process.env.VITEST);
  if (isVitest) return;
  const MAX_CHAIN_HOPS = 60; // Supports up to 360+ pages unattended (6 pages/hop)

  const waitUntil = (globalThis as Record<string, any>).__CF_WAIT_UNTIL__;
  const isCfWorker = typeof waitUntil === "function";

  const run = (async () => {
    try {
      const startedAt = Date.now();
      // On Cloudflare Workers, run up to 2 fast parallel batches (~12-20s) right inside waitUntil;
      // remaining pages on 80+ page scans drain continuously in the 1-minute cron trigger (15-min budget)!
      const maxImmediateBatches = isCfWorker ? 2 : 1;
      let updated: any = null;
      for (let b = 0; b < maxImmediateBatches; b++) {
        if (b > 0 && Date.now() - startedAt > 18_000) break;
        updated = await processVaultScanOcrJob(scanSessionId, {
          batchSize: 8,
          concurrency: 4,
        });
        if (
          updated.ocrStatus !== "running" ||
          updated.ocrPagesCompleted >= updated.ocrPagesTotal
        ) {
          break;
        }
      }

      if (
        updated &&
        updated.ocrStatus === "running" &&
        updated.ocrPagesCompleted < updated.ocrPagesTotal &&
        hopCount < MAX_CHAIN_HOPS &&
        !isCfWorker
      ) {
        // Node/Express runtime: continue draining batches asynchronously in-process
        setTimeout(() => triggerBackgroundScanOcr(scanSessionId, originUrl, hopCount + 1), 50);
      }
    } catch (err) {
      console.warn("[ScanUpload] Background OCR batch warning:", err);
    }
  })();

  if (isCfWorker) {
    try {
      waitUntil(run);
    } catch {}
  }
}

/**
 * Shared Cloudflare Worker handler for `/api/files/scan-upload/chunk`,
 * `/api/files/scan-upload/complete`, and `/api/files/confirm`.
 */
export async function handleScanUploadWorkerRequest(request: Request): Promise<Response | null> {
  const url = new URL(request.url);
  const cleanPath = url.pathname.replace(/\/$/, "");
  const jsonHeaders = {
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
  };

  if (cleanPath === "/api/internal/scan-ocr/step" && request.method === "POST") {
    try {
      const body = (await request.json().catch(() => ({}))) as any;
      const scanSessionId = String(body?.scanSessionId || "").trim();
      const hopCount = Math.max(1, Number(body?.hopCount || 1));
      const token = request.headers.get("x-scan-ocr-token");
      if (!scanSessionId || !verifyScanOcrStepToken(scanSessionId, token)) {
        return new Response(JSON.stringify({ error: "Unauthorized OCR continuation request." }), {
          status: 401,
          headers: jsonHeaders,
        });
      }
      triggerBackgroundScanOcr(scanSessionId, url.origin, hopCount);
      return new Response(
        JSON.stringify({ accepted: true, scanSessionId, hopCount }),
        { status: 202, headers: jsonHeaders }
      );
    } catch (err: any) {
      console.error("[Worker ScanOcrStep Error]", err);
      return new Response(JSON.stringify({ error: "Failed to schedule OCR continuation step." }), {
        status: 500,
        headers: jsonHeaders,
      });
    }
  }

  if (cleanPath === "/api/files/scan-upload/chunk" && request.method === "POST") {
    try {
      const scanSessionId = String(url.searchParams.get("scanSessionId") || "").trim();
      const studentId = Number(url.searchParams.get("studentId") || 0);
      const chunkIndex = Number(url.searchParams.get("chunkIndex") ?? -1);
      const totalChunks = Number(url.searchParams.get("totalChunks") || 0);
      const totalBytes = Number(url.searchParams.get("totalBytes") || 0);
      const fileName = String(url.searchParams.get("fileName") || "Scanned_Document.pdf");

      if (!scanSessionId || studentId <= 0 || chunkIndex < 0 || totalChunks <= 0) {
        return new Response(JSON.stringify({ error: "Invalid scan upload chunk parameters." }), {
          status: 400,
          headers: jsonHeaders,
        });
      }

      const auth = await authorizeFileUploadRequest(request, {}, {
        targetContactId: studentId,
        requireTargetOwnershipForClient: true,
      });
      if (auth.status !== 200) {
        return new Response(JSON.stringify({ error: auth.message || "Unauthorized" }), {
          status: auth.status,
          headers: jsonHeaders,
        });
      }

      const ab = await request.arrayBuffer();
      if (!ab || ab.byteLength === 0 || ab.byteLength > 1024 * 1024) {
        return new Response(
          JSON.stringify({ error: "Chunk size must be between 1 byte and 1 MB." }),
          { status: 400, headers: jsonHeaders }
        );
      }

      const saved = await saveVaultScanChunk({
        scanSessionId,
        studentContactId: studentId,
        fileName,
        chunkIndex,
        totalChunks,
        totalBytes: totalBytes || ab.byteLength,
        mimeType: "application/pdf",
        bytes: new Uint8Array(ab),
      });

      return new Response(JSON.stringify({ ok: true, ...saved }), {
        status: 200,
        headers: jsonHeaders,
      });
    } catch (err: any) {
      console.error("[Worker ScanChunk Error]", err);
      return new Response(
        JSON.stringify({ error: err?.message || "Failed to save upload chunk." }),
        { status: 500, headers: jsonHeaders }
      );
    }
  }

  if (cleanPath === "/api/files/scan-upload/complete" && request.method === "POST") {
    try {
      const body = (await request.json().catch(() => ({}))) as any;
      const scanSessionId = String(body.scanSessionId || "").trim();
      const studentId = Number(body.studentId || 0);
      const fileName = String(body.fileName || "Scanned_Document.pdf");
      if (!scanSessionId || studentId <= 0) {
        return new Response(JSON.stringify({ error: "scanSessionId and studentId are required." }), {
          status: 400,
          headers: jsonHeaders,
        });
      }

      const auth = await authorizeFileUploadRequest(request, {}, {
        targetContactId: studentId,
        requireTargetOwnershipForClient: true,
      });
      if (auth.status !== 200) {
        return new Response(JSON.stringify({ error: auth.message || "Unauthorized" }), {
          status: auth.status,
          headers: jsonHeaders,
        });
      }

      const { session, deduplicated } = await finalizeVaultScanSession({
        scanSessionId,
        studentContactId: studentId,
        uploaderUserId: auth.uploaderUserId || studentId,
        isAdminOrStaff: auth.isStaff,
        fileName,
        fileKey: body.fileKey,
        fileUrl: body.fileUrl,
        fileSize: Number(body.fileSize || 0),
        pageCount: Number(body.pageCount || 1),
        category: body.category,
        documentType: body.documentType,
        uploadMode: body.uploadMode === "r2_presign" ? "r2_presign" : "chunked",
        totalChunks: Number(body.totalChunks || 0),
      });

      if (!deduplicated && session.ocrStatus === "queued") {
        triggerBackgroundScanOcr(session.scanSessionId, url.origin, 0);
      }

      return new Response(
        JSON.stringify({
          fileId: session.fileId,
          scanSessionId: session.scanSessionId,
          fileName: session.fileName,
          fileUrl: session.fileUrl,
          fileKey: session.fileKey,
          fileSize: session.fileSize,
          pageCount: session.pageCount,
          category: session.category,
          documentType: session.documentType,
          ocrStatus: session.ocrStatus,
          ocrProvider: session.ocrProvider,
          ocrPagesCompleted: session.ocrPagesCompleted,
          ocrPagesTotal: session.ocrPagesTotal,
          ocrErrorMessage: session.ocrErrorMessage,
          searchablePdfReady: session.searchablePdfReady,
          accessibleToAdvocate: Boolean(session.fileId && session.status === "saved"),
          storagePath: session.uploadMode === "r2_presign" ? "r2" : "d1_vault_file_chunks",
          deduplicated,
        }),
        { status: 200, headers: jsonHeaders }
      );
    } catch (err: any) {
      console.error("[Worker ScanComplete Error]", err);
      return new Response(
        JSON.stringify({ error: err?.message || "Failed to finalize scanned PDF." }),
        { status: 500, headers: jsonHeaders }
      );
    }
  }

  if (cleanPath === "/api/files/confirm" && request.method === "POST") {
    try {
      const body = (await request.json().catch(() => ({}))) as any;
      const { clientId, studentContactId, projectId, fileName, fileKey, fileUrl, fileSize, category } =
        body;
      const targetId = Number(studentContactId || clientId || 0);
      if (!targetId || !fileName || !fileKey || !fileUrl) {
        return new Response(JSON.stringify({ error: "Missing required fields" }), {
          status: 400,
          headers: jsonHeaders,
        });
      }
      const auth = await authorizeFileUploadRequest(request, {}, {
        targetContactId: targetId,
        requireTargetOwnershipForClient: true,
      });
      if (auth.status !== 200) {
        return new Response(JSON.stringify({ error: auth.message || "Unauthorized" }), {
          status: auth.status,
          headers: jsonHeaders,
        });
      }
      const result = await createClientFile({
        clientId: auth.uploaderUserId || targetId,
        studentContactId: targetId,
        projectId: projectId || null,
        fileName,
        fileUrl,
        fileKey,
        fileSize: fileSize || 0,
        category: category || "ieps-504s",
        mimeType: "application/pdf",
        uploadedBy: auth.uploaderUserId || targetId,
      });
      return new Response(JSON.stringify({ success: true, file: result }), {
        status: 200,
        headers: jsonHeaders,
      });
    } catch (err: any) {
      return new Response(JSON.stringify({ error: "Failed to save file metadata" }), {
        status: 500,
        headers: jsonHeaders,
      });
    }
  }

  return null;
}

async function readRawExpressBodyBuffer(req: ExpressRequest, maxBytes = 2 * 1024 * 1024): Promise<Buffer> {
  if (Buffer.isBuffer((req as any).body)) {
    return (req as any).body;
  }
  if ((req as any).body instanceof Uint8Array) {
    return Buffer.from((req as any).body);
  }
  return await new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on("data", (chunk: Buffer | Uint8Array | string) => {
      const b = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      total += b.length;
      if (total > maxBytes) {
        reject(new Error("Chunk exceeds maximum size."));
        return;
      }
      chunks.push(b);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

export function registerFileUploadRoutes(app: Express) {
  // Resumable 512 KB binary chunk upload for Parent Portal Camera Scanner
  app.post(
    "/api/files/scan-upload/chunk",
    async (req: ExpressRequest, res: ExpressResponse) => {
      try {
        const scanSessionId = String(req.query.scanSessionId || "").trim();
        const studentId = Number(req.query.studentId || 0);
        const chunkIndex = Number(req.query.chunkIndex ?? -1);
        const totalChunks = Number(req.query.totalChunks || 0);
        const totalBytes = Number(req.query.totalBytes || 0);
        const fileName = String(req.query.fileName || "Scanned_Document.pdf");

        if (!scanSessionId || studentId <= 0 || chunkIndex < 0 || totalChunks <= 0) {
          return res.status(400).json({ error: "Invalid scan upload chunk parameters." });
        }

        const auth = await authorizeFileUploadRequest(req, res, {
          targetContactId: studentId,
          requireTargetOwnershipForClient: true,
        });
        if (auth.status !== 200) {
          return res.status(auth.status).json({ error: auth.message });
        }

        const bodyBuf = await readRawExpressBodyBuffer(req, 1024 * 1024 + 4096);
        if (!bodyBuf || bodyBuf.length === 0 || bodyBuf.length > 1024 * 1024) {
          return res.status(400).json({ error: "Chunk size must be between 1 byte and 1 MB." });
        }

        const saved = await saveVaultScanChunk({
          scanSessionId,
          studentContactId: studentId,
          fileName,
          chunkIndex,
          totalChunks,
          totalBytes: totalBytes || bodyBuf.length,
          mimeType: "application/pdf",
          bytes: bodyBuf,
        });

        return res.json({ ok: true, ...saved });
      } catch (err: any) {
        console.error("[FileUpload] Scan chunk error:", err);
        return res.status(500).json({ error: err?.message || "Failed to save upload chunk." });
      }
    }
  );

  // Idempotent finalize for scanned PDF (both R2 presigned and chunked uploads)
  app.post("/api/files/scan-upload/complete", async (req: ExpressRequest, res: ExpressResponse) => {
    try {
      const {
        scanSessionId,
        studentId,
        fileName,
        fileKey,
        fileUrl,
        fileSize,
        pageCount,
        category,
        documentType,
        uploadMode,
        totalChunks,
      } = req.body || {};

      const targetStudentId = Number(studentId || 0);
      if (!scanSessionId || targetStudentId <= 0) {
        return res.status(400).json({ error: "scanSessionId and studentId are required." });
      }

      const auth = await authorizeFileUploadRequest(req, res, {
        targetContactId: targetStudentId,
        requireTargetOwnershipForClient: true,
      });
      if (auth.status !== 200) {
        return res.status(auth.status).json({ error: auth.message });
      }

      const { session, deduplicated } = await finalizeVaultScanSession({
        scanSessionId: String(scanSessionId),
        studentContactId: targetStudentId,
        uploaderUserId: auth.uploaderUserId || targetStudentId,
        isAdminOrStaff: auth.isStaff,
        fileName: String(fileName || "Scanned_Document.pdf"),
        fileKey,
        fileUrl,
        fileSize: Number(fileSize || 0),
        pageCount: Number(pageCount || 1),
        category,
        documentType,
        uploadMode: uploadMode === "r2_presign" ? "r2_presign" : "chunked",
        totalChunks: Number(totalChunks || 0),
      });

      if (!deduplicated && session.ocrStatus === "queued") {
        triggerBackgroundScanOcr(session.scanSessionId, null, 0);
      }

      return res.json({
        fileId: session.fileId,
        scanSessionId: session.scanSessionId,
        fileName: session.fileName,
        fileUrl: session.fileUrl,
        fileKey: session.fileKey,
        fileSize: session.fileSize,
        pageCount: session.pageCount,
        category: session.category,
        documentType: session.documentType,
        ocrStatus: session.ocrStatus,
        ocrProvider: session.ocrProvider,
        ocrPagesCompleted: session.ocrPagesCompleted,
        ocrPagesTotal: session.ocrPagesTotal,
        ocrErrorMessage: session.ocrErrorMessage,
        searchablePdfReady: session.searchablePdfReady,
        accessibleToAdvocate: Boolean(session.fileId && session.status === "saved"),
        storagePath: session.uploadMode === "r2_presign" ? "r2" : "d1_vault_file_chunks",
        deduplicated,
      });
    } catch (err: any) {
      console.error("[FileUpload] Scan complete error:", err);
      return res.status(500).json({ error: err?.message || "Failed to finalize scanned PDF." });
    }
  });

  // Step 1: Request a presigned upload URL
  app.post("/api/files/presign", async (req: ExpressRequest, res: ExpressResponse) => {
    try {
      const auth = await authorizeFileUploadRequest(req, res, {
        targetContactId: req.body?.studentContactId
          ? Number(req.body.studentContactId)
          : req.body?.clientId
          ? Number(req.body.clientId)
          : null,
      });
      if (auth.status !== 200) {
        return res.status(auth.status).json({ error: auth.message });
      }

      const { fileName, fileSize, scanSessionId, studentContactId, clientId } = req.body;

      if (!fileName || typeof fileName !== "string") {
        return res.status(400).json({ error: "fileName is required" });
      }

      if (!fileName.toLowerCase().endsWith(".pdf")) {
        return res.status(400).json({ error: "Only PDF files are accepted." });
      }

      if (fileSize && fileSize > 1024 * 1024 * 1024) {
        return res.status(400).json({ error: "File size exceeds 1GB limit." });
      }

      const targetStudent = Number(studentContactId || clientId || 0);
      const sanitizedName = fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
      const fileKey =
        scanSessionId && targetStudent > 0
          ? `client-files/student-${targetStudent}/${String(scanSessionId).replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 48)}_${sanitizedName}`
          : `client-files/${Date.now()}_${crypto.randomUUID().replace(/-/g, "").slice(0, 8)}_${sanitizedName}`;

      const uploadUrl = await getR2SignedUploadUrl(fileKey, "application/pdf");

      return res.json({
        uploadUrl,
        fileKey,
        fileUrl: `/storage/${fileKey}`,
      });
    } catch (error: any) {
      console.error("[FileUpload] Presign error:", error);
      return res.status(500).json({ error: "Failed to generate upload URL" });
    }
  });

  // IEP-specific presign endpoint (accepts PDF, DOC, DOCX, images)
  app.post("/api/files/iep-presign", async (req: ExpressRequest, res: ExpressResponse) => {
    try {
      const auth = await authorizeFileUploadRequest(req, res, {
        targetContactId: req.body?.clientId ? Number(req.body.clientId) : null,
      });
      if (auth.status !== 200) {
        return res.status(auth.status).json({ error: auth.message });
      }

      const { fileName, fileSize } = req.body;
      if (!fileName || typeof fileName !== "string") {
        return res.status(400).json({ error: "fileName is required" });
      }
      const ext = fileName.toLowerCase().split(".").pop() ?? "";
      const allowed = ["pdf", "doc", "docx", "png", "jpg", "jpeg"];
      if (!allowed.includes(ext)) {
        return res
          .status(400)
          .json({ error: "Only PDF, DOC, DOCX, or image files are accepted." });
      }
      if (fileSize && fileSize > 100 * 1024 * 1024) {
        return res.status(400).json({ error: "File size exceeds 100MB limit." });
      }
      const hash = crypto.randomUUID().replace(/-/g, "").slice(0, 8);
      const sanitizedName = fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
      const fileKey = `iep-documents/${Date.now()}_${hash}_${sanitizedName}`;
      const mimeMap: Record<string, string> = {
        pdf: "application/pdf",
        doc: "application/msword",
        docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        png: "image/png",
        jpg: "image/jpeg",
        jpeg: "image/jpeg",
      };
      const contentType = mimeMap[ext] || "application/octet-stream";
      const uploadUrl = await getR2SignedUploadUrl(fileKey, contentType);
      return res.json({
        uploadUrl,
        fileKey,
        fileUrl: `/storage/${fileKey}`,
      });
    } catch (error: any) {
      console.error("[IEPUpload] Presign error:", error);
      return res.status(500).json({ error: "Failed to generate upload URL" });
    }
  });

  // Step 2: Confirm the upload and save metadata to DB
  app.post("/api/files/confirm", async (req: ExpressRequest, res: ExpressResponse) => {
    try {
      const { clientId, studentContactId, projectId, fileName, fileKey, fileUrl, fileSize, category } =
        req.body;
      const targetId = Number(studentContactId || clientId || 0);

      if (!targetId || !fileName || !fileKey || !fileUrl) {
        return res.status(400).json({ error: "Missing required fields" });
      }

      const auth = await authorizeFileUploadRequest(req, res, {
        targetContactId: targetId,
        requireTargetOwnershipForClient: true,
      });
      if (auth.status !== 200) {
        return res.status(auth.status).json({ error: auth.message });
      }

      const result = await createClientFile({
        clientId: auth.uploaderUserId || targetId,
        studentContactId: targetId,
        projectId: projectId || null,
        fileName,
        fileUrl,
        fileKey,
        fileSize: fileSize || 0,
        category: category || "ieps-504s",
        mimeType: "application/pdf",
        uploadedBy: auth.uploaderUserId || targetId,
      });

      return res.json({ success: true, file: result });
    } catch (error: any) {
      console.error("[FileUpload] Confirm error:", error);
      return res.status(500).json({ error: "Failed to save file metadata" });
    }
  });
}
