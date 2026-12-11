/**
 * server/db/billGuardianReviews.ts
 *
 * Dual-engine persistence layer (Cloudflare D1 + local SQLite + Vitest in-memory)
 * for Bill Guardian monthly review decisions (`bill_guardian_review_decisions`)
 * and user-reported billing issues (`bill_guardian_manual_issues`).
 *
 * Keeps `drizzle/schema.ts` untouched (SHA-256 CI lock) while ensuring stamped
 * review decisions, follow-up markers, undo history, and reported issues persist
 * reliably across page refreshes in all environments.
 */

import { queryCloudflareD1, getLocalDbClient } from "../_core/d1Client";
import type {
  AccountInputRecord,
  BillInputRecord,
  BillingIssueType,
  BillingResolutionCode,
  BillingReviewStatus,
  ManualIssueRecord,
  ReviewDecisionRecord,
  TransactionInputRecord,
} from "../../shared/billGuardianMath";

const BILL_GUARDIAN_REVIEWS_DDL: string[] = [
  `CREATE TABLE IF NOT EXISTS bill_guardian_review_decisions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_id INTEGER NOT NULL,
    month_key TEXT NOT NULL,
    issue_key TEXT NOT NULL,
    bill_id INTEGER DEFAULT NULL,
    transaction_id INTEGER DEFAULT NULL,
    issue_type TEXT NOT NULL DEFAULT 'price_increase',
    status TEXT NOT NULL DEFAULT 'open',
    resolution_code TEXT DEFAULT NULL,
    resolution_summary TEXT DEFAULT NULL,
    notes TEXT DEFAULT NULL,
    expected_amount TEXT DEFAULT NULL,
    charged_amount TEXT DEFAULT NULL,
    price_updated_flag INTEGER NOT NULL DEFAULT 0,
    reviewed_by INTEGER DEFAULT NULL,
    reviewed_at TEXT DEFAULT NULL,
    undone_at TEXT DEFAULT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_bg_reviews_owner_month_issue
    ON bill_guardian_review_decisions(owner_id, month_key, issue_key)`,
  `CREATE INDEX IF NOT EXISTS idx_bg_reviews_owner_month
    ON bill_guardian_review_decisions(owner_id, month_key)`,
  `CREATE TABLE IF NOT EXISTS bill_guardian_manual_issues (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_id INTEGER NOT NULL,
    month_key TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT DEFAULT NULL,
    bill_id INTEGER DEFAULT NULL,
    transaction_id INTEGER DEFAULT NULL,
    expected_amount TEXT DEFAULT NULL,
    charged_amount TEXT DEFAULT NULL,
    created_by INTEGER DEFAULT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE INDEX IF NOT EXISTS idx_bg_manual_issues_owner_month
    ON bill_guardian_manual_issues(owner_id, month_key)`,
];

export function isBillGuardianVitestMemoryMode(): boolean {
  return (
    (process.env.NODE_ENV === "test" || Boolean(process.env.VITEST)) &&
    !(globalThis as any).__CF_ENV_DB__
  );
}

let tablesEnsured = false;

async function execBgSql(sql: string, params: unknown[] = []): Promise<any[]> {
  const cfDb = (globalThis as any).__CF_ENV_DB__;
  if (cfDb) {
    const stmt = cfDb.prepare(sql);
    const bound = params.length > 0 ? stmt.bind(...params) : stmt;
    const isSelect = /^\s*(SELECT|PRAGMA|WITH)\b/i.test(sql);
    if (isSelect) {
      const res = await bound.all();
      return Array.isArray(res?.results) ? res.results : [];
    }
    await bound.run();
    return [];
  }

  const localDb = await getLocalDbClient();
  if (localDb) {
    const res = await localDb.execute({ sql, args: params as any[] });
    return Array.isArray(res?.rows) ? res.rows : [];
  }

  return await queryCloudflareD1(sql, params);
}

export async function ensureBillGuardianReviewTables(): Promise<void> {
  if (tablesEnsured || isBillGuardianVitestMemoryMode()) return;
  for (const ddl of BILL_GUARDIAN_REVIEWS_DDL) {
    try {
      await execBgSql(ddl);
    } catch (err) {
      console.warn("[BillGuardian] Review table DDL warning:", err);
    }
  }
  tablesEnsured = true;
}

// ── Isolated Vitest In-Memory Stores ─────────────────────────────────────────

let memReviewSeq = 1;
let memManualSeq = 1;
let memAccSeq = 1;
let memBillSeq = 1;
let memTxSeq = 1;

