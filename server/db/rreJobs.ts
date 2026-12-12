/**
 * Records Review Engine v2 — D1-Native Atomic Lease Queue & Pull-Worker Grant Protocol
 *
 * Implements:
 *  - Durable `rre_jobs` + `rre_job_steps` state persisted in Cloudflare D1 / SQLite.
 *  - True conditional atomic lease claiming (`WHERE id = ? AND (status='queued' OR lease_expires_at <= ?)`)
 *    with automatic stale-lease recovery and zero TOCTOU double-claims.
 *  - Strict Scope A target resolution per step (`cloud` vs `local_worker`) with zero cloud fallback.
 *  - Explicit `rre_qa_exceptions` + `rre_audit_log` recording on failure or unavailable local worker.
 *  - Short-lived HMAC-SHA256 artifact grants strictly scoped to an active leased step's authorized `fileKey`.
 *  - Hard invariant: background/worker completion NEVER marks human verification or approval.
 */
import crypto from "crypto";
import { TRPCError } from "@trpc/server";
import { queryCloudflareD1, getLocalDbClient } from "../_core/d1Client";
import {
  getRreAiPolicyConfig,
  resolveExecutionTargetForCapability,
} from "../services/aiGateway/policyStore";
import { recordAiTelemetry } from "../services/aiGateway/gateway";
import type {
  AiExecutionTarget,
  AiProcessingCapability,
  AiTelemetryRecord,
  RreAiPolicyConfig,
} from "../services/aiGateway/types";
import {
  appendRreAuditLog,
  getRreReviewById,
  listRreQaExceptions,
  recordRreQaException,
  updateRreReviewStatusFromSystem,
  type RreOperatingMode,
  type RreTriggerSource,
} from "./rreReviews";

export type RreJobStatus =
  | "queued"
  | "running"
  | "paused"
  | "completed"
  | "completed_with_exceptions"
  | "failed"
  | "canceled";

export type RreJobStepStatus =
  | "queued"
  | "running"
  | "completed"
  | "failed"
  | "canceled"
  | "worker_unavailable";

export type RreJobStepCapability =
  | "intake"
  | "ocr"
  | "extract"
  | "infer"
  | "embed"
  | "compile"
  | "dispatch_draft";

