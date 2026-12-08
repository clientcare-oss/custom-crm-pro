import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ChevronRight,
  FileText,
  MessageSquare,
  Pencil,
  Plus,
  School,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import type { PreparedStudentRecordsBundle } from "../../../../server/services/recordsReviewBundle";
import { computeAgeFromDob, type RreStudentProfileData } from "./studentProfileSections";
import {
  ALIGNMENT_INDICATOR_KEY,
  ALIGNMENT_PILLARS,
  buildInitialStep6AlignmentState,
  computeAlignmentSummaryMetrics,
  computeOverallAlignment,
  cycleAlignmentStatus,
  mapAlignmentStatusToLamp,
  type AlignmentCellStatus,
  type AlignmentNeedRow,
  type AlignmentPillarKey,
  type FindingAdvocateAction,
  type Step6AlignmentState,
} from "./alignmentData";
import { AlignmentMatrixPanel, renderNeedIcon } from "./AlignmentMatrixPanel";
import {
  AlignmentRightColumn,
  type AlignmentRightColumnCoords,
} from "./AlignmentRightColumn";

const LAMP_V = "20261208-unified4k";

const MATRIX_STYLE: React.CSSProperties = {
  left: "23.8%",
  top: "32.4%",
  width: "53.6%",
  height: "31.4%",
};

const RIGHT_COL_COORDS: AlignmentRightColumnCoords = {
  gaugeTitle: { left: "82.8%", top: "26.2%", width: "12.2%", height: "2.8%" },
  gaugePivot: {
    left: "88.9%",
    top: "37.8%",
    width: "min(1.5cqw, 2.7cqh)",
    height: "min(1.5cqw, 2.7cqh)",
  },
  gaugeScore: { left: "85.6%", top: "36.2%", width: "6.6%", height: "4.2%" },
  summaryHeader: { left: "81.8%", top: "43.2%", width: "14.4%", height: "3.0%" },
  summaryBody: { left: "80.0%", top: "47.0%", width: "18.0%", height: "16.0%" },
  evidenceHeader: { left: "79.8%", top: "65.4%", width: "14.0%", height: "2.8%" },
  evidencePaper: { left: "75.6%", top: "69.0%", width: "21.8%", height: "14.2%" },
  evidencePager: { left: "75.4%", top: "83.2%", width: "22.2%", height: "3.2%" },
};

function renderPillarBulletIcon(st: AlignmentCellStatus) {
  const cls = "w-[0.98cqw] h-[0.98cqw] shrink-0";
  if (st === "addressed") {
    return <CheckCircle2 className={`${cls} text-[#15803D] fill-[#DCFCE7]`} />;
  }
  if (st === "partial") {
    return <AlertCircle className={`${cls} text-[#B45309] fill-[#FEF3C7]`} />;
  }
  if (st === "not_addressed") {
    return <AlertCircle className={`${cls} text-[#B91C1C] fill-[#FEE2E2]`} />;
  }
  return <CheckCircle2 className={`${cls} text-[#64748B] fill-[#E2E8F0]`} />;
}

interface AlignmentScreenProps {
  studentId: number;
  student: RreStudentProfileData | undefined;
  session: {
    status?: string | null;
    stepDataJson?: string | null;
  } | null | undefined;
  bundle: PreparedStudentRecordsBundle | undefined;
  isSaving: boolean;
  onSelectStep: (step: number) => void;
  onSaveStep6Alignment: (state: Step6AlignmentState, nextStep?: number) => void;
}

/**
 * PG-056-S06 · Records Review Engine → 06 Alignment ("Alignment Station")
 * Renders cleanly below the untouched permanent 4K top header & 9 wide brass ovals.
 */
