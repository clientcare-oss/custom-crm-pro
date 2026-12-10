import { z } from "zod";
import * as db from "../db";
import { eq, and, asc, desc, inArray } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import {
  router,
  publicProcedure,
  protectedProcedure,
  vaultActorProcedure,
  staffProcedure,
  adminProcedure,
  portalProcedure,
  assertClientContactOwnership,
} from "../_core/trpc";
import {
  isFileVisibleToClient,
  filterFilesVisibleToClient,
  setClientFileVisibility,
  type FileVisibilityClassification,
} from "../db/fileVisibility";
import {
  checkBackendCaseAccess,
  checkBackendActionPermission,
  isStaffAssignedToStudentCase,
} from "../_core/staffAccess";
import { ENV } from "../_core/env";
import { storagePut } from "../storage";
import { notifyOwner } from "../_core/notification";
import {
  clientFiles,
  preEnrollmentUploadAcknowledgments,
  agreements,
  contracts,
  contacts,
  iepFamilies,
  documentVaultAnalyses,
} from "../../drizzle/schema";
import { classifyDocument } from "../services/documentClassifier";
import {
  extractNativePdfText,
  runOcrFallback,
  analyzeDocumentWithAi,
  runCrmIepComparison,
  compareDates,
  deriveSchoolYear,
} from "../services/documentReadingService";
import {
  getVaultScanSessionByFileId,
  getVaultScanSessionById,
  listVaultScanSessionsForStudent,
  processVaultScanOcrJob,
} from "../services/searchablePdfOcrService";

// In-memory acknowledgment tracker for tests/offline resilience
const inMemoryAcknowledgments = new Map<string, {
  userId: number;
  clientId?: number;
  studentId?: number;
  accepted: number;
  version: string;
  exactText: string;
  relationshipStatus: string;
  acceptedAt: Date;
}>();

// In-memory files store for test mode
export const inMemoryVaultFiles = new Map<number, any[]>();
export const inMemoryIepFamilies = new Map<number, any[]>();
export const inMemoryVaultAnalyses = new Map<number, any>();
let nextVaultFileId = 1000;
let nextIepFamilyId = 500;
let nextAnalysisId = 200;

async function findVaultFileById(fileId: number): Promise<any | null> {
  for (const files of Array.from(inMemoryVaultFiles.values())) {
    const found = files.find((f: any) => Number(f.id) === Number(fileId));
    if (found) return found;
  }
  const database = await db.getDb();
  if (database) {
    try {
      const rows = await database
        .select()
        .from(clientFiles)
        .where(eq(clientFiles.id, fileId))
        .limit(1);
      if (rows.length > 0) return rows[0];
    } catch {}
  }
  return null;
}

async function findVaultAnalysisByFileOrId(fileId: number): Promise<any | null> {
  const mem = inMemoryVaultAnalyses.get(fileId);
  if (mem) return mem;
  for (const val of Array.from(inMemoryVaultAnalyses.values())) {
    if (Number(val?.id) === Number(fileId) || Number(val?.fileId) === Number(fileId)) {
      return val;
    }
  }
  const database = await db.getDb();
  if (database) {
    try {
      const rows = await database
        .select()
        .from(documentVaultAnalyses)
        .where(eq(documentVaultAnalyses.fileId, fileId))
        .limit(1);
      if (rows.length > 0) return rows[0];
    } catch {}
  }
  return null;
}

async function findIepFamilyById(familyId: number): Promise<any | null> {
  for (const famList of Array.from(inMemoryIepFamilies.values())) {
    const found = famList.find((f: any) => Number(f.id) === Number(familyId));
    if (found) return found;
  }
  const database = await db.getDb();
  if (database) {
    try {
      const rows = await database
        .select()
        .from(iepFamilies)
        .where(eq(iepFamilies.id, familyId))
        .limit(1);
      if (rows.length > 0) return rows[0];
    } catch {}
  }
  return null;
}

async function assertVaultAccess(
  ctx: any,
  options: {
    clientId?: number;
    studentId?: number;
    fileId?: number;
    familyId?: number;
    minStaffLevel: "view" | "edit";
  }
): Promise<void> {
  if (ctx.staffAccess?.isStaff) {
    const caseLevel = checkBackendCaseAccess(ctx.staffAccess, "files");
    if (options.minStaffLevel === "view" && caseLevel === "none") {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "Access to Student Document Vault & IEP files is restricted for your role.",
      });
    }
    if (
      options.minStaffLevel === "edit" &&
      caseLevel !== "edit" &&
      caseLevel !== "manage"
    ) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "Modifying Student Document Vault & IEP files is restricted for your role.",
      });
    }

    // Strict case-assignment isolation for non-admin advocates (unrelated advocates are blocked!)
    if (ctx.staffAccess.primaryRole === "advocate" && !ctx.staffAccess.hasAdminAccess) {
      const targetIds: number[] = [];
      if (options.studentId && options.studentId > 0) targetIds.push(options.studentId);
      if (options.clientId && options.clientId > 0) targetIds.push(options.clientId);
      if (options.fileId && options.fileId > 0) {
        const file = await findVaultFileById(options.fileId);
        if (file?.studentContactId) targetIds.push(Number(file.studentContactId));
        if (file?.clientId) targetIds.push(Number(file.clientId));
      }
      if (options.familyId && options.familyId > 0) {
        const fam = await findIepFamilyById(options.familyId);
        if (fam?.studentContactId) targetIds.push(Number(fam.studentContactId));
      }
      // If caller passed an explicit target case/file/student, enforce strict assignment isolation
      if (targetIds.length > 0) {
        const assigned = await isStaffAssignedToStudentCase(ctx.staffAccess, targetIds);
        if (!assigned) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "Access denied: you are not assigned as an advocate on this student case.",
          });
        }
      }
    }
    return;
  }

  // Client / Parent caller — enforce strict family ownership (fail-closed)
  if (options.clientId !== undefined) {
    await assertClientContactOwnership(ctx, options.clientId);
  }
  if (options.studentId !== undefined) {
    await assertClientContactOwnership(ctx, options.studentId);
  }
  if (options.familyId !== undefined) {
    const fam = await findIepFamilyById(options.familyId);
    if (!fam || !fam.studentContactId) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "You do not have permission to access this IEP family record.",
      });
    }
    await assertClientContactOwnership(ctx, Number(fam.studentContactId));
  }
  if (options.fileId !== undefined) {
    const file = await findVaultFileById(options.fileId);
    const analysis = await findVaultAnalysisByFileOrId(options.fileId);
    if (!file && !analysis) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "You do not have permission to access this document.",
      });
    }
    if (file) {
      const uploadedByCaller =
        ctx.user?.id && Number(file.uploadedBy) === Number(ctx.user.id);
      const clientMatchesCaller =
        ctx.user?.id && Number(file.clientId) === Number(ctx.user.id);
      if (!uploadedByCaller && !clientMatchesCaller) {
        if (file.studentContactId) {
          await assertClientContactOwnership(ctx, Number(file.studentContactId));
        } else if (file.clientId) {
          await assertClientContactOwnership(ctx, Number(file.clientId));
        } else {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "You do not have permission to access this document.",
          });
        }
      }
    }
    if (analysis && !file) {
      if (analysis.studentContactId) {
        await assertClientContactOwnership(ctx, Number(analysis.studentContactId));
      } else {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "You do not have permission to access this document analysis.",
        });
      }
    }
  }
}

