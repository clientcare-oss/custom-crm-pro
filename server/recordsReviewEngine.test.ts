import { describe, it, expect, beforeEach } from "vitest";
import { PDFDocument, StandardFonts } from "pdf-lib";
import {
  clearInMemoryRecordsReviewSessionsForTest,
  clampRecordsReviewStep,
  getOrCreateRecordsReviewSession,
  getRecordsReviewSessionByStudentId,
  saveRecordsReviewSessionProgress,
} from "./db/recordsReviewEngine";
import { resolveVaultFileBinary } from "./db/meetingWorkspace";
import {
  buildCandidateStorageKeys,
  resolveStudentVaultFileBinary,
} from "./services/recordsReviewBundle";
import {
  extractAndIndexPdfDocument,
  searchIndexedDocument,
} from "./services/intelDocumentIndexService";
import { inMemoryVaultFiles } from "./routers/clientFiles";
import {
  getRegisteredSubpagesForPageId,
  RECORDS_REVIEW_STEP_IDS,
  resolvePageId,
  resolveRecordsReviewStepId,
} from "../client/src/lib/pageIdRegistry";
import {
  buildRecordsReviewPath,
  isRecordsReviewTask,
  resolveRecordsReviewTaskTarget,
} from "../client/src/lib/recordsReviewLaunch";
import { appRouter } from "./routers";

