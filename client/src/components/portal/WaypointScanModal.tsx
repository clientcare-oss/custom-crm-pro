/**
 * Waypoint Scan — Incremental Multi-Page Camera Scanner & Searchable PDF Vault Handoff
 * Page ID: PG-023-SCAN
 *
 * Key architecture guarantees:
 *  - Unlimited page counts (1, 20, 40, 80+ page IEPs) with zero fixed page cap
 *  - Incremental per-page IndexedDB binary Blob storage (never holds 80 full-res pages in JS RAM!)
 *  - True 4-edge live detection, exact 3x3 projective homography, shadow-aware readability enhancement,
 *    and precision manual 4-corner editing with live magnifier loupe
 *  - Fast post-capture loop with prominent "Add Page" and "Finish Scan" thumb buttons, plus
 *    full page review, reorder, rotate, in-place replace, and delete
 *  - Resilient upload (direct R2 presign OR resumable 512 KB chunked binary upload) with
 *    strict `scanSessionId` idempotency so retries NEVER create duplicate vault records
 *  - Honest confirmation showing filename, page count, "View PDF", and separate live OCR status
 */

import React, { useState, useRef, useEffect, useCallback } from "react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  CornerQuad,
  detectDocumentCorners,
  warpAndEnhanceDocument,
  calculateSharpnessScore,
  rotateCanvas,
  getNativeFallbackCorners,
  canvasToJpegBlob,
  createThumbnailBlob,
} from "@/lib/scannerEngine";
import {
  DocumentAnnotation,
  ScanPageMetadata,
  ScanUploadCheckpoint,
  WaypointScanSessionMeta,
  generateScanSessionId,
  saveScanSessionMeta,
  getScanSessionMeta,
  putScanPageRecord,
  getScanPageRecord,
  deleteScanPageRecord,
  clearScanSession,
} from "@/lib/waypointScanStorage";
import { compileSearchableScanPdf, savePdfToDevice } from "@/lib/pdfFinisher";
import {
  uploadScannedPdfToVault,
  type FinalizedVaultScanResult,
} from "@/lib/vaultScanUploadClient";
import { convertPdfToPageImages } from "@/lib/pdfImporter";
import { WaypointWavyBackdrop, WaypointWaveIcon } from "./WaypointWavyBackdrop";
import { WaypointScanHeader } from "./waypoint-scan/WaypointScanHeader";
import { WaypointScanStage1Get } from "./waypoint-scan/WaypointScanStage1Get";
import { WaypointScanStage2Review } from "./waypoint-scan/WaypointScanStage2Review";
import { WaypointScanStage3FillSign, AnnotationTool } from "./waypoint-scan/WaypointScanStage3FillSign";
import { WaypointScanStage4Finish } from "./waypoint-scan/WaypointScanStage4Finish";
import type { OrganizerPageSummary } from "./waypoint-scan/WaypointScanPageOrganizer";
import { WaypointSignaturePad } from "./WaypointSignaturePad";
import { WaypointAdjustEdgesModal } from "./WaypointAdjustEdgesModal";
import { Button } from "@/components/ui/button";
import { Sparkles, Check, Type, AlertTriangle, RefreshCw, UploadCloud } from "lucide-react";

export interface WaypointScanModalProps {
  isOpen: boolean;
  onClose: () => void;
  studentName?: string;
  studentId?: number;
  category?: string;
  onSuccess?: (docTitle: string, workspaceName: string, saved?: FinalizedVaultScanResult) => void;
}

type WorkflowStage = "get" | "review" | "fill-sign" | "finish";

const CATEGORY_OPTIONS = [
  { id: "ieps-504s", label: "IEPs & 504 Plans" },
  { id: "evaluations", label: "Evaluations" },
  { id: "progress-reports", label: "Progress Reports" },
  { id: "school-records", label: "School Records" },
  { id: "communication", label: "Meeting Documents / PWN" },
  { id: "medical-therapy", label: "Medical & Therapy" },
  { id: "behavior-fba", label: "Behavior / FBA / BIP" },
  { id: "data-work-samples", label: "Data & Work Samples" },
];

const CATEGORY_MAP: Record<string, string> = Object.fromEntries(
  CATEGORY_OPTIONS.map((o) => [o.id, o.label])
);

function loadImageFromSource(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (e) => reject(e);
    img.src = src;
  });
}

