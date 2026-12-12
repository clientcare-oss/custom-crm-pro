/**
 * client/src/components/automations/workshop/WorkshopExplainAndModals.tsx
 *
 * Phase 2 Interactive Waypoint Document Holder Windows:
 *  1. Crofty — Explain My Automation (5 levels: Quick Summary, Step by Step,
 *     Decision Paths, What Could Go Wrong?, What Will This Send?) — deterministic
 *     zero-credit baseline respecting AI & Data Privacy Routing Room.
 *  2. Review & Activate Modal — complete pre-flight safety review & draft vs. live note.
 *  3. Safe Test Automation Panel — triggered by the physical brass Test Lever;
 *     strictly dry-run only (0 emails sent, 0 tasks created, 0 records modified)
 *     and prepares the Phase 3 Traveling Test Package integration handoff.
 *  4. Unsaved Changes Navigation Protection Dialog.
 */

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Compass,
  GitBranch,
  ListOrdered,
  Loader2,
  Mail,
  Play,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { WaypointWindow } from "@/components/ui/WaypointWindow";
import {
  explainWorkshopGraphDeterministic,
  findStationById,
  flattenAllStations,
  type WorkshopEditorViewMode,
  type WorkshopEnvironmentContext,
  type WorkshopValidationIssue,
  type WorkshopWorkflowGraph,
} from "@shared/automationWorkshopGraph";

// ─── 1. Crofty — Explain My Automation Modal (Section 19) ───────────────────

type ExplainTab = "summary" | "steps" | "decisions" | "risks" | "comms";

