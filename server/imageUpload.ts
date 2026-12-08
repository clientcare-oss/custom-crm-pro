/**
 * Image upload endpoint for BrainDump and Tasks image attachments.
 * Strictly restricted to authenticated active Waypoint staff.
 *
 * POST /api/images/upload
 *   Body: FormData with field "image" (File/Blob)
 *   Response: { url: string }
 */
import { Express, Request, Response } from "express";
import busboy, { FileInfo } from "busboy";
import { Readable } from "stream";
import { storagePut } from "./storage";
import { createContext } from "./_core/context";
import { resolveStaffAccess } from "./_core/staffAccess";

const ALLOWED_IMAGE_EXTS = new Set(["png", "jpg", "jpeg", "webp", "gif"]);
const ALLOWED_IMAGE_MIMES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);

export function registerImageUploadRoutes(app: Express) {
  app.post("/api/images/upload", async (req: Request, res: Response) => {
    try {
      const ctx = await createContext({ req, res } as any);
      const user = (req as any)?.user || ctx.user;
      if (!user) {
        res.status(401).json({ error: "Authentication required" });
        return;
      }
      const staffAccess = await resolveStaffAccess(user);
      if (
        !staffAccess.isStaff ||
        staffAccess.accountStatus !== "active" ||
        Number(user.id) === 9060031 ||
        user.openId === "katkins-admin-openid"
      ) {
        res.status(403).json({ error: "Forbidden: active staff authorization required" });
        return;
      }
    } catch {
      res.status(401).json({ error: "Authentication failed" });
      return;
    }

    const bb = busboy({
      headers: req.headers,
      limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit for images
    });
    let handled = false;

    bb.on("file", async (_fieldname: string, fileStream: Readable, info: FileInfo) => {
      const { filename, mimeType } = info;
      const ext = (filename?.split(".").pop() || "").toLowerCase();
      if (!ALLOWED_IMAGE_EXTS.has(ext) && !ALLOWED_IMAGE_MIMES.has((mimeType || "").toLowerCase())) {
        fileStream.resume();
        if (!handled) {
          handled = true;
          res.status(400).json({ error: "Only PNG, JPG, WEBP, or GIF images are accepted" });
        }
        return;
      }

      const chunks: Buffer[] = [];
      fileStream.on("data", (chunk: Buffer) => chunks.push(chunk));
      fileStream.on("limit", () => {
        if (!handled) {
          handled = true;
          res.status(413).json({ error: "Image file exceeds 10 MB limit" });
        }
      });
      fileStream.on("end", async () => {
        if (handled) return;
        handled = true;
        try {
          const buffer = Buffer.concat(chunks);
          const safeExt = ALLOWED_IMAGE_EXTS.has(ext) ? ext : "png";
          const key = `braindump-images/${Date.now()}_${Math.random().toString(36).slice(2)}.${safeExt}`;
          const { url } = await storagePut(key, buffer, mimeType || "image/png");
          res.json({ url });
        } catch (err) {
          console.error("[ImageUpload] storagePut error:", err);
          res.status(500).json({ error: "Failed to upload image" });
        }
      });
    });

    bb.on("error", (err: Error) => {
      if (!handled) {
        handled = true;
        console.error("[ImageUpload] busboy error:", err);
        res.status(500).json({ error: "Upload processing error" });
      }
    });

    req.pipe(bb);
  });
}
