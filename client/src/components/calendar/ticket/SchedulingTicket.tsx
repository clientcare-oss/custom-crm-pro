import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlertTriangle,
  Calendar as CalendarIcon,
  ChevronDown,
  Clock,
  FileText,
  GraduationCap,
  Hourglass,
  Lock,
  User,
  Users,
  Video,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { serializeAppointmentDescription } from "@shared/appointmentClientMessage";
import { SIX_CORE_ZONES, getFriendlyTimeZoneName } from "@shared/timezones";
import {
  STANDARD_IEP_BLUEPRINT_MILESTONES,
  ScheduleMode,
  getMeetingOptionByName,
} from "../scheduleDispatchRegistry";
import { classifyAppointmentOrbCategory } from "../calendarCategoryHelpers";
import { CalendarDraftPreview } from "../CalendarPaperEventItem";
import type { ScheduleActionType } from "../MasterScheduleModal";
import { SearchableMeetingTypeSelect } from "./SearchableMeetingTypeSelect";
import { MeetingGuideSheet } from "./MeetingGuideSheet";
import {
  TicketBlockExtras,
  TicketBlueprintExtras,
  TicketBlueprintMilestone,
  TicketHoldSlot,
  TicketHoldSlotsSection,
  TicketWaitingOn,
} from "./TicketHoldAndBlueprintExtras";
import { DoNotServeChannelGuard } from "@/components/do-not-serve/DoNotServeChannelGuard";
import { isDoNotServeReviewError } from "@/components/do-not-serve/doNotServeStyles";

export interface TicketConfirmedPayload {
  appointmentId?: number;
  dateStr: string;
  title: string;
  mode: ScheduleMode;
}

export interface SchedulingTicketProps {
  isOpen: boolean;
  /** Live date controlled by calendar clicks; changing it moves the draft without losing entered fields */
  activeDate: Date;
  initialTime?: string;
  defaultAction?: ScheduleActionType;
  advocateList: { id: string; name: string; status?: string }[];
  defaultAdvocateName?: string;
  /** Emits live watercolor draft preview updates to CalendarView */
  onDraftPreviewChange: (draft: CalendarDraftPreview | null) => void;
  /** Fired ONLY after backend persistence succeeds so watercolor settles into physical paper */
  onConfirmedSuccess: (payload: TicketConfirmedPayload) => void;
  /** Fired when user cancels / closes without saving so watercolor erases cleanly */
  onRequestCancel: () => void;
  /** Optional callback to switch active date when user edits Date input inside ticket */
  onDateEditedInTicket?: (date: Date) => void;
}

const MODE_LABELS: { value: ScheduleMode; label: string; cta: string }[] = [
  { value: "MEETINGS", label: "School meeting", cta: "Schedule meeting" },
  { value: "CLIENT_SESSIONS", label: "Client & family meeting", cta: "Schedule session" },
  { value: "HOLDS", label: "Tentative hold (multi-slot)", cta: "Place tentative holds" },
  { value: "BLOCKS", label: "Unavailable block / closure", cta: "Save calendar block" },
  { value: "INTERNAL", label: "Internal team event", cta: "Schedule team event" },
  { value: "BLUEPRINT", label: "Blueprint scheduling", cta: "Schedule blueprint" },
];

const DEFAULT_TYPE_BY_MODE: Record<ScheduleMode, string> = {
  MEETINGS: "Annual IEP Meeting",
  CLIENT_SESSIONS: "1:1 Advocate Strategy Session",
  HOLDS: "Annual IEP Meeting",
  BLOCKS: "PERSONAL_BLACKOUT::PTO",
  INTERNAL: "Team Meeting",
  BLUEPRINT: "Annual IEP Meeting",
};

const TIME_SLOTS_30M: { value: string; label: string }[] = (() => {
  const out: { value: string; label: string }[] = [];
  for (let h = 7; h <= 19; h++) {
    for (const m of [0, 30]) {
      if (h === 19 && m === 30) continue;
      const val = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
      const ampm = h >= 12 ? "PM" : "AM";
      const h12 = h % 12 || 12;
      out.push({ value: val, label: `${h12}:${String(m).padStart(2, "0")} ${ampm}` });
    }
  }
  return out;
})();

