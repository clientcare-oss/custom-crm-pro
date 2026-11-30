import React, { useMemo, useState } from "react";
import { BrainItem, getCategoryStyle, PRIORITY_CONFIG, STATUS_CONFIG, type Status } from "./types";
import {
  FileText,
  Pin,
  Clock,
  CheckCircle2,
  Calendar,
  Pencil,
  Zap,
  Copy,
  Trash2,
  MoreVertical,
  Building,
  User,
  Archive,
} from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";

interface NotesListViewProps {
  notes: BrainItem[];
  summaryCounts: {
    total: number;
    pinned: number;
    inProgress: number;
    done: number;
    notStarted: number;
  };
  activeStatusFilter?: string;
  onStatusFilterChange?: (status: string) => void;
  onEditClick: (note: BrainItem) => void;
  onTakeActionClick: (note: BrainItem) => void;
  onTogglePin: (note: BrainItem) => void;
  onDuplicate: (note: BrainItem) => void;
  onDelete: (id: number) => void;
  onBulkMove: (ids: number[], targetScope: "employee" | "company") => void;
  onBulkStatusChange: (ids: number[], status: Status) => void;
  companyName?: string;
}

const STATUS_TEXT_COLOR: Record<Status, string> = {
  not_started: "text-[#cfd9e8]",
  in_progress: "text-[#63a4f4]",
  done: "text-[#39c88c]",
  archived: "text-[#8e9db5]",
};

