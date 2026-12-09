import { z } from "zod";
import { TRPCError } from "@trpc/server";
import {
  router,
  protectedProcedure,
  staffProcedure,
  adminProcedure,
  assertClientContactOwnership,
} from "../_core/trpc";
import { checkBackendCaseAccess, type StaffAccessProfile } from "../_core/staffAccess";
import { formatAdminAiPolicyView } from "../services/aiGateway/policyStore";
import {
  applyBlueprintConcernDecisionAndSync,
  enqueueFullRecordsReviewPipeline,
  getFullReviewWorkspaceSnapshot,
  getOrInitializeActiveReviewCycle,
  getPublishedParentSafeBlueprintSummary,
  listRecentRreNotifications,
  matchQuestionBankCandidates,
  persistVerifiedStudentProfileToCrm,
  prepareSingleStation,
  processRreCloudQueueTick,
  QUESTION_BANK_AREAS,
  runBlueprintCallSafetyNetScan,
  runStation09DispatchTerminal,
} from "../services/rrePipeline";
import * as db from "../db";
import {
  findAuthorizedStudentVaultFile,
  listStudentReviewDocuments,
  loadAndIndexStudentReviewDocument,
  prepareStudentRecordsReviewBundle,
  runEvaluationsToIepComparison,
  runFirstMateRecordsReview,
  searchIndexedDocument,
  updateVaultRecordMetadata,
  verifySourceReferenceAgainstIndex,
  resolveRecordGroup,
  type IndexedDocumentResult,
  type VaultFileRecordLike,
} from "../services/recordsReviewBundle";
import { classifyDocument } from "../services/documentClassifier";
import { listEmailsAndThreads } from "../services/gmailCommunicationHub";

function assertAdvocateOrStaff(
  ctx: { user?: { role?: string | null } | null; staffAccess?: StaffAccessProfile | null },
  minFilesLevel: "view" | "edit" = "view"
) {
  const access = ctx.staffAccess;
  if (!ctx.user || ctx.user.role === "client" || !access || !access.isStaff || access.accountStatus !== "active") {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Records Review Engine is restricted to active Waypoint advocates and authorized staff.",
    });
  }
  const filesLevel = checkBackendCaseAccess(access, "files");
  const allowed =
    minFilesLevel === "edit"
      ? filesLevel === "edit" || filesLevel === "manage"
      : filesLevel === "view" || filesLevel === "edit" || filesLevel === "manage";
  if (!allowed) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message:
        minFilesLevel === "edit"
          ? "Your staff role requires case document edit permission to modify Records Review data."
          : "Your staff role does not have case document access ('files' permission is 'none').",
    });
  }
}

async function resolveStudentRecord(studentContactId: number) {
  let resolvedId = studentContactId;
  let contact = await db.getContactById(studentContactId);

  if (
    contact &&
    (contact.jobTitle === "Parent" ||
      (!contact.gradeLevel && (contact.parentContactId ?? null) === null))
  ) {
    try {
      const children = await db.getStudentsByParentContactId(studentContactId);
      if (Array.isArray(children) && children.length > 0 && children[0]) {
        contact = children[0];
        resolvedId = children[0].id;
      }
    } catch {}
  }

  const fullName = contact
    ? `${contact.firstName || ""} ${contact.lastName || ""}`.trim() || `Student #${resolvedId}`
    : `Student #${resolvedId}`;

  return {
    resolvedId,
    student: {
      id: resolvedId,
      firstName: contact?.firstName ?? null,
      lastName: contact?.lastName ?? null,
      fullName,
      caseId: contact?.caseId ?? null,
      dateOfBirth: contact?.dateOfBirth ?? null,
      gradeLevel: contact?.gradeLevel ?? null,
      schoolName: contact?.schoolName ?? null,
      countyDistrict: contact?.countyDistrict ?? null,
      iepEligibility: contact?.iepEligibility ?? null,
      diagnosis: contact?.diagnosis ?? null,
      medicalDiagnoses: contact?.medicalDiagnoses ?? null,
      challenges: contact?.challenges ?? null,
      previousSchool: contact?.previousSchool ?? null,
      goingToSchool: contact?.goingToSchool ?? null,
      planType: contact?.planType ?? null,
      parentContactId: contact?.parentContactId ?? null,
      notes: contact?.notes ?? null,
      email: contact?.email ?? null,
    },
  };
}

function getActorInfo(ctx: { user?: { id?: number | null; name?: string | null; email?: string | null } | null }) {
  return {
    userId: ctx.user?.id ?? null,
    userName: ctx.user?.name?.trim() || ctx.user?.email?.trim() || "Advocate",
  };
}