export interface RreJobRecord {
  id: number;
  reviewId: number;
  studentContactId: number;
  operatingMode: RreOperatingMode;
  triggerSource: RreTriggerSource;
  aiPolicyMode: string;
  status: RreJobStatus;
  currentStage: number;
  progressPercent: number;
  progressLabel: string;
  idempotencyKey: string;
  errorCode: string | null;
  errorMessage: string | null;
  requestedByUserId: number | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RreJobStepRecord {
  id: number;
  jobId: number;
  reviewId: number;
  studentContactId: number;
  stageNumber: number;
  stepOrder: number;
  stepKey: string;
  capability: RreJobStepCapability;
  executionTarget: AiExecutionTarget;
  payloadJson: string;
  resultJson: string | null;
  status: RreJobStepStatus;
  attemptCount: number;
  maxAttempts: number;
  workerId: string | null;
  leaseToken: string | null;
  leaseExpiresAt: string | null;
  lastHeartbeatAt: string | null;
  errorCode: string | null;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface EnqueueRreJobStepInput {
  stageNumber: number;
  stepOrder: number;
  stepKey: string;
  capability: RreJobStepCapability;
  payload?: Record<string, unknown>;
  maxAttempts?: number;
}

export interface EnqueueRreJobInput {
  reviewId: number;
  studentContactId: number;
  operatingMode: RreOperatingMode;
  triggerSource: RreTriggerSource;
  requestedByUserId?: number | null;
  idempotencyKey: string;
  steps: EnqueueRreJobStepInput[];
  policyOverride?: RreAiPolicyConfig;
}

const RRE_JOBS_DDL = [
  `CREATE TABLE IF NOT EXISTS rre_jobs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    review_id INTEGER NOT NULL,
    student_contact_id INTEGER NOT NULL,
    operating_mode TEXT NOT NULL DEFAULT 'fully_automated',
    trigger_source TEXT NOT NULL DEFAULT 'manual',
    ai_policy_mode TEXT NOT NULL DEFAULT 'cloud_approved',
    status TEXT NOT NULL DEFAULT 'queued',
    current_stage INTEGER NOT NULL DEFAULT 1,
    progress_percent INTEGER NOT NULL DEFAULT 0,
    progress_label TEXT NOT NULL DEFAULT 'Queued for preparation',
    idempotency_key TEXT NOT NULL UNIQUE,
    error_code TEXT,
    error_message TEXT,
    requested_by_user_id INTEGER,
    started_at TEXT,
    completed_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_rre_jobs_review_status ON rre_jobs (review_id, status)`,
  `CREATE TABLE IF NOT EXISTS rre_job_steps (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    job_id INTEGER NOT NULL,
    review_id INTEGER NOT NULL,
    student_contact_id INTEGER NOT NULL,
    stage_number INTEGER NOT NULL,
    step_order INTEGER NOT NULL DEFAULT 0,
    step_key TEXT NOT NULL,
    capability TEXT NOT NULL,
    execution_target TEXT NOT NULL DEFAULT 'cloud',
    payload_json TEXT NOT NULL DEFAULT '{}',
    result_json TEXT,
    status TEXT NOT NULL DEFAULT 'queued',
    attempt_count INTEGER NOT NULL DEFAULT 0,
    max_attempts INTEGER NOT NULL DEFAULT 3,
    worker_id TEXT,
    lease_token TEXT,
    lease_expires_at TEXT,
    last_heartbeat_at TEXT,
    error_code TEXT,
    error_message TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_rre_job_steps_claim ON rre_job_steps (status, execution_target, capability, lease_expires_at)`,
  `CREATE INDEX IF NOT EXISTS idx_rre_job_steps_job_order ON rre_job_steps (job_id, step_order)`,
];

let jobTablesEnsured = false;

// Fast deterministic in-memory queue for Vitest when D1 binding is not attached
const memJobs = new Map<number, RreJobRecord>();
const memJobsByIdempotency = new Map<string, number>();
const memSteps = new Map<number, RreJobStepRecord>();
let nextMemJobId = 1;
let nextMemStepId = 1;

function isVitestRuntime(): boolean {
  return process.env.NODE_ENV === "test" || Boolean(process.env.VITEST);
}

function useMemoryStore(): boolean {
  return isVitestRuntime() && !(globalThis as any).__CF_ENV_DB__;
}

export function resetRreJobStoreForTests(): void {
  jobTablesEnsured = false;
  memJobs.clear();
  memJobsByIdempotency.clear();
  memSteps.clear();
  nextMemJobId = 1;
  nextMemStepId = 1;
}

async function execJobSql(sql: string, params: unknown[] = []): Promise<any[]> {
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

/** Executes a write query and returns exact rows affected for atomic conditional lease checks. */
async function execJobWrite(
  sql: string,
  params: unknown[] = []
): Promise<{ changes: number; lastRowId?: number }> {
  const cfDb = (globalThis as any).__CF_ENV_DB__;
  if (cfDb) {
    const res = await cfDb.prepare(sql).bind(...params).run();
    return {
      changes: Number(res?.meta?.changes ?? 0),
      lastRowId:
        res?.meta?.last_row_id != null ? Number(res.meta.last_row_id) : undefined,
    };
  }
  const localClient = await getLocalDbClient();
  if (localClient) {
    const res = await localClient.execute({ sql, args: params as any[] });
    return {
      changes: Number(res.rowsAffected ?? 0),
      lastRowId:
        res.lastInsertRowid != null ? Number(res.lastInsertRowid) : undefined,
    };
  }
  // HTTP D1 client fallback: use RETURNING if needed or query rows
  const rows = await queryCloudflareD1(sql, params);
  return { changes: Array.isArray(rows) ? rows.length : 1 };
}

export async function ensureRreJobTables(): Promise<void> {
  if (jobTablesEnsured) return;
  if (useMemoryStore()) {
    jobTablesEnsured = true;
    return;
  }
  for (const ddl of RRE_JOBS_DDL) {
    await execJobSql(ddl);
  }
  jobTablesEnsured = true;
}

function mapJobRow(r: any): RreJobRecord {
  return {
    id: Number(r.id),
    reviewId: Number(r.review_id),
    studentContactId: Number(r.student_contact_id),
    operatingMode: (r.operating_mode || "fully_automated") as RreOperatingMode,
    triggerSource: (r.trigger_source || "manual") as RreTriggerSource,
    aiPolicyMode: String(r.ai_policy_mode || "cloud_approved"),
    status: (r.status || "queued") as RreJobStatus,
    currentStage: Number(r.current_stage || 1),
    progressPercent: Number(r.progress_percent || 0),
    progressLabel: String(r.progress_label || "Queued for preparation"),
    idempotencyKey: String(r.idempotency_key),
    errorCode: r.error_code != null ? String(r.error_code) : null,
    errorMessage: r.error_message != null ? String(r.error_message) : null,
    requestedByUserId:
      r.requested_by_user_id != null ? Number(r.requested_by_user_id) : null,
    startedAt: r.started_at != null ? String(r.started_at) : null,
    completedAt: r.completed_at != null ? String(r.completed_at) : null,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

function mapStepRow(r: any): RreJobStepRecord {
  return {
    id: Number(r.id),
    jobId: Number(r.job_id),
    reviewId: Number(r.review_id),
    studentContactId: Number(r.student_contact_id),
    stageNumber: Number(r.stage_number),
    stepOrder: Number(r.step_order || 0),
    stepKey: String(r.step_key),
    capability: String(r.capability) as RreJobStepCapability,
    executionTarget:
      r.execution_target === "local_worker" ? "local_worker" : "cloud",
    payloadJson: String(r.payload_json || "{}"),
    resultJson: r.result_json != null ? String(r.result_json) : null,
    status: (r.status || "queued") as RreJobStepStatus,
    attemptCount: Number(r.attempt_count || 0),
    maxAttempts: Number(r.max_attempts || 3),
    workerId: r.worker_id != null ? String(r.worker_id) : null,
    leaseToken: r.lease_token != null ? String(r.lease_token) : null,
    leaseExpiresAt: r.lease_expires_at != null ? String(r.lease_expires_at) : null,
    lastHeartbeatAt: r.last_heartbeat_at != null ? String(r.last_heartbeat_at) : null,
    errorCode: r.error_code != null ? String(r.error_code) : null,
    errorMessage: r.error_message != null ? String(r.error_message) : null,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

/** Maps a job step capability onto Scope A AI execution target (`cloud` vs `local_worker`). */
export function resolveStepExecutionTarget(
  capability: RreJobStepCapability,
  policy: RreAiPolicyConfig
): AiExecutionTarget {
  // Deterministic non-AI CRM operations run against hosted CRM storage in Scope A
  if (capability === "intake" || capability === "dispatch_draft") {
    return "cloud";
  }

  const aiCapMap: Record<
    Exclude<RreJobStepCapability, "intake" | "dispatch_draft">,
    AiProcessingCapability
  > = {
    ocr: "ocr",
    embed: "embeddings",
    extract: "extraction",
    infer: "inference",
    compile: "document_analysis",
  };
  const target = resolveExecutionTargetForCapability(aiCapMap[capability], policy);
  return target === "local_worker" ? "local_worker" : "cloud";
}

export async function getRreJobWithSteps(
  jobId: number
): Promise<{ job: RreJobRecord; steps: RreJobStepRecord[] } | null> {
  if (useMemoryStore()) {
    const job = memJobs.get(jobId);
    if (!job) return null;
    const steps = Array.from(memSteps.values())
      .filter((s) => s.jobId === jobId)
      .sort((a, b) => a.stepOrder - b.stepOrder || a.id - b.id)
      .map((s) => ({ ...s }));
    return { job: { ...job }, steps };
  }

  await ensureRreJobTables();
  const jobRows = await execJobSql(`SELECT * FROM rre_jobs WHERE id = ? LIMIT 1`, [
    jobId,
  ]);
  if (jobRows.length === 0) return null;
  const stepRows = await execJobSql(
    `SELECT * FROM rre_job_steps WHERE job_id = ? ORDER BY step_order ASC, id ASC`,
    [jobId]
  );
  return {
    job: mapJobRow(jobRows[0]),
    steps: stepRows.map(mapStepRow),
  };
}

export async function listRreJobsForReview(
  reviewId: number
): Promise<Array<{ job: RreJobRecord; steps: RreJobStepRecord[] }>> {
  if (useMemoryStore()) {
    const jobs = Array.from(memJobs.values())
      .filter((j) => j.reviewId === reviewId)
      .sort((a, b) => b.id - a.id);
    return jobs.map((job) => ({
      job: { ...job },
      steps: Array.from(memSteps.values())
        .filter((s) => s.jobId === job.id)
        .sort((a, b) => a.stepOrder - b.stepOrder || a.id - b.id)
        .map((s) => ({ ...s })),
    }));
  }

  await ensureRreJobTables();
  const jobRows = await execJobSql(
    `SELECT * FROM rre_jobs WHERE review_id = ? ORDER BY id DESC`,
    [reviewId]
  );
  const results: Array<{ job: RreJobRecord; steps: RreJobStepRecord[] }> = [];
  for (const row of jobRows) {
    const job = mapJobRow(row);
    const stepRows = await execJobSql(
      `SELECT * FROM rre_job_steps WHERE job_id = ? ORDER BY step_order ASC, id ASC`,
      [job.id]
    );
    results.push({ job, steps: stepRows.map(mapStepRow) });
  }
  return results;
}

export async function getRreJobStepById(
  stepId: number
): Promise<RreJobStepRecord | null> {
  if (useMemoryStore()) {
    const s = memSteps.get(stepId);
    return s ? { ...s } : null;
  }
  await ensureRreJobTables();
  const rows = await execJobSql(
    `SELECT * FROM rre_job_steps WHERE id = ? LIMIT 1`,
    [stepId]
  );
  return rows[0] ? mapStepRow(rows[0]) : null;
}

/**
 * Enqueues a durable multi-step RRE preparation job idempotently by `idempotencyKey`.
 * Resolves each step's `executionTarget` from active Scope A AI policy.
 */
export async function enqueueRreJob(
  input: EnqueueRreJobInput
): Promise<{ job: RreJobRecord; steps: RreJobStepRecord[]; deduplicated: boolean }> {
  if (!input.idempotencyKey || !input.idempotencyKey.trim()) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "idempotencyKey is required when enqueueing a Records Review job.",
    });
  }
  if (!Array.isArray(input.steps) || input.steps.length === 0) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "At least one job step is required.",
    });
  }

  const review = await getRreReviewById(input.reviewId);
  if (!review) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: `Review #${input.reviewId} not found.`,
    });
  }
  if (review.lockedAt || review.releaseStatus === "finalized") {
    throw new TRPCError({
      code: "CONFLICT",
      message:
        "Cannot enqueue background preparation for a finalized read-only review. Create a supplemental review cycle instead.",
    });
  }

  const policy = input.policyOverride ?? (await getRreAiPolicyConfig());
  const nowIso = new Date().toISOString();

  if (useMemoryStore()) {
    const existingId = memJobsByIdempotency.get(input.idempotencyKey);
    if (existingId != null) {
      const existing = await getRreJobWithSteps(existingId);
      if (existing) {
        return { ...existing, deduplicated: true };
      }
    }

    const jobId = nextMemJobId++;
    const job: RreJobRecord = {
      id: jobId,
      reviewId: input.reviewId,
      studentContactId: input.studentContactId,
      operatingMode: input.operatingMode,
      triggerSource: input.triggerSource,
      aiPolicyMode: policy.aiRoutingMode,
      status: "queued",
      currentStage: Math.min(...input.steps.map((s) => s.stageNumber)),
      progressPercent: 0,
      progressLabel: "Queued for preparation",
      idempotencyKey: input.idempotencyKey,
      errorCode: null,
      errorMessage: null,
      requestedByUserId: input.requestedByUserId ?? null,
      startedAt: null,
      completedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    memJobs.set(jobId, job);
    memJobsByIdempotency.set(input.idempotencyKey, jobId);

    const createdSteps: RreJobStepRecord[] = [];
    for (const s of input.steps) {
      const stepId = nextMemStepId++;
      const step: RreJobStepRecord = {
        id: stepId,
        jobId,
        reviewId: input.reviewId,
        studentContactId: input.studentContactId,
        stageNumber: s.stageNumber,
        stepOrder: s.stepOrder,
        stepKey: s.stepKey,
        capability: s.capability,
        executionTarget: resolveStepExecutionTarget(s.capability, policy),
        payloadJson: JSON.stringify(s.payload ?? {}),
        resultJson: null,
        status: "queued",
        attemptCount: 0,
        maxAttempts: Math.max(1, Math.min(5, s.maxAttempts ?? 3)),
        workerId: null,
        leaseToken: null,
        leaseExpiresAt: null,
        lastHeartbeatAt: null,
        errorCode: null,
        errorMessage: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      memSteps.set(stepId, step);
      createdSteps.push({ ...step });
    }

    await updateRreReviewStatusFromSystem(input.reviewId, {
      preparationStatus: "queued",
    });
    await appendRreAuditLog({
      reviewId: input.reviewId,
      studentContactId: input.studentContactId,
      actorType:
        input.triggerSource === "manual" ? "human_advocate" : "background_automation",
      actorUserId: input.requestedByUserId ?? null,
      actorName:
        input.triggerSource === "blueprint_safety_net"
          ? "Blueprint Safety Net"
          : "Records Review Queue",
      action: "job_enqueued",
      summary: `Enqueued ${input.operatingMode} job #${jobId} (${createdSteps.length} steps, AI policy: ${policy.aiRoutingMode}).`,
      diff: {
        jobId,
        operatingMode: input.operatingMode,
        triggerSource: input.triggerSource,
        aiPolicyMode: policy.aiRoutingMode,
        stepCount: createdSteps.length,
      },
    });

    return { job: { ...job }, steps: createdSteps, deduplicated: false };
  }

  await ensureRreJobTables();
  const existingRows = await execJobSql(
    `SELECT id FROM rre_jobs WHERE idempotency_key = ? LIMIT 1`,
    [input.idempotencyKey]
  );
  if (existingRows.length > 0) {
    const existing = await getRreJobWithSteps(Number(existingRows[0].id));
    if (existing) {
      return { ...existing, deduplicated: true };
    }
  }

  const firstStage = Math.min(...input.steps.map((s) => s.stageNumber));
  const insertRes = await execJobWrite(
    `INSERT INTO rre_jobs (
      review_id, student_contact_id, operating_mode, trigger_source, ai_policy_mode,
      status, current_stage, progress_percent, progress_label, idempotency_key,
      requested_by_user_id, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, 'queued', ?, 0, 'Queued for preparation', ?, ?, ?, ?)`,
    [
      input.reviewId,
      input.studentContactId,
      input.operatingMode,
      input.triggerSource,
      policy.aiRoutingMode,
      firstStage,
      input.idempotencyKey,
      input.requestedByUserId ?? null,
      nowIso,
      nowIso,
    ]
  );

  let jobId = insertRes.lastRowId;
  if (!jobId) {
    const lookup = await execJobSql(
      `SELECT id FROM rre_jobs WHERE idempotency_key = ? LIMIT 1`,
      [input.idempotencyKey]
    );
    jobId = Number(lookup[0]?.id);
  }

  for (const s of input.steps) {
    const target = resolveStepExecutionTarget(s.capability, policy);
    await execJobWrite(
      `INSERT INTO rre_job_steps (
        job_id, review_id, student_contact_id, stage_number, step_order, step_key,
        capability, execution_target, payload_json, status, attempt_count, max_attempts,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'queued', 0, ?, ?, ?)`,
      [
        jobId,
        input.reviewId,
        input.studentContactId,
        s.stageNumber,
        s.stepOrder,
        s.stepKey,
        s.capability,
        target,
        JSON.stringify(s.payload ?? {}),
        Math.max(1, Math.min(5, s.maxAttempts ?? 3)),
        nowIso,
        nowIso,
      ]
    );
  }

  await updateRreReviewStatusFromSystem(input.reviewId, {
    preparationStatus: "queued",
  });
  await appendRreAuditLog({
    reviewId: input.reviewId,
    studentContactId: input.studentContactId,
    actorType:
      input.triggerSource === "manual" ? "human_advocate" : "background_automation",
    actorUserId: input.requestedByUserId ?? null,
    actorName:
      input.triggerSource === "blueprint_safety_net"
        ? "Blueprint Safety Net"
        : "Records Review Queue",
    action: "job_enqueued",
    summary: `Enqueued ${input.operatingMode} job #${jobId} (${input.steps.length} steps, AI policy: ${policy.aiRoutingMode}).`,
    diff: {
      jobId,
      operatingMode: input.operatingMode,
      triggerSource: input.triggerSource,
      aiPolicyMode: policy.aiRoutingMode,
      stepCount: input.steps.length,
    },
  });

  const hydrated = await getRreJobWithSteps(jobId!);
  if (!hydrated) {
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to reload newly enqueued Records Review job.",
    });
  }
  return { ...hydrated, deduplicated: false };
}

