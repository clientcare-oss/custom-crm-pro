import React, { useId, useState } from "react";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { Image as ImageIcon } from "lucide-react";
import {
  WaypointField,
  WaypointPrimaryAction,
  WaypointSecondaryButton,
  WaypointWindow,
} from "@/components/ui/WaypointWindow";
import { BrainItem } from "./types";

export default function BrainDumpConvertToTaskDialog({
  item,
  open,
  onClose,
}: {
  item: BrainItem | null;
  open: boolean;
  onClose: () => void;
}) {
  const formId = useId();
  const [selectedAssignee, setSelectedAssignee] = useState<string>("");
  const { data: teamUsers = [] } = trpc.internalTasks.getTeamUsers.useQuery();
  const { data: itemImages = [] } = trpc.brainDumpImages.listByItem.useQuery(
    { brainDumpItemId: item?.id ?? 0 },
    { enabled: !!item && open, refetchOnWindowFocus: false }
  );

  const createTaskMutation = trpc.internalTasks.create.useMutation({
    onSuccess: () => {
      toast.success("Task created from brain dump item!");
      onClose();
      setSelectedAssignee("");
    },
    onError: (e) => toast.error(e.message),
  });

  const handleConvert = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!item) return;
    if (!selectedAssignee) {
      toast.error("Please select an assignee");
      return;
    }

    let assigneeId: number | null = null;
    let assigneeContactId: number | null = null;

    if (selectedAssignee === "__none__") {
      // Unassigned
    } else if (selectedAssignee.startsWith("user-")) {
      assigneeId = parseInt(selectedAssignee.substring(5));
    } else if (selectedAssignee.startsWith("contact-")) {
      assigneeContactId = parseInt(selectedAssignee.substring(8));
    }

    const resources = (itemImages as { id: number; imageUrl: string }[]).map((img) => ({
      label: "image",
      url: img.imageUrl,
    }));

    await createTaskMutation.mutateAsync({
      title: item.title,
      description: item.body || undefined,
      assigneeId: assigneeId || undefined,
      assigneeContactId: assigneeContactId || undefined,
      resources: resources.length > 0 ? JSON.stringify(resources) : undefined,
    });
  };

  return (
    <WaypointWindow
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title="Convert Idea to Task"
      variant="small"
      surface="ivory"
      showClip={false}
      preventClose={createTaskMutation.isPending}
      data-testid="braindump-convert-task-window"
      footerLeft={<span>* Required fields</span>}
      footer={
        <>
          <WaypointSecondaryButton onClick={onClose} disabled={createTaskMutation.isPending}>
            Cancel
          </WaypointSecondaryButton>
          <WaypointPrimaryAction
            type="submit"
            form={formId}
            disabled={!selectedAssignee}
            isPending={createTaskMutation.isPending}
            pendingLabel="Converting..."
          >
            Create task
          </WaypointPrimaryAction>
        </>
      }
    >
      <form id={formId} onSubmit={handleConvert} className="space-y-5">
        <div>
          <span className="wp-field-label">Task title</span>
          <div className="rounded-lg bg-[#FCFAF6] border border-[#101A30]/20 px-3.5 py-2.5 text-sm font-semibold text-[#101A30]">
            {item?.title}
          </div>
        </div>

        {item?.body && (
          <div>
            <span className="wp-field-label">Description</span>
            <p className="text-sm text-[#394761] line-clamp-3 bg-[#FCFAF6] p-3 rounded-lg border border-[#101A30]/15">
              {item.body}
            </p>
          </div>
        )}

        {itemImages.length > 0 && (
          <div>
            <p className="wp-field-label flex items-center gap-1.5">
              <ImageIcon className="h-4 w-4 text-[#122B47]" />
              <span>
                {itemImages.length} image{itemImages.length > 1 ? "s" : ""} will attach to the task
              </span>
            </p>
            <div className="flex gap-2 flex-wrap">
              {(itemImages as { id: number; imageUrl: string }[]).map((img) => (
                <div
                  key={img.id}
                  className="w-12 h-12 rounded-md overflow-hidden border border-[#101A30]/20 shadow-xs"
                >
                  <img src={img.imageUrl} alt="Attachment" className="w-full h-full object-cover" />
                </div>
              ))}
            </div>
          </div>
        )}

        <WaypointField label="Assign to" htmlFor={`${formId}-assignee`} required>
          <select
            id={`${formId}-assignee`}
            value={selectedAssignee}
            onChange={(e) => setSelectedAssignee(e.target.value)}
            className="wp-select"
          >
            <option value="">Select assignee…</option>
            <option value="__none__">Unassigned</option>
            {teamUsers.map((user: any) => (
              <option key={user.id} value={`user-${user.id}`}>
                {user.name}
              </option>
            ))}
          </select>
        </WaypointField>
      </form>
    </WaypointWindow>
  );
}
