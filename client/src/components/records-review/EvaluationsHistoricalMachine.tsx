import React from "react";
import { ArrowDown, ArrowRight, ArrowUp, ChevronLeft, ChevronRight } from "lucide-react";
import type { EvalScoreRow } from "./evaluationsData";

export interface HistoricalMachineCoords {
  titlePlaque: React.CSSProperties;
  leftDial: React.CSSProperties;
  centerDrum: React.CSSProperties;
  centerLabel: React.CSSProperties;
  rightDial: React.CSSProperties;
}

interface EvaluationsHistoricalMachineProps {
  coords: HistoricalMachineCoords;
  currentEvalDate: string;
  rows: EvalScoreRow[];
  selectedRowIdx: number;
  onSelectRowIdx: (idx: number) => void;
  onUpdateRow: (rowId: string, patch: Partial<EvalScoreRow>, commit?: boolean) => void;
}

/**
 * Twin brass porthole Historical Comparison gauge + live Change Over Time delta drum
 * for PG-056-S04 Evaluation Analysis Station.
 */
export function EvaluationsHistoricalMachine({
  coords,
  currentEvalDate,
  rows,
  selectedRowIdx,
  onSelectRowIdx,
  onUpdateRow,
}: EvaluationsHistoricalMachineProps) {
  const row = rows[selectedRowIdx] ?? rows[0] ?? null;

  const hasBoth =
    row !== null &&
    row.standardScore !== null &&
    row.previousScore !== null &&
    Number.isFinite(row.standardScore) &&
    Number.isFinite(row.previousScore);

  const delta = hasBoth ? (row!.standardScore as number) - (row!.previousScore as number) : null;

  const shortArea = row
    ? row.area.replace(/\s*\([^)]*\)/g, "").trim()
    : "No Subtest";

  const deltaText =
    delta === null
      ? "—"
      : delta > 0
      ? `+${delta}`
      : `${delta}`;

  const deltaSummary =
    delta === null
      ? "Add scores"
      : delta > 0
      ? "Improved"
      : delta < 0
      ? "Declined"
      : "Unchanged";

  const deltaSub =
    delta === null
      ? "(Compare prior)"
      : `(${delta > 0 ? `+${delta}` : delta} ${Math.abs(delta) === 1 ? "point" : "points"})`;

  const deltaColor =
    delta === null
      ? "text-[#F2DCAB]"
      : delta > 0
      ? "text-[#6EE7B7]"
      : delta < 0
      ? "text-[#A7F3D0]"
      : "text-[#FDE68A]";

  const parseScoreInput = (val: string): number | null => {
    const trimmed = val.trim();
    if (!trimmed) return null;
    const n = Number(trimmed);
    return Number.isFinite(n) ? Math.max(40, Math.min(160, Math.round(n))) : null;
  };

  return (
    <>
      {/* Top Brushed Brass Plaque: < HISTORICAL COMPARISON > */}
      <div
        style={coords.titlePlaque}
        className="absolute z-20 flex items-center justify-between px-[0.35cqw] gap-[0.2cqw]"
      >
        <button
          type="button"
          disabled={rows.length <= 1}
          onClick={() => onSelectRowIdx((selectedRowIdx - 1 + rows.length) % Math.max(1, rows.length))}
          title="Compare previous subtest"
          className="text-[#2A1906] hover:text-black disabled:opacity-30 cursor-pointer"
        >
          <ChevronLeft className="w-[1.0cqw] h-[1.0cqw] stroke-[2.6]" />
        </button>

        <span className="wp-rre-serif font-extrabold text-[clamp(11px,0.92cqw,17px)] tracking-[0.04em] text-[#1A1004] truncate drop-shadow-[0_1px_0_rgba(255,246,216,0.6)]">
          HISTORICAL COMPARISON
        </span>

        <button
          type="button"
          disabled={rows.length <= 1}
          onClick={() => onSelectRowIdx((selectedRowIdx + 1) % Math.max(1, rows.length))}
          title="Compare next subtest"
          className="text-[#2A1906] hover:text-black disabled:opacity-30 cursor-pointer"
        >
          <ChevronRight className="w-[1.0cqw] h-[1.0cqw] stroke-[2.6]" />
        </button>
      </div>

      {/* Left Glass Porthole Dial: Previous Evaluation */}
      <div
        style={coords.leftDial}
        className="absolute z-20 rounded-full flex flex-col items-center justify-center text-center px-[0.8cqw] py-[0.5cqw] text-[#1A1004] overflow-hidden"
      >
        <div className="wp-rre-serif font-bold text-[clamp(10px,0.82cqw,15px)] leading-tight text-[#2B1C08]">
          Previous Evaluation
        </div>
        {row ? (
          <>
            <input
              type="text"
              value={row.previousDate}
              onChange={(e) => onUpdateRow(row.id, { previousDate: e.target.value }, false)}
              onBlur={() => onUpdateRow(row.id, {}, true)}
              className="w-[82%] bg-transparent text-center text-[clamp(9.5px,0.78cqw,14px)] font-semibold text-[#4B3212] focus:bg-[#FFFDF5]/80 rounded focus:outline-none"
            />
            <div className="w-[84%] border-t border-[#7C5A25]/45 my-[0.18cqw]" />
            <div className="wp-rre-serif font-extrabold text-[clamp(13px,1.15cqw,21px)] leading-tight text-[#140C03] truncate max-w-[92%]">
              {shortArea}
            </div>
            <div className="flex items-center justify-center gap-[0.2cqw] text-[clamp(11px,0.92cqw,17px)] font-bold mt-[0.06cqw]">
              <span>SS:</span>
              <input
                type="text"
                inputMode="numeric"
                value={row.previousScore ?? ""}
                onChange={(e) =>
                  onUpdateRow(row.id, { previousScore: parseScoreInput(e.target.value) }, false)
                }
                onBlur={() => onUpdateRow(row.id, {}, true)}
                placeholder="—"
                className="w-[2.6cqw] bg-transparent hover:bg-[#FFFDF5]/60 focus:bg-[#FFFDF5] text-center font-extrabold rounded focus:outline-none focus:ring-1 focus:ring-[#9E7530]"
              />
            </div>
            <div className="flex items-center justify-center gap-[0.18cqw] text-[clamp(10px,0.82cqw,15px)] font-semibold text-[#3B260A]">
              <span>Percentile:</span>
              <input
                type="text"
                value={row.previousPercentile}
                onChange={(e) =>
                  onUpdateRow(row.id, { previousPercentile: e.target.value }, false)
                }
                onBlur={() => onUpdateRow(row.id, {}, true)}
                placeholder="—"
                className="w-[2.8cqw] bg-transparent hover:bg-[#FFFDF5]/60 focus:bg-[#FFFDF5] text-center font-bold rounded focus:outline-none"
              />
            </div>
          </>
        ) : (
          <div className="text-[clamp(10.5px,0.84cqw,15px)] text-[#5C4321] italic mt-1">
            Add a score row
          </div>
        )}
      </div>

      {/* Center Emerald-Obsidian Backlit Delta Drum */}
      <div
        style={coords.centerDrum}
        className="pointer-events-none absolute z-20 rounded-full flex items-center justify-center gap-[0.18cqw]"
      >
        {delta !== null && delta < 0 ? (
          <ArrowDown className="w-[1.65cqw] h-[1.65cqw] text-[#4ADE80] stroke-[2.8] drop-shadow-[0_0_8px_rgba(74,222,128,0.8)]" />
        ) : delta !== null && delta > 0 ? (
          <ArrowUp className="w-[1.65cqw] h-[1.65cqw] text-[#4ADE80] stroke-[2.8] drop-shadow-[0_0_8px_rgba(74,222,128,0.8)]" />
        ) : (
          <ArrowRight className="w-[1.45cqw] h-[1.45cqw] text-[#FDE68A] stroke-[2.6]" />
        )}
        <span
          className={`wp-rre-serif font-extrabold text-[clamp(17px,1.72cqw,32px)] leading-none tabular-nums drop-shadow-[0_0_10px_rgba(74,222,128,0.75)] ${deltaColor}`}
        >
          {deltaText}
        </span>
      </div>

      {/* Center Lower Brushed Brass Label: CHANGE OVER TIME */}
      <div
        style={coords.centerLabel}
        className="pointer-events-none absolute z-20 flex flex-col items-center justify-center text-center px-[0.25cqw] leading-[1.08]"
      >
        <div className="text-[clamp(9px,0.68cqw,12.5px)] font-extrabold tracking-[0.04em] text-[#2B1B07] uppercase">
          CHANGE OVER TIME
        </div>
        <div className="wp-rre-serif font-extrabold text-[clamp(11.5px,0.96cqw,18px)] text-[#140C03] mt-[0.08cqw]">
          {deltaSummary}
        </div>
        <div className="text-[clamp(9.5px,0.76cqw,14px)] font-bold text-[#3B260A]">
          {deltaSub}
        </div>
      </div>

      {/* Right Glass Porthole Dial: Current Evaluation */}
      <div
        style={coords.rightDial}
        className="absolute z-20 rounded-full flex flex-col items-center justify-center text-center px-[0.8cqw] py-[0.5cqw] text-[#1A1004] overflow-hidden"
      >
        <div className="wp-rre-serif font-bold text-[clamp(10px,0.82cqw,15px)] leading-tight text-[#2B1C08]">
          Current Evaluation
        </div>
        <div className="text-[clamp(9.5px,0.78cqw,14px)] font-semibold text-[#4B3212] truncate max-w-[84%]">
          {currentEvalDate}
        </div>
        {row ? (
          <>
            <div className="w-[84%] border-t border-[#7C5A25]/45 my-[0.18cqw]" />
            <div className="wp-rre-serif font-extrabold text-[clamp(13px,1.15cqw,21px)] leading-tight text-[#140C03] truncate max-w-[92%]">
              {shortArea}
            </div>
            <div className="flex items-center justify-center gap-[0.2cqw] text-[clamp(11px,0.92cqw,17px)] font-bold mt-[0.06cqw]">
              <span>SS:</span>
              <input
                type="text"
                inputMode="numeric"
                value={row.standardScore ?? ""}
                onChange={(e) =>
                  onUpdateRow(row.id, { standardScore: parseScoreInput(e.target.value) }, false)
                }
                onBlur={() => onUpdateRow(row.id, {}, true)}
                placeholder="—"
                className="w-[2.6cqw] bg-transparent hover:bg-[#FFFDF5]/60 focus:bg-[#FFFDF5] text-center font-extrabold rounded focus:outline-none focus:ring-1 focus:ring-[#9E7530]"
              />
            </div>
            <div className="flex items-center justify-center gap-[0.18cqw] text-[clamp(10px,0.82cqw,15px)] font-semibold text-[#3B260A]">
              <span>Percentile:</span>
              <input
                type="text"
                value={row.percentile}
                onChange={(e) => onUpdateRow(row.id, { percentile: e.target.value }, false)}
                onBlur={() => onUpdateRow(row.id, {}, true)}
                placeholder="—"
                className="w-[2.8cqw] bg-transparent hover:bg-[#FFFDF5]/60 focus:bg-[#FFFDF5] text-center font-bold rounded focus:outline-none"
              />
            </div>
          </>
        ) : (
          <div className="text-[clamp(10.5px,0.84cqw,15px)] text-[#5C4321] italic mt-1">
            Add a score row
          </div>
        )}
      </div>
    </>
  );
}