export interface ClaimNextStepParams {
  workerId: string;
  executionTarget: AiExecutionTarget;
  capabilities?: RreJobStepCapability[];
  leaseTtlSec?: number;
  nowMs?: number;
}

/**
 * Atomically claims the next eligible step for a worker using conditional lease acquisition.
 * Automatically reclaims stale leases (`status='running' AND lease_expires_at <= nowIso`).
 * Guarantees strictly one winning worker per step even under concurrent callers.
 */
export async function claimNextRreJobStep(
  params: ClaimNextStepParams
): Promise<RreJobStepRecord | null> {
  const workerId = String(params.workerId || "").trim();
  if (!workerId) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "workerId is required to claim a job step.",
    });
  }

  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const policy = await getRreAiPolicyConfig();
  const ttlSec = Math.max(
    30,
    Math.min(600, params.leaseTtlSec ?? policy.localWorkerLeaseTtlSec ?? 120)
  );
  const leaseExpiresAt = new Date(nowMs + ttlSec * 1000).toISOString();
  const leaseToken = crypto.randomBytes(24).toString("hex");
  const capSet =
    params.capabilities && params.capabilities.length > 0
      ? new Set(params.capabilities)
      : null;

  if (useMemoryStore()) {
    // Synchronous check-and-mutate inside a single JS microtask turn — strictly atomic in Vitest
    const allSteps = Array.from(memSteps.values()).sort(
      (a, b) => a.jobId - b.jobId || a.stepOrder - b.stepOrder || a.id - b.id
    );

    let winner: RreJobStepRecord | null = null;
    for (const candidate of allSteps) {
      if (candidate.executionTarget !== params.executionTarget) continue;
      if (capSet && !capSet.has(candidate.capability)) continue;
      if (candidate.attemptCount >= candidate.maxAttempts) continue;

      const parentJob = memJobs.get(candidate.jobId);
      if (!parentJob || parentJob.status === "canceled" || parentJob.status === "paused") {
        continue;
      }

      const isQueued = candidate.status === "queued";
      const isExpiredLease =
        candidate.status === "running" &&
        candidate.leaseExpiresAt !== null &&
        candidate.leaseExpiresAt <= nowIso;
      if (!isQueued && !isExpiredLease) continue;

      // Ensure all strictly earlier steps in the same job have completed
      const blockedByPrior = allSteps.some(
        (other) =>
          other.jobId === candidate.jobId &&
          other.stepOrder < candidate.stepOrder &&
          other.status !== "completed"
      );
      if (blockedByPrior) continue;

      candidate.status = "running";
      candidate.workerId = workerId;
      candidate.leaseToken = leaseToken;
      candidate.leaseExpiresAt = leaseExpiresAt;
      candidate.lastHeartbeatAt = nowIso;
      candidate.attemptCount += 1;
      candidate.updatedAt = nowIso;

      parentJob.status = "running";
      parentJob.startedAt = parentJob.startedAt ?? nowIso;
      parentJob.currentStage = candidate.stageNumber;
      parentJob.progressLabel = `Running ${candidate.stepKey}`;
      parentJob.updatedAt = nowIso;

      winner = { ...candidate };
      break;
    }

    if (winner) {
      await updateRreReviewStatusFromSystem(winner.reviewId, {
        preparationStatus: "running",
      });
    }
    return winner;
  }

  await ensureRreJobTables();
  const capPlaceholders =
    params.capabilities && params.capabilities.length > 0
      ? ` AND s.capability IN (${params.capabilities.map(() => "?").join(",")})`
      : "";
  const queryParams: unknown[] = [
    params.executionTarget,
    nowIso,
    ...(params.capabilities && params.capabilities.length > 0
      ? params.capabilities
      : []),
  ];

  // Find eligible candidates whose predecessors in the same job are already completed
  const candidates = await execJobSql(
    `SELECT s.id, s.job_id, s.review_id, s.stage_number, s.step_key
     FROM rre_job_steps s
     INNER JOIN rre_jobs j ON j.id = s.job_id
     WHERE s.execution_target = ?
       AND j.status IN ('queued', 'running')
       AND s.attempt_count < s.max_attempts
       AND (
         s.status = 'queued'
         OR (s.status = 'running' AND s.lease_expires_at IS NOT NULL AND s.lease_expires_at <= ?)
       )
       ${capPlaceholders}
       AND NOT EXISTS (
         SELECT 1 FROM rre_job_steps prev
         WHERE prev.job_id = s.job_id
           AND prev.step_order < s.step_order
           AND prev.status != 'completed'
       )
     ORDER BY s.job_id ASC, s.step_order ASC, s.id ASC
     LIMIT 5`,
    queryParams
  );

  for (const cand of candidates) {
    const stepId = Number(cand.id);
    const writeRes = await execJobWrite(
      `UPDATE rre_job_steps
       SET status = 'running',
           worker_id = ?,
           lease_token = ?,
           lease_expires_at = ?,
           last_heartbeat_at = ?,
           attempt_count = attempt_count + 1,
           updated_at = ?
       WHERE id = ?
         AND attempt_count < max_attempts
         AND (
           status = 'queued'
           OR (status = 'running' AND lease_expires_at IS NOT NULL AND lease_expires_at <= ?)
         )`,
      [workerId, leaseToken, leaseExpiresAt, nowIso, nowIso, stepId, nowIso]
    );

    if (writeRes.changes === 1) {
      await execJobWrite(
        `UPDATE rre_jobs
         SET status = 'running',
             started_at = COALESCE(started_at, ?),
             current_stage = ?,
             progress_label = ?,
             updated_at = ?
         WHERE id = ?`,
        [
          nowIso,
          Number(cand.stage_number),
          `Running ${String(cand.step_key)}`,
          nowIso,
          Number(cand.job_id),
        ]
      );
      await updateRreReviewStatusFromSystem(Number(cand.review_id), {
        preparationStatus: "running",
      });
      return await getRreJobStepById(stepId);
    }
  }

  return null;
}

