/**
 * server/db/stateComplaintForms.ts
 *
 * Core domain persistence for PG-020 · State Complaint Forms Reference Desk:
 * - Connects existing saved Georgia GaDOE PDF on first access (unverified / Awaiting review).
 * - Ranks up to 5 "Frequently used" states from actual team usage + real CRM complaint drafts.
 * - Manages all 50 states, state-level official sources (before any file is uploaded),
 *   multi-form records per state, separate link availability checks, and human verification.
 */

import {
  DEFAULT_REVIEW_INTERVAL_DAYS,
  US_50_STATES,
  buildStateFormVersionUrl,
  computeFormAttentionReasons,
  computeFormStatus,
  computeStateAggregateStatus,
  getUsState50,
  normalizeStateCode50,
  type LinkCheckStatus,
  type StateComplaintFormRecord,
  type StateDetailPayload,
  type StateDirectoryEntry,
  type StateFormVersionRecord,
  type StateSourceRecord,
} from "../../shared/stateComplaintForms";
import {
  BUILTIN_GADOE_STORAGE_KEY,
  MAX_STATE_FORM_UPLOAD_BYTES,
  ensureStateComplaintFormsTables,
  execScfSql,
  generateVersionPublicId,
  getBuiltInGadoePdfSize,
  isScfVitestMemoryMode,
  normalizeOptionalHttpUrl,
  persistStateFormBinary,
  probeExternalFormUrl,
  sanitizeFormFileName,
  scfMem,
  type RawFormRow,
} from "./stateComplaintFormsStorage";

export { resetStateComplaintFormsMemory as __resetStateComplaintFormsForTests } from "./stateComplaintFormsStorage";

// ── Row Mappers ──────────────────────────────────────────────────────────────

function asLinkStatus(raw?: unknown): LinkCheckStatus {
  const s = String(raw || "unchecked");
  if (s === "reachable" || s === "broken") return s;
  return "unchecked";
}

export function mapVersionRow(r: any): StateFormVersionRecord {
  const publicId = String(r.public_id);
  return {
    id: Number(r.id),
    publicId,
    formId: Number(r.form_id),
    stateCode: String(r.state_code).toUpperCase(),
    versionNumber: Number(r.version_number || 1),
    status: (r.status || "active") as StateFormVersionRecord["status"],
    fileName: String(r.file_name || "state-complaint-form.pdf"),
    mimeType: String(r.mime_type || "application/pdf"),
    fileSize: Number(r.file_size || 0),
    storageKey: String(r.storage_key || ""),
    fileUrl: buildStateFormVersionUrl(publicId),
    officialWebpageUrlSnapshot: r.official_webpage_url_snapshot ? String(r.official_webpage_url_snapshot) : null,
    directDownloadUrlSnapshot: r.direct_download_url_snapshot ? String(r.direct_download_url_snapshot) : null,
    issuingAgencySnapshot: r.issuing_agency_snapshot ? String(r.issuing_agency_snapshot) : null,
    uploadedByUserId: r.uploaded_by_user_id != null ? Number(r.uploaded_by_user_id) : null,
    uploadedByName: r.uploaded_by_name ? String(r.uploaded_by_name) : null,
    uploadedAt: String(r.uploaded_at || new Date().toISOString()),
    verifiedByUserId: r.verified_by_user_id != null ? Number(r.verified_by_user_id) : null,
    verifiedByName: r.verified_by_name ? String(r.verified_by_name) : null,
    verifiedAt: r.verified_at ? String(r.verified_at) : null,
    publishedAt: r.published_at ? String(r.published_at) : null,
    replacedAt: r.replaced_at ? String(r.replaced_at) : null,
    notes: r.notes ? String(r.notes) : null,
  };
}

