import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import {
  Archive,
  Bell,
  Building2,
  Calendar,
  CheckSquare,
  Compass,
  Copy,
  CreditCard,
  History,
  Layers,
  Lock,
  Monitor,
  Palette,
  Plug,
  Shield,
  Sliders,
  User,
  Users,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { ScopedErrorBoundary } from "@/components/ScopedErrorBoundary";
import {
  WaypointPositionIndicator,
  useWaypointPositionTracker,
} from "@/components/ui/WaypointPositionIndicator";
import { broadcastPageId, SETTINGS_SECTION_IDS, type PageIdInfo } from "@/lib/pageIdRegistry";
import { HqBusinessProfileFolder } from "./HqBusinessProfileFolder";
import { HqSecondaryDepartments } from "./HqSecondaryDepartments";
import { HqMySettingsFolder, HqPlatformAdminFolder } from "./HqMyAndPlatformFolders";
import { CompanyIdentityInspectorModal } from "./CompanyIdentityInspector";
import {
  Linked501c3SyncPreviewModal,
  SettingsReviewChangesModal,
  SettingsUnsavedChangesModal,
  SetupChecklistModal,
  UniversalSettingsSearch,
} from "./HqDialogs";
import { computeIdentityImpactReport } from "../../../../../shared/companyIdentityRegistry";
import type {
  BusinessProfileTabId,
  CompanyProfilePatch,
  HqCompanyDepartmentId,
  HqMySettingsSectionId,
  HqPlatformAdminSectionId,
  HqTierId,
  SettingsSearchEntry,
} from "../../../../../shared/companyHeadquartersTypes";
import { cn } from "@/lib/utils";
import "@/styles/companyHeadquarters.css";

interface DirectoryPlateItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

/** Exact 10 Company Settings Directory Plates from the approved Executive Headquarters reference */
const COMPANY_DIRECTORY_PLATES: readonly DirectoryPlateItem[] = [
  { id: "business_profile", label: "Business profile", icon: Building2 },
  { id: "team_access", label: "Team & access", icon: Users },
  { id: "scheduling", label: "Scheduling", icon: Calendar },
  { id: "payments_receipts", label: "Payments & receipts", icon: CreditCard },
  { id: "client_portal", label: "Client portal", icon: Monitor },
  { id: "branding", label: "Branding", icon: Layers },
  { id: "integrations", label: "Integrations", icon: Plug },
  { id: "ai_privacy", label: "AI & data privacy", icon: Shield },
  { id: "automations", label: "Automations", icon: Zap },
  { id: "advanced_tools", label: "Advanced tools", icon: Sliders },
];

const MY_SETTINGS_PLATES: readonly DirectoryPlateItem[] = [
  { id: "profile_account", label: "Profile & signature", icon: User },
  { id: "security_lock", label: "Security & lock", icon: Lock },
  { id: "availability", label: "My availability", icon: Calendar },
  { id: "crofty_workshop", label: "Crofty & workshop", icon: Compass },
  { id: "notifications", label: "Notifications", icon: Bell },
];

const PLATFORM_ADMIN_PLATES: readonly DirectoryPlateItem[] = [
  { id: "tenant_organizations", label: "Tenant organizations", icon: Building2 },
  { id: "platform_ai_defaults", label: "Platform AI safeguards", icon: Shield },
  { id: "design_tokens", label: "Design tokens", icon: Palette },
  { id: "archived_workspaces", label: "Archived workspaces", icon: Archive },
];

function resolveInitialNavFromUrl(): {
  tier: HqTierId;
  companyDept: HqCompanyDepartmentId;
  mySection: HqMySettingsSectionId;
  platformSection: HqPlatformAdminSectionId;
  bpTab: BusinessProfileTabId;
} {
  const defaults = {
    tier: "company_settings" as HqTierId,
    companyDept: "business_profile" as HqCompanyDepartmentId,
    mySection: "profile_account" as HqMySettingsSectionId,
    platformSection: "tenant_organizations" as HqPlatformAdminSectionId,
    bpTab: "contact" as BusinessProfileTabId,
  };
  if (typeof window === "undefined") return defaults;

  const path = (window.location.pathname || "").toLowerCase();
  const params = new URLSearchParams(window.location.search);
  const raw = (params.get("section") || params.get("tab") || "").toLowerCase();
  const tierParam = (params.get("tier") || "").toLowerCase();
  const subTabParam = (params.get("subtab") || "").toLowerCase();

  if (
    subTabParam === "contact" ||
    subTabParam === "address" ||
    subTabParam === "business_details" ||
    subTabParam === "logo"
  ) {
    defaults.bpTab = subTabParam;
  }

  if (tierParam === "my" || tierParam === "my_settings" || raw === "my-settings") {
    defaults.tier = "my_settings";
    return defaults;
  }
  if (
    path.includes("/settings/colors") ||
    path.includes("/settings/tokens") ||
    raw === "colors" ||
    raw === "tokens" ||
    raw === "palette"
  ) {
    defaults.tier = "platform_admin";
    defaults.platformSection = "design_tokens";
    return defaults;
  }
  if (
    path.includes("/settings/archived") ||
    path.includes("/settings/legacy") ||
    raw === "archived" ||
    raw === "archived-pages" ||
    raw === "legacy"
  ) {
    defaults.tier = "platform_admin";
    defaults.platformSection = "archived_workspaces";
    return defaults;
  }
  if (path.includes("/settings/receipts") || raw === "receipts" || raw === "receipt" || raw === "payments_receipts") {
    defaults.companyDept = "payments_receipts";
    return defaults;
  }
  if (path.includes("/settings/portal") || raw === "portal" || raw === "client-portal" || raw === "client_portal") {
    defaults.companyDept = "client_portal";
    return defaults;
  }
  if (path.includes("/settings/import") || raw === "import" || raw === "crm-import" || raw === "advanced_tools") {
    defaults.companyDept = "advanced_tools";
    return defaults;
  }
  if (path.includes("/settings/integrations") || path.includes("/settings/quo") || raw === "integrations" || raw === "quo") {
    defaults.companyDept = "integrations";
    return defaults;
  }
  if (path.includes("/settings/operations") || path.includes("/settings/workflows") || raw === "operations" || raw === "workflows" || raw === "automations") {
    defaults.companyDept = "automations";
    return defaults;
  }
  if (raw === "branding") {
    defaults.companyDept = "branding";
    return defaults;
  }
  if (raw === "team" || raw === "team_access") {
    defaults.companyDept = "team_access";
    return defaults;
  }
  if (raw === "scheduling") {
    defaults.companyDept = "scheduling";
    return defaults;
  }
  if (raw === "ai" || raw === "ai-connections" || raw === "ai_privacy" || raw === "ai-privacy") {
    defaults.companyDept = "ai_privacy";
    return defaults;
  }
  return defaults;
}

function resolvePageIdForState(
  tier: HqTierId,
  companyDept: HqCompanyDepartmentId,
  platformSection: HqPlatformAdminSectionId
): PageIdInfo {
  if (tier === "my_settings") {
    return (
      SETTINGS_SECTION_IDS["my-settings"] || {
        id: "PG-024-MY",
        name: "Company Headquarters → My Settings",
        category: "Settings",
      }
    );
  }
  if (tier === "platform_admin") {
    if (platformSection === "design_tokens") return SETTINGS_SECTION_IDS["colors"];
    if (platformSection === "archived_workspaces") return SETTINGS_SECTION_IDS["archived"];
    return (
      SETTINGS_SECTION_IDS["platform-admin"] || {
        id: "PG-024-PLT",
        name: "Company Headquarters → Platform Admin",
        category: "Platform Admin",
      }
    );
  }

  const map: Record<HqCompanyDepartmentId, string> = {
    business_profile: "business",
    team_access: "team",
    scheduling: "scheduling",
    payments_receipts: "receipts",
    client_portal: "portal",
    branding: "branding",
    integrations: "integrations",
    ai_privacy: "ai-privacy",
    automations: "automations",
    advanced_tools: "import",
  };
  return (
    SETTINGS_SECTION_IDS[map[companyDept]] || {
      id: "PG-024",
      name: "Company Headquarters",
      category: "Settings",
    }
  );
}

export function CompanyHeadquartersWorkspace() {
  const [, setLocation] = useLocation();
  const initial = useMemo(() => resolveInitialNavFromUrl(), []);

  const [activeTier, setActiveTier] = useState<HqTierId>(initial.tier);
  const [companyDept, setCompanyDept] = useState<HqCompanyDepartmentId>(initial.companyDept);
  const [mySection, setMySection] = useState<HqMySettingsSectionId>(initial.mySection);
  const [platformSection, setPlatformSection] = useState<HqPlatformAdminSectionId>(
    initial.platformSection
  );
  const [bpTab, setBpTab] = useState<BusinessProfileTabId>(initial.bpTab);

  // Draft company profile edits (dirty state tracked cleanly)
  const [draftPatch, setDraftPatch] = useState<CompanyProfilePatch>({});

  // Modal & drawer states
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [inspectorInitialDest, setInspectorInitialDest] = useState<string | undefined>(undefined);
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [checklistOpen, setChecklistOpen] = useState(false);
  const [sync501c3Open, setSync501c3Open] = useState(false);
  const [pendingNavAction, setPendingNavAction] = useState<(() => void) | null>(null);

  // Directory indicator refs
  const dirContainerRef = useRef<HTMLDivElement | null>(null);
  const dirRailRef = useRef<HTMLDivElement | null>(null);

  const utils = trpc.useUtils();
  const { data: bootstrap, isLoading } = trpc.companyHq.getBootstrap.useQuery();
  const { data: checklistData } = trpc.companyHq.getSetupChecklist.useQuery(undefined, {
    enabled: Boolean(bootstrap && bootstrap.actorRole !== "client"),
  });
  const { data: revisionsData = [] } = trpc.companyHq.listSettingsRevisions.useQuery(
    { limit: 25 },
    { enabled: Boolean(bootstrap?.canEditCompanySettings) }
  );
  const { data: sync501c3Preview, refetch: refetch501c3Preview } =
    trpc.companyHq.getLinked501c3SyncPreview.useQuery(undefined, {
      enabled: sync501c3Open && Boolean(bootstrap?.canEditCompanySettings),
    });

  // If a non-owner lands on platform_admin via deep link, redirect safely back to company_settings
  useEffect(() => {
    if (bootstrap && activeTier === "platform_admin" && !bootstrap.canAccessPlatformAdmin) {
      setActiveTier("company_settings");
    }
  }, [bootstrap, activeTier]);

  const impact = useMemo(() => {
    if (!bootstrap?.profile) return null;
    return computeIdentityImpactReport(bootstrap.profile, draftPatch);
  }, [bootstrap?.profile, draftPatch]);

  const hasDirtyChanges = useMemo(() => {
    if (impact && impact.diffs.length > 0) return true;
    return Boolean(
      draftPatch.linked501c3 ||
        draftPatch.timezone ||
        draftPatch.caseTerminology ||
        draftPatch.resolveLegacyConflicts ||
        (draftPatch.branding && Object.keys(draftPatch.branding).length > 0)
    );
  }, [impact, draftPatch]);

  const saveProfileMut = trpc.companyHq.updateCompanyProfile.useMutation({
    onSuccess: async (res) => {
      setDraftPatch({});
      setReviewModalOpen(false);
      setInspectorOpen(false);
      await Promise.all([
        utils.companyHq.getBootstrap.invalidate(),
        utils.companyHq.getSetupChecklist.invalidate(),
        utils.companyHq.listSettingsRevisions.invalidate(),
        utils.system.getBusinessProfile.invalidate(),
        utils.system.getBusinessPhone.invalidate(),
        utils.system.getCompanyLogo.invalidate(),
      ]);
      toast.success(
        `Saved company profile (v${res.profile.version}). ${res.impact.verifiedConnectedCount} verified connected destination(s) updated immediately.`
      );
    },
    onError: (err) => {
      toast.error(err.message || "Failed to save company settings.");
    },
  });

  const rollbackMut = trpc.companyHq.rollbackSettingsRevision.useMutation({
    onSuccess: async (res) => {
      setDraftPatch({});
      await Promise.all([
        utils.companyHq.getBootstrap.invalidate(),
        utils.companyHq.listSettingsRevisions.invalidate(),
        utils.companyHq.getSetupChecklist.invalidate(),
      ]);
      toast.success(`Restored prior company settings (now v${res.profile.version}).`);
    },
    onError: (err) => {
      toast.error(err.message || "Rollback failed.");
    },
  });

  const apply501c3SyncMut = trpc.companyHq.applyLinked501c3Sync.useMutation({
    onSuccess: async () => {
      setSync501c3Open(false);
      await Promise.all([
        utils.companyHq.getBootstrap.invalidate(),
        utils.companyHq.listSettingsRevisions.invalidate(),
      ]);
      toast.success("Synced selected fields to Linked 501(c)(3) Entity (EIN & legal identity preserved).");
    },
    onError: (err) => {
      toast.error(err.message || "Failed to sync Linked 501(c)(3) Entity.");
    },
  });

  const activeDirectoryPlates =
    activeTier === "my_settings"
      ? MY_SETTINGS_PLATES
      : activeTier === "platform_admin"
        ? PLATFORM_ADMIN_PLATES
        : COMPANY_DIRECTORY_PLATES;

  const activePlateId =
    activeTier === "my_settings"
      ? mySection
      : activeTier === "platform_admin"
        ? platformSection
        : companyDept;

  const directoryIndicator = useWaypointPositionTracker({
    containerRef: dirContainerRef,
    railRef: dirRailRef,
    activeTargetId: activePlateId,
    targetAttribute: "data-hq-plate",
    padding: 18,
  });

  // Broadcast live Page ID whenever tier/department changes
  const activeBadgeInfo = useMemo(
    () => resolvePageIdForState(activeTier, companyDept, platformSection),
    [activeTier, companyDept, platformSection]
  );

  useEffect(() => {
    broadcastPageId(activeBadgeInfo);
  }, [activeBadgeInfo]);

  const guardedSwitch = useCallback(
    (action: () => void) => {
      if (hasDirtyChanges) {
        setPendingNavAction(() => action);
        return;
      }
      action();
    },
    [hasDirtyChanges]
  );

  const handleSaveNow = () => {
    if (!bootstrap?.profile || !bootstrap.canEditCompanySettings) return;
    saveProfileMut.mutate({
      patch: draftPatch,
      expectedVersion: bootstrap.profile.version,
      domain: companyDept === "branding" ? "branding" : "company_profile",
    });
  };

  const handleSearchJump = (entry: SettingsSearchEntry) => {
    const runJump = () => {
      if (entry.tier === "platform_admin" && !bootstrap?.canAccessPlatformAdmin) return;
      setActiveTier(entry.tier);
      if (entry.tier === "company_settings") {
        setCompanyDept(entry.departmentId as HqCompanyDepartmentId);
        if (entry.tabId) setBpTab(entry.tabId);
      } else if (entry.tier === "my_settings") {
        setMySection(entry.departmentId as HqMySettingsSectionId);
      } else if (entry.tier === "platform_admin") {
        setPlatformSection(entry.departmentId as HqPlatformAdminSectionId);
      }
      if (entry.fieldId) {
        setTimeout(() => {
          const el = document.getElementById(entry.fieldId!);
          if (el) {
            el.scrollIntoView({ behavior: "smooth", block: "center" });
            if ("focus" in el) (el as HTMLElement).focus();
          }
        }, 120);
      }
    };
    guardedSwitch(runJump);
  };

  const directoryHeaderLabel =
    activeTier === "my_settings"
      ? "MY SETTINGS"
      : activeTier === "platform_admin"
        ? "PLATFORM ADMIN"
        : "COMPANY DIRECTORY";

  const showDeskLamp = activeTier === "company_settings" && companyDept === "business_profile";

  return (
    <div className="hq-shell" data-testid="company-headquarters-page">
      <div className="hq-backdrop-window" aria-hidden="true" />
      <div className="hq-backdrop-panel" aria-hidden="true" />
      <img
        src="/assets/login/ivy-corner-overlay.png"
        alt=""
        aria-hidden="true"
        className="hq-ivy-accent"
      />

      <div className="hq-stage">
        {/* ── 1. HEADER: Title + Dynamic Company Subtitle + Deterministic Search ── */}
        <header className="hq-header">
          <div className="hq-title-block">
            <h1 className="hq-title">Company Headquarters</h1>
            <div className="flex items-center gap-3 flex-wrap">
              <span className="hq-company-subtitle" data-testid="hq-company-subtitle">
                {bootstrap?.companyDisplayName || "Loading organization..."}
              </span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(activeBadgeInfo.id);
                  toast.success(`Copied ${activeBadgeInfo.id}`);
                }}
                title="Copy Page ID"
                className="mt-1 inline-flex items-center gap-1 rounded border border-[#6e5529]/60 bg-[#06142a]/85 px-1.5 py-0.5 text-[10px] font-mono text-[#e2c275] hover:border-[#e2c275] cursor-pointer"
              >
                <span>{activeBadgeInfo.id}</span>
                <Copy className="h-2.5 w-2.5" />
              </button>
            </div>
          </div>

          <UniversalSettingsSearch
            actorRole={bootstrap?.actorRole || "staff"}
            onSelectEntry={handleSearchJump}
          />
        </header>

        {/* ── 2. THREE-TIER ENVIRONMENT SWITCH (Platform Admin strictly Platform Owner only) ── */}
        <nav className="hq-tier-bar" aria-label="Settings environments">
          <button
            type="button"
            data-testid="hq-tier-my_settings"
            onClick={() => guardedSwitch(() => setActiveTier("my_settings"))}
            className={cn("hq-tier-btn", activeTier === "my_settings" && "is-active")}
          >
            My settings
          </button>
          <button
            type="button"
            data-testid="hq-tier-company_settings"
            onClick={() => guardedSwitch(() => setActiveTier("company_settings"))}
            className={cn("hq-tier-btn", activeTier === "company_settings" && "is-active")}
          >
            Company settings
          </button>
          {bootstrap?.canAccessPlatformAdmin && (
            <button
              type="button"
              data-testid="hq-tier-platform_admin"
              onClick={() => guardedSwitch(() => setActiveTier("platform_admin"))}
              className={cn("hq-tier-btn", activeTier === "platform_admin" && "is-active")}
            >
              Platform admin
            </button>
          )}
        </nav>

        {/* ── 3. EXECUTIVE DESK STAGE: Directory + Active Brass Folder + 4K Emerald Lamp ── */}
        <div className={cn("hq-desk-grid", showDeskLamp && "has-lamp")}>
          {/* Left Panel: COMPANY DIRECTORY with WaypointPositionIndicator */}
          <aside className="hq-directory-frame" aria-label={directoryHeaderLabel}>
            <div className="hq-directory-plaque">{directoryHeaderLabel}</div>

            <div ref={dirContainerRef} className="hq-directory-list-wrap">
              <div className="hq-directory-rail-host">
                <WaypointPositionIndicator
                  railRef={dirRailRef}
                  y={directoryIndicator.y}
                  visible={directoryIndicator.visible}
                  instant={directoryIndicator.instant}
                  size="standard"
                  railVariant="brass-rod"
                  trackingMode="active_section"
                  activeTargetId={activePlateId}
                  offsetX={-2}
                  className="h-full"
                  data-testid="hq-directory-position-indicator"
                />
              </div>

              <div className="space-y-0.5">
                {activeDirectoryPlates.map((plate) => {
                  const Icon = plate.icon;
                  const isActive = plate.id === activePlateId;
                  return (
                    <button
                      key={plate.id}
                      type="button"
                      data-hq-plate={plate.id}
                      data-testid={`hq-plate-${plate.id}`}
                      onClick={() => {
                        guardedSwitch(() => {
                          if (activeTier === "company_settings") {
                            setCompanyDept(plate.id as HqCompanyDepartmentId);
                          } else if (activeTier === "my_settings") {
                            setMySection(plate.id as HqMySettingsSectionId);
                          } else {
                            setPlatformSection(plate.id as HqPlatformAdminSectionId);
                          }
                        });
                      }}
                      className={cn("hq-directory-item", isActive && "is-active")}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon
                          className={cn(
                            "h-4 w-4 shrink-0",
                            isActive ? "text-[#f2d58a]" : "text-[#b6a687]"
                          )}
                        />
                        <span className="truncate">{plate.label}</span>
                      </span>
                      <span className="hq-brass-rivet" aria-hidden="true" />
                    </button>
                  );
                })}
              </div>
            </div>
          </aside>

          {/* Right Panel: Active Folder Workspace */}
          <main className="min-w-0">
            <ScopedErrorBoundary moduleName="Company Headquarters Workspace">
              {isLoading || !bootstrap ? (
                <div className="hq-folder-case">
                  <div className="hq-ivory-sheet py-16 text-center text-sm text-[#4e4535]">
                    Opening Company Headquarters folder...
                  </div>
                </div>
              ) : activeTier === "my_settings" ? (
                <HqMySettingsFolder
                  activeSection={mySection}
                  userSettings={bootstrap.userSettings}
                  onSaved={() => utils.companyHq.getBootstrap.invalidate()}
                  onNavigate={(path) => setLocation(path)}
                />
              ) : activeTier === "platform_admin" && bootstrap.canAccessPlatformAdmin ? (
                <HqPlatformAdminFolder
                  activeSection={platformSection}
                  onNavigate={(path) => setLocation(path)}
                />
              ) : companyDept === "business_profile" ? (
                <HqBusinessProfileFolder
                  profile={bootstrap.profile}
                  draftPatch={draftPatch}
                  activeTab={bpTab}
                  canEdit={bootstrap.canEditCompanySettings}
                  onSelectTab={setBpTab}
                  onPatchChange={setDraftPatch}
                  onOpenFullInspector={(destId) => {
                    setInspectorInitialDest(destId);
                    setInspectorOpen(true);
                  }}
                  onOpen501c3SyncPreview={() => {
                    setSync501c3Open(true);
                    setTimeout(() => refetch501c3Preview(), 50);
                  }}
                  onNavigateGiving={() => setLocation("/giving")}
                />
              ) : (
                <HqSecondaryDepartments
                  departmentId={companyDept}
                  bootstrap={bootstrap}
                  profile={bootstrap.profile}
                  draftPatch={draftPatch}
                  canEdit={bootstrap.canEditCompanySettings}
                  onPatchChange={setDraftPatch}
                  onNavigate={(path) => setLocation(path)}
                  onOpenInspector={() => setInspectorOpen(true)}
                />
              )}
            </ScopedErrorBoundary>
          </main>

          {/* Foreground 4K Emerald Banker's Lamp Prop (Desktop Widescreen) */}
          {showDeskLamp && (
            <img
              src="/images/company-hq/emerald-bankers-lamp.png"
              alt=""
              aria-hidden="true"
              className="hq-bankers-lamp"
            />
          )}
        </div>
      </div>

      {/* ── 4. PERMANENT LOWER MIDNIGHT-NAVY ACTION LEDGE (Clear of Crofty) ── */}
      <footer className="hq-action-ledge" data-testid="hq-action-ledge">
        <div className="hq-action-ledge-inner">
          <div className="flex items-center gap-4 flex-wrap">
            <button
              type="button"
              data-testid="hq-setup-checklist-btn"
              onClick={() => setChecklistOpen(true)}
              className="inline-flex items-center gap-2 text-sm font-serif font-semibold text-[#e6dac1] hover:text-[#fff6dc] cursor-pointer"
            >
              <CheckSquare className="h-4 w-4 text-[#d8b566]" />
              <span>Setup checklist</span>
              {checklistData && (
                <span className="rounded-full border border-[#8c6b32]/60 bg-[#0d203d] px-2 py-0.5 text-[11px] font-sans font-semibold text-[#e7ca82]">
                  {checklistData.completedCount}/{checklistData.totalCount}
                </span>
              )}
            </button>

            {bootstrap?.canEditCompanySettings && (
              <button
                type="button"
                data-testid="hq-open-history-btn"
                onClick={() => {
                  setInspectorInitialDest(undefined);
                  setInspectorOpen(true);
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#b9ab8e] hover:text-[#fff3d2] cursor-pointer"
              >
                <History className="h-3.5 w-3.5 text-[#c5a059]" />
                <span>
                  Inspector & history ({revisionsData.length})
                </span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-4 flex-wrap">
            {hasDirtyChanges && (
              <span className="rounded-full border border-[#c5a059]/60 bg-[#c5a059]/15 px-2.5 py-0.5 text-xs font-semibold text-[#f3dc9d]">
                Unsaved edits
              </span>
            )}
            <button
              type="button"
              data-testid="hq-review-changes-btn"
              disabled={!bootstrap?.canEditCompanySettings}
              onClick={() => setReviewModalOpen(true)}
              className="font-serif text-sm font-semibold text-[#e6dac1] hover:text-[#fff6dc] disabled:opacity-45 cursor-pointer"
            >
              Review changes
            </button>
            <button
              type="button"
              data-testid="hq-save-changes-btn"
              disabled={
                !bootstrap?.canEditCompanySettings || !hasDirtyChanges || saveProfileMut.isPending
              }
              onClick={handleSaveNow}
              className="hq-brass-save-btn"
            >
              {saveProfileMut.isPending ? "Saving..." : "Save changes"}
            </button>
          </div>
        </div>
      </footer>

      {/* ── MODALS & INSPECTOR ── */}
      {bootstrap?.profile && (
        <CompanyIdentityInspectorModal
          open={inspectorOpen}
          onOpenChange={setInspectorOpen}
          currentProfile={bootstrap.profile}
          draftPatch={draftPatch}
          initialDestinationId={inspectorInitialDest}
          canEdit={bootstrap.canEditCompanySettings}
          isSaving={saveProfileMut.isPending || rollbackMut.isPending}
          revisions={revisionsData}
          onApplyChanges={handleSaveNow}
          onDiscardDraft={() => {
            setDraftPatch({});
            toast.info("Discarded draft edits.");
          }}
          onRollbackRevision={(revisionId) =>
            rollbackMut.mutate({
              revisionId,
              expectedVersion: bootstrap.profile.version,
            })
          }
        />
      )}

      {impact && (
        <SettingsReviewChangesModal
          open={reviewModalOpen}
          onOpenChange={setReviewModalOpen}
          impact={impact}
          isSaving={saveProfileMut.isPending}
          onConfirmSave={handleSaveNow}
          onDiscard={() => {
            setDraftPatch({});
            setReviewModalOpen(false);
            toast.info("Draft edits discarded.");
          }}
        />
      )}

      <SetupChecklistModal
        open={checklistOpen}
        onOpenChange={setChecklistOpen}
        checklist={checklistData}
        onJumpToItem={(item) => {
          setActiveTier(item.targetTier);
          if (item.targetTier === "company_settings") {
            setCompanyDept(item.targetDepartment as HqCompanyDepartmentId);
            if (item.targetTab) setBpTab(item.targetTab);
          }
          if (item.targetFieldId) {
            setTimeout(() => {
              const el = document.getElementById(item.targetFieldId!);
              if (el) {
                el.scrollIntoView({ behavior: "smooth", block: "center" });
                if ("focus" in el) (el as HTMLElement).focus();
              }
            }, 120);
          }
        }}
      />

      <Linked501c3SyncPreviewModal
        open={sync501c3Open}
        onOpenChange={setSync501c3Open}
        preview={sync501c3Preview}
        isApplying={apply501c3SyncMut.isPending}
        onApplySync={({ syncAddress, syncLogo }) =>
          apply501c3SyncMut.mutate({
            syncAddress,
            syncLogo,
            expectedVersion: bootstrap?.profile.version,
          })
        }
      />

      <SettingsUnsavedChangesModal
        open={pendingNavAction !== null}
        onStay={() => setPendingNavAction(null)}
        onDiscardAndContinue={() => {
          const fn = pendingNavAction;
          setDraftPatch({});
          setPendingNavAction(null);
          fn?.();
        }}
        onReviewChanges={() => {
          setPendingNavAction(null);
          setReviewModalOpen(true);
        }}
      />
    </div>
  );
}
