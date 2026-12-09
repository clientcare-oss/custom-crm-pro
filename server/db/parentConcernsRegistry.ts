/**
 * Persistent Living Parent Concerns Registry
 *
 * Central living registry connecting:
 *   - Records Review Engine (Station 03)
 *   - Blueprint Call Preparation
 *   - Parent Concerns Statements
 *   - Meeting Runner (PG-043)
 *   - Case Compass
 *
 * Core Invariants:
 *  1. Deduplicates related concerns across Discovery Calls, Emails, Advocate Notes,
 *     Transcripts, Previous Meetings, and Reports WITHOUT losing any original source.
 *  2. Supports: active, in_progress, awaiting_implementation, resolved, archived.
 *  3. NEVER automatically marks a concern resolved merely because it was discussed;
 *     only an authenticated human advocate may transition a concern to `resolved`.
 */
import { TRPCError } from "@trpc/server";
import { queryCloudflareD1, getLocalDbClient } from "../_core/d1Client";
import { getContactById } from "./contacts";
import { getWorkspaceByStudentId } from "./meetingWorkspace";
import { listEmailsAndThreads } from "../services/gmailCommunicationHub";
import type { RreActorType } from "./rreReviews";

export type LivingConcernStatus =
  | "active"
  | "in_progress"
  | "awaiting_implementation"
  | "resolved"
  | "archived";

export type LivingConcernPriority = "High" | "Medium" | "Low";

export type LivingConcernSourceKind =
  | "discovery_call"
  | "email"
  | "phone_call"
  | "advocate_note"
  | "transcript"
  | "previous_meeting"
  | "intake_form"
  | "evaluation_report"
  | "iep_document"
  | "manual";

export interface ParentConcernSourceRecord {
  id: number;
  concernId: number;
  studentContactId: number;
  sourceKind: LivingConcernSourceKind;
  sourceRefId: string;
  sourceLabel: string;
  sourceDate: string;
  excerpt: string;
  fileId: number | null;
  pageNumber: number | null;
  createdAt: string;
}

export interface LivingParentConcernRecord {
  id: number;
  concernCode: string;
  studentContactId: number;
  parentContactId: number | null;
  title: string;
  subtitle: string;
  normalizedKey: string;
  category: string;
  priority: LivingConcernPriority;
  status: LivingConcernStatus;
  firstRaisedAt: string;
  lastDiscussedAt: string;
  advocateNotes: string;
  highlightKeywords: string[];
  verifiedByUserId: number | null;
  verifiedAt: string | null;
  resolvedByUserId: number | null;
  resolvedAt: string | null;
  mergedIntoConcernId: number | null;
  createdAt: string;
  updatedAt: string;
  sources: ParentConcernSourceRecord[];
}

const REGISTRY_DDL = [
  `CREATE TABLE IF NOT EXISTS rre_parent_concerns (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    concern_code TEXT NOT NULL,
    student_contact_id INTEGER NOT NULL,
    parent_contact_id INTEGER,
    title TEXT NOT NULL,
    subtitle TEXT NOT NULL DEFAULT '',
    normalized_key TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'general',
    priority TEXT NOT NULL DEFAULT 'Medium',
    status TEXT NOT NULL DEFAULT 'active',
    first_raised_at TEXT NOT NULL,
    last_discussed_at TEXT NOT NULL,
    advocate_notes TEXT NOT NULL DEFAULT '',
    highlight_keywords_json TEXT NOT NULL DEFAULT '[]',
    verified_by_user_id INTEGER,
    verified_at TEXT,
    resolved_by_user_id INTEGER,
    resolved_at TEXT,
    merged_into_concern_id INTEGER,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS uq_rre_parent_concerns_student_code ON rre_parent_concerns (student_contact_id, concern_code)`,
  `CREATE INDEX IF NOT EXISTS idx_rre_parent_concerns_student_status ON rre_parent_concerns (student_contact_id, status)`,
  `CREATE TABLE IF NOT EXISTS rre_parent_concern_sources (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    concern_id INTEGER NOT NULL,
    student_contact_id INTEGER NOT NULL,
    source_kind TEXT NOT NULL,
    source_ref_id TEXT NOT NULL,
    source_label TEXT NOT NULL,
    source_date TEXT NOT NULL,
    excerpt TEXT NOT NULL DEFAULT '',
    file_id INTEGER,
    page_number INTEGER,
    created_at TEXT NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS uq_rre_parent_concern_sources_dedup ON rre_parent_concern_sources (concern_id, source_kind, source_ref_id)`,
  `CREATE INDEX IF NOT EXISTS idx_rre_parent_concern_sources_student ON rre_parent_concern_sources (student_contact_id, concern_id)`,
];

let tablesEnsured = false;
const memConcerns = new Map<number, LivingParentConcernRecord>();
const memSources = new Map<number, ParentConcernSourceRecord>();
let nextMemConcernId = 1;
let nextMemSourceId = 1;

function isVitestRuntime(): boolean {
  return process.env.NODE_ENV === "test" || Boolean(process.env.VITEST);
}

function useMemoryStore(): boolean {
  return isVitestRuntime() && !(globalThis as any).__CF_ENV_DB__;
}

export function resetParentConcernsRegistryForTests(): void {
  tablesEnsured = false;
  memConcerns.clear();
  memSources.clear();
  nextMemConcernId = 1;
  nextMemSourceId = 1;
}

async function execSql(sql: string, params: unknown[] = []): Promise<any[]> {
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

async function execWrite(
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
  const rows = await queryCloudflareD1(sql, params);
  return { changes: Array.isArray(rows) ? rows.length : 1 };
}

export async function ensureParentConcernsTables(): Promise<void> {
  if (tablesEnsured || useMemoryStore()) {
    tablesEnsured = true;
    return;
  }
  for (const ddl of REGISTRY_DDL) {
    await execSql(ddl);
  }
  tablesEnsured = true;
}

const STOP_WORDS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "have", "has", "been",
  "are", "was", "were", "not", "but", "into", "about", "during", "after",
  "before", "student", "child", "school", "parent", "concern", "concerns", "issue", "issues",
]);

