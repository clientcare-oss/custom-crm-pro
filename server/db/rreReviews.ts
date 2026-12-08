/**
 * Records Review Engine v2 — Multi-Cycle Versioned Review Store, Stage Artifacts & Immutable Audit Log
 *
 * Enforces core architectural invariants:
 *  1. Multiple versioned historical reviews per student (finalized versions locked read-only).
 *  2. Supplemental reviews link back to prior finalized review via parentReviewId preserving provenance.
 *  3. Strict 4-axis state separation (preparation, human verification, approval, release).
 *  4. Automated/background processes can NEVER falsely record human verification or approval.
 *  5. True optimistic concurrency control via `version` column (`CONFLICT` on stale updates).
 *  6. Append-only immutable `rre_audit_log` (zero UPDATE/DELETE paths).
 */
import crypto from "crypto";
import { TRPCError } from "@trpc/server";
import { queryCloudflareD1, getLocalDbClient } from "../_core/d1Client";

export type RreOperatingMode = "guided" | "assisted" | "fully_automated";
export type RreTriggerSource = "manual" | "blueprint_safety_net" | "task_launch" | "automation";
export type RrePreparationStatus =
  | "not_started"
  | "queued"
  | "running"
  | "prepared"
  | "partial_with_exceptions"
  | "failed"
  | "stale";
export type RreHumanVerificationStatus =
  | "unverified"
  | "in_review"
  | "verified"
  | "needs_correction";
export type RreApprovalStatus = "unapproved" | "approved" | "superseded";
export type RreReleaseStatus =
  | "unreleased"
  | "draft_packaged"
  | "partially_dispatched"
  | "finalized";
export type RreActorType =
  | "human_advocate"
  | "background_automation"
  | "local_worker"
  | "system";

