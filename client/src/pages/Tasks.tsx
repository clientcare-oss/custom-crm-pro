import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import { fireTaskCompletionAnimation } from "@/lib/taskCompletionCelebration";
import {
  ListChecks,
  Loader2,
  Plus,
  Search,
  ShieldAlert,
  Sparkles,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { recordCroftyTaskCompleted } from "@/components/crofty/croftyVoiceTelemetry";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { broadcastPageId } from "@/lib/pageIdRegistry";
import { ScopedErrorBoundary } from "@/components/ScopedErrorBoundary";
import { EditTaskModal, type TaskEditPayload } from "@/components/EditTaskModal";
import { BulkTaskActionBar } from "@/components/tasks/BulkTaskActionBar";
import {
  ConfirmDeleteTasksDialog,
  type TaskPreviewItem,
} from "@/components/tasks/ConfirmDeleteTasksDialog";
import {
  TaskDeleteRequestModal,
  type TaskToDeleteInfo,
} from "@/components/tasks/TaskDeleteRequestModal";
import { TaskDeletionReviewModal } from "@/components/tasks/TaskDeletionReviewModal";
import { PurgeTestTasksDialog } from "@/components/tasks/PurgeTestTasksDialog";
import type { AssignmentFilterValue } from "@/components/tasks/TaskAssignmentArea";
import type { WorkstationStudentTask } from "@/components/workstation/WorkstationTaskRow";
import {
  buildUnifiedTaskItems,
  matchesOriginFilter,
  ORIGIN_FILTER_OPTIONS,
  STATUS_FILTER_OPTIONS,
  type ExtendedInternalTask,
  type NormalizedTaskStatus,
  type UnifiedStatusFilter,
  type WorkstationTaskItem,
} from "@/components/workstation/workstationTaskHelpers";
import { WorkstationTaskTableRow } from "@/components/workstation/WorkstationTaskTableRow";
import { WorkstationTaskDetailPanel } from "@/components/workstation/WorkstationTaskDetailPanel";
import { WorkstationTaskCreateInset } from "@/components/workstation/WorkstationTaskCreateInset";
import "@/styles/workstationTasks.css";

export default function Tasks() {
  const [, setLocation] = useLocation();
  const { user } = useAuth();
  const utils = trpc.useUtils();

  const isOwnerOrAdmin = Boolean(
    !user ||
    user.role === "admin" ||
    Number((user as { id?: number | string }).id) === 1 ||
    user.role !== "client"
  );

  // Register PG-009 Page ID
  useEffect(() => {
    broadcastPageId("PG-009");
  }, []);

  // Filters, search & inset state (Full-width default list, All Sources, All statuses)
  const [originFilter, setOriginFilter] = useState<AssignmentFilterValue>("all");
  const [statusFilter, setStatusFilter] = useState<UnifiedStatusFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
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

  // Multi-select & modals state
  const [isSelectMode, setIsSelectMode] = useState(false);
  const [selectedGeneralIds, setSelectedGeneralIds] = useState<Set<number>>(new Set());
  const [selectedProjectIds, setSelectedProjectIds] = useState<Set<number>>(new Set());
  const [isConfirmDeleteOpen, setIsConfirmDeleteOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isReviewModalOpen, setIsReviewModalOpen] = useState(false);
  const [isPurgeModalOpen, setIsPurgeModalOpen] = useState(false);
  const [requestDeleteTask, setRequestDeleteTask] = useState<TaskToDeleteInfo | null>(null);
  const [editPayload, setEditPayload] = useState<TaskEditPayload | null>(null);
  const savedWindowScrollRef = useRef<number | null>(null);

  // Shared live queries (same cache keys as PG-053 Employee Workstation Zone)
  const {
    data: rawInternalTasks = [],
    isLoading: loadingInternal,
    error: internalError,
    refetch: refetchInternal,
  } = trpc.internalTasks.list.useQuery({ status: "all" });
  const {
    data: rawStudentTasks = [],
    isLoading: loadingStudent,
    error: studentError,
    refetch: refetchStudent,
  } = trpc.tasks.getAll.useQuery();
  const { data: teamUsers = [] } = trpc.internalTasks.getTeamUsers.useQuery();
  const { data: contactsList = [] } = trpc.contacts.list.useQuery();
  const { data: projectsList = [] } = trpc.projects.list.useQuery();
  const { data: deletionRequests = [] } = trpc.internalTasks.listDeletionRequests.useQuery(
    { status: "pending" },
    { refetchInterval: 15000 }
  );
  const { data: testTasksData } = trpc.internalTasks.getTestTasksCount.useQuery(undefined, {
    refetchInterval: 15000,
  });

  const testTasksCount = testTasksData?.count ?? 0;
  const realTasksCount = testTasksData?.realTasksCount ?? 0;
  const testSampleTitles: string[] = (testTasksData?.sampleTitles as string[]) ?? [];

  const pendingRequestsCount = useMemo(
    () => (deletionRequests as Array<{ status?: string }>).filter((r) => r.status === "pending").length,
    [deletionRequests]
  );

  const pendingGeneralIds = useMemo(() => {
    const ids = new Set<number>();
    for (const r of deletionRequests as Array<{ status?: string; taskType?: string; taskId?: number }>) {
      if (r.status === "pending" && r.taskType === "general" && typeof r.taskId === "number") {
        ids.add(r.taskId);
      }
    }
    return ids;
  }, [deletionRequests]);

  const pendingProjectIds = useMemo(() => {
    const ids = new Set<number>();
    for (const r of deletionRequests as Array<{ status?: string; taskType?: string; taskId?: number }>) {
      if (r.status === "pending" && r.taskType === "project" && typeof r.taskId === "number") {
        ids.add(r.taskId);
      }
    }
    return ids;
  }, [deletionRequests]);

  // Quick completion mutations
  const quickUpdateInternal = trpc.internalTasks.update.useMutation({
    onSuccess: (_data, vars) => {
      utils.internalTasks.list.invalidate();
      utils.tasks.getAll.invalidate();
      if (vars.status === "complete") {
        fireTaskCompletionAnimation();
        recordCroftyTaskCompleted({
          pageId: "PG-009",
          taskId: `internal-task:${vars.id}`,
          instructionKey: "tasks-prioritize",
          instructionLabel: "Internal Task Completion",
        });
      }
    },
    onError: (err) => toast.error(err.message || "Could not update task"),
  });

  const quickUpdateProject = trpc.tasks.update.useMutation({
    onSuccess: (_data, vars) => {
      utils.tasks.getAll.invalidate();
      utils.internalTasks.list.invalidate();
      if (vars.status === "Done") {
        fireTaskCompletionAnimation();
        recordCroftyTaskCompleted({
          pageId: "PG-009",
          taskId: `project-task:${vars.id}`,
          instructionKey: "tasks-prioritize",
          instructionLabel: "Case Task Completion",
        });
      }
    },
    onError: (err) => toast.error(err.message || "Could not update case task"),
  });

  const bulkDeleteInternal = trpc.internalTasks.bulkDelete.useMutation();
  const bulkDeleteTasks = trpc.tasks.bulkDelete.useMutation();

  // Build unified PG-053 items
  const allItems = useMemo(
    () =>
      buildUnifiedTaskItems(
        rawInternalTasks as ExtendedInternalTask[],
        rawStudentTasks as WorkstationStudentTask[]
      ),
    [rawInternalTasks, rawStudentTasks]
  );

  const originCounts = useMemo(() => {
    const counts: Record<AssignmentFilterValue, number> = {
      all: allItems.length,
      manager: 0,
      system_automation: 0,
      employee: 0,
      unassigned: 0,
    };
    for (const item of allItems) {
      if (matchesOriginFilter(item, "manager")) counts.manager += 1;
      if (matchesOriginFilter(item, "system_automation")) counts.system_automation += 1;
      if (matchesOriginFilter(item, "employee")) counts.employee += 1;
      if (matchesOriginFilter(item, "unassigned")) counts.unassigned += 1;
    }
    return counts;
  }, [allItems]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allItems.filter((item) => {
      if (!matchesOriginFilter(item, originFilter)) return false;
      if (statusFilter !== "all" && item.normalizedStatus !== statusFilter) return false;
      if (!q) return true;
      const hay = [
        item.title,
        item.description,
        item.linkedStudentName,
        item.projectName,
        item.assigneeName,
        item.stuckReason,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [allItems, originFilter, statusFilter, searchQuery]);

  const sortOpenFirst = (list: WorkstationTaskItem[]) =>
    [...list].sort((a, b) => {
      if (a.isComplete !== b.isComplete) return a.isComplete ? 1 : -1;
      return b.id - a.id;
    });

  const generalItems = useMemo(
    () => sortOpenFirst(filteredItems.filter((i) => i.category === "general")),
    [filteredItems]
  );
  const clientItems = useMemo(
    () => sortOpenFirst(filteredItems.filter((i) => i.category === "client")),
    [filteredItems]
  );
  const caseItems = useMemo(
    () => sortOpenFirst(filteredItems.filter((i) => i.category === "case")),
    [filteredItems]
  );

  const selectedTask = useMemo(
    () => (selectedTaskKey ? allItems.find((i) => i.key === selectedTaskKey) ?? null : null),
    [allItems, selectedTaskKey]
  );

  useEffect(() => {
    if (selectedTaskKey && !selectedTask) setSelectedTaskKey(null);
  }, [selectedTaskKey, selectedTask]);

  const insetOpen = !isSelectMode && Boolean(selectedTask || createInsetOpen);
  const showCompactTable = insetOpen && isDesktopSplit;

  const restoreScroll = useCallback(() => {
    const targetY = savedWindowScrollRef.current;
    if (targetY === null || typeof window === "undefined") return;
    window.requestAnimationFrame(() => {
      window.scrollTo({ top: targetY });
      savedWindowScrollRef.current = null;
    });
  }, []);

  const closeInset = useCallback(() => {
    setSelectedTaskKey(null);
    setCreateInsetOpen(false);
    restoreScroll();
  }, [restoreScroll]);

  useEffect(() => {
    if (!insetOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeInset();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [insetOpen, closeInset]);

  const handleSelectTask = useCallback(
    (item: WorkstationTaskItem) => {
      if (selectedTaskKey === item.key && !createInsetOpen) {
        closeInset();
        return;
      }
      if (!insetOpen && typeof window !== "undefined") {
        savedWindowScrollRef.current = window.scrollY;
      }
      setCreateInsetOpen(false);
      setSelectedTaskKey(item.key);
    },
    [selectedTaskKey, createInsetOpen, insetOpen, closeInset]
  );

  const handleToggleCreateInset = useCallback(() => {
    if (isSelectMode) {
      setIsSelectMode(false);
      setSelectedGeneralIds(new Set());
      setSelectedProjectIds(new Set());
    }
    if (createInsetOpen) {
      closeInset();
      return;
    }
    if (!insetOpen && typeof window !== "undefined") {
      savedWindowScrollRef.current = window.scrollY;
    }
    setSelectedTaskKey(null);
    setCreateInsetOpen(true);
  }, [isSelectMode, createInsetOpen, insetOpen, closeInset]);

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

  // Multi-select handlers
  const toggleMultiSelect = useCallback((item: WorkstationTaskItem) => {
    if (item.kind === "general") {
      setSelectedGeneralIds((prev) => {
        const next = new Set(prev);
        if (next.has(item.id)) next.delete(item.id);
        else next.add(item.id);
        return next;
      });
    } else {
      setSelectedProjectIds((prev) => {
        const next = new Set(prev);
        if (next.has(item.id)) next.delete(item.id);
        else next.add(item.id);
        return next;
      });
    }
  }, []);

  const totalSelected = selectedGeneralIds.size + selectedProjectIds.size;
  const allVisibleGeneral = generalItems;
  const allVisibleProject = useMemo(
    () => [...clientItems, ...caseItems],
    [clientItems, caseItems]
  );

  const allSelected =
    filteredItems.length > 0 &&
    allVisibleGeneral.every((t) => selectedGeneralIds.has(t.id)) &&
    allVisibleProject.every((t) => selectedProjectIds.has(t.id));

  const selectAllVisible = () => {
    setSelectedGeneralIds(new Set(allVisibleGeneral.map((t) => t.id)));
    setSelectedProjectIds(new Set(allVisibleProject.map((t) => t.id)));
  };

  const deselectAll = () => {
    setSelectedGeneralIds(new Set());
    setSelectedProjectIds(new Set());
  };

  const exitSelectMode = () => {
    deselectAll();
    setIsSelectMode(false);
  };

  const selectedTaskPreviews: TaskPreviewItem[] = useMemo(
    () => [
      ...allVisibleGeneral
        .filter((t) => selectedGeneralIds.has(t.id))
        .map((t) => ({ id: t.id, title: t.title, kind: "general" as const })),
      ...allVisibleProject
        .filter((t) => selectedProjectIds.has(t.id))
        .map((t) => ({ id: t.id, title: t.title, kind: "case" as const })),
    ],
    [allVisibleGeneral, allVisibleProject, selectedGeneralIds, selectedProjectIds]
  );

  const handleBatchDelete = async () => {
    if (totalSelected === 0) return;
    if (!isOwnerOrAdmin) {
      toast.error(
        "You may not bulk delete supervisor-assigned tasks. Please request deletion individually."
      );
      return;
    }
    setIsDeleting(true);
    try {
      const generalIds = Array.from(selectedGeneralIds);
      const projectIds = Array.from(selectedProjectIds);
      const promises: Array<Promise<unknown>> = [];
      if (generalIds.length > 0) promises.push(bulkDeleteInternal.mutateAsync({ ids: generalIds }));
      if (projectIds.length > 0) promises.push(bulkDeleteTasks.mutateAsync({ ids: projectIds }));
      await Promise.all(promises);
      await Promise.all([
        utils.internalTasks.list.invalidate(),
        utils.tasks.getAll.invalidate(),
      ]);
      toast.success(`${totalSelected} task${totalSelected === 1 ? "" : "s"} deleted`);
      deselectAll();
      setIsConfirmDeleteOpen(false);
      setIsSelectMode(false);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to delete selected tasks";
      toast.error(msg);
    } finally {
      setIsDeleting(false);
    }
  };

  const isLoading = loadingInternal || loadingStudent;
  const isToggling = quickUpdateInternal.isPending || quickUpdateProject.isPending;
  const totalCompleteVisible = filteredItems.filter((i) => i.isComplete).length;

  const renderSection = (
    title: string,
    items: WorkstationTaskItem[],
    emptyHint: string,
    alwaysShow = false
  ) => {
    const sectionComplete = items.filter((i) => i.isComplete).length;
    const sectionOpen = items.length - sectionComplete;
    if (!alwaysShow && items.length === 0) return null;

    return (
      <div className="mb-6 last:mb-0">
        <div className="flex items-baseline justify-between gap-2 pb-2 flex-wrap">
          <div className="flex items-baseline gap-3">
            <h3 className="wp-ht-section-title">{title}</h3>
            {showCompactTable && items.length > 0 && (
              <span className="wp-ht-completion-label text-[13px]">{sectionOpen} open</span>
            )}
          </div>
          <span className="wp-ht-completion-label">
            {sectionComplete} of {items.length} complete
          </span>
        </div>

        {/* Desktop 6-Column (or 4-Column Compact Split) Table Header */}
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
            <p className="font-serif text-[15px] text-[#e2d6bc]">No tasks match the current view</p>
            <p className="text-xs text-[#9aa4ba] mt-1">{emptyHint}</p>
          </div>
        ) : (
          <div>
            {items.map((item) => {
              const isMultiSelected =
                item.kind === "general"
                  ? selectedGeneralIds.has(item.id)
                  : selectedProjectIds.has(item.id);
              const isPendingDel =
                item.kind === "general"
                  ? pendingGeneralIds.has(item.id)
                  : pendingProjectIds.has(item.id);

              return (
                <WorkstationTaskTableRow
                  key={item.key}
                  item={item}
                  isSelected={selectedTaskKey === item.key}
                  compact={showCompactTable}
                  isTogglingComplete={isToggling}
                  isSelectMode={isSelectMode}
                  isMultiSelected={isMultiSelected}
                  isDeletionPending={isPendingDel}
                  onSelect={handleSelectTask}
                  onToggleComplete={handleToggleComplete}
                  onChangeStatus={handleChangeStatus}
                  onToggleMultiSelect={toggleMultiSelect}
                />
              );
            })}
          </div>
        )}
      </div>
    );
  };

  const insetBody = createInsetOpen ? (
    <WorkstationTaskCreateInset
      teamUsers={teamUsers as Array<{ id: number; name: string }>}
      contacts={
        contactsList as Array<{
          id: number;
          firstName?: string | null;
          lastName?: string | null;
          jobTitle?: string | null;
        }>
      }
      projectsList={projectsList as Array<{ id: number; name: string }>}
      onClose={closeInset}
    />
  ) : selectedTask ? (
    <WorkstationTaskDetailPanel
      item={selectedTask}
      contacts={
        contactsList as Array<{
          id: number;
          phone?: string | null;
          firstName?: string | null;
          lastName?: string | null;
        }>
      }
      isDeletionPending={
        selectedTask.kind === "general"
          ? pendingGeneralIds.has(selectedTask.id)
          : pendingProjectIds.has(selectedTask.id)
      }
      isOwnerOrAdmin={isOwnerOrAdmin}
      onClose={closeInset}
      onEdit={setEditPayload}
      onRequestDelete={setRequestDeleteTask}
      onNavigate={setLocation}
    />
  ) : null;

  return (
    <ScopedErrorBoundary moduleName="Tasks & Case To-Dos">
      <section
        className="wp-ht-section wp-ht-section-full"
        aria-label="Tasks & Case To-Dos Work Surface"
      >
        <div className="wp-ht-photo-shell">
          {/* 3-Band Photorealistic Aged-Brass & Mottled Deep Navy (#000820) Chassis (Flush Top, No Hinges) */}
          <div className="wp-ht-photo-backdrop" aria-hidden="true">
            <img
              src="/images/workstation/tasks-chassis-top-nohinge.jpg"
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

          <div className="wp-ht-surface wp-ht-surface-standalone">
            {/* Upper Header Row: Tasks & Case To-Dos + Assignment origin + Search + "+ New Task" */}
            <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-3 flex-wrap">
                  <h1 className="wp-ht-title">Tasks &amp; Case To-Dos</h1>
                  <span className="rounded border border-[#b69252]/45 bg-[#030b20]/90 px-2 py-0.5 font-mono text-[11px] font-semibold tracking-wider text-[#d8b874]">
                    PG-009
                  </span>
                </div>

                <div className="mt-3 flex items-center gap-3 flex-wrap">
                  <label
                    htmlFor="pg009-origin-filter"
                    className="font-serif text-[14.5px] text-[#e5dbc2] shrink-0"
                  >
                    Assignment origin
                  </label>
                  <select
                    id="pg009-origin-filter"
                    value={originFilter}
                    onChange={(e) => setOriginFilter(e.target.value as AssignmentFilterValue)}
                    className="wp-ht-origin-select min-w-[178px]"
                  >
                    {ORIGIN_FILTER_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value} className="bg-[#030b20] text-[#f3ecda]">
                        {opt.label} ({originCounts[opt.value]})
                      </option>
                    ))}
                  </select>

                  <div className="relative w-full sm:w-56">
                    <Search className="h-3.5 w-3.5 text-[#a99c83] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search tasks or students..."
                      aria-label="Search tasks and case to-dos"
                      className="wp-ht-input !pl-8 !pr-7 !h-9"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery("")}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#9aa3b8] hover:text-white cursor-pointer"
                        aria-label="Clear task search"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="hidden xl:block flex-1 wp-ht-rule" aria-hidden="true" />
                </div>
              </div>

              {/* Upper Right Controls: + New Task + Admin & Select Tools */}
              <div className="flex items-center gap-2 flex-wrap shrink-0 lg:pt-1">
                <button
                  type="button"
                  onClick={() => {
                    if (isSelectMode) {
                      exitSelectMode();
                    } else {
                      closeInset();
                      setIsSelectMode(true);
                    }
                  }}
                  className={`wp-ht-ghost-btn !h-[40px] !px-3.5 ${isSelectMode ? "!border-[#e6c786] !bg-[#11224a] !text-[#fff7e2]" : ""
                    }`}
                >
                  <ListChecks className="h-4 w-4 text-[#d8b467]" />
                  <span>{isSelectMode ? "Exit Select" : "Select Multiple"}</span>
                </button>

                {isOwnerOrAdmin && (
                  <button
                    type="button"
                    onClick={() => setIsReviewModalOpen(true)}
                    className="wp-ht-ghost-btn !h-[40px] !px-3.5"
                    title="Review pending employee task deletion requests"
                  >
                    <ShieldAlert className="h-4 w-4 text-[#e0aa4b]" />
                    <span>Deletions</span>
                    {pendingRequestsCount > 0 && (
                      <span className="ml-0.5 rounded-full bg-rose-600 px-1.5 py-0.5 text-[10.5px] font-bold text-white leading-none">
                        {pendingRequestsCount}
                      </span>
                    )}
                  </button>
                )}

                {isOwnerOrAdmin && (
                  <button
                    type="button"
                    onClick={() => setIsPurgeModalOpen(true)}
                    className="wp-ht-ghost-btn !h-[40px] !px-3.5"
                    title="Scan and remove automated system test general tasks"
                  >
                    <Sparkles
                      className={`h-4 w-4 ${testTasksCount > 0 ? "text-rose-400" : "text-[#a99c83]"
                        }`}
                    />
                    <span>Clean Tests ({testTasksCount})</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleToggleCreateInset}
                  aria-expanded={createInsetOpen}
                  className={`wp-ht-new-btn ${createInsetOpen ? "wp-ht-new-btn-active" : ""}`}
                >
                  <Plus className="h-4 w-4 text-[#e4c686]" />
                  <span>New Task</span>
                </button>
              </div>
            </div>

            {/* Supervisor Pending Deletion Requests Alert */}
            {isOwnerOrAdmin && pendingRequestsCount > 0 && (
              <div className="mt-4 rounded-xl border border-[#d8a750]/55 bg-gradient-to-r from-[#2c1f0c]/85 via-[#18161a]/80 to-[#061026]/85 px-4 py-3 flex items-center justify-between gap-3 flex-wrap shadow-lg">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#e0aa4b]/50 bg-[#3a280d] text-[#f2c46d]">
                    <ShieldAlert className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="font-serif text-sm font-bold text-[#f7eed9]">
                      Action Required: {pendingRequestsCount} Deletion Request
                      {pendingRequestsCount === 1 ? "" : "s"} Pending
                    </p>
                    <p className="text-xs text-[#cbbda0]">
                      Employees requested deletion of supervisor-assigned tasks. Review context to approve or decline.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsReviewModalOpen(true)}
                  className="wp-ht-brass-action !min-h-[34px] !py-1.5 !px-4 !text-[13.5px]"
                >
                  Review ({pendingRequestsCount})
                </button>
              </div>
            )}

            {/* 6 Photorealistic Status Filter Pills */}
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

            {/* Sticky Bulk Action Bar when Select Multiple is active */}
            {isSelectMode && (
              <BulkTaskActionBar
                totalSelected={totalSelected}
                totalVisible={filteredItems.length}
                allSelected={allSelected}
                onSelectAll={selectAllVisible}
                onDeselectAll={deselectAll}
                onOpenDeleteDialog={() => setIsConfirmDeleteOpen(true)}
                onExitSelectMode={exitSelectMode}
                isDeleting={isDeleting}
              />
            )}

            {/* Query Error Notice (if backend query fails) */}
            {(internalError || studentError) && (
              <div className="mb-4 rounded-xl border border-rose-500/45 bg-rose-950/45 px-4 py-3 flex items-center justify-between gap-3 flex-wrap">
                <p className="text-xs text-rose-200">
                  Could not load all tasks:{" "}
                  {internalError?.message || studentError?.message || "Database error"}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    refetchInternal();
                    refetchStudent();
                  }}
                  className="wp-ht-ghost-btn !h-7 !text-xs"
                >
                  Retry
                </button>
              </div>
            )}

            {/* Main Task Tables + Riveted Brass Right Detail / Create Inset */}
            {isLoading ? (
              <div className="py-16 flex flex-col items-center justify-center gap-3 text-[#d6c9ae]">
                <Loader2 className="h-6 w-6 animate-spin text-[#d8b467]" />
                <span className="font-serif text-sm italic">Loading Tasks &amp; Case To-Dos...</span>
              </div>
            ) : (
              <div className="wp-ht-workspace">
                <div className="wp-ht-list-pane">
                  {renderSection(
                    "General Tasks",
                    generalItems,
                    'Click "+ New Task" in the upper right or adjust your filters.',
                    true
                  )}
                  {renderSection(
                    "Client-Facing Tasks",
                    clientItems,
                    "Assign a client-facing task from a student's Contact Detail workspace.",
                    true
                  )}
                  {renderSection(
                    "Case Tasks",
                    caseItems,
                    "Create case to-dos from any active student case or via + New Task.",
                    true
                  )}
                </div>

                {/* Desktop Riveted Brass-Framed Right Inset (>= 1024px) */}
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

            {/* Understated Brass Footer Summary */}
            <div className="mt-auto pt-4 border-t border-[#9a7b46]/28 flex items-center justify-between gap-2 flex-wrap text-[12.5px] text-[#b4a78c]">
              <span className="font-serif italic">
                {totalCompleteVisible} of {filteredItems.length} complete across all visible sections
              </span>
              <span className="text-[11.5px] text-[#8d97ae]">
                Synced live with Employee Workstation Zone (PG-053)
              </span>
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
            className="absolute inset-0 bg-[#000412]/80 backdrop-blur-[2px]"
            aria-hidden="true"
          />
          <div className="relative z-10 w-[min(410px,92vw)] h-full overflow-y-auto bg-[#000820] border-l border-[#b48f4c]/60 p-3.5 shadow-2xl">
            {insetBody}
          </div>
        </div>
      )}

      {/* Existing Preserved Modals */}
      <EditTaskModal
        task={editPayload}
        open={Boolean(editPayload)}
        onClose={() => setEditPayload(null)}
      />

      <ConfirmDeleteTasksDialog
        open={isConfirmDeleteOpen}
        onClose={() => setIsConfirmDeleteOpen(false)}
        onConfirm={handleBatchDelete}
        isDeleting={isDeleting}
        totalSelected={totalSelected}
        taskPreviews={selectedTaskPreviews}
      />

      <TaskDeleteRequestModal
        open={Boolean(requestDeleteTask)}
        onClose={() => setRequestDeleteTask(null)}
        task={requestDeleteTask}
      />

      <TaskDeletionReviewModal
        open={isReviewModalOpen}
        onClose={() => setIsReviewModalOpen(false)}
      />

      <PurgeTestTasksDialog
        open={isPurgeModalOpen}
        onClose={() => setIsPurgeModalOpen(false)}
        testTasksCount={testTasksCount}
        realTasksCount={realTasksCount}
        sampleTitles={testSampleTitles}
      />
    </ScopedErrorBoundary>
  );
}
