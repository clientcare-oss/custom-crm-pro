import React from "react";
import { ChevronRight } from "lucide-react";
import type { ClientTaskItem } from "./portalTaskTypes";

interface TaskPaperListSheetProps {
  tasks: ClientTaskItem[];
  onSelectTask: (taskId: string) => void;
}

/**
 * Archival Cotton-Paper Checklist View rendered directly inside the Admiralty Task Docket.
 * Displays ONLY open/pending tasks (completed tasks live strictly in the Completed tasks tray below).
 * Clicking any row navigates directly to that task's individual detail sheet on the paper.
 */
export function TaskPaperListSheet({
  tasks,
  onSelectTask,
}: TaskPaperListSheetProps) {
  const openTasks = tasks.filter((task) => !task.isCompleted);

  return (
    <div className="adm-task-paper-content adm-task-list-sheet" data-testid="task-deck-list-view">
      <div className="adm-task-list-header">
        <span className="adm-task-paper-eyebrow">Task list</span>
        <span className="adm-task-list-summary">
          {openTasks.length} {openTasks.length === 1 ? "task" : "tasks"} remaining · Select an item
        </span>
      </div>

      <div className="adm-task-list-scroll" role="list" aria-label="Open parent tasks list">
        {openTasks.map((task, idx) => (
          <button
            key={task.id}
            type="button"
            role="listitem"
            data-testid={`task-list-row-${task.id}`}
            onClick={() => onSelectTask(task.id)}
            className="adm-task-list-row"
          >
            <span className="adm-task-list-check" aria-hidden="true">
              <span className="adm-task-list-num">{idx + 1}</span>
            </span>

            <span className="adm-task-list-row-text">
              <span className="adm-task-list-row-title">{task.title}</span>
            </span>

            <span className="adm-task-list-row-tag">{task.eyebrow || "Required"}</span>

            <ChevronRight className="adm-task-list-chevron" aria-hidden="true" />
          </button>
        ))}
      </div>
    </div>
  );
}
