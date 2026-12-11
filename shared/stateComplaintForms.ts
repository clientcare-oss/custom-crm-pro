/**
 * shared/stateComplaintForms.ts
 *
 * Shared 50-state catalog, types, and deterministic status/attention rules for
 * PG-020 · State Complaint Forms workspace.
 */

import { ALL_STATE_JURISDICTIONS } from "./stateEducationLawData";

export type StateFormStatus = "on_file" | "needs_review" | "no_form_on_file";
export type LinkCheckStatus = "unchecked" | "reachable" | "broken";
export type FormVersionStatus = "active" | "staged" | "archived" | "discarded";

export type AttentionReasonCode =
  | "missing_form"
  | "broken_webpage_link"
  | "broken_download_link"
  | "awaiting_verification"
  | "review_due";

export interface StateFormAttentionReason {
  code: AttentionReasonCode;
  message: string;
  formId?: number;
  formTitle?: string;
}

export interface UsState50Entry {
  code: string;
  name: string;
  defaultAgencyName: string;
  defaultOfficialWebpageUrl: string;
}

export interface StateFormVersionRecord {
  id: number;
  publicId: string;
  formId: number;
  stateCode: string;
  versionNumber: number;
  status: FormVersionStatus;
  fileName: string;
  mimeType: string;
  fileSize: number;
  storageKey: string;
  fileUrl: string;
  officialWebpageUrlSnapshot: string | null;
  directDownloadUrlSnapshot: string | null;
  issuingAgencySnapshot: string | null;
  uploadedByUserId: number | null;
  uploadedByName: string | null;
  uploadedAt: string;
  verifiedByUserId: number | null;
  verifiedByName: string | null;
  verifiedAt: string | null;
  publishedAt: string | null;
  replacedAt: string | null;
  notes: string | null;
}

export interface StateSourceRecord {
  stateCode: string;
  issuingAgency: string;
  officialWebpageUrl: string | null;
  directDownloadUrl: string | null;
  webpageLinkStatus: LinkCheckStatus;
  webpageLinkCheckedAt: string | null;
  webpageLinkHttpStatus: number | null;
  downloadLinkStatus: LinkCheckStatus;
  downloadLinkCheckedAt: string | null;
  downloadLinkHttpStatus: number | null;
  updatedByName: string | null;
  updatedAt: string | null;
}

export interface StateComplaintFormRecord {
  id: number;
  stateCode: string;
  title: string;
  issuingAgency: string;
  officialWebpageUrl: string | null;
  directDownloadUrl: string | null;
  webpageLinkStatus: LinkCheckStatus;
  webpageLinkCheckedAt: string | null;
  webpageLinkHttpStatus: number | null;
  downloadLinkStatus: LinkCheckStatus;
  downloadLinkCheckedAt: string | null;
  downloadLinkHttpStatus: number | null;
  currentVersionId: number | null;
  stagedVersionId: number | null;
  reviewIntervalDays: number;
  reviewDueAt: string | null;
  createdAt: string;
  updatedAt: string;
  currentVersion: StateFormVersionRecord | null;
  stagedVersion: StateFormVersionRecord | null;
  historyVersions: StateFormVersionRecord[];
  status: StateFormStatus;
  attentionReasons: StateFormAttentionReason[];
}

export interface StateDirectoryEntry {
  code: string;
  name: string;
  defaultAgencyName: string;
  status: StateFormStatus;
  statusLabel: string;
  needsAttention: boolean;
  attentionReasons: StateFormAttentionReason[];
  formCount: number;
  usageCount: number;
  lastUsedAt: string | null;
  hasStagedReplacement: boolean;
}

export interface StateDetailPayload {
  state: UsState50Entry;
  status: StateFormStatus;
  statusLabel: string;
  needsAttention: boolean;
  attentionReasons: StateFormAttentionReason[];
  stateSource: StateSourceRecord;
  forms: StateComplaintFormRecord[];
  usageCount: number;
  lastUsedAt: string | null;
}

export interface CaseFormAttachmentRecord {
  id: number;
  draftKey: string;
  studentId: number | null;
  stateCode: string;
  formId: number;
  formTitle: string;
  versionId: number;
  versionPublicId: string;
  versionNumber: number;
  fileName: string;
  fileUrl: string;
  attachedByUserId: number | null;
  attachedByName: string | null;
  attachedAt: string;
  latestVersionId: number | null;
  latestVersionNumber: number | null;
  hasNewerVersion: boolean;
}

export const DEFAULT_REVIEW_INTERVAL_DAYS = 180;

/**
 * All 50 U.S. states sorted strictly alphabetically (Alabama -> Wyoming),
 * reusing authentic SEA agency names and official URLs from stateEducationLawData.
 */
export const US_50_STATES: UsState50Entry[] = ALL_STATE_JURISDICTIONS.filter(
  (j) => !j.isFederal && j.code !== "US" && j.code !== "DC"
)
  .map((j) => ({
    code: j.code.toUpperCase(),
    name: j.name,
    defaultAgencyName: j.educationAgencyName,
    defaultOfficialWebpageUrl: j.specialEdPageUrl || j.officialAgencyUrl,
  }))
  .sort((a, b) => a.name.localeCompare(b.name));

const US_50_BY_CODE = new Map<string, UsState50Entry>(
  US_50_STATES.map((s) => [s.code, s])
);
const US_50_BY_NAME = new Map<string, UsState50Entry>(
  US_50_STATES.map((s) => [s.name.toLowerCase(), s])
);

