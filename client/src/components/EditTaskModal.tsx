/**
 * EditTaskModal — shared edit dialog for all task types:
 *   - "project"  → calls tasks.update  (StudentTaskRow, ContactDetailTaskRow)
 *   - "internal" → calls internalTasks.update (TaskRow)
 *
 * Features:
 *   - Task Type selector: General / Client-Facing / Case
 *   - Assignee dropdown: staff + parent contacts (never students)
 *   - Auto-sets Client-Facing when parent contact is assigned
 *   - Converts between tables when type changes (General ↔ Project)
 */
import { useState, useEffect } from "react";
import { Loader2, Shield, Bot, UserCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import VoiceInput from "@/components/VoiceInput";
import { Textarea } from "@/components/ui/textarea";
import VoiceTextarea from "@/components/VoiceTextarea";
import {
  WaypointBrassButton,
  WaypointFormSection,
  WaypointSecondaryButton,
  WaypointWindow,
} from "@/components/ui/WaypointWindow";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { trpc } from "@/lib/trpc";
import { fireTaskCompletionAnimation } from "@/lib/taskCompletionCelebration";
import { toast } from "sonner";

// ─── Types ────────────────────────────────────────────────────────────────────

interface ProjectTaskEdit {
  kind: "project";
  id: number;
  title: string;
  status: string;
  priority?: string | null;
  dueDate?: Date | string | null;
  assignedToUserId?: number | null;
  assignedTo?: number | null;
  assignmentSource?: "manager" | "system_automation" | "self" | "employee" | null;
  assignedByName?: string | null;
  studentContactId?: number;
  seenByClient?: boolean;
  description?: string | null;
}

interface InternalTaskEdit {
  kind: "internal";
  id: number;
  title: string;
  description?: string | null;
  status: string;
  priority?: string | null;
  assigneeId?: number | null;
  assigneeContactId?: number | null;
  assignmentSource?: "manager" | "system_automation" | "self" | "employee" | null;
  assignedByName?: string | null;
  dueDate?: Date | string | null;
  linkedStudentId?: number | null;
}

export type TaskEditPayload = ProjectTaskEdit | InternalTaskEdit;

interface Props {
  task: TaskEditPayload | null;
  open: boolean;
  onClose: () => void;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function toDateString(val?: Date | string | null): string {
  if (!val) return "";
  const d = typeof val === "string" ? new Date(val) : val;
  if (isNaN(d.getTime())) return "";
  return d.toISOString().split("T")[0];
}

type TaskType = "general" | "client_facing" | "case";

function getInitialTaskType(task: TaskEditPayload | null): TaskType {
  if (!task) return "general";
  if (task.kind === "internal") return "general";
  // Project task: check seenByClient
  if (task.seenByClient) return "client_facing";
  return "case";
}

// ─── Component ────────────────────────────────────────────────────────────────

export function EditTaskModal({ task, open, onClose }: Props) {
  const utils = trpc.useUtils();

  // Form state
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState("");
  const [priority, setPriority] = useState("Medium");
  const [dueDate, setDueDate] = useState("");
  const [assigneeId, setAssigneeId] = useState("");
  const [taskType, setTaskType] = useState<TaskType>("general");
  const [studentId, setStudentId] = useState("");
  const [assignmentSource, setAssignmentSource] = useState<"manager" | "system_automation" | "employee">("manager");

  // Populate form when task changes
  useEffect(() => {
    if (!task) return;
    setTitle(task.title ?? "");
    setStatus(task.status ?? "");
    setDueDate(toDateString(task.dueDate));
    setTaskType(getInitialTaskType(task));
    setDescription(task.description ?? "");
    setAssignmentSource(((task as any)?.assignmentSource as any) || "manager");

    if (task.kind === "project") {
      setPriority(task.priority ?? "Medium");
      if (task.assignedToUserId) {
        setAssigneeId(`user-${task.assignedToUserId}`);
      } else if (task.assignedTo) {
        setAssigneeId(`contact-${task.assignedTo}`);
      } else {
        setAssigneeId("");
      }
      setStudentId(task.studentContactId ? String(task.studentContactId) : "");
    } else {
      if (task.assigneeId) {
        setAssigneeId(`user-${task.assigneeId}`);
      } else if (task.assigneeContactId) {
        setAssigneeId(`contact-${task.assigneeContactId}`);
      } else {
        setAssigneeId("");
      }
      setPriority(task.priority ?? "Medium");
      setStudentId(task.linkedStudentId ? String(task.linkedStudentId) : "");
    }
  }, [task]);

  // Auto-set client_facing when parent contact is assigned
  useEffect(() => {
    if (assigneeId.startsWith("contact-") && taskType === "general") {
      setTaskType("client_facing");
    }
  }, [assigneeId]);

  // Team members for assignee dropdown
  const { data: teamUsers = [] } = trpc.internalTasks.getTeamUsers.useQuery();
  // All contacts — filter to non-students (parents) for assignee, and students for student selector
  const { data: allContacts = [] } = trpc.contacts.list.useQuery();
  const parentContacts = (allContacts as any[]).filter(
    (c: any) => c.jobTitle !== "Student"
  );
  const studentContacts = (allContacts as any[]).filter(
    (c: any) => c.jobTitle === "Student"
  );

  // Mutations
  const updateProject = trpc.tasks.update.useMutation({
    onSuccess: (_data, vars) => {
      utils.tasks.getAll.invalidate();
      utils.internalTasks.list.invalidate();
      if (task?.kind === "project" && task.studentContactId) {
        utils.tasks.getByStudent.invalidate({ studentContactId: task.studentContactId });
      }
      if (vars.status === "Done" && task?.status !== "Done") {
        fireTaskCompletionAnimation();
      }
      toast.success("Task updated");
      onClose();
    },
    onError: (e) => toast.error("Failed: " + e.message),
  });

  const updateInternal = trpc.internalTasks.update.useMutation({
    onSuccess: (_data, vars) => {
      utils.internalTasks.list.invalidate();
      utils.tasks.getAll.invalidate();
      if (vars.status === "complete" && task?.status !== "complete") {
        fireTaskCompletionAnimation();
      }
      toast.success("Task updated");
      onClose();
    },
    onError: (e) => toast.error("Failed: " + e.message),
  });

  const convertType = trpc.tasks.convertType.useMutation({
    onSuccess: () => {
      utils.tasks.getAll.invalidate();
      utils.internalTasks.list.invalidate();
      toast.success("Task type changed");
      onClose();
    },
    onError: (e) => toast.error("Failed: " + e.message),
  });

  function handleSave() {
    if (!task || !title.trim()) return;

    // Parse assignee value
    let userAssignee: number | null = null;
    let contactAssignee: number | null = null;

    if (assigneeId && assigneeId !== "__none__") {
      if (assigneeId.startsWith("user-")) {
        userAssignee = parseInt(assigneeId.replace("user-", ""), 10);
      } else if (assigneeId.startsWith("contact-")) {
        contactAssignee = parseInt(assigneeId.replace("contact-", ""), 10);
      }
    }

    const assignedByName =
      assignmentSource === "manager"
        ? "Byron Honea"
        : assignmentSource === "system_automation"
        ? "System Automation"
        : "Team Member";

    const initialType = getInitialTaskType(task);
    const typeChanged = taskType !== initialType;

    // ─── Type conversion needed ───
    if (typeChanged) {
      // Determine if we need cross-table conversion or just seenByClient toggle
      const fromKind = task.kind;
      const needsCrossTable =
        (fromKind === "internal" && (taskType === "client_facing" || taskType === "case")) ||
        (fromKind === "project" && taskType === "general");

      if (needsCrossTable) {
        // Need student for client_facing/case
        if ((taskType === "client_facing" || taskType === "case") && !studentId) {
          toast.error("Please select a student for client-facing or case tasks");
          return;
        }
        convertType.mutate({
          id: task.id,
          fromKind: fromKind,
          toType: taskType,
          studentContactId: studentId ? parseInt(studentId, 10) : undefined,
          title: title.trim(),
          description: description || undefined,
          status: status || undefined,
          dueDate: dueDate || null,
          assignedToUserId: userAssignee,
          assignedTo: contactAssignee,
          priority: priority || null,
          assignmentSource,
          assignedByName,
        });
        return;
      }

      // Same table (project): just toggle seenByClient
      if (fromKind === "project" && (taskType === "client_facing" || taskType === "case")) {
        const parsedDue = dueDate ? new Date(dueDate + "T00:00:00") : null;
        updateProject.mutate({
          id: task.id,
          title: title.trim(),
          status: status as "Todo" | "In Progress" | "Done",
          dueDate: parsedDue && !isNaN(parsedDue.getTime()) ? parsedDue : null,
          assignedToUserId: userAssignee,
          assignedTo: contactAssignee,
          priority: priority || null,
          seenByClient: taskType === "client_facing",
          assignmentSource,
          assignedByName,
        });
        return;
      }
    }

    // ─── No type change — normal update ───
    if (task.kind === "project") {
      const parsedDue = dueDate ? new Date(dueDate + "T00:00:00") : null;
      updateProject.mutate({
        id: task.id,
        title: title.trim(),
        status: status as "Todo" | "In Progress" | "Done",
        dueDate: parsedDue && !isNaN(parsedDue.getTime()) ? parsedDue : null,
        assignedToUserId: userAssignee,
        assignedTo: contactAssignee,
        priority: priority || null,
        seenByClient: taskType === "client_facing",
        assignmentSource,
        assignedByName,
      });
    } else {
      updateInternal.mutate({
        id: task.id,
        title: title.trim(),
        description: description || undefined,
        status: status as "not_started" | "in_progress" | "paused" | "stuck" | "complete",
        priority: (priority as "High" | "Medium" | "Low") || "Medium",
        dueDate: dueDate || null,
        assigneeId: userAssignee,
        assigneeContactId: contactAssignee,
        assignmentSource,
        assignedByName,
      });
    }
  }

  const isPending = updateProject.isPending || updateInternal.isPending || convertType.isPending;
  const isProject = task?.kind === "project";
  const showStudentSelector = taskType !== "general" && task?.kind === "internal";

  return (
    <WaypointWindow
      open={open}
      onOpenChange={(v) => { if (!v) onClose(); }}
      title="Edit Task"
      variant="medium"
      surface="ivory"
      showClip
      usePlaceMarker
      preventClose={isPending}
      footerLeft={<span>* Required fields</span>}
      footer={
        <>
          <WaypointSecondaryButton onClick={onClose} disabled={isPending}>
            Cancel
          </WaypointSecondaryButton>
          <WaypointBrassButton
            onClick={handleSave}
            disabled={!title.trim() || isPending}
            isPending={isPending}
            pendingLabel="Saving..."
          >
            Save changes
          </WaypointBrassButton>
        </>
      }
    >
      <div className="space-y-6">
        {/* Section 1: Task details */}
        <WaypointFormSection sectionId="task-details" heading="Task details" showExtendingRule>
          <div data-waypoint-row="task-title">
            <Label className="wp-field-label">Title *</Label>
            <VoiceInput
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Task title..."
              className="wp-input"
            />
          </div>

          <div data-waypoint-row="task-description">
            <Label className="wp-field-label">Description</Label>
            <VoiceTextarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional description..."
              className="wp-textarea min-h-[82px] resize-y"
            />
          </div>
        </WaypointFormSection>

        <div className="wp-doc-divider" aria-hidden="true" />

        {/* Section 2: Schedule & assignment */}
        <WaypointFormSection
          sectionId="task-assignment"
          heading="Schedule & assignment"
          showExtendingRule
        >
          {/* Task Type + Optional Student */}
          <div
            data-waypoint-row="task-type"
            className={showStudentSelector ? "grid grid-cols-1 sm:grid-cols-2 gap-4" : ""}
          >
            <div>
              <Label className="wp-field-label">Task type</Label>
              <Select value={taskType} onValueChange={(v) => setTaskType(v as TaskType)}>
                <SelectTrigger className="w-full h-12 bg-[#FCFAF6] border-[rgba(102,114,130,0.48)] text-[#101A30] text-[15px] shadow-[inset_0_1.5px_3px_rgba(16,26,48,0.1)]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="general" className="text-xs">General</SelectItem>
                  <SelectItem value="client_facing" className="text-xs">Client-Facing</SelectItem>
                  <SelectItem value="case" className="text-xs">Case</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {showStudentSelector && (
              <div>
                <Label className="wp-field-label">Student (Case)</Label>
                <Select value={studentId} onValueChange={setStudentId}>
                  <SelectTrigger className="w-full h-12 bg-[#FCFAF6] border-[rgba(102,114,130,0.48)] text-[#101A30] text-[15px] shadow-[inset_0_1.5px_3px_rgba(16,26,48,0.1)]">
                    <SelectValue placeholder="Select student..." />
                  </SelectTrigger>
                  <SelectContent>
                    {studentContacts.map((c: any) => (
                      <SelectItem key={c.id} value={String(c.id)} className="text-xs">
                        {c.firstName} {c.lastName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>

          <div data-waypoint-row="task-schedule" className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Status */}
            <div>
              <Label className="wp-field-label">Status</Label>
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger className="w-full h-12 bg-[#FCFAF6] border-[rgba(102,114,130,0.48)] text-[#101A30] text-[15px] shadow-[inset_0_1.5px_3px_rgba(16,26,48,0.1)]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(isProject || taskType !== "general") ? (
                    <>
                      <SelectItem value="Todo" className="text-xs">Todo</SelectItem>
                      <SelectItem value="In Progress" className="text-xs">In Progress</SelectItem>
                      <SelectItem value="Done" className="text-xs">Done</SelectItem>
                    </>
                  ) : (
                    <>
                      <SelectItem value="not_started" className="text-xs">Not Started</SelectItem>
                      <SelectItem value="in_progress" className="text-xs">In Progress</SelectItem>
                      <SelectItem value="paused" className="text-xs">Paused</SelectItem>
                      <SelectItem value="stuck" className="text-xs">Stuck</SelectItem>
                      <SelectItem value="complete" className="text-xs">Complete</SelectItem>
                    </>
                  )}
                </SelectContent>
              </Select>
            </div>

            {/* Due Date */}
            <div>
              <Label className="wp-field-label">Due date</Label>
              <VoiceInput
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="wp-input"
              />
            </div>
          </div>

          <div data-waypoint-row="task-assignee" className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Priority */}
            <div>
              <Label className="wp-field-label">Priority</Label>
              <Select value={priority} onValueChange={setPriority}>
                <SelectTrigger className="w-full h-12 bg-[#FCFAF6] border-[rgba(102,114,130,0.48)] text-[#101A30] text-[15px] shadow-[inset_0_1.5px_3px_rgba(16,26,48,0.1)]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="High" className="text-xs">High</SelectItem>
                  <SelectItem value="Medium" className="text-xs">Medium</SelectItem>
                  <SelectItem value="Low" className="text-xs">Low</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Assignee — staff + parent contacts, never students */}
            <div>
              <Label className="wp-field-label">Assign to</Label>
              <Select value={assigneeId} onValueChange={setAssigneeId}>
                <SelectTrigger className="w-full h-12 bg-[#FCFAF6] border-[rgba(102,114,130,0.48)] text-[#101A30] text-[15px] shadow-[inset_0_1.5px_3px_rgba(16,26,48,0.1)]">
                  <SelectValue placeholder="Unassigned" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__" className="text-xs text-[#9FB2CA]">
                    Unassigned
                  </SelectItem>

                  {(teamUsers as any[]).length > 0 && (
                    <div className="px-2 py-1 text-[10px] font-semibold text-[#9FB2CA] uppercase tracking-wider">
                      Staff
                    </div>
                  )}
                  {(teamUsers as any[]).map((u: any) => (
                    <SelectItem key={`user-${u.id}`} value={`user-${u.id}`} className="text-xs">
                      <span className="flex items-center gap-1.5">
                        <div className="h-4 w-4 rounded-full bg-amber-400/20 flex items-center justify-center text-[9px] font-bold text-[#FFE394]">
                          {(u.name ?? "?").charAt(0).toUpperCase()}
                        </div>
                        {u.name}
                      </span>
                    </SelectItem>
                  ))}

                  {parentContacts.length > 0 && (
                    <div className="px-2 py-1 mt-1 text-[10px] font-semibold text-[#9FB2CA] uppercase tracking-wider border-t border-[rgba(141,171,206,0.2)]">
                      Parents / Contacts
                    </div>
                  )}
                  {parentContacts.map((c: any) => (
                    <SelectItem key={`contact-${c.id}`} value={`contact-${c.id}`} className="text-xs">
                      <span className="flex items-center gap-1.5">
                        <div className="h-4 w-4 rounded-full bg-emerald-500/20 flex items-center justify-center text-[9px] font-bold text-emerald-300">
                          {(c.firstName ?? "?").charAt(0).toUpperCase()}
                        </div>
                        {c.firstName} {c.lastName}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Assignment Origin */}
          <div data-waypoint-row="task-origin" className="pt-1">
            <Label className="wp-field-label flex items-center justify-between">
              <span>Assignment origin</span>
              <span className="text-xs font-normal text-[#4B5870]">Who assigned this task</span>
            </Label>
            <Select value={assignmentSource} onValueChange={(v) => setAssignmentSource(v as any)}>
              <SelectTrigger className="w-full h-12 bg-[#FCFAF6] border-[rgba(102,114,130,0.48)] text-[#101A30] text-[15px] shadow-[inset_0_1.5px_3px_rgba(16,26,48,0.1)]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="manager" className="text-xs">
                  <span className="flex items-center gap-1.5">
                    <Shield className="h-3.5 w-3.5 text-indigo-400" />
                    <span className="font-medium">Manager</span>
                    <span className="text-[#9FB2CA] text-[11px]">(Supervisor Assigned)</span>
                  </span>
                </SelectItem>
                <SelectItem value="system_automation" className="text-xs">
                  <span className="flex items-center gap-1.5">
                    <Bot className="h-3.5 w-3.5 text-cyan-400" />
                    <span className="font-medium">System Automation</span>
                    <span className="text-[#9FB2CA] text-[11px]">(Triggered Workflow)</span>
                  </span>
                </SelectItem>
                <SelectItem value="employee" className="text-xs">
                  <span className="flex items-center gap-1.5">
                    <UserCheck className="h-3.5 w-3.5 text-emerald-400" />
                    <span className="font-medium">Team Member</span>
                    <span className="text-[#9FB2CA] text-[11px]">(Self / Peer Assigned)</span>
                  </span>
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
        </WaypointFormSection>
      </div>
    </WaypointWindow>
  );
}
