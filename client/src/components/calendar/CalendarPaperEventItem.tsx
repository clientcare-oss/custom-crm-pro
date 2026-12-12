import React from "react";
import { AlertCircle, ChevronRight, Paperclip } from "lucide-react";
import {
  CalendarOrbCategoryKey,
  getCategoryPaperPalette,
} from "./calendarCategoryHelpers";

export interface CalendarDraftPreview {
  /** YYYY-MM-DD local date key */
  dateStr: string;
  /** 24h HH:MM string (e.g. "10:00") */
  startTime: string;
  /** Duration in minutes */
  durationMinutes: number;
  /** Category key controlling watercolor pigment tint */
  categoryKey: CalendarOrbCategoryKey;
  /** Optional custom hex color */
  customColorHex?: string | null;
  /** Short meeting type label */
  meetingTypeLabel: string;
  /** Optional selected student or family name */
  studentName?: string;
  /** Lifecycle animation state */
  phase: "painting" | "erasing";
  /** Increments when moving dates to replay subtle left-to-right brush sweep */
  paintRevision: number;
  /** Indicator tag displayed alongside ink text */
  badgeLabel: "Draft" | "Hold";
}

export function formatDraftInkLabel(draft: CalendarDraftPreview): string {
  const [hRaw, mRaw] = (draft.startTime || "10:00").split(":").map((n) => parseInt(n, 10));
  const h24 = Number.isFinite(hRaw) ? hRaw : 10;
  const min = Number.isFinite(mRaw) ? mRaw : 0;
  const ampm = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 || 12;
  const timeShort = min === 0 ? `${h12} ${ampm}` : `${h12}:${String(min).padStart(2, "0")} ${ampm}`;

  const shortStudent = (draft.studentName || "").trim();
  const shortType = (draft.meetingTypeLabel || "").trim();

  if (shortStudent) {
    const parts = shortStudent.split(/\s+/);
    const compactStudent =
      parts.length >= 2 ? `${parts[0]} ${parts[parts.length - 1][0]}.` : parts[0];
    const compactType = shortType
      .replace(/Annual\s+IEP\s+Meeting/i, "IEP")
      .replace(/IEP\s+Meeting/i, "IEP")
      .replace(/504\s+Meeting/i, "504")
      .replace(/Discovery\s+Call/i, "Discovery")
      .replace(/1:1\s+with\s+Advocate/i, "1:1")
      .replace(/\s+Meeting$/i, "");
    return `${timeShort} · ${compactType} – ${compactStudent}`;
  }

  if (shortType && !/^annual iep meeting$/i.test(shortType)) {
    const compactType = shortType
      .replace(/IEP\s+Meeting/i, "IEP")
      .replace(/Discovery\s+Call/i, "Discovery")
      .replace(/\s+Meeting$/i, "");
    return `${timeShort} · ${compactType}`;
  }

  return `${timeShort} · ${draft.badgeLabel}`;
}

interface CalendarPaperEventItemProps {
  id: string | number;
  label: string;
  titleTooltip: string;
  categoryKey: CalendarOrbCategoryKey;
  customColorHex?: string | null;
  /** True for tentative holds, pending proposals, or active scheduling drafts */
  isWatercolor: boolean;
  /** Visible indicator tag on watercolor strips ("Hold" or "Draft") */
  watercolorTag?: "Hold" | "Draft";
  /** True for saved tentative holds so the brass paperclip accent remains visible */
  showHoldPaperclip?: boolean;
  isNeedsCoverage?: boolean;
  isCancelled?: boolean;
  /** Plays the physical paper settling over watercolor animation on confirmed save */
  isJustConfirmed?: boolean;
  /** For active scheduling draft previews */
  draftPhase?: "painting" | "erasing";
  /** Optional subtle visual variation index */
  variantIndex?: number;
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  className?: string;
}

/**
 * Renders an individual appointment on the Waypoint Calendar:
 * - Confirmed appointments: matte physical pastel paper strip with rag fibers,
 *   slightly organic physical edges, darker left pigment strip, and dark navy ink.
 * - Tentative holds & live scheduling drafts: translucent watercolor brushstroke
 *   painted directly onto parchment with feathered bristles and Hold/Draft indicator.
 */
