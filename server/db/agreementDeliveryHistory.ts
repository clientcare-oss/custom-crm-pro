/**
 * server/db/agreementDeliveryHistory.ts
 *
 * Dual-engine persistence (Cloudflare D1 + local SQLite + Vitest in-memory)
 * for agreement delivery, reminder, viewing, signing, and Document Vault filing
 * history, plus a test-mode Vault file verification registry.
 */

import { queryCloudflareD1, getLocalDbClient } from "../_core/d1Client";

export type AgreementDeliveryEventType =
  | "created"
  | "sent"
  | "reminder_sent"
  | "viewed"
  | "signed"
  | "filed_in_vault"
  | "voided";

export interface AgreementDeliveryEventRecord {
  id: number;
  agreementId: number;
  ownerId: number;
  eventType: AgreementDeliveryEventType;
  recipientEmail: string | null;
  summary: string;
  actorName: string | null;
  metadataJson: string | null;
  createdAt: string;
}

export interface InMemoryVaultFileRecord {
  id: number;
  agreementId: number;
  clientId: number;
  studentContactId: number | null;
  fileName: string;
  fileUrl: string;
  fileKey: string;
  fileSize: number;
  mimeType: string;
  createdAt: string;
}

const AGREEMENT_TABLES_DDL: string[] = [
  `CREATE TABLE IF NOT EXISTS agreement_templates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    description TEXT DEFAULT NULL,
    agreement_type TEXT NOT NULL DEFAULT 'service_agreement',
    content TEXT NOT NULL,
    merge_fields TEXT DEFAULT NULL,
    required_acknowledgments TEXT DEFAULT NULL,
    initials_required INTEGER NOT NULL DEFAULT 0,
    signature_config TEXT DEFAULT NULL,
    status TEXT NOT NULL DEFAULT 'active',
    version INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE INDEX IF NOT EXISTS agreement_templates_owner_idx ON agreement_templates(owner_id)`,
  `CREATE TABLE IF NOT EXISTS agreements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    template_id INTEGER DEFAULT NULL,
    owner_id INTEGER NOT NULL,
    client_id INTEGER NOT NULL,
    student_contact_id INTEGER DEFAULT NULL,
    service_id INTEGER DEFAULT NULL,
    plan_id INTEGER DEFAULT NULL,
    advocate_id INTEGER DEFAULT NULL,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Draft',
    sent_at TEXT DEFAULT NULL,
    viewed_at TEXT DEFAULT NULL,
    signed_at TEXT DEFAULT NULL,
    completed_at TEXT DEFAULT NULL,
    expires_at TEXT DEFAULT NULL,
    signer_name TEXT DEFAULT NULL,
    signer_ip TEXT DEFAULT NULL,
    user_agent TEXT DEFAULT NULL,
    signature_url TEXT DEFAULT NULL,
    signature_key TEXT DEFAULT NULL,
    initials_data TEXT DEFAULT NULL,
    acknowledgment_data TEXT DEFAULT NULL,
    merge_field_snapshot TEXT DEFAULT NULL,
    signed_pdf_url TEXT DEFAULT NULL,
    signed_pdf_key TEXT DEFAULT NULL,
    document_hash TEXT DEFAULT NULL,
    content_locked INTEGER NOT NULL DEFAULT 0,
    internal_notes TEXT DEFAULT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE INDEX IF NOT EXISTS agreements_owner_idx ON agreements(owner_id)`,
  `CREATE INDEX IF NOT EXISTS agreements_client_idx ON agreements(client_id)`,
  `CREATE INDEX IF NOT EXISTS agreements_student_idx ON agreements(student_contact_id)`,
  `CREATE TABLE IF NOT EXISTS agreement_signers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    agreement_id INTEGER NOT NULL,
    role TEXT NOT NULL DEFAULT 'client',
    name TEXT NOT NULL,
    email TEXT DEFAULT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    signed_at TEXT DEFAULT NULL,
    signature_url TEXT DEFAULT NULL,
    signature_key TEXT DEFAULT NULL,
    ip_address TEXT DEFAULT NULL,
    user_agent TEXT DEFAULT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE INDEX IF NOT EXISTS agreement_signers_agreement_idx ON agreement_signers(agreement_id)`,
  `CREATE TABLE IF NOT EXISTS agreement_delivery_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    agreement_id INTEGER NOT NULL,
    owner_id INTEGER NOT NULL,
    event_type TEXT NOT NULL,
    recipient_email TEXT DEFAULT NULL,
    summary TEXT NOT NULL,
    actor_name TEXT DEFAULT NULL,
    metadata_json TEXT DEFAULT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE INDEX IF NOT EXISTS idx_agreement_delivery_events_agreement
    ON agreement_delivery_events(agreement_id, created_at)`,
  `CREATE INDEX IF NOT EXISTS idx_agreement_delivery_events_owner
    ON agreement_delivery_events(owner_id, agreement_id)`,
];

function isVitestMemoryMode(): boolean {
  return (
    (process.env.NODE_ENV === "test" || Boolean(process.env.VITEST)) &&
    !(globalThis as any).__CF_ENV_DB__
  );
}

let tablesEnsured = false;
let cachedMaxEntityId = 100;