export function mapRawFormRow(r: any): RawFormRow {
  return {
    id: Number(r.id),
    stateCode: String(r.state_code).toUpperCase(),
    title: String(r.title || "State Complaint Form"),
    issuingAgency: String(r.issuing_agency || "State Education Agency"),
    officialWebpageUrl: r.official_webpage_url ? String(r.official_webpage_url) : null,
    directDownloadUrl: r.direct_download_url ? String(r.direct_download_url) : null,
    webpageLinkStatus: asLinkStatus(r.webpage_link_status),
    webpageLinkCheckedAt: r.webpage_link_checked_at ? String(r.webpage_link_checked_at) : null,
    webpageLinkHttpStatus: r.webpage_link_http_status != null ? Number(r.webpage_link_http_status) : null,
    downloadLinkStatus: asLinkStatus(r.download_link_status),
    downloadLinkCheckedAt: r.download_link_checked_at ? String(r.download_link_checked_at) : null,
    downloadLinkHttpStatus: r.download_link_http_status != null ? Number(r.download_link_http_status) : null,
    currentVersionId: r.current_version_id != null ? Number(r.current_version_id) : null,
    stagedVersionId: r.staged_version_id != null ? Number(r.staged_version_id) : null,
    reviewIntervalDays: Number(r.review_interval_days || DEFAULT_REVIEW_INTERVAL_DAYS),
    reviewDueAt: r.review_due_at ? String(r.review_due_at) : null,
    createdAt: String(r.created_at || new Date().toISOString()),
    updatedAt: String(r.updated_at || new Date().toISOString()),
  };
}

export function mapStateSourceRow(r: any): StateSourceRecord {
  return {
    stateCode: String(r.state_code).toUpperCase(),
    issuingAgency: String(r.issuing_agency || ""),
    officialWebpageUrl: r.official_webpage_url ? String(r.official_webpage_url) : null,
    directDownloadUrl: r.direct_download_url ? String(r.direct_download_url) : null,
    webpageLinkStatus: asLinkStatus(r.webpage_link_status),
    webpageLinkCheckedAt: r.webpage_link_checked_at ? String(r.webpage_link_checked_at) : null,
    webpageLinkHttpStatus: r.webpage_link_http_status != null ? Number(r.webpage_link_http_status) : null,
    downloadLinkStatus: asLinkStatus(r.download_link_status),
    downloadLinkCheckedAt: r.download_link_checked_at ? String(r.download_link_checked_at) : null,
    downloadLinkHttpStatus: r.download_link_http_status != null ? Number(r.download_link_http_status) : null,
    updatedByName: r.updated_by_name ? String(r.updated_by_name) : null,
    updatedAt: r.updated_at ? String(r.updated_at) : null,
  };
}

export function hydrateFormRecord(
  raw: RawFormRow,
  versions: StateFormVersionRecord[],
  nowMs: number = Date.now()
): StateComplaintFormRecord {
  const currentVersion =
    raw.currentVersionId != null
      ? versions.find((v) => v.id === raw.currentVersionId) ?? null
      : null;
  const stagedVersion =
    raw.stagedVersionId != null
      ? versions.find((v) => v.id === raw.stagedVersionId && v.status === "staged") ?? null
      : null;
  const historyVersions = versions
    .filter((v) => v.status === "active" || v.status === "archived")
    .sort((a, b) => b.versionNumber - a.versionNumber);

  const attentionReasons = computeFormAttentionReasons(
    {
      id: raw.id,
      title: raw.title,
      webpageLinkStatus: raw.webpageLinkStatus,
      downloadLinkStatus: raw.downloadLinkStatus,
      reviewDueAt: raw.reviewDueAt,
      reviewIntervalDays: raw.reviewIntervalDays,
      currentVersion,
    },
    nowMs
  );

  const status = computeFormStatus(Boolean(currentVersion), attentionReasons);

  return {
    ...raw,
    currentVersion,
    stagedVersion,
    historyVersions,
    status,
    attentionReasons,
  };
}

// ── Seed Existing Saved Form (Georgia GaDOE PDF on disk) ─────────────────────

let dbSeedPromise: Promise<void> | null = null;

