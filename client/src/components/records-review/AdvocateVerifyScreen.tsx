import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeftRight,
  Award,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  FileText,
  FolderOpen,
  History,
  Link2,
  Scale,
  School,
  Settings,
  Target,
  UserCheck,
  Users,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import type { PreparedStudentRecordsBundle } from "../../../../server/services/recordsReviewBundle";
import { computeAgeFromDob, type RreStudentProfileData } from "./studentProfileSections";
import {
  buildInitialStep8VerifyState,
  buildSourceVersionSummary,
  computeVerificationMetrics,
  cycleExceptionSeverity,
  cycleVerifyLampStatus,
  formatShortAuditDate,
  mapVerifyStatusToLamp,
  VERIFY_INDICATOR_KEY,
  type Step8VerifyState,
  type VerificationInspectionRow,
} from "./advocateVerifyData";
import {
  AdvocateVerifySealStation,
  type VerifyGaugeAndSealCoords,
} from "./AdvocateVerifySealStation";

const LAMP_V = "20261208-unified4k";

const GAUGE_SEAL_COORDS: VerifyGaugeAndSealCoords = {
  gaugeTitle: { left: "27.6%", top: "33.4%", width: "10.6%", height: "2.8%" },
  gaugePivot: {
    left: "32.9%",
    top: "44.6%",
    width: "min(1.5cqw, 2.7cqh)",
    height: "min(1.5cqw, 2.7cqh)",
  },
  gaugeScore: { left: "29.6%", top: "43.4%", width: "6.6%", height: "4.8%" },
  pressButton: { left: "68.8%", top: "51.5%", width: "10.8%", height: "33.5%" },
  certificateBox: { left: "80.2%", top: "57.6%", width: "17.6%", height: "21.8%" },
};

function renderInspectionIcon(key: VerificationInspectionRow["iconKey"]) {
  const cls = "w-[1.08cqw] h-[1.08cqw] text-[#2A1906] shrink-0";
  switch (key) {
    case "completeness":
      return <ClipboardCheck className={cls} />;
    case "accuracy":
      return <Target className={cls} />;
    case "consistency":
      return <Link2 className={cls} />;
    case "legal":
      return <Scale className={cls} />;
    case "concerns":
      return <Users className={cls} />;
    case "recommendations":
      return <Settings className={cls} />;
    case "routing":
      return <ArrowLeftRight className={cls} />;
    default:
      return <FileText className={cls} />;
  }
}

interface AdvocateVerifyScreenProps {
  studentId: number;
  student: RreStudentProfileData | undefined;
  session: {
    status?: string | null;
    startedByName?: string | null;
    lastEditedByName?: string | null;
    createdAt?: string | Date | null;
    updatedAt?: string | Date | null;
    stepDataJson?: string | null;
    contributorHistoryJson?: string | null;
  } | null | undefined;
  bundle: PreparedStudentRecordsBundle | undefined;
  isSaving: boolean;
  onRefreshBundle: () => void;
  onSelectStep: (step: number) => void;
  onSaveStep8Verify: (state: Step8VerifyState, nextStep?: number) => void;
  onApproveReviewCycle?: (params: {
    checklistConfirmedCount: number;
    checklistRequiredCount: number;
    allowDocumentedLimitations: boolean;
  }) => Promise<boolean>;
}

/**
 * PG-056-S08 · Records Review Engine → 08 Advocate Verify ("Advocate Verification Station")
 * Renders cleanly below the untouched permanent 4K top header & 9 wide brass ovals.
 */