export function CroftyExplainAutomationModal({
  open,
  onOpenChange,
  graph,
  issues,
  environment,
  selectedStationId,
  editorView = "conveyor",
  onJumpToStation,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  graph: WorkshopWorkflowGraph;
  issues: WorkshopValidationIssue[];
  environment: WorkshopEnvironmentContext;
  selectedStationId?: string;
  editorView?: WorkshopEditorViewMode;
  onJumpToStation: (stationId: string) => void;
}) {
  const [activeTab, setActiveTab] = useState<ExplainTab>("summary");

  // Deterministic zero-AI-credit explanation memoized against the live graph
  const explanation = useMemo(
    () => explainWorkshopGraphDeterministic(graph, issues, environment),
    [graph, issues, environment]
  );

  const selectedStation = useMemo(
    () => (selectedStationId ? findStationById(graph, selectedStationId) : null) || graph.trigger,
    [graph, selectedStationId]
  );

  const selectedStepInfo = useMemo(
    () => explanation.stepByStep.find((s) => s.stationId === selectedStation.id),
    [explanation.stepByStep, selectedStation.id]
  );

  const suggestedNextStepText = useMemo(() => {
    if (!graph.trigger.config.triggerEvent) {
      return "Choose a starting trigger first so this automation knows when to launch.";
    }
    if (selectedStation.kind === "decision") {
      const emptyBranches = (selectedStation.config.branches || []).filter(
        (b) => b.stations.length === 0
      );
      if (emptyBranches.length > 0) {
        return `Add a follow-up step to the ${emptyBranches.map((b) => b.label).join(" and ")} path${emptyBranches.length > 1 ? "s" : ""} so every outcome is handled cleanly.`;
      }
      return "All branches on this decision have steps. Consider adding a Wait + second check or an Approval gate before sensitive family messages.";
    }
    if (selectedStation.kind === "action" && selectedStation.config.actionSubtype === "send_email") {
      return "Consider inserting a Wait (e.g., 4 hours or 2 days) followed by a Decision or follow-up call task if the parent hasn't responded.";
    }
    if (selectedStation.kind === "wait") {
      return "Add a Decision check after this Wait to verify whether the condition changed before sending another reminder.";
    }
    if (issues.length > 0) {
      return `Resolve "${issues[0].title}" first so this workflow passes pre-flight validation.`;
    }
    return "Run a safe dry-run using the brass Test automation lever before activating this workflow.";
  }, [graph.trigger.config.triggerEvent, selectedStation, issues]);

  const tabs: Array<{ id: ExplainTab; label: string; count?: number; Icon: React.FC<{ className?: string }> }> = [
    { id: "summary", label: "Quick summary", Icon: Compass },
    { id: "steps", label: "Step by step", count: explanation.stepByStep.length, Icon: ListOrdered },
    { id: "decisions", label: "Decision paths", count: explanation.decisionPaths.length, Icon: GitBranch },
    { id: "risks", label: "What could go wrong?", count: explanation.whatCouldGoWrong.length, Icon: ShieldAlert },
    { id: "comms", label: "What will this send?", count: explanation.whatWillThisSend.length, Icon: Mail },
  ];

  const handleSelectItem = (stationId: string) => {
    onOpenChange(false);
    onJumpToStation(stationId);
  };

  return (
    <WaypointWindow
      open={open}
      onOpenChange={onOpenChange}
      variant="large"
      title="Crofty — Explain My Automation"
      description="Plain-language translation derived strictly from your actual configured stations."
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3 w-full">
          <span className="text-xs text-[#c7d3e3]">
            Mode: Deterministic engine (0 AI credits used) · Privacy Policy:{" "}
            <strong className="text-[#f0d89d]">{environment.aiMode.replace(/_/g, " ")}</strong>
          </span>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="af-brass-btn text-xs px-4 py-2"
          >
            Done
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Contextual Selected Station & View Helper Bar (Section 17 — works in Conveyor & Grid Views) */}
        <div className="rounded-lg bg-[#efe4cc] border border-[#c5a059] p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-bold text-[#101c34] flex items-center gap-1.5">
              <Compass className="w-4 h-4 text-[#8c641e]" />
              <span>
                Selected in {editorView === "grid" ? "Grid View" : "Conveyor View"}:{" "}
                <span className="text-[#1b3a6b]">
                  {selectedStation.kind === "decision"
                    ? selectedStation.config.question || selectedStation.name
                    : selectedStation.name}
                </span>
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setActiveTab("steps")}
                className="px-2 py-0.5 rounded bg-[#fdfbf6] border border-[#cbb78e] text-[11px] font-semibold text-[#182945] hover:bg-[#f7f0df] cursor-pointer"
              >
                Explain selected {selectedStation.kind === "decision" ? "decision" : "step"}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("decisions")}
                className="px-2 py-0.5 rounded bg-[#fdfbf6] border border-[#cbb78e] text-[11px] font-semibold text-[#182945] hover:bg-[#f7f0df] cursor-pointer"
              >
                Summarize branches
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("risks")}
                className="px-2 py-0.5 rounded bg-[#fdfbf6] border border-[#cbb78e] text-[11px] font-semibold text-[#182945] hover:bg-[#f7f0df] cursor-pointer"
              >
                Find potential problems ({explanation.whatCouldGoWrong.length})
              </button>
            </div>
          </div>
          <p className="text-xs text-[#2b3b56] leading-relaxed">
            <strong>What this step does:</strong>{" "}
            {selectedStepInfo?.detail || "Configured station in this workflow."}
            {" · "}
            <strong>Suggested next step:</strong> {suggestedNextStepText}
          </p>
        </div>

        {/* 5-Level Tab Selector */}
        <div className="flex flex-wrap gap-1.5 border-b border-[#d4c29c] pb-2.5">
          {tabs.map(({ id, label, count, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer transition-colors ${
                  active
                    ? "bg-[#122b4f] text-[#fdf7e7] border border-[#c5a059]"
                    : "bg-[#ede2ca] text-[#1a2844] border border-[#cbb78e] hover:bg-[#f7f0df]"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
                {count !== undefined && (
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-black/15">
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {activeTab === "summary" && (
          <div className="space-y-3">
            <div className="rounded-lg bg-[#fdfbf6] border border-[#c5a059] p-4 shadow-sm">
              <div className="flex items-start gap-3">
                <Sparkles className="w-5 h-5 text-[#9c7224] shrink-0 mt-0.5" />
                <p className="text-[0.95rem] leading-relaxed text-[#101a30] font-medium">
                  &ldquo;{explanation.quickSummary}&rdquo;
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
              <div className="rounded-md bg-[#f1e6ce] border border-[#cbb68d] p-3">
                <div className="text-[#56637a] font-bold uppercase text-[10px]">Stations</div>
                <div className="text-lg font-serif font-bold text-[#101a30]">
                  {explanation.stepByStep.length}
                </div>
              </div>
              <div className="rounded-md bg-[#f1e6ce] border border-[#cbb68d] p-3">
                <div className="text-[#56637a] font-bold uppercase text-[10px]">External Sends</div>
                <div className="text-lg font-serif font-bold text-[#101a30]">
                  {explanation.whatWillThisSend.length}
                </div>
              </div>
              <div className="rounded-md bg-[#f1e6ce] border border-[#cbb68d] p-3">
                <div className="text-[#56637a] font-bold uppercase text-[10px]">Issues Found</div>
                <div className="text-lg font-serif font-bold text-[#101a30]">
                  {explanation.whatCouldGoWrong.length}
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === "steps" && (
          <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1">
            {explanation.stepByStep.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectItem(item.stationId)}
                className="w-full text-left rounded-md bg-[#fdfbf6] hover:bg-[#fff9ea] border border-[#cbb68d] hover:border-[#1c4378] p-3 cursor-pointer transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-xs text-[#101a30]">{item.title}</span>
                  <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-[#e8dcc2] text-[#283652]">
                    {item.badge} · Inspect →
                  </span>
                </div>
                <p className="text-xs text-[#34425c] mt-1">{item.detail}</p>
              </button>
            ))}
          </div>
        )}

        {activeTab === "decisions" && (
          <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1">
            {explanation.decisionPaths.length === 0 ? (
              <p className="text-xs text-[#4a5770] italic py-4">
                This automation runs sequentially with no branching decision gates yet.
              </p>
            ) : (
              explanation.decisionPaths.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectItem(item.stationId)}
                  className="w-full text-left rounded-md bg-[#fdfbf6] hover:bg-[#fff9ea] border border-[#cbb68d] p-3 cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-xs text-[#101a30]">{item.title}</span>
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-[#143058] text-[#f5df9f]">
                      {item.badge}
                    </span>
                  </div>
                  <p className="text-xs text-[#34425c] mt-1">{item.detail}</p>
                </button>
              ))
            )}
          </div>
        )}

        {activeTab === "risks" && (
          <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1">
            {explanation.whatCouldGoWrong.length === 0 ? (
              <div className="rounded-md bg-[#ecf9f1] border border-[#3aa667] p-3.5 text-xs text-[#124528] flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>No missing configurations, broken connections, or structural loops detected.</span>
              </div>
            ) : (
              explanation.whatCouldGoWrong.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectItem(item.stationId)}
                  className="w-full text-left rounded-md bg-[#fff8e6] hover:bg-[#fff2cf] border border-[#d6a33a] p-3 cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-xs text-[#4a2e04]">{item.title}</span>
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-[#d97706] text-white">
                      {item.badge} · Fix →
                    </span>
                  </div>
                  <p className="text-xs text-[#593c0e] mt-1">{item.detail}</p>
                </button>
              ))
            )}
          </div>
        )}

        {activeTab === "comms" && (
          <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1">
            {explanation.whatWillThisSend.length === 0 ? (
              <div className="rounded-md bg-[#f1e6ce] border border-[#cbb68d] p-3.5 text-xs text-[#283652]">
                This automation only performs internal CRM tasks or logic — it does not send external emails, SMS, or parent portal notifications.
              </div>
            ) : (
              explanation.whatWillThisSend.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectItem(item.stationId)}
                  className="w-full text-left rounded-md bg-[#fdfbf6] hover:bg-[#fff9ea] border border-[#cbb68d] p-3 cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-xs text-[#101a30]">{item.title}</span>
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-[#143058] text-[#f5df9f]">
                      {item.badge}
                    </span>
                  </div>
                  <p className="text-xs text-[#34425c] mt-1">{item.detail}</p>
                </button>
              ))
            )}
          </div>
        )}
      </div>
    </WaypointWindow>
  );
}

