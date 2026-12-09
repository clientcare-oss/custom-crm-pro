import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Archive,
  BookOpen,
  Calendar,
  ChevronRight,
  FileText,
  Mail,
  Pencil,
  Phone,
  Plus,
  User,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import type { PreparedStudentRecordsBundle } from "../../../../server/services/recordsReviewBundle";
import { ParentConcernsSourceViewer } from "./ParentConcernsSourceViewer";
import {
  buildInitialStep3ConcernsState,
  CONCERN_INDICATOR_KEY,
  formatConcernStatusLabel,
  formatShortConcernDate,
  mapConcernStatusToLamp,
  summarizeConcernSources,
  type ConcernEvidenceLink,
  type ConcernSourceKind,
  type ParentConcernItem,
  type ParentConcernPriority,
  type ParentConcernStatus,
  type Step3ConcernsState,
} from "./parentConcernsData";

const LAMP_V = "20261208-unified4k";

interface ParentConcernsScreenProps {
  studentId: number;
  studentFullName: string;
  session: {
    status?: string | null;
    stepDataJson?: string | null;
  } | null | undefined;
  bundle: PreparedStudentRecordsBundle | undefined;
  isSaving: boolean;
  onSaveStep3Concerns: (concernsState: Step3ConcernsState, nextStep?: number) => void;
}

/**
 * PG-056-S03 · Records Review Engine → 03 Parent Concerns ("Parent Concerns Station")
 * Renders cleanly below the untouched permanent 4K top header & 9 wide brass ovals.
 */
