/**
 * Waypoint Vault Resilient Scanned PDF Upload Client
 *
 * Uploads 1- to 80+ page scanned PDFs cleanly to the student's Document Vault with:
 *  1. Direct-to-R2 presigned PUT when R2 is configured & reachable (zero Cloudflare Worker RAM load!)
 *  2. Automatic seamless fallback to resumable 512 KB chunked binary upload (`/api/files/scan-upload/chunk`)
 *     so local dev, Staging, and flaky mobile LTE networks never blow D1's 1 MB row limit or lose progress!
 *  3. Stable `scanSessionId` idempotency key so retries NEVER create duplicate Document Vault entries!
 */

import type { ScanUploadCheckpoint } from "./waypointScanStorage";

export const SCAN_UPLOAD_CHUNK_BYTES = 512 * 1024; // 512 KB (~682 KB base64 — safely under D1's 1 MB limit)

export type ScanOcrStatus =
  | "queued"
  | "running"
  | "completed"
  | "failed"
  | "awaiting_local_worker";

export interface FinalizedVaultScanResult {
  fileId: number;
  scanSessionId: string;
  fileName: string;
  fileUrl: string;
  fileKey: string;
  fileSize: number;
  pageCount: number;
  category: string;
  documentType: string;
  ocrStatus: ScanOcrStatus;
  ocrProvider: string;
  ocrPagesCompleted: number;
  ocrPagesTotal: number;
  ocrErrorMessage: string | null;
  searchablePdfReady: boolean;
  accessibleToAdvocate?: boolean;
  storagePath?: string;
  deduplicated: boolean;
}

export interface UploadScannedPdfParams {
  pdfBytes: Uint8Array;
  scanSessionId: string;
  studentId: number;
  fileName: string;
  pageCount: number;
  category: string;
  documentType?: string;
  checkpoint?: ScanUploadCheckpoint;
  onCheckpointUpdate?: (cp: ScanUploadCheckpoint) => void;
  onProgress?: (pct: number, label: string) => void;
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {};
  try {
    const clerk = (typeof window !== "undefined" ? (window as any).Clerk : null);
    if (clerk?.session && typeof clerk.session.getToken === "function") {
      const token = await clerk.session.getToken();
      if (token) {
        headers["Authorization"] = `Bearer ${token}`;
      }
    }
  } catch {}
  try {
    const portalToken =
      typeof localStorage !== "undefined" ? localStorage.getItem("portal_session_token") : null;
    if (portalToken) {
      headers["x-portal-token"] = portalToken;
    }
  } catch {}
  return headers;
}

/**
 * Uploads the finished PDF using R2 presigned PUT (if configured & CORS succeeds)
 * or resumable 512 KB binary chunks, then atomically finalizes the student's vault record.
 */
