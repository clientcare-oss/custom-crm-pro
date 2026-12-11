/**
 * server/routers/mediaLibrary.ts
 *
 * Company-scoped tRPC router for PG-010-MED · Media Library and the shared
 * "Choose from Library" picker across Emails, Email Templates, Contract Templates,
 * and Individual Agreements.
 */

import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { router, staffProcedure } from "../_core/trpc";
import {
  countMediaAssetUsages,
  createMediaAsset,
  createMediaFolder,
  deleteMediaAsset,
  deleteMediaFolder,
  getEmailTemplateAttachments,
  getMediaAssetByPublicId,
  listMediaAssets,
  listMediaFolders,
  moveMediaAsset,
  renameMediaAsset,
  renameMediaFolder,
  resolveAgreementCover,
  resolveMediaCompanyId,
  setAgreementCoverOverride,
  setContractTemplateCover,
  setEmailTemplateAttachments,
  type MediaAssetRecord,
} from "../db/mediaLibrary";

function assertActiveStaff(ctx: any) {
  const isStaff =
    ctx?.staffAccess?.isStaff ||
    ctx?.user?.role === "admin" ||
    ctx?.user?.role === "owner";
  const isInactive = ctx?.staffAccess?.accountStatus === "inactive";
  if (!ctx?.user || ctx.user.role === "client" || !isStaff || isInactive) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Media Library is restricted to active company staff.",
    });
  }
}

