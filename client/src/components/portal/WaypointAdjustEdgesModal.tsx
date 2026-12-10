/**
 * Waypoint Adjust Edges Modal
 * Precision 4-corner manual crop & perspective editor with:
 *  - True natural aspect-ratio layout (zero `aspect-[3/4]` coordinate mismatch!)
 *  - Exact pointer mapping against the rendered `<img>` bounding box
 *  - 2.2x live corner magnifier loupe so fingers never hide small print near page margins
 *  - Quick Full Page, Auto-Detect, Reset, and Retake Photo controls
 */

import React, { useState, useRef, useEffect, useCallback } from "react";
import {
  CornerQuad,
  Point,
  clampCornerQuad,
  detectDocumentCorners,
  getNativeFallbackCorners,
  isConvexCornerQuad,
} from "@/lib/scannerEngine";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Crop, RotateCcw, Check, Maximize, Sparkles, Camera } from "lucide-react";
import { WaypointWavyBackdrop, WaypointWaveIcon } from "./WaypointWavyBackdrop";

interface WaypointAdjustEdgesModalProps {
  isOpen: boolean;
  onClose: () => void;
  imageSrc: string;
  initialCorners: CornerQuad;
  onApplyCorners: (corners: CornerQuad) => void;
  onRetake?: () => void;
}

type CornerKey = keyof CornerQuad;

const CORNER_KEYS: CornerKey[] = ["topLeft", "topRight", "bottomRight", "bottomLeft"];

