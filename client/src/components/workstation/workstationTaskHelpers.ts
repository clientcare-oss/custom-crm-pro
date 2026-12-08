import type { AssignmentFilterValue } from "@/components/tasks/TaskAssignmentArea";
import { resolveRecordsReviewTaskTarget } from "@/lib/recordsReviewLaunch";
import type { WorkstationInternalTask, WorkstationStudentTask } from "./WorkstationTaskRow";

export type UnifiedStatusFilter =
  | "all"
  | "not_started"
  | "in_progress"
  | "paused"
  | "stuck"
  | "complete";

export type NormalizedTaskStatus = Exclude<UnifiedStatusFilter, "all">;
export type TaskPriorityValue = "High" | "Medium" | "Low";
export type TaskCategoryKind = "general" | "case" | "client";

export interface ExtendedInternalTask extends WorkstationInternalTask {
  priority?: TaskPriorityValue | null;
  estimatedMinutes?: number | null;
  progressPercent?: number | null;
  stuckReason?: string | null;
  resources?: Array<{ id: number; label: string; url: string }>;
  assigneeContactId?: number | null;
  startedAt?: Date | string | null;
  pausedAt?: Date | string | null;
  stuckAt?: Date | string | null;
  completedAt?: Date | string | null;
}

export interface WorkstationTaskItem {
  key: string;
  id: number;
  kind: "general" | "project";
  category: TaskCategoryKind;
  title: string;
  description: string | null;
  normalizedStatus: NormalizedTaskStatus;
  rawStatus: string;
  priority: TaskPriorityValue | null;
  estimatedMinutes: number | null;
  savedProgressPercent: number | null;
  /** Resolved percentage (0..100) from saved progress or checklist steps, or null (render as "—") */
  resolvedProgress: number | null;
  progressSource: "saved" | "checklist" | "none";
  stuckReason: string | null;
  dueDate: Date | string | null;
  dueMs: number;
  isComplete: boolean;
  assigneeId: number | null;
  assigneeName: string | null;
  assignmentSource: string | null;
  assignedByName: string | null;
  projectId: number | null;
  projectName: string | null;
  linkedStudentId: number | null;
  linkedStudentName: string | null;
  linkedFileName: string | null;
  linkedFileUrl: string | null;
  seenByClient: boolean;
  checklistTotal: number;
  checklistDone: number;
  rawInternal?: ExtendedInternalTask;
  rawStudent?: WorkstationStudentTask;
}

export interface TaskWorkAction {
  kind: "call" | "meeting" | "student" | "file" | "messages" | "records_review";
  label: string;
  targetPath?: string;
  externalUrl?: string;
  telHref?: string;
  subtitle?: string;
}

export const STATUS_FILTER_OPTIONS: Array<{ value: UnifiedStatusFilter; label: string }> = [
  { value: "all", label: "All" },
  { value: "not_started", label: "Not Started" },
  { value: "in_progress", label: "In Progress" },
  { value: "paused", label: "Paused" },
  { value: "stuck", label: "Stuck" },
  { value: "complete", label: "Complete" },
];

export const ORIGIN_FILTER_OPTIONS: Array<{ value: AssignmentFilterValue; label: string }> = [
  { value: "all", label: "All Sources" },
  { value: "manager", label: "Manager Assigned" },
  { value: "system_automation", label: "System Automation" },
  { value: "employee", label: "Team / Self-Assigned" },
  { value: "unassigned", label: "Needs Assignee" },
];

export const STATUS_DISPLAY_LABELS: Record<NormalizedTaskStatus, string> = {
  not_started: "Not Started",
  in_progress: "In Progress",
  paused: "Paused",
  stuck: "Stuck",
  complete: "Complete",
};

export function normalizeStatusValue(raw: string | null | undefined): NormalizedTaskStatus {
  const s = (raw ?? "").trim().toLowerCase();
  if (s === "complete" || s === "completed" || s === "done") return "complete";
  if (s === "in_progress" || s === "in progress") return "in_progress";
  if (s === "paused") return "paused";
  if (s === "stuck") return "stuck";
  return "not_started";
}

export function normalizePriorityValue(raw: string | null | undefined): TaskPriorityValue | null {
  if (raw === "High" || raw === "Medium" || raw === "Low") return raw;
  const s = (raw ?? "").trim().toLowerCase();
  if (s === "high" || s === "urgent") return "High";
  if (s === "medium") return "Medium";
  if (s === "low") return "Low";
  return null;
}

/**
 * Progress precedence per product spec:
 * 1. Saved progress percentage when available (0..100)
 * 2. Calculated from checklist/subtask completion when steps exist
 * 3. null (displayed as "—") when no progress data exists
 */
