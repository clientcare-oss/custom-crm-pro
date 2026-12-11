/**
 * server/db/stateComplaintFormsCaseLinks.ts
 *
 * Immutable case-attachment version pinning for PG-020 · State Complaint Forms.
 * Once a complaint case attaches a form version, later replacements published to
 * the state form library never overwrite that case's pinned version.
 */

import {
  buildStateFormVersionUrl,
  normalizeStateCode50,
  type CaseFormAttachmentRecord,
} from "../../shared/stateComplaintForms";
import { execScfSql, isScfVitestMemoryMode, scfMem } from "./stateComplaintFormsStorage";
import {
  ensureSeededExistingStateForms,
  mapRawFormRow,
  mapVersionRow,
  recordStateFormUsage,
} from "./stateComplaintForms";

export async function attachFormVersionToCase(params: {
  draftKey: string;
  studentId?: number | null;
  stateCode: string;
  formId: number;
  versionId?: number | null;
  userId?: number | null;
  userName?: string | null;
  forceUpdate?: boolean;
}): Promise<CaseFormAttachmentRecord> {
  await ensureSeededExistingStateForms();
  const code = normalizeStateCode50(params.stateCode);
  if (!code) throw new Error(`Unknown U.S. state code: ${params.stateCode}`);
  const draftKey = String(params.draftKey || "").trim();
  if (!draftKey) throw new Error("draftKey is required.");

  if (!params.forceUpdate) {
    const existing = await getCaseAttachedForm({ draftKey });
    if (existing && existing.stateCode === code && existing.formId === params.formId) {
      return existing;
    }
  }

  const nowIso = new Date().toISOString();

  if (isScfVitestMemoryMode()) {
    const form = scfMem.formsById.get(params.formId);
    if (!form) throw new Error("State complaint form not found.");
    const targetVerId = params.versionId ?? form.currentVersionId;
    if (!targetVerId) throw new Error("Selected form does not have an active version.");
    const ver = scfMem.versionsById.get(targetVerId);
    if (!ver) throw new Error("Form version not found.");

    const latestVer =
      form.currentVersionId != null ? scfMem.versionsById.get(form.currentVersionId) ?? null : null;

    const record: CaseFormAttachmentRecord = {
      id: scfMem.caseLinkSeq++,
      draftKey,
      studentId: params.studentId ?? null,
      stateCode: code,
      formId: form.id,
      formTitle: form.title,
      versionId: ver.id,
      versionPublicId: ver.publicId,
      versionNumber: ver.versionNumber,
      fileName: ver.fileName,
      fileUrl: ver.fileUrl,
      attachedByUserId: params.userId ?? null,
      attachedByName: params.userName ?? null,
      attachedAt: nowIso,
      latestVersionId: latestVer?.id ?? null,
      latestVersionNumber: latestVer?.versionNumber ?? null,
      hasNewerVersion: Boolean(latestVer && latestVer.id !== ver.id),
    };
    scfMem.caseLinksByDraftKey.set(draftKey, record);
    await recordStateFormUsage({
      stateCode: code,
      formId: form.id,
      action: "attach_to_case",
      userId: params.userId,
    });
    return record;
  }

  const formRows = await execScfSql(`SELECT * FROM state_complaint_forms WHERE id = ? LIMIT 1`, [
    params.formId,
  ]);
  if (formRows.length === 0) throw new Error("State complaint form not found.");
  const form = mapRawFormRow(formRows[0]);
  const targetVerId = params.versionId ?? form.currentVersionId;
  if (!targetVerId) throw new Error("Selected form does not have an active version.");

  const verRows = await execScfSql(
    `SELECT * FROM state_complaint_form_versions WHERE id = ? LIMIT 1`,
    [targetVerId]
  );
  if (verRows.length === 0) throw new Error("Form version not found.");
  const ver = mapVersionRow(verRows[0]);

  await execScfSql(
    `INSERT INTO state_complaint_case_form_links (
      draft_key, student_id, state_code, form_id, version_id, version_public_id,
      attached_by_user_id, attached_by_name, attached_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(draft_key) DO UPDATE SET
      student_id = excluded.student_id,
      state_code = excluded.state_code,
      form_id = excluded.form_id,
      version_id = excluded.version_id,
      version_public_id = excluded.version_public_id,
      attached_by_user_id = excluded.attached_by_user_id,
      attached_by_name = excluded.attached_by_name,
      attached_at = excluded.attached_at`,
    [
      draftKey,
      params.studentId ?? null,
      code,
      form.id,
      ver.id,
      ver.publicId,
      params.userId ?? null,
      params.userName ?? null,
      nowIso,
    ]
  );

  await recordStateFormUsage({
    stateCode: code,
    formId: form.id,
    action: "attach_to_case",
    userId: params.userId,
  });

  const saved = await getCaseAttachedForm({ draftKey });
  if (!saved) throw new Error("Failed to read attached form version.");
  return saved;
}

