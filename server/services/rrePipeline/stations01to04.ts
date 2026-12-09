/**
 * Shared Records Review Engine Pipeline — Stations 01 through 04
 *
 * 01. Records Intake Station (Auto-selection, Latest vs Previous IEP, Missing/Unreadable detection, Snapshot hash)
 * 02. Student Intelligence Station (Profile extraction with doc/page citations + CRM persistence on human verify)
 * 03. Parent Concerns Station (Living Registry aggregation, deduplication preserving all original sources)
 * 04. Evaluation Observatory (Score extraction, historical comparison, strengths/needs/recs/limitations & eval gaps)
 *
 * Shared identically by GUIDED, ASSISTED, and FULLY AUTOMATED operating modes.
 */
import crypto from "crypto";
import { z } from "zod";
import { getContactById, getStudentsByParentContactId, updateContactById } from "../../db/contacts";
import {
  appendRreAuditLog,
  recordRreQaException,
  upsertRreStageArtifact,
} from "../../db/rreReviews";
import {
  aggregateParentConcernsFromCrmSources,
  formatLivingConcernsForStation3,
  listParentConcernsForStudent,
  type ExternalConcernSignal,
  type LivingParentConcernRecord,
} from "../../db/parentConcernsRegistry";
import {
  attachStudentContextToConcernThread,
  ensureConcernThreadForLivingConcern,
  listConcernThreadsForStudent,
  type ConcernThreadRecord,
} from "../../db/concernTracking";
import { investigateConcernAgainstStudentRecords } from "./concernQuestionBank";
import {
  listStudentReviewDocuments,
  loadAndIndexStudentReviewDocument,
} from "../recordsReviewBundle";
import { invokeStructuredWithSchema } from "../aiGateway/gateway";
import type {
  RreIndexedPageText,
  RreNormalizedSourceDoc,
  RrePipelineExecutionOptions,
  RreStation1IntakeOutput,
} from "./types";

function normalizeRecordGroupExtended(
  rawGroup: string,
  fileName: string,
  docType: string
): RreNormalizedSourceDoc["recordGroup"] {
  const combined = `${fileName} ${docType}`.toLowerCase();
  if (/\b(progress|report card|quarterly|probe|data sheet)\b/.test(combined)) {
    return "progress_report";
  }
  if (/\b(pwn|prior written notice|procedural safeguard|consent form|meeting notice)\b/.test(combined)) {
    return "pwn_notice";
  }
  if (rawGroup === "current_iep") return "current_iep";
  if (rawGroup === "historical_iep") return "historical_iep";
  if (rawGroup === "school_evaluation") return "school_evaluation";
  if (rawGroup === "outside_evaluation") return "outside_evaluation";
  if (/\b(eval|psychoed|wisc|wiat|wj-iv|speech|slp|ot |occupational|fba|neuropsych)\b/.test(combined)) {
    return /\b(private|outside|independent|iee|clinic|neuropsych)\b/.test(combined)
      ? "outside_evaluation"
      : "school_evaluation";
  }
  if (/\biep\b/.test(combined)) {
    return /\b(prior|previous|old|historical|202[0-4])\b/.test(combined)
      ? "historical_iep"
      : "current_iep";
  }
  return "other";
}

function parseSortableTime(raw: string | null | undefined): number {
  if (!raw) return 0;
  const t = Date.parse(raw);
  return Number.isNaN(t) ? 0 : t;
}

/** Loads and indexes all vault documents strictly isolated to a single `studentContactId`. */
export async function loadStudentPipelineDocuments(
  studentContactId: number,
  options?: { documentsOverride?: RreNormalizedSourceDoc[]; ctx?: any }
): Promise<RreNormalizedSourceDoc[]> {
  if (options?.documentsOverride) {
    // Strictly enforce student isolation even on injected documents
    return options.documentsOverride.filter(
      (d) => Number(d.studentContactId) === Number(studentContactId)
    );
  }

  const summaryDocs = await listStudentReviewDocuments(studentContactId);
  const normalized: RreNormalizedSourceDoc[] = [];

  for (const doc of summaryDocs) {
    const docId = Number(doc.id);
    const docFileName = String(doc.fileName || `Document #${docId}`);
    const docType = String(doc.documentType || doc.category || "Document");
    let pages: RreIndexedPageText[] = [];
    let fullText = "";
    let status: RreNormalizedSourceDoc["status"] = "ready";
    let pageCount = 0;
    let readablePageCount = 0;
    let unreadablePageCount = 0;
    let ocrRecoveredPageCount = 0;
    let warningMessage: string | null = null;
    let fileKey: string | null = doc.fileKey ?? null;
    let rawGroup = "";

    try {
      const loaded = await loadAndIndexStudentReviewDocument({
        ctx: options?.ctx ?? { staffAccess: { isStaff: true, primaryRole: "management", hasAdminAccess: true, accountStatus: "active" } },
        studentContactId,
        fileId: docId,
        includePdfBase64: false,
      });
      status = loaded.status;
      warningMessage = loaded.message;
      fileKey = loaded.fileRecord?.fileKey ?? fileKey;
      rawGroup = loaded.recordGroup || "";
      pageCount = loaded.pageCount;

      if (loaded.index && Array.isArray(loaded.index.pages)) {
        pages = loaded.index.pages.map((p: any, idx: number) => {
          const pageText = String(p.extractedText ?? p.text ?? "");
          return {
            pageNumber: Number(p.pdfPageNumber ?? p.pageNumber ?? idx + 1),
            text: pageText,
            readable:
              p.status === "readable" ||
              p.status === "partial" ||
              pageText.trim().length > 20,
            ocrRecovered:
              p.extractionMethod === "ocr_fallback" || Boolean(p.ocrRecovered),
          };
        });
        readablePageCount = loaded.index.readablePageCount ?? pages.filter((p) => p.readable).length;
        unreadablePageCount = loaded.index.unreadablePageCount ?? pages.filter((p) => !p.readable).length;
        ocrRecoveredPageCount = pages.filter((p) => p.ocrRecovered).length;
        fullText = pages.map((p) => `[Page ${p.pageNumber}]\n${p.text}`).join("\n\n");
      }
    } catch (err: any) {
      status = "unavailable";
      warningMessage = err?.message || "Document could not be loaded or indexed.";
    }

    const uploadedAtIso =
      doc.uploadedAt instanceof Date
        ? doc.uploadedAt.toISOString()
        : doc.uploadedAt
        ? String(doc.uploadedAt)
        : null;

    normalized.push({
      fileId: docId,
      studentContactId,
      fileName: docFileName,
      fileKey,
      recordGroup: normalizeRecordGroupExtended(rawGroup, docFileName, docType),
      documentType: docType,
      category: doc.category ?? null,
      documentDate: doc.documentDate ?? null,
      uploadedAt: uploadedAtIso,
      isCurrentPlan: Boolean(doc.isCurrentPlan),
      status,
      pageCount,
      readablePageCount,
      unreadablePageCount,
      ocrRecoveredPageCount,
      pages,
      fullText,
      warningMessage,
    });
  }

  return normalized;
}

