/**
 * Stage 2: Post-Capture Page Review & Rapid Multi-Page Loop
 * Shows the corrected page, a clear page count, unobtrusive edit controls (Adjust Corners,
 * Rotate, Replace, Remove, All Pages organizer, optional Fill & Sign), and two easy-reach
 * bottom thumb actions: "Add Page" and "Finish Scan".
 */

import React, { useState, useRef, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import {
  RotateCw,
  Crop,
  Plus,
  Trash2,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  RefreshCcw,
  Check,
  ZoomIn,
  ZoomOut,
  Layers,
  PenTool,
  Eye,
  ChevronsUpDown,
} from "lucide-react";
import {
  WaypointScanPageOrganizer,
  type OrganizerPageSummary,
} from "./WaypointScanPageOrganizer";

interface WaypointScanStage2ReviewProps {
  pages: OrganizerPageSummary[];
  activePageIndex: number;
  activePageImageUrl: string | null;
  hasOriginalForActivePage: boolean;
  isShowingOriginal: boolean;
  onSelectPageIndex: (idx: number) => void;
  onMovePage: (fromIdx: number, toIdx: number) => void;
  onReplacePage: (idx: number) => void;
  onRotatePage: (idx: number, direction?: "cw" | "ccw") => void;
  onToggleOriginal: () => void;
  onAdjustEdges?: () => void;
  onAddPage: () => void;
  onFinishScan: () => void;
  onOpenFillSign: () => void;
  onDeletePage: (idx: number) => void;
  blurWarning: string | null;
  isFullscreen?: boolean;
  isSaving?: boolean;
  saveProgressLabel?: string | null;
}

export function WaypointScanStage2Review({
  pages,
  activePageIndex,
  activePageImageUrl,
  hasOriginalForActivePage,
  isShowingOriginal,
  onSelectPageIndex,
  onMovePage,
  onReplacePage,
  onRotatePage,
  onToggleOriginal,
  onAdjustEdges,
  onAddPage,
  onFinishScan,
  onOpenFillSign,
  onDeletePage,
  blurWarning,
  isFullscreen = false,
  isSaving = false,
  saveProgressLabel = null,
}: WaypointScanStage2ReviewProps) {
  const [zoomLevel, setZoomLevel] = useState<number>(1.0);
  const [fitMode, setFitMode] = useState<"page" | "width">("page");
  const [organizerOpen, setOrganizerOpen] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setZoomLevel(1.0);
    setFitMode("page");
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({ top: 0, behavior: "auto" });
    }
  }, [activePageIndex]);

  const handleZoomIn = useCallback(() => {
    setZoomLevel((z) => Math.min(3.0, +(z + 0.25).toFixed(2)));
  }, []);

  const handleZoomOut = useCallback(() => {
    setZoomLevel((z) => Math.max(0.5, +(z - 0.25).toFixed(2)));
  }, []);

  const handleResetZoom = useCallback(() => {
    setZoomLevel(1.0);
    setFitMode("page");
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        setZoomLevel((z) =>
          e.deltaY < 0
            ? Math.min(3.0, +(z + 0.2).toFixed(2))
            : Math.max(0.5, +(z - 0.2).toFixed(2))
        );
      }
    };
    container.addEventListener("wheel", onWheel, { passive: false });
    return () => container.removeEventListener("wheel", onWheel);
  }, []);

  if (pages.length === 0) return null;

  const baseHeightVh = isFullscreen ? 74 : 56;
  const isZoomed = zoomLevel !== 1.0;

  const sheetStyle: React.CSSProperties =
    fitMode === "width"
      ? {
          width: isZoomed ? `${Math.round(zoomLevel * 100)}%` : "100%",
          maxWidth: isZoomed ? "none" : "100%",
          height: "auto",
        }
      : {
          height: isZoomed ? `${baseHeightVh * zoomLevel}vh` : `${baseHeightVh}vh`,
          maxHeight: isZoomed ? "none" : `${baseHeightVh}vh`,
          maxWidth: isZoomed ? "none" : "100%",
          width: "auto",
        };

  return (
    <div
      data-testid="scanner-review-stage"
      className={`relative flex-1 flex flex-col items-center justify-between min-h-0 w-full mx-auto gap-2 ${
        isFullscreen ? "max-w-none h-full" : "max-w-5xl"
      }`}
    >
      {/* Top Bar: Clear Page Count, Page Navigator & Compact Edit Tools */}
      <div className="w-full shrink-0 flex items-center justify-between gap-2 px-2.5 sm:px-3 py-1.5 rounded-xl bg-[#081B36]/95 border border-blue-900/60 shadow-md z-20 flex-wrap">
        {/* Left: Clear Page Count & True Page Navigation */}
        <div className="flex items-center gap-1.5">
          {pages.length > 1 && (
            <button
              type="button"
              onClick={() => onSelectPageIndex(Math.max(0, activePageIndex - 1))}
              disabled={activePageIndex === 0}
              className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-blue-100 disabled:opacity-30 border border-white/10 cursor-pointer"
              title="Previous page"
              aria-label="Previous page"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            data-testid="scanner-page-count-badge"
            onClick={() => setOrganizerOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-amber-400 text-slate-950 font-black text-xs shadow-sm cursor-pointer hover:bg-amber-300"
            title="Open page organizer to reorder or manage pages"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>
              Page {activePageIndex + 1} of {pages.length}
            </span>
          </button>

          {pages.length > 1 && (
            <button
              type="button"
              onClick={() => onSelectPageIndex(Math.min(pages.length - 1, activePageIndex + 1))}
              disabled={activePageIndex === pages.length - 1}
              className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-blue-100 disabled:opacity-30 border border-white/10 cursor-pointer"
              title="Next page"
              aria-label="Next page"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Right: Single-Row Page Editing Controls */}
        <div className="flex items-center gap-1 sm:gap-1.5 ml-auto flex-wrap">
          {onAdjustEdges && (
            <button
              type="button"
              data-testid="scanner-adjust-corners-btn"
              onClick={onAdjustEdges}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-blue-100 border border-white/15 text-xs font-semibold cursor-pointer"
              title="Drag 4 corners to adjust crop"
            >
              <Crop className="w-3.5 h-3.5 text-amber-400" />
              <span className="hidden sm:inline">Adjust Corners</span>
            </button>
          )}

          <button
            type="button"
            data-testid="scanner-rotate-page-btn"
            onClick={() => onRotatePage(activePageIndex, "cw")}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-blue-100 border border-white/15 text-xs font-semibold cursor-pointer"
            title="Rotate 90° clockwise"
          >
            <RotateCw className="w-3.5 h-3.5 text-amber-400" />
            <span className="hidden sm:inline">Rotate</span>
          </button>

          <button
            type="button"
            data-testid="scanner-retake-page-btn"
            onClick={() => onReplacePage(activePageIndex)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-blue-100 border border-white/15 text-xs font-semibold cursor-pointer"
            title="Retake & replace this page"
          >
            <RefreshCcw className="w-3.5 h-3.5 text-sky-300" />
            <span className="hidden sm:inline">Retake</span>
          </button>

          {hasOriginalForActivePage && (
            <button
              type="button"
              onClick={onToggleOriginal}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                isShowingOriginal
                  ? "bg-blue-500/25 border-blue-400/60 text-white"
                  : "bg-white/5 hover:bg-white/15 border-white/15 text-blue-200"
              }`}
              title="Compare enhanced scan vs original photo"
            >
              <Eye className="w-3.5 h-3.5 text-blue-300" />
              <span className="hidden md:inline">
                {isShowingOriginal ? "Original" : "Enhanced"}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenFillSign}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-blue-200 border border-white/15 text-xs font-semibold cursor-pointer"
            title="Optional: add checkmark, date, or signature"
          >
            <PenTool className="w-3.5 h-3.5 text-blue-300" />
            <span className="hidden md:inline">Sign</span>
          </button>

          <button
            type="button"
            data-testid="scanner-remove-page-btn"
            onClick={() => onDeletePage(activePageIndex)}
            className="p-1.5 rounded-lg bg-red-950/45 hover:bg-red-900/70 text-red-300 border border-red-800/40 cursor-pointer"
            title="Remove this page"
            aria-label="Remove this page"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Corrected Page Preview Viewport */}
      <div className="relative flex-1 min-h-0 w-full flex flex-col items-center justify-center overflow-hidden">
        <div
          ref={scrollContainerRef}
          className="relative w-full h-full overflow-y-auto overflow-x-auto py-3 px-2 sm:px-5 flex flex-col items-center justify-start rounded-2xl bg-black/25 border border-blue-950/70 shadow-inner"
        >
          <div
            className={`relative bg-white rounded-none shadow-[0_20px_50px_rgba(0,0,0,0.8)] border border-slate-300 flex items-center justify-center shrink-0 ${
              isZoomed || fitMode === "width" ? "my-1" : "my-auto"
            }`}
            style={sheetStyle}
          >
            {activePageImageUrl ? (
              <img
                src={activePageImageUrl}
                alt={`Scanned page ${activePageIndex + 1} of ${pages.length}`}
                className="w-full h-full object-contain pointer-events-none select-none rounded-none block"
              />
            ) : (
              <div className="w-64 h-80 flex items-center justify-center text-slate-400 text-xs">
                Loading page {activePageIndex + 1}...
              </div>
            )}

            {blurWarning && (
              <div className="absolute top-2.5 inset-x-2.5 p-2 rounded-xl bg-amber-500/95 text-slate-950 text-xs font-bold flex items-center gap-2 shadow-lg z-20">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{blurWarning}</span>
              </div>
            )}
          </div>
        </div>

        {/* Compact Zoom Controls HUD (bottom-right of sheet) */}
        <div className="absolute bottom-3 right-3 z-20 flex items-center gap-0.5 p-1 rounded-xl bg-[#081B36]/90 border border-blue-800/60 shadow-lg backdrop-blur-md">
          <button
            type="button"
            onClick={handleZoomOut}
            disabled={zoomLevel <= 0.5}
            className="p-1.5 rounded-lg hover:bg-white/10 text-blue-200 disabled:opacity-30 cursor-pointer"
            title="Zoom out"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleResetZoom}
            className="px-1.5 py-0.5 text-[11px] font-mono font-bold text-amber-400 hover:bg-white/10 rounded cursor-pointer min-w-[40px] text-center"
            title="Reset zoom"
          >
            {Math.round(zoomLevel * 100)}%
          </button>
          <button
            type="button"
            onClick={handleZoomIn}
            disabled={zoomLevel >= 3.0}
            className="p-1.5 rounded-lg hover:bg-white/10 text-blue-200 disabled:opacity-30 cursor-pointer"
            title="Zoom in"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setFitMode((m) => (m === "page" ? "width" : "page"))}
            className={`p-1.5 rounded-lg cursor-pointer ${
              fitMode === "width"
                ? "bg-amber-400 text-slate-950"
                : "hover:bg-white/10 text-blue-200"
            }`}
            title={fitMode === "width" ? "Fit full page" : "Fit width to inspect small print"}
          >
            <ChevronsUpDown className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Bottom Thumb-Reach Bar: Two Clear Primary Actions ("Add Page" + "Finish Scan") */}
      <div className="w-full shrink-0 pt-2 pb-1 border-t border-blue-900/50 px-1 sm:px-2 max-w-xl flex flex-col gap-1.5">
        {saveProgressLabel && (
          <div className="text-center text-[11px] font-semibold text-amber-300">
            {saveProgressLabel}
          </div>
        )}
        <div className="w-full flex items-center gap-3">
          <Button
            type="button"
            data-testid="scanner-add-page-btn"
            disabled={isSaving}
            onClick={onAddPage}
            className="flex-[1.25] bg-gradient-to-r from-[#E5C67E] via-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 font-black text-sm h-12 rounded-2xl gap-2 shadow-[0_0_22px_rgba(245,181,68,0.35)] cursor-pointer active:scale-[0.98]"
          >
            <Plus className="w-5 h-5 stroke-[3]" />
            <span>Add Page</span>
          </Button>

          <Button
            type="button"
            data-testid="scanner-finish-scan-btn"
            disabled={isSaving}
            onClick={onFinishScan}
            className="flex-1 bg-[#0C274E] hover:bg-[#13386B] border-2 border-emerald-400/70 text-white font-extrabold text-sm h-12 rounded-2xl gap-2 shadow-lg cursor-pointer active:scale-[0.98]"
          >
            <Check className="w-4 h-4 text-emerald-400 stroke-[3]" />
            <span>{isSaving ? "Saving..." : "Finish Scan"}</span>
          </Button>
        </div>
      </div>

      {/* Slide-over All Pages Organizer */}
      <WaypointScanPageOrganizer
        isOpen={organizerOpen}
        onClose={() => setOrganizerOpen(false)}
        pages={pages}
        activePageIndex={activePageIndex}
        onSelectPage={onSelectPageIndex}
        onMovePage={onMovePage}
        onRotatePage={(idx) => onRotatePage(idx, "cw")}
        onReplacePage={onReplacePage}
        onDeletePage={onDeletePage}
        onAddPage={onAddPage}
        onFinishScan={onFinishScan}
      />
    </div>
  );
}

export default WaypointScanStage2Review;
