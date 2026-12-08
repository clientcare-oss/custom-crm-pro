/**
 * Reusable Records Review Document & AI Intelligence Bundle
 *
 * Shared engine powering both Records Review Engine (PG-056) and Meeting Workspace (PG-043-ASM).
 */

import { TRPCError } from "@trpc/server";
import { assertClientContactOwnership } from "../_core/trpc";
import { checkBackendCaseAccess } from "../_core/staffAccess";
import { queryCloudflareD1 } from "../_core/d1Client";
import { inMemoryVaultFiles } from "../routers/clientFiles";
import { classifyDocument } from "./documentClassifier";
import {
  buildCandidateStorageKeys,
  isStudentLinkedVaultFile,
  resolveStudentVaultFileBinary,
  type BinaryResolutionSource,
  type ResolvedVaultBinary,
} from "./vaultBinaryResolver";
import {
  extractAndIndexPdfDocument,
  searchIndexedDocument,
  verifySourceReferenceAgainstIndex,
  type IndexedDocumentResult,
} from "./intelDocumentIndexService";
import {
  resolveRecordGroup,
  updateVaultRecordMetadata,
  runEvaluationsToIepComparison,
  runFirstMateRecordsReview,
  type RecordReviewGroup,
} from "./recordsReviewService";

export {
  buildCandidateStorageKeys,
  isStudentLinkedVaultFile,
  resolveStudentVaultFileBinary,
  searchIndexedDocument,
  verifySourceReferenceAgainstIndex,
  updateVaultRecordMetadata,
  runEvaluationsToIepComparison,
  runFirstMateRecordsReview,
  resolveRecordGroup,
};
export type {
  BinaryResolutionSource,
  ResolvedVaultBinary,
  RecordReviewGroup,
  IndexedDocumentResult,
};

export interface VaultFileRecordLike {
  id: number;
  clientId?: number | null;
  studentContactId?: number | null;
  fileName?: string | null;
  fileKey?: string | null;
  fileUrl?: string | null;
  mimeType?: string | null;
  uploadedAt?: string | Date | null;
  category?: string | null;
  documentType?: string | null;
  documentDate?: string | null;
  isCurrentPlan?: number | boolean | null;
  pdfBuffer?: Buffer | Uint8Array;
  base64Data?: string;
}

export interface LoadedStudentReviewDocument {
  status: "ready" | "unavailable" | "unsupported";
  message: string | null;
  fileRecord: VaultFileRecordLike;
  fileId: number;
  studentContactId: number;
  fileName: string;
  recordGroup: RecordReviewGroup;
  documentType: string;
  iepDocumentDate: string | null;
  iepDocumentDateLabel: string | null;
  uploadedAt: string | null;
  pageCount: number;
  index: IndexedDocumentResult | null;
  pdfBase64: string | null;
  binarySource: BinaryResolutionSource | null;
}

export interface StudentReviewDocumentSummaryItem {
  fileId: number;
  fileName: string;
  recordGroup: RecordReviewGroup;
  documentType: string;
  category: string | null;
  documentDate: string | null;
  uploadedAt: string | null;
  isCurrentPlan: boolean;
  isPdf: boolean;
}

export interface PreparedStudentRecordsBundle {
  studentContactId: number;
  preparedAt: string;
  documents: StudentReviewDocumentSummaryItem[];
  groupCounts: {
    currentIepCount: number;
    schoolEvaluationCount: number;
    outsideEvaluationCount: number;
    historicalIepCount: number;
  };
  indexedDocuments: Array<{
    fileId: number;
    fileName: string;
    recordGroup: RecordReviewGroup;
    documentType: string;
    status: "ready" | "unavailable" | "unsupported";
    binarySource: BinaryResolutionSource | null;
    pageCount: number;
    readablePageCount: number;
    partialPageCount: number;
    unreadablePageCount: number;
    ocrRecoveredPageCount: number;
    overallStatus: string | null;
    iepDocumentDate: string | null;
    message: string | null;
  }>;
  summary: {
    totalDocuments: number;
    readyCount: number;
    ocrRecoveredCount: number;
    unavailableCount: number;
    unsupportedCount: number;
    totalReadablePages: number;
    totalUnreadablePages: number;
    reviewLimitations: string[];
  };
}

