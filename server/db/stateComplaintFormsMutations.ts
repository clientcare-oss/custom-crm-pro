/**
 * server/db/stateComplaintFormsMutations.ts
 *
 * Official source CRUD, multi-form creation, source metadata editing,
 * independent link-availability checking, and human verification for
 * PG-020 · State Complaint Forms Reference Desk.
 */

import {
  DEFAULT_REVIEW_INTERVAL_DAYS,
  buildStateFormVersionUrl,
  getUsState50,
  type LinkCheckStatus,
  type StateComplaintFormRecord,
  type StateFormVersionRecord,
  type StateSourceRecord,
} from "../../shared/stateComplaintForms";
import {
  MAX_STATE_FORM_UPLOAD_BYTES,
  execScfSql,
  generateVersionPublicId,
  isScfVitestMemoryMode,
  normalizeOptionalHttpUrl,
  persistStateFormBinary,
  probeExternalFormUrl,
  sanitizeFormFileName,
  scfMem,
  type RawFormRow,
} from "./stateComplaintFormsStorage";
import {
  ensureSeededExistingStateForms,
  getStateComplaintFormsDetail,
  hydrateFormRecord,
  mapRawFormRow,
  mapStateSourceRow,
  mapVersionRow,
  recordStateFormUsage,
} from "./stateComplaintForms";

export async function saveStateOfficialSource(params: {
  stateCode: string;
  issuingAgency: string;
  officialWebpageUrl?: string | null;
  directDownloadUrl?: string | null;
  webpageLinkStatus?: LinkCheckStatus;
  downloadLinkStatus?: LinkCheckStatus;
  userId?: number | null;
  userName?: string | null;
}): Promise<StateSourceRecord> {
  await ensureSeededExistingStateForms();
  const state = getUsState50(params.stateCode);
  if (!state) throw new Error(`Unknown U.S. state code: ${params.stateCode}`);

  const issuingAgency = String(params.issuingAgency || state.defaultAgencyName).trim().slice(0, 220);
  const webpageUrl = normalizeOptionalHttpUrl(params.officialWebpageUrl);
  const downloadUrl = normalizeOptionalHttpUrl(params.directDownloadUrl);
  const nowIso = new Date().toISOString();

  if (isScfVitestMemoryMode()) {
    const prev = scfMem.sourcesByState.get(state.code);
    const webChanged = prev?.officialWebpageUrl !== webpageUrl;
    const dlChanged = prev?.directDownloadUrl !== downloadUrl;
    const next: StateSourceRecord = {
      stateCode: state.code,
      issuingAgency,
      officialWebpageUrl: webpageUrl,
      directDownloadUrl: downloadUrl,
      webpageLinkStatus:
        params.webpageLinkStatus ?? (webChanged ? "unchecked" : prev?.webpageLinkStatus ?? "unchecked"),
      webpageLinkCheckedAt:
        params.webpageLinkStatus ? nowIso : webChanged ? null : prev?.webpageLinkCheckedAt ?? null,
      webpageLinkHttpStatus: webChanged ? null : prev?.webpageLinkHttpStatus ?? null,
      downloadLinkStatus:
        params.downloadLinkStatus ?? (dlChanged ? "unchecked" : prev?.downloadLinkStatus ?? "unchecked"),
      downloadLinkCheckedAt:
        params.downloadLinkStatus ? nowIso : dlChanged ? null : prev?.downloadLinkCheckedAt ?? null,
      downloadLinkHttpStatus: dlChanged ? null : prev?.downloadLinkHttpStatus ?? null,
      updatedByName: params.userName ?? null,
      updatedAt: nowIso,
    };
    scfMem.sourcesByState.set(state.code, next);
    return next;
  }

  const existingRows = await execScfSql(
    `SELECT * FROM state_complaint_state_sources WHERE state_code = ? LIMIT 1`,
    [state.code]
  );
  const prev = existingRows.length > 0 ? mapStateSourceRow(existingRows[0]) : null;
  const webChanged = prev?.officialWebpageUrl !== webpageUrl;
  const dlChanged = prev?.directDownloadUrl !== downloadUrl;
  const nextWebStatus =
    params.webpageLinkStatus ?? (webChanged ? "unchecked" : prev?.webpageLinkStatus ?? "unchecked");
  const nextWebChecked =
    params.webpageLinkStatus ? nowIso : webChanged ? null : prev?.webpageLinkCheckedAt ?? null;
  const nextDlStatus =
    params.downloadLinkStatus ?? (dlChanged ? "unchecked" : prev?.downloadLinkStatus ?? "unchecked");
  const nextDlChecked =
    params.downloadLinkStatus ? nowIso : dlChanged ? null : prev?.downloadLinkCheckedAt ?? null;

  await execScfSql(
    `INSERT INTO state_complaint_state_sources (
      state_code, issuing_agency, official_webpage_url, direct_download_url,
      webpage_link_status, webpage_link_checked_at, download_link_status, download_link_checked_at,
      updated_by_user_id, updated_by_name, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(state_code) DO UPDATE SET
      issuing_agency = excluded.issuing_agency,
      official_webpage_url = excluded.official_webpage_url,
      direct_download_url = excluded.direct_download_url,
      webpage_link_status = excluded.webpage_link_status,
      webpage_link_checked_at = excluded.webpage_link_checked_at,
      download_link_status = excluded.download_link_status,
      download_link_checked_at = excluded.download_link_checked_at,
      updated_by_user_id = excluded.updated_by_user_id,
      updated_by_name = excluded.updated_by_name,
      updated_at = excluded.updated_at`,
    [
      state.code,
      issuingAgency,
      webpageUrl,
      downloadUrl,
      nextWebStatus,
      nextWebChecked,
      nextDlStatus,
      nextDlChecked,
      params.userId ?? null,
      params.userName ?? null,
      nowIso,
    ]
  );

  const saved = await execScfSql(
    `SELECT * FROM state_complaint_state_sources WHERE state_code = ? LIMIT 1`,
    [state.code]
  );
  return mapStateSourceRow(saved[0]);
}

