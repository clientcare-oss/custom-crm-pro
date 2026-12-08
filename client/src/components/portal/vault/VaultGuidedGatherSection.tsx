import React, { useEffect, useMemo, useState } from "react";
import {
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Compass,
  Copy,
  FilePlus2,
  FileStack,
  FileText,
  Pencil,
  TrendingUp,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { VaultDocument } from "@/components/portal/PortalDocumentVaultTab";
import type { VaultUploadPreset } from "@/components/portal/vault/StatusAwareUploadModal";
import "@/styles/vaultGuidedGather.css";

interface VaultGuidedGatherSectionProps {
  studentId: number;
  studentFirstName: string;
  studentFullName: string;
  documents: VaultDocument[];
  hasCurrentIep: boolean;
  onRequestUpload: (preset: VaultUploadPreset) => void;
  onOpenCameraScanner: () => void;
}

function formatShortTabDate(doc: VaultDocument): string {
  const raw = doc.documentDate || doc.updatedAt;
  if (!raw) return "Saved";
  const parsed = new Date(raw);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  }
  return String(raw).slice(0, 14);
}

/**
 * Collapsible Guided "Gather your documents" section inside the Client Portal Document Vault.
 * Reproduces the Admiralty stitched navy-leather pocket rack, aged manila tabs,
 * riveted brushed-brass shelf rail, and meshing brass gear window, collapsing cleanly
 * into a compact bar when not needed.
 */
