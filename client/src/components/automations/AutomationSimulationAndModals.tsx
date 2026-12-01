import React from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Play,
  Layers,
  Loader2,
  Info,
  Mail,
  X,
  Sparkles,
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileText,
  CheckSquare,
  Send,
  User,
} from "lucide-react";

interface SimulationWorkspaceProps {
  selectedAutomation: any;
  hasUnsavedChanges: boolean;
  onSaveAndTest: () => Promise<void>;
  contactsList: any[];
  selectedContactId: number | null;
  setSelectedContactId: (id: number | null) => void;
  startSimulation: () => void;
  isSimulating: boolean;
  simLogs: string[];
  simStepPreviews: any[];
  onClose: () => void;
  getTriggerLabel: (id: string) => string;
}

export function AutomationSimulationWorkspace({
  selectedAutomation,
  hasUnsavedChanges,
  onSaveAndTest,
  contactsList,
  selectedContactId,
  setSelectedContactId,
  startSimulation,
  isSimulating,
  simLogs,
  simStepPreviews,
  onClose,
  getTriggerLabel,
}: SimulationWorkspaceProps) {
  return (
    <div className="space-y-6 text-left">
      {/* Unsaved Changes Warning Banner */}
      {hasUnsavedChanges && (
        <div className="aw-machine-panel border-[#d4b068]/50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-[#e5cb90] shrink-0 mt-0.5" />
            <div>
              <h4 className="font-serif font-bold text-sm text-[#F6EBD4]">
                Unsaved Builder Edits Detected
              </h4>
              <p className="text-xs text-[#b8c6db] mt-0.5">
                Test Run evaluates the <strong className="text-[#F6EBD4]">currently saved database version</strong> of{" "}
                <strong className="text-[#F6EBD4]">{selectedAutomation.name}</strong> without activating it. Save your current canvas edits first if you want them included in this dry run.
              </p>
            </div>
          </div>
          <Button
            onClick={onSaveAndTest}
            disabled={isSimulating}
            className="aw-btn-gold font-bold text-xs shrink-0 cursor-pointer"
          >
            Save Edits &amp; Test Run
          </Button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Simulation Setup Card (Left 5 Cols) */}
        <div className="lg:col-span-5 aw-inspector-chassis p-6 space-y-5 self-start">
          <div className="flex items-center justify-between border-b border-[#1c3154] pb-3">
            <div className="flex items-center gap-2">
              <Play className="h-4 w-4 text-[#93c5fd] fill-[#93c5fd]" />
              <h3 className="text-sm font-bold text-[#F6EBD4] uppercase tracking-wider">
                Safe Dry-Run Sandbox
              </h3>
            </div>
            <Badge className="bg-[#1b1538] border border-[#a78bfa]/45 text-[#ddd6fe] text-[10px] font-mono">
              {selectedAutomation.isActive ? "Active (Safe Preview)" : "Draft / Paused (No Activation)"}
            </Badge>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-bold text-[#F6EBD4]">
              Choose Target Student / Family Profile
            </label>
            <select
              value={selectedContactId || ""}
              onChange={(e) =>
                setSelectedContactId(e.target.value ? parseInt(e.target.value, 10) : null)
              }
              className="w-full aw-input p-2.5 text-xs"
            >
              {contactsList?.map((contact: any) => (
                <option key={contact.id} value={contact.id}>
                  {contact.firstName} {contact.lastName} — {contact.email || "No email on file"} (ID: {contact.id})
                </option>
              ))}
            </select>
          </div>

          <div className="aw-machine-panel-sub p-4 space-y-2.5">
            <h4 className="text-xs font-bold text-[#e5cb90] uppercase tracking-wider flex items-center gap-1.5">
              <Layers className="h-3.5 w-3.5 text-[#d4b068]" />
              Zero Live Side-Effects Guarantee
            </h4>
            <p className="text-[11px] text-[#9eb3cf] leading-relaxed">
              This dry run tests only <strong className="text-[#F6EBD4]">{selectedAutomation.name}</strong> (including Draft or Paused states) without activating it. It will <strong>never</strong> send external emails, create live tasks, assign portal Smart Files, or enqueue background jobs.
            </p>
            <div className="text-[11px] text-[#cfdbed] space-y-1 border-t border-[#1c3154] pt-2 mt-2 font-mono">
              <div>
                <strong>Automation ID:</strong>{" "}
                {String(selectedAutomation.id).startsWith("auto-")
                  ? "Unsaved Draft (Save first)"
                  : `#${selectedAutomation.id}`}
              </div>
              <div>
                <strong>Trigger Event:</strong>{" "}
                {getTriggerLabel(selectedAutomation.triggerEvent) || "Manual Trigger"}
              </div>
              <div>
                <strong>Configured Steps:</strong> {selectedAutomation.steps.length}
              </div>
            </div>
          </div>

          <div className="flex gap-3">
            <Button
              onClick={startSimulation}
              disabled={isSimulating}
              className="flex-1 aw-btn-gold font-bold text-xs cursor-pointer"
            >
              {isSimulating ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 mr-2 animate-spin" />
                  Evaluating...
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 mr-2 fill-[#040c1f]" />
                  Run Safe Preview
                </>
              )}
            </Button>
            <Button
              variant="outline"
              onClick={onClose}
              className="aw-btn-steel font-bold text-xs cursor-pointer"
            >
              Back to Builder
            </Button>
          </div>
        </div>

        {/* Right 7 Cols: Structured Step Preview + Log Console */}
        <div className="lg:col-span-7 space-y-5">
          {/* Structured Preview Card */}
          <div className="aw-machine-panel p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#1c3154] pb-3">
              <div>
                <h4 className="font-serif font-bold text-sm text-[#F6EBD4]">
                  Resolved Recipients, Conditions, Templates &amp; Schedule Preview
                </h4>
                <p className="text-[11px] text-[#93a9c7]">
                  Calculated in configured business timezone (America/New_York).
                </p>
              </div>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#1b1538] border border-[#a78bfa]/40 text-[#ddd6fe]">
                {simStepPreviews.length} steps evaluated
              </span>
            </div>

            {simStepPreviews.length === 0 ? (
              <div className="text-xs text-[#8ba2c2] py-8 text-center font-serif">
                Click <strong>Run Safe Preview</strong> to inspect resolved merge fields, recipient addresses, step conditions, and scheduled times.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-80 overflow-y-auto aw-scroll pr-1">
                {simStepPreviews.map((sp: any, idx: number) => (
                  <div
                    key={idx}
                    className="aw-machine-panel-sub p-3.5 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-[#0c1a34] border border-[#c5a059]/35 text-[#e5cb90]">
                          Step #{Number(sp.stepIndex ?? idx) + 1} · {String(sp.stepType).toUpperCase()}
                        </span>
                        <span className="font-serif font-bold text-xs text-[#F6F1E6]">
                          {sp.title}
                        </span>
                      </div>
                      <span
                        className={`text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded border ${
                          sp.conditionPassed === false
                            ? "bg-[#1a1336] border-[#a78bfa]/40 text-[#d8c8ff]"
                            : "bg-[#072420] border-[#1d5e50] text-emerald-300"
                        }`}
                      >
                        {sp.conditionPassed === false
                          ? "Condition False → Step Skipped"
                          : `Will ${String(sp.proposedOutcome || "Execute").replace(/_/g, " ")}`}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-[#a5b9d4] font-mono">
                      <div>
                        <strong className="text-[#e5cb90]">Recipient / Target:</strong>{" "}
                        {sp.recipient || "Internal"}
                      </div>
                      <div>
                        <strong className="text-[#e5cb90]">Scheduled (ET):</strong>{" "}
                        {sp.scheduledTimeFormatted || "Immediate"}
                      </div>
                      <div className="sm:col-span-2">
                        <strong className="text-[#e5cb90]">Template / Payload:</strong>{" "}
                        {sp.selectedTemplate || "Default"}
                        {sp.usedCustomSubjectOverride && (
                          <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-[#1d173a] border border-[#a78bfa]/40 text-[#ddd6fe]">
                            Custom Subject Override
                          </span>
                        )}
                        {sp.usedCustomBodyOverride && (
                          <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-[#1d173a] border border-[#a78bfa]/40 text-[#ddd6fe]">
                            Custom Body Override
                          </span>
                        )}
                      </div>
                      <div className="sm:col-span-2 text-[#8ea5c4]">
                        <strong className="text-[#d6e1f0]">Condition Check:</strong>{" "}
                        {sp.conditionReason || "No step filter configured"}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Terminal Log Output */}
          <div className="aw-machine-panel p-5 flex flex-col justify-between">
            <div className="border-b border-[#1c3154] pb-2.5 flex items-center justify-between">
              <span className="text-xs font-bold text-[#F6EBD4] uppercase tracking-wider font-mono">
                Dry-Run Execution Trace Log
              </span>
              <span className="text-[10px] bg-[#1b1538] text-[#ddd6fe] px-2 py-0.5 rounded border border-[#a78bfa]/40 font-mono">
                Simulated Only — 0 External Emails Sent
              </span>
            </div>

            <div className="my-3 bg-[#020818] rounded-xl p-3.5 border border-[#1a2e50] font-mono text-[11px] leading-relaxed text-[#cfdbed] space-y-1.5 max-h-56 overflow-y-auto aw-scroll">
              {simLogs.length === 0 ? (
                <p className="text-slate-500 italic text-center py-10">
                  Ready to run safe dry-run trace...
                </p>
              ) : (
                simLogs.map((log, idx) => (
                  <div key={idx} className="text-slate-300">
                    {log}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

interface RunNowModalProps {
  automation: any | null;
  contactsList: any[];
  selectedContactId: number | null;
  setSelectedContactId: (id: number | null) => void;
  onClose: () => void;
  onPreviewDryRun: () => void;
  onExecuteLive: () => void;
  isRunning: boolean;
  previewSteps: any[];
  previewLogs: string[];
}

export function RunManualAutomationModal({
  automation,
  contactsList,
  selectedContactId,
  setSelectedContactId,
  onClose,
  onPreviewDryRun,
  onExecuteLive,
  isRunning,
  previewSteps,
  previewLogs,
}: RunNowModalProps) {
  if (!automation) return null;

  return (
    <div className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-[#000514]/85 backdrop-blur-sm text-left">
      <div className="w-full max-w-2xl aw-inspector-chassis p-6 relative flex flex-col max-h-[90vh] overflow-y-auto aw-scroll space-y-4">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 h-8 w-8 flex items-center justify-center rounded-lg aw-btn-steel text-[#9fb4d1] hover:text-[#FFF4D4] cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-2.5 border-b border-[#1c3154] pb-3">
          <Play className="h-5 w-5 text-[#d4b068]" />
          <div>
            <h3 className="font-serif font-bold text-base text-[#F6EBD4]">
              Run Manual Automation Now: {automation.name}
            </h3>
            <p className="text-xs text-[#93a9c7]">
              Select a specific student/family profile, preview proposed actions, and execute immediately.
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <label className="text-xs font-bold text-[#F6EBD4] flex items-center gap-1.5">
            <User className="h-3.5 w-3.5 text-[#d4b068]" />
            Select Target Student / Client Record
          </label>
          <select
            value={selectedContactId || ""}
            onChange={(e) =>
              setSelectedContactId(e.target.value ? parseInt(e.target.value, 10) : null)
            }
            className="w-full aw-input p-2.5 text-xs"
          >
            {contactsList?.map((contact: any) => (
              <option key={contact.id} value={contact.id}>
                {contact.firstName} {contact.lastName} ({contact.email || "No email"}) — ID #{contact.id}
              </option>
            ))}
          </select>
        </div>

        {/* Action Preview Box */}
        <div className="bg-[#020A17]/90 border border-[#3A2C18] rounded-xl p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-serif font-bold text-[#FFE394]">
              Action Preview ({automation.steps?.length || 0} steps)
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isRunning || !selectedContactId}
              onClick={onPreviewDryRun}
              className="border-[#3A2C18] text-[#FFE394] hover:bg-white/5 text-xs h-7"
            >
              Preview Actions First
            </Button>
          </div>

          {previewSteps.length > 0 ? (
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {previewSteps.map((sp: any, i: number) => (
                <div
                  key={i}
                  className="text-[11px] font-mono bg-[#05142B] border border-[#3A2C18] rounded-lg p-2.5 text-[#E8D1A7]"
                >
                  <div>
                    <strong>Step #{i + 1} ({sp.stepType}):</strong> {sp.title} →{" "}
                    <span className="text-emerald-300">{sp.proposedOutcome}</span>
                  </div>
                  <div className="text-[10px] text-[#A69371]">
                    Target: {sp.recipient} | Schedule: {sp.scheduledTimeFormatted} | {sp.conditionReason}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <ul className="space-y-1.5 text-xs text-[#C6B697]">
              {(automation.steps || []).map((s: any, idx: number) => (
                <li key={s.id || idx} className="flex items-center justify-between font-mono text-[11px]">
                  <span>
                    #{idx + 1} [{String(s.type).toUpperCase()}] {s.title}
                  </span>
                  <span className="text-[#FFE394]">
                    {Number(s.delayValue || 0) === 0
                      ? "Immediate"
                      : `${s.delayValue} ${s.delayUnit} (${s.delayAnchor})`}
                  </span>
                </li>
              ))}
            </ul>
          )}

          {previewLogs.length > 0 && (
            <div className="bg-black/60 border border-white/10 rounded-lg p-2.5 font-mono text-[10px] text-slate-300 max-h-36 overflow-y-auto space-y-1">
              {previewLogs.map((l, idx) => (
                <div key={idx}>{l}</div>
              ))}
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2.5 border-t border-[#3A2C18] pt-3">
          <Button
            type="button"
            variant="ghost"
            onClick={onClose}
            className="text-slate-300 hover:bg-white/5 text-xs"
          >
            Cancel
          </Button>
          <Button
            type="button"
            disabled={isRunning || !selectedContactId}
            onClick={onExecuteLive}
            className="bg-gradient-to-r from-[#DFBE77] via-[#C5A059] to-[#9E7D3B] text-[#07162B] font-serif font-bold text-xs px-5"
          >
            {isRunning ? (
              <>
                <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                Running...
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5 mr-1.5 fill-[#07162B]" />
                Execute Live Now
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}

