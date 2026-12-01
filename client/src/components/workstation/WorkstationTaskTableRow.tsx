import React from "react";
import { Check, ChevronDown } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  formatDueColumn,
  formatEstMinutes,
  STATUS_DISPLAY_LABELS,
  type NormalizedTaskStatus,
  type WorkstationTaskItem,
} from "./workstationTaskHelpers";

const GENERAL_STATUS_CHOICES: NormalizedTaskStatus[] = [
  "not_started",
  "in_progress",
  "paused",
  "stuck",
  "complete",
];

const PROJECT_STATUS_CHOICES: NormalizedTaskStatus[] = [
  "not_started",
  "in_progress",
  "complete",
];

interface WorkstationTaskTableRowProps {
  item: WorkstationTaskItem;
  isSelected: boolean;
  compact: boolean;
  isTogglingComplete: boolean;
  isSelectMode?: boolean;
  isMultiSelected?: boolean;
  isDeletionPending?: boolean;
  onSelect: (item: WorkstationTaskItem) => void;
  onToggleComplete: (item: WorkstationTaskItem) => void;
  onChangeStatus?: (item: WorkstationTaskItem, nextStatus: NormalizedTaskStatus) => void;
  onToggleMultiSelect?: (item: WorkstationTaskItem) => void;
}