async function buildEnrichedCaseVaultFileList(clientId: number): Promise<any[]> {
  const dbFiles = await db.getClientFilesByClient(clientId);
  const memFiles = inMemoryVaultFiles.get(clientId) || [];
  const seenKeys = new Set<string>();
  const merged: any[] = [];
  for (const f of [...(dbFiles || []), ...memFiles]) {
    const dedup = String(f.fileKey || f.fileUrl || f.id);
    if (seenKeys.has(dedup)) continue;
    seenKeys.add(dedup);
    merged.push(f);
  }
  const scanSessions = await listVaultScanSessionsForStudent(clientId);
  const scanByFileId = new Map<number, any>();
  const scanByKey = new Map<string, any>();
  for (const s of scanSessions) {
    if (s.fileId) scanByFileId.set(Number(s.fileId), s);
    if (s.fileKey) scanByKey.set(s.fileKey, s);
  }
  return merged.map((file) => {
    const scan =
      scanByFileId.get(Number(file.id)) ||
      (file.fileKey ? scanByKey.get(String(file.fileKey)) : undefined);
    return scan
      ? {
          ...file,
          scanSessionId: scan.scanSessionId,
          pageCount: scan.pageCount,
          ocrStatus: scan.ocrStatus,
          ocrProvider: scan.ocrProvider,
          ocrPagesCompleted: scan.ocrPagesCompleted,
          ocrPagesTotal: scan.ocrPagesTotal,
          ocrErrorMessage: scan.ocrErrorMessage,
          searchablePdfReady: scan.searchablePdfReady,
        }
      : file;
  });
}

