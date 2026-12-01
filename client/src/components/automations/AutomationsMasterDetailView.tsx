import React, { useState } from "react";
import { Link } from "wouter";
import { toast } from "sonner";
import {
  Search,
  Mail,
  Clock,
  CheckSquare,
  FileText,
  UserPlus,
  ClipboardCheck,
  Calendar,
  Users,
  Lightbulb,
  Layers,
  MoreHorizontal,
  User,
  ArrowRight,
  Pencil,
  Zap,
  Play,
  Copy,
  Trash2,
  CheckCircle2,
} from "lucide-react";

export interface ShowcaseTimelineNode {
  id: string;
  icon: "user" | "clock" | "mail" | "check" | "file" | "zap";
  title: string;
  subtitle: string;
  branchPill?: {
    title: string;
    subtitle: string;
  };
}

export interface ShowcaseWorkflowMeta {
  shortSubtitle: string;
  rowIcon: "inquiry" | "intake" | "calendar" | "meeting" | "post_meeting" | "zap";
  timelineNodes?: ShowcaseTimelineNode[];
}

export const SHOWCASE_WORKFLOW_PRESETS: Record<string, ShowcaseWorkflowMeta> = {
  "New inquiry welcome": {
    shortSubtitle: "Welcome new families immediately and guide them to their first step.",
    rowIcon: "inquiry",
    timelineNodes: [
      {
        id: "n-1",
        icon: "user",
        title: "New inquiry submitted",
        subtitle: "Trigger: when a family submits the lead inquiry form.",
      },
      {
        id: "n-2",
        icon: "mail",
        title: "Send welcome message & next steps",
        subtitle: "Deliver warm introduction and Discovery Call scheduling link.",
        branchPill: {
          title: "Call booked?",
          subtitle: "Advance to Discovery Prep",
        },
      },
      {
        id: "n-3",
        icon: "file",
        title: "Assign Student Intake Smart File",
        subtitle: "Share confidential intake questionnaire in the Parent Portal.",
      },
      {
        id: "n-4",
        icon: "check",
        title: "Create advocate triage task",
        subtitle: "Prompt the assigned advocate to review district urgency within 24h.",
      },
    ],
  },
  "Intake questionnaire review": {
    shortSubtitle: "Notify the assigned advocate and queue preparation as soon as intake is complete.",
    rowIcon: "intake",
    timelineNodes: [
      {
        id: "n-1",
        icon: "file",
        title: "Intake questionnaire completed",
        subtitle: "Trigger: when a family submits their intake questionnaire.",
      },
      {
        id: "n-2",
        icon: "mail",
        title: "Confirm receipt with family",
        subtitle: "Reassure the family that their student records are under review.",
      },
      {
        id: "n-3",
        icon: "check",
        title: "Create baseline IEP & evaluation prep task",
        subtitle: "Assign deep record review task to the Lead Special Education Advocate.",
        branchPill: {
          title: "Records missing?",
          subtitle: "Queue FERPA request",
        },
      },
    ],
  },
  "Not yet • Stay in touch": {
    shortSubtitle: "Keep the connection until the timing is right.",
    rowIcon: "calendar",
    timelineNodes: [
      {
        id: "n-1",
        icon: "user",
        title: "Lead marked Not yet",
        subtitle: "Trigger: when a lead is updated to Not yet.",
      },
      {
        id: "n-2",
        icon: "clock",
        title: "Wait until follow-up date",
        subtitle: "Hold until the next planned follow-up date.",
      },
      {
        id: "n-3",
        icon: "mail",
        title: "Send a personal check-in",
        subtitle: "Send a friendly, helpful message to keep the connection warm.",
        branchPill: {
          title: "Ready now?",
          subtitle: "Return to Lead Center",
        },
      },
      {
        id: "n-4",
        icon: "check",
        title: "Create a task if no reply",
        subtitle: "If there's no reply within a few days, create a follow-up task for the advocate.",
      },
    ],
  },
  "Meeting preparation": {
    shortSubtitle: "Ensure every family and advocate walks into the IEP meeting prepared.",
    rowIcon: "meeting",
    timelineNodes: [
      {
        id: "n-1",
        icon: "user",
        title: "IEP or Strategy Meeting scheduled",
        subtitle: "Trigger: when a meeting is booked on the calendar.",
      },
      {
        id: "n-2",
        icon: "clock",
        title: "Wait until 7 days before meeting",
        subtitle: "Hold until the 7-day pre-meeting preparation window opens.",
      },
      {
        id: "n-3",
        icon: "mail",
        title: "Send parent preparation note & agenda guide",
        subtitle: "Share the Parent Goal & Priority Formulation checklist.",
        branchPill: {
          title: "Draft IEP received?",
          subtitle: "Open IEP Comparator",
        },
      },
      {
        id: "n-4",
        icon: "check",
        title: "Create advocate prep task",
        subtitle: "Finalize the Meeting Blueprint and accommodation delta brief 48h prior.",
      },
    ],
  },
  "Post-meeting follow-up": {
    shortSubtitle: "Capture momentum after the meeting and monitor the school district's PWN.",
    rowIcon: "post_meeting",
    timelineNodes: [
      {
        id: "n-1",
        icon: "user",
        title: "Meeting concludes",
        subtitle: "Trigger: after a scheduled IEP or strategy session ends.",
      },
      {
        id: "n-2",
        icon: "mail",
        title: "Send thank-you with next steps",
        subtitle: "Deliver post-meeting summary and Prior Written Notice (PWN) watch checklist.",
      },
      {
        id: "n-3",
        icon: "clock",
        title: "Wait 5 days for district PWN",
        subtitle: "Hold while awaiting the school district's written proposal.",
        branchPill: {
          title: "PWN uploaded?",
          subtitle: "Launch PWN Decoder",
        },
      },
      {
        id: "n-4",
        icon: "check",
        title: "Create follow-up task for advocate",
        subtitle: "Audit final PWN against agreed meeting accommodations and goals.",
      },
    ],
  },
};

