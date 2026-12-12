/**
 * client/src/components/automations/diagnostics/DiagnosticsModals.tsx
 *
 * Phase 4 Waypoint Document Holder (`WaypointWindow`) Dialogs:
 *  1. OperationEvidenceModal — Inspect Email (distinguishing attempted / accepted /
 *     confirmed delivered / blocked / uncertain), Decision, Wait, Task, and AI operations.
 *  2. ConnectionHealthModal — Inspect all 8 CRM dependencies with live operational status,
 *     last verified time, exact affected automations & operations, and corrective actions.
 *  3. AskCroftyDiagnosticsModal — 7 clickable diagnostic questions with deterministic
 *     evidence-grounded explanations distinguishing confirmed vs possible causes.
 *  4. SafeRecoveryConfirmModal — Section 18 duplicate-safe single-step recovery authorization.
 */

import React, { useState } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Compass,
  ExternalLink,
  Link2,
  Loader2,
  Mail,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Wrench,
} from "lucide-react";
import { WaypointWindow } from "@/components/ui/WaypointWindow";
import type {
  CroftyDiagnosticAnswer,
  DiagnosticsConnectionHealthItem,
  DiagnosticsExecutionRecord,
  DiagnosticsOperationStep,
} from "@shared/automationDiagnosticsTypes";

// ─── 1. OPERATION EVIDENCE INSPECTOR (Section 16) ───────────────────────────

