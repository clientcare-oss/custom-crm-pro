/**
 * server/routers/stateComplaintForms.ts
 *
 * Active-staff-only tRPC router for PG-020 · State Complaint Forms workspace.
 * Supports:
 * - All 50 U.S. states directory + real team-usage Frequently Used top 5
 * - Multiple forms per state + official source records saved before file upload
 * - Separate official webpage & direct download URLs + independent link checking
 * - Explicit human verification (records advocate name + date without replacing file)
 * - Staged replacement upload, side-by-side comparison, safe publish ("Use this version"),
 *   and discard ("Cancel")
 * - Immutable version history + immutable case attachment version pinning
 */

import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { router, staffProcedure } from "../_core/trpc";
import {
  checkStateFormSourceLinks,
  createStateComplaintForm,
  getStateComplaintFormsDetail,
  getStateComplaintFormsDirectory,
  recordStateFormUsage,
  saveStateOfficialSource,
  updateStateComplaintFormMeta,
  verifyCurrentStateFormCopy,
} from "../db/stateComplaintForms";
import {
  attachFormVersionToCase,
  cancelStagedStateFormReplacement,
  getCaseAttachedForm,
  getStateFormVersionByPublicId,
  publishStagedStateFormReplacement,
  stageStateFormReplacement,
} from "../db/stateComplaintFormsVersioning";
import { MAX_STATE_FORM_UPLOAD_BYTES } from "../db/stateComplaintFormsStorage";

function assertActiveStaff(ctx: any) {
  const isStaff =
    Boolean(ctx?.user?.isStaff) ||
    ctx?.user?.role === "admin" ||
    ctx?.user?.role === "owner" ||
    ctx?.user?.role === "user";
  const isInactive = ctx?.user?.accountStatus === "inactive";
  if (!ctx?.user || ctx.user.role === "client" || !isStaff || isInactive) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "State Complaint Forms is restricted to active Waypoint staff.",
    });
  }
}

function resolveAdvocateName(ctx: any): string {
  return String(
    ctx?.user?.name ||
      ctx?.user?.fullName ||
      ctx?.user?.email ||
      "Waypoint Advocate"
  ).trim();
}

function decodeBase64File(base64Raw: string): Buffer {
  const cleaned = String(base64Raw || "").replace(/^data:[^;]+;base64,/, "").trim();
  if (!cleaned) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "File content is empty." });
  }
  const buf = Buffer.from(cleaned, "base64");
  if (buf.length === 0) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "Decoded file is empty." });
  }
  if (buf.length > MAX_STATE_FORM_UPLOAD_BYTES) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "File exceeds the 20 MB maximum upload size.",
    });
  }
  return buf;
}

const linkStatusEnum = z.enum(["unchecked", "reachable", "broken"]);

