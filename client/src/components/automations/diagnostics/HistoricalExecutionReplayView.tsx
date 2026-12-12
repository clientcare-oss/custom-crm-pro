/**
 * client/src/components/automations/diagnostics/HistoricalExecutionReplayView.tsx
 *
 * Phase 4 — Section 19: Read-Only Historical Execution Replay.
 * Reuses Phase 3's Conveyor Testing View (`WorkshopTestConveyorView`) and Grid Testing
 * View (`WorkshopTestGridView`) to visually reconstruct a previously recorded run
 * strictly from stored historical evidence:
 *  - Permanent designation: `HISTORICAL REPLAY · Viewing recorded activity. No actions will be performed.`
 *  - Play, Pause, Step backward, Step forward, Restart, Speed (0.5x / 1x / 2x),
 *    Skip recorded waits, Conveyor | Grid toggle preserving exact playback step,
 *    and Return to diagnostics.
 *  - ZERO outbound communications, ZERO AI credits, ZERO DB mutations.
 */

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  FastForward,
  History,
  Pause,
  Play,
  Rewind,
  RotateCcw,
} from "lucide-react";
import type { DiagnosticsExecutionRecord } from "@shared/automationDiagnosticsTypes";
import type { SimulationSessionState } from "@shared/automationSimulationEngine";
import type { WorkshopEditorViewMode, WorkshopWorkflowGraph } from "@shared/automationWorkshopGraph";
import { CornerRivets } from "../factory-floor/FactoryHardwarePrimitives";
import { WorkshopTestConveyorView } from "../workshop/testing/WorkshopTestConveyorView";
import { WorkshopTestGridView } from "../workshop/testing/WorkshopTestGridView";

function buildFallbackLinearGraph(exec: DiagnosticsExecutionRecord): WorkshopWorkflowGraph {
  const triggerOp = exec.operations[0];
  return {
    version: 2,
    id: exec.automationId,
    name: exec.automationName,
    description: `Historical reconstruction of ${exec.displayNumber}`,
    trigger: {
      id: triggerOp?.stationId || "replay-trigger",
      kind: "trigger",
      name: triggerOp?.operationName || exec.triggerLabel,
      icon: "calendar",
      config: { triggerEvent: "recorded_trigger" },
    },
    stations: exec.operations.slice(1).map((op, idx) => ({
      id: op.stationId || `replay-st-${idx + 1}`,
      kind:
        op.operationType === "decision"
          ? "decision"
          : op.operationType === "wait"
            ? "wait"
            : op.operationType === "crofty"
              ? "crofty"
              : op.operationType === "approval"
                ? "approval"
                : op.operationType === "end"
                  ? "end"
                  : "action",
      name: op.operationName,
      icon:
        op.operationType === "email"
          ? "mail"
          : op.operationType === "wait"
            ? "clock"
            : op.operationType === "decision"
              ? "link"
              : "check",
      config: {},
    })),
  };
}

