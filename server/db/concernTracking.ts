/**
 * End-to-End Parent Concern Tracking Store & Lifecycle Service
 *
 * Manages `rre_concern_threads`, `rre_concern_revisions`, and `rre_concern_evidence_links`
 * linked 1:1 with the Living Parent Concerns Registry (`rre_parent_concerns`).
 *
 * Hard Invariants:
 *  1. `originalWords` + source attribution is immutable once captured.
 *  2. Crofty's proposed interpretation is stored and attributed separately from advocate edits.
 *  3. Evidence status, advocate verification, parent Blueprint decision, and resolution are
 *     four strictly independent axes — automation can NEVER verify, confirm, or resolve.
 *  4. Later documents reopen affected concerns for review WITHOUT overwriting original parent
 *     wording or prior parent decisions.
 *  5. Rerunning / retrying is idempotent and creates zero duplicate concerns, evidence links,
 *     or meeting targets.
 */
import { TRPCError } from "@trpc/server";
import { queryCloudflareD1, getLocalDbClient } from "../_core/d1Client";
import type { RreActorType } from "./rreReviews";
import {
  listParentConcernsForStudent,
  updateParentConcern,
  type LivingParentConcernRecord,
} from "./parentConcernsRegistry";
import {
  deriveRevisedRequestFromParentCorrection,
  proposeCroftyConcernFraming,
  type ConcernCroftyProposal,
  type ConcernEvidenceCitation,
  type ConcernEvidenceStatus,
  type ConcernRecordInvestigation,
  type QuestionBankMatch,
} from "../services/rrePipeline/concernQuestionBank";

export type ConcernAttributionKind =
  | "direct_quote"
  | "parent_written"
  | "transcript_excerpt"
  | "advocate_summary";

export type ConcernAdvocateVerificationStatus = "unverified" | "verified" | "needs_revision";

export type ConcernParentDecisionStatus =
  | "pending_discussion"
  | "confirmed"
  | "corrected_and_confirmed"
  | "deferred"
  | "declined";

export type ConcernResolutionStatus =
  | "open"
  | "awaiting_school_response"
  | "implementation_pending"
  | "resolved"
  | "archived";

export interface ConcernStudentContext {
  strengths: string;
  dailyRoutines: string;
  settings: string;
  homeVsSchoolDifferences: string;
  contextNeedingClarification: string;
}

export interface ConcernAdvocacyQuestion {
  questionKey: string;
  questionText: string;
  whatEvidenceAnswersIt: string;
  whereToLook: string;
  candidateBankId: string | null;
}

export interface ConcernRevisionRecord {
  id: number;
  concernId: number;
  studentContactId: number;
  revisionNumber: number;
  eventType:
    | "original_captured"
    | "crofty_proposed"
    | "advocate_edited"
    | "advocate_verified"
    | "parent_corrected"
    | "parent_confirmed"
    | "parent_deferred"
    | "document_reopened"
    | "published_snapshot"
    | "transcript_match_suggested"
    | "human_resolved";
  actorType: "parent" | "human_advocate" | "crofty_ai" | "background_automation" | "system";
  actorUserId: number | null;
  actorName: string;
  summary: string;
  previousValue: unknown;
  newValue: unknown;
  sourceLocator: string | null;
  createdAt: string;
}

export interface ConcernEvidenceLinkRecord {
  id: number;
  concernId: number;
  studentContactId: number;
  fileId: number | null;
  fileName: string;
  documentVersion: string;
  pageNumber: number | null;
  sectionLabel: string;
  locator: string;
  recordGroup: string;
  perspective: ConcernEvidenceCitation["perspective"];
  excerpt: string;
  reviewId: number | null;
  createdAt: string;
}

export interface ConcernPublishedSnapshot {
  version: number;
  publishedAt: string;
  writtenRequest: string;
  advocacyQuestion: string;
  parentDecisionStatus: ConcernParentDecisionStatus;
}

export interface ConcernTranscriptMatchProposal {
  transcriptRef: string;
  matchedAt: string;
  excerpt: string;
  suggestedStatus: "awaiting_school_response" | "implementation_pending";
  schoolResponseSummary: string;
  awaitingHumanConfirmation: true;
}

export interface ConcernThreadRecord {
  id: number;
  concernId: number;
  concernCode: string;
  studentContactId: number;
  caseId: string | null;

  originalWords: string;
  originalSpeaker: string;
  originalAttributionKind: ConcernAttributionKind;
  originalSourceKind: string;
  originalSourceRefId: string;
  originalSourceLabel: string;
  originalSourceDate: string;
  originalTimestampRef: string | null;

  croftyProposedInterpretation: string;
  croftyAlternateReadings: string[];
  questionBankMatches: QuestionBankMatch[];
  advocateInterpretation: string;
  advocacyQuestions: ConcernAdvocacyQuestion[];
  whatEvidenceWouldAnswerIt: string;
  whereToLook: string[];
  ambiguityFlag: boolean;
  ambiguityQuestion: string;
  studentContext: ConcernStudentContext;

  evidenceStatus: ConcernEvidenceStatus;
  whatWeChecked: string;
  whatRecordsShow: string;
  whatRemainsUnknown: string;
  plannedVsDelivered: {
    plannedSupportSummary?: string;
    documentedDeliverySummary?: string;
    evaluationFindings?: ConcernRecordInvestigation["evaluationFindings"];
    iepFindings?: ConcernRecordInvestigation["iepFindings"];
  };
  conflictingAccounts: Array<{ side: string; summary: string; locator: string }>;
  smallestUsefulRequest: string;
  proposedBlueprintQuestion: string;
  proposedWrittenRequest: string;
  linkedFindingCodes: string[];
  analyzedDocIds: number[];
  lastAnalyzedSnapshotHash: string | null;
  reopenedForReview: boolean;
  reopenedReason: string;
  reopenedAt: string | null;

  advocateVerificationStatus: ConcernAdvocateVerificationStatus;
  advocateVerifiedByUserId: number | null;
  advocateVerifiedByName: string | null;
  advocateVerifiedAt: string | null;

  parentDecisionStatus: ConcernParentDecisionStatus;
  parentPriorityRank: number | null;
  parentCorrectionText: string;
  parentConfirmedQuestion: string;
  parentConfirmedWrittenRequest: string;
  parentDecisionNote: string;
  parentDecidedAt: string | null;
  parentDecisionRecordedByUserId: number | null;
  parentDecisionRecordedByName: string | null;
  publishedSnapshotVersion: number;
  publishedWordingHistory: ConcernPublishedSnapshot[];

  resolutionStatus: ConcernResolutionStatus;
  schoolResponseSummary: string;
  implementationEvidenceSummary: string;
  proposedTranscriptMatch: ConcernTranscriptMatchProposal | null;
  linkedMeetingTargetId: string | null;
  resolvedByUserId: number | null;
  resolvedByName: string | null;
  resolvedAt: string | null;

  createdAt: string;
  updatedAt: string;
  revisions: ConcernRevisionRecord[];
  evidenceLinks: ConcernEvidenceLinkRecord[];
}