export function WaypointScanModal({
  isOpen,
  onClose,
  studentName,
  studentId = 101,
  category = "ieps-504s",
  onSuccess,
}: WaypointScanModalProps) {
  const [stage, setStage] = useState<WorkflowStage>("get");
  const [sessionId, setSessionId] = useState<string>(() => generateScanSessionId(studentId));

  // Camera state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [cameraError, setCameraError] = useState<string | null>(null);

  // Lightweight page metadata in React state (full Blobs stay on disk in IndexedDB!)
  const [pageIds, setPageIds] = useState<string[]>([]);
  const [pageMeta, setPageMeta] = useState<Record<string, ScanPageMetadata>>({});
  const [thumbUrls, setThumbUrls] = useState<Record<string, string>>({});
  const thumbUrlsRef = useRef<Record<string, string>>({});
  const [activePageIndex, setActivePageIndex] = useState<number>(0);
  const [replacingPageIndex, setReplacingPageIndex] = useState<number | null>(null);

  // Only the single active page has an ObjectURL in memory at a time
  const [activeDisplayUrl, setActiveDisplayUrl] = useState<string | null>(null);
  const activeDisplayUrlRef = useRef<string | null>(null);
  const [activeOriginalUrl, setActiveOriginalUrl] = useState<string | null>(null);
  const activeOriginalUrlRef = useRef<string | null>(null);
  const [isShowingOriginal, setIsShowingOriginal] = useState(false);

  // Adjust corners modal state
  const [showAdjustEdgesModal, setShowAdjustEdgesModal] = useState(false);
  const [adjustCornersInitial, setAdjustCornersInitial] = useState<CornerQuad | null>(null);
  const [blurWarning, setBlurWarning] = useState<string | null>(null);

  // Document metadata & Save sheet
  const [docTitle, setDocTitle] = useState("");
  const [selectedCategory, setSelectedCategory] = useState(category);
  const [showSaveConfirmSheet, setShowSaveConfirmSheet] = useState(false);
  const [uploadCheckpoint, setUploadCheckpoint] = useState<ScanUploadCheckpoint | undefined>(undefined);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isSavingPdf, setIsSavingPdf] = useState(false);
  const [saveProgressPct, setSaveProgressPct] = useState(0);
  const [saveProgressLabel, setSaveProgressLabel] = useState<string | null>(null);
  const [savedVaultResult, setSavedVaultResult] = useState<FinalizedVaultScanResult | null>(null);
  const [compiledLocalBytes, setCompiledLocalBytes] = useState<Uint8Array | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Draft recovery banner
  const [existingSession, setExistingSession] = useState<WaypointScanSessionMeta | null>(null);

  // Optional Fill & Sign annotations
  const [annotations, setAnnotations] = useState<Record<string, DocumentAnnotation[]>>({});
  const [activeTool, setActiveTool] = useState<AnnotationTool>("none");
  const [parentInitials, setParentInitials] = useState("");
  const [parentSignatureUrl, setParentSignatureUrl] = useState<string | null>(null);
  const [showSignaturePad, setShowSignaturePad] = useState(false);
  const [selectedAnnotationId, setSelectedAnnotationId] = useState<string | null>(null);
  const [textPromptOpen, setTextPromptOpen] = useState(false);
  const [pendingTextPos, setPendingTextPos] = useState<{ x: number; y: number } | null>(null);
  const [textInputValue, setTextInputValue] = useState("");
  const [initialsPromptOpen, setInitialsPromptOpen] = useState(false);
  const [initialsInputValue, setInitialsInputValue] = useState("");

  // Track & revoke ObjectURLs cleanly so 80-page sessions leak 0 bytes
  const revokeActiveUrls = useCallback(() => {
    if (activeDisplayUrlRef.current) {
      URL.revokeObjectURL(activeDisplayUrlRef.current);
      activeDisplayUrlRef.current = null;
    }
    if (activeOriginalUrlRef.current) {
      URL.revokeObjectURL(activeOriginalUrlRef.current);
      activeOriginalUrlRef.current = null;
    }
    setActiveDisplayUrl(null);
    setActiveOriginalUrl(null);
  }, []);

  const revokeAllThumbUrls = useCallback(() => {
    for (const url of Object.values(thumbUrlsRef.current)) {
      try {
        URL.revokeObjectURL(url);
      } catch {}
    }
    thumbUrlsRef.current = {};
    setThumbUrls({});
  }, []);

  // Load ONLY the active page's Blob from IndexedDB into an ObjectURL
  const activePageId = pageIds[activePageIndex] || null;
  useEffect(() => {
    let cancelled = false;
    if (!isOpen || !activePageId) {
      revokeActiveUrls();
      return;
    }

    getScanPageRecord(activePageId).then((rec) => {
      if (cancelled) return;
      revokeActiveUrls();
      if (!rec) return;
      const procUrl = URL.createObjectURL(rec.processedBlob);
      activeDisplayUrlRef.current = procUrl;
      setActiveDisplayUrl(procUrl);

      if (rec.originalBlob) {
        const origUrl = URL.createObjectURL(rec.originalBlob);
        activeOriginalUrlRef.current = origUrl;
        setActiveOriginalUrl(origUrl);
      }
      setAdjustCornersInitial(
        rec.corners || getNativeFallbackCorners(rec.width || 1200, rec.height || 1600, 0.03)
      );
    });

    return () => {
      cancelled = true;
    };
  }, [isOpen, activePageId, pageMeta[activePageId || ""]?.timestamp, revokeActiveUrls]);

  // Ensure thumbnails are lazily loaded for the organizer (~6 KB each)
  useEffect(() => {
    if (!isOpen || pageIds.length === 0) return;
    let cancelled = false;
    (async () => {
      const additions: Record<string, string> = {};
      for (const id of pageIds) {
        if (thumbUrlsRef.current[id]) continue;
        const rec = await getScanPageRecord(id);
        if (cancelled) break;
        if (rec) {
          const blob = rec.thumbBlob || rec.processedBlob;
          additions[id] = URL.createObjectURL(blob);
        }
      }
      if (!cancelled && Object.keys(additions).length > 0) {
        thumbUrlsRef.current = { ...thumbUrlsRef.current, ...additions };
        setThumbUrls({ ...thumbUrlsRef.current });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isOpen, pageIds]);

  // Fullscreen sync
  useEffect(() => {
    const handleFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", handleFs);
    return () => document.removeEventListener("fullscreenchange", handleFs);
  }, []);

  const handleToggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement && !isFullscreen) {
      document.documentElement.requestFullscreen?.().catch(() => {});
      setIsFullscreen(true);
    } else {
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
      setIsFullscreen(false);
    }
  }, [isFullscreen]);

  // Camera stream helpers
  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setStream(null);
    setCameraActive(false);
  }, []);

  const startCamera = useCallback(
    async (mode: "environment" | "user" = facingMode) => {
      stopCamera();
      setCameraError(null);

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError(
          "Direct browser camera is unavailable on this browser. Tap below to capture with your phone’s camera app."
        );
        return;
      }

      try {
        const mediaStream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });

        streamRef.current = mediaStream;
        setStream(mediaStream);
        setCameraActive(true);
        if (videoRef.current) {
          videoRef.current.srcObject = mediaStream;
          videoRef.current.play().catch(() => {});
        }
      } catch (err: any) {
        console.warn("[WaypointScan] Camera start error:", err);
        setCameraError(
          "Camera permission was blocked or interrupted. You can still scan using your phone’s camera app or photo library below."
        );
        setCameraActive(false);
      }
    },
    [stopCamera, facingMode]
  );

  // Modal lifecycle & resumable draft check
  useEffect(() => {
    if (isOpen) {
      const today = new Date().toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
      setDocTitle(
        studentName ? `${studentName} — IEP Scan (${today})` : `IEP Document (${today})`
      );
      setSelectedCategory(category);
      setSavedVaultResult(null);
      setCompiledLocalBytes(null);
      setSaveError(null);
      setShowSaveConfirmSheet(false);
      setReplacingPageIndex(null);

      getScanSessionMeta(studentId).then((draft) => {
        if (draft && draft.pageIds && draft.pageIds.length > 0) {
          setExistingSession(draft);
        } else {
          setExistingSession(null);
          setSessionId(generateScanSessionId(studentId));
          setPageIds([]);
          setPageMeta({});
          setAnnotations({});
          setUploadCheckpoint(undefined);
          setStage("get");
          startCamera(facingMode);
        }
      });
    } else {
      stopCamera();
      revokeActiveUrls();
      revokeAllThumbUrls();
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    }
    return () => {
      stopCamera();
    };
  }, [isOpen, studentId]);

  useEffect(() => {
    if (videoRef.current && stream && cameraActive) {
      videoRef.current.srcObject = stream;
      videoRef.current.play().catch(() => {});
    }
  }, [stream, cameraActive]);

  // Incrementally persist lightweight session metadata ONLY (~2 KB even for 80 pages!)
  useEffect(() => {
    if (!isOpen || existingSession || stage === "finish" || pageIds.length === 0) return;
    const meta: WaypointScanSessionMeta = {
      id: `session-${studentId}`,
      sessionId,
      studentId,
      studentName,
      docTitle: docTitle || "Scanned Document",
      category: selectedCategory,
      pageIds,
      pageMeta,
      annotations,
      stage,
      uploadCheckpoint,
      savedAt: Date.now(),
    };
    saveScanSessionMeta(meta);
  }, [
    isOpen,
    existingSession,
    stage,
    sessionId,
    studentId,
    studentName,
    docTitle,
    selectedCategory,
    pageIds,
    pageMeta,
    annotations,
    uploadCheckpoint,
  ]);

  const handleResumeDraft = () => {
    if (!existingSession) return;
    setSessionId(existingSession.sessionId || generateScanSessionId(studentId));
    setPageIds(existingSession.pageIds);
    setPageMeta(existingSession.pageMeta || {});
    setAnnotations(existingSession.annotations || {});
    setDocTitle(existingSession.docTitle);
    setSelectedCategory(existingSession.category || "ieps-504s");
    setUploadCheckpoint(existingSession.uploadCheckpoint);
    setActivePageIndex(Math.max(0, existingSession.pageIds.length - 1));
    setStage(existingSession.stage === "finish" ? "review" : existingSession.stage);
    setExistingSession(null);
    toast.success(`Resumed draft with ${existingSession.pageIds.length} pages in order.`);
  };

  const handleDiscardDraft = async () => {
    await clearScanSession(studentId);
    revokeActiveUrls();
    revokeAllThumbUrls();
    setExistingSession(null);
    setSessionId(generateScanSessionId(studentId));
    setPageIds([]);
    setPageMeta({});
    setAnnotations({});
    setUploadCheckpoint(undefined);
    setStage("get");
    startCamera(facingMode);
  };

  // Core incremental single-page commit (writes Blob straight to IndexedDB & frees <canvas> RAM!)
  const commitCapturedCanvas = useCallback(
    async (
      rawCanvas: HTMLCanvasElement,
      options: {
        liveCorners?: CornerQuad | null;
        isFileImport?: boolean;
        enhance?: boolean;
      } = {}
    ) => {
      const score = calculateSharpnessScore(rawCanvas);
      if (score < 26 && !options.isFileImport) {
        setBlurWarning(
          "This page may be slightly blurry. You can retake or check small print by zooming in."
        );
      } else {
        setBlurWarning(null);
      }

      const corners = options.isFileImport
        ? getNativeFallbackCorners(rawCanvas.width, rawCanvas.height, 0)
        : options.liveCorners || detectDocumentCorners(rawCanvas, 0.04);

      const enhance = options.enhance ?? !options.isFileImport;
      const warpedCanvas = warpAndEnhanceDocument(
        rawCanvas,
        corners,
        undefined,
        undefined,
        enhance,
        1650
      );

      const [processedBlob, thumbBlob, originalBlob] = await Promise.all([
        canvasToJpegBlob(warpedCanvas, 0.85),
        createThumbnailBlob(warpedCanvas, 180, 0.72),
        options.isFileImport ? Promise.resolve(null) : canvasToJpegBlob(rawCanvas, 0.82),
      ]);

      const finalW = warpedCanvas.width;
      const finalH = warpedCanvas.height;

      // Immediately release canvas GPU backing memory on mobile Safari!
      warpedCanvas.width = 0;
      warpedCanvas.height = 0;
      rawCanvas.width = 0;
      rawCanvas.height = 0;

      const isReplace = replacingPageIndex !== null && replacingPageIndex < pageIds.length;
      const pageId = isReplace
        ? pageIds[replacingPageIndex]
        : `page-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

      await putScanPageRecord({
        id: pageId,
        studentId,
        sessionId,
        processedBlob,
        thumbBlob,
        originalBlob,
        width: finalW,
        height: finalH,
        rotation: 0,
        enhanced: enhance,
        corners,
        updatedAt: Date.now(),
      });

      // Refresh thumbnail ObjectURL cleanly
      if (thumbUrlsRef.current[pageId]) {
        URL.revokeObjectURL(thumbUrlsRef.current[pageId]);
      }
      const nextThumbUrl = URL.createObjectURL(thumbBlob);
      thumbUrlsRef.current = { ...thumbUrlsRef.current, [pageId]: nextThumbUrl };
      setThumbUrls({ ...thumbUrlsRef.current });

      const meta: ScanPageMetadata = {
        id: pageId,
        rotation: 0,
        width: finalW,
        height: finalH,
        byteSize: processedBlob.size,
        enhanced: enhance,
        hasOriginal: Boolean(originalBlob),
        corners,
        timestamp: Date.now(),
      };

      setPageMeta((prev) => ({ ...prev, [pageId]: meta }));

      if (isReplace && replacingPageIndex !== null) {
        setActivePageIndex(replacingPageIndex);
        setReplacingPageIndex(null);
      } else {
        setPageIds((prev) => {
          const next = [...prev, pageId];
          setActivePageIndex(next.length - 1);
          return next;
        });
      }

      // Reset upload checkpoint since document pages changed
      setUploadCheckpoint(undefined);
      setIsShowingOriginal(false);
      stopCamera();
      setStage("review");
    },
    [replacingPageIndex, pageIds, studentId, sessionId, stopCamera]
  );

  // Capture live camera frame
  const handleScanPage = async (liveDetectedCorners?: CornerQuad | null) => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const rawVW = video.videoWidth || 1280;
    const rawVH = video.videoHeight || 720;

    const tempCanvas = document.createElement("canvas");
    tempCanvas.width = rawVW;
    tempCanvas.height = rawVH;
    const ctx = tempCanvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, rawVW, rawVH);

    await commitCapturedCanvas(tempCanvas, {
      liveCorners: liveDetectedCorners || null,
      isFileImport: false,
    });
  };

  const processImageFile = async (file: File, isFileImport: boolean) => {
    const url = URL.createObjectURL(file);
    try {
      const img = await loadImageFromSource(url);
      const canvas = document.createElement("canvas");
      const cap = 2600;
      const sc = Math.min(1, cap / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
      canvas.width = Math.max(16, Math.round((img.naturalWidth || 1200) * sc));
      canvas.height = Math.max(16, Math.round((img.naturalHeight || 1600) * sc));
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        await commitCapturedCanvas(canvas, { isFileImport });
      }
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  const handleNativeCapture = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    await processImageFile(file, false);
  };

  const handleFileOpen = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (files.length === 0) return;

    for (const file of files) {
      if (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) {
        await processImportedPdf(file);
      } else {
        await processImageFile(file, true);
      }
    }
  };

  const processImportedPdf = async (file: File) => {
    const toastId = toast.loading(`Importing "${file.name}"...`);
    try {
      const buffer = await file.arrayBuffer();
      const renderedPages = await convertPdfToPageImages(buffer, 1.75);
      if (renderedPages.length === 0) {
        toast.error("Could not extract any pages from this PDF.", { id: toastId });
        return;
      }

      const cleanName = file.name.replace(/\.pdf$/i, "");
      setDocTitle((prev) => (!prev || prev.includes("IEP Scan (") ? cleanName : prev));

      const addedIds: string[] = [];
      const addedMeta: Record<string, ScanPageMetadata> = {};
      const addedThumbs: Record<string, string> = {};

      for (let i = 0; i < renderedPages.length; i++) {
        const rp = renderedPages[i];
        const img = await loadImageFromSource(rp.dataUrl);
        const c = document.createElement("canvas");
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        c.getContext("2d")?.drawImage(img, 0, 0);
        const [procBlob, thumbBlob] = await Promise.all([
          canvasToJpegBlob(c, 0.85),
          createThumbnailBlob(c, 180, 0.72),
        ]);
        const w = c.width;
        const h = c.height;
        c.width = 0;
        c.height = 0;

        const pid = `page-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`;
        await putScanPageRecord({
          id: pid,
          studentId,
          sessionId,
          processedBlob: procBlob,
          thumbBlob,
          originalBlob: null,
          width: w,
          height: h,
          rotation: 0,
          enhanced: false,
          updatedAt: Date.now(),
        });
        addedIds.push(pid);
        addedMeta[pid] = {
          id: pid,
          rotation: 0,
          width: w,
          height: h,
          byteSize: procBlob.size,
          enhanced: false,
          hasOriginal: false,
          timestamp: Date.now(),
        };
        addedThumbs[pid] = URL.createObjectURL(thumbBlob);
      }

      thumbUrlsRef.current = { ...thumbUrlsRef.current, ...addedThumbs };
      setThumbUrls({ ...thumbUrlsRef.current });
      setPageMeta((prev) => ({ ...prev, ...addedMeta }));
      setPageIds((prev) => {
        const next = [...prev, ...addedIds];
        setActivePageIndex(prev.length);
        return next;
      });
      setUploadCheckpoint(undefined);
      stopCamera();
      setStage("review");
      toast.success(`Imported ${renderedPages.length} pages!`, { id: toastId });
    } catch (err) {
      console.error("[WaypointScan] PDF import error:", err);
      toast.error("Could not import PDF. Make sure it is not password-protected.", { id: toastId });
    }
  };

  // Manual 4-corner adjustment on active page
  const handleApplyAdjustedCorners = async (corners: CornerQuad) => {
    const pid = pageIds[activePageIndex];
    if (!pid) return;
    const rec = await getScanPageRecord(pid);
    if (!rec) return;
    const srcBlob = rec.originalBlob || rec.processedBlob;
    const srcUrl = URL.createObjectURL(srcBlob);
    try {
      const img = await loadImageFromSource(srcUrl);
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      canvas.getContext("2d")?.drawImage(img, 0, 0);

      const warped = warpAndEnhanceDocument(canvas, corners, undefined, undefined, rec.enhanced, 1650);
      const [processedBlob, thumbBlob] = await Promise.all([
        canvasToJpegBlob(warped, 0.85),
        createThumbnailBlob(warped, 180, 0.72),
      ]);
      const finalW = warped.width;
      const finalH = warped.height;
      warped.width = 0;
      warped.height = 0;
      canvas.width = 0;
      canvas.height = 0;

      await putScanPageRecord({
        ...rec,
        processedBlob,
        thumbBlob,
        width: finalW,
        height: finalH,
        corners,
        updatedAt: Date.now(),
      });

      if (thumbUrlsRef.current[pid]) URL.revokeObjectURL(thumbUrlsRef.current[pid]);
      thumbUrlsRef.current = { ...thumbUrlsRef.current, [pid]: URL.createObjectURL(thumbBlob) };
      setThumbUrls({ ...thumbUrlsRef.current });

      setPageMeta((prev) => ({
        ...prev,
        [pid]: {
          ...prev[pid],
          width: finalW,
          height: finalH,
          byteSize: processedBlob.size,
          corners,
          timestamp: Date.now(),
        },
      }));
      setUploadCheckpoint(undefined);
      toast.success("Page corners updated!");
    } finally {
      URL.revokeObjectURL(srcUrl);
    }
  };

  // Rotate any page by 90° CW/CCW (persisting directly into IndexedDB Blob)
  const handleRotatePage = async (idx: number, direction: "cw" | "ccw" = "cw") => {
    const pid = pageIds[idx];
    if (!pid) return;
    const rec = await getScanPageRecord(pid);
    if (!rec) return;
    const degrees = direction === "cw" ? 90 : 270;

    const rotateBlob = async (blob: Blob): Promise<{ blob: Blob; w: number; h: number }> => {
      const u = URL.createObjectURL(blob);
      try {
        const img = await loadImageFromSource(u);
        const c = document.createElement("canvas");
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        c.getContext("2d")?.drawImage(img, 0, 0);
        const rot = rotateCanvas(c, degrees);
        const outBlob = await canvasToJpegBlob(rot, 0.85);
        const w = rot.width;
        const h = rot.height;
        c.width = 0;
        c.height = 0;
        rot.width = 0;
        rot.height = 0;
        return { blob: outBlob, w, h };
      } finally {
        URL.revokeObjectURL(u);
      }
    };

    const rotatedProc = await rotateBlob(rec.processedBlob);
    const rotUrl = URL.createObjectURL(rotatedProc.blob);
    let newThumbBlob = rotatedProc.blob;
    try {
      const img = await loadImageFromSource(rotUrl);
      const tc = document.createElement("canvas");
      tc.width = img.naturalWidth;
      tc.height = img.naturalHeight;
      tc.getContext("2d")?.drawImage(img, 0, 0);
      newThumbBlob = await createThumbnailBlob(tc, 180, 0.72);
      tc.width = 0;
      tc.height = 0;
    } finally {
      URL.revokeObjectURL(rotUrl);
    }

    const rotatedOrig = rec.originalBlob ? (await rotateBlob(rec.originalBlob)).blob : null;

    await putScanPageRecord({
      ...rec,
      processedBlob: rotatedProc.blob,
      thumbBlob: newThumbBlob,
      originalBlob: rotatedOrig,
      width: rotatedProc.w,
      height: rotatedProc.h,
      rotation: (rec.rotation + degrees) % 360,
      corners: getNativeFallbackCorners(rotatedProc.w, rotatedProc.h, 0.03),
      updatedAt: Date.now(),
    });

    if (thumbUrlsRef.current[pid]) URL.revokeObjectURL(thumbUrlsRef.current[pid]);
    thumbUrlsRef.current = { ...thumbUrlsRef.current, [pid]: URL.createObjectURL(newThumbBlob) };
    setThumbUrls({ ...thumbUrlsRef.current });

    setPageMeta((prev) => ({
      ...prev,
      [pid]: {
        ...prev[pid],
        width: rotatedProc.w,
        height: rotatedProc.h,
        byteSize: rotatedProc.blob.size,
        rotation: ((prev[pid]?.rotation || 0) + degrees) % 360,
        timestamp: Date.now(),
      },
    }));
    setUploadCheckpoint(undefined);
  };

  // Reorder page cleanly from `fromIdx` to `toIdx`
  const handleMovePage = (fromIdx: number, toIdx: number) => {
    if (
      fromIdx === toIdx ||
      fromIdx < 0 ||
      toIdx < 0 ||
      fromIdx >= pageIds.length ||
      toIdx >= pageIds.length
    ) {
      return;
    }
    setPageIds((prev) => {
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
    setActivePageIndex(toIdx);
    setUploadCheckpoint(undefined);
  };

  // Delete any page (including deleting the last remaining page -> returns cleanly to camera!)
  const handleDeletePage = async (idx: number) => {
    const pid = pageIds[idx];
    if (!pid) return;
    await deleteScanPageRecord(pid);
    if (thumbUrlsRef.current[pid]) {
      URL.revokeObjectURL(thumbUrlsRef.current[pid]);
      const copy = { ...thumbUrlsRef.current };
      delete copy[pid];
      thumbUrlsRef.current = copy;
      setThumbUrls(copy);
    }

    const nextIds = pageIds.filter((_, i) => i !== idx);
    setPageIds(nextIds);
    setPageMeta((prev) => {
      const next = { ...prev };
      delete next[pid];
      return next;
    });
    setUploadCheckpoint(undefined);

    if (nextIds.length === 0) {
      await clearScanSession(studentId);
      setActivePageIndex(0);
      setStage("get");
      startCamera(facingMode);
    } else {
      setActivePageIndex(Math.min(idx, nextIds.length - 1));
    }
  };

  // Replace specific page in-place (keeps exact page position!)
  const handleReplacePage = (idx: number) => {
    setReplacingPageIndex(idx);
    setBlurWarning(null);
    setStage("get");
    startCamera(facingMode);
  };

  // Easy-reach "Add Page" -> immediately re-opens live camera
  const handleAddPage = () => {
    setReplacingPageIndex(null);
    setBlurWarning(null);
    setStage("get");
    startCamera(facingMode);
  };

  // Incremental Compile + Resilient Upload + Verified Vault Handoff
  const executeSaveToVault = async () => {
    if (pageIds.length === 0) return;
    setIsSavingPdf(true);
    setSaveError(null);
    setSaveProgressPct(5);
    setSaveProgressLabel(`Compiling ${pageIds.length} pages into one PDF...`);

    try {
      // 1. Stream pages 1-by-1 from IndexedDB into one clean PDF (or reuse compiled bytes on retry!)
      let pdfBytes = compiledLocalBytes;
      let fileName = `${docTitle.trim().replace(/\.pdf$/i, "") || "IEP Scan"}.pdf`;

      if (!pdfBytes) {
        const compiled = await compileSearchableScanPdf({
          pageCount: pageIds.length,
          baseTitle: docTitle || "IEP Scan",
          getPageSource: async (idx) => {
            const pid = pageIds[idx];
            const rec = await getScanPageRecord(pid);
            if (!rec) {
              throw new Error(`Scanned page ${idx + 1} could not be read from local draft storage.`);
            }
            const ab = await rec.processedBlob.arrayBuffer();
            return {
              id: pid,
              imageBytes: new Uint8Array(ab),
              mimeType: rec.processedBlob.type === "image/png" ? "image/png" : "image/jpeg",
              annotations: annotations[pid] || [],
            };
          },
          onPageCompiled: (cur, total) => {
            const pct = Math.min(20, Math.round((cur / total) * 20));
            setSaveProgressPct(pct);
            setSaveProgressLabel(`Preparing page ${cur} of ${total}...`);
          },
        });
        pdfBytes = compiled.pdfBytes;
        fileName = compiled.fileName;
        setCompiledLocalBytes(pdfBytes);
      }

      // 2. Resilient Upload (Direct R2 Presign -> Resumable 512 KB Chunked Binary Upload) + Idempotent Finalize
      const finalized = await uploadScannedPdfToVault({
        pdfBytes,
        scanSessionId: sessionId,
        studentId,
        fileName,
        pageCount: pageIds.length,
        category: selectedCategory,
        documentType: selectedCategory === "ieps-504s" ? "Current IEP" : undefined,
        checkpoint: uploadCheckpoint,
        onCheckpointUpdate: (cp) => {
          setUploadCheckpoint(cp);
          // Immediately flush chunk checkpoint to IndexedDB so abrupt phone app close resumes cleanly!
          void saveScanSessionMeta({
            id: `session-${studentId}`,
            sessionId,
            studentId,
            studentName,
            docTitle: docTitle || "Scanned Document",
            category: selectedCategory,
            pageIds,
            pageMeta,
            annotations,
            stage,
            uploadCheckpoint: cp,
            savedAt: Date.now(),
          });
        },
        onProgress: (pct, label) => {
          setSaveProgressPct(pct);
          setSaveProgressLabel(label);
        },
      });

      if (!finalized?.fileId || finalized.accessibleToAdvocate === false) {
        throw new Error(
          "The server did not confirm vault delivery to your advocate yet. Your scanned pages are safely kept — tap Retry Save."
        );
      }

      // 3. ONLY AFTER server confirms durable save AND advocate accessibility: refresh vault, clear draft, show confirmation!
      setSavedVaultResult(finalized);
      setShowSaveConfirmSheet(false);
      await clearScanSession(studentId);
      setStage("finish");

      const workspaceName = CATEGORY_MAP[selectedCategory] || "IEPs & 504 Plans";
      window.dispatchEvent(new CustomEvent("waypoint:vault-updated"));
      onSuccess?.(finalized.fileName, workspaceName, finalized);
      toast.success("Saved to your Document Vault · Available to your advocate.");
    } catch (err: any) {
      console.error("[WaypointScan] Vault save error:", err);
      const msg =
        err?.message ||
        "Connection dropped while saving. All scanned pages are safely kept — tap Retry Save.";
      setSaveError(msg);
      toast.error(msg);
    } finally {
      setIsSavingPdf(false);
      setSaveProgressLabel(null);
    }
  };

  // Fill & Sign annotation click handler (preserved cleanly)
  const handleDocumentClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (activeTool === "none" || !activePageId) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = ((e.clientX - rect.left) / rect.width) * 100;
    const clickY = ((e.clientY - rect.top) / rect.height) * 100;

    if (activeTool === "check") {
      const a: DocumentAnnotation = {
        id: `check-${Date.now()}`,
        type: "check",
        x: Math.max(0.5, Math.min(99.5, Number(clickX.toFixed(2)))),
        y: Math.max(0.5, Math.min(99.5, Number(clickY.toFixed(2)))),
        fontSize: 20,
      };
      setAnnotations((p) => ({ ...p, [activePageId]: [...(p[activePageId] || []), a] }));
    } else if (activeTool === "date") {
      const a: DocumentAnnotation = {
        id: `date-${Date.now()}`,
        type: "date",
        x: Math.max(0.5, Math.min(99.5, Number(clickX.toFixed(2)))),
        y: Math.max(0.5, Math.min(99.5, Number(clickY.toFixed(2)))),
        content: new Date().toLocaleDateString("en-US"),
        fontSize: 12,
      };
      setAnnotations((p) => ({ ...p, [activePageId]: [...(p[activePageId] || []), a] }));
    } else if (activeTool === "text") {
      setPendingTextPos({ x: clickX, y: clickY });
      setTextInputValue("");
      setTextPromptOpen(true);
    } else if (activeTool === "initials") {
      if (!parentInitials) {
        setPendingTextPos({ x: clickX, y: clickY });
        setInitialsInputValue("");
        setInitialsPromptOpen(true);
      } else {
        const a: DocumentAnnotation = {
          id: `initials-${Date.now()}`,
          type: "initials",
          x: Math.max(0.5, Math.min(99.5, Number(clickX.toFixed(2)))),
          y: Math.max(0.5, Math.min(99.5, Number(clickY.toFixed(2)))),
          content: parentInitials,
          fontSize: 13,
        };
        setAnnotations((p) => ({ ...p, [activePageId]: [...(p[activePageId] || []), a] }));
      }
    } else if (activeTool === "signature") {
      if (!parentSignatureUrl) {
        setPendingTextPos({ x: clickX, y: clickY });
        setShowSignaturePad(true);
      } else {
        const a: DocumentAnnotation = {
          id: `sig-${Date.now()}`,
          type: "signature",
          x: Math.max(0.5, Math.min(99.5, Number(clickX.toFixed(2)))),
          y: Math.max(0.5, Math.min(99.5, Number(clickY.toFixed(2)))),
          content: parentSignatureUrl,
          width: 24,
        };
        setAnnotations((p) => ({ ...p, [activePageId]: [...(p[activePageId] || []), a] }));
      }
    }
    setCompiledLocalBytes(null);
  };

  const organizerSummaries: OrganizerPageSummary[] = pageIds.map((id) => {
    const m = pageMeta[id];
    return {
      id,
      thumbUrl: thumbUrls[id] || null,
      rotation: m?.rotation || 0,
      width: m?.width || 1200,
      height: m?.height || 1600,
      byteSize: m?.byteSize || 0,
      enhanced: m?.enhanced ?? true,
    };
  });

  const activeDisplayedImage =
    isShowingOriginal && activeOriginalUrl ? activeOriginalUrl : activeDisplayUrl;

  const currentPageForSign =
    activePageId && activeDisplayUrl
      ? {
          id: activePageId,
          dataUrl: activeDisplayUrl,
          rotation: pageMeta[activePageId]?.rotation || 0,
          timestamp: pageMeta[activePageId]?.timestamp || Date.now(),
        }
      : null;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className={cn(
          "p-0 bg-[#051122] border-none text-white shadow-2xl z-[1050] overflow-hidden transition-all duration-200",
          "max-sm:!fixed max-sm:!inset-0 max-sm:!top-0 max-sm:!left-0 max-sm:!right-0 max-sm:!bottom-0 max-sm:!translate-x-0 max-sm:!translate-y-0 max-sm:!w-screen max-sm:!h-[100dvh] max-sm:!max-w-none max-sm:!max-h-none max-sm:!rounded-none max-sm:!p-0 max-sm:!m-0 max-sm:!gap-0",
          isFullscreen
            ? "sm:!fixed sm:!inset-0 sm:!top-0 sm:!left-0 sm:!right-0 sm:!bottom-0 sm:!translate-x-0 sm:!translate-y-0 sm:!w-screen sm:!h-screen sm:!max-w-none sm:!max-h-none sm:!rounded-none sm:!p-0 sm:!m-0 sm:!gap-0"
            : "sm:max-w-4xl sm:w-[96vw] sm:max-h-[96vh] sm:rounded-3xl"
        )}
        showCloseButton={false}
        onEscapeKeyDown={(e) => {
          if (isFullscreen) {
            e.preventDefault();
            handleToggleFullscreen();
          }
        }}
      >
        <WaypointWavyBackdrop
          className={cn(
            "shadow-2xl flex flex-col overflow-hidden transition-all duration-200",
            "max-sm:!w-screen max-sm:!h-[100dvh] max-sm:!rounded-none max-sm:!border-none max-sm:p-2 max-sm:pt-safe max-sm:pb-safe",
            isFullscreen
              ? "sm:!w-screen sm:!h-screen sm:!rounded-none sm:!border-none sm:p-4"
              : "sm:rounded-3xl sm:border sm:border-blue-900/50 sm:px-6 sm:pt-4 sm:pb-5 sm:max-h-[95vh]"
          )}
        >
          <WaypointScanHeader
            stage={stage}
            onClose={onClose}
            isFullscreen={isFullscreen}
            onToggleFullscreen={handleToggleFullscreen}
          />

          {/* Resumable Draft Recovery Banner */}
          {existingSession && (
            <div
              data-testid="scanner-resume-draft-card"
              className="my-auto p-6 rounded-2xl bg-[#081B36]/95 border border-amber-400/50 text-center space-y-4 shadow-xl max-w-md mx-auto"
            >
              <div className="w-12 h-12 rounded-2xl bg-amber-400/15 border border-amber-400/40 text-amber-400 flex items-center justify-center mx-auto">
                <Sparkles className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-white">Resume Unfinished Scan?</h3>
              <p className="text-xs text-blue-200/80 leading-relaxed">
                We kept your previous scan safely on this device:{" "}
                <strong className="text-amber-300">
                  {existingSession.pageIds.length}{" "}
                  {existingSession.pageIds.length === 1 ? "page" : "pages"}
                </strong>{" "}
                in order (“{existingSession.docTitle}”).
              </p>
              <div className="flex items-center justify-center gap-3 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleDiscardDraft}
                  className="border-blue-900/60 text-blue-200 hover:bg-white/10 text-xs rounded-xl cursor-pointer"
                >
                  Start New Scan
                </Button>
                <Button
                  type="button"
                  data-testid="scanner-resume-draft-btn"
                  onClick={handleResumeDraft}
                  className="bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold rounded-xl gap-1.5 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5 stroke-[3]" />
                  Resume ({existingSession.pageIds.length} Pages)
                </Button>
              </div>
            </div>
          )}

          {/* Main Active Stage */}
          <div className="flex-1 flex flex-col overflow-hidden min-h-0 py-1 relative">
            {/* Stage 1: Live Camera / Capture */}
            {!existingSession && stage === "get" && (
              <WaypointScanStage1Get
                videoRef={videoRef}
                cameraActive={cameraActive}
                cameraError={cameraError}
                onScanPage={handleScanPage}
                onToggleFacingMode={() => {
                  const next = facingMode === "environment" ? "user" : "environment";
                  setFacingMode(next);
                  startCamera(next);
                }}
                onNativeCapture={handleNativeCapture}
                onFileOpen={handleFileOpen}
                onStartCamera={() => startCamera(facingMode)}
                pageCount={pageIds.length}
                replacingPageIndex={replacingPageIndex}
                onBackToReview={() => {
                  setReplacingPageIndex(null);
                  stopCamera();
                  setStage("review");
                }}
                onFinishFromCamera={() => {
                  stopCamera();
                  setStage("review");
                  setShowSaveConfirmSheet(true);
                }}
              />
            )}

            {/* Stage 2: Review Page & Fast Multi-Page Loop ("Add Page" + "Finish Scan") */}
            {!existingSession && stage === "review" && (
              <WaypointScanStage2Review
                pages={organizerSummaries}
                activePageIndex={activePageIndex}
                activePageImageUrl={activeDisplayedImage}
                hasOriginalForActivePage={Boolean(activeOriginalUrl)}
                isShowingOriginal={isShowingOriginal}
                onSelectPageIndex={(i) => {
                  setIsShowingOriginal(false);
                  setActivePageIndex(i);
                }}
                onMovePage={handleMovePage}
                onReplacePage={handleReplacePage}
                onRotatePage={handleRotatePage}
                onToggleOriginal={() => setIsShowingOriginal((p) => !p)}
                onAdjustEdges={
                  activeOriginalUrl || activeDisplayUrl
                    ? () => setShowAdjustEdgesModal(true)
                    : undefined
                }
                onAddPage={handleAddPage}
                onFinishScan={() => {
                  setSaveError(null);
                  setShowSaveConfirmSheet(true);
                }}
                onOpenFillSign={() => setStage("fill-sign")}
                onDeletePage={handleDeletePage}
                blurWarning={blurWarning}
                isFullscreen={isFullscreen}
                isSaving={isSavingPdf}
                saveProgressLabel={saveProgressLabel}
              />
            )}

            {/* Stage 3: Optional Fill & Sign */}
            {!existingSession && stage === "fill-sign" && currentPageForSign && (
              <WaypointScanStage3FillSign
                currentPage={currentPageForSign}
                annotations={annotations[activePageId || ""] || []}
                activeTool={activeTool}
                onSelectTool={setActiveTool}
                onDocumentClick={handleDocumentClick}
                selectedAnnotationId={selectedAnnotationId}
                onSelectAnnotation={setSelectedAnnotationId}
                onRemoveAnnotation={(id) => {
                  if (!activePageId) return;
                  setAnnotations((p) => ({
                    ...p,
                    [activePageId]: (p[activePageId] || []).filter((a) => a.id !== id),
                  }));
                  setSelectedAnnotationId(null);
                  setCompiledLocalBytes(null);
                }}
                onUpdateAnnotation={(id, updates) => {
                  if (!activePageId) return;
                  setAnnotations((prev) => ({
                    ...prev,
                    [activePageId]: (prev[activePageId] || []).map((a) =>
                      a.id === id ? { ...a, ...updates } : a
                    ),
                  }));
                  setCompiledLocalBytes(null);
                }}
                onBackToReview={() => setStage("review")}
                onFinishDocument={() => setShowSaveConfirmSheet(true)}
                onRotate={() => handleRotatePage(activePageIndex, "cw")}
                isProcessingPdf={isSavingPdf}
                pageNumber={activePageIndex + 1}
                totalPages={pageIds.length}
                isFullscreen={isFullscreen}
                onToggleFullscreen={handleToggleFullscreen}
              />
            )}

            {/* Stage 4: Verified Server Save Confirmation & Live OCR Status */}
            {!existingSession && stage === "finish" && savedVaultResult && (
              <WaypointScanStage4Finish
                firstPageThumbUrl={pageIds[0] ? thumbUrls[pageIds[0]] || null : null}
                studentName={studentName}
                workspaceName={CATEGORY_MAP[selectedCategory] || "IEPs & 504 Plans"}
                savedResult={savedVaultResult}
                onViewPdf={() => {
                  window.open(savedVaultResult.fileUrl, "_blank", "noopener,noreferrer");
                }}
                onDownloadCopy={
                  compiledLocalBytes
                    ? () => savePdfToDevice(compiledLocalBytes, savedVaultResult.fileName)
                    : undefined
                }
                onClose={onClose}
              />
            )}

            {/* Save Confirmation & Resilient Retry Overlay Sheet */}
            {showSaveConfirmSheet && stage !== "finish" && (
              <div
                data-testid="scanner-save-confirm-sheet"
                className="absolute inset-0 z-50 bg-[#040E1F]/92 backdrop-blur-md flex items-center justify-center p-4"
              >
                <div className="w-full max-w-md rounded-2xl bg-[#081B36] border border-amber-400/45 shadow-2xl p-5 space-y-4">
                  <div className="space-y-1">
                    <h3 className="text-base font-black text-white">
                      Save {pageIds.length}-Page Searchable PDF
                    </h3>
                    <p className="text-xs text-blue-200/80">
                      Saves one PDF to {studentName ? `${studentName}’s` : "the student’s"} Document
                      Vault and delivers it to your assigned advocate.
                    </p>
                  </div>

                  <div className="space-y-3">
                    <div>
                      <label className="block text-[11px] font-bold text-amber-300 mb-1">
                        Document Name
                      </label>
                      <input
                        data-testid="scanner-doc-title-input"
                        type="text"
                        value={docTitle}
                        onChange={(e) => setDocTitle(e.target.value)}
                        disabled={isSavingPdf}
                        className="w-full h-10 px-3 rounded-xl bg-[#041022] border border-blue-800/70 text-sm text-white outline-none focus:border-amber-400"
                        placeholder="e.g., Fall 2026 Annual IEP"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-amber-300 mb-1">
                        Document Vault Folder
                      </label>
                      <select
                        value={selectedCategory}
                        onChange={(e) => setSelectedCategory(e.target.value)}
                        disabled={isSavingPdf}
                        className="w-full h-10 px-3 rounded-xl bg-[#041022] border border-blue-800/70 text-sm text-white outline-none focus:border-amber-400"
                      >
                        {CATEGORY_OPTIONS.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {isSavingPdf && (
                    <div className="space-y-1.5 pt-1">
                      <div className="w-full h-2 rounded-full bg-blue-950 overflow-hidden border border-blue-800/60">
                        <div
                          className="h-full bg-gradient-to-r from-amber-400 to-emerald-400 transition-all duration-200"
                          style={{ width: `${Math.max(8, saveProgressPct)}%` }}
                        />
                      </div>
                      <p className="text-[11px] font-semibold text-amber-300 text-center">
                        {saveProgressLabel || "Saving PDF..."}
                      </p>
                    </div>
                  )}

                  {saveError && (
                    <div
                      data-testid="scanner-save-error-banner"
                      className="p-3 rounded-xl bg-red-950/60 border border-red-400/50 text-red-200 text-xs flex items-start gap-2"
                    >
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-300" />
                      <span>{saveError}</span>
                    </div>
                  )}

                  <div className="flex items-center gap-2.5 pt-1">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={isSavingPdf}
                      onClick={() => setShowSaveConfirmSheet(false)}
                      className="flex-1 border-blue-800/70 bg-transparent text-blue-200 hover:bg-white/10 text-xs h-11 rounded-xl cursor-pointer"
                    >
                      Back
                    </Button>
                    <Button
                      type="button"
                      data-testid="scanner-confirm-save-vault-btn"
                      disabled={isSavingPdf}
                      onClick={executeSaveToVault}
                      className="flex-[1.5] bg-gradient-to-r from-[#E5C67E] via-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 font-black text-xs sm:text-sm h-11 rounded-xl gap-1.5 cursor-pointer"
                    >
                      {saveError ? (
                        <>
                          <RefreshCw className="w-4 h-4" />
                          <span>Retry Save</span>
                        </>
                      ) : (
                        <>
                          <UploadCloud className="w-4 h-4" />
                          <span>{isSavingPdf ? "Saving..." : "Save to Vault"}</span>
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </WaypointWavyBackdrop>

        {/* Precision Adjust Corners Sub-Modal */}
        {(activeOriginalUrl || activeDisplayUrl) && (
          <WaypointAdjustEdgesModal
            isOpen={showAdjustEdgesModal}
            onClose={() => setShowAdjustEdgesModal(false)}
            imageSrc={activeOriginalUrl || activeDisplayUrl!}
            initialCorners={
              adjustCornersInitial || getNativeFallbackCorners(1200, 1600, 0.03)
            }
            onApplyCorners={handleApplyAdjustedCorners}
            onRetake={() => handleReplacePage(activePageIndex)}
          />
        )}

        {/* Signature Pad Sub-Modal */}
        <WaypointSignaturePad
          isOpen={showSignaturePad}
          onClose={() => setShowSignaturePad(false)}
          onSave={(sigDataUrl) => {
            setParentSignatureUrl(sigDataUrl);
            if (!activePageId) return;
            const pos = pendingTextPos || { x: 50, y: 75 };
            const a: DocumentAnnotation = {
              id: `sig-${Date.now()}`,
              type: "signature",
              x: Math.max(0.5, Math.min(99.5, Number(pos.x.toFixed(2)))),
              y: Math.max(0.5, Math.min(99.5, Number(pos.y.toFixed(2)))),
              content: sigDataUrl,
              width: 24,
            };
            setAnnotations((p) => ({ ...p, [activePageId]: [...(p[activePageId] || []), a] }));
            setPendingTextPos(null);
            setCompiledLocalBytes(null);
          }}
        />

        {/* Text Annotation Dialog */}
        <Dialog open={textPromptOpen} onOpenChange={setTextPromptOpen}>
          <DialogContent className="max-w-xs overflow-hidden bg-[#061325] border-blue-900/60 text-white rounded-3xl p-0 shadow-2xl z-[1150]">
            <WaypointWavyBackdrop className="p-4 flex flex-col">
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs font-bold flex items-center gap-1.5 text-amber-400">
                  <Type className="w-4 h-4" /> Enter Text
                </p>
                <WaypointWaveIcon className="w-5 h-3 text-amber-400/80" />
              </div>
              <input
                value={textInputValue}
                onChange={(e) => setTextInputValue(e.target.value)}
                placeholder="Type notes or values..."
                className="w-full bg-[#091C36]/80 border border-blue-800/50 text-white text-xs h-9 px-3 rounded-xl mb-3 outline-none focus:border-amber-400"
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === "Enter" && activePageId && pendingTextPos && textInputValue.trim()) {
                    const a: DocumentAnnotation = {
                      id: `text-${Date.now()}`,
                      type: "text",
                      x: Math.max(2, Math.min(90, pendingTextPos.x)),
                      y: Math.max(2, Math.min(95, pendingTextPos.y)),
                      content: textInputValue.trim(),
                      fontSize: 13,
                    };
                    setAnnotations((p) => ({
                      ...p,
                      [activePageId]: [...(p[activePageId] || []), a],
                    }));
                    setTextPromptOpen(false);
                    setPendingTextPos(null);
                    setCompiledLocalBytes(null);
                  }
                }}
              />
              <div className="flex justify-end gap-2">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setTextPromptOpen(false)}
                  className="text-xs h-8 text-blue-200 hover:bg-white/10 rounded-lg"
                >
                  Cancel
                </Button>
                <Button
                  size="sm"
                  onClick={() => {
                    if (activePageId && pendingTextPos && textInputValue.trim()) {
                      const a: DocumentAnnotation = {
                        id: `text-${Date.now()}`,
                        type: "text",
                        x: Math.max(2, Math.min(90, pendingTextPos.x)),
                        y: Math.max(2, Math.min(95, pendingTextPos.y)),
                        content: textInputValue.trim(),
                        fontSize: 13,
                      };
                      setAnnotations((p) => ({
                        ...p,
                        [activePageId]: [...(p[activePageId] || []), a],
                      }));
                      setCompiledLocalBytes(null);
                    }
                    setTextPromptOpen(false);
                    setPendingTextPos(null);
                  }}
                  className="bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs h-8 px-4 rounded-lg cursor-pointer"
                >
                  Place
                </Button>
              </div>
            </WaypointWavyBackdrop>
          </DialogContent>
        </Dialog>

        {/* Initials Annotation Dialog */}
        <Dialog open={initialsPromptOpen} onOpenChange={setInitialsPromptOpen}>
          <DialogContent className="max-w-xs overflow-hidden bg-[#061325] border-blue-900/60 text-white rounded-3xl p-0 shadow-2xl z-[1150]">
            <WaypointWavyBackdrop className="p-4 flex flex-col">
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs font-bold text-amber-400">Enter Your Initials</p>
                <WaypointWaveIcon className="w-5 h-3 text-amber-400/80" />
              </div>
              <input
                value={initialsInputValue}
                onChange={(e) => setInitialsInputValue(e.target.value.toUpperCase())}
                maxLength={4}
                placeholder="BH"
                className="w-full bg-[#091C36]/80 border border-blue-800/50 text-white text-center font-black text-sm tracking-widest h-9 px-3 rounded-xl mb-3 uppercase outline-none focus:border-amber-400"
                autoFocus
              />
              <div className="flex justify-end gap-2">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setInitialsPromptOpen(false)}
                  className="text-xs h-8 text-blue-200 hover:bg-white/10 rounded-lg"
                >
                  Cancel
                </Button>
                <Button
                  size="sm"
                  onClick={() => {
                    const inits = initialsInputValue.trim().toUpperCase();
                    if (inits && activePageId && pendingTextPos) {
                      setParentInitials(inits);
                      const a: DocumentAnnotation = {
                        id: `initials-${Date.now()}`,
                        type: "initials",
                        x: Math.max(2, Math.min(92, pendingTextPos.x)),
                        y: Math.max(2, Math.min(95, pendingTextPos.y)),
                        content: inits,
                        fontSize: 14,
                      };
                      setAnnotations((p) => ({
                        ...p,
                        [activePageId]: [...(p[activePageId] || []), a],
                      }));
                      setCompiledLocalBytes(null);
                    }
                    setInitialsPromptOpen(false);
                    setPendingTextPos(null);
                  }}
                  className="bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs h-8 px-4 rounded-lg cursor-pointer"
                >
                  Set
                </Button>
              </div>
            </WaypointWavyBackdrop>
          </DialogContent>
        </Dialog>
      </DialogContent>
    </Dialog>
  );
}

export default WaypointScanModal;
