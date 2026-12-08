/**
 * Shared routing helpers for Records Review Engine (PG-056 / PG-056-S01..S10).
 * Ensures tasks like "Berky Records Review" resolve directly to the right student's
 * Records Review Engine session when clicked from any task launcher.
 */

export interface RecordsReviewTaskCandidate {
  id?: number | null;
  kind?: "general" | "project" | null;
  title?: string | null;
  description?: string | null;
  linkedStudentId?: number | null;
  studentContactId?: number | null;
  studentName?: string | null;
}

export interface RecordsReviewContactCandidate {
  id: number;
  firstName?: string | null;
  lastName?: string | null;
  jobTitle?: string | null;
  parentContactId?: number | null;
  studentStatus?: string | null;
  caseId?: string | null;
}

export interface ResolvedRecordsReviewTarget {
  path: string;
  studentId: number | null;
  studentName: string | null;
}

const GENERIC_TASK_WORDS = new Set([
  "start",
  "resume",
  "open",
  "begin",
  "complete",
  "finish",
  "do",
  "task",
  "tasks",
  "records",
  "record",
  "review",
  "engine",
  "audit",
  "iep",
  "504",
  "student",
  "case",
  "file",
  "files",
  "for",
  "the",
  "and",
  "with",
  "new",
  "initial",
  "full",
]);

/** Returns true when a task title or description represents a Records Review workflow. */
export function isRecordsReviewTask(
  title: string | null | undefined,
  description?: string | null
): boolean {
  const haystack = `${title || ""} ${description || ""}`;
  return /\b(records?\s+review(?:\s+engine)?|records?\s+audit)\b/i.test(haystack);
}

/** Builds a student-specific Records Review Engine URL with optional step and task context. */
export function buildRecordsReviewPath(
  studentId: number,
  opts?: {
    taskId?: number | null;
    taskKind?: "general" | "project" | null;
    step?: number | null;
  }
): string {
  const base =
    opts?.step && opts.step >= 1 && opts.step <= 10
      ? `/students/${studentId}/records-review/step/${Math.trunc(opts.step)}`
      : `/students/${studentId}/records-review`;

  const params = new URLSearchParams();
  if (opts?.taskId) {
    params.set("taskId", String(opts.taskId));
  }
  if (opts?.taskKind) {
    params.set("taskKind", opts.taskKind);
  }
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

function getContactDisplayName(c: RecordsReviewContactCandidate): string {
  return `${c.firstName || ""} ${c.lastName || ""}`.trim() || `Student #${c.id}`;
}

function isStudentContact(c: RecordsReviewContactCandidate): boolean {
  return (
    c.jobTitle === "Student" ||
    Boolean(c.parentContactId) ||
    Boolean(c.studentStatus)
  );
}

function matchContactByQueryText(
  rawText: string,
  contacts: RecordsReviewContactCandidate[]
): RecordsReviewContactCandidate | null {
  const normalized = rawText.trim().toLowerCase();
  if (!normalized || contacts.length === 0) return null;

  const sorted = [...contacts].sort((a, b) => {
    const aIsStu = isStudentContact(a) ? 1 : 0;
    const bIsStu = isStudentContact(b) ? 1 : 0;
    return bIsStu - aIsStu;
  });

  // Exact full name or caseId match
  for (const c of sorted) {
    const full = getContactDisplayName(c).toLowerCase();
    const caseId = (c.caseId || "").trim().toLowerCase();
    if (full === normalized || (caseId && caseId === normalized)) {
      return c;
    }
  }

  // Meaningful token overlap (e.g., "Berky Records Review" -> token "berky")
  const tokens = normalized
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((tok) => tok.length >= 2 && !GENERIC_TASK_WORDS.has(tok));

  if (tokens.length === 0) return null;

  let bestMatch: { contact: RecordsReviewContactCandidate; score: number } | null = null;
  for (const c of sorted) {
    const first = (c.firstName || "").trim().toLowerCase();
    const last = (c.lastName || "").trim().toLowerCase();
    const full = `${first} ${last}`.trim();
    const caseId = (c.caseId || "").trim().toLowerCase();

    let score = 0;
    for (const tok of tokens) {
      if (first === tok || last === tok) score += 10;
      else if (caseId && caseId === tok) score += 10;
      else if (full && full.includes(tok)) score += 4;
    }

    if (score > 0) {
      if (isStudentContact(c)) score += 2;
      if (!bestMatch || score > bestMatch.score) {
        bestMatch = { contact: c, score };
      }
    }
  }

  return bestMatch ? bestMatch.contact : null;
}

/** Resolves the student ID & display name linked to or named in a Records Review task. */
export function resolveStudentIdForRecordsReviewTask(
  task: RecordsReviewTaskCandidate,
  contacts: RecordsReviewContactCandidate[]
): { studentId: number; studentName: string } | null {
  const explicitId = task.linkedStudentId ?? task.studentContactId ?? null;
  if (explicitId && explicitId > 0) {
    const found = contacts.find((c) => c.id === explicitId);
    return {
      studentId: explicitId,
      studentName: found
        ? getContactDisplayName(found)
        : task.studentName?.trim() || `Student #${explicitId}`,
    };
  }

  if (task.studentName?.trim()) {
    const fromStudentName = matchContactByQueryText(task.studentName, contacts);
    if (fromStudentName) {
      return {
        studentId: fromStudentName.id,
        studentName: getContactDisplayName(fromStudentName),
      };
    }
  }

  if (task.title?.trim()) {
    const fromTitle = matchContactByQueryText(task.title, contacts);
    if (fromTitle) {
      return {
        studentId: fromTitle.id,
        studentName: getContactDisplayName(fromTitle),
      };
    }
  }

  if (task.description?.trim()) {
    const fromDesc = matchContactByQueryText(task.description, contacts);
    if (fromDesc) {
      return {
        studentId: fromDesc.id,
        studentName: getContactDisplayName(fromDesc),
      };
    }
  }

  return null;
}

/** Returns a direct launch target for a Records Review task, or null if not a records review task. */
export function resolveRecordsReviewTaskTarget(
  task: RecordsReviewTaskCandidate,
  contacts: RecordsReviewContactCandidate[]
): ResolvedRecordsReviewTarget | null {
  if (!isRecordsReviewTask(task.title, task.description)) {
    return null;
  }

  const matchedStudent = resolveStudentIdForRecordsReviewTask(task, contacts);
  if (matchedStudent) {
    return {
      path: buildRecordsReviewPath(matchedStudent.studentId, {
        taskId: task.id,
        taskKind: task.kind,
      }),
      studentId: matchedStudent.studentId,
      studentName: matchedStudent.studentName,
    };
  }

  const params = new URLSearchParams();
  if (task.id) params.set("taskId", String(task.id));
  if (task.kind) params.set("taskKind", task.kind);
  const qs = params.toString();

  return {
    path: qs ? `/tools/records-review-engine?${qs}` : "/tools/records-review-engine",
    studentId: null,
    studentName: null,
  };
}