export interface RreReviewRecord {
  id: number;
  reviewCode: string;
  studentContactId: number;
  parentContactId: number | null;
  caseId: string | null;
  cycleNumber: number;
  parentReviewId: number | null;
  reviewKind: "comprehensive" | "supplemental";
  linkedTaskId: number | null;
  linkedTaskKind: string | null;
  operatingMode: RreOperatingMode;
  triggerSource: RreTriggerSource;
  currentStep: number;
  preparationStatus: RrePreparationStatus;
  humanVerificationStatus: RreHumanVerificationStatus;
  approvalStatus: RreApprovalStatus;
  releaseStatus: RreReleaseStatus;
  version: number;
  sourceSnapshotHash: string | null;
  startedByUserId: number | null;
  startedByName: string | null;
  lastEditedByUserId: number | null;
  lastEditedByName: string | null;
  lastEditedAt: string | null;
  approvedByUserId: number | null;
  approvedByEmployeeId: string | null;
  approvedByName: string | null;
  approvedAt: string | null;
  approvalSnapshotHash: string | null;
  finalizedByUserId: number | null;
  finalizedByName: string | null;
  finalizedAt: string | null;
  lockedAt: string | null;
  handoffNotes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RreStageArtifactRecord {
  id: number;
  reviewId: number;
  stageNumber: number;
  stageKey: string;
  aiPreparedJson: string | null;
  workingJson: string;
  preparationStatus: RrePreparationStatus;
  aiProvider: string | null;
  aiModel: string | null;
  aiPreparedAt: string | null;
  humanVerifiedCount: number;
  totalItemsCount: number;
  humanConfirmedByUserId: number | null;
  humanConfirmedAt: string | null;
  version: number;
  updatedAt: string;
}

export interface RreQaExceptionRecord {
  id: number;
  reviewId: number;
  findingId: number | null;
  exceptionCode: string;
  ruleKey: string;
  severity: "unsupported" | "clarify";
  status: "open" | "resolved" | "documented_limitation";
  message: string;
  resolutionNote: string | null;
  resolvedByUserId: number | null;
  resolvedAt: string | null;
  createdAt: string;
}

export interface RreAuditLogRecord {
  id: number;
  reviewId: number;
  studentContactId: number;
  actorType: RreActorType;
  actorUserId: number | null;
  actorEmployeeId: string | null;
  actorName: string;
  action: string;
  stageNumber: number | null;
  summary: string;
  diffJson: string | null;
  snapshotHash: string | null;
  createdAt: string;
}

const RRE_CORE_DDL = [
  `CREATE TABLE IF NOT EXISTS rre_reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    review_code TEXT NOT NULL UNIQUE,
    student_contact_id INTEGER NOT NULL,
    parent_contact_id INTEGER,
    case_id TEXT,
    cycle_number INTEGER NOT NULL DEFAULT 1,
    parent_review_id INTEGER,
    review_kind TEXT NOT NULL DEFAULT 'comprehensive',
    linked_task_id INTEGER,
    linked_task_kind TEXT,
    operating_mode TEXT NOT NULL DEFAULT 'guided',
    trigger_source TEXT NOT NULL DEFAULT 'manual',
    current_step INTEGER NOT NULL DEFAULT 1,
    preparation_status TEXT NOT NULL DEFAULT 'not_started',
    human_verification_status TEXT NOT NULL DEFAULT 'unverified',
    approval_status TEXT NOT NULL DEFAULT 'unapproved',
    release_status TEXT NOT NULL DEFAULT 'unreleased',
    version INTEGER NOT NULL DEFAULT 1,
    source_snapshot_hash TEXT,
    started_by_user_id INTEGER,
    started_by_name TEXT,
    last_edited_by_user_id INTEGER,
    last_edited_by_name TEXT,
    last_edited_at TEXT,
    approved_by_user_id INTEGER,
    approved_by_employee_id TEXT,
    approved_by_name TEXT,
    approved_at TEXT,
    approval_snapshot_hash TEXT,
    finalized_by_user_id INTEGER,
    finalized_by_name TEXT,
    finalized_at TEXT,
    locked_at TEXT,
    handoff_notes TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS rre_source_snapshots (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    review_id INTEGER NOT NULL,
    snapshot_version INTEGER NOT NULL DEFAULT 1,
    captured_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    vault_files_json TEXT NOT NULL DEFAULT '[]',
    comm_watermark_at TEXT,
    source_counts_json TEXT NOT NULL DEFAULT '{}',
    snapshot_hash TEXT NOT NULL,
    captured_by_user_id INTEGER
  )`,
  `CREATE TABLE IF NOT EXISTS rre_stage_artifacts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    review_id INTEGER NOT NULL,
    stage_number INTEGER NOT NULL,
    stage_key TEXT NOT NULL,
    ai_prepared_json TEXT,
    working_json TEXT NOT NULL DEFAULT '{}',
    preparation_status TEXT NOT NULL DEFAULT 'not_started',
    ai_provider TEXT,
    ai_model TEXT,
    ai_prepared_at TEXT,
    human_verified_count INTEGER NOT NULL DEFAULT 0,
    total_items_count INTEGER NOT NULL DEFAULT 0,
    human_confirmed_by_user_id INTEGER,
    human_confirmed_at TEXT,
    version INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS uq_rre_stage_artifacts_review_stage ON rre_stage_artifacts (review_id, stage_number)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS uq_rre_source_snapshots_review_ver ON rre_source_snapshots (review_id, snapshot_version)`,
  `CREATE INDEX IF NOT EXISTS idx_rre_reviews_student_cycle ON rre_reviews (student_contact_id, cycle_number)`,
  `CREATE TABLE IF NOT EXISTS rre_qa_exceptions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    review_id INTEGER NOT NULL,
    finding_id INTEGER,
    exception_code TEXT NOT NULL,
    rule_key TEXT NOT NULL,
    severity TEXT NOT NULL DEFAULT 'clarify',
    status TEXT NOT NULL DEFAULT 'open',
    message TEXT NOT NULL,
    resolution_note TEXT,
    resolved_by_user_id INTEGER,
    resolved_at TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS rre_audit_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    review_id INTEGER NOT NULL,
    student_contact_id INTEGER NOT NULL,
    actor_type TEXT NOT NULL,
    actor_user_id INTEGER,
    actor_employee_id TEXT,
    actor_name TEXT NOT NULL,
    action TEXT NOT NULL,
    stage_number INTEGER,
    summary TEXT NOT NULL,
    diff_json TEXT,
    snapshot_hash TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
];

let tablesEnsured = false;

// Isolated in-memory stores for fast deterministic Vitest runs
const memReviews = new Map<number, RreReviewRecord>();
const memArtifacts = new Map<string, RreStageArtifactRecord>();
const memExceptions = new Map<number, RreQaExceptionRecord[]>();
const memAuditLogs = new Map<number, RreAuditLogRecord[]>();
let nextMemReviewId = 1;
let nextMemArtifactId = 1;
let nextMemExceptionId = 1;
let nextMemAuditId = 1;

function isVitestRuntime(): boolean {
  return process.env.NODE_ENV === "test" || Boolean(process.env.VITEST);
}

export function clearInMemoryRreReviewsForTest(): void {
  memReviews.clear();
  memArtifacts.clear();
  memExceptions.clear();
  memAuditLogs.clear();
  nextMemReviewId = 1;
  nextMemArtifactId = 1;
  nextMemExceptionId = 1;
  nextMemAuditId = 1;
}

export async function execRreSql(sql: string, args: any[] = []): Promise<any[]> {
  const cfDb = (globalThis as Record<string, any>).__CF_ENV_DB__;
  if (cfDb) {
    const stmt = args.length > 0 ? cfDb.prepare(sql).bind(...args) : cfDb.prepare(sql);
    const isSelect = /^\s*select/i.test(sql) || /\breturning\b/i.test(sql);
    if (isSelect) {
      const res = await stmt.all();
      return Array.isArray(res?.results) ? res.results : [];
    }
    const res = await stmt.run();
    const out: any = [];
    out.changes = Number(res?.meta?.changes ?? 0);
    out.lastInsertRowid = res?.meta?.last_row_id ?? null;
    return out;
  }

  const rows = await queryCloudflareD1(sql, args);
  return Array.isArray(rows) ? rows : [];
}

export async function ensureRreCoreTables(): Promise<void> {
  if (isVitestRuntime() && !(globalThis as any).__CF_ENV_DB__) return;
  if (tablesEnsured) return;
  for (const ddl of RRE_CORE_DDL) {
    try {
      await execRreSql(ddl, []);
    } catch {}
  }
  tablesEnsured = true;
}

function mapReviewRow(r: Record<string, any>): RreReviewRecord {
  return {
    id: Number(r.id),
    reviewCode: String(r.review_code ?? r.reviewCode),
    studentContactId: Number(r.student_contact_id ?? r.studentContactId),
    parentContactId: r.parent_contact_id != null ? Number(r.parent_contact_id) : null,
    caseId: r.case_id ? String(r.case_id) : null,
    cycleNumber: Number(r.cycle_number ?? 1),
    parentReviewId: r.parent_review_id != null ? Number(r.parent_review_id) : null,
    reviewKind: (r.review_kind === "supplemental" ? "supplemental" : "comprehensive"),
    linkedTaskId: r.linked_task_id != null ? Number(r.linked_task_id) : null,
    linkedTaskKind: r.linked_task_kind ? String(r.linked_task_kind) : null,
    operatingMode: (r.operating_mode || "guided") as RreOperatingMode,
    triggerSource: (r.trigger_source || "manual") as RreTriggerSource,
    currentStep: Math.max(1, Math.min(9, Number(r.current_step ?? 1))),
    preparationStatus: (r.preparation_status || "not_started") as RrePreparationStatus,
    humanVerificationStatus: (r.human_verification_status || "unverified") as RreHumanVerificationStatus,
    approvalStatus: (r.approval_status || "unapproved") as RreApprovalStatus,
    releaseStatus: (r.release_status || "unreleased") as RreReleaseStatus,
    version: Number(r.version ?? 1),
    sourceSnapshotHash: r.source_snapshot_hash ? String(r.source_snapshot_hash) : null,
    startedByUserId: r.started_by_user_id != null ? Number(r.started_by_user_id) : null,
    startedByName: r.started_by_name ? String(r.started_by_name) : null,
    lastEditedByUserId: r.last_edited_by_user_id != null ? Number(r.last_edited_by_user_id) : null,
    lastEditedByName: r.last_edited_by_name ? String(r.last_edited_by_name) : null,
    lastEditedAt: r.last_edited_at ? String(r.last_edited_at) : null,
    approvedByUserId: r.approved_by_user_id != null ? Number(r.approved_by_user_id) : null,
    approvedByEmployeeId: r.approved_by_employee_id ? String(r.approved_by_employee_id) : null,
    approvedByName: r.approved_by_name ? String(r.approved_by_name) : null,
    approvedAt: r.approved_at ? String(r.approved_at) : null,
    approvalSnapshotHash: r.approval_snapshot_hash ? String(r.approval_snapshot_hash) : null,
    finalizedByUserId: r.finalized_by_user_id != null ? Number(r.finalized_by_user_id) : null,
    finalizedByName: r.finalized_by_name ? String(r.finalized_by_name) : null,
    finalizedAt: r.finalized_at ? String(r.finalized_at) : null,
    lockedAt: r.locked_at ? String(r.locked_at) : null,
    handoffNotes: r.handoff_notes ? String(r.handoff_notes) : null,
    createdAt: String(r.created_at ?? new Date().toISOString()),
    updatedAt: String(r.updated_at ?? new Date().toISOString()),
  };
}

export function computeReviewSnapshotHash(payload: unknown): string {
  return crypto
    .createHash("sha256")
    .update(JSON.stringify(payload))
    .digest("hex");
}

function buildReviewCode(studentContactId: number, cycleNumber: number): string {
  const yr = new Date().getFullYear();
  const suffix = crypto.randomBytes(2).toString("hex").toUpperCase();
  return `RR-${yr}-${1000 + studentContactId}-C${cycleNumber}-${suffix}`;
}

/** Strictly append-only immutable audit log writer (zero UPDATE/DELETE paths). */
export async function appendRreAuditLog(params: {
  reviewId: number;
  studentContactId: number;
  actorType: RreActorType;
  actorUserId?: number | null;
  actorEmployeeId?: string | null;
  actorName: string;
  action: string;
  stageNumber?: number | null;
  summary: string;
  diff?: unknown;
  snapshotHash?: string | null;
}): Promise<RreAuditLogRecord> {
  const nowIso = new Date().toISOString();
  const diffJson = params.diff !== undefined ? JSON.stringify(params.diff) : null;

  if (isVitestRuntime() && !(globalThis as any).__CF_ENV_DB__) {
    const entry: RreAuditLogRecord = {
      id: nextMemAuditId++,
      reviewId: params.reviewId,
      studentContactId: params.studentContactId,
      actorType: params.actorType,
      actorUserId: params.actorUserId ?? null,
      actorEmployeeId: params.actorEmployeeId ?? null,
      actorName: params.actorName,
      action: params.action,
      stageNumber: params.stageNumber ?? null,
      summary: params.summary,
      diffJson,
      snapshotHash: params.snapshotHash ?? null,
      createdAt: nowIso,
    };
    const arr = memAuditLogs.get(params.reviewId) || [];
    arr.push(entry);
    memAuditLogs.set(params.reviewId, arr);
    return entry;
  }

  await ensureRreCoreTables();
  const res: any = await execRreSql(
    `INSERT INTO rre_audit_log (
      review_id, student_contact_id, actor_type, actor_user_id, actor_employee_id,
      actor_name, action, stage_number, summary, diff_json, snapshot_hash, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      params.reviewId,
      params.studentContactId,
      params.actorType,
      params.actorUserId ?? null,
      params.actorEmployeeId ?? null,
      params.actorName,
      params.action,
      params.stageNumber ?? null,
      params.summary,
      diffJson,
      params.snapshotHash ?? null,
      nowIso,
    ]
  );