export const SIGNATURE_SHOWCASE_AUTOMATIONS = [
  {
    id: "showcase-new-inquiry",
    name: "New inquiry welcome",
    description:
      "When a new inquiry is submitted, send a welcome message and next steps.",
    triggerEvent: "inquiry_received",
    isActive: true,
    activeRunsCount: 0,
    steps: [
      {
        id: "sc-1-1",
        type: "email" as const,
        title: "Send welcome message and next steps",
        delayValue: 0,
        delayUnit: "minutes" as const,
        delayAnchor: "after_trigger" as const,
        config: {
          templateId: "tpl_intake_welcome",
          templateName: "Lead Inquiry Welcome & Discovery Guide",
          emailSubject:
            "Welcome to Waypoint Advocates — Next steps for {{studentName}}",
        },
      },
      {
        id: "sc-1-2",
        type: "file" as const,
        title: "Assign Student Intake Smart File",
        delayValue: 15,
        delayUnit: "minutes" as const,
        delayAnchor: "after_trigger" as const,
        config: {
          fileId: "1",
          fileName: "Intake Questionnaire & IEP Records Upload",
          notifyParentByEmail: true,
        },
      },
      {
        id: "sc-1-3",
        type: "task" as const,
        title: "Create advocate triage task",
        delayValue: 1,
        delayUnit: "days" as const,
        delayAnchor: "after_trigger" as const,
        config: {
          taskTitle: "Review new inquiry and upcoming IEP dates for {{studentName}}",
          taskPriority: "high" as const,
          createImmediateTaskWithDueDate: true,
        },
      },
    ],
  },
  {
    id: "showcase-intake-review",
    name: "Intake questionnaire review",
    description:
      "When a family completes the intake questionnaire, notify the assigned advocate and create a prep task.",
    triggerEvent: "form_completed",
    isActive: true,
    activeRunsCount: 0,
    steps: [
      {
        id: "sc-2-1",
        type: "email" as const,
        title: "Confirm questionnaire receipt with family",
        delayValue: 0,
        delayUnit: "minutes" as const,
        delayAnchor: "after_trigger" as const,
        config: {
          templateId: "welcome-email",
          templateName: "Advocate Welcome & Calendar Invite",
          emailSubject:
            "We received {{studentName}}'s intake questionnaire — Advocate review underway",
        },
      },
      {
        id: "sc-2-2",
        type: "task" as const,
        title: "Notify assigned advocate & create prep task",
        delayValue: 2,
        delayUnit: "hours" as const,
        delayAnchor: "after_trigger" as const,
        config: {
          taskTitle:
            "Review completed intake questionnaire & historical IEPs for {{studentName}}",
          taskPriority: "high" as const,
          createImmediateTaskWithDueDate: true,
        },
      },
    ],
  },
  {
    id: "showcase-not-yet",
    name: "Not yet • Stay in touch",
    description:
      "When a lead is marked Not yet, stay in touch with timely, helpful follow-up until they're ready.",
    triggerEvent: "stage_changed",
    isActive: true,
    activeRunsCount: 0,
    steps: [
      {
        id: "sc-3-1",
        type: "email" as const,
        title: "Send a personal check-in",
        delayValue: 14,
        delayUnit: "days" as const,
        delayAnchor: "after_trigger" as const,
        config: {
          templateId: "welcome-email",
          templateName: "Advocate Welcome & Calendar Invite",
          emailSubject:
            "Thinking of {{studentName}} — Checking in from Waypoint Advocates",
        },
      },
      {
        id: "sc-3-2",
        type: "task" as const,
        title: "Create a task if no reply",
        delayValue: 3,
        delayUnit: "days" as const,
        delayAnchor: "after_prev" as const,
        config: {
          taskTitle:
            "If no reply within a few days, follow up with {{parentName}} regarding {{studentName}}",
          taskPriority: "medium" as const,
          createImmediateTaskWithDueDate: true,
        },
      },
    ],
  },
  {
    id: "showcase-meeting-prep",
    name: "Meeting preparation",
    description:
      "When a meeting is scheduled, send a preparation note and create a prep task.",
    triggerEvent: "session_booked",
    isActive: true,
    activeRunsCount: 0,
    steps: [
      {
        id: "sc-4-1",
        type: "email" as const,
        title: "Send preparation note & parent goal guide",
        delayValue: 7,
        delayUnit: "days" as const,
        delayAnchor: "before_event" as const,
        config: {
          templateId: "iep-parent-prep",
          templateName: "IEP Prep: Parent Goal Formulation Guide",
          emailSubject:
            "Preparing for {{studentName}}'s upcoming meeting — Parent Priority Guide",
        },
      },
      {
        id: "sc-4-2",
        type: "task" as const,
        title: "Create advocate prep task",
        delayValue: 2,
        delayUnit: "days" as const,
        delayAnchor: "before_event" as const,
        config: {
          taskTitle: "Complete IEP Comparator & Blueprint prep for {{studentName}}",
          taskPriority: "high" as const,
          createImmediateTaskWithDueDate: true,
        },
      },
    ],
  },
  {
    id: "showcase-post-meeting",
    name: "Post-meeting follow-up",
    description:
      "After a meeting, send a thank-you with next steps and create a follow-up task.",
    triggerEvent: "after_meeting_ends",
    isActive: false,
    activeRunsCount: 0,
    steps: [
      {
        id: "sc-5-1",
        type: "email" as const,
        title: "Send thank-you with next steps",
        delayValue: 2,
        delayUnit: "hours" as const,
        delayAnchor: "after_event" as const,
        config: {
          templateId: "pwn-review",
          templateName: "Post-IEP: PWN Document Review Checklist",
          emailSubject:
            "Thank you for meeting today — Next steps & PWN checklist for {{studentName}}",
        },
      },
      {
        id: "sc-5-2",
        type: "task" as const,
        title: "Create follow-up task",
        delayValue: 5,
        delayUnit: "days" as const,
        delayAnchor: "after_event" as const,
        config: {
          taskTitle:
            "Verify school district Prior Written Notice (PWN) delivery for {{studentName}}",
          taskPriority: "high" as const,
          createImmediateTaskWithDueDate: true,
        },
      },
    ],
  },
];

