import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  Building2,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  Clock,
  ExternalLink,
  FileText,
  Globe,
  GraduationCap,
  Heart,
  HelpCircle,
  Loader2,
  Pencil,
  Pin,
  School,
  Search,
  ShieldCheck,
  Star,
  User,
} from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { StudentPolaroidPhoto } from "@/components/shared/StudentPolaroidPhoto";
import type { PreparedStudentRecordsBundle } from "../../../../server/services/recordsReviewBundle";
import {
  buildInitialStep2State,
  computeAgeFromDob,
  formatStatusPillLabel,
  mapStatusToLamp,
  PROFILE_SECTIONS,
  type ProfileSectionFieldDef,
  type ProfileSectionId,
  type ProfileSectionStatus,
  type RreStudentProfileData,
  type Step2ProfileState,
} from "./studentProfileSections";

const LAMP_V = "20261208-unified4k";

const INDICATOR_KEY_LEGEND: Array<{
  lamp: "ready" | "processing" | "attention" | "missing";
  title: string;
  sub: string;
}> = [
  { lamp: "ready", title: "= Verified", sub: "(Confirmed Accurate)" },
  { lamp: "processing", title: "= In Review", sub: "(Current Section)" },
  { lamp: "attention", title: "= Needs Correction", sub: "(Edit or Update)" },
  { lamp: "missing", title: "= Insufficient Information", sub: "(Additional Records Needed)" },
];

const BINDER_RIGHT_TABS = [
  { step: 2, label: "Profile" },
  { step: 3, label: "Concerns" },
  { step: 4, label: "Evals" },
  { step: 7, label: "Findings" },
];

interface StudentProfileScreenProps {
  studentId: number;
  student: RreStudentProfileData | undefined;
  session: {
    status?: string | null;
    stepDataJson?: string | null;
  } | null | undefined;
  bundle: PreparedStudentRecordsBundle | undefined;
  isSaving: boolean;
  onSelectStep: (step: number) => void;
  onSaveStep2Profile: (profile: Step2ProfileState, nextStep?: number) => void;
}

function renderFieldIcon(kind: ProfileSectionFieldDef["icon"]) {
  const cls = "w-[1.08cqw] h-[1.08cqw] text-[#4E3616] shrink-0";
  switch (kind) {
    case "user":
      return <User className={cls} />;
    case "calendar":
      return <Calendar className={cls} />;
    case "grad":
      return <GraduationCap className={cls} />;
    case "school":
      return <School className={cls} />;
    case "district":
      return <Building2 className={cls} />;
    case "lang":
      return <Globe className={cls} />;
    case "shield":
      return <ShieldCheck className={cls} />;
    case "heart":
      return <Heart className={cls} />;
    case "book":
      return <BookOpen className={cls} />;
    case "star":
      return <Star className={cls} />;
    case "alert":
      return <AlertCircle className={cls} />;
    default:
      return <Clock className={cls} />;
  }
}

/** Highlights section-matching phrases or search terms with realistic yellow highlighter markup */
function renderHighlightedDocumentText(text: string, terms: string[]): React.ReactNode {
  const cleanTerms = terms.map((t) => t.trim()).filter((t) => t.length >= 3);
  if (!cleanTerms.length || !text) return text;
  const escaped = cleanTerms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const regex = new RegExp(`(${escaped.join("|")})`, "gi");
  const parts = text.split(regex);
  return parts.map((part, idx) => {
    const isHit = cleanTerms.some((t) => part.toLowerCase() === t.toLowerCase());
    if (!isHit) return <React.Fragment key={idx}>{part}</React.Fragment>;
    return (
      <mark
        key={idx}
        className="bg-[#FEF08A] text-[#0F172A] px-[0.16cqw] rounded-[2px] font-semibold"
      >
        {part}
      </mark>
    );
  });
}

/**
 * PG-056-S02 · Records Review Engine → 02 Student Profile ("Student Intelligence Station")
 * Renders below the untouched permanent 4K top header & 9-medallion stepper rail.
 */