function InlineStatusSelector({
  item,
  disabled,
  compactText = false,
  onChangeStatus,
}: {
  item: WorkstationTaskItem;
  disabled: boolean;
  compactText?: boolean;
  onChangeStatus?: (item: WorkstationTaskItem, nextStatus: NormalizedTaskStatus) => void;
}) {
  const statusLabel = STATUS_DISPLAY_LABELS[item.normalizedStatus];
  const choices = item.kind === "general" ? GENERAL_STATUS_CHOICES : PROJECT_STATUS_CHOICES;

  if (!onChangeStatus || disabled) {
    return (
      <span
        className={`inline-flex items-center ${
          compactText ? "gap-1.5 text-[#efe6d2]" : "gap-2.5"
        }`}
      >
        <span
          className={`wp-ht-dot wp-ht-dot-${item.normalizedStatus}`}
          aria-hidden="true"
        />
        <span
          className={
            compactText
              ? "text-[12px] text-[#efe6d2]"
              : "font-serif text-[14.5px] font-semibold text-[#f5eedb] whitespace-nowrap"
          }
        >
          {statusLabel}
        </span>
      </span>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
          title="Click to change task status"
          aria-label={`Change status for ${item.title} (currently ${statusLabel})`}
          className={`group/st inline-flex items-center rounded-md border border-transparent transition-all cursor-pointer hover:border-[#c8a258]/55 hover:bg-[#091632]/85 focus:outline-none focus:border-[#e6c786]/80 ${
            compactText
              ? "gap-1.5 px-1.5 py-0.5 -mx-1.5 text-[#efe6d2]"
              : "gap-2 px-2 py-1 -mx-2"
          }`}
        >
          <span
            className={`wp-ht-dot wp-ht-dot-${item.normalizedStatus}`}
            aria-hidden="true"
          />
          <span
            className={
              compactText
                ? "text-[12px] text-[#efe6d2]"
                : "font-serif text-[14.5px] font-semibold text-[#f5eedb] whitespace-nowrap"
            }
          >
            {statusLabel}
          </span>
          <ChevronDown
            className={`${
              compactText ? "h-3 w-3" : "h-3.5 w-3.5"
            } text-[#cbb383] opacity-55 group-hover/st:opacity-100 transition-opacity shrink-0`}
            aria-hidden="true"
          />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        sideOffset={5}
        onClick={(e) => e.stopPropagation()}
        className="min-w-[172px] rounded-xl border border-[#b89350]/70 bg-[#040c1f] p-1.5 text-[#f4edd9] shadow-[0_16px_38px_rgba(0,0,0,0.88)]"
      >
        {choices.map((statusOption) => {
          const isCurrent = item.normalizedStatus === statusOption;
          return (
            <DropdownMenuItem
              key={statusOption}
              onClick={(e) => {
                e.stopPropagation();
                if (!isCurrent) onChangeStatus(item, statusOption);
              }}
              className={`flex items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 font-serif text-[13.5px] cursor-pointer focus:bg-[#0e1e42] focus:text-[#fff9e8] ${
                isCurrent
                  ? "bg-[#122246]/90 text-[#fff6dc] font-bold"
                  : "text-[#e4dac2] hover:bg-[#0b1836]"
              }`}
            >
              <span className="inline-flex items-center gap-2.5">
                <span
                  className={`wp-ht-dot wp-ht-dot-${statusOption}`}
                  aria-hidden="true"
                />
                <span>{STATUS_DISPLAY_LABELS[statusOption]}</span>
              </span>
              {isCurrent && <Check className="h-3.5 w-3.5 text-[#e6c786] shrink-0" />}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function PriorityBadge({ priority }: { priority: WorkstationTaskItem["priority"] }) {
  if (!priority) {
    return <span className="text-[13px] text-[#7f899f]">—</span>;
  }
  const cls =
    priority === "High"
      ? "wp-ht-prio-high"
      : priority === "Medium"
      ? "wp-ht-prio-medium"
      : "wp-ht-prio-low";
  return <span className={`wp-ht-prio-badge ${cls}`}>{priority}</span>;
}

function ProgressCell({ item }: { item: WorkstationTaskItem }) {
  if (item.resolvedProgress === null) {
    return (
      <div className="flex items-center justify-end sm:justify-start">
        <span className="text-[13px] text-[#838da3]" title="No saved progress or checklist">
          —
        </span>
      </div>
    );
  }

  const pct = item.resolvedProgress;
  const fillClass = `wp-ht-fill-${item.normalizedStatus}`;
  const titleText =
    item.progressSource === "checklist"
      ? `${item.checklistDone} of ${item.checklistTotal} steps complete (${pct}%)`
      : `Saved progress: ${pct}%`;

  return (
    <div className="flex items-center gap-2.5 w-full min-w-0" title={titleText}>
      <div className="wp-ht-progress-track" aria-hidden="true">
        {pct > 0 && (
          <div
            className={`wp-ht-progress-fill ${fillClass}`}
            style={{ width: `${pct}%` }}
          />
        )}
      </div>
      <span className="font-serif text-[14px] font-semibold tabular-nums text-[#f0e6d0] w-[42px] text-right shrink-0">
        {pct}%
      </span>
    </div>
  );
}

export function WorkstationTaskTableRow({
  item,
  isSelected,
  compact,
  isTogglingComplete,
  isSelectMode = false,
  isMultiSelected = false,
  isDeletionPending = false,
  onSelect,
  onToggleComplete,
  onChangeStatus,
  onToggleMultiSelect,
}: WorkstationTaskTableRowProps) {
  const dueInfo = formatDueColumn(item.dueDate, item.isComplete);
  const estLabel = formatEstMinutes(item.estimatedMinutes);
  const stuckReason =
    item.normalizedStatus === "stuck" && item.stuckReason ? item.stuckReason : null;

  const handleRowActivate = () => {
    if (isSelectMode && onToggleMultiSelect) {
      onToggleMultiSelect(item);
      return;
    }
    onSelect(item);
  };

  const handleCheckboxClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isSelectMode && onToggleMultiSelect) {
      onToggleMultiSelect(item);
      return;
    }
    onToggleComplete(item);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      handleRowActivate();
    }
  };

  const checkedVisual = isSelectMode ? isMultiSelected : item.isComplete;
  const rowHighlight = isSelectMode ? isMultiSelected : isSelected;

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={handleRowActivate}
      onKeyDown={handleKeyDown}
      aria-selected={rowHighlight}
      className={`wp-ht-row ${rowHighlight ? "wp-ht-row-selected" : ""} ${
        item.isComplete && !isSelectMode ? "wp-ht-row-complete" : ""
      }`}
    >
      {/* Desktop & Tablet Table Layout (>= 768px) */}
      <div className={`hidden md:grid ${compact ? "wp-ht-grid-compact" : "wp-ht-grid-full"}`}>
        {/* 1. Task */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            disabled={!isSelectMode && isTogglingComplete}
            onClick={handleCheckboxClick}
            aria-label={
              isSelectMode
                ? isMultiSelected
                  ? `Deselect ${item.title}`
                  : `Select ${item.title}`
                : item.isComplete
                ? `Mark ${item.title} incomplete`
                : `Complete ${item.title}`
            }
            className={`wp-ht-checkbox ${
              isSelectMode
                ? isMultiSelected
                  ? "!bg-[#b58e47]/40 !border-[#ecd194] !text-[#fff3d2]"
                  : ""
                : item.isComplete
                ? "wp-ht-checkbox-checked"
                : ""
            }`}
          >
            {checkedVisual && <Check className="h-3 w-3 stroke-[2.8]" />}
          </button>

          <div className="min-w-0">
            <div
              className={`font-serif text-[15.5px] leading-snug truncate ${
                item.isComplete
                  ? "line-through text-[#9b9384]"
                  : rowHighlight
                  ? "font-bold text-[#fff8e6]"
                  : "font-semibold text-[#f5eedb]"
              }`}
            >
              {item.title}
            </div>
            {(item.linkedStudentName || item.projectName || isDeletionPending) && (
              <div className="flex items-center gap-1.5 text-[11px] text-[#9b9280] truncate mt-0.5">
                {(item.linkedStudentName || item.projectName) && (
                  <span className="truncate">
                    {[item.linkedStudentName, item.projectName].filter(Boolean).join(" · ")}
                  </span>
                )}
                {isDeletionPending && (
                  <span className="shrink-0 rounded border border-amber-500/45 bg-amber-500/15 px-1.5 py-0 text-[10px] font-medium text-amber-300">
                    Deletion Pending
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* 2. Priority */}
        <div>
          <PriorityBadge priority={item.priority} />
        </div>

        {/* 3. Est. time */}
        <div className="font-serif text-[14px] text-[#ece2cc] tabular-nums whitespace-nowrap">
          {estLabel}
        </div>

        {/* 4. Due */}
        <div
          className={`font-serif text-[14px] whitespace-nowrap ${
            dueInfo.isOverdue ? "text-[#e59284] font-semibold" : "text-[#ece2cc]"
          }`}
        >
          {dueInfo.label}
        </div>

        {/* 5. Status (inline click-to-change without opening right detail panel) */}
        {!compact && (
          <div className="min-w-0">
            <InlineStatusSelector
              item={item}
              disabled={isSelectMode || isTogglingComplete}
              onChangeStatus={onChangeStatus}
            />
            {stuckReason && (
              <p
                className="font-serif text-[12px] text-[#df8d7e] leading-snug mt-0.5 pl-[22px] line-clamp-2"
                title={stuckReason}
              >
                {stuckReason}
              </p>
            )}
          </div>
        )}

        {/* 6. Progress (separate from Est. time; hidden in compact 4-col split mode) */}
        {!compact && <ProgressCell item={item} />}
      </div>

      {/* Narrow Screen Stacked Row Layout (< 768px — zero horizontal scrolling) */}
      <div className="md:hidden space-y-2 min-w-0">
        <div className="flex items-start gap-2.5 min-w-0">
          <button
            type="button"
            disabled={!isSelectMode && isTogglingComplete}
            onClick={handleCheckboxClick}
            aria-label={
              isSelectMode
                ? isMultiSelected
                  ? `Deselect ${item.title}`
                  : `Select ${item.title}`
                : item.isComplete
                ? `Mark ${item.title} incomplete`
                : `Complete ${item.title}`
            }
            className={`wp-ht-checkbox mt-0.5 ${
              isSelectMode
                ? isMultiSelected
                  ? "!bg-[#b58e47]/40 !border-[#ecd194] !text-[#fff3d2]"
                  : ""
                : item.isComplete
                ? "wp-ht-checkbox-checked"
                : ""
            }`}
          >
            {checkedVisual && <Check className="h-3 w-3 stroke-[2.8]" />}
          </button>

          <div className="flex-1 min-w-0">
            <div
              className={`text-[14.5px] leading-snug break-words ${
                item.isComplete ? "line-through text-[#9b9384]" : "font-medium text-[#f2ead6]"
              }`}
            >
              {item.title}
            </div>
            {(item.linkedStudentName || item.projectName) && (
              <div className="text-[11px] text-[#9b9280] truncate mt-0.5">
                {[item.linkedStudentName, item.projectName].filter(Boolean).join(" · ")}
              </div>
            )}
          </div>

          <PriorityBadge priority={item.priority} />
        </div>

        <div className="pl-[27px] flex items-center flex-wrap gap-x-3.5 gap-y-1 text-[12px] text-[#cfc5ae]">
          <span>
            <span className="text-[#8e8573]">Est: </span>
            {estLabel}
          </span>
          <span className={dueInfo.isOverdue ? "text-[#dc8a7c] font-medium" : ""}>
            <span className="text-[#8e8573]">Due: </span>
            {dueInfo.label}
          </span>
          <InlineStatusSelector
            item={item}
            disabled={isSelectMode || isTogglingComplete}
            compactText
            onChangeStatus={onChangeStatus}
          />
        </div>

        {stuckReason && (
          <p className="pl-[27px] text-[11.5px] text-[#cd8274] leading-snug break-words">
            Blocker: {stuckReason}
          </p>
        )}

        <div className="pl-[27px] flex items-center gap-2 min-w-0">
          <span className="text-[11px] text-[#8e8573] shrink-0">Progress</span>
          <div className="flex-1 max-w-[200px]">
            <ProgressCell item={item} />
          </div>
        </div>
      </div>
    </div>
  );
}
