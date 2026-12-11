/**
 * server/db/stateComplaintFormsVersioning.ts
 *
 * Staged replacement workflow, safe publishing, version history lookup,
 * and immutable case-attachment version pinning for PG-020 · State Complaint Forms.
 */

import {
  buildStateFormVersionUrl,
  type StateComplaintFormRecord,
  type StateFormVersionRecord,
} from "../../shared/stateComplaintForms";
import {
  MAX_STATE_FORM_UPLOAD_BYTES,
  execScfSql,
  generateVersionPublicId,
  isScfVitestMemoryMode,
  normalizeOptionalHttpUrl,
  persistStateFormBinary,
  sanitizeFormFileName,
  scfMem,
  type RawFormRow,
} from "./stateComplaintFormsStorage";
import {
  ensureSeededExistingStateForms,
  hydrateFormRecord,
  mapRawFormRow,
  mapVersionRow,
  recordStateFormUsage,
} from "./stateComplaintForms";

/**
 * Stages a proposed replacement file on a form while keeping the current active copy live.
 * If another replacement was already staged, marks that older un-published draft discarded.
 */
export async function stageStateFormReplacement(params: {
  formId: number;
  fileName: string;
  mimeType: string;
  data: Buffer;
  notes?: string | null;
  officialWebpageUrl?: string | null;
  directDownloadUrl?: string | null;
  userId?: number | null;
  userName?: string | null;
}): Promise<StateComplaintFormRecord> {
  await ensureSeededExistingStateForms();
  if (params.data.length > MAX_STATE_FORM_UPLOAD_BYTES) {
    throw new Error("Replacement file exceeds the 20 MB maximum file size.");
  }

  const nowIso = new Date().toISOString();
  const safeName = sanitizeFormFileName(params.fileName);

  if (isScfVitestMemoryMode()) {
    const form = scfMem.formsById.get(params.formId);
    if (!form) throw new Error("State complaint form not found.");

    // Discard any prior staged version without touching current active version
    if (form.stagedVersionId != null) {
      const prevStaged = scfMem.versionsById.get(form.stagedVersionId);
      if (prevStaged) {
        const discarded: StateFormVersionRecord = { ...prevStaged, status: "discarded" };
        scfMem.versionsById.set(prevStaged.id, discarded);
        scfMem.versionsByPublicId.set(prevStaged.publicId, discarded);
      }
    }

    const existingVersions = Array.from(scfMem.versionsById.values()).filter(
      (v) => v.formId === form.id && v.status !== "discarded"
    );
    const nextVerNum =
      existingVersions.reduce((mx, v) => Math.max(mx, v.versionNumber), 0) + 1;

    const versionId = scfMem.versionSeq++;
    const publicId = generateVersionPublicId(form.stateCode);
    const storageKey = `state-complaint-forms/${form.stateCode.toLowerCase()}/${publicId}-${safeName}`;
    await persistStateFormBinary({
      storageKey,
      publicId,
      data: params.data,
      mimeType: params.mimeType || "application/pdf",
    });

    const staged: StateFormVersionRecord = {
      id: versionId,
      publicId,
      formId: form.id,
      stateCode: form.stateCode,
      versionNumber: nextVerNum,
      status: "staged",
      fileName: safeName,
      mimeType: params.mimeType || "application/pdf",
      fileSize: params.data.length,
      storageKey,
      fileUrl: buildStateFormVersionUrl(publicId),
      officialWebpageUrlSnapshot:
        params.officialWebpageUrl !== undefined
          ? normalizeOptionalHttpUrl(params.officialWebpageUrl)
          : form.officialWebpageUrl,
      directDownloadUrlSnapshot:
        params.directDownloadUrl !== undefined
          ? normalizeOptionalHttpUrl(params.directDownloadUrl)
          : form.directDownloadUrl,
      issuingAgencySnapshot: form.issuingAgency,
      uploadedByUserId: params.userId ?? null,
      uploadedByName: params.userName ?? null,
      uploadedAt: nowIso,
      verifiedByUserId: null,
      verifiedByName: null,
      verifiedAt: null,
      publishedAt: null,
      replacedAt: null,
      notes: params.notes?.trim() || null,
    };

    scfMem.versionsById.set(versionId, staged);
    scfMem.versionsByPublicId.set(publicId, staged);

    const updatedForm: RawFormRow = {
      ...form,
      stagedVersionId: versionId,
      updatedAt: nowIso,
    };
    scfMem.formsById.set(form.id, updatedForm);

    const allVers = Array.from(scfMem.versionsById.values()).filter((v) => v.formId === form.id);
    return hydrateFormRecord(updatedForm, allVers);
  }

  const rows = await execScfSql(`SELECT * FROM state_complaint_forms WHERE id = ? LIMIT 1`, [
    params.formId,
  ]);
  if (rows.length === 0) throw new Error("State complaint form not found.");
  const form = mapRawFormRow(rows[0]);

  if (form.stagedVersionId != null) {
    await execScfSql(
      `UPDATE state_complaint_form_versions SET status = 'discarded' WHERE id = ? AND status = 'staged'`,
      [form.stagedVersionId]
    );
  }

  const maxRows = await execScfSql(
    `SELECT COALESCE(MAX(version_number), 0) as max_ver FROM state_complaint_form_versions WHERE form_id = ? AND status != 'discarded'`,
    [form.id]
  );
  const nextVerNum = Number(maxRows[0]?.max_ver || 0) + 1;

  const publicId = generateVersionPublicId(form.stateCode);
  const storageKey = `state-complaint-forms/${form.stateCode.toLowerCase()}/${publicId}-${safeName}`;
  await persistStateFormBinary({
    storageKey,
    publicId,
    data: params.data,
    mimeType: params.mimeType || "application/pdf",
  });

  const webSnap =
    params.officialWebpageUrl !== undefined
      ? normalizeOptionalHttpUrl(params.officialWebpageUrl)
      : form.officialWebpageUrl;
  const dlSnap =
    params.directDownloadUrl !== undefined
      ? normalizeOptionalHttpUrl(params.directDownloadUrl)
      : form.directDownloadUrl;

  await execScfSql(
    `INSERT INTO state_complaint_form_versions (
      public_id, form_id, state_code, version_number, status, file_name, mime_type, file_size,
      storage_key, official_webpage_url_snapshot, direct_download_url_snapshot, issuing_agency_snapshot,
      uploaded_by_user_id, uploaded_by_name, uploaded_at, notes
    ) VALUES (?, ?, ?, ?, 'staged', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      publicId,
      form.id,
      form.stateCode,
      nextVerNum,
      safeName,
      params.mimeType || "application/pdf",
      params.data.length,
      storageKey,
      webSnap,
      dlSnap,
      form.issuingAgency,
      params.userId ?? null,
      params.userName ?? null,
      nowIso,
      params.notes?.trim() || null,
    ]
  );

  const inserted = await execScfSql(
    `SELECT * FROM state_complaint_form_versions WHERE public_id = ? LIMIT 1`,
    [publicId]
  );
  const stagedVer = mapVersionRow(inserted[0]);

  await execScfSql(
    `UPDATE state_complaint_forms SET staged_version_id = ?, updated_at = ? WHERE id = ?`,
    [stagedVer.id, nowIso, form.id]
  );

  const [refreshed, verRows] = await Promise.all([
    execScfSql(`SELECT * FROM state_complaint_forms WHERE id = ? LIMIT 1`, [form.id]),
    execScfSql(
      `SELECT * FROM state_complaint_form_versions WHERE form_id = ? ORDER BY version_number DESC`,
      [form.id]
    ),
  ]);
  return hydrateFormRecord(mapRawFormRow(refreshed[0]), verRows.map(mapVersionRow));
}

/**
 * Publishes the staged replacement ("Use this version"):
 * - Archives the previous active version with replacedAt + preserved source links & verification metadata.
 * - Promotes the staged copy to active (`current_version_id`).
 * - Existing complaint cases attached to the earlier version continue to open that exact earlier version!
 */
export async function publishStagedStateFormReplacement(params: {
  formId: number;
  userId?: number | null;
  userName?: string | null;
  markVerified?: boolean;
}): Promise<StateComplaintFormRecord> {
  await ensureSeededExistingStateForms();
  const now = new Date();
  const nowIso = now.toISOString();

  if (isScfVitestMemoryMode()) {
    const form = scfMem.formsById.get(params.formId);
    if (!form) throw new Error("State complaint form not found.");
    if (!form.stagedVersionId) throw new Error("No proposed replacement is staged for this form.");

    const staged = scfMem.versionsById.get(form.stagedVersionId);
    if (!staged || staged.status !== "staged") {
      throw new Error("Staged replacement version not found.");
    }

    // Preserve previous active version in Version History with its source snapshot & verification details
    if (form.currentVersionId != null) {
      const prevActive = scfMem.versionsById.get(form.currentVersionId);
      if (prevActive) {
        const archived: StateFormVersionRecord = {
          ...prevActive,
          status: "archived",
          replacedAt: nowIso,
          officialWebpageUrlSnapshot: prevActive.officialWebpageUrlSnapshot ?? form.officialWebpageUrl,
          directDownloadUrlSnapshot: prevActive.directDownloadUrlSnapshot ?? form.directDownloadUrl,
          issuingAgencySnapshot: prevActive.issuingAgencySnapshot ?? form.issuingAgency,
        };
        scfMem.versionsById.set(prevActive.id, archived);
        scfMem.versionsByPublicId.set(prevActive.publicId, archived);
      }
    }

    const shouldVerify = Boolean(params.markVerified && params.userName);
    const dueIso = shouldVerify
      ? new Date(now.getTime() + form.reviewIntervalDays * 86_400_000).toISOString()
      : null;

    const promoted: StateFormVersionRecord = {
      ...staged,
      status: "active",
      publishedAt: nowIso,
      verifiedByUserId: shouldVerify ? (params.userId ?? null) : null,
      verifiedByName: shouldVerify ? (params.userName ?? null) : null,
      verifiedAt: shouldVerify ? nowIso : null,
    };
    scfMem.versionsById.set(staged.id, promoted);
    scfMem.versionsByPublicId.set(staged.publicId, promoted);

    const updatedForm: RawFormRow = {
      ...form,
      currentVersionId: staged.id,
      stagedVersionId: null,
      officialWebpageUrl: staged.officialWebpageUrlSnapshot ?? form.officialWebpageUrl,
      directDownloadUrl: staged.directDownloadUrlSnapshot ?? form.directDownloadUrl,
      reviewDueAt: dueIso,
      updatedAt: nowIso,
    };
    scfMem.formsById.set(form.id, updatedForm);

    await recordStateFormUsage({
      stateCode: form.stateCode,
      formId: form.id,
      action: "publish_replacement",
      userId: params.userId,
    });

    const allVers = Array.from(scfMem.versionsById.values()).filter((v) => v.formId === form.id);
    return hydrateFormRecord(updatedForm, allVers, now.getTime());
  }

  const rows = await execScfSql(`SELECT * FROM state_complaint_forms WHERE id = ? LIMIT 1`, [
    params.formId,
  ]);
  if (rows.length === 0) throw new Error("State complaint form not found.");
  const form = mapRawFormRow(rows[0]);
  if (!form.stagedVersionId) throw new Error("No proposed replacement is staged for this form.");

  const stagedRows = await execScfSql(
    `SELECT * FROM state_complaint_form_versions WHERE id = ? AND status = 'staged' LIMIT 1`,
    [form.stagedVersionId]
  );
  if (stagedRows.length === 0) throw new Error("Staged replacement version not found.");
  const staged = mapVersionRow(stagedRows[0]);

  if (form.currentVersionId != null) {
    await execScfSql(
      `UPDATE state_complaint_form_versions SET
        status = 'archived',
        replaced_at = ?,
        official_webpage_url_snapshot = COALESCE(official_webpage_url_snapshot, ?),
        direct_download_url_snapshot = COALESCE(direct_download_url_snapshot, ?),
        issuing_agency_snapshot = COALESCE(issuing_agency_snapshot, ?)
       WHERE id = ?`,
      [
        nowIso,
        form.officialWebpageUrl,
        form.directDownloadUrl,
        form.issuingAgency,
        form.currentVersionId,
      ]
    );
  }

  const shouldVerify = Boolean(params.markVerified && params.userName);
  const dueIso = shouldVerify
    ? new Date(now.getTime() + form.reviewIntervalDays * 86_400_000).toISOString()
    : null;

  await execScfSql(
    `UPDATE state_complaint_form_versions SET
      status = 'active',
      published_at = ?,
      verified_by_user_id = ?,
      verified_by_name = ?,
      verified_at = ?
     WHERE id = ?`,
    [
      nowIso,
      shouldVerify ? (params.userId ?? null) : null,
      shouldVerify ? (params.userName ?? null) : null,
      shouldVerify ? nowIso : null,
      staged.id,
    ]
  );

  await execScfSql(
    `UPDATE state_complaint_forms SET
      current_version_id = ?,
      staged_version_id = NULL,
      official_webpage_url = COALESCE(?, official_webpage_url),
      direct_download_url = COALESCE(?, direct_download_url),
      review_due_at = ?,
      updated_at = ?
     WHERE id = ?`,
    [
      staged.id,
      staged.officialWebpageUrlSnapshot,
      staged.directDownloadUrlSnapshot,
      dueIso,
      nowIso,
      form.id,
    ]
  );

  await recordStateFormUsage({
    stateCode: form.stateCode,
    formId: form.id,
    action: "publish_replacement",
    userId: params.userId,
  });

  const [refreshed, verRows] = await Promise.all([
    execScfSql(`SELECT * FROM state_complaint_forms WHERE id = ? LIMIT 1`, [form.id]),
    execScfSql(
      `SELECT * FROM state_complaint_form_versions WHERE form_id = ? ORDER BY version_number DESC`,
      [form.id]
    ),
  ]);
  return hydrateFormRecord(mapRawFormRow(refreshed[0]), verRows.map(mapVersionRow), now.getTime());
}

/**
 * Discards the staged replacement ("Cancel") and keeps the current copy active unchanged.
 */
export async function cancelStagedStateFormReplacement(
  formId: number
): Promise<StateComplaintFormRecord> {
  await ensureSeededExistingStateForms();
  const nowIso = new Date().toISOString();

  if (isScfVitestMemoryMode()) {
    const form = scfMem.formsById.get(formId);
    if (!form) throw new Error("State complaint form not found.");
    if (form.stagedVersionId != null) {
      const staged = scfMem.versionsById.get(form.stagedVersionId);
      if (staged) {
        const discarded: StateFormVersionRecord = { ...staged, status: "discarded" };
        scfMem.versionsById.set(staged.id, discarded);
        scfMem.versionsByPublicId.set(staged.publicId, discarded);
      }
    }
    const updatedForm: RawFormRow = { ...form, stagedVersionId: null, updatedAt: nowIso };
    scfMem.formsById.set(form.id, updatedForm);
    const allVers = Array.from(scfMem.versionsById.values()).filter((v) => v.formId === form.id);
    return hydrateFormRecord(updatedForm, allVers);
  }

  const rows = await execScfSql(`SELECT * FROM state_complaint_forms WHERE id = ? LIMIT 1`, [formId]);
  if (rows.length === 0) throw new Error("State complaint form not found.");
  const form = mapRawFormRow(rows[0]);

  if (form.stagedVersionId != null) {
    await execScfSql(
      `UPDATE state_complaint_form_versions SET status = 'discarded' WHERE id = ? AND status = 'staged'`,
      [form.stagedVersionId]
    );
  }
  await execScfSql(
    `UPDATE state_complaint_forms SET staged_version_id = NULL, updated_at = ? WHERE id = ?`,
    [nowIso, formId]
  );

  const [refreshed, verRows] = await Promise.all([
    execScfSql(`SELECT * FROM state_complaint_forms WHERE id = ? LIMIT 1`, [formId]),
    execScfSql(
      `SELECT * FROM state_complaint_form_versions WHERE form_id = ? ORDER BY version_number DESC`,
      [formId]
    ),
  ]);
  return hydrateFormRecord(mapRawFormRow(refreshed[0]), verRows.map(mapVersionRow));
}

export async function getStateFormVersionByPublicId(
  publicId: string
): Promise<StateFormVersionRecord | null> {
  await ensureSeededExistingStateForms();
  const clean = String(publicId || "").trim();
  if (!clean) return null;

  if (isScfVitestMemoryMode()) {
    return scfMem.versionsByPublicId.get(clean) ?? null;
  }

  const rows = await execScfSql(
    `SELECT * FROM state_complaint_form_versions WHERE public_id = ? LIMIT 1`,
    [clean]
  );
  return rows.length > 0 ? mapVersionRow(rows[0]) : null;
}

// ── Immutable Case Attachment Version Pinning ────────────────────────────────
export {
  attachFormVersionToCase,
  getCaseAttachedForm,
} from "./stateComplaintFormsCaseLinks";