/** Extends an active worker lease after validating exact `workerId` + `leaseToken` match. */
export async function heartbeatRreJobStep(params: {
  stepId: number;
  workerId: string;
  leaseToken: string;
  extendSec?: number;
  nowMs?: number;
}): Promise<RreJobStepRecord> {
  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const extendSec = Math.max(30, Math.min(600, params.extendSec ?? 120));
  const nextExpiry = new Date(nowMs + extendSec * 1000).toISOString();

  if (useMemoryStore()) {
    const step = memSteps.get(params.stepId);
    if (
      !step ||
      step.status !== "running" ||
      step.workerId !== params.workerId ||
      step.leaseToken !== params.leaseToken
    ) {
      throw new TRPCError({
        code: "CONFLICT",
        message: "Active lease mismatch: heartbeat rejected.",
      });
    }
    step.leaseExpiresAt = nextExpiry;
    step.lastHeartbeatAt = nowIso;
    step.updatedAt = nowIso;
    return { ...step };
  }

  await ensureRreJobTables();
  const res = await execJobWrite(
    `UPDATE rre_job_steps
     SET lease_expires_at = ?, last_heartbeat_at = ?, updated_at = ?
     WHERE id = ? AND status = 'running' AND worker_id = ? AND lease_token = ?`,
    [nextExpiry, nowIso, nowIso, params.stepId, params.workerId, params.leaseToken]
  );
  if (res.changes !== 1) {
    throw new TRPCError({
      code: "CONFLICT",
      message: "Active lease mismatch: heartbeat rejected.",
    });
  }
  const updated = await getRreJobStepById(params.stepId);
  if (!updated) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Job step not found." });
  }
  return updated;
}