const THREAD_DDL = [
  `CREATE TABLE IF NOT EXISTS rre_concern_threads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    concern_id INTEGER NOT NULL UNIQUE,
    concern_code TEXT NOT NULL,
    student_contact_id INTEGER NOT NULL,
    case_id TEXT,
    original_words TEXT NOT NULL,
    original_speaker TEXT NOT NULL DEFAULT 'Parent',
    original_attribution_kind TEXT NOT NULL DEFAULT 'direct_quote',
    original_source_kind TEXT NOT NULL DEFAULT 'discovery_call',
    original_source_ref_id TEXT NOT NULL DEFAULT '',
    original_source_label TEXT NOT NULL DEFAULT 'Discovery Call',
    original_source_date TEXT NOT NULL,
    original_timestamp_ref TEXT,
    crofty_proposed_interpretation TEXT NOT NULL DEFAULT '',
    crofty_alternate_readings_json TEXT NOT NULL DEFAULT '[]',
    question_bank_matches_json TEXT NOT NULL DEFAULT '[]',
    advocate_interpretation TEXT NOT NULL DEFAULT '',
    advocacy_questions_json TEXT NOT NULL DEFAULT '[]',
    what_evidence_would_answer_it TEXT NOT NULL DEFAULT '',
    where_to_look_json TEXT NOT NULL DEFAULT '[]',
    ambiguity_flag INTEGER NOT NULL DEFAULT 0,
    ambiguity_question TEXT NOT NULL DEFAULT '',
    student_context_json TEXT NOT NULL DEFAULT '{}',
    evidence_status TEXT NOT NULL DEFAULT 'unanswered',
    what_we_checked TEXT NOT NULL DEFAULT '',
    what_records_show TEXT NOT NULL DEFAULT '',
    what_remains_unknown TEXT NOT NULL DEFAULT '',
    planned_vs_delivered_json TEXT NOT NULL DEFAULT '{}',
    conflicting_accounts_json TEXT NOT NULL DEFAULT '[]',
    smallest_useful_request TEXT NOT NULL DEFAULT '',
    proposed_blueprint_question TEXT NOT NULL DEFAULT '',
    proposed_written_request TEXT NOT NULL DEFAULT '',
    linked_finding_codes_json TEXT NOT NULL DEFAULT '[]',
    analyzed_doc_ids_json TEXT NOT NULL DEFAULT '[]',
    last_analyzed_snapshot_hash TEXT,
    reopened_for_review INTEGER NOT NULL DEFAULT 0,
    reopened_reason TEXT NOT NULL DEFAULT '',
    reopened_at TEXT,
    advocate_verification_status TEXT NOT NULL DEFAULT 'unverified',
    advocate_verified_by_user_id INTEGER,
    advocate_verified_by_name TEXT,
    advocate_verified_at TEXT,
    parent_decision_status TEXT NOT NULL DEFAULT 'pending_discussion',
    parent_priority_rank INTEGER,
    parent_correction_text TEXT NOT NULL DEFAULT '',
    parent_confirmed_question TEXT NOT NULL DEFAULT '',
    parent_confirmed_written_request TEXT NOT NULL DEFAULT '',
    parent_decision_note TEXT NOT NULL DEFAULT '',
    parent_decided_at TEXT,
    parent_decision_recorded_by_user_id INTEGER,
    parent_decision_recorded_by_name TEXT,
    published_snapshot_version INTEGER NOT NULL DEFAULT 0,
    published_wording_history_json TEXT NOT NULL DEFAULT '[]',
    resolution_status TEXT NOT NULL DEFAULT 'open',
    school_response_summary TEXT NOT NULL DEFAULT '',
    implementation_evidence_summary TEXT NOT NULL DEFAULT '',
    proposed_transcript_match_json TEXT,
    linked_meeting_target_id TEXT,
    resolved_by_user_id INTEGER,
    resolved_by_name TEXT,
    resolved_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS uq_rre_concern_threads_student_code ON rre_concern_threads (student_contact_id, concern_code)`,
  `CREATE INDEX IF NOT EXISTS idx_rre_concern_threads_student ON rre_concern_threads (student_contact_id, evidence_status)`,
  `CREATE TABLE IF NOT EXISTS rre_concern_revisions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    concern_id INTEGER NOT NULL,
    student_contact_id INTEGER NOT NULL,
    revision_number INTEGER NOT NULL,
    event_type TEXT NOT NULL,
    actor_type TEXT NOT NULL,
    actor_user_id INTEGER,
    actor_name TEXT NOT NULL,
    summary TEXT NOT NULL,
    previous_value_json TEXT,
    new_value_json TEXT,
    source_locator TEXT,
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_rre_concern_revisions_concern ON rre_concern_revisions (concern_id, revision_number)`,
  `CREATE TABLE IF NOT EXISTS rre_concern_evidence_links (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    concern_id INTEGER NOT NULL,
    student_contact_id INTEGER NOT NULL,
    file_id INTEGER,
    file_name TEXT NOT NULL,
    document_version TEXT NOT NULL DEFAULT '',
    page_number INTEGER,
    section_label TEXT NOT NULL DEFAULT '',
    locator TEXT NOT NULL,
    record_group TEXT NOT NULL DEFAULT 'other',
    perspective TEXT NOT NULL DEFAULT 'student_record',
    excerpt TEXT NOT NULL DEFAULT '',
    review_id INTEGER,
    created_at TEXT NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS uq_rre_concern_evidence_dedup ON rre_concern_evidence_links (concern_id, locator)`,
];

let tablesEnsured = false;
const memThreads = new Map<number, ConcernThreadRecord>(); // keyed by concernId
const memRevisions = new Map<number, ConcernRevisionRecord[]>(); // keyed by concernId
const memEvidenceLinks = new Map<number, ConcernEvidenceLinkRecord[]>(); // keyed by concernId
let nextMemThreadId = 1;
let nextMemRevisionId = 1;
let nextMemEvidenceId = 1;

function isVitestRuntime(): boolean {
  return process.env.NODE_ENV === "test" || Boolean(process.env.VITEST);
}

function useMemoryStore(): boolean {
  return isVitestRuntime() && !(globalThis as any).__CF_ENV_DB__;
}

export function resetConcernTrackingForTests(): void {
  tablesEnsured = false;
  memThreads.clear();
  memRevisions.clear();
  memEvidenceLinks.clear();
  nextMemThreadId = 1;
  nextMemRevisionId = 1;
  nextMemEvidenceId = 1;
}

async function execSql(sql: string, params: unknown[] = []): Promise<any[]> {
  const cfDb = (globalThis as any).__CF_ENV_DB__;
  if (cfDb) {
    const stmt = cfDb.prepare(sql).bind(...params);
    if (/^\s*select/i.test(sql)) {
      const res = await stmt.all();
      return Array.isArray(res?.results) ? res.results : [];
    }
    await stmt.run();
    return [];
  }
  const localClient = await getLocalDbClient();
  if (localClient) {
    const res = await localClient.execute({ sql, args: params as any[] });
    return (res.rows as any[]) || [];
  }
  return await queryCloudflareD1(sql, params);
}

async function ensureTables(): Promise<void> {
  if (tablesEnsured || useMemoryStore()) {
    tablesEnsured = true;
    return;
  }
  for (const ddl of THREAD_DDL) {
    await execSql(ddl);
  }
  tablesEnsured = true;
}

