import React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Cog,
  KeyRound,
  Play,
  ShieldAlert,
  Sparkles,
} from "lucide-react";

export type MasterOperatingMode = "guided" | "assisted" | "fully_automated";

interface RreMasterAutomationConsoleProps {
  operatingMode: MasterOperatingMode;
  onSelectMode: (mode: MasterOperatingMode) => void;
  onRunFullReview: () => void;
  isSwitchingMode?: boolean;
  isRunningFullReview?: boolean;
  isLockedReadOnly?: boolean;
  activeJob?: {
    id: number;
    status: string;
    currentStage: number;
    progressPercent: number;
    progressLabel: string;
    aiPolicyMode: string;
  } | null;
  openExceptionsCount?: number;
  aiRoutingMode?: string;
}

const MODE_OPTIONS: Array<{
  id: MasterOperatingMode;
  label: string;
  shortDesc: string;
  leverAngleDeg: number;
}> = [
  {
    id: "guided",
    label: "GUIDED",
    shortDesc: "Step-by-step with AI prep",
    leverAngleDeg: -38,
  },
  {
    id: "assisted",
    label: "ASSISTED",
    shortDesc: "AI analyzes; you review exceptions",
    leverAngleDeg: 0,
  },
  {
    id: "fully_automated",
    label: "FULLY AUTOMATED",
    shortDesc: "Unattended full review + Blueprint pkg",
    leverAngleDeg: 38,
  },
];

/**
 * Waypoint Realism Mechanical Master Automation Key & 3-Position Selector Lever
 * Mounted cleanly inside the Station 01 central manifold (`left: 22.4%, top: 37.0%, width: 51.4%, height: 13.0%`).
 * Reflects real backend job & exception state — gears rotate ONLY while a real pipeline job is running.
 */