/** Authorizes access and loads the clientFiles record for a specific student. */
export async function findAuthorizedStudentVaultFile(
  ctx: any,
  studentContactId: number,
  fileId: number
): Promise<VaultFileRecordLike> {
  if (ctx.staffAccess?.isStaff) {
    const caseLevel = checkBackendCaseAccess(ctx.staffAccess, "files");
    if (caseLevel === "none") {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "Access to Student Document Vault & IEP files is restricted for your role.",
      });
    }
  } else {
    await assertClientContactOwnership(ctx, studentContactId);
  }

  let fileRecord: VaultFileRecordLike | null = null;
  const studentMemFiles = inMemoryVaultFiles.get(studentContactId) || [];
  fileRecord =
    (studentMemFiles.find((f: any) => Number(f.id) === Number(fileId)) as VaultFileRecordLike) ||
    null;

  if (!fileRecord) {
    for (const [ownerId, files] of Array.from(inMemoryVaultFiles.entries())) {
      const found = files.find((f: any) => Number(f.id) === Number(fileId));
      if (found) {
        if (
          Number(ownerId) !== Number(studentContactId) &&
          Number(found.studentContactId) !== Number(studentContactId) &&
          Number(found.clientId) !== Number(studentContactId)
        ) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "This document belongs to a different student record.",
          });
        }
        fileRecord = found as VaultFileRecordLike;
        break;
      }
    }
  }

  if (!fileRecord) {
    try {
      const rows = await queryCloudflareD1(
        "SELECT * FROM clientFiles WHERE id = ? LIMIT 1",
        [fileId]
      );
      if (rows && rows.length > 0) {
        fileRecord = rows[0] as VaultFileRecordLike;
      }
    } catch {}
  }

  if (!fileRecord) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Document not found or you do not have permission to access it.",
    });
  }

  const linked = await isStudentLinkedVaultFile(fileRecord, studentContactId);
  if (!linked) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Access denied: document is not associated with the selected student.",
    });
  }

  return fileRecord;
}

function isPdfFileRecord(rec: VaultFileRecordLike): boolean {
  const name = String(rec.fileName || "").toLowerCase();
  const mime = String(rec.mimeType || "").toLowerCase();
  return mime.includes("pdf") || name.endsWith(".pdf");
}

/** Lists all vault files associated with a student (memory + D1), classified for Records Review. */
export async function listStudentReviewDocuments(
  studentContactId: number
): Promise<VaultFileRecordLike[]> {
  const byId = new Map<number, VaultFileRecordLike>();

  const memStudent = inMemoryVaultFiles.get(studentContactId) || [];
  for (const f of memStudent) {
    if (f?.id) byId.set(Number(f.id), f as VaultFileRecordLike);
  }
  for (const [, files] of Array.from(inMemoryVaultFiles.entries())) {
    for (const f of files) {
      if (
        f?.id &&
        (Number(f.studentContactId) === Number(studentContactId) ||
          Number(f.clientId) === Number(studentContactId))
      ) {
        byId.set(Number(f.id), f as VaultFileRecordLike);
      }
    }
  }

  try {
    const contactRows = await queryCloudflareD1(
      "SELECT parentContactId FROM contacts WHERE id = ? LIMIT 1",
      [studentContactId]
    );
    const parentId = contactRows?.[0]?.parentContactId
      ? Number(contactRows[0].parentContactId)
      : null;

    const sql = parentId
      ? `SELECT * FROM clientFiles
         WHERE studentContactId = ?
            OR clientId = ?
            OR (clientId = ? AND (studentContactId IS NULL OR studentContactId = ?))
         ORDER BY isCurrentPlan DESC, uploadedAt DESC, id DESC`
      : `SELECT * FROM clientFiles
         WHERE studentContactId = ? OR clientId = ?
         ORDER BY isCurrentPlan DESC, uploadedAt DESC, id DESC`;

    const args = parentId
      ? [studentContactId, studentContactId, parentId, studentContactId]
      : [studentContactId, studentContactId];

    const rows = await queryCloudflareD1(sql, args);
    if (Array.isArray(rows)) {
      for (const r of rows) {
        if (r?.id) {
          byId.set(Number(r.id), r as VaultFileRecordLike);
        }
      }
    }
  } catch {}

  return Array.from(byId.values()).sort((a, b) => Number(b.id) - Number(a.id));
}

