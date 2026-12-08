import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileText,
  Loader2,
  RotateCcw,
  Save,
  Search,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { StudentPolaroidPhoto } from "@/components/shared/StudentPolaroidPhoto";
import { RECORDS_REVIEW_STEPS } from "./RecordsReviewTopRail";
import type { PreparedStudentRecordsBundle } from "../../../../server/services/recordsReviewBundle";

interface RecordsBinderScreenProps {
  studentId: number;
  student: {
    id: number;
    firstName: string | null;
    lastName: string | null;
    fullName: string;
    caseId: string | null;
    gradeLevel: string | null;
    schoolName: string | null;
  } | undefined;
  activeStep: number;
  activePageId: string;
  session: {
    status?: string | null;
    startedByName?: string | null;
    lastEditedByName?: string | null;
    stepDataJson?: string | null;
  } | null | undefined;
  bundle: PreparedStudentRecordsBundle | undefined;
  isSaving: boolean;
  onSelectStep: (step: number) => void;
  onSaveNotes: (step: number, notes: string) => void;
  onToggleComplete: () => void;
  onBackToStudent: () => void;
}

const BINDER_RIGHT_TABS = [
  { step: 2, label: "Profile" },
  { step: 3, label: "Concerns" },
  { step: 4, label: "Evals" },
  { step: 7, label: "Findings" },
];

const STEP_PARCHMENT_PROMPTS: Record<number, { subtitle: string; guidance: string }> = {
  2: {
    subtitle: "Student Snapshot & Family Context",
    guidance: "Confirm grade, school, eligibility profile, family photo, and advocacy notes.",
  },
  3: {
    subtitle: "Parent Concerns & Priorities",
    guidance: "Document parent concerns in their own voice to anchor evaluation & IEP alignment.",
  },
  4: {
    subtitle: "Evaluations & Assessment Review",
    guidance: "Review school & outside evaluations, testing discrepancies, and evaluator recommendations.",
  },
  5: {
    subtitle: "Current IEP Baseline & Services Audit",
    guidance: "Inspect Present Levels, Goals, Accommodations, Services, and LRE placement details.",
  },
  6: {
    subtitle: "Evaluation-to-IEP Alignment Matrix",
    guidance: "Identify evaluator recommendations not yet reflected in the student's current IEP.",
  },
  7: {
    subtitle: "Key Findings & Cited Evidence",
    guidance: "Record verified IEP/Evaluation findings with exact page citations for team strategy.",
  },
  8: {
    subtitle: "Advocate Verification & Quality Gate",
    guidance: "Verify facts, numbers, and parent alignment before finalizing recommendations.",
  },
  9: {
    subtitle: "Finalize Records Review & Handoff",
    guidance: "Summarize final outcomes, complete the review, or hand off notes to another advocate.",
  },
};

/**
 * Steps 02–09: 4K Photorealistic Brass-Bound Admiralty Case Binder (PG-056-S02..PG-056-S09)
 * Calibrated over `rre-binder-shell-4k.webp` with:
 * - Left Panel: Step navigation, handoff attribution, and Vault PDF selector
 * - Center 4-Ring Parchment Binder: Live Student Profile Polaroid (on S02) + persistent saved step notes
 * - Top-Right Viewer Frame: Live resolved & OCR-extracted PDF page preview + search
 * - Bottom-Right Frame: First Mate AI Review grounded in the student's selected records
 */
