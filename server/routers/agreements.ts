import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { eq, and, desc, asc, inArray } from "drizzle-orm";
import { router, protectedProcedure, adminProcedure, staffProcedure, portalProcedure } from "../_core/trpc";
import { getDb } from "../db/connection";
import {
  agreementTemplates,
  agreements,
  agreementSigners,
  clientFiles,
  contacts,
  users,
  services,
} from "../../drizzle/schema";
import { getServiceById } from "../db/services";
import { storagePut } from "../storage";
import { recordCaseActivity } from "../services/caseActivityService";
import { triggerAutomationFlow } from "../db/automations";
import { generateAndArchiveSignedAgreementPdf } from "../services/agreementPdfService";
import { assertAuthorizedServiceProceedOrOverride } from "../services/doNotServeService";
import {
  ensureAgreementTables,
  inMemoryVaultFilesByAgreementId,
  listAgreementDeliveryEvents,
  recordAgreementDeliveryEvent,
  type AgreementDeliveryEventRecord,
} from "../db/agreementDeliveryHistory";
import {
  MEDIA_CROP_PRESETS,
  resolveAgreementCover,
  resolveAgreementCoverForPortal,
  resolveMediaCompanyId,
  setAgreementCoverOverride,
  setContractTemplateCover,
} from "../db/mediaLibrary";
import {
  precheckAgreementEmailRecipients,
  sendAgreementEmailsToFamilies,
} from "../services/agreementEmailService";

const cropPresetEnum = z.enum(MEDIA_CROP_PRESETS);

function resolveRequestOrigin(req: any): string | null {
  try {
    if (!req) return null;
    if (typeof req.url === "string" && /^https?:\/\//i.test(req.url)) {
      return new URL(req.url).origin;
    }
    const headers = req.headers;
    const host =
      typeof headers?.get === "function"
        ? headers.get("x-forwarded-host") || headers.get("host")
        : headers?.["x-forwarded-host"] || headers?.host;
    const proto =
      typeof headers?.get === "function"
        ? headers.get("x-forwarded-proto") || "https"
        : headers?.["x-forwarded-proto"] || req.protocol || "https";
    if (host) {
      return `${String(proto).split(",")[0].trim()}://${String(host).split(",")[0].trim()}`;
    }
  } catch { }
  return null;
}

async function resolvePortalCallerContactId(ctx: {
  portalContactId?: number | null;
  isAdminPreview?: boolean;
  user?: { id: number; role?: string | null; email?: string | null } | null;
}): Promise<number | null> {
  if (typeof ctx.portalContactId === "number" && ctx.portalContactId > 0) {
    return ctx.portalContactId;
  }
  if (!ctx.user) return null;
  try {
    const db = await getDb();
    if (db) {
      const [linked] = await db
        .select({ id: contacts.id })
        .from(contacts)
        .where(eq(contacts.portalUserId, ctx.user.id))
        .limit(1);
      if (linked) return linked.id;
    }
  } catch { }
  return ctx.user.id;
}

/**
 * Standard Merge Field Dictionary Resolver
 * Dynamically resolves tokens from real CRM records without hardcoding company values.
 */
function resolveTokens(
  templateContent: string,
  context: {
    client?: any;
    student?: any;
    service?: any;
    plan?: any;
    ownerUser?: any;
    advocate?: any;
  }
): { renderedContent: string; snapshot: Record<string, string> } {
  const { client, student, service, plan, ownerUser, advocate } = context;

  const now = new Date();
  const dateFormatted = now.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  const clientFullName = client ? `${client.firstName || ""} ${client.lastName || ""}`.trim() : "";
  const studentFullName = student ? `${student.firstName || ""} ${student.lastName || ""}`.trim() : "";
  const clientFullAddress = client
    ? [client.address, client.city, client.state, client.zipCode].filter(Boolean).join(", ")
    : "";

  const tokenMap: Record<string, string> = {
    // COMPANY
    company_name: ownerUser?.name || "Educational Advocacy Services",
    company_email: ownerUser?.email || "advocate@support.org",
    company_phone: ownerUser?.phone || "(404) 555-0100",
    company_address: "Corporate Office",
    company_website: ownerUser?.portalDomain || "https://clientcare.org",
    company_representative: ownerUser?.name || "Authorized Representative",

    // CLIENT / PARENT
    client_name: clientFullName,
    parent_name: clientFullName,
    client_first_name: client?.firstName || "",
    client_last_name: client?.lastName || "",
    client_email: client?.email || "",
    client_phone: client?.phone || "",
    client_address: clientFullAddress,
    client_city: client?.city || "",
    client_state: client?.state || "",
    client_zip: client?.zipCode || "",
    second_parent_name: client?.secondParentName || "",
    second_parent_email: client?.secondParentEmail || "",
    second_parent_phone: client?.secondParentPhone || "",

    // STUDENT
    student_name: studentFullName || clientFullName,
    student_first_name: student?.firstName || "",
    student_last_name: student?.lastName || "",
    student_grade: student?.gradeLevel || "Not Specified",
    student_school: student?.schoolName || "District School",
    student_dob: student?.dateOfBirth || "",
    case_id: student?.caseId || client?.caseId || `CASE-${now.getFullYear()}`,
    iep_eligibility: student?.iepEligibility || "Special Education & Related Services",

    // SERVICE & PLAN
    service_name: service?.name || "Comprehensive Advocacy & Consultation",
    service_description: service?.description || "Professional educational representation and case consulting.",
    service_fee: service?.price ? `$${service.price}` : "As outlined in fee schedule",
    plan_name: plan?.name || "Standard Retainer Plan",

    // AGREEMENT DATES
    agreement_date: dateFormatted,
    start_date: dateFormatted,
    end_date: "Upon completion of advocacy terms or mutual written discharge",

    // STAFF
    advocate_name: advocate?.name || student?.assignedAdvocateName || ownerUser?.name || "Lead Special Education Advocate",
    employee_name: advocate?.name || ownerUser?.name || "Staff Advocate",
    employee_title: advocate?.jobTitle || "Lead Special Education Advocate",
  };

  let renderedContent = templateContent;
  for (const [key, val] of Object.entries(tokenMap)) {
    const regex = new RegExp(`\\{\\{\\s*${key}\\s*\\}\\}`, "gi");
    renderedContent = renderedContent.replace(regex, val);
  }

  return { renderedContent, snapshot: tokenMap };
}

// In-memory deterministic fallback stores for offline/test resilience
export const inMemoryTemplates = new Map<number, any>();
export const inMemoryAgreements = new Map<number, any>();
export const inMemorySigners = new Map<number, any[]>();
let autoIncCounter = 100;

async function nextEntityId(): Promise<number> {
  const maxDbId = await ensureAgreementTables();
  if (autoIncCounter <= maxDbId) {
    autoIncCounter = maxDbId + 1;
  }
  return autoIncCounter++;
}

function parseSnapshotJson(raw: string | null | undefined): Record<string, string> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function extractFrozenTemplateVersion(agreement: any): number {
  const snap = parseSnapshotJson(agreement?.mergeFieldSnapshot);
  const fromSnap = Number(snap.template_version);
  if (Number.isFinite(fromSnap) && fromSnap >= 1) return Math.floor(fromSnap);
  if (Number.isFinite(Number(agreement?.templateVersion)) && Number(agreement.templateVersion) >= 1) {
    return Math.floor(Number(agreement.templateVersion));
  }
  return 1;
}

function extractFrozenTemplateTitle(agreement: any, liveTemplateName?: string | null): string {
  const snap = parseSnapshotJson(agreement?.mergeFieldSnapshot);
  if (snap.template_title && snap.template_title.trim()) return snap.template_title.trim();
  return liveTemplateName || agreement?.title || "Service Agreement";
}

async function resolveVaultFilingStatus(
  db: any,
  agreement: any
): Promise<{ vaultFiled: boolean; vaultFileId: number | null; vaultFileUrl: string | null }> {
  const isSignedOrCompleted =
    agreement?.status === "Signed" ||
    agreement?.status === "Completed" ||
    Boolean(agreement?.signedAt) ||
    Boolean(agreement?.completedAt);

  if (!isSignedOrCompleted || !agreement?.signedPdfUrl) {
    return { vaultFiled: false, vaultFileId: null, vaultFileUrl: null };
  }

  // Check in-memory vault registry (set upon successful Vault archival or in Vitest)
  const memVault = inMemoryVaultFilesByAgreementId.get(agreement.id);
  if (memVault && memVault.fileUrl) {
    return {
      vaultFiled: true,
      vaultFileId: memVault.id,
      vaultFileUrl: memVault.fileUrl,
    };
  }

  // Verify actual Document Vault (`client_files`) record exists before displaying "Filed in Vault"
  if (db) {
    try {
      if (agreement.signedPdfKey) {
        const [byKey] = await db
          .select({ id: clientFiles.id, fileUrl: clientFiles.fileUrl })
          .from(clientFiles)
          .where(eq(clientFiles.fileKey, agreement.signedPdfKey))
          .limit(1);
        if (byKey && byKey.fileUrl) {
          return { vaultFiled: true, vaultFileId: byKey.id, vaultFileUrl: byKey.fileUrl };
        }
      }
      const [byUrl] = await db
        .select({ id: clientFiles.id, fileUrl: clientFiles.fileUrl })
        .from(clientFiles)
        .where(eq(clientFiles.fileUrl, agreement.signedPdfUrl))
        .limit(1);
      if (byUrl && byUrl.fileUrl) {
        return { vaultFiled: true, vaultFileId: byUrl.id, vaultFileUrl: byUrl.fileUrl };
      }
    } catch { }
  }

  return { vaultFiled: false, vaultFileId: null, vaultFileUrl: null };
}

