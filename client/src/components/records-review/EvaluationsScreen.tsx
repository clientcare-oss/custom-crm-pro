import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  Brain,
  CheckCircle2,
  ChevronRight,
  FileText,
  Hand,
  MessageSquare,
  Monitor,
  Plus,
} from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import type { PreparedStudentRecordsBundle } from "../../../../server/services/recordsReviewBundle";
import {
  buildInitialStep4EvaluationsState,
  classifyStandardScore,
  cycleCoverageStatus,
  EVAL_INDICATOR_KEY,
  mapEvalStatusToLamp,
  type EvalCategoryId,
  type EvalScoreRow,
  type EvalStatus,
  type EvalTabId,
  type EvaluationRecordItem,
  type ScoreClassification,
  type Step4EvaluationsState,
} from "./evaluationsData";
import {
  EvaluationsHistoricalMachine,
  type HistoricalMachineCoords,
} from "./EvaluationsHistoricalMachine";
import {
  EvaluationsRightColumn,
  type EvalRightColumnCoords,
} from "./EvaluationsRightColumn";

const LAMP_V = "20261208-unified4k";

const EVAL_TABS: Array<{ id: EvalTabId; label: string }> = [
  { id: "results", label: "Results" },
  { id: "strengths", label: "Strengths" },
  { id: "needs", label: "Needs" },
  { id: "recommendations", label: "Recommendations" },
  { id: "limitations", label: "Limitations" },
];

const HISTORICAL_COORDS: HistoricalMachineCoords = {
  titlePlaque: { left: "42.2%", top: "60.2%", width: "18.0%", height: "3.4%" },
  leftDial: { left: "30.8%", top: "61.8%", width: "11.6%", height: "20.2%" },
  centerDrum: { left: "46.8%", top: "67.2%", width: "8.8%", height: "8.2%" },
  centerLabel: { left: "46.2%", top: "75.6%", width: "10.0%", height: "7.8%" },
  rightDial: { left: "59.8%", top: "61.8%", width: "11.6%", height: "20.2%" },
};

const RIGHT_COLUMN_COORDS: EvalRightColumnCoords = {
  viewerHeader: { left: "80.2%", top: "23.4%", width: "17.6%", height: "3.6%" },
  viewerPaper: { left: "79.8%", top: "28.4%", width: "18.4%", height: "25.8%" },
  viewerPager: { left: "79.6%", top: "54.4%", width: "18.8%", height: "3.6%" },
  coverageHeader: { left: "80.8%", top: "60.4%", width: "16.4%", height: "3.2%" },
  coverageBody: { left: "79.4%", top: "64.2%", width: "19.2%", height: "20.4%" },
};

function renderEvalIcon(id: EvalCategoryId, className = "w-[1.5cqw] h-[1.5cqw] text-[#261706] shrink-0") {
  switch (id) {
    case "psychoeducational":
      return <Brain className={className} />;
    case "speech_language":
      return <MessageSquare className={className} />;
    case "occupational_therapy":
      return <Hand className={className} />;
    case "functional_behavior":
      return <Activity className={className} />;
    case "assistive_technology":
      return <Monitor className={className} />;
    default:
      return <FileText className={className} />;
  }
}

function classificationBadgeClass(cls: ScoreClassification): string {
  switch (cls) {
    case "Below Average":
      return "bg-[#F4B8AE] text-[#69160E]";
    case "Low Average":
      return "bg-[#F7D7A8] text-[#6B3B0A]";
    case "Average":
      return "bg-[#CFE4B9] text-[#224B16]";
    default:
      return "bg-[#B7E4C7] text-[#0F4C2B]";
  }
}