export function resolveTaskProgress(
  savedProgress: number | null | undefined,
  checklistDone: number,
  checklistTotal: number
): { value: number | null; source: "saved" | "checklist" | "none" } {
  if (typeof savedProgress === "number" && Number.isFinite(savedProgress)) {
    return {
      value: Math.max(0, Math.min(100, Math.round(savedProgress))),
      source: "saved",
    };
  }
  if (checklistTotal > 0) {
    return {
      value: Math.max(0, Math.min(100, Math.round((checklistDone / checklistTotal) * 100))),
      source: "checklist",
    };
  }
  return { value: null, source: "none" };
}

export function formatEstMinutes(minutes: number | null | undefined): string {
  if (!minutes || !Number.isFinite(minutes) || minutes <= 0) return "—";
  const rounded = Math.round(minutes);
  if (rounded < 60) return `${rounded} min`;
  const hrs = Math.floor(rounded / 60);
  const mins = rounded % 60;
  return mins === 0 ? `${hrs} hr` : `${hrs}h ${mins}m`;
}

export function formatDueColumn(
  raw: Date | string | null | undefined,
  isComplete: boolean
): { label: string; isOverdue: boolean } {
  if (!raw) return { label: "—", isOverdue: false };
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return { label: "—", isOverdue: false };

  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startTarget = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate()).getTime();
  const diffDays = Math.round((startTarget - startToday) / 86400000);

  if (diffDays === 0) {
    const isPastTime = !isComplete && (dt.getHours() !== 0 || dt.getMinutes() !== 0) && dt.getTime() < now.getTime();
    return { label: "Today", isOverdue: isPastTime };
  }
  if (diffDays === 1) return { label: "Tomorrow", isOverdue: false };
  if (diffDays === -1) return { label: "Yesterday", isOverdue: !isComplete };

  const isOverdue = !isComplete && diffDays < 0;
  const label = dt.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  return { label, isOverdue };
}

export function matchesOriginFilter(
  item: WorkstationTaskItem,
  originFilter: AssignmentFilterValue
): boolean {
  if (originFilter === "all") return true;
  if (originFilter === "unassigned") {
    const hasAssignee =
      Boolean(item.assigneeId) ||
      Boolean(item.rawInternal?.assigneeContactId) ||
      Boolean(item.rawStudent?.assignedTo);
    return !hasAssignee;
  }
  const source = (item.assignmentSource || "manager").toLowerCase();
  if (originFilter === "manager") return source === "manager";
  if (originFilter === "system_automation") return source === "system_automation";
  if (originFilter === "employee") return source === "employee" || source === "self";
  return true;
}

