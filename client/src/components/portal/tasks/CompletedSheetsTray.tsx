import React from "react";
import type { ClientTaskItem } from "./portalTaskTypes";

interface CompletedSheetsTrayProps {
  completedTasks: ClientTaskItem[];
  reviewingTaskId: string | null;
  onSelectSheet: (taskId: string) => void;
}

/**
 * Photorealistic Machined Anodized-Navy "Completed tasks" Tray (PG-023-TSK)
 * Renders each completed parent task as a torn-off perforated cotton paper
 * sheet stacked in subtle 3D open-tray perspective. Clicking any sheet pulls
 * it right back onto the top deck for review.
 */
export function CompletedSheetsTray({
  completedTasks,
  reviewingTaskId,
  onSelectSheet,
}: CompletedSheetsTrayProps) {
  const count = completedTasks.length;

  return (
    <section
      aria-label="Completed tasks"
      data-testid="completed-sheets-tray"
      className="adm-completed-tray-outer"
    >
      <div className="adm-completed-tray-shell">
        <div className="adm-completed-tray-well">
          {count === 0 ? (
            <div className="adm-completed-tray-empty">
              Completed sheets will stack here as you finish each task.
            </div>
          ) : (
            <div className="adm-completed-tray-stack">
              {completedTasks.map((task, idx) => {
                // Perspective width fan: back sheet slightly narrower (~92.5%) stepping out to ~99.6% at front
                const stepProgress = count <= 1 ? 1 : idx / (count - 1);
                const widthPct = 92.6 + stepProgress * 7.0;
                const isReviewing = reviewingTaskId === task.id;

                return (
                  <button
                    key={task.id}
                    type="button"
                    data-testid={`completed-sheet-${task.id}`}
                    aria-pressed={isReviewing}
                    onClick={() => onSelectSheet(task.id)}
                    style={{
                      width: `${widthPct.toFixed(2)}%`,
                      zIndex: idx + 1,
                    }}
                    className={`adm-completed-sheet ${isReviewing ? "is-reviewing" : ""}`}
                  >
                    <img
                      src="/assets/portal-tasks/task-tray-paper-strip.png?v=3"
                      alt=""
                      aria-hidden="true"
                      draggable={false}
                      className="adm-completed-sheet-bg"
                    />
                    <span className="adm-completed-sheet-tag">Task complete</span>
                    <span className="adm-completed-sheet-title">{task.title}</span>
                    <span className="adm-completed-sheet-pill">
                      {isReviewing ? "Reviewing" : "Review"}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="adm-completed-tray-lip">
          <span className="adm-completed-tray-label">Completed tasks</span>
        </div>
      </div>
    </section>
  );
}