// ─── 2. Review & Activate Modal (Section 23) ─────────────────────────────────

export function ReviewAndActivateModal({
  open,
  onOpenChange,
  graph,
  issues,
  environment,
  isPublished,
  hasUnpublishedDraft,
  isPublishing,
  onConfirmActivate,
  onJumpToStation,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  graph: WorkshopWorkflowGraph;
  issues: WorkshopValidationIssue[];
  environment: WorkshopEnvironmentContext;
  isPublished: boolean;
  hasUnpublishedDraft: boolean;
  isPublishing: boolean;
  onConfirmActivate: () => void;
  onJumpToStation: (stationId: string) => void;
}) {
  const explanation = useMemo(
    () => explainWorkshopGraphDeterministic(graph, issues, environment),
    [graph, issues, environment]
  );
  const allStations = useMemo(() => flattenAllStations(graph), [graph]);
  const approvals = allStations.filter((s) => s.station.kind === "approval");
  const croftySteps = allStations.filter((s) => s.station.kind === "crofty");
  const blockingErrors = issues.filter((i) => i.severity === "error");
  const warnings = issues.filter((i) => i.severity === "warning");

  return (
    <WaypointWindow
      open={open}
      onOpenChange={onOpenChange}
      variant="large"
      title="Review & Activate Automation"
      description={
        isPublished && hasUnpublishedDraft
          ? "Publishing promotes your saved draft edits to replace the currently running version."
          : "Confirm all stations, communications, and safeguards before activating."
      }
      footer={
        <div className="flex items-center justify-between w-full gap-3">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="af-navy-btn text-xs px-4 py-2"
          >
            Back to workshop
          </button>
          <button
            type="button"
            disabled={blockingErrors.length > 0 || !environment.canEdit || isPublishing}
            onClick={onConfirmActivate}
            className="af-brass-btn text-xs px-5 py-2"
          >
            {isPublishing ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Activating...</span>
              </>
            ) : (
              <>
                <ShieldCheck className="w-4 h-4" />
                <span>{isPublished ? "Publish revised version" : "Activate automation"}</span>
              </>
            )}
          </button>
        </div>
      }
    >
      <div className="space-y-3.5 text-xs text-[#101a30]">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="rounded-md bg-[#fdfbf6] border border-[#cbb68d] p-3">
            <div className="text-[10px] font-bold uppercase text-[#56637a]">Workflow &amp; Trigger</div>
            <div className="font-serif font-bold text-sm mt-0.5">{graph.name}</div>
            <div className="text-[#34425c] mt-0.5">Starts on: {graph.trigger.name}</div>
          </div>
          <div className="rounded-md bg-[#fdfbf6] border border-[#cbb68d] p-3">
            <div className="text-[10px] font-bold uppercase text-[#56637a]">Scope Summary</div>
            <div className="mt-0.5">
              <strong>{allStations.length}</strong> total stations ·{" "}
              <strong>{explanation.decisionPaths.length}</strong> decision paths ·{" "}
              <strong>{explanation.whatWillThisSend.length}</strong> external sends ·{" "}
              <strong>{approvals.length}</strong> human approvals ·{" "}
              <strong>{croftySteps.length}</strong> Crofty steps
            </div>
          </div>
        </div>

        <div className="rounded-md bg-[#f1e6ce] border border-[#cbb68d] p-3">
          <div className="text-[10px] font-bold uppercase text-[#56637a] mb-1">
            Plain-Language Operations That Will Become Active
          </div>
          <p className="text-[#1a2844] leading-relaxed">{explanation.quickSummary}</p>
        </div>

        {blockingErrors.length > 0 && (
          <div className="rounded-md bg-[#fef2f2] border border-[#dc2626] p-3 space-y-1.5">
            <div className="font-bold text-[#991b1b] flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4" />
              <span>Activation blocked ({blockingErrors.length} required fix{blockingErrors.length === 1 ? "" : "es"})</span>
            </div>
            {blockingErrors.map((err) => (
              <div key={err.id} className="flex items-center justify-between gap-2 text-[#7f1d1d]">
                <span>• {err.title}: {err.message}</span>
                <button
                  type="button"
                  onClick={() => {
                    onOpenChange(false);
                    onJumpToStation(err.stationId);
                  }}
                  className="underline font-bold shrink-0 cursor-pointer"
                >
                  Inspect →
                </button>
              </div>
            ))}
          </div>
        )}

        {warnings.length > 0 && (
          <div className="rounded-md bg-[#fff8e6] border border-[#d69e2e] p-3 space-y-1">
            <div className="font-bold text-[#7c4b06]">
              Operational Warnings ({warnings.length}) — Line will display Needs Attention until resolved
            </div>
            {warnings.map((w) => (
              <div key={w.id} className="text-[#69420a]">
                • {w.title}: {w.message}
              </div>
            ))}
          </div>
        )}
      </div>
    </WaypointWindow>
  );
}