const memReviewDecisions = new Map<string, ReviewDecisionRecord>();
const memManualIssues = new Map<number, ManualIssueRecord>();

export interface MemAccountRecord extends AccountInputRecord {
  ownerId: number;
  createdAt: Date;
}
export interface MemBillRecord extends BillInputRecord {
  ownerId: number;
  vendorAliases: string | null;
  expectedAmount: string;
  manuallyPaid: boolean;
  paymentStatus: string;
  isActive: boolean;
  createdAt: Date;
}
export interface MemTxRecord extends TransactionInputRecord {
  ownerId: number;
  amount: string;
  transactionDate: Date;
  matchConfidence: number;
  isManuallyVerified: boolean;
  externalId?: string | null;
  createdAt: Date;
}

export const bgVitestMemory = {
  accounts: new Map<number, MemAccountRecord>(),
  bills: new Map<number, MemBillRecord>(),
  transactions: new Map<number, MemTxRecord>(),
  nextAccountId: () => memAccSeq++,
  nextBillId: () => memBillSeq++,
  nextTxId: () => memTxSeq++,
};

export function __resetBillGuardianMemoryForTests(): void {
  memReviewSeq = 1;
  memManualSeq = 1;
  memAccSeq = 1;
  memBillSeq = 1;
  memTxSeq = 1;
  memReviewDecisions.clear();
  memManualIssues.clear();
  bgVitestMemory.accounts.clear();
  bgVitestMemory.bills.clear();
  bgVitestMemory.transactions.clear();
}

function decisionMapKey(ownerId: number, monthKey: string, issueKey: string): string {
  return `${ownerId}::${monthKey}::${issueKey}`;
}

function mapReviewRow(row: any): ReviewDecisionRecord {
  return {
    id: Number(row.id),
    ownerId: Number(row.owner_id),
    monthKey: String(row.month_key),
    issueKey: String(row.issue_key),
    billId: row.bill_id != null ? Number(row.bill_id) : null,
    transactionId: row.transaction_id != null ? Number(row.transaction_id) : null,
    issueType: String(row.issue_type || "price_increase") as BillingIssueType,
    status: String(row.status || "open") as BillingReviewStatus,
    resolutionCode: row.resolution_code ? (String(row.resolution_code) as BillingResolutionCode) : null,
    resolutionSummary: row.resolution_summary != null ? String(row.resolution_summary) : null,
    notes: row.notes != null ? String(row.notes) : null,
    expectedAmount: row.expected_amount != null ? String(row.expected_amount) : null,
    chargedAmount: row.charged_amount != null ? String(row.charged_amount) : null,
    priceUpdatedFlag: Number(row.price_updated_flag || 0) === 1,
    reviewedBy: row.reviewed_by != null ? Number(row.reviewed_by) : null,
    reviewedAt: row.reviewed_at != null ? String(row.reviewed_at) : null,
    undoneAt: row.undone_at != null ? String(row.undone_at) : null,
    createdAt: String(row.created_at || new Date().toISOString()),
    updatedAt: String(row.updated_at || new Date().toISOString()),
  };
}

function mapManualRow(row: any): ManualIssueRecord {
  return {
    id: Number(row.id),
    ownerId: Number(row.owner_id),
    monthKey: String(row.month_key),
    title: String(row.title),
    description: row.description != null ? String(row.description) : null,
    billId: row.bill_id != null ? Number(row.bill_id) : null,
    transactionId: row.transaction_id != null ? Number(row.transaction_id) : null,
    expectedAmount: row.expected_amount != null ? String(row.expected_amount) : null,
    chargedAmount: row.charged_amount != null ? String(row.charged_amount) : null,
    createdBy: row.created_by != null ? Number(row.created_by) : null,
    createdAt: String(row.created_at || new Date().toISOString()),
  };
}

export async function listReviewDecisionsForMonth(
  ownerId: number,
  monthKey: string
): Promise<ReviewDecisionRecord[]> {
  if (isBillGuardianVitestMemoryMode()) {
    return Array.from(memReviewDecisions.values()).filter(
      (d) => d.ownerId === ownerId && d.monthKey === monthKey
    );
  }
  await ensureBillGuardianReviewTables();
  const rows = await execBgSql(
    `SELECT * FROM bill_guardian_review_decisions
     WHERE owner_id = ? AND month_key = ?
     ORDER BY updated_at DESC, id DESC`,
    [ownerId, monthKey]
  );
  return rows.map(mapReviewRow);
}

