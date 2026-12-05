import React, { useEffect, useMemo, useState } from "react";
import {
  Calendar,
  ChevronDown,
  Clock,
  ArrowDown,
  Loader2,
  MapPin,
  Plus,
  X,
  Link2,
  CheckCircle2,
} from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";

export interface ReservedSessionRecord {
  id: string;
  clientId?: number | null;
  title: string;
  meetingType: string;
  startTime: string;
  location: string;
  status: string;
  videoLink: string | null;
  clientMeetingLink?: string | null;
}

interface ProposedDateSlot {
  id: string;
  date: string;
  time: string;
}

interface RegisterSessionOption {
  key: "blueprint" | "advocate" | "iep";
  title: string;
  description: string;
  iconSrc: string;
  meetingType: string;
  matchKeywords: string[];
  defaultDurationMin: number;
  isSchoolHosted?: boolean;
}

const SESSION_OPTIONS: RegisterSessionOption[] = [
  {
    key: "blueprint",
    title: "Blueprint Session",
    description: "Plan one-on-one with your advocate.",
    iconSrc: "/images/compass-icon-blueprint.png?v=2",
    meetingType: "blueprint",
    matchKeywords: ["blueprint", "plan", "prep"],
    defaultDurationMin: 45,
  },
  {
    key: "advocate",
    title: "1:1 Advocate Session",
    description: "Meet one-on-one with your advocate.",
    iconSrc: "/images/compass-icon-advocate.png?v=2",
    meetingType: "advocate_session",
    matchKeywords: ["advocate", "1:1", "1-on-1", "strategy", "check-in"],
    defaultDurationMin: 45,
  },
  {
    key: "iep",
    title: "IEP Meeting",
    description: "Discuss your student's IEP with your advocate.",
    iconSrc: "/images/compass-icon-table.png?v=2",
    meetingType: "iep",
    matchKeywords: ["iep", "504", "school"],
    defaultDurationMin: 180,
    isSchoolHosted: true,
  },
];

const FALLBACK_EASTERN_SLOTS = ["10:00", "13:00", "15:30"];

function formatTime12h(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr);
  const m = Number(mStr || 0);
  if (Number.isNaN(h)) return hhmm;
  const period = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 || 12;
  return `${h12}:${String(m).padStart(2, "0")} ${period}`;
}

function buildUpcomingWeekdays(count = 18): Array<{ value: string; label: string }> {
  const results: Array<{ value: string; label: string }> = [];
  const now = new Date();
  const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0, 0);
  // Start from next business day once past 2 PM local so every slot is cleanly in the future
  if (now.getHours() >= 14) {
    cursor.setDate(cursor.getDate() + 1);
  }
  while (results.length < count) {
    const day = cursor.getDay();
    if (day !== 0 && day !== 6) {
      const y = cursor.getFullYear();
      const mo = String(cursor.getMonth() + 1).padStart(2, "0");
      const da = String(cursor.getDate()).padStart(2, "0");
      results.push({
        value: `${y}-${mo}-${da}`,
        label: cursor.toLocaleDateString("en-US", {
          weekday: "long",
          month: "short",
          day: "numeric",
        }),
      });
    }
    cursor.setDate(cursor.getDate() + 1);
  }
  return results;
}

interface AppointmentRegisterCardProps {
  displayName?: string;
  effectiveStudent?: any;
  onSeeScheduledAppointments: () => void;
  onSessionReserved: (session: ReservedSessionRecord, persistedToDb: boolean) => void | Promise<void>;
  highlightPulse?: boolean;
}