function parseJson<T>(raw: unknown, fallback: T): T {
  if (raw == null) return fallback;
  if (typeof raw !== "string") return raw as T;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function defaultStudentContext(): ConcernStudentContext {
  return {
    strengths: "",
    dailyRoutines: "",
    settings: "",
    homeVsSchoolDifferences: "",
    contextNeedingClarification: "",
  };
}

function inferAttributionKind(sourceKind: string, rawText: string): ConcernAttributionKind {
  if (sourceKind === "transcript") return "transcript_excerpt";
  if (sourceKind === "email" || sourceKind === "intake_form") return "parent_written";
  if (sourceKind === "advocate_note" || sourceKind === "manual") return "advocate_summary";
  if (/^["“].*["”]$/.test(rawText.trim()) || /\b(i\s+sit|my\s+child|my\s+son|my\s+daughter|he\s+finishes|she\s+finishes)\b/i.test(rawText)) {
    return "direct_quote";
  }
  return "advocate_summary";
}

function mapRevisionRow(r: any): ConcernRevisionRecord {
  return {
    id: Number(r.id),
    concernId: Number(r.concern_id),
    studentContactId: Number(r.student_contact_id),
    revisionNumber: Number(r.revision_number),
    eventType: String(r.event_type) as ConcernRevisionRecord["eventType"],
    actorType: String(r.actor_type) as ConcernRevisionRecord["actorType"],
    actorUserId: r.actor_user_id != null ? Number(r.actor_user_id) : null,
    actorName: String(r.actor_name || "System"),
    summary: String(r.summary || ""),
    previousValue: parseJson(r.previous_value_json, null),
    newValue: parseJson(r.new_value_json, null),
    sourceLocator: r.source_locator ? String(r.source_locator) : null,
    createdAt: String(r.created_at),
  };
}

function mapEvidenceRow(r: any): ConcernEvidenceLinkRecord {
  return {
    id: Number(r.id),
    concernId: Number(r.concern_id),
    studentContactId: Number(r.student_contact_id),
    fileId: r.file_id != null ? Number(r.file_id) : null,
    fileName: String(r.file_name),
    documentVersion: String(r.document_version || ""),
    pageNumber: r.page_number != null ? Number(r.page_number) : null,
    sectionLabel: String(r.section_label || ""),
    locator: String(r.locator),
    recordGroup: String(r.record_group || "other"),
    perspective: String(r.perspective || "student_record") as ConcernEvidenceCitation["perspective"],
    excerpt: String(r.excerpt || ""),
    reviewId: r.review_id != null ? Number(r.review_id) : null,
    createdAt: String(r.created_at),
  };
}

function mapThreadRow(
  r: any,
  revisions: ConcernRevisionRecord[],
  evidenceLinks: ConcernEvidenceLinkRecord[]
): ConcernThreadRecord {
  return {
    id: Number(r.id),
    concernId: Number(r.concern_id),
    concernCode: String(r.concern_code),
    studentContactId: Number(r.student_contact_id),
    caseId: r.case_id ? String(r.case_id) : null,
    originalWords: String(r.original_words || ""),
    originalSpeaker: String(r.original_speaker || "Parent"),
    originalAttributionKind: String(r.original_attribution_kind || "direct_quote") as ConcernAttributionKind,
    originalSourceKind: String(r.original_source_kind || "discovery_call"),
    originalSourceRefId: String(r.original_source_ref_id || ""),
    originalSourceLabel: String(r.original_source_label || "Discovery Call"),
    originalSourceDate: String(r.original_source_date || ""),
    originalTimestampRef: r.original_timestamp_ref ? String(r.original_timestamp_ref) : null,
    croftyProposedInterpretation: String(r.crofty_proposed_interpretation || ""),
    croftyAlternateReadings: parseJson<string[]>(r.crofty_alternate_readings_json, []),
    questionBankMatches: parseJson<QuestionBankMatch[]>(r.question_bank_matches_json, []),
    advocateInterpretation: String(r.advocate_interpretation || ""),
    advocacyQuestions: parseJson<ConcernAdvocacyQuestion[]>(r.advocacy_questions_json, []),
    whatEvidenceWouldAnswerIt: String(r.what_evidence_would_answer_it || ""),
    whereToLook: parseJson<string[]>(r.where_to_look_json, []),
    ambiguityFlag: Boolean(Number(r.ambiguity_flag || 0)),
    ambiguityQuestion: String(r.ambiguity_question || ""),
    studentContext: {
      ...defaultStudentContext(),
      ...parseJson<Partial<ConcernStudentContext>>(r.student_context_json, {}),
    },
    evidenceStatus: String(r.evidence_status || "unanswered") as ConcernEvidenceStatus,
    whatWeChecked: String(r.what_we_checked || ""),
    whatRecordsShow: String(r.what_records_show || ""),
    whatRemainsUnknown: String(r.what_remains_unknown || ""),
    plannedVsDelivered: parseJson(r.planned_vs_delivered_json, {}),
    conflictingAccounts: parseJson(r.conflicting_accounts_json, []),
    smallestUsefulRequest: String(r.smallest_useful_request || ""),
    proposedBlueprintQuestion: String(r.proposed_blueprint_question || ""),
    proposedWrittenRequest: String(r.proposed_written_request || ""),
    linkedFindingCodes: parseJson<string[]>(r.linked_finding_codes_json, []),
    analyzedDocIds: parseJson<number[]>(r.analyzed_doc_ids_json, []),
    lastAnalyzedSnapshotHash: r.last_analyzed_snapshot_hash ? String(r.last_analyzed_snapshot_hash) : null,
    reopenedForReview: Boolean(Number(r.reopened_for_review || 0)),
    reopenedReason: String(r.reopened_reason || ""),
    reopenedAt: r.reopened_at ? String(r.reopened_at) : null,
    advocateVerificationStatus: String(
      r.advocate_verification_status || "unverified"
    ) as ConcernAdvocateVerificationStatus,
    advocateVerifiedByUserId:
      r.advocate_verified_by_user_id != null ? Number(r.advocate_verified_by_user_id) : null,
    advocateVerifiedByName: r.advocate_verified_by_name ? String(r.advocate_verified_by_name) : null,
    advocateVerifiedAt: r.advocate_verified_at ? String(r.advocate_verified_at) : null,
    parentDecisionStatus: String(
      r.parent_decision_status || "pending_discussion"
    ) as ConcernParentDecisionStatus,
    parentPriorityRank: r.parent_priority_rank != null ? Number(r.parent_priority_rank) : null,
    parentCorrectionText: String(r.parent_correction_text || ""),
    parentConfirmedQuestion: String(r.parent_confirmed_question || ""),
    parentConfirmedWrittenRequest: String(r.parent_confirmed_written_request || ""),
    parentDecisionNote: String(r.parent_decision_note || ""),
    parentDecidedAt: r.parent_decided_at ? String(r.parent_decided_at) : null,
    parentDecisionRecordedByUserId:
      r.parent_decision_recorded_by_user_id != null
        ? Number(r.parent_decision_recorded_by_user_id)
        : null,
    parentDecisionRecordedByName: r.parent_decision_recorded_by_name
      ? String(r.parent_decision_recorded_by_name)
      : null,
    publishedSnapshotVersion: Number(r.published_snapshot_version || 0),
    publishedWordingHistory: parseJson<ConcernPublishedSnapshot[]>(
      r.published_wording_history_json,
      []
    ),
    resolutionStatus: String(r.resolution_status || "open") as ConcernResolutionStatus,
    schoolResponseSummary: String(r.school_response_summary || ""),
    implementationEvidenceSummary: String(r.implementation_evidence_summary || ""),
    proposedTranscriptMatch: parseJson<ConcernTranscriptMatchProposal | null>(
      r.proposed_transcript_match_json,
      null
    ),
    linkedMeetingTargetId: r.linked_meeting_target_id ? String(r.linked_meeting_target_id) : null,
    resolvedByUserId: r.resolved_by_user_id != null ? Number(r.resolved_by_user_id) : null,
    resolvedByName: r.resolved_by_name ? String(r.resolved_by_name) : null,
    resolvedAt: r.resolved_at ? String(r.resolved_at) : null,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
    revisions,
    evidenceLinks,
  };
}

async function appendConcernRevision(params: {
  concernId: number;
  studentContactId: number;
  eventType: ConcernRevisionRecord["eventType"];
  actorType: ConcernRevisionRecord["actorType"];
  actorUserId?: number | null;
  actorName: string;
  summary: string;
  previousValue?: unknown;
  newValue?: unknown;
  sourceLocator?: string | null;
}): Promise<ConcernRevisionRecord> {
  const nowIso = new Date().toISOString();

  if (useMemoryStore()) {
    const existing = memRevisions.get(params.concernId) || [];
    const rec: ConcernRevisionRecord = {
      id: nextMemRevisionId++,
      concernId: params.concernId,
      studentContactId: params.studentContactId,
      revisionNumber: existing.length + 1,
      eventType: params.eventType,
      actorType: params.actorType,
      actorUserId: params.actorUserId ?? null,
      actorName: params.actorName,
      summary: params.summary,
      previousValue: params.previousValue ?? null,
      newValue: params.newValue ?? null,
      sourceLocator: params.sourceLocator ?? null,
      createdAt: nowIso,
    };
    existing.push(rec);
    memRevisions.set(params.concernId, existing);
    return { ...rec };
  }

  await ensureTables();
  const countRows = await execSql(
    `SELECT COALESCE(MAX(revision_number), 0) AS max_rev FROM rre_concern_revisions WHERE concern_id = ?`,
    [params.concernId]
  );
  const nextRev = Number(countRows[0]?.max_rev ?? 0) + 1;

  await execSql(
    `INSERT INTO rre_concern_revisions (
      concern_id, student_contact_id, revision_number, event_type, actor_type,
      actor_user_id, actor_name, summary, previous_value_json, new_value_json,
      source_locator, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      params.concernId,
      params.studentContactId,
      nextRev,
      params.eventType,
      params.actorType,
      params.actorUserId ?? null,
      params.actorName,
      params.summary,
      params.previousValue !== undefined ? JSON.stringify(params.previousValue) : null,
      params.newValue !== undefined ? JSON.stringify(params.newValue) : null,
      params.sourceLocator ?? null,
      nowIso,
    ]
  );

  return {
    id: nextRev,
    concernId: params.concernId,
    studentContactId: params.studentContactId,
    revisionNumber: nextRev,
    eventType: params.eventType,
    actorType: params.actorType,
    actorUserId: params.actorUserId ?? null,
    actorName: params.actorName,
    summary: params.summary,
    previousValue: params.previousValue ?? null,
    newValue: params.newValue ?? null,
    sourceLocator: params.sourceLocator ?? null,
    createdAt: nowIso,
  };
}

/** Lists all concern tracking threads strictly scoped to a single student. */
export async function listConcernThreadsForStudent(
  studentContactId: number
): Promise<ConcernThreadRecord[]> {
  if (useMemoryStore()) {
    return Array.from(memThreads.values())
      .filter((t) => Number(t.studentContactId) === Number(studentContactId))
      .sort((a, b) => a.concernId - b.concernId)
      .map((t) => ({
        ...t,
        revisions: (memRevisions.get(t.concernId) || []).map((r) => ({ ...r })),
        evidenceLinks: (memEvidenceLinks.get(t.concernId) || []).map((e) => ({ ...e })),
      }));
  }

  await ensureTables();
  const [threadRows, revRows, evRows] = await Promise.all([
    execSql(
      `SELECT * FROM rre_concern_threads WHERE student_contact_id = ? ORDER BY concern_id ASC`,
      [studentContactId]
    ),
    execSql(
      `SELECT * FROM rre_concern_revisions WHERE student_contact_id = ? ORDER BY revision_number ASC`,
      [studentContactId]
    ),
    execSql(
      `SELECT * FROM rre_concern_evidence_links WHERE student_contact_id = ? ORDER BY id ASC`,
      [studentContactId]
    ),
  ]);

  const revsByConcern = new Map<number, ConcernRevisionRecord[]>();
  for (const r of revRows) {
    const m = mapRevisionRow(r);
    const arr = revsByConcern.get(m.concernId) || [];
    arr.push(m);
    revsByConcern.set(m.concernId, arr);
  }
  const evByConcern = new Map<number, ConcernEvidenceLinkRecord[]>();
  for (const e of evRows) {
    const m = mapEvidenceRow(e);
    const arr = evByConcern.get(m.concernId) || [];
    arr.push(m);
    evByConcern.set(m.concernId, arr);
  }

  return threadRows.map((r) =>
    mapThreadRow(
      r,
      revsByConcern.get(Number(r.concern_id)) || [],
      evByConcern.get(Number(r.concern_id)) || []
    )
  );
}

export async function getConcernThreadByConcernId(
  studentContactId: number,
  concernId: number
): Promise<ConcernThreadRecord | null> {
  const all = await listConcernThreadsForStudent(studentContactId);
  return all.find((t) => t.concernId === concernId) ?? null;
}

/**
 * Ensures a 1:1 concern tracking thread exists for a LivingParentConcernRecord.
 * Never overwrites immutable `originalWords` or prior parent/advocate edits if already created.
 */
export async function ensureConcernThreadForLivingConcern(params: {
  concern: LivingParentConcernRecord;
  caseId?: string | null;
  studentFirstName?: string;
  speaker?: string;
  attributionKind?: ConcernAttributionKind;
  timestampRef?: string | null;
}): Promise<ConcernThreadRecord> {
  const existing = await getConcernThreadByConcernId(
    params.concern.studentContactId,
    params.concern.id
  );
  if (existing) {
    return existing;
  }

  const firstSrc = params.concern.sources[0];
  const originalWords =
    (firstSrc?.excerpt && firstSrc.excerpt.trim().length > 0
      ? firstSrc.excerpt.trim()
      : params.concern.subtitle.trim() || params.concern.title.trim());
  const sourceKind = firstSrc?.sourceKind || "discovery_call";
  const attributionKind =
    params.attributionKind || inferAttributionKind(sourceKind, originalWords);
  const originalSpeaker =
    params.speaker ||
    (attributionKind === "advocate_summary" ? "Advocate summary of Parent" : "Parent");
  const sourceLabel = firstSrc?.sourceLabel || "Discovery Call";
  const sourceDate = firstSrc?.sourceDate || params.concern.firstRaisedAt;
  const sourceRefId = firstSrc?.sourceRefId || `concern-${params.concern.id}`;

  const proposal: ConcernCroftyProposal = proposeCroftyConcernFraming({
    parentWords: originalWords,
    studentFirstName: params.studentFirstName,
    contextNotes: params.concern.advocateNotes,
  });

  const nowIso = new Date().toISOString();
  const defaultWrittenRequest =
    proposal.advocacyQuestions[0]?.questionText ||
    `Please address the family's question regarding: ${originalWords}`;

  if (useMemoryStore()) {
    const rec: ConcernThreadRecord = {
      id: nextMemThreadId++,
      concernId: params.concern.id,
      concernCode: params.concern.concernCode,
      studentContactId: params.concern.studentContactId,
      caseId: params.caseId ?? null,
      originalWords,
      originalSpeaker,
      originalAttributionKind: attributionKind,
      originalSourceKind: sourceKind,
      originalSourceRefId: sourceRefId,
      originalSourceLabel: sourceLabel,
      originalSourceDate: sourceDate,
      originalTimestampRef: params.timestampRef ?? null,
      croftyProposedInterpretation: proposal.primaryReading,
      croftyAlternateReadings: proposal.alternateReadings,
      questionBankMatches: proposal.questionBankMatches,
      advocateInterpretation: "",
      advocacyQuestions: proposal.advocacyQuestions,
      whatEvidenceWouldAnswerIt: proposal.whatEvidenceWouldAnswerIt,
      whereToLook: proposal.whereToLook,
      ambiguityFlag: proposal.ambiguityFlag,
      ambiguityQuestion: proposal.ambiguityQuestion,
      studentContext: defaultStudentContext(),
      evidenceStatus: "unanswered",
      whatWeChecked: "",
      whatRecordsShow: "",
      whatRemainsUnknown: "",
      plannedVsDelivered: {},
      conflictingAccounts: [],
      smallestUsefulRequest: proposal.whatEvidenceWouldAnswerIt,
      proposedBlueprintQuestion: proposal.ambiguityQuestion,
      proposedWrittenRequest: defaultWrittenRequest,
      linkedFindingCodes: [],
      analyzedDocIds: [],
      lastAnalyzedSnapshotHash: null,
      reopenedForReview: false,
      reopenedReason: "",
      reopenedAt: null,
      advocateVerificationStatus: "unverified",
      advocateVerifiedByUserId: null,
      advocateVerifiedByName: null,
      advocateVerifiedAt: null,
      parentDecisionStatus: "pending_discussion",
      parentPriorityRank: null,
      parentCorrectionText: "",
      parentConfirmedQuestion: "",
      parentConfirmedWrittenRequest: "",
      parentDecisionNote: "",
      parentDecidedAt: null,
      parentDecisionRecordedByUserId: null,
      parentDecisionRecordedByName: null,
      publishedSnapshotVersion: 0,
      publishedWordingHistory: [],
      resolutionStatus: "open",
      schoolResponseSummary: "",
      implementationEvidenceSummary: "",
      proposedTranscriptMatch: null,
      linkedMeetingTargetId: `rre-concern-${params.concern.studentContactId}-${params.concern.concernCode}`,
      resolvedByUserId: null,
      resolvedByName: null,
      resolvedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
      revisions: [],
      evidenceLinks: [],
    };
    memThreads.set(params.concern.id, rec);
  } else {
    await ensureTables();
    await execSql(
      `INSERT OR IGNORE INTO rre_concern_threads (
        concern_id, concern_code, student_contact_id, case_id,
        original_words, original_speaker, original_attribution_kind,
        original_source_kind, original_source_ref_id, original_source_label,
        original_source_date, original_timestamp_ref,
        crofty_proposed_interpretation, crofty_alternate_readings_json,
        question_bank_matches_json, advocate_interpretation, advocacy_questions_json,
        what_evidence_would_answer_it, where_to_look_json, ambiguity_flag,
        ambiguity_question, student_context_json, smallest_useful_request,
        proposed_blueprint_question, proposed_written_request, linked_meeting_target_id,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        params.concern.id,
        params.concern.concernCode,
        params.concern.studentContactId,
        params.caseId ?? null,
        originalWords,
        originalSpeaker,
        attributionKind,
        sourceKind,
        sourceRefId,
        sourceLabel,
        sourceDate,
        params.timestampRef ?? null,
        proposal.primaryReading,
        JSON.stringify(proposal.alternateReadings),
        JSON.stringify(proposal.questionBankMatches),
        "",
        JSON.stringify(proposal.advocacyQuestions),
        proposal.whatEvidenceWouldAnswerIt,
        JSON.stringify(proposal.whereToLook),
        proposal.ambiguityFlag ? 1 : 0,
        proposal.ambiguityQuestion,
        JSON.stringify(defaultStudentContext()),
        proposal.whatEvidenceWouldAnswerIt,
        proposal.ambiguityQuestion,
        defaultWrittenRequest,
        `rre-concern-${params.concern.studentContactId}-${params.concern.concernCode}`,
        nowIso,
        nowIso,
      ]
    );
  }

  await appendConcernRevision({
    concernId: params.concern.id,
    studentContactId: params.concern.studentContactId,
    eventType: "original_captured",
    actorType: attributionKind === "advocate_summary" ? "human_advocate" : "parent",
    actorName: originalSpeaker,
    summary: `Captured original concern statement (${attributionKind}) from ${sourceLabel}.`,
    newValue: { originalWords, sourceKind, sourceRefId, sourceLabel, sourceDate, attributionKind },
    sourceLocator: `${sourceLabel} (${sourceRefId})`,
  });

  await appendConcernRevision({
    concernId: params.concern.id,
    studentContactId: params.concern.studentContactId,
    eventType: "crofty_proposed",
    actorType: "crofty_ai",
    actorName: "Crofty the Compass",
    summary: `Crofty proposed initial interpretation and ${proposal.advocacyQuestions.length} candidate advocacy question(s) using Waypoint Question Bank (${proposal.questionBankMatches.map((m) => m.bankId).join(", ")}).`,
    newValue: {
      primaryReading: proposal.primaryReading,
      alternateReadings: proposal.alternateReadings,
      ambiguityFlag: proposal.ambiguityFlag,
      bankIds: proposal.questionBankMatches.map((m) => m.bankId),
    },
  });

  return (await getConcernThreadByConcernId(
    params.concern.studentContactId,
    params.concern.id
  ))!;
}

/** Station 02: Attaches student strengths, daily routines, settings, and home-vs-school differences to concern threads. */
export async function attachStudentContextToConcernThread(params: {
  studentContactId: number;
  concernId: number;
  context: Partial<ConcernStudentContext>;
}): Promise<ConcernThreadRecord | null> {
  const existing = await getConcernThreadByConcernId(params.studentContactId, params.concernId);
  if (!existing) return null;
  const merged: ConcernStudentContext = {
    ...existing.studentContext,
    ...params.context,
  };
  const nowIso = new Date().toISOString();

  if (useMemoryStore()) {
    const rec = memThreads.get(params.concernId)!;
    rec.studentContext = merged;
    rec.updatedAt = nowIso;
  } else {
    await ensureTables();
    await execSql(
      `UPDATE rre_concern_threads SET student_context_json = ?, updated_at = ? WHERE concern_id = ? AND student_contact_id = ?`,
      [JSON.stringify(merged), nowIso, params.concernId, params.studentContactId]
    );
  }
  return getConcernThreadByConcernId(params.studentContactId, params.concernId);
}

/** Station 03: Lets an authenticated human advocate edit interpretation, add/edit advocacy questions, or flag ambiguity while preserving Crofty's proposal and original parent words. */
export async function updateAdvocateConcernFraming(params: {
  studentContactId: number;
  concernId: number;
  actorUserId: number;
  actorName: string;
  advocateInterpretation?: string;
  advocacyQuestions?: ConcernAdvocacyQuestion[];
  whatEvidenceWouldAnswerIt?: string;
  whereToLook?: string[];
  ambiguityFlag?: boolean;
  ambiguityQuestion?: string;
}): Promise<ConcernThreadRecord> {
  const existing = await getConcernThreadByConcernId(params.studentContactId, params.concernId);
  if (!existing) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Concern tracking thread not found." });
  }
  const nowIso = new Date().toISOString();
  const nextAdvocateInterp =
    params.advocateInterpretation !== undefined
      ? params.advocateInterpretation
      : existing.advocateInterpretation;
  const nextQuestions =
    params.advocacyQuestions !== undefined ? params.advocacyQuestions : existing.advocacyQuestions;
  const nextEvidence =
    params.whatEvidenceWouldAnswerIt !== undefined
      ? params.whatEvidenceWouldAnswerIt
      : existing.whatEvidenceWouldAnswerIt;
  const nextWhere =
    params.whereToLook !== undefined ? params.whereToLook : existing.whereToLook;
  const nextAmbiguityFlag =
    params.ambiguityFlag !== undefined ? params.ambiguityFlag : existing.ambiguityFlag;
  const nextAmbiguityQ =
    params.ambiguityQuestion !== undefined
      ? params.ambiguityQuestion
      : existing.ambiguityQuestion;

  if (useMemoryStore()) {
    const rec = memThreads.get(params.concernId)!;
    rec.advocateInterpretation = nextAdvocateInterp;
    rec.advocacyQuestions = nextQuestions;
    rec.whatEvidenceWouldAnswerIt = nextEvidence;
    rec.whereToLook = nextWhere;
    rec.ambiguityFlag = nextAmbiguityFlag;
    rec.ambiguityQuestion = nextAmbiguityQ;
    rec.updatedAt = nowIso;
  } else {
    await ensureTables();
    await execSql(
      `UPDATE rre_concern_threads
       SET advocate_interpretation = ?, advocacy_questions_json = ?,
           what_evidence_would_answer_it = ?, where_to_look_json = ?,
           ambiguity_flag = ?, ambiguity_question = ?, updated_at = ?
       WHERE concern_id = ? AND student_contact_id = ?`,
      [
        nextAdvocateInterp,
        JSON.stringify(nextQuestions),
        nextEvidence,
        JSON.stringify(nextWhere),
        nextAmbiguityFlag ? 1 : 0,
        nextAmbiguityQ,
        nowIso,
        params.concernId,
        params.studentContactId,
      ]
    );
  }

  await appendConcernRevision({
    concernId: params.concernId,
    studentContactId: params.studentContactId,
    eventType: "advocate_edited",
    actorType: "human_advocate",
    actorUserId: params.actorUserId,
    actorName: params.actorName,
    summary: `Advocate updated concern interpretation/review questions (ambiguityFlag=${nextAmbiguityFlag}).`,
    previousValue: {
      advocateInterpretation: existing.advocateInterpretation,
      ambiguityFlag: existing.ambiguityFlag,
      questionCount: existing.advocacyQuestions.length,
    },
    newValue: {
      advocateInterpretation: nextAdvocateInterp,
      ambiguityFlag: nextAmbiguityFlag,
      questionCount: nextQuestions.length,
    },
  });

  return (await getConcernThreadByConcernId(params.studentContactId, params.concernId))!;
}

/**
 * Stations 04–07: Persists record-grounded investigation outcomes, M:N evidence citations,
 * and linked permanent Finding IDs. If a later document changes evidence or adds new records
 * after an earlier analysis, reopens the concern for review WITHOUT overwriting original parent
 * wording or prior parent decisions.
 */
export async function recordConcernInvestigationOutcome(params: {
  studentContactId: number;
  concernId: number;
  reviewId: number;
  snapshotHash: string;
  actorType: RreActorType;
  actorName: string;
  investigation: ConcernRecordInvestigation;
  linkedFindingCodes: string[];
}): Promise<{ thread: ConcernThreadRecord; reopened: boolean }> {
  const existing = await getConcernThreadByConcernId(params.studentContactId, params.concernId);
  if (!existing) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Concern tracking thread not found." });
  }

  const nowIso = new Date().toISOString();
  const prevDocSet = new Set(existing.analyzedDocIds);
  const newDocIds = params.investigation.analyzedDocumentIds.filter((id) => !prevDocSet.has(id));
  const hadPriorAnalysis =
    existing.analyzedDocIds.length > 0 || Boolean(existing.lastAnalyzedSnapshotHash);
  const statusChanged =
    hadPriorAnalysis &&
    existing.evidenceStatus !== "unanswered" &&
    existing.evidenceStatus !== params.investigation.evidenceStatus;
  const shouldReopen =
    hadPriorAnalysis &&
    (newDocIds.length > 0 ||
      statusChanged ||
      (existing.lastAnalyzedSnapshotHash !== null &&
        existing.lastAnalyzedSnapshotHash !== params.snapshotHash &&
        params.investigation.evidenceStatus === "conflicting"));

  const reopenedReason = shouldReopen
    ? params.investigation.evidenceStatus === "conflicting"
      ? `Later student record(s) introduced conflicting evidence (${params.investigation.conflictingAccounts.map((c) => c.locator).join("; ")}). Reopened for review while preserving original parent account and prior decisions.`
      : `New student record(s) arrived (file IDs: ${newDocIds.join(", ") || "updated snapshot"}) affecting this concern. Reopened for review while preserving original parent wording.`
    : existing.reopenedReason;

  // If reopened after prior human verification, require fresh advocate verification (never auto-verify!)
  const nextAdvocateVerification: ConcernAdvocateVerificationStatus =
    shouldReopen && existing.advocateVerificationStatus === "verified"
      ? "needs_revision"
      : existing.advocateVerificationStatus;

  const mergedFindingCodes = Array.from(
    new Set([...existing.linkedFindingCodes, ...params.linkedFindingCodes])
  );
  const mergedDocIds = Array.from(
    new Set([...existing.analyzedDocIds, ...params.investigation.analyzedDocumentIds])
  );

  const plannedVsDelivered = {
    plannedSupportSummary: params.investigation.plannedSupportSummary,
    documentedDeliverySummary: params.investigation.documentedDeliverySummary,
    evaluationFindings: params.investigation.evaluationFindings,
    iepFindings: params.investigation.iepFindings,
  };

  if (useMemoryStore()) {
    const rec = memThreads.get(params.concernId)!;
    rec.evidenceStatus = params.investigation.evidenceStatus;
    rec.whatWeChecked = params.investigation.whatWeChecked;
    rec.whatRecordsShow = params.investigation.whatRecordsShow;
    rec.whatRemainsUnknown = params.investigation.whatRemainsUnknown;
    rec.plannedVsDelivered = plannedVsDelivered;
    rec.conflictingAccounts = params.investigation.conflictingAccounts;
    rec.smallestUsefulRequest = params.investigation.smallestUsefulRequest;
    rec.proposedBlueprintQuestion = params.investigation.proposedBlueprintQuestion;
    rec.proposedWrittenRequest = params.investigation.proposedWrittenRequest;
    rec.linkedFindingCodes = mergedFindingCodes;
    rec.analyzedDocIds = mergedDocIds;
    rec.lastAnalyzedSnapshotHash = params.snapshotHash;
    rec.reopenedForReview = shouldReopen ? true : rec.reopenedForReview;
    rec.reopenedReason = reopenedReason;
    rec.reopenedAt = shouldReopen ? nowIso : rec.reopenedAt;
    rec.advocateVerificationStatus = nextAdvocateVerification;
    rec.updatedAt = nowIso;

    const existingLinks = memEvidenceLinks.get(params.concernId) || [];
    for (const c of params.investigation.citations) {
      if (!existingLinks.some((e) => e.locator === c.locator)) {
        existingLinks.push({
          id: nextMemEvidenceId++,
          concernId: params.concernId,
          studentContactId: params.studentContactId,
          fileId: c.fileId,
          fileName: c.fileName,
          documentVersion: c.documentVersion,
          pageNumber: c.pageNumber,
          sectionLabel: c.sectionLabel,
          locator: c.locator,
          recordGroup: c.recordGroup,
          perspective: c.perspective,
          excerpt: c.excerpt,
          reviewId: params.reviewId,
          createdAt: nowIso,
        });
      }
    }
    memEvidenceLinks.set(params.concernId, existingLinks);
  } else {
    await ensureTables();
    await execSql(
      `UPDATE rre_concern_threads
       SET evidence_status = ?, what_we_checked = ?, what_records_show = ?,
           what_remains_unknown = ?, planned_vs_delivered_json = ?,
           conflicting_accounts_json = ?, smallest_useful_request = ?,
           proposed_blueprint_question = ?, proposed_written_request = ?,
           linked_finding_codes_json = ?, analyzed_doc_ids_json = ?,
           last_analyzed_snapshot_hash = ?, reopened_for_review = ?,
           reopened_reason = ?, reopened_at = ?, advocate_verification_status = ?,
           updated_at = ?
       WHERE concern_id = ? AND student_contact_id = ?`,
      [
        params.investigation.evidenceStatus,
        params.investigation.whatWeChecked,
        params.investigation.whatRecordsShow,
        params.investigation.whatRemainsUnknown,
        JSON.stringify(plannedVsDelivered),
        JSON.stringify(params.investigation.conflictingAccounts),
        params.investigation.smallestUsefulRequest,
        params.investigation.proposedBlueprintQuestion,
        params.investigation.proposedWrittenRequest,
        JSON.stringify(mergedFindingCodes),
        JSON.stringify(mergedDocIds),
        params.snapshotHash,
        shouldReopen || existing.reopenedForReview ? 1 : 0,
        reopenedReason,
        shouldReopen ? nowIso : existing.reopenedAt,
        nextAdvocateVerification,
        nowIso,
        params.concernId,
        params.studentContactId,
      ]
    );

    for (const c of params.investigation.citations) {
      await execSql(
        `INSERT OR IGNORE INTO rre_concern_evidence_links (
          concern_id, student_contact_id, file_id, file_name, document_version,
          page_number, section_label, locator, record_group, perspective,
          excerpt, review_id, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          params.concernId,
          params.studentContactId,
          c.fileId,
          c.fileName,
          c.documentVersion,
          c.pageNumber,
          c.sectionLabel,
          c.locator,
          c.recordGroup,
          c.perspective,
          c.excerpt,
          params.reviewId,
          nowIso,
        ]
      );
    }
  }

  if (shouldReopen) {
    await appendConcernRevision({
      concernId: params.concernId,
      studentContactId: params.studentContactId,
      eventType: "document_reopened",
      actorType: params.actorType === "human_advocate" ? "human_advocate" : "background_automation",
      actorName: params.actorName,
      summary: reopenedReason,
      previousValue: {
        evidenceStatus: existing.evidenceStatus,
        analyzedDocIds: existing.analyzedDocIds,
      },
      newValue: {
        evidenceStatus: params.investigation.evidenceStatus,
        analyzedDocIds: mergedDocIds,
        conflictingAccountsCount: params.investigation.conflictingAccounts.length,
      },
      sourceLocator: params.investigation.citations[0]?.locator ?? null,
    });
  }

  const updated = (await getConcernThreadByConcernId(
    params.studentContactId,
    params.concernId
  ))!;
  return { thread: updated, reopened: shouldReopen };
}

/**
 * Station 08 / Advocate Review: Strictly human-only verification axis ("Who checked it?").
 * Separate from parent Blueprint decision and eventual resolution.
 */
export async function recordAdvocateVerificationOnConcern(params: {
  studentContactId: number;
  concernId: number;
  actorType: RreActorType;
  actorUserId: number | null;
  actorName: string;
  status: "verified" | "needs_revision";
  note?: string;
}): Promise<ConcernThreadRecord> {
  if (params.actorType !== "human_advocate" || !params.actorUserId) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Automation cannot verify a concern. An authenticated human advocate is required.",
    });
  }
  const existing = await getConcernThreadByConcernId(params.studentContactId, params.concernId);
  if (!existing) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Concern tracking thread not found." });
  }
  const nowIso = new Date().toISOString();

  if (useMemoryStore()) {
    const rec = memThreads.get(params.concernId)!;
    rec.advocateVerificationStatus = params.status;
    rec.advocateVerifiedByUserId = params.actorUserId;
    rec.advocateVerifiedByName = params.actorName;
    rec.advocateVerifiedAt = nowIso;
    if (params.status === "verified") {
      rec.reopenedForReview = false;
    }
    rec.updatedAt = nowIso;
  } else {
    await ensureTables();
    await execSql(
      `UPDATE rre_concern_threads
       SET advocate_verification_status = ?, advocate_verified_by_user_id = ?,
           advocate_verified_by_name = ?, advocate_verified_at = ?,
           reopened_for_review = ?, updated_at = ?
       WHERE concern_id = ? AND student_contact_id = ?`,
      [
        params.status,
        params.actorUserId,
        params.actorName,
        nowIso,
        params.status === "verified" ? 0 : existing.reopenedForReview ? 1 : 0,
        nowIso,
        params.concernId,
        params.studentContactId,
      ]
    );
  }

  await appendConcernRevision({
    concernId: params.concernId,
    studentContactId: params.studentContactId,
    eventType: "advocate_verified",
    actorType: "human_advocate",
    actorUserId: params.actorUserId,
    actorName: params.actorName,
    summary:
      params.note?.trim() ||
      `Advocate marked concern ${existing.concernCode} as ${params.status}.`,
    previousValue: { advocateVerificationStatus: existing.advocateVerificationStatus },
    newValue: { advocateVerificationStatus: params.status },
  });

  return (await getConcernThreadByConcernId(params.studentContactId, params.concernId))!;
}

