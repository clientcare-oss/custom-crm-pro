import React, { useMemo, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import {
  buildCalendarGrid,
  formatMoneyCompact,
  type CalendarBillEntry,
} from "@shared/billGuardianMath";
import { AlertCircle, Calendar as CalendarIcon, Check } from "lucide-react";

const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

const WEEKDAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

interface BillMonthCalendarProps {
  year: number;
  month: number;
  monthLabel: string;
  todayIso: string;
  entries: CalendarBillEntry[];
  onOpenBillRegister: () => void;
  onSelectEntry: (entry: CalendarBillEntry) => void;
}

function CalendarEntryCard({
  entry,
  onSelect,
  compact = false,
}: {
  entry: CalendarBillEntry;
  onSelect: (entry: CalendarBillEntry) => void;
  compact?: boolean;
}) {
  const needsReview =
    (entry.reviewState === "open" || entry.reviewState === "follow_up") &&
    Boolean(entry.reviewBadge);

  const toneClasses =
    entry.paymentState === "paid"
      ? needsReview
        ? "bg-[#0B2D22]/95 border-[#D4AF5A]/85 hover:border-[#FFE394]"
        : "bg-[#0B2D22]/90 border-[#2E7D5B]/80 hover:border-[#52B788]"
      : entry.paymentState === "past_due"
        ? "bg-[#35171F]/92 border-[#B4535E]/85 hover:border-[#F08A95]"
        : "bg-[#102642]/92 border-[#3C5F8C]/80 hover:border-[#7EA7DA]";

  return (
    <button
      type="button"
      onClick={() => onSelect(entry)}
      data-testid={`bg-cal-entry-${entry.entryKey}`}
      className={cn(
        "w-full text-left rounded-[7px] border px-2 py-1.5 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFE394]",
        "shadow-[0_3px_10px_rgba(0,0,0,0.45)]",
        toneClasses
      )}
    >
      <div className="flex items-start gap-1.5 min-w-0">
        {entry.paymentState === "paid" ? (
          <span
            aria-hidden="true"
            className="mt-0.5 w-[15px] h-[15px] rounded-full bg-[#22C55E] text-[#041B0D] flex items-center justify-center shrink-0 shadow-[0_0_6px_rgba(34,197,94,0.45)]"
          >
            <Check className="w-2.5 h-2.5 stroke-[3.4]" />
          </span>
        ) : entry.paymentState === "past_due" ? (
          <AlertCircle className="mt-0.5 w-[15px] h-[15px] text-[#F87171] shrink-0" />
        ) : (
          <CalendarIcon className="mt-0.5 w-[14px] h-[14px] text-[#9BC1EC] shrink-0" />
        )}

        <div className="min-w-0 flex-1">
          <div className="text-[12.5px] font-semibold text-[#FAF2DE] leading-tight truncate">
            {entry.vendorName}
          </div>
          <div className="mt-0.5 flex items-center gap-1 flex-wrap text-[11px] leading-tight text-[#D6E2F0]">
            <span>
              {formatMoneyCompact(entry.amountCents)} · {entry.statusLabel}
            </span>
            {needsReview && entry.reviewBadge && !compact && (
              <span
                data-testid={`bg-cal-review-badge-${entry.entryKey}`}
                className="inline-flex items-center px-1.5 py-[1px] rounded text-[10px] font-bold bg-[#3B2A0C] border border-[#E5C16C]/90 text-[#FFE59B]"
              >
                {entry.reviewBadge}
              </span>
            )}
          </div>
          {needsReview && entry.reviewBadge && compact && (
            <span
              data-testid={`bg-cal-review-badge-${entry.entryKey}`}
              className="mt-0.5 inline-flex items-center px-1.5 py-[1px] rounded text-[10px] font-bold bg-[#3B2A0C] border border-[#E5C16C]/90 text-[#FFE59B]"
            >
              {entry.reviewBadge}
            </span>
          )}
        </div>
      </div>
    </button>
  );
}

export function BillMonthCalendar({
  year,
  month,
  monthLabel,
  todayIso,
  entries,
  onOpenBillRegister,
  onSelectEntry,
}: BillMonthCalendarProps) {
  const [expandedDayIso, setExpandedDayIso] = useState<string | null>(null);
  const [selectedMobileDayIso, setSelectedMobileDayIso] = useState<string | null>(null);

  const weeks = useMemo(
    () => buildCalendarGrid(year, month, todayIso),
    [year, month, todayIso]
  );

  const entriesByDate = useMemo(() => {
    const map = new Map<string, CalendarBillEntry[]>();
    for (const e of entries) {
      const list = map.get(e.dateIso) || [];
      list.push(e);
      map.set(e.dateIso, list);
    }
    return map;
  }, [entries]);

  const expandedDayEntries = expandedDayIso ? entriesByDate.get(expandedDayIso) || [] : [];
  const mobileVisibleEntries = selectedMobileDayIso
    ? entriesByDate.get(selectedMobileDayIso) || []
    : entries;

  return (
    <section aria-label={`${monthLabel} bill calendar`} className="flex-1 flex flex-col min-h-0">
      {/* Calendar Title + Extending Gold Accent Line + Open Bill Register */}
      <div className="flex items-center gap-4 mb-2.5">
        <h2
          data-testid="bg-calendar-month-heading"
          className="text-[22px] sm:text-[24px] font-bold tracking-wide text-[#F3D999] shrink-0 leading-none"
          style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
        >
          {monthLabel}
        </h2>
        <div
          aria-hidden="true"
          className="h-[1px] flex-1"
          style={{
            background:
              "linear-gradient(90deg, rgba(212,176,98,0.85) 0%, rgba(212,176,98,0.45) 85%, rgba(212,176,98,0.12) 100%)",
          }}
        />
        <button
          type="button"
          onClick={onOpenBillRegister}
          data-testid="bg-open-bill-register"
          className="text-[13.5px] font-medium text-[#EFE3C8] hover:text-[#FFE394] underline underline-offset-4 decoration-[#C9A457]/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E6C374] rounded px-1 shrink-0 cursor-pointer transition-colors"
        >
          Open bill register
        </button>
      </div>

      {/* Desktop & Tablet Traditional 7-Column Month Grid */}
      <div
        data-testid="bg-month-calendar-grid"
        className="hidden md:flex flex-col flex-1 rounded-[10px] border border-[#2A466B] overflow-hidden bg-[#040D1E]/95 shadow-[0_14px_34px_rgba(0,0,0,0.75)]"
      >
        {/* Weekday Header Band */}
        <div
          className="grid grid-cols-7 border-b border-[#2A466B]"
          style={{
            background: "linear-gradient(180deg, #122B47 0%, #0C1F38 100%)",
          }}
        >
          {WEEKDAYS.map((day) => (
            <div
              key={day}
              className="py-1.5 text-center text-[13px] font-semibold tracking-wide text-[#F2E6CA]"
              style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
            >
              {day}
            </div>
          ))}
        </div>

        {/* Calendar Day Matrix */}
        <div className="flex-1 flex flex-col divide-y divide-[#1D3554]">
          {weeks.map((week, wIdx) => (
            <div key={wIdx} className="grid grid-cols-7 flex-1 divide-x divide-[#1D3554]">
              {week.map((cell, cIdx) => {
                if (!cell.dateIso || cell.dayNumber === null) {
                  return (
                    <div
                      key={`empty-${wIdx}-${cIdx}`}
                      className="min-h-[56px] lg:min-h-[58px] bg-[#020917]/80"
                    />
                  );
                }

                const dayEntries = entriesByDate.get(cell.dateIso) || [];
                const visibleEntries = dayEntries.slice(0, 2);
                const overflowCount = Math.max(0, dayEntries.length - visibleEntries.length);

                return (
                  <div
                    key={cell.dateIso}
                    data-testid={cell.isToday ? "bg-calendar-today-cell" : `bg-cal-day-${cell.dateIso}`}
                    className={cn(
                      "relative min-h-[56px] lg:min-h-[58px] p-1 flex flex-col gap-0.5 transition-colors",
                      cell.isToday
                        ? "bg-[#0D213D]/95 ring-1 ring-inset ring-[#E5C16C] shadow-[inset_0_0_16px_rgba(229,193,108,0.12)]"
                        : "bg-[#051126]/85 hover:bg-[#091A34]/90"
                    )}
                  >
                    {/* Top Day Number & Today Badge */}
                    <div className="flex items-center gap-2 px-0.5">
                      <span
                        className={cn(
                          "text-[14px] font-semibold leading-none",
                          cell.isToday ? "text-[#FFE7A3]" : "text-[#E6D9BC]"
                        )}
                        style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                      >
                        {cell.dayNumber}
                      </span>

                      {cell.isToday && (
                        <span
                          data-testid="bg-calendar-today-badge"
                          className="inline-flex items-center px-2 py-[1.5px] rounded-[4px] text-[10.5px] font-bold text-[#081529] leading-none shadow-sm"
                          style={{
                            background:
                              "linear-gradient(180deg, #F6DD97 0%, #D4AC57 100%)",
                          }}
                        >
                          Today
                        </span>
                      )}
                    </div>

                    {/* Bill Cards */}
                    <div className="flex flex-col gap-1 flex-1 justify-end">
                      {visibleEntries.map((entry) => (
                        <CalendarEntryCard
                          key={entry.entryKey}
                          entry={entry}
                          onSelect={onSelectEntry}
                        />
                      ))}

                      {overflowCount > 0 && (
                        <button
                          type="button"
                          onClick={() => setExpandedDayIso(cell.dateIso)}
                          data-testid={`bg-cal-more-${cell.dateIso}`}
                          className="w-full text-center py-0.5 rounded text-[11px] font-semibold text-[#F4DA92] bg-[#0B1F3A] border border-[#C9A457]/55 hover:border-[#FFE394] cursor-pointer transition-colors"
                        >
                          +{overflowCount} more
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {/* Mobile (<768px) Compact 7-Column Tappable Month Grid + Stacked Agenda (zero horizontal scroll) */}
      <div className="md:hidden space-y-3">
        <div className="rounded-[10px] border border-[#2A466B] overflow-hidden bg-[#040D1E]/95">
          <div className="grid grid-cols-7 bg-[#122B47] border-b border-[#2A466B]">
            {WEEKDAYS_SHORT.map((d) => (
              <div
                key={d}
                className="py-1.5 text-center text-[11px] font-semibold text-[#EFE3C8]"
              >
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-px bg-[#1D3554]">
            {weeks.flat().map((cell, idx) => {
              if (!cell.dateIso || cell.dayNumber === null) {
                return <div key={`m-empty-${idx}`} className="h-10 bg-[#020917]" />;
              }
              const dayEntries = entriesByDate.get(cell.dateIso) || [];
              const hasIssue = dayEntries.some(
                (e) =>
                  e.paymentState === "past_due" ||
                  e.reviewState === "open" ||
                  e.reviewState === "follow_up"
              );
              const hasPaid = dayEntries.some((e) => e.paymentState === "paid");
              const hasUpcoming = dayEntries.some((e) => e.paymentState === "upcoming");
              const isSelected = selectedMobileDayIso === cell.dateIso;

              return (
                <button
                  key={cell.dateIso}
                  type="button"
                  onClick={() =>
                    setSelectedMobileDayIso((prev) =>
                      prev === cell.dateIso ? null : cell.dateIso
                    )
                  }
                  className={cn(
                    "h-10 flex flex-col items-center justify-center gap-0.5 text-[12px] cursor-pointer transition-colors",
                    isSelected
                      ? "bg-[#1A3963] text-[#FFF4D4]"
                      : cell.isToday
                        ? "bg-[#0F2442] text-[#FFE394] ring-1 ring-inset ring-[#E5C16C]"
                        : "bg-[#051126] text-[#E6D9BC]"
                  )}
                >
                  <span className="font-semibold leading-none">{cell.dayNumber}</span>
                  {dayEntries.length > 0 && (
                    <span className="flex items-center gap-0.5">
                      {hasIssue && <span className="w-1.5 h-1.5 rounded-full bg-[#E5C16C]" />}
                      {hasPaid && <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E]" />}
                      {hasUpcoming && <span className="w-1.5 h-1.5 rounded-full bg-[#60A5FA]" />}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          {selectedMobileDayIso && (
            <div className="flex items-center justify-between text-[12px] text-[#C9D8EB]">
              <span>Showing bills on {selectedMobileDayIso}</span>
              <button
                type="button"
                onClick={() => setSelectedMobileDayIso(null)}
                className="underline text-[#FFE394] cursor-pointer"
              >
                Show all in {monthLabel}
              </button>
            </div>
          )}
          {mobileVisibleEntries.length === 0 ? (
            <div className="rounded-lg border border-[#1E3554] bg-[#051126] p-4 text-center text-[13px] text-[#A9BED8]">
              No bills scheduled for this selection.
            </div>
          ) : (
            mobileVisibleEntries.map((entry) => (
              <div key={entry.entryKey} className="space-y-1">
                <div className="text-[11px] font-mono text-[#9EB4CF] px-1">
                  {entry.dateIso}
                </div>
                <CalendarEntryCard entry={entry} onSelect={onSelectEntry} />
              </div>
            ))
          )}
        </div>
      </div>

      {/* Crowded Day Overflow Modal (+N more) */}
      <Dialog
        open={expandedDayIso !== null}
        onOpenChange={(nextOpen) => !nextOpen && setExpandedDayIso(null)}
      >
        <DialogContent className="max-w-md bg-[#07162B] border border-[#C9A457]/65 text-[#FAF2DE]">
          <DialogHeader>
            <DialogTitle
              className="text-lg font-bold text-[#FAF2DE]"
              style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
            >
              Bills on {expandedDayIso}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-2 py-1 max-h-[60vh] overflow-y-auto">
            {expandedDayEntries.map((entry) => (
              <CalendarEntryCard
                key={entry.entryKey}
                entry={entry}
                onSelect={(clicked) => {
                  setExpandedDayIso(null);
                  onSelectEntry(clicked);
                }}
              />
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
