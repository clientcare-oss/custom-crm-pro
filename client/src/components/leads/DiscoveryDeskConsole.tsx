import React, { useEffect, useMemo, useState } from "react";
import { ArrowLeft, History, Users } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { ScopedErrorBoundary } from "@/components/ScopedErrorBoundary";
import { broadcastPageId } from "@/lib/pageIdRegistry";
import { DoNotServeChannelGuard } from "@/components/do-not-serve/DoNotServeChannelGuard";
import { hasUnresolvedMatch } from "@/components/do-not-serve/doNotServeStyles";
import type { WorkspaceStageTab } from "./LeadStageStrip";
import {
  buildFamilyPassPresentation,
  formatFamilyPassTitle,
  isOnHoldLead,
} from "./leadPassHelpers";
import { LeadStatusLedIndicator } from "./LeadStatusLedIndicator";
import { LeadDecisionUnit } from "./LeadDecisionUnit";
import { LeadOnboardingUnit } from "./LeadOnboardingUnit";
import { LeadDiscoveryUnit } from "./LeadDiscoveryUnit";
import { DecisionDeskPanel } from "./DecisionDeskPanel";
import { DiscoveryDeskPassSheet } from "./DiscoveryDeskPassSheet";
import { DiscoveryCallMachine } from "./DiscoveryCallMachine";
import { FollowUpDeskSheet } from "./FollowUpDeskSheet";
import {
  buildCallPrepBullets,
  DiscoveryDeskInProgressPanel,
  DiscoveryDeskNewRequestPanel,
  DiscoveryDeskScheduledPanel,
  formatElapsedTimer,
  formatLastContact,
  formatScheduledDeskTime,
  type DeskBookingInput,
  type FinishDiscoveryOutcome,
} from "./DiscoveryDeskStepPanels";
import "@/styles/discoveryDesk.css";

interface DiscoveryDeskConsoleProps {
  workspace: any;
  activeStageTab: WorkspaceStageTab;
  isSessionMode: boolean;
  openDrawer: "contacts" | "history" | null;
  onToggleDrawer: (drawer: "contacts" | "history") => void;
  onBackToRack: () => void;
  onNavigateStage: (stage: WorkspaceStageTab, sessionMode?: boolean) => void;
  onRefresh: () => void;
}

/**
 * Unified Art-Deco Discovery Desk Console rendered whenever a Family Pass is
 * clicked from the 12-pocket Lead Center rack:
 *   • Step 1: NEW REQUEST     (Flashing Red factory mesh LED)
 *   • Step 2: CALL SCHEDULED  (Steady Green factory mesh LED)
 *   • Step 3: IN DISCOVERY    (Blinking Blue factory mesh LED + live timer)
 *   • Post-Discovery: DECISION / ONBOARDING wrapped cleanly inside the same cabinet
 */