export function StudentProfileScreen({
  studentId,
  student,
  session,
  bundle,
  isSaving,
  onSelectStep,
  onSaveStep2Profile,
}: StudentProfileScreenProps) {
  const hydratedKeyRef = useRef<string>("");
  const [activeSectionId, setActiveSectionId] = useState<ProfileSectionId>("identity");
  const [profileState, setProfileState] = useState<Step2ProfileState>(() =>
    buildInitialStep2State(student, bundle, null)
  );

  // Document Source PDF viewer state
  const pdfList = useMemo(
    () => (bundle?.documents ?? []).filter((d) => d.isPdf),
    [bundle?.documents]
  );
  const [selectedDocIdx, setSelectedDocIdx] = useState<number>(0);
  const [viewerPage, setViewerPage] = useState<number>(1);
  const [searchOpen, setSearchOpen] = useState<boolean>(false);
  const [searchTerm, setSearchTerm] = useState<string>("");
  const firstInputRef = useRef<HTMLInputElement | null>(null);

  // Hydrate saved Step 2 state once student/session/bundle arrives
  useEffect(() => {
    const sig = `${studentId}:${session?.stepDataJson ?? ""}:${bundle?.documents.length ?? 0}:${student?.fullName ?? ""}`;
    if (hydratedKeyRef.current === sig) return;
    hydratedKeyRef.current = sig;
    let savedStep2: unknown = null;
    try {
      const parsed = session?.stepDataJson ? JSON.parse(session.stepDataJson) : null;
      savedStep2 = parsed?.step_2_profile ?? null;
    } catch {
      savedStep2 = null;
    }
    setProfileState(buildInitialStep2State(student, bundle, savedStep2));
  }, [studentId, session?.stepDataJson, bundle, student]);

  // Clamp selected PDF index if list changes
  const activePdfSummary = pdfList[selectedDocIdx] ?? pdfList[0] ?? null;
  const activeFileId = activePdfSummary?.fileId ?? 0;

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

  const activeSectionIdx = PROFILE_SECTIONS.findIndex((s) => s.id === activeSectionId);
  const activeSection = PROFILE_SECTIONS[activeSectionIdx] ?? PROFILE_SECTIONS[0];
  const activeStatus = profileState.statuses[activeSection.id] ?? "not_reviewed";
  const activeValues = profileState.values[activeSection.id] ?? {};
  const activeSources = profileState.sources[activeSection.id] ?? [];
  const activeCorrectionNote = profileState.correctionNotes[activeSection.id] ?? "";

  const activeDoc = docQuery.data;
  const activePages = activeDoc?.index?.pages ?? [];
  const totalPages = Math.max(1, activeDoc?.pageCount || activePages.length || 1);
  const currentPageObj =
    activePages.find((p) => p.pdfPageNumber === viewerPage) ?? activePages[0] ?? null;

  const identityVals = profileState.values.identity ?? {};
  const displayFullName =
    identityVals.fullName?.trim() || student?.fullName || `Student #${studentId}`;
  const displayDob = identityVals.dateOfBirth || student?.dateOfBirth || "";
  const computedAge = computeAgeFromDob(displayDob);
  const displayGrade = identityVals.grade || student?.gradeLevel || "—";
  const displaySchool = identityVals.school || student?.schoolName || "—";
  const displayDistrict = identityVals.district || student?.countyDistrict || "—";

  const commitState = (next: Step2ProfileState) => {
    setProfileState(next);
    onSaveStep2Profile(next);
  };

  const handleSelectSection = (secId: ProfileSectionId) => {
    setActiveSectionId(secId);
    // Automatically mark unreviewed section as "in_review" when opened
    if (profileState.statuses[secId] === "not_reviewed") {
      const next: Step2ProfileState = {
        ...profileState,
        statuses: { ...profileState.statuses, [secId]: "in_review" },
      };
      commitState(next);
    }
  };

  const handleFieldChange = (fieldKey: string, val: string) => {
    setProfileState((prev) => ({
      ...prev,
      values: {
        ...prev.values,
        [activeSection.id]: {
          ...(prev.values[activeSection.id] || {}),
          [fieldKey]: val,
        },
      },
    }));
  };

  const handleFieldBlur = () => {
    onSaveStep2Profile(profileState);
  };

  const handleVerificationAction = (status: ProfileSectionStatus) => {
    const next: Step2ProfileState = {
      ...profileState,
      statuses: {
        ...profileState.statuses,
        [activeSection.id]: status,
      },
    };
    commitState(next);

    if (status === "verified") {
      toast.success(`${activeSection.label} marked Verified`);
      // Gently advance to next non-verified section if one exists
      const nextUnverified = PROFILE_SECTIONS.find(
        (s, idx) => idx > activeSectionIdx && next.statuses[s.id] !== "verified"
      );
      if (nextUnverified) {
        setActiveSectionId(nextUnverified.id);
      }
    } else if (status === "needs_correction") {
      toast.info(`${activeSection.label} flagged for correction — edit fields directly.`);
      window.setTimeout(() => firstInputRef.current?.focus(), 40);
    } else if (status === "insufficient") {
      toast.warning(`${activeSection.label} flagged as Insufficient Information.`);
    }
  };

  const handlePinCurrentSource = () => {
    if (!activePdfSummary) {
      toast.info("No PDF loaded in Document Source yet.");
      return;
    }
    const already = activeSources.some(
      (s) => s.fileId === activePdfSummary.fileId && s.pageNumber === viewerPage
    );
    if (already) {
      toast.info(`Page ${viewerPage} is already linked as a source.`);
      return;
    }
    const shortLabel =
      activePdfSummary.recordGroup === "current_iep"
        ? "IEP (Current)"
        : activePdfSummary.documentType || activePdfSummary.fileName.replace(/\.pdf$/i, "");
    const next: Step2ProfileState = {
      ...profileState,
      sources: {
        ...profileState.sources,
        [activeSection.id]: [
          ...activeSources,
          {
            fileId: activePdfSummary.fileId,
            fileName: activePdfSummary.fileName,
            shortLabel,
            pageNumber: viewerPage,
          },
        ],
      },
    };
    commitState(next);
    toast.success(`Pinned ${shortLabel} · Page ${viewerPage}`);
  };

  const handleJumpToCitation = (fileId: number, pageNumber: number) => {
    const idx = pdfList.findIndex((d) => d.fileId === fileId);
    if (idx >= 0) {
      setSelectedDocIdx(idx);
    }
    setViewerPage(Math.max(1, pageNumber));
    setSearchTerm("");
  };

  const handleConfirmStudentProfile = () => {
    onSaveStep2Profile(profileState, 3);
    toast.success(`Student Profile confirmed for ${displayFullName}`);
  };

  const highlightTerms = useMemo(() => {
    const terms = [...activeSection.highlightKeywords];
    if (searchTerm.trim().length >= 2) terms.unshift(searchTerm.trim());
    return terms;
  }, [activeSection.highlightKeywords, searchTerm]);

  return (
    <>
      {/* ── LEFT PANEL: PROFILE SECTIONS (8 Rows) + INDICATOR KEY ── */}
      <aside
        style={{ left: "1.8%", top: "22.8%", width: "15.6%", height: "65.5%" }}
        className="absolute z-20 flex flex-col justify-between p-[0.55cqw] gap-[0.45cqw]"
      >
        {/* Top Section List */}
        <div className="flex flex-col min-h-0 flex-1">
          {/* Brushed Brass Plaque: PROFILE SECTIONS */}
          <div className="wp-rre-s02-plaque rounded-[4px] py-[0.28cqw] px-[0.35cqw] text-center mb-[0.34cqw] shrink-0">
            <span className="wp-rre-serif font-extrabold text-[clamp(13px,1.12cqw,21px)] tracking-[0.05em]">
              PROFILE SECTIONS
            </span>
          </div>

          {/* 8 Interactive Profile Section Rows with 4K Fresnel Pilot Lamps */}
          <div className="flex-1 flex flex-col justify-between gap-[0.14cqw]">
            {PROFILE_SECTIONS.map((sec) => {
              const st = profileState.statuses[sec.id] ?? "not_reviewed";
              const isSelected = sec.id === activeSection.id;
              const lampName = mapStatusToLamp(st);
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => handleSelectSection(sec.id)}
                  className={`w-full flex-1 flex items-center gap-[0.38cqw] px-[0.35cqw] rounded-[5px] text-left cursor-pointer transition-all ${
                    isSelected
                      ? "wp-rre-s02-sec-active text-[#FFF8DF]"
                      : "bg-[#051327]/72 border border-[#3A2C18]/75 text-[#E5DEC9] hover:border-[#C5A059]/75 hover:bg-[#0B203F]/85"
                  }`}
                >
                  <img
                    src={`/assets/records-review/lamps/lamp-${lampName}.png?v=${LAMP_V}`}
                    alt={formatStatusPillLabel(st)}
                    draggable={false}
                    className={`wp-rre-lamp wp-rre-lamp-${lampName} w-[1.48cqw] h-[1.48cqw] shrink-0`}
                  />
                  <span className="wp-rre-serif text-[clamp(13px,1.08cqw,20px)] font-semibold truncate flex-1 leading-none">
                    {sec.label}
                  </span>
                  {isSelected && (
                    <ChevronRight className="w-[0.95cqw] h-[0.95cqw] text-[#FFE598] shrink-0" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Lower Aged Brass/Parchment INDICATOR KEY Card */}
        <div className="wp-rre-s02-key-card rounded-[6px] p-[0.36cqw] shrink-0">
          <div className="text-center border-b border-[#6C4C1C]/45 pb-[0.15cqw] mb-[0.2cqw]">
            <span className="wp-rre-serif font-extrabold text-[clamp(12px,1.02cqw,19px)] tracking-[0.05em] text-[#1A1004]">
              INDICATOR KEY
            </span>
          </div>
          <div className="space-y-[0.18cqw]">
            {INDICATOR_KEY_LEGEND.map((item) => (
              <div key={item.lamp} className="flex items-center gap-[0.32cqw]">
                <img
                  src={`/assets/records-review/lamps/lamp-${item.lamp}.png?v=${LAMP_V}`}
                  alt=""
                  draggable={false}
                  className={`wp-rre-lamp wp-rre-lamp-${item.lamp} w-[1.22cqw] h-[1.22cqw] shrink-0`}
                />
                <div className="min-w-0 leading-[1.08]">
                  <div className="wp-rre-serif font-extrabold text-[clamp(11px,0.92cqw,17px)] text-[#1A1004] truncate">
                    {item.title}
                  </div>
                  <div className="text-[clamp(10px,0.78cqw,14px)] font-semibold text-[#3B260A] truncate">
                    {item.sub}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </aside>

      {/* ── CENTER BINDER TOP NAVY HEADER PLAQUE ("Student Intelligence Station") ── */}
      <div
        style={{ left: "30.8%", top: "25.0%", width: "33.4%", height: "6.2%" }}
        className="pointer-events-none absolute z-20 flex flex-col items-center justify-center text-center px-[0.5cqw]"
      >
        <div className="wp-rre-serif font-bold text-[clamp(19px,1.76cqw,34px)] text-[#FFF3D1] leading-none drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]">
          Student Intelligence Station
        </div>
        <div className="text-[clamp(11px,0.84cqw,16px)] tracking-[0.18em] text-[#E6C983] uppercase font-semibold mt-[0.2cqw] leading-none">
          A COMPREHENSIVE VIEW OF THE STUDENT
        </div>
      </div>

      {/* ── RIGHT-EDGE DIE-CUT PARCHMENT INDEX TABS ── */}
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
              t.step === 2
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
        className="absolute z-20 px-[0.95cqw] py-[0.5cqw] text-[#1F1406] flex flex-col justify-between gap-[0.45cqw] overflow-hidden"
      >
        {/* UPPER HERO: Tilted 4K Brass-Clipped Polaroid + Student Brass Nameplate + Quick Identity (Clears Lighthouse) */}
        <div className="flex items-start gap-[0.95cqw] pr-[9.4cqw] shrink-0">
          <StudentPolaroidPhoto
            studentId={studentId}
            studentFirstName={student?.firstName || undefined}
            studentFullName={displayFullName}
            variant="binder"
          />

          <div className="flex-1 min-w-0 pt-[0.25cqw]">
            {/* Riveted Parchment/Brass Nameplate */}
            <div className="wp-rre-s02-plaque rounded-[4px] px-[0.7cqw] py-[0.22cqw] text-center mb-[0.34cqw]">
              <h2 className="wp-rre-serif font-extrabold text-[clamp(19px,1.76cqw,34px)] text-[#1A1004] leading-tight truncate">
                {displayFullName}
              </h2>
            </div>

            {/* 3 Quick Identity Fact Lines */}
            <div className="space-y-[0.2cqw] text-[clamp(13.5px,1.12cqw,21px)] text-[#281A08] pl-[0.15cqw]">
              <div className="flex items-center gap-[0.65cqw] flex-wrap">
                <span className="inline-flex items-center gap-[0.28cqw]">
                  <Calendar className="w-[1.0cqw] h-[1.0cqw] text-[#5B3E16]" />
                  <strong className="wp-rre-serif">Age:</strong> {computedAge ?? "—"}
                </span>
                <span className="inline-flex items-center gap-[0.25cqw]">
                  <strong className="wp-rre-serif">Grade:</strong> {displayGrade}
                </span>
              </div>
              <div className="flex items-center gap-[0.28cqw] truncate">
                <School className="w-[1.0cqw] h-[1.0cqw] text-[#5B3E16] shrink-0" />
                <strong className="wp-rre-serif shrink-0">School:</strong>
                <span className="truncate">{displaySchool}</span>
              </div>
              <div className="flex items-center gap-[0.28cqw] truncate">
                <Building2 className="w-[1.0cqw] h-[1.0cqw] text-[#5B3E16] shrink-0" />
                <strong className="wp-rre-serif shrink-0">District:</strong>
                <span className="truncate">{displayDistrict}</span>
              </div>
            </div>
          </div>
        </div>

        {/* LOWER SPLIT: Active Section Verification Card (Left) + Source Reference Card (Right) */}
        <div className="flex-1 min-h-0 grid grid-cols-[1.95fr_1fr] gap-[0.65cqw]">
          {/* Active Section Details & Inline Verification Editor */}
          <div className="wp-rre-s02-parchment-card rounded-[6px] flex flex-col min-h-0 overflow-hidden">
            {/* Pointed Brushed Brass Header Bar with < Section Title + Status > */}
            <div className="wp-rre-s02-plaque px-[0.38cqw] py-[0.26cqw] flex items-center justify-between gap-[0.28cqw] shrink-0">
              <button
                type="button"
                onClick={() => {
                  const prevIdx =
                    (activeSectionIdx - 1 + PROFILE_SECTIONS.length) % PROFILE_SECTIONS.length;
                  handleSelectSection(PROFILE_SECTIONS[prevIdx].id);
                }}
                title="Previous profile section"
                className="p-[0.12cqw] rounded hover:bg-black/15 cursor-pointer"
              >
                <ChevronLeft className="w-[1.05cqw] h-[1.05cqw] text-[#1A1004]" />
              </button>

              <div className="flex items-center gap-[0.4cqw] min-w-0">
                <span className="wp-rre-serif font-extrabold text-[clamp(13.5px,1.14cqw,21px)] tracking-[0.04em] text-[#1A1004] truncate">
                  {activeSection.heading}
                </span>
                <span className="inline-flex items-center gap-[0.24cqw] px-[0.42cqw] py-[0.08cqw] rounded-full bg-[#1C1206]/12 border border-[#5B3E16]/40 text-[clamp(11.5px,0.92cqw,17px)] font-bold text-[#1A1004] shrink-0">
                  <img
                    src={`/assets/records-review/lamps/lamp-${mapStatusToLamp(activeStatus)}.png?v=${LAMP_V}`}
                    alt=""
                    draggable={false}
                    className="w-[1.02cqw] h-[1.02cqw]"
                  />
                  {formatStatusPillLabel(activeStatus)}
                </span>
              </div>

              <button
                type="button"
                onClick={() => {
                  const nextIdx = (activeSectionIdx + 1) % PROFILE_SECTIONS.length;
                  handleSelectSection(PROFILE_SECTIONS[nextIdx].id);
                }}
                title="Next profile section"
                className="p-[0.12cqw] rounded hover:bg-black/15 cursor-pointer"
              >
                <ChevronRight className="w-[1.05cqw] h-[1.05cqw] text-[#1A1004]" />
              </button>
            </div>

            {/* Editable Section Rows */}
            <div className="wp-rre-parchment-scroll flex-1 overflow-y-auto px-[0.65cqw] py-[0.38cqw] space-y-[0.24cqw]">
              {activeSection.fields.map((f, idx) => {
                const val = activeValues[f.key] ?? "";
                const showAgeInline = activeSection.id === "identity" && f.key === "dateOfBirth" && computedAge;
                return (
                  <div
                    key={f.key}
                    className="flex items-center gap-[0.35cqw] border-b border-[#8C6D3B]/20 pb-[0.2cqw] last:border-b-0"
                  >
                    {renderFieldIcon(f.icon)}
                    <label className="wp-rre-serif font-bold text-[clamp(13px,1.06cqw,19px)] text-[#35230C] w-[38%] shrink-0 truncate">
                      {f.label}:
                    </label>
                    <input
                      ref={idx === 0 ? firstInputRef : undefined}
                      type="text"
                      value={val}
                      onChange={(e) => handleFieldChange(f.key, e.target.value)}
                      onBlur={handleFieldBlur}
                      placeholder={f.placeholder}
                      className="flex-1 min-w-0 bg-transparent hover:bg-[#FFF9EB]/60 focus:bg-[#FFFDF5] rounded px-[0.28cqw] py-[0.1cqw] text-[clamp(13.5px,1.08cqw,20px)] font-semibold text-[#1A1004] placeholder:text-[#8E7349]/65 focus:outline-none focus:ring-1 focus:ring-[#9E7530]"
                    />
                    {showAgeInline && (
                      <span className="text-[clamp(12.5px,1.0cqw,18px)] font-bold text-[#4B3212] shrink-0">
                        Age: {computedAge}
                      </span>
                    )}
                  </div>
                );
              })}

              {/* Optional Advocate Note when Flagged for Correction or Insufficient Info */}
              {(activeStatus === "needs_correction" ||
                activeStatus === "insufficient" ||
                activeCorrectionNote) && (
                <div className="pt-[0.25cqw]">
                  <input
                    type="text"
                    value={activeCorrectionNote}
                    onChange={(e) =>
                      setProfileState((prev) => ({
                        ...prev,
                        correctionNotes: {
                          ...prev.correctionNotes,
                          [activeSection.id]: e.target.value,
                        },
                      }))
                    }
                    onBlur={handleFieldBlur}
                    placeholder={
                      activeStatus === "insufficient"
                        ? "Note which record is needed to verify this section…"
                        : "Note what needs correction or follow-up…"
                    }
                    className="w-full rounded border border-amber-700/45 bg-[#FFF6DF] px-[0.4cqw] py-[0.22cqw] text-[clamp(12px,0.96cqw,17px)] text-[#3A2206] placeholder:text-[#7E5A23]/75 focus:outline-none"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Source Reference Card */}
          <div className="wp-rre-s02-parchment-card rounded-[6px] flex flex-col min-h-0 overflow-hidden">
            <div className="wp-rre-s02-plaque px-[0.4cqw] py-[0.26cqw] text-center shrink-0">
              <span className="wp-rre-serif font-extrabold text-[clamp(12.5px,1.04cqw,19px)] text-[#1A1004]">
                Source Reference
              </span>
            </div>

            <div className="wp-rre-parchment-scroll flex-1 overflow-y-auto p-[0.42cqw] flex flex-col justify-between gap-[0.35cqw]">
              <div className="space-y-[0.32cqw]">
                {activeSources.length > 0 ? (
                  activeSources.map((src, i) => (
                    <button
                      key={`${src.fileId}-${src.pageNumber}-${i}`}
                      type="button"
                      onClick={() => handleJumpToCitation(src.fileId, src.pageNumber)}
                      title={`Jump to ${src.fileName} · Page ${src.pageNumber}`}
                      className="w-full p-[0.38cqw] rounded-[4px] bg-[#FFFBF0] hover:bg-[#FFF4D6] border border-[#9E7B42]/65 flex items-center justify-between gap-[0.3cqw] text-left cursor-pointer shadow-xs transition-colors"
                    >
                      <div className="flex items-center gap-[0.32cqw] min-w-0">
                        <FileText className="w-[1.15cqw] h-[1.15cqw] text-[#5B3E16] shrink-0" />
                        <div className="min-w-0 leading-[1.18]">
                          <div className="text-[clamp(12px,0.96cqw,17px)] font-bold text-[#1A1004] truncate">
                            {src.shortLabel}
                          </div>
                          <div className="text-[clamp(11.5px,0.88cqw,16px)] text-[#5B401A]">
                            Page {src.pageNumber}
                          </div>
                        </div>
                      </div>
                      <ExternalLink className="w-[0.9cqw] h-[0.9cqw] text-[#6B4A1B] shrink-0" />
                    </button>
                  ))
                ) : (
                  <p className="text-[clamp(12px,0.92cqw,17px)] text-[#5C4321] italic text-center py-[0.45cqw]">
                    No page cited yet for {activeSection.label}.
                  </p>
                )}
              </div>

              {activePdfSummary && (
                <button
                  type="button"
                  onClick={handlePinCurrentSource}
                  className="w-full py-[0.26cqw] px-[0.35cqw] rounded border border-[#7E5B24]/55 bg-[#EFE0BC] hover:bg-[#E7D19E] text-[clamp(12px,0.92cqw,17px)] font-bold text-[#251706] flex items-center justify-center gap-[0.24cqw] cursor-pointer transition-colors shrink-0"
                >
                  <Pin className="w-[0.9cqw] h-[0.9cqw]" />
                  <span>Pin Page {viewerPage}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </main>

      {/* ── TOP-RIGHT HEADER BAR: < DOCUMENT SOURCE > ── */}
      <div
        style={{ left: "73.7%", top: "23.6%", width: "24.4%", height: "5.2%" }}
        className="absolute z-20 flex items-center justify-between px-[0.45cqw] gap-[0.3cqw]"
      >
        <button
          type="button"
          disabled={pdfList.length <= 1}
          onClick={() => {
            setSelectedDocIdx((i) => (i - 1 + pdfList.length) % Math.max(1, pdfList.length));
            setViewerPage(1);
          }}
          title="Previous student PDF"
          className="text-[#F0D388] hover:text-white disabled:opacity-35 cursor-pointer transition-colors"
        >
          <ChevronLeft className="w-[1.2cqw] h-[1.2cqw]" />
        </button>

        <div
          title={activePdfSummary?.fileName || "Student Vault Document Source"}
          className="wp-rre-s02-plaque flex-1 max-w-[78%] rounded-[4px] py-[0.2cqw] px-[0.5cqw] text-center truncate"
        >
          <span className="wp-rre-serif font-extrabold text-[clamp(13px,1.1cqw,21px)] tracking-[0.06em]">
            DOCUMENT SOURCE
          </span>
        </div>

        <button
          type="button"
          disabled={pdfList.length <= 1}
          onClick={() => {
            setSelectedDocIdx((i) => (i + 1) % Math.max(1, pdfList.length));
            setViewerPage(1);
          }}
          title="Next student PDF"
          className="text-[#F0D388] hover:text-white disabled:opacity-35 cursor-pointer transition-colors"
        >
          <ChevronRight className="w-[1.2cqw] h-[1.2cqw]" />
        </button>
      </div>

      {/* ── TOP-RIGHT WHITE FRAME: LIVE DOCUMENT SOURCE READER WITH YELLOW HIGHLIGHTS ── */}
      <section
        style={{ left: "73.7%", top: "29.8%", width: "24.4%", height: "31.6%" }}
        className="absolute z-20 flex flex-col overflow-hidden text-[#111827]"
      >
        {/* Optional Quick Search Drawer */}
        {searchOpen && (
          <div className="px-[0.5cqw] py-[0.25cqw] bg-[#EEF2F7] border-b border-slate-300 flex items-center gap-[0.3cqw] shrink-0">
            <Search className="w-[0.88cqw] h-[0.88cqw] text-slate-500 shrink-0" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search pages (native + OCR)…"
              autoFocus
              className="flex-1 bg-white rounded border border-slate-300 px-[0.4cqw] h-[2.05cqw] text-[clamp(12.5px,0.96cqw,17px)] focus:outline-none"
            />
          </div>
        )}

        {/* Paper Document Viewport */}
        <div className="flex-1 overflow-y-auto px-[0.75cqw] py-[0.55cqw] text-[clamp(13px,1.04cqw,19px)] leading-[1.44] text-[#111827]">
          {docQuery.isLoading ? (
            <div className="flex items-center gap-[0.4cqw] text-slate-600 pt-[0.6cqw]">
              <Loader2 className="w-[1.1cqw] h-[1.1cqw] animate-spin" />
              <span>Resolving &amp; indexing PDF…</span>
            </div>
          ) : searchTerm.trim().length >= 2 && searchQuery.data ? (
            <div className="space-y-[0.35cqw]">
              <div className="font-bold text-[clamp(12.5px,0.96cqw,17px)] text-sky-900">
                {searchQuery.data.totalMatches} match(es) in {activePdfSummary?.fileName}
              </div>
              {searchQuery.data.hits.slice(0, 5).map((hit, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setViewerPage(hit.pdfPageNumber);
                    setSearchOpen(false);
                  }}
                  className="w-full text-left p-[0.38cqw] rounded bg-[#FEF08A]/75 hover:bg-[#FEF08A] border border-amber-400 cursor-pointer"
                >
                  <span className="font-bold">p.{hit.pdfPageNumber}:</span> {hit.contextSnippet}
                </button>
              ))}
            </div>
          ) : currentPageObj ? (
            <div className="space-y-[0.35cqw]">
              <div className="font-bold text-[clamp(13.5px,1.08cqw,20px)] text-center border-b border-slate-300 pb-[0.22cqw] text-[#0F172A] truncate">
                {activeDoc?.fileName || activePdfSummary?.fileName}
              </div>
              {currentPageObj.extractionMethod === "ocr_fallback" && (
                <span className="inline-block px-[0.4cqw] py-[0.08cqw] rounded bg-sky-100 text-sky-900 font-bold text-[clamp(11px,0.82cqw,14px)]">
                  OCR Scanned Page
                </span>
              )}
              <div className="whitespace-pre-wrap">
                {renderHighlightedDocumentText(
                  currentPageObj.extractedText || "No text detected on this page.",
                  highlightTerms
                )}
              </div>
            </div>
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-center text-slate-500 px-[0.8cqw] gap-[0.35cqw]">
              <FileText className="w-[1.9cqw] h-[1.9cqw] text-slate-400" />
              <p className="text-[clamp(13px,1.02cqw,18px)] font-medium">
                {activeDoc?.message || "No PDF records uploaded yet for this student."}
              </p>
            </div>
          )}
        </div>

        {/* Crisp Dark Navy Bottom Document Pager Bar */}
        <div className="h-[2.5cqw] bg-[#06152B] border-t border-[#C5A059]/45 px-[0.55cqw] flex items-center justify-between text-[#E8EEF7] shrink-0">
          <div className="flex items-center gap-[0.35cqw]">
            <button
              type="button"
              onClick={() => setViewerPage(1)}
              disabled={viewerPage <= 1}
              title="First page"
              className="hover:text-[#FFE394] disabled:opacity-35 cursor-pointer"
            >
              <ChevronsLeft className="w-[1.08cqw] h-[1.08cqw]" />
            </button>
            <button
              type="button"
              onClick={() => setViewerPage((p) => Math.max(1, p - 1))}
              disabled={viewerPage <= 1}
              title="Previous page"
              className="hover:text-[#FFE394] disabled:opacity-35 cursor-pointer"
            >
              <ChevronLeft className="w-[1.12cqw] h-[1.12cqw]" />
            </button>
          </div>

          <span className="text-[clamp(12.5px,0.98cqw,18px)] font-semibold tracking-wide text-[#F3EBD8] tabular-nums">
            Page {viewerPage} of {totalPages}
          </span>

          <div className="flex items-center gap-[0.38cqw]">
            <button
              type="button"
              onClick={() => setViewerPage((p) => Math.min(totalPages, p + 1))}
              disabled={viewerPage >= totalPages}
              title="Next page"
              className="hover:text-[#FFE394] disabled:opacity-35 cursor-pointer"
            >
              <ChevronRight className="w-[1.05cqw] h-[1.05cqw]" />
            </button>
            <button
              type="button"
              onClick={() => setSearchOpen((o) => !o)}
              title="Search document text"
              className={`hover:text-[#FFE394] cursor-pointer ${
                searchOpen ? "text-[#FFE394]" : "text-[#CBD5E1]"
              }`}
            >
              <Search className="w-[0.98cqw] h-[0.98cqw]" />
            </button>
          </div>
        </div>
      </section>

      {/* ── BOTTOM-RIGHT NAVY FRAME: VERIFICATION ACTION (3 Tactile Tiles) ── */}
      <section
        style={{ left: "73.7%", top: "63.6%", width: "24.4%", height: "18.4%" }}
        className="absolute z-20 flex flex-col justify-between p-[0.5cqw] gap-[0.42cqw]"
      >
        <div className="flex justify-center shrink-0">
          <div className="wp-rre-s02-plaque rounded-[4px] px-[0.85cqw] py-[0.18cqw] text-center">
            <span className="wp-rre-serif font-extrabold text-[clamp(12.5px,1.04cqw,19px)] tracking-[0.06em]">
              VERIFICATION ACTION
            </span>
          </div>
        </div>

        <div className="flex-1 grid grid-cols-3 gap-[0.45cqw]">
          <button
            type="button"
            disabled={isSaving}
            onClick={() => handleVerificationAction("verified")}
            className={`rounded-[6px] flex flex-col items-center justify-center gap-[0.28cqw] px-[0.25cqw] text-center cursor-pointer transition-all hover:brightness-110 active:scale-[0.98] ${
              activeStatus === "verified"
                ? "wp-rre-s02-act-verified ring-2 ring-[#BBF7D0]"
                : "wp-rre-s02-act-verified opacity-90 hover:opacity-100"
            }`}
          >
            <span className="w-[1.85cqw] h-[1.85cqw] rounded-full border-[1.5px] border-white/85 flex items-center justify-center">
              <Check className="w-[1.2cqw] h-[1.2cqw] stroke-[2.8]" />
            </span>
            <span className="wp-rre-serif font-bold text-[clamp(13px,1.06cqw,19px)] leading-none">
              Verified
            </span>
          </button>

          <button
            type="button"
            disabled={isSaving}
            onClick={() => handleVerificationAction("needs_correction")}
            className={`rounded-[6px] flex flex-col items-center justify-center gap-[0.25cqw] px-[0.2cqw] text-center cursor-pointer transition-all hover:brightness-108 active:scale-[0.98] wp-rre-s02-act-brass ${
              activeStatus === "needs_correction" ? "wp-rre-s02-act-brass-active" : ""
            }`}
          >
            <Pencil className="w-[1.5cqw] h-[1.5cqw] stroke-[2.2]" />
            <span className="wp-rre-serif font-extrabold text-[clamp(12px,0.98cqw,18px)] leading-[1.06]">
              Needs
              <br />
              Correction
            </span>
          </button>

          <button
            type="button"
            disabled={isSaving}
            onClick={() => handleVerificationAction("insufficient")}
            className={`rounded-[6px] flex flex-col items-center justify-center gap-[0.25cqw] px-[0.2cqw] text-center cursor-pointer transition-all hover:brightness-108 active:scale-[0.98] ${
              activeStatus === "insufficient"
                ? "wp-rre-s02-act-red-active"
                : "wp-rre-s02-act-brass"
            }`}
          >
            <HelpCircle className="w-[1.55cqw] h-[1.55cqw] stroke-[2.2]" />
            <span className="wp-rre-serif font-extrabold text-[clamp(11.5px,0.92cqw,17px)] leading-[1.06]">
              Insufficient
              <br />
              Information
            </span>
          </button>
        </div>
      </section>

      {/* ── BOTTOM MAHOGANY DESK COMMAND BAR ── */}
      <div
        style={{ left: "20.0%", top: "88.6%", width: "63.4%", height: "8.6%" }}
        className="absolute z-20 flex items-center justify-between gap-[1.1cqw]"
      >
        <button
          type="button"
          onClick={() => onSelectStep(1)}
          className="wp-rre-s02-cmd-brass h-[84%] w-[18.8%] rounded-full flex items-center justify-center gap-[0.3cqw] px-[0.6cqw] cursor-pointer transition-all active:scale-[0.98]"
        >
          <span className="wp-rre-serif font-extrabold text-[clamp(12.5px,1.08cqw,20px)] leading-[1.06] text-center">
            « Back
            <br />
            to Intake
          </span>
        </button>

        <button
          type="button"
          data-crofty-target="rre-s02-confirm"
          disabled={isSaving}
          onClick={handleConfirmStudentProfile}
          className="wp-rre-s02-cmd-green h-[94%] flex-1 rounded-full flex items-center justify-center gap-[0.55cqw] px-[1.2cqw] cursor-pointer transition-all active:scale-[0.99]"
        >
          <span className="wp-rre-serif font-extrabold text-[clamp(18px,1.72cqw,34px)] tracking-[0.06em] text-[#FFF8E1] drop-shadow-[0_2px_4px_rgba(0,0,0,0.92)] truncate">
            CONFIRM STUDENT PROFILE
          </span>
          <ChevronRight className="w-[1.65cqw] h-[1.65cqw] text-[#FFF8E1] stroke-[2.6] shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => onSelectStep(3)}
          className="wp-rre-s02-cmd-brass h-[84%] w-[21.5%] rounded-full flex items-center justify-center gap-[0.3cqw] px-[0.6cqw] cursor-pointer transition-all active:scale-[0.98]"
        >
          <span className="wp-rre-serif font-extrabold text-[clamp(12.5px,1.08cqw,20px)] leading-[1.06] text-center">
            Next:
            <br />
            Parent Concerns
          </span>
          <ChevronRight className="w-[1.1cqw] h-[1.1cqw] stroke-[2.5] shrink-0" />
        </button>
      </div>
    </>
  );
}
