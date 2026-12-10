/**
 * Waypoint Scan Incremental Offline & Draft Storage (IndexedDB v2)
 *
 * Designed for 1- to 80+ page IEP scans on mobile Safari and Android Chrome:
 *  - `scan_sessions` store (keyPath: `studentId`): lightweight metadata ONLY (~2 KB even for 80 pages),
 *    holding `sessionId` (idempotency key), ordered `pageIds[]`, per-page metadata, annotations,
 *    and chunk upload resume checkpoints.
 *  - `scan_pages` store (keyPath: `id`): ONE row per captured page storing binary `Blob`s
 *    (`processedBlob`, `thumbBlob`, optional `originalBlob`) — NEVER rewriting all 80 pages on each
 *    capture and NEVER keeping 80 full-resolution base64 strings in React state!
 *  - Automatically migrates any legacy v1 drafts cleanly.
 */

import type { CornerQuad } from "./scannerEngine";

export interface DocumentAnnotation {
  id: string;
  type: "check" | "text" | "date" | "initials" | "signature";
  x: number; // percentage (0-100)
  y: number; // percentage (0-100)
  width?: number; // percentage
  height?: number; // percentage
  content?: string; // text string or dataUrl for signature
  fontSize?: number;
}

/** Legacy page shape preserved for backward compatibility (e.g., Fill & Sign / unit tests). */
export interface WaypointScanPageDraft {
  id: string;
  dataUrl: string;
  originalDataUrl?: string;
  rotation: number;
  timestamp: number;
}

export interface ScanPageMetadata {
  id: string;
  rotation: number;
  width: number;
  height: number;
  byteSize: number;
  enhanced: boolean;
  hasOriginal: boolean;
  corners?: CornerQuad;
  timestamp: number;
}

export interface ScanPageBlobRecord {
  id: string;
  studentId: number;
  sessionId: string;
  processedBlob: Blob;
  thumbBlob?: Blob;
  originalBlob?: Blob | null;
  width: number;
  height: number;
  rotation: number;
  enhanced: boolean;
  corners?: CornerQuad;
  updatedAt: number;
}

export interface ScanUploadCheckpoint {
  uploadMode?: "r2_presign" | "chunked";
  fileKey?: string;
  fileUrl?: string;
  totalChunks?: number;
  uploadedChunkIndices?: number[];
  lastError?: string | null;
}

export interface WaypointScanSessionMeta {
  id: string;
  sessionId: string; // Stable UUID idempotency key for zero-duplicate server handoff
  studentId: number;
  studentName?: string;
  docTitle: string;
  category: string;
  documentType?: string;
  pageIds: string[];
  pageMeta: Record<string, ScanPageMetadata>;
  annotations: Record<string, DocumentAnnotation[]>;
  stage: "get" | "review" | "fill-sign" | "finish";
  uploadCheckpoint?: ScanUploadCheckpoint;
  savedAt: number;
}

/** Legacy v1 single-row draft interface kept for compatibility. */
export interface WaypointScanDraft {
  id: string;
  studentId: number;
  studentName?: string;
  docTitle: string;
  category: string;
  pages: WaypointScanPageDraft[];
  annotations: Record<string, DocumentAnnotation[]>;
  stage: "get" | "review" | "fill-sign" | "finish";
  savedAt: number;
}

const DB_NAME = "WaypointScanDB";
const DB_VERSION = 2;
const LEGACY_STORE_NAME = "scan_drafts";
const SESSIONS_STORE = "scan_sessions";
const PAGES_STORE = "scan_pages";

export function generateScanSessionId(studentId: number): string {
  const rand =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID().replace(/-/g, "").slice(0, 16)
      : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  return `scan_${studentId}_${rand}`;
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !window.indexedDB) {
      reject(new Error("IndexedDB is not supported"));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(LEGACY_STORE_NAME)) {
        db.createObjectStore(LEGACY_STORE_NAME, { keyPath: "studentId" });
      }
      if (!db.objectStoreNames.contains(SESSIONS_STORE)) {
        db.createObjectStore(SESSIONS_STORE, { keyPath: "studentId" });
      }
      if (!db.objectStoreNames.contains(PAGES_STORE)) {
        const pagesStore = db.createObjectStore(PAGES_STORE, { keyPath: "id" });
        pagesStore.createIndex("by_student", "studentId", { unique: false });
      }
    };

    request.onsuccess = (event) => {
      resolve((event.target as IDBOpenDBRequest).result);
    };

    request.onerror = (event) => {
      reject((event.target as IDBOpenDBRequest).error);
    };
  });
}

// ── Incremental Session & Per-Page Blob API (v2) ─────────────────────────────

export async function saveScanSessionMeta(session: WaypointScanSessionMeta): Promise<void> {
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction([SESSIONS_STORE], "readwrite");
      const store = tx.objectStore(SESSIONS_STORE);
      const req = store.put({
        ...session,
        savedAt: Date.now(),
      });
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn("[WaypointScanStorage] Failed to save session metadata:", err);
  }
}