export function AlignmentScreen({
  studentId,
  student,
  session,
  bundle,
  isSaving,
  onSelectStep,
  onSaveStep6Alignment,
}: AlignmentScreenProps) {
  const hydratedSigRef = useRef<string>("");
  const findingTextRef = useRef<HTMLTextAreaElement | null>(null);
  const [alignState, setAlignState] = useState<Step6AlignmentState>(() =>
    buildInitialStep6AlignmentState(null, null, bundle)
  );
  const [selectedNeedId, setSelectedNeedId] = useState<string>("need-reading");
  const [selectedPillar, setSelectedPillar] = useState<AlignmentPillarKey>("presentLevels");

  // Evidence Viewer PDF state
  const pdfList = useMemo(
    () => (bundle?.documents ?? []).filter((d) => d.isPdf),
    [bundle?.documents]
  );
  const [selectedPdfIdx, setSelectedPdfIdx] = useState(0);
  const [viewerPage, setViewerPage] = useState(1);

  const photoQuery = trpc.studentPhotos.get.useQuery(
    { studentContactId: studentId },
    { enabled: studentId > 0 }
  );

  useEffect(() => {
    const sig = `${studentId}:${session?.stepDataJson ?? ""}:${bundle?.documents.length ?? 0}`;
    if (hydratedSigRef.current === sig) return;
    hydratedSigRef.current = sig;

    let parsedRoot: Record<string, unknown> | null = null;
    try {
      parsedRoot = session?.stepDataJson ? JSON.parse(session.stepDataJson) : null;
    } catch {
      parsedRoot = null;
    }
    const hydrated = buildInitialStep6AlignmentState(
      parsedRoot?.step_6_alignment ?? null,
      parsedRoot,
      bundle
    );
    setAlignState(hydrated);
    setSelectedNeedId((curr) =>
      hydrated.needs.some((n) => n.id === curr) ? curr : hydrated.needs[0]?.id ?? ""
    );
  }, [studentId, session?.stepDataJson, bundle]);

  const activePdf = pdfList[selectedPdfIdx] ?? pdfList[0] ?? null;
  const docQuery = trpc.recordsReviewEngine.getDocument.useQuery(
    {
      studentContactId: studentId,
      fileId: activePdf?.fileId ?? 0,
      includePdfBase64: false,
    },
    { enabled: Boolean(activePdf?.fileId) }
  );

  const activeNeed: AlignmentNeedRow | null =
    alignState.needs.find((n) => n.id === selectedNeedId) ?? alignState.needs[0] ?? null;

  const metrics = useMemo(
    () => computeAlignmentSummaryMetrics(alignState.needs),
    [alignState.needs]
  );

  const highlightKeywords = useMemo(() => {
    const pillarDef = ALIGNMENT_PILLARS.find((p) => p.key === selectedPillar);
    return [...(activeNeed?.highlightKeywords ?? []), ...(pillarDef?.keywords ?? [])];
  }, [activeNeed?.highlightKeywords, selectedPillar]);

  const commitState = (next: Step6AlignmentState, nextStep?: number) => {
    const stamped: Step6AlignmentState = { ...next, updatedAt: new Date().toISOString() };
    setAlignState(stamped);
    onSaveStep6Alignment(stamped, nextStep);
  };

  const updateActiveNeed = (patch: Partial<AlignmentNeedRow>, commit = false) => {
    if (!activeNeed) return;
    const next: Step6AlignmentState = {
      ...alignState,
      needs: alignState.needs.map((n) => (n.id === activeNeed.id ? { ...n, ...patch } : n)),
    };
    if (commit) commitState(next);
    else setAlignState(next);
  };

  const handleCycleMatrixCell = (needId: string, pillar: AlignmentPillarKey) => {
    const nextNeeds = alignState.needs.map((row) => {
      if (row.id !== needId) return row;
      const nextSt = cycleAlignmentStatus(row.pillars[pillar]);
      return {
        ...row,
        pillars: { ...row.pillars, [pillar]: nextSt },
      };
    });
    commitState({ ...alignState, needs: nextNeeds });
  };

  const handleAddNeed = () => {
    const newRow: AlignmentNeedRow = {
      id: `need-${Date.now()}`,
      label: "New Student Need",
      iconKey: "general",
      pillars: {
        presentLevels: "partial",
        goals: "not_addressed",
        services: "not_addressed",
        accommodations: "partial",
        progressData: "not_addressed",
      },
      evalNote: "Added during Alignment review",
      serviceNote: "Verify services and supports in IEP",
      evidenceSummary: "Current IEP & Evaluations",
      findingTitle: "New Student Need – Alignment Gap",
      findingBody: "Inspect whether Present Levels, Annual Goals, Services, Accommodations, and Progress Monitoring address this need.",
      findingAction: null,
      flaggedForParent: false,
      flaggedForSchool: false,
      highlightKeywords: [],
    };
    const nextNeeds = [...alignState.needs, newRow];
    commitState({ ...alignState, needs: nextNeeds });
    setSelectedNeedId(newRow.id);
    toast.success("Added new Student Need row to Alignment Matrix");
  };

  const handleFindingAction = (action: FindingAdvocateAction) => {
    if (!activeNeed) return;
    updateActiveNeed({ findingAction: action }, true);
    if (action === "confirm") {
      toast.success(`Confirmed finding for "${activeNeed.label}"`);
    } else if (action === "correct") {
      window.setTimeout(() => findingTextRef.current?.focus(), 40);
    } else if (action === "dismiss") {
      toast.info(`Dismissed proposed gap for "${activeNeed.label}"`);
    }
  };

  const handleConfirmAlignment = () => {
    commitState(alignState, 7);
    toast.success(`Alignment findings confirmed (${metrics.scorePct}% score)`);
  };

  const studentFullName = student?.fullName || `Student #${studentId}`;
  const computedAge = computeAgeFromDob(student?.dateOfBirth || "");
  const initials = studentFullName
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  const activeOverall = activeNeed ? computeOverallAlignment(activeNeed.pillars) : "partial";

  return (
    <>
      {/* ── TOP-LEFT STUDENT IDENTITY CARD ── */}
      <div
        style={{ left: "1.8%", top: "24.4%", width: "19.8%", height: "15.6%" }}
        className="absolute z-20 flex items-center gap-[0.55cqw] px-[0.55cqw] py-[0.35cqw] text-[#1A1004] overflow-hidden"
      >
        <div className="h-[88%] aspect-square rounded-[4px] bg-[#132642] border-[2px] border-[#9E7B42] shadow-md overflow-hidden flex items-center justify-center shrink-0">
          {photoQuery.data?.photo?.photoUrl ? (
            <img
              src={photoQuery.data.photo.photoUrl}
              alt={studentFullName}
              className="w-full h-full object-cover"
            />
          ) : (
            <span className="wp-rre-serif font-extrabold text-[clamp(15px,1.4cqw,26px)] text-[#FFE394]">
              {initials || "ST"}
            </span>
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-[0.12cqw] leading-[1.15]">
          <div className="wp-rre-serif font-extrabold text-[clamp(13px,1.16cqw,22px)] text-[#1A1004] truncate">
            {studentFullName}
          </div>
          <div className="flex items-center gap-[0.35cqw] text-[clamp(10px,0.82cqw,15px)] font-semibold text-[#2B1B08] flex-wrap">
            <span className="inline-flex items-center gap-[0.16cqw]">
              <Calendar className="w-[0.85cqw] h-[0.85cqw] text-[#5B3E16]" />
              Age: {computedAge ?? "—"}
            </span>
            <span>Grade: {student?.gradeLevel || "—"}</span>
          </div>
          <div className="flex items-center gap-[0.2cqw] text-[clamp(10px,0.8cqw,14.5px)] font-medium text-[#3B260A] truncate">
            <School className="w-[0.85cqw] h-[0.85cqw] text-[#5B3E16] shrink-0" />
            <span className="truncate">{student?.schoolName || "—"}</span>
          </div>
          <div className="flex items-center gap-[0.2cqw] text-[clamp(10px,0.8cqw,14.5px)] font-medium text-[#3B260A] truncate">
            <Building2 className="w-[0.85cqw] h-[0.85cqw] text-[#5B3E16] shrink-0" />
            <span className="truncate">{student?.countyDistrict || "—"}</span>
          </div>
        </div>
      </div>

      {/* ── MIDDLE-LEFT: IDENTIFIED NEEDS (N) ── */}
      <div
        style={{ left: "4.4%", top: "42.4%", width: "15.4%", height: "3.4%" }}
        className="absolute z-20 flex items-center justify-between px-[0.35cqw]"
      >
        <span className="wp-rre-serif font-extrabold text-[clamp(10.5px,0.92cqw,17px)] tracking-[0.04em] text-[#1A1004] truncate">
          IDENTIFIED NEEDS ({alignState.needs.length})
        </span>
        <button
          type="button"
          onClick={handleAddNeed}
          title="Add Student Need to Alignment Matrix"
          className="w-[1.25cqw] h-[1.25cqw] rounded bg-[#1A1004]/85 hover:bg-[#1A1004] text-[#FFE598] flex items-center justify-center cursor-pointer shrink-0"
        >
          <Plus className="w-[0.82cqw] h-[0.82cqw] stroke-[2.8]" />
        </button>
      </div>

      <aside
        style={{ left: "1.8%", top: "46.6%", width: "20.0%", height: "19.6%" }}
        className="wp-rre-dark-scroll absolute z-20 overflow-y-auto px-[0.26cqw] py-[0.22cqw] flex flex-col justify-between gap-[0.22cqw]"
      >
        {alignState.needs.map((need) => {
          const isSelected = need.id === activeNeed?.id;
          const overall = computeOverallAlignment(need.pillars);
          const lamp = mapAlignmentStatusToLamp(overall);
          return (
            <button
              key={need.id}
              type="button"
              onClick={() => setSelectedNeedId(need.id)}
              className={`w-full flex-1 min-h-[2.3cqw] rounded-[4px] px-[0.36cqw] flex items-center gap-[0.32cqw] text-left cursor-pointer transition-all ${
                isSelected ? "wp-rre-s03-reg-row-active" : "wp-rre-s03-reg-row"
              }`}
            >
              <img
                src={`/assets/records-review/lamps/lamp-${lamp}.png?v=${LAMP_V}`}
                alt={overall}
                draggable={false}
                className={`wp-rre-lamp wp-rre-lamp-${lamp} w-[1.52cqw] h-[1.52cqw] shrink-0`}
              />
              {renderNeedIcon(need.iconKey, "w-[1.15cqw] h-[1.15cqw] text-[#2A1906] shrink-0")}
              <span className="wp-rre-serif font-extrabold text-[clamp(11px,0.88cqw,16.5px)] text-[#191004] truncate flex-1 leading-none">
                {need.label}
              </span>
              <ChevronRight className="w-[0.9cqw] h-[0.9cqw] text-[#3B260A] shrink-0" />
            </button>
          );
        })}
      </aside>

      {/* ── LOWER-LEFT: INDICATOR KEY (4 FRESNEL LAMPS) ── */}
      <div
        style={{ left: "5.0%", top: "68.8%", width: "13.8%", height: "3.0%" }}
        className="pointer-events-none absolute z-20 flex items-center justify-center text-center"
      >
        <span className="wp-rre-serif font-extrabold text-[clamp(10.5px,0.92cqw,17px)] tracking-[0.05em] text-[#1A1004]">
          INDICATOR KEY
        </span>
      </div>

      <div
        style={{ left: "2.0%", top: "72.4%", width: "19.6%", height: "12.6%" }}
        className="pointer-events-none absolute z-20 grid grid-cols-4 gap-[0.14cqw] items-center px-[0.16cqw]"
      >
        {ALIGNMENT_INDICATOR_KEY.map((item) => (
          <div
            key={item.status}
            className="flex flex-col items-center justify-center text-center px-[0.06cqw]"
          >
            <img
              src={`/assets/records-review/lamps/lamp-${item.lamp}.png?v=${LAMP_V}`}
              alt={item.title}
              draggable={false}
              className={`wp-rre-lamp wp-rre-lamp-${item.lamp} w-[2.15cqw] h-[2.15cqw] shrink-0`}
            />
            <span className="wp-rre-serif font-extrabold text-[clamp(9.5px,0.74cqw,14px)] leading-[1.06] text-[#1A1004] mt-[0.14cqw]">
              {item.title}
            </span>
            <span className="text-[clamp(8.5px,0.58cqw,11px)] font-semibold leading-[1.04] text-[#3B260A] mt-[0.04cqw]">
              {item.sub}
            </span>
          </div>
        ))}
      </div>

      {/* ── CENTER TOP NAVY HEADER PLAQUE ("Alignment Station") ── */}
      <div
        style={{ left: "35.4%", top: "23.0%", width: "32.0%", height: "7.4%" }}
        className="pointer-events-none absolute z-20 flex flex-col items-center justify-center text-center px-[0.35cqw]"
      >
        <div className="wp-rre-serif font-bold text-[clamp(18px,1.68cqw,32px)] text-[#FFF3D1] leading-none drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]">
          Alignment Station
        </div>
        <div className="text-[clamp(9.5px,0.74cqw,14px)] tracking-[0.14em] text-[#E6C983] uppercase font-semibold mt-[0.2cqw] leading-none">
          CONNECT · COMPARE · IDENTIFY GAPS · VERIFY
        </div>
      </div>

      {/* ── CENTER INTERACTIVE ELECTRIC-CONDUIT 6-COLUMN ALIGNMENT MATRIX ── */}
      <AlignmentMatrixPanel
        style={MATRIX_STYLE}
        needs={alignState.needs}
        selectedNeedId={activeNeed?.id ?? ""}
        selectedPillar={selectedPillar}
        onSelectNeed={setSelectedNeedId}
        onSelectPillar={setSelectedPillar}
        onCycleCell={handleCycleMatrixCell}
      />

      {/* ── LOWER-CENTER-LEFT: ALIGNMENT DETAILS ── */}
      <div
        style={{ left: "28.6%", top: "65.4%", width: "14.4%", height: "2.8%" }}
        className="pointer-events-none absolute z-20 flex items-center justify-center text-center"
      >
        <span className="wp-rre-serif font-extrabold text-[clamp(10.5px,0.88cqw,16.5px)] tracking-[0.04em] text-[#1A1004]">
          ALIGNMENT DETAILS
        </span>
      </div>

      <section
        style={{ left: "24.4%", top: "68.4%", width: "22.2%", height: "17.6%" }}
        className="wp-rre-parchment-scroll absolute z-20 overflow-y-auto px-[0.55cqw] py-[0.35cqw] text-[#1A1004] space-y-[0.2cqw]"
      >
        {!activeNeed ? (
          <div className="h-full flex flex-col items-center justify-center text-center text-[#4E3514] gap-1.5 px-2">
            <span className="wp-rre-serif font-extrabold text-[clamp(11px,0.92cqw,16.5px)]">
              No Needs Mapped Yet
            </span>
            <span className="text-[clamp(9.5px,0.78cqw,14px)] leading-snug">
              Run Station 01 preparation or click “+” to map a student need across the 5 IDEA pillars.
            </span>
          </div>
        ) : (
        <>
        <div className="flex items-center gap-[0.32cqw] border-b border-[#8C6D3B]/35 pb-[0.18cqw]">
          {renderNeedIcon(activeNeed.iconKey, "w-[1.25cqw] h-[1.25cqw] text-[#2A1906] shrink-0")}
          <input
            type="text"
            value={activeNeed.label}
            onChange={(e) => updateActiveNeed({ label: e.target.value })}
            onBlur={() => commitState(alignState)}
            className="flex-1 min-w-0 wp-rre-serif font-extrabold text-[clamp(12px,1.0cqw,18.5px)] bg-transparent focus:bg-white rounded px-[0.15cqw] focus:outline-none"
          />
        </div>

        <div className="space-y-[0.16cqw] text-[clamp(10.5px,0.82cqw,15px)] font-semibold leading-[1.22]">
          <div className="flex items-center gap-[0.26cqw]">
            {renderPillarBulletIcon(activeNeed.pillars.presentLevels)}
            <span className="truncate">
              Present Levels: {activeNeed.pillars.presentLevels.replace("_", " ")}
            </span>
          </div>
          <div className="flex items-center gap-[0.26cqw]">
            {renderPillarBulletIcon(activeNeed.pillars.goals)}
            <span className="truncate">
              Annual Goal(s): {activeNeed.pillars.goals.replace("_", " ")}
            </span>
          </div>
          <div className="flex items-center gap-[0.26cqw]">
            {renderPillarBulletIcon(activeNeed.pillars.services)}
            <span className="truncate">
              Services: {activeNeed.serviceNote}
            </span>
          </div>
          <div className="flex items-center gap-[0.26cqw]">
            {renderPillarBulletIcon(activeNeed.pillars.progressData)}
            <span className="truncate">
              Progress Data: {activeNeed.pillars.progressData.replace("_", " ")}
            </span>
          </div>
          <div className="flex items-center gap-[0.26cqw] text-[#4A3210] pt-[0.06cqw]">
            <FileText className="w-[0.92cqw] h-[0.92cqw] shrink-0" />
            <span className="truncate">Evidence: {activeNeed.evidenceSummary}</span>
          </div>
        </div>
        </>
        )}
      </section>

      {/* ── LOWER-CENTER-RIGHT: FINDING (AI PROPOSED) + 5 ADVOCATE ACTIONS ── */}
      <div
        style={{ left: "53.8%", top: "65.4%", width: "14.2%", height: "2.8%" }}
        className="pointer-events-none absolute z-20 flex items-center justify-center text-center"
      >
        <span className="wp-rre-serif font-extrabold text-[clamp(10px,0.84cqw,15.5px)] tracking-[0.03em] text-[#1A1004] truncate">
          FINDING (AI PROPOSED)
        </span>
      </div>

      <section
        style={{ left: "48.6%", top: "68.4%", width: "24.4%", height: "17.6%" }}
        className="absolute z-20 px-[0.55cqw] py-[0.35cqw] text-[#1A1004] flex flex-col justify-between gap-[0.26cqw] overflow-hidden"
      >
        {!activeNeed ? (
          <div className="h-full flex items-center justify-center text-center text-[#4E3514] text-[clamp(10px,0.82cqw,14.5px)] px-2">
            Select or prepare a student need to review proposed alignment gaps.
          </div>
        ) : (
        <>
        <div className="flex items-center gap-[0.28cqw] shrink-0">
          {activeOverall === "addressed" ? (
            <CheckCircle2 className="w-[1.2cqw] h-[1.2cqw] text-[#15803D] fill-[#DCFCE7] shrink-0" />
          ) : (
            <AlertCircle className="w-[1.2cqw] h-[1.2cqw] text-[#B91C1C] fill-[#FEE2E2] shrink-0" />
          )}
          <input
            type="text"
            value={activeNeed.findingTitle}
            onChange={(e) => updateActiveNeed({ findingTitle: e.target.value })}
            onBlur={() => commitState(alignState)}
            className="flex-1 min-w-0 wp-rre-serif font-extrabold text-[clamp(11.5px,0.96cqw,18px)] text-[#7F1D1D] bg-transparent focus:bg-white rounded px-[0.15cqw] focus:outline-none truncate"
          />
        </div>

        <textarea
          ref={findingTextRef}
          value={activeNeed.findingBody}
          onChange={(e) => updateActiveNeed({ findingBody: e.target.value })}
          onBlur={() => commitState(alignState)}
          rows={2}
          className="wp-rre-parchment-scroll flex-1 w-full resize-none bg-transparent focus:bg-[#FFFDF5] rounded px-[0.18cqw] text-[clamp(10.5px,0.84cqw,15.5px)] leading-[1.3] font-medium text-[#1F1406] focus:outline-none"
        />

        {/* 2-Row Tactile Advocate Action Buttons */}
        <div className="space-y-[0.22cqw] shrink-0">
          <div className="grid grid-cols-3 gap-[0.26cqw]">
            <button
              type="button"
              onClick={() => handleFindingAction("confirm")}
              className={`py-[0.18cqw] px-[0.3cqw] rounded-[4px] flex items-center justify-center gap-[0.2cqw] text-[clamp(10px,0.8cqw,14.5px)] font-extrabold cursor-pointer transition-all ${
                activeNeed.findingAction === "confirm"
                  ? "bg-[#15803D] text-white ring-1 ring-[#86EFAC]"
                  : "bg-[#228B3B] hover:bg-[#1E7A33] text-[#FFFDF5]"
              }`}
            >
              <Check className="w-[0.88cqw] h-[0.88cqw] stroke-[2.8]" />
              <span>Confirm</span>
            </button>

            <button
              type="button"
              onClick={() => handleFindingAction("correct")}
              className={`py-[0.18cqw] px-[0.3cqw] rounded-[4px] border flex items-center justify-center gap-[0.2cqw] text-[clamp(10px,0.8cqw,14.5px)] font-bold cursor-pointer transition-all ${
                activeNeed.findingAction === "correct"
                  ? "bg-[#FEF3C7] border-[#B45309] text-[#451A03]"
                  : "bg-[#FFFBF0] hover:bg-[#F4E9CC] border-[#9E7B42]/70 text-[#1A1004]"
              }`}
            >
              <Pencil className="w-[0.82cqw] h-[0.82cqw]" />
              <span>Correct</span>
            </button>

            <button
              type="button"
              onClick={() => handleFindingAction("dismiss")}
              className={`py-[0.18cqw] px-[0.3cqw] rounded-[4px] border flex items-center justify-center gap-[0.2cqw] text-[clamp(10px,0.8cqw,14.5px)] font-bold cursor-pointer transition-all ${
                activeNeed.findingAction === "dismiss"
                  ? "bg-[#CBD5E1] border-[#475569] text-[#0F172A]"
                  : "bg-[#FFFBF0] hover:bg-[#F4E9CC] border-[#9E7B42]/70 text-[#1A1004]"
              }`}
            >
              <X className="w-[0.85cqw] h-[0.85cqw]" />
              <span>Dismiss</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-[0.26cqw]">
            <button
              type="button"
              onClick={() =>
                updateActiveNeed({ flaggedForParent: !activeNeed.flaggedForParent }, true)
              }
              className={`py-[0.16cqw] px-[0.3cqw] rounded-[4px] border flex items-center justify-center gap-[0.22cqw] text-[clamp(9.5px,0.78cqw,14px)] font-bold cursor-pointer transition-all ${
                activeNeed.flaggedForParent
                  ? "bg-[#FDE68A] border-[#B45309] text-[#3B1D04]"
                  : "bg-[#F8EDD2] hover:bg-[#EFE0BC] border-[#9E7B42]/65 text-[#2B1B08]"
              }`}
            >
              <MessageSquare className="w-[0.82cqw] h-[0.82cqw]" />
              <span>Flag for Parent</span>
            </button>

            <button
              type="button"
              onClick={() =>
                updateActiveNeed({ flaggedForSchool: !activeNeed.flaggedForSchool }, true)
              }
              className={`py-[0.16cqw] px-[0.3cqw] rounded-[4px] border flex items-center justify-center gap-[0.22cqw] text-[clamp(9.5px,0.78cqw,14px)] font-bold cursor-pointer transition-all ${
                activeNeed.flaggedForSchool
                  ? "bg-[#BFDBFE] border-[#1D4ED8] text-[#1E3A8A]"
                  : "bg-[#F8EDD2] hover:bg-[#EFE0BC] border-[#9E7B42]/65 text-[#2B1B08]"
              }`}
            >
              <School className="w-[0.82cqw] h-[0.82cqw]" />
              <span>Flag for School</span>
            </button>
          </div>
        </div>
        </>
        )}
      </section>

      {/* ── RIGHT COLUMN: LIVE ALIGNMENT SCORE GAUGE + SUMMARY + EVIDENCE VIEWER ── */}
      <AlignmentRightColumn
        coords={RIGHT_COL_COORDS}
        scorePct={metrics.scorePct}
        needleAngleDeg={metrics.needleAngleDeg}
        fullyAddressedCount={metrics.fullyAddressedCount}
        partiallyAddressedCount={metrics.partiallyAddressedCount}
        notAddressedCount={metrics.notAddressedCount}
        proposedFindingsCount={metrics.proposedFindingsCount}
        pdfList={pdfList}
        selectedPdfIdx={selectedPdfIdx}
        onChangePdfIdx={setSelectedPdfIdx}
        viewerPage={viewerPage}
        onChangeViewerPage={setViewerPage}
        activeDoc={docQuery.data}
        isLoadingDoc={docQuery.isLoading}
        highlightKeywords={highlightKeywords}
        onJumpToFindings={() => onSelectStep(7)}
      />

      {/* ── BOTTOM MAHOGANY DESK COMMAND BAR ── */}
      <button
        type="button"
        onClick={() => onSelectStep(5)}
        style={{ left: "21.2%", top: "89.6%", width: "11.4%", height: "6.8%" }}
        className="absolute z-20 rounded-full flex items-center justify-center px-[0.4cqw] hover:brightness-110 active:scale-[0.98] cursor-pointer transition-all"
      >
        <span className="wp-rre-serif font-extrabold text-[clamp(10.5px,0.88cqw,16.5px)] leading-[1.06] text-[#1A1004] text-center drop-shadow-[0_1px_0_rgba(255,245,214,0.6)]">
          « Back:
          <br />
          IEP Analysis
        </span>
      </button>

      <button
        type="button"
        data-crofty-target="rre-s06-confirm"
        disabled={isSaving}
        onClick={handleConfirmAlignment}
        style={{ left: "34.4%", top: "89.0%", width: "32.0%", height: "7.8%" }}
        className="wp-rre-begin-btn absolute z-20 rounded-full flex items-center justify-center gap-[0.55cqw] px-[1.0cqw] cursor-pointer transition-all active:scale-[0.99]"
      >
        <span className="wp-rre-serif font-extrabold text-[clamp(15px,1.44cqw,27px)] tracking-[0.05em] text-[#FFF9E4] drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)] truncate">
          CONFIRM ALIGNMENT FINDINGS
        </span>
        <ChevronRight className="w-[1.55cqw] h-[1.55cqw] text-[#FFF9E4] stroke-[2.8] shrink-0 drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]" />
      </button>

      <button
        type="button"
        onClick={() => onSelectStep(7)}
        style={{ left: "67.8%", top: "89.6%", width: "11.4%", height: "6.8%" }}
        className="absolute z-20 rounded-full flex items-center justify-center gap-[0.22cqw] px-[0.4cqw] hover:brightness-110 active:scale-[0.98] cursor-pointer transition-all"
      >
        <span className="wp-rre-serif font-extrabold text-[clamp(10.5px,0.88cqw,16.5px)] leading-[1.06] text-[#1A1004] text-center drop-shadow-[0_1px_0_rgba(255,245,214,0.6)]">
          Next:
          <br />
          Findings
        </span>
        <ChevronRight className="w-[1.0cqw] h-[1.0cqw] text-[#1A1004] stroke-[2.5] shrink-0" />
      </button>
    </>
  );
}
