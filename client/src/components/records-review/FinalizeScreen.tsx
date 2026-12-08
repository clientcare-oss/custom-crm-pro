import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  FileCheck2,
  FileText,
  FolderArchive,
  FolderOpen,
  Layers,
  Lock,
  MailWarning,
  School,
  UserCheck,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import type { PreparedStudentRecordsBundle } from "../../../../server/services/recordsReviewBundle";
import { computeAgeFromDob, type RreStudentProfileData } from "./studentProfileSections";
import {
  buildInitialStep9FinalizeState,
  compileReviewPackageSummary,
  FINALIZE_INDICATOR_KEY,
  RELEASE_CONTROL_DEFS,
  type FinalizeDeliverableItem,
  type ReleaseRouteId,
  type Step9FinalizeState,
} from "./finalizeData";
import { FinalizePackageModal } from "./FinalizePackageModal";

const LAMP_V = "20261208-unified4k";

const CHUTE_GEOMETRY: Array<{ id: ReleaseRouteId; left: string; width: string }> = [
  { id: "case_records", left: "29.0%", width: "8.6%" },
  { id: "parent_portal", left: "38.7%", width: "8.6%" },
  { id: "blueprint_call", left: "48.5%", width: "8.6%" },
  { id: "follow_up_tasks", left: "58.1%", width: "8.6%" },
  { id: "case_compass", left: "67.6%", width: "8.5%" },
];

const BARCODE_WEIGHTS = [2, 1, 3, 1, 2, 2, 1, 3, 2, 1, 2, 3, 1, 2, 1, 3, 2, 1, 2, 2, 1, 3, 1, 2];

function renderDeliverableIcon(iconKey: FinalizeDeliverableItem["iconKey"]) {
  const cls = "w-[1.02cqw] h-[1.02cqw] text-[#2A1906] shrink-0";
  switch (iconKey) {
    case "comprehensive":
      return <FileText className={cls} />;
    case "parent_summary":
      return <Users className={cls} />;
    case "profile":
      return <FolderArchive className={cls} />;
    case "concerns":
      return <UserCheck className={cls} />;
    case "recommendations":
      return <Compass className={cls} />;
    case "evidence":
      return <Lock className={cls} />;
    default:
      return <MailWarning className={cls} />;
  }
}

function renderRouteIcon(id: ReleaseRouteId, sizeClass = "w-[1.18cqw] h-[1.18cqw]") {
  const cls = `${sizeClass} text-[#1F1304] shrink-0`;
  switch (id) {
    case "case_records":
      return <FolderOpen className={cls} />;
    case "parent_portal":
      return <Users className={cls} />;
    case "blueprint_call":
      return <Compass className={cls} />;
    case "follow_up_tasks":
      return <ClipboardCheck className={cls} />;
    case "case_compass":
      return <Layers className={cls} />;
  }
}

interface FinalizeScreenProps {
  studentId: number;
  student: RreStudentProfileData | undefined;
  session: {
    status?: string | null;
    startedByName?: string | null;
    lastEditedByName?: string | null;
    stepDataJson?: string | null;
  } | null | undefined;
  bundle: PreparedStudentRecordsBundle | undefined;
  isSaving: boolean;
  onSelectStep: (step: number) => void;
  onSaveStep9Finalize: (state: Step9FinalizeState, markCompleted: boolean) => void;
  onOpenBlueprintCall: () => void;
  serverApproved?: boolean;
  onExecuteFinalDispatch?: (releases: Record<ReleaseRouteId, boolean>) => Promise<boolean>;
}

/**
 * PG-056-S09 · Records Review Engine → 09 Finalize ("Records Review Finalization Station")
 * Renders cleanly below the untouched permanent 4K top header & 9 wide brass ovals.
 */