/** Recomputes parent job and review preparation status without ever touching human verification/approval. */
async function recomputeParentJobAndReviewStatus(
  jobId: number,
  nowIso: string
): Promise<RreJobRecord | null> {
  const hydrated = await getRreJobWithSteps(jobId);
  if (!hydrated) return null;
  const { job, steps } = hydrated;
  const total = steps.length || 1;
  const completedCount = steps.filter((s) => s.status === "completed").length;
  const failedSteps = steps.filter(
    (s) => s.status === "failed" || s.status === "worker_unavailable"
  );
  const activeSteps = steps.filter(
    (s) => s.status === "queued" || s.status === "running"
  );
  const progressPercent = Math.round((completedCount / total) * 100);

  let nextJobStatus: RreJobStatus = job.status;
  let nextProgressLabel = job.progressLabel;
  let completedAt: string | null = job.completedAt;
  let nextReviewPrepStatus:
    | "queued"
    | "running"
    | "prepared"
    | "partial_with_exceptions"
    | "failed" = "running";

  const runningSteps = steps.filter((s) => s.status === "running");
  const earliestFailedOrder =
    failedSteps.length > 0 ? Math.min(...failedSteps.map((s) => s.stepOrder)) : Infinity;
  const allRemainingBlockedByFailure =
    failedSteps.length > 0 &&
    runningSteps.length === 0 &&
    activeSteps.every((s) => s.stepOrder > earliestFailedOrder);

  if (failedSteps.length > 0 && (activeSteps.length === 0 || allRemainingBlockedByFailure)) {
    nextJobStatus =
      completedCount > 0 ? "completed_with_exceptions" : "failed";
    nextProgressLabel = failedSteps.some((s) => s.status === "worker_unavailable")
      ? "Paused with exception: local AI worker unavailable"
      : "Completed with processing exceptions";
    completedAt = nowIso;
    nextReviewPrepStatus =
      completedCount > 0 ? "partial_with_exceptions" : "failed";
  } else if (completedCount === total) {
    const blockingProcessingExceptions = (await listRreQaExceptions(job.reviewId)).filter(
      (e) =>
        e.status === "open" &&
        (e.severity === "unsupported" ||
          e.ruleKey === "missing_record" ||
          e.ruleKey === "unreadable_record" ||
          e.ruleKey === "local_worker_unavailable" ||
          e.ruleKey === "step_execution_error" ||
          e.ruleKey === "ocr_failed")
    );
    if (blockingProcessingExceptions.length > 0) {
      nextJobStatus = "completed_with_exceptions";
      nextProgressLabel = `Preparation complete with ${blockingProcessingExceptions.length} open exception(s)`;
      nextReviewPrepStatus = "partial_with_exceptions";
    } else {
      nextJobStatus = "completed";
      nextProgressLabel = "Preparation complete — awaiting human advocate verification";
      nextReviewPrepStatus = "prepared";
    }
    completedAt = nowIso;
  } else if (failedSteps.length > 0) {
    nextJobStatus = "running";
    nextProgressLabel = `Running (${failedSteps.length} step exception(s) recorded)`;
    nextReviewPrepStatus = "running";
  } else {
    nextJobStatus = activeSteps.some((s) => s.status === "running")
      ? "running"
      : "queued";
    nextProgressLabel = `Prepared ${completedCount} of ${total} steps`;
    nextReviewPrepStatus = nextJobStatus === "running" ? "running" : "queued";
  }

  if (useMemoryStore()) {
    const memJob = memJobs.get(jobId);
    if (memJob) {
      memJob.status = nextJobStatus;
      memJob.progressPercent = progressPercent;
      memJob.progressLabel = nextProgressLabel;
      memJob.completedAt = completedAt;
      memJob.updatedAt = nowIso;
    }
  } else {
    await execJobWrite(
      `UPDATE rre_jobs
       SET status = ?, progress_percent = ?, progress_label = ?, completed_at = ?, updated_at = ?
       WHERE id = ?`,
      [nextJobStatus, progressPercent, nextProgressLabel, completedAt, nowIso, jobId]
    );
  }

  // Strictly update ONLY preparation_status — NEVER humanVerificationStatus or approvalStatus!
  await updateRreReviewStatusFromSystem(job.reviewId, {
    preparationStatus: nextReviewPrepStatus,
  });

  const refreshed = await getRreJobWithSteps(jobId);
  return refreshed?.job ?? null;
}