export async function getCaseAttachedForm(params: {
  draftKey: string;
}): Promise<CaseFormAttachmentRecord | null> {
  await ensureSeededExistingStateForms();
  const draftKey = String(params.draftKey || "").trim();
  if (!draftKey) return null;

  if (isScfVitestMemoryMode()) {
    const rec = scfMem.caseLinksByDraftKey.get(draftKey);
    if (!rec) return null;
    const form = scfMem.formsById.get(rec.formId);
    const pinnedVer = scfMem.versionsById.get(rec.versionId);
    const latestVer =
      form?.currentVersionId != null ? scfMem.versionsById.get(form.currentVersionId) ?? null : null;
    return {
      ...rec,
      formTitle: form?.title ?? rec.formTitle,
      fileName: pinnedVer?.fileName ?? rec.fileName,
      fileUrl: pinnedVer?.fileUrl ?? rec.fileUrl,
      latestVersionId: latestVer?.id ?? null,
      latestVersionNumber: latestVer?.versionNumber ?? null,
      hasNewerVersion: Boolean(latestVer && latestVer.id !== rec.versionId),
    };
  }

  const rows = await execScfSql(
    `SELECT l.*, f.title as form_title, f.current_version_id as latest_version_id,
            v.version_number as pinned_version_number, v.file_name as pinned_file_name,
            lv.version_number as latest_version_number
     FROM state_complaint_case_form_links l
     LEFT JOIN state_complaint_forms f ON f.id = l.form_id
     LEFT JOIN state_complaint_form_versions v ON v.id = l.version_id
     LEFT JOIN state_complaint_form_versions lv ON lv.id = f.current_version_id
     WHERE l.draft_key = ? LIMIT 1`,
    [draftKey]
  );
  if (rows.length === 0) return null;
  const r = rows[0];
  const publicId = String(r.version_public_id);
  const pinnedId = Number(r.version_id);
  const latestId = r.latest_version_id != null ? Number(r.latest_version_id) : null;
  return {
    id: Number(r.id),
    draftKey: String(r.draft_key),
    studentId: r.student_id != null ? Number(r.student_id) : null,
    stateCode: String(r.state_code).toUpperCase(),
    formId: Number(r.form_id),
    formTitle: String(r.form_title || "State Complaint Form"),
    versionId: pinnedId,
    versionPublicId: publicId,
    versionNumber: Number(r.pinned_version_number || 1),
    fileName: String(r.pinned_file_name || "state-complaint-form.pdf"),
    fileUrl: buildStateFormVersionUrl(publicId),
    attachedByUserId: r.attached_by_user_id != null ? Number(r.attached_by_user_id) : null,
    attachedByName: r.attached_by_name ? String(r.attached_by_name) : null,
    attachedAt: String(r.attached_at || new Date().toISOString()),
    latestVersionId: latestId,
    latestVersionNumber: r.latest_version_number != null ? Number(r.latest_version_number) : null,
    hasNewerVersion: Boolean(latestId != null && latestId !== pinnedId),
  };
}
