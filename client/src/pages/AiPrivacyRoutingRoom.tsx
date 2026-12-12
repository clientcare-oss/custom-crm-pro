import React, { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import {
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Cpu,
  Loader2,
  PauseOctagon,
  Power,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import ScopedErrorBoundary from "@/components/ScopedErrorBoundary";
import { broadcastPageId } from "@/lib/pageIdRegistry";
import {
  type DataCategoryKey,
  type DataSharingRule,
  type FeatureRouteMode,
} from "@shared/aiFeatureRegistry";
import {
  buildSyntheticTransmissionPreview,
  computePolicyDiff,
  computePolicyGaugeMetrics,
  type CompanyAiPolicy,
  type CompanyOperatingMode,
  type EitherPreference,
} from "@shared/aiPrivacyPolicy";
import { CompanyModeSelector } from "@/components/settings/ai-privacy/CompanyModeSelector";
import { CompanyPolicyGauge } from "@/components/settings/ai-privacy/CompanyPolicyGauge";
import { FeatureRoutingBank } from "@/components/settings/ai-privacy/FeatureRoutingBank";
import { RoutingEquipmentBay } from "@/components/settings/ai-privacy/RoutingEquipmentBay";
import { InspectionDesk } from "@/components/settings/ai-privacy/InspectionDesk";
import { PayloadPreviewModal } from "@/components/settings/ai-privacy/PayloadPreviewModal";
import { ReviewChangesModal } from "@/components/settings/ai-privacy/ReviewChangesModal";
import { ProvidersModelsModal } from "@/components/settings/ai-privacy/ProvidersModelsModal";
import {
  ActivityDiagnosticsDrawer,
  type DiagnosticsTabKey,
} from "@/components/settings/ai-privacy/ActivityDiagnosticsDrawer";
import "@/styles/aiPrivacyRoutingRoom.css";

function RoutingRoomInner() {
  const [selectedCompanyId, setSelectedCompanyId] = useState<string | undefined>(undefined);
  const [jurisdictionCode, setJurisdictionCode] = useState("GA");
  const [selectedFeatureId, setSelectedFeatureId] = useState("records_review");
  const [activeRouteFilter, setActiveRouteFilter] = useState<FeatureRouteMode | "all">("all");
  const [draftPolicy, setDraftPolicy] = useState<CompanyAiPolicy | null>(null);

  // Modals & Drawer states
  const [payloadPreviewOpen, setPayloadPreviewOpen] = useState(false);
  const [reviewChangesOpen, setReviewChangesOpen] = useState(false);
  const [providersModalOpen, setProvidersModalOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<DiagnosticsTabKey>("usage");
  const [showPowerMenu, setShowPowerMenu] = useState(false);

  useEffect(() => {
    broadcastPageId({
      id: "PG-024-AIP",
      name: "Settings → AI & Data Privacy",
      category: "Settings",
      description: "Multi-tenant AI & Data Privacy Routing Room, local worker management, and diagnostics",
    });
  }, []);

  const stateQuery = trpc.aiPrivacy.getRoutingRoomState.useQuery(
    { companyId: selectedCompanyId, jurisdictionCode },
    { retry: 1 }
  );

  const utils = trpc.useUtils();
  const savePolicyMut = trpc.aiPrivacy.saveCompanyPolicy.useMutation();
  const restoreVersionMut = trpc.aiPrivacy.restorePolicyVersion.useMutation();
  const emergencyPauseMut = trpc.aiPrivacy.emergencyPause.useMutation();
  const testLocalWorkerMut = trpc.aiPrivacy.testLocalWorkerConnection.useMutation();
  const upsertProviderMut = trpc.aiPrivacy.upsertProviderConfig.useMutation();
  const testProviderMut = trpc.aiPrivacy.testProviderConnection.useMutation();
  const registerWorkerMut = trpc.aiPrivacy.registerLocalWorker.useMutation();
  const updateWorkerMut = trpc.aiPrivacy.updateLocalWorker.useMutation();
  const addRestrictionMut = trpc.aiPrivacy.addCaseOrUserRestriction.useMutation();
  const removeRestrictionMut = trpc.aiPrivacy.removeCaseOrUserRestriction.useMutation();

  const savedPolicy = stateQuery.data?.policy ?? null;

  // Hydrate working draft when server policy version or selected company changes
  useEffect(() => {
    if (savedPolicy) {
      setDraftPolicy(structuredClone(savedPolicy));
    }
  }, [savedPolicy?.companyId, savedPolicy?.version, savedPolicy?.updatedAt]);

  const activePolicy = draftPolicy ?? savedPolicy;
  const safeguards = stateQuery.data?.platformSafeguards;
  const providers = stateQuery.data?.providers ?? [];
  const workers = stateQuery.data?.workers ?? [];
  const onlineWorkers = workers.filter((w) => w.status === "online");
  const pausedWorkers = workers.filter((w) => w.status === "paused");
  const localWorkerOnline = onlineWorkers.length > 0;

  const liveGaugeMetrics = useMemo(() => {
    if (!activePolicy) return null;
    return computePolicyGaugeMetrics(activePolicy, safeguards);
  }, [activePolicy, safeguards]);

  const liveDiff = useMemo(() => {
    if (!savedPolicy || !activePolicy) return null;
    return computePolicyDiff(
      savedPolicy,
      activePolicy,
      stateQuery.data?.queuedJobsCount ?? 0,
      localWorkerOnline
    );
  }, [savedPolicy, activePolicy, stateQuery.data?.queuedJobsCount, localWorkerOnline]);

  const syntheticPayloadPreview = useMemo(() => {
    if (!activePolicy) return null;
    return buildSyntheticTransmissionPreview(selectedFeatureId, activePolicy, providers);
  }, [selectedFeatureId, activePolicy, providers]);

  const updateDraft = (updater: (prev: CompanyAiPolicy) => CompanyAiPolicy) => {
    setDraftPolicy((prev) => {
      const base = prev ?? savedPolicy;
      return base ? updater(structuredClone(base)) : null;
    });
  };

  const handleChangeOperatingMode = (mode: CompanyOperatingMode) => {
    updateDraft((p) => ({
      ...p,
      operatingMode: mode,
      allowAutomaticCloudFallback: mode === "on_device_only" ? false : p.allowAutomaticCloudFallback,
    }));
  };

  const handleChangeFeatureRoute = (featureId: string, mode: FeatureRouteMode) => {
    updateDraft((p) => ({
      ...p,
      operatingMode: "choose_by_feature",
      featureRoutes: {
        ...p.featureRoutes,
        [featureId]: mode,
      },
    }));
  };

  const handleChangeDataRule = (
    featureId: string,
    category: DataCategoryKey,
    rule: DataSharingRule
  ) => {
    updateDraft((p) => ({
      ...p,
      featureDataRules: {
        ...p.featureDataRules,
        [featureId]: {
          ...(p.featureDataRules[featureId] || {}),
          [category]: rule,
        },
      },
    }));
  };

  const executeSavePolicy = async (opts: {
    confirmExternalExposureExpansion: boolean;
    changeNote: string;
  }) => {
    if (!activePolicy || !savedPolicy) return;
    try {
      const res = await savePolicyMut.mutateAsync({
        companyId: activePolicy.companyId,
        expectedVersion: savedPolicy.version,
        operatingMode: activePolicy.operatingMode,
        aiEnabled: activePolicy.aiEnabled,
        emergencyPaused: activePolicy.emergencyPaused,
        emergencyPauseReason: activePolicy.emergencyPauseReason,
        strictFullyLocalSyncBlock: activePolicy.strictFullyLocalSyncBlock,
        storageResidencyMode: activePolicy.storageResidencyMode,
        eitherPreference: activePolicy.eitherPreference,
        allowAutomaticCloudFallback: activePolicy.allowAutomaticCloudFallback,
        featureRoutes: activePolicy.featureRoutes,
        featureDataRules: activePolicy.featureDataRules as Record<
          string,
          Record<string, DataSharingRule>
        >,
        retentionDays: activePolicy.retentionDays,
        retentionPolicyMode: activePolicy.retentionPolicyMode,
        budgetConfig: activePolicy.budgetConfig,
        confirmExternalExposureExpansion: opts.confirmExternalExposureExpansion,
        changeNote: opts.changeNote || undefined,
      });
      setDraftPolicy(structuredClone(res.policy));
      setReviewChangesOpen(false);
      toast.success(`Saved company policy v${res.policy.version} for ${res.policy.companyName}`);
      await stateQuery.refetch();
    } catch (err: any) {
      toast.error(err?.message || "Could not save company AI policy.");
    }
  };

  const handlePrimarySaveClick = () => {
    if (!liveDiff?.hasAnyChange) {
      toast.info("All changes are already saved.");
      return;
    }
    if (liveDiff.requiresExplicitConfirmation) {
      setReviewChangesOpen(true);
      return;
    }
    void executeSavePolicy({ confirmExternalExposureExpansion: false, changeNote: "" });
  };

  const handleTestConnection = async () => {
    try {
      const res = await testLocalWorkerMut.mutateAsync({
        companyId: activePolicy?.companyId,
      });
      if (res.connected) {
        toast.success(res.summary);
      } else {
        toast.warning(res.summary);
      }
      await stateQuery.refetch();
    } catch (err: any) {
      toast.error(err?.message || "Connection test failed.");
    }
  };

  const handleEmergencyPauseToggle = async () => {
    if (!activePolicy) return;
    const nextPaused = !activePolicy.emergencyPaused;
    try {
      const res = await emergencyPauseMut.mutateAsync({
        companyId: activePolicy.companyId,
        paused: nextPaused,
        reason: nextPaused ? "Emergency pause triggered from Routing Room" : undefined,
      });
      toast[nextPaused ? "warning" : "success"](res.inFlightNotice);
      setShowPowerMenu(false);
      await stateQuery.refetch();
    } catch (err: any) {
      toast.error(err?.message || "Emergency pause update failed.");
    }
  };

  const handleExportAudit = async (format: "json" | "csv") => {
    try {
      const res = await utils.aiPrivacy.exportAuditHistory.fetch({
        companyId: activePolicy?.companyId,
        format,
      });
      const blob = new Blob([res.content], { type: res.mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = res.filename;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(`Exported ${res.filename} (zero credentials or student PII)`);
    } catch (err: any) {
      toast.error(err?.message || "Failed to export audit log.");
    }
  };

  if (stateQuery.isLoading) {
    return (
      <div className="ai-routing-room-viewport flex items-center justify-center">
        <div className="ai-routing-room-backdrop" />
        <div className="relative z-10 flex flex-col items-center gap-3 p-8 rounded-lg bg-[#08172D]/90 border border-[#C5A059]/45">
          <Loader2 className="w-7 h-7 animate-spin text-[#DFBE77]" />
          <span
            className="text-[#F5DF9F] text-base"
            style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
          >
            Loading AI &amp; Data Privacy Routing Room...
          </span>
        </div>
      </div>
    );
  }

  if (stateQuery.error || !stateQuery.data || !activePolicy || !safeguards || !liveGaugeMetrics) {
    return (
      <div className="ai-routing-room-viewport flex items-center justify-center p-6">
        <div className="ai-routing-room-backdrop" />
        <div className="relative z-10 max-w-md w-full p-6 rounded-lg bg-[#08172D]/95 border border-[#C5A059]/55 text-center space-y-3">
          <ShieldCheck className="w-9 h-9 text-[#DFBE77] mx-auto" />
          <h1
            className="text-xl text-[#F5DF9F] font-semibold"
            style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
          >
            Company Administrator Access Required
          </h1>
          <p className="text-xs text-[#D5C9AE] leading-relaxed">
            {stateQuery.error?.message ||
              "AI & Data Privacy routing controls are restricted to authorized company administrators."}
          </p>
          <Link
            href="/settings"
            className="ai-navy-btn inline-flex items-center gap-1.5 px-4 py-2 rounded text-xs"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Back to Settings</span>
          </Link>
        </div>
      </div>
    );
  }

  const workerPillState = activePolicy.emergencyPaused
    ? "paused"
    : localWorkerOnline
    ? "online"
    : pausedWorkers.length > 0
    ? "paused"
    : "offline";

  const workerPillLabel = activePolicy.emergencyPaused
    ? "Emergency AI pause"
    : localWorkerOnline
    ? "Local worker online"
    : pausedWorkers.length > 0
    ? "Local worker paused"
    : "Local worker offline";

  const warningBadgeCount =
    stateQuery.data.diagnostics.policyCheckScore.warnings +
    stateQuery.data.diagnostics.policyCheckScore.critical;

  return (
    <div className="ai-routing-room-viewport" data-testid="ai-privacy-routing-room">
      {/* 4K Architectural Midnight-Navy Room Backdrop (ivy, books, banker's lamp left; city window right) */}
      <div className="ai-routing-room-backdrop" aria-hidden="true" />

      <div className="ai-routing-room-stage">
        {/* TOP HEADER ROW (No mockup logo — raised champagne-gold serif title left, worker status + controls right) */}
        <header className="flex flex-wrap items-center justify-between gap-3 pt-0.5 pb-0.5">
          <div className="flex items-end gap-3 min-w-0">
            <Link
              href="/settings"
              className="mb-1.5 inline-flex items-center gap-0.5 text-xs text-[#D7C7A3] hover:text-[#FFF3CF] transition-colors shrink-0"
              data-testid="back-to-settings-link"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Settings</span>
            </Link>
            <div className="min-w-0">
              <h1 className="ai-routing-title">AI &amp; Data Privacy</h1>
              <div className="ai-routing-title-rule" />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Platform Owner Company Switcher (multi-tenant isolation) */}
            {stateQuery.data.orgContext.isPlatformOwner &&
              stateQuery.data.companies.length > 1 && (
                <select
                  aria-label="Select organization"
                  value={activePolicy.companyId}
                  onChange={(e) => setSelectedCompanyId(e.target.value)}
                  className="px-2.5 py-1.5 rounded bg-[#08172D] border border-[#C5A059]/50 text-xs text-[#F5EAD6]"
                  data-testid="company-tenant-switcher"
                >
                  {stateQuery.data.companies.map((c) => (
                    <option key={c.companyId} value={c.companyId}>
                      {c.displayName}
                    </option>
                  ))}
                </select>
              )}

            {/* Live Local Worker Status Pill */}
            <button
              type="button"
              data-state={workerPillState}
              data-testid="local-worker-status-pill"
              onClick={() => {
                setDrawerTab("workers");
                setDrawerOpen(true);
              }}
              className="ai-worker-pill cursor-pointer"
              title="Inspect or register company local processing workers"
            >
              <span className="ai-worker-led" aria-hidden="true" />
              <span>{workerPillLabel}</span>
            </button>

            {/* Test Connection Button */}
            <button
              type="button"
              onClick={() => void handleTestConnection()}
              disabled={testLocalWorkerMut.isPending}
              data-testid="test-connection-btn"
              className="ai-navy-btn px-4 py-1.5 rounded-md text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer"
              style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
            >
              {testLocalWorkerMut.isPending && (
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#DFBE77]" />
              )}
              <span>Test connection</span>
            </button>

            {/* Compact Secondary Trigger: Providers & Models */}
            <button
              type="button"
              onClick={() => setProvidersModalOpen(true)}
              data-testid="open-providers-models-btn"
              title="Manage authorized AI providers, encrypted credentials, and models"
              className="ai-navy-btn px-2.5 py-1.5 rounded-md text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#DFBE77]" />
              <span className="hidden sm:inline">Providers</span>
            </button>

            {/* Compact Power / Emergency Controls Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowPowerMenu((v) => !v)}
                data-testid="ai-power-controls-btn"
                title="Company AI Disable & Emergency Pause controls"
                className={`px-2.5 py-1.5 rounded-md text-xs inline-flex items-center gap-1 cursor-pointer border transition-colors ${
                  activePolicy.emergencyPaused || !activePolicy.aiEnabled
                    ? "bg-[#3B1414] border-[#EF6C57]/80 text-[#FFD8D0]"
                    : "ai-navy-btn"
                }`}
              >
                <Power className="w-3.5 h-3.5" />
              </button>
              {showPowerMenu && (
                <div
                  className="absolute right-0 mt-1.5 w-64 rounded-md bg-[#08172D] border border-[#C5A059]/65 shadow-2xl p-2 z-40 space-y-1.5 text-xs"
                  data-testid="ai-power-menu"
                >
                  <button
                    type="button"
                    onClick={() => void handleEmergencyPauseToggle()}
                    data-testid="emergency-pause-toggle-btn"
                    className="w-full text-left px-3 py-2 rounded bg-[#2F1313] hover:bg-[#441A1A] border border-[#E05A47]/55 text-[#FFE0D9] flex items-center gap-2"
                  >
                    <PauseOctagon className="w-4 h-4 text-[#FF7A66] shrink-0" />
                    <div>
                      <div className="font-semibold">
                        {activePolicy.emergencyPaused ? "Resume from Emergency Pause" : "Emergency Pause AI Now"}
                      </div>
                      <div className="text-[10px] text-[#E6B8B0]">
                        Immediately halts all new &amp; queued company AI jobs
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      updateDraft((p) => ({ ...p, aiEnabled: !p.aiEnabled }));
                      setShowPowerMenu(false);
                    }}
                    data-testid="company-disable-ai-btn"
                    className="w-full text-left px-3 py-2 rounded bg-[#0D213D] hover:bg-[#153156] border border-[#C5A059]/35 text-[#F5EAD6] flex items-center gap-2"
                  >
                    <Cpu className="w-4 h-4 text-[#DFBE77] shrink-0" />
                    <div>
                      <div className="font-semibold">
                        {activePolicy.aiEnabled ? "Disable AI Company-Wide" : "Re-Enable AI Company-Wide"}
                      </div>
                      <div className="text-[10px] text-[#B8C4D4]">
                        Non-AI CRM workflows continue normally (save to apply)
                      </div>
                    </div>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* 3-POSITION COMPANY MODE SELECTOR */}
        <CompanyModeSelector
          policy={activePolicy}
          selectedFeatureIsEither={activePolicy.featureRoutes[selectedFeatureId] === "either"}
          onChangeOperatingMode={handleChangeOperatingMode}
          onToggleStrictLocalSync={(strict) =>
            updateDraft((p) => ({ ...p, strictFullyLocalSyncBlock: strict }))
          }
          onChangeEitherPreference={(pref: EitherPreference) =>
            updateDraft((p) => ({ ...p, eitherPreference: pref }))
          }
          onToggleAutoFallback={(allow) =>
            updateDraft((p) => ({ ...p, allowAutomaticCloudFallback: allow }))
          }
        />

        {/* MAIN 3-COLUMN ARCHITECTURAL CABINET BAY */}
        <section className="ai-cabinet-bay" aria-label="AI Routing Control Bay">
          <div className="ai-cabinet-col">
            <CompanyPolicyGauge
              metrics={liveGaugeMetrics}
              usage={stateQuery.data.usage}
              hasPendingChanges={Boolean(liveDiff?.hasAnyChange)}
              activeRouteFilter={activeRouteFilter}
              onSelectRouteFilter={setActiveRouteFilter}
            />
          </div>

          <div className="ai-cabinet-col">
            <FeatureRoutingBank
              policy={activePolicy}
              safeguards={safeguards}
              selectedFeatureId={selectedFeatureId}
              activeRouteFilter={activeRouteFilter}
              localWorkerOnline={localWorkerOnline}
              onSelectFeature={setSelectedFeatureId}
              onChangeFeatureRoute={handleChangeFeatureRoute}
              onClearRouteFilter={() => setActiveRouteFilter("all")}
            />
          </div>

          <div className="ai-cabinet-col p-0">
            <RoutingEquipmentBay
              policy={activePolicy}
              safeguards={safeguards}
              selectedFeatureId={selectedFeatureId}
              localWorkerOnline={localWorkerOnline}
              onChangeFeatureRoute={handleChangeFeatureRoute}
            />
          </div>
        </section>

        {/* SLOPED WARM-IVORY LOWER INSPECTION DESK */}
        <InspectionDesk
          policy={activePolicy}
          safeguards={safeguards}
          selectedFeatureId={selectedFeatureId}
          onChangeDataRule={handleChangeDataRule}
          onOpenPayloadPreview={() => setPayloadPreviewOpen(true)}
        />

        {/* BOTTOM ACTION FOOTER BAR */}
        <footer className="ai-routing-footer">
          <button
            type="button"
            onClick={() => setDrawerOpen((v) => !v)}
            data-testid="activity-diagnostics-toggle-btn"
            aria-expanded={drawerOpen}
            className="inline-flex items-center gap-2 text-[#F3E6C6] hover:text-[#FFF8E4] text-sm font-medium cursor-pointer transition-colors"
            style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
          >
            <span>Activity &amp; diagnostics</span>
            {warningBadgeCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-[#3A280E] border border-[#DFBE77]/50 text-[#F7DC94] text-[10px] font-sans font-semibold">
                {warningBadgeCount}
              </span>
            )}
            {drawerOpen ? (
              <ChevronUp className="w-4 h-4 text-[#DFBE77]" />
            ) : (
              <ChevronDown className="w-4 h-4 text-[#DFBE77]" />
            )}
          </button>

          <div className="flex flex-wrap items-center gap-3">
            <span className="hidden sm:block h-5 w-px bg-[#C5A059]/35" aria-hidden="true" />
            <button
              type="button"
              onClick={() => setReviewChangesOpen(true)}
              data-testid="review-changes-btn"
              className="ai-navy-btn px-5 py-2 rounded-md text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
              style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
            >
              <span>Review changes</span>
              {liveDiff?.hasAnyChange && (
                <span className="w-2 h-2 rounded-full bg-[#DFBE77]" title="Pending draft edits" />
              )}
            </button>
            <button
              type="button"
              onClick={handlePrimarySaveClick}
              disabled={savePolicyMut.isPending}
              data-testid="save-company-policy-btn"
              className="ai-brass-btn px-6 py-2 rounded-md text-sm cursor-pointer"
            >
              {savePolicyMut.isPending ? "Saving..." : "Save company policy"}
            </button>
          </div>
        </footer>

        {/* MECHANICAL LOWER DIAGNOSTICS & ADMINISTRATION DRAWER */}
        <ActivityDiagnosticsDrawer
          open={drawerOpen}
          activeTab={drawerTab}
          onSelectTab={setDrawerTab}
          onClose={() => setDrawerOpen(false)}
          policy={activePolicy}
          usage={stateQuery.data.usage}
          diagnostics={stateQuery.data.diagnostics}
          history={stateQuery.data.history}
          workers={workers}
          caseOverrides={stateQuery.data.caseOverrides}
          assistanceRequests={stateQuery.data.assistanceRequests}
          jurisdictionCode={jurisdictionCode}
          onChangeJurisdiction={setJurisdictionCode}
          onExportAudit={handleExportAudit}
          onRestoreVersion={async (targetVersion) => {
            try {
              const res = await restoreVersionMut.mutateAsync({
                companyId: activePolicy.companyId,
                targetVersion,
                expectedVersion: savedPolicy!.version,
                confirmExternalExposureExpansion: true,
              });
              setDraftPolicy(structuredClone(res.policy));
              toast.success(`Restored policy baseline from v${targetVersion} as v${res.policy.version}`);
              await stateQuery.refetch();
            } catch (err: any) {
              toast.error(err?.message || "Could not restore policy version.");
            }
          }}
          onRegisterWorker={async (input) => {
            const res = await registerWorkerMut.mutateAsync({
              companyId: activePolicy.companyId,
              ...input,
            });
            toast.success(`Registered local processor "${res.worker.deviceName}"`);
            await stateQuery.refetch();
            return res;
          }}
          onUpdateWorkerStatus={async (workerId, status) => {
            await updateWorkerMut.mutateAsync({
              companyId: activePolicy.companyId,
              workerId,
              status,
            });
            toast.success(`Local processor marked ${status}`);
            await stateQuery.refetch();
          }}
          onUpdateDraftPolicy={updateDraft}
          onAddRestriction={async (input) => {
            await addRestrictionMut.mutateAsync({
              companyId: activePolicy.companyId,
              ...input,
            });
            toast.success("Monotonic case privacy restriction added");
            await stateQuery.refetch();
          }}
          onRemoveRestriction={async (id) => {
            await removeRestrictionMut.mutateAsync({
              companyId: activePolicy.companyId,
              restrictionId: id,
            });
            toast.success("Case restriction removed");
            await stateQuery.refetch();
          }}
        />
      </div>

      {/* MODALS */}
      <PayloadPreviewModal
        open={payloadPreviewOpen}
        preview={syntheticPayloadPreview}
        onClose={() => setPayloadPreviewOpen(false)}
      />

      <ReviewChangesModal
        open={reviewChangesOpen}
        diff={liveDiff}
        companyName={activePolicy.companyName}
        currentVersion={savedPolicy!.version}
        isSaving={savePolicyMut.isPending}
        onClose={() => setReviewChangesOpen(false)}
        onDiscardChanges={() => {
          if (savedPolicy) setDraftPolicy(structuredClone(savedPolicy));
          toast.info("Pending draft changes discarded.");
        }}
        onConfirmSave={(opts) => void executeSavePolicy(opts)}
      />

      <ProvidersModelsModal
        open={providersModalOpen}
        providers={providers}
        onClose={() => setProvidersModalOpen(false)}
        onSaveProvider={async (input) => {
          await upsertProviderMut.mutateAsync({
            companyId: activePolicy.companyId,
            ...input,
          });
          toast.success("Provider configuration updated");
          await stateQuery.refetch();
        }}
        onTestProvider={async (providerId) => {
          const res = await testProviderMut.mutateAsync({
            companyId: activePolicy.companyId,
            providerId,
          });
          toast[res.ok ? "success" : "warning"](res.message);
          await stateQuery.refetch();
        }}
      />
    </div>
  );
}

export default function AiPrivacyRoutingRoom() {
  return (
    <ScopedErrorBoundary moduleName="AI & Data Privacy Routing Room">
      <RoutingRoomInner />
    </ScopedErrorBoundary>
  );
}