/**
 * Completes a leased step after verifying active `workerId` + `leaseToken`.
 * Records optional strictly non-PII telemetry and updates parent job/review preparation state.
 */
export async function completeRreJobStep(params: {
  stepId: number;
  workerId: string;
  leaseToken: string;
  resultPayload: Record<string, unknown>;
  telemetry?: AiTelemetryRecord;
  nowMs?: number;
}): Promise<{ step: RreJobStepRecord; job: RreJobRecord | null }> {
  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();

  if (params.telemetry) {
    recordAiTelemetry(params.telemetry);
  }

  let completedStep: RreJobStepRecord;
  if (useMemoryStore()) {
    const step = memSteps.get(params.stepId);
    if (
      !step ||
      step.status !== "running" ||
      step.workerId !== params.workerId ||
      step.leaseToken !== params.leaseToken
    ) {
      throw new TRPCError({
        code: "CONFLICT",
        message: "Active lease mismatch: step completion rejected.",
      });
    }
    step.status = "completed";
    step.resultJson = JSON.stringify(params.resultPayload ?? {});
    step.leaseToken = null;
    step.leaseExpiresAt = null;
    step.errorCode = null;
    step.errorMessage = null;
    step.updatedAt = nowIso;
    completedStep = { ...step };
  } else {
    await ensureRreJobTables();
    const res = await execJobWrite(
      `UPDATE rre_job_steps
       SET status = 'completed',
           result_json = ?,
           lease_token = NULL,
           lease_expires_at = NULL,
           error_code = NULL,
           error_message = NULL,
           updated_at = ?
       WHERE id = ? AND status = 'running' AND worker_id = ? AND lease_token = ?`,
      [
        JSON.stringify(params.resultPayload ?? {}),
        nowIso,
        params.stepId,
        params.workerId,
        params.leaseToken,
      ]
    );
    if (res.changes !== 1) {
      throw new TRPCError({
        code: "CONFLICT",
        message: "Active lease mismatch: step completion rejected.",
      });
    }
    const reloaded = await getRreJobStepById(params.stepId);
    if (!reloaded) {
      throw new TRPCError({ code: "NOT_FOUND", message: "Job step not found." });
    }
    completedStep = reloaded;
  }

  await appendRreAuditLog({
    reviewId: completedStep.reviewId,
    studentContactId: completedStep.studentContactId,
    actorType:
      completedStep.executionTarget === "local_worker"
        ? "local_worker"
        : "background_automation",
    actorName: completedStep.workerId || "Background Worker",
    action: "job_step_completed",
    stageNumber: completedStep.stageNumber,
    summary: `Completed step '${completedStep.stepKey}' (capability: ${completedStep.capability}, target: ${completedStep.executionTarget}).`,
  });

  const job = await recomputeParentJobAndReviewStatus(completedStep.jobId, nowIso);
  return { step: completedStep, job };
}

/**
 * Records a step failure. Retries retryable transient failures up to `maxAttempts`.
 * On terminal failure or `worker_unavailable`, records an explicit `rre_qa_exceptions` row
 * and NEVER fabricates findings or falsely marks the review complete.
 */
export async function failRreJobStep(params: {
  stepId: number;
  workerId: string;
  leaseToken: string;
  errorCode: string;
  errorMessage: string;
  retryable?: boolean;
  nowMs?: number;
}): Promise<{ step: RreJobStepRecord; job: RreJobRecord | null; requeued: boolean }> {
  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const current = await getRreJobStepById(params.stepId);

  if (
    !current ||
    current.status !== "running" ||
    current.workerId !== params.workerId ||
    current.leaseToken !== params.leaseToken
  ) {
    throw new TRPCError({
      code: "CONFLICT",
      message: "Active lease mismatch: failure report rejected.",
    });
  }

  const isWorkerUnavailable =
    params.errorCode === "WORKER_UNAVAILABLE" ||
    params.errorCode === "LOCAL_WORKER_UNAVAILABLE";
  const isFailClosed = params.errorCode === "LOCAL_ONLY_FAIL_CLOSED";
  const shouldRequeue =
    Boolean(params.retryable) &&
    !isWorkerUnavailable &&
    !isFailClosed &&
    current.attemptCount < current.maxAttempts;

  const nextStatus: RreJobStepStatus = shouldRequeue
    ? "queued"
    : isWorkerUnavailable
    ? "worker_unavailable"
    : "failed";

  let updatedStep: RreJobStepRecord;
  if (useMemoryStore()) {
    const step = memSteps.get(params.stepId)!;
    step.status = nextStatus;
    step.errorCode = params.errorCode;
    step.errorMessage = params.errorMessage;
    step.workerId = shouldRequeue ? null : step.workerId;
    step.leaseToken = null;
    step.leaseExpiresAt = null;
    step.updatedAt = nowIso;
    updatedStep = { ...step };
  } else {
    const res = await execJobWrite(
      `UPDATE rre_job_steps
       SET status = ?,
           error_code = ?,
           error_message = ?,
           worker_id = CASE WHEN ? = 1 THEN NULL ELSE worker_id END,
           lease_token = NULL,
           lease_expires_at = NULL,
           updated_at = ?
       WHERE id = ? AND status = 'running' AND worker_id = ? AND lease_token = ?`,
      [
        nextStatus,
        params.errorCode,
        params.errorMessage,
        shouldRequeue ? 1 : 0,
        nowIso,
        params.stepId,
        params.workerId,
        params.leaseToken,
      ]
    );
    if (res.changes !== 1) {
      throw new TRPCError({
        code: "CONFLICT",
        message: "Active lease mismatch: failure report rejected.",
      });
    }
    updatedStep = (await getRreJobStepById(params.stepId))!;
  }

  if (!shouldRequeue) {
    await recordRreQaException({
      reviewId: updatedStep.reviewId,
      exceptionCode: isWorkerUnavailable
        ? `EX-WORKER-UNAVAIL-${updatedStep.id}`
        : `EX-STEP-FAIL-${updatedStep.id}`,
      ruleKey: isWorkerUnavailable ? "worker_unavailable" : "pipeline_step_failed",
      severity: "unsupported",
      message: `Step '${updatedStep.stepKey}' (Stage ${updatedStep.stageNumber}) did not complete [${params.errorCode}]: ${params.errorMessage}`,
    });
  }

  await appendRreAuditLog({
    reviewId: updatedStep.reviewId,
    studentContactId: updatedStep.studentContactId,
    actorType:
      updatedStep.executionTarget === "local_worker"
        ? "local_worker"
        : "background_automation",
    actorName: params.workerId,
    action: shouldRequeue ? "job_step_requeued" : "job_step_failed",
    stageNumber: updatedStep.stageNumber,
    summary: shouldRequeue
      ? `Requeued step '${updatedStep.stepKey}' (attempt ${updatedStep.attemptCount}/${updatedStep.maxAttempts}) after ${params.errorCode}.`
      : `Step '${updatedStep.stepKey}' ended in '${nextStatus}' [${params.errorCode}]: ${params.errorMessage}`,
  });

  const job = await recomputeParentJobAndReviewStatus(updatedStep.jobId, nowIso);
  return { step: updatedStep, job, requeued: shouldRequeue };
}

