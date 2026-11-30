import React, { useMemo, useState } from "react";
import { Loader2, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import type { TaskPriorityValue } from "./workstationTaskHelpers";

type CreateCategory = "general" | "case" | "client";
type OriginValue = "manager" | "system_automation" | "employee";

interface WorkstationTaskCreateInsetProps {
  teamUsers: Array<{ id: number; name: string }>;
  contacts: Array<{ id: number; firstName?: string | null; lastName?: string | null; jobTitle?: string | null }>;
  projectsList: Array<{ id: number; name: string }>;
  onClose: () => void;
  onCreated?: () => void;
}

export function WorkstationTaskCreateInset({
  teamUsers,
  contacts,
  projectsList,
  onClose,
  onCreated,
}: WorkstationTaskCreateInsetProps) {
  const { user } = useAuth();
  const utils = trpc.useUtils();

  const currentUserId = useMemo(() => {
    if (!user) return null;
    const n = Number((user as { id?: number | string }).id);
    return Number.isFinite(n) && n > 0 ? n : null;
  }, [user]);

  const isOwnerOrAdmin = Boolean(
    user && (user.role === "admin" || currentUserId === 1)
  );

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<CreateCategory>("general");
  const [assigneeId, setAssigneeId] = useState<string>(
    currentUserId ? String(currentUserId) : ""
  );
  const [priority, setPriority] = useState<TaskPriorityValue>("Medium");
  const [estimatedMinutes, setEstimatedMinutes] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [assignmentSource, setAssignmentSource] = useState<OriginValue>(
    isOwnerOrAdmin ? "manager" : "employee"
  );
  const [selectedContactId, setSelectedContactId] = useState("");
  const [selectedProjectId, setSelectedProjectId] = useState("");

  const parentContacts = useMemo(
    () => contacts.filter((c) => c.jobTitle !== "Student"),
    [contacts]
  );

  const otherTeamUsers = useMemo(
    () => teamUsers.filter((u) => u.id !== currentUserId),
    [teamUsers, currentUserId]
  );

  const createGeneral = trpc.internalTasks.create.useMutation({
    onSuccess: () => {
      utils.internalTasks.list.invalidate();
      toast.success("Task created");
      onCreated?.();
      onClose();
    },
    onError: (err) => toast.error(err.message || "Failed to create task"),
  });

  const createProjectTask = trpc.tasks.createForStudent.useMutation({
    onSuccess: () => {
      utils.tasks.getAll.invalidate();
      toast.success("Task created");
      onCreated?.();
      onClose();
    },
    onError: (err) => toast.error(err.message || "Failed to create task"),
  });

  const handleAssigneeChange = (val: string) => {
    setAssigneeId(val);
    if (val.startsWith("parent-") && category === "general" && isOwnerOrAdmin) {
      setCategory("client");
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) return;

    if (category === "general") {
      let generalAssigneeId: number | undefined;
      let generalAssigneeContactId: number | undefined;

      if (assigneeId) {
        if (assigneeId.startsWith("parent-")) {
          generalAssigneeContactId = parseInt(assigneeId.replace("parent-", ""), 10);
        } else {
          generalAssigneeId = parseInt(assigneeId, 10);
        }
      }

      const parsedEst = estimatedMinutes.trim() ? parseInt(estimatedMinutes.trim(), 10) : undefined;
      const effectiveOrigin =
        assignmentSource === "employee" &&
        currentUserId !== null &&
        generalAssigneeId === currentUserId
          ? "self"
          : assignmentSource;

      createGeneral.mutate({
        title: trimmedTitle,
        description: description.trim() || undefined,
        priority,
        estimatedMinutes:
          parsedEst && Number.isFinite(parsedEst) && parsedEst > 0 ? parsedEst : undefined,
        assigneeId: generalAssigneeId,
        assigneeContactId: generalAssigneeContactId,
        assignmentSource: effectiveOrigin,
        projectId: selectedProjectId ? parseInt(selectedProjectId, 10) : undefined,
        dueDate: dueDate || undefined,
        status: "not_started",
      });
      return;
    }

    // Case or Client-Facing task (uses projectTasks via tasks.createForStudent)
    const contactId = selectedContactId ? parseInt(selectedContactId, 10) : undefined;
    if (!contactId) {
      toast.error("Please select a student/contact for this task category");
      return;
    }

    let assignedTo: number | undefined;
    let assignedToUserId: number | undefined;

    if (category === "client") {
      assignedTo = contactId;
      if (assigneeId && !assigneeId.startsWith("parent-")) {
        assignedToUserId = parseInt(assigneeId, 10);
      }
    } else if (assigneeId && !assigneeId.startsWith("parent-")) {
      assignedToUserId = parseInt(assigneeId, 10);
    }

    const effectiveOrigin =
      assignmentSource === "employee" &&
      currentUserId !== null &&
      assignedToUserId === currentUserId
        ? "self"
        : assignmentSource;

    createProjectTask.mutate({
      studentContactId: contactId,
      title: trimmedTitle,
      description: description.trim() || undefined,
      priority,
      dueDate: dueDate ? new Date(dueDate) : undefined,
      status: "Todo",
      assignmentSource: effectiveOrigin,
      assignedTo,
      assignedToUserId,
    });
  };

  const isPending = createGeneral.isPending || createProjectTask.isPending;

  return (
    <form onSubmit={handleSubmit} className="wp-ht-inset-card space-y-3.5">
      <span className="wp-ht-rivet top-2 left-2" aria-hidden="true" />
      <span className="wp-ht-rivet top-2 right-2" aria-hidden="true" />
      <span className="wp-ht-rivet bottom-2 left-2" aria-hidden="true" />
      <span className="wp-ht-rivet bottom-2 right-2" aria-hidden="true" />

      <div className="flex items-center justify-between gap-2 pt-1 pr-1">
        <h3 className="font-serif text-[20px] font-semibold text-[#f7f0dd]">New Task</h3>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded text-[#a99c83] hover:text-[#f5eedb] hover:bg-white/10 cursor-pointer"
          aria-label="Close new task form"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Title */}
      <div className="space-y-1">
        <label htmlFor="wp-ht-new-title" className="block text-[11px] font-semibold uppercase tracking-wider text-[#b5a78c]">
          Title *
        </label>
        <input
          id="wp-ht-new-title"
          type="text"
          autoFocus
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="What needs to be handled?"
          className="wp-ht-input"
        />
      </div>

      {/* Instructions / Description */}
      <div className="space-y-1">
        <label htmlFor="wp-ht-new-desc" className="block text-[11px] font-semibold uppercase tracking-wider text-[#b5a78c]">
          Instructions
        </label>
        <textarea
          id="wp-ht-new-desc"
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Optional call notes, prep instructions, or context..."
          className="wp-ht-textarea"
        />
      </div>

      {/* Category & Priority */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="space-y-1">
          <label htmlFor="wp-ht-new-cat" className="block text-[11px] font-semibold uppercase tracking-wider text-[#b5a78c]">
            Category
          </label>
          <select
            id="wp-ht-new-cat"
            value={category}
            onChange={(e) => setCategory(e.target.value as CreateCategory)}
            className="wp-ht-input cursor-pointer"
          >
            <option value="general" className="bg-[#040c22]">General</option>
            {isOwnerOrAdmin && (
              <>
                <option value="case" className="bg-[#040c22]">Case Task</option>
                <option value="client" className="bg-[#040c22]">Client Facing</option>
              </>
            )}
          </select>
        </div>

        <div className="space-y-1">
          <label htmlFor="wp-ht-new-prio" className="block text-[11px] font-semibold uppercase tracking-wider text-[#b5a78c]">
            Priority
          </label>
          <select
            id="wp-ht-new-prio"
            value={priority}
            onChange={(e) => setPriority(e.target.value as TaskPriorityValue)}
            className="wp-ht-input cursor-pointer"
          >
            <option value="High" className="bg-[#040c22]">High</option>
            <option value="Medium" className="bg-[#040c22]">Medium</option>
            <option value="Low" className="bg-[#040c22]">Low</option>
          </select>
        </div>
      </div>

      {/* Contact / Student selector for Case & Client-Facing categories */}
      {category !== "general" ? (
        <div className="space-y-1">
          <label htmlFor="wp-ht-new-contact" className="block text-[11px] font-semibold uppercase tracking-wider text-[#b5a78c]">
            Student / Contact *
          </label>
          <select
            id="wp-ht-new-contact"
            required
            value={selectedContactId}
            onChange={(e) => setSelectedContactId(e.target.value)}
            className="wp-ht-input cursor-pointer"
          >
            <option value="" className="bg-[#040c22]">Select student or contact...</option>
            {contacts.map((c) => (
              <option key={c.id} value={String(c.id)} className="bg-[#040c22]">
                {[c.firstName, c.lastName].filter(Boolean).join(" ") || `Contact #${c.id}`}
              </option>
            ))}
          </select>
        </div>
      ) : (
        projectsList.length > 0 && (
          <div className="space-y-1">
            <label htmlFor="wp-ht-new-proj" className="block text-[11px] font-semibold uppercase tracking-wider text-[#b5a78c]">
              Linked Case / Project
            </label>
            <select
              id="wp-ht-new-proj"
              value={selectedProjectId}
              onChange={(e) => setSelectedProjectId(e.target.value)}
              className="wp-ht-input cursor-pointer"
            >
              <option value="" className="bg-[#040c22]">None (General)</option>
              {projectsList.map((p) => (
                <option key={p.id} value={String(p.id)} className="bg-[#040c22]">
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        )
      )}

      {/* Assignee (supports self-assignment for all staff) */}
      <div className="space-y-1">
        <label htmlFor="wp-ht-new-assignee" className="block text-[11px] font-semibold uppercase tracking-wider text-[#b5a78c]">
          Assignee
        </label>
        <select
          id="wp-ht-new-assignee"
          value={assigneeId}
          onChange={(e) => handleAssigneeChange(e.target.value)}
          className="wp-ht-input cursor-pointer"
        >
          <option value="" className="bg-[#040c22]">Unassigned</option>
          {currentUserId !== null && (
            <option value={String(currentUserId)} className="bg-[#040c22]">
              {user?.name || "You"} (Me)
            </option>
          )}
          {otherTeamUsers.map((u) => (
            <option key={u.id} value={String(u.id)} className="bg-[#040c22]">
              {u.name || `Staff #${u.id}`}
            </option>
          ))}
          {isOwnerOrAdmin &&
            parentContacts.map((c) => (
              <option key={`parent-${c.id}`} value={`parent-${c.id}`} className="bg-[#040c22]">
                {[c.firstName, c.lastName].filter(Boolean).join(" ")} (Parent)
              </option>
            ))}
        </select>
      </div>

      {/* Due Date & Est. Time */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="space-y-1">
          <label htmlFor="wp-ht-new-due" className="block text-[11px] font-semibold uppercase tracking-wider text-[#b5a78c]">
            Due Date
          </label>
          <input
            id="wp-ht-new-due"
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="wp-ht-input [color-scheme:dark]"
          />
        </div>

        <div className="space-y-1">
          <label htmlFor="wp-ht-new-est" className="block text-[11px] font-semibold uppercase tracking-wider text-[#b5a78c]">
            Est. time (min)
          </label>
          <input
            id="wp-ht-new-est"
            type="number"
            min={1}
            max={10080}
            disabled={category !== "general"}
            value={estimatedMinutes}
            onChange={(e) => setEstimatedMinutes(e.target.value)}
            placeholder={category === "general" ? "e.g. 15" : "—"}
            className="wp-ht-input disabled:opacity-45"
          />
        </div>
      </div>

      {/* Assignment Origin */}
      <div className="space-y-1">
        <label htmlFor="wp-ht-new-origin" className="block text-[11px] font-semibold uppercase tracking-wider text-[#b5a78c]">
          Assignment origin
        </label>
        <select
          id="wp-ht-new-origin"
          value={assignmentSource}
          onChange={(e) => setAssignmentSource(e.target.value as OriginValue)}
          className="wp-ht-input cursor-pointer"
        >
          {isOwnerOrAdmin && (
            <>
              <option value="manager" className="bg-[#040c22]">Manager Assigned</option>
              <option value="system_automation" className="bg-[#040c22]">System Automation</option>
            </>
          )}
          <option value="employee" className="bg-[#040c22]">Team / Self-Assigned</option>
        </select>
      </div>

      {/* Submit & Cancel */}
      <div className="flex items-center gap-2 pt-2">
        <button type="button" onClick={onClose} className="wp-ht-ghost-btn h-[40px] px-3.5">
          Cancel
        </button>
        <button
          type="submit"
          disabled={!title.trim() || isPending}
          className="wp-ht-brass-action flex-1 !min-h-[40px] !text-[14.5px]"
        >
          {isPending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Saving...</span>
            </>
          ) : (
            <>
              <Plus className="h-4 w-4" />
              <span>Create Task</span>
            </>
          )}
        </button>
      </div>
    </form>
  );
}
