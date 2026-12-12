/**
 * client/src/components/automations/workshop/testing/WorkshopTestConsoleInstruments.tsx
 *
 * Phase 3 — Shared Lower 3-Panel Mechanical Testing Console + Bottom Control Rail.
 * Used identically beneath BOTH Conveyor Testing View and Grid Testing View:
 *  1. Left:   4K Mechanical Brass Time Dial (`time-dial-bezel.png`) + Pivoting Brass Lever
 *  2. Center: Riveted Warm-Ivory Waiting Period Simulator / Active Status / Failure / Test Passed Plaque
 *  3. Right:  Mechanical Brushed-Brass Receipt Printer + Perforated Paper Tape + 4K Brass QC Stamp + Tear-Away Export
 *  4. Bottom: Persistent Safeguard Rail ("Test data only · No real actions performed") + Controls
 */

import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Eye,
  FastForward,
  FileText,
  GitBranch,
  Pause,
  Play,
  RotateCcw,
  Scissors,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Wrench,
} from "lucide-react";
import {
  formatDateTimeReadable,
  type SimulationEventOutcomeKey,
  type SimulationReceiptEntry,
  type SimulationSessionState,
  type WorkflowBranchCoverageSummary,
} from "@shared/automationSimulationEngine";
import { CornerRivets, JeweledPilotLight } from "../../factory-floor/FactoryHardwarePrimitives";

export interface WorkshopTestConsoleInstrumentsProps {
  session: SimulationSessionState;
  coverage: WorkflowBranchCoverageSummary;
  isAutoPlaying: boolean;
  onStartOrResume: () => void;
  onPause: () => void;
  onStepForward: () => void;
  onRestart: () => void;
  onSkipWait: (eventOutcome?: SimulationEventOutcomeKey) => void;
  onToggleAutoSkipWaits: (checked: boolean) => void;
  onToggleSkipAnimations: (checked: boolean) => void;
  onOpenScenarioModal: () => void;
  onOpenCoverageModal: () => void;
  onInspectReceiptEntry: (entry: SimulationReceiptEntry) => void;
  onInspectCurrentOperation: () => void;
  onDownloadReport: () => void;
  onEditStationInWorkshop: (stationId: string) => void;
  onExitTest: () => void;
  onReviewForActivation: () => void;
}