/**
 * Detects queued `local_worker` steps whose wait time exceeds `localWorkerUnavailableTimeoutSec`.
 * Transitions them to `worker_unavailable` and emits explicit QA exceptions — ZERO cloud fallback!
 */
export async function markTimedOutLocalStepsUnavailable(
  nowMs: number = Date.now(),
  policyOverride?: RreAiPolicyConfig
): Promise<RreJobStepRecord[]> {
  const policy = policyOverride ?? (await getRreAiPolicyConfig());
  const cutoffIso = new Date(
    nowMs - policy.localWorkerUnavailableTimeoutSec * 1000
  ).toISOString();
  const nowIso = new Date(nowMs).toISOString();
  const timedOut: RreJobStepRecord[] = [];

  if (useMemoryStore()) {
    const allSteps = Array.from(memSteps.values());
    for (const step of allSteps) {
      if (step.executionTarget !== "local_worker") continue;
      if (step.status !== "queued") continue;
      if (step.updatedAt > cutoffIso) continue;
      const blockedByPrior = allSteps.some(
        (other) =>
          other.jobId === step.jobId &&
          other.stepOrder < step.stepOrder &&
          other.status !== "completed"
      );
      if (blockedByPrior) continue;

      step.status = "worker_unavailable";
      step.errorCode = "WORKER_UNAVAILABLE";
      step.errorMessage = `No authenticated local AI worker claimed step '${step.stepKey}' within ${policy.localWorkerUnavailableTimeoutSec}s. Cloud fallback blocked by fail-closed policy.`;
      step.updatedAt = nowIso;
      timedOut.push({ ...step });
    }
  } else {
    await ensureRreJobTables();
    const staleRows = await execJobSql(
      `SELECT s.*
       FROM rre_job_steps s
       INNER JOIN rre_jobs j ON j.id = s.job_id
       WHERE s.execution_target = 'local_worker'
         AND s.status = 'queued'
         AND s.updated_at <= ?
         AND j.status IN ('queued', 'running')
         AND NOT EXISTS (
           SELECT 1 FROM rre_job_steps prev
           WHERE prev.job_id = s.job_id
             AND prev.step_order < s.step_order
             AND prev.status != 'completed'
         )`,
      [cutoffIso]
    );
    for (const row of staleRows) {
      const step = mapStepRow(row);
      const msg = `No authenticated local AI worker claimed step '${step.stepKey}' within ${policy.localWorkerUnavailableTimeoutSec}s. Cloud fallback blocked by fail-closed policy.`;
      const res = await execJobWrite(
        `UPDATE rre_job_steps
         SET status = 'worker_unavailable',
             error_code = 'WORKER_UNAVAILABLE',
             error_message = ?,
             updated_at = ?
         WHERE id = ? AND status = 'queued'`,
        [msg, nowIso, step.id]
      );
      if (res.changes === 1) {
        const refreshed = await getRreJobStepById(step.id);
        if (refreshed) timedOut.push(refreshed);
      }
    }
  }

  for (const step of timedOut) {
    await recordRreQaException({
      reviewId: step.reviewId,
      exceptionCode: `EX-WORKER-UNAVAIL-${step.id}`,
      ruleKey: "worker_unavailable",
      severity: "unsupported",
      message:
        step.errorMessage ||
        `Local AI worker unavailable for step '${step.stepKey}' (Stage ${step.stageNumber}).`,
    });
    await appendRreAuditLog({
      reviewId: step.reviewId,
      studentContactId: step.studentContactId,
      actorType: "system",
      actorName: "RRE Queue Monitor",
      action: "local_worker_unavailable",
      stageNumber: step.stageNumber,
      summary: `Marked step '${step.stepKey}' as worker_unavailable after ${policy.localWorkerUnavailableTimeoutSec}s without local pull-worker claim.`,
    });
    await recomputeParentJobAndReviewStatus(step.jobId, nowIso);
  }

  return timedOut;
}

// ─── Scoped Short-Lived Artifact Grants for Authenticated Local Pull-Workers ───

interface WorkerArtifactGrantPayload {
  stepId: number;
  workerId: string;
  leaseToken: string;
  studentContactId: number;
  fileKey: string;
  exp: number;
  jti: string;
}

function getArtifactGrantSecret(): string {
  const secret =
    process.env.JWT_SECRET?.trim() ||
    process.env.RRE_LOCAL_WORKER_TOKEN?.trim() ||
    "";
  if (!secret) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message:
        "Cannot sign scoped worker artifact grants: JWT_SECRET or RRE_LOCAL_WORKER_TOKEN must be configured.",
    });
  }
  return secret;
}

function extractAuthorizedKeysFromPayload(payloadJson: string): Set<string> {
  const keys = new Set<string>();
  try {
    const parsed = JSON.parse(payloadJson || "{}");
    if (typeof parsed?.fileKey === "string" && parsed.fileKey.trim()) {
      keys.add(parsed.fileKey.trim().replace(/^\/+/, ""));
    }
    if (Array.isArray(parsed?.fileKeys)) {
      for (const k of parsed.fileKeys) {
        if (typeof k === "string" && k.trim()) {
          keys.add(k.trim().replace(/^\/+/, ""));
        }
      }
    }
  } catch {}
  return keys;
}

/**
 * Issues a short-lived (60s) HMAC-SHA256 artifact download grant strictly bound to
 * an active leased job step and one of its explicitly authorized `fileKey` entries.
 */
