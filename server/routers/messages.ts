import { z } from "zod";
import * as db from "../db";
import { TRPCError } from "@trpc/server";
import {
  router,
  protectedProcedure,
  staffProcedure,
  assertClientContactOwnership,
} from "../_core/trpc";
import {
  checkBackendModuleAccess,
  checkBackendActionPermission,
  checkBackendCaseAccess,
} from "../_core/staffAccess";
import { ENV } from "../_core/env";
import { notifyOwner } from "../_core/notification";
import {
  getGmailHubStatus,
  initiateGmailOAuth,
  connectGmailMailbox,
  disconnectGmailMailbox,
  reconnectGmailMailbox,
  updateGmailMailboxSettings,
  syncGmailMessages,
  assignEmailAssociation,
  listEmailsAndThreads,
  getEmailThreadById,
  markEmailOrThreadRead,
  composeAndSendEmail,
  setEmailPortalVisibility,
} from "../services/gmailCommunicationHub";
import {
  evaluateDoNotServeBatch,
  evaluateDoNotServeCandidate,
  resolvePracticeOrgOwnerId,
} from "../services/doNotServeService";

function assertManagementMailboxControl(ctx: any) {
  const sa = ctx.staffAccess;
  const isAuthorizedManagement =
    Boolean(sa?.isProtectedOwner) ||
    Boolean(sa?.hasAdminAccess) ||
    sa?.primaryRole === "management" ||
    checkBackendModuleAccess(sa, "integrations") === "edit" ||
    checkBackendActionPermission(sa, "manage_integrations");

  if (!isAuthorizedManagement) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Only authorized management may connect, reconnect, or disconnect company Gmail accounts.",
    });
  }
}

function assertStaffEmailCommunicationAccess(ctx: any, mode: "view" | "edit" = "view") {
  const sa = ctx.staffAccess;
  if (!sa?.isStaff) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Staff access is required for the Client Communication Hub.",
    });
  }
  if (sa.isProtectedOwner || sa.hasAdminAccess || sa.primaryRole === "management") {
    return;
  }

  const contactsAccess = checkBackendModuleAccess(sa, "contacts");
  const studentsAccess = checkBackendModuleAccess(sa, "students");
  const callCenterAccess = checkBackendModuleAccess(sa, "call_center");
  const activityCaseAccess = checkBackendCaseAccess(sa, "activity");

  if (mode === "view") {
    const canView =
      contactsAccess !== "none" ||
      studentsAccess !== "none" ||
      callCenterAccess !== "none" ||
      activityCaseAccess !== "none";
    if (!canView) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "You do not have permission to view client email correspondence.",
      });
    }
    return;
  }

  const canEdit =
    contactsAccess === "edit" ||
    studentsAccess === "edit" ||
    callCenterAccess === "edit" ||
    activityCaseAccess === "edit" ||
    activityCaseAccess === "manage" ||
    checkBackendActionPermission(sa, "edit_clients");

  if (!canEdit) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Read-only permission: you cannot send or modify client email correspondence.",
    });
  }
}

