import React, { useState } from "react";
import {
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  ExternalLink,
  FileText,
  FolderOpen,
  ListChecks,
  Pencil,
  Plus,
  ShieldAlert,
  Trash2,
  User,
} from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import type { TaskEditPayload } from "@/components/EditTaskModal";
import type { TaskToDeleteInfo } from "@/components/tasks/TaskDeleteRequestModal";
import { TaskAssignmentBadge } from "@/components/tasks/TaskAssignmentBadge";

export type InternalTaskStatus = "not_started" | "in_progress" | "paused" | "stuck" | "complete";

export interface WorkstationSubtask {
  id: number;
  taskId: number;
  title: string;
  isComplete: boolean;
  assigneeName?: string | null;
  dueDate?: Date | string | null;
}

export interface WorkstationInternalTask {
  id: number;
  title: string;
  description: string | null;
  status: InternalTaskStatus;
  assignmentSource?: string | null;
  assignedByName?: string | null;
  projectId: number | null;
  projectName: string | null;
  assigneeId: number | null;
  assigneeName: string | null;
  dueDate: Date | string | null;
  subtasks: WorkstationSubtask[];
  linkedFileId?: number | null;
  linkedFileName?: string | null;
  linkedFileUrl?: string | null;
  linkedStudentId?: number | null;
  linkedStudentName?: string | null;
}

export interface WorkstationStudentTask {
  id: number;
  title: string;
  description: string | null;
  status: string | null;
  priority: string | null;
  assignmentSource?: string | null;
  assignedByName?: string | null;
  dueDate: Date | string | null;
  assignedTo: number | null;
  assignedToUserId: number | null;
  assignedToUserName: string | null;
  clientName: string | null;
  projectName: string | null;
  seenByClient: boolean;
  studentContactId?: number;
  steps: { id: number; taskId: number; title: string; isComplete: boolean; sortOrder: number }[];
}

const INTERNAL_STATUS_LABELS: Record<InternalTaskStatus, string> = {
  not_started: "Not Started",
  in_progress: "In Progress",
  paused: "Paused",
  stuck: "Stuck",
  complete: "Complete",
};

export function formatDueCompact(
  raw: Date | string | null | undefined
): { label: string; isOverdue: boolean } | null {
  if (!raw) return null;
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return null;
  const now = new Date();
  const isOverdue = dt.getTime() < now.getTime();
  const hasTime = dt.getHours() !== 0 || dt.getMinutes() !== 0;
  const label = hasTime
    ? dt.toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })
    : dt.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  return { label, isOverdue };
}

export function getStatusPillClass(status: string): string {
  const s = status.toLowerCase();
  if (s === "complete" || s === "done") return "wp-wz-status-complete";
  if (s === "in_progress" || s === "in progress") return "wp-wz-status-progress";
  if (s === "stuck") return "wp-wz-status-stuck";
  if (s === "paused") return "wp-wz-status-paused";
  return "wp-wz-status-idle";
}

interface InternalRowProps {
  task: WorkstationInternalTask;
  isDeletionPending: boolean;
  onEdit: (payload: TaskEditPayload) => void;
  onRequestDelete: (info: TaskToDeleteInfo) => void;
  onNavigate: (path: string) => void;
}