  return {
    id: Number(res?.lastInsertRowid ?? 0),
    reviewId: params.reviewId,
    studentContactId: params.studentContactId,
    actorType: params.actorType,
    actorUserId: params.actorUserId ?? null,
    actorEmployeeId: params.actorEmployeeId ?? null,
    actorName: params.actorName,
    action: params.action,
    stageNumber: params.stageNumber ?? null,
    summary: params.summary,
    diffJson,
    snapshotHash: params.snapshotHash ?? null,
    createdAt: nowIso,
  };
}

export async function listRreAuditLog(reviewId: number): Promise<RreAuditLogRecord[]> {
  if (isVitestRuntime() && !(globalThis as any).__CF_ENV_DB__) {
    return [...(memAuditLogs.get(reviewId) || [])];
  }
  await ensureRreCoreTables();
  const rows = await execRreSql(
    `SELECT * FROM rre_audit_log WHERE review_id = ? ORDER BY id ASC`,
    [reviewId]
  );
  return rows.map((r) => ({
    id: Number(r.id),
    reviewId: Number(r.review_id),
    studentContactId: Number(r.student_contact_id),
    actorType: String(r.actor_type) as RreActorType,
    actorUserId: r.actor_user_id != null ? Number(r.actor_user_id) : null,
    actorEmployeeId: r.actor_employee_id ? String(r.actor_employee_id) : null,
    actorName: String(r.actor_name),
    action: String(r.action),
    stageNumber: r.stage_number != null ? Number(r.stage_number) : null,
    summary: String(r.summary),
    diffJson: r.diff_json ? String(r.diff_json) : null,
    snapshotHash: r.snapshot_hash ? String(r.snapshot_hash) : null,
    createdAt: String(r.created_at),
  }));
}