export const CalendarPaperEventItem: React.FC<CalendarPaperEventItemProps> = ({
  id,
  label,
  titleTooltip,
  categoryKey,
  customColorHex,
  isWatercolor,
  watercolorTag,
  showHoldPaperclip = false,
  isNeedsCoverage = false,
  isCancelled = false,
  isJustConfirmed = false,
  draftPhase,
  variantIndex = 0,
  onClick,
  className = "",
}) => {
  const palette = getCategoryPaperPalette(categoryKey, customColorHex);
  const hashSeed =
    typeof id === "number"
      ? Math.abs(id)
      : Math.abs(
          String(id)
            .split("")
            .reduce((acc, ch) => acc + ch.charCodeAt(0), 0)
        ) + variantIndex;
  const isVariantB = hashSeed % 2 === 1;

  if (isWatercolor) {
    const phaseClass =
      draftPhase === "painting"
        ? "wp-cal-draft-paint-in"
        : draftPhase === "erasing"
          ? "wp-cal-draft-erase"
          : "";

    const styleVars = {
      "--wp-wc-color": palette.watercolorColor,
    } as React.CSSProperties;

    return (
      <button
        type="button"
        onClick={onClick}
        title={titleTooltip}
        style={styleVars}
        data-testid={draftPhase ? "calendar-draft-watercolor" : "calendar-hold-watercolor"}
        data-event-surface="watercolor"
        className={`wp-cal-watercolor-strip ${isVariantB ? "wp-wc-variant-b" : ""} ${phaseClass} ${className}`}
      >
        <span aria-hidden="true" className="wp-cal-watercolor-wash" />
        <span aria-hidden="true" className="wp-cal-watercolor-bloom" />
        <span className="wp-cal-watercolor-content">
          {showHoldPaperclip && (
            <Paperclip
              aria-hidden="true"
              className="w-3 h-3 shrink-0 -rotate-45 text-[#7A541C] drop-shadow-[0_0.5px_0_rgba(255,250,235,0.65)]"
            />
          )}
          <span className="wp-cal-watercolor-text">{label}</span>
          {watercolorTag && !label.toLowerCase().includes(watercolorTag.toLowerCase()) && (
            <span className="wp-cal-wc-tag">{watercolorTag}</span>
          )}
        </span>
      </button>
    );
  }

  const stripStyleVars = {
    "--wp-strip-bg": palette.paperBg,
    "--wp-strip-edge": isNeedsCoverage ? "#A83344" : palette.paperEdge,
    "--wp-wc-color": palette.watercolorColor,
  } as React.CSSProperties;

  const stripButton = (
    <button
      type="button"
      onClick={onClick}
      title={titleTooltip}
      style={stripStyleVars}
      data-testid="calendar-confirmed-paper-strip"
      data-event-surface="paper"
      className={`wp-cal-paper-strip ${isVariantB ? "wp-paper-edge-b" : "wp-paper-edge-a"} ${
        isNeedsCoverage ? "is-needs-coverage" : ""
      } ${isCancelled ? "is-cancelled" : ""} ${
        isJustConfirmed ? "wp-cal-confirm-settle" : ""
      } ${className}`}
    >
      <span className="wp-cal-paper-strip-content">
        {isNeedsCoverage && (
          <AlertCircle
            aria-hidden="true"
            className="w-3 h-3 shrink-0 text-[#9B2235]"
          />
        )}
        <span className="wp-cal-paper-strip-text">{label}</span>
      </span>
    </button>
  );

  if (isJustConfirmed) {
    return (
      <div className="wp-cal-confirm-settle-wrap" style={stripStyleVars}>
        <span aria-hidden="true" className="wp-cal-confirm-under-wash" />
        {stripButton}
      </div>
    );
  }

  return stripButton;
};

interface CalendarMorePaperStripProps {
  count: number;
  onClick: (e: React.MouseEvent<HTMLButtonElement>) => void;
  ariaLabel?: string;
}

/**
 * Dark navy matte paper strip for "+X more" overflow cells with warm ivory label
 * and small brushed-brass right chevron.
 */
export const CalendarMorePaperStrip: React.FC<CalendarMorePaperStripProps> = ({
  count,
  onClick,
  ariaLabel,
}) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={ariaLabel || `View ${count} more appointments`}
    data-testid="calendar-more-paper-strip"
    className="wp-cal-more-paper-strip"
  >
    <span className="relative z-[1] truncate">+{count} more</span>
    <ChevronRight
      aria-hidden="true"
      className="relative z-[1] w-3 h-3 shrink-0 text-[#E6C57A]"
    />
  </button>
);
