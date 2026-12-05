import React, { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, FileText, Mail, Upload, Video } from "lucide-react";
import { AdmiraltyProgressPlaque } from "./AdmiraltyProgressPlaque";
import { TaskPaperListSheet } from "./TaskPaperListSheet";
import {
  resolveTaskCtaLabel,
  type ClientTaskItem,
  type TaskType,
} from "./portalTaskTypes";

export type TaskDeckDisplayMode = "list" | "pending" | "reviewing" | "all-complete" | "no-tasks";

interface AdmiraltyTaskDeckProps {
  mode: TaskDeckDisplayMode;
  pendingTasks?: ClientTaskItem[];
  activeTask: ClientTaskItem | null;
  deckIndex: number;
  deckCount: number;
  /** Number of pending sheets stacked on the pad (controls whether underlying stacked sheets or empty navy backing peeks beneath a tearing sheet). */
  pendingSheetCount: number;
  /** True while the active sheet is physically tearing off into the Completed Tasks tray below. */
  isTearingOff?: boolean;
  /** True when the brass slider should visually latch to Complete during tear-off animation. */
  isSliderLatchedComplete?: boolean;
  /** Nonce incremented whenever a sheet is pulled up from the Completed Tasks tray. */
  reviewPullNonce?: number;
  /** Completed / total counts for the integrated bottom-right backlit segmented progress bar. */
  completedCount: number;
  totalCount: number;
  /** Optional measured viewport-fitted width (px) preserving exact 999:506 studio proportions. */
  fittedWidthPx?: number | null;
  onPrev: () => void;
  onNext: () => void;
  onToggleComplete: (taskId: string) => void;
  onOpenAction: (task: ClientTaskItem) => void;
  onSelectFromList?: (taskId: string) => void;
  onReturnToList?: () => void;
  onExitReview?: () => void;
}

function renderTaskCtaIcon(type: TaskType) {
  switch (type) {
    case "email":
      return <Mail className="adm-task-cta-icon" aria-hidden="true" />;
    case "upload":
      return <Upload className="adm-task-cta-icon" aria-hidden="true" />;
    case "meeting_link":
      return <Video className="adm-task-cta-icon" aria-hidden="true" />;
    default:
      return <FileText className="adm-task-cta-icon" aria-hidden="true" />;
  }
}

/**
 * Photorealistic Admiralty Task Deck (PG-023-TSK Hero Console)
 * - Active pending sheets mounted on the perforated silver spine
 * - Live draggable/clickable 3D grooved brass slider revealing a 3D brushed-gold
 *   checkmark inside the recessed slot when latched right
 * - Physical downward tear-off transition into the Completed Tasks tray below
 * - Empty brushed midnight-navy backing plate ("All tasks complete" / "No tasks right now")
 */
