/**
 * client/src/components/automations/workshop/AssemblyWorkshopWorkspace.tsx
 *
 * Phase 2 — Automation Factory: Assembly Workshop (`PG-013-WS`)
 * Top-level dedicated engineering workspace for creating, editing, understanding,
 * navigating, validating, testing (dry-run / Phase 3 ready), and publishing one
 * automation at a time.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Compass,
  List,
  Loader2,
  Map as MapIcon,
  Maximize2,
  Minimize2,
  Pencil,
  Redo2,
  RotateCcw,
  Save,
  Search,
  SlidersHorizontal,
  Undo2,
  X,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import { broadcastPageId } from "@/lib/pageIdRegistry";
import {
  autoArrangeGridLayout,
  createBlankWorkshopGraph,
  createDefaultStation,
  duplicateStationById,
  findStationById,
  flattenAllStations,
  insertStationAtTarget,
  moveStationInPath,
  reconnectStationAfter,
  removeStationById,
  updateGridLayoutPositions,
  updateStationById,
  validateWorkshopGraph,
  workshopGraphFromAutomation,
  type WorkshopEditorViewMode,
  type WorkshopEnvironmentContext,
  type WorkshopInsertionTarget,
  type WorkshopStation,
  type WorkshopStationKind,
  type WorkshopWorkflowGraph,
} from "@shared/automationWorkshopGraph";
import {
  CornerRivets,
  JeweledPilotLight,
} from "../factory-floor/FactoryHardwarePrimitives";
import type { FactoryNavSection } from "../factory-floor/FactoryFloorWorkspace";
import {
  WorkshopConveyorCanvas,
  type CanvasViewportMetrics,
} from "./WorkshopConveyorCanvas";
import { WorkshopWorkbench } from "./WorkshopWorkbench";
import { WorkshopMiniMap } from "./WorkshopMiniMap";
import { WorkshopGridCanvas } from "./WorkshopGridCanvas";
import { WorkshopTestExperience } from "./testing/WorkshopTestExperience";
import {
  CroftyExplainAutomationModal,
  ReviewAndActivateModal,
  SafeTestAutomationModal,
  UnsavedChangesGuardModal,
} from "./WorkshopExplainAndModals";
import { SaveAsTemplateModal } from "../templates/BlueprintLifecycleModals";

const MINIMAP_PREF_KEY = "waypoint_af_minimap_pref_v1";
const WORKSHOP_POS_PREFIX = "waypoint_af_ws_pos_v1_";

/** Miniature 3-roller conveyor icon matching approved reference `media_1797045734890_e595059e.jpg` */
function ConveyorSwitchIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 12"
      fill="none"
      aria-hidden="true"
      className={className || "w-5 h-3 shrink-0"}
    >
      <rect
        x="1"
        y="1"
        width="22"
        height="10"
        rx="5"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <circle cx="6.2" cy="6" r="2" stroke="currentColor" strokeWidth="1.4" />
      <circle cx="12" cy="6" r="2" stroke="currentColor" strokeWidth="1.4" />
      <circle cx="17.8" cy="6" r="2" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}

/** Traditional engineering 2x2 grid icon matching approved reference `media_1797045734890_e595059e.jpg` */
function GridSwitchIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
      className={className || "w-3.5 h-3.5 shrink-0"}
    >
      <rect x="1.5" y="1.5" width="5.2" height="5.2" rx="1" stroke="currentColor" strokeWidth="1.6" />
      <rect x="9.3" y="1.5" width="5.2" height="5.2" rx="1" stroke="currentColor" strokeWidth="1.6" />
      <rect x="1.5" y="9.3" width="5.2" height="5.2" rx="1" stroke="currentColor" strokeWidth="1.6" />
      <rect x="9.3" y="9.3" width="5.2" height="5.2" rx="1" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

type SaveFeedbackState =
  | "idle"
  | "unsaved"
  | "saving"
  | "draft_saved"
  | "published"
  | "editing_unpublished"
  | "error";

export interface AssemblyWorkshopWorkspaceProps {
  /** Existing workflow ID being edited, or null for a brand-new blank automation */
  workflowId: number | null;
  /** Optional fallback initial record if already loaded on Factory Floor */
  fallbackAutomation?: {
    id?: number;
    name: string;
    description?: string;
    triggerEvent: string;
    isActive: boolean;
    triggerConfig?: Record<string, any> | null;
    steps?: any[];
  } | null;
  /** Optional initial focused step index when opened via a repair CTA */
  initialFocusStepIndex?: number;
  /** Optional initial Conveyor or Grid view preference (e.g., when opened from Blueprint Archive) */
  initialEditorView?: WorkshopEditorViewMode;
  contactsList: Array<{ id: number; firstName?: string | null; lastName?: string | null }>;
  onSelectNav: (nav: FactoryNavSection) => void;
  onBackToFactoryFloor: () => void;
  onNavigateRepairHref: (href: string) => void;
  onWorkflowSavedOrPublished: (savedId: number) => void;
}

const DEFAULT_ENV: WorkshopEnvironmentContext = {
  emailConfigured: false,
  emailSender: null,
  smsConfigured: false,
  calendarConnected: true,
  aiEnabled: true,
  aiMode: "hybrid",
  localAiWorkersOnline: 0,
  canEdit: true,
  knownEmailTemplateIds: [],
  knownSmartFileIds: [],
};

const NAV_TABS: Array<{ id: FactoryNavSection; label: string }> = [
  { id: "factory-floor", label: "Factory Floor" },
  { id: "workshop", label: "Assembly Workshop" },
  { id: "activity", label: "Activity & Diagnostics" },
  { id: "templates", label: "Templates" },
  { id: "settings", label: "Settings & Safeguards" },
];