export async function issueWorkerArtifactGrant(params: {
  stepId: number;
  workerId: string;
  leaseToken: string;
  fileKey: string;
  ttlSec?: number;
  nowMs?: number;
}): Promise<{ grantToken: string; expiresAt: string; fileKey: string }> {
  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const cleanKey = String(params.fileKey || "").trim().replace(/^\/+/, "");
  if (!cleanKey || cleanKey.split(/[\\/]/).some((seg) => seg === "..")) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Invalid artifact fileKey requested.",
    });
  }

  const step = await getRreJobStepById(params.stepId);
  if (
    !step ||
    step.status !== "running" ||
    step.workerId !== params.workerId ||
    step.leaseToken !== params.leaseToken ||
    !step.leaseExpiresAt ||
    step.leaseExpiresAt <= nowIso
  ) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Worker does not hold a valid active lease for this step.",
    });
  }

  const authorizedKeys = extractAuthorizedKeysFromPayload(step.payloadJson);
  if (!authorizedKeys.has(cleanKey)) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message:
        "Requested fileKey is not authorized for this leased step (cross-student / cross-job artifact access blocked).",
    });
  }

  const ttlSec = Math.max(15, Math.min(120, params.ttlSec ?? 60));
  const expMs = nowMs + ttlSec * 1000;
  const payload: WorkerArtifactGrantPayload = {
    stepId: step.id,
    workerId: params.workerId,
    leaseToken: params.leaseToken,
    studentContactId: step.studentContactId,
    fileKey: cleanKey,
    exp: Math.floor(expMs / 1000),
    jti: crypto.randomBytes(12).toString("hex"),
  };

  const secret = getArtifactGrantSecret();
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", secret)
    .update(encoded)
    .digest("base64url");

  return {
    grantToken: `${encoded}.${sig}`,
    expiresAt: new Date(expMs).toISOString(),
    fileKey: cleanKey,
  };
}

/**
 * Verifies a worker artifact grant header (`x-rre-worker-grant`) against HMAC signature,
 * expiry, requested storage key, and live active step lease in `rre_job_steps`.
 */
export async function verifyWorkerArtifactGrant(
  grantToken: string,
  requestedFileKey: string,
  nowMs: number = Date.now()
): Promise<
  | { valid: true; stepId: number; workerId: string; studentContactId: number; fileKey: string }
  | { valid: false; reason: string }
> {
  try {
    const cleanKey = String(requestedFileKey || "").trim().replace(/^\/+/, "");
    const parts = String(grantToken || "").split(".");
    if (parts.length !== 2 || !parts[0] || !parts[1]) {
      return { valid: false, reason: "Malformed worker artifact grant token" };
    }

    const secret = getArtifactGrantSecret();
    const expectedSig = crypto
      .createHmac("sha256", secret)
      .update(parts[0])
      .digest("base64url");

    const sigBuf = Buffer.from(parts[1], "utf8");
    const expectedBuf = Buffer.from(expectedSig, "utf8");
    if (
      sigBuf.length !== expectedBuf.length ||
      !crypto.timingSafeEqual(sigBuf, expectedBuf)
    ) {
      return { valid: false, reason: "Invalid worker artifact grant signature" };
    }

    const payload = JSON.parse(
      Buffer.from(parts[0], "base64url").toString("utf8")
    ) as WorkerArtifactGrantPayload;

    if (!payload.exp || payload.exp <= Math.floor(nowMs / 1000)) {
      return { valid: false, reason: "Worker artifact grant expired" };
    }
    if (payload.fileKey !== cleanKey) {
      return { valid: false, reason: "Worker artifact grant key mismatch" };
    }

    const nowIso = new Date(nowMs).toISOString();
    const step = await getRreJobStepById(payload.stepId);
    if (
      !step ||
      step.status !== "running" ||
      step.workerId !== payload.workerId ||
      step.leaseToken !== payload.leaseToken ||
      !step.leaseExpiresAt ||
      step.leaseExpiresAt <= nowIso
    ) {
      return {
        valid: false,
        reason: "Associated worker step lease is no longer active",
      };
    }

    return {
      valid: true,
      stepId: payload.stepId,
      workerId: payload.workerId,
      studentContactId: payload.studentContactId,
      fileKey: payload.fileKey,
    };
  } catch {
    return { valid: false, reason: "Worker artifact grant verification failed" };
  }
}

/** Counts currently queued or paused/worker_unavailable RRE steps safely (for policy impact analysis). */
export async function listQueuedStepsCountSafe(): Promise<number> {
  try {
    if (useMemoryStore()) {
      let count = 0;
      for (const s of Array.from(memSteps.values())) {
        if (s.status === "queued" || s.status === "running" || s.status === "worker_unavailable") {
          count++;
        }
      }
      return count;
    }
    await ensureRreJobTables();
    const rows = await execJobSql(
      `SELECT COUNT(*) AS cnt FROM rre_job_steps WHERE status IN ('queued', 'running', 'worker_unavailable')`
    );
    return Number(rows[0]?.cnt ?? 0);
  } catch {
    return 0;
  }
}

/**
 * Safely resumes steps previously marked `worker_unavailable` without creating duplicates
 * (preserves existing `completed` steps and resets only paused steps back to `queued`).
 */
export async function requeuePausedLocalWorkerSteps(jobId?: number): Promise<number> {
  const nowIso = new Date().toISOString();
  if (useMemoryStore()) {
    let resumed = 0;
    for (const s of Array.from(memSteps.values())) {
      if (s.status === "worker_unavailable" && (jobId == null || s.jobId === jobId)) {
        s.status = "queued";
        s.workerId = null;
        s.leaseToken = null;
        s.leaseExpiresAt = null;
        s.errorCode = null;
        s.errorMessage = null;
        s.updatedAt = nowIso;
        resumed++;
      }
    }
    if (resumed > 0) {
      for (const j of Array.from(memJobs.values())) {
        if (j.status === "paused" && (jobId == null || j.id === jobId)) {
          j.status = "queued";
          j.progressLabel = "Resumed — local processor reconnected";
          j.updatedAt = nowIso;
        }
      }
    }
    return resumed;
  }
  await ensureRreJobTables();
  const whereClause = jobId != null ? `status = 'worker_unavailable' AND job_id = ?` : `status = 'worker_unavailable'`;
  const params = jobId != null ? [nowIso, jobId] : [nowIso];
  const res = await execJobWrite(
    `UPDATE rre_job_steps
     SET status = 'queued', worker_id = NULL, lease_token = NULL, lease_expires_at = NULL,
         error_code = NULL, error_message = NULL, updated_at = ?
     WHERE ${whereClause}`,
    params
  );
  if (res.changes > 0) {
    await execJobWrite(
      `UPDATE rre_jobs SET status = 'queued', progress_label = 'Resumed — local processor reconnected', updated_at = ?
       WHERE status = 'paused'${jobId != null ? " AND id = ?" : ""}`,
      params
    );
  }
  return res.changes;
}