export const clientFilesRouter = router({
  /**
   * Status-aware Document Vault telemetry:
   * Checks whether the current user / student has an active service agreement / relationship,
   * whether the pre-enrollment acknowledgment has already been accepted,
   * and provides a smart inventory of which key documents are currently on file.
   */
  getVaultStatus: vaultActorProcedure
    .input(
      z.object({
        studentId: z.number().optional(),
        clientId: z.number().optional(),
      }).optional()
    )
    .query(async ({ ctx, input }) => {
      await assertVaultAccess(ctx, {
        clientId: input?.clientId,
        studentId: input?.studentId,
        minStaffLevel: "view",
      });
      const targetClientId = input?.clientId || ctx.user.id;
      const targetStudentId = input?.studentId;

      // 1. Check relationship / agreement status
      let isRelationshipActive = false;
      let lifecycleStatus = "Lead";

      // If user is admin viewing, or in test mode with active flag
      if (ctx.user.role === "admin") {
        isRelationshipActive = true;
        lifecycleStatus = "Admin";
      }

      const database = await db.getDb();
      if (database && !isRelationshipActive) {
        try {
          // Check completed/signed agreements
          const activeAgreements = await database
            .select()
            .from(agreements)
            .where(
              and(
                eq(agreements.clientId, targetClientId),
                inArray(agreements.status, ["Signed", "Completed"])
              )
            )
            .limit(1);

          if (activeAgreements.length > 0) {
            isRelationshipActive = true;
            lifecycleStatus = "Active (Agreement Completed)";
          }

          // Check active contracts
          if (!isRelationshipActive) {
            const activeContracts = await database
              .select()
              .from(contracts)
              .where(
                and(
                  eq(contracts.clientId, targetClientId),
                  inArray(contracts.status, ["Signed", "Executed"])
                )
              )
              .limit(1);

            if (activeContracts.length > 0) {
              isRelationshipActive = true;
              lifecycleStatus = "Active (Contract Signed)";
            }
          }

          // Check contact lifecycle stage
          if (!isRelationshipActive) {
            const contactList = await database
              .select()
              .from(contacts)
              .where(eq(contacts.id, targetClientId))
              .limit(1);

            if (contactList.length > 0) {
              const c = contactList[0];
              if (c.status === "Active" || c.lifecycleStage === "Active" || (c as any).clientStage === "ACTIVE") {
                isRelationshipActive = true;
                lifecycleStatus = "Active (Client Active)";
              } else if (c.status) {
                lifecycleStatus = c.status;
              }
            }
          }
        } catch (e) {
          // Graceful fallback for test or offline environment
          console.warn("[DocumentVault] Error checking relationship status:", e);
        }
      }

      // 2. Check if pre-enrollment acknowledgment is accepted
      const ackKey = `user-${ctx.user.id}-${targetStudentId || "default"}`;
      let preEnrollmentAcknowledgmentAccepted = inMemoryAcknowledgments.has(ackKey);
      let acknowledgmentMetadata: any = inMemoryAcknowledgments.get(ackKey) || null;

      if (!preEnrollmentAcknowledgmentAccepted && database) {
        try {
          const acks = await database
            .select()
            .from(preEnrollmentUploadAcknowledgments)
            .where(eq(preEnrollmentUploadAcknowledgments.userId, ctx.user.id))
            .orderBy(desc(preEnrollmentUploadAcknowledgments.acceptedAt))
            .limit(1);

          if (acks.length > 0) {
            preEnrollmentAcknowledgmentAccepted = true;
            acknowledgmentMetadata = acks[0];
          }
        } catch {
          // Table might not exist yet in test runner
        }
      }

      // If client is already active, pre-enrollment acknowledgment is not required
      if (isRelationshipActive) {
        preEnrollmentAcknowledgmentAccepted = true;
      }

      // 3. Scan existing documents in vault to check key document availability
      const lookupId = targetStudentId || targetClientId;
      let allFiles = await db.getClientFilesByClient(lookupId);
      if (!allFiles || allFiles.length === 0) {
        allFiles = inMemoryVaultFiles.get(targetClientId) || inMemoryVaultFiles.get(lookupId) || [];
      }

      let hasCurrentIep = false;
      let currentIepDate: string | null = null;
      let hasCurrent504 = false;
      let current504Date: string | null = null;
      let hasEvaluation = false;
      let latestEvaluationDate: string | null = null;
      let hasPwn = false;
      let hasProgressReport = false;
      let hasBip = false;

      for (const file of allFiles) {
        const classified = classifyDocument(file.fileName || "");
        const docDate = file.documentDate || classified.extractedDate;

        if (classified.documentType === "Current IEP" || file.documentType === "Current IEP" || file.category === "ieps-504s") {
          if (!hasCurrentIep && !classified.suggestedTitle.toLowerCase().includes("504")) {
            hasCurrentIep = true;
            currentIepDate = docDate || new Date(file.uploadedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
          }
        }
        if (classified.documentType === "504 Plan" || file.documentType === "504 Plan") {
          if (!hasCurrent504) {
            hasCurrent504 = true;
            current504Date = docDate || new Date(file.uploadedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
          }
        }
        if (classified.category === "evaluations" || file.category === "evaluations") {
          if (!hasEvaluation) {
            hasEvaluation = true;
            latestEvaluationDate = docDate || new Date(file.uploadedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
          }
        }
        if (classified.documentType.includes("PWN") || (file.fileName && file.fileName.toLowerCase().includes("pwn"))) {
          hasPwn = true;
        }
        if (classified.category === "progress-reports" || (file.fileName && file.fileName.toLowerCase().includes("progress"))) {
          hasProgressReport = true;
        }
        if (classified.category === "behavior-fba" || (file.fileName && (file.fileName.toLowerCase().includes("fba") || file.fileName.toLowerCase().includes("bip")))) {
          hasBip = true;
        }
      }

      return {
        isRelationshipActive,
        lifecycleStatus,
        preEnrollmentAcknowledgmentAccepted,
        acknowledgmentMetadata: acknowledgmentMetadata
          ? {
              version: acknowledgmentMetadata.version || "v1.0",
              exactText: acknowledgmentMetadata.exactText || "Standard Pre-Enrollment Upload Acknowledgment",
              acceptedAt: acknowledgmentMetadata.acceptedAt || new Date().toISOString(),
              relationshipStatus: acknowledgmentMetadata.relationshipStatus || "Pre-Enrollment",
            }
          : null,
        documentsSummary: {
          hasCurrentIep,
          currentIepDate,
          hasCurrent504,
          current504Date,
          hasEvaluation,
          latestEvaluationDate,
          hasPwn,
          hasProgressReport,
          hasBip,
          totalFiles: allFiles.length,
        },
      };
    }),

  /**
   * Records the auditable Pre-Enrollment Upload Acknowledgment.
   * Stored once per lead/user; once accepted, subsequent uploads proceed directly.
   */
  recordPreEnrollmentAcknowledgment: protectedProcedure
    .input(
      z.object({
        studentId: z.number().optional(),
        clientId: z.number().optional(),
        version: z.string().default("v1.0"),
        exactText: z.string().default(
          "I understand that I am choosing to upload documents before entering into a service agreement with Waypoint Advocates. Uploading documents does not establish an advocacy relationship or mean these documents have been reviewed."
        ),
      })
    )
    .mutation(async ({ ctx, input }) => {
      if (!ctx.staffAccess?.isStaff) {
        if (input.clientId !== undefined) {
          await assertClientContactOwnership(ctx, input.clientId);
        }
        if (input.studentId !== undefined) {
          await assertClientContactOwnership(ctx, input.studentId);
        }
      }
      const ackKey = `user-${ctx.user.id}-${input.studentId || "default"}`;
      const record = {
        userId: ctx.user.id,
        clientId: input.clientId || ctx.user.id,
        studentId: input.studentId,
        accepted: 1,
        version: input.version,
        exactText: input.exactText,
        relationshipStatus: "Pre-Enrollment",
        acceptedAt: new Date(),
      };

      inMemoryAcknowledgments.set(ackKey, record);

      const database = await db.getDb();
      if (database) {
        try {
          await database.insert(preEnrollmentUploadAcknowledgments).values({
            userId: ctx.user.id,
            clientId: input.clientId || ctx.user.id,
            studentId: input.studentId,
            accepted: 1,
            version: input.version,
            exactText: input.exactText,
            relationshipStatus: "Pre-Enrollment",
            ipAddress: ctx.req?.headers?.["x-forwarded-for"] as string || "127.0.0.1",
            userAgent: ctx.req?.headers?.["user-agent"] as string || "Unknown",
            acceptedAt: new Date(),
          });
        } catch (e) {
          console.warn("[DocumentVault] Could not persist acknowledgment to DB table:", e);
        }
      }

      return {
        success: true,
        acceptedAt: record.acceptedAt,
        version: record.version,
      };
    }),

  /**
   * Fast document classification endpoint.
   * Inspects filename and extracts suggested vault category, document type, and detected dates.
   */
  classify: protectedProcedure
    .input(z.object({ fileName: z.string().min(1) }))
    .query(({ input }) => {
      return classifyDocument(input.fileName);
    }),

  listByClient: protectedProcedure.query(async ({ ctx }) => {
    if (ctx.user.role === "admin" || ctx.staffAccess?.isStaff) {
      return [];
    }
    const raw = await db.getClientFilesByClient(ctx.user.id);
    return await filterFilesVisibleToClient(raw);
  }),

  listForAdmin: adminProcedure
    .input(z.object({ clientId: z.number() }))
    .query(async ({ ctx, input }) => {
      await assertVaultAccess(ctx, {
        studentId: input.clientId,
        minStaffLevel: "view",
      });
      return await buildEnrichedCaseVaultFileList(input.clientId);
    }),

  /**
   * Staff/Advocate Case Document Vault listing — accessible to assigned advocates & staff with
   * case file view access (including non-admin advocates), enforcing strict staff/case boundaries.
   */
  listForCase: staffProcedure
    .input(z.object({ clientId: z.number() }))
    .query(async ({ ctx, input }) => {
      await assertVaultAccess(ctx, {
        studentId: input.clientId,
        minStaffLevel: "view",
      });
      return await buildEnrichedCaseVaultFileList(input.clientId);
    }),

  listByProject: adminProcedure
    .input(z.object({ projectId: z.number() }))
    .query(async ({ ctx, input }) => {
      return await db.getClientFilesByProject(input.projectId, ctx.user.id);
    }),

  /**
   * Comprehensive Status-Aware Document Vault Lister:
   * Returns all documents in the vault along with classification, origin tag, and review status.
   */
  listVault: vaultActorProcedure
    .input(
      z.object({
        clientId: z.number().optional(),
        studentId: z.number().optional(),
      }).optional()
    )
    .query(async ({ ctx, input }) => {
      await assertVaultAccess(ctx, {
        clientId: input?.clientId,
        studentId: input?.studentId,
        minStaffLevel: "view",
      });
      const targetClientId = input?.studentId || input?.clientId || ctx.user.id;
      const dbFiles = await db.getClientFilesByClient(targetClientId);
      const memFiles = inMemoryVaultFiles.get(targetClientId) || [];
      const seenKeys = new Set<string>();
      const files: any[] = [];
      for (const f of [...(dbFiles || []), ...memFiles]) {
        const dedup = String(f.fileKey || f.fileUrl || f.id);
        if (seenKeys.has(dedup)) continue;
        seenKeys.add(dedup);
        files.push(f);
      }

      const scanSessions = await listVaultScanSessionsForStudent(targetClientId);
      const scanByFileId = new Map<number, any>();
      const scanByKey = new Map<string, any>();
      for (const s of scanSessions) {
        if (s.fileId) scanByFileId.set(Number(s.fileId), s);
        if (s.fileKey) scanByKey.set(s.fileKey, s);
      }

      const isStaffCaller = Boolean(ctx.staffAccess?.isStaff);
      const scopedFiles = isStaffCaller ? files : await filterFilesVisibleToClient(files);

      return await Promise.all(
        scopedFiles.map(async (file) => {
          const classified = classifyDocument(file.fileName || "");
          const scan =
            scanByFileId.get(Number(file.id)) ||
            (file.fileKey ? scanByKey.get(String(file.fileKey)) : undefined);
          const visibleToClient = isStaffCaller
            ? await isFileVisibleToClient({
                id: file.id,
                fileKey: file.fileKey,
                fileUrl: file.fileUrl,
                category: file.category,
                visibleToClient: (file as any).visibleToClient,
              })
            : true;
          return {
            id: file.id,
            clientId: file.clientId,
            fileName: file.fileName,
            fileUrl: file.fileUrl,
            fileKey: file.fileKey,
            fileSize: file.fileSize,
            mimeType: file.mimeType || "application/pdf",
            category: file.category || classified.category,
            categoryName: classified.categoryName,
            documentType: file.documentType || classified.documentType,
            documentDate: file.documentDate || classified.extractedDate,
            uploadOrigin: file.uploadOrigin || "Client",
            lifecycleStatusAtUpload: file.lifecycleStatusAtUpload || "Standard",
            isReviewed: file.isReviewed || 0,
            reviewedAt: file.reviewedAt,
            summary: file.summary || classified.documentType,
            isCurrentPlan: file.isCurrentPlan || (classified.isCurrentPlanCandidate ? 1 : 0),
            visibleToClient,
            uploadedAt: file.uploadedAt || new Date().toISOString(),
            scanSessionId: scan?.scanSessionId ?? null,
            pageCount: scan?.pageCount ?? null,
            ocrStatus: scan?.ocrStatus ?? null,
            ocrProvider: scan?.ocrProvider ?? null,
            ocrPagesCompleted: scan?.ocrPagesCompleted ?? null,
            ocrPagesTotal: scan?.ocrPagesTotal ?? null,
            ocrErrorMessage: scan?.ocrErrorMessage ?? null,
            searchablePdfReady: Boolean(scan?.searchablePdfReady),
          };
        })
      );
    }),

  /**
   * Status-Aware Upload:
   * Stores files in Cloudflare R2 and clientFiles table, automatically tagging:
   * - uploadOrigin: "Pre-Enrollment" if relationship not active, else "Client"
   * - isReviewed: 0 (Strict guardrail: documents are never marked as reviewed automatically)
   * - smart classification metadata
   */
  upload: protectedProcedure
    .input(
      z.object({
        projectId: z.number().optional(),
        studentId: z.number().optional(),
        fileName: z.string().min(1),
        fileData: z.string(), // base64 encoded file data
        fileSize: z.number().max(1024 * 1024 * 1024), // 1GB max
        category: z.string().optional(),
        documentType: z.string().optional(),
        documentDate: z.string().optional(),
        visibleToClient: z.boolean().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      await assertVaultAccess(ctx, {
        studentId: input.studentId,
        minStaffLevel: "edit",
      });
      // Validate PDF (preserving existing test suite constraint)
      if (!input.fileName.toLowerCase().endsWith(".pdf")) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Only PDF files are accepted.",
        });
      }

      // Check whether relationship is active to set origin tag
      let isRelationshipActive = ctx.user.role === "admin";
      const database = await db.getDb();
      if (database && !isRelationshipActive) {
        try {
          const activeAgreements = await database
            .select()
            .from(agreements)
            .where(
              and(
                eq(agreements.clientId, ctx.user.id),
                inArray(agreements.status, ["Signed", "Completed"])
              )
            )
            .limit(1);

          if (activeAgreements.length > 0) isRelationshipActive = true;

          if (!isRelationshipActive) {
            const activeContracts = await database
              .select()
              .from(contracts)
              .where(
                and(
                  eq(contracts.clientId, ctx.user.id),
                  inArray(contracts.status, ["Signed", "Executed"])
                )
              )
              .limit(1);

            if (activeContracts.length > 0) isRelationshipActive = true;
          }
        } catch {
          // Ignore lookup error in test mode
        }
      }

      const uploadOrigin = isRelationshipActive ? "Client" : "Pre-Enrollment";
      const lifecycleStatusAtUpload = isRelationshipActive ? "Active" : "Lead";

      // 1. Initial heuristic classification
      const classified = classifyDocument(input.fileName);
      let category = input.category || classified.category;
      let documentType = input.documentType || classified.documentType;
      let documentDate = input.documentDate || classified.extractedDate;

      // 2. Upload raw buffer to Cloudflare R2 / S3
      const buffer = Buffer.from(input.fileData, "base64");
      const fileKey = `client-files/${ctx.user.id}/${Date.now()}-${input.fileName}`;
      const { key, url } = await storagePut(fileKey, buffer, "application/pdf");

      // 3. Step 1 of Vault Pipeline: Native Text Extraction
      const nativeExtraction = await extractNativePdfText(buffer);
      let ocrRan = 0;
      let textForAi = nativeExtraction.text;

      // 4. Step 2 of Vault Pipeline: OCR Fallback (only if native text insufficient)
      if (nativeExtraction.status !== "good") {
        const ocrResult = await runOcrFallback(buffer, input.fileName);
        ocrRan = 1;
        if (ocrResult.success && ocrResult.text) {
          textForAi = ocrResult.text;
        }
      }

      // 5. Step 3 of Vault Pipeline: AI Document Analysis
      const aiAnalysis = await analyzeDocumentWithAi(textForAi, input.fileName);

      if (aiAnalysis.documentType && aiAnalysis.documentType !== "Unknown") {
        documentType = aiAnalysis.documentType;
      }
      if (aiAnalysis.iepMeetingDate || aiAnalysis.amendmentDate) {
        documentDate = aiAnalysis.iepMeetingDate || aiAnalysis.amendmentDate || documentDate;
      }

      // 6. Step 4 of Vault Pipeline: Deterministic CRM Date & Version Comparison Rules
      const targetStudentId = input.studentId || 0;
      let existingCurrentFamily: any = null;

      // Look up existing current IEP family for student
      if (database && targetStudentId) {
        try {
          const families = await database
            .select()
            .from(iepFamilies)
            .where(
              and(
                eq(iepFamilies.studentContactId, targetStudentId),
                eq(iepFamilies.isCurrentIep, 1)
              )
            )
            .limit(1);
          if (families.length > 0) existingCurrentFamily = families[0];
        } catch {}
      }

      // In-memory fallback lookup for tests
      if (!existingCurrentFamily && targetStudentId) {
        const studentFamilies = inMemoryIepFamilies.get(targetStudentId) || [];
        existingCurrentFamily = studentFamilies.find((f: any) => f.isCurrentIep === 1) || null;
      }

      const fileId = nextVaultFileId++;
      const comparisonResult = runCrmIepComparison({
        studentContactId: targetStudentId,
        fileId,
        fileName: input.fileName,
        analysis: aiAnalysis,
        existingCurrentFamily,
      });

      // Determine initial plan flags based on comparison outcome
      const isCurrentPlan =
        comparisonResult.isCurrentIep ? 1 : classified.isCurrentPlanCandidate ? 1 : 0;
      const isCurrentVersion = comparisonResult.isLatestVersion ? 1 : 0;
      const isBaseIep =
        aiAnalysis.documentType === "Annual IEP" ||
        aiAnalysis.documentType === "Initial IEP" ||
        aiAnalysis.documentType === "Revised IEP"
          ? 1
          : 0;
      const isAmendment = aiAnalysis.documentType === "IEP Amendment" ? 1 : 0;

      const fileDataRecord = {
        id: fileId,
        clientId: ctx.user.id,
        projectId: input.projectId,
        studentContactId: input.studentId,
        fileName: input.fileName,
        fileUrl: url,
        fileKey: key,
        fileSize: input.fileSize,
        mimeType: "application/pdf",
        category,
        documentType,
        documentDate,
        uploadOrigin,
        lifecycleStatusAtUpload,
        isReviewed: 0,
        isCurrentPlan,
        isCurrentVersion,
        isBaseIep,
        isAmendment,
        confirmationStatus: isCurrentPlan ? "System Identified" : "Unconfirmed",
        uploadedBy: ctx.user.id,
      };
      const resolvedVisibleToClient = ctx.staffAccess?.isStaff
        ? (input.visibleToClient ?? true)
        : true;

      // Save file metadata to database (omit hardcoded `id` so D1/SQLite auto-increments cleanly without cold-start PK collisions)
      let savedResult: any;
      if (database) {
        try {
          const { id: _omitId, ...dbInsertRecord } = fileDataRecord;
          savedResult = await db.createClientFile(dbInsertRecord);
        } catch (e) {
          console.warn("[DocumentVault] DB insert error, using local fallback:", e);
        }
      }

      const persistedFileId = Number((savedResult as any)?.id || fileId);
      if (ctx.staffAccess?.isStaff && !resolvedVisibleToClient) {
        await setClientFileVisibility({
          fileId: persistedFileId,
          fileKey: key,
          fileUrl: url,
          studentContactId: input.studentId ?? null,
          visibleToClient: false,
          classification: "internal_advocate",
          updatedByUserId: ctx.user.id,
        });
      }

      // Maintain in-memory vault files under both uploader and target student IDs
      const mockRecord = {
        ...fileDataRecord,
        id: persistedFileId,
        visibleToClient: resolvedVisibleToClient,
        uploadedAt: new Date(),
      };
      for (const bucketId of Array.from(new Set([ctx.user.id, ...(input.studentId ? [input.studentId] : [])]))) {
        const existing = inMemoryVaultFiles.get(bucketId) || [];
        inMemoryVaultFiles.set(bucketId, [mockRecord, ...existing]);
      }

      // Save structured analysis record (Cost & Processing Control)
      const analysisRecord = {
        id: nextAnalysisId++,
        fileId: persistedFileId,
        studentContactId: targetStudentId,
        nativeTextStatus: nativeExtraction.status,
        ocrRan,
        processingState: "completed",
        extractedText: textForAi.slice(0, 10000),
        documentType: aiAnalysis.documentType,
        iepMeetingDate: aiAnalysis.iepMeetingDate,
        annualReviewDate: aiAnalysis.annualReviewDate,
        effectiveDate: aiAnalysis.effectiveDate,
        servicesStartDate: aiAnalysis.servicesStartDate,
        servicesEndDate: aiAnalysis.servicesEndDate,
        amendmentDate: aiAnalysis.amendmentDate,
        revisionDate: aiAnalysis.revisionDate,
        baseIepDate: aiAnalysis.baseIepDate,
        school: aiAnalysis.school,
        district: aiAnalysis.district,
        grade: aiAnalysis.grade,
        schoolYear: aiAnalysis.schoolYear,
        studentName: aiAnalysis.studentName,
        documentTypeNeedsReview: aiAnalysis.documentTypeNeedsReview ? 1 : 0,
        iepDateNeedsReview: aiAnalysis.iepDateNeedsReview ? 1 : 0,
        uncertaintyReason: aiAnalysis.uncertaintyReason,
        rawAnalysisJson: JSON.stringify(aiAnalysis),
        comparisonOutcome: comparisonResult.outcome,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      inMemoryVaultAnalyses.set(persistedFileId, analysisRecord);
      if (database) {
        try {
          const { id: _omitAnalysisId, ...dbAnalysisInsert } = analysisRecord;
          await database.insert(documentVaultAnalyses).values(dbAnalysisInsert);
        } catch {}
      }

      // Update IEP Families table according to comparison outcome
      if (targetStudentId && (isBaseIep || isAmendment)) {
        if (!existingCurrentFamily) {
          // Establish new initial IEP family
          const newFamilyRecord = {
            id: nextIepFamilyId++,
            studentContactId: targetStudentId,
            clientId: ctx.user.id,
            schoolYear: aiAnalysis.schoolYear || deriveSchoolYear(documentDate),
            baseIepDocumentId: isBaseIep ? persistedFileId : null,
            baseIepDate: isBaseIep ? documentDate : null,
            latestVersionDocumentId: persistedFileId,
            latestVersionDate: documentDate,
            latestVersionType: isAmendment ? "IEP Amendment" : "Annual IEP",
            isCurrentIep: 1,
            confirmationStatus: "System Identified",
            createdAt: new Date(),
            updatedAt: new Date(),
          };

          const sFam = inMemoryIepFamilies.get(targetStudentId) || [];
          inMemoryIepFamilies.set(targetStudentId, [newFamilyRecord, ...sFam]);

          if (database) {
            try {
              const { id: _omitFamId, ...dbFamInsert } = newFamilyRecord;
              await database.insert(iepFamilies).values(dbFamInsert);
            } catch {}
          }
        } else if (isAmendment && comparisonResult.outcome === "amendment_connected") {
          // Connect amendment to existing current family
          const updatedFamily = {
            ...existingCurrentFamily,
            latestVersionDocumentId: comparisonResult.isLatestVersion
              ? persistedFileId
              : existingCurrentFamily.latestVersionDocumentId,
            latestVersionDate: comparisonResult.isLatestVersion
              ? documentDate
              : existingCurrentFamily.latestVersionDate,
            latestVersionType: "IEP Amendment",
            updatedAt: new Date(),
          };

          const sFam = inMemoryIepFamilies.get(targetStudentId) || [];
          const idx = sFam.findIndex((f: any) => f.id === existingCurrentFamily.id);
          if (idx >= 0) sFam[idx] = updatedFamily;
          else sFam.push(updatedFamily);
          inMemoryIepFamilies.set(targetStudentId, sFam);

          if (database) {
            try {
              await database
                .update(iepFamilies)
                .set({
                  latestVersionDocumentId: updatedFamily.latestVersionDocumentId,
                  latestVersionDate: updatedFamily.latestVersionDate,
                  latestVersionType: updatedFamily.latestVersionType,
                })
                .where(eq(iepFamilies.id, existingCurrentFamily.id));
            } catch {}
          }
        } else if (comparisonResult.outcome === "newer_detected") {
          // Newer IEP candidate detected!
          const updatedFamily = {
            ...existingCurrentFamily,
            pendingReviewDocumentId: persistedFileId,
            pendingReviewDate: documentDate,
            pendingReviewReason: "Possible Newer IEP Detected",
            updatedAt: new Date(),
          };

          const sFam = inMemoryIepFamilies.get(targetStudentId) || [];
          const idx = sFam.findIndex((f: any) => f.id === existingCurrentFamily.id);
          if (idx >= 0) sFam[idx] = updatedFamily;
          else sFam.push(updatedFamily);
          inMemoryIepFamilies.set(targetStudentId, sFam);

          if (database) {
            try {
              await database
                .update(iepFamilies)
                .set({
                  pendingReviewDocumentId: persistedFileId,
                  pendingReviewDate: documentDate,
                  pendingReviewReason: "Possible Newer IEP Detected",
                })
                .where(eq(iepFamilies.id, existingCurrentFamily.id));
            } catch {}
          }
        }
      }

      const autoTargetId = targetStudentId || ctx.user.id;
      if (autoTargetId) {
        try {
          const { triggerAutomationFlow } = await import("../db/automations");
          await triggerAutomationFlow("file_completed", autoTargetId, false, {
            eventKey: `vault_upload_${persistedFileId}_${autoTargetId}`,
            fileName: input.fileName,
          });
        } catch (autoErr) {
          console.warn("[DocumentVault] Automation trigger warning on upload:", autoErr);
        }
      }

      return {
        ...mockRecord,
        schoolYear: aiAnalysis.schoolYear,
        analysis: aiAnalysis,
        comparison: comparisonResult,
      };
    }),

  /**
   * On-demand Process / Reprocess Document
   * Checks cached analysis first to prevent redundant API/OCR costs unless forceReprocess is set.
   */
  processDocument: protectedProcedure
    .input(
      z.object({
        fileId: z.number(),
        forceReprocess: z.boolean().optional(),
        fileData: z.string().optional(), // Base64 if re-uploading or processing client-side
      })
    )
    .mutation(async ({ ctx, input }) => {
      await assertVaultAccess(ctx, {
        fileId: input.fileId,
        minStaffLevel: "edit",
      });
      // 1. Check cached analysis
      if (!input.forceReprocess) {
        const cached = inMemoryVaultAnalyses.get(input.fileId);
        if (cached) {
          return {
            analysis: JSON.parse(cached.rawAnalysisJson || "{}"),
            outcome: cached.comparisonOutcome,
            cached: true,
          };
        }
      }

      // Find file record
      let file: any = null;
      for (const files of Array.from(inMemoryVaultFiles.values())) {
        const found = files.find((f: any) => f.id === input.fileId);
        if (found) {
          file = found;
          break;
        }
      }

      const database = await db.getDb();
      if (!file && database) {
        try {
          const rows = await database.select().from(clientFiles).where(eq(clientFiles.id, input.fileId)).limit(1);
          if (rows.length > 0) file = rows[0];
        } catch {}
      }

      if (!file) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Document not found in vault" });
      }

      let buffer: Buffer;
      if (input.fileData) {
        buffer = Buffer.from(input.fileData, "base64");
      } else {
        // Fallback placeholder buffer for analysis
        buffer = Buffer.from(file.fileName);
      }

      // Pipeline execution
      const nativeExtraction = await extractNativePdfText(buffer);
      let ocrRan = 0;
      let text = nativeExtraction.text;

      if (nativeExtraction.status !== "good") {
        const ocrRes = await runOcrFallback(buffer, file.fileName);
        ocrRan = 1;
        if (ocrRes.success && ocrRes.text) text = ocrRes.text;
      }

      const analysis = await analyzeDocumentWithAi(text, file.fileName);

      // CRM Comparison
      const targetStudentId = file.studentContactId || 0;
      let existingFamily: any = null;
      if (targetStudentId) {
        const fams = inMemoryIepFamilies.get(targetStudentId) || [];
        existingFamily = fams.find((f: any) => f.isCurrentIep === 1) || null;
      }

      const comparison = runCrmIepComparison({
        studentContactId: targetStudentId,
        fileId: file.id,
        fileName: file.fileName,
        analysis,
        existingCurrentFamily: existingFamily,
      });

      const analysisRecord = {
        id: nextAnalysisId++,
        fileId: file.id,
        studentContactId: targetStudentId,
        nativeTextStatus: nativeExtraction.status,
        ocrRan,
        processingState: "completed",
        extractedText: text.slice(0, 10000),
        documentType: analysis.documentType,
        iepMeetingDate: analysis.iepMeetingDate,
        annualReviewDate: analysis.annualReviewDate,
        effectiveDate: analysis.effectiveDate,
        servicesStartDate: analysis.servicesStartDate,
        servicesEndDate: analysis.servicesEndDate,
        amendmentDate: analysis.amendmentDate,
        revisionDate: analysis.revisionDate,
        baseIepDate: analysis.baseIepDate,
        school: analysis.school,
        district: analysis.district,
        grade: analysis.grade,
        schoolYear: analysis.schoolYear,
        studentName: analysis.studentName,
        documentTypeNeedsReview: analysis.documentTypeNeedsReview ? 1 : 0,
        iepDateNeedsReview: analysis.iepDateNeedsReview ? 1 : 0,
        uncertaintyReason: analysis.uncertaintyReason,
        rawAnalysisJson: JSON.stringify(analysis),
        comparisonOutcome: comparison.outcome,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      inMemoryVaultAnalyses.set(file.id, analysisRecord);

      return {
        analysis,
        comparison,
        cached: false,
      };
    }),

  /**
   * Get Authoritative Current IEP & Version History for a student
   */
  getCurrentIep: protectedProcedure
    .input(
      z.object({
        studentId: z.number().optional(),
        clientId: z.number().optional(),
      })
    )
    .query(async ({ ctx, input }) => {
      await assertVaultAccess(ctx, {
        studentId: input?.studentId,
        clientId: input?.clientId,
        minStaffLevel: "view",
      });
      const studentId = input?.studentId || 0;
      const targetClientId = input?.clientId || ctx.user.id;

      let family: any = null;

      // Check DB
      const database = await db.getDb();
      if (database && studentId) {
        try {
          const rows = await database
            .select()
            .from(iepFamilies)
            .where(
              and(
                eq(iepFamilies.studentContactId, studentId),
                eq(iepFamilies.isCurrentIep, 1)
              )
            )
            .limit(1);
          if (rows.length > 0) family = rows[0];
        } catch {}
      }

      // In-memory fallback
      if (!family && studentId) {
        const sFamilies = inMemoryIepFamilies.get(studentId) || [];
        family = sFamilies.find((f: any) => f.isCurrentIep === 1) || null;
      }

      if (!family) {
        return {
          currentFamily: null,
          baseIepDocument: null,
          latestVersionDocument: null,
          pendingReviewDocument: null,
          versionHistory: [],
        };
      }

      // Collect all documents for this student
      let studentFiles: any[] = [];
      const userFiles = inMemoryVaultFiles.get(targetClientId) || [];
      studentFiles = userFiles.filter((f: any) => !f.studentContactId || f.studentContactId === studentId);

      const baseDoc = studentFiles.find((f: any) => f.id === family.baseIepDocumentId) || null;
      const latestDoc = studentFiles.find((f: any) => f.id === family.latestVersionDocumentId) || baseDoc;
      const pendingDoc = family.pendingReviewDocumentId
        ? studentFiles.find((f: any) => f.id === family.pendingReviewDocumentId) || null
        : null;

      // Version history: base IEP + all amendments
      const versionHistory = studentFiles
        .filter((f: any) => f.isBaseIep === 1 || f.isAmendment === 1)
        .sort((a: any, b: any) => compareDates(a.documentDate, b.documentDate));

      return {
        currentFamily: family,
        baseIepDocument: baseDoc,
        latestVersionDocument: latestDoc,
        pendingReviewDocument: pendingDoc,
        versionHistory,
      };
    }),

  /**
   * Human Confirmation Action: Waypoint Confirmed or Parent Confirmed
   * Locks or confirms the authoritative Current IEP.
   */
  confirmCurrentIep: protectedProcedure
    .input(
      z.object({
        familyId: z.number().optional(),
        fileId: z.number(),
        studentId: z.number().optional(),
        confirmationStatus: z.enum(["Waypoint Confirmed", "Parent Confirmed"]).default("Waypoint Confirmed"),
      })
    )
    .mutation(async ({ ctx, input }) => {
      await assertVaultAccess(ctx, {
        fileId: input.fileId,
        familyId: input.familyId,
        studentId: input.studentId,
        minStaffLevel: "edit",
      });
      if (!ctx.staffAccess?.isStaff && input.confirmationStatus === "Waypoint Confirmed") {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Only Waypoint staff can mark a plan as Waypoint Confirmed.",
        });
      }
      const studentId = input.studentId || 0;
      const sFamilies = inMemoryIepFamilies.get(studentId) || [];

      let family = input.familyId
        ? sFamilies.find((f: any) => f.id === input.familyId)
        : sFamilies.find((f: any) => f.isCurrentIep === 1);

      if (family) {
        family.confirmationStatus = input.confirmationStatus;
        family.confirmedAt = new Date();
        family.confirmedBy = ctx.user.id;
        family.isCurrentIep = 1;
        // If this confirmed a pending review document, adopt it as base or latest version
        if (family.pendingReviewDocumentId === input.fileId) {
          family.baseIepDocumentId = input.fileId;
          family.baseIepDate = family.pendingReviewDate || family.baseIepDate;
          family.latestVersionDocumentId = input.fileId;
          family.latestVersionDate = family.pendingReviewDate || family.latestVersionDate;
          family.pendingReviewDocumentId = null;
          family.pendingReviewDate = null;
          family.pendingReviewReason = null;
        }
      }

      // Update file records
      for (const files of Array.from(inMemoryVaultFiles.values())) {
        const file = files.find((f: any) => f.id === input.fileId);
        if (file) {
          file.isCurrentPlan = 1;
          file.confirmationStatus = input.confirmationStatus;
        }
      }

      return {
        success: true,
        confirmationStatus: input.confirmationStatus,
        family,
      };
    }),

  /**
   * Dismiss Possible Newer IEP Candidate
   * Retains the existing confirmed Current IEP and clears the pending alert.
   */
  dismissPossibleNewIep: protectedProcedure
    .input(
      z.object({
        familyId: z.number(),
        fileId: z.number(),
        studentId: z.number().optional(),
        reason: z.string().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      await assertVaultAccess(ctx, {
        fileId: input.fileId,
        familyId: input.familyId,
        studentId: input.studentId,
        minStaffLevel: "edit",
      });
      const studentId = input.studentId || 0;
      const sFamilies = inMemoryIepFamilies.get(studentId) || [];
      const family = sFamilies.find((f: any) => f.id === input.familyId);

      if (family) {
        family.pendingReviewDocumentId = null;
        family.pendingReviewDate = null;
        family.pendingReviewReason = null;
      }

      // Mark candidate file as archived/not current
      for (const files of Array.from(inMemoryVaultFiles.values())) {
        const file = files.find((f: any) => f.id === input.fileId);
        if (file) {
          file.isCurrentPlan = 0;
          file.confirmationStatus = "Archived";
        }
      }

      return {
        success: true,
        message: "Candidate dismissed. Existing Current IEP retained.",
      };
    }),

  /**
   * Get cached AI analysis for a document
   */
  getAnalysis: protectedProcedure
    .input(z.object({ fileId: z.number() }))
    .query(async ({ ctx, input }) => {
      await assertVaultAccess(ctx, {
        fileId: input.fileId,
        minStaffLevel: "view",
      });
      const cached = inMemoryVaultAnalyses.get(input.fileId);
      if (!cached) return null;
      return {
        ...cached,
        structuredData: JSON.parse(cached.rawAnalysisJson || "{}"),
      };
    }),

  /**
   * List all IEP Families for student
   */
  listIepFamilies: protectedProcedure
    .input(z.object({ studentId: z.number() }))
    .query(async ({ ctx, input }) => {
      await assertVaultAccess(ctx, {
        studentId: input.studentId,
        minStaffLevel: "view",
      });
      const families = inMemoryIepFamilies.get(input.studentId) || [];
      return families;
    }),

  delete: protectedProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      await assertVaultAccess(ctx, {
        fileId: input.id,
        minStaffLevel: "edit",
      });
      return await db.deleteClientFile(input.id, ctx.user.id);
    }),

  setVisibility: staffProcedure
    .input(
      z.object({
        fileId: z.number().optional(),
        fileKey: z.string().min(1),
        studentContactId: z.number().optional(),
        visibleToClient: z.boolean(),
        classification: z
          .enum([
            "shared",
            "internal_advocate",
            "records_review_internal",
            "legal_prep",
            "complaint_internal",
          ])
          .optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const filesLevel = checkBackendCaseAccess(ctx.staffAccess, "files");
      if (filesLevel !== "edit" && filesLevel !== "manage") {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Updating document visibility requires 'files' edit access.",
        });
      }
      return await setClientFileVisibility({
        fileId: input.fileId ?? null,
        fileKey: input.fileKey,
        studentContactId: input.studentContactId ?? null,
        visibleToClient: input.visibleToClient,
        classification: input.classification as FileVisibilityClassification | undefined,
        updatedByUserId: ctx.user.id,
      });
    }),

  saveGeneratedDocument: adminProcedure
    .input(
      z.object({
        clientId: z.number(),
        fileName: z.string().min(1),
        content: z.string().min(1),
        visibleToClient: z.boolean().optional().default(false),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const buffer = Buffer.from(input.content, "utf-8");
      const safeName = input.fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
      const prefix = input.visibleToClient ? "formal-escalations" : "advocate-internal";
      const fileKey = `${prefix}/${input.clientId}/${Date.now()}-${safeName}`;
      const { key, url } = await storagePut(fileKey, buffer, "text/plain");

      const created = await db.createClientFile({
        clientId: input.clientId,
        fileName: input.fileName,
        fileUrl: url,
        fileKey: key,
        fileSize: buffer.length,
        mimeType: "text/plain",
        uploadedBy: ctx.user.id,
        uploadOrigin: "Advocate",
        isReviewed: 1,
      });

      await setClientFileVisibility({
        fileId: (created as any)?.id ?? null,
        fileKey: key,
        fileUrl: url,
        studentContactId: input.clientId,
        visibleToClient: Boolean(input.visibleToClient),
        classification: input.visibleToClient ? "shared" : "internal_advocate",
        updatedByUserId: ctx.user.id,
      });

      return created;
    }),

  /**
   * Real-time OCR & Searchable PDF status lookup for a scanned Document Vault file.
   * Accessible to both the owning parent and authorized Waypoint staff/advocates.
   */
  getScanStatus: vaultActorProcedure
    .input(
      z.object({
        scanSessionId: z.string().min(1).optional(),
        fileId: z.number().int().positive().optional(),
        studentId: z.number().int().positive().optional(),
      })
    )
    .query(async ({ ctx, input }) => {
      const session = input.scanSessionId
        ? await getVaultScanSessionById(input.scanSessionId)
        : input.fileId
        ? await getVaultScanSessionByFileId(input.fileId)
        : null;

      if (!session) {
        return null;
      }

      await assertVaultAccess(ctx, {
        studentId: session.studentContactId,
        minStaffLevel: "view",
      });

      return {
        scanSessionId: session.scanSessionId,
        fileId: session.fileId,
        fileName: session.fileName,
        fileUrl: session.fileUrl,
        fileSize: session.fileSize,
        pageCount: session.pageCount,
        ocrStatus: session.ocrStatus,
        ocrProvider: session.ocrProvider,
        ocrPagesCompleted: session.ocrPagesCompleted,
        ocrPagesTotal: session.ocrPagesTotal,
        ocrErrorMessage: session.ocrErrorMessage,
        ocrAttempts: session.ocrAttempts,
        searchablePdfReady: session.searchablePdfReady,
        accessibleToAdvocate: Boolean(session.fileId && session.status === "saved"),
        storagePath: session.uploadMode === "r2_presign" ? "r2" : "d1_vault_file_chunks",
        updatedAt: session.updatedAt,
      };
    }),

  /**
   * Retries text recognition (OCR) on a saved scanned PDF without creating any duplicate file.
   * Respects Waypoint's privacy policy (fail-closed `local_only_ai` stays `awaiting_local_worker`).
   */
  retryScanOcr: vaultActorProcedure
    .input(
      z.object({
        scanSessionId: z.string().min(1).optional(),
        fileId: z.number().int().positive().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const session = input.scanSessionId
        ? await getVaultScanSessionById(input.scanSessionId)
        : input.fileId
        ? await getVaultScanSessionByFileId(input.fileId)
        : null;

      if (!session) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Scanned document record not found for OCR retry.",
        });
      }

      await assertVaultAccess(ctx, {
        studentId: session.studentContactId,
        minStaffLevel: "edit",
      });

      const updated = await processVaultScanOcrJob(session.scanSessionId, {
        batchSize: 8,
        forceRetry: true,
      });

      return {
        scanSessionId: updated.scanSessionId,
        fileId: updated.fileId,
        ocrStatus: updated.ocrStatus,
        ocrProvider: updated.ocrProvider,
        ocrPagesCompleted: updated.ocrPagesCompleted,
        ocrPagesTotal: updated.ocrPagesTotal,
        ocrErrorMessage: updated.ocrErrorMessage,
        searchablePdfReady: updated.searchablePdfReady,
      };
    }),
});