export function WorkstationInternalTaskRow({
  task,
  isDeletionPending,
  onEdit,
  onRequestDelete,
  onNavigate,
}: InternalRowProps) {
  const [expanded, setExpanded] = useState(false);
  const [addingSubtask, setAddingSubtask] = useState(false);
  const [newSubtaskTitle, setNewSubtaskTitle] = useState("");
  const utils = trpc.useUtils();

  const isComplete = task.status === "complete";
  const subtasks = task.subtasks ?? [];
  const doneCount = subtasks.filter((s) => s.isComplete).length;
  const dueInfo = formatDueCompact(task.dueDate);
  const isOverdue = Boolean(dueInfo?.isOverdue && !isComplete);

  const updateStatus = trpc.internalTasks.update.useMutation({
    onSuccess: () => utils.internalTasks.list.invalidate(),
    onError: (err) => toast.error(err.message || "Could not update task status"),
  });

  const deleteTask = trpc.internalTasks.delete.useMutation({
    onSuccess: () => {
      utils.internalTasks.list.invalidate();
      toast.success("Task removed");
    },
    onError: (err) => {
      if (err.message?.includes("Request delete from them?")) {
        onRequestDelete({
          id: task.id,
          title: task.title,
          type: "general",
          description: task.description,
          projectName: task.projectName,
          studentName: task.linkedStudentName,
          dueDate: task.dueDate,
          subtaskCount: subtasks.length,
        });
      } else {
        toast.error(err.message || "Failed to delete task");
      }
    },
  });

  const toggleSubtask = trpc.internalTasks.toggleSubtask.useMutation({
    onSuccess: (_data, vars) => {
      utils.internalTasks.list.invalidate().then(() => {
        const nextSubs = subtasks.map((s) =>
          s.id === vars.subtaskId ? { ...s, isComplete: vars.isComplete } : s
        );
        if (nextSubs.length > 0 && nextSubs.every((s) => s.isComplete) && !isComplete) {
          updateStatus.mutate({ id: task.id, status: "complete" });
        }
      });
    },
    onError: (err) => toast.error(err.message || "Failed to update subtask"),
  });

  const addSubtask = trpc.internalTasks.addSubtask.useMutation({
    onSuccess: () => {
      utils.internalTasks.list.invalidate();
      setNewSubtaskTitle("");
      setAddingSubtask(false);
    },
    onError: (err) => toast.error(err.message || "Failed to add subtask"),
  });

  const deleteSubtask = trpc.internalTasks.deleteSubtask.useMutation({
    onSuccess: () => utils.internalTasks.list.invalidate(),
    onError: (err) => toast.error(err.message || "Failed to delete subtask"),
  });

  const handleAddSubtask = () => {
    const trimmed = newSubtaskTitle.trim();
    if (!trimmed) return;
    addSubtask.mutate({ taskId: task.id, title: trimmed });
  };

  return (
    <div
      className={`wp-wz-deck-task-card ${isComplete ? "wp-wz-deck-task-complete" : ""} ${
        isOverdue ? "wp-wz-deck-task-overdue" : ""
      }`}
    >
      <div className="flex items-start sm:items-center gap-2.5 px-3.5 py-2.5">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="mt-1 sm:mt-0 text-[#9c8c70] hover:text-[#dfd0ae] transition-colors shrink-0 cursor-pointer"
          aria-label={expanded ? "Collapse task details" : "Expand task details"}
        >
          {expanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
        </button>

        <button
          type="button"
          onClick={() =>
            updateStatus.mutate({
              id: task.id,
              status: isComplete ? "in_progress" : "complete",
            })
          }
          disabled={updateStatus.isPending}
          className="mt-0.5 sm:mt-0 shrink-0 text-[#9c8459] hover:text-[#cfb27c] transition-colors cursor-pointer"
          title={isComplete ? "Reopen task" : "Mark complete"}
          aria-label={isComplete ? `Reopen ${task.title}` : `Complete ${task.title}`}
        >
          {isComplete ? (
            <CheckCircle2 className="h-[18px] w-[18px] text-[#78ab91]" />
          ) : (
            <Circle className="h-[18px] w-[18px]" />
          )}
        </button>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className={`text-left text-[14.5px] font-medium leading-snug transition-colors cursor-pointer ${
                isComplete
                  ? "line-through text-[#8c806a]"
                  : "text-[#ebe2cc] hover:text-[#f5eedc]"
              }`}
            >
              {task.title}
            </button>

            <span className="wp-wz-deck-origin-chip">General</span>

            {isDeletionPending && (
              <span className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold bg-[#3a2614]/80 text-[#d8a76c] border border-[#8f6736]/55">
                <ShieldAlert className="h-3 w-3" />
                Delete Pending
              </span>
            )}

            <TaskAssignmentBadge
              source={task.assignmentSource}
              assignedByName={task.assignedByName}
              compact
            />
          </div>

          <div className="flex items-center gap-3 mt-1 flex-wrap text-[11.5px] text-[#9c8e73]">
            {task.projectName && (
              <span className="inline-flex items-center gap-1 text-[#bfb090]">
                <FolderOpen className="h-3 w-3 text-[#9a7d4a]" />
                {task.projectName}
              </span>
            )}

            {task.linkedStudentName && (
              <button
                type="button"
                onClick={() => task.linkedStudentId && onNavigate(`/students/${task.linkedStudentId}`)}
                className="inline-flex items-center gap-1 text-[#c9b489] hover:text-[#e7d6b0] underline-offset-2 hover:underline cursor-pointer"
              >
                <User className="h-3 w-3 text-[#9a7d4a]" />
                {task.linkedStudentName}
              </button>
            )}

            {task.assigneeName && (
              <span className="inline-flex items-center gap-1">
                <User className="h-3 w-3 opacity-75" />
                {task.assigneeName}
              </span>
            )}

            {dueInfo && (
              <span
                className={`inline-flex items-center gap-1 ${
                  isOverdue ? "text-[#d58a76] font-medium" : ""
                }`}
              >
                <Calendar className="h-3 w-3 opacity-80" />
                {isOverdue ? `Overdue · ${dueInfo.label}` : dueInfo.label}
              </span>
            )}

            {subtasks.length > 0 && (
              <span className="inline-flex items-center gap-1 text-[#b4a485]">
                <ListChecks className="h-3 w-3 text-[#9a7d4a]" />
                {doneCount}/{subtasks.length} steps
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <select
            value={task.status}
            onChange={(e) =>
              updateStatus.mutate({
                id: task.id,
                status: e.target.value as InternalTaskStatus,
              })
            }
            disabled={updateStatus.isPending}
            aria-label={`Change status for ${task.title}`}
            className={`wp-wz-deck-status-select ${getStatusPillClass(task.status)}`}
          >
            {(Object.entries(INTERNAL_STATUS_LABELS) as [InternalTaskStatus, string][]).map(
              ([val, label]) => (
                <option key={val} value={val} className="bg-[#161310] text-[#e8dec6]">
                  {label}
                </option>
              )
            )}
          </select>

          <button
            type="button"
            onClick={() =>
              onEdit({
                kind: "internal",
                id: task.id,
                title: task.title,
                description: task.description,
                status: task.status,
                assigneeId: task.assigneeId,
                assignmentSource:
                  (task.assignmentSource as TaskEditPayload["assignmentSource"]) ?? null,
                assignedByName: task.assignedByName,
                dueDate: task.dueDate,
                linkedStudentId: task.linkedStudentId ?? null,
              })
            }
            className="wp-wz-deck-icon-btn"
            title="Edit task"
            aria-label={`Edit ${task.title}`}
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => deleteTask.mutate({ id: task.id })}
            disabled={deleteTask.isPending}
            className="wp-wz-deck-icon-btn hover:!text-[#d58a76] hover:!border-[#8d4c3e]/60"
            title="Delete task"
            aria-label={`Delete ${task.title}`}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {expanded && (
        <div className="px-4 pb-3 pt-2 border-t border-[#7a6139]/25 bg-[#110f0c]/88 space-y-2.5">
          {task.description && (
            <p className="text-[12.5px] leading-relaxed text-[#c6baa0] whitespace-pre-wrap pl-6">
              {task.description}
            </p>
          )}

          {task.linkedFileName && task.linkedFileUrl && (
            <div className="pl-6">
              <a
                href={task.linkedFileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs text-[#cfb583] hover:text-[#e8d5ae] border border-[#7c633a]/40 bg-[#1a1712] rounded px-2.5 py-1 transition-colors"
              >
                <FileText className="h-3.5 w-3.5 text-[#a1824d]" />
                <span>{task.linkedFileName}</span>
                <ExternalLink className="h-3 w-3 opacity-70" />
              </a>
            </div>
          )}

          <div className="pl-6 space-y-1.5">
            {subtasks.map((sub) => (
              <div
                key={sub.id}
                className="flex items-center justify-between gap-2 py-1 border-b border-[#7a6139]/14 last:border-0 group"
              >
                <button
                  type="button"
                  onClick={() =>
                    toggleSubtask.mutate({ subtaskId: sub.id, isComplete: !sub.isComplete })
                  }
                  className="flex items-center gap-2 text-left min-w-0 flex-1 cursor-pointer"
                >
                  {sub.isComplete ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#78ab91] shrink-0" />
                  ) : (
                    <Circle className="h-3.5 w-3.5 text-[#8c7853] shrink-0" />
                  )}
                  <span
                    className={`text-[12.5px] truncate ${
                      sub.isComplete ? "line-through text-[#7d725e]" : "text-[#ded3bc]"
                    }`}
                  >
                    {sub.title}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => deleteSubtask.mutate({ subtaskId: sub.id })}
                  className="opacity-0 group-hover:opacity-100 text-[#857860] hover:text-[#d58a76] transition-opacity p-0.5 cursor-pointer"
                  aria-label={`Delete subtask ${sub.title}`}
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}

            {addingSubtask ? (
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="text"
                  autoFocus
                  value={newSubtaskTitle}
                  onChange={(e) => setNewSubtaskTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleAddSubtask();
                    if (e.key === "Escape") {
                      setAddingSubtask(false);
                      setNewSubtaskTitle("");
                    }
                  }}
                  placeholder="Add subtask step..."
                  className="wp-wz-deck-input flex-1 !h-7 !text-xs"
                />
                <button
                  type="button"
                  onClick={handleAddSubtask}
                  disabled={!newSubtaskTitle.trim() || addSubtask.isPending}
                  className="wp-wz-deck-bronze-btn !h-7 !px-2.5 !text-xs"
                >
                  Add
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAddingSubtask(false);
                    setNewSubtaskTitle("");
                  }}
                  className="wp-wz-deck-ghost-btn !h-7 !px-2 !text-xs"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setAddingSubtask(true)}
                className="inline-flex items-center gap-1 text-[11.5px] text-[#9e8d70] hover:text-[#d8c194] pt-0.5 transition-colors cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Add subtask
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