/**
 * Blueprint Call: Records the parent's correction, confirmation, priority, or decision to defer.
 * Strictly human-captured, preserves originalWords + full revision history + prior published
 * snapshots, and derives revised written-request wording when a parent corrects the meaning.
 */
export async function recordBlueprintParentDecision(params: {
  studentContactId: number;
  concernId: number;
  studentFirstName: string;
  actorType: RreActorType;
  actorUserId: number | null;
  actorName: string;
  decision: Exclude<ConcernParentDecisionStatus, "pending_discussion">;
  parentCorrectionText?: string;
  confirmedQuestion?: string;
  confirmedWrittenRequest?: string;
  priorityRank?: number | null;
  note?: string;
}): Promise<{
  thread: ConcernThreadRecord;
  revisedTargetName: string;
  revisedIepSection: string;
}> {
  if (params.actorType !== "human_advocate" || !params.actorUserId) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Automation cannot record parent agreement or decisions at Blueprint Call.",
    });
  }
  const existing = await getConcernThreadByConcernId(params.studentContactId, params.concernId);
  if (!existing) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Concern tracking thread not found." });
  }

  const nowIso = new Date().toISOString();
  const correction = String(params.parentCorrectionText || "").trim();
  const derived =
    correction.length > 0
      ? deriveRevisedRequestFromParentCorrection({
          studentFirstName: params.studentFirstName,
          originalWords: existing.originalWords,
          parentCorrection: correction,
          customConfirmedWording: params.confirmedWrittenRequest,
        })
      : null;

  const nextConfirmedQuestion =
    params.confirmedQuestion?.trim() ||
    derived?.revisedAdvocacyQuestion ||
    existing.parentConfirmedQuestion ||
    existing.proposedBlueprintQuestion ||
    existing.advocacyQuestions[0]?.questionText ||
    "";

  const nextConfirmedWrittenRequest =
    params.confirmedWrittenRequest?.trim() ||
    derived?.revisedWrittenRequest ||
    existing.parentConfirmedWrittenRequest ||
    existing.proposedWrittenRequest;

  const nextHistory = [...existing.publishedWordingHistory];
  if (
    existing.publishedSnapshotVersion > 0 &&
    (correction.length > 0 ||
      nextConfirmedWrittenRequest !== existing.parentConfirmedWrittenRequest)
  ) {
    const alreadyArchived = nextHistory.some(
      (h) => h.version === existing.publishedSnapshotVersion
    );
    if (!alreadyArchived) {
      nextHistory.push({
        version: existing.publishedSnapshotVersion,
        publishedAt: existing.updatedAt,
        writtenRequest:
          existing.parentConfirmedWrittenRequest || existing.proposedWrittenRequest,
        advocacyQuestion:
          existing.parentConfirmedQuestion || existing.proposedBlueprintQuestion,
        parentDecisionStatus: existing.parentDecisionStatus,
      });
    }
  }

  // If corrected after publication, mark advocate verification as needs_revision so revised wording goes through normal review & publication
  const nextAdvocateVerification: ConcernAdvocateVerificationStatus =
    existing.publishedSnapshotVersion > 0 && correction.length > 0
      ? "needs_revision"
      : existing.advocateVerificationStatus;

  const nextAmbiguityFlag =
    params.decision === "confirmed" || params.decision === "corrected_and_confirmed"
      ? false
      : existing.ambiguityFlag;

  if (useMemoryStore()) {
    const rec = memThreads.get(params.concernId)!;
    rec.parentDecisionStatus = params.decision;
    rec.parentPriorityRank =
      params.priorityRank !== undefined ? params.priorityRank : rec.parentPriorityRank;
    rec.parentCorrectionText = correction || rec.parentCorrectionText;
    rec.parentConfirmedQuestion = nextConfirmedQuestion;
    rec.parentConfirmedWrittenRequest = nextConfirmedWrittenRequest;
    rec.parentDecisionNote = params.note?.trim() ?? rec.parentDecisionNote;
    rec.parentDecidedAt = nowIso;
    rec.parentDecisionRecordedByUserId = params.actorUserId;
    rec.parentDecisionRecordedByName = params.actorName;
    rec.publishedWordingHistory = nextHistory;
    rec.advocateVerificationStatus = nextAdvocateVerification;
    rec.ambiguityFlag = nextAmbiguityFlag;
    rec.updatedAt = nowIso;
  } else {
    await ensureTables();
    await execSql(
      `UPDATE rre_concern_threads
       SET parent_decision_status = ?, parent_priority_rank = ?,
           parent_correction_text = ?, parent_confirmed_question = ?,
           parent_confirmed_written_request = ?, parent_decision_note = ?,
           parent_decided_at = ?, parent_decision_recorded_by_user_id = ?,
           parent_decision_recorded_by_name = ?, published_wording_history_json = ?,
           advocate_verification_status = ?, ambiguity_flag = ?, updated_at = ?
       WHERE concern_id = ? AND student_contact_id = ?`,
      [
        params.decision,
        params.priorityRank !== undefined ? params.priorityRank : existing.parentPriorityRank,
        correction || existing.parentCorrectionText,
        nextConfirmedQuestion,
        nextConfirmedWrittenRequest,
        params.note?.trim() ?? existing.parentDecisionNote,
        nowIso,
        params.actorUserId,
        params.actorName,
        JSON.stringify(nextHistory),
        nextAdvocateVerification,
        nextAmbiguityFlag ? 1 : 0,
        nowIso,
        params.concernId,
        params.studentContactId,
      ]
    );
  }

  const eventType: ConcernRevisionRecord["eventType"] =
    params.decision === "corrected_and_confirmed" || correction.length > 0
      ? "parent_corrected"
      : params.decision === "deferred" || params.decision === "declined"
      ? "parent_deferred"
      : "parent_confirmed";

  await appendConcernRevision({
    concernId: params.concernId,
    studentContactId: params.studentContactId,
    eventType,
    actorType: "parent",
    actorUserId: params.actorUserId,
    actorName: `Parent (recorded by ${params.actorName})`,
    summary:
      correction.length > 0
        ? `Parent corrected concern during Blueprint Call: "${correction}" → updated request to "${nextConfirmedWrittenRequest}"`
        : `Parent decision recorded at Blueprint Call: ${params.decision}`,
    previousValue: {
      originalWords: existing.originalWords,
      previousWrittenRequest:
        existing.parentConfirmedWrittenRequest || existing.proposedWrittenRequest,
      previousDecision: existing.parentDecisionStatus,
    },
    newValue: {
      parentDecisionStatus: params.decision,
      parentCorrectionText: correction || existing.parentCorrectionText,
      parentConfirmedQuestion: nextConfirmedQuestion,
      parentConfirmedWrittenRequest: nextConfirmedWrittenRequest,
      priorityRank: params.priorityRank ?? existing.parentPriorityRank,
    },
  });

  const updated = (await getConcernThreadByConcernId(
    params.studentContactId,
    params.concernId
  ))!;
  return {
    thread: updated,
    revisedTargetName: derived?.revisedMeetingTargetName || existing.concernCode,
    revisedIepSection: derived?.revisedIepSection || "Accommodations / Supports",
  };
}

