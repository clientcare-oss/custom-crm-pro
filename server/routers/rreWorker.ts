/**
 * Authenticated Outbound Local Pull-Worker HTTP Protocol (`/api/rre-worker/*`)
 *
 * Security model (Scope A):
 *  - No inbound connection to the advocate's local machine is ever opened.
 *  - The local AI worker initiates outbound HTTPS requests to `/api/rre-worker/*`.
 *  - Strictly authenticated via `Authorization: Bearer <RRE_LOCAL_WORKER_TOKEN>`
 *    using constant-time SHA-256 digest comparison (`crypto.timingSafeEqual`).
 *  - Fails closed with HTTP 503 if `RRE_LOCAL_WORKER_TOKEN` is not configured.
 *  - Artifact downloads are granted via short-lived (60s) HMAC-SHA256 tokens strictly
 *    bound to the worker's active leased step and authorized `fileKey`.
 */
import crypto from "crypto";
import type { Express } from "express";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import {
  claimNextRreJobStep,
  completeRreJobStep,
  failRreJobStep,
  heartbeatRreJobStep,
  issueWorkerArtifactGrant,
  requeuePausedLocalWorkerSteps,
  type RreJobStepCapability,
} from "../db/rreJobs";
import { AiGatewayError } from "../services/aiGateway/types";
import {
  claimNextLocalScanOcrJob,
  completeLocalScanOcrJob,
} from "../services/searchablePdfOcrService";
import {
  authenticateRegisteredWorkerToken,
  updateLocalWorkerState,
} from "../db/aiPrivacyProvidersAndWorkers";
import { DEFAULT_PLATFORM_COMPANY_ID } from "../services/aiPrivacy/orgAuth";

const capabilityEnum = z.enum([
  "intake",
  "ocr",
  "extract",
  "infer",
  "embed",
  "compile",
  "dispatch_draft",
]);

const claimBodySchema = z.object({
  workerId: z.string().min(1).max(128),
  capabilities: z.array(capabilityEnum).optional(),
  leaseTtlSec: z.number().int().min(30).max(600).optional(),
});

const heartbeatBodySchema = z.object({
  stepId: z.number().int().positive(),
  workerId: z.string().min(1).max(128),
  leaseToken: z.string().min(16).max(256),
  extendSec: z.number().int().min(30).max(600).optional(),
});

const artifactGrantBodySchema = z.object({
  stepId: z.number().int().positive(),
  workerId: z.string().min(1).max(128),
  leaseToken: z.string().min(16).max(256),
  fileKey: z.string().min(1).max(512),
});

const completeBodySchema = z.object({
  stepId: z.number().int().positive(),
  workerId: z.string().min(1).max(128),
  leaseToken: z.string().min(16).max(256),
  resultPayload: z.record(z.string(), z.unknown()).default({}),
  telemetry: z.record(z.string(), z.unknown()).optional(),
});

const failBodySchema = z.object({
  stepId: z.number().int().positive(),
  workerId: z.string().min(1).max(128),
  leaseToken: z.string().min(16).max(256),
  errorCode: z.string().min(1).max(64),
  errorMessage: z.string().min(1).max(2000),
  retryable: z.boolean().optional(),
});

function jsonResponse(payload: unknown, status: number): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}

function timingSafeTokenMatch(presented: string, expected: string): boolean {
  const a = crypto.createHash("sha256").update(presented, "utf8").digest();
  const b = crypto.createHash("sha256").update(expected, "utf8").digest();
  return crypto.timingSafeEqual(a, b);
}

async function authenticateWorkerAuthHeader(
  authHeader: string | null | undefined
): Promise<
  | { ok: true; companyId: string; registeredWorkerId: string | null }
  | { ok: false; status: 401 | 503; error: string }
