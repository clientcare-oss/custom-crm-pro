import React, { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useRoute } from "wouter";
import { ArrowLeft, CheckCircle2, Loader2, RotateCcw, Search } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { ScopedErrorBoundary } from "@/components/ScopedErrorBoundary";
import PageIdBadge from "@/components/PageIdBadge";
import {
  RECORDS_REVIEW_STEP_IDS,
  broadcastPageId,
  resolveRecordsReviewStepId,
} from "@/lib/pageIdRegistry";
import { buildRecordsReviewPath } from "@/lib/recordsReviewLaunch";

const STEP_NUMBERS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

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
    <RecordsReviewStudentShell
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
    <div className="min-h-[85vh] bg-background text-foreground p-6 max-w-5xl mx-auto space-y-6">
      <PageIdBadge id="PG-056" name="Records Review Engine" />

      <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-medium hover:bg-accent cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Tools
          </button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-semibold">Records Review Engine</h1>
              <span className="text-xs font-mono px-2 py-0.5 rounded border text-muted-foreground">
                PG-056
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              Advocate-only 10-screen workspace · Select a student to start or resume a review
              {taskId ? ` (Task #${taskId}${taskKind ? ` · ${taskKind}` : ""})` : ""}
            </p>
          </div>
        </div>
      </div>

      {activeSessions.length > 0 && (
        <div className="space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Resume Active Student Reviews
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {activeSessions.map((s) => {
              const stepInfo = resolveRecordsReviewStepId(s.currentStep);
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onSelectStudent(s.studentContactId)}
                  className="text-left p-3 rounded-lg border hover:bg-accent/50 transition-colors cursor-pointer flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium truncate">
                      {s.studentName}
                      {s.caseId ? ` · #${s.caseId}` : ""}
                    </div>
                    <div className="text-xs text-muted-foreground truncate mt-0.5">
                      Screen {s.currentStep} of 10 · {formatStatusLabel(s.status)}
                      {s.lastEditedByName ? ` · Last: ${s.lastEditedByName}` : ""}
                    </div>
                  </div>
                  <span className="text-xs font-mono px-2 py-0.5 rounded border shrink-0">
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
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            All Students
          </h2>
          <div className="relative w-64">
            <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search student name or case ID..."
              className="w-full h-8 pl-8 pr-3 rounded-md border bg-background text-xs focus:outline-none focus:ring-1 focus:ring-ring"
            />
          </div>
        </div>

        {loadingSessions || loadingContacts ? (
          <div className="flex items-center gap-2 text-xs text-muted-foreground py-6">
            <Loader2 className="w-4 h-4 animate-spin" />
            Loading students...
          </div>
        ) : students.length === 0 ? (
          <div className="text-xs text-muted-foreground border rounded-lg p-6 text-center">
            No matching students found.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {students.map((c) => {
              const sid = Number(c.id);
              const name =
                `${c.firstName || ""} ${c.lastName || ""}`.trim() || `Student #${sid}`;
              return (
                <button
                  key={sid}
                  type="button"
                  onClick={() => onSelectStudent(sid)}
                  className="text-left px-3 py-2.5 rounded-lg border hover:bg-accent/50 transition-colors cursor-pointer"
                >
                  <div className="text-sm font-medium truncate">{name}</div>
                  <div className="text-xs text-muted-foreground truncate">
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
  );
}

function RecordsReviewStudentShell({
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

  const sessionQuery = trpc.recordsReviewEngine.getOrCreate.useQuery(
    {
      studentContactId,
      taskId,
      taskKind,
    },
    { enabled: studentContactId > 0 }
  );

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

  // Reset per-student initialization ref when navigating between students
  useEffect(() => {
    if (initializedStudentRef.current !== studentContactId) {
      initializedStudentRef.current = null;
    }
  }, [studentContactId]);

  // Restore saved step on load (unless explicit URL step was requested)
  useEffect(() => {
    const session = sessionQuery.data?.session;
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

  const session = sessionQuery.data?.session;
  const student = sessionQuery.data?.student;
  const isCompleted = session?.status === "completed";

  return (
    <div className="min-h-[85vh] bg-background text-foreground flex flex-col">
      <PageIdBadge id={currentStepInfo.id} name={currentStepInfo.name} />

      {/* Minimal bare-bones structural shell header (no design styling yet) */}
      <header className="border-b px-5 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => onNavigate(`/students/${studentContactId}?tab=more`)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border text-xs hover:bg-accent cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Student More Hub
          </button>

          <button
            type="button"
            onClick={() => onNavigate("/tools")}
            className="px-2.5 py-1 rounded border text-xs text-muted-foreground hover:text-foreground hover:bg-accent cursor-pointer"
          >
            Tools
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-sm font-semibold truncate">
                {student?.fullName || `Student #${studentContactId}`} — Records Review Engine
              </h1>
              {student?.caseId && (
                <span className="text-xs text-muted-foreground">#{student.caseId}</span>
              )}
              <span className="text-xs font-mono px-2 py-0.5 rounded border">
                {currentStepInfo.id}
              </span>
            </div>

            <div className="text-xs text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-0.5">
              <span>Screen {activeStep} of 10</span>
              <span>Status: {formatStatusLabel(session?.status)}</span>
              {session?.lastEditedByName && (
                <span>Last advocate: {session.lastEditedByName}</span>
              )}
              {taskId && <span>Linked Task #{taskId}</span>}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {saveProgressMutation.isPending && (
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Saving
            </span>
          )}
          <button
            type="button"
            disabled={saveProgressMutation.isPending || sessionQuery.isLoading}
            onClick={handleToggleComplete}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded border text-xs font-medium hover:bg-accent cursor-pointer disabled:opacity-50"
          >
            {isCompleted ? (
              <>
                <RotateCcw className="w-3.5 h-3.5" />
                Reopen Review
              </>
            ) : (
              <>
                <CheckCircle2 className="w-3.5 h-3.5" />
                Mark Complete
              </>
            )}
          </button>
        </div>
      </header>

      {/* Minimal 1..10 Sub-Page Bar */}
      <nav
        aria-label="Records Review Engine Screens"
        className="border-b px-5 py-2 flex flex-wrap items-center gap-1.5"
      >
        {STEP_NUMBERS.map((num) => {
          const info = RECORDS_REVIEW_STEP_IDS[num];
          const isCurrent = activeStep === num;
          return (
            <button
              key={num}
              type="button"
              onClick={() => handleSelectStep(num)}
              className={`px-2.5 py-1 rounded border text-xs font-mono cursor-pointer transition-colors ${
                isCurrent
                  ? "bg-primary text-primary-foreground border-primary font-semibold"
                  : "bg-background text-muted-foreground hover:text-foreground hover:bg-accent"
              }`}
              title={`${info.id} · ${info.name}`}
            >
              {num} ({info.id})
            </button>
          );
        })}
      </nav>

      {/* Intentionally Blank Canvas Area (awaiting user design) */}
      <main className="flex-1 min-h-[70vh] flex items-center justify-center p-8">
        {sessionQuery.isLoading ? (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="w-4 h-4 animate-spin" />
            Loading review state...
          </div>
        ) : (
          <div className="text-center space-y-1 text-muted-foreground">
            <div className="text-xs font-mono">{currentStepInfo.id}</div>
            <p className="text-sm">
              Records Review Engine — Screen {activeStep} of 10 · Blank canvas ready for design
            </p>
          </div>
        )}
      </main>
    </div>
  );
}

export default function RecordsReviewEngine() {
  return (
    <ScopedErrorBoundary moduleName="Records Review Engine">
      <RecordsReviewEngineContent />
    </ScopedErrorBoundary>
  );
}
