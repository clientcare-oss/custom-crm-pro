import React, { useState } from "react";
import { Loader2, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import type { InternalTaskStatus } from "@/components/workstation/WorkstationTaskRow";

interface WorkstationTaskComposerProps {
  defaultAssigneeId: string;
  teamUsers: Array<{ id: number; name: string }>;
  projectsList: Array<{ id: number; name: string }>;
  onClose: () => void;
}

export function WorkstationTaskComposer({
  defaultAssigneeId,
  teamUsers,
  projectsList,
  onClose,
}: WorkstationTaskComposerProps) {
  const utils = trpc.useUtils();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [assigneeId, setAssigneeId] = useState(defaultAssigneeId);
  const [projectId, setProjectId] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [status, setStatus] = useState<InternalTaskStatus>("not_started");

  const createTask = trpc.internalTasks.create.useMutation({
    onSuccess: () => {
      utils.internalTasks.list.invalidate();
      toast.success("Task added to My Tasks");
      setTitle("");
      setDescription("");
      setDueDate("");
      setProjectId("");
      setStatus("not_started");
      onClose();
    },
    onError: (err) => toast.error(err.message || "Failed to create task"),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    createTask.mutate({
      title: title.trim(),
      description: description.trim() || undefined,
      assigneeId: assigneeId ? Number(assigneeId) : undefined,
      projectId: projectId ? Number(projectId) : undefined,
      dueDate: dueDate || undefined,
      status,
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="mb-4 rounded-lg border border-[#8e7040]/45 bg-[#12100d] p-4 space-y-3 shadow-[inset_0_2px_10px_rgba(0,0,0,0.68)]"
    >
      <div className="flex items-center justify-between">
        <span className="font-serif text-sm font-semibold tracking-wide text-[#d4bc8c]">
          Log New Watch Task
        </span>
        <button
          type="button"
          onClick={onClose}
          className="text-[#8e8068] hover:text-[#dfd0ae] cursor-pointer"
          aria-label="Close new task composer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="md:col-span-2">
          <input
            type="text"
            autoFocus
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="What needs to be handled?"
            className="wp-wz-deck-input w-full"
          />
        </div>

        <div className="md:col-span-2">
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Optional context, parent follow-up notes, or IEP prep details..."
            className="wp-wz-deck-input w-full !h-auto py-2 resize-none"
          />
        </div>

        <div>
          <label className="block text-[11px] uppercase tracking-wider text-[#9c8d71] mb-1">
            Assign To
          </label>
          <select
            value={assigneeId}
            onChange={(e) => setAssigneeId(e.target.value)}
            className="wp-wz-deck-input w-full"
          >
            <option value="" className="bg-[#161310]">Unassigned</option>
            {teamUsers.map((u) => (
              <option key={u.id} value={String(u.id)} className="bg-[#161310]">
                {u.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] uppercase tracking-wider text-[#9c8d71] mb-1">
            Case / Project
          </label>
          <select
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            className="wp-wz-deck-input w-full"
          >
            <option value="" className="bg-[#161310]">No linked case</option>
            {projectsList.map((p) => (
              <option key={p.id} value={String(p.id)} className="bg-[#161310]">
                {p.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] uppercase tracking-wider text-[#9c8d71] mb-1">
            Due Date &amp; Time
          </label>
          <input
            type="datetime-local"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="wp-wz-deck-input w-full [color-scheme:dark]"
          />
        </div>

        <div>
          <label className="block text-[11px] uppercase tracking-wider text-[#9c8d71] mb-1">
            Starting Status
          </label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as InternalTaskStatus)}
            className="wp-wz-deck-input w-full"
          >
            <option value="not_started" className="bg-[#161310]">Not Started</option>
            <option value="in_progress" className="bg-[#161310]">In Progress</option>
            <option value="paused" className="bg-[#161310]">Paused</option>
            <option value="stuck" className="bg-[#161310]">Stuck</option>
          </select>
        </div>
      </div>

      <div className="flex items-center justify-end gap-2 pt-1">
        <button type="button" onClick={onClose} className="wp-wz-deck-ghost-btn">
          Cancel
        </button>
        <button
          type="submit"
          disabled={!title.trim() || createTask.isPending}
          className="wp-wz-deck-bronze-btn"
        >
          {createTask.isPending ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>Saving...</span>
            </>
          ) : (
            <>
              <Plus className="h-3.5 w-3.5" />
              <span>Save Task</span>
            </>
          )}
        </button>
      </div>
    </form>
  );
}