function projectReplayToSession(
  exec: DiagnosticsExecutionRecord,
  stepCursor: number
): SimulationSessionState {
  const graph = exec.historicalWorkflowGraph || buildFallbackLinearGraph(exec);
  const ops = exec.operations;
  const clampedIdx = Math.max(0, Math.min(Math.max(0, ops.length - 1), stepCursor));
  const slice = ops.slice(0, clampedIdx + 1);
  const currentOp = ops[clampedIdx];

  const stationIdForOp = (opIndex: number): string => {
    const op = ops[opIndex];
    if (op?.stationId) return op.stationId;
    if (opIndex === 0) return graph.trigger.id;
    return graph.stations[Math.max(0, opIndex - 1)]?.id || graph.trigger.id;
  };

  const visitedStationIds = slice
    .filter((o) => o.status !== "not_started")
    .map((_, i) => stationIdForOp(i));

  const selectedBranchByDecision: SimulationSessionState["selectedBranchByDecision"] = {};
  slice.forEach((op, idx) => {
    if (op.operationType === "decision" && op.evidence.branchSelected) {
      const decId = stationIdForOp(idx);
      const decStation = graph.stations.find((s) => s.id === decId);
      const matchBranch = decStation?.config.branches?.find(
        (b) => b.label.toLowerCase() === String(op.evidence.branchSelected).toLowerCase()
      );
      selectedBranchByDecision[decId] = {
        branchId: matchBranch?.id || `${decId}-recorded`,
        branchLabel: op.evidence.branchSelected,
        tone: matchBranch?.tone || (op.evidence.branchSelected.toLowerCase() === "no" ? "no" : "yes"),
        reason: op.evidence.plainExplanation || "Recorded historical outcome",
      };
    }
  });

  const isFailedNow = Boolean(currentOp && (currentOp.status === "failed" || currentOp.status === "blocked"));
  const isCompletedAtEnd =
    clampedIdx === ops.length - 1 && !isFailedNow && exec.status === "completed";

  return {
    sessionId: `replay-${exec.id}`,
    logNumber: exec.numericRunId || 1,
    workflowId: exec.automationId,
    workflowName: exec.automationName,
    workflowVersionLabel: exec.workflowVersionLabel,
    graphFingerprint: `replay-${exec.id}`,
    graphSnapshot: graph,
    environment: {
      emailConfigured: true,
      emailSender: null,
      smsConfigured: false,
      calendarConnected: true,
      aiEnabled: true,
      aiMode: "hybrid",
      localAiWorkersOnline: 0,
      canEdit: false,
      knownEmailTemplateIds: [],
      knownSmartFileIds: [],
    },
    scenario: {
      id: "historical-replay",
      label: `Historical Replay (${exec.displayNumber})`,
      description: "Read-only historical reconstruction",
      syntheticParentName: exec.contactName,
      syntheticParentEmail: "",
      syntheticStudentName: exec.contactName,
      syntheticAdvocateName: exec.assignedEmployee,
      syntheticMeetingTitle: exec.triggerLabel,
      startClockIso: exec.startedAtIso,
      meetingDateIso: exec.startedAtIso,
      timezone: "America/New_York",
      observeBusinessHours: false,
      businessHoursStart: 8,
      businessHoursEnd: 17,
      holidaysIso: [],
      fields: {},
      defaultEventOutcome: "meeting_link_missing",
      emailIntegrationAvailable: true,
      smsIntegrationAvailable: false,
      approvalDecision: "approve",
    },
    status: isFailedNow ? "failed" : isCompletedAtEnd ? "passed" : "running",
    autoSkipWaits: false,
    skipAnimations: false,
    clock: {
      startIso: exec.startedAtIso,
      currentIso: currentOp?.timestampIso || exec.startedAtIso,
      timezone: "America/New_York",
      totalAdvancedMinutes: 0,
      dialRotationDeg: clampedIdx * 45,
      timeJumps: [],
    },
    runtimeFields: {},
    currentStationId: stationIdForOp(clampedIdx),
    visitedStationIds,
    completedStationIds: visitedStationIds,
    selectedBranchByDecision,
    unselectedBranchIds: [],
    queue: [],
    pendingWait: null,
    pendingApproval: null,
    failure: isFailedNow
      ? {
          stationId: stationIdForOp(clampedIdx),
          stationName: currentOp.operationName,
          category: "simulated_integration",
          whatFailed: currentOp.issueTitle || currentOp.operationName,
          whyFailed: currentOp.issueExplanation || "Recorded failure in historical log.",
          missingInfoOrConnection: "",
          howToFix: currentOp.correctiveActionLabel || "Return to diagnostics",
        }
      : null,
    receiptEntries: [],
    summary: {
      operationsSimulated: slice.length,
      decisionsEvaluated: slice.filter((o) => o.operationType === "decision").length,
      waitsAdvanced: slice.filter((o) => o.operationType === "wait").length,
      emailsSimulated: slice.filter((o) => o.operationType === "email").length,
      tasksSimulated: slice.filter((o) => o.operationType === "task").length,
      aiStepsSimulated: 0,
      approvalsSimulated: 0,
      verifiedItems: [],
      unverifiedItems: [],
    },
    safeguardProof: {
      realEmailsSent: 0,
      realSmsSent: 0,
      realTasksCreated: 0,
      realRecordsModified: 0,
      liveSchedulesChanged: 0,
      paidAiCallsMade: 0,
    },
  };
}