export function FinalizeScreen({
  studentId,
  student,
  session,
  bundle,
  isSaving,
  onSelectStep,
  onSaveStep9Finalize,
  onOpenBlueprintCall,
  serverApproved,
  onExecuteFinalDispatch,
}: FinalizeScreenProps) {
  const { user } = useAuth();
  const advocateName = user?.name?.trim() || "Byron Honea";
  const hydratedSigRef = useRef<string>("");
  const [finalizeState, setFinalizeState] = useState<Step9FinalizeState>(() =>
    buildInitialStep9FinalizeState(null, null, studentId)
  );
  const [parsedStepRoot, setParsedStepRoot] = useState<Record<string, unknown> | null>(null);
  const [packageModalOpen, setPackageModalOpen] = useState(false);
  const [isSealing, setIsSealing] = useState(false);

  const photoQuery = trpc.studentPhotos.get.useQuery(
    { studentContactId: studentId },
    { enabled: studentId > 0 }
  );

  useEffect(() => {
    const sig = `${studentId}:${session?.stepDataJson ?? ""}`;
    if (hydratedSigRef.current === sig) return;
    hydratedSigRef.current = sig;

    let root: Record<string, unknown> | null = null;
    try {
      root = session?.stepDataJson ? JSON.parse(session.stepDataJson) : null;
    } catch {
      root = null;
    }
    setParsedStepRoot(root);
    setFinalizeState(
      buildInitialStep9FinalizeState(root?.step_9_finalize ?? null, root, studentId)
    );
  }, [studentId, session?.stepDataJson]);

  const studentFullName = student?.fullName || `Student #${studentId}`;
  const computedAge = computeAgeFromDob(student?.dateOfBirth || "");
  const initials = studentFullName
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const packageSummary = useMemo(
    () => compileReviewPackageSummary(studentFullName, studentId, parsedStepRoot, bundle),
    [studentFullName, studentId, parsedStepRoot, bundle]
  );

  const includedDeliverablesCount = useMemo(
    () => finalizeState.deliverables.filter((d) => d.included).length,
    [finalizeState.deliverables]
  );

  const activeRoutesCount = useMemo(
    () => Object.values(finalizeState.releases).filter(Boolean).length,
    [finalizeState.releases]
  );

  const isHumanApproved = serverApproved ?? packageSummary.approved;

  const summaryChecks = useMemo(
    () => [
      { label: "Records Review Completed", ok: packageSummary.totalVaultDocs > 0 || packageSummary.findingsCount > 0 },
      {
        label: "Human Advocate Verified (Station 08)",
        ok: isHumanApproved,
      },
      { label: "Recommendations Ready", ok: packageSummary.findingsCount > 0 },
      { label: "Deliverables Prepared", ok: includedDeliverablesCount > 0 },
      { label: "Routing Selections Confirmed", ok: activeRoutesCount > 0 },
      { label: "Pending Case Compass Draft Queued", ok: finalizeState.releases.case_compass },
      { label: "Blueprint Call Package Ready", ok: finalizeState.releases.blueprint_call },
    ],
    [
      isHumanApproved,
      packageSummary.totalVaultDocs,
      packageSummary.findingsCount,
      includedDeliverablesCount,
      activeRoutesCount,
      finalizeState.releases.case_compass,
      finalizeState.releases.blueprint_call,
    ]
  );

  const commitDraft = (next: Step9FinalizeState, markCompleted = false) => {
    const stamped: Step9FinalizeState = {
      ...next,
      updatedAt: new Date().toISOString(),
    };
    setFinalizeState(stamped);
    onSaveStep9Finalize(stamped, markCompleted);
  };

  const handleToggleDeliverable = (id: string) => {
    const nextDeliverables = finalizeState.deliverables.map((d) =>
      d.id === id ? { ...d, included: !d.included } : d
    );
    commitDraft({ ...finalizeState, deliverables: nextDeliverables }, false);
  };

  const handleToggleRelease = (routeId: ReleaseRouteId) => {
    const nextVal = !finalizeState.releases[routeId];
    commitDraft(
      {
        ...finalizeState,
        releases: { ...finalizeState.releases, [routeId]: nextVal },
      },
      false
    );
  };

  const handleFinalizeReview = async () => {
    if (includedDeliverablesCount === 0) {
      toast.error("Select at least one deliverable before finalizing the Records Review.");
      return;
    }
    if (!isHumanApproved) {
      toast.error(
        "Complete human advocate approval on Station 08 before finalizing and locking this Records Review."
      );
      return;
    }

    if (onExecuteFinalDispatch) {
      const ok = await onExecuteFinalDispatch(finalizeState.releases);
      if (!ok) return;
    }

    setIsSealing(true);
    window.setTimeout(() => setIsSealing(false), 620);

    const next: Step9FinalizeState = {
      ...finalizeState,
      finalized: true,
      finalizedAt: new Date().toISOString(),
      finalizedByName: advocateName,
    };
    commitDraft(next, true);
    toast.success(
      `Records Review ${next.reviewId} finalized & locked (${includedDeliverablesCount} deliverables · ${activeRoutesCount} release routes).`
    );
  };

  const isCompleted = finalizeState.finalized || session?.status === "completed";

  return (
    <>
      {/* ── TOP-LEFT STUDENT IDENTITY CARD ── */}
      <div
        style={{ left: "2.3%", top: "22.3%", width: "19.3%", height: "14.1%" }}
        className="absolute z-20 flex items-center gap-[0.48cqw] px-[0.46cqw] py-[0.26cqw] text-[#1A1004] overflow-hidden"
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
          <div className="wp-rre-serif font-extrabold text-[clamp(12px,1.12cqw,20px)] text-[#1A1004] truncate">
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

      {/* ── MIDDLE-LEFT: DELIVERABLES (7 CHECKLIST ITEMS) ── */}
      <div
        style={{ left: "4.9%", top: "38.6%", width: "14.3%", height: "2.9%" }}
        className="pointer-events-none absolute z-20 flex items-center justify-center text-center"
      >
        <span className="wp-rre-serif font-extrabold text-[clamp(10px,0.88cqw,16px)] tracking-[0.05em] text-[#1A1004] truncate">
          DELIVERABLES
        </span>
      </div>

      <aside
        style={{ left: "2.1%", top: "42.1%", width: "19.6%", height: "25.0%" }}
        className="absolute z-20 px-[0.22cqw] py-[0.16cqw] flex flex-col justify-between gap-[0.14cqw] overflow-hidden"
      >
        {finalizeState.deliverables.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => handleToggleDeliverable(item.id)}
            title={`${item.label} — ${item.included ? "Included in release package" : "Excluded (click to include)"}`}
            className={`wp-rre-s03-reg-row w-full flex-1 rounded-[4px] px-[0.34cqw] flex items-center gap-[0.28cqw] text-left cursor-pointer transition-all ${
              item.included ? "opacity-100" : "opacity-55 grayscale-[35%]"
            }`}
          >
            {renderDeliverableIcon(item.iconKey)}
            <span className="wp-rre-serif font-extrabold text-[clamp(9.5px,0.76cqw,14.5px)] text-[#1A1004] truncate flex-1 leading-none">
              {item.label}
            </span>
            <span
              className={`w-[1.12cqw] h-[1.12cqw] rounded-full flex items-center justify-center shrink-0 border transition-colors ${
                item.included
                  ? "bg-emerald-600 border-emerald-300 text-white shadow-[0_0_6px_rgba(16,185,129,0.75)]"
                  : "bg-[#3C2D18]/45 border-[#6F5328] text-transparent"
              }`}
            >
              <Check className="w-[0.72cqw] h-[0.72cqw] stroke-[3.2]" />
            </span>
          </button>
        ))}
      </aside>

      {/* ── BOTTOM-LEFT: INDICATOR KEY ── */}
      <div
        style={{ left: "4.5%", top: "70.1%", width: "15.1%", height: "2.8%" }}
        className="pointer-events-none absolute z-20 flex items-center justify-center text-center"
      >
        <span className="wp-rre-serif font-extrabold text-[clamp(10px,0.85cqw,15.5px)] tracking-[0.04em] text-[#1A1004]">
          INDICATOR KEY
        </span>
      </div>

      <div
        style={{ left: "2.4%", top: "73.7%", width: "19.2%", height: "10.7%" }}
        className="absolute z-20 px-[0.22cqw] py-[0.18cqw] grid grid-cols-5 gap-[0.1cqw] items-center"
      >
        {FINALIZE_INDICATOR_KEY.map((item) => (
          <div
            key={item.lamp}
            className="flex flex-col items-center justify-start text-center h-full pt-[0.12cqw]"
          >
            <img
              src={`/assets/records-review/lamps/lamp-${item.lamp}.png?v=${LAMP_V}`}
              alt={item.title}
              draggable={false}
              className={`wp-rre-lamp wp-rre-lamp-${item.lamp} w-[1.6cqw] h-[1.6cqw] shrink-0`}
            />
            <span className="mt-[0.14cqw] text-[clamp(7.5px,0.56cqw,10.5px)] font-bold text-[#1A1004] leading-[1.08] line-clamp-2">
              {item.title}
            </span>
          </div>
        ))}
      </div>

      {/* ── CENTER UPPER: STATION TITLE BANNER ── */}
      <div
        style={{ left: "31.3%", top: "21.8%", width: "40.3%", height: "7.0%" }}
        className="pointer-events-none absolute z-20 flex flex-col items-center justify-center text-center px-[0.6cqw]"
      >
        <h1 className="wp-rre-serif font-bold text-[clamp(14px,1.72cqw,32px)] tracking-[0.015em] text-[#FFF1C4] drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)] leading-[1.05] truncate">
          Records Review Finalization Station
        </h1>
        <p className="text-[clamp(8.5px,0.68cqw,13px)] uppercase tracking-[0.14em] text-[#D8C18B] font-semibold leading-none mt-[0.2cqw] truncate">
          ASSEMBLE · PACKAGE · ROUTE · RELEASE · PREPARE BLUEPRINT
        </p>
      </div>

      {/* ── CENTER LEFT: 3D NAVY LEATHER PORTFOLIO BOOK (CLICKABLE PREVIEW) ── */}
      <button
        type="button"
        onClick={() => setPackageModalOpen(true)}
        style={{ left: "23.6%", top: "30.8%", width: "16.5%", height: "36.2%" }}
        title="Click to inspect & print the compiled Comprehensive Records Review Package"
        className="group absolute z-20 cursor-pointer text-center rounded-[6px] focus:outline-none hover:brightness-110 transition-all"
      >
        {/* Gold embossed title below compass rose */}
        <div
          style={{ left: "24%", top: "44.2%", width: "69%", height: "17.2%" }}
          className="absolute flex flex-col items-center justify-center px-[0.2cqw]"
        >
          <span className="wp-rre-serif font-extrabold text-[clamp(11px,1.1cqw,20px)] tracking-[0.08em] text-[#F5D688] drop-shadow-[0_2px_3px_rgba(0,0,0,0.95)] leading-[1.05]">
            WAYPOINT
          </span>
          <span className="wp-rre-serif font-bold text-[clamp(9.5px,0.88cqw,16px)] tracking-[0.04em] text-[#E6C270] drop-shadow-[0_2px_3px_rgba(0,0,0,0.95)] leading-[1.1] mt-[0.1cqw]">
            RECORDS REVIEW
          </span>
        </div>

        {/* Engraved Student Name on the brass cover nameplate */}
        <div
          style={{ left: "29%", top: "63.3%", width: "61%", height: "11.8%" }}
          className="absolute flex items-center justify-center px-[0.3cqw]"
        >
          <span className="wp-rre-serif font-extrabold text-[clamp(10px,0.94cqw,18px)] text-[#1E1204] truncate">
            {studentFullName}
          </span>
        </div>

        {/* Subtle interactive preview cue */}
        <div
          style={{ left: "26%", top: "79%", width: "66%", height: "11%" }}
          className="absolute flex items-center justify-center"
        >
          <span className="inline-flex items-center gap-[0.2cqw] px-[0.42cqw] py-[0.12cqw] rounded-full bg-[#07162B]/80 border border-[#C5A059]/60 text-[clamp(8px,0.62cqw,11.5px)] font-semibold text-[#FFE394] opacity-85 group-hover:opacity-100 group-hover:border-[#FFE394] transition-all">
            <FileCheck2 className="w-[0.72cqw] h-[0.72cqw]" />
            Inspect Package
          </span>
        </div>
      </button>

      {/* ── CENTER: FINALIZATION SUMMARY PARCHMENT ── */}
      <section
        style={{ left: "42.1%", top: "31.4%", width: "17.7%", height: "26.2%" }}
        className="absolute z-20 px-[0.55cqw] py-[0.38cqw] flex flex-col justify-between text-[#1A1004] overflow-hidden"
      >
        <div className="border-b border-[#9E7B42]/65 pb-[0.2cqw] text-center">
          <h2 className="wp-rre-serif font-extrabold text-[clamp(10.5px,0.94cqw,17.5px)] tracking-[0.03em] text-[#1A1004] leading-none">
            FINALIZATION SUMMARY
          </h2>
        </div>

        <ul className="flex-1 flex flex-col justify-between py-[0.22cqw] gap-[0.1cqw]">
          {summaryChecks.map((row) => (
            <li
              key={row.label}
              className="flex items-center gap-[0.3cqw] border-b border-[#B79458]/35 last:border-b-0 pb-[0.12cqw] last:pb-0"
            >
              <CheckCircle2
                className={`w-[0.95cqw] h-[0.95cqw] shrink-0 ${
                  row.ok ? "text-emerald-700" : "text-amber-600"
                }`}
              />
              <span className="text-[clamp(9px,0.72cqw,13.5px)] font-bold text-[#1E1306] truncate leading-tight">
                {row.label}
              </span>
            </li>
          ))}
        </ul>
      </section>

      {/* ── CENTER LOWER BRASS PLATE: REVIEW ID + BARCODE ── */}
      <div
        style={{ left: "44.3%", top: "58.3%", width: "13.9%", height: "7.1%" }}
        className="pointer-events-none absolute z-20 flex flex-col items-center justify-center px-[0.4cqw] py-[0.14cqw] text-[#1A1004]"
      >
        <span className="wp-rre-serif font-extrabold text-[clamp(8.5px,0.68cqw,12.5px)] tracking-[0.08em] text-[#2A1906] leading-none">
          REVIEW ID
        </span>
        <span className="wp-rre-serif font-extrabold text-[clamp(11px,1.02cqw,19px)] tracking-[0.03em] text-[#140B02] leading-tight mt-[0.08cqw]">
          {finalizeState.reviewId}
        </span>
        <div
          className="mt-[0.1cqw] h-[0.72cqw] w-[72%] flex items-stretch justify-center gap-[1.5px] opacity-85"
          aria-hidden="true"
        >
          {BARCODE_WEIGHTS.map((w, idx) => (
            <span
              key={idx}
              style={{ width: `${w * 1.4}px` }}
              className="bg-[#1C1206] h-full rounded-[0.5px]"
            />
          ))}
        </div>
      </div>

      {/* ── CENTER RIGHT: BLUEPRINT PREPARATION HEADER + EMERALD READY PILL ── */}
      <div
        style={{ left: "62.6%", top: "31.3%", width: "16.1%", height: "3.1%" }}
        className="pointer-events-none absolute z-20 flex items-center justify-center text-center"
      >
        <span className="wp-rre-serif font-extrabold text-[clamp(10px,0.84cqw,15.5px)] tracking-[0.04em] text-[#1A1004] truncate">
          BLUEPRINT PREPARATION
        </span>
      </div>

      <button
        type="button"
        onClick={onOpenBlueprintCall}
        style={{ left: "62.5%", top: "59.6%", width: "16.2%", height: "5.5%" }}
        title="Open Blueprint Call Workspace (PG-043-BLP)"
        className="absolute z-20 flex items-center justify-center gap-[0.38cqw] rounded-full cursor-pointer hover:brightness-115 active:scale-[0.99] transition-all px-[0.5cqw]"
      >
        <span
          className={`w-[0.78cqw] h-[0.78cqw] rounded-full shrink-0 border border-white/60 ${
            finalizeState.releases.blueprint_call
              ? "bg-emerald-300 shadow-[0_0_10px_rgba(110,231,183,0.95)]"
              : "bg-amber-300 shadow-[0_0_8px_rgba(252,211,77,0.8)]"
          }`}
        />
        <span className="wp-rre-serif font-extrabold text-[clamp(10px,0.9cqw,17px)] tracking-[0.05em] text-[#F6FFF9] drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)] truncate">
          {finalizeState.releases.blueprint_call ? "BLUEPRINT READY" : "BLUEPRINT PAUSED"}
        </span>
      </button>

      {/* ── RIGHT COLUMN: RELEASE CONTROLS (5 SYNCED TOGGLE SWITCHES) ── */}
      <div
        style={{ left: "83.2%", top: "24.3%", width: "13.5%", height: "3.4%" }}
        className="pointer-events-none absolute z-20 flex items-center justify-center text-center"
      >
        <span className="wp-rre-serif font-extrabold text-[clamp(10px,0.86cqw,16px)] tracking-[0.04em] text-[#1A1004] truncate">
          RELEASE CONTROLS
        </span>
      </div>

      <aside
        style={{ left: "81.2%", top: "28.5%", width: "17.6%", height: "30.8%" }}
        className="absolute z-20 px-[0.24cqw] py-[0.2cqw] flex flex-col justify-between gap-[0.22cqw] overflow-hidden"
      >
        {RELEASE_CONTROL_DEFS.map((route) => {
          const enabled = finalizeState.releases[route.id];
          return (
            <button
              key={route.id}
              type="button"
              role="switch"
              aria-checked={enabled}
              onClick={() => handleToggleRelease(route.id)}
              title={`${route.title} ${route.subtitle} — ${enabled ? "Enabled" : "Disabled"}`}
              className={`wp-rre-s03-reg-row w-full flex-1 rounded-[5px] px-[0.38cqw] flex items-center gap-[0.3cqw] text-left cursor-pointer transition-all ${
                enabled ? "opacity-100" : "opacity-65"
              }`}
            >
              {renderRouteIcon(route.id)}
              <div className="min-w-0 flex-1 leading-[1.08]">
                <div className="wp-rre-serif font-extrabold text-[clamp(10px,0.82cqw,15.5px)] text-[#1A1004] truncate">
                  {route.title}
                </div>
                <div className="text-[clamp(8.5px,0.66cqw,12px)] font-semibold text-[#473110] truncate">
                  {route.subtitle}
                </div>
              </div>

              {/* Tactile Admiralty Brass Slide-Toggle Pill */}
              <span
                className={`relative inline-flex items-center w-[2.9cqw] h-[1.48cqw] rounded-full border p-[0.12cqw] shrink-0 transition-all shadow-[inset_0_2px_4px_rgba(0,0,0,0.85)] ${
                  enabled
                    ? "bg-[#15291E] border-[#C5A059] justify-end"
                    : "bg-[#181612] border-[#6E5632] justify-start"
                }`}
              >
                <img
                  src={`/assets/records-review/lamps/lamp-${enabled ? "ready" : "inactive"}.png?v=${LAMP_V}`}
                  alt={enabled ? "Enabled" : "Disabled"}
                  draggable={false}
                  className={`wp-rre-lamp wp-rre-lamp-${enabled ? "ready" : "inactive"} w-[1.22cqw] h-[1.22cqw]`}
                />
              </span>
            </button>
          );
        })}
      </aside>

      {/* ── BOTTOM-RIGHT: INTERACTIVE BRASS SEAL PRESS ── */}
      <button
        type="button"
        data-crofty-target="rre-s09-seal"
        onClick={handleFinalizeReview}
        disabled={isSaving}
        style={{ left: "79.4%", top: "60.8%", width: "19.2%", height: "25.4%" }}
        title="Press Waypoint Brass Seal to Finalize & Stamp Records Review"
        className={`absolute z-20 cursor-pointer rounded-xl focus:outline-none transition-transform ${
          isSealing ? "scale-[0.97]" : "hover:scale-[1.01]"
        }`}
      >
        <div
          className={`absolute inset-x-[18%] bottom-[6%] rounded-full border px-[0.4cqw] py-[0.12cqw] text-center transition-all ${
            isCompleted
              ? "bg-emerald-950/90 border-emerald-400/70 text-emerald-200 shadow-[0_0_12px_rgba(16,185,129,0.5)]"
              : "bg-[#07162B]/85 border-[#C5A059]/65 text-[#FFE394]"
          }`}
        >
          <span className="wp-rre-serif font-bold text-[clamp(8.5px,0.68cqw,12.5px)] tracking-[0.06em] uppercase">
            {isSealing ? "Sealing..." : isCompleted ? "Seal Applied" : "Press to Seal"}
          </span>
        </div>
      </button>

      {/* ── LOWER CENTER: DISPATCH ROUTING HEADER & 5 SYNCED BRASS CHUTES ── */}
      <div
        style={{ left: "43.0%", top: "69.0%", width: "16.3%", height: "2.9%" }}
        className="pointer-events-none absolute z-20 flex items-center justify-center text-center"
      >
        <span className="wp-rre-serif font-extrabold text-[clamp(9.5px,0.82cqw,15px)] tracking-[0.06em] text-[#1A1004] truncate">
          DISPATCH ROUTING
        </span>
      </div>

      {CHUTE_GEOMETRY.map((slot) => {
        const def = RELEASE_CONTROL_DEFS.find((r) => r.id === slot.id)!;
        const active = finalizeState.releases[slot.id];
        return (
          <button
            key={slot.id}
            type="button"
            onClick={() => handleToggleRelease(slot.id)}
            style={{ left: slot.left, top: "73.8%", width: slot.width, height: "9.8%" }}
            title={`${def.title} ${def.subtitle} — Click to toggle routing`}
            className="absolute z-20 flex flex-col items-center justify-between cursor-pointer group focus:outline-none"
          >
            {/* Upper brass chute face: icon + 2-line title */}
            <div className="w-full h-[64%] flex flex-col items-center justify-center px-[0.25cqw] text-center">
              {renderRouteIcon(slot.id, "w-[1.22cqw] h-[1.22cqw]")}
              <span className="wp-rre-serif font-extrabold text-[clamp(9px,0.76cqw,14px)] text-[#1A1004] leading-[1.04] mt-[0.1cqw]">
                {def.chuteLine1}
                <br />
                {def.chuteLine2}
              </span>
            </div>

            {/* Lower recessed lamp window */}
            <div className="w-full h-[36%] flex items-center justify-center">
              <img
                src={`/assets/records-review/lamps/lamp-${active ? "ready" : "inactive"}.png?v=${LAMP_V}`}
                alt={active ? `${def.title} active` : `${def.title} paused`}
                draggable={false}
                className={`wp-rre-lamp wp-rre-lamp-${active ? "ready" : "inactive"} w-[1.45cqw] h-[1.45cqw] group-hover:scale-110 transition-transform`}
              />
            </div>
          </button>
        );
      })}

      {/* ── BOTTOM MAHOGANY DESK COMMAND BAR ── */}
      <button
        type="button"
        onClick={() => onSelectStep(8)}
        style={{ left: "17.3%", top: "90.0%", width: "12.6%", height: "7.5%" }}
        className="absolute z-20 flex items-center justify-center gap-[0.22cqw] px-[0.45cqw] cursor-pointer hover:brightness-110 active:scale-[0.99] transition-all text-center"
      >
        <span className="wp-rre-serif font-extrabold text-[clamp(10px,0.88cqw,16.5px)] text-[#1A1004] leading-[1.08]">
          « Back:
          <br />
          Advocate Verify
        </span>
      </button>

      <button
        type="button"
        data-crofty-target="rre-s09-finalize"
        onClick={handleFinalizeReview}
        disabled={isSaving}
        style={{ left: "32.3%", top: "89.2%", width: "34.0%", height: "9.0%" }}
        className="absolute z-20 flex items-center justify-center gap-[0.45cqw] px-[1cqw] rounded-full cursor-pointer hover:brightness-110 active:scale-[0.995] disabled:opacity-60 transition-all"
      >
        <CheckCircle2 className="w-[1.55cqw] h-[1.55cqw] text-[#E9FFF3] shrink-0 drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]" />
        <span className="wp-rre-serif font-extrabold text-[clamp(12px,1.32cqw,25px)] tracking-[0.04em] text-[#F5FFF9] drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)] truncate">
          {isSaving
            ? "FINALIZING RECORDS REVIEW..."
            : isCompleted
            ? "REVIEW FINALIZED · UPDATE RELEASE"
            : "FINALIZE RECORDS REVIEW"}
        </span>
      </button>

      <button
        type="button"
        data-crofty-target="rre-s09-open-blueprint"
        onClick={onOpenBlueprintCall}
        style={{ left: "68.7%", top: "90.0%", width: "13.9%", height: "7.5%" }}
        className="absolute z-20 flex items-center justify-center gap-[0.22cqw] px-[0.45cqw] cursor-pointer hover:brightness-110 active:scale-[0.99] transition-all text-center"
      >
        <span className="wp-rre-serif font-extrabold text-[clamp(10px,0.88cqw,16.5px)] text-[#1A1004] leading-[1.08]">
          Open
          <br />
          Blueprint Call ›
        </span>
      </button>

      {/* ── COMPILED RECORDS REVIEW PACKAGE PREVIEW MODAL ── */}
      <FinalizePackageModal
        open={packageModalOpen}
        onClose={() => setPackageModalOpen(false)}
        summary={packageSummary}
        finalizeState={finalizeState}
        studentSchool={student?.schoolName || "—"}
        studentDistrict={student?.countyDistrict || "—"}
        studentGrade={student?.gradeLevel || "—"}
      />
    </>
  );
}