export async function upsertReviewDecision(params: {
  ownerId: number;
  monthKey: string;
  issueKey: string;
  billId?: number | null;
  transactionId?: number | null;
  issueType: BillingIssueType;
  status: BillingReviewStatus;
  resolutionCode?: BillingResolutionCode | null;
  resolutionSummary?: string | null;
  notes?: string | null;
  expectedAmount?: string | null;
  chargedAmount?: string | null;
  priceUpdatedFlag?: boolean;
  reviewedBy?: number | null;
}): Promise<ReviewDecisionRecord> {
  const nowIso = new Date().toISOString();
  const reviewedAt = params.status === "reviewed" ? nowIso : null;

  if (isBillGuardianVitestMemoryMode()) {
    const key = decisionMapKey(params.ownerId, params.monthKey, params.issueKey);
    const existing = memReviewDecisions.get(key);
    const next: ReviewDecisionRecord = {
      id: existing?.id ?? memReviewSeq++,
      ownerId: params.ownerId,
      monthKey: params.monthKey,
      issueKey: params.issueKey,
      billId: params.billId ?? existing?.billId ?? null,
      transactionId: params.transactionId ?? existing?.transactionId ?? null,
      issueType: params.issueType,
      status: params.status,
      resolutionCode: params.resolutionCode ?? null,
      resolutionSummary: params.resolutionSummary ?? null,
      notes: params.notes ?? null,
      expectedAmount: params.expectedAmount ?? existing?.expectedAmount ?? null,
      chargedAmount: params.chargedAmount ?? existing?.chargedAmount ?? null,
      priceUpdatedFlag: Boolean(params.priceUpdatedFlag),
      reviewedBy: params.reviewedBy ?? params.ownerId,
      reviewedAt,
      undoneAt: null,
      createdAt: existing?.createdAt ?? nowIso,
      updatedAt: nowIso,
    };
    memReviewDecisions.set(key, next);
    return next;
  }

  await ensureBillGuardianReviewTables();
  await execBgSql(
    `INSERT INTO bill_guardian_review_decisions (
      owner_id, month_key, issue_key, bill_id, transaction_id, issue_type,
      status, resolution_code, resolution_summary, notes,
      expected_amount, charged_amount, price_updated_flag,
      reviewed_by, reviewed_at, undone_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)
    ON CONFLICT(owner_id, month_key, issue_key) DO UPDATE SET
      bill_id = COALESCE(excluded.bill_id, bill_guardian_review_decisions.bill_id),
      transaction_id = COALESCE(excluded.transaction_id, bill_guardian_review_decisions.transaction_id),
      issue_type = excluded.issue_type,
      status = excluded.status,
      resolution_code = excluded.resolution_code,
      resolution_summary = excluded.resolution_summary,
      notes = excluded.notes,
      expected_amount = COALESCE(excluded.expected_amount, bill_guardian_review_decisions.expected_amount),
      charged_amount = COALESCE(excluded.charged_amount, bill_guardian_review_decisions.charged_amount),
      price_updated_flag = excluded.price_updated_flag,
      reviewed_by = excluded.reviewed_by,
      reviewed_at = excluded.reviewed_at,
      undone_at = NULL,
      updated_at = excluded.updated_at`,
    [
      params.ownerId,
      params.monthKey,
      params.issueKey,
      params.billId ?? null,
      params.transactionId ?? null,
      params.issueType,
      params.status,
      params.resolutionCode ?? null,
      params.resolutionSummary ?? null,
      params.notes ?? null,
      params.expectedAmount ?? null,
      params.chargedAmount ?? null,
      params.priceUpdatedFlag ? 1 : 0,
      params.reviewedBy ?? params.ownerId,
      reviewedAt,
      nowIso,
      nowIso,
    ]
  );

  const rows = await execBgSql(
    `SELECT * FROM bill_guardian_review_decisions
     WHERE owner_id = ? AND month_key = ? AND issue_key = ?
     LIMIT 1`,
    [params.ownerId, params.monthKey, params.issueKey]
  );
  if (rows.length > 0) return mapReviewRow(rows[0]);

  return {
    id: 0,
    ownerId: params.ownerId,
    monthKey: params.monthKey,
    issueKey: params.issueKey,
    billId: params.billId ?? null,
    transactionId: params.transactionId ?? null,
    issueType: params.issueType,
    status: params.status,
    resolutionCode: params.resolutionCode ?? null,
    resolutionSummary: params.resolutionSummary ?? null,
    notes: params.notes ?? null,
    expectedAmount: params.expectedAmount ?? null,
    chargedAmount: params.chargedAmount ?? null,
    priceUpdatedFlag: Boolean(params.priceUpdatedFlag),
    reviewedBy: params.reviewedBy ?? params.ownerId,
    reviewedAt,
    undoneAt: null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export async function undoReviewDecision(
  ownerId: number,
  monthKey: string,
  issueKey: string
): Promise<ReviewDecisionRecord | null> {
  const nowIso = new Date().toISOString();

  if (isBillGuardianVitestMemoryMode()) {
    const key = decisionMapKey(ownerId, monthKey, issueKey);
    const existing = memReviewDecisions.get(key);
    if (!existing) return null;
    const updated: ReviewDecisionRecord = {
      ...existing,
      status: "open",
      resolutionCode: null,
      resolutionSummary: null,
      reviewedAt: null,
      undoneAt: nowIso,
      updatedAt: nowIso,
    };
    memReviewDecisions.set(key, updated);
    return updated;
  }

  await ensureBillGuardianReviewTables();
  await execBgSql(
    `UPDATE bill_guardian_review_decisions
     SET status = 'open',
         resolution_code = NULL,
         resolution_summary = NULL,
         reviewed_at = NULL,
         undone_at = ?,
         updated_at = ?
     WHERE owner_id = ? AND month_key = ? AND issue_key = ?`,
    [nowIso, nowIso, ownerId, monthKey, issueKey]
  );

  const rows = await execBgSql(
    `SELECT * FROM bill_guardian_review_decisions
     WHERE owner_id = ? AND month_key = ? AND issue_key = ?
     LIMIT 1`,
    [ownerId, monthKey, issueKey]
  );
  return rows.length > 0 ? mapReviewRow(rows[0]) : null;
}

export async function listManualIssuesForMonth(
  ownerId: number,
  monthKey: string
): Promise<ManualIssueRecord[]> {
  if (isBillGuardianVitestMemoryMode()) {
    return Array.from(memManualIssues.values()).filter(
      (m) => m.ownerId === ownerId && m.monthKey === monthKey
    );
  }
  await ensureBillGuardianReviewTables();
  const rows = await execBgSql(
    `SELECT * FROM bill_guardian_manual_issues
     WHERE owner_id = ? AND month_key = ?
     ORDER BY created_at DESC, id DESC`,
    [ownerId, monthKey]
  );
  return rows.map(mapManualRow);
}

export async function createManualIssue(params: {
  ownerId: number;
  monthKey: string;
  title: string;
  description?: string | null;
  billId?: number | null;
  transactionId?: number | null;
  expectedAmount?: string | null;
  chargedAmount?: string | null;
  createdBy?: number | null;
}): Promise<ManualIssueRecord> {
  const nowIso = new Date().toISOString();
  const cleanTitle = params.title.trim().slice(0, 180);

  if (isBillGuardianVitestMemoryMode()) {
    const rec: ManualIssueRecord = {
      id: memManualSeq++,
      ownerId: params.ownerId,
      monthKey: params.monthKey,
      title: cleanTitle,
      description: params.description?.trim() || null,
      billId: params.billId ?? null,
      transactionId: params.transactionId ?? null,
      expectedAmount: params.expectedAmount ?? null,
      chargedAmount: params.chargedAmount ?? null,
      createdBy: params.createdBy ?? params.ownerId,
      createdAt: nowIso,
    };
    memManualIssues.set(rec.id, rec);
    return rec;
  }

  await ensureBillGuardianReviewTables();
  await execBgSql(
    `INSERT INTO bill_guardian_manual_issues (
      owner_id, month_key, title, description, bill_id, transaction_id,
      expected_amount, charged_amount, created_by, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      params.ownerId,
      params.monthKey,
      cleanTitle,
      params.description?.trim() || null,
      params.billId ?? null,
      params.transactionId ?? null,
      params.expectedAmount ?? null,
      params.chargedAmount ?? null,
      params.createdBy ?? params.ownerId,
      nowIso,
    ]
  );

  const rows = await execBgSql(
    `SELECT * FROM bill_guardian_manual_issues
     WHERE owner_id = ? AND month_key = ?
     ORDER BY id DESC
     LIMIT 1`,
    [params.ownerId, params.monthKey]
  );
  if (rows.length > 0) return mapManualRow(rows[0]);

  return {
    id: 0,
    ownerId: params.ownerId,
    monthKey: params.monthKey,
    title: cleanTitle,
    description: params.description?.trim() || null,
    billId: params.billId ?? null,
    transactionId: params.transactionId ?? null,
    expectedAmount: params.expectedAmount ?? null,
    chargedAmount: params.chargedAmount ?? null,
    createdBy: params.createdBy ?? params.ownerId,
    createdAt: nowIso,
  };
}
