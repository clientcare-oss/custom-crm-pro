import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  EyeOff,
  FileText,
  History,
  MessageSquareQuote,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";

interface BlueprintConcernWalkthroughProps {
  studentContactId: number;
  studentName: string;
  onWorkspaceSynced?: () => void;
}

const EVIDENCE_BADGE: Record<string, { label: string; cls: string }> = {
  answered: { label: "Answered in Records", cls: "bg-emerald-950/70 text-emerald-300 border-emerald-700/50" },
  partial: { label: "Partial Answer · Gap Remains", cls: "bg-amber-950/70 text-amber-300 border-amber-700/50" },
  conflicting: { label: "Conflicting Evidence", cls: "bg-rose-950/70 text-rose-300 border-rose-700/50" },
  missing_evidence: { label: "Missing Evidence", cls: "bg-rose-950/70 text-rose-300 border-rose-700/50" },
  unanswered: { label: "Not Yet Checked", cls: "bg-slate-800 text-slate-300 border-slate-700" },
};

const PARENT_DECISION_BADGE: Record<string, { label: string; cls: string }> = {
  pending_discussion: { label: "For Discussion", cls: "bg-sky-950/70 text-sky-300 border-sky-700/50" },
  confirmed: { label: "Parent Confirmed", cls: "bg-emerald-950/70 text-emerald-300 border-emerald-700/50" },
  corrected_and_confirmed: {
    label: "Parent Corrected & Confirmed",
    cls: "bg-emerald-950/70 text-emerald-200 border-emerald-500/60",
  },
  deferred: { label: "Deferred", cls: "bg-amber-950/70 text-amber-300 border-amber-700/50" },
  declined: { label: "Parent Doesn't Want", cls: "bg-slate-800 text-slate-400 border-slate-700" },
};

function stripInternalLabels(text: string): string {
  return String(text || "")
    .replace(
      /\b(Crofty|AI[- ]generated|AI[- ]prepared|LLM|human[- ]verified|automated\s+pipeline|local\s+worker|QA\s+exception)\b/gi,
      ""
    )
    .replace(/\s{2,}/g, " ")
    .trim();
}