// ─── 3. Safe Test Automation Dry-Run Panel (Section 22 · Phase 3 Prep) ───────

export function SafeTestAutomationModal({
  open,
  onOpenChange,
  graph,
  savedAutomationId,
  contacts,
  isRunningDryRun,
  dryRunLogs,
  dryRunSteps,
  onRunSafeDryRun,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  graph: WorkshopWorkflowGraph;
  savedAutomationId?: number;
  contacts: Array<{ id: number; firstName?: string | null; lastName?: string | null }>;
  isRunningDryRun: boolean;
  dryRunLogs: string[];
  dryRunSteps: Array<{ stepNumber?: number; title?: string; status?: string; detail?: string }>;
  onRunSafeDryRun: (contactId: number) => void;
}) {
  const [selectedContactId, setSelectedContactId] = useState<number>(contacts[0]?.id || 3);

  return (
    <WaypointWindow
      open={open}
      onOpenChange={onOpenChange}
      variant="large"
      title="Test Automation — Safe Dry-Run Inspection"
      description="Pulling the test lever evaluates your workflow safely without sending emails, creating tasks, charging payments, or mutating client records."
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3 w-full">
          <span className="text-[11px] text-[#c7d3e3]">
            Safe Mode Active · Zero production actions · Phase 3 Traveling Test Package hook connected
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="af-navy-btn text-xs px-4 py-2"
            >
              Close
            </button>
            <button
              type="button"
              disabled={!savedAutomationId || isRunningDryRun}
              onClick={() => onRunSafeDryRun(selectedContactId)}
              className="af-brass-btn text-xs px-4 py-2"
            >
              {isRunningDryRun ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Simulating...</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" />
                  <span>Run safe dry-run</span>
                </>
              )}
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-3.5 text-xs text-[#101a30]">
        <div className="rounded-md bg-[#ecf6ff] border border-[#3b82c4] p-3 text-[#103054]">
          <strong>Safety Guarantee:</strong> Testing never activates a draft, never emails parents, never posts SMS, and never alters live student cases.
          {!savedAutomationId && (
            <span className="block mt-1 font-bold text-[#9a3412]">
              Save your draft first to run a server-evaluated dry-run against a synthetic contact.
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="font-bold text-[#22304b]">Sample family / contact for dry-run:</label>
          <select
            value={selectedContactId}
            onChange={(e) => setSelectedContactId(Number(e.target.value))}
            className="awp-ivory-select py-1.5 text-xs min-w-[220px]"
          >
            {contacts.length === 0 ? (
              <option value={3}>Default Synthetic Test Family (#3)</option>
            ) : (
              contacts.slice(0, 20).map((c) => (
                <option key={c.id} value={c.id}>
                  {`${c.firstName || ""} ${c.lastName || ""}`.trim() || `Contact #${c.id}`}
                </option>
              ))
            )}
          </select>
        </div>

        {dryRunSteps.length > 0 && (
          <div className="space-y-1.5">
            <div className="font-bold text-[#22304b]">Evaluated Step Outcomes (Dry-Run Only)</div>
            {dryRunSteps.map((st, idx) => (
              <div
                key={idx}
                className="rounded border border-[#cbb68d] bg-[#fdfbf6] px-3 py-2 flex items-center justify-between gap-2"
              >
                <span className="font-semibold">
                  Step {st.stepNumber ?? idx + 1}: {st.title || "Station"}
                </span>
                <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-[#143058] text-[#f5df9f]">
                  {st.status || "simulated"}
                </span>
              </div>
            ))}
          </div>
        )}

        {dryRunLogs.length > 0 && (
          <div className="rounded-md bg-[#0a1830] text-[#dce7f5] p-3 font-mono text-[11px] max-h-48 overflow-y-auto space-y-1">
            {dryRunLogs.map((line, i) => (
              <div key={i}>{line}</div>
            ))}
          </div>
        )}

        <div className="rounded-md bg-[#f1e6ce] border border-[#cbb68d] p-2.5 text-[11px] text-[#3a4861]">
          <strong>Phase 3 Integration Ready:</strong> This lever dispatches through the shared{" "}
          <code>onTestSimulationHook</code> contract (workflow graph + dry-run payload), ready for the upcoming animated Traveling Test Package and mechanical test stamp.
        </div>
      </div>
    </WaypointWindow>
  );
}

// ─── 4. Unsaved Changes Protection Modal ─────────────────────────────────────

export function UnsavedChangesGuardModal({
  open,
  onStay,
  onSaveAndLeave,
  onDiscardAndLeave,
  isSaving,
}: {
  open: boolean;
  onStay: () => void;
  onSaveAndLeave: () => void;
  onDiscardAndLeave: () => void;
  isSaving: boolean;
}) {
  return (
    <WaypointWindow
      open={open}
      onOpenChange={(o) => {
        if (!o) onStay();
      }}
      variant="confirm"
      title="Unsaved Workshop Changes"
      description="You have unsaved changes in this automation draft. Would you like to save your draft before leaving?"
      footer={
        <div className="flex flex-wrap items-center justify-end gap-2 w-full">
          <button type="button" onClick={onStay} className="af-navy-btn text-xs px-3.5 py-2">
            Stay in workshop
          </button>
          <button
            type="button"
            onClick={onDiscardAndLeave}
            className="px-3.5 py-2 rounded-md border border-rose-500/60 bg-rose-950/70 hover:bg-rose-900 text-rose-100 text-xs font-semibold cursor-pointer"
          >
            Discard changes
          </button>
          <button
            type="button"
            disabled={isSaving}
            onClick={onSaveAndLeave}
            className="af-brass-btn text-xs px-4 py-2"
          >
            {isSaving ? "Saving..." : "Save draft & leave"}
          </button>
        </div>
      }
    >
      <p className="text-xs text-[#2b3750] leading-relaxed">
        Saving your draft preserves your work safely without altering any currently active published version of this automation.
      </p>
    </WaypointWindow>
  );
}
