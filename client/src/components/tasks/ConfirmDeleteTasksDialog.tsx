import React from "react";
import { Badge } from "@/components/ui/badge";
import { WaypointConfirmDialog } from "@/components/ui/WaypointWindow";

export interface TaskPreviewItem {
  id: number;
  title: string;
  kind: "general" | "case";
}

interface ConfirmDeleteTasksDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  isDeleting: boolean;
  totalSelected: number;
  taskPreviews: TaskPreviewItem[];
}

export function ConfirmDeleteTasksDialog({
  open,
  onClose,
  onConfirm,
  isDeleting,
  totalSelected,
  taskPreviews,
}: ConfirmDeleteTasksDialogProps) {
  return (
    <WaypointConfirmDialog
      open={open}
      onOpenChange={(isOpen) => !isDeleting && !isOpen && onClose()}
      title={`Delete ${totalSelected} Selected Task${totalSelected === 1 ? "" : "s"}?`}
      description={`Permanently delete ${totalSelected} selected task${totalSelected === 1 ? "" : "s"}? All related subtasks, checklists, and records will be removed.`}
      consequence="This action is permanent and cannot be undone."
      confirmLabel={`Delete ${totalSelected} task${totalSelected === 1 ? "" : "s"}`}
      pendingLabel={`Deleting ${totalSelected}...`}
      tone="destructive"
      isPending={isDeleting}
      onConfirm={onConfirm}
      data-testid="confirm-delete-tasks-dialog"
    >
      <div className="space-y-2 min-w-0">
        <div className="flex items-center justify-between text-xs font-medium text-[#B8C7DC]">
          <span>Selected tasks ({taskPreviews.length})</span>
          <span className="text-[11px] text-[#8FA4BE]">Scroll to review</span>
        </div>
        <div className="wp-recessed-group max-h-40 overflow-y-auto p-1.5 divide-y divide-[rgba(141,171,206,0.18)]">
          {taskPreviews.map((t) => (
            <div
              key={`${t.kind}-${t.id}`}
              className="flex items-center justify-between gap-2.5 py-1.5 px-2 rounded hover:bg-[#0F2440]/60 transition-colors min-w-0"
            >
              <span
                className="truncate min-w-0 flex-1 text-xs font-medium text-[#F5F0E3]"
                title={t.title}
              >
                {t.title}
              </span>
              <Badge
                variant="outline"
                className={`text-[10px] shrink-0 font-medium px-1.5 py-0 ${
                  t.kind === "case"
                    ? "bg-amber-950/50 text-[#FFE394] border-[#C5A059]/45"
                    : "bg-blue-950/50 text-blue-200 border-blue-400/35"
                }`}
              >
                {t.kind === "case" ? "Case" : "General"}
              </Badge>
            </div>
          ))}
        </div>
      </div>
    </WaypointConfirmDialog>
  );
}