export function normalizeConcernTokens(text: string): string[] {
  return String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
}

export function buildConcernNormalizedKey(title: string, category?: string): string {
  const tokens = Array.from(new Set(normalizeConcernTokens(title))).sort();
  if (tokens.length === 0) {
    return `${category || "general"}:${String(title || "concern").toLowerCase().trim().slice(0, 40)}`;
  }
  return tokens.slice(0, 6).join("_");
}

export function inferConcernCategory(text: string): string {
  const s = text.toLowerCase();
  if (/\b(sit\s+beside|sitting\s+beside|prompt|prompting|adult\s+help|start(?:ing)?|task\s+initiation|first\s+cue|keep\s+going|independent|aide\s+walks?\s+away|once\s+(?:he|she|they)\s+starts?)\b/.test(s)) return "independence";
  if (/\b(read|reading|dyslexia|phonics|decoding|fluency|comprehension|orton)\b/.test(s)) return "reading";
  if (/\b(writ|writing|written|dysgraphia|spelling|handwriting|essay|composition)\b/.test(s)) return "writing";
  if (/\b(math|calculation|computation|numeracy|algebra|dyscalculia)\b/.test(s)) return "math";
  if (/\b(speech|language|pragmatic|articulation|slp|expressive|receptive)\b/.test(s)) return "speech";
  if (/\b(sensory|ot|occupational|fine motor|noise|headphones|overwhelm|meltdown)\b/.test(s)) return "sensory";
  if (/\b(behavior|bip|fba|elopement|discipline|suspension|aggression|defiance)\b/.test(s)) return "behavior";
  if (/\b(anxiety|emotional|depression|social|peer|self-esteem|bullying|counseling|regulation)\b/.test(s)) return "social_emotional";
  if (/\b(lre|placement|inclusion|self-contained|general ed|co-taught)\b/.test(s)) return "placement";
  if (/\b(minutes|service|speech therapy|pull-out|implementation|missed|paraprofessional|aide)\b/.test(s)) return "services";
  if (/\b(pwn|timeline|draft iep|notice|parent participation|procedural|consent|evaluation request)\b/.test(s)) return "compliance";
  return "general";
}

