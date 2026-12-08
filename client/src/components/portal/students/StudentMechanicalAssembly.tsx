import React, { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ScopedErrorBoundary } from "@/components/ScopedErrorBoundary";
import {
  buildScallopedFrameGeometry,
  computeMechanicalState,
  computeTrolleyTravelDurationMs,
  easeTrolleyMotion,
  type StudentWindowSlot,
} from "./trolleyKinematics";
import {
  MechanicalTrolleyTrack,
  type MechanicalTrackHandle,
} from "./MechanicalTrolleyTrack";
import { ScallopedBrassFrameOverlay } from "./ScallopedBrassFrameOverlay";
import { StudentSelectorTray } from "./StudentSelectorTray";
import { StudentProfileCardBody, type StudentProfileAppointmentItem } from "./StudentProfileCardBody";
import { AddStudentPlanDialog } from "./AddStudentPlanDialog";
import {
  resolveMechanicalStudentProfile,
  type MechanicalStudentProfileRecord,
} from "./studentProfileMapper";
import "@/styles/studentMechanicalAssembly.css";

export type { MechanicalStudentProfileRecord } from "./studentProfileMapper";

export interface StudentMechanicalAssemblyProps {
  students: MechanicalStudentProfileRecord[];
  selectedStudentId?: number | string | null;
  effectiveStudent?: MechanicalStudentProfileRecord | null;
  studentDetail?: any;
  familyTitle: string;
  parentFullName: string;
  parentPhone: string;
  paymentDeclined: boolean;
  appointments: StudentProfileAppointmentItem[];
  onSelectStudent?: (studentId: number) => void;
  onMessageAdvocate: () => void;
  onUpdatePaymentMethod: () => void;
  onOpenScheduler?: () => void;
}

const ROD_CHANNEL_HEIGHT = 20;
const WINDOW_DIP_DEPTH = 52;
const ROD_OFFSET_BELOW_TRAY = 12;
const TROUGH_HEIGHT = 116;