export function BlueprintConcernWalkthrough({
  studentContactId,
  studentName,
  onWorkspaceSynced,
}: BlueprintConcernWalkthroughProps) {
  const [activeIdx, setActiveIdx] = useState(0);
  const [parentPresentationMode, setParentPresentationMode] = useState(false);
  const [showRevisions, setShowRevisions] = useState(false);
  const [correctionDraft, setCorrectionDraft] = useState("");
  const [confirmedAskDraft, setConfirmedAskDraft] = useState("");
  const [priorityDraft, setPriorityDraft] = useState("");
  const [noteDraft, setNoteDraft] = useState("");

  const threadsQuery = trpc.recordsReviewEngine.listConcernThreads.useQuery(
    { studentContactId },
    { enabled: studentContactId > 0 }
  );

  const recordDecisionMutation =
    trpc.recordsReviewEngine.recordBlueprintConcernDecision.useMutation({
      onSuccess: () => {
        toast.success("Parent decision captured and synced to Written Request & Meeting Runner");
        void threadsQuery.refetch();
        onWorkspaceSynced?.();
      },
      onError: (err) => toast.error(err.message || "Failed to save Blueprint decision"),
    });

  const verifyAdvocateMutation =
    trpc.recordsReviewEngine.verifyConcernAsAdvocate.useMutation({
      onSuccess: () => {
        toast.success("Advocate verification recorded (separate from parent agreement)");
        void threadsQuery.refetch();
      },
      onError: (err) => toast.error(err.message || "Failed to record advocate verification"),
    });

  const items = threadsQuery.data?.items ?? [];
  const safeIdx = Math.min(activeIdx, Math.max(0, items.length - 1));
  const current = items[safeIdx] ?? null;
  const thread = current?.thread ?? null;

  useEffect(() => {
    if (!thread) return;
    setCorrectionDraft(thread.parentCorrectionText || "");
    setConfirmedAskDraft(
      thread.parentConfirmedWrittenRequest || thread.proposedWrittenRequest || ""
    );
    setPriorityDraft(thread.parentPriorityRank != null ? String(thread.parentPriorityRank) : "");
    setNoteDraft(thread.parentDecisionNote || "");
  }, [thread?.concernId, thread?.updatedAt]);

  if (threadsQuery.isLoading) {
    return (
      <div className="rounded-xl border border-[#3A2C18] bg-[#05142B]/90 p-6 text-center text-sm text-[#C6B697]">
        Loading {studentName}&apos;s tracked parent concerns...
      </div>
    );
  }

  if (!current || !thread) {
    return (
      <div className="rounded-xl border border-[#3A2C18] bg-[#05142B]/90 p-6 text-center space-y-2">
        <p className="font-serif text-base font-bold text-[#FFF4D4]">
          No Tracked Parent Concerns Yet for {studentName}
        </p>
        <p className="text-xs text-[#C6B697]">
          Capture a parent concern in Station 01 / Station 03 of Records Review Engine or run Full
          Review to walk through concerns one at a time here.
        </p>
      </div>
    );
  }

  const evBadge = EVIDENCE_BADGE[thread.evidenceStatus] || EVIDENCE_BADGE.unanswered;
  const decBadge =
    PARENT_DECISION_BADGE[thread.parentDecisionStatus] ||
    PARENT_DECISION_BADGE.pending_discussion;

  const whatWeFoundText = [thread.whatRecordsShow, thread.whatRemainsUnknown]
    .filter((s) => s.trim().length > 0)
    .join(" ");

  const submitDecision = (
    decision: "confirmed" | "corrected_and_confirmed" | "deferred" | "declined"
  ) => {
    const parsedPriority =
      priorityDraft.trim() && Number.isFinite(Number(priorityDraft))
        ? Math.max(1, Math.min(50, Math.round(Number(priorityDraft))))
        : null;
    recordDecisionMutation.mutate({
      studentContactId,
      concernId: thread.concernId,
      decision,
      parentCorrectionText: correctionDraft.trim() || undefined,
      confirmedWrittenRequest:
        decision === "corrected_and_confirmed" && correctionDraft.trim() !== thread.parentCorrectionText
          ? undefined // Let backend derive targeted wording unless advocate explicitly customized it after correction
          : confirmedAskDraft.trim() || undefined,
      priorityRank: parsedPriority,
      note: noteDraft.trim() || undefined,
    });
  };

  return (
    <div className="rounded-2xl border border-[#3A2C18] bg-[#05142B]/95 p-5 shadow-[0_10px_30px_rgba(0,0,0,0.85)] space-y-4">
      {/* Top Stepper & Parent Presentation Mode Switch */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#3A2C18]/80 pb-3">
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-[#020A17] border border-[#C5A059]/60 text-[#FFE394]">
            {thread.concernCode}
          </span>
          <h3 className="font-serif text-lg font-bold text-[#FFF4D4]">
            Concern {safeIdx + 1} of {items.length}: {current.concern.title}
          </h3>
          <Badge variant="outline" className={`text-[11px] ${decBadge.cls}`}>
            {decBadge.label}
          </Badge>
          {!parentPresentationMode && (
            <Badge variant="outline" className={`text-[11px] ${evBadge.cls}`}>
              {evBadge.label}
            </Badge>
          )}
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => setParentPresentationMode((p) => !p)}
            className="h-8 px-3 text-xs border-[#3A2C18] bg-[#020A17] text-[#FFE394] hover:bg-[#07162B] cursor-pointer gap-1.5"
          >
            {parentPresentationMode ? (
              <>
                <EyeOff className="w-3.5 h-3.5" />
                <span>Exit Parent View</span>
              </>
            ) : (
              <>
                <Eye className="w-3.5 h-3.5" />
                <span>Parent Presentation View</span>
              </>
            )}
          </Button>
          <div className="flex items-center gap-1">
            <Button
              size="sm"
              variant="outline"
              disabled={safeIdx <= 0}
              onClick={() => setActiveIdx((i) => Math.max(0, i - 1))}
              className="h-8 w-8 p-0 border-[#3A2C18] bg-[#020A17] text-[#D8C7A5] cursor-pointer"
              aria-label="Previous concern"
            >
              <ChevronLeft className="w-4 h-4" />
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={safeIdx >= items.length - 1}
              onClick={() => setActiveIdx((i) => Math.min(items.length - 1, i + 1))}
              className="h-8 w-8 p-0 border-[#3A2C18] bg-[#020A17] text-[#D8C7A5] cursor-pointer"
              aria-label="Next concern"
            >
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        </div>
      </div>

      {/* Reopened / Conflicting Alert (Advocate View Only) */}
      {!parentPresentationMode && thread.reopenedForReview && (
        <div className="rounded-lg border border-amber-500/50 bg-amber-950/35 px-3.5 py-2.5 text-xs text-amber-200 flex items-start gap-2">
          <RefreshCw className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div>
            <strong>Reopened for Review:</strong> {thread.reopenedReason}
          </div>
        </div>
      )}

      {/* THE 4 CONNECTED PARENT-FACING BLUEPRINT CARDS */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {/* 1. YOUR WORDS */}
        <div className="rounded-xl border border-[#3A2C18] bg-[#020A17]/90 p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#DFBE77] flex items-center gap-1.5">
              <MessageSquareQuote className="w-3.5 h-3.5" />
              1. Your words
            </span>
            <span className="text-[10px] text-[#A69371]">
              {thread.originalSourceLabel}
              {!parentPresentationMode &&
                ` · ${thread.originalAttributionKind.replace(/_/g, " ")}`}
            </span>
          </div>
          <p className="font-serif text-[15px] leading-relaxed text-[#FFF4D4]">
            “{thread.originalWords}”
          </p>
          {thread.parentCorrectionText && (
            <div className="rounded-lg border border-emerald-700/50 bg-emerald-950/30 p-2.5 text-xs text-emerald-200">
              <strong className="text-emerald-300">Your clarification: </strong>“
              {thread.parentCorrectionText}”
            </div>
          )}
        </div>

        {/* 2. WHAT WE CHECKED */}
        <div className="rounded-xl border border-[#3A2C18] bg-[#020A17]/90 p-4 space-y-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#DFBE77] flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5" />
            2. What we checked
          </span>
          <p className="text-sm leading-relaxed text-[#E5DAC2]">
            {stripInternalLabels(thread.whatWeChecked) ||
              "We reviewed the student records currently on file for this question."}
          </p>
          {thread.evidenceLinks.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {thread.evidenceLinks.map((ev) => (
                <span
                  key={ev.id}
                  className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#07162B] border border-[#3A2C18] text-[#C6B697]"
                >
                  {ev.locator}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* 3. WHAT WE FOUND OR STILL NEED */}
        <div className="rounded-xl border border-[#3A2C18] bg-[#020A17]/90 p-4 space-y-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#DFBE77] flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5" />
            3. What we found or still need
          </span>
          <p className="text-sm leading-relaxed text-[#E5DAC2]">
            {stripInternalLabels(whatWeFoundText) ||
              "Additional school records are needed to answer this question directly."}
          </p>
          {thread.conflictingAccounts.length > 0 && (
            <div className="space-y-1.5 pt-1">
              {thread.conflictingAccounts.map((side, i) => (
                <div
                  key={i}
                  className="rounded border border-rose-800/45 bg-rose-950/25 px-2.5 py-1.5 text-xs text-rose-200"
                >
                  <strong>{side.side}:</strong> {side.summary}{" "}
                  <span className="text-[10px] text-rose-300/80">[{side.locator}]</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 4. WHAT YOU WANT TO ASK */}
        <div className="rounded-xl border border-[#C5A059]/60 bg-[#07162B]/90 p-4 space-y-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#FFE394] flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" />
            4. What you want to ask
          </span>
          <p className="text-sm font-semibold leading-relaxed text-[#FFF4D4]">
            {stripInternalLabels(
              thread.parentDecisionStatus === "confirmed" ||
                thread.parentDecisionStatus === "corrected_and_confirmed"
                ? thread.parentConfirmedWrittenRequest || thread.parentConfirmedQuestion
                : thread.proposedBlueprintQuestion || thread.proposedWrittenRequest
            )}
          </p>
          {thread.smallestUsefulRequest && (
            <p className="text-xs text-[#C6B697]">
              <strong>Suggested next request: </strong>
              {stripInternalLabels(thread.smallestUsefulRequest)}
            </p>
          )}
        </div>
      </div>

      {/* ADVOCATE-ONLY CAPTURE & SEPARATE HUMAN DECISION CONTROLS */}
      {!parentPresentationMode && (
        <div className="rounded-xl border border-[#3A2C18] bg-[#020A17]/80 p-4 space-y-3">
          {/* Crofty Attribution (Internal Only) */}
          {thread.croftyProposedInterpretation && (
            <div className="text-xs text-[#A69371] border-b border-[#3A2C18]/60 pb-2">
              <strong className="text-[#DFBE77]">Crofty Proposed Reading (Internal): </strong>
              {thread.croftyProposedInterpretation}
              {thread.advocateInterpretation && (
                <span className="ml-2 text-[#FFF4D4]">
                  · <strong>Advocate Edit:</strong> {thread.advocateInterpretation}
                </span>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#C6B697] mb-1">
                Parent Correction / Exact Clarification (Preserves Original Words)
              </label>
              <Textarea
                value={correctionDraft}
                onChange={(e) => setCorrectionDraft(e.target.value)}
                rows={2}
                placeholder='e.g. "Starting is the hard part. Once he starts, he finishes."'
                className="bg-[#05142B] border-[#3A2C18] text-xs text-[#FFF4D4]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#C6B697] mb-1">
                Written Request Wording (Carried Into PCS &amp; Meeting Runner)
              </label>
              <Textarea
                value={confirmedAskDraft}
                onChange={(e) => setConfirmedAskDraft(e.target.value)}
                rows={2}
                placeholder="Parent-confirmed wording for the IEP request..."
                className="bg-[#05142B] border-[#3A2C18] text-xs text-[#FFF4D4]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <Input
                type="number"
                min={1}
                max={50}
                value={priorityDraft}
                onChange={(e) => setPriorityDraft(e.target.value)}
                placeholder="Priority #"
                className="h-8 w-24 bg-[#05142B] border-[#3A2C18] text-xs text-[#FFF4D4]"
              />
              <Button
                size="sm"
                disabled={recordDecisionMutation.isPending}
                onClick={() =>
                  submitDecision(
                    correctionDraft.trim() ? "corrected_and_confirmed" : "confirmed"
                  )
                }
                className="h-8 px-3 text-xs font-bold bg-gradient-to-r from-[#DFBE77] via-[#C5A059] to-[#9E7D3B] text-[#07162B] cursor-pointer gap-1.5"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>
                  {correctionDraft.trim()
                    ? "Save Parent Correction & Confirm Ask"
                    : "Parent Confirms Ask"}
                </span>
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={recordDecisionMutation.isPending}
                onClick={() => submitDecision("deferred")}
                className="h-8 px-3 text-xs border-[#3A2C18] bg-[#05142B] text-[#D8C7A5] cursor-pointer gap-1"
              >
                <Clock className="w-3.5 h-3.5" />
                <span>Defer</span>
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={recordDecisionMutation.isPending}
                onClick={() => submitDecision("declined")}
                className="h-8 px-3 text-xs border-rose-800/60 bg-rose-950/30 text-rose-200 cursor-pointer"
              >
                Parent Doesn&apos;t Want
              </Button>
            </div>

            {/* Separate Human Advocate Verification & Revision Trail */}
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={verifyAdvocateMutation.isPending}
                onClick={() =>
                  verifyAdvocateMutation.mutate({
                    studentContactId,
                    concernId: thread.concernId,
                    status:
                      thread.advocateVerificationStatus === "verified"
                        ? "needs_revision"
                        : "verified",
                  })
                }
                className={`h-8 px-3 text-xs cursor-pointer gap-1.5 ${
                  thread.advocateVerificationStatus === "verified"
                    ? "border-emerald-600/60 bg-emerald-950/40 text-emerald-200"
                    : "border-[#3A2C18] bg-[#05142B] text-[#D8C7A5]"
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>
                  {thread.advocateVerificationStatus === "verified"
                    ? "Advocate Verified"
                    : "Verify as Advocate"}
                </span>
              </Button>

              <Button
                size="sm"
                variant="ghost"
                onClick={() => setShowRevisions((s) => !s)}
                className="h-8 px-2.5 text-xs text-[#C6B697] hover:text-[#FFF4D4] cursor-pointer gap-1"
              >
                <History className="w-3.5 h-3.5" />
                <span>History ({thread.revisions.length})</span>
              </Button>
            </div>
          </div>

          {/* Revision History Drawer */}
          {showRevisions && (
            <div className="mt-2 rounded-lg border border-[#3A2C18] bg-[#05142B] p-3 space-y-1.5 max-h-48 overflow-y-auto">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#A69371]">
                Append-Only Concern Revision History (4 Independent Decision Axes)
              </div>
              {thread.revisions.map((rev) => (
                <div
                  key={rev.id}
                  className="text-xs text-[#D8C7A5] border-b border-[#3A2C18]/40 pb-1 last:border-b-0"
                >
                  <span className="font-mono text-[10px] text-[#DFBE77] mr-1.5">
                    v{rev.revisionNumber} · {rev.eventType}
                  </span>
                  <span className="text-[#FFF4D4]">{rev.summary}</span>
                  <span className="text-[10px] text-[#A69371] ml-1.5">
                    — {rev.actorName} ({new Date(rev.createdAt).toLocaleDateString()})
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