export const messagesRouter = router({
  // ── Existing Direct Portal Message Procedures (Preserved) ──
  list: protectedProcedure
    .input(z.object({ recipientId: z.number() }))
    .query(async ({ ctx, input }) => {
      if (!ctx.staffAccess?.isStaff) {
        await assertClientContactOwnership(ctx, input.recipientId);
      }
      return await db.getMessagesBetween(ctx.user.id, input.recipientId);
    }),

  unread: protectedProcedure.query(async ({ ctx }) => {
    return await db.getUnreadMessages(ctx.user.id);
  }),

  create: protectedProcedure
    .input(
      z.object({
        recipientId: z.number(),
        content: z.string().min(1),
        doNotServeAcknowledged: z.boolean().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      if (!ctx.staffAccess?.isStaff) {
        await assertClientContactOwnership(ctx, input.recipientId);
      } else {
        const ownerId = resolvePracticeOrgOwnerId(ctx);
        const ev = await evaluateDoNotServeCandidate({
          ownerId,
          contactIds: [input.recipientId],
          targetEntityType: "portal_message_thread",
          targetEntityId: String(input.recipientId),
          staffUserId: ctx.user?.id,
        });
        if (ev.hasActiveMatch && ev.highestTier === "hard_match" && !input.doNotServeAcknowledged) {
          throw new TRPCError({
            code: "PRECONDITION_FAILED",
            message:
              "DO_NOT_SERVE_REVIEW_REQUIRED: This recipient matches a Do Not Serve restriction. Review before sending.",
          });
        }
      }
      const message = await db.createMessage({
        senderId: ctx.user.id,
        recipientId: input.recipientId,
        content: input.content,
      });
      try {
        const owner = await db.getUserByOpenId(ENV.ownerOpenId);
        if (owner && input.recipientId === owner.id && ctx.user.id !== owner.id) {
          await notifyOwner({
            title: `New message from ${ctx.user.name || "a client"}`,
            content: input.content.substring(0, 200),
          });
        }
      } catch (e) {
        console.error("[Notification] Failed to notify owner:", e);
      }
      return message;
    }),

  markAsRead: protectedProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ input }) => {
      return await db.markMessageAsRead(input.id);
    }),

  // ── WAP 1B.1: Gmail-Connected Client Communication Hub Procedures ──

  /**
   * Returns current Gmail OAuth/Mailbox status, scopes, and queue statistics.
   * Never exposes OAuth tokens or secrets.
   */
  gmailStatus: staffProcedure.query(async ({ ctx }) => {
    assertStaffEmailCommunicationAccess(ctx, "view");
    return await getGmailHubStatus();
  }),

  /**
   * Initiates Google OAuth 2.0 flow for a company Gmail mailbox (Management only).
   */
  initiateGmailOAuth: staffProcedure
    .input(
      z
        .object({
          emailHint: z.string().email().optional(),
        })
        .optional()
    )
    .mutation(async ({ ctx, input }) => {
      assertManagementMailboxControl(ctx);
      return await initiateGmailOAuth({
        emailHint: input?.emailHint,
        actorUserId: ctx.user.id,
        actorName: ctx.staffAccess?.name || ctx.user.name || "Management",
      });
    }),

  /**
   * Connects or authorizes a company Gmail mailbox (Management only).
   */
  connectGmailMailbox: staffProcedure
    .input(
      z.object({
        email: z.string().email(),
        displayName: z.string().optional(),
        authType: z.enum(["oauth2", "app_password"]).optional().default("oauth2"),
        accessToken: z.string().optional(),
        refreshToken: z.string().optional(),
        syncRangeDays: z.number().min(1).max(3650).optional().default(90),
        syncAuthorized: z.boolean().optional().default(true),
      })
    )
    .mutation(async ({ ctx, input }) => {
      assertManagementMailboxControl(ctx);
      return await connectGmailMailbox({
        email: input.email,
        displayName: input.displayName,
        authType: input.authType,
        accessToken: input.accessToken,
        refreshToken: input.refreshToken,
        syncRangeDays: input.syncRangeDays,
        syncAuthorized: input.syncAuthorized,
        actorUserId: ctx.user.id,
        actorName: ctx.staffAccess?.name || ctx.user.name || "Management",
      });
    }),

  /**
   * Reconnects an existing company Gmail mailbox (Management only).
   */
  reconnectGmailMailbox: staffProcedure
    .input(
      z
        .object({
          mailboxId: z.string().optional(),
          email: z.string().email().optional(),
          accessToken: z.string().optional(),
          refreshToken: z.string().optional(),
        })
        .optional()
    )
    .mutation(async ({ ctx, input }) => {
      assertManagementMailboxControl(ctx);
      return await reconnectGmailMailbox({
        mailboxId: input?.mailboxId,
        email: input?.email,
        accessToken: input?.accessToken,
        refreshToken: input?.refreshToken,
        actorUserId: ctx.user.id,
        actorName: ctx.staffAccess?.name || ctx.user.name || "Management",
      });
    }),

  /**
   * Disconnects a company Gmail mailbox (Management only).
   */
  disconnectGmailMailbox: staffProcedure
    .input(
      z
        .object({
          mailboxId: z.string().optional(),
          email: z.string().email().optional(),
        })
        .optional()
    )
    .mutation(async ({ ctx, input }) => {
      assertManagementMailboxControl(ctx);
      return await disconnectGmailMailbox({
        mailboxId: input?.mailboxId,
        email: input?.email,
        actorUserId: ctx.user.id,
        actorName: ctx.staffAccess?.name || ctx.user.name || "Management",
      });
    }),

  /**
   * Updates sync range or mailbox settings (Management only).
   */
  updateGmailSettings: staffProcedure
    .input(
      z.object({
        mailboxId: z.string().optional(),
        syncRangeDays: z.number().min(1).max(3650).optional(),
        syncAuthorized: z.boolean().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      assertManagementMailboxControl(ctx);
      return await updateGmailMailboxSettings(input);
    }),

  /**
   * Triggers two-way Gmail synchronization for the connected mailbox.
   */
  syncGmail: staffProcedure
    .input(
      z
        .object({
          mailboxId: z.string().optional(),
        })
        .optional()
    )
    .mutation(async ({ ctx, input }) => {
      assertStaffEmailCommunicationAccess(ctx, "edit");
      return await syncGmailMessages({
        mailboxId: input?.mailboxId,
      });
    }),

  /**
   * Lists synchronized emails and conversation threads with folder filtering and search.
   */
  listGmailThreads: staffProcedure
    .input(
      z
        .object({
          folder: z.enum(["all", "inbox", "sent", "unread", "needs_review"]).optional().default("all"),
          studentContactId: z.number().optional().nullable(),
          parentContactId: z.number().optional().nullable(),
          searchQuery: z.string().optional(),
          limit: z.number().min(1).max(200).optional().default(50),
          offset: z.number().min(0).optional().default(0),
        })
        .optional()
    )
    .query(async ({ ctx, input }) => {
      assertStaffEmailCommunicationAccess(ctx, "view");
      const res = await listEmailsAndThreads(input);
      if (!res.threads.length) return res;
      const ownerId = resolvePracticeOrgOwnerId(ctx);
      const evalMap = await evaluateDoNotServeBatch(
        res.threads.map((t) => ({
          key: t.gmailThreadId,
          contactIds: [t.parentContactId, t.studentContactId],
          emails: t.participants,
          names: [t.parentName, ...t.messages.map((m) => m.fromName)].filter(Boolean),
          targetEntityType: "gmail_thread",
          targetEntityId: t.gmailThreadId,
          staffUserId: ctx.user?.id,
        })),
        ownerId
      );
      return {
        ...res,
        threads: res.threads.map((t) => ({
          ...t,
          doNotServeEvaluation: evalMap[t.gmailThreadId] || null,
        })),
      };
    }),

  /**
   * Retrieves a full email conversation thread in chronological order.
   */
  getGmailThread: staffProcedure
    .input(z.object({ gmailThreadId: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      assertStaffEmailCommunicationAccess(ctx, "view");
      const thread = await getEmailThreadById(input.gmailThreadId);
      if (!thread) return thread;
      const ownerId = resolvePracticeOrgOwnerId(ctx);
      const ev = await evaluateDoNotServeCandidate({
        ownerId,
        contactIds: [thread.parentContactId, thread.studentContactId],
        emails: thread.participants,
        names: [thread.parentName, ...thread.messages.map((m) => m.fromName)].filter(Boolean),
        targetEntityType: "gmail_thread",
        targetEntityId: thread.gmailThreadId,
        staffUserId: ctx.user?.id,
      }).catch(() => null);
      return {
        ...thread,
        doNotServeEvaluation: ev,
      };
    }),

  /**
   * Marks an email message or entire conversation thread as read/unread.
   */
  markGmailRead: staffProcedure
    .input(
      z.object({
        gmailMessageId: z.string().optional(),
        gmailThreadId: z.string().optional(),
        isRead: z.boolean().optional().default(true),
      })
    )
    .mutation(async ({ ctx, input }) => {
      assertStaffEmailCommunicationAccess(ctx, "view");
      return await markEmailOrThreadRead(input);
    }),

  /**
   * Assigns, confirms, or reassigns the client/family and student association
   * for an email or thread (including resolving Needs Review items).
   */
  assignEmailAssociation: staffProcedure
    .input(
      z.object({
        emailIdOrMessageId: z.string().min(1),
        parentContactId: z.number().nullable(),
        studentContactId: z.number().nullable(),
        applyToThread: z.boolean().optional().default(true),
        reason: z.string().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      assertStaffEmailCommunicationAccess(ctx, "edit");
      return await assignEmailAssociation({
        emailIdOrMessageId: input.emailIdOrMessageId,
        parentContactId: input.parentContactId,
        studentContactId: input.studentContactId,
        applyToThread: input.applyToThread,
        reason: input.reason,
        actorUserId: ctx.user.id,
        actorName: ctx.staffAccess?.name || ctx.user.name || "Waypoint Staff",
      });
    }),

  /**
   * Composes and sends an email or reply through the connected company Gmail account.
   */
  composeAndSendEmail: staffProcedure
    .input(
      z.object({
        toEmails: z.array(z.string().email()).min(1),
        ccEmails: z.array(z.string().email()).optional(),
        subject: z.string().min(1),
        bodyHtml: z.string().min(1),
        bodyText: z.string().optional(),
        parentContactId: z.number().optional().nullable(),
        studentContactId: z.number().optional().nullable(),
        gmailThreadId: z.string().optional().nullable(),
        replyToMessageId: z.string().optional().nullable(),
        templateId: z.number().optional().nullable(),
        portalVisible: z.boolean().optional().default(false),
        isMarketing: z.boolean().optional(),
        doNotServeAcknowledged: z.boolean().optional(),
        isAgreementEmail: z.boolean().optional().default(false),
        agreementId: z.number().int().positive().nullable().optional(),
        coverAssetPublicId: z.string().nullable().optional(),
        attachments: z
          .array(
            z.object({
              id: z.string(),
              fileName: z.string(),
              mimeType: z.string().default("application/octet-stream"),
              sizeBytes: z.number().default(0),
              url: z.string().optional(),
              clientFileId: z.number().optional().nullable(),
              mediaPublicId: z.string().optional().nullable(),
            })
          )
          .optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      assertStaffEmailCommunicationAccess(ctx, "edit");
      const ownerId = resolvePracticeOrgOwnerId(ctx);

      let matchedTemplateCategory: string | null = null;
      let matchedTemplateName: string | null = null;
      if (input.templateId) {
        const {
          BUILTIN_ADVOCATE_TEMPLATES,
          hydrateTemplateCategoriesFromDbIfNeeded,
          mergeDbTemplatesWithOverlay,
        } = await import("../services/emailTemplateCategories");
        const { emailTemplates } = await import("../../drizzle/schema");
        await hydrateTemplateCategoriesFromDbIfNeeded();
        let dbTemplates: unknown[] = [];
        try {
          const dbConn = await db.getDb();
          if (dbConn) {
            dbTemplates = await dbConn.select().from(emailTemplates);
          }
        } catch {}
        const allTemplates = mergeDbTemplatesWithOverlay(dbTemplates);
        const found =
          allTemplates.find((t) => t.id === input.templateId) ||
          BUILTIN_ADVOCATE_TEMPLATES.find((t) => t.id === input.templateId);
        if (found) {
          matchedTemplateCategory = found.category;
          matchedTemplateName = found.name;
        }
      }

      const { isMarketingEmailContext, checkMarketingEmailSuppression } = await import(
        "../services/doNotServeMarketing"
      );
      if (
        isMarketingEmailContext({
          isMarketing: input.isMarketing,
          category: matchedTemplateCategory,
          templateName: matchedTemplateName,
          subject: input.subject,
        })
      ) {
        const suppression = await checkMarketingEmailSuppression({
          ownerId,
          contactIds: [input.parentContactId, input.studentContactId],
          emails: [...input.toEmails, ...(input.ccEmails || [])],
          channel: "gmail_marketing_compose",
          targetEntityType: "gmail_compose",
          targetEntityId: input.gmailThreadId || input.toEmails.join(","),
          subject: input.subject,
        });
        if (suppression.suppressed) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message:
              "DO_NOT_SERVE_MARKETING_SUPPRESSED: Clients listed under Blacklisted or Do Not Serve cannot receive marketing emails.",
          });
        }
      }

      const ev = await evaluateDoNotServeCandidate({
        ownerId,
        contactIds: [input.parentContactId, input.studentContactId],
        emails: [...input.toEmails, ...(input.ccEmails || [])],
        targetEntityType: "gmail_compose",
        targetEntityId: input.gmailThreadId || input.toEmails.join(","),
        staffUserId: ctx.user?.id,
      });
      if (ev.hasActiveMatch && ev.highestTier === "hard_match" && !input.doNotServeAcknowledged) {
        throw new TRPCError({
          code: "PRECONDITION_FAILED",
          message:
            "DO_NOT_SERVE_REVIEW_REQUIRED: One or more recipients match a Do Not Serve restriction. Review before sending.",
        });
      }

      // Resolve Media Library attachments' latest names/URLs so moved or renamed assets remain accurate
      let resolvedAttachments = input.attachments ? [...input.attachments] : [];
      const { resolveMediaCompanyId, getMediaAssetByPublicId, resolveAgreementCover } = await import(
        "../db/mediaLibrary"
      );
      const companyId = resolveMediaCompanyId(ctx);
      if (resolvedAttachments.length > 0) {
        resolvedAttachments = await Promise.all(
          resolvedAttachments.map(async (att) => {
            if (!att.mediaPublicId) return att;
            const latest = await getMediaAssetByPublicId(att.mediaPublicId, companyId);
            if (!latest) return att;
            return {
              ...att,
              fileName: latest.name,
              mimeType: latest.mimeType,
              sizeBytes: latest.fileSize,
              url: latest.url,
            };
          })
        );
      }

      // Agreement email guard: resolve per-family agreement BEFORE sending and flag if missing
      let finalBodyHtml = input.bodyHtml;
      let finalBodyText = input.bodyText;
      const mentionsAgreementToken =
        /\{\{\s*agreement_(?:link|url|cover)\s*\}\}/i.test(input.bodyHtml);
      if (input.isAgreementEmail || mentionsAgreementToken) {
        const targetFamilyId = input.parentContactId ?? input.studentContactId ?? null;
        if (!targetFamilyId) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message:
              "MISSING_AGREEMENT: Select a family or student contact before sending a service agreement email so the recipient's agreement can be verified.",
          });
        }
        const {
          resolveAgreementForFamily,
          renderAgreementEmailHtml,
        } = await import("../services/agreementEmailService");
        const { inMemoryAgreements } = await import("./agreements");
        const origin =
          process.env.PUBLIC_APP_URL ||
          process.env.VITE_APP_URL ||
          "https://custom-crm-pro.clientcare-fa6.workers.dev";
        const resolvedAgr = await resolveAgreementForFamily({
          familyContactId: targetFamilyId,
          studentContactId: input.studentContactId ?? null,
          preferredAgreementId: input.agreementId ?? null,
          recipientEmailOverride: input.toEmails[0] ?? null,
          origin,
          inMemoryAgreements,
        });
        if (!resolvedAgr.found || !resolvedAgr.agreement || !resolvedAgr.agreementAccessUrl) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: `MISSING_AGREEMENT: ${resolvedAgr.missingReason || "No active service agreement found for this family. Generate an agreement before sending."}`,
          });
        }
        const agrCover = await resolveAgreementCover({
          companyId,
          agreementId: resolvedAgr.agreement.id,
          templateId: resolvedAgr.agreement.templateId,
        });
        const explicitCover = input.coverAssetPublicId
          ? await getMediaAssetByPublicId(input.coverAssetPublicId, companyId)
          : null;
        const inlineMatch = input.bodyHtml.match(/\/api\/media\/asset\/(med_[a-f0-9]+)/i);
        const inlineCover =
          !explicitCover && inlineMatch?.[1]
            ? await getMediaAssetByPublicId(inlineMatch[1], companyId)
            : null;
        const effectiveCover =
          agrCover.source === "agreement_override"
            ? agrCover.asset
            : explicitCover || agrCover.asset || inlineCover;
        const rendered = renderAgreementEmailHtml({
          origin,
          familyName: resolvedAgr.familyName,
          studentName: resolvedAgr.studentName,
          agreementTitle: resolvedAgr.agreement.title,
          agreementAccessUrl: resolvedAgr.agreementAccessUrl,
          bodyHtml: input.bodyHtml,
          coverAsset: effectiveCover,
        });
        finalBodyHtml = rendered.html;
        finalBodyText = rendered.text;
      }

      return await composeAndSendEmail({
        ...input,
        bodyHtml: finalBodyHtml,
        bodyText: finalBodyText,
        attachments: resolvedAttachments,
        actorUserId: ctx.user.id,
        actorName: ctx.staffAccess?.name || ctx.user.name || "Waypoint Staff",
      });
    }),

  /**
   * Publishes or unpublishes a matched client email/thread to the Parent Portal.
   * Newly synced Gmail messages default to internal-only (portalVisible: false).
   */
  setEmailPortalVisibility: staffProcedure
    .input(
      z.object({
        emailIdOrMessageId: z.string().min(1),
        portalVisible: z.boolean(),
        applyToThread: z.boolean().optional().default(false),
      })
    )
    .mutation(async ({ ctx, input }) => {
      assertStaffEmailCommunicationAccess(ctx, "edit");
      const sa = ctx.staffAccess;
      const canManagePortalVisibility =
        sa?.isProtectedOwner ||
        sa?.hasAdminAccess ||
        sa?.primaryRole === "management" ||
        sa?.primaryRole === "advocate" ||
        checkBackendActionPermission(sa, "manage_portal_access");

      if (!canManagePortalVisibility) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Publishing correspondence to the Parent Portal requires Advocate or Management portal permissions.",
        });
      }

      return await setEmailPortalVisibility({
        emailIdOrMessageId: input.emailIdOrMessageId,
        portalVisible: input.portalVisible,
        applyToThread: input.applyToThread,
        actorUserId: ctx.user.id,
        actorName: ctx.staffAccess?.name || ctx.user.name || "Waypoint Staff",
      });
    }),
});
