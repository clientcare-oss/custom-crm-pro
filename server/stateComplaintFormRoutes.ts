/**
 * server/stateComplaintFormRoutes.ts
 *
 * Dual-runtime (Express + Cloudflare Worker) active-staff-only HTTP endpoint for
 * immutable State Complaint Form version delivery (`GET /api/state-complaint-forms/version/:publicId`).
 *
 * Serves active, staged, and archived versions cleanly so Version History and
 * older complaint cases always open the exact version file they reference.
 */

import type { Express, Request, Response } from "express";
import { authenticateClerkOrSession } from "./_core/context";
import { getStateFormVersionByPublicId } from "./db/stateComplaintFormsVersioning";
import { readStateFormBinary } from "./db/stateComplaintFormsStorage";

function buildContentDisposition(fileName: string, forceDownload: boolean): string {
  const safe = String(fileName || "state-complaint-form.pdf")
    .replace(/["\\\r\n]/g, "_")
    .trim();
  const mode = forceDownload ? "attachment" : "inline";
  return `${mode}; filename="${safe}"`;
}

function isAuthorizedStaffUser(user: any): boolean {
  if (!user) return false;
  if (user.role === "client") return false;
  if (user.accountStatus === "inactive") return false;
  return Boolean(
    user.isStaff ||
      user.role === "admin" ||
      user.role === "owner" ||
      user.role === "user"
  );
}

/**
 * Cloudflare Worker Fetch handler for `/api/state-complaint-forms/*`.
 * Returns `null` if pathname does not match.
 */
export async function handleWorkerStateComplaintFormRequest(
  request: globalThis.Request
): Promise<globalThis.Response | null> {
  const url = new URL(request.url);
  if (
    !url.pathname.startsWith("/api/state-complaint-forms/version/") ||
    (request.method !== "GET" && request.method !== "HEAD")
  ) {
    return null;
  }

  let authUser: any = null;
  try {
    authUser = await authenticateClerkOrSession(request);
  } catch {
    authUser = null;
  }

  if (!authUser) {
    return new globalThis.Response(JSON.stringify({ error: "Authentication required" }), {
      status: 401,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    });
  }
  if (!isAuthorizedStaffUser(authUser)) {
    return new globalThis.Response(
      JSON.stringify({ error: "Forbidden: active Waypoint staff access required" }),
      {
        status: 403,
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
      }
    );
  }

  const publicId = decodeURIComponent(
    url.pathname.replace("/api/state-complaint-forms/version/", "").split("/")[0] || ""
  ).trim();
  if (!publicId || publicId.includes("..")) {
    return new globalThis.Response("Invalid form version ID", { status: 400 });
  }

  const version = await getStateFormVersionByPublicId(publicId);
  if (!version) {
    return new globalThis.Response("State complaint form version not found", { status: 404 });
  }

  const bin = await readStateFormBinary(version.storageKey);
  if (!bin) {
    return new globalThis.Response("Saved form file binary unavailable", { status: 404 });
  }

  const forceDownload = url.searchParams.get("download") === "1";
  const headers = new Headers({
    "Content-Type": version.mimeType || bin.mimeType || "application/pdf",
    "Content-Disposition": buildContentDisposition(version.fileName, forceDownload),
    "Cache-Control": "private, max-age=120",
    "X-Waypoint-Form-Version": version.publicId,
    "X-Content-Type-Options": "nosniff",
  });

  if (request.method === "HEAD") {
    headers.set("Content-Length", String(bin.data.byteLength));
    return new globalThis.Response(null, { status: 200, headers });
  }

  return new globalThis.Response(new Uint8Array(bin.data), { status: 200, headers });
}

/**
 * Express route registration for local Node dev (`server/_core/index.ts`).
 */
export function registerStateComplaintFormRoutes(app: Express): void {
  app.get(
    "/api/state-complaint-forms/version/:publicId",
    async (req: Request, res: Response) => {
      try {
        let authUser: any = null;
        try {
          authUser = await authenticateClerkOrSession(req);
        } catch {
          authUser = null;
        }

        if (!authUser) {
          return res.status(401).json({ error: "Authentication required" });
        }
        if (!isAuthorizedStaffUser(authUser)) {
          return res
            .status(403)
            .json({ error: "Forbidden: active Waypoint staff access required" });
        }

        const publicId = String(req.params.publicId || "").trim();
        if (!publicId || publicId.includes("..")) {
          return res.status(400).send("Invalid form version ID");
        }

        const version = await getStateFormVersionByPublicId(publicId);
        if (!version) {
          return res.status(404).send("State complaint form version not found");
        }

        const bin = await readStateFormBinary(version.storageKey);
        if (!bin) {
          return res.status(404).send("Saved form file binary unavailable");
        }

        const forceDownload = req.query.download === "1";
        res.setHeader("Content-Type", version.mimeType || bin.mimeType || "application/pdf");
        res.setHeader(
          "Content-Disposition",
          buildContentDisposition(version.fileName, forceDownload)
        );
        res.setHeader("Cache-Control", "private, max-age=120");
        res.setHeader("X-Waypoint-Form-Version", version.publicId);
        res.setHeader("X-Content-Type-Options", "nosniff");
        return res.send(bin.data);
      } catch (err) {
        console.error("[StateComplaintFormRoutes] Version serve error:", err);
        return res.status(500).send("Failed to load state complaint form version");
      }
    }
  );
}
