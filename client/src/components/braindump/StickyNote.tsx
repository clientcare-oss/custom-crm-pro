import React from "react";
import { BrainItem, getCategoryStyle, PRIORITY_CONFIG } from "./types";
import Pushpin, { PinColor } from "./Pushpin";
import { Calendar, Star, Link2, CheckCircle2, Target } from "lucide-react";

interface StickyNoteProps {
  note: BrainItem;
  onClick: (note: BrainItem) => void;
  onSelectForAction?: (note: BrainItem) => void;
  onTogglePin?: (note: BrainItem) => void;
  isSelected?: boolean;
  index: number;
}

// Gentle natural corkboard tilt angles matching the photorealistic studio layout
const TILT_DEGREES = [-1.6, 0.9, -1.2, 1.4, -0.8, 1.1, -1.5, 0.7, -0.9, 1.3];
const PIN_COLORS: PinColor[] = ["blue", "yellow", "magenta", "yellow", "blue", "yellow", "green", "blue", "purple", "yellow", "purple", "blue", "yellow", "magenta", "blue"];

function formatShortDate(raw?: string | Date | null): string {
  if (!raw) return "";
  try {
    const d = typeof raw === "string" ? new Date(raw) : raw;
    if (Number.isNaN(d.getTime())) return typeof raw === "string" ? raw : "";
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  } catch {
    return typeof raw === "string" ? raw : "";
  }
}

export default function StickyNote({
  note,
  onClick,
  onSelectForAction,
  onTogglePin,
  isSelected = false,
  index,
}: StickyNoteProps) {
  const angle =
    typeof note.wallRotation === "number" && note.wallRotation !== 0
      ? note.wallRotation
      : TILT_DEGREES[index % TILT_DEGREES.length];

  const pinColor = (note.pinColor as PinColor) || PIN_COLORS[index % PIN_COLORS.length];
  const priorityInfo = PRIORITY_CONFIG[note.priority] || PRIORITY_CONFIG.medium;
  const displayDate = formatShortDate(note.bringUpDate) || formatShortDate(note.createdAt) || "Today";
  const isDone = note.status === "done";
  const categoryStyle = getCategoryStyle(note.category);

  const isHigh = note.priority === "high" || note.priority === "urgent";
  const isLow = note.priority === "low";

  return (
    <div
      onClick={() => onClick(note)}
      style={{ transform: `rotate(${angle}deg)` }}
      className={`wp-sticky-wrap group w-full ${isSelected ? "wp-sticky-wrap-selected" : ""}`}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onClick(note);
        }
      }}
    >
      {/* Photorealistic 3D Acrylic Pushpin centered at top */}
      <div className="absolute -top-2.5 left-1/2 -translate-x-1/2 z-20 transition-transform duration-200 group-hover:-translate-y-0.5">
        <Pushpin color={pinColor} size={30} />
      </div>

      {/* Curled Tactile Yellow Sticky Note Paper */}
      <div className={`wp-sticky-paper ${isDone ? "wp-sticky-paper-done" : ""}`}>
        {/* Top-left subtle target button to select note for bottom Take Action dock without opening modal */}
        {onSelectForAction && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelectForAction(note);
            }}
            title={isSelected ? "Selected for Take Action" : "Select for Take Action dock"}
            aria-label={`Select ${note.title} for Take Action`}
            className={`absolute top-1.5 left-1.5 p-1 rounded-full transition-opacity cursor-pointer ${
              isSelected
                ? "opacity-100 bg-[#b57c16]/25 text-[#5c3b07]"
                : "opacity-0 group-hover:opacity-85 hover:bg-black/10 text-[#5c4a26]"
            }`}
          >
            <Target className="w-3.5 h-3.5" />
          </button>
        )}

        {/* Top-right indicators: Pin Star & Task Link */}
        <div className="absolute top-1.5 right-2 flex items-center gap-1">
          {note.taskConvertedId && (
            <span title="Converted to CRM Task" className="text-[#2e5a44]">
              <Link2 className="w-3.5 h-3.5 stroke-[2.2]" />
            </span>
          )}
          {isDone && (
            <span title="Done" className="text-[#276743]">
              <CheckCircle2 className="w-3.5 h-3.5 stroke-[2.2]" />
            </span>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onTogglePin?.(note);
            }}
            title={note.pinned ? "Unpin idea" : "Pin idea to top"}
            aria-label={note.pinned ? `Unpin ${note.title}` : `Pin ${note.title}`}
            className={`p-0.5 rounded transition-opacity cursor-pointer ${
              note.pinned
                ? "opacity-100 text-[#8a5708]"
                : "opacity-0 group-hover:opacity-75 text-[#6b5428] hover:text-[#8a5708]"
            }`}
          >
            <Star
              className={`w-3.5 h-3.5 ${note.pinned ? "fill-[#d8931a] stroke-[#6e4206]" : "stroke-[1.9]"}`}
            />
          </button>
        </div>

        {/* Handwritten Idea Content */}
        <div className="space-y-1 pr-3 pt-1">
          <h3
            className={`wp-sticky-handwriting line-clamp-3 ${
              isDone ? "line-through opacity-65" : ""
            }`}
          >
            {note.title}
          </h3>

          {note.body && (
            <p className="wp-sticky-body-hand line-clamp-2 opacity-85">{note.body}</p>
          )}
        </div>

        {/* Soft Pastel Category & Tag Pills */}
        <div className="pt-2.5 flex flex-wrap gap-1.5 items-center">
          <span
            className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold border ${categoryStyle.bg} ${categoryStyle.text} ${categoryStyle.border}`}
          >
            {note.category}
          </span>
          {(note.tags || []).slice(0, 1).map((tag) => {
            const tagStyle = getCategoryStyle(tag);
            return (
              <span
                key={tag}
                className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold border ${tagStyle.bg} ${tagStyle.text} ${tagStyle.border}`}
              >
                {tag}
              </span>
            );
          })}
        </div>

        {/* Bottom Row: Calendar Date + Circular Priority Marker */}
        <div className="pt-2 mt-2 border-t border-[#8f6a20]/18 flex items-center justify-between text-[11px]">
          <span className="inline-flex items-center gap-1.5 text-[#3b311f] font-medium">
            <Calendar className="w-3 h-3 text-[#4e4028] shrink-0" />
            <span className="tracking-tight">{displayDate}</span>
          </span>

          <span className="inline-flex items-center gap-1">
            <span
              className={`w-3.5 h-3.5 rounded-full inline-flex items-center justify-center text-[9px] font-black text-white shrink-0 ${
                isHigh ? "bg-[#c83b2b]" : isLow ? "bg-[#438e49]" : "bg-[#2c6cb0]"
              }`}
            >
              {isHigh ? "!" : isLow ? "↓" : "i"}
            </span>
            <span
              className={`text-[10.5px] font-bold ${
                isHigh ? "text-[#a72e20]" : isLow ? "text-[#2c6e32]" : "text-[#26527f]"
              }`}
            >
              {priorityInfo.label}
            </span>
          </span>
        </div>
      </div>
    </div>
  );
}
