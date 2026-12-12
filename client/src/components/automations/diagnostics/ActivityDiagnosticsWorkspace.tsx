/**
 * client/src/components/automations/diagnostics/ActivityDiagnosticsWorkspace.tsx
 *
 * Phase 4 — Automation Factory: Activity & Diagnostics Control Room (`PG-013-ACT`).
 * Reproduces approved reference `media_1797046732955_aea61f9b.jpg` with live data:
 *  - Header: Activity & Diagnostics | [Live runs | Simulations] | [Date range]
 *  - Shared Automation Factory Navigation Rail
 *  - Operational Filter Instrument with Jeweled Pilot Lights + "Find a run" search
 *  - 41% Left: Riveted Run History Board with CRM-wide `WaypointPositionIndicator`
 *  - 59% Right: 4K Brass Report Printer (`printer-roller-lamp.png`), Perforated
 *    Tractor-Feed Ivory Paper, Automatic Problem Location with `WaypointPositionIndicator`,
 *    Operation Evidence Inspector, Safe Step Recovery, and PDF Tear-Away Export
 *  - Permanent Lower Action Ledge: Open workflow | Replay execution | Ask Crofty |
 *    Download run report | View connection health
 */

import React, { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Compass,
  Download,
  Eye,
  GitBranch,
  History,
  Loader2,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Wrench,
  X,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import { broadcastPageId } from "@/lib/pageIdRegistry";
import { downloadExecutionReportPdf } from "@/lib/automationReportPdf";
import type {
  CroftyDiagnosticAnswer,
  DiagnosticsDateRange,
  DiagnosticsDetailedStatus,
  DiagnosticsExecutionRecord,
  DiagnosticsOperationStep,
  DiagnosticsPrimaryFilter,
  DiagnosticsRecordMode,
} from "@shared/automationDiagnosticsTypes";
import {
  WaypointPositionIndicator,
  useWaypointPositionTracker,
} from "@/components/ui/WaypointPositionIndicator";
import { CornerRivets, JeweledPilotLight } from "../factory-floor/FactoryHardwarePrimitives";
import type { FactoryNavSection } from "../factory-floor/FactoryFloorWorkspace";
import { HistoricalExecutionReplayView } from "./HistoricalExecutionReplayView";
import {
  AskCroftyDiagnosticsModal,
  ConnectionHealthModal,
  OperationEvidenceModal,
  SafeRecoveryConfirmModal,
} from "./DiagnosticsModals";

const NAV_TABS: Array<{ id: FactoryNavSection; label: string }> = [
  { id: "factory-floor", label: "Factory Floor" },
  { id: "workshop", label: "Assembly Workshop" },
  { id: "activity", label: "Activity & Diagnostics" },
  { id: "templates", label: "Templates" },
  { id: "settings", label: "Settings & Safeguards" },
];

function PilotForColor({ color, size = 18 }: { color: string; size?: number }) {
  if (color === "green") return <JeweledPilotLight color="green" size={size} />;
  if (color === "amber") return <JeweledPilotLight color="amber" size={size} />;
  if (color === "white") return <JeweledPilotLight color="white" size={size} />;
  if (color === "red") {
    return (
      <span
        className="inline-block rounded-full border border-[#8e6d2c] shrink-0"
        style={{
          width: size,
          height: size,
          background: "radial-gradient(circle at 35% 30%, #fecaca 0%, #ef4444 52%, #7f1d1d 100%)",
          boxShadow: "0 0 10px rgba(239,68,68,0.68)",
        }}
        aria-hidden="true"
      />
    );
  }
  if (color === "blue") {
    return (
      <span
        className="inline-block rounded-full border border-[#8e6d2c] shrink-0"
        style={{
          width: size,
          height: size,
          background: "radial-gradient(circle at 35% 30%, #e0f7ff 0%, #38bdf8 52%, #0c4a6e 100%)",
          boxShadow: "0 0 10px rgba(56,189,248,0.68)",
        }}
        aria-hidden="true"
      />
    );
  }
  return (
    <span
      className="inline-block rounded-full border border-[#5a6980] bg-[#1b2940] shrink-0"
      style={{ width: size, height: size }}
      aria-hidden="true"
    />
  );
}

function OperationOutcomeIcon({ op }: { op: DiagnosticsOperationStep }) {
  if (op.operationType === "decision") {
    return <GitBranch className="w-4 h-4 text-[#1d5ca8] shrink-0" aria-hidden="true" />;
  }
  if (op.status === "blocked" || op.status === "failed") {
    return <AlertTriangle className="w-4 h-4 text-[#c26d0b] shrink-0" aria-hidden="true" />;
  }
  if (op.status === "completed") {
    return <CheckCircle2 className="w-4 h-4 text-[#1c7a3d] shrink-0" aria-hidden="true" />;
  }
  return <Circle className="w-4 h-4 text-[#6d798f] shrink-0" aria-hidden="true" />;
}

export interface ActivityDiagnosticsWorkspaceProps {
  initialAutomationIdFilter?: number | null;
  onClearAutomationFilter?: () => void;
  onSelectNav: (nav: FactoryNavSection) => void;
  onOpenWorkflow: (automationId: number, stationId?: string | null) => void;
  onNavigateHref: (href: string) => void;
}

export function ActivityDiagnosticsWorkspace({
  initialAutomationIdFilter = null,
  onClearAutomationFilter,
  onSelectNav,
  onOpenWorkflow,
  onNavigateHref,
}: ActivityDiagnosticsWorkspaceProps) {
  const [mode, setMode] = useState<DiagnosticsRecordMode>("live");
  const [dateRange, setDateRange] = useState<DiagnosticsDateRange>("last_30_days");
  const [customFrom, setCustomFrom] = useState<string>("");
  const [customTo, setCustomTo] = useState<string>("");
  const [primaryFilter, setPrimaryFilter] = useState<DiagnosticsPrimaryFilter>("all");
  const [detailedStatus, setDetailedStatus] = useState<DiagnosticsDetailedStatus>("all");
  const [search, setSearch] = useState<string>("");
  const [page, setPage] = useState<number>(1);
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [selectedOpId, setSelectedOpId] = useState<string | null>(null);
  const [issueCursor, setIssueCursor] = useState<number>(0);
  const [paperFeeding, setPaperFeeding] = useState<boolean>(false);
  const [paperTearing, setPaperTearing] = useState<boolean>(false);
  const [mobileDetailOpen, setMobileDetailOpen] = useState<boolean>(false);

  // Modals & Replay Mode
  const [replayExecution, setReplayExecution] = useState<DiagnosticsExecutionRecord | null>(null);
  const [inspectedOp, setInspectedOp] = useState<DiagnosticsOperationStep | null>(null);
  const [connectionHealthOpen, setConnectionHealthOpen] = useState<boolean>(false);
  const [croftyOpen, setCroftyOpen] = useState<boolean>(false);
  const [croftyAnswer, setCroftyAnswer] = useState<CroftyDiagnosticAnswer | null>(null);
  const [safeRecoveryOpen, setSafeRecoveryOpen] = useState<boolean>(false);

  // Refs for CRM-wide WaypointPositionIndicator on BOTH panels!
  const historyListRef = useRef<HTMLDivElement | null>(null);
  const historyRailRef = useRef<HTMLDivElement | null>(null);
  const opListRef = useRef<HTMLDivElement | null>(null);
  const opRailRef = useRef<HTMLDivElement | null>(null);

  // Broadcast PG-013-ACT Page ID
  useEffect(() => {
    broadcastPageId({
      id: "PG-013-ACT",
      name: "Automation Factory → Activity & Diagnostics",
      category: "Automation",
    });
  }, []);

  // Backend queries & mutations
  const {
    data: snapshot,
    isLoading,
    refetch: refetchSnapshot,
  } = trpc.automations.diagnosticsSnapshot.useQuery({
    mode,
    dateRange,
    customFrom: dateRange === "custom" ? customFrom || undefined : undefined,
    customTo: dateRange === "custom" ? customTo || undefined : undefined,
    primaryFilter,
    detailedStatus,
    search: search.trim() || undefined,
    automationIdFilter: initialAutomationIdFilter ?? null,
    page,
    pageSize: 6,
  });

  const {
    data: connHealthData,
    isLoading: isLoadingHealth,
    refetch: refetchHealth,
  } = trpc.automations.diagnosticsConnectionHealth.useQuery(undefined, {
    enabled: connectionHealthOpen,
  });

  const safeRetryMutation = trpc.automations.diagnosticsSafeRetryStep.useMutation();
  const askCroftyMutation = trpc.automations.diagnosticsAskCrofty.useMutation();

  const executions = snapshot?.executions || [];
  const counts = snapshot?.counts || { all: 0, completed: 0, needsAttention: 0, waiting: 0 };

  // Preserve selected run across refreshes when still visible, otherwise select first visible run
  const selectedRun: DiagnosticsExecutionRecord | null = useMemo(() => {
    if (executions.length === 0) return null;
    if (selectedRunId) {
      const stillPresent = executions.find((e) => e.id === selectedRunId);
      if (stillPresent) return stillPresent;
    }
    return executions[0];
  }, [executions, selectedRunId]);

  // Automatic Problem Location (Section 15): whenever selectedRun changes, feed paper &
  // move receipt's WaypointPositionIndicator directly to the FIRST unresolved issue!
  const prevSelectedRunIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!selectedRun) {
      setSelectedOpId(null);
      return;
    }
    if (prevSelectedRunIdRef.current !== selectedRun.id) {
      prevSelectedRunIdRef.current = selectedRun.id;
      setPaperFeeding(true);
      const t = setTimeout(() => setPaperFeeding(false), 280);
      setIssueCursor(0);
      if (selectedRun.issueStepIndices.length > 0) {
        const firstIdx = selectedRun.issueStepIndices[0];
        setSelectedOpId(selectedRun.operations[firstIdx]?.id || null);
      } else {
        // Healthy run: point to the final completed operation
        const lastOp = selectedRun.operations[selectedRun.operations.length - 1];
        setSelectedOpId(lastOp?.id || null);
      }
      return () => clearTimeout(t);
    }
  }, [selectedRun]);

  // Shared CRM-wide WaypointPositionIndicator tracking Left Run History Selection Board
  const historyTracker = useWaypointPositionTracker({
    containerRef: historyListRef,
    railRef: historyRailRef,
    activeTargetId: selectedRun?.id || null,
    targetAttribute: "data-run-row-id",
    padding: 16,
  });

  // Shared CRM-wide WaypointPositionIndicator tracking Right Execution Report Operations
  const receiptTracker = useWaypointPositionTracker({
    containerRef: opListRef,
    railRef: opRailRef,
    activeTargetId: selectedOpId,
    targetAttribute: "data-op-row-id",
    padding: 16,
  });

  // Recalculate both indicators cleanly whenever rows re-render
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      historyTracker.recalculate(true);
      receiptTracker.recalculate(true);
    });
    return () => cancelAnimationFrame(id);
  }, [executions.length, selectedRun?.id, selectedOpId]);

  const handleSelectRun = (run: DiagnosticsExecutionRecord) => {
    setSelectedRunId(run.id);
    setMobileDetailOpen(true);
  };

  const handleStepIssue = (delta: -1 | 1) => {
    if (!selectedRun || selectedRun.issueStepIndices.length <= 1) return;
    const total = selectedRun.issueStepIndices.length;
    const nextCursor = (issueCursor + delta + total) % total;
    setIssueCursor(nextCursor);
    const opIdx = selectedRun.issueStepIndices[nextCursor];
    const targetOp = selectedRun.operations[opIdx];
    if (targetOp) {
      setSelectedOpId(targetOp.id);
      const rowEl = opListRef.current?.querySelector<HTMLElement>(
        `[data-op-row-id="${CSS.escape(targetOp.id)}"]`
      );
      rowEl?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  };

  const handleDownloadPdfReport = async () => {
    if (!selectedRun) return;
    try {
      setPaperTearing(true);
      const filename = await downloadExecutionReportPdf({
        companyName: snapshot?.companyName || "Waypoint Advocates",
        execution: selectedRun,
      });
      setTimeout(() => setPaperTearing(false), 540);
      toast.success(`Downloaded PDF execution report: ${filename}`);
    } catch (err: any) {
      setPaperTearing(false);
      toast.error(err?.message || "Unable to generate PDF execution report.");
    }
  };

  const handleAskCrofty = async (question: string) => {
    if (!selectedRun) return;
    try {
      const res = await askCroftyMutation.mutateAsync({
        executionId: selectedRun.id,
        mode,
        question,
      });
      setCroftyAnswer(res);
    } catch (err: any) {
      toast.error(err?.message || "Unable to load Crofty diagnostic answer.");
    }
  };

  const handleConfirmSafeRetry = async (reason: string, confirmConsequential: boolean) => {
    if (!selectedRun || !selectedRun.numericRunId || !selectedRun.primaryDiagnosis) return;
    try {
      const res = await safeRetryMutation.mutateAsync({
        runId: selectedRun.numericRunId,
        stepNumber: selectedRun.primaryDiagnosis.retryStepNumber ?? 1,
        reason,
        confirmConsequential,
      });
      if (res.ok) {
        toast.success(res.message);
        setSafeRecoveryOpen(false);
      } else {
        toast.warning(res.message);
      }
      await refetchSnapshot();
    } catch (err: any) {
      toast.error(err?.message || "Safe recovery retry failed.");
    }
  };

  // Full-Screen Read-Only Historical Execution Replay (Section 19)
  if (replayExecution) {
    return (
      <HistoricalExecutionReplayView
        execution={replayExecution}
        onReturnToDiagnostics={() => setReplayExecution(null)}
        onInspectOperationIndex={(idx) => {
          const op = replayExecution.operations[idx];
          if (op) setInspectedOp(op);
        }}
      />
    );
  }

  const pageStart = snapshot && snapshot.totalMatching > 0 ? (snapshot.page - 1) * snapshot.pageSize + 1 : 0;
  const pageEnd = snapshot ? Math.min(snapshot.totalMatching, snapshot.page * snapshot.pageSize) : 0;

  return (
    <div className="adx-stage" data-activity-diagnostics-page="true">
      {/* Shared Twilight Factory Control Room Backdrop */}
      <div className="af-backdrop" aria-hidden="true" />
      <div className="af-backdrop-veil" aria-hidden="true" />

      <div className="af-bay-shell flex-1 flex flex-col">
        {/* ═══ 1. HEADER (~100px — matches approved reference!) ═══ */}
        <header className="awp-header">
          <div className="af-title-block">
            <h1 className="awp-title-heading">Activity &amp; Diagnostics</h1>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Mechanical Live runs | Simulations Switcher (Section 7) */}
            <div
              className="adx-mode-switch"
              role="group"
              aria-label="Execution record type"
              data-diagnostics-mode-switch="true"
            >
              <button
                type="button"
                onClick={() => {
                  setMode("live");
                  setPage(1);
                  setSelectedRunId(null);
                }}
                aria-pressed={mode === "live"}
                data-mode-btn="live"
                className={`adx-mode-btn ${mode === "live" ? "is-active" : ""}`}
              >
                Live runs
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("simulations");
                  setPage(1);
                  setSelectedRunId(null);
                }}
                aria-pressed={mode === "simulations"}
                data-mode-btn="simulations"
                className={`adx-mode-btn ${mode === "simulations" ? "is-active" : ""}`}
              >
                Simulations
              </button>
            </div>

            {/* Company Timezone Date Range Selector (Section 6) */}
            <select
              aria-label="Date range"
              value={dateRange}
              onChange={(e) => {
                setDateRange(e.target.value as DiagnosticsDateRange);
                setPage(1);
              }}
              data-diagnostics-date-range="true"
              className="adx-date-select"
            >
              <option value="today">Today</option>
              <option value="yesterday">Yesterday</option>
              <option value="last_7_days">Last 7 days</option>
              <option value="last_30_days">Last 30 days</option>
              <option value="this_month">This month</option>
              <option value="prev_month">Previous month</option>
              <option value="custom">Custom date range</option>
            </select>

            {dateRange === "custom" && (
              <div className="flex items-center gap-1.5 text-xs">
                <input
                  type="date"
                  value={customFrom}
                  onChange={(e) => setCustomFrom(e.target.value)}
                  aria-label="Start date"
                  className="adx-date-select py-1.5 px-2 text-xs"
                />
                <span className="text-[#c5a059]">to</span>
                <input
                  type="date"
                  value={customTo}
                  onChange={(e) => setCustomTo(e.target.value)}
                  aria-label="End date"
                  className="adx-date-select py-1.5 px-2 text-xs"
                />
              </div>
            )}
          </div>
        </header>

        {/* ═══ 2. SHARED AUTOMATION FACTORY NAVIGATION RAIL (~65px) ═══ */}
        <nav className="af-nav-rail" aria-label="Automation Factory sections">
          {NAV_TABS.map((tab, idx) => {
            const isActive = tab.id === "activity";
            return (
              <React.Fragment key={tab.id}>
                <button
                  type="button"
                  onClick={() => {
                    if (isActive) return;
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

        {/* ═══ 3. OPERATIONAL FILTER INSTRUMENT BAR (Section 8 — Jeweled Pilots + Find a run) ═══ */}
        <div className="adx-filter-bar" data-diagnostics-filter-bar="true">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setPrimaryFilter("all");
                setDetailedStatus("all");
                setPage(1);
              }}
              aria-pressed={primaryFilter === "all"}
              data-filter-pill="all"
              className={`adx-filter-pill ${primaryFilter === "all" ? "is-active" : ""}`}
            >
              <PilotForColor color="blue" size={18} />
              <span>All</span>
              <span className="font-mono tabular-nums" data-filter-count="all">
                {counts.all}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setPrimaryFilter("completed");
                setDetailedStatus("all");
                setPage(1);
              }}
              aria-pressed={primaryFilter === "completed"}
              data-filter-pill="completed"
              className={`adx-filter-pill ${primaryFilter === "completed" ? "is-active" : ""}`}
            >
              <PilotForColor color="green" size={18} />
              <span>Completed</span>
              <span className="font-mono tabular-nums" data-filter-count="completed">
                {counts.completed}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setPrimaryFilter("needs_attention");
                setDetailedStatus("all");
                setPage(1);
              }}
              aria-pressed={primaryFilter === "needs_attention"}
              data-filter-pill="needs_attention"
              className={`adx-filter-pill ${primaryFilter === "needs_attention" ? "is-active" : ""}`}
            >
              <PilotForColor color="amber" size={18} />
              <span>Needs attention</span>
              <span className="font-mono tabular-nums" data-filter-count="needs_attention">
                {counts.needsAttention}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setPrimaryFilter("waiting");
                setDetailedStatus("all");
                setPage(1);
              }}
              aria-pressed={primaryFilter === "waiting"}
              data-filter-pill="waiting"
              className={`adx-filter-pill ${primaryFilter === "waiting" ? "is-active" : ""}`}
            >
              <PilotForColor color="white" size={18} />
              <span>Waiting</span>
              <span className="font-mono tabular-nums" data-filter-count="waiting">
                {counts.waiting}
              </span>
            </button>

            <span className="w-px h-5 bg-[#c5a059]/35 hidden md:inline-block" aria-hidden="true" />

            <select
              aria-label="Detailed execution status filter"
              value={detailedStatus}
              onChange={(e) => {
                setDetailedStatus(e.target.value as DiagnosticsDetailedStatus);
                setPage(1);
              }}
              className="adx-date-select py-1.5 px-2.5 text-xs"
            >
              <option value="all">All statuses</option>
              <option value="running">Running</option>
              <option value="scheduled">Scheduled</option>
              <option value="waiting">Waiting</option>
              <option value="failed">Failed</option>
              <option value="blocked">Blocked</option>
              <option value="cancelled">Cancelled</option>
              <option value="approval_required">Approval required</option>
              <option value="partially_completed">Partially completed</option>
              <option value="retrying">Retrying</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2 flex-1 justify-end">
            {initialAutomationIdFilter && onClearAutomationFilter && (
              <button
                type="button"
                onClick={onClearAutomationFilter}
                className="awp-rail-btn text-xs py-1 px-2.5"
              >
                <X className="w-3.5 h-3.5 text-[#ebd094]" />
                <span>Clear automation filter</span>
              </button>
            )}

            <div className="adx-search-box">
              <Search className="w-4 h-4 text-[#ebd094] shrink-0" aria-hidden="true" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Find a run"
                aria-label="Find a run"
                data-diagnostics-search="true"
                className="bg-transparent border-0 text-xs text-[#f6f0e2] placeholder:text-[#8ea5c4] outline-none w-full"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="text-[#9cb3d0] hover:text-white cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => void refetchSnapshot()}
              className="awp-rail-btn px-2.5 py-1.5"
              title="Refresh execution records"
              aria-label="Refresh execution records"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#ebd094] ${isLoading ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        {/* Optional Early Warning Banner (Section 22 — ONLY for genuine operational problems) */}
        {snapshot && snapshot.earlyWarnings.length > 0 && (
          <div
            className="px-6 py-2 bg-[#231509]/90 border-b border-[#e5a835]/55 flex flex-wrap items-center justify-between gap-2 text-xs text-[#fde7b2]"
            data-diagnostics-early-warnings="true"
          >
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle className="w-4 h-4 text-[#f5b942] shrink-0" />
              <strong className="shrink-0">{snapshot.earlyWarnings[0].title}:</strong>
              <span className="truncate text-[#ebd9b0]">{snapshot.earlyWarnings[0].detail}</span>
            </div>
            <button
              type="button"
              onClick={() => onNavigateHref(snapshot.earlyWarnings[0].correctiveHref)}
              className="af-brass-btn py-1 px-3 text-[11px]"
            >
              {snapshot.earlyWarnings[0].correctiveLabel}
            </button>
          </div>
        )}

        {/* ═══ 4. MAIN CONTROL ROOM (41% RUN HISTORY BOARD | 59% EXECUTION REPORT PRINTER) ═══ */}
        <div className="adx-control-room">
          {/* ── LEFT PANEL: RUN HISTORY SELECTION BOARD (Section 9) ── */}
          <section
            className={`adx-history-board ${mobileDetailOpen ? "hidden lg:flex" : "flex"}`}
            aria-label="Run history selection board"
            data-run-history-board="true"
          >
            <CornerRivets />

            <div className="adx-board-header">
              <Settings className="w-5 h-5 text-[#e6c478]" aria-hidden="true" />
              <h2 className="adx-board-title">Run history</h2>
              <Settings className="w-5 h-5 text-[#e6c478]" aria-hidden="true" />
            </div>

            {isLoading ? (
              <div className="py-16 flex flex-col items-center justify-center gap-2 text-xs text-[#b5c7df]">
                <Loader2 className="w-6 h-6 animate-spin text-[#ebd094]" />
                <span>Loading {mode === "simulations" ? "isolated simulation logs" : "live execution history"}...</span>
              </div>
            ) : executions.length === 0 ? (
              <div className="py-12 px-4 text-center space-y-2 text-xs text-[#b8cae0]">
                <div className="font-serif text-base font-semibold text-[#f3e6c8]">
                  No {mode === "simulations" ? "simulation logs" : "live runs"} match these filters
                </div>
                <p>
                  {mode === "simulations"
                    ? "Run an automation in Interactive Test Mode from the Assembly Workshop to review isolated simulations here."
                    : "Try broadening the date range or clearing your search filter."}
                </p>
              </div>
            ) : (
              <div className="adx-history-list-shell">
                {/* CRM-Wide Shared WaypointPositionIndicator tracking Selected Run Row! */}
                <WaypointPositionIndicator
                  railRef={historyRailRef}
                  y={historyTracker.y}
                  visible={historyTracker.visible}
                  instant={historyTracker.instant}
                  size="standard"
                  trackingMode="selected_row"
                  railVariant="brass-rod"
                  showCarriage={true}
                  activeTargetId={selectedRun?.id || null}
                  offsetX={-2}
                  data-testid="run-history-position-indicator"
                />

                <div ref={historyListRef} className="adx-history-rows" role="listbox" aria-label="Automation executions">
                  {executions.map((run) => {
                    const isSelected = selectedRun?.id === run.id;
                    const pillTone =
                      run.status === "blocked"
                        ? "is-blocked"
                        : run.status === "failed"
                          ? "is-failed"
                          : run.status === "waiting" || run.status === "scheduled" || run.status === "running"
                            ? "is-waiting"
                            : run.status === "cancelled"
                              ? "is-cancelled"
                              : "is-completed";

                    return (
                      <button
                        key={run.id}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        data-run-row-id={run.id}
                        data-run-status={run.status}
                        onClick={() => handleSelectRun(run)}
                        className={`adx-history-row ${isSelected ? "is-selected" : ""}`}
                      >
                        <PilotForColor color={run.pilotColor} size={18} />
                        <span className="font-mono text-xs font-bold text-[#e6d7b4] tabular-nums">
                          {run.timeShortLabel}
                        </span>
                        <div className="min-w-0">
                          <div className="font-semibold text-sm text-[#f7f2e6] truncate">
                            {run.automationName}
                          </div>
                          <div className="text-[11px] text-[#9eb4d1] truncate">
                            {run.displayNumber} · {run.contactName}
                          </div>
                        </div>
                        <span className={`adx-status-pill ${pillTone}`}>{run.statusLabel}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Board Pagination Footer ("1–6 of 48 | Previous | Next ▶") */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#c8a258]/35 text-xs text-[#c5d4e8]">
              <span className="tabular-nums font-medium">
                {snapshot && snapshot.totalMatching > 0
                  ? `${pageStart}–${pageEnd} of ${snapshot.totalMatching}`
                  : "0 runs"}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!snapshot || snapshot.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="awp-rail-btn px-3 py-1.5 text-xs"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Previous</span>
                </button>
                <button
                  type="button"
                  disabled={!snapshot || snapshot.page >= snapshot.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="af-navy-btn px-3.5 py-1.5 text-xs border-[#d4b064]"
                >
                  <span>Next</span>
                  <ChevronRight className="w-3.5 h-3.5 text-[#ebd094]" />
                </button>
              </div>
            </div>
          </section>

          {/* ── RIGHT PANEL: 4K MECHANICAL EXECUTION REPORT PRINTER (Sections 13–17) ── */}
          <section
            className={`adx-printer-stage ${!mobileDetailOpen ? "hidden lg:flex" : "flex"}`}
            aria-label="Mechanical execution report printer"
            data-execution-report-printer="true"
          >
            {/* Mobile Back-to-History Control (Section 26) */}
            <div className="w-full flex lg:hidden mb-2">
              <button
                type="button"
                onClick={() => setMobileDetailOpen(false)}
                className="af-navy-btn px-3 py-1.5 text-xs"
              >
                <ArrowLeft className="w-3.5 h-3.5 text-[#ebd094]" />
                <span>Back to Run history</span>
              </button>
            </div>

            {/* 4K Antique Brushed-Brass Printer Roller + Gooseneck Banker Inspection Lamp */}
            <div className="adx-roller-header" aria-hidden="true">
              <img
                src="/images/automations/diagnostics/printer-roller-lamp.png"
                alt=""
                className="adx-roller-img"
                draggable={false}
              />
            </div>

            {/* Perforated Continuous Tractor-Feed Warm Ivory Report Paper */}
            <article
              className={`adx-report-paper-shell ${paperFeeding ? "is-feeding" : ""} ${
                paperTearing ? "is-tearing" : ""
              }`}
              data-execution-receipt="true"
            >
              <div className="adx-lamp-glow-wash" aria-hidden="true" />
              <div className="adx-paper-right-sprocket" aria-hidden="true" />

              {!selectedRun ? (
                <div className="py-16 text-center space-y-2 text-[#44536e]">
                  <div className="font-serif text-xl font-bold text-[#111c32]">
                    Select a run to inspect its execution report
                  </div>
                  <p className="text-xs">
                    Every recorded step, decision outcome, communication record, and recovery check
                    will feed cleanly onto this report.
                  </p>
                </div>
              ) : (
                <div className="relative z-10 space-y-4">
                  {/* Receipt Header: Serif Title + Run Metadata + Tilted LIVE RUN / SIMULATION Stamp */}
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#cbb58a] pb-3">
                    <div className="min-w-0">
                      <h2
                        className="font-serif text-2xl sm:text-[1.75rem] font-extrabold text-[#0f182c] leading-tight"
                        data-receipt-automation-name="true"
                      >
                        {selectedRun.automationName}
                      </h2>
                      <div className="text-xs text-[#3f4f6b] font-medium mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span data-receipt-run-number="true">Run {selectedRun.displayNumber}</span>
                        <span>·</span>
                        <span>{selectedRun.startedReadableLabel}</span>
                        <span>·</span>
                        <span>{selectedRun.contactName}</span>
                        <span>·</span>
                        <span>{selectedRun.workflowVersionLabel}</span>
                      </div>
                    </div>

                    <span
                      className={`adx-stamp-box ${
                        selectedRun.recordKind === "simulation" ? "is-simulation" : ""
                      }`}
                      data-receipt-stamp={selectedRun.stampLabel}
                    >
                      {selectedRun.stampLabel}
                    </span>
                  </div>

                  {/* Multi-Issue Navigation Bar when > 1 issue exists on this execution (Section 15) */}
                  {selectedRun.issueStepIndices.length > 1 && (
                    <div
                      className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-[#f5e3be] border border-[#c99b44] px-3 py-1.5 text-xs text-[#4a3008]"
                      data-multi-issue-nav="true"
                    >
                      <span className="font-bold">
                        Issue {issueCursor + 1} of {selectedRun.issueStepIndices.length} located on this report
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleStepIssue(-1)}
                          className="px-2 py-0.5 rounded bg-white border border-[#c5a059] font-bold hover:bg-[#fcf7ea] cursor-pointer"
                        >
                          Previous issue
                        </button>
                        <button
                          type="button"
                          onClick={() => handleStepIssue(1)}
                          className="px-2 py-0.5 rounded bg-white border border-[#c5a059] font-bold hover:bg-[#fcf7ea] cursor-pointer"
                        >
                          Next issue
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Chronological Operation Log + Shared Left-Margin WaypointPositionIndicator */}
                  <div className="adx-op-list-wrap">
                    <WaypointPositionIndicator
                      railRef={opRailRef}
                      y={receiptTracker.y}
                      visible={receiptTracker.visible}
                      instant={receiptTracker.instant}
                      size="standard"
                      trackingMode="inspection_point"
                      railVariant="receipt-margin"
                      showCarriage={true}
                      activeTargetId={selectedOpId}
                      offsetX={-2}
                      data-testid="receipt-position-indicator"
                    />

                    <div ref={opListRef} className="adx-op-rows" data-receipt-operations="true">
                      {selectedRun.operations.map((op) => {
                        const isHighlighted = selectedOpId === op.id;
                        return (
                          <button
                            key={op.id}
                            type="button"
                            data-op-row-id={op.id}
                            data-op-status={op.status}
                            data-op-has-issue={op.hasIssue ? "true" : "false"}
                            onClick={() => {
                              setSelectedOpId(op.id);
                              setInspectedOp(op);
                            }}
                            className={`adx-op-row ${isHighlighted ? "is-highlighted" : ""} ${
                              op.status === "not_started" ? "is-not-started" : ""
                            }`}
                            title="Click to inspect recorded evidence for this operation"
                          >
                            <span className="font-mono text-xs font-bold text-[#3f4e69] tabular-nums">
                              {op.timeLabel}
                            </span>
                            <span className="truncate">{op.operationName}</span>
                            <span className="inline-flex items-center gap-1.5 text-xs font-bold whitespace-nowrap">
                              <OperationOutcomeIcon op={op} />
                              <span>{op.outcomeLabel}</span>
                              <Eye className="w-3.5 h-3.5 text-[#5b6d8c] opacity-60 ml-1" aria-hidden="true" />
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Diagnosed Problem & Corrective Action Callout (Section 15 & 17 — matches reference!) */}
                  {selectedRun.primaryDiagnosis ? (
                    <div
                      className="border-t border-[#cbb58a] pt-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      data-receipt-diagnosis-callout="true"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <h3 className="font-serif text-xl font-extrabold text-[#10192d] leading-tight">
                          {selectedRun.primaryDiagnosis.title}
                        </h3>
                        <p className="text-xs text-[#31405c] leading-snug">
                          {selectedRun.primaryDiagnosis.explanation}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {selectedRun.recordKind === "live" && snapshot?.canEdit && (
                          <button
                            type="button"
                            onClick={() => setSafeRecoveryOpen(true)}
                            className="awp-ivory-cancel-btn px-3 py-2 text-xs font-bold inline-flex items-center gap-1"
                            data-retry-failed-step-btn="true"
                          >
                            <ShieldCheck className="w-3.5 h-3.5 text-[#173663]" />
                            <span>Retry failed step</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            if (
                              selectedRun.primaryDiagnosis!.correctiveHref.includes("/edit") &&
                              selectedRun.automationId
                            ) {
                              onOpenWorkflow(
                                selectedRun.automationId,
                                selectedRun.primaryDiagnosis!.correctiveStationId
                              );
                            } else {
                              onNavigateHref(selectedRun.primaryDiagnosis!.correctiveHref);
                            }
                          }}
                          className="af-navy-btn px-4 py-2 text-xs font-bold"
                          data-corrective-action-btn="true"
                        >
                          <Wrench className="w-3.5 h-3.5 text-[#ebd094]" />
                          <span>{selectedRun.primaryDiagnosis.correctiveLabel}</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="border-t border-[#cbb58a] pt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#223552]">
                      <div className="flex items-center gap-2 font-semibold">
                        <CheckCircle2 className="w-4 h-4 text-[#1c7a3d]" />
                        <span>
                          {selectedRun.status === "waiting" || selectedRun.status === "scheduled"
                            ? `Waiting normally on scheduled delay (${selectedRun.durationLabel}). Click any row to inspect schedule details.`
                            : `Execution completed cleanly (${selectedRun.operations.length} operations recorded). Click any operation above to inspect evidence.`}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Recovery Audit Trail if any recovery was authorized */}
                  {selectedRun.recoveryAuditLog.length > 0 && (
                    <div className="rounded bg-[#f0e5cc] border border-[#c8b286] px-3 py-2 text-[11px] text-[#283854]">
                      <strong className="text-[#101c34]">Recovery history:</strong>{" "}
                      {selectedRun.recoveryAuditLog[0].actorName} ({selectedRun.recoveryAuditLog[0].status}) —{" "}
                      {selectedRun.recoveryAuditLog[0].outcome}
                    </div>
                  )}
                </div>
              )}
            </article>
          </section>
        </div>

        {/* ═══ 5. PERMANENT LOWER OPERATIONAL ACTION LEDGE (~75px — Section 24) ═══ */}
        <footer className="adx-action-ledge" data-diagnostics-action-ledge="true">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={!selectedRun || !selectedRun.automationId}
              onClick={() => {
                if (!selectedRun) return;
                onOpenWorkflow(
                  selectedRun.automationId,
                  selectedRun.primaryDiagnosis?.correctiveStationId || null
                );
              }}
              className="af-brass-btn px-5 py-2.5 text-sm"
              data-open-workflow-btn="true"
            >
              <CornerRivets small />
              <span>Open workflow</span>
            </button>

            <button
              type="button"
              disabled={!selectedRun || selectedRun.replayAvailability === "unavailable"}
              onClick={() => {
                if (selectedRun) setReplayExecution(selectedRun);
              }}
              className="af-navy-btn px-4 py-2 text-xs sm:text-sm"
              data-replay-execution-btn="true"
            >
              <History className="w-4 h-4 text-[#ebd094]" />
              <span>Replay execution</span>
            </button>

            <button
              type="button"
              disabled={!selectedRun}
              onClick={() => {
                setCroftyOpen(true);
                if (selectedRun) {
                  void handleAskCrofty("Why did this happen?");
                }
              }}
              className="af-navy-btn px-4 py-2 text-xs sm:text-sm"
              data-ask-crofty-diagnostics-btn="true"
            >
              <Compass className="w-4 h-4 text-[#ebd094]" />
              <span>Ask Crofty</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={!selectedRun}
              onClick={() => void handleDownloadPdfReport()}
              className="af-navy-btn px-4 py-2 text-xs sm:text-sm"
              data-download-run-report-btn="true"
            >
              <Download className="w-4 h-4 text-[#ebd094]" />
              <span>Download run report</span>
            </button>

            <button
              type="button"
              onClick={() => setConnectionHealthOpen(true)}
              className="af-navy-btn px-4 py-2 text-xs sm:text-sm"
              data-view-connection-health-btn="true"
            >
              <Activity className="w-4 h-4 text-[#ebd094]" />
              <span>View connection health</span>
            </button>
          </div>
        </footer>
      </div>

      {/* ═══ WAYPOINT DOCUMENT HOLDER DIAGNOSTICS MODALS ═══ */}
      <OperationEvidenceModal
        open={Boolean(inspectedOp)}
        onOpenChange={(o) => {
          if (!o) setInspectedOp(null);
        }}
        execution={selectedRun}
        operation={inspectedOp}
        onNavigateHref={onNavigateHref}
        onOpenWorkflowStation={(autoId, stId) => onOpenWorkflow(autoId, stId)}
      />

      <ConnectionHealthModal
        open={connectionHealthOpen}
        onOpenChange={setConnectionHealthOpen}
        items={connHealthData?.items || []}
        verifiedAtIso={connHealthData?.verifiedAtIso}
        isLoading={isLoadingHealth}
        onRefresh={() => void refetchHealth()}
        onNavigateHref={onNavigateHref}
      />

      <AskCroftyDiagnosticsModal
        open={croftyOpen}
        onOpenChange={setCroftyOpen}
        execution={selectedRun}
        answer={croftyAnswer}
        isAsking={askCroftyMutation.isPending}
        onAskQuestion={(q) => void handleAskCrofty(q)}
      />

      <SafeRecoveryConfirmModal
        open={safeRecoveryOpen}
        onOpenChange={setSafeRecoveryOpen}
        execution={selectedRun}
        isRetrying={safeRetryMutation.isPending}
        onConfirmRetry={(reason, confirmConsequential) =>
          void handleConfirmSafeRetry(reason, confirmConsequential)
        }
      />
    </div>
  );
}