export const mediaLibraryRouter = router({
  listFolders: staffProcedure.query(async ({ ctx }) => {
    assertActiveStaff(ctx);
    const companyId = resolveMediaCompanyId(ctx);
    return await listMediaFolders(companyId);
  }),

  createFolder: staffProcedure
    .input(
      z.object({
        name: z.string().min(1).max(120),
        parentFolderId: z.number().nullable().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      assertActiveStaff(ctx);
      const companyId = resolveMediaCompanyId(ctx);
      try {
        return await createMediaFolder({
          companyId,
          name: input.name,
          parentFolderId: input.parentFolderId ?? null,
          createdBy: Number(ctx.user.id || 0) || null,
        });
      } catch (err: any) {
        throw new TRPCError({ code: "BAD_REQUEST", message: err?.message || "Could not create folder" });
      }
    }),

  renameFolder: staffProcedure
    .input(
      z.object({
        folderId: z.number(),
        name: z.string().min(1).max(120),
      })
    )
    .mutation(async ({ ctx, input }) => {
      assertActiveStaff(ctx);
      const companyId = resolveMediaCompanyId(ctx);
      try {
        return await renameMediaFolder({ companyId, folderId: input.folderId, name: input.name });
      } catch (err: any) {
        throw new TRPCError({ code: "NOT_FOUND", message: err?.message || "Folder not found" });
      }
    }),

  deleteFolder: staffProcedure
    .input(z.object({ folderId: z.number() }))
    .mutation(async ({ ctx, input }) => {
      assertActiveStaff(ctx);
      const companyId = resolveMediaCompanyId(ctx);
      try {
        return await deleteMediaFolder({ companyId, folderId: input.folderId });
      } catch (err: any) {
        throw new TRPCError({ code: "NOT_FOUND", message: err?.message || "Folder not found" });
      }
    }),

  listAssets: staffProcedure
    .input(
      z
        .object({
          folderId: z.number().nullable().optional(),
          includeAllFolders: z.boolean().optional(),
          search: z.string().optional(),
          kind: z.enum(["all", "image", "document"]).optional().default("all"),
        })
        .optional()
    )
    .query(async ({ ctx, input }) => {
      assertActiveStaff(ctx);
      const companyId = resolveMediaCompanyId(ctx);
      const assets = await listMediaAssets({
        companyId,
        folderId: input?.folderId ?? null,
        includeAllFolders: Boolean(input?.includeAllFolders),
        search: input?.search,
        kind: input?.kind ?? "all",
      });
      const enriched = await Promise.all(
        assets.map(async (asset) => ({
          ...asset,
          usageCount: await countMediaAssetUsages(companyId, asset.publicId),
        }))
      );
      return {
        companyId,
        assets: enriched,
      };
    }),

  getAsset: staffProcedure
    .input(z.object({ publicId: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      assertActiveStaff(ctx);
      const companyId = resolveMediaCompanyId(ctx);
      const asset = await getMediaAssetByPublicId(input.publicId, companyId);
      if (!asset) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Media asset not found in this company's library." });
      }
      return {
        ...asset,
        usageCount: await countMediaAssetUsages(companyId, asset.publicId),
      };
    }),

  /**
   * Multi-file upload directly into the currently selected folder (works both from
   * PG-010-MED Media Library and inline inside the "Choose from Library" picker
   * without losing editor drafts!).
   */
  uploadFiles: staffProcedure
    .input(
      z.object({
        folderId: z.number().nullable().optional(),
        files: z
          .array(
            z.object({
              fileName: z.string().min(1).max(200),
              mimeType: z.string().min(1).max(120),
              base64Data: z.string().min(1),
              width: z.number().int().positive().nullable().optional(),
              height: z.number().int().positive().nullable().optional(),
            })
          )
          .min(1)
          .max(25),
      })
    )
    .mutation(async ({ ctx, input }) => {
      assertActiveStaff(ctx);
      const companyId = resolveMediaCompanyId(ctx);
      const created: Array<MediaAssetRecord & { usageCount: number }> = [];
      for (const f of input.files) {
        const cleanB64 = f.base64Data.includes(",")
          ? f.base64Data.slice(f.base64Data.indexOf(",") + 1)
          : f.base64Data;
        const buf = Buffer.from(cleanB64, "base64");
        try {
          const asset = await createMediaAsset({
            companyId,
            folderId: input.folderId ?? null,
            fileName: f.fileName,
            mimeType: f.mimeType,
            data: buf,
            width: f.width ?? null,
            height: f.height ?? null,
            uploadedBy: Number(ctx.user.id || 0) || null,
          });
          created.push({ ...asset, usageCount: 0 });
        } catch (err: any) {
          throw new TRPCError({ code: "BAD_REQUEST", message: err?.message || `Failed to upload ${f.fileName}` });
        }
      }
      return {
        companyId,
        assets: created,
      };
    }),

  renameAsset: staffProcedure
    .input(
      z.object({
        publicId: z.string().min(1),
        name: z.string().min(1).max(180),
      })
    )
    .mutation(async ({ ctx, input }) => {
      assertActiveStaff(ctx);
      const companyId = resolveMediaCompanyId(ctx);
      try {
        return await renameMediaAsset({ companyId, publicId: input.publicId, name: input.name });
      } catch (err: any) {
        throw new TRPCError({ code: "NOT_FOUND", message: err?.message || "Asset not found" });
      }
    }),

  moveAsset: staffProcedure
    .input(
      z.object({
        publicId: z.string().min(1),
        targetFolderId: z.number().nullable(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      assertActiveStaff(ctx);
      const companyId = resolveMediaCompanyId(ctx);
      try {
        return await moveMediaAsset({
          companyId,
          publicId: input.publicId,
          targetFolderId: input.targetFolderId,
        });
      } catch (err: any) {
        throw new TRPCError({ code: "BAD_REQUEST", message: err?.message || "Could not move asset" });
      }
    }),

  deleteAsset: staffProcedure
    .input(z.object({ publicId: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      assertActiveStaff(ctx);
      const companyId = resolveMediaCompanyId(ctx);
      try {
        return await deleteMediaAsset({ companyId, publicId: input.publicId });
      } catch (err: any) {
        throw new TRPCError({ code: "NOT_FOUND", message: err?.message || "Asset not found" });
      }
    }),

  // ── Contract Template Default Cover & Individual Agreement Cover Override ──

  getTemplateCover: staffProcedure
    .input(z.object({ templateId: z.number() }))
    .query(async ({ ctx, input }) => {
      assertActiveStaff(ctx);
      const companyId = resolveMediaCompanyId(ctx);
      return await resolveAgreementCover({ companyId, templateId: input.templateId });
    }),

  setTemplateCover: staffProcedure
    .input(
      z.object({
        templateId: z.number(),
        assetPublicId: z.string().nullable(),
        showInParentPortal: z.boolean().optional().default(true),
        cropPreset: z
          .enum(["cover_16_9", "cover_3_2", "email_banner", "square", "natural"])
          .optional()
          .default("cover_16_9"),
      })
    )
    .mutation(async ({ ctx, input }) => {
      assertActiveStaff(ctx);
      const companyId = resolveMediaCompanyId(ctx);
      try {
        return await setContractTemplateCover({
          companyId,
          templateId: input.templateId,
          assetPublicId: input.assetPublicId,
          showInParentPortal: input.showInParentPortal,
          cropPreset: input.cropPreset,
          updatedBy: Number(ctx.user.id || 0) || null,
        });
      } catch (err: any) {
        throw new TRPCError({ code: "BAD_REQUEST", message: err?.message || "Could not set template cover" });
      }
    }),

  getAgreementCover: staffProcedure
    .input(
      z.object({
        agreementId: z.number(),
        templateId: z.number().nullable().optional(),
      })
    )
    .query(async ({ ctx, input }) => {
      assertActiveStaff(ctx);
      const companyId = resolveMediaCompanyId(ctx);
      return await resolveAgreementCover({
        companyId,
        agreementId: input.agreementId,
        templateId: input.templateId ?? null,
      });
    }),

  setAgreementCover: staffProcedure
    .input(
      z.object({
        agreementId: z.number(),
        templateId: z.number().nullable().optional(),
        overrideMode: z.enum(["inherit", "override", "none"]),
        assetPublicId: z.string().nullable().optional(),
        portalVisibilityOverride: z.enum(["inherit", "show", "hide"]).optional().default("inherit"),
        cropPreset: z
          .enum(["cover_16_9", "cover_3_2", "email_banner", "square", "natural"])
          .optional()
          .default("cover_16_9"),
      })
    )
    .mutation(async ({ ctx, input }) => {
      assertActiveStaff(ctx);
      const companyId = resolveMediaCompanyId(ctx);
      try {
        return await setAgreementCoverOverride({
          companyId,
          agreementId: input.agreementId,
          templateId: input.templateId ?? null,
          overrideMode: input.overrideMode,
          assetPublicId: input.assetPublicId ?? null,
          portalVisibilityOverride: input.portalVisibilityOverride,
          cropPreset: input.cropPreset,
          updatedBy: Number(ctx.user.id || 0) || null,
        });
      } catch (err: any) {
        throw new TRPCError({ code: "BAD_REQUEST", message: err?.message || "Could not update agreement cover" });
      }
    }),

  // ── Email Template Library Attachments ────────────────────────────────────

  getEmailTemplateAttachments: staffProcedure
    .input(z.object({ emailTemplateId: z.number() }))
    .query(async ({ ctx, input }) => {
      assertActiveStaff(ctx);
      const companyId = resolveMediaCompanyId(ctx);
      return await getEmailTemplateAttachments(companyId, input.emailTemplateId);
    }),

  setEmailTemplateAttachments: staffProcedure
    .input(
      z.object({
        emailTemplateId: z.number(),
        assetPublicIds: z.array(z.string()),
      })
    )
    .mutation(async ({ ctx, input }) => {
      assertActiveStaff(ctx);
      const companyId = resolveMediaCompanyId(ctx);
      try {
        return await setEmailTemplateAttachments({
          companyId,
          emailTemplateId: input.emailTemplateId,
          assetPublicIds: input.assetPublicIds,
          updatedBy: Number(ctx.user.id || 0) || null,
        });
      } catch (err: any) {
        throw new TRPCError({ code: "BAD_REQUEST", message: err?.message || "Could not save attachments" });
      }
    }),
});