export async function createStateComplaintForm(params: {
  stateCode: string;
  title: string;
  issuingAgency?: string | null;
  officialWebpageUrl?: string | null;
  directDownloadUrl?: string | null;
  file?: { fileName: string; mimeType: string; data: Buffer } | null;
  notes?: string | null;
  userId?: number | null;
  userName?: string | null;
}): Promise<StateComplaintFormRecord> {
  await ensureSeededExistingStateForms();
  const state = getUsState50(params.stateCode);
  if (!state) throw new Error(`Unknown U.S. state code: ${params.stateCode}`);

  const title = String(params.title || "State Complaint Form").trim().slice(0, 200);
  if (!title) throw new Error("Form title is required.");

  const detail = await getStateComplaintFormsDetail(state.code);
  const issuingAgency = String(
    params.issuingAgency?.trim() || detail.stateSource.issuingAgency || state.defaultAgencyName
  ).slice(0, 220);
  const webpageUrl =
    params.officialWebpageUrl !== undefined
      ? normalizeOptionalHttpUrl(params.officialWebpageUrl)
      : detail.stateSource.officialWebpageUrl;
  const downloadUrl =
    params.directDownloadUrl !== undefined
      ? normalizeOptionalHttpUrl(params.directDownloadUrl)
      : detail.stateSource.directDownloadUrl;

  if (params.file && params.file.data.length > MAX_STATE_FORM_UPLOAD_BYTES) {
    throw new Error("Uploaded form exceeds the 20 MB maximum file size.");
  }

  const nowIso = new Date().toISOString();
  await saveStateOfficialSource({
    stateCode: state.code,
    issuingAgency,
    officialWebpageUrl: webpageUrl,
    directDownloadUrl: downloadUrl,
    userId: params.userId,
    userName: params.userName,
  });

  if (isScfVitestMemoryMode()) {
    const formId = scfMem.formSeq++;
    let currentVersion: StateFormVersionRecord | null = null;
    if (params.file) {
      const versionId = scfMem.versionSeq++;
      const publicId = generateVersionPublicId(state.code);
      const safeName = sanitizeFormFileName(params.file.fileName);
      const storageKey = `state-complaint-forms/${state.code.toLowerCase()}/${publicId}-${safeName}`;
      await persistStateFormBinary({
        storageKey,
        publicId,
        data: params.file.data,
        mimeType: params.file.mimeType || "application/pdf",
      });
      currentVersion = {
        id: versionId,
        publicId,
        formId,
        stateCode: state.code,
        versionNumber: 1,
        status: "active",
        fileName: safeName,
        mimeType: params.file.mimeType || "application/pdf",
        fileSize: params.file.data.length,
        storageKey,
        fileUrl: buildStateFormVersionUrl(publicId),
        officialWebpageUrlSnapshot: webpageUrl,
        directDownloadUrlSnapshot: downloadUrl,
        issuingAgencySnapshot: issuingAgency,
        uploadedByUserId: params.userId ?? null,
        uploadedByName: params.userName ?? null,
        uploadedAt: nowIso,
        verifiedByUserId: null,
        verifiedByName: null,
        verifiedAt: null,
        publishedAt: nowIso,
        replacedAt: null,
        notes: params.notes?.trim() || null,
      };
      scfMem.versionsById.set(versionId, currentVersion);
      scfMem.versionsByPublicId.set(publicId, currentVersion);
    }

    const raw: RawFormRow = {
      id: formId,
      stateCode: state.code,
      title,
      issuingAgency,
      officialWebpageUrl: webpageUrl,
      directDownloadUrl: downloadUrl,
      webpageLinkStatus: "unchecked",
      webpageLinkCheckedAt: null,
      webpageLinkHttpStatus: null,
      downloadLinkStatus: "unchecked",
      downloadLinkCheckedAt: null,
      downloadLinkHttpStatus: null,
      currentVersionId: currentVersion?.id ?? null,
      stagedVersionId: null,
      reviewIntervalDays: DEFAULT_REVIEW_INTERVAL_DAYS,
      reviewDueAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    scfMem.formsById.set(formId, raw);
    await recordStateFormUsage({ stateCode: state.code, formId, action: "create_form", userId: params.userId });
    return hydrateFormRecord(raw, currentVersion ? [currentVersion] : []);
  }

  await execScfSql(
    `INSERT INTO state_complaint_forms (
      state_code, title, issuing_agency, official_webpage_url, direct_download_url,
      review_interval_days, created_by_user_id, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      state.code,
      title,
      issuingAgency,
      webpageUrl,
      downloadUrl,
      DEFAULT_REVIEW_INTERVAL_DAYS,
      params.userId ?? null,
      nowIso,
      nowIso,
    ]
  );

  const insertedForms = await execScfSql(
    `SELECT * FROM state_complaint_forms WHERE state_code = ? ORDER BY id DESC LIMIT 1`,
    [state.code]
  );
  const rawForm = mapRawFormRow(insertedForms[0]);

  const versions: StateFormVersionRecord[] = [];
  if (params.file) {
    const publicId = generateVersionPublicId(state.code);
    const safeName = sanitizeFormFileName(params.file.fileName);
    const storageKey = `state-complaint-forms/${state.code.toLowerCase()}/${publicId}-${safeName}`;
    await persistStateFormBinary({
      storageKey,
      publicId,
      data: params.file.data,
      mimeType: params.file.mimeType || "application/pdf",
    });

    await execScfSql(
      `INSERT INTO state_complaint_form_versions (
        public_id, form_id, state_code, version_number, status, file_name, mime_type, file_size,
        storage_key, official_webpage_url_snapshot, direct_download_url_snapshot, issuing_agency_snapshot,
        uploaded_by_user_id, uploaded_by_name, uploaded_at, published_at, notes
      ) VALUES (?, ?, ?, 1, 'active', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        publicId,
        rawForm.id,
        state.code,
        safeName,
        params.file.mimeType || "application/pdf",
        params.file.data.length,
        storageKey,
        webpageUrl,
        downloadUrl,
        issuingAgency,
        params.userId ?? null,
        params.userName ?? null,
        nowIso,
        nowIso,
        params.notes?.trim() || null,
      ]
    );

    const verRows = await execScfSql(
      `SELECT * FROM state_complaint_form_versions WHERE public_id = ? LIMIT 1`,
      [publicId]
    );
    const ver = mapVersionRow(verRows[0]);
    versions.push(ver);
    rawForm.currentVersionId = ver.id;
    await execScfSql(
      `UPDATE state_complaint_forms SET current_version_id = ?, updated_at = ? WHERE id = ?`,
      [ver.id, nowIso, rawForm.id]
    );
  }

  await recordStateFormUsage({ stateCode: state.code, formId: rawForm.id, action: "create_form", userId: params.userId });
  return hydrateFormRecord(rawForm, versions);
}