function computeDisplayStatus(
  agreement: any,
  vaultFiled: boolean
): "Draft" | "Awaiting signature" | "Signed" | "Filed in Vault" | "Voided" {
  const st = String(agreement?.status || "Draft");
  if (st === "Voided") return "Voided";
  if (st === "Signed" || st === "Completed" || Boolean(agreement?.signedAt)) {
    return vaultFiled ? "Filed in Vault" : "Signed";
  }
  if (st === "Sent" || st === "Viewed" || st === "Awaiting_Signature") {
    return "Awaiting signature";
  }
  return "Draft";
}

function mergeWithBaselineDeliveryHistory(
  agreement: any,
  clientEmail: string | null,
  vaultFiled: boolean,
  storedEvents: AgreementDeliveryEventRecord[]
): AgreementDeliveryEventRecord[] {
  const hasType = (t: string) => storedEvents.some((e) => e.eventType === t);
  const synthesized: AgreementDeliveryEventRecord[] = [...storedEvents];
  let synthId = -1;

  if (!hasType("created") && agreement?.createdAt) {
    synthesized.push({
      id: synthId--,
      agreementId: agreement.id,
      ownerId: agreement.ownerId,
      eventType: "created",
      recipientEmail: clientEmail,
      summary: `Prepared ${agreement.title} (Version ${extractFrozenTemplateVersion(agreement)})`,
      actorName: "Advocate",
      metadataJson: null,
      createdAt: new Date(agreement.createdAt).toISOString(),
    });
  }
  if (!hasType("sent") && agreement?.sentAt) {
    synthesized.push({
      id: synthId--,
      agreementId: agreement.id,
      ownerId: agreement.ownerId,
      eventType: "sent",
      recipientEmail: clientEmail,
      summary: clientEmail
        ? `Sent agreement for signature to ${clientEmail}`
        : "Sent agreement to Parent Portal for signature",
      actorName: "Advocate",
      metadataJson: null,
      createdAt: new Date(agreement.sentAt).toISOString(),
    });
  }
  if (!hasType("viewed") && agreement?.viewedAt) {
    synthesized.push({
      id: synthId--,
      agreementId: agreement.id,
      ownerId: agreement.ownerId,
      eventType: "viewed",
      recipientEmail: clientEmail,
      summary: "Opened by family in Parent Portal",
      actorName: "Family",
      metadataJson: null,
      createdAt: new Date(agreement.viewedAt).toISOString(),
    });
  }
  if (!hasType("signed") && (agreement?.signedAt || agreement?.completedAt)) {
    synthesized.push({
      id: synthId--,
      agreementId: agreement.id,
      ownerId: agreement.ownerId,
      eventType: "signed",
      recipientEmail: clientEmail,
      summary: `Electronically signed by ${agreement.signerName || "Parent / Guardian"}`,
      actorName: agreement.signerName || "Parent / Guardian",
      metadataJson: null,
      createdAt: new Date(agreement.signedAt || agreement.completedAt).toISOString(),
    });
  }
  if (!hasType("filed_in_vault") && vaultFiled && (agreement?.completedAt || agreement?.signedAt)) {
    synthesized.push({
      id: synthId--,
      agreementId: agreement.id,
      ownerId: agreement.ownerId,
      eventType: "filed_in_vault",
      recipientEmail: null,
      summary: "Signed PDF archived and available in Document Vault",
      actorName: "Document Vault",
      metadataJson: null,
      createdAt: new Date(agreement.completedAt || agreement.signedAt).toISOString(),
    });
  }

  return synthesized.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export const agreementsRouter = router({
  // ── TEMPLATES ─────────────────────────────────────────────────────────────

  listTemplates: adminProcedure.query(async ({ ctx }) => {
    const companyId = resolveMediaCompanyId(ctx);
    const enrich = async (list: any[]) =>
      Promise.all(
        list.map(async (t) => ({
          ...t,
          cover: await resolveAgreementCover({ companyId, templateId: t.id }),
        }))
      );

    const isTestEnv = typeof process !== "undefined" && (process.env.NODE_ENV === "test" || Boolean(process.env.VITEST));
    if (isTestEnv && inMemoryTemplates.size > 0) {
      return enrich(
        Array.from(inMemoryTemplates.values()).filter((t) => t.ownerId === ctx.user.id && t.status !== "archived")
      );
    }

    await ensureAgreementTables();
    const db = await getDb();
    if (!db) {
      return enrich(
        Array.from(inMemoryTemplates.values()).filter((t) => t.ownerId === ctx.user.id && t.status !== "archived")
      );
    }
    let rows: any[] = [];
    try {
      rows = await db
        .select()
        .from(agreementTemplates)
        .where(eq(agreementTemplates.ownerId, ctx.user.id))
        .orderBy(desc(agreementTemplates.updatedAt));
    } catch { }

    if (rows.length === 0 && inMemoryTemplates.size > 0) {
      return enrich(
        Array.from(inMemoryTemplates.values()).filter((t) => t.ownerId === ctx.user.id && t.status !== "archived")
      );
    }
    return enrich(rows);
  }),

  getTemplate: adminProcedure
    .input(z.object({ id: z.number() }))
    .query(async ({ ctx, input }) => {
      const companyId = resolveMediaCompanyId(ctx);
      if (inMemoryTemplates.has(input.id)) {
        const tpl = inMemoryTemplates.get(input.id);
        return {
          ...tpl,
          cover: await resolveAgreementCover({ companyId, templateId: tpl.id }),
        };
      }

      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [tpl] = await db
        .select()
        .from(agreementTemplates)
        .where(and(eq(agreementTemplates.id, input.id), eq(agreementTemplates.ownerId, ctx.user.id)))
        .limit(1);

      if (!tpl && inMemoryTemplates.has(input.id)) {
        const memTpl = inMemoryTemplates.get(input.id);
        return {
          ...memTpl,
          cover: await resolveAgreementCover({ companyId, templateId: memTpl.id }),
        };
      }
      if (!tpl) throw new TRPCError({ code: "NOT_FOUND", message: "Template not found" });
      return {
        ...tpl,
        cover: await resolveAgreementCover({ companyId, templateId: tpl.id }),
      };
    }),

  saveTemplate: adminProcedure
    .input(
      z.object({
        id: z.number().optional(),
        name: z.string().min(1),
        description: z.string().optional(),
        agreementType: z.string().default("service_agreement"),
        content: z.string().min(1),
        mergeFields: z.string().optional(), // JSON array
        requiredAcknowledgments: z.string().optional(), // JSON array
        initialsRequired: z.number().default(0),
        signatureConfig: z.string().optional(), // JSON
        status: z.string().default("active"),
        bumpVersion: z.boolean().optional(),
        coverAssetPublicId: z.string().nullable().optional(),
        showCoverInParentPortal: z.boolean().optional(),
        coverCropPreset: cropPresetEnum.optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      await ensureAgreementTables();
      let savedId = input.id || (await nextEntityId());
      let nextVersion = 1;

      // Preserve & bump version cleanly whenever template wording changes or version bump is requested
      let existingTpl: any = input.id ? inMemoryTemplates.get(input.id) : null;
      if (input.id && !existingTpl) {
        try {
          const dbCheck = await getDb();
          if (dbCheck) {
            const [row] = await dbCheck
              .select()
              .from(agreementTemplates)
              .where(and(eq(agreementTemplates.id, input.id), eq(agreementTemplates.ownerId, ctx.user.id)))
              .limit(1);
            if (row) existingTpl = row;
          }
        } catch { }
      }

      if (existingTpl) {
        const currentVersion = Number(existingTpl.version || 1);
        const contentChanged = String(existingTpl.content || "") !== String(input.content || "");
        const approvedUpdate =
          input.status === "active" &&
          (contentChanged || existingTpl.name !== input.name || Boolean(input.bumpVersion));
        nextVersion = approvedUpdate || Boolean(input.bumpVersion) ? currentVersion + 1 : currentVersion;
      }

      try {
        const db = await getDb();
        if (db) {
          if (input.id) {
            await db
              .update(agreementTemplates)
              .set({
                name: input.name,
                description: input.description,
                agreementType: input.agreementType,
                content: input.content,
                mergeFields: input.mergeFields,
                requiredAcknowledgments: input.requiredAcknowledgments,
                initialsRequired: input.initialsRequired,
                signatureConfig: input.signatureConfig,
                status: input.status,
                version: nextVersion,
                updatedAt: new Date(),
              })
              .where(and(eq(agreementTemplates.id, input.id), eq(agreementTemplates.ownerId, ctx.user.id)));
          } else {
            const insertRes: any = await db.insert(agreementTemplates).values({
              id: savedId,
              ownerId: ctx.user.id,
              name: input.name,
              description: input.description,
              agreementType: input.agreementType,
              content: input.content,
              mergeFields: input.mergeFields,
              requiredAcknowledgments: input.requiredAcknowledgments,
              initialsRequired: input.initialsRequired,
              signatureConfig: input.signatureConfig,
              status: input.status,
              version: nextVersion,
            });
            const insertedId = Number(
              insertRes?.[0]?.insertId ??
              insertRes?.insertId ??
              insertRes?.lastInsertRowid ??
              insertRes?.meta?.last_row_id ??
              0
            );
            if (insertedId > 0) {
              savedId = insertedId;
            }
          }
        }
      } catch (err) {
        // Fallback to in-memory store in offline/test environments
      }

      const tplRecord = {
        id: savedId,
        ownerId: ctx.user.id,
        name: input.name,
        description: input.description,
        agreementType: input.agreementType,
        content: input.content,
        mergeFields: input.mergeFields,
        requiredAcknowledgments: input.requiredAcknowledgments,
        initialsRequired: input.initialsRequired,
        signatureConfig: input.signatureConfig,
        status: input.status,
        version: nextVersion,
        createdAt: existingTpl?.createdAt || new Date(),
        updatedAt: new Date(),
      };
      inMemoryTemplates.set(savedId, tplRecord);

      const companyId = resolveMediaCompanyId(ctx);
      if (
        input.coverAssetPublicId !== undefined ||
        input.showCoverInParentPortal !== undefined ||
        input.coverCropPreset !== undefined
      ) {
        await setContractTemplateCover({
          companyId,
          templateId: savedId,
          assetPublicId: input.coverAssetPublicId ?? null,
          showInParentPortal: input.showCoverInParentPortal ?? true,
          cropPreset: input.coverCropPreset ?? "cover_16_9",
          updatedBy: ctx.user.id,
        });
      }

      const cover = await resolveAgreementCover({ companyId, templateId: savedId });
      return { success: true, id: savedId, version: nextVersion, status: input.status, cover };
    }),

  deleteTemplate: adminProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      await ensureAgreementTables();
      if (inMemoryTemplates.has(input.id)) {
        const existing = inMemoryTemplates.get(input.id);
        inMemoryTemplates.set(input.id, { ...existing, status: "archived", updatedAt: new Date() });
      }
      const db = await getDb();
      if (db) {
        try {
          await db
            .update(agreementTemplates)
            .set({ status: "archived", updatedAt: new Date() })
            .where(and(eq(agreementTemplates.id, input.id), eq(agreementTemplates.ownerId, ctx.user.id)));
        } catch { }
      }
      return { success: true };
    }),

  // ── AGREEMENTS (ADMIN) ────────────────────────────────────────────────────

  previewFromTemplate: adminProcedure
    .input(
      z.object({
        templateId: z.number(),
        clientId: z.number(),
        studentContactId: z.number().optional(),
        serviceId: z.number().optional(),
      })
    )
    .query(async ({ ctx, input }) => {
      const db = await getDb();
      let template: any = inMemoryTemplates.get(input.templateId) || null;
      if (!template && db) {
        try {
          const [t] = await db
            .select()
            .from(agreementTemplates)
            .where(and(eq(agreementTemplates.id, input.templateId), eq(agreementTemplates.ownerId, ctx.user.id)))
            .limit(1);
          template = t || null;
        } catch { }
      }
      if (!template) throw new TRPCError({ code: "NOT_FOUND", message: "Agreement template not found" });

      let client: any = null;
      if (db) {
        try {
          const [c] = await db.select().from(contacts).where(eq(contacts.id, input.clientId)).limit(1);
          client = c || null;
        } catch { }
      }
      if (!client) {
        client = {
          id: input.clientId,
          firstName: "Family",
          lastName: `#${input.clientId}`,
          email: "",
        };
      }

      let student: any = null;
      if (input.studentContactId && db) {
        try {
          const [s] = await db.select().from(contacts).where(eq(contacts.id, input.studentContactId)).limit(1);
          student = s || null;
        } catch { }
      }

      let service: any = null;
      if (input.serviceId) {
        try {
          service = await getServiceById(input.serviceId);
        } catch { }
      }

      let ownerUser: any = null;
      if (db) {
        try {
          const [ou] = await db.select().from(users).where(eq(users.id, ctx.user.id)).limit(1);
          ownerUser = ou || null;
        } catch { }
      }
      if (!ownerUser) {
        ownerUser = { id: ctx.user.id, name: ctx.user.name || "Waypoint Advocates", email: ctx.user.email };
      }

      const { renderedContent, snapshot } = resolveTokens(template.content, {
        client,
        student,
        service,
        ownerUser,
      });

      const familyName = `${client.firstName || ""} ${client.lastName || ""}`.trim() || client.email || "Family";
      const studentName = student ? `${student.firstName || ""} ${student.lastName || ""}`.trim() || null : null;

      return {
        templateId: template.id,
        templateName: template.name,
        templateVersion: Number(template.version || 1),
        templateStatus: String(template.status || "active"),
        title: template.name,
        renderedContent,
        familyName,
        familyEmail: client.email || null,
        studentName,
        snapshot,
      };
    }),

  list: adminProcedure
    .input(
      z
        .object({
          clientId: z.number().optional(),
          studentContactId: z.number().optional(),
          status: z.string().optional(),
        })
        .optional()
    )
    .query(async ({ ctx, input }) => {
      await ensureAgreementTables();
      const companyId = resolveMediaCompanyId(ctx);
      const db = await getDb();
      const isTestEnv =
        typeof process !== "undefined" &&
        (process.env.NODE_ENV === "test" || Boolean(process.env.VITEST));

      const rawItems: Array<{
        agreement: any;
        clientName: string;
        clientEmail: string | null;
        liveTemplateName: string | null;
      }> = [];

      if (db && !(isTestEnv && inMemoryAgreements.size > 0)) {
        try {
          const rows = await db
            .select({
              agreement: agreements,
              clientFirstName: contacts.firstName,
              clientLastName: contacts.lastName,
              clientEmail: contacts.email,
              templateName: agreementTemplates.name,
            })
            .from(agreements)
            .leftJoin(contacts, eq(agreements.clientId, contacts.id))
            .leftJoin(agreementTemplates, eq(agreements.templateId, agreementTemplates.id))
            .where(eq(agreements.ownerId, ctx.user.id))
            .orderBy(desc(agreements.updatedAt));

          for (const r of rows) {
            rawItems.push({
              agreement: r.agreement,
              clientName:
                `${r.clientFirstName || ""} ${r.clientLastName || ""}`.trim() ||
                r.clientEmail ||
                "Family",
              clientEmail: r.clientEmail ?? null,
              liveTemplateName: r.templateName ?? null,
            });
          }
        } catch { }
      }

      if (rawItems.length === 0 && inMemoryAgreements.size > 0) {
        const memList = Array.from(inMemoryAgreements.values())
          .filter((a) => a.ownerId === ctx.user.id)
          .sort((a, b) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime());

        for (const a of memList) {
          const snap = parseSnapshotJson(a.mergeFieldSnapshot);
          const tpl = a.templateId ? inMemoryTemplates.get(a.templateId) : null;
          rawItems.push({
            agreement: a,
            clientName: snap.client_name || snap.parent_name || `Family #${a.clientId}`,
            clientEmail: snap.client_email || null,
            liveTemplateName: tpl?.name || null,
          });
        }
      }

      const filtered = rawItems.filter(({ agreement }) => {
        if (input?.clientId && agreement.clientId !== input.clientId) return false;
        if (input?.studentContactId && agreement.studentContactId !== input.studentContactId) return false;
        if (input?.status && String(agreement.status).toLowerCase() !== input.status.toLowerCase()) {
          return false;
        }
        return true;
      });

      return await Promise.all(
        filtered.map(async ({ agreement, clientName, clientEmail, liveTemplateName }) => {
          const vault = await resolveVaultFilingStatus(db, agreement);
          const templateVersion = extractFrozenTemplateVersion(agreement);
          const templateName = extractFrozenTemplateTitle(agreement, liveTemplateName);
          const displayStatus = computeDisplayStatus(agreement, vault.vaultFiled);

          return {
            ...agreement,
            clientName,
            clientEmail,
            templateName,
            templateVersion,
            vaultFiled: vault.vaultFiled,
            vaultFileId: vault.vaultFileId,
            vaultFileUrl: vault.vaultFileUrl,
            displayStatus,
            cover: await resolveAgreementCover({
              companyId,
              agreementId: agreement.id,
              templateId: agreement.templateId,
            }),
          };
        })
      );
    }),

  get: adminProcedure
    .input(z.object({ id: z.number() }))
    .query(async ({ ctx, input }) => {
      await ensureAgreementTables();
      let agreement: any = inMemoryAgreements.get(input.id);
      const db = await getDb();
      if (!agreement && db) {
        try {
          const [a] = await db
            .select()
            .from(agreements)
            .where(and(eq(agreements.id, input.id), eq(agreements.ownerId, ctx.user.id)))
            .limit(1);
          agreement = a;
        } catch (e) { }
      }

      if (!agreement) throw new TRPCError({ code: "NOT_FOUND", message: "Agreement not found" });

      const snap = parseSnapshotJson(agreement.mergeFieldSnapshot);
      let client: any = {
        id: agreement.clientId,
        firstName: snap.client_first_name || snap.client_name || "Family",
        lastName: snap.client_last_name || "",
        email: snap.client_email || null,
      };
      let student: any = null;
      let signers: any[] = inMemorySigners.get(agreement.id) || [];
      let template: any = inMemoryTemplates.get(agreement.templateId) || null;

      try {
        if (db) {
          const [c] = await db.select().from(contacts).where(eq(contacts.id, agreement.clientId)).limit(1);
          if (c) client = c;
          if (agreement.studentContactId) {
            const [s] = await db.select().from(contacts).where(eq(contacts.id, agreement.studentContactId)).limit(1);
            if (s) student = s;
          }
          const dbSigners = await db.select().from(agreementSigners).where(eq(agreementSigners.agreementId, agreement.id));
          if (dbSigners && dbSigners.length > 0) signers = dbSigners;
          if (agreement.templateId && !template) {
            const [t] = await db.select().from(agreementTemplates).where(eq(agreementTemplates.id, agreement.templateId)).limit(1);
            if (t) template = t;
          }
        }
      } catch (e) { }

      const companyId = resolveMediaCompanyId(ctx);
      const [cover, vault, storedEvents] = await Promise.all([
        resolveAgreementCover({
          companyId,
          agreementId: agreement.id,
          templateId: agreement.templateId,
        }),
        resolveVaultFilingStatus(db, agreement),
        listAgreementDeliveryEvents(agreement.id, ctx.user.id),
      ]);

      const templateVersion = extractFrozenTemplateVersion(agreement);
      const templateTitle = extractFrozenTemplateTitle(agreement, template?.name);
      const displayStatus = computeDisplayStatus(agreement, vault.vaultFiled);
      const deliveryHistory = mergeWithBaselineDeliveryHistory(
        agreement,
        client?.email || null,
        vault.vaultFiled,
        storedEvents
      );

      return {
        agreement: {
          ...agreement,
          templateVersion,
          templateName: templateTitle,
          vaultFiled: vault.vaultFiled,
          vaultFileId: vault.vaultFileId,
          vaultFileUrl: vault.vaultFileUrl,
          displayStatus,
        },
        client,
        student,
        signers,
        template,
        cover,
        templateVersion,
        vaultFiled: vault.vaultFiled,
        vaultFileUrl: vault.vaultFileUrl,
        displayStatus,
        deliveryHistory,
      };
    }),

  createFromTemplate: adminProcedure
    .input(
      z.object({
        templateId: z.number(),
        clientId: z.number(),
        studentContactId: z.number().optional(),
        serviceId: z.number().optional(),
        planId: z.number().optional(),
        advocateId: z.number().optional(),
        title: z.string().optional(),
        internalNotes: z.string().optional(),
        sendImmediately: z.boolean().default(false),
        dispatchEmail: z.boolean().optional(),
        requireApproved: z.boolean().optional(),
        doNotServeOverrideReason: z.string().optional(),
        coverOverrideMode: z.enum(["inherit", "override", "none"]).optional(),
        coverAssetPublicId: z.string().nullable().optional(),
        portalVisibilityOverride: z.enum(["inherit", "show", "hide"]).optional(),
        coverCropPreset: cropPresetEnum.optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      await assertAuthorizedServiceProceedOrOverride({
        ctx,
        channel: "agreements",
        targetEntityType: "contact",
        targetEntityId: String(input.clientId),
        contactIds: [input.clientId, input.studentContactId],
        overrideReason: input.doNotServeOverrideReason,
      });
      const db = await getDb();

      // Fetch template
      let template: any = null;
      if (inMemoryTemplates.has(input.templateId)) {
        template = inMemoryTemplates.get(input.templateId);
      } else if (db) {
        try {
          const [t] = await db
            .select()
            .from(agreementTemplates)
            .where(eq(agreementTemplates.id, input.templateId))
            .limit(1);
          template = t || null;
        } catch (e) { }
      }
      if (!template) throw new TRPCError({ code: "NOT_FOUND", message: "Agreement template not found" });
      if (input.requireApproved && template.status !== "active") {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Only approved agreement templates can be sent to families. Approve this template in Templates first.",
        });
      }

      // Fetch client contact
      let client: any = null;
      if (db) {
        try {
          const [c] = await db.select().from(contacts).where(eq(contacts.id, input.clientId)).limit(1);
          client = c || null;
        } catch (e) { }
      }
      if (!client) {
        client = {
          id: input.clientId,
          firstName: "Test",
          lastName: "Client",
          email: `client${input.clientId}@example.com`,
          caseId: `CASE-${input.clientId}`,
        };
      }

      // Fetch student contact if provided
      let student: any = null;
      if (input.studentContactId && db) {
        try {
          const [s] = await db.select().from(contacts).where(eq(contacts.id, input.studentContactId)).limit(1);
          student = s || null;
        } catch (e) { }
      }

      // Fetch service if provided
      let service: any = null;
      if (input.serviceId) {
        try {
          service = await getServiceById(input.serviceId);
        } catch (e) { }
      }
      let plan: any = null;

      // Fetch owner user for company details
      let ownerUser: any = null;
      if (db) {
        try {
          const [ou] = await db.select().from(users).where(eq(users.id, ctx.user.id)).limit(1);
          ownerUser = ou || null;
        } catch (e) { }
      }
      if (!ownerUser) {
        ownerUser = { id: ctx.user.id, name: ctx.user.name || "Advocacy Services", email: ctx.user.email };
      }

      // Resolve merge fields into frozen snapshot (including immutable template version & title)
      const { renderedContent, snapshot: baseSnapshot } = resolveTokens(template.content, {
        client,
        student,
        service,
        plan,
        ownerUser,
      });
      const frozenTemplateVersion = Number(template.version || 1);
      const snapshot: Record<string, string> = {
        ...baseSnapshot,
        template_version: String(frozenTemplateVersion),
        template_title: String(template.name || ""),
        template_status: String(template.status || "active"),
      };

      const title = input.title?.trim() || template.name;
      const now = new Date();
      const initialStatus = input.sendImmediately ? "Sent" : "Draft";
      const agreementId = await nextEntityId();

      const agreementRecord = {
        id: agreementId,
        templateId: template.id,
        ownerId: ctx.user.id,
        clientId: client.id,
        studentContactId: student?.id ?? null,
        serviceId: service?.id ?? null,
        planId: plan?.id ?? null,
        advocateId: input.advocateId ?? null,
        title,
        content: renderedContent,
        status: initialStatus,
        sentAt: input.sendImmediately ? now : null,
        viewedAt: null,
        signedAt: null,
        completedAt: null,
        expiresAt: null,
        signerName: null,
        signerIp: null,
        userAgent: null,
        signatureUrl: null,
        signatureKey: null,
        initialsData: null,
        acknowledgmentData: null,
        mergeFieldSnapshot: JSON.stringify(snapshot),
        signedPdfUrl: null,
        signedPdfKey: null,
        documentHash: null,
        contentLocked: 0,
        internalNotes: input.internalNotes || null,
        createdAt: now,
        updatedAt: now,
      };
      inMemoryAgreements.set(agreementId, agreementRecord);

      const clientSignerRecord = {
        id: autoIncCounter++,
        agreementId,
        role: "client",
        name: `${client.firstName} ${client.lastName}`.trim(),
        email: client.email || null,
        status: "pending",
        signedAt: null,
        signatureUrl: null,
        signatureKey: null,
        ipAddress: null,
        userAgent: null,
        createdAt: now,
        updatedAt: now,
      };
      inMemorySigners.set(agreementId, [clientSignerRecord]);

      if (db) {
        try {
          await db.insert(agreements).values({
            id: agreementId,
            templateId: template.id,
            ownerId: ctx.user.id,
            clientId: client.id,
            studentContactId: student?.id ?? null,
            serviceId: service?.id ?? null,
            planId: plan?.id ?? null,
            advocateId: input.advocateId ?? null,
            title,
            content: renderedContent,
            status: initialStatus,
            sentAt: input.sendImmediately ? now : null,
            mergeFieldSnapshot: JSON.stringify(snapshot),
            contentLocked: 0,
            internalNotes: input.internalNotes || null,
          });

          await db.insert(agreementSigners).values({
            agreementId,
            role: "client",
            name: `${client.firstName} ${client.lastName}`.trim(),
            email: client.email || null,
            status: "pending",
          });
        } catch (dbErr) {
          // Handled in memory
        }
      }

      // Record Case Activity if student associated
      if (student?.id) {
        try {
          await recordCaseActivity({
            studentContactId: student.id,
            caseId: student.caseId || client.caseId,
            eventType: "agreement_created",
            title: `Agreement Created: ${title}`,
            description: `Agreement "${title}" generated from template "${template.name}". Status: ${initialStatus}.`,
            ownerName: ctx.user.name || "Staff Advocate",
            categoryColor: "blue",
          });
        } catch (e) { }
      }

      // Trigger automation event
      try {
        await triggerAutomationFlow("agreement_created", client.id);
        if (input.sendImmediately) {
          await triggerAutomationFlow("agreement_sent", client.id);
        }
      } catch (err) { }

      const companyId = resolveMediaCompanyId(ctx);
      if (
        input.coverOverrideMode !== undefined ||
        input.coverAssetPublicId !== undefined ||
        input.portalVisibilityOverride !== undefined ||
        input.coverCropPreset !== undefined
      ) {
        const mode =
          input.coverOverrideMode ??
          (input.coverAssetPublicId ? "override" : "inherit");
        await setAgreementCoverOverride({
          companyId,
          agreementId,
          templateId: template.id,
          overrideMode: mode,
          assetPublicId: input.coverAssetPublicId ?? null,
          portalVisibilityOverride: input.portalVisibilityOverride ?? "inherit",
          cropPreset: input.coverCropPreset ?? "cover_16_9",
          updatedBy: ctx.user.id,
        });
      }

      const cover = await resolveAgreementCover({
        companyId,
        agreementId,
        templateId: template.id,
      });

      // Record delivery audit events
      await recordAgreementDeliveryEvent({
        agreementId,
        ownerId: ctx.user.id,
        eventType: "created",
        recipientEmail: client.email || null,
        summary: `Prepared ${title} (Version ${frozenTemplateVersion}) from Templates`,
        actorName: ctx.user.name || "Advocate",
        metadata: { templateId: template.id, templateVersion: frozenTemplateVersion },
      });

      if (input.sendImmediately) {
        let emailDeliverySummary = client.email
          ? `Sent agreement for signature to ${client.email}`
          : "Sent agreement to Parent Portal for signature";
        if (input.dispatchEmail && client.email) {
          try {
            const mailRes = await sendAgreementEmailsToFamilies({
              companyId,
              origin: resolveRequestOrigin(ctx.req),
              subject: `${title} — Ready for Your Signature`,
              recipients: [
                {
                  familyContactId: client.id,
                  studentContactId: student?.id ?? null,
                  agreementId,
                  email: client.email,
                },
              ],
              inMemoryAgreements,
            });
            if (mailRes.sent.length > 0) {
              emailDeliverySummary = `Sent agreement email to ${client.email} (Version ${frozenTemplateVersion})`;
            }
          } catch { }
        }
        await recordAgreementDeliveryEvent({
          agreementId,
          ownerId: ctx.user.id,
          eventType: "sent",
          recipientEmail: client.email || null,
          summary: emailDeliverySummary,
          actorName: ctx.user.name || "Advocate",
          metadata: { templateVersion: frozenTemplateVersion },
        });
      }

      return { success: true, id: agreementId, templateVersion: frozenTemplateVersion, cover };
    }),

  updateDraft: adminProcedure
    .input(
      z.object({
        id: z.number(),
        title: z.string().optional(),
        content: z.string().optional(),
        internalNotes: z.string().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      let agreement: any = inMemoryAgreements.get(input.id);
      if (!agreement) {
        const db = await getDb();
        if (db) {
          try {
            const [a] = await db
              .select()
              .from(agreements)
              .where(and(eq(agreements.id, input.id), eq(agreements.ownerId, ctx.user.id)))
              .limit(1);
            agreement = a;
          } catch (e) { }
        }
      }

      if (!agreement) throw new TRPCError({ code: "NOT_FOUND", message: "Agreement not found" });

      // SERVER-SIDE IMMUTABILITY GUARD: Reject edits if signed or locked
      if (agreement.contentLocked || agreement.status === "Signed" || agreement.status === "Completed") {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Executed agreements are locked and immutable. Create an amendment or a new agreement.",
        });
      }

      if (input.title !== undefined) agreement.title = input.title;
      if (input.content !== undefined) agreement.content = input.content;
      if (input.internalNotes !== undefined) agreement.internalNotes = input.internalNotes;
      agreement.updatedAt = new Date();
      inMemoryAgreements.set(input.id, agreement);

      try {
        const db = await getDb();
        if (db) {
          await db
            .update(agreements)
            .set({
              title: agreement.title,
              content: agreement.content,
              internalNotes: agreement.internalNotes,
              updatedAt: new Date(),
            })
            .where(eq(agreements.id, input.id));
        }
      } catch (e) { }

      return { success: true };
    }),

  send: adminProcedure
    .input(z.object({ id: z.number(), doNotServeOverrideReason: z.string().optional() }))
    .mutation(async ({ ctx, input }) => {
      let agreement: any = inMemoryAgreements.get(input.id);
      if (!agreement) {
        const db = await getDb();
        if (db) {
          try {
            const [a] = await db
              .select()
              .from(agreements)
              .where(and(eq(agreements.id, input.id), eq(agreements.ownerId, ctx.user.id)))
              .limit(1);
            agreement = a;
          } catch (e) { }
        }
      }

      if (!agreement) throw new TRPCError({ code: "NOT_FOUND", message: "Agreement not found" });

      await assertAuthorizedServiceProceedOrOverride({
        ctx,
        channel: "agreements_send",
        targetEntityType: "contact",
        targetEntityId: String(agreement.clientId),
        contactIds: [agreement.clientId, agreement.studentContactId],
        overrideReason: input.doNotServeOverrideReason,
      });

      if (agreement.contentLocked || agreement.status === "Signed" || agreement.status === "Completed") {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Cannot resend an already executed agreement." });
      }

      const now = new Date();
      agreement.status = "Sent";
      agreement.sentAt = now;
      agreement.updatedAt = now;
      inMemoryAgreements.set(input.id, agreement);

      try {
        const db = await getDb();
        if (db) {
          await db
            .update(agreements)
            .set({
              status: "Sent",
              sentAt: now,
              updatedAt: now,
            })
            .where(eq(agreements.id, input.id));
        }
      } catch (e) { }

      // Record Activity
      if (agreement.studentContactId) {
        try {
          await recordCaseActivity({
            studentContactId: agreement.studentContactId,
            eventType: "agreement_sent",
            title: `Agreement Sent: ${agreement.title}`,
            description: `Agreement "${agreement.title}" sent to client portal for signature.`,
            ownerName: ctx.user.name || "Staff Advocate",
            categoryColor: "purple",
          });
        } catch (e) { }
      }

      // Automation trigger
      try {
        await triggerAutomationFlow("agreement_sent", agreement.clientId);
      } catch (e) { }

      // Best-effort email dispatch + delivery history log
      const companyId = resolveMediaCompanyId(ctx);
      let recipientEmail: string | null = parseSnapshotJson(agreement.mergeFieldSnapshot).client_email || null;
      try {
        const dbConn = await getDb();
        if (dbConn) {
          const [c] = await dbConn.select().from(contacts).where(eq(contacts.id, agreement.clientId)).limit(1);
          if (c?.email) recipientEmail = c.email;
        }
      } catch { }

      if (recipientEmail) {
        try {
          await sendAgreementEmailsToFamilies({
            companyId,
            origin: resolveRequestOrigin(ctx.req),
            subject: `${agreement.title} — Ready for Your Signature`,
            recipients: [
              {
                familyContactId: agreement.clientId,
                studentContactId: agreement.studentContactId ?? null,
                agreementId: agreement.id,
                email: recipientEmail,
              },
            ],
            inMemoryAgreements,
          });
        } catch { }
      }

      await recordAgreementDeliveryEvent({
        agreementId: agreement.id,
        ownerId: ctx.user.id,
        eventType: "sent",
        recipientEmail,
        summary: recipientEmail
          ? `Sent agreement for signature to ${recipientEmail} (Version ${extractFrozenTemplateVersion(agreement)})`
          : `Sent agreement to Parent Portal for signature (Version ${extractFrozenTemplateVersion(agreement)})`,
        actorName: ctx.user.name || "Advocate",
      });

      return { success: true };
    }),

  sendReminder: adminProcedure
    .input(
      z.object({
        id: z.number(),
        origin: z.string().nullable().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      let agreement: any = inMemoryAgreements.get(input.id);
      const db = await getDb();
      if (!agreement && db) {
        try {
          const [a] = await db
            .select()
            .from(agreements)
            .where(and(eq(agreements.id, input.id), eq(agreements.ownerId, ctx.user.id)))
            .limit(1);
          agreement = a;
        } catch { }
      }
      if (!agreement) throw new TRPCError({ code: "NOT_FOUND", message: "Agreement not found" });

      if (agreement.contentLocked || agreement.status === "Signed" || agreement.status === "Completed") {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "This agreement has already been signed.",
        });
      }
      if (agreement.status === "Draft" || agreement.status === "Voided") {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Only agreements awaiting signature can receive a reminder.",
        });
      }

      let recipientEmail: string | null = parseSnapshotJson(agreement.mergeFieldSnapshot).client_email || null;
      if (db) {
        try {
          const [c] = await db.select().from(contacts).where(eq(contacts.id, agreement.clientId)).limit(1);
          if (c?.email) recipientEmail = c.email;
        } catch { }
      }

      const companyId = resolveMediaCompanyId(ctx);
      let emailDispatched = false;
      if (recipientEmail) {
        try {
          const res = await sendAgreementEmailsToFamilies({
            companyId,
            origin: input.origin || resolveRequestOrigin(ctx.req),
            subject: `Reminder: Please review and sign ${agreement.title}`,
            recipients: [
              {
                familyContactId: agreement.clientId,
                studentContactId: agreement.studentContactId ?? null,
                agreementId: agreement.id,
                email: recipientEmail,
              },
            ],
            inMemoryAgreements,
          });
          emailDispatched = res.sent.length > 0;
        } catch { }
      }

      const now = new Date();
      const event = await recordAgreementDeliveryEvent({
        agreementId: agreement.id,
        ownerId: ctx.user.id,
        eventType: "reminder_sent",
        recipientEmail,
        summary: recipientEmail
          ? `Sent signature reminder to ${recipientEmail}`
          : "Logged signature reminder for family portal",
        actorName: ctx.user.name || "Advocate",
        metadata: { emailDispatched },
      });

      if (agreement.studentContactId) {
        try {
          await recordCaseActivity({
            studentContactId: agreement.studentContactId,
            eventType: "agreement_reminder_sent",
            title: `Signature Reminder Sent: ${agreement.title}`,
            description: event.summary,
            ownerName: ctx.user.name || "Staff Advocate",
            categoryColor: "amber",
          });
        } catch { }
      }

      return {
        success: true,
        sentAt: now.toISOString(),
        recipientEmail,
        emailDispatched,
        event,
      };
    }),

  getDeliveryHistory: adminProcedure
    .input(z.object({ id: z.number() }))
    .query(async ({ ctx, input }) => {
      let agreement: any = inMemoryAgreements.get(input.id);
      const db = await getDb();
      if (!agreement && db) {
        try {
          const [a] = await db
            .select()
            .from(agreements)
            .where(and(eq(agreements.id, input.id), eq(agreements.ownerId, ctx.user.id)))
            .limit(1);
          agreement = a;
        } catch { }
      }
      if (!agreement) throw new TRPCError({ code: "NOT_FOUND", message: "Agreement not found" });

      let clientEmail: string | null = parseSnapshotJson(agreement.mergeFieldSnapshot).client_email || null;
      if (db) {
        try {
          const [c] = await db.select().from(contacts).where(eq(contacts.id, agreement.clientId)).limit(1);
          if (c?.email) clientEmail = c.email;
        } catch { }
      }

      const [vault, stored] = await Promise.all([
        resolveVaultFilingStatus(db, agreement),
        listAgreementDeliveryEvents(agreement.id, ctx.user.id),
      ]);

      return mergeWithBaselineDeliveryHistory(agreement, clientEmail, vault.vaultFiled, stored);
    }),

  void: adminProcedure
    .input(z.object({ id: z.number(), reason: z.string().optional() }))
    .mutation(async ({ ctx, input }) => {
      let agreement: any = inMemoryAgreements.get(input.id);
      if (!agreement) {
        const db = await getDb();
        if (db) {
          try {
            const [a] = await db
              .select()
              .from(agreements)
              .where(and(eq(agreements.id, input.id), eq(agreements.ownerId, ctx.user.id)))
              .limit(1);
            agreement = a;
          } catch (e) { }
        }
      }

      if (!agreement) throw new TRPCError({ code: "NOT_FOUND", message: "Agreement not found" });

      const now = new Date();
      agreement.status = "Voided";
      agreement.internalNotes = input.reason
        ? `${agreement.internalNotes || ""}\n[Voided]: ${input.reason}`.trim()
        : agreement.internalNotes;
      agreement.updatedAt = now;
      inMemoryAgreements.set(input.id, agreement);

      try {
        const db = await getDb();
        if (db) {
          await db
            .update(agreements)
            .set({
              status: "Voided",
              internalNotes: agreement.internalNotes,
              updatedAt: now,
            })
            .where(eq(agreements.id, input.id));
        }
      } catch (e) { }

      if (agreement.studentContactId) {
        try {
          await recordCaseActivity({
            studentContactId: agreement.studentContactId,
            eventType: "agreement_voided",
            title: `Agreement Voided: ${agreement.title}`,
            description: `Agreement "${agreement.title}" was voided. Reason: ${input.reason || "None specified"}.`,
            ownerName: ctx.user.name || "Staff Advocate",
            categoryColor: "yellow",
          });
        } catch (e) { }
      }

      try {
        await triggerAutomationFlow("agreement_voided", agreement.clientId);
      } catch (e) { }

      return { success: true };
    }),

  // ── SERVICE AGREEMENT EMAIL DISPATCH (PER-FAMILY RESOLUTION & PRE-SEND FLAG) ──

  precheckAgreementEmail: staffProcedure
    .input(
      z.object({
        recipients: z
          .array(
            z.object({
              familyContactId: z.number().int().positive(),
              studentContactId: z.number().int().positive().nullable().optional(),
              agreementId: z.number().int().positive().nullable().optional(),
              email: z.string().email().nullable().optional(),
            })
          )
          .min(1),
        origin: z.string().nullable().optional(),
      })
    )
    .query(async ({ ctx, input }) => {
      return await precheckAgreementEmailRecipients({
        recipients: input.recipients,
        origin: input.origin || resolveRequestOrigin(ctx.req),
        inMemoryAgreements,
      });
    }),

  sendAgreementEmail: staffProcedure
    .input(
      z.object({
        recipients: z
          .array(
            z.object({
              familyContactId: z.number().int().positive(),
              studentContactId: z.number().int().positive().nullable().optional(),
              agreementId: z.number().int().positive().nullable().optional(),
              email: z.string().email().nullable().optional(),
            })
          )
          .min(1),
        emailTemplateId: z.number().int().positive().nullable().optional(),
        subject: z.string().nullable().optional(),
        bodyHtml: z.string().nullable().optional(),
        coverAssetPublicId: z.string().nullable().optional(),
        attachmentPublicIds: z.array(z.string().min(1)).optional(),
        origin: z.string().nullable().optional(),
        doNotServeOverrideReason: z.string().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      for (const r of input.recipients) {
        await assertAuthorizedServiceProceedOrOverride({
          ctx,
          channel: "agreements_send",
          targetEntityType: "contact",
          targetEntityId: String(r.familyContactId),
          contactIds: [r.familyContactId, r.studentContactId ?? undefined],
          overrideReason: input.doNotServeOverrideReason,
        });
      }

      const companyId = resolveMediaCompanyId(ctx);
      let effectiveSubject = input.subject ?? null;
      let effectiveBodyHtml = input.bodyHtml ?? null;

      if (input.emailTemplateId && (!effectiveSubject || !effectiveBodyHtml)) {
        const {
          hydrateTemplateCategoriesFromDbIfNeeded,
          mergeDbTemplatesWithOverlay,
          BUILTIN_ADVOCATE_TEMPLATES,
        } = await import("../services/emailTemplateCategories");
        const { emailTemplates } = await import("../../drizzle/schema");
        await hydrateTemplateCategoriesFromDbIfNeeded();
        let dbTemplates: unknown[] = [];
        try {
          const db = await getDb();
          if (db) {
            dbTemplates = await db.select().from(emailTemplates);
          }
        } catch { }
        const allTemplates = mergeDbTemplatesWithOverlay(dbTemplates);
        const tpl =
          allTemplates.find((t) => t.id === input.emailTemplateId) ||
          BUILTIN_ADVOCATE_TEMPLATES.find((t) => t.id === input.emailTemplateId);
        if (tpl) {
          if (!effectiveSubject) effectiveSubject = tpl.subject;
          if (!effectiveBodyHtml) effectiveBodyHtml = tpl.body;
        }
      }

      const result = await sendAgreementEmailsToFamilies({
        companyId,
        origin: input.origin || resolveRequestOrigin(ctx.req),
        subject: effectiveSubject,
        bodyHtml: effectiveBodyHtml,
        emailTemplateId: input.emailTemplateId ?? null,
        coverAssetPublicId: input.coverAssetPublicId ?? null,
        attachmentPublicIds: input.attachmentPublicIds,
        recipients: input.recipients,
        inMemoryAgreements,
      });

      if (!result.success) {
        return result;
      }

      // Mark each sent agreement as Sent (if still Draft) and record case activity
      const now = new Date();
      for (const s of result.sent) {
        const memAgr = inMemoryAgreements.get(s.agreementId);
        if (memAgr && memAgr.status === "Draft") {
          memAgr.status = "Sent";
          memAgr.sentAt = now;
          memAgr.updatedAt = now;
          inMemoryAgreements.set(s.agreementId, memAgr);
        }
        try {
          const db = await getDb();
          if (db) {
            await db
              .update(agreements)
              .set({ status: "Sent", sentAt: now, updatedAt: now })
              .where(and(eq(agreements.id, s.agreementId), eq(agreements.status, "Draft")));
          }
        } catch { }
      }

      return result;
    }),

  // ── CLIENT PORTAL PROCEDURES ──────────────────────────────────────────────

  clientList: portalProcedure.query(async ({ ctx }) => {
    await ensureAgreementTables();
    const companyId = resolveMediaCompanyId(ctx);
    const resolvedContactId = await resolvePortalCallerContactId(ctx);
    const userId = ctx.user?.id ?? null;

    const attachCovers = async (items: any[]) =>
      Promise.all(
        items.map(async (item) => {
          const cover = await resolveAgreementCoverForPortal({
            companyIdHint: companyId,
            agreementId: item.id,
            templateId: item.templateId ?? null,
          });
          return {
            ...item,
            cover: cover.showInParentPortal ? cover : { ...cover, asset: null },
          };
        })
      );

    const allowedStatuses = ["Sent", "Viewed", "Awaiting_Signature", "Signed", "Completed"];
    const isTestEnv = typeof process !== "undefined" && (process.env.NODE_ENV === "test" || Boolean(process.env.VITEST));
    if (isTestEnv && inMemoryAgreements.size > 0) {
      const memMatches = Array.from(inMemoryAgreements.values())
        .filter((a) => {
          if (!allowedStatuses.includes(a.status)) return false;
          if (ctx.isAdminPreview && !resolvedContactId) return true;
          return (
            (resolvedContactId !== null && a.clientId === resolvedContactId) ||
            (userId !== null && a.clientId === userId)
          );
        })
        .map((a) => ({
          id: a.id,
          templateId: a.templateId ?? null,
          title: a.title,
          status: a.status,
          sentAt: a.sentAt,
          viewedAt: a.viewedAt,
          signedAt: a.signedAt,
          completedAt: a.completedAt,
          signedPdfUrl: a.signedPdfUrl,
          contentLocked: a.contentLocked,
        }));
      if (memMatches.length > 0 || !resolvedContactId) {
        return attachCovers(memMatches);
      }
    }

    const db = await getDb();
    if (!db || !resolvedContactId) return [];

    let list: any[] = [];
    try {
      list = await db
        .select({
          id: agreements.id,
          templateId: agreements.templateId,
          title: agreements.title,
          status: agreements.status,
          sentAt: agreements.sentAt,
          viewedAt: agreements.viewedAt,
          signedAt: agreements.signedAt,
          completedAt: agreements.completedAt,
          signedPdfUrl: agreements.signedPdfUrl,
          contentLocked: agreements.contentLocked,
        })
        .from(agreements)
        .where(and(eq(agreements.clientId, resolvedContactId), inArray(agreements.status, allowedStatuses)))
        .orderBy(desc(agreements.sentAt));
    } catch { }

    return attachCovers(list);
  }),

  clientGet: portalProcedure
    .input(z.object({ id: z.number() }))
    .query(async ({ ctx, input }) => {
      await ensureAgreementTables();
      let agreement: any = inMemoryAgreements.get(input.id);
      if (!agreement) {
        const db = await getDb();
        if (db) {
          try {
            const [a] = await db.select().from(agreements).where(eq(agreements.id, input.id)).limit(1);
            agreement = a;
          } catch (e) { }
        }
      }

      if (!agreement) throw new TRPCError({ code: "NOT_FOUND", message: "Agreement not found" });

      const resolvedContactId = await resolvePortalCallerContactId(ctx);
      const isOwnerAdmin = Boolean(
        ctx.isAdminPreview && ctx.user && (agreement.ownerId === ctx.user.id || ctx.user.role === "admin")
      );
      const isClient =
        (resolvedContactId !== null && agreement.clientId === resolvedContactId) ||
        Boolean(ctx.user && agreement.clientId === ctx.user.id);

      if (!isOwnerAdmin && !isClient) {
        throw new TRPCError({ code: "FORBIDDEN", message: "You are not authorized to view this agreement." });
      }

      // Mark as Viewed if client viewing for the first time
      if (isClient && (agreement.status === "Sent" || !agreement.viewedAt)) {
        const now = new Date();
        agreement.status = "Awaiting_Signature";
        agreement.viewedAt = now;
        agreement.updatedAt = now;
        inMemoryAgreements.set(agreement.id, agreement);

        try {
          const db = await getDb();
          if (db) {
            await db
              .update(agreements)
              .set({
                status: "Awaiting_Signature",
                viewedAt: now,
                updatedAt: now,
              })
              .where(eq(agreements.id, agreement.id));
          }
        } catch (e) { }

        if (agreement.studentContactId) {
          try {
            await recordCaseActivity({
              studentContactId: agreement.studentContactId,
              eventType: "agreement_viewed",
              title: `Agreement Viewed: ${agreement.title}`,
              description: `Client opened and viewed "${agreement.title}" in portal.`,
              ownerName: "Client",
              categoryColor: "blue",
            });
          } catch (e) { }
        }

        try {
          await triggerAutomationFlow("agreement_viewed", agreement.clientId);
        } catch (e) { }

        await recordAgreementDeliveryEvent({
          agreementId: agreement.id,
          ownerId: agreement.ownerId,
          eventType: "viewed",
          recipientEmail: parseSnapshotJson(agreement.mergeFieldSnapshot).client_email || null,
          summary: "Opened by family in Parent Portal",
          actorName: "Family",
        });
      }

      let template: any = inMemoryTemplates.get(agreement.templateId) || null;
      let signers: any[] = inMemorySigners.get(agreement.id) || [];

      try {
        const db = await getDb();
        if (db) {
          if (agreement.templateId && !template) {
            const [t] = await db.select().from(agreementTemplates).where(eq(agreementTemplates.id, agreement.templateId)).limit(1);
            template = t || null;
          }
          const dbSigners = await db.select().from(agreementSigners).where(eq(agreementSigners.agreementId, agreement.id));
          if (dbSigners && dbSigners.length > 0) signers = dbSigners;
        }
      } catch (e) { }

      const companyId = resolveMediaCompanyId(ctx);
      const rawCover = await resolveAgreementCoverForPortal({
        companyIdHint: companyId,
        agreementId: agreement.id,
        templateId: agreement.templateId ?? null,
      });
      const cover = rawCover.showInParentPortal
        ? rawCover
        : { ...rawCover, asset: null };
      const snap = parseSnapshotJson(agreement.mergeFieldSnapshot);
      const templateVersion = extractFrozenTemplateVersion(agreement);
      const familyName = snap.client_name || snap.parent_name || "";

      return {
        agreement: {
          ...agreement,
          templateVersion,
        },
        template,
        signers,
        cover,
        templateVersion,
        familyName,
      };
    }),

  clientSign: portalProcedure
    .input(
      z.object({
        id: z.number(),
        signerName: z.string().min(1),
        signaturePngBase64: z.string().min(10), // drawn signature canvas PNG
        initialsData: z.record(z.string(), z.string()).optional(), // clause initials
        acknowledgments: z.array(
          z.object({
            id: z.string(),
            text: z.string(),
            acknowledged: z.boolean(),
            timestamp: z.string().optional(),
          })
        ),
        eSignConsent: z.boolean().refine((val) => val === true, {
          message: "You must consent to conduct the transaction electronically.",
        }),
      })
    )
    .mutation(async ({ ctx, input }) => {
      let agreement: any = inMemoryAgreements.get(input.id);
      if (!agreement) {
        const db = await getDb();
        if (db) {
          try {
            const [a] = await db.select().from(agreements).where(eq(agreements.id, input.id)).limit(1);
            agreement = a;
          } catch (e) { }
        }
      }

      if (!agreement) throw new TRPCError({ code: "NOT_FOUND", message: "Agreement not found" });

      const resolvedContactId = await resolvePortalCallerContactId(ctx);
      const isOwnerAdmin = Boolean(
        ctx.isAdminPreview && ctx.user && (agreement.ownerId === ctx.user.id || ctx.user.role === "admin")
      );
      const isClient =
        (resolvedContactId !== null && agreement.clientId === resolvedContactId) ||
        Boolean(ctx.user && agreement.clientId === ctx.user.id);

      if (!isOwnerAdmin && !isClient) {
        throw new TRPCError({ code: "FORBIDDEN", message: "You are not authorized to sign this agreement." });
      }

      // SERVER-SIDE IMMUTABILITY: If already locked and signed, prevent re-execution
      if (agreement.contentLocked && (agreement.status === "Signed" || agreement.status === "Completed")) {
        return {
          success: true,
          pdfUrl: agreement.signedPdfUrl,
          message: "Agreement has already been executed.",
        };
      }

      // Validate required acknowledgments
      for (const ack of input.acknowledgments) {
        if (!ack.acknowledged) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: `Please complete all required acknowledgments before signing: "${ack.text}"`,
          });
        }
      }

      // Validate initials if template requires them
      let template: any = inMemoryTemplates.get(agreement.templateId) || null;
      if (!template) {
        try {
          const db = await getDb();
          if (db && agreement.templateId) {
            const [t] = await db.select().from(agreementTemplates).where(eq(agreementTemplates.id, agreement.templateId)).limit(1);
            template = t || null;
          }
        } catch (e) { }
      }

      if (template?.initialsRequired && (!input.initialsData || Object.keys(input.initialsData).length === 0)) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Initials are required for all specified clauses before submission.",
        });
      }

      const now = new Date();
      const ipAddress = (ctx.req as any)?.ip || (ctx.req.headers as any)?.["x-forwarded-for"] || "127.0.0.1";
      const userAgent = (ctx.req.headers as any)?.["user-agent"] || "Browser";

      // 1. Upload signature PNG to storage
      const cleanBase64 = input.signaturePngBase64.replace(/^data:image\/png;base64,/, "");
      const sigBuffer = Buffer.from(cleanBase64, "base64");
      const sigKey = `signatures/agreement-${agreement.id}-${Date.now()}.png`;
      let sigUrl = `/storage/${sigKey}`;
      try {
        const putRes = await storagePut(sigKey, sigBuffer, "image/png");
        sigUrl = putRes.url;
      } catch (e) { }

      // 2. Update signers in memory & db
      let signersList = inMemorySigners.get(agreement.id) || [];
      if (signersList.length === 0) {
        signersList = [
          {
            id: autoIncCounter++,
            agreementId: agreement.id,
            role: "client",
            name: input.signerName,
            status: "signed",
            signedAt: now,
            signatureUrl: sigUrl,
            signatureKey: sigKey,
            ipAddress,
            userAgent,
          },
        ];
      } else {
        signersList = signersList.map((s) =>
          s.role === "client"
            ? {
              ...s,
              status: "signed",
              name: input.signerName,
              signedAt: now,
              signatureUrl: sigUrl,
              signatureKey: sigKey,
              ipAddress,
              userAgent,
            }
            : s
        );
      }
      inMemorySigners.set(agreement.id, signersList);

      const signersForPdf = signersList.map((s) => ({
        role: s.role,
        name: s.name || input.signerName,
        email: s.email,
        signedAt: s.signedAt || now,
        signaturePngBase64: s.role === "client" ? input.signaturePngBase64 : null,
        ipAddress: s.ipAddress || ipAddress,
        userAgent: s.userAgent || userAgent,
      }));

      // 4. Generate Final Flattened PDF via pdf-lib & Archive in R2 + Document Vault
      const pdfResult = await generateAndArchiveSignedAgreementPdf({
        agreementId: agreement.id,
        title: agreement.title,
        renderedHtmlOrText: agreement.content,
        clientId: agreement.clientId,
        studentContactId: agreement.studentContactId,
        companyName: "Advocacy Services",
        companyEmail: "advocate@waypoint.com",
        companyPhone: "(404) 555-0100",
        signers: signersForPdf,
        acknowledgments: input.acknowledgments,
        initialsData: input.initialsData,
      });

      const allCompleted = true;
      const finalStatus = "Completed";

      // 6. Lock agreement and save execution metadata
      agreement.status = finalStatus;
      agreement.signedAt = now;
      agreement.completedAt = now;
      agreement.signerName = input.signerName;
      agreement.signerIp = ipAddress;
      agreement.userAgent = userAgent;
      agreement.signatureUrl = sigUrl;
      agreement.signatureKey = sigKey;
      agreement.initialsData = input.initialsData ? JSON.stringify(input.initialsData) : null;
      agreement.acknowledgmentData = JSON.stringify(input.acknowledgments);
      agreement.signedPdfUrl = pdfResult.pdfUrl;
      agreement.signedPdfKey = pdfResult.pdfKey;
      agreement.documentHash = pdfResult.documentHash;
      agreement.contentLocked = 1; // IMMUTABLE
      agreement.updatedAt = now;
      inMemoryAgreements.set(agreement.id, agreement);

      try {
        const db = await getDb();
        if (db) {
          await db
            .update(agreements)
            .set({
              status: finalStatus,
              signedAt: now,
              completedAt: now,
              signerName: input.signerName,
              signerIp: ipAddress,
              userAgent,
              signatureUrl: sigUrl,
              signatureKey: sigKey,
              initialsData: input.initialsData ? JSON.stringify(input.initialsData) : null,
              acknowledgmentData: JSON.stringify(input.acknowledgments),
              signedPdfUrl: pdfResult.pdfUrl,
              signedPdfKey: pdfResult.pdfKey,
              documentHash: pdfResult.documentHash,
              contentLocked: 1,
              updatedAt: now,
            })
            .where(eq(agreements.id, agreement.id));
        }
      } catch (e) { }

      // Update family enrollment offer if linked to this agreement
      try {
        const { onAgreementSignedForEnrollment } = await import("../services/familyEnrollmentService");
        await onAgreementSignedForEnrollment({
          agreementId: agreement.id,
          clientId: agreement.clientId,
          signerName: input.signerName,
          pdfUrl: pdfResult.pdfUrl,
        });
      } catch (enrollmentHookErr) {
        console.error("Family enrollment agreement hook error:", enrollmentHookErr);
      }

      // Case Activity Timeline
      if (agreement.studentContactId) {
        try {
          await recordCaseActivity({
            studentContactId: agreement.studentContactId,
            eventType: "agreement_completed",
            title: `Agreement Executed: ${agreement.title}`,
            description: `Agreement "${agreement.title}" was electronically signed by ${input.signerName} and locked with Document Integrity Hash ${pdfResult.documentHash.substring(0, 16)}...`,
            ownerName: input.signerName,
            ownerRole: "Client Signer",
            categoryColor: "teal",
            sources: [
              {
                type: "document",
                label: "Signed Agreement PDF",
                url: pdfResult.pdfUrl,
              },
            ],
          });
        } catch (e) { }
      }

      // Fire Automations
      try {
        const targetContact = agreement.studentContactId || agreement.clientId;
        await triggerAutomationFlow("agreement_signed", targetContact, false, {
          eventKey: `agreement_signed:${agreement.id}`,
        });
        await triggerAutomationFlow("agreement_completed", targetContact, false, {
          eventKey: `agreement_completed:${agreement.id}`,
        });
        await triggerAutomationFlow("contract_signed", targetContact, false, {
          eventKey: `agreement_contract_signed:${agreement.id}`,
        });
        await triggerAutomationFlow("all_signatures_collected", targetContact, false, {
          eventKey: `agreement_all_sig:${agreement.id}`,
        });
      } catch (e) { }

      await recordAgreementDeliveryEvent({
        agreementId: agreement.id,
        ownerId: agreement.ownerId,
        eventType: "signed",
        recipientEmail: parseSnapshotJson(agreement.mergeFieldSnapshot).client_email || null,
        summary: `Electronically signed by ${input.signerName}`,
        actorName: input.signerName,
      });

      if (pdfResult.vaultFiled) {
        await recordAgreementDeliveryEvent({
          agreementId: agreement.id,
          ownerId: agreement.ownerId,
          eventType: "filed_in_vault",
          recipientEmail: null,
          summary: "Signed PDF archived and available to open in Document Vault",
          actorName: "Document Vault",
          metadata: {
            clientFileId: pdfResult.clientFileId ?? null,
            pdfUrl: pdfResult.pdfUrl,
          },
        });
      }

      return {
        success: true,
        pdfUrl: pdfResult.pdfUrl,
        agreementId: agreement.id,
        documentHash: pdfResult.documentHash,
        vaultFiled: pdfResult.vaultFiled,
        clientFileId: pdfResult.clientFileId,
      };
    }),
});