export async function listReviewCyclesForStudent(
  studentContactId: number
): Promise<RreReviewRecord[]> {
  if (isVitestRuntime() && !(globalThis as any).__CF_ENV_DB__) {
    return Array.from(memReviews.values())
      .filter((r) => r.studentContactId === studentContactId)
      .sort((a, b) => b.cycleNumber - a.cycleNumber);
  }
  await ensureRreCoreTables();
  const rows = await execRreSql(
    `SELECT * FROM rre_reviews WHERE student_contact_id = ? ORDER BY cycle_number DESC, id DESC`,
    [studentContactId]
  );
  return rows.map(mapReviewRow);
}

export async function getRreReviewById(reviewId: number): Promise<RreReviewRecord | null> {
  if (isVitestRuntime() && !(globalThis as any).__CF_ENV_DB__) {
    return memReviews.get(reviewId) ?? null;
  }
  await ensureRreCoreTables();
  const rows = await execRreSql(`SELECT * FROM rre_reviews WHERE id = ? LIMIT 1`, [reviewId]);
  return rows[0] ? mapReviewRow(rows[0]) : null;
}

/** Creates a new comprehensive or supplemental review cycle for a student. */
export async function createRreReviewCycle(params: {
  studentContactId: number;
  parentContactId?: number | null;
  caseId?: string | null;
  parentReviewId?: number | null;
  reviewKind?: "comprehensive" | "supplemental";
  operatingMode?: RreOperatingMode;
  triggerSource?: RreTriggerSource;
  linkedTaskId?: number | null;
  linkedTaskKind?: string | null;
  actorType: RreActorType;
  actorUserId?: number | null;
  actorEmployeeId?: string | null;
  actorName: string;
}): Promise<RreReviewRecord> {
  const existingCycles = await listReviewCyclesForStudent(params.studentContactId);
  const nextCycleNumber =
    existingCycles.length > 0
      ? Math.max(...existingCycles.map((c) => c.cycleNumber)) + 1
      : 1;
  const reviewKind = params.parentReviewId ? "supplemental" : (params.reviewKind ?? "comprehensive");
  const reviewCode = buildReviewCode(params.studentContactId, nextCycleNumber);
  const nowIso = new Date().toISOString();

  // If creating a supplemental review, verify parent review exists and belongs to the same student
  if (params.parentReviewId) {
    const prior = await getRreReviewById(params.parentReviewId);
    if (!prior || prior.studentContactId !== params.studentContactId) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "Parent review not found for this student.",
      });
    }
  }

  let created: RreReviewRecord;

  if (isVitestRuntime() && !(globalThis as any).__CF_ENV_DB__) {
    created = {
      id: nextMemReviewId++,
      reviewCode,
      studentContactId: params.studentContactId,
      parentContactId: params.parentContactId ?? null,
      caseId: params.caseId ?? null,
      cycleNumber: nextCycleNumber,
      parentReviewId: params.parentReviewId ?? null,
      reviewKind,
      linkedTaskId: params.linkedTaskId ?? null,
      linkedTaskKind: params.linkedTaskKind ?? null,
      operatingMode: params.operatingMode ?? "guided",
      triggerSource: params.triggerSource ?? "manual",
      currentStep: 1,
      preparationStatus: "not_started",
      humanVerificationStatus: "unverified",
      approvalStatus: "unapproved",
      releaseStatus: "unreleased",
      version: 1,
      sourceSnapshotHash: null,
      startedByUserId: params.actorUserId ?? null,
      startedByName: params.actorName,
      lastEditedByUserId: params.actorUserId ?? null,
      lastEditedByName: params.actorName,
      lastEditedAt: nowIso,
      approvedByUserId: null,
      approvedByEmployeeId: null,
      approvedByName: null,
      approvedAt: null,
      approvalSnapshotHash: null,
      finalizedByUserId: null,
      finalizedByName: null,
      finalizedAt: null,
      lockedAt: null,
      handoffNotes: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    memReviews.set(created.id, created);
  } else {
    await ensureRreCoreTables();
    const res: any = await execRreSql(
      `INSERT INTO rre_reviews (
        review_code, student_contact_id, parent_contact_id, case_id, cycle_number,
        parent_review_id, review_kind, linked_task_id, linked_task_kind,
        operating_mode, trigger_source, current_step,
        preparation_status, human_verification_status, approval_status, release_status,
        version, started_by_user_id, started_by_name, last_edited_by_user_id, last_edited_by_name,
        last_edited_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'not_started', 'unverified', 'unapproved', 'unreleased', 1, ?, ?, ?, ?, ?, ?, ?)`,
      [
        reviewCode,
        params.studentContactId,
        params.parentContactId ?? null,
        params.caseId ?? null,
        nextCycleNumber,
        params.parentReviewId ?? null,
        reviewKind,
        params.linkedTaskId ?? null,
        params.linkedTaskKind ?? null,
        params.operatingMode ?? "guided",
        params.triggerSource ?? "manual",
        params.actorUserId ?? null,
        params.actorName,
        params.actorUserId ?? null,
        params.actorName,
        nowIso,
        nowIso,
        nowIso,
      ]
    );
    const id = Number(res?.lastInsertRowid ?? 0);
    const fetched = id > 0 ? await getRreReviewById(id) : null;
    if (!fetched) {
      throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Failed to persist new review cycle." });
    }
    created = fetched;
  }

  await appendRreAuditLog({
    reviewId: created.id,
    studentContactId: created.studentContactId,
    actorType: params.actorType,
    actorUserId: params.actorUserId,
    actorEmployeeId: params.actorEmployeeId,
    actorName: params.actorName,
    action: reviewKind === "supplemental" ? "supplemental_cycle_created" : "review_cycle_created",
    stageNumber: 1,
    summary: `Initialized ${reviewKind} review ${created.reviewCode} (cycle #${created.cycleNumber}, mode=${created.operatingMode}, trigger=${created.triggerSource})`,
    diff: { parentReviewId: created.parentReviewId, operatingMode: created.operatingMode },
  });

  return created;
}

/**
 * Optimistically updates mutable review state.
 * Enforces:
 *  - Read-only immutability once `lockedAt` / `releaseStatus === "finalized"` is set.
 *  - Optimistic concurrency (`expectedVersion` MUST match current `version`).
 *  - Strict prohibition against automated actors mutating `humanVerificationStatus` or `approvalStatus`.
 */