export default function NotesListView({
  notes,
  summaryCounts,
  activeStatusFilter = "all",
  onStatusFilterChange,
  onEditClick,
  onTakeActionClick,
  onTogglePin,
  onDuplicate,
  onDelete,
  onBulkMove,
  onBulkStatusChange,
  companyName = "Waypoint Advocates",
}: NotesListViewProps) {
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [pinnedOnly, setPinnedOnly] = useState(false);

  const visibleNotes = useMemo(() => {
    if (!pinnedOnly) return notes;
    return notes.filter((n) => n.pinned);
  }, [notes, pinnedOnly]);

  const allSelected =
    visibleNotes.length > 0 && visibleNotes.every((n) => selectedIds.includes(n.id));

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(visibleNotes.map((n) => n.id));
    }
  };

  const toggleSelectOne = (id: number) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const formatDate = (dateVal: string | Date | undefined | null) => {
    if (!dateVal) return "—";
    try {
      const d = new Date(dateVal);
      if (Number.isNaN(d.getTime())) return String(dateVal);
      return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
    } catch {
      return String(dateVal);
    }
  };

  return (
    <div className="wp-notes-list-shell">
      {/* ── Photorealistic Charred-Oak Ribbon (Left Ivy · 4 KPI Cards · Quote Note · Right Sunset Lighthouse) ── */}
      <div className="wp-notes-list-ribbon">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          {/* 4 Glass KPI Stat Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 flex-1 max-w-[660px]">
            <button
              type="button"
              onClick={() => {
                setPinnedOnly(false);
                onStatusFilterChange?.("all");
              }}
              className={`wp-notes-kpi-card ${
                !pinnedOnly && activeStatusFilter === "all" ? "wp-notes-kpi-card-active" : ""
              }`}
            >
              <FileText className="w-6 h-6 text-[#e4b64c] shrink-0" />
              <div>
                <div className="text-[11.5px] font-medium text-[#9fb1ca]">Total Notes</div>
                <div className="text-[22px] font-bold text-[#f3f6fb] leading-tight tabular-nums mt-0.5">
                  {summaryCounts.total}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setPinnedOnly((v) => !v)}
              className={`wp-notes-kpi-card ${pinnedOnly ? "wp-notes-kpi-card-active" : ""}`}
            >
              <Pin className="w-6 h-6 text-[#e34b4b] fill-[#e34b4b]/80 -rotate-45 shrink-0" />
              <div>
                <div className="text-[11.5px] font-medium text-[#9fb1ca]">Pinned</div>
                <div className="text-[22px] font-bold text-[#f3f6fb] leading-tight tabular-nums mt-0.5">
                  {summaryCounts.pinned}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setPinnedOnly(false);
                onStatusFilterChange?.(
                  activeStatusFilter === "in_progress" ? "all" : "in_progress"
                );
              }}
              className={`wp-notes-kpi-card ${
                !pinnedOnly && activeStatusFilter === "in_progress"
                  ? "wp-notes-kpi-card-active"
                  : ""
              }`}
            >
              <Clock className="w-6 h-6 text-[#5ca2f2] shrink-0" />
              <div>
                <div className="text-[11.5px] font-medium text-[#9fb1ca]">In Progress</div>
                <div className="text-[22px] font-bold text-[#f3f6fb] leading-tight tabular-nums mt-0.5">
                  {summaryCounts.inProgress}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setPinnedOnly(false);
                onStatusFilterChange?.(activeStatusFilter === "done" ? "all" : "done");
              }}
              className={`wp-notes-kpi-card ${
                !pinnedOnly && activeStatusFilter === "done" ? "wp-notes-kpi-card-active" : ""
              }`}
            >
              <CheckCircle2 className="w-6 h-6 text-[#3bc676] fill-[#3bc676]/20 shrink-0" />
              <div>
                <div className="text-[11.5px] font-medium text-[#9fb1ca]">Done</div>
                <div className="text-[22px] font-bold text-[#f3f6fb] leading-tight tabular-nums mt-0.5">
                  {summaryCounts.done}
                </div>
              </div>
            </button>
          </div>

          {/* Tilted Handwritten Parchment Quote Card beside Sunset Lighthouse */}
          <div className="hidden lg:flex items-center justify-end shrink-0">
            <div className="wp-notes-quote-card">
              <p className="wp-notes-quote-text">
                Ideas become progress
                <br />
                when you capture them.{" "}
                <span className="text-[#c7644b] not-italic" aria-hidden="true">
                  ♥
                </span>
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* ── Bulk Actions Bar (When rows are checked) ── */}
      {selectedIds.length > 0 && (
        <div className="px-4 pt-3">
          <div className="w-full rounded-xl bg-[#111e36] border border-[#f2c155]/60 p-2.5 px-4 flex flex-wrap items-center justify-between gap-2 shadow-xl">
            <span className="text-xs font-bold text-[#f5cb68] font-mono">
              {selectedIds.length} note{selectedIds.length === 1 ? "" : "s"} selected
            </span>

            <div className="flex items-center gap-2 flex-wrap">
              <Button
                size="sm"
                onClick={() => {
                  onBulkMove(selectedIds, "employee");
                  setSelectedIds([]);
                }}
                className="text-xs h-7 bg-sky-600 hover:bg-sky-500 text-white font-bold gap-1 cursor-pointer"
              >
                <User className="w-3 h-3" />
                Move to My Notes
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  onBulkMove(selectedIds, "company");
                  setSelectedIds([]);
                }}
                className="text-xs h-7 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold gap-1 cursor-pointer"
              >
                <Building className="w-3 h-3" />
                Move to {companyName}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  onBulkStatusChange(selectedIds, "done");
                  setSelectedIds([]);
                }}
                className="text-xs h-7 border-slate-600 text-slate-100 hover:bg-slate-800 gap-1 cursor-pointer"
              >
                <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                Mark Done
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setSelectedIds([])}
                className="text-xs h-7 text-slate-400 hover:text-white cursor-pointer"
              >
                Clear
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ── Structured Executive Midnight-Navy Notes Table ── */}
      <div className="wp-notes-table-wrap">
        <div className="wp-notes-table-card">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[900px]">
              <thead>
                <tr className="border-b border-[#22324d] bg-[#0c1525] text-[10.5px] font-bold uppercase tracking-[0.07em] text-[#8ea2bf]">
                  <th className="py-3.5 px-4 w-11 text-center">
                    <Checkbox
                      checked={allSelected}
                      onCheckedChange={toggleSelectAll}
                      className="border-[#516483] data-[state=checked]:bg-[#f3c155] data-[state=checked]:border-[#f3c155] data-[state=checked]:text-[#111827]"
                      aria-label="Select all notes"
                    />
                  </th>
                  <th className="py-3.5 px-3">Note / Title</th>
                  <th className="py-3.5 px-3 w-32">Category</th>
                  <th className="py-3.5 px-3 w-36">Status</th>
                  <th className="py-3.5 px-3 w-28">Priority</th>
                  <th className="py-3.5 px-3 w-36">Bring Up Date</th>
                  <th className="py-3.5 px-3 w-32">Created</th>
                  <th className="py-3.5 px-4 w-44 text-left">Actions</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-[#1b2940]/80 text-xs">
                {visibleNotes.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-14 text-center text-[#879bb8] text-sm">
                      {pinnedOnly
                        ? "No pinned notes yet. Click the pin icon beside any note to keep it at the top."
                        : "No matching notes found. Try adjusting your search or filters."}
                    </td>
                  </tr>
                ) : (
                  visibleNotes.map((note) => {
                    const isSelected = selectedIds.includes(note.id);
                    const isDone = note.status === "done";
                    const catStyle = getCategoryStyle(note.category);
                    const statusInfo = STATUS_CONFIG[note.status] || STATUS_CONFIG.not_started;
                    const statusTextColor =
                      STATUS_TEXT_COLOR[note.status] || STATUS_TEXT_COLOR.not_started;
                    const priorityInfo = PRIORITY_CONFIG[note.priority] || PRIORITY_CONFIG.medium;
                    const isHigh = note.priority === "high" || note.priority === "urgent";
                    const isLow = note.priority === "low";

                    return (
                      <tr
                        key={note.id}
                        className={`group transition-colors hover:bg-[#121e33]/90 ${
                          isSelected ? "bg-[#162742]/80" : ""
                        }`}
                      >
                        {/* Checkbox */}
                        <td className="py-3 px-4 text-center">
                          <Checkbox
                            checked={isSelected}
                            onCheckedChange={() => toggleSelectOne(note.id)}
                            className="border-[#516483] data-[state=checked]:bg-[#f3c155] data-[state=checked]:border-[#f3c155] data-[state=checked]:text-[#111827]"
                            aria-label={`Select ${note.title}`}
                          />
                        </td>

                        {/* Pin + Title + Body Preview */}
                        <td
                          onClick={() => onEditClick(note)}
                          className="py-3 px-3 cursor-pointer max-w-[360px]"
                        >
                          <div className="flex items-start gap-2.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onTogglePin(note);
                              }}
                              className="mt-0.5 shrink-0 transition-opacity cursor-pointer"
                              title={note.pinned ? "Unpin note" : "Pin note"}
                              aria-label={note.pinned ? `Unpin ${note.title}` : `Pin ${note.title}`}
                            >
                              <Pin
                                className={`w-4 h-4 ${
                                  note.pinned
                                    ? "fill-[#f2b938] text-[#f2b938] drop-shadow-[0_1px_3px_rgba(242,185,56,0.4)]"
                                    : "text-[#586b89] opacity-0 group-hover:opacity-75 hover:!opacity-100 hover:text-[#f2b938]"
                                }`}
                              />
                            </button>

                            <div className="flex-1 min-w-0">
                              <div
                                className={`font-semibold text-[13.5px] leading-snug line-clamp-1 transition-colors group-hover:text-[#f6cc68] ${
                                  isDone ? "line-through text-[#8396b2]" : "text-[#eef3fa]"
                                }`}
                              >
                                {note.title}
                              </div>
                              {(note.body || note.nextStep) && (
                                <p className="text-[11.5px] text-[#7f93b0] line-clamp-1 mt-0.5">
                                  {note.body || note.nextStep}
                                </p>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* Category Pastel Pill */}
                        <td className="py-3 px-3">
                          <span
                            className={`inline-flex items-center px-3 py-1 rounded-full text-[11px] font-bold border whitespace-nowrap ${catStyle.bg} ${catStyle.text} ${catStyle.border}`}
                          >
                            {note.category}
                          </span>
                        </td>

                        {/* Status Recessed Dark Pill */}
                        <td className="py-3 px-3">
                          <span className={`wp-notes-status-pill ${statusTextColor}`}>
                            <span className={`w-2 h-2 rounded-full shrink-0 ${statusInfo.dot}`} />
                            <span>{statusInfo.label}</span>
                          </span>
                        </td>

                        {/* Priority Badge */}
                        <td className="py-3 px-3">
                          <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold whitespace-nowrap">
                            <span
                              className={`w-4 h-4 rounded-full inline-flex items-center justify-center text-[10px] font-black text-white shrink-0 ${
                                isHigh
                                  ? "bg-[#dc3c30]"
                                  : isLow
                                  ? "bg-[#43a656]"
                                  : "bg-[#387ad9]"
                              }`}
                            >
                              {isHigh ? "!" : isLow ? "↓" : "i"}
                            </span>
                            <span
                              className={
                                isHigh
                                  ? "text-[#e96a5d]"
                                  : isLow
                                  ? "text-[#58c46e]"
                                  : "text-[#e5b343]"
                              }
                            >
                              {priorityInfo.label}
                            </span>
                          </span>
                        </td>

                        {/* Bring Up Date */}
                        <td className="py-3 px-3 text-[#b8c6db] whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5 text-[12px]">
                            <Calendar className="w-3.5 h-3.5 text-[#778ba8] shrink-0" />
                            <span>{formatDate(note.bringUpDate)}</span>
                          </span>
                        </td>

                        {/* Created */}
                        <td className="py-3 px-3 text-[#92a5c0] text-[12px] whitespace-nowrap">
                          {formatDate(note.createdAt)}
                        </td>

                        {/* 5 Action Icons: Edit · Zap · Copy · Delete · More */}
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onEditClick(note)}
                              className="p-1.5 rounded-lg text-[#95a8c4] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                              title="Edit Note"
                              aria-label={`Edit ${note.title}`}
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>

                            <button
                              type="button"
                              onClick={() => onTakeActionClick(note)}
                              className="p-1.5 rounded-lg text-[#e5b23d] hover:text-[#fbd26e] hover:bg-amber-400/12 transition-colors cursor-pointer"
                              title="Take Action (My Tasks, Recommend, Assign, Bring Up)"
                              aria-label={`Take action on ${note.title}`}
                            >
                              <Zap className="w-3.5 h-3.5" />
                            </button>

                            <button
                              type="button"
                              onClick={() => onDuplicate(note)}
                              className="p-1.5 rounded-lg text-[#95a8c4] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                              title="Duplicate Note"
                              aria-label={`Duplicate ${note.title}`}
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>

                            <button
                              type="button"
                              onClick={() => onDelete(note.id)}
                              className="p-1.5 rounded-lg text-[#95a8c4] hover:text-rose-400 hover:bg-rose-400/10 transition-colors cursor-pointer"
                              title="Delete Note"
                              aria-label={`Delete ${note.title}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>

                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <button
                                  type="button"
                                  className="p-1.5 rounded-lg text-[#95a8c4] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                                  title="More options"
                                  aria-label={`More actions for ${note.title}`}
                                >
                                  <MoreVertical className="w-3.5 h-3.5" />
                                </button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent
                                align="end"
                                className="bg-[#0e1728] border border-[#2a3b58] text-[#e2eaf6] text-xs"
                              >
                                <DropdownMenuItem
                                  onClick={() => onTogglePin(note)}
                                  className="cursor-pointer focus:bg-[#1a2944]"
                                >
                                  <Pin className="w-3.5 h-3.5 mr-2 text-[#f2b938]" />
                                  {note.pinned ? "Unpin Note" : "Pin to Top"}
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() => onBulkStatusChange([note.id], "in_progress")}
                                  className="cursor-pointer focus:bg-[#1a2944]"
                                >
                                  <Clock className="w-3.5 h-3.5 mr-2 text-[#5ca2f2]" />
                                  Mark In Progress
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() => onBulkStatusChange([note.id], "done")}
                                  className="cursor-pointer focus:bg-[#1a2944]"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5 mr-2 text-[#3bc676]" />
                                  Mark Done
                                </DropdownMenuItem>
                                <DropdownMenuSeparator className="bg-[#23344f]" />
                                <DropdownMenuItem
                                  onClick={() =>
                                    onBulkMove(
                                      [note.id],
                                      note.scope === "company" ? "employee" : "company"
                                    )
                                  }
                                  className="cursor-pointer focus:bg-[#1a2944]"
                                >
                                  {note.scope === "company" ? (
                                    <>
                                      <User className="w-3.5 h-3.5 mr-2 text-sky-400" />
                                      Move to My Notes
                                    </>
                                  ) : (
                                    <>
                                      <Building className="w-3.5 h-3.5 mr-2 text-amber-400" />
                                      Move to {companyName}
                                    </>
                                  )}
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() => onBulkStatusChange([note.id], "archived")}
                                  className="cursor-pointer focus:bg-[#1a2944] text-slate-400"
                                >
                                  <Archive className="w-3.5 h-3.5 mr-2" />
                                  Archive Note
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
