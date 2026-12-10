/**
 * Stage 1: Live Camera Viewfinder & File Picker
 * Uncluttered Waypoint Portal scanner viewfinder featuring:
 *  - Pixel-accurate live 4-edge paper outline mapped to the `object-cover` video viewport
 *  - Temporal smoothing so the corner outline stays steady without jitter
 *  - Single reused offscreen sampling canvas (zero per-frame canvas GC pressure on iOS Safari)
 *  - Clear page count badge & one-tap Finish/Review controls for long multi-page scans
 */

import React, { useRef, useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import {
  CornerQuad,
  detectDocumentCornersWithConfidence,
  mapSensorQuadToCoverPercent,
  smoothCornerQuad,
} from "@/lib/scannerEngine";
import {
  Camera,
  FolderOpen,
  RefreshCw,
  AlertCircle,
  ArrowLeft,
  Check,
  ImagePlus,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface WaypointScanStage1GetProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  cameraActive: boolean;
  cameraError: string | null;
  onScanPage: (liveDetectedCorners?: CornerQuad | null) => void;
  onToggleFacingMode: () => void;
  onNativeCapture: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onFileOpen: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onStartCamera: () => void;
  pageCount: number;
  replacingPageIndex: number | null;
  onBackToReview?: () => void;
  onFinishFromCamera?: () => void;
}

export function WaypointScanStage1Get({
  videoRef,
  cameraActive,
  cameraError,
  onScanPage,
  onToggleFacingMode,
  onNativeCapture,
  onFileOpen,
  onStartCamera,
  pageCount,
  replacingPageIndex,
  onBackToReview,
  onFinishFromCamera,
}: WaypointScanStage1GetProps) {
  const nativeCameraInputRef = useRef<HTMLInputElement | null>(null);
  const fileUploadInputRef = useRef<HTMLInputElement | null>(null);
  const viewfinderRef = useRef<HTMLDivElement | null>(null);
  const offscreenCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const smoothedSensorQuadRef = useRef<CornerQuad | null>(null);
  const latestSensorQuadRef = useRef<CornerQuad | null>(null);
  const missedFramesRef = useRef<number>(0);

  const [liveOverlayQuad, setLiveOverlayQuad] = useState<CornerQuad | null>(null);
  const [detectionConfidence, setDetectionConfidence] = useState<number>(0);

  // Real-time live paper 4-edge detection loop mapped accurately to `object-cover` viewport
  useEffect(() => {
    if (!cameraActive) {
      setLiveOverlayQuad(null);
      setDetectionConfidence(0);
      smoothedSensorQuadRef.current = null;
      latestSensorQuadRef.current = null;
      return;
    }

    if (!offscreenCanvasRef.current) {
      offscreenCanvasRef.current = document.createElement("canvas");
    }

    const intervalId = window.setInterval(() => {
      const video = videoRef.current;
      const container = viewfinderRef.current;
      const offCanvas = offscreenCanvasRef.current;
      if (!video || !container || !offCanvas || video.readyState < 2 || !video.videoWidth) {
        return;
      }

      try {
        const vw = video.videoWidth;
        const vh = video.videoHeight;
        const thumbW = 220;
        const thumbH = Math.max(120, Math.round((vh / vw) * thumbW));
        if (offCanvas.width !== thumbW || offCanvas.height !== thumbH) {
          offCanvas.width = thumbW;
          offCanvas.height = thumbH;
        }
        const ctx = offCanvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) return;

        ctx.drawImage(video, 0, 0, thumbW, thumbH);
        const result = detectDocumentCornersWithConfidence(offCanvas, 0.04);

        if (!result.isFallback && result.confidence >= 0.32) {
          missedFramesRef.current = 0;
          // Scale back to full sensor pixel coordinates so capture can reuse smoothed corners cleanly
          const scaleX = vw / thumbW;
          const scaleY = vh / thumbH;
          const sensorQuad: CornerQuad = {
            topLeft: { x: result.corners.topLeft.x * scaleX, y: result.corners.topLeft.y * scaleY },
            topRight: { x: result.corners.topRight.x * scaleX, y: result.corners.topRight.y * scaleY },
            bottomRight: {
              x: result.corners.bottomRight.x * scaleX,
              y: result.corners.bottomRight.y * scaleY,
            },
            bottomLeft: {
              x: result.corners.bottomLeft.x * scaleX,
              y: result.corners.bottomLeft.y * scaleY,
            },
          };

          const smoothed = smoothCornerQuad(smoothedSensorQuadRef.current, sensorQuad, 0.36);
          smoothedSensorQuadRef.current = smoothed;
          latestSensorQuadRef.current = smoothed;

          const rect = container.getBoundingClientRect();
          const mappedPct = mapSensorQuadToCoverPercent(smoothed, vw, vh, rect.width, rect.height);
          setLiveOverlayQuad(mappedPct);
          setDetectionConfidence(result.confidence);
        } else {
          missedFramesRef.current += 1;
          if (missedFramesRef.current >= 3) {
            smoothedSensorQuadRef.current = null;
            latestSensorQuadRef.current = null;
            setLiveOverlayQuad(null);
            setDetectionConfidence(0);
          }
        }
      } catch {
        // Ignore transient frame-read errors while camera initializes
      }
    }, 150);

    return () => {
      window.clearInterval(intervalId);
      if (offscreenCanvasRef.current) {
        offscreenCanvasRef.current.width = 0;
        offscreenCanvasRef.current.height = 0;
      }
    };
  }, [cameraActive, videoRef]);

  const handleCaptureClick = () => {
    onScanPage(latestSensorQuadRef.current);
  };

  return (
    <div
      className={cn(
        "flex-1 flex flex-col items-center justify-center min-h-0 py-1 sm:py-3 px-0 sm:px-5 w-full mx-auto transition-all duration-200",
        "max-sm:h-full max-sm:w-full max-sm:p-0 max-sm:max-w-none max-w-3xl"
      )}
    >
      {cameraActive && !cameraError ? (
        /* Uncluttered Live Camera Viewfinder */
        <div
          ref={viewfinderRef}
          data-testid="scanner-live-viewfinder"
          className={cn(
            "relative w-full overflow-hidden flex flex-col justify-between bg-slate-950",
            "max-sm:h-full max-sm:flex-1 max-sm:rounded-none max-sm:border-0",
            "sm:rounded-2xl sm:border sm:border-blue-800/60 sm:shadow-[0_20px_50px_rgba(0,0,0,0.8)] sm:max-w-2xl sm:aspect-[4/3] sm:max-h-[68vh]"
          )}
        >
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            className="absolute inset-0 w-full h-full object-cover"
          />

          {/* Live 4-Edge Paper Outline Overlay (exact sensor-to-cover coordinates) */}
          {liveOverlayQuad ? (
            <svg
              data-testid="scanner-live-edge-outline"
              className="absolute inset-0 z-10 w-full h-full pointer-events-none"
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
            >
              <polygon
                points={`${liveOverlayQuad.topLeft.x},${liveOverlayQuad.topLeft.y} ${liveOverlayQuad.topRight.x},${liveOverlayQuad.topRight.y} ${liveOverlayQuad.bottomRight.x},${liveOverlayQuad.bottomRight.y} ${liveOverlayQuad.bottomLeft.x},${liveOverlayQuad.bottomLeft.y}`}
                fill="rgba(52, 211, 153, 0.14)"
                stroke="#34D399"
                strokeWidth="0.65"
              />
              {[
                liveOverlayQuad.topLeft,
                liveOverlayQuad.topRight,
                liveOverlayQuad.bottomRight,
                liveOverlayQuad.bottomLeft,
              ].map((pt, i) => (
                <circle
                  key={i}
                  cx={pt.x}
                  cy={pt.y}
                  r="1.3"
                  fill="#F5B544"
                  stroke="#051122"
                  strokeWidth="0.35"
                />
              ))}
            </svg>
          ) : (
            /* Subtle framing guide corners when paper isn't locked yet */
            <div className="pointer-events-none absolute inset-x-8 inset-y-16 z-10 flex flex-col justify-between">
              <div className="flex justify-between">
                <span className="w-6 h-6 border-t-2 border-l-2 border-amber-400/75 rounded-tl" />
                <span className="w-6 h-6 border-t-2 border-r-2 border-amber-400/75 rounded-tr" />
              </div>
              <div className="flex justify-between">
                <span className="w-6 h-6 border-b-2 border-l-2 border-amber-400/75 rounded-bl" />
                <span className="w-6 h-6 border-b-2 border-r-2 border-amber-400/75 rounded-br" />
              </div>
            </div>
          )}

          {/* Minimal Top Overlay Bar */}
          <div className="relative z-20 flex items-center justify-between p-3 bg-gradient-to-b from-black/75 via-black/35 to-transparent gap-2">
            {/* Left: Back to Review when pages exist */}
            {pageCount > 0 && onBackToReview ? (
              <button
                type="button"
                onClick={onBackToReview}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/60 hover:bg-black/80 text-white text-xs font-semibold backdrop-blur-md border border-white/15 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5 text-amber-400" />
                <span>
                  {replacingPageIndex !== null
                    ? `Cancel Replace`
                    : `${pageCount} ${pageCount === 1 ? "Page" : "Pages"}`}
                </span>
              </button>
            ) : (
              <div className="w-9" />
            )}

            {/* Center: Concise Edge Status Pill */}
            <div
              className={cn(
                "px-3 py-1 rounded-full backdrop-blur-md text-[11px] font-semibold border flex items-center gap-1.5 shadow",
                liveOverlayQuad
                  ? "bg-emerald-950/80 border-emerald-400/60 text-emerald-200"
                  : "bg-black/60 border-white/15 text-white/85"
              )}
            >
              {liveOverlayQuad && (
                <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
              )}
              <span>
                {replacingPageIndex !== null
                  ? `Replacing Page ${replacingPageIndex + 1}`
                  : liveOverlayQuad
                  ? `4 edges detected${detectionConfidence >= 0.7 ? " · Hold steady" : ""}`
                  : `Page ${pageCount + 1} · Place paper on flat surface`}
              </span>
            </div>

            {/* Right: Flip Camera */}
            <button
              type="button"
              onClick={onToggleFacingMode}
              className="p-2 rounded-full bg-black/60 hover:bg-black/80 text-white backdrop-blur-md border border-white/15 cursor-pointer"
              title="Switch front/back camera"
              aria-label="Switch camera"
            >
              <RefreshCw className="w-4 h-4 text-blue-200" />
            </button>
          </div>

          {/* Uncluttered Bottom Thumb-Zone Shutter Bar */}
          <div className="relative z-20 pb-5 pt-4 px-4 bg-gradient-to-t from-black/85 via-black/45 to-transparent flex items-center justify-between gap-3">
            {/* Left: Photo / PDF Picker */}
            <button
              type="button"
              onClick={() => fileUploadInputRef.current?.click()}
              className="w-24 flex flex-col items-center justify-center gap-1 py-2 px-2 rounded-xl bg-white/10 hover:bg-white/20 text-white/90 text-[11px] font-semibold backdrop-blur-md border border-white/15 cursor-pointer"
              title="Import photo or PDF"
            >
              <ImagePlus className="w-4 h-4 text-blue-200" />
              <span>File / Photo</span>
            </button>

            {/* Center: Primary Shutter Trigger */}
            <button
              type="button"
              data-testid="scanner-capture-shutter-btn"
              onClick={handleCaptureClick}
              className={cn(
                "w-18 h-18 rounded-full border-4 border-slate-950 bg-white shadow-2xl active:scale-95 transition-all cursor-pointer flex items-center justify-center",
                liveOverlayQuad ? "ring-4 ring-emerald-400/80" : "ring-4 ring-amber-400/70"
              )}
              aria-label="Capture Page"
              title="Capture Page"
            >
              <span className="w-14 h-14 rounded-full border-2 border-slate-900/20 bg-white block" />
            </button>

            {/* Right: Finish Scan quick shortcut when pages exist (else Native Camera fallback) */}
            {pageCount > 0 && onFinishFromCamera && replacingPageIndex === null ? (
              <button
                type="button"
                onClick={onFinishFromCamera}
                className="w-24 flex flex-col items-center justify-center gap-1 py-2 px-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-extrabold shadow-lg cursor-pointer"
              >
                <Check className="w-4 h-4 stroke-[3]" />
                <span>Finish ({pageCount})</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => nativeCameraInputRef.current?.click()}
                className="w-24 flex flex-col items-center justify-center gap-1 py-2 px-2 rounded-xl bg-white/10 hover:bg-white/20 text-white/90 text-[11px] font-semibold backdrop-blur-md border border-white/15 cursor-pointer"
                title="Use phone system camera"
              >
                <Camera className="w-4 h-4 text-amber-300" />
                <span>Phone Cam</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        /* Choice / Fallback Screen when browser camera isn't active */
        <div className="w-full max-w-lg space-y-4 py-4 px-3">
          <div className="text-center space-y-1 mb-4">
            <h3 className="text-lg sm:text-xl font-serif font-bold text-white tracking-wide">
              {replacingPageIndex !== null
                ? `Replace Page ${replacingPageIndex + 1}`
                : pageCount > 0
                ? `Add Page ${pageCount + 1}`
                : "Scan Paper Pages to Document Vault"}
            </h3>
            <p className="text-xs text-blue-200/75">
              Scan 1 page or an entire 80-page IEP into one searchable PDF for your advocate.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <button
              type="button"
              onClick={onStartCamera}
              className="p-5 rounded-2xl bg-[#091D3C]/90 hover:bg-[#0E2954] border-2 border-amber-400/45 hover:border-amber-400 text-left flex flex-col justify-between gap-3 transition-all shadow-lg cursor-pointer group"
            >
              <div className="w-12 h-12 rounded-xl bg-amber-400/15 border border-amber-400/35 text-amber-400 flex items-center justify-center">
                <Camera className="w-6 h-6" />
              </div>
              <div>
                <p className="text-base font-extrabold text-white group-hover:text-amber-300">
                  Live Camera Scanner
                </p>
                <p className="text-xs text-blue-200/75 mt-1 leading-relaxed">
                  Automatic 4-edge outline, perspective straightening, and fast page-by-page capture.
                </p>
              </div>
              <div className="flex items-center justify-between text-xs font-bold text-amber-400 pt-1">
                <span>Open Camera →</span>
                <span
                  role="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    nativeCameraInputRef.current?.click();
                  }}
                  className="text-[11px] font-medium text-blue-200/75 hover:text-white underline cursor-pointer"
                >
                  or system camera
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => fileUploadInputRef.current?.click()}
              className="p-5 rounded-2xl bg-[#091D3C]/90 hover:bg-[#0E2954] border-2 border-blue-500/40 hover:border-blue-400 text-left flex flex-col justify-between gap-3 transition-all shadow-lg cursor-pointer group"
            >
              <div className="w-12 h-12 rounded-xl bg-blue-500/15 border border-blue-400/35 text-blue-400 flex items-center justify-center">
                <FolderOpen className="w-6 h-6" />
              </div>
              <div>
                <p className="text-base font-extrabold text-white group-hover:text-blue-300">
                  Import Photos or PDF
                </p>
                <p className="text-xs text-blue-200/75 mt-1 leading-relaxed">
                  Add one or more photos from your gallery or import an existing PDF document.
                </p>
              </div>
              <div className="flex items-center text-xs font-bold text-blue-400 pt-1">
                <span>Choose Files →</span>
              </div>
            </button>
          </div>

          {pageCount > 0 && onBackToReview && (
            <div className="flex justify-center pt-1">
              <Button
                type="button"
                variant="outline"
                onClick={onBackToReview}
                className="border-blue-800/60 bg-[#091D3C] text-blue-100 hover:bg-[#102C59] text-xs rounded-xl gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to {pageCount} Scanned {pageCount === 1 ? "Page" : "Pages"}
              </Button>
            </div>
          )}

          {cameraError && (
            <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-400/35 text-amber-200 text-xs flex items-start gap-2.5 text-left">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="space-y-1.5">
                <p>{cameraError}</p>
                <button
                  type="button"
                  onClick={() => nativeCameraInputRef.current?.click()}
                  className="underline font-bold text-amber-300 hover:text-amber-200 cursor-pointer"
                >
                  Tap here to capture with your phone’s camera app
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Hidden inputs for native mobile camera & multi-image/PDF picker */}
      <input
        ref={nativeCameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={onNativeCapture}
        className="hidden"
      />
      <input
        ref={fileUploadInputRef}
        type="file"
        accept="application/pdf,image/*"
        multiple
        onChange={onFileOpen}
        className="hidden"
      />
    </div>
  );
}

export default WaypointScanStage1Get;
