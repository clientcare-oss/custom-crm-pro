import React, { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { ScopedErrorBoundary } from "@/components/ScopedErrorBoundary";
import { broadcastPageId } from "@/lib/pageIdRegistry";
import type { WorkspaceStageTab } from "@/components/leads/LeadStageStrip";
import { LeadContextDrawers } from "@/components/leads/LeadContextDrawers";
import { LeadInquiryUnit } from "@/components/leads/LeadInquiryUnit";
import { LeadDiscoveryUnit } from "@/components/leads/LeadDiscoveryUnit";
import { LeadDecisionUnit } from "@/components/leads/LeadDecisionUnit";
import { LeadOnboardingUnit } from "@/components/leads/LeadOnboardingUnit";
import { NewServiceInquiryModal } from "@/components/leads/NewServiceInquiryModal";
import { LeadPassDispenserConsole } from "@/components/leads/LeadPassDispenserConsole";
import { LeadOpenedHeaderBar } from "@/components/leads/LeadOpenedHeaderBar";
import type { DispenserFilterMode } from "@/components/leads/leadPassHelpers";
import { DoNotServeChannelGuard } from "@/components/do-not-serve/DoNotServeChannelGuard";
import { hasUnresolvedMatch } from "@/components/do-not-serve/doNotServeStyles";

function parseLeadRoute(pathname: string, search: string): {
  leadId: number | null;
  stageParam: WorkspaceStageTab | null;
  sessionMode: boolean;
} {
  const params = new URLSearchParams(search || "");
  const queryLeadId = params.get("leadId") ? Number(params.get("leadId")) : null;
  const queryStage = params.get("stage")?.toLowerCase() || null;
  const querySession =
    params.get("session") === "1" || params.get("mode") === "session";

  const clean = pathname.replace(/\/+$/, "");
  const match = clean.match(
    /^\/leads\/(\d+)(?:\/([a-z-]+))?(?:\/([a-z-]+))?$/i
  );
  if (match) {
    const id = Number(match[1]);
    const seg1 = (match[2] || "").toLowerCase();
    const seg2 = (match[3] || "").toLowerCase();

    let stageParam: WorkspaceStageTab | null = null;
    if (seg1 === "inquiry" || seg1 === "new") stageParam = "inquiry";
    else if (seg1 === "discovery" || seg1 === "discovery-session")
      stageParam = "discovery";
    else if (seg1 === "decision") stageParam = "decision";
    else if (seg1 === "onboarding" || seg1 === "active")
      stageParam = "onboarding";

    const isSession =
      seg1 === "discovery-session" ||
      (seg1 === "discovery" && seg2 === "session") ||
      querySession;

    return {
      leadId: Number.isNaN(id) ? null : id,
      stageParam,
      sessionMode: isSession,
    };
  }

  if (queryLeadId && !Number.isNaN(queryLeadId)) {
    let stageParam: WorkspaceStageTab | null = null;
    if (queryStage === "inquiry" || queryStage === "new") stageParam = "inquiry";
    else if (queryStage === "discovery") stageParam = "discovery";
    else if (queryStage === "decision") stageParam = "decision";
    else if (queryStage === "onboarding") stageParam = "onboarding";
    return {
      leadId: queryLeadId,
      stageParam,
      sessionMode: querySession,
    };
  }

  let topStageParam: WorkspaceStageTab | null = null;
  if (queryStage === "inquiry" || queryStage === "new") topStageParam = "inquiry";
  else if (queryStage === "discovery") topStageParam = "discovery";
  else if (queryStage === "decision") topStageParam = "decision";
  else if (queryStage === "onboarding") topStageParam = "onboarding";

  return { leadId: null, stageParam: topStageParam, sessionMode: false };
}

const TEST_LEAD_SAMPLES = [
  {
    firstName: "Eleanor",
    lastName: "Morgan",
    studentFirst: "Leo",
    studentGrade: "4th Grade",
    schoolName: "Morningside Elementary",
    iepOr504: "IEP",
    concerns:
      "IEP reading goals have not been updated in two years; requesting specialized reading intervention and updated present levels.",
    desiredOutcome:
      "Comprehensive IEP goal overhaul, Wilson reading support, and advocacy at upcoming annual review.",
  },
  {
    firstName: "Elena",
    lastName: "Martinez",
    studentFirst: "Maya",
    studentGrade: "7th Grade",
    schoolName: "Inman Middle School",
    iepOr504: "IEP",
    concerns:
      "Executive functioning accommodations are not being implemented consistently across core classes.",
    desiredOutcome:
      "Enforce classroom accommodations, update Behavior Intervention Plan, and establish weekly progress tracking.",
  },
  {
    firstName: "Daniel",
    lastName: "Lee",
    studentFirst: "Noah",
    studentGrade: "2nd Grade",
    schoolName: "Springdale Park Elementary",
    iepOr504: "504",
    concerns:
      "Currently on a 504 Plan for dyslexia and speech-language, struggling with decoding and written expression.",
    desiredOutcome:
      "Transition from 504 Plan to full IEP eligibility with an Independent Educational Evaluation (IEE).",
  },
  {
    firstName: "Hannah",
    lastName: "Reed",
    studentFirst: "Caleb",
    studentGrade: "5th Grade",
    schoolName: "Peachtree Charter",
    iepOr504: "IEP",
    concerns:
      "School proposed reducing speech and occupational therapy service minutes without updated evaluation data.",
    desiredOutcome:
      "Prevent reduction of related service minutes and request Prior Written Notice review before placement changes.",
  },
];

export default function Leads() {
  const { user } = useAuth();
  const [location, setLocation] = useLocation();
  const searchStr = typeof window !== "undefined" ? window.location.search : "";
  const utils = trpc.useUtils();

  const routeState = useMemo(
    () => parseLeadRoute(location.split("?")[0], searchStr),
    [location, searchStr]
  );

  // Dispenser defaults to showing all active Family Passes (or route ?stage= filter if explicitly passed)
  const [filterMode, setFilterMode] = useState<DispenserFilterMode>(
    routeState.stageParam || "active"
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [newInquiryOpen, setNewInquiryOpen] = useState(false);
  const [openDrawer, setOpenDrawer] = useState<"contacts" | "history" | null>(null);
  const [viewedStageOverride, setViewedStageOverride] =
    useState<WorkspaceStageTab | null>(routeState.stageParam);
  const [isSessionMode, setIsSessionMode] = useState<boolean>(routeState.sessionMode);

  // Sync ?newClient=1 or ?newInquiry=1
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("newClient") === "1" || params.get("newInquiry") === "1") {
      setNewInquiryOpen(true);
    }
  }, [location]);

  // Live hydrated leads query
  const leadsQuery = trpc.leads.listHydrated.useQuery(undefined, {
    enabled: Boolean(user),
  });
  const hydratedLeads = leadsQuery.data || [];

  const effectiveLeadId = useMemo(() => {
    if (routeState.leadId === null) return null;
    if (routeState.leadId === 0 && hydratedLeads.length > 0) {
      return hydratedLeads[0].id;
    }
    return routeState.leadId > 0 ? routeState.leadId : null;
  }, [routeState.leadId, hydratedLeads]);

  const workspaceQuery = trpc.leads.getWorkspace.useQuery(
    { leadId: effectiveLeadId || 0 },
    { enabled: Boolean(effectiveLeadId && effectiveLeadId > 0) }
  );
  const workspace = workspaceQuery.data;

  const createTestLeadMutation = trpc.leads.createInquiry.useMutation({
    onSuccess: async (res, vars) => {
      setFilterMode("active");
      setSearchQuery("");
      if (effectiveLeadId) {
        setLocation("/leads");
      }
      await Promise.all([
        utils.leads.list.invalidate(),
        utils.leads.listHydrated.invalidate(),
        utils.contacts.list.invalidate(),
        leadsQuery.refetch(),
      ]);
      const parentFull = `${vars.parent.firstName} ${vars.parent.lastName || ""}`.trim();
      toast.success(`Family Pass added: ${parentFull}`, {
        action: {
          label: "Open Pass",
          onClick: () => setLocation(`/leads/${res.leadId}/inquiry`),
        },
      });
    },
    onError: (err) => toast.error(err.message || "Could not add test lead"),
  });

  const handleAddTestLead = () => {
    const pick = TEST_LEAD_SAMPLES[hydratedLeads.length % TEST_LEAD_SAMPLES.length];
    const randDigits = String(1000 + Math.floor(Math.random() * 9000));
    const uniqueTag = Math.floor(100 + Math.random() * 900);

    createTestLeadMutation.mutate({
      forceCreateSeparate: true,
      parent: {
        firstName: pick.firstName,
        lastName: pick.lastName,
        phone: `(404) 555-${randDigits}`,
        email: `${pick.firstName.toLowerCase()}.${pick.lastName.toLowerCase()}${uniqueTag}@example.com`,
        preferredContactMethod: "Phone",
        availability: "Weekday mornings (Eastern Time)",
        city: "Atlanta",
        state: "GA",
      },
      students: [
        {
          firstName: pick.studentFirst,
          lastName: pick.lastName,
          gradeLevel: pick.studentGrade,
          schoolName: pick.schoolName,
          iepOr504: pick.iepOr504,
        },
      ],
      concerns: pick.concerns,
      desiredOutcome: pick.desiredOutcome,
      source: "Test Lead Generator (PG-003)",
      callNotes: "Sample family inquiry created from Lead Center for workflow testing.",
    });
  };

  useEffect(() => {
    setViewedStageOverride(routeState.stageParam);
    setIsSessionMode(routeState.sessionMode);
    setOpenDrawer(null);
  }, [effectiveLeadId, routeState.stageParam, routeState.sessionMode]);

  const persistedStage:
    | "inquiry"
    | "discovery"
    | "decision"
    | "onboarding"
    | "active" = workspace?.journey?.stage || "inquiry";

  const defaultTabForPersisted: WorkspaceStageTab =
    persistedStage === "active" ? "onboarding" : persistedStage;

  const activeStageTab: WorkspaceStageTab = effectiveLeadId
    ? viewedStageOverride || routeState.stageParam || defaultTabForPersisted
    : "inquiry";

  // Broadcast accurate Page ID (`PG-003`, `PG-003-INQ`, `PG-003-DSC`, `PG-003-SES`, `PG-003-DEC`, `PG-003-ONB`)
  useEffect(() => {
    if (!effectiveLeadId) {
      if (filterMode === "discovery") broadcastPageId("PG-003-DSC");
      else if (filterMode === "decision") broadcastPageId("PG-003-DEC");
      else if (filterMode === "onboarding") broadcastPageId("PG-003-ONB");
      else if (filterMode === "inquiry") broadcastPageId("PG-003-INQ");
      else broadcastPageId("PG-003");
      return;
    }
    if (activeStageTab === "inquiry") {
      broadcastPageId("PG-003-INQ");
    } else if (activeStageTab === "discovery") {
      const inProg =
        isSessionMode || workspace?.journey?.discoveryState === "in_progress";
      broadcastPageId(inProg ? "PG-003-SES" : "PG-003-DSC");
    } else if (activeStageTab === "decision") {
      broadcastPageId("PG-003-DEC");
    } else if (activeStageTab === "onboarding") {
      broadcastPageId("PG-003-ONB");
    } else {
      broadcastPageId("PG-003");
    }
  }, [
    effectiveLeadId,
    filterMode,
    activeStageTab,
    isSessionMode,
    workspace?.journey?.discoveryState,
  ]);

  const handleNavigateStage = (
    targetStage: WorkspaceStageTab,
    sessionMode: boolean = false
  ) => {
    setViewedStageOverride(targetStage);
    setIsSessionMode(sessionMode);
    if (effectiveLeadId) {
      if (targetStage === "discovery" && sessionMode) {
        setLocation(`/leads/${effectiveLeadId}/discovery/session`);
      } else {
        setLocation(`/leads/${effectiveLeadId}/${targetStage}`);
      }
    }
  };

  const openedHydratedLead = useMemo(
    () =>
      effectiveLeadId
        ? hydratedLeads.find((l: any) => l.id === effectiveLeadId) || null
        : null,
    [hydratedLeads, effectiveLeadId]
  );

  const studentSummary = useMemo(() => {
    if (workspace?.students?.length) {
      return workspace.students
        .map((s: any) => `${s.firstName} ${s.lastName}`.trim())
        .filter(Boolean)
        .join(", ");
    }
    return workspace?.lead?.childName || openedHydratedLead?.childName || "";
  }, [workspace, openedHydratedLead]);

  return (
    <ScopedErrorBoundary moduleName="Lead Center">
      <div
        className={
          !effectiveLeadId
            ? "min-h-screen bg-[#000610] pt-0 pb-6 px-0 sm:px-3 overflow-x-hidden"
            : "min-h-screen bg-[#000820] px-3 sm:px-6 lg:px-8 py-4 sm:py-6 overflow-x-hidden"
        }
      >
        {!effectiveLeadId ? (
          /* ── WAYPOINT LEAD CENTER: ART-DECO FAMILY PASS DISPENSER CONSOLE ── */
          <LeadPassDispenserConsole
            leads={hydratedLeads}
            isLoading={leadsQuery.isLoading}
            filterMode={filterMode}
            onFilterModeChange={setFilterMode}
            searchQuery={searchQuery}
            onSearchQueryChange={setSearchQuery}
            onSelectLead={(leadId, stage) => setLocation(`/leads/${leadId}/${stage}`)}
            onAddLead={() => setNewInquiryOpen(true)}
            onManageForms={() => setLocation("/leads/forms")}
            onOpenAutomations={() => setLocation("/automations?id=showcase-not-yet")}
            onAddTestLead={handleAddTestLead}
            isAddingTestLead={createTestLeadMutation.isPending}
          />
        ) : (
          /* ── OPENED FAMILY PASS WORKSPACE (/leads/:leadId/:stage) ── */
          <div
            className="max-w-[1320px] mx-auto space-y-4"
            data-testid="lead-stage-in-context-workspace"
          >
            {workspaceQuery.isLoading || !workspace ? (
              <div className="rounded-2xl border border-[#C5A059]/30 bg-[#061229]/90 p-12 flex items-center justify-center gap-3">
                <Loader2 className="w-6 h-6 animate-spin text-[#DFBE77]" />
                <span className="text-base font-serif text-[#FFF4D4]">
                  Opening Family Pass workspace...
                </span>
              </div>
            ) : (
              <>
                <LeadOpenedHeaderBar
                  parentName={workspace.lead.parentName || "Family Inquiry"}
                  studentSummary={studentSummary}
                  statusSummary={workspace.journey.statusSummary}
                  nextActionLabel={workspace.journey.nextActionLabel}
                  isOverdue={Boolean(workspace.journey.isOverdue)}
                  isClosed={Boolean(workspace.journey.isClosed)}
                  persistedStage={persistedStage}
                  viewedStage={activeStageTab}
                  historyCount={
                    (workspace.journey.sharedHistory?.length || 0) +
                    (workspace.journey.callAttempts?.length || 0)
                  }
                  openDrawer={openDrawer}
                  onBackToDispenser={() => setLocation("/leads")}
                  onSelectStage={(st) => handleNavigateStage(st, false)}
                  onToggleDrawer={(d) => setOpenDrawer(openDrawer === d ? null : d)}
                  onAddLead={() => setNewInquiryOpen(true)}
                />

                <LeadContextDrawers
                  workspace={workspace}
                  openDrawer={openDrawer}
                  onClose={() => setOpenDrawer(null)}
                  onUpdated={() => {
                    workspaceQuery.refetch();
                    leadsQuery.refetch();
                  }}
                />

                {hasUnresolvedMatch((workspace as any)?.doNotServeEvaluation) && (
                  <div className="flex items-center justify-between gap-3 rounded-lg border border-[#1E3158] bg-[#040D24] px-4 py-2.5">
                    <span className="text-xs text-[#C7D4EC]">
                      Restricted record alert detected for this inquiry. Review before advancing services.
                    </span>
                    <DoNotServeChannelGuard
                      evaluation={(workspace as any).doNotServeEvaluation}
                      channel="lead_workspace"
                      targetEntityType="lead"
                      targetEntityId={String(workspace.lead.id)}
                      onResolved={() => {
                        workspaceQuery.refetch();
                        leadsQuery.refetch();
                      }}
                    />
                  </div>
                )}

                {activeStageTab === "inquiry" ? (
                  <LeadInquiryUnit
                    workspace={workspace}
                    onRefresh={() => {
                      workspaceQuery.refetch();
                      leadsQuery.refetch();
                    }}
                    onNavigateStage={handleNavigateStage}
                    onBackToList={() => setLocation("/leads")}
                  />
                ) : activeStageTab === "discovery" ? (
                  <LeadDiscoveryUnit
                    workspace={workspace}
                    isSessionMode={isSessionMode}
                    onSetSessionMode={(s) => handleNavigateStage("discovery", s)}
                    onRefresh={() => {
                      workspaceQuery.refetch();
                      leadsQuery.refetch();
                    }}
                    onNavigateStage={handleNavigateStage}
                  />
                ) : activeStageTab === "decision" ? (
                  <LeadDecisionUnit
                    workspace={workspace}
                    onRefresh={() => {
                      workspaceQuery.refetch();
                      leadsQuery.refetch();
                    }}
                    onStageChange={(st) => handleNavigateStage(st, false)}
                    onOpenHistoryDrawer={() =>
                      setOpenDrawer(openDrawer === "history" ? null : "history")
                    }
                  />
                ) : (
                  <LeadOnboardingUnit
                    workspace={workspace}
                    onRefresh={() => {
                      workspaceQuery.refetch();
                      leadsQuery.refetch();
                    }}
                  />
                )}
              </>
            )}
          </div>
        )}

        {/* New Service Inquiry Modal (triggered by chunky brass ADD LEAD pushbutton) */}
        <NewServiceInquiryModal
          open={newInquiryOpen}
          onOpenChange={setNewInquiryOpen}
          onSuccess={(res) => {
            leadsQuery.refetch();
            setNewInquiryOpen(false);
            setFilterMode("active");
            setLocation(`/leads/${res.leadId}/inquiry`);
          }}
        />
      </div>
    </ScopedErrorBoundary>
  );
}
