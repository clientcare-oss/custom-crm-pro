import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Building2,
  Calendar,
  ChevronRight,
  Compass,
  FileText,
  GraduationCap,
  HelpCircle,
  Link2,
  Plus,
  Scale,
  School,
  Settings,
  Target,
  TrendingUp,
  Users,
  BookOpen,
} from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import type { PreparedStudentRecordsBundle } from "../../../../server/services/recordsReviewBundle";
import { computeAgeFromDob, type RreStudentProfileData } from "./studentProfileSections";
import {
  buildInitialStep7FindingsState,
  computeFindingCategoryCounts,
  computeFindingPriorityCounts,
  DISPATCH_ROUTES,
  FINDING_CATEGORIES,
  FINDING_PRIORITIES,
  mapPriorityToLamp,
  type DispatchRouteId,
  type FindingCategoryId,
  type FindingCitationRef,
  type FindingPriorityId,
  type ReviewFindingItem,
  type Step7FindingsState,
} from "./findingsData";
import {
  FindingsSupportingEvidencePanel,
  type FindingsEvidenceCoords,
} from "./FindingsSupportingEvidencePanel";
import {
  FindingsDispatchConsole,
  type FindingsDispatchCoords,
} from "./FindingsDispatchConsole";

const LAMP_V = "20261208-unified4k";

const EVIDENCE_COORDS: FindingsEvidenceCoords = {
  header: { left: "82.8%", top: "35.4%", width: "13.8%", height: "3.2%" },
  citationsList: { left: "82.4%", top: "39.2%", width: "14.6%", height: "12.0%" },
  paperViewport: { left: "83.2%", top: "51.8%", width: "13.0%", height: "12.8%" },
  pagerBar: { left: "82.6%", top: "64.6%", width: "14.2%", height: "3.2%" },
};

const DISPATCH_COORDS: FindingsDispatchCoords = {
  headerTab: { left: "32.0%", top: "71.2%", width: "18.6%", height: "3.2%" },
  trolleyPlate: { left: "34.8%", top: "77.6%", width: "7.6%", height: "4.8%" },
  chutesRow: { left: "54.8%", top: "71.4%", width: "38.4%", height: "14.0%" },
};

function renderCategoryIcon(id: FindingCategoryId) {
  const cls = "w-[1.1cqw] h-[1.1cqw] text-[#2A1906] shrink-0";
  switch (id) {
    case "procedural":
      return <Scale className={cls} />;
    case "substantive":
      return <GraduationCap className={cls} />;
    case "implementation":
      return <Settings className={cls} />;
    case "evaluation":
      return <FileText className={cls} />;
    case "improvement":
      return <TrendingUp className={cls} />;
    default:
      return <HelpCircle className={cls} />;
  }
}

interface FindingsScreenProps {
  studentId: number;
  student: RreStudentProfileData | undefined;
  session: {
    status?: string | null;
    stepDataJson?: string | null;
  } | null | undefined;
  bundle: PreparedStudentRecordsBundle | undefined;
  isSaving: boolean;
  onSelectStep: (step: number) => void;
  onSaveStep7Findings: (state: Step7FindingsState, nextStep?: number) => void;
}

/**
 * PG-056-S07 · Records Review Engine → 07 Findings ("Findings & Recommendations Station")
 * Renders cleanly below the untouched permanent 4K top header & 9 wide brass ovals.
 */
