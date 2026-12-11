/**
 * server/services/agreementEmailService.ts
 *
 * Per-family Service Agreement Email resolver & dispatcher:
 * - Resolves the recipient family's actual agreement BEFORE sending (never
 *   sharing Family A's agreement URL with Family B).
 * - Flags missing agreements BEFORE sending (blocks broken sends cleanly).
 * - Renders both a clickable cover image (referencing the stable Media Library
 *   asset URL `/api/media/asset/:publicId`, surviving renames & moves!) AND a
 *   visible "Open your service agreement" text link pointing to the recipient's
 *   actual agreement through the existing Parent Portal access flow
 *   (`/portal?tab=agreements&agreementId=<id>`).
 * - Resolves real Media Library file attachments (using the asset's current
 *   display filename so even renamed files attach cleanly).
 */

import { eq, desc, or } from "drizzle-orm";
import { agreements, contacts } from "../../drizzle/schema";
import * as db from "../db";
import { sendEmailDetailed, type EmailAttachmentPayload, type EmailDeliveryResult } from "../_core/email";
import {
  DEFAULT_MEDIA_COMPANY_ID,
  buildStableMediaAssetUrl,
  getEmailTemplateAttachments,
  getMediaAssetByPublicId,
  readMediaAssetBinary,
  resolveAgreementCover,
  type MediaAssetRecord,
  type MediaCropPreset,
} from "../db/mediaLibrary";
import { buildDestinationImageInlineStyle } from "../../shared/mediaCropRules";

export const AGREEMENT_CTA_LINK_TEXT = "Open your service agreement";

export interface FamilyAgreementRecord {
  id: number;
  templateId: number | null;
  clientId: number;
  studentContactId: number | null;
  title: string;
  status: string;
  createdAt?: Date | string | null;
}

export interface FamilyAgreementResolution {
  found: boolean;
  familyContactId: number;
  familyName: string;
  familyEmail: string | null;
  studentName: string | null;
  agreement: FamilyAgreementRecord | null;
  agreementAccessUrl: string | null;
  missingReason?: string;
}

export interface AgreementEmailPrecheckItem {
  familyContactId: number;
  familyName: string;
  familyEmail: string | null;
  hasAgreement: boolean;
  agreementId: number | null;
  agreementTitle: string | null;
  agreementAccessUrl: string | null;
  canSend: boolean;
  warning: string | null;
}

export interface SentAgreementEmailRecord {
  familyContactId: number;
  familyName: string;
  recipientEmail: string;
  agreementId: number;
  agreementTitle: string;
  agreementAccessUrl: string;
  coverAssetPublicId: string | null;
  coverImageUrl: string | null;
  subject: string;
  html: string;
  attachmentNames: string[];
  delivery: EmailDeliveryResult;
}

/**
 * Builds the canonical Parent Portal deep-link for a recipient's actual agreement
 * through the existing `/portal?tab=agreements` access flow.
 */
export function buildAgreementPortalAccessUrl(origin: string, agreementId: number): string {
  const cleanOrigin = String(origin || "").replace(/\/+$/, "");
  const pathPart = `/portal?tab=agreements&agreementId=${encodeURIComponent(String(agreementId))}`;
  return cleanOrigin ? `${cleanOrigin}${pathPart}` : pathPart;
}

function resolveDefaultAppOrigin(explicitOrigin?: string | null): string {
  if (explicitOrigin && /^https?:\/\//i.test(explicitOrigin.trim())) {
    return explicitOrigin.trim().replace(/\/+$/, "");
  }
  const envOrigin = process.env.PUBLIC_APP_URL || process.env.VITE_APP_URL || "";
  if (envOrigin && /^https?:\/\//i.test(envOrigin.trim())) {
    return envOrigin.trim().replace(/\/+$/, "");
  }
  return "https://custom-crm-pro.clientcare-fa6.workers.dev";
}