async function execDeliverySql(sql: string, params: unknown[] = []): Promise<any[]> {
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

export async function ensureAgreementTables(): Promise<number> {
  if (isVitestMemoryMode()) return cachedMaxEntityId;
  if (!tablesEnsured) {
    for (const ddl of AGREEMENT_TABLES_DDL) {
      try {
        await execDeliverySql(ddl);
      } catch (err) {
        console.warn("[AgreementDeliveryHistory] DDL warning:", err);
      }
    }
    try {
      const [maxTpl] = await execDeliverySql(`SELECT COALESCE(MAX(id), 0) AS m FROM agreement_templates`);
      const [maxAg] = await execDeliverySql(`SELECT COALESCE(MAX(id), 0) AS m FROM agreements`);
      const [maxSig] = await execDeliverySql(`SELECT COALESCE(MAX(id), 0) AS m FROM agreement_signers`);
      cachedMaxEntityId = Math.max(
        100,
        Number(maxTpl?.m ?? maxTpl?.[0] ?? 0),
        Number(maxAg?.m ?? maxAg?.[0] ?? 0),
        Number(maxSig?.m ?? maxSig?.[0] ?? 0)
      );
    } catch { }
    tablesEnsured = true;
  }
  return cachedMaxEntityId;
}

export async function ensureAgreementDeliveryHistoryTable(): Promise<void> {
  await ensureAgreementTables();
}

// ── In-Memory Stores (Vitest + write-through lookup) ─────────────────────────

let memEventSeq = 1;
let memVaultSeq = 5000;
const memEventsByAgreement = new Map<number, AgreementDeliveryEventRecord[]>();
export const inMemoryVaultFilesByAgreementId = new Map<number, InMemoryVaultFileRecord>();

export function __resetAgreementDeliveryHistoryForTests(): void {
  memEventSeq = 1;
  memVaultSeq = 5000;
  memEventsByAgreement.clear();
  inMemoryVaultFilesByAgreementId.clear();
}

export function registerInMemoryVaultFile(params: {
  agreementId: number;
  clientId: number;
  studentContactId?: number | null;
  fileName: string;
  fileUrl: string;
  fileKey: string;
  fileSize: number;
}): InMemoryVaultFileRecord {
  const rec: InMemoryVaultFileRecord = {
    id: memVaultSeq++,
    agreementId: params.agreementId,
    clientId: params.clientId,
    studentContactId: params.studentContactId ?? null,
    fileName: params.fileName,
    fileUrl: params.fileUrl,
    fileKey: params.fileKey,
    fileSize: params.fileSize,
    mimeType: "application/pdf",
    createdAt: new Date().toISOString(),
  };
  inMemoryVaultFilesByAgreementId.set(params.agreementId, rec);
  return rec;
}

function mapEventRow(row: any): AgreementDeliveryEventRecord {
  return {
    id: Number(row.id),
    agreementId: Number(row.agreement_id),
    ownerId: Number(row.owner_id),
    eventType: String(row.event_type) as AgreementDeliveryEventType,
    recipientEmail: row.recipient_email != null ? String(row.recipient_email) : null,
    summary: String(row.summary || ""),
    actorName: row.actor_name != null ? String(row.actor_name) : null,
    metadataJson: row.metadata_json != null ? String(row.metadata_json) : null,
    createdAt: String(row.created_at || new Date().toISOString()),
  };
}

export async function recordAgreementDeliveryEvent(params: {
  agreementId: number;
  ownerId: number;
  eventType: AgreementDeliveryEventType;
  recipientEmail?: string | null;
  summary: string;
  actorName?: string | null;
  metadata?: Record<string, unknown> | null;
}): Promise<AgreementDeliveryEventRecord> {
  const nowIso = new Date().toISOString();
  const metadataJson = params.metadata ? JSON.stringify(params.metadata) : null;

  const memRec: AgreementDeliveryEventRecord = {
    id: memEventSeq++,
    agreementId: params.agreementId,
    ownerId: params.ownerId,
    eventType: params.eventType,
    recipientEmail: params.recipientEmail ?? null,
    summary: params.summary,
    actorName: params.actorName ?? null,
    metadataJson,
    createdAt: nowIso,
  };
  const existing = memEventsByAgreement.get(params.agreementId) || [];
  existing.push(memRec);
  memEventsByAgreement.set(params.agreementId, existing);

  if (isVitestMemoryMode()) {
    return memRec;
  }

  try {
    await ensureAgreementDeliveryHistoryTable();
    await execDeliverySql(
      `INSERT INTO agreement_delivery_events (
        agreement_id, owner_id, event_type, recipient_email, summary, actor_name, metadata_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        params.agreementId,
        params.ownerId,
        params.eventType,
        params.recipientEmail ?? null,
        params.summary,
        params.actorName ?? null,
        metadataJson,
        nowIso,
      ]
    );
  } catch (err) {
    console.warn("[AgreementDeliveryHistory] Insert warning:", err);
  }

  return memRec;
}

export async function listAgreementDeliveryEvents(
  agreementId: number,
  ownerId: number
): Promise<AgreementDeliveryEventRecord[]> {
  if (isVitestMemoryMode()) {
    return (memEventsByAgreement.get(agreementId) || []).filter((e) => e.ownerId === ownerId);
  }

  try {
    await ensureAgreementDeliveryHistoryTable();
    const rows = await execDeliverySql(
      `SELECT * FROM agreement_delivery_events
       WHERE agreement_id = ? AND owner_id = ?
       ORDER BY created_at ASC, id ASC`,
      [agreementId, ownerId]
    );
    if (rows.length > 0) {
      return rows.map(mapEventRow);
    }
  } catch (err) {
    console.warn("[AgreementDeliveryHistory] Query warning:", err);
  }

  return (memEventsByAgreement.get(agreementId) || []).filter((e) => e.ownerId === ownerId);
}
