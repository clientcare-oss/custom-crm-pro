import { describe, it, expect, beforeAll, beforeEach, afterEach } from "vitest";
import { PDFDocument } from "pdf-lib";
import worker from "./worker";
import { appRouter } from "./routers";
import { inMemoryContacts } from "./db/contacts";
import { inMemoryVaultFiles } from "./routers/clientFiles";
import { resetStaffAccessMemoryToDefaults, upsertStaffAccessProfile } from "./_core/staffAccess";
import { clearInMemoryFileVisibilityForTest } from "./db/fileVisibility";
import {
  updateRreAiPolicyConfig,
  resetRreAiPolicyStoreForTests,
} from "./services/aiGateway/policyStore";
import {
  saveVaultScanChunk,
  finalizeVaultScanSession,
  processVaultScanOcrJob,
  processPendingVaultScanOcrJobs,
  readVaultScanBinary,
  claimNextLocalScanOcrJob,
  completeLocalScanOcrJob,
  resetVaultScanOcrStoresForTests,
  getVaultScanSessionById,
  locateScannerJpegsInPdf,
  signScanOcrStepToken,
  verifyScanOcrStepToken,
  type PageOcrRecognitionResult,
} from "./services/searchablePdfOcrService";
import { authorizeStorageKeyAccess } from "./_core/storageProxy";
import { authorizeFileUploadRequest } from "./fileUpload";
import { extractScannedPageJpegs } from "./services/pdfOcrFallback";
import {
  extractAndIndexPdfDocument,
  searchIndexedDocument,
} from "./services/intelDocumentIndexService";
import { resolveStudentVaultFileBinary } from "./services/vaultBinaryResolver";
import {
  detectDocumentCornersFromRgba,
  warpRgbaProjective,
  applyReadabilityEnhancementToRgba,
  clampCornerQuad,
  isConvexCornerQuad,
  mapSensorQuadToCoverPercent,
  computeHomographyMatrix,
  applyHomography,
  type CornerQuad,
} from "../client/src/lib/scannerEngine";
import { compileSearchableScanPdf } from "../client/src/lib/pdfFinisher";
import type { WaypointScanSessionMeta } from "../client/src/lib/waypointScanStorage";
import type { TrpcContext, AuthenticatedUser } from "./_core/trpc";

// Standard minimal valid 16x16 baseline JFIF JPEG (286 bytes)
const MINIMAL_JPEG_BASE64 =
  "/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAQABADASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAb/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCwAB//2Q==";
const BASE_JPEG_BYTES = Buffer.from(MINIMAL_JPEG_BASE64, "base64");

/**
 * Builds a 100% valid ISO/IEC 10918-1 JPEG embedding a COM (`0xFF 0xFE`) payload carrying
 * a verifiable per-page marker string (plus optional realistic byte padding for multi-chunk tests).
 */
function createTaggedSyntheticPageJpeg(markerText: string, padBytes = 0): Uint8Array {
  const segments: Buffer[] = [BASE_JPEG_BYTES.subarray(0, 2)];

  // Primary marker COM segment (max 65533 payload bytes per ISO 10918-1 COM segment)
  const markerBuf = Buffer.from(markerText, "utf8");
  const markerSegLen = markerBuf.length + 2;
  segments.push(
    Buffer.from([0xff, 0xfe, (markerSegLen >> 8) & 0xff, markerSegLen & 0xff]),
    markerBuf
  );

  // Additional spec-compliant <= 60 KB COM padding segments for multi-megabyte / multi-chunk tests
  let remaining = padBytes;
  const MAX_COM_PAYLOAD = 60 * 1024;
  while (remaining > 0) {
    const chunkLen = Math.min(remaining, MAX_COM_PAYLOAD);
    const segLen = chunkLen + 2;
    segments.push(
      Buffer.from([0xff, 0xfe, (segLen >> 8) & 0xff, segLen & 0xff]),
      Buffer.alloc(chunkLen, 0x20)
    );
    remaining -= chunkLen;
  }

  segments.push(BASE_JPEG_BYTES.subarray(2));
  return new Uint8Array(Buffer.concat(segments));
}

/** Reads back the verifiable marker embedded in a page's JPEG bytes. */
function extractTagFromJpegBytes(bytes: Uint8Array): string {
  const str = Buffer.from(bytes).toString("latin1");
  const match = str.match(/SYNTH_TAG::[A-Z0-9_-]+/);
  return match ? match[0] : "TAG_MISSING";
}

function makeParentCtx(parentContactId: number, email: string, name: string): TrpcContext {
  const user: AuthenticatedUser = {
    id: parentContactId,
    openId: `user_parent_scan_${parentContactId}`,
    email,
    name,
    loginMethod: "clerk",
    role: "client",
    createdAt: new Date(),
    updatedAt: new Date(),
    lastSignedIn: new Date(),
  };
  return {
    user,
    portalContactId: parentContactId,
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: { clearCookie: () => {} } as unknown as TrpcContext["res"],
  } as any;
}

function makeStaffCtx(params: {
  id: number;
  openId: string;
  name: string;
  email: string;
  role: "admin" | "user";
}): TrpcContext {
  const user: AuthenticatedUser = {
    id: params.id,
    openId: params.openId,
    email: params.email,
    name: params.name,
    loginMethod: "clerk",
    role: params.role as any,
    createdAt: new Date(),
    updatedAt: new Date(),
    lastSignedIn: new Date(),
  };
  return {
    user,
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: { clearCookie: () => {} } as unknown as TrpcContext["res"],
  };
}

/**
 * Generates a realistic synthetic 640x840 RGBA photo of an angled trapezoidal IEP evaluation
 * page resting on a dark walnut desk with:
 *  - Bright overhead desk lamp glare spot OUTSIDE the paper (to test glare rejection)
 *  - Uneven lighting shadow cast across the right side of the paper
 *  - A crisp small-print evaluation table frame near all 4 margins (4% inset)
 *  - Checkboxes, dark printed text strokes, and a blue ink parent signature stroke
 */