export async function updateRreReviewWithOptimisticLock(params: {
  reviewId: number;
  expectedVersion: number;
  actorType: RreActorType;
  actorUserId?: number | null;
  actorEmployeeId?: string | null;
  actorName: string;
  patch: {
    currentStep?: number;
    operatingMode?: RreOperatingMode;
    preparationStatus?: RrePreparationStatus;
    humanVerificationStatus?: RreHumanVerificationStatus;
    releaseStatus?: RreReleaseStatus;
    sourceSnapshotHash?: string | null;
    handoffNotes?: string | null;
  };
  auditSummary?: string;
}): Promise<RreReviewRecord> {
  const current = await getRreReviewById(params.reviewId);
  if (!current) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Records Review cycle not found." });
  }

  if (current.lockedAt || current.releaseStatus === "finalized") {
    throw new TRPCError({
      code: "CONFLICT",
      message: "Finalized review versions are read-only. Create a supplemental review cycle to record updates.",
    });
  }

  if (current.version !== params.expectedVersion) {
    throw new TRPCError({
      code: "CONFLICT",
      message: `Concurrent edit conflict: expected version ${params.expectedVersion}, found ${current.version}. Reload before saving.`,
    });
  }

  // HARD INVARIANT: Automated / worker actors can NEVER mutate human verification status
  if (
    params.actorType !== "human_advocate" &&
    params.patch.humanVerificationStatus !== undefined
  ) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Automated processes cannot record human verification status.",
    });
  }

  const nowIso = new Date().toISOString();
  const nextVersion = current.version + 1;
  const next: RreReviewRecord = {
    ...current,
    currentStep:
      params.patch.currentStep !== undefined
        ? Math.max(1, Math.min(9, params.patch.currentStep))
        : current.currentStep,
    operatingMode: params.patch.operatingMode ?? current.operatingMode,
    preparationStatus: params.patch.preparationStatus ?? current.preparationStatus,
    humanVerificationStatus:
      params.patch.humanVerificationStatus ?? current.humanVerificationStatus,
    releaseStatus: params.patch.releaseStatus ?? current.releaseStatus,
    sourceSnapshotHash:
      params.patch.sourceSnapshotHash !== undefined
        ? params.patch.sourceSnapshotHash
        : current.sourceSnapshotHash,
    handoffNotes:
      params.patch.handoffNotes !== undefined ? params.patch.handoffNotes : current.handoffNotes,
    version: nextVersion,
    lastEditedByUserId:
      params.actorType === "human_advocate" ? (params.actorUserId ?? current.lastEditedByUserId) : current.lastEditedByUserId,
    lastEditedByName:
      params.actorType === "human_advocate" ? params.actorName : current.lastEditedByName,
    lastEditedAt: nowIso,
    updatedAt: nowIso,
  };

  if (isVitestRuntime() && !(globalThis as any).__CF_ENV_DB__) {
    memReviews.set(next.id, next);
  } else {
    await ensureRreCoreTables();
    const res: any = await execRreSql(
      `UPDATE rre_reviews SET
        current_step = ?, operating_mode = ?, preparation_status = ?,
        human_verification_status = ?, release_status = ?, source_snapshot_hash = ?,
        handoff_notes = ?, version = ?, last_edited_by_user_id = ?, last_edited_by_name = ?,
        last_edited_at = ?, updated_at = ?
       WHERE id = ? AND version = ? AND locked_at IS NULL`,
      [
        next.currentStep,
        next.operatingMode,
        next.preparationStatus,
        next.humanVerificationStatus,
        next.releaseStatus,
        next.sourceSnapshotHash,
        next.handoffNotes,
        next.version,
        next.lastEditedByUserId,
        next.lastEditedByName,
        next.lastEditedAt,
        next.updatedAt,
        next.id,
        params.expectedVersion,
      ]
    );
    if (res?.changes === 0) {
      throw new TRPCError({
        code: "CONFLICT",
        message: "Concurrent update or finalized lock detected while saving review.",
      });
    }
  }

  await appendRreAuditLog({
    reviewId: next.id,
    studentContactId: next.studentContactId,
    actorType: params.actorType,
    actorUserId: params.actorUserId,
    actorEmployeeId: params.actorEmployeeId,
    actorName: params.actorName,
    action: "review_updated",
    stageNumber: next.currentStep,
    summary: params.auditSummary || `Updated review ${next.reviewCode} to version ${next.version}`,
    diff: params.patch,
  });

  return next;
}

/**
 * System / background job helper that updates ONLY `preparationStatus` on an unlocked review.
 * Hard invariant: can NEVER mutate `humanVerificationStatus`, `approvalStatus`, or `releaseStatus`.
 */
export async function updateRreReviewStatusFromSystem(
  reviewId: number,
  patch: { preparationStatus: RrePreparationStatus }
): Promise<RreReviewRecord | null> {
  const current = await getRreReviewById(reviewId);
  if (!current || current.lockedAt || current.releaseStatus === "finalized") {
    return current;
  }
  const nowIso = new Date().toISOString();
  if (isVitestRuntime() && !(globalThis as any).__CF_ENV_DB__) {
    const next: RreReviewRecord = {
      ...current,
      preparationStatus: patch.preparationStatus,
      updatedAt: nowIso,
    };
    memReviews.set(reviewId, next);
    return next;
  }
  await ensureRreCoreTables();
  await execRreSql(
    `UPDATE rre_reviews
     SET preparation_status = ?, updated_at = ?
     WHERE id = ? AND locked_at IS NULL`,
    [patch.preparationStatus, nowIso, reviewId]
  );
  return await getRreReviewById(reviewId);
}

/**
 * Human-Only Advocate Approval Gate (Station 08).
 * Strictly rejects non-human/automation actors and writes a cryptographic approval hash + audit log.
 */
