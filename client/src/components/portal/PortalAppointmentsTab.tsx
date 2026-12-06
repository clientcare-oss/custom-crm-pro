import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import CaseCompassCard, { type SectionKey } from "@/components/CaseCompassCard";
import {
  AppointmentRegisterCard,
  type ReservedSessionRecord,
} from "@/components/portal/AppointmentRegisterCard";
import { ParentOfferCard } from "@/components/portal/ParentOfferCard";
import PageIdBadge from "@/components/PageIdBadge";
import ScopedErrorBoundary from "@/components/ScopedErrorBoundary";
import {
  type ContinuousBookingSection,
  resolveBookingCompassScrollSection,
} from "@/components/portal/bookingCompassScrollSpy";

export interface BookingCompassScrollRequest {
  target: "book" | "compass";
  nonce: number;
  instant?: boolean;
}

interface PortalAppointmentsTabProps {
  displayName?: string;
  effectiveStudent?: any;
  caseId?: string;
  studentAppointments?: any[];
  allMyAppointments?: any[];
  studentTasks?: any[];
  phoneNumber?: string;
  scrollRequest?: BookingCompassScrollRequest | null;
  scrollContainerRef?: React.RefObject<HTMLDivElement | null>;
  activeContinuousSection?: ContinuousBookingSection;
  onSelectContinuousSection?: (section: ContinuousBookingSection) => void;
  onScrollSpySectionChange?: (section: ContinuousBookingSection) => void;
  onNavigateTab?: (tabId: string) => void;
  onOpenScheduler?: () => void;
  onUpdatePhone?: (newPhone: string) => void;
  refetchAppointments?: () => void | Promise<void>;
  isAdminView?: boolean;
  isLight?: boolean;
  showOfferCard?: boolean;
  adminCompassFooter?: React.ReactNode;
}

function getAppointmentSignature(a: any): string {
  const normTitle = String(a?.title || "session").trim().toLowerCase().replace(/\s+/g, " ");
  const startMs = a?.startTime ? new Date(a.startTime).getTime() : NaN;
  const startMinute = Number.isFinite(startMs)
    ? String(Math.floor(startMs / 60000))
    : String(a?.dateStr || "").trim().toLowerCase();
  return `${normTitle}|${startMinute}`;
}