export function AdvocateVerifyScreen({
  studentId,
  student,
  session,
  bundle,
  isSaving,
  onRefreshBundle,
  onSelectStep,
  onSaveStep8Verify,
  onApproveReviewCycle,
}: AdvocateVerifyScreenProps) {
  const { user } = useAuth();
  const defaultApprover = user?.name?.trim() || "Byron Honea";
  const hydratedSigRef = useRef<string>("");
  const [verifyState, setVerifyState] = useState<Step8VerifyState>(() =>
    buildInitialStep8VerifyState(null, null, studentId, defaultApprover)
  );
  const [isEmbossing, setIsEmbossing] = useState(false);

  const photoQuery = trpc.studentPhotos.get.useQuery(
    { studentContactId: studentId },
    { enabled: studentId > 0 }
  );

  useEffect(() => {
    const sig = `${studentId}:${session?.stepDataJson ?? ""}:${defaultApprover}`;
    if (hydratedSigRef.current === sig) return;
    hydratedSigRef.current = sig;

    let parsedRoot: Record<string, unknown> | null = null;
    try {
      parsedRoot = session?.stepDataJson ? JSON.parse(session.stepDataJson) : null;
    } catch {
      parsedRoot = null;
    }
    setVerifyState(
      buildInitialStep8VerifyState(
        parsedRoot?.step_8_verify ?? null,
        parsedRoot,
        studentId,
        defaultApprover
      )
    );
  }, [studentId, session?.stepDataJson, defaultApprover]);

  const metrics = useMemo(() => computeVerificationMetrics(verifyState), [verifyState]);

  const revisionCount = useMemo(() => {
    if (!session?.contributorHistoryJson) return 0;
    try {
      const arr = JSON.parse(session.contributorHistoryJson);
      return Array.isArray(arr) ? Math.max(0, arr.length - 1) : 0;
    } catch {
      return 0;
    }
  }, [session?.contributorHistoryJson]);

  const latestUploadDate = useMemo(() => {
    const docs = bundle?.documents ?? [];
    const dated = docs
      .map((d) => d.uploadedAt || d.documentDate)
      .filter((v): v is string => Boolean(v));
    if (dated.length === 0) return formatShortAuditDate(session?.updatedAt);
    return formatShortAuditDate(dated[0]);
  }, [bundle?.documents, session?.updatedAt]);

  const commitState = (next: Step8VerifyState, nextStep?: number) => {
    const stamped: Step8VerifyState = { ...next, updatedAt: new Date().toISOString() };
    setVerifyState(stamped);
    onSaveStep8Verify(stamped, nextStep);
  };

  const handleCycleInspection = (rowId: string) => {
    const next = {
      ...verifyState,
      inspections: verifyState.inspections.map((r) =>
        r.id === rowId ? { ...r, status: cycleVerifyLampStatus(r.status) } : r
      ),
    };
    commitState(next);
  };

  const handleCycleException = (exId: string) => {
    const nextExceptions = verifyState.exceptions.map((ex) =>
      ex.id === exId ? { ...ex, severity: cycleExceptionSeverity(ex.severity) } : ex
    );
    const remainingOpen = nextExceptions.filter((e) => e.severity !== "resolved").length;
    const nextInspections = verifyState.inspections.map((r) =>
      r.id === "insp-out"
        ? { ...r, status: remainingOpen === 0 ? ("verified" as const) : ("clarify" as const) }
        : r
    );
    const nextChecklist = verifyState.checklist.map((c) =>
      c.id === "chk-8" && remainingOpen === 0 ? { ...c, checked: true } : c
    );
    commitState({
      ...verifyState,
      exceptions: nextExceptions,
      inspections: nextInspections,
      checklist: nextChecklist,
    });
  };

  const handleToggleChecklist = (chkId: string) => {
    const next = {
      ...verifyState,
      checklist: verifyState.checklist.map((c) =>
        c.id === chkId ? { ...c, checked: !c.checked } : c
      ),
    };
    commitState(next);
  };

  const handleIncorporateRecords = () => {
    onRefreshBundle();
    commitState({ ...verifyState, newRecordsResolution: "incorporated" });
    toast.success("Re-scanning Vault & incorporating latest records into review.");
  };

  const handleCompleteWithLimitation = () => {
    const nextChecklist = verifyState.checklist.map((c) =>
      c.id === "chk-8" ? { ...c, checked: true } : c
    );
    commitState({
      ...verifyState,
      newRecordsResolution: "completed_with_limitation",
      checklist: nextChecklist,
    });
    toast.info("Documented review scope limitation in audit record.");
  };

  const triggerSealApproval = async (advanceToFinalize: boolean) => {
    const confirmedCount = verifyState.checklist.filter((c) => c.checked).length;
    const requiredCount = verifyState.checklist.length;
    if (confirmedCount < requiredCount) {
      toast.error(
        `Confirm all ${requiredCount} verification checklist items before pressing the Approval Seal (${confirmedCount}/${requiredCount} checked).`
      );
      return;
    }

    const allowLimitations =
      verifyState.newRecordsResolution === "completed_with_limitation" ||
      metrics.unsupportedCount === 0;

    if (onApproveReviewCycle) {
      const serverApproved = await onApproveReviewCycle({
        checklistConfirmedCount: confirmedCount,
        checklistRequiredCount: requiredCount,
        allowDocumentedLimitations: allowLimitations,
      });
      if (!serverApproved) return;
    }

    setIsEmbossing(true);
    window.setTimeout(() => setIsEmbossing(false), 550);
    const next: Step8VerifyState = {
      ...verifyState,
      approved: true,
      approvedByName: defaultApprover,
      approvedAt: new Date().toISOString(),
    };
    commitState(next, advanceToFinalize ? 9 : undefined);
    toast.success(
      `Records Review ${verifyState.reviewId} verified & sealed by ${defaultApprover}`
    );
  };

  const studentFullName = student?.fullName || `Student #${studentId}`;
  const computedAge = computeAgeFromDob(student?.dateOfBirth || "");
  const initials = studentFullName
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <>
      {/* ── TOP-LEFT STUDENT IDENTITY CARD ── */}
      <div
        style={{ left: "1.8%", top: "23.4%", width: "19.6%", height: "13.4%" }}
        className="absolute z-20 flex items-center gap-[0.48cqw] px-[0.48cqw] py-[0.28cqw] text-[#1A1004] overflow-hidden"
      >
        <div className="h-[88%] aspect-square rounded-[4px] bg-[#132642] border-[2px] border-[#9E7B42] shadow-md overflow-hidden flex items-center justify-center shrink-0">
          {photoQuery.data?.photo?.photoUrl ? (
            <img
              src={photoQuery.data.photo.photoUrl}
              alt={studentFullName}
              className="w-full h-full object-cover"
            />
          ) : (
            <span className="wp-rre-serif font-extrabold text-[clamp(14px,1.28cqw,24px)] text-[#FFE394]">
              {initials || "ST"}
            </span>
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-[0.08cqw] leading-[1.12]">
          <div className="wp-rre-serif font-extrabold text-[clamp(12px,1.1cqw,20px)] text-[#1A1004] truncate">
            {studentFullName}
          </div>
          <div className="flex items-center gap-[0.28cqw] text-[clamp(9.5px,0.78cqw,14px)] font-semibold text-[#2B1B08] flex-wrap">
            <span className="inline-flex items-center gap-[0.14cqw]">
              <Calendar className="w-[0.78cqw] h-[0.78cqw] text-[#5B3E16]" />
              Age: {computedAge ?? "—"}
            </span>
            <span>Grade: {student?.gradeLevel || "—"}</span>
          </div>
          <div className="flex items-center gap-[0.18cqw] text-[clamp(9.5px,0.76cqw,14px)] font-medium text-[#3B260A] truncate">
            <School className="w-[0.78cqw] h-[0.78cqw] text-[#5B3E16] shrink-0" />
            <span className="truncate">{student?.schoolName || "—"}</span>
          </div>
          <div className="flex items-center gap-[0.18cqw] text-[clamp(9.5px,0.76cqw,14px)] font-medium text-[#3B260A] truncate">
            <Building2 className="w-[0.78cqw] h-[0.78cqw] text-[#5B3E16] shrink-0" />
            <span className="truncate">{student?.countyDistrict || "—"}</span>
          </div>
        </div>
      </div>

      {/* ── MIDDLE-LEFT: VERIFICATION INSPECTION (8 QUALITY GATES) ── */}
      <div
        style={{ left: "2.8%", top: "39.2%", width: "17.6%", height: "3.4%" }}
        className="pointer-events-none absolute z-20 flex items-center justify-center text-center"
      >
        <span className="wp-rre-serif font-extrabold text-[clamp(10px,0.86cqw,16px)] tracking-[0.03em] text-[#1A1004] truncate">
          VERIFICATION INSPECTION
        </span>
      </div>

      <aside
        style={{ left: "1.8%", top: "43.2%", width: "19.6%", height: "29.4%" }}
        className="absolute z-20 px-[0.22cqw] py-[0.18cqw] flex flex-col justify-between gap-[0.16cqw] overflow-hidden"
      >
        {verifyState.inspections.map((row) => {
          const lamp = mapVerifyStatusToLamp(row.status);
          const isOutstanding = row.id === "insp-out";
          return (
            <button
              key={row.id}
              type="button"
              onClick={() => handleCycleInspection(row.id)}
              title={`${row.label}: ${row.status} (click to cycle status)`}
              className="wp-rre-s03-reg-row w-full flex-1 rounded-[4px] px-[0.3cqw] flex items-center gap-[0.26cqw] text-left cursor-pointer transition-all"
            >
              <img
                src={`/assets/records-review/lamps/lamp-${lamp}.png?v=${LAMP_V}`}
                alt={row.status}
                draggable={false}
                className={`wp-rre-lamp wp-rre-lamp-${lamp} w-[1.35cqw] h-[1.35cqw] shrink-0`}
              />
              {renderInspectionIcon(row.iconKey)}
              <span className="wp-rre-serif font-extrabold text-[clamp(10px,0.84cqw,15.5px)] text-[#1A1004] truncate flex-1 leading-none">
                {row.label}
              </span>
              {isOutstanding && metrics.openExceptionsCount > 0 ? (
                <span className="px-[0.3cqw] py-[0.04cqw] rounded-full bg-[#B45309] text-[#FFFBEB] font-mono font-bold text-[clamp(9px,0.72cqw,13px)] leading-none shrink-0">
                  {metrics.openExceptionsCount}
                </span>
              ) : row.status === "verified" || row.status === "updated" ? (
                <Check className="w-[0.95cqw] h-[0.95cqw] text-[#15803D] stroke-[3] shrink-0" />
              ) : (
                <AlertCircle className="w-[0.95cqw] h-[0.95cqw] text-[#B45309] shrink-0" />
              )}
            </button>
          );
        })}
      </aside>

      {/* ── LOWER-LEFT: INDICATOR KEY (5 FRESNEL LAMPS) ── */}
      <div
        style={{ left: "4.8%", top: "74.2%", width: "13.6%", height: "2.8%" }}
        className="pointer-events-none absolute z-20 flex items-center justify-center text-center"
      >
        <span className="wp-rre-serif font-extrabold text-[clamp(10px,0.86cqw,16px)] tracking-[0.05em] text-[#1A1004]">
          INDICATOR KEY
        </span>
      </div>

      <div
        style={{ left: "1.6%", top: "77.6%", width: "20.2%", height: "10.6%" }}
        className="pointer-events-none absolute z-20 grid grid-cols-5 gap-[0.08cqw] items-center px-[0.14cqw]"
      >
        {VERIFY_INDICATOR_KEY.map((item) => (
          <div key={item.status} className="flex flex-col items-center justify-center text-center">
            <img
              src={`/assets/records-review/lamps/lamp-${item.lamp}.png?v=${LAMP_V}`}
              alt={item.title}
              draggable={false}
              className={`wp-rre-lamp wp-rre-lamp-${item.lamp} w-[1.68cqw] h-[1.68cqw] shrink-0`}
            />
            <span className="text-[clamp(7.5px,0.58cqw,11px)] font-extrabold leading-[1.04] text-[#1A1004] mt-[0.1cqw]">
              {item.title}
            </span>
          </div>
        ))}
      </div>

      {/* ── CENTER TOP NAVY BANNER ("Advocate Verification Station") ── */}
      <div
        style={{ left: "34.4%", top: "22.8%", width: "39.0%", height: "7.4%" }}
        className="pointer-events-none absolute z-20 flex flex-col items-center justify-center text-center px-[0.35cqw]"
      >
        <div className="wp-rre-serif font-bold text-[clamp(17px,1.62cqw,31px)] text-[#FFF3D1] leading-none drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]">
          Advocate Verification Station
        </div>
        <div className="text-[clamp(9px,0.72cqw,13.5px)] tracking-[0.13em] text-[#E6C983] uppercase font-semibold mt-[0.18cqw] leading-none">
          QUALITY CONTROL · VALIDATE · RESOLVE EXCEPTIONS · APPROVE
        </div>
      </div>

      {/* ── TOP-RIGHT REVIEW ID BARCODE PLAQUE ── */}
      <div
        style={{ left: "79.4%", top: "23.4%", width: "19.0%", height: "5.4%" }}
        className="pointer-events-none absolute z-20 flex items-center justify-between px-[0.55cqw]"
      >
        <span className="wp-rre-serif font-extrabold text-[clamp(10.5px,0.88cqw,16.5px)] text-[#1A1004] truncate">
          Review ID: {verifyState.reviewId}
        </span>
        <div aria-hidden="true" className="flex items-stretch gap-[1.5px] h-[52%] opacity-80 shrink-0">
          {[2, 1, 3, 1, 2, 1, 2, 3, 1, 2, 1].map((w, i) => (
            <span key={i} style={{ width: `${w}px` }} className="bg-[#1A1004]" />
          ))}
        </div>
      </div>

      {/* ── UPPER-MIDDLE MODULE 2: VERIFICATION SUMMARY ── */}
      <div
        style={{ left: "43.4%", top: "32.2%", width: "14.8%", height: "2.8%" }}
        className="pointer-events-none absolute z-20 flex items-center justify-center text-center"
      >
        <span className="wp-rre-serif font-extrabold text-[clamp(9.5px,0.82cqw,15px)] tracking-[0.03em] text-[#1A1004] truncate">
          VERIFICATION SUMMARY
        </span>
      </div>

      <section
        style={{ left: "43.2%", top: "35.6%", width: "15.2%", height: "13.6%" }}
        className="absolute z-20 px-[0.42cqw] py-[0.26cqw] flex flex-col justify-between text-[#1A1004] text-[clamp(10px,0.82cqw,15px)] font-bold"
      >
        <div className="flex items-center gap-[0.28cqw] border-b border-[#8C6D3B]/20 pb-[0.12cqw]">
          <CheckCircle2 className="w-[1.08cqw] h-[1.08cqw] text-[#15803D] fill-[#DCFCE7] shrink-0" />
          <span className="truncate">{metrics.verifiedCount} Items Verified</span>
        </div>
        <div className="flex items-center gap-[0.28cqw] border-b border-[#8C6D3B]/20 pb-[0.12cqw]">
          <AlertCircle className="w-[1.08cqw] h-[1.08cqw] text-[#B45309] fill-[#FEF3C7] shrink-0" />
          <span className="truncate">{metrics.clarifyCount} Require Clarification</span>
        </div>
        <div className="flex items-center gap-[0.28cqw] border-b border-[#8C6D3B]/20 pb-[0.12cqw]">
          <XCircle className="w-[1.08cqw] h-[1.08cqw] text-[#B91C1C] fill-[#FEE2E2] shrink-0" />
          <span className="truncate">{metrics.unsupportedCount} Unsupported</span>
        </div>
        <div className="flex items-center gap-[0.28cqw]">
          <FileText className="w-[1.02cqw] h-[1.02cqw] text-[#35230C] shrink-0" />
          <span className="truncate">{metrics.totalChecks} Total Checks</span>
        </div>
      </section>

      {/* ── UPPER-MIDDLE MODULE 3: NEW RECORDS RECEIVED DURING REVIEW ALERT ── */}
      <section
        style={{ left: "60.4%", top: "33.0%", width: "15.2%", height: "16.2%" }}
        className="absolute z-20 px-[0.5cqw] py-[0.4cqw] flex flex-col justify-between text-[#FFF4D4] overflow-hidden"
      >
        <div className="flex items-center gap-[0.35cqw]">
          <FolderOpen className="w-[1.5cqw] h-[1.5cqw] text-[#FBBF24] shrink-0" />
          <div className="wp-rre-serif font-extrabold text-[clamp(10.5px,0.86cqw,16px)] leading-[1.12] text-[#FDE68A]">
            New Records Received
            <br />
            During Review
          </div>
        </div>

        <p className="text-[clamp(9.5px,0.76cqw,14px)] text-[#E2E8F0] leading-[1.24]">
          {verifyState.newRecordsResolution === "incorporated"
            ? "Latest student vault records re-scanned & incorporated."
            : verifyState.newRecordsResolution === "completed_with_limitation"
            ? "Scope limitation documented in audit trail."
            : `Latest vault record synced ${latestUploadDate} (${bundle?.summary.totalDocuments ?? 0} total).`}
        </p>

        <div className="grid grid-cols-2 gap-[0.28cqw] shrink-0">
          <button
            type="button"
            onClick={handleIncorporateRecords}
            className={`py-[0.22cqw] px-[0.2cqw] rounded-[4px] font-bold text-[clamp(9.5px,0.74cqw,13.5px)] cursor-pointer transition-all ${
              verifyState.newRecordsResolution === "incorporated"
                ? "bg-[#15803D] text-white ring-1 ring-[#86EFAC]"
                : "bg-[#1E8A3B] hover:bg-[#197431] text-[#FFFDF5]"
            }`}
          >
            Incorporate
          </button>
          <button
            type="button"
            onClick={handleCompleteWithLimitation}
            className={`py-[0.16cqw] px-[0.18cqw] rounded-[4px] border font-bold text-[clamp(8.5px,0.68cqw,12.5px)] leading-[1.06] cursor-pointer transition-all ${
              verifyState.newRecordsResolution === "completed_with_limitation"
                ? "bg-[#FEF3C7] border-[#F59E0B] text-[#451A03]"
                : "bg-[#F5E7C8] hover:bg-[#FFF5DC] border-[#C5A059] text-[#1A1004]"
            }`}
          >
            Complete
            <br />
            w/ Limitation
          </button>
        </div>
      </section>

      {/* ── UPPER-RIGHT MODULE 4: REVIEW RECORD & AUDIT TRAIL ── */}
      <div
        style={{ left: "79.2%", top: "31.8%", width: "17.6%", height: "3.0%" }}
        className="pointer-events-none absolute z-20 flex items-center justify-center text-center"
      >
        <span className="wp-rre-serif font-extrabold text-[clamp(9.5px,0.82cqw,15px)] tracking-[0.03em] text-[#1A1004] truncate">
          REVIEW RECORD &amp; AUDIT TRAIL
        </span>
      </div>

      <section
        style={{ left: "78.6%", top: "35.6%", width: "19.2%", height: "15.8%" }}
        className="absolute z-20 px-[0.45cqw] py-[0.24cqw] flex flex-col justify-between text-[clamp(9.5px,0.76cqw,14px)] text-[#1A1004]"
      >
        {[
          {
            icon: Settings,
            label: "Prepared (AI):",
            val: formatShortAuditDate(session?.createdAt),
          },
          {
            icon: UserCheck,
            label: "Reviewed by:",
            val: `${session?.lastEditedByName || session?.startedByName || defaultApprover} (Advocate)`,
          },
          {
            icon: Award,
            label: "Approved by:",
            val: verifyState.approved ? verifyState.approvedByName : "Pending Seal",
          },
          {
            icon: FileText,
            label: "Source Versions:",
            val: buildSourceVersionSummary(bundle),
          },
          {
            icon: ClipboardCheck,
            label: "Review ID:",
            val: verifyState.reviewId,
          },
          {
            icon: History,
            label: "Revision History:",
            val: `${revisionCount} ${revisionCount === 1 ? "Revision" : "Revisions"}`,
          },
        ].map((row) => {
          const Icon = row.icon;
          return (
            <div key={row.label} className="flex items-center gap-[0.24cqw] truncate">
              <Icon className="w-[0.88cqw] h-[0.88cqw] text-[#4E3514] shrink-0" />
              <strong className="wp-rre-serif shrink-0">{row.label}</strong>
              <span className="truncate font-medium text-[#2B1B08]">{row.val}</span>
            </div>
          );
        })}
      </section>

      {/* ── LOWER-LEFT TRAY: EXCEPTIONS (N) ── */}
      <div
        style={{ left: "25.8%", top: "51.2%", width: "13.2%", height: "3.0%" }}
        className="pointer-events-none absolute z-20 flex items-center justify-center text-center"
      >
        <span className="wp-rre-serif font-extrabold text-[clamp(10px,0.88cqw,16.5px)] tracking-[0.04em] text-[#1A1004]">
          EXCEPTIONS ({metrics.openExceptionsCount})
        </span>
      </div>

      <section
        data-crofty-target="rre-s08-exceptions"
        style={{ left: "23.8%", top: "56.2%", width: "16.8%", height: "23.6%" }}
        className="wp-rre-dark-scroll absolute z-20 overflow-y-auto px-[0.22cqw] py-[0.18cqw] flex flex-col gap-[0.24cqw]"
      >
        {verifyState.exceptions.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center text-[#E6D5B0] p-2 gap-1">
            <CheckCircle2 className="w-[1.6cqw] h-[1.6cqw] text-[#6EE7B7]" />
            <span className="text-[clamp(10.5px,0.84cqw,15px)] font-bold">
              All Exceptions Cleared
            </span>
          </div>
        ) : (
          verifyState.exceptions.map((ex) => {
            const isResolved = ex.severity === "resolved";
            const isUnsup = ex.severity === "unsupported";
            return (
              <button
                key={ex.id}
                type="button"
                onClick={() => handleCycleException(ex.id)}
                title="Click to cycle: Unsupported -> Clarify -> Resolved"
                className={`w-full shrink-0 rounded-[4px] px-[0.3cqw] py-[0.24cqw] flex items-center gap-[0.26cqw] text-left cursor-pointer transition-all ${
                  isResolved
                    ? "bg-[#DDECC6]/90 border border-[#4D7C0F] opacity-85"
                    : "wp-rre-s03-reg-row hover:brightness-105"
                }`}
              >
                {isResolved ? (
                  <CheckCircle2 className="w-[1.18cqw] h-[1.18cqw] text-[#15803D] fill-[#DCFCE7] shrink-0" />
                ) : isUnsup ? (
                  <XCircle className="w-[1.18cqw] h-[1.18cqw] text-[#B91C1C] fill-[#FEE2E2] shrink-0" />
                ) : (
                  <AlertCircle className="w-[1.18cqw] h-[1.18cqw] text-[#B45309] fill-[#FEF3C7] shrink-0" />
                )}
                <span className="px-[0.22cqw] py-[0.04cqw] rounded bg-[#3E280D] text-[#FFE8A3] font-mono font-bold text-[clamp(8.5px,0.68cqw,12.5px)] shrink-0">
                  {ex.code}
                </span>
                <div className="flex-1 min-w-0 leading-[1.1]">
                  <div
                    className={`wp-rre-serif font-extrabold text-[clamp(10px,0.8cqw,15px)] text-[#191004] truncate ${
                      isResolved ? "line-through opacity-75" : ""
                    }`}
                  >
                    {ex.title}
                  </div>
                  <div className="text-[clamp(8.5px,0.68cqw,12.5px)] font-medium text-[#3B260A] truncate">
                    {isResolved ? "Resolved" : ex.note}
                  </div>
                </div>
                <ChevronRight className="w-[0.82cqw] h-[0.82cqw] text-[#3B260A] shrink-0" />
              </button>
            );
          })
        )}
      </section>

      {/* ── LOWER-CENTER CLIPBOARD: 8-ITEM REVIEW VERIFICATION CHECKLIST ── */}
      <section
        data-crofty-target="rre-s08-checklist"
        style={{ left: "42.6%", top: "53.6%", width: "22.0%", height: "32.2%" }}
        className="absolute z-20 px-[0.65cqw] py-[0.35cqw] text-[#1A1004] flex flex-col justify-between overflow-hidden"
      >
        <div className="text-center border-b border-[#7C5A25]/45 pb-[0.22cqw] shrink-0">
          <span className="wp-rre-serif font-extrabold text-[clamp(11.5px,1.0cqw,18.5px)] tracking-[0.04em] text-[#1A1004]">
            REVIEW VERIFICATION
          </span>
        </div>

        <div className="flex-1 flex flex-col justify-between py-[0.25cqw] gap-[0.14cqw]">
          {verifyState.checklist.map((chk) => (
            <button
              key={chk.id}
              type="button"
              onClick={() => handleToggleChecklist(chk.id)}
              className="w-full flex items-center gap-[0.38cqw] text-left hover:bg-[#FFF9EB]/60 rounded px-[0.2cqw] py-[0.08cqw] cursor-pointer transition-colors"
            >
              <span
                className={`w-[1.08cqw] h-[1.08cqw] rounded-[3px] border flex items-center justify-center shrink-0 transition-colors ${
                  chk.checked
                    ? "bg-[#15803D] border-[#14532D] text-white"
                    : "bg-[#FFFBEB] border-[#B45309] text-transparent"
                }`}
              >
                <Check className="w-[0.78cqw] h-[0.78cqw] stroke-[3]" />
              </span>
              <span className="wp-rre-serif font-bold text-[clamp(10px,0.82cqw,15px)] leading-[1.16] text-[#1A1004]">
                {chk.label}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* ── GAUGE + MECHANICAL "WAYPOINT SEAL OF REVIEW" PRESS + SIGNED CERTIFICATE ── */}
      <AdvocateVerifySealStation
        coords={GAUGE_SEAL_COORDS}
        scorePct={metrics.scorePct}
        needleAngleDeg={metrics.needleAngleDeg}
        reviewId={verifyState.reviewId}
        approved={verifyState.approved}
        approvedByName={verifyState.approvedByName}
        approvedAt={verifyState.approvedAt}
        isEmbossing={isEmbossing}
        onTriggerSealPress={() => triggerSealApproval(false)}
        onChangeApproverName={(name, commit) => {
          const next = { ...verifyState, approvedByName: name };
          if (commit) commitState(next);
          else setVerifyState(next);
        }}
      />

      {/* ── BOTTOM MAHOGANY DESK COMMAND BAR ── */}
      <button
        type="button"
        onClick={() => onSelectStep(7)}
        style={{ left: "18.2%", top: "90.0%", width: "12.2%", height: "7.4%" }}
        className="absolute z-20 rounded-full flex items-center justify-center px-[0.4cqw] hover:brightness-110 active:scale-[0.98] cursor-pointer transition-all"
      >
        <span className="wp-rre-serif font-extrabold text-[clamp(11px,0.92cqw,17px)] leading-[1.06] text-[#1A1004] text-center drop-shadow-[0_1px_0_rgba(255,245,214,0.6)]">
          « Back:
          <br />
          Findings
        </span>
      </button>

      <button
        type="button"
        data-crofty-target="rre-s08-approve"
        disabled={isSaving}
        onClick={() => triggerSealApproval(true)}
        style={{ left: "32.4%", top: "89.2%", width: "35.2%", height: "8.8%" }}
        className="wp-rre-begin-btn absolute z-20 rounded-full flex items-center justify-center gap-[0.55cqw] px-[1.0cqw] cursor-pointer transition-all active:scale-[0.99]"
      >
        <span className="w-[1.85cqw] h-[1.85cqw] rounded-full border-[2px] border-[#FFF9E4] flex items-center justify-center shrink-0">
          <Check className="w-[1.2cqw] h-[1.2cqw] text-[#FFF9E4] stroke-[3]" />
        </span>
        <span className="wp-rre-serif font-extrabold text-[clamp(15px,1.48cqw,28px)] tracking-[0.06em] text-[#FFF9E4] drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)] truncate">
          APPROVE RECORDS REVIEW
        </span>
      </button>

      <button
        type="button"
        onClick={() => onSelectStep(9)}
        style={{ left: "70.0%", top: "90.0%", width: "12.4%", height: "7.4%" }}
        className="absolute z-20 rounded-full flex items-center justify-center gap-[0.25cqw] px-[0.4cqw] hover:brightness-110 active:scale-[0.98] cursor-pointer transition-all"
      >
        <span className="wp-rre-serif font-extrabold text-[clamp(11px,0.92cqw,17px)] leading-[1.06] text-[#1A1004] text-center drop-shadow-[0_1px_0_rgba(255,245,214,0.6)]">
          Next:
          <br />
          Finalize
        </span>
        <ChevronRight className="w-[1.05cqw] h-[1.05cqw] text-[#1A1004] stroke-[2.5] shrink-0" />
      </button>
    </>
  );
}