export function VaultGuidedGatherSection({
  studentId,
  studentFirstName,
  studentFullName,
  documents,
  hasCurrentIep,
  onRequestUpload,
  onOpenCameraScanner,
}: VaultGuidedGatherSectionProps) {
  const collapsedKey = `waypoint_vault_guided_collapsed_${studentId}`;
  const noteKey = `waypoint_vault_advocate_note_${studentId}`;
  const noIepKey = `waypoint_vault_no_iep_yet_${studentId}`;
  const requestedCopyKey = `waypoint_vault_requested_copy_${studentId}`;

  const computeSmartDefaultCollapsed = () => {
    try {
      const saved = localStorage.getItem(collapsedKey);
      if (saved === "true") return true;
      if (saved === "false") return false;
    } catch {
      // ignore storage errors
    }
    return hasCurrentIep && documents.length >= 2;
  };

  const [isCollapsed, setIsCollapsed] = useState<boolean>(computeSmartDefaultCollapsed);
  const [noIepYet, setNoIepYet] = useState<boolean>(() => {
    try {
      return localStorage.getItem(noIepKey) === "true";
    } catch {
      return false;
    }
  });
  const [requestedCopy, setRequestedCopy] = useState<boolean>(() => {
    try {
      return localStorage.getItem(requestedCopyKey) === "true";
    } catch {
      return false;
    }
  });
  const [advocateNote, setAdvocateNote] = useState<string>(() => {
    try {
      return localStorage.getItem(noteKey) || "";
    } catch {
      return "";
    }
  });

  const [dragPocketId, setDragPocketId] = useState<string | null>(null);
  const [needCopyOpen, setNeedCopyOpen] = useState(false);
  const [noteModalOpen, setNoteModalOpen] = useState(false);
  const [noteDraft, setNoteDraft] = useState(advocateNote);
  const [showMeChoiceOpen, setShowMeChoiceOpen] = useState(false);

  // Sync per-student state cleanly when active student changes
  useEffect(() => {
    try {
      const savedCollapsed = localStorage.getItem(collapsedKey);
      if (savedCollapsed === "true" || savedCollapsed === "false") {
        setIsCollapsed(savedCollapsed === "true");
      } else {
        setIsCollapsed(hasCurrentIep && documents.length >= 2);
      }
      setNoIepYet(localStorage.getItem(noIepKey) === "true");
      setRequestedCopy(localStorage.getItem(requestedCopyKey) === "true");
      const savedNote = localStorage.getItem(noteKey) || "";
      setAdvocateNote(savedNote);
      setNoteDraft(savedNote);
    } catch {
      // ignore
    }
  }, [collapsedKey, noIepKey, requestedCopyKey, noteKey, hasCurrentIep, documents.length]);

  const persistCollapsed = (next: boolean) => {
    setIsCollapsed(next);
    try {
      localStorage.setItem(collapsedKey, String(next));
    } catch {
      // ignore
    }
  };

  const pockets = useMemo(() => {
    const currentIepDocs = documents.filter(
      (d) =>
        d.documentType === "Current IEP" ||
        (d.workspaceId === "ieps-504s" &&
          !/earlier|previous|historical/i.test(d.documentType || "") &&
          !/earlier|previous|old/i.test(d.title))
    );
    const evalDocs = documents.filter((d) => d.workspaceId === "evaluations");
    const earlierIepDocs = documents.filter(
      (d) =>
        (d.workspaceId === "ieps-504s" || /iep/i.test(d.documentType || "")) &&
        !currentIepDocs.some((c) => c.id === d.id)
    );
    const progressDocs = documents.filter(
      (d) =>
        d.workspaceId === "progress-reports" ||
        d.workspaceId === "school-records"
    );
    const otherShareDocs = documents.filter(
      (d) =>
        d.workspaceId === "medical-therapy" ||
        d.workspaceId === "communication" ||
        d.workspaceId === "behavior-fba" ||
        d.workspaceId === "data-work-samples"
    );

    return {
      currentIepDocs,
      evalDocs,
      earlierIepDocs,
      progressDocs,
      otherShareDocs,
    };
  }, [documents]);

  const latestEval = pockets.evalDocs[0] ?? null;
  const latestCurrentIep = pockets.currentIepDocs[0] ?? null;

  const statusHeadline = useMemo(() => {
    if (latestCurrentIep && latestEval) {
      return `${studentFirstName}'s current IEP and ${pockets.evalDocs.length} evaluation record(s) are saved. Add anything else below anytime.`;
    }
    if (latestEval && !latestCurrentIep) {
      return `Your ${latestEval.title.replace(/\.pdf$/i, "")} is saved. Add ${studentFirstName}'s current IEP whenever you have it.`;
    }
    if (latestCurrentIep) {
      return `${studentFirstName}'s current IEP is saved. Share any evaluations, earlier IEPs, or progress reports below when ready.`;
    }
    if (noIepYet) {
      return `No IEP yet for ${studentFirstName} — share evaluations, schoolwork, or anything helpful for your advocate below.`;
    }
    if (requestedCopy) {
      return `We noted you're requesting ${studentFirstName}'s IEP copy from school. Upload it or add optional records anytime.`;
    }
    return `Start with ${studentFirstName}'s current IEP if you have it, or drop in any helpful school records below.`;
  }, [
    latestCurrentIep,
    latestEval,
    pockets.evalDocs.length,
    studentFirstName,
    noIepYet,
    requestedCopy,
  ]);

  const savedBucketsCount = [
    pockets.currentIepDocs.length > 0 || noIepYet,
    pockets.evalDocs.length > 0,
    pockets.earlierIepDocs.length > 0,
    pockets.progressDocs.length > 0,
    pockets.otherShareDocs.length > 0,
  ].filter(Boolean).length;

  const ferpaRequestTemplate = `Hello [School Case Manager / Special Education Coordinator],\n\nI am writing to request a complete digital copy of my child ${studentFullName}'s current IEP (and most recent evaluation reports) for our family records under FERPA and IDEA.\n\nCould you please email PDF copies to me or share how I can pick them up this week?\n\nThank you,\n[Your Name]`;

  const handleToggleNoIepYet = () => {
    const next = !noIepYet;
    setNoIepYet(next);
    try {
      localStorage.setItem(noIepKey, String(next));
    } catch {
      // ignore
    }
    toast.info(
      next
        ? `Marked that ${studentFirstName} doesn't have an IEP yet.`
        : `Switched back to expecting a current IEP.`
    );
  };

  const handleSaveAdvocateNote = () => {
    const trimmed = noteDraft.trim();
    setAdvocateNote(trimmed);
    try {
      localStorage.setItem(noteKey, trimmed);
    } catch {
      // ignore
    }
    setNoteModalOpen(false);
    toast.success(
      trimmed ? "Note saved for your advocate." : "Advocate note cleared."
    );
  };

  const handleDoneForNow = () => {
    persistCollapsed(true);
    toast.success(
      "Saved for now — you can reopen the document gatherer anytime from the bar above."
    );
  };

  const makeDropProps = (pocketKey: string, preset: VaultUploadPreset) => ({
    onDragOver: (e: React.DragEvent) => {
      e.preventDefault();
      setDragPocketId(pocketKey);
    },
    onDragLeave: () => {
      setDragPocketId((curr) => (curr === pocketKey ? null : curr));
    },
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      setDragPocketId(null);
      onRequestUpload(preset);
    },
  });

  // ── COLLAPSED RIBBON STATE ────────────────────────────────────────────────
  if (isCollapsed) {
    return (
      <section
        aria-label="Gather your documents (Collapsed)"
        data-testid="vault-guided-gather-collapsed"
        className="wp-vg-collapsed-bar px-4 sm:px-6 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
      >
        <div
          onClick={() => persistCollapsed(false)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              persistCollapsed(false);
            }
          }}
          className="flex items-center gap-3 min-w-0 cursor-pointer flex-1"
        >
          <div className="w-9 h-9 rounded-full border border-[#DFBE77]/55 bg-[#041122] flex items-center justify-center shrink-0 shadow-sm">
            <Compass className="w-4.5 h-4.5 text-[#F0D284]" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="wp-vg-serif wp-vg-gold-title text-[16px] sm:text-[18px] font-bold leading-none">
                Gather your documents
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-[#030D1B] border border-[#DFBE77]/35 text-[#E8D29B]">
                {savedBucketsCount}/5 Ready
              </span>
            </div>
            <p className="text-xs text-[#C8D6E8] truncate mt-1">
              {statusHeadline}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="vault-guided-expand-btn"
            onClick={() => persistCollapsed(false)}
            className="wp-vg-brass-btn h-8.5 px-3.5 text-xs cursor-pointer"
          >
            <span>Open guide</span>
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
        </div>
      </section>
    );
  }

  // ── EXPANDED 4K LEATHER & BRASS GUIDED GATHERER ───────────────────────────
  return (
    <section
      aria-label="Gather your documents"
      data-testid="vault-guided-gather-expanded"
      className="wp-vg-shell px-4 sm:px-7 lg:px-9 pt-4 pb-5 sm:pb-6"
    >
      {/* Top Waypoint Header + Student Brass Nameplate + Collapse Trigger */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-2.5 border-b border-[#C5A059]/28">
        <div className="flex items-center gap-2">
          <Compass className="w-4 h-4 text-[#DFBE77]" />
          <span className="wp-vg-serif text-[11px] sm:text-xs font-semibold tracking-[0.22em] text-[#E6CFA0] uppercase">
            WAYPOINT ADVOCATES
          </span>
        </div>

        <div className="flex items-center gap-2.5 ml-auto">
          <div className="wp-vg-nameplate text-xs sm:text-sm min-w-[138px]">
            <span aria-hidden="true" className="wp-vg-rivet absolute top-1 left-1" />
            <span aria-hidden="true" className="wp-vg-rivet absolute top-1 right-1" />
            <span aria-hidden="true" className="wp-vg-rivet absolute bottom-1 left-1" />
            <span aria-hidden="true" className="wp-vg-rivet absolute bottom-1 right-1" />
            <span className="truncate">{studentFullName}</span>
          </div>

          <button
            type="button"
            data-testid="vault-guided-collapse-btn"
            onClick={() => persistCollapsed(true)}
            className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md border border-[#DFBE77]/35 bg-[#040F20]/85 hover:bg-[#0B2242] text-[11px] font-medium text-[#DECBA6] hover:text-[#FFF3D1] cursor-pointer transition-colors"
            title="Collapse guided document gatherer when not needed"
          >
            <span>Hide</span>
            <ChevronUp className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Title & Warm Guided Prompt */}
      <div className="mt-4">
        <h2 className="wp-vg-serif wp-vg-gold-title text-[28px] sm:text-[34px] lg:text-[38px] font-bold leading-[1.08] tracking-tight inline-block pb-1 border-b border-[#C5A059]/45">
          Gather your documents
        </h2>
        <p className="text-xs sm:text-[14px] text-[#DCE6F5] mt-2 leading-relaxed">
          {statusHeadline}
        </p>
      </div>

      {/* Main Split: Left Hero Pocket (Current IEP) + Right Connected 4-Pocket Rack */}
      <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-7 items-end">
        {/* ── LEFT: HERO POCKET ("Current IEP") ── */}
        <div
          className="lg:col-span-4 relative flex flex-col items-stretch"
          {...makeDropProps("current-iep", {
            isCurrentIep: true,
            targetFolder: "ieps-504s",
            documentType: "Current IEP",
          })}
        >
          {/* Aged Manila Stepped Folder Tab Peeking Out Top */}
          <div className="mx-3.5 flex flex-col items-center">
            <div className="wp-vg-tab-ear w-[54%] h-3 -mb-[1px]" />
            <div className="wp-vg-tab-front w-full px-3 pt-2.5 pb-3 text-center">
              <div className="wp-vg-serif font-extrabold text-[19px] sm:text-[21px] leading-none text-[#1A1004]">
                Current IEP
              </div>
              <div className="text-[11px] sm:text-[11.5px] font-medium text-[#463114] mt-1">
                {latestCurrentIep
                  ? `On file · ${formatShortTabDate(latestCurrentIep)}`
                  : noIepYet
                  ? "Marked: No IEP yet (optional)"
                  : "Required if your child has an IEP"}
              </div>
            </div>
          </div>

          {/* Left/Right Mounted Brass Lugs */}
          <div className="relative">
            <div
              aria-hidden="true"
              className="wp-vg-brass-lug hidden sm:flex items-center justify-center absolute -left-2.5 top-1/2 -translate-y-1/2 w-3 h-7 rounded-l z-0"
            >
              <span className="wp-vg-rivet" />
            </div>
            <div
              aria-hidden="true"
              className="wp-vg-brass-lug hidden sm:flex items-center justify-center absolute -right-2.5 top-1/2 -translate-y-1/2 w-3 h-7 rounded-r z-0"
            >
              <span className="wp-vg-rivet" />
            </div>

            {/* Deep Midnight-Navy Stitched Pebbled Leather Hero Pocket */}
            <div
              className={`wp-vg-pocket-leather wp-vg-pocket-interactive rounded-xl px-4 pt-5 pb-4 text-center relative z-10 ${
                dragPocketId === "current-iep" ? "wp-vg-pocket-drag" : ""
              }`}
            >
              <div className="wp-vg-pocket-stitch" />

              <div className="relative z-10 flex flex-col items-center">
                <div className="relative mb-3">
                  <FileText className="w-8 h-8 text-[#DFBE77] stroke-[1.5]" />
                  {latestCurrentIep && (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 fill-[#051B14] absolute -right-1.5 -bottom-1" />
                  )}
                </div>

                <button
                  type="button"
                  data-testid="vault-guided-upload-current-iep"
                  onClick={() =>
                    onRequestUpload({
                      isCurrentIep: true,
                      targetFolder: "ieps-504s",
                      documentType: "Current IEP",
                    })
                  }
                  className="wp-vg-brass-btn w-full h-11 px-4 text-sm sm:text-[15px] cursor-pointer"
                >
                  <Upload className="w-4 h-4 stroke-[2.3]" />
                  <span>
                    {latestCurrentIep ? "Update current IEP" : "Upload current IEP"}
                  </span>
                </button>

                <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] sm:text-xs text-[#C7D5E8]">
                  <button
                    type="button"
                    onClick={() => setNeedCopyOpen(true)}
                    className="underline underline-offset-4 decoration-[#A8BCD6]/70 hover:text-[#FFE394] cursor-pointer transition-colors"
                  >
                    {requestedCopy ? "Copy requested ✓" : "I need a copy"}
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleNoIepYet}
                    className="underline underline-offset-4 decoration-[#A8BCD6]/70 hover:text-[#FFE394] cursor-pointer transition-colors"
                  >
                    {noIepYet
                      ? "Actually we have an IEP"
                      : "My child doesn't have an IEP yet"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ── RIGHT: OPTIONAL DOCUMENTS 4-POCKET RACK ── */}
        <div className="lg:col-span-8 flex flex-col">
          {/* Section Header Row */}
          <div className="mb-3">
            <div className="flex items-center gap-3">
              <h3 className="wp-vg-serif wp-vg-gold-title text-[20px] sm:text-[23px] font-bold leading-none shrink-0">
                Optional documents
              </h3>
              <div className="h-[1px] flex-1 bg-gradient-to-r from-[#C5A059]/65 to-transparent" />
            </div>
            <p className="text-xs sm:text-[13px] text-[#C8D6E8] mt-1">
              Share what you already have. We&apos;ll let you know if anything else would help.
            </p>
          </div>

          {/* Connected 4-Pocket Rack Seated on Riveted Brass Bottom Rail */}
          <div className="relative">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 sm:gap-2 px-1 sm:px-2 items-end">
              {/* POCKET 1: EVALUATIONS (With Back Saved Tab + Clockwork Brass Gear Window) */}
              <div
                className="flex flex-col"
                {...makeDropProps("evaluations", {
                  isCurrentIep: false,
                  targetFolder: "evaluations",
                  documentType: "Evaluation",
                })}
              >
                <div className="mx-2">
                  {/* Stepped Back Tab showing saved document like "Speech evaluation · Dec 7" */}
                  {latestEval && (
                    <div className="wp-vg-tab-back mx-1 px-1.5 py-0.5 text-[9.5px] font-semibold text-[#2E1F09] text-center truncate -mb-1">
                      {latestEval.title.replace(/\.pdf$/i, "")} ·{" "}
                      {formatShortTabDate(latestEval)}
                    </div>
                  )}
                  <div className="wp-vg-tab-front pt-2 pb-2 px-1.5 text-center relative z-10">
                    <div className="wp-vg-serif font-extrabold text-[13.5px] sm:text-[14.5px] text-[#1A1004] truncate">
                      Evaluations
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    onRequestUpload({
                      isCurrentIep: false,
                      targetFolder: "evaluations",
                      documentType: "Evaluation",
                    })
                  }
                  className={`wp-vg-pocket-leather wp-vg-pocket-interactive rounded-t-lg pt-3.5 pb-2.5 px-2.5 flex flex-col items-center cursor-pointer text-center min-h-[146px] justify-between ${
                    dragPocketId === "evaluations" ? "wp-vg-pocket-drag" : ""
                  }`}
                  title="Upload Psycho-ed, Speech, OT, or outside evaluations"
                >
                  <div className="wp-vg-pocket-stitch" />
                  <div className="relative z-10 flex items-center gap-1.5 w-full justify-center">
                    <span className="h-[1px] w-4 bg-[#C5A059]/45" />
                    <ClipboardList className="w-6.5 h-6.5 text-[#DFBE77] stroke-[1.5]" />
                    <span className="h-[1px] w-4 bg-[#C5A059]/45" />
                  </div>

                  {/* Recessed Brass Mechanical Clockwork Gear Window */}
                  <div className="wp-vg-gear-window relative z-10 w-full h-[54px] mt-2 flex items-center justify-center px-2">
                    <span aria-hidden="true" className="wp-vg-rivet absolute top-1 left-1" />
                    <span aria-hidden="true" className="wp-vg-rivet absolute top-1 right-1" />
                    <span aria-hidden="true" className="wp-vg-rivet absolute bottom-1 left-1" />
                    <span aria-hidden="true" className="wp-vg-rivet absolute bottom-1 right-1" />

                    <img
                      src="/assets/portal-students/dossier-brass-gear.png"
                      alt=""
                      draggable={false}
                      className="wp-vg-gear-cw w-10 h-10 object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)]"
                    />
                    <img
                      src="/assets/portal-students/dossier-brass-gear.png"
                      alt=""
                      draggable={false}
                      className="wp-vg-gear-ccw w-6.5 h-6.5 -ml-2 mt-2.5 object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)]"
                    />
                    <div aria-hidden="true" className="wp-vg-gear-rack absolute right-0 top-0 bottom-0 w-2" />
                  </div>
                </button>
              </div>

              {/* POCKET 2: EARLIER IEPS */}
              <div
                className="flex flex-col"
                {...makeDropProps("earlier-ieps", {
                  isCurrentIep: false,
                  targetFolder: "ieps-504s",
                  documentType: "Previous IEP",
                })}
              >
                <div className="mx-2">
                  {pockets.earlierIepDocs[0] && (
                    <div className="wp-vg-tab-back mx-1 px-1.5 py-0.5 text-[9.5px] font-semibold text-[#2E1F09] text-center truncate -mb-1">
                      {pockets.earlierIepDocs.length} saved
                    </div>
                  )}
                  <div className="wp-vg-tab-front pt-1.5 pb-1.5 px-1.5 text-center relative z-10">
                    <div className="wp-vg-serif font-extrabold text-[12.5px] sm:text-[13.5px] leading-[1.1] text-[#1A1004]">
                      Earlier
                      <br />
                      IEPs
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    onRequestUpload({
                      isCurrentIep: false,
                      targetFolder: "ieps-504s",
                      documentType: "Previous IEP",
                    })
                  }
                  className={`wp-vg-pocket-leather wp-vg-pocket-interactive rounded-t-lg px-2.5 flex flex-col items-center justify-center cursor-pointer text-center min-h-[146px] ${
                    dragPocketId === "earlier-ieps" ? "wp-vg-pocket-drag" : ""
                  }`}
                  title="Upload prior-year IEPs or historical amendments"
                >
                  <div className="wp-vg-pocket-stitch" />
                  <div className="relative z-10 flex items-center gap-2">
                    <span className="h-[1px] w-4 bg-[#C5A059]/45" />
                    <FileStack className="w-7 h-7 text-[#DFBE77] stroke-[1.5]" />
                    <span className="h-[1px] w-4 bg-[#C5A059]/45" />
                  </div>
                  {pockets.earlierIepDocs.length > 0 && (
                    <span className="relative z-10 mt-2.5 text-[10px] font-semibold text-emerald-300">
                      {pockets.earlierIepDocs.length} on file
                    </span>
                  )}
                </button>
              </div>

              {/* POCKET 3: PROGRESS & SCHOOLWORK */}
              <div
                className="flex flex-col"
                {...makeDropProps("progress", {
                  isCurrentIep: false,
                  targetFolder: "progress-reports",
                  documentType: "Progress Report",
                })}
              >
                <div className="mx-2">
                  {pockets.progressDocs[0] && (
                    <div className="wp-vg-tab-back mx-1 px-1.5 py-0.5 text-[9.5px] font-semibold text-[#2E1F09] text-center truncate -mb-1">
                      {pockets.progressDocs.length} saved
                    </div>
                  )}
                  <div className="wp-vg-tab-front pt-1.5 pb-1.5 px-1.5 text-center relative z-10">
                    <div className="wp-vg-serif font-extrabold text-[12px] sm:text-[13px] leading-[1.1] text-[#1A1004]">
                      Progress &amp;
                      <br />
                      schoolwork
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    onRequestUpload({
                      isCurrentIep: false,
                      targetFolder: "progress-reports",
                      documentType: "Progress Report",
                    })
                  }
                  className={`wp-vg-pocket-leather wp-vg-pocket-interactive rounded-t-lg px-2.5 flex flex-col items-center justify-center cursor-pointer text-center min-h-[146px] ${
                    dragPocketId === "progress" ? "wp-vg-pocket-drag" : ""
                  }`}
                  title="Upload IEP goal progress reports, report cards, or classroom work"
                >
                  <div className="wp-vg-pocket-stitch" />
                  <div className="relative z-10 flex items-center gap-2">
                    <span className="h-[1px] w-4 bg-[#C5A059]/45" />
                    <TrendingUp className="w-7 h-7 text-[#DFBE77] stroke-[1.5]" />
                    <span className="h-[1px] w-4 bg-[#C5A059]/45" />
                  </div>
                  {pockets.progressDocs.length > 0 && (
                    <span className="relative z-10 mt-2.5 text-[10px] font-semibold text-emerald-300">
                      {pockets.progressDocs.length} on file
                    </span>
                  )}
                </button>
              </div>

              {/* POCKET 4: SOMETHING I WANT YOU TO SEE */}
              <div
                className="flex flex-col"
                {...makeDropProps("see", {
                  isCurrentIep: false,
                  targetFolder: "data-work-samples",
                  documentType: "Work Sample / Family Record",
                })}
              >
                <div className="mx-2">
                  {pockets.otherShareDocs[0] && (
                    <div className="wp-vg-tab-back mx-1 px-1.5 py-0.5 text-[9.5px] font-semibold text-[#2E1F09] text-center truncate -mb-1">
                      {pockets.otherShareDocs.length} saved
                    </div>
                  )}
                  <div className="wp-vg-tab-front pt-1 pb-1.5 px-1 text-center relative z-10">
                    <div className="wp-vg-serif font-extrabold text-[11px] sm:text-[12px] leading-[1.06] text-[#1A1004]">
                      Something
                      <br />I want you
                      <br />
                      to see
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setShowMeChoiceOpen(true)}
                  className={`wp-vg-pocket-leather wp-vg-pocket-interactive rounded-t-lg px-2.5 flex flex-col items-center justify-center cursor-pointer text-center min-h-[146px] ${
                    dragPocketId === "see" ? "wp-vg-pocket-drag" : ""
                  }`}
                  title="Upload a file or snap a photo of paper work/letters for your advocate"
                >
                  <div className="wp-vg-pocket-stitch" />
                  <div className="relative z-10 flex items-center gap-2">
                    <span className="h-[1px] w-4 bg-[#C5A059]/45" />
                    <Camera className="w-7 h-7 text-[#DFBE77] stroke-[1.5]" />
                    <span className="h-[1px] w-4 bg-[#C5A059]/45" />
                  </div>
                  {pockets.otherShareDocs.length > 0 && (
                    <span className="relative z-10 mt-2.5 text-[10px] font-semibold text-emerald-300">
                      {pockets.otherShareDocs.length} on file
                    </span>
                  )}
                </button>
              </div>
            </div>

            {/* Full-Width Brushed-Brass Riveted Shelf Rail */}
            <div className="wp-vg-brass-rail w-full flex items-center justify-between px-2.5">
              <span aria-hidden="true" className="wp-vg-rivet" />
              <span aria-hidden="true" className="wp-vg-rivet" />
            </div>
          </div>

          {/* Centered Action Below Rail: "Add several files together" */}
          <div className="mt-4 flex justify-center">
            <button
              type="button"
              data-testid="vault-guided-add-several-btn"
              onClick={() =>
                onRequestUpload({
                  isCurrentIep: false,
                  targetFolder: "auto",
                })
              }
              className="wp-vg-brass-btn h-10 px-5 text-xs sm:text-sm cursor-pointer"
            >
              <FilePlus2 className="w-4 h-4 stroke-[2.2]" />
              <span>Add several files together</span>
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Footer Row: "Add a note for your advocate" + "That's what I have for now" */}
      <div className="mt-5 pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => {
            setNoteDraft(advocateNote);
            setNoteModalOpen(true);
          }}
          className="inline-flex items-center gap-2 text-xs sm:text-sm text-[#D8E4F3] hover:text-[#FFE394] cursor-pointer transition-colors"
        >
          <Pencil className="w-3.5 h-3.5 text-[#DFBE77]" />
          <span className="underline underline-offset-4 decoration-[#A8BCD6]/70">
            {advocateNote ? "Edit note for your advocate ✓" : "Add a note for your advocate"}
          </span>
        </button>

        <button
          type="button"
          data-testid="vault-guided-done-btn"
          onClick={handleDoneForNow}
          className="wp-vg-brass-btn h-9.5 px-5 text-xs sm:text-sm cursor-pointer"
        >
          <span>That&apos;s what I have for now</span>
        </button>
      </div>

      {/* ── DIALOG 1: "I need a copy" School Records Helper ── */}
      <Dialog open={needCopyOpen} onOpenChange={setNeedCopyOpen}>
        <DialogContent className="bg-[#06152B] border border-[#C5A059]/60 text-[#FFF4D4] max-w-md">
          <DialogHeader>
            <DialogTitle className="wp-vg-serif text-lg text-[#FFF4D4]">
              Need {studentFirstName}&apos;s IEP from school?
            </DialogTitle>
            <DialogDescription className="text-xs text-[#C6B697]">
              Schools must provide educational records upon parent request. Copy this quick message to send to {studentFirstName}&apos;s case manager.
            </DialogDescription>
          </DialogHeader>

          <textarea
            readOnly
            rows={7}
            value={ferpaRequestTemplate}
            className="w-full rounded-lg bg-[#030D1C] border border-[#3A2C18] p-3 text-xs text-[#E7EEF9] leading-relaxed focus:outline-none"
          />

          <DialogFooter className="flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(ferpaRequestTemplate);
                toast.success("Copied request message to clipboard.");
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#C5A059]/60 text-xs text-[#FFE394] hover:bg-white/10 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              Copy Message
            </button>
            <button
              type="button"
              onClick={() => {
                setRequestedCopy(true);
                try {
                  localStorage.setItem(requestedCopyKey, "true");
                } catch {
                  // ignore
                }
                setNeedCopyOpen(false);
                toast.success("Noted! Your advocate sees that you're waiting on school records.");
              }}
              className="wp-vg-brass-btn h-8 px-4 text-xs cursor-pointer"
            >
              Mark Copy Requested
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── DIALOG 2: Note for Your Advocate ── */}
      <Dialog open={noteModalOpen} onOpenChange={setNoteModalOpen}>
        <DialogContent className="bg-[#06152B] border border-[#C5A059]/60 text-[#FFF4D4] max-w-md">
          <DialogHeader>
            <DialogTitle className="wp-vg-serif text-lg text-[#FFF4D4]">
              Note for Your Advocate
            </DialogTitle>
            <DialogDescription className="text-xs text-[#C6B697]">
              Share any context about missing documents or what {studentFirstName} needs most right now.
            </DialogDescription>
          </DialogHeader>

          <textarea
            value={noteDraft}
            onChange={(e) => setNoteDraft(e.target.value)}
            rows={5}
            placeholder="Example: School promised the updated speech report by Friday, and our last IEP meeting got cut short..."
            className="w-full rounded-lg bg-[#030D1C] border border-[#C5A059]/45 p-3 text-xs text-white placeholder:text-slate-400 focus:outline-none"
          />

          <DialogFooter className="gap-2">
            <button
              type="button"
              onClick={() => setNoteModalOpen(false)}
              className="px-3 py-1.5 rounded-lg border border-white/15 text-xs text-slate-300 hover:bg-white/10 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSaveAdvocateNote}
              className="wp-vg-brass-btn h-8 px-4 text-xs cursor-pointer"
            >
              Save Note
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── DIALOG 3: "Something I want you to see" Upload vs Camera Choice ── */}
      <Dialog open={showMeChoiceOpen} onOpenChange={setShowMeChoiceOpen}>
        <DialogContent className="bg-[#06152B] border border-[#C5A059]/60 text-[#FFF4D4] max-w-sm">
          <DialogHeader>
            <DialogTitle className="wp-vg-serif text-lg text-[#FFF4D4]">
              Something you want your advocate to see
            </DialogTitle>
            <DialogDescription className="text-xs text-[#C6B697]">
              Upload a PDF document or scan paper schoolwork / notices with your camera.
            </DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-2 gap-3 py-2">
            <button
              type="button"
              onClick={() => {
                setShowMeChoiceOpen(false);
                onRequestUpload({
                  isCurrentIep: false,
                  targetFolder: "data-work-samples",
                  documentType: "Family Highlighted Record",
                });
              }}
              className="p-3.5 rounded-xl bg-[#041022] border border-[#C5A059]/45 hover:border-[#FFE394] flex flex-col items-center gap-2 text-center cursor-pointer transition-colors"
            >
              <Upload className="w-6 h-6 text-[#DFBE77]" />
              <span className="text-xs font-semibold text-[#FFF4D4]">Upload PDF</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowMeChoiceOpen(false);
                onOpenCameraScanner();
              }}
              className="p-3.5 rounded-xl bg-[#041022] border border-[#C5A059]/45 hover:border-[#FFE394] flex flex-col items-center gap-2 text-center cursor-pointer transition-colors"
            >
              <Camera className="w-6 h-6 text-[#DFBE77]" />
              <span className="text-xs font-semibold text-[#FFF4D4]">Scan with Camera</span>
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
