import React, { useState } from "react";
import { BookOpen, ExternalLink, FileText } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import TaskResourcePanel from "./TaskResourcePanel";

interface TaskDetailResourcesBlockProps {
  taskId: number;
  linkedFileName?: string | null;
  linkedFileUrl?: string | null;
  resources: Array<{ id: number; label: string; url: string }>;
}

export function TaskDetailResourcesBlock({
  taskId,
  linkedFileName,
  linkedFileUrl,
  resources,
}: TaskDetailResourcesBlockProps) {
  const utils = trpc.useUtils();
  const [expanded, setExpanded] = useState(resources.length > 0);

  const addResource = trpc.internalTasks.addResource.useMutation({
    onSuccess: () => {
      utils.internalTasks.list.invalidate();
      toast.success("Resource added");
    },
    onError: (err) => toast.error(err.message || "Could not add resource"),
  });

  const removeResource = trpc.internalTasks.removeResource.useMutation({
    onSuccess: () => {
      utils.internalTasks.list.invalidate();
      toast.success("Resource removed");
    },
    onError: (err) => toast.error(err.message || "Could not remove resource"),
  });

  return (
    <div className="space-y-2 pt-2 border-t border-[#9a7b46]/25">
      {linkedFileName && linkedFileUrl && (
        <a
          href={linkedFileUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-between gap-2 rounded-md border border-[#9a7b46]/45 bg-[#030b20] px-2.5 py-1.5 text-xs text-[#ebd8ae] hover:border-[#d6b36e] transition-colors"
        >
          <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
            <FileText className="h-3.5 w-3.5 text-[#d6b36e] shrink-0" />
            <span className="truncate">{linkedFileName}</span>
          </span>
          <ExternalLink className="h-3 w-3 text-[#b59c6c] shrink-0" />
        </a>
      )}

      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#a99c83] inline-flex items-center gap-1.5">
          <BookOpen className="h-3 w-3 text-[#c8a866]" />
          Resources ({resources.length})
        </span>
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="text-[11px] text-[#cbb383] hover:text-[#f5eedb] cursor-pointer"
        >
          {expanded ? "Hide" : "Manage"}
        </button>
      </div>

      {expanded && (
        <div className="rounded-md bg-[#020818]/90 border border-[#8e7040]/30 p-2 text-[#f0e6d0]">
          <TaskResourcePanel
            resources={resources}
            onAdd={(label, url) => addResource.mutate({ taskId, label, url })}
            onRemove={(resourceId) => removeResource.mutate({ taskId, resourceId })}
          />
        </div>
      )}
    </div>
  );
}
