import React, { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useRoute } from "wouter";
import { ArrowLeft, Loader2, Search } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { ScopedErrorBoundary } from "@/components/ScopedErrorBoundary";
import PageIdBadge from "@/components/PageIdBadge";
import {
  broadcastPageId,
  resolveRecordsReviewStepId,
} from "@/lib/pageIdRegistry";
import { buildRecordsReviewPath } from "@/lib/recordsReviewLaunch";
import { RecordsIntakeScreen } from "@/components/records-review/RecordsIntakeScreen";
import { StudentProfileScreen } from "@/components/records-review/StudentProfileScreen";
import { ParentConcernsScreen } from "@/components/records-review/ParentConcernsScreen";
import { EvaluationsScreen } from "@/components/records-review/EvaluationsScreen";
import { IepAnalysisScreen } from "@/components/records-review/IepAnalysisScreen";
import { AlignmentScreen } from "@/components/records-review/AlignmentScreen";
import { FindingsScreen } from "@/components/records-review/FindingsScreen";
import { AdvocateVerifyScreen } from "@/components/records-review/AdvocateVerifyScreen";
import { FinalizeScreen } from "@/components/records-review/FinalizeScreen";
import { RecordsBinderScreen } from "@/components/records-review/RecordsBinderScreen";
import { RecordsReviewTopRail } from "@/components/records-review/RecordsReviewTopRail";
import { OverheadPneumaticCarriers } from "@/components/records-review/OverheadPneumaticCarriers";
import { RreGuidedDirectorPlaque } from "@/components/records-review/RreGuidedDirectorPlaque";
import type { MasterOperatingMode } from "@/components/records-review/RreMasterAutomationConsole";
import { buildRreCroftyDirective } from "@/components/records-review/rreCroftyDirectives";
import { useRegisterCroftyDirective } from "@/contexts/CroftyContext";
import type { Step2ProfileState } from "@/components/records-review/studentProfileSections";
import type { Step3ConcernsState } from "@/components/records-review/parentConcernsData";
import type { Step4EvaluationsState } from "@/components/records-review/evaluationsData";
import type { Step5IepAnalysisState } from "@/components/records-review/iepAnalysisData";
import type { Step6AlignmentState } from "@/components/records-review/alignmentData";
import type { Step7FindingsState } from "@/components/records-review/findingsData";
import type { Step8VerifyState } from "@/components/records-review/advocateVerifyData";
import type { Step9FinalizeState } from "@/components/records-review/finalizeData";
import "@/styles/recordsReviewEngine.css";

const RRE_ASSET_VERSION = "20261208-ovals4k";

function parseStepNumber(raw: string | undefined | null): number | null {
  if (!raw) return null;
  const n = Number(raw);
  if (!Number.isFinite(n)) return null;
  return Math.max(1, Math.min(10, Math.trunc(n)));
}

function formatStatusLabel(status: string | undefined | null): string {
  if (status === "completed") return "Completed";
  if (status === "in_progress") return "In Progress";
  return "Not Started";
}

function RecordsReviewEngineContent() {
  const { user } = useAuth();
  const [location, setLocation] = useLocation();

  const [mStuStep, pStuStep] = useRoute("/students/:studentId/records-review/step/:step");
  const [mStuBase, pStuBase] = useRoute("/students/:studentId/records-review");
  const [mConStep, pConStep] = useRoute("/contacts/:studentId/records-review/step/:step");
  const [mConBase, pConBase] = useRoute("/contacts/:studentId/records-review");
  const [mDirectStep, pDirectStep] = useRoute("/records-review/:studentId/step/:step");
  const [mDirectBase, pDirectBase] = useRoute("/records-review/:studentId");

  const rawStudentId =
    (mStuStep && pStuStep?.studentId) ||
    (mStuBase && pStuBase?.studentId) ||
    (mConStep && pConStep?.studentId) ||
    (mConBase && pConBase?.studentId) ||
    (mDirectStep && pDirectStep?.studentId) ||
    (mDirectBase && pDirectBase?.studentId) ||
    null;

  const explicitPathStep = parseStepNumber(
    (mStuStep && pStuStep?.step) ||
      (mConStep && pConStep?.step) ||
      (mDirectStep && pDirectStep?.step) ||
      null
  );

  const searchParams = useMemo(() => {
    const searchStr =
      typeof window !== "undefined" ? window.location.search : "";
    return new URLSearchParams(searchStr);
  }, [location]);

  const explicitQueryStep = parseStepNumber(searchParams.get("step"));
  const explicitUrlStep = explicitPathStep ?? explicitQueryStep;

  const taskId = useMemo(() => {
    const raw = searchParams.get("taskId");
    const n = raw ? Number(raw) : NaN;
    return Number.isFinite(n) && n > 0 ? n : undefined;
  }, [searchParams]);

  const taskKind = useMemo(() => {
    const raw = searchParams.get("taskKind");
    return raw === "general" || raw === "project" ? raw : undefined;
  }, [searchParams]);

  const numericStudentId = useMemo(() => {
    if (!rawStudentId) return null;
    const n = Number(rawStudentId);
    return Number.isFinite(n) && n > 0 ? n : null;
  }, [rawStudentId]);

  // Strictly advocate/staff only
  if (user && user.role === "client") {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center p-8 text-center">
        <h1 className="text-lg font-semibold text-foreground">Advocate Access Only</h1>
        <p className="text-sm text-muted-foreground mt-1 max-w-md">
          The Records Review Engine is an internal workspace for Waypoint advocates and staff.
        </p>
        <button
          type="button"
          onClick={() => setLocation("/portal")}
          className="mt-4 px-4 py-2 rounded-md border text-sm font-medium hover:bg-accent cursor-pointer"
        >
          Return to Portal
        </button>
      </div>
    );
  }

  // Advocate Tools Hub index when no specific studentId is in the URL
  if (!numericStudentId) {
    return (
      <RecordsReviewStudentIndex
        taskId={taskId}
        taskKind={taskKind}
        onSelectStudent={(sid) =>
          setLocation(buildRecordsReviewPath(sid, { taskId, taskKind }))
        }
        onBack={() => setLocation("/tools")}
      />
    );
  }

  return (
    <RecordsReviewStudentWorkspace
      studentContactId={numericStudentId}
      explicitUrlStep={explicitUrlStep}
      taskId={taskId}
      taskKind={taskKind}
      onNavigate={setLocation}
    />
  );
}