function renderSyntheticAngledEvaluationPagePhoto(): {
  rgba: Uint8ClampedArray;
  width: number;
  height: number;
  trueCorners: CornerQuad;
} {
  const width = 640;
  const height = 840;
  const rgba = new Uint8ClampedArray(width * height * 4);

  // 1. Fill walnut desk surface with realistic subtle wood-grain variation
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const grain = Math.sin(y * 0.08 + x * 0.01) * 7;
      rgba[i] = Math.round(76 + grain);
      rgba[i + 1] = Math.round(54 + grain * 0.7);
      rgba[i + 2] = Math.round(36 + grain * 0.5);
      rgba[i + 3] = 255;
    }
  }

  // 2. Add bright overhead lamp glare spot on upper-left desk (outside paper!)
  for (let y = 12; y < 58; y++) {
    for (let x = 14; x < 72; x++) {
      const dx = (x - 43) / 28;
      const dy = (y - 35) / 22;
      if (dx * dx + dy * dy <= 1) {
        const i = (y * width + x) * 4;
        rgba[i] = 248;
        rgba[i + 1] = 246;
        rgba[i + 2] = 242;
      }
    }
  }

  // 3. Project an upright 400x520 synthetic IEP evaluation table page into a tilted trapezoid
  const pageW = 400;
  const pageH = 520;
  const trueCorners: CornerQuad = {
    topLeft: { x: 132, y: 96 },
    topRight: { x: 512, y: 124 },
    bottomRight: { x: 556, y: 742 },
    bottomLeft: { x: 92, y: 716 },
  };

  // Compute inverse homography from destination photo space -> canonical paper space
  const paperRect = [
    { x: 0, y: 0 },
    { x: pageW - 1, y: 0 },
    { x: pageW - 1, y: pageH - 1 },
    { x: 0, y: pageH - 1 },
  ];
  const photoQuad = [
    trueCorners.topLeft,
    trueCorners.topRight,
    trueCorners.bottomRight,
    trueCorners.bottomLeft,
  ];
  const H_photoToPaper = computeHomographyMatrix(photoQuad, paperRect)!;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = applyHomography(H_photoToPaper, x, y);
      if (p.x < 0 || p.x >= pageW || p.y < 0 || p.y >= pageH) continue;

      const u = p.x / pageW; // 0..1 across paper
      const v = p.y / pageH; // 0..1 down paper

      // Paper base with realistic uneven lighting (darker shadow on right side of page)
      const shadowFactor = 1 - Math.max(0, (u - 0.45) * 0.48);
      let r = 242 * shadowFactor;
      let g = 240 * shadowFactor;
      let b = 235 * shadowFactor;

      // Small-print evaluation table border inset only 5% from all 4 paper edges (tests zero clipping!)
      const onOuterTableBox =
        u >= 0.05 &&
        u <= 0.95 &&
        v >= 0.05 &&
        v <= 0.95 &&
        (Math.abs(u - 0.05) < 0.008 ||
          Math.abs(u - 0.95) < 0.008 ||
          Math.abs(v - 0.05) < 0.008 ||
          Math.abs(v - 0.95) < 0.008);

      // Internal evaluation table gridlines (horizontal rows & vertical columns)
      const onTableGrid =
        u >= 0.05 &&
        u <= 0.95 &&
        v >= 0.14 &&
        v <= 0.68 &&
        (Math.abs(v - 0.24) < 0.006 ||
          Math.abs(v - 0.36) < 0.006 ||
          Math.abs(v - 0.48) < 0.006 ||
          Math.abs(v - 0.60) < 0.006 ||
          Math.abs(u - 0.42) < 0.006 ||
          Math.abs(u - 0.70) < 0.006);

      // Small-print text bars & checkbox [x] near left column
      const onCheckbox =
        u >= 0.09 &&
        u <= 0.13 &&
        v >= 0.28 &&
        v <= 0.32 &&
        (Math.abs(u - 0.09) < 0.006 ||
          Math.abs(u - 0.13) < 0.006 ||
          Math.abs(v - 0.28) < 0.006 ||
          Math.abs(v - 0.32) < 0.006 ||
          Math.abs((u - 0.09) - (v - 0.28)) < 0.006);

      const onTextLine =
        u >= 0.16 && u <= 0.38 && Math.abs(v - 0.30) < 0.007;

      // Blue ink signature stroke near bottom-right (tests ink chroma preservation!)
      const onBlueSignature =
        u >= 0.56 &&
        u <= 0.86 &&
        Math.abs(v - (0.84 + 0.025 * Math.sin((u - 0.56) * 28))) < 0.011;

      if (onOuterTableBox || onTableGrid || onCheckbox || onTextLine) {
        r = 28 * shadowFactor;
        g = 30 * shadowFactor;
        b = 34 * shadowFactor;
      } else if (onBlueSignature) {
        r = 24 * shadowFactor;
        g = 62 * shadowFactor;
        b = 178 * shadowFactor;
      }

      const i = (y * width + x) * 4;
      rgba[i] = Math.round(r);
      rgba[i + 1] = Math.round(g);
      rgba[i + 2] = Math.round(b);
      rgba[i + 3] = 255;
    }
  }

  return { rgba, width, height, trueCorners };
}

/**
 * Helper running the full parent scan -> streaming PDF -> 512 KB chunked upload -> finalize ->
 * incremental multi-batch OCR -> searchable PDF persistence pipeline for N synthetic IEP pages.
 */
