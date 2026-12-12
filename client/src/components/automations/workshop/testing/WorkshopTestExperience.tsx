/**
 * client/src/components/automations/workshop/testing/WorkshopTestExperience.tsx
 *
 * Phase 3 — Automation Factory: Interactive Automation Testing (`PG-013-TST`).
 * Unified Test Mode workspace mounted directly inside Assembly Workshop when
 * the user pulls the brass `Test automation` lever:
 *  - Preserves the live draft, selection, and editor view untouched
 *  - Drives BOTH Conveyor Testing View (Image 1) and Grid Testing View (Image 2)
 *    from ONE authoritative server-backed `SimulationSessionState`
 *  - Switching between Conveyor and Grid mid-test preserves every detail without restarting
 *  - Exposes Scenario Setup, Waiting Period Simulator, Mechanical Time Dial & Lever,
 *    Mechanical Brass Receipt Printer, Operation Inspector, Branch Coverage, and
 *    Watermarked Report Export
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { broadcastPageId } from "@/lib/pageIdRegistry";
import {
  buildPresetScenariosForGraph,
  computeBranchCoverage,
  createSimulationSession,
  generateSimulationReportText,
  type SimulationEventOutcomeKey,
  type SimulationReceiptEntry,
  type SimulationScenarioConfig,
  type SimulationSessionState,
  type WorkflowBranchCoverageSummary,
} from "@shared/automationSimulationEngine";
import type {
  WorkshopEditorViewMode,
  WorkshopEnvironmentContext,
  WorkshopWorkflowGraph,
} from "@shared/automationWorkshopGraph";
import { CornerRivets, JeweledPilotLight } from "../../factory-floor/FactoryHardwarePrimitives";
import type { FactoryNavSection } from "../../factory-floor/FactoryFloorWorkspace";
import { WorkshopTestConveyorView } from "./WorkshopTestConveyorView";
import { WorkshopTestGridView } from "./WorkshopTestGridView";
import { WorkshopTestConsoleInstruments } from "./WorkshopTestConsoleInstruments";
import {
  BranchCoverageAndReportModal,
  OperationInspectorModal,
  ScenarioSetupModal,
} from "./WorkshopTestModals";

const NAV_TABS: Array<{ id: FactoryNavSection; label: string }> = [
  { id: "factory-floor", label: "Factory Floor" },
  { id: "workshop", label: "Assembly Workshop" },
  { id: "activity", label: "Activity & Diagnostics" },
  { id: "templates", label: "Templates" },
  { id: "settings", label: "Settings & Safeguards" },
];

function ConveyorSwitchIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 12" fill="none" aria-hidden="true" className={className || "w-5 h-3 shrink-0"}>
      <rect x="1" y="1" width="22" height="10" rx="5" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="6.2" cy="6" r="2" stroke="currentColor" strokeWidth="1.4" />
      <circle cx="12" cy="6" r="2" stroke="currentColor" strokeWidth="1.4" />
      <circle cx="17.8" cy="6" r="2" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}

function GridSwitchIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" className={className || "w-3.5 h-3.5 shrink-0"}>
      <rect x="1.5" y="1.5" width="5.2" height="5.2" rx="1" stroke="currentColor" strokeWidth="1.6" />
      <rect x="9.3" y="1.5" width="5.2" height="5.2" rx="1" stroke="currentColor" strokeWidth="1.6" />
      <rect x="1.5" y="9.3" width="5.2" height="5.2" rx="1" stroke="currentColor" strokeWidth="1.6" />
      <rect x="9.3" y="9.3" width="5.2" height="5.2" rx="1" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

export interface WorkshopTestExperienceProps {
  graph: WorkshopWorkflowGraph;
  environment: WorkshopEnvironmentContext;
  workflowVersionLabel: string;
  initialViewMode: WorkshopEditorViewMode;
  onExitTest: () => void;
  onEditStationInWorkshop: (stationId: string) => void;
  onOpenReviewForActivation: () => void;
  onSelectNav: (nav: FactoryNavSection) => void;
  /** Optional Phase 5 Blueprint Archive preview mode context (never installs or activates!) */
  templatePreviewContext?: {
    templateName: string;
    onReturnToBlueprint: () => void;
    onReviewRequirements: () => void;
    onUseTemplate: () => void;
  };
}

