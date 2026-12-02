import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  History,
  Phone,
  PhoneCall,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { DoNotServeChannelGuard } from "@/components/do-not-serve/DoNotServeChannelGuard";
import { hasUnresolvedMatch } from "@/components/do-not-serve/doNotServeStyles";
import { extractFamilyResponsesData } from "./DiscoveryDeskPassSheet";
import type { FinishDiscoveryOutcome } from "./DiscoveryDeskStepPanels";
import {
  buildFamilyPortalPreviewUrl,
  buildFollowUpCheckInIso,
  buildSessionQuoCallSummary,
  DECLINE_CLOSING_REASONS,
  deriveCallAttemptState,
  formatDiscoveryTaskCode,
  formatTimeZoneShort,
  getInitialMachineStep,
  normalizeDialablePhone,
  resolveApprovalOfferOptions,
  resolveDiscoveryCallScripts,
  type ApprovalOfferOption,
  type DiscoveryMachineStep,
  type FollowUpMethodOption,
} from "./discoveryCallMachineHelpers";
import { DiscoveryCallMachineRail, THREE_CALL_STAGES } from "./DiscoveryCallMachineRail";
import {
  DiscoveryMachineStep1Call,
  DiscoveryMachineStep2Notes,
} from "./DiscoveryCallMachineStages";
import { DiscoveryMachineOutcomePanel } from "./DiscoveryMachineOutcomePanel";
import {
  DiscoveryMachineNoAnswerPanel,
  type NoVoicemailReasonKey,
} from "./DiscoveryMachineNoAnswerPanel";
import { DiscoveryMachineFullAnswersModal } from "./DiscoveryCallMachineReference";
import "@/styles/discoveryCallMachine.css";
import "@/styles/discoveryNoAnswerConsole.css";
import "@/styles/discoveryOutcomeConsole.css";

interface DiscoveryCallMachineProps {
  workspace: any;
  nowMs: number;
  openDrawer: "contacts" | "history" | null;
  historyCount: number;
  assignedAdvocate: string;
  whyReachedOut: string;
  isSavingNotes: boolean;
  isCompleting: boolean;
  onBackToRack: () => void;
  onOpenFullPass: () => void;
  onOpenFollowUpDesk: () => void;
  onOpenFullWorksheet: () => void;
  onToggleDrawer: (drawer: "contacts" | "history") => void;
  onRefresh: () => void;
  onCompleteOutcome: (payload: {
    outcome: FinishDiscoveryOutcome;
    theirStoryNotes: string;
    note?: string;
    nextActionLabel?: string;
    nextActionDate?: string | null;
    rescheduleStartTime?: string | null;
    declineReason?: string;
    completeTaskId?: number | null;
    approvalOffer?: {
      offer: ApprovalOfferOption;
      notifyFamily: boolean;
    };
  }) => void;
}

