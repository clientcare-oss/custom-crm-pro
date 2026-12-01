import React, { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { toast } from "sonner";
import {
  CalendarClock,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Loader2,
  Pause,
  Play,
  Save,
  Search,
  Send,
  SlidersHorizontal,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import { trpc } from "@/lib/trpc";

interface FollowUpAutomationsModalProps {
  open: boolean;
  onClose: () => void;
  familyLabel: string;
  contactId: number | null;
  initialJobs?: any[];
  onRefresh: () => void;
}

interface EditableStepDraft {
  type: "email" | "task" | "file";
  title: string;
  delayValue: number;
  delayUnit: string;
  delayAnchor: string;
  config: Record<string, any>;
}

function toLocalDateInput(iso?: string | null): string {
  const dt = iso ? new Date(iso) : new Date(Date.now() + 86400000);
  if (Number.isNaN(dt.getTime())) return new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function toLocalTimeInput(iso?: string | null): string {
  const dt = iso ? new Date(iso) : new Date();
  if (Number.isNaN(dt.getTime())) return "10:00";
  const hh = String(dt.getHours()).padStart(2, "0");
  const mm = String(dt.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

function formatReadableDateTime(raw?: string | null): string {
  if (!raw) return "Not scheduled";
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return String(raw);
  return `${dt.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  })} · ${dt.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  })}`;
}

function isFollowUpRelevantRule(rule: { name?: string; description?: string; triggerEvent?: string }): boolean {
  const text = `${rule.name || ""} ${rule.description || ""} ${rule.triggerEvent || ""}`.toLowerCase();
  return /follow|lead|inquiry|discovery|no.?answer|hold|resched|decision|enroll|intake/.test(text);
}

const JOB_STATUS_STYLES: Record<string, { label: string; className: string }> = {
  queued: { label: "Queued", className: "border-[#c5a059]/60 bg-[#1a2944] text-[#ffe394]" },
  held_paused: { label: "Paused", className: "border-amber-500/60 bg-amber-950/50 text-amber-200" },
  held_overdue: { label: "Overdue Hold", className: "border-rose-500/60 bg-rose-950/50 text-rose-200" },
  processing: { label: "Sending", className: "border-sky-400/60 bg-sky-950/50 text-sky-200" },
  completed: { label: "Sent", className: "border-emerald-500/50 bg-emerald-950/40 text-emerald-200" },
  canceled: { label: "Canceled", className: "border-slate-500/40 bg-slate-900/60 text-slate-400" },
  skipped: { label: "Skipped", className: "border-slate-500/40 bg-slate-900/60 text-slate-400" },
  failed: { label: "Failed", className: "border-rose-500/60 bg-rose-950/60 text-rose-200" },
};

export function FollowUpAutomationsModal({
  open,
  onClose,
  familyLabel,
  contactId,
  initialJobs = [],
  onRefresh,
}: FollowUpAutomationsModalProps) {
  const [, setLocation] = useLocation();
  const [activeTab, setActiveTab] = useState<"queue" | "rules">("queue");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedAutoToRun, setSelectedAutoToRun] = useState<string>("");
  const [rescheduleJobId, setRescheduleJobId] = useState<number | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState("");
  const [rescheduleTime, setRescheduleTime] = useState("10:00");
  const [expandedRuleId, setExpandedRuleId] = useState<number | null>(null);
  const [stepDrafts, setStepDrafts] = useState<Record<number, EditableStepDraft[]>>({});

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const utils = trpc.useUtils();

  const automationsQuery = trpc.automations.list.useQuery(undefined, {
    enabled: open,
  });

  const jobsQuery = trpc.automations.listJobs.useQuery(
    { contactId: contactId ?? undefined, limit: 50 },
    { enabled: open && Boolean(contactId) }
  );

  const syncAll = () => {
    utils.automations.list.invalidate();
    utils.automations.listJobs.invalidate();
    onRefresh();
  };

  const rescheduleMutation = trpc.automations.rescheduleJob.useMutation({
    onSuccess: () => {
      toast.success("Automation step rescheduled");
      setRescheduleJobId(null);
      syncAll();
    },
    onError: (err) => toast.error(err.message || "Could not reschedule automation step"),
  });

  const sendNowMutation = trpc.automations.resolveHeldJob.useMutation({
    onSuccess: () => {
      toast.success("Automation step executed");
      syncAll();
    },
    onError: (err) => toast.error(err.message || "Could not send automation step now"),
  });

  const cancelJobMutation = trpc.automations.cancelJob.useMutation({
    onSuccess: () => {
      toast.success("Queued automation step canceled");
      syncAll();
    },
    onError: (err) => toast.error(err.message || "Could not cancel automation step"),
  });

  const toggleActiveMutation = trpc.automations.toggleActive.useMutation({
    onSuccess: (updated: any) => {
      toast.success(
        updated?.isActive ? `Activated "${updated.name}"` : `Paused "${updated?.name || "automation"}"`
      );
      syncAll();
    },
    onError: (err) => toast.error(err.message || "Could not update automation state"),
  });

  const saveRuleMutation = trpc.automations.save.useMutation({
    onSuccess: (saved: any) => {
      toast.success(`Saved adjustments to "${saved?.name || "automation"}"`);
      syncAll();
    },
    onError: (err) => toast.error(err.message || "Could not save automation rule"),
  });

  const enrollAutomationMutation = trpc.automations.simulate.useMutation({
    onSuccess: () => {
      toast.success(`Queued follow-up automation for ${familyLabel}`);
      setSelectedAutoToRun("");
      syncAll();
    },
    onError: (err) => toast.error(err.message || "Could not enroll lead in automation"),
  });

  const jobs = useMemo(() => {
    const live = Array.isArray(jobsQuery.data) ? jobsQuery.data : [];
    const source = live.length > 0 || jobsQuery.isFetched ? live : initialJobs;
    return [...source].sort((a: any, b: any) => {
      const aActive = ["queued", "held_paused", "held_overdue", "processing"].includes(a.status);
      const bActive = ["queued", "held_paused", "held_overdue", "processing"].includes(b.status);
      if (aActive !== bActive) return aActive ? -1 : 1;
      return new Date(a.scheduledFor || 0).getTime() - new Date(b.scheduledFor || 0).getTime();
    });
  }, [jobsQuery.data, jobsQuery.isFetched, initialJobs]);

  const activeJobsCount = useMemo(
    () =>
      jobs.filter((j: any) =>
        ["queued", "held_paused", "held_overdue", "processing"].includes(String(j.status || ""))
      ).length,
    [jobs]
  );

  const sortedRules = useMemo(() => {
    const list: any[] = Array.isArray(automationsQuery.data) ? automationsQuery.data : [];
    const q = searchQuery.trim().toLowerCase();
    const filtered = q
      ? list.filter((r) =>
          `${r.name || ""} ${r.description || ""} ${r.triggerEvent || ""}`.toLowerCase().includes(q)
        )
      : list;
    return [...filtered].sort((a, b) => {
      const relDiff = Number(isFollowUpRelevantRule(b)) - Number(isFollowUpRelevantRule(a));
      if (relDiff !== 0) return relDiff;
      const activeDiff = Number(Boolean(b.isActive)) - Number(Boolean(a.isActive));
      if (activeDiff !== 0) return activeDiff;
      return String(a.name || "").localeCompare(String(b.name || ""));
    });
  }, [automationsQuery.data, searchQuery]);

  const activeAutomationsForEnroll = useMemo(
    () => sortedRules.filter((r) => Boolean(r.isActive)),
    [sortedRules]
  );

  const openRescheduleEditor = (job: any) => {
    setRescheduleJobId(job.id);
    setRescheduleDate(toLocalDateInput(job.scheduledFor));
    setRescheduleTime(toLocalTimeInput(job.scheduledFor));
  };

  const handleConfirmReschedule = (jobId: number) => {
    const dt = new Date(`${rescheduleDate}T${rescheduleTime}:00`);
    if (Number.isNaN(dt.getTime())) {
      toast.error("Please select a valid date and time");
      return;
    }
    rescheduleMutation.mutate({ jobId, scheduledFor: dt.toISOString() });
  };

  const toggleExpandRule = (rule: any) => {
    if (expandedRuleId === rule.id) {
      setExpandedRuleId(null);
      return;
    }
    setExpandedRuleId(rule.id);
    setStepDrafts((prev) => ({
      ...prev,
      [rule.id]: (Array.isArray(rule.steps) ? rule.steps : []).map((s: any) => ({
        type: s.type === "task" || s.type === "file" ? s.type : "email",
        title: String(s.title || "Follow-up step"),
        delayValue: Number(s.delayValue ?? 0),
        delayUnit: String(s.delayUnit || "days"),
        delayAnchor: String(s.delayAnchor || "after_trigger"),
        config: { ...(s.config || {}) },
      })),
    }));
  };

  const updateStepDraft = (
    ruleId: number,
    index: number,
    patch: Partial<EditableStepDraft> & { emailSubject?: string }
  ) => {
    setStepDrafts((prev) => {
      const rows = [...(prev[ruleId] || [])];
      const current = rows[index];
      if (!current) return prev;
      const nextConfig =
        patch.emailSubject !== undefined
          ? { ...current.config, emailSubject: patch.emailSubject }
          : current.config;
      rows[index] = {
        ...current,
        ...(patch.title !== undefined ? { title: patch.title } : {}),
        ...(patch.delayValue !== undefined ? { delayValue: patch.delayValue } : {}),
        ...(patch.delayUnit !== undefined ? { delayUnit: patch.delayUnit } : {}),
        config: nextConfig,
      };
      return { ...prev, [ruleId]: rows };
    });
  };

  const handleSaveRuleSteps = (rule: any) => {
    const steps = stepDrafts[rule.id];
    if (!steps || steps.length === 0) return;
    saveRuleMutation.mutate({
      id: rule.id,
      name: rule.name,
      description: rule.description || "",
      triggerEvent: rule.triggerEvent,
      isActive: Boolean(rule.isActive),
      triggerConfig: rule.triggerConfig,
      steps,
    });
  };

  const handleEnrollFamily = () => {
    const autoId = Number(selectedAutoToRun);
    if (!contactId || !autoId) return;
    enrollAutomationMutation.mutate({
      automationId: autoId,
      contactId,
      dryRun: false,
    });
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Manage Follow-Up Automations"
      data-testid="follow-up-manage-automations-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-[#c5a059]/60 bg-[#05142B] text-[#f4e6c4] shadow-[0_24px_64px_rgba(0,0,0,0.92),inset_0_1px_1px_rgba(255,255,255,0.08)]">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#3A2C18] bg-[#030D1A]/90 px-5 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#c5a059]/50 bg-[#0c203e] text-[#ffe394]">
              <SlidersHorizontal className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2
                className="truncate text-lg font-bold text-[#FFF4D4]"
                style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
              >
                Manage Automations
              </h2>
              <p className="truncate text-xs text-[#C6B697]">
                Quick-adjust queued follow-ups & timing for {familyLabel}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="fup-open-full-automations-btn"
              onClick={() => {
                onClose();
                setLocation("/automations");
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#c5a059]/50 bg-[#0b1d38] px-3 py-1.5 text-xs font-semibold text-[#ffe394] transition hover:border-[#ffe394] hover:bg-[#122b50] cursor-pointer"
            >
              <span>Full Automations Studio</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Manage Automations"
              className="rounded-lg border border-[#3A2C18] bg-[#020A17] p-1.5 text-[#C6B697] transition hover:border-[#c5a059]/60 hover:text-[#FFF4D4] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Mode Tabs */}
        <div className="flex items-center gap-2 border-b border-[#3A2C18]/80 bg-[#041024] px-5 py-2.5">
          <button
            type="button"
            data-testid="fup-auto-tab-queue"
            onClick={() => setActiveTab("queue")}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
              activeTab === "queue"
                ? "border border-[#FFE394]/50 bg-gradient-to-r from-[#DFBE77] via-[#C5A059] to-[#9E7D3B] text-[#07162B] shadow"
                : "border border-[#3A2C18] bg-[#020A17] text-[#D8C7A5] hover:border-[#c5a059]/50 hover:text-[#FFF4D4]"
            }`}
          >
            <Clock className="h-3.5 w-3.5" />
            <span>This Family&apos;s Queue</span>
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                activeTab === "queue"
                  ? "bg-[#07162B]/20 text-[#07162B]"
                  : "bg-[#122544] text-[#ffe394]"
              }`}
            >
              {activeJobsCount}
            </span>
          </button>

          <button
            type="button"
            data-testid="fup-auto-tab-rules"
            onClick={() => setActiveTab("rules")}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
              activeTab === "rules"
                ? "border border-[#FFE394]/50 bg-gradient-to-r from-[#DFBE77] via-[#C5A059] to-[#9E7D3B] text-[#07162B] shadow"
                : "border border-[#3A2C18] bg-[#020A17] text-[#D8C7A5] hover:border-[#c5a059]/50 hover:text-[#FFF4D4]"
            }`}
          >
            <Zap className="h-3.5 w-3.5" />
            <span>Adjust Automation Rules</span>
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {activeTab === "queue" ? (
            <>
              {/* Quick Enroll / Start Sequence for this Lead */}
              <div className="rounded-lg border border-[#3A2C18] bg-[#020A17]/85 p-3.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#C5A059] mb-2">
                  Quick-Run Follow-Up Sequence for {familyLabel}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={selectedAutoToRun}
                    onChange={(e) => setSelectedAutoToRun(e.target.value)}
                    disabled={!contactId || automationsQuery.isLoading}
                    className="flex-1 min-w-[220px] rounded-lg border border-[#3A2C18] bg-[#07162B] px-3 py-2 text-xs text-[#FFF4D4] focus:border-[#C5A059] focus:outline-none"
                  >
                    <option value="">
                      {automationsQuery.isLoading
                        ? "Loading active automations..."
                        : "Select an active automation to start now..."}
                    </option>
                    {activeAutomationsForEnroll.map((auto: any) => (
                      <option key={auto.id} value={String(auto.id)}>
                        {auto.name} ({Array.isArray(auto.steps) ? auto.steps.length : 0} steps)
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!contactId || !selectedAutoToRun || enrollAutomationMutation.isPending}
                    onClick={handleEnrollFamily}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#FFE394]/50 bg-gradient-to-r from-[#DFBE77] via-[#C5A059] to-[#9E7D3B] px-3.5 py-2 text-xs font-bold text-[#07162B] shadow disabled:opacity-45 cursor-pointer"
                  >
                    {enrollAutomationMutation.isPending ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Play className="h-3.5 w-3.5" />
                    )}
                    <span>Start Sequence</span>
                  </button>
                </div>
                {!contactId && (
                  <p className="mt-1.5 text-[11px] text-[#A69371]">
                    Link a parent contact to this lead to enroll or reschedule automated queue steps.
                  </p>
                )}
              </div>

              {/* Queued / Recent Jobs List */}
              {jobsQuery.isLoading && jobs.length === 0 ? (
                <div className="flex items-center justify-center py-10 text-xs text-[#C6B697]">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#C5A059]" />
                  Loading scheduled automations...
                </div>
              ) : jobs.length === 0 ? (
                <div className="rounded-lg border border-[#3A2C18]/70 bg-[#020A17]/60 px-4 py-8 text-center">
                  <p className="text-sm font-semibold text-[#FFF4D4]">
                    No queued automation steps for this family yet
                  </p>
                  <p className="mt-1 text-xs text-[#A69371]">
                    Start a follow-up sequence above or switch to &ldquo;Adjust Automation Rules&rdquo; to
                    configure automatic delays and triggers.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {jobs.map((job: any) => {
                    const statusMeta = JOB_STATUS_STYLES[job.status] || {
                      label: String(job.status || "Pending"),
                      className: "border-[#3A2C18] bg-[#07162B] text-[#C6B697]",
                    };
                    const isMutable = ["queued", "held_paused", "held_overdue"].includes(job.status);
                    const isEditingDate = rescheduleJobId === job.id;

                    return (
                      <div
                        key={job.id}
                        className="rounded-lg border border-[#3A2C18] bg-[#020A17]/85 p-3.5 transition hover:border-[#c5a059]/45"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-serif text-sm font-bold text-[#FFF4D4]">
                                {job.stepTitle || `Step #${job.stepNumber || 1}`}
                              </span>
                              <span
                                className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${statusMeta.className}`}
                              >
                                {statusMeta.label}
                              </span>
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#C6B697]">
                              <span>{job.automationName || "Follow-Up Sequence"}</span>
                              <span className="text-[#FFE394]">
                                {formatReadableDateTime(job.scheduledFor)}
                              </span>
                            </div>
                          </div>

                          {isMutable && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  isEditingDate ? setRescheduleJobId(null) : openRescheduleEditor(job)
                                }
                                className="inline-flex items-center gap-1 rounded-md border border-[#3A2C18] bg-[#07162B] px-2.5 py-1 text-[11px] font-semibold text-[#FFE394] hover:border-[#C5A059] cursor-pointer"
                              >
                                <CalendarClock className="h-3.5 w-3.5" />
                                <span>Reschedule</span>
                              </button>
                              <button
                                type="button"
                                disabled={sendNowMutation.isPending}
                                onClick={() =>
                                  sendNowMutation.mutate({ jobId: job.id, action: "send_now" })
                                }
                                className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-950/40 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-900/50 cursor-pointer"
                              >
                                <Send className="h-3 w-3" />
                                <span>Send Now</span>
                              </button>
                              <button
                                type="button"
                                disabled={cancelJobMutation.isPending}
                                onClick={() =>
                                  cancelJobMutation.mutate({
                                    jobId: job.id,
                                    reason: "Canceled from Follow-Up Desk Manage Automations",
                                  })
                                }
                                className="inline-flex items-center gap-1 rounded-md border border-rose-500/40 bg-rose-950/40 px-2 py-1 text-[11px] font-semibold text-rose-200 hover:bg-rose-900/50 cursor-pointer"
                                title="Cancel this queued step"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          )}
                        </div>

                        {isEditingDate && (
                          <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-[#3A2C18]/70 pt-3">
                            <div>
                              <label className="block text-[10px] uppercase tracking-wider text-[#A69371] mb-1">
                                New Date
                              </label>
                              <input
                                type="date"
                                value={rescheduleDate}
                                onChange={(e) => setRescheduleDate(e.target.value)}
                                className="rounded-md border border-[#3A2C18] bg-[#07162B] px-2.5 py-1.5 text-xs text-[#FFF4D4]"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] uppercase tracking-wider text-[#A69371] mb-1">
                                Time
                              </label>
                              <input
                                type="time"
                                value={rescheduleTime}
                                onChange={(e) => setRescheduleTime(e.target.value)}
                                className="rounded-md border border-[#3A2C18] bg-[#07162B] px-2.5 py-1.5 text-xs text-[#FFF4D4]"
                              />
                            </div>
                            <button
                              type="button"
                              disabled={rescheduleMutation.isPending}
                              onClick={() => handleConfirmReschedule(job.id)}
                              className="inline-flex items-center gap-1 rounded-md bg-gradient-to-r from-[#DFBE77] via-[#C5A059] to-[#9E7D3B] px-3 py-1.5 text-xs font-bold text-[#07162B] cursor-pointer"
                            >
                              {rescheduleMutation.isPending ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Check className="h-3.5 w-3.5" />
                              )}
                              <span>Save Time</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setRescheduleJobId(null)}
                              className="rounded-md border border-[#3A2C18] px-2.5 py-1.5 text-xs text-[#C6B697] hover:text-[#FFF4D4] cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          ) : (
            <>
              {/* Search Bar */}
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A69371]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter automations by name or trigger..."
                  className="w-full rounded-lg border border-[#3A2C18] bg-[#020A17] py-2 pl-9 pr-3 text-xs text-[#FFF4D4] placeholder:text-[#7E8EA8] focus:border-[#C5A059] focus:outline-none"
                />
              </div>

              {automationsQuery.isLoading ? (
                <div className="flex items-center justify-center py-10 text-xs text-[#C6B697]">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#C5A059]" />
                  Loading automation rules...
                </div>
              ) : sortedRules.length === 0 ? (
                <div className="rounded-lg border border-[#3A2C18]/70 bg-[#020A17]/60 px-4 py-8 text-center text-xs text-[#A69371]">
                  No matching automation rules found.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {sortedRules.map((rule: any) => {
                    const isExpanded = expandedRuleId === rule.id;
                    const drafts = stepDrafts[rule.id] || [];

                    return (
                      <div
                        key={rule.id}
                        className="rounded-lg border border-[#3A2C18] bg-[#020A17]/85 p-3.5 transition hover:border-[#c5a059]/45"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-serif text-sm font-bold text-[#FFF4D4]">
                                {rule.name}
                              </span>
                              <span className="rounded-full border border-[#3A2C18] bg-[#07162B] px-2 py-0.5 text-[10px] font-medium text-[#C6B697]">
                                {Array.isArray(rule.steps) ? rule.steps.length : 0} steps
                              </span>
                            </div>
                            {rule.description && (
                              <p className="mt-0.5 line-clamp-1 text-xs text-[#A69371]">
                                {rule.description}
                              </p>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={toggleActiveMutation.isPending}
                              onClick={() =>
                                toggleActiveMutation.mutate({
                                  id: rule.id,
                                  isActive: !rule.isActive,
                                })
                              }
                              className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                                rule.isActive
                                  ? "border-emerald-500/50 bg-emerald-950/50 text-emerald-200 hover:bg-emerald-900/50"
                                  : "border-amber-500/50 bg-amber-950/40 text-amber-200 hover:bg-amber-900/50"
                              }`}
                            >
                              {rule.isActive ? (
                                <>
                                  <Pause className="h-3 w-3" />
                                  <span>Active</span>
                                </>
                              ) : (
                                <>
                                  <Play className="h-3 w-3" />
                                  <span>Paused</span>
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => toggleExpandRule(rule)}
                              className="inline-flex items-center gap-1 rounded-md border border-[#3A2C18] bg-[#07162B] px-2.5 py-1 text-[11px] font-semibold text-[#FFE394] hover:border-[#C5A059] cursor-pointer"
                            >
                              <span>Adjust Steps</span>
                              {isExpanded ? (
                                <ChevronUp className="h-3.5 w-3.5" />
                              ) : (
                                <ChevronDown className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </div>
                        </div>

                        {isExpanded && (
                          <div className="mt-3 space-y-2.5 border-t border-[#3A2C18]/70 pt-3">
                            {drafts.map((step, idx) => (
                              <div
                                key={idx}
                                className="rounded-md border border-[#253b5e]/70 bg-[#07162B]/80 p-2.5 space-y-2"
                              >
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="rounded bg-[#112545] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#FFE394]">
                                    #{idx + 1} {step.type}
                                  </span>
                                  <input
                                    type="text"
                                    value={step.title}
                                    onChange={(e) =>
                                      updateStepDraft(rule.id, idx, { title: e.target.value })
                                    }
                                    className="flex-1 min-w-[160px] rounded border border-[#3A2C18] bg-[#020A17] px-2 py-1 text-xs text-[#FFF4D4]"
                                  />
                                  <div className="flex items-center gap-1">
                                    <span className="text-[11px] text-[#A69371]">Wait</span>
                                    <input
                                      type="number"
                                      min={0}
                                      value={step.delayValue}
                                      onChange={(e) =>
                                        updateStepDraft(rule.id, idx, {
                                          delayValue: Math.max(0, Number(e.target.value) || 0),
                                        })
                                      }
                                      className="w-16 rounded border border-[#3A2C18] bg-[#020A17] px-2 py-1 text-xs text-[#FFE394]"
                                    />
                                    <select
                                      value={step.delayUnit}
                                      onChange={(e) =>
                                        updateStepDraft(rule.id, idx, { delayUnit: e.target.value })
                                      }
                                      className="rounded border border-[#3A2C18] bg-[#020A17] px-2 py-1 text-xs text-[#FFF4D4]"
                                    >
                                      <option value="minutes">min</option>
                                      <option value="hours">hrs</option>
                                      <option value="days">days</option>
                                      <option value="weeks">wks</option>
                                    </select>
                                  </div>
                                </div>

                                {step.type === "email" && (
                                  <input
                                    type="text"
                                    placeholder="Email subject line..."
                                    value={String(step.config?.emailSubject || "")}
                                    onChange={(e) =>
                                      updateStepDraft(rule.id, idx, { emailSubject: e.target.value })
                                    }
                                    className="w-full rounded border border-[#3A2C18]/80 bg-[#020A17] px-2.5 py-1 text-xs text-[#D8C7A5] placeholder:text-[#6B7B96]"
                                  />
                                )}
                              </div>
                            ))}

                            <div className="flex justify-end pt-1">
                              <button
                                type="button"
                                disabled={saveRuleMutation.isPending}
                                onClick={() => handleSaveRuleSteps(rule)}
                                className="inline-flex items-center gap-1.5 rounded-md border border-[#FFE394]/50 bg-gradient-to-r from-[#DFBE77] via-[#C5A059] to-[#9E7D3B] px-3.5 py-1.5 text-xs font-bold text-[#07162B] shadow cursor-pointer"
                              >
                                {saveRuleMutation.isPending ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Save className="h-3.5 w-3.5" />
                                )}
                                <span>Save Rule Changes</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
