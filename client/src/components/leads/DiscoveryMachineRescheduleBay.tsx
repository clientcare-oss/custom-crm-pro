import React, { useEffect, useMemo, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { trpc } from "@/lib/trpc";
import {
  buildMondayFirstMonthGrid,
  DEFAULT_RESCHEDULE_SLOTS,
  formatRescheduleDateLong,
  formatRescheduleSummaryChip,
  formatTime24To12,
  parseLocalDateYmd,
  parseWeeklyAvailableDayIndices,
  toLocalDateYmd,
} from "./discoveryCallMachineHelpers";

export interface DiscoveryMachineRescheduleBayProps {
  selectedDate: string;
  selectedTime: string;
  timeZoneShort: string;
  rescheduleNote: string;
  onChangeDate: (ymd: string) => void;
  onChangeTime: (time24: string) => void;
  onChangeNote: (val: string) => void;
}

const WEEKDAY_HEADERS = ["M", "T", "W", "T", "F", "S", "S"] as const;

export function DiscoveryMachineRescheduleBay({
  selectedDate,
  selectedTime,
  timeZoneShort,
  rescheduleNote,
  onChangeDate,
  onChangeTime,
  onChangeNote,
}: DiscoveryMachineRescheduleBayProps) {
  const todayRef = useMemo(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
  }, []);

  const initialParsed = parseLocalDateYmd(selectedDate) || todayRef;
  const [viewYear, setViewYear] = useState(initialParsed.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialParsed.getMonth());

  // Sync viewed calendar month when selectedDate changes programmatically
  useEffect(() => {
    const dt = parseLocalDateYmd(selectedDate);
    if (!dt) return;
    setViewYear(dt.getFullYear());
    setViewMonth(dt.getMonth());
  }, [selectedDate]);

  // Fetch real Discovery Call session type so calendar availability & open slots reflect live CRM rules
  const sessionTypesQuery = trpc.sessionTypes.listPortal.useQuery(undefined, {
    retry: false,
    staleTime: 120_000,
  });

  const discoverySessionType = useMemo(() => {
    const list: any[] = Array.isArray(sessionTypesQuery.data) ? sessionTypesQuery.data : [];
    return (
      list.find((st) => /discovery/i.test(String(st?.name || ""))) ||
      list[0] ||
      null
    );
  }, [sessionTypesQuery.data]);

  const availableDayIndices = useMemo(
    () => parseWeeklyAvailableDayIndices(discoverySessionType?.weeklyHours),
    [discoverySessionType?.weeklyHours]
  );

  const slotsQuery = trpc.appointments.getAvailableSlots.useQuery(
    {
      sessionTypeId: discoverySessionType?.id ?? 0,
      date: selectedDate,
    },
    {
      enabled: Boolean(discoverySessionType?.id && selectedDate),
      retry: false,
    }
  );

  const displaySlots = useMemo<string[]>(() => {
    const live = Array.isArray(slotsQuery.data) ? slotsQuery.data : [];
    if (live.length > 0) return live;
    return [...DEFAULT_RESCHEDULE_SLOTS];
  }, [slotsQuery.data]);

  // Ensure selectedTime stays highlighted if available slots change for the newly picked day
  useEffect(() => {
    if (displaySlots.length === 0) return;
    if (!displaySlots.includes(selectedTime)) {
      onChangeTime(displaySlots[0]);
    }
  }, [displaySlots, selectedTime, onChangeTime]);

  const monthCells = useMemo(
    () => buildMondayFirstMonthGrid(viewYear, viewMonth),
    [viewYear, viewMonth]
  );

  const monthHeading = useMemo(
    () =>
      new Date(viewYear, viewMonth, 1).toLocaleDateString("en-US", {
        month: "long",
        year: "numeric",
      }),
    [viewYear, viewMonth]
  );

  const handleShiftMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const dateLongLabel = formatRescheduleDateLong(selectedDate);
  const summaryChipText = formatRescheduleSummaryChip(
    selectedDate,
    selectedTime,
    timeZoneShort
  );

  return (
    <div className="dcm-resched-frame" data-testid="dcm-reschedule-session-bay">
      <div className="dcm-resched-header">
        <span className="dcm-resched-header-title">
          {discoverySessionType?.name
            ? `${discoverySessionType.name} Session`
            : "Discovery Call Session"}
        </span>
      </div>

      <div className="dcm-resched-body">
        {/* Column 1: Interactive Monday-First Monthly Mini-Calendar */}
        <div className="dcm-resched-cal-card" data-testid="dcm-reschedule-calendar">
          <div className="dcm-resched-cal-nav">
            <button
              type="button"
              onClick={() => handleShiftMonth(-1)}
              aria-label="Previous month"
              className="dcm-resched-cal-arrow"
            >
              <ChevronLeft className="w-[1.15cqw] h-[1.15cqw]" />
            </button>
            <span className="dcm-resched-cal-month">{monthHeading}</span>
            <button
              type="button"
              onClick={() => handleShiftMonth(1)}
              aria-label="Next month"
              className="dcm-resched-cal-arrow"
            >
              <ChevronRight className="w-[1.15cqw] h-[1.15cqw]" />
            </button>
          </div>

          <div className="dcm-resched-cal-dow" aria-hidden="true">
            {WEEKDAY_HEADERS.map((d, idx) => (
              <span key={`${d}-${idx}`}>{d}</span>
            ))}
          </div>

          <div className="dcm-resched-cal-grid" role="grid" aria-label="Choose reschedule date">
            {monthCells.map((day, idx) => {
              if (day === null) {
                return <span key={`blank-${idx}`} className="dcm-resched-cal-blank" />;
              }
              const cellDate = new Date(viewYear, viewMonth, day, 0, 0, 0);
              const cellYmd = toLocalDateYmd(viewYear, viewMonth, day);
              const isPast = cellDate.getTime() < todayRef.getTime();
              const isSelected = cellYmd === selectedDate;
              const hasAvailability = !isPast && availableDayIndices.has(cellDate.getDay());

              return (
                <button
                  key={cellYmd}
                  type="button"
                  disabled={isPast}
                  onClick={() => onChangeDate(cellYmd)}
                  data-testid={`dcm-resched-day-${cellYmd}`}
                  aria-pressed={isSelected}
                  className={`dcm-resched-cal-day ${isSelected ? "is-selected" : ""} ${
                    isPast ? "is-past" : ""
                  }`}
                >
                  <span>{day}</span>
                  {hasAvailability && (
                    <span className="dcm-resched-day-dot" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <span className="dcm-resched-vsep" aria-hidden="true" />

        {/* Column 2: Available Times (ET) 2x2 Hardware Slot Buttons */}
        <div className="dcm-resched-times-col">
          <div className="dcm-resched-col-head">
            <span className="dcm-resched-col-title">
              Available Times ({timeZoneShort})
            </span>
            <span className="dcm-resched-col-sub">{dateLongLabel}</span>
          </div>

          {slotsQuery.isFetching && !slotsQuery.data ? (
            <div className="dcm-resched-loading">
              <Loader2 className="w-[1.0cqw] h-[1.0cqw] animate-spin text-[#93c5fd]" />
              <span>Checking availability…</span>
            </div>
          ) : (
            <div
              className="dcm-resched-slots-grid"
              role="radiogroup"
              aria-label={`Available times (${timeZoneShort})`}
            >
              {displaySlots.slice(0, 6).map((slot24) => {
                const isSelected = slot24 === selectedTime;
                return (
                  <button
                    key={slot24}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    data-testid={`dcm-resched-slot-${slot24}`}
                    onClick={() => onChangeTime(slot24)}
                    className={`dcm-resched-slot-btn ${isSelected ? "is-selected" : ""}`}
                  >
                    {isSelected && (
                      <Check className="dcm-resched-slot-check" aria-hidden="true" />
                    )}
                    <span>{formatTime24To12(slot24)}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <span className="dcm-resched-vsep" aria-hidden="true" />

        {/* Column 3: Rescheduling Note + Live Selected Date/Time Summary Pill */}
        <div className="dcm-resched-note-col">
          <label htmlFor="dcm-outcome-note" className="dcm-resched-col-title">
            Rescheduling note
          </label>
          <textarea
            id="dcm-outcome-note"
            value={rescheduleNote}
            onChange={(e) => onChangeNote(e.target.value)}
            placeholder="Parent requested an afternoon discovery call."
            aria-label="Rescheduling note"
            className="dcm-resched-note-textarea"
          />
          <div className="dcm-resched-summary-pill" data-testid="dcm-reschedule-summary-pill">
            {summaryChipText}
          </div>
        </div>
      </div>
    </div>
  );
}
