import React from "react";
import { Calendar, Plus, Trash2 } from "lucide-react";
import { BlueprintMilestone } from "../scheduleDispatchRegistry";

export interface TicketHoldSlot {
  id: string;
  date: string;
  startTime: string;
  durationMinutes: number;
}

export type TicketWaitingOn = "School" | "Parent / Client" | "Waypoint" | "Multiple Parties" | "Other";

interface HoldSlotsSectionProps {
  slots: TicketHoldSlot[];
  onChangeSlots: (slots: TicketHoldSlot[]) => void;
  waitingOn: TicketWaitingOn;
  onChangeWaitingOn: (v: TicketWaitingOn) => void;
}

export const TicketHoldSlotsSection: React.FC<HoldSlotsSectionProps> = ({
  slots,
  onChangeSlots,
  waitingOn,
  onChangeWaitingOn,
}) => {
  const handleAddSlot = () => {
    const last = slots[slots.length - 1];
    const nextDate = new Date((last?.date || new Date().toISOString().slice(0, 10)) + "T12:00:00");
    nextDate.setDate(nextDate.getDate() + 1);
    const pad = (n: number) => String(n).padStart(2, "0");
    const dateStr = `${nextDate.getFullYear()}-${pad(nextDate.getMonth() + 1)}-${pad(nextDate.getDate())}`;
    onChangeSlots([
      ...slots,
      {
        id: `slot-${Date.now()}`,
        date: dateStr,
        startTime: last?.startTime || "10:00",
        durationMinutes: last?.durationMinutes || 60,
      },
    ]);
  };

  return (
    <div className="space-y-2 rounded-lg border border-[#C5A059]/35 bg-[#051021]/80 p-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold text-[#FFE394]">
          Candidate Hold Options ({slots.length})
        </span>
        <button
          type="button"
          onClick={handleAddSlot}
          className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-[#DFBE77] hover:text-[#FFF1C4] cursor-pointer"
        >
          <Plus className="w-3 h-3" /> Add option
        </button>
      </div>

      <div className="space-y-1.5">
        {slots.map((slot, idx) => (
          <div key={slot.id} className="grid grid-cols-[1fr_92px_66px_24px] gap-1.5 items-center">
            <input
              type="date"
              value={slot.date}
              onChange={(e) => {
                const updated = slots.map((s) =>
                  s.id === slot.id ? { ...s, date: e.target.value } : s
                );
                onChangeSlots(updated);
              }}
              className="wp-sched-ticket-input !h-8 !text-[11.5px] !px-2"
              aria-label={`Option ${idx + 1} date`}
            />
            <input
              type="time"
              value={slot.startTime}
              onChange={(e) => {
                const updated = slots.map((s) =>
                  s.id === slot.id ? { ...s, startTime: e.target.value } : s
                );
                onChangeSlots(updated);
              }}
              className="wp-sched-ticket-input !h-8 !text-[11.5px] !px-1.5"
              aria-label={`Option ${idx + 1} start time`}
            />
            <select
              value={slot.durationMinutes}
              onChange={(e) => {
                const updated = slots.map((s) =>
                  s.id === slot.id ? { ...s, durationMinutes: Number(e.target.value) } : s
                );
                onChangeSlots(updated);
              }}
              className="wp-sched-ticket-input !h-8 !text-[11px] !px-1"
              aria-label={`Option ${idx + 1} duration`}
            >
              <option value={30}>30m</option>
              <option value={45}>45m</option>
              <option value={60}>1 hr</option>
              <option value={90}>90m</option>
              <option value={120}>2 hr</option>
            </select>
            {slots.length > 1 ? (
              <button
                type="button"
                onClick={() => onChangeSlots(slots.filter((s) => s.id !== slot.id))}
                aria-label={`Remove option ${idx + 1}`}
                className="h-7 w-6 inline-flex items-center justify-center rounded text-[#B8A689] hover:text-rose-300 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            ) : (
              <span />
            )}
          </div>
        ))}
      </div>

      <div className="pt-1 flex items-center justify-between gap-2">
        <span className="text-[10.5px] text-[#C8B99D]">Waiting on confirmation from:</span>
        <select
          value={waitingOn}
          onChange={(e) => onChangeWaitingOn(e.target.value as TicketWaitingOn)}
          className="wp-sched-ticket-input !w-auto !h-7 !text-[11px] !px-2"
        >
          <option value="School">School Team</option>
          <option value="Parent / Client">Parent / Client</option>
          <option value="Multiple Parties">School &amp; Parent</option>
          <option value="Waypoint">Waypoint</option>
          <option value="Other">Other</option>
        </select>
      </div>
    </div>
  );
};

interface BlockExtrasProps {
  blockTitle: string;
  onChangeBlockTitle: (v: string) => void;
  scope: "INDIVIDUAL_ADVOCATE" | "ENTIRE_COMPANY";
  onChangeScope: (v: "INDIVIDUAL_ADVOCATE" | "ENTIRE_COMPANY") => void;
  isAllDay: boolean;
  onChangeAllDay: (v: boolean) => void;
  endDate: string;
  onChangeEndDate: (v: string) => void;
}

export const TicketBlockExtras: React.FC<BlockExtrasProps> = ({
  blockTitle,
  onChangeBlockTitle,
  scope,
  onChangeScope,
  isAllDay,
  onChangeAllDay,
  endDate,
  onChangeEndDate,
}) => (
  <div className="space-y-2 rounded-lg border border-[#C5A059]/35 bg-[#051021]/80 p-2.5">
    <div>
      <label className="wp-sched-ticket-label" htmlFor="ticket-block-title">
        Block label
      </label>
      <input
        id="ticket-block-title"
        type="text"
        value={blockTitle}
        onChange={(e) => onChangeBlockTitle(e.target.value)}
        placeholder="e.g., Advocate PTO, Office Closed, Protected Casework"
        className="wp-sched-ticket-input"
      />
    </div>
    <div className="grid grid-cols-2 gap-2">
      <div>
        <label className="wp-sched-ticket-label" htmlFor="ticket-block-scope">
          Applies to
        </label>
        <select
          id="ticket-block-scope"
          value={scope}
          onChange={(e) =>
            onChangeScope(e.target.value as "INDIVIDUAL_ADVOCATE" | "ENTIRE_COMPANY")
          }
          className="wp-sched-ticket-input"
        >
          <option value="INDIVIDUAL_ADVOCATE">Selected Advocate</option>
          <option value="ENTIRE_COMPANY">Entire Company</option>
        </select>
      </div>
      <div>
        <label className="wp-sched-ticket-label" htmlFor="ticket-block-end-date">
          End date
        </label>
        <input
          id="ticket-block-end-date"
          type="date"
          value={endDate}
          onChange={(e) => onChangeEndDate(e.target.value)}
          className="wp-sched-ticket-input"
        />
      </div>
    </div>
    <label className="flex items-center gap-2 text-xs text-[#E6DAC2] cursor-pointer pt-0.5">
      <input
        type="checkbox"
        checked={isAllDay}
        onChange={(e) => onChangeAllDay(e.target.checked)}
        className="rounded border-[#C5A059] bg-[#061224] text-[#DFBE77]"
      />
      <span>All-day unavailable block / closure</span>
    </label>
  </div>
);

export interface TicketBlueprintMilestone extends BlueprintMilestone {
  checked: boolean;
}

interface BlueprintExtrasProps {
  baseDate: string;
  milestones: TicketBlueprintMilestone[];
  onToggleMilestone: (index: number) => void;
}

export const TicketBlueprintExtras: React.FC<BlueprintExtrasProps> = ({
  baseDate,
  milestones,
  onToggleMilestone,
}) => {
  const formatMilestoneDate = (offset: number) => {
    const d = new Date(`${baseDate}T12:00:00`);
    if (isNaN(d.getTime())) return "";
    d.setDate(d.getDate() + offset);
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  };

  return (
    <div className="space-y-1.5 rounded-lg border border-[#C5A059]/35 bg-[#051021]/80 p-2.5">
      <div className="flex items-center justify-between text-[11px]">
        <span className="font-semibold text-[#FFE394] flex items-center gap-1.5">
          <Calendar className="w-3.5 h-3.5 text-[#DFBE77]" />
          Connected Blueprint Milestones
        </span>
        <span className="font-mono text-[10px] text-[#B8C7DC]">
          {milestones.filter((m) => m.checked).length} active
        </span>
      </div>
      <div className="max-h-32 overflow-y-auto space-y-1 pr-1 wp-ticket-scroll">
        {milestones.map((m, idx) => (
          <label
            key={`${m.dayOffset}-${m.title}`}
            className="flex items-start gap-2 text-[11px] text-[#EDE2CC] cursor-pointer py-0.5"
          >
            <input
              type="checkbox"
              checked={m.checked}
              onChange={() => onToggleMilestone(idx)}
              className="mt-0.5 rounded border-[#C5A059] bg-[#061224] text-[#DFBE77]"
            />
            <span className="flex-1 min-w-0 leading-snug">
              <span className="font-mono text-[10px] text-[#DFBE77] mr-1">
                {m.label} ({formatMilestoneDate(m.dayOffset)})
              </span>
              {m.title}
            </span>
          </label>
        ))}
      </div>
    </div>
  );
};