export function buildUnifiedTaskItems(
  rawInternalTasks: ExtendedInternalTask[],
  rawStudentTasks: WorkstationStudentTask[]
): WorkstationTaskItem[] {
  const items: WorkstationTaskItem[] = [];

  for (const t of rawInternalTasks) {
    const subs = t.subtasks ?? [];
    const done = subs.filter((s) => s.isComplete).length;
    const normalizedStatus = normalizeStatusValue(t.status);
    const prog = resolveTaskProgress(t.progressPercent, done, subs.length);
    const dueMs = t.dueDate ? new Date(t.dueDate).getTime() : Number.MAX_SAFE_INTEGER;

    items.push({
      key: `general-${t.id}`,
      id: t.id,
      kind: "general",
      category: "general",
      title: t.title,
      description: t.description ?? null,
      normalizedStatus,
      rawStatus: t.status,
      priority: normalizePriorityValue(t.priority),
      estimatedMinutes: t.estimatedMinutes ?? null,
      savedProgressPercent: typeof t.progressPercent === "number" ? t.progressPercent : null,
      resolvedProgress: prog.value,
      progressSource: prog.source,
      stuckReason: t.stuckReason ?? null,
      dueDate: t.dueDate ?? null,
      dueMs: Number.isNaN(dueMs) ? Number.MAX_SAFE_INTEGER : dueMs,
      isComplete: normalizedStatus === "complete",
      assigneeId: t.assigneeId ?? null,
      assigneeName: t.assigneeName ?? null,
      assignmentSource: t.assignmentSource ?? "manager",
      assignedByName: t.assignedByName ?? null,
      projectId: t.projectId ?? null,
      projectName: t.projectName ?? null,
      linkedStudentId: t.linkedStudentId ?? null,
      linkedStudentName: t.linkedStudentName ?? null,
      linkedFileName: t.linkedFileName ?? null,
      linkedFileUrl: t.linkedFileUrl ?? null,
      seenByClient: false,
      checklistTotal: subs.length,
      checklistDone: done,
      rawInternal: t,
    });
  }

  for (const t of rawStudentTasks) {
    const steps = t.steps ?? [];
    const done = steps.filter((s) => s.isComplete).length;
    const normalizedStatus = normalizeStatusValue(t.status);
    const prog = resolveTaskProgress(null, done, steps.length);
    const dueMs = t.dueDate ? new Date(t.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
    const isSeenByClient =
      t.seenByClient === true ||
      (t.seenByClient as unknown) === 1 ||
      String(t.seenByClient ?? "").trim().toLowerCase() === "true";

    items.push({
      key: `project-${t.id}`,
      id: t.id,
      kind: "project",
      category: isSeenByClient ? "client" : "case",
      title: t.title,
      description: t.description ?? null,
      normalizedStatus,
      rawStatus: t.status ?? "Todo",
      priority: normalizePriorityValue(t.priority),
      estimatedMinutes: null,
      savedProgressPercent: null,
      resolvedProgress: prog.value,
      progressSource: prog.source,
      stuckReason: null,
      dueDate: t.dueDate ?? null,
      dueMs: Number.isNaN(dueMs) ? Number.MAX_SAFE_INTEGER : dueMs,
      isComplete: normalizedStatus === "complete",
      assigneeId: t.assignedToUserId ?? null,
      assigneeName: t.assignedToUserName ?? null,
      assignmentSource: t.assignmentSource ?? "manager",
      assignedByName: t.assignedByName ?? null,
      projectId: null,
      projectName: t.projectName ?? null,
      linkedStudentId: t.studentContactId ?? null,
      linkedStudentName: t.clientName ?? null,
      linkedFileName: null,
      linkedFileUrl: null,
      seenByClient: isSeenByClient,
      checklistTotal: steps.length,
      checklistDone: done,
      rawStudent: t,
    });
  }

  return items;
}

/**
 * Resolves the most relevant real CRM work action for a selected task, if any.
 */
export function resolveTaskWorkAction(
  item: WorkstationTaskItem,
  contacts: Array<{
    id: number;
    phone?: string | null;
    firstName?: string | null;
    lastName?: string | null;
    jobTitle?: string | null;
    parentContactId?: number | null;
    studentStatus?: string | null;
    caseId?: string | null;
  }>
): TaskWorkAction | null {
  const haystack = `${item.title} ${item.description ?? ""}`.toLowerCase();
  const linkedContact = item.linkedStudentId
    ? contacts.find((c) => c.id === item.linkedStudentId)
    : undefined;
  const phone = linkedContact?.phone?.trim() || "";

  const recordsReviewTarget = resolveRecordsReviewTaskTarget(
    {
      id: item.id,
      kind: item.kind,
      title: item.title,
      description: item.description,
      linkedStudentId: item.linkedStudentId,
      studentName: item.linkedStudentName,
    },
    contacts
  );
  if (recordsReviewTarget) {
    return {
      kind: "records_review",
      label: item.normalizedStatus === "in_progress" ? "Resume Records Review" : "Start Records Review",
      targetPath: recordsReviewTarget.path,
      subtitle: recordsReviewTarget.studentName
        ? `Open Records Review Engine for ${recordsReviewTarget.studentName}`
        : "Choose student in Records Review Engine",
    };
  }

  if (/\b(call|callback|call back|phone|voicemail|dial|ring)\b/.test(haystack)) {
    return {
      kind: "call",
      label: "Start call",
      telHref: phone ? `tel:${phone.replace(/[^\d+]/g, "")}` : undefined,
      targetPath: "/call-center",
      subtitle: phone ? `Direct dial ${phone} or open Call Center` : "Open Waypoint Call Center",
    };
  }

  if (item.linkedFileUrl) {
    return {
      kind: "file",
      label: "Open attached file",
      externalUrl: item.linkedFileUrl,
      subtitle: item.linkedFileName || "View linked document",
    };
  }

  if (item.linkedStudentId && /\b(iep|504|meeting|evaluation|review)\b/.test(haystack)) {
    return {
      kind: "meeting",
      label: "Open Meeting Workspace",
      targetPath: `/meeting-workspace/${item.linkedStudentId}`,
      subtitle: item.linkedStudentName ? `Prepare for ${item.linkedStudentName}` : "Launch Meeting Workspace",
    };
  }

  if (item.linkedStudentId) {
    return {
      kind: "student",
      label: "Open Student Dossier",
      targetPath: `/students/${item.linkedStudentId}`,
      subtitle: item.linkedStudentName || "View student case record",
    };
  }

  if (/\b(message|follow-up|follow up|reply|email|send)\b/.test(haystack)) {
    return {
      kind: "messages",
      label: "Open Messages",
      targetPath: "/crew-quarters?tab=messages",
      subtitle: "Continue in Message Station",
    };
  }

  return null;
}