export async function updateStateComplaintFormMeta(params: {
  formId: number;
  title?: string;
  issuingAgency?: string;
  officialWebpageUrl?: string | null;
  directDownloadUrl?: string | null;
  webpageLinkStatus?: LinkCheckStatus;
  downloadLinkStatus?: LinkCheckStatus;
  reviewIntervalDays?: number;
  reviewDueAt?: string | null;
  userId?: number | null;
  userName?: string | null;
}): Promise<StateComplaintFormRecord> {
  await ensureSeededExistingStateForms();
  const nowIso = new Date().toISOString();

  if (isScfVitestMemoryMode()) {
    const existing = scfMem.formsById.get(params.formId);
    if (!existing) throw new Error("State complaint form not found.");
    const nextWebUrl =
      params.officialWebpageUrl !== undefined
        ? normalizeOptionalHttpUrl(params.officialWebpageUrl)
        : existing.officialWebpageUrl;
    const nextDlUrl =
      params.directDownloadUrl !== undefined
        ? normalizeOptionalHttpUrl(params.directDownloadUrl)
        : existing.directDownloadUrl;
    const webChanged = nextWebUrl !== existing.officialWebpageUrl;
    const dlChanged = nextDlUrl !== existing.directDownloadUrl;

    const updated: RawFormRow = {
      ...existing,
      title: params.title?.trim() ? params.title.trim().slice(0, 200) : existing.title,
      issuingAgency: params.issuingAgency?.trim()
        ? params.issuingAgency.trim().slice(0, 220)
        : existing.issuingAgency,
      officialWebpageUrl: nextWebUrl,
      directDownloadUrl: nextDlUrl,
      webpageLinkStatus:
        params.webpageLinkStatus ?? (webChanged ? "unchecked" : existing.webpageLinkStatus),
      webpageLinkCheckedAt:
        params.webpageLinkStatus ? nowIso : webChanged ? null : existing.webpageLinkCheckedAt,
      webpageLinkHttpStatus: webChanged ? null : existing.webpageLinkHttpStatus,
      downloadLinkStatus:
        params.downloadLinkStatus ?? (dlChanged ? "unchecked" : existing.downloadLinkStatus),
      downloadLinkCheckedAt:
        params.downloadLinkStatus ? nowIso : dlChanged ? null : existing.downloadLinkCheckedAt,
      downloadLinkHttpStatus: dlChanged ? null : existing.downloadLinkHttpStatus,
      reviewIntervalDays:
        params.reviewIntervalDays != null
          ? Math.max(1, Math.min(1095, params.reviewIntervalDays))
          : existing.reviewIntervalDays,
      reviewDueAt: params.reviewDueAt !== undefined ? params.reviewDueAt : existing.reviewDueAt,
      updatedAt: nowIso,
    };
    scfMem.formsById.set(existing.id, updated);
    const versions = Array.from(scfMem.versionsById.values()).filter((v) => v.formId === existing.id);
    return hydrateFormRecord(updated, versions);
  }

  const rows = await execScfSql(`SELECT * FROM state_complaint_forms WHERE id = ? LIMIT 1`, [params.formId]);
  if (rows.length === 0) throw new Error("State complaint form not found.");
  const existing = mapRawFormRow(rows[0]);

  const nextTitle = params.title?.trim() ? params.title.trim().slice(0, 200) : existing.title;
  const nextAgency = params.issuingAgency?.trim()
    ? params.issuingAgency.trim().slice(0, 220)
    : existing.issuingAgency;
  const nextWebUrl =
    params.officialWebpageUrl !== undefined
      ? normalizeOptionalHttpUrl(params.officialWebpageUrl)
      : existing.officialWebpageUrl;
  const nextDlUrl =
    params.directDownloadUrl !== undefined
      ? normalizeOptionalHttpUrl(params.directDownloadUrl)
      : existing.directDownloadUrl;
  const webChanged = nextWebUrl !== existing.officialWebpageUrl;
  const dlChanged = nextDlUrl !== existing.directDownloadUrl;

  await execScfSql(
    `UPDATE state_complaint_forms SET
      title = ?, issuing_agency = ?, official_webpage_url = ?, direct_download_url = ?,
      webpage_link_status = ?, webpage_link_checked_at = ?, webpage_link_http_status = ?,
      download_link_status = ?, download_link_checked_at = ?, download_link_http_status = ?,
      review_interval_days = ?, review_due_at = ?, updated_at = ?
     WHERE id = ?`,
    [
      nextTitle,
      nextAgency,
      nextWebUrl,
      nextDlUrl,
      params.webpageLinkStatus ?? (webChanged ? "unchecked" : existing.webpageLinkStatus),
      params.webpageLinkStatus ? nowIso : webChanged ? null : existing.webpageLinkCheckedAt,
      webChanged ? null : existing.webpageLinkHttpStatus,
      params.downloadLinkStatus ?? (dlChanged ? "unchecked" : existing.downloadLinkStatus),
      params.downloadLinkStatus ? nowIso : dlChanged ? null : existing.downloadLinkCheckedAt,
      dlChanged ? null : existing.downloadLinkHttpStatus,
      params.reviewIntervalDays != null
        ? Math.max(1, Math.min(1095, params.reviewIntervalDays))
        : existing.reviewIntervalDays,
      params.reviewDueAt !== undefined ? params.reviewDueAt : existing.reviewDueAt,
      nowIso,
      params.formId,
    ]
  );

  const [refreshedForms, verRows] = await Promise.all([
    execScfSql(`SELECT * FROM state_complaint_forms WHERE id = ? LIMIT 1`, [params.formId]),
    execScfSql(`SELECT * FROM state_complaint_form_versions WHERE form_id = ? ORDER BY version_number DESC`, [
      params.formId,
    ]),
  ]);
  return hydrateFormRecord(mapRawFormRow(refreshedForms[0]), verRows.map(mapVersionRow));
}

