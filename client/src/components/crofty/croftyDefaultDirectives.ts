/**
 * Crofty the Compass — Baseline CRM-Wide Page Directives
 *
 * Supplies real, permission-aware fallback directives for every Waypoint CRM route
 * using live authorized daily briefing telemetry (overdue tasks, today's meetings,
 * open tasks) when a specialized page hasn't registered a custom directive via
 * `useRegisterCroftyDirective`.
 */
import type { CroftyPageDirective, CroftyStepDirective } from "./croftyTypes";

export interface CroftyDailyBriefingSnapshot {
  todayAppointmentsCount: number;
  nextAppointmentTitle?: string | null;
  overdueTaskCount: number;
  firstOverdueTaskTitle?: string | null;
  dueTodayTaskCount: number;
  openTaskCount: number;
}

export function buildDefaultCrmDirective(params: {
  pageId: string;
  pageName: string;
  location: string;
  briefing?: CroftyDailyBriefingSnapshot | null;
  employeeName?: string | null;
  isClientPortal?: boolean;
}): CroftyPageDirective {
  const { pageId, pageName, location, briefing, isClientPortal } = params;
  const overdue = briefing?.overdueTaskCount ?? 0;
  const todayMeetings = briefing?.todayAppointmentsCount ?? 0;
  const openTasks = briefing?.openTaskCount ?? 0;

  if (isClientPortal || location.startsWith("/portal") || location.startsWith("/client-portal")) {
    return {
      pageId,
      pageName,
      workflowId: "client_portal",
      operatingMode: "assisted",
      purpose: "Review your family's shared advocacy milestones, documents, and upcoming meetings.",
      assignment: "Review shared updates and prepare for your next advocacy call.",
      steps: [
        {
          id: "portal-review",
          title: "Review Shared Updates",
          instruction: "Check your upcoming meeting details and any shared documents or preparation forms.",
          stuckReason: "If a document or form is missing, message your advocate or ask Crofty for help navigating.",
          completed: false,
        },
      ],
      suggestedQuestions: [
        "What should I prepare for our next IEP meeting?",
        "How do I upload a school record?",
      ],
    };
  }

  // Dashboard (PG-001)
  if (pageId === "PG-001" || location === "/") {
    const steps: CroftyStepDirective[] = [];
    if (overdue > 0) {
      steps.push({
        id: "dash-overdue-tasks",
        title: `Clear ${overdue} Overdue Task${overdue === 1 ? "" : "s"}`,
        instruction: briefing?.firstOverdueTaskTitle
          ? `You have ${overdue} overdue task${overdue === 1 ? "" : "s"}, starting with "${briefing.firstOverdueTaskTitle}". Open Tasks to address them first.`
          : `You have ${overdue} overdue task${overdue === 1 ? "" : "s"} needing attention. Open Tasks to review them first.`,
        stuckReason: "Overdue items are blocking case momentum. Review each task's due date or reassign if needed.",
        completed: false,
        severity: "attention",
        nextDestination: { label: "Open Tasks", path: "/tasks" },
      });
    }
    if (todayMeetings > 0) {
      steps.push({
        id: "dash-today-meetings",
        title: `Prepare for ${todayMeetings} Meeting${todayMeetings === 1 ? "" : "s"} Today`,
        instruction: briefing?.nextAppointmentTitle
          ? `Next up today: "${briefing.nextAppointmentTitle}". Open Calendar to confirm prep status.`
          : `You have ${todayMeetings} appointment${todayMeetings === 1 ? "" : "s"} scheduled today. Open Calendar to review readiness.`,
        stuckReason: "Confirm that Records Review and Blueprint Call notes are ready before joining the call.",
        completed: false,
        nextDestination: { label: "Open Calendar", path: "/calendar" },
      });
    }
    steps.push({
      id: "dash-caseload",
      title: "Review Active Student Cases",
      instruction:
        openTasks > 0
          ? `You have ${openTasks} open task${openTasks === 1 ? "" : "s"} across your caseload. Select a student case or open Tasks to continue.`
          : "Your queue is clear. Open Students or Advocacy Pipeline to advance an active IEP case.",
      stuckReason: "Start with any student who has an upcoming Blueprint Call or IEP meeting this week.",
      completed: false,
      nextDestination: { label: "Open Students", path: "/students" },
    });

    return {
      pageId,
      pageName,
      workflowId: "dashboard_command",
      operatingMode: "assisted",
      purpose: "Command overview of today's appointments, overdue responsibilities, and active caseload.",
      assignment: overdue > 0 ? "Resolve overdue tasks and prepare for today's meetings." : "Advance active student cases.",
      steps,
      exceptions:
        overdue > 0
          ? [
              {
                id: "dash-ex-overdue",
                severity: "attention",
                title: `${overdue} Overdue Task${overdue === 1 ? "" : "s"}`,
                detail: briefing?.firstOverdueTaskTitle
                  ? `Top overdue item: "${briefing.firstOverdueTaskTitle}".`
                  : "Review your overdue task queue in Tasks.",
              },
            ]
          : [],
      nextWorkflowDestination:
        overdue > 0
          ? { label: "Open Tasks", path: "/tasks" }
          : todayMeetings > 0
          ? { label: "Open Calendar", path: "/calendar" }
          : { label: "Open Students", path: "/students" },
      suggestedQuestions: [
        "What meetings do I have today?",
        "What tasks are overdue?",
        "What should I work on first?",
      ],
    };
  }

  // Students / Student Workspace (PG-004, PG-030)
  if (pageId.startsWith("PG-004") || pageId.startsWith("PG-030")) {
    const studentIdMatch = /\/(?:students|contacts)\/(\d+)/.exec(location);
    const studentId = studentIdMatch ? Number(studentIdMatch[1]) : null;
    return {
      pageId,
      pageName,
      workflowId: "student_case",
      operatingMode: "assisted",
      purpose: "Manage student records, IEP documents, advocacy notes, and launch Records Review or Blueprint Call prep.",
      assignment: studentId
        ? "Verify student records in Documents, then run or inspect the Records Review Engine."
        : "Select a student to inspect their case dossier and records.",
      steps: studentId
        ? [
            {
              id: "stu-check-docs",
              title: "Confirm Student Documents",
              instruction: "Check the Documents tab to make sure the Current IEP, evaluations, and progress reports are uploaded.",
              stuckReason: "Missing IEPs or evaluations prevent complete Records Review analysis.",
              completed: false,
            },
            {
              id: "stu-launch-rre",
              title: "Open Records Review Engine",
              instruction: "Launch the Records Review Engine to run automated analysis and prepare the Blueprint Call package.",
              stuckReason: "You can run Fully Automated prep on Station 01 even if you need to step away.",
              completed: false,
              nextDestination: {
                label: "Open Records Review",
                path: `/students/${studentId}/records-review`,
              },
            },
          ]
        : [
            {
              id: "stu-select",
              title: "Select a Student Case",
              instruction: "Choose a student from the roster to open their workspace, vault records, or Records Review Engine.",
              stuckReason: "Use the search bar or pipeline filters if you don't see the student right away.",
              completed: false,
            },
          ],
      nextWorkflowDestination: studentId
        ? { label: "Open Records Review", path: `/students/${studentId}/records-review` }
        : undefined,
      suggestedQuestions: [
        "What should I review first for this student?",
        "Summarize my open tasks",
        "What meetings do I have today?",
      ],
    };
  }

  // Meeting Workspace / Blueprint Call (PG-043)
  if (pageId.startsWith("PG-043")) {
    const studentIdMatch = /\/meeting-workspace\/(\d+)/.exec(location);
    const studentId = studentIdMatch ? Number(studentIdMatch[1]) : null;
    return {
      pageId,
      pageName,
      workflowId: "meeting_workspace",
      operatingMode: "assisted",
      purpose: "Prepare the Blueprint Call agenda, refine parent-friendly discussion targets, and run the live IEP meeting.",
      assignment: "Review preliminary Blueprint discussion topics and switch to Parent Presentation Mode when meeting with the family.",
      steps: [
        {
          id: "mw-review-targets",
          title: "Review Blueprint Discussion Topics",
          instruction: "Inspect the drafted meeting targets, verify citations, and confirm which recommendations to propose with the parent.",
          stuckReason: "If targets are empty, run the Records Review Engine first to populate preliminary Blueprint topics automatically.",
          completed: false,
        },
        {
          id: "mw-parent-preview",
          title: "Preview Parent Presentation Mode",
          instruction: "Open Parent Presentation Mode to share plain-language proposed recommendations without exposing internal AI or QA metadata.",
          stuckReason: "Remember: proposed recommendations stay marked 'For Discussion' until you and the parent confirm agreed decisions.",
          completed: false,
        },
      ],
      nextWorkflowDestination: studentId
        ? { label: "Open Records Review", path: `/students/${studentId}/records-review` }
        : undefined,
      suggestedQuestions: [
        "How should I frame proposed recommendations during a Blueprint Call?",
        "What meetings do I have today?",
        "What tasks are overdue?",
      ],
    };
  }

  // Tasks (PG-009)
  if (pageId.startsWith("PG-009")) {
    return {
      pageId,
      pageName,
      workflowId: "tasks_queue",
      operatingMode: "assisted",
      purpose: "Track, prioritize, and complete assigned advocacy tasks and follow-ups.",
      assignment: overdue > 0 ? `Address ${overdue} overdue task${overdue === 1 ? "" : "s"} first.` : "Work through your open task queue.",
      steps: [
        {
          id: "tasks-prioritize",
          title: overdue > 0 ? `Resolve ${overdue} Overdue Task${overdue === 1 ? "" : "s"}` : "Review Open Tasks",
          instruction:
            overdue > 0 && briefing?.firstOverdueTaskTitle
              ? `Start with overdue task "${briefing.firstOverdueTaskTitle}", then check tasks due today.`
              : `You have ${openTasks} open task${openTasks === 1 ? "" : "s"}. Filter by priority or student to begin.`,
          stuckReason: "If a task is waiting on school records or parent input, add a status note and follow-up date.",
          completed: overdue === 0 && openTasks === 0,
        },
      ],
      suggestedQuestions: [
        "What tasks are overdue?",
        "What should I work on first?",
        "Summarize my open tasks",
      ],
    };
  }

  // Lead Center / Discovery Call (PG-003)
  if (pageId.startsWith("PG-003")) {
    return {
      pageId,
      pageName,
      workflowId: "lead_discovery",
      operatingMode: "assisted",
      purpose: "Qualify new family inquiries, document parent concerns during Discovery Calls, and onboard families.",
      assignment: "Capture the parent's story and key IEP concerns so they flow automatically into the living Parent Concerns Registry.",
      steps: [
        {
          id: "lead-capture",
          title: "Document Parent Story & Concerns",
          instruction: "Record the family's core concerns and current IEP/evaluation timeline—Crofty and the Records Review Engine will carry these forward automatically.",
          stuckReason: "If the family hasn't uploaded records yet, note what needs to be requested after onboarding.",
          completed: false,
        },
      ],
      suggestedQuestions: [
        "What questions should I ask on an IEP discovery call?",
        "What meetings do I have today?",
      ],
    };
  }

  // Calendar / Appointments (PG-007)
  if (pageId.startsWith("PG-007")) {
    return {
      pageId,
      pageName,
      workflowId: "calendar_schedule",
      operatingMode: "assisted",
      purpose: "Manage Discovery Calls, Blueprint Calls, and IEP meetings across the team schedule.",
      assignment:
        todayMeetings > 0
          ? `Review your ${todayMeetings} meeting${todayMeetings === 1 ? "" : "s"} scheduled today.`
          : "Confirm upcoming Blueprint Calls have Records Reviews prepared ahead of time.",
      steps: [
        {
          id: "cal-prep",
          title: "Verify Upcoming Call Readiness",
          instruction:
            todayMeetings > 0 && briefing?.nextAppointmentTitle
              ? `Next scheduled today: "${briefing.nextAppointmentTitle}". Open the linked student case to verify prep.`
              : "Check upcoming Blueprint Calls this week to confirm their preliminary packages are ready.",
          stuckReason: "Waypoint's Blueprint Safety Net automatically prepares upcoming Blueprint Calls if records are uploaded.",
          completed: false,
        },
      ],
      suggestedQuestions: [
        "What meetings do I have today?",
        "What should I work on first?",
      ],
    };
  }

  // Generic CRM Page Fallback
  return {
    pageId,
    pageName,
    workflowId: "crm_general",
    operatingMode: "assisted",
    purpose: `Work inside ${pageName} (${pageId}).`,
    assignment:
      overdue > 0
        ? `Complete your current task here, and keep an eye on ${overdue} overdue task${overdue === 1 ? "" : "s"}.`
        : "Review and update records on this screen, or ask Crofty for guidance.",
    steps: [
      {
        id: `generic-${pageId.toLowerCase()}`,
        title: `Review ${pageName}`,
        instruction:
          overdue > 0
            ? `You're on ${pageName} (${pageId}). You also have ${overdue} overdue task${overdue === 1 ? "" : "s"}—ask me "What's Next?" anytime to jump right to your top priority.`
            : `You're on ${pageName} (${pageId}). Let me know if you need help finding a tool, reviewing a case, or checking what's next.`,
        stuckReason: "Click Ask Crofty if you want help navigating this module or checking your live tasks and meetings.",
        completed: false,
      },
    ],
    suggestedQuestions: [
      "What should I work on first?",
      "What meetings do I have today?",
      "What tasks are overdue?",
    ],
  };
}