/** Authorizes, resolves binary, and extracts/indexes a single student vault document. */
export async function loadAndIndexStudentReviewDocument(params: {
  ctx: any;
  studentContactId: number;
  fileId: number;
  workspaceId?: number | null;
  forceReindex?: boolean;
  includePdfBase64?: boolean;
}): Promise<LoadedStudentReviewDocument> {
  const fileRecord = await findAuthorizedStudentVaultFile(
    params.ctx,
    params.studentContactId,
    params.fileId
  );

  const fileName = String(fileRecord.fileName || "Document");
  const classified = classifyDocument(fileName);
  const recordGroup = resolveRecordGroup(fileRecord);
  const fallbackDate = fileRecord.documentDate || classified.extractedDate || null;
  const uploadedAt = fileRecord.uploadedAt ? String(fileRecord.uploadedAt) : null;
  const docType = String(fileRecord.documentType || classified.documentType);

  if (!isPdfFileRecord(fileRecord)) {
    return {
      status: "unsupported",
      message: `Unsupported file format (${fileName}). Records Review document extraction requires a PDF file.`,
      fileRecord,
      fileId: Number(fileRecord.id),
      studentContactId: params.studentContactId,
      fileName,
      recordGroup,
      documentType: docType,
      iepDocumentDate: fallbackDate,
      iepDocumentDateLabel: fallbackDate ? "Documented Date" : null,
      uploadedAt,
      pageCount: 0,
      index: null,
      pdfBase64: null,
      binarySource: null,
    };
  }

  const resolved = await resolveStudentVaultFileBinary(fileRecord);
  if (!resolved || resolved.buffer.length === 0) {
    return {
      status: "unavailable",
      message: `Document file binary for "${fileName}" is unavailable across vault storage locations.`,
      fileRecord,
      fileId: Number(fileRecord.id),
      studentContactId: params.studentContactId,
      fileName,
      recordGroup,
      documentType: docType,
      iepDocumentDate: fallbackDate,
      iepDocumentDateLabel: fallbackDate ? "Documented Date" : null,
      uploadedAt,
      pageCount: 0,
      index: null,
      pdfBase64: null,
      binarySource: null,
    };
  }

  const index = await extractAndIndexPdfDocument({
    fileId: Number(fileRecord.id),
    studentContactId: params.studentContactId,
    workspaceId: params.workspaceId ?? null,
    fileName,
    pdfBuffer: resolved.buffer,
    uploadedAt,
    fallbackMetadataDate: fallbackDate,
    forceReindex: params.forceReindex,
  });

  return {
    status: "ready",
    message: null,
    fileRecord,
    fileId: Number(fileRecord.id),
    studentContactId: params.studentContactId,
    fileName,
    recordGroup,
    documentType: docType,
    iepDocumentDate: index.iepDocumentDate,
    iepDocumentDateLabel: index.iepDocumentDateLabel,
    uploadedAt,
    pageCount: index.pageCount,
    index,
    pdfBase64: params.includePdfBase64 === false ? null : resolved.buffer.toString("base64"),
    binarySource: resolved.source,
  };
}

