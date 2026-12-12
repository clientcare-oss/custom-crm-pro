/**
 * client/src/components/automations/workshop/testing/WorkshopTestModals.tsx
 *
 * Phase 3 Interactive Waypoint Document Holder (`WaypointWindow`) Dialogs:
 *  1. ScenarioSetupModal — Pick tailored workflow presets or configure custom synthetic data
 *     (never requires real client records), review version label, and Start test.
 *  2. OperationInspectorModal — Inspect simulated email (`SIMULATED MESSAGE — NOT SENT`),
 *     task, decision criteria, waiting period math, Crofty AI preview ($0 cost), or failure
 *     diagnostics with one-click `Edit this step` back into the Workshop.
 *  3. BranchCoverageAndReportModal — Shows live Branch Coverage (`X of Y decision paths tested`,
 *     Passed / Failed / Untested / Outdated), one-click `Test this path` scenario preparation,
 *     full watermarked report preview, and `.txt` download.
 */

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  GitBranch,
  Mail,
  Play,
  ShieldAlert,
  Sparkles,
  Wrench,
} from "lucide-react";
import { WaypointWindow } from "@/components/ui/WaypointWindow";
import {
  buildScenarioForUntestedBranch,
  generateSimulationReportText,
  type SimulationReceiptEntry,
  type SimulationScenarioConfig,
  type SimulationSessionState,
  type WorkflowBranchCoverageSummary,
} from "@shared/automationSimulationEngine";
import { flattenAllStations, type WorkshopWorkflowGraph } from "@shared/automationWorkshopGraph";

// ─── 1. SCENARIO SETUP & CUSTOM SYNTHETIC DATA MODAL (Section 3) ─────────────