export function normalizeStateCode50(input?: string | null): string | null {
  if (!input) return null;
  const cleaned = String(input).trim();
  if (!cleaned) return null;
  const upper = cleaned.toUpperCase();
  if (US_50_BY_CODE.has(upper)) return upper;
  const byName = US_50_BY_NAME.get(cleaned.toLowerCase());
  return byName ? byName.code : null;
}

export function getUsState50(code?: string | null): UsState50Entry | null {
  const norm = normalizeStateCode50(code);
  return norm ? US_50_BY_CODE.get(norm) ?? null : null;
}

export function formatStateStatusLabel(status: StateFormStatus): string {
  switch (status) {
    case "on_file":
      return "On file";
    case "needs_review":
      return "Needs review";
    case "no_form_on_file":
    default:
      return "No form on file";
  }
}

export function buildStateFormVersionUrl(publicId: string): string {
  return `/api/state-complaint-forms/version/${encodeURIComponent(publicId)}`;
}

/**
 * Computes explicit attention reasons for a single form record.
 * Strictly separates link availability from human verification:
 * a reachable link alone NEVER clears awaiting_verification or review_due.
 */
export function computeFormAttentionReasons(
  form: {
    id: number;
    title: string;
    webpageLinkStatus: LinkCheckStatus;
    downloadLinkStatus: LinkCheckStatus;
    reviewDueAt: string | null;
    reviewIntervalDays: number;
    currentVersion: { verifiedAt: string | null } | null;
  },
  nowMs: number = Date.now()
): StateFormAttentionReason[] {
  const reasons: StateFormAttentionReason[] = [];

  if (!form.currentVersion) {
    reasons.push({
      code: "missing_form",
      message: `${form.title}: No saved form file on file.`,
      formId: form.id,
      formTitle: form.title,
    });
  }

  if (form.webpageLinkStatus === "broken") {
    reasons.push({
      code: "broken_webpage_link",
      message: `${form.title}: Official state complaint webpage link is broken.`,
      formId: form.id,
      formTitle: form.title,
    });
  }

  if (form.downloadLinkStatus === "broken") {
    reasons.push({
      code: "broken_download_link",
      message: `${form.title}: Direct form download link is broken.`,
      formId: form.id,
      formTitle: form.title,
    });
  }

  if (form.currentVersion) {
    if (!form.currentVersion.verifiedAt) {
      reasons.push({
        code: "awaiting_verification",
        message: `${form.title}: Saved copy is awaiting human verification against the official source.`,
        formId: form.id,
        formTitle: form.title,
      });
    } else {
      const dueMs = form.reviewDueAt
        ? Date.parse(form.reviewDueAt)
        : Date.parse(form.currentVersion.verifiedAt) +
          Math.max(1, form.reviewIntervalDays || DEFAULT_REVIEW_INTERVAL_DAYS) *
            86_400_000;
      if (Number.isFinite(dueMs) && dueMs <= nowMs) {
        reasons.push({
          code: "review_due",
          message: `${form.title}: Periodic verification review is due.`,
          formId: form.id,
          formTitle: form.title,
        });
      }
    }
  }

  return reasons;
}

export function computeFormStatus(
  hasCurrentVersion: boolean,
  attentionReasons: StateFormAttentionReason[]
): StateFormStatus {
  if (!hasCurrentVersion) return "no_form_on_file";
  if (attentionReasons.length > 0) return "needs_review";
  return "on_file";
}

/**
 * Aggregates all forms + state-level source checks into the state's short status
 * ("On file", "Needs review", or "No form on file") and list of specific reasons.
 */
export function computeStateAggregateStatus(params: {
  forms: Array<{
    id: number;
    title: string;
    currentVersion: { verifiedAt: string | null } | null;
    attentionReasons: StateFormAttentionReason[];
  }>;
  stateSource?: {
    webpageLinkStatus: LinkCheckStatus;
    downloadLinkStatus: LinkCheckStatus;
  } | null;
}): {
  status: StateFormStatus;
  statusLabel: string;
  needsAttention: boolean;
  attentionReasons: StateFormAttentionReason[];
} {
  const reasons: StateFormAttentionReason[] = [];
  const formsWithFiles = params.forms.filter((f) => Boolean(f.currentVersion));

  if (formsWithFiles.length === 0) {
    reasons.push({
      code: "missing_form",
      message: "No state complaint form is currently on file for this state.",
    });
    if (params.stateSource?.webpageLinkStatus === "broken") {
      reasons.push({
        code: "broken_webpage_link",
        message: "Official state complaint webpage link is reported broken.",
      });
    }
    if (params.stateSource?.downloadLinkStatus === "broken") {
      reasons.push({
        code: "broken_download_link",
        message: "Direct form download link is reported broken.",
      });
    }
    return {
      status: "no_form_on_file",
      statusLabel: formatStateStatusLabel("no_form_on_file"),
      needsAttention: true,
      attentionReasons: reasons,
    };
  }

  for (const f of params.forms) {
    for (const r of f.attentionReasons) {
      reasons.push(r);
    }
  }

  const status: StateFormStatus = reasons.length > 0 ? "needs_review" : "on_file";
  return {
    status,
    statusLabel: formatStateStatusLabel(status),
    needsAttention: reasons.length > 0,
    attentionReasons: reasons,
  };
}