export function AssemblyWorkshopWorkspace({
  workflowId,
  fallbackAutomation,
  initialFocusStepIndex,
  initialEditorView,
  contactsList,
  onSelectNav,
  onBackToFactoryFloor,
  onNavigateRepairHref,
  onWorkflowSavedOrPublished,
}: AssemblyWorkshopWorkspaceProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const gridViewportRef = useRef<HTMLDivElement | null>(null);
  const autoHydratedKeyRef = useRef<string | null>(null);
  const hasHydratedRef = useRef<boolean>(false);
  const prefsHydratedRef = useRef<boolean>(false);

  // ── Backend queries & mutations ──
  const { data: workshopContextData } = trpc.automations.workshopContext.useQuery();
  const { data: userPrefsData } = trpc.automations.workshopPreferencesGet.useQuery();
  const {
    data: loadedWorkflowData,
    isLoading: isLoadingWorkflow,
    refetch: refetchLoadedWorkflow,
  } = trpc.automations.workshopGet.useQuery(
    { id: workflowId || 0 },
    { enabled: Boolean(workflowId && workflowId > 0) }
  );

  const saveDraftMutation = trpc.automations.workshopSaveDraft.useMutation();
  const discardDraftMutation = trpc.automations.workshopDiscardDraft.useMutation();
  const publishMutation = trpc.automations.workshopPublish.useMutation();
  const simulateMutation = trpc.automations.simulate.useMutation();
  const saveUserPrefsMutation = trpc.automations.workshopPreferencesSave.useMutation();
  const saveAsTemplateMutation = trpc.automations.blueprintSaveAsTemplate.useMutation();
  const [saveAsTemplateOpen, setSaveAsTemplateOpen] = useState(false);

  // ── Core Authoritative Workshop State + Undo/Redo History ──
  const [persistedId, setPersistedId] = useState<number | undefined>(workflowId ?? undefined);
  const [isPublished, setIsPublished] = useState<boolean>(Boolean(fallbackAutomation?.isActive));
  const [hasUnpublishedDraft, setHasUnpublishedDraft] = useState<boolean>(false);
  const [graph, setGraph] = useState<WorkshopWorkflowGraph>(() =>
    fallbackAutomation
      ? workshopGraphFromAutomation(fallbackAutomation)
      : createBlankWorkshopGraph("Untitled automation")
  );
  const [undoStack, setUndoStack] = useState<WorkshopWorkflowGraph[]>([]);
  const [redoStack, setRedoStack] = useState<WorkshopWorkflowGraph[]>([]);
  const [selectedStationId, setSelectedStationId] = useState<string>("trigger-root");
  const [saveState, setSaveState] = useState<SaveFeedbackState>("idle");
  const [hasUnsavedLocalEdits, setHasUnsavedLocalEdits] = useState<boolean>(false);
  const [workbenchHasPendingEdits, setWorkbenchHasPendingEdits] = useState<boolean>(false);

  // ── Title Inline Edit State ──
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState("");

  // ── Insertion & Toolbox Coordination ──
  const [activeInsertionTarget, setActiveInsertionTarget] =
    useState<WorkshopInsertionTarget | null>(null);
  const [pendingToolboxCategory, setPendingToolboxCategory] =
    useState<Exclude<WorkshopStationKind, "trigger"> | null>(null);

  // ── Dual Editing Experience State (Conveyor View + Grid View + Per-User Preferences) ──
  const [editorView, setEditorView] = useState<WorkshopEditorViewMode>(
    initialEditorView || "conveyor"
  );
  const [defaultEditorPref, setDefaultEditorPref] = useState<"conveyor" | "grid" | "remember">(
    "conveyor"
  );
  const [prefsPopoverOpen, setPrefsPopoverOpen] = useState(false);
  const [gridAutoFitSignal, setGridAutoFitSignal] = useState(0);
  const [gridWorkbenchExpanded, setGridWorkbenchExpanded] = useState(false);
  const [snapToGrid, setSnapToGrid] = useState<boolean>(true);
  const [zoom, setZoom] = useState<number>(1);
  const [gridZoom, setGridZoom] = useState<number>(1);
  const [isConveyorExpanded, setIsConveyorExpanded] = useState(false);
  const [isWorkbenchExpanded, setIsWorkbenchExpanded] = useState(false);
  const [showReadableList, setShowReadableList] = useState(false);
  const [quickSearchOpen, setQuickSearchOpen] = useState(false);
  const [quickSearchQuery, setQuickSearchQuery] = useState("");
  const [miniMapOpen, setMiniMapOpen] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(MINIMAP_PREF_KEY);
      if (saved === "collapsed") return false;
      if (saved === "open") return true;
    } catch {}
    return false;
  });
  const [userPinnedMiniMap, setUserPinnedMiniMap] = useState<boolean>(() => {
    try {
      return localStorage.getItem(MINIMAP_PREF_KEY) !== null;
    } catch {
      return false;
    }
  });
  const [viewportMetrics, setViewportMetrics] = useState<CanvasViewportMetrics>({
    scrollLeft: 0,
    scrollTop: 0,
    clientWidth: 960,
    clientHeight: 360,
    scrollWidth: 960,
    scrollHeight: 360,
  });
  const [gridViewportMetrics, setGridViewportMetrics] = useState<CanvasViewportMetrics>({
    scrollLeft: 0,
    scrollTop: 0,
    clientWidth: 960,
    clientHeight: 380,
    scrollWidth: 960,
    scrollHeight: 380,
  });

  // ── Overlays & Modals ──
  const [explainOpen, setExplainOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [interactiveTestModeOpen, setInteractiveTestModeOpen] = useState(false);
  const [testModalOpen, setTestModalOpen] = useState(false);
  const [leverPulled, setLeverPulled] = useState(false);
  const [dryRunLogs, setDryRunLogs] = useState<string[]>([]);
  const [dryRunSteps, setDryRunSteps] = useState<any[]>([]);
  const [pendingLeaveAction, setPendingLeaveAction] = useState<(() => void) | null>(null);
  const [issueCycleIdx, setIssueCycleIdx] = useState(0);

  // Hydrate isolated per-user preferences once from backend (Section 18)
  useEffect(() => {
    if (!userPrefsData || prefsHydratedRef.current) return;
    prefsHydratedRef.current = true;
    setDefaultEditorPref(userPrefsData.defaultEditor);
    setSnapToGrid(userPrefsData.snapToGrid);
    setZoom(userPrefsData.zoomConveyor || 1);
    setGridZoom(userPrefsData.zoomGrid || 1);
    const preferredInitial: WorkshopEditorViewMode =
      userPrefsData.defaultEditor === "remember"
        ? userPrefsData.lastEditor
        : userPrefsData.defaultEditor;
    setEditorView(preferredInitial);
    if (typeof userPrefsData.miniMapOpen === "boolean") {
      setMiniMapOpen(userPrefsData.miniMapOpen);
      setUserPinnedMiniMap(true);
    }
  }, [userPrefsData]);

  const persistUserPrefs = useCallback(
    (patch: {
      defaultEditor?: "conveyor" | "grid" | "remember";
      lastEditor?: WorkshopEditorViewMode;
      miniMapOpen?: boolean;
      snapToGrid?: boolean;
      zoomConveyor?: number;
      zoomGrid?: number;
    }) => {
      saveUserPrefsMutation.mutate(patch);
    },
    [saveUserPrefsMutation]
  );

  // Broadcast accurate Page ID (PG-013-WS for Conveyor View, PG-013-MAP for Grid View)
  useEffect(() => {
    if (editorView === "grid") {
      broadcastPageId({
        id: "PG-013-MAP",
        name: "Assembly Workshop → Grid View",
        category: "Automation",
      });
    } else {
      broadcastPageId({
        id: "PG-013-WS",
        name: "Assembly Workshop",
        category: "Automation",
      });
    }
  }, [editorView]);

  // Hydrate workflow cleanly whenever workflowId or server payload arrives
  useEffect(() => {
    const targetKey = workflowId ? `id-${workflowId}` : "blank-new";
    if (workflowId && loadedWorkflowData) {
      if (autoHydratedKeyRef.current === `${targetKey}-${loadedWorkflowData.publishedUpdatedAt}-${loadedWorkflowData.draftUpdatedAt}`) {
        return;
      }
      autoHydratedKeyRef.current = `${targetKey}-${loadedWorkflowData.publishedUpdatedAt}-${loadedWorkflowData.draftUpdatedAt}`;
      setPersistedId(loadedWorkflowData.id);
      setIsPublished(loadedWorkflowData.isPublished);
      setHasUnpublishedDraft(loadedWorkflowData.hasUnpublishedDraft);
      setGraph(loadedWorkflowData.graph);
      setUndoStack([]);
      setRedoStack([]);
      setHasUnsavedLocalEdits(false);
      setSaveState(
        loadedWorkflowData.hasUnpublishedDraft
          ? "editing_unpublished"
          : loadedWorkflowData.isPublished
            ? "published"
            : "draft_saved"
      );

      // Restore previous station position or focus requested repair station / first decision
      const flat = flattenAllStations(loadedWorkflowData.graph);
      let nextSelected = loadedWorkflowData.graph.trigger.id;
      if (initialFocusStepIndex !== undefined && initialFocusStepIndex >= 0) {
        const candidate = loadedWorkflowData.graph.stations[initialFocusStepIndex];
        if (candidate) nextSelected = candidate.id;
      } else {
        try {
          const savedPosRaw = sessionStorage.getItem(`${WORKSHOP_POS_PREFIX}${loadedWorkflowData.id}`);
          if (savedPosRaw) {
            const parsed = JSON.parse(savedPosRaw);
            if (parsed?.selectedStationId && findStationById(loadedWorkflowData.graph, parsed.selectedStationId)) {
              nextSelected = parsed.selectedStationId;
            }
          } else {
            // Focus first decision or first action so workbench opens ready to inspect
            const firstDecision = loadedWorkflowData.graph.stations.find((s) => s.kind === "decision");
            nextSelected = firstDecision?.id || loadedWorkflowData.graph.stations[0]?.id || flat[0].station.id;
          }
        } catch {
          const firstDecision = loadedWorkflowData.graph.stations.find((s) => s.kind === "decision");
          nextSelected = firstDecision?.id || loadedWorkflowData.graph.stations[0]?.id || flat[0].station.id;
        }
      }
      setSelectedStationId(nextSelected);
      hasHydratedRef.current = true;
    } else if (!workflowId && autoHydratedKeyRef.current !== targetKey) {
      autoHydratedKeyRef.current = targetKey;
      const blank = fallbackAutomation
        ? workshopGraphFromAutomation(fallbackAutomation)
        : createBlankWorkshopGraph("Untitled automation");
      setPersistedId(fallbackAutomation?.id);
      setIsPublished(Boolean(fallbackAutomation?.isActive));
      setHasUnpublishedDraft(false);
      setGraph(blank);
      setUndoStack([]);
      setRedoStack([]);
      setSelectedStationId(blank.stations[0]?.id || blank.trigger.id);
      setHasUnsavedLocalEdits(false);
      setSaveState("idle");
      hasHydratedRef.current = true;
    }
  }, [workflowId, loadedWorkflowData, fallbackAutomation, initialFocusStepIndex]);

  // Persist user's last selected station & scroll/zoom position in sessionStorage (Section 18)
  useEffect(() => {
    if (!persistedId || !hasHydratedRef.current) return;
    try {
      sessionStorage.setItem(
        `${WORKSHOP_POS_PREFIX}${persistedId}`,
        JSON.stringify({
          selectedStationId,
          zoom,
          scrollLeft: viewportMetrics.scrollLeft,
          scrollTop: viewportMetrics.scrollTop,
        })
      );
    } catch {}
  }, [persistedId, selectedStationId, zoom, viewportMetrics.scrollLeft, viewportMetrics.scrollTop]);

  // Auto-show Mini Map in Conveyor View when workflow exceeds visible editing canvas unless user explicitly collapsed it
  useEffect(() => {
    if (userPinnedMiniMap || editorView === "grid") return;
    const exceeds =
      viewportMetrics.scrollWidth > viewportMetrics.clientWidth + 80 ||
      viewportMetrics.scrollHeight > viewportMetrics.clientHeight + 80;
    if (exceeds && !miniMapOpen) {
      setMiniMapOpen(true);
    }
  }, [viewportMetrics, userPinnedMiniMap, miniMapOpen, editorView]);

  // Browser tab/reload unsaved changes protection
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (hasUnsavedLocalEdits || workbenchHasPendingEdits) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [hasUnsavedLocalEdits, workbenchHasPendingEdits]);

  const environment = workshopContextData?.environment || DEFAULT_ENV;
  const emailTemplates = workshopContextData?.emailTemplates || [];
  const smartFiles = workshopContextData?.smartFiles || [];
  const staffDirectory = workshopContextData?.staffDirectory || [];

  const issues = useMemo(
    () => validateWorkshopGraph(graph, environment),
    [graph, environment]
  );

  const allStationsFlat = useMemo(() => flattenAllStations(graph), [graph]);

  const selectedStation: WorkshopStation = useMemo(
    () => findStationById(graph, selectedStationId) || graph.trigger,
    [graph, selectedStationId]
  );

  const selectedMeta = useMemo(
    () => allStationsFlat.find((s) => s.station.id === selectedStation.id) || allStationsFlat[0],
    [allStationsFlat, selectedStation.id]
  );

  const selectedStationIssues = useMemo(
    () => issues.filter((i) => i.stationId === selectedStation.id),
    [issues, selectedStation.id]
  );

  const hasAnyBranching = useMemo(
    () => allStationsFlat.some((s) => s.station.kind === "decision"),
    [allStationsFlat]
  );

  // ── Graph Mutation Wrapper (records Undo history + marks unsaved) ──
  const commitGraphChange = useCallback((nextGraph: WorkshopWorkflowGraph) => {
    setGraph((prev) => {
      setUndoStack((stk) => [...stk.slice(-39), prev]);
      setRedoStack([]);
      return nextGraph;
    });
    setHasUnsavedLocalEdits(true);
    setSaveState("unsaved");
  }, []);

  const handleUndo = useCallback(() => {
    setUndoStack((stk) => {
      if (stk.length === 0) return stk;
      const previous = stk[stk.length - 1];
      setGraph((current) => {
        setRedoStack((r) => [...r.slice(-39), current]);
        return previous;
      });
      setHasUnsavedLocalEdits(true);
      setSaveState("unsaved");
      return stk.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setRedoStack((stk) => {
      if (stk.length === 0) return stk;
      const next = stk[stk.length - 1];
      setGraph((current) => {
        setUndoStack((u) => [...u.slice(-39), current]);
        return next;
      });
      setHasUnsavedLocalEdits(true);
      setSaveState("unsaved");
      return stk.slice(0, -1);
    });
  }, []);

  // Keyboard shortcuts: Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT")
      ) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if (
        ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "z")
      ) {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleUndo, handleRedo]);

  // ── Center a station inside the active viewport (Conveyor OR Grid) smoothly ──
  const scrollToStation = useCallback(
    (stationId: string, overrideView?: WorkshopEditorViewMode) => {
      const targetView = overrideView ?? editorView;
      const container = targetView === "grid" ? gridViewportRef.current : viewportRef.current;
      if (!container) return;
      requestAnimationFrame(() => {
        const selector =
          targetView === "grid"
            ? `[data-grid-node="${CSS.escape(stationId)}"]`
            : `[data-station-id="${CSS.escape(stationId)}"]`;
        const el = container.querySelector(selector) as HTMLElement | null;
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "center", inline: "center" });
        }
      });
    },
    [editorView]
  );

  // Instant view switching without saving, reloading, or losing unsaved draft work (Sections 3 & 15)
  const handleSwitchEditorView = useCallback(
    (nextView: WorkshopEditorViewMode, opts?: { autoFitGrid?: boolean }) => {
      setEditorView(nextView);
      persistUserPrefs({ lastEditor: nextView });
      if (nextView === "grid" && opts?.autoFitGrid) {
        setGridAutoFitSignal((s) => s + 1);
      } else if (nextView === "conveyor") {
        setTimeout(() => scrollToStation(selectedStationId, "conveyor"), 60);
      } else if (nextView === "grid") {
        setTimeout(() => scrollToStation(selectedStationId, "grid"), 60);
      }
    },
    [persistUserPrefs, scrollToStation, selectedStationId]
  );

  const handleSelectAndCenterStation = useCallback(
    (stationId: string) => {
      setSelectedStationId(stationId);
      scrollToStation(stationId);
    },
    [scrollToStation]
  );

  // ── Grid View Direct Operations (all share single authoritative graph & Undo/Redo!) ──
  const handleGridInsertStation = useCallback(
    (target: WorkshopInsertionTarget, station: WorkshopStation) => {
      const next = insertStationAtTarget(graph, target, station);
      commitGraphChange(next);
      setSelectedStationId(station.id);
      toast.success(`Inserted "${station.name}" into ${target.branchLabel}.`);
    },
    [graph, commitGraphChange]
  );

  const handleGridUpdatePositions = useCallback(
    (updates: Record<string, { x: number; y: number }>) => {
      const next = updateGridLayoutPositions(graph, updates, snapToGrid);
      commitGraphChange(next);
    },
    [graph, snapToGrid, commitGraphChange]
  );

  const handleGridAutoArrange = useCallback(() => {
    const next = autoArrangeGridLayout(graph);
    commitGraphChange(next);
    setGridAutoFitSignal((s) => s + 1);
    toast.success("Grid auto-arranged into clean non-overlapping rows (execution order unchanged).");
  }, [graph, commitGraphChange]);

  const handleGridReconnectStations = useCallback(
    (afterStationId: string, stationToMoveId: string) => {
      const res = reconnectStationAfter(graph, afterStationId, stationToMoveId);
      if (!res.ok) {
        toast.error(res.reason || "Invalid connection.");
        return;
      }
      commitGraphChange(res.graph);
      setSelectedStationId(stationToMoveId);
      toast.success("Stations reconnected on the workflow path.");
    },
    [graph, commitGraphChange]
  );

  // ── Insertion Coordination (Section 12) ──
  const performInsert = useCallback(
    (target: WorkshopInsertionTarget, kind: Exclude<WorkshopStationKind, "trigger">) => {
      const newStation = createDefaultStation(kind);
      const next = insertStationAtTarget(graph, target, newStation);
      commitGraphChange(next);
      setSelectedStationId(newStation.id);
      setActiveInsertionTarget(null);
      setPendingToolboxCategory(null);
      scrollToStation(newStation.id);
      toast.success(`Inserted ${newStation.name} into ${target.branchLabel}.`);
    },
    [graph, commitGraphChange, scrollToStation]
  );

  const handleSelectInsertionTarget = (target: WorkshopInsertionTarget) => {
    if (pendingToolboxCategory) {
      performInsert(target, pendingToolboxCategory);
      return;
    }
    setActiveInsertionTarget(target);
  };

  const handlePickToolboxCategory = (kind: Exclude<WorkshopStationKind, "trigger">) => {
    if (activeInsertionTarget) {
      performInsert(activeInsertionTarget, kind);
      return;
    }
    // If trigger isn't set yet, gently prompt
    if (!graph.trigger.config.triggerEvent) {
      toast.info("Pick a starting trigger first, then add stations to the line.");
      return;
    }
    // If workflow currently has 0 stations, insert immediately at index 0!
    if (graph.stations.length === 0) {
      performInsert({ parentBranchId: null, branchLabel: "Main line", index: 0 }, kind);
      return;
    }
    setPendingToolboxCategory((prev) => (prev === kind ? null : kind));
  };

  // ── Quick-Select Trigger from Blank Workshop Onboarding ──
  const handleQuickSelectTrigger = (
    triggerId: string,
    compactLabel: string,
    icon: WorkshopStation["icon"]
  ) => {
    const next = updateStationById(graph, graph.trigger.id, (st) => ({
      ...st,
      name: compactLabel,
      icon,
      config: { ...st.config, triggerEvent: triggerId },
    }));
    commitGraphChange(next);
    setSelectedStationId(graph.trigger.id);
    toast.success(`Starting trigger set to "${compactLabel}".`);
  };

  // ── Workbench Handlers ──
  const handleApplyStationChanges = (updated: WorkshopStation) => {
    const next = updateStationById(graph, updated.id, () => updated);
    commitGraphChange(next);
    toast.success(`Applied changes to "${updated.kind === "decision" ? updated.config.question || updated.name : updated.name}".`);
  };

  const handleDuplicateStation = (stationId: string) => {
    const { graph: next, newStationId } = duplicateStationById(graph, stationId);
    if (!newStationId) return;
    commitGraphChange(next);
    setSelectedStationId(newStationId);
    scrollToStation(newStationId);
    toast.success("Station duplicated.");
  };

  const handleRemoveStation = (stationId: string) => {
    const next = removeStationById(graph, stationId);
    commitGraphChange(next);
    setSelectedStationId(next.stations[0]?.id || next.trigger.id);
    toast.success("Station removed from draft.");
  };

  const handleMoveStation = (stationId: string, dir: "earlier" | "later") => {
    const next = moveStationInPath(graph, stationId, dir);
    commitGraphChange(next);
  };

  // ── Next Issue Navigation (Section 24) ──
  const handleJumpToNextIssue = () => {
    if (issues.length === 0) return;
    const target = issues[issueCycleIdx % issues.length];
    setIssueCycleIdx((i) => (i + 1) % issues.length);
    handleSelectAndCenterStation(target.stationId);
    toast.info(`Issue ${(issueCycleIdx % issues.length) + 1}/${issues.length}: ${target.title}`);
  };

  // ── Save Draft / Discard Draft / Publish (Section 23) ──
  const handleSaveDraft = async (): Promise<number | null> => {
    if (!environment.canEdit) {
      toast.error("Read-only permission: contact an administrator to save drafts.");
      return null;
    }
    setSaveState("saving");
    try {
      const res = await saveDraftMutation.mutateAsync({
        id: persistedId,
        graph: { ...graph, id: persistedId },
      });
      setPersistedId(res.id);
      setIsPublished(res.isPublished);
      setHasUnpublishedDraft(res.hasUnpublishedDraft);
      setHasUnsavedLocalEdits(false);
      setSaveState(res.hasUnpublishedDraft ? "editing_unpublished" : "draft_saved");
      toast.success(
        res.hasUnpublishedDraft
          ? "Draft changes saved. Your published automation remains active until you publish."
          : "Draft saved."
      );
      onWorkflowSavedOrPublished(res.id);
      return res.id;
    } catch (err: any) {
      setSaveState("error");
      toast.error(err?.message || "Unable to save draft.");
      return null;
    }
  };

  const handleDiscardUnpublishedDraft = async () => {
    if (!persistedId) return;
    try {
      const res = await discardDraftMutation.mutateAsync({ id: persistedId });
      setGraph(res.restoredGraph);
      setUndoStack([]);
      setRedoStack([]);
      setHasUnpublishedDraft(false);
      setHasUnsavedLocalEdits(false);
      setSaveState("published");
      toast.success("Unpublished draft discarded. Restored live published version.");
      refetchLoadedWorkflow();
    } catch (err: any) {
      toast.error(err?.message || "Unable to discard draft.");
    }
  };

  const handleConfirmPublish = async () => {
    try {
      const res = await publishMutation.mutateAsync({
        id: persistedId,
        graph: { ...graph, id: persistedId },
      });
      setPersistedId(res.id);
      setIsPublished(true);
      setHasUnpublishedDraft(false);
      setHasUnsavedLocalEdits(false);
      setSaveState("published");
      setReviewOpen(false);
      toast.success(`"${graph.name}" is now active!`);
      onWorkflowSavedOrPublished(res.id);
    } catch (err: any) {
      toast.error(err?.message || "Unable to activate automation.");
    }
  };

  // ── Phase 3 Interactive Automation Testing Lever (Section 3) ──
  const handlePullTestLever = () => {
    setLeverPulled(true);
    setTimeout(() => {
      setLeverPulled(false);
      setInteractiveTestModeOpen(true);
    }, 280);
  };

  const handleRunSafeDryRun = async (contactId: number) => {
    let targetId = persistedId;
    if (!targetId || hasUnsavedLocalEdits) {
      const saved = await handleSaveDraft();
      if (!saved) return;
      targetId = saved;
    }
    try {
      const res = await simulateMutation.mutateAsync({
        automationId: targetId,
        triggerEvent: graph.trigger.config.triggerEvent || "manual_trigger",
        contactId,
        dryRun: true, // Strictly dryRun: true — NEVER executes production actions
      });
      setDryRunLogs(res?.logs || ["Dry-run completed with 0 live side effects."]);
      setDryRunSteps((res as any)?.simulationSteps || []);
      toast.success("Safe dry-run completed (0 messages sent, 0 live records modified).");
    } catch (err: any) {
      setDryRunLogs([`Dry-run check: ${err?.message || "Could not simulate current draft."}`]);
    }
  };

  // ── Guarded Navigation (Section 4 & 23) ──
  const requestGuardedLeave = (action: () => void) => {
    if (hasUnsavedLocalEdits || workbenchHasPendingEdits) {
      setPendingLeaveAction(() => action);
      return;
    }
    action();
  };

  // ── Mini Map Pan Sync (works independently in BOTH Conveyor View & Grid View!) ──
  const handleMiniMapPan = (normX: number, normY: number) => {
    const el = editorView === "grid" ? gridViewportRef.current : viewportRef.current;
    if (!el) return;
    const maxX = Math.max(0, el.scrollWidth - el.clientWidth);
    const maxY = Math.max(0, el.scrollHeight - el.clientHeight);
    el.scrollLeft = Math.max(0, Math.min(maxX, normX * el.scrollWidth - el.clientWidth / 2));
    el.scrollTop = Math.max(0, Math.min(maxY, normY * el.scrollHeight - el.clientHeight / 2));
  };

  const handleToggleMiniMap = () => {
    setUserPinnedMiniMap(true);
    setMiniMapOpen((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(MINIMAP_PREF_KEY, next ? "open" : "collapsed");
      } catch {}
      persistUserPrefs({ miniMapOpen: next });
      return next;
    });
  };

  // Quick station search matches inside Workshop
  const quickSearchMatches = useMemo(() => {
    const q = quickSearchQuery.trim().toLowerCase();
    if (!q) return [];
    return allStationsFlat.filter(({ station, branchLabel }) =>
      [
        station.name,
        station.kind,
        station.config.question,
        station.config.templateName,
        station.config.assigneeName,
        station.config.approverName,
        station.config.actionSubtype,
        branchLabel,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q)
    );
  }, [allStationsFlat, quickSearchQuery]);

  // Footer status copy (Section 23)
  const footerStatusText = isPublished
    ? hasUnpublishedDraft || hasUnsavedLocalEdits
      ? "Editing draft · Published version still active"
      : "Published · Live automation"
    : "Draft only · No messages sent";

  const saveStateLabel: Record<SaveFeedbackState, string> = {
    idle: isPublished ? "Published" : "Draft",
    unsaved: "Unsaved changes",
    saving: "Saving...",
    draft_saved: "Draft saved",
    published: "Published",
    editing_unpublished: "Editing unpublished changes",
    error: "Unable to save",
  };

  const pilotColor =
    issues.some((i) => i.severity === "error")
      ? "amber"
      : isPublished && !hasUnpublishedDraft
        ? "green"
        : "white";

  const statusPillLabel = isPublished
    ? hasUnpublishedDraft || hasUnsavedLocalEdits
      ? "Editing draft"
      : "Published"
    : "Draft";

  const workflowVersionLabel = isPublished
    ? hasUnpublishedDraft || hasUnsavedLocalEdits
      ? "Draft (unsaved edits over Published)"
      : "Published copy"
    : hasUnsavedLocalEdits
      ? "Draft (unsaved local edits)"
      : "Draft";

  if (interactiveTestModeOpen) {
    return (
      <WorkshopTestExperience
        graph={graph}
        environment={environment}
        workflowVersionLabel={workflowVersionLabel}
        initialViewMode={editorView}
        onExitTest={() => setInteractiveTestModeOpen(false)}
        onEditStationInWorkshop={(stationId) => {
          setInteractiveTestModeOpen(false);
          setSelectedStationId(stationId);
          if (editorView === "grid") {
            setGridWorkbenchExpanded(true);
          }
          setTimeout(() => scrollToStation(stationId), 80);
        }}
        onOpenReviewForActivation={() => {
          setInteractiveTestModeOpen(false);
          setReviewOpen(true);
        }}
        onSelectNav={(nav) => {
          setInteractiveTestModeOpen(false);
          requestGuardedLeave(() => onSelectNav(nav));
        }}
      />
    );
  }

  return (
    <div className="awp-stage">
      {/* Shared Phase 1 4K Twilight Factory Backdrop */}
      <div className="af-backdrop" aria-hidden="true" />
      <div className="af-backdrop-veil" aria-hidden="true" />

      <div className="af-bay-shell flex-1">
        {/* ═══ 1. HEADER (~100-110px) ═══ */}
        <header className="awp-header">
          <div className="af-title-block">
            <h1 className="awp-title-heading">Assembly Workshop</h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => requestGuardedLeave(onBackToFactoryFloor)}
              className="af-navy-btn px-4 py-2 text-sm"
            >
              <ArrowLeft className="w-4 h-4 text-[#ebd094]" />
              <span>Factory Floor</span>
            </button>

            <button
              type="button"
              disabled={!environment.canEdit || saveDraftMutation.isPending}
              onClick={() => void handleSaveDraft()}
              className="af-navy-btn px-4 py-2 text-sm"
            >
              {saveDraftMutation.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin text-[#ebd094]" />
              ) : (
                <Save className="w-4 h-4 text-[#ebd094]" />
              )}
              <span>Save draft</span>
            </button>

            <button
              type="button"
              disabled={!environment.canEdit}
              onClick={() => setReviewOpen(true)}
              className="af-brass-btn px-5 py-2.5 text-sm"
            >
              <CornerRivets small />
              <span>Review &amp; activate</span>
            </button>
          </div>
        </header>

        {/* ═══ 2. PRIMARY NAVIGATION RAIL (~60-70px) ═══ */}
        <nav className="af-nav-rail" aria-label="Automation Factory sections">
          {NAV_TABS.map((tab, idx) => {
            const isActive = tab.id === "workshop";
            return (
              <React.Fragment key={tab.id}>
                <button
                  type="button"
                  onClick={() => {
                    if (isActive) return;
                    requestGuardedLeave(() => onSelectNav(tab.id));
                  }}
                  aria-current={isActive ? "page" : undefined}
                  className={`af-nav-item ${isActive ? "is-active" : ""}`}
                >
                  {isActive && <CornerRivets small />}
                  <span>{tab.label}</span>
                </button>
                {idx < NAV_TABS.length - 1 && (
                  <span className="af-nav-divider" aria-hidden="true" />
                )}
              </React.Fragment>
            );
          })}
        </nav>

        {/* ═══ 3. WORKFLOW IDENTIFICATION RAIL (~55-65px) ═══ */}
        <div className="awp-id-rail">
          {/* Left: Editable Name + Status Pill + Undo/Redo */}
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            {editingTitle ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const clean = titleDraft.trim();
                  if (clean) {
                    commitGraphChange({ ...graph, name: clean });
                  }
                  setEditingTitle(false);
                }}
                className="flex items-center gap-1.5"
              >
                <input
                  type="text"
                  autoFocus
                  value={titleDraft}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  className="bg-[#051024] border border-[#d4b064] rounded px-2.5 py-1 text-sm text-[#f8f2e4] outline-none w-56"
                  aria-label="Edit automation name"
                />
                <button
                  type="submit"
                  className="awp-rail-btn is-active py-1 px-2"
                  aria-label="Save automation name"
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setEditingTitle(false)}
                  className="awp-rail-btn py-1 px-2"
                  aria-label="Cancel rename"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </form>
            ) : (
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="awp-workflow-title truncate max-w-[260px] sm:max-w-[340px]">
                  {graph.name}
                </span>
                {environment.canEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      setTitleDraft(graph.name);
                      setEditingTitle(true);
                    }}
                    className="p-1 rounded text-[#c5d2e6] hover:text-[#f8e4b0] hover:bg-[#163056] cursor-pointer"
                    title="Edit automation name"
                    aria-label="Edit automation name"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}

            <span className="w-px h-5 bg-[#c5a059]/35 hidden sm:inline-block" aria-hidden="true" />

            <span className="awp-draft-pill">
              <JeweledPilotLight color={pilotColor} size={18} />
              <span>{statusPillLabel}</span>
            </span>

            {/* Undo & Redo Controls in Conveyor View (Grid View embeds them in "Build on the grid" bar!) */}
            {editorView === "conveyor" && (
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  disabled={undoStack.length === 0}
                  onClick={handleUndo}
                  className="awp-rail-btn px-2 py-1"
                  title="Undo (Ctrl+Z)"
                  aria-label="Undo"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={redoStack.length === 0}
                  onClick={handleRedo}
                  className="awp-rail-btn px-2 py-1"
                  title="Redo (Ctrl+Y)"
                  aria-label="Redo"
                >
                  <Redo2 className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Next Issue Jump Control (Section 24) */}
            {issues.length > 0 && (
              <button
                type="button"
                onClick={handleJumpToNextIssue}
                className="awp-rail-btn border-[#e5a835]/70 text-[#fae09e]"
                title="Jump directly to the next station needing attention"
              >
                <AlertTriangle className="w-3.5 h-3.5 text-[#f5b942]" />
                <span>Next issue ({issues.length})</span>
              </button>
            )}
          </div>

          {/* Right: Explain + Mini Map + Preferences + Signature Mechanical [Conveyor | Grid] Switcher Keys */}
          <div className="flex flex-wrap items-center gap-2 relative">
            {editorView === "conveyor" && (
              <button
                type="button"
                onClick={() => setQuickSearchOpen((v) => !v)}
                className={`awp-rail-btn ${quickSearchOpen ? "is-active" : ""}`}
                title="Find a station in this workflow"
              >
                <Search className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">Find</span>
              </button>
            )}

            {environment.canEdit && (
              <button
                type="button"
                onClick={() => setSaveAsTemplateOpen(true)}
                className="awp-rail-btn"
                data-workshop-save-as-template-btn="true"
                title="Save a sanitized reusable copy of this automation in My Company Blueprint Archive"
              >
                <Save className="w-3.5 h-3.5 text-[#ebd094]" />
                <span className="hidden xl:inline">Save as template</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setExplainOpen(true)}
              className="awp-rail-btn"
              data-explain-btn="true"
            >
              <Compass className="w-3.5 h-3.5 text-[#ebd094]" />
              <span>Explain my automation</span>
            </button>

            <button
              type="button"
              onClick={handleToggleMiniMap}
              className={`awp-rail-btn ${miniMapOpen ? "is-active" : ""}`}
              aria-pressed={miniMapOpen}
              data-minimap-toggle="true"
            >
              <MapIcon className="w-3.5 h-3.5" />
              <span>Mini Map</span>
            </button>

            {/* Compact Per-User Editor Preferences Popover (Section 18) */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setPrefsPopoverOpen((v) => !v)}
                className={`awp-rail-btn px-2 ${prefsPopoverOpen ? "is-active" : ""}`}
                title="Personal Workshop preferences (Default editor view)"
                aria-label="Workshop editor preferences"
                data-prefs-toggle="true"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
              </button>
              {prefsPopoverOpen && (
                <div
                  className="absolute right-0 top-10 z-40 w-64 rounded-lg bg-[#08172f] border border-[#c8a258]/80 shadow-2xl p-3 space-y-2.5 text-xs text-[#efe7d8]"
                  role="dialog"
                  aria-label="Personal Workshop preferences"
                >
                  <div className="flex items-center justify-between border-b border-[#c8a258]/30 pb-1.5">
                    <span className="font-serif font-bold text-[#f3dc9f]">Your default editor</span>
                    <button
                      type="button"
                      onClick={() => setPrefsPopoverOpen(false)}
                      className="text-[#9eb4d1] hover:text-white cursor-pointer"
                      aria-label="Close preferences"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    {(
                      [
                        { id: "conveyor", label: "Conveyor View (default)" },
                        { id: "grid", label: "Grid View" },
                        { id: "remember", label: "Remember my last view" },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setDefaultEditorPref(opt.id);
                          persistUserPrefs({ defaultEditor: opt.id });
                          toast.success(`Personal default editor set to "${opt.label}".`);
                          setPrefsPopoverOpen(false);
                        }}
                        className={`w-full text-left px-2.5 py-1.5 rounded flex items-center justify-between border cursor-pointer ${
                          defaultEditorPref === opt.id
                            ? "bg-[#1a3a66] border-[#d6b265] text-white font-semibold"
                            : "bg-[#0b1d38] border-[#24406a] text-[#d6e0ee] hover:border-[#c8a258]"
                        }`}
                      >
                        <span>{opt.label}</span>
                        {defaultEditorPref === opt.id && (
                          <Check className="w-3.5 h-3.5 text-[#f3dc9f]" />
                        )}
                      </button>
                    ))}
                  </div>
                  <p className="text-[10px] text-[#9eb4d1] leading-snug">
                    Saved privately for your account only — never changes how other teammates open workflows.
                  </p>
                </div>
              )}
            </div>

            {editorView === "conveyor" && (
              <button
                type="button"
                onClick={() => setIsConveyorExpanded((v) => !v)}
                className="awp-rail-btn px-2"
                title={isConveyorExpanded ? "Standard conveyor height" : "Expand conveyor height"}
                aria-label={isConveyorExpanded ? "Collapse conveyor height" : "Expand conveyor height"}
              >
                {isConveyorExpanded ? (
                  <Minimize2 className="w-3.5 h-3.5" />
                ) : (
                  <Maximize2 className="w-3.5 h-3.5" />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowReadableList((v) => !v)}
              className={`awp-rail-btn px-2 ${showReadableList ? "is-active" : ""}`}
              title="Toggle accessible readable step outline"
              aria-label="Toggle readable step list"
            >
              <List className="w-3.5 h-3.5" />
            </button>

            <span className="w-px h-5 bg-[#c5a059]/35 hidden sm:inline-block" aria-hidden="true" />

            {/* Signature Mechanical View Switcher Keys (matches approved reference `media_1797045734890_e595059e.jpg`!) */}
            <div
              className="awp-view-switcher"
              role="group"
              aria-label="Workflow editor viewing mode"
              data-view-switcher="true"
            >
              <button
                type="button"
                onClick={() => handleSwitchEditorView("conveyor")}
                aria-pressed={editorView === "conveyor"}
                data-editor-mode-btn="conveyor"
                className={`awp-view-key ${editorView === "conveyor" ? "is-active" : ""}`}
              >
                <ConveyorSwitchIcon />
                <span>Conveyor</span>
              </button>
              <button
                type="button"
                onClick={() => handleSwitchEditorView("grid")}
                aria-pressed={editorView === "grid"}
                data-editor-mode-btn="grid"
                className={`awp-view-key ${editorView === "grid" ? "is-active" : ""}`}
              >
                <GridSwitchIcon />
                <span>Grid</span>
              </button>
            </div>
          </div>
        </div>

        {/* Optional Location Breadcrumb + Quick Find Bar (appears cleanly on complex workflows or search) */}
        {(allStationsFlat.length > 4 || quickSearchOpen || showReadableList) && (
          <div className="px-6 py-1.5 bg-[#061226] border-b border-[#1c3357] flex flex-wrap items-center justify-between gap-2 text-xs text-[#b8c8df]">
            <div className="flex items-center gap-2 min-w-0 truncate">
              <span className="font-semibold text-[#ebd094] shrink-0">
                {hasAnyBranching && selectedMeta?.branchLabel
                  ? `Branch ${selectedMeta.branchLabel} · ${allStationsFlat.length} stations`
                  : `Step ${Math.max(1, allStationsFlat.findIndex((f) => f.station.id === selectedStation.id) + 1)} of ${allStationsFlat.length}`}
              </span>
              <span className="text-[#647b9c]">|</span>
              <span className="truncate">{selectedMeta?.breadcrumb.join(" → ")}</span>
            </div>

            {quickSearchOpen && (
              <div className="relative flex items-center gap-2">
                <input
                  type="text"
                  autoFocus
                  value={quickSearchQuery}
                  onChange={(e) => setQuickSearchQuery(e.target.value)}
                  placeholder="Jump to station, template, assignee..."
                  className="bg-[#030b1a] border border-[#c8a258]/60 rounded-full px-3 py-1 text-xs text-[#f6efe0] outline-none w-64"
                />
                {quickSearchMatches.length > 0 && (
                  <div className="absolute right-0 top-8 z-30 w-72 max-h-56 overflow-y-auto rounded-lg bg-[#08172f] border border-[#c8a258]/70 shadow-2xl p-1.5 space-y-1">
                    {quickSearchMatches.slice(0, 12).map((m) => (
                      <button
                        key={m.station.id}
                        type="button"
                        onClick={() => {
                          handleSelectAndCenterStation(m.station.id);
                          setQuickSearchOpen(false);
                          setQuickSearchQuery("");
                        }}
                        className="w-full text-left px-2.5 py-1.5 rounded hover:bg-[#17335c] text-xs text-[#f2eadb] cursor-pointer"
                      >
                        <div className="font-semibold truncate">{m.station.name}</div>
                        <div className="text-[10px] text-[#9eb4d1] truncate">
                          {m.breadcrumb.slice(1).join(" › ")}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Optional Accessible Readable Step Outline (Section 25) */}
        {showReadableList && (
          <div className="px-6 py-2.5 bg-[#07152b] border-b border-[#c8a258]/35 max-h-44 overflow-y-auto">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#ebd094] mb-1.5">
              Accessible Step Outline ({allStationsFlat.length} stations)
            </div>
            <div className="flex flex-wrap gap-1.5">
              {allStationsFlat.map((item, idx) => (
                <button
                  key={item.station.id}
                  type="button"
                  onClick={() => handleSelectAndCenterStation(item.station.id)}
                  className={`px-2.5 py-1 rounded text-xs border cursor-pointer ${
                    item.station.id === selectedStation.id
                      ? "bg-[#193b6b] border-[#7ce8ff] text-white font-bold"
                      : "bg-[#0b1d38] border-[#25406b] text-[#e1d8c5] hover:border-[#c8a258]"
                  }`}
                >
                  {idx + 1}. {item.branchLabel ? `[${item.branchLabel}] ` : ""}
                  {item.station.name}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* ═══ 4 & 5. DUAL EDITING EXPERIENCES: GRID VIEW vs. CONVEYOR VIEW (Single Authoritative Graph) ═══ */}
        {isLoadingWorkflow && workflowId ? (
          <div className="awp-conveyor-bay items-center justify-center py-20 text-[#d8ccb5] gap-3">
            <Loader2 className="w-7 h-7 animate-spin text-[#ebd094]" />
            <span className="text-sm">Loading automation into Assembly Workshop...</span>
          </div>
        ) : editorView === "grid" ? (
          <>
            <WorkshopGridCanvas
              graph={graph}
              issues={issues}
              selectedStationId={selectedStation.id}
              canEdit={environment.canEdit}
              canUndo={undoStack.length > 0}
              canRedo={redoStack.length > 0}
              zoom={gridZoom}
              snapToGrid={snapToGrid}
              autoFitSignal={gridAutoFitSignal}
              onZoomChange={(nextZ) => {
                setGridZoom(nextZ);
                persistUserPrefs({ zoomGrid: nextZ });
              }}
              onToggleSnapToGrid={() => {
                setSnapToGrid((prev) => {
                  const next = !prev;
                  persistUserPrefs({ snapToGrid: next });
                  return next;
                });
              }}
              onSelectStation={(id) => setSelectedStationId(id)}
              onUndo={handleUndo}
              onRedo={handleRedo}
              onInsertStation={handleGridInsertStation}
              onUpdateGridPositions={handleGridUpdatePositions}
              onAutoArrange={handleGridAutoArrange}
              onReconnectStations={handleGridReconnectStations}
              onDuplicateStation={handleDuplicateStation}
              onRemoveStation={handleRemoveStation}
              onQuickSelectTrigger={handleQuickSelectTrigger}
              onJumpToNextIssue={handleJumpToNextIssue}
              onAskCroftyHelp={() => setExplainOpen(true)}
              onOpenFullWorkbench={() => setGridWorkbenchExpanded((v) => !v)}
              onViewportMetricsChange={setGridViewportMetrics}
              viewportRef={gridViewportRef}
              miniMapDocked={
                miniMapOpen ? (
                  <WorkshopMiniMap
                    graph={graph}
                    issues={issues}
                    selectedStationId={selectedStation.id}
                    viewportMetrics={gridViewportMetrics}
                    zoom={gridZoom}
                    onZoomIn={() => {
                      const next = Math.min(1.5, Number((gridZoom + 0.12).toFixed(2)));
                      setGridZoom(next);
                      persistUserPrefs({ zoomGrid: next });
                    }}
                    onZoomOut={() => {
                      const next = Math.max(0.08, Number((gridZoom - 0.1).toFixed(2)));
                      setGridZoom(next);
                      persistUserPrefs({ zoomGrid: next });
                    }}
                    onZoomReset={() => setGridAutoFitSignal((s) => s + 1)}
                    onPanToNormalized={handleMiniMapPan}
                    onSelectAndCenterStation={handleSelectAndCenterStation}
                    onJumpToStart={() => handleSelectAndCenterStation(graph.trigger.id)}
                    onOpenFullMap={() => {
                      setGridAutoFitSignal((s) => s + 1);
                      handleToggleMiniMap();
                    }}
                    onCollapse={handleToggleMiniMap}
                  />
                ) : undefined
              }
            />

            {/* Optional On-Demand Shared Station Workbench Expansion in Grid View (Section 16 — 0 duplicated config forms!) */}
            {gridWorkbenchExpanded && (
              <div className="relative" data-grid-expanded-workbench="true">
                <div className="px-6 py-1.5 bg-[#0a1b36] border-y border-[#c8a258]/40 flex items-center justify-between text-xs text-[#ebd094]">
                  <span className="font-semibold">
                    Detailed Station Configuration — edits apply live to both Grid View &amp; Conveyor View
                  </span>
                  <button
                    type="button"
                    onClick={() => setGridWorkbenchExpanded(false)}
                    className="awp-rail-btn py-0.5 px-2.5 text-xs"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Hide detailed panel</span>
                  </button>
                </div>
                <WorkshopWorkbench
                  station={selectedStation}
                  canEdit={environment.canEdit}
                  canMoveEarlier={Boolean(selectedMeta && selectedMeta.indexInList > 0)}
                  canMoveLater={Boolean(
                    selectedMeta &&
                      selectedMeta.indexInList >= 0 &&
                      selectedMeta.indexInList < selectedMeta.siblingCount - 1
                  )}
                  stationIssues={selectedStationIssues}
                  environment={environment}
                  emailTemplates={emailTemplates}
                  smartFiles={smartFiles}
                  staffDirectory={staffDirectory}
                  activeInsertionTarget={activeInsertionTarget}
                  pendingToolboxCategory={pendingToolboxCategory}
                  isWorkbenchExpanded={true}
                  onToggleWorkbenchExpanded={() => setGridWorkbenchExpanded(false)}
                  onPickToolboxCategory={handlePickToolboxCategory}
                  onCancelInsertion={() => {
                    setActiveInsertionTarget(null);
                    setPendingToolboxCategory(null);
                  }}
                  onApplyStationChanges={handleApplyStationChanges}
                  onDuplicateStation={handleDuplicateStation}
                  onRemoveStation={handleRemoveStation}
                  onMoveStation={handleMoveStation}
                  onNavigateRepairHref={(href) => requestGuardedLeave(() => onNavigateRepairHref(href))}
                  onPendingDirtyChange={setWorkbenchHasPendingEdits}
                />
              </div>
            )}
          </>
        ) : (
          <>
            {/* 4. INTERACTIVE ASSEMBLY CONVEYOR (100% unobstructed even when Mini Map is open!) */}
            <WorkshopConveyorCanvas
              graph={graph}
              selectedStationId={selectedStation.id}
              activeInsertionTarget={activeInsertionTarget}
              pendingToolboxCategory={pendingToolboxCategory}
              issues={issues}
              zoom={zoom}
              isExpanded={isConveyorExpanded}
              canEdit={environment.canEdit}
              onSelectStation={(id) => {
                setSelectedStationId(id);
              }}
              onSelectInsertionTarget={handleSelectInsertionTarget}
              onQuickSelectTrigger={handleQuickSelectTrigger}
              onAskCroftyHelp={() => setExplainOpen(true)}
              onViewportMetricsChange={setViewportMetrics}
              viewportRef={viewportRef}
            />

            {/* Brushed Steel & Brass Counter Ledge */}
            <div className="awp-counter-ledge" aria-hidden="true" />

            {/* 5. LOWER ENGINEERING WORKBENCH (2-col when Mini Map closed; 3-col with Docked Mini Map when open!) */}
            <WorkshopWorkbench
              station={selectedStation}
              canEdit={environment.canEdit}
              canMoveEarlier={Boolean(selectedMeta && selectedMeta.indexInList > 0)}
              canMoveLater={Boolean(
                selectedMeta &&
                  selectedMeta.indexInList >= 0 &&
                  selectedMeta.indexInList < selectedMeta.siblingCount - 1
              )}
              stationIssues={selectedStationIssues}
              environment={environment}
              emailTemplates={emailTemplates}
              smartFiles={smartFiles}
              staffDirectory={staffDirectory}
              activeInsertionTarget={activeInsertionTarget}
              pendingToolboxCategory={pendingToolboxCategory}
              isWorkbenchExpanded={isWorkbenchExpanded}
              onToggleWorkbenchExpanded={() => setIsWorkbenchExpanded((v) => !v)}
              onPickToolboxCategory={handlePickToolboxCategory}
              onCancelInsertion={() => {
                setActiveInsertionTarget(null);
                setPendingToolboxCategory(null);
              }}
              onApplyStationChanges={handleApplyStationChanges}
              onDuplicateStation={handleDuplicateStation}
              onRemoveStation={handleRemoveStation}
              onMoveStation={handleMoveStation}
              onNavigateRepairHref={(href) => requestGuardedLeave(() => onNavigateRepairHref(href))}
              onPendingDirtyChange={setWorkbenchHasPendingEdits}
              miniMapSlot={
                miniMapOpen ? (
                  <WorkshopMiniMap
                    graph={graph}
                    issues={issues}
                    selectedStationId={selectedStation.id}
                    viewportMetrics={viewportMetrics}
                    zoom={zoom}
                    onZoomIn={() => {
                      const next = Math.min(1.25, Number((zoom + 0.1).toFixed(2)));
                      setZoom(next);
                      persistUserPrefs({ zoomConveyor: next });
                    }}
                    onZoomOut={() => {
                      const next = Math.max(0.65, Number((zoom - 0.1).toFixed(2)));
                      setZoom(next);
                      persistUserPrefs({ zoomConveyor: next });
                    }}
                    onZoomReset={() => {
                      setZoom(1);
                      persistUserPrefs({ zoomConveyor: 1 });
                    }}
                    onPanToNormalized={handleMiniMapPan}
                    onSelectAndCenterStation={handleSelectAndCenterStation}
                    onJumpToStart={() => handleSelectAndCenterStation(graph.trigger.id)}
                    onOpenFullMap={() => handleSwitchEditorView("grid", { autoFitGrid: true })}
                    onCollapse={handleToggleMiniMap}
                  />
                ) : undefined
              }
            />
          </>
        )}

        {/* 6. BOTTOM TESTING & STATUS RAIL (~75-90px) — always visible in BOTH Conveyor View & Grid View! */}
        <footer className="awp-footer-rail">
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="text-[#e8e0cf] font-medium">{footerStatusText}</span>
            <span className="text-[#5e7394]" aria-hidden="true">·</span>
            <span
              className={`text-xs font-semibold ${
                saveState === "error"
                  ? "text-rose-400"
                  : saveState === "unsaved"
                    ? "text-[#f6cc68]"
                    : "text-[#9cb4d4]"
              }`}
              data-save-status={saveState}
            >
              {saveStateLabel[saveState]}
            </span>

            {isPublished && hasUnpublishedDraft && environment.canEdit && (
              <button
                type="button"
                onClick={() => void handleDiscardUnpublishedDraft()}
                disabled={discardDraftMutation.isPending}
                className="inline-flex items-center gap-1 text-xs text-[#f5b942] hover:underline cursor-pointer ml-1"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Discard draft changes</span>
              </button>
            )}
          </div>

          {/* Physical 4K Machined Brass Mechanical Testing Lever + Test automation plate */}
          <button
            type="button"
            onClick={handlePullTestLever}
            className={`awp-test-lever-group ${leverPulled ? "is-pulled" : ""}`}
            aria-label="Pull mechanical lever to safely test automation in dry-run mode"
            data-test-lever="true"
          >
            <img
              src="/images/automations/workshop/test-lever.png"
              alt=""
              aria-hidden="true"
              className="awp-test-lever-img"
              draggable={false}
            />
            <span className="af-brass-btn px-5 py-2.5 text-sm">
              <CornerRivets small />
              <span>Test automation</span>
            </span>
          </button>
        </footer>
      </div>

      {/* ═══ OVERLAYS & INTERACTIVE WAYPOINT DOCUMENT HOLDERS ═══ */}

      <CroftyExplainAutomationModal
        open={explainOpen}
        onOpenChange={setExplainOpen}
        graph={graph}
        issues={issues}
        environment={environment}
        selectedStationId={selectedStation.id}
        editorView={editorView}
        onJumpToStation={handleSelectAndCenterStation}
      />

      <ReviewAndActivateModal
        open={reviewOpen}
        onOpenChange={setReviewOpen}
        graph={graph}
        issues={issues}
        environment={environment}
        isPublished={isPublished}
        hasUnpublishedDraft={hasUnpublishedDraft}
        isPublishing={publishMutation.isPending}
        onConfirmActivate={() => void handleConfirmPublish()}
        onJumpToStation={handleSelectAndCenterStation}
      />

      <SafeTestAutomationModal
        open={testModalOpen}
        onOpenChange={setTestModalOpen}
        graph={graph}
        savedAutomationId={persistedId}
        contacts={contactsList}
        isRunningDryRun={simulateMutation.isPending}
        dryRunLogs={dryRunLogs}
        dryRunSteps={dryRunSteps}
        onRunSafeDryRun={(cid) => void handleRunSafeDryRun(cid)}
      />

      <SaveAsTemplateModal
        open={saveAsTemplateOpen}
        onOpenChange={setSaveAsTemplateOpen}
        sourceAutomationId={persistedId ?? null}
        sourceName={graph.name}
        sourceDescription={graph.description}
        sourceGraph={graph}
        isSaving={saveAsTemplateMutation.isPending}
        onSubmit={async (payload) => {
          try {
            const res = await saveAsTemplateMutation.mutateAsync(payload);
            toast.success(
              `Saved "${res.template.name}" (v${res.template.version}) to My Company Blueprint Archive.`
            );
            return res;
          } catch (err: any) {
            toast.error(err?.message || "Failed to save company blueprint template.");
            return undefined;
          }
        }}
      />

      <UnsavedChangesGuardModal
        open={Boolean(pendingLeaveAction)}
        isSaving={saveDraftMutation.isPending}
        onStay={() => setPendingLeaveAction(null)}
        onDiscardAndLeave={() => {
          const fn = pendingLeaveAction;
          setPendingLeaveAction(null);
          setHasUnsavedLocalEdits(false);
          setWorkbenchHasPendingEdits(false);
          fn?.();
        }}
        onSaveAndLeave={async () => {
          const saved = await handleSaveDraft();
          if (saved) {
            const fn = pendingLeaveAction;
            setPendingLeaveAction(null);
            fn?.();
          }
        }}
      />
    </div>
  );
}
