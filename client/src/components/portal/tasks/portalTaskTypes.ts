export type TaskType = "upload" | "meeting_link" | "email" | "general";

export type TaskCategory =
  | "Intake & Review"
  | "Meeting Prep"
  | "School Coordination"
  | "Post-Meeting";

export interface ClientTaskItem {
  id: string;
  dbTaskId?: number;
  title: string;
  subtitle?: string;
  eyebrow?: string;
  ctaLabel?: string;
  category: TaskCategory;
  type: TaskType;
  dueDate: string;
  isCompleted: boolean;
  completedAt?: string;
  payload?: {
    uploadedFileName?: string;
    meetingUrl?: string;
    emailSubject?: string;
    emailBody?: string;
    talkingPoints?: string[];
  };
}

export interface RawPortalTaskRecord {
  id?: number | string;
  title?: string;
  description?: string | null;
  status?: string | null;
  priority?: string | null;
  dueDate?: string | Date | null;
  category?: string | null;
}

export function getStudentFirstName(studentName?: string): string {
  const cleaned = (studentName || "").trim();
  if (!cleaned || cleaned.toLowerCase() === "student") return "your child";
  return cleaned.split(/\s+/)[0] || "your child";
}

export function formatPossessive(name: string): string {
  if (!name || name === "your child") return "your child's";
  return name.endsWith("s") || name.endsWith("S") ? `${name}'` : `${name}'s`;
}

export function buildDefaultPortalTasks(studentName?: string): ClientTaskItem[] {
  const firstName = getStudentFirstName(studentName);
  const possessive = formatPossessive(firstName);
  const fullStudentLabel =
    studentName && studentName.trim().toLowerCase() !== "student"
      ? studentName.trim()
      : "my child";

  return [
    {
      id: "t-1",
      title: `Upload ${possessive} current IEP or 504 plan`,
      subtitle: `Share the latest plan and evaluation reports for ${possessive} compliance review.`,
      eyebrow: "Required",
      ctaLabel: "Upload documents",
      category: "Intake & Review",
      type: "upload",
      dueDate: "May 15, 2026",
      isCompleted: true,
      completedAt: "On file",
      payload: {
        uploadedFileName: `${firstName === "your child" ? "Student" : firstName}_Current_IEP.pdf`,
      },
    },
    {
      id: "t-2",
      title: "Tell the school your advocate will attend",
      subtitle: `Use the email we prepared for ${possessive} school.`,
      eyebrow: "Required",
      ctaLabel: "Open email template",
      category: "School Coordination",
      type: "email",
      dueDate: "May 20, 2026",
      isCompleted: false,
      payload: {
        emailSubject: `Notice of Parent Advocate Attendance — ${fullStudentLabel}`,
        emailBody: `Dear IEP Case Manager & School Team,\n\nPlease note that Waypoint Advocates (Special Education Advocate) will be attending ${possessive} upcoming IEP meeting with us as our parent advocate. Please share the virtual meeting link along with all draft IEP goals and evaluation reports at least 3 business days before the meeting.\n\nThank you for your partnership,\nParent / Guardian`,
      },
    },
    {
      id: "t-3",
      title: `Share ${possessive} virtual meeting link`,
      subtitle: `Paste the Zoom, Teams, or Google Meet invite from ${possessive} school.`,
      eyebrow: "Required",
      ctaLabel: "Add meeting link",
      category: "Meeting Prep",
      type: "meeting_link",
      dueDate: "May 22, 2026",
      isCompleted: false,
    },
    {
      id: "t-4",
      title: "Review your parent talking points",
      subtitle: `Check the priority advocacy roadmap prepared for ${possessive} school meeting.`,
      eyebrow: "Required",
      ctaLabel: "Open talking points",
      category: "Meeting Prep",
      type: "general",
      dueDate: "May 24, 2026",
      isCompleted: false,
      payload: {
        talkingPoints: [
          `Confirm baseline present-levels data and measurable annual goals for ${firstName}.`,
          "Verify accommodations, service minutes, and progress-reporting cadence are written clearly in the IEP.",
          "Request Prior Written Notice (PWN) for any proposed or refused changes before signing.",
        ],
      },
    },
    {
      id: "t-5",
      title: `Upload ${possessive} finalized IEP and notes`,
      subtitle: `Add the district's signed copy and meeting minutes once ${possessive} meeting wraps up.`,
      eyebrow: "Required",
      ctaLabel: "Upload documents",
      category: "Post-Meeting",
      type: "upload",
      dueDate: "June 5, 2026",
      isCompleted: false,
    },
  ];
}

export function inferTaskTypeFromText(title: string, description?: string | null): TaskType {
  const hay = `${title} ${description ?? ""}`.toLowerCase();
  if (hay.includes("email") || hay.includes("notice") || hay.includes("advocate will attend")) {
    return "email";
  }
  if (hay.includes("upload") || hay.includes("iep") || hay.includes("504") || hay.includes("document")) {
    return "upload";
  }
  if (hay.includes("zoom") || hay.includes("meet") || hay.includes("teams") || hay.includes("link")) {
    return "meeting_link";
  }
  return "general";
}

export function resolveTaskCtaLabel(task: ClientTaskItem): string {
  if (task.ctaLabel) {
    if (task.type === "upload" && task.payload?.uploadedFileName) {
      return "View uploaded file";
    }
    if (task.type === "meeting_link" && task.payload?.meetingUrl) {
      return "Update meeting link";
    }
    return task.ctaLabel;
  }
  switch (task.type) {
    case "email":
      return "Open email template";
    case "upload":
      return task.payload?.uploadedFileName ? "View uploaded file" : "Upload documents";
    case "meeting_link":
      return task.payload?.meetingUrl ? "Update meeting link" : "Add meeting link";
    default:
      return "Open task details";
  }
}

export function mapRawPortalTasks(
  rawTasks: RawPortalTaskRecord[],
  studentName?: string
): ClientTaskItem[] {
  const firstName = getStudentFirstName(studentName);
  const possessive = formatPossessive(firstName);

  return rawTasks.map((raw, idx) => {
    const title = (raw.title || `Advocacy Task ${idx + 1}`).trim();
    const type = inferTaskTypeFromText(title, raw.description);
    const isCompleted = (raw.status ?? "").toLowerCase() === "done";
    const parsedDate = raw.dueDate ? new Date(raw.dueDate) : null;
    const dueDate =
      parsedDate && !Number.isNaN(parsedDate.getTime())
        ? parsedDate.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
        : "Upcoming";

    const numericId = typeof raw.id === "number" ? raw.id : Number(raw.id);

    return {
      id: `db-${raw.id ?? idx}`,
      dbTaskId: Number.isFinite(numericId) ? numericId : undefined,
      title,
      subtitle:
        raw.description?.trim() ||
        (type === "email"
          ? `Use the email we prepared for ${possessive} school.`
          : `Step prepared by your Waypoint advocate for ${possessive} case.`),
      eyebrow: raw.priority === "Low" ? "Optional" : "Required",
      category:
        type === "email"
          ? "School Coordination"
          : type === "upload"
            ? "Intake & Review"
            : "Meeting Prep",
      type,
      dueDate,
      isCompleted,
      payload:
        type === "email"
          ? {
              emailSubject: `Notice of Parent Advocate Attendance — ${studentName || firstName}`,
              emailBody: `Dear IEP Case Manager & School Team,\n\nPlease note that Waypoint Advocates will be attending ${possessive} upcoming IEP meeting with us as our parent advocate. Please share the virtual link and draft IEP documents in advance.\n\nThank you,\nParent / Guardian`,
            }
          : undefined,
    };
  });
}