function escapeHtml(text: string): string {
  return String(text || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Resolves the recipient family's ACTUAL service agreement from DB and/or
 * in-memory agreements store. Strictly enforces per-family ownership:
 * if an explicit `agreementId` belongs to another family, it is rejected!
 */
export async function resolveAgreementForFamily(params: {
  familyContactId: number;
  studentContactId?: number | null;
  preferredAgreementId?: number | null;
  recipientEmailOverride?: string | null;
  origin?: string | null;
  inMemoryAgreements?: Map<number, any>;
}): Promise<FamilyAgreementResolution> {
  const origin = resolveDefaultAppOrigin(params.origin);
  const contact = await db.getContactById(params.familyContactId).catch(() => null);

  // Also resolve parent/student linkage so we find agreements keyed on either parent or student contact ID
  const validOwnerIds = new Set<number>([Number(params.familyContactId)]);
  if (params.studentContactId && params.studentContactId > 0) {
    validOwnerIds.add(Number(params.studentContactId));
  }
  if (contact?.parentContactId && Number(contact.parentContactId) > 0) {
    validOwnerIds.add(Number(contact.parentContactId));
  }

  let studentName: string | null = null;
  if (params.studentContactId && params.studentContactId > 0) {
    const st = await db.getContactById(params.studentContactId).catch(() => null);
    if (st) studentName = `${st.firstName || ""} ${st.lastName || ""}`.trim() || null;
  }

  const familyName = contact
    ? `${contact.firstName || ""} ${contact.lastName || ""}`.trim() || `Family #${params.familyContactId}`
    : `Family #${params.familyContactId}`;
  const familyEmail =
    (params.recipientEmailOverride || contact?.email || "").trim() || null;

  // Gather candidate agreements strictly belonging to THIS family
  const candidates: FamilyAgreementRecord[] = [];
  const database = await db.getDb().catch(() => null);
  if (database) {
    try {
      const idList = Array.from(validOwnerIds);
      const rows = await database
        .select({
          id: agreements.id,
          templateId: agreements.templateId,
          clientId: agreements.clientId,
          studentContactId: agreements.studentContactId,
          title: agreements.title,
          status: agreements.status,
          createdAt: agreements.createdAt,
        })
        .from(agreements)
        .where(
          idList.length === 1
            ? or(
                eq(agreements.clientId, idList[0]),
                eq(agreements.studentContactId, idList[0])
              )
            : or(
                ...idList.flatMap((cid) => [
                  eq(agreements.clientId, cid),
                  eq(agreements.studentContactId, cid),
                ])
              )
        )
        .orderBy(desc(agreements.createdAt), desc(agreements.id));

      for (const r of rows) {
        candidates.push({
          id: Number(r.id),
          templateId: r.templateId != null ? Number(r.templateId) : null,
          clientId: Number(r.clientId),
          studentContactId: r.studentContactId != null ? Number(r.studentContactId) : null,
          title: String(r.title || "Service Agreement"),
          status: String(r.status || "Draft"),
          createdAt: r.createdAt,
        });
      }
    } catch {}
  }

  if (params.inMemoryAgreements) {
    const seen = new Set(candidates.map((c) => c.id));
    for (const agr of Array.from(params.inMemoryAgreements.values())) {
      const cid = Number(agr?.clientId || 0);
      const sid = Number(agr?.studentContactId || 0);
      if ((validOwnerIds.has(cid) || (sid > 0 && validOwnerIds.has(sid))) && !seen.has(Number(agr.id))) {
        candidates.push({
          id: Number(agr.id),
          templateId: agr.templateId != null ? Number(agr.templateId) : null,
          clientId: cid,
          studentContactId: sid > 0 ? sid : null,
          title: String(agr.title || "Service Agreement"),
          status: String(agr.status || "Draft"),
          createdAt: agr.createdAt,
        });
      }
    }
  }

  // Filter out voided/cancelled agreements
  const activeCandidates = candidates.filter(
    (a) => !["Voided", "Cancelled", "Expired"].includes(a.status)
  );

  // If caller requested a specific agreementId, verify THIS family owns it!
  if (params.preferredAgreementId && params.preferredAgreementId > 0) {
    const matched = activeCandidates.find((a) => a.id === Number(params.preferredAgreementId));
    if (!matched) {
      return {
        found: false,
        familyContactId: params.familyContactId,
        familyName,
        familyEmail,
        studentName,
        agreement: null,
        agreementAccessUrl: null,
        missingReason: `Agreement #${params.preferredAgreementId} was not found for ${familyName} (or has been voided). Create or select an active agreement for this family before sending.`,
      };
    }
    return {
      found: true,
      familyContactId: params.familyContactId,
      familyName,
      familyEmail,
      studentName,
      agreement: matched,
      agreementAccessUrl: buildAgreementPortalAccessUrl(origin, matched.id),
    };
  }

  // Otherwise pick the best active agreement for this family (prefer awaiting signature: Sent/Viewed/Draft, then Signed)
  const priorityRank = (st: string) => {
    if (st === "Sent" || st === "Viewed") return 1;
    if (st === "Draft") return 2;
    if (st === "Signed" || st === "Completed") return 3;
    return 4;
  };
  activeCandidates.sort((a, b) => priorityRank(a.status) - priorityRank(b.status) || b.id - a.id);

  const selected = activeCandidates[0] || null;
  if (!selected) {
    return {
      found: false,
      familyContactId: params.familyContactId,
      familyName,
      familyEmail,
      studentName,
      agreement: null,
      agreementAccessUrl: null,
      missingReason: `No active service agreement exists for ${familyName}. Generate a service agreement for this family before sending an agreement email.`,
    };
  }

  return {
    found: true,
    familyContactId: params.familyContactId,
    familyName,
    familyEmail,
    studentName,
    agreement: selected,
    agreementAccessUrl: buildAgreementPortalAccessUrl(origin, selected.id),
  };
}

/**
 * Pre-send check across one or multiple recipient families.
 * Flags every family that is missing an active agreement (or email address) BEFORE sending!
 */
export async function precheckAgreementEmailRecipients(params: {
  recipients: Array<{
    familyContactId: number;
    studentContactId?: number | null;
    agreementId?: number | null;
    email?: string | null;
  }>;
  origin?: string | null;
  inMemoryAgreements?: Map<number, any>;
}): Promise<{
  allReady: boolean;
  flaggedMissingCount: number;
  items: AgreementEmailPrecheckItem[];
}> {
  const items: AgreementEmailPrecheckItem[] = [];
  for (const r of params.recipients) {
    const res = await resolveAgreementForFamily({
      familyContactId: r.familyContactId,
      studentContactId: r.studentContactId,
      preferredAgreementId: r.agreementId,
      recipientEmailOverride: r.email,
      origin: params.origin,
      inMemoryAgreements: params.inMemoryAgreements,
    });
    const missingEmail = !res.familyEmail;
    const warning = !res.found
      ? res.missingReason || `No active service agreement found for ${res.familyName}.`
      : missingEmail
      ? `No email address on file for ${res.familyName}.`
      : null;

    items.push({
      familyContactId: res.familyContactId,
      familyName: res.familyName,
      familyEmail: res.familyEmail,
      hasAgreement: res.found,
      agreementId: res.agreement?.id ?? null,
      agreementTitle: res.agreement?.title ?? null,
      agreementAccessUrl: res.agreementAccessUrl,
      canSend: res.found && !missingEmail,
      warning,
    });
  }

  const flaggedMissingCount = items.filter((i) => !i.canSend).length;
  return {
    allReady: flaggedMissingCount === 0 && items.length > 0,
    flaggedMissingCount,
    items,
  };
}

/**
 * Renders an agreement email with:
 *  - Clickable cover image wrapped in `<a href="{agreementAccessUrl}">` pointing to the
 *    stable `/api/media/asset/:publicId` URL (survives rename & folder move!),
 *  - Resolved template body (converting any inline Media Library cover/images cleanly),
 *  - Visible "Open your service agreement" text link opening the recipient's actual agreement.
 */
export function renderAgreementEmailHtml(params: {
  origin: string;
  familyName: string;
  studentName?: string | null;
  agreementTitle: string;
  agreementAccessUrl: string;
  bodyHtml?: string | null;
  coverAsset?: MediaAssetRecord | null;
  coverCropPreset?: MediaCropPreset | null;
}): { html: string; text: string; coverImageUrl: string | null } {
  const cleanOrigin = resolveDefaultAppOrigin(params.origin);
  const coverImageUrl = params.coverAsset
    ? `${cleanOrigin}${buildStableMediaAssetUrl(params.coverAsset.publicId)}`
    : null;

  const firstName = params.familyName.split(/\s+/)[0] || "Parent";
  const safeAgreementUrl = escapeHtml(params.agreementAccessUrl);
  const safeTitle = escapeHtml(params.agreementTitle);
  const coverImgStyle = buildDestinationImageInlineStyle(params.coverCropPreset || "cover_16_9");

  const coverBlockHtml = coverImageUrl
    ? `<div style="margin:0 0 20px 0;">
  <a href="${safeAgreementUrl}" target="_blank" rel="noopener noreferrer" data-agreement-cover-link="true" style="display:block;text-decoration:none;border-radius:12px;overflow:hidden;border:2px solid #C5A059;">
    <img src="${escapeHtml(coverImageUrl)}" alt="${escapeHtml(params.coverAsset?.name || params.agreementTitle)}" style="${coverImgStyle}" />
  </a>
</div>`
    : "";

  const ctaLinkHtml = `<p style="margin:20px 0 12px 0;">
  <a href="${safeAgreementUrl}" target="_blank" rel="noopener noreferrer" data-agreement-text-link="true" style="display:inline-block;padding:12px 22px;background:#07162B;color:#FFE394;border:1px solid #C5A059;border-radius:8px;font-weight:700;text-decoration:underline;font-family:Georgia,serif;">${AGREEMENT_CTA_LINK_TEXT}</a>
</p>`;

  let resolvedBody = (params.bodyHtml || "").trim();
  if (!resolvedBody) {
    resolvedBody = `<p>Hello ${escapeHtml(firstName)},</p>
<p>Your service agreement (<strong>${safeTitle}</strong>) is ready for your review and signature in your Waypoint Parent Portal.</p>`;
  } else {
    // Resolve merge variables per family & ensure relative `/api/media/asset/...` URLs become absolute in emails
    resolvedBody = resolvedBody
      .replace(/\{\{\s*(?:parent_name|client_name|first_name)\s*\}\}/gi, escapeHtml(firstName))
      .replace(/\{\{\s*family_name\s*\}\}/gi, escapeHtml(params.familyName))
      .replace(/\{\{\s*student_name\s*\}\}/gi, escapeHtml(params.studentName || "your student"))
      .replace(/\{\{\s*agreement_title\s*\}\}/gi, safeTitle)
      .replace(/\{\{\s*agreement_url\s*\}\}/gi, safeAgreementUrl)
      .replace(
        /\{\{\s*agreement_link\s*\}\}/gi,
        `<a href="${safeAgreementUrl}" target="_blank" rel="noopener noreferrer" data-agreement-text-link="true">${AGREEMENT_CTA_LINK_TEXT}</a>`
      )
      .replace(/\{\{\s*agreement_cover\s*\}\}/gi, coverBlockHtml)
      .replace(
        /(src=["'])(\/api\/media\/asset\/[^"']+)(["'])/gi,
        (_m, p1, p2, p3) => `${p1}${cleanOrigin}${p2}${p3}`
      );
  }

  // If the template inserted an inline cover image `<img src=".../api/media/asset/{coverPublicId}">`
  // without wrapping it in an agreement link, wrap that image so clicking the cover opens THIS family's agreement!
  if (params.coverAsset && resolvedBody.includes(params.coverAsset.publicId) && !resolvedBody.includes('data-agreement-cover-link="true"')) {
    const escapedPid = params.coverAsset.publicId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const imgTagRe = new RegExp(`(<img\\b[^>]*${escapedPid}[^>]*>)`, "i");
    resolvedBody = resolvedBody.replace(
      imgTagRe,
      `<a href="${safeAgreementUrl}" target="_blank" rel="noopener noreferrer" data-agreement-cover-link="true" style="display:block;text-decoration:none;">$1</a>`
    );
  }

  const hasCoverInBody =
    Boolean(coverImageUrl) &&
    (resolvedBody.includes('data-agreement-cover-link="true"') ||
      (params.coverAsset ? resolvedBody.includes(params.coverAsset.publicId) : false));
  const hasVisibleTextLink =
    resolvedBody.toLowerCase().includes(AGREEMENT_CTA_LINK_TEXT.toLowerCase()) &&
    resolvedBody.includes(params.agreementAccessUrl);

  const html = `<div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:620px;margin:0 auto;color:#111827;line-height:1.55;">
${!hasCoverInBody ? coverBlockHtml : ""}
${resolvedBody}
${!hasVisibleTextLink ? ctaLinkHtml : ""}
</div>`;

  const plainBody = resolvedBody
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const text = `${plainBody}\n\n${AGREEMENT_CTA_LINK_TEXT}: ${params.agreementAccessUrl}`;

  return { html, text, coverImageUrl };
}

/**
 * Loads real file buffers for Media Library attachments (strictly scoped to `companyId`).
 */
export async function loadMediaAttachmentsForEmail(params: {
  companyId: string;
  assetPublicIds?: string[];
  emailTemplateId?: number | null;
}): Promise<{ attachments: EmailAttachmentPayload[]; names: string[] }> {
  const cid = params.companyId || DEFAULT_MEDIA_COMPANY_ID;
  const assetMap = new Map<string, MediaAssetRecord>();

  if (params.emailTemplateId && params.emailTemplateId > 0) {
    const tplAssets = await getEmailTemplateAttachments(cid, params.emailTemplateId);
    for (const a of tplAssets) assetMap.set(a.publicId, a);
  }

  for (const pid of params.assetPublicIds || []) {
    if (!pid || assetMap.has(pid)) continue;
    const asset = await getMediaAssetByPublicId(pid, cid);
    if (asset) assetMap.set(asset.publicId, asset);
  }

  const attachments: EmailAttachmentPayload[] = [];
  const names: string[] = [];
  for (const asset of Array.from(assetMap.values())) {
    const bin = await readMediaAssetBinary(asset.storageKey);
    if (!bin) continue;
    attachments.push({
      filename: asset.name,
      content: bin.data,
      contentType: asset.mimeType,
    });
    names.push(asset.name);
  }
  return { attachments, names };
}

/**
 * Sends personalized Service Agreement emails to one or more families.
 * - Pre-validates ALL recipients FIRST; if any family is missing an agreement
 *   (or email), flags it BEFORE sending and aborts unless `skipMissing` is true.
 * - Resolves each family's own agreement URL, cover thumbnail (agreement override ->
 *   template default -> explicit cover), and Media Library attachments.
 */
export async function sendAgreementEmailsToFamilies(params: {
  companyId: string;
  origin?: string | null;
  subject?: string | null;
  bodyHtml?: string | null;
  emailTemplateId?: number | null;
  coverAssetPublicId?: string | null;
  attachmentPublicIds?: string[];
  recipients: Array<{
    familyContactId: number;
    studentContactId?: number | null;
    agreementId?: number | null;
    email?: string | null;
  }>;
  inMemoryAgreements?: Map<number, any>;
}): Promise<{
  success: boolean;
  flaggedMissing: AgreementEmailPrecheckItem[];
  sent: SentAgreementEmailRecord[];
}> {
  const origin = resolveDefaultAppOrigin(params.origin);
  const precheck = await precheckAgreementEmailRecipients({
    recipients: params.recipients,
    origin,
    inMemoryAgreements: params.inMemoryAgreements,
  });

  if (!precheck.allReady) {
    return {
      success: false,
      flaggedMissing: precheck.items.filter((i) => !i.canSend),
      sent: [],
    };
  }

  const { attachments, names: attachmentNames } = await loadMediaAttachmentsForEmail({
    companyId: params.companyId,
    assetPublicIds: params.attachmentPublicIds,
    emailTemplateId: params.emailTemplateId,
  });

  const explicitCoverAsset = params.coverAssetPublicId
    ? await getMediaAssetByPublicId(params.coverAssetPublicId, params.companyId)
    : null;

  // If caller embedded a Media Library image inside bodyHtml (e.g. from an enrollment email template)
  // and didn't pass coverAssetPublicId explicitly, detect it so it becomes clickable per family.
  let inlineBodyCoverAsset: MediaAssetRecord | null = null;
  if (!explicitCoverAsset && params.bodyHtml) {
    const inlineMatch = params.bodyHtml.match(/\/api\/media\/asset\/(med_[a-f0-9]+)/i);
    if (inlineMatch?.[1]) {
      inlineBodyCoverAsset = await getMediaAssetByPublicId(inlineMatch[1], params.companyId);
    }
  }

  const sent: SentAgreementEmailRecord[] = [];
  for (const r of params.recipients) {
    const resolved = await resolveAgreementForFamily({
      familyContactId: r.familyContactId,
      studentContactId: r.studentContactId,
      preferredAgreementId: r.agreementId,
      recipientEmailOverride: r.email,
      origin,
      inMemoryAgreements: params.inMemoryAgreements,
    });
    if (!resolved.found || !resolved.agreement || !resolved.familyEmail || !resolved.agreementAccessUrl) {
      continue;
    }

    // Resolve cover priority: agreement override -> explicit cover -> contract template default -> inline email media image
    const agrCover = await resolveAgreementCover({
      companyId: params.companyId,
      agreementId: resolved.agreement.id,
      templateId: resolved.agreement.templateId,
    });
    const effectiveCoverAsset =
      agrCover.source === "agreement_override"
        ? agrCover.asset
        : explicitCoverAsset || agrCover.asset || inlineBodyCoverAsset;

    const subject = (
      params.subject ||
      `${resolved.agreement.title} — Ready for Your Review`
    )
      .replace(/\{\{\s*(?:parent_name|client_name|first_name)\s*\}\}/gi, resolved.familyName.split(/\s+/)[0] || "Parent")
      .replace(/\{\{\s*family_name\s*\}\}/gi, resolved.familyName)
      .replace(/\{\{\s*student_name\s*\}\}/gi, resolved.studentName || "your student")
      .replace(/\{\{\s*agreement_title\s*\}\}/gi, resolved.agreement.title);

    const rendered = renderAgreementEmailHtml({
      origin,
      familyName: resolved.familyName,
      studentName: resolved.studentName,
      agreementTitle: resolved.agreement.title,
      agreementAccessUrl: resolved.agreementAccessUrl,
      bodyHtml: params.bodyHtml,
      coverAsset: effectiveCoverAsset,
      coverCropPreset: agrCover.cropPreset || "cover_16_9",
    });

    const delivery = await sendEmailDetailed({
      to: resolved.familyEmail,
      subject,
      html: rendered.html,
      text: rendered.text,
      attachments: attachments.length > 0 ? attachments : undefined,
      contactId: resolved.familyContactId,
      channel: "service_agreement_email",
      idempotencyKey: `agr-email-${resolved.agreement.id}-${Date.now()}`,
    });

    sent.push({
      familyContactId: resolved.familyContactId,
      familyName: resolved.familyName,
      recipientEmail: resolved.familyEmail,
      agreementId: resolved.agreement.id,
      agreementTitle: resolved.agreement.title,
      agreementAccessUrl: resolved.agreementAccessUrl,
      coverAssetPublicId: effectiveCoverAsset?.publicId || null,
      coverImageUrl: rendered.coverImageUrl,
      subject,
      html: rendered.html,
      attachmentNames,
      delivery,
    });
  }

  return {
    success: true,
    flaggedMissing: [],
    sent,
  };
}