/** Finds first matching page citation in a document for any regex pattern. */
export function findCitationInDocs(
  docs: RreNormalizedSourceDoc[],
  pattern: RegExp
): { fileId: number; fileName: string; shortLabel: string; pageNumber: number; excerpt: string } | null {
  for (const doc of docs) {
    for (const page of doc.pages) {
      const m = pattern.exec(page.text);
      if (m) {
        const start = Math.max(0, m.index - 40);
        const end = Math.min(page.text.length, m.index + 160);
        const excerpt = page.text.slice(start, end).replace(/\s+/g, " ").trim();
        const shortLabel =
          doc.recordGroup === "current_iep"
            ? `Current IEP (p. ${page.pageNumber})`
            : doc.recordGroup === "historical_iep"
            ? `Previous IEP (p. ${page.pageNumber})`
            : doc.recordGroup === "school_evaluation" || doc.recordGroup === "outside_evaluation"
            ? `Evaluation (p. ${page.pageNumber})`
            : doc.recordGroup === "progress_report"
            ? `Progress Report (p. ${page.pageNumber})`
            : `${doc.fileName.slice(0, 24)} (p. ${page.pageNumber})`;
        return {
          fileId: doc.fileId,
          fileName: doc.fileName,
          shortLabel,
          pageNumber: page.pageNumber,
          excerpt,
        };
      }
    }
  }
  return null;
}

function extractFirstMatch(text: string, regexes: RegExp[]): string | null {
  for (const re of regexes) {
    const m = re.exec(text);
    if (m && m[1]?.trim()) {
      return m[1].trim().replace(/\s+/g, " ");
    }
  }
  return null;
}

/**
 * STATION 01: RECORDS INTAKE STATION
 * Auto-identifies student + siblings, auto-selects Latest IEP vs Previous IEPs,
 * gathers evaluations & progress reports, flags missing/unreadable records & new uploads.
 */
