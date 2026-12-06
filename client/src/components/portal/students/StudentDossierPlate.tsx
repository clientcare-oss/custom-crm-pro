import React, { useEffect, useRef, useState } from "react";
import { AlertTriangle, Calendar, Mail, Sparkles } from "lucide-react";
import { ScopedErrorBoundary } from "@/components/ScopedErrorBoundary";
import { formatDossierPhone } from "./dossierBeamGeometry";
import "@/styles/studentDossierPlate.css";

export interface StudentDossierSnapshot {
  studentKey: string;
  studentFullName: string;
  planType: string;
  caseType: string;
  studentAge: string;
  cleanGrade: string;
  displayDistrict: string;
  studentSchool: string;
  transferSchool: string;
  studentGtid: string;
  displayEligibility: string;
  displayMedicalDiagnoses: string;
  parentFullName: string;
  parentPhone: string;
  appointments: Array<{
    id: string | number;
    title: string;
    date: string;
    time: string;
  }>;
}

export interface StudentDossierPlateProps {
  snapshot: StudentDossierSnapshot;
  paymentDeclined: boolean;
  isPowered?: boolean;
  onMessageAdvocate: () => void;
  onUpdatePaymentMethod: () => void;
  onOpenScheduler?: () => void;
  onGearStateChange?: (surging: boolean) => void;
  plateRef?: React.RefObject<HTMLDivElement | null>;
  portRef?: React.RefObject<HTMLDivElement | null>;
}

type FoldPhase = "idle" | "folding-out" | "unfolding-in";

