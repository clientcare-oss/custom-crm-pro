import { z } from "zod";
import { TRPCError } from "@trpc/server";
import * as dbAutomations from "../db/automations";
import * as dbWorkshop from "../db/automationWorkshop";
import * as dbSimulation from "../db/automationSimulation";
import * as dbDiagnostics from "../db/automationDiagnostics";
import * as dbBlueprints from "../db/automationBlueprintArchive";
import { router, requireStaffModule } from "../_core/trpc";
import {
  DEFAULT_PLATFORM_COMPANY_NAME,
  resolveOrgAuthContext,
} from "../services/aiPrivacy/orgAuth";

function getCallerCompanyId(ctx: any): string {
  if (!ctx?.user) return "waypoint-advocates";
  return resolveOrgAuthContext(ctx.user).companyId;
}

function canCallerEditAutomations(ctx: any): boolean {
  const access = ctx?.staffAccess;
  if (!access) return false;
  if (access.hasAdminAccess) return true;
  return access.modulePermissions?.automations === "edit";
}

export const automationsRouter = router({
  factoryFloor: requireStaffModule("automations", "view").query(async ({ ctx }) => {
    const companyId = getCallerCompanyId(ctx);
    const canEdit = canCallerEditAutomations(ctx);
    return await dbAutomations.getFactoryFloorSnapshot({
      companyId,
      companyName:
        companyId === "waypoint-advocates" ? DEFAULT_PLATFORM_COMPANY_NAME : companyId,
      canEdit,
    });
  }),

  workshopContext: requireStaffModule("automations", "view").query(async ({ ctx }) => {
    const companyId = getCallerCompanyId(ctx);
    const canEdit = canCallerEditAutomations(ctx);
    return await dbWorkshop.loadWorkshopContext({ companyId, canEdit });
  }),

  workshopGet: requireStaffModule("automations", "view")
    .input(z.object({ id: z.number() }))
    .query(async ({ input, ctx }) => {
      const companyId = getCallerCompanyId(ctx);
      return await dbWorkshop.loadWorkshopAutomation({ id: input.id, companyId });
    }),

  workshopSaveDraft: requireStaffModule("automations", "edit")
    .input(
      z.object({
        id: z.number().optional(),
        graph: z.any(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const companyId = getCallerCompanyId(ctx);
      try {
        return await dbWorkshop.saveWorkshopDraft({
          id: input.id,
          graph: input.graph,
          companyId,
          actorName: ctx.user?.name || "Waypoint Staff",
        });
      } catch (err: any) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: err?.message || "Unable to save workshop draft.",
        });
      }
    }),

  workshopDiscardDraft: requireStaffModule("automations", "edit")
    .input(z.object({ id: z.number() }))
    .mutation(async ({ input, ctx }) => {
      const companyId = getCallerCompanyId(ctx);
      try {
        return await dbWorkshop.discardWorkshopDraft({ id: input.id, companyId });
      } catch (err: any) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: err?.message || "Unable to discard workshop draft.",
        });
      }
    }),

  workshopPublish: requireStaffModule("automations", "edit")
    .input(
      z.object({
        id: z.number().optional(),
        graph: z.any(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const companyId = getCallerCompanyId(ctx);
      const canEdit = canCallerEditAutomations(ctx);
      try {
        return await dbWorkshop.publishWorkshopAutomation({
          id: input.id,
          graph: input.graph,
          companyId,
          canEdit,
          actorName: ctx.user?.name || "Waypoint Staff",
        });
      } catch (err: any) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: err?.message || "Unable to publish automation.",
        });
      }
    }),

  workshopExplain: requireStaffModule("automations", "view")
    .input(z.object({ graph: z.any() }))
    .mutation(async ({ input, ctx }) => {
      const companyId = getCallerCompanyId(ctx);
      const canEdit = canCallerEditAutomations(ctx);
      return await dbWorkshop.explainWorkshopAutomationServer({
        graph: input.graph,
        companyId,
        canEdit,
      });
    }),

  workshopPreferencesGet: requireStaffModule("automations", "view").query(({ ctx }) => {
    const companyId = getCallerCompanyId(ctx);
    const userKey = String(ctx.user?.openId || ctx.user?.email || ctx.user?.id || "staff");
    return dbWorkshop.getWorkshopUserPreferences({ companyId, userKey });
  }),

  workshopPreferencesSave: requireStaffModule("automations", "view")
    .input(
      z.object({
        defaultEditor: z.enum(["conveyor", "grid", "remember"]).optional(),
        lastEditor: z.enum(["conveyor", "grid"]).optional(),
        miniMapOpen: z.boolean().nullable().optional(),
        snapToGrid: z.boolean().optional(),
        zoomConveyor: z.number().optional(),
        zoomGrid: z.number().optional(),
      })
    )
    .mutation(({ input, ctx }) => {
      const companyId = getCallerCompanyId(ctx);
      const userKey = String(ctx.user?.openId || ctx.user?.email || ctx.user?.id || "staff");
      return dbWorkshop.saveWorkshopUserPreferences({
        companyId,
        userKey,
        patch: input,
      });
    }),

  workshopSimulationInit: requireStaffModule("automations", "view")
    .input(
      z.object({
        graph: z.any(),
        scenario: z.any(),
        workflowVersionLabel: z.string(),
        autoSkipWaits: z.boolean().optional(),
        skipAnimations: z.boolean().optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const companyId = getCallerCompanyId(ctx);
      const canEdit = canCallerEditAutomations(ctx);
      return await dbSimulation.startIsolatedWorkshopSimulation({
        companyId,
        canEdit,
        graph: input.graph,
        scenario: input.scenario,
        workflowVersionLabel: input.workflowVersionLabel,
        autoSkipWaits: input.autoSkipWaits,
        skipAnimations: input.skipAnimations,
      });
    }),

  workshopSimulationStep: requireStaffModule("automations", "view")
    .input(
      z.object({
        sessionId: z.string(),
        action: z.enum([
          "step",
          "run",
          "skip_wait",
          "resolve_approval",
          "restart",
          "toggle_auto_skip",
        ]),
        eventOutcome: z
          .enum([
            "meeting_link_received",
            "meeting_link_missing",
            "parent_responded",
            "parent_no_response",
            "document_received",
            "document_missing",
            "agreement_signed",
            "agreement_unsigned",
          ])
          .optional(),
        approvalDecision: z.enum(["approve", "reject"]).optional(),
        autoSkipWaits: z.boolean().optional(),
      })
    )
    .mutation(({ input, ctx }) => {
      const companyId = getCallerCompanyId(ctx);
      try {
        return dbSimulation.advanceIsolatedWorkshopSimulation({
          companyId,
          sessionId: input.sessionId,
          action: input.action,
          eventOutcome: input.eventOutcome,
          approvalDecision: input.approvalDecision,
          autoSkipWaits: input.autoSkipWaits,
        });
      } catch (err: any) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: err?.message || "Simulation session not found.",
        });
      }
    }),

  workshopSimulationCoverageGet: requireStaffModule("automations", "view")
    .input(z.object({ graph: z.any() }))
    .mutation(({ input, ctx }) => {
      const companyId = getCallerCompanyId(ctx);
      return dbSimulation.getWorkflowBranchCoverage({
        companyId,
        graph: input.graph,
      });
    }),

  diagnosticsSnapshot: requireStaffModule("automations", "view")
    .input(
      z.object({
        mode: z.enum(["live", "simulations"]).default("live"),
        dateRange: z
          .enum([
            "today",
            "yesterday",
            "last_7_days",
            "last_30_days",
            "this_month",
            "prev_month",
            "custom",
          ])
          .default("today"),
        customFrom: z.string().optional(),
        customTo: z.string().optional(),
        primaryFilter: z
          .enum(["all", "completed", "needs_attention", "waiting"])
          .default("all"),
        detailedStatus: z
          .enum([
            "all",
            "completed",
            "running",
            "waiting",
            "scheduled",
            "failed",
            "blocked",
            "cancelled",
            "approval_required",
            "partially_completed",
            "retrying",
          ])
          .default("all"),
        search: z.string().optional(),
        automationIdFilter: z.number().nullable().optional(),
        page: z.number().min(1).default(1),
        pageSize: z.number().min(1).max(25).default(6),
      })
    )
    .query(async ({ input, ctx }) => {
      const companyId = getCallerCompanyId(ctx);
      const canEdit = canCallerEditAutomations(ctx);
      return await dbDiagnostics.getDiagnosticsControlRoomSnapshot({
        companyId,
        companyName:
          companyId === "waypoint-advocates" ? DEFAULT_PLATFORM_COMPANY_NAME : companyId,
        canEdit,
        mode: input.mode,
        dateRange: input.dateRange,
        customFrom: input.customFrom,
        customTo: input.customTo,
        primaryFilter: input.primaryFilter,
        detailedStatus: input.detailedStatus,
        search: input.search,
        automationIdFilter: input.automationIdFilter,
        page: input.page,
        pageSize: input.pageSize,
      });
    }),

  diagnosticsConnectionHealth: requireStaffModule("automations", "view").query(async ({ ctx }) => {
    const companyId = getCallerCompanyId(ctx);
    const canEdit = canCallerEditAutomations(ctx);
    return await dbDiagnostics.getDiagnosticsConnectionHealth({ companyId, canEdit });
  }),

  diagnosticsSafeRetryStep: requireStaffModule("automations", "edit")
    .input(
      z.object({
        runId: z.number(),
        stepNumber: z.number(),
        reason: z.string().min(3),
        confirmConsequential: z.boolean().default(false),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const companyId = getCallerCompanyId(ctx);
      const canEdit = canCallerEditAutomations(ctx);
      try {
        return await dbDiagnostics.executeSafeStepRecovery({
          companyId,
          canEdit,
          runId: input.runId,
          stepNumber: input.stepNumber,
          actorName: ctx.user?.name || "Waypoint Staff",
          reason: input.reason,
          confirmConsequential: input.confirmConsequential,
        });
      } catch (err: any) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: err?.message || "Unable to authorize step recovery.",
        });
      }
    }),

  diagnosticsAskCrofty: requireStaffModule("automations", "view")
    .input(
      z.object({
        executionId: z.string(),
        mode: z.enum(["live", "simulations"]).default("live"),
        question: z.string().min(2),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const companyId = getCallerCompanyId(ctx);
      const canEdit = canCallerEditAutomations(ctx);
      return await dbDiagnostics.answerCroftyDiagnosticQuestion({
        companyId,
        companyName:
          companyId === "waypoint-advocates" ? DEFAULT_PLATFORM_COMPANY_NAME : companyId,
        canEdit,
        executionId: input.executionId,
        mode: input.mode,
        question: input.question,
      });
    }),

  // ── PHASE 5: AUTOMATION TEMPLATES ("THE BLUEPRINT ARCHIVE" · PG-013-TPL) ──

  blueprintArchiveSnapshot: requireStaffModule("automations", "view")
    .input(
      z
        .object({
          collection: z
            .enum([
              "all",
              "platform",
              "company",
              "favorites",
              "getting_started",
              "recently_used",
              "crofty_recommended",
            ])
            .default("all"),
          category: z.string().optional(),
          search: z.string().optional(),
          favoritesOnly: z.boolean().optional(),
          page: z.number().min(1).default(1),
          pageSize: z.number().min(1).max(24).default(6),
        })
        .optional()
    )
    .query(async ({ input, ctx }) => {
      const companyId = getCallerCompanyId(ctx);
      const userId = String(ctx.user?.id || ctx.user?.openId || "staff-default");
      const canEdit = canCallerEditAutomations(ctx);
      return await dbBlueprints.getBlueprintArchiveSnapshot({
        companyId,
        userId,
        canEdit,
        canManageCategories: Boolean(ctx?.staffAccess?.hasAdminAccess || canEdit),
        collection: input?.collection,
        category: input?.category,
        search: input?.search,
        favoritesOnly: input?.favoritesOnly,
        page: input?.page,
        pageSize: input?.pageSize,
      });
    }),

  blueprintToggleFavorite: requireStaffModule("automations", "view")
    .input(z.object({ templateId: z.string().min(1) }))
    .mutation(({ input, ctx }) => {
      const companyId = getCallerCompanyId(ctx);
      const userId = String(ctx.user?.id || ctx.user?.openId || "staff-default");
      return dbBlueprints.toggleBlueprintFavorite({
        companyId,
        userId,
        templateId: input.templateId,
      });
    }),

  blueprintUpdatePreferences: requireStaffModule("automations", "view")
    .input(
      z.object({
        lastSelectedCategory: z.string().optional(),
        lastSelectedCollection: z
          .enum([
            "all",
            "platform",
            "company",
            "favorites",
            "getting_started",
            "recently_used",
            "crofty_recommended",
          ])
          .optional(),
        lastInspectedTemplateId: z.string().nullable().optional(),
        recordViewedTemplateId: z.string().optional(),
        preferredWorkshopView: z.enum(["conveyor", "grid"]).optional(),
      })
    )
    .mutation(({ input, ctx }) => {
      const companyId = getCallerCompanyId(ctx);
      const userId = String(ctx.user?.id || ctx.user?.openId || "staff-default");
      return dbBlueprints.updateBlueprintUserPreferences({
        companyId,
        userId,
        ...input,
      });
    }),

  blueprintManageCategory: requireStaffModule("automations", "edit")
    .input(
      z.object({
        action: z.enum(["add", "remove"]),
        categoryName: z.string().min(1).max(60),
      })
    )
    .mutation(({ input, ctx }) => {
      const companyId = getCallerCompanyId(ctx);
      return dbBlueprints.manageCompanyBlueprintCategory({
        companyId,
        action: input.action,
        categoryName: input.categoryName,
      });
    }),

  blueprintCheckDuplicate: requireStaffModule("automations", "view")
    .input(z.object({ templateId: z.string().min(1) }))
    .mutation(async ({ input, ctx }) => {
      const companyId = getCallerCompanyId(ctx);
      try {
        return await dbBlueprints.checkBlueprintDuplicateInstallations({
          companyId,
          templateId: input.templateId,
        });
      } catch (err: any) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: err?.message || "Blueprint template not found.",
        });
      }
    }),

  blueprintInstallDraft: requireStaffModule("automations", "edit")
    .input(
      z.object({
        templateId: z.string().min(1),
        customName: z.string().max(120).optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const companyId = getCallerCompanyId(ctx);
      const userId = String(ctx.user?.id || ctx.user?.openId || "staff-default");
      try {
        return await dbBlueprints.installBlueprintAsDraft({
          companyId,
          userId,
          templateId: input.templateId,
          actorName: ctx.user?.name || "Waypoint Staff",
          customName: input.customName,
        });
      } catch (err: any) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: err?.message || "Failed to create draft from blueprint template.",
        });
      }
    }),

  blueprintSaveAsTemplate: requireStaffModule("automations", "edit")
    .input(
      z.object({
        automationId: z.number().nullable().optional(),
        graph: z.any().optional(),
        reviseTemplateId: z.string().nullable().optional(),
        name: z.string().min(2).max(120),
        category: z.string().min(1).max(80),
        description: z.string().min(2).max(500),
        intendedPurpose: z.string().max(1000).optional().default(""),
        requiredIntegrations: z.array(z.string()).default([]),
        instructions: z.string().max(1500).optional().default(""),
        tags: z.array(z.string()).default([]),
        visibility: z.enum(["company_private", "company_admins"]).default("company_private"),
        changeSummary: z.string().max(400).optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const companyId = getCallerCompanyId(ctx);
      try {
        return await dbBlueprints.saveAutomationAsCompanyTemplate({
          companyId,
          actorName: ctx.user?.name || "Waypoint Staff",
          input,
        });
      } catch (err: any) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: err?.message || "Failed to save company blueprint template.",
        });
      }
    }),

  blueprintCompareVersion: requireStaffModule("automations", "view")
    .input(z.object({ templateId: z.string().min(1), automationId: z.number() }))
    .query(async ({ input, ctx }) => {
      const companyId = getCallerCompanyId(ctx);
      try {
        return await dbBlueprints.compareTemplateVersionToWorkflow({
          companyId,
          templateId: input.templateId,
          automationId: input.automationId,
        });
      } catch (err: any) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: err?.message || "Could not compare blueprint version.",
        });
      }
    }),

  blueprintApplyVersionUpdate: requireStaffModule("automations", "edit")
    .input(
      z.object({
        templateId: z.string().min(1),
        automationId: z.number(),
        confirmed: z.boolean(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const companyId = getCallerCompanyId(ctx);
      try {
        return await dbBlueprints.applyTemplateUpdateToWorkflow({
          companyId,
          templateId: input.templateId,
          automationId: input.automationId,
          actorName: ctx.user?.name || "Waypoint Staff",
          confirmed: input.confirmed,
        });
      } catch (err: any) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: err?.message || "Failed to apply blueprint version update.",
        });
      }
    }),

  list: requireStaffModule("automations", "view").query(async ({ ctx }) => {
    const companyId = getCallerCompanyId(ctx);
    return await dbAutomations.listAutomations({ companyId });
  }),

  get: requireStaffModule("automations", "view")
    .input(z.object({ id: z.number() }))
    .query(async ({ input, ctx }) => {
      const companyId = getCallerCompanyId(ctx);
      return await dbAutomations.getAutomationById(input.id, { companyId });
    }),

  stats: requireStaffModule("automations", "view").query(async ({ ctx }) => {
    const companyId = getCallerCompanyId(ctx);
    return await dbAutomations.getAutomationStats({ companyId });
  }),

  smartFileCatalog: requireStaffModule("automations", "view").query(async () => {
    return await dbAutomations.listAvailableSmartFileTemplatesForAutomations();
  }),

  delete: requireStaffModule("automations", "edit")
    .input(z.object({ id: z.number() }))
    .mutation(async ({ input, ctx }) => {
      const companyId = getCallerCompanyId(ctx);
      try {
        return await dbAutomations.deleteAutomation(input.id, { companyId });
      } catch (err: any) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: err?.message || "Unable to delete automation.",
        });
      }
    }),

  duplicate: requireStaffModule("automations", "edit")
    .input(z.object({ id: z.number() }))
    .mutation(async ({ input, ctx }) => {
      const companyId = getCallerCompanyId(ctx);
      try {
        return await dbAutomations.duplicateAutomation(input.id, { companyId });
      } catch (err: any) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: err?.message || "Failed to duplicate automation.",
        });
      }
    }),

  rename: requireStaffModule("automations", "edit")
    .input(z.object({ id: z.number(), name: z.string().min(1).max(200) }))
    .mutation(async ({ input, ctx }) => {
      const companyId = getCallerCompanyId(ctx);
      try {
        return await dbAutomations.renameAutomation(input.id, input.name, { companyId });
      } catch (err: any) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: err?.message || "Failed to rename automation.",
        });
      }
    }),

  archive: requireStaffModule("automations", "edit")
    .input(z.object({ id: z.number(), archived: z.boolean() }))
    .mutation(async ({ input, ctx }) => {
      const companyId = getCallerCompanyId(ctx);
      try {
        return await dbAutomations.setAutomationArchived(input.id, input.archived, { companyId });
      } catch (err: any) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: err?.message || "Failed to update archive state.",
        });
      }
    }),

  save: requireStaffModule("automations", "edit")
    .input(
      z.object({
        id: z.number().optional(),
        name: z.string().min(1),
        description: z.string().optional(),
        triggerEvent: z.string(),
        isActive: z.boolean(),
        triggerConfig: z.any().optional(),
        steps: z.array(
          z.object({
            type: z.enum(["email", "task", "file"]),
            title: z.string().min(1),
            delayValue: z.number(),
            delayUnit: z.string(),
            delayAnchor: z.string(),
            config: z.any(),
          })
        ),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const companyId = getCallerCompanyId(ctx);
      try {
        return await dbAutomations.saveAutomation(input, { companyId });
      } catch (err: any) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: err?.message || "Failed to save automation configuration.",
        });
      }
    }),

  toggleActive: requireStaffModule("automations", "edit")
    .input(z.object({ id: z.number(), isActive: z.boolean() }))
    .mutation(async ({ input, ctx }) => {
      const companyId = getCallerCompanyId(ctx);
      const existing = await dbAutomations.getAutomationById(input.id, { companyId });
      if (!existing) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Automation workflow not found." });
      }
      try {
        return await dbAutomations.saveAutomation(
          {
            id: existing.id,
            name: existing.name,
            description: existing.description,
            triggerEvent: existing.triggerEvent,
            isActive: input.isActive,
            triggerConfig: {
              ...(existing.triggerConfig || {}),
              archived: false,
              lifecycleState: input.isActive ? "enabled" : "paused",
              wasPreviouslyActivated: true,
            },
            steps: existing.steps,
          },
          { companyId }
        );
      } catch (err: any) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: err?.message || "Cannot activate automation due to missing configuration.",
        });
      }
    }),

  simulate: requireStaffModule("automations", "edit")
    .input(
      z.object({
        automationId: z.number().optional(),
        triggerEvent: z.string().optional(),
        contactId: z.number(),
        dryRun: z.boolean().default(true),
        eventContext: z
          .object({
            eventKey: z.string().optional(),
            appointmentId: z.number().optional(),
            meetingType: z.string().optional(),
            meetingTitle: z.string().optional(),
            eventDate: z.union([z.string(), z.date()]).optional(),
            stageFrom: z.string().optional(),
            stageTo: z.string().optional(),
            tagAdded: z.string().optional(),
            fileName: z.string().optional(),
            forceDuplicate: z.boolean().optional(),
          })
          .optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const companyId = getCallerCompanyId(ctx);
      try {
        if (input.automationId != null) {
          const owned = await dbAutomations.getAutomationById(input.automationId, { companyId });
          if (!owned) {
            throw new TRPCError({ code: "NOT_FOUND", message: "Automation not found." });
          }
          return await dbAutomations.triggerSpecificAutomation(
            input.automationId,
            input.contactId,
            input.dryRun,
            input.eventContext
          );
        }
        return await dbAutomations.triggerAutomationFlow(
          input.triggerEvent || "manual_trigger",
          input.contactId,
          input.dryRun,
          input.eventContext
        );
      } catch (err: any) {
        if (err instanceof TRPCError) throw err;
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: err?.message || "Simulation failed.",
        });
      }
    }),

  runNow: requireStaffModule("automations", "edit")
    .input(
      z.object({
        automationId: z.number(),
        contactId: z.number(),
        dryRun: z.boolean().default(false),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const companyId = getCallerCompanyId(ctx);
      const auto = await dbAutomations.getAutomationById(input.automationId, { companyId });
      if (!auto) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Automation not found." });
      }
      if (auto.triggerEvent !== "manual_trigger" && !input.dryRun) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message:
            "Run Now is only available for Manual Trigger automations. Use Test Run (Simulate) to preview event-triggered automations safely.",
        });
      }
      try {
        return await dbAutomations.triggerSpecificAutomation(
          input.automationId,
          input.contactId,
          input.dryRun,
          {
            eventKey: `manual_run:${input.automationId}:${input.contactId}:${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
            actorName: ctx.user?.name || "Waypoint Staff",
          }
        );
      } catch (err: any) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: err?.message || "Failed to execute manual automation.",
        });
      }
    }),

  runManualAutomation: requireStaffModule("automations", "edit")
    .input(
      z.object({
        automationId: z.number(),
        contactId: z.number(),
        dryRun: z.boolean().default(false),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const companyId = getCallerCompanyId(ctx);
      const auto = await dbAutomations.getAutomationById(input.automationId, { companyId });
      if (!auto) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Automation not found." });
      }
      if (auto.triggerEvent !== "manual_trigger" && !input.dryRun) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message:
            "Run Now is only available for Manual Trigger automations. Use Test Run (Simulate) to preview event-triggered automations safely.",
        });
      }
      try {
        return await dbAutomations.triggerSpecificAutomation(
          input.automationId,
          input.contactId,
          input.dryRun,
          {
            eventKey: `manual_run:${input.automationId}:${input.contactId}:${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
            actorName: ctx.user?.name || "Waypoint Staff",
          }
        );
      } catch (err: any) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: err?.message || "Failed to execute manual automation.",
        });
      }
    }),

  listRuns: requireStaffModule("automations", "view")
    .input(
      z
        .object({
          automationId: z.number().optional(),
          contactId: z.number().optional(),
          status: z
            .enum([
              "completed",
              "failed",
              "skipped",
              "queued",
              "running",
              "canceled",
              "held_paused",
              "held_restricted",
              "simulated",
            ])
            .optional(),
          limit: z.number().min(1).max(250).optional(),
        })
        .optional()
    )
    .query(async ({ input, ctx }) => {
      const companyId = getCallerCompanyId(ctx);
      return await dbAutomations.listAutomationRuns({ ...input, companyId });
    }),

  listJobs: requireStaffModule("automations", "view")
    .input(
      z
        .object({
          automationId: z.number().optional(),
          runId: z.number().optional(),
          contactId: z.number().optional(),
          status: z
            .enum([
              "queued",
              "processing",
              "completed",
              "failed",
              "skipped",
              "canceled",
              "held_paused",
              "held_overdue",
              "held_restricted",
            ])
            .optional(),
          limit: z.number().min(1).max(250).optional(),
        })
        .optional()
    )
    .query(async ({ input, ctx }) => {
      const companyId = getCallerCompanyId(ctx);
      return await dbAutomations.listAutomationJobs({ ...input, companyId });
    }),

  retryRun: requireStaffModule("automations", "edit")
    .input(
      z.object({
        runId: z.number(),
        clearFailureFlags: z.boolean().optional(),
      })
    )
    .mutation(async ({ input }) => {
      try {
        return await dbAutomations.retryAutomationRun(input.runId, {
          clearFailureFlags: input.clearFailureFlags,
        });
      } catch (err: any) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: err?.message || "Failed to retry automation run.",
        });
      }
    }),

  cancelRun: requireStaffModule("automations", "edit")
    .input(
      z.object({
        runId: z.number(),
        reason: z.string().optional(),
      })
    )
    .mutation(async ({ input }) => {
      try {
        return await dbAutomations.cancelAutomationRun(input.runId, input.reason);
      } catch (err: any) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: err?.message || "Failed to cancel automation run.",
        });
      }
    }),

  cancelJob: requireStaffModule("automations", "edit")
    .input(
      z.object({
        jobId: z.number(),
        reason: z.string().optional(),
      })
    )
    .mutation(async ({ input }) => {
      try {
        return await dbAutomations.cancelAutomationJob(input.jobId, input.reason);
      } catch (err: any) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: err?.message || "Failed to cancel queued automation step.",
        });
      }
    }),

  resolveHeldJob: requireStaffModule("automations", "edit")
    .input(
      z.object({
        jobId: z.number(),
        action: z.enum(["send_now", "skip", "cancel"]),
      })
    )
    .mutation(async ({ input }) => {
      try {
        return await dbAutomations.resolveHeldAutomationJob(input.jobId, input.action);
      } catch (err: any) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: err?.message || "Failed to resolve held automation step.",
        });
      }
    }),

  rescheduleJob: requireStaffModule("automations", "edit")
    .input(
      z.object({
        jobId: z.number(),
        scheduledFor: z.union([z.string(), z.date()]),
      })
    )
    .mutation(async ({ input }) => {
      try {
        return await dbAutomations.rescheduleAutomationJob(input.jobId, input.scheduledFor);
      } catch (err: any) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: err?.message || "Failed to reschedule queued automation step.",
        });
      }
    }),

  processDueJobs: requireStaffModule("automations", "edit")
    .input(
      z
        .object({
          now: z.union([z.string(), z.date()]).optional(),
          limit: z.number().min(1).max(100).optional(),
        })
        .optional()
    )
    .mutation(async ({ input }) => {
      return await dbAutomations.processDueAutomationJobs({
        now: input?.now,
        limit: input?.limit,
      });
    }),

  requestNewTrigger: requireStaffModule("automations", "edit")
    .input(
      z.object({
        description: z.string().optional(),
        requestedTriggerText: z.string().optional(),
        useCaseCategory: z.string().optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const desc = (input.description || input.requestedTriggerText || "").trim();
      if (desc.length < 3) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Trigger request description must be at least 3 characters.",
        });
      }
      try {
        return await dbAutomations.createAutomationTriggerRequest({
          requestedByUserId: ctx.user?.id ?? null,
          requestedByName: ctx.user?.name || "Waypoint Staff",
          description: desc,
        });
      } catch (err: any) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: err?.message || "Failed to submit trigger request.",
        });
      }
    }),

  listTriggerRequests: requireStaffModule("automations", "view").query(async () => {
    return await dbAutomations.listAutomationTriggerRequests();
  }),
});