export function RreMasterAutomationConsole({
  operatingMode,
  onSelectMode,
  onRunFullReview,
  isSwitchingMode = false,
  isRunningFullReview = false,
  isLockedReadOnly = false,
  activeJob,
  openExceptionsCount = 0,
  aiRoutingMode = "cloud_approved",
}: RreMasterAutomationConsoleProps) {
  const activeOption =
    MODE_OPTIONS.find((m) => m.id === operatingMode) ?? MODE_OPTIONS[0];
  const jobIsActive =
    isRunningFullReview ||
    activeJob?.status === "queued" ||
    activeJob?.status === "running";
  const jobHasExceptions =
    activeJob?.status === "completed_with_exceptions" ||
    activeJob?.status === "failed" ||
    openExceptionsCount > 0;
  const jobCompletedClean =
    activeJob?.status === "completed" && openExceptionsCount === 0;

  return (
    <div
      style={{
        left: "22.2%",
        top: "37.0%",
        width: "51.6%",
        height: "11.6%",
      }}
      className="absolute z-20 rounded-[0.55cqw] border-[2px] border-[#C5A059]/80 bg-gradient-to-b from-[#0A1F3C]/95 via-[#061428]/96 to-[#030B18]/98 shadow-[0_6px_18px_rgba(0,0,0,0.88),inset_0_1px_1px_rgba(255,235,175,0.28)] px-[0.8cqw] py-[0.42cqw] flex items-center justify-between gap-[0.75cqw]"
    >
      {/* Left: Machined Brass Rotary Key Switch Assembly */}
      <div className="flex items-center gap-[0.6cqw] shrink-0">
        <div
          className="relative w-[3.35cqw] h-[3.35cqw] rounded-full border-[2px] border-[#DFBE77] bg-gradient-to-br from-[#543A15] via-[#261908] to-[#0E0903] shadow-[0_3px_10px_rgba(0,0,0,0.9),inset_0_1px_2px_rgba(255,240,185,0.45)] flex items-center justify-center"
          title={`Master Automation Key — ${activeOption.label}`}
        >
          {/* Detent ticks at -38°, 0°, +38° */}
          <span className="absolute top-[0.22cqw] left-1/2 -translate-x-1/2 w-[0.24cqw] h-[0.24cqw] rounded-full bg-[#FFE394]" />
          <span className="absolute top-[0.46cqw] left-[0.46cqw] w-[0.22cqw] h-[0.22cqw] rounded-full bg-[#C5A059]" />
          <span className="absolute top-[0.46cqw] right-[0.46cqw] w-[0.22cqw] h-[0.22cqw] rounded-full bg-[#C5A059]" />

          {/* Rotating Mechanical Key Blade */}
          <div
            className="w-[0.72cqw] h-[2.2cqw] rounded-full bg-gradient-to-b from-[#FFE6A3] via-[#C5A059] to-[#6E4E1E] border border-[#241606] shadow-[0_2px_5px_rgba(0,0,0,0.95)] transition-transform duration-300 ease-out flex items-center justify-center"
            style={{ transform: `rotate(${activeOption.leverAngleDeg}deg)` }}
          >
            <KeyRound className="w-[0.55cqw] h-[0.55cqw] text-[#1A1004]" />
          </div>
        </div>

        <div className="min-w-0">
          <div className="flex items-center gap-[0.35cqw]">
            <span className="wp-rre-serif font-extrabold uppercase tracking-[0.09em] text-[clamp(9.5px,0.78cqw,14px)] text-[#FFE394] leading-none">
              MASTER AUTOMATION KEY
            </span>
            {aiRoutingMode === "local_only_ai" && (
              <span className="px-[0.32cqw] py-[0.06cqw] rounded border border-emerald-400/50 bg-emerald-950/70 text-[clamp(8px,0.62cqw,11px)] font-mono font-bold text-emerald-300 leading-none">
                LOCAL-ONLY AI
              </span>
            )}
          </div>
          <div className="mt-[0.22cqw] text-[clamp(9px,0.72cqw,13px)] text-[#C8B99B] leading-tight truncate max-w-[14.5cqw]">
            {jobIsActive
              ? activeJob?.progressLabel || "Running automated analysis pipeline…"
              : activeOption.shortDesc}
          </div>
        </div>
      </div>

      {/* Center: 3-Position Brass Detent Switch Track (GUIDED | ASSISTED | FULLY AUTOMATED) */}
      <div
        role="radiogroup"
        aria-label="Records Review Operating Mode"
        data-crofty-target="rre-master-key"
        className="flex-1 flex items-center rounded-[0.38cqw] border border-[#C5A059]/55 bg-[#020A16] p-[0.2cqw] gap-[0.2cqw] shadow-[inset_0_2px_6px_rgba(0,0,0,0.9)]"
      >
        {MODE_OPTIONS.map((opt) => {
          const isSelected = operatingMode === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              disabled={isSwitchingMode || isLockedReadOnly}
              onClick={() => onSelectMode(opt.id)}
              title={`${opt.label}: ${opt.shortDesc}`}
              className={`flex-1 h-[2.45cqw] rounded-[0.28cqw] px-[0.38cqw] flex items-center justify-center text-center transition-all cursor-pointer disabled:opacity-50 ${
                isSelected
                  ? opt.id === "fully_automated"
                    ? "bg-gradient-to-b from-[#34D399] via-[#10B981] to-[#047857] text-[#041A12] border border-[#A7F3D0]/80 shadow-[0_0_12px_rgba(16,185,129,0.55)] font-extrabold"
                    : "bg-gradient-to-b from-[#F5DA92] via-[#C5A059] to-[#8C6828] text-[#1A1004] border border-[#FFF4D4]/80 shadow-[0_0_10px_rgba(223,190,119,0.45)] font-extrabold"
                  : "bg-[#07162B]/80 text-[#C8B99B] hover:text-[#FFF4D4] hover:bg-[#0D2547] border border-transparent font-semibold"
              }`}
            >
              <span className="wp-rre-serif text-[clamp(8.5px,0.72cqw,13.5px)] tracking-[0.04em] leading-none truncate">
                {opt.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* Right: Real-State Run Full Review Trigger & Live Telemetry Lamp */}
      <div className="flex items-center gap-[0.45cqw] shrink-0">
        <button
          type="button"
          data-crofty-target="rre-run-full-review"
          onClick={onRunFullReview}
          disabled={jobIsActive || isLockedReadOnly}
          title={
            isLockedReadOnly
              ? "Review cycle is finalized (read-only). Start a Supplemental Review to run again."
              : "Execute full 9-stage Records Review & Blueprint Call preparation pipeline"
          }
          className={`h-[2.8cqw] px-[0.82cqw] rounded-[0.4cqw] border font-extrabold wp-rre-serif text-[clamp(9.5px,0.82cqw,15px)] tracking-[0.04em] flex items-center gap-[0.35cqw] transition-all cursor-pointer disabled:opacity-65 ${
            jobIsActive
              ? "border-sky-400/70 bg-sky-950/90 text-sky-200 shadow-[0_0_12px_rgba(56,189,248,0.4)]"
              : "border-[#FFE394]/70 bg-gradient-to-b from-[#22C55E] via-[#15803D] to-[#0C4A26] text-[#FFFDF2] hover:brightness-110 active:scale-[0.98] shadow-[0_3px_10px_rgba(0,0,0,0.85)]"
          }`}
        >
          {jobIsActive ? (
            <Cog className="w-[1.05cqw] h-[1.05cqw] animate-spin shrink-0" />
          ) : operatingMode === "fully_automated" ? (
            <Sparkles className="w-[1.05cqw] h-[1.05cqw] shrink-0" />
          ) : (
            <Play className="w-[1.0cqw] h-[1.0cqw] fill-current shrink-0" />
          )}
          <span className="whitespace-nowrap">
            {jobIsActive
              ? `Running ${activeJob?.progressPercent ?? 10}%`
              : "Run Full Review"}
          </span>
        </button>

        {/* Genuine Status Indicator Badge (never simulated!) */}
        {jobHasExceptions ? (
          <div
            title={`${openExceptionsCount} exception(s) require advocate verification`}
            className="flex items-center gap-[0.22cqw] px-[0.4cqw] py-[0.2cqw] rounded border border-amber-400/60 bg-amber-950/85 text-amber-200 text-[clamp(8.5px,0.7cqw,12.5px)] font-bold"
          >
            {activeJob?.status === "failed" ? (
              <ShieldAlert className="w-[0.9cqw] h-[0.9cqw] text-red-400" />
            ) : (
              <AlertTriangle className="w-[0.9cqw] h-[0.9cqw] text-amber-300" />
            )}
            <span>{openExceptionsCount > 0 ? openExceptionsCount : "!"}</span>
          </div>
        ) : jobCompletedClean ? (
          <div
            title="Full draft prepared — ready for human advocate verification on Station 08"
            className="flex items-center gap-[0.22cqw] px-[0.4cqw] py-[0.2cqw] rounded border border-emerald-400/60 bg-emerald-950/85 text-emerald-200 text-[clamp(8.5px,0.7cqw,12.5px)] font-bold"
          >
            <CheckCircle2 className="w-[0.9cqw] h-[0.9cqw] text-emerald-300" />
            <span>Draft</span>
          </div>
        ) : null}
      </div>
    </div>
  );
}
