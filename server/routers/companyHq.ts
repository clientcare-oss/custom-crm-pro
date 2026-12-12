import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { protectedProcedure, router } from "../_core/trpc";
import {
  assertCompanyAdminAccess,
  assertPlatformOwnerAccess,
  DEFAULT_PLATFORM_COMPANY_ID,
  resolveAuthenticatedCompanyId,
  resolveUserOrgRole,
} from "../services/aiPrivacy/orgAuth";
import { getCompanyAiPolicy } from "../db/aiPrivacyPolicy";
import { listCompanyLocalWorkers } from "../db/aiPrivacyProvidersAndWorkers";
import {
  applyLinked501c3Sync,
  evaluateHqDiagnostics,
  evaluateSetupChecklist,
  getLinked501c3SyncPreview,
  getOrCreateCompanyProfile,
  getOrCreateUserSettings,
  getPlatformAdminCompaniesOverview,
  listSettingsRevisions,
  reviewCompanyProfilePatch,
  rollbackCompanyProfileRevision,
  updateCompanyProfile,
  updateUserSettings,
} from "../db/companyHeadquarters";
import { COMPANY_IDENTITY_DESTINATIONS } from "../../shared/companyIdentityRegistry";
import type { CompanyHqBootstrapPayload } from "../../shared/companyHeadquartersTypes";

const hexColorSchema = z
  .string()
  .regex(/^#[0-9A-Fa-f]{6}$/, "Must be a valid 6-digit hex color (e.g., #C5A059)");

const companyProfilePatchSchema = z.object({
  companyName: z.string().max(200).optional(),
  legalBusinessName: z.string().max(240).optional(),
  receiptDisplayName: z.string().max(200).optional(),
  mainPhone: z.string().max(50).optional(),
  clientCareEmail: z.string().max(255).optional(),
  billingEmail: z.string().max(255).optional(),
  billingReplyToEmail: z.string().max(255).optional(),
  website: z.string().max(255).optional(),
  supportFooterText: z.string().max(1000).optional(),
  mailingStreet: z.string().max(255).optional(),
  mailingCity: z.string().max(120).optional(),
  mailingState: z.string().max(60).optional(),
  mailingZip: z.string().max(30).optional(),
  mailingCountry: z.string().max(100).optional(),
  physicalAddress: z.string().max(500).optional(),
  showAddressOnReceipts: z.boolean().optional(),
  leadAdvocateName: z.string().max(160).optional(),
  leadAdvocateTitle: z.string().max(160).optional(),
  timezone: z.string().max(80).optional(),
  caseTerminology: z.string().max(80).optional(),
  logoUrl: z.string().max(2048).nullable().optional(),
  portalDomain: z.string().max(255).nullable().optional(),
  branding: z
    .object({
      primaryAccentHex: hexColorSchema.optional(),
      secondaryAccentHex: hexColorSchema.optional(),
      portalHeadline: z.string().max(200).optional(),
      portalSubheadline: z.string().max(400).optional(),
      emailFooterTagline: z.string().max(300).optional(),
      receiptHeaderAccentHex: hexColorSchema.optional(),
      themeExtensionJson: z
        .record(z.string(), z.union([z.string(), z.boolean(), z.number(), z.null()]))
        .optional(),
    })
    .optional(),
  linked501c3: z
    .object({
      enabled: z.boolean().optional(),
      entityName: z.string().max(240).optional(),
      ein: z.string().max(40).optional(),
      taxReceiptBoilerplate: z.string().max(2000).optional(),
      mailingAddress: z.string().max(500).optional(),
      logoUrl: z.string().max(2048).nullable().optional(),
    })
    .optional(),
  resolveLegacyConflicts: z.boolean().optional(),
});

function requireStaffOrAdmin(user: any): void {
  const role = resolveUserOrgRole(user);
  if (role === "parent") {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Company settings are restricted to authorized company staff and administrators.",
    });
  }
}