async function runFullScanPipelineForPageCount(params: {
  pageCount: number;
  studentContactId: number;
  uploaderUserId: number;
  scanSessionId: string;
  baseTitle: string;
  padPerPageBytes?: number;
  batchSize?: number;
}) {
  const { pageCount, studentContactId, uploaderUserId, scanSessionId, baseTitle } = params;
  const padPerPageBytes = params.padPerPageBytes ?? 0;

  // 1. Stream pages incrementally through `compileSearchableScanPdf` (same builder as parent phone)
  const compiled = await compileSearchableScanPdf({
    pageCount,
    baseTitle,
    getPageSource: async (idx) => {
      const pageNum = idx + 1;
      const tag = `SYNTH_TAG::P${String(pageNum).padStart(3, "0")}_OF_${String(pageCount).padStart(3, "0")}`;
      return {
        id: `page-${pageNum}`,
        imageBytes: createTaggedSyntheticPageJpeg(tag, padPerPageBytes),
        mimeType: "image/jpeg",
      };
    },
  });

  // 2. Upload finished PDF via 512 KB binary chunks
  const CHUNK_SIZE = 512 * 1024;
  const totalChunks = Math.max(1, Math.ceil(compiled.pdfBytes.byteLength / CHUNK_SIZE));
  for (let i = 0; i < totalChunks; i++) {
    const start = i * CHUNK_SIZE;
    const end = Math.min(compiled.pdfBytes.byteLength, start + CHUNK_SIZE);
    await saveVaultScanChunk({
      scanSessionId,
      studentContactId,
      fileName: compiled.fileName,
      chunkIndex: i,
      totalChunks,
      totalBytes: compiled.pdfBytes.byteLength,
      mimeType: "application/pdf",
      bytes: compiled.pdfBytes.subarray(start, end),
    });
  }

  // 3. Finalize session (idempotent handoff to student Document Vault)
  const finalized = await finalizeVaultScanSession({
    scanSessionId,
    studentContactId,
    uploaderUserId,
    isAdminOrStaff: false,
    fileName: compiled.fileName,
    fileSize: compiled.pdfBytes.byteLength,
    pageCount,
    category: "ieps-504s",
    documentType: "Annual IEP",
    uploadMode: "chunked",
    totalChunks,
  });

  // 4. Run incremental server-side OCR across ALL pages (zero 12-page cap!)
  // The extractor reads the actual JPEG tag embedded in each page image to prove page order!
  const batchSize = params.batchSize ?? 20;
  let ocrState = finalized.session;
  let guardTicks = 0;
  const extractor = async (
    imageBytes: Uint8Array,
    pageNumber: number,
    totalPages: number
  ): Promise<PageOcrRecognitionResult> => {
    const embeddedTag = extractTagFromJpegBytes(imageBytes);
    const lines = [
      {
        text: `WAYPOINT SYNTHETIC IEP — STUDENT MAYA CHEN — PAGE ${pageNumber} OF ${totalPages}`,
        xPct: 6,
        yPct: 8,
        wPct: 86,
        hPct: 2.5,
      },
      {
        text: `IMAGE_PROVENANCE_MARKER ${embeddedTag}`,
        xPct: 6,
        yPct: 14,
        wPct: 82,
        hPct: 2.2,
      },
    ];

    if (pageNumber === 1) {
      lines.push({
        text: "SYNTHETIC IEP COVER — STUDENT MAYA CHEN — ANNUAL REVIEW 2026",
        xPct: 6,
        yPct: 26,
        wPct: 88,
        hPct: 2.4,
      });
    }
    if (pageNumber === Math.ceil(totalPages / 2)) {
      lines.push({
        text: "WISC-V EVALUATION TABLE — PROCESSING SPEED INDEX 81 — SMALL PRINT",
        xPct: 6,
        yPct: 44,
        wPct: 88,
        hPct: 2.2,
      });
    }
    if (pageNumber === totalPages) {
      lines.push({
        text: `PARENT PROCEDURAL SAFEGUARDS SIGNATURE — PAGE ${totalPages} OF ${totalPages}`,
        xPct: 6,
        yPct: 76,
        wPct: 86,
        hPct: 2.4,
      });
    }

    return {
      pageNumber,
      text: lines.map((l) => l.text).join("\n"),
      lines,
    };
  };

  while (ocrState.ocrStatus !== "completed" && guardTicks < 20) {
    ocrState = await processVaultScanOcrJob(scanSessionId, {
      batchSize,
      ocrPageExtractor: extractor,
    });
    guardTicks++;
  }

  return {
    compiled,
    totalChunks,
    finalized,
    ocrState,
  };
}

