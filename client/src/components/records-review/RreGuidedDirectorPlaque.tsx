import React, { useState } from "react";
import {
  AlertTriangle,
  BookOpenCheck,
  CheckCircle2,
  Cog,
  Cpu,
  History,
  Lock,
  PlusCircle,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export interface StationGuideCopy {
  stationNumber: number;
  title: string;
  whyHere: string;
  whatToDo: string;
  howToComplete: string;
  whatHappensNext: string;
}

export const STATION_GUIDE_MAP: Record<number, StationGuideCopy> = {
  1: {
    stationNumber: 1,
    title: "01 · Records Intake Station",
    whyHere: "Verify the student's vault inventory and select your operating mode before analysis begins.",
    whatToDo: "Inspect any missing or unreadable tubes, set the Master Automation Key (Guided, Assisted, or Fully Automated), and click Run Full Review or Begin Review.",
    howToComplete: "Confirm core documents are recognized (or note missing requests) and advance to Station 02 — or press Run Full Review for unattended preparation.",
    whatHappensNext: "Station 02 prepares a cited Student Intelligence Profile from CRM records and uploaded documents.",
  },
  2: {
    stationNumber: 2,
    title: "02 · Student Intelligence Station",
    whyHere: "Review the extracted student identity, eligibility, diagnoses, history, current program, strengths, needs, and key dates.",
    whatToDo: "Focus on sections marked Needs Review or Insufficient, verify citations against source documents, and correct any discrepancies.",
    howToComplete: "Click Confirm & Persist Student Profile to save verified fields back into the CRM contact record.",
    whatHappensNext: "Station 03 loads the persistent living Parent Concerns Registry aggregated from calls, emails, notes, and prior meetings.",
  },
  3: {
    stationNumber: 3,
    title: "03 · Parent Concerns Station",
    whyHere: "Maintain the student's living Parent Concerns Registry across all family communications without losing source history.",
    whatToDo: "Verify auto-aggregated concerns, combine duplicates (preserving all original sources), prioritize items, and update statuses accurately (never mark resolved unless truly verified).",
    howToComplete: "Confirm active concerns and advance to Station 04.",
    whatHappensNext: "Station 04 analyzes school and outside evaluations, scores, historical trends, and evaluation gaps.",
  },
  4: {
    stationNumber: 4,
    title: "04 · Evaluation Observatory",
    whyHere: "Examine psychological, speech, OT, behavioral, and outside evaluation scores, trends, recommendations, and limitations.",
    whatToDo: "Review flagged Evaluation Gaps (areas of suspected disability without current testing) and check historical score comparisons.",
    howToComplete: "Confirm evaluation findings and advance to Station 05.",
    whatHappensNext: "Station 05 inspects all 12 IEP sections, runs SMART goal checks, and compares the latest IEP against prior IEPs.",
  },
  5: {
    stationNumber: 5,
    title: "05 · IEP Inspection Engine",
    whyHere: "Inspect every applicable IEP section, evaluate SMART goal measurability, and review year-over-year IEP changes.",
    whatToDo: "Review sections flagged yellow/red, check SMART goal indicators, and record Confirm, Edit/Clarify, or Dismiss determinations.",
    howToComplete: "Click Confirm IEP Analysis to advance to the Alignment Circuit Board.",
    whatHappensNext: "Station 06 maps documented student needs across Present Levels, Goals, Services, Accommodations, and Progress Data.",
  },
  6: {
    stationNumber: 6,
    title: "06 · Alignment Circuit Board",
    whyHere: "Verify whether every documented student need is connected across present levels, goals, services, accommodations, and progress monitoring.",
    whatToDo: "Inspect red (Not Addressed) and amber (Partial) circuit lamps, inspect supporting evidence excerpts, and confirm or correct proposed gaps.",
    howToComplete: "Click Confirm Alignment Findings to consolidate all issues on Station 07.",
    whatHappensNext: "Station 07 deduplicates findings from Stations 01–06, assigns permanent Finding IDs, and routes actions.",
  },
  7: {
    stationNumber: 7,
    title: "07 · Findings Dispatch Station",
    whyHere: "Consolidate, prioritize, and route verified findings to Blueprint Call, Parent Concerns Statement, Meeting Runner, and Follow-Up Tasks.",
    whatToDo: "Inspect urgent/high findings first, confirm evidence citations and IDEA references, and toggle dispatch routing chutes.",
    howToComplete: "Click Confirm Findings & Recommendations to enter the Quality Assurance Press.",
    whatHappensNext: "Station 08 runs automated QA checks and requires human advocate sign-off before anything can be finalized or published.",
  },
  8: {
    stationNumber: 8,
    title: "08 · Quality Assurance Inspection Press",
    whyHere: "Complete mandatory human advocate verification before releasing or publishing any Records Review deliverable.",
    whatToDo: "Resolve or document all QA exceptions (including missing records or newly uploaded documents), confirm all 8 checklist items, and press the Seal of Review.",
    howToComplete: "Click Approve Records Review (records your authenticated advocate identity and cryptographic approval snapshot).",
    whatHappensNext: "Station 09 assembles and dispatches the finalized Records Review package, Blueprint Call plan, and pending Case Compass draft.",
  },
  9: {
    stationNumber: 9,
    title: "09 · Records Review Dispatch Terminal",
    whyHere: "Review the complete Records Review & Blueprint Call package, choose release controls, and lock this review cycle as a permanent historical record.",
    whatToDo: "Verify deliverables and toggle release channels (note: Case Compass always creates a pending draft for separate approval; Parent Portal publishes neutral parent-safe language only).",
    howToComplete: "Click Finalize Records Review (requires prior Station 08 human approval), then click Open Blueprint Call.",
    whatHappensNext: "This cycle is locked read-only to preserve history. When new records arrive later, start a Supplemental Review cycle.",
  },
};

interface RreGuidedDirectorPlaqueProps {
  activeStep: number;
  review: {
    id: number;
    reviewCode: string;
    cycleNumber: number;
    reviewKind: string;
    operatingMode: string;
    preparationStatus: string;
    humanVerificationStatus: string;
    approvalStatus: string;
    releaseStatus: string;
    lockedAt: string | null;
  } | null | undefined;
  cycles?: Array<{
    id: number;
    reviewCode: string;
    cycleNumber: number;
    reviewKind: string;
    releaseStatus: string;
    approvalStatus: string;
    lockedAt: string | null;
    createdAt: string;
  }>;
  latestJob?: {
    job: {
      id: number;
      status: string;
      progressPercent: number;
      progressLabel: string;
      aiPolicyMode: string;
    };
    steps: Array<{
      id: number;
      stageNumber: number;
      stepKey: string;
      status: string;
      executionTarget: string;
      errorMessage: string | null;
    }>;
  } | null;
  openExceptions?: Array<{
    id: number;
    exceptionCode: string;
    severity: string;
    message: string;
  }>;
  aiPolicy?: {
    aiRoutingMode: string;
    storageResidencyMode: string;
    scopeBoundaries?: {
      scopeA: { summary: string };
      scopeB: { summary: string };
    };
  } | null;
  isPreparingStation?: boolean;
  onPrepareCurrentStation: () => void;
  onSelectCycle?: (reviewId: number) => void;
  onCreateSupplementalCycle?: () => void;
  onOpenPreliminaryBlueprint?: () => void;
}

/**
 * Top-Right Engraved Brass Guide & Live Pipeline Status Plaque (Advocate-Only)
 * Mirrors the Top-Left `Records Review` capsule bezel with 0px shift across all 9 stations.
 * Surfaces all 6 guided orientation questions, exception-first alerts, live D1 job progress,
 * historical cycle switcher, and Scope A vs Scope B AI policy status.
 */
export function RreGuidedDirectorPlaque({
  activeStep,
  review,
  cycles = [],
  latestJob,
  openExceptions = [],
  aiPolicy,
  isPreparingStation = false,
  onPrepareCurrentStation,
  onSelectCycle,
  onCreateSupplementalCycle,
  onOpenPreliminaryBlueprint,
}: RreGuidedDirectorPlaqueProps) {
  const [open, setOpen] = useState(false);
  const guide = STATION_GUIDE_MAP[Math.max(1, Math.min(9, activeStep))] ?? STATION_GUIDE_MAP[1];
  const isJobRunning =
    isPreparingStation ||
    latestJob?.job.status === "running" ||
    latestJob?.job.status === "queued";
  const isLocked = Boolean(review?.lockedAt || review?.releaseStatus === "finalized");
  const modeLabel =
    review?.operatingMode === "fully_automated"
      ? "AUTO"
      : review?.operatingMode === "assisted"
      ? "ASSISTED"
      : "GUIDED";

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        style={{
          left: "70.2%",
          top: "2.8%",
          width: "14.4%",
          height: "4.8%",
        }}
        title="Open Station Guide, Live Pipeline Telemetry, Exceptions & Cycle History"
        className="group absolute z-20 flex items-center justify-center gap-[0.38cqw] rounded-full border border-[#DFBE77]/45 bg-[#06152B]/85 hover:bg-[#0D2547] px-[0.65cqw] text-[#FAF0D7] shadow-[0_2px_8px_rgba(0,0,0,0.75)] transition-all cursor-pointer"
      >
        {isJobRunning ? (
          <Cog className="w-[1.0cqw] h-[1.0cqw] text-sky-300 animate-spin shrink-0" />
        ) : isLocked ? (
          <Lock className="w-[0.95cqw] h-[0.95cqw] text-emerald-300 shrink-0" />
        ) : openExceptions.length > 0 ? (
          <AlertTriangle className="w-[0.98cqw] h-[0.98cqw] text-amber-300 shrink-0" />
        ) : (
          <BookOpenCheck className="w-[1.0cqw] h-[1.0cqw] text-[#DFBE77] shrink-0" />
        )}
        <span className="wp-rre-serif font-bold text-[clamp(11px,0.92cqw,17px)] tracking-wide truncate">
          Guide · {modeLabel}
        </span>
        {openExceptions.length > 0 && (
          <span className="px-[0.34cqw] py-[0.04cqw] rounded-full bg-amber-500 text-[#1A1004] font-mono font-extrabold text-[clamp(9px,0.7cqw,12px)] leading-none shrink-0">
            {openExceptions.length}
          </span>
        )}
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="bg-[#06152B] border border-[#C5A059]/70 text-[#FFF4D4] max-w-2xl max-h-[86vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-serif text-xl text-[#FFE394] flex items-center justify-between gap-2 pr-6">
              <span>{guide.title}</span>
              {review && (
                <span className="text-xs font-mono px-2 py-0.5 rounded border border-[#C5A059]/60 bg-[#020A17] text-[#F1D898]">
                  {review.reviewCode} · Cycle #{review.cycleNumber}
                </span>
              )}
            </DialogTitle>
            <DialogDescription className="text-sm text-[#C6B697]">
              Preparation is automatic. Verification is human. Progress is persistent.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 text-sm">
            {/* 6 Guided Workflow Orientation Points */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              <div className="p-3 rounded-lg bg-[#030D1C] border border-[#3A2C18]">
                <div className="text-xs uppercase tracking-wider text-[#DFBE77] font-semibold">
                  1. Why You&apos;re Here
                </div>
                <p className="mt-1 text-[#EFE6D2]">{guide.whyHere}</p>
              </div>
              <div className="p-3 rounded-lg bg-[#030D1C] border border-[#3A2C18]">
                <div className="text-xs uppercase tracking-wider text-[#DFBE77] font-semibold">
                  2. What Has Been Prepared
                </div>
                <p className="mt-1 text-[#EFE6D2]">
                  {review
                    ? `Preparation: ${review.preparationStatus.replace(/_/g, " ")} · Verification: ${review.humanVerificationStatus.replace(/_/g, " ")} · Approval: ${review.approvalStatus}`
                    : "Initializing persistent review cycle…"}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-[#030D1C] border border-[#3A2C18]">
                <div className="text-xs uppercase tracking-wider text-amber-300 font-semibold">
                  3. What Requires Your Attention
                </div>
                {openExceptions.length > 0 ? (
                  <ul className="mt-1 space-y-1 text-amber-200 list-disc pl-4">
                    {openExceptions.slice(0, 3).map((ex) => (
                      <li key={ex.id}>
                        <span className="font-mono text-xs">{ex.exceptionCode}:</span> {ex.message}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1 text-emerald-300">
                    No open exceptions flagged — verify extracted items and confirm.
                  </p>
                )}
              </div>
              <div className="p-3 rounded-lg bg-[#030D1C] border border-[#3A2C18]">
                <div className="text-xs uppercase tracking-wider text-[#DFBE77] font-semibold">
                  4. What You Need To Do
                </div>
                <p className="mt-1 text-[#EFE6D2]">{guide.whatToDo}</p>
              </div>
              <div className="p-3 rounded-lg bg-[#030D1C] border border-[#3A2C18]">
                <div className="text-xs uppercase tracking-wider text-[#DFBE77] font-semibold">
                  5. How To Complete This Station
                </div>
                <p className="mt-1 text-[#EFE6D2]">{guide.howToComplete}</p>
              </div>
              <div className="p-3 rounded-lg bg-[#030D1C] border border-[#3A2C18]">
                <div className="text-xs uppercase tracking-wider text-[#DFBE77] font-semibold">
                  6. What Happens Next
                </div>
                <p className="mt-1 text-[#EFE6D2]">{guide.whatHappensNext}</p>
              </div>
            </div>

            {/* Station Preparation & Preliminary Blueprint Access */}
            {!isLocked && (
              <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg bg-[#081C38]/80 border border-[#C5A059]/45">
                <div className="text-xs text-[#D8C7A5]">
                  Run or refresh automatic preparation for Station {String(activeStep).padStart(2, "0")} without overwriting human-confirmed edits.
                </div>
                <div className="flex items-center gap-2">
                  {onOpenPreliminaryBlueprint &&
                    (review?.releaseStatus === "draft_packaged" ||
                      latestJob?.job.status === "completed" ||
                      latestJob?.job.status === "completed_with_exceptions") && (
                      <button
                        type="button"
                        onClick={() => {
                          setOpen(false);
                          onOpenPreliminaryBlueprint();
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-emerald-400/60 bg-emerald-950/75 text-emerald-200 font-bold text-xs cursor-pointer hover:bg-emerald-900/80"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Open Preliminary Blueprint
                      </button>
                    )}
                  <button
                    type="button"
                    onClick={onPrepareCurrentStation}
                    disabled={isPreparingStation}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-gradient-to-r from-[#DFBE77] to-[#B08A3E] text-[#07162B] font-bold text-xs cursor-pointer hover:brightness-105 disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isPreparingStation ? "animate-spin" : ""}`} />
                    {isPreparingStation ? "Preparing…" : `Auto-Prepare Station ${String(activeStep).padStart(2, "0")}`}
                  </button>
                </div>
              </div>
            )}

            {/* Live Background Pipeline Status */}
            {latestJob && (
              <div className="p-3 rounded-lg bg-[#030D1C] border border-[#3A2C18] space-y-2">
                <div className="flex items-center justify-between">
                  <div className="text-xs uppercase tracking-wider text-[#DFBE77] font-semibold flex items-center gap-1.5">
                    <Cog className={`w-3.5 h-3.5 ${isJobRunning ? "animate-spin text-sky-300" : "text-[#DFBE77]"}`} />
                    Persistent Pipeline Job #{latestJob.job.id} ({latestJob.job.status})
                  </div>
                  <span className="font-mono text-xs text-emerald-300">
                    {latestJob.job.progressPercent}%
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-[#07162B] overflow-hidden border border-[#3A2C18]">
                  <div
                    className="h-full bg-gradient-to-r from-[#C5A059] to-[#22C55E] transition-all"
                    style={{ width: `${latestJob.job.progressPercent}%` }}
                  />
                </div>
                <div className="text-xs text-[#C6B697]">{latestJob.job.progressLabel}</div>
                <div className="grid grid-cols-3 gap-1.5 pt-1">
                  {latestJob.steps.map((st) => (
                    <div
                      key={st.id}
                      className="px-2 py-1 rounded bg-[#07162B] border border-[#3A2C18] text-[11px] flex items-center justify-between gap-1"
                      title={st.errorMessage || `${st.stepKey} (${st.executionTarget})`}
                    >
                      <span className="truncate text-[#E6EEF9]">
                        S{String(st.stageNumber).padStart(2, "0")}
                      </span>
                      <span
                        className={
                          st.status === "completed"
                            ? "text-emerald-300 font-semibold"
                            : st.status === "running"
                            ? "text-sky-300 font-semibold"
                            : st.status === "failed" || st.status === "worker_unavailable"
                            ? "text-red-300 font-semibold"
                            : "text-[#A69371]"
                        }
                      >
                        {st.status === "worker_unavailable" ? "no worker" : st.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Historical Review Cycles & Supplemental Cycle */}
            {cycles.length > 0 && (
              <div className="p-3 rounded-lg bg-[#030D1C] border border-[#3A2C18] space-y-2">
                <div className="flex items-center justify-between">
                  <div className="text-xs uppercase tracking-wider text-[#DFBE77] font-semibold flex items-center gap-1.5">
                    <History className="w-3.5 h-3.5" />
                    Versioned Review Cycles ({cycles.length})
                  </div>
                  {onCreateSupplementalCycle && isLocked && (
                    <button
                      type="button"
                      onClick={onCreateSupplementalCycle}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#C5A059]/60 bg-[#081C38] text-xs font-semibold text-[#FFE394] hover:bg-[#102E57] cursor-pointer"
                    >
                      <PlusCircle className="w-3.5 h-3.5" />
                      Start Supplemental Review
                    </button>
                  )}
                </div>
                <div className="space-y-1.5 max-h-36 overflow-y-auto">
                  {cycles.map((c) => {
                    const selected = review?.id === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => onSelectCycle?.(c.id)}
                        className={`w-full text-left px-2.5 py-1.5 rounded border text-xs flex items-center justify-between cursor-pointer ${
                          selected
                            ? "border-[#DFBE77] bg-[#0B2242] text-[#FFF4D4]"
                            : "border-[#3A2C18] bg-[#051124] text-[#C6B697] hover:border-[#C5A059]/50"
                        }`}
                      >
                        <span>
                          <strong>{c.reviewCode}</strong> · Cycle #{c.cycleNumber} ({c.reviewKind})
                        </span>
                        <span className="inline-flex items-center gap-1">
                          {c.lockedAt ? (
                            <>
                              <Lock className="w-3 h-3 text-emerald-300" />
                              <span className="text-emerald-300">Finalized (Read-Only)</span>
                            </>
                          ) : c.approvalStatus === "approved" ? (
                            <>
                              <ShieldCheck className="w-3 h-3 text-emerald-300" />
                              <span className="text-emerald-300">Approved</span>
                            </>
                          ) : (
                            <>
                              <CheckCircle2 className="w-3 h-3 text-amber-300" />
                              <span className="text-amber-200">{c.releaseStatus}</span>
                            </>
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Internal Scope A vs Scope B AI Privacy Boundary Notice (Staff-Only) */}
            {aiPolicy && (
              <div className="p-3 rounded-lg bg-[#020A17] border border-[#3A2C18] space-y-1 text-xs text-[#A69371]">
                <div className="flex items-center gap-1.5 text-[#DFBE77] font-semibold">
                  <Cpu className="w-3.5 h-3.5" />
                  Internal AI Processing & Storage Boundary (Advocate-Only)
                </div>
                <p>{aiPolicy.scopeBoundaries?.scopeA.summary}</p>
                <p>{aiPolicy.scopeBoundaries?.scopeB.summary}</p>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
