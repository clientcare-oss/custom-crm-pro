import React, { useState, useEffect, useMemo } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useLocation, Link } from "wouter";
import { toast } from "sonner";
import {
  Zap, Plus, Trash2, Play, Sliders, Clock, Mail, FileText, CheckSquare,
  ChevronRight, Info, X, Loader2, RefreshCw, User,
  Sparkles, Eye, Settings,
  AlertTriangle, CheckCircle2, Split, HelpCircle, Maximize,
  ZoomIn, ZoomOut, Copy, Send, History, Lightbulb, Wand2, BookOpen
} from "lucide-react";
import { ScopedErrorBoundary } from "@/components/ScopedErrorBoundary";
import AiPromptVault from "@/components/automations/AiPromptVault";
import { broadcastPageId } from "@/lib/pageIdRegistry";
import { VAULT_LOCK_STATUS_KEY } from "@/components/automations/defaultAiPrompts";
import {
  AutomationStatsBanner,
  AutomationExecutionLedger,
} from "@/components/automations/AutomationExecutionLedger";
import {
  AutomationSimulationWorkspace,
  RunManualAutomationModal,
} from "@/components/automations/AutomationSimulationAndModals";
import {
  PreMadeTemplatesSection,
  BuildAutomationWithAiSection,
  SuggestAutomationSection,
  AutomationHistorySection,
  type HubAutomationTemplate,
} from "@/components/automations/AutomationsHubSections";
import {
  FactoryFloorHeaderAndNav,
  FactoryFloorWorkspace,
  type FactoryNavSection,
} from "@/components/automations/factory-floor/FactoryFloorWorkspace";
import { SettingsSafeguardsBridge } from "@/components/automations/factory-floor/SettingsSafeguardsPlaceholder";
import { AssemblyWorkshopWorkspace } from "@/components/automations/workshop/AssemblyWorkshopWorkspace";
import { ActivityDiagnosticsWorkspace } from "@/components/automations/diagnostics/ActivityDiagnosticsWorkspace";
import { BlueprintArchiveWorkspace } from "@/components/automations/templates/BlueprintArchiveWorkspace";
import { SaveAsTemplateModal } from "@/components/automations/templates/BlueprintLifecycleModals";
import type {
  AutomationMaintenanceIssue,
  FactoryFloorAutomationSummary,
  FloorFilterBucket,
} from "@shared/automationFactoryGraph";
import "@/styles/automationWorks.css";
import "@/styles/automationTesting.css";
import "@/styles/automationDiagnostics.css";
import "@/styles/automationFactoryFloor.css";
import "@/styles/automationWorkshop.css";

const FLOOR_STATE_STORAGE_KEY = "waypoint_af_floor_state_v1";

interface PersistedFloorState {
  statusFilter: FloorFilterBucket;
  searchQuery: string;
  expandedIds: number[];
  currentPage: number;
  scrollY: number;
}

function loadPersistedFloorState(): PersistedFloorState {
  try {
    if (typeof window === "undefined") {
      return { statusFilter: "all", searchQuery: "", expandedIds: [], currentPage: 1, scrollY: 0 };
    }
    const raw = sessionStorage.getItem(FLOOR_STATE_STORAGE_KEY);
    if (!raw) {
      return { statusFilter: "all", searchQuery: "", expandedIds: [], currentPage: 1, scrollY: 0 };
    }
    const parsed = JSON.parse(raw);
    return {
      statusFilter: (parsed?.statusFilter as FloorFilterBucket) || "all",
      searchQuery: typeof parsed?.searchQuery === "string" ? parsed.searchQuery : "",
      expandedIds: Array.isArray(parsed?.expandedIds)
        ? parsed.expandedIds.map((n: any) => Number(n)).filter((n: number) => Number.isFinite(n))
        : [],
      currentPage: Math.max(1, Number(parsed?.currentPage || 1)),
      scrollY: Math.max(0, Number(parsed?.scrollY || 0)),
    };
  } catch {
    return { statusFilter: "all", searchQuery: "", expandedIds: [], currentPage: 1, scrollY: 0 };
  }
}

// ============ TYPES & SCHEMAS ============
interface AutomationStep {
  id: string;
  type: "email" | "task" | "file";
  title: string;
  delayValue: number;
  delayUnit: "minutes" | "hours" | "days" | "weeks";
  delayAnchor: "after_trigger" | "after_prev" | "before_event" | "after_event";
  config: {
    templateId?: string;
    templateName?: string;
    taskTitle?: string;
    taskPriority?: "low" | "medium" | "high";
    createImmediateTaskWithDueDate?: boolean;
    fileId?: string;
    fileName?: string;
    notifyParentByEmail?: boolean;
    emailSubject?: string;
    emailBody?: string;
    googleReviewUrl?: string;
    testimonialUrl?: string;
    hasCondition?: boolean;
    conditionField?:
    | "contact_status"
    | "student_tag"
    | "student_diagnosis"
    | "iep_eligibility"
    | "plan_type"
    | "contract_status";
    conditionOperator?: "equals" | "contains" | "not_equals";
    conditionValue?: string;
  };
}

interface Automation {
  id: string;
  name: string;
  triggerEvent: string;
  isActive: boolean;
  steps: AutomationStep[];
  description: string;
  activeRunsCount: number;
  queuedRunsCount?: number;
  runningRunsCount?: number;
  completedRunsCount?: number;
  failedRunsCount?: number;
  triggerConfig?: {
    meetingType?: string;
    googleReviewUrl?: string;
    emailTemplateId?: string;
    projectDateSource?: "appointment_date" | "next_iep_date";
    pastScheduledPolicy?: "skip_past_steps" | "run_immediately";
  };
}

// ============ BUILT-IN EMAIL TEMPLATES PREVIEW DATA ============
const EMAIL_TEMPLATES: Record<string, { subject: string; body: string }> = {
  "welcome-email": {
    subject: "Welcome to Waypoint Advocates — {{studentName}}'s Case Workspace Setup",
    body: `Dear {{parentName}},

We are thrilled to begin working with you to support {{studentName}}! 

To help us advocate effectively, we have set up your personal Parent Portal. You can use this space to:
1. Upload existing IEPs, evaluations, and school documentation.
2. Track our active case tasks and agreed-upon milestones.
3. Access your Case Compass progress meter.

Please use your portal booking link to select a date for our 60-minute Case Strategy consultation session.

Best regards,
Byron Honea, Lead Special Education Advocate
Waypoint Advocates`
  },
  "iep-parent-prep": {
    subject: "Action Needed: IEP Preparation & Goal Priorities Form for {{studentName}}",
    body: `Dear {{parentName}},

Our upcoming IEP meeting for {{studentName}} is approaching! To make sure we present a unified, high-impact parent perspective, please review and fill out our Pre-IEP Strategy Form inside your portal.

Key things to consider:
- What are {{studentName}}'s greatest strengths at home and in the classroom?
- What are your primary concerns regarding reading, behavior, or social-emotional support?
- What accommodations (e.g. frequent breaks, sensory tools, simplified directions) do you feel are most critical?

Please submit the form at least 48 hours before the scheduled meeting date so we can review it together.

Best regards,
Byron Honea, Lead Special Education Advocate`
  },
  "pwn-review": {
    subject: "IEP Meeting Debrief & PWN Document Audit for {{studentName}}",
    body: `Dear {{parentName}},

Congratulations on completing today's IEP meeting for {{studentName}}! 

The school will follow up by issuing a Prior Written Notice (PWN) document detailing what services they agreed to or refused. Once you receive this paperwork:
1. Upload it directly to the "Files" section of {{studentName}}'s Parent Portal.
2. Do not sign consent until we audit the document together.
3. We will cross-reference the draft agreement against the team notes to ensure all accommodations were recorded accurately.

Warmly,
Byron Honea, Lead Special Education Advocate`
  },
  "review-request": {
    subject: "How did we do? Support other families with {{studentName}}'s story",
    body: `Dear {{parentName}},

Thank you for choosing Waypoint Advocates to support you and {{studentName}}! 

We recently completed our consultation / IEP meeting milestone, and we would love to hear about your experience. Your feedback helps us refine our advocacy and guides other families searching for dedicated special education advocacy support.

Could you take 2 minutes to leave us a Google review?
Google Review: {{googleReviewUrl}}

Thank you so much for your trust and partnership!

Warmly,
Byron Honea, Lead Special Education Advocate`
  },
  "tpl_intake_welcome": {
    subject: "Welcome to Waypoint Advocates — Next Steps for {{studentName}}",
    body: `Dear {{parentName}},\n\nThank you for reaching out to Waypoint Advocates regarding {{studentName}}.\n\nWe have created your family profile and look forward to connecting during your discovery consultation.\n\nWarmly,\nByron Honea\nLead Special Education Advocate`
  },
  "tpl_prep_checklist": {
    subject: "IEP Meeting Preparation Checklist for {{studentName}}",
    body: `Dear {{parentName}},\n\nAs we prepare for {{studentName}}'s upcoming IEP meeting, please upload any recent evaluations, progress reports, or school drafts to your Parent Portal.\n\nWarmly,\nByron Honea\nLead Special Education Advocate`
  },
  "tpl_post_session": {
    subject: "Post-Meeting Action Items & Follow-Up for {{studentName}}",
    body: `Dear {{parentName}},\n\nThank you for meeting today regarding {{studentName}}. We have logged our next advocacy action items and will follow up as soon as the school issues the Prior Written Notice (PWN).\n\nWarmly,\nByron Honea\nLead Special Education Advocate`
  },
  "tpl_contract_thanks": {
    subject: "Signed Advocacy Agreement Confirmation — {{studentName}}",
    body: `Dear {{parentName}},\n\nThank you for executing your Waypoint Advocates representation agreement for {{studentName}}. Your copy is stored in the Parent Portal.\n\nWarmly,\nByron Honea\nLead Special Education Advocate`
  },
  "tpl_review_request": {
    subject: "How did we do? Share your experience with Waypoint Advocates",
    body: `Dear {{parentName}},\n\nIt has been a privilege advocating for {{studentName}}. If you have two minutes, we would be grateful if you shared a review:\n{{googleReviewUrl}}\n\nWarmly,\nByron Honea\nLead Special Education Advocate`
  },
};

const MEETING_TRIGGERS = [
  "meeting_scheduled",
  "session_scheduled",
  "session_starts",
  "session_ends",
  "review_request_point",
];

// ============ TRIGGERS DATABASE ============
const TRIGGER_OPTIONS = [
  { id: "manual_trigger", label: "Manual trigger", category: "Quick Start", desc: "Runs only when explicitly triggered by an authorized advocate via Run Now" },
  { id: "meeting_scheduled", label: "Meeting scheduled", category: "Scheduling", desc: "Triggers when a discovery call or consultation is booked" },
  { id: "session_scheduled", label: "Session scheduled", category: "Scheduling", desc: "Triggers when an advocacy session is booked on the calendar" },
  { id: "session_starts", label: "Session starts", category: "Session Lifecycle", desc: "Triggers via durable background scheduler when an advocacy session start time arrives" },
  { id: "session_ends", label: "Session ends", category: "Session Lifecycle", desc: "Triggers when an advocacy session is marked completed" },
  { id: "lead_form_submitted", label: "Lead form submitted", category: "Inquiry", desc: "Triggers when a new family submits a public intake/lead form" },
  { id: "questionnaire_submitted", label: "Questionnaire submitted", category: "Inquiry", desc: "Triggers when a parent submits their IEP intake questionnaire" },
  { id: "file_completed", label: "File is completed", category: "Files & Documents", desc: "Triggers when a parent completes and submits an assigned Smart File" },
  { id: "payment_received", label: "Payment received (any charge)", category: "Billing", desc: "Fires for every valid positive recorded payment (excludes failed, refunded, or $0 items)" },
  { id: "first_payment_paid", label: "First payment paid (account-level)", category: "Billing", desc: "Fires once per family billing account when their very first valid payment is recorded" },
  { id: "invoice_paid_in_full", label: "Invoice paid in full (balance → $0)", category: "Billing", desc: "Fires only when a specific invoice transitions from an outstanding balance (> $0) to $0 remaining" },
  { id: "contract_signed", label: "Contract signed", category: "Agreement", desc: "Triggers when the parent signs the advocacy contract" },
  { id: "all_signatures_collected", label: "All required signatures collected", category: "Agreement", desc: "Triggers when all required contract signatures are executed" },
  { id: "project_date", label: "Project date", category: "Project Timeline", desc: "Triggers relative to the student's scheduled appointment date or Next IEP Review date" },
  { id: "review_request_point", label: "Meeting completed (Review request)", category: "Project Timeline", desc: "Triggers after a milestone meeting completes to request family feedback" },
  { id: "stage_changed", label: "Project stage changed", category: "Project Status", desc: "Triggers when a student transitions to a new advocacy stage" },
  { id: "tags_added", label: "Tags added to project", category: "Project Status", desc: "Triggers only when a custom student tag is newly added (not on diagnosis/plan edits)" },
];

const TRIGGER_CATEGORIES = [
  "Quick Start",
  "Scheduling",
  "Session Lifecycle",
  "Inquiry",
  "Files & Documents",
  "Billing",
  "Agreement",
  "Project Timeline",
  "Project Status",
];

// ============ STARTER SEEDS (START AS INACTIVE DRAFTS) ============
const DEFAULT_AUTOMATIONS: Omit<Automation, "id">[] = [
  {
    name: "Client Intake & Onboarding Flow",
    description: "Automates initial welcome emails, Smart File intake assignment, and internal review tasks when a new lead submits the intake form.",
    triggerEvent: "lead_form_submitted",
    isActive: false, // Starts as Draft so seeding never auto-activates drafts
    activeRunsCount: 0,
    steps: [
      {
        id: "step-1-1",
        type: "email",
        title: "Welcome & Discovery Scheduling Link",
        delayValue: 0,
        delayUnit: "minutes",
        delayAnchor: "after_trigger",
        config: {
          templateName: "Advocate Welcome & Calendar Invite",
          templateId: "welcome-email",
          emailSubject: EMAIL_TEMPLATES["welcome-email"].subject,
          emailBody: EMAIL_TEMPLATES["welcome-email"].body
        }
      },
      {
        id: "step-1-2",
        type: "file",
        title: "Assign Advocacy Intake Questionnaire",
        delayValue: 1,
        delayUnit: "days",
        delayAnchor: "after_prev",
        config: {
          fileId: "102",
          fileName: "IEP Advocacy Intake Questionnaire",
          notifyParentByEmail: false
        }
      },
      {
        id: "step-1-3",
        type: "task",
        title: "Review returned client questionnaire",
        delayValue: 2,
        delayUnit: "days",
        delayAnchor: "after_prev",
        config: {
          taskTitle: "Analyze client onboarding details, sensory triggers, and historical timeline",
          taskPriority: "high",
          createImmediateTaskWithDueDate: true,
          hasCondition: true,
          conditionField: "student_tag",
          conditionOperator: "contains",
          conditionValue: "IEP"
        }
      }
    ]
  },
  {
    name: "IEP Pre-Meeting Strategy Sequence",
    description: "Coordinates pre-meeting prep questionnaire dispatch, requests draft documentation, and queues up audit checklists for the advocate.",
    triggerEvent: "meeting_scheduled",
    isActive: false, // Starts as Draft
    activeRunsCount: 0,
    steps: [
      {
        id: "step-2-1",
        type: "email",
        title: "IEP Prep Parent Questionnaire",
        delayValue: 7,
        delayUnit: "days",
        delayAnchor: "before_event",
        config: {
          templateName: "IEP Prep: Parent Goal Formulation Guide",
          templateId: "iep-parent-prep",
          emailSubject: EMAIL_TEMPLATES["iep-parent-prep"].subject,
          emailBody: EMAIL_TEMPLATES["iep-parent-prep"].body
        }
      },
      {
        id: "step-2-2",
        type: "task",
        title: "Request draft IEP from school staff",
        delayValue: 5,
        delayUnit: "days",
        delayAnchor: "before_event",
        config: {
          taskTitle: "Follow up with school IEP coordinator to request draft goals and services list",
          taskPriority: "medium",
          createImmediateTaskWithDueDate: true
        }
      },
      {
        id: "step-2-3",
        type: "task",
        title: "Audit school draft IEP against historical files",
        delayValue: 2,
        delayUnit: "days",
        delayAnchor: "before_event",
        config: {
          taskTitle: "Verify services logs, therapist hours, and classroom accommodations adjustments",
          taskPriority: "high",
          createImmediateTaskWithDueDate: true,
          hasCondition: true,
          conditionField: "contract_status",
          conditionOperator: "equals",
          conditionValue: "signed"
        }
      }
    ]
  }
];

