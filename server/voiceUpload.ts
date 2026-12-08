/**
 * Voice upload endpoint for the VoiceTextarea component.
 * Strictly restricted to authenticated active users.
 *
 * POST /api/voice/upload
 *   Body: FormData with field "audio" (Blob)
 *   Response: { url: string }
 */
import { Express, Request, Response } from "express";
import busboy, { FileInfo } from "busboy";
import { Readable } from "stream";
import { storagePut } from "./storage";
import { createContext } from "./_core/context";
import { resolveStaffAccess } from "./_core/staffAccess";

const ALLOWED_AUDIO_EXTS = new Set(["webm", "mp3", "wav", "m4a", "mp4", "ogg"]);
const ALLOWED_AUDIO_MIMES = new Set([
  "audio/webm",
  "audio/mpeg",
  "audio/wav",
  "audio/mp4",
  "audio/ogg",
  "audio/x-m4a",
  "video/webm",
]);

export function registerVoiceUploadRoutes(app: Express) {
  app.post("/api/voice/upload", async (req: Request, res: Response) => {
    try {
      const ctx = await createContext({ req, res } as any);
      const user = (req as any)?.user || ctx.user;
      if (!user) {
        res.status(401).json({ error: "Authentication required to upload voice audio" });
        return;
      }
      const staffAccess = await resolveStaffAccess(user);
      if (
        staffAccess.accountStatus === "inactive" ||
        Number(user.id) === 9060031 ||
        user.openId === "katkins-admin-openid"
      ) {
        res.status(403).json({ error: "Account is deactivated or unauthorized" });
        return;
      }
    } catch {
      res.status(401).json({ error: "Authentication failed" });
      return;
    }

    const bb = busboy({ headers: req.headers, limits: { fileSize: 16 * 1024 * 1024 } });
    let handled = false;

    bb.on("file", async (_fieldname: string, fileStream: Readable, info: FileInfo) => {
      const { filename, mimeType } = info;
      const ext = (filename?.split(".").pop() || "").toLowerCase();
      if (!ALLOWED_AUDIO_EXTS.has(ext) && !ALLOWED_AUDIO_MIMES.has((mimeType || "").toLowerCase())) {
        fileStream.resume();
        if (!handled) {
          handled = true;
          res.status(400).json({ error: "Unsupported audio file format" });
        }
        return;
      }

      const chunks: Buffer[] = [];
      fileStream.on("data", (chunk: Buffer) => chunks.push(chunk));
      fileStream.on("limit", () => {
        if (!handled) {
          handled = true;
          res.status(413).json({ error: "Audio file exceeds 16 MB limit" });
        }
      });

      fileStream.on("end", async () => {
        if (handled) return;
        handled = true;

        try {
          const buffer = Buffer.concat(chunks);
          const safeExt = ALLOWED_AUDIO_EXTS.has(ext) ? ext : "webm";
          const key = `voice-tmp/${Date.now()}_${Math.random().toString(36).slice(2)}.${safeExt}`;
          const { url } = await storagePut(key, buffer, mimeType || "audio/webm");
          res.json({ url });
        } catch (err) {
          console.error("[VoiceUpload] storagePut error:", err);
          res.status(500).json({ error: "Failed to upload audio" });
        }
      });
    });

    bb.on("error", (err: Error) => {
      if (!handled) {
        handled = true;
        console.error("[VoiceUpload] busboy error:", err);
        res.status(500).json({ error: "Upload processing error" });
      }
    });

    req.pipe(bb);
  });
}
