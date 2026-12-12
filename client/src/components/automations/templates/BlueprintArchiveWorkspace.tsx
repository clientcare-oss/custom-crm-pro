/**
 * client/src/components/automations/templates/BlueprintArchiveWorkspace.tsx
 *
 * Phase 5 — Automation Factory: Automation Templates ("The Blueprint Archive" · PG-013-TPL)
 * Authoritative Visual Reference: media_1797047606180_3d2f1edf.jpg
 *
 * Features:
 *  - Raised champagne-gold serif `Automation Templates` header + `Search templates` + `★ Favorites`
 *  - Shared 5-tab Automation Factory navigation rail (`Templates` active brushed-brass nameplate)
 *  - Left Illuminated Blueprint Storage Cabinet (`Blueprint archive` + `All categories ▼` + Collection chips +
 *    shared `WaypointPositionIndicator` + 6 4K navy cylindrical tubes with brass end caps & live ivory plates +
 *    Previous / Next pagination & accurate counts)
 *  - Signature Mechanical Selection (~420ms): brass pointer glides to selected tube, tube pulls forward with
 *    restrained cool-blue glow, blueprint retracts & unrolls cleanly between 4K top & bottom brass rollers,
 *    inspection lamp illuminates, and rapid-click race protection prevents mismatched state
 *  - Right Mechanical Drafting Table: live read-only Phase 2 flowchart + physical clipped ivory
 *    `Before you use this` requirements sheet dynamically evaluated against real company connections & AI policy
 *  - Permanent Lower Action Ledge: `Creates a draft. Nothing runs until you activate it.` +
 *    `Preview test` (reuses Phase 3 isolated simulation!) + brushed-brass `Use template` (duplicate protection +
 *    independent inactive draft creation in Assembly Workshop!)
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  FolderPlus,
  History,
  Info,
  Loader2,
  Maximize2,
  Pencil,
  Play,
  Search,
  Sparkles,
  Star,
  X,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import { broadcastPageId } from "@/lib/pageIdRegistry";
import type {
  BlueprintArchiveEnrichedTemplate,
  BlueprintCollectionKey,
  BlueprintDuplicateCheckResult,
  SaveAutomationAsTemplateInput,
  TemplateVersionDiffSummary,
} from "@shared/automationBlueprintTemplatesTypes";
import { flattenAllStations } from "@shared/automationWorkshopGraph";
import {
  WaypointPositionIndicator,
  useWaypointPositionTracker,
} from "@/components/ui/WaypointPositionIndicator";
import { CornerRivets } from "../factory-floor/FactoryHardwarePrimitives";
import type { FactoryNavSection } from "../factory-floor/FactoryFloorWorkspace";
import { WorkshopTestExperience } from "../workshop/testing/WorkshopTestExperience";
import { BlueprintFlowchartPreview } from "./BlueprintFlowchartPreview";
import {
  BlueprintExplainModal,
  ExpandedBlueprintModal,
} from "./BlueprintExpandedAndExplainModals";
import {
  DuplicateInstallAndDraftModal,
  ManageBlueprintCategoriesModal,
  SaveAsTemplateModal,
  TemplateVersionHistoryModal,
} from "./BlueprintLifecycleModals";
import "@/styles/automationTemplates.css";

const ARCHIVE_SESSION_KEY = "waypoint_af_blueprint_archive_state_v1";

interface PersistedArchiveUiState {
  collection: BlueprintCollectionKey;
  category: string;
  search: string;
  favoritesOnly: boolean;
  page: number;
  selectedTemplateId: string | null;
}

function loadArchiveSessionState(): PersistedArchiveUiState {
  try {
    if (typeof window === "undefined") {
      return {
        collection: "all",
        category: "All categories",
        search: "",
        favoritesOnly: false,
        page: 1,
        selectedTemplateId: "tpl-meeting-link-reminder",
      };
    }
    const raw = window.sessionStorage.getItem(ARCHIVE_SESSION_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedArchiveUiState>;
      return {
        collection: parsed.collection || "all",
        category: parsed.category || "All categories",
        search: parsed.search || "",
        favoritesOnly: Boolean(parsed.favoritesOnly),
        page: Number(parsed.page) || 1,
        selectedTemplateId: parsed.selectedTemplateId ?? "tpl-meeting-link-reminder",
      };
    }
  } catch {}
  return {
    collection: "all",
    category: "All categories",
    search: "",
    favoritesOnly: false,
    page: 1,
    selectedTemplateId: "tpl-meeting-link-reminder",
  };
}

const NAV_TABS: Array<{ id: FactoryNavSection; label: string }> = [
  { id: "factory-floor", label: "Factory Floor" },
  { id: "workshop", label: "Assembly Workshop" },
  { id: "activity", label: "Activity & Diagnostics" },
  { id: "templates", label: "Templates" },
  { id: "settings", label: "Settings & Safeguards" },
];

const COLLECTION_PILLS: Array<{ key: BlueprintCollectionKey; label: string }> = [
  { key: "all", label: "All" },
  { key: "platform", label: "Platform" },
  { key: "company", label: "My Company" },
  { key: "getting_started", label: "Getting Started" },
  { key: "recently_used", label: "Recently Used" },
  { key: "crofty_recommended", label: "Crofty" },
];

export interface BlueprintArchiveWorkspaceProps {
  onSelectNav: (nav: FactoryNavSection) => void;
  onOpenWorkshopDraft: (automationId: number, preferredView?: "conveyor" | "grid") => void;
  onNavigateHref: (href: string) => void;
  onOpenSuggestAutomation?: () => void;
}

export function BlueprintArchiveWorkspace({
  onSelectNav,
  onOpenWorkshopDraft,
  onNavigateHref,
}: BlueprintArchiveWorkspaceProps) {
  const initialUi = useMemo(() => loadArchiveSessionState(), []);
  const [collection, setCollection] = useState<BlueprintCollectionKey>(initialUi.collection);
  const [category, setCategory] = useState<string>(initialUi.category);
  const [search, setSearch] = useState<string>(initialUi.search);
  const [favoritesOnly, setFavoritesOnly] = useState<boolean>(initialUi.favoritesOnly);
  const [page, setPage] = useState<number>(initialUi.page);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(
    initialUi.selectedTemplateId
  );

  // Mechanical retract/unroll animation state with monotonic sequence token (prevents rapid-click mismatch!)
  const [displayedTemplate, setDisplayedTemplate] =
    useState<BlueprintArchiveEnrichedTemplate | null>(null);
  const [rollPhase, setRollPhase] = useState<"idle" | "retracting" | "unrolling">("idle");
  const selectionSeqRef = useRef<number>(0);
  const retractTimerRef = useRef<number | null>(null);
  const unrollTimerRef = useRef<number | null>(null);

  // Requirements expansion + modals + Phase 3 inline Preview Test state
  const [showAllRequirements, setShowAllRequirements] = useState(false);
  const [expandedOpen, setExpandedOpen] = useState(false);
  const [explainOpen, setExplainOpen] = useState(false);
  const [versionModalOpen, setVersionModalOpen] = useState(false);
  const [categoriesModalOpen, setCategoriesModalOpen] = useState(false);
  const [reviseModalOpen, setReviseModalOpen] = useState(false);
  const [draftModalOpen, setDraftModalOpen] = useState(false);
  const [duplicateCheck, setDuplicateCheck] = useState<BlueprintDuplicateCheckResult | null>(null);
  const [versionDiff, setVersionDiff] = useState<TemplateVersionDiffSummary | null>(null);
  const [compareAutoId, setCompareAutoId] = useState<number | null>(null);
  const [previewTestTemplate, setPreviewTestTemplate] =
    useState<BlueprintArchiveEnrichedTemplate | null>(null);

  // Refs for shared CRM-wide WaypointPositionIndicator on the Blueprint Storage Cabinet
  const tubeListRef = useRef<HTMLDivElement | null>(null);
  const cabinetRailRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    broadcastPageId({
      id: "PG-013-TPL",
      name: "Automation Factory → Automation Templates",
      category: "Automation",
      description:
        "Blueprint Archive cabinet, live mechanical drafting table, dynamic requirements sheet, safe Preview Test, and company blueprint versioning",
    });
  }, []);

  // Persist user's archive filters & selection in sessionStorage for seamless return
  useEffect(() => {
    try {
      if (typeof window !== "undefined") {
        const nextState: PersistedArchiveUiState = {
          collection,
          category,
          search,
          favoritesOnly,
          page,
          selectedTemplateId,
        };
        window.sessionStorage.setItem(ARCHIVE_SESSION_KEY, JSON.stringify(nextState));
      }
    } catch {}
  }, [collection, category, search, favoritesOnly, page, selectedTemplateId]);

  const {
    data: snapshot,
    isLoading,
    refetch,
  } = trpc.automations.blueprintArchiveSnapshot.useQuery(
    {
      collection,
      category,
      search,
      favoritesOnly,
      page,
      pageSize: 6,
    },
    {
      placeholderData: (prev) => prev,
    }
  );

  const { data: workshopCtx } = trpc.automations.workshopContext.useQuery();

  const toggleFavMutation = trpc.automations.blueprintToggleFavorite.useMutation({
    onSuccess: () => {
      void refetch();
    },
    onError: (err) => toast.error(err.message || "Could not update favorite."),
  });

  const updatePrefsMutation = trpc.automations.blueprintUpdatePreferences.useMutation();
  const checkDupMutation = trpc.automations.blueprintCheckDuplicate.useMutation();
  const installDraftMutation = trpc.automations.blueprintInstallDraft.useMutation();
  const saveTemplateMutation = trpc.automations.blueprintSaveAsTemplate.useMutation();
  const manageCategoryMutation = trpc.automations.blueprintManageCategory.useMutation();
  const applyVersionMutation = trpc.automations.blueprintApplyVersionUpdate.useMutation();

  const { data: compareQueryData } = trpc.automations.blueprintCompareVersion.useQuery(
    {
      templateId: displayedTemplate?.id || "",
      automationId: compareAutoId || 0,
    },
    {
      enabled: Boolean(versionModalOpen && displayedTemplate?.id && compareAutoId),
    }
  );

  useEffect(() => {
    if (compareQueryData) {
      setVersionDiff(compareQueryData);
    }
  }, [compareQueryData]);

  const visibleTemplates = snapshot?.templates || [];

  // Keep selected template synced with current visible page cleanly
  const activeTemplate = useMemo(() => {
    if (visibleTemplates.length === 0) return null;
    if (selectedTemplateId) {
      const match = visibleTemplates.find((t) => t.id === selectedTemplateId);
      if (match) return match;
    }
    // Prefer Meeting link reminder on page 1 if present; otherwise first visible tube
    return (
      visibleTemplates.find((t) => t.id === "tpl-meeting-link-reminder") ||
      visibleTemplates[0]
    );
  }, [visibleTemplates, selectedTemplateId]);

  useEffect(() => {
    if (activeTemplate && activeTemplate.id !== selectedTemplateId) {
      setSelectedTemplateId(activeTemplate.id);
    }
  }, [activeTemplate?.id]);

  // Signature Mechanical Retract → Unroll Transition (Section 10 · ~420ms, race-safe, reduced-motion aware)
  useEffect(() => {
    if (!activeTemplate) {
      setDisplayedTemplate(null);
      return;
    }

    // Same template updated in-place (e.g., favorited): refresh immediately without rolling paper
    if (displayedTemplate && displayedTemplate.id === activeTemplate.id) {
      setDisplayedTemplate(activeTemplate);
      return;
    }

    // First mount: display immediately without artificial delay
    if (!displayedTemplate) {
      setDisplayedTemplate(activeTemplate);
      return;
    }

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

    if (retractTimerRef.current) window.clearTimeout(retractTimerRef.current);
    if (unrollTimerRef.current) window.clearTimeout(unrollTimerRef.current);

    const seq = ++selectionSeqRef.current;

    if (prefersReduced) {
      setDisplayedTemplate(activeTemplate);
      setRollPhase("idle");
      setShowAllRequirements(false);
      return;
    }

    setRollPhase("retracting");
    retractTimerRef.current = window.setTimeout(() => {
      if (selectionSeqRef.current !== seq) return;
      setDisplayedTemplate(activeTemplate);
      setShowAllRequirements(false);
      setRollPhase("unrolling");
      unrollTimerRef.current = window.setTimeout(() => {
        if (selectionSeqRef.current !== seq) return;
        setRollPhase("idle");
      }, 260);
    }, 170);

    return () => {
      if (retractTimerRef.current) window.clearTimeout(retractTimerRef.current);
      if (unrollTimerRef.current) window.clearTimeout(unrollTimerRef.current);
    };
  }, [activeTemplate]);

  // Shared Phase 4 WaypointPositionIndicator tracking the selected blueprint tube
  const {
    y: tubePointerY,
    visible: tubePointerVisible,
    instant: tubePointerInstant,
    recalculate: recalculateTubePointer,
  } = useWaypointPositionTracker({
    containerRef: tubeListRef,
    railRef: cabinetRailRef,
    activeTargetId: activeTemplate?.id || null,
    targetAttribute: "data-blueprint-tube-id",
    padding: 20,
  });

  const visibleTubeOrderKey = visibleTemplates.map((t) => t.id).join("|");
  useEffect(() => {
    const raf = requestAnimationFrame(() => recalculateTubePointer(false));
    return () => cancelAnimationFrame(raf);
  }, [visibleTubeOrderKey, recalculateTubePointer]);

  const handleSelectTube = useCallback(
    (tpl: BlueprintArchiveEnrichedTemplate) => {
      setSelectedTemplateId(tpl.id);
      updatePrefsMutation.mutate({ recordViewedTemplateId: tpl.id });
    },
    [updatePrefsMutation]
  );

  // Keyboard up/down navigation across tubes inside the cabinet
  const handleCabinetKeyDown = (e: React.KeyboardEvent) => {
    if (visibleTemplates.length === 0) return;
    const idx = visibleTemplates.findIndex((t) => t.id === activeTemplate?.id);
    if (e.key === "ArrowDown") {
      e.preventDefault();
      const next = visibleTemplates[(idx + 1) % visibleTemplates.length];
      if (next) handleSelectTube(next);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      const prev =
        visibleTemplates[(idx - 1 + visibleTemplates.length) % visibleTemplates.length];
      if (prev) handleSelectTube(prev);
    }
  };

  const handleTriggerUseTemplate = async (targetTpl?: BlueprintArchiveEnrichedTemplate | null) => {
    const tpl = targetTpl || displayedTemplate || activeTemplate;
    if (!tpl) return;
    if (snapshot && !snapshot.canEdit) {
      toast.error("You have view-only access to Automations and cannot create drafts.");
      return;
    }
    try {
      const dup = await checkDupMutation.mutateAsync({ templateId: tpl.id });
      setDuplicateCheck(dup);
      setDraftModalOpen(true);
    } catch (err: any) {
      toast.error(err?.message || "Unable to prepare draft from template.");
    }
  };

  const handleConfirmInstallDraft = async (customName?: string) => {
    const tpl = displayedTemplate || activeTemplate;
    if (!tpl) return;
    try {
      const res = await installDraftMutation.mutateAsync({
        templateId: tpl.id,
        customName,
      });
      setDraftModalOpen(false);
      setPreviewTestTemplate(null);
      toast.success(
        `Draft "${res.automation.name}" created from ${tpl.name} (v${res.originTemplateVersion}). Nothing runs until you activate it.`
      );
      onOpenWorkshopDraft(res.automation.id, res.preferredWorkshopView);
    } catch (err: any) {
      toast.error(err?.message || "Failed to create draft automation.");
    }
  };

  const handleReviseCompanyTemplate = async (payload: SaveAutomationAsTemplateInput) => {
    try {
      const res = await saveTemplateMutation.mutateAsync(payload);
      toast.success(`Published "${res.template.name}" v${res.template.version}.`);
      await refetch();
      return res;
    } catch (err: any) {
      toast.error(err?.message || "Failed to publish template revision.");
      return undefined;
    }
  };

  // ── PHASE 3 ISOLATED PREVIEW TEST EXPERIENCE (Section 15) ──────────────────
  if (previewTestTemplate) {
    const fallbackEnv = workshopCtx?.environment || {
      emailConfigured: false,
      emailSender: null,
      smsConfigured: false,
      calendarConnected: true,
      aiEnabled: snapshot?.aiPolicyMode !== "off",
      aiMode: snapshot?.aiPolicyMode || "hybrid",
      localAiWorkersOnline: 0,
      canEdit: snapshot?.canEdit ?? true,
      knownEmailTemplateIds: [],
      knownSmartFileIds: [],
    };
    return (
      <WorkshopTestExperience
        graph={previewTestTemplate.graph}
        environment={fallbackEnv}
        workflowVersionLabel={`Blueprint Preview · ${previewTestTemplate.name} (v${previewTestTemplate.version})`}
        initialViewMode={snapshot?.preferences.preferredWorkshopView || "conveyor"}
        onExitTest={() => setPreviewTestTemplate(null)}
        onEditStationInWorkshop={() => {
          const tpl = previewTestTemplate;
          setPreviewTestTemplate(null);
          void handleTriggerUseTemplate(tpl);
        }}
        onOpenReviewForActivation={() => {
          const tpl = previewTestTemplate;
          setPreviewTestTemplate(null);
          void handleTriggerUseTemplate(tpl);
        }}
        onSelectNav={(nav) => {
          setPreviewTestTemplate(null);
          onSelectNav(nav);
        }}
        templatePreviewContext={{
          templateName: previewTestTemplate.name,
          onReturnToBlueprint: () => setPreviewTestTemplate(null),
          onReviewRequirements: () => {
            setPreviewTestTemplate(null);
            setShowAllRequirements(true);
          },
          onUseTemplate: () => {
            const tpl = previewTestTemplate;
            setPreviewTestTemplate(null);
            void handleTriggerUseTemplate(tpl);
          },
        }}
      />
    );
  }

  const totalMatching = snapshot?.totalMatching ?? 0;
  const pageSize = snapshot?.pageSize ?? 6;
  const rangeStart = totalMatching === 0 ? 0 : (page - 1) * pageSize + 1;
  const rangeEnd = Math.min(totalMatching, page * pageSize);

  const reqItems = displayedTemplate?.requirements.items || [];
  const visibleReqItems = showAllRequirements ? reqItems : reqItems.slice(0, 3);
  const hiddenReqCount = Math.max(0, reqItems.length - visibleReqItems.length);
  const stationCount = displayedTemplate
    ? flattenAllStations(displayedTemplate.graph).length + 1
    : 0;

  return (
    <div className="atp-stage" data-blueprint-archive-page="true">
      <div className="atp-backdrop" aria-hidden="true" />
      <div className="atp-backdrop-veil" aria-hidden="true" />

      <div className="atp-shell">
        {/* ═══ 1. PAGE HEADER (~92px) ═══ */}
        <header className="atp-header">
          <div className="atp-title-wrap">
            <h1 className="atp-title">Automation Templates</h1>
            <div className="atp-title-underline" aria-hidden="true" />
          </div>

          <div className="atp-header-controls">
            <div className="atp-search-box">
              <Search className="atp-search-icon" aria-hidden="true" />
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search templates"
                aria-label="Search templates"
                data-blueprint-search-input="true"
                className="atp-search-input"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setPage(1);
                  }}
                  aria-label="Clear template search"
                  className="absolute right-2.5 text-[#b6c8e0] hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setFavoritesOnly((v) => !v);
                setPage(1);
              }}
              aria-pressed={favoritesOnly}
              data-blueprint-favorites-toggle="true"
              className={`atp-favorites-pill ${favoritesOnly ? "is-active" : ""}`}
            >
              <Star
                className="w-4 h-4"
                fill={favoritesOnly ? "currentColor" : "currentColor"}
                style={{ color: favoritesOnly ? "#0b1629" : "#f1d385" }}
              />
              <span>Favorites</span>
              {(snapshot?.collectionCounts.favorites ?? 0) > 0 && (
                <span className="text-xs opacity-85">
                  ({snapshot?.collectionCounts.favorites})
                </span>
              )}
            </button>
          </div>
        </header>

        {/* ═══ 2. SHARED AUTOMATION FACTORY NAVIGATION RAIL ═══ */}
        <nav className="atp-nav-rail" aria-label="Automation Factory sections">
          {NAV_TABS.map((tab, idx) => {
            const isActive = tab.id === "templates";
            return (
              <React.Fragment key={tab.id}>
                <button
                  type="button"
                  onClick={() => {
                    if (!isActive) onSelectNav(tab.id);
                  }}
                  aria-current={isActive ? "page" : undefined}
                  className={`atp-nav-tab ${isActive ? "is-active" : ""}`}
                >
                  {tab.label}
                </button>
                {idx < NAV_TABS.length - 1 && (
                  <span className="atp-nav-divider" aria-hidden="true" />
                )}
              </React.Fragment>
            );
          })}
        </nav>

        {/* ═══ 3. MAIN ARCHIVE WORKSPACE: CABINET (35%) + DRAFTING TABLE (65%) ═══ */}
        <div className="atp-main-grid">
          {/* LEFT: ILLUMINATED BLUEPRINT STORAGE CABINET */}
          <section
            className="atp-cabinet"
            aria-label="Blueprint storage archive"
            data-blueprint-cabinet="true"
            onKeyDown={handleCabinetKeyDown}
          >
            <CornerRivets small />

            <div className="atp-cabinet-header">
              <h2 className="atp-cabinet-title">Blueprint archive</h2>
              <div className="flex items-center gap-1.5">
                <select
                  value={category}
                  onChange={(e) => {
                    const nextCat = e.target.value;
                    setCategory(nextCat);
                    setPage(1);
                    updatePrefsMutation.mutate({ lastSelectedCategory: nextCat });
                  }}
                  aria-label="Filter templates by category"
                  data-blueprint-category-select="true"
                  className="atp-category-select"
                >
                  <option value="All categories">All categories</option>
                  {(snapshot?.categories || []).map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
                {snapshot?.canManageCategories && (
                  <button
                    type="button"
                    onClick={() => setCategoriesModalOpen(true)}
                    title="Manage company categories"
                    aria-label="Manage company categories"
                    className="h-[33px] w-[33px] rounded-md bg-[#06142b] border border-[#ceaa63]/45 text-[#e6c982] hover:border-[#f4d992] inline-flex items-center justify-center shrink-0"
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Compact Template Collections Strip (Section 8) */}
            <div
              className="atp-collection-strip"
              role="tablist"
              aria-label="Blueprint collections"
            >
              {COLLECTION_PILLS.map((pill) => {
                if (pill.key === "crofty_recommended" && snapshot && !snapshot.aiRecommendationsEnabled) {
                  return null;
                }
                const count = snapshot?.collectionCounts[pill.key] ?? 0;
                const active = collection === pill.key && !favoritesOnly;
                return (
                  <button
                    key={pill.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    data-blueprint-collection={pill.key}
                    onClick={() => {
                      setFavoritesOnly(false);
                      setCollection(pill.key);
                      setPage(1);
                      updatePrefsMutation.mutate({ lastSelectedCollection: pill.key });
                    }}
                    className={`atp-collection-chip ${active ? "is-active" : ""}`}
                  >
                    {pill.key === "crofty_recommended" && <Sparkles className="w-3 h-3" />}
                    <span>{pill.label}</span>
                    <span className="atp-collection-count">{count}</span>
                  </button>
                );
              })}
            </div>

            {/* Illuminated Recessed Storage Bay + Shared Brass WaypointPositionIndicator + 6 Tubes */}
            <div className="atp-cabinet-bay">
              <div className="atp-cabinet-lights" aria-hidden="true">
                <span className="atp-cabinet-lamp-dot" />
                <span className="atp-cabinet-lamp-dot" />
                <span className="atp-cabinet-lamp-dot" />
              </div>

              <div className="atp-rail-host" ref={cabinetRailRef}>
                <WaypointPositionIndicator
                  y={tubePointerY}
                  visible={tubePointerVisible && visibleTemplates.length > 0}
                  size="standard"
                  trackingMode="selected_row"
                  railVariant="brass-rod"
                  showCarriage={true}
                  instant={tubePointerInstant}
                  activeTargetId={activeTemplate?.id || null}
                  offsetX={-2}
                  className="h-full w-full"
                  data-testid="blueprint-cabinet-position-indicator"
                />
              </div>

              <div className="atp-tube-list" ref={tubeListRef}>
                {isLoading && visibleTemplates.length === 0 ? (
                  <div className="flex flex-col items-center justify-center flex-1 gap-2 text-sm text-[#c6d3e6]">
                    <Loader2 className="w-5 h-5 animate-spin text-[#e5c171]" />
                    <span>Loading Blueprint Archive...</span>
                  </div>
                ) : visibleTemplates.length === 0 ? (
                  <div className="flex flex-col items-center justify-center flex-1 text-center px-4 gap-2 text-sm text-[#c6d3e6]">
                    <p className="m-0 font-serif text-base text-[#f5ebda]">
                      No blueprints match your current filter.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSearch("");
                        setCategory("All categories");
                        setCollection("all");
                        setFavoritesOnly(false);
                        setPage(1);
                      }}
                      className="atp-pager-btn mt-1"
                    >
                      Reset filters
                    </button>
                  </div>
                ) : (
                  visibleTemplates.map((tpl) => {
                    const isSelected = tpl.id === activeTemplate?.id;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => handleSelectTube(tpl)}
                        aria-pressed={isSelected}
                        data-blueprint-tube-id={tpl.id}
                        data-blueprint-owner={tpl.ownerType}
                        className={`atp-tube-row ${isSelected ? "is-selected" : ""}`}
                      >
                        <img
                          src="/images/automations/templates/blueprint-tube-navy.png"
                          alt=""
                          aria-hidden="true"
                          draggable={false}
                          className="atp-tube-img"
                        />
                        <span className="atp-tube-plate">
                          <span className="atp-tube-plate-pin atp-tube-plate-pin--tl" aria-hidden="true" />
                          <span className="atp-tube-plate-pin atp-tube-plate-pin--tr" aria-hidden="true" />
                          <span className="atp-tube-plate-pin atp-tube-plate-pin--bl" aria-hidden="true" />
                          <span className="atp-tube-plate-pin atp-tube-plate-pin--br" aria-hidden="true" />
                          {tpl.ownerType === "company" && (
                            <span className="atp-tube-company-dot">Co.</span>
                          )}
                          <span className="atp-tube-label">{tpl.tubeLabel}</span>
                          {tpl.isFavorite && (
                            <Star
                              className="w-3.5 h-3.5 atp-tube-fav-dot"
                              fill="currentColor"
                              aria-label="Favorited"
                            />
                          )}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Cabinet Pagination Footer (`1–6 of 24 | Previous | Next ▶`) */}
            <div className="atp-cabinet-footer">
              <span className="atp-cabinet-count" data-blueprint-count-label="true">
                {totalMatching === 0
                  ? "0 templates"
                  : `${rangeStart}–${rangeEnd} of ${totalMatching}`}
              </span>
              <div className="atp-pager-group">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="atp-pager-btn"
                  data-blueprint-prev-btn="true"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Previous</span>
                </button>
                <button
                  type="button"
                  disabled={page >= (snapshot?.totalPages || 1)}
                  onClick={() => setPage((p) => Math.min(snapshot?.totalPages || 1, p + 1))}
                  className="atp-pager-btn"
                  data-blueprint-next-btn="true"
                >
                  <span>Next</span>
                  <ChevronRight className="w-3.5 h-3.5 text-[#ebd08e]" />
                </button>
              </div>
            </div>
          </section>

          {/* RIGHT: MECHANICAL BLUEPRINT DRAFTING TABLE */}
          <section
            className="atp-drafting-stage"
            aria-label="Blueprint inspection table"
            data-blueprint-drafting-table="true"
          >
            {/* 4K Top Horizontal Brass Drafting Roller + Adjustable Inspection Lamp */}
            <div className="atp-top-roller-wrap" aria-hidden="true">
              <img
                src="/images/automations/templates/top-roller-lamp.png"
                alt=""
                draggable={false}
                className="atp-top-roller-img"
              />
            </div>

            {/* Unrolled Engineering Blueprint Paper */}
            <div className="atp-blueprint-frame">
              <div
                className={`atp-lamp-beam ${rollPhase !== "retracting" ? "is-illuminating" : ""}`}
                aria-hidden="true"
              />

              <div
                className={`atp-blueprint-paper ${
                  rollPhase === "retracting"
                    ? "is-retracting"
                    : rollPhase === "unrolling"
                      ? "is-unrolling"
                      : ""
                }`}
                data-blueprint-roll-phase={rollPhase}
                data-displayed-template-id={displayedTemplate?.id || ""}
              >
                {displayedTemplate ? (
                  <>
                    {/* Blueprint Header: Template Name + Favorite Star + Expand & Explain */}
                    <div className="atp-sheet-head">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="atp-sheet-title" data-blueprint-selected-title="true">
                            {displayedTemplate.name}
                          </h2>
                          {displayedTemplate.ownerType === "company" && (
                            <span className="px-2 py-0.5 rounded bg-[#d9b361] text-[#0b1629] text-[10px] font-extrabold uppercase tracking-wider">
                              My Company · v{displayedTemplate.version}
                            </span>
                          )}
                          {displayedTemplate.involvesCrofty && (
                            <span className="px-2 py-0.5 rounded border border-[#e3c173]/65 bg-[#091c3a] text-[#f4dd9e] text-[10px] font-bold inline-flex items-center gap-1">
                              <Sparkles className="w-3 h-3" />
                              <span>Crofty</span>
                            </span>
                          )}
                        </div>
                        <p className="atp-sheet-subtitle" data-blueprint-selected-desc="true">
                          {displayedTemplate.description}
                        </p>
                      </div>

                      <div className="atp-sheet-head-actions">
                        <button
                          type="button"
                          onClick={() => setExplainOpen(true)}
                          className="atp-blueprint-tool-btn"
                          data-blueprint-explain-btn="true"
                        >
                          <BookOpen className="w-3.5 h-3.5 text-[#ebd08e]" />
                          <span className="hidden sm:inline">Explain</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setExpandedOpen(true)}
                          className="atp-blueprint-tool-btn"
                          data-blueprint-expand-btn="true"
                        >
                          <Maximize2 className="w-3.5 h-3.5 text-[#ebd08e]" />
                          <span className="hidden sm:inline">
                            Expand blueprint{stationCount > 5 ? ` (${stationCount})` : ""}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            toggleFavMutation.mutate({ templateId: displayedTemplate.id })
                          }
                          aria-label={
                            displayedTemplate.isFavorite
                              ? "Remove from favorites"
                              : "Add to favorites"
                          }
                          aria-pressed={displayedTemplate.isFavorite}
                          data-blueprint-star-btn="true"
                          className={`atp-star-btn ${
                            displayedTemplate.isFavorite ? "is-favorited" : ""
                          }`}
                        >
                          <Star
                            className="w-4 h-4"
                            fill={displayedTemplate.isFavorite ? "currentColor" : "none"}
                          />
                        </button>
                      </div>
                    </div>

                    {/* Live, Read-Only Engineering Blueprint Flowchart (Phase 2 Layout Engine) */}
                    <div className="atp-flowchart-stage">
                      <BlueprintFlowchartPreview
                        graph={displayedTemplate.graph}
                        compact={true}
                        onSelectStation={() => setExpandedOpen(true)}
                      />
                    </div>

                    {/* Physical Clipped Ivory Requirements Sheet ("Before you use this" · Section 13) */}
                    <div
                      className="atp-requirements-wrap"
                      data-blueprint-requirements-sheet="true"
                    >
                      <img
                        src="/images/automations/templates/brass-clip.png"
                        alt=""
                        aria-hidden="true"
                        draggable={false}
                        className="atp-brass-clip atp-brass-clip--left"
                      />
                      <img
                        src="/images/automations/templates/brass-clip.png"
                        alt=""
                        aria-hidden="true"
                        draggable={false}
                        className="atp-brass-clip atp-brass-clip--right"
                      />

                      <div className="atp-requirements-paper">
                        <div className="atp-req-heading-row">
                          <span className="atp-req-rule" aria-hidden="true" />
                          <h3 className="atp-req-heading">Before you use this</h3>
                          <span className="atp-req-rule" aria-hidden="true" />
                        </div>

                        <div className="atp-req-list">
                          {visibleReqItems.map((item) => {
                            const isReady = item.status === "ready";
                            const hasAction = Boolean(item.actionHref && !isReady);
                            return (
                              <div
                                key={item.id}
                                className="atp-req-row"
                                data-requirement-label={item.label}
                                data-requirement-status={item.status}
                              >
                                <span className="atp-req-label">{item.label}</span>
                                <span className="atp-req-divider" aria-hidden="true" />
                                <div className="atp-req-status-cell">
                                  {hasAction ? (
                                    <button
                                      type="button"
                                      onClick={() => onNavigateHref(item.actionHref!)}
                                      className="atp-req-link"
                                    >
                                      <span>{item.statusText}</span>
                                      <ArrowUpRight className="w-3.5 h-3.5" />
                                    </button>
                                  ) : (
                                    <span className="inline-flex items-center gap-1.5">
                                      <span>{item.statusText}</span>
                                      {isReady && (
                                        <Check className="w-4 h-4 text-emerald-800 stroke-[2.6]" />
                                      )}
                                    </span>
                                  )}
                                  {showAllRequirements && (
                                    <span className="text-[11px] font-normal text-[#435674] hidden sm:inline truncate max-w-[210px]">
                                      {item.detail}
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {(hiddenReqCount > 0 || showAllRequirements) && reqItems.length > 3 && (
                          <div className="mt-2 pt-1.5 border-t border-[#1e3252]/15 flex items-center justify-between text-xs">
                            <span className="text-[#4a5c78]">
                              {displayedTemplate.requirements.summaryLine}
                            </span>
                            <button
                              type="button"
                              onClick={() => setShowAllRequirements((v) => !v)}
                              className="font-bold text-[#143a6e] hover:underline"
                            >
                              {showAllRequirements
                                ? "Show concise summary"
                                : `Inspect all ${reqItems.length} requirements`}
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="flex-1 flex items-center justify-center text-sm text-[#c7d7ee]">
                    Select a blueprint tube on the left to inspect its engineering schematic.
                  </div>
                )}
              </div>
            </div>

            {/* 4K Bottom Horizontal Brass Retention Roller */}
            <div className="atp-bottom-roller-wrap" aria-hidden="true">
              <img
                src="/images/automations/templates/bottom-roller.png"
                alt=""
                draggable={false}
                className="atp-bottom-roller-img"
              />
            </div>
          </section>
        </div>

        {/* ═══ 4. PERMANENT LOWER ACTION LEDGE (~68px) ═══ */}
        <footer className="atp-action-ledge">
          <div className="flex flex-wrap items-center gap-3">
            <div className="atp-ledge-note">
              <Info className="w-4 h-4 text-[#e8ca84] shrink-0" />
              <span>Creates a draft. Nothing runs until you activate it.</span>
            </div>

            {displayedTemplate && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setVersionDiff(null);
                    setCompareAutoId(null);
                    setVersionModalOpen(true);
                  }}
                  className="text-xs text-[#cbb88b] hover:text-[#fff3d2] inline-flex items-center gap-1 underline-offset-2 hover:underline"
                  data-blueprint-version-history-btn="true"
                >
                  <History className="w-3.5 h-3.5" />
                  <span>v{displayedTemplate.version} history</span>
                </button>

                {displayedTemplate.ownerType === "company" && snapshot?.canEdit && (
                  <button
                    type="button"
                    onClick={() => setReviseModalOpen(true)}
                    className="text-xs text-[#f2d68e] hover:text-white inline-flex items-center gap-1 underline-offset-2 hover:underline"
                  >
                    <Pencil className="w-3 h-3" />
                    <span>Publish new version</span>
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="atp-ledge-actions">
            <button
              type="button"
              disabled={!displayedTemplate}
              onClick={() => {
                if (displayedTemplate) setPreviewTestTemplate(displayedTemplate);
              }}
              className="atp-preview-test-btn"
              data-blueprint-preview-test-btn="true"
            >
              <Play className="w-3.5 h-3.5 text-[#ebd08e]" />
              <span>Preview test</span>
            </button>

            <button
              type="button"
              disabled={!displayedTemplate || checkDupMutation.isPending}
              onClick={() => void handleTriggerUseTemplate(displayedTemplate)}
              className="atp-use-template-btn"
              data-blueprint-use-template-btn="true"
            >
              {checkDupMutation.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Use template</span>
            </button>
          </div>
        </footer>
      </div>

      {/* ═══ PHASE 5 DOCUMENT HOLDER MODALS ═══ */}
      <ExpandedBlueprintModal
        open={expandedOpen}
        onOpenChange={setExpandedOpen}
        template={displayedTemplate}
        onPreviewTest={() => {
          if (displayedTemplate) setPreviewTestTemplate(displayedTemplate);
        }}
        onUseTemplate={() => void handleTriggerUseTemplate(displayedTemplate)}
      />

      <BlueprintExplainModal
        open={explainOpen}
        onOpenChange={setExplainOpen}
        template={displayedTemplate}
        aiEnabled={snapshot?.aiPolicyMode !== "off"}
      />

      <DuplicateInstallAndDraftModal
        open={draftModalOpen}
        onOpenChange={setDraftModalOpen}
        template={displayedTemplate}
        duplicateCheck={duplicateCheck}
        isInstalling={installDraftMutation.isPending}
        onOpenExistingAutomation={(autoId) =>
          onOpenWorkshopDraft(autoId, snapshot?.preferences.preferredWorkshopView)
        }
        onConfirmCreateDraft={(customName) => void handleConfirmInstallDraft(customName)}
      />

      <TemplateVersionHistoryModal
        open={versionModalOpen}
        onOpenChange={setVersionModalOpen}
        template={displayedTemplate}
        diffSummary={versionDiff}
        isApplying={applyVersionMutation.isPending}
        onRequestCompare={(autoId) => setCompareAutoId(autoId)}
        onConfirmApplyUpdate={async (autoId) => {
          if (!displayedTemplate) return;
          try {
            await applyVersionMutation.mutateAsync({
              templateId: displayedTemplate.id,
              automationId: autoId,
              confirmed: true,
            });
            toast.success("Workflow updated to the latest blueprint version.");
            setVersionModalOpen(false);
            void refetch();
          } catch (err: any) {
            toast.error(err?.message || "Failed to apply template update.");
          }
        }}
      />

      {displayedTemplate && displayedTemplate.ownerType === "company" && (
        <SaveAsTemplateModal
          open={reviseModalOpen}
          onOpenChange={setReviseModalOpen}
          sourceName={displayedTemplate.name}
          sourceDescription={displayedTemplate.description}
          sourceGraph={displayedTemplate.graph}
          categories={snapshot?.categories}
          reviseTemplate={{
            id: displayedTemplate.id,
            version: displayedTemplate.version,
            category: displayedTemplate.category,
          }}
          isSaving={saveTemplateMutation.isPending}
          onSubmit={handleReviseCompanyTemplate}
        />
      )}

      <ManageBlueprintCategoriesModal
        open={categoriesModalOpen}
        onOpenChange={setCategoriesModalOpen}
        customCategories={snapshot?.customCategories || []}
        isBusy={manageCategoryMutation.isPending}
        onAddCategory={async (categoryName) => {
          try {
            await manageCategoryMutation.mutateAsync({ action: "add", categoryName });
            toast.success(`Category "${categoryName}" added.`);
            void refetch();
          } catch (err: any) {
            toast.error(err?.message || "Could not add category.");
          }
        }}
        onRemoveCategory={async (categoryName) => {
          try {
            await manageCategoryMutation.mutateAsync({ action: "remove", categoryName });
            toast.success(`Category "${categoryName}" removed.`);
            void refetch();
          } catch (err: any) {
            toast.error(err?.message || "Could not remove category.");
          }
        }}
      />
    </div>
  );
}