export async function runStation01RecordsIntake(
  opts: RrePipelineExecutionOptions
): Promise<{ intake: RreStation1IntakeOutput; docs: RreNormalizedSourceDoc[] }> {
  const student = await getContactById(opts.studentContactId);
  const studentFullName = student
    ? `${student.firstName || ""} ${student.lastName || ""}`.trim() ||
      `Student #${opts.studentContactId}`
    : `Student #${opts.studentContactId}`;

  const parentContactId = student?.parentContactId ?? null;
  let siblingStudentIds: number[] = [];
  if (parentContactId) {
    try {
      const children = await getStudentsByParentContactId(parentContactId);
      siblingStudentIds = children
        .map((c) => Number(c.id))
        .filter((id) => id !== opts.studentContactId);
    } catch {}
  }

  const docs = await loadStudentPipelineDocuments(opts.studentContactId, {
    documentsOverride: opts.documentsOverride,
  });

  // Auto-select Latest IEP vs Previous IEPs cleanly by `isCurrentPlan`, documentDate, then uploadedAt
  const allIeps = docs
    .filter((d) => d.recordGroup === "current_iep" || d.recordGroup === "historical_iep")
    .sort((a, b) => {
      if (a.isCurrentPlan !== b.isCurrentPlan) return a.isCurrentPlan ? -1 : 1;
      const dateDiff =
        parseSortableTime(b.documentDate || b.uploadedAt) -
        parseSortableTime(a.documentDate || a.uploadedAt);
      if (dateDiff !== 0) return dateDiff;
      return b.fileId - a.fileId;
    });

  const latestIep = allIeps[0] ?? null;
  const previousIeps = allIeps.slice(1);
  // Normalize record groups so downstream stations consistently see latest as current_iep and older as historical_iep
  if (latestIep) latestIep.recordGroup = "current_iep";
  for (const prev of previousIeps) prev.recordGroup = "historical_iep";

  const evaluations = docs.filter(
    (d) => d.recordGroup === "school_evaluation" || d.recordGroup === "outside_evaluation"
  );
  const progressReports = docs.filter((d) => d.recordGroup === "progress_report");
  const pwns = docs.filter((d) => d.recordGroup === "pwn_notice");

  const existingConcerns = await listParentConcernsForStudent(opts.studentContactId);
  const studentFirstName = studentFullName.split(/\s+/)[0] || studentFullName;

  // Ensure every existing living concern has its stable 4-part thread initialized at Intake
  const existingThreads: ConcernThreadRecord[] = [];
  for (const c of existingConcerns) {
    const matchedExtra = (opts.extraConcernSignals ?? []).find((sig) =>
      c.sources.some((s) => s.sourceRefId.startsWith(sig.sourceRefId))
    );
    const th = await ensureConcernThreadForLivingConcern({
      concern: c,
      caseId: student?.caseId ?? null,
      studentFirstName,
      speaker: matchedExtra?.speaker,
      attributionKind: matchedExtra?.attributionKind,
      timestampRef: matchedExtra?.timestampRef ?? null,
    });
    existingThreads.push(th);
  }

  // Compute deterministic SHA-256 source snapshot hash
  const snapshotCanonical = docs
    .map((d) => ({
      fileId: d.fileId,
      fileName: d.fileName,
      fileKey: d.fileKey,
      group: d.recordGroup,
      date: d.documentDate,
      uploadedAt: d.uploadedAt,
      status: d.status,
    }))
    .sort((a, b) => a.fileId - b.fileId);
  const sourceSnapshotHash = crypto
    .createHash("sha256")
    .update(JSON.stringify(snapshotCanonical))
    .digest("hex");

  // Detect newly uploaded records since a prior snapshot
  const priorIds = new Set(opts.priorFileIds ?? []);
  const newDocumentsDetected =
    priorIds.size > 0
      ? docs
          .filter((d) => !priorIds.has(d.fileId))
          .map((d) => ({
            fileId: d.fileId,
            fileName: d.fileName,
            uploadedAt: d.uploadedAt,
          }))
      : [];

  // Identify missing critical records and unreadable documents — NEVER fabricate
  const missingRecords: RreStation1IntakeOutput["missingRecords"] = [];
  if (!latestIep) {
    missingRecords.push({
      code: "EX-MISSING-CURRENT-IEP",
      label: "Current IEP Missing",
      severity: "unsupported",
      detail: "No current IEP document was found in this student's vault. Request the complete signed IEP from the school district or family.",
    });
  }
  if (evaluations.length === 0) {
    missingRecords.push({
      code: "EX-MISSING-EVALUATIONS",
      label: "Evaluation Reports Missing",
      severity: "clarify",
      detail: "No psychoeducational or related-service evaluation reports were found. Verify latest triennial/eligibility evaluation dates.",
    });
  }
  if (progressReports.length === 0) {
    missingRecords.push({
      code: "EX-MISSING-PROGRESS",
      label: "IEP Progress Reports Missing",
      severity: "clarify",
      detail: "No IEP goal progress monitoring reports were found. Request recent quarterly progress data sheets.",
    });
  }

  const unreadableRecords: RreStation1IntakeOutput["unreadableRecords"] = [];
  for (const d of docs) {
    if (d.status !== "ready" || (d.pageCount > 0 && d.readablePageCount === 0)) {
      unreadableRecords.push({
        fileId: d.fileId,
        fileName: d.fileName,
        reason:
          d.warningMessage ||
          "Document has zero readable text pages (scanned/corrupted or requires OCR).",
      });
    }
  }

  // Record explicit QA exceptions for missing critical or unreadable docs
  for (const m of missingRecords) {
    if (m.severity === "unsupported") {
      await recordRreQaException({
        reviewId: opts.reviewId,
        exceptionCode: m.code,
        ruleKey: "missing_required_document",
        severity: "unsupported",
        message: m.detail,
      });
    }
  }
  for (const u of unreadableRecords) {
    await recordRreQaException({
      reviewId: opts.reviewId,
      exceptionCode: `EX-UNREADABLE-DOC-${u.fileId}`,
      ruleKey: "unreadable_document",
      severity: "unsupported",
      message: `Unreadable document '${u.fileName}': ${u.reason}`,
    });
  }

  // Compute genuine readiness score from actual buckets present
  let readinessPoints = 0;
  if (latestIep && latestIep.status === "ready") readinessPoints += 35;
  if (evaluations.some((e) => e.status === "ready")) readinessPoints += 25;
  if (progressReports.some((p) => p.status === "ready")) readinessPoints += 15;
  if (previousIeps.length > 0) readinessPoints += 10;
  if (pwns.length > 0) readinessPoints += 5;
  if (existingConcerns.length > 0 || Boolean(student?.challenges)) readinessPoints += 10;
  if (unreadableRecords.length > 0) {
    readinessPoints = Math.max(0, readinessPoints - 10 * unreadableRecords.length);
  }

  const openConcernReopenCandidates =
    newDocumentsDetected.length > 0
      ? existingThreads
          .filter((t) => t.resolutionStatus !== "resolved" && t.resolutionStatus !== "archived")
          .map((t) => ({
            concernId: t.concernId,
            concernCode: t.concernCode,
            originalWords: t.originalWords,
            currentEvidenceStatus: t.evidenceStatus,
            triggerFiles: newDocumentsDetected.map((d) => d.fileName),
          }))
      : [];

  const intake: RreStation1IntakeOutput = {
    studentContactId: opts.studentContactId,
    studentFullName,
    parentContactId,
    caseId: student?.caseId ?? null,
    siblingStudentIds,
    sourceSnapshotHash,
    latestIepFileId: latestIep?.fileId ?? null,
    latestIepFileName: latestIep?.fileName ?? null,
    latestIepDate: latestIep?.documentDate ?? latestIep?.uploadedAt ?? null,
    previousIepFileIds: previousIeps.map((d) => d.fileId),
    evaluationFileIds: evaluations.map((d) => d.fileId),
    progressReportFileIds: progressReports.map((d) => d.fileId),
    pwnFileIds: pwns.map((d) => d.fileId),
    documents: docs.map((d) => ({
      fileId: d.fileId,
      fileName: d.fileName,
      fileKey: d.fileKey,
      recordGroup: d.recordGroup,
      documentType: d.documentType,
      documentDate: d.documentDate,
      uploadedAt: d.uploadedAt,
      status: d.status,
      pageCount: d.pageCount,
      readablePageCount: d.readablePageCount,
      unreadablePageCount: d.unreadablePageCount,
      warningMessage: d.warningMessage,
    })),
    bucketCounts: {
      currentIep: latestIep ? 1 : 0,
      previousIeps: previousIeps.length,
      evaluations: evaluations.length,
      progressReports: progressReports.length,
      pwnsAndNotices: pwns.length,
      parentConcerns: existingConcerns.length,
    },
    missingRecords,
    unreadableRecords,
    newDocumentsDetected,
    readinessPercent: Math.min(100, readinessPoints),
    preparedAt: new Date().toISOString(),
    ...(openConcernReopenCandidates.length > 0
      ? { openConcernReopenCandidates }
      : {}),
  } as RreStation1IntakeOutput;

  await upsertRreStageArtifact({
    reviewId: opts.reviewId,
    stageNumber: 1,
    stageKey: "records_intake",
    actorType: opts.actorType,
    aiPreparedPayload: intake,
    workingPayload: intake,
    preparationStatus:
      missingRecords.some((m) => m.severity === "unsupported") || unreadableRecords.length > 0
        ? "partial_with_exceptions"
        : "prepared",
  });

  await appendRreAuditLog({
    reviewId: opts.reviewId,
    studentContactId: opts.studentContactId,
    actorType: opts.actorType,
    actorUserId: opts.actorUserId ?? null,
    actorName: opts.actorName,
    action: "station_01_intake_prepared",
    stageNumber: 1,
    summary: `Intake snapshot ready: ${docs.length} file(s) (${intake.bucketCounts.currentIep} current IEP, ${intake.bucketCounts.previousIeps} previous IEP, ${intake.bucketCounts.evaluations} evals, ${missingRecords.length} missing, ${unreadableRecords.length} unreadable).`,
    snapshotHash: sourceSnapshotHash,
  });

  return { intake, docs };
}

const aiProfileExtractionSchema = z.object({
  primaryEligibility: z.string().optional(),
  secondaryEligibility: z.string().optional(),
  medicalDiagnoses: z.string().optional(),
  educationalImpact: z.string().optional(),
  lrePlacement: z.string().optional(),
  coreServices: z.string().optional(),
  relatedServices: z.string().optional(),
  academicStrengths: z.string().optional(),
  academicNeeds: z.string().optional(),
  functionalNeeds: z.string().optional(),
  iepMeetingDate: z.string().optional(),
  annualReviewDue: z.string().optional(),
  triennialDue: z.string().optional(),
});

/**
 * STATION 02: STUDENT INTELLIGENCE STATION
 * Prepares complete Step2ProfileState grounded in CRM contact + source documents with page citations.
 */