interface EvaluationsScreenProps {
  studentId: number;
  studentFullName: string;
  student:
    | {
        iepEligibility?: string | null;
        diagnosis?: string | null;
        medicalDiagnoses?: string | null;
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
  onSaveStep4Evaluations: (evalState: Step4EvaluationsState, nextStep?: number) => void;
}

/**
 * PG-056-S04 · Records Review Engine → 04 Evaluations ("Evaluation Analysis Station")
 * Renders cleanly below the untouched permanent 4K top header & 9 wide brass ovals.
 */
export function EvaluationsScreen({
  studentId,
  studentFullName,
  student,
  session,
  bundle,
  isSaving,
  onSelectStep,
  onSaveStep4Evaluations,
}: EvaluationsScreenProps) {
  const hydratedSigRef = useRef<string>("");
  const [evalState, setEvalState] = useState<Step4EvaluationsState>(() =>
    buildInitialStep4EvaluationsState(null, student, bundle)
  );
  const [selectedEvalId, setSelectedEvalId] = useState<EvalCategoryId>("psychoeducational");
  const [activeTab, setActiveTab] = useState<EvalTabId>("results");
  const [selectedRowIdx, setSelectedRowIdx] = useState<number>(0);
  const [statusFilter, setStatusFilter] = useState<EvalStatus | null>(null);

  // Document Viewer state (prioritize evaluation PDFs first)
  const pdfList = useMemo(() => {
    const allPdfs = (bundle?.documents ?? []).filter((d) => d.isPdf);
    const evalFirst = [
      ...allPdfs.filter(
        (d) => d.recordGroup === "school_evaluation" || d.recordGroup === "outside_evaluation"
      ),
      ...allPdfs.filter(
        (d) => d.recordGroup !== "school_evaluation" && d.recordGroup !== "outside_evaluation"
      ),
    ];
    return evalFirst;
  }, [bundle?.documents]);

  const [selectedPdfIdx, setSelectedPdfIdx] = useState(0);
  const [viewerPage, setViewerPage] = useState(1);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");

  useEffect(() => {
    const sig = `${studentId}:${session?.stepDataJson ?? ""}:${bundle?.documents.length ?? 0}`;
    if (hydratedSigRef.current === sig) return;
    hydratedSigRef.current = sig;

    let savedStep4: unknown = null;
    try {
      const parsed = session?.stepDataJson ? JSON.parse(session.stepDataJson) : null;
      savedStep4 = parsed?.step_4_evaluations ?? null;
    } catch {
      savedStep4 = null;
    }
    setEvalState(buildInitialStep4EvaluationsState(savedStep4, student, bundle));
  }, [studentId, session?.stepDataJson, bundle, student]);

  const activeEval: EvaluationRecordItem =
    evalState.evaluations.find((e) => e.id === selectedEvalId) ?? evalState.evaluations[0];

  const activePdf = pdfList[selectedPdfIdx] ?? pdfList[0] ?? null;
  const activeFileId = activePdf?.fileId ?? 0;

  const docQuery = trpc.recordsReviewEngine.getDocument.useQuery(
    {
      studentContactId: studentId,
      fileId: activeFileId,
      includePdfBase64: false,
    },
    { enabled: activeFileId > 0 }
  );

  const searchQuery = trpc.recordsReviewEngine.searchDocument.useQuery(
    {
      studentContactId: studentId,
      fileId: activeFileId,
      query: searchTerm.trim(),
    },
    { enabled: activeFileId > 0 && searchTerm.trim().length >= 2 }
  );

  const commitState = (next: Step4EvaluationsState, nextStep?: number) => {
    const stamped: Step4EvaluationsState = {
      ...next,
      updatedAt: new Date().toISOString(),
    };
    setEvalState(stamped);
    onSaveStep4Evaluations(stamped, nextStep);
  };

  const updateActiveEval = (patch: Partial<EvaluationRecordItem>, commit = false) => {
    const next: Step4EvaluationsState = {
      ...evalState,
      evaluations: evalState.evaluations.map((ev) =>
        ev.id === activeEval.id ? { ...ev, ...patch } : ev
      ),
    };
    if (commit) {
      commitState(next);
    } else {
      setEvalState(next);
    }
  };

  const handleUpdateScoreRow = (
    rowId: string,
    patch: Partial<EvalScoreRow>,
    commit = false
  ) => {
    const nextResults = activeEval.results.map((r) => {
      if (r.id !== rowId) return r;
      const merged = { ...r, ...patch };
      if (patch.standardScore !== undefined) {
        merged.classification = classifyStandardScore(patch.standardScore);
      }
      return merged;
    });
    updateActiveEval({ results: nextResults }, commit);
  };

  const handleAddScoreRow = () => {
    const newRow: EvalScoreRow = {
      id: `score-${Date.now()}`,
      area: "New Subtest / Domain",
      standardScore: 85,
      percentile: "16th",
      classification: "Low Average",
      previousScore: 85,
      previousPercentile: "16th",
      previousDate: "Prior Evaluation",
    };
    const nextResults = [...activeEval.results, newRow];
    updateActiveEval({ results: nextResults }, true);
    setSelectedRowIdx(nextResults.length - 1);
  };

  const handleSelectEval = (ev: EvaluationRecordItem) => {
    setSelectedEvalId(ev.id);
    setSelectedRowIdx(0);
    if (ev.linkedFileId) {
      const idx = pdfList.findIndex((p) => p.fileId === ev.linkedFileId);
      if (idx >= 0) {
        setSelectedPdfIdx(idx);
        setViewerPage(1);
      }
    }
  };

  const handleCycleCoverage = (coverageId: string) => {
    const nextCoverage = evalState.coverage.map((c) => {
      if (c.id !== coverageId) return c;
      const cycled = cycleCoverageStatus(c.status);
      return { ...c, status: cycled.status, detail: cycled.detail };
    });
    commitState({ ...evalState, coverage: nextCoverage });
  };

  const handleConfirmEvaluations = () => {
    commitState(evalState, 5);
    toast.success(`Evaluation findings confirmed for ${studentFullName}`);
  };

  const visibleEvaluations = useMemo(() => {
    if (!statusFilter) return evalState.evaluations;
    return evalState.evaluations.filter((e) => e.status === statusFilter);
  }, [evalState.evaluations, statusFilter]);

  const highlightKeywords = useMemo(() => {
    const base = [...(activeEval?.highlightKeywords ?? [])];
    if (searchTerm.trim().length >= 2) base.unshift(searchTerm.trim());
    return base;
  }, [activeEval?.highlightKeywords, searchTerm]);

  return (
    <>
      {/* ── LEFT UPPER HEADER: EVALUATIONS (6) ── */}
      <div
        style={{ left: "4.0%", top: "24.4%", width: "15.2%", height: "3.6%" }}
        className="pointer-events-none absolute z-20 flex items-center justify-center text-center"
      >
        <span className="wp-rre-serif font-extrabold text-[clamp(11.5px,1.02cqw,19px)] tracking-[0.05em] text-[#1A1004] drop-shadow-[0_1px_0_rgba(255,246,216,0.6)]">
          EVALUATIONS ({evalState.evaluations.length})
        </span>
      </div>

      {/* ── LEFT UPPER BAY: 6 EVALUATION CARDS WITH 4K FRESNEL PILOT LAMPS ── */}
      <aside
        style={{ left: "1.8%", top: "29.0%", width: "19.6%", height: "40.0%" }}
        className="wp-rre-dark-scroll absolute z-20 overflow-y-auto px-[0.28cqw] py-[0.25cqw] flex flex-col justify-between gap-[0.26cqw]"
      >
        {visibleEvaluations.map((ev) => {
          const isSelected = ev.id === activeEval.id;
          const lamp = mapEvalStatusToLamp(ev.status);
          return (
            <button
              key={ev.id}
              type="button"
              onClick={() => handleSelectEval(ev)}
              className={`w-full flex-1 min-h-[2.85cqw] rounded-[5px] px-[0.36cqw] py-[0.22cqw] flex items-center gap-[0.34cqw] text-left cursor-pointer transition-all ${
                isSelected ? "wp-rre-s03-reg-row-active" : "wp-rre-s03-reg-row"
              }`}
            >
              <img
                src={`/assets/records-review/lamps/lamp-${lamp}.png?v=${LAMP_V}`}
                alt={ev.status}
                draggable={false}
                className={`wp-rre-lamp wp-rre-lamp-${lamp} w-[1.68cqw] h-[1.68cqw] shrink-0`}
              />
              {renderEvalIcon(ev.id, "w-[1.35cqw] h-[1.35cqw] text-[#2A1906] shrink-0")}
              <div className="flex-1 min-w-0 leading-[1.12]">
                <div className="wp-rre-serif font-extrabold text-[clamp(11.5px,0.94cqw,17.5px)] text-[#191004] truncate">
                  {ev.shortTitle}
                </div>
                <div className="text-[clamp(10px,0.78cqw,14px)] font-semibold text-[#422B0D] truncate">
                  {ev.date}
                </div>
              </div>
              <ChevronRight className="w-[0.95cqw] h-[0.95cqw] text-[#3B260A] shrink-0" />
            </button>
          );
        })}
      </aside>

      {/* ── LEFT LOWER BAY: INDICATOR KEY ── */}
      <div
        style={{ left: "5.8%", top: "71.2%", width: "14.0%", height: "3.4%" }}
        className="pointer-events-none absolute z-20 flex items-center justify-center text-center"
      >
        <span className="wp-rre-serif font-extrabold text-[clamp(11px,0.96cqw,18px)] tracking-[0.05em] text-[#1A1004] drop-shadow-[0_1px_0_rgba(255,246,216,0.6)]">
          INDICATOR KEY
        </span>
      </div>

      <div
        style={{ left: "1.6%", top: "74.8%", width: "22.0%", height: "11.2%" }}
        className="absolute z-20 grid grid-cols-5 gap-[0.14cqw] items-center px-[0.16cqw]"
      >
        {EVAL_INDICATOR_KEY.map((item) => {
          const isFilter = statusFilter === item.status;
          return (
            <button
              key={item.status}
              type="button"
              onClick={() =>
                setStatusFilter((curr) => (curr === item.status ? null : item.status))
              }
              title={`Filter evaluations: ${item.title}`}
              className={`h-full rounded-[4px] flex flex-col items-center justify-center text-center px-[0.08cqw] cursor-pointer transition-all ${
                isFilter ? "bg-[#1C1206]/18 ring-1 ring-[#1A1004]" : "hover:bg-[#1C1206]/10"
              }`}
            >
              <img
                src={`/assets/records-review/lamps/lamp-${item.lamp}.png?v=${LAMP_V}`}
                alt={item.title}
                draggable={false}
                className={`wp-rre-lamp wp-rre-lamp-${item.lamp} w-[1.85cqw] h-[1.85cqw] shrink-0`}
              />
              <span className="wp-rre-serif font-extrabold text-[clamp(9.5px,0.72cqw,13.5px)] leading-[1.04] text-[#1A1004] mt-[0.12cqw]">
                {item.title}
              </span>
              <span className="text-[clamp(8.5px,0.58cqw,11px)] font-semibold leading-[1.02] text-[#3B260A] mt-[0.04cqw]">
                {item.sub}
              </span>
            </button>
          );
        })}
      </div>

      {/* ── CENTER TOP NAVY HEADER PLAQUE ("Evaluation Analysis Station") ── */}
      <div
        style={{ left: "31.8%", top: "22.2%", width: "38.4%", height: "7.4%" }}
        className="pointer-events-none absolute z-20 flex flex-col items-center justify-center text-center px-[0.4cqw]"
      >
        <div className="wp-rre-serif font-bold text-[clamp(18px,1.68cqw,32px)] text-[#FFF3D1] leading-none drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]">
          Evaluation Analysis Station
        </div>
        <div className="text-[clamp(10px,0.78cqw,14.5px)] tracking-[0.16em] text-[#E6C983] uppercase font-semibold mt-[0.2cqw] leading-none">
          — REVIEW · COMPARE · ANALYZE · IDENTIFY GAPS —
        </div>
      </div>

      {/* ── CENTER UPPER PARCHMENT WORKSPACE (Tabs + Score Table + Evaluation Summary) ── */}
      <main
        style={{ left: "24.6%", top: "30.8%", width: "52.8%", height: "27.6%" }}
        className="absolute z-20 px-[0.72cqw] py-[0.42cqw] text-[#1A1004] grid grid-cols-[1.82fr_1fr] gap-[0.6cqw] overflow-hidden"
      >
        {/* Left ~65%: Evaluation Header + 5 Antique Folder Tabs + Content */}
        <div className="flex flex-col min-h-0 overflow-hidden">
          {/* Header Row: Icon + Editable Title/Evaluator/Date + Status Dropdown */}
          <div className="flex items-start justify-between gap-[0.45cqw] pb-[0.26cqw] shrink-0">
            <div className="flex items-center gap-[0.45cqw] min-w-0 flex-1">
              {renderEvalIcon(activeEval.id, "w-[1.95cqw] h-[1.95cqw] text-[#2B1B08] shrink-0")}
              <div className="min-w-0 flex-1">
                <input
                  type="text"
                  value={activeEval.fullTitle}
                  onChange={(e) => updateActiveEval({ fullTitle: e.target.value })}
                  onBlur={() => commitState(evalState)}
                  className="w-full wp-rre-serif font-extrabold text-[clamp(14px,1.26cqw,23px)] text-[#1A1004] bg-transparent hover:bg-[#FFF9EB]/60 focus:bg-[#FFFDF5] rounded px-[0.2cqw] leading-tight focus:outline-none"
                />
                <div className="flex items-center gap-[0.35cqw] text-[clamp(10.5px,0.82cqw,15px)] text-[#3B260A] font-medium">
                  <span className="font-bold shrink-0">Evaluator:</span>
                  <input
                    type="text"
                    value={activeEval.evaluator}
                    onChange={(e) => updateActiveEval({ evaluator: e.target.value })}
                    onBlur={() => commitState(evalState)}
                    className="flex-1 min-w-0 bg-transparent hover:bg-[#FFF9EB]/60 focus:bg-[#FFFDF5] rounded px-[0.18cqw] focus:outline-none"
                  />
                  <span className="opacity-50">|</span>
                  <span className="font-bold shrink-0">Date:</span>
                  <input
                    type="text"
                    value={activeEval.date}
                    onChange={(e) => updateActiveEval({ date: e.target.value })}
                    onBlur={() => commitState(evalState)}
                    className="w-[7.2cqw] bg-transparent hover:bg-[#FFF9EB]/60 focus:bg-[#FFFDF5] rounded px-[0.18cqw] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <select
              aria-label="Evaluation Verification Status"
              value={activeEval.status}
              onChange={(e) =>
                updateActiveEval({ status: e.target.value as EvalStatus }, true)
              }
              className="rounded border border-[#8C6D3B]/75 bg-[#FFF6DF] px-[0.35cqw] py-[0.12cqw] text-[clamp(10px,0.8cqw,14.5px)] font-bold text-[#1A1004] cursor-pointer focus:outline-none shrink-0"
            >
              <option value="verified">Verified</option>
              <option value="in_review">In Review</option>
              <option value="consider">Consider</option>
              <option value="gap">Gap</option>
              <option value="na">N/A</option>
            </select>
          </div>

          {/* 5 Antique Leather Folder Tabs */}
          <div className="flex items-end gap-[0.18cqw] shrink-0">
            {EVAL_TABS.map((t) => {
              const isAct = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`px-[0.52cqw] py-[0.18cqw] rounded-t-[5px] wp-rre-serif text-[clamp(10.5px,0.84cqw,15.5px)] cursor-pointer transition-all ${
                    isAct
                      ? "wp-rre-s04-tab-active text-[#FFF7DF] font-extrabold"
                      : "wp-rre-s04-tab-idle text-[#EAD7B1] hover:text-white font-semibold"
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
            {activeTab === "results" && (
              <button
                type="button"
                onClick={handleAddScoreRow}
                title="Add score row"
                className="ml-auto mb-[0.12cqw] inline-flex items-center gap-[0.16cqw] px-[0.38cqw] py-[0.08cqw] rounded bg-[#5A3918] hover:bg-[#70471E] text-[#FFF3D1] text-[clamp(10px,0.76cqw,13.5px)] font-bold cursor-pointer"
              >
                <Plus className="w-[0.78cqw] h-[0.78cqw]" />
                Row
              </button>
            )}
          </div>

          {/* Tab Body */}
          <div className="wp-rre-parchment-scroll flex-1 overflow-y-auto rounded-b-[5px] rounded-tr-[5px] border border-[#8C6D3B]/65 bg-[#FDF5E3]/92">
            {activeTab === "results" ? (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#8C6D3B]/45 bg-[#EFE0BE]/85 text-[clamp(10px,0.8cqw,14.5px)] font-extrabold text-[#2B1B07]">
                    <th className="py-[0.22cqw] px-[0.4cqw]">Area of Assessment</th>
                    <th className="py-[0.22cqw] px-[0.3cqw] text-center">Standard Score</th>
                    <th className="py-[0.22cqw] px-[0.3cqw] text-center">Percentile</th>
                    <th className="py-[0.22cqw] px-[0.35cqw] text-center">Classification</th>
                  </tr>
                </thead>
                <tbody>
                  {activeEval.results.map((r, idx) => {
                    const isRowSelected = idx === selectedRowIdx;
                    return (
                      <tr
                        key={r.id}
                        onClick={() => setSelectedRowIdx(idx)}
                        className={`border-b border-[#8C6D3B]/20 last:border-b-0 text-[clamp(10.5px,0.86cqw,16px)] cursor-pointer transition-colors ${
                          isRowSelected ? "bg-[#FBE7B5]/85" : "hover:bg-[#FFF9EB]"
                        }`}
                      >
                        <td className="py-[0.14cqw] px-[0.36cqw]">
                          <input
                            type="text"
                            value={r.area}
                            onChange={(e) => handleUpdateScoreRow(r.id, { area: e.target.value })}
                            onBlur={() => commitState(evalState)}
                            className="w-full bg-transparent font-semibold text-[#1A1004] focus:bg-white rounded px-[0.16cqw] focus:outline-none"
                          />
                        </td>
                        <td className="py-[0.14cqw] px-[0.2cqw] text-center">
                          <input
                            type="text"
                            inputMode="numeric"
                            value={r.standardScore ?? ""}
                            onChange={(e) => {
                              const raw = e.target.value.trim();
                              const n = raw ? Number(raw) : null;
                              handleUpdateScoreRow(r.id, {
                                standardScore: n !== null && Number.isFinite(n) ? Math.round(n) : null,
                              });
                            }}
                            onBlur={() => commitState(evalState)}
                            placeholder="—"
                            className="w-[3.2cqw] bg-transparent text-center font-bold text-[#1A1004] focus:bg-white rounded focus:outline-none"
                          />
                        </td>
                        <td className="py-[0.14cqw] px-[0.2cqw] text-center">
                          <input
                            type="text"
                            value={r.percentile}
                            onChange={(e) =>
                              handleUpdateScoreRow(r.id, { percentile: e.target.value })
                            }
                            onBlur={() => commitState(evalState)}
                            className="w-[3.2cqw] bg-transparent text-center font-semibold text-[#2B1B08] focus:bg-white rounded focus:outline-none"
                          />
                        </td>
                        <td className="py-[0.14cqw] px-[0.28cqw] text-center">
                          <span
                            className={`inline-block px-[0.45cqw] py-[0.06cqw] rounded-[3px] font-bold text-[clamp(10px,0.78cqw,14px)] ${classificationBadgeClass(r.classification)}`}
                          >
                            {r.classification}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <textarea
                value={
                  activeTab === "strengths"
                    ? activeEval.strengths
                    : activeTab === "needs"
                    ? activeEval.needs
                    : activeTab === "recommendations"
                    ? activeEval.recommendations
                    : activeEval.limitations
                }
                onChange={(e) => {
                  const v = e.target.value;
                  if (activeTab === "strengths") updateActiveEval({ strengths: v });
                  else if (activeTab === "needs") updateActiveEval({ needs: v });
                  else if (activeTab === "recommendations") updateActiveEval({ recommendations: v });
                  else updateActiveEval({ limitations: v });
                }}
                onBlur={() => commitState(evalState)}
                placeholder={`Enter ${activeTab} extracted from ${activeEval.fullTitle}…`}
                className="w-full h-full resize-none bg-transparent p-[0.55cqw] text-[clamp(11.5px,0.92cqw,17px)] leading-[1.38] text-[#1A1004] focus:outline-none"
              />
            )}
          </div>
        </div>

        {/* Right ~35%: EVALUATION SUMMARY Card */}
        <div className="wp-rre-s02-parchment-card rounded-[6px] flex flex-col min-h-0 overflow-hidden">
          <div className="wp-rre-s02-plaque px-[0.35cqw] py-[0.2cqw] text-center shrink-0">
            <span className="wp-rre-serif font-extrabold text-[clamp(11px,0.9cqw,17px)] tracking-[0.04em]">
              EVALUATION SUMMARY
            </span>
          </div>
          <div className="wp-rre-parchment-scroll flex-1 overflow-y-auto px-[0.48cqw] py-[0.34cqw] space-y-[0.28cqw]">
            {(
              [
                {
                  key: "summaryEligibility",
                  title: "Primary Eligibility Support",
                  val: activeEval.summaryEligibility,
                },
                {
                  key: "summaryNeeds",
                  title: "Key Areas of Need",
                  val: activeEval.summaryNeeds,
                },
                {
                  key: "summaryRecommendations",
                  title: "Evaluator Recommendations",
                  val: activeEval.summaryRecommendations,
                },
                {
                  key: "summaryLimitations",
                  title: "Testing Limitations",
                  val: activeEval.summaryLimitations,
                },
              ] as const
            ).map((item) => (
              <div key={item.key} className="flex items-start gap-[0.3cqw]">
                <CheckCircle2 className="w-[1.08cqw] h-[1.08cqw] text-[#15803D] fill-[#DCFCE7] shrink-0 mt-[0.1cqw]" />
                <div className="min-w-0 flex-1 leading-[1.16]">
                  <div className="wp-rre-serif font-extrabold text-[clamp(10.5px,0.84cqw,15.5px)] text-[#1A1004]">
                    {item.title}
                  </div>
                  <input
                    type="text"
                    value={item.val}
                    onChange={(e) =>
                      updateActiveEval({ [item.key]: e.target.value } as Partial<EvaluationRecordItem>)
                    }
                    onBlur={() => commitState(evalState)}
                    className="w-full bg-transparent hover:bg-[#FFF9EB]/65 focus:bg-white rounded px-[0.14cqw] text-[clamp(10px,0.8cqw,14.5px)] font-medium text-[#3B260A] focus:outline-none"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </main>

      {/* ── CENTER LOWER TWIN-DIAL MACHINE: HISTORICAL COMPARISON ── */}
      <EvaluationsHistoricalMachine
        coords={HISTORICAL_COORDS}
        currentEvalDate={activeEval.date}
        rows={activeEval.results}
        selectedRowIdx={selectedRowIdx}
        onSelectRowIdx={setSelectedRowIdx}
        onUpdateRow={handleUpdateScoreRow}
      />

      {/* ── RIGHT COLUMN: DOCUMENT VIEWER + EVALUATION COVERAGE ── */}
      <EvaluationsRightColumn
        coords={RIGHT_COLUMN_COORDS}
        studentFullName={studentFullName}
        pdfList={pdfList}
        selectedPdfIdx={selectedPdfIdx}
        onChangePdfIdx={setSelectedPdfIdx}
        viewerPage={viewerPage}
        onChangeViewerPage={setViewerPage}
        searchOpen={searchOpen}
        onToggleSearch={() => setSearchOpen((o) => !o)}
        searchTerm={searchTerm}
        onChangeSearchTerm={setSearchTerm}
        searchHits={searchQuery.data?.hits}
        searchTotalMatches={searchQuery.data?.totalMatches ?? 0}
        activeDoc={docQuery.data}
        isLoadingDoc={docQuery.isLoading}
        highlightKeywords={highlightKeywords}
        coverage={evalState.coverage}
        onCycleCoverage={handleCycleCoverage}
      />

      {/* ── BOTTOM MAHOGANY DESK COMMAND BAR ── */}
      <button
        type="button"
        onClick={() => onSelectStep(3)}
        style={{ left: "22.8%", top: "90.2%", width: "11.2%", height: "6.2%" }}
        className="absolute z-20 rounded-full flex items-center justify-center px-[0.4cqw] hover:brightness-110 active:scale-[0.98] cursor-pointer transition-all"
      >
        <span className="wp-rre-serif font-extrabold text-[clamp(10.5px,0.88cqw,16.5px)] leading-[1.06] text-[#1A1004] text-center drop-shadow-[0_1px_0_rgba(255,245,214,0.6)]">
          « Back:
          <br />
          Parent Concerns
        </span>
      </button>

      <button
        type="button"
        data-crofty-target="rre-s04-confirm"
        disabled={isSaving}
        onClick={handleConfirmEvaluations}
        style={{ left: "35.8%", top: "89.4%", width: "30.8%", height: "7.6%" }}
        className="wp-rre-begin-btn absolute z-20 rounded-full flex items-center justify-center gap-[0.55cqw] px-[1.0cqw] cursor-pointer transition-all active:scale-[0.99]"
      >
        <span className="wp-rre-serif font-extrabold text-[clamp(15px,1.42cqw,27px)] tracking-[0.05em] text-[#FFF9E4] drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)] truncate">
          CONFIRM EVALUATION FINDINGS
        </span>
        <ChevronRight className="w-[1.55cqw] h-[1.55cqw] text-[#FFF9E4] stroke-[2.8] shrink-0 drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]" />
      </button>

      <button
        type="button"
        onClick={() => onSelectStep(5)}
        style={{ left: "68.4%", top: "90.2%", width: "11.2%", height: "6.2%" }}
        className="absolute z-20 rounded-full flex items-center justify-center gap-[0.22cqw] px-[0.4cqw] hover:brightness-110 active:scale-[0.98] cursor-pointer transition-all"
      >
        <span className="wp-rre-serif font-extrabold text-[clamp(10.5px,0.88cqw,16.5px)] leading-[1.06] text-[#1A1004] text-center drop-shadow-[0_1px_0_rgba(255,245,214,0.6)]">
          Next:
          <br />
          IEP Analysis
        </span>
        <ChevronRight className="w-[1.0cqw] h-[1.0cqw] text-[#1A1004] stroke-[2.5] shrink-0" />
      </button>
    </>
  );
}