describe("Records Review Engine (PG-056 / PG-056-S01..S10)", () => {
  beforeEach(() => {
    clearInMemoryRecordsReviewSessionsForTest();
  });

  it("creates a student-specific session at Screen 1 and resumes where the advocate left off", async () => {
    const initial = await getOrCreateRecordsReviewSession({
      studentContactId: 401,
      actorUserId: 10,
      actorName: "Byron Honea",
      linkedTaskId: 88,
      linkedTaskKind: "general",
    });

    expect(initial.studentContactId).toBe(401);
    expect(initial.currentStep).toBe(1);
    expect(initial.status).toBe("not_started");
    expect(initial.startedByName).toBe("Byron Honea");
    expect(initial.linkedTaskId).toBe(88);

    const saved = await saveRecordsReviewSessionProgress({
      studentContactId: 401,
      actorUserId: 10,
      actorName: "Byron Honea",
      currentStep: 4,
      stepDataPatch: { screeningComplete: true },
    });

    expect(saved.currentStep).toBe(4);
    expect(saved.status).toBe("in_progress");
    expect(JSON.parse(saved.stepDataJson || "{}")).toEqual({ screeningComplete: true });

    // Same advocate returns later -> picks up on Screen 4 without resetting
    const resumed = await getOrCreateRecordsReviewSession({
      studentContactId: 401,
      actorUserId: 10,
      actorName: "Byron Honea",
    });

    expect(resumed.currentStep).toBe(4);
    expect(resumed.status).toBe("in_progress");
  });

  it("supports multi-advocate handoff so another advocate can resume and finish the student's review", async () => {
    await saveRecordsReviewSessionProgress({
      studentContactId: 502,
      actorUserId: 10,
      actorName: "Byron Honea",
      currentStep: 5,
      stepDataPatch: { sectionA: "verified" },
    });

    // Advocate B opens the same student's Records Review Engine
    const handoffView = await getOrCreateRecordsReviewSession({
      studentContactId: 502,
      actorUserId: 22,
      actorName: "Sarah Jenkins",
    });

    expect(handoffView.currentStep).toBe(5);
    expect(handoffView.startedByName).toBe("Byron Honea");
    expect(handoffView.lastEditedByName).toBe("Byron Honea");

    // Advocate B advances to Screen 10 and marks completed
    const completed = await saveRecordsReviewSessionProgress({
      studentContactId: 502,
      actorUserId: 22,
      actorName: "Sarah Jenkins",
      currentStep: 10,
      status: "completed",
      stepDataPatch: { finalSignOff: true },
    });

    expect(completed.currentStep).toBe(10);
    expect(completed.status).toBe("completed");
    expect(completed.startedByName).toBe("Byron Honea");
    expect(completed.lastEditedByName).toBe("Sarah Jenkins");
    expect(completed.completedByName).toBe("Sarah Jenkins");
    expect(JSON.parse(completed.stepDataJson || "{}")).toEqual({
      sectionA: "verified",
      finalSignOff: true,
    });

    const history = JSON.parse(completed.contributorHistoryJson || "[]");
    expect(history.length).toBeGreaterThanOrEqual(2);
    expect(history.some((h: { userName: string }) => h.userName === "Byron Honea")).toBe(true);
    expect(history.some((h: { userName: string }) => h.userName === "Sarah Jenkins")).toBe(true);
  });

  it("clamps sub-page step numbers to 1..10 cleanly", async () => {
    expect(clampRecordsReviewStep(0)).toBe(1);
    expect(clampRecordsReviewStep(-3)).toBe(1);
    expect(clampRecordsReviewStep(7.8)).toBe(7);
    expect(clampRecordsReviewStep(99)).toBe(10);
    await expect(getRecordsReviewSessionByStudentId(999999)).resolves.toBeNull();
  });

  it("registers PG-056 and all 10 sub-page IDs PG-056-S01 through PG-056-S10", () => {
    const subpages = getRegisteredSubpagesForPageId("PG-056");
    expect(subpages).toHaveLength(10);
    expect(subpages[0].id).toBe("PG-056-S01");
    expect(subpages[9].id).toBe("PG-056-S10");

    expect(Object.keys(RECORDS_REVIEW_STEP_IDS)).toHaveLength(10);
    expect(resolveRecordsReviewStepId(1).id).toBe("PG-056-S01");
    expect(resolveRecordsReviewStepId(10).id).toBe("PG-056-S10");

    // Crucial: /students/:id/records-review must resolve to PG-056-Sxx, NOT PG-030
    expect(resolvePageId("/tools/records-review-engine").id).toBe("PG-056");
    expect(resolvePageId("/students/42/records-review").id).toBe("PG-056-S01");
    expect(resolvePageId("/students/42/records-review", "?step=4").id).toBe("PG-056-S04");
    expect(resolvePageId("/students/42/records-review/step/7").id).toBe("PG-056-S07");
    expect(resolvePageId("/students/42/records-review/step/10").id).toBe("PG-056-S10");
    expect(resolvePageId("/contacts/42/records-review/step/3").id).toBe("PG-056-S03");
  });

  it("routes tasks like 'Berky Records Review' directly to the student's Records Review Engine", () => {
    const contacts = [
      { id: 101, firstName: "Sarah", lastName: "Berky", jobTitle: "Parent", parentContactId: null },
      { id: 102, firstName: "Berky", lastName: "Student", jobTitle: "Student", parentContactId: 101 },
      { id: 205, firstName: "Liam", lastName: "Carter", jobTitle: "Student", parentContactId: 200 },
    ];

    expect(isRecordsReviewTask("Start task Berky Records Review")).toBe(true);
    expect(isRecordsReviewTask("Callback parent")).toBe(false);

    // Matches Berky student by title even without explicit linkedStudentId
    const byTitle = resolveRecordsReviewTaskTarget(
      {
        id: 77,
        kind: "general",
        title: "Berky Records Review",
        linkedStudentId: null,
      },
      contacts
    );
    expect(byTitle).not.toBeNull();
    expect(byTitle?.studentId).toBe(102);
    expect(byTitle?.path).toBe("/students/102/records-review?taskId=77&taskKind=general");

    // Prefers explicit linkedStudentId when set
    const explicit = resolveRecordsReviewTaskTarget(
      {
        id: 99,
        kind: "project",
        title: "Records Review",
        linkedStudentId: 205,
      },
      contacts
    );
    expect(explicit?.studentId).toBe(205);
    expect(explicit?.path).toBe("/students/205/records-review?taskId=99&taskKind=project");

    expect(buildRecordsReviewPath(205, { step: 6, taskId: 99 })).toBe(
      "/students/205/records-review/step/6?taskId=99"
    );
  });

  it("blocks client portal users from calling advocate-only recordsReviewEngine tRPC procedures", async () => {
    const clientCaller = appRouter.createCaller({
      req: {} as never,
      res: {} as never,
      user: {
        id: 999,
        openId: "client-portal-user",
        name: "Parent User",
        email: "parent@example.com",
        role: "client",
      } as never,
    });

    await expect(
      clientCaller.recordsReviewEngine.getOrCreate({ studentContactId: 102 })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    await expect(clientCaller.recordsReviewEngine.listActive()).rejects.toMatchObject({
      code: "FORBIDDEN",
    });

    await expect(
      clientCaller.recordsReviewEngine.prepareBundle({ studentContactId: 102 })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("normalizes /storage/ keys, queries D1 file_blobs by `key`, supports data URLs, and falls back to R2", async () => {
    const keys = buildCandidateStorageKeys({
      fileName: "Berky IEP 2026.pdf",
      fileKey: null,
      fileUrl: "/storage/iep-documents/1234_Berky_IEP_2026.pdf",
    });
    expect(keys[0]).toBe("iep-documents/1234_Berky_IEP_2026.pdf");

    const samplePdf = Buffer.from("%PDF-1.4\n%sample\n%%EOF", "utf-8");

    // 1. Inline data URL
    const dataUrlRes = await resolveStudentVaultFileBinary({
      id: 7001,
      fileName: "inline.pdf",
      fileUrl: `data:application/pdf;base64,${samplePdf.toString("base64")}`,
    });
    expect(dataUrlRes?.source).toBe("data_url");
    expect(dataUrlRes?.buffer.toString("utf-8")).toContain("%PDF-1.4");

    // 2. Native Worker D1 `file_blobs` lookup via column `key` (not `file_key`)
    const prevCfDb = (globalThis as Record<string, unknown>).__CF_ENV_DB__;
    const queriedSqls: string[] = [];
    (globalThis as Record<string, unknown>).__CF_ENV_DB__ = {
      prepare: (sql: string) => ({
        bind: (boundKey: string) => ({
          first: async () => {
            queriedSqls.push(sql);
            if (sql.includes("WHERE key = ?") && boundKey === "iep-documents/live-d1-test.pdf") {
              return {
                mime_type: "application/pdf",
                base64_data: samplePdf.toString("base64"),
              };
            }
            return null;
          },
        }),
      }),
    };

    try {
      const d1Buf = await resolveVaultFileBinary({
        id: 7002,
        fileName: "live-d1-test.pdf",
        fileUrl: "/storage/iep-documents/live-d1-test.pdf",
      });
      expect(queriedSqls.some((s) => s.includes("WHERE key = ?"))).toBe(true);
      expect(d1Buf?.toString("utf-8")).toContain("%PDF-1.4");
    } finally {
      (globalThis as Record<string, unknown>).__CF_ENV_DB__ = prevCfDb;
    }

    // 3. R2 fallback when neither local disk nor file_blobs has the binary
    const r2Res = await resolveStudentVaultFileBinary(
      {
        id: 7003,
        fileName: "r2-only.pdf",
        fileKey: "iep-documents/r2-only-123.pdf",
        fileUrl: "/storage/iep-documents/r2-only-123.pdf",
      },
      {
        r2Downloader: async (key) =>
          key === "iep-documents/r2-only-123.pdf" ? samplePdf : null,
      }
    );
    expect(r2Res?.source).toBe("r2");
    expect(r2Res?.matchedKey).toBe("iep-documents/r2-only-123.pdf");
    expect(r2Res?.buffer.toString("utf-8")).toContain("%PDF-1.4");
  });

  it("recovers scanned image-only PDFs via Vision OCR fallback and indexes them for search", async () => {
    // Valid minimal 1x1 JPEG bytes accepted by pdf-lib embedJpg
    const minimalJpeg = Buffer.from(
      "/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxD/2Q==",
      "base64"
    );

    const doc = await PDFDocument.create();
    const img = await doc.embedJpg(new Uint8Array(minimalJpeg));
    const page = doc.addPage([612, 792]);
    page.drawImage(img, { x: 40, y: 40, width: 530, height: 700 });
    const scannedPdfBytes = await doc.save();

    const indexed = await extractAndIndexPdfDocument({
      fileId: 8801,
      studentContactId: 401,
      fileName: "Scanned_Eval_2026.pdf",
      pdfBuffer: scannedPdfBytes,
      forceReindex: true,
      ocrImageExtractor: async (_bytes, pageNum) =>
        `Page ${pageNum}: Evaluation Summary — Berky demonstrates dysgraphia and requires occupational therapy 60 minutes per week.`,
    });

    expect(indexed.pageCount).toBe(1);
    expect(indexed.readablePageCount).toBe(1);
    expect(indexed.unreadablePageCount).toBe(0);
    expect(indexed.overallStatus).toBe("complete");
    expect(indexed.pages[0].extractionMethod).toBe("ocr_fallback");

    const hits = searchIndexedDocument(indexed, "occupational therapy 60 minutes");
    expect(hits.totalMatches).toBeGreaterThan(0);
    expect(hits.hits[0].pdfPageNumber).toBe(1);
  });

  it("prepares reusable Records Review Engine bundle and runs AI Review on stored PDFs", async () => {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const p1 = doc.addPage([612, 792]);
    p1.drawText(
      "Current IEP Meeting Date: 10/12/2026 — Reading fluency accommodation: Extended time 1.5x and audio support.",
      { x: 36, y: 720, size: 11, font }
    );
    const pdfBytes = Buffer.from(await doc.save());

    inMemoryVaultFiles.set(612, [
      {
        id: 9101,
        clientId: 612,
        studentContactId: 612,
        fileName: "Current_IEP_Berky.pdf",
        fileKey: "iep-documents/Current_IEP_Berky.pdf",
        fileUrl: "/storage/iep-documents/Current_IEP_Berky.pdf",
        mimeType: "application/pdf",
        isCurrentPlan: 1,
        uploadedAt: new Date().toISOString(),
        pdfBuffer: pdfBytes,
      },
    ]);

    try {
      const advocateCaller = appRouter.createCaller({
        req: {} as never,
        res: {} as never,
        user: {
          id: 1,
          openId: "advocate-byron",
          name: "Byron Honea",
          email: "byron@waypointadvocates.com",
          role: "admin",
        } as never,
      });

      const bundle = await advocateCaller.recordsReviewEngine.prepareBundle({
        studentContactId: 612,
        forceReindex: true,
      });
      expect(bundle.studentContactId).toBe(612);
      expect(bundle.summary.readyCount).toBe(1);
      expect(bundle.summary.totalReadablePages).toBe(1);
      expect(bundle.indexedDocuments[0].binarySource).toBe("memory");

      const aiRes = await advocateCaller.recordsReviewEngine.runAiReview({
        studentContactId: 612,
        action: "explain_passage",
        selectedFileIds: [9101],
        activeFileId: 9101,
        activePageNumber: 1,
        selectedPassageText: "Extended time 1.5x",
      });
      expect(aiRes.sourceRecordsUsed).toHaveLength(1);
      expect(aiRes.sourceRecordsUsed[0].readablePageCount).toBe(1);
    } finally {
      inMemoryVaultFiles.delete(612);
    }
  });
});