export default function Automations() {
  const [location, setLocation] = useLocation();

  // Detect dedicated Assembly Workshop routes: /automations/new and /automations/:workflowId/edit
  const routeWorkshopMatch = useMemo(() => {
    const cleanPath = (location || "").split("?")[0].replace(/\/+$/, "");
    if (cleanPath === "/automations/new") {
      return { isWorkshopRoute: true, workflowId: null as number | null };
    }
    const m = cleanPath.match(/^\/automations\/(\d+)\/edit$/);
    if (m) {
      return { isWorkshopRoute: true, workflowId: Number(m[1]) };
    }
    return { isWorkshopRoute: false, workflowId: null as number | null };
  }, [location]);

  // Queries
  const {
    data: factoryFloorData,
    isLoading: isFloorLoading,
    error: factoryFloorError,
    refetch: refetchFloor,
  } = trpc.automations.factoryFloor.useQuery();
  const { data: dbAutomations, refetch } = trpc.automations.list.useQuery();
  const { data: automationStats, refetch: refetchStats } = trpc.automations.stats.useQuery();
  const { data: savedEmailTemplates } = trpc.emailTemplates.list.useQuery();
  const { data: smartFileCatalog } = trpc.automations.smartFileCatalog.useQuery();
  const { data: automationRuns, refetch: refetchRuns } = trpc.automations.listRuns.useQuery({ limit: 50 });
  const { data: automationJobs, refetch: refetchJobs } = trpc.automations.listJobs.useQuery({ limit: 50 });
  const { data: triggerRequests, refetch: refetchTriggerRequests } = trpc.automations.listTriggerRequests.useQuery();
  const { data: contactsList } = trpc.contacts.list.useQuery();

  const refreshAll = () => {
    refetchFloor();
    refetch();
    refetchStats();
    refetchRuns();
    refetchJobs();
  };

  // Mutations
  const saveMutation = trpc.automations.save.useMutation();
  const toggleActiveMutation = trpc.automations.toggleActive.useMutation();
  const renameMutation = trpc.automations.rename.useMutation();
  const archiveMutation = trpc.automations.archive.useMutation();
  const deleteMutation = trpc.automations.delete.useMutation();
  const duplicateMutation = trpc.automations.duplicate.useMutation({
    onSuccess: (res) => {
      toast.success(`Duplicated as inactive draft (#${res.id})`);
      refreshAll();
    },
    onError: (err) => toast.error(err.message || "Failed to duplicate automation"),
  });
  const simulateMutation = trpc.automations.simulate.useMutation();
  const runNowMutation = trpc.automations.runNow.useMutation();
  const processDueJobsMutation = trpc.automations.processDueJobs.useMutation({
    onSuccess: (res) => {
      toast.success(
        `Processed due queue (${res.processedCount} claimed, ${res.completedCount} completed, ${res.failedCount} failed)`
      );
      refreshAll();
    },
    onError: (err) => toast.error(err.message || "Failed to process due queue"),
  });
  const retryRunMutation = trpc.automations.retryRun.useMutation({
    onSuccess: (res) => {
      if (res.success) {
        toast.success("Retried uncompleted steps! Completed steps were preserved.");
      } else {
        toast.error("Retry executed; check updated run logs.");
      }
      refreshAll();
    },
    onError: (err) => toast.error(err.message || "Failed to retry automation run"),
  });
  const cancelRunMutation = trpc.automations.cancelRun.useMutation({
    onSuccess: () => {
      toast.success("Pending automation run and queued steps canceled.");
      refreshAll();
    },
    onError: (err) => toast.error(err.message || "Failed to cancel run"),
  });
  const cancelJobMutation = trpc.automations.cancelJob.useMutation({
    onSuccess: () => {
      toast.success("Queued step canceled.");
      refreshAll();
    },
    onError: (err) => toast.error(err.message || "Failed to cancel queued step"),
  });
  const resolveHeldJobMutation = trpc.automations.resolveHeldJob.useMutation({
    onSuccess: (_, vars) => {
      toast.success(
        vars.action === "send_now"
          ? "Overdue step released for immediate execution."
          : "Overdue step skipped."
      );
      refreshAll();
    },
    onError: (err) => toast.error(err.message || "Failed to resolve held job"),
  });
  const requestTriggerMutation = trpc.automations.requestNewTrigger.useMutation({
    onSuccess: () => {
      toast.success("Trigger request persisted to database!");
      refetchTriggerRequests();
    },
    onError: (err) => toast.error(err.message || "Failed to save trigger request"),
  });

  const [automations, setAutomations] = useState<Automation[]>([]);
  const [pageTab, setPageTab] = useState<"workflows" | "ai-vault">(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const tab = params.get("tab");
      if (tab === "ai-vault" || tab === "ai" || tab === "prompts" || tab === "vault") {
        return "ai-vault";
      }
    }
    return "workflows";
  });
  const [, setIsVaultUnlocked] = useState<boolean>(() => {
    if (typeof window !== "undefined") {
      return sessionStorage.getItem(VAULT_LOCK_STATUS_KEY) === "true";
    }
    return false;
  });

  const handleTabSwitch = (tab: "workflows" | "ai-vault") => {
    setPageTab(tab);
    const params = new URLSearchParams(window.location.search);
    if (tab === "ai-vault") {
      params.set("tab", "ai-vault");
      broadcastPageId({
        id: "PG-013-AI",
        name: "Locked AI Prompt Vault",
        category: "Automation",
        description: "Secure executive library prompts and AI model configuration"
      });
    } else {
      params.delete("tab");
      setActiveView("list");
      broadcastPageId({
        id: "PG-013",
        name: "Automations Engine",
        category: "Automation",
        description: "Trigger-based action sequences, smart file routing, and workflows"
      });
    }
    const newSearch = params.toString() ? `?${params.toString()}` : "";
    window.history.replaceState(null, "", `${window.location.pathname}${newSearch}`);
  };

  const [activeView, setActiveView] = useState<"list" | "edit" | "simulate">(() =>
    routeWorkshopMatch.isWorkshopRoute ? "edit" : "list"
  );
  const [workshopWorkflowId, setWorkshopWorkflowId] = useState<number | null>(
    routeWorkshopMatch.workflowId
  );
  const [workshopFocusStepIndex, setWorkshopFocusStepIndex] = useState<number | undefined>(
    undefined
  );
  const [hubSection, setHubSection] = useState<
    "automations" | "history" | "suggest" | "ai-builder" | "templates" | "settings"
  >(() => {
    if (typeof window !== "undefined") {
      const tab = new URLSearchParams(window.location.search).get("tab");
      if (tab === "activity" || tab === "history" || tab === "diagnostics") return "history";
      if (tab === "templates" || tab === "blueprints") return "templates";
    }
    return "automations";
  });
  const [workshopInitialView, setWorkshopInitialView] = useState<"conveyor" | "grid" | undefined>(
    undefined
  );
  const [saveFloorTemplateTarget, setSaveFloorTemplateTarget] =
    useState<FactoryFloorAutomationSummary | null>(null);
  const saveFloorAsTemplateMutation = trpc.automations.blueprintSaveAsTemplate.useMutation();

  // Keep workshop state synced when navigating directly to /automations/new or /automations/:id/edit
  useEffect(() => {
    if (routeWorkshopMatch.isWorkshopRoute) {
      setWorkshopWorkflowId(routeWorkshopMatch.workflowId);
      setActiveView("edit");
      if (routeWorkshopMatch.workflowId === null) {
        setSelectedAutomation(null);
      }
    }
  }, [routeWorkshopMatch.isWorkshopRoute, routeWorkshopMatch.workflowId]);
  const [selectedAutomation, setSelectedAutomation] = useState<Automation | null>(null);
  const [activeStepId, setActiveStepId] = useState<string | null>(null);
  const initialFloorState = useMemo(() => loadPersistedFloorState(), []);
  const [floorStatusFilter, setFloorStatusFilter] = useState<FloorFilterBucket>(
    initialFloorState.statusFilter
  );
  const [searchQuery, setSearchQuery] = useState(initialFloorState.searchQuery);
  const [expandedLineIds, setExpandedLineIds] = useState<number[]>(initialFloorState.expandedIds);
  const [floorPage, setFloorPage] = useState<number>(initialFloorState.currentPage);
  const [buildLauncherOpen, setBuildLauncherOpen] = useState(false);
  const [activityFilterAutomationId, setActivityFilterAutomationId] = useState<number | null>(null);
  const savedScrollYRef = React.useRef<number>(initialFloorState.scrollY);
  const [zoomLevel, setZoomLevel] = useState(100);

  // Persist Factory Floor view state so returning from Workshop, Activity, or external repair restores position
  const persistFloorSnapshot = React.useCallback(
    (overrideScrollY?: number) => {
      try {
        const scrollVal =
          overrideScrollY !== undefined
            ? overrideScrollY
            : typeof window !== "undefined"
              ? window.scrollY
              : savedScrollYRef.current;
        savedScrollYRef.current = scrollVal;
        const payload: PersistedFloorState = {
          statusFilter: floorStatusFilter,
          searchQuery,
          expandedIds: expandedLineIds,
          currentPage: floorPage,
          scrollY: scrollVal,
        };
        sessionStorage.setItem(FLOOR_STATE_STORAGE_KEY, JSON.stringify(payload));
      } catch { }
    },
    [floorStatusFilter, searchQuery, expandedLineIds, floorPage]
  );

  useEffect(() => {
    persistFloorSnapshot(savedScrollYRef.current);
  }, [floorStatusFilter, searchQuery, expandedLineIds, floorPage, persistFloorSnapshot]);

  // Restore scroll position when arriving back on Factory Floor
  useEffect(() => {
    if (activeView === "list" && hubSection === "automations" && pageTab === "workflows") {
      const y = savedScrollYRef.current;
      if (y > 0 && typeof window !== "undefined") {
        const raf = window.requestAnimationFrame(() => {
          window.scrollTo({ top: y, behavior: "auto" });
        });
        return () => window.cancelAnimationFrame(raf);
      }
    }
  }, [activeView, hubSection, pageTab]);

  const handleOpenTemplateInBuilder = (template: HubAutomationTemplate) => {
    const newAuto: Automation = {
      id: `auto-${Date.now()}`,
      name: template.name,
      description: template.description,
      triggerEvent: template.triggerEvent,
      triggerConfig: {
        meetingType: template.triggerConfig?.meetingType || "Any Meeting",
        projectDateSource:
          template.triggerConfig?.projectDateSource || "appointment_date",
        googleReviewUrl:
          template.triggerConfig?.googleReviewUrl ||
          "https://g.page/r/waypoint-advocates/review",
        pastScheduledPolicy:
          template.triggerConfig?.pastScheduledPolicy || "skip_past_steps",
      },
      isActive: false,
      activeRunsCount: 0,
      steps: template.steps.map((s, idx) => ({
        id: `step-${Date.now()}-${idx}`,
        type: s.type,
        title: s.title,
        delayValue: s.delayValue,
        delayUnit: s.delayUnit,
        delayAnchor: s.delayAnchor,
        config: {
          templateId: s.config.templateId,
          templateName: s.config.templateName,
          emailSubject: s.config.emailSubject,
          emailBody: s.config.emailBody,
          fileId: s.config.fileId,
          fileName: s.config.fileName,
          notifyParentByEmail: s.config.notifyParentByEmail ?? true,
          taskTitle: s.config.taskTitle,
          taskPriority: s.config.taskPriority || "high",
          createImmediateTaskWithDueDate:
            s.config.createImmediateTaskWithDueDate ?? true,
          hasCondition: s.config.hasCondition || false,
        },
      })),
    };
    setAutomations((prev) => [newAuto, ...prev]);
    setSelectedAutomation(newAuto);
    setWorkshopWorkflowId(null);
    setWorkshopFocusStepIndex(undefined);
    setHubSection("automations");
    setActiveView("edit");
    setConfiguringTrigger(false);
    setActiveStepId(newAuto.steps[0]?.id || null);
    toast.success(`Loaded "${template.name}" into the Assembly Workshop!`);
  };

  const handleInstallHubTemplate = async (
    template: HubAutomationTemplate,
    activateNow: boolean
  ) => {
    await saveMutation.mutateAsync({
      name: template.name,
      description: template.description,
      triggerEvent: template.triggerEvent,
      isActive: activateNow,
      triggerConfig: {
        meetingType: template.triggerConfig?.meetingType || "Any Meeting",
        projectDateSource:
          template.triggerConfig?.projectDateSource || "appointment_date",
        googleReviewUrl:
          template.triggerConfig?.googleReviewUrl ||
          "https://g.page/r/waypoint-advocates/review",
        pastScheduledPolicy:
          template.triggerConfig?.pastScheduledPolicy || "skip_past_steps",
      },
      steps: template.steps.map((s) => ({
        type: s.type,
        title: s.title,
        delayValue: s.delayValue,
        delayUnit: s.delayUnit,
        delayAnchor: s.delayAnchor,
        config: s.config,
      })),
    });
    toast.success(
      `"${template.name}" added to your Automations as ${activateNow ? "Active" : "a Draft"
      }!`
    );
    setHubSection("automations");
    setActiveView("list");
    refreshAll();
  };

  const handleHubSuggestionSubmit = async (payload: {
    category: string;
    triggerText: string;
    desiredOutcome: string;
  }) => {
    const desc = payload.desiredOutcome
      ? `[${payload.category}] Trigger: ${payload.triggerText} | Actions: ${payload.desiredOutcome}`
      : `[${payload.category}] ${payload.triggerText}`;
    await requestTriggerMutation.mutateAsync({
      description: desc,
      requestedTriggerText: payload.triggerText,
      useCaseCategory: payload.category,
    });
  };

  // Email preview modal state (supports both template preview and custom step override preview)
  const [previewEmailStep, setPreviewEmailStep] = useState<{
    subject: string;
    body: string;
    templateName?: string;
    isCustomOverride?: boolean;
  } | null>(null);
  const [previewTargetName, setPreviewTargetName] = useState("Baaarbra Sheep");

  // Sidebar context triggers & steps configuration
  const [configuringTrigger, setConfiguringTrigger] = useState(false);

  // Request trigger Dialog overlay state
  const [requestTriggerOpen, setRequestTriggerOpen] = useState(false);
  const [newTriggerText, setNewTriggerText] = useState("");
  const [newTriggerCategory, setNewTriggerCategory] = useState("Custom Workflow");

  // Simulator & Run Now state
  const [selectedContactId, setSelectedContactId] = useState<number | null>(3);
  const [isSimulating, setIsSimulating] = useState(false);
  const [simLogs, setSimLogs] = useState<string[]>([]);
  const [simStepPreviews, setSimStepPreviews] = useState<any[]>([]);

  const [runNowTargetAutomation, setRunNowTargetAutomation] = useState<Automation | null>(null);
  const [runNowPreviewSteps, setRunNowPreviewSteps] = useState<any[]>([]);
  const [runNowPreviewLogs, setRunNowPreviewLogs] = useState<string[]>([]);

  useEffect(() => {
    if (contactsList && contactsList.length > 0 && !selectedContactId) {
      setSelectedContactId(contactsList[0].id);
    }
  }, [contactsList, selectedContactId]);

  // Sync state whenever D1 backend returns loaded automations list
  useEffect(() => {
    if (dbAutomations) {
      const mapped: Automation[] = dbAutomations.map((a: any) => ({
        id: String(a.id),
        name: a.name,
        description: a.description || "",
        triggerEvent: a.triggerEvent,
        isActive: Boolean(a.isActive),
        activeRunsCount: Number(a.activeRunsCount ?? 0),
        queuedRunsCount: Number(a.queuedRunsCount ?? 0),
        runningRunsCount: Number(a.runningRunsCount ?? 0),
        completedRunsCount: Number(a.completedRunsCount ?? 0),
        failedRunsCount: Number(a.failedRunsCount ?? 0),
        triggerConfig: a.triggerConfig || {
          meetingType: "Any Meeting",
          googleReviewUrl: "https://g.page/r/waypoint-advocates/review",
          emailTemplateId: "review-request",
          projectDateSource: "appointment_date",
          pastScheduledPolicy: "skip_past_steps",
        },
        steps: (a.steps || []).map((s: any) => ({
          id: String(s.id),
          type: s.type,
          title: s.title,
          delayValue: s.delayValue,
          delayUnit: s.delayUnit,
          delayAnchor: s.delayAnchor,
          config: s.config || {}
        }))
      }));
      // Only real saved automations from this organization (zero client-only showcase ghosts)
      const combined = mapped;
      setAutomations(combined);

      const params = new URLSearchParams(window.location.search);
      const requestedTrigger = params.get("trigger");
      const requestedId = params.get("id");
      if (requestedTrigger && !selectedAutomation) {
        const found = combined.find((m) => m.triggerEvent === requestedTrigger);
        if (found) {
          setSelectedAutomation(found);
          setActiveView("edit");
        }
      } else if (requestedId && !selectedAutomation) {
        const found = combined.find((m) => String(m.id) === requestedId);
        if (found) {
          setSelectedAutomation(found);
          setActiveStepId(found.steps?.[0]?.id || null);
          setActiveView("edit");
        }
      } else if (
        selectedAutomation &&
        !selectedAutomation.id.startsWith("auto-")
      ) {
        const updatedSelection = combined.find(
          (m) => String(m.id) === String(selectedAutomation.id)
        );
        if (updatedSelection && activeView === "list") {
          setSelectedAutomation(updatedSelection);
        }
      }
    }
  }, [dbAutomations]);

  // Detect unsaved changes between selectedAutomation and dbAutomations
  const hasUnsavedChanges = useMemo(() => {
    if (!selectedAutomation) return false;
    if (selectedAutomation.id.startsWith("auto-")) return true;
    const saved = (dbAutomations || []).find(
      (a: any) => String(a.id) === String(selectedAutomation.id)
    );
    if (!saved) return true;
    const normalizeSteps = (steps: any[]) =>
      (steps || []).map((s) => ({
        type: s.type,
        title: s.title,
        delayValue: Number(s.delayValue || 0),
        delayUnit: s.delayUnit,
        delayAnchor: s.delayAnchor,
        config: s.config || {},
      }));
    return (
      saved.name !== selectedAutomation.name ||
      (saved.description || "") !== (selectedAutomation.description || "") ||
      saved.triggerEvent !== selectedAutomation.triggerEvent ||
      JSON.stringify(saved.triggerConfig || {}) !==
      JSON.stringify(selectedAutomation.triggerConfig || {}) ||
      JSON.stringify(normalizeSteps(saved.steps)) !==
      JSON.stringify(normalizeSteps(selectedAutomation.steps))
    );
  }, [selectedAutomation, dbAutomations]);

  const handleToggleActive = async (id: string) => {
    const item = automations.find((a) => a.id === id);
    if (!item) return;

    try {
      const nextActive = !item.isActive;
      setAutomations((prev) =>
        prev.map((a) => (a.id === id ? { ...a, isActive: nextActive } : a))
      );
      if (selectedAutomation?.id === id) {
        setSelectedAutomation({ ...selectedAutomation, isActive: nextActive });
      }
      await saveMutation.mutateAsync({
        id:
          id.startsWith("auto-") || id.startsWith("showcase-")
            ? undefined
            : Number(id),
        name: item.name,
        description: item.description,
        triggerEvent: item.triggerEvent,
        isActive: nextActive,
        triggerConfig: item.triggerConfig,
        steps: item.steps.map((s) => ({
          type: s.type,
          title: s.title,
          delayValue: s.delayValue,
          delayUnit: s.delayUnit,
          delayAnchor: s.delayAnchor,
          config: s.config
        }))
      });
      toast.success(
        nextActive
          ? "Automation activated. Any overdue paused external emails are held for manual confirmation."
          : "Automation paused. New triggers are blocked and pending steps are held."
      );
      refreshAll();
    } catch (err: any) {
      toast.error(err?.message || "Failed to update automation status");
    }
  };

  const handleCreateNew = () => {
    const newAuto: Automation = {
      id: "auto-" + Date.now(),
      name: "New Custom Automation Sequence",
      description: "Custom trigger-based workspace flow builder template.",
      triggerEvent: "",
      isActive: false,
      activeRunsCount: 0,
      triggerConfig: {
        meetingType: "Any Meeting",
        googleReviewUrl: "https://g.page/r/waypoint-advocates/review",
        emailTemplateId: "review-request",
        projectDateSource: "appointment_date",
        pastScheduledPolicy: "skip_past_steps",
      },
      steps: []
    };
    setAutomations([newAuto, ...automations]);
    setSelectedAutomation(newAuto);
    setActiveView("edit");
    setConfiguringTrigger(true);
  };

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      if (id.startsWith("auto-")) {
        setAutomations(automations.filter((a) => a.id !== id));
      } else {
        await deleteMutation.mutateAsync({ id: Number(id) });
      }
      toast.success("Automation deleted. Completed run history has been preserved.");
      refreshAll();
    } catch (err: any) {
      toast.error(err?.message || "Failed to delete automation");
    }
  };

  const handleDuplicate = async (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (id.startsWith("auto-")) {
      toast.error("Save this new draft automation first before duplicating.");
      return;
    }
    await duplicateMutation.mutateAsync({ id: Number(id) });
  };

  const handleSeedStarters = async () => {
    try {
      for (const auto of DEFAULT_AUTOMATIONS) {
        await saveMutation.mutateAsync({
          name: auto.name,
          description: auto.description || "",
          triggerEvent: auto.triggerEvent,
          isActive: false, // Always seed as inactive Draft
          triggerConfig: {
            meetingType: "Any Meeting",
            googleReviewUrl: "https://g.page/r/waypoint-advocates/review",
            emailTemplateId: "review-request",
            projectDateSource: "appointment_date",
            pastScheduledPolicy: "skip_past_steps",
          },
          steps: auto.steps.map((s) => ({
            type: s.type,
            title: s.title,
            delayValue: s.delayValue,
            delayUnit: s.delayUnit,
            delayAnchor: s.delayAnchor,
            config: s.config
          }))
        });
      }
      toast.success("Starter templates seeded as inactive Drafts!");
      refreshAll();
    } catch (err: any) {
      toast.error(err?.message || "Failed to seed templates");
    }
  };

  const handleAddStep = (index: number) => {
    if (!selectedAutomation) return;
    const newStep: AutomationStep = {
      id: "step-" + Date.now(),
      type: "email",
      title: "New Automated Action Step",
      delayValue: 1,
      delayUnit: "days",
      delayAnchor: "after_prev",
      config: {
        templateName: "Advocate Welcome & Calendar Invite",
        templateId: "welcome-email",
        emailSubject: EMAIL_TEMPLATES["welcome-email"].subject,
        emailBody: EMAIL_TEMPLATES["welcome-email"].body,
        taskPriority: "medium",
        createImmediateTaskWithDueDate: true,
        fileId: "102",
        fileName: "IEP Advocacy Intake Questionnaire",
        notifyParentByEmail: false,
        hasCondition: false,
        conditionField: "student_tag",
        conditionOperator: "equals",
        conditionValue: "IEP"
      }
    };
    const stepsCopy = [...selectedAutomation.steps];
    stepsCopy.splice(index, 0, newStep);

    const updatedAuto = { ...selectedAutomation, steps: stepsCopy };
    setSelectedAutomation(updatedAuto);
    setAutomations(automations.map((a) => (a.id === selectedAutomation.id ? updatedAuto : a)));
    setActiveStepId(newStep.id);
    setConfiguringTrigger(false);
    toast.success("Action step added to canvas");
  };

  const handleDeleteStep = (stepId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!selectedAutomation) return;
    const updatedSteps = selectedAutomation.steps.filter((s) => s.id !== stepId);
    const updatedAuto = { ...selectedAutomation, steps: updatedSteps };

    setSelectedAutomation(updatedAuto);
    setAutomations(automations.map((a) => (a.id === selectedAutomation.id ? updatedAuto : a)));
    if (activeStepId === stepId) setActiveStepId(null);
    toast.success("Action step removed");
  };

  const handleUpdateStep = (stepId: string, updates: Partial<AutomationStep>) => {
    if (!selectedAutomation) return;
    const updatedSteps = selectedAutomation.steps.map((s) => {
      if (s.id !== stepId) return s;
      const stepCopy = { ...s, ...updates } as AutomationStep;
      // When switching to 'file', ensure a real template ID is populated if none set
      if (updates.type === "file" && !stepCopy.config.fileId) {
        const firstCatalog = (smartFileCatalog || [])[0] as any;
        stepCopy.config = {
          ...stepCopy.config,
          fileId: firstCatalog ? String(firstCatalog.id) : "102",
          fileName: firstCatalog ? (firstCatalog.name || firstCatalog.title) : "Comprehensive Parent Intake & IEP History Questionnaire",
          notifyParentByEmail: Boolean(stepCopy.config.notifyParentByEmail),
        };
      }
      return stepCopy;
    });

    const updatedAuto = { ...selectedAutomation, steps: updatedSteps };
    setSelectedAutomation(updatedAuto);
    setAutomations(automations.map((a) => (a.id === selectedAutomation.id ? updatedAuto : a)));
  };

  const handleUpdateStepConfig = (stepId: string, configUpdates: any) => {
    if (!selectedAutomation) return;
    const step = selectedAutomation.steps.find((s) => s.id === stepId);
    if (!step) return;
    const updatedStep = {
      ...step,
      config: { ...step.config, ...configUpdates }
    };
    handleUpdateStep(stepId, updatedStep);
  };

  const handleSaveAutomation = async (): Promise<number | null> => {
    if (!selectedAutomation) return null;
    if (!selectedAutomation.triggerEvent) {
      toast.error("Please configure a trigger event before saving");
      return null;
    }

    try {
      const isUnsavedId =
        selectedAutomation.id.startsWith("auto-") ||
        selectedAutomation.id.startsWith("showcase-");
      const result = await saveMutation.mutateAsync({
        id: isUnsavedId ? undefined : Number(selectedAutomation.id),
        name: selectedAutomation.name,
        description: selectedAutomation.description,
        triggerEvent: selectedAutomation.triggerEvent,
        isActive: selectedAutomation.isActive,
        triggerConfig: selectedAutomation.triggerConfig,
        steps: selectedAutomation.steps.map((s) => ({
          type: s.type,
          title: s.title,
          delayValue: s.delayValue,
          delayUnit: s.delayUnit,
          delayAnchor: s.delayAnchor,
          config: s.config
        }))
      });
      toast.success("Automation workflow saved to database!");
      const savedId = Number(result.id);
      if (isUnsavedId) {
        setSelectedAutomation({
          ...selectedAutomation,
          id: String(savedId)
        });
      }
      refreshAll();
      return savedId;
    } catch (err: any) {
      toast.error(err?.message || "Failed to save automation to database");
      return null;
    }
  };

  // Run tRPC server-side simulation sandbox on the SPECIFIC selected automation
  const startSimulation = async (overrideAutomationId?: number) => {
    if (!selectedAutomation) return;
    if (!selectedAutomation.triggerEvent) {
      toast.error("Trigger event must be set to simulate");
      return;
    }
    const targetAutoId =
      overrideAutomationId ??
      (selectedAutomation.id.startsWith("auto-") ? undefined : Number(selectedAutomation.id));

    if (!targetAutoId) {
      toast.error("Please save this new draft automation first so Test Run can evaluate it.");
      return;
    }

    setIsSimulating(true);
    setSimStepPreviews([]);
    setSimLogs([`[${new Date().toLocaleTimeString()}] 🚀 Running safe dry-run on Automation #${targetAutoId} (${selectedAutomation.name})...`]);

    try {
      const res = await simulateMutation.mutateAsync({
        automationId: targetAutoId,
        triggerEvent: selectedAutomation.triggerEvent,
        contactId: selectedContactId || 3,
        dryRun: true
      });

      if (res && res.logs) {
        setSimLogs(res.logs.map((log: string) => `[${new Date().toLocaleTimeString()}] ${log}`));
      }
      if (res && Array.isArray((res as any).simulationSteps)) {
        setSimStepPreviews((res as any).simulationSteps);
      }
      setIsSimulating(false);
      refreshAll();
    } catch (err: any) {
      setSimLogs((logs) => [
        ...logs,
        `[${new Date().toLocaleTimeString()}] ❌ Simulation error: ${err?.message || String(err)}`
      ]);
      setIsSimulating(false);
    }
  };

  const handleSaveAndTest = async () => {
    const savedId = await handleSaveAutomation();
    if (savedId) {
      await startSimulation(savedId);
    }
  };

  const handlePreviewManualRun = async () => {
    if (!runNowTargetAutomation || !selectedContactId) return;
    const autoId = Number(runNowTargetAutomation.id);
    if (!Number.isFinite(autoId)) {
      toast.error("Save this automation before running it.");
      return;
    }
    try {
      const res = await runNowMutation.mutateAsync({
        automationId: autoId,
        contactId: selectedContactId,
        dryRun: true,
      });
      setRunNowPreviewSteps((res as any).simulationSteps || []);
      setRunNowPreviewLogs(res.logs || []);
      toast.success("Action preview generated (0 live changes made).");
    } catch (err: any) {
      toast.error(err?.message || "Failed to preview manual automation");
    }
  };

  const handleExecuteManualRunLive = async () => {
    if (!runNowTargetAutomation || !selectedContactId) return;
    const autoId = Number(runNowTargetAutomation.id);
    if (!Number.isFinite(autoId)) {
      toast.error("Save this automation before running it.");
      return;
    }
    try {
      const res = await runNowMutation.mutateAsync({
        automationId: autoId,
        contactId: selectedContactId,
        dryRun: false,
      });
      setRunNowPreviewLogs(res.logs || []);
      toast.success(`Manual automation executed (${res.status})!`);
      refreshAll();
      setRunNowTargetAutomation(null);
    } catch (err: any) {
      toast.error(err?.message || "Failed to execute manual automation");
    }
  };

  const handleSubmitTriggerRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTriggerText.trim()) return;
    await requestTriggerMutation.mutateAsync({
      description: `[${newTriggerCategory}] ${newTriggerText.trim()}`,
      requestedTriggerText: newTriggerText.trim(),
      useCaseCategory: newTriggerCategory,
    });
    setNewTriggerText("");
    setRequestTriggerOpen(false);
  };

  const getTriggerLabel = (id: string) => {
    return TRIGGER_OPTIONS.find((t) => t.id === id)?.label || id;
  };

  // Phase 1 Factory Floor handlers
  const canEditAutomations = factoryFloorData?.canEdit ?? true;

  const activeNavSection: FactoryNavSection =
    activeView === "edit" || activeView === "simulate"
      ? "workshop"
      : hubSection === "history"
        ? "activity"
        : hubSection === "templates" || hubSection === "suggest" || hubSection === "ai-builder"
          ? "templates"
          : hubSection === "settings"
            ? "settings"
            : "factory-floor";

  const handleSelectNav = (nav: FactoryNavSection) => {
    if (activeView === "list" && hubSection === "automations") {
      persistFloorSnapshot(typeof window !== "undefined" ? window.scrollY : 0);
    }
    handleTabSwitch("workflows");
    if (nav === "factory-floor") {
      setHubSection("automations");
      setActiveView("list");
      if (location !== "/automations") setLocation("/automations");
      return;
    }
    if (nav === "activity") {
      setHubSection("history");
      setActiveView("list");
      if (location !== "/automations") setLocation("/automations");
      return;
    }
    if (nav === "templates") {
      setHubSection("templates");
      setActiveView("list");
      if (location !== "/automations") setLocation("/automations");
      return;
    }
    if (nav === "settings") {
      setHubSection("settings");
      setActiveView("list");
      if (location !== "/automations") setLocation("/automations");
      return;
    }
    if (nav === "workshop") {
      const target = selectedAutomation || automations[0] || null;
      if (target) {
        const numericId = Number(target.id);
        setSelectedAutomation(target);
        setWorkshopWorkflowId(Number.isFinite(numericId) ? numericId : null);
        setWorkshopFocusStepIndex(undefined);
        setConfiguringTrigger(false);
        setActiveView("edit");
        if (Number.isFinite(numericId)) {
          setLocation(`/automations/${numericId}/edit`);
        }
      } else {
        setWorkshopWorkflowId(null);
        setWorkshopFocusStepIndex(undefined);
        setActiveView("edit");
        setLocation("/automations/new");
      }
    }
  };

  const handleOpenLineInWorkshop = (
    item: FactoryFloorAutomationSummary,
    focusStepIndex?: number
  ) => {
    persistFloorSnapshot(typeof window !== "undefined" ? window.scrollY : 0);
    const matching = automations.find((a) => Number(a.id) === Number(item.id));
    const resolved: Automation = matching || {
      id: String(item.id),
      name: item.name,
      description: item.description,
      triggerEvent: item.triggerEvent,
      isActive: item.isActive,
      activeRunsCount: item.activeRunsCount,
      triggerConfig: (item.triggerConfig || undefined) as any,
      steps: (item.steps || []).map((s, idx) => ({
        id: String(s.id ?? `step-${item.id}-${idx}`),
        type: (s.type as "email" | "task" | "file") || "task",
        title: s.title,
        delayValue: Number(s.delayValue ?? 0),
        delayUnit: (s.delayUnit as any) || "days",
        delayAnchor: (s.delayAnchor as any) || "after_trigger",
        config: s.config || {},
      })),
    };
    setSelectedAutomation(resolved);
    setWorkshopWorkflowId(item.id);
    setWorkshopFocusStepIndex(focusStepIndex);
    setActiveView("edit");
    setLocation(`/automations/${item.id}/edit`);
  };

  const handleViewLineActivity = (item: FactoryFloorAutomationSummary) => {
    persistFloorSnapshot(typeof window !== "undefined" ? window.scrollY : 0);
    setActivityFilterAutomationId(item.id);
    setHubSection("history");
    setActiveView("list");
  };

  const handleRepairFloorIssue = (
    item: FactoryFloorAutomationSummary,
    issue: AutomationMaintenanceIssue
  ) => {
    persistFloorSnapshot(typeof window !== "undefined" ? window.scrollY : 0);
    if (issue.actionType === "navigate" && issue.actionHref) {
      setLocation(issue.actionHref);
      return;
    }
    if (issue.actionType === "open_activity") {
      handleViewLineActivity(item);
      return;
    }
    if (issue.actionType === "open_settings") {
      setHubSection("settings");
      setActiveView("list");
      return;
    }
    // open_workshop
    const focusIdx =
      issue.code === "invalid_trigger" || issue.code === "missing_date_source"
        ? -1
        : issue.stepIndex;
    handleOpenLineInWorkshop(item, focusIdx);
  };

  const handleToggleFloorPauseResume = async (item: FactoryFloorAutomationSummary) => {
    const nextActive = !item.isActive;
    try {
      await toggleActiveMutation.mutateAsync({ id: item.id, isActive: nextActive });
      toast.success(
        nextActive
          ? `"${item.name}" is now enabled.`
          : `"${item.name}" paused. Queued steps are safely held.`
      );
      refreshAll();
    } catch (err: any) {
      toast.error(err?.message || "Could not update automation status.");
    }
  };

  const handleRenameFloorAutomation = async (id: number, newName: string) => {
    try {
      await renameMutation.mutateAsync({ id, name: newName });
      toast.success("Automation renamed.");
      refreshAll();
    } catch (err: any) {
      toast.error(err?.message || "Failed to rename automation.");
      throw err;
    }
  };

  const handleArchiveFloorAutomation = async (item: FactoryFloorAutomationSummary) => {
    const nextArchived = item.configState !== "archived";
    try {
      await archiveMutation.mutateAsync({ id: item.id, archived: nextArchived });
      toast.success(
        nextArchived
          ? `"${item.name}" archived.`
          : `"${item.name}" restored from archive.`
      );
      refreshAll();
    } catch (err: any) {
      toast.error(err?.message || "Failed to update archive state.");
    }
  };

  const handleSaveFloorAsTemplate = (item: FactoryFloorAutomationSummary) => {
    setSaveFloorTemplateTarget(item);
  };

  const handleDeleteFloorAutomation = async (id: number) => {
    try {
      await deleteMutation.mutateAsync({ id });
      setExpandedLineIds((prev) => prev.filter((x) => x !== id));
      if (selectedAutomation && Number(selectedAutomation.id) === id) {
        setSelectedAutomation(null);
      }
      toast.success("Automation deleted. Completed execution history has been preserved.");
      refreshAll();
    } catch (err: any) {
      toast.error(err?.message || "Failed to delete automation.");
      throw err;
    }
  };

  const handleToggleExpandLine = (id: number) => {
    setExpandedLineIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const filteredActivityRuns = useMemo(() => {
    const all = automationRuns || [];
    if (activityFilterAutomationId === null) return all;
    return all.filter((r: any) => Number(r.automationId) === activityFilterAutomationId);
  }, [automationRuns, activityFilterAutomationId]);

  const filteredActivityJobs = useMemo(() => {
    const all = automationJobs || [];
    if (activityFilterAutomationId === null) return all;
    return all.filter((j: any) => Number(j.automationId) === activityFilterAutomationId);
  }, [automationJobs, activityFilterAutomationId]);

  const filteredActivityAutomationName = useMemo(() => {
    if (activityFilterAutomationId === null) return null;
    const match = (factoryFloorData?.automations || []).find(
      (a) => a.id === activityFilterAutomationId
    );
    return match?.name || `Automation #${activityFilterAutomationId}`;
  }, [activityFilterAutomationId, factoryFloorData]);

  if (pageTab === "ai-vault") {
    return (
      <ScopedErrorBoundary moduleName="Waypoint AI Prompt Library">
        <div className="aw-shell text-[#e6ecf5]">
          <AiPromptVault
            onUnlockChange={(unlocked) => setIsVaultUnlocked(unlocked)}
            onSwitchToWorkflows={() => handleTabSwitch("workflows")}
          />
        </div>
      </ScopedErrorBoundary>
    );
  }

  // ── PHASE 2: DEDICATED ASSEMBLY WORKSHOP EXPERIENCE (PG-013-WS) ──
  if (activeView === "edit") {
    const fallbackRec =
      workshopWorkflowId != null
        ? (factoryFloorData?.automations || []).find((a) => a.id === workshopWorkflowId) ||
        (selectedAutomation && Number(selectedAutomation.id) === workshopWorkflowId
          ? {
            id: Number(selectedAutomation.id),
            name: selectedAutomation.name,
            description: selectedAutomation.description,
            triggerEvent: selectedAutomation.triggerEvent,
            isActive: selectedAutomation.isActive,
            triggerConfig: selectedAutomation.triggerConfig as any,
            steps: selectedAutomation.steps,
          }
          : null)
        : selectedAutomation
          ? {
            id: Number.isFinite(Number(selectedAutomation.id))
              ? Number(selectedAutomation.id)
              : undefined,
            name: selectedAutomation.name,
            description: selectedAutomation.description,
            triggerEvent: selectedAutomation.triggerEvent,
            isActive: selectedAutomation.isActive,
            triggerConfig: selectedAutomation.triggerConfig as any,
            steps: selectedAutomation.steps,
          }
          : null;

    return (
      <ScopedErrorBoundary moduleName="Assembly Workshop">
        <AssemblyWorkshopWorkspace
          workflowId={workshopWorkflowId}
          fallbackAutomation={fallbackRec}
          initialFocusStepIndex={workshopFocusStepIndex}
          initialEditorView={workshopInitialView}
          contactsList={(contactsList as any[]) || []}
          onSelectNav={handleSelectNav}
          onBackToFactoryFloor={() => {
            setActiveView("list");
            setHubSection("automations");
            setLocation("/automations");
            refreshAll();
          }}
          onNavigateRepairHref={(href) => setLocation(href)}
          onWorkflowSavedOrPublished={(savedId) => {
            setWorkshopWorkflowId(savedId);
            refreshAll();
            if (location === "/automations/new") {
              setLocation(`/automations/${savedId}/edit`);
            }
          }}
        />
      </ScopedErrorBoundary>
    );
  }

  // ── PHASE 4: ACTIVITY & DIAGNOSTICS CONTROL ROOM (`PG-013-ACT`) ──
  if (activeView === "list" && hubSection === "history") {
    return (
      <ScopedErrorBoundary moduleName="Activity & Diagnostics">
        <ActivityDiagnosticsWorkspace
          initialAutomationIdFilter={activityFilterAutomationId}
          onClearAutomationFilter={() => setActivityFilterAutomationId(null)}
          onSelectNav={handleSelectNav}
          onOpenWorkflow={(autoId) => {
            setWorkshopWorkflowId(autoId);
            setWorkshopFocusStepIndex(undefined);
            setWorkshopInitialView(undefined);
            setActiveView("edit");
            setLocation(`/automations/${autoId}/edit`);
          }}
          onNavigateHref={(href) => setLocation(href)}
        />
      </ScopedErrorBoundary>
    );
  }

  // ── PHASE 5: AUTOMATION TEMPLATES — THE BLUEPRINT ARCHIVE (`PG-013-TPL`) ──
  if (activeView === "list" && hubSection === "templates") {
    return (
      <ScopedErrorBoundary moduleName="Automation Templates · Blueprint Archive">
        <BlueprintArchiveWorkspace
          onSelectNav={handleSelectNav}
          onOpenWorkshopDraft={(autoId, preferredView) => {
            setWorkshopWorkflowId(autoId);
            setWorkshopFocusStepIndex(undefined);
            setWorkshopInitialView(preferredView);
            setActiveView("edit");
            setLocation(`/automations/${autoId}/edit`);
            refreshAll();
          }}
          onNavigateHref={(href) => setLocation(href)}
          onOpenSuggestAutomation={() => setHubSection("suggest")}
        />
      </ScopedErrorBoundary>
    );
  }

  return (
    <ScopedErrorBoundary moduleName="Automations Engine">
      <div className="af-stage">
        <div className="af-backdrop" aria-hidden="true" />
        <div className="af-backdrop-veil" aria-hidden="true" />

        <div className="af-bay-shell">
          {/* ─── PHASE 1 HEADER & PRIMARY NAVIGATION RAIL ─── */}
          <FactoryFloorHeaderAndNav
            activeNav={activeNavSection}
            onSelectNav={handleSelectNav}
            canEdit={canEditAutomations}
            onOpenBuildLauncher={() => setBuildLauncherOpen(true)}
          />

          {/* ── DESTINATION 1: FACTORY FLOOR (PHASE 1 DEFAULT VIEW) ── */}
          {activeView === "list" && hubSection === "automations" && (
            <FactoryFloorWorkspace
              automations={factoryFloorData?.automations || []}
              counts={
                factoryFloorData?.counts || {
                  all: 0,
                  running: 0,
                  draft: 0,
                  paused: 0,
                  needsAttention: 0,
                  archived: 0,
                }
              }
              todaySummary={
                factoryFloorData?.todaySummary || {
                  successfulRuns: 0,
                  failedRuns: 0,
                  timezone: "America/New_York",
                  dateLabel: "",
                }
              }
              canEdit={canEditAutomations}
              isLoading={isFloorLoading}
              errorMessage={factoryFloorError?.message || null}
              onRetryLoad={() => refetchFloor()}
              statusFilter={floorStatusFilter}
              onStatusFilterChange={setFloorStatusFilter}
              searchQuery={searchQuery}
              onSearchQueryChange={setSearchQuery}
              expandedIds={expandedLineIds}
              onToggleExpand={handleToggleExpandLine}
              currentPage={floorPage}
              onPageChange={setFloorPage}
              buildModalOpen={buildLauncherOpen}
              onBuildModalOpenChange={setBuildLauncherOpen}
              onBuildWithCrofty={() => {
                persistFloorSnapshot(typeof window !== "undefined" ? window.scrollY : 0);
                setHubSection("ai-builder");
                setActiveView("list");
              }}
              onStartFromTemplate={() => {
                persistFloorSnapshot(typeof window !== "undefined" ? window.scrollY : 0);
                setHubSection("templates");
                setActiveView("list");
              }}
              onBuildFromScratch={() => {
                persistFloorSnapshot(typeof window !== "undefined" ? window.scrollY : 0);
                setSelectedAutomation(null);
                setWorkshopWorkflowId(null);
                setWorkshopFocusStepIndex(undefined);
                setActiveView("edit");
                setLocation("/automations/new");
              }}
              onOpenWorkshop={handleOpenLineInWorkshop}
              onViewActivity={handleViewLineActivity}
              onRepairIssue={handleRepairFloorIssue}
              onTogglePauseResume={handleToggleFloorPauseResume}
              onRename={handleRenameFloorAutomation}
              onDuplicate={(item) => duplicateMutation.mutate({ id: item.id })}
              onArchiveToggle={handleArchiveFloorAutomation}
              onSaveAsTemplate={handleSaveFloorAsTemplate}
              onDelete={handleDeleteFloorAutomation}
            />
          )}

          {/* ── NON-FLOOR DESTINATIONS (EXISTING FUNCTIONALITY PRESERVED FOR PHASES 2–6) ── */}
          {(activeView !== "list" || hubSection !== "automations") && (
            <div className="af-bay-frame space-y-6">
              {/* ── ACTIVITY & DIAGNOSTICS (SUPERSEDED BY PHASE 4 CONTROL ROOM ABOVE) ── */}
              {activeView === "list" && (hubSection as string) === "history" && (
                <div className="space-y-4">
                  {activityFilterAutomationId !== null && (
                    <div className="af-metal-plate px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-2 text-[#f3ece0]">
                        <History className="w-4 h-4 text-[#dfc078]" />
                        <span>
                          Showing activity filtered to{" "}
                          <strong className="text-[#fff4d4]">
                            {filteredActivityAutomationName}
                          </strong>
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setActivityFilterAutomationId(null)}
                          className="af-navy-btn text-xs py-1.5 px-3"
                        >
                          Show all activity
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSelectNav("factory-floor")}
                          className="af-brass-btn text-xs py-1.5 px-3"
                        >
                          Back to Factory Floor
                        </button>
                      </div>
                    </div>
                  )}

                  <AutomationHistorySection
                    stats={automationStats}
                    automationRuns={filteredActivityRuns}
                    automationJobs={filteredActivityJobs}
                    onRefresh={refreshAll}
                    onProcessDueJobs={() => processDueJobsMutation.mutate({ limit: 50 })}
                    isProcessingJobs={processDueJobsMutation.isPending}
                    onRetryRun={(runId) =>
                      retryRunMutation.mutate({ runId, clearFailureFlags: true })
                    }
                    onCancelRun={(runId) =>
                      cancelRunMutation.mutate({ runId, reason: "Canceled by staff from PG-013" })
                    }
                    onCancelJob={(jobId) =>
                      cancelJobMutation.mutate({ jobId, reason: "Step canceled by staff from PG-013" })
                    }
                    onResolveHeldJob={(jobId, action) =>
                      resolveHeldJobMutation.mutate({ jobId, action })
                    }
                    isBusy={
                      retryRunMutation.isPending ||
                      cancelRunMutation.isPending ||
                      cancelJobMutation.isPending ||
                      resolveHeldJobMutation.isPending
                    }
                  />
                </div>
              )}

              {/* ── SUGGEST AN AUTOMATION (PRESERVED) ── */}
              {activeView === "list" && hubSection === "suggest" && (
                <SuggestAutomationSection
                  triggerRequests={triggerRequests || []}
                  onSubmitSuggestion={handleHubSuggestionSubmit}
                  isSubmitting={requestTriggerMutation.isPending}
                  onOpenTemplateInBuilder={handleOpenTemplateInBuilder}
                  onInstallTemplate={handleInstallHubTemplate}
                />
              )}

              {/* ── BUILD WITH CROFTY / GUIDED DRAFT COMPOSER (PRESERVED) ── */}
              {activeView === "list" && hubSection === "ai-builder" && (
                <BuildAutomationWithAiSection
                  onOpenInBuilder={handleOpenTemplateInBuilder}
                  onSaveGenerated={handleInstallHubTemplate}
                  isSaving={saveMutation.isPending}
                />
              )}

              {/* ── TEMPLATES (PRESERVED) ── */}
              {activeView === "list" && hubSection === "templates" && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setHubSection("suggest")}
                      className="af-navy-btn text-xs"
                    >
                      <Lightbulb className="w-3.5 h-3.5 text-[#dfc078]" />
                      <span>Suggest an automation</span>
                    </button>
                  </div>
                  <PreMadeTemplatesSection
                    onOpenInBuilder={handleOpenTemplateInBuilder}
                    onInstallTemplate={handleInstallHubTemplate}
                    isSaving={saveMutation.isPending}
                  />
                </div>
              )}

              {/* ── SETTINGS & SAFEGUARDS BRIDGE (PRESERVED UNTIL PHASE 6) ── */}
              {activeView === "list" && hubSection === "settings" && (
                <SettingsSafeguardsBridge
                  connections={factoryFloorData?.connections}
                  businessTimeZone={factoryFloorData?.businessTimeZone || "America/New_York"}
                  canEdit={canEditAutomations}
                  isProcessingJobs={processDueJobsMutation.isPending}
                  onProcessDueJobs={() => processDueJobsMutation.mutate({ limit: 50 })}
                  onNavigate={(href) => {
                    persistFloorSnapshot(savedScrollYRef.current);
                    setLocation(href);
                  }}
                  onOpenPromptVault={() => handleTabSwitch("ai-vault")}
                />
              )}

              {/* ── ASSEMBLY WORKSHOP EMPTY SELECTION EXPERIENCE (NO DEAD CLICK) ── */}
              {(activeView as string) === "edit" && !selectedAutomation && (
                <div className="af-metal-plate p-10 text-center space-y-4 max-w-xl mx-auto my-6">
                  <h2 className="font-serif text-xl font-semibold text-[#f5efe0]">
                    Select a production line to open in the Assembly Workshop
                  </h2>
                  <p className="text-xs text-[#b8c6db]">
                    Choose an existing automation below or start building a new line from scratch.
                  </p>
                  {automations.length > 0 && (
                    <div className="max-w-sm mx-auto">
                      <select
                        aria-label="Choose an automation to edit"
                        defaultValue=""
                        onChange={(e) => {
                          const found = automations.find((a) => a.id === e.target.value);
                          if (found) {
                            setSelectedAutomation(found);
                            setConfiguringTrigger(false);
                          }
                        }}
                        className="w-full aw-input p-2.5 text-xs"
                      >
                        <option value="" disabled>
                          Select a saved automation...
                        </option>
                        {automations.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name} ({a.isActive ? "Enabled" : "Draft / Paused"})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => handleSelectNav("factory-floor")}
                      className="af-navy-btn text-xs"
                    >
                      Back to Factory Floor
                    </button>
                    {canEditAutomations && (
                      <button
                        type="button"
                        onClick={handleCreateNew}
                        className="af-brass-btn text-xs px-4 py-2"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Build from scratch</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* ── VIEW 2: ASSEMBLY WORKSHOP BUILDER & CONFIG CHASSIS (PRESERVED FOR PHASE 2) ── */}
              {(activeView as string) === "edit" && selectedAutomation && (
                <div className="space-y-5">
                  {/* Workshop Workflow Selector Bar (lets user switch lines directly inside Workshop) */}
                  {automations.length > 1 && (
                    <div className="af-metal-plate px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-2.5">
                        <span className="text-[#c8a258] font-mono uppercase tracking-wider text-[10px]">
                          Assembly Workshop · Editing Line
                        </span>
                        <select
                          aria-label="Switch automation in workshop"
                          value={selectedAutomation.id}
                          onChange={(e) => {
                            const next = automations.find((a) => a.id === e.target.value);
                            if (next) {
                              setSelectedAutomation(next);
                              setActiveStepId(next.steps[0]?.id || null);
                              setConfiguringTrigger(false);
                            }
                          }}
                          className="aw-input py-1 px-2.5 text-xs max-w-xs"
                        >
                          {automations.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleSelectNav("factory-floor")}
                        className="text-xs font-semibold text-[#e8ca85] hover:underline cursor-pointer"
                      >
                        ← Return to Factory Floor
                      </button>
                    </div>
                  )}
                  {/* Builder Top Gantry Control Bar */}
                  <div className="aw-machine-panel flex flex-wrap items-center justify-between gap-3 p-3.5 md:px-5">
                    <div className="flex flex-wrap items-center gap-3 min-w-0">
                      <button
                        onClick={() => {
                          setActiveView("list");
                          setSelectedAutomation(null);
                          setActiveStepId(null);
                        }}
                        className="aw-btn-steel h-8 w-8 rounded-lg flex items-center justify-center text-[#b7c8e0] hover:text-[#FFF4D4] cursor-pointer shrink-0"
                        title="Back to Dashboard"
                      >
                        <ChevronRight className="h-4 w-4 transform rotate-180" />
                      </button>
                      <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                        <input
                          type="text"
                          value={selectedAutomation.name}
                          onChange={(e) => {
                            const updated = { ...selectedAutomation, name: e.target.value };
                            setSelectedAutomation(updated);
                            setAutomations(
                              automations.map((a) =>
                                a.id === selectedAutomation.id ? updated : a
                              )
                            );
                          }}
                          className="bg-transparent border-0 font-serif font-bold text-sm md:text-base text-[#F7EEDB] focus:ring-0 focus:outline-none p-0 w-48 md:w-72"
                        />
                        <Badge className="bg-[#122444] text-[#e6cb90] border border-[#c5a059]/35 text-[9px] uppercase tracking-wider font-mono">
                          {getTriggerLabel(selectedAutomation.triggerEvent) || "Trigger Pending"}
                        </Badge>
                        {hasUnsavedChanges && (
                          <Badge className="bg-rose-950/75 text-rose-200 border border-rose-400/40 text-[9px] uppercase tracking-wider font-mono">
                            Unsaved Changes
                          </Badge>
                        )}
                      </div>

                      {/* Copyable Automation ID pill for linking from Workflow Designer Monorail */}
                      {!selectedAutomation.id.startsWith("auto-") && !selectedAutomation.id.startsWith("showcase-") ? (
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(String(selectedAutomation.id)).catch(() => { });
                            toast.success(`Copied Automation ID #${selectedAutomation.id} — paste into Monorail to link.`);
                          }}
                          title="Click to copy Automation ID for linking in Workflow Designer Monorail"
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#1a1438] hover:bg-[#271d52] border border-[#a78bfa]/45 text-[11px] font-mono text-[#e2d8fe] cursor-pointer shrink-0 transition-colors"
                        >
                          <Copy className="w-3 h-3 text-[#c4b5fd]" />
                          <span>ID #{selectedAutomation.id}</span>
                        </button>
                      ) : (
                        <span className="text-[10px] font-mono text-[#90a7c7] px-2 py-0.5 rounded bg-[#030b1d] border border-[#24395c] shrink-0">
                          Save to assign ID
                        </span>
                      )}

                      {/* Active switch */}
                      <div className="h-4 w-px bg-[#203456] mx-1" />
                      <label className="relative inline-flex items-center cursor-pointer scale-90">
                        <input
                          type="checkbox"
                          checked={selectedAutomation.isActive}
                          onChange={() => {
                            const updated = {
                              ...selectedAutomation,
                              isActive: !selectedAutomation.isActive,
                            };
                            setSelectedAutomation(updated);
                            setAutomations(
                              automations.map((a) =>
                                a.id === selectedAutomation.id ? updated : a
                              )
                            );
                          }}
                          className="sr-only peer"
                        />
                        <div className="w-9 h-5 bg-[#030a1a] border border-[#2a4066] peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-[#7b93b5] peer-checked:after:bg-[#e5c681] after:border-[#1c2f4f] after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#2c2414] peer-checked:border-[#c5a059]/60"></div>
                        <span className="text-[10px] text-[#cad6e8] ml-2 font-bold uppercase tracking-wider">
                          {selectedAutomation.isActive ? "Active" : "Draft / Paused"}
                        </span>
                      </label>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {selectedAutomation.triggerEvent === "manual_trigger" && (
                        <Button
                          variant="outline"
                          onClick={() => {
                            setRunNowTargetAutomation(selectedAutomation);
                            setRunNowPreviewSteps([]);
                            setRunNowPreviewLogs([]);
                          }}
                          className="aw-btn-steel-active text-xs h-9 px-3.5 font-bold cursor-pointer"
                        >
                          <Play className="h-3.5 w-3.5 mr-1.5 fill-[#e5c681] text-[#e5c681]" /> Run Now
                        </Button>
                      )}
                      <Button
                        variant="outline"
                        onClick={() => handleDuplicate(selectedAutomation.id)}
                        disabled={selectedAutomation.id.startsWith("auto-")}
                        className="aw-btn-steel text-xs h-9 px-3 cursor-pointer"
                        title="Duplicate as inactive draft"
                      >
                        <Copy className="h-3.5 w-3.5 mr-1.5" /> Duplicate
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() => {
                          setSimLogs([]);
                          setSimStepPreviews([]);
                          setIsSimulating(false);
                          setActiveView("simulate");
                        }}
                        className="aw-btn-steel text-xs h-9 px-3.5 cursor-pointer"
                        disabled={!selectedAutomation.steps.length}
                        title="Safe dry-run on this automation (works on Draft & Paused without activating)"
                      >
                        <Play className="h-3.5 w-3.5 mr-1.5 fill-[#93c5fd] text-[#93c5fd]" /> Test Run
                      </Button>
                      <Button
                        onClick={handleSaveAutomation}
                        className="aw-btn-steel-active text-xs h-9 px-4 font-bold cursor-pointer"
                      >
                        Save
                      </Button>
                      <Button
                        onClick={async () => {
                          const updated = { ...selectedAutomation, isActive: true };
                          setSelectedAutomation(updated);
                          await saveMutation.mutateAsync({
                            id: selectedAutomation.id.startsWith("auto-")
                              ? undefined
                              : Number(selectedAutomation.id),
                            name: selectedAutomation.name,
                            description: selectedAutomation.description,
                            triggerEvent: selectedAutomation.triggerEvent,
                            isActive: true,
                            triggerConfig: selectedAutomation.triggerConfig,
                            steps: selectedAutomation.steps.map((s) => ({
                              type: s.type,
                              title: s.title,
                              delayValue: s.delayValue,
                              delayUnit: s.delayUnit,
                              delayAnchor: s.delayAnchor,
                              config: s.config,
                            })),
                          });
                          toast.success(
                            `Automation published & activated! Past-due step policy: ${selectedAutomation.triggerConfig?.pastScheduledPolicy ===
                              "run_immediately"
                              ? "Execute past-due steps immediately"
                              : "Skip past-due steps; run future steps"
                            }`
                          );
                          refreshAll();
                        }}
                        className="aw-btn-gold text-xs h-9 px-4 font-bold cursor-pointer"
                      >
                        Save &amp; Activate
                      </Button>
                    </div>
                  </div>

                  {/* Pre-Activation Past-Scheduled-Time Behavior Notice */}
                  <div className="aw-machine-panel-sub px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#b8c6db]">
                    <div className="flex items-center gap-2">
                      <Info className="h-4 w-4 text-[#d4b068] shrink-0" />
                      <span>
                        <strong className="text-[#F6EBD4]">When a scheduled time is already past:</strong>{" "}
                        {selectedAutomation.triggerConfig?.pastScheduledPolicy === "run_immediately"
                          ? "Past-due relative steps will execute immediately upon booking (configured in Trigger Settings)."
                          : "Past-due relative steps (e.g., 7 days before a session booked 2 days out) are safely skipped while remaining future steps still run."}
                      </span>
                    </div>
                    <span className="font-mono text-[10px] text-[#e5cb90]">
                      Historical events are never replayed on rollout.
                    </span>
                  </div>

                  {/* Split layout: Automation Works Conveyor Floor vs Step Settings Chassis */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    {/* Canvas Board Area — Photorealistic Automation Works Conveyor Floor (Left 8 Cols) */}
                    <div className="lg:col-span-8 aw-factory-canvas min-h-[600px] relative flex flex-col justify-between">
                      {/* Overhead Factory Gantry Banner Bar */}
                      <div className="aw-canvas-gantry px-5 py-3 flex flex-wrap items-center justify-between gap-2">
                        <div className="aw-gantry-plaque py-1.5 px-5">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${selectedAutomation.isActive
                              ? "bg-[#34D399] shadow-[0_0_8px_rgba(52,211,153,0.85)]"
                              : "bg-[#93c5fd] shadow-[0_0_8px_rgba(147,197,253,0.75)]"
                              }`}
                          />
                          <span className="text-[11px] font-mono uppercase tracking-[0.16em] text-[#f3e3bf] font-semibold truncate">
                            {selectedAutomation.isActive ? "Automation Works · Active Line" : "Automation Works · Draft Line"}
                          </span>
                        </div>
                        <span className="text-[10px] font-mono uppercase tracking-widest text-[#b2c5df]">
                          {selectedAutomation.steps.length + 1} Stations · Click any block to configure
                        </span>
                      </div>

                      <div
                        className="flex-1 flex flex-col justify-start px-4 sm:px-6 pt-6 pb-16 space-y-6 relative transition-transform duration-150"
                        style={{
                          transform: zoomLevel !== 100 ? `scale(${zoomLevel / 100})` : undefined,
                          transformOrigin: "top center",
                        }}
                      >
                        {(() => {
                          type ConveyorItem =
                            | { kind: "trigger" }
                            | { kind: "step"; step: AutomationStep; idx: number }
                            | { kind: "end" };

                          const items: ConveyorItem[] = [
                            { kind: "trigger" },
                            ...selectedAutomation.steps.map((step, idx) => ({
                              kind: "step" as const,
                              step,
                              idx,
                            })),
                            { kind: "end" },
                          ];

                          // Group into responsive horizontal conveyor decks (up to 3 modules per roller track, zero horizontal scroll)
                          const decks: ConveyorItem[][] = [];
                          for (let i = 0; i < items.length; i += 3) {
                            decks.push(items.slice(i, i + 3));
                          }

                          return (
                            <>
                              {decks.map((deck, deckIdx) => (
                                <div key={deckIdx} className="w-full flex flex-col">
                                  {/* Horizontal Row of Photorealistic 3D Hardware Stations on this Conveyor Deck */}
                                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end px-1 sm:px-2">
                                    {deck.map((item) => {
                                      if (item.kind === "trigger") {
                                        const hasTrig = Boolean(selectedAutomation.triggerEvent);
                                        return (
                                          <div key="trigger-station" className="flex flex-col items-center min-w-0">
                                            <div className="aw-station-plaque">
                                              <span className="text-[#93c5fd]">01</span>
                                              <span>Trigger</span>
                                            </div>
                                            <div className="aw-station-strut" aria-hidden="true" />
                                            <div className="w-full flex items-center gap-1.5">
                                              <div
                                                onClick={() => {
                                                  setConfiguringTrigger(true);
                                                  setActiveStepId(null);
                                                }}
                                                className={`aw-module-block flex-1 min-w-0 p-3.5 cursor-pointer flex flex-col justify-between min-h-[118px] ${configuringTrigger
                                                  ? "aw-module-gold"
                                                  : hasTrig
                                                    ? "aw-module-steel"
                                                    : "aw-module-alert"
                                                  }`}
                                              >
                                                <div className="flex items-start justify-between gap-2">
                                                  <div className="aw-block-icon-well w-8 h-8 rounded-lg flex items-center justify-center shrink-0">
                                                    <Zap className="h-4 w-4" />
                                                  </div>
                                                  <div className="flex items-center gap-1 shrink-0">
                                                    {!hasTrig ? (
                                                      <AlertTriangle className="h-4 w-4 text-rose-300" />
                                                    ) : (
                                                      <CheckCircle2 className="h-4 w-4 text-emerald-900 drop-shadow-[0_1px_0_rgba(255,255,255,0.45)]" />
                                                    )}
                                                  </div>
                                                </div>
                                                <div className="mt-2 min-w-0 text-left">
                                                  {hasTrig ? (
                                                    <>
                                                      <span className="aw-block-eyebrow text-[9px] font-extrabold uppercase block truncate">
                                                        Trigger Event
                                                        {MEETING_TRIGGERS.includes(selectedAutomation.triggerEvent) &&
                                                          selectedAutomation.triggerConfig?.meetingType &&
                                                          ` · ${selectedAutomation.triggerConfig.meetingType}`}
                                                      </span>
                                                      <h4 className="aw-block-title font-serif font-bold text-xs sm:text-[13px] leading-snug mt-0.5 line-clamp-2">
                                                        {getTriggerLabel(selectedAutomation.triggerEvent)}
                                                      </h4>
                                                    </>
                                                  ) : (
                                                    <>
                                                      <span className="text-[9px] font-bold text-rose-300 uppercase tracking-widest block">
                                                        Trigger Required
                                                      </span>
                                                      <h4 className="font-sans font-bold text-xs text-rose-100 mt-0.5">
                                                        Set a trigger in the sidebar
                                                      </h4>
                                                    </>
                                                  )}
                                                </div>
                                              </div>
                                              <button
                                                type="button"
                                                onClick={() => handleAddStep(0)}
                                                className="aw-insert-coupler shrink-0"
                                                title="Insert action step after trigger"
                                              >
                                                <Plus className="h-3.5 w-3.5" />
                                              </button>
                                            </div>
                                          </div>
                                        );
                                      }

                                      if (item.kind === "end") {
                                        return (
                                          <div key="end-station" className="flex flex-col items-center justify-end min-w-0 pb-1">
                                            <div className="aw-station-plaque">
                                              <span className="text-[#e7cc90]">
                                                {String(selectedAutomation.steps.length + 2).padStart(2, "0")}
                                              </span>
                                              <span>Status</span>
                                            </div>
                                            <div className="aw-station-strut" aria-hidden="true" />
                                            <div className="aw-bay-plaque-blue w-full min-h-[118px] flex flex-col justify-center text-left">
                                              <span className="text-[9px] font-mono uppercase tracking-widest text-[#93c5fd] block">
                                                Line Terminus
                                              </span>
                                              <span className="font-serif font-bold text-sm text-[#F6EBD4] mt-1 block">
                                                End automation
                                              </span>
                                              <span className="text-[11px] text-[#9eb3cf] mt-0.5 block">
                                                {selectedAutomation.steps.length === 0
                                                  ? "Click + to add an email, Smart File, or task."
                                                  : `${selectedAutomation.steps.length} configured ${selectedAutomation.steps.length === 1 ? "action" : "actions"} complete.`}
                                              </span>
                                            </div>
                                          </div>
                                        );
                                      }

                                      const { step, idx } = item;
                                      const isSelected = activeStepId === step.id;
                                      const hasCondition = Boolean(step.config?.hasCondition);
                                      const stationNum = String(idx + 2).padStart(2, "0");
                                      const stationKind =
                                        step.type === "email"
                                          ? "Send Email"
                                          : step.type === "file"
                                            ? "Smart File"
                                            : "Create Task";
                                      const moduleToneClass = isSelected
                                        ? "aw-module-gold"
                                        : hasCondition
                                          ? "aw-module-violet"
                                          : "aw-module-steel";

                                      return (
                                        <div key={step.id} className="flex flex-col items-center min-w-0">
                                          <div className="aw-station-plaque">
                                            <span className={hasCondition ? "text-[#d8b4fe]" : "text-[#93c5fd]"}>
                                              {stationNum}
                                            </span>
                                            <span>{stationKind}</span>
                                          </div>
                                          <div className="aw-station-strut" aria-hidden="true" />
                                          <div className="w-full flex items-center gap-1.5">
                                            <div
                                              onClick={() => {
                                                setActiveStepId(step.id);
                                                setConfiguringTrigger(false);
                                              }}
                                              className={`aw-module-block flex-1 min-w-0 p-3.5 cursor-pointer flex flex-col justify-between min-h-[118px] ${moduleToneClass}`}
                                            >
                                              <div className="flex items-start justify-between gap-1.5">
                                                <div className="flex items-center gap-1.5 min-w-0">
                                                  <div className="aw-block-icon-well w-7 h-7 rounded-md flex items-center justify-center shrink-0">
                                                    {step.type === "email" && <Mail className="h-3.5 w-3.5" />}
                                                    {step.type === "file" && <FileText className="h-3.5 w-3.5" />}
                                                    {step.type === "task" && <CheckSquare className="h-3.5 w-3.5" />}
                                                  </div>
                                                  <span className="aw-block-chip text-[9px] font-semibold px-1.5 py-0.5 rounded flex items-center gap-1 truncate">
                                                    <Clock className="h-2.5 w-2.5 text-[#e5cb90] shrink-0" />
                                                    <span className="truncate">
                                                      {step.delayValue === 0
                                                        ? "Immediately"
                                                        : `${step.delayValue} ${step.delayUnit}`}
                                                    </span>
                                                  </span>
                                                </div>

                                                <div className="flex items-center gap-0.5 shrink-0">
                                                  {step.type === "email" && (
                                                    <button
                                                      type="button"
                                                      onClick={(e) => {
                                                        e.stopPropagation();
                                                        const tpl = EMAIL_TEMPLATES[step.config.templateId || "welcome-email"];
                                                        setPreviewEmailStep({
                                                          subject:
                                                            step.config.emailSubject ||
                                                            tpl?.subject ||
                                                            "Waypoint Advocates Update",
                                                          body:
                                                            step.config.emailBody ||
                                                            tpl?.body ||
                                                            "",
                                                          templateName: step.config.templateName,
                                                          isCustomOverride: Boolean(
                                                            step.config.emailSubject || step.config.emailBody
                                                          ),
                                                        });
                                                      }}
                                                      className="h-6 w-6 rounded flex items-center justify-center bg-[#061024]/75 text-[#e6ecf5] hover:text-[#f6e0a8] cursor-pointer"
                                                      title="Preview resolved email"
                                                    >
                                                      <Eye className="h-3 w-3" />
                                                    </button>
                                                  )}
                                                  <button
                                                    type="button"
                                                    onClick={(e) => handleDeleteStep(step.id, e)}
                                                    className="h-6 w-6 rounded flex items-center justify-center bg-[#061024]/75 text-[#d4dce8] hover:text-rose-300 cursor-pointer"
                                                    title="Remove step"
                                                  >
                                                    <Trash2 className="h-3 w-3" />
                                                  </button>
                                                </div>
                                              </div>

                                              <div className="mt-2 min-w-0 text-left">
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                  <span className="aw-block-eyebrow text-[9px] font-extrabold uppercase">
                                                    {step.type === "email" && "Send Email"}
                                                    {step.type === "file" && "Assign Smart File"}
                                                    {step.type === "task" && "Create Task"}
                                                  </span>
                                                  {hasCondition && (
                                                    <span className="text-[8px] font-bold uppercase tracking-wider bg-[#1a1136] text-[#e7dcff] border border-[#c4b5fd]/50 px-1.5 py-0.5 rounded inline-flex items-center gap-0.5">
                                                      <Split className="h-2.5 w-2.5" />
                                                      Step Filter
                                                    </span>
                                                  )}
                                                </div>
                                                <h4 className="aw-block-title font-serif font-bold text-xs sm:text-[13px] leading-snug mt-0.5 truncate">
                                                  {step.title}
                                                </h4>
                                                <p className="aw-block-sub text-[10px] font-medium truncate mt-0.5">
                                                  {step.type === "email" &&
                                                    `Subject: ${step.config.emailSubject || step.config.templateName || "Email Template"}`}
                                                  {step.type === "file" &&
                                                    `Template #${step.config.fileId || "?"}: ${step.config.fileName || "Select Smart File"}${step.config.notifyParentByEmail ? " (+ Parent Email)" : " (Portal Only)"
                                                    }`}
                                                  {step.type === "task" &&
                                                    `Task: ${step.config.taskTitle || step.title} (${step.config.createImmediateTaskWithDueDate !== false
                                                      ? "Created immediately w/ due date"
                                                      : "Created after delay"
                                                    })`}
                                                </p>
                                              </div>
                                            </div>
                                            <button
                                              type="button"
                                              onClick={() => handleAddStep(idx + 1)}
                                              className="aw-insert-coupler shrink-0"
                                              title="Insert action step"
                                            >
                                              <Plus className="h-3.5 w-3.5" />
                                            </button>
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>

                                  {/* Real Photorealistic 3D Stainless Roller Conveyor Deck + Sapphire Underlights */}
                                  <div className="aw-conveyor-rail-main mt-1.5" aria-hidden="true" />
                                  <div className="aw-conveyor-underlights" aria-hidden="true">
                                    <span className="aw-underlight-lamp" />
                                    <span className="aw-underlight-lamp" />
                                    <span className="aw-underlight-lamp" />
                                  </div>
                                </div>
                              ))}

                              {selectedAutomation.steps.length === 0 && (
                                <div className="w-full text-center py-4 px-5 aw-machine-panel-sub text-[#b0c3de] text-xs">
                                  No actions in this automation flow. Click the &ldquo;+&rdquo; button next to the Trigger to add an email, portal Smart File, or internal task.
                                </div>
                              )}
                            </>
                          );
                        })()}
                      </div>

                      {/* Zoom controls */}
                      <div className="absolute bottom-3.5 left-4 aw-machine-panel-sub p-1 flex items-center gap-1.5 select-none z-20">
                        <button
                          type="button"
                          onClick={() => setZoomLevel(100)}
                          className="h-6 px-2 rounded text-[10px] font-bold text-[#b8cae2] hover:text-[#FFF4D4] hover:bg-[#132544] flex items-center gap-1 cursor-pointer"
                        >
                          <Maximize className="h-3 w-3" />
                          <span>{zoomLevel}%</span>
                        </button>
                        <div className="w-px h-3.5 bg-[#243a5e]" />
                        <button
                          type="button"
                          onClick={() => setZoomLevel((z) => Math.max(50, z - 10))}
                          className="h-6 w-6 rounded text-[#b8cae2] hover:text-[#FFF4D4] hover:bg-[#132544] flex items-center justify-center cursor-pointer"
                        >
                          <ZoomOut className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setZoomLevel((z) => Math.min(150, z + 10))}
                          className="h-6 w-6 rounded text-[#b8cae2] hover:text-[#FFF4D4] hover:bg-[#132544] flex items-center justify-center cursor-pointer"
                        >
                          <ZoomIn className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Sidebar Config Panel Drawer — Machined Blue-Black Metal Chassis (Right 4 Cols) */}
                    <div className="lg:col-span-4 aw-inspector-chassis p-5 text-left space-y-5 self-start max-h-[680px] overflow-y-auto aw-scroll">
                      {/* ── SUB-VIEW A: SELECT A TRIGGER ── */}
                      {configuringTrigger ? (
                        <div className="space-y-5">
                          <div className="flex items-center justify-between border-b border-[#1c3154] pb-3">
                            <div className="flex items-center gap-2">
                              <Zap className="h-4 w-4 text-[#d8ba7c]" />
                              <h3 className="text-sm font-bold text-[#F6EBD4] uppercase tracking-wider">
                                Configure Trigger
                              </h3>
                            </div>
                            <button
                              onClick={() => setConfiguringTrigger(false)}
                              className="text-[#94aac8] hover:text-[#FFF4D4] rounded cursor-pointer"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          </div>

                          {/* Meeting-Type Filter exposed for ALL Meeting Triggers */}
                          {MEETING_TRIGGERS.includes(selectedAutomation.triggerEvent) && (
                            <div className="aw-machine-panel-sub p-4 space-y-3 border-[#c5a059]/35">
                              <h4 className="text-xs font-bold text-[#e5cb90] uppercase tracking-wider flex items-center gap-1.5">
                                <Sliders className="h-3.5 w-3.5 text-[#d8ba7c]" />
                                Meeting Trigger Filter
                              </h4>
                              <div className="space-y-1.5">
                                <label className="text-[10px] font-bold text-slate-300 uppercase tracking-wider block">
                                  Required Meeting / Session Type
                                </label>
                                <select
                                  value={selectedAutomation.triggerConfig?.meetingType || "Any Meeting"}
                                  onChange={(e) => {
                                    const updated = {
                                      ...selectedAutomation,
                                      triggerConfig: {
                                        ...(selectedAutomation.triggerConfig || {}),
                                        meetingType: e.target.value,
                                      },
                                    };
                                    setSelectedAutomation(updated);
                                    setAutomations(
                                      automations.map((a) =>
                                        a.id === selectedAutomation.id ? updated : a
                                      )
                                    );
                                  }}
                                  className="w-full bg-slate-900 border border-white/10 text-white rounded p-2 text-xs"
                                >
                                  <option value="Any Meeting">Any Meeting / Session Type</option>
                                  <option value="Discovery Consultation">Discovery Consultation Session</option>
                                  <option value="First IEP Meeting">First IEP Meeting</option>
                                  <option value="Annual IEP Review">Annual IEP Review Session</option>
                                  <option value="Eligibility Meeting">Eligibility / Consent Meeting</option>
                                  <option value="Strategy Session">Case Strategy Session</option>
                                </select>
                              </div>

                              {selectedAutomation.triggerEvent === "review_request_point" && (
                                <div className="space-y-1.5">
                                  <label className="text-[10px] font-bold text-slate-300 uppercase tracking-wider block">
                                    Google Review Link ({"{{googleReviewUrl}}"})
                                  </label>
                                  <input
                                    type="text"
                                    value={
                                      selectedAutomation.triggerConfig?.googleReviewUrl ||
                                      "https://g.page/r/waypoint-advocates/review"
                                    }
                                    onChange={(e) => {
                                      const updated = {
                                        ...selectedAutomation,
                                        triggerConfig: {
                                          ...(selectedAutomation.triggerConfig || {}),
                                          googleReviewUrl: e.target.value,
                                        },
                                      };
                                      setSelectedAutomation(updated);
                                      setAutomations(
                                        automations.map((a) =>
                                          a.id === selectedAutomation.id ? updated : a
                                        )
                                      );
                                    }}
                                    className="w-full bg-slate-900 border border-white/10 text-white rounded p-2 text-xs"
                                  />
                                </div>
                              )}
                            </div>
                          )}

                          {/* Project Date Source Configuration */}
                          {selectedAutomation.triggerEvent === "project_date" && (
                            <div className="aw-machine-panel-sub p-4 space-y-2.5 border-[#c5a059]/35">
                              <h4 className="text-xs font-bold text-[#e5cb90] uppercase tracking-wider">
                                Project Date Source Field
                              </h4>
                              <p className="text-[11px] text-slate-300">
                                Select which student/case date anchors this automation&apos;s schedule:
                              </p>
                              <select
                                value={
                                  selectedAutomation.triggerConfig?.projectDateSource ||
                                  "appointment_date"
                                }
                                onChange={(e) => {
                                  const updated = {
                                    ...selectedAutomation,
                                    triggerConfig: {
                                      ...(selectedAutomation.triggerConfig || {}),
                                      projectDateSource: e.target.value as any,
                                    },
                                  };
                                  setSelectedAutomation(updated);
                                  setAutomations(
                                    automations.map((a) =>
                                      a.id === selectedAutomation.id ? updated : a
                                    )
                                  );
                                }}
                                className="w-full bg-slate-900 border border-white/10 text-white rounded p-2 text-xs"
                              >
                                <option value="appointment_date">
                                  Scheduled Appointment / IEP Meeting Date (appointments.scheduledAt)
                                </option>
                                <option value="next_iep_date">
                                  Student Next IEP / Annual Review Date (contacts.nextIepDate)
                                </option>
                              </select>
                            </div>
                          )}

                          {/* Billing Trigger Definitions Box */}
                          {["payment_received", "first_payment_paid", "invoice_paid_in_full"].includes(
                            selectedAutomation.triggerEvent
                          ) && (
                              <div className="bg-[#020A17] border border-[#3A2C18] rounded-xl p-3.5 space-y-2 text-[11px] text-[#E8D1A7]">
                                <div className="font-serif font-bold text-[#FFE394]">
                                  Billing Trigger Precision Rules:
                                </div>
                                <ul className="list-disc pl-4 space-y-1 text-[#C6B697]">
                                  <li>
                                    <strong>payment_received:</strong> Fires on each valid positive payment recorded.
                                  </li>
                                  <li>
                                    <strong>first_payment_paid:</strong> Fires <em>once</em> per family billing account on their first successful payment.
                                  </li>
                                  <li>
                                    <strong>invoice_paid_in_full:</strong> Fires <em>only</em> when a specific invoice transitions from an outstanding balance (&gt; $0) to $0 remaining.
                                  </li>
                                </ul>
                              </div>
                            )}

                          {/* Past-Scheduled-Time Behavior Selector */}
                          <div className="bg-[#020A17]/90 border border-white/10 rounded-xl p-3.5 space-y-2">
                            <label className="text-[10px] font-bold text-[#FFE394] uppercase tracking-wider block">
                              If a Scheduled Step Time Is Already Past
                            </label>
                            <select
                              value={
                                selectedAutomation.triggerConfig?.pastScheduledPolicy ||
                                "skip_past_steps"
                              }
                              onChange={(e) => {
                                const updated = {
                                  ...selectedAutomation,
                                  triggerConfig: {
                                    ...(selectedAutomation.triggerConfig || {}),
                                    pastScheduledPolicy: e.target.value as any,
                                  },
                                };
                                setSelectedAutomation(updated);
                                setAutomations(
                                  automations.map((a) =>
                                    a.id === selectedAutomation.id ? updated : a
                                  )
                                );
                              }}
                              className="w-full bg-slate-900 border border-white/10 text-white rounded p-2 text-xs"
                            >
                              <option value="skip_past_steps">
                                Skip past-due relative steps; execute remaining future steps (Recommended)
                              </option>
                              <option value="run_immediately">
                                Execute past-due steps immediately upon trigger
                              </option>
                            </select>
                          </div>

                          {/* Grouped triggers categories */}
                          <div className="space-y-4">
                            {TRIGGER_CATEGORIES.map((category) => {
                              const categoryTriggers = TRIGGER_OPTIONS.filter(
                                (t) => t.category === category
                              );
                              if (categoryTriggers.length === 0) return null;
                              return (
                                <div key={category} className="space-y-2">
                                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block border-b border-white/5 pb-1">
                                    {category}
                                  </span>
                                  <div className="space-y-1.5">
                                    {categoryTriggers.map((trig) => (
                                      <button
                                        key={trig.id}
                                        type="button"
                                        onClick={() => {
                                          const updated = {
                                            ...selectedAutomation,
                                            triggerEvent: trig.id,
                                          };
                                          setSelectedAutomation(updated);
                                          setAutomations(
                                            automations.map((a) =>
                                              a.id === selectedAutomation.id ? updated : a
                                            )
                                          );
                                          toast.success(`Trigger set to: "${trig.label}"`);
                                        }}
                                        className={`w-full text-left p-2.5 rounded-lg border text-xs transition-all flex flex-col gap-0.5 group cursor-pointer ${selectedAutomation.triggerEvent === trig.id
                                          ? "bg-[#231d12] border-[#d4b068]/70 text-[#FFF4D4] font-semibold shadow-[inset_0_1px_0_rgba(255,244,210,0.16)]"
                                          : "bg-[#040d21] border-[#1c3154] text-[#9eb3cf] hover:border-[#c5a059]/40"
                                          }`}
                                      >
                                        <span className="text-[#f4f7fc] group-hover:text-[#e8cc90] transition-colors">
                                          {trig.label}
                                        </span>
                                        <span className="text-[10px] text-[#8da4c3] leading-normal">
                                          {trig.desc}
                                        </span>
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                          {/* Request New Trigger button */}
                          <div className="border-t border-[#1c3154] pt-4 mt-4 space-y-2">
                            <Button
                              type="button"
                              onClick={() => {
                                setNewTriggerText("");
                                setRequestTriggerOpen(true);
                              }}
                              className="w-full aw-btn-steel text-xs font-bold py-2.5 rounded-lg flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <HelpCircle className="h-4 w-4 text-[#a78bfa]" />
                              <span>Request New Trigger ({triggerRequests?.length || 0} saved)</span>
                            </Button>
                          </div>
                        </div>
                      ) : activeStepId ? (
                        /* ── SUB-VIEW B: CONFIGURE ACTION STEP ── */
                        (() => {
                          const step = selectedAutomation.steps.find(
                            (s) => s.id === activeStepId
                          );
                          if (!step) return null;
                          const matchedSmartFile = (smartFileCatalog || []).find(
                            (sf: any) =>
                              String(sf.id) === String(step.config.fileId || "") ||
                              String(sf.name || sf.title || "").toLowerCase() ===
                              String(step.config.fileName || "").toLowerCase()
                          );

                          return (
                            <div className="space-y-5">
                              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                                <div className="flex items-center gap-2">
                                  <Sliders className="h-4 w-4 text-indigo-400" />
                                  <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                                    Configure Action Step
                                  </h3>
                                </div>
                                <button
                                  onClick={() => setActiveStepId(null)}
                                  className="text-slate-400 hover:text-white rounded"
                                >
                                  <X className="h-4 w-4" />
                                </button>
                              </div>

                              {/* Step type selector */}
                              <div className="space-y-1.5">
                                <label className="text-xs font-bold text-slate-200">
                                  Action Node Type
                                </label>
                                <select
                                  value={step.type}
                                  onChange={(e) =>
                                    handleUpdateStep(step.id, { type: e.target.value as any })
                                  }
                                  className="w-full bg-slate-900 border border-white/10 text-white rounded-lg p-2.5 text-xs"
                                >
                                  <option value="email">Send Automated Email</option>
                                  <option value="file">Assign Portal Smart File</option>
                                  <option value="task">Create Internal Team Task</option>
                                </select>
                              </div>

                              {/* Title label input */}
                              <div className="space-y-1.5">
                                <label className="text-xs font-bold text-slate-200">
                                  Step Action Title
                                </label>
                                <input
                                  type="text"
                                  value={step.title}
                                  onChange={(e) =>
                                    handleUpdateStep(step.id, { title: e.target.value })
                                  }
                                  className="w-full bg-slate-900 border border-white/10 text-white rounded-lg p-2.5 text-xs"
                                />
                              </div>

                              {/* Timing Config delays */}
                              <div className="space-y-2 bg-[#020A17]/80 border border-white/10 rounded-xl p-3.5">
                                <label className="text-xs font-bold text-[#FFE394] flex items-center gap-1.5">
                                  <Clock className="h-3.5 w-3.5 text-[#C5A059]" />
                                  Step Timing &amp; Schedule (America/New_York)
                                </label>
                                <div className="flex gap-2">
                                  <input
                                    type="number"
                                    min="0"
                                    value={step.delayValue}
                                    onChange={(e) =>
                                      handleUpdateStep(step.id, {
                                        delayValue: Math.max(0, parseInt(e.target.value, 10) || 0),
                                      })
                                    }
                                    className="w-16 bg-slate-900 border border-white/10 text-white rounded-lg p-2 text-xs text-center"
                                  />
                                  <select
                                    value={step.delayUnit}
                                    onChange={(e) =>
                                      handleUpdateStep(step.id, {
                                        delayUnit: e.target.value as any,
                                      })
                                    }
                                    className="flex-1 bg-slate-900 border border-white/10 text-white rounded-lg p-2 text-xs"
                                  >
                                    <option value="minutes">Minutes</option>
                                    <option value="hours">Hours</option>
                                    <option value="days">Days</option>
                                    <option value="weeks">Weeks</option>
                                  </select>
                                </div>

                                <select
                                  value={step.delayAnchor}
                                  onChange={(e) =>
                                    handleUpdateStep(step.id, {
                                      delayAnchor: e.target.value as any,
                                    })
                                  }
                                  className="w-full bg-slate-900 border border-white/10 text-white rounded-lg p-2 text-xs mt-1"
                                >
                                  <option value="after_trigger">After Initial Trigger</option>
                                  <option value="after_prev">
                                    After Previous Step Completes (Chained)
                                  </option>
                                  <option value="before_event">
                                    Before Scheduled Session / Project Date
                                  </option>
                                  <option value="after_event">
                                    After Scheduled Session / Project Date
                                  </option>
                                </select>
                                <p className="text-[10px] text-[#A69371] leading-snug">
                                  {step.delayValue === 0 && step.delayAnchor === "after_trigger"
                                    ? "Runs immediately when triggered."
                                    : step.delayAnchor === "after_prev"
                                      ? "Queued in D1 and scheduled relative to the preceding step's completion timestamp."
                                      : "Queued in D1 and executed by the background scheduler even when no browser is open."}
                                </p>
                              </div>

                              {/* Node Config detail options */}
                              <div className="border-t border-white/10 pt-4 space-y-4">
                                {step.type === "email" && (
                                  <div className="space-y-3.5">
                                    <div className="space-y-1.5">
                                      <label className="text-xs font-bold text-slate-200">
                                        Base Email Template
                                      </label>
                                      <select
                                        value={step.config.templateId || "welcome-email"}
                                        onChange={(e) => {
                                          const val = e.target.value;
                                          const opt = e.target.selectedOptions[0];
                                          const matchedSaved = (savedEmailTemplates || []).find(
                                            (t: any) => String(t.id) === val
                                          );
                                          const builtin = EMAIL_TEMPLATES[val];
                                          handleUpdateStepConfig(step.id, {
                                            templateId: val,
                                            templateName: opt?.text || val,
                                            emailSubject:
                                              matchedSaved?.subject ||
                                              builtin?.subject ||
                                              step.config.emailSubject,
                                            emailBody:
                                              matchedSaved?.body ||
                                              builtin?.body ||
                                              step.config.emailBody,
                                          });
                                        }}
                                        className="w-full bg-slate-900 border border-white/10 text-white rounded-lg p-2.5 text-xs"
                                      >
                                        <optgroup label="Built-in Waypoint Templates">
                                          <option value="welcome-email">
                                            Advocate Welcome &amp; Calendar Invite
                                          </option>
                                          <option value="iep-parent-prep">
                                            IEP Prep: Parent Goal Formulation Guide
                                          </option>
                                          <option value="pwn-review">
                                            Post-IEP: PWN Document Review Checklist
                                          </option>
                                          <option value="review-request">
                                            Milestone Review Request
                                          </option>
                                          <option value="tpl_intake_welcome">
                                            Lead Inquiry Welcome &amp; Discovery Guide
                                          </option>
                                          <option value="tpl_prep_checklist">
                                            IEP Meeting Prep Checklist
                                          </option>
                                          <option value="tpl_post_session">
                                            Post-Meeting Action Items
                                          </option>
                                          <option value="tpl_contract_thanks">
                                            Signed Contract Confirmation
                                          </option>
                                          <option value="tpl_review_request">
                                            Google Review &amp; Testimonial Request
                                          </option>
                                        </optgroup>
                                        {savedEmailTemplates && savedEmailTemplates.length > 0 && (
                                          <optgroup label="Saved CRM Email Templates (D1)">
                                            {savedEmailTemplates.map((tpl: any) => (
                                              <option key={tpl.id} value={String(tpl.id)}>
                                                {tpl.name} ({tpl.category || "General"})
                                              </option>
                                            ))}
                                          </optgroup>
                                        )}
                                      </select>
                                    </div>

                                    {/* Editable Custom Subject Override */}
                                    <div className="space-y-1.5">
                                      <label className="text-[11px] font-bold text-[#FFE394] block">
                                        Step Email Subject (Custom Override Supported)
                                      </label>
                                      <input
                                        type="text"
                                        value={step.config.emailSubject || ""}
                                        onChange={(e) =>
                                          handleUpdateStepConfig(step.id, {
                                            emailSubject: e.target.value,
                                          })
                                        }
                                        placeholder="Leave blank to use selected template subject..."
                                        className="w-full bg-slate-900 border border-white/10 text-white rounded-lg p-2 text-xs"
                                      />
                                    </div>

                                    {/* Editable Custom Body Override */}
                                    <div className="space-y-1.5">
                                      <label className="text-[11px] font-bold text-[#FFE394] block">
                                        Step Email Body (Merge Tokens: {"{{studentName}}"}, {"{{parentName}}"}, {"{{googleReviewUrl}}"})
                                      </label>
                                      <textarea
                                        rows={6}
                                        value={step.config.emailBody || ""}
                                        onChange={(e) =>
                                          handleUpdateStepConfig(step.id, {
                                            emailBody: e.target.value,
                                          })
                                        }
                                        placeholder="Custom body text for this step (overrides template body when non-empty)..."
                                        className="w-full bg-slate-900 border border-white/10 text-white rounded-lg p-2.5 text-xs font-mono"
                                      />
                                    </div>

                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      onClick={() => {
                                        const tpl =
                                          EMAIL_TEMPLATES[step.config.templateId || "welcome-email"];
                                        setPreviewEmailStep({
                                          subject:
                                            step.config.emailSubject ||
                                            tpl?.subject ||
                                            "Waypoint Advocates Update",
                                          body: step.config.emailBody || tpl?.body || "",
                                          templateName: step.config.templateName,
                                          isCustomOverride: Boolean(
                                            step.config.emailSubject || step.config.emailBody
                                          ),
                                        });
                                      }}
                                      className="w-full border-white/10 text-slate-200 hover:bg-white/5 text-xs"
                                    >
                                      <Eye className="h-3.5 w-3.5 mr-2" /> Preview Merged Email
                                    </Button>
                                  </div>
                                )}

                                {step.type === "file" && (
                                  <div className="space-y-3.5">
                                    <div className="space-y-1.5">
                                      <label className="text-xs font-bold text-slate-200">
                                        Select Smart File Template (PG-033 Catalog)
                                      </label>
                                      <select
                                        value={
                                          matchedSmartFile
                                            ? String(matchedSmartFile.id)
                                            : step.config.fileId || ""
                                        }
                                        onChange={(e) => {
                                          const chosenId = e.target.value;
                                          const found = (smartFileCatalog || []).find(
                                            (sf: any) => String(sf.id) === chosenId
                                          ) as any;
                                          handleUpdateStepConfig(step.id, {
                                            fileId: chosenId,
                                            fileName: found ? (found.name || found.title) : "",
                                          });
                                        }}
                                        className="w-full bg-slate-900 border border-white/10 text-white rounded-lg p-2.5 text-xs"
                                      >
                                        <option value="">-- Select a Smart File Template --</option>
                                        {(smartFileCatalog || []).map((sf: any) => (
                                          <option key={sf.id} value={String(sf.id)}>
                                            #{sf.id} — {sf.name || sf.title} ({sf.category || sf.type})
                                          </option>
                                        ))}
                                      </select>
                                      {!matchedSmartFile && (
                                        <p className="text-[11px] text-rose-400 font-mono">
                                          ⚠️ No valid Smart File template selected. Missing or deleted templates will fail with a configuration error rather than silently assigning ID #1.
                                        </p>
                                      )}
                                    </div>

                                    {/* Portal Assignment vs Parent Notification Toggle */}
                                    <div className="bg-[#020A17]/90 border border-[#3A2C18] rounded-xl p-3 space-y-2">
                                      <label className="flex items-start gap-2.5 cursor-pointer">
                                        <input
                                          type="checkbox"
                                          checked={Boolean(step.config.notifyParentByEmail)}
                                          onChange={(e) =>
                                            handleUpdateStepConfig(step.id, {
                                              notifyParentByEmail: e.target.checked,
                                            })
                                          }
                                          className="mt-0.5 rounded border-white/20 bg-slate-900"
                                        />
                                        <span className="text-xs text-[#FFF4D4] leading-snug">
                                          <strong>Also send parent an email notification</strong> when this Smart File is assigned to their portal
                                        </span>
                                      </label>
                                      <p className="text-[10px] text-[#C6B697]">
                                        When unchecked, this step assigns the Smart File to the student&apos;s Parent Portal without sending an external email. Duplicate assignments for the same student + template are automatically prevented.
                                      </p>
                                    </div>
                                  </div>
                                )}

                                {step.type === "task" && (
                                  <div className="space-y-3.5">
                                    <div className="space-y-1.5">
                                      <label className="text-xs font-bold text-slate-200">
                                        Task Description
                                      </label>
                                      <textarea
                                        value={step.config.taskTitle || ""}
                                        onChange={(e) =>
                                          handleUpdateStepConfig(step.id, {
                                            taskTitle: e.target.value,
                                          })
                                        }
                                        className="w-full h-20 bg-slate-900 border border-white/10 text-white rounded-lg p-2 text-xs"
                                      />
                                    </div>

                                    <div className="space-y-1.5">
                                      <label className="text-xs font-bold text-slate-200">
                                        Task Creation Time vs. Task Due Date
                                      </label>
                                      <select
                                        value={
                                          step.config.createImmediateTaskWithDueDate !== false
                                            ? "immediate_with_due"
                                            : "wait_until_delay"
                                        }
                                        onChange={(e) =>
                                          handleUpdateStepConfig(step.id, {
                                            createImmediateTaskWithDueDate:
                                              e.target.value === "immediate_with_due",
                                          })
                                        }
                                        className="w-full bg-slate-900 border border-white/10 text-white rounded-lg p-2 text-xs"
                                      >
                                        <option value="immediate_with_due">
                                          Create task immediately &amp; set Due Date to step schedule time
                                        </option>
                                        <option value="wait_until_delay">
                                          Wait in background queue &amp; create task when step delay elapses
                                        </option>
                                      </select>
                                    </div>

                                    <div className="space-y-1.5">
                                      <label className="text-xs font-bold text-slate-200">
                                        Task Priority Level
                                      </label>
                                      <div className="grid grid-cols-3 gap-2">
                                        {["low", "medium", "high"].map((p) => (
                                          <button
                                            key={p}
                                            type="button"
                                            onClick={() =>
                                              handleUpdateStepConfig(step.id, {
                                                taskPriority: p,
                                              })
                                            }
                                            className={`py-1.5 rounded-lg text-[10px] font-bold uppercase transition-all cursor-pointer ${step.config.taskPriority === p
                                              ? "aw-btn-gold"
                                              : "aw-btn-steel text-[#9bb1cf]"
                                              }`}
                                          >
                                            {p}
                                          </button>
                                        ))}
                                      </div>
                                    </div>
                                  </div>
                                )}
                              </div>

                              {/* STEP FILTER / CONDITIONAL LOGIC */}
                              <div className="border-t border-[#1c3154] pt-4 space-y-3">
                                <label className="flex items-center gap-3 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={step.config.hasCondition || false}
                                    onChange={(e) =>
                                      handleUpdateStepConfig(step.id, {
                                        hasCondition: e.target.checked,
                                      })
                                    }
                                    className="rounded border-[#a78bfa]/50 bg-[#020a1c] h-4 w-4 accent-[#8b5cf6]"
                                  />
                                  <span className="text-xs font-bold text-[#e6ecf5]">
                                    Apply Step Filter Condition
                                  </span>
                                </label>
                                <p className="text-[10px] text-[#9eb3cf]">
                                  <strong className="text-[#e2d6ff]">Step Filter Behavior:</strong> If this condition evaluates to false when the step runs, <strong>only this step is skipped</strong> and any subsequent steps in the sequence still continue.
                                </p>

                                {step.config.hasCondition && (
                                  <div className="space-y-3 bg-[#150f2d]/85 p-3.5 rounded-lg border border-[#a78bfa]/40">
                                    <div className="space-y-1">
                                      <label className="text-[10px] font-bold text-slate-300 uppercase tracking-wider">
                                        CRM Field to Evaluate
                                      </label>
                                      <select
                                        value={step.config.conditionField || "student_tag"}
                                        onChange={(e) =>
                                          handleUpdateStepConfig(step.id, {
                                            conditionField: e.target.value,
                                          })
                                        }
                                        className="w-full bg-slate-900 border border-white/10 text-white rounded p-1.5 text-[11px]"
                                      >
                                        <option value="student_tag">
                                          Custom Student Tag (contacts.tags — PG-004)
                                        </option>
                                        <option value="student_diagnosis">
                                          Clinical Diagnosis (contacts.diagnosis)
                                        </option>
                                        <option value="iep_eligibility">
                                          IEP Eligibility Category (contacts.iepEligibility)
                                        </option>
                                        <option value="plan_type">
                                          Plan Type: IEP / 504 (contacts.planType)
                                        </option>
                                        <option value="contact_status">
                                          Student / Lead Stage (contacts.status)
                                        </option>
                                        <option value="contract_status">
                                          Contract Signature Status (contracts.status)
                                        </option>
                                      </select>
                                    </div>

                                    <div className="space-y-1">
                                      <label className="text-[10px] font-bold text-slate-300 uppercase tracking-wider">
                                        Operator
                                      </label>
                                      <select
                                        value={step.config.conditionOperator || "equals"}
                                        onChange={(e) =>
                                          handleUpdateStepConfig(step.id, {
                                            conditionOperator: e.target.value,
                                          })
                                        }
                                        className="w-full bg-slate-900 border border-white/10 text-white rounded p-1.5 text-[11px]"
                                      >
                                        <option value="equals">Equals</option>
                                        <option value="contains">Contains</option>
                                        <option value="not_equals">Does Not Equal</option>
                                      </select>
                                    </div>

                                    <div className="space-y-1">
                                      <label className="text-[10px] font-bold text-slate-300 uppercase tracking-wider">
                                        Value to Compare
                                      </label>
                                      <input
                                        type="text"
                                        value={step.config.conditionValue || ""}
                                        onChange={(e) =>
                                          handleUpdateStepConfig(step.id, {
                                            conditionValue: e.target.value,
                                          })
                                        }
                                        placeholder="e.g. High Priority, Autism, IEP, active, signed"
                                        className="w-full bg-slate-900 border border-white/10 text-white rounded p-1.5 text-[11px]"
                                      />
                                    </div>
                                  </div>
                                )}
                              </div>

                              <div className="border-t border-[#1c3154] pt-4">
                                <Button
                                  onClick={handleSaveAutomation}
                                  className="w-full aw-btn-gold text-xs font-bold cursor-pointer"
                                >
                                  Save Step &amp; Workflow Config
                                </Button>
                              </div>
                            </div>
                          );
                        })()
                      ) : (
                        /* ── SUB-VIEW C: IDLE INSTRUCTIONS ── */
                        <div className="py-12 text-center text-[#94aac8] space-y-3">
                          <Settings className="h-8 w-8 text-[#c5a059]/60 mx-auto" />
                          <p className="text-xs max-w-[230px] mx-auto leading-relaxed">
                            Click the <strong className="text-[#F6EBD4]">Trigger Node</strong> or any <strong className="text-[#F6EBD4]">Action Card</strong> on the canvas to configure its settings.
                          </p>
                          <div className="pt-4 border-t border-[#1c3154] mt-4">
                            <Button
                              type="button"
                              variant="outline"
                              onClick={() => {
                                setConfiguringTrigger(true);
                                setActiveStepId(null);
                              }}
                              className="w-full aw-btn-steel text-xs cursor-pointer"
                            >
                              Configure Trigger &amp; Policies
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Bottom Machined Steel Factory Control Deck (Trigger + Add Step / Test Flow / Save + Live Flow Preview) */}
                  <div className="aw-bottom-deck">
                    <div className="aw-machine-panel px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
                      <div className="flex flex-wrap items-center gap-3 min-w-0 flex-1">
                        <div className="min-w-[180px] flex-1 max-w-xs space-y-1">
                          <label
                            htmlFor="aw-builder-trigger-quick"
                            className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#d8ba7c] flex items-center gap-1.5"
                          >
                            <Zap className="w-3 h-3" />
                            <span>Trigger Condition</span>
                          </label>
                          <select
                            id="aw-builder-trigger-quick"
                            value={selectedAutomation.triggerEvent || ""}
                            onChange={(e) => {
                              const updated = {
                                ...selectedAutomation,
                                triggerEvent: e.target.value,
                              };
                              setSelectedAutomation(updated);
                              setAutomations(
                                automations.map((a) =>
                                  a.id === selectedAutomation.id ? updated : a
                                )
                              );
                            }}
                            className="aw-input w-full px-2.5 py-1.5 text-xs"
                          >
                            <option value="">Select trigger condition...</option>
                            {TRIGGER_OPTIONS.map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-3 sm:pt-4">
                          <button
                            type="button"
                            onClick={() => handleAddStep(selectedAutomation.steps.length)}
                            className="aw-btn-steel px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5 text-[#d8ba7c]" />
                            <span>Add Step</span>
                          </button>
                          <button
                            type="button"
                            disabled={!selectedAutomation.steps.length}
                            onClick={() => {
                              setSimLogs([]);
                              setSimStepPreviews([]);
                              setIsSimulating(false);
                              setActiveView("simulate");
                            }}
                            className="aw-btn-steel px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                          >
                            <Play className="w-3.5 h-3.5 text-[#93c5fd]" />
                            <span>Test Flow</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleSaveAutomation}
                            className="aw-btn-gold px-4 py-2 rounded-lg text-xs inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Save Automation</span>
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="aw-machine-panel px-5 py-3.5 flex flex-col justify-between gap-2">
                      <span className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#9cb3d1]">
                        Preview — Branching Logic
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="aw-preview-pill">
                          {getTriggerLabel(selectedAutomation.triggerEvent) || "Trigger Pending"}
                        </span>
                        {selectedAutomation.steps.map((s) => (
                          <React.Fragment key={s.id}>
                            <ChevronRight className="aw-flow-arrow w-3.5 h-3.5 shrink-0" />
                            <span
                              className={`aw-preview-pill ${activeStepId === s.id
                                ? "is-gold"
                                : s.config?.hasCondition
                                  ? "is-violet"
                                  : ""
                                }`}
                            >
                              {s.title}
                              {s.delayValue > 0 ? ` (${s.delayValue}${s.delayUnit[0]})` : ""}
                            </span>
                          </React.Fragment>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* ── VIEW 3: SAFE FLOW SIMULATOR DRY RUN ── */}
              {activeView === "simulate" && selectedAutomation && (
                <AutomationSimulationWorkspace
                  selectedAutomation={selectedAutomation}
                  hasUnsavedChanges={hasUnsavedChanges}
                  onSaveAndTest={handleSaveAndTest}
                  contactsList={contactsList || []}
                  selectedContactId={selectedContactId}
                  setSelectedContactId={setSelectedContactId}
                  startSimulation={() => startSimulation()}
                  isSimulating={isSimulating}
                  simLogs={simLogs}
                  simStepPreviews={simStepPreviews}
                  onClose={() => {
                    setIsSimulating(false);
                    setActiveView("edit");
                  }}
                  getTriggerLabel={getTriggerLabel}
                />
              )}
            </div>
          )}

          {/* ── RUN MANUAL AUTOMATION NOW MODAL ── */}
          <RunManualAutomationModal
            automation={runNowTargetAutomation}
            contactsList={contactsList || []}
            selectedContactId={selectedContactId}
            setSelectedContactId={setSelectedContactId}
            onClose={() => setRunNowTargetAutomation(null)}
            onPreviewDryRun={handlePreviewManualRun}
            onExecuteLive={handleExecuteManualRunLive}
            isRunning={runNowMutation.isPending}
            previewSteps={runNowPreviewSteps}
            previewLogs={runNowPreviewLogs}
          />

          {/* ── EMAIL TEMPLATE & OVERRIDE PREVIEW MODAL ── */}
          {previewEmailStep && (
            <div className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-[#000514]/85 backdrop-blur-sm text-left">
              <div className="w-full max-w-2xl aw-inspector-chassis p-6 relative flex flex-col max-h-[90vh]">
                <button
                  onClick={() => setPreviewEmailStep(null)}
                  className="absolute top-4 right-4 h-8 w-8 flex items-center justify-center rounded-lg aw-btn-steel text-[#9fb4d1] hover:text-[#FFF4D4] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>

                <div className="flex items-center gap-2.5 border-b border-[#1c3154] pb-4 mb-4">
                  <Mail className="h-5 w-5 text-[#93c5fd]" />
                  <div>
                    <h3 className="font-serif font-bold text-sm text-[#F6EBD4]">
                      Email Step Merge Preview
                    </h3>
                    <p className="text-[10px] text-[#93a9c7]">
                      {previewEmailStep.isCustomOverride
                        ? "Showing step-specific custom subject/body override"
                        : `Template: ${previewEmailStep.templateName || "Default"}`}
                    </p>
                  </div>
                </div>

                <div className="aw-machine-panel-sub p-3 flex flex-wrap items-center justify-between gap-3 mb-4">
                  <span className="text-[10px] font-bold text-[#c9d7eb] uppercase tracking-wider">
                    Preview Student Merge Tokens:
                  </span>
                  <select
                    value={previewTargetName}
                    onChange={(e) => setPreviewTargetName(e.target.value)}
                    className="aw-input p-1.5 text-xs"
                  >
                    {(contactsList || []).slice(0, 10).map((c: any) => (
                      <option
                        key={c.id}
                        value={`${c.firstName || ""} ${c.lastName || ""}`.trim()}
                      >
                        {c.firstName} {c.lastName}
                      </option>
                    ))}
                    <option value="Baaarbra Sheep">Baaarbra Sheep</option>
                  </select>
                </div>

                <div className="flex-1 bg-[#020a1c] border border-[#1d3254] rounded-xl p-5 overflow-y-auto aw-scroll space-y-4 text-xs font-sans text-[#cfdbed]">
                  <div className="space-y-1.5 border-b border-[#192d4f] pb-3">
                    <div>
                      <span className="text-[#879fc0] font-semibold">Subject:</span>{" "}
                      <span className="text-[#F8F3E6] font-bold">
                        {previewEmailStep.subject
                          .replace(/\{\{studentName\}\}/g, previewTargetName)
                          .replace(/\{\{parentName\}\}/g, "Parent / Guardian")}
                      </span>
                    </div>
                  </div>
                  <pre className="whitespace-pre-wrap leading-relaxed font-sans text-[#dce5f2]">
                    {previewEmailStep.body
                      .replace(/\{\{studentName\}\}/g, previewTargetName)
                      .replace(/\{\{parentName\}\}/g, "Parent / Guardian")
                      .replace(
                        /\{\{googleReviewUrl\}\}/g,
                        selectedAutomation?.triggerConfig?.googleReviewUrl ||
                        "https://g.page/r/waypoint-advocates/review"
                      )}
                  </pre>
                </div>

                <div className="border-t border-[#1c3154] pt-4 mt-4 flex justify-end">
                  <Button
                    onClick={() => setPreviewEmailStep(null)}
                    className="aw-btn-gold text-xs font-bold px-5 cursor-pointer"
                  >
                    Done
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* ── REQUEST NEW TRIGGER DIALOG MODAL (PERSISTED TO D1) ── */}
          {requestTriggerOpen && (
            <div className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-[#000514]/85 backdrop-blur-sm text-left">
              <div className="w-full max-w-lg aw-inspector-chassis p-6 relative flex flex-col max-h-[90vh] overflow-y-auto aw-scroll">
                <button
                  onClick={() => setRequestTriggerOpen(false)}
                  className="absolute top-4 right-4 h-8 w-8 flex items-center justify-center rounded-lg aw-btn-steel text-[#9fb4d1] hover:text-[#FFF4D4] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>

                <div className="flex items-center gap-2.5 border-b border-[#1c3154] pb-4 mb-4">
                  <Sparkles className="h-5 w-5 text-[#a78bfa]" />
                  <div>
                    <h3 className="font-serif font-bold text-sm text-[#F6EBD4]">
                      Request New Trigger Event
                    </h3>
                    <p className="text-[10px] text-[#93a9c7]">
                      Persisted to the Waypoint D1 trigger request queue
                    </p>
                  </div>
                </div>

                <form onSubmit={handleSubmitTriggerRequest} className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-[#dce5f2]">
                      Category
                    </label>
                    <input
                      type="text"
                      value={newTriggerCategory}
                      onChange={(e) => setNewTriggerCategory(e.target.value)}
                      className="w-full aw-input p-2 text-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-[#dce5f2]">
                      Describe the trigger event &amp; source record condition
                    </label>
                    <textarea
                      required
                      rows={3}
                      value={newTriggerText}
                      onChange={(e) => setNewTriggerText(e.target.value)}
                      placeholder="e.g., Trigger when school district PWN deadline passes without response"
                      className="w-full aw-input p-2.5 text-xs"
                    />
                  </div>

                  {triggerRequests && triggerRequests.length > 0 && (
                    <div className="space-y-1.5 border-t border-[#1c3154] pt-3">
                      <span className="text-[10px] font-mono uppercase text-[#e6cb90] block">
                        Saved Trigger Requests ({triggerRequests.length})
                      </span>
                      <div className="max-h-32 overflow-y-auto aw-scroll space-y-1.5">
                        {triggerRequests.slice(0, 6).map((req: any) => (
                          <div
                            key={req.id}
                            className="bg-[#020a1c] border border-[#1d3254] rounded-lg p-2 text-[11px] text-[#cfdbed] flex items-center justify-between gap-2"
                          >
                            <span className="truncate">{req.requestedTriggerText}</span>
                            <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded bg-[#1d173a] border border-[#a78bfa]/40 text-[#ddd6fe] shrink-0">
                              {req.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex justify-end gap-2 border-t border-[#1c3154] pt-4 mt-2">
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => setRequestTriggerOpen(false)}
                      className="aw-btn-steel text-xs cursor-pointer"
                    >
                      Cancel
                    </Button>
                    <Button
                      type="submit"
                      disabled={requestTriggerMutation.isPending}
                      className="aw-btn-gold text-xs font-bold px-5 cursor-pointer"
                    >
                      {requestTriggerMutation.isPending ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 mr-2 animate-spin" />
                          Saving...
                        </>
                      ) : (
                        "Save Trigger Request"
                      )}
                    </Button>
                  </div>
                </form>
              </div>
            </div>
          )}
          {saveFloorTemplateTarget && (
            <SaveAsTemplateModal
              open={Boolean(saveFloorTemplateTarget)}
              onOpenChange={(o) => {
                if (!o) setSaveFloorTemplateTarget(null);
              }}
              sourceAutomationId={saveFloorTemplateTarget.id}
              sourceName={saveFloorTemplateTarget.name}
              sourceDescription={saveFloorTemplateTarget.description}
              isSaving={saveFloorAsTemplateMutation.isPending}
              onSubmit={async (payload) => {
                try {
                  const res = await saveFloorAsTemplateMutation.mutateAsync(payload);
                  toast.success(
                    `Saved "${res.template.name}" to My Company Blueprint Archive (${res.sanitizedCount} protected items sanitized).`
                  );
                  return res;
                } catch (err: any) {
                  toast.error(err?.message || "Failed to save company blueprint template.");
                  return undefined;
                }
              }}
            />
          )}
        </div>
      </div>
    </ScopedErrorBoundary>
  );
}
