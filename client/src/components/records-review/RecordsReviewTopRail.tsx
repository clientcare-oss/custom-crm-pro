import React from "react";
import { ArrowLeft } from "lucide-react";

export interface StepDefinition {
  step: number;
  shortNum: string;
  label: string;
  pageId: string;
}

export const RECORDS_REVIEW_STEPS: StepDefinition[] = [
  { step: 1, shortNum: "01", label: "Records Intake", pageId: "PG-056-S01" },
  { step: 2, shortNum: "02", label: "Student Profile", pageId: "PG-056-S02" },
  { step: 3, shortNum: "03", label: "Parent Concerns", pageId: "PG-056-S03" },
  { step: 4, shortNum: "04", label: "Evaluations", pageId: "PG-056-S04" },
  { step: 5, shortNum: "05", label: "IEP Analysis", pageId: "PG-056-S05" },
  { step: 6, shortNum: "06", label: "Alignment", pageId: "PG-056-S06" },
  { step: 7, shortNum: "07", label: "Findings", pageId: "PG-056-S07" },
  { step: 8, shortNum: "08", label: "Advocate Verify", pageId: "PG-056-S08" },
  { step: 9, shortNum: "09", label: "Finalize", pageId: "PG-056-S09" },
];

// Pixel-verified centers of the unified 9 brass-rimmed step medallions across all 9 pages
const STEP_RAIL_CENTERS_PCT = [16.65, 25.45, 34.35, 43.25, 52.15, 60.95, 69.7, 78.15, 86.45];

interface RecordsReviewTopRailProps {
  mode?: "intake" | "binder";
  activeStep: number;
  activePageId: string;
  onSelectStep: (step: number) => void;
  onBackToStudent: () => void;
}

/**
 * Unified 4K Admiralty Top Header & 9-Medallion Stepper Rail carried identically
 * across ALL 9 pages (PG-056-S01 through PG-056-S09) with 0.0px shift:
 * - Flush Top-Left Records Review return plaque inside the capsule bezel
 * - Top-Center WAYPOINT ADVOCATES / RECORDS REVIEW header cleared from brass compass rose
 * - 9 circular brass-rimmed step medallions (01..09) with warm amber active glow
 */
export function RecordsReviewTopRail({
  activeStep,
  activePageId,
  onSelectStep,
  onBackToStudent,
}: RecordsReviewTopRailProps) {
  return (
    <>
      {/* Top-Left Return Plaque — Flush Inside Capsule Bezel */}
      <button
        type="button"
        onClick={onBackToStudent}
        title={`Return to Student Workspace More Hub (${activePageId})`}
        style={{
          left: "15.0%",
          top: "2.3%",
          width: "15.3%",
          height: "5.5%",
        }}
        className="group absolute z-20 flex items-center justify-center gap-[0.38cqw] rounded-full bg-transparent hover:bg-white/[0.08] px-[0.75cqw] text-[#FAF0D7] hover:text-white transition-colors cursor-pointer"
      >
        <ArrowLeft className="w-[0.88cqw] h-[0.88cqw] text-[#DFBE77] opacity-80 group-hover:opacity-100 group-hover:-translate-x-[0.12cqw] transition-all shrink-0" />
        <span className="wp-rre-serif font-semibold text-[0.94cqw] tracking-wide truncate drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]">
          Records Review
        </span>
      </button>

      {/* Top-Center Ornate Header Plaque — Positioned Cleanly Right of Brass Compass Rose */}
      <div
        style={{
          left: "40.5%",
          top: "0.9%",
          width: "25.5%",
          height: "7.4%",
        }}
        className="pointer-events-none absolute z-20 flex flex-col items-center justify-center text-center px-[0.4cqw]"
      >
        <div className="wp-rre-serif font-bold text-[1.24cqw] tracking-[0.09em] text-[#FFF3D1] drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)] leading-none">
          WAYPOINT ADVOCATES
        </div>
        <div className="mt-[0.26cqw] flex items-center justify-center gap-[0.55cqw] w-[88%]">
          <span className="h-[1px] flex-1 bg-gradient-to-r from-transparent to-[#DFBE77]/80" />
          <span className="wp-rre-serif text-[0.72cqw] tracking-[0.2em] text-[#F1D898] uppercase font-semibold leading-none drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
            RECORDS REVIEW
          </span>
          <span className="h-[1px] flex-1 bg-gradient-to-l from-transparent to-[#DFBE77]/80" />
        </div>
      </div>

      {/* Unified 9-Station Circular Brass Medallion Stepper Rail (Carried Through All 9 Pages) */}
      <nav aria-label="Records Review Steps" className="contents">
        {RECORDS_REVIEW_STEPS.map((s, idx) => {
          const isActive = activeStep === s.step;
          const isPast = s.step < activeStep;
          return (
            <button
              key={s.step}
              type="button"
              onClick={() => onSelectStep(s.step)}
              title={`${s.shortNum} ${s.label} (${s.pageId})`}
              style={{
                left: `${STEP_RAIL_CENTERS_PCT[idx]}%`,
                top: "15.5%",
                width: "min(4.95cqw, 8.8cqh)",
                height: "min(4.95cqw, 8.8cqh)",
                transform: "translate(-50%, -50%)",
              }}
              className={`wp-rre-step-pill absolute z-20 rounded-full flex flex-col items-center justify-center px-[0.22cqw] text-center cursor-pointer ${
                isActive
                  ? "wp-rre-step-active-glow border-[1.5px] border-[#FFE598]"
                  : "border border-transparent hover:border-[#F0D182]/75 hover:bg-white/[0.05]"
              }`}
            >
              <span
                className={`wp-rre-serif font-bold text-[0.96cqw] leading-none drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)] ${
                  isActive
                    ? "text-[#8CF5B8]"
                    : isPast
                    ? "text-[#6EE7B7]"
                    : "text-[#F2DCAB]"
                }`}
              >
                {s.shortNum}
              </span>
              <span
                className={`wp-rre-serif text-[0.54cqw] leading-[1.06] font-semibold mt-[0.18cqw] line-clamp-2 drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)] ${
                  isActive ? "text-[#FFF9E6]" : "text-[#E3ECF7]"
                }`}
              >
                {s.label}
              </span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
