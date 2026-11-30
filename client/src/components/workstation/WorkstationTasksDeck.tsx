import React, { useMemo, useState } from "react";
import {
  ArrowUp,
  CheckSquare,
  Compass,
  ExternalLink,
  Loader2,
  Plus,
  Radar,
  Search,
  X,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { ScopedErrorBoundary } from "@/components/ScopedErrorBoundary";
import { EditTaskModal, type TaskEditPayload } from "@/components/EditTaskModal";
import {
  TaskDeleteRequestModal,
  type TaskToDeleteInfo,
} from "@/components/tasks/TaskDeleteRequestModal";
import {
  WorkstationInternalTaskRow,
  type WorkstationInternalTask,
  type WorkstationStudentTask,
} from "@/components/workstation/WorkstationTaskRow";
import { WorkstationStudentTaskRow } from "@/components/workstation/WorkstationStudentTaskRow";
import { WorkstationTaskComposer } from "@/components/workstation/WorkstationTaskComposer";

type ScopeFilter = "all" | "mine" | "general" | "cases";
type StatusFilter = "open" | "in_progress" | "attention" | "complete" | "all";

interface WorkstationTasksDeckProps {
  onScrollToBridge: () => void;
  onCloseDeck: () => void;
  onNavigate: (path: string) => void;
}

type UnifiedTaskItem =
  | { kind: "general"; task: WorkstationInternalTask; isComplete: boolean; isInProgress: boolean; isAttention: boolean; dueMs: number }
  | { kind: "case"; task: WorkstationStudentTask; isComplete: boolean; isInProgress: boolean; isAttention: boolean; dueMs: number };

function parseDueMs(raw: Date | string | null | undefined): number {
  if (!raw) return Number.MAX_SAFE_INTEGER;
  const t = new Date(raw).getTime();
  return Number.isNaN(t) ? Number.MAX_SAFE_INTEGER : t;
}

export function WorkstationTasksDeck({
  onScrollToBridge,
  onCloseDeck,
  onNavigate,
}: WorkstationTasksDeckProps) {
  const { user } = useAuth();
  const isStaff = Boolean(user && user.role !== "client");

  const [scopeFilter, setScopeFilter] = useState<ScopeFilter>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("open");
  const [searchQuery, setSearchQuery] = useState("");
  const [composerOpen, setComposerOpen] = useState(false);

  const [editPayload, setEditPayload] = useState<TaskEditPayload | null>(null);
  const [deleteRequestTask, setDeleteRequestTask] = useState<TaskToDeleteInfo | null>(null);

  const { data: rawInternalTasks = [], isLoading: loadingInternal } =
    trpc.internalTasks.list.useQuery(
      { status: "all" },
      { enabled: isStaff, refetchInterval: 30000 }
    );
  const { data: rawStudentTasks = [], isLoading: loadingStudent } =
    trpc.tasks.getAll.useQuery(undefined, {
      enabled: isStaff,
      refetchInterval: 30000,
    });
  const { data: teamUsers = [] } = trpc.internalTasks.getTeamUsers.useQuery(undefined, {
    enabled: isStaff,
  });
  const { data: projectsList = [] } = trpc.projects.list.useQuery(undefined, {
    enabled: isStaff,
  });
  const { data: pendingDeletions = [] } = trpc.internalTasks.listDeletionRequests.useQuery(
    { status: "pending" },
    { enabled: isStaff }
  );

  const pendingGeneralIds = useMemo(() => {
    const ids = new Set<number>();
    for (const r of pendingDeletions as Array<{ taskId?: number; taskType?: string }>) {
      if (r.taskType === "general" && typeof r.taskId === "number") ids.add(r.taskId);
    }
    return ids;
  }, [pendingDeletions]);

  const pendingProjectIds = useMemo(() => {
    const ids = new Set<number>();
    for (const r of pendingDeletions as Array<{ taskId?: number; taskType?: string }>) {
      if (r.taskType === "project" && typeof r.taskId === "number") ids.add(r.taskId);
    }
    return ids;
  }, [pendingDeletions]);

  const currentUserId = useMemo(() => {
    if (!user) return null;
    const rawId = (user as { id?: number | string }).id;
    const parsed = Number(rawId);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  }, [user]);

  const currentUserName = useMemo(() => {
    return ((user as { name?: string | null } | null)?.name ?? "").trim().toLowerCase();
  }, [user]);

  const defaultAssigneeId = useMemo(() => {
    if (!currentUserId) return "";
    const matched = (teamUsers as Array<{ id: number; name: string }>).some(
      (u) => u.id === currentUserId
    );
    return matched ? String(currentUserId) : "";
  }, [currentUserId, teamUsers]);

  const unifiedTasks = useMemo<UnifiedTaskItem[]>(() => {
    const nowMs = Date.now();
    const list: UnifiedTaskItem[] = [];

    for (const t of rawInternalTasks as WorkstationInternalTask[]) {
      const isComplete = t.status === "complete";
      const isInProgress = t.status === "in_progress";
      const dueMs = parseDueMs(t.dueDate);
      const isOverdue = !isComplete && dueMs < nowMs;
      const isAttention = !isComplete && (isOverdue || t.status === "stuck" || t.status === "paused");
      list.push({ kind: "general", task: t, isComplete, isInProgress, isAttention, dueMs });
    }

    for (const t of rawStudentTasks as WorkstationStudentTask[]) {
      const status = (t.status ?? "Todo").toLowerCase();
      const isComplete = status === "done" || status === "complete" || status === "completed";
      const isInProgress = status === "in progress" || status === "in_progress";
      const dueMs = parseDueMs(t.dueDate);
      const isOverdue = !isComplete && dueMs < nowMs;
      const p = (t.priority ?? "").toLowerCase();
      const isAttention = !isComplete && (isOverdue || p === "high" || p === "urgent");
      list.push({ kind: "case", task: t, isComplete, isInProgress, isAttention, dueMs });
    }

    list.sort((a, b) => {
      if (a.isComplete !== b.isComplete) return a.isComplete ? 1 : -1;
      if (a.isAttention !== b.isAttention) return a.isAttention ? -1 : 1;
      if (a.dueMs !== b.dueMs) return a.dueMs - b.dueMs;
      return b.task.id - a.task.id;
    });

    return list;
  }, [rawInternalTasks, rawStudentTasks]);

  const stats = useMemo(() => {
    let open = 0;
    let inProgress = 0;
    let attention = 0;
    let complete = 0;
    for (const item of unifiedTasks) {
      if (item.isComplete) {
        complete += 1;
      } else {
        open += 1;
        if (item.isInProgress) inProgress += 1;
        if (item.isAttention) attention += 1;
      }
    }
    return { open, inProgress, attention, complete, total: unifiedTasks.length };
  }, [unifiedTasks]);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return unifiedTasks.filter((item) => {
      if (scopeFilter === "general" && item.kind !== "general") return false;
      if (scopeFilter === "cases" && item.kind !== "case") return false;
      if (scopeFilter === "mine") {
        if (item.kind === "general") {
          const idMatch = currentUserId !== null && item.task.assigneeId === currentUserId;
          const nameMatch =
            Boolean(currentUserName) &&
            (item.task.assigneeName ?? "").trim().toLowerCase() === currentUserName;
          if (!idMatch && !nameMatch) return false;
        } else {
          const idMatch =
            currentUserId !== null &&
            (item.task.assignedToUserId === currentUserId || item.task.assignedTo === currentUserId);
          const nameMatch =
            Boolean(currentUserName) &&
            (item.task.assignedToUserName ?? "").trim().toLowerCase() === currentUserName;
          if (!idMatch && !nameMatch) return false;
        }
      }

      if (statusFilter === "open" && item.isComplete) return false;
      if (statusFilter === "in_progress" && !item.isInProgress) return false;
      if (statusFilter === "attention" && !item.isAttention) return false;
      if (statusFilter === "complete" && !item.isComplete) return false;

      if (q) {
        const haystack =
          item.kind === "general"
            ? [
                item.task.title,
                item.task.description,
                item.task.projectName,
                item.task.assigneeName,
                item.task.linkedStudentName,
              ]
            : [
                item.task.title,
                item.task.description,
                item.task.projectName,
                item.task.clientName,
                item.task.assignedToUserName,
              ];
        if (!haystack.some((v) => (v ?? "").toLowerCase().includes(q))) return false;
      }

      return true;
    });
  }, [unifiedTasks, scopeFilter, statusFilter, searchQuery, currentUserId, currentUserName]);

  const isLoading = loadingInternal || loadingStudent;

  return (
    <ScopedErrorBoundary moduleName="Workstation Tasks Deck">
      <section className="wp-wz-lower-deck" aria-label="My Tasks Lower Command Deck">
        {/* Seamless riveted cast-bronze seam bulkhead connecting workbench to Lower Deck */}
        <div className="wp-wz-deck-seam" aria-hidden="true">
          <span className="wp-wz-deck-rivet" />
          <span className="wp-wz-deck-seam-line" />
          <span className="wp-wz-deck-seam-emblem">
            <Compass className="h-3.5 w-3.5" />
          </span>
          <span className="wp-wz-deck-seam-line" />
          <span className="wp-wz-deck-rivet" />
        </div>

        <div className="wp-wz-deck-shell">
          <div className="wp-wz-deck-panel">
            <span className="wp-wz-corner-rivet top-2.5 left-2.5" aria-hidden="true" />
            <span className="wp-wz-corner-rivet top-2.5 right-2.5" aria-hidden="true" />
            <span className="wp-wz-corner-rivet bottom-2.5 left-2.5" aria-hidden="true" />
            <span className="wp-wz-corner-rivet bottom-2.5 right-2.5" aria-hidden="true" />

            {/* ── Header Bar ── */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-[#7c633a]/30">
              <div className="flex items-center gap-3.5">
                <div className="wp-wz-deck-emblem-box">
                  <CheckSquare className="h-5 w-5 text-[#cbb07b]" />
                </div>
                <div>
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <h2 className="wp-wz-deck-heading">My Tasks</h2>
                    <span className="wp-wz-deck-tag">COMMAND WATCH</span>
                  </div>
                  <p className="text-[12.5px] text-[#a5967a] mt-0.5">
                    Live general &amp; student case to-dos synced with your Lighthouse watch board
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => setComposerOpen((v) => !v)}
                  className="wp-wz-deck-bronze-btn"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{composerOpen ? "Hide Composer" : "New Task"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate("/tasks")}
                  className="wp-wz-deck-ghost-btn"
                  title="Open full Tasks workspace (PG-009)"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>Full Tasks</span>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate("/my-workstation/radar")}
                  className="wp-wz-deck-ghost-btn"
                  title="Open Harbor Radar (PG-054)"
                >
                  <Radar className="h-3.5 w-3.5" />
                  <span>Radar</span>
                </button>

                <button
                  type="button"
                  onClick={onScrollToBridge}
                  className="wp-wz-deck-ghost-btn"
                  title="Scroll back up to the Lighthouse Bridge"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                  <span>Bridge</span>
                </button>

                <button
                  type="button"
                  onClick={onCloseDeck}
                  className="wp-wz-deck-ghost-btn hover:!border-[#8d4c3e]/65 hover:!text-[#e2b4a5]"
                  title="Close Lower Deck and return to single-screen view"
                  aria-label="Close My Tasks Deck"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Close</span>
                </button>
              </div>
            </div>

            {/* ── 4 Recessed Patina Watch Stat Plates ── */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 my-4">
              <button
                type="button"
                onClick={() => setStatusFilter("open")}
                className={`wp-wz-deck-stat ${statusFilter === "open" ? "wp-wz-deck-stat-active" : ""}`}
              >
                <span className="wp-wz-deck-stat-label">Open Tasks</span>
                <span className="wp-wz-deck-stat-value">{stats.open}</span>
              </button>

              <button
                type="button"
                onClick={() => setStatusFilter("in_progress")}
                className={`wp-wz-deck-stat ${statusFilter === "in_progress" ? "wp-wz-deck-stat-active" : ""}`}
              >
                <span className="wp-wz-deck-stat-label">In Progress</span>
                <span className="wp-wz-deck-stat-value text-[#9ec0cf]">{stats.inProgress}</span>
              </button>

              <button
                type="button"
                onClick={() => setStatusFilter("attention")}
                className={`wp-wz-deck-stat ${statusFilter === "attention" ? "wp-wz-deck-stat-active" : ""}`}
              >
                <span className="wp-wz-deck-stat-label">Overdue / Priority</span>
                <span
                  className={`wp-wz-deck-stat-value ${
                    stats.attention > 0 ? "text-[#d58a76]" : ""
                  }`}
                >
                  {stats.attention}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setStatusFilter("complete")}
                className={`wp-wz-deck-stat ${statusFilter === "complete" ? "wp-wz-deck-stat-active" : ""}`}
              >
                <span className="wp-wz-deck-stat-label">Completed</span>
                <span className="wp-wz-deck-stat-value text-[#87b89e]">{stats.complete}</span>
              </button>
            </div>

            {composerOpen && (
              <WorkstationTaskComposer
                defaultAssigneeId={defaultAssigneeId}
                teamUsers={teamUsers as Array<{ id: number; name: string }>}
                projectsList={projectsList as Array<{ id: number; name: string }>}
                onClose={() => setComposerOpen(false)}
              />
            )}

            {/* ── Filter & Search Bar ── */}
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 mb-4 pb-3 border-b border-[#7c633a]/22">
              <div className="relative flex-1 max-w-md">
                <Search className="h-3.5 w-3.5 text-[#8e7e62] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search tasks, students, cases, or assignees..."
                  className="wp-wz-deck-input w-full !pl-8 !pr-7"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8e7e62] hover:text-[#e2d4b5] cursor-pointer"
                    aria-label="Clear search"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <div className="wp-wz-deck-pill-group" role="group" aria-label="Task scope">
                  {(
                    [
                      ["all", "All"],
                      ["mine", "Assigned to Me"],
                      ["general", "General"],
                      ["cases", "Student Cases"],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setScopeFilter(val)}
                      className={`wp-wz-deck-pill ${
                        scopeFilter === val ? "wp-wz-deck-pill-active" : ""
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="wp-wz-deck-pill-group" role="group" aria-label="Task status">
                  {(
                    [
                      ["open", "Open"],
                      ["in_progress", "Active"],
                      ["attention", "Priority"],
                      ["complete", "Done"],
                      ["all", "All"],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setStatusFilter(val)}
                      className={`wp-wz-deck-pill ${
                        statusFilter === val ? "wp-wz-deck-pill-active" : ""
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* ── Live Task Feed ── */}
            {isLoading ? (
              <div className="py-12 flex flex-col items-center justify-center gap-2.5 text-[#a79779]">
                <Loader2 className="h-6 w-6 animate-spin text-[#a3834d]" />
                <span className="text-sm font-serif tracking-wide">
                  Loading live watch tasks...
                </span>
              </div>
            ) : filteredTasks.length === 0 ? (
              <div className="py-12 text-center rounded-lg border border-dashed border-[#7a6139]/34 bg-[#110f0c]/70 px-4">
                <p className="font-serif text-base text-[#d5be90]">
                  {stats.total === 0
                    ? "Your Watch Log Is Clear"
                    : "No tasks match the active filter"}
                </p>
                <p className="text-xs text-[#94856b] mt-1">
                  {stats.total === 0
                    ? "Create a new task above to start tracking work directly from your workstation."
                    : "Try switching status or scope tabs, or clear your search term."}
                </p>
                <div className="flex items-center justify-center gap-2 mt-4">
                  {(searchQuery || scopeFilter !== "all" || statusFilter !== "open") && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery("");
                        setScopeFilter("all");
                        setStatusFilter("open");
                      }}
                      className="wp-wz-deck-ghost-btn"
                    >
                      Reset Filters
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setComposerOpen(true)}
                    className="wp-wz-deck-bronze-btn"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>New Task</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                {filteredTasks.map((item) =>
                  item.kind === "general" ? (
                    <WorkstationInternalTaskRow
                      key={`g-${item.task.id}`}
                      task={item.task}
                      isDeletionPending={pendingGeneralIds.has(item.task.id)}
                      onEdit={setEditPayload}
                      onRequestDelete={setDeleteRequestTask}
                      onNavigate={onNavigate}
                    />
                  ) : (
                    <WorkstationStudentTaskRow
                      key={`c-${item.task.id}`}
                      task={item.task}
                      isDeletionPending={pendingProjectIds.has(item.task.id)}
                      onEdit={setEditPayload}
                      onRequestDelete={setDeleteRequestTask}
                      onNavigate={onNavigate}
                    />
                  )
                )}
              </div>
            )}

            {/* ── Footer Return Cue ── */}
            <div className="mt-5 pt-3 border-t border-[#7c633a]/22 flex items-center justify-between text-[11.5px] text-[#8d7f66]">
              <span>
                Showing {filteredTasks.length} of {stats.total} live task
                {stats.total === 1 ? "" : "s"}
              </span>
              <button
                type="button"
                onClick={onScrollToBridge}
                className="inline-flex items-center gap-1 text-[#bfa678] hover:text-[#e3cf9f] transition-colors cursor-pointer"
              >
                <ArrowUp className="h-3 w-3" />
                <span>Back to Lighthouse Bridge</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      <EditTaskModal
        task={editPayload}
        open={Boolean(editPayload)}
        onClose={() => setEditPayload(null)}
      />

      <TaskDeleteRequestModal
        open={Boolean(deleteRequestTask)}
        onClose={() => setDeleteRequestTask(null)}
        task={deleteRequestTask}
      />
    </ScopedErrorBoundary>
  );
}