export function WorkshopTestExperience({
  graph,
  environment,
  workflowVersionLabel,
  initialViewMode,
  onExitTest,
  onEditStationInWorkshop,
  onOpenReviewForActivation,
  onSelectNav,
  templatePreviewContext,
}: WorkshopTestExperienceProps) {
  const presets = useMemo(() => buildPresetScenariosForGraph(graph), [graph]);

  const initMutation = trpc.automations.workshopSimulationInit.useMutation();
  const stepMutation = trpc.automations.workshopSimulationStep.useMutation();
  const coverageMutation = trpc.automations.workshopSimulationCoverageGet.useMutation();

  const [viewMode, setViewMode] = useState<WorkshopEditorViewMode>(initialViewMode);
  const [session, setSession] = useState<SimulationSessionState>(() =>
    createSimulationSession({
      graph,
      environment,
      scenario: presets[0],
      workflowVersionLabel,
      logNumber: 1,
    })
  );
  const [coverage, setCoverage] = useState<WorkflowBranchCoverageSummary>(() =>
    computeBranchCoverage(graph, {})
  );
  const [isAutoPlaying, setIsAutoPlaying] = useState(false);
  const [scenarioModalOpen, setScenarioModalOpen] = useState(true); // Opens scenario picker immediately on entry (Section 3)
  const [coverageModalOpen, setCoverageModalOpen] = useState(false);
  const [inspectedEntry, setInspectedEntry] = useState<SimulationReceiptEntry | null>(null);
  const serverSessionIdRef = useRef<string | null>(null);
  const steppingLockRef = useRef(false);

  // Broadcast PG-013-TST Page ID
  useEffect(() => {
    broadcastPageId({
      id: "PG-013-TST",
      name: `Assembly Workshop → Interactive Test Mode (${viewMode === "grid" ? "Grid" : "Conveyor"})`,
      category: "Automation",
    });
  }, [viewMode]);

  // Initialize isolated server session & fetch live persisted branch coverage on mount
  const initServerSession = useCallback(
    async (
      scenario: SimulationScenarioConfig,
      autoSkipWaits: boolean,
      autoPlayAfterInit: boolean
    ) => {
      setIsAutoPlaying(false);
      try {
        const res = await initMutation.mutateAsync({
          graph,
          scenario,
          workflowVersionLabel,
          autoSkipWaits,
          skipAnimations: session.skipAnimations,
        });
        serverSessionIdRef.current = res.session.sessionId;
        setSession(res.session);
        setCoverage(res.coverage);
        if (autoPlayAfterInit) {
          setIsAutoPlaying(true);
        }
      } catch (err: any) {
        toast.error(err?.message || "Unable to initialize isolated simulation session.");
      }
    },
    [graph, workflowVersionLabel, session.skipAnimations, initMutation]
  );

  const didMountInitRef = useRef(false);
  useEffect(() => {
    if (didMountInitRef.current) return;
    didMountInitRef.current = true;
    void initServerSession(presets[0], false, false);
    void coverageMutation
      .mutateAsync({ graph })
      .then((c) => setCoverage(c))
      .catch(() => {});
  }, [graph, presets, initServerSession, coverageMutation]);

  const executeServerAction = useCallback(
    async (
      action: "step" | "run" | "skip_wait" | "resolve_approval" | "restart" | "toggle_auto_skip",
      opts?: {
        eventOutcome?: SimulationEventOutcomeKey;
        approvalDecision?: "approve" | "reject";
        autoSkipWaits?: boolean;
      }
    ): Promise<SimulationSessionState | null> => {
      const sid = serverSessionIdRef.current;
      if (!sid || steppingLockRef.current) return null;
      steppingLockRef.current = true;
      try {
        const res = await stepMutation.mutateAsync({
          sessionId: sid,
          action,
          eventOutcome: opts?.eventOutcome,
          approvalDecision: opts?.approvalDecision,
          autoSkipWaits: opts?.autoSkipWaits,
        });
        setSession((prev) => ({ ...res.session, skipAnimations: prev.skipAnimations }));
        setCoverage(res.coverage);
        return res.session;
      } catch (err: any) {
        setIsAutoPlaying(false);
        toast.error(err?.message || "Simulation step error.");
        return null;
      } finally {
        steppingLockRef.current = false;
      }
    },
    [stepMutation]
  );

  // Controlled step-by-step mechanical playback loop (pauses cleanly at waits, failures, or completion!)
  useEffect(() => {
    if (!isAutoPlaying) return;
    if (
      session.status === "passed" ||
      session.status === "failed" ||
      session.status === "waiting_clock" ||
      session.status === "waiting_event" ||
      session.status === "waiting_approval"
    ) {
      setIsAutoPlaying(false);
      return;
    }

    const delayMs = session.skipAnimations ? 60 : 620;
    const timer = setTimeout(() => {
      void executeServerAction("step").then((next) => {
        if (
          !next ||
          next.status === "passed" ||
          next.status === "failed" ||
          next.status === "waiting_clock" ||
          next.status === "waiting_event" ||
          next.status === "waiting_approval"
        ) {
          setIsAutoPlaying(false);
        }
      });
    }, delayMs);

    return () => clearTimeout(timer);
  }, [isAutoPlaying, session.status, session.receiptEntries.length, session.skipAnimations, executeServerAction]);

  const handleStartScenario = (scenario: SimulationScenarioConfig, autoSkip: boolean) => {
    void initServerSession(scenario, autoSkip, true);
  };

  const handleStartOrResume = () => {
    if (session.status === "passed" || session.status === "failed") return;
    setIsAutoPlaying(true);
  };

  const handlePause = () => {
    setIsAutoPlaying(false);
    setSession((prev) => (prev.status === "running" ? { ...prev, status: "paused" } : prev));
  };

  const handleStepForward = () => {
    setIsAutoPlaying(false);
    void executeServerAction("step");
  };

  const handleRestart = () => {
    setIsAutoPlaying(false);
    void executeServerAction("restart").then(() => {
      toast.info("Simulation restarted from trigger (TEST MODE ONLY).");
    });
  };

  const handleSkipWait = (eventOutcome?: SimulationEventOutcomeKey) => {
    void executeServerAction("skip_wait", { eventOutcome }).then((next) => {
      if (next && next.status === "running") {
        setIsAutoPlaying(true);
      }
    });
  };

  const handleToggleAutoSkipWaits = (checked: boolean) => {
    void executeServerAction("toggle_auto_skip", { autoSkipWaits: checked }).then(() => {
      if (checked && (session.status === "waiting_clock" || session.status === "waiting_event")) {
        void executeServerAction("skip_wait", {
          eventOutcome: session.pendingWait?.selectedEventOutcome,
        }).then((next) => {
          if (next && next.status === "running") setIsAutoPlaying(true);
        });
      }
    });
  };

  const handleDownloadReport = () => {
    const content = generateSimulationReportText(session, coverage);
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const slug = session.workflowName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");
    a.download = `waypoint-simulation-log-${String(session.logNumber).padStart(3, "0")}-${slug || "automation"}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success(`Downloaded watermarked simulation report (TEST LOG #${String(session.logNumber).padStart(3, "0")}).`);
  };

  const handleInspectStation = (stationId: string) => {
    const matching = [...session.receiptEntries].reverse().find((e) => e.stationId === stationId);
    if (matching) {
      setInspectedEntry(matching);
      return;
    }
    toast.info("This station has not been executed yet in the current test scenario.");
  };

  const handleInspectCurrentOperation = () => {
    if (session.currentStationId) {
      handleInspectStation(session.currentStationId);
    } else if (session.receiptEntries.length > 0) {
      setInspectedEntry(session.receiptEntries[session.receiptEntries.length - 1]);
    }
  };

  const statusText =
    session.status === "passed"
      ? "Test passed"
      : session.status === "failed"
        ? "Inspection failed"
        : session.status === "waiting_clock" || session.status === "waiting_event"
          ? "Simulation paused"
          : isAutoPlaying
            ? "Simulation running"
            : session.status === "setup"
              ? "Ready to test"
              : "Simulation paused";

  const pilotColor =
    session.status === "passed"
      ? "green"
      : session.status === "failed"
        ? "amber"
        : "white";

  return (
    <div className="awp-stage" data-test-mode-active="true">
      {/* Shared Twilight Factory Backdrop */}
      <div className="af-backdrop" aria-hidden="true" />
      <div className="af-backdrop-veil" aria-hidden="true" />

      <div className="af-bay-shell flex-1">
        {/* ═══ 1. HEADER (matches IMAGE 1: "Assembly Workshop" + brass "Exit test") ═══ */}
        <header className="awp-header">
          <div className="af-title-block">
            <h1 className="awp-title-heading">Assembly Workshop</h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <span className="awt-test-mode-ribbon" data-test-mode-badge="true">
              TEST MODE ONLY · {workflowVersionLabel}
            </span>

            <button
              type="button"
              onClick={onExitTest}
              className="af-brass-btn px-5 py-2.5 text-sm"
              data-test-exit-btn="true"
            >
              <CornerRivets small />
              <span>Exit test</span>
            </button>
          </div>
        </header>

        {/* ═══ 2. PRIMARY NAVIGATION RAIL ═══ */}
        <nav className="af-nav-rail" aria-label="Automation Factory sections">
          {NAV_TABS.map((tab, idx) => {
            const isActive = templatePreviewContext ? tab.id === "templates" : tab.id === "workshop";
            return (
              <React.Fragment key={tab.id}>
                <button
                  type="button"
                  onClick={() => {
                    if (isActive) {
                      if (templatePreviewContext) templatePreviewContext.onReturnToBlueprint();
                      return;
                    }
                    onExitTest();
                    onSelectNav(tab.id);
                  }}
                  aria-current={isActive ? "page" : undefined}
                  className={`af-nav-item ${isActive ? "is-active" : ""}`}
                >
                  {isActive && <CornerRivets small />}
                  <span>{tab.label}</span>
                </button>
                {idx < NAV_TABS.length - 1 && (
                  <span className="af-nav-divider" aria-hidden="true" />
                )}
              </React.Fragment>
            );
          })}
        </nav>

        {/* ═══ PHASE 5 BLUEPRINT PREVIEW BANNER (when testing an uninstalled blueprint template) ═══ */}
        {templatePreviewContext && (
          <div
            className="rounded-lg border border-[#d6b263]/65 bg-[#091c3a]/95 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs text-[#f4ecde] shadow-md"
            data-blueprint-preview-test-banner="true"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2 py-0.5 rounded bg-[#d9b361] text-[#091529] font-bold uppercase tracking-wider text-[10px]">
                Blueprint Preview Test
              </span>
              <span>
                Testing <strong>{templatePreviewContext.templateName}</strong> in isolation — not installed, not activated, zero real messages sent.
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setIsAutoPlaying(false);
                  setScenarioModalOpen(true);
                }}
                className="af-navy-btn px-3 py-1.5 text-xs"
              >
                Test another scenario
              </button>
              <button
                type="button"
                onClick={templatePreviewContext.onReviewRequirements}
                className="af-navy-btn px-3 py-1.5 text-xs"
              >
                Review requirements
              </button>
              <button
                type="button"
                onClick={templatePreviewContext.onReturnToBlueprint}
                className="af-navy-btn px-3 py-1.5 text-xs"
                data-preview-return-blueprint-btn="true"
              >
                Return to blueprint
              </button>
              <button
                type="button"
                onClick={templatePreviewContext.onUseTemplate}
                className="atp-use-template-btn !h-8 !px-4 !text-xs"
                data-preview-use-template-btn="true"
              >
                Use template
              </button>
            </div>
          </div>
        )}

        {/* ═══ 3. SIMULATION STATUS & VIEW-SWITCHING IDENTIFICATION RAIL (matches IMAGE 1!) ═══ */}
        <div className="awp-id-rail">
          <div className="flex flex-wrap items-center gap-3 min-w-0">
            <span className="awp-workflow-title truncate max-w-[260px] sm:max-w-[340px]">
              {session.workflowName}
            </span>

            <span
              className={`awt-status-plaque ${
                session.status === "passed"
                  ? "is-passed"
                  : session.status === "failed"
                    ? "is-failed"
                    : ""
              }`}
              data-test-status-plaque={session.status}
            >
              <JeweledPilotLight color={pilotColor} size={18} />
              <span>{statusText}</span>
            </span>

            <span className="text-xs text-[#b5c9e3] hidden lg:inline truncate max-w-[300px]">
              Scenario: <strong className="text-[#f4dfaa]">{session.scenario.label}</strong>
            </span>
          </div>

          {/* Seamless Mid-Test Mechanical View Switcher: Conveyor | Grid (Section 6 — NEVER restarts!) */}
          <div
            className="awp-view-switcher"
            role="group"
            aria-label="Test Mode viewing experience"
            data-test-view-switcher="true"
          >
            <button
              type="button"
              onClick={() => setViewMode("conveyor")}
              aria-pressed={viewMode === "conveyor"}
              data-test-mode-btn="conveyor"
              className={`awp-view-key ${viewMode === "conveyor" ? "is-active" : ""}`}
            >
              <ConveyorSwitchIcon />
              <span>Conveyor</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              aria-pressed={viewMode === "grid"}
              data-test-mode-btn="grid"
              className={`awp-view-key ${viewMode === "grid" ? "is-active" : ""}`}
            >
              <GridSwitchIcon />
              <span>Grid</span>
            </button>
          </div>
        </div>

        {/* ═══ 4. SYNCHRONIZED UPPER VISUALIZATION: CONVEYOR TESTING vs. GRID TESTING ═══ */}
        {viewMode === "grid" ? (
          <WorkshopTestGridView session={session} onInspectStation={handleInspectStation} />
        ) : (
          <WorkshopTestConveyorView session={session} onInspectStation={handleInspectStation} />
        )}

        {/* ═══ 5 & 6. SHARED LOWER 3-PANEL MECHANICAL CONSOLE + BOTTOM CONTROL RAIL ═══ */}
        <WorkshopTestConsoleInstruments
          session={session}
          coverage={coverage}
          isAutoPlaying={isAutoPlaying}
          onStartOrResume={handleStartOrResume}
          onPause={handlePause}
          onStepForward={handleStepForward}
          onRestart={handleRestart}
          onSkipWait={handleSkipWait}
          onToggleAutoSkipWaits={handleToggleAutoSkipWaits}
          onToggleSkipAnimations={(checked) =>
            setSession((prev) => ({ ...prev, skipAnimations: checked }))
          }
          onOpenScenarioModal={() => {
            setIsAutoPlaying(false);
            setScenarioModalOpen(true);
          }}
          onOpenCoverageModal={() => setCoverageModalOpen(true)}
          onInspectReceiptEntry={(entry) => setInspectedEntry(entry)}
          onInspectCurrentOperation={handleInspectCurrentOperation}
          onDownloadReport={handleDownloadReport}
          onEditStationInWorkshop={onEditStationInWorkshop}
          onExitTest={onExitTest}
          onReviewForActivation={() => {
            onExitTest();
            onOpenReviewForActivation();
          }}
        />
      </div>

      {/* ═══ WAYPOINT DOCUMENT HOLDER TEST MODALS ═══ */}
      <ScenarioSetupModal
        open={scenarioModalOpen}
        onOpenChange={setScenarioModalOpen}
        graph={graph}
        workflowVersionLabel={workflowVersionLabel}
        presets={presets}
        activeScenario={session.scenario}
        autoSkipWaits={session.autoSkipWaits}
        onStartScenario={handleStartScenario}
      />

      <OperationInspectorModal
        open={Boolean(inspectedEntry)}
        onOpenChange={(o) => {
          if (!o) setInspectedEntry(null);
        }}
        entry={inspectedEntry}
        onEditStation={onEditStationInWorkshop}
      />

      <BranchCoverageAndReportModal
        open={coverageModalOpen}
        onOpenChange={setCoverageModalOpen}
        session={session}
        coverage={coverage}
        onTestUntestedBranch={(preparedScenario) => {
          void initServerSession(preparedScenario, session.autoSkipWaits, true);
        }}
        onDownloadReport={handleDownloadReport}
      />
    </div>
  );
}