/** Records a publication snapshot version on the concern thread so post-publication corrections retain earlier published wording. */
export async function markConcernPublishedSnapshot(params: {
  studentContactId: number;
  concernId: number;
  actorUserId: number;
  actorName: string;
}): Promise<ConcernThreadRecord | null> {
  const existing = await getConcernThreadByConcernId(params.studentContactId, params.concernId);
  if (!existing) return null;
  const nowIso = new Date().toISOString();
  const nextVer = existing.publishedSnapshotVersion + 1;
  const snap: ConcernPublishedSnapshot = {
    version: nextVer,
    publishedAt: nowIso,
    writtenRequest:
      existing.parentConfirmedWrittenRequest || existing.proposedWrittenRequest,
    advocacyQuestion:
      existing.parentConfirmedQuestion || existing.proposedBlueprintQuestion,
    parentDecisionStatus: existing.parentDecisionStatus,
  };
  const nextHistory = [...existing.publishedWordingHistory, snap];

  if (useMemoryStore()) {
    const rec = memThreads.get(params.concernId)!;
    rec.publishedSnapshotVersion = nextVer;
    rec.publishedWordingHistory = nextHistory;
    rec.updatedAt = nowIso;
  } else {
    await ensureTables();
    await execSql(
      `UPDATE rre_concern_threads
       SET published_snapshot_version = ?, published_wording_history_json = ?, updated_at = ?
       WHERE concern_id = ? AND student_contact_id = ?`,
      [nextVer, JSON.stringify(nextHistory), nowIso, params.concernId, params.studentContactId]
    );
  }

  await appendConcernRevision({
    concernId: params.concernId,
    studentContactId: params.studentContactId,
    eventType: "published_snapshot",
    actorType: "human_advocate",
    actorUserId: params.actorUserId,
    actorName: params.actorName,
    summary: `Published snapshot v${nextVer} for family/request delivery.`,
    newValue: snap,
  });

  return getConcernThreadByConcernId(params.studentContactId, params.concernId);
}