export function WaypointAdjustEdgesModal({
  isOpen,
  onClose,
  imageSrc,
  initialCorners,
  onApplyCorners,
  onRetake,
}: WaypointAdjustEdgesModalProps) {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const loupeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const loadedImageRef = useRef<HTMLImageElement | null>(null);

  const [corners, setCorners] = useState<CornerQuad>(initialCorners);
  const [naturalSize, setNaturalSize] = useState<{ width: number; height: number }>({
    width: 1200,
    height: 1600,
  });
  const [activeCorner, setActiveCorner] = useState<CornerKey | null>(null);
  const [invalidQuadHint, setInvalidQuadHint] = useState(false);

  // Initialize when opened or image changes
  useEffect(() => {
    if (!isOpen || !imageSrc) return;
    setInvalidQuadHint(false);
    const img = new Image();
    img.onload = () => {
      loadedImageRef.current = img;
      const w = img.naturalWidth || 1200;
      const h = img.naturalHeight || 1600;
      setNaturalSize({ width: w, height: h });
      setCorners(clampCornerQuad(initialCorners, w, h));
    };
    img.src = imageSrc;
  }, [isOpen, initialCorners, imageSrc]);

  // Draw live 2.2x magnifier loupe whenever dragging a corner
  useEffect(() => {
    if (!activeCorner || !loupeCanvasRef.current || !loadedImageRef.current) return;
    const canvas = loupeCanvasRef.current;
    const ctx = canvas.getContext("2d");
    const img = loadedImageRef.current;
    if (!ctx) return;

    const pt = corners[activeCorner];
    const loupeSize = 112;
    canvas.width = loupeSize;
    canvas.height = loupeSize;

    const sampleRadius = Math.max(32, Math.round(Math.min(img.naturalWidth, img.naturalHeight) * 0.055));
    const sx = pt.x - sampleRadius;
    const sy = pt.y - sampleRadius;
    const sw = sampleRadius * 2;
    const sh = sampleRadius * 2;

    ctx.fillStyle = "#061325";
    ctx.fillRect(0, 0, loupeSize, loupeSize);
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, loupeSize, loupeSize);

    // Precision crosshair centered on exact corner coordinate
    ctx.strokeStyle = "rgba(245, 181, 68, 0.95)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(loupeSize / 2, 0);
    ctx.lineTo(loupeSize / 2, loupeSize);
    ctx.moveTo(0, loupeSize / 2);
    ctx.lineTo(loupeSize, loupeSize / 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(loupeSize / 2, loupeSize / 2, 4, 0, Math.PI * 2);
    ctx.fillStyle = "#F5B544";
    ctx.fill();
    ctx.strokeStyle = "#061325";
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }, [activeCorner, corners]);

  const toPercent = useCallback(
    (p: Point) => ({
      x: (p.x / Math.max(1, naturalSize.width)) * 100,
      y: (p.y / Math.max(1, naturalSize.height)) * 100,
    }),
    [naturalSize]
  );

  const handlePointerDown = (key: CornerKey, e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {}
    setActiveCorner(key);
    setInvalidQuadHint(false);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!activeCorner || !imgRef.current) return;
    e.preventDefault();
    const rect = imgRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const clientX = Math.max(rect.left, Math.min(rect.right, e.clientX));
    const clientY = Math.max(rect.top, Math.min(rect.bottom, e.clientY));

    const relX = (clientX - rect.left) / rect.width;
    const relY = (clientY - rect.top) / rect.height;

    const imgX = Math.round(relX * naturalSize.width);
    const imgY = Math.round(relY * naturalSize.height);

    setCorners((prev) => {
      const candidate: CornerQuad = {
        ...prev,
        [activeCorner]: { x: imgX, y: imgY },
      };
      if (!isConvexCornerQuad(candidate)) {
        setInvalidQuadHint(true);
        return prev;
      }
      setInvalidQuadHint(false);
      return candidate;
    });
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (!activeCorner) return;
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {}
    setActiveCorner(null);
  };

  const handleReset = () => {
    setInvalidQuadHint(false);
    setCorners(clampCornerQuad(initialCorners, naturalSize.width, naturalSize.height));
  };

  const handleFullPage = () => {
    setInvalidQuadHint(false);
    setCorners(getNativeFallbackCorners(naturalSize.width, naturalSize.height, 0));
  };

  const handleAutoDetect = () => {
    const img = loadedImageRef.current;
    if (!img) return;
    const tmp = document.createElement("canvas");
    tmp.width = img.naturalWidth;
    tmp.height = img.naturalHeight;
    const ctx = tmp.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(img, 0, 0);
    const detected = detectDocumentCorners(tmp, 0.03);
    tmp.width = 0;
    tmp.height = 0;
    setInvalidQuadHint(false);
    setCorners(clampCornerQuad(detected, img.naturalWidth, img.naturalHeight));
  };

  const handleDone = () => {
    const safe = clampCornerQuad(corners, naturalSize.width, naturalSize.height);
    onApplyCorners(safe);
    onClose();
  };

  const tl = toPercent(corners.topLeft);
  const tr = toPercent(corners.topRight);
  const br = toPercent(corners.bottomRight);
  const bl = toPercent(corners.bottomLeft);
  const polygonPoints = `${tl.x},${tl.y} ${tr.x},${tr.y} ${br.x},${br.y} ${bl.x},${bl.y}`;

  const activePct = activeCorner ? toPercent(corners[activeCorner]) : null;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-xl w-[96vw] overflow-hidden bg-[#061325] border-blue-900/60 text-white rounded-3xl p-0 shadow-2xl z-[1150]">
        <WaypointWavyBackdrop className="p-4 sm:p-5 flex flex-col max-h-[94dvh]">
          <DialogHeader className="shrink-0 relative z-10 text-left">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-amber-400/15 border border-amber-400/30 flex items-center justify-center text-amber-400 shadow-[0_0_12px_rgba(245,181,68,0.2)]">
                  <Crop className="w-4 h-4" />
                </div>
                <DialogTitle className="text-base sm:text-lg font-bold text-white tracking-wide">
                  Adjust Page Corners
                </DialogTitle>
              </div>
              <WaypointWaveIcon className="w-7 h-4 text-amber-400/80" />
            </div>
            <DialogDescription className="text-xs text-blue-200/75 pt-1">
              Drag the 4 gold corners to include every margin and table line, or tap Full Page.
            </DialogDescription>
          </DialogHeader>

          {/* Quick preset row */}
          <div className="flex items-center justify-between gap-2 mt-2.5 mb-1.5 relative z-10 flex-wrap">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleAutoDetect}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/15 text-[11px] font-semibold text-blue-100 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                Auto-Detect
              </button>
              <button
                type="button"
                onClick={handleFullPage}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/15 text-[11px] font-semibold text-blue-100 cursor-pointer"
              >
                <Maximize className="w-3.5 h-3.5 text-amber-400" />
                Full Page
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/15 text-[11px] font-semibold text-blue-200 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>
            </div>
            {invalidQuadHint && (
              <span className="text-[11px] text-amber-300 font-medium">
                Keep corners in clockwise order
              </span>
            )}
          </div>

          {/* Interactive crop canvas matched 1:1 to exact image dimensions */}
          <div className="flex-1 min-h-[260px] flex items-center justify-center my-2 select-none overflow-hidden relative z-10">
            <div
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="relative inline-flex items-center justify-center max-w-full max-h-[54dvh] touch-none"
              style={{ aspectRatio: `${naturalSize.width} / ${naturalSize.height}` }}
            >
              <img
                ref={imgRef}
                src={imageSrc}
                alt="Captured page for corner crop"
                className="block w-full h-full max-w-full max-h-[54dvh] object-fill pointer-events-none select-none rounded-none border border-blue-900/60 shadow-2xl"
              />

              {/* Darkened outside mask + crisp gold 4-edge outline */}
              <svg
                className="absolute inset-0 w-full h-full pointer-events-none"
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
              >
                <defs>
                  <mask id="wp-crop-cutout-mask">
                    <rect x="0" y="0" width="100" height="100" fill="white" />
                    <polygon points={polygonPoints} fill="black" />
                  </mask>
                </defs>
                <rect
                  x="0"
                  y="0"
                  width="100"
                  height="100"
                  fill="rgba(3, 10, 23, 0.58)"
                  mask="url(#wp-crop-cutout-mask)"
                />
                <polygon
                  points={polygonPoints}
                  fill="rgba(245, 181, 68, 0.08)"
                  stroke="#F5B544"
                  strokeWidth="0.7"
                />
              </svg>

              {/* Accessible 44x44px corner drag handles */}
              {CORNER_KEYS.map((key) => {
                const p = toPercent(corners[key]);
                const isActive = activeCorner === key;

                return (
                  <div
                    key={key}
                    role="slider"
                    aria-label={`Adjust ${key} corner`}
                    onPointerDown={(e) => handlePointerDown(key, e)}
                    style={{
                      left: `${p.x}%`,
                      top: `${p.y}%`,
                      transform: "translate(-50%, -50%)",
                    }}
                    className={`absolute w-11 h-11 rounded-full flex items-center justify-center cursor-grab active:cursor-grabbing transition-transform touch-none z-20 ${
                      isActive ? "scale-125 z-30" : "hover:scale-110"
                    }`}
                  >
                    <div
                      className={`w-6 h-6 rounded-full border-2 border-slate-950 shadow-[0_0_16px_rgba(245,181,68,0.95)] flex items-center justify-center ${
                        isActive ? "bg-amber-300 ring-4 ring-amber-400/40" : "bg-amber-400"
                      }`}
                    >
                      <div className="w-1.5 h-1.5 rounded-full bg-slate-950" />
                    </div>
                  </div>
                );
              })}

              {/* Live 2.2x magnifier loupe positioned opposite the dragged finger */}
              {activeCorner && activePct && (
                <div
                  className="pointer-events-none absolute z-40 rounded-full overflow-hidden border-2 border-amber-400 shadow-[0_12px_30px_rgba(0,0,0,0.85)] bg-[#061325]"
                  style={{
                    width: 112,
                    height: 112,
                    top: activePct.y < 36 ? "auto" : 10,
                    bottom: activePct.y < 36 ? 10 : "auto",
                    left: activePct.x < 50 ? "auto" : 10,
                    right: activePct.x < 50 ? 10 : "auto",
                  }}
                >
                  <canvas ref={loupeCanvasRef} className="w-full h-full block" />
                </div>
              )}
            </div>
          </div>

          <DialogFooter className="flex flex-row items-center justify-between gap-2 shrink-0 pt-3 border-t border-blue-900/40 relative z-10">
            {onRetake ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  onClose();
                  onRetake();
                }}
                className="border-blue-900/50 bg-[#0A1B33]/80 text-blue-200 hover:bg-[#0E2649] text-xs font-semibold h-11 rounded-xl gap-1.5 cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
                Retake Photo
              </Button>
            ) : (
              <Button
                type="button"
                variant="outline"
                onClick={onClose}
                className="border-blue-900/50 bg-[#0A1B33]/80 text-blue-200 hover:bg-[#0E2649] text-xs font-semibold h-11 rounded-xl cursor-pointer"
              >
                Cancel
              </Button>
            )}

            <Button
              type="button"
              onClick={handleDone}
              className="bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 font-bold text-xs h-11 px-6 rounded-xl gap-1.5 shadow-[0_0_16px_rgba(245,181,68,0.3)] cursor-pointer transition-transform active:scale-[0.98]"
            >
              <Check className="w-4 h-4 stroke-[3]" />
              Apply Crop
            </Button>
          </DialogFooter>
        </WaypointWavyBackdrop>
      </DialogContent>
    </Dialog>
  );
}