describe("Waypoint Parent Portal Camera Scanner — End-to-End Verification Suite", () => {
  const familyAParentId = 985101;
  const familyAStudentId = 985102;
  const familyBParentId = 985201;
  const familyBStudentId = 985202;

  const assignedAdvocateId = 9060311;
  const assignedAdvocateOpenId = "user_advocate_elena_vance_scan_test";
  const unrelatedAdvocateId = 9060399;
  const unrelatedAdvocateOpenId = "user_advocate_marcus_cole_unrelated_test";

  const parentACtx = makeParentCtx(familyAParentId, "lin.chen@synthetic.test", "Lin Chen");
  const parentBCtx = makeParentCtx(familyBParentId, "priya.patel@synthetic.test", "Priya Patel");
  const advocateCtx = makeStaffCtx({
    id: assignedAdvocateId,
    openId: assignedAdvocateOpenId,
    name: "Elena Vance",
    email: "elena.vance@waypointadvocates.com",
    role: "user", // Non-admin assigned advocate!
  });
  const unrelatedAdvocateCtx = makeStaffCtx({
    id: unrelatedAdvocateId,
    openId: unrelatedAdvocateOpenId,
    name: "Marcus Cole",
    email: "marcus.cole@waypointadvocates.com",
    role: "user", // Non-admin UNRELATED advocate!
  });

  beforeAll(async () => {
    await resetStaffAccessMemoryToDefaults();
    clearInMemoryFileVisibilityForTest();
    resetVaultScanOcrStoresForTests();
    resetRreAiPolicyStoreForTests();

    // Register non-admin assigned advocate profile with full case access
    await upsertStaffAccessProfile({
      userId: assignedAdvocateId,
      openId: assignedAdvocateOpenId,
      employeeId: "emp-elena-vance-scan-test",
      name: "Elena Vance",
      email: "elena.vance@waypointadvocates.com",
      primaryRole: "advocate",
      additionalRoles: [],
      isProtectedOwner: false,
      hasAdminAccess: false,
      isStaff: true,
      accountStatus: "active",
      modulePermissions: {},
      caseWorkspaceAccess: {
        files: "edit",
        compass: "edit",
        notes: "edit",
        meeting_workspace: "edit",
      },
      permissionOverrides: {},
    });

    // Register a second non-admin advocate who is NOT assigned to Maya Chen (Family A)
    await upsertStaffAccessProfile({
      userId: unrelatedAdvocateId,
      openId: unrelatedAdvocateOpenId,
      employeeId: "emp-marcus-cole-unrelated-test",
      name: "Marcus Cole",
      email: "marcus.cole@waypointadvocates.com",
      primaryRole: "advocate",
      additionalRoles: [],
      isProtectedOwner: false,
      hasAdminAccess: false,
      isStaff: true,
      accountStatus: "active",
      modulePermissions: {},
      caseWorkspaceAccess: {
        files: "edit",
        compass: "edit",
        notes: "edit",
        meeting_workspace: "edit",
      },
      permissionOverrides: {},
    });

    // Seed synthetic Family A (Lin Chen + student Maya Chen) and Family B (Priya Patel + Noah Patel)
    inMemoryContacts.set(familyAParentId, {
      id: familyAParentId,
      ownerId: assignedAdvocateId,
      firstName: "Lin",
      lastName: "Chen",
      email: "lin.chen@synthetic.test",
      contactType: "parent",
    });
    inMemoryContacts.set(familyAStudentId, {
      id: familyAStudentId,
      ownerId: assignedAdvocateId,
      firstName: "Maya",
      lastName: "Chen",
      parentContactId: familyAParentId,
      contactType: "student",
    });
    inMemoryContacts.set(familyBParentId, {
      id: familyBParentId,
      ownerId: assignedAdvocateId,
      firstName: "Priya",
      lastName: "Patel",
      email: "priya.patel@synthetic.test",
      contactType: "parent",
    });
    inMemoryContacts.set(familyBStudentId, {
      id: familyBStudentId,
      ownerId: assignedAdvocateId,
      firstName: "Noah",
      lastName: "Patel",
      parentContactId: familyBParentId,
      contactType: "student",
    });
  });

  beforeEach(() => {
    resetRreAiPolicyStoreForTests();
    resetVaultScanOcrStoresForTests();
    inMemoryVaultFiles.delete(familyAStudentId);
    inMemoryVaultFiles.delete(familyAParentId);
    inMemoryVaultFiles.delete(familyBStudentId);
    inMemoryVaultFiles.delete(familyBParentId);
  });

  afterEach(() => {
    resetRreAiPolicyStoreForTests();
  });

  it("1. Detects all 4 edges on an angled evaluation table photo, rejects desk glare, rectifies with projective homography without clipping small-print borders or blue signatures, and supports manual crop correction", () => {
    const { rgba, width, height, trueCorners } = renderSyntheticAngledEvaluationPagePhoto();

    // A. Automatic 4-edge paper detection on angled photo with overhead desk lamp glare
    const detected = detectDocumentCornersFromRgba(rgba, width, height, width, height, 0.04);
    expect(detected.isFallback).toBe(false);
    expect(detected.confidence).toBeGreaterThanOrEqual(0.45);
    expect(isConvexCornerQuad(detected.corners)).toBe(true);

    const dist = (a: { x: number; y: number }, b: { x: number; y: number }) =>
      Math.hypot(a.x - b.x, a.y - b.y);

    // Every corner must lock tightly to the actual paper edge (ignoring the top-left glare spot at (43,35)!)
    expect(dist(detected.corners.topLeft, trueCorners.topLeft)).toBeLessThan(22);
    expect(dist(detected.corners.topRight, trueCorners.topRight)).toBeLessThan(22);
    expect(dist(detected.corners.bottomRight, trueCorners.bottomRight)).toBeLessThan(22);
    expect(dist(detected.corners.bottomLeft, trueCorners.bottomLeft)).toBeLessThan(22);

    // B. Exact 3x3 projective homography warp + shadow-aware readability enhancement
    const outW = 400;
    const outH = 520;
    const warped = warpRgbaProjective(rgba, width, height, detected.corners, outW, outH);
    applyReadabilityEnhancementToRgba(warped, outW, outH);

    // Inspect small-print table borders near all 4 margins — verify ZERO clipping!
    const countDarkPixelsInRect = (
      buf: Uint8ClampedArray,
      x0: number,
      y0: number,
      x1: number,
      y1: number
    ) => {
      let dark = 0;
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const i = (y * outW + x) * 4;
          const lum = 0.299 * buf[i] + 0.587 * buf[i + 1] + 0.114 * buf[i + 2];
          if (lum < 135) dark++;
        }
      }
      return dark;
    };

    // Left table border (~x=20, y=100..400), right border (~x=380), top border (~y=26), bottom border (~y=494)
    expect(countDarkPixelsInRect(warped, 8, 120, 34, 400)).toBeGreaterThan(250);
    expect(countDarkPixelsInRect(warped, 366, 120, 392, 400)).toBeGreaterThan(250);
    expect(countDarkPixelsInRect(warped, 60, 12, 340, 42)).toBeGreaterThan(250);
    expect(countDarkPixelsInRect(warped, 60, 478, 340, 508)).toBeGreaterThan(250);

    // Verify shadow normalization brightened the shaded right-hand clean paper area
    const rightPaperIdx = (260 * outW + 340) * 4;
    const rightPaperLum =
      0.299 * warped[rightPaperIdx] +
      0.587 * warped[rightPaperIdx + 1] +
      0.114 * warped[rightPaperIdx + 2];
    expect(rightPaperLum).toBeGreaterThan(205);

    // Verify blue ink signature stroke preserved blue chroma (NOT washed out or binarized to pure gray/black!)
    let blueSignaturePixels = 0;
    for (let y = 410; y <= 465; y++) {
      for (let x = 215; x <= 355; x++) {
        const i = (y * outW + x) * 4;
        if (warped[i + 2] - warped[i] > 35) blueSignaturePixels++;
      }
    }
    expect(blueSignaturePixels).toBeGreaterThan(120);

    // C. Manual Crop Correction: intentionally clip the left margin inward (+75px), verify outer left border
    //    (in the lower half y=350..470 where only the outer table frame sits) disappears, then drag TL & BL
    //    corners back out via `clampCornerQuad` and re-warp to recover the clipped table border!
    const clippedQuad = clampCornerQuad(
      {
        topLeft: { x: trueCorners.topLeft.x + 75, y: trueCorners.topLeft.y },
        topRight: trueCorners.topRight,
        bottomRight: trueCorners.bottomRight,
        bottomLeft: { x: trueCorners.bottomLeft.x + 75, y: trueCorners.bottomLeft.y },
      },
      width,
      height
    );
    expect(isConvexCornerQuad(clippedQuad)).toBe(true);
    const clippedWarped = warpRgbaProjective(rgba, width, height, clippedQuad, outW, outH);
    const leftEdgeWhenClipped = countDarkPixelsInRect(clippedWarped, 10, 355, 34, 465);
    expect(leftEdgeWhenClipped).toBeLessThan(40);

    // Parent manually drags TL & BL handles outward to restore full page margins
    const correctedQuad = clampCornerQuad(trueCorners, width, height);
    const restoredWarped = warpRgbaProjective(rgba, width, height, correctedQuad, outW, outH);
    const leftEdgeAfterManualFix = countDarkPixelsInRect(restoredWarped, 10, 355, 34, 465);
    expect(leftEdgeAfterManualFix).toBeGreaterThan(200);

    // D. Live camera viewfinder `object-cover` mapping on iPhone Safari (390x844) & Android Chrome (412x915)
    const iphoneMapped = mapSensorQuadToCoverPercent(trueCorners, 1920, 1080, 390, 844);
    const androidMapped = mapSensorQuadToCoverPercent(trueCorners, 1920, 1080, 412, 915);
    expect(iphoneMapped.topRight.x).toBeGreaterThan(iphoneMapped.topLeft.x);
    expect(iphoneMapped.bottomLeft.y).toBeGreaterThan(iphoneMapped.topLeft.y);
    expect(androidMapped.topRight.x).toBeGreaterThan(androidMapped.topLeft.x);
    expect(androidMapped.bottomRight.y).toBeGreaterThan(androidMapped.topRight.y);
  });

  it("2. Compiles, chunk-uploads, OCR-indexes, and verifies 1-page, 20-page, 40-page, and 80-page synthetic IEPs with exact page count, order, and first/middle/last searchable text", async () => {
    const cases = [
      { pages: 1, title: "Maya Chen 1-Page Consent Letter", pad: 0 },
      { pages: 20, title: "Maya Chen 20-Page Psychoeducational Evaluation", pad: 1024 },
      { pages: 40, title: "Maya Chen 40-Page Annual IEP", pad: 4096 },
      // 80 pages × 16 KB padding ≈ 1.35 MB PDF -> spans 3 chunks of 512 KB, proving > 1 MB D1 chunked storage!
      { pages: 80, title: "Maya Chen 80-Page Comprehensive IEP Binder", pad: 16 * 1024 },
    ];

    for (const tc of cases) {
      const scanSessionId = `scan_${familyAStudentId}_e2e_${tc.pages}p`;
      const result = await runFullScanPipelineForPageCount({
        pageCount: tc.pages,
        studentContactId: familyAStudentId,
        uploaderUserId: familyAParentId,
        scanSessionId,
        baseTitle: tc.title,
        padPerPageBytes: tc.pad,
        batchSize: 20,
      });

      // Multi-chunk verification for the 80-page scan (> 1 MB total binary)
      if (tc.pages === 80) {
        expect(result.compiled.pdfBytes.byteLength).toBeGreaterThan(1024 * 1024);
        expect(result.totalChunks).toBeGreaterThanOrEqual(3);
      }

      // Server-confirmed handoff & OCR completion across ALL pages (zero 12-page truncation!)
      expect(result.finalized.deduplicated).toBe(false);
      expect(result.ocrState.ocrStatus).toBe("completed");
      expect(result.ocrState.searchablePdfReady).toBe(true);
      expect(result.ocrState.pageCount).toBe(tc.pages);
      expect(result.ocrState.ocrPagesCompleted).toBe(tc.pages);
      expect(result.ocrState.ocrPagesTotal).toBe(tc.pages);

      // Re-read saved binary from storage and verify real PDF page count + preserved scan images
      const savedPdfBuf = await readVaultScanBinary(result.ocrState.fileKey);
      expect(savedPdfBuf).not.toBeNull();
      const loadedPdf = await PDFDocument.load(savedPdfBuf!);
      expect(loadedPdf.getPageCount()).toBe(tc.pages);

      // Confirm visible page images are still intact inside the searchable PDF
      const extractedImages = await extractScannedPageJpegs(savedPdfBuf!, [
        1,
        Math.ceil(tc.pages / 2),
        tc.pages,
      ]);
      expect(extractedImages.totalPages).toBe(tc.pages);
      expect(extractedImages.jpegsByPage.has(1)).toBe(true);
      expect(extractedImages.jpegsByPage.has(tc.pages)).toBe(true);

      // Index the searchable PDF with `pdfjs-dist` (same engine advocates use for search/highlighting!)
      const indexed = await extractAndIndexPdfDocument({
        fileId: result.ocrState.fileId!,
        studentContactId: familyAStudentId,
        fileName: result.ocrState.fileName,
        pdfBuffer: savedPdfBuf!,
        forceReindex: true,
      });
      expect(indexed.pageCount).toBe(tc.pages);
      expect(indexed.readablePageCount).toBe(tc.pages);
      expect(indexed.overallStatus).toBe("complete");

      // Verify exact page order on first, middle, and last pages via embedded JPEG provenance tags
      const firstPage = indexed.pages[0];
      const midIdx = Math.ceil(tc.pages / 2) - 1;
      const midPage = indexed.pages[midIdx];
      const lastPage = indexed.pages[tc.pages - 1];

      expect(firstPage.extractedText).toContain(
        `SYNTH_TAG::P001_OF_${String(tc.pages).padStart(3, "0")}`
      );
      expect(midPage.extractedText).toContain(
        `SYNTH_TAG::P${String(midIdx + 1).padStart(3, "0")}_OF_${String(tc.pages).padStart(3, "0")}`
      );
      expect(lastPage.extractedText).toContain(
        `SYNTH_TAG::P${String(tc.pages).padStart(3, "0")}_OF_${String(tc.pages).padStart(3, "0")}`
      );

      // Search known printed IEP text on first, middle, and last pages via real search engine!
      const coverSearch = searchIndexedDocument(indexed, "ANNUAL REVIEW 2026");
      expect(coverSearch.hits.some((h) => h.pdfPageNumber === 1)).toBe(true);

      const midSearch = searchIndexedDocument(indexed, "PROCESSING SPEED INDEX 81");
      expect(midSearch.hits.some((h) => h.pdfPageNumber === Math.ceil(tc.pages / 2))).toBe(true);

      const lastSearch = searchIndexedDocument(indexed, "PROCEDURAL SAFEGUARDS SIGNATURE");
      expect(lastSearch.hits.some((h) => h.pdfPageNumber === tc.pages)).toBe(true);

      // Verify positioned text bounding boxes exist inside 0..100% page bounds
      expect(firstPage.textItems.length).toBeGreaterThan(0);
      for (const ti of firstPage.textItems) {
        expect(ti.box.x).toBeGreaterThanOrEqual(0);
        expect(ti.box.y).toBeGreaterThanOrEqual(0);
        expect(ti.box.width).toBeGreaterThan(0);
        expect(ti.box.height).toBeGreaterThan(0);
      }
    }
  }, 60000);

  it("3. Resumes an interrupted scan draft with exact page order and applies reorder, replace, and remove cleanly before compiling", async () => {
    // Simulate parent scanning 5 pages, then camera closes / app reloads from persisted session metadata
    const persistedPageBlobs = new Map<string, Uint8Array>();
    const initialIds = ["pg-1", "pg-2", "pg-3", "pg-4", "pg-5"];
    for (let i = 0; i < initialIds.length; i++) {
      persistedPageBlobs.set(
        initialIds[i],
        createTaggedSyntheticPageJpeg(`SYNTH_TAG::DRAFT_ORIG_${i + 1}`)
      );
    }

    const savedMeta: WaypointScanSessionMeta = {
      id: `draft_${familyAStudentId}`,
      sessionId: `scan_${familyAStudentId}_resume_test`,
      studentId: familyAStudentId,
      studentName: "Maya Chen",
      docTitle: "Resumed Speech Evaluation",
      category: "evaluations",
      pageIds: [...initialIds],
      pageMeta: {},
      annotations: {},
      stage: "review",
      savedAt: Date.now(),
    };

    // Simulate closing modal & restoring draft from serialized metadata
    const restoredMeta: WaypointScanSessionMeta = JSON.parse(JSON.stringify(savedMeta));
    expect(restoredMeta.pageIds).toEqual(["pg-1", "pg-2", "pg-3", "pg-4", "pg-5"]);

    // Parent reorders page 5 -> position 2 (index 1), replaces page 3 in place, and removes page 4
    const nextIds = [...restoredMeta.pageIds];
    const [movedPg5] = nextIds.splice(4, 1);
    nextIds.splice(1, 0, movedPg5); // [pg-1, pg-5, pg-2, pg-3, pg-4]
    persistedPageBlobs.set("pg-3", createTaggedSyntheticPageJpeg("SYNTH_TAG::DRAFT_REPLACED_3"));
    const removeIdx = nextIds.indexOf("pg-4");
    nextIds.splice(removeIdx, 1); // [pg-1, pg-5, pg-2, pg-3]

    const compiled = await compileSearchableScanPdf({
      pageCount: nextIds.length,
      baseTitle: restoredMeta.docTitle,
      getPageSource: async (idx) => ({
        id: nextIds[idx],
        imageBytes: persistedPageBlobs.get(nextIds[idx])!,
        mimeType: "image/jpeg",
      }),
    });

    const extracted = await extractScannedPageJpegs(compiled.pdfBytes, [1, 2, 3, 4]);
    expect(extracted.totalPages).toBe(4);
    expect(extractTagFromJpegBytes(extracted.jpegsByPage.get(1)![0])).toBe("SYNTH_TAG::DRAFT_ORIG_1");
    expect(extractTagFromJpegBytes(extracted.jpegsByPage.get(2)![0])).toBe("SYNTH_TAG::DRAFT_ORIG_5");
    expect(extractTagFromJpegBytes(extracted.jpegsByPage.get(3)![0])).toBe("SYNTH_TAG::DRAFT_ORIG_2");
    expect(extractTagFromJpegBytes(extracted.jpegsByPage.get(4)![0])).toBe("SYNTH_TAG::DRAFT_REPLACED_3");
  });

  it("4. Recovers from a failed mid-upload drop and retries finalization with ZERO duplicate files", async () => {
    const scanSessionId = `scan_${familyAStudentId}_retry_nodup`;
    const compiled = await compileSearchableScanPdf({
      pageCount: 6,
      baseTitle: "Progress Report Retry Test",
      getPageSource: async (idx) => ({
        id: `rp-${idx + 1}`,
        imageBytes: createTaggedSyntheticPageJpeg(`SYNTH_TAG::RETRY_P${idx + 1}`, 250 * 1024),
        mimeType: "image/jpeg",
      }),
    });

    // Split into 512 KB chunks (> 3 chunks)
    const CHUNK_SIZE = 512 * 1024;
    const totalChunks = Math.ceil(compiled.pdfBytes.byteLength / CHUNK_SIZE);
    expect(totalChunks).toBeGreaterThanOrEqual(3);

    // Upload chunk 0, then simulate connection drop before chunk 1
    await saveVaultScanChunk({
      scanSessionId,
      studentContactId: familyAStudentId,
      fileName: compiled.fileName,
      chunkIndex: 0,
      totalChunks,
      totalBytes: compiled.pdfBytes.byteLength,
      bytes: compiled.pdfBytes.subarray(0, CHUNK_SIZE),
    });

    // Calling finalize prematurely while chunks 1..N-1 are missing MUST fail loudly, not save a corrupt file!
    await expect(
      finalizeVaultScanSession({
        scanSessionId,
        studentContactId: familyAStudentId,
        uploaderUserId: familyAParentId,
        isAdminOrStaff: false,
        fileName: compiled.fileName,
        fileSize: compiled.pdfBytes.byteLength,
        pageCount: 6,
        uploadMode: "chunked",
        totalChunks,
      })
    ).rejects.toThrow(/Missing upload chunk|could not be verified|Incomplete chunked upload/i);

    // Parent taps "Retry Save": uploads remaining chunks 1..totalChunks-1 (skipping already-saved chunk 0!)
    for (let i = 1; i < totalChunks; i++) {
      const start = i * CHUNK_SIZE;
      const end = Math.min(compiled.pdfBytes.byteLength, start + CHUNK_SIZE);
      await saveVaultScanChunk({
        scanSessionId,
        studentContactId: familyAStudentId,
        fileName: compiled.fileName,
        chunkIndex: i,
        totalChunks,
        totalBytes: compiled.pdfBytes.byteLength,
        bytes: compiled.pdfBytes.subarray(start, end),
      });
    }

    // First finalize succeeds
    const first = await finalizeVaultScanSession({
      scanSessionId,
      studentContactId: familyAStudentId,
      uploaderUserId: familyAParentId,
      isAdminOrStaff: false,
      fileName: compiled.fileName,
      fileSize: compiled.pdfBytes.byteLength,
      pageCount: 6,
      uploadMode: "chunked",
      totalChunks,
    });
    expect(first.deduplicated).toBe(false);
    expect(first.session.fileId).toBeGreaterThan(0);

    // Duplicate finalize retry (e.g., parent tapped retry after response dropped) returns exact same fileId!
    const retry = await finalizeVaultScanSession({
      scanSessionId,
      studentContactId: familyAStudentId,
      uploaderUserId: familyAParentId,
      isAdminOrStaff: false,
      fileName: compiled.fileName,
      fileSize: compiled.pdfBytes.byteLength,
      pageCount: 6,
      uploadMode: "chunked",
      totalChunks,
    });
    expect(retry.deduplicated).toBe(true);
    expect(retry.session.fileId).toBe(first.session.fileId);

    // Vault must contain ONLY ONE record for this fileKey
    const vaultFiles = inMemoryVaultFiles.get(familyAStudentId) || [];
    const matching = vaultFiles.filter((f: any) => f.fileKey === first.session.fileKey);
    expect(matching.length).toBe(1);
  });

  it("5. Retains the saved PDF if OCR fails mid-document, checkpoints completed pages, and succeeds on retry without duplicating the file", async () => {
    const scanSessionId = `scan_${familyAStudentId}_ocr_fail_retry`;
    const compiled = await compileSearchableScanPdf({
      pageCount: 5,
      baseTitle: "Behavior Intervention Plan",
      getPageSource: async (idx) => ({
        id: `bip-${idx + 1}`,
        imageBytes: createTaggedSyntheticPageJpeg(`SYNTH_TAG::BIP_P${idx + 1}`),
        mimeType: "image/jpeg",
      }),
    });

    await saveVaultScanChunk({
      scanSessionId,
      studentContactId: familyAStudentId,
      fileName: compiled.fileName,
      chunkIndex: 0,
      totalChunks: 1,
      totalBytes: compiled.pdfBytes.byteLength,
      bytes: compiled.pdfBytes,
    });

    const fin = await finalizeVaultScanSession({
      scanSessionId,
      studentContactId: familyAStudentId,
      uploaderUserId: familyAParentId,
      isAdminOrStaff: false,
      fileName: compiled.fileName,
      fileSize: compiled.pdfBytes.byteLength,
      pageCount: 5,
      uploadMode: "chunked",
      totalChunks: 1,
    });

    // Inject transient OCR error on page 3
    const pagesAttemptedFirstRun: number[] = [];
    const failedState = await processVaultScanOcrJob(scanSessionId, {
      batchSize: 10,
      ocrPageExtractor: async (_img, pageNumber) => {
        pagesAttemptedFirstRun.push(pageNumber);
        if (pageNumber === 3) {
          throw new Error("Simulated transient OCR vision timeout on page 3");
        }
        return {
          pageNumber,
          text: `BIP Page ${pageNumber} Behavioral Support Strategy`,
          lines: [
            {
              text: `BIP Page ${pageNumber} Behavioral Support Strategy`,
              xPct: 6,
              yPct: 12,
              wPct: 80,
              hPct: 2.5,
            },
          ],
        };
      },
    });

    expect(failedState.ocrStatus).toBe("failed");
    expect(failedState.ocrPagesCompleted).toBe(2); // Pages 1 & 2 checkpointed!
    expect(failedState.ocrErrorMessage).toContain("timeout on page 3");

    // Verify original scanned PDF is STILL completely intact and readable despite OCR failure!
    const intactPdf = await readVaultScanBinary(fin.session.fileKey);
    expect(intactPdf).not.toBeNull();
    expect((await PDFDocument.load(intactPdf!)).getPageCount()).toBe(5);

    // Retry OCR: MUST resume from page 3 (never wasting credits re-OCR'ing pages 1 & 2!)
    const pagesAttemptedOnRetry: number[] = [];
    const recovered = await processVaultScanOcrJob(scanSessionId, {
      batchSize: 10,
      forceRetry: true,
      ocrPageExtractor: async (_img, pageNumber) => {
        pagesAttemptedOnRetry.push(pageNumber);
        return {
          pageNumber,
          text: `BIP Page ${pageNumber} Behavioral Support Strategy Recovered`,
          lines: [
            {
              text: `BIP Page ${pageNumber} Behavioral Support Strategy Recovered`,
              xPct: 6,
              yPct: 12,
              wPct: 82,
              hPct: 2.5,
            },
          ],
        };
      },
    });

    expect(pagesAttemptedOnRetry).toEqual([3, 4, 5]);
    expect(recovered.ocrStatus).toBe("completed");
    expect(recovered.searchablePdfReady).toBe(true);
    expect(recovered.ocrPagesCompleted).toBe(5);
    expect(recovered.fileId).toBe(fin.session.fileId);
  });

  it("6. Respects Local-Only AI privacy mode (fails closed with ZERO cloud OCR calls) and completes via Waypoint's authenticated local worker protocol", async () => {
    await updateRreAiPolicyConfig({
      aiRoutingMode: "local_only_ai",
      capabilityRouting: {
        ocr: "local_worker",
        embeddings: "local_worker",
        extraction: "local_worker",
        inference: "local_worker",
        document_analysis: "local_worker",
        telemetry: "internal_non_pii_only",
      },
    });

    const scanSessionId = `scan_${familyAStudentId}_local_only_test`;
    const compiled = await compileSearchableScanPdf({
      pageCount: 3,
      baseTitle: "Confidential Neuropsych Eval",
      getPageSource: async (idx) => ({
        id: `loc-${idx + 1}`,
        imageBytes: createTaggedSyntheticPageJpeg(`SYNTH_TAG::LOCAL_P${idx + 1}`),
        mimeType: "image/jpeg",
      }),
    });

    await saveVaultScanChunk({
      scanSessionId,
      studentContactId: familyAStudentId,
      fileName: compiled.fileName,
      chunkIndex: 0,
      totalChunks: 1,
      totalBytes: compiled.pdfBytes.byteLength,
      bytes: compiled.pdfBytes,
    });

    const fin = await finalizeVaultScanSession({
      scanSessionId,
      studentContactId: familyAStudentId,
      uploaderUserId: familyAParentId,
      isAdminOrStaff: false,
      fileName: compiled.fileName,
      fileSize: compiled.pdfBytes.byteLength,
      pageCount: 3,
      category: "evaluations",
      uploadMode: "chunked",
      totalChunks: 1,
    });

    // Must immediately queue for local worker — NEVER cloud!
    expect(fin.session.ocrStatus).toBe("awaiting_local_worker");
    expect(fin.session.ocrProvider).toBe("local_worker");

    // Verify background cloud tick skips local-only jobs completely (0 cloud calls!)
    let cloudCalls = 0;
    const processedCount = await processPendingVaultScanOcrJobs(5, 6);
    expect(processedCount).toBe(0);

    const failClosedState = await processVaultScanOcrJob(scanSessionId, {
      ocrPageExtractor: async (_img, pageNumber) => {
        cloudCalls++;
        return { pageNumber, text: "SHOULD_NEVER_RUN", lines: [] };
      },
    });
    expect(cloudCalls).toBe(0);
    expect(failClosedState.ocrStatus).toBe("awaiting_local_worker");

    // Outbound authenticated local worker claims job & posts recognized pages
    const claimed = await claimNextLocalScanOcrJob();
    expect(claimed).not.toBeNull();
    expect(claimed!.scanSessionId).toBe(scanSessionId);
    expect(claimed!.pageCount).toBe(3);

    const completed = await completeLocalScanOcrJob({
      scanSessionId,
      pageOcr: [1, 2, 3].map((p) => ({
        pageNumber: p,
        text: `LOCAL ONLY WORKER RECOGNIZED PAGE ${p} — CONFIDENTIAL EVALUATION`,
        lines: [
          {
            text: `LOCAL ONLY WORKER RECOGNIZED PAGE ${p} — CONFIDENTIAL EVALUATION`,
            xPct: 6,
            yPct: 16,
            wPct: 84,
            hPct: 2.5,
          },
        ],
      })),
    });

    expect(completed.ocrStatus).toBe("completed");
    expect(completed.ocrProvider).toBe("local_worker");
    expect(completed.searchablePdfReady).toBe(true);

    // Confirm PDF is now genuinely searchable via pdfjs-dist!
    const localSearchableBuf = await readVaultScanBinary(completed.fileKey);
    const indexed = await extractAndIndexPdfDocument({
      fileId: completed.fileId!,
      studentContactId: familyAStudentId,
      fileName: completed.fileName,
      pdfBuffer: localSearchableBuf!,
      forceReindex: true,
    });
    const localSearch = searchIndexedDocument(indexed, "LOCAL ONLY WORKER RECOGNIZED PAGE 3");
    expect(localSearch.hits.length).toBeGreaterThan(0);
  });

  it("7. Completes Parent Vault -> Assigned Non-Admin Advocate Case handoff for the exact same searchable PDF while blocking cross-family and unauthenticated access", async () => {
    const scanSessionId = `scan_${familyAStudentId}_handoff_check`;
    const run = await runFullScanPipelineForPageCount({
      pageCount: 4,
      studentContactId: familyAStudentId,
      uploaderUserId: familyAParentId,
      scanSessionId,
      baseTitle: "Maya Chen 2026 IEP Handoff",
      batchSize: 10,
    });

    const parentACaller = appRouter.createCaller(parentACtx);
    const parentBCaller = appRouter.createCaller(parentBCtx);
    const advocateCaller = appRouter.createCaller(advocateCtx);

    // A. Parent Vault sees exact saved file with pageCount & Searchable PDF status
    const parentVault = await parentACaller.clientFiles.listVault({
      studentId: familyAStudentId,
    });
    const parentEntry = parentVault.find((f: any) => f.fileKey === run.ocrState.fileKey);
    expect(parentEntry).toBeDefined();
    expect(parentEntry.id).toBe(run.ocrState.fileId);
    expect(parentEntry.pageCount).toBe(4);
    expect(parentEntry.ocrStatus).toBe("completed");
    expect(parentEntry.searchablePdfReady).toBe(true);

    // B. Assigned Non-Admin Advocate opens the student's Case Document Vault Mirror (`listForCase`)
    //    and sees the EXACT SAME fileId, fileUrl, pageCount, and searchable status!
    const advocateVault = await advocateCaller.clientFiles.listForCase({
      clientId: familyAStudentId,
    });
    const advocateEntry = advocateVault.find((f: any) => f.fileKey === run.ocrState.fileKey);
    expect(advocateEntry).toBeDefined();
    expect(advocateEntry.id).toBe(parentEntry.id);
    expect(advocateEntry.fileUrl).toBe(parentEntry.fileUrl);
    expect(advocateEntry.pageCount).toBe(4);
    expect(advocateEntry.searchablePdfReady).toBe(true);

    // C. Advocate case document binary resolver (used by Records Review Engine & Meeting Workspace)
    //    loads the exact same searchable PDF bytes!
    const resolvedBinary = await resolveStudentVaultFileBinary({
      studentContactId: familyAStudentId,
      fileId: advocateEntry.id,
      fileKey: advocateEntry.fileKey,
      fileUrl: advocateEntry.fileUrl,
    });
    expect(resolvedBinary).not.toBeNull();
    const advocatePdfDoc = await PDFDocument.load(resolvedBinary!.buffer);
    expect(advocatePdfDoc.getPageCount()).toBe(4);

    // D. Live scan status endpoint works for both owning parent & assigned advocate
    const parentStatus = await parentACaller.clientFiles.getScanStatus({ scanSessionId });
    const advocateStatus = await advocateCaller.clientFiles.getScanStatus({
      fileId: advocateEntry.id,
    });
    expect(parentStatus?.searchablePdfReady).toBe(true);
    expect(parentStatus?.accessibleToAdvocate).toBe(true);
    expect(advocateStatus?.fileUrl).toBe(parentStatus?.fileUrl);

    // D2. Unrelated non-admin advocate (Marcus Cole) is STRICTLY BLOCKED across vault, status, OCR retry, upload & /storage/*!
    const unrelatedCaller = appRouter.createCaller(unrelatedAdvocateCtx);
    await expect(
      unrelatedCaller.clientFiles.listForCase({ clientId: familyAStudentId })
    ).rejects.toThrow(/not assigned|FORBIDDEN/i);
    await expect(
      unrelatedCaller.clientFiles.listVault({ studentId: familyAStudentId })
    ).rejects.toThrow(/not assigned|FORBIDDEN/i);
    await expect(
      unrelatedCaller.clientFiles.getScanStatus({ scanSessionId })
    ).rejects.toThrow(/not assigned|FORBIDDEN/i);
    await expect(
      unrelatedCaller.clientFiles.retryScanOcr({ scanSessionId })
    ).rejects.toThrow(/not assigned|FORBIDDEN/i);

    const assignedStorageRes = await authorizeStorageKeyAccess(
      { headers: {}, user: advocateCtx.user },
      {},
      run.ocrState.fileKey
    );
    expect(assignedStorageRes.status).toBe(200);

    const unrelatedStorageRes = await authorizeStorageKeyAccess(
      { headers: {}, user: unrelatedAdvocateCtx.user },
      {},
      run.ocrState.fileKey
    );
    expect(unrelatedStorageRes.status).toBe(403);

    const unrelatedUploadRes = await authorizeFileUploadRequest(
      { headers: {}, user: unrelatedAdvocateCtx.user },
      {},
      { targetContactId: familyAStudentId }
    );
    expect(unrelatedUploadRes.status).toBe(403);

    // E. Cross-family isolation: Parent B CANNOT inspect or retry Family A's scan!
    await expect(
      parentBCaller.clientFiles.getScanStatus({ scanSessionId })
    ).rejects.toThrow(/FORBIDDEN|access|unauthorized|not authorized/i);

    await expect(
      parentBCaller.clientFiles.retryScanOcr({ scanSessionId })
    ).rejects.toThrow(/FORBIDDEN|access|unauthorized|not authorized/i);

    // F. Worker `/storage/*` endpoint rejects unauthenticated downloads (401)
    const unauthStorageResp = await worker.fetch(
      new Request(`https://crm.waypointadvocates.com/storage/${run.ocrState.fileKey}`),
      {} as any,
      {} as any
    );
    expect(unauthStorageResp.status).toBe(401);

    // G. Low-RAM JPEG stream locator finds exact 4 JPEGs without PDFDocument.load, and HMAC step tokens fail closed
    const fastJpegs = locateScannerJpegsInPdf(resolvedBinary!.buffer);
    expect(fastJpegs.length).toBe(4);
    const stepTok = signScanOcrStepToken(scanSessionId);
    expect(stepTok).toBeTruthy();
    expect(verifyScanOcrStepToken(scanSessionId, stepTok)).toBe(true);
    expect(verifyScanOcrStepToken("other_session_id", stepTok)).toBe(false);
    expect(verifyScanOcrStepToken(scanSessionId, "tampered.token")).toBe(false);

    // Confirm session record stored cleanly
    const finalRecord = await getVaultScanSessionById(scanSessionId);
    expect(finalRecord?.searchablePdfReady).toBe(true);
  });
});