/**
 * Meeting Runner / Transcript Match: Suggests a follow-up from a meeting transcript or school
 * response. NEVER marks a concern resolved — waits for explicit human confirmation.
 */
export async function suggestTranscriptFollowUpForConcern(params: {
  studentContactId: number;
  concernId: number;
  transcriptRef: string;
  excerpt: string;
  schoolResponseSummary: string;
  suggestedStatus?: "awaiting_school_response" | "implementation_pending";
}): Promise<ConcernThreadRecord> {
  const existing = await getConcernThreadByConcernId(params.studentContactId, params.concernId);
  if (!existing) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Concern tracking thread not found." });
  }
  const nowIso = new Date().toISOString();
  const proposal: ConcernTranscriptMatchProposal = {
    transcriptRef: params.transcriptRef,
    matchedAt: nowIso,
    excerpt: params.excerpt,
    suggestedStatus: params.suggestedStatus ?? "awaiting_school_response",
    schoolResponseSummary: params.schoolResponseSummary,
    awaitingHumanConfirmation: true,
  };

  if (useMemoryStore()) {
    const rec = memThreads.get(params.concernId)!;
    rec.proposedTranscriptMatch = proposal;
    rec.schoolResponseSummary = params.schoolResponseSummary || rec.schoolResponseSummary;
    // Never auto-resolve!
    if (rec.resolutionStatus === "open") {
      rec.resolutionStatus = proposal.suggestedStatus;
    }
    rec.updatedAt = nowIso;
  } else {
    await ensureTables();
    await execSql(
      `UPDATE rre_concern_threads
       SET proposed_transcript_match_json = ?, school_response_summary = ?,
           resolution_status = CASE WHEN resolution_status = 'open' THEN ? ELSE resolution_status END,
           updated_at = ?
       WHERE concern_id = ? AND student_contact_id = ?`,
      [
        JSON.stringify(proposal),
        params.schoolResponseSummary || existing.schoolResponseSummary,
        proposal.suggestedStatus,
        nowIso,
        params.concernId,
        params.studentContactId,
      ]
    );
  }

  await appendConcernRevision({
    concernId: params.concernId,
    studentContactId: params.studentContactId,
    eventType: "transcript_match_suggested",
    actorType: "background_automation",
    actorName: "Meeting Runner Transcript Matcher",
    summary: `Suggested follow-up from meeting transcript (${params.transcriptRef}); awaiting human confirmation before any resolution.`,
    newValue: proposal,
    sourceLocator: params.transcriptRef,
  });

  return (await getConcernThreadByConcernId(params.studentContactId, params.concernId))!;
}