function toDateStr(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function getZoneShortCode(tz: string): string {
  const found = SIX_CORE_ZONES.find((z) => z.id === tz);
  return found?.code || "EST";
}

function resolveInitialMode(action?: ScheduleActionType): ScheduleMode {
  if (action === "PROPOSED_HOLDS") return "HOLDS";
  if (action === "BLOCK_TIME" || action === "OFFICE_CLOSURE") return "BLOCKS";
  return "MEETINGS";
}

/**
 * Floating Brass-Clipped Scheduling Ticket that opens directly over the live Calendar
 * beside the selected date cell, painting a live watercolor draft onto the parchment
 * and preserving all 6 scheduling categories and existing workflows.
 */
export const SchedulingTicket: React.FC<SchedulingTicketProps> = ({
  isOpen,
  activeDate,
  initialTime = "10:00",
  defaultAction,
  advocateList,
  defaultAdvocateName = "Byron Honea",
  onDraftPreviewChange,
  onConfirmedSuccess,
  onRequestCancel,
  onDateEditedInTicket,
}) => {
  const utils = trpc.useUtils();
  const ticketRef = useRef<HTMLDivElement>(null);

  const [mode, setMode] = useState<ScheduleMode>(() => resolveInitialMode(defaultAction));
  const [meetingType, setMeetingType] = useState<string>(() =>
    defaultAction === "OFFICE_CLOSURE"
      ? "OFFICE_CLOSED::Company Closure"
      : DEFAULT_TYPE_BY_MODE[resolveInitialMode(defaultAction)]
  );
  const [familyId, setFamilyId] = useState<string>("");
  const [studentId, setStudentId] = useState<string>("");
  const [advocateName, setAdvocateName] = useState<string>(defaultAdvocateName);
  const [dateStr, setDateStr] = useState<string>(() => toDateStr(activeDate));
  const [startTime, setStartTime] = useState<string>(initialTime || "10:00");
  const [durationMinutes, setDurationMinutes] = useState<number>(60);
  const [clientTimeZone, setClientTimeZone] = useState<string>("America/New_York");

  // Expandable sections (kept closed initially for compact ticket matching reference)
  const [notesOpen, setNotesOpen] = useState<boolean>(false);
  const [guideOpen, setGuideOpen] = useState<boolean>(false);
  const [videoLink, setVideoLink] = useState<string>("");
  const [clientDirections, setClientDirections] = useState<string>("");
  const [internalNotes, setInternalNotes] = useState<string>("");
  const [checklistState, setChecklistState] = useState<Record<string, boolean>>({});
  const [validationError, setValidationError] = useState<string | null>(null);
  const [paintRevision, setPaintRevision] = useState<number>(1);

  // Mode-specific extras (Holds, Blocks, Internal, Blueprint)
  const [holdSlots, setHoldSlots] = useState<TicketHoldSlot[]>(() => {
    const base = toDateStr(activeDate);
    const d2 = new Date(activeDate);
    d2.setDate(d2.getDate() + 2);
    return [
      { id: "slot-1", date: base, startTime: initialTime || "10:00", durationMinutes: 60 },
      { id: "slot-2", date: toDateStr(d2), startTime: "13:00", durationMinutes: 60 },
    ];
  });
  const [waitingOn, setWaitingOn] = useState<TicketWaitingOn>("School");
  const [blockTitle, setBlockTitle] = useState<string>("");
  const [blockScope, setBlockScope] = useState<"INDIVIDUAL_ADVOCATE" | "ENTIRE_COMPANY">(
    defaultAction === "OFFICE_CLOSURE" ? "ENTIRE_COMPANY" : "INDIVIDUAL_ADVOCATE"
  );
  const [blockAllDay, setBlockAllDay] = useState<boolean>(defaultAction === "OFFICE_CLOSURE");
  const [blockEndDate, setBlockEndDate] = useState<string>(() => toDateStr(activeDate));
  const [internalTitle, setInternalTitle] = useState<string>("");
  const [blueprintMilestones, setBlueprintMilestones] = useState<TicketBlueprintMilestone[]>(() =>
    STANDARD_IEP_BLUEPRINT_MILESTONES.map((m) => ({ ...m, checked: m.defaultChecked }))
  );

  // Do Not Serve guard state
  const [dnsForceOpenKey, setDnsForceOpenKey] = useState(0);
  const [dnsOverrideReason, setDnsOverrideReason] = useState("");

  // Positioning state relative to active date cell `[data-cal-date]`
  const [ticketPos, setTicketPos] = useState<{
    top: number;
    left: number;
    side: "right" | "left";
    pointerTop: number;
  }>({ top: 150, left: 640, side: "right", pointerTop: 120 });

  // Contacts query (shared with CRM cache)
  const { data: allContacts = [] } = trpc.contacts.list.useQuery(undefined, {
    enabled: isOpen,
    staleTime: 300000,
  });

  const { parentsList, studentsList } = useMemo(() => {
    const list = allContacts as Array<{
      id: number;
      firstName?: string | null;
      lastName?: string | null;
      jobTitle?: string | null;
      parentContactId?: number | null;
      phone?: string | null;
      email?: string | null;
      timezone?: string | null;
      confirmedTimeZone?: string | null;
    }>;
    const students = list.filter((c) => c.jobTitle === "Student");
    const parents = list.filter((c) => c.jobTitle !== "Student");
    return { parentsList: parents, studentsList: students };
  }, [allContacts]);

  const filteredStudents = useMemo(() => {
    if (!familyId) return studentsList;
    const pid = Number(familyId);
    const linked = studentsList.filter((s) => Number(s.parentContactId) === pid);
    return linked.length > 0 ? linked : studentsList;
  }, [studentsList, familyId]);

  const selectedStudent = useMemo(
    () => studentsList.find((s) => String(s.id) === studentId) || null,
    [studentsList, studentId]
  );
  const selectedFamily = useMemo(
    () => parentsList.find((p) => String(p.id) === familyId) || null,
    [parentsList, familyId]
  );

  // Sync external calendar date clicks WITHOUT clearing any entered form values!
  useEffect(() => {
    if (!isOpen) return;
    const nextStr = toDateStr(activeDate);
    if (nextStr !== dateStr) {
      setDateStr(nextStr);
      setBlockEndDate((prev) => (prev < nextStr ? nextStr : prev));
      setHoldSlots((prev) => {
        if (prev.length === 0) return prev;
        const first = { ...prev[0], date: nextStr };
        const rest = prev.slice(1).map((slot, idx) => {
          if (slot.date <= nextStr) {
            const bumped = new Date(`${nextStr}T12:00:00`);
            bumped.setDate(bumped.getDate() + (idx + 1) * 2);
            return { ...slot, date: toDateStr(bumped) };
          }
          return slot;
        });
        return [first, ...rest];
      });
      setPaintRevision((r) => r + 1);
    }
  }, [activeDate, isOpen]);

  // Sync defaultAction when reopening with a specific shortcut (Holds / Block / Closure)
  useEffect(() => {
    if (!isOpen) return;
    const nextMode = resolveInitialMode(defaultAction);
    setMode(nextMode);
    setMeetingType(
      defaultAction === "OFFICE_CLOSURE"
        ? "OFFICE_CLOSED::Company Closure"
        : DEFAULT_TYPE_BY_MODE[nextMode]
    );
    if (defaultAction === "OFFICE_CLOSURE") {
      setBlockScope("ENTIRE_COMPANY");
      setBlockAllDay(true);
    }
    if (initialTime) setStartTime(initialTime);
    setValidationError(null);
    setPaintRevision((r) => r + 1);
  }, [isOpen, defaultAction, initialTime]);

  // Keep live watercolor preview synchronized with the ticket fields
  useEffect(() => {
    if (!isOpen) return;
    const displayStudent = selectedStudent
      ? `${selectedStudent.firstName || ""} ${selectedStudent.lastName || ""}`.trim()
      : selectedFamily
        ? `${selectedFamily.firstName || ""} ${selectedFamily.lastName || ""}`.trim()
        : undefined;

    const cleanTypeLabel =
      mode === "BLOCKS"
        ? blockTitle.trim() || meetingType.split("::")[1] || "Unavailable Block"
        : mode === "INTERNAL"
          ? internalTitle.trim() || meetingType
          : meetingType;

    const categoryKey =
      mode === "BLOCKS"
        ? meetingType.startsWith("OFFICE_CLOSED")
          ? "deadline"
          : "other"
        : mode === "INTERNAL"
          ? "team"
          : classifyAppointmentOrbCategory({
              meetingType: cleanTypeLabel,
              title: cleanTypeLabel,
            });

    onDraftPreviewChange({
      dateStr,
      startTime,
      durationMinutes,
      categoryKey,
      meetingTypeLabel: cleanTypeLabel,
      studentName: displayStudent,
      phase: "painting",
      paintRevision,
      badgeLabel: mode === "HOLDS" ? "Hold" : "Draft",
    });
  }, [
    isOpen,
    dateStr,
    startTime,
    durationMinutes,
    mode,
    meetingType,
    blockTitle,
    internalTitle,
    selectedStudent,
    selectedFamily,
    paintRevision,
    onDraftPreviewChange,
  ]);

  // Live advocate availability check (reuses existing trpc.appointments.checkAvailability)
  const availabilityRange = useMemo(() => {
    const start = new Date(`${dateStr}T${startTime}:00`);
    if (isNaN(start.getTime())) return null;
    return {
      startTime: start,
      endTime: new Date(start.getTime() + durationMinutes * 60000),
    };
  }, [dateStr, startTime, durationMinutes]);

  const { data: availabilityData } = trpc.appointments.checkAvailability.useQuery(
    availabilityRange || {
      startTime: new Date(),
      endTime: new Date(Date.now() + 3600000),
    },
    { enabled: isOpen && Boolean(availabilityRange), refetchOnWindowFocus: false }
  );

  const selectedAdvocateConflict = useMemo(() => {
    const found = availabilityData?.advocates?.find(
      (a: { name: string; isAvailable: boolean; conflicts: string[] }) => a.name === advocateName
    );
    return found && !found.isAvailable ? found : null;
  }, [availabilityData, advocateName]);

  // Do Not Serve evaluation
  const activeContactId = useMemo(() => {
    const id = Number(studentId || familyId);
    return Number.isFinite(id) && id > 0 ? id : null;
  }, [studentId, familyId]);

  useEffect(() => {
    setDnsForceOpenKey(0);
    setDnsOverrideReason("");
  }, [activeContactId]);

  const { data: dnsEval } = trpc.doNotServe.evaluateCandidate.useQuery(
    {
      contactId: activeContactId || undefined,
      channel: "schedule_dispatch",
      targetEntityType: "contact",
      targetEntityId: String(activeContactId || "ticket"),
    },
    { enabled: isOpen && Boolean(activeContactId) }
  );

  // Intelligent anchor positioning beside `[data-cal-date="YYYY-MM-DD"]`
  const recomputePosition = useCallback(() => {
    if (!isOpen || typeof window === "undefined") return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const ticketWidth = Math.min(436, vw - 24);
    const measuredH = ticketRef.current?.offsetHeight || 520;
    const ticketHeight = Math.min(measuredH, vh - 120);

    const cellEl = document.querySelector<HTMLElement>(`[data-cal-date="${dateStr}"]`);
    const cellRect = cellEl?.getBoundingClientRect();

    // Detect sidebar width on the left so we never collide with CRM navigation
    const sidebarEl = document.querySelector<HTMLElement>("aside, [data-sidebar='sidebar']");
    const sidebarRight = sidebarEl ? Math.min(sidebarEl.getBoundingClientRect().right, 300) : 12;
    const minLeft = Math.max(12, sidebarRight + 10);

    if (cellRect && cellRect.width > 0 && cellRect.height > 0) {
      const gap = 16;
      const rightCandidate = cellRect.right + gap;
      const leftCandidate = cellRect.left - gap - ticketWidth;

      let side: "right" | "left" = "right";
      let left = rightCandidate;

      if (rightCandidate + ticketWidth <= vw - 18) {
        side = "right";
        left = rightCandidate;
      } else if (leftCandidate >= minLeft) {
        side = "left";
        left = leftCandidate;
      } else {
        // Narrow viewport fallback: pick side with more available space
        const spaceRight = vw - cellRect.right;
        const spaceLeft = cellRect.left - minLeft;
        side = spaceRight >= spaceLeft ? "right" : "left";
        left = Math.max(minLeft, Math.min(vw - ticketWidth - 16, side === "right" ? rightCandidate : leftCandidate));
      }

      // Reserve bottom clearance for Crofty the Compass dock (bottom-right ~98px)
      const overlapsCroftyColumn = left + ticketWidth > vw - 118;
      const bottomSafeMargin = overlapsCroftyColumn ? 108 : 22;
      const topSafeMargin = 82;

      const cellCenterY = cellRect.top + cellRect.height * 0.56;
      const idealTop = cellCenterY - Math.min(180, ticketHeight * 0.36);
      const maxTop = Math.max(topSafeMargin, vh - ticketHeight - bottomSafeMargin);
      const clampedTop = Math.max(topSafeMargin, Math.min(maxTop, idealTop));

      const rawPointerTop = cellCenterY - clampedTop - 8;
      const pointerTop = Math.max(46, Math.min(ticketHeight - 54, rawPointerTop));

      setTicketPos({ top: Math.round(clampedTop), left: Math.round(left), side, pointerTop: Math.round(pointerTop) });
    } else {
      const left = Math.max(minLeft, vw - ticketWidth - 36);
      const top = Math.max(96, Math.min(vh - ticketHeight - 108, 160));
      setTicketPos({ top: Math.round(top), left: Math.round(left), side: "right", pointerTop: 120 });
    }
  }, [isOpen, dateStr, notesOpen, guideOpen, mode, validationError]);

  useLayoutEffect(() => {
    recomputePosition();
  }, [recomputePosition]);

  useEffect(() => {
    if (!isOpen) return;
    const onResizeOrScroll = () => recomputePosition();
    window.addEventListener("resize", onResizeOrScroll);
    window.addEventListener("scroll", onResizeOrScroll, true);
    const t = setTimeout(recomputePosition, 60);
    return () => {
      clearTimeout(t);
      window.removeEventListener("resize", onResizeOrScroll);
      window.removeEventListener("scroll", onResizeOrScroll, true);
    };
  }, [isOpen, recomputePosition]);

  // Escape closes ticket cleanly
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") onRequestCancel();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onRequestCancel]);

  // Mutations — reuse exact CRM endpoints!
  const createAppointmentMutation = trpc.appointments.create.useMutation({
    onSuccess: (created: { id?: number } | undefined, vars) => {
      utils.appointments.invalidate();
      utils.proposedMeetings.invalidate();
      toast.success(`${vars.meetingType || "Meeting"} scheduled!`);
      onConfirmedSuccess({
        appointmentId: created?.id,
        dateStr,
        title: vars.title,
        mode,
      });
    },
    onError: (err) => {
      if (isDoNotServeReviewError(err)) {
        setDnsForceOpenKey((k) => k + 1);
        setValidationError("Review the Do Not Serve restriction before scheduling.");
        return;
      }
      setValidationError(err.message || "Could not schedule appointment. Your details were kept.");
      toast.error(err.message);
    },
  });

  const createProposedMeetingMutation = trpc.proposedMeetings.create.useMutation({
    onSuccess: () => {
      utils.proposedMeetings.invalidate();
      utils.appointments.invalidate();
      toast.success("Tentative holds placed on the calendar.");
      onConfirmedSuccess({
        dateStr: holdSlots[0]?.date || dateStr,
        title: meetingType,
        mode: "HOLDS",
      });
    },
    onError: (err) => {
      setValidationError(err.message || "Could not place tentative holds.");
      toast.error(err.message);
    },
  });

  const createOperationalBlockMutation = trpc.operationalBlocks.create.useMutation({
    onSuccess: () => {
      utils.operationalBlocks.list.invalidate();
      utils.appointments.invalidate();
      toast.success(mode === "INTERNAL" ? "Internal team event scheduled!" : "Calendar block saved!");
      onConfirmedSuccess({
        dateStr,
        title: mode === "INTERNAL" ? internalTitle || meetingType : blockTitle || meetingType,
        mode,
      });
    },
    onError: (err) => {
      setValidationError(err.message || "Could not save calendar block.");
      toast.error(err.message);
    },
  });

  const isSubmitting =
    createAppointmentMutation.isPending ||
    createProposedMeetingMutation.isPending ||
    createOperationalBlockMutation.isPending;

  const handleModeSwitch = (nextMode: ScheduleMode) => {
    setMode(nextMode);
    setMeetingType(DEFAULT_TYPE_BY_MODE[nextMode]);
    setValidationError(null);
    if (nextMode === "BLUEPRINT") setDurationMinutes(90);
    else if (nextMode === "CLIENT_SESSIONS") setDurationMinutes(60);
    else if (nextMode === "MEETINGS") setDurationMinutes(60);
  };

  const handleMeetingTypeChange = (nextType: string) => {
    setMeetingType(nextType);
    const opt = getMeetingOptionByName(nextType);
    if (opt && "defaultDurationMinutes" in opt && opt.defaultDurationMinutes) {
      setDurationMinutes(opt.defaultDurationMinutes);
    }
    if (mode === "BLOCKS") {
      const isOfficeClosed = nextType.startsWith("OFFICE_CLOSED::");
      setBlockScope(isOfficeClosed ? "ENTIRE_COMPANY" : "INDIVIDUAL_ADVOCATE");
      if (isOfficeClosed) setBlockAllDay(true);
    }
  };

  const handleFamilySelect = (nextFamilyId: string) => {
    setFamilyId(nextFamilyId);
    setValidationError(null);
    const parent = parentsList.find((p) => String(p.id) === nextFamilyId);
    if (parent?.confirmedTimeZone || parent?.timezone) {
      setClientTimeZone(parent.confirmedTimeZone || parent.timezone || "America/New_York");
    }
    if (nextFamilyId) {
      const pid = Number(nextFamilyId);
      const linkedStudents = studentsList.filter((s) => Number(s.parentContactId) === pid);
      if (linkedStudents.length === 1) {
        setStudentId(String(linkedStudents[0].id));
      }
    }
  };

  const handleStudentSelect = (nextStudentId: string) => {
    setStudentId(nextStudentId);
    setValidationError(null);
    const student = studentsList.find((s) => String(s.id) === nextStudentId);
    if (student?.parentContactId) {
      setFamilyId(String(student.parentContactId));
    }
    if (student?.confirmedTimeZone || student?.timezone) {
      setClientTimeZone(student.confirmedTimeZone || student.timezone || "America/New_York");
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    const start = new Date(`${dateStr}T${startTime}:00`);
    if (isNaN(start.getTime())) {
      setValidationError("Please choose a valid meeting date and time.");
      return;
    }
    const end = new Date(start.getTime() + durationMinutes * 60000);
    const studentFullName = selectedStudent
      ? `${selectedStudent.firstName || ""} ${selectedStudent.lastName || ""}`.trim()
      : "";
    const parentFullName = selectedFamily
      ? `${selectedFamily.firstName || ""} ${selectedFamily.lastName || ""}`.trim()
      : "";

    if (mode === "MEETINGS" || mode === "CLIENT_SESSIONS") {
      if (!studentId && !familyId) {
        setValidationError("Please select a family or student before scheduling.");
        return;
      }
      const subjectName = studentFullName || parentFullName || "Client";
      const serialized = serializeAppointmentDescription(clientDirections, internalNotes);
      createAppointmentMutation.mutate({
        clientId: selectedStudent?.id || selectedFamily?.id || 0,
        title: `${subjectName} — ${meetingType}`,
        description: serialized || undefined,
        videoLink: videoLink.trim() || undefined,
        startTime: start,
        endTime: end,
        meetingType,
        parentName: parentFullName || undefined,
        parentPhone: selectedFamily?.phone || undefined,
        studentName: studentFullName || undefined,
        clientTimeZone,
        assignedAdvocateName: advocateName,
        doNotServeOverrideReason: dnsOverrideReason || undefined,
      });
      return;
    }

    if (mode === "HOLDS") {
      if (!studentId && !familyId) {
        setValidationError("Please select a family or student for these tentative holds.");
        return;
      }
      if (holdSlots.length === 0) {
        setValidationError("Add at least one candidate date option.");
        return;
      }
      const formattedSlots = holdSlots.map((s, idx) => {
        const sStart = new Date(`${s.date}T${s.startTime}:00`);
        const sEnd = new Date(sStart.getTime() + s.durationMinutes * 60000);
        return {
          startTime: sStart,
          endTime: sEnd,
          durationMinutes: s.durationMinutes,
          notes: `Option ${idx + 1}`,
        };
      });
      createProposedMeetingMutation.mutate({
        clientId: selectedStudent?.id || selectedFamily?.id,
        parentContactId: selectedFamily?.id,
        studentName: studentFullName || parentFullName || "Student",
        parentName: parentFullName || undefined,
        parentEmail: selectedFamily?.email || undefined,
        parentPhone: selectedFamily?.phone || undefined,
        meetingType,
        assignedAdvocateName: advocateName,
        waitingOn,
        finalDateProcess: "WAYPOINT_CONFIRMS",
        candidateSlots: formattedSlots,
        notes: internalNotes.trim() || clientDirections.trim() || undefined,
      });
      return;
    }

    if (mode === "BLOCKS") {
      const [catKey, subReason] = meetingType.includes("::")
        ? meetingType.split("::")
        : ["PERSONAL_BLACKOUT", meetingType];
      const isClosure = catKey === "OFFICE_CLOSED" || blockScope === "ENTIRE_COMPANY";
      const bStart = blockAllDay ? new Date(`${dateStr}T00:00:00`) : start;
      const bEnd = blockAllDay
        ? new Date(`${blockEndDate || dateStr}T23:59:59`)
        : new Date(`${blockEndDate || dateStr}T${startTime}:00`);
      const finalEnd =
        !blockAllDay && bEnd.getTime() <= bStart.getTime()
          ? new Date(bStart.getTime() + durationMinutes * 60000)
          : bEnd;
      const staffLabel = isClosure ? "Entire Company" : advocateName;

      createOperationalBlockMutation.mutate({
        title: blockTitle.trim() || `${subReason} — ${staffLabel}`,
        blockType: subReason || "Unavailable",
        categoryFamily: "OPERATIONAL_BLOCK",
        schedulingEffect: "HARD_BLOCK",
        scope: isClosure ? "ENTIRE_COMPANY" : "ONE_EMPLOYEE",
        targetStaffNames: staffLabel,
        startTime: bStart,
        endTime: finalEnd,
        isAllDay: blockAllDay,
        allDayDate: dateStr,
        allDayEndDate: blockEndDate || dateStr,
        recurrenceRule: catKey === "RECURRING_BLOCK" ? "WEEKLY" : "NONE",
        reason: internalNotes.trim() || undefined,
      });
      return;
    }

    if (mode === "INTERNAL") {
      createOperationalBlockMutation.mutate({
        title: internalTitle.trim() || meetingType,
        blockType: meetingType,
        categoryFamily: "INFORMATIONAL_EVENT",
        schedulingEffect: "HARD_BLOCK",
        scope: "SELECTED_EMPLOYEES",
        targetStaffNames: advocateName,
        startTime: start,
        endTime: end,
        isAllDay: false,
        location: videoLink.trim() || undefined,
        notes: internalNotes.trim() || undefined,
      });
      return;
    }

    // BLUEPRINT
    if (!studentId && !familyId) {
      setValidationError("Please select a student or family for Blueprint scheduling.");
      return;
    }
    const activeMilestonesText = blueprintMilestones
      .filter((m) => m.checked)
      .map((m) => `• [${m.label}] ${m.title}: ${m.description}`)
      .join("\n");
    const serialized = serializeAppointmentDescription(
      clientDirections,
      `BLUEPRINT TIMELINE:\n${activeMilestonesText}${internalNotes.trim() ? `\n\n${internalNotes.trim()}` : ""}`
    );
    createAppointmentMutation.mutate({
      clientId: selectedStudent?.id || selectedFamily?.id || 0,
      title: `${studentFullName || parentFullName || "Student"} — ${meetingType} (Blueprint)`,
      description: serialized || undefined,
      videoLink: videoLink.trim() || undefined,
      startTime: start,
      endTime: end,
      meetingType,
      parentName: parentFullName || undefined,
      parentPhone: selectedFamily?.phone || undefined,
      studentName: studentFullName || undefined,
      clientTimeZone,
      assignedAdvocateName: advocateName,
      doNotServeOverrideReason: dnsOverrideReason || undefined,
    });
  };

  if (!isOpen) return null;

  const activeModeMeta = MODE_LABELS.find((m) => m.value === mode) || MODE_LABELS[0];
  const zoneCode = getZoneShortCode(clientTimeZone);
  const showFamilyStudentRow =
    mode === "MEETINGS" || mode === "CLIENT_SESSIONS" || mode === "HOLDS" || mode === "BLUEPRINT";

  const ticketNode = (
    <div
      ref={ticketRef}
      role="dialog"
      aria-label="Schedule Appointment Ticket"
      data-testid="floating-scheduling-ticket"
      style={{
        top: `${ticketPos.top}px`,
        left: `${ticketPos.left}px`,
        width: "min(436px, calc(100vw - 24px))",
        maxHeight: "calc(100vh - 110px)",
      }}
      className="wp-sched-ticket-shell flex flex-col"
    >
      {/* Inner hairline brass frame */}
      <div aria-hidden="true" className="wp-sched-ticket-inner-rim" />

      {/* Realistic 4K transparent brushed-brass bulldog clip perched on upper-left rim */}
      <img
        src="/assets/calendar/ticket-brass-clip.png"
        alt=""
        aria-hidden="true"
        className="wp-sched-ticket-clip"
      />

      {/* Machined brass pointer connecting ticket directly to active calendar date cell */}
      <div
        aria-hidden="true"
        style={{ top: `${ticketPos.pointerTop}px` }}
        className={`wp-sched-ticket-pointer ${
          ticketPos.side === "right"
            ? "wp-sched-ticket-pointer-left"
            : "wp-sched-ticket-pointer-right"
        }`}
      >
        <span className="wp-sched-ticket-pointer-stud" />
        <span className="wp-sched-ticket-pointer-stem" />
      </div>

      {/* Compact Ticket Header */}
      <div className="relative z-[2] flex items-center justify-between px-4 pt-3.5 pb-2.5 border-b border-[#C5A059]/30">
        <div className="flex items-center gap-2.5 pl-1">
          <CalendarIcon className="w-4 h-4 text-[#E6C57A]" />
          <h2 className="wp-sched-ticket-title text-[20px] font-semibold leading-none">
            Schedule
          </h2>
        </div>
        <button
          type="button"
          onClick={onRequestCancel}
          aria-label="Close scheduling ticket"
          data-testid="ticket-close-btn"
          className="w-7 h-7 rounded-md border border-[#C5A059]/40 bg-[#08172D] hover:bg-[#102646] text-[#E6D6B8] hover:text-white inline-flex items-center justify-center cursor-pointer transition-colors"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Scrollable Ticket Body */}
      <form onSubmit={handleSubmit} className="relative z-[2] flex flex-col min-h-0 flex-1">
        <div className="overflow-y-auto px-4 py-3 space-y-2.5 wp-ticket-scroll">
          {/* Category Mode Bar (All 6 ScheduleModes) */}
          <div className="relative">
            <Users className="w-3.5 h-3.5 text-[#DFBE77] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              aria-label="Scheduling category"
              data-testid="ticket-mode-select"
              value={mode}
              onChange={(e) => handleModeSwitch(e.target.value as ScheduleMode)}
              className="wp-sched-ticket-input !pl-8 !pr-7 appearance-none cursor-pointer font-medium"
            >
              {MODE_LABELS.map((item) => (
                <option key={item.value} value={item.value} className="bg-[#071529] text-[#FAF3E3]">
                  {item.label}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-[#C5A059] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          {/* Meeting / Event / Block Type (Compact Searchable Grouped Selector) */}
          <div>
            <label className="wp-sched-ticket-label" htmlFor="ticket-meeting-type-select">
              {mode === "BLOCKS"
                ? "Block reason"
                : mode === "INTERNAL"
                  ? "Event type"
                  : mode === "CLIENT_SESSIONS"
                    ? "Session type"
                    : "Meeting type"}
            </label>
            <SearchableMeetingTypeSelect
              mode={mode}
              value={meetingType}
              onChange={handleMeetingTypeChange}
            />
          </div>

          {/* Internal Event Custom Title */}
          {mode === "INTERNAL" && (
            <div>
              <label className="wp-sched-ticket-label" htmlFor="ticket-internal-title">
                Event title
              </label>
              <input
                id="ticket-internal-title"
                type="text"
                value={internalTitle}
                onChange={(e) => setInternalTitle(e.target.value)}
                placeholder="e.g., Weekly Advocacy Sync"
                className="wp-sched-ticket-input"
              />
            </div>
          )}

          {/* Family & Student Side-by-Side Row (matching Image 3) */}
          {showFamilyStudentRow && (
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="wp-sched-ticket-label" htmlFor="ticket-family-select">
                  Family
                </label>
                <div className="relative">
                  <Users className="w-3.5 h-3.5 text-[#DFBE77] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <select
                    id="ticket-family-select"
                    data-testid="ticket-family-select"
                    value={familyId}
                    onChange={(e) => handleFamilySelect(e.target.value)}
                    className="wp-sched-ticket-input !pl-8 !pr-6 appearance-none cursor-pointer truncate"
                  >
                    <option value="" className="bg-[#071529]">
                      Select family...
                    </option>
                    {parentsList.map((p) => (
                      <option key={p.id} value={String(p.id)} className="bg-[#071529]">
                        {`${p.firstName || ""} ${p.lastName || ""}`.trim()}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3 h-3 text-[#C5A059] absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              <div>
                <label className="wp-sched-ticket-label" htmlFor="ticket-student-select">
                  Student
                </label>
                <div className="relative">
                  <GraduationCap className="w-3.5 h-3.5 text-[#DFBE77] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <select
                    id="ticket-student-select"
                    data-testid="ticket-student-select"
                    value={studentId}
                    onChange={(e) => handleStudentSelect(e.target.value)}
                    className="wp-sched-ticket-input !pl-8 !pr-6 appearance-none cursor-pointer truncate"
                  >
                    <option value="" className="bg-[#071529]">
                      Select student...
                    </option>
                    {filteredStudents.map((s) => (
                      <option key={s.id} value={String(s.id)} className="bg-[#071529]">
                        {`${s.firstName || ""} ${s.lastName || ""}`.trim()}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3 h-3 text-[#C5A059] absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>
            </div>
          )}

          {/* Do Not Serve Guard */}
          {activeContactId && (
            <DoNotServeChannelGuard
              evaluation={dnsEval}
              channel="schedule_dispatch"
              targetEntityType="contact"
              targetEntityId={String(activeContactId)}
              requireServiceOverride={true}
              forceOpenKey={dnsForceOpenKey}
              onAuthorizedOverride={(reason) => {
                setDnsOverrideReason(reason);
                setValidationError(null);
                toast.success("Authorized override saved. Click Schedule to confirm.");
              }}
            />
          )}

          {/* Advocate Selector */}
          {!(mode === "BLOCKS" && blockScope === "ENTIRE_COMPANY") && (
            <div>
              <label className="wp-sched-ticket-label" htmlFor="ticket-advocate-select">
                Advocate
              </label>
              <div className="relative">
                <User className="w-3.5 h-3.5 text-[#DFBE77] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  id="ticket-advocate-select"
                  data-testid="ticket-advocate-select"
                  value={advocateName}
                  onChange={(e) => setAdvocateName(e.target.value)}
                  className="wp-sched-ticket-input !pl-8 !pr-7 appearance-none cursor-pointer"
                >
                  {advocateList.map((staff) => (
                    <option key={staff.id} value={staff.name} className="bg-[#071529]">
                      {staff.name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-[#C5A059] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>
          )}

          {/* Live Advocate Availability Conflict Warning */}
          {selectedAdvocateConflict && (
            <div
              data-testid="ticket-conflict-warning"
              className="rounded-md border border-amber-500/60 bg-amber-950/55 px-2.5 py-2 text-[11px] text-amber-100 flex items-start gap-2"
            >
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold text-amber-200">Schedule overlap: </span>
                <span>{selectedAdvocateConflict.conflicts.join(", ")}</span>
              </div>
            </div>
          )}

          {/* Date / Time / Duration Single Compact Row (matching Image 3) */}
          {mode !== "HOLDS" && (
            <div className="grid grid-cols-[1.2fr_1.15fr_0.75fr] gap-2">
              <div>
                <label className="wp-sched-ticket-label" htmlFor="ticket-date-input">
                  Date
                </label>
                <input
                  id="ticket-date-input"
                  data-testid="ticket-date-input"
                  type="date"
                  value={dateStr}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setDateStr(nextVal);
                    setPaintRevision((r) => r + 1);
                    const parsed = new Date(`${nextVal}T12:00:00`);
                    if (!isNaN(parsed.getTime())) onDateEditedInTicket?.(parsed);
                  }}
                  className="wp-sched-ticket-input !px-2 !text-[12px]"
                />
              </div>

              <div>
                <label className="wp-sched-ticket-label" htmlFor="ticket-time-select">
                  Time
                </label>
                <div className="relative">
                  <Clock className="w-3 h-3 text-[#DFBE77] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <select
                    id="ticket-time-select"
                    data-testid="ticket-time-select"
                    value={startTime}
                    disabled={mode === "BLOCKS" && blockAllDay}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="wp-sched-ticket-input !pl-6 !pr-5 !text-[11.5px] appearance-none cursor-pointer disabled:opacity-45"
                  >
                    {TIME_SLOTS_30M.map((slot) => (
                      <option key={slot.value} value={slot.value} className="bg-[#071529]">
                        {slot.label} {zoneCode}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3 h-3 text-[#C5A059] absolute right-1.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              <div>
                <label className="wp-sched-ticket-label" htmlFor="ticket-duration-select">
                  Duration
                </label>
                <div className="relative">
                  <Hourglass className="w-3 h-3 text-[#DFBE77] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <select
                    id="ticket-duration-select"
                    data-testid="ticket-duration-select"
                    value={durationMinutes}
                    disabled={mode === "BLOCKS" && blockAllDay}
                    onChange={(e) => setDurationMinutes(Number(e.target.value))}
                    className="wp-sched-ticket-input !pl-6 !pr-4 !text-[11.5px] appearance-none cursor-pointer disabled:opacity-45"
                  >
                    <option value={30} className="bg-[#071529]">30m</option>
                    <option value={45} className="bg-[#071529]">45m</option>
                    <option value={60} className="bg-[#071529]">1 hr</option>
                    <option value={90} className="bg-[#071529]">90m</option>
                    <option value={120} className="bg-[#071529]">2 hr</option>
                  </select>
                  <ChevronDown className="w-3 h-3 text-[#C5A059] absolute right-1.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>
            </div>
          )}

          {/* Mode-Specific Compact Extensions */}
          {mode === "HOLDS" && (
            <TicketHoldSlotsSection
              slots={holdSlots}
              onChangeSlots={setHoldSlots}
              waitingOn={waitingOn}
              onChangeWaitingOn={setWaitingOn}
            />
          )}

          {mode === "BLOCKS" && (
            <TicketBlockExtras
              blockTitle={blockTitle}
              onChangeBlockTitle={setBlockTitle}
              scope={blockScope}
              onChangeScope={setBlockScope}
              isAllDay={blockAllDay}
              onChangeAllDay={setBlockAllDay}
              endDate={blockEndDate}
              onChangeEndDate={setBlockEndDate}
            />
          )}

          {mode === "BLUEPRINT" && (
            <TicketBlueprintExtras
              baseDate={dateStr}
              milestones={blueprintMilestones}
              onToggleMilestone={(idx) =>
                setBlueprintMilestones((prev) =>
                  prev.map((m, i) => (i === idx ? { ...m, checked: !m.checked } : m))
                )
              }
            />
          )}

          {/* Expandable Meeting Notes (Client-Facing Link/Message + Private Internal Notes separated cleanly) */}
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => setNotesOpen((prev) => !prev)}
              aria-expanded={notesOpen}
              data-testid="ticket-notes-toggle"
              className="wp-sched-ticket-accordion"
            >
              <span className="flex items-center gap-2 min-w-0">
                <FileText className="w-3.5 h-3.5 shrink-0 text-[#DFBE77]" />
                <span className="truncate">Meeting notes</span>
                {(videoLink.trim() || clientDirections.trim() || internalNotes.trim()) && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[#DFBE77]" />
                )}
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 shrink-0 text-[#C5A059] transition-transform duration-150 ${
                  notesOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {notesOpen && (
              <div className="rounded-lg border border-[#C5A059]/35 bg-[#051021]/90 p-2.5 space-y-2">
                <div>
                  <label className="wp-sched-ticket-label flex items-center gap-1" htmlFor="ticket-video-link">
                    <Video className="w-3 h-3 text-[#DFBE77]" /> Virtual meeting link (optional)
                  </label>
                  <input
                    id="ticket-video-link"
                    type="text"
                    value={videoLink}
                    onChange={(e) => setVideoLink(e.target.value)}
                    placeholder="https://zoom.us/j/... or Microsoft Teams link"
                    className="wp-sched-ticket-input !h-8 !text-xs"
                  />
                </div>
                {showFamilyStudentRow && (
                  <div>
                    <label className="wp-sched-ticket-label" htmlFor="ticket-client-tz">
                      Client time zone ({getFriendlyTimeZoneName(clientTimeZone)})
                    </label>
                    <select
                      id="ticket-client-tz"
                      value={clientTimeZone}
                      onChange={(e) => setClientTimeZone(e.target.value)}
                      className="wp-sched-ticket-input !h-8 !text-xs"
                    >
                      {SIX_CORE_ZONES.map((z) => (
                        <option key={z.id} value={z.id} className="bg-[#071529]">
                          {z.name} ({z.code})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                {showFamilyStudentRow && (
                  <div>
                    <label className="wp-sched-ticket-label" htmlFor="ticket-client-directions">
                      Parent-visible directions (shown in Client Portal)
                    </label>
                    <textarea
                      id="ticket-client-directions"
                      rows={2}
                      value={clientDirections}
                      onChange={(e) => setClientDirections(e.target.value)}
                      placeholder="Optional instructions visible to the family..."
                      className="w-full rounded-md bg-[#061122] border border-[#C5A059]/35 p-2 text-xs text-[#FAF3E3] placeholder:text-[#A69371]/55 focus:outline-none focus:border-[#DFBE77]"
                    />
                  </div>
                )}
                <div>
                  <label className="wp-sched-ticket-label flex items-center gap-1" htmlFor="ticket-internal-notes">
                    <Lock className="w-3 h-3 text-[#DFBE77]" /> Private advocate notes (internal only)
                  </label>
                  <textarea
                    id="ticket-internal-notes"
                    rows={2}
                    value={internalNotes}
                    onChange={(e) => setInternalNotes(e.target.value)}
                    placeholder="Strategy notes kept strictly private from parents..."
                    className="w-full rounded-md bg-[#061122] border border-[#C5A059]/35 p-2 text-xs text-[#FAF3E3] placeholder:text-[#A69371]/55 focus:outline-none focus:border-[#DFBE77]"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Expandable Meeting Guide & Checklist (Warm-Ivory Reference Sheet) */}
          <MeetingGuideSheet
            mode={mode}
            selectedType={meetingType}
            isOpen={guideOpen}
            onToggle={() => setGuideOpen((prev) => !prev)}
            checkedItems={checklistState}
            onToggleCheck={(key) =>
              setChecklistState((prev) => ({ ...prev, [key]: !prev[key] }))
            }
          />

          {/* Inline Validation / Server Error Banner (Preserves All Entered Fields) */}
          {validationError && (
            <div
              role="alert"
              data-testid="ticket-validation-error"
              className="rounded-md border border-rose-500/70 bg-rose-950/65 px-2.5 py-2 text-[11.5px] text-rose-100 flex items-start gap-2"
            >
              <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
              <span>{validationError}</span>
            </div>
          )}
        </div>

        {/* Sticky Ticket Footer Actions (Cancel + Brushed-Gold Primary CTA) */}
        <div className="shrink-0 flex items-center justify-between gap-2.5 px-4 py-3 border-t border-[#C5A059]/30 bg-[#051022]/90 rounded-b-[12px]">
          <button
            type="button"
            onClick={onRequestCancel}
            data-testid="ticket-cancel-btn"
            className="wp-sched-btn-cancel"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            data-testid="ticket-submit-btn"
            className="wp-sched-btn-primary flex-1 inline-flex items-center justify-center gap-2"
          >
            <CalendarIcon className="w-3.5 h-3.5 text-[#091527]" />
            <span>{isSubmitting ? "Scheduling..." : activeModeMeta.cta}</span>
          </button>
        </div>
      </form>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(ticketNode, document.body) : ticketNode;
};