export async function getScanSessionMeta(
  studentId: number
): Promise<WaypointScanSessionMeta | null> {
  try {
    const db = await openDB();
    const session = await new Promise<WaypointScanSessionMeta | null>((resolve, reject) => {
      const tx = db.transaction([SESSIONS_STORE], "readonly");
      const req = tx.objectStore(SESSIONS_STORE).get(studentId);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
    if (session && Array.isArray(session.pageIds) && session.pageIds.length > 0) {
      return session;
    }

    // Automatic transparent migration from legacy v1 `scan_drafts` if present
    const legacy = await getScanDraft(studentId);
    if (legacy && Array.isArray(legacy.pages) && legacy.pages.length > 0) {
      const sessionId = generateScanSessionId(studentId);
      const pageIds: string[] = [];
      const pageMeta: Record<string, ScanPageMetadata> = {};
      for (const lp of legacy.pages) {
        const blob = dataUrlToSafeBlob(lp.dataUrl);
        const origBlob = lp.originalDataUrl ? dataUrlToSafeBlob(lp.originalDataUrl) : null;
        await putScanPageRecord({
          id: lp.id,
          studentId,
          sessionId,
          processedBlob: blob,
          thumbBlob: blob,
          originalBlob: origBlob,
          width: 1200,
          height: 1600,
          rotation: lp.rotation || 0,
          enhanced: true,
          updatedAt: lp.timestamp || Date.now(),
        });
        pageIds.push(lp.id);
        pageMeta[lp.id] = {
          id: lp.id,
          rotation: lp.rotation || 0,
          width: 1200,
          height: 1600,
          byteSize: blob.size,
          enhanced: true,
          hasOriginal: Boolean(origBlob),
          timestamp: lp.timestamp || Date.now(),
        };
      }
      const migrated: WaypointScanSessionMeta = {
        id: `session-${studentId}`,
        sessionId,
        studentId,
        studentName: legacy.studentName,
        docTitle: legacy.docTitle || "Scanned Document",
        category: legacy.category || "ieps-504s",
        pageIds,
        pageMeta,
        annotations: legacy.annotations || {},
        stage: legacy.stage === "finish" ? "review" : legacy.stage,
        savedAt: legacy.savedAt || Date.now(),
      };
      await saveScanSessionMeta(migrated);
      await clearLegacyScanDraft(studentId);
      return migrated;
    }
    return null;
  } catch (err) {
    console.warn("[WaypointScanStorage] Failed to load session metadata:", err);
    return null;
  }
}

export async function putScanPageRecord(record: ScanPageBlobRecord): Promise<void> {
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction([PAGES_STORE], "readwrite");
      const req = tx.objectStore(PAGES_STORE).put({
        ...record,
        updatedAt: Date.now(),
      });
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn("[WaypointScanStorage] Failed to persist scan page blob:", err);
  }
}

export async function getScanPageRecord(pageId: string): Promise<ScanPageBlobRecord | null> {
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction([PAGES_STORE], "readonly");
      const req = tx.objectStore(PAGES_STORE).get(pageId);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn("[WaypointScanStorage] Failed to read scan page blob:", err);
    return null;
  }
}

export async function deleteScanPageRecord(pageId: string): Promise<void> {
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction([PAGES_STORE], "readwrite");
      const req = tx.objectStore(PAGES_STORE).delete(pageId);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn("[WaypointScanStorage] Failed to delete scan page blob:", err);
  }
}

export async function clearScanSession(studentId: number): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([SESSIONS_STORE, PAGES_STORE, LEGACY_STORE_NAME], "readwrite");
      tx.objectStore(SESSIONS_STORE).delete(studentId);
      tx.objectStore(LEGACY_STORE_NAME).delete(studentId);

      const pagesStore = tx.objectStore(PAGES_STORE);
      const index = pagesStore.index("by_student");
      const cursorReq = index.openCursor(IDBKeyRange.only(studentId));
      cursorReq.onsuccess = () => {
        const cursor = cursorReq.result;
        if (cursor) {
          cursor.delete();
          cursor.continue();
        }
      };

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn("[WaypointScanStorage] Failed to clear scan session:", err);
  }
}

function dataUrlToSafeBlob(dataUrl: string): Blob {
  const parts = dataUrl.split(",");
  const header = parts[0] || "";
  const mimeMatch = header.match(/data:([^;]+);base64/i);
  const mime = mimeMatch ? mimeMatch[1] : "image/jpeg";
  const binary = atob(parts.length > 1 ? parts[1] : parts[0]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

// ── Legacy v1 API (preserved cleanly for any external caller) ────────────────

export async function saveScanDraft(draft: WaypointScanDraft): Promise<void> {
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction([LEGACY_STORE_NAME], "readwrite");
      const store = transaction.objectStore(LEGACY_STORE_NAME);
      const req = store.put({
        ...draft,
        savedAt: Date.now(),
      });
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn("[WaypointScanStorage] Failed to save draft:", err);
  }
}

export async function getScanDraft(studentId: number): Promise<WaypointScanDraft | null> {
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction([LEGACY_STORE_NAME], "readonly");
      const store = transaction.objectStore(LEGACY_STORE_NAME);
      const req = store.get(studentId);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn("[WaypointScanStorage] Failed to get draft:", err);
    return null;
  }
}

async function clearLegacyScanDraft(studentId: number): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([LEGACY_STORE_NAME], "readwrite");
      const req = tx.objectStore(LEGACY_STORE_NAME).delete(studentId);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {}
}

export async function clearScanDraft(studentId: number): Promise<void> {
  await clearScanSession(studentId);
}