/**
 * Axis 4: Human-confirmed resolution or follow-through status update.
 * Enforces that ONLY an authenticated human advocate can transition a concern to `resolved`.
 */
export async function recordHumanConcernResolution(params: {
  studentContactId: number;
  concernId: number;
  actorType: RreActorType;
  actorUserId: number | null;
  actorName: string;
  resolutionStatus: ConcernResolutionStatus;
  schoolResponseSummary?: string;
  implementationEvidenceSummary?: string;
}): Promise<ConcernThreadRecord> {
  if (
    params.resolutionStatus === "resolved" &&
    (params.actorType !== "human_advocate" || !params.actorUserId)
  ) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Marking a concern resolved strictly requires human confirmation.",
    });
  }
  const existing = await getConcernThreadByConcernId(params.studentContactId, params.concernId);
  if (!existing) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Concern tracking thread not found." });
  }
  const nowIso = new Date().toISOString();

  if (useMemoryStore()) {
    const rec = memThreads.get(params.concernId)!;
    rec.resolutionStatus = params.resolutionStatus;
    if (params.schoolResponseSummary !== undefined) {
      rec.schoolResponseSummary = params.schoolResponseSummary;
    }
    if (params.implementationEvidenceSummary !== undefined) {
      rec.implementationEvidenceSummary = params.implementationEvidenceSummary;
    }
    if (params.resolutionStatus === "resolved") {
      rec.resolvedByUserId = params.actorUserId;
      rec.resolvedByName = params.actorName;
      rec.resolvedAt = nowIso;
    }
    rec.proposedTranscriptMatch = null;
    rec.updatedAt = nowIso;
  } else {
    await ensureTables();
    await execSql(
      `UPDATE rre_concern_threads
       SET resolution_status = ?, school_response_summary = ?,
           implementation_evidence_summary = ?, proposed_transcript_match_json = NULL,
           resolved_by_user_id = ?, resolved_by_name = ?, resolved_at = ?, updated_at = ?
       WHERE concern_id = ? AND student_contact_id = ?`,
      [
        params.resolutionStatus,
        params.schoolResponseSummary ?? existing.schoolResponseSummary,
        params.implementationEvidenceSummary ?? existing.implementationEvidenceSummary,
        params.resolutionStatus === "resolved" ? params.actorUserId : existing.resolvedByUserId,
        params.resolutionStatus === "resolved" ? params.actorName : existing.resolvedByName,
        params.resolutionStatus === "resolved" ? nowIso : existing.resolvedAt,
        nowIso,
        params.concernId,
        params.studentContactId,
      ]
    );
  }

  // Mirror resolution status back onto Living Parent Concerns registry
  const livingStatus =
    params.resolutionStatus === "resolved"
      ? "resolved"
      : params.resolutionStatus === "archived"
      ? "archived"
      : params.resolutionStatus === "implementation_pending"
      ? "awaiting_implementation"
      : params.resolutionStatus === "awaiting_school_response"
      ? "in_progress"
      : "active";

  await updateParentConcern({
    concernId: params.concernId,
    studentContactId: params.studentContactId,
    actorType: params.actorType,
    actorUserId: params.actorUserId,
    patch: { status: livingStatus, lastDiscussedAt: nowIso },
  }).catch(() => {});

  await appendConcernRevision({
    concernId: params.concernId,
    studentContactId: params.studentContactId,
    eventType: "human_resolved",
    actorType: "human_advocate",
    actorUserId: params.actorUserId,
    actorName: params.actorName,
    summary: `Follow-through status updated to ${params.resolutionStatus}.`,
    previousValue: { resolutionStatus: existing.resolutionStatus },
    newValue: {
      resolutionStatus: params.resolutionStatus,
      schoolResponseSummary: params.schoolResponseSummary ?? existing.schoolResponseSummary,
      implementationEvidenceSummary:
        params.implementationEvidenceSummary ?? existing.implementationEvidenceSummary,
    },
  });

  return (await getConcernThreadByConcernId(params.studentContactId, params.concernId))!;
}