export async function checkStateFormSourceLinks(
  formId: number,
  probeFn: (url: string | null) => Promise<{ status: LinkCheckStatus; httpStatus: number | null }> = probeExternalFormUrl
): Promise<StateComplaintFormRecord> {
  await ensureSeededExistingStateForms();
  const nowIso = new Date().toISOString();

  if (isScfVitestMemoryMode()) {
    const existing = scfMem.formsById.get(formId);
    if (!existing) throw new Error("State complaint form not found.");
    const [webRes, dlRes] = await Promise.all([
      probeFn(existing.officialWebpageUrl),
      probeFn(existing.directDownloadUrl),
    ]);
    const updated: RawFormRow = {
      ...existing,
      webpageLinkStatus: webRes.status,
      webpageLinkCheckedAt: existing.officialWebpageUrl ? nowIso : null,
      webpageLinkHttpStatus: webRes.httpStatus,
      downloadLinkStatus: dlRes.status,
      downloadLinkCheckedAt: existing.directDownloadUrl ? nowIso : null,
      downloadLinkHttpStatus: dlRes.httpStatus,
      updatedAt: nowIso,
    };
    scfMem.formsById.set(formId, updated);
    const versions = Array.from(scfMem.versionsById.values()).filter((v) => v.formId === formId);
    return hydrateFormRecord(updated, versions);
  }

  const rows = await execScfSql(`SELECT * FROM state_complaint_forms WHERE id = ? LIMIT 1`, [formId]);
  if (rows.length === 0) throw new Error("State complaint form not found.");
  const existing = mapRawFormRow(rows[0]);
  const [webRes, dlRes] = await Promise.all([
    probeFn(existing.officialWebpageUrl),
    probeFn(existing.directDownloadUrl),
  ]);

  await execScfSql(
    `UPDATE state_complaint_forms SET
      webpage_link_status = ?, webpage_link_checked_at = ?, webpage_link_http_status = ?,
      download_link_status = ?, download_link_checked_at = ?, download_link_http_status = ?,
      updated_at = ?
     WHERE id = ?`,
    [
      webRes.status,
      existing.officialWebpageUrl ? nowIso : null,
      webRes.httpStatus,
      dlRes.status,
      existing.directDownloadUrl ? nowIso : null,
      dlRes.httpStatus,
      nowIso,
      formId,
    ]
  );

  const [refreshed, verRows] = await Promise.all([
    execScfSql(`SELECT * FROM state_complaint_forms WHERE id = ? LIMIT 1`, [formId]),
    execScfSql(`SELECT * FROM state_complaint_form_versions WHERE form_id = ? ORDER BY version_number DESC`, [
      formId,
    ]),
  ]);
  return hydrateFormRecord(mapRawFormRow(refreshed[0]), verRows.map(mapVersionRow));
}