/** Prepares a reusable student Records Review Engine document & extraction bundle across selected/all vault files. */
export async function prepareStudentRecordsReviewBundle(params: {
  ctx: any;
  studentContactId: number;
  fileIds?: number[];
  workspaceId?: number | null;
  forceReindex?: boolean;
}): Promise<PreparedStudentRecordsBundle> {
  const allRecords = await listStudentReviewDocuments(params.studentContactId);
  const documents: StudentReviewDocumentSummaryItem[] = allRecords.map((r) => {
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
      isPdf: isPdfFileRecord(r),
    };
  });

  const groupCounts = {
    currentIepCount: documents.filter((d) => d.recordGroup === "current_iep").length,
    schoolEvaluationCount: documents.filter((d) => d.recordGroup === "school_evaluation").length,
    outsideEvaluationCount: documents.filter((d) => d.recordGroup === "outside_evaluation").length,
    historicalIepCount: documents.filter((d) => d.recordGroup === "historical_iep").length,
  };

  const targetIds =
    params.fileIds && params.fileIds.length > 0
      ? Array.from(new Set(params.fileIds))
      : documents.filter((d) => d.isPdf).slice(0, 12).map((d) => d.fileId);

  const indexedDocuments: PreparedStudentRecordsBundle["indexedDocuments"] = [];
  const reviewLimitations: string[] = [];

  for (const fid of targetIds) {
    const loaded = await loadAndIndexStudentReviewDocument({
      ctx: params.ctx,
      studentContactId: params.studentContactId,
      fileId: fid,
      workspaceId: params.workspaceId,
      forceReindex: params.forceReindex,
      includePdfBase64: false,
    });

    const pages = loaded.index?.pages ?? [];
    const ocrRecoveredPageCount = pages.filter(
      (p) => p.extractionMethod === "ocr_fallback" && p.status !== "unreadable"
    ).length;

    if (loaded.status === "unavailable" && loaded.message) {
      reviewLimitations.push(loaded.message);
    } else if (loaded.index && loaded.index.unreadablePageCount > 0) {
      reviewLimitations.push(
        `"${loaded.fileName}": ${loaded.index.unreadablePageCount} of ${loaded.index.pageCount} page(s) remain unreadable.`
      );
    }

    indexedDocuments.push({
      fileId: loaded.fileId,
      fileName: loaded.fileName,
      recordGroup: loaded.recordGroup,
      documentType: loaded.documentType,
      status: loaded.status,
      binarySource: loaded.binarySource,
      pageCount: loaded.index?.pageCount ?? 0,
      readablePageCount: loaded.index?.readablePageCount ?? 0,
      partialPageCount: loaded.index?.partialPageCount ?? 0,
      unreadablePageCount: loaded.index?.unreadablePageCount ?? 0,
      ocrRecoveredPageCount,
      overallStatus: loaded.index?.overallStatus ?? null,
      iepDocumentDate: loaded.iepDocumentDate,
      message: loaded.message,
    });
  }

  return {
    studentContactId: params.studentContactId,
    preparedAt: new Date().toISOString(),
    documents,
    groupCounts,
    indexedDocuments,
    summary: {
      totalDocuments: documents.length,
      readyCount: indexedDocuments.filter((d) => d.status === "ready").length,
      ocrRecoveredCount: indexedDocuments.filter((d) => d.ocrRecoveredPageCount > 0).length,
      unavailableCount: indexedDocuments.filter((d) => d.status === "unavailable").length,
      unsupportedCount: indexedDocuments.filter((d) => d.status === "unsupported").length,
      totalReadablePages: indexedDocuments.reduce((sum, d) => sum + d.readablePageCount, 0),
      totalUnreadablePages: indexedDocuments.reduce((sum, d) => sum + d.unreadablePageCount, 0),
      reviewLimitations,
    },
  };
}