function RecordsReviewStudentIndex({
  taskId,
  taskKind,
  onSelectStudent,
  onBack,
}: {
  taskId?: number;
  taskKind?: "general" | "project";
  onSelectStudent: (studentId: number) => void;
  onBack: () => void;
}) {
  const [search, setSearch] = useState("");
  const { data: activeData, isLoading: loadingSessions } =
    trpc.recordsReviewEngine.listActive.useQuery();
  const { data: contacts = [], isLoading: loadingContacts } =
    trpc.contacts.list.useQuery();

  useEffect(() => {
    broadcastPageId("PG-056");
  }, []);

  const students = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = (contacts as Array<Record<string, unknown>>).filter(
      (c) =>
        c.jobTitle === "Student" ||
        Boolean(c.parentContactId) ||
        Boolean(c.studentStatus)
    );
    if (!q) return list;
    return list.filter((c) => {
      const full = `${c.firstName || ""} ${c.lastName || ""} ${c.caseId || ""}`.toLowerCase();
      return full.includes(q);
    });
  }, [contacts, search]);

  const activeSessions = activeData?.sessions ?? [];

  return (
    <div className="w-full h-full overflow-y-auto px-4 py-4 bg-[#030A16]">
    <div className="min-h-[85vh] bg-[#07162B] text-[#FFF4D4] p-6 max-w-5xl mx-auto space-y-6 rounded-xl border border-[#3A2C18]">
      <PageIdBadge id="PG-056" name="Records Review Engine" />

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#3A2C18] pb-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-[#3A2C18] bg-[#020A17] text-sm font-medium text-[#D8C7A5] hover:text-[#FFF4D4] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Tools
          </button>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl font-serif font-bold text-[#FFF4D4]">
                Records Review Engine
              </h1>
              <span className="text-sm font-mono px-2.5 py-0.5 rounded border border-[#C5A059]/60 text-[#FFE394]">
                PG-056
              </span>
            </div>
            <p className="text-sm text-[#C6B697] mt-0.5">
              Advocate-only multi-screen workspace · Select a student to start or resume a review
              {taskId ? ` (Task #${taskId}${taskKind ? ` · ${taskKind}` : ""})` : ""}
            </p>
          </div>
        </div>
      </div>

      {activeSessions.length > 0 && (
        <div className="space-y-2.5">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-[#C6B697]">
            Resume Active Student Reviews
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {activeSessions.map((s) => {
              const stepInfo = resolveRecordsReviewStepId(s.currentStep);
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onSelectStudent(s.studentContactId)}
                  className="text-left p-3.5 rounded-lg bg-[#05142B]/90 border border-[#3A2C18] hover:border-[#C5A059]/75 transition-colors cursor-pointer flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-base font-medium truncate text-[#FFF4D4]">
                      {s.studentName}
                      {s.caseId ? ` · #${s.caseId}` : ""}
                    </div>
                    <div className="text-sm text-[#C6B697] truncate mt-0.5">
                      Screen {s.currentStep} · {formatStatusLabel(s.status)}
                      {s.lastEditedByName ? ` · Last: ${s.lastEditedByName}` : ""}
                    </div>
                  </div>
                  <span className="text-sm font-mono px-2.5 py-0.5 rounded border border-[#C5A059]/50 text-[#FFE394] shrink-0">
                    {stepInfo.id}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-[#C6B697]">
            All Students
          </h2>
          <div className="relative w-72">
            <Search className="w-4 h-4 text-[#A69371] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search student name or case ID..."
              className="w-full h-10 pl-9 pr-3 rounded-md border border-[#3A2C18] bg-[#020A17] text-sm text-[#FFF4D4] focus:outline-none focus:border-[#C5A059]"
            />
          </div>
        </div>

        {loadingSessions || loadingContacts ? (
          <div className="flex items-center gap-2 text-sm text-[#C6B697] py-6">
            <Loader2 className="w-4 h-4 animate-spin" />
            Loading students...
          </div>
        ) : students.length === 0 ? (
          <div className="text-sm text-[#C6B697] border border-[#3A2C18] rounded-lg p-6 text-center">
            No matching students found.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {students.map((c) => {
              const sid = Number(c.id);
              const name =
                `${c.firstName || ""} ${c.lastName || ""}`.trim() || `Student #${sid}`;
              return (
                <button
                  key={sid}
                  type="button"
                  onClick={() => onSelectStudent(sid)}
                  className="text-left px-3.5 py-3 rounded-lg bg-[#05142B]/85 border border-[#3A2C18] hover:border-[#C5A059]/75 transition-colors cursor-pointer"
                >
                  <div className="text-base font-medium truncate text-[#FFF4D4]">{name}</div>
                  <div className="text-sm text-[#C6B697] truncate mt-0.5">
                    {c.caseId ? `Case #${c.caseId}` : `ID #${sid}`}
                    {c.gradeLevel ? ` · Grade ${c.gradeLevel}` : ""}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
    </div>
  );
}

function RecordsReviewStudentWorkspace({
  studentContactId,
  explicitUrlStep,
  taskId,
  taskKind,
  onNavigate,
}: {
  studentContactId: number;
  explicitUrlStep: number | null;
  taskId?: number;
  taskKind?: "general" | "project";
  onNavigate: (path: string) => void;
}) {
  const utils = trpc.useUtils();
  const initializedStudentRef = useRef<number | null>(null);
  const [activeStep, setActiveStep] = useState<number>(explicitUrlStep ?? 1);
  const [carrierSignal, setCarrierSignal] = useState<number>(0);
  const [selectedReviewId, setSelectedReviewId] = useState<number | undefined>(undefined);

  const sessionQuery = trpc.recordsReviewEngine.getOrCreate.useQuery(
    {
      studentContactId,
      taskId,
      taskKind,
    },
    { enabled: studentContactId > 0 }
  );

  const workspaceStateQuery = trpc.recordsReviewEngine.getWorkspaceState.useQuery(
    { studentContactId, reviewId: selectedReviewId },
    {
      enabled: studentContactId > 0,
      refetchInterval: (query) => {
        const st = query.state.data?.latestJob?.job?.status;
        return st === "queued" || st === "running" ? 2500 : false;
      },
    }
  );

  const bundleQuery = trpc.recordsReviewEngine.prepareBundle.useQuery(
    { studentContactId },
    { enabled: studentContactId > 0 }
  );

  const invalidateRreQueries = () => {
    utils.recordsReviewEngine.getOrCreate.invalidate({ studentContactId });
    utils.recordsReviewEngine.getWorkspaceState.invalidate({ studentContactId });
    utils.recordsReviewEngine.getSummaryByStudent.invalidate({ studentContactId });
    utils.recordsReviewEngine.listActive.invalidate();
  };

  const setOperatingModeMutation = trpc.recordsReviewEngine.setOperatingMode.useMutation({
    onSuccess: (updated) => {
      invalidateRreQueries();
      toast.success(`Master Automation Key set to ${updated.operatingMode.replace(/_/g, " ").toUpperCase()}`);
    },
    onError: (err) => toast.error(err.message || "Unable to switch operating mode"),
  });

  const runFullReviewMutation = trpc.recordsReviewEngine.runFullReview.useMutation({
    onSuccess: (res) => {
      setCarrierSignal((n) => n + 1);
      invalidateRreQueries();
      const jobStatus = res.snapshot?.latestJob?.job?.status || res.job.status;
      if (jobStatus === "completed") {
        toast.success(
          "Full Records Review & Blueprint Call draft prepared! Open Station 08 to verify & approve."
        );
      } else if (jobStatus === "completed_with_exceptions") {
        toast.warning(
          "Full review prepared with open exceptions requiring advocate review on Station 08."
        );
      } else {
        toast.info(
          `Full Records Review queued (${res.job.aiPolicyMode}). Progress persists even if you close this tab.`
        );
      }
    },
    onError: (err) => toast.error(err.message || "Failed to initiate full Records Review"),
  });

  const prepareStationMutation = trpc.recordsReviewEngine.prepareStation.useMutation({
    onSuccess: (res) => {
      setCarrierSignal((n) => n + 1);
      invalidateRreQueries();
      toast.success(`Station ${String(res.stageNumber).padStart(2, "0")} automatically prepared.`);
    },
    onError: (err) => toast.error(err.message || "Station preparation failed"),
  });

  const persistVerifiedProfileMutation =
    trpc.recordsReviewEngine.persistVerifiedStudentProfile.useMutation({
      onSuccess: (res) => {
        if (res.updatedFields.length > 0) {
          toast.success(
            `Persisted ${res.updatedFields.length} verified student profile field(s) to CRM.`
          );
        }
      },
      onError: (err) => toast.error(err.message || "Failed to persist student profile to CRM"),
    });

  const approveReviewMutation = trpc.recordsReviewEngine.approveReviewCycle.useMutation({
    onSuccess: () => invalidateRreQueries(),
    onError: (err) => toast.error(err.message || "Review approval blocked"),
  });

  const executeFinalDispatchMutation = trpc.recordsReviewEngine.executeFinalDispatch.useMutation({
    onSuccess: (res) => {
      setCarrierSignal((n) => n + 1);
      invalidateRreQueries();
      if (res.caseCompassDraftId) {
        toast.info("Created pending Case Compass draft for separate approval.");
      }
    },
    onError: (err) => toast.error(err.message || "Final dispatch failed"),
  });

  const createSupplementalMutation = trpc.recordsReviewEngine.createSupplementalCycle.useMutation({
    onSuccess: (cycle) => {
      setSelectedReviewId(cycle.id);
      invalidateRreQueries();
      toast.success(`Started Supplemental Review ${cycle.reviewCode} (Cycle #${cycle.cycleNumber}).`);
    },
    onError: (err) => toast.error(err.message || "Unable to create supplemental review"),
  });

  const saveProgressMutation = trpc.recordsReviewEngine.saveProgress.useMutation({
    onSuccess: (res) => {
      utils.recordsReviewEngine.getOrCreate.invalidate({ studentContactId });
      utils.recordsReviewEngine.getSummaryByStudent.invalidate({ studentContactId });
      utils.recordsReviewEngine.listActive.invalidate();
      if (res.session?.currentStep) {
        setActiveStep(res.session.currentStep);
      }
    },
    onError: (err) => {
      toast.error(err.message || "Failed to save Records Review Engine progress");
    },
  });

  useEffect(() => {
    if (initializedStudentRef.current !== studentContactId) {
      initializedStudentRef.current = null;
    }
  }, [studentContactId]);

  const activeReview = workspaceStateQuery.data?.review;
  const activeOperatingMode: MasterOperatingMode =
    activeReview?.operatingMode === "fully_automated" ||
    activeReview?.operatingMode === "assisted"
      ? activeReview.operatingMode
      : "guided";
  const isLockedReadOnly = Boolean(
    activeReview?.lockedAt || activeReview?.releaseStatus === "finalized"
  );
  const openExceptions = useMemo(
    () => (workspaceStateQuery.data?.exceptions ?? []).filter((e) => e.status === "open"),
    [workspaceStateQuery.data?.exceptions]
  );

  const handleSelectOperatingMode = (mode: MasterOperatingMode) => {
    if (!activeReview) return;
    setOperatingModeMutation.mutate({
      reviewId: activeReview.id,
      expectedVersion: activeReview.version,
      operatingMode: mode,
    });
  };

  const handleRunFullReview = () => {
    runFullReviewMutation.mutate({
      studentContactId,
      reviewId: activeReview?.id,
      operatingMode: activeOperatingMode,
      enableAiSynthesis: true,
      executeImmediately: true,
      background: true,
    });
  };

  const handlePrepareCurrentStation = () => {
    prepareStationMutation.mutate({
      studentContactId,
      reviewId: activeReview?.id,
      stageNumber: Math.max(1, Math.min(9, activeStep)),
      operatingMode: activeOperatingMode,
      enableAiSynthesis: true,
    });
  };

  const handleApproveReviewCycle = async (params: {
    checklistConfirmedCount: number;
    checklistRequiredCount: number;
    allowDocumentedLimitations: boolean;
  }): Promise<boolean> => {
    if (!activeReview) return true;
    try {
      await approveReviewMutation.mutateAsync({
        reviewId: activeReview.id,
        expectedVersion: activeReview.version,
        checklistConfirmedCount: params.checklistConfirmedCount,
        checklistRequiredCount: params.checklistRequiredCount,
        allowDocumentedLimitations: params.allowDocumentedLimitations,
      });
      return true;
    } catch {
      return false;
    }
  };

  const handleExecuteFinalDispatch = async (releases: {
    case_records: boolean;
    parent_portal: boolean;
    blueprint_call: boolean;
    follow_up_tasks: boolean;
    case_compass: boolean;
  }): Promise<boolean> => {
    if (!activeReview) return true;
    try {
      await executeFinalDispatchMutation.mutateAsync({
        reviewId: activeReview.id,
        studentContactId,
        expectedVersion: activeReview.version,
        releases,
      });
      return true;
    } catch {
      return false;
    }
  };

  const rawSession = sessionQuery.data?.session;
  const session = useMemo(() => {
    const artifacts = workspaceStateQuery.data?.stageArtifacts as
      | Record<number, { workingData?: unknown }>
      | undefined;
    if (!rawSession && !artifacts) return rawSession;
    let parsed: Record<string, unknown> = {};
    try {
      parsed = rawSession?.stepDataJson ? JSON.parse(rawSession.stepDataJson) : {};
    } catch {
      parsed = {};
    }
    const stageKeyMap: Record<number, string> = {
      1: "step_1_intake",
      2: "step_2_profile",
      3: "step_3_concerns",
      4: "step_4_evaluations",
      5: "step_5_iep_analysis",
      6: "step_6_alignment",
      7: "step_7_findings",
      8: "step_8_verify",
      9: "step_9_finalize",
    };
    if (artifacts) {
      for (const [numStr, key] of Object.entries(stageKeyMap)) {
        const wd = artifacts[Number(numStr)]?.workingData;
        if (wd && typeof wd === "object") {
          parsed[key] = wd;
        }
      }
    }
    return {
      ...(rawSession ?? {}),
      stepDataJson: JSON.stringify(parsed),
    } as typeof rawSession;
  }, [rawSession, workspaceStateQuery.data?.stageArtifacts]);

  useEffect(() => {
    if (!session) return;
    if (initializedStudentRef.current === studentContactId) return;
    initializedStudentRef.current = studentContactId;

    if (explicitUrlStep !== null) {
      setActiveStep(explicitUrlStep);
      if (session.currentStep !== explicitUrlStep) {
        saveProgressMutation.mutate({
          studentContactId,
          currentStep: explicitUrlStep,
          taskId,
          taskKind,
        });
      }
    } else {
      setActiveStep(session.currentStep || 1);
    }
  }, [sessionQuery.data?.session, studentContactId, explicitUrlStep]);

  const currentStepInfo = useMemo(
    () => resolveRecordsReviewStepId(activeStep),
    [activeStep]
  );

  useEffect(() => {
    broadcastPageId(currentStepInfo);
  }, [currentStepInfo]);

  const handleSelectStep = (stepNumber: number) => {
    const clamped = Math.max(1, Math.min(10, stepNumber));
    setActiveStep(clamped);
    setCarrierSignal((n) => n + 1);
    onNavigate(buildRecordsReviewPath(studentContactId, { step: clamped, taskId, taskKind }));
    saveProgressMutation.mutate({
      studentContactId,
      currentStep: clamped,
      status:
        sessionQuery.data?.session?.status === "completed"
          ? "completed"
          : "in_progress",
      taskId,
      taskKind,
    });
  };

  const handleSaveNotes = (step: number, notes: string) => {
    saveProgressMutation.mutate({
      studentContactId,
      currentStep: step,
      status:
        sessionQuery.data?.session?.status === "completed"
          ? "completed"
          : "in_progress",
      taskId,
      taskKind,
      stepDataPatch: { [`step_${step}_notes`]: notes },
    });
  };

  const handleSaveStepPayload = (
    stepNum: number,
    patchKey: string,
    payload: unknown,
    nextStep?: number
  ) => {
    const targetStep = nextStep ? Math.max(1, Math.min(10, nextStep)) : stepNum;
    if (nextStep) {
      setActiveStep(targetStep);
      setCarrierSignal((n) => n + 1);
      onNavigate(buildRecordsReviewPath(studentContactId, { step: targetStep, taskId, taskKind }));
    }
    saveProgressMutation.mutate({
      studentContactId,
      currentStep: targetStep,
      status:
        sessionQuery.data?.session?.status === "completed"
          ? "completed"
          : "in_progress",
      taskId,
      taskKind,
      stepDataPatch: { [patchKey]: payload },
    });
  };

  const handleSaveStep2Profile = (profile: Step2ProfileState, nextStep?: number) => {
    handleSaveStepPayload(2, "step_2_profile", profile, nextStep);
    if (nextStep && profile?.values) {
      persistVerifiedProfileMutation.mutate({
        studentContactId,
        reviewId: workspaceStateQuery.data?.review?.id,
        values: {
          identity: profile.values.identity,
          eligibility: profile.values.eligibility,
          diagnoses: profile.values.diagnoses,
          history: profile.values.history,
          needs: profile.values.needs,
        },
      });
    }
  };
  const handleSaveStep3Concerns = (concernsState: Step3ConcernsState, nextStep?: number) =>
    handleSaveStepPayload(3, "step_3_concerns", concernsState, nextStep);
  const handleSaveStep4Evaluations = (evalState: Step4EvaluationsState, nextStep?: number) =>
    handleSaveStepPayload(4, "step_4_evaluations", evalState, nextStep);
  const handleSaveStep5IepAnalysis = (iepState: Step5IepAnalysisState, nextStep?: number) =>
    handleSaveStepPayload(5, "step_5_iep_analysis", iepState, nextStep);
  const handleSaveStep6Alignment = (alignState: Step6AlignmentState, nextStep?: number) =>
    handleSaveStepPayload(6, "step_6_alignment", alignState, nextStep);
  const handleSaveStep7Findings = (findingsState: Step7FindingsState, nextStep?: number) =>
    handleSaveStepPayload(7, "step_7_findings", findingsState, nextStep);
  const handleSaveStep8Verify = (verifyState: Step8VerifyState, nextStep?: number) =>
    handleSaveStepPayload(8, "step_8_verify", verifyState, nextStep);
  const handleSaveStep9Finalize = (
    finalizeState: Step9FinalizeState,
    markCompleted: boolean
  ) => {
    if (markCompleted) {
      setCarrierSignal((n) => n + 1);
    }
    saveProgressMutation.mutate({
      studentContactId,
      currentStep: 9,
      status:
        markCompleted || sessionQuery.data?.session?.status === "completed"
          ? "completed"
          : "in_progress",
      taskId,
      taskKind,
      stepDataPatch: { step_9_finalize: finalizeState },
    });
  };

  const handleToggleComplete = () => {
    const isCompleted = sessionQuery.data?.session?.status === "completed";
    saveProgressMutation.mutate({
      studentContactId,
      currentStep: activeStep,
      status: isCompleted ? "in_progress" : "completed",
      taskId,
      taskKind,
    });
  };

  const student = sessionQuery.data?.student;
  const studentFullName = student?.fullName || `Student #${studentContactId}`;
  const isIntakeStep = activeStep <= 1;
  const isConcernsStep = activeStep === 3;
  const isEvaluationsStep = activeStep === 4;
  const isIepAnalysisStep = activeStep === 5;
  const isAlignmentStep = activeStep === 6;
  const isFindingsStep = activeStep === 7;
  const isVerifyStep = activeStep === 8;
  const isFinalizeStep = activeStep === 9;

  const parsedStepData = useMemo<Record<string, unknown>>(() => {
    if (!session?.stepDataJson) return {};
    try {
      const parsed = JSON.parse(session.stepDataJson);
      return parsed && typeof parsed === "object"
        ? (parsed as Record<string, unknown>)
        : {};
    } catch {
      return {};
    }
  }, [session?.stepDataJson]);

  const croftyDirective = useMemo(
    () =>
      buildRreCroftyDirective({
        activeStep,
        pageId: currentStepInfo.id,
        pageName: currentStepInfo.name,
        studentContactId,
        studentDisplayName: studentFullName,
        caseId: student?.caseId ?? null,
        operatingMode: activeOperatingMode,
        aiPolicyMode: workspaceStateQuery.data?.aiPolicy?.aiRoutingMode ?? null,
        isLockedReadOnly,
        reviewApprovalStatus: activeReview?.approvalStatus ?? null,
        reviewReleaseStatus: activeReview?.releaseStatus ?? null,
        sessionStatus: session?.status ?? null,
        livingConcernsCount: workspaceStateQuery.data?.livingConcerns?.length ?? 0,
        bundle: bundleQuery.data
          ? {
              documents: bundleQuery.data.documents,
              indexedDocuments: bundleQuery.data.indexedDocuments,
            }
          : null,
        stepData: parsedStepData,
        openExceptions,
        latestJob: workspaceStateQuery.data?.latestJob?.job ?? null,
        onOpenDocumentsTab: () =>
          onNavigate(`/students/${studentContactId}?tab=documents`),
        onRunFullReview: handleRunFullReview,
        onSelectStep: handleSelectStep,
        onOpenBlueprintCall: () =>
          onNavigate(`/meeting-workspace/${studentContactId}?tab=blueprint`),
      }),
    [
      activeStep,
      currentStepInfo.id,
      currentStepInfo.name,
      studentContactId,
      studentFullName,
      student?.caseId,
      activeOperatingMode,
      workspaceStateQuery.data?.aiPolicy?.aiRoutingMode,
      workspaceStateQuery.data?.livingConcerns?.length,
      workspaceStateQuery.data?.latestJob?.job,
      isLockedReadOnly,
      activeReview?.approvalStatus,
      activeReview?.releaseStatus,
      session?.status,
      bundleQuery.data,
      parsedStepData,
      openExceptions,
    ]
  );

  useRegisterCroftyDirective(croftyDirective);

  return (
    <>
      <PageIdBadge id={currentStepInfo.id} name={currentStepInfo.name} />
      <div className="wp-rre-viewport">
        <div className="wp-rre-stage">
          {/* All 4K shells stay mounted with identical 0%..21.4% top rail for 0.0px shift & 0ms switch */}
          <img
            src={`/assets/records-review/rre-intake-shell-4k.webp?v=${RRE_ASSET_VERSION}`}
            alt="Waypoint Advocates Records Intake Pneumatic Cockpit"
            className={`wp-rre-backdrop-img ${isIntakeStep ? "opacity-100" : "opacity-0"}`}
            draggable={false}
          />
          <img
            src={`/assets/records-review/rre-concerns-shell-4k.webp?v=${RRE_ASSET_VERSION}`}
            alt="Waypoint Advocates Parent Concerns Station"
            className={`wp-rre-backdrop-img ${isConcernsStep ? "opacity-100" : "opacity-0"}`}
            draggable={false}
          />
          <img
            src={`/assets/records-review/rre-evaluations-shell-4k.webp?v=${RRE_ASSET_VERSION}`}
            alt="Waypoint Advocates Evaluation Analysis Station"
            className={`wp-rre-backdrop-img ${isEvaluationsStep ? "opacity-100" : "opacity-0"}`}
            draggable={false}
          />
          <img
            src={`/assets/records-review/rre-iep-analysis-shell-4k.webp?v=${RRE_ASSET_VERSION}`}
            alt="Waypoint Advocates IEP Analysis Station"
            className={`wp-rre-backdrop-img ${isIepAnalysisStep ? "opacity-100" : "opacity-0"}`}
            draggable={false}
          />
          <img
            src={`/assets/records-review/rre-alignment-shell-4k.webp?v=${RRE_ASSET_VERSION}`}
            alt="Waypoint Advocates Alignment Station"
            className={`wp-rre-backdrop-img ${isAlignmentStep ? "opacity-100" : "opacity-0"}`}
            draggable={false}
          />
          <img
            src={`/assets/records-review/rre-findings-shell-4k.webp?v=${RRE_ASSET_VERSION}`}
            alt="Waypoint Advocates Findings & Recommendations Station"
            className={`wp-rre-backdrop-img ${isFindingsStep ? "opacity-100" : "opacity-0"}`}
            draggable={false}
          />
          <img
            src={`/assets/records-review/rre-verify-shell-4k.webp?v=${RRE_ASSET_VERSION}`}
            alt="Waypoint Advocates Advocate Verification Station"
            className={`wp-rre-backdrop-img ${isVerifyStep ? "opacity-100" : "opacity-0"}`}
            draggable={false}
          />
          <img
            src={`/assets/records-review/rre-finalize-shell-4k.webp?v=${RRE_ASSET_VERSION}`}
            alt="Waypoint Advocates Records Review Finalization Station"
            className={`wp-rre-backdrop-img ${isFinalizeStep ? "opacity-100" : "opacity-0"}`}
            draggable={false}
          />
          <img
            src={`/assets/records-review/rre-binder-shell-4k.webp?v=${RRE_ASSET_VERSION}`}
            alt="Waypoint Advocates Case Binder"
            className={`wp-rre-backdrop-img ${!isIntakeStep && !isConcernsStep && !isEvaluationsStep && !isIepAnalysisStep && !isAlignmentStep && !isFindingsStep && !isVerifyStep && !isFinalizeStep ? "opacity-100" : "opacity-0"}`}
            draggable={false}
          />

          {/* Ambient 4K Pneumatic Tube Carriers zipping occasionally through the overhead glass tube */}
          <OverheadPneumaticCarriers dispatchTrigger={carrierSignal} />

          {/* Single Permanent Top Header + 9-Oval Brass Stepper Rail Carried Through All 9 Pages */}
          <RecordsReviewTopRail
            activeStep={activeStep}
            activePageId={currentStepInfo.id}
            onSelectStep={handleSelectStep}
            onBackToStudent={() => onNavigate(`/students/${studentContactId}?tab=more`)}
          />

          {/* Advocate-Only Top-Right Guided Workflow & Live Pipeline Status Plaque */}
          <RreGuidedDirectorPlaque
            activeStep={activeStep}
            review={activeReview}
            cycles={workspaceStateQuery.data?.cycles}
            latestJob={workspaceStateQuery.data?.latestJob}
            openExceptions={openExceptions}
            aiPolicy={workspaceStateQuery.data?.aiPolicy}
            isPreparingStation={prepareStationMutation.isPending}
            onPrepareCurrentStation={handlePrepareCurrentStation}
            onSelectCycle={(rid) => setSelectedReviewId(rid)}
            onOpenPreliminaryBlueprint={() =>
              onNavigate(`/meeting-workspace/${studentContactId}?tab=blueprint`)
            }
            onCreateSupplementalCycle={
              activeReview
                ? () =>
                    createSupplementalMutation.mutate({
                      studentContactId,
                      parentReviewId: activeReview.id,
                      operatingMode: "assisted",
                    })
                : undefined
            }
          />

          {isIntakeStep ? (
            <RecordsIntakeScreen
              studentId={studentContactId}
              studentFullName={studentFullName}
              activePageId={currentStepInfo.id}
              session={session}
              bundle={bundleQuery.data}
              isLoadingBundle={bundleQuery.isLoading}
              isRefreshingBundle={bundleQuery.isFetching && !bundleQuery.isLoading}
              onRefreshBundle={() => {
                setCarrierSignal((n) => n + 1);
                bundleQuery.refetch();
              }}
              onSelectStep={handleSelectStep}
              onBackToStudent={() => onNavigate(`/students/${studentContactId}?tab=more`)}
              onOpenDocumentsTab={() => onNavigate(`/students/${studentContactId}?tab=documents`)}
              operatingMode={activeOperatingMode}
              onSelectOperatingMode={handleSelectOperatingMode}
              onRunFullReview={handleRunFullReview}
              isSwitchingMode={setOperatingModeMutation.isPending}
              isRunningFullReview={
                runFullReviewMutation.isPending ||
                workspaceStateQuery.data?.latestJob?.job?.status === "running" ||
                workspaceStateQuery.data?.latestJob?.job?.status === "queued"
              }
              isLockedReadOnly={isLockedReadOnly}
              livingConcernsCount={workspaceStateQuery.data?.livingConcerns?.length ?? 0}
              openExceptionsCount={openExceptions.length}
              aiRoutingMode={workspaceStateQuery.data?.aiPolicy?.aiRoutingMode}
              activeJob={workspaceStateQuery.data?.latestJob?.job ?? null}
            />
          ) : activeStep === 2 ? (
            <StudentProfileScreen
              studentId={studentContactId}
              student={student}
              session={session}
              bundle={bundleQuery.data}
              isSaving={saveProgressMutation.isPending}
              onSelectStep={handleSelectStep}
              onSaveStep2Profile={handleSaveStep2Profile}
            />
          ) : activeStep === 3 ? (
            <ParentConcernsScreen
              studentId={studentContactId}
              studentFullName={studentFullName}
              session={session}
              bundle={bundleQuery.data}
              isSaving={saveProgressMutation.isPending}
              onSaveStep3Concerns={handleSaveStep3Concerns}
            />
          ) : activeStep === 4 ? (
            <EvaluationsScreen
              studentId={studentContactId}
              studentFullName={studentFullName}
              student={student}
              session={session}
              bundle={bundleQuery.data}
              isSaving={saveProgressMutation.isPending}
              onSelectStep={handleSelectStep}
              onSaveStep4Evaluations={handleSaveStep4Evaluations}
            />
          ) : activeStep === 5 ? (
            <IepAnalysisScreen
              studentId={studentContactId}
              studentFullName={studentFullName}
              student={student}
              session={session}
              bundle={bundleQuery.data}
              isSaving={saveProgressMutation.isPending}
              onSelectStep={handleSelectStep}
              onSaveStep5IepAnalysis={handleSaveStep5IepAnalysis}
            />
          ) : activeStep === 6 ? (
            <AlignmentScreen
              studentId={studentContactId}
              student={student}
              session={session}
              bundle={bundleQuery.data}
              isSaving={saveProgressMutation.isPending}
              onSelectStep={handleSelectStep}
              onSaveStep6Alignment={handleSaveStep6Alignment}
            />
          ) : activeStep === 7 ? (
            <FindingsScreen
              studentId={studentContactId}
              student={student}
              session={session}
              bundle={bundleQuery.data}
              isSaving={saveProgressMutation.isPending}
              onSelectStep={handleSelectStep}
              onSaveStep7Findings={handleSaveStep7Findings}
            />
          ) : activeStep === 8 ? (
            <AdvocateVerifyScreen
              studentId={studentContactId}
              student={student}
              session={session}
              bundle={bundleQuery.data}
              isSaving={saveProgressMutation.isPending}
              onRefreshBundle={() => {
                setCarrierSignal((n) => n + 1);
                bundleQuery.refetch();
              }}
              onSelectStep={handleSelectStep}
              onSaveStep8Verify={handleSaveStep8Verify}
              onApproveReviewCycle={handleApproveReviewCycle}
            />
          ) : activeStep === 9 ? (
            <FinalizeScreen
              studentId={studentContactId}
              student={student}
              session={session}
              bundle={bundleQuery.data}
              isSaving={saveProgressMutation.isPending}
              onSelectStep={handleSelectStep}
              onSaveStep9Finalize={handleSaveStep9Finalize}
              serverApproved={activeReview?.approvalStatus === "approved"}
              onExecuteFinalDispatch={handleExecuteFinalDispatch}
              onOpenBlueprintCall={() =>
                onNavigate(`/meeting-workspace/${studentContactId}?tab=blueprint`)
              }
            />
          ) : (
            <RecordsBinderScreen
              studentId={studentContactId}
              student={student}
              activeStep={activeStep}
              activePageId={currentStepInfo.id}
              session={session}
              bundle={bundleQuery.data}
              isSaving={saveProgressMutation.isPending}
              onSelectStep={handleSelectStep}
              onSaveNotes={handleSaveNotes}
              onToggleComplete={handleToggleComplete}
              onBackToStudent={() => onNavigate(`/students/${studentContactId}?tab=more`)}
            />
          )}
        </div>
      </div>
    </>
  );
}

export default function RecordsReviewEngine() {
  return (
    <ScopedErrorBoundary moduleName="Records Review Engine">
      <RecordsReviewEngineContent />
    </ScopedErrorBoundary>
  );
}