function tokenJaccardSimilarity(a: string[], b: string[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const setA = new Set(a);
  const setB = new Set(b);
  let intersect = 0;
  for (const t of Array.from(setA)) {
    if (setB.has(t)) intersect++;
  }
  const union = new Set([...Array.from(setA), ...Array.from(setB)]).size;
  return union === 0 ? 0 : intersect / union;
}

function mapSourceRow(r: any): ParentConcernSourceRecord {
  return {
    id: Number(r.id),
    concernId: Number(r.concern_id),
    studentContactId: Number(r.student_contact_id),
    sourceKind: String(r.source_kind) as LivingConcernSourceKind,
    sourceRefId: String(r.source_ref_id),
    sourceLabel: String(r.source_label),
    sourceDate: String(r.source_date),
    excerpt: String(r.excerpt || ""),
    fileId: r.file_id != null ? Number(r.file_id) : null,
    pageNumber: r.page_number != null ? Number(r.page_number) : null,
    createdAt: String(r.created_at),
  };
}

function mapConcernRow(
  r: any,
  sources: ParentConcernSourceRecord[]
): LivingParentConcernRecord {
  let keywords: string[] = [];
  try {
    const parsed = JSON.parse(String(r.highlight_keywords_json || "[]"));
    if (Array.isArray(parsed)) keywords = parsed.map(String);
  } catch {}
  const rawStatus = String(r.status || "active");
  const normalizedStatus: LivingConcernStatus =
    rawStatus === "in_progress" ||
    rawStatus === "awaiting_implementation" ||
    rawStatus === "resolved" ||
    rawStatus === "archived"
      ? rawStatus
      : "active";

  return {
    id: Number(r.id),
    concernCode: String(r.concern_code),
    studentContactId: Number(r.student_contact_id),
    parentContactId:
      r.parent_contact_id != null ? Number(r.parent_contact_id) : null,
    title: String(r.title),
    subtitle: String(r.subtitle || ""),
    normalizedKey: String(r.normalized_key || ""),
    category: String(r.category || "general"),
    priority:
      r.priority === "High" || r.priority === "Low" ? r.priority : "Medium",
    status: normalizedStatus,
    firstRaisedAt: String(r.first_raised_at),
    lastDiscussedAt: String(r.last_discussed_at),
    advocateNotes: String(r.advocate_notes || ""),
    highlightKeywords: keywords,
    verifiedByUserId:
      r.verified_by_user_id != null ? Number(r.verified_by_user_id) : null,
    verifiedAt: r.verified_at ? String(r.verified_at) : null,
    resolvedByUserId:
      r.resolved_by_user_id != null ? Number(r.resolved_by_user_id) : null,
    resolvedAt: r.resolved_at ? String(r.resolved_at) : null,
    mergedIntoConcernId:
      r.merged_into_concern_id != null ? Number(r.merged_into_concern_id) : null,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
    sources,
  };
}

/** Lists all living Parent Concerns for a student, hydrated with original sources. */
export async function listParentConcernsForStudent(
  studentContactId: number,
  options?: { includeMerged?: boolean }
): Promise<LivingParentConcernRecord[]> {
  if (useMemoryStore()) {
    const list = Array.from(memConcerns.values())
      .filter(
        (c) =>
          c.studentContactId === studentContactId &&
          (options?.includeMerged || c.mergedIntoConcernId === null)
      )
      .sort((a, b) => a.id - b.id);
    return list.map((c) => ({
      ...c,
      highlightKeywords: [...c.highlightKeywords],
      sources: Array.from(memSources.values())
        .filter((s) => s.concernId === c.id)
        .sort((a, b) => a.id - b.id)
        .map((s) => ({ ...s })),
    }));
  }

  await ensureParentConcernsTables();
  const whereMerged = options?.includeMerged
    ? ""
    : " AND merged_into_concern_id IS NULL";
  const rows = await execSql(
    `SELECT * FROM rre_parent_concerns
     WHERE student_contact_id = ?${whereMerged}
     ORDER BY id ASC`,
    [studentContactId]
  );
  const sourceRows = await execSql(
    `SELECT * FROM rre_parent_concern_sources
     WHERE student_contact_id = ?
     ORDER BY id ASC`,
    [studentContactId]
  );
  const byConcern = new Map<number, ParentConcernSourceRecord[]>();
  for (const sr of sourceRows) {
    const mapped = mapSourceRow(sr);
    const arr = byConcern.get(mapped.concernId) || [];
    arr.push(mapped);
    byConcern.set(mapped.concernId, arr);
  }
  return rows.map((r) => mapConcernRow(r, byConcern.get(Number(r.id)) || []));
}

export interface UpsertParentConcernInput {
  studentContactId: number;
  parentContactId?: number | null;
  title: string;
  subtitle?: string;
  category?: string;
  priority?: LivingConcernPriority;
  status?: LivingConcernStatus;
  raisedAt?: string;
  advocateNotes?: string;
  highlightKeywords?: string[];
  actorType?: RreActorType;
  actorUserId?: number | null;
  source?: {
    sourceKind: LivingConcernSourceKind;
    sourceRefId: string;
    sourceLabel: string;
    sourceDate: string;
    excerpt?: string;
    fileId?: number | null;
    pageNumber?: number | null;
  };
}

/**
 * Adds a concern or deduplicates it against an existing living concern for the student,
 * ALWAYS preserving all original sources and NEVER auto-resolving a concern.
 */
export async function upsertOrDeduplicateParentConcern(
  input: UpsertParentConcernInput
): Promise<{ concern: LivingParentConcernRecord; deduplicated: boolean }> {
  const cleanTitle = String(input.title || "").trim();
  if (!cleanTitle) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "Concern title is required." });
  }

  // Hard invariant: automation can never create or auto-mark a concern resolved
  if (
    input.status === "resolved" &&
    input.actorType &&
    input.actorType !== "human_advocate"
  ) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Automated processes cannot mark a parent concern resolved.",
    });
  }

  const nowIso = new Date().toISOString();
  const raisedIso = input.raisedAt || input.source?.sourceDate || nowIso;
  const category = input.category || inferConcernCategory(`${cleanTitle} ${input.subtitle || ""}`);
  const normalizedKey = buildConcernNormalizedKey(cleanTitle, category);
  const incomingTokens = normalizeConcernTokens(`${cleanTitle} ${input.subtitle || ""}`);
  const existing = await listParentConcernsForStudent(input.studentContactId, {
    includeMerged: false,
  });

  // Check for duplicate against non-archived concerns
  let matched: LivingParentConcernRecord | null = null;
  for (const c of existing) {
    if (c.status === "archived") continue;
    if (c.normalizedKey === normalizedKey) {
      matched = c;
      break;
    }
    const existingTokens = normalizeConcernTokens(`${c.title} ${c.subtitle}`);
    const sim = tokenJaccardSimilarity(incomingTokens, existingTokens);
    if (sim >= 0.52 || (c.category === category && category !== "general" && sim >= 0.35)) {
      matched = c;
      break;
    }
  }

  if (matched) {
    // Attach new source without overwriting or losing prior sources, and NEVER auto-resolve
    const earliestRaised =
      raisedIso < matched.firstRaisedAt ? raisedIso : matched.firstRaisedAt;
    const latestDiscussed =
      raisedIso > matched.lastDiscussedAt ? raisedIso : matched.lastDiscussedAt;
    const nextPriority: LivingConcernPriority =
      matched.priority === "High" || input.priority === "High"
        ? "High"
        : matched.priority === "Medium" || input.priority === "Medium"
        ? "Medium"
        : "Low";
    const mergedKeywords = Array.from(
      new Set([
        ...matched.highlightKeywords,
        ...(input.highlightKeywords || incomingTokens.slice(0, 6)),
      ])
    ).slice(0, 12);

    if (useMemoryStore()) {
      const target = memConcerns.get(matched.id)!;
      target.firstRaisedAt = earliestRaised;
      target.lastDiscussedAt = latestDiscussed;
      target.priority = nextPriority;
      target.highlightKeywords = mergedKeywords;
      target.updatedAt = nowIso;

      if (input.source) {
        const alreadyHasSource = Array.from(memSources.values()).some(
          (s) =>
            s.concernId === matched!.id &&
            s.sourceKind === input.source!.sourceKind &&
            s.sourceRefId === input.source!.sourceRefId
        );
        if (!alreadyHasSource) {
          const sid = nextMemSourceId++;
          memSources.set(sid, {
            id: sid,
            concernId: matched.id,
            studentContactId: input.studentContactId,
            sourceKind: input.source.sourceKind,
            sourceRefId: input.source.sourceRefId,
            sourceLabel: input.source.sourceLabel,
            sourceDate: input.source.sourceDate || raisedIso,
            excerpt: input.source.excerpt || "",
            fileId: input.source.fileId ?? null,
            pageNumber: input.source.pageNumber ?? null,
            createdAt: nowIso,
          });
        }
      }
    } else {
      await ensureParentConcernsTables();
      await execWrite(
        `UPDATE rre_parent_concerns
         SET first_raised_at = ?, last_discussed_at = ?, priority = ?,
             highlight_keywords_json = ?, updated_at = ?
         WHERE id = ?`,
        [
          earliestRaised,
          latestDiscussed,
          nextPriority,
          JSON.stringify(mergedKeywords),
          nowIso,
          matched.id,
        ]
      );
      if (input.source) {
        await execWrite(
          `INSERT OR IGNORE INTO rre_parent_concern_sources (
            concern_id, student_contact_id, source_kind, source_ref_id,
            source_label, source_date, excerpt, file_id, page_number, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            matched.id,
            input.studentContactId,
            input.source.sourceKind,
            input.source.sourceRefId,
            input.source.sourceLabel,
            input.source.sourceDate || raisedIso,
            input.source.excerpt || "",
            input.source.fileId ?? null,
            input.source.pageNumber ?? null,
            nowIso,
          ]
        );
      }
    }

    const refreshed = (await listParentConcernsForStudent(input.studentContactId)).find(
      (c) => c.id === matched!.id
    )!;
    return { concern: refreshed, deduplicated: true };
  }

  // Create new living concern with permanent sequential PC-XX code for this student
  const allForCode = await listParentConcernsForStudent(input.studentContactId, {
    includeMerged: true,
  });
  const nextNum = allForCode.length + 1;
  const concernCode = `PC-${String(nextNum).padStart(2, "0")}`;
  const keywords =
    input.highlightKeywords && input.highlightKeywords.length > 0
      ? input.highlightKeywords
      : incomingTokens.slice(0, 6);
  const initialStatus: LivingConcernStatus =
    input.status && input.status !== "resolved" ? input.status : "active";

  let newConcernId: number;
  if (useMemoryStore()) {
    newConcernId = nextMemConcernId++;
    memConcerns.set(newConcernId, {
      id: newConcernId,
      concernCode,
      studentContactId: input.studentContactId,
      parentContactId: input.parentContactId ?? null,
      title: cleanTitle,
      subtitle: String(input.subtitle || "").trim(),
      normalizedKey,
      category,
      priority: input.priority || "Medium",
      status: initialStatus,
      firstRaisedAt: raisedIso,
      lastDiscussedAt: raisedIso,
      advocateNotes: String(input.advocateNotes || "").trim(),
      highlightKeywords: keywords,
      verifiedByUserId:
        input.actorType === "human_advocate" ? (input.actorUserId ?? null) : null,
      verifiedAt: input.actorType === "human_advocate" ? nowIso : null,
      resolvedByUserId: null,
      resolvedAt: null,
      mergedIntoConcernId: null,
      createdAt: nowIso,
      updatedAt: nowIso,
      sources: [],
    });

    if (input.source) {
      const sid = nextMemSourceId++;
      memSources.set(sid, {
        id: sid,
        concernId: newConcernId,
        studentContactId: input.studentContactId,
        sourceKind: input.source.sourceKind,
        sourceRefId: input.source.sourceRefId,
        sourceLabel: input.source.sourceLabel,
        sourceDate: input.source.sourceDate || raisedIso,
        excerpt: input.source.excerpt || "",
        fileId: input.source.fileId ?? null,
        pageNumber: input.source.pageNumber ?? null,
        createdAt: nowIso,
      });
    }
  } else {
    await ensureParentConcernsTables();
    const res = await execWrite(
      `INSERT INTO rre_parent_concerns (
        concern_code, student_contact_id, parent_contact_id, title, subtitle,
        normalized_key, category, priority, status, first_raised_at, last_discussed_at,
        advocate_notes, highlight_keywords_json, verified_by_user_id, verified_at,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        concernCode,
        input.studentContactId,
        input.parentContactId ?? null,
        cleanTitle,
        String(input.subtitle || "").trim(),
        normalizedKey,
        category,
        input.priority || "Medium",
        initialStatus,
        raisedIso,
        raisedIso,
        String(input.advocateNotes || "").trim(),
        JSON.stringify(keywords),
        input.actorType === "human_advocate" ? (input.actorUserId ?? null) : null,
        input.actorType === "human_advocate" ? nowIso : null,
        nowIso,
        nowIso,
      ]
    );
    newConcernId = res.lastRowId || 0;
    if (!newConcernId) {
      const found = await execSql(
        `SELECT id FROM rre_parent_concerns WHERE student_contact_id = ? AND concern_code = ? LIMIT 1`,
        [input.studentContactId, concernCode]
      );
      newConcernId = Number(found[0]?.id);
    }

    if (input.source) {
      await execWrite(
        `INSERT OR IGNORE INTO rre_parent_concern_sources (
          concern_id, student_contact_id, source_kind, source_ref_id,
          source_label, source_date, excerpt, file_id, page_number, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          newConcernId,
          input.studentContactId,
          input.source.sourceKind,
          input.source.sourceRefId,
          input.source.sourceLabel,
          input.source.sourceDate || raisedIso,
          input.source.excerpt || "",
          input.source.fileId ?? null,
          input.source.pageNumber ?? null,
          nowIso,
        ]
      );
    }
  }

  const created = (await listParentConcernsForStudent(input.studentContactId)).find(
    (c) => c.id === newConcernId
  )!;
  return { concern: created, deduplicated: false };
}

/**
 * Updates a living concern (title, subtitle, priority, status, notes, verification).
 * Hard invariant: automated processes can NEVER mark a concern `resolved`.
 */
export async function updateParentConcern(params: {
  concernId: number;
  studentContactId: number;
  actorType: RreActorType;
  actorUserId?: number | null;
  patch: {
    title?: string;
    subtitle?: string;
    priority?: LivingConcernPriority;
    status?: LivingConcernStatus;
    advocateNotes?: string;
    lastDiscussedAt?: string;
    verified?: boolean;
  };
}): Promise<LivingParentConcernRecord> {
  if (
    params.patch.status === "resolved" &&
    (params.actorType !== "human_advocate" || !params.actorUserId)
  ) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message:
        "Parent concerns can never be automatically marked resolved merely because they were discussed. An authorized human advocate must verify resolution.",
    });
  }

  const existing = (await listParentConcernsForStudent(params.studentContactId)).find(
    (c) => c.id === params.concernId
  );
  if (!existing) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: `Parent concern #${params.concernId} not found for student #${params.studentContactId}.`,
    });
  }

  const nowIso = new Date().toISOString();
  const nextTitle = params.patch.title?.trim() || existing.title;
  const nextSubtitle =
    params.patch.subtitle !== undefined ? params.patch.subtitle : existing.subtitle;
  const nextPriority = params.patch.priority ?? existing.priority;
  const nextStatus = params.patch.status ?? existing.status;
  const nextNotes =
    params.patch.advocateNotes !== undefined
      ? params.patch.advocateNotes
      : existing.advocateNotes;
  const nextLastDiscussed = params.patch.lastDiscussedAt ?? existing.lastDiscussedAt;
  const nextVerifiedBy =
    params.patch.verified && params.actorType === "human_advocate"
      ? (params.actorUserId ?? existing.verifiedByUserId)
      : existing.verifiedByUserId;
  const nextVerifiedAt =
    params.patch.verified && params.actorType === "human_advocate"
      ? nowIso
      : existing.verifiedAt;
  const nextResolvedBy =
    nextStatus === "resolved" ? (params.actorUserId ?? existing.resolvedByUserId) : null;
  const nextResolvedAt = nextStatus === "resolved" ? nowIso : null;

  if (useMemoryStore()) {
    const rec = memConcerns.get(existing.id)!;
    rec.title = nextTitle;
    rec.subtitle = nextSubtitle;
    rec.normalizedKey = buildConcernNormalizedKey(nextTitle, rec.category);
    rec.priority = nextPriority;
    rec.status = nextStatus;
    rec.advocateNotes = nextNotes;
    rec.lastDiscussedAt = nextLastDiscussed;
    rec.verifiedByUserId = nextVerifiedBy;
    rec.verifiedAt = nextVerifiedAt;
    rec.resolvedByUserId = nextResolvedBy;
    rec.resolvedAt = nextResolvedAt;
    rec.updatedAt = nowIso;
  } else {
    await ensureParentConcernsTables();
    await execWrite(
      `UPDATE rre_parent_concerns
       SET title = ?, subtitle = ?, normalized_key = ?, priority = ?, status = ?,
           advocate_notes = ?, last_discussed_at = ?,
           verified_by_user_id = ?, verified_at = ?,
           resolved_by_user_id = ?, resolved_at = ?, updated_at = ?
       WHERE id = ? AND student_contact_id = ?`,
      [
        nextTitle,
        nextSubtitle,
        buildConcernNormalizedKey(nextTitle, existing.category),
        nextPriority,
        nextStatus,
        nextNotes,
        nextLastDiscussed,
        nextVerifiedBy,
        nextVerifiedAt,
        nextResolvedBy,
        nextResolvedAt,
        nowIso,
        existing.id,
        params.studentContactId,
      ]
    );
  }

  return (await listParentConcernsForStudent(params.studentContactId)).find(
    (c) => c.id === existing.id
  )!;
}

/**
 * Combines duplicate concerns into a primary concern while preserving 100% of original sources.
 */
export async function combineParentConcerns(params: {
  studentContactId: number;
  primaryConcernId: number;
  duplicateConcernIds: number[];
  actorUserId: number;
}): Promise<LivingParentConcernRecord> {
  const all = await listParentConcernsForStudent(params.studentContactId);
  const primary = all.find((c) => c.id === params.primaryConcernId);
  if (!primary) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Primary concern not found." });
  }
  const dupIds = params.duplicateConcernIds.filter((id) => id !== primary.id);
  const dups = all.filter((c) => dupIds.includes(c.id));
  if (dups.length === 0) {
    return primary;
  }

  const nowIso = new Date().toISOString();
  let earliestRaised = primary.firstRaisedAt;
  let latestDiscussed = primary.lastDiscussedAt;
  let combinedNotes = primary.advocateNotes;

  for (const dup of dups) {
    if (dup.firstRaisedAt < earliestRaised) earliestRaised = dup.firstRaisedAt;
    if (dup.lastDiscussedAt > latestDiscussed) latestDiscussed = dup.lastDiscussedAt;
    if (dup.advocateNotes.trim()) {
      combinedNotes = combinedNotes
        ? `${combinedNotes}\n[Merged ${dup.concernCode}]: ${dup.advocateNotes.trim()}`
        : `[Merged ${dup.concernCode}]: ${dup.advocateNotes.trim()}`;
    }
  }

  if (useMemoryStore()) {
    const pRec = memConcerns.get(primary.id)!;
    pRec.firstRaisedAt = earliestRaised;
    pRec.lastDiscussedAt = latestDiscussed;
    pRec.advocateNotes = combinedNotes;
    pRec.verifiedByUserId = params.actorUserId;
    pRec.verifiedAt = nowIso;
    pRec.updatedAt = nowIso;

    for (const dup of dups) {
      for (const src of Array.from(memSources.values())) {
        if (src.concernId === dup.id) {
          const alreadyExists = Array.from(memSources.values()).some(
            (s) =>
              s.concernId === primary.id &&
              s.sourceKind === src.sourceKind &&
              s.sourceRefId === src.sourceRefId
          );
          if (!alreadyExists) {
            src.concernId = primary.id;
          }
        }
      }
      const dRec = memConcerns.get(dup.id)!;
      dRec.mergedIntoConcernId = primary.id;
      dRec.status = "archived";
      dRec.updatedAt = nowIso;
    }
  } else {
    await ensureParentConcernsTables();
    for (const dup of dups) {
      // Re-attach every source from dup onto primary (INSERT OR IGNORE handles exact duplicate refs)
      for (const src of dup.sources) {
        await execWrite(
          `INSERT OR IGNORE INTO rre_parent_concern_sources (
            concern_id, student_contact_id, source_kind, source_ref_id,
            source_label, source_date, excerpt, file_id, page_number, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            primary.id,
            params.studentContactId,
            src.sourceKind,
            src.sourceRefId,
            src.sourceLabel,
            src.sourceDate,
            src.excerpt,
            src.fileId,
            src.pageNumber,
            src.createdAt,
          ]
        );
      }
      await execWrite(
        `UPDATE rre_parent_concerns
         SET merged_into_concern_id = ?, status = 'archived', updated_at = ?
         WHERE id = ? AND student_contact_id = ?`,
        [primary.id, nowIso, dup.id, params.studentContactId]
      );
    }
    await execWrite(
      `UPDATE rre_parent_concerns
       SET first_raised_at = ?, last_discussed_at = ?, advocate_notes = ?,
           verified_by_user_id = ?, verified_at = ?, updated_at = ?
       WHERE id = ? AND student_contact_id = ?`,
      [
        earliestRaised,
        latestDiscussed,
        combinedNotes,
        params.actorUserId,
        nowIso,
        nowIso,
        primary.id,
        params.studentContactId,
      ]
    );
  }

  return (await listParentConcernsForStudent(params.studentContactId)).find(
    (c) => c.id === primary.id
  )!;
}

/** Splits multi-concern text blobs (challenges, call notes, emails) into discrete concise concern clauses. */
function extractCandidateConcernClauses(rawText: string): string[] {
  const clean = String(rawText || "").replace(/\r\n/g, "\n").trim();
  if (!clean) return [];
  const rawParts = clean
    .split(/(?:\n+|•|;|\d+\.\s+)/)
    .map((s) => s.replace(/^[-*]\s*/, "").trim())
    .filter((s) => s.length >= 10);

  const unique: string[] = [];
  for (const part of rawParts) {
    const truncated = part.length > 160 ? `${part.slice(0, 157)}...` : part;
    if (!unique.some((u) => u.toLowerCase() === truncated.toLowerCase())) {
      unique.push(truncated);
    }
    if (unique.length >= 8) break;
  }
  return unique;
}

function summarizeConcernTitle(clause: string): { title: string; subtitle: string } {
  // Strip transcript speaker prefixes (e.g., "Nadia Mercer: ", "Parent: ", "Mother: ", "Advocate: ")
  const stripped = clause
    .trim()
    .replace(/^(?:Parent|Mother|Father|Guardian|Advocate|Caller|[A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,2})\s*:\s*/i, "")
    .trim();
  const trimmed = stripped || clause.trim();
  const cat = inferConcernCategory(trimmed);
  const colonIdx = trimmed.indexOf(":");
  if (colonIdx > 3 && colonIdx < 56) {
    const candidatePrefix = trimmed.slice(0, colonIdx).trim();
    // Avoid mistaking a person's name or short non-topic prefix for a concern title
    const looksLikeTopic = /\b(read|writ|math|speech|sensory|ot|at|goal|service|accomm|eval|progress|behavior|iep|pwn|support|plan|placement|assistive)\b/i.test(
      candidatePrefix
    );
    if (looksLikeTopic) {
      return {
        title: candidatePrefix,
        subtitle: trimmed.slice(colonIdx + 1).trim(),
      };
    }
  }
  const titleByCat: Record<string, string> = {
    independence: "Independent Work & Adult Prompting",
    reading: "Reading Fluency & Comprehension Growth",
    writing: "Written Expression Support & Goals",
    math: "Mathematics Instruction & Progress",
    speech: "Speech & Language Services",
    sensory: "Sensory Regulation & Classroom Supports",
    behavior: "Behavioral Support & Intervention Plan",
    social_emotional: "Emotional Regulation & Peer Support",
    placement: "Least Restrictive Environment (LRE) Placement",
    services: "IEP Service Delivery & Minutes",
    compliance: "Procedural Safeguards & Parent Participation",
  };
  if (/ot\s+sensory|occupational\s+therapy|sensory\s+eval/i.test(trimmed)) {
    return { title: "Occupational Therapy & Sensory Evaluation Needed", subtitle: trimmed };
  }
  if (/speech[- ]?to[- ]?text|text[- ]?to[- ]?speech|assistive\s+tech|\bat\s+trial/i.test(trimmed)) {
    return { title: "Assistive Technology Access & Evaluation", subtitle: trimmed };
  }
  if (/speech[- ]?language|speech\s+therapy/i.test(trimmed) && /\b(cut|reduc|decreas|30\s*min|1x)\b/i.test(trimmed)) {
    return { title: "Speech & Language Service Reduction", subtitle: trimmed };
  }
  if (titleByCat[cat]) {
    return {
      title: titleByCat[cat],
      subtitle: trimmed,
    };
  }
  const capitalized = trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
  if (capitalized.length <= 54) {
    return { title: capitalized, subtitle: trimmed };
  }
  return {
    title: `${capitalized.slice(0, 48).trim()}...`,
    subtitle: trimmed,
  };
}

export interface ExternalConcernSignal {
  sourceKind: LivingConcernSourceKind;
  sourceRefId: string;
  sourceLabel: string;
  sourceDate: string;
  text: string;
  priority?: LivingConcernPriority;
  fileId?: number | null;
  pageNumber?: number | null;
  speaker?: string;
  attributionKind?: "direct_quote" | "parent_written" | "transcript_excerpt" | "advocate_summary";
  timestampRef?: string | null;
}

/**
 * Aggregates Parent Concerns from all CRM channels (Student Profile challenges/notes,
 * Discovery Calls, Emails, Call Logs/Transcripts, Advocate Notes, Previous Meetings,
 * plus any caller-supplied extra signals) into the persistent living registry.
 */
export async function aggregateParentConcernsFromCrmSources(
  studentContactId: number,
  extraSignals: ExternalConcernSignal[] = []
): Promise<{
  concerns: LivingParentConcernRecord[];
  addedCount: number;
  deduplicatedCount: number;
  sourcesScanned: number;
}> {
  const signals: ExternalConcernSignal[] = [...extraSignals];
  const student = await getContactById(studentContactId);
  const parentContactId = student?.parentContactId ?? null;
  const parent = parentContactId ? await getContactById(parentContactId) : null;
  const nowIso = new Date().toISOString();

  // 1. Student CRM Challenges & Notes
  if (student?.challenges?.trim()) {
    signals.push({
      sourceKind: "intake_form",
      sourceRefId: `contact-challenges-${studentContactId}`,
      sourceLabel: "Student Intake Challenges",
      sourceDate: nowIso,
      text: student.challenges,
      priority: "High",
    });
  }
  if (student?.notes?.trim()) {
    signals.push({
      sourceKind: "advocate_note",
      sourceRefId: `contact-notes-${studentContactId}`,
      sourceLabel: "Advocate Student Notes",
      sourceDate: nowIso,
      text: student.notes,
      priority: "Medium",
    });
  }

  // 2. Prior Meeting Workspace parent concerns
  try {
    const ws = await getWorkspaceByStudentId(studentContactId);
    if (ws?.parentIntelConcerns) {
      const parsed = JSON.parse(ws.parentIntelConcerns);
      if (Array.isArray(parsed)) {
        for (let i = 0; i < parsed.length; i++) {
          const item = parsed[i];
          const text =
            typeof item === "string"
              ? item
              : [item?.title, item?.summary || item?.detail || item?.text]
                  .filter(Boolean)
                  .join(": ");
          if (text.trim()) {
            signals.push({
              sourceKind: "previous_meeting",
              sourceRefId: `meeting-ws-${ws.id}-concern-${i}`,
              sourceLabel: ws.title || "Previous IEP Meeting Workspace",
              sourceDate: ws.meetingDate || nowIso,
              text,
              priority: "High",
            });
          }
        }
      }
    }
  } catch {}

  // 3. Discovery Calls, Project Notes & Call Logs (strictly isolated to THIS student — zero sibling bleed!)
  if (!useMemoryStore()) {
    try {
      const dcRows = parentContactId
        ? await execSql(
            `SELECT id, theirStoryNotes, questionNotes, additionalNotes, callScriptNotes, completedAt, updatedAt
             FROM discoveryCalls
             WHERE studentContactId = ? OR (studentContactId IS NULL AND contactId = ?)
             ORDER BY updatedAt DESC LIMIT 5`,
            [studentContactId, parentContactId]
          )
        : await execSql(
            `SELECT id, theirStoryNotes, questionNotes, additionalNotes, callScriptNotes, completedAt, updatedAt
             FROM discoveryCalls
             WHERE studentContactId = ? OR contactId = ?
             ORDER BY updatedAt DESC LIMIT 5`,
            [studentContactId, studentContactId]
          );
      for (const row of dcRows) {
        const combined = [
          row.theirStoryNotes,
          row.questionNotes,
          row.additionalNotes,
          row.callScriptNotes,
        ]
          .filter((v) => v && String(v).trim().length > 0)
          .join("\n");
        if (combined.length >= 12) {
          signals.push({
            sourceKind: "discovery_call",
            sourceRefId: `discovery-call-${row.id}`,
            sourceLabel: "Discovery Call Notes",
            sourceDate: String(row.completedAt || row.updatedAt || nowIso),
            text: combined.slice(0, 1400),
            priority: "High",
          });
        }
      }
    } catch {}

    try {
      const noteRows = await execSql(
        `SELECT pn.id, pn.title, pn.content, pn.createdAt
         FROM projectNotes pn
         INNER JOIN projects p ON p.id = pn.projectId
         WHERE p.clientId = ?
         ORDER BY pn.createdAt DESC LIMIT 10`,
        [studentContactId]
      );
      for (const row of noteRows) {
        if (row.content && String(row.content).trim().length >= 12) {
          signals.push({
            sourceKind: "advocate_note",
            sourceRefId: `project-note-${row.id}`,
            sourceLabel: String(row.title || "Advocate Case Note"),
            sourceDate: String(row.createdAt || nowIso),
            text: String(row.content).slice(0, 800),
          });
        }
      }
    } catch {}

    try {
      const callRows = parentContactId
        ? await execSql(
            `SELECT id, summary, transcript, createdAt
             FROM callLogs
             WHERE studentId = ? OR (studentId IS NULL AND contactId = ?)
             ORDER BY createdAt DESC LIMIT 8`,
            [studentContactId, parentContactId]
          )
        : await execSql(
            `SELECT id, summary, transcript, createdAt
             FROM callLogs
             WHERE studentId = ? OR contactId = ?
             ORDER BY createdAt DESC LIMIT 8`,
            [studentContactId, studentContactId]
          );
      for (const row of callRows) {
        const txt = String(row.transcript || row.summary || "").trim();
        if (txt.length >= 15) {
          signals.push({
            sourceKind: row.transcript ? "transcript" : "phone_call",
            sourceRefId: `call-log-${row.id}`,
            sourceLabel: row.transcript ? "Parent Call Transcript" : "Parent Call Summary",
            sourceDate: String(row.createdAt || nowIso),
            text: txt.slice(0, 800),
          });
        }
      }
    } catch {}

    // 4. Emails linked to parent or student
    const lookupEmail = parent?.email || student?.email || "";
    if (lookupEmail) {
      try {
        const mail = await listEmailsAndThreads({
          studentContactId,
          parentContactId,
          searchQuery: lookupEmail,
          limit: 10,
        });
        const items = Array.isArray((mail as any)?.messages)
          ? (mail as any).messages
          : Array.isArray((mail as any)?.emails)
          ? (mail as any).emails
          : [];
        for (const msg of items.slice(0, 8)) {
          const body = String(msg.snippet || msg.bodyText || msg.subject || "").trim();
          if (body.length >= 15) {
            signals.push({
              sourceKind: "email",
              sourceRefId: `email-${msg.id || msg.messageId}`,
              sourceLabel: `Email: ${String(msg.subject || "Parent Correspondence").slice(0, 60)}`,
              sourceDate: String(msg.date || msg.receivedAt || nowIso),
              text: body.slice(0, 600),
            });
          }
        }
      } catch {}
    }
  }

  let addedCount = 0;
  let deduplicatedCount = 0;

  for (const sig of signals) {
    const clauses = extractCandidateConcernClauses(sig.text);
    for (let idx = 0; idx < clauses.length; idx++) {
      const clause = clauses[idx];
      const { title, subtitle } = summarizeConcernTitle(clause);
      const res = await upsertOrDeduplicateParentConcern({
        studentContactId,
        parentContactId,
        title,
        subtitle,
        priority: sig.priority || "Medium",
        raisedAt: sig.sourceDate,
        actorType: "background_automation",
        source: {
          sourceKind: sig.sourceKind,
          sourceRefId: `${sig.sourceRefId}#${idx}`,
          sourceLabel: sig.sourceLabel,
          sourceDate: sig.sourceDate,
          excerpt: clause,
          fileId: sig.fileId ?? null,
          pageNumber: sig.pageNumber ?? null,
        },
      });
      if (res.deduplicated) deduplicatedCount++;
      else addedCount++;
    }
  }

  const concerns = await listParentConcernsForStudent(studentContactId);
  return {
    concerns,
    addedCount,
    deduplicatedCount,
    sourcesScanned: signals.length,
  };
}