> {
  const raw = String(authHeader || "").trim();
  const configuredToken = (process.env.RRE_LOCAL_WORKER_TOKEN || "").trim();

  if (!raw.toLowerCase().startsWith("bearer ")) {
    if (!configuredToken) {
      return {
        ok: false,
        status: 503,
        error:
          "Local AI pull-worker protocol is disabled (configure RRE_LOCAL_WORKER_TOKEN or register a company local worker token).",
      };
    }
    return {
      ok: false,
      status: 401,
      error: "Authentication required: Bearer worker token missing.",
    };
  }

  const presented = raw.slice(7).trim();
  if (!presented) {
    return {
      ok: false,
      status: 401,
      error: "Unauthorized: invalid local AI worker credentials.",
    };
  }

  // 1. Check multi-tenant company-registered worker token first (SHA-256 bound to company_id)
  const registered = await authenticateRegisteredWorkerToken(presented).catch(() => null);
  if (registered) {
    return {
      ok: true,
      companyId: registered.companyId,
      registeredWorkerId: registered.workerId,
    };
  }

  // 2. Fallback to environment RRE_LOCAL_WORKER_TOKEN for single-tenant default deployments & legacy tests
  if (!configuredToken) {
    return {
      ok: false,
      status: 401,
      error: "Unauthorized: invalid or revoked local AI worker token.",
    };
  }
  if (!timingSafeTokenMatch(presented, configuredToken)) {
    return {
      ok: false,
      status: 401,
      error: "Unauthorized: invalid local AI worker credentials.",
    };
  }
  return { ok: true, companyId: DEFAULT_PLATFORM_COMPANY_ID, registeredWorkerId: null };
}

function mapErrorToStatus(err: unknown): { status: number; message: string } {
  if (err instanceof AiGatewayError) {
    if (err.code === "TELEMETRY_PII_REJECTED") {
      return { status: 400, message: err.message };
    }
    return { status: 403, message: err.message };
  }
  if (err instanceof TRPCError) {
    switch (err.code) {
      case "BAD_REQUEST":
        return { status: 400, message: err.message };
      case "UNAUTHORIZED":
        return { status: 401, message: err.message };
      case "FORBIDDEN":
        return { status: 403, message: err.message };
      case "NOT_FOUND":
        return { status: 404, message: err.message };
      case "CONFLICT":
        return { status: 409, message: err.message };
      case "PRECONDITION_FAILED":
        return { status: 503, message: err.message };
      default:
        return { status: 500, message: err.message };
    }
  }
  return {
    status: 500,
    message: err instanceof Error ? err.message : "Worker protocol error",
  };
}

/**
 * Web-standard Request/Response handler for `/api/rre-worker/*` used by
 * Cloudflare Workers (`server/worker.ts`) and Express (`registerRreWorkerRoutes`).
 */