export function DiscoveryDeskConsole({
  workspace,
  activeStageTab,
  isSessionMode,
  openDrawer,
  onToggleDrawer,
  onBackToRack,
  onNavigateStage,
  onRefresh,
}: DiscoveryDeskConsoleProps) {
  const { lead, students = [], journey, discoveryCall } = workspace;
  const [showFullWorksheet, setShowFullWorksheet] = useState(false);
  const [showFullDecisionUnit, setShowFullDecisionUnit] = useState(false);
  const [showPassSheetOverride, setShowPassSheetOverride] = useState(false);
  const [showFollowUpOverride, setShowFollowUpOverride] = useState(false);
  const [followUpViewMode, setFollowUpViewMode] = useState<"follow_up" | "full_pass">("follow_up");
  // Preserves live call timer seamlessly across "Approve for Decision" while the advocate is still on the phone
  const [liveCallStartedAt, setLiveCallStartedAt] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Build synchronized presentation using the exact same contract as the 12-pocket rack
  const hydratedLikeLead = useMemo(
    () => ({
      ...lead,
      stage: journey?.stage || "inquiry",
      isClosed: Boolean(journey?.isClosed),
      statusSummary: journey?.statusSummary,
      appointmentState: journey?.appointmentState,
      scheduledAppointment: journey?.scheduledAppointment,
      schedulingLinkSent: journey?.schedulingLinkSent,
      discoveryState: journey?.discoveryState,
      discoveryOutcome: journey?.discoveryOutcome,
      callStatusLabel: journey?.callStatusLabel,
      decisionChoice: journey?.decision?.choice,
      offerSentAt: journey?.offerSentAt,
      hasStartedDiscovery: journey?.hasStartedDiscovery,
      journey,
      studentNames: students.map((s: any) => `${s.firstName} ${s.lastName}`.trim()).filter(Boolean),
    }),
    [lead, students, journey]
  );

  const pass = useMemo(
    () => buildFamilyPassPresentation(hydratedLikeLead),
    [hydratedLikeLead]
  );

  const isFollowUpLead = useMemo(() => isOnHoldLead(hydratedLikeLead), [hydratedLikeLead]);

  const isInDiscovery = pass.ledState === "blinking_blue" || isSessionMode;
  const isPostDiscovery =
    activeStageTab === "decision" ||
    activeStageTab === "onboarding" ||
    journey?.stage === "decision" ||
    journey?.stage === "onboarding" ||
    journey?.stage === "active";
  const isDecisionView =
    activeStageTab === "decision" ||
    (isPostDiscovery &&
      activeStageTab !== "onboarding" &&
      journey?.stage !== "onboarding" &&
      journey?.stage !== "active");

  const hasActiveDecisionCall = Boolean(isDecisionView && liveCallStartedAt);

  // Live 1-second timer tick while actively In Discovery OR still on the live call inside Decision Desk
  useEffect(() => {
    if (!isInDiscovery && !hasActiveDecisionCall) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [isInDiscovery, hasActiveDecisionCall, journey?.discoveryStartedAt, liveCallStartedAt]);

  // Reset per-lead view toggles when switching leads
  useEffect(() => {
    setShowFullWorksheet(false);
    setShowFullDecisionUnit(false);
    setShowPassSheetOverride(false);
    setShowFollowUpOverride(false);
    setFollowUpViewMode("follow_up");
    setLiveCallStartedAt(null);
  }, [lead.id]);

  const shouldShowFollowUpDesk =
    (showFollowUpOverride || (isFollowUpLead && !isInDiscovery && !isDecisionView)) &&
    !showFullWorksheet &&
    !showFullDecisionUnit &&
    followUpViewMode === "follow_up";

  // Broadcast accurate Page ID when switching between Follow-Up Desk (PG-003-FUP) and active Discovery Session (PG-003-SES)
  useEffect(() => {
    if (shouldShowFollowUpDesk || (isFollowUpLead && !isInDiscovery && !showFullWorksheet && !showFullDecisionUnit)) {
      broadcastPageId("PG-003-FUP");
    } else if (isInDiscovery && !isPostDiscovery && !showFullWorksheet && !showPassSheetOverride) {
      broadcastPageId("PG-003-SES");
    }
  }, [
    shouldShowFollowUpDesk,
    isFollowUpLead,
    isInDiscovery,
    isPostDiscovery,
    showFullWorksheet,
    showFullDecisionUnit,
    showPassSheetOverride,
    followUpViewMode,
  ]);

  // Mutations (all wired to real tRPC backend with toast.error handling)
  const updateInquiryMutation = trpc.leads.updateInquiry.useMutation({
    onSuccess: (_res, vars) => {
      onRefresh();
      if (vars.sendSchedulingLink) {
        const bookingUrl =
          typeof window !== "undefined" ? `${window.location.origin}/book` : "/book";
        if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
          navigator.clipboard.writeText(bookingUrl).catch(() => { });
        }
        toast.success("Scheduling link sent & copied · Ticket stays New Request until booked");
      } else {
        toast.success("Intake summary saved");
      }
    },
    onError: (err) => toast.error(err.message || "Could not update inquiry"),
  });

  const scheduleDiscoveryMutation = trpc.leads.scheduleDiscovery.useMutation({
    onSuccess: () => {
      toast.success("Discovery call scheduled · Indicator is now steady green");
      onRefresh();
    },
    onError: (err) => toast.error(err.message || "Could not schedule discovery call"),
  });

  const startDiscoveryMutation = trpc.leads.startDiscoveryNow.useMutation({
    onSuccess: () => {
      setShowPassSheetOverride(false);
      setShowFollowUpOverride(false);
      toast.success("Discovery started · Live session active");
      onRefresh();
      onNavigateStage("discovery", true);
    },
    onError: (err) => toast.error(err.message || "Could not start discovery call"),
  });

  const saveNotesMutation = trpc.discovery.save.useMutation({
    onSuccess: () => {
      onRefresh();
    },
    onError: (err) => toast.error(err.message || "Could not auto-save discovery notes"),
  });

  const saveApprovalOfferMutation = trpc.leads.saveDecision.useMutation({
    onError: (err) => toast.error(err.message || "Could not save selected offer plan"),
  });

  const dispatchPortalOfferMutation = trpc.leads.advanceOnboarding.useMutation({
    onError: (err) => toast.error(err.message || "Could not initialize Family Portal Sign-Up"),
  });

  const [isFinalizingApproval, setIsFinalizingApproval] = useState(false);

  const completeForSignUpMutation = trpc.leads.completeDiscovery.useMutation({
    onError: (err) => toast.error(err.message || "Could not approve discovery call"),
  });

  const completeDiscoveryMutation = trpc.leads.completeDiscovery.useMutation({
    onSuccess: (_res, vars) => {
      setShowFollowUpOverride(false);
      setShowPassSheetOverride(false);
      setFollowUpViewMode("follow_up");
      onRefresh();
      if (vars.outcome === "completed") {
        toast.success("Approved for Decision · Moved to Decision Stage");
        onNavigateStage("decision", false);
      } else if (vars.outcome === "cancelled") {
        toast.success("Discovery booking canceled · Returned to New Request");
        onNavigateStage("inquiry", false);
      } else if (vars.outcome === "declined") {
        toast.success("Inquiry saved & archived · Not proceeding");
        onBackToRack();
      } else {
        toast.success("Discovery ended · Updated follow-up status");
        onNavigateStage("inquiry", false);
      }
    },
    onError: (err) => toast.error(err.message || "Could not finish discovery"),
  });

  // Derived display fields
  const familyTitle = formatFamilyPassTitle(lead.parentName).toUpperCase();
  const parentName = lead.parentName || "Family Contact";
  const studentSummary = useMemo(() => {
    if (students.length > 0) {
      return students
        .map((s: any) => `${s.firstName} ${s.lastName}`.trim())
        .filter(Boolean)
        .join(", ");
    }
    return lead.studentName || lead.childName || "";
  }, [students, lead.studentName, lead.childName]);

  const whyReachedOut =
    String(journey?.concerns || "").trim() ||
    String(lead.notes || "").trim() ||
    "";
  const assignedAdvocate =
    journey?.scheduledAppointment?.assignedAdvocateName ||
    journey?.assignedAdvocate ||
    "Byron Honea";

  const bookedStartRaw =
    journey?.scheduledAppointment?.startTime ||
    journey?.scheduledAppointment?.scheduledAt ||
    lead.discoveryCallDate ||
    null;

  const defaultBookingDate = useMemo(() => {
    const dt =
      bookedStartRaw && journey?.appointmentState === "scheduled"
        ? new Date(bookedStartRaw)
        : new Date(Date.now() + 86400000);
    if (Number.isNaN(dt.getTime())) {
      return new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    }
    return dt.toISOString().slice(0, 10);
  }, [bookedStartRaw, journey?.appointmentState]);

  const defaultBookingTime = useMemo(() => {
    if (bookedStartRaw && journey?.appointmentState === "scheduled") {
      const dt = new Date(bookedStartRaw);
      if (!Number.isNaN(dt.getTime())) {
        const hh = String(dt.getHours()).padStart(2, "0");
        const mm = String(dt.getMinutes()).padStart(2, "0");
        if (hh !== "00" || mm !== "00") return `${hh}:${mm}`;
      }
    }
    return "10:30";
  }, [bookedStartRaw, journey?.appointmentState]);

  const prepBullets = useMemo(() => buildCallPrepBullets(workspace), [workspace]);
  const lastContactLabel = useMemo(() => formatLastContact(journey), [journey]);
  const liveNotesInitial =
    discoveryCall?.theirStoryNotes || discoveryCall?.additionalNotes || "";

  // Plaque stage subtitle & right-side live status readout (strictly synced with rack LED)
  const plaqueStageText = isInDiscovery
    ? "IN DISCOVERY"
    : journey?.stage === "decision"
      ? "DECISION STAGE"
      : journey?.stage === "onboarding"
        ? "ONBOARDING"
        : journey?.stage === "active"
          ? "ACTIVE CLIENT"
          : pass.ledState === "steady_green"
            ? "CALL SCHEDULED"
            : "NEW REQUEST";

  const deskTitle =
    isPostDiscovery && activeStageTab === "decision"
      ? "DECISION DESK"
      : isPostDiscovery && activeStageTab === "onboarding"
        ? "ONBOARDING DESK"
        : "DISCOVERY DESK";

  const handleBookOrReschedule = (input: DeskBookingInput) => {
    scheduleDiscoveryMutation.mutate({
      leadId: lead.id,
      startTime: input.startTime,
      durationMinutes: 30,
      timeZone: input.timeZone,
      assignedAdvocateName: input.assignedAdvocateName,
    });
  };

  const handleSendSchedulingLink = () => {
    updateInquiryMutation.mutate({
      leadId: lead.id,
      sendSchedulingLink: true,
    });
  };

  const handleSaveIntake = (text: string) => {
    updateInquiryMutation.mutate({
      leadId: lead.id,
      concerns: text,
    });
  };

  const handlePersistNotes = (notes: string) => {
    saveNotesMutation.mutate({
      leadId: lead.id,
      theirStoryNotes: notes,
    });
  };

  const handleApproveForDecision = (latestNotes: string) => {
    // Keep the live call timer ticking into Decision Desk so the advocate can send the agreement while still on the call
    setLiveCallStartedAt(journey?.discoveryStartedAt || new Date().toISOString());
    completeDiscoveryMutation.mutate({
      leadId: lead.id,
      outcome: "completed",
      theirStoryNotes: latestNotes,
      note: "Approved for Decision from Discovery Desk.",
    });
  };

  const handleFinishWithOutcome = (outcome: FinishDiscoveryOutcome, latestNotes: string) => {
    completeDiscoveryMutation.mutate({
      leadId: lead.id,
      outcome,
      theirStoryNotes: latestNotes,
      note:
        outcome === "completed"
          ? "Discovery completed from Discovery Desk."
          : `Discovery ended (${outcome.replace(/_/g, " ")}) from Discovery Desk.`,
    });
  };

  const historyCount =
    (journey?.sharedHistory?.length || 0) + (journey?.callAttempts?.length || 0);

  const passStatusReadout = isInDiscovery
    ? `Discovery active · ${formatElapsedTimer(journey?.discoveryStartedAt, nowMs)}`
    : pass.ledState === "steady_green" && !isPostDiscovery
      ? formatScheduledDeskTime(bookedStartRaw, journey?.timeZone)
      : isPostDiscovery
        ? pass.subtitle
        : journey?.appointmentState === "needs_rescheduling"
          ? "Call canceled"
          : "Call not scheduled";

  // Active Discovery Call -> Continuous Photorealistic 3-Step Discovery Call Process Machine.
  // Keeps DiscoveryCallMachine mounted while inspecting Follow-Up Desk ("Track Follow-Up Progress")
  // or Full Pass so returning restores the exact Step 3 No Answer console state with zero loss.
  if (isInDiscovery && !isPostDiscovery && !showFullWorksheet) {
    const showingFollowUpSheet = showFollowUpOverride && followUpViewMode === "follow_up";
    const showingPassSheet =
      showPassSheetOverride || (showFollowUpOverride && followUpViewMode === "full_pass");

    return (
      <ScopedErrorBoundary moduleName="Discovery Call Process Machine">
        <div className="w-full" data-testid="discovery-desk-console">
          {showingFollowUpSheet && (
            <FollowUpDeskSheet
              workspace={workspace}
              defaultDate={defaultBookingDate}
              defaultTime={defaultBookingTime}
              timeZone={journey?.timeZone || "Eastern"}
              assignedAdvocate={assignedAdvocate}
              isBooking={scheduleDiscoveryMutation.isPending}
              isSendingLink={updateInquiryMutation.isPending}
              isStartingCall={startDiscoveryMutation.isPending}
              onBackToRack={onBackToRack}
              onReturnToDiscovery={() => {
                setShowFollowUpOverride(false);
                setShowPassSheetOverride(false);
              }}
              onSwitchToFullPass={() => setFollowUpViewMode("full_pass")}
              onBookOrReschedule={handleBookOrReschedule}
              onSendSchedulingLink={handleSendSchedulingLink}
              onStartDiscoveryCall={() => {
                setShowFollowUpOverride(false);
                setShowPassSheetOverride(false);
              }}
              onRefresh={onRefresh}
            />
          )}

          {showingPassSheet && !showingFollowUpSheet && (
            <DiscoveryDeskPassSheet
              workspace={workspace}
              ledState={pass.ledState}
              stageTag={plaqueStageText}
              statusReadout={passStatusReadout}
              defaultDate={defaultBookingDate}
              defaultTime={defaultBookingTime}
              timeZone={journey?.timeZone || "Eastern"}
              assignedAdvocate={assignedAdvocate}
              isBooking={scheduleDiscoveryMutation.isPending}
              isSendingLink={updateInquiryMutation.isPending}
              isCanceling={completeDiscoveryMutation.isPending}
              isStartingCall={startDiscoveryMutation.isPending}
              onBackToRack={onBackToRack}
              onBookOrReschedule={handleBookOrReschedule}
              onSendSchedulingLink={handleSendSchedulingLink}
              onStartDiscoveryCall={() => {
                setShowPassSheetOverride(false);
                setShowFollowUpOverride(false);
              }}
              onReturnToFollowUpDesk={
                showFollowUpOverride || isFollowUpLead
                  ? () => {
                    setShowPassSheetOverride(false);
                    setShowFollowUpOverride(true);
                    setFollowUpViewMode("follow_up");
                  }
                  : undefined
              }
            />
          )}

          <div className={showingFollowUpSheet || showingPassSheet ? "hidden" : "w-full"}>
            <DiscoveryCallMachine
              workspace={workspace}
              nowMs={nowMs}
              openDrawer={openDrawer}
              historyCount={historyCount}
              assignedAdvocate={assignedAdvocate}
              whyReachedOut={whyReachedOut}
              isSavingNotes={saveNotesMutation.isPending}
              isCompleting={
                completeDiscoveryMutation.isPending ||
                saveApprovalOfferMutation.isPending ||
                dispatchPortalOfferMutation.isPending ||
                isFinalizingApproval
              }
              onBackToRack={onBackToRack}
              onOpenFullPass={() => {
                setShowFollowUpOverride(false);
                setShowPassSheetOverride(true);
              }}
              onOpenFollowUpDesk={() => {
                setShowPassSheetOverride(false);
                setFollowUpViewMode("follow_up");
                setShowFollowUpOverride(true);
              }}
              onOpenFullWorksheet={() => setShowFullWorksheet(true)}
              onToggleDrawer={onToggleDrawer}
              onRefresh={onRefresh}
              onCompleteOutcome={async (payload) => {
                if (payload.outcome === "completed" && payload.approvalOffer) {
                  const { offer, notifyFamily: shouldNotify } = payload.approvalOffer;
                  setLiveCallStartedAt(journey?.discoveryStartedAt || new Date().toISOString());
                  setIsFinalizingApproval(true);
                  try {
                    await completeForSignUpMutation.mutateAsync({
                      leadId: lead.id,
                      outcome: "completed",
                      theirStoryNotes: payload.theirStoryNotes,
                      note: payload.note,
                    });
                    await saveApprovalOfferMutation.mutateAsync({
                      leadId: lead.id,
                      choice: "considering",
                      selectedPlanKey: offer.backendPlanKey,
                      enrollmentMode: offer.enrollmentMode,
                      customPlanName: offer.planName,
                      customMonthlyPrice: Number(offer.monthlyPrice.toFixed(2)),
                      paymentStructure: "monthly_autopay",
                      billingArrangement: "autopay",
                      note: payload.note || `Selected ${offer.label} for Family Portal Sign-Up.`,
                    });
                    await dispatchPortalOfferMutation.mutateAsync({
                      leadId: lead.id,
                      action: shouldNotify ? "send_offer" : "prepare_offer",
                      planKey: offer.backendPlanKey,
                      paymentStructure: "monthly_autopay",
                      recipient: lead.parentEmail || lead.parentPhone || undefined,
                      messageContent: shouldNotify
                        ? `Family Portal Sign-Up opened for ${offer.label} ($${offer.monthlyPrice.toFixed(2)}/mo).`
                        : undefined,
                    });
                    setShowFollowUpOverride(false);
                    setShowPassSheetOverride(false);
                    setFollowUpViewMode("follow_up");
                    toast.success(
                      shouldNotify
                        ? `Approved for Decision · ${offer.label} sent to family`
                        : `Approved for Decision · ${offer.label} prepared (family not notified)`
                    );
                    onRefresh();
                    onNavigateStage("decision", false);
                  } catch {
                    // Errors surfaced via mutation onError toasts
                  } finally {
                    setIsFinalizingApproval(false);
                  }
                  return;
                }

                if (payload.outcome === "completed") {
                  setLiveCallStartedAt(journey?.discoveryStartedAt || new Date().toISOString());
                }
                completeDiscoveryMutation.mutate({
                  leadId: lead.id,
                  outcome: payload.outcome,
                  theirStoryNotes: payload.theirStoryNotes,
                  note: payload.note,
                  nextActionLabel: payload.nextActionLabel,
                  nextActionDate: payload.nextActionDate ?? undefined,
                  rescheduleStartTime: payload.rescheduleStartTime ?? undefined,
                  declineReason: payload.declineReason,
                  completeTaskId: payload.completeTaskId ?? undefined,
                });
              }}
            />
          </div>
        </div>
      </ScopedErrorBoundary>
    );
  }

  // Follow-Up / On-Hold leads open exclusively to the dedicated FOLLOW-UP DESK (PG-003-FUP)
  // while normal New Leads & Call Scheduled leads keep their unchanged DISCOVERY DESK pass view.
  if (shouldShowFollowUpDesk) {
    return (
      <ScopedErrorBoundary moduleName="Follow-Up Desk">
        <div className="w-full" data-testid="discovery-desk-console">
          {hasUnresolvedMatch((workspace as any)?.doNotServeEvaluation) && (
            <div className="mx-auto max-w-[1320px] px-3 pt-2">
              <div className="flex items-center justify-between gap-3 rounded-lg border border-[#3a2c18] bg-[#040c1d] px-4 py-2.5">
                <span className="text-xs text-[#d6e0f0]">
                  Restricted record alert detected for this inquiry. Review before advancing services.
                </span>
                <DoNotServeChannelGuard
                  evaluation={(workspace as any).doNotServeEvaluation}
                  channel="lead_workspace"
                  targetEntityType="lead"
                  targetEntityId={String(lead.id)}
                  onResolved={onRefresh}
                />
              </div>
            </div>
          )}

          <FollowUpDeskSheet
            workspace={workspace}
            defaultDate={defaultBookingDate}
            defaultTime={defaultBookingTime}
            timeZone={journey?.timeZone || "Eastern"}
            assignedAdvocate={assignedAdvocate}
            isBooking={scheduleDiscoveryMutation.isPending}
            isSendingLink={updateInquiryMutation.isPending}
            isStartingCall={startDiscoveryMutation.isPending}
            onBackToRack={onBackToRack}
            onSwitchToFullPass={() => setFollowUpViewMode("full_pass")}
            onBookOrReschedule={handleBookOrReschedule}
            onSendSchedulingLink={handleSendSchedulingLink}
            onStartDiscoveryCall={() => startDiscoveryMutation.mutate({ leadId: lead.id })}
            onRefresh={onRefresh}
            onOpenDecisionWorkspace={
              journey?.stage === "decision"
                ? () => setShowFullDecisionUnit(true)
                : undefined
            }
          />
        </div>
      </ScopedErrorBoundary>
    );
  }

  // Show the photorealistic Boarding Pass & Family Responses sheet by default when clicking
  // a New Request or Call Scheduled pass from Lead Center (or when a Follow-Up lead switches to Full Pass)
  const shouldShowPassSheet =
    (isFollowUpLead && followUpViewMode === "full_pass" && !isInDiscovery) ||
    showPassSheetOverride ||
    (!isPostDiscovery && !isInDiscovery && !showFullWorksheet);

  if (shouldShowPassSheet) {
    return (
      <ScopedErrorBoundary moduleName="Discovery Desk">
        <div className="w-full" data-testid="discovery-desk-console">
          {hasUnresolvedMatch((workspace as any)?.doNotServeEvaluation) && (
            <div className="mx-auto max-w-[1320px] px-3 pt-2">
              <div className="flex items-center justify-between gap-3 rounded-lg border border-[#3a2c18] bg-[#040c1d] px-4 py-2.5">
                <span className="text-xs text-[#d6e0f0]">
                  Restricted record alert detected for this inquiry. Review before advancing services.
                </span>
                <DoNotServeChannelGuard
                  evaluation={(workspace as any).doNotServeEvaluation}
                  channel="lead_workspace"
                  targetEntityType="lead"
                  targetEntityId={String(lead.id)}
                  onResolved={onRefresh}
                />
              </div>
            </div>
          )}

          <DiscoveryDeskPassSheet
            workspace={workspace}
            ledState={pass.ledState}
            stageTag={plaqueStageText}
            statusReadout={passStatusReadout}
            defaultDate={defaultBookingDate}
            defaultTime={defaultBookingTime}
            timeZone={journey?.timeZone || "Eastern"}
            assignedAdvocate={assignedAdvocate}
            isBooking={scheduleDiscoveryMutation.isPending}
            isSendingLink={updateInquiryMutation.isPending}
            isCanceling={completeDiscoveryMutation.isPending}
            isStartingCall={startDiscoveryMutation.isPending}
            onBackToRack={onBackToRack}
            onBookOrReschedule={handleBookOrReschedule}
            onSendSchedulingLink={handleSendSchedulingLink}
            onCancelBooking={
              pass.ledState === "steady_green" && !isPostDiscovery
                ? () =>
                  completeDiscoveryMutation.mutate({
                    leadId: lead.id,
                    outcome: "cancelled",
                    note: "Discovery booking canceled from Discovery Desk.",
                  })
                : undefined
            }
            onStartDiscoveryCall={() => {
              if (isInDiscovery || isPostDiscovery) {
                setShowPassSheetOverride(false);
                return;
              }
              startDiscoveryMutation.mutate({ leadId: lead.id });
            }}
            onReturnToFollowUpDesk={
              isFollowUpLead ? () => setFollowUpViewMode("follow_up") : undefined
            }
          />
        </div>
      </ScopedErrorBoundary>
    );
  }

  // Focused PG-003-DEC · Decision Offer Setup Hardware Console (full-bleed standalone chassis)
  if (isDecisionView && !showFullDecisionUnit) {
    return (
      <ScopedErrorBoundary moduleName="Decision Offer Setup">
        <div className="w-full" data-testid="discovery-desk-console">
          {hasUnresolvedMatch((workspace as any)?.doNotServeEvaluation) && (
            <div className="mx-auto max-w-[1400px] px-3 pt-2">
              <div className="flex items-center justify-between gap-3 rounded-lg border border-[#3a2c18] bg-[#040c1d] px-4 py-2.5">
                <span className="text-xs text-[#d6e0f0]">
                  Restricted record alert detected for this inquiry. Review before releasing an offer.
                </span>
                <DoNotServeChannelGuard
                  evaluation={(workspace as any).doNotServeEvaluation}
                  channel="lead_workspace"
                  targetEntityType="lead"
                  targetEntityId={String(lead.id)}
                  onResolved={onRefresh}
                />
              </div>
            </div>
          )}

          <DecisionDeskPanel
            workspace={workspace}
            onRefresh={onRefresh}
            onOpenFullDecision={() => setShowFullDecisionUnit(true)}
            onBackToRack={onBackToRack}
            onOpenPassSheet={() => setShowPassSheetOverride(true)}
            onNavigateOnboarding={() => onNavigateStage("onboarding", false)}
            onToggleDrawer={onToggleDrawer}
            openDrawer={openDrawer}
            historyCount={historyCount}
          />
        </div>
      </ScopedErrorBoundary>
    );
  }

  return (
    <ScopedErrorBoundary moduleName="Discovery Desk">
      <div className="dd-shell" data-testid="discovery-desk-console">
        <div className="dd-cabinet">
          <div className="dd-crown-bar" aria-hidden="true" />

          <div className="dd-inner-frame">
            {/* ── TOP CROWN HEADER ── */}
            <header className="dd-header-bar">
              <button
                type="button"
                onClick={onBackToRack}
                data-testid="desk-back-to-rack-btn"
                className="dd-back-btn"
              >
                <ArrowLeft className="w-4 h-4 text-[#e8c678]" />
                <span>Back to Rack</span>
              </button>

              <div className="dd-title-group">
                <div className="dd-title-lines" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </div>
                <h1 className="dd-desk-title">{deskTitle}</h1>
                <div className="dd-title-lines dd-title-lines-right" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </div>
              </div>

              <div className="dd-header-right">
                <button
                  type="button"
                  onClick={() => setShowPassSheetOverride(true)}
                  className="dd-utility-pill"
                  title="View Family Boarding Pass & Intake Responses"
                >
                  <span>Pass &amp; Responses</span>
                </button>
                {isPostDiscovery && (
                  <>
                    <button
                      type="button"
                      onClick={() => onNavigateStage("decision", false)}
                      className={`dd-utility-pill ${activeStageTab === "decision" ? "is-active" : ""}`}
                    >
                      Decision
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigateStage("onboarding", false)}
                      className={`dd-utility-pill ${activeStageTab === "onboarding" ? "is-active" : ""}`}
                    >
                      Onboarding
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => onToggleDrawer("contacts")}
                  className={`dd-utility-pill ${openDrawer === "contacts" ? "is-active" : ""}`}
                  title="Family Contacts & Students"
                >
                  <Users className="w-3.5 h-3.5 text-[#dfc07a]" />
                  <span className="hidden sm:inline">Family</span>
                </button>
                <button
                  type="button"
                  onClick={() => onToggleDrawer("history")}
                  className={`dd-utility-pill ${openDrawer === "history" ? "is-active" : ""}`}
                  title="Lead Activity History"
                >
                  <History className="w-3.5 h-3.5 text-[#dfc07a]" />
                  <span className="hidden sm:inline">History ({historyCount})</span>
                </button>
              </div>
            </header>

            {/* ── SUB-HEADER BAND: CHAMFERED FAMILY PLAQUE + FACTORY MESH LED ── */}
            <div className="dd-status-band">
              <div className="dd-family-plaque">
                <svg
                  className="dd-family-plaque-svg"
                  viewBox="0 0 320 76"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <path
                    d="M 11,1.2 L 309,1.2 L 318.8,11 L 318.8,65 L 309,74.8 L 11,74.8 L 1.2,65 L 1.2,11 Z"
                    fill="none"
                    stroke="#d8af58"
                    strokeWidth="2.1"
                  />
                  <path
                    d="M 13.5,4.2 L 306.5,4.2 L 315.8,13.5 L 315.8,62.5 L 306.5,71.8 L 13.5,71.8 L 4.2,62.5 L 4.2,13.5 Z"
                    fill="none"
                    stroke="#f3d892"
                    strokeWidth="0.9"
                    opacity="0.88"
                  />
                </svg>
                <div className="dd-family-name">{familyTitle}</div>
                <div className="dd-family-stage-row">
                  <span className="dd-family-stage-dash" aria-hidden="true" />
                  <span
                    className="dd-family-stage-label"
                    data-testid="desk-plaque-stage-label"
                  >
                    {plaqueStageText}
                  </span>
                  <span className="dd-family-stage-dash" aria-hidden="true" />
                </div>
              </div>

              <div className="dd-band-divider" aria-hidden="true" />

              <div
                className="dd-live-status-group"
                data-testid="desk-led-status"
                data-led-state={pass.ledState}
              >
                <LeadStatusLedIndicator
                  state={pass.ledState}
                  idKey={`desk-hdr-${lead.id}`}
                  size="mobile"
                  title={pass.ledTitle}
                  ariaLabel={pass.ledAriaLabel}
                />

                <div className="dd-live-status-text">
                  {isInDiscovery ? (
                    <>
                      <span>Discovery in progress</span>
                      <span className="dd-timer-pipe" aria-hidden="true" />
                      <span className="dd-live-timer" data-testid="desk-live-timer">
                        {formatElapsedTimer(journey?.discoveryStartedAt, nowMs)}
                      </span>
                    </>
                  ) : pass.ledState === "steady_green" && !isPostDiscovery ? (
                    <span>
                      {formatScheduledDeskTime(bookedStartRaw, journey?.timeZone)}
                    </span>
                  ) : isDecisionView ? (
                    <span>
                      {journey?.agreementSent
                        ? "Agreement sent"
                        : journey?.decision?.choice === "needs_time"
                          ? "Needs time"
                          : journey?.decision?.choice === "another_conversation"
                            ? "Second call planned"
                            : "Verbally interested"}
                    </span>
                  ) : isPostDiscovery ? (
                    <span>{pass.subtitle}</span>
                  ) : (
                    <span>
                      {journey?.appointmentState === "needs_rescheduling"
                        ? "Call canceled — Discovery not scheduled"
                        : "Discovery not scheduled"}
                    </span>
                  )}
                </div>
              </div>

              {hasActiveDecisionCall && (
                <>
                  <div className="dd-band-divider" aria-hidden="true" />
                  <button
                    type="button"
                    onClick={() => {
                      setLiveCallStartedAt(null);
                      toast.success("Live call ended");
                    }}
                    title="Click to end active call indicator"
                    data-testid="desk-decision-call-active"
                    className="dd-call-active-chip"
                  >
                    <LeadStatusLedIndicator
                      state="blinking_blue"
                      idKey={`desk-dec-call-${lead.id}`}
                      size="mobile"
                      title="Call active — click to end call"
                      ariaLabel="Blinking blue indicator: Call active"
                    />
                    <span className="dd-live-status-text">
                      <span>Call active</span>
                      <span>·</span>
                      <span className="dd-live-timer">
                        {formatElapsedTimer(liveCallStartedAt, nowMs)}
                      </span>
                    </span>
                  </button>
                </>
              )}
            </div>

            {/* Restricted record guard if present */}
            {hasUnresolvedMatch((workspace as any)?.doNotServeEvaluation) && (
              <div className="mx-6 mt-4 flex items-center justify-between gap-3 rounded-lg border border-[#3a2c18] bg-[#040c1d] px-4 py-2.5">
                <span className="text-xs text-[#d6e0f0]">
                  Restricted record alert detected for this inquiry. Review before advancing services.
                </span>
                <DoNotServeChannelGuard
                  evaluation={(workspace as any).doNotServeEvaluation}
                  channel="lead_workspace"
                  targetEntityType="lead"
                  targetEntityId={String(lead.id)}
                  onResolved={onRefresh}
                />
              </div>
            )}

            {/* ── ACTIVE STAGE BODY ── */}
            {isPostDiscovery ? (
              activeStageTab === "onboarding" ||
                journey?.stage === "onboarding" ||
                journey?.stage === "active" ? (
                <div className="dd-post-discovery-wrap">
                  <LeadOnboardingUnit workspace={workspace} onRefresh={onRefresh} />
                </div>
              ) : showFullDecisionUnit ? (
                <div className="dd-post-discovery-wrap">
                  <div className="mb-3 flex justify-end">
                    <button
                      type="button"
                      onClick={() => setShowFullDecisionUnit(false)}
                      className="dd-utility-pill"
                    >
                      ← Back to Focused Decision Desk
                    </button>
                  </div>
                  <LeadDecisionUnit
                    workspace={workspace}
                    onRefresh={onRefresh}
                    onStageChange={(st) => onNavigateStage(st, false)}
                    onOpenHistoryDrawer={() => onToggleDrawer("history")}
                  />
                </div>
              ) : (
                <DecisionDeskPanel
                  workspace={workspace}
                  onRefresh={onRefresh}
                  onOpenFullDecision={() => setShowFullDecisionUnit(true)}
                />
              )
            ) : showFullWorksheet ? (
              <div className="dd-post-discovery-wrap">
                <div className="mb-3 flex justify-end">
                  <button
                    type="button"
                    onClick={() => setShowFullWorksheet(false)}
                    className="dd-utility-pill"
                  >
                    ← Back to Focused Discovery Desk
                  </button>
                </div>
                <LeadDiscoveryUnit
                  workspace={workspace}
                  isSessionMode={isSessionMode}
                  onSetSessionMode={(s) => onNavigateStage("discovery", s)}
                  onRefresh={onRefresh}
                  onNavigateStage={onNavigateStage}
                />
              </div>
            ) : isInDiscovery ? (
              <DiscoveryDeskInProgressPanel
                initialNotes={liveNotesInitial}
                whyReachedOut={whyReachedOut}
                parentName={parentName}
                studentSummary={studentSummary}
                isSavingNotes={saveNotesMutation.isPending}
                isCompleting={completeDiscoveryMutation.isPending}
                onPersistNotes={handlePersistNotes}
                onApproveForDecision={handleApproveForDecision}
                onFinishWithOutcome={handleFinishWithOutcome}
                onOpenFullWorksheet={() => setShowFullWorksheet(true)}
              />
            ) : pass.ledState === "steady_green" ? (
              <DiscoveryDeskScheduledPanel
                whyReachedOut={whyReachedOut}
                prepBullets={prepBullets}
                parentName={parentName}
                parentEmail={lead.parentEmail}
                parentPhone={lead.parentPhone}
                studentSummary={studentSummary}
                assignedAdvocate={assignedAdvocate}
                defaultDate={defaultBookingDate}
                defaultTime={defaultBookingTime}
                timeZone={journey?.timeZone || "Eastern"}
                isRescheduling={scheduleDiscoveryMutation.isPending}
                isCanceling={completeDiscoveryMutation.isPending}
                isStarting={startDiscoveryMutation.isPending}
                onReschedule={handleBookOrReschedule}
                onCancelBooking={() =>
                  completeDiscoveryMutation.mutate({
                    leadId: lead.id,
                    outcome: "cancelled",
                    note: "Discovery booking canceled from Discovery Desk.",
                  })
                }
                onStartDiscovery={() => startDiscoveryMutation.mutate({ leadId: lead.id })}
              />
            ) : (
              <DiscoveryDeskNewRequestPanel
                whyReachedOut={whyReachedOut}
                parentName={parentName}
                parentEmail={lead.parentEmail}
                parentPhone={lead.parentPhone}
                studentSummary={studentSummary}
                lastContactLabel={lastContactLabel}
                defaultDate={defaultBookingDate}
                defaultTime={defaultBookingTime}
                timeZone={journey?.timeZone || "Eastern"}
                assignedAdvocate={assignedAdvocate}
                isBooking={scheduleDiscoveryMutation.isPending}
                isSendingLink={updateInquiryMutation.isPending}
                isSavingIntake={updateInquiryMutation.isPending}
                onSaveWhyReachedOut={handleSaveIntake}
                onBookDiscovery={handleBookOrReschedule}
                onSendSchedulingLink={handleSendSchedulingLink}
              />
            )}
          </div>

          <div className="dd-crown-bar dd-crown-bar-bottom" aria-hidden="true" />
        </div>
      </div>
    </ScopedErrorBoundary>
  );
}