export function PortalAppointmentsTab({
  displayName = "Waypoint Family",
  effectiveStudent,
  caseId,
  studentAppointments = [],
  allMyAppointments = [],
  studentTasks = [],
  scrollRequest = null,
  scrollContainerRef,
  activeContinuousSection = "appointments",
  onSelectContinuousSection,
  onScrollSpySectionChange,
  refetchAppointments,
  isAdminView = false,
  isLight = false,
  showOfferCard = true,
  adminCompassFooter = null,
}: PortalAppointmentsTabProps) {
  const registerTopRef = useRef<HTMLDivElement>(null);
  const compassSectionRef = useRef<HTMLDivElement>(null);
  const activeSectionRef = useRef<ContinuousBookingSection>(activeContinuousSection);
  const programmaticLockUntilRef = useRef<number>(0);
  const scrollSpyCallbackRef = useRef(onScrollSpySectionChange);
  const [compassTrigger, setCompassTrigger] = useState<{ section: SectionKey; nonce: number } | null>(null);
  const [registerPulse, setRegisterPulse] = useState(false);
  const [locallyReserved, setLocallyReserved] = useState<ReservedSessionRecord[]>([]);

  activeSectionRef.current = activeContinuousSection;
  scrollSpyCallbackRef.current = onScrollSpySectionChange;

  const selectedStudentId = effectiveStudent?.id ? Number(effectiveStudent.id) : null;
  const studentFirstName = effectiveStudent?.firstName || "";
  const studentFullName = effectiveStudent
    ? `${effectiveStudent.firstName || ""} ${effectiveStudent.lastName || ""}`.trim()
    : displayName;

  const scrollTargetIntoView = useCallback(
    (target: "book" | "compass", instant = false) => {
      const scroller = scrollContainerRef?.current;
      const targetEl = target === "book" ? registerTopRef.current : compassSectionRef.current;

      if (scroller && targetEl) {
        if (target === "book") {
          scroller.scrollTo({ top: 0, behavior: instant ? "auto" : "smooth" });
          return;
        }
        const scrollerRect = scroller.getBoundingClientRect();
        const targetRect = targetEl.getBoundingClientRect();
        // Position the Case Compass heading directly below the sticky student header
        const desiredTop = Math.max(0, scroller.scrollTop + (targetRect.top - scrollerRect.top) - 2);
        scroller.scrollTo({ top: desiredTop, behavior: instant ? "auto" : "smooth" });
        return;
      }

      targetEl?.scrollIntoView({ behavior: instant ? "auto" : "smooth", block: "start" });
    },
    [scrollContainerRef]
  );

  // React to sidebar clicks ("Book a Session" vs "Compass") and initial landing position
  useEffect(() => {
    if (!scrollRequest) return;
    const isInstant = Boolean(scrollRequest.instant);
    const nextSection: ContinuousBookingSection =
      scrollRequest.target === "compass" ? "compass" : "appointments";
    activeSectionRef.current = nextSection;
    // Guard passive scroll-spy while programmatic click/landing scroll settles
    programmaticLockUntilRef.current = performance.now() + (isInstant ? 320 : 880);

    if (scrollRequest.target === "compass") {
      setCompassTrigger((prev) => ({
        section: "nextMeeting",
        nonce: (prev?.nonce || 0) + 1,
      }));
    }

    const raf1 = window.requestAnimationFrame(() => {
      const raf2 = window.requestAnimationFrame(() => {
        scrollTargetIntoView(scrollRequest.target, isInstant);
      });
      return () => window.cancelAnimationFrame(raf2);
    });

    return () => window.cancelAnimationFrame(raf1);
  }, [scrollRequest?.nonce, scrollRequest?.target, scrollRequest?.instant, scrollTargetIntoView]);

  // Passive scroll-spy: gently glide sidebar slider between "Book a Session" and "Case Compass"
  // as the user scrolls down into Case Compass or scrolls back up into Book a Session
  useEffect(() => {
    const scroller = scrollContainerRef?.current;
    if (!scroller) return;

    let rafId: number | null = null;

    const evaluateScrollPosition = () => {
      rafId = null;
      if (performance.now() < programmaticLockUntilRef.current) return;
      const compassEl = compassSectionRef.current;
      if (!compassEl) return;

      const scrollerRect = scroller.getBoundingClientRect();
      const compassRect = compassEl.getBoundingClientRect();
      const compassTopOffset = compassRect.top - scrollerRect.top;

      const nextSection = resolveBookingCompassScrollSection({
        currentSection: activeSectionRef.current,
        compassTopOffset,
        viewportHeight: scroller.clientHeight,
        scrollTop: scroller.scrollTop,
        scrollHeight: scroller.scrollHeight,
      });

      if (nextSection !== activeSectionRef.current) {
        activeSectionRef.current = nextSection;
        scrollSpyCallbackRef.current?.(nextSection);
      }
    };

    const handleScroll = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(evaluateScrollPosition);
    };

    // Release programmatic lock early if the user explicitly takes over scrolling via wheel or touch
    const handleManualInterrupt = () => {
      if (programmaticLockUntilRef.current > performance.now() + 120) {
        programmaticLockUntilRef.current = performance.now() + 60;
      }
    };

    const handleScrollEnd = () => {
      programmaticLockUntilRef.current = 0;
      evaluateScrollPosition();
    };

    scroller.addEventListener("scroll", handleScroll, { passive: true });
    scroller.addEventListener("wheel", handleManualInterrupt, { passive: true });
    scroller.addEventListener("touchmove", handleManualInterrupt, { passive: true });
    scroller.addEventListener("scrollend", handleScrollEnd, { passive: true });

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      scroller.removeEventListener("scroll", handleScroll);
      scroller.removeEventListener("wheel", handleManualInterrupt);
      scroller.removeEventListener("touchmove", handleManualInterrupt);
      scroller.removeEventListener("scrollend", handleScrollEnd);
    };
  }, [scrollContainerRef]);

  const fallbackPreviewSessions = useMemo(() => {
    const todayEarly = new Date();
    const todayLater = new Date();
    if (todayEarly.getHours() < 22) {
      todayEarly.setHours(todayEarly.getHours() + 1, 0, 0, 0);
      todayLater.setHours(todayEarly.getHours() + 1, 30, 0, 0);
    } else {
      todayEarly.setHours(22, 30, 0, 0);
      todayLater.setHours(23, 30, 0, 0);
    }

    const plus4Days = new Date();
    plus4Days.setDate(plus4Days.getDate() + 4);
    plus4Days.setHours(9, 0, 0, 0);

    const plus7Days = new Date();
    plus7Days.setDate(plus7Days.getDate() + 7);
    plus7Days.setHours(9, 0, 0, 0);

    return [
      {
        id: "preview-discovery",
        title: "Free Discovery Call",
        meetingType: "discovery",
        startTime: todayEarly.toISOString(),
        location: `Phone Call · ${studentFullName}`,
        status: "Confirmed",
        videoLink: null,
      },
      {
        id: "preview-blueprint",
        title: "Blueprint Session",
        meetingType: "blueprint",
        startTime: todayLater.toISOString(),
        location: studentFullName,
        status: "Confirmed",
        videoLink: "https://meet.google.com/waypoint-blueprint",
      },
      {
        id: "preview-advocate",
        title: "1:1 Advocate Session",
        meetingType: "advocate_session",
        startTime: plus4Days.toISOString(),
        location: studentFullName,
        status: "Confirmed",
        videoLink: "https://meet.google.com/waypoint-advocate",
      },
      {
        id: "preview-iep",
        title: "Annual IEP Meeting",
        meetingType: "iep",
        startTime: plus7Days.toISOString(),
        location: effectiveStudent?.schoolName || "Lincoln Elementary",
        status: "Scheduled",
        videoLink: null,
      },
    ];
  }, [studentFullName, effectiveStudent?.schoolName]);

  // Gather selected student's real DB appointments (merged & deduplicated strictly for effectiveStudent)
  const persistedStudentAppointments = useMemo(() => {
    const merged = [...(studentAppointments || []), ...(allMyAppointments || [])];
    const byId = new Map<string, any>();

    for (const appt of merged) {
      if (!appt) continue;
      if (String(appt.status || "").toLowerCase() === "cancelled") continue;
      if (selectedStudentId !== null && Number(appt.clientId) !== selectedStudentId) continue;
      const key = appt.id !== undefined && appt.id !== null ? String(appt.id) : getAppointmentSignature(appt);
      if (!byId.has(key)) {
        byId.set(key, appt);
      }
    }

    return Array.from(byId.values());
  }, [studentAppointments, allMyAppointments, selectedStudentId]);

  // Reconcile optimistic reservations once the persisted DB record arrives so every booking appears once
  useEffect(() => {
    if (persistedStudentAppointments.length === 0 || locallyReserved.length === 0) return;
    const dbIds = new Set(persistedStudentAppointments.map((a) => String(a.id)));
    const dbSigs = new Set(persistedStudentAppointments.map((a) => getAppointmentSignature(a)));
    setLocallyReserved((prev) => {
      const next = prev.filter((item) => {
        if (selectedStudentId !== null && item.clientId !== selectedStudentId) return true;
        return !dbIds.has(String(item.id)) && !dbSigs.has(getAppointmentSignature(item));
      });
      return next.length === prev.length ? prev : next;
    });
  }, [persistedStudentAppointments, locallyReserved.length, selectedStudentId]);

  const upcomingAppointments = useMemo(() => {
    const studentOptimistic = locallyReserved.filter((r) =>
      selectedStudentId === null ? true : r.clientId === selectedStudentId
    );

    const dbBase =
      persistedStudentAppointments.length > 0
        ? persistedStudentAppointments
        : studentOptimistic.length > 0
          ? []
          : fallbackPreviewSessions;

    // Prefer persisted DB records over optimistic local entries; deduplicate by ID & semantic signature
    const seenIds = new Set<string>();
    const seenSigs = new Set<string>();
    const combined: any[] = [];

    for (const item of [...dbBase, ...studentOptimistic]) {
      const idKey = item?.id !== undefined && item?.id !== null ? String(item.id) : "";
      const sigKey = getAppointmentSignature(item);
      if ((idKey && seenIds.has(idKey)) || seenSigs.has(sigKey)) continue;
      if (idKey) seenIds.add(idKey);
      seenSigs.add(sigKey);
      combined.push(item);
    }

    return combined;
  }, [persistedStudentAppointments, locallyReserved, selectedStudentId, fallbackPreviewSessions]);

  const pendingTask = studentTasks.find((t: any) => t.status !== "Done");

  const handleSeeScheduledAppointments = () => {
    if (onSelectContinuousSection) {
      onSelectContinuousSection("compass");
      return;
    }
    setCompassTrigger((prev) => ({
      section: "nextMeeting",
      nonce: (prev?.nonce || 0) + 1,
    }));
    window.requestAnimationFrame(() => scrollTargetIntoView("compass", false));
  };

  const handleScrollToRegister = () => {
    setRegisterPulse(true);
    window.setTimeout(() => setRegisterPulse(false), 1200);
    if (onSelectContinuousSection) {
      onSelectContinuousSection("appointments");
      return;
    }
    scrollTargetIntoView("book", false);
  };

  const handleSessionReserved = async (session: ReservedSessionRecord, persistedToDb: boolean) => {
    if (!persistedToDb) {
      setLocallyReserved((prev) => {
        const sig = getAppointmentSignature(session);
        if (prev.some((p) => p.clientId === session.clientId && getAppointmentSignature(p) === sig)) {
          return prev;
        }
        return [session, ...prev];
      });
    } else {
      // Optimistically insert until refetch completes; the reconciliation effect drops it as soon as DB row arrives
      setLocallyReserved((prev) => {
        const sig = getAppointmentSignature(session);
        if (prev.some((p) => p.clientId === session.clientId && getAppointmentSignature(p) === sig)) {
          return prev;
        }
        return [session, ...prev];
      });
      try {
        await refetchAppointments?.();
      } catch {
        // Optimistic entry remains visible if refetch fails
      }
    }

    if (onSelectContinuousSection) {
      onSelectContinuousSection("compass");
    } else {
      setCompassTrigger((prev) => ({
        section: "nextMeeting",
        nonce: (prev?.nonce || 0) + 1,
      }));
      window.setTimeout(() => scrollTargetIntoView("compass", false), 140);
    }
  };

  return (
    <div
      data-testid="portal-appointments-unified-page"
      className="relative w-full min-h-full bg-transparent text-white overflow-x-clip"
    >
      {/* Hidden Page ID registration hook (global badge picks up active route ID automatically) */}
      <div className="sr-only">
        <PageIdBadge id="PG-023-APT" name="Portal Appointments" />
      </div>

      {/* ── TOP SECTION: Admiralty Open-Book Scheduling Area ("Book a Session") ── */}
      <div ref={registerTopRef} id="appointment-register-top" className="scroll-mt-2">
        <ScopedErrorBoundary moduleName="Book a Session">
          <AppointmentRegisterCard
            displayName={displayName}
            effectiveStudent={effectiveStudent}
            onSeeScheduledAppointments={handleSeeScheduledAppointments}
            onSessionReserved={handleSessionReserved}
            highlightPulse={registerPulse}
          />
        </ScopedErrorBoundary>
      </div>

      {/* Seamless Weathered-Brass Section Divider */}
      <div className="max-w-[1360px] mx-auto px-4 sm:px-7 lg:px-10">
        <div aria-hidden="true" className="adm-register-section-divider" />
      </div>

      {/* ── LOWER SECTION: Unified Waypoint Case Compass (Full Viewport Runway So Heading Sits Just Below Sticky Header) ── */}
      <div
        ref={compassSectionRef}
        id="appointments-case-compass"
        className="w-full pt-1 pb-12 min-h-[calc(100vh-88px)] scroll-mt-2"
      >
        <ScopedErrorBoundary moduleName="Case Compass">
          <CaseCompassCard
            caseId={caseId || effectiveStudent?.caseId || undefined}
            studentContactId={selectedStudentId ?? undefined}
            isAdminView={isAdminView}
            seamlessPortal={!isLight}
            defaultSection="nextMeeting"
            sectionTrigger={compassTrigger}
            upcomingAppointments={upcomingAppointments}
            upcomingDeadline={pendingTask ? { title: pendingTask.title, dueDate: pendingTask.dueDate } : null}
            onAddMeeting={handleScrollToRegister}
            onLinkUpdated={() => {
              void refetchAppointments?.();
            }}
            addMeetingLabel="Add Meeting"
            sessionsHeading={
              studentFirstName ? `${studentFirstName}’s scheduled sessions` : "Scheduled sessions"
            }
          />
        </ScopedErrorBoundary>

        {/* Recommended Support Offer (only renders when an active offer exists) */}
        {showOfferCard && effectiveStudent?.id && (
          <div className="px-4 sm:px-6 lg:px-8 pt-4 max-w-7xl mx-auto empty:hidden">
            <ParentOfferCard
              studentId={effectiveStudent.id}
              studentName={effectiveStudent.firstName || effectiveStudent.name || "Student"}
              isLight={isLight}
            />
          </div>
        )}

        {/* Admin Compass Edit Controls (when in Workspace Admin Mode) */}
        {adminCompassFooter}
      </div>
    </div>
  );
}