export async function verifyCurrentStateFormCopy(params: {
  formId: number;
  userId?: number | null;
  userName: string;
  reviewIntervalDays?: number;
}): Promise<StateComplaintFormRecord> {
  await ensureSeededExistingStateForms();
  const verifier = String(params.userName || "").trim();
  if (!verifier) throw new Error("Advocate verifier name is required.");
  const now = new Date();
  const nowIso = now.toISOString();

  if (isScfVitestMemoryMode()) {
    const form = scfMem.formsById.get(params.formId);
    if (!form) throw new Error("State complaint form not found.");
    if (!form.currentVersionId) throw new Error("Cannot verify a form with no saved file on file.");
    const ver = scfMem.versionsById.get(form.currentVersionId);
    if (!ver) throw new Error("Active form version not found.");

    const interval = params.reviewIntervalDays ?? form.reviewIntervalDays ?? DEFAULT_REVIEW_INTERVAL_DAYS;
    const dueIso = new Date(now.getTime() + interval * 86_400_000).toISOString();
    const updatedVer: StateFormVersionRecord = {
      ...ver,
      verifiedByUserId: params.userId ?? null,
      verifiedByName: verifier,
      verifiedAt: nowIso,
      officialWebpageUrlSnapshot: form.officialWebpageUrl,
      directDownloadUrlSnapshot: form.directDownloadUrl,
      issuingAgencySnapshot: form.issuingAgency,
    };
    scfMem.versionsById.set(ver.id, updatedVer);
    scfMem.versionsByPublicId.set(ver.publicId, updatedVer);

    const updatedForm: RawFormRow = { ...form, reviewIntervalDays: interval, reviewDueAt: dueIso, updatedAt: nowIso };
    scfMem.formsById.set(form.id, updatedForm);
    const versions = Array.from(scfMem.versionsById.values()).filter((v) => v.formId === form.id);
    return hydrateFormRecord(updatedForm, versions, now.getTime());
  }

  const rows = await execScfSql(`SELECT * FROM state_complaint_forms WHERE id = ? LIMIT 1`, [params.formId]);
  if (rows.length === 0) throw new Error("State complaint form not found.");
  const form = mapRawFormRow(rows[0]);
  if (!form.currentVersionId) throw new Error("Cannot verify a form with no saved file on file.");

  const interval = params.reviewIntervalDays ?? form.reviewIntervalDays ?? DEFAULT_REVIEW_INTERVAL_DAYS;
  const dueIso = new Date(now.getTime() + interval * 86_400_000).toISOString();

  await execScfSql(
    `UPDATE state_complaint_form_versions SET
      verified_by_user_id = ?, verified_by_name = ?, verified_at = ?,
      official_webpage_url_snapshot = ?, direct_download_url_snapshot = ?, issuing_agency_snapshot = ?
     WHERE id = ?`,
    [
      params.userId ?? null,
      verifier,
      nowIso,
      form.officialWebpageUrl,
      form.directDownloadUrl,
      form.issuingAgency,
      form.currentVersionId,
    ]
  );
  await execScfSql(
    `UPDATE state_complaint_forms SET review_interval_days = ?, review_due_at = ?, updated_at = ? WHERE id = ?`,
    [interval, dueIso, nowIso, params.formId]
  );

  const [refreshed, verRows] = await Promise.all([
    execScfSql(`SELECT * FROM state_complaint_forms WHERE id = ? LIMIT 1`, [params.formId]),
    execScfSql(`SELECT * FROM state_complaint_form_versions WHERE form_id = ? ORDER BY version_number DESC`, [
      params.formId,
    ]),
  ]);
  return hydrateFormRecord(mapRawFormRow(refreshed[0]), verRows.map(mapVersionRow), now.getTime());
}