export function FindingsScreen({
  studentId,
  student,
  session,
  bundle,
  isSaving,
  onSelectStep,
  onSaveStep7Findings,
}: FindingsScreenProps) {
  const hydratedSigRef = useRef<string>("");
  const [findingsState, setFindingsState] = useState<Step7FindingsState>(() => {
    let parsedRoot: Record<string, unknown> | null = null;
    try {
      parsedRoot = session?.stepDataJson ? JSON.parse(session.stepDataJson) : null;
    } catch {
      parsedRoot = null;
    }
    return buildInitialStep7FindingsState(
      parsedRoot?.step_7_findings ?? null,
      parsedRoot,
      bundle
    );
  });
  const [selectedFindingId, setSelectedFindingId] = useState<string>("");
  const [categoryFilter, setCategoryFilter] = useState<FindingCategoryId | null>(null);
  const [priorityFilter, setPriorityFilter] = useState<FindingPriorityId | null>(null);
  const [isCarriagePulsing, setIsCarriagePulsing] = useState(false);

  // Supporting Evidence PDF viewer state
  const [activeFileId, setActiveFileId] = useState<number | null>(null);
  const [viewerPage, setViewerPage] = useState<number>(1);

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
    const hydrated = buildInitialStep7FindingsState(
      parsedRoot?.step_7_findings ?? null,
      parsedRoot,
      bundle
    );
    setFindingsState(hydrated);
    setSelectedFindingId((curr) =>
      hydrated.findings.some((f) => f.id === curr) ? curr : hydrated.findings[0]?.id ?? ""
    );
    const firstFile =
      hydrated.findings[0]?.citations.find((c) => c.fileId)?.fileId ??
      bundle?.documents.find((d) => d.isPdf)?.fileId ??
      null;
    setActiveFileId(firstFile);
  }, [studentId, session?.stepDataJson, bundle]);

  const docQuery = trpc.recordsReviewEngine.getDocument.useQuery(
    {
      studentContactId: studentId,
      fileId: activeFileId ?? 0,
      includePdfBase64: false,
    },
    { enabled: Boolean(activeFileId && activeFileId > 0) }
  );

  const filteredFindings = useMemo(() => {
    return findingsState.findings.filter((f) => {
      if (categoryFilter && f.category !== categoryFilter) return false;
      if (priorityFilter && f.priority !== priorityFilter) return false;
      return true;
    });
  }, [findingsState.findings, categoryFilter, priorityFilter]);

  const activeFinding: ReviewFindingItem | null =
    findingsState.findings.find((f) => f.id === selectedFindingId) ??
    filteredFindings[0] ??
    findingsState.findings[0] ??
    null;

  const categoryCounts = useMemo(
    () => computeFindingCategoryCounts(findingsState.findings),
    [findingsState.findings]
  );

  const priorityCounts = useMemo(
    () => computeFindingPriorityCounts(findingsState.findings),
    [findingsState.findings]
  );

  const commitState = (next: Step7FindingsState, nextStep?: number) => {
    const stamped: Step7FindingsState = { ...next, updatedAt: new Date().toISOString() };
    setFindingsState(stamped);
    onSaveStep7Findings(stamped, nextStep);
  };

  const updateActiveFinding = (patch: Partial<ReviewFindingItem>, commit = false) => {
    if (!activeFinding) return;
    const next: Step7FindingsState = {
      ...findingsState,
      findings: findingsState.findings.map((f) =>
        f.id === activeFinding.id ? { ...f, ...patch } : f
      ),
    };
    if (commit) commitState(next);
    else setFindingsState(next);
  };

  const handleAddFinding = () => {
    const nextNum = 1 + findingsState.findings.length;
    const code = `F-${String(nextNum).padStart(3, "0")}`;
    const newItem: ReviewFindingItem = {
      id: `fnd-${Date.now()}`,
      code,
      title: "New Advocacy Finding",
      subtitle: "Click to describe finding",
      category: categoryFilter ?? "substantive",
      priority: priorityFilter ?? "high",
      issue: "",
      impact: "",
      evidenceText: "Current IEP & Student Records",
      ideaRule: "34 C.F.R. § 300.320 – IDEA FAPE & IEP requirements",
      recommendation: "",
      relatedConcerns: "",
      citations: activeFinding?.citations ?? [],
      dispatchedTo: [],
      highlightKeywords: [],
    };
    const next = { ...findingsState, findings: [newItem, ...findingsState.findings] };
    setCategoryFilter(null);
    setPriorityFilter(null);
    setSelectedFindingId(newItem.id);
    commitState(next);
    toast.success(`Added ${code} to Findings Registry`);
  };

  const handleToggleDispatch = (route: DispatchRouteId) => {
    if (!activeFinding) return;
    setIsCarriagePulsing(true);
    window.setTimeout(() => setIsCarriagePulsing(false), 380);
    const has = activeFinding.dispatchedTo.includes(route);
    const nextRoutes = has
      ? activeFinding.dispatchedTo.filter((r) => r !== route)
      : [...activeFinding.dispatchedTo, route];
    updateActiveFinding({ dispatchedTo: nextRoutes }, true);
    const label = DISPATCH_ROUTES.find((r) => r.id === route)?.fullLabel ?? route;
    toast.success(
      has
        ? `Removed ${activeFinding.code} from ${label}`
        : `Dispatched ${activeFinding.code} → ${label}`
    );
  };

  const handleSelectCitation = (cit: FindingCitationRef) => {
    if (!cit.fileId) {
      toast.info("Upload this record in Student Documents to inspect pages live.");
      return;
    }
    setActiveFileId(cit.fileId);
    setViewerPage(Math.max(1, cit.pageNumber || 1));
  };

  const handleConfirmFindings = () => {
    commitState(findingsState, 8);
    toast.success(`Findings & Recommendations confirmed (${findingsState.findings.length} logged)`);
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
        style={{ left: "2.0%", top: "23.6%", width: "20.2%", height: "13.4%" }}
        className="absolute z-20 flex items-center gap-[0.5cqw] px-[0.5cqw] py-[0.28cqw] text-[#1A1004] overflow-hidden"
      >
        <div className="h-[88%] aspect-square rounded-[4px] bg-[#132642] border-[2px] border-[#9E7B42] shadow-md overflow-hidden flex items-center justify-center shrink-0">
          {photoQuery.data?.photo?.photoUrl ? (
            <img
              src={photoQuery.data.photo.photoUrl}
              alt={studentFullName}
              className="w-full h-full object-cover"
            />
          ) : (
            <span className="wp-rre-serif font-extrabold text-[clamp(14px,1.3cqw,24px)] text-[#FFE394]">
              {initials || "ST"}
            </span>
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-[0.08cqw] leading-[1.12]">
          <div className="wp-rre-serif font-extrabold text-[clamp(12.5px,1.12cqw,21px)] text-[#1A1004] truncate">
            {studentFullName}
          </div>
          <div className="flex items-center gap-[0.3cqw] text-[clamp(9.5px,0.78cqw,14.5px)] font-semibold text-[#2B1B08] flex-wrap">
            <span className="inline-flex items-center gap-[0.14cqw]">
              <Calendar className="w-[0.8cqw] h-[0.8cqw] text-[#5B3E16]" />
              Age: {computedAge ?? "—"}
            </span>
            <span>Grade: {student?.gradeLevel || "—"}</span>
          </div>
          <div className="flex items-center gap-[0.18cqw] text-[clamp(9.5px,0.78cqw,14px)] font-medium text-[#3B260A] truncate">
            <School className="w-[0.8cqw] h-[0.8cqw] text-[#5B3E16] shrink-0" />
            <span className="truncate">{student?.schoolName || "—"}</span>
          </div>
          <div className="flex items-center gap-[0.18cqw] text-[clamp(9.5px,0.78cqw,14px)] font-medium text-[#3B260A] truncate">
            <Building2 className="w-[0.8cqw] h-[0.8cqw] text-[#5B3E16] shrink-0" />
            <span className="truncate">{student?.countyDistrict || "—"}</span>
          </div>
        </div>
      </div>

      {/* ── MIDDLE-LEFT: FINDING CATEGORIES (6) ── */}
      <div
        style={{ left: "4.4%", top: "38.8%", width: "15.6%", height: "3.4%" }}
        className="pointer-events-none absolute z-20 flex items-center justify-center text-center"
      >
        <span className="wp-rre-serif font-extrabold text-[clamp(10px,0.88cqw,16.5px)] tracking-[0.03em] text-[#1A1004] truncate">
          FINDING CATEGORIES (6)
        </span>
      </div>

      <aside
        style={{ left: "2.0%", top: "42.6%", width: "20.2%", height: "23.6%" }}
        className="absolute z-20 px-[0.22cqw] py-[0.18cqw] flex flex-col justify-between gap-[0.18cqw] overflow-hidden"
      >
        {FINDING_CATEGORIES.map((cat) => {
          const isAct = categoryFilter === cat.id;
          const cnt = categoryCounts[cat.id];
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategoryFilter((curr) => (curr === cat.id ? null : cat.id))}
              className={`w-full flex-1 rounded-[4px] px-[0.34cqw] flex items-center gap-[0.28cqw] text-left cursor-pointer transition-all ${
                isAct ? "wp-rre-s03-reg-row-active" : "wp-rre-s03-reg-row"
              }`}
            >
              {renderCategoryIcon(cat.id)}
              <span className="wp-rre-serif font-extrabold text-[clamp(10px,0.82cqw,15.5px)] text-[#1A1004] truncate flex-1 leading-none">
                {cat.label} ({cnt})
              </span>
              <ChevronRight className="w-[0.85cqw] h-[0.85cqw] text-[#3B260A] shrink-0" />
            </button>
          );
        })}
      </aside>

      {/* ── LOWER-LEFT: PRIORITY KEY (5 FRESNEL LAMPS) ── */}
      <div
        style={{ left: "5.2%", top: "67.6%", width: "14.0%", height: "2.8%" }}
        className="pointer-events-none absolute z-20 flex items-center justify-center text-center"
      >
        <span className="wp-rre-serif font-extrabold text-[clamp(10px,0.88cqw,16.5px)] tracking-[0.05em] text-[#1A1004]">
          PRIORITY KEY
        </span>
      </div>

      <div
        style={{ left: "2.0%", top: "70.8%", width: "20.4%", height: "12.6%" }}
        className="absolute z-20 grid grid-cols-5 gap-[0.1cqw] items-center px-[0.14cqw]"
      >
        {FINDING_PRIORITIES.map((p) => {
          const isFilter = priorityFilter === p.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => setPriorityFilter((curr) => (curr === p.id ? null : p.id))}
              title={`Filter findings by ${p.label}`}
              className={`h-full rounded-[4px] flex flex-col items-center justify-center text-center px-[0.04cqw] cursor-pointer transition-all ${
                isFilter ? "bg-[#1C1206]/18 ring-1 ring-[#1A1004]" : "hover:bg-[#1C1206]/10"
              }`}
            >
              <img
                src={`/assets/records-review/lamps/lamp-${p.lamp}.png?v=${LAMP_V}`}
                alt={p.label}
                draggable={false}
                className={`wp-rre-lamp wp-rre-lamp-${p.lamp} w-[1.82cqw] h-[1.82cqw] shrink-0`}
              />
              <span className="wp-rre-serif font-extrabold text-[clamp(8.5px,0.66cqw,12.5px)] leading-[1.04] text-[#1A1004] mt-[0.12cqw]">
                {p.shortLabel}
              </span>
              <span className="text-[clamp(7.5px,0.54cqw,10.5px)] font-semibold leading-[1.02] text-[#3B260A] mt-[0.04cqw]">
                {p.sub}
              </span>
            </button>
          );
        })}
      </div>

      {/* ── CENTER TOP NAVY HEADER PLAQUE ("Findings & Recommendations Station") ── */}
      <div
        style={{ left: "34.8%", top: "22.0%", width: "42.8%", height: "7.2%" }}
        className="pointer-events-none absolute z-20 flex flex-col items-center justify-center text-center px-[0.35cqw]"
      >
        <div className="wp-rre-serif font-bold text-[clamp(17px,1.62cqw,31px)] text-[#FFF3D1] leading-none drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]">
          Findings &amp; Recommendations Station
        </div>
        <div className="text-[clamp(9.5px,0.74cqw,14px)] tracking-[0.14em] text-[#E6C983] uppercase font-semibold mt-[0.18cqw] leading-none">
          — CONSOLIDATE · CLASSIFY · PRIORITIZE · RECOMMEND · DISPATCH —
        </div>
      </div>

      {/* ── CENTER-LEFT BAY: FINDINGS (N) REGISTRY ── */}
      <div
        style={{ left: "29.0%", top: "30.8%", width: "12.8%", height: "3.0%" }}
        className="absolute z-20 flex items-center justify-between px-[0.28cqw]"
      >
        <span className="wp-rre-serif font-extrabold text-[clamp(10.5px,0.92cqw,17px)] tracking-[0.04em] text-[#1A1004] truncate">
          FINDINGS ({findingsState.findings.length})
        </span>
        <button
          type="button"
          onClick={handleAddFinding}
          title="Add new Finding"
          className="w-[1.2cqw] h-[1.2cqw] rounded bg-[#1A1004]/85 hover:bg-[#1A1004] text-[#FFE598] flex items-center justify-center cursor-pointer shrink-0"
        >
          <Plus className="w-[0.78cqw] h-[0.78cqw] stroke-[2.8]" />
        </button>
      </div>

      <aside
        style={{ left: "24.4%", top: "34.4%", width: "21.6%", height: "34.8%" }}
        className="wp-rre-dark-scroll absolute z-20 overflow-y-auto px-[0.22cqw] py-[0.18cqw] flex flex-col gap-[0.2cqw]"
      >
        {filteredFindings.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center text-[#C6B697] p-2 gap-2">
            <span className="text-[clamp(11px,0.86cqw,16px)]">
              {findingsState.findings.length === 0
                ? "No findings prepared yet. Run Full Review on Station 01 or add a finding."
                : "No findings match active filter."}
            </span>
            {findingsState.findings.length > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setCategoryFilter(null);
                  setPriorityFilter(null);
                }}
                className="px-2.5 py-1 rounded bg-[#DFBE77] text-[#07162B] font-bold text-[clamp(10px,0.8cqw,14px)] cursor-pointer"
              >
                Show All
              </button>
            ) : (
              <button
                type="button"
                onClick={handleAddFinding}
                className="px-2.5 py-1 rounded bg-[#DFBE77] text-[#07162B] font-bold text-[clamp(10px,0.8cqw,14px)] cursor-pointer"
              >
                + Add Finding
              </button>
            )}
          </div>
        ) : (
          filteredFindings.map((f) => {
            const isSel = f.id === activeFinding?.id;
            const lamp = mapPriorityToLamp(f.priority);
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setSelectedFindingId(f.id)}
                className={`w-full shrink-0 rounded-[4px] px-[0.3cqw] py-[0.22cqw] flex items-center gap-[0.28cqw] text-left cursor-pointer transition-all ${
                  isSel ? "wp-rre-s03-reg-row-active" : "wp-rre-s03-reg-row"
                }`}
              >
                <img
                  src={`/assets/records-review/lamps/lamp-${lamp}.png?v=${LAMP_V}`}
                  alt={f.priority}
                  draggable={false}
                  className={`wp-rre-lamp wp-rre-lamp-${lamp} w-[1.48cqw] h-[1.48cqw] shrink-0`}
                />
                <span className="px-[0.28cqw] py-[0.06cqw] rounded-[3px] bg-[#3E280D] text-[#FFE8A3] font-mono font-bold text-[clamp(9.5px,0.74cqw,13.5px)] shrink-0">
                  {f.code}
                </span>
                <div className="flex-1 min-w-0 leading-[1.12]">
                  <div className="wp-rre-serif font-extrabold text-[clamp(11px,0.88cqw,16.5px)] text-[#191004] truncate">
                    {f.title}
                  </div>
                  <div className="text-[clamp(9.5px,0.74cqw,13.5px)] font-medium text-[#3B260A] truncate">
                    {f.subtitle}
                  </div>
                </div>
                <ChevronRight className="w-[0.85cqw] h-[0.85cqw] text-[#3B260A] shrink-0" />
              </button>
            );
          })
        )}
      </aside>

      {/* ── CENTER-RIGHT: FINDING DETAIL HEADER + BARCODE FINDING ID ── */}
      <div
        style={{ left: "60.2%", top: "30.2%", width: "13.0%", height: "3.2%" }}
        className="pointer-events-none absolute z-20 flex items-center justify-center text-center"
      >
        <span className="wp-rre-serif font-extrabold text-[clamp(10.5px,0.92cqw,17px)] tracking-[0.05em] text-[#1A1004]">
          FINDING DETAIL
        </span>
      </div>

      <div
        style={{ left: "81.2%", top: "30.2%", width: "15.8%", height: "3.2%" }}
        className="pointer-events-none absolute z-20 flex items-center justify-between px-[0.45cqw]"
      >
        <span className="wp-rre-serif font-extrabold text-[clamp(10px,0.86cqw,16px)] text-[#1A1004] truncate">
          Finding ID: {activeFinding?.code ?? "—"}
        </span>
        <div aria-hidden="true" className="flex items-stretch gap-[1.5px] h-[58%] opacity-80 shrink-0">
          {[2, 1, 3, 1, 2, 1, 2, 3, 1, 2].map((w, i) => (
            <span key={i} style={{ width: `${w}px` }} className="bg-[#1A1004] rounded-[0.5px]" />
          ))}
        </div>
      </div>

      {/* ── CENTER-RIGHT PARCHMENT DETAIL WORKSPACE ── */}
      <main
        style={{ left: "47.4%", top: "34.0%", width: "33.8%", height: "35.6%" }}
        className="wp-rre-parchment-scroll absolute z-20 overflow-y-auto px-[0.65cqw] py-[0.42cqw] text-[#1A1004] flex flex-col justify-between gap-[0.3cqw]"
      >
        {!activeFinding ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center text-[#4E3514] px-4 gap-2">
            <BookOpen className="w-[2.2cqw] h-[2.2cqw] text-[#6B4A1B]" />
            <div className="wp-rre-serif font-extrabold text-[clamp(12px,1.05cqw,19px)]">
              Awaiting Student-Specific Findings
            </div>
            <p className="text-[clamp(10px,0.82cqw,15px)] leading-snug max-w-[90%]">
              Run Station 01 preparation or click “+ Add Finding” to consolidate grounded IEP, evaluation, and parent concern findings.
            </p>
          </div>
        ) : (
        <>
        {/* Title + Category & Priority Controls */}
        <div className="space-y-[0.24cqw] border-b border-[#8C6D3B]/35 pb-[0.3cqw] shrink-0">
          <div className="flex items-center gap-[0.4cqw]">
            <BookOpen className="w-[1.8cqw] h-[1.8cqw] text-[#2A1906] stroke-[1.9] shrink-0" />
            <input
              type="text"
              value={activeFinding.title}
              onChange={(e) => updateActiveFinding({ title: e.target.value })}
              onBlur={() => commitState(findingsState)}
              className="flex-1 min-w-0 wp-rre-serif font-extrabold text-[clamp(15px,1.38cqw,26px)] text-[#1A1004] bg-transparent hover:bg-[#FFF9EB]/65 focus:bg-white rounded px-[0.18cqw] leading-tight focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-[0.42cqw] flex-wrap">
            <select
              aria-label="Finding Category"
              value={activeFinding.category}
              onChange={(e) =>
                updateActiveFinding({ category: e.target.value as FindingCategoryId }, true)
              }
              className="rounded-[4px] bg-[#6E2318] text-[#FFF4E0] border border-[#9E3C2B] px-[0.42cqw] py-[0.12cqw] text-[clamp(10px,0.82cqw,15px)] font-bold cursor-pointer focus:outline-none"
            >
              {FINDING_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>

            <div className="wp-rre-s03-meta-pill rounded-[4px] px-[0.4cqw] py-[0.1cqw] flex items-center gap-[0.26cqw] flex-1 min-w-0">
              <span className="wp-rre-serif font-bold text-[clamp(10.5px,0.84cqw,15.5px)] text-[#2A1B08] shrink-0">
                Priority:
              </span>
              <img
                src={`/assets/records-review/lamps/lamp-${mapPriorityToLamp(activeFinding.priority)}.png?v=${LAMP_V}`}
                alt=""
                draggable={false}
                className="w-[1.12cqw] h-[1.12cqw] shrink-0"
              />
              <select
                aria-label="Finding Priority"
                value={activeFinding.priority}
                onChange={(e) =>
                  updateActiveFinding({ priority: e.target.value as FindingPriorityId }, true)
                }
                className="flex-1 min-w-0 bg-transparent text-[clamp(10.5px,0.84cqw,15.5px)] font-bold text-[#1A1004] cursor-pointer focus:outline-none"
              >
                {FINDING_PRIORITIES.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* 6 Structured Editable IDEA Finding Fields */}
        <div className="flex-1 flex flex-col justify-between gap-[0.22cqw] text-[clamp(10.5px,0.84cqw,15.5px)]">
          {(
            [
              { key: "issue", label: "Issue:", icon: Target, val: activeFinding.issue },
              { key: "impact", label: "Impact:", icon: Users, val: activeFinding.impact },
              { key: "evidenceText", label: "Evidence:", icon: FileText, val: activeFinding.evidenceText },
              { key: "ideaRule", label: "IDEA / Rule:", icon: Scale, val: activeFinding.ideaRule },
              { key: "recommendation", label: "Recommendation:", icon: Compass, val: activeFinding.recommendation },
              { key: "relatedConcerns", label: "Related Concerns:", icon: Link2, val: activeFinding.relatedConcerns },
            ] as const
          ).map((field) => {
            const Icon = field.icon;
            return (
              <div
                key={field.key}
                className="flex items-start gap-[0.3cqw] border-b border-[#8C6D3B]/18 pb-[0.14cqw] last:border-b-0"
              >
                <Icon className="w-[1.02cqw] h-[1.02cqw] text-[#4E3514] shrink-0 mt-[0.14cqw]" />
                <span className="wp-rre-serif font-extrabold text-[#2A1B08] w-[28%] shrink-0 leading-snug">
                  {field.label}
                </span>
                <textarea
                  rows={field.key === "issue" || field.key === "recommendation" || field.key === "ideaRule" ? 2 : 1}
                  value={field.val}
                  onChange={(e) =>
                    updateActiveFinding({ [field.key]: e.target.value } as Partial<ReviewFindingItem>)
                  }
                  onBlur={() => commitState(findingsState)}
                  className="flex-1 min-w-0 resize-none bg-transparent hover:bg-[#FFF9EB]/60 focus:bg-[#FFFDF5] rounded px-[0.2cqw] font-medium text-[#1A1004] leading-[1.28] focus:outline-none"
                />
              </div>
            );
          })}
        </div>
        </>
        )}
      </main>

      {/* ── RIGHT SUB-BAY: SUPPORTING EVIDENCE + LIVE MINI PDF READER ── */}
      <FindingsSupportingEvidencePanel
        coords={EVIDENCE_COORDS}
        citations={activeFinding?.citations ?? []}
        activeFileId={activeFileId}
        viewerPage={viewerPage}
        onSelectCitation={handleSelectCitation}
        onChangeViewerPage={setViewerPage}
        activeDoc={docQuery.data}
        isLoadingDoc={docQuery.isLoading}
        highlightKeywords={activeFinding?.highlightKeywords ?? []}
      />

      {/* ── LOWER MECHANICAL CONSOLE: DISPATCH & ACTION ROUTING ── */}
      <FindingsDispatchConsole
        coords={DISPATCH_COORDS}
        activeFindingCode={activeFinding?.code ?? "—"}
        dispatchedTo={activeFinding?.dispatchedTo ?? []}
        isCarriagePulsing={isCarriagePulsing}
        onToggleRoute={handleToggleDispatch}
      />

      {/* ── BOTTOM-LEFT: LIVE FINDING SUMMARY COUNTERS ── */}
      <div
        style={{ left: "11.4%", top: "85.4%", width: "13.0%", height: "2.8%" }}
        className="pointer-events-none absolute z-20 flex items-center justify-center text-center"
      >
        <span className="wp-rre-serif font-extrabold text-[clamp(9.5px,0.82cqw,15px)] tracking-[0.04em] text-[#1A1004]">
          FINDING SUMMARY
        </span>
      </div>

      <div
        style={{ left: "8.6%", top: "88.2%", width: "18.6%", height: "9.2%" }}
        className="pointer-events-none absolute z-20 grid grid-cols-5 gap-[0.1cqw] items-center px-[0.16cqw]"
      >
        {FINDING_PRIORITIES.map((p) => (
          <div key={p.id} className="flex flex-col items-center justify-center text-center leading-none">
            <img
              src={`/assets/records-review/lamps/lamp-${p.lamp}.png?v=${LAMP_V}`}
              alt=""
              draggable={false}
              className={`wp-rre-lamp wp-rre-lamp-${p.lamp} w-[1.65cqw] h-[1.65cqw] shrink-0`}
            />
            <span className="font-mono font-extrabold text-[clamp(10px,0.82cqw,15px)] text-[#1A1004] mt-[0.12cqw]">
              {priorityCounts[p.id]}
            </span>
            <span className="text-[clamp(8px,0.58cqw,11px)] font-bold text-[#3B260A] truncate max-w-full">
              {p.shortLabel}
            </span>
          </div>
        ))}
      </div>

      {/* ── BOTTOM DESK COMMAND BAR ── */}
      <button
        type="button"
        onClick={() => onSelectStep(6)}
        style={{ left: "28.4%", top: "89.6%", width: "10.6%", height: "6.8%" }}
        className="absolute z-20 rounded-full flex items-center justify-center px-[0.35cqw] hover:brightness-110 active:scale-[0.98] cursor-pointer transition-all"
      >
        <span className="wp-rre-serif font-extrabold text-[clamp(10.5px,0.88cqw,16.5px)] leading-[1.06] text-[#1A1004] text-center drop-shadow-[0_1px_0_rgba(255,245,214,0.6)]">
          « Back:
          <br />
          Alignment
        </span>
      </button>

      <button
        type="button"
        data-crofty-target="rre-s07-confirm"
        disabled={isSaving}
        onClick={handleConfirmFindings}
        style={{ left: "40.4%", top: "89.2%", width: "35.6%", height: "7.6%" }}
        className="wp-rre-begin-btn absolute z-20 rounded-full flex items-center justify-center gap-[0.5cqw] px-[1.0cqw] cursor-pointer transition-all active:scale-[0.99]"
      >
        <span className="wp-rre-serif font-extrabold text-[clamp(14px,1.34cqw,25px)] tracking-[0.05em] text-[#FFF9E4] drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)] truncate">
          CONFIRM FINDINGS &amp; RECOMMENDATIONS
        </span>
        <ChevronRight className="w-[1.5cqw] h-[1.5cqw] text-[#FFF9E4] stroke-[2.8] shrink-0 drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]" />
      </button>

      <button
        type="button"
        onClick={() => onSelectStep(8)}
        style={{ left: "77.6%", top: "89.6%", width: "12.8%", height: "6.8%" }}
        className="absolute z-20 rounded-full flex items-center justify-center gap-[0.22cqw] px-[0.35cqw] hover:brightness-110 active:scale-[0.98] cursor-pointer transition-all"
      >
        <span className="wp-rre-serif font-extrabold text-[clamp(10.5px,0.88cqw,16.5px)] leading-[1.06] text-[#1A1004] text-center drop-shadow-[0_1px_0_rgba(255,245,214,0.6)]">
          Next:
          <br />
          Advocate Verify
        </span>
        <ChevronRight className="w-[1.0cqw] h-[1.0cqw] text-[#1A1004] stroke-[2.5] shrink-0" />
      </button>

      {/* Far Bottom-Right Engraved Stamp Block Label */}
      <div
        style={{ left: "92.2%", top: "92.2%", width: "6.8%", height: "6.0%" }}
        className="pointer-events-none absolute z-20 flex flex-col items-center justify-center text-center leading-tight"
      >
        <span className="wp-rre-serif font-extrabold text-[clamp(8.5px,0.66cqw,12.5px)] text-[#2A1906]">
          FINDING
        </span>
        <span className="font-mono font-black text-[clamp(9.5px,0.78cqw,14.5px)] text-[#1A1004]">
          {activeFinding?.code ?? "—"}
        </span>
      </div>
    </>
  );
}
