import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import confetti from "canvas-confetti";
import { toast } from "sonner";
import PageIdBadge from "@/components/PageIdBadge";
import ScopedErrorBoundary from "@/components/ScopedErrorBoundary";
import { AdmiraltyPageTitle } from "@/components/portal/AdmiraltyPageTitle";
import { broadcastPageId, PORTAL_TAB_IDS } from "@/lib/pageIdRegistry";
import { trpc } from "@/lib/trpc";
import {
  AdmiraltyTaskDeck,
  type TaskDeckDisplayMode,
} from "@/components/portal/tasks/AdmiraltyTaskDeck";
import { CompletedSheetsTray } from "@/components/portal/tasks/CompletedSheetsTray";
import { TaskActionDrawerModal } from "@/components/portal/tasks/TaskActionDrawerModal";
import {
  buildDefaultPortalTasks,
  getStudentFirstName,
  mapRawPortalTasks,
  type ClientTaskItem,
  type RawPortalTaskRecord,
} from "@/components/portal/tasks/portalTaskTypes";
import {
  computeDocketLayoutMetrics,
  type DocketViewportMetrics,
} from "@/components/portal/tasks/docketViewportFit";
import "@/styles/portalTasksDeck.css";

export type { ClientTaskItem, TaskType } from "@/components/portal/tasks/portalTaskTypes";

interface PortalTasksTabProps {
  tasks?: RawPortalTaskRecord[];
  studentContactId?: number;
  projectId?: number;
  isAdminView?: boolean;
  refetchTasks?: () => void;
  studentName?: string;
}

const SLIDER_LATCH_DELAY_MS = 230;
const PAPER_TEAR_OFF_DURATION_MS = 460;