export function DiscoveryCallMachine({
  workspace,
  nowMs,
  openDrawer,
  historyCount,
  assignedAdvocate,
  whyReachedOut,
  isSavingNotes,
  isCompleting,
  onBackToRack,
  onOpenFullPass,
  onOpenFollowUpDesk,
  onOpenFullWorksheet,
  onToggleDrawer,
  onRefresh,
  onCompleteOutcome,
}: DiscoveryCallMachineProps) {
  const { lead, students = [], journey, discoveryCall, parentContact } = workspace;

  const passData = useMemo(
    () => extractFamilyResponsesData(workspace, "blinking_blue", "IN DISCOVERY"),
    [workspace]
  );

  const studentDisplay = useMemo(() => {
    if (students.length > 0) {
      return students
        .map((s: any) => `${s.firstName || ""} ${s.lastName || ""}`.trim())
        .filter(Boolean)
        .join(", ");
    }
    return passData.studentName || "";
  }, [students, passData.studentName]);

  const resolvedScripts = useMemo(
    () =>
      resolveDiscoveryCallScripts({
        savedOpeningScript: discoveryCall?.openingScript,
        savedVoicemailScript: discoveryCall?.voicemailScript,
        parentName: lead.parentName,
        studentName: studentDisplay,
        advocateName: assignedAdvocate,
      }),
    [
      discoveryCall?.openingScript,
      discoveryCall?.voicemailScript,
      lead.parentName,
      studentDisplay,
      assignedAdvocate,
    ]
  );

  const initialNotes = discoveryCall?.theirStoryNotes || discoveryCall?.additionalNotes || "";
  const existingCrmAttempts = Array.isArray(journey?.callAttempts)
    ? journey.callAttempts.length
    : 0;

  const [sessionAttemptLogged, setSessionAttemptLogged] = useState(false);
  const [isDialingExternal, setIsDialingExternal] = useState(false);
  const [activeStep, setActiveStep] = useState<DiscoveryMachineStep>(() =>
    getInitialMachineStep({
      savedStepId: discoveryCall?.currentStepId,
      hasAttempted: existingCrmAttempts > 0,
      hasExistingNotes: initialNotes.trim().length > 0,
    })
  );

  const [scriptMode, setScriptMode] = useState<"live" | "voicemail">("live");
  const [liveScript, setLiveScript] = useState(resolvedScripts.liveAnswer);
  const [voicemailScript, setVoicemailScript] = useState(resolvedScripts.voicemail);
  const [copiedScript, setCopiedScript] = useState(false);

  const [storyNotes, setStoryNotes] = useState(initialNotes);
  const [saveState, setSaveState] = useState<"saved" | "dirty" | "saving" | "error">("saved");
  const [showFullAnswersModal, setShowFullAnswersModal] = useState(false);

  const [callResult, setCallResult] = useState<"answered" | "no_answer" | null>(null);
  const [answeredDisposition, setAnsweredDisposition] =
    useState<Exclude<FinishDiscoveryOutcome, "no_answer">>("completed");
  const [outcomeNote, setOutcomeNote] = useState("");
  const [nextActionLabel, setNextActionLabel] = useState("Follow up with family");
  const [nextActionDate, setNextActionDate] = useState(() =>
    new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)
  );
  const [followUpTime, setFollowUpTime] = useState("10:00");
  const [followUpMethod, setFollowUpMethod] = useState<FollowUpMethodOption>("Phone");
  const [rescheduleTime, setRescheduleTime] = useState("14:30");
  const [declineReason, setDeclineReason] = useState<string>(DECLINE_CLOSING_REASONS[0]);
  const offerOptions = useMemo(
    () => resolveApprovalOfferOptions((workspace as any)?.enrollment?.publishedPlans),
    [(workspace as any)?.enrollment?.publishedPlans]
  );
  const [selectedOfferKey, setSelectedOfferKey] = useState<string>(() => {
    const savedKey =
      (workspace as any)?.enrollment?.activeOffer?.selectedPlanKey ||
      journey?.decision?.selectedPlanKey;
    return savedKey && offerOptions.some((o) => o.key === savedKey)
      ? String(savedKey)
      : "annual_advocacy";
  });
  const [notifyFamily, setNotifyFamily] = useState<boolean>(true);
  const [noAnswerCallCount, setNoAnswerCallCount] = useState<number>(() => {
    const quoSum = buildSessionQuoCallSummary({
      callLogs: (workspace as any)?.callLogs,
      discoveryStartedAt: journey?.discoveryStartedAt,
      expectedCallCount: 0,
    });
    return quoSum.loggedCount;
  });
  const [manualCountEdited, setManualCountEdited] = useState(false);
  const [leftVoicemail, setLeftVoicemail] = useState<boolean>(true);
  const [voicemailTouched, setVoicemailTouched] = useState(false);
  const [noVoicemailReason, setNoVoicemailReason] = useState<NoVoicemailReasonKey | null>(null);
  const [customNoVoicemailReason, setCustomNoVoicemailReason] = useState("");

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Auto-sync session call count from live Quo Call Log whenever new calls arrive (unless manually adjusted)
  useEffect(() => {
    if (manualCountEdited) return;
    const quoSum = buildSessionQuoCallSummary({
      callLogs: (workspace as any)?.callLogs,
      discoveryStartedAt: journey?.discoveryStartedAt,
      expectedCallCount: 0,
    });
    if (quoSum.loggedCount > 0) {
      setNoAnswerCallCount(quoSum.loggedCount);
    }
  }, [(workspace as any)?.callLogs, journey?.discoveryStartedAt, manualCountEdited]);

  useEffect(() => {
    const nextNotes = discoveryCall?.theirStoryNotes || discoveryCall?.additionalNotes || "";
    const hasCrmAtt = (journey?.callAttempts?.length || 0) > 0;
    const quoSum = buildSessionQuoCallSummary({
      callLogs: (workspace as any)?.callLogs,
      discoveryStartedAt: journey?.discoveryStartedAt,
      expectedCallCount: 0,
    });
    setSessionAttemptLogged(false);
    setIsDialingExternal(false);
    setStoryNotes(nextNotes);
    setLiveScript(resolvedScripts.liveAnswer);
    setVoicemailScript(resolvedScripts.voicemail);
    setSaveState("saved");
    setCallResult(null);
    setOutcomeNote("");
    setDeclineReason(DECLINE_CLOSING_REASONS[0]);
    setManualCountEdited(false);
    setNoAnswerCallCount(quoSum.loggedCount);
    setLeftVoicemail(true);
    setVoicemailTouched(false);
    setNoVoicemailReason(null);
    setCustomNoVoicemailReason("");
    setActiveStep(
      getInitialMachineStep({
        savedStepId: discoveryCall?.currentStepId,
        hasAttempted: hasCrmAtt,
        hasExistingNotes: nextNotes.trim().length > 0,
      })
    );
  }, [lead.id]);

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  const quoDevicesQuery = trpc.quo.listMyDevices.useQuery(undefined, {
    retry: false,
    staleTime: 60_000,
  });
  const hasQuoDevice = Array.isArray(quoDevicesQuery.data) && quoDevicesQuery.data.length > 0;

  const saveDiscoveryMutation = trpc.discovery.save.useMutation({
    onSuccess: () => {
      setSaveState("saved");
      onRefresh();
    },
    onError: (err) => {
      setSaveState("error");
      toast.error(err.message || "Could not save discovery call draft");
    },
  });

  const logCallAttemptMutation = trpc.leads.logCallToLead.useMutation({
    onSuccess: () => {
      setSessionAttemptLogged(true);
      setIsDialingExternal(false);
      toast.success("Call attempt recorded on family timeline");
      onRefresh();
    },
    onError: (err) => {
      setIsDialingExternal(false);
      toast.error(err.message || "Could not record call attempt");
    },
  });

  const sendCallToPhoneMutation = trpc.quo.sendCallToPhone.useMutation({
    onSuccess: () => {
      toast.success("Call handoff sent to your connected phone");
      logCallAttemptMutation.mutate({
        leadId: lead.id,
        callNotes: `Discovery call initiated via Quo phone handoff (${scriptMode === "live" ? "Live Answer" : "Voicemail"
          } script ready).`,
      });
    },
    onError: (err) => {
      setIsDialingExternal(false);
      toast.error(err.message || "Phone handoff unavailable — dial externally and record attempt");
    },
  });

  const callState = useMemo(
    () =>
      deriveCallAttemptState({
        journey,
        sessionAttemptLogged,
        isDialing:
          isDialingExternal ||
          sendCallToPhoneMutation.isPending ||
          logCallAttemptMutation.isPending,
        isInLiveSession: false,
      }),
    [
      journey,
      sessionAttemptLogged,
      isDialingExternal,
      sendCallToPhoneMutation.isPending,
      logCallAttemptMutation.isPending,
    ]
  );

  const dialablePhone = normalizeDialablePhone(lead.parentPhone || passData.phone);
  const hasQuoHandoff = Boolean(hasQuoDevice && parentContact?.id && dialablePhone);

  const persistDraft = (overrides?: {
    notes?: string;
    openScr?: string;
    vmScr?: string;
    step?: DiscoveryMachineStep;
  }) => {
    setSaveState("saving");
    saveDiscoveryMutation.mutate({
      leadId: lead.id,
      currentStepId: overrides?.step ?? activeStep,
      theirStoryNotes: overrides?.notes ?? storyNotes,
      openingScript: overrides?.openScr ?? liveScript,
      voicemailScript: overrides?.vmScr ?? voicemailScript,
      status: "In Progress",
    });
  };

  const scheduleAutosave = (overrides?: { notes?: string; openScr?: string; vmScr?: string }) => {
    setSaveState("dirty");
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => persistDraft(overrides), 650);
  };

  const flushPendingSave = () => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    if (saveState === "dirty") persistDraft();
  };

  const handleStepSelect = (targetStep: DiscoveryMachineStep) => {
    flushPendingSave();
    setActiveStep(targetStep);
    saveDiscoveryMutation.mutate({
      leadId: lead.id,
      currentStepId: targetStep,
      theirStoryNotes: storyNotes,
      openingScript: liveScript,
      voicemailScript: voicemailScript,
      status: "In Progress",
    });
  };

  const handleCallFamilyClick = () => {
    if (hasQuoHandoff && parentContact?.id) {
      setIsDialingExternal(true);
      sendCallToPhoneMutation.mutate({ contactId: parentContact.id });
      return;
    }
    if (dialablePhone) {
      setIsDialingExternal(true);
      if (typeof window !== "undefined") window.location.href = `tel:${dialablePhone}`;
      toast.info(
        `Dialer opened for ${lead.parentPhone || dialablePhone}. Click "Record Call Attempt" once dialed.`
      );
      return;
    }
    toast.error(
      "No phone number on file. Add a number in the Family drawer or record an external attempt."
    );
  };

  const handleRecordAttempt = () => {
    const label = lead.parentPhone
      ? `Discovery call attempted to ${lead.parentPhone}`
      : "Discovery call attempted externally";
    logCallAttemptMutation.mutate({
      leadId: lead.id,
      callNotes: `${label} (${scriptMode === "live" ? "Live Answer" : "Voicemail"} script selected).`,
    });
  };

  const activeScriptText = scriptMode === "live" ? liveScript : voicemailScript;
  const mobileScriptRef = useRef<HTMLTextAreaElement | null>(null);

  useLayoutEffect(() => {
    const el = mobileScriptRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.max(el.scrollHeight, 108)}px`;
  }, [activeScriptText, scriptMode, activeStep]);

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(activeScriptText);
      setCopiedScript(true);
      toast.success(`${scriptMode === "live" ? "Live Answer" : "Voicemail"} script copied`);
      setTimeout(() => setCopiedScript(false), 1800);
    } catch {
      toast.error("Could not access clipboard");
    }
  };

  const handleBottomOutcomeShortcut = (choice: "answered" | "no_answer" | "reschedule") => {
    if (choice === "reschedule") {
      setCallResult("answered");
      setAnsweredDisposition("reschedule_needed");
      handleStepSelect(3);
      return;
    }
    if (choice === "answered") {
      if (answeredDisposition === "reschedule_needed") {
        setAnsweredDisposition("completed");
      }
      setCallResult("answered");
      handleStepSelect(2);
      return;
    }
    setCallResult("no_answer");
    if (!voicemailTouched) {
      setLeftVoicemail(scriptMode === "voicemail");
    }
    handleStepSelect(3);
  };

  const handleNoAnswerTaskComplete = (structuredSummaryNote: string, taskId: number | null) => {
    flushPendingSave();
    onCompleteOutcome({
      outcome: "no_answer",
      theirStoryNotes: storyNotes,
      note: structuredSummaryNote,
      nextActionLabel: "Retry discovery call",
      nextActionDate: null,
      rescheduleStartTime: null,
      completeTaskId: taskId,
    });
  };

  const handlePreviewFamilyView = () => {
    const chosenOffer = offerOptions.find((o) => o.key === selectedOfferKey) || offerOptions[0];
    const previewUrl = buildFamilyPortalPreviewUrl({
      leadId: lead.id,
      studentContactId: students?.[0]?.contactId || students?.[0]?.id || null,
      parentContactId: parentContact?.id || lead.contactId || null,
      offerKey: chosenOffer?.key,
    });
    if (typeof window !== "undefined") {
      window.open(previewUrl, "_blank", "noopener,noreferrer");
    }
    toast.info(`Opened Family Portal preview (${chosenOffer?.label || "Annual Advocacy Plan"})`);
  };

  const handleSubmitFinalOutcome = () => {
    flushPendingSave();
    const finalOutcome: FinishDiscoveryOutcome =
      callResult === "no_answer" ? "no_answer" : answeredDisposition;
    const rescheduleIso =
      finalOutcome === "reschedule_needed" && nextActionDate
        ? new Date(`${nextActionDate}T${rescheduleTime || "10:30"}:00`).toISOString()
        : null;
    const chosenOffer = offerOptions.find((o) => o.key === selectedOfferKey) || offerOptions[0];
    const followUpCheckInIso =
      finalOutcome === "follow_up_later"
        ? buildFollowUpCheckInIso(nextActionDate, followUpTime)
        : null;

    onCompleteOutcome({
      outcome: finalOutcome,
      theirStoryNotes: storyNotes,
      note:
        outcomeNote.trim() ||
        (finalOutcome === "no_answer"
          ? "No answer during discovery call attempt."
          : finalOutcome === "completed"
            ? `Family approved for Decision (${chosenOffer?.label || "Annual Advocacy Plan"}).`
            : finalOutcome === "follow_up_later"
              ? `Scheduled ${followUpMethod} check-in for ${nextActionDate} at ${followUpTime}.`
              : finalOutcome === "declined"
                ? `Inquiry closed — ${declineReason.trim() || DECLINE_CLOSING_REASONS[0]}.`
                : `Discovery call outcome recorded (${finalOutcome.replace(/_/g, " ")}).`),
      nextActionLabel:
        finalOutcome === "follow_up_later"
          ? `Check-in via ${followUpMethod}`
          : finalOutcome === "no_answer"
            ? nextActionLabel.trim() || "Retry discovery call"
            : undefined,
      nextActionDate: followUpCheckInIso,
      rescheduleStartTime: rescheduleIso,
      declineReason:
        finalOutcome === "declined"
          ? declineReason.trim() || DECLINE_CLOSING_REASONS[0]
          : undefined,
      approvalOffer:
        finalOutcome === "completed" && chosenOffer
          ? {
              offer: chosenOffer,
              notifyFamily,
            }
          : undefined,
    });
  };

  const step2Props = {
    parentName: lead.parentName,
    studentDisplay,
    storyNotes,
    saveState,
    isSaving: isSavingNotes || saveDiscoveryMutation.isPending,
    onChangeNotes: (val: string) => {
      setStoryNotes(val);
      scheduleAutosave({ notes: val });
    },
    onBlurNotes: flushPendingSave,
    onSaveNow: () => persistDraft(),
    onBackToStep1: () => handleStepSelect(1),
    onContinueToStep3: () => {
      if (!callResult) setCallResult("answered");
      handleStepSelect(3);
    },
  };

  const step3Props = {
    canRecordOutcome: callState.canRecordOutcome,
    answeredDisposition,
    taskCode:
      (workspace as any)?.activeDiscoveryTask?.taskCode ||
      formatDiscoveryTaskCode(null, lead.id),
    timeZoneShort: formatTimeZoneShort(journey?.timeZone || passData.timeZone),
    outcomeNote,
    nextActionLabel,
    nextActionDate,
    followUpTime,
    followUpMethod,
    rescheduleTime,
    declineReason,
    offerOptions,
    selectedOfferKey,
    notifyFamily,
    isCompleting,
    onReturnToStep: handleStepSelect,
    onSelectDisposition: (disp: Exclude<FinishDiscoveryOutcome, "no_answer">) => {
      setCallResult("answered");
      setAnsweredDisposition(disp);
    },
    onSwitchToNoAnswer: () => handleBottomOutcomeShortcut("no_answer"),
    onChangeOutcomeNote: setOutcomeNote,
    onChangeNextActionLabel: setNextActionLabel,
    onChangeNextActionDate: setNextActionDate,
    onChangeFollowUpTime: setFollowUpTime,
    onChangeFollowUpMethod: setFollowUpMethod,
    onChangeRescheduleTime: setRescheduleTime,
    onChangeDeclineReason: setDeclineReason,
    onChangeOfferKey: setSelectedOfferKey,
    onToggleNotifyFamily: setNotifyFamily,
    onPreviewFamilyView: handlePreviewFamilyView,
    onSubmitOutcome: handleSubmitFinalOutcome,
  };

  const isExtendedReschedule =
    activeStep === 3 &&
    callResult !== "no_answer" &&
    answeredDisposition === "reschedule_needed";

  return (
    <div
      className={`dcm-shell ${isExtendedReschedule ? "is-extended-reschedule" : ""}`}
      data-testid="discovery-call-machine"
    >
      {hasUnresolvedMatch((workspace as any)?.doNotServeEvaluation) && (
        <div className="mx-auto max-w-[1380px] mb-2 flex flex-wrap items-center justify-between gap-3 rounded border border-[#c5a059]/50 bg-[#040c1d] px-4 py-2">
          <span className="text-xs text-[#d6e0f0]">
            Restricted record alert detected for this inquiry. Review before dialing or advancing
            services.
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

      {/* ═══════════════════════════════════════════════════════════════════
          DESKTOP (>= 900px): PHOTOREALISTIC 16:9 MACHINED HARDWARE CONSOLE
          ═══════════════════════════════════════════════════════════════════ */}
      <section
        className={`dcm-hw-stage ${isExtendedReschedule ? "is-extended-reschedule" : ""}`}
        aria-label="Discovery Call Process Machine"
      >
        {/* TOP BAND (0% .. 43.25%): Native display:contents in standard mode; locked seamless upper hardware slice in extended reschedule mode */}
        <div className="dcm-hw-top-band">
          <div className="dcm-hw-top-frame">
            <img
              src="/images/discovery-machine/dm-chassis-shell.jpg?v=7"
              alt=""
              aria-hidden="true"
              draggable={false}
              className="dcm-hw-bg"
            />

            {/* 1. Top Header Bar */}
            <button
              type="button"
              onClick={() => {
                flushPendingSave();
                onBackToRack();
              }}
              data-testid="desk-back-to-rack-btn"
              className="dcm-hw-back-btn"
            >
              <ArrowLeft className="w-[1.15cqw] h-[1.15cqw] text-[#e8c678]" aria-hidden="true" />
              <span>Back to Rack</span>
            </button>

            <h1 className="dcm-hw-desk-title">DISCOVERY DESK</h1>

            <div className="dcm-hw-utils">
              <button
                type="button"
                onClick={() => {
                  flushPendingSave();
                  onOpenFullPass();
                }}
                className="dcm-hw-util-pill"
                title="View full Boarding Pass & Family Responses sheet"
              >
                <span>Pass</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  flushPendingSave();
                  onOpenFullWorksheet();
                }}
                className="dcm-hw-util-pill"
                title="Open full 7-step discovery worksheet"
              >
                <ExternalLink className="w-[0.9cqw] h-[0.9cqw] text-[#d8ba7c]" />
                <span>7-Step</span>
              </button>
              <button
                type="button"
                onClick={() => onToggleDrawer("contacts")}
                className={`dcm-hw-util-pill ${openDrawer === "contacts" ? "is-active" : ""}`}
                title="Family Contacts & Students"
              >
                <Users className="w-[0.95cqw] h-[0.95cqw] text-[#d8ba7c]" />
                <span>Family</span>
              </button>
              <button
                type="button"
                onClick={() => onToggleDrawer("history")}
                className={`dcm-hw-util-pill ${openDrawer === "history" ? "is-active" : ""}`}
                title="Lead Activity History"
              >
                <History className="w-[0.95cqw] h-[0.95cqw] text-[#d8ba7c]" />
                <span>({historyCount})</span>
              </button>
            </div>

            {/* 2. Machine Plaque */}
            <div className="dcm-hw-plaque">
              <span className="dcm-hw-plaque-top">DISCOVERY CALL</span>
              <span className="dcm-hw-plaque-sub">PROCESS MACHINE</span>
            </div>

            {/* 3 & 4. Built-In Ticket Bay + 3 Photorealistic Swappable Hardware Stage Bezels */}
            <DiscoveryCallMachineRail
              activeStep={activeStep}
              callState={callState}
              passData={passData}
              studentDisplay={studentDisplay}
              hasNotes={storyNotes.trim().length > 0}
              onOpenFullAnswers={() => setShowFullAnswersModal(true)}
              onSelectStep={handleStepSelect}
            />
          </div>
        </div>

        {/* MIDDLE BAND (43.25% .. 82.70%): Extends seamlessly with photographic side steel pillars in Needs Rescheduling mode */}
        <div className="dcm-hw-mid-band">
          {isExtendedReschedule && (
            <svg
              className="dcm-hw-mid-bg"
              viewBox="0 380.6 1376 347.16"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <image
                href="/images/discovery-machine/dm-chassis-shell.jpg?v=7"
                x="0"
                y="0"
                width="1376"
                height="880"
                preserveAspectRatio="none"
              />
            </svg>
          )}

          {/* 5. Lower Left Bay: Step 1 direct chassis controls OR Step 2 / Step 3 brushed-steel faceplate */}
          {activeStep === 1 ? (
            <DiscoveryMachineStep1Call
              parentPhone={lead.parentPhone}
              dialablePhone={dialablePhone}
              hasQuoHandoff={hasQuoHandoff}
              isSendingQuo={sendCallToPhoneMutation.isPending}
              isLoggingAttempt={logCallAttemptMutation.isPending}
              isDialingExternal={isDialingExternal}
              callState={callState}
              scriptMode={scriptMode}
              activeScriptText={activeScriptText}
              saveState={saveState}
              copiedScript={copiedScript}
              onCallFamily={handleCallFamilyClick}
              onSelectScriptMode={setScriptMode}
              onRecordAttempt={handleRecordAttempt}
              onCopyScript={handleCopyScript}
              onChangeScript={(val) => {
                if (scriptMode === "live") {
                  setLiveScript(val);
                  scheduleAutosave({ openScr: val });
                } else {
                  setVoicemailScript(val);
                  scheduleAutosave({ vmScr: val });
                }
              }}
              onBlurScript={flushPendingSave}
              onContinueToStep2={() => handleStepSelect(2)}
            />
          ) : (
            <div
              className={`dcm-hw-lower-left-cover ${
                activeStep === 3 && callResult === "no_answer"
                  ? "is-no-answer"
                  : activeStep === 3
                    ? "is-outcome-console"
                    : ""
              }`}
            >
              {activeStep === 2 ? (
                <DiscoveryMachineStep2Notes {...step2Props} />
              ) : callResult === "no_answer" ? (
                <DiscoveryMachineNoAnswerPanel
                  leadId={lead.id}
                  callLogs={(workspace as any)?.callLogs}
                  discoveryStartedAt={journey?.discoveryStartedAt}
                  activeDiscoveryTask={(workspace as any)?.activeDiscoveryTask}
                  sessionCallCount={noAnswerCallCount}
                  leftVoicemail={leftVoicemail}
                  noVoicemailReason={noVoicemailReason}
                  customNoVoicemailReason={customNoVoicemailReason}
                  isCompleting={isCompleting}
                  onChangeSessionCallCount={(next) => {
                    setManualCountEdited(true);
                    setNoAnswerCallCount(next);
                  }}
                  onSelectLeftVoicemail={(val) => {
                    setVoicemailTouched(true);
                    setLeftVoicemail(val);
                  }}
                  onSelectNoVoicemailReason={setNoVoicemailReason}
                  onChangeCustomNoVoicemailReason={setCustomNoVoicemailReason}
                  onRefreshQuoLogs={() => {
                    onRefresh();
                    toast.info("Refreshing Quo call logs…");
                  }}
                  onTrackFollowUpProgress={() => {
                    flushPendingSave();
                    onOpenFollowUpDesk();
                  }}
                  onMarkTaskComplete={handleNoAnswerTaskComplete}
                />
              ) : (
                <DiscoveryMachineOutcomePanel {...step3Props} />
              )}
            </div>
          )}
        </div>

        {/* BOTTOM BAND (82.70% .. 100%): Anchored cleanly below extended reschedule bay with zero distortion */}
        <div className="dcm-hw-bottom-band">
          <div className="dcm-hw-bottom-frame">
            {isExtendedReschedule && (
              <img
                src="/images/discovery-machine/dm-chassis-shell.jpg?v=7"
                alt=""
                aria-hidden="true"
                draggable={false}
                className="dcm-hw-bg is-bottom-slice"
              />
            )}

            {/* 7. Bottom Integrated CALL OUTCOME Bar */}
            <div data-testid="dcm-bottom-outcome-strip">
              <div className="dcm-hw-outcome-label">CALL OUTCOME</div>

              <button
                type="button"
                onClick={() => handleBottomOutcomeShortcut("answered")}
                data-testid="dcm-bottom-answered-btn"
                className={`dcm-hw-outcome-btn is-answered ${callResult === "answered" && answeredDisposition !== "reschedule_needed"
                  ? "is-selected-answered"
                  : ""
                  }`}
              >
                <Phone className="w-[1.0cqw] h-[1.0cqw] shrink-0" aria-hidden="true" />
                <span>CONTINUE CALL</span>
              </button>

              <button
                type="button"
                onClick={() => handleBottomOutcomeShortcut("no_answer")}
                data-testid="dcm-bottom-no-answer-btn"
                className={`dcm-hw-outcome-btn is-no-answer ${callResult === "no_answer" ? "is-selected-no-answer" : ""
                  }`}
              >
                <X className="w-[1.1cqw] h-[1.1cqw]" aria-hidden="true" />
                <span>NO ANSWER</span>
              </button>

              <button
                type="button"
                onClick={() => handleBottomOutcomeShortcut("reschedule")}
                data-testid="dcm-bottom-reschedule-btn"
                className={`dcm-hw-outcome-btn is-reschedule ${callResult === "answered" && answeredDisposition === "reschedule_needed"
                  ? "is-selected-reschedule"
                  : ""
                  }`}
              >
                <CalendarClock className="w-[1.05cqw] h-[1.05cqw]" aria-hidden="true" />
                <span>RESCHEDULE</span>
              </button>

              <div className="dcm-hw-outcome-status">
                <CheckCircle2
                  className={`w-[1.2cqw] h-[1.2cqw] shrink-0 ${callState.attemptCount > 0 ? "text-emerald-400" : "text-[#d8ba7c]"
                    }`}
                  aria-hidden="true"
                />
                <span>
                  {callState.attemptCount > 0
                    ? "Call attempt logged — select outcome or reschedule."
                    : "Choose call outcome or reschedule."}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════════════════
          MOBILE / NARROW (< 900px): RESPONSIVE ANGULAR BRUSHED-STEEL STACK
          ═══════════════════════════════════════════════════════════════════ */}
      <section className="dcm-mobile-stage" aria-label="Discovery Call Process Machine Mobile">
        <div className="dcm-mob-crown" aria-hidden="true" />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              flushPendingSave();
              onBackToRack();
            }}
            className="dcm-btn-steel !py-1.5 !text-xs"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[#e8c678]" />
            <span>Back to Rack</span>
          </button>
          <span className="font-serif text-base font-bold tracking-[0.16em] text-[#f0d79d]">
            DISCOVERY DESK
          </span>
        </div>

        {/* Mobile 3-Step Selector */}
        <div className="grid grid-cols-3 gap-2">
          {THREE_CALL_STAGES.map((s) => (
            <button
              key={s.step}
              type="button"
              onClick={() => handleStepSelect(s.step)}
              className={`p-2 rounded border text-center text-[10px] font-serif font-bold uppercase tracking-wider ${activeStep === s.step
                ? "border-[#60a5fa] bg-[#10254b] text-[#f7e1a4]"
                : "border-[#c5a059]/40 bg-[#051024] text-[#b4c6df]"
                }`}
            >
              {s.step}. {s.labelLine1} {s.labelLine2}
            </button>
          ))}
        </div>

        {/* Mobile Active Stage */}
        <div className="dcm-mob-bay space-y-3">
          {activeStep === 1 && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button type="button" onClick={handleCallFamilyClick} className="dcm-btn-gold">
                  <PhoneCall className="w-4 h-4" />
                  <span>CALL CLIENT ({lead.parentPhone || "No Phone"})</span>
                </button>
                <button
                  type="button"
                  onClick={handleRecordAttempt}
                  className={callState.canRecordOutcome ? "dcm-btn-steel" : "dcm-btn-gold"}
                >
                  {callState.canRecordOutcome ? "Log Attempt" : "Record Call Attempt"}
                </button>
              </div>
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => setScriptMode("live")}
                  className={`dcm-script-radio-btn ${scriptMode === "live" ? "is-active" : ""}`}
                >
                  <span className="dcm-radio-led" />
                  <span>LIVE ANSWER</span>
                </button>
                <button
                  type="button"
                  onClick={() => setScriptMode("voicemail")}
                  className={`dcm-script-radio-btn ${scriptMode === "voicemail" ? "is-active" : ""}`}
                >
                  <span className="dcm-radio-led" />
                  <span>VOICEMAIL</span>
                </button>
              </div>
              <textarea
                ref={mobileScriptRef}
                rows={4}
                value={activeScriptText}
                onChange={(e) => {
                  const val = e.target.value;
                  if (scriptMode === "live") {
                    setLiveScript(val);
                    scheduleAutosave({ openScr: val });
                  } else {
                    setVoicemailScript(val);
                    scheduleAutosave({ vmScr: val });
                  }
                }}
                onBlur={flushPendingSave}
                className="w-full rounded border border-[#243b61] bg-[#02091b] p-3.5 font-sans font-semibold text-lg leading-relaxed text-white overflow-hidden resize-none"
              />
              <div className="flex justify-between gap-2">
                <button type="button" onClick={handleCopyScript} className="dcm-btn-steel">
                  {copiedScript ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedScript ? "Copied" : "Copy Script"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowFullAnswersModal(true)}
                  className="dcm-btn-steel"
                >
                  Review Full Answers
                </button>
              </div>
            </>
          )}
          {activeStep === 2 && <DiscoveryMachineStep2Notes {...step2Props} />}
          {activeStep === 3 &&
            (callResult === "no_answer" ? (
              <DiscoveryMachineNoAnswerPanel
                leadId={lead.id}
                callLogs={(workspace as any)?.callLogs}
                discoveryStartedAt={journey?.discoveryStartedAt}
                activeDiscoveryTask={(workspace as any)?.activeDiscoveryTask}
                sessionCallCount={noAnswerCallCount}
                leftVoicemail={leftVoicemail}
                noVoicemailReason={noVoicemailReason}
                customNoVoicemailReason={customNoVoicemailReason}
                isCompleting={isCompleting}
                onChangeSessionCallCount={(next) => {
                  setManualCountEdited(true);
                  setNoAnswerCallCount(next);
                }}
                onSelectLeftVoicemail={(val) => {
                  setVoicemailTouched(true);
                  setLeftVoicemail(val);
                }}
                onSelectNoVoicemailReason={setNoVoicemailReason}
                onChangeCustomNoVoicemailReason={setCustomNoVoicemailReason}
                onRefreshQuoLogs={() => {
                  onRefresh();
                  toast.info("Refreshing Quo call logs…");
                }}
                onTrackFollowUpProgress={() => {
                  flushPendingSave();
                  onOpenFollowUpDesk();
                }}
                onMarkTaskComplete={handleNoAnswerTaskComplete}
              />
            ) : (
              <DiscoveryMachineOutcomePanel {...step3Props} />
            ))}
        </div>
        <div className="dcm-mob-crown" aria-hidden="true" />
      </section>

      <DiscoveryMachineFullAnswersModal
        open={showFullAnswersModal}
        passData={passData}
        studentDisplay={studentDisplay}
        whyReachedOut={whyReachedOut}
        onClose={() => setShowFullAnswersModal(false)}
        onOpenFullPassSheet={() => {
          setShowFullAnswersModal(false);
          flushPendingSave();
          onOpenFullPass();
        }}
      />
    </div>
  );
}