export function OperationEvidenceModal({
  open,
  onOpenChange,
  execution,
  operation,
  onNavigateHref,
  onOpenWorkflowStation,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  execution: DiagnosticsExecutionRecord | null;
  operation: DiagnosticsOperationStep | null;
  onNavigateHref: (href: string) => void;
  onOpenWorkflowStation: (automationId: number, stationId?: string | null) => void;
}) {
  if (!execution || !operation) return null;
  const ev = operation.evidence;

  const deliveryBadgeLabel: Record<string, { label: string; cls: string }> = {
    confirmed_delivered: { label: "Confirmed delivered", cls: "bg-emerald-100 text-emerald-900 border-emerald-400" },
    provider_accepted: { label: "Accepted by provider (delivery unconfirmed)", cls: "bg-sky-100 text-sky-900 border-sky-400" },
    attempted: { label: "Attempted", cls: "bg-amber-100 text-amber-900 border-amber-400" },
    blocked: { label: "Blocked — Not sent", cls: "bg-rose-100 text-rose-900 border-rose-400" },
    failed: { label: "Failed — Not delivered", cls: "bg-rose-100 text-rose-900 border-rose-400" },
    uncertain: { label: "Uncertain delivery — Verify before resend", cls: "bg-amber-200 text-amber-950 border-amber-600" },
    simulated_not_sent: { label: "SIMULATED MESSAGE — NOT SENT", cls: "bg-[#10284c] text-[#9beeff] border-[#6ce8ff]" },
    not_attempted: { label: "Not attempted", cls: "bg-slate-100 text-slate-800 border-slate-300" },
  };

  return (
    <WaypointWindow
      open={open}
      onOpenChange={onOpenChange}
      variant="large"
      title={`Inspect Operation · ${operation.operationName}`}
      description={`${execution.automationName} (${execution.stampLabel} ${execution.displayNumber}) · Recorded at ${operation.timeLabel}`}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3 w-full">
          <div className="flex flex-wrap gap-2">
            {operation.correctiveActionHref && operation.correctiveActionLabel && (
              <button
                type="button"
                onClick={() => {
                  onOpenChange(false);
                  onNavigateHref(operation.correctiveActionHref!);
                }}
                className="af-navy-btn px-4 py-2 text-xs"
              >
                <Wrench className="w-3.5 h-3.5 text-[#ebd094]" />
                <span>{operation.correctiveActionLabel}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                onOpenChange(false);
                onOpenWorkflowStation(execution.automationId, operation.stationId);
              }}
              className="af-navy-btn px-4 py-2 text-xs"
            >
              <ExternalLink className="w-3.5 h-3.5 text-[#ebd094]" />
              <span>Open station in Workshop</span>
            </button>
          </div>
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
      <div className="space-y-4 text-xs text-[#15223b]" data-diagnostics-op-inspector="true">
        {ev.kind === "email" && (
          <div className="space-y-3">
            {ev.deliveryStage && deliveryBadgeLabel[ev.deliveryStage] && (
              <div
                className={`rounded-lg border px-3.5 py-2 font-bold flex items-center justify-between ${deliveryBadgeLabel[ev.deliveryStage].cls}`}
              >
                <span className="flex items-center gap-2">
                  <Mail className="w-4 h-4" />
                  <span>{deliveryBadgeLabel[ev.deliveryStage].label}</span>
                </span>
                {ev.providerMessageId && (
                  <span className="font-mono text-[11px]">Provider ID: {ev.providerMessageId}</span>
                )}
              </div>
            )}

            <div className="rounded-lg bg-[#fdfbf6] border border-[#cbb68d] p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="text-[10px] font-bold uppercase text-[#5c6a84]">Sender</div>
                <div className="font-semibold">{ev.sender || "Not recorded"}</div>
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase text-[#5c6a84]">Recipient</div>
                <div className="font-semibold">{ev.recipient || execution.contactName}</div>
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase text-[#5c6a84]">Template</div>
                <div className="font-semibold">{ev.templateName || "Not recorded"}</div>
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase text-[#5c6a84]">Attempted Time</div>
                <div className="font-semibold">
                  {ev.attemptedAt ? new Date(ev.attemptedAt).toLocaleString() : "Not attempted"}
                </div>
              </div>
              <div className="sm:col-span-2">
                <div className="text-[10px] font-bold uppercase text-[#5c6a84]">Subject</div>
                <div className="font-serif text-sm font-bold text-[#0f192d]">
                  {ev.subject || "Unavailable in historical record"}
                </div>
              </div>
              <div className="sm:col-span-2">
                <div className="text-[10px] font-bold uppercase text-[#5c6a84]">Message Content</div>
                {ev.messageBody ? (
                  <pre className="mt-1 whitespace-pre-wrap font-sans bg-[#f7f1e3] border border-[#dccaa3] rounded p-3">
                    {ev.messageBody}
                  </pre>
                ) : (
                  <p className="italic text-[#5e6d87] mt-1">
                    {ev.unavailableNote || "Message body was not stored in this historical record."}
                  </p>
                )}
              </div>
              {ev.providerResponse && (
                <div className="sm:col-span-2 border-t border-[#e5d6b8] pt-2">
                  <div className="text-[10px] font-bold uppercase text-[#5c6a84]">Provider Response</div>
                  <p className="mt-0.5 text-[#22324e]">{ev.providerResponse}</p>
                </div>
              )}
            </div>
          </div>
        )}

        {ev.kind === "decision" && (
          <div className="rounded-lg bg-[#fdfbf6] border border-[#cbb68d] p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-serif text-base font-bold">{ev.questionEvaluated}</span>
              <span className="px-2.5 py-1 rounded bg-[#142c52] text-[#f5df9f] font-extrabold">
                Branch selected: {ev.branchSelected}
              </span>
            </div>
            <p><strong>Condition checked:</strong> {ev.conditionChecked || "Recorded workflow condition"}</p>
            {ev.informationUsed && <p><strong>Authorized data used:</strong> {ev.informationUsed}</p>}
            <p><strong>Explanation:</strong> {ev.plainExplanation}</p>
          </div>
        )}

        {ev.kind === "wait" && (
          <div className="rounded-lg bg-[#fdfbf6] border border-[#cbb68d] p-4 space-y-2">
            <div className="flex items-center gap-2 font-serif text-base font-bold">
              <Clock className="w-4 h-4 text-[#8c641f]" />
              <span>Wait Rule: {ev.originalWaitRule || operation.operationName}</span>
            </div>
            <p><strong>Start time:</strong> {ev.waitStartTime || "Not started"}</p>
            <p><strong>Expected resumption:</strong> {ev.expectedResumeTime || "Pending"}</p>
            <p><strong>Actual resumption:</strong> {ev.actualResumeTime || "Not yet resumed"}</p>
            <p><strong>Time zone &amp; rules:</strong> {ev.timezone || "America/New_York"} · {ev.schedulingConditions || "Standard schedule"}</p>
          </div>
        )}

        {ev.kind === "task" && (
          <div className="rounded-lg bg-[#fdfbf6] border border-[#cbb68d] p-4 space-y-2">
            <div className="font-serif text-base font-bold">{ev.taskTitle || operation.operationName}</div>
            <p><strong>Assigned person:</strong> {ev.assignedPerson || "Assigned Advocate"}</p>
            <p><strong>Due date:</strong> {ev.dueDate || "Standard due date"}</p>
            <p><strong>Status:</strong> {ev.taskCompletionStatus || operation.outcomeLabel}</p>
            {ev.taskHref && (
              <button
                type="button"
                onClick={() => {
                  onOpenChange(false);
                  onNavigateHref(ev.taskHref!);
                }}
                className="af-navy-btn px-3 py-1.5 text-xs mt-1"
              >
                Open Tasks Module →
              </button>
            )}
          </div>
        )}

        {ev.kind === "ai" && (
          <div className="rounded-lg bg-[#fdfbf6] border border-[#cbb68d] p-4 space-y-2">
            <div className="flex items-center gap-2 font-serif text-base font-bold">
              <Sparkles className="w-4 h-4 text-[#8c641f]" />
              <span>AI Operation · {ev.requestedOperation}</span>
            </div>
            <p><strong>Processing location:</strong> {ev.processingLocation}</p>
            <p><strong>Provider &amp; model:</strong> {ev.providerAndModel}</p>
            <p><strong>Privacy restrictions:</strong> {ev.privacyRestrictions}</p>
            <p><strong>Approval status:</strong> {ev.approvalStatus}</p>
            <p><strong>Usage &amp; cost:</strong> {ev.usageAndCostInfo}</p>
            {ev.recordedAiSummary && (
              <pre className="whitespace-pre-wrap font-sans bg-[#f7f1e3] border border-[#dccaa3] rounded p-3">
                {ev.recordedAiSummary}
              </pre>
            )}
          </div>
        )}

        {(ev.kind === "trigger" || ev.kind === "generic") && (
          <div className="rounded-lg bg-[#fdfbf6] border border-[#cbb68d] p-4 space-y-2">
            <div className="font-bold text-sm">{operation.operationName} — {operation.outcomeLabel}</div>
            <p>{ev.plainExplanation || "Recorded execution operation."}</p>
            {ev.unavailableNote && (
              <p className="italic text-[#5c6a84] border-t border-[#e5d6b8] pt-2">
                {ev.unavailableNote}
              </p>
            )}
          </div>
        )}
      </div>
    </WaypointWindow>
  );
}

// ─── 2. CONNECTION HEALTH DIAGNOSTIC MODAL (Section 21) ─────────────────────

export function ConnectionHealthModal({
  open,
  onOpenChange,
  items,
  verifiedAtIso,
  isLoading,
  onRefresh,
  onNavigateHref,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: DiagnosticsConnectionHealthItem[];
  verifiedAtIso?: string;
  isLoading: boolean;
  onRefresh: () => void;
  onNavigateHref: (href: string) => void;
}) {
  return (
    <WaypointWindow
      open={open}
      onOpenChange={onOpenChange}
      variant="large"
      title="Connection Health & Dependencies"
      description={
        verifiedAtIso
          ? `Last verified ${new Date(verifiedAtIso).toLocaleTimeString()} · Distinguishes confirmed disconnections from unverified on-demand providers (0 paid probes).`
          : "Inspect live company integrations and see every automation affected by a shared dependency."
      }
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3 w-full">
          <button
            type="button"
            onClick={onRefresh}
            disabled={isLoading}
            className="af-navy-btn px-4 py-2 text-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#ebd094] ${isLoading ? "animate-spin" : ""}`} />
            <span>Re-check health</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="af-brass-btn px-5 py-2 text-xs"
          >
            Done
          </button>
        </div>
      }
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3" data-connection-health-grid="true">
        {items.map((item) => {
          const pillCls =
            item.status === "connected"
              ? "bg-emerald-100 text-emerald-900 border-emerald-400"
              : item.status === "disconnected"
                ? "bg-rose-100 text-rose-900 border-rose-400"
                : item.status === "degraded"
                  ? "bg-amber-100 text-amber-900 border-amber-400"
                  : "bg-slate-100 text-slate-800 border-slate-300";

          return (
            <div
              key={item.id}
              className="rounded-lg bg-[#fdfbf6] border border-[#cbb68d] p-3.5 flex flex-col justify-between gap-2.5 text-xs text-[#15223b]"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-serif text-sm font-bold flex items-center gap-1.5 text-[#0f192d]">
                    {item.status === "connected" ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                    ) : item.status === "disconnected" ? (
                      <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                    ) : (
                      <Activity className="w-4 h-4 text-amber-600 shrink-0" />
                    )}
                    <span>{item.name}</span>
                  </div>
                  <span className={`px-2 py-0.5 rounded border text-[10px] font-extrabold ${pillCls}`}>
                    {item.statusLabel}
                  </span>
                </div>

                <p className="text-[#31415d] leading-snug">{item.problemSummary}</p>

                <div className="text-[11px] text-[#52627c]">
                  Affected automations: <strong>{item.affectedAutomationCount}</strong> · Affected
                  operations: <strong>{item.affectedOperationsCount}</strong>
                  {item.affectedAutomations.length > 0 && (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {item.affectedAutomations.slice(0, 4).map((a) => (
                        <span
                          key={a.id}
                          className="px-1.5 py-0.5 rounded bg-[#efe4cc] border border-[#cdb78e] text-[10px] font-semibold text-[#182742]"
                        >
                          {a.name}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-[#e5d6b8]">
                <span className="text-[10px] text-[#66758f]">
                  {item.lastVerifiedAt
                    ? `Verified ${new Date(item.lastVerifiedAt).toLocaleTimeString()}`
                    : "Verified on demand"}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onOpenChange(false);
                    onNavigateHref(item.correctiveHref);
                  }}
                  className="af-navy-btn px-3 py-1 text-[11px]"
                >
                  <Link2 className="w-3 h-3 text-[#ebd094]" />
                  <span>{item.correctiveLabel}</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </WaypointWindow>
  );
}

// ─── 3. ASK CROFTY — DIAGNOSTIC ASSISTANCE MODAL (Section 20) ───────────────

const SUGGESTED_QUESTIONS = [
  "Why did this happen?",
  "What was supposed to happen?",
  "What did the client receive?",
  "How do I fix this?",
  "Can I safely retry it?",
  "How can I prevent this from happening again?",
  "Are other automations affected?",
];

export function AskCroftyDiagnosticsModal({
  open,
  onOpenChange,
  execution,
  answer,
  isAsking,
  onAskQuestion,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  execution: DiagnosticsExecutionRecord | null;
  answer: CroftyDiagnosticAnswer | null;
  isAsking: boolean;
  onAskQuestion: (question: string) => void;
}) {
  const [customQ, setCustomQ] = useState("");
  if (!execution) return null;

  return (
    <WaypointWindow
      open={open}
      onOpenChange={onOpenChange}
      variant="large"
      title={`Ask Crofty · ${execution.automationName} (${execution.displayNumber})`}
      description="Evidence-grounded diagnostic explanation (deterministic · 0 paid AI credits · honors company AI Privacy policy)."
      footer={
        <div className="flex items-center justify-between w-full text-xs">
          <span className="text-[#c5d6ec]">
            Crofty recommends corrective actions and never executes changes without authorization.
          </span>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="af-brass-btn px-5 py-2 text-xs"
          >
            Done
          </button>
        </div>
      }
    >
      <div className="space-y-4 text-xs text-[#15223b]" data-crofty-diagnostics-modal="true">
        <div className="flex flex-wrap gap-1.5">
          {SUGGESTED_QUESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => onAskQuestion(q)}
              className="px-2.5 py-1.5 rounded-md bg-[#efe4cc] hover:bg-[#e7d6b3] border border-[#c8b082] font-semibold text-[#162540] cursor-pointer"
            >
              {q}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (customQ.trim().length >= 2) {
              onAskQuestion(customQ.trim());
              setCustomQ("");
            }
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            value={customQ}
            onChange={(e) => setCustomQ(e.target.value)}
            placeholder="Ask Crofty about this execution..."
            className="awp-ivory-input flex-1 py-1.5"
          />
          <button type="submit" disabled={isAsking} className="af-navy-btn px-4 py-1.5 text-xs">
            {isAsking ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Compass className="w-3.5 h-3.5 text-[#ebd094]" />}
            <span>Ask</span>
          </button>
        </form>

        {answer && (
          <div className="rounded-lg bg-[#fdfbf6] border border-[#c5a059] p-4 space-y-3">
            <div className="font-serif text-base font-bold text-[#0e182d]">{answer.headline}</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded bg-[#f5eedf] border border-[#d6c29a] p-3 space-y-1">
                <div className="font-bold uppercase text-[10px] text-[#4c5c78]">Confirmed from evidence</div>
                {answer.confirmedCauses.map((c, i) => (
                  <p key={i}>• {c}</p>
                ))}
                {answer.possibleCauses.length > 0 && (
                  <>
                    <div className="font-bold uppercase text-[10px] text-[#7c5918] pt-1">Possible contributing factors</div>
                    {answer.possibleCauses.map((c, i) => (
                      <p key={i}>• {c}</p>
                    ))}
                  </>
                )}
              </div>
              <div className="rounded bg-[#f5eedf] border border-[#d6c29a] p-3 space-y-1.5">
                <div className="font-bold uppercase text-[10px] text-[#4c5c78]">What the client received</div>
                <p>{answer.whatClientReceived}</p>
                <div className="font-bold uppercase text-[10px] text-[#4c5c78] pt-1">Safe retry assessment</div>
                <p>{answer.safeRetryAssessment}</p>
              </div>
            </div>
            <div className="rounded bg-[#f5eedf] border border-[#d6c29a] p-3 space-y-1">
              <div className="font-bold uppercase text-[10px] text-[#4c5c78]">Recommended fix &amp; prevention</div>
              {answer.howToFix.map((h, i) => (
                <p key={i}>{i + 1}. {h}</p>
              ))}
              {answer.otherAffectedAutomations.length > 0 && (
                <p className="pt-1 text-[#7a4b10] font-semibold">
                  Other automations sharing this dependency:{" "}
                  {answer.otherAffectedAutomations.map((a) => a.name).join(", ")}
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </WaypointWindow>
  );
}

// ─── 4. SAFE SINGLE-STEP RECOVERY AUTHORIZATION MODAL (Section 18) ──────────

export function SafeRecoveryConfirmModal({
  open,
  onOpenChange,
  execution,
  isRetrying,
  onConfirmRetry,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  execution: DiagnosticsExecutionRecord | null;
  isRetrying: boolean;
  onConfirmRetry: (reason: string, confirmConsequential: boolean) => void;
}) {
  const [reason, setReason] = useState("Underlying integration verified and ready for single-step recovery.");
  const [confirmed, setConfirmed] = useState(false);

  if (!execution || !execution.primaryDiagnosis) return null;
  const diag = execution.primaryDiagnosis;

  return (
    <WaypointWindow
      open={open}
      onOpenChange={onOpenChange}
      variant="medium"
      title={`Authorize Safe Recovery · ${execution.displayNumber}`}
      description="Retries ONLY the failed step while skipping all previously completed operations to prevent duplicates."
      footer={
        <div className="flex items-center justify-end gap-2 w-full">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="af-navy-btn px-4 py-2 text-xs"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={
              isRetrying ||
              !diag.canSafeRetry ||
              (diag.requiresConfirmation && !confirmed) ||
              reason.trim().length < 3
            }
            onClick={() => onConfirmRetry(reason.trim(), confirmed)}
            className="af-brass-btn px-5 py-2 text-xs"
            data-confirm-safe-retry-btn="true"
          >
            {isRetrying ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
            <span>Retry failed step</span>
          </button>
        </div>
      }
    >
      <div className="space-y-3 text-xs text-[#15223b]">
        {!diag.canSafeRetry && (
          <div className="rounded-lg bg-rose-50 border border-rose-400 p-3 text-rose-950 flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold">Retry currently blocked by safety guardrails</div>
              <p className="mt-0.5">{diag.retryBlockedReason}</p>
            </div>
          </div>
        )}

        <div className="rounded-lg bg-[#fdfbf6] border border-[#cbb68d] p-3.5 space-y-1.5">
          <p><strong>Original issue:</strong> {diag.title}</p>
          <p><strong>Duplicate protection:</strong> All previously completed operations on Run {execution.displayNumber} will be skipped.</p>
          {diag.downstreamWarning && <p><strong>Downstream impact:</strong> {diag.downstreamWarning}</p>}
        </div>

        <label className="block space-y-1">
          <span className="font-bold text-[#1d2d4a]">Audit reason for recovery (recorded with your name &amp; timestamp)</span>
          <input
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="awp-ivory-input w-full py-1.5"
          />
        </label>

        {diag.requiresConfirmation && (
          <label className="flex items-start gap-2 cursor-pointer rounded bg-amber-50 border border-amber-300 p-2.5">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
              className="mt-0.5 accent-[#142c52]"
            />
            <span>
              I confirm this external communication step did not already deliver and authorize retrying it once.
            </span>
          </label>
        )}
      </div>
    </WaypointWindow>
  );
}
