/**
 * server/mediaRoutes.ts
 *
 * Dual-runtime (Express + Cloudflare Worker) HTTP endpoints for the
 * Company Media Library (PG-010-MED):
 *
 * 1. `POST /api/media/upload` — Authenticated staff multi-file upload into the
 *    caller's company Media Library folder (never touches Student Document Vault).
 * 2. `GET /api/media/asset/:publicId` — Stable, immutable asset delivery that
 *    survives asset rename and folder move. Serves ONLY `media-library/*` keys
 *    so Student Vault files are strictly excluded.
 */

import type { Express, Request, Response } from "express";
import { sdk } from "./_core/sdk";
import { resolveStaffAccess } from "./_core/staffAccess";
import {
  MAX_MEDIA_UPLOAD_BYTES,
  createMediaAsset,
  getMediaAssetByPublicId,
  readMediaAssetBinary,
  resolveMediaCompanyId,
  type MediaAssetRecord,
} from "./db/mediaLibrary";

const ALLOWED_MEDIA_MIME_PREFIXES = [
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/gif",
  "image/avif",
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "text/plain",
  "text/csv",
];

function isAllowedMediaMime(mimeType: string, fileName: string): boolean {
  const m = String(mimeType || "").toLowerCase().split(";")[0].trim();
  if (ALLOWED_MEDIA_MIME_PREFIXES.includes(m)) return true;
  if (/\.(png|jpe?g|webp|gif|avif|pdf|docx?|xlsx?|pptx?|txt|csv)$/i.test(fileName || "")) {
    return true;
  }
  return false;
}