/**
 * Formats a concern into the clean, neutral, 4-part parent-facing Blueprint presentation
 * (strictly excluding internal Crofty/AI labels, verification metadata, and private advocate notes).
 */
export function formatParentSafeFourPartConcern(thread: ConcernThreadRecord) {
  const clean = (s: string) =>
    String(s || "")
      .replace(
        /\b(Crofty|AI[- ]generated|AI[- ]prepared|LLM|human[- ]verified|automated\s+pipeline|local\s+worker|QA\s+exception)\b/gi,
        ""
      )
      .replace(/\s{2,}/g, " ")
      .trim();

  const whatWeFoundOrStillNeed = [thread.whatRecordsShow, thread.whatRemainsUnknown]
    .filter((s) => s.trim().length > 0)
    .join(" ");

  const whatYouWantToAsk =
    thread.parentDecisionStatus === "confirmed" ||
    thread.parentDecisionStatus === "corrected_and_confirmed"
      ? thread.parentConfirmedWrittenRequest || thread.parentConfirmedQuestion
      : thread.proposedBlueprintQuestion || thread.proposedWrittenRequest;

  return {
    concernCode: thread.concernCode,
    yourWords: thread.originalWords,
    yourClarification: thread.parentCorrectionText || null,
    whatWeChecked: clean(thread.whatWeChecked),
    whatWeFoundOrStillNeed: clean(whatWeFoundOrStillNeed),
    whatYouWantToAsk: clean(whatYouWantToAsk),
    decisionLabel:
      thread.parentDecisionStatus === "confirmed" ||
      thread.parentDecisionStatus === "corrected_and_confirmed"
        ? ("Confirmed for Request" as const)
        : thread.parentDecisionStatus === "deferred"
        ? ("Deferred" as const)
        : ("For Discussion" as const),
    sourceCitations: thread.evidenceLinks.map((e) => e.locator),
  };
}

/** Helper to sync & list Living Parent Concerns together with their hydrated 4-part concern threads. */
export async function listHydratedConcernsWithThreads(params: {
  studentContactId: number;
  caseId?: string | null;
  studentFirstName?: string;
}): Promise<Array<{ concern: LivingParentConcernRecord; thread: ConcernThreadRecord }>> {
  const concerns = await listParentConcernsForStudent(params.studentContactId);
  const out: Array<{ concern: LivingParentConcernRecord; thread: ConcernThreadRecord }> = [];
  for (const concern of concerns) {
    const thread = await ensureConcernThreadForLivingConcern({
      concern,
      caseId: params.caseId,
      studentFirstName: params.studentFirstName,
    });
    out.push({ concern, thread });
  }
  return out;
}