export function AdmiraltyTaskDeck({
  mode,
  pendingTasks = [],
  activeTask,
  deckIndex,
  deckCount,
  pendingSheetCount,
  isTearingOff = false,
  isSliderLatchedComplete = false,
  reviewPullNonce = 0,
  completedCount,
  totalCount,
  fittedWidthPx = null,
  onPrev,
  onNext,
  onToggleComplete,
  onOpenAction,
  onSelectFromList,
  onReturnToList,
  onExitReview,
}: AdmiraltyTaskDeckProps) {
  const isListView = mode === "list";
  const isEmptyState = !isListView && (mode === "all-complete" || mode === "no-tasks" || !activeTask);
  const isReviewingCompleted = mode === "reviewing" && Boolean(activeTask);

  const [enterStyle, setEnterStyle] = useState<"next" | "prev" | "tray" | null>(null);
  const [animTick, setAnimTick] = useState(0);
  const prevStateRef = useRef<{ taskId: string | null; index: number; pullNonce: number }>({
    taskId: activeTask?.id ?? null,
    index: deckIndex,
    pullNonce: reviewPullNonce,
  });

  const stageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const prev = prevStateRef.current;
    const nextId = activeTask?.id ?? null;
    if (reviewPullNonce !== prev.pullNonce && mode === "reviewing") {
      setEnterStyle("tray");
      setAnimTick((t) => t + 1);
    } else if (nextId && nextId !== prev.taskId) {
      setEnterStyle(deckIndex >= prev.index ? "next" : "prev");
      setAnimTick((t) => t + 1);
    }
    prevStateRef.current = { taskId: nextId, index: deckIndex, pullNonce: reviewPullNonce };
  }, [activeTask?.id, deckIndex, mode, reviewPullNonce]);

  const canGoPrev = !isListView && !isEmptyState && !isTearingOff && deckIndex > 0;
  const canGoNext = !isListView && !isEmptyState && !isTearingOff && deckIndex < deckCount - 1;

  const handlePrev = useCallback(() => {
    if (!canGoPrev) return;
    setEnterStyle("prev");
    onPrev();
  }, [canGoPrev, onPrev]);

  const handleNext = useCallback(() => {
    if (!canGoNext) return;
    setEnterStyle("next");
    onNext();
  }, [canGoNext, onNext]);

  const handleStageKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      handlePrev();
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      handleNext();
    } else if (e.key === "Escape" && !isListView && onReturnToList) {
      e.preventDefault();
      onReturnToList();
    } else if (e.key === "Escape" && isReviewingCompleted && onExitReview) {
      e.preventDefault();
      onExitReview();
    }
  };

  // Visual finished state for the left-bay "Is this task finished?" No | Yes hardware toggle
  const isCompletedVisual =
    mode === "all-complete" ||
    mode === "no-tasks" ||
    isSliderLatchedComplete ||
    Boolean(activeTask?.isCompleted);

  const toggleInteractive = !isListView && Boolean(activeTask) && !isEmptyState && !isTearingOff;

  const handleSelectNo = () => {
    if (!toggleInteractive || !activeTask) return;
    if (activeTask.isCompleted) {
      onToggleComplete(activeTask.id);
    }
  };

  const handleSelectYes = () => {
    if (!toggleInteractive || !activeTask) return;
    if (!activeTask.isCompleted) {
      onToggleComplete(activeTask.id);
    }
  };

  // Show the empty brushed-navy steel backing plate when pad is empty, reviewing a single sheet with no pending pad,
  // or tearing off the VERY LAST pending sheet so the empty backing plate reveals seamlessly behind it!
  const useEmptyMetalChassis =
    isEmptyState ||
    (isReviewingCompleted && pendingSheetCount === 0) ||
    (isTearingOff && pendingSheetCount <= 1);

  const paperAnimClass = isTearingOff
    ? "adm-task-paper-tear-off"
    : enterStyle === "tray"
      ? "adm-task-paper-enter-tray"
      : enterStyle === "next"
        ? "adm-task-paper-enter-next"
        : enterStyle === "prev"
          ? "adm-task-paper-enter-prev"
          : "";

  const counterText = isListView
    ? `${pendingTasks.length} ${pendingTasks.length === 1 ? "Task" : "Tasks"} · List view`
    : isEmptyState
      ? ""
      : isReviewingCompleted
        ? `Completed ${deckIndex + 1} of ${deckCount}`
        : `Task ${deckIndex + 1} of ${deckCount}`;

  return (
    <div
      className="adm-task-deck-outer"
      style={fittedWidthPx ? { maxWidth: `${fittedWidthPx}px` } : undefined}
      onKeyDown={handleStageKeyDown}
      data-testid="admiralty-task-deck"
      data-deck-mode={mode}
    >
      <div
        ref={stageRef}
        className="adm-task-deck-stage"
        role="region"
        aria-label="Interactive Parent Task Card Deck"
      >
        {/* 1. Studio-Lit Anodized Navy Chassis (Stacked Paper Base OR Empty Brushed-Navy Backing Plate) */}
        <img
          src={
            useEmptyMetalChassis
              ? "/assets/portal-tasks/task-deck-chassis-empty.png?v=5"
              : "/assets/portal-tasks/task-deck-chassis.png?v=5"
          }
          alt=""
          aria-hidden="true"
          draggable={false}
          className="adm-task-chassis-img"
        />

        {/* 1B. Top-Left Photorealistic Weathered-Brass & Patina Navy "Back to list" Plaque */}
        {!isListView && !isEmptyState && onReturnToList && (
          <button
            type="button"
            data-testid="task-deck-return-list-btn"
            onClick={onReturnToList}
            className="adm-task-top-left-back-btn"
          >
            <img
              src="/assets/portal-tasks/task-back-btn-plate.png"
              alt=""
              aria-hidden="true"
              draggable={false}
              className="adm-task-top-left-back-plate"
            />
            <span className="adm-task-top-left-back-inner">
              <ArrowLeft className="adm-task-top-left-back-icon" aria-hidden="true" />
              <span className="adm-task-top-left-back-label">
                {isReviewingCompleted && pendingSheetCount === 0
                  ? "Back to tray"
                  : "Back to list"}
              </span>
            </span>
          </button>
        )}

        {/* 2. Left Bay: "Select a task to get started" in List View, or "Is this task finished?" No | Yes Hardware Toggle on an open task */}
        <div className="adm-task-status-panel" data-testid="task-deck-status-panel">
          {isListView ? (
            <div className="adm-task-list-standby" data-testid="task-deck-list-prompt">
              <div className="adm-task-status-question">
                Select a task
                <br />
                to get started
              </div>
              <span className="adm-task-list-standby-rule" aria-hidden="true" />
              <p className="adm-task-status-helper">
                Choose any open task on the sheet to view details or mark it complete.
              </p>
            </div>
          ) : (
            <>
              <div className="adm-task-status-question" id="adm-task-finished-question">
                Is this task
                <br />
                finished?
              </div>

              <div
                role="group"
                aria-labelledby="adm-task-finished-question"
                data-testid="task-deck-complete-slider"
                className="adm-task-toggle-shell"
              >
                {/* Left Half: No (Active glowing crimson-gold when task is unfinished) */}
                <button
                  type="button"
                  data-testid="task-deck-no-btn"
                  aria-pressed={!isCompletedVisual}
                  aria-label={
                    activeTask && activeTask.isCompleted
                      ? `Select No to reopen "${activeTask.title}"`
                      : "Task not finished"
                  }
                  disabled={!toggleInteractive}
                  onClick={handleSelectNo}
                  className={`adm-task-toggle-option is-no ${
                    !isCompletedVisual ? "is-active-no" : "is-inactive"
                  }`}
                >
                  {!isCompletedVisual && (
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 14 14"
                      fill="none"
                      className="adm-task-toggle-symbol"
                    >
                      <path
                        d="M3 3L11 11M11 3L3 11"
                        stroke="currentColor"
                        strokeWidth="2.1"
                        strokeLinecap="round"
                      />
                    </svg>
                  )}
                  <span>No</span>
                </button>

                {/* Right Half: Yes (Active glowing emerald-gold when task is finished) */}
                <button
                  type="button"
                  data-testid="task-deck-yes-btn"
                  aria-pressed={isCompletedVisual}
                  aria-label={
                    activeTask && !activeTask.isCompleted
                      ? `Select Yes to mark "${activeTask.title}" complete`
                      : "Task finished"
                  }
                  disabled={!toggleInteractive}
                  onClick={handleSelectYes}
                  className={`adm-task-toggle-option is-yes ${
                    isCompletedVisual ? "is-active-yes" : "is-inactive"
                  }`}
                >
                  {isCompletedVisual && (
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 16 14"
                      fill="none"
                      className="adm-task-toggle-symbol is-check"
                    >
                      <path
                        d="M2.2 7.4L6.1 11.4L13.8 2.6"
                        stroke="currentColor"
                        strokeWidth="2.3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  )}
                  <span>Yes</span>
                </button>
              </div>

              <p
                data-testid="task-deck-complete-hint"
                className="adm-task-status-helper"
              >
                {isEmptyState ? (
                  mode === "no-tasks" ? (
                    "No active tasks right now."
                  ) : (
                    "All parent tasks are complete."
                  )
                ) : isCompletedVisual ? (
                  <>
                    Select No to reopen
                    <br />
                    this task.
                  </>
                ) : (
                  <>
                    Select Yes to mark
                    <br />
                    this task complete.
                  </>
                )}
              </p>
            </>
          )}
        </div>

        {/* 6A. EMPTY BRUSHED-NAVY BACKING PLATE ("All tasks complete" / "No tasks right now") */}
        {isEmptyState ? (
          <div
            data-testid="task-deck-empty-state"
            className="adm-task-empty-plate"
          >
            <img
              src="/assets/portal-tasks/task-deck-gold-check.png?v=3"
              alt=""
              aria-hidden="true"
              draggable={false}
              className="adm-task-empty-gold-check"
            />
            <h2 className="adm-task-empty-title">
              {mode === "no-tasks" ? "No tasks right now" : "All tasks complete"}
            </h2>
            <p className="adm-task-empty-subtitle">
              {mode === "no-tasks"
                ? "You’re all caught up — new parent tasks will appear here."
                : "Select a sheet below to review it."}
            </p>
          </div>
        ) : isListView ? (
          /* 6B. COTTON-PAPER TASK LIST VIEW (PENDING / OPEN TASKS ONLY) */
          <div className="adm-task-paper-viewport">
            <div className="adm-task-paper-sheet">
              <img
                src="/assets/portal-tasks/task-deck-paper-sheet.png?v=3"
                alt=""
                aria-hidden="true"
                draggable={false}
                className="adm-task-paper-sheet-img"
              />
              <TaskPaperListSheet
                tasks={pendingTasks}
                onSelectTask={(taskId) => onSelectFromList?.(taskId)}
              />
            </div>
          </div>
        ) : (
          /* 6C. ACTIVE PERFORATED COTTON-PAPER TASK SHEET */
          <div className={`adm-task-paper-viewport ${isTearingOff ? "is-tearing" : ""}`}>
            <div
              key={`${activeTask!.id}-${animTick}`}
              className={`adm-task-paper-sheet ${paperAnimClass}`}
              data-testid="task-deck-active-card"
            >
              <img
                src="/assets/portal-tasks/task-deck-paper-sheet.png?v=3"
                alt=""
                aria-hidden="true"
                draggable={false}
                className="adm-task-paper-sheet-img"
              />

              <div className="adm-task-paper-content">
                <div className="adm-task-paper-eyebrow-row">
                  <span
                    className={`adm-task-paper-eyebrow ${isCompletedVisual ? "is-complete" : ""}`}
                  >
                    {isReviewingCompleted || isSliderLatchedComplete
                      ? "Task complete"
                      : activeTask!.eyebrow || "Required"}
                  </span>
                </div>

                <h2
                  data-testid="task-deck-card-title"
                  className={`adm-task-paper-title ${isCompletedVisual ? "is-complete" : ""}`}
                >
                  {activeTask!.title}
                </h2>

                {activeTask!.subtitle && (
                  <p className="adm-task-paper-subtitle">{activeTask!.subtitle}</p>
                )}

                {/* Photorealistic Matte Obsidian-Navy Embossed CTA Plate */}
                <button
                  type="button"
                  data-testid="task-deck-cta-btn"
                  disabled={isTearingOff}
                  onClick={() => onOpenAction(activeTask!)}
                  className="adm-task-cta-btn"
                >
                  <img
                    src="/assets/portal-tasks/task-deck-cta-plate.png?v=3"
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    className="adm-task-cta-plate-img"
                  />
                  {renderTaskCtaIcon(activeTask!.type)}
                  <span className="adm-task-cta-label">
                    {resolveTaskCtaLabel(activeTask!)}
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 7. Bottom Rail: 3D Beveled Brushed-Gold Left & Right Navigation Arrows */}
        <button
          type="button"
          aria-label="Previous task"
          data-testid="task-deck-prev-btn"
          disabled={!canGoPrev}
          onClick={handlePrev}
          className="adm-task-arrow-btn adm-task-arrow-btn-left"
        >
          <img
            src="/assets/portal-tasks/task-deck-arrow-left.png?v=4"
            alt=""
            draggable={false}
          />
        </button>

        {counterText && (
          <div
            aria-live="polite"
            data-testid="task-deck-counter"
            className="adm-task-counter"
          >
            {counterText}
          </div>
        )}

        <button
          type="button"
          aria-label="Next task"
          data-testid="task-deck-next-btn"
          disabled={!canGoNext}
          onClick={handleNext}
          className="adm-task-arrow-btn adm-task-arrow-btn-right"
        >
          <img
            src="/assets/portal-tasks/task-deck-arrow-right.png?v=4"
            alt=""
            draggable={false}
          />
        </button>

        {/* 8. Integrated Bottom-Right Backlit Segmented Progress Bar (Wide, Flush Inside Docket Bottom Rail) */}
        <AdmiraltyProgressPlaque
          completedCount={completedCount}
          totalCount={totalCount}
          variant="embedded"
        />
      </div>
    </div>
  );
}