export function RecordsBinderScreen({
  studentId,
  student,
  activeStep,
  activePageId,
  session,
  bundle,
  isSaving,
  onSelectStep,
  onSaveNotes,
  onToggleComplete,
  onBackToStudent,
}: RecordsBinderScreenProps) {
  const stepMeta =
    RECORDS_REVIEW_STEPS.find((s) => s.step === activeStep) ?? RECORDS_REVIEW_STEPS[1];
  const promptMeta = STEP_PARCHMENT_PROMPTS[activeStep] ?? STEP_PARCHMENT_PROMPTS[2];

  const [selectedFileId, setSelectedFileId] = useState<number | null>(null);
  const [viewerPage, setViewerPage] = useState<number>(1);
  const [searchTerm, setSearchTerm] = useState("");
  const [notesDraft, setNotesDraft] = useState("");
  const [aiQuestion, setAiQuestion] = useState("");

  // Hydrate saved step notes from stepDataJson whenever switching screens
  useEffect(() => {
    try {
      const parsed = session?.stepDataJson ? JSON.parse(session.stepDataJson) : {};
      const savedVal = parsed?.[`step_${activeStep}_notes`] ?? "";
      setNotesDraft(typeof savedVal === "string" ? savedVal : "");
    } catch {
      setNotesDraft("");
    }
  }, [activeStep, session?.stepDataJson]);

  // Default to first PDF in bundle
  useEffect(() => {
    const firstPdf = bundle?.documents.find((d) => d.isPdf);
    if (firstPdf && !selectedFileId) {
      setSelectedFileId(firstPdf.fileId);
      setViewerPage(1);
    }
  }, [bundle?.documents, selectedFileId]);

  const docQuery = trpc.recordsReviewEngine.getDocument.useQuery(
    {
      studentContactId: studentId,
      fileId: selectedFileId ?? 0,
      includePdfBase64: false,
    },
    { enabled: Boolean(selectedFileId && selectedFileId > 0) }
  );

  const searchQuery = trpc.recordsReviewEngine.searchDocument.useQuery(
    {
      studentContactId: studentId,
      fileId: selectedFileId ?? 0,
      query: searchTerm.trim(),
    },
    {
      enabled: Boolean(selectedFileId && selectedFileId > 0 && searchTerm.trim().length >= 2),
    }
  );

  const aiMutation = trpc.recordsReviewEngine.runAiReview.useMutation({
    onError: (err) => toast.error(err.message || "AI Review request failed"),
  });

  const activeDoc = docQuery.data;
  const activePages = activeDoc?.index?.pages ?? [];
  const currentPageObj =
    activePages.find((p) => p.pdfPageNumber === viewerPage) ?? activePages[0] ?? null;

  const isCompleted = session?.status === "completed";
  const studentFullName = student?.fullName || `Student #${studentId}`;
  const pdfList = (bundle?.documents ?? []).filter((d) => d.isPdf);

  const handleRunAi = (
    action: "explain_passage" | "find_recommendations" | "compare_eval_with_iep" | "custom_question"
  ) => {
    if (!selectedFileId) {
      toast.info("Select a PDF from the left vault list first.");
      return;
    }
    aiMutation.mutate({
      studentContactId: studentId,
      action,
      selectedFileIds: pdfList.slice(0, 5).map((d) => d.fileId),
      activeFileId: selectedFileId,
      activePageNumber: viewerPage,
      selectedPassageText: currentPageObj?.extractedText?.slice(0, 700) || null,
      customPrompt: action === "custom_question" ? aiQuestion.trim() || undefined : undefined,
    });
  };

  return (
    <>
        {/* ── LEFT PANEL: CASE RECORDS VAULT & ADVOCATE CONTROLS ── */}
        <aside
          style={{ left: "1.8%", top: "22.8%", width: "15.6%", height: "65.5%" }}
          className="absolute z-20 flex flex-col justify-between p-[0.65cqw] text-[#EFE6D2]"
        >
          <div className="space-y-[0.45cqw] min-h-0 flex-1 flex flex-col">
            <div className="border-b border-[#C5A059]/35 pb-[0.35cqw]">
              <div className="wp-rre-serif font-bold text-[clamp(13.5px,1.18cqw,22px)] text-[#FFE394] uppercase tracking-wider">
                Vault Documents
              </div>
              <div className="text-[clamp(12px,0.94cqw,17px)] text-[#B9C7DD] truncate">
                {session?.lastEditedByName
                  ? `Last: ${session.lastEditedByName}`
                  : "Shared Advocate Workspace"}
              </div>
            </div>

            <div className="wp-rre-dark-scroll flex-1 overflow-y-auto space-y-[0.28cqw] pr-[0.2cqw]">
              {pdfList.length === 0 ? (
                <p className="text-[clamp(12.5px,0.98cqw,18px)] text-[#94A3B8] italic pt-2">
                  No PDF records found yet for {studentFullName}.
                </p>
              ) : (
                pdfList.map((doc) => {
                  const selected = selectedFileId === doc.fileId;
                  return (
                    <button
                      key={doc.fileId}
                      type="button"
                      onClick={() => {
                        setSelectedFileId(doc.fileId);
                        setViewerPage(1);
                      }}
                      className={`w-full text-left px-[0.45cqw] py-[0.34cqw] rounded border text-[clamp(12.5px,1.0cqw,18px)] cursor-pointer transition-colors ${
                        selected
                          ? "bg-[#DFBE77]/20 border-[#FFE394] text-[#FFF4D4]"
                          : "bg-[#041022]/75 border-[#3A2C18]/75 text-[#CBD5E1] hover:border-[#C5A059]/70"
                      }`}
                    >
                      <div className="flex items-center gap-[0.32cqw] font-medium truncate">
                        <FileText className="w-[1.0cqw] h-[1.0cqw] text-[#DFBE77] shrink-0" />
                        <span className="truncate">{doc.fileName}</span>
                      </div>
                      <div className="text-[clamp(11.5px,0.86cqw,16px)] text-[#9FB0CB] truncate pl-[1.25cqw]">
                        {doc.documentType}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Step Navigation & Complete */}
          <div className="pt-[0.45cqw] border-t border-[#C5A059]/30 space-y-[0.35cqw]">
            <div className="flex items-center gap-[0.3cqw]">
              <button
                type="button"
                onClick={() => onSelectStep(Math.max(1, activeStep - 1))}
                className="flex-1 h-[2.5cqw] rounded border border-[#C5A059]/60 bg-[#05142B] hover:bg-[#0B2246] text-[clamp(12.5px,1.0cqw,18px)] font-semibold flex items-center justify-center gap-[0.15cqw] cursor-pointer"
              >
                <ChevronLeft className="w-[1.05cqw] h-[1.05cqw]" />
                Prev
              </button>
              {activeStep < 9 ? (
                <button
                  type="button"
                  onClick={() => onSelectStep(activeStep + 1)}
                  className="flex-1 h-[2.5cqw] rounded bg-gradient-to-r from-[#DFBE77] to-[#B08A42] text-[#07162B] font-bold text-[clamp(12.5px,1.0cqw,18px)] flex items-center justify-center gap-[0.15cqw] cursor-pointer hover:brightness-105"
                >
                  Next
                  <ChevronRight className="w-[1.05cqw] h-[1.05cqw]" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onToggleComplete}
                  className="flex-1 h-[2.5cqw] rounded bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[clamp(12.5px,0.98cqw,18px)] flex items-center justify-center gap-[0.2cqw] cursor-pointer"
                >
                  {isCompleted ? (
                    <>
                      <RotateCcw className="w-[0.9cqw] h-[0.9cqw]" />
                      Reopen
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-[0.9cqw] h-[0.9cqw]" />
                      Complete
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        </aside>

        {/* ── CENTER BINDER TOP NAVY HEADER PLAQUE ── */}
        <div
          style={{ left: "30.8%", top: "25.0%", width: "33.4%", height: "6.2%" }}
          className="pointer-events-none absolute z-20 flex items-center justify-between px-[0.8cqw]"
        >
          <span className="wp-rre-serif font-bold text-[clamp(17px,1.5cqw,28px)] text-[#FFF1CC] truncate drop-shadow">
            {stepMeta.shortNum} · {stepMeta.label}
          </span>
          <span className="text-[clamp(13px,1.08cqw,20px)] font-medium text-[#DFBE77] truncate pl-[0.5cqw]">
            {studentFullName}
          </span>
        </div>

        {/* ── RIGHT-EDGE DIE-CUT PARCHMENT INDEX TABS (4 Physical Tabs) ── */}
        <div
          style={{ left: "68.4%", top: "27.2%", width: "2.3%", height: "55.2%" }}
          className="absolute z-20 flex flex-col justify-between py-[0.3cqw]"
        >
          {BINDER_RIGHT_TABS.map((t) => (
            <button
              key={t.step}
              type="button"
              onClick={() => onSelectStep(t.step)}
              title={`Jump to ${t.label}`}
              className={`h-[24%] w-full rounded-r flex items-center justify-center cursor-pointer transition-colors ${
                activeStep === t.step
                  ? "bg-amber-400/25 font-extrabold text-[#1A1004]"
                  : "hover:bg-amber-200/20 text-[#3E2A12]"
              }`}
            >
              <span className="wp-rre-serif text-[clamp(11px,0.84cqw,16px)] font-bold [writing-mode:vertical-rl] tracking-wider uppercase">
                {t.label}
              </span>
            </button>
          ))}
        </div>

        {/* ── CENTER PARCHMENT BINDER INTERIOR ── */}
        <main
          style={{ left: "25.4%", top: "32.2%", width: "42.0%", height: "52.2%" }}
          className="wp-rre-parchment-scroll absolute z-20 overflow-y-auto px-[1.15cqw] py-[0.8cqw] text-[#24180A] flex flex-col justify-between gap-[0.65cqw]"
        >
          <div className="space-y-[0.7cqw]">
            {/* Parchment Step Header (Clears Top-Right Lighthouse Illustration) */}
            <div className="border-b border-[#8C6D3B]/35 pb-[0.42cqw] pr-[10.8cqw]">
              <h2 className="wp-rre-serif font-bold text-[clamp(18px,1.62cqw,30px)] text-[#1A1004] leading-tight">
                {promptMeta.subtitle}
              </h2>
              <p className="text-[clamp(13px,1.08cqw,20px)] text-[#4E381B] mt-[0.18cqw] leading-snug">
                {promptMeta.guidance}
              </p>
            </div>

            {/* Step 02 Features Pinned Brass-Clipped Polaroid + Student Demographics */}
            {activeStep === 2 && (
              <div className="flex items-start justify-between gap-[1cqw] bg-[#FBF2DB]/55 border border-[#8C6D3B]/30 rounded-lg p-[0.75cqw]">
                <dl className="grid grid-cols-2 gap-x-[0.9cqw] gap-y-[0.35cqw] text-[clamp(13px,1.04cqw,19px)] flex-1">
                  <div>
                    <dt className="text-[clamp(11px,0.86cqw,15px)] uppercase tracking-wider text-[#6E5026] font-semibold">
                      Student
                    </dt>
                    <dd className="font-bold text-[#1B1105]">{studentFullName}</dd>
                  </div>
                  <div>
                    <dt className="text-[clamp(11px,0.86cqw,15px)] uppercase tracking-wider text-[#6E5026] font-semibold">
                      Case ID
                    </dt>
                    <dd className="font-semibold text-[#1B1105]">{student?.caseId || `#${studentId}`}</dd>
                  </div>
                  <div>
                    <dt className="text-[clamp(11px,0.86cqw,15px)] uppercase tracking-wider text-[#6E5026] font-semibold">
                      Grade
                    </dt>
                    <dd className="font-semibold text-[#1B1105]">{student?.gradeLevel || "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-[clamp(11px,0.86cqw,15px)] uppercase tracking-wider text-[#6E5026] font-semibold">
                      School
                    </dt>
                    <dd className="font-semibold text-[#1B1105] truncate">
                      {student?.schoolName || "—"}
                    </dd>
                  </div>
                </dl>

                <StudentPolaroidPhoto
                  studentId={studentId}
                  studentFirstName={student?.firstName || undefined}
                  studentFullName={studentFullName}
                  variant="binder"
                />
              </div>
            )}

            {/* Persistent Advocate Step Notes (Synced per student & screen 02..09) */}
            <div className="space-y-[0.35cqw]">
              <div className="flex items-center justify-between">
                <label className="wp-rre-serif font-bold text-[clamp(13.5px,1.14cqw,21px)] text-[#2B1C08]">
                  {stepMeta.label} Notes ({activePageId})
                </label>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => onSaveNotes(activeStep, notesDraft)}
                  className="inline-flex items-center gap-[0.3cqw] px-[0.75cqw] py-[0.3cqw] rounded bg-[#182947] hover:bg-[#223B66] text-[#FFF4D4] text-[clamp(12.5px,0.98cqw,18px)] font-semibold cursor-pointer shadow-xs"
                >
                  {isSaving ? (
                    <Loader2 className="w-[0.95cqw] h-[0.95cqw] animate-spin" />
                  ) : (
                    <Save className="w-[0.95cqw] h-[0.95cqw]" />
                  )}
                  Save Step Notes
                </button>
              </div>
              <textarea
                value={notesDraft}
                onChange={(e) => setNotesDraft(e.target.value)}
                onBlur={() => onSaveNotes(activeStep, notesDraft)}
                rows={activeStep === 2 ? 4 : 7}
                placeholder={`Record ${stepMeta.label.toLowerCase()} notes for ${studentFullName} (auto-saved on blur so any teammate can pick up here)…`}
                className="w-full rounded-md border border-[#8C6D3B]/45 bg-[#FFF9EB]/85 p-[0.65cqw] text-[clamp(14px,1.12cqw,21px)] text-[#1D1206] placeholder:text-[#7D6542]/70 focus:outline-none focus:ring-1 focus:ring-[#8C6D3B]"
              />
            </div>
          </div>

          <div className="pt-[0.35cqw] border-t border-[#8C6D3B]/25 flex items-center justify-between text-[clamp(12px,0.94cqw,17px)] text-[#5C4321]">
            <span>Saved to Student Dossier · Screen {activeStep} of 9</span>
            <span>Status: {isCompleted ? "Completed" : "In Progress"}</span>
          </div>
        </main>

        {/* ── TOP-RIGHT WHITE FRAME: LIVE PDF / OCR PAGE INSPECTOR ── */}
        <section
          style={{ left: "73.7%", top: "29.8%", width: "24.4%", height: "31.6%" }}
          className="absolute z-20 flex flex-col p-[0.52cqw] text-[#0F172A]"
        >
          <div className="flex items-center justify-between gap-[0.35cqw] border-b border-slate-300 pb-[0.3cqw]">
            <span className="font-bold text-[clamp(13px,1.04cqw,19px)] truncate">
              {activeDoc ? activeDoc.fileName : "Select PDF"}
            </span>
            {activePages.length > 0 && (
              <div className="flex items-center gap-[0.22cqw] shrink-0 text-[clamp(12px,0.94cqw,17px)]">
                <button
                  type="button"
                  onClick={() => setViewerPage((p) => Math.max(1, p - 1))}
                  className="px-[0.38cqw] rounded border border-slate-300 hover:bg-slate-200 cursor-pointer"
                >
                  ‹
                </button>
                <span className="font-mono">
                  {viewerPage}/{activePages.length}
                </span>
                <button
                  type="button"
                  onClick={() => setViewerPage((p) => Math.min(activePages.length, p + 1))}
                  className="px-[0.38cqw] rounded border border-slate-300 hover:bg-slate-200 cursor-pointer"
                >
                  ›
                </button>
              </div>
            )}
          </div>

          <div className="relative my-[0.3cqw]">
            <Search className="w-[0.95cqw] h-[0.95cqw] text-slate-400 absolute left-[0.4cqw] top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search pages (native + OCR)…"
              className="w-full h-[2.05cqw] pl-[1.6cqw] pr-[0.4cqw] rounded border border-slate-300 bg-white/90 text-[clamp(12.5px,0.96cqw,17px)] focus:outline-none"
            />
          </div>

          <div className="flex-1 overflow-y-auto text-[clamp(13px,1.04cqw,19px)] leading-snug text-slate-800 pr-[0.2cqw]">
            {docQuery.isLoading ? (
              <div className="flex items-center gap-1.5 text-slate-500 pt-2">
                <Loader2 className="w-4 h-4 animate-spin" /> Resolving & indexing PDF…
              </div>
            ) : searchTerm.trim().length >= 2 && searchQuery.data ? (
              <div className="space-y-[0.3cqw]">
                <div className="font-semibold text-[clamp(12px,0.94cqw,17px)] text-sky-800">
                  {searchQuery.data.totalMatches} match(es)
                </div>
                {searchQuery.data.hits.slice(0, 4).map((hit, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setViewerPage(hit.pdfPageNumber);
                      setSearchTerm("");
                    }}
                    className="w-full text-left p-[0.32cqw] rounded bg-amber-100/80 border border-amber-300 hover:bg-amber-200 cursor-pointer"
                  >
                    <span className="font-bold">p.{hit.pdfPageNumber}:</span> {hit.contextSnippet}
                  </button>
                ))}
              </div>
            ) : currentPageObj ? (
              <div className="whitespace-pre-wrap">
                {currentPageObj.extractionMethod === "ocr_fallback" && (
                  <span className="inline-block mb-1 px-1.5 py-0.5 rounded bg-sky-100 text-sky-900 font-semibold text-[clamp(11px,0.82cqw,14px)]">
                    OCR Extracted Page
                  </span>
                )}
                {currentPageObj.extractedText || "No text detected on this page."}
              </div>
            ) : (
              <p className="text-slate-500 italic">
                {activeDoc?.message || "Choose a PDF on the left to read extracted & OCR pages."}
              </p>
            )}
          </div>
        </section>

        {/* ── BOTTOM-RIGHT NAVY FRAME: FIRST MATE AI REVIEW ── */}
        <section
          style={{ left: "73.7%", top: "63.6%", width: "24.4%", height: "18.4%" }}
          className="absolute z-20 flex flex-col justify-between p-[0.45cqw] text-[#EFE6D2]"
        >
          <div className="flex items-center justify-between gap-1 border-b border-[#C5A059]/30 pb-[0.2cqw]">
            <span className="wp-rre-serif font-bold text-[clamp(13px,1.06cqw,19px)] text-[#FFE394] flex items-center gap-[0.28cqw]">
              <Sparkles className="w-[1.0cqw] h-[1.0cqw]" />
              First Mate AI Review
            </span>
            <div className="flex items-center gap-[0.22cqw]">
              <button
                type="button"
                disabled={aiMutation.isPending}
                onClick={() => handleRunAi("explain_passage")}
                className="px-[0.45cqw] py-[0.14cqw] rounded bg-[#DFBE77] text-[#07162B] font-bold text-[clamp(11.5px,0.9cqw,16px)] cursor-pointer hover:brightness-105"
              >
                Explain Page
              </button>
              <button
                type="button"
                disabled={aiMutation.isPending}
                onClick={() => handleRunAi("find_recommendations")}
                className="px-[0.45cqw] py-[0.14cqw] rounded border border-[#C5A059]/70 text-[#FFE394] font-semibold text-[clamp(11.5px,0.9cqw,16px)] cursor-pointer hover:bg-white/10"
              >
                Recs
              </button>
            </div>
          </div>

          <div className="wp-rre-dark-scroll flex-1 overflow-y-auto text-[clamp(12.5px,0.98cqw,18px)] leading-snug text-[#DCE5F2] py-[0.18cqw] pr-[0.2cqw]">
            {aiMutation.isPending ? (
              <div className="flex items-center gap-1.5 text-[#FFE394] pt-1">
                <Loader2 className="w-4 h-4 animate-spin" /> Running AI Review on live records…
              </div>
            ) : aiMutation.data ? (
              <p className="whitespace-pre-wrap">{aiMutation.data.answerSummary}</p>
            ) : (
              <p className="text-[#9FB0CB] italic">
                Ask First Mate about {studentFullName}'s IEP, evaluations, or active page.
              </p>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleRunAi("custom_question");
            }}
            className="flex items-center gap-[0.25cqw] pt-[0.18cqw]"
          >
            <input
              type="text"
              value={aiQuestion}
              onChange={(e) => setAiQuestion(e.target.value)}
              placeholder="Ask AI Review a question…"
              className="flex-1 h-[2.05cqw] px-[0.45cqw] rounded bg-[#030D1D] border border-[#C5A059]/45 text-[clamp(12.5px,0.96cqw,18px)] text-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={aiMutation.isPending}
              className="h-[2.05cqw] px-[0.65cqw] rounded bg-gradient-to-r from-[#DFBE77] to-[#A8823A] text-[#07162B] font-bold text-[clamp(12.5px,0.94cqw,17px)] cursor-pointer"
            >
              Ask
            </button>
          </form>
        </section>
    </>
  );
}