function StudentDossierPlateInner({
  snapshot,
  paymentDeclined,
  isPowered = true,
  onMessageAdvocate,
  onUpdatePaymentMethod,
  onOpenScheduler,
  onGearStateChange,
  plateRef,
  portRef,
}: StudentDossierPlateProps) {
  // Decouple displayed snapshot during the 3D letter-fold transition so the outgoing
  // student folds up cleanly before the new student unfolds from the top brass rail!
  const [displayed, setDisplayed] = useState<StudentDossierSnapshot>(snapshot);
  const [foldPhase, setFoldPhase] = useState<FoldPhase>("idle");
  const [gearPulseIndex, setGearPulseIndex] = useState<number>(0);
  const [isSurging, setIsSurging] = useState<boolean>(false);

  const prevKeyRef = useRef<string>(snapshot.studentKey);
  const latestSnapshotRef = useRef<StudentDossierSnapshot>(snapshot);
  const timersRef = useRef<number[]>([]);

  latestSnapshotRef.current = snapshot;

  const clearTimers = () => {
    timersRef.current.forEach((t) => window.clearTimeout(t));
    timersRef.current = [];
  };

  useEffect(() => {
    return () => clearTimers();
  }, []);

  useEffect(() => {
    // Same student (e.g. async appointments or detail loaded): update quietly in place
    if (snapshot.studentKey === prevKeyRef.current) {
      setDisplayed(snapshot);
      return;
    }

    prevKeyRef.current = snapshot.studentKey;
    clearTimers();

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced) {
      setDisplayed(snapshot);
      setFoldPhase("idle");
      return;
    }

    // Beat 1 + 2: Photonic conduit hits port -> powered brass gears surge & turn in meshed opposite directions
    setIsSurging(true);
    onGearStateChange?.(true);
    setGearPulseIndex((n) => n + 1);

    // Beat 3A: Start 3D letter-fold outward right as gears engage (~120ms after beam launch)
    const tFoldOut = window.setTimeout(() => {
      setFoldPhase("folding-out");
    }, 120);

    // Midpoint Swap: Swap displayed student right as outgoing sheet reaches fold nadir, then unfold new student!
    const tSwapAndUnfold = window.setTimeout(() => {
      setDisplayed(latestSnapshotRef.current);
      setFoldPhase("unfolding-in");
    }, 380);

    // Latch settle: Return pad to crisp resting plane and finish powered gear surge
    const tSettle = window.setTimeout(() => {
      setFoldPhase("idle");
      setIsSurging(false);
      onGearStateChange?.(false);
    }, 840);

    timersRef.current.push(tFoldOut, tSwapAndUnfold, tSettle);
  }, [snapshot, onGearStateChange]);

  const planSubtitle = (() => {
    const cleanPlan = (displayed.planType || "IEP").trim();
    const rawCase = (displayed.caseType || "Full Representation")
      .replace(/master\s+(iep\s+)?coach(ing)?/gi, "Full Representation")
      .trim();
    const cleanCase =
      !rawCase || rawCase.toLowerCase() === "student support"
        ? "Evaluation & Support"
        : rawCase;
    return `${cleanPlan} · ${cleanCase}`;
  })();

  const formattedPhone = formatDossierPhone(displayed.parentPhone);

  const ledgerRows: Array<{ label: string; value: string }> = [
    { label: "Age:", value: String(displayed.studentAge || "—") },
    { label: "Grade:", value: displayed.cleanGrade || "—" },
    { label: "District:", value: displayed.displayDistrict || "—" },
    { label: "Current School:", value: displayed.studentSchool || "—" },
    { label: "Original School:", value: displayed.transferSchool || "—" },
    { label: "GTID:", value: displayed.studentGtid || "—" },
    { label: "Eligibility:", value: displayed.displayEligibility || "—" },
    { label: "Medical Diagnoses:", value: displayed.displayMedicalDiagnoses || "—" },
    { label: "Parent:", value: displayed.parentFullName || "—" },
    { label: "Phone:", value: formattedPhone },
  ];

  // Meshed opposite-direction mechanical rotation angles driven on every powered switch
  const cwDeg = gearPulseIndex * 135;
  const ccwDeg = -gearPulseIndex * 114;

  return (
    <div className="adm-dossier-plate-wrap" data-testid="student-dossier-book">
      {/* ── 3 MESHED 4K ANTIQUE-BRASS CLOCKWORK GEARS BEHIND LEFT CUTOUT BAY ── */}
      <div
        aria-hidden="true"
        data-testid="dossier-clockwork-gears"
        data-powered={isPowered ? "true" : "false"}
        data-surging={isSurging ? "true" : "false"}
        className={`hidden md:block adm-dossier-gears-rail ${
          isPowered ? "adm-dossier-gears-rail--powered" : ""
        } ${isSurging ? "adm-dossier-gears-rail--surging" : ""}`}
      >
        <div
          className="adm-dossier-gear-slot adm-dossier-gear-slot--top"
          style={{ transform: `rotate(${cwDeg}deg)` }}
        >
          <img
            src="/assets/portal-students/dossier-brass-gear.png?v=1"
            alt=""
            draggable={false}
            className="adm-dossier-gear-img adm-dossier-gear-img--cw"
          />
        </div>

        <div
          className="adm-dossier-gear-slot adm-dossier-gear-slot--mid"
          style={{ transform: `rotate(${ccwDeg}deg)` }}
        >
          <img
            src="/assets/portal-students/dossier-brass-gear.png?v=1"
            alt=""
            draggable={false}
            className="adm-dossier-gear-img adm-dossier-gear-img--ccw"
          />
        </div>

        <div
          className="adm-dossier-gear-slot adm-dossier-gear-slot--bot"
          style={{ transform: `rotate(${cwDeg}deg)` }}
        >
          <img
            src="/assets/portal-students/dossier-brass-gear.png?v=1"
            alt=""
            draggable={false}
            className="adm-dossier-gear-img adm-dossier-gear-img--cw"
          />
        </div>
      </div>

      {/* ── MAIN 4K BRUSHED STEEL-SLATE & ANTIQUE-BRASS INSTRUMENT PLATE ── */}
      <div ref={plateRef} className="adm-dossier-plate">
        {/* 4 Angled Antique-Brass Corner Guards */}
        <span aria-hidden="true" className="adm-dossier-corner adm-dossier-corner--tl" />
        <span aria-hidden="true" className="adm-dossier-corner adm-dossier-corner--tr" />
        <span aria-hidden="true" className="adm-dossier-corner adm-dossier-corner--bl" />
        <span aria-hidden="true" className="adm-dossier-corner adm-dossier-corner--br" />

        {/* Heavy Brushed-Brass Top Header Bar (Letter-Fold Hinge Rail) */}
        <div aria-hidden="true" className="adm-dossier-top-rail" />

        {/* Left Edge Recessed Brass Socket & Glowing Square Crystal LED Port (Beam Target) */}
        <div
          ref={portRef}
          aria-hidden="true"
          data-dossier-port="true"
          className={`hidden md:flex adm-dossier-port-socket ${
            isSurging ? "adm-dossier-port-socket--surging" : ""
          }`}
        >
          <span className="adm-dossier-port-crystal" />
        </div>

        {/* ── 3D LETTER-FOLD STUDENT DOSSIER PAD ── */}
        <div className="adm-dossier-fold-viewport">
          <div
            data-testid="student-dossier-pad-sheet"
            data-fold-phase={foldPhase}
            className={`adm-dossier-pad-sheet ${
              foldPhase === "folding-out"
                ? "adm-dossier-pad-sheet--folding-out"
                : foldPhase === "unfolding-in"
                  ? "adm-dossier-pad-sheet--unfolding-in"
                  : ""
            }`}
          >
            <div aria-hidden="true" className="adm-dossier-fold-sheen" />

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-10 items-stretch">
              {/* ─── LEFT COLUMN: Student Profile & Clean Executive Ledger ─── */}
              <div className="lg:col-span-6 xl:col-span-6 flex flex-col justify-between min-w-0">
                <div>
                  <div className="adm-dossier-eyebrow">Student Profile</div>
                  <h2
                    data-testid="dossier-student-name"
                    className="adm-dossier-student-name"
                  >
                    {displayed.studentFullName}
                  </h2>
                  <p className="adm-dossier-plan-line">{planSubtitle}</p>
                  <div className="adm-dossier-status-row">
                    <span aria-hidden="true" className="adm-dossier-status-dot" />
                    <span className="text-[#cde0f2]">Case Connected</span>
                    <span className="text-white/25">|</span>
                    <span className="text-[#d9be84] font-medium">Active</span>
                  </div>
                </div>

                <dl className="adm-dossier-ledger">
                  {ledgerRows.map((row) => (
                    <div key={row.label} className="adm-dossier-ledger-row">
                      <dt className="adm-dossier-ledger-label">{row.label}</dt>
                      <dd className="adm-dossier-ledger-value truncate" title={row.value}>
                        {row.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>

              {/* ─── RIGHT COLUMN: Payment Notice, Message Advocate, Appointments & Quote ─── */}
              <div className="lg:col-span-6 xl:col-span-6 flex flex-col justify-between gap-4 min-w-0">
                <div className="space-y-3.5">
                  {paymentDeclined && (
                    <div
                      data-testid="dossier-payment-declined"
                      className="adm-dossier-payment-card"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <div className="w-8 h-8 rounded-md bg-[#340910] border border-[#b93846]/55 flex items-center justify-center shrink-0 mt-0.5">
                            <AlertTriangle className="w-4 h-4 text-[#eb6672]" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-[12.5px] font-bold tracking-[0.06em] uppercase text-[#ff7c88]">
                              PAYMENT DECLINED
                            </div>
                            <p className="text-[12px] text-[#f2d0d4]/90 leading-snug mt-0.5">
                              — Please update your card on file to keep coverage active.
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={onUpdatePaymentMethod}
                          className="adm-dossier-payment-btn shrink-0 self-start sm:self-center"
                        >
                          Update Payment Method
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Full-Width Machined Brass-Rimmed "Message Advocate" Button */}
                  <button
                    type="button"
                    data-testid="dossier-message-advocate-btn"
                    onClick={onMessageAdvocate}
                    className="adm-dossier-msg-btn"
                  >
                    <Mail className="w-4 h-4 text-[#e2c68c] shrink-0" strokeWidth={1.8} />
                    <span>Message Advocate</span>
                  </button>

                  {/* Recessed Slate "UPCOMING APPOINTMENTS" Panel */}
                  <div className="adm-dossier-appts-panel">
                    <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/10">
                      <span className="inline-flex items-center gap-2 text-[11px] font-semibold tracking-[0.1em] uppercase text-[#c7d7e8]">
                        <Calendar className="w-3.5 h-3.5 text-[#dfc082]" />
                        <span>UPCOMING APPOINTMENTS</span>
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-semibold uppercase tracking-wider bg-[#1d395c] text-[#cbe0f6] border border-sky-300/25">
                        {displayed.appointments.length} BOOKED
                      </span>
                    </div>

                    <div className="my-3 space-y-2">
                      {displayed.appointments.length > 0 ? (
                        displayed.appointments.slice(0, 3).map((apt) => (
                          <div key={apt.id} className="adm-dossier-appt-row">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="w-2 h-2 rounded-full bg-[#92b2d4] shrink-0" />
                              <span className="text-[13.5px] font-medium text-[#f2f6fb] truncate">
                                {apt.title}
                              </span>
                            </div>
                            <span className="text-[12.5px] text-[#c7d9ec] font-mono shrink-0">
                              {apt.date} · {apt.time}
                            </span>
                          </div>
                        ))
                      ) : (
                        <p className="text-xs text-[#b4c8dc]/80 py-3 text-center">
                          No upcoming appointments scheduled.
                        </p>
                      )}
                    </div>

                    <div className="pt-2.5 border-t border-white/10 flex items-center justify-between gap-2 text-xs">
                      <button
                        type="button"
                        onClick={onOpenScheduler}
                        className="font-medium text-[#e4ca92] hover:text-[#f8e4b6] cursor-pointer transition-colors"
                      >
                        {displayed.appointments.length > 0
                          ? "View / Manage Sessions"
                          : "Book Session"}
                      </button>
                      <span className="text-[#9bb4ce] font-mono text-[11px]">
                        Zoom / Phone Support
                      </span>
                    </div>
                  </div>
                </div>

                {/* Bottom Executive Quote Strip (Clean Inline Footer) */}
                <div className="pt-2 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2.5">
                    <span
                      aria-hidden="true"
                      className="w-[2px] h-5 rounded-full bg-gradient-to-b from-[#e4ca92] to-[#9b7a3d] shrink-0"
                    />
                    <p className="font-serif italic text-[#dce6f2]/92 text-[13.5px] leading-snug">
                      “Advocacy turns potential into possibility.”
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-mono tracking-[0.12em] uppercase text-[#b8cce0]/85 shrink-0">
                    <Sparkles className="w-3 h-3 text-[#dfc082]" />
                    <span>WAYPOINT ADVOCATES</span>
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function StudentDossierPlate(props: StudentDossierPlateProps) {
  return (
    <ScopedErrorBoundary moduleName="Student Dossier Plate">
      <StudentDossierPlateInner {...props} />
    </ScopedErrorBoundary>
  );
}

export default StudentDossierPlate;
