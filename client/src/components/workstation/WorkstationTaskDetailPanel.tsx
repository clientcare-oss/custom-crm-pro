import React, { useEffect, useState } from "react";
import {
  Calendar,
  CheckCircle2,
  Circle,
  Clock,
  ExternalLink,
  FileSearch,
  FileText,
  FolderOpen,
  MessageSquare,
  Pencil,
  Phone,
  Plus,
  ShieldAlert,
  Trash2,
  User,
  Video,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { fireTaskCompletionAnimation } from "@/lib/taskCompletionCelebration";
import type { TaskEditPayload } from "@/components/EditTaskModal";
import type { TaskToDeleteInfo } from "@/components/tasks/TaskDeleteRequestModal";
import { TaskAssignmentBadge } from "@/components/tasks/TaskAssignmentBadge";
import { TaskDetailResourcesBlock } from "@/components/tasks/TaskDetailResourcesBlock";
import type { InternalTaskStatus } from "./WorkstationTaskRow";
import {
  formatDueColumn,
  formatEstMinutes,
  resolveTaskWorkAction,
  STATUS_DISPLAY_LABELS,
  type WorkstationTaskItem,
} from "./workstationTaskHelpers";

interface WorkstationTaskDetailPanelProps {
  item: WorkstationTaskItem;
  contacts: Array<{
    id: number;
    phone?: string | null;
    firstName?: string | null;
    lastName?: string | null;
  }>;
  isDeletionPending: boolean;
  isOwnerOrAdmin: boolean;
  onClose: () => void;
  onEdit: (payload: TaskEditPayload) => void;
  onRequestDelete: (info: TaskToDeleteInfo) => void;
  onNavigate: (path: string) => void;
}

const INTERNAL_STATUS_BUTTONS: Array<{ value: InternalTaskStatus; label: string }> = [
  { value: "not_started", label: "Not Started" },
  { value: "in_progress", label: "In Progress" },
  { value: "paused", label: "Paused" },
  { value: "stuck", label: "Stuck" },
  { value: "complete", label: "Complete" },
];

const PROJECT_STATUS_BUTTONS: Array<{ value: "Todo" | "In Progress" | "Done"; label: string }> = [
  { value: "Todo", label: "Not Started" },
  { value: "In Progress", label: "In Progress" },
  { value: "Done", label: "Complete" },
];

export function WorkstationTaskDetailPanel({
  item,
  contacts,
  isDeletionPending,
  isOwnerOrAdmin,
  onClose,
  onEdit,
  onRequestDelete,
  onNavigate,
}: WorkstationTaskDetailPanelProps) {
  const utils = trpc.useUtils();
  const [stuckDraft, setStuckDraft] = useState(item.stuckReason ?? "");
  const [estDraft, setEstDraft] = useState(
    item.estimatedMinutes ? String(item.estimatedMinutes) : ""
  );
  const [newStepTitle, setNewStepTitle] = useState("");
  const [addingStep, setAddingStep] = useState(false);

  useEffect(() => {
    setStuckDraft(item.stuckReason ?? "");
    setEstDraft(item.estimatedMinutes ? String(item.estimatedMinutes) : "");
    setNewStepTitle("");
    setAddingStep(false);
  }, [item.key, item.stuckReason, item.estimatedMinutes]);

  const invalidateAll = () => {
    utils.internalTasks.list.invalidate();
    utils.tasks.getAll.invalidate();
  };

  const updateInternal = trpc.internalTasks.update.useMutation({
    onSuccess: (_data, vars) => {
      invalidateAll();
      if (vars.status === "complete" && !item.isComplete) {
        fireTaskCompletionAnimation();
      }
    },
    onError: (err) => toast.error(err.message || "Could not update task"),
  });

  const updateProject = trpc.tasks.update.useMutation({
    onSuccess: (_data, vars) => {
      invalidateAll();
      if (vars.status === "Done" && !item.isComplete) {
        fireTaskCompletionAnimation();
      }
    },
    onError: (err) => toast.error(err.message || "Could not update case task"),
  });

  const deleteInternal = trpc.internalTasks.delete.useMutation({
    onSuccess: () => {
      invalidateAll();
      toast.success("Task removed");
      onClose();
    },
    onError: (err) => {
      if (err.message?.includes("Request delete from them?")) {
        onRequestDelete({
          id: item.id,
          title: item.title,
          type: "general",
          description: item.description,
          projectName: item.projectName,
          studentName: item.linkedStudentName,
          dueDate: item.dueDate,
          subtaskCount: item.checklistTotal,
        });
      } else {
        toast.error(err.message || "Failed to delete task");
      }
    },
  });

  const deleteProject = trpc.tasks.delete.useMutation({
    onSuccess: () => {
      invalidateAll();
      toast.success("Case task removed");
      onClose();
    },
    onError: (err) => {
      if (err.message?.includes("Request delete from them?")) {
        onRequestDelete({
          id: item.id,
          title: item.title,
          type: "project",
          description: item.description,
          projectName: item.projectName,
          studentName: item.linkedStudentName,
          dueDate: item.dueDate,
          subtaskCount: item.checklistTotal,
        });
      } else {
        toast.error(err.message || "Failed to delete case task");
      }
    },
  });

  const toggleSubtask = trpc.internalTasks.toggleSubtask.useMutation({
    onSuccess: (_d, vars) => {
      utils.internalTasks.list.invalidate().then(() => {
        const subs = item.rawInternal?.subtasks ?? [];
        const updated = subs.map((s) =>
          s.id === vars.subtaskId ? { ...s, isComplete: vars.isComplete } : s
        );
        if (updated.length > 0 && updated.every((s) => s.isComplete) && !item.isComplete) {
          updateInternal.mutate({ id: item.id, status: "complete" });
        }
      });
    },
    onError: (err) => toast.error(err.message || "Could not update step"),
  });

  const addSubtask = trpc.internalTasks.addSubtask.useMutation({
    onSuccess: () => {
      invalidateAll();
      setNewStepTitle("");
      setAddingStep(false);
    },
    onError: (err) => toast.error(err.message || "Could not add step"),
  });

  const deleteSubtask = trpc.internalTasks.deleteSubtask.useMutation({
    onSuccess: invalidateAll,
    onError: (err) => toast.error(err.message || "Could not remove step"),
  });

  const toggleProjectStep = trpc.tasks.toggleStep.useMutation({
    onSuccess: (_d, vars) => {
      utils.tasks.getAll.invalidate().then(() => {
        const steps = item.rawStudent?.steps ?? [];
        const updated = steps.map((s) =>
          s.id === vars.stepId ? { ...s, isComplete: vars.isComplete } : s
        );
        if (updated.length > 0 && updated.every((s) => s.isComplete) && !item.isComplete) {
          updateProject.mutate({ id: item.id, status: "Done" });
        }
      });
    },
    onError: (err) => toast.error(err.message || "Could not update step"),
  });

  const addProjectStep = trpc.tasks.addStep.useMutation({
    onSuccess: () => {
      invalidateAll();
      setNewStepTitle("");
      setAddingStep(false);
    },
    onError: (err) => toast.error(err.message || "Could not add step"),
  });

  const deleteProjectStep = trpc.tasks.deleteStep.useMutation({
    onSuccess: invalidateAll,
    onError: (err) => toast.error(err.message || "Could not remove step"),
  });

  const workAction = resolveTaskWorkAction(item, contacts);
  const dueInfo = formatDueColumn(item.dueDate, item.isComplete);
  const checklistItems =
    item.kind === "general"
      ? (item.rawInternal?.subtasks ?? []).map((s) => ({
          id: s.id,
          title: s.title,
          isComplete: s.isComplete,
        }))
      : (item.rawStudent?.steps ?? []).map((s) => ({
          id: s.id,
          title: s.title,
          isComplete: s.isComplete,
        }));

  const handleTriggerWorkAction = () => {
    if (!workAction) return;
    if (workAction.kind === "records_review") {
      if (item.kind === "general" && item.normalizedStatus !== "in_progress" && item.normalizedStatus !== "complete") {
        updateInternal.mutate({ id: item.id, status: "in_progress" });
      } else if (item.kind === "project" && item.normalizedStatus !== "in_progress" && item.normalizedStatus !== "complete") {
        updateProject.mutate({ id: item.id, status: "In Progress" });
      }
      if (workAction.targetPath) {
        onNavigate(workAction.targetPath);
      }
      return;
    }
    if (workAction.telHref) {
      window.open(workAction.telHref, "_self");
      return;
    }
    if (workAction.externalUrl) {
      window.open(workAction.externalUrl, "_blank", "noopener,noreferrer");
      return;
    }
    if (workAction.targetPath) {
      onNavigate(workAction.targetPath);
    }
  };

  const handleSaveStuckReason = () => {
    if (item.kind !== "general") return;
    updateInternal.mutate(
      {
        id: item.id,
        status: "stuck",
        stuckReason: stuckDraft.trim() || null,
      },
      { onSuccess: () => toast.success("Blocker reason saved") }
    );
  };

  const handleSaveEstTime = () => {
    if (item.kind !== "general") return;
    const parsed = estDraft.trim() ? parseInt(estDraft.trim(), 10) : null;
    if (parsed !== null && (!Number.isFinite(parsed) || parsed <= 0)) {
      toast.error("Enter a positive number of minutes");
      return;
    }
    updateInternal.mutate(
      { id: item.id, estimatedMinutes: parsed },
      { onSuccess: () => toast.success("Estimated time updated") }
    );
  };

  const handleAddChecklistStep = () => {
    const trimmed = newStepTitle.trim();
    if (!trimmed) return;
    if (item.kind === "general") {
      addSubtask.mutate({ taskId: item.id, title: trimmed });
    } else {
      addProjectStep.mutate({ taskId: item.id, title: trimmed });
    }
  };

  const handleOpenEdit = () => {
    if (item.kind === "general" && item.rawInternal) {
      const t = item.rawInternal;
      onEdit({
        kind: "internal",
        id: t.id,
        title: t.title,
        description: t.description,
        status: t.status,
        priority: t.priority ?? null,
        assigneeId: t.assigneeId,
        assigneeContactId: t.assigneeContactId ?? null,
        assignmentSource: (t.assignmentSource as TaskEditPayload["assignmentSource"]) ?? null,
        assignedByName: t.assignedByName,
        dueDate: t.dueDate,
        linkedStudentId: t.linkedStudentId ?? null,
      });
    } else if (item.rawStudent) {
      const t = item.rawStudent;
      onEdit({
        kind: "project",
        id: t.id,
        title: t.title,
        description: t.description,
        status: t.status ?? "Todo",
        priority: t.priority,
        dueDate: t.dueDate,
        assignedToUserId: t.assignedToUserId,
        assignedTo: t.assignedTo,
        assignmentSource: (t.assignmentSource as TaskEditPayload["assignmentSource"]) ?? null,
        assignedByName: t.assignedByName,
        studentContactId: t.studentContactId,
        seenByClient: t.seenByClient,
      });
    }
  };

  const handleDelete = () => {
    if (isDeletionPending) {
      toast.info("A deletion request for this task is already pending review.");
      return;
    }
    if (!isOwnerOrAdmin) {
      onRequestDelete({
        id: item.id,
        title: item.title,
        type: item.kind === "general" ? "general" : "project",
        description: item.description,
        projectName: item.projectName,
        studentName: item.linkedStudentName,
        dueDate: item.dueDate,
        subtaskCount: item.checklistTotal,
      });
      return;
    }
    if (item.kind === "general") {
      deleteInternal.mutate({ id: item.id });
    } else {
      deleteProject.mutate({ id: item.id });
    }
  };

  const WorkIcon =
    workAction?.kind === "call"
      ? Phone
      : workAction?.kind === "meeting"
      ? Video
      : workAction?.kind === "records_review"
      ? FileSearch
      : workAction?.kind === "file"
      ? FileText
      : workAction?.kind === "messages"
      ? MessageSquare
      : FolderOpen;

  return (
    <div className="wp-ht-inset-card space-y-4">
      <span className="wp-ht-rivet top-2 left-2" aria-hidden="true" />
      <span className="wp-ht-rivet top-2 right-2" aria-hidden="true" />
      <span className="wp-ht-rivet bottom-2 left-2" aria-hidden="true" />
      <span className="wp-ht-rivet bottom-2 right-2" aria-hidden="true" />

      {/* Top row: Category chip & Close button */}
      <div className="flex items-center justify-between gap-2 pt-1 pr-1">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-[10.5px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-[#081534] border border-[#8e7040]/45 text-[#d4be92]">
            {item.category === "general"
              ? "General Task"
              : item.category === "client"
              ? "Client-Facing"
              : "Case Task"}
          </span>
          <TaskAssignmentBadge
            source={item.assignmentSource}
            assignedByName={item.assignedByName}
            compact
          />
        </div>

        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded text-[#a99c83] hover:text-[#f5eedb] hover:bg-white/10 transition-colors cursor-pointer"
          aria-label="Close task details"
          title="Close task details (Esc)"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Title & Instructions */}
      <div className="space-y-2">
        <h3 className="font-serif text-[22px] font-semibold text-[#f7f0dd] leading-tight break-words">
          {item.title}
        </h3>
        {item.description ? (
          <p className="text-[13.5px] leading-relaxed text-[#ddd3bc] whitespace-pre-wrap break-words">
            {item.description}
          </p>
        ) : (
          <p className="text-[12.5px] italic text-[#8a93a8]">
            No task instructions recorded yet.
          </p>
        )}
      </div>

      {/* Contextual Primary Work Action (e.g., "Start call", "Open Student Dossier") */}
      {workAction && (
        <div className="space-y-1">
          <button
            type="button"
            onClick={handleTriggerWorkAction}
            className="wp-ht-brass-action w-full"
          >
            <WorkIcon className="h-4 w-4 shrink-0" />
            <span>{workAction.label}</span>
          </button>
          {workAction.subtitle && (
            <p className="text-[11px] text-center text-[#9ca4b8]">{workAction.subtitle}</p>
          )}
        </div>
      )}

      {/* Meta Summary */}
      <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#9a7b46]/25 text-[12px] text-[#c7bea8]">
        <div className="flex items-center gap-1.5 min-w-0">
          <User className="h-3.5 w-3.5 text-[#a98b54] shrink-0" />
          <span className="truncate">{item.assigneeName || "Unassigned"}</span>
        </div>
        <div className="flex items-center gap-1.5 min-w-0">
          <Calendar className="h-3.5 w-3.5 text-[#a98b54] shrink-0" />
          <span className={dueInfo.isOverdue ? "text-[#dc8a7c] font-medium" : ""}>
            {dueInfo.label}
          </span>
        </div>
        <div className="flex items-center gap-1.5 min-w-0">
          <Clock className="h-3.5 w-3.5 text-[#a98b54] shrink-0" />
          <span>{formatEstMinutes(item.estimatedMinutes)}</span>
        </div>
        <div className="flex items-center gap-1.5 min-w-0">
          <span className={`wp-ht-dot wp-ht-dot-${item.normalizedStatus}`} />
          <span className="truncate">{STATUS_DISPLAY_LABELS[item.normalizedStatus]}</span>
        </div>
      </div>

      {/* Existing Status Controls */}
      <div className="space-y-1.5 pt-2 border-t border-[#9a7b46]/25">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-[#a99c83]">
          Status
        </div>
        {item.kind === "general" ? (
          <div className="flex flex-wrap gap-1.5">
            {INTERNAL_STATUS_BUTTONS.map((opt) => {
              const active = item.rawStatus === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  disabled={updateInternal.isPending}
                  onClick={() => updateInternal.mutate({ id: item.id, status: opt.value })}
                  className={`px-2.5 py-1 rounded text-[11.5px] font-medium border transition-colors cursor-pointer ${
                    active
                      ? "bg-[#b4904d] text-[#091122] border-[#dfc185] font-semibold"
                      : "bg-[#030b20] text-[#dfd6c2] border-[#8c7040]/45 hover:border-[#bfa066]"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {PROJECT_STATUS_BUTTONS.map((opt) => {
              const active = item.rawStatus === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  disabled={updateProject.isPending}
                  onClick={() => updateProject.mutate({ id: item.id, status: opt.value })}
                  className={`px-2.5 py-1 rounded text-[11.5px] font-medium border transition-colors cursor-pointer ${
                    active
                      ? "bg-[#b4904d] text-[#091122] border-[#dfc185] font-semibold"
                      : "bg-[#030b20] text-[#dfd6c2] border-[#8c7040]/45 hover:border-[#bfa066]"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Stuck Blocker Reason Editor (General Tasks) */}
      {item.kind === "general" && item.normalizedStatus === "stuck" && (
        <div className="space-y-1.5 rounded-md border border-[#a85549]/55 bg-[#1b0c14]/75 p-2.5">
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#e29b8e]">
            Blocker / Stuck Reason
          </label>
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={stuckDraft}
              onChange={(e) => setStuckDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleSaveStuckReason();
              }}
              placeholder="e.g., Waiting for school records..."
              className="wp-ht-input flex-1 !h-8 !text-xs"
            />
            <button
              type="button"
              onClick={handleSaveStuckReason}
              disabled={updateInternal.isPending}
              className="wp-ht-ghost-btn !h-8 !px-2.5 !text-xs shrink-0"
            >
              Save
            </button>
          </div>
        </div>
      )}

      {/* Saved Progress & Est. Time Editor (General Tasks) */}
      {item.kind === "general" && (
        <div className="space-y-2.5 pt-2 border-t border-[#9a7b46]/25">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#a99c83]">
              Progress
            </span>
            <span className="text-[11.5px] text-[#c7bea8]">
              {item.resolvedProgress !== null
                ? `${item.resolvedProgress}%${
                    item.progressSource === "checklist" ? " (from steps)" : ""
                  }`
                : "Not tracked (—)"}
            </span>
          </div>

          <div className="flex items-center gap-1 flex-wrap">
            {[0, 25, 40, 60, 80, 100].map((pct) => {
              const active = item.savedProgressPercent === pct;
              return (
                <button
                  key={pct}
                  type="button"
                  disabled={updateInternal.isPending}
                  onClick={() => updateInternal.mutate({ id: item.id, progressPercent: pct })}
                  className={`px-2 py-0.5 rounded text-[11px] tabular-nums border cursor-pointer ${
                    active
                      ? "bg-[#9d7c41] text-[#091122] border-[#d6b779] font-semibold"
                      : "bg-[#030b20] text-[#cfc5ae] border-[#7c6438]/40 hover:border-[#b59458]"
                  }`}
                >
                  {pct}%
                </button>
              );
            })}
            {item.savedProgressPercent !== null && (
              <button
                type="button"
                disabled={updateInternal.isPending}
                onClick={() => updateInternal.mutate({ id: item.id, progressPercent: null })}
                className="px-2 py-0.5 rounded text-[11px] text-[#9aa3b8] hover:text-[#f5eedb] cursor-pointer"
                title="Clear saved progress"
              >
                Clear
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <label className="text-[11px] uppercase tracking-wider text-[#a99c83] shrink-0">
              Est. min
            </label>
            <input
              type="number"
              min={1}
              max={10080}
              value={estDraft}
              onChange={(e) => setEstDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleSaveEstTime();
              }}
              placeholder="e.g. 15"
              className="wp-ht-input !h-7 !w-24 !text-xs"
            />
            <button
              type="button"
              onClick={handleSaveEstTime}
              disabled={updateInternal.isPending}
              className="wp-ht-ghost-btn !h-7 !px-2.5 !text-[11.5px]"
            >
              Set
            </button>
          </div>
        </div>
      )}

      {/* Checklist / Subtasks */}
      <div className="space-y-1.5 pt-2 border-t border-[#9a7b46]/25">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#a99c83]">
            Checklist ({item.checklistDone}/{item.checklistTotal})
          </span>
          {!addingStep && (
            <button
              type="button"
              onClick={() => setAddingStep(true)}
              className="inline-flex items-center gap-1 text-[11px] text-[#cbb383] hover:text-[#f5eedb] cursor-pointer"
            >
              <Plus className="h-3 w-3" />
              Add step
            </button>
          )}
        </div>

        {checklistItems.length > 0 && (
          <div className="space-y-1 max-h-40 overflow-y-auto pr-1">
            {checklistItems.map((step) => (
              <div
                key={step.id}
                className="flex items-center justify-between gap-2 py-1 border-b border-[#8e7040]/15 last:border-0 group"
              >
                <button
                  type="button"
                  onClick={() =>
                    item.kind === "general"
                      ? toggleSubtask.mutate({ subtaskId: step.id, isComplete: !step.isComplete })
                      : toggleProjectStep.mutate({ stepId: step.id, isComplete: !step.isComplete })
                  }
                  className="flex items-center gap-2 text-left min-w-0 flex-1 cursor-pointer"
                >
                  {step.isComplete ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#66b87b] shrink-0" />
                  ) : (
                    <Circle className="h-3.5 w-3.5 text-[#9a7e4a] shrink-0" />
                  )}
                  <span
                    className={`text-[12.5px] truncate ${
                      step.isComplete ? "line-through text-[#828aa0]" : "text-[#e9e0ca]"
                    }`}
                  >
                    {step.title}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    item.kind === "general"
                      ? deleteSubtask.mutate({ subtaskId: step.id })
                      : deleteProjectStep.mutate({ stepId: step.id })
                  }
                  className="opacity-0 group-hover:opacity-100 text-[#8991a6] hover:text-[#dc8a7c] p-0.5 cursor-pointer"
                  aria-label={`Delete step ${step.title}`}
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        {addingStep && (
          <div className="flex items-center gap-1.5 pt-1">
            <input
              type="text"
              autoFocus
              value={newStepTitle}
              onChange={(e) => setNewStepTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleAddChecklistStep();
                if (e.key === "Escape") {
                  setAddingStep(false);
                  setNewStepTitle("");
                }
              }}
              placeholder="Step description..."
              className="wp-ht-input flex-1 !h-7 !text-xs"
            />
            <button
              type="button"
              onClick={handleAddChecklistStep}
              disabled={!newStepTitle.trim() || addSubtask.isPending || addProjectStep.isPending}
              className="wp-ht-ghost-btn !h-7 !px-2.5 !text-xs"
            >
              Add
            </button>
          </div>
        )}
      </div>

      {/* Linked Student File & Manageable Resources */}
      {item.kind === "general" ? (
        <TaskDetailResourcesBlock
          taskId={item.id}
          linkedFileName={item.linkedFileName}
          linkedFileUrl={item.linkedFileUrl}
          resources={item.rawInternal?.resources ?? []}
        />
      ) : item.linkedFileUrl ? (
        <div className="space-y-1.5 pt-2 border-t border-[#9a7b46]/25">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#a99c83]">
            Attached File
          </div>
          <a
            href={item.linkedFileUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 text-xs text-[#d6be90] hover:text-[#f5eedb] truncate"
          >
            <FileText className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{item.linkedFileName || "Linked file"}</span>
            <ExternalLink className="h-3 w-3 shrink-0 opacity-70" />
          </a>
        </div>
      ) : null}

      {/* Footer Actions: Edit & Permission-Respecting Delete */}
      <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#9a7b46]/28">
        <button type="button" onClick={handleOpenEdit} className="wp-ht-ghost-btn flex-1">
          <Pencil className="h-3.5 w-3.5" />
          <span>Edit</span>
        </button>

        <button
          type="button"
          onClick={handleDelete}
          disabled={deleteInternal.isPending || deleteProject.isPending}
          className="wp-ht-ghost-btn flex-1 hover:!border-[#a35348]/75 hover:!text-[#e5a296]"
        >
          {isDeletionPending ? (
            <>
              <ShieldAlert className="h-3.5 w-3.5 text-[#d8a76c]" />
              <span>Pending</span>
            </>
          ) : (
            <>
              <Trash2 className="h-3.5 w-3.5" />
              <span>{isOwnerOrAdmin ? "Delete" : "Request Delete"}</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