export async function ensureSeededExistingStateForms(): Promise<void> {
  const gaMeta = getUsState50("GA")!;
  const gaWebpage =
    "https://www.gadoe.org/Curriculum-Instruction-and-Assessment/Special-Education-Services/Pages/Dispute-Resolution.aspx";

  if (isScfVitestMemoryMode()) {
    if (scfMem.seeded) return;
    scfMem.seeded = true;
    const nowIso = new Date().toISOString();
    const formId = scfMem.formSeq++;
    const versionId = scfMem.versionSeq++;
    const publicId = "scf_ga_gadoe_v1_builtin";

    const version: StateFormVersionRecord = {
      id: versionId,
      publicId,
      formId,
      stateCode: "GA",
      versionNumber: 1,
      status: "active",
      fileName: "gadoe-formal-complaint-form.pdf",
      mimeType: "application/pdf",
      fileSize: getBuiltInGadoePdfSize(),
      storageKey: BUILTIN_GADOE_STORAGE_KEY,
      fileUrl: buildStateFormVersionUrl(publicId),
      officialWebpageUrlSnapshot: gaWebpage,
      directDownloadUrlSnapshot: null,
      issuingAgencySnapshot: gaMeta.defaultAgencyName,
      uploadedByUserId: null,
      uploadedByName: "Waypoint CRM Built-In",
      uploadedAt: nowIso,
      verifiedByUserId: null,
      verifiedByName: null,
      verifiedAt: null,
      publishedAt: nowIso,
      replacedAt: null,
      notes: "Existing Georgia GaDOE Special Education Formal Complaint Form (Revised September 2020).",
    };

    const form: RawFormRow = {
      id: formId,
      stateCode: "GA",
      title: "Special Education Formal Complaint Form",
      issuingAgency: gaMeta.defaultAgencyName,
      officialWebpageUrl: gaWebpage,
      directDownloadUrl: null,
      webpageLinkStatus: "unchecked",
      webpageLinkCheckedAt: null,
      webpageLinkHttpStatus: null,
      downloadLinkStatus: "unchecked",
      downloadLinkCheckedAt: null,
      downloadLinkHttpStatus: null,
      currentVersionId: versionId,
      stagedVersionId: null,
      reviewIntervalDays: DEFAULT_REVIEW_INTERVAL_DAYS,
      reviewDueAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    scfMem.formsById.set(formId, form);
    scfMem.versionsById.set(versionId, version);
    scfMem.versionsByPublicId.set(publicId, version);
    scfMem.sourcesByState.set("GA", {
      stateCode: "GA",
      issuingAgency: gaMeta.defaultAgencyName,
      officialWebpageUrl: gaWebpage,
      directDownloadUrl: null,
      webpageLinkStatus: "unchecked",
      webpageLinkCheckedAt: null,
      webpageLinkHttpStatus: null,
      downloadLinkStatus: "unchecked",
      downloadLinkCheckedAt: null,
      downloadLinkHttpStatus: null,
      updatedByName: "Waypoint CRM Built-In",
      updatedAt: nowIso,
    });
    return;
  }

  await ensureStateComplaintFormsTables();
  if (!dbSeedPromise) {
    dbSeedPromise = (async () => {
      try {
        const existingGa = await execScfSql(
          `SELECT id FROM state_complaint_forms WHERE state_code = 'GA' LIMIT 1`
        );
        if (existingGa.length > 0) return;

        const nowIso = new Date().toISOString();
        const publicId = "scf_ga_gadoe_v1_builtin";
        const fileSize = getBuiltInGadoePdfSize();

        await execScfSql(
          `INSERT INTO state_complaint_state_sources (
            state_code, issuing_agency, official_webpage_url, direct_download_url, updated_by_name, updated_at
          ) VALUES ('GA', ?, ?, NULL, 'Waypoint CRM Built-In', ?)
          ON CONFLICT(state_code) DO NOTHING`,
          [gaMeta.defaultAgencyName, gaWebpage, nowIso]
        );

        await execScfSql(
          `INSERT INTO state_complaint_forms (
            state_code, title, issuing_agency, official_webpage_url, direct_download_url,
            review_interval_days, created_at, updated_at
          ) VALUES ('GA', ?, ?, ?, NULL, ?, ?, ?)`,
          [
            "Special Education Formal Complaint Form",
            gaMeta.defaultAgencyName,
            gaWebpage,
            DEFAULT_REVIEW_INTERVAL_DAYS,
            nowIso,
            nowIso,
          ]
        );

        const formRows = await execScfSql(
          `SELECT id FROM state_complaint_forms WHERE state_code = 'GA' ORDER BY id ASC LIMIT 1`
        );
        if (formRows.length === 0) return;
        const formId = Number(formRows[0].id);

        await execScfSql(
          `INSERT INTO state_complaint_form_versions (
            public_id, form_id, state_code, version_number, status, file_name, mime_type, file_size,
            storage_key, official_webpage_url_snapshot, direct_download_url_snapshot, issuing_agency_snapshot,
            uploaded_by_name, uploaded_at, published_at, notes
          ) VALUES (?, ?, 'GA', 1, 'active', 'gadoe-formal-complaint-form.pdf', 'application/pdf', ?, ?, ?, NULL, ?, 'Waypoint CRM Built-In', ?, ?, ?)
          ON CONFLICT(public_id) DO NOTHING`,
          [
            publicId,
            formId,
            fileSize,
            BUILTIN_GADOE_STORAGE_KEY,
            gaWebpage,
            gaMeta.defaultAgencyName,
            nowIso,
            nowIso,
            "Existing Georgia GaDOE Special Education Formal Complaint Form (Revised September 2020).",
          ]
        );

        const verRows = await execScfSql(
          `SELECT id FROM state_complaint_form_versions WHERE public_id = ? LIMIT 1`,
          [publicId]
        );
        if (verRows.length > 0) {
          await execScfSql(
            `UPDATE state_complaint_forms SET current_version_id = ?, updated_at = ? WHERE id = ?`,
            [Number(verRows[0].id), nowIso, formId]
          );
        }
      } catch (err) {
        console.warn("[StateComplaintForms] Seed check warning:", err);
        dbSeedPromise = null;
      }
    })();
  }
  await dbSeedPromise;
}

// ── Real Team Usage Aggregation (Usage Events + Real CRM Drafts) ─────────────

async function collectRealTeamStateUsage(): Promise<
  Map<string, { count: number; lastUsedAt: string | null }>
> {
  const usageMap = new Map<string, { count: number; lastUsedAt: string | null }>();
  const bump = (rawCode?: string | null, at?: string | null, weight = 1) => {
    const code = normalizeStateCode50(rawCode);
    if (!code) return;
    const existing = usageMap.get(code) ?? { count: 0, lastUsedAt: null };
    existing.count += weight;
    if (at && (!existing.lastUsedAt || String(at) > existing.lastUsedAt)) {
      existing.lastUsedAt = String(at);
    }
    usageMap.set(code, existing);
  };

  if (isScfVitestMemoryMode()) {
    for (const ev of scfMem.usageEvents) {
      bump(ev.stateCode, ev.createdAt, 1);
    }
    return usageMap;
  }

  await ensureStateComplaintFormsTables();

  // 1. Explicit team usage events from PG-020 State Complaint Forms & Drafts
  try {
    const rows = await execScfSql(
      `SELECT state_code, COUNT(*) as cnt, MAX(created_at) as last_used
       FROM state_complaint_form_usage
       GROUP BY state_code`
    );
    for (const r of rows) {
      bump(r.state_code, r.last_used, Number(r.cnt || 0));
    }
  } catch {}

  // 2. Real CRM complaint drafts (complaint_drafts table)
  try {
    const draftRows = await execScfSql(
      `SELECT draft_json, updated_at FROM complaint_drafts`
    );
    for (const r of draftRows) {
      try {
        const parsed = JSON.parse(String(r.draft_json || "{}"));
        const stateCode =
          parsed?.stateCode ||
          parsed?.formState?.stateCode ||
          parsed?.caseDetails?.state ||
          null;
        if (stateCode) {
          bump(stateCode, r.updated_at ? String(r.updated_at) : null, 1);
        }
      } catch {}
    }
  } catch {}

  // 3. Real case form attachments
  try {
    const linkRows = await execScfSql(
      `SELECT state_code, COUNT(*) as cnt, MAX(attached_at) as last_used
       FROM state_complaint_case_form_links
       GROUP BY state_code`
    );
    for (const r of linkRows) {
      bump(r.state_code, r.last_used, Number(r.cnt || 0));
    }
  } catch {}

  return usageMap;
}

export async function recordStateFormUsage(params: {
  stateCode: string;
  formId?: number | null;
  action?: string;
  userId?: number | null;
}): Promise<void> {
  const code = normalizeStateCode50(params.stateCode);
  if (!code) return;
  const nowIso = new Date().toISOString();
  const action = String(params.action || "view_state").slice(0, 48);

  if (isScfVitestMemoryMode()) {
    scfMem.usageEvents.push({
      stateCode: code,
      formId: params.formId ?? null,
      action,
      userId: params.userId ?? null,
      createdAt: nowIso,
    });
    return;
  }

  await ensureStateComplaintFormsTables();
  await execScfSql(
    `INSERT INTO state_complaint_form_usage (state_code, form_id, action, user_id, created_at)
     VALUES (?, ?, ?, ?, ?)`,
    [code, params.formId ?? null, action, params.userId ?? null, nowIso]
  );
}

// ── Directory & State Detail Queries ─────────────────────────────────────────

export async function getStateComplaintFormsDirectory(
  nowMs: number = Date.now()
): Promise<{
  states: StateDirectoryEntry[];
  frequentlyUsed: StateDirectoryEntry[];
  needsAttentionCount: number;
}> {
  await ensureSeededExistingStateForms();

  let allRawForms: RawFormRow[] = [];
  let allVersions: StateFormVersionRecord[] = [];
  const sourceByState = new Map<string, StateSourceRecord>();

  if (isScfVitestMemoryMode()) {
    allRawForms = Array.from(scfMem.formsById.values());
    allVersions = Array.from(scfMem.versionsById.values());
    for (const [k, v] of Array.from(scfMem.sourcesByState.entries())) {
      sourceByState.set(k, v);
    }
  } else {
    const [formRows, verRows, srcRows] = await Promise.all([
      execScfSql(`SELECT * FROM state_complaint_forms ORDER BY state_code ASC, id ASC`),
      execScfSql(`SELECT * FROM state_complaint_form_versions ORDER BY form_id ASC, version_number DESC`),
      execScfSql(`SELECT * FROM state_complaint_state_sources`),
    ]);
    allRawForms = formRows.map(mapRawFormRow);
    allVersions = verRows.map(mapVersionRow);
    for (const r of srcRows) {
      const mapped = mapStateSourceRow(r);
      sourceByState.set(mapped.stateCode, mapped);
    }
  }

  const versionsByFormId = new Map<number, StateFormVersionRecord[]>();
  for (const v of allVersions) {
    const arr = versionsByFormId.get(v.formId) ?? [];
    arr.push(v);
    versionsByFormId.set(v.formId, arr);
  }

  const formsByState = new Map<string, StateComplaintFormRecord[]>();
  for (const raw of allRawForms) {
    const hydrated = hydrateFormRecord(raw, versionsByFormId.get(raw.id) ?? [], nowMs);
    const arr = formsByState.get(raw.stateCode) ?? [];
    arr.push(hydrated);
    formsByState.set(raw.stateCode, arr);
  }

  const usageMap = await collectRealTeamStateUsage();

  const states: StateDirectoryEntry[] = US_50_STATES.map((st) => {
    const stateForms = formsByState.get(st.code) ?? [];
    const stateSource = sourceByState.get(st.code) ?? null;
    const agg = computeStateAggregateStatus({ forms: stateForms, stateSource });
    const usage = usageMap.get(st.code);
    return {
      code: st.code,
      name: st.name,
      defaultAgencyName: stateSource?.issuingAgency || st.defaultAgencyName,
      status: agg.status,
      statusLabel: agg.statusLabel,
      needsAttention: agg.needsAttention,
      attentionReasons: agg.attentionReasons,
      formCount: stateForms.length,
      usageCount: usage?.count ?? 0,
      lastUsedAt: usage?.lastUsedAt ?? null,
      hasStagedReplacement: stateForms.some((f) => Boolean(f.stagedVersion)),
    };
  });

  // Up to 5 frequently used states ranked strictly by real team usage
  const frequentlyUsed = [...states]
    .filter((s) => s.usageCount > 0)
    .sort((a, b) => {
      if (b.usageCount !== a.usageCount) return b.usageCount - a.usageCount;
      if (a.lastUsedAt && b.lastUsedAt && b.lastUsedAt !== a.lastUsedAt) {
        return b.lastUsedAt.localeCompare(a.lastUsedAt);
      }
      return a.name.localeCompare(b.name);
    })
    .slice(0, 5);

  const needsAttentionCount = states.filter((s) => s.needsAttention).length;

  return { states, frequentlyUsed, needsAttentionCount };
}

export async function getStateComplaintFormsDetail(
  stateCodeInput: string,
  nowMs: number = Date.now()
): Promise<StateDetailPayload> {
  await ensureSeededExistingStateForms();
  const state = getUsState50(stateCodeInput);
  if (!state) {
    throw new Error(`Unknown U.S. state code: ${stateCodeInput}`);
  }

  let rawForms: RawFormRow[] = [];
  let versions: StateFormVersionRecord[] = [];
  let storedSource: StateSourceRecord | null = null;

  if (isScfVitestMemoryMode()) {
    rawForms = Array.from(scfMem.formsById.values())
      .filter((f) => f.stateCode === state.code)
      .sort((a, b) => a.id - b.id);
    const ids = new Set(rawForms.map((f) => f.id));
    versions = Array.from(scfMem.versionsById.values()).filter((v) => ids.has(v.formId));
    storedSource = scfMem.sourcesByState.get(state.code) ?? null;
  } else {
    const [formRows, verRows, srcRows] = await Promise.all([
      execScfSql(
        `SELECT * FROM state_complaint_forms WHERE state_code = ? ORDER BY id ASC`,
        [state.code]
      ),
      execScfSql(
        `SELECT * FROM state_complaint_form_versions WHERE state_code = ? ORDER BY form_id ASC, version_number DESC`,
        [state.code]
      ),
      execScfSql(
        `SELECT * FROM state_complaint_state_sources WHERE state_code = ? LIMIT 1`,
        [state.code]
      ),
    ]);
    rawForms = formRows.map(mapRawFormRow);
    versions = verRows.map(mapVersionRow);
    storedSource = srcRows.length > 0 ? mapStateSourceRow(srcRows[0]) : null;
  }

  const versionsByFormId = new Map<number, StateFormVersionRecord[]>();
  for (const v of versions) {
    const arr = versionsByFormId.get(v.formId) ?? [];
    arr.push(v);
    versionsByFormId.set(v.formId, arr);
  }

  const forms = rawForms.map((raw) =>
    hydrateFormRecord(raw, versionsByFormId.get(raw.id) ?? [], nowMs)
  );

  const stateSource: StateSourceRecord = storedSource ?? {
    stateCode: state.code,
    issuingAgency: state.defaultAgencyName,
    officialWebpageUrl: state.defaultOfficialWebpageUrl,
    directDownloadUrl: null,
    webpageLinkStatus: "unchecked",
    webpageLinkCheckedAt: null,
    webpageLinkHttpStatus: null,
    downloadLinkStatus: "unchecked",
    downloadLinkCheckedAt: null,
    downloadLinkHttpStatus: null,
    updatedByName: null,
    updatedAt: null,
  };

  const agg = computeStateAggregateStatus({ forms, stateSource });
  const usageMap = await collectRealTeamStateUsage();
  const usage = usageMap.get(state.code);

  return {
    state,
    status: agg.status,
    statusLabel: agg.statusLabel,
    needsAttention: agg.needsAttention,
    attentionReasons: agg.attentionReasons,
    stateSource,
    forms,
    usageCount: usage?.count ?? 0,
    lastUsedAt: usage?.lastUsedAt ?? null,
  };
}

export {
  saveStateOfficialSource,
  createStateComplaintForm,
  updateStateComplaintFormMeta,
  checkStateFormSourceLinks,
  verifyCurrentStateFormCopy,
} from "./stateComplaintFormsMutations";
