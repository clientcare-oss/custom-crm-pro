import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { router, staffProcedure } from "../_core/trpc";
import { checkBackendCaseAccess, type StaffAccessProfile } from "../_core/staffAccess";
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
});
