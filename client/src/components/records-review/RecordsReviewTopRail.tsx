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

// Unified 9-step wide Admiralty brass oval rail spans cleanly inside the cleaned brass trough
interface RecordsReviewTopRailProps {
  mode?: "intake" | "binder";
  activeStep: number;
  activePageId: string;
  onSelectStep: (step: number) => void;
  onBackToStudent: () => void;
}

/**
 * Unified 4K Admiralty Top Header & 9-Station Wide Brass Oval Stepper Rail carried
 * identically across ALL 9 pages (PG-056-S01 through PG-056-S09) with 0.0px shift:
 * - Flush Top-Left Records Review return plaque inside the capsule bezel
 * - Top-Center WAYPOINT ADVOCATES / RECORDS REVIEW header cleared from brass compass rose
 * - 9 wide horizontal Admiralty brushed-brass oval capsules (01..09) with warm amber active glow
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
        <ArrowLeft className="w-[1.05cqw] h-[1.05cqw] text-[#DFBE77] opacity-80 group-hover:opacity-100 group-hover:-translate-x-[0.12cqw] transition-all shrink-0" />
        <span className="wp-rre-serif font-semibold text-[clamp(14px,1.24cqw,24px)] tracking-wide truncate drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]">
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
        <div className="wp-rre-serif font-bold text-[clamp(18px,1.64cqw,32px)] tracking-[0.08em] text-[#FFF3D1] drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)] leading-none">
          WAYPOINT ADVOCATES
        </div>
        <div className="mt-[0.22cqw] flex items-center justify-center gap-[0.5cqw] w-[92%]">
          <span className="h-[1px] flex-1 bg-gradient-to-r from-transparent to-[#DFBE77]/80" />
          <span className="wp-rre-serif text-[clamp(11.5px,0.96cqw,19px)] tracking-[0.18em] text-[#F1D898] uppercase font-semibold leading-none drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
            RECORDS REVIEW
          </span>
          <span className="h-[1px] flex-1 bg-gradient-to-l from-transparent to-[#DFBE77]/80" />
        </div>
      </div>

      {/* Unified 9-Station Wide Brass Oval Stepper Rail (Carried Through All 9 Pages) */}
      <nav
        aria-label="Records Review Steps"
        style={{
          left: "12.55%",
          top: "12.25%",
          width: "76.4%",
          height: "6.5%",
        }}
        className="absolute z-20 flex items-center"
      >
        {/* Subtle horizontal antique-brass conduit bar connecting all 9 oval stations */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-[1.5%] right-[1.5%] top-1/2 -translate-y-1/2 h-[2px] bg-gradient-to-r from-[#8E6A2C]/70 via-[#E7C679]/85 to-[#8E6A2C]/70 shadow-[0_1px_3px_rgba(0,0,0,0.9)]"
        />

        <div className="relative z-10 w-full h-full flex items-center justify-between gap-[0.12cqw]">
          {RECORDS_REVIEW_STEPS.map((s, idx) => {
            const isActive = activeStep === s.step;
            const isPast = s.step < activeStep;
            return (
              <React.Fragment key={s.step}>
                <button
                  type="button"
                  onClick={() => onSelectStep(s.step)}
                  title={`${s.shortNum} ${s.label} (${s.pageId})`}
                  className={`wp-rre-step-oval flex-1 min-w-0 h-full rounded-[1.35cqw] flex flex-col items-center justify-center px-[0.34cqw] py-[0.1cqw] text-center cursor-pointer overflow-hidden ${
                    isActive
                      ? "wp-rre-step-oval-active"
                      : isPast
                      ? "wp-rre-step-oval-past"
                      : "wp-rre-step-oval-idle"
                  }`}
                >
                  <span
                    className={`wp-rre-serif font-extrabold text-[clamp(11px,1.0cqw,18.5px)] leading-none tracking-[0.06em] drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)] ${
                      isActive
                        ? "text-[#9BF8C3]"
                        : isPast
                        ? "text-[#6EE7B7]"
                        : "text-[#F2DCAB]"
                    }`}
                  >
                    {s.shortNum}
                  </span>
                  <span
                    className={`wp-rre-serif text-[clamp(10px,0.8cqw,15.5px)] leading-[1.06] font-semibold mt-[0.14cqw] max-w-full drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)] ${
                      isActive ? "text-[#FFFDF2]" : "text-[#E6EEF9]"
                    }`}
                  >
                    {s.label}
                  </span>
                </button>

                {idx < RECORDS_REVIEW_STEPS.length - 1 && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none shrink-0 text-[clamp(8px,0.65cqw,12px)] font-bold leading-none text-[#DFBE77]/85 drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)] select-none"
                  >
                    ▸
                  </span>
                )}
              </React.Fragment>
            );
          })}
        </div>
      </nav>
    </>
  );
}