export async function uploadScannedPdfToVault(
  params: UploadScannedPdfParams
): Promise<FinalizedVaultScanResult> {
  const {
    pdfBytes,
    scanSessionId,
    studentId,
    fileName,
    pageCount,
    category,
    documentType,
    checkpoint,
    onCheckpointUpdate,
    onProgress,
  } = params;

  const authHeaders = await getAuthHeaders();
  const totalBytes = pdfBytes.byteLength;

  // Step 1: Try Direct-to-R2 presigned PUT first (optimal for 20-80 page PDFs on Cloudflare Workers!)
  let uploadedViaR2 = false;
  let r2FileKey = checkpoint?.uploadMode === "r2_presign" ? checkpoint.fileKey : undefined;
  let r2FileUrl = checkpoint?.uploadMode === "r2_presign" ? checkpoint.fileUrl : undefined;

  if (!r2FileKey && checkpoint?.uploadMode !== "chunked") {
    try {
      onProgress?.(10, "Requesting secure vault upload link...");
      const presignRes = await fetch("/api/files/presign", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders,
        },
        body: JSON.stringify({
          clientId: studentId,
          studentContactId: studentId,
          fileName,
          fileSize: totalBytes,
          scanSessionId,
        }),
      });

      if (presignRes.ok) {
        const presignJson = (await presignRes.json()) as {
          uploadUrl?: string;
          fileKey?: string;
          fileUrl?: string;
        };
        if (presignJson.uploadUrl && presignJson.fileKey) {
          onProgress?.(25, `Uploading ${pageCount}-page PDF directly to encrypted vault...`);
          const putRes = await fetch(presignJson.uploadUrl, {
            method: "PUT",
            headers: {
              "Content-Type": "application/pdf",
            },
            body: new Blob([pdfBytes as any], { type: "application/pdf" }),
          });
          if (putRes.ok) {
            uploadedViaR2 = true;
            r2FileKey = presignJson.fileKey;
            r2FileUrl = presignJson.fileUrl || `/storage/${presignJson.fileKey}`;
            onCheckpointUpdate?.({
              uploadMode: "r2_presign",
              fileKey: r2FileKey,
              fileUrl: r2FileUrl,
              lastError: null,
            });
            onProgress?.(85, "Confirming document in student vault...");
          }
        }
      }
    } catch {
      // Fall through cleanly to resumable 512 KB chunked binary upload
    }
  } else if (r2FileKey) {
    uploadedViaR2 = true;
  }

  // Step 2: Resumable 512 KB chunked binary upload (works in local dev, Staging, and fallback without R2!)
  const totalChunks = Math.max(1, Math.ceil(totalBytes / SCAN_UPLOAD_CHUNK_BYTES));
  let finalFileKey = r2FileKey;

  if (!uploadedViaR2) {
    const alreadyUploaded = new Set<number>(
      checkpoint?.uploadMode === "chunked" && checkpoint.totalChunks === totalChunks
        ? checkpoint.uploadedChunkIndices || []
        : []
    );

    for (let idx = 0; idx < totalChunks; idx++) {
      if (alreadyUploaded.has(idx)) {
        const pct = Math.round(15 + ((idx + 1) / totalChunks) * 70);
        onProgress?.(pct, `Resuming upload (part ${idx + 1} of ${totalChunks})...`);
        continue;
      }

      const start = idx * SCAN_UPLOAD_CHUNK_BYTES;
      const end = Math.min(totalBytes, start + SCAN_UPLOAD_CHUNK_BYTES);
      const chunkSlice = pdfBytes.subarray(start, end);

      const pct = Math.round(15 + (idx / totalChunks) * 70);
      onProgress?.(
        pct,
        totalChunks > 1
          ? `Uploading part ${idx + 1} of ${totalChunks} (${pageCount} pages)...`
          : `Uploading ${pageCount}-page PDF to vault...`
      );

      let lastErr: Error | null = null;
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const qs = new URLSearchParams({
            scanSessionId,
            studentId: String(studentId),
            chunkIndex: String(idx),
            totalChunks: String(totalChunks),
            totalBytes: String(totalBytes),
            fileName,
          });
          const chunkRes = await fetch(`/api/files/scan-upload/chunk?${qs.toString()}`, {
            method: "POST",
            credentials: "include",
            headers: {
              "Content-Type": "application/octet-stream",
              ...authHeaders,
            },
            body: new Blob([chunkSlice as any], { type: "application/octet-stream" }),
          });
          if (!chunkRes.ok) {
            const errBody = await chunkRes.json().catch(() => ({}));
            throw new Error(
              (errBody as any)?.error || `Upload interrupted at part ${idx + 1} (HTTP ${chunkRes.status})`
            );
          }
          const chunkJson = (await chunkRes.json().catch(() => ({}))) as { fileKey?: string };
          if (chunkJson.fileKey) finalFileKey = chunkJson.fileKey;
          lastErr = null;
          break;
        } catch (err: any) {
          lastErr = err instanceof Error ? err : new Error(String(err));
          if (attempt < 2) {
            await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
          }
        }
      }

      if (lastErr) {
        onCheckpointUpdate?.({
          uploadMode: "chunked",
          fileKey: finalFileKey,
          totalChunks,
          uploadedChunkIndices: Array.from(alreadyUploaded),
          lastError: lastErr.message,
        });
        throw lastErr;
      }

      alreadyUploaded.add(idx);
      onCheckpointUpdate?.({
        uploadMode: "chunked",
        fileKey: finalFileKey,
        totalChunks,
        uploadedChunkIndices: Array.from(alreadyUploaded),
        lastError: null,
      });
    }
  }

  // Step 3: Idempotent Finalize — registers ONE client_files row + starts privacy-aware OCR
  onProgress?.(90, "Saving to student’s Document Vault and notifying advocate...");
  const completeRes = await fetch("/api/files/scan-upload/complete", {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders,
    },
    body: JSON.stringify({
      scanSessionId,
      studentId,
      fileName,
      fileKey: finalFileKey,
      fileUrl: r2FileUrl,
      fileSize: totalBytes,
      pageCount,
      category,
      documentType,
      uploadMode: uploadedViaR2 ? "r2_presign" : "chunked",
      totalChunks: uploadedViaR2 ? 0 : totalChunks,
    }),
  });

  if (!completeRes.ok) {
    const errBody = await completeRes.json().catch(() => ({}));
    throw new Error(
      (errBody as any)?.error || `Could not complete vault save (HTTP ${completeRes.status})`
    );
  }

  const finalized = (await completeRes.json()) as FinalizedVaultScanResult;
  onProgress?.(100, "Saved to Document Vault");
  return finalized;
}
