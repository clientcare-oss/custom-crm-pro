import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowUp, ExternalLink, Loader2, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { fireTaskCompletionAnimation } from "@/lib/taskCompletionCelebration";
import { useAuth } from "@/_core/hooks/useAuth";
import { ScopedErrorBoundary } from "@/components/ScopedErrorBoundary";
import { EditTaskModal, type TaskEditPayload } from "@/components/EditTaskModal";
import {
  TaskDeleteRequestModal,
  type TaskToDeleteInfo,
} from "@/components/tasks/TaskDeleteRequestModal";
import type { AssignmentFilterValue } from "@/components/tasks/TaskAssignmentArea";
import type { WorkstationStudentTask } from "./WorkstationTaskRow";
import {
  buildUnifiedTaskItems,
  matchesOriginFilter,
  ORIGIN_FILTER_OPTIONS,
  STATUS_FILTER_OPTIONS,
  type ExtendedInternalTask,
  type NormalizedTaskStatus,
  type UnifiedStatusFilter,
  type WorkstationTaskItem,
} from "./workstationTaskHelpers";
import { WorkstationTaskTableRow } from "./WorkstationTaskTableRow";
import { WorkstationTaskDetailPanel } from "./WorkstationTaskDetailPanel";
import { WorkstationTaskCreateInset } from "./WorkstationTaskCreateInset";
import "@/styles/workstationTasks.css";

interface WorkstationTasksDeckProps {
  onScrollToBridge: () => void;
  onCloseDeck: () => void;
  onNavigate: (path: string) => void;
  scrollContainerRef?: React.RefObject<HTMLDivElement | null>;
}