interface AutomationsMasterDetailViewProps {
  automations: any[];
  selectedAutomation: any | null;
  onSelectAutomation: (item: any) => void;
  onEditWorkflow: (item: any) => void;
  onToggleActive: (id: string) => void;
  onDuplicate: (id: string, e: React.MouseEvent) => void;
  onDelete: (id: string, e: React.MouseEvent) => void;
  onRunNow: (item: any) => void;
  onViewActivity: () => void;
  onSuggestAutomation: () => void;
  onBrowseTemplates: () => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  stats: any;
  getTriggerLabel: (triggerId: string) => string;
}

export function AutomationsMasterDetailView({
  automations,
  selectedAutomation,
  onSelectAutomation,
  onEditWorkflow,
  onToggleActive,
  onDuplicate,
  onDelete,
  onRunNow,
  onViewActivity,
  onSuggestAutomation,
  onBrowseTemplates,
  searchQuery,
  onSearchChange,
  stats,
  getTriggerLabel,
}: AutomationsMasterDetailViewProps) {
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "draft">("all");
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  const filteredList = automations.filter((item) => {
    const matchesSearch =
      !searchQuery.trim() ||
      item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (item.description || "").toLowerCase().includes(searchQuery.toLowerCase());
    const matchesFilter =
      statusFilter === "all" ||
      (statusFilter === "active" && item.isActive) ||
      (statusFilter === "draft" && !item.isActive);
    return matchesSearch && matchesFilter;
  });

  const activeSelection =
    selectedAutomation ||
    filteredList.find((a) => a.name === "Not yet • Stay in touch") ||
    filteredList[0] ||
    automations[0] ||
    null;

  const activeCount = automations.filter((a) => a.isActive).length;
  const runningCount = Number(stats?.runningRuns ?? 0);
  const needAttentionCount =
    Number(stats?.failedRuns ?? 0) + Number(stats?.heldOverdueJobs ?? 0);
  const isEmailConfigured = Boolean(stats?.emailProvider?.configured);

  const renderRowIcon = (item: any, isSelected: boolean) => {
    const preset = SHOWCASE_WORKFLOW_PRESETS[item.name];
    const iconType = preset?.rowIcon;
    const baseBox = `w-9 h-9 rounded-lg flex items-center justify-center shrink-0 border transition-colors ${
      isSelected
        ? "bg-[#162a4c] border-[#d4b068]/65 text-[#f2da9f] shadow-[inset_0_1px_0_rgba(255,244,210,0.2)]"
        : "bg-[#050e23] border-[#1f3458] text-[#c7ab70]"
    }`;

    if (iconType === "inquiry" || item.triggerEvent === "inquiry_received") {
      return (
        <div className={baseBox}>
          <UserPlus className="w-4 h-4" />
        </div>
      );
    }
    if (iconType === "intake" || item.triggerEvent === "form_completed") {
      return (
        <div className={baseBox}>
          <ClipboardCheck className="w-4 h-4" />
        </div>
      );
    }
    if (iconType === "calendar" || item.name.includes("Not yet")) {
      return (
        <div className={baseBox}>
          <Calendar className="w-4 h-4" />
        </div>
      );
    }
    if (
      iconType === "meeting" ||
      item.triggerEvent === "session_booked" ||
      item.triggerEvent === "meeting_scheduled"
    ) {
      return (
        <div className={baseBox}>
          <Users className="w-4 h-4" />
        </div>
      );
    }
    if (iconType === "post_meeting" || item.triggerEvent === "after_meeting_ends") {
      return (
        <div className={baseBox}>
          <Mail className="w-4 h-4" />
        </div>
      );
    }
    return (
      <div className={baseBox}>
        <Zap className="w-4 h-4" />
      </div>
    );
  };

  // Build timeline nodes for the right-hand preview pane
  const buildTimelineNodes = (item: any): ShowcaseTimelineNode[] => {
    if (!item) return [];
    const preset = SHOWCASE_WORKFLOW_PRESETS[item.name];
    if (preset?.timelineNodes) {
      return preset.timelineNodes;
    }

    const nodes: ShowcaseTimelineNode[] = [
      {
        id: "trig-node",
        icon: "user",
        title: getTriggerLabel(item.triggerEvent) || "Workflow Trigger",
        subtitle: `Trigger: when ${getTriggerLabel(item.triggerEvent).toLowerCase()} occurs.`,
      },
    ];

    (item.steps || []).forEach((step: any, idx: number) => {
      if (step.delayValue > 0) {
        nodes.push({
          id: `wait-${step.id || idx}`,
          icon: "clock",
          title: `Wait ${step.delayValue} ${step.delayUnit}`,
          subtitle: `Hold ${step.delayValue} ${step.delayUnit} (${(step.delayAnchor || "after_trigger").replace("_", " ")}).`,
        });
      }
      nodes.push({
        id: `step-${step.id || idx}`,
        icon:
          step.type === "email"
            ? "mail"
            : step.type === "file"
              ? "file"
              : "check",
        title: step.title,
        subtitle:
          step.type === "email"
            ? step.config?.emailSubject ||
              "Send a personalized follow-up email to the family."
            : step.type === "file"
              ? `Assign ${step.config?.fileName || "Portal Smart File"} in the Parent Portal.`
              : step.config?.taskTitle ||
                "Create a follow-up task for the assigned advocate.",
        branchPill:
          idx === 0 && step.type === "email"
            ? {
                title: "Reply received?",
                subtitle: "Update Student Workspace",
              }
            : undefined,
      });
    });

    return nodes;
  };

  const timelineNodes = buildTimelineNodes(activeSelection);
  const activeSubtitle =
    (activeSelection &&
      SHOWCASE_WORKFLOW_PRESETS[activeSelection.name]?.shortSubtitle) ||
    activeSelection?.description ||
    "Thoughtful follow-up sequence.";

  const renderNodeIcon = (icon: ShowcaseTimelineNode["icon"], className = "w-3.5 h-3.5") => {
    if (icon === "user") return <User className={className} />;
    if (icon === "clock") return <Clock className={className} />;
    if (icon === "mail") return <Mail className={className} />;
    if (icon === "file") return <FileText className={className} />;
    if (icon === "check") return <CheckSquare className={className} />;
    return <Zap className={className} />;
  };

  const getStationMeta = (node: ShowcaseTimelineNode, idx: number, total: number) => {
    if (idx === 0) return { label: "TRIGGER", sub: "INTAKE" };
    if (node.icon === "clock") return { label: "TIMING", sub: "SCHEDULE" };
    if (node.branchPill) return { label: "BRANCH", sub: "SPLIT" };
    if (idx === total - 1) return { label: "STATUS", sub: "UPDATE" };
    if (node.icon === "mail") return { label: "ACTION", sub: "EXECUTE" };
    if (node.icon === "file") return { label: "SMART FILE", sub: "DISPATCH" };
    return { label: "ACTION", sub: "TASK" };
  };

  // Highlight primary action station in brushed champagne gold (mirrors reference Factory Action block)
  const highlightedActionIdx = (() => {
    const mailIdx = timelineNodes.findIndex((n, i) => i > 0 && (n.icon === "mail" || n.icon === "file"));
    if (mailIdx !== -1) return mailIdx;
    return timelineNodes.length > 1 ? timelineNodes.length - 1 : 0;
  })();

  return (
    <div className="aw-open-factory-stage text-left">
      {/* ═══ MAIN FACTORY HALL: 9-COL OPEN ASSEMBLY FLOOR + 3-COL RIGHT STEEL MACHINE CABINET ═══ */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* LEFT/MAIN 9 COLS: OPEN PHOTOREALISTIC FACTORY FLOOR (TRUSSES, LAMPS & ROBOTIC ARMS VISIBLE!) */}
        <div className="xl:col-span-9 flex flex-col gap-5 min-w-0">
          {/* A. SUSPENDED CHAINED OVERHEAD GANTRY SIGN ("AUTOMATION FACTORY") */}
          <div className="aw-gantry-sign-wrap">
            <div className="aw-gantry-chains" aria-hidden="true">
              <span className="aw-gantry-chain" />
              <span className="aw-gantry-chain" />
            </div>
            <div className="aw-gantry-plaque flex-col !gap-0.5 !py-2.5 !px-8 max-w-full">
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <span className="font-serif text-sm sm:text-base font-bold uppercase tracking-[0.22em] text-[#f5e7c6]">
                  AUTOMATION FACTORY
                </span>
                {activeSelection && (
                  <span
                    className={`text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded border ${
                      activeSelection.isActive
                        ? "bg-[#072420]/90 border-[#1d5e50] text-[#4ADE80]"
                        : "bg-[#0c182f]/90 border-[#284068] text-[#a5b9d6]"
                    }`}
                  >
                    {activeSelection.isActive ? "Active Line" : "Draft Line"}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 text-[10px] font-mono uppercase tracking-[0.2em] text-[#cbb88e]">
                <span>{activeSelection ? activeSelection.name : "BUILD · ASSEMBLE · TEST · DEPLOY"}</span>
                {activeSelection && !String(activeSelection.id).startsWith("showcase-") && (
                  <button
                    type="button"
                    title="Click to copy Automation ID for Monorail linking"
                    onClick={() => {
                      navigator.clipboard?.writeText(String(activeSelection.id)).catch(() => {});
                      toast.success(`Copied Automation ID #${activeSelection.id}`);
                    }}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#181236] hover:bg-[#261c52] border border-[#a78bfa]/50 text-[9.5px] font-mono text-[#e2d8fe] cursor-pointer"
                  >
                    <Copy className="w-2.5 h-2.5 text-[#c4b5fd]" />
                    <span>ID #{activeSelection.id}</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* B. MAIN HORIZONTAL ASSEMBLY CONVEYOR LINE (SELECTED AUTOMATION) */}
          {activeSelection ? (
            <div className="flex flex-col min-w-0">
              {/* Overhead horizontal steel mounting bar */}
              <div className="aw-overhead-rail mx-4 hidden md:block" aria-hidden="true" />

              {/* Horizontal Row of Numbered Station Plaques + Photorealistic 3D Steel / Violet / Gold Blocks */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-stretch px-1 sm:px-2 mt-1">
                {timelineNodes.map((node, nodeIdx) => {
                  const meta = getStationMeta(node, nodeIdx, timelineNodes.length);
                  const isGoldAction = nodeIdx === highlightedActionIdx;
                  const isVioletBranch = Boolean(node.branchPill) && !isGoldAction;
                  const blockTone = isGoldAction
                    ? "aw-module-gold"
                    : isVioletBranch
                      ? "aw-module-violet"
                      : "aw-module-steel";

                  return (
                    <div key={node.id} className="flex flex-col items-center min-w-0 h-full">
                      {/* Overhead Hanging Station Plaque ("① TRIGGER", "② TIMING", etc.) */}
                      <div className="aw-station-plaque flex-col !gap-0 !py-1 !px-3.5 shrink-0">
                        <span className="inline-flex items-center gap-1.5 text-[10px] font-bold tracking-[0.12em]">
                          <span className="inline-flex items-center justify-center w-4 h-4 rounded-full border border-[#d8ba7c]/65 bg-[#08152c] text-[9px] text-[#f3dfac]">
                            {nodeIdx + 1}
                          </span>
                          <span>{meta.label}</span>
                        </span>
                        <span className="text-[8.5px] font-mono tracking-[0.18em] text-[#9cb3d1]">
                          {meta.sub}
                        </span>
                      </div>
                      <div className="aw-station-strut shrink-0" aria-hidden="true" />

                      {/* Main 3D Metallic Block + Optional Stacked Violet Split Branch Pill */}
                      <div className="w-full flex-1 flex items-stretch gap-1.5">
                        <div className="flex-1 min-w-0 flex flex-col justify-end gap-1.5">
                          <div
                            onClick={() => onEditWorkflow(activeSelection)}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                onEditWorkflow(activeSelection);
                              }
                            }}
                            title="Click to configure this workflow in the Factory Builder"
                            className={`aw-module-block ${blockTone} flex-1 p-3 min-h-[96px] flex flex-col justify-between cursor-pointer`}
                          >
                            <div className="flex items-center gap-1.5">
                              <div className="aw-block-icon-well w-6 h-6 rounded-md flex items-center justify-center shrink-0">
                                {renderNodeIcon(node.icon, "w-3.5 h-3.5")}
                              </div>
                              <span className="aw-block-eyebrow text-[9.5px] font-extrabold uppercase truncate">
                                {meta.label}
                              </span>
                            </div>
                            <div className="mt-1.5 min-w-0">
                              <h4 className="aw-block-title font-serif font-bold text-xs leading-snug line-clamp-2">
                                {node.title}
                              </h4>
                              <p className="aw-block-sub text-[10px] font-medium leading-tight line-clamp-2 mt-0.5">
                                {node.subtitle}
                              </p>
                            </div>
                          </div>

                          {node.branchPill && (
                            <div
                              onClick={() => onEditWorkflow(activeSelection)}
                              className="aw-module-block aw-module-violet px-2.5 py-1.5 cursor-pointer flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <div className="aw-block-title text-[10px] font-extrabold truncate">
                                  ↳ {node.branchPill.title}
                                </div>
                                <div className="aw-block-sub text-[9.5px] font-semibold truncate">
                                  {node.branchPill.subtitle}
                                </div>
                              </div>
                              <ArrowRight className="w-3 h-3 text-[#1a0d38] shrink-0" />
                            </div>
                          )}
                        </div>

                        {nodeIdx < timelineNodes.length - 1 && (
                          <ArrowRight className="aw-flow-arrow w-4 h-4 hidden lg:block shrink-0" />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Wide Photorealistic 3D Stainless Roller Main Conveyor + Sapphire Underlights */}
              <div className="aw-conveyor-rail-main mt-1.5" aria-hidden="true" />
              <div className="aw-conveyor-underlights" aria-hidden="true">
                <span className="aw-underlight-lamp" />
                <span className="aw-underlight-lamp" />
                <span className="aw-underlight-lamp" />
              </div>
            </div>
          ) : (
            <div className="aw-machine-panel py-12 px-6 text-center text-xs text-[#9cb2cf]">
              Select a factory conveyor line below to inspect its workflow steps.
            </div>
          )}

          {/* C. STACKED LOWER PARALLEL CONVEYOR LINES (YOUR REAL WORKFLOWS AS FACTORY SEQUENCES!) */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <span className="text-[10.5px] font-mono uppercase tracking-[0.18em] text-[#d9bc7e] font-semibold">
                Parallel Factory Conveyor Lines · {filteredList.length} {filteredList.length === 1 ? "Workflow" : "Workflows"}
              </span>
              <span className="text-[10.5px] text-[#9ab0ce]">
                Click any line to load onto the Main Assembly Conveyor
              </span>
            </div>

            <div className="space-y-2.5 max-h-[430px] overflow-y-auto pr-1 aw-scroll">
              {filteredList.length === 0 ? (
                <div className="aw-machine-panel py-10 px-6 text-center text-xs text-[#8da4c4]">
                  No workflows match your current filter.
                </div>
              ) : (
                filteredList.map((item, lineIdx) => {
                  const isSelected = activeSelection?.id === item.id;
                  const lineNodes = buildTimelineNodes(item).slice(0, 4);
                  const useVioletBay = !item.isActive || lineIdx % 2 === 1;

                  return (
                    <div
                      key={item.id}
                      onClick={() => {
                        onSelectAutomation(item);
                        setOpenMenuId(null);
                      }}
                      className={`aw-subline-row cursor-pointer ${
                        isSelected ? "is-active-line" : ""
                      }`}
                    >
                      {/* Left Illuminated Photorealistic Bay Plaque (Blue or Violet Lightbar) */}
                      <div
                        className={`${
                          useVioletBay ? "aw-bay-plaque-violet" : "aw-bay-plaque-blue"
                        } min-w-0 flex flex-col justify-between gap-1.5 relative`}
                      >
                        <div className="flex items-start justify-between gap-1.5 min-w-0">
                          <div className="min-w-0 flex-1">
                            <h4 className="font-serif text-xs font-bold uppercase tracking-wide text-[#f6ebd4] truncate">
                              {item.name}
                            </h4>
                            <p className="text-[10px] text-[#9cb3d1] truncate mt-0.5">
                              {getTriggerLabel(item.triggerEvent) || item.description}
                            </p>
                          </div>

                          {/* Three Dots Menu */}
                          <div
                            className="relative shrink-0"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                setOpenMenuId(openMenuId === item.id ? null : item.id)
                              }
                              aria-label={`Actions for ${item.name}`}
                              className="w-6 h-6 rounded flex items-center justify-center text-[#9ab0ce] hover:text-[#FFF4D4] hover:bg-[#132544] cursor-pointer"
                            >
                              <MoreHorizontal className="w-3.5 h-3.5" />
                            </button>

                            {openMenuId === item.id && (
                              <div className="absolute right-0 top-7 z-40 w-48 aw-inspector-chassis py-1.5 text-xs">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    onEditWorkflow(item);
                                  }}
                                  className="w-full px-3.5 py-2 text-left text-[#e8eff9] hover:bg-[#14294c] flex items-center gap-2 cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5 text-[#d8ba7c]" />
                                  <span>Edit in Canvas Builder</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    onRunNow(item);
                                  }}
                                  className="w-full px-3.5 py-2 text-left text-[#e8eff9] hover:bg-[#14294c] flex items-center gap-2 cursor-pointer"
                                >
                                  <Play className="w-3.5 h-3.5 text-[#93c5fd]" />
                                  <span>Test / Run Now</span>
                                </button>
                                {!String(item.id).startsWith("showcase-") && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      setOpenMenuId(null);
                                      onDuplicate(item.id, e);
                                    }}
                                    className="w-full px-3.5 py-2 text-left text-[#e8eff9] hover:bg-[#14294c] flex items-center gap-2 cursor-pointer"
                                  >
                                    <Copy className="w-3.5 h-3.5 text-[#a78bfa]" />
                                    <span>Duplicate as Draft</span>
                                  </button>
                                )}
                                {!String(item.id).startsWith("showcase-") && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      setOpenMenuId(null);
                                      onDelete(item.id, e);
                                    }}
                                    className="w-full px-3.5 py-2 text-left text-rose-300 hover:bg-rose-950/50 flex items-center gap-2 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                                    <span>Delete Workflow</span>
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Status Badge + Active/Draft Brass Toggle + Copy ID */}
                        <div
                          className="flex flex-wrap items-center justify-between gap-2 pt-0.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex items-center gap-1.5">
                            {item.isActive ? (
                              <span className="text-[9.5px] font-semibold px-2 py-0.5 rounded bg-[#072420] border border-[#1d5e50] text-[#4ADE80]">
                                Active
                              </span>
                            ) : (
                              <span className="text-[9.5px] font-semibold px-2 py-0.5 rounded bg-[#0c182f] border border-[#24395c] text-[#94a8c4]">
                                Draft
                              </span>
                            )}
                            {!String(item.id).startsWith("showcase-") && (
                              <button
                                type="button"
                                title="Copy Automation ID"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  navigator.clipboard?.writeText(String(item.id)).catch(() => {});
                                  toast.success(`Copied Automation ID #${item.id}`);
                                }}
                                className="px-1.5 py-0.5 rounded bg-[#181236] border border-[#a78bfa]/40 text-[9px] font-mono text-[#e1d7ff] cursor-pointer"
                              >
                                #{item.id}
                              </button>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => onToggleActive(item.id)}
                            aria-label={
                              item.isActive ? `Pause ${item.name}` : `Activate ${item.name}`
                            }
                            className={`w-9 h-4.5 rounded-full p-0.5 transition-colors flex items-center cursor-pointer border ${
                              item.isActive
                                ? "bg-gradient-to-r from-[#dfbe77] to-[#b89248] border-[#f4dfaa]/60 justify-end"
                                : "bg-[#0a1529] border-[#263c61] justify-start"
                            }`}
                          >
                            <span
                              className={`w-3 h-3 rounded-full transition-transform shadow ${
                                item.isActive ? "bg-[#040c1f]" : "bg-[#6980a3]"
                              }`}
                            />
                          </button>
                        </div>
                      </div>

                      {/* Right Horizontal Slim Conveyor Deck Carrying Workflow Step Blocks */}
                      <div className="min-w-0 flex flex-col justify-center">
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 items-center">
                          {lineNodes.map((ln, idx) => (
                            <div key={ln.id} className="flex items-center gap-1.5 min-w-0">
                              <div
                                className={`aw-mini-block flex-1 ${
                                  idx === 0
                                    ? "aw-module-violet"
                                    : isSelected && idx === lineNodes.length - 1
                                      ? "aw-module-gold"
                                      : "aw-module-steel"
                                }`}
                              >
                                <div className="flex items-center gap-1 min-w-0">
                                  <span className="text-[#09152b] shrink-0">
                                    {renderNodeIcon(ln.icon, "w-3 h-3")}
                                  </span>
                                  <span className="aw-block-eyebrow text-[8.5px] font-extrabold uppercase truncate">
                                    {idx === 0 ? "Trigger" : ln.icon === "clock" ? "Timing" : "Action"}
                                  </span>
                                </div>
                                <div className="aw-block-title text-[10.5px] font-bold truncate mt-0.5">
                                  {ln.title}
                                </div>
                              </div>
                              {idx < lineNodes.length - 1 && (
                                <ArrowRight className="aw-flow-arrow w-3 h-3 hidden md:block shrink-0" />
                              )}
                            </div>
                          ))}
                        </div>
                        <div className="aw-conveyor-rail-bed w-full mt-1" aria-hidden="true" />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* RIGHT 3 COLS: MOUNTED BRUSHED-STEEL MACHINE CABINET (MATCHING REFERENCE RIGHT CABINET) */}
        <aside className="xl:col-span-3 aw-inspector-chassis overflow-hidden flex flex-col min-w-0">
          <div className="aw-inspector-header-cap px-4 py-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Zap className="w-4 h-4 text-[#e5c681] shrink-0" />
              <h3 className="font-serif text-xs font-bold uppercase tracking-[0.14em] text-[#f4e6c6] truncate">
                Factory Line Controls
              </h3>
            </div>
            <span className="text-[10px] font-mono text-[#93c5fd] shrink-0">
              {activeCount}/{automations.length} ON
            </span>
          </div>

          <div className="p-4 space-y-4">
            {/* Search & All / Active / Draft Selector */}
            <div className="space-y-2.5">
              <label className="text-[10px] font-mono uppercase tracking-wider text-[#9db1cc] block">
                Filter Assembly Lines
              </label>
              <div className="flex items-center bg-[#02091b] border border-[#1f3458] focus-within:border-[#c5a059]/65 rounded-lg px-2.5 py-1.5 shadow-inner">
                <Search className="w-3.5 h-3.5 text-[#758eb2] mr-2 shrink-0" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder="Search workflows..."
                  className="bg-transparent border-0 text-xs text-[#ebf1f9] placeholder-[#6c84a6] focus:outline-none w-full min-w-0"
                />
              </div>

              <div className="grid grid-cols-3 gap-1 bg-[#02091b] border border-[#1f3458] rounded-lg p-1">
                {(["all", "active", "draft"] as const).map((tab) => {
                  const active = statusFilter === tab;
                  return (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setStatusFilter(tab)}
                      className={`py-1 rounded text-[11px] font-semibold capitalize transition-all cursor-pointer ${
                        active
                          ? "bg-[#152b4f] text-[#FFF4D4] border border-[#c5a059]/45"
                          : "text-[#8ca4c4] hover:text-white border border-transparent"
                      }`}
                    >
                      {tab}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Selected Line Inspector Summary */}
            {activeSelection && (
              <div className="aw-machine-panel-sub p-3.5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {renderRowIcon(activeSelection, true)}
                    <div className="min-w-0">
                      <span className="text-[9.5px] font-mono uppercase tracking-wider text-[#d8ba7c] block">
                        Loaded on Main Belt
                      </span>
                      <h4 className="font-serif text-sm font-bold text-[#f6ebd4] truncate">
                        {activeSelection.name}
                      </h4>
                    </div>
                  </div>
                </div>

                <p className="text-[11px] text-[#9ab0ce] leading-relaxed">
                  {activeSubtitle}
                </p>

                <div className="flex flex-col gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onEditWorkflow(activeSelection)}
                    className="aw-btn-gold w-full py-2 px-3 rounded-lg text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Edit workflow</span>
                  </button>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => onRunNow(activeSelection)}
                      className="aw-btn-steel py-1.5 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Play className="w-3 h-3 text-[#93c5fd]" />
                      <span>Test flow</span>
                    </button>
                    <button
                      type="button"
                      onClick={onViewActivity}
                      className="aw-btn-steel py-1.5 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <span>View activity</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Email Delivery Utility Bay */}
            <div className="aw-machine-panel-sub p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Mail className="w-4 h-4 text-[#dfc284] shrink-0" />
                  <span className="text-xs font-semibold text-[#f4e6c6] truncate">
                    {isEmailConfigured ? "Email delivery connected" : "Connect email delivery"}
                  </span>
                </div>
                {isEmailConfigured && (
                  <span className="inline-flex items-center gap-1 text-[9.5px] font-medium px-1.5 py-0.5 rounded bg-[#072420] border border-[#1d5e50] text-[#4ADE80] shrink-0">
                    <CheckCircle2 className="w-2.5 h-2.5" /> Ready
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[#8da4c3] leading-snug">
                {isEmailConfigured
                  ? `Sending via ${stats?.emailProvider?.senderEmail || "verified account"}.`
                  : "Connect your email to send automated follow-ups."}
              </p>
              <Link href="/integrations">
                <button
                  type="button"
                  className="aw-btn-steel w-full py-1.5 px-3 rounded-lg text-[11px] font-semibold cursor-pointer mt-1"
                >
                  {isEmailConfigured ? "Manage email" : "Connect email"}
                </button>
              </Link>
            </div>

            {/* Bottom Utility Links inside Cabinet */}
            <div className="border-t border-[#1c3154] pt-3 flex flex-col gap-2 text-xs">
              <button
                type="button"
                onClick={onSuggestAutomation}
                className="inline-flex items-center gap-2 text-[#b1c4df] hover:text-[#ebd29a] transition-colors cursor-pointer"
              >
                <Lightbulb className="w-3.5 h-3.5 text-[#d4b068]" />
                <span>Suggest an automation</span>
              </button>
              <button
                type="button"
                onClick={onBrowseTemplates}
                className="inline-flex items-center gap-2 text-[#b1c4df] hover:text-[#ebd29a] transition-colors cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5 text-[#d4b068]" />
                <span>Browse templates</span>
              </button>
            </div>
          </div>
        </aside>
      </div>

      {/* ═══ BOTTOM MACHINED STEEL FACTORY CONTROL DECK (LEFT TELEMETRY & KEYS + RIGHT FLOW PREVIEW) ═══ */}
      <div className="aw-bottom-deck">
        {/* Left Bottom Steel Control Bay */}
        <div className="aw-machine-panel px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <span className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#d8ba7c] flex items-center gap-1.5">
              <Zap className="w-3 h-3" />
              <span>Factory Telemetry &amp; Trigger</span>
            </span>
            <div className="flex flex-wrap items-center gap-2.5 text-xs text-[#9cb2cf]">
              <span className="w-2 h-2 rounded-full bg-[#34D399] shadow-[0_0_8px_rgba(52,211,153,0.75)] inline-block" />
              <span className="font-semibold text-[#F4ECDC]">{activeCount} active</span>
              <span className="text-[#354c70]">•</span>
              <span>{runningCount} running</span>
              <span className="text-[#354c70]">•</span>
              <button
                type="button"
                onClick={onViewActivity}
                className="hover:text-[#ebd29a] transition-colors cursor-pointer"
              >
                {needAttentionCount} need attention
              </button>
            </div>
          </div>

          {activeSelection && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onToggleActive(activeSelection.id)}
                className="aw-btn-steel px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer"
              >
                {activeSelection.isActive ? "Pause Line" : "Activate Line"}
              </button>
              <button
                type="button"
                onClick={() => onRunNow(activeSelection)}
                className="aw-btn-steel px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 text-[#93c5fd]" />
                <span>Test Flow</span>
              </button>
              <button
                type="button"
                onClick={() => onEditWorkflow(activeSelection)}
                className="aw-btn-gold px-4 py-2 rounded-lg text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Configure Line</span>
              </button>
            </div>
          )}
        </div>

        {/* Right Bottom Steel Preview — Branching Logic Bay */}
        <div className="aw-machine-panel px-5 py-3.5 flex flex-col justify-between gap-2.5">
          <span className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#9cb3d1]">
            Preview — Active Line Flow
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {timelineNodes.map((n, idx) => (
              <React.Fragment key={n.id}>
                <span
                  className={`aw-preview-pill ${
                    idx === highlightedActionIdx
                      ? "is-gold"
                      : n.branchPill
                        ? "is-violet"
                        : ""
                  }`}
                >
                  {n.title}
                </span>
                {n.branchPill && (
                  <>
                    <ArrowRight className="aw-flow-arrow w-3 h-3 shrink-0" />
                    <span className="aw-preview-pill is-violet">{n.branchPill.title}</span>
                  </>
                )}
                {idx < timelineNodes.length - 1 && (
                  <ArrowRight className="aw-flow-arrow w-3 h-3 shrink-0" />
                )}
              </React.Fragment>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