export async function recordHumanReviewApproval(params: {
  reviewId: number;
  expectedVersion: number;
  actorType: RreActorType;
  actorUserId: number;
  actorEmployeeId?: string | null;
  actorName: string;
  checklistConfirmedCount: number;
  checklistRequiredCount: number;
  allowDocumentedLimitations?: boolean;
}): Promise<RreReviewRecord> {
  if (params.actorType !== "human_advocate" || !params.actorUserId || params.actorUserId <= 0) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Approval strictly requires an authenticated human advocate. Automated jobs cannot approve reviews.",
    });
  }

  if (params.checklistConfirmedCount < params.checklistRequiredCount) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: `All ${params.checklistRequiredCount} verification checklist items must be explicitly confirmed by a human advocate before approval.`,
    });
  }

  const openExceptions = (await listRreQaExceptions(params.reviewId)).filter(
    (e) => e.status === "open" && e.severity === "unsupported"
  );
  if (openExceptions.length > 0 && !params.allowDocumentedLimitations) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: `Cannot approve review while ${openExceptions.length} unsupported QA exception(s) remain open.`,
    });
  }

  const current = await getRreReviewById(params.reviewId);
  if (!current) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Review not found." });
  }
  if (current.lockedAt || current.releaseStatus === "finalized") {
    throw new TRPCError({ code: "CONFLICT", message: "Review is already finalized and read-only." });
  }
  if (current.version !== params.expectedVersion) {
    throw new TRPCError({ code: "CONFLICT", message: "Version mismatch during approval." });
  }

  const nowIso = new Date().toISOString();
  const snapshotHash = computeReviewSnapshotHash({
    reviewId: current.id,
    reviewCode: current.reviewCode,
    version: current.version,
    sourceSnapshotHash: current.sourceSnapshotHash,
    approvedByUserId: params.actorUserId,
    approvedAt: nowIso,
  });

  const next: RreReviewRecord = {
    ...current,
    humanVerificationStatus: "verified",
    approvalStatus: "approved",
    approvedByUserId: params.actorUserId,
    approvedByEmployeeId: params.actorEmployeeId ?? null,
    approvedByName: params.actorName,
    approvedAt: nowIso,
    approvalSnapshotHash: snapshotHash,
    version: current.version + 1,
    lastEditedByUserId: params.actorUserId,
    lastEditedByName: params.actorName,
    lastEditedAt: nowIso,
    updatedAt: nowIso,
  };

  if (isVitestRuntime() && !(globalThis as any).__CF_ENV_DB__) {
    memReviews.set(next.id, next);
  } else {
    await ensureRreCoreTables();
    const res: any = await execRreSql(
      `UPDATE rre_reviews SET
        human_verification_status = 'verified',
        approval_status = 'approved',
        approved_by_user_id = ?,
        approved_by_employee_id = ?,
        approved_by_name = ?,
        approved_at = ?,
        approval_snapshot_hash = ?,
        version = ?,
        last_edited_by_user_id = ?,
        last_edited_by_name = ?,
        last_edited_at = ?,
        updated_at = ?
       WHERE id = ? AND version = ? AND locked_at IS NULL`,
      [
        next.approvedByUserId,
        next.approvedByEmployeeId,
        next.approvedByName,
        next.approvedAt,
        next.approvalSnapshotHash,
        next.version,
        next.lastEditedByUserId,
        next.lastEditedByName,
        next.lastEditedAt,
        next.updatedAt,
        next.id,
        params.expectedVersion,
      ]
    );
    if (res?.changes === 0) {
      throw new TRPCError({ code: "CONFLICT", message: "Concurrent update during review approval." });
    }
  }

  await appendRreAuditLog({
    reviewId: next.id,
    studentContactId: next.studentContactId,
    actorType: "human_advocate",
    actorUserId: params.actorUserId,
    actorEmployeeId: params.actorEmployeeId,
    actorName: params.actorName,
    action: "human_review_approved",
    stageNumber: 8,
    summary: `Human advocate ${params.actorName} sealed & approved ${next.reviewCode}`,
    snapshotHash,
  });

  return next;
}

/**
 * Locks a review as Finalized (Read-Only) on Station 09.
 * Requires prior human approval and an authenticated human actor.
 */
export async function finalizeAndLockRreReview(params: {
  reviewId: number;
  expectedVersion: number;
  actorType: RreActorType;
  actorUserId: number;
  actorEmployeeId?: string | null;
  actorName: string;
}): Promise<RreReviewRecord> {
  if (params.actorType !== "human_advocate" || !params.actorUserId) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Only an authenticated human advocate can finalize and lock a Records Review.",
    });
  }
  const current = await getRreReviewById(params.reviewId);
  if (!current) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Review not found." });
  }
  if (current.lockedAt || current.releaseStatus === "finalized") {
    throw new TRPCError({ code: "CONFLICT", message: "Review is already finalized and locked read-only." });
  }
  if (current.approvalStatus !== "approved" || !current.approvedByUserId) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "Review must be approved by a human advocate on Station 08 before finalization.",
    });
  }
  if (current.version !== params.expectedVersion) {
    throw new TRPCError({ code: "CONFLICT", message: "Version mismatch during finalization." });
  }

  const nowIso = new Date().toISOString();
  const next: RreReviewRecord = {
    ...current,
    currentStep: 9,
    releaseStatus: "finalized",
    finalizedByUserId: params.actorUserId,
    finalizedByName: params.actorName,
    finalizedAt: nowIso,
    lockedAt: nowIso,
    version: current.version + 1,
    lastEditedByUserId: params.actorUserId,
    lastEditedByName: params.actorName,
    lastEditedAt: nowIso,
    updatedAt: nowIso,
  };

  if (isVitestRuntime() && !(globalThis as any).__CF_ENV_DB__) {
    memReviews.set(next.id, next);
  } else {
    await ensureRreCoreTables();
    const res: any = await execRreSql(
      `UPDATE rre_reviews SET
        current_step = 9,
        release_status = 'finalized',
        finalized_by_user_id = ?,
        finalized_by_name = ?,
        finalized_at = ?,
        locked_at = ?,
        version = ?,
        last_edited_by_user_id = ?,
        last_edited_by_name = ?,
        last_edited_at = ?,
        updated_at = ?
       WHERE id = ? AND version = ? AND locked_at IS NULL`,
      [
        next.finalizedByUserId,
        next.finalizedByName,
        next.finalizedAt,
        next.lockedAt,
        next.version,
        next.lastEditedByUserId,
        next.lastEditedByName,
        next.lastEditedAt,
        next.updatedAt,
        next.id,
        params.expectedVersion,
      ]
    );
    if (res?.changes === 0) {
      throw new TRPCError({ code: "CONFLICT", message: "Concurrent update during finalization." });
    }
  }

  await appendRreAuditLog({
    reviewId: next.id,
    studentContactId: next.studentContactId,
    actorType: "human_advocate",
    actorUserId: params.actorUserId,
    actorEmployeeId: params.actorEmployeeId,
    actorName: params.actorName,
    action: "review_finalized_and_locked",
    stageNumber: 9,
    summary: `Finalized & locked ${next.reviewCode} as read-only historical record`,
    snapshotHash: next.approvalSnapshotHash,
  });

  return next;
}