export function ParentConcernsScreen({
  studentId,
  studentFullName,
  session,
  bundle,
  isSaving,
  onSaveStep3Concerns,
}: ParentConcernsScreenProps) {
  const hydratedSigRef = useRef<string>("");
  const [concernsState, setConcernsState] = useState<Step3ConcernsState>(() =>
    buildInitialStep3ConcernsState(null, undefined, bundle)
  );
  const [selectedConcernId, setSelectedConcernId] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<ParentConcernStatus | null>(null);
  const [detailMode, setDetailMode] = useState<"notes" | "framing" | "questions">("notes");
  const [isStamping, setIsStamping] = useState(false);
  const [isArchivingPulse, setIsArchivingPulse] = useState(false);

  // Source Viewer state
  const [sourceTab, setSourceTab] = useState<ConcernSourceKind>("email");
  const [selectedEmailIdx, setSelectedEmailIdx] = useState(0);
  const [selectedCallIdx, setSelectedCallIdx] = useState(0);
  const [selectedPdfIdx, setSelectedPdfIdx] = useState(0);
  const [pdfPage, setPdfPage] = useState(1);

  const sourcesQuery = trpc.recordsReviewEngine.getParentConcernSources.useQuery(
    { studentContactId: studentId },
    { enabled: studentId > 0 }
  );

  const upsertLivingConcernMutation =
    trpc.recordsReviewEngine.upsertLivingConcern.useMutation();
  const updateLivingConcernMutation =
    trpc.recordsReviewEngine.updateLivingConcern.useMutation();
  const updateAdvocateFramingMutation =
    trpc.recordsReviewEngine.updateConcernAdvocateFraming.useMutation();

  const pdfList = useMemo(
    () => (bundle?.documents ?? []).filter((d) => d.isPdf),
    [bundle?.documents]
  );
  const activePdf = pdfList[selectedPdfIdx] ?? pdfList[0] ?? null;

  const docQuery = trpc.recordsReviewEngine.getDocument.useQuery(
    {
      studentContactId: studentId,
      fileId: activePdf?.fileId ?? 0,
      includePdfBase64: false,
    },
    { enabled: sourceTab === "report" && Boolean(activePdf?.fileId) }
  );

  // Hydrate saved Step 03 concerns once session & live sources resolve
  useEffect(() => {
    const emailCount = sourcesQuery.data?.emails.length ?? 0;
    const callCount = sourcesQuery.data?.calls.length ?? 0;
    const sig = `${studentId}:${session?.stepDataJson ?? ""}:${emailCount}:${callCount}:${pdfList.length}`;
    if (hydratedSigRef.current === sig) return;
    hydratedSigRef.current = sig;

    let savedStep3: unknown = null;
    try {
      const parsed = session?.stepDataJson ? JSON.parse(session.stepDataJson) : null;
      savedStep3 = parsed?.step_3_concerns ?? null;
    } catch {
      savedStep3 = null;
    }

    const hydrated = buildInitialStep3ConcernsState(savedStep3, sourcesQuery.data, bundle);
    setConcernsState(hydrated);
    setSelectedConcernId((curr) =>
      hydrated.concerns.some((c) => c.id === curr) ? curr : hydrated.concerns[0]?.id ?? ""
    );
  }, [studentId, session?.stepDataJson, sourcesQuery.data, bundle, pdfList.length]);

  const filteredConcerns = useMemo(() => {
    if (!statusFilter) return concernsState.concerns;
    return concernsState.concerns.filter((c) => c.status === statusFilter);
  }, [concernsState.concerns, statusFilter]);

  const activeConcern: ParentConcernItem | null =
    concernsState.concerns.find((c) => c.id === selectedConcernId) ??
    filteredConcerns[0] ??
    concernsState.concerns[0] ??
    null;

  const commitConcerns = (nextConcerns: ParentConcernItem[], nextStep?: number) => {
    const nextState: Step3ConcernsState = {
      concerns: nextConcerns,
      updatedAt: new Date().toISOString(),
    };
    setConcernsState(nextState);
    onSaveStep3Concerns(nextState, nextStep);
  };

  const updateActiveConcernLocal = (patch: Partial<ParentConcernItem>) => {
    if (!activeConcern) return;
    setConcernsState((prev) => ({
      ...prev,
      concerns: prev.concerns.map((c) => (c.id === activeConcern.id ? { ...c, ...patch } : c)),
    }));
  };

  const updateActiveConcernAndSave = (patch: Partial<ParentConcernItem>) => {
    if (!activeConcern) return;
    const updatedItem = { ...activeConcern, ...patch };
    const next = concernsState.concerns.map((c) =>
      c.id === activeConcern.id ? updatedItem : c
    );
    commitConcerns(next);
    const registryId = Number((updatedItem as any).registryId || 0);
    const mappedStatus =
      updatedItem.status === "unaddressed" ? "active" : updatedItem.status;
    if (registryId > 0) {
      updateLivingConcernMutation.mutate({
        studentContactId: studentId,
        concernId: registryId,
        title: updatedItem.title,
        subtitle: updatedItem.subtitle,
        priority: updatedItem.priority,
        status: mappedStatus,
        advocateNotes: updatedItem.advocateNotes,
        verified: true,
      });
    } else {
      upsertLivingConcernMutation.mutate({
        studentContactId: studentId,
        title: updatedItem.title,
        subtitle: updatedItem.subtitle,
        priority: updatedItem.priority,
        status: mappedStatus,
        advocateNotes: updatedItem.advocateNotes,
      });
    }
  };

  const handleAddConcern = () => {
    const today = formatShortConcernDate(new Date());
    const newItem: ParentConcernItem = {
      id: `concern-${Date.now()}`,
      title: "New Parent Concern",
      subtitle: "Click to describe concern details",
      priority: "High",
      status: "unaddressed",
      firstRaised: today,
      lastDiscussed: today,
      advocateNotes: "",
      evidence: [],
      highlightKeywords: [],
    };
    const next = [newItem, ...concernsState.concerns];
    setStatusFilter(null);
    setSelectedConcernId(newItem.id);
    commitConcerns(next);
    toast.success("Added new parent concern to registry");
  };

  const handleStampResolved = () => {
    if (!activeConcern) return;
    setIsStamping(true);
    window.setTimeout(() => setIsStamping(false), 520);
    updateActiveConcernAndSave({
      status: "resolved",
      lastDiscussed: formatShortConcernDate(new Date()),
    });
    toast.success(`Stamped "${activeConcern.title}" as RESOLVED`);
  };

  const handleArchiveConcern = () => {
    if (!activeConcern) return;
    setIsArchivingPulse(true);
    window.setTimeout(() => setIsArchivingPulse(false), 380);
    const nextStatus: ParentConcernStatus =
      activeConcern.status === "archived" ? "unaddressed" : "archived";
    updateActiveConcernAndSave({
      status: nextStatus,
      lastDiscussed: formatShortConcernDate(new Date()),
    });
    toast.info(
      nextStatus === "archived"
        ? `Archived "${activeConcern.title}"`
        : `Restored "${activeConcern.title}" to Unaddressed`
    );
  };

  const handleJumpEvidence = (ev: ConcernEvidenceLink) => {
    setSourceTab(ev.kind);
    if (ev.kind === "email" && ev.refId) {
      const idx = (sourcesQuery.data?.emails ?? []).findIndex((e) => e.id === ev.refId);
      if (idx >= 0) setSelectedEmailIdx(idx);
    } else if (ev.kind === "call" && ev.refId) {
      const idx = (sourcesQuery.data?.calls ?? []).findIndex((c) => c.id === ev.refId);
      if (idx >= 0) setSelectedCallIdx(idx);
    } else if (ev.kind === "report") {
      if (ev.fileId) {
        const idx = pdfList.findIndex((p) => p.fileId === ev.fileId);
        if (idx >= 0) setSelectedPdfIdx(idx);
      }
      setPdfPage(Math.max(1, ev.pageNumber ?? 1));
    }
  };

  const handlePinActiveSource = () => {
    if (!activeConcern) return;
    const emails = sourcesQuery.data?.emails ?? [];
    const calls = sourcesQuery.data?.calls ?? [];
    let newEv: ConcernEvidenceLink | null = null;

    if (sourceTab === "email") {
      const em = emails[selectedEmailIdx] ?? emails[0];
      if (!em) return;
      newEv = {
        id: `ev-email-${em.id}`,
        kind: "email",
        label: `Email — ${formatShortConcernDate(em.date)}`,
        date: formatShortConcernDate(em.date),
        refId: em.id,
      };
    } else if (sourceTab === "call") {
      const cl = calls[selectedCallIdx] ?? calls[0];
      if (!cl) return;
      newEv = {
        id: `ev-call-${cl.id}`,
        kind: "call",
        label: `${cl.kind === "discovery_call" ? "Discovery Call" : "Parent Call"} — ${formatShortConcernDate(cl.date)}`,
        date: formatShortConcernDate(cl.date),
        refId: cl.id,
      };
    } else if (activePdf) {
      const shortDoc = /progress/i.test(activePdf.fileName)
        ? "Progress Report"
        : activePdf.recordGroup === "current_iep"
        ? "Current IEP"
        : activePdf.documentType || activePdf.fileName.replace(/\.pdf$/i, "");
      newEv = {
        id: `ev-rep-${activePdf.fileId}-p${pdfPage}`,
        kind: "report",
        label: `${shortDoc} — p.${pdfPage}`,
        date: activePdf.documentDate || formatShortConcernDate(new Date()),
        fileId: activePdf.fileId,
        pageNumber: pdfPage,
      };
    }

    if (!newEv) return;
    if (activeConcern.evidence.some((e) => e.id === newEv!.id)) {
      toast.info("This source is already linked to the selected concern.");
      return;
    }
    updateActiveConcernAndSave({
      evidence: [...activeConcern.evidence, newEv],
    });
    toast.success(`Linked ${newEv.label} to "${activeConcern.title}"`);
  };

  const handleConfirmParentConcerns = () => {
    commitConcerns(concernsState.concerns, 4);
    toast.success(`Parent Concerns confirmed for ${studentFullName}`);
  };

  const priorityPillClass =
    activeConcern?.priority === "High"
      ? "bg-[#7F1D1D] text-[#FFF1EC] border-[#B91C1C]"
      : activeConcern?.priority === "Medium"
      ? "bg-[#92400E] text-[#FEF3C7] border-[#D97706]"
      : "bg-[#1E3A5F] text-[#E0F2FE] border-[#3B82F6]";

  return (
    <>
      {/* ── LEFT BAY HEADER: PARENT CONCERNS REGISTRY (N) + ADD BUTTON ── */}
      <div
        style={{ left: "3.4%", top: "23.2%", width: "22.0%", height: "4.4%" }}
        className="absolute z-20 flex items-center justify-between px-[0.5cqw]"
      >
        <span className="wp-rre-serif font-extrabold text-[clamp(11.5px,1.02cqw,19px)] tracking-[0.04em] text-[#1A1004] truncate drop-shadow-[0_1px_0_rgba(255,246,216,0.6)]">
          PARENT CONCERNS REGISTRY ({concernsState.concerns.length})
        </span>
        <button
          type="button"
          onClick={handleAddConcern}
          title="Add a new parent concern"
          className="inline-flex items-center justify-center w-[1.55cqw] h-[1.55cqw] rounded bg-[#1A1004]/85 hover:bg-[#1A1004] text-[#FFE598] cursor-pointer transition-colors shrink-0"
        >
          <Plus className="w-[1.0cqw] h-[1.0cqw] stroke-[2.8]" />
        </button>
      </div>

      {/* ── LEFT BAY LIST: STACKED BRUSHED-BRASS CONCERN CARDS WITH 4K LAMPS ── */}
      <aside
        style={{ left: "1.8%", top: "29.8%", width: "24.4%", height: "44.2%" }}
        className="wp-rre-dark-scroll absolute z-20 overflow-y-auto px-[0.35cqw] py-[0.3cqw] flex flex-col gap-[0.32cqw]"
      >
        {statusFilter && (
          <div className="flex items-center justify-between px-[0.45cqw] py-[0.18cqw] rounded bg-[#0C2444] border border-[#DFBE77]/55 text-[clamp(10.5px,0.84cqw,15px)] text-[#FFE394] shrink-0">
            <span>Filter: {formatConcernStatusLabel(statusFilter)}</span>
            <button
              type="button"
              onClick={() => setStatusFilter(null)}
              className="underline font-bold cursor-pointer hover:text-white"
            >
              Show All
            </button>
          </div>
        )}

        {filteredConcerns.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center text-[#C6B697] p-[0.8cqw] gap-[0.4cqw]">
            <p className="text-[clamp(12px,0.94cqw,17px)]">
              No concerns match this status filter.
            </p>
            <button
              type="button"
              onClick={() => setStatusFilter(null)}
              className="px-[0.65cqw] py-[0.22cqw] rounded bg-[#DFBE77] text-[#07162B] font-bold text-[clamp(11px,0.86cqw,16px)] cursor-pointer"
            >
              Clear Filter
            </button>
          </div>
        ) : (
          filteredConcerns.map((item) => {
            const isSelected = activeConcern?.id === item.id;
            const lamp = mapConcernStatusToLamp(item.status);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedConcernId(item.id)}
                className={`w-full shrink-0 rounded-[5px] px-[0.45cqw] py-[0.32cqw] flex items-center gap-[0.45cqw] text-left cursor-pointer transition-all ${
                  isSelected ? "wp-rre-s03-reg-row-active" : "wp-rre-s03-reg-row"
                }`}
              >
                <img
                  src={`/assets/records-review/lamps/lamp-${lamp}.png?v=${LAMP_V}`}
                  alt={formatConcernStatusLabel(item.status)}
                  draggable={false}
                  className={`wp-rre-lamp wp-rre-lamp-${lamp} w-[1.78cqw] h-[1.78cqw] shrink-0`}
                />
                <div className="flex-1 min-w-0 leading-[1.15]">
                  <div className="flex items-center gap-[0.28cqw]">
                    {item.concernCode && (
                      <span className="text-[clamp(9px,0.68cqw,12px)] font-mono font-bold px-[0.25cqw] rounded bg-[#1A1004]/15 text-[#3B260A] shrink-0">
                        {item.concernCode}
                      </span>
                    )}
                    <div className="wp-rre-serif font-extrabold text-[clamp(12.5px,1.02cqw,19px)] text-[#191004] truncate">
                      {item.title}
                    </div>
                    {(item.ambiguityFlag || item.reopenedForReview) && (
                      <span
                        title={
                          item.reopenedForReview
                            ? `Reopened: ${item.reopenedReason || "New record arrived"}`
                            : "Ambiguous — confirm meaning with parent at Blueprint"
                        }
                        className="w-[0.52cqw] h-[0.52cqw] rounded-full bg-amber-600 ring-1 ring-amber-200 shrink-0"
                      />
                    )}
                  </div>
                  <div className="text-[clamp(10.5px,0.82cqw,15px)] font-medium text-[#3B260A] truncate">
                    {item.originalWords || item.subtitle || "Click to add summary"}
                  </div>
                </div>
                <ChevronRight
                  className={`w-[1.08cqw] h-[1.08cqw] shrink-0 transition-transform ${
                    isSelected ? "text-[#191004] translate-x-[1px]" : "text-[#4A3210]/75"
                  }`}
                />
              </button>
            );
          })
        )}
      </aside>

      {/* ── CENTER TOP NAVY HEADER PLAQUE ("Parent Concerns Station") ── */}
      <div
        style={{ left: "35.6%", top: "22.4%", width: "34.8%", height: "8.6%" }}
        className="pointer-events-none absolute z-20 flex flex-col items-center justify-center text-center px-[0.45cqw]"
      >
        <div className="wp-rre-serif font-bold text-[clamp(19px,1.76cqw,34px)] text-[#FFF3D1] leading-none drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]">
          Parent Concerns Station
        </div>
        <div className="text-[clamp(10.5px,0.82cqw,15.5px)] tracking-[0.18em] text-[#E6C983] uppercase font-semibold mt-[0.24cqw] leading-none">
          — REVIEW · PRIORITIZE · TRACK · CONNECT —
        </div>
      </div>

      {/* ── CENTER RIVETED AGED PARCHMENT DETAIL WORKSPACE ── */}
      <main
        style={{ left: "28.8%", top: "33.4%", width: "43.4%", height: "37.8%" }}
        className="absolute z-20 px-[1.0cqw] py-[0.6cqw] text-[#1D1206] flex flex-col justify-between gap-[0.48cqw] overflow-hidden"
      >
        {activeConcern ? (
          <>
            {/* Top Editable Title + Summary */}
            <div className="flex items-start gap-[0.6cqw] shrink-0">
              <BookOpen className="w-[2.1cqw] h-[2.1cqw] text-[#35230C] stroke-[1.85] mt-[0.12cqw] shrink-0" />
              <div className="flex-1 min-w-0">
                <input
                  type="text"
                  value={activeConcern.title}
                  onChange={(e) => updateActiveConcernLocal({ title: e.target.value })}
                  onBlur={() => commitConcerns(concernsState.concerns)}
                  placeholder="Concern title…"
                  className="w-full wp-rre-serif font-extrabold text-[clamp(17px,1.56cqw,30px)] text-[#1A1004] bg-transparent hover:bg-[#FFF9EB]/55 focus:bg-[#FFFDF5] rounded px-[0.25cqw] leading-tight focus:outline-none focus:ring-1 focus:ring-[#9E7530]"
                />
                <input
                  type="text"
                  value={activeConcern.subtitle}
                  onChange={(e) => updateActiveConcernLocal({ subtitle: e.target.value })}
                  onBlur={() => commitConcerns(concernsState.concerns)}
                  placeholder="Brief summary of parent concern…"
                  className="w-full text-[clamp(12px,0.96cqw,18px)] font-medium text-[#3A270D] bg-transparent hover:bg-[#FFF9EB]/55 focus:bg-[#FFFDF5] rounded px-[0.25cqw] mt-[0.06cqw] focus:outline-none focus:ring-1 focus:ring-[#9E7530]"
                />
              </div>
            </div>

            {/* 2-Column Split: Priority/Status/Metadata/Notes (Left) + Evidence & History (Right) */}
            <div className="flex-1 min-h-0 grid grid-cols-[1.68fr_1fr] gap-[0.65cqw]">
              {/* Left Column */}
              <div className="flex flex-col justify-between gap-[0.38cqw] min-h-0">
                {/* Inline Priority + Status Bar */}
                <div className="flex items-center gap-[0.55cqw] flex-wrap shrink-0">
                  <div className="wp-rre-s03-meta-pill rounded-[5px] px-[0.45cqw] py-[0.18cqw] flex items-center gap-[0.32cqw]">
                    <span className="wp-rre-serif font-bold text-[clamp(11.5px,0.92cqw,17px)] text-[#2A1B08]">
                      Priority:
                    </span>
                    <select
                      aria-label="Concern Priority"
                      value={activeConcern.priority}
                      onChange={(e) =>
                        updateActiveConcernAndSave({
                          priority: e.target.value as ParentConcernPriority,
                        })
                      }
                      className={`rounded px-[0.42cqw] py-[0.06cqw] border text-[clamp(11.5px,0.92cqw,17px)] font-bold cursor-pointer focus:outline-none ${priorityPillClass}`}
                    >
                      <option value="High">High</option>
                      <option value="Medium">Medium</option>
                      <option value="Low">Low</option>
                    </select>
                  </div>

                  <div className="wp-rre-s03-meta-pill rounded-[5px] px-[0.45cqw] py-[0.18cqw] flex items-center gap-[0.28cqw] flex-1 min-w-0">
                    <span className="wp-rre-serif font-bold text-[clamp(11.5px,0.92cqw,17px)] text-[#2A1B08] shrink-0">
                      Status:
                    </span>
                    <img
                      src={`/assets/records-review/lamps/lamp-${mapConcernStatusToLamp(activeConcern.status)}.png?v=${LAMP_V}`}
                      alt=""
                      draggable={false}
                      className="w-[1.22cqw] h-[1.22cqw] shrink-0"
                    />
                    <select
                      aria-label="Concern Status"
                      value={activeConcern.status}
                      onChange={(e) =>
                        updateActiveConcernAndSave({
                          status: e.target.value as ParentConcernStatus,
                          lastDiscussed: formatShortConcernDate(new Date()),
                        })
                      }
                      className="flex-1 min-w-0 bg-transparent text-[clamp(11.5px,0.92cqw,17px)] font-bold text-[#1A1004] cursor-pointer focus:outline-none"
                    >
                      <option value="unaddressed">Unaddressed</option>
                      <option value="in_progress">In Progress</option>
                      <option value="awaiting_implementation">Awaiting Implementation</option>
                      <option value="resolved">Resolved</option>
                      <option value="archived">Archived</option>
                    </select>
                  </div>
                </div>

                {/* Metadata: First Raised / Last Discussed / Sources */}
                <div className="space-y-[0.14cqw] text-[clamp(11.5px,0.92cqw,17px)] text-[#2B1B08] shrink-0">
                  <div className="flex items-center gap-[0.35cqw]">
                    <User className="w-[0.98cqw] h-[0.98cqw] text-[#5B3E16] shrink-0" />
                    <strong className="wp-rre-serif w-[31%] shrink-0">First Raised:</strong>
                    <input
                      type="text"
                      value={activeConcern.firstRaised}
                      onChange={(e) => updateActiveConcernLocal({ firstRaised: e.target.value })}
                      onBlur={() => commitConcerns(concernsState.concerns)}
                      className="flex-1 min-w-0 bg-transparent hover:bg-[#FFF9EB]/55 focus:bg-[#FFFDF5] rounded px-[0.22cqw] font-medium focus:outline-none"
                    />
                  </div>
                  <div className="flex items-center gap-[0.35cqw]">
                    <Calendar className="w-[0.98cqw] h-[0.98cqw] text-[#5B3E16] shrink-0" />
                    <strong className="wp-rre-serif w-[31%] shrink-0">Last Discussed:</strong>
                    <input
                      type="text"
                      value={activeConcern.lastDiscussed}
                      onChange={(e) => updateActiveConcernLocal({ lastDiscussed: e.target.value })}
                      onBlur={() => commitConcerns(concernsState.concerns)}
                      className="flex-1 min-w-0 bg-transparent hover:bg-[#FFF9EB]/55 focus:bg-[#FFFDF5] rounded px-[0.22cqw] font-medium focus:outline-none"
                    />
                  </div>
                  <div className="flex items-center gap-[0.35cqw] truncate">
                    <Users className="w-[0.98cqw] h-[0.98cqw] text-[#5B3E16] shrink-0" />
                    <strong className="wp-rre-serif w-[31%] shrink-0">Sources:</strong>
                    <span className="truncate font-medium">
                      {summarizeConcernSources(activeConcern.evidence)}
                    </span>
                  </div>
                </div>

                {/* CONCERN NOTES / 4-PART CROFTY FRAMING / ADVOCACY QUESTIONS */}
                <div className="flex-1 min-h-0 flex flex-col">
                  <div className="wp-rre-s02-plaque rounded-t-[4px] px-[0.45cqw] py-[0.14cqw] flex items-center justify-between gap-[0.3cqw] shrink-0">
                    <div className="flex items-center gap-[0.25cqw]">
                      {(
                        [
                          { id: "notes", label: "NOTES" },
                          { id: "framing", label: "CROFTY & FRAMING" },
                          { id: "questions", label: "QUESTIONS & GAPS" },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setDetailMode(tab.id)}
                          className={`px-[0.38cqw] py-[0.06cqw] rounded-[3px] wp-rre-serif font-extrabold text-[clamp(9.5px,0.75cqw,13.5px)] tracking-[0.03em] cursor-pointer transition-colors ${
                            detailMode === tab.id
                              ? "bg-[#1A1004] text-[#FFE598]"
                              : "text-[#2A1A06] hover:bg-[#1A1004]/15"
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                    {activeConcern.ambiguityFlag && (
                      <span className="text-[clamp(9px,0.7cqw,12px)] font-bold px-[0.3cqw] py-[0.04cqw] rounded bg-amber-800 text-amber-100">
                        AMBIGUOUS
                      </span>
                    )}
                    {!activeConcern.ambiguityFlag && (
                      <Pencil className="w-[0.82cqw] h-[0.82cqw] text-[#2A1A06]" />
                    )}
                  </div>

                  {detailMode === "notes" && (
                    <textarea
                      value={activeConcern.advocateNotes}
                      onChange={(e) => updateActiveConcernLocal({ advocateNotes: e.target.value })}
                      onBlur={() => commitConcerns(concernsState.concerns)}
                      placeholder="Record advocate strategy notes, IEP alignment checks, or requested supports (auto-saves on blur)…"
                      className="wp-rre-parchment-scroll flex-1 w-full resize-none rounded-b-[5px] border border-t-0 border-[#9A7234]/75 bg-[#FDF5E2]/88 px-[0.55cqw] py-[0.35cqw] text-[clamp(12px,0.95cqw,18px)] leading-[1.35] text-[#1A1004] placeholder:text-[#7E633A]/70 focus:outline-none focus:bg-[#FFFBF0]"
                    />
                  )}

                  {detailMode === "framing" && (
                    <div className="wp-rre-parchment-scroll flex-1 overflow-y-auto rounded-b-[5px] border border-t-0 border-[#9A7234]/75 bg-[#FDF5E2]/92 px-[0.55cqw] py-[0.35cqw] space-y-[0.3cqw] text-[clamp(11px,0.86cqw,15px)] leading-[1.3]">
                      <div className="rounded bg-[#FFF8E6] border border-[#C5A059]/60 p-[0.35cqw]">
                        <div className="flex items-center justify-between gap-2 text-[clamp(9.5px,0.74cqw,12.5px)] font-bold uppercase text-[#5B3E16]">
                          <span>Original Parent Words ({activeConcern.originalSpeaker || "Parent"})</span>
                          <span className="px-1.5 py-0.5 rounded bg-[#E8D5AA] text-[#2A1A06]">
                            {activeConcern.originalAttributionKind === "advocate_summary"
                              ? "Advocate Summary"
                              : activeConcern.originalAttributionKind === "transcript_excerpt"
                              ? "Transcript"
                              : "Direct Quote"}
                          </span>
                        </div>
                        <p className="mt-0.5 font-semibold text-[#1A1004]">
                          “{activeConcern.originalWords || activeConcern.subtitle}”
                        </p>
                      </div>

                      {activeConcern.croftyProposedInterpretation && (
                        <div className="rounded bg-[#EEF5FC] border border-[#7BA7D1]/60 p-[0.35cqw]">
                          <div className="text-[clamp(9.5px,0.74cqw,12.5px)] font-bold uppercase text-[#0F3D6E]">
                            Crofty Proposed Interpretation (Editable Separately)
                          </div>
                          <p className="mt-0.5 text-[#0C2444]">
                            {activeConcern.croftyProposedInterpretation}
                          </p>
                          {activeConcern.croftyAlternateReadings &&
                            activeConcern.croftyAlternateReadings.length > 0 && (
                              <ul className="mt-1 list-disc pl-4 text-[clamp(10px,0.78cqw,13.5px)] text-[#1E3A5F]">
                                {activeConcern.croftyAlternateReadings.map((alt, i) => (
                                  <li key={i}>{alt}</li>
                                ))}
                              </ul>
                            )}
                        </div>
                      )}

                      <div>
                        <label className="block text-[clamp(9.5px,0.74cqw,12.5px)] font-bold uppercase text-[#4A3210]">
                          Advocate Interpretation (Overrides Crofty Proposal)
                        </label>
                        <input
                          type="text"
                          value={activeConcern.advocateInterpretation ?? ""}
                          onChange={(e) =>
                            updateActiveConcernLocal({ advocateInterpretation: e.target.value })
                          }
                          onBlur={() => {
                            commitConcerns(concernsState.concerns);
                            if (activeConcern.registryId) {
                              updateAdvocateFramingMutation.mutate({
                                studentContactId: studentId,
                                concernId: activeConcern.registryId,
                                advocateInterpretation: activeConcern.advocateInterpretation ?? "",
                                ambiguityFlag: Boolean(activeConcern.ambiguityFlag),
                                ambiguityQuestion: activeConcern.ambiguityQuestion ?? "",
                              });
                            }
                          }}
                          placeholder="Refine or clarify meaning for records search…"
                          className="mt-0.5 w-full rounded border border-[#9A7234]/65 bg-[#FFFDF5] px-[0.4cqw] py-[0.18cqw] text-[#1A1004] focus:outline-none focus:ring-1 focus:ring-[#9E7530]"
                        />
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <label className="inline-flex items-center gap-1.5 text-[clamp(10px,0.8cqw,13.5px)] font-bold text-[#3B260A] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(activeConcern.ambiguityFlag)}
                            onChange={(e) => {
                              const nextFlag = e.target.checked;
                              updateActiveConcernAndSave({ ambiguityFlag: nextFlag });
                              if (activeConcern.registryId) {
                                updateAdvocateFramingMutation.mutate({
                                  studentContactId: studentId,
                                  concernId: activeConcern.registryId,
                                  ambiguityFlag: nextFlag,
                                  ambiguityQuestion: activeConcern.ambiguityQuestion ?? "",
                                });
                              }
                            }}
                          />
                          <span>Flag ambiguity to clarify with parent at Blueprint</span>
                        </label>
                      </div>
                    </div>
                  )}

                  {detailMode === "questions" && (
                    <div className="wp-rre-parchment-scroll flex-1 overflow-y-auto rounded-b-[5px] border border-t-0 border-[#9A7234]/75 bg-[#FDF5E2]/92 px-[0.55cqw] py-[0.35cqw] space-y-[0.3cqw] text-[clamp(11px,0.86cqw,15px)] leading-[1.3]">
                      <div className="flex flex-wrap items-center gap-1.5 text-[clamp(9.5px,0.74cqw,12.5px)] font-bold">
                        <span className="px-1.5 py-0.5 rounded bg-[#1A1004] text-[#FFE598] uppercase">
                          Evidence: {activeConcern.evidenceStatus || "unanswered"}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-[#3B260A]/15 text-[#2A1A06] uppercase">
                          Blueprint: {activeConcern.parentDecisionStatus || "pending_discussion"}
                        </span>
                      </div>

                      {activeConcern.advocacyQuestions && activeConcern.advocacyQuestions.length > 0 && (
                        <div className="space-y-1">
                          <div className="text-[clamp(9.5px,0.74cqw,12.5px)] font-bold uppercase text-[#4A3210]">
                            Advocacy Questions &amp; Records to Check
                          </div>
                          {activeConcern.advocacyQuestions.map((q) => (
                            <div
                              key={q.questionKey}
                              className="rounded bg-[#FFFDF5] border border-[#9E7B42]/60 p-[0.3cqw]"
                            >
                              <div className="font-bold text-[#1A1004]">{q.questionText}</div>
                              {q.whereToLook && (
                                <div className="text-[clamp(9.5px,0.74cqw,12.5px)] text-[#5B3E16] mt-0.5">
                                  Check: {q.whereToLook}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}

                      {activeConcern.whatRemainsUnknown && (
                        <div className="rounded bg-amber-900/10 border border-amber-700/45 p-[0.3cqw] text-[#451A03]">
                          <strong>Still unknown: </strong>
                          {activeConcern.whatRemainsUnknown}
                        </div>
                      )}

                      {activeConcern.proposedBlueprintQuestion && (
                        <div className="rounded bg-[#EEF5FC] border border-[#7BA7D1]/60 p-[0.3cqw] text-[#0C2444]">
                          <strong>Blueprint Question: </strong>
                          {activeConcern.proposedBlueprintQuestion}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Right Column: EVIDENCE & HISTORY */}
              <div className="wp-rre-s02-parchment-card rounded-[6px] flex flex-col min-h-0 overflow-hidden">
                <div className="wp-rre-s02-plaque px-[0.4cqw] py-[0.22cqw] text-center shrink-0">
                  <span className="wp-rre-serif font-extrabold text-[clamp(11px,0.9cqw,17px)] tracking-[0.04em]">
                    EVIDENCE &amp; HISTORY
                  </span>
                </div>
                <div className="wp-rre-parchment-scroll flex-1 overflow-y-auto p-[0.4cqw] space-y-[0.3cqw]">
                  {activeConcern.evidence.length > 0 ? (
                    activeConcern.evidence.map((ev) => (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => handleJumpEvidence(ev)}
                        className="w-full px-[0.4cqw] py-[0.32cqw] rounded-[4px] bg-[#FFFBF0] hover:bg-[#FFF2CE] border border-[#9E7B42]/65 flex items-center justify-between gap-[0.28cqw] text-left cursor-pointer transition-colors"
                      >
                        <div className="flex items-center gap-[0.3cqw] min-w-0">
                          {ev.kind === "email" ? (
                            <Mail className="w-[1.0cqw] h-[1.0cqw] text-[#5B3E16] shrink-0" />
                          ) : ev.kind === "call" ? (
                            <Phone className="w-[1.0cqw] h-[1.0cqw] text-[#5B3E16] shrink-0" />
                          ) : (
                            <FileText className="w-[1.0cqw] h-[1.0cqw] text-[#5B3E16] shrink-0" />
                          )}
                          <span className="text-[clamp(11.5px,0.88cqw,16px)] font-bold text-[#1A1004] leading-tight line-clamp-2">
                            {ev.label}
                          </span>
                        </div>
                        <ChevronRight className="w-[0.9cqw] h-[0.9cqw] text-[#5B3E16] shrink-0" />
                      </button>
                    ))
                  ) : (
                    <p className="text-[clamp(11.5px,0.88cqw,16px)] text-[#5C4321] italic text-center py-[0.6cqw]">
                      Use Source Viewer on the right to link an email, call, or report.
                    </p>
                  )}
                </div>
              </div>
            </div>
          </>
        ) : (
          <div className="h-full flex items-center justify-center text-[clamp(13px,1.05cqw,19px)] text-[#4E3616]">
            Select or add a parent concern from the registry.
          </div>
        )}
      </main>

      {/* ── RIGHT BAY: SOURCE VIEWER (Email / Call / Report) ── */}
      <ParentConcernsSourceViewer
        activeTab={sourceTab}
        onChangeTab={setSourceTab}
        emails={sourcesQuery.data?.emails ?? []}
        selectedEmailIdx={selectedEmailIdx}
        onChangeEmailIdx={setSelectedEmailIdx}
        calls={sourcesQuery.data?.calls ?? []}
        selectedCallIdx={selectedCallIdx}
        onChangeCallIdx={setSelectedCallIdx}
        pdfList={pdfList}
        selectedPdfIdx={selectedPdfIdx}
        onChangePdfIdx={setSelectedPdfIdx}
        pdfPage={pdfPage}
        onChangePdfPage={setPdfPage}
        activeDoc={docQuery.data}
        isLoadingDoc={docQuery.isLoading}
        isLoadingSources={sourcesQuery.isLoading}
        highlightKeywords={activeConcern?.highlightKeywords ?? []}
        onPinActiveSource={handlePinActiveSource}
      />

      {/* ── BOTTOM-LEFT: INDICATOR KEY HEADER + 5 HORIZONTAL FRESNEL LAMP FILTERS ── */}
      <div
        style={{ left: "9.2%", top: "77.6%", width: "16.4%", height: "4.2%" }}
        className="pointer-events-none absolute z-20 flex items-center justify-center text-center"
      >
        <span className="wp-rre-serif font-extrabold text-[clamp(12px,1.04cqw,19px)] tracking-[0.06em] text-[#1A1004] drop-shadow-[0_1px_0_rgba(255,246,216,0.6)]">
          INDICATOR KEY
        </span>
      </div>

      <div
        style={{ left: "2.2%", top: "82.2%", width: "30.2%", height: "12.8%" }}
        className="absolute z-20 grid grid-cols-5 gap-[0.22cqw] items-center px-[0.2cqw]"
      >
        {CONCERN_INDICATOR_KEY.map((item) => {
          const isFilter = statusFilter === item.status;
          return (
            <button
              key={item.status}
              type="button"
              onClick={() =>
                setStatusFilter((curr) => (curr === item.status ? null : item.status))
              }
              title={`Filter concerns: ${item.title}`}
              className={`h-full rounded-[5px] flex flex-col items-center justify-center text-center px-[0.12cqw] cursor-pointer transition-all ${
                isFilter
                  ? "bg-[#1C1206]/18 ring-2 ring-[#1A1004]"
                  : "hover:bg-[#1C1206]/10"
              }`}
            >
              <img
                src={`/assets/records-review/lamps/lamp-${item.lamp}.png?v=${LAMP_V}`}
                alt={item.title}
                draggable={false}
                className={`wp-rre-lamp wp-rre-lamp-${item.lamp} w-[2.4cqw] h-[2.4cqw] shrink-0`}
              />
              <span className="wp-rre-serif font-extrabold text-[clamp(10px,0.78cqw,14.5px)] leading-[1.06] text-[#1A1004] mt-[0.18cqw]">
                {item.title}
              </span>
              <span className="text-[clamp(9px,0.66cqw,12px)] font-semibold leading-[1.04] text-[#3B260A] mt-[0.06cqw]">
                {item.sub}
              </span>
            </button>
          );
        })}
      </div>

      {/* ── BOTTOM-CENTER-LEFT: ANIMATED MECHANICAL BRASS "RESOLVED" STAMP PRESS ── */}
      <button
        type="button"
        disabled={isSaving || !activeConcern}
        onClick={handleStampResolved}
        title="Stamp selected concern as Resolved"
        style={{ left: "35.4%", top: "75.0%", width: "18.4%", height: "22.0%" }}
        className="group absolute z-20 cursor-pointer focus:outline-none"
      >
        {/* Brass Stamp Head Engraved Nameplate — physically plunges downward when clicked */}
        <div
          style={{ left: "22%", top: "19%", width: "55%", height: "26%" }}
          className={`absolute flex items-center justify-center transition-transform duration-200 ${
            isStamping ? "translate-y-[0.75cqw] scale-[0.98]" : "group-hover:translate-y-[0.18cqw]"
          }`}
        >
          <span className="wp-rre-serif font-extrabold text-[clamp(13px,1.18cqw,22px)] tracking-[0.08em] text-[#221404] drop-shadow-[0_1px_0_rgba(255,244,205,0.65)]">
            RESOLVED
          </span>
        </div>

        {/* Inked Paper Slip Impression Below the Brass Press */}
        <div
          style={{ left: "19%", top: "63%", width: "61%", height: "24%" }}
          className="absolute flex items-center justify-center"
        >
          <span
            className={`px-[0.5cqw] py-[0.08cqw] border-[2px] border-[#166534] rounded-[2px] font-mono font-black tracking-[0.1em] text-[clamp(11px,1.02cqw,19px)] text-[#166534] -rotate-2 transition-all duration-300 ${
              activeConcern?.status === "resolved" || isStamping
                ? "opacity-95 scale-100 bg-[#DCFCE7]/35"
                : "opacity-35 scale-95 group-hover:opacity-65"
            }`}
          >
            RESOLVED
          </span>
        </div>
      </button>

      {/* ── BOTTOM-CENTER-RIGHT: MECHANICAL BRASS "ARCHIVE" FILE DRAWER ── */}
      <button
        type="button"
        disabled={isSaving || !activeConcern}
        onClick={handleArchiveConcern}
        title={
          activeConcern?.status === "archived"
            ? "Restore selected concern from Archive"
            : "Archive selected concern"
        }
        style={{ left: "55.8%", top: "79.4%", width: "12.4%", height: "15.8%" }}
        className={`group absolute z-20 cursor-pointer focus:outline-none transition-transform duration-200 ${
          isArchivingPulse ? "scale-95" : "hover:brightness-110 active:scale-[0.97]"
        }`}
      >
        <div
          style={{ left: "6%", top: "44%", width: "88%", height: "48%" }}
          className="absolute flex items-center justify-center gap-[0.32cqw]"
        >
          <Archive className="w-[1.25cqw] h-[1.25cqw] text-[#1F1304] stroke-[2.2] shrink-0" />
          <span className="wp-rre-serif font-extrabold text-[clamp(12px,1.08cqw,20px)] tracking-[0.06em] text-[#1F1304] drop-shadow-[0_1px_0_rgba(255,244,205,0.6)]">
            ARCHIVE
          </span>
        </div>
      </button>

      {/* ── BOTTOM-RIGHT: EMERALD GLASS "CONFIRM PARENT CONCERNS >" BUTTON ── */}
      <button
        type="button"
        data-crofty-target="rre-s03-confirm"
        disabled={isSaving}
        onClick={handleConfirmParentConcerns}
        style={{ left: "71.2%", top: "79.6%", width: "26.2%", height: "14.8%" }}
        className="wp-rre-begin-btn absolute z-20 rounded-full flex items-center justify-center gap-[0.65cqw] px-[1.2cqw] cursor-pointer transition-all active:scale-[0.985]"
      >
        <div className="flex flex-col items-center justify-center text-center leading-[1.06]">
          <span className="wp-rre-serif font-extrabold text-[clamp(16px,1.52cqw,28px)] tracking-[0.06em] text-[#FFF9E4] drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]">
            CONFIRM
          </span>
          <span className="wp-rre-serif font-extrabold text-[clamp(16px,1.48cqw,27px)] tracking-[0.05em] text-[#FFF9E4] drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]">
            PARENT CONCERNS
          </span>
        </div>
        <ChevronRight className="w-[2.0cqw] h-[2.0cqw] text-[#FFF9E4] stroke-[2.8] shrink-0 drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]" />
      </button>
    </>
  );
}