function StudentMechanicalAssemblyInner({
  students,
  selectedStudentId,
  effectiveStudent,
  studentDetail,
  familyTitle,
  parentFullName,
  parentPhone,
  paymentDeclined,
  appointments,
  onSelectStudent,
  onMessageAdvocate,
  onUpdatePaymentMethod,
  onOpenScheduler,
}: StudentMechanicalAssemblyProps) {
  const rawClipId = useId();
  const cardClipId = `adm-mech-clip-${rawClipId.replace(/[^a-zA-Z0-9_-]/g, "")}`;

  const assemblyRef = useRef<HTMLDivElement | null>(null);
  const trayRef = useRef<HTMLDivElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<MechanicalTrackHandle | null>(null);
  const buttonRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const effectiveStudents = useMemo<MechanicalStudentProfileRecord[]>(() => {
    if (students.length > 0) return students;
    if (effectiveStudent) return [effectiveStudent];
    return [{ id: 101, firstName: "Liam", lastName: "Jenkins", age: 14 }];
  }, [students, effectiveStudent]);

  const initialActiveId = String(
    selectedStudentId ?? effectiveStudent?.id ?? effectiveStudents[0]?.id ?? "0"
  );

  // Committed student drives the active gold bezel AND the displayed profile card.
  // Intentionally remains on the previously displayed student until the trolley stops at destination.
  const [committedId, setCommittedId] = useState<string>(initialActiveId);
  const [pressedBtnId, setPressedBtnId] = useState<string | null>(null);
  const [isAnimating, setIsAnimating] = useState<boolean>(false);
  const [showAddStudentModal, setShowAddStudentModal] = useState(false);

  const [layout, setLayout] = useState<{
    width: number;
    height: number;
    trayHeight: number;
    windows: StudentWindowSlot[];
    slotStride: number;
  }>(() => {
    const colW = 1040 / Math.max(1, effectiveStudents.length);
    return {
      width: 1040,
      height: 550,
      trayHeight: 78,
      windows: effectiveStudents.map((s, idx) => ({
        id: String(s.id),
        centerX: colW * idx + colW / 2,
        width: colW - 14,
        windowHalfWidth: Math.min((colW - 14) * 0.34, 114),
      })),
      slotStride: colW,
    };
  });

  // Live imperative kinematic refs (zero React re-renders per animation frame)
  const rafIdRef = useRef<number | null>(null);
  const currentXRef = useRef<number>(layout.windows[0]?.centerX ?? 180);
  const targetIdRef = useRef<string>(initialActiveId);
  const committedIdRef = useRef<string>(initialActiveId);
  const isAnimatingRef = useRef<boolean>(false);
  const pressTimerRef = useRef<number | null>(null);
  const onSelectStudentRef = useRef(onSelectStudent);
  const layoutRef = useRef(layout);

  onSelectStudentRef.current = onSelectStudent;
  layoutRef.current = layout;

  const stopAnimation = useCallback(() => {
    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    isAnimatingRef.current = false;
  }, []);

  useEffect(() => {
    return () => {
      stopAnimation();
      if (pressTimerRef.current !== null) window.clearTimeout(pressTimerRef.current);
    };
  }, [stopAnimation]);

  const getCenterXForId = useCallback((id: string, windowsList: StudentWindowSlot[]): number | null => {
    const match = windowsList.find((w) => w.id === id);
    return match ? match.centerX : null;
  }, []);

  // Measure live rendered centers of every button & overall assembly size
  const measureGeometry = useCallback(() => {
    const assemblyEl = assemblyRef.current;
    const trayEl = trayRef.current;
    if (!assemblyEl || !trayEl) return;

    const assemblyRect = assemblyEl.getBoundingClientRect();
    if (assemblyRect.width < 120) return;
    const trayRect = trayEl.getBoundingClientRect();

    const measuredWindows: StudentWindowSlot[] = [];
    for (const student of effectiveStudents) {
      const id = String(student.id);
      const btnEl = buttonRefs.current[id];
      if (!btnEl) continue;
      const btnRect = btnEl.getBoundingClientRect();
      measuredWindows.push({
        id,
        centerX: btnRect.left + btnRect.width / 2 - assemblyRect.left,
        width: btnRect.width,
        windowHalfWidth: Math.max(36, Math.min(btnRect.width * 0.34, 114)),
      });
    }

    if (measuredWindows.length === 0) return;

    const stride =
      measuredWindows.length >= 2
        ? Math.abs(measuredWindows[1].centerX - measuredWindows[0].centerX)
        : Math.max(220, measuredWindows[0].width);

    const nextLayout = {
      width: Math.round(assemblyRect.width),
      height: Math.round(assemblyRect.height),
      trayHeight: Math.round(trayRect.height),
      windows: measuredWindows,
      slotStride: stride,
    };

    layoutRef.current = nextLayout;

    setLayout((prev) => {
      const sameWindows =
        prev.windows.length === nextLayout.windows.length &&
        prev.windows.every(
          (w, idx) =>
            w.id === nextLayout.windows[idx].id &&
            Math.abs(w.centerX - nextLayout.windows[idx].centerX) < 0.6 &&
            Math.abs(w.windowHalfWidth - nextLayout.windows[idx].windowHalfWidth) < 0.6
        );
      if (
        prev.width === nextLayout.width &&
        prev.height === nextLayout.height &&
        prev.trayHeight === nextLayout.trayHeight &&
        sameWindows
      ) {
        return prev;
      }
      return nextLayout;
    });

    // At rest, keep collar & main gear dead-centered beneath selected button after any resize
    if (!isAnimatingRef.current) {
      const center =
        getCenterXForId(committedIdRef.current, measuredWindows) ?? measuredWindows[0].centerX;
      currentXRef.current = center;
      trackRef.current?.applyState(computeMechanicalState(center));
    }
  }, [effectiveStudents, getCenterXForId]);

  useLayoutEffect(() => {
    measureGeometry();
    const assemblyEl = assemblyRef.current;
    if (!assemblyEl || typeof ResizeObserver === "undefined") return;

    const ro = new ResizeObserver(() => measureGeometry());
    ro.observe(assemblyEl);
    if (trayRef.current) ro.observe(trayRef.current);
    if (cardRef.current) ro.observe(cardRef.current);
    window.addEventListener("resize", measureGeometry);

    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measureGeometry);
    };
  }, [measureGeometry]);

  // Kinematic travel driver: translates trolley rigidly from live X to target button center
  const driveTrolleyToStudent = useCallback(
    (nextId: string, notifyParentOnArrival: boolean, immediateSnap = false) => {
      const targetX = getCenterXForId(nextId, layoutRef.current.windows);
      if (targetX === null) return;

      const prefersReduced =
        typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

      stopAnimation();
      targetIdRef.current = nextId;

      const finishOnExactFrame = (finalX: number) => {
        currentXRef.current = finalX;
        committedIdRef.current = nextId;
        isAnimatingRef.current = false;
        // Exact stop frame: rod & every gear freeze still, gold bezel + profile + portal header update together
        trackRef.current?.applyState(computeMechanicalState(finalX));
        setIsAnimating(false);
        setCommittedId(nextId);
        if (notifyParentOnArrival) {
          const numericId = Number(nextId);
          if (Number.isFinite(numericId) && numericId > 0) {
            onSelectStudentRef.current?.(numericId);
          }
        }
      };

      const startX = currentXRef.current;
      const deltaX = targetX - startX;

      if (immediateSnap || prefersReduced || Math.abs(deltaX) < 0.75) {
        finishOnExactFrame(targetX);
        return;
      }

      const durationMs = computeTrolleyTravelDurationMs(deltaX, layoutRef.current.slotStride);
      const startTime = performance.now();
      isAnimatingRef.current = true;
      setIsAnimating(true);

      const step = (now: number) => {
        const liveTargetX = getCenterXForId(nextId, layoutRef.current.windows) ?? targetX;
        const progress = Math.min(1, Math.max(0, (now - startTime) / durationMs));
        const nextX = startX + (liveTargetX - startX) * easeTrolleyMotion(progress);

        currentXRef.current = nextX;
        trackRef.current?.applyState(computeMechanicalState(nextX));

        if (progress < 1) {
          rafIdRef.current = window.requestAnimationFrame(step);
        } else {
          rafIdRef.current = null;
          finishOnExactFrame(liveTargetX);
        }
      };

      rafIdRef.current = window.requestAnimationFrame(step);
    },
    [getCenterXForId, stopAnimation]
  );

  // Sync if parent externally switches student (e.g., Portal Header dropdown) or async roster arrives
  useEffect(() => {
    const committedStillPresent = effectiveStudents.some(
      (s) => String(s.id) === committedIdRef.current
    );
    const extId =
      selectedStudentId !== undefined && selectedStudentId !== null
        ? String(selectedStudentId)
        : String(effectiveStudents[0]?.id ?? "");

    if (!effectiveStudents.some((s) => String(s.id) === extId)) return;

    if (!committedStillPresent) {
      driveTrolleyToStudent(extId, false, true);
      return;
    }

    if (extId !== committedIdRef.current && extId !== targetIdRef.current) {
      driveTrolleyToStudent(extId, false);
    }
  }, [selectedStudentId, effectiveStudents, driveTrolleyToStudent]);

  const handlePressStudentButton = useCallback(
    (studentId: string) => {
      if (!isAnimatingRef.current && studentId === committedIdRef.current) return;
      if (isAnimatingRef.current && studentId === targetIdRef.current) return;

      setPressedBtnId(studentId);
      if (pressTimerRef.current !== null) window.clearTimeout(pressTimerRef.current);
      pressTimerRef.current = window.setTimeout(() => {
        setPressedBtnId((curr) => (curr === studentId ? null : curr));
        pressTimerRef.current = null;
      }, 145);

      driveTrolleyToStudent(studentId, true);
    },
    [driveTrolleyToStudent]
  );

  const handleButtonKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    const count = effectiveStudents.length;
    if (count <= 1) return;
    let nextIdx: number | null = null;
    if (e.key === "ArrowRight") nextIdx = (idx + 1) % count;
    else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + count) % count;
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = count - 1;

    if (nextIdx !== null) {
      e.preventDefault();
      const targetId = String(effectiveStudents[nextIdx].id);
      buttonRefs.current[targetId]?.focus();
      handlePressStudentButton(targetId);
    }
  };

  const displayedStudent = useMemo<MechanicalStudentProfileRecord>(() => {
    const found = effectiveStudents.find((s) => String(s.id) === committedId);
    return found ?? effectiveStudent ?? effectiveStudents[0];
  }, [effectiveStudents, committedId, effectiveStudent]);

  const resolvedProfile = useMemo(
    () =>
      resolveMechanicalStudentProfile({
        displayedStudent,
        effectiveStudent,
        studentDetail,
        parentFullName,
        parentPhone,
      }),
    [displayedStudent, effectiveStudent, studentDetail, parentFullName, parentPhone]
  );

  const deckY = layout.trayHeight + ROD_CHANNEL_HEIGHT;
  const frameGeometry = useMemo(
    () =>
      buildScallopedFrameGeometry({
        width: layout.width,
        height: layout.height,
        deckY,
        dipDepth: WINDOW_DIP_DEPTH,
        cornerRadius: 4,
        inset: 5,
        windows: layout.windows,
      }),
    [layout.width, layout.height, deckY, layout.windows]
  );

  const initialKinematicState = useMemo(() => {
    const startCenter =
      getCenterXForId(initialActiveId, layout.windows) ?? layout.windows[0]?.centerX ?? 180;
    return computeMechanicalState(startCenter);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <section
        ref={assemblyRef}
        aria-label="Family Student Selector and Profile Assembly"
        data-testid="student-mechanical-assembly"
        data-page-id="PG-023-STU"
        data-committed-student-id={committedId}
        data-animating={isAnimating ? "true" : "false"}
        className="adm-mech-assembly"
      >
        <svg width="0" height="0" aria-hidden="true" className="absolute pointer-events-none">
          <defs>
            <clipPath id={cardClipId} clipPathUnits="userSpaceOnUse">
              <path d={frameGeometry.cardFillPathD} />
            </clipPath>
          </defs>
        </svg>

        {/* ── 1. CONNECTED TOP NAVY BUTTON TRAY ── */}
        <StudentSelectorTray
          trayRef={trayRef}
          students={effectiveStudents}
          committedId={committedId}
          pressedBtnId={pressedBtnId}
          activeStudentAge={resolvedProfile.studentAge}
          buttonRefs={buttonRefs}
          onPressStudent={handlePressStudentButton}
          onButtonKeyDown={handleButtonKeyDown}
          onOpenAddStudent={() => setShowAddStudentModal(true)}
        />

        {/* ── 2. CONTINUOUS SPIRAL BRASS ROD, WINDOW GEARS, RIGID TROLLEY & SOLID NAVY OCCLUSION SUPPORTS ── */}
        <MechanicalTrolleyTrack
          ref={trackRef}
          width={layout.width}
          troughTopY={layout.trayHeight}
          troughHeight={TROUGH_HEIGHT}
          rodCenterY={ROD_OFFSET_BELOW_TRAY}
          windowDipOffsetY={ROD_CHANNEL_HEIGHT + WINDOW_DIP_DEPTH}
          windows={layout.windows}
          supportPillars={frameGeometry.supportPillars}
          initialState={initialKinematicState}
        />

        {/* ── 3. SCALLOPED MATTE SLATE-BLUE PROFILE CARD SURFACE ── */}
        <div
          ref={cardRef}
          role="tabpanel"
          aria-label={`${resolvedProfile.studentFullName} Student Profile`}
          data-testid="student-dossier-book"
          className="adm-mech-card-surface"
          style={{
            marginTop: `${-layout.trayHeight}px`,
            paddingTop: `${deckY + WINDOW_DIP_DEPTH + 18}px`,
            clipPath: `url(#${cardClipId})`,
            WebkitClipPath: `url(#${cardClipId})`,
          }}
        >
          <StudentProfileCardBody
            studentId={Number(displayedStudent?.id) || undefined}
            studentFirstName={displayedStudent?.firstName || undefined}
            studentFullName={resolvedProfile.studentFullName}
            planLine={resolvedProfile.planLine}
            ledgerRows={resolvedProfile.ledgerRows}
            paymentDeclined={paymentDeclined}
            appointments={appointments}
            onMessageAdvocate={onMessageAdvocate}
            onUpdatePaymentMethod={onUpdatePaymentMethod}
            onOpenScheduler={onOpenScheduler}
          />
        </div>

        {/* ── 4. AGED BRUSHED ANTIQUE-BRASS SCALLOPED RIM + CORNER RIVETS + SMALL ROUNDED SCREW TABS ── */}
        <ScallopedBrassFrameOverlay
          width={layout.width}
          height={layout.height}
          deckY={deckY}
          geometry={frameGeometry}
        />
      </section>

      <AddStudentPlanDialog
        open={showAddStudentModal}
        onOpenChange={setShowAddStudentModal}
        familyTitle={familyTitle}
      />
    </>
  );
}

export function StudentMechanicalAssembly(props: StudentMechanicalAssemblyProps) {
  return (
    <ScopedErrorBoundary moduleName="Student Mechanical Selector Assembly">
      <StudentMechanicalAssemblyInner {...props} />
    </ScopedErrorBoundary>
  );
}

export default StudentMechanicalAssembly;
