import { queryCloudflareD1, getLocalDbClient } from "../_core/d1Client";

export type RecordsReviewSessionStatus = "not_started" | "in_progress" | "completed";

export interface RecordsReviewSession {
  id: number;
  studentContactId: number;
  linkedTaskId: number | null;
  linkedTaskKind: string | null;
  currentStep: number;
  status: string;
  startedByUserId: number | null;
  startedByName: string | null;
  lastEditedByUserId: number | null;
  lastEditedByName: string | null;
  lastEditedAt: Date | null;
  completedByUserId: number | null;
  completedByName: string | null;
  completedAt: Date | null;
  handoffNotes: string | null;
  stepDataJson: string | null;
  contributorHistoryJson: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ContributorHistoryEntry {
  userId: number | null;
  userName: string;
  step: number;
  status: RecordsReviewSessionStatus;
  at: string;
}

const CREATE_TABLE_DDL = `
  CREATE TABLE IF NOT EXISTS records_review_sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_contact_id INTEGER NOT NULL,
    linked_task_id INTEGER,
    linked_task_kind TEXT,
    current_step INTEGER DEFAULT 1 NOT NULL,
    status TEXT DEFAULT 'not_started' NOT NULL,
    started_by_user_id INTEGER,
    started_by_name TEXT,
    last_edited_by_user_id INTEGER,
    last_edited_by_name TEXT,
    last_edited_at TIMESTAMP,
    completed_by_user_id INTEGER,
    completed_by_name TEXT,
    completed_at TIMESTAMP,
    handoff_notes TEXT,
    step_data_json TEXT,
    contributor_history_json TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL
  )
`;

const inMemorySessions = new Map<number, RecordsReviewSession>();
let nextMemId = 1;
let d1TableEnsured = false;

/** Clears in-memory session cache for isolated Vitest runs. */
export function clearInMemoryRecordsReviewSessionsForTest(): void {
  inMemorySessions.clear();
  nextMemId = 1;
}

/** Clamps any sub-page number into the valid 1..10 range. */
export function clampRecordsReviewStep(step: number | null | undefined): number {
  const n = Number(step);
  if (!Number.isFinite(n)) return 1;
  return Math.max(1, Math.min(10, Math.trunc(n)));
}

function isVitestRuntime(): boolean {
  return process.env.NODE_ENV === "test" || Boolean(process.env.VITEST);
}

function toNullableNumber(val: unknown): number | null {
  if (val === null || val === undefined || val === "") return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function toNullableDate(val: unknown): Date | null {
  if (!val) return null;
  if (val instanceof Date) return val;
  const d = new Date(String(val));
  return Number.isNaN(d.getTime()) ? null : d;
}

function normalizeStatus(raw: unknown): RecordsReviewSessionStatus {
  const s = String(raw || "not_started").toLowerCase();
  if (s === "completed") return "completed";
  if (s === "in_progress") return "in_progress";
  return "not_started";
}

function formatSessionRow(row: Record<string, unknown>): RecordsReviewSession {
  return {
    id: Number(row.id ?? 0),
    studentContactId: Number(row.studentContactId ?? row.student_contact_id),
    linkedTaskId: toNullableNumber(row.linkedTaskId ?? row.linked_task_id),
    linkedTaskKind: (row.linkedTaskKind ?? row.linked_task_kind ?? null) as string | null,
    currentStep: clampRecordsReviewStep((row.currentStep ?? row.current_step ?? 1) as number),
    status: normalizeStatus(row.status),
    startedByUserId: toNullableNumber(row.startedByUserId ?? row.started_by_user_id),
    startedByName: (row.startedByName ?? row.started_by_name ?? null) as string | null,
    lastEditedByUserId: toNullableNumber(row.lastEditedByUserId ?? row.last_edited_by_user_id),
    lastEditedByName: (row.lastEditedByName ?? row.last_edited_by_name ?? null) as string | null,
    lastEditedAt: toNullableDate(row.lastEditedAt ?? row.last_edited_at),
    completedByUserId: toNullableNumber(row.completedByUserId ?? row.completed_by_user_id),
    completedByName: (row.completedByName ?? row.completed_by_name ?? null) as string | null,
    completedAt: toNullableDate(row.completedAt ?? row.completed_at),
    handoffNotes: (row.handoffNotes ?? row.handoff_notes ?? null) as string | null,
    stepDataJson: (row.stepDataJson ?? row.step_data_json ?? "{}") as string | null,
    contributorHistoryJson: (row.contributorHistoryJson ??
      row.contributor_history_json ??
      "[]") as string | null,
    createdAt: toNullableDate(row.createdAt ?? row.created_at) ?? new Date(),
    updatedAt: toNullableDate(row.updatedAt ?? row.updated_at) ?? new Date(),
  };
}

async function ensureTable(): Promise<void> {
  if (isVitestRuntime()) return;

  try {
    const cfDb = (globalThis as Record<string, any>).__CF_ENV_DB__;
    if (cfDb) {
      await cfDb.prepare(CREATE_TABLE_DDL).run();
    }
  } catch {}

  if (!d1TableEnsured) {
    try {
      await queryCloudflareD1(CREATE_TABLE_DDL, []);
      d1TableEnsured = true;
    } catch {}
  }

  try {
    const local = getLocalDbClient();
    await local.execute(CREATE_TABLE_DDL);
  } catch {}
}

async function shadowSyncLocal(session: RecordsReviewSession): Promise<void> {
  try {
    const local = getLocalDbClient();
    await ensureTable();
    await local.execute({
      sql: `
        INSERT INTO records_review_sessions (
          id, student_contact_id, linked_task_id, linked_task_kind, current_step, status,
          started_by_user_id, started_by_name, last_edited_by_user_id, last_edited_by_name,
          last_edited_at, completed_by_user_id, completed_by_name, completed_at,
          handoff_notes, step_data_json, contributor_history_json, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          linked_task_id = excluded.linked_task_id,
          linked_task_kind = excluded.linked_task_kind,
          current_step = excluded.current_step,
          status = excluded.status,
          last_edited_by_user_id = excluded.last_edited_by_user_id,
          last_edited_by_name = excluded.last_edited_by_name,
          last_edited_at = excluded.last_edited_at,
          completed_by_user_id = excluded.completed_by_user_id,
          completed_by_name = excluded.completed_by_name,
          completed_at = excluded.completed_at,
          handoff_notes = excluded.handoff_notes,
          step_data_json = excluded.step_data_json,
          contributor_history_json = excluded.contributor_history_json,
          updated_at = excluded.updated_at
      `,
      args: [
        session.id,
        session.studentContactId,
        session.linkedTaskId,
        session.linkedTaskKind,
        session.currentStep,
        session.status,
        session.startedByUserId,
        session.startedByName,
        session.lastEditedByUserId,
        session.lastEditedByName,
        session.lastEditedAt ? session.lastEditedAt.toISOString() : null,
        session.completedByUserId,
        session.completedByName,
        session.completedAt ? session.completedAt.toISOString() : null,
        session.handoffNotes,
        session.stepDataJson,
        session.contributorHistoryJson,
        session.createdAt.toISOString(),
        session.updatedAt.toISOString(),
      ],
    });
  } catch {}
}

function appendContributorHistory(
  existingJson: string | null | undefined,
  entry: ContributorHistoryEntry
): string {
  let list: ContributorHistoryEntry[] = [];
  if (existingJson) {
    try {
      const parsed = JSON.parse(existingJson);
      if (Array.isArray(parsed)) list = parsed;
    } catch {}
  }
  const last = list[list.length - 1];
  if (
    last &&
    last.userName === entry.userName &&
    last.step === entry.step &&
    last.status === entry.status
  ) {
    list[list.length - 1] = entry;
  } else {
    list.push(entry);
  }
  return JSON.stringify(list.slice(-50));
}

function mergeStepDataJson(
  existingJson: string | null | undefined,
  patch: Record<string, unknown> | undefined
): string {
  let base: Record<string, unknown> = {};
  if (existingJson) {
    try {
      const parsed = JSON.parse(existingJson);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        base = parsed as Record<string, unknown>;
      }
    } catch {}
  }
  if (!patch) return JSON.stringify(base);
  return JSON.stringify({ ...base, ...patch });
}

/** Retrieves the active Records Review Engine session for a student without creating one. */
export async function getRecordsReviewSessionByStudentId(
  studentContactId: number
): Promise<RecordsReviewSession | null> {
  if (!isVitestRuntime()) {
    await ensureTable();
    const cfDb = (globalThis as Record<string, any>).__CF_ENV_DB__;
    if (cfDb) {
      try {
        const row = await cfDb
          .prepare("SELECT * FROM records_review_sessions WHERE student_contact_id = ? ORDER BY id DESC LIMIT 1")
          .bind(studentContactId)
          .first();
        if (row) {
          const formatted = formatSessionRow(row as Record<string, unknown>);
          inMemorySessions.set(studentContactId, formatted);
          return formatted;
        }
      } catch {}
    }

    try {
      const rows = await queryCloudflareD1(
        "SELECT * FROM records_review_sessions WHERE student_contact_id = ? ORDER BY id DESC LIMIT 1",
        [studentContactId]
      );
      if (rows && rows.length > 0) {
        const formatted = formatSessionRow(rows[0] as Record<string, unknown>);
        inMemorySessions.set(studentContactId, formatted);
        await shadowSyncLocal(formatted);
        return formatted;
      }
    } catch {}

    try {
      const local = getLocalDbClient();
      const res = await local.execute({
        sql: "SELECT * FROM records_review_sessions WHERE student_contact_id = ? ORDER BY id DESC LIMIT 1",
        args: [studentContactId],
      });
      if (res.rows && res.rows.length > 0) {
        const formatted = formatSessionRow(res.rows[0] as Record<string, unknown>);
        inMemorySessions.set(studentContactId, formatted);
        return formatted;
      }
    } catch {}
  }

  return inMemorySessions.get(studentContactId) ?? null;
}

/** Lists recent Records Review Engine sessions across all students. */
export async function listRecordsReviewSessions(): Promise<RecordsReviewSession[]> {
  if (!isVitestRuntime()) {
    await ensureTable();
    const cfDb = (globalThis as Record<string, any>).__CF_ENV_DB__;
    if (cfDb) {
      try {
        const { results } = await cfDb
          .prepare("SELECT * FROM records_review_sessions ORDER BY updated_at DESC, id DESC LIMIT 100")
          .all();
        if (Array.isArray(results)) {
          return results.map((r) => formatSessionRow(r as Record<string, unknown>));
        }
      } catch {}
    }

    try {
      const rows = await queryCloudflareD1(
        "SELECT * FROM records_review_sessions ORDER BY updated_at DESC, id DESC LIMIT 100",
        []
      );
      if (Array.isArray(rows) && rows.length > 0) {
        return rows.map((r) => formatSessionRow(r as Record<string, unknown>));
      }
    } catch {}

    try {
      const local = getLocalDbClient();
      const res = await local.execute({
        sql: "SELECT * FROM records_review_sessions ORDER BY updated_at DESC, id DESC LIMIT 100",
        args: [],
      });
      if (res.rows && res.rows.length > 0) {
        return res.rows.map((r) => formatSessionRow(r as Record<string, unknown>));
      }
    } catch {}
  }

  return Array.from(inMemorySessions.values()).sort(
    (a, b) => b.updatedAt.getTime() - a.updatedAt.getTime()
  );
}

/** Gets an existing session for the student or creates a new one at Screen 1. */
export async function getOrCreateRecordsReviewSession(params: {
  studentContactId: number;
  actorUserId?: number | null;
  actorName?: string | null;
  linkedTaskId?: number | null;
  linkedTaskKind?: string | null;
}): Promise<RecordsReviewSession> {
  const existing = await getRecordsReviewSessionByStudentId(params.studentContactId);
  if (existing) {
    // Attach task link if launched from a task and not yet linked, preserving step/work
    if (
      params.linkedTaskId &&
      (!existing.linkedTaskId || existing.linkedTaskId !== params.linkedTaskId)
    ) {
      return await persistSessionUpdate(existing, {
        linkedTaskId: params.linkedTaskId,
        linkedTaskKind: params.linkedTaskKind ?? existing.linkedTaskKind,
      });
    }
    return existing;
  }

  const now = new Date();
  const actorName = params.actorName?.trim() || "Advocate";
  const initialHistory = JSON.stringify([
    {
      userId: params.actorUserId ?? null,
      userName: actorName,
      step: 1,
      status: "not_started",
      at: now.toISOString(),
    } satisfies ContributorHistoryEntry,
  ]);

  if (!isVitestRuntime()) {
    await ensureTable();
    const insertSql = `
      INSERT INTO records_review_sessions (
        student_contact_id, linked_task_id, linked_task_kind, current_step, status,
        started_by_user_id, started_by_name, last_edited_by_user_id, last_edited_by_name,
        last_edited_at, step_data_json, contributor_history_json, created_at, updated_at
      ) VALUES (?, ?, ?, 1, 'not_started', ?, ?, ?, ?, ?, '{}', ?, ?, ?)
    `;
    const args = [
      params.studentContactId,
      params.linkedTaskId ?? null,
      params.linkedTaskKind ?? null,
      params.actorUserId ?? null,
      actorName,
      params.actorUserId ?? null,
      actorName,
      now.toISOString(),
      initialHistory,
      now.toISOString(),
      now.toISOString(),
    ];

    const cfDb = (globalThis as Record<string, any>).__CF_ENV_DB__;
    if (cfDb) {
      try {
        await cfDb.prepare(insertSql).bind(...args).run();
        const created = await getRecordsReviewSessionByStudentId(params.studentContactId);
        if (created) return created;
      } catch {}
    }

    try {
      await queryCloudflareD1(insertSql, args);
      const created = await getRecordsReviewSessionByStudentId(params.studentContactId);
      if (created) return created;
    } catch {}

    try {
      const local = getLocalDbClient();
      await local.execute({ sql: insertSql, args });
      const created = await getRecordsReviewSessionByStudentId(params.studentContactId);
      if (created) return created;
    } catch {}
  }

  const memSession: RecordsReviewSession = {
    id: nextMemId++,
    studentContactId: params.studentContactId,
    linkedTaskId: params.linkedTaskId ?? null,
    linkedTaskKind: params.linkedTaskKind ?? null,
    currentStep: 1,
    status: "not_started",
    startedByUserId: params.actorUserId ?? null,
    startedByName: actorName,
    lastEditedByUserId: params.actorUserId ?? null,
    lastEditedByName: actorName,
    lastEditedAt: now,
    completedByUserId: null,
    completedByName: null,
    completedAt: null,
    handoffNotes: null,
    stepDataJson: "{}",
    contributorHistoryJson: initialHistory,
    createdAt: now,
    updatedAt: now,
  };
  inMemorySessions.set(params.studentContactId, memSession);
  return memSession;
}

async function persistSessionUpdate(
  base: RecordsReviewSession,
  updates: Partial<RecordsReviewSession>
): Promise<RecordsReviewSession> {
  const now = new Date();
  const next: RecordsReviewSession = {
    ...base,
    ...updates,
    updatedAt: now,
  };

  inMemorySessions.set(next.studentContactId, next);

  if (!isVitestRuntime()) {
    await ensureTable();
    const sql = `
      UPDATE records_review_sessions SET
        linked_task_id = ?,
        linked_task_kind = ?,
        current_step = ?,
        status = ?,
        last_edited_by_user_id = ?,
        last_edited_by_name = ?,
        last_edited_at = ?,
        completed_by_user_id = ?,
        completed_by_name = ?,
        completed_at = ?,
        handoff_notes = ?,
        step_data_json = ?,
        contributor_history_json = ?,
        updated_at = ?
      WHERE id = ?
    `;
    const args = [
      next.linkedTaskId,
      next.linkedTaskKind,
      next.currentStep,
      next.status,
      next.lastEditedByUserId,
      next.lastEditedByName,
      next.lastEditedAt ? next.lastEditedAt.toISOString() : null,
      next.completedByUserId,
      next.completedByName,
      next.completedAt ? next.completedAt.toISOString() : null,
      next.handoffNotes,
      next.stepDataJson,
      next.contributorHistoryJson,
      next.updatedAt.toISOString(),
      next.id,
    ];

    const cfDb = (globalThis as Record<string, any>).__CF_ENV_DB__;
    if (cfDb) {
      try {
        await cfDb.prepare(sql).bind(...args).run();
      } catch {}
    }

    try {
      await queryCloudflareD1(sql, args);
    } catch {}

    try {
      const local = getLocalDbClient();
      await local.execute({ sql, args });
    } catch {}
  }

  return next;
}

/** Saves current step, progress payload, or completion status and records advocate attribution. */
export async function saveRecordsReviewSessionProgress(params: {
  studentContactId: number;
  actorUserId?: number | null;
  actorName?: string | null;
  currentStep?: number;
  status?: RecordsReviewSessionStatus;
  linkedTaskId?: number | null;
  linkedTaskKind?: string | null;
  handoffNotes?: string | null;
  stepDataPatch?: Record<string, unknown>;
}): Promise<RecordsReviewSession> {
  const existing = await getOrCreateRecordsReviewSession({
    studentContactId: params.studentContactId,
    actorUserId: params.actorUserId,
    actorName: params.actorName,
    linkedTaskId: params.linkedTaskId,
    linkedTaskKind: params.linkedTaskKind,
  });

  const now = new Date();
  const actorName = params.actorName?.trim() || "Advocate";
  const nextStep =
    params.currentStep !== undefined
      ? clampRecordsReviewStep(params.currentStep)
      : existing.currentStep;

  let nextStatus: RecordsReviewSessionStatus =
    params.status ?? normalizeStatus(existing.status);
  if (!params.status && nextStatus === "not_started" && (nextStep > 1 || params.stepDataPatch)) {
    nextStatus = "in_progress";
  }

  const nextStepData = mergeStepDataJson(existing.stepDataJson, params.stepDataPatch);
  const nextHistory = appendContributorHistory(existing.contributorHistoryJson, {
    userId: params.actorUserId ?? null,
    userName: actorName,
    step: nextStep,
    status: nextStatus,
    at: now.toISOString(),
  });

  const completedByUserId =
    nextStatus === "completed" ? (params.actorUserId ?? null) : null;
  const completedByName = nextStatus === "completed" ? actorName : null;
  const completedAt = nextStatus === "completed" ? now : null;

  return await persistSessionUpdate(existing, {
    linkedTaskId: params.linkedTaskId ?? existing.linkedTaskId,
    linkedTaskKind: params.linkedTaskKind ?? existing.linkedTaskKind,
    currentStep: nextStep,
    status: nextStatus,
    lastEditedByUserId: params.actorUserId ?? null,
    lastEditedByName: actorName,
    lastEditedAt: now,
    completedByUserId,
    completedByName,
    completedAt,
    handoffNotes:
      params.handoffNotes !== undefined ? params.handoffNotes : existing.handoffNotes,
    stepDataJson: nextStepData,
    contributorHistoryJson: nextHistory,
  });
}

export interface StudentReviewCallLogRow {
  id: number;
  direction: string;
  summary: string | null;
  transcript: string | null;
  voicemailTranscript: string | null;
  smsBody: string | null;
  fromNumber: string | null;
  toNumber: string | null;
  durationSeconds: number | null;
  createdAt: string | null;
}

/**
 * Safely lists phone/SMS call log entries associated with a student or parent contact
 * for Step 03 Parent Concerns Source Viewer. Never throws if table is absent in local/test DB.
 */
export async function listStudentCallLogsForReview(
  studentContactId: number,
  parentContactId?: number | null
): Promise<StudentReviewCallLogRow[]> {
  if (isVitestRuntime()) return [];

  const ids = Array.from(
    new Set([studentContactId, parentContactId].filter((n): n is number => Number.isFinite(Number(n)) && Number(n) > 0))
  );
  if (ids.length === 0) return [];

  const placeholders = ids.map(() => "?").join(", ");
  const sql = `
    SELECT id, direction, summary, transcript, voicemailTranscript, smsBody,
           fromNumber, toNumber, durationSeconds, createdAt
    FROM callLogs
    WHERE studentId IN (${placeholders}) OR contactId IN (${placeholders})
    ORDER BY createdAt DESC
    LIMIT 15
  `;
  const args = [...ids, ...ids];

  const mapRows = (rows: unknown[]): StudentReviewCallLogRow[] =>
    rows.map((raw) => {
      const r = (raw || {}) as Record<string, unknown>;
      return {
        id: Number(r.id ?? 0),
        direction: String(r.direction || "inbound"),
        summary: r.summary ? String(r.summary) : null,
        transcript: r.transcript ? String(r.transcript) : null,
        voicemailTranscript: r.voicemailTranscript ? String(r.voicemailTranscript) : null,
        smsBody: r.smsBody ? String(r.smsBody) : null,
        fromNumber: r.fromNumber ? String(r.fromNumber) : null,
        toNumber: r.toNumber ? String(r.toNumber) : null,
        durationSeconds: toNullableNumber(r.durationSeconds),
        createdAt: r.createdAt ? String(r.createdAt) : null,
      };
    });

  const cfDb = (globalThis as Record<string, any>).__CF_ENV_DB__;
  if (cfDb) {
    try {
      const { results } = await cfDb.prepare(sql).bind(...args).all();
      if (Array.isArray(results)) return mapRows(results);
    } catch {}
  }

  try {
    const rows = await queryCloudflareD1(sql, args);
    if (Array.isArray(rows) && rows.length > 0) return mapRows(rows);
  } catch {}

  try {
    const local = getLocalDbClient();
    const res = await local.execute({ sql, args });
    if (Array.isArray(res.rows)) return mapRows(res.rows);
  } catch {}

  return [];
}