export async function runStation02StudentIntelligence(
  opts: RrePipelineExecutionOptions,
  docs: RreNormalizedSourceDoc[]
) {
  const student = await getContactById(opts.studentContactId);
  const fullName = student
    ? `${student.firstName || ""} ${student.lastName || ""}`.trim() ||
      `Student #${opts.studentContactId}`
    : `Student #${opts.studentContactId}`;

  const groupRank: Record<string, number> = {
    current_iep: 1,
    school_evaluation: 2,
    outside_evaluation: 3,
    progress_report: 4,
    pwn_notice: 5,
    historical_iep: 6,
    other: 7,
  };
  const prioritizedDocs = [...docs].sort(
    (a, b) => (groupRank[a.recordGroup] ?? 9) - (groupRank[b.recordGroup] ?? 9)
  );
  const combinedText = prioritizedDocs
    .map((d) => `=== DOCUMENT: ${d.fileName} (${d.recordGroup}) ===\n${d.fullText}`)
    .join("\n\n");

  // Deterministic grounded extraction from indexed text
  const extractedDob =
    student?.dateOfBirth ||
    extractFirstMatch(combinedText, [
      /(?:Date of Birth|DOB)\s*[:\-]\s*([A-Za-z0-9,/\-\s]{6,22})/i,
    ]) ||
    "";
  const extractedGrade =
    student?.gradeLevel ||
    extractFirstMatch(combinedText, [/Grade(?:\s+Level)?\s*[:\-]\s*([0-9A-Za-z\s]{1,14})/i]) ||
    "";
  const extractedSchool =
    student?.schoolName ||
    extractFirstMatch(combinedText, [/(?:Current\s+)?School\s*[:\-]\s*([A-Za-z0-9\s.'-]{3,48})/i]) ||
    "";
  const extractedDistrict =
    student?.countyDistrict ||
    extractFirstMatch(combinedText, [/(?:District|County|LEA)\s*[:\-]\s*([A-Za-z0-9\s.'-]{3,48})/i]) ||
    "";
  const extractedEligibility =
    student?.iepEligibility ||
    extractFirstMatch(combinedText, [
      /(?:Primary\s+)?(?:Eligibility|Disability\s+Category)\s*[:\-]\s*([^\n.;]{3,75})/i,
    ]) ||
    "";
  const extractedDiagnoses =
    student?.medicalDiagnoses ||
    student?.diagnosis ||
    extractFirstMatch(combinedText, [
      /(?:Medical\s+Diagnos(?:is|es)|Clinical\s+Diagnos(?:is|es)|Diagnos(?:is|es))\s*[:\-]\s*([^\n]{3,120})/i,
    ]) ||
    "";
  const currentIepDoc = docs.find((d) => d.recordGroup === "current_iep") ?? null;
  const currentIepText = currentIepDoc?.fullText || combinedText;
  const datePattern =
    "(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\\s+\\d{1,2},?\\s+\\d{4}|\\d{1,2}\\/\\d{1,2}\\/\\d{2,4}|\\d{4}-\\d{2}-\\d{2}";

  const extractedPlacement =
    extractFirstMatch(currentIepText, [
      /(?:PLACEMENT\s*\/\s*LEAST\s+RESTRICTIVE\s+ENVIRONMENT\s*\(LRE\)|Placement\s*\/\s*LRE|Least\s+Restrictive\s+Environment)\s*[:\-]\s*([^\n]{6,140})/i,
      /(?:Placement|LRE)\s*[:\-]\s*([^\n]{6,140})/i,
    ]) || "";
  const extractedCoreServices =
    extractFirstMatch(currentIepText, [
      /(?:Special\s+Education\s+Services?)\s*[:\-]\s*([^\n]{5,150})/i,
    ]) || "";
  const extractedRelatedServices =
    extractFirstMatch(currentIepText, [
      /(?:Related\s+Services?)\s*[:\-]\s*([^\n]{5,150})/i,
    ]) || "";
  const extractedStrengths =
    extractFirstMatch(currentIepText, [
      /(?:Student\s+Strengths?|Strengths)\s*[:\-]\s*([^\n]{5,200})/i,
    ]) ||
    extractFirstMatch(combinedText, [
      /(?:Student\s+Strengths?|Strengths)\s*[:\-]\s*([^\n]{5,200})/i,
    ]) ||
    "";
  const extractedNeeds =
    student?.challenges ||
    extractFirstMatch(currentIepText, [
      /(?:Areas?\s+of\s+Need|Identified\s+Needs?|Academic\s+Needs?)\s*[:\-]\s*([^\n]{5,200})/i,
    ]) ||
    "";
  const extractedIepDate =
    extractFirstMatch(currentIepText, [
      new RegExp(`(?:IEP\\s+(?:Meeting\\s+)?Date|Plan\\s+Date)\\s*[:\\-]\\s*(${datePattern})`, "i"),
    ]) ||
    currentIepDoc?.documentDate ||
    "";
  const extractedAnnualDue =
    extractFirstMatch(currentIepText, [
      new RegExp(`(?:Annual\\s+Review\\s+Due|Next\\s+Annual\\s+Review)\\s*[:\\-]\\s*(${datePattern})`, "i"),
    ]) || "";
  const extractedTriennialDue =
    extractFirstMatch(currentIepText, [
      new RegExp(`(?:Triennial\\s+(?:Re-?evaluation\\s+)?Due|Reevaluation\\s+Due)\\s*[:\\-]\\s*(${datePattern})`, "i"),
    ]) || "";

  let aiProvider: string | null = null;
  let aiModel: string | null = null;
  let aiExtras: z.infer<typeof aiProfileExtractionSchema> = {};

  if (opts.enableAiSynthesis && combinedText.trim().length > 40) {
    // Strictly routed via fail-closed Scope A AI Gateway (never silently falls back to cloud!)
    const aiRes = await invokeStructuredWithSchema({
      capability: "extraction",
      schema: aiProfileExtractionSchema,
      policyOverride: opts.policyOverride,
      localWorkerExecutor: opts.localWorkerExecutor,
      cloudExecutor: opts.cloudExecutor,
      messages: [
        {
          role: "system",
          content:
            "Extract strictly factual special education student profile fields from the provided records. Never invent facts not present in the text. Return JSON only.",
        },
        {
          role: "user",
          content: `Student: ${fullName}\nRecords excerpt:\n${combinedText.slice(0, 6000)}`,
        },
      ],
    });
    aiExtras = aiRes.data;
    aiProvider = aiRes.provider;
    aiModel = aiRes.model;
  }

  const cite = (re: RegExp) => {
    const found = findCitationInDocs(docs, re);
    return found
      ? [
          {
            fileId: found.fileId,
            fileName: found.fileName,
            shortLabel: found.shortLabel,
            pageNumber: found.pageNumber,
          },
        ]
      : [];
  };

  const values = {
    identity: {
      fullName,
      dateOfBirth: extractedDob,
      grade: extractedGrade,
      school: extractedSchool,
      district: extractedDistrict,
      primaryLanguage: "English",
    },
    eligibility: {
      planType: student?.planType || (docs.some((d) => d.recordGroup === "current_iep") ? "IEP" : ""),
      primaryCategory: aiExtras.primaryEligibility || extractedEligibility,
      secondaryCategory: aiExtras.secondaryEligibility || "",
      initialEligibilityDate: "",
    },
    diagnoses: {
      medicalDiagnoses: aiExtras.medicalDiagnoses || extractedDiagnoses,
      educationalImpact: aiExtras.educationalImpact || "",
      outsideEvaluators: docs
        .filter((d) => d.recordGroup === "outside_evaluation")
        .map((d) => d.fileName)
        .join(", "),
    },
    history: {
      currentSchool: extractedSchool,
      previousSchool: student?.previousSchool || "",
      transitionSchool: student?.goingToSchool || "",
      historyNotes: student?.notes || "",
    },
    program: {
      lrePlacement: aiExtras.lrePlacement || extractedPlacement,
      coreServices: aiExtras.coreServices || extractedCoreServices,
      relatedServices: aiExtras.relatedServices || extractedRelatedServices,
      esyStatus: /\besy\b|extended school year/i.test(combinedText)
        ? "Addressed in IEP — verify eligibility determination"
        : "",
    },
    strengths: {
      academicStrengths: aiExtras.academicStrengths || extractedStrengths,
      socialStrengths: "",
      motivators: "",
    },
    needs: {
      academicNeeds: aiExtras.academicNeeds || extractedNeeds,
      functionalNeeds: aiExtras.functionalNeeds || "",
      communicationNeeds: /\bspeech|language|pragmatic\b/i.test(combinedText)
        ? "Speech/language needs referenced in records"
        : "",
      sensoryBehaviorNeeds: /\bsensory|ot\b|behavior|regulation|anxiety/i.test(combinedText)
        ? "Sensory/regulation supports referenced in records"
        : "",
    },
    dates: {
      iepMeetingDate: aiExtras.iepMeetingDate || extractedIepDate,
      annualReviewDue: aiExtras.annualReviewDue || extractedAnnualDue,
      lastEvaluationDate:
        docs.find((d) => d.recordGroup === "school_evaluation" || d.recordGroup === "outside_evaluation")
          ?.documentDate || "",
      triennialDue: aiExtras.triennialDue || extractedTriennialDue,
    },
  };

  // Automation marks prepared sections as `in_review` or `insufficient` — NEVER `verified`!
  const sectionStatus = (obj: Record<string, string>) => {
    const filled = Object.values(obj).filter((v) => String(v || "").trim().length > 0).length;
    if (filled === 0) return "insufficient" as const;
    return "in_review" as const;
  };

  const step2State = {
    statuses: {
      identity: sectionStatus(values.identity),
      eligibility: sectionStatus(values.eligibility),
      diagnoses: sectionStatus(values.diagnoses),
      history: sectionStatus(values.history),
      program: sectionStatus(values.program),
      strengths: sectionStatus(values.strengths),
      needs: sectionStatus(values.needs),
      dates: sectionStatus(values.dates),
    },
    values,
    sources: {
      identity: cite(/date of birth|dob|grade|school|district/i),
      eligibility: cite(/eligibility|disability|idea|plan/i),
      diagnoses: cite(/diagnos|adhd|autism|dyslexia|anxiety|clinical/i),
      history: cite(/previous school|history|background|transfer/i),
      program: cite(/placement|lre|services|minutes|accommodations/i),
      strengths: cite(/strength|excels|interests/i),
      needs: cite(/need|difficulty|deficit|challenges|weakness/i),
      dates: cite(/iep date|annual review|triennial|evaluation date/i),
    },
    correctionNotes: {
      identity: "",
      eligibility: "",
      diagnoses: "",
      history: "",
      program: "",
      strengths: "",
      needs: "",
      dates: "",
    },
    concernContext: {
      strengths: values.strengths.academicStrengths || "Verify student strengths and motivators with family",
      dailyRoutines: values.program.coreServices || "Classroom independent work and daily instructional routines",
      settings: values.program.lrePlacement || values.identity.school || "General education / classroom setting",
      homeVsSchoolDifferences:
        /\b(at\s+home|sit\s+beside|homework|evening|car)\b/i.test(
          `${student?.challenges || ""} ${student?.notes || ""}`
        )
          ? "Parent reports home-support differences compared with school-reported performance — verify classroom independence and prompting."
          : "Compare home routines and adult support against classroom conditions.",
      contextNeedingClarification:
        "Confirm where the student succeeds independently vs. which specific routines or cues require adult support.",
    },
  };

  // Station 02 -> Concern Threads: attach strengths, routines, settings, and home-vs-school context
  const activeConcernsForContext = await listParentConcernsForStudent(opts.studentContactId);
  for (const c of activeConcernsForContext) {
    await ensureConcernThreadForLivingConcern({
      concern: c,
      caseId: student?.caseId ?? null,
      studentFirstName: fullName.split(/\s+/)[0] || fullName,
    });
    await attachStudentContextToConcernThread({
      studentContactId: opts.studentContactId,
      concernId: c.id,
      context: step2State.concernContext,
    });
  }

  await upsertRreStageArtifact({
    reviewId: opts.reviewId,
    stageNumber: 2,
    stageKey: "student_intelligence",
    actorType: opts.actorType,
    aiPreparedPayload: step2State,
    workingPayload: step2State,
    preparationStatus: "prepared",
    aiProvider,
    aiModel,
  });

  await appendRreAuditLog({
    reviewId: opts.reviewId,
    studentContactId: opts.studentContactId,
    actorType: opts.actorType,
    actorUserId: opts.actorUserId ?? null,
    actorName: opts.actorName,
    action: "station_02_profile_prepared",
    stageNumber: 2,
    summary: `Prepared Student Intelligence profile across 8 sections (provider=${aiProvider || "grounded_extractor"}).`,
  });

  return step2State;
}

/**
 * Persists human-verified Student Intelligence fields back onto the student's CRM `contacts` record
 * so verified intelligence is reused across the entire Waypoint CRM.
 */
export async function persistVerifiedStudentProfileToCrm(params: {
  studentContactId: number;
  reviewId?: number;
  actorUserId: number;
  actorName: string;
  values: {
    identity?: Record<string, string>;
    eligibility?: Record<string, string>;
    diagnoses?: Record<string, string>;
    history?: Record<string, string>;
    needs?: Record<string, string>;
  };
}): Promise<{ updatedFields: string[] }> {
  const patch: Record<string, unknown> = {};
  const updatedFields: string[] = [];

  const setIfPresent = (crmKey: string, val: string | undefined) => {
    const clean = String(val || "").trim();
    if (clean) {
      patch[crmKey] = clean;
      updatedFields.push(crmKey);
    }
  };

  setIfPresent("dateOfBirth", params.values.identity?.dateOfBirth);
  setIfPresent("gradeLevel", params.values.identity?.grade);
  setIfPresent("schoolName", params.values.identity?.school);
  setIfPresent("countyDistrict", params.values.identity?.district);
  setIfPresent("planType", params.values.eligibility?.planType);
  setIfPresent("iepEligibility", params.values.eligibility?.primaryCategory);
  setIfPresent("medicalDiagnoses", params.values.diagnoses?.medicalDiagnoses);
  setIfPresent("previousSchool", params.values.history?.previousSchool);
  setIfPresent("goingToSchool", params.values.history?.transitionSchool);
  setIfPresent("challenges", params.values.needs?.academicNeeds);

  if (updatedFields.length > 0) {
    try {
      await updateContactById(params.studentContactId, patch as any);
    } catch (err) {
      console.warn("[RRE Station 02] Contact CRM sync warning:", err);
    }
  }

  if (params.reviewId) {
    await appendRreAuditLog({
      reviewId: params.reviewId,
      studentContactId: params.studentContactId,
      actorType: "human_advocate",
      actorUserId: params.actorUserId,
      actorName: params.actorName,
      action: "student_profile_persisted_to_crm",
      stageNumber: 2,
      summary: `Persisted ${updatedFields.length} human-verified student profile field(s) to CRM contact record.`,
      diff: { updatedFields },
    });
  }

  return { updatedFields };
}

/**
 * STATION 03: PARENT CONCERNS STATION
 * Aggregates concerns across all CRM channels + indexed IEP/eval "Parent Concerns" passages
 * into the persistent living registry, preserving all original sources and NEVER auto-resolving.
 */
export async function runStation03ParentConcerns(
  opts: RrePipelineExecutionOptions,
  docs: RreNormalizedSourceDoc[]
): Promise<{
  step3State: ReturnType<typeof formatLivingConcernsForStation3>;
  registryConcerns: LivingParentConcernRecord[];
  addedCount: number;
  deduplicatedCount: number;
}> {
  const docSignals: ExternalConcernSignal[] = [...(opts.extraConcernSignals ?? [])];

  // Scan indexed IEP / evaluation pages for explicit "Parent Concerns" passages
  for (const doc of docs) {
    for (const page of doc.pages) {
      const m = /(?:Parent(?:al)?\s+Concerns?|Parent\s+Input)\s*[:\-]\s*([^\n]{12,400})/i.exec(
        page.text
      );
      if (m && m[1]?.trim()) {
        docSignals.push({
          sourceKind:
            doc.recordGroup === "current_iep" || doc.recordGroup === "historical_iep"
              ? "iep_document"
              : "evaluation_report",
          sourceRefId: `doc-${doc.fileId}-p${page.pageNumber}`,
          sourceLabel: `${doc.fileName} (p. ${page.pageNumber})`,
          sourceDate: doc.documentDate || doc.uploadedAt || new Date().toISOString(),
          text: m[1].trim(),
          priority: "High",
          fileId: doc.fileId,
          pageNumber: page.pageNumber,
        });
      }
    }
  }

  const agg = await aggregateParentConcernsFromCrmSources(
    opts.studentContactId,
    docSignals
  );
  const student = await getContactById(opts.studentContactId).catch(() => null);
  const studentFirstName = student?.firstName?.trim() || "the student";
  const threadsByConcernId = new Map<number, ConcernThreadRecord>();

  for (const concern of agg.concerns) {
    const matchedSignal = docSignals.find((sig) =>
      concern.sources.some((s) => s.sourceRefId.startsWith(sig.sourceRefId))
    );
    const thread = await ensureConcernThreadForLivingConcern({
      concern,
      caseId: student?.caseId ?? null,
      studentFirstName,
      speaker: matchedSignal?.speaker,
      attributionKind: matchedSignal?.attributionKind,
      timestampRef: matchedSignal?.timestampRef ?? null,
    });
    threadsByConcernId.set(concern.id, thread);
  }

  const step3State = formatLivingConcernsForStation3(agg.concerns, threadsByConcernId);

  await upsertRreStageArtifact({
    reviewId: opts.reviewId,
    stageNumber: 3,
    stageKey: "parent_concerns",
    actorType: opts.actorType,
    aiPreparedPayload: step3State,
    workingPayload: step3State,
    preparationStatus: "prepared",
  });

  await appendRreAuditLog({
    reviewId: opts.reviewId,
    studentContactId: opts.studentContactId,
    actorType: opts.actorType,
    actorUserId: opts.actorUserId ?? null,
    actorName: opts.actorName,
    action: "station_03_concerns_aggregated",
    stageNumber: 3,
    summary: `Living Parent Concerns registry synced: ${agg.concerns.length} active/tracked concern(s) (${agg.addedCount} added, ${agg.deduplicatedCount} deduplicated with original sources preserved).`,
  });

  return {
    step3State,
    registryConcerns: agg.concerns,
    addedCount: agg.addedCount,
    deduplicatedCount: agg.deduplicatedCount,
  };
}

function classifyScore(score: number | null): "Below Average" | "Low Average" | "Average" | "Above Average" {
  if (score === null || !Number.isFinite(score)) return "Average";
  if (score < 80) return "Below Average";
  if (score < 90) return "Low Average";
  if (score <= 110) return "Average";
  return "Above Average";
}

function extractScoresFromText(text: string): Array<{
  area: string;
  standardScore: number;
  percentile: string;
  inlinePreviousScore: number | null;
  inlinePreviousDate: string;
}> {
  const results: Array<{
    area: string;
    standardScore: number;
    percentile: string;
    inlinePreviousScore: number | null;
    inlinePreviousDate: string;
  }> = [];
  // Collapse wrapped PDF lines around parenthesized "(Prior YYYY Score: NN)" so inline prior scores stay attached
  const normalizedText = text
    .replace(/\r\n/g, "\n")
    .replace(/\(([^)\n]{2,35})\n([^)\n]{2,35})\)/g, "($1 $2)")
    .replace(/(Below\s+Average|Low\s+Average|Above\s+Average|Average)\s*\n\s*\((Prior|Previous)/gi, "$1 ($2");

  // Match patterns like "Reading Fluency: Standard Score 74 (4th percentile) - Below Average (Prior 2023 Score: 78)"
  const scoreRegex =
    /([A-Z][A-Za-z &/\-]{2,36})\s*[:\-–]\s*(?:Standard\s+Score|SS|Composite|Index)?\s*[:=]?\s*(\d{2,3})(?:\s*\(?(\d{1,2}(?:st|nd|rd|th)?)\s*(?:percentile|%ile|%)\)?)?([^\n]{0,120})/g;
  let m: RegExpExecArray | null;
  const seen = new Set<string>();
  while ((m = scoreRegex.exec(normalizedText)) !== null) {
    const area = m[1].trim();
    const score = Number(m[2]);
    if (score < 40 || score > 160) continue;
    if (/^(?:prior|previous|score|standard\s+score|date|page|grade|age|student|school)/i.test(area)) continue;
    const key = area.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const tail = m[4] || "";
    const priorMatch = /(?:prior|previous)\s*(20\d{2})?\s*(?:score|ss)?\s*[:=]?\s*(\d{2,3})/i.exec(tail);
    const inlinePrev = priorMatch ? Number(priorMatch[2]) : null;
    results.push({
      area,
      standardScore: score,
      percentile: m[3] ? `${m[3].replace(/[^0-9]/g, "")}%` : "--",
      inlinePreviousScore:
        inlinePrev !== null && inlinePrev >= 40 && inlinePrev <= 160 ? inlinePrev : null,
      inlinePreviousDate: priorMatch?.[1] || "",
    });
    if (results.length >= 12) break;
  }
  return results;
}

const aiEvalInsightsSchema = z.object({
  strengths: z.string().optional(),
  needs: z.string().optional(),
  recommendations: z.string().optional(),
  limitations: z.string().optional(),
  gapQuestions: z.array(z.string()).optional(),
});

/**
 * STATION 04: EVALUATION OBSERVATORY
 * Extracts scores, historical comparisons, strengths, needs, recommendations, limitations,
 * evaluation gaps & evidence citations.
 */
export async function runStation04EvaluationObservatory(
  opts: RrePipelineExecutionOptions,
  docs: RreNormalizedSourceDoc[],
  concerns: LivingParentConcernRecord[]
) {
  const evalDocs = docs
    .filter((d) => d.recordGroup === "school_evaluation" || d.recordGroup === "outside_evaluation")
    .sort((a, b) => parseSortableTime(b.documentDate || b.uploadedAt) - parseSortableTime(a.documentDate || a.uploadedAt));

  const categorySpecs: Array<{
    id:
      | "psychoeducational"
      | "speech_language"
      | "occupational_therapy"
      | "functional_behavior"
      | "assistive_technology"
      | "other_clinical";
    shortTitle: string;
    fullTitle: string;
    pattern: RegExp;
    concernTrigger: RegExp;
  }> = [
    {
      id: "psychoeducational",
      shortTitle: "Psychoeducational",
      fullTitle: "Psychoeducational Evaluation",
      pattern: /psychoed|psychological|cognitive|achievement|wisc|wiat|wj-?iv|ktea|triennial|eligibility/i,
      concernTrigger: /read|writ|math|academic|dyslexia|learning/i,
    },
    {
      id: "speech_language",
      shortTitle: "Speech / Language",
      fullTitle: "Speech & Language Evaluation",
      pattern: /speech|language|slp|celf|pragmatic|articulation/i,
      concernTrigger: /speech|language|communication|pragmatic/i,
    },
    {
      id: "occupational_therapy",
      shortTitle: "Occupational Therapy",
      fullTitle: "Occupational Therapy / Sensory Evaluation",
      pattern: /occupational|\bot\b|sensory|fine motor|beery|vmi|handwriting/i,
      concernTrigger: /sensory|fine motor|handwriting|occupational|ot\b|dysgraphia/i,
    },
    {
      id: "functional_behavior",
      shortTitle: "FBA / Behavior",
      fullTitle: "Functional Behavioral Assessment (FBA)",
      pattern: /\bfba\b|functional behavior|behavior assessment|basc/i,
      concernTrigger: /behavior|meltdown|elopement|discipline|bip|fba/i,
    },
    {
      id: "assistive_technology",
      shortTitle: "Assistive Tech",
      fullTitle: "Assistive Technology Evaluation",
      pattern: /assistive tech|\bat eval|aac|text-to-speech|speech-to-text/i,
      concernTrigger: /assistive|text-to-speech|speech-to-text|\bat\b|audiobook|aac|dysgraphia|typed|typing/i,
    },
    {
      id: "other_clinical",
      shortTitle: "Outside / Clinical",
      fullTitle: "Outside Neuropsychological / Clinical Evaluation",
      pattern: /neuropsych|independent|private|\biee\b|clinical|medical/i,
      concernTrigger: /neuropsych|outside|independent|private/i,
    },
  ];

  const allConcernText = concerns.map((c) => `${c.title} ${c.subtitle}`).join(" ");
  let aiProvider: string | null = null;
  let aiModel: string | null = null;
  let aiSummary: z.infer<typeof aiEvalInsightsSchema> = {};

  if (opts.enableAiSynthesis && evalDocs.length > 0) {
    const evalText = evalDocs.map((d) => `=== ${d.fileName} ===\n${d.fullText}`).join("\n\n");
    const aiRes = await invokeStructuredWithSchema({
      capability: "document_analysis",
      schema: aiEvalInsightsSchema,
      policyOverride: opts.policyOverride,
      localWorkerExecutor: opts.localWorkerExecutor,
      cloudExecutor: opts.cloudExecutor,
      messages: [
        {
          role: "system",
          content:
            "Analyze the provided special education evaluation excerpts. Summarize documented strengths, needs, recommendations, limitations, and potential evaluation gap questions strictly grounded in the text. Return JSON only.",
        },
        { role: "user", content: evalText.slice(0, 7000) },
      ],
    });
    aiSummary = aiRes.data;
    aiProvider = aiRes.provider;
    aiModel = aiRes.model;
  }

  const evaluations = categorySpecs.map((spec) => {
    // Match specialty strictly on fileName, documentType, or report title header (not body recommendations/limitations!)
    const matchingDocs = evalDocs.filter(
      (d) =>
        spec.pattern.test(d.fileName) ||
        spec.pattern.test(d.documentType) ||
        spec.pattern.test(d.fullText.slice(0, 260))
    );
    const latestDoc = matchingDocs[0] ?? null;
    const previousDoc = matchingDocs[1] ?? null;
    const concernRaised = spec.concernTrigger.test(allConcernText);

    if (!latestDoc) {
      return {
        id: spec.id,
        shortTitle: spec.shortTitle,
        fullTitle: spec.fullTitle,
        evaluator: "Not on file",
        date: "",
        status: concernRaised ? ("gap" as const) : ("na" as const),
        linkedFileId: null,
        results: [],
        strengths: "",
        needs: concernRaised
          ? `Parent/record concerns reference ${spec.shortTitle.toLowerCase()} needs, but no formal evaluation report is currently in the vault.`
          : "",
        recommendations: concernRaised
          ? `Consider requesting a formal ${spec.fullTitle} in writing (34 C.F.R. § 300.304(c)(4) — evaluate in all areas of suspected disability).`
          : "",
        limitations: concernRaised
          ? `Missing ${spec.fullTitle} limits objective baseline data in this domain.`
          : "No evaluation indicated by current records.",
        summaryEligibility: concernRaised ? "Evaluation gap — request team review" : "Not applicable",
        summaryNeeds: concernRaised ? `Unassessed area: ${spec.shortTitle}` : "None documented",
        summaryRecommendations: concernRaised ? `Discuss ${spec.shortTitle} evaluation request` : "None",
        summaryLimitations: concernRaised ? "No baseline evaluation on file" : "None",
        highlightKeywords: [spec.shortTitle.toLowerCase()],
      };
    }

    const latestScores = extractScoresFromText(latestDoc.fullText);
    const prevScores = previousDoc ? extractScoresFromText(previousDoc.fullText) : [];
    const prevMap = new Map(prevScores.map((s) => [s.area.toLowerCase(), s]));

    const results = latestScores.map((s, idx) => {
      const prev = prevMap.get(s.area.toLowerCase());
      return {
        id: `${spec.id}-score-${idx}`,
        area: s.area,
        standardScore: s.standardScore,
        percentile: s.percentile,
        classification: classifyScore(s.standardScore),
        previousScore: prev ? prev.standardScore : s.inlinePreviousScore,
        previousPercentile: prev ? prev.percentile : "--",
        previousDate: previousDoc?.documentDate || s.inlinePreviousDate || "",
      };
    });

    const strengths =
      extractFirstMatch(latestDoc.fullText, [/(?:Strengths?)\s*[:\-]\s*([^\n]{8,240})/i]) ||
      (spec.id === "psychoeducational" ? aiSummary.strengths || "" : "") ||
      `Documented in ${latestDoc.fileName} — review full evaluation report.`;
    const needs =
      extractFirstMatch(latestDoc.fullText, [
        /(?:Areas?\s+of\s+Need|Weaknesses?|Deficits?|Findings?)\s*[:\-]\s*([^\n]{8,240})/i,
      ]) ||
      (spec.id === "psychoeducational" ? aiSummary.needs || "" : "") ||
      (results.filter((r) => r.standardScore < 85).length > 0
        ? `Below-average performance identified in: ${results
            .filter((r) => r.standardScore < 85)
            .map((r) => `${r.area} (SS ${r.standardScore})`)
            .join(", ")}.`
        : `Review ${latestDoc.fileName} for detailed need statements.`);
    const recommendations =
      extractFirstMatch(latestDoc.fullText, [
        /(?:Recommendations?)\s*[:\-]\s*([^\n]{8,260})/i,
      ]) ||
      (spec.id === "psychoeducational" ? aiSummary.recommendations || "" : "") ||
      `Confirm that all evaluator recommendations from ${latestDoc.fileName} are reflected in IEP goals, services, and accommodations.`;
    const limitations =
      extractFirstMatch(latestDoc.fullText, [/(?:Limitations?|Validity)\s*[:\-]\s*([^\n]{8,220})/i]) ||
      (spec.id === "psychoeducational" ? aiSummary.limitations || "" : "") ||
      (latestDoc.unreadablePageCount > 0
        ? `${latestDoc.unreadablePageCount} page(s) in ${latestDoc.fileName} had limited extractable text.`
        : "Verify evaluator qualifications, testing conditions, and whether all suspected disability areas were assessed.");

    // Check if evaluation is older than 3 years (triennial compliance)
    const evalTime = parseSortableTime(latestDoc.documentDate || latestDoc.uploadedAt);
    const threeYearsMs = 3 * 365 * 24 * 60 * 60 * 1000;
    const isStale = evalTime > 0 && Date.now() - evalTime > threeYearsMs;

    return {
      id: spec.id,
      shortTitle: spec.shortTitle,
      fullTitle: spec.fullTitle,
      evaluator:
        extractFirstMatch(latestDoc.fullText, [
          /(?:Evaluator|Examiner|Psychologist|Therapist)\s*[:\-]\s*([^\n]{3,60})/i,
        ]) || (latestDoc.recordGroup === "outside_evaluation" ? "Outside Evaluator" : "School Evaluation Team"),
      date: latestDoc.documentDate || latestDoc.uploadedAt || "",
      status: isStale ? ("consider" as const) : ("in_review" as const),
      linkedFileId: latestDoc.fileId,
      results,
      strengths,
      needs,
      recommendations,
      limitations: isStale
        ? `Evaluation appears older than 3 years (${latestDoc.documentDate}) — verify triennial reevaluation status. ${limitations}`
        : limitations,
      summaryEligibility: isStale
        ? "Triennial reevaluation may be overdue"
        : `Evaluated (${latestDoc.fileName})`,
      summaryNeeds: needs.slice(0, 140),
      summaryRecommendations: recommendations.slice(0, 140),
      summaryLimitations: limitations.slice(0, 140),
      highlightKeywords: [spec.shortTitle.toLowerCase(), ...results.map((r) => r.area.toLowerCase()).slice(0, 4)],
    };
  });

  const coverage = evaluations.map((ev) => ({
    id: `cov-${ev.id}`,
    label: ev.shortTitle,
    detail:
      ev.status === "gap"
        ? "Gap — Request Eval"
        : ev.status === "na"
        ? "Not Indicated"
        : ev.status === "consider"
        ? "Consider Re-Eval"
        : "Completed — Verify",
    status:
      ev.status === "gap"
        ? ("gap" as const)
        : ev.status === "na"
        ? ("not_indicated" as const)
        : ev.status === "consider"
        ? ("consider" as const)
        : ("completed" as const),
  }));

  const existingThreadsForEval = await listConcernThreadsForStudent(opts.studentContactId);
  const studentForEval = await getContactById(opts.studentContactId).catch(() => null);
  const studentFirstNameEval = studentForEval?.firstName?.trim() || "the student";

  // Station 04 concern-driven evaluation pass: link exact evaluation passages & testing-condition limits to each concern
  const concernEvaluationLinks = existingThreadsForEval.map((thread) => {
    const inv = investigateConcernAgainstStudentRecords({
      concernId: thread.concernId,
      concernCode: thread.concernCode,
      studentContactId: opts.studentContactId,
      studentFirstName: studentFirstNameEval,
      originalWords: thread.originalWords,
      advocacyQuestion:
        thread.advocacyQuestions[0]?.questionText ||
        thread.proposedBlueprintQuestion ||
        thread.originalWords,
      parentCorrection: thread.parentCorrectionText || null,
      croftyProposal: {
        attributedTo: "crofty_proposal",
        primaryReading: thread.croftyProposedInterpretation,
        alternateReadings: thread.croftyAlternateReadings,
        ambiguityFlag: thread.ambiguityFlag,
        ambiguityQuestion: thread.ambiguityQuestion,
        advocacyQuestions: thread.advocacyQuestions,
        whatEvidenceWouldAnswerIt: thread.whatEvidenceWouldAnswerIt,
        whereToLook: thread.whereToLook,
        questionBankMatches: thread.questionBankMatches,
      },
      docs: evalDocs,
    });
    return {
      concernId: thread.concernId,
      concernCode: thread.concernCode,
      originalWords: thread.originalWords,
      evaluationFindings: inv.evaluationFindings,
      plainLanguageScope:
        inv.evaluationFindings.length > 0
          ? `Evaluation observations located (${inv.evaluationFindings.map((f) => f.locator).join("; ")}); verify whether 1:1 testing conditions reflect daily classroom performance.`
          : "No evaluation passages directly answered this concern — classroom work logs and IEP records must be checked.",
    };
  });

  const step4State = {
    evaluations,
    coverage,
    gapQuestions: aiSummary.gapQuestions ?? [],
    concernEvaluationLinks,
    updatedAt: new Date().toISOString(),
  };

  await upsertRreStageArtifact({
    reviewId: opts.reviewId,
    stageNumber: 4,
    stageKey: "evaluation_observatory",
    actorType: opts.actorType,
    aiPreparedPayload: step4State,
    workingPayload: step4State,
    preparationStatus: "prepared",
    aiProvider,
    aiModel,
  });

  await appendRreAuditLog({
    reviewId: opts.reviewId,
    studentContactId: opts.studentContactId,
    actorType: opts.actorType,
    actorUserId: opts.actorUserId ?? null,
    actorName: opts.actorName,
    action: "station_04_evaluations_analyzed",
    stageNumber: 4,
    summary: `Analyzed ${evalDocs.length} evaluation report(s); identified ${
      evaluations.filter((e) => e.status === "gap").length
    } potential evaluation gap(s).`,
  });

  return step4State;
}
