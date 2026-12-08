import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeftRight,
  Binoculars,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  FileText,
  GraduationCap,
  Handshake,
  Headphones,
  Loader2,
  Pencil,
  Scale,
  School,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Star,
  Target,
  TrendingUp,
  User,
  UserCheck,
} from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { PreparedStudentRecordsBundle } from "../../../../server/services/recordsReviewBundle";
import {
  buildInitialStep5IepAnalysisState,
  cycleKeyChangeDirection,
  cycleSmartStatus,
  formatIepDate,
  IEP_INDICATOR_KEY,
  mapIepStatusToLamp,
  type AdvocateDeterminationChoice,
  type IepSectionAnalysisItem,
  type IepSectionLampStatus,
  type KeyChangeDirection,
  type SmartGoalItem,
  type Step5IepAnalysisState,
} from "./iepAnalysisData";
import {
  IepSmartGoalAndEvidenceColumn,
  type IepRightColumnCoords,
} from "./IepSmartGoalAndEvidenceColumn";

const LAMP_V = "20261208-unified4k";

const RIGHT_COL_COORDS: IepRightColumnCoords = {
  studentCard: { left: "73.6%", top: "23.2%", width: "24.4%", height: "6.4%" },
  smartHeader: { left: "74.0%", top: "33.4%", width: "23.8%", height: "5.0%" },
  smartLampsBay: { left: "73.6%", top: "39.2%", width: "24.6%", height: "12.2%" },
  goalSummaryCard: { left: "73.8%", top: "52.4%", width: "24.4%", height: "13.4%" },
  evidenceHeader: { left: "75.6%", top: "67.6%", width: "22.8%", height: "3.4%" },
  evidenceBody: { left: "75.4%", top: "71.2%", width: "23.2%", height: "11.6%" },
};

function renderSectionIcon(
  key: IepSectionAnalysisItem["iconKey"],
  cls = "w-[1.08cqw] h-[1.08cqw] text-[#2A1906] shrink-0"
) {
  switch (key) {
    case "plaafp":
      return <FileText className={cls} />;
    case "eligibility":
      return <UserCheck className={cls} />;
    case "goals":
      return <Target className={cls} />;
    case "progress":
      return <TrendingUp className={cls} />;
    case "accommodations":
      return <Headphones className={cls} />;
    case "modifications":
      return <SlidersHorizontal className={cls} />;
    case "aids":
      return <Handshake className={cls} />;
    case "services":
      return <Settings className={cls} />;
    case "lre":
      return <School className={cls} />;
    case "esy":
      return <Calendar className={cls} />;
    case "transition":
      return <GraduationCap className={cls} />;
    default:
      return <Star className={cls} />;
  }
}

function keyChangeBadgeStyle(dir: KeyChangeDirection): { cls: string; prefix: string } {
  switch (dir) {
    case "Increased":
      return { cls: "bg-[#CFE4B9] text-[#1D4D1A] border-[#86BA6C]", prefix: "↑" };
    case "Added":
      return { cls: "bg-[#D1FAE5] text-[#065F46] border-[#6EE7B7]", prefix: "↑" };
    case "Changed":
      return { cls: "bg-[#FEF3C7] text-[#78350F] border-[#F59E0B]", prefix: "↻" };
    case "Decreased":
      return { cls: "bg-[#FEE2E2] text-[#991B1B] border-[#F87171]", prefix: "↓" };
    default:
      return { cls: "bg-[#EFE6D2] text-[#4B3618] border-[#B89F74]", prefix: "⊖" };
  }
}

interface IepAnalysisScreenProps {
  studentId: number;
  studentFullName: string;
  student:
    | {
        firstName?: string | null;
        fullName?: string | null;
        gradeLevel?: string | null;
        iepEligibility?: string | null;
        challenges?: string | null;
      }
    | undefined;
  session: {
    status?: string | null;
    stepDataJson?: string | null;
  } | null | undefined;
  bundle: PreparedStudentRecordsBundle | undefined;
  isSaving: boolean;
  onSelectStep: (step: number) => void;
  onSaveStep5IepAnalysis: (state: Step5IepAnalysisState, nextStep?: number) => void;
}

/**
 * PG-056-S05 · Records Review Engine → 05 IEP Analysis ("IEP Analysis Station")
 * Renders cleanly below the untouched permanent 4K top header & 9 wide brass ovals.
 */
