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

// Calibrated centers of the 9 upper rail medallions on rre-intake-shell-4k.webp
const INTAKE_RAIL_CENTERS_PCT = [16.2, 25.0, 33.8, 42.55, 51.3, 60.15, 68.9, 77.65, 86.35];

interface RecordsReviewTopRailProps {
  mode: "intake" | "binder";
  activeStep: number;
  activePageId: string;
  onSelectStep: (step: number) => void;
  onBackToStudent: () => void;
}

/**
 * Shared top chrome overlay calibrated to both 4K Admiralty 16:9 chassis artworks:
 * - Flush Top-Left Records Review return plaque inside the capsule bezel
 * - Top-Center WAYPOINT ADVOCATES — RECORDS REVIEW header cleared from brass compass rose
 * - 9-stage horizontal progress rail (engraved circular medallions on Step 01, pill track on Binder)
 */
export function RecordsReviewTopRail({
  mode,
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
          left: mode === "intake" ? "15.2%" : "15.5%",
          top: mode === "intake" ? "2.3%" : "2.5%",
          width: mode === "intake" ? "15.3%" : "15.2%",
          height: mode === "intake" ? "5.5%" : "5.6%",
        }}
        className="absolute z-20 flex items-center justify-center gap-[0.4cqw] rounded-full bg-transparent hover:bg-white/[0.08] px-[0.75cqw] text-[#F7E8C2] hover:text-white transition-colors cursor-pointer"
      >
        <ArrowLeft className="w-[0.9cqw] h-[0.9cqw] text-[#DFBE77] shrink-0" />
        <span className="wp-rre-serif font-semibold text-[0.86cqw] tracking-wide truncate drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
          Records Review
        </span>
      </button>

      {/* Top-Center Ornate Header Plaque — Positioned to Clear Left Compass Rose */}
      <div
        style={{
          left: mode === "intake" ? "40.2%" : "40.4%",
          top: mode === "intake" ? "1.2%" : "1.3%",
          width: mode === "intake" ? "25.4%" : "25.6%",
          height: "7.2%",
        }}
        className="pointer-events-none absolute z-20 flex flex-col items-center justify-center text-center"
      >
        <div className="wp-rre-serif font-bold text-[1.16cqw] tracking-[0.09em] text-[#FFF1CC] drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)] leading-none">
          WAYPOINT ADVOCATES
        </div>
        <div className="text-[0.66cqw] tracking-[0.22em] text-[#DFBE77] uppercase font-medium mt-[0.24cqw] leading-none drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
          — RECORDS REVIEW —
        </div>
      </div>

      {/* 9-Station Stepper Rail */}
      {mode === "intake" ? (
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
                  left: `${INTAKE_RAIL_CENTERS_PCT[idx]}%`,
                  top: "16.0%",
                  width: "4.85cqw",
                  height: "4.85cqw",
                  transform: "translate(-50%, -50%)",
                }}
                className={`wp-rre-step-pill absolute z-20 rounded-full flex flex-col items-center justify-center px-[0.2cqw] text-center cursor-pointer ${
                  isActive
                    ? "wp-rre-step-active-glow border-[1.5px] border-[#FFE394]"
                    : "border border-transparent hover:border-[#DFBE77]/70 hover:bg-white/[0.04]"
                }`}
              >
                <span
                  className={`wp-rre-serif font-bold text-[0.94cqw] leading-none drop-shadow ${
                    isActive
                      ? "text-[#FEF08A]"
                      : isPast
                      ? "text-[#6EE7B7]"
                      : "text-[#E6D0A3]"
                  }`}
                >
                  {s.shortNum}
                </span>
                <span
                  className={`text-[0.49cqw] leading-[1.06] font-medium mt-[0.16cqw] line-clamp-2 ${
                    isActive ? "text-[#FFF9E6]" : "text-[#CBD5E1]"
                  }`}
                >
                  {s.label}
                </span>
              </button>
            );
          })}
        </nav>
      ) : (
        <nav
          aria-label="Records Review Steps"
          style={{ left: "12.2%", top: "12.7%", width: "77.6%", height: "5.4%" }}
          className="absolute z-20 flex items-center justify-between gap-[0.3cqw] px-[0.35cqw]"
        >
          {RECORDS_REVIEW_STEPS.map((s) => {
            const isActive = activeStep === s.step;
            const isPast = s.step < activeStep;
            return (
              <button
                key={s.step}
                type="button"
                onClick={() => onSelectStep(s.step)}
                title={`${s.shortNum} ${s.label} (${s.pageId})`}
                className={`wp-rre-step-pill flex-1 h-[84%] rounded-full border flex items-center justify-center gap-[0.28cqw] px-[0.3cqw] cursor-pointer ${
                  isActive
                    ? "bg-gradient-to-b from-[#453214] to-[#1D1508] border-[#FFE394] text-[#FFF4D4] shadow-[0_0_14px_rgba(251,191,36,0.62)]"
                    : isPast
                    ? "bg-[#081F36]/85 border-emerald-400/55 text-emerald-200 hover:border-emerald-300"
                    : "bg-[#061529]/75 border-[#8C6D3B]/45 text-[#DECBA6] hover:border-[#DFBE77]/75 hover:text-white"
                }`}
              >
                <span className="wp-rre-serif font-bold text-[0.7cqw] shrink-0">
                  {s.shortNum}
                </span>
                <span className="text-[0.6cqw] font-medium truncate">{s.label}</span>
              </button>
            );
          })}
        </nav>
      )}
    </>
  );
}