export const stateComplaintFormsRouter = router({
  getDirectory: staffProcedure.query(async ({ ctx }) => {
    assertActiveStaff(ctx);
    return await getStateComplaintFormsDirectory();
  }),

  getStateDetail: staffProcedure
    .input(
      z.object({
        stateCode: z.string().min(2).max(40),
        recordUsage: z.boolean().optional().default(false),
        usageAction: z.string().optional(),
      })
    )
    .query(async ({ ctx, input }) => {
      assertActiveStaff(ctx);
      try {
        if (input.recordUsage) {
          await recordStateFormUsage({
            stateCode: input.stateCode,
            action: input.usageAction || "view_state",
            userId: Number(ctx.user.id || 0) || null,
          });
        }
        return await getStateComplaintFormsDetail(input.stateCode);
      } catch (err: any) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: err?.message || "Could not load state detail.",
        });
      }
    }),

  recordUsage: staffProcedure
    .input(
      z.object({
        stateCode: z.string().min(2).max(40),
        formId: z.number().nullable().optional(),
        action: z.string().max(48).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      assertActiveStaff(ctx);
      await recordStateFormUsage({
        stateCode: input.stateCode,
        formId: input.formId ?? null,
        action: input.action || "view_state",
        userId: Number(ctx.user.id || 0) || null,
      });
      return { ok: true };
    }),

  saveOfficialSource: staffProcedure
    .input(
      z.object({
        stateCode: z.string().min(2).max(40),
        issuingAgency: z.string().min(1).max(220),
        officialWebpageUrl: z.string().max(1000).nullable().optional(),
        directDownloadUrl: z.string().max(1000).nullable().optional(),
        webpageLinkStatus: linkStatusEnum.optional(),
        downloadLinkStatus: linkStatusEnum.optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      assertActiveStaff(ctx);
      try {
        return await saveStateOfficialSource({
          stateCode: input.stateCode,
          issuingAgency: input.issuingAgency,
          officialWebpageUrl: input.officialWebpageUrl ?? null,
          directDownloadUrl: input.directDownloadUrl ?? null,
          webpageLinkStatus: input.webpageLinkStatus,
          downloadLinkStatus: input.downloadLinkStatus,
          userId: Number(ctx.user.id || 0) || null,
          userName: resolveAdvocateName(ctx),
        });
      } catch (err: any) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: err?.message || "Failed to save official source.",
        });
      }
    }),

  createForm: staffProcedure
    .input(
      z.object({
        stateCode: z.string().min(2).max(40),
        title: z.string().min(1).max(200),
        issuingAgency: z.string().max(220).nullable().optional(),
        officialWebpageUrl: z.string().max(1000).nullable().optional(),
        directDownloadUrl: z.string().max(1000).nullable().optional(),
        notes: z.string().max(1000).nullable().optional(),
        file: z
          .object({
            fileName: z.string().min(1).max(200),
            mimeType: z.string().max(120).optional().default("application/pdf"),
            base64Data: z.string().min(1),
          })
          .nullable()
          .optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      assertActiveStaff(ctx);
      try {
        const decodedFile = input.file
          ? {
              fileName: input.file.fileName,
              mimeType: input.file.mimeType || "application/pdf",
              data: decodeBase64File(input.file.base64Data),
            }
          : null;

        return await createStateComplaintForm({
          stateCode: input.stateCode,
          title: input.title,
          issuingAgency: input.issuingAgency ?? undefined,
          officialWebpageUrl: input.officialWebpageUrl,
          directDownloadUrl: input.directDownloadUrl,
          notes: input.notes ?? null,
          file: decodedFile,
          userId: Number(ctx.user.id || 0) || null,
          userName: resolveAdvocateName(ctx),
        });
      } catch (err: any) {
        if (err instanceof TRPCError) throw err;
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: err?.message || "Failed to add state form.",
        });
      }
    }),

  updateFormMeta: staffProcedure
    .input(
      z.object({
        formId: z.number(),
        title: z.string().min(1).max(200).optional(),
        issuingAgency: z.string().min(1).max(220).optional(),
        officialWebpageUrl: z.string().max(1000).nullable().optional(),
        directDownloadUrl: z.string().max(1000).nullable().optional(),
        webpageLinkStatus: linkStatusEnum.optional(),
        downloadLinkStatus: linkStatusEnum.optional(),
        reviewIntervalDays: z.number().int().min(1).max(1095).optional(),
        reviewDueAt: z.string().nullable().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      assertActiveStaff(ctx);
      try {
        return await updateStateComplaintFormMeta({
          ...input,
          userId: Number(ctx.user.id || 0) || null,
          userName: resolveAdvocateName(ctx),
        });
      } catch (err: any) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: err?.message || "Failed to update form source metadata.",
        });
      }
    }),

  checkFormLinks: staffProcedure
    .input(z.object({ formId: z.number() }))
    .mutation(async ({ ctx, input }) => {
      assertActiveStaff(ctx);
      try {
        return await checkStateFormSourceLinks(input.formId);
      } catch (err: any) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: err?.message || "Link availability check failed.",
        });
      }
    }),

  verifyCurrentCopy: staffProcedure
    .input(
      z.object({
        formId: z.number(),
        reviewIntervalDays: z.number().int().min(1).max(1095).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      assertActiveStaff(ctx);
      try {
        return await verifyCurrentStateFormCopy({
          formId: input.formId,
          userId: Number(ctx.user.id || 0) || null,
          userName: resolveAdvocateName(ctx),
          reviewIntervalDays: input.reviewIntervalDays,
        });
      } catch (err: any) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: err?.message || "Failed to verify current copy.",
        });
      }
    }),

  stageReplacement: staffProcedure
    .input(
      z.object({
        formId: z.number(),
        fileName: z.string().min(1).max(200),
        mimeType: z.string().max(120).optional().default("application/pdf"),
        base64Data: z.string().min(1),
        notes: z.string().max(1000).nullable().optional(),
        officialWebpageUrl: z.string().max(1000).nullable().optional(),
        directDownloadUrl: z.string().max(1000).nullable().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      assertActiveStaff(ctx);
      try {
        const data = decodeBase64File(input.base64Data);
        return await stageStateFormReplacement({
          formId: input.formId,
          fileName: input.fileName,
          mimeType: input.mimeType || "application/pdf",
          data,
          notes: input.notes ?? null,
          officialWebpageUrl: input.officialWebpageUrl,
          directDownloadUrl: input.directDownloadUrl,
          userId: Number(ctx.user.id || 0) || null,
          userName: resolveAdvocateName(ctx),
        });
      } catch (err: any) {
        if (err instanceof TRPCError) throw err;
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: err?.message || "Failed to upload proposed replacement.",
        });
      }
    }),

  publishReplacement: staffProcedure
    .input(
      z.object({
        formId: z.number(),
        markVerified: z.boolean().optional().default(false),
      })
    )
    .mutation(async ({ ctx, input }) => {
      assertActiveStaff(ctx);
      try {
        return await publishStagedStateFormReplacement({
          formId: input.formId,
          userId: Number(ctx.user.id || 0) || null,
          userName: resolveAdvocateName(ctx),
          markVerified: input.markVerified,
        });
      } catch (err: any) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: err?.message || "Failed to publish replacement version.",
        });
      }
    }),

  cancelReplacement: staffProcedure
    .input(z.object({ formId: z.number() }))
    .mutation(async ({ ctx, input }) => {
      assertActiveStaff(ctx);
      try {
        return await cancelStagedStateFormReplacement(input.formId);
      } catch (err: any) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: err?.message || "Failed to cancel proposed replacement.",
        });
      }
    }),

  getVersion: staffProcedure
    .input(z.object({ publicId: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      assertActiveStaff(ctx);
      const ver = await getStateFormVersionByPublicId(input.publicId);
      if (!ver) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Form version not found." });
      }
      return ver;
    }),

  attachVersionToCase: staffProcedure
    .input(
      z.object({
        draftKey: z.string().min(1).max(200),
        studentId: z.number().nullable().optional(),
        stateCode: z.string().min(2).max(40),
        formId: z.number(),
        versionId: z.number().nullable().optional(),
        forceUpdate: z.boolean().optional().default(false),
      })
    )
    .mutation(async ({ ctx, input }) => {
      assertActiveStaff(ctx);
      try {
        return await attachFormVersionToCase({
          ...input,
          userId: Number(ctx.user.id || 0) || null,
          userName: resolveAdvocateName(ctx),
        });
      } catch (err: any) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: err?.message || "Failed to attach form version to complaint case.",
        });
      }
    }),

  getCaseAttachedForm: staffProcedure
    .input(z.object({ draftKey: z.string().min(1).max(200) }))
    .query(async ({ ctx, input }) => {
      assertActiveStaff(ctx);
      return await getCaseAttachedForm({ draftKey: input.draftKey });
    }),
});