/** Records an explicit QA exception (missing docs, OCR failure, local worker unavailable, etc.). */
export async function recordRreQaException(params: {
  reviewId: number;
  findingId?: number | null;
  exceptionCode: string;
  ruleKey: string;
  severity: "unsupported" | "clarify";
  message: string;
}): Promise<RreQaExceptionRecord> {
  const nowIso = new Date().toISOString();
  if (isVitestRuntime() && !(globalThis as any).__CF_ENV_DB__) {
    const rec: RreQaExceptionRecord = {
      id: nextMemExceptionId++,
      reviewId: params.reviewId,
      findingId: params.findingId ?? null,
      exceptionCode: params.exceptionCode,
      ruleKey: params.ruleKey,
      severity: params.severity,
      status: "open",
      message: params.message,
      resolutionNote: null,
      resolvedByUserId: null,
      resolvedAt: null,
      createdAt: nowIso,
    };
    const arr = memExceptions.get(params.reviewId) || [];
    arr.push(rec);
    memExceptions.set(params.reviewId, arr);
    return rec;
  }

  await ensureRreCoreTables();
  const res: any = await execRreSql(
    `INSERT INTO rre_qa_exceptions (
      review_id, finding_id, exception_code, rule_key, severity, status, message, created_at
    ) VALUES (?, ?, ?, ?, ?, 'open', ?, ?)`,
    [
      params.reviewId,
      params.findingId ?? null,
      params.exceptionCode,
      params.ruleKey,
      params.severity,
      params.message,
      nowIso,
    ]
  );

  return {
    id: Number(res?.lastInsertRowid ?? 0),
    reviewId: params.reviewId,
    findingId: params.findingId ?? null,
    exceptionCode: params.exceptionCode,
    ruleKey: params.ruleKey,
    severity: params.severity,
    status: "open",
    message: params.message,
    resolutionNote: null,
    resolvedByUserId: null,
    resolvedAt: null,
    createdAt: nowIso,
  };
}

export async function listRreQaExceptions(reviewId: number): Promise<RreQaExceptionRecord[]> {
  if (isVitestRuntime() && !(globalThis as any).__CF_ENV_DB__) {
    return [...(memExceptions.get(reviewId) || [])];
  }
  await ensureRreCoreTables();
  const rows = await execRreSql(
    `SELECT * FROM rre_qa_exceptions WHERE review_id = ? ORDER BY id ASC`,
    [reviewId]
  );
  return rows.map((r) => ({
    id: Number(r.id),
    reviewId: Number(r.review_id),
    findingId: r.finding_id != null ? Number(r.finding_id) : null,
    exceptionCode: String(r.exception_code),
    ruleKey: String(r.rule_key),
    severity: r.severity === "unsupported" ? "unsupported" : "clarify",
    status: String(r.status || "open") as RreQaExceptionRecord["status"],
    message: String(r.message),
    resolutionNote: r.resolution_note ? String(r.resolution_note) : null,
    resolvedByUserId: r.resolved_by_user_id != null ? Number(r.resolved_by_user_id) : null,
    resolvedAt: r.resolved_at ? String(r.resolved_at) : null,
    createdAt: String(r.created_at),
  }));
}

function mapStageArtifactRow(r: any): RreStageArtifactRecord {
  return {
    id: Number(r.id),
    reviewId: Number(r.review_id),
    stageNumber: Number(r.stage_number),
    stageKey: String(r.stage_key),
    aiPreparedJson: r.ai_prepared_json != null ? String(r.ai_prepared_json) : null,
    workingJson: String(r.working_json || "{}"),
    preparationStatus: (r.preparation_status || "not_started") as RrePreparationStatus,
    aiProvider: r.ai_provider != null ? String(r.ai_provider) : null,
    aiModel: r.ai_model != null ? String(r.ai_model) : null,
    aiPreparedAt: r.ai_prepared_at != null ? String(r.ai_prepared_at) : null,
    humanVerifiedCount: Number(r.human_verified_count || 0),
    totalItemsCount: Number(r.total_items_count || 0),
    humanConfirmedByUserId:
      r.human_confirmed_by_user_id != null ? Number(r.human_confirmed_by_user_id) : null,
    humanConfirmedAt: r.human_confirmed_at != null ? String(r.human_confirmed_at) : null,
    version: Number(r.version || 1),
    updatedAt: String(r.updated_at),
  };
}

/** Retrieves a single stage artifact for a review cycle. */
export async function getRreStageArtifact(
  reviewId: number,
  stageNumber: number
): Promise<RreStageArtifactRecord | null> {
  if (isVitestRuntime() && !(globalThis as any).__CF_ENV_DB__) {
    return memArtifacts.get(`${reviewId}:${stageNumber}`) ?? null;
  }
  await ensureRreCoreTables();
  const rows = await execRreSql(
    `SELECT * FROM rre_stage_artifacts WHERE review_id = ? AND stage_number = ? LIMIT 1`,
    [reviewId, stageNumber]
  );
  return rows[0] ? mapStageArtifactRow(rows[0]) : null;
}

