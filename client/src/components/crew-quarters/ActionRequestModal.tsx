import React, { useId, useState } from "react";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import {
  WaypointField,
  WaypointFormSection,
  WaypointPrimaryAction,
  WaypointSecondaryButton,
  WaypointWindow,
} from "@/components/ui/WaypointWindow";

interface ActionRequestModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  conversationId: number;
  partnerUserId?: number;
  linkedStudentId?: number;
  onSuccess?: () => void;
}

const REQUEST_TYPES = [
  "Review Document",
  "Approve Task Completion",
  "Approve Case Stage Change",
  "Confirm Meeting Preparation Complete",
  "Request General Approval",
];

export default function ActionRequestModal({
  open,
  onOpenChange,
  conversationId,
  partnerUserId,
  onSuccess,
}: ActionRequestModalProps) {
  const formId = useId();
  const [requestType, setRequestType] = useState<string>(REQUEST_TYPES[0]);
  const [title, setTitle] = useState("");
  const [explanation, setExplanation] = useState("");
  const [assignedApproverId, setAssignedApproverId] = useState<string>(
    partnerUserId ? String(partnerUserId) : ""
  );
  const [dueAt, setDueAt] = useState("");

  const { data: employees = [] } = trpc.crewMessages.listEmployees.useQuery();
  const utils = trpc.useUtils();

  const createMutation = trpc.crewMessages.createActionRequest.useMutation({
    onSuccess: () => {
      toast.success("Action request submitted to conversation!");
      utils.crewMessages.getMessages.invalidate();
      utils.crewMessages.getOverviewStats.invalidate();
      onOpenChange(false);
      setTitle("");
      setExplanation("");
      setDueAt("");
      if (onSuccess) onSuccess();
    },
    onError: (err) => {
      toast.error(err.message || "Failed to create action request");
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      toast.error("Please enter a title for the request.");
      return;
    }

    const approverIdNum = assignedApproverId
      ? Number(assignedApproverId)
      : employees.length > 0
        ? employees[0].id
        : 1;

    createMutation.mutate({
      conversationId,
      requestType,
      title: title.trim(),
      explanation: explanation.trim() || undefined,
      assignedApproverId: approverIdNum,
      dueAt: dueAt || undefined,
    });
  };

  return (
    <WaypointWindow
      open={open}
      onOpenChange={onOpenChange}
      title="Request Action / Internal Approval"
      description="Submit a sign-off request to an assigned colleague in this thread."
      variant="medium"
      surface="ivory"
      showClip
      usePlaceMarker
      preventClose={createMutation.isPending}
      data-testid="action-request-window"
      footerLeft={<span>* Required fields</span>}
      footer={
        <>
          <WaypointSecondaryButton
            onClick={() => onOpenChange(false)}
            disabled={createMutation.isPending}
          >
            Cancel
          </WaypointSecondaryButton>
          <WaypointPrimaryAction
            type="submit"
            form={formId}
            isPending={createMutation.isPending}
            pendingLabel="Sending..."
          >
            Send action request
          </WaypointPrimaryAction>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-6">
        <WaypointFormSection sectionId="action-req" heading="Request details" showExtendingRule>
          <div data-waypoint-row="action-title">
            <WaypointField label="Request title" htmlFor={`${formId}-title`} required>
              <input
                id={`${formId}-title`}
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Review Draft IEP Amendment & State PWN"
                className="wp-input"
              />
            </WaypointField>
          </div>

          <div data-waypoint-row="action-routing" className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <WaypointField label="Action type" htmlFor={`${formId}-type`}>
              <select
                id={`${formId}-type`}
                value={requestType}
                onChange={(e) => setRequestType(e.target.value)}
                className="wp-select"
              >
                {REQUEST_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </WaypointField>

            <WaypointField label="Assigned approver" htmlFor={`${formId}-approver`}>
              <select
                id={`${formId}-approver`}
                value={assignedApproverId || (employees[0] ? String(employees[0].id) : "")}
                onChange={(e) => setAssignedApproverId(e.target.value)}
                className="wp-select"
              >
                {employees.map((emp) => (
                  <option key={emp.id} value={String(emp.id)}>
                    {emp.name} ({emp.role})
                  </option>
                ))}
              </select>
            </WaypointField>
          </div>

          <div data-waypoint-row="action-notes">
            <WaypointField label="Details & instructions" htmlFor={`${formId}-notes`}>
              <textarea
                id={`${formId}-notes`}
                value={explanation}
                onChange={(e) => setExplanation(e.target.value)}
                placeholder="Provide context, specific sections to review, or key points..."
                rows={3}
                className="wp-textarea resize-y leading-relaxed"
              />
            </WaypointField>
          </div>

          <div data-waypoint-row="action-due">
            <WaypointField label="Target due date (optional)" htmlFor={`${formId}-due`}>
              <input
                id={`${formId}-due`}
                type="date"
                value={dueAt}
                onChange={(e) => setDueAt(e.target.value)}
                className="wp-input"
              />
            </WaypointField>
          </div>
        </WaypointFormSection>
      </form>
    </WaypointWindow>
  );
}