export function IepAnalysisScreen({
  studentId,
  studentFullName,
  student,
  session,
  bundle,
  isSaving,
  onSelectStep,
  onSaveStep5IepAnalysis,
}: IepAnalysisScreenProps) {
  const hydratedSigRef = useRef<string>("");
  const [iepState, setIepState] = useState<Step5IepAnalysisState>(() =>
    buildInitialStep5IepAnalysisState(null, student, bundle)
  );
  const [selectedSectionId, setSelectedSectionId] = useState<string>("plaafp");
  const [selectedGoalIdx, setSelectedGoalIdx] = useState<number>(0);
  const [statusFilter, setStatusFilter] = useState<IepSectionLampStatus | null>(null);
  const [inspectedDoc, setInspectedDoc] = useState<{ fileId: number; label: string } | null>(null);
  const [inspectedPage, setInspectedPage] = useState<number>(1);
  const clarifyInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const sig = `${studentId}:${session?.stepDataJson ?? ""}:${bundle?.documents.length ?? 0}`;
    if (hydratedSigRef.current === sig) return;
    hydratedSigRef.current = sig;

    let savedStep5: unknown = null;
    try {
      const parsed = session?.stepDataJson ? JSON.parse(session.stepDataJson) : null;
      savedStep5 = parsed?.step_5_iep_analysis ?? null;
    } catch {
      savedStep5 = null;
    }
    setIepState(buildInitialStep5IepAnalysisState(savedStep5, student, bundle));
  }, [studentId, session?.stepDataJson, bundle, student]);

  const docModalQuery = trpc.recordsReviewEngine.getDocument.useQuery(
    {
      studentContactId: studentId,
      fileId: inspectedDoc?.fileId ?? 0,
      includePdfBase64: false,
    },
    { enabled: Boolean(inspectedDoc?.fileId && inspectedDoc.fileId > 0) }
  );

  const aiMutation = trpc.recordsReviewEngine.runAiReview.useMutation({
    onError: (err) => toast.error(err.message || "AI section check failed"),
  });

  const activeSection: IepSectionAnalysisItem =
    iepState.sections.find((s) => s.id === selectedSectionId) ?? iepState.sections[0];

  const currentIepPdf = useMemo(
    () =>
      (bundle?.documents ?? []).find((d) => d.isPdf && d.recordGroup === "current_iep") ??
      (bundle?.documents ?? []).find((d) => d.isPdf) ??
      null,
    [bundle?.documents]
  );

  const prevIepPdf = useMemo(
    () => (bundle?.documents ?? []).find((d) => d.isPdf && d.recordGroup === "historical_iep") ?? null,
    [bundle?.documents]
  );

  const evalPdf = useMemo(
    () =>
      (bundle?.documents ?? []).find(
        (d) =>
          d.isPdf &&
          (d.recordGroup === "school_evaluation" || d.recordGroup === "outside_evaluation")
      ) ?? null,
    [bundle?.documents]
  );

  const evidenceDocs = useMemo(
    () => [
      {
        fileId: currentIepPdf?.fileId ?? null,
        label: "Current IEP",
        date: currentIepPdf ? formatIepDate(currentIepPdf.documentDate, iepState.currentIepDate) : iepState.currentIepDate,
      },
      {
        fileId: prevIepPdf?.fileId ?? null,
        label: "Previous IEP",
        date: prevIepPdf ? formatIepDate(prevIepPdf.documentDate, iepState.previousIepDate) : iepState.previousIepDate,
      },
      {
        fileId: evalPdf?.fileId ?? null,
        label: "Evaluation Summary",
        date: evalPdf ? formatIepDate(evalPdf.documentDate, "") : "",
      },
    ],
    [currentIepPdf, prevIepPdf, evalPdf, iepState.currentIepDate, iepState.previousIepDate]
  );

  const commitState = (next: Step5IepAnalysisState, nextStep?: number) => {
    const stamped: Step5IepAnalysisState = { ...next, updatedAt: new Date().toISOString() };
    setIepState(stamped);
    onSaveStep5IepAnalysis(stamped, nextStep);
  };

  const updateActiveSection = (
    patch: Partial<IepSectionAnalysisItem>,
    commit = false
  ) => {
    const next: Step5IepAnalysisState = {
      ...iepState,
      sections: iepState.sections.map((s) =>
        s.id === activeSection.id ? { ...s, ...patch } : s
      ),
    };
    if (commit) commitState(next);
    else setIepState(next);
  };

  const handleDetermination = (choice: AdvocateDeterminationChoice) => {
    const hasConcern = activeSection.observations.some((o) => o.severity === "concern");
    const hasWarning = activeSection.observations.some((o) => o.severity === "warning");
    let nextStatus: IepSectionLampStatus = activeSection.status;
    if (choice === "confirm") {
      nextStatus = hasConcern ? "concern" : hasWarning ? "review" : "compliant";
      toast.success(`Confirmed observation for ${activeSection.shortTitle}`);
    } else if (choice === "clarify") {
      nextStatus = "review";
      window.setTimeout(() => clarifyInputRef.current?.focus(), 40);
    } else if (choice === "dismiss") {
      nextStatus = "compliant";
      toast.info(`Marked ${activeSection.shortTitle} as Compliant / Not an Issue`);
    }
    updateActiveSection({ determination: choice, status: nextStatus }, true);
  };

  const handleRunSectionAi = () => {
    const pdfIds = (bundle?.documents ?? [])
      .filter((d) => d.isPdf)
      .slice(0, 4)
      .map((d) => d.fileId);
    if (pdfIds.length === 0) {
      toast.info("Upload a Current IEP PDF in Student Documents to run live AI IEP checks.");
      return;
    }
    aiMutation.mutate(
      {
        studentContactId: studentId,
        action: "custom_question",
        selectedFileIds: pdfIds,
        activeFileId: currentIepPdf?.fileId ?? pdfIds[0],
        activePageNumber: 1,
        customPrompt: `Analyze the student's IEP section "${activeSection.fullTitle}" and list 2-3 brief, factual advocacy observations grounded in the records.`,
      },
      {
        onSuccess: (res) => {
          const summary = (res.answerSummary || "").trim();
          if (!summary) return;
          const lines = summary
            .split(/\n+/)
            .map((l) => l.replace(/^[-•*\d.)\s]+/, "").trim())
            .filter((l) => l.length >= 12)
            .slice(0, 3);
          const nextObs =
            lines.length > 0
              ? lines.map((text, idx) => ({
                  id: `ai-${Date.now()}-${idx}`,
                  severity: /missing|concern|gap|lack|not/i.test(text)
                    ? ("warning" as const)
                    : ("ok" as const),
                  text,
                }))
              : [
                  {
                    id: `ai-${Date.now()}`,
                    severity: "warning" as const,
                    text: summary.slice(0, 260),
                  },
                ];
          updateActiveSection({ observations: nextObs }, true);
          toast.success(`AI Observations refreshed for ${activeSection.shortTitle}`);
        },
      }
    );
  };

  const handleCycleSmartLetter = (goalId: string, letter: "S" | "M" | "A" | "R" | "T") => {
    const nextGoals = iepState.goals.map((g) =>
      g.id === goalId ? { ...g, [letter]: cycleSmartStatus(g[letter]) } : g
    );
    commitState({ ...iepState, goals: nextGoals });
  };

  const handleUpdateGoalSummary = (goalId: string, summary: string, commit = false) => {
    const nextGoals = iepState.goals.map((g) => (g.id === goalId ? { ...g, summary } : g));
    const next = { ...iepState, goals: nextGoals };
    if (commit) commitState(next);
    else setIepState(next);
  };

  const handleAddGoal = () => {
    const num = iepState.goals.length + 1;
    const newGoal: SmartGoalItem = {
      id: `goal-${Date.now()}`,
      title: `Annual Goal ${num}`,
      summary: `${student?.firstName || "Student"} will demonstrate measurable progress on target skill with objective criteria by the annual IEP date.`,
      S: "review",
      M: "review",
      A: "review",
      R: "met",
      T: "review",
    };
    const nextGoals = [...iepState.goals, newGoal];
    commitState({ ...iepState, goals: nextGoals });
    setSelectedGoalIdx(nextGoals.length - 1);
    toast.success(`Added Goal ${num} to SMART Goal Inspector`);
  };

  const handleCycleKeyChange = (rowId: string) => {
    const nextChanges = iepState.keyChanges.map((row) =>
      row.id === rowId ? { ...row, direction: cycleKeyChangeDirection(row.direction) } : row
    );
    commitState({ ...iepState, keyChanges: nextChanges });
  };

  const handleOpenEvidenceDoc = (fileId: number | null, label: string) => {
    if (!fileId) {
      toast.info(`No ${label} PDF uploaded in Student Vault yet.`);
      return;
    }
    setInspectedPage(1);
    setInspectedDoc({ fileId, label });
  };

  const handleConfirmIepAnalysis = () => {
    commitState(iepState, 6);
    toast.success(`IEP Analysis confirmed for ${studentFullName}`);
  };

  const visibleSections = useMemo(() => {
    if (!statusFilter) return iepState.sections;
    return iepState.sections.filter((s) => s.status === statusFilter);
  }, [iepState.sections, statusFilter]);

  const modalPages = docModalQuery.data?.index?.pages ?? [];
  const activeModalPage =
    modalPages.find((p) => p.pdfPageNumber === inspectedPage) ?? modalPages[0] ?? null;

  return (
    <>
      {/* ── LEFT HEADER: IEP SECTIONS (12) ── */}
      <div
        style={{ left: "3.0%", top: "23.6%", width: "16.2%", height: "4.0%" }}
        className="pointer-events-none absolute z-20 flex items-center justify-center text-center"
      >
        <span className="wp-rre-serif font-extrabold text-[clamp(11.5px,1.0cqw,19px)] tracking-[0.04em] text-[#1A1004] drop-shadow-[0_1px_0_rgba(255,246,216,0.6)]">
          IEP SECTIONS ({iepState.sections.length})
        </span>
      </div>

      {/* ── LEFT LIST: 12 INTERACTIVE IEP SECTION ROWS WITH 4K FRESNEL LAMPS ── */}
      <aside
        style={{ left: "1.6%", top: "28.6%", width: "18.8%", height: "51.6%" }}
        className="wp-rre-dark-scroll absolute z-20 overflow-y-auto px-[0.22cqw] py-[0.18cqw] flex flex-col justify-between gap-[0.15cqw]"
      >
        {visibleSections.map((sec) => {
          const isSelected = sec.id === activeSection.id;
          const lamp = mapIepStatusToLamp(sec.status);
          const displayLabel =
            sec.id === "annual_goals"
              ? `${sec.shortTitle} (${iepState.goals.length})`
              : sec.shortTitle;
          return (
            <button
              key={sec.id}
              type="button"
              onClick={() => setSelectedSectionId(sec.id)}
              className={`w-full flex-1 min-h-[1.92cqw] rounded-[4px] px-[0.3cqw] flex items-center gap-[0.28cqw] text-left cursor-pointer transition-all ${
                isSelected ? "wp-rre-s03-reg-row-active" : "wp-rre-s03-reg-row"
              }`}
            >
              <img
                src={`/assets/records-review/lamps/lamp-${lamp}.png?v=${LAMP_V}`}
                alt={sec.status}
                draggable={false}
                className={`wp-rre-lamp wp-rre-lamp-${lamp} w-[1.32cqw] h-[1.32cqw] shrink-0`}
              />
              {renderSectionIcon(sec.iconKey)}
              <span className="wp-rre-serif font-extrabold text-[clamp(10.5px,0.84cqw,15.5px)] text-[#191004] truncate flex-1 leading-none">
                {displayLabel}
              </span>
              <ChevronRight className="w-[0.82cqw] h-[0.82cqw] text-[#3B260A] shrink-0" />
            </button>
          );
        })}
      </aside>

      {/* ── CENTER TOP NAVY HEADER PLAQUE ("IEP Analysis Station") ── */}
      <div
        style={{ left: "32.0%", top: "22.8%", width: "37.8%", height: "7.4%" }}
        className="pointer-events-none absolute z-20 flex flex-col items-center justify-center text-center px-[0.4cqw]"
      >
        <div className="wp-rre-serif font-bold text-[clamp(18px,1.68cqw,32px)] text-[#FFF3D1] leading-none drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]">
          IEP Analysis Station
        </div>
        <div className="text-[clamp(10px,0.78cqw,14.5px)] tracking-[0.17em] text-[#E6C983] uppercase font-semibold mt-[0.2cqw] leading-none">
          — INSPECT · COMPARE · EVALUATE · VERIFY —
        </div>
      </div>

      {/* ── CENTER RIVETED PARCHMENT INSPECTION TABLE (3 COLUMNS) ── */}
      <main
        style={{ left: "25.8%", top: "32.2%", width: "46.2%", height: "34.4%" }}
        className="absolute z-20 px-[0.75cqw] py-[0.45cqw] text-[#1A1004] flex flex-col gap-[0.42cqw] overflow-hidden"
      >
        {/* Top Full Section Heading + Live AI Check Button */}
        <div className="flex items-center justify-between gap-[0.45cqw] shrink-0">
          <div className="flex items-center gap-[0.45cqw] min-w-0">
            <BookOpen className="w-[1.65cqw] h-[1.65cqw] text-[#2B1B08] stroke-[1.9] shrink-0" />
            <h2 className="wp-rre-serif font-extrabold text-[clamp(13px,1.14cqw,21px)] text-[#1A1004] truncate leading-tight">
              {activeSection.fullTitle}
            </h2>
          </div>

          <button
            type="button"
            disabled={aiMutation.isPending}
            onClick={handleRunSectionAi}
            title="Run First Mate AI check on this IEP section using uploaded PDFs"
            className="inline-flex items-center gap-[0.22cqw] px-[0.5cqw] py-[0.16cqw] rounded bg-[#5A2418] hover:bg-[#753020] text-[#FFF3D1] text-[clamp(10px,0.78cqw,14px)] font-bold cursor-pointer shrink-0 shadow-xs transition-colors"
          >
            {aiMutation.isPending ? (
              <Loader2 className="w-[0.82cqw] h-[0.82cqw] animate-spin" />
            ) : (
              <Sparkles className="w-[0.82cqw] h-[0.82cqw] text-[#FFE394]" />
            )}
            <span>AI Check</span>
          </button>
        </div>

        {/* 3 Inspection Columns: What the IEP Says | AI Observations | Advocate Determination */}
        <div className="flex-1 min-h-0 grid grid-cols-3 gap-[0.48cqw]">
          {/* Col 1: What the IEP Says */}
          <div className="wp-rre-s02-parchment-card rounded-[5px] flex flex-col min-h-0 overflow-hidden">
            <div className="wp-rre-s02-plaque px-[0.35cqw] py-[0.22cqw] flex items-center justify-center gap-[0.26cqw] shrink-0">
              <BookOpen className="w-[0.95cqw] h-[0.95cqw] text-[#1A1004] shrink-0" />
              <span className="wp-rre-serif font-extrabold text-[clamp(10.5px,0.88cqw,16.5px)] truncate">
                What the IEP Says
              </span>
            </div>
            <textarea
              value={activeSection.whatIepSays}
              onChange={(e) => updateActiveSection({ whatIepSays: e.target.value })}
              onBlur={() => commitState(iepState)}
              placeholder="Summarize or quote what the Current IEP states for this section…"
              className="wp-rre-parchment-scroll flex-1 w-full resize-none bg-transparent px-[0.48cqw] py-[0.38cqw] text-[clamp(11px,0.88cqw,16.5px)] leading-[1.35] font-medium text-[#1A1004] focus:outline-none focus:bg-[#FFFBF0]/80"
            />
          </div>

          {/* Col 2: AI Observations */}
          <div className="wp-rre-s02-parchment-card rounded-[5px] flex flex-col min-h-0 overflow-hidden">
            <div className="wp-rre-s05-obs-header px-[0.35cqw] py-[0.22cqw] flex items-center justify-center gap-[0.26cqw] shrink-0">
              <Binoculars className="w-[0.95cqw] h-[0.95cqw] text-[#FFF4D4] shrink-0" />
              <span className="wp-rre-serif font-extrabold text-[clamp(10.5px,0.88cqw,16.5px)] text-[#FFF4D4] truncate">
                AI Observations
              </span>
            </div>
            <div className="wp-rre-parchment-scroll flex-1 overflow-y-auto px-[0.42cqw] py-[0.35cqw] space-y-[0.3cqw]">
              {activeSection.observations.map((obs) => (
                <div key={obs.id} className="flex items-start gap-[0.28cqw]">
                  {obs.severity === "ok" ? (
                    <CheckCircle2 className="w-[1.02cqw] h-[1.02cqw] text-[#15803D] fill-[#DCFCE7] shrink-0 mt-[0.1cqw]" />
                  ) : obs.severity === "concern" ? (
                    <AlertCircle className="w-[1.02cqw] h-[1.02cqw] text-[#B91C1C] fill-[#FEE2E2] shrink-0 mt-[0.1cqw]" />
                  ) : (
                    <AlertCircle className="w-[1.02cqw] h-[1.02cqw] text-[#B45309] fill-[#FEF3C7] shrink-0 mt-[0.1cqw]" />
                  )}
                  <p className="text-[clamp(10.5px,0.84cqw,15.5px)] leading-[1.3] font-medium text-[#1F1406]">
                    {obs.text}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Col 3: Advocate Determination */}
          <div className="wp-rre-s02-parchment-card rounded-[5px] flex flex-col min-h-0 overflow-hidden">
            <div className="wp-rre-s02-plaque px-[0.35cqw] py-[0.22cqw] flex items-center justify-center gap-[0.26cqw] shrink-0">
              <User className="w-[0.95cqw] h-[0.95cqw] text-[#1A1004] shrink-0" />
              <span className="wp-rre-serif font-extrabold text-[clamp(10.5px,0.88cqw,16.5px)] truncate">
                Advocate Determination
              </span>
            </div>
            <div className="flex-1 p-[0.4cqw] flex flex-col justify-between gap-[0.28cqw]">
              <button
                type="button"
                onClick={() => handleDetermination("confirm")}
                className={`w-full flex-1 rounded-[5px] px-[0.42cqw] flex items-center gap-[0.32cqw] text-left cursor-pointer transition-all ${
                  activeSection.determination === "confirm"
                    ? "bg-[#DDECC6] border-[1.5px] border-[#4D7C0F] text-[#1A2E05] shadow-xs"
                    : "bg-[#FFFBF0]/80 border border-[#9E7B42]/60 text-[#1A1004] hover:bg-[#F4E9CC]"
                }`}
              >
                <CheckCircle2 className="w-[1.08cqw] h-[1.08cqw] text-[#15803D] fill-[#DCFCE7] shrink-0" />
                <span className="wp-rre-serif font-bold text-[clamp(10.5px,0.84cqw,15.5px)] truncate">
                  Confirm Observation
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleDetermination("clarify")}
                className={`w-full flex-1 rounded-[5px] px-[0.42cqw] flex items-center gap-[0.32cqw] text-left cursor-pointer transition-all ${
                  activeSection.determination === "clarify"
                    ? "bg-[#FEF3C7] border-[1.5px] border-[#B45309] text-[#451A03] shadow-xs"
                    : "bg-[#FFFBF0]/80 border border-[#9E7B42]/60 text-[#1A1004] hover:bg-[#F4E9CC]"
                }`}
              >
                <Pencil className="w-[0.98cqw] h-[0.98cqw] text-[#5B3E16] shrink-0" />
                <span className="wp-rre-serif font-bold text-[clamp(10.5px,0.84cqw,15.5px)] truncate">
                  Edit / Clarify
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleDetermination("dismiss")}
                className={`w-full flex-1 rounded-[5px] px-[0.42cqw] flex items-center gap-[0.32cqw] text-left cursor-pointer transition-all ${
                  activeSection.determination === "dismiss"
                    ? "bg-[#E2E8F0] border-[1.5px] border-[#475569] text-[#0F172A] shadow-xs"
                    : "bg-[#FFFBF0]/80 border border-[#9E7B42]/60 text-[#1A1004] hover:bg-[#F4E9CC]"
                }`}
              >
                <Circle className="w-[0.98cqw] h-[0.98cqw] text-[#64748B] shrink-0" />
                <span className="wp-rre-serif font-bold text-[clamp(10.5px,0.84cqw,15.5px)] truncate">
                  Dismiss / Not an Issue
                </span>
              </button>

              {(activeSection.determination === "clarify" || activeSection.advocateNote) && (
                <input
                  ref={clarifyInputRef}
                  type="text"
                  value={activeSection.advocateNote}
                  onChange={(e) => updateActiveSection({ advocateNote: e.target.value })}
                  onBlur={() => commitState(iepState)}
                  placeholder="Advocate clarification note…"
                  className="w-full rounded border border-amber-700/50 bg-[#FFFDF5] px-[0.35cqw] py-[0.14cqw] text-[clamp(10px,0.8cqw,14.5px)] text-[#2A1906] focus:outline-none"
                />
              )}
            </div>
          </div>
        </div>
      </main>

      {/* ── LOWER-CENTER-LEFT: IEP COMPARISON (Previous IEP ↔ Current IEP) ── */}
      <div
        style={{ left: "26.8%", top: "67.6%", width: "15.0%", height: "3.4%" }}
        className="pointer-events-none absolute z-20 flex items-center justify-center gap-[0.28cqw]"
      >
        <Scale className="w-[1.05cqw] h-[1.05cqw] text-[#1A1004] shrink-0" />
        <span className="wp-rre-serif font-extrabold text-[clamp(11px,0.92cqw,17px)] tracking-[0.04em] text-[#1A1004] truncate">
          IEP COMPARISON
        </span>
      </div>

      <div
        style={{ left: "26.2%", top: "71.4%", width: "16.6%", height: "11.4%" }}
        className="absolute z-20 flex items-center justify-between gap-[0.28cqw] px-[0.42cqw]"
      >
        <button
          type="button"
          onClick={() => handleOpenEvidenceDoc(prevIepPdf?.fileId ?? null, "Previous IEP")}
          className="flex-1 h-[74%] rounded-[5px] bg-[#06152B]/90 border border-[#C5A059]/60 hover:border-[#FFE394] flex flex-col items-center justify-center px-[0.25cqw] text-center cursor-pointer transition-colors"
        >
          <span className="wp-rre-serif font-bold text-[clamp(10.5px,0.84cqw,15.5px)] text-[#FFF4D4] leading-tight">
            Previous IEP
          </span>
          <span className="text-[clamp(10px,0.78cqw,14px)] text-[#C8B99B] truncate max-w-full mt-[0.08cqw]">
            {iepState.previousIepDate}
          </span>
        </button>

        <ArrowLeftRight className="w-[1.1cqw] h-[1.1cqw] text-[#DFBE77] shrink-0" />

        <button
          type="button"
          onClick={() => handleOpenEvidenceDoc(currentIepPdf?.fileId ?? null, "Current IEP")}
          className="flex-1 h-[74%] rounded-[5px] bg-[#6A4512]/80 border-[1.5px] border-[#FFE394] hover:brightness-110 flex flex-col items-center justify-center px-[0.25cqw] text-center cursor-pointer shadow-[0_0_10px_rgba(251,191,36,0.35)] transition-all"
        >
          <span className="wp-rre-serif font-bold text-[clamp(10.5px,0.84cqw,15.5px)] text-[#FFF9E6] leading-tight">
            Current IEP
          </span>
          <span className="text-[clamp(10px,0.78cqw,14px)] text-[#FDE68A] truncate max-w-full mt-[0.08cqw]">
            {iepState.currentIepDate}
          </span>
        </button>
      </div>

      {/* ── LOWER-CENTER-RIGHT: KEY CHANGES IDENTIFIED ── */}
      <div
        style={{ left: "44.4%", top: "67.6%", width: "29.2%", height: "3.2%" }}
        className="pointer-events-none absolute z-20 flex items-center justify-center text-center"
      >
        <span className="wp-rre-serif font-extrabold text-[clamp(11px,0.94cqw,17.5px)] tracking-[0.05em] text-[#1A1004]">
          KEY CHANGES IDENTIFIED
        </span>
      </div>

      <section
        style={{ left: "44.4%", top: "71.2%", width: "29.2%", height: "11.6%" }}
        className="absolute z-20 px-[0.52cqw] py-[0.26cqw] flex flex-col justify-between gap-[0.14cqw] overflow-hidden text-[#1A1004]"
      >
        {iepState.keyChanges.map((row) => {
          const badge = keyChangeBadgeStyle(row.direction);
          return (
            <div
              key={row.id}
              className="flex-1 flex items-center justify-between gap-[0.35cqw] border-b border-[#8C6D3B]/20 last:border-b-0"
            >
              <div className="flex items-center gap-[0.25cqw] min-w-0 flex-1 text-[clamp(10.5px,0.84cqw,15.5px)]">
                <strong className="wp-rre-serif shrink-0">{row.category}:</strong>
                <input
                  type="text"
                  value={row.description}
                  onChange={(e) => {
                    const next = iepState.keyChanges.map((c) =>
                      c.id === row.id ? { ...c, description: e.target.value } : c
                    );
                    setIepState({ ...iepState, keyChanges: next });
                  }}
                  onBlur={() => commitState(iepState)}
                  className="flex-1 min-w-0 bg-transparent hover:bg-[#FFF9EB]/65 focus:bg-white rounded px-[0.18cqw] font-medium focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => handleCycleKeyChange(row.id)}
                title="Click to cycle change indicator"
                className={`px-[0.42cqw] py-[0.04cqw] rounded-full border font-bold text-[clamp(10px,0.78cqw,14px)] shrink-0 cursor-pointer transition-transform active:scale-95 ${badge.cls}`}
              >
                {badge.prefix} {row.direction}
              </button>
            </div>
          );
        })}
      </section>

      {/* ── RIGHT COLUMN: STUDENT CARD + SMART GOAL INSPECTOR + EVIDENCE & DOCUMENTS ── */}
      <IepSmartGoalAndEvidenceColumn
        coords={RIGHT_COL_COORDS}
        studentFullName={studentFullName}
        currentIepDate={iepState.currentIepDate}
        onChangeIepDate={(val, commit) => {
          const next = { ...iepState, currentIepDate: val };
          if (commit) commitState(next);
          else setIepState(next);
        }}
        goals={iepState.goals}
        selectedGoalIdx={selectedGoalIdx}
        onSelectGoalIdx={setSelectedGoalIdx}
        onAddGoal={handleAddGoal}
        onCycleSmartLetter={handleCycleSmartLetter}
        onUpdateGoalSummary={handleUpdateGoalSummary}
        evidenceDocs={evidenceDocs}
        onOpenEvidenceDoc={handleOpenEvidenceDoc}
        bundle={bundle}
      />

      {/* ── BOTTOM-LEFT: INDICATOR KEY ── */}
      <div
        style={{ left: "16.2%", top: "86.2%", width: "11.2%", height: "3.2%" }}
        className="pointer-events-none absolute z-20 flex items-center justify-center text-center"
      >
        <span className="wp-rre-serif font-extrabold text-[clamp(10px,0.84cqw,15.5px)] tracking-[0.04em] text-[#1A1004]">
          INDICATOR KEY
        </span>
      </div>

      <div
        style={{ left: "8.2%", top: "89.2%", width: "27.2%", height: "8.4%" }}
        className="absolute z-20 grid grid-cols-5 gap-[0.14cqw] items-center px-[0.22cqw]"
      >
        {IEP_INDICATOR_KEY.map((item) => {
          const isFilter = statusFilter === item.status;
          return (
            <button
              key={item.status}
              type="button"
              onClick={() =>
                setStatusFilter((curr) => (curr === item.status ? null : item.status))
              }
              title={`Filter IEP sections: ${item.title}`}
              className={`h-full rounded-[4px] flex flex-col items-center justify-center text-center px-[0.06cqw] cursor-pointer transition-all ${
                isFilter ? "bg-[#1C1206]/18 ring-1 ring-[#1A1004]" : "hover:bg-[#1C1206]/10"
              }`}
            >
              <img
                src={`/assets/records-review/lamps/lamp-${item.lamp}.png?v=${LAMP_V}`}
                alt={item.title}
                draggable={false}
                className={`wp-rre-lamp wp-rre-lamp-${item.lamp} w-[1.7cqw] h-[1.7cqw] shrink-0`}
              />
              <span className="text-[clamp(8.5px,0.62cqw,11.5px)] font-extrabold leading-[1.04] text-[#1A1004] mt-[0.12cqw]">
                {item.title}
              </span>
            </button>
          );
        })}
      </div>

      {/* ── BOTTOM-CENTER: EMERALD GLASS "CONFIRM IEP ANALYSIS >" BUTTON ── */}
      <button
        type="button"
        data-crofty-target="rre-s05-confirm"
        disabled={isSaving}
        onClick={handleConfirmIepAnalysis}
        style={{ left: "38.4%", top: "87.2%", width: "31.6%", height: "8.8%" }}
        className="wp-rre-begin-btn absolute z-20 rounded-full flex items-center justify-center gap-[0.55cqw] px-[1.0cqw] cursor-pointer transition-all active:scale-[0.99]"
      >
        <span className="wp-rre-serif font-extrabold text-[clamp(16px,1.54cqw,29px)] tracking-[0.06em] text-[#FFF9E4] drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)] truncate">
          CONFIRM IEP ANALYSIS
        </span>
        <ChevronRight className="w-[1.65cqw] h-[1.65cqw] text-[#FFF9E4] stroke-[2.8] shrink-0 drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]" />
      </button>

      {/* ── BOTTOM-RIGHT: BRASS "Next: Alignment >" BUTTON ── */}
      <button
        type="button"
        onClick={() => onSelectStep(6)}
        style={{ left: "73.0%", top: "88.2%", width: "13.6%", height: "6.8%" }}
        className="absolute z-20 rounded-full flex items-center justify-center gap-[0.3cqw] px-[0.45cqw] hover:brightness-110 active:scale-[0.98] cursor-pointer transition-all"
      >
        <span className="wp-rre-serif font-extrabold text-[clamp(11px,0.94cqw,17.5px)] leading-[1.06] text-[#1A1004] text-center drop-shadow-[0_1px_0_rgba(255,245,214,0.6)]">
          Next:
          <br />
          Alignment
        </span>
        <ChevronRight className="w-[1.1cqw] h-[1.1cqw] text-[#1A1004] stroke-[2.5] shrink-0" />
      </button>

      {/* ── LIVE IEP / EVALUATION PDF INSPECTOR MODAL ── */}
      <Dialog open={Boolean(inspectedDoc)} onOpenChange={(o) => !o && setInspectedDoc(null)}>
        <DialogContent className="bg-[#06152B] border border-[#C5A059]/65 text-[#FFF4D4] max-w-2xl">
          <DialogHeader>
            <DialogTitle className="font-serif text-xl text-[#FFF4D4]">
              {inspectedDoc?.label} — {docModalQuery.data?.fileName || "Document Inspector"}
            </DialogTitle>
            <DialogDescription className="text-sm text-[#C6B697]">
              Live native + OCR extracted pages for {studentFullName}
            </DialogDescription>
          </DialogHeader>

          <div className="flex items-center justify-between text-sm border-b border-[#3A2C18] pb-2">
            <span className="text-[#C6B697]">
              Page {inspectedPage} of {Math.max(1, modalPages.length)}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={inspectedPage <= 1}
                onClick={() => setInspectedPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#C5A059]/50 text-xs hover:bg-white/10 disabled:opacity-35 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" /> Prev
              </button>
              <button
                type="button"
                disabled={inspectedPage >= modalPages.length}
                onClick={() => setInspectedPage((p) => Math.min(modalPages.length, p + 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#C5A059]/50 text-xs hover:bg-white/10 disabled:opacity-35 cursor-pointer"
              >
                Next <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="max-h-[55vh] overflow-y-auto rounded-lg bg-[#FDF8EC] text-[#1A1004] p-4 text-sm leading-relaxed whitespace-pre-wrap">
            {docModalQuery.isLoading ? (
              <div className="flex items-center gap-2 text-slate-600">
                <Loader2 className="w-4 h-4 animate-spin" /> Resolving &amp; indexing PDF pages…
              </div>
            ) : activeModalPage ? (
              activeModalPage.extractedText || "No text detected on this page."
            ) : (
              docModalQuery.data?.message || "Document content unavailable."
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
