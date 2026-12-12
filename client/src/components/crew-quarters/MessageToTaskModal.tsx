import React, { useId, useState, useEffect } from "react";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import {
  WaypointField,
  WaypointFormSection,
  WaypointPrimaryAction,
  WaypointSecondaryButton,
  WaypointSelectionKeys,
  WaypointWindow,
} from "@/components/ui/WaypointWindow";

interface MessageToTaskModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  message: {
    id: number;
    body: string;
    senderName?: string | null;
  } | null;
  linkedStudentId?: number;
  onSuccess?: () => void;
}

export default function MessageToTaskModal({
  open,
  onOpenChange,
  message,
  linkedStudentId,
  onSuccess,
}: MessageToTaskModalProps) {
  const formId = useId();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<"low" | "medium" | "high">("medium");
  const [dueDate, setDueDate] = useState("");

  const utils = trpc.useUtils();

  useEffect(() => {
    if (message) {
      const cleanBody = message.body.replace(/^📋\s*\[Action Request:[^\]]+\]\s*/, "");
      const firstLine = cleanBody.split("\n")[0] || cleanBody;
      const derivedTitle = firstLine.length > 70 ? firstLine.slice(0, 67) + "..." : firstLine;
      setTitle(derivedTitle || "Task from message");
      setDescription(
        `Originated from internal message by ${message.senderName || "Advocate"}:\n\n"${cleanBody}"`
      );

      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      setDueDate(tomorrow.toISOString().split("T")[0]);
    }
  }, [message]);

  const convertMutation = trpc.crewMessages.convertToTask.useMutation({
    onSuccess: () => {
      toast.success("Task created and linked to message!");
      utils.crewMessages.getMessages.invalidate();
      utils.crewMessages.getLinkedContext.invalidate();
      utils.internalTasks.list.invalidate();
      onOpenChange(false);
      if (onSuccess) onSuccess();
    },
    onError: (err) => {
      toast.error(err.message || "Failed to create task");
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!message || !title.trim()) {
      toast.error("Please provide a title for the task.");
      return;
    }

    convertMutation.mutate({
      messageId: message.id,
      title: title.trim(),
      description: description.trim() || undefined,
      priority,
      dueDate: dueDate || undefined,
      studentContactId: linkedStudentId,
    });
  };

  if (!message) return null;

  return (
    <WaypointWindow
      open={open}
      onOpenChange={onOpenChange}
      title="Create Task from Message"
      description="Convert this discussion point into an actionable CRM queue task with an automatic link."
      variant="medium"
      surface="ivory"
      showClip
      usePlaceMarker
      preventClose={convertMutation.isPending}
      data-testid="message-to-task-window"
      footerLeft={<span>* Required fields</span>}
      footer={
        <>
          <WaypointSecondaryButton
            onClick={() => onOpenChange(false)}
            disabled={convertMutation.isPending}
          >
            Cancel
          </WaypointSecondaryButton>
          <WaypointPrimaryAction
            type="submit"
            form={formId}
            isPending={convertMutation.isPending}
            pendingLabel="Creating task..."
          >
            Create task &amp; link
          </WaypointPrimaryAction>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-6">
        <WaypointFormSection sectionId="msg-task" heading="Task details" showExtendingRule>
          <div data-waypoint-row="msg-task-title">
            <WaypointField label="Task title" htmlFor={`${formId}-title`} required>
              <input
                id={`${formId}-title`}
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Review signed paperwork and upload to Student Workspace"
                className="wp-input"
              />
            </WaypointField>
          </div>

          <div data-waypoint-row="msg-task-desc">
            <WaypointField label="Description & context" htmlFor={`${formId}-desc`}>
              <textarea
                id={`${formId}-desc`}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={4}
                className="wp-textarea resize-y leading-relaxed"
              />
            </WaypointField>
          </div>

          <div data-waypoint-row="msg-task-meta" className="grid grid-cols-1 sm:grid-cols-2 gap-5 items-start">
            <div>
              <span id={`${formId}-prio-label`} className="wp-field-label">
                Priority
              </span>
              <WaypointSelectionKeys
                ariaLabelledBy={`${formId}-prio-label`}
                value={priority}
                onChange={(v) => setPriority(v as "low" | "medium" | "high")}
                options={[
                  { label: "Low", value: "low" },
                  { label: "Medium", value: "medium" },
                  { label: "High", value: "high" },
                ]}
              />
            </div>

            <WaypointField label="Target due date" htmlFor={`${formId}-due`}>
              <input
                id={`${formId}-due`}
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="wp-input"
              />
            </WaypointField>
          </div>
        </WaypointFormSection>
      </form>
    </WaypointWindow>
  );
}