export async function handleRreWorkerRequest(request: Request): Promise<Response> {
  const url = new URL(request.url);
  if (request.method !== "POST") {
    return jsonResponse({ error: "Method not allowed; use POST." }, 405);
  }

  const auth = await authenticateWorkerAuthHeader(request.headers.get("authorization"));
  if (!auth.ok) {
    return jsonResponse({ error: auth.error }, auth.status);
  }

  // Keep registered multi-tenant worker heartbeat live on every authenticated worker poll/action
  if (auth.registeredWorkerId) {
    await updateLocalWorkerState({
      companyId: auth.companyId,
      workerId: auth.registeredWorkerId,
      status: "online",
    }).catch(() => {});
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: "Invalid JSON body." }, 400);
  }

  const subpath = url.pathname.replace(/^\/api\/rre-worker\/?/, "").replace(/\/+$/, "");

  try {
    if (subpath === "device-heartbeat") {
      const b = (body || {}) as Record<string, unknown>;
      const resumedSteps = await requeuePausedLocalWorkerSteps().catch(() => 0);
      if (auth.registeredWorkerId) {
        const updated = await updateLocalWorkerState({
          companyId: auth.companyId,
          workerId: auth.registeredWorkerId,
          status: "online",
          availableModels: Array.isArray(b.availableModels)
            ? b.availableModels.map(String)
            : undefined,
          capabilities: Array.isArray(b.capabilities)
            ? b.capabilities.map(String)
            : undefined,
          currentWorkload:
            typeof b.currentWorkload === "number" ? b.currentWorkload : undefined,
          workerVersion:
            typeof b.workerVersion === "string" ? b.workerVersion : undefined,
        });
        return jsonResponse(
          { ok: true, companyId: auth.companyId, worker: updated, resumedSteps },
          200
        );
      }
      return jsonResponse({ ok: true, companyId: auth.companyId, resumedSteps }, 200);
    }

    if (subpath === "claim") {
      const parsed = claimBodySchema.safeParse(body);
      if (!parsed.success) {
        return jsonResponse(
          { error: "Invalid claim payload", details: parsed.error.issues },
          400
        );
      }
      const step = await claimNextRreJobStep({
        workerId: parsed.data.workerId,
        executionTarget: "local_worker",
        capabilities: parsed.data.capabilities as RreJobStepCapability[] | undefined,
        leaseTtlSec: parsed.data.leaseTtlSec,
      });
      return jsonResponse({ step }, 200);
    }

    if (subpath === "heartbeat") {
      const parsed = heartbeatBodySchema.safeParse(body);
      if (!parsed.success) {
        return jsonResponse(
          { error: "Invalid heartbeat payload", details: parsed.error.issues },
          400
        );
      }
      const step = await heartbeatRreJobStep(parsed.data);
      return jsonResponse({ step }, 200);
    }

    if (subpath === "artifact-grant") {
      const parsed = artifactGrantBodySchema.safeParse(body);
      if (!parsed.success) {
        return jsonResponse(
          { error: "Invalid artifact-grant payload", details: parsed.error.issues },
          400
        );
      }
      const grant = await issueWorkerArtifactGrant(parsed.data);
      const encodedPath = grant.fileKey
        .split("/")
        .map((seg) => encodeURIComponent(seg))
        .join("/");
      return jsonResponse(
        {
          grantToken: grant.grantToken,
          expiresAt: grant.expiresAt,
          fileKey: grant.fileKey,
          downloadUrl: `/storage/${encodedPath}`,
        },
        200
      );
    }

    if (subpath === "complete") {
      const parsed = completeBodySchema.safeParse(body);
      if (!parsed.success) {
        return jsonResponse(
          { error: "Invalid complete payload", details: parsed.error.issues },
          400
        );
      }
      const result = await completeRreJobStep({
        stepId: parsed.data.stepId,
        workerId: parsed.data.workerId,
        leaseToken: parsed.data.leaseToken,
        resultPayload: parsed.data.resultPayload,
        telemetry: parsed.data.telemetry as any,
      });
      return jsonResponse(result, 200);
    }

    if (subpath === "fail") {
      const parsed = failBodySchema.safeParse(body);
      if (!parsed.success) {
        return jsonResponse(
          { error: "Invalid fail payload", details: parsed.error.issues },
          400
        );
      }
      const result = await failRreJobStep(parsed.data);
      return jsonResponse(result, 200);
    }

    if (subpath === "scan-ocr/claim") {
      const job = await claimNextLocalScanOcrJob();
      return jsonResponse({ job }, 200);
    }

    if (subpath === "scan-ocr/complete") {
      const scanSessionId = String((body as any)?.scanSessionId || "").trim();
      if (!scanSessionId) {
        return jsonResponse({ error: "scanSessionId is required" }, 400);
      }
      const session = await completeLocalScanOcrJob({
        scanSessionId,
        pageOcr: Array.isArray((body as any)?.pageOcr) ? (body as any).pageOcr : [],
        errorMessage: (body as any)?.errorMessage ? String((body as any).errorMessage) : null,
      });
      return jsonResponse({ session }, 200);
    }

    return jsonResponse({ error: `Unknown RRE worker endpoint: ${subpath}` }, 404);
  } catch (err) {
    const mapped = mapErrorToStatus(err);
    return jsonResponse({ error: mapped.message }, mapped.status);
  }
}

/** Registers `/api/rre-worker/*` routes on the Node Express server. */
export function registerRreWorkerRoutes(app: Express): void {
  app.all("/api/rre-worker/*", async (req, res) => {
    try {
      const protocol = req.protocol || "http";
      const host = req.get("host") || "localhost:3000";
      const webReq = new Request(`${protocol}://${host}${req.originalUrl}`, {
        method: req.method,
        headers: {
          "content-type": "application/json",
          ...(req.headers.authorization
            ? { authorization: String(req.headers.authorization) }
            : {}),
        },
        body:
          req.method !== "GET" && req.method !== "HEAD"
            ? JSON.stringify(req.body ?? {})
            : undefined,
      });
      const webRes = await handleRreWorkerRequest(webReq);
      const text = await webRes.text();
      res
        .status(webRes.status)
        .set("Content-Type", "application/json")
        .set("Cache-Control", "no-store")
        .send(text);
    } catch (err: any) {
      res.status(500).json({ error: err?.message || "Worker protocol internal error" });
    }
  });
}