export const companyHqRouter = router({
  /**
   * Loads the unified Company Headquarters workspace for the authenticated tenant & user.
   */
  getBootstrap: protectedProcedure.query(async ({ ctx }): Promise<CompanyHqBootstrapPayload> => {
    const companyId = resolveAuthenticatedCompanyId(ctx.user);
    const orgRole = resolveUserOrgRole(ctx.user, companyId);
    const actorRole: CompanyHqBootstrapPayload["actorRole"] =
      orgRole === "parent" ? "client" : orgRole;
    const isClient = actorRole === "client";

    const [profile, userSettings, aiPolicy, workers, setupChecklist, revisions] = await Promise.all([
      getOrCreateCompanyProfile(companyId),
      getOrCreateUserSettings({
        companyId,
        userId: ctx.user.id,
        fallbackDisplayName: ctx.user.name || "",
      }),
      getCompanyAiPolicy(companyId),
      listCompanyLocalWorkers(companyId).catch(() => []),
      isClient
        ? Promise.resolve({ completedCount: 0, totalCount: 0, items: [], companyId, verifiedAt: "" })
        : evaluateSetupChecklist(companyId),
      isClient ? Promise.resolve([]) : listSettingsRevisions(companyId, 20),
    ]);

    const featureRoutes = Object.values(aiPolicy.featureRoutes || {});
    const localOnlyCount = featureRoutes.filter((r) => r === "on_device_only").length;
    const cloudAllowedCount = featureRoutes.filter(
      (r) => r === "cloud_only" || r === "either"
    ).length;
    const disabledFeatureCount = featureRoutes.filter((r) => r === "off").length;
    const onlineWorkersCount = workers.filter((w) => w.status === "online").length;

    return {
      companyId,
      companyDisplayName:
        profile.companyName ||
        (companyId === DEFAULT_PLATFORM_COMPANY_ID ? "Waypoint Advocates" : "Your Organization"),
      actorRole,
      canEditCompanySettings:
        actorRole === "platform_owner" || actorRole === "company_admin",
      canAccessPlatformAdmin: actorRole === "platform_owner",
      isDefaultTenant: companyId === DEFAULT_PLATFORM_COMPANY_ID,
      profile,
      userSettings,
      aiPrivacySummary: {
        globalAiEnabled: aiPolicy.aiEnabled && !aiPolicy.emergencyPaused,
        defaultProcessingMode: aiPolicy.operatingMode,
        localOnlyCount,
        cloudAllowedCount,
        disabledFeatureCount,
        onlineWorkersCount,
        strictFailClosed: !aiPolicy.allowAutomaticCloudFallback,
        recentBlockedEvents: 0,
      },
      setupSummary: {
        completedCount: setupChecklist.completedCount,
        totalCount: setupChecklist.totalCount,
      },
      recentRevisionsCount: revisions.length,
    };
  }),

  getCompanyProfile: protectedProcedure.query(async ({ ctx }) => {
    requireStaffOrAdmin(ctx.user);
    const companyId = resolveAuthenticatedCompanyId(ctx.user);
    return await getOrCreateCompanyProfile(companyId);
  }),

  getIdentityDestinations: protectedProcedure.query(async ({ ctx }) => {
    requireStaffOrAdmin(ctx.user);
    return {
      destinations: COMPANY_IDENTITY_DESTINATIONS,
    };
  }),

  reviewCompanyProfileChanges: protectedProcedure
    .input(z.object({ patch: companyProfilePatchSchema }))
    .mutation(async ({ ctx, input }) => {
      assertCompanyAdminAccess(ctx.user);
      const companyId = resolveAuthenticatedCompanyId(ctx.user);
      return await reviewCompanyProfilePatch({
        companyId,
        patch: input.patch,
      });
    }),

  updateCompanyProfile: protectedProcedure
    .input(
      z.object({
        patch: companyProfilePatchSchema,
        expectedVersion: z.number().int().positive().optional(),
        domain: z.enum(["company_profile", "branding", "linked_501c3"]).optional(),
        changeSummary: z.string().max(300).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      assertCompanyAdminAccess(ctx.user);
      const companyId = resolveAuthenticatedCompanyId(ctx.user);
      const actorRole = resolveUserOrgRole(ctx.user);
      return await updateCompanyProfile({
        companyId,
        patch: input.patch,
        expectedVersion: input.expectedVersion,
        domain: input.domain || "company_profile",
        changeSummary: input.changeSummary,
        actor: {
          userId: ctx.user.id,
          name: ctx.user.name || ctx.user.email || "Company Admin",
          role: actorRole,
        },
      });
    }),

  listSettingsRevisions: protectedProcedure
    .input(z.object({ limit: z.number().int().min(1).max(100).optional() }).optional())
    .query(async ({ ctx, input }) => {
      assertCompanyAdminAccess(ctx.user);
      const companyId = resolveAuthenticatedCompanyId(ctx.user);
      return await listSettingsRevisions(companyId, input?.limit ?? 25);
    }),

  rollbackSettingsRevision: protectedProcedure
    .input(
      z.object({
        revisionId: z.string().min(1),
        expectedVersion: z.number().int().positive().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      assertCompanyAdminAccess(ctx.user);
      const companyId = resolveAuthenticatedCompanyId(ctx.user);
      const actorRole = resolveUserOrgRole(ctx.user);
      return await rollbackCompanyProfileRevision({
        companyId,
        revisionId: input.revisionId,
        expectedVersion: input.expectedVersion,
        actor: {
          userId: ctx.user.id,
          name: ctx.user.name || ctx.user.email || "Company Admin",
          role: actorRole,
        },
      });
    }),

  // ── Linked 501(c)(3) Safe Sync ──

  getLinked501c3SyncPreview: protectedProcedure.query(async ({ ctx }) => {
    assertCompanyAdminAccess(ctx.user);
    const companyId = resolveAuthenticatedCompanyId(ctx.user);
    return await getLinked501c3SyncPreview(companyId);
  }),

  applyLinked501c3Sync: protectedProcedure
    .input(
      z.object({
        syncAddress: z.boolean(),
        syncLogo: z.boolean(),
        expectedVersion: z.number().int().positive().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      assertCompanyAdminAccess(ctx.user);
      const companyId = resolveAuthenticatedCompanyId(ctx.user);
      const actorRole = resolveUserOrgRole(ctx.user);
      return await applyLinked501c3Sync({
        companyId,
        syncAddress: input.syncAddress,
        syncLogo: input.syncLogo,
        expectedVersion: input.expectedVersion,
        actor: {
          userId: ctx.user.id,
          name: ctx.user.name || ctx.user.email || "Company Admin",
          role: actorRole,
        },
      });
    }),

  // ── My Settings (`user_settings`) ──

  getUserSettings: protectedProcedure.query(async ({ ctx }) => {
    const companyId = resolveAuthenticatedCompanyId(ctx.user);
    return await getOrCreateUserSettings({
      companyId,
      userId: ctx.user.id,
      fallbackDisplayName: ctx.user.name || "",
    });
  }),

  updateUserSettings: protectedProcedure
    .input(
      z.object({
        displayName: z.string().max(160).optional(),
        jobTitle: z.string().max(160).optional(),
        directPhone: z.string().max(50).optional(),
        personalEmailSignature: z.string().max(2000).optional(),
        preferredTimezone: z.string().max(80).optional(),
        croftyVoiceEnabled: z.boolean().optional(),
        croftyGuidanceMode: z.enum(["proactive", "on_request", "minimal"]).optional(),
        workshopDefaultView: z.enum(["conveyor", "grid"]).optional(),
        emailNotifications: z.boolean().optional(),
        smsNotifications: z.boolean().optional(),
        desktopAlerts: z.boolean().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const companyId = resolveAuthenticatedCompanyId(ctx.user);
      return await updateUserSettings({
        companyId,
        userId: ctx.user.id,
        patch: input,
      });
    }),

  // ── Setup Checklist & Live System Diagnostics ──

  getSetupChecklist: protectedProcedure.query(async ({ ctx }) => {
    requireStaffOrAdmin(ctx.user);
    const companyId = resolveAuthenticatedCompanyId(ctx.user);
    return await evaluateSetupChecklist(companyId);
  }),

  getSystemDiagnostics: protectedProcedure.query(async ({ ctx }) => {
    assertCompanyAdminAccess(ctx.user);
    const companyId = resolveAuthenticatedCompanyId(ctx.user);
    return await evaluateHqDiagnostics(companyId);
  }),

  // ── Platform Admin (Strictly Platform Owner Only) ──

  getPlatformAdminOverview: protectedProcedure.query(async ({ ctx }) => {
    assertPlatformOwnerAccess(ctx.user);
    return await getPlatformAdminCompaniesOverview();
  }),
});