/** Converts living registry records (optionally hydrated with 4-part ConcernThreads) into the Station 03 `Step3ConcernsState` UI contract. */
export function formatLivingConcernsForStation3(
  concerns: LivingParentConcernRecord[],
  threadsByConcernId?: Map<number, any>
) {
  return {
    concerns: concerns.map((c) => {
      const t = threadsByConcernId?.get(c.id);
      return {
        id: `pc-reg-${c.id}`,
        registryId: c.id,
        concernCode: c.concernCode,
        title: c.title,
        subtitle: c.subtitle || c.title,
        priority: c.priority,
        status:
          c.status === "active"
            ? ("unaddressed" as const)
            : (c.status as
                | "in_progress"
                | "awaiting_implementation"
                | "resolved"
                | "archived"),
        firstRaised: c.firstRaisedAt,
        lastDiscussed: c.lastDiscussedAt,
        advocateNotes: c.advocateNotes,
        evidence: c.sources.map((s) => ({
          id: `src-${s.id}`,
          kind:
            s.sourceKind === "email"
              ? ("email" as const)
              : s.sourceKind === "discovery_call" ||
                s.sourceKind === "phone_call" ||
                s.sourceKind === "transcript"
              ? ("call" as const)
              : ("report" as const),
          label: s.sourceLabel,
          date: s.sourceDate,
          refId: s.sourceRefId,
          fileId: s.fileId ?? undefined,
          pageNumber: s.pageNumber ?? undefined,
        })),
        highlightKeywords: c.highlightKeywords,
        ...(t
          ? {
              originalWords: t.originalWords,
              originalSpeaker: t.originalSpeaker,
              originalAttributionKind: t.originalAttributionKind,
              croftyProposedInterpretation: t.croftyProposedInterpretation,
              croftyAlternateReadings: t.croftyAlternateReadings,
              advocateInterpretation: t.advocateInterpretation,
              advocacyQuestions: t.advocacyQuestions,
              whatEvidenceWouldAnswerIt: t.whatEvidenceWouldAnswerIt,
              whereToLook: t.whereToLook,
              ambiguityFlag: t.ambiguityFlag,
              ambiguityQuestion: t.ambiguityQuestion,
              evidenceStatus: t.evidenceStatus,
              whatWeChecked: t.whatWeChecked,
              whatRecordsShow: t.whatRecordsShow,
              whatRemainsUnknown: t.whatRemainsUnknown,
              smallestUsefulRequest: t.smallestUsefulRequest,
              proposedBlueprintQuestion: t.proposedBlueprintQuestion,
              proposedWrittenRequest: t.proposedWrittenRequest,
              advocateVerificationStatus: t.advocateVerificationStatus,
              parentDecisionStatus: t.parentDecisionStatus,
              parentCorrectionText: t.parentCorrectionText,
              parentConfirmedQuestion: t.parentConfirmedQuestion,
              parentConfirmedWrittenRequest: t.parentConfirmedWrittenRequest,
              resolutionStatus: t.resolutionStatus,
              reopenedForReview: t.reopenedForReview,
              reopenedReason: t.reopenedReason,
              linkedFindingCodes: t.linkedFindingCodes,
              questionBankMatches: t.questionBankMatches,
            }
          : {}),
      };
    }),
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Generates a clean, neutral, parent-facing Parent Concerns Statement draft
 * (free of internal automation, AI, or QA metadata).
 * Uses parent-confirmed wording whenever the parent has confirmed or corrected a concern
 * during Blueprint Call (and advocate review permits it), while keeping original accounts traceable.
 */
export function generateParentFriendlyConcernsStatement(
  studentName: string,
  concerns: LivingParentConcernRecord[],
  threadsByConcernId?: Map<number, any>,
  options?: { requireAdvocateReviewForConfirmed?: boolean }
): string {
  const activeConcerns = concerns.filter(
    (c) => c.status !== "archived" && c.status !== "resolved"
  );
  if (activeConcerns.length === 0) {
    return `Parent Input & Priorities for ${studentName}:\nWe appreciate the IEP team's partnership in supporting ${studentName}'s continued academic, functional, and social-emotional growth. We look forward to reviewing current progress data and collaborating on goals and supports for the upcoming plan period.`;
  }

  const lines = activeConcerns
    .filter((c) => {
      const t = threadsByConcernId?.get(c.id);
      return !t || (t.parentDecisionStatus !== "declined" && t.parentDecisionStatus !== "deferred");
    })
    .map((c, idx) => {
      const t = threadsByConcernId?.get(c.id);
      const hasParentConfirmed =
        t &&
        (t.parentDecisionStatus === "confirmed" ||
          t.parentDecisionStatus === "corrected_and_confirmed") &&
        String(t.parentConfirmedWrittenRequest || "").trim().length > 0;
      const advocateOk =
        !options?.requireAdvocateReviewForConfirmed ||
        t?.advocateVerificationStatus === "verified";

      if (hasParentConfirmed && advocateOk) {
        const clarificationNote = t.parentCorrectionText
          ? ` Parent clarification: "${t.parentCorrectionText}"`
          : "";
        return `${idx + 1}. ${c.title} — Written Request: ${t.parentConfirmedWrittenRequest}${clarificationNote}`;
      }
      if (t?.proposedWrittenRequest) {
        const originalQuote = t.originalWords ? ` ("${t.originalWords}")` : "";
        return `${idx + 1}. ${c.title}${originalQuote} — Proposed Question / Request: ${t.proposedWrittenRequest}`;
      }
      const detail = c.subtitle && c.subtitle !== c.title ? ` — ${c.subtitle}` : "";
      return `${idx + 1}. ${c.title}${detail}`;
    });

  return [
    `Parent Concerns & Priorities Statement — ${studentName}`,
    "",
    `As equal members of ${studentName}'s IEP team, we respectfully submit the following areas for discussion and team consideration:`,
    "",
    ...lines,
    "",
    `We request that these parent input priorities be documented in the Parent Concerns section of ${studentName}'s IEP and addressed collaboratively during our upcoming team discussion.`,
  ].join("\n");
}