export function HistoricalExecutionReplayView({
  execution,
  onReturnToDiagnostics,
  onInspectOperationIndex,
}: {
  execution: DiagnosticsExecutionRecord;
  onReturnToDiagnostics: () => void;
  onInspectOperationIndex: (index: number) => void;
}) {
  const [viewMode, setViewMode] = useState<WorkshopEditorViewMode>("conveyor");
  const [stepIdx, setStepIdx] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [speed, setSpeed] = useState<0.5 | 1 | 2>(1);
  const [skipWaits, setSkipWaits] = useState<boolean>(true);

  const maxIdx = Math.max(0, execution.operations.length - 1);

  const replaySession = useMemo(
    () => projectReplayToSession(execution, stepIdx),
    [execution, stepIdx]
  );

  // Read-only playback loop
  useEffect(() => {
    if (!isPlaying) return;
    if (stepIdx >= maxIdx) {
      setIsPlaying(false);
      return;
    }
    const nextOp = execution.operations[stepIdx + 1];
    const baseMs = nextOp?.operationType === "wait" && !skipWaits ? 1500 : 850;
    const timer = setTimeout(() => {
      setStepIdx((cur) => {
        const next = Math.min(maxIdx, cur + 1);
        if (next >= maxIdx) setIsPlaying(false);
        return next;
      });
    }, Math.round(baseMs / speed));
    return () => clearTimeout(timer);
  }, [isPlaying, stepIdx, maxIdx, speed, skipWaits, execution.operations]);

  const currentOp = execution.operations[stepIdx];

  return (
    <div className="adx-stage" data-historical-replay-view="true">
      <div className="af-backdrop" aria-hidden="true" />
      <div className="af-backdrop-veil" aria-hidden="true" />

      <div className="af-bay-shell flex-1 flex flex-col">
        {/* Top Header */}
        <header className="awp-header">
          <div className="af-title-block">
            <h1 className="awp-title-heading">Historical Replay</h1>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div
              className="px-3.5 py-1.5 rounded-md bg-[#0e264a] border border-[#7ce8ff]/70 text-xs text-[#d6f5ff] font-bold flex items-center gap-2"
              data-replay-permanent-banner="true"
            >
              <History className="w-4 h-4 text-[#7ceeff]" />
              <span>HISTORICAL REPLAY · Viewing recorded activity. No actions will be performed.</span>
            </div>

            <button
              type="button"
              onClick={onReturnToDiagnostics}
              className="af-brass-btn px-4 py-2 text-sm"
              data-replay-return-btn="true"
            >
              <CornerRivets small />
              <ArrowLeft className="w-4 h-4" />
              <span>Return to diagnostics</span>
            </button>
          </div>
        </header>

        {/* Replay Identification & View Switcher Rail (Preserves exact playback step!) */}
        <div className="awp-id-rail">
          <div className="flex flex-wrap items-center gap-3 min-w-0">
            <span className="awp-workflow-title truncate">{execution.automationName}</span>
            <span className="text-xs font-mono px-2 py-0.5 rounded bg-[#0c203e] border border-[#c8a258]/55 text-[#f3dc9f]">
              {execution.stampLabel} {execution.displayNumber}
            </span>
            <span className="text-xs text-[#c2d4ea]">
              Recorded step <strong>{stepIdx + 1}</strong> of <strong>{execution.operations.length}</strong>:{" "}
              <strong className="text-[#f5e3b0]">{currentOp?.operationName}</strong> ({currentOp?.outcomeLabel})
            </span>
          </div>

          <div className="awp-view-switcher" role="group" aria-label="Replay view mode">
            <button
              type="button"
              onClick={() => setViewMode("conveyor")}
              aria-pressed={viewMode === "conveyor"}
              data-replay-mode-btn="conveyor"
              className={`awp-view-key ${viewMode === "conveyor" ? "is-active" : ""}`}
            >
              <span>Conveyor</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              aria-pressed={viewMode === "grid"}
              data-replay-mode-btn="grid"
              className={`awp-view-key ${viewMode === "grid" ? "is-active" : ""}`}
            >
              <span>Grid</span>
            </button>
          </div>
        </div>

        {execution.replayMissingNote && (
          <div className="px-6 py-2 bg-amber-950/70 border-b border-amber-500/50 text-xs text-amber-100 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <span>{execution.replayMissingNote}</span>
          </div>
        )}

        {/* Synchronized Read-Only Conveyor or Grid Replay Surface */}
        <div className="flex-1 flex flex-col">
          {viewMode === "grid" ? (
            <WorkshopTestGridView
              session={replaySession}
              onInspectStation={() => onInspectOperationIndex(stepIdx)}
            />
          ) : (
            <WorkshopTestConveyorView
              session={replaySession}
              onInspectStation={() => onInspectOperationIndex(stepIdx)}
            />
          )}

          {/* Recorded Evidence Timeline Strip */}
          <div className="px-6 py-3 bg-[#07152b] border-t border-[#c8a258]/40">
            <div className="flex flex-wrap gap-2">
              {execution.operations.map((op, i) => (
                <button
                  key={op.id}
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    setStepIdx(i);
                  }}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold border cursor-pointer transition-colors ${
                    i === stepIdx
                      ? "bg-[#1a3c6d] border-[#7ce8ff] text-white"
                      : i < stepIdx
                        ? "bg-[#0e2445] border-[#c8a258]/55 text-[#f0e4c8]"
                        : "bg-[#081529] border-[#253f66] text-[#8fa6c4]"
                  }`}
                >
                  <span className="font-mono text-[10px] opacity-75 mr-1.5">{op.timeLabel}</span>
                  <span>{op.operationName}</span>
                  <span className="ml-1.5 opacity-85">· {op.outcomeLabel}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Transport Control Bar */}
        <footer className="adx-action-ledge">
          <div className="flex flex-wrap items-center gap-3 text-xs text-[#cfe0f5]">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <span>Speed:</span>
              <select
                value={speed}
                onChange={(e) => setSpeed(Number(e.target.value) as 0.5 | 1 | 2)}
                className="adx-date-select py-1 px-2 text-xs"
              >
                <option value={0.5}>0.5x</option>
                <option value={1}>1x</option>
                <option value={2}>2x</option>
              </select>
            </label>

            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={skipWaits}
                onChange={(e) => setSkipWaits(e.target.checked)}
                className="accent-[#d4b064]"
              />
              <span>Skip recorded waiting periods</span>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setStepIdx(0);
              }}
              className="af-navy-btn px-3.5 py-2 text-xs"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#ebd094]" />
              <span>Restart replay</span>
            </button>
            <button
              type="button"
              disabled={stepIdx <= 0}
              onClick={() => {
                setIsPlaying(false);
                setStepIdx((i) => Math.max(0, i - 1));
              }}
              className="af-navy-btn px-3.5 py-2 text-xs"
              data-replay-step-back-btn="true"
            >
              <Rewind className="w-3.5 h-3.5 text-[#ebd094]" />
              <span>Step backward</span>
            </button>
            <button
              type="button"
              disabled={stepIdx >= maxIdx}
              onClick={() => {
                setIsPlaying(false);
                setStepIdx((i) => Math.min(maxIdx, i + 1));
              }}
              className="af-navy-btn px-3.5 py-2 text-xs"
              data-replay-step-fwd-btn="true"
            >
              <FastForward className="w-3.5 h-3.5 text-[#ebd094]" />
              <span>Step forward</span>
            </button>
            {isPlaying ? (
              <button
                type="button"
                onClick={() => setIsPlaying(false)}
                className="af-brass-btn px-5 py-2 text-xs"
              >
                <Pause className="w-3.5 h-3.5 fill-current" />
                <span>Pause</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (stepIdx >= maxIdx) setStepIdx(0);
                  setIsPlaying(true);
                }}
                className="af-brass-btn px-5 py-2 text-xs"
                data-replay-play-btn="true"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Play</span>
              </button>
            )}
          </div>
        </footer>
      </div>
    </div>
  );
}