/** Lists all stage artifacts for a review cycle ordered by stage number. */
export async function listRreStageArtifacts(
  reviewId: number
): Promise<RreStageArtifactRecord[]> {
  if (isVitestRuntime() && !(globalThis as any).__CF_ENV_DB__) {
    return Array.from(memArtifacts.values())
      .filter((a) => a.reviewId === reviewId)
      .sort((a, b) => a.stageNumber - b.stageNumber);
  }
  await ensureRreCoreTables();
  const rows = await execRreSql(
    `SELECT * FROM rre_stage_artifacts WHERE review_id = ? ORDER BY stage_number ASC`,
    [reviewId]
  );
  return rows.map(mapStageArtifactRow);
}

/** Saves an AI-prepared stage artifact without clobbering human-confirmed working edits. */
export async function upsertRreStageArtifact(params: {
  reviewId: number;
  stageNumber: number;
  stageKey: string;
  actorType: RreActorType;
  aiPreparedPayload?: unknown;
  workingPayload?: unknown;
  preparationStatus?: RrePreparationStatus;
  aiProvider?: string | null;
  aiModel?: string | null;
  humanConfirmedByUserId?: number | null;
}): Promise<RreStageArtifactRecord> {
  const review = await getRreReviewById(params.reviewId);
  if (!review) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Review not found." });
  }
  if (review.lockedAt || review.releaseStatus === "finalized") {
    throw new TRPCError({
      code: "CONFLICT",
      message: "Cannot modify stage artifacts of a finalized read-only review.",
    });
  }
  if (params.actorType !== "human_advocate" && params.humanConfirmedByUserId) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Automated processes cannot record human confirmation on stage artifacts.",
    });
  }

  const nowIso = new Date().toISOString();
  const key = `${params.reviewId}:${params.stageNumber}`;
  const existing = await getRreStageArtifact(params.reviewId, params.stageNumber);

  const isHumanConfirmed = Boolean(existing?.humanConfirmedAt);
  const nextAiJson =
    params.aiPreparedPayload !== undefined
      ? JSON.stringify(params.aiPreparedPayload)
      : existing?.aiPreparedJson ?? null;

  // Never overwrite human-confirmed workingJson when an automated actor writes aiPreparedPayload
  const nextWorkingJson =
    params.workingPayload !== undefined
      ? params.actorType !== "human_advocate" && isHumanConfirmed
        ? existing!.workingJson
        : JSON.stringify(params.workingPayload)
      : existing?.workingJson ?? (nextAiJson ?? "{}");

  const next: RreStageArtifactRecord = {
    id: existing?.id ?? nextMemArtifactId++,
    reviewId: params.reviewId,
    stageNumber: params.stageNumber,
    stageKey: params.stageKey,
    aiPreparedJson: nextAiJson,
    workingJson: nextWorkingJson,
    preparationStatus: params.preparationStatus ?? existing?.preparationStatus ?? "prepared",
    aiProvider: params.aiProvider ?? existing?.aiProvider ?? null,
    aiModel: params.aiModel ?? existing?.aiModel ?? null,
    aiPreparedAt: params.aiPreparedPayload !== undefined ? nowIso : existing?.aiPreparedAt ?? null,
    humanVerifiedCount: existing?.humanVerifiedCount ?? 0,
    totalItemsCount: existing?.totalItemsCount ?? 0,
    humanConfirmedByUserId:
      params.humanConfirmedByUserId ?? existing?.humanConfirmedByUserId ?? null,
    humanConfirmedAt:
      params.humanConfirmedByUserId ? nowIso : existing?.humanConfirmedAt ?? null,
    version: (existing?.version ?? 0) + 1,
    updatedAt: nowIso,
  };

  if (isVitestRuntime() && !(globalThis as any).__CF_ENV_DB__) {
    memArtifacts.set(key, next);
    return next;
  }

  await ensureRreCoreTables();
  await execRreSql(
    `INSERT INTO rre_stage_artifacts (
      review_id, stage_number, stage_key, ai_prepared_json, working_json,
      preparation_status, ai_provider, ai_model, ai_prepared_at,
      human_verified_count, total_items_count, human_confirmed_by_user_id,
      human_confirmed_at, version, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
    ON CONFLICT(review_id, stage_number) DO UPDATE SET
      stage_key = excluded.stage_key,
      ai_prepared_json = COALESCE(excluded.ai_prepared_json, rre_stage_artifacts.ai_prepared_json),
      working_json = CASE
        WHEN ? != 'human_advocate' AND rre_stage_artifacts.human_confirmed_at IS NOT NULL
        THEN rre_stage_artifacts.working_json
        ELSE excluded.working_json
      END,
      preparation_status = excluded.preparation_status,
      ai_provider = COALESCE(excluded.ai_provider, rre_stage_artifacts.ai_provider),
      ai_model = COALESCE(excluded.ai_model, rre_stage_artifacts.ai_model),
      ai_prepared_at = COALESCE(excluded.ai_prepared_at, rre_stage_artifacts.ai_prepared_at),
      human_confirmed_by_user_id = COALESCE(excluded.human_confirmed_by_user_id, rre_stage_artifacts.human_confirmed_by_user_id),
      human_confirmed_at = COALESCE(excluded.human_confirmed_at, rre_stage_artifacts.human_confirmed_at),
      version = rre_stage_artifacts.version + 1,
      updated_at = excluded.updated_at`,
    [
      next.reviewId,
      next.stageNumber,
      next.stageKey,
      next.aiPreparedJson,
      next.workingJson,
      next.preparationStatus,
      next.aiProvider,
      next.aiModel,
      next.aiPreparedAt,
      next.humanVerifiedCount,
      next.totalItemsCount,
      next.humanConfirmedByUserId,
      next.humanConfirmedAt,
      next.updatedAt,
      params.actorType,
    ]
  );

  return next;
}
