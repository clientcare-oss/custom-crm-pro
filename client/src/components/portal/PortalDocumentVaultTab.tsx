import React, { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { 
  Folder, 
  FileText, 
  FileSpreadsheet, 
  Mail, 
  Lock, 
  ShieldCheck, 
  Search, 
  ChevronRight, 
  Clock, 
  Download, 
  Eye, 
  CheckCircle2, 
  Circle,
  Sparkles, 
  FileCode, 
  FileCheck,
  MoreVertical,
  UploadCloud, 
  RefreshCw,
  Camera,
  HardDrive,
  TrendingUp,
  ScrollText,
  ChevronDown,
  X,
  ArrowRight
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { toast } from "sonner";
import PageIdBadge from "@/components/PageIdBadge";
import { CameraScannerModal } from "@/components/portal/CameraScannerModal";
import { trpc } from "@/lib/trpc";
import { PreEnrollmentAcknowledgmentModal } from "@/components/portal/vault/PreEnrollmentAcknowledgmentModal";
import { StatusAwareUploadModal, type VaultUploadPreset } from "@/components/portal/vault/StatusAwareUploadModal";
import { ViewAcknowledgmentModal } from "@/components/portal/vault/ViewAcknowledgmentModal";
import { AiDocumentAnalysisModal } from "@/components/portal/vault/AiDocumentAnalysisModal";
import { VaultIepBinderVisual } from "@/components/portal/vault/VaultIepBinderVisual";
import { VaultSafeDepositCabinet } from "@/components/portal/vault/VaultSafeDepositCabinet";
import { VaultGuidedGatherSection } from "@/components/portal/vault/VaultGuidedGatherSection";
import { ScopedErrorBoundary } from "@/components/ScopedErrorBoundary";
import { VaultLockGate } from "@/components/portal/vault/VaultLockGate";
import { AdmiraltyVaultDoor, type VaultDoorMode } from "@/components/portal/vault/AdmiraltyVaultDoor";
import {
  isDocumentVaultSessionUnlocked,
  setDocumentVaultSessionUnlocked,
} from "@/components/portal/vault/vaultLockConfig";
import { gentleScrollToPageTop } from "@/components/portal/vault/vaultScrollUtils";
import {
  VAULT_EXIT_POST_LOCK_HOLD_MS,
  type VaultExitController,
} from "@/components/portal/vault/vaultExitTransition";
import { broadcastPageId, PORTAL_TAB_IDS } from "@/lib/pageIdRegistry";
import "@/styles/documentVault.css";

interface PortalDocumentVaultTabProps {
  effectiveStudent?: any;
  displayName?: string;
  onNavigateTab?: (tabId: string) => void;
  isLight?: boolean;
  vaultExitControllerRef?: React.MutableRefObject<VaultExitController | null>;
}

export interface VaultWorkspace {
  id: string;
  name: string;
  fileCount: number;
  description: string;
  iconSrc: string;
  accentBorder: string;
  accentGlow: string;
  accentText: string;
  extraInfo?: string;
}

export interface VaultDocument {
  id: string;
  title: string;
  workspaceId: string;
  workspaceName: string;
  fileType: "pdf" | "doc" | "eml" | "xlsx" | "audio";
  fileSize: string;
  updatedAt: string;
  relativeDate: string;
  isPinned?: boolean;
  uploadedBy: "Waypoint" | "Parent";
  summary?: string;
  uploadOrigin?: "Pre-Enrollment" | "Client" | "Advocate";
  isReviewed?: number;
  documentType?: string;
  documentDate?: string;
  fileUrl?: string;
  pageCount?: number | null;
  scanSessionId?: string | null;
  ocrStatus?: string | null;
  ocrPagesCompleted?: number | null;
  ocrPagesTotal?: number | null;
  ocrErrorMessage?: string | null;
  searchablePdfReady?: boolean;
}

const INITIAL_WORKSPACES: VaultWorkspace[] = [
  {
    id: "ieps-504s",
    name: "IEPs & 504 Plans",
    fileCount: 12,
    description: "Current & historical IEPs, 504 plans, and amendments",
    iconSrc: "/assets/vault/folder_ieps_3d.png",
    accentBorder: "border-amber-400/50 hover:border-amber-300",
    accentGlow: "hover:shadow-[0_0_24px_rgba(245,181,68,0.35)]",
    accentText: "text-amber-400",
    extraInfo: "Current IEP updated\nSep 10, 2026"
  },
  {
    id: "evaluations",
    name: "Evaluations",
    fileCount: 10,
    description: "Psycho-ed evals, speech-language, OT, and PT assessments",
    iconSrc: "/assets/vault/folder_evals_3d.png",
    accentBorder: "border-sky-500/50 hover:border-sky-400",
    accentGlow: "hover:shadow-[0_0_24px_rgba(56,189,248,0.35)]",
    accentText: "text-sky-400"
  },
  {
    id: "school-records",
    name: "School Records",
    fileCount: 9,
    description: "Report cards, standardized test results, and attendance records",
    iconSrc: "/assets/vault/folder_school_3d.png",
    accentBorder: "border-teal-400/50 hover:border-teal-300",
    accentGlow: "hover:shadow-[0_0_24px_rgba(45,212,191,0.35)]",
    accentText: "text-teal-400"
  },
  {
    id: "communication",
    name: "Meeting Documents",
    fileCount: 7,
    description: "Meeting agendas, Prior Written Notices (PWN), invites, and school emails",
    iconSrc: "/assets/vault/folder_comm_3d.png",
    accentBorder: "border-purple-400/50 hover:border-purple-300",
    accentGlow: "hover:shadow-[0_0_24px_rgba(192,132,252,0.35)]",
    accentText: "text-purple-400"
  },
  {
    id: "medical-therapy",
    name: "Medical & Therapy",
    fileCount: 6,
    description: "Physician letters, clinical diagnosis notes, and private therapy reports",
    iconSrc: "/assets/vault/folder_medical_3d.png",
    accentBorder: "border-rose-400/50 hover:border-rose-300",
    accentGlow: "hover:shadow-[0_0_24px_rgba(251,113,133,0.35)]",
    accentText: "text-rose-400"
  },
  {
    id: "behavior-fba",
    name: "Behavior / FBA / BIP",
    fileCount: 5,
    description: "Functional behavioral assessments and behavior intervention plans",
    iconSrc: "/assets/vault/folder_behavior_3d.png",
    accentBorder: "border-amber-500/50 hover:border-orange-400",
    accentGlow: "hover:shadow-[0_0_24px_rgba(251,146,60,0.35)]",
    accentText: "text-orange-400"
  },
  {
    id: "progress-reports",
    name: "Progress Reports",
    fileCount: 6,
    description: "Quarterly IEP goal tracking and special education progress marks",
    iconSrc: "/assets/vault/folder_progress_3d.png",
    accentBorder: "border-indigo-400/50 hover:border-indigo-300",
    accentGlow: "hover:shadow-[0_0_24px_rgba(129,140,248,0.35)]",
    accentText: "text-indigo-400"
  },
  {
    id: "data-work-samples",
    name: "Data & Work Samples",
    fileCount: 4,
    description: "Classroom work samples, data sheets, assessments, and benchmark logs",
    iconSrc: "/assets/vault/folder_all_3d.png",
    accentBorder: "border-cyan-400/50 hover:border-cyan-300",
    accentGlow: "hover:shadow-[0_0_24px_rgba(34,211,238,0.35)]",
    accentText: "text-cyan-400"
  },
];

function mergeDefaultWorkspaces(saved: unknown): VaultWorkspace[] {
  if (!Array.isArray(saved) || saved.length === 0) return INITIAL_WORKSPACES;
  const parsed = saved as VaultWorkspace[];
  const existingIds = new Set(parsed.map((ws) => ws.id));
  const missingDefaults = INITIAL_WORKSPACES.filter((ws) => !existingIds.has(ws.id));
  return missingDefaults.length > 0 ? [...parsed, ...missingDefaults] : parsed;
}

const INITIAL_DOCUMENTS: VaultDocument[] = [
  {
    id: "doc-1",
    title: "IEP Document",
    workspaceId: "ieps-504s",
    workspaceName: "IEPs & 504s",
    fileType: "pdf",
    fileSize: "4.1 MB",
    updatedAt: "Sep 10, 2026",
    relativeDate: "Sep 10, 2026",
    isPinned: true,
    uploadedBy: "Waypoint",
    documentType: "Current IEP",
    summary: "Current legally binding IEP with specialized reading accommodations and behavioral milestones."
  },
  {
    id: "doc-2",
    title: "Psychoeducational Evaluation",
    workspaceId: "evaluations",
    workspaceName: "Evaluations",
    fileType: "doc",
    fileSize: "2.8 MB",
    updatedAt: "Aug 22, 2026",
    relativeDate: "Aug 22, 2026",
    isPinned: true,
    uploadedBy: "Waypoint",
    summary: "Multi-disciplinary cognitive and academic achievement diagnostic report."
  },
  {
    id: "doc-3",
    title: "Progress Report",
    workspaceId: "progress-reports",
    workspaceName: "Progress Reports",
    fileType: "xlsx",
    fileSize: "1.1 MB",
    updatedAt: "Aug 15, 2026",
    relativeDate: "Aug 15, 2026",
    isPinned: false,
    uploadedBy: "Waypoint",
    summary: "Quarterly milestone tracking across math calculation and reading fluency benchmarks."
  },
  {
    id: "doc-4",
    title: "Behavior Plan (BIP)",
    workspaceId: "behavior-fba",
    workspaceName: "Behavior / FBA / BIP",
    fileType: "pdf",
    fileSize: "3.3 MB",
    updatedAt: "Aug 2, 2026",
    relativeDate: "Aug 2, 2026",
    isPinned: false,
    uploadedBy: "Waypoint",
    summary: "Targeted sensory-break protocols and positive reinforcement strategies."
  },
  {
    id: "doc-5",
    title: "Teacher Communication",
    workspaceId: "communication",
    workspaceName: "Communication",
    fileType: "eml",
    fileSize: "652 KB",
    updatedAt: "Jul 28, 2026",
    relativeDate: "Jul 28, 2026",
    isPinned: false,
    uploadedBy: "Parent",
    summary: "Discussion thread regarding weekly classroom accommodations and sensory check-ins."
  }
];

export default function PortalDocumentVaultTab({
  effectiveStudent,
  displayName = "Client",
  onNavigateTab,
  isLight = false,
  vaultExitControllerRef,
}: PortalDocumentVaultTabProps) {
  const studentFullName = effectiveStudent 
    ? `${effectiveStudent.firstName || ""} ${effectiveStudent.lastName || ""}`.trim() 
    : "Student";
  const studentFirstName = effectiveStudent?.firstName || (studentFullName.split(" ")[0] || "Student");
  const studentId = effectiveStudent?.id || 0;
  const storageKeyWorkspaces = `waypoint_vault_workspaces_${studentId}`;
  const storageKeyDocs = `waypoint_vault_documents_${studentId}`;

  // Workspaces state
  const [workspaces, setWorkspaces] = useState<VaultWorkspace[]>(() => {
    try {
      const saved = localStorage.getItem(storageKeyWorkspaces);
      return saved ? mergeDefaultWorkspaces(JSON.parse(saved)) : INITIAL_WORKSPACES;
    } catch {
      return INITIAL_WORKSPACES;
    }
  });

  // Documents state
  const [documents, setDocuments] = useState<VaultDocument[]>(() => {
    try {
      const saved = localStorage.getItem(storageKeyDocs);
      return saved ? JSON.parse(saved) : INITIAL_DOCUMENTS;
    } catch {
      return INITIAL_DOCUMENTS;
    }
  });

  // Modals & Popovers
  const [selectedDocForPreview, setSelectedDocForPreview] = useState<VaultDocument | null>(null);
  const [activeWorkspaceModal, setActiveWorkspaceModal] = useState<VaultWorkspace | null>(null);
  const [showAllFoldersModal, setShowAllFoldersModal] = useState(false);
  const [showAllDocsModal, setShowAllDocsModal] = useState(false);
  const [activeDropdownDocId, setActiveDropdownDocId] = useState<string | null>(null);
  const [isDragOverUpload, setIsDragOverUpload] = useState(false);
  const [showAllDrawersInline, setShowAllDrawersInline] = useState(false);

  // Re-load student-scoped workspaces & docs cleanly whenever the active student switches
  useEffect(() => {
    try {
      const savedWs = localStorage.getItem(storageKeyWorkspaces);
      setWorkspaces(savedWs ? mergeDefaultWorkspaces(JSON.parse(savedWs)) : INITIAL_WORKSPACES);
    } catch {
      setWorkspaces(INITIAL_WORKSPACES);
    }
    try {
      const savedDocs = localStorage.getItem(storageKeyDocs);
      setDocuments(savedDocs ? JSON.parse(savedDocs) : INITIAL_DOCUMENTS);
    } catch {
      setDocuments(INITIAL_DOCUMENTS);
    }
  }, [storageKeyWorkspaces, storageKeyDocs]);

  // Status-Aware Document Vault Architecture
  const { data: vaultStatus, refetch: refetchVaultStatus } = trpc.clientFiles.getVaultStatus.useQuery(
    { studentId },
    { retry: false }
  );

  const { data: serverVaultFiles, refetch: refetchVaultFiles } = trpc.clientFiles.listVault.useQuery(
    { studentId },
    {
      retry: false,
      refetchInterval: (query) => {
        const list = (query.state.data || []) as any[];
        const anyRunning = list.some(
          (f) => f.ocrStatus === "queued" || f.ocrStatus === "running"
        );
        return anyRunning ? 3500 : false;
      },
    }
  );

  const retryOcrMutation = trpc.clientFiles.retryScanOcr.useMutation({
    onSuccess: () => {
      toast.success("Retrying text recognition...");
      refetchVaultFiles();
    },
    onError: (err) => {
      toast.error(err.message || "Could not retry text recognition.");
    },
  });

  const [showPreEnrollmentAckModal, setShowPreEnrollmentAckModal] = useState(false);
  const [showStatusAwareUploadModal, setShowStatusAwareUploadModal] = useState(false);
  const [showViewAckModal, setShowViewAckModal] = useState(false);
  const [analysisModalFileId, setAnalysisModalFileId] = useState<number | null>(null);
  const [analysisModalFileName, setAnalysisModalFileName] = useState<string>("");
  const [localAckAccepted, setLocalAckAccepted] = useState(false);
  const [showCameraScannerModal, setShowCameraScannerModal] = useState(false);
  const [uploadPreset, setUploadPreset] = useState<VaultUploadPreset | null>(null);

  const isRelationshipActive = vaultStatus?.isRelationshipActive ?? false;
  const isAckAccepted = isRelationshipActive || localAckAccepted || (vaultStatus?.preEnrollmentAcknowledgmentAccepted ?? false);

  const handleInitiateUpload = useCallback(() => {
    setUploadPreset(null);
    if (!isRelationshipActive && !isAckAccepted) {
      setShowPreEnrollmentAckModal(true);
    } else {
      setShowStatusAwareUploadModal(true);
    }
  }, [isRelationshipActive, isAckAccepted]);

  const handleInitiateGuidedUpload = useCallback(
    (preset: VaultUploadPreset) => {
      setUploadPreset(preset);
      if (!isRelationshipActive && !isAckAccepted) {
        setShowPreEnrollmentAckModal(true);
      } else {
        setShowStatusAwareUploadModal(true);
      }
    },
    [isRelationshipActive, isAckAccepted]
  );

  // Synchronize server-side uploaded files (and live OCR status updates) into vault documents state
  useEffect(() => {
    if (serverVaultFiles && serverVaultFiles.length > 0) {
      setDocuments((prevDocs) => {
        const mappedById = new Map<string, VaultDocument>();
        for (const sf of serverVaultFiles as any[]) {
          mappedById.set(String(sf.id), {
            id: String(sf.id),
            title: sf.fileName,
            workspaceId: sf.category || "ieps-504s",
            workspaceName: sf.categoryName || "IEPs & 504s",
            fileType:
              sf.fileName.endsWith(".xlsx") || sf.fileName.endsWith(".csv")
                ? "xlsx"
                : sf.fileName.endsWith(".docx") || sf.fileName.endsWith(".doc")
                ? "doc"
                : sf.fileName.endsWith(".eml")
                ? "eml"
                : "pdf",
            fileSize: sf.fileSize
              ? sf.fileSize >= 1024 * 1024
                ? `${(sf.fileSize / 1024 / 1024).toFixed(1)} MB`
                : `${Math.max(1, Math.round(sf.fileSize / 1024))} KB`
              : "1.8 MB",
            updatedAt: new Date(sf.uploadedAt).toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
              year: "numeric",
            }),
            relativeDate: "Recently",
            isPinned: false,
            uploadedBy: sf.uploadOrigin === "Advocate" ? "Waypoint" : "Parent",
            summary: sf.summary || "Permanent educational record safely archived in Document Vault.",
            uploadOrigin: sf.uploadOrigin as any,
            isReviewed: sf.isReviewed,
            documentType: sf.documentType,
            documentDate: sf.documentDate || undefined,
            fileUrl: sf.fileUrl,
            pageCount: sf.pageCount ?? null,
            scanSessionId: sf.scanSessionId ?? null,
            ocrStatus: sf.ocrStatus ?? null,
            ocrPagesCompleted: sf.ocrPagesCompleted ?? null,
            ocrPagesTotal: sf.ocrPagesTotal ?? null,
            ocrErrorMessage: sf.ocrErrorMessage ?? null,
            searchablePdfReady: Boolean(sf.searchablePdfReady),
          });
        }

        const updatedExisting = prevDocs.map((d) => mappedById.get(d.id) ?? d);
        const existingIds = new Set(updatedExisting.map((d) => d.id));
        const brandNew: VaultDocument[] = [];
        mappedById.forEach((doc, id) => {
          if (!existingIds.has(id)) brandNew.push(doc);
        });
        return brandNew.length > 0 ? [...brandNew, ...updatedExisting] : updatedExisting;
      });
    }
  }, [serverVaultFiles]);

  // Handle URL trigger from lead form: ?action=upload
  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("action") === "upload") {
        if (!isRelationshipActive && !isAckAccepted) {
          setShowPreEnrollmentAckModal(true);
        } else {
          setShowStatusAwareUploadModal(true);
        }
      }
    }
  }, [isRelationshipActive, isAckAccepted]);

  // Synchronize external uploads (e.g. from ClientPortalHeader)
  useEffect(() => {
    const handleVaultUpdated = () => {
      try {
        const saved = localStorage.getItem(storageKeyDocs);
        if (saved) setDocuments(JSON.parse(saved));
        refetchVaultFiles();
        refetchVaultStatus();
      } catch (e) {
        console.error("Failed to sync vault:", e);
      }
    };
    const handleOpenUpload = () => {
      handleInitiateUpload();
    };

    window.addEventListener("waypoint:vault-updated", handleVaultUpdated);
    window.addEventListener("waypoint:open-upload-modal", handleOpenUpload);
    return () => {
      window.removeEventListener("waypoint:vault-updated", handleVaultUpdated);
      window.removeEventListener("waypoint:open-upload-modal", handleOpenUpload);
    };
  }, [storageKeyDocs, handleInitiateUpload, refetchVaultFiles, refetchVaultStatus]);

  // Close dropdown menu on outside click
  useEffect(() => {
    function handleClickOutside() {
      setActiveDropdownDocId(null);
    }
    if (activeDropdownDocId) {
      document.addEventListener("click", handleClickOutside);
    }
    return () => {
      document.removeEventListener("click", handleClickOutside);
    };
  }, [activeDropdownDocId]);

  // Find the authoritative current IEP
  const currentIepDoc = useMemo(() => {
    return documents.find(
      (d) => d.documentType === "Current IEP" || (d.workspaceId === "ieps-504s" && !d.title.toLowerCase().includes("504"))
    ) || documents[0];
  }, [documents]);

  const currentIepDate = useMemo(() => {
    if (currentIepDoc?.documentDate) return currentIepDoc.documentDate;
    if (vaultStatus?.documentsSummary?.currentIepDate) return vaultStatus.documentsSummary.currentIepDate;
    return "September 10, 2026";
  }, [currentIepDoc, vaultStatus]);

  // File health checks (reconcile server vaultStatus with loaded student documents so badges stay consistent)
  const documentsSummary = useMemo(() => {
    const localHasIep = documents.some(
      (d) => (d.workspaceId === "ieps-504s" || d.documentType === "Current IEP") && !d.title.toLowerCase().includes("504")
    );
    const localHas504 = documents.some(
      (d) => d.title.toLowerCase().includes("504") || d.documentType === "504 Plan"
    );
    const localHasEval = documents.some(
      (d) => d.workspaceId === "evaluations" || d.documentType?.includes("Evaluation") || d.title.toLowerCase().includes("evaluation")
    );
    const localHasProgress = documents.some(
      (d) => d.workspaceId === "progress-reports" || d.documentType?.includes("Progress") || d.title.toLowerCase().includes("progress")
    );
    const localHasPwn = documents.some(
      (d) => d.workspaceId === "pwn" || d.documentType?.includes("PWN") || d.title.toLowerCase().includes("prior written") || d.title.toLowerCase().includes("pwn")
    );
    const srv = vaultStatus?.documentsSummary;
    return {
      hasCurrentIep: Boolean(srv?.hasCurrentIep || localHasIep),
      currentIepDate: srv?.currentIepDate || currentIepDate,
      hasCurrent504: Boolean(srv?.hasCurrent504 || localHas504),
      hasEvaluation: Boolean(srv?.hasEvaluation || localHasEval),
      hasProgressReport: Boolean(srv?.hasProgressReport || localHasProgress),
      hasPwn: Boolean(srv?.hasPwn || localHasPwn),
    };
  }, [vaultStatus, documents, currentIepDate]);

  // Dynamic counts for folders
  const dynamicWorkspaces = useMemo(() => {
    return workspaces.map((ws) => {
      const count = documents.filter((d) => d.workspaceId === ws.id).length;
      return {
        ...ws,
        fileCount: count > 0 ? count : ws.fileCount,
      };
    });
  }, [workspaces, documents]);

  // Render Luxury File Badges
  const renderFileTypeBadge = (type: VaultDocument["fileType"]) => {
    switch (type) {
      case "pdf":
        return (
          <div className="w-8 h-8 rounded-lg bg-[#E02424] text-white flex flex-col items-center justify-center shrink-0 shadow-md">
            <span className="text-[9px] font-black uppercase tracking-wider leading-none">PDF</span>
          </div>
        );
      case "doc":
        return (
          <div className="w-8 h-8 rounded-lg bg-[#1A73E8] text-white flex flex-col items-center justify-center shrink-0 shadow-md">
            <FileCode className="w-4 h-4 text-white" />
          </div>
        );
      case "xlsx":
        return (
          <div className="w-8 h-8 rounded-lg bg-[#0F9D58] text-white flex flex-col items-center justify-center shrink-0 shadow-md">
            <FileSpreadsheet className="w-4 h-4 text-white" />
          </div>
        );
      case "eml":
        return (
          <div className="w-8 h-8 rounded-lg bg-[#8B5CF6] text-white flex flex-col items-center justify-center shrink-0 shadow-md">
            <Mail className="w-4 h-4 text-white" />
          </div>
        );
      default:
        return (
          <div className="w-8 h-8 rounded-lg bg-[#E02424] text-white flex flex-col items-center justify-center shrink-0 shadow-md">
            <FileText className="w-4 h-4 text-white" />
          </div>
        );
    }
  };

  const studentPossessive = studentFullName.endsWith("s")
    ? `${studentFullName}’`
    : `${studentFullName}’s`;
  const studentCaseIdLabel =
    effectiveStudent?.caseId ||
    (effectiveStudent?.id ? `WP-2026-${String(effectiveStudent.id).padStart(4, "0").slice(-4)}` : "WP-2026-0001");
  const is504Student = String(effectiveStudent?.planType || "").toLowerCase().includes("504");
  // Vault session lock state (locked by default with PG-023-VAULT-LCK; default code: 1148)
  const [isVaultUnlocked, setIsVaultUnlocked] = useState<boolean>(() =>
    isDocumentVaultSessionUnlocked()
  );
  // Single permanent vault door mode — NEVER swaps images or remounts between locked & unlocked!
  const [vaultDoorMode, setVaultDoorMode] = useState<VaultDoorMode>(() =>
    isDocumentVaultSessionUnlocked() ? "open" : "locked"
  );
  const [vaultErrorPulseId, setVaultErrorPulseId] = useState(0);
  const [conduitRefreshTick, setConduitRefreshTick] = useState(0);
  // Triggers buoyant upward float-up release of items below right after live unlock light flicker completes
  const [justUnlocked, setJustUnlocked] = useState(false);
  // True while gently scrolling back to the top of the page before starting the vault seal animation
  const [isSealingPending, setIsSealingPending] = useState(false);

  const stageRef = useRef<HTMLDivElement>(null);
  const socketRef = useRef<HTMLSpanElement>(null);
  const unlockRevealTimersRef = useRef<number[]>([]);
  const cancelSealScrollRef = useRef<(() => void) | null>(null);
  const isSealingPendingRef = useRef(false);
  const isVaultUnlockedRef = useRef(isVaultUnlocked);
  const vaultDoorModeRef = useRef<VaultDoorMode>(vaultDoorMode);
  const pendingExitOnLockedRef = useRef<(() => void) | null>(null);

  isVaultUnlockedRef.current = isVaultUnlocked;
  vaultDoorModeRef.current = vaultDoorMode;

  useEffect(() => {
    return () => {
      cancelSealScrollRef.current?.();
      cancelSealScrollRef.current = null;
      pendingExitOnLockedRef.current = null;
      unlockRevealTimersRef.current.forEach((t) => window.clearTimeout(t));
      unlockRevealTimersRef.current = [];
    };
  }, []);

  const handleVaultErrorPulse = useCallback(() => {
    setVaultErrorPulseId((prev) => prev + 1);
  }, []);

  const handleVaultFrameLoad = useCallback(() => {
    setConduitRefreshTick((prev) => prev + 1);
  }, []);

  const handleUnlockVault = useCallback(() => {
    cancelSealScrollRef.current?.();
    cancelSealScrollRef.current = null;
    isSealingPendingRef.current = false;
    pendingExitOnLockedRef.current = null;
    setIsSealingPending(false);
    unlockRevealTimersRef.current.forEach((t) => window.clearTimeout(t));
    unlockRevealTimersRef.current = [];
    setDocumentVaultSessionUnlocked(true);
    setVaultDoorMode("open");
    setJustUnlocked(true);
    setIsVaultUnlocked(true);
    broadcastPageId(
      PORTAL_TAB_IDS["smart-docs"] || {
        id: "PG-023-VAULT",
        name: "Document Vault",
        category: "Portal",
      }
    );
    // Announce unlocked right as records float upward into place
    const tToast = window.setTimeout(() => {
      toast.success("Document Vault unlocked");
    }, 180);
    // Settle cleanly back to static DOM once all staggered float-up animations complete
    const tSettle = window.setTimeout(() => {
      setJustUnlocked(false);
    }, 2600);
    unlockRevealTimersRef.current.push(tToast, tSettle);
  }, []);

  const beginSealVaultAnimation = useCallback(() => {
    isSealingPendingRef.current = false;
    setIsSealingPending(false);
    unlockRevealTimersRef.current.forEach((t) => window.clearTimeout(t));
    unlockRevealTimersRef.current = [];
    setJustUnlocked(false);
    setDocumentVaultSessionUnlocked(false);
    setIsVaultUnlocked(false);
    // Mechanical close & engage sequence: swing 3D door shut (58->0 deg) -> spin wheel right & extend all 8 steel bolts -> locked!
    setVaultDoorMode("closing");
    broadcastPageId(
      PORTAL_TAB_IDS["vault-locked"] || {
        id: "PG-023-VAULT-LCK",
        name: "Document Vault — Lock Screen",
        category: "Portal",
      }
    );
    const tEngage = window.setTimeout(() => {
      setVaultDoorMode("engage");
    }, 1580);
    const tLocked = window.setTimeout(() => {
      setVaultDoorMode("locked");
      toast.info("Document Vault locked");
      const onExitLocked = pendingExitOnLockedRef.current;
      if (onExitLocked) {
        pendingExitOnLockedRef.current = null;
        const tExit = window.setTimeout(() => {
          onExitLocked();
        }, VAULT_EXIT_POST_LOCK_HOLD_MS);
        unlockRevealTimersRef.current.push(tExit);
      }
    }, 3830);
    unlockRevealTimersRef.current.push(tEngage, tLocked);
  }, []);

  const handleLockVault = useCallback(() => {
    if (isSealingPendingRef.current) return;
    cancelSealScrollRef.current?.();
    cancelSealScrollRef.current = null;

    isSealingPendingRef.current = true;
    setIsSealingPending(true);

    // If the user has not scrolled all the way to the top of the page, gently glide up first, then run the seal animation
    const { didScroll, cancel } = gentleScrollToPageTop(stageRef.current, () => {
      cancelSealScrollRef.current = null;
      beginSealVaultAnimation();
    });
    if (didScroll) {
      cancelSealScrollRef.current = cancel;
    }
  }, [beginSealVaultAnimation]);

  // Register imperative exit controller so ClientPortal can scroll-to-top + lock vault before fading to another sidebar tab
  useEffect(() => {
    if (!vaultExitControllerRef) return;

    const canLockBeforeExit = (): boolean => {
      if (isVaultUnlockedRef.current || isSealingPendingRef.current) return true;
      const mode = vaultDoorModeRef.current;
      return (
        mode === "open" ||
        mode === "swing" ||
        mode === "flicker" ||
        mode === "closing" ||
        mode === "engage"
      );
    };

    vaultExitControllerRef.current = {
      canLockBeforeExit,
      triggerLockForExit: (onLocked: () => void) => {
        if (!canLockBeforeExit()) return false;
        pendingExitOnLockedRef.current = onLocked;
        const mode = vaultDoorModeRef.current;
        // If already scrolling to seal or actively closing/engaging, let the running lock sequence invoke onLocked cleanly
        if (isSealingPendingRef.current || mode === "closing" || mode === "engage") {
          return true;
        }
        handleLockVault();
        return true;
      },
      cancelExitCallback: () => {
        pendingExitOnLockedRef.current = null;
      },
    };

    return () => {
      vaultExitControllerRef.current = null;
    };
  }, [handleLockVault, vaultExitControllerRef]);

  const hasAuthoritativePlan = Boolean(
    documentsSummary.hasCurrentIep || documentsSummary.hasCurrent504 || currentIepDoc
  );

  const isDoorOpening = vaultDoorMode === "swing" || vaultDoorMode === "flicker";

  return (
    <div
      data-testid="portal-document-vault-page"
      data-page-id={isVaultUnlocked ? "PG-023-VAULT" : "PG-023-VAULT-LCK"}
      data-unlock-entrance={!isVaultUnlocked ? vaultDoorMode : justUnlocked ? "animating" : "settled"}
      className={`relative w-full bg-transparent text-white font-sans selection:bg-amber-400 selection:text-slate-950 overflow-x-clip ${
        isVaultUnlocked ? "min-h-full pb-16" : "min-h-[calc(100vh-76px)] flex flex-col justify-between select-none"
      }`}
    >
      {/* Hidden Page ID registration hook for unlocked state */}
      {isVaultUnlocked && (
        <div className="sr-only">
          <PageIdBadge id="PG-023-VAULT" name="Document Vault" />
        </div>
      )}

      {/* ── ZONE 1: SINGLE PERMANENT ADMIRALTY VAULT DOOR + LEFT TITLE/KEYPAD + MAIN CONSOLE ── */}
      <div
        ref={stageRef}
        className={`relative w-full max-w-[1360px] mx-auto px-4 sm:px-7 lg:px-10 pt-2 sm:pt-3 ${
          isVaultUnlocked ? "" : "pb-4 flex-1"
        }`}
      >
        {/* THE ONE PERMANENT VAULT DOOR — Exact same size, position & DOM instance across locked, 3D opening, light flicker & open!
            NOTE: intentionally no z-index on this wrapper so internal z-[26] 9oc brass band paints cleanly ABOVE keypad conduit z-[15]! */}
        <div
          aria-hidden="true"
          data-testid="vault-open-door-hero"
          className="pointer-events-none select-none relative mt-5 mx-auto w-[230px] sm:mt-0 sm:mx-0 sm:absolute sm:right-6 lg:right-12 sm:top-2 lg:top-1 sm:w-[296px] lg:w-[372px] overflow-visible"
        >
          <AdmiraltyVaultDoor
            mode={vaultDoorMode}
            errorPulseId={vaultErrorPulseId}
            socketRef={socketRef}
            onFrameLoad={handleVaultFrameLoad}
          />
        </div>

        {/* TOP-LEFT HERO: Permanent Engraved Gold "Document Vault" Heading + Permanent Horizontal Keypad Console
            (0.0px shift across locked <-> unlocking <-> open <-> sealing! Intentionally NOT `position: relative` so
            the horizontal brushed-steel conduit SVG aligns 0.0px to stageRef!) */}
        <header
          className={`pt-0 sm:pt-0.5 lg:pt-1 sm:-ml-2 lg:-ml-4 flex flex-col justify-start items-center sm:items-start text-center sm:text-left max-w-full sm:max-w-[58%] ${
            isVaultUnlocked ? "pb-3 sm:pb-0" : "pb-2"
          }`}
        >
          <div className="relative z-[22] inline-flex flex-col items-stretch">
            <h1
              data-testid={isVaultUnlocked ? "vault-page-heading" : "vault-lock-heading"}
              className="adm-vault-engraved-title text-[38px] sm:text-[48px] lg:text-[56px] whitespace-nowrap"
            >
              Document Vault
            </h1>
            <span aria-hidden="true" className="adm-vault-engraved-rule" />
          </div>

          <VaultLockGate
            studentFirstName={studentFirstName}
            studentPossessive={studentPossessive}
            isUnlocked={isVaultUnlocked}
            externalMode={vaultDoorMode}
            stageRef={stageRef}
            socketRef={socketRef}
            conduitRefreshTick={conduitRefreshTick}
            onModeChange={setVaultDoorMode}
            onErrorPulse={handleVaultErrorPulse}
            onUnlockComplete={handleUnlockVault}
            onLockVault={handleLockVault}
            isSealingPending={isSealingPending}
          />
        </header>

        {/* ── MAIN VAULT CONSOLE PANEL (z-[30]: floats up cleanly IN FRONT OF lower keypad rim, charge tube & vault base!) ── */}
        {isVaultUnlocked && (
          <section
            aria-label="Current IEP and Document Deposit"
            data-testid="vault-main-console"
            className={`adm-vault-console relative z-[30] sm:-mt-3.5 px-5 sm:px-7 lg:px-9 py-6 sm:py-7 lg:py-8 ${
              justUnlocked ? "adm-vault-float-release adm-vault-float-1" : ""
            }`}
          >
          <div className="grid grid-cols-1 lg:grid-cols-[1.06fr_auto_1fr] gap-7 lg:gap-8 items-center">
            {/* LEFT HALF: Miniature Bound IEP/504 Leather Binder + Current Plan Status */}
            <div className="flex flex-col sm:flex-row items-center sm:items-center gap-5 sm:gap-7">
              <VaultIepBinderVisual
                studentName={studentFullName}
                studentIdLabel={studentCaseIdLabel}
                is504Plan={is504Student}
                onClick={() => currentIepDoc && setSelectedDocForPreview(currentIepDoc)}
              />

              <div className="flex flex-col items-center sm:items-start text-center sm:text-left min-w-0">
                <h2
                  className="text-[28px] sm:text-[32px] font-bold text-[#FAF7F0] tracking-[0.005em] leading-tight drop-shadow-[0_2px_8px_rgba(0,0,0,0.82)]"
                  style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                >
                  {is504Student ? "Current 504 Plan" : "Current IEP"}
                </h2>

                <div className="flex items-center gap-2 mt-2">
                  {hasAuthoritativePlan ? (
                    <>
                      <span className="w-[22px] h-[22px] rounded-full bg-[#24C878] text-[#051B14] flex items-center justify-center shrink-0 shadow-[0_0_12px_rgba(36,200,120,0.45)]">
                        <CheckCircle2 className="w-4 h-4 stroke-[2.6]" />
                      </span>
                      <span className="text-[19px] sm:text-[21px] font-semibold text-[#F7F9FC] leading-none">
                        On file
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="w-[22px] h-[22px] rounded-full bg-amber-400/20 border border-amber-400/60 text-amber-300 flex items-center justify-center shrink-0">
                        <Circle className="w-3.5 h-3.5" />
                      </span>
                      <span className="text-[19px] sm:text-[21px] font-semibold text-amber-200 leading-none">
                        Needed
                      </span>
                    </>
                  )}
                </div>

                <p className="text-[16px] sm:text-[17.5px] text-[#D7E2F1]/90 font-normal mt-2 mb-5 tabular-nums">
                  {currentIepDate}
                </p>

                <button
                  type="button"
                  data-testid="vault-view-current-iep-btn"
                  onClick={() => currentIepDoc && setSelectedDocForPreview(currentIepDoc)}
                  className="adm-vault-view-iep-btn cursor-pointer"
                >
                  <span>{is504Student ? "View current 504" : "View current IEP"}</span>
                  <ArrowRight className="w-4 h-4 text-[#F0D38C]" />
                </button>
              </div>
            </div>

            {/* Center Vertical Machined Steel Divider */}
            <div aria-hidden="true" className="hidden lg:block self-stretch adm-vault-console-divider my-1" />

            {/* RIGHT HALF: Brushed-Brass Upload Documents Button + Bank Vault Deposit Mail-Slot */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragOverUpload(true);
              }}
              onDragLeave={() => setIsDragOverUpload(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragOverUpload(false);
                handleInitiateUpload();
              }}
              className="flex flex-col items-center text-center px-1 sm:px-3"
            >
              <button
                type="button"
                data-testid="vault-upload-documents-btn"
                onClick={handleInitiateUpload}
                className="adm-vault-upload-btn w-full max-w-[300px] cursor-pointer"
              >
                <UploadCloud className="w-[20px] h-[20px] text-[#0B1422] stroke-[2.2] shrink-0" />
                <span>Upload documents</span>
              </button>

              {/* Photorealistic Machined Brushed-Brass Vault Deposit Mail-Slot */}
              <div
                role="button"
                tabIndex={0}
                data-testid="vault-deposit-slot"
                aria-label="Drop files into vault deposit slot or click to browse"
                onClick={handleInitiateUpload}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    handleInitiateUpload();
                  }
                }}
                className={`adm-vault-deposit-slot mt-5 ${
                  isDragOverUpload ? "adm-vault-deposit-slot-drag" : ""
                }`}
              >
                <span aria-hidden="true" className="adm-vault-rivet top-[3.5px] left-[4px]" />
                <span aria-hidden="true" className="adm-vault-rivet top-[3.5px] right-[4px]" />
                <span aria-hidden="true" className="adm-vault-rivet bottom-[3.5px] left-[4px]" />
                <span aria-hidden="true" className="adm-vault-rivet bottom-[3.5px] right-[4px]" />
                <div className="adm-vault-deposit-aperture" />
              </div>

              <p className="text-[16px] sm:text-[17px] text-[#E6EEF9] font-normal mt-4 leading-snug">
                Drop files here or{" "}
                <button
                  type="button"
                  onClick={handleInitiateUpload}
                  className="underline underline-offset-4 decoration-[#D4E2F5]/80 hover:text-[#F4D284] hover:decoration-[#F4D284] font-medium cursor-pointer transition-colors"
                >
                  browse
                </button>
              </p>

              <p className="text-[12.5px] sm:text-[13px] text-[#A8BCD6]/85 tracking-[0.06em] uppercase font-medium mt-1">
                PDF, DOC, JPG, PNG
              </p>

              <div className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5">
                <button
                  type="button"
                  data-testid="vault-upload-new-iep-link"
                  onClick={handleInitiateUpload}
                  className="text-[13.5px] sm:text-[14px] text-[#D7E4F5]/90 hover:text-[#F4D284] underline underline-offset-4 decoration-[#A8BCD6]/60 hover:decoration-[#F4D284] cursor-pointer transition-colors"
                >
                  Upload a new IEP or 504 plan
                </button>
                <span aria-hidden="true" className="text-[#6F88AA]/60 hidden sm:inline">•</span>
                <button
                  type="button"
                  data-testid="vault-scan-camera-link"
                  onClick={() => setShowCameraScannerModal(true)}
                  className="inline-flex items-center gap-1.5 text-[13.5px] sm:text-[14px] text-[#F4D284] hover:text-[#FFE7A8] underline underline-offset-4 decoration-[#D4AF37]/60 hover:decoration-[#FFE7A8] font-medium cursor-pointer transition-colors"
                >
                  <Camera className="w-3.5 h-3.5 shrink-0" />
                  <span>Scan paper IEP with camera</span>
                </button>
              </div>
            </div>
          </div>
        </section>
        )}
      </div>

      {/* Peeking Lower Safe-Deposit Drawer Tops while Locked (recede gently as vault opens before real items float up) */}
      {!isVaultUnlocked && (
        <div
          aria-hidden="true"
          className={`hidden xl:block w-full max-w-[1360px] mx-auto px-4 sm:px-7 lg:px-10 pt-1 transition-all duration-700 ease-out ${
            isDoorOpening ? "opacity-0 translate-y-6" : "opacity-100 translate-y-0"
          }`}
        >
          <div className="adm-vault-peek-cabinet">
            <div className="grid grid-cols-2 gap-2.5">
              <div className="adm-vault-peek-drawer h-[40px]">
                <div className="adm-vault-handle scale-90">
                  <span className="adm-vault-handle-recess block" />
                </div>
              </div>
              <div className="adm-vault-peek-drawer h-[40px]">
                <div className="adm-vault-handle scale-90">
                  <span className="adm-vault-handle-recess block" />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Lower Vault Content Viewport (released to float smoothly up into place once vault opens & lights up!) */}
      {isVaultUnlocked && (
      <main className="max-w-[1360px] mx-auto px-4 sm:px-7 lg:px-10 mt-7 sm:mt-8 space-y-8 relative z-[30]">
        {/* ── GUIDED DOCUMENT GATHERER (Collapsible when not needed) ── */}
        <div className={justUnlocked ? "adm-vault-float-release adm-vault-float-2" : ""}>
          <ScopedErrorBoundary moduleName="Guided Document Gatherer">
            <VaultGuidedGatherSection
              studentId={studentId}
              studentFirstName={studentFirstName}
              studentFullName={studentFullName}
              documents={documents}
              hasCurrentIep={hasAuthoritativePlan}
              onRequestUpload={handleInitiateGuidedUpload}
              onOpenCameraScanner={() => setShowCameraScannerModal(true)}
            />
          </ScopedErrorBoundary>
        </div>

        {/* ── ZONE 2: DOCUMENT FOLDERS — SAFE DEPOSIT DRAWER CABINET ── */}
        <div
          data-testid="vault-folders-section"
          className={justUnlocked ? "adm-vault-float-release adm-vault-float-2" : ""}
        >
          <VaultSafeDepositCabinet
            workspaces={dynamicWorkspaces}
            showAllDrawers={showAllDrawersInline}
            onToggleShowAll={() => setShowAllDrawersInline((prev) => !prev)}
            onOpenFolder={(folder) => setActiveWorkspaceModal(folder)}
          />
        </div>

        {/* ── ZONE 3: RECENTLY ADDED + DOCUMENTS ON FILE (Matched Admiralty Steel Panels) ── */}
        <section
          data-testid="vault-lower-archive"
          className={`grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch ${
            justUnlocked ? "adm-vault-float-release adm-vault-float-3" : ""
          }`}
        >
          {/* LEFT: RECENTLY ADDED (~58% width) */}
          <div className="lg:col-span-7 adm-vault-lower-panel p-5 sm:p-6 flex flex-col justify-between">
            <div>
              {/* Header */}
              <div className="flex items-center justify-between pb-3.5 border-b border-white/10 mb-2">
                <div className="flex items-center gap-2.5">
                  <Clock className="w-4 h-4 text-[#DFBE77]" />
                  <h3
                    className="text-[18px] sm:text-[20px] font-bold text-[#FAF6EC] tracking-[0.005em]"
                    style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                  >
                    Recently added
                  </h3>
                </div>

                <button
                  type="button"
                  onClick={() => setShowAllDocsModal(true)}
                  className="text-xs sm:text-[13px] text-[#D7E4F5] hover:text-[#F4D284] font-medium flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <span className="underline underline-offset-4 decoration-[#A8BCD6]/60">View all documents</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Rows List */}
              <div className="divide-y divide-white/8">
                {documents.slice(0, 5).map((doc) => {
                  const isCurrent = doc.documentType === "Current IEP" || doc.id === currentIepDoc?.id;

                  return (
                    <div
                      key={doc.id}
                      className="py-3 flex items-center justify-between gap-3 group hover:bg-white/[0.03] -mx-2 px-2 rounded-xl transition-colors"
                    >
                      {/* File Icon & Info */}
                      <div className="flex items-center gap-3 min-w-0">
                        {renderFileTypeBadge(doc.fileType)}

                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs sm:text-sm font-semibold text-[#F8F5EE] tracking-tight truncate">
                              {doc.title}
                            </span>

                            {isCurrent && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#052E16] text-[#34D399] border border-emerald-500/40">
                                Current IEP
                              </span>
                            )}
                            {doc.ocrStatus === "completed" && doc.searchablePdfReady && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-950/80 text-sky-300 border border-sky-500/40">
                                Searchable PDF
                              </span>
                            )}
                            {(doc.ocrStatus === "queued" || doc.ocrStatus === "running") && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-950/70 text-amber-300 border border-amber-500/40">
                                Preparing searchable text ({doc.ocrPagesCompleted ?? 0}/{doc.ocrPagesTotal ?? doc.pageCount ?? "?"})
                              </span>
                            )}
                            {doc.ocrStatus === "awaiting_local_worker" && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-950/70 text-amber-200 border border-amber-400/40">
                                Local-Only OCR Queued
                              </span>
                            )}
                            {doc.ocrStatus === "failed" && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-950/80 text-red-300 border border-red-500/40">
                                OCR Needs Retry
                              </span>
                            )}
                          </div>

                          <p className="text-[11px] text-[#A8BCD6]/80 mt-0.5">
                            {doc.updatedAt} • {doc.fileSize}
                            {doc.pageCount ? ` • ${doc.pageCount} ${doc.pageCount === 1 ? "page" : "pages"}` : ""}
                          </p>
                        </div>
                      </div>

                      {/* Right Actions */}
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button
                          type="button"
                          onClick={() => setSelectedDocForPreview(doc)}
                          className="h-7 px-3 text-xs font-semibold rounded-full bg-[#091E3B] hover:bg-[#102E56] text-[#EDF3FC] border border-[#C5A059]/45 cursor-pointer shadow-sm"
                        >
                          View
                        </Button>

                        {/* Overflow Actions */}
                        <div className="relative">
                          <Button
                            type="button"
                            variant="ghost"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveDropdownDocId((prev) => (prev === doc.id ? null : doc.id));
                            }}
                            className="h-7 w-7 p-0 rounded-full text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
                          >
                            <MoreVertical className="w-3.5 h-3.5" />
                          </Button>

                          {activeDropdownDocId === doc.id && (
                            <div className="absolute right-0 top-full mt-1 z-50 w-44 rounded-xl border border-[#C5A059]/40 bg-[#07162B] shadow-2xl p-1.5 text-xs space-y-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveDropdownDocId(null);
                                  setSelectedDocForPreview(doc);
                                }}
                                className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-white/10 flex items-center gap-2 text-slate-200 cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5 text-[#E5C67E]" />
                                <span>Preview Document</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setActiveDropdownDocId(null);
                                  if (doc.fileUrl) {
                                    const a = document.createElement("a");
                                    a.href = doc.fileUrl;
                                    a.download = doc.title;
                                    a.target = "_blank";
                                    a.rel = "noopener noreferrer";
                                    document.body.appendChild(a);
                                    a.click();
                                    document.body.removeChild(a);
                                  } else {
                                    toast.info("This sample placeholder has no uploaded PDF yet.");
                                  }
                                }}
                                className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-white/10 flex items-center gap-2 text-slate-200 cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5 text-amber-400" />
                                <span>Download File</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setActiveDropdownDocId(null);
                                  setAnalysisModalFileId(Number(doc.id.replace(/\D/g, "")) || 1);
                                  setAnalysisModalFileName(doc.title);
                                }}
                                className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-white/10 flex items-center gap-2 text-slate-200 cursor-pointer"
                              >
                                <Sparkles className="w-3.5 h-3.5 text-purple-400" />
                                <span>AI Analysis</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* RIGHT: KEY RECORDS ON FILE (~42% width) */}
          <div className="lg:col-span-5 adm-vault-lower-panel p-5 sm:p-6 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2 pb-3.5 border-b border-white/10 mb-3.5">
                <div className="flex items-center gap-2">
                  <FileCheck className="w-4 h-4 text-[#DFBE77]" />
                  <h3
                    className="text-[18px] sm:text-[20px] font-bold text-[#FAF6EC] tracking-[0.005em]"
                    style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                  >
                    Records on file
                  </h3>
                </div>
                <span className="text-[11px] font-mono text-[#C6B697]">
                  {documents.length} vaulted
                </span>
              </div>

              <div className="space-y-2.5">
                {/* 1. Current IEP / 504 Plan */}
                <div
                  onClick={handleInitiateUpload}
                  className="rounded-xl bg-[#041022]/85 hover:bg-[#081C38] border border-white/10 hover:border-[#C5A059]/55 p-3 flex items-center gap-3 transition-all cursor-pointer group"
                >
                  <div className="shrink-0">
                    {documentsSummary.hasCurrentIep || documentsSummary.hasCurrent504 ? (
                      <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-400 flex items-center justify-center">
                        <CheckCircle2 className="w-4 h-4 stroke-[2.4]" />
                      </div>
                    ) : (
                      <div className="w-8 h-8 rounded-lg bg-amber-400/10 border border-amber-400/35 text-amber-300 flex items-center justify-center">
                        <Circle className="w-4 h-4" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="text-xs sm:text-[13px] font-semibold text-[#FAF6EC] block">
                      Current IEP / 504 Plan
                    </span>
                    <span
                      className={`text-[11px] font-medium block mt-0.5 ${
                        documentsSummary.hasCurrentIep || documentsSummary.hasCurrent504
                          ? "text-emerald-400/90"
                          : "text-amber-300/90"
                      }`}
                    >
                      {documentsSummary.hasCurrentIep || documentsSummary.hasCurrent504
                        ? `On file · Updated ${currentIepDate}`
                        : "Needed · Annual IEP / 504 plan"}
                    </span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-[#F0D38C] transition-colors shrink-0" />
                </div>

                {/* 2. Latest Evaluation Report */}
                <div
                  onClick={handleInitiateUpload}
                  className="rounded-xl bg-[#041022]/85 hover:bg-[#081C38] border border-white/10 hover:border-[#C5A059]/55 p-3 flex items-center gap-3 transition-all cursor-pointer group"
                >
                  <div className="shrink-0">
                    {documentsSummary.hasEvaluation ? (
                      <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-400 flex items-center justify-center">
                        <CheckCircle2 className="w-4 h-4 stroke-[2.4]" />
                      </div>
                    ) : (
                      <div className="w-8 h-8 rounded-lg bg-white/5 border border-slate-700/70 text-slate-400 flex items-center justify-center">
                        <Circle className="w-4 h-4" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="text-xs sm:text-[13px] font-semibold text-[#FAF6EC] block">
                      Latest Evaluation Report
                    </span>
                    <span className="text-[11px] text-[#A8BCD6]/85 font-medium block mt-0.5">
                      {documentsSummary.hasEvaluation
                        ? "On file · Evaluation on record"
                        : "Recommended · Speech, Psych, or OT"}
                    </span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-[#F0D38C] transition-colors shrink-0" />
                </div>

                {/* 3. Recent Progress Report */}
                <div
                  onClick={handleInitiateUpload}
                  className="rounded-xl bg-[#041022]/85 hover:bg-[#081C38] border border-white/10 hover:border-[#C5A059]/55 p-3 flex items-center gap-3 transition-all cursor-pointer group"
                >
                  <div className="shrink-0">
                    {documentsSummary.hasProgressReport ? (
                      <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-400 flex items-center justify-center">
                        <CheckCircle2 className="w-4 h-4 stroke-[2.4]" />
                      </div>
                    ) : (
                      <div className="w-8 h-8 rounded-lg bg-white/5 border border-slate-700/70 text-slate-400 flex items-center justify-center">
                        <Circle className="w-4 h-4" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="text-xs sm:text-[13px] font-semibold text-[#FAF6EC] block">
                      Recent Progress Report
                    </span>
                    <span className="text-[11px] text-[#A8BCD6]/85 font-medium block mt-0.5">
                      {documentsSummary.hasProgressReport
                        ? "On file · Benchmark progress reports"
                        : "Recommended · Goal progress updates"}
                    </span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-[#F0D38C] transition-colors shrink-0" />
                </div>
              </div>
            </div>

            {/* Bottom Quick Camera Scan Action */}
            <div className="pt-4 mt-3 border-t border-white/10 flex items-center justify-between gap-2">
              <span className="text-[11px] text-[#A8BCD6]/80">
                Have paper pages for {studentFirstName}?
              </span>
              <button
                type="button"
                onClick={() => setShowCameraScannerModal(true)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F0D38C] hover:text-[#FFE5A3] cursor-pointer transition-colors"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Scan with camera</span>
              </button>
            </div>
          </div>
        </section>
      </main>
      )}

      {/* ── MODALS & FUNCTIONALITY ────────────────────────────────────────── */}

      {/* Modal 1: Document Preview */}
      <Dialog open={!!selectedDocForPreview} onOpenChange={(open) => !open && setSelectedDocForPreview(null)}>
        {selectedDocForPreview && (
          <DialogContent className="max-w-lg bg-[#07162B] border-blue-900/60 text-white rounded-2xl p-6 shadow-2xl">
            <DialogHeader>
              <div className="flex items-center gap-2 mb-1">
                <Badge className="bg-amber-400/20 text-amber-300 border-amber-400/40 text-[10px]">
                  {selectedDocForPreview.workspaceName}
                </Badge>
                <span className="text-[10px] text-slate-400">{selectedDocForPreview.fileSize}</span>
              </div>
              <DialogTitle className="text-base md:text-lg font-bold text-white break-words">
                {selectedDocForPreview.title}
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-300 mt-1">
                Uploaded by {selectedDocForPreview.uploadedBy} • Last updated {selectedDocForPreview.updatedAt}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-3.5 my-3">
              <div className="p-4 rounded-xl bg-[#030E1F] border border-blue-900/40 text-xs text-slate-200 leading-relaxed">
                <p className="font-semibold text-amber-400 mb-1">Document Summary:</p>
                <p>{selectedDocForPreview.summary || "Permanent student educational document safely archived in encrypted vault."}</p>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-3 rounded-xl bg-[#030E1F] border border-blue-900/40">
                  <span className="text-slate-400 block text-[10px]">Document Details:</span>
                  <span className="font-bold text-emerald-400 flex items-center gap-1 mt-0.5">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    {selectedDocForPreview.pageCount
                      ? `${selectedDocForPreview.pageCount} pages · Vault Stored`
                      : "Vault Stored"}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-[#030E1F] border border-blue-900/40">
                  <span className="text-slate-400 block text-[10px]">Searchable Text (OCR):</span>
                  <span className="font-bold text-white mt-0.5 block">
                    {selectedDocForPreview.ocrStatus === "completed" && selectedDocForPreview.searchablePdfReady
                      ? "Searchable PDF Ready"
                      : selectedDocForPreview.ocrStatus === "running" || selectedDocForPreview.ocrStatus === "queued"
                      ? `Running (${selectedDocForPreview.ocrPagesCompleted ?? 0}/${selectedDocForPreview.ocrPagesTotal ?? selectedDocForPreview.pageCount ?? "?"})`
                      : selectedDocForPreview.ocrStatus === "awaiting_local_worker"
                      ? "Awaiting Local-Only Processor"
                      : selectedDocForPreview.ocrStatus === "failed"
                      ? "OCR Failed (Retry available)"
                      : selectedDocForPreview.documentType === "Current IEP"
                      ? "★ Authoritative IEP"
                      : "Verified Record"}
                  </span>
                </div>
              </div>

              {selectedDocForPreview.ocrStatus === "failed" && selectedDocForPreview.scanSessionId && (
                <div className="p-3 rounded-xl bg-red-950/40 border border-red-400/40 flex items-center justify-between gap-2 text-xs text-red-200">
                  <span className="min-w-0">
                    {selectedDocForPreview.ocrErrorMessage || "Text recognition failed; your PDF is safely saved."}
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={retryOcrMutation.isPending}
                    onClick={() =>
                      retryOcrMutation.mutate({ scanSessionId: selectedDocForPreview.scanSessionId! })
                    }
                    className="shrink-0 h-7 px-2.5 text-[11px] border-amber-400/50 text-amber-200 hover:bg-amber-400 hover:text-slate-950 cursor-pointer"
                  >
                    Retry OCR
                  </Button>
                </div>
              )}

              {selectedDocForPreview.fileUrl && (
                <div className="rounded-xl overflow-hidden border border-blue-900/60 bg-slate-950 h-64">
                  <iframe
                    src={selectedDocForPreview.fileUrl}
                    title={selectedDocForPreview.title}
                    className="w-full h-full border-0"
                  />
                </div>
              )}
            </div>

            <DialogFooter className="flex-col sm:flex-row gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  setSelectedDocForPreview(null);
                  setAnalysisModalFileId(Number(selectedDocForPreview.id.replace(/\D/g, "")) || 1);
                  setAnalysisModalFileName(selectedDocForPreview.title);
                }}
                className="border-purple-500/40 text-purple-300 hover:bg-purple-500/10 text-xs rounded-xl gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5 text-purple-400" />
                AI Document Analysis
              </Button>

              {selectedDocForPreview.fileUrl && (
                <Button
                  variant="outline"
                  onClick={() => {
                    window.open(selectedDocForPreview.fileUrl, "_blank", "noopener,noreferrer");
                  }}
                  className="border-sky-400/50 text-sky-200 hover:bg-sky-500/15 text-xs rounded-xl gap-1.5 cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  View PDF
                </Button>
              )}

              <Button
                onClick={() => {
                  if (selectedDocForPreview.fileUrl) {
                    const a = document.createElement("a");
                    a.href = selectedDocForPreview.fileUrl;
                    a.download = selectedDocForPreview.title;
                    a.target = "_blank";
                    a.rel = "noopener noreferrer";
                    document.body.appendChild(a);
                    a.click();
                    document.body.removeChild(a);
                  } else {
                    toast.info("This sample record has no uploaded PDF file attached.");
                  }
                  setSelectedDocForPreview(null);
                }}
                className="bg-amber-400 hover:bg-amber-500 text-slate-950 font-bold text-xs rounded-xl gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download PDF
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>

      {/* Modal 2: Folder Contents Viewer */}
      <Dialog open={!!activeWorkspaceModal} onOpenChange={(open) => !open && setActiveWorkspaceModal(null)}>
        {activeWorkspaceModal && (
          <DialogContent className="max-w-2xl bg-[#07162B] border-blue-900/60 text-white rounded-2xl p-6 shadow-2xl">
            <DialogHeader>
              <div className="flex items-center gap-2.5">
                <img src={activeWorkspaceModal.iconSrc} alt="" className="w-10 h-10 object-contain drop-shadow-md" />
                <DialogTitle className="text-lg font-bold text-white">
                  {activeWorkspaceModal.name}
                </DialogTitle>
              </div>
              <DialogDescription className="text-xs text-slate-300 mt-1">
                {activeWorkspaceModal.description}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-2 my-3 max-h-[350px] overflow-y-auto pr-1">
              {documents
                .filter((d) => d.workspaceId === activeWorkspaceModal.id)
                .map((doc) => (
                  <div
                    key={doc.id}
                    onClick={() => {
                      setActiveWorkspaceModal(null);
                      setSelectedDocForPreview(doc);
                    }}
                    className="flex items-center justify-between p-3 rounded-xl bg-[#030E1F] hover:bg-blue-900/30 border border-blue-900/40 transition-all cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0 pr-2">
                      {renderFileTypeBadge(doc.fileType)}
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white truncate">{doc.title}</p>
                        <p className="text-[10px] text-slate-400">{doc.fileSize} • Updated {doc.updatedAt}</p>
                      </div>
                    </div>
                    <Button size="sm" variant="ghost" className="text-amber-400 text-xs hover:bg-amber-400/10">
                      View
                    </Button>
                  </div>
                ))}

              {documents.filter((d) => d.workspaceId === activeWorkspaceModal.id).length === 0 && (
                <div className="text-center py-8 text-slate-400 text-xs">
                  No documents in this category yet.
                </div>
              )}
            </div>

            <DialogFooter className="gap-2">
              <Button
                variant="outline"
                onClick={() => setActiveWorkspaceModal(null)}
                className="border-blue-900/60 text-slate-200 hover:bg-white/10 text-xs rounded-xl"
              >
                Close
              </Button>
              <Button
                onClick={() => {
                  setActiveWorkspaceModal(null);
                  handleInitiateUpload();
                }}
                className="bg-amber-400 hover:bg-amber-500 text-slate-950 font-bold text-xs rounded-xl gap-1.5"
              >
                <UploadCloud className="w-3.5 h-3.5" />
                Upload to {activeWorkspaceModal.name}
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>

      {/* Modal 3: View All Folders */}
      <Dialog open={showAllFoldersModal} onOpenChange={setShowAllFoldersModal}>
        <DialogContent className="max-w-2xl bg-[#07162B] border-blue-900/60 text-white rounded-2xl p-6 shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-white flex items-center gap-2">
              <Folder className="w-5 h-5 text-amber-400 fill-amber-400" />
              All Document Folders
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-300 mt-1">
              Browse all 7 organized document categories for {studentFullName}.
            </DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 my-3 max-h-[400px] overflow-y-auto pr-1">
            {dynamicWorkspaces.map((ws) => (
              <div
                key={ws.id}
                onClick={() => {
                  setShowAllFoldersModal(false);
                  setActiveWorkspaceModal(ws);
                }}
                className="p-3.5 rounded-xl bg-[#030E1F] hover:bg-blue-950/40 border border-blue-900/50 flex items-center gap-3 cursor-pointer group transition-all"
              >
                <img src={ws.iconSrc} alt="" className="w-12 h-12 object-contain shrink-0 drop-shadow-md group-hover:scale-110 transition-transform" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-white group-hover:text-amber-300 transition-colors">
                    {ws.name}
                  </p>
                  <p className="text-[11px] text-slate-400">{ws.fileCount} documents</p>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-white" />
              </div>
            ))}
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowAllFoldersModal(false)}
              className="border-blue-900/60 text-slate-200 hover:bg-white/10 text-xs rounded-xl"
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal 4: View All Documents */}
      <Dialog open={showAllDocsModal} onOpenChange={setShowAllDocsModal}>
        <DialogContent className="max-w-2xl bg-[#07162B] border-blue-900/60 text-white rounded-2xl p-6 shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-white flex items-center gap-2">
              <FileText className="w-5 h-5 text-cyan-400" />
              All Documents ({documents.length})
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-300 mt-1">
              Complete archive of records stored in {studentFirstName}’s Document Vault.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2 my-3 max-h-[400px] overflow-y-auto pr-1 divide-y divide-white/5">
            {documents.map((doc) => (
              <div
                key={doc.id}
                onClick={() => {
                  setShowAllDocsModal(false);
                  setSelectedDocForPreview(doc);
                }}
                className="pt-2.5 pb-2.5 flex items-center justify-between gap-3 cursor-pointer hover:bg-white/[0.03] px-2 rounded-lg"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {renderFileTypeBadge(doc.fileType)}
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white truncate">{doc.title}</p>
                    <p className="text-[10px] text-slate-400">{doc.workspaceName} • {doc.fileSize} • {doc.updatedAt}</p>
                  </div>
                </div>
                <Button size="sm" variant="ghost" className="text-xs text-sky-400 hover:bg-sky-400/10 h-7 px-2.5">
                  View
                </Button>
              </div>
            ))}
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowAllDocsModal(false)}
              className="border-blue-900/60 text-slate-200 hover:bg-white/10 text-xs rounded-xl"
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal 5: Camera Scanner Modal */}
      <CameraScannerModal
        isOpen={showCameraScannerModal}
        onClose={() => setShowCameraScannerModal(false)}
        studentName={studentFullName}
        studentId={studentId}
        onSuccess={() => {
          refetchVaultFiles();
          refetchVaultStatus();
        }}
      />

      {/* Modal 6: Pre-Enrollment Acknowledgment Modal */}
      <PreEnrollmentAcknowledgmentModal
        open={showPreEnrollmentAckModal}
        onOpenChange={setShowPreEnrollmentAckModal}
        studentName={studentFullName}
        studentId={studentId}
        onAcknowledged={() => {
          setLocalAckAccepted(true);
          refetchVaultStatus();
          setShowStatusAwareUploadModal(true);
        }}
      />

      {/* Modal 7: Status-Aware Upload Modal */}
      <StatusAwareUploadModal
        open={showStatusAwareUploadModal}
        onOpenChange={(open) => {
          setShowStatusAwareUploadModal(open);
          if (!open) setUploadPreset(null);
        }}
        studentId={studentId}
        studentName={studentFullName}
        isRelationshipActive={isRelationshipActive}
        hasCurrentPlan={isRelationshipActive}
        initialPreset={uploadPreset}
        onViewAcknowledgment={() => setShowViewAckModal(true)}
        onUploadComplete={() => {
          refetchVaultFiles();
          refetchVaultStatus();
        }}
      />

      {/* Modal 8: View Pre-Enrollment Acknowledgment Modal */}
      <ViewAcknowledgmentModal
        open={showViewAckModal}
        onOpenChange={setShowViewAckModal}
        metadata={vaultStatus?.acknowledgmentMetadata}
      />

      {/* Modal 9: AI Document Intelligence Analysis Modal */}
      <AiDocumentAnalysisModal
        isOpen={!!analysisModalFileId}
        onClose={() => {
          setAnalysisModalFileId(null);
          setAnalysisModalFileName("");
        }}
        fileId={analysisModalFileId}
        fileName={analysisModalFileName}
      />

    </div>
  );
}