export function WorkshopTestConsoleInstruments({
  session,
  coverage,
  isAutoPlaying,
  onStartOrResume,
  onPause,
  onStepForward,
  onRestart,
  onSkipWait,
  onToggleAutoSkipWaits,
  onToggleSkipAnimations,
  onOpenScenarioModal,
  onOpenCoverageModal,
  onInspectReceiptEntry,
  onInspectCurrentOperation,
  onDownloadReport,
  onEditStationInWorkshop,
  onExitTest,
  onReviewForActivation,
}: WorkshopTestConsoleInstrumentsProps) {
  const [leverPulled, setLeverPulled] = useState(false);
  const [selectedEventOutcome, setSelectedEventOutcome] = useState<SimulationEventOutcomeKey>(
    session.pendingWait?.selectedEventOutcome || session.scenario.defaultEventOutcome
  );
  const [stampingNow, setStampingNow] = useState(false);
  const prevStatusRef = useRef(session.status);
  const receiptScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (session.pendingWait?.selectedEventOutcome) {
      setSelectedEventOutcome(session.pendingWait.selectedEventOutcome);
    }
  }, [session.pendingWait?.stationId, session.pendingWait?.selectedEventOutcome]);

  // Trigger physical mechanical QC stamp animation once upon transitioning to `passed`
  useEffect(() => {
    if (prevStatusRef.current !== "passed" && session.status === "passed" && !session.skipAnimations) {
      setStampingNow(true);
      const t = setTimeout(() => setStampingNow(false), 950);
      prevStatusRef.current = session.status;
      return () => clearTimeout(t);
    }
    prevStatusRef.current = session.status;
  }, [session.status, session.skipAnimations]);

  // Auto-scroll receipt tape as new simulation events print
  useEffect(() => {
    const el = receiptScrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [session.receiptEntries.length]);

  const isWaiting =
    (session.status === "waiting_clock" || session.status === "waiting_event") &&
    Boolean(session.pendingWait);
  const isFailed = session.status === "failed" && Boolean(session.failure);
  const isPassed = session.status === "passed";

  const handleTriggerSkipWait = () => {
    if (!isWaiting) return;
    setLeverPulled(true);
    setTimeout(() => setLeverPulled(false), 320);
    onSkipWait(selectedEventOutcome);
  };

  // Most prominent inspectable receipt entry for the receipt primary button
  // Prioritize Failure -> Email (matches IMAGE 1 when paused at Wait!) -> Task / AI / Decision -> Wait
  const primaryInspectableEntry = (() => {
    const rev = [...session.receiptEntries].reverse().filter((e) => Boolean(e.inspectActionLabel));
    return (
      rev.find((e) => e.kind === "failure") ||
      rev.find((e) => e.kind === "email") ||
      rev.find((e) => e.kind === "task" || e.kind === "crofty" || e.kind === "decision") ||
      rev[0]
    );
  })();

  const dialReadout = isWaiting
    ? session.pendingWait!.shortDialLabel
    : session.clock.totalAdvancedMinutes > 0
      ? `+${
          session.clock.totalAdvancedMinutes >= 1440
            ? `${Math.round(session.clock.totalAdvancedMinutes / 1440)}d`
            : session.clock.totalAdvancedMinutes >= 60
              ? `${Math.round(session.clock.totalAdvancedMinutes / 60)}h`
              : `${session.clock.totalAdvancedMinutes}m`
        }`
      : "0h";

  const currentNeedleDeg =
    (session.clock.dialRotationDeg + (isWaiting ? session.pendingWait!.dialAngleDeg * 0.25 : 0)) %
    360;

  return (
    <>
      {/* ═══ SHARED 3-PANEL MECHANICAL TESTING CONSOLE ═══ */}
      <div className="awt-console-grid" data-test-console="true">
        {/* ── 1. LEFT: 4K MECHANICAL BRASS TIME DIAL & PIVOTING LEVER (Section 9) ── */}
        <div
          className={`awt-dial-bay ${isWaiting ? "is-lit" : "is-inactive"}`}
          data-test-time-dial="true"
        >
          <CornerRivets small />
          <div className="awt-dial-assembly">
            <div className="awt-dial-face" aria-label={`Simulated time dial: ${dialReadout}`}>
              <img
                src="/images/automations/workshop/time-dial-bezel.png"
                alt=""
                aria-hidden="true"
                className="awt-dial-bezel-img"
                draggable={false}
              />
              {/* Rotating brass indicator needle */}
              <svg
                viewBox="0 0 152 152"
                className="absolute inset-0 w-full h-full pointer-events-none z-[2]"
                aria-hidden="true"
              >
                <g
                  transform={`rotate(${currentNeedleDeg} 76 76)`}
                  style={{
                    transition: session.skipAnimations
                      ? "none"
                      : "transform 480ms cubic-bezier(0.22, 1, 0.36, 1)",
                  }}
                >
                  <polygon points="76,18 72,42 80,42" fill="#f7e1a2" stroke="#47310b" strokeWidth="1" />
                </g>
              </svg>
              {/* Crisp Live Duration Readout Inside Navy Dial Center */}
              <div className="awt-dial-center-readout">
                <span className="awt-dial-duration-text" data-dial-readout="true">
                  {dialReadout}
                </span>
                <span className="text-[9px] uppercase tracking-widest text-[#9cb5d4] font-bold mt-0.5">
                  {isWaiting ? "Wait paused" : "Sim clock"}
                </span>
              </div>
            </div>

            {/* Mechanical Brass Lever beside dial — triggers exact same authorized Skip Wait action! */}
            <button
              type="button"
              disabled={!isWaiting}
              onClick={handleTriggerSkipWait}
              className={`awt-dial-lever-slot ${leverPulled ? "is-pulled" : ""}`}
              title={
                isWaiting
                  ? `Pull brass lever to ${session.pendingWait!.skipButtonLabel.toLowerCase()}`
                  : "Time lever activates when the test pauses at a waiting period"
              }
              aria-label={
                isWaiting ? session.pendingWait!.skipButtonLabel : "Waiting period lever inactive"
              }
              data-test-dial-lever="true"
            >
              <span className="awt-dial-lever-arm">
                <span className="awt-dial-lever-knob" />
              </span>
            </button>
          </div>

          <div className="mt-2.5 text-center space-y-0.5">
            <div className="text-[11px] font-bold text-[#f2dfaa] tabular-nums">
              {formatDateTimeReadable(session.clock.currentIso)}
            </div>
            <div className="text-[10px] text-[#9bb2cf] uppercase tracking-wider font-semibold">
              {isWaiting
                ? `Next: ${session.pendingWait!.toDateTimeLabel}`
                : `Test clock · ${session.clock.timezone}`}
            </div>
          </div>
        </div>

        {/* ── 2. CENTER: RIVETED WARM-IVORY WAITING SIMULATOR / FAILURE / TEST PASSED PLAQUE ── */}
        <div
          className={`awt-center-plaque ${isFailed ? "is-failed" : isPassed ? "is-passed" : ""}`}
          data-test-center-plaque="true"
        >
          <CornerRivets small />

          {isWaiting && session.pendingWait ? (
            /* ── WAITING PERIOD SIMULATOR (Section 7 & 8 exact clarification!) ── */
            <div className="flex flex-col gap-2.5 h-full justify-between" data-test-wait-panel="true">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Settings className="w-4 h-4 text-[#7c5a1e]" aria-hidden="true" />
                  <h3 className="font-serif text-xl font-extrabold text-[#10192d] leading-tight">
                    Simulate waiting period
                  </h3>
                  <span className="text-xs font-bold px-2 py-0.5 rounded bg-[#142a4d] text-[#f5df9f]">
                    {session.pendingWait.stationName}
                  </span>
                </div>
                <span className="px-2 py-0.5 rounded text-[10px] font-extrabold uppercase tracking-wider bg-[#10284c] text-[#8ef0ff] border border-[#32689c]">
                  TEST MODE ONLY
                </span>
              </div>

              <p className="text-xs text-[#293752] leading-snug">
                {session.pendingWait.explanation}
              </p>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-[#f8f3e6] border border-[#cdb78b] px-3 py-1.5 text-xs">
                <div>
                  <span className="text-[#4a5872] font-semibold mr-2">Simulated time</span>
                  <strong className="text-[#0e1729] text-sm tabular-nums" data-test-sim-time-range="true">
                    {session.pendingWait.fromLabel} → {session.pendingWait.toLabel}
                  </strong>
                </div>
                <span className="text-[11px] text-[#4e5f7c]">{session.pendingWait.ruleApplied}</span>
              </div>

              {/* Event-Dependent Wait Synthetic Outcome Selector (Section 8) */}
              {session.pendingWait.isEventDependent && session.pendingWait.eventOptions && (
                <div
                  className="rounded-md bg-[#eef4fb] border border-[#8fb0d4] px-3 py-2 space-y-1.5"
                  data-test-event-outcome-picker="true"
                >
                  <div className="text-[11px] font-bold text-[#142d52]">
                    {session.pendingWait.eventPrompt}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {session.pendingWait.eventOptions.map((opt) => {
                      const active = selectedEventOutcome === opt.key;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => setSelectedEventOutcome(opt.key)}
                          data-event-outcome-btn={opt.key}
                          className={`px-2.5 py-1 rounded text-xs font-bold border cursor-pointer transition-colors ${
                            active
                              ? "bg-[#122d54] text-white border-[#c8a258]"
                              : "bg-white text-[#1a2c4a] border-[#b7c6dc] hover:border-[#122d54]"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={handleTriggerSkipWait}
                className="awt-big-skip-btn"
                data-test-skip-wait-btn="true"
              >
                <CornerRivets small />
                <span>{session.pendingWait.skipButtonLabel}</span>
              </button>

              <label className="flex items-start gap-2 text-xs text-[#22304a] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={session.autoSkipWaits}
                  onChange={(e) => onToggleAutoSkipWaits(e.target.checked)}
                  data-test-auto-skip-checkbox="true"
                  className="mt-0.5 rounded border-[#8c7344] accent-[#142c52]"
                />
                <span>
                  <strong>Automatically skip all waiting periods during this test</strong>{" "}
                  <span className="text-[#4a5a75]">
                    — Run through scheduled delays without waiting in real time. Your saved
                    automation and live schedules will remain unchanged.
                  </span>
                </span>
              </label>
            </div>
          ) : isFailed && session.failure ? (
            /* ── FAILED INSPECTION EXPERIENCE (Section 13) ── */
            <div className="flex flex-col gap-2.5 h-full justify-between" data-test-failed-panel="true">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-rose-900">
                  <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
                  <h3 className="font-serif text-xl font-extrabold leading-tight">
                    Inspection stopped at {session.failure.stationName}
                  </h3>
                </div>
                <span className="px-2 py-0.5 rounded text-[10px] font-extrabold uppercase bg-rose-700 text-white">
                  {session.failure.category === "simulated_integration"
                    ? "Simulated failure"
                    : "Configuration failure"}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <div className="rounded bg-white/85 border border-rose-300 p-2.5">
                  <div className="font-bold text-rose-900 uppercase text-[10px]">What failed &amp; why</div>
                  <p className="text-rose-950 mt-0.5">{session.failure.whatFailed}</p>
                  <p className="text-rose-800 mt-0.5">{session.failure.whyFailed}</p>
                </div>
                <div className="rounded bg-white/85 border border-rose-300 p-2.5">
                  <div className="font-bold text-rose-900 uppercase text-[10px]">
                    Missing / How to correct
                  </div>
                  <p className="text-rose-950 mt-0.5">
                    <strong>Missing:</strong> {session.failure.missingInfoOrConnection}
                  </p>
                  <p className="text-rose-800 mt-0.5">{session.failure.howToFix}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onEditStationInWorkshop(session.failure!.stationId)}
                  className="af-navy-btn px-4 py-2 text-xs"
                  data-test-edit-failed-step="true"
                >
                  <Wrench className="w-3.5 h-3.5 text-[#ebd094]" />
                  <span>Edit this step</span>
                </button>
                <button
                  type="button"
                  onClick={onRestart}
                  className="af-brass-btn px-4 py-2 text-xs"
                  data-test-retry-btn="true"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Retry test</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenScenarioModal}
                  className="awp-ivory-cancel-btn px-3 py-2 text-xs"
                >
                  Change test scenario
                </button>
              </div>
            </div>
          ) : isPassed ? (
            /* ── SUCCESSFUL INSPECTION EXPERIENCE (Section 14) ── */
            <div className="flex flex-col gap-2.5 h-full justify-between" data-test-passed-panel="true">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <JeweledPilotLight color="green" size={22} />
                  <div>
                    <h3 className="font-serif text-xl font-extrabold text-emerald-950 leading-tight">
                      TEST PASSED
                    </h3>
                    <p className="text-xs text-emerald-900 font-medium">
                      Selected scenario (&ldquo;{session.scenario.label}&rdquo;) completed successfully.
                    </p>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded text-[10px] font-extrabold uppercase bg-emerald-800 text-emerald-50">
                  TEST MODE ONLY
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs">
                <div className="rounded bg-white/80 border border-emerald-300 px-2 py-1.5">
                  <div className="font-serif text-base font-extrabold text-emerald-950">
                    {session.summary.operationsSimulated}
                  </div>
                  <div className="text-[10px] text-emerald-800 font-semibold">Operations</div>
                </div>
                <div className="rounded bg-white/80 border border-emerald-300 px-2 py-1.5">
                  <div className="font-serif text-base font-extrabold text-emerald-950">
                    {session.summary.decisionsEvaluated}
                  </div>
                  <div className="text-[10px] text-emerald-800 font-semibold">Decisions</div>
                </div>
                <div className="rounded bg-white/80 border border-emerald-300 px-2 py-1.5">
                  <div className="font-serif text-base font-extrabold text-emerald-950">
                    {session.summary.waitsAdvanced}
                  </div>
                  <div className="text-[10px] text-emerald-800 font-semibold">Waits advanced</div>
                </div>
                <div className="rounded bg-white/80 border border-emerald-300 px-2 py-1.5">
                  <div className="font-serif text-base font-extrabold text-emerald-950">0</div>
                  <div className="text-[10px] text-emerald-800 font-semibold">Real msgs sent</div>
                </div>
              </div>

              <p className="text-[11px] text-emerald-900 leading-snug">
                <strong>Verified:</strong> Workflow order, decisions, and simulated delays.{" "}
                <strong>Unverified:</strong> Live external sending &amp;{" "}
                {coverage.untestedBranches} untested decision path
                {coverage.untestedBranches === 1 ? "" : "s"}. Automation remains safely unactivated.
              </p>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onOpenCoverageModal}
                  className="af-navy-btn px-3.5 py-1.5 text-xs"
                  data-test-view-report-btn="true"
                >
                  <FileText className="w-3.5 h-3.5 text-[#ebd094]" />
                  <span>View report</span>
                </button>
                <button
                  type="button"
                  onClick={onDownloadReport}
                  className="awp-ivory-cancel-btn px-3 py-1.5 text-xs inline-flex items-center gap-1"
                  data-test-download-report-btn="true"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download report</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenScenarioModal}
                  className="awp-ivory-cancel-btn px-3 py-1.5 text-xs"
                >
                  Test another scenario
                </button>
                <button
                  type="button"
                  onClick={onExitTest}
                  className="awp-ivory-cancel-btn px-3 py-1.5 text-xs"
                >
                  Return to workshop
                </button>
                <button
                  type="button"
                  onClick={onReviewForActivation}
                  className="af-brass-btn px-3.5 py-1.5 text-xs ml-auto"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Review for activation</span>
                </button>
              </div>
            </div>
          ) : (
            /* ── ACTIVE / PAUSED / READY TO START STATUS PANEL ── */
            <div className="flex flex-col gap-2.5 h-full justify-between">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-serif text-xl font-extrabold text-[#10192d] leading-tight">
                    {session.status === "setup"
                      ? "Ready to simulate"
                      : isAutoPlaying
                        ? "Simulation in progress"
                        : "Simulation paused"}
                  </h3>
                  <p className="text-xs text-[#3b4b66]">
                    Scenario: <strong>{session.scenario.label}</strong> · Version:{" "}
                    <strong>{session.workflowVersionLabel}</strong>
                  </p>
                </div>
                <span className="px-2 py-0.5 rounded text-[10px] font-extrabold uppercase tracking-wider bg-[#10284c] text-[#8ef0ff]">
                  TEST MODE ONLY
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-[#f8f3e6] border border-[#cdb78b] px-3 py-2 text-xs">
                <span>
                  Synthetic record:{" "}
                  <strong>
                    {session.scenario.syntheticParentName} ({session.scenario.syntheticStudentName})
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={onInspectCurrentOperation}
                  className="inline-flex items-center gap-1 font-bold text-[#14305c] hover:underline cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Inspect current operation</span>
                </button>
              </div>

              <label className="flex items-start gap-2 text-xs text-[#22304a] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={session.autoSkipWaits}
                  onChange={(e) => onToggleAutoSkipWaits(e.target.checked)}
                  data-test-auto-skip-checkbox="true"
                  className="mt-0.5 rounded border-[#8c7344] accent-[#142c52]"
                />
                <span>
                  <strong>Automatically skip all waiting periods during this test</strong>{" "}
                  <span className="text-[#4a5a75]">
                    — Run through scheduled delays without waiting in real time. Your saved
                    automation and live schedules will remain unchanged.
                  </span>
                </span>
              </label>

              <div className="flex flex-wrap items-center gap-2">
                {session.status === "setup" ? (
                  <button
                    type="button"
                    onClick={onStartOrResume}
                    className="awt-big-skip-btn py-2 text-base"
                    data-test-start-btn="true"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>Start test</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onStepForward}
                    className="af-navy-btn px-4 py-2 text-xs"
                  >
                    <FastForward className="w-3.5 h-3.5 text-[#ebd094]" />
                    <span>Step forward</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* ── 3. RIGHT: MECHANICAL BRASS RECEIPT PRINTER + 4K QC STAMP (Section 10 & 14) ── */}
        <div className="awt-printer-bay" data-test-receipt-printer="true">
          <CornerRivets small />

          {/* Animated 4K Pneumatic Brass QC Stamp descending onto receipt on Pass */}
          <img
            src="/images/automations/workshop/qc-stamp-head.png"
            alt=""
            aria-hidden="true"
            className={`awt-qc-stamp-press ${stampingNow ? "is-stamping" : ""}`}
            draggable={false}
          />

          {/* Extruded Brushed-Brass Printer Slot Head */}
          <div className="awt-printer-slot-head" aria-hidden="true">
            <div className="awt-printer-slit" />
          </div>

          {/* Warm Ivory Perforated Paper Receipt Tape */}
          <div className="awt-receipt-paper">
            <div className="flex items-center justify-between border-b border-dashed border-[#bfa677] pb-1">
              <span className="font-serif font-extrabold text-xs tracking-wider text-[#131d32] uppercase">
                TEST LOG
              </span>
              <span className="font-mono font-bold text-xs text-[#4f5d78]">
                #{String(session.logNumber).padStart(3, "0")}
              </span>
            </div>

            <div ref={receiptScrollRef} className="awt-receipt-scroll" data-test-receipt-lines="true">
              {session.receiptEntries.length === 0 ? (
                <div className="text-[11px] italic text-[#647188] py-3 text-center">
                  Press Start test or Step forward to print live simulation log...
                </div>
              ) : (
                session.receiptEntries.map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => onInspectReceiptEntry(entry)}
                    data-receipt-entry-kind={entry.kind}
                    className={`awt-receipt-row ${
                      entry.status === "failed"
                        ? "is-failed"
                        : entry.status === "passed"
                          ? "is-passed"
                          : ""
                    }`}
                    title={entry.detail}
                  >
                    <span className="font-mono text-[10px] font-bold text-[#5a6984] w-10 shrink-0 tabular-nums">
                      {entry.timeLabel}
                    </span>
                    <span className="truncate font-semibold flex-1">{entry.title}</span>
                  </button>
                ))
              )}
            </div>

            {/* Inked TEST PASSED mechanical stamp on receipt completion (Section 14) */}
            {isPassed && (
              <div className="awt-passed-ink-stamp" data-test-receipt-stamp="TEST PASSED">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>TEST PASSED</span>
              </div>
            )}

            {/* Primary Dark-Navy Inspect Action Button directly on Receipt (matches reference!) */}
            {primaryInspectableEntry && (
              <button
                type="button"
                onClick={() => onInspectReceiptEntry(primaryInspectableEntry)}
                data-receipt-primary-inspect="true"
                className="w-full py-1.5 px-3 rounded bg-gradient-to-b from-[#17335c] to-[#0b1b36] hover:brightness-110 border border-[#b5914a] text-[#f8efe0] text-xs font-bold shadow cursor-pointer mt-0.5"
              >
                {primaryInspectableEntry.inspectActionLabel}
              </button>
            )}

            {/* Mechanical Tear-Away Report Export Strip when test finishes (Section 10) */}
            {(isPassed || isFailed) && (
              <button
                type="button"
                onClick={onDownloadReport}
                data-receipt-tearaway="true"
                className="w-full flex items-center justify-center gap-1.5 pt-1 mt-0.5 border-t border-dashed border-[#b69c6c] text-[11px] font-bold text-[#1a335c] hover:text-[#0c1d38] cursor-pointer"
                title="Tear away and download watermarked simulation report"
              >
                <Scissors className="w-3 h-3" />
                <span>Tear &amp; download simulation report</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ═══ 4. BOTTOM TESTING CONTROL RAIL (Section 4 & 12 — matches reference!) ═══ */}
      <footer className="awp-footer-rail" data-test-bottom-rail="true">
        <div className="flex flex-wrap items-center gap-3 text-xs sm:text-sm">
          <span
            className="text-[#e8f4ff] font-semibold"
            data-test-safeguard-banner="true"
          >
            Test data only · No real actions performed
          </span>

          <span className="text-[#5e7394] hidden sm:inline" aria-hidden="true">|</span>

          <button
            type="button"
            onClick={onOpenCoverageModal}
            className="awp-rail-btn py-1 px-2.5 text-xs"
            data-test-branch-coverage-pill="true"
          >
            <GitBranch className="w-3.5 h-3.5 text-[#ebd094]" />
            <span>
              {coverage.testedBranches} of {coverage.totalBranches} decision paths tested
              {coverage.outdatedBranches > 0 ? ` (${coverage.outdatedBranches} outdated)` : ""}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenScenarioModal}
            className="awp-rail-btn py-1 px-2.5 text-xs"
            data-test-change-scenario-btn="true"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#ebd094]" />
            <span>Change scenario</span>
          </button>

          <label className="inline-flex items-center gap-1.5 text-xs text-[#c5d6ec] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={session.skipAnimations}
              onChange={(e) => onToggleSkipAnimations(e.target.checked)}
              className="rounded accent-[#d4b064]"
            />
            <span>Skip animations</span>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onRestart}
            className="af-navy-btn px-4 py-2 text-sm"
            data-test-restart-btn="true"
          >
            <RotateCcw className="w-4 h-4 text-[#ebd094]" />
            <span>Restart</span>
          </button>

          <button
            type="button"
            disabled={isPassed || isFailed || isWaiting}
            onClick={onStepForward}
            className="af-navy-btn px-4 py-2 text-sm"
            data-test-step-btn="true"
          >
            <FastForward className="w-4 h-4 text-[#ebd094]" />
            <span>Step forward</span>
          </button>

          {isAutoPlaying ? (
            <button
              type="button"
              onClick={onPause}
              className="af-brass-btn px-5 py-2 text-sm"
              data-test-pause-btn="true"
            >
              <CornerRivets small />
              <Pause className="w-4 h-4 fill-current" />
              <span>Pause</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={isPassed || isFailed}
              onClick={isWaiting ? handleTriggerSkipWait : onStartOrResume}
              className="af-brass-btn px-5 py-2 text-sm"
              data-test-resume-btn="true"
            >
              <CornerRivets small />
              <Play className="w-4 h-4 fill-current" />
              <span>
                {session.status === "setup"
                  ? "Start test"
                  : isWaiting
                    ? "Skip wait & resume"
                    : "Resume"}
              </span>
            </button>
          )}
        </div>
      </footer>
    </>
  );
}