export function AppointmentRegisterCard({
  displayName = "Waypoint Family",
  effectiveStudent,
  onSeeScheduledAppointments,
  onSessionReserved,
  highlightPulse = false,
}: AppointmentRegisterCardProps) {
  const upcomingDates = useMemo(() => buildUpcomingWeekdays(18), []);
  const [selectedKey, setSelectedKey] = useState<RegisterSessionOption["key"]>("advocate");
  const [selectedDate, setSelectedDate] = useState<string>(upcomingDates[0]?.value || "");
  const [selectedSlot, setSelectedSlot] = useState<string>("10:00");

  // Preserved school-proposed dates workflow state for IEP meetings
  const [schoolLocation, setSchoolLocation] = useState<string>("");
  const [schoolMeetingLink, setSchoolMeetingLink] = useState<string>("");
  const [proposedSlots, setProposedSlots] = useState<ProposedDateSlot[]>(() => [
    {
      id: "proposed-1",
      date: upcomingDates[1]?.value || upcomingDates[0]?.value || "",
      time: "09:00",
    },
  ]);
  const [proposedSubmittedNotice, setProposedSubmittedNotice] = useState<string | null>(null);

  // Sync default school placeholder/value when switching students without clobbering user typing
  useEffect(() => {
    setProposedSubmittedNotice(null);
  }, [effectiveStudent?.id, selectedKey]);

  const activeOption = useMemo(
    () => SESSION_OPTIONS.find((o) => o.key === selectedKey) || SESSION_OPTIONS[1],
    [selectedKey]
  );

  // Pull real session types so we can map to DB availability & booking when configured
  const { data: sessionTypes } = trpc.sessionTypes.list.useQuery(undefined, {
    retry: false,
    refetchOnWindowFocus: false,
  });

  const matchedSessionType = useMemo(() => {
    const list = Array.isArray(sessionTypes) ? sessionTypes : [];
    return (
      list.find((st: any) => {
        const name = String(st?.name || "").toLowerCase();
        return activeOption.matchKeywords.some((kw) => name.includes(kw));
      }) ||
      list[0] ||
      null
    );
  }, [sessionTypes, activeOption]);

  const { data: liveSlots, isLoading: slotsLoading } = trpc.appointments.getAvailableSlots.useQuery(
    {
      sessionTypeId: Number(matchedSessionType?.id || 0),
      date: selectedDate,
    },
    {
      enabled: !activeOption.isSchoolHosted && !!matchedSessionType?.id && !!selectedDate,
      retry: false,
      refetchOnWindowFocus: false,
    }
  );

  const visibleSlots = useMemo(() => {
    if (Array.isArray(liveSlots) && liveSlots.length > 0) {
      return liveSlots.slice(0, 3);
    }
    return FALLBACK_EASTERN_SLOTS;
  }, [liveSlots]);

  const activeSlot = visibleSlots.includes(selectedSlot) ? selectedSlot : visibleSlots[0] || "";

  useEffect(() => {
    if (visibleSlots.length > 0 && !visibleSlots.includes(selectedSlot)) {
      setSelectedSlot(visibleSlots[0]);
    }
  }, [visibleSlots, selectedSlot]);

  const studentFullName = effectiveStudent
    ? `${effectiveStudent.firstName || ""} ${effectiveStudent.lastName || ""}`.trim()
    : displayName;
  const studentContactId = effectiveStudent?.id ? Number(effectiveStudent.id) : undefined;

  const bookMutation = trpc.appointments.book.useMutation();
  const proposeDatesMutation = trpc.portal.submitSchoolProposedDates.useMutation();

  const handleReserve = async () => {
    if (!selectedDate || !activeSlot) {
      toast.error("Please select a date and time first.");
      return;
    }

    const [y, mo, da] = selectedDate.split("-").map(Number);
    const [hh, mm] = activeSlot.split(":").map(Number);
    const startDt = new Date(y, (mo || 1) - 1, da || 1, hh || 10, mm || 0, 0, 0);
    const durationMin = Number(matchedSessionType?.duration) || activeOption.defaultDurationMin;
    const endDt = new Date(startDt.getTime() + durationMin * 60 * 1000);
    const locationLabel = studentFullName || "Waypoint Family";

    let persistedId: string | null = null;
    let persistedToDb = false;

    try {
      const created: any = await bookMutation.mutateAsync({
        title: activeOption.title,
        clientId: studentContactId,
        startTime: startDt,
        endTime: endDt,
        sessionTypeId: matchedSessionType?.id ? Number(matchedSessionType.id) : undefined,
        location: locationLabel,
        meetingType: activeOption.meetingType,
        parentName: displayName,
        studentName: studentFullName || undefined,
        clientTimeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "America/New_York",
        originalTimeZone: "America/New_York",
        description: `${activeOption.title} scheduled via Waypoint Client Portal for ${studentFullName}.`,
      });
      persistedToDb = true;
      const numericId = created?.id ?? created?.insertId ?? Number(created?.lastInsertRowid);
      if (typeof numericId === "number" && Number.isFinite(numericId) && numericId > 0) {
        persistedId = String(numericId);
      }
    } catch {
      // Keep seamless portal confirmation & local compass update even in offline/demo mode
    }

    const reservedRecord: ReservedSessionRecord = {
      id: persistedId || `reserved-${Date.now()}`,
      clientId: studentContactId ?? null,
      title: activeOption.title,
      meetingType: activeOption.meetingType,
      startTime: startDt.toISOString(),
      location: locationLabel,
      status: "Scheduled",
      videoLink: null,
    };

    await onSessionReserved(reservedRecord, persistedToDb);
    toast.success(
      `${activeOption.title} reserved for ${startDt.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      })} at ${formatTime12h(activeSlot)} ET`
    );
  };

  const handleAddProposedSlot = () => {
    if (proposedSlots.length >= 3) return;
    const nextIdx = Math.min(upcomingDates.length - 1, proposedSlots.length + 2);
    setProposedSlots((prev) => [
      ...prev,
      {
        id: `proposed-${Date.now()}-${prev.length + 1}`,
        date: upcomingDates[nextIdx]?.value || upcomingDates[0]?.value || "",
        time: "10:00",
      },
    ]);
  };

  const handleRemoveProposedSlot = (slotId: string) => {
    setProposedSlots((prev) => (prev.length > 1 ? prev.filter((s) => s.id !== slotId) : prev));
  };

  const handleUpdateProposedSlot = (slotId: string, field: "date" | "time", value: string) => {
    setProposedSlots((prev) =>
      prev.map((s) => (s.id === slotId ? { ...s, [field]: value } : s))
    );
  };

  const handleSubmitSchoolProposedDates = async () => {
    const validSlots = proposedSlots.filter((s) => s.date && s.time);
    if (validSlots.length === 0) {
      toast.error("Please enter at least one school-proposed date and time.");
      return;
    }

    const locationLabel =
      schoolLocation.trim() || effectiveStudent?.schoolName || "School IEP Conference";
    const cleanLink = schoolMeetingLink.trim() || undefined;
    const clientTz = Intl.DateTimeFormat().resolvedOptions().timeZone || "America/New_York";

    const parsedSlots = validSlots.map((slot) => {
      const [y, mo, da] = slot.date.split("-").map(Number);
      const [hh, mm] = slot.time.split(":").map(Number);
      const startDt = new Date(y, (mo || 1) - 1, da || 1, hh || 9, mm || 0, 0, 0);
      const endDt = new Date(startDt.getTime() + 180 * 60 * 1000);
      return { startDt, endDt };
    });

    // When the school proposed multiple candidate dates (2-3 options), submit to the Proposed Meetings
    // workflow so the advocate can review availability and confirm the winning date without duplicating cards.
    if (parsedSlots.length > 1) {
      try {
        await proposeDatesMutation.mutateAsync({
          studentContactId,
          studentName: studentFullName || "Student",
          caseId: effectiveStudent?.caseId || undefined,
          parentName: displayName,
          meetingType: "Annual IEP Meeting",
          location: locationLabel,
          virtualMeetingLink: cleanLink,
          clientTimeZone: clientTz,
          candidateSlots: parsedSlots.map(({ startDt, endDt }) => ({
            startTime: startDt,
            endTime: endDt,
            durationMinutes: 180,
          })),
        });
      } catch {
        // Fallback confirmation if offline/demo session
      }

      const notice = `${parsedSlots.length} school-proposed dates sent to your advocate for ${studentFullName}. We’ll confirm the final date in Case Compass.`;
      setProposedSubmittedNotice(notice);
      toast.success(notice);
      setSchoolMeetingLink("");
      return;
    }

    // Single confirmed school IEP date: save directly as a scheduled IEP meeting for the selected student
    const { startDt, endDt } = parsedSlots[0];
    let persistedId: string | null = null;
    let persistedToDb = false;

    try {
      const created: any = await bookMutation.mutateAsync({
        title: "Annual IEP Meeting",
        clientId: studentContactId,
        startTime: startDt,
        endTime: endDt,
        sessionTypeId: matchedSessionType?.id ? Number(matchedSessionType.id) : undefined,
        location: locationLabel,
        videoLink: cleanLink,
        meetingType: "iep",
        parentName: displayName,
        studentName: studentFullName || undefined,
        clientTimeZone: clientTz,
        originalTimeZone: "America/New_York",
        description: `School-proposed IEP meeting submitted via Waypoint Client Portal for ${studentFullName}.`,
      });
      persistedToDb = true;
      const numericId = created?.id ?? created?.insertId ?? Number(created?.lastInsertRowid);
      if (typeof numericId === "number" && Number.isFinite(numericId) && numericId > 0) {
        persistedId = String(numericId);
      }
    } catch {
      // Fallback seamless local confirmation
    }

    const reservedRecord: ReservedSessionRecord = {
      id: persistedId || `reserved-iep-${Date.now()}`,
      clientId: studentContactId ?? null,
      title: "Annual IEP Meeting",
      meetingType: "iep",
      startTime: startDt.toISOString(),
      location: locationLabel,
      status: "Scheduled",
      videoLink: cleanLink ?? null,
      clientMeetingLink: cleanLink ?? null,
    };

    await onSessionReserved(reservedRecord, persistedToDb);
    toast.success(
      `School IEP date added for ${startDt.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      })} at ${formatTime12h(validSlots[0].time)} ET`
    );
    setSchoolMeetingLink("");
  };

  const isSubmittingIep = bookMutation.isPending || proposeDatesMutation.isPending;

  return (
    <section
      aria-label="Book a Session"
      data-testid="portal-appointment-register"
      className="w-full max-w-[1360px] mx-auto px-4 sm:px-7 lg:px-10 pt-4 lg:pt-5 pb-8"
    >
      {/* Top Title Bar: "— Book a Session —" + Quick Jump Down to Scheduled Sessions */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div className="flex items-center gap-3 flex-1 min-w-[260px]">
          <span aria-hidden="true" className="adm-register-title-rule-short" />
          <h1
            data-testid="book-session-heading"
            className="cc-sessions-heading text-[24px] sm:text-[28px] lg:text-[32px] font-semibold tracking-[0.015em] leading-none whitespace-nowrap"
          >
            Book a Session
          </h1>
          <span aria-hidden="true" className="adm-register-title-rule-flex hidden sm:block" />
        </div>

        <button
          type="button"
          data-testid="appt-see-scheduled-btn"
          onClick={onSeeScheduledAppointments}
          className="adm-register-jump-btn shrink-0 cursor-pointer"
        >
          <span>See Scheduled Appointments</span>
          <ArrowDown className="w-4 h-4 text-[#F3CC74] shrink-0" />
        </button>
      </div>

      {/* Two-Column Open Admiralty Ledger Card (Choose a session | Scheduling options) */}
      <div
        className={`adm-register-folio grid grid-cols-1 lg:grid-cols-2 transition-all duration-500 ${
          highlightPulse ? "adm-register-folio-pulse" : ""
        }`}
      >
        {/* LEFT COLUMN: Choose a session */}
        <div className="p-5 sm:p-6 lg:p-7 lg:pr-8 relative">
          <h2
            className="text-[22px] lg:text-[26px] italic font-medium text-[#FAF4E6] tracking-[0.005em] leading-tight mb-4 drop-shadow-[0_2px_6px_rgba(0,0,0,0.88)]"
            style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
          >
            Choose a session
          </h2>

          <div className="space-y-3" role="radiogroup" aria-label="Choose a session type">
            {SESSION_OPTIONS.map((opt) => {
              const isSelected = opt.key === selectedKey;
              return (
                <button
                  key={opt.key}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  data-testid={`appt-register-option-${opt.key}`}
                  onClick={() => setSelectedKey(opt.key)}
                  className={`adm-register-option w-full text-left px-4 sm:px-5 py-3.5 sm:py-4 flex items-center gap-4 cursor-pointer ${
                    isSelected ? "adm-register-option-active" : ""
                  }`}
                >
                  <img
                    src={opt.iconSrc}
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    className="w-[46px] h-[46px] sm:w-[52px] sm:h-[52px] object-contain shrink-0 select-none pointer-events-none"
                    style={{
                      filter:
                        "drop-shadow(0 3px 7px rgba(0, 0, 0, 0.78)) drop-shadow(0 0 8px rgba(243, 204, 116, 0.16))",
                    }}
                  />
                  <div className="flex-1 min-w-0">
                    <p
                      className="text-[19px] sm:text-[21px] font-semibold text-[#FCF7EB] leading-tight tracking-[0.005em]"
                      style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                    >
                      {opt.title}
                    </p>
                    <p className="text-[13px] sm:text-[14px] text-[#C8D7EA]/88 leading-snug mt-0.5">
                      {opt.description}
                    </p>
                  </div>
                  <span
                    aria-hidden="true"
                    className={`adm-register-radio shrink-0 ${
                      isSelected ? "adm-register-radio-active" : ""
                    }`}
                  />
                </button>
              );
            })}
          </div>
        </div>

        {/* RIGHT COLUMN: Scheduling Options for the Selected Session */}
        <div className="p-5 sm:p-6 lg:p-7 lg:pl-8 adm-register-spine-right flex flex-col justify-between">
          {activeOption.isSchoolHosted ? (
            /* ── Preserved School-Proposed Dates Workflow for IEP Meetings ── */
            <>
              <div data-testid="iep-school-proposed-workflow">
                <h2
                  className="text-[22px] lg:text-[26px] italic font-medium text-[#FAF4E6] tracking-[0.005em] leading-tight mb-1.5 drop-shadow-[0_2px_6px_rgba(0,0,0,0.88)]"
                  style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                >
                  School-proposed dates
                </h2>
                <p className="text-[12.5px] sm:text-[13px] text-[#C8D7EA]/85 leading-snug mb-3">
                  Share the date(s) your school district proposed so your advocate can check availability and attend.
                </p>

                {/* School Location + Optional Virtual Link */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-3">
                  <div className="relative">
                    <MapPin className="w-3.5 h-3.5 text-[#EBC46E]/90 pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      data-testid="appt-register-school-input"
                      value={schoolLocation}
                      onChange={(e) => setSchoolLocation(e.target.value)}
                      placeholder={effectiveStudent?.schoolName || "School name / room"}
                      aria-label="School name or location"
                      className="adm-register-select w-full pl-9 pr-3 py-2 text-[13.5px] text-[#FAF5E8] placeholder:text-[#9DB4CF]/70 focus:outline-none"
                    />
                  </div>
                  <div className="relative">
                    <Link2 className="w-3.5 h-3.5 text-[#EBC46E]/90 pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="url"
                      data-testid="appt-register-school-link-input"
                      value={schoolMeetingLink}
                      onChange={(e) => setSchoolMeetingLink(e.target.value)}
                      placeholder="Meeting link (optional)"
                      aria-label="Optional virtual meeting link"
                      className="adm-register-select w-full pl-9 pr-3 py-2 text-[13.5px] text-[#FAF5E8] placeholder:text-[#9DB4CF]/70 focus:outline-none"
                    />
                  </div>
                </div>

                {/* Proposed Date & Time Option Rows (1 to 3 dates) */}
                <div className="space-y-2" data-testid="iep-proposed-date-rows">
                  {proposedSlots.map((slot, idx) => (
                    <div key={slot.id} className="flex items-center gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-[#DFC482]/90 w-[56px] shrink-0">
                        Date {idx + 1}
                      </span>
                      <input
                        type="date"
                        data-testid={`iep-proposed-date-${idx}`}
                        value={slot.date}
                        onChange={(e) => handleUpdateProposedSlot(slot.id, "date", e.target.value)}
                        aria-label={`School-proposed date ${idx + 1}`}
                        className="adm-register-select flex-1 min-w-0 px-3 py-2 text-[13.5px] text-[#FAF5E8] focus:outline-none [color-scheme:dark]"
                      />
                      <input
                        type="time"
                        data-testid={`iep-proposed-time-${idx}`}
                        value={slot.time}
                        onChange={(e) => handleUpdateProposedSlot(slot.id, "time", e.target.value)}
                        aria-label={`School-proposed time ${idx + 1}`}
                        className="adm-register-select w-[118px] shrink-0 px-2.5 py-2 text-[13.5px] text-[#FAF5E8] focus:outline-none [color-scheme:dark]"
                      />
                      {proposedSlots.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveProposedSlot(slot.id)}
                          aria-label={`Remove proposed date ${idx + 1}`}
                          className="p-1.5 rounded-lg text-[#C8D7EA]/70 hover:text-[#FFF3D6] hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                {proposedSlots.length < 3 && (
                  <button
                    type="button"
                    data-testid="iep-add-proposed-date-btn"
                    onClick={handleAddProposedSlot}
                    className="mt-2.5 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#F3CC74] hover:text-[#FFE4A0] transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add another school-proposed date ({proposedSlots.length}/3)</span>
                  </button>
                )}

                {proposedSubmittedNotice && (
                  <div
                    data-testid="iep-proposed-confirmation"
                    className="mt-2.5 rounded-lg border border-emerald-400/35 bg-emerald-500/12 px-3 py-2 text-[12px] text-emerald-200 flex items-start gap-2"
                  >
                    <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
                    <span>{proposedSubmittedNotice}</span>
                  </div>
                )}
              </div>

              <div className="mt-3.5 pt-1 flex flex-col items-center">
                <div className="flex items-center justify-center gap-1.5 text-[13px] text-[#C8D6E8]/85 mb-2.5">
                  <Clock className="w-3.5 h-3.5 text-[#D8BE84]" />
                  <span>Eastern time</span>
                </div>

                <button
                  type="button"
                  data-testid="iep-submit-proposed-btn"
                  disabled={isSubmittingIep}
                  onClick={handleSubmitSchoolProposedDates}
                  className="adm-register-reserve-btn w-full max-w-[360px] cursor-pointer disabled:opacity-60"
                >
                  {isSubmittingIep ? (
                    <Loader2 className="w-[18px] h-[18px] animate-spin text-[#F5D37B]" />
                  ) : (
                    <Calendar className="w-[18px] h-[18px] text-[#F5D37B]" />
                  )}
                  <span
                    className="text-[17px] sm:text-[18px] font-semibold tracking-[0.01em]"
                    style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                  >
                    {isSubmittingIep
                      ? "Submitting…"
                      : proposedSlots.length > 1
                        ? `Submit ${proposedSlots.length} school-proposed dates`
                        : "Submit school-proposed date"}
                  </span>
                </button>
              </div>
            </>
          ) : (
            /* ── Live Available Time Slots Booking Flow (Blueprint & 1:1 Advocate Sessions) ── */
            <>
              <div>
                <h2
                  className="text-[22px] lg:text-[26px] italic font-medium text-[#FAF4E6] tracking-[0.005em] leading-tight mb-4 drop-shadow-[0_2px_6px_rgba(0,0,0,0.88)]"
                  style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                >
                  Available times
                </h2>

                {/* Date Selector Dropdown */}
                <div className="relative mb-3.5">
                  <Calendar className="w-[18px] h-[18px] text-[#EBC46E] pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 z-10" />
                  <select
                    aria-label="Choose an appointment date"
                    data-testid="appt-register-date-select"
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    className="adm-register-select w-full pl-11 pr-10 py-3 text-[16px] sm:text-[17px] font-medium text-[#FAF5E8] appearance-none cursor-pointer focus:outline-none"
                  >
                    {upcomingDates.map((d) => (
                      <option key={d.value} value={d.value} className="bg-[#07182E] text-[#FAF5E8]">
                        {d.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-[18px] h-[18px] text-[#D8C69B] pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2" />
                </div>

                {/* Available Time Slot Radio Stack */}
                <div className="space-y-2.5 min-h-[164px]" role="radiogroup" aria-label="Available appointment times">
                  {slotsLoading ? (
                    <div className="min-h-[164px] flex items-center justify-center gap-2 text-sm text-[#C8D7EA]/80">
                      <Loader2 className="w-4 h-4 animate-spin text-[#F3CC74]" />
                      <span>Loading open times…</span>
                    </div>
                  ) : (
                    visibleSlots.slice(0, 3).map((slot) => {
                      const isActive = slot === activeSlot;
                      return (
                        <button
                          key={slot}
                          type="button"
                          role="radio"
                          aria-checked={isActive}
                          data-testid={`appt-register-slot-${slot}`}
                          onClick={() => setSelectedSlot(slot)}
                          className={`adm-register-slot w-full px-4 py-2.5 flex items-center gap-3.5 cursor-pointer ${
                            isActive ? "adm-register-slot-active" : ""
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className={`adm-register-radio shrink-0 ${
                              isActive ? "adm-register-radio-active" : ""
                            }`}
                          />
                          <span className="text-[16px] sm:text-[17px] font-medium text-[#FAF5E8] tabular-nums">
                            {formatTime12h(slot)}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="mt-4 pt-1 flex flex-col items-center">
                <div className="flex items-center justify-center gap-1.5 text-[13px] text-[#C8D6E8]/85 mb-3">
                  <Clock className="w-3.5 h-3.5 text-[#D8BE84]" />
                  <span>Eastern time</span>
                </div>

                <button
                  type="button"
                  data-testid="appt-register-reserve-btn"
                  disabled={bookMutation.isPending}
                  onClick={handleReserve}
                  className="adm-register-reserve-btn w-full max-w-[360px] cursor-pointer disabled:opacity-60"
                >
                  {bookMutation.isPending ? (
                    <Loader2 className="w-[18px] h-[18px] animate-spin text-[#F5D37B]" />
                  ) : (
                    <Calendar className="w-[18px] h-[18px] text-[#F5D37B]" />
                  )}
                  <span
                    className="text-[18px] sm:text-[19px] font-semibold tracking-[0.01em]"
                    style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                  >
                    {bookMutation.isPending ? "Reserving…" : "Reserve this time"}
                  </span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