function buildContentDisposition(fileName: string, forceDownload: boolean): string {
  const safe = String(fileName || "file")
    .replace(/["\\\r\n]/g, "_")
    .trim();
  const mode = forceDownload ? "attachment" : "inline";
  return `${mode}; filename="${safe}"`;
}

/**
 * Cloudflare Worker Fetch handler for `/api/media/*` routes.
 * Returns `null` if the pathname is not a Media Library route.
 */
export async function handleWorkerMediaRequest(request: globalThis.Request): Promise<globalThis.Response | null> {
  const url = new URL(request.url);

  // 1. Stable immutable asset serving: GET /api/media/asset/:publicId
  if (url.pathname.startsWith("/api/media/asset/") && (request.method === "GET" || request.method === "HEAD")) {
    const publicId = decodeURIComponent(url.pathname.replace("/api/media/asset/", "").split("/")[0] || "").trim();
    if (!publicId || publicId.includes("..")) {
      return new globalThis.Response("Invalid asset ID", { status: 400 });
    }

    const asset = await getMediaAssetByPublicId(publicId);
    if (!asset || !asset.storageKey.startsWith("media-library/")) {
      return new globalThis.Response("Media asset not found", { status: 404 });
    }

    const bin = await readMediaAssetBinary(asset.storageKey);
    if (!bin) {
      return new globalThis.Response("Media asset binary unavailable", { status: 404 });
    }

    const forceDownload = url.searchParams.get("download") === "1";
    const headers = new Headers({
      "Content-Type": asset.mimeType || bin.mimeType || "application/octet-stream",
      "Content-Disposition": buildContentDisposition(asset.name, forceDownload),
      "Cache-Control": "public, max-age=300",
      "X-Waypoint-Media-Asset": asset.publicId,
      "X-Content-Type-Options": "nosniff",
    });

    if (request.method === "HEAD") {
      headers.set("Content-Length", String(bin.data.byteLength));
      return new globalThis.Response(null, { status: 200, headers });
    }

    return new globalThis.Response(new Uint8Array(bin.data), { status: 200, headers });
  }

  // 2. Authenticated multi-file upload: POST /api/media/upload
  if (url.pathname === "/api/media/upload" && request.method === "POST") {
    let authUser: any = null;
    try {
      authUser = await sdk.authenticateRequest(request as any);
    } catch {
      authUser = null;
    }
    if (!authUser) {
      return new globalThis.Response(JSON.stringify({ error: "Authentication required" }), {
        status: 401,
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
      });
    }

    const staffAccess = await resolveStaffAccess(authUser);
    if (!staffAccess?.isStaff || staffAccess.accountStatus !== "active") {
      return new globalThis.Response(JSON.stringify({ error: "Staff access required for Media Library uploads" }), {
        status: 403,
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
      });
    }

    const companyId = resolveMediaCompanyId({ user: authUser, staffAccess, req: { headers: request.headers } });

    try {
      const formData = await request.formData();
      const rawFolderId = formData.get("folderId");
      const folderId =
        rawFolderId !== null && String(rawFolderId).trim() !== "" && Number(rawFolderId) > 0
          ? Number(rawFolderId)
          : null;

      const uploaded: any[] = [];
      const entries = formData.getAll("files");
      const single = formData.get("file");
      const allFiles = entries.length > 0 ? entries : single ? [single] : [];

      if (allFiles.length === 0) {
        return new globalThis.Response(JSON.stringify({ error: "No files uploaded" }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }

      for (const entry of allFiles) {
        if (!(entry instanceof File)) continue;
        if (!isAllowedMediaMime(entry.type, entry.name)) {
          return new globalThis.Response(
            JSON.stringify({ error: `Unsupported file type for "${entry.name}"` }),
            { status: 400, headers: { "Content-Type": "application/json" } }
          );
        }
        if (entry.size > MAX_MEDIA_UPLOAD_BYTES) {
          return new globalThis.Response(
            JSON.stringify({ error: `File "${entry.name}" exceeds 20 MB limit` }),
            { status: 400, headers: { "Content-Type": "application/json" } }
          );
        }
        const buf = Buffer.from(await entry.arrayBuffer());
        const asset = await createMediaAsset({
          companyId,
          folderId,
          fileName: entry.name || "file",
          mimeType: entry.type || "application/octet-stream",
          data: buf,
          uploadedBy: Number(authUser.id || 0) || null,
        });
        uploaded.push(asset);
      }

      return new globalThis.Response(JSON.stringify({ assets: uploaded }), {
        status: 200,
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
      });
    } catch (err: any) {
      return new globalThis.Response(
        JSON.stringify({ error: err?.message || "Media upload failed" }),
        { status: 500, headers: { "Content-Type": "application/json" } }
      );
    }
  }

  return null;
}

/**
 * Express route registration for local Node dev (`server/_core/index.ts`).
 */
export function registerMediaLibraryRoutes(app: Express): void {
  // Stable immutable asset serving
  app.get("/api/media/asset/:publicId", async (req: Request, res: Response) => {
    try {
      const publicId = String(req.params.publicId || "").trim();
      if (!publicId || publicId.includes("..")) {
        return res.status(400).send("Invalid asset ID");
      }

      const asset = await getMediaAssetByPublicId(publicId);
      if (!asset || !asset.storageKey.startsWith("media-library/")) {
        return res.status(404).send("Media asset not found");
      }

      const bin = await readMediaAssetBinary(asset.storageKey);
      if (!bin) {
        return res.status(404).send("Media asset binary unavailable");
      }

      const forceDownload = req.query.download === "1";
      res.setHeader("Content-Type", asset.mimeType || bin.mimeType || "application/octet-stream");
      res.setHeader("Content-Disposition", buildContentDisposition(asset.name, forceDownload));
      res.setHeader("Cache-Control", "public, max-age=300");
      res.setHeader("X-Waypoint-Media-Asset", asset.publicId);
      res.setHeader("X-Content-Type-Options", "nosniff");
      return res.send(bin.data);
    } catch (err) {
      console.error("[MediaRoutes] Asset serve error:", err);
      return res.status(500).send("Failed to load media asset");
    }
  });

  // Authenticated multi-file upload via busboy (loaded dynamically so Worker bundle stays clean)
  app.post("/api/media/upload", async (req: Request, res: Response) => {
    let authUser: any = null;
    try {
      authUser = await sdk.authenticateRequest(req);
    } catch {
      authUser = null;
    }
    if (!authUser) {
      return res.status(401).json({ error: "Authentication required" });
    }
    const staffAccess = await resolveStaffAccess(authUser);
    if (!staffAccess?.isStaff || staffAccess.accountStatus !== "active") {
      return res.status(403).json({ error: "Staff access required for Media Library uploads" });
    }

    const companyId = resolveMediaCompanyId({ user: authUser, staffAccess, req });
    const busboyMod = await import("busboy");
    const Busboy = busboyMod.default || (busboyMod as any);
    const bb = Busboy({
      headers: req.headers,
      limits: { fileSize: MAX_MEDIA_UPLOAD_BYTES, files: 25 },
    });

    let folderId: number | null = null;
    const pendingFiles: Array<{ fileName: string; mimeType: string; data: Buffer }> = [];
    let validationError: string | null = null;

    bb.on("field", (name: string, val: string) => {
      if (name === "folderId" && val && Number(val) > 0) {
        folderId = Number(val);
      }
    });

    bb.on("file", (_field: string, file: NodeJS.ReadableStream, info: { filename: string; mimeType: string }) => {
      const fileName = info?.filename || "file";
      const mimeType = info?.mimeType || "application/octet-stream";
      if (!isAllowedMediaMime(mimeType, fileName)) {
        validationError = `Unsupported file type for "${fileName}"`;
        file.resume();
        return;
      }
      const chunks: Buffer[] = [];
      file.on("data", (d: Buffer) => chunks.push(d));
      file.on("end", () => {
        pendingFiles.push({ fileName, mimeType, data: Buffer.concat(chunks) });
      });
    });

    bb.on("finish", async () => {
      try {
        if (validationError) {
          return res.status(400).json({ error: validationError });
        }
        if (pendingFiles.length === 0) {
          return res.status(400).json({ error: "No files uploaded" });
        }
        const uploaded: MediaAssetRecord[] = [];
        for (const f of pendingFiles) {
          const asset = await createMediaAsset({
            companyId,
            folderId,
            fileName: f.fileName,
            mimeType: f.mimeType,
            data: f.data,
            uploadedBy: Number(authUser.id || 0) || null,
          });
          uploaded.push(asset);
        }
        return res.json({ assets: uploaded });
      } catch (err: any) {
        return res.status(500).json({ error: err?.message || "Media upload failed" });
      }
    });

    bb.on("error", (err: any) => {
      return res.status(500).json({ error: err?.message || "Upload stream error" });
    });

    req.pipe(bb);
  });
}