export function ScenarioSetupModal({
  open,
  onOpenChange,
  graph,
  workflowVersionLabel,
  presets,
  activeScenario,
  autoSkipWaits,
  onStartScenario,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  graph: WorkshopWorkflowGraph;
  workflowVersionLabel: string;
  presets: SimulationScenarioConfig[];
  activeScenario: SimulationScenarioConfig;
  autoSkipWaits: boolean;
  onStartScenario: (scenario: SimulationScenarioConfig, autoSkip: boolean) => void;
}) {
  const [selectedId, setSelectedId] = useState<string>(activeScenario.id || presets[0]?.id || "custom");
  const [draft, setDraft] = useState<SimulationScenarioConfig>(activeScenario);
  const [autoSkipDraft, setAutoSkipDraft] = useState<boolean>(autoSkipWaits);

  const allStations = useMemo(() => flattenAllStations(graph), [graph]);

  const handleSelectPreset = (preset: SimulationScenarioConfig) => {
    setSelectedId(preset.id);
    setDraft(JSON.parse(JSON.stringify(preset)));
  };

  return (
    <WaypointWindow
      open={open}
      onOpenChange={onOpenChange}
      variant="large"
      title="Test Scenario & Synthetic Record"
      description={`Testing "${graph.name}" · Version: ${workflowVersionLabel} · TEST MODE ONLY (no real messages or live records affected).`}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3 w-full">
          <span className="text-xs text-[#9beeff] font-semibold">
            TEST MODE ONLY · Synthetic data only · $0 paid AI spent
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="af-navy-btn px-4 py-2 text-xs"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onStartScenario(draft, autoSkipDraft);
                onOpenChange(false);
              }}
              className="af-brass-btn px-5 py-2 text-xs"
              data-scenario-start-test-btn="true"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Start test</span>
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Preset Scenarios Tailored to This Workflow */}
        <div className="space-y-2">
          <div className="text-xs font-bold uppercase tracking-wider text-[#263858]">
            1. Choose an example scenario
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {presets.map((p) => {
              const active = selectedId === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleSelectPreset(p)}
                  data-scenario-preset={p.id}
                  className={`text-left rounded-lg p-3 border cursor-pointer transition-colors ${
                    active
                      ? "bg-[#122b4f] text-[#fdf7e7] border-[#c5a059] shadow"
                      : "bg-[#faf5e8] text-[#14223c] border-[#cbb78e] hover:border-[#122b4f]"
                  }`}
                >
                  <div className="font-bold text-xs flex items-center justify-between gap-2">
                    <span>{p.label}</span>
                    {!p.emailIntegrationAvailable && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-600 text-white">
                        Failure test
                      </span>
                    )}
                  </div>
                  <p className={`text-[11px] mt-1 ${active ? "text-[#cddbef]" : "text-[#4a5b78]"}`}>
                    {p.description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Custom Synthetic Fields & Controlled Environment Overrides */}
        <div className="rounded-lg bg-[#f8f2e4] border border-[#cdb78b] p-3.5 space-y-3">
          <div className="text-xs font-bold uppercase tracking-wider text-[#263858]">
            2. Customize synthetic test data (optional — never uses real clients)
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="font-semibold text-[#1e2d48]">Synthetic Parent Name</span>
              <input
                type="text"
                value={draft.syntheticParentName}
                onChange={(e) => setDraft({ ...draft, syntheticParentName: e.target.value })}
                className="awp-ivory-input w-full py-1.5"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-[#1e2d48]">Synthetic Student Name</span>
              <input
                type="text"
                value={draft.syntheticStudentName}
                onChange={(e) => setDraft({ ...draft, syntheticStudentName: e.target.value })}
                className="awp-ivory-input w-full py-1.5"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-[#1e2d48]">Meeting Link on File (leave blank to test NO path)</span>
              <input
                type="text"
                value={String(draft.fields.meeting_link || "")}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    fields: { ...draft.fields, meeting_link: e.target.value },
                  })
                }
                placeholder="Empty = missing · or https://zoom.us/j/synthetic"
                className="awp-ivory-input w-full py-1.5"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-[#1e2d48]">Organization Timezone</span>
              <select
                value={draft.timezone}
                onChange={(e) => setDraft({ ...draft, timezone: e.target.value })}
                className="awp-ivory-select w-full py-1.5"
              >
                <option value="America/New_York">America/New_York (Eastern)</option>
                <option value="America/Chicago">America/Chicago (Central)</option>
                <option value="America/Denver">America/Denver (Mountain)</option>
                <option value="America/Los_Angeles">America/Los_Angeles (Pacific)</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 text-xs">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.emailIntegrationAvailable}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    emailIntegrationAvailable: e.target.checked,
                    forceFailStationId: e.target.checked ? null : draft.forceFailStationId,
                  })
                }
                className="accent-[#142c52]"
              />
              <span className="font-semibold text-[#1e2d48]">
                Simulate email integration available
              </span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.observeBusinessHours}
                onChange={(e) => setDraft({ ...draft, observeBusinessHours: e.target.checked })}
                className="accent-[#142c52]"
              />
              <span className="font-semibold text-[#1e2d48]">
                Enforce business hours (8 AM – 5 PM) &amp; holidays
              </span>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="font-semibold text-[#1e2d48]">Controlled failure injection (optional)</span>
              <select
                value={draft.forceFailStationId || ""}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    forceFailStationId: e.target.value || null,
                    forceFailReason: e.target.value
                      ? "Controlled failure test: simulated external failure."
                      : null,
                  })
                }
                className="awp-ivory-select w-full py-1.5"
              >
                <option value="">None (normal simulation)</option>
                {allStations.map((f) => (
                  <option key={f.station.id} value={f.station.id}>
                    Fail at: {f.station.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex items-start gap-2 cursor-pointer pt-5">
              <input
                type="checkbox"
                checked={autoSkipDraft}
                onChange={(e) => setAutoSkipDraft(e.target.checked)}
                className="mt-0.5 accent-[#142c52]"
              />
              <span className="text-[#1e2d48]">
                <strong>Automatically skip all waiting periods during this test</strong> (session only)
              </span>
            </label>
          </div>
        </div>
      </div>
    </WaypointWindow>
  );
}

// ─── 2. INSPECT SIMULATED OPERATION MODAL (Sections 10, 11, 13) ──────────────

export function OperationInspectorModal({
  open,
  onOpenChange,
  entry,
  onEditStation,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  entry: SimulationReceiptEntry | null;
  onEditStation: (stationId: string) => void;
}) {
  if (!entry) return null;
  const payload = entry.payload;

  return (
    <WaypointWindow
      open={open}
      onOpenChange={onOpenChange}
      variant="large"
      title={entry.inspectActionLabel || entry.title}
      description={`Simulated event at ${entry.timeLabel} · TEST MODE ONLY`}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3 w-full">
          <button
            type="button"
            onClick={() => {
              onOpenChange(false);
              onEditStation(entry.stationId);
            }}
            className="af-navy-btn px-4 py-2 text-xs"
            data-inspector-edit-step-btn="true"
          >
            <Wrench className="w-3.5 h-3.5 text-[#ebd094]" />
            <span>Edit this step in Workshop</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="af-brass-btn px-5 py-2 text-xs"
          >
            Close
          </button>
        </div>
      }
    >
      <div className="space-y-4" data-operation-inspector-body="true">
        {payload?.kind === "email" && (
          <div className="space-y-3">
            {/* Mandatory Persistent Banner (Section 11) */}
            <div
              className="rounded-lg bg-[#10264a] border-2 border-[#6ce8ff] px-4 py-2.5 flex items-center justify-between gap-2 text-[#e8f8ff]"
              data-simulated-email-banner="true"
            >
              <div className="flex items-center gap-2 font-extrabold text-xs tracking-wider uppercase">
                <Mail className="w-4 h-4 text-[#7ceeff]" />
                <span>SIMULATED MESSAGE — NOT SENT</span>
              </div>
              <span className="text-[11px] text-[#a6d9f5]">
                Simulated delivery: {payload.simulatedDeliveryTime}
              </span>
            </div>

            {payload.warnings.length > 0 && (
              <div className="rounded-lg bg-amber-50 border border-amber-400 p-3 text-xs text-amber-950 space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-amber-700" />
                  <span>Simulation warnings</span>
                </div>
                {payload.warnings.map((w, i) => (
                  <p key={i}>{w}</p>
                ))}
              </div>
            )}

            <div className="rounded-lg bg-[#fdfbf6] border border-[#c8b286] p-4 space-y-2.5 text-xs text-[#15223b]">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 border-b border-[#e4d5b7] pb-2.5">
                <div>
                  <span className="text-[#5a6984] font-bold uppercase text-[10px]">Simulated Recipient</span>
                  <div className="font-bold">
                    {payload.recipientName} &lt;{payload.recipientEmail}&gt;
                  </div>
                </div>
                <div>
                  <span className="text-[#5a6984] font-bold uppercase text-[10px]">Selected Template</span>
                  <div className="font-bold">{payload.templateName}</div>
                </div>
                <div className="sm:col-span-2">
                  <span className="text-[#5a6984] font-bold uppercase text-[10px]">Subject</span>
                  <div className="font-serif text-sm font-bold text-[#0e182d]">{payload.subject}</div>
                </div>
              </div>

              <div>
                <span className="text-[#5a6984] font-bold uppercase text-[10px]">Message Body</span>
                <pre className="mt-1 whitespace-pre-wrap font-sans text-xs leading-relaxed text-[#182640] bg-[#f8f3e7] p-3 rounded border border-[#dfd0b1]">
                  {payload.body}
                </pre>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                <div>
                  <span className="text-[#5a6984] font-bold uppercase text-[10px]">
                    Populated Merge Fields ({payload.populatedMergeFields.length})
                  </span>
                  <div className="flex flex-wrap gap-1 mt-1">
                    {payload.populatedMergeFields.length === 0 ? (
                      <span className="text-[#697892] italic">None used</span>
                    ) : (
                      payload.populatedMergeFields.map((m, i) => (
                        <span
                          key={i}
                          className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-300 text-emerald-950 font-mono text-[10px]"
                        >
                          {m.token} = {m.value}
                        </span>
                      ))
                    )}
                  </div>
                </div>
                <div>
                  <span className="text-[#5a6984] font-bold uppercase text-[10px]">
                    Attachments &amp; Approval
                  </span>
                  <div className="mt-1 text-[#22324e]">
                    Attachments:{" "}
                    <strong>
                      {payload.attachments.length > 0 ? payload.attachments.join(", ") : "None"}
                    </strong>{" "}
                    · Approval required: <strong>{payload.approvalRequired ? "Yes" : "No"}</strong>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {payload?.kind === "task" && (
          <div className="space-y-3 text-xs">
            <div className="rounded-lg bg-[#10264a] border-2 border-[#6ce8ff] px-4 py-2 text-[#e8f8ff] font-extrabold uppercase tracking-wider">
              SIMULATED TASK — NOT CREATED IN PRODUCTION
            </div>
            <div className="rounded-lg bg-[#fdfbf6] border border-[#c8b286] p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-[#14223a]">
              <div className="sm:col-span-2">
                <span className="text-[10px] uppercase font-bold text-[#5a6984]">Task Title</span>
                <div className="font-serif text-base font-bold">{payload.taskTitle}</div>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-[#5a6984]">Assigned To</span>
                <div className="font-bold">{payload.assigneeName}</div>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-[#5a6984]">Priority &amp; Due</span>
                <div className="font-bold capitalize">
                  {payload.priority} · Due {payload.dueTimeLabel}
                </div>
              </div>
              <div className="sm:col-span-2">
                <span className="text-[10px] uppercase font-bold text-[#5a6984]">Notes</span>
                <p className="mt-0.5 text-[#2d3d58]">{payload.notes}</p>
              </div>
            </div>
          </div>
        )}

        {payload?.kind === "decision" && (
          <div className="space-y-3 text-xs">
            <div className="rounded-lg bg-[#fdfbf6] border border-[#c8b286] p-4 space-y-2.5 text-[#14223a]">
              <div className="flex items-center justify-between gap-2">
                <span className="font-serif text-base font-bold">{payload.question}</span>
                <span className="px-2.5 py-1 rounded bg-[#142c52] text-[#f5df9f] font-extrabold">
                  Selected: {payload.selectedBranchLabel}
                </span>
              </div>
              <p className="text-[#2c3c58]">{payload.reason}</p>
              <div className="space-y-1.5 pt-1">
                {payload.criteriaEvaluated.map((c, idx) => (
                  <div
                    key={idx}
                    className="flex flex-wrap items-center justify-between gap-2 rounded bg-[#f5eedf] border border-[#d6c39c] px-3 py-1.5"
                  >
                    <span>
                      <strong>{c.field}</strong> {c.operator.replace(/_/g, " ")} {c.expected}
                    </span>
                    <span className="font-mono">Actual: {c.actualValue}</span>
                    <span
                      className={`font-bold ${c.matched ? "text-emerald-700" : "text-rose-700"}`}
                    >
                      {c.matched ? "MATCHED" : "NOT MET"}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {payload?.kind === "wait" && (
          <div className="rounded-lg bg-[#fdfbf6] border border-[#c8b286] p-4 space-y-2 text-xs text-[#14223a]">
            <div className="flex items-center gap-2 font-serif text-base font-bold">
              <Clock className="w-4 h-4 text-[#8c641f]" />
              <span>Configured wait: {payload.configuredDurationLabel}</span>
            </div>
            <p>
              Simulated jump: <strong>{payload.fromLabel} → {payload.toLabel}</strong> ({payload.ruleApplied})
            </p>
            <p className="text-emerald-800 font-semibold">
              Live automation schedule remains 100% unchanged.
            </p>
          </div>
        )}

        {payload?.kind === "crofty" && (
          <div className="space-y-3 text-xs">
            <div className="rounded-lg bg-[#10264a] border border-[#c5a059] px-4 py-2 text-[#f7e7ba] flex items-center justify-between">
              <span className="font-bold flex items-center gap-1.5">
                <Sparkles className="w-4 h-4" />
                SIMULATED AI PREVIEW — NO PAID AI CALLED
              </span>
              <span>Policy: {payload.policyMode}</span>
            </div>
            <div className="rounded-lg bg-[#fdfbf6] border border-[#c8b286] p-4 space-y-2 text-[#14223a]">
              <div>
                <strong>Estimated cost:</strong> {payload.estimatedLiveCost}
              </div>
              <div>
                <strong>Reviewer:</strong> {payload.reviewerName} (
                {payload.requiresHumanReview ? "Human review required" : "Auto-execute"})
              </div>
              <pre className="whitespace-pre-wrap font-sans bg-[#f7f1e3] border border-[#dccaa3] rounded p-3">
                {payload.simulatedOutputPreview}
              </pre>
            </div>
          </div>
        )}

        {payload?.kind === "failure" && (
          <div className="rounded-lg bg-rose-50 border-2 border-rose-400 p-4 space-y-2 text-xs text-rose-950">
            <div className="flex items-center gap-2 font-serif text-base font-extrabold text-rose-900">
              <ShieldAlert className="w-5 h-5 text-rose-600" />
              <span>{payload.whatFailed}</span>
            </div>
            <p>
              <strong>Why it failed:</strong> {payload.whyFailed}
            </p>
            <p>
              <strong>Missing info or connection:</strong> {payload.missingInfoOrConnection}
            </p>
            <p>
              <strong>How to correct:</strong> {payload.howToFix}
            </p>
          </div>
        )}

        {!payload && (
          <div className="rounded-lg bg-[#fdfbf6] border border-[#c8b286] p-4 text-xs text-[#182742]">
            <div className="font-bold">{entry.title}</div>
            <p className="mt-1">{entry.detail}</p>
          </div>
        )}
      </div>
    </WaypointWindow>
  );
}

// ─── 3. BRANCH COVERAGE & SIMULATION REPORT MODAL (Sections 10, 14, 15) ─────

export function BranchCoverageAndReportModal({
  open,
  onOpenChange,
  session,
  coverage,
  onTestUntestedBranch,
  onDownloadReport,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  session: SimulationSessionState;
  coverage: WorkflowBranchCoverageSummary;
  onTestUntestedBranch: (scenario: SimulationScenarioConfig) => void;
  onDownloadReport: () => void;
}) {
  const [tab, setTab] = useState<"coverage" | "report">("coverage");
  const reportText = useMemo(
    () => generateSimulationReportText(session, coverage),
    [session, coverage]
  );

  return (
    <WaypointWindow
      open={open}
      onOpenChange={onOpenChange}
      variant="large"
      title="Branch Coverage & Simulation Report"
      description={`${coverage.testedBranches} of ${coverage.totalBranches} decision paths tested for version "${session.workflowVersionLabel}"`}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3 w-full">
          <span className="text-xs text-[#9beeff]">
            SIMULATION REPORT · Passing one scenario never auto-activates an automation.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onDownloadReport}
              className="af-navy-btn px-4 py-2 text-xs"
              data-modal-download-report-btn="true"
            >
              <Download className="w-3.5 h-3.5 text-[#ebd094]" />
              <span>Download report (.txt)</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="af-brass-btn px-5 py-2 text-xs"
            >
              Done
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="flex gap-2 border-b border-[#d4c29c] pb-2">
          <button
            type="button"
            onClick={() => setTab("coverage")}
            className={`px-3 py-1.5 rounded text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
              tab === "coverage"
                ? "bg-[#122b4f] text-white border border-[#c5a059]"
                : "bg-[#efe4cd] text-[#182843] border border-[#cdb78e]"
            }`}
          >
            <GitBranch className="w-3.5 h-3.5" />
            <span>
              Decision path coverage ({coverage.testedBranches}/{coverage.totalBranches})
            </span>
          </button>
          <button
            type="button"
            onClick={() => setTab("report")}
            className={`px-3 py-1.5 rounded text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
              tab === "report"
                ? "bg-[#122b4f] text-white border border-[#c5a059]"
                : "bg-[#efe4cd] text-[#182843] border border-[#cdb78e]"
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Full simulation report</span>
          </button>
        </div>

        {tab === "coverage" ? (
          <div className="space-y-2.5" data-branch-coverage-list="true">
            {coverage.outdatedBranches > 0 && (
              <div className="rounded-lg bg-amber-50 border border-amber-400 p-3 text-xs text-amber-950">
                <strong>Workflow modified:</strong> {coverage.outdatedBranches} previously tested
                path{coverage.outdatedBranches === 1 ? "" : "s"} no longer match the current draft
                and must be re-tested before treating them as verified.
              </div>
            )}

            {coverage.records.length === 0 ? (
              <div className="rounded-lg bg-[#f8f2e4] border border-[#cdb78b] p-4 text-xs text-[#2b3b56]">
                This linear workflow has no decision branches.
              </div>
            ) : (
              coverage.records.map((rec) => {
                const badgeClass = rec.isOutdated
                  ? "bg-amber-100 text-amber-900 border-amber-400"
                  : rec.status === "passed"
                    ? "bg-emerald-100 text-emerald-900 border-emerald-400"
                    : rec.status === "failed"
                      ? "bg-rose-100 text-rose-900 border-rose-400"
                      : "bg-slate-100 text-slate-800 border-slate-300";

                const statusLabel = rec.isOutdated
                  ? "Outdated"
                  : rec.status === "passed"
                    ? "Passed"
                    : rec.status === "failed"
                      ? "Failed"
                      : rec.status === "blocked"
                        ? "Blocked"
                        : "Untested";

                return (
                  <div
                    key={`${rec.decisionId}-${rec.branchId}`}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#fdfbf6] border border-[#cdb78b] px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <div className="font-bold text-[#101c34]">
                        {rec.decisionQuestion} →{" "}
                        <span className="text-[#1a437c]">{rec.branchLabel}</span>
                      </div>
                      <div className="text-[11px] text-[#556580]">
                        {rec.lastScenarioLabel
                          ? `Last run: ${rec.lastScenarioLabel}`
                          : "Not yet exercised for this workflow version"}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className={`px-2 py-0.5 rounded border font-bold text-[11px] ${badgeClass}`}>
                        {statusLabel}
                      </span>
                      {(rec.status === "untested" || rec.isOutdated || rec.status === "failed") && (
                        <button
                          type="button"
                          onClick={() => {
                            const prepared = buildScenarioForUntestedBranch(
                              session.graphSnapshot,
                              rec.decisionId,
                              rec.branchId
                            );
                            onOpenChange(false);
                            onTestUntestedBranch(prepared);
                          }}
                          className="af-navy-btn px-3 py-1 text-[11px]"
                        >
                          <Play className="w-3 h-3 text-[#ebd094]" />
                          <span>Test this path</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        ) : (
          <pre
            className="rounded-lg bg-[#fdfbf6] border border-[#cdb78b] p-4 text-[11px] font-mono leading-relaxed text-[#142038] max-h-[380px] overflow-auto whitespace-pre-wrap"
            data-simulation-report-text="true"
          >
            {reportText}
          </pre>
        )}
      </div>
    </WaypointWindow>
  );
}