export const recordsReviewEngineRouter = router({
  /** Gets or initializes a persistent student-specific Records Review Engine session. */
  getOrCreate: staffProcedure
    .input(
      z.object({
        studentContactId: z.number(),
        taskId: z.number().optional(),
        taskKind: z.enum(["general", "project"]).optional(),
      })
    )
    .query(async ({ ctx, input }) => {
      assertAdvocateOrStaff(ctx);
      const actor = getActorInfo(ctx);
      const { resolvedId, student } = await resolveStudentRecord(input.studentContactId);
      const session = await db.getOrCreateRecordsReviewSession({
        studentContactId: resolvedId,
        actorUserId: actor.userId,
        actorName: actor.userName,
        linkedTaskId: input.taskId ?? null,
        linkedTaskKind: input.taskKind ?? null,
      });
      return { session, student };
    }),

  /** Lightweight read-only session lookup for PG-030-MORE status display without side effects. */
  getSummaryByStudent: staffProcedure
    .input(z.object({ studentContactId: z.number() }))
    .query(async ({ ctx, input }) => {
      assertAdvocateOrStaff(ctx);
      const { resolvedId } = await resolveStudentRecord(input.studentContactId);
      const session = await db.getRecordsReviewSessionByStudentId(resolvedId);
      return { session };
    }),

  /** Lists active/saved Records Review Engine sessions across all students for advocate pickup. */
  listActive: staffProcedure.query(async ({ ctx }) => {
    assertAdvocateOrStaff(ctx);
    const sessions = await db.listRecordsReviewSessions();
    const contacts = await db.getContactsByOwner().catch(() => []);
    const byId = new Map<number, (typeof contacts)[number]>();
    for (const c of contacts) {
      byId.set(c.id, c);
    }

    return {
      sessions: sessions.map((s) => {
        const c = byId.get(s.studentContactId);
        const studentName = c
          ? `${c.firstName || ""} ${c.lastName || ""}`.trim() || `Student #${s.studentContactId}`
          : `Student #${s.studentContactId}`;
        return {
          ...s,
          studentName,
          caseId: c?.caseId ?? null,
        };
      }),
    };
  }),

  /** Saves progress/step state for a student review so the same or another advocate can resume later. */
  saveProgress: staffProcedure
    .input(
      z.object({
        studentContactId: z.number(),
        currentStep: z.number().int().min(1).max(10).optional(),
        status: z.enum(["not_started", "in_progress", "completed"]).optional(),
        taskId: z.number().optional(),
        taskKind: z.enum(["general", "project"]).optional(),
        handoffNotes: z.string().max(2000).nullable().optional(),
        stepDataPatch: z.record(z.string(), z.unknown()).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      assertAdvocateOrStaff(ctx, "edit");
      const actor = getActorInfo(ctx);
      const { resolvedId } = await resolveStudentRecord(input.studentContactId);
      const session = await db.saveRecordsReviewSessionProgress({
        studentContactId: resolvedId,
        actorUserId: actor.userId,
        actorName: actor.userName,
        currentStep: input.currentStep,
        status: input.status,
        linkedTaskId: input.taskId ?? null,
        linkedTaskKind: input.taskKind ?? null,
        handoffNotes: input.handoffNotes,
        stepDataPatch: input.stepDataPatch,
      });
      return { session };
    }),

  /** Fetches real synced emails, discovery calls, and call logs for PG-056-S03 Parent Concerns Source Viewer. */
  getParentConcernSources: staffProcedure
    .input(z.object({ studentContactId: z.number() }))
    .query(async ({ ctx, input }) => {
      assertAdvocateOrStaff(ctx);
      const { resolvedId, student } = await resolveStudentRecord(input.studentContactId);

      let parentContact: Awaited<ReturnType<typeof db.getContactById>> | null = null;
      if (student.parentContactId) {
        try {
          parentContact = await db.getContactById(student.parentContactId);
        } catch {
          parentContact = null;
        }
      }

      // 1) Synced Gmail / Communication Hub emails linked to this student or parent
      const emails: Array<{
        id: string;
        from: string;
        date: string;
        subject: string;
        bodyText: string;
        snippet: string;
      }> = [];
      try {
        const res = await listEmailsAndThreads({
          folder: "all",
          studentContactId: resolvedId,
          parentContactId: student.parentContactId ?? undefined,
          limit: 15,
        });
        for (const em of res.emails ?? []) {
          emails.push({
            id: em.id,
            from: em.fromName ? `${em.fromName} <${em.fromEmail}>` : em.fromEmail,
            date: em.timestamp || "",
            subject: em.subject || "Parent Correspondence",
            bodyText: em.bodyText || em.snippet || "",
            snippet: em.snippet || "",
          });
        }
      } catch {}

      // 2) Real Discovery Calls + Phone Call Logs
      const calls: Array<{
        id: string;
        kind: "discovery_call" | "phone_call";
        title: string;
        date: string;
        participants: string;
        bodyText: string;
      }> = [];

      try {
        const discCalls = await db.listDiscoveryCalls({
          studentContactId: resolvedId,
          contactId: student.parentContactId ?? undefined,
        });
        for (const dc of discCalls ?? []) {
          const sections: string[] = [];
          if (dc.theirStoryNotes) sections.push(`Parent Story:\n${dc.theirStoryNotes}`);
          if (dc.callScriptNotes) sections.push(`Call Notes:\n${dc.callScriptNotes}`);
          if (dc.questionNotes) {
            try {
              const parsed =
                typeof dc.questionNotes === "string"
                  ? JSON.parse(dc.questionNotes)
                  : dc.questionNotes;
              if (parsed && typeof parsed === "object") {
                const lines = Object.values(parsed)
                  .map((v) => String(v || "").trim())
                  .filter(Boolean);
                if (lines.length > 0) sections.push(`Discovery Questions:\n${lines.join("\n")}`);
              }
            } catch {
              sections.push(`Discovery Notes:\n${String(dc.questionNotes)}`);
            }
          }
          if (dc.additionalNotes) sections.push(`Additional Notes:\n${dc.additionalNotes}`);
          if (dc.privateNotes) sections.push(`Advocate Notes:\n${dc.privateNotes}`);

          calls.push({
            id: `disc-${dc.id}`,
            kind: "discovery_call",
            title: `Discovery Call (${dc.status || "Completed"})`,
            date: dc.completedAt
              ? String(dc.completedAt)
              : dc.scheduledAt
              ? String(dc.scheduledAt)
              : dc.createdAt
              ? String(dc.createdAt)
              : "",
            participants: parentContact
              ? `${parentContact.firstName || ""} ${parentContact.lastName || ""}`.trim() || "Parent"
              : "Parent / Guardian",
            bodyText:
              sections.join("\n\n").trim() ||
              "Discovery call logged for this student without written notes yet.",
          });
        }
      } catch {}

      try {
        const logs = await db.listStudentCallLogsForReview(resolvedId, student.parentContactId);
        for (const lg of logs) {
          const body =
            lg.summary ||
            lg.transcript ||
            lg.voicemailTranscript ||
            lg.smsBody ||
            "Phone call recorded on file.";
          calls.push({
            id: `call-${lg.id}`,
            kind: "phone_call",
            title: lg.direction === "outbound" ? "Outbound Parent Call" : "Inbound Parent Call",
            date: lg.createdAt || "",
            participants: lg.fromNumber || lg.toNumber || "Parent Phone",
            bodyText: body,
          });
        }
      } catch {}

      const parentName = parentContact
        ? `${parentContact.firstName || ""} ${parentContact.lastName || ""}`.trim() || null
        : null;

      return {
        studentContactId: resolvedId,
        parentName,
        parentEmail: parentContact?.email ?? student.email ?? null,
        crmChallenges: student.challenges ?? null,
        crmNotes: student.notes ?? null,
        emails,
        calls,
      };
    }),

  /** Lists classified student vault documents available for Records Review Engine. */
  listDocuments: staffProcedure
    .input(z.object({ studentContactId: z.number() }))
    .query(async ({ ctx, input }) => {
      assertAdvocateOrStaff(ctx);
      const { resolvedId } = await resolveStudentRecord(input.studentContactId);
      const records = await listStudentReviewDocuments(resolvedId);
      return {
        studentContactId: resolvedId,
        documents: records.map((r) => {
          const fileName = String(r.fileName || "Document");
          const classified = classifyDocument(fileName);
          return {
            fileId: Number(r.id),
            fileName,
            recordGroup: resolveRecordGroup(r),
            documentType: String(r.documentType || classified.documentType),
            category: r.category ?? null,
            documentDate: r.documentDate ?? classified.extractedDate ?? null,
            uploadedAt: r.uploadedAt ? String(r.uploadedAt) : null,
            isCurrentPlan: r.isCurrentPlan === 1 || r.isCurrentPlan === true,
          };
        }),
      };
    }),

  /** Prepares the complete document inventory + indexed/OCR bundle for a student. */
  prepareBundle: staffProcedure
    .input(
      z.object({
        studentContactId: z.number(),
        fileIds: z.array(z.number()).optional(),
        forceReindex: z.boolean().optional(),
      })
    )
    .query(async ({ ctx, input }) => {
      assertAdvocateOrStaff(ctx);
      const { resolvedId } = await resolveStudentRecord(input.studentContactId);
      return prepareStudentRecordsReviewBundle({
        ctx,
        studentContactId: resolvedId,
        fileIds: input.fileIds,
        forceReindex: input.forceReindex,
      });
    }),

  /** Loads, resolves binary (disk/D1/R2), and OCR-indexes a single student vault document. */
  getDocument: staffProcedure
    .input(
      z.object({
        studentContactId: z.number(),
        fileId: z.number(),
        workspaceId: z.number().optional(),
        forceReindex: z.boolean().optional(),
        includePdfBase64: z.boolean().optional(),
      })
    )
    .query(async ({ ctx, input }) => {
      assertAdvocateOrStaff(ctx);
      const { resolvedId } = await resolveStudentRecord(input.studentContactId);
      return loadAndIndexStudentReviewDocument({
        ctx,
        studentContactId: resolvedId,
        fileId: input.fileId,
        workspaceId: input.workspaceId ?? null,
        forceReindex: input.forceReindex,
        includePdfBase64: input.includePdfBase64,
      });
    }),

  /** Searches across all indexed/OCR pages of a student vault PDF. */
  searchDocument: staffProcedure
    .input(
      z.object({
        studentContactId: z.number(),
        fileId: z.number(),
        query: z.string(),
      })
    )
    .query(async ({ ctx, input }) => {
      assertAdvocateOrStaff(ctx);
      const { resolvedId } = await resolveStudentRecord(input.studentContactId);
      const loaded = await loadAndIndexStudentReviewDocument({
        ctx,
        studentContactId: resolvedId,
        fileId: input.fileId,
        includePdfBase64: false,
      });
      if (!loaded.index) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: loaded.message || `Document "${loaded.fileName}" is unavailable for search.`,
        });
      }
      return searchIndexedDocument(loaded.index, input.query);
    }),

  /** Verifies a quoted excerpt or citation against an indexed/OCR PDF page. */
  verifyCitation: staffProcedure
    .input(
      z.object({
        studentContactId: z.number(),
        fileId: z.number(),
        pdfPageNumber: z.number().nullable().optional(),
        excerpt: z.string().nullable().optional(),
      })
    )
    .query(async ({ ctx, input }) => {
      assertAdvocateOrStaff(ctx);
      const { resolvedId } = await resolveStudentRecord(input.studentContactId);
      const loaded = await loadAndIndexStudentReviewDocument({
        ctx,
        studentContactId: resolvedId,
        fileId: input.fileId,
        includePdfBase64: false,
      });
      if (!loaded.index) {
        return {
          documentId: loaded.fileId,
          fileName: loaded.fileName,
          contentFingerprint: "",
          pdfPageNumber: input.pdfPageNumber ?? null,
          printedPageLabel: null,
          excerpt: input.excerpt ?? null,
          boundingBoxes: [],
          verificationStatus: "unverified" as const,
          verificationReason: loaded.message || "Source needs verification — document binary unavailable",
        };
      }
      return verifySourceReferenceAgainstIndex(loaded.index, {
        pdfPageNumber: input.pdfPageNumber,
        excerpt: input.excerpt,
      });
    }),

  /** Updates record group categorization or documented date for a student vault document. */
  updateDocumentMetadata: staffProcedure
    .input(
      z.object({
        studentContactId: z.number(),
        fileId: z.number(),
        recordGroup: z.enum([
          "current_iep",
          "school_evaluation",
          "outside_evaluation",
          "historical_iep",
        ]),
        documentDate: z.string().nullable().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      assertAdvocateOrStaff(ctx, "edit");
      const { resolvedId } = await resolveStudentRecord(input.studentContactId);
      await findAuthorizedStudentVaultFile(ctx, resolvedId, input.fileId);
      return updateVaultRecordMetadata({
        studentContactId: resolvedId,
        fileId: input.fileId,
        recordGroup: input.recordGroup,
        documentDate: input.documentDate,
      });
    }),

  /** Compares selected evaluations against the designated Current IEP using full resolved/OCR indexes. */
  compareEvaluationsWithIep: staffProcedure
    .input(
      z.object({
        studentContactId: z.number(),
        currentIepFileId: z.number(),
        evaluationFileIds: z.array(z.number()),
        sectionFilter: z.string().optional(),
      })
    )
    .query(async ({ ctx, input }) => {
      assertAdvocateOrStaff(ctx);
      const { resolvedId, student } = await resolveStudentRecord(input.studentContactId);
      const currentIep = await loadAndIndexStudentReviewDocument({
        ctx,
        studentContactId: resolvedId,
        fileId: input.currentIepFileId,
        includePdfBase64: false,
      });
      const evals: Array<{
        fileRecord: VaultFileRecordLike;
        index: IndexedDocumentResult | null;
        status: "ready" | "unavailable" | "unsupported";
      }> = [];
      for (const evalId of input.evaluationFileIds) {
        if (evalId === input.currentIepFileId) continue;
        const loaded = await loadAndIndexStudentReviewDocument({
          ctx,
          studentContactId: resolvedId,
          fileId: evalId,
          includePdfBase64: false,
        });
        evals.push({
          fileRecord: loaded.fileRecord,
          index: loaded.index,
          status: loaded.status,
        });
      }
      return runEvaluationsToIepComparison({
        studentName: student.fullName,
        currentIepFile: currentIep.fileRecord,
        currentIepIndex: currentIep.index,
        currentIepStatus: currentIep.status,
        evaluations: evals,
        sectionFilter: input.sectionFilter,
      });
    }),

  /** Runs contextual AI Review grounded in the student's selected records (with live R2 + OCR support). */
  runAiReview: staffProcedure
    .input(
      z.object({
        studentContactId: z.number(),
        action: z.enum([
          "explain_passage",
          "compare_eval_with_iep",
          "find_recommendations",
          "turn_into_question",
          "custom_question",
        ]),
        selectedFileIds: z.array(z.number()),
        activeFileId: z.number().nullable().optional(),
        activePageNumber: z.number().nullable().optional(),
        selectedPassageText: z.string().nullable().optional(),
        customPrompt: z.string().nullable().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      assertAdvocateOrStaff(ctx, "edit");
      const { resolvedId, student } = await resolveStudentRecord(input.studentContactId);
      const uniqueIds = Array.from(
        new Set(
          [
            ...input.selectedFileIds,
            ...(input.activeFileId ? [input.activeFileId] : []),
          ].filter((id) => id > 0)
        )
      );
      const loadedRecords: Array<{
        fileRecord: VaultFileRecordLike;
        index: IndexedDocumentResult | null;
        status: "ready" | "unavailable" | "unsupported";
      }> = [];
      for (const fid of uniqueIds) {
        const loaded = await loadAndIndexStudentReviewDocument({
          ctx,
          studentContactId: resolvedId,
          fileId: fid,
          includePdfBase64: false,
        });
        loadedRecords.push({
          fileRecord: loaded.fileRecord,
          index: loaded.index,
          status: loaded.status,
        });
      }
      return runFirstMateRecordsReview({
        studentName: student.fullName,
        action: input.action,
        records: loadedRecords,
        activeFileId: input.activeFileId,
        activePageNumber: input.activePageNumber,
        selectedPassageText: input.selectedPassageText,
        customPrompt: input.customPrompt,
      });
    }),

  // ─── Phase 01: Scope A/B AI Policy, Multi-Cycle Versioned Reviews, Audit Log & Lease Queue ───

  /** Returns active Scope A (AI Inference) vs Scope B (Storage Residency) policy settings (Staff-only). */
  getAiPolicyConfig: staffProcedure.query(async ({ ctx }) => {
    assertAdvocateOrStaff(ctx, "view");
    const config = await db.getRreAiPolicyConfig();
    return formatAdminAiPolicyView(config);
  }),

  /** Updates Scope A AI inference routing and Blueprint safety-net policy (Admin-only). */
  updateAiPolicyConfig: adminProcedure
    .input(
      z.object({
        aiRoutingMode: z
          .enum(["cloud_approved", "local_only_ai", "controlled_hybrid"])
          .optional(),
        storageResidencyMode: z
          .enum(["hosted_cloud_storage", "offline_local_storage_future"])
          .optional(),
        failClosedOnLocalUnavailable: z.boolean().optional(),
        capabilityRouting: z
          .object({
            ocr: z.enum(["cloud", "local_worker"]).optional(),
            embeddings: z.enum(["cloud", "local_worker"]).optional(),
            extraction: z.enum(["cloud", "local_worker"]).optional(),
            inference: z.enum(["cloud", "local_worker"]).optional(),
            document_analysis: z.enum(["cloud", "local_worker"]).optional(),
          })
          .optional(),
        localWorkerLeaseTtlSec: z.number().int().min(30).max(600).optional(),
        localWorkerUnavailableTimeoutSec: z.number().int().min(30).max(3600).optional(),
        autoPrepareBlueprintEnabled: z.boolean().optional(),
        autoPrepareBlueprintLeadHours: z.number().int().min(1).max(336).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const updated = await db.updateRreAiPolicyConfig({
        ...input,
        updatedByUserId: ctx.user?.id ?? null,
      });
      return formatAdminAiPolicyView(updated);
    }),

  /** Lists all historical and active multi-cycle reviews for a student (Staff-only). */
  listReviewCycles: staffProcedure
    .input(z.object({ studentContactId: z.number().int().positive() }))
    .query(async ({ ctx, input }) => {
      assertAdvocateOrStaff(ctx, "view");
      const { resolvedId } = await resolveStudentRecord(input.studentContactId);
      return await db.listReviewCyclesForStudent(resolvedId);
    }),

  /** Initializes a new comprehensive or supplemental review cycle (Staff-only). */
  createReviewCycle: staffProcedure
    .input(
      z.object({
        studentContactId: z.number().int().positive(),
        parentReviewId: z.number().int().positive().nullable().optional(),
        reviewKind: z.enum(["comprehensive", "supplemental"]).optional(),
        operatingMode: z.enum(["guided", "assisted", "fully_automated"]).optional(),
        triggerSource: z
          .enum(["manual", "blueprint_safety_net", "task_launch", "automation"])
          .optional(),
        linkedTaskId: z.number().int().positive().nullable().optional(),
        linkedTaskKind: z.enum(["general", "project"]).nullable().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      assertAdvocateOrStaff(ctx, "edit");
      const actor = getActorInfo(ctx);
      const { resolvedId, student } = await resolveStudentRecord(input.studentContactId);
      return await db.createRreReviewCycle({
        studentContactId: resolvedId,
        parentContactId: student.parentContactId,
        caseId: student.caseId,
        parentReviewId: input.parentReviewId ?? null,
        reviewKind: input.reviewKind,
        operatingMode: input.operatingMode ?? "guided",
        triggerSource: input.triggerSource ?? "manual",
        linkedTaskId: input.linkedTaskId ?? null,
        linkedTaskKind: input.linkedTaskKind ?? null,
        actorType: "human_advocate",
        actorUserId: actor.userId,
        actorEmployeeId: ctx.staffAccess?.employeeId ?? null,
        actorName: actor.userName,
      });
    }),

  /** Creates a supplemental review cycle preserving provenance from a prior review (Staff-only). */
  createSupplementalCycle: staffProcedure
    .input(
      z.object({
        studentContactId: z.number().int().positive(),
        parentReviewId: z.number().int().positive(),
        operatingMode: z.enum(["guided", "assisted", "fully_automated"]).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      assertAdvocateOrStaff(ctx, "edit");
      const actor = getActorInfo(ctx);
      const { resolvedId, student } = await resolveStudentRecord(input.studentContactId);
      return await db.createRreReviewCycle({
        studentContactId: resolvedId,
        parentContactId: student.parentContactId,
        caseId: student.caseId,
        parentReviewId: input.parentReviewId,
        reviewKind: "supplemental",
        operatingMode: input.operatingMode ?? "assisted",
        triggerSource: "manual",
        actorType: "human_advocate",
        actorUserId: actor.userId,
        actorEmployeeId: ctx.staffAccess?.employeeId ?? null,
        actorName: actor.userName,
      });
    }),

  /** Returns the append-only immutable audit trail for a review cycle (Staff-only). */
  getAuditLog: staffProcedure
    .input(z.object({ reviewId: z.number().int().positive() }))
    .query(async ({ ctx, input }) => {
      assertAdvocateOrStaff(ctx, "view");
      return await db.listRreAuditLog(input.reviewId);
    }),

  /** Lists durable preparation jobs and step lease statuses for a review cycle (Staff-only). */
  listJobsForReview: staffProcedure
    .input(z.object({ reviewId: z.number().int().positive() }))
    .query(async ({ ctx, input }) => {
      assertAdvocateOrStaff(ctx, "view");
      return await db.listRreJobsForReview(input.reviewId);
    }),

  /** Idempotently enqueues a durable multi-step RRE preparation job (Staff-only). */
  enqueuePreparationJob: staffProcedure
    .input(
      z.object({
        reviewId: z.number().int().positive(),
        studentContactId: z.number().int().positive(),
        operatingMode: z.enum(["guided", "assisted", "fully_automated"]),
        triggerSource: z
          .enum(["manual", "blueprint_safety_net", "task_launch", "automation"])
          .default("manual"),
        idempotencyKey: z.string().min(4).max(200),
        steps: z
          .array(
            z.object({
              stageNumber: z.number().int().min(1).max(9),
              stepOrder: z.number().int().min(0),
              stepKey: z.string().min(1).max(120),
              capability: z.enum([
                "intake",
                "ocr",
                "extract",
                "infer",
                "embed",
                "compile",
                "dispatch_draft",
              ]),
              payload: z.record(z.string(), z.unknown()).optional(),
              maxAttempts: z.number().int().min(1).max(5).optional(),
            })
          )
          .min(1),
      })
    )
    .mutation(async ({ ctx, input }) => {
      assertAdvocateOrStaff(ctx, "edit");
      const { resolvedId } = await resolveStudentRecord(input.studentContactId);
      return await db.enqueueRreJob({
        reviewId: input.reviewId,
        studentContactId: resolvedId,
        operatingMode: input.operatingMode,
        triggerSource: input.triggerSource,
        requestedByUserId: ctx.user?.id ?? null,
        idempotencyKey: input.idempotencyKey,
        steps: input.steps,
      });
    }),

  /** Station 08 Human-Only Approval Gate (Staff-only, authenticated human actor strictly required). */
  approveReviewCycle: staffProcedure
    .input(
      z.object({
        reviewId: z.number().int().positive(),
        expectedVersion: z.number().int().positive(),
        checklistConfirmedCount: z.number().int().min(0),
        checklistRequiredCount: z.number().int().min(1),
        allowDocumentedLimitations: z.boolean().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      assertAdvocateOrStaff(ctx, "edit");
      const actor = getActorInfo(ctx);
      if (!actor.userId) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Authenticated human user ID is required to approve a Records Review.",
        });
      }
      return await db.recordHumanReviewApproval({
        reviewId: input.reviewId,
        expectedVersion: input.expectedVersion,
        actorType: "human_advocate",
        actorUserId: actor.userId,
        actorEmployeeId: ctx.staffAccess?.employeeId ?? null,
        actorName: actor.userName,
        checklistConfirmedCount: input.checklistConfirmedCount,
        checklistRequiredCount: input.checklistRequiredCount,
        allowDocumentedLimitations: input.allowDocumentedLimitations,
      });
    }),

  /** Station 09 Finalize & Lock Read-Only (Staff-only, requires prior Station 08 human approval). */
  finalizeReviewCycle: staffProcedure
    .input(
      z.object({
        reviewId: z.number().int().positive(),
        expectedVersion: z.number().int().positive(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      assertAdvocateOrStaff(ctx, "edit");
      const actor = getActorInfo(ctx);
      if (!actor.userId) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Authenticated human user ID is required to finalize a Records Review.",
        });
      }
      return await db.finalizeAndLockRreReview({
        reviewId: input.reviewId,
        expectedVersion: input.expectedVersion,
        actorType: "human_advocate",
        actorUserId: actor.userId,
        actorEmployeeId: ctx.staffAccess?.employeeId ?? null,
        actorName: actor.userName,
      });
    }),

  // ─── Phases 02–04: Interconnected 9-Station Pipeline, Living Concerns, Full Automation & Parent Isolation ───

  /** Gets or initializes the active v2 multi-cycle review + full live stage artifacts, jobs, exceptions & notifications (Staff-only). */
  getWorkspaceState: staffProcedure
    .input(
      z.object({
        studentContactId: z.number().int().positive(),
        reviewId: z.number().int().positive().optional(),
      })
    )
    .query(async ({ ctx, input }) => {
      assertAdvocateOrStaff(ctx, "view");
      const actor = getActorInfo(ctx);
      const { resolvedId } = await resolveStudentRecord(input.studentContactId);
      const review = input.reviewId
        ? await db.getRreReviewById(input.reviewId)
        : await getOrInitializeActiveReviewCycle({
            studentContactId: resolvedId,
            operatingMode: "guided",
            triggerSource: "manual",
            actorType: "human_advocate",
            actorUserId: actor.userId,
            actorName: actor.userName,
          });
      if (!review) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Review cycle not found." });
      }
      const [snapshot, cycles, concerns, concernThreads, policyConfig] = await Promise.all([
        getFullReviewWorkspaceSnapshot(review.id),
        db.listReviewCyclesForStudent(resolvedId),
        db.listParentConcernsForStudent(resolvedId),
        db.listConcernThreadsForStudent(resolvedId),
        db.getRreAiPolicyConfig(),
      ]);
      return {
        ...snapshot,
        cycles,
        livingConcerns: concerns,
        concernThreads,
        aiPolicy: formatAdminAiPolicyView(policyConfig),
        notifications: listRecentRreNotifications(resolvedId),
      };
    }),

  /** Sets the Master Automation Key operating position (`guided` | `assisted` | `fully_automated`) on the active review (Staff-only). */
  setOperatingMode: staffProcedure
    .input(
      z.object({
        reviewId: z.number().int().positive(),
        expectedVersion: z.number().int().positive(),
        operatingMode: z.enum(["guided", "assisted", "fully_automated"]),
      })
    )
    .mutation(async ({ ctx, input }) => {
      assertAdvocateOrStaff(ctx, "edit");
      const actor = getActorInfo(ctx);
      return await db.updateRreReviewWithOptimisticLock({
        reviewId: input.reviewId,
        expectedVersion: input.expectedVersion,
        actorType: "human_advocate",
        actorUserId: actor.userId,
        actorEmployeeId: ctx.staffAccess?.employeeId ?? null,
        actorName: actor.userName,
        patch: { operatingMode: input.operatingMode },
        auditSummary: `Switched Master Automation Key to ${input.operatingMode.toUpperCase()}`,
      });
    }),

  /**
   * Primary "Run Full Review" action (Staff-only).
   * Enqueues the complete 9-stage durable pipeline & immediately kicks off cloud steps
   * (while strictly queuing local steps for the authenticated outbound pull-worker in local_only_ai mode).
   */
  runFullReview: staffProcedure
    .input(
      z.object({
        studentContactId: z.number().int().positive(),
        reviewId: z.number().int().positive().optional(),
        operatingMode: z.enum(["guided", "assisted", "fully_automated"]).default("fully_automated"),
        enableAiSynthesis: z.boolean().optional(),
        executeImmediately: z.boolean().default(true),
        background: z.boolean().default(true),
      })
    )
    .mutation(async ({ ctx, input }) => {
      assertAdvocateOrStaff(ctx, "edit");
      const actor = getActorInfo(ctx);
      const { resolvedId } = await resolveStudentRecord(input.studentContactId);
      const isVitest = process.env.NODE_ENV === "test" || Boolean(process.env.VITEST);
      const useAi = input.enableAiSynthesis ?? !isVitest;
      // Reuse active in-flight job idempotency key if already queued/running to prevent duplicates
      const existingCycles = await db.listReviewCyclesForStudent(resolvedId);
      const targetCycle =
        (input.reviewId ? await db.getRreReviewById(input.reviewId) : existingCycles[0]) ?? null;
      let runKey = `rre-manual-${resolvedId}-${targetCycle?.id ?? "active"}-${Date.now()}`;
      if (targetCycle) {
        const jobs = await db.listRreJobsForReview(targetCycle.id);
        const activeJob = jobs.find(
          (j) => j.job.status === "queued" || j.job.status === "running"
        );
        if (activeJob) {
          runKey = activeJob.job.idempotencyKey;
        }
      }

      const enqueued = await enqueueFullRecordsReviewPipeline({
        studentContactId: resolvedId,
        reviewId: input.reviewId,
        operatingMode: input.operatingMode,
        triggerSource: "manual",
        actorType: "human_advocate",
        actorUserId: actor.userId,
        actorName: actor.userName,
        idempotencyKey: runKey,
        enableAiSynthesis: useAi,
      });

      let tickResult = { processedSteps: 0, timedOutLocalSteps: 0 };
      if (input.executeImmediately) {
        if (input.background && !isVitest) {
          // Run Stage 01 immediately for instant intake feedback, then continue Stages 02-09
          // asynchronously in the background so leaving the page or closing the browser never halts the run!
          tickResult = await processRreCloudQueueTick({
            workerId: `rre-stage1-${enqueued.job.id}`,
            maxSteps: 1,
            enableAiSynthesis: useAi,
          });
          const bgTask = processRreCloudQueueTick({
            workerId: `rre-bg-${enqueued.job.id}`,
            maxSteps: 10,
            enableAiSynthesis: useAi,
          }).catch((err) => {
            console.error("[RRE Background Pipeline Error]", err);
          });
          const cfWaitUntil = (globalThis as any).__CF_WAIT_UNTIL__;
          if (typeof cfWaitUntil === "function") {
            cfWaitUntil(bgTask);
          }
        } else {
          tickResult = await processRreCloudQueueTick({
            workerId: `rre-immediate-${enqueued.job.id}`,
            maxSteps: 10,
            enableAiSynthesis: useAi,
          });
        }
      }

      const snapshot = await getFullReviewWorkspaceSnapshot(enqueued.review.id);
      return {
        ...enqueued,
        ...tickResult,
        snapshot,
      };
    }),

  /** Prepares a single station (`1..9`) using the shared pipeline engine (powers Guided & Assisted modes, Staff-only). */
  prepareStation: staffProcedure
    .input(
      z.object({
        studentContactId: z.number().int().positive(),
        reviewId: z.number().int().positive().optional(),
        stageNumber: z.number().int().min(1).max(9),
        operatingMode: z.enum(["guided", "assisted", "fully_automated"]).default("guided"),
        enableAiSynthesis: z.boolean().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      assertAdvocateOrStaff(ctx, "edit");
      const actor = getActorInfo(ctx);
      const { resolvedId } = await resolveStudentRecord(input.studentContactId);
      const isVitest = process.env.NODE_ENV === "test" || Boolean(process.env.VITEST);
      const useAi = input.enableAiSynthesis ?? !isVitest;
      const review = input.reviewId
        ? await db.getRreReviewById(input.reviewId)
        : await getOrInitializeActiveReviewCycle({
            studentContactId: resolvedId,
            operatingMode: input.operatingMode,
            triggerSource: "manual",
            actorType: "human_advocate",
            actorUserId: actor.userId,
            actorName: actor.userName,
          });
      if (!review) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Review cycle not found." });
      }
      return await prepareSingleStation({
        reviewId: review.id,
        studentContactId: resolvedId,
        stageNumber: input.stageNumber,
        operatingMode: input.operatingMode,
        actorUserId: actor.userId,
        actorName: actor.userName,
        enableAiSynthesis: useAi,
      });
    }),

  /** Persists human-verified Student Intelligence fields (Station 02) back to the CRM contact record (Staff-only). */
  persistVerifiedStudentProfile: staffProcedure
    .input(
      z.object({
        studentContactId: z.number().int().positive(),
        reviewId: z.number().int().positive().optional(),
        values: z.object({
          identity: z.record(z.string(), z.string()).optional(),
          eligibility: z.record(z.string(), z.string()).optional(),
          diagnoses: z.record(z.string(), z.string()).optional(),
          history: z.record(z.string(), z.string()).optional(),
          needs: z.record(z.string(), z.string()).optional(),
        }),
      })
    )
    .mutation(async ({ ctx, input }) => {
      assertAdvocateOrStaff(ctx, "edit");
      const actor = getActorInfo(ctx);
      const { resolvedId } = await resolveStudentRecord(input.studentContactId);
      return await persistVerifiedStudentProfileToCrm({
        studentContactId: resolvedId,
        reviewId: input.reviewId,
        actorUserId: actor.userId ?? 0,
        actorName: actor.userName,
        values: input.values,
      });
    }),

  // ─── Living Parent Concerns Registry Procedures (Staff-only) ───

  listLivingConcerns: staffProcedure
    .input(z.object({ studentContactId: z.number().int().positive() }))
    .query(async ({ ctx, input }) => {
      assertAdvocateOrStaff(ctx, "view");
      const { resolvedId } = await resolveStudentRecord(input.studentContactId);
      return await db.listParentConcernsForStudent(resolvedId);
    }),

  aggregateLivingConcerns: staffProcedure
    .input(z.object({ studentContactId: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      assertAdvocateOrStaff(ctx, "edit");
      const { resolvedId } = await resolveStudentRecord(input.studentContactId);
      return await db.aggregateParentConcernsFromCrmSources(resolvedId);
    }),

  upsertLivingConcern: staffProcedure
    .input(
      z.object({
        studentContactId: z.number().int().positive(),
        title: z.string().min(2).max(200),
        subtitle: z.string().max(1000).optional(),
        priority: z.enum(["High", "Medium", "Low"]).optional(),
        status: z
          .enum(["active", "in_progress", "awaiting_implementation", "resolved", "archived"])
          .optional(),
        advocateNotes: z.string().max(4000).optional(),
        sourceLabel: z.string().max(200).optional(),
        speaker: z.string().max(120).optional(),
        attributionKind: z
          .enum(["direct_quote", "parent_written", "transcript_excerpt", "advocate_summary"])
          .optional(),
        sourceKind: z
          .enum([
            "discovery_call",
            "email",
            "phone_call",
            "advocate_note",
            "transcript",
            "previous_meeting",
            "intake_form",
            "evaluation_report",
            "iep_document",
            "manual",
          ])
          .optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      assertAdvocateOrStaff(ctx, "edit");
      const actor = getActorInfo(ctx);
      const { resolvedId, student } = await resolveStudentRecord(input.studentContactId);
      const res = await db.upsertOrDeduplicateParentConcern({
        studentContactId: resolvedId,
        parentContactId: student.parentContactId,
        title: input.title,
        subtitle: input.subtitle,
        priority: input.priority,
        status: input.status,
        advocateNotes: input.advocateNotes,
        actorType: "human_advocate",
        actorUserId: actor.userId,
        source: {
          sourceKind: input.sourceKind || "manual",
          sourceRefId: `manual-${Date.now()}`,
          sourceLabel: input.sourceLabel || `Advocate Entry (${actor.userName})`,
          sourceDate: new Date().toISOString(),
          excerpt: input.subtitle || input.title,
        },
      });
      const thread = await db.ensureConcernThreadForLivingConcern({
        concern: res.concern,
        caseId: student.caseId,
        studentFirstName: student.firstName || student.fullName.split(/\s+/)[0] || "the student",
        speaker: input.speaker,
        attributionKind: input.attributionKind,
      });
      return { ...res, thread };
    }),

  updateLivingConcern: staffProcedure
    .input(
      z.object({
        studentContactId: z.number().int().positive(),
        concernId: z.number().int().positive(),
        title: z.string().min(2).max(200).optional(),
        subtitle: z.string().max(1000).optional(),
        priority: z.enum(["High", "Medium", "Low"]).optional(),
        status: z
          .enum(["active", "in_progress", "awaiting_implementation", "resolved", "archived"])
          .optional(),
        advocateNotes: z.string().max(4000).optional(),
        verified: z.boolean().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      assertAdvocateOrStaff(ctx, "edit");
      const actor = getActorInfo(ctx);
      const { resolvedId } = await resolveStudentRecord(input.studentContactId);
      return await db.updateParentConcern({
        concernId: input.concernId,
        studentContactId: resolvedId,
        actorType: "human_advocate",
        actorUserId: actor.userId,
        patch: {
          title: input.title,
          subtitle: input.subtitle,
          priority: input.priority,
          status: input.status,
          advocateNotes: input.advocateNotes,
          verified: input.verified,
        },
      });
    }),

  combineLivingConcerns: staffProcedure
    .input(
      z.object({
        studentContactId: z.number().int().positive(),
        primaryConcernId: z.number().int().positive(),
        duplicateConcernIds: z.array(z.number().int().positive()).min(1),
      })
    )
    .mutation(async ({ ctx, input }) => {
      assertAdvocateOrStaff(ctx, "edit");
      const actor = getActorInfo(ctx);
      const { resolvedId } = await resolveStudentRecord(input.studentContactId);
      return await db.combineParentConcerns({
        studentContactId: resolvedId,
        primaryConcernId: input.primaryConcernId,
        duplicateConcernIds: input.duplicateConcernIds,
        actorUserId: actor.userId ?? 0,
      });
    }),

  // ─── End-to-End 4-Part Concern Tracking, Question Bank & Blueprint Decision Procedures ───

  /** Lists all hydrated 4-part concern threads (original words, Crofty proposal, evidence status, parent decision & revisions) strictly for one student. */
  listConcernThreads: staffProcedure
    .input(z.object({ studentContactId: z.number().int().positive() }))
    .query(async ({ ctx, input }) => {
      assertAdvocateOrStaff(ctx, "view");
      const { resolvedId, student } = await resolveStudentRecord(input.studentContactId);
      const hydrated = await db.listHydratedConcernsWithThreads({
        studentContactId: resolvedId,
        caseId: student.caseId,
        studentFirstName: student.firstName || student.fullName.split(/\s+/)[0] || "the student",
      });
      return {
        studentContactId: resolvedId,
        studentFullName: student.fullName,
        items: hydrated,
      };
    }),

  /** Searches the 270-example Waypoint Question Bank for candidate framing & advocacy questions (prompts only, never findings). */
  searchQuestionBank: staffProcedure
    .input(
      z.object({
        query: z.string().min(1).max(600),
        context: z.string().max(1000).optional(),
        limit: z.number().int().min(1).max(10).default(5),
      })
    )
    .query(async ({ ctx, input }) => {
      assertAdvocateOrStaff(ctx, "view");
      return {
        areas: QUESTION_BANK_AREAS,
        matches: matchQuestionBankCandidates(input.query, input.context || "", input.limit),
      };
    }),

  /** Station 03: Advocate edits review interpretation, multiple advocacy questions, or ambiguity flag while preserving Crofty's proposal & original parent words. */
  updateConcernAdvocateFraming: staffProcedure
    .input(
      z.object({
        studentContactId: z.number().int().positive(),
        concernId: z.number().int().positive(),
        advocateInterpretation: z.string().max(2000).optional(),
        advocacyQuestions: z
          .array(
            z.object({
              questionKey: z.string().min(1).max(80),
              questionText: z.string().min(3).max(600),
              whatEvidenceAnswersIt: z.string().max(600).default(""),
              whereToLook: z.string().max(400).default(""),
              candidateBankId: z.string().nullable().default(null),
            })
          )
          .optional(),
        whatEvidenceWouldAnswerIt: z.string().max(1000).optional(),
        whereToLook: z.array(z.string().max(240)).optional(),
        ambiguityFlag: z.boolean().optional(),
        ambiguityQuestion: z.string().max(600).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      assertAdvocateOrStaff(ctx, "edit");
      const actor = getActorInfo(ctx);
      if (!actor.userId) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Authenticated advocate user required." });
      }
      const { resolvedId } = await resolveStudentRecord(input.studentContactId);
      return await db.updateAdvocateConcernFraming({
        studentContactId: resolvedId,
        concernId: input.concernId,
        actorUserId: actor.userId,
        actorName: actor.userName,
        advocateInterpretation: input.advocateInterpretation,
        advocacyQuestions: input.advocacyQuestions,
        whatEvidenceWouldAnswerIt: input.whatEvidenceWouldAnswerIt,
        whereToLook: input.whereToLook,
        ambiguityFlag: input.ambiguityFlag,
        ambiguityQuestion: input.ambiguityQuestion,
      });
    }),

  /** Axis 2 (Human-only): Records advocate verification status on a specific concern thread (distinct from parent agreement & resolution). */
  verifyConcernAsAdvocate: staffProcedure
    .input(
      z.object({
        studentContactId: z.number().int().positive(),
        concernId: z.number().int().positive(),
        status: z.enum(["verified", "needs_revision"]),
        note: z.string().max(1000).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      assertAdvocateOrStaff(ctx, "edit");
      const actor = getActorInfo(ctx);
      if (!actor.userId) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Authenticated human advocate required." });
      }
      const { resolvedId } = await resolveStudentRecord(input.studentContactId);
      return await db.recordAdvocateVerificationOnConcern({
        studentContactId: resolvedId,
        concernId: input.concernId,
        actorType: "human_advocate",
        actorUserId: actor.userId,
        actorName: actor.userName,
        status: input.status,
        note: input.note,
      });
    }),

  /** Axis 3 (Human-only, Blueprint Call): Captures parent's correction, confirmation, priority, or decision to defer, preserving original words & syncing written request + MeetingTarget into Meeting Runner. */
  recordBlueprintConcernDecision: staffProcedure
    .input(
      z.object({
        studentContactId: z.number().int().positive(),
        concernId: z.number().int().positive(),
        decision: z.enum(["confirmed", "corrected_and_confirmed", "deferred", "declined"]),
        parentCorrectionText: z.string().max(1500).optional(),
        confirmedQuestion: z.string().max(1000).optional(),
        confirmedWrittenRequest: z.string().max(2000).optional(),
        priorityRank: z.number().int().min(1).max(50).nullable().optional(),
        note: z.string().max(1500).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      assertAdvocateOrStaff(ctx, "edit");
      const actor = getActorInfo(ctx);
      if (!actor.userId) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Authenticated human advocate required." });
      }
      const { resolvedId } = await resolveStudentRecord(input.studentContactId);
      return await applyBlueprintConcernDecisionAndSync({
        studentContactId: resolvedId,
        concernId: input.concernId,
        actorUserId: actor.userId,
        actorName: actor.userName,
        decision: input.decision,
        parentCorrectionText: input.parentCorrectionText,
        confirmedQuestion: input.confirmedQuestion,
        confirmedWrittenRequest: input.confirmedWrittenRequest,
        priorityRank: input.priorityRank,
        note: input.note,
      });
    }),

  /** Meeting Runner / Transcript suggestion: records a school-response follow-up proposal without auto-resolving. */
  suggestConcernTranscriptFollowUp: staffProcedure
    .input(
      z.object({
        studentContactId: z.number().int().positive(),
        concernId: z.number().int().positive(),
        transcriptRef: z.string().min(1).max(200),
        excerpt: z.string().min(3).max(1500),
        schoolResponseSummary: z.string().min(3).max(1500),
        suggestedStatus: z.enum(["awaiting_school_response", "implementation_pending"]).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      assertAdvocateOrStaff(ctx, "edit");
      const { resolvedId } = await resolveStudentRecord(input.studentContactId);
      return await db.suggestTranscriptFollowUpForConcern({
        studentContactId: resolvedId,
        concernId: input.concernId,
        transcriptRef: input.transcriptRef,
        excerpt: input.excerpt,
        schoolResponseSummary: input.schoolResponseSummary,
        suggestedStatus: input.suggestedStatus,
      });
    }),

  /** Axis 4 (Human-only): Records follow-through status or explicit human-confirmed concern resolution. */
  resolveConcernAsHuman: staffProcedure
    .input(
      z.object({
        studentContactId: z.number().int().positive(),
        concernId: z.number().int().positive(),
        resolutionStatus: z.enum([
          "open",
          "awaiting_school_response",
          "implementation_pending",
          "resolved",
          "archived",
        ]),
        schoolResponseSummary: z.string().max(2000).optional(),
        implementationEvidenceSummary: z.string().max(2000).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      assertAdvocateOrStaff(ctx, "edit");
      const actor = getActorInfo(ctx);
      if (!actor.userId) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Authenticated human advocate required." });
      }
      const { resolvedId } = await resolveStudentRecord(input.studentContactId);
      return await db.recordHumanConcernResolution({
        studentContactId: resolvedId,
        concernId: input.concernId,
        actorType: "human_advocate",
        actorUserId: actor.userId,
        actorName: actor.userName,
        resolutionStatus: input.resolutionStatus,
        schoolResponseSummary: input.schoolResponseSummary,
        implementationEvidenceSummary: input.implementationEvidenceSummary,
      });
    }),

  /** Station 09 Human-Approved Release & Final Dispatch (Staff-only; requires Station 08 human approval). */
  executeFinalDispatch: staffProcedure
    .input(
      z.object({
        reviewId: z.number().int().positive(),
        studentContactId: z.number().int().positive(),
        expectedVersion: z.number().int().positive(),
        releases: z.object({
          case_records: z.boolean(),
          parent_portal: z.boolean(),
          blueprint_call: z.boolean(),
          follow_up_tasks: z.boolean(),
          case_compass: z.boolean(),
        }),
      })
    )
    .mutation(async ({ ctx, input }) => {
      assertAdvocateOrStaff(ctx, "edit");
      const actor = getActorInfo(ctx);
      if (!actor.userId) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Authenticated human user ID is required to release a Records Review.",
        });
      }
      const { resolvedId } = await resolveStudentRecord(input.studentContactId);
      const snap = await getFullReviewWorkspaceSnapshot(input.reviewId);
      if (!snap || !snap.review) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Review cycle not found." });
      }
      const concerns = await db.listParentConcernsForStudent(resolvedId);
      const art1 = (snap.stageArtifacts[1] as any)?.workingData;
      const art2 = (snap.stageArtifacts[2] as any)?.workingData || {};
      const art5 = (snap.stageArtifacts[5] as any)?.workingData || { currentIepDate: "", goals: [] };
      const art6 = (snap.stageArtifacts[6] as any)?.workingData || { needs: [] };
      const art7 = (snap.stageArtifacts[7] as any)?.workingData || { findings: [] };

      const intake = art1 || {
        studentContactId: resolvedId,
        studentFullName: `Student #${resolvedId}`,
        parentContactId: null,
        caseId: null,
        siblingStudentIds: [],
        sourceSnapshotHash: snap.review.sourceSnapshotHash || "",
        latestIepFileId: null,
        latestIepFileName: null,
        latestIepDate: null,
        previousIepFileIds: [],
        evaluationFileIds: [],
        progressReportFileIds: [],
        pwnFileIds: [],
        documents: [],
        bucketCounts: { currentIep: 0, previousIeps: 0, evaluations: 0, progressReports: 0, pwnsAndNotices: 0, parentConcerns: concerns.length },
        missingRecords: [],
        unreadableRecords: [],
        newDocumentsDetected: [],
        readinessPercent: 100,
        preparedAt: new Date().toISOString(),
      };

      return await runStation09DispatchTerminal(
        {
          reviewId: input.reviewId,
          studentContactId: resolvedId,
          operatingMode: snap.review.operatingMode,
          actorType: "human_advocate",
          actorUserId: actor.userId,
          actorName: actor.userName,
        },
        {
          intake,
          step2Profile: art2,
          concerns,
          step5Iep: art5,
          step6Alignment: art6,
          step7Findings: art7,
          isFinalRelease: true,
          expectedVersion: input.expectedVersion,
          releases: input.releases,
        }
      );
    }),

  /** Triggers Blueprint Call Automatic Preparation Safety Net scan manually (Admin/Staff). */
  runBlueprintSafetyNet: staffProcedure
    .input(z.object({ executeCloudStepsImmediately: z.boolean().default(true) }).optional())
    .mutation(async ({ ctx, input }) => {
      assertAdvocateOrStaff(ctx, "edit");
      return await runBlueprintCallSafetyNetScan({
        executeCloudStepsImmediately: input?.executeCloudStepsImmediately ?? true,
      });
    }),

  /**
   * Parent-Safe Blueprint Call Summary Endpoint (`protectedProcedure` + family ownership enforced).
   * Strictly returns ONLY human-approved & parent-published neutral discussion topics and proposed
   * recommendations — ZERO internal AI provider info, automation state, QA exceptions, or private notes!
   */
  getParentSafeBlueprintSummary: protectedProcedure
    .input(z.object({ studentContactId: z.number().int().positive() }))
    .query(async ({ ctx, input }) => {
      if (ctx.staffAccess?.isStaff) {
        assertAdvocateOrStaff(ctx, "view");
      } else {
        await assertClientContactOwnership(ctx, input.studentContactId);
      }
      return await getPublishedParentSafeBlueprintSummary(input.studentContactId);
    }),
});
