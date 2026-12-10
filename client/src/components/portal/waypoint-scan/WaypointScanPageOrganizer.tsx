/**
 * Waypoint Scan Page Organizer Drawer
 * Memory-light thumbnail organizer supporting 1 to 80+ scanned pages:
 *  - Uses ~6 KB thumbnail URLs (never loads 80 full-res pages into DOM)
 *  - Jump to any page, reorder (step left/right or move to exact page #), rotate, replace, or remove
 */

import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  ArrowLeft,
  ArrowRight,
  RotateCw,
  RefreshCcw,
  Trash2,
  X,
  Plus,
  Layers,
  Check,
} from "lucide-react";

export interface OrganizerPageSummary {
  id: string;
  thumbUrl: string | null;
  rotation: number;
  width: number;
  height: number;
  byteSize: number;
  enhanced: boolean;
}

interface WaypointScanPageOrganizerProps {
  isOpen: boolean;
  onClose: () => void;
  pages: OrganizerPageSummary[];
  activePageIndex: number;
  onSelectPage: (index: number) => void;
  onMovePage: (fromIndex: number, toIndex: number) => void;
  onRotatePage: (index: number) => void;
  onReplacePage: (index: number) => void;
  onDeletePage: (index: number) => void;
  onAddPage: () => void;
  onFinishScan: () => void;
}

export function WaypointScanPageOrganizer({
  isOpen,
  onClose,
  pages,
  activePageIndex,
  onSelectPage,
  onMovePage,
  onRotatePage,
  onReplacePage,
  onDeletePage,
  onAddPage,
  onFinishScan,
}: WaypointScanPageOrganizerProps) {
  const [movingFromIdx, setMovingFromIdx] = useState<number | null>(null);
  const [targetPosInput, setTargetPosInput] = useState<string>("");

  if (!isOpen) return null;

  const commitMoveToPosition = (fromIdx: number) => {
    const parsed = parseInt(targetPosInput, 10);
    if (!Number.isNaN(parsed)) {
      const clamped = Math.max(1, Math.min(pages.length, parsed)) - 1;
      if (clamped !== fromIdx) {
        onMovePage(fromIdx, clamped);
      }
    }
    setMovingFromIdx(null);
    setTargetPosInput("");
  };

  return (
    <div
      data-testid="scanner-page-organizer"
      className="absolute inset-0 z-40 bg-[#051122]/96 backdrop-blur-md flex flex-col overflow-hidden"
    >
      {/* Header */}
      <div className="shrink-0 flex items-center justify-between gap-3 px-4 py-3 border-b border-blue-900/60 bg-[#071832]">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-amber-400" />
          <h3 className="text-sm sm:text-base font-bold text-white">
            All Pages ({pages.length})
          </h3>
          <span className="text-[11px] text-blue-200/70 hidden sm:inline">
            Tap a page to inspect, or reorder, rotate, replace, or remove.
          </span>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-blue-200 hover:text-white border border-white/10 cursor-pointer"
          aria-label="Close page organizer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Scrollable Thumbnail Grid */}
      <div className="flex-1 overflow-y-auto p-3 sm:p-4">
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {pages.map((p, idx) => {
            const isActive = idx === activePageIndex;
            const isMoving = movingFromIdx === idx;
            return (
              <div
                key={p.id}
                data-testid={`organizer-page-${idx + 1}`}
                className={`rounded-xl p-2 flex flex-col gap-2 border transition-all bg-[#091D3C]/90 ${
                  isActive
                    ? "border-amber-400 ring-2 ring-amber-400/30 shadow-lg"
                    : "border-blue-900/60 hover:border-blue-600/70"
                }`}
              >
                {/* Thumbnail Preview */}
                <button
                  type="button"
                  onClick={() => {
                    onSelectPage(idx);
                    onClose();
                  }}
                  className="relative w-full aspect-[3/4] bg-white rounded-none overflow-hidden border border-slate-300 cursor-pointer flex items-center justify-center"
                >
                  {p.thumbUrl ? (
                    <img
                      src={p.thumbUrl}
                      alt={`Page ${idx + 1}`}
                      loading="lazy"
                      className="w-full h-full object-contain block"
                    />
                  ) : (
                    <span className="text-xs font-bold text-slate-400">Page {idx + 1}</span>
                  )}
                  <span
                    className={`absolute top-1.5 left-1.5 px-2 py-0.5 rounded text-[10px] font-black shadow ${
                      isActive ? "bg-amber-400 text-slate-950" : "bg-slate-950/85 text-white"
                    }`}
                  >
                    #{idx + 1}
                  </span>
                </button>

                {/* Quick Page Controls */}
                {isMoving ? (
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      min={1}
                      max={pages.length}
                      value={targetPosInput}
                      onChange={(e) => setTargetPosInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") commitMoveToPosition(idx);
                        if (e.key === "Escape") setMovingFromIdx(null);
                      }}
                      placeholder={`1-${pages.length}`}
                      autoFocus
                      className="w-full h-7 px-2 rounded-md bg-[#041022] border border-amber-400/60 text-xs text-white font-mono outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => commitMoveToPosition(idx)}
                      className="h-7 px-2 rounded-md bg-amber-400 text-slate-950 text-[11px] font-bold cursor-pointer"
                    >
                      Go
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-1">
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => idx > 0 && onMovePage(idx, idx - 1)}
                        disabled={idx === 0}
                        className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-blue-200 disabled:opacity-30 cursor-pointer"
                        title="Move earlier"
                        aria-label={`Move page ${idx + 1} earlier`}
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => idx < pages.length - 1 && onMovePage(idx, idx + 1)}
                        disabled={idx === pages.length - 1}
                        className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-blue-200 disabled:opacity-30 cursor-pointer"
                        title="Move later"
                        aria-label={`Move page ${idx + 1} later`}
                      >
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                      {pages.length > 3 && (
                        <button
                          type="button"
                          onClick={() => {
                            setMovingFromIdx(idx);
                            setTargetPosInput(String(idx + 1));
                          }}
                          className="px-1.5 py-1 rounded-lg bg-white/5 hover:bg-white/15 text-[10px] font-bold text-amber-300 cursor-pointer"
                          title="Move to specific page number"
                        >
                          #
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => onRotatePage(idx)}
                        className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-blue-200 cursor-pointer"
                        title="Rotate 90°"
                        aria-label={`Rotate page ${idx + 1}`}
                      >
                        <RotateCw className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onReplacePage(idx);
                        }}
                        className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-amber-300 cursor-pointer"
                        title="Retake / Replace page"
                        aria-label={`Replace page ${idx + 1}`}
                      >
                        <RefreshCcw className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeletePage(idx)}
                        className="p-1.5 rounded-lg bg-red-950/50 hover:bg-red-900/70 text-red-300 cursor-pointer"
                        title="Remove page"
                        aria-label={`Remove page ${idx + 1}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom Action Footer */}
      <div className="shrink-0 px-4 py-3 border-t border-blue-900/60 bg-[#071832] flex items-center gap-3">
        <Button
          type="button"
          onClick={() => {
            onClose();
            onAddPage();
          }}
          className="flex-1 bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 font-extrabold text-xs sm:text-sm h-11 rounded-xl gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4 stroke-[3]" />
          Add Page
        </Button>
        <Button
          type="button"
          onClick={() => {
            onClose();
            onFinishScan();
          }}
          className="flex-1 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs sm:text-sm h-11 rounded-xl gap-1.5 cursor-pointer"
        >
          <Check className="w-4 h-4 stroke-[3]" />
          Finish Scan ({pages.length})
        </Button>
      </div>
    </div>
  );
}