export default function PortalTasksTab({
  tasks = [],
  studentContactId,
  refetchTasks,
  studentName = "Student",
}: PortalTasksTabProps) {
  const hasLiveTasks = Array.isArray(tasks) && tasks.length > 0;
  const liveTasksSignature = useMemo(
    () =>
      hasLiveTasks
        ? `${studentContactId ?? ""}:${studentName}:` +
          tasks.map((t) => `${t.id ?? ""}:${t.status ?? ""}:${t.title ?? ""}`).join("|")
        : `default:${studentContactId ?? ""}:${studentName}`,
    [hasLiveTasks, studentContactId, studentName, tasks]
  );

  const [taskList, setTaskList] = useState<ClientTaskItem[]>(() =>
    hasLiveTasks ? mapRawPortalTasks(tasks, studentName) : buildDefaultPortalTasks(studentName)
  );
  const [pendingIndex, setPendingIndex] = useState<number>(0);
  const [paperViewMode, setPaperViewMode] = useState<"list" | "detail">("list");
  const [reviewingTaskId, setReviewingTaskId] = useState<string | null>(null);
  const [reviewPullNonce, setReviewPullNonce] = useState<number>(0);

  // Tear-off completion animation states (latch brass slider right -> tear sheet down into tray)
  const [latchingTaskId, setLatchingTaskId] = useState<string | null>(null);
  const [tearingTaskId, setTearingTaskId] = useState<string | null>(null);

  const [actionModalTaskId, setActionModalTaskId] = useState<string | null>(null);

  const pageRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const docketColRef = useRef<HTMLDivElement>(null);
  const deckAnchorRef = useRef<HTMLDivElement>(null);
  const lastSignatureRef = useRef(liveTasksSignature);
  const timersRef = useRef<number[]>([]);
  const [docketMetrics, setDocketMetrics] = useState<DocketViewportMetrics | null>(null);

  // Measure live portal viewport height & docket column width so the Task Docket stays as large
  // as possible at its exact 999:506 studio ratio, showing its full bottom edge + breathing room
  // above the fold while keeping the Completed tasks tray strictly below the fold.
  useLayoutEffect(() => {
    const pageEl = pageRef.current;
    if (!pageEl || typeof window === "undefined") return;

    const scroller = pageEl.closest(".adm-portal-scroller") as HTMLElement | null;

    const recompute = () => {
      const headerEl = headerRef.current;
      const docketColEl = docketColRef.current;
      const viewportHeight = scroller ? scroller.clientHeight : window.innerHeight - 76;
      const pageStyle = window.getComputedStyle(pageEl);
      const padLeft = parseFloat(pageStyle.paddingLeft) || 0;
      const padRight = parseFloat(pageStyle.paddingRight) || 0;
      const padTop = parseFloat(pageStyle.paddingTop) || 16;
      const pageContentWidth = pageEl.clientWidth - padLeft - padRight;
      const isSideBySide = pageContentWidth >= 760;

      const availableWidth = docketColEl
        ? Math.max(280, docketColEl.clientWidth)
        : Math.max(280, pageEl.clientWidth - padLeft - padRight);
      const stackedHeaderHeight = isSideBySide
        ? 0
        : headerEl
          ? headerEl.getBoundingClientRect().height
          : 72;

      const next = computeDocketLayoutMetrics({
        viewportHeight,
        availableWidth,
        headerHeight: stackedHeaderHeight,
        topPadding: padTop,
        headerToDocketGap: isSideBySide ? 0 : 14,
        bottomBreathingRoom: 26,
        maxWidthCap: 1080,
      });

      setDocketMetrics((prev) =>
        prev &&
        prev.docketWidth === next.docketWidth &&
        prev.docketHeight === next.docketHeight &&
        prev.firstViewStageMinHeight === next.firstViewStageMinHeight
          ? prev
          : next
      );
    };

    recompute();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(recompute) : null;
    if (ro) {
      ro.observe(pageEl);
      if (scroller) ro.observe(scroller);
      if (headerRef.current) ro.observe(headerRef.current);
      if (docketColRef.current) ro.observe(docketColRef.current);
    }
    window.addEventListener("resize", recompute);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", recompute);
    };
  }, []);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((t) => window.clearTimeout(t));
    timersRef.current = [];
  }, []);

  useEffect(() => {
    return () => clearTimers();
  }, [clearTimers]);

  // Register PG-023-TSK Page ID
  useEffect(() => {
    broadcastPageId(
      PORTAL_TAB_IDS.tasks || {
        id: "PG-023-TSK",
        name: "Portal Tasks",
        category: "Portal",
      }
    );
  }, []);

  // Re-sync cleanly whenever the parent switches selected student or backend tasks refresh
  useEffect(() => {
    if (lastSignatureRef.current === liveTasksSignature) return;
    lastSignatureRef.current = liveTasksSignature;
    clearTimers();
    const nextTasks = hasLiveTasks
      ? mapRawPortalTasks(tasks, studentName)
      : buildDefaultPortalTasks(studentName);
    setTaskList(nextTasks);
    setPendingIndex(0);
    setPaperViewMode("list");
    setReviewingTaskId(null);
    setLatchingTaskId(null);
    setTearingTaskId(null);
  }, [clearTimers, hasLiveTasks, liveTasksSignature, studentName, tasks]);

  const updateStatusMutation = trpc.portal.updateTaskStatus.useMutation({
    onSuccess: () => {
      refetchTasks?.();
    },
    onError: (err) => {
      toast.error(err.message || "Could not sync task status");
    },
  });

  const triggerConfetti = useCallback(() => {
    try {
      confetti({
        particleCount: 68,
        spread: 66,
        origin: { y: 0.62 },
        colors: ["#F2D38B", "#C5A059", "#34D399", "#E2ECFA"],
      });
    } catch {
      // Ignore in headless/non-canvas environments
    }
  }, []);

  const pendingTasks = useMemo(() => taskList.filter((t) => !t.isCompleted), [taskList]);
  const completedTasks = useMemo(() => taskList.filter((t) => t.isCompleted), [taskList]);

  const commitTaskCompletion = useCallback(
    (
      taskId: string,
      nextDone: boolean,
      extraPayload?: Partial<NonNullable<ClientTaskItem["payload"]>>,
      customToast?: { title: string; description: string }
    ) => {
      let targetItem: ClientTaskItem | null = null;

      setTaskList((prev) =>
        prev.map((t) => {
          if (t.id !== taskId) return t;
          targetItem = t;
          return {
            ...t,
            isCompleted: nextDone,
            completedAt: nextDone ? new Date().toLocaleDateString() : undefined,
            payload: extraPayload ? { ...t.payload, ...extraPayload } : t.payload,
          };
        })
      );

      const resolved = targetItem as ClientTaskItem | null;
      if (!resolved) return;

      if (nextDone) {
        if (customToast) {
          toast.success(customToast.title, { description: customToast.description });
        } else {
          toast.success("Task marked complete", {
            description: `"${resolved.title}" moved to your Completed tasks tray.`,
          });
        }
      } else {
        setReviewingTaskId(null);
        // Focus the reopened sheet directly on the active pad
        const nextPendingList = taskList.filter((t) => !t.isCompleted || t.id === taskId);
        const reopenedIdx = nextPendingList.findIndex((t) => t.id === taskId);
        if (reopenedIdx >= 0) setPendingIndex(reopenedIdx);
        toast.info("Task reopened", {
          description: `"${resolved.title}" returned to your active task pad.`,
        });
      }

      if (resolved.dbTaskId && studentContactId) {
        updateStatusMutation.mutate({
          taskId: resolved.dbTaskId,
          status: nextDone ? "Done" : "In Progress",
          studentContactId,
        });
      }
    },
    [studentContactId, taskList, updateStatusMutation]
  );

  // Full tactile sequence when marking an active sheet complete:
  // 1) Brass knob latches right + reveals 3D gold slot checkmark + confetti
  // 2) Perforated sheet physically tears off downward into the Completed tasks tray
  // 3) Task transfers cleanly into completedTasks (exposing next sheet or "All tasks complete" backing plate!)
  const completeWithTearOff = useCallback(
    (
      taskId: string,
      extraPayload?: Partial<NonNullable<ClientTaskItem["payload"]>>,
      customToast?: { title: string; description: string }
    ) => {
      if (latchingTaskId || tearingTaskId) return;
      clearTimers();
      setLatchingTaskId(taskId);
      triggerConfetti();

      const tTear = window.setTimeout(() => {
        setTearingTaskId(taskId);
      }, SLIDER_LATCH_DELAY_MS);

      const tCommit = window.setTimeout(() => {
        setLatchingTaskId(null);
        setTearingTaskId(null);
        commitTaskCompletion(taskId, true, extraPayload, customToast);
      }, SLIDER_LATCH_DELAY_MS + PAPER_TEAR_OFF_DURATION_MS);

      timersRef.current.push(tTear, tCommit);
    },
    [clearTimers, commitTaskCompletion, latchingTaskId, tearingTaskId, triggerConfetti]
  );

  const toggleTask = useCallback(
    (taskId: string) => {
      const target = taskList.find((t) => t.id === taskId);
      if (!target) return;
      if (!target.isCompleted) {
        completeWithTearOff(taskId);
      } else {
        commitTaskCompletion(taskId, false);
      }
    },
    [commitTaskCompletion, completeWithTearOff, taskList]
  );

  const handleUploadFile = useCallback(
    (taskId: string, file: File) => {
      const target = taskList.find((t) => t.id === taskId);
      const uploadToast = {
        title: `"${file.name}" uploaded`,
        description: "Archived to your Document Vault and shared with your Waypoint advocate.",
      };
      if (target && !target.isCompleted) {
        completeWithTearOff(taskId, { uploadedFileName: file.name }, uploadToast);
      } else {
        commitTaskCompletion(taskId, true, { uploadedFileName: file.name }, uploadToast);
      }
    },
    [commitTaskCompletion, completeWithTearOff, taskList]
  );

  const handleSaveMeetingLink = useCallback(
    (taskId: string, url: string) => {
      const trimmed = url.trim();
      if (!trimmed) {
        toast.error("Please enter a meeting URL");
        return;
      }
      const target = taskList.find((t) => t.id === taskId);
      const linkToast = {
        title: "Meeting link saved",
        description: "Your Waypoint advocate now has the conference link.",
      };
      if (target && !target.isCompleted) {
        completeWithTearOff(taskId, { meetingUrl: trimmed }, linkToast);
      } else {
        commitTaskCompletion(taskId, true, { meetingUrl: trimmed }, linkToast);
      }
    },
    [commitTaskCompletion, completeWithTearOff, taskList]
  );

  const handleCopyEmail = useCallback((subject?: string, body?: string) => {
    const text = `Subject: ${subject || ""}\n\n${body || ""}`;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    toast.success("Email template copied", {
      description: "Paste directly into your email client to send to the school.",
    });
  }, []);

  const studentFirstName = getStudentFirstName(studentName);
  const hasNamedStudent = studentFirstName !== "your child";
  const cleanedStudentName = studentName.trim();

  // Clamp pendingIndex cleanly whenever tasks tear off
  const safePendingIndex =
    pendingTasks.length > 0 ? Math.min(Math.max(pendingIndex, 0), pendingTasks.length - 1) : 0;

  const reviewingIndex = reviewingTaskId
    ? completedTasks.findIndex((t) => t.id === reviewingTaskId)
    : -1;
  const isReviewingValid = reviewingIndex >= 0;

  // Determine the exact deck mode & active card
  let deckMode: TaskDeckDisplayMode;
  let activeCard: ClientTaskItem | null = null;
  let activeDeckIndex = 0;
  let activeDeckCount = 0;

  if (taskList.length === 0) {
    deckMode = "no-tasks";
  } else if (isReviewingValid) {
    deckMode = "reviewing";
    activeCard = completedTasks[reviewingIndex];
    activeDeckIndex = reviewingIndex;
    activeDeckCount = completedTasks.length;
  } else if (pendingTasks.length === 0 && completedTasks.length > 0) {
    deckMode = "all-complete";
  } else if (paperViewMode === "list" && !latchingTaskId && !tearingTaskId) {
    deckMode = "list";
  } else if (pendingTasks.length > 0) {
    deckMode = "pending";
    activeCard = pendingTasks[safePendingIndex];
    activeDeckIndex = safePendingIndex;
    activeDeckCount = pendingTasks.length;
  } else {
    deckMode = "no-tasks";
  }

  const handleSelectFromList = (taskId: string) => {
    const target = taskList.find((t) => t.id === taskId);
    if (!target) return;
    if (target.isCompleted) {
      setReviewingTaskId(target.id);
      setReviewPullNonce((n) => n + 1);
    } else {
      setReviewingTaskId(null);
      const nextIdx = pendingTasks.findIndex((t) => t.id === target.id);
      if (nextIdx >= 0) setPendingIndex(nextIdx);
    }
    setPaperViewMode("detail");
  };

  const handleReturnToList = () => {
    setReviewingTaskId(null);
    setPaperViewMode("list");
  };

  const handleDeckPrev = () => {
    if (deckMode === "reviewing" && reviewingIndex > 0) {
      setReviewingTaskId(completedTasks[reviewingIndex - 1].id);
    } else if (deckMode === "pending" && safePendingIndex > 0) {
      setPendingIndex(safePendingIndex - 1);
    }
  };

  const handleDeckNext = () => {
    if (deckMode === "reviewing" && reviewingIndex < completedTasks.length - 1) {
      setReviewingTaskId(completedTasks[reviewingIndex + 1].id);
    } else if (deckMode === "pending" && safePendingIndex < pendingTasks.length - 1) {
      setPendingIndex(safePendingIndex + 1);
    }
  };

  const handleSelectCompletedSheet = (taskId: string) => {
    // Clicking the already-open completed sheet returns cleanly to the list
    if (paperViewMode === "detail" && reviewingTaskId === taskId) {
      setReviewingTaskId(null);
      setPaperViewMode("list");
      return;
    }
    setReviewingTaskId(taskId);
    setPaperViewMode("detail");
    setReviewPullNonce((n) => n + 1);
    deckAnchorRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  const completedCount = completedTasks.length;
  const totalCount = taskList.length;

  const activeModalTask = useMemo(
    () => (actionModalTaskId ? taskList.find((t) => t.id === actionModalTaskId) ?? null : null),
    [actionModalTaskId, taskList]
  );

  return (
    <div
      ref={pageRef}
      data-testid="portal-tasks-page"
      data-page-id="PG-023-TSK"
      className="adm-tasks-page w-full px-5 sm:px-6 lg:px-7 pt-4 sm:pt-5 pb-14 text-white animate-in fade-in duration-300"
    >
      {/* Hidden Page ID registration hook (global badge reads broadcastPageId PG-023-TSK) */}
      <div className="sr-only">
        <PageIdBadge id="PG-023-TSK" name="Portal Tasks" />
      </div>

      {/* ── FIRST-VIEW STAGE: LEFT TITLE RAIL + FULL TASK DOCKET ABOVE THE FOLD; COMPLETED TRAY BELOW THE FOLD ── */}
      <div
        data-testid="tasks-first-view-stage"
        className="adm-tasks-first-view"
        style={
          docketMetrics
            ? { minHeight: `${docketMetrics.firstViewStageMinHeight}px` }
            : undefined
        }
      >
        <div className="adm-tasks-side-layout">
          {/* LEFT RAIL: Engraved Champagne-Gold "Tasks" Heading + Student Subtitle */}
          <header ref={headerRef} className="adm-tasks-title-rail">
            <AdmiraltyPageTitle
              testId="tasks-page-heading"
              size="lg"
              className="whitespace-nowrap"
              wrapperClassName="shrink-0"
            >
              Tasks
            </AdmiraltyPageTitle>

            <p
              data-testid="tasks-student-subtitle"
              className="mt-2.5 text-[13px] sm:text-[13.5px] text-[#B8CBE2]/90 leading-snug"
            >
              {hasNamedStudent ? (
                <>
                  <span className="block">Your parent tasks for</span>
                  <span className="block mt-0.5 text-[#FFF4D4] font-semibold">
                    {cleanedStudentName}
                  </span>
                </>
              ) : (
                "Your parent tasks for your selected student"
              )}
            </p>
          </header>

          {/* CENTER COLUMN: Full-Size Photorealistic Admiralty Task Docket Centered Across Portal Canvas */}
          <div ref={docketColRef} className="adm-tasks-docket-col">
            <div ref={deckAnchorRef} className="w-full flex justify-center pb-5">
              <ScopedErrorBoundary moduleName="Admiralty Task Deck">
                <AdmiraltyTaskDeck
                  mode={deckMode}
                  pendingTasks={pendingTasks}
                  activeTask={activeCard}
                  deckIndex={activeDeckIndex}
                  deckCount={activeDeckCount}
                  pendingSheetCount={pendingTasks.length}
                  isTearingOff={Boolean(tearingTaskId && activeCard?.id === tearingTaskId)}
                  isSliderLatchedComplete={Boolean(latchingTaskId && activeCard?.id === latchingTaskId)}
                  reviewPullNonce={reviewPullNonce}
                  completedCount={completedCount}
                  totalCount={totalCount}
                  fittedWidthPx={docketMetrics?.docketWidth ?? null}
                  onPrev={handleDeckPrev}
                  onNext={handleDeckNext}
                  onToggleComplete={toggleTask}
                  onOpenAction={(task) => setActionModalTaskId(task.id)}
                  onSelectFromList={handleSelectFromList}
                  onReturnToList={handleReturnToList}
                  onExitReview={handleReturnToList}
                />
              </ScopedErrorBoundary>
            </div>
          </div>

          {/* RIGHT SYMMETRIC BALANCE RAIL: Mirrors the left Tasks rail so the docket sits dead-center */}
          <div aria-hidden="true" className="adm-tasks-balance-rail" />
        </div>
      </div>

      {/* ── ZONE 3: PHOTOREALISTIC MACHINED NAVY "COMPLETED TASKS" STACKED-SHEETS TRAY (BELOW THE FOLD, CENTERED UNDER DOCKET) ── */}
      <div className="adm-tasks-side-layout pt-4">
        <div aria-hidden="true" className="adm-tasks-title-rail-spacer" />
        <div className="adm-tasks-docket-col">
          <div
            className="w-full mx-auto"
            style={docketMetrics ? { maxWidth: `${docketMetrics.docketWidth}px` } : undefined}
          >
            <ScopedErrorBoundary moduleName="Completed Tasks Tray">
              <CompletedSheetsTray
                completedTasks={completedTasks}
                reviewingTaskId={isReviewingValid ? reviewingTaskId : null}
                onSelectSheet={handleSelectCompletedSheet}
              />
            </ScopedErrorBoundary>
          </div>
        </div>
        <div aria-hidden="true" className="adm-tasks-balance-rail" />
      </div>

      {/* ── INTERACTIVE ACTION MODAL (EMAIL TEMPLATE / UPLOAD / MEETING LINK / TALKING POINTS) ── */}
      <TaskActionDrawerModal
        task={activeModalTask}
        open={Boolean(activeModalTask)}
        onOpenChange={(open) => {
          if (!open) setActionModalTaskId(null);
        }}
        onToggleComplete={toggleTask}
        onUploadFile={handleUploadFile}
        onSaveMeetingLink={handleSaveMeetingLink}
        onCopyEmail={handleCopyEmail}
      />
    </div>
  );
}
