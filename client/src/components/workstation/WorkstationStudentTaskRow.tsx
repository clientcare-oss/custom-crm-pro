import React, { useState } from "react";
import {
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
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
import {
  formatDueCompact,
  getStatusPillClass,
  type WorkstationStudentTask,
} from "@/components/workstation/WorkstationTaskRow";

const STUDENT_STATUS_OPTIONS = ["Todo", "In Progress", "Done"] as const;
type StudentTaskStatus = (typeof STUDENT_STATUS_OPTIONS)[number];

interface StudentRowProps {
  task: WorkstationStudentTask;
  isDeletionPending: boolean;
  onEdit: (payload: TaskEditPayload) => void;
  onRequestDelete: (info: TaskToDeleteInfo) => void;
  onNavigate: (path: string) => void;
}

export function WorkstationStudentTaskRow({
  task,
  isDeletionPending,
  onEdit,
  onRequestDelete,
  onNavigate,
}: StudentRowProps) {
  const [expanded, setExpanded] = useState(false);
  const [addingStep, setAddingStep] = useState(false);
  const [newStepTitle, setNewStepTitle] = useState("");
  const utils = trpc.useUtils();

  const currentStatus = task.status ?? "Todo";
  const isDone = currentStatus === "Done";
  const steps = task.steps ?? [];
  const doneCount = steps.filter((s) => s.isComplete).length;
  const dueInfo = formatDueCompact(task.dueDate);
  const isOverdue = Boolean(dueInfo?.isOverdue && !isDone);

  const updateTask = trpc.tasks.update.useMutation({
    onSuccess: () => utils.tasks.getAll.invalidate(),
    onError: (err) => toast.error(err.message || "Could not update case task"),
  });

  const deleteTask = trpc.tasks.delete.useMutation({
    onSuccess: () => {
      utils.tasks.getAll.invalidate();
      toast.success("Case task removed");
    },
    onError: (err) => {
      if (err.message?.includes("Request delete from them?")) {
        onRequestDelete({
          id: task.id,
          title: task.title,
          type: "project",
          description: task.description,
          projectName: task.projectName,
          studentName: task.clientName,
          dueDate: task.dueDate,
          subtaskCount: steps.length,
        });
      } else {
        toast.error(err.message || "Failed to delete case task");
      }
    },
  });

  const toggleStep = trpc.tasks.toggleStep.useMutation({
    onSuccess: (_data, vars) => {
      utils.tasks.getAll.invalidate().then(() => {
        const nextSteps = steps.map((s) =>
          s.id === vars.stepId ? { ...s, isComplete: vars.isComplete } : s
        );
        if (nextSteps.length > 0 && nextSteps.every((s) => s.isComplete) && !isDone) {
          updateTask.mutate({ id: task.id, status: "Done" });
        }
      });
    },
    onError: (err) => toast.error(err.message || "Failed to update step"),
  });

  const addStep = trpc.tasks.addStep.useMutation({
    onSuccess: () => {
      utils.tasks.getAll.invalidate();
      setNewStepTitle("");
      setAddingStep(false);
    },
    onError: (err) => toast.error(err.message || "Failed to add step"),
  });

  const deleteStep = trpc.tasks.deleteStep.useMutation({
    onSuccess: () => utils.tasks.getAll.invalidate(),
    onError: (err) => toast.error(err.message || "Failed to delete step"),
  });

  const handleAddStep = () => {
    const trimmed = newStepTitle.trim();
    if (!trimmed) return;
    addStep.mutate({ taskId: task.id, title: trimmed });
  };

  return (
    <div
      className={`wp-wz-deck-task-card ${isDone ? "wp-wz-deck-task-complete" : ""} ${
        isOverdue ? "wp-wz-deck-task-overdue" : ""
      }`}
    >
      <div className="flex items-start sm:items-center gap-2.5 px-3.5 py-2.5">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="mt-1 sm:mt-0 text-[#9c8c70] hover:text-[#dfd0ae] transition-colors shrink-0 cursor-pointer"
          aria-label={expanded ? "Collapse case task" : "Expand case task"}
        >
          {expanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
        </button>

        <button
          type="button"
          onClick={() => updateTask.mutate({ id: task.id, status: isDone ? "In Progress" : "Done" })}
          disabled={updateTask.isPending}
          className="mt-0.5 sm:mt-0 shrink-0 text-[#9c8459] hover:text-[#cfb27c] transition-colors cursor-pointer"
          title={isDone ? "Reopen case task" : "Mark complete"}
          aria-label={isDone ? `Reopen ${task.title}` : `Complete ${task.title}`}
        >
          {isDone ? (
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
                isDone ? "line-through text-[#8c806a]" : "text-[#ebe2cc] hover:text-[#f5eedc]"
              }`}
            >
              {task.title}
            </button>

            <span className="wp-wz-deck-origin-chip wp-wz-deck-origin-case">Student Case</span>

            {task.priority && (
              <span
                className={`rounded px-1.5 py-0.5 text-[10px] font-semibold border ${
                  task.priority === "High"
                    ? "bg-[#381d18]/80 text-[#dca08e] border-[#8b4c3d]/60"
                    : task.priority === "Medium"
                    ? "bg-[#332715]/80 text-[#cfb37e] border-[#7e6237]/55"
                    : "bg-[#1b1814] text-[#9b9079] border-[#5f5038]/35"
                }`}
              >
                {task.priority}
              </span>
            )}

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
            {(task.clientName || task.projectName) && (
              <button
                type="button"
                onClick={() =>
                  task.studentContactId && onNavigate(`/students/${task.studentContactId}`)
                }
                className={`inline-flex items-center gap-1 text-[#c9b489] ${
                  task.studentContactId
                    ? "hover:text-[#e7d6b0] hover:underline underline-offset-2 cursor-pointer"
                    : "cursor-default"
                }`}
              >
                <FolderOpen className="h-3 w-3 text-[#9a7d4a]" />
                {[task.clientName, task.projectName].filter(Boolean).join(" · ")}
              </button>
            )}

            {task.assignedToUserName && (
              <span className="inline-flex items-center gap-1">
                <User className="h-3 w-3 opacity-75" />
                {task.assignedToUserName}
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

            {steps.length > 0 && (
              <span className="inline-flex items-center gap-1 text-[#b4a485]">
                <ListChecks className="h-3 w-3 text-[#9a7d4a]" />
                {doneCount}/{steps.length} steps
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <select
            value={currentStatus}
            onChange={(e) =>
              updateTask.mutate({ id: task.id, status: e.target.value as StudentTaskStatus })
            }
            disabled={updateTask.isPending}
            aria-label={`Change status for ${task.title}`}
            className={`wp-wz-deck-status-select ${getStatusPillClass(currentStatus)}`}
          >
            {STUDENT_STATUS_OPTIONS.map((opt) => (
              <option key={opt} value={opt} className="bg-[#161310] text-[#e8dec6]">
                {opt}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() =>
              onEdit({
                kind: "project",
                id: task.id,
                title: task.title,
                description: task.description,
                status: currentStatus,
                priority: task.priority,
                dueDate: task.dueDate,
                assignedToUserId: task.assignedToUserId,
                assignedTo: task.assignedTo,
                assignmentSource:
                  (task.assignmentSource as TaskEditPayload["assignmentSource"]) ?? null,
                assignedByName: task.assignedByName,
                studentContactId: task.studentContactId,
                seenByClient: task.seenByClient,
              })
            }
            className="wp-wz-deck-icon-btn"
            title="Edit case task"
            aria-label={`Edit ${task.title}`}
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => deleteTask.mutate({ id: task.id })}
            disabled={deleteTask.isPending}
            className="wp-wz-deck-icon-btn hover:!text-[#d58a76] hover:!border-[#8d4c3e]/60"
            title="Delete case task"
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

          <div className="pl-6 space-y-1.5">
            {steps.map((step) => (
              <div
                key={step.id}
                className="flex items-center justify-between gap-2 py-1 border-b border-[#7a6139]/14 last:border-0 group"
              >
                <button
                  type="button"
                  onClick={() =>
                    toggleStep.mutate({ stepId: step.id, isComplete: !step.isComplete })
                  }
                  className="flex items-center gap-2 text-left min-w-0 flex-1 cursor-pointer"
                >
                  {step.isComplete ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#78ab91] shrink-0" />
                  ) : (
                    <Circle className="h-3.5 w-3.5 text-[#8c7853] shrink-0" />
                  )}
                  <span
                    className={`text-[12.5px] truncate ${
                      step.isComplete ? "line-through text-[#7d725e]" : "text-[#ded3bc]"
                    }`}
                  >
                    {step.title}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => deleteStep.mutate({ stepId: step.id })}
                  className="opacity-0 group-hover:opacity-100 text-[#857860] hover:text-[#d58a76] transition-opacity p-0.5 cursor-pointer"
                  aria-label={`Delete step ${step.title}`}
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}

            {addingStep ? (
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="text"
                  autoFocus
                  value={newStepTitle}
                  onChange={(e) => setNewStepTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleAddStep();
                    if (e.key === "Escape") {
                      setAddingStep(false);
                      setNewStepTitle("");
                    }
                  }}
                  placeholder="Add case task step..."
                  className="wp-wz-deck-input flex-1 !h-7 !text-xs"
                />
                <button
                  type="button"
                  onClick={handleAddStep}
                  disabled={!newStepTitle.trim() || addStep.isPending}
                  className="wp-wz-deck-bronze-btn !h-7 !px-2.5 !text-xs"
                >
                  Add
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAddingStep(false);
                    setNewStepTitle("");
                  }}
                  className="wp-wz-deck-ghost-btn !h-7 !px-2 !text-xs"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setAddingStep(true)}
                className="inline-flex items-center gap-1 text-[11.5px] text-[#9e8d70] hover:text-[#d8c194] pt-0.5 transition-colors cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Add step
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
