import React from "react";
import { Check } from "lucide-react";

interface VaultIepBinderVisualProps {
  studentName: string;
  studentIdLabel: string;
  schoolYear?: string;
  is504Plan?: boolean;
  onClick?: () => void;
}

export function VaultIepBinderVisual({
  studentName,
  studentIdLabel,
  schoolYear = "2026 – 2027",
  is504Plan = false,
  onClick,
}: VaultIepBinderVisualProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-testid="vault-iep-binder-visual"
      title={`Open current ${is504Plan ? "504 Plan" : "IEP"} for ${studentName}`}
      className="group relative shrink-0 w-[166px] sm:w-[186px] lg:w-[200px] aspect-[485/640] select-none cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E7CB86] rounded-md transition-transform duration-200 hover:scale-[1.03]"
      style={{
        filter:
          "drop-shadow(0 16px 26px rgba(0, 2, 10, 0.85)) drop-shadow(0 4px 10px rgba(0, 2, 10, 0.65))",
      }}
    >
      <img
        src="/assets/vault/vault-iep-binder-blank.png"
        alt={`${studentName} IEP / 504 archival binder`}
        draggable={false}
        className="w-full h-full object-contain pointer-events-none"
      />

      {/* Live Dynamic Student Text Seated Cleanly Inside the Cream Parchment Label Card */}
      <div
        className="absolute flex flex-col justify-between text-left text-[#161B26] pointer-events-none overflow-hidden"
        style={{
          left: "23.5%",
          right: "20.8%",
          top: "14.2%",
          bottom: "17.8%",
        }}
      >
        {/* Title Block */}
        <div className="text-center pb-1 border-b border-[#8B7D61]/45">
          <div
            className="text-[12px] sm:text-[13.5px] lg:text-[14.5px] font-bold tracking-[0.04em] text-[#111827] leading-tight"
            style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
          >
            IEP / 504
          </div>
          <div className="text-[5.2px] sm:text-[5.8px] lg:text-[6.2px] font-bold uppercase tracking-[0.05em] text-[#3B3A35] leading-[1.2] mt-0.5">
            INDIVIDUALIZED EDUCATION PROGRAM
            <br />
            OR 504 PLAN
          </div>
        </div>

        {/* Metadata Rows */}
        <div className="py-1.5 space-y-1 border-b border-[#8B7D61]/45 text-[6.5px] sm:text-[7.2px] lg:text-[7.8px] leading-tight">
          <div className="flex items-baseline justify-between gap-1">
            <span className="font-semibold text-[#4B463B] shrink-0">Student:</span>
            <span className="font-bold text-[#111827] truncate text-right">{studentName}</span>
          </div>
          <div className="flex items-baseline justify-between gap-1">
            <span className="font-semibold text-[#4B463B] shrink-0">Student ID:</span>
            <span className="font-mono font-bold text-[#111827] truncate text-right">
              {studentIdLabel}
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-1">
            <span className="font-semibold text-[#4B463B] shrink-0">School Year:</span>
            <span className="font-semibold text-[#111827] truncate text-right">{schoolYear}</span>
          </div>
        </div>

        {/* Plan Type Checkboxes */}
        <div className="pt-1 space-y-1 text-[6px] sm:text-[6.6px] lg:text-[7px] leading-[1.18]">
          <div className="font-bold text-[#2D2A24] tracking-[0.01em]">Plan Type:</div>

          <div className="flex items-start gap-1">
            <span
              className={`mt-[0.5px] w-[8px] h-[8px] sm:w-[9px] sm:h-[9px] rounded-[1.5px] border flex items-center justify-center shrink-0 ${
                !is504Plan
                  ? "border-[#182235] bg-[#182235] text-[#FAF5E6]"
                  : "border-[#5D5648] bg-transparent"
              }`}
            >
              {!is504Plan && <Check className="w-[6.5px] h-[6.5px] stroke-[3.4]" />}
            </span>
            <span className="font-semibold text-[#1C212C]">
              IEP (Individualized Education Program)
            </span>
          </div>

          <div className="flex items-start gap-1">
            <span
              className={`mt-[0.5px] w-[8px] h-[8px] sm:w-[9px] sm:h-[9px] rounded-[1.5px] border flex items-center justify-center shrink-0 ${
                is504Plan
                  ? "border-[#182235] bg-[#182235] text-[#FAF5E6]"
                  : "border-[#5D5648] bg-transparent"
              }`}
            >
              {is504Plan && <Check className="w-[6.5px] h-[6.5px] stroke-[3.4]" />}
            </span>
            <span className="font-semibold text-[#1C212C]">504 Plan (Section 504)</span>
          </div>
        </div>
      </div>
    </button>
  );
}