export function WorkstationTasksDeck({
  onScrollToBridge,
  onCloseDeck,
  onNavigate,
  scrollContainerRef,
}: WorkstationTasksDeckProps) {
  const { user } = useAuth();
  const utils = trpc.useUtils();
  const isStaff = Boolean(user && user.role !== "client");

  const currentUserId = useMemo(() => {
    if (!user) return null;
    const parsed = Number((user as { id?: number | string }).id);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  }, [user]);

  const isOwnerOrAdmin = Boolean(
    user && (user.role === "admin" || currentUserId === 1)
  );

  // Default state: All Sources, All statuses, full-width list with no task selected
  const [originFilter, setOriginFilter] = useState<AssignmentFilterValue>("all");
  const [statusFilter, setStatusFilter] = useState<UnifiedStatusFilter>("all");
  const [selectedTaskKey, setSelectedTaskKey] = useState<string | null>(null);
  const [createInsetOpen, setCreateInsetOpen] = useState(false);
  const [isDesktopSplit, setIsDesktopSplit] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth >= 1024 : true
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(min-width: 1024px)");
    const sync = () => setIsDesktopSplit(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const [editPayload, setEditPayload] = useState<TaskEditPayload | null>(null);
  const [deleteRequestTask, setDeleteRequestTask] = useState<TaskToDeleteInfo | null>(null);
  const savedScrollTopRef = useRef<number | null>(null);

  // Reuse existing /tasks queries directly so both views share one live cache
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
  const { data: contactsList = [] } = trpc.contacts.list.useQuery(undefined, {
    enabled: isStaff,
  });
  const { data: projectsList = [] } = trpc.projects.list.useQuery(undefined, {
    enabled: isStaff,
  });
  const { data: pendingDeletions = [] } = trpc.internalTasks.listDeletionRequests.useQuery(
    { status: "pending" },
    { enabled: isStaff }
  );

  const quickUpdateInternal = trpc.internalTasks.update.useMutation({
    onSuccess: (_data, vars) => {
      utils.internalTasks.list.invalidate();
      utils.tasks.getAll.invalidate();
      if (vars.status === "complete") fireTaskCompletionAnimation();
    },
    onError: (err) => toast.error(err.message || "Could not update task"),
  });

  const quickUpdateProject = trpc.tasks.update.useMutation({
    onSuccess: (_data, vars) => {
      utils.tasks.getAll.invalidate();
      utils.internalTasks.list.invalidate();
      if (vars.status === "Done") fireTaskCompletionAnimation();
    },
    onError: (err) => toast.error(err.message || "Could not update case task"),
  });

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

  const allItems = useMemo(
    () =>
      buildUnifiedTaskItems(
        rawInternalTasks as ExtendedInternalTask[],
        rawStudentTasks as WorkstationStudentTask[]
      ),
    [rawInternalTasks, rawStudentTasks]
  );

  const filteredItems = useMemo(() => {
    return allItems.filter((item) => {
      if (!matchesOriginFilter(item, originFilter)) return false;
      if (statusFilter !== "all" && item.normalizedStatus !== statusFilter) return false;
      return true;
    });
  }, [allItems, originFilter, statusFilter]);

  const generalItems = useMemo(
    () => filteredItems.filter((i) => i.category === "general"),
    [filteredItems]
  );
  const caseItems = useMemo(
    () => filteredItems.filter((i) => i.category === "case"),
    [filteredItems]
  );
  const clientItems = useMemo(
    () => filteredItems.filter((i) => i.category === "client"),
    [filteredItems]
  );

  const selectedTask = useMemo(
    () => (selectedTaskKey ? allItems.find((i) => i.key === selectedTaskKey) ?? null : null),
    [allItems, selectedTaskKey]
  );

  // If selected task was deleted externally, restore full-width view
  useEffect(() => {
    if (selectedTaskKey && !selectedTask) {
      setSelectedTaskKey(null);
    }
  }, [selectedTaskKey, selectedTask]);

  const insetOpen = Boolean(selectedTask || createInsetOpen);
  const showCompactTable = insetOpen && isDesktopSplit;

  const restoreScrollPosition = useCallback(() => {
    const targetTop = savedScrollTopRef.current;
    const scroller = scrollContainerRef?.current;
    if (targetTop === null || !scroller) return;
    window.requestAnimationFrame(() => {
      scroller.scrollTop = targetTop;
      savedScrollTopRef.current = null;
    });
  }, [scrollContainerRef]);

  const closeInset = useCallback(() => {
    setSelectedTaskKey(null);
    setCreateInsetOpen(false);
    restoreScrollPosition();
  }, [restoreScrollPosition]);

  const handleSelectTask = useCallback(
    (item: WorkstationTaskItem) => {
      if (selectedTaskKey === item.key && !createInsetOpen) {
        closeInset();
        return;
      }
      if (!insetOpen && scrollContainerRef?.current) {
        savedScrollTopRef.current = scrollContainerRef.current.scrollTop;
      }
      setCreateInsetOpen(false);
      setSelectedTaskKey(item.key);
    },
    [selectedTaskKey, createInsetOpen, insetOpen, scrollContainerRef, closeInset]
  );

  const handleToggleCreateInset = useCallback(() => {
    if (createInsetOpen) {
      closeInset();
      return;
    }
    if (!insetOpen && scrollContainerRef?.current) {
      savedScrollTopRef.current = scrollContainerRef.current.scrollTop;
    }
    setSelectedTaskKey(null);
    setCreateInsetOpen(true);
  }, [createInsetOpen, insetOpen, scrollContainerRef, closeInset]);

  const handleToggleComplete = useCallback(
    (item: WorkstationTaskItem) => {
      if (item.kind === "general") {
        quickUpdateInternal.mutate({
          id: item.id,
          status: item.isComplete ? "in_progress" : "complete",
        });
      } else {
        quickUpdateProject.mutate({
          id: item.id,
          status: item.isComplete ? "In Progress" : "Done",
        });
      }
    },
    [quickUpdateInternal, quickUpdateProject]
  );

  const handleChangeStatus = useCallback(
    (item: WorkstationTaskItem, nextStatus: NormalizedTaskStatus) => {
      if (item.normalizedStatus === nextStatus) return;
      if (item.kind === "general") {
        quickUpdateInternal.mutate({ id: item.id, status: nextStatus });
      } else {
        const mapped: "Todo" | "In Progress" | "Done" =
          nextStatus === "complete"
            ? "Done"
            : nextStatus === "in_progress"
              ? "In Progress"
              : "Todo";
        quickUpdateProject.mutate({ id: item.id, status: mapped });
      }
    },
    [quickUpdateInternal, quickUpdateProject]
  );

  // Close open inset / mobile drawer on Escape
  useEffect(() => {
    if (!insetOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeInset();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [insetOpen, closeInset]);

  const totalVisible = filteredItems.length;
  const totalCompleteVisible = filteredItems.filter((i) => i.isComplete).length;
  const isLoading = loadingInternal || loadingStudent;
  const isToggling = quickUpdateInternal.isPending || quickUpdateProject.isPending;

  const renderSection = (title: string, items: WorkstationTaskItem[], showCompletionAlways = false) => {
    const sectionComplete = items.filter((i) => i.isComplete).length;
    const sectionOpen = items.length - sectionComplete;
    if (!showCompletionAlways && items.length === 0) return null;

    return (
      <div className="mb-5 last:mb-0">
        <div className="flex items-baseline justify-between gap-2 pb-2 flex-wrap">
          <div className="flex items-baseline gap-3">
            <h3 className="wp-ht-section-title">{title}</h3>
            {showCompactTable && items.length > 0 && (
              <span className="wp-ht-completion-label text-[13px]">
                {sectionOpen} open
              </span>
            )}
          </div>
          <span className="wp-ht-completion-label">
            {sectionComplete} of {items.length} complete
          </span>
        </div>

        {/* Desktop Table Header */}
        <div
          className={`hidden md:grid wp-ht-thead ${showCompactTable ? "wp-ht-grid-compact" : "wp-ht-grid-full"
            }`}
        >
          <div>Task</div>
          <div>Priority</div>
          <div>Est. time</div>
          <div>Due</div>
          {!showCompactTable && (
            <>
              <div>Status</div>
              <div>Progress</div>
            </>
          )}
        </div>

        {items.length === 0 ? (
          <div className="py-10 text-center border-b border-[#9a7b46]/24">
            <p className="font-serif text-[15px] text-[#d8ccb2]">
              No tasks match the current filters
            </p>
            <p className="text-xs text-[#919ab0] mt-1">
              {originFilter !== "all" || statusFilter !== "all"
                ? "Switch Assignment origin or status filter above, or create a new task."
                : "Click + New Task in the upper right to add one."}
            </p>
          </div>
        ) : (
          <div>
            {items.map((item) => (
              <WorkstationTaskTableRow
                key={item.key}
                item={item}
                isSelected={selectedTaskKey === item.key}
                compact={showCompactTable}
                isTogglingComplete={isToggling}
                onSelect={handleSelectTask}
                onToggleComplete={handleToggleComplete}
                onChangeStatus={handleChangeStatus}
              />
            ))}
          </div>
        )}
      </div>
    );
  };

  const insetBody = createInsetOpen ? (
    <WorkstationTaskCreateInset
      teamUsers={teamUsers as Array<{ id: number; name: string }>}
      contacts={contactsList as Array<{ id: number; firstName?: string | null; lastName?: string | null; jobTitle?: string | null }>}
      projectsList={projectsList as Array<{ id: number; name: string }>}
      onClose={closeInset}
    />
  ) : selectedTask ? (
    <WorkstationTaskDetailPanel
      item={selectedTask}
      contacts={contactsList as Array<{ id: number; phone?: string | null; firstName?: string | null; lastName?: string | null }>}
      isDeletionPending={
        selectedTask.kind === "general"
          ? pendingGeneralIds.has(selectedTask.id)
          : pendingProjectIds.has(selectedTask.id)
      }
      isOwnerOrAdmin={isOwnerOrAdmin}
      onClose={closeInset}
      onEdit={setEditPayload}
      onRequestDelete={setDeleteRequestTask}
      onNavigate={onNavigate}
    />
  ) : null;

  return (
    <ScopedErrorBoundary moduleName="My Tasks Workstation Surface">
      <section className="wp-ht-section" aria-label="My Tasks Hinged Work Surface">
        <div className="wp-ht-photo-shell">
          {/* 3-Band Photorealistic Hinged Brass & Mottled Navy (#000820) Hardware Chassis */}
          <div className="wp-ht-photo-backdrop" aria-hidden="true">
            <img
              src="/images/workstation/tasks-chassis-top.jpg"
              alt=""
              className="wp-ht-photo-top"
              draggable={false}
            />
            <div className="wp-ht-photo-mid" />
            <img
              src="/images/workstation/tasks-chassis-bot.jpg"
              alt=""
              className="wp-ht-photo-bot"
              draggable={false}
            />
          </div>

          {/* Live Interactive Recessed Surface Content */}
          <div className="wp-ht-surface">
            {/* Upper Header Row: My Tasks + Assignment origin + "+ New Task" */}
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <h2 className="wp-ht-title">My Tasks</h2>

                <div className="mt-2.5 flex items-center gap-3 flex-wrap">
                  <label
                    htmlFor="wp-ht-origin-filter"
                    className="font-serif text-[14px] text-[#dfd5bd] shrink-0"
                  >
                    Assignment origin
                  </label>
                  <select
                    id="wp-ht-origin-filter"
                    value={originFilter}
                    onChange={(e) => setOriginFilter(e.target.value as AssignmentFilterValue)}
                    className="wp-ht-origin-select min-w-[162px]"
                  >
                    {ORIGIN_FILTER_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value} className="bg-[#030b20] text-[#f3ecda]">
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <div className="hidden md:block flex-1 wp-ht-rule" aria-hidden="true" />
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 sm:pt-1">
                <button
                  type="button"
                  onClick={handleToggleCreateInset}
                  aria-expanded={createInsetOpen}
                  className={`wp-ht-new-btn ${createInsetOpen ? "wp-ht-new-btn-active" : ""}`}
                >
                  <Plus className="h-4 w-4 text-[#d6be90]" />
                  <span>New Task</span>
                </button>
              </div>
            </div>

            {/* 6 Status Filter Pills (Exact Required Order) */}
            <div
              className="wp-ht-status-bar mt-4 mb-5"
              role="tablist"
              aria-label="Filter tasks by status"
            >
              {STATUS_FILTER_OPTIONS.map((opt) => {
                const active = statusFilter === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setStatusFilter(opt.value)}
                    className={`wp-ht-status-pill ${active ? "wp-ht-status-pill-active" : ""}`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {/* Main Task Table + Optional Right Recessed Detail / Create Inset */}
            {isLoading ? (
              <div className="py-14 flex flex-col items-center justify-center gap-2.5 text-[#c7bea8]">
                <Loader2 className="h-6 w-6 animate-spin text-[#b4904d]" />
                <span className="font-serif text-sm tracking-wide">
                  Loading live tasks...
                </span>
              </div>
            ) : (
              <div className="wp-ht-workspace">
                <div className="wp-ht-list-pane">
                  {renderSection("General Tasks", generalItems, true)}
                  {renderSection("Case Tasks", caseItems)}
                  {renderSection("Client-Facing Tasks", clientItems)}
                </div>

                {/* Desktop Right Inset Panel (>= 1024px) */}
                {insetOpen && insetBody && (
                  <aside
                    className="wp-ht-inset-wrap"
                    aria-label={createInsetOpen ? "Create new task" : "Selected task details"}
                  >
                    {insetBody}
                  </aside>
                )}
              </div>
            )}

            {/* Understated Hinged Footer Bar */}
            <div className="mt-5 pt-3 border-t border-[#9a7b46]/24 flex items-center justify-between gap-2 flex-wrap text-[12px] text-[#9b9380]">
              <span>
                {totalCompleteVisible} of {totalVisible} complete in current list
              </span>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => onNavigate("/tasks")}
                  className="wp-ht-ghost-btn"
                  title="Open full Tasks workspace (/tasks)"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>Full Tasks</span>
                </button>
                <button
                  type="button"
                  onClick={onScrollToBridge}
                  className="wp-ht-ghost-btn"
                  title="Scroll back up to workstation console"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                  <span>Workstation</span>
                </button>
                <button
                  type="button"
                  onClick={onCloseDeck}
                  className="wp-ht-ghost-btn"
                  title="Close task surface"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Close</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Narrow Screen (< 1024px) Slide-Over Drawer for Task Details & + New Task */}
      {insetOpen && insetBody && (
        <div
          className="fixed inset-0 z-50 flex justify-end lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label={createInsetOpen ? "New Task" : selectedTask?.title || "Task Details"}
        >
          <div
            onClick={closeInset}
            className="absolute inset-0 bg-[#000412]/78 backdrop-blur-[2px]"
            aria-hidden="true"
          />
          <div className="relative z-10 w-[min(400px,92vw)] h-full overflow-y-auto bg-[#000820] border-l border-[#9e7c42]/55 p-3.5 shadow-2xl">
            {insetBody}
          </div>
        </div>
      )}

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
