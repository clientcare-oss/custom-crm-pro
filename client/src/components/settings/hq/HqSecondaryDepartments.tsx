import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  Bot,
  Calendar,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Globe,
  KeyRound,
  Lock,
  Palette,
  Plug,
  Server,
  Shield,
  ShieldCheck,
  Sliders,
  Sparkles,
  Users,
  Workflow,
  Wrench,
} from "lucide-react";
import { HqFolderTabBar } from "./HqFolderTabBar";
import { ReceiptSettingsTab } from "@/components/settings/ReceiptSettingsTab";
import { ClientCrmImportTab } from "@/components/settings/ClientCrmImportTab";
import Integrations from "@/pages/Integrations";
import AiConnections from "@/pages/AiConnections";
import { trpc } from "@/lib/trpc";
import { applyPatchPreviewToProfile } from "../../../../../shared/companyIdentityRegistry";
import type {
  CompanyHqBootstrapPayload,
  CompanyProfilePatch,
  CompanyProfileRecord,
  HqCompanyDepartmentId,
} from "../../../../../shared/companyHeadquartersTypes";

interface HqSecondaryDepartmentsProps {
  departmentId: Exclude<HqCompanyDepartmentId, "business_profile">;
  bootstrap: CompanyHqBootstrapPayload;
  profile: CompanyProfileRecord;
  draftPatch: CompanyProfilePatch;
  canEdit: boolean;
  onPatchChange: (updater: (prev: CompanyProfilePatch) => CompanyProfilePatch) => void;
  onNavigate: (path: string) => void;
  onOpenInspector: () => void;
}

export function HqSecondaryDepartments({
  departmentId,
  bootstrap,
  profile,
  draftPatch,
  canEdit,
  onPatchChange,
  onNavigate,
  onOpenInspector,
}: HqSecondaryDepartmentsProps) {
  const [subTab, setSubTab] = useState<string>("overview");
  const effective = useMemo(
    () => applyPatchPreviewToProfile(profile, draftPatch),
    [profile, draftPatch]
  );

  const { data: diagnostics } = trpc.companyHq.getSystemDiagnostics.useQuery(undefined, {
    enabled: departmentId === "advanced_tools" && canEdit,
  });

  const setBrandingField = (
    key: keyof CompanyProfileRecord["branding"],
    value: string
  ) => {
    onPatchChange((prev) => ({
      ...prev,
      branding: {
        ...(prev.branding ?? {}),
        [key]: value,
      },
    }));
  };

  /* ── 2. TEAM & ACCESS ── */
  if (departmentId === "team_access") {
    return (
      <div className="hq-folder-case">
        <div className="hq-folder-clasp" aria-hidden="true" />
        <HqFolderTabBar
          tabs={[{ id: "overview", label: "Team & roles" }]}
          activeTabId="overview"
          onSelectTab={() => {}}
        />
        <div className="hq-ivory-sheet space-y-5">
          <div>
            <h2 className="hq-ivory-title">Team & access</h2>
            <p className="hq-ivory-subtitle">
              Manage staff seats, company administrators, and advocate case permissions
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-lg border border-[#c8b691] bg-[#faf3e4] p-4 space-y-2">
              <div className="flex items-center gap-2 text-sm font-bold text-[#101c2f]">
                <Users className="h-4 w-4 text-[#8c6b32]" />
                <span>Staff Roster & Permissions Console</span>
              </div>
              <p className="text-xs text-[#4b4335] leading-relaxed">
                Add advocates, assign roles, review active seats, and manage per-student case access inside the dedicated Team Management console (<code>PG-019</code>).
              </p>
              <button
                type="button"
                onClick={() => onNavigate("/team")}
                className="mt-2 inline-flex items-center gap-1.5 rounded-md bg-[#0e1e36] border border-[#c5a059] px-3.5 py-2 text-xs font-semibold text-[#f3dc9d] hover:bg-[#172e50] cursor-pointer"
              >
                <span>Open Team Management</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="rounded-lg border border-[#c8b691] bg-[#faf3e4] p-4 space-y-2">
              <div className="flex items-center gap-2 text-sm font-bold text-[#101c2f]">
                <ShieldCheck className="h-4 w-4 text-[#8c6b32]" />
                <span>Your Active Authority Tier</span>
              </div>
              <p className="text-xs text-[#4b4335] leading-relaxed">
                Signed in as{" "}
                <strong className="text-[#101c2f] uppercase">{bootstrap.actorRole.replace("_", " ")}</strong>{" "}
                for tenant <code>{bootstrap.companyId}</code>. Company-wide changes require Company Admin or Platform Owner authority.
              </p>
              <div className="text-[11px] text-[#6a5b3e]">
                Cross-tenant access is strictly blocked server-side across all settings APIs.
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  /* ── 3. SCHEDULING ── */
  if (departmentId === "scheduling") {
    return (
      <div className="hq-folder-case">
        <div className="hq-folder-clasp" aria-hidden="true" />
        <HqFolderTabBar
          tabs={[{ id: "overview", label: "Scheduling policies" }]}
          activeTabId="overview"
          onSelectTab={() => {}}
        />
        <div className="hq-ivory-sheet space-y-5">
          <div>
            <h2 className="hq-ivory-title">Scheduling</h2>
            <p className="hq-ivory-subtitle">
              Session types, booking availability, and practice timezone defaults
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-lg border border-[#c8b691] bg-[#faf3e4] p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-sm font-bold text-[#101c2f]">
                <Calendar className="h-4 w-4 text-[#8c6b32]" />
                <span>Session Types & Booking Rules</span>
              </div>
              <p className="text-xs text-[#4b4335]">
                Configure Discovery Calls, Blueprint Calls, IEP Prep Sessions, buffers, and booking durations (<code>PG-008</code>).
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onNavigate("/calendar?tab=session-types")}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#0e1e36] border border-[#c5a059] px-3.5 py-2 text-xs font-semibold text-[#f3dc9d] hover:bg-[#172e50] cursor-pointer"
                >
                  <span>Manage Session Types</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate("/calendar")}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#a98c53] bg-[#f4e7c9] px-3 py-2 text-xs font-semibold text-[#1a2538] hover:bg-[#ead4a5] cursor-pointer"
                >
                  <span>Open Calendar</span>
                </button>
              </div>
            </div>

            <div className="rounded-lg border border-[#c8b691] bg-[#faf3e4] p-4 space-y-2.5">
              <div className="text-sm font-bold text-[#101c2f]">Default Practice Timezone</div>
              <p className="text-xs text-[#4b4335]">
                Used for automated appointment reminders, quiet hours, and scheduling invitations.
              </p>
              <select
                disabled={!canEdit}
                value={effective.timezone}
                onChange={(e) =>
                  onPatchChange((prev) => ({ ...prev, timezone: e.target.value }))
                }
                className="hq-ivory-input"
              >
                <option value="America/New_York">Eastern Time (America/New_York)</option>
                <option value="America/Chicago">Central Time (America/Chicago)</option>
                <option value="America/Denver">Mountain Time (America/Denver)</option>
                <option value="America/Los_Angeles">Pacific Time (America/Los_Angeles)</option>
              </select>
            </div>
          </div>
        </div>
      </div>
    );
  }

  /* ── 4. PAYMENTS & RECEIPTS ── */
  if (departmentId === "payments_receipts") {
    return (
      <div className="hq-folder-case">
        <div className="hq-folder-clasp" aria-hidden="true" />
        <HqFolderTabBar
          tabs={[{ id: "receipts", label: "Payment receipts" }]}
          activeTabId="receipts"
          onSelectTab={() => {}}
        />
        <div className="rounded-md border border-[#3a2c18] bg-[#061329] p-4 sm:p-5 text-slate-100">
          <div className="mb-4 flex items-center justify-between gap-3 flex-wrap border-b border-[#3a2c18] pb-3">
            <div>
              <h2 className="font-serif text-xl font-bold text-[#fff4d4] flex items-center gap-2">
                <CreditCard className="h-5 w-5 text-[#e2c275]" />
                <span>Payments & receipts</span>
              </h2>
              <p className="text-xs text-[#c6b697] mt-0.5">
                Live receipt numbering, email delivery, and printable tax receipts (<code>PG-024-REC</code>). Business identity fields stay synchronized from Business Profile.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenInspector}
              className="rounded-md border border-[#c5a059]/60 bg-[#0d2242] px-3 py-1.5 text-xs font-semibold text-[#f3dc9d] hover:bg-[#15315c] cursor-pointer"
            >
              Inspect receipt identity fields
            </button>
          </div>
          <ReceiptSettingsTab />
        </div>
      </div>
    );
  }

  /* ── 5. CLIENT PORTAL ── */
  if (departmentId === "client_portal") {
    return (
      <div className="hq-folder-case">
        <div className="hq-folder-clasp" aria-hidden="true" />
        <HqFolderTabBar
          tabs={[{ id: "domain", label: "Portal domain & stages" }]}
          activeTabId="domain"
          onSelectTab={() => {}}
        />
        <div className="hq-ivory-sheet space-y-5">
          <div>
            <h2 className="hq-ivory-title">Client portal</h2>
            <p className="hq-ivory-subtitle">
              Parent portal domain, family visibility, and stage experience management
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="rounded-lg border border-[#c8b691] bg-[#faf3e4] p-4 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-[#101c2f]">
                <Globe className="h-4 w-4 text-[#8c6b32]" />
                <span>Custom Client Portal Domain</span>
              </div>
              <p className="text-xs text-[#4b4335]">
                Optional branded hostname where families sign in (e.g., <code>portal.yourpractice.com</code>). Leave blank to use the default hosted URL.
              </p>
              <input
                type="text"
                disabled={!canEdit}
                value={effective.portalDomain || ""}
                placeholder="portal.yourpractice.com"
                onChange={(e) =>
                  onPatchChange((prev) => ({
                    ...prev,
                    portalDomain: e.target.value.trim() || null,
                  }))
                }
                className="hq-ivory-input"
              />
              <div className="text-[11px] text-[#695a3d]">
                Save via the lower action ledge to persist across your company profile.
              </div>
            </div>

            <div className="rounded-lg border border-[#c8b691] bg-[#faf3e4] p-4 space-y-3">
              <div className="text-sm font-bold text-[#101c2f]">
                Portal Journey Stages & Family Experience
              </div>
              <p className="text-xs text-[#4b4335] leading-relaxed">
                Configure all 14 family onboarding and advocacy journey stages, parent checklists, and stage previews in Portal Experience Management (<code>PG-027</code>).
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onNavigate("/portal-management")}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#0e1e36] border border-[#c5a059] px-3.5 py-2 text-xs font-semibold text-[#f3dc9d] hover:bg-[#172e50] cursor-pointer"
                >
                  <span>Open Portal Management (PG-027)</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate("/portal")}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#a98c53] bg-[#f4e7c9] px-3 py-2 text-xs font-semibold text-[#1a2538] hover:bg-[#ead4a5] cursor-pointer"
                >
                  <span>Preview Client Portal</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  /* ── 6. BRANDING (Client-Facing Identity; Preserves Waypoint Admiralty Internal Theme) ── */
  if (departmentId === "branding") {
    return (
      <div className="hq-folder-case" data-testid="hq-branding-folder">
        <div className="hq-folder-clasp" aria-hidden="true" />
        <HqFolderTabBar
          tabs={[{ id: "client_brand", label: "Client-facing branding" }]}
          activeTabId="client_brand"
          onSelectTab={() => {}}
        />
        <div className="hq-ivory-sheet space-y-5">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div>
              <h2 className="hq-ivory-title">Branding</h2>
              <p className="hq-ivory-subtitle">
                Customize client-facing portal, receipt, agreement, and email branding while preserving the internal Waypoint Admiralty workspace
              </p>
            </div>
            <span className="rounded-md border border-[#a98c53] bg-[#efe1be] px-2.5 py-1 text-[11px] font-semibold text-[#47330d]">
              Client-Facing Identity · White-Label Ready
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="hq-ivory-label">
                    <span>Primary Accent</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      disabled={!canEdit}
                      value={effective.branding.primaryAccentHex}
                      onChange={(e) => setBrandingField("primaryAccentHex", e.target.value)}
                      className="h-10 w-12 rounded border border-[#b8a88a] cursor-pointer"
                    />
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={effective.branding.primaryAccentHex}
                      onChange={(e) => setBrandingField("primaryAccentHex", e.target.value)}
                      className="hq-ivory-input font-mono text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="hq-ivory-label">
                    <span>Secondary Surface</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      disabled={!canEdit}
                      value={effective.branding.secondaryAccentHex}
                      onChange={(e) => setBrandingField("secondaryAccentHex", e.target.value)}
                      className="h-10 w-12 rounded border border-[#b8a88a] cursor-pointer"
                    />
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={effective.branding.secondaryAccentHex}
                      onChange={(e) => setBrandingField("secondaryAccentHex", e.target.value)}
                      className="hq-ivory-input font-mono text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="hq-ivory-label">
                    <span>Receipt Header</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      disabled={!canEdit}
                      value={effective.branding.receiptHeaderAccentHex}
                      onChange={(e) => setBrandingField("receiptHeaderAccentHex", e.target.value)}
                      className="h-10 w-12 rounded border border-[#b8a88a] cursor-pointer"
                    />
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={effective.branding.receiptHeaderAccentHex}
                      onChange={(e) => setBrandingField("receiptHeaderAccentHex", e.target.value)}
                      className="hq-ivory-input font-mono text-xs"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="hq-ivory-label">
                  <span>Client Portal Welcome Headline</span>
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={effective.branding.portalHeadline}
                  placeholder="Welcome to Your Family Advocacy Portal"
                  onChange={(e) => setBrandingField("portalHeadline", e.target.value)}
                  className="hq-ivory-input"
                />
              </div>

              <div>
                <label className="hq-ivory-label">
                  <span>Client Portal Subheadline</span>
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={effective.branding.portalSubheadline}
                  placeholder="Review records, track milestones, and prepare for IEP meetings together."
                  onChange={(e) => setBrandingField("portalSubheadline", e.target.value)}
                  className="hq-ivory-input"
                />
              </div>

              <div>
                <label className="hq-ivory-label">
                  <span>Email & Document Tagline</span>
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={effective.branding.emailFooterTagline}
                  placeholder="Guiding families with clarity and calm."
                  onChange={(e) => setBrandingField("emailFooterTagline", e.target.value)}
                  className="hq-ivory-input"
                />
              </div>
            </div>

            {/* Live Client-Facing Brand Preview Card */}
            <div className="lg:col-span-5">
              <div className="rounded-xl overflow-hidden border border-[#b69859] shadow-lg bg-white">
                <div
                  className="p-4 text-white"
                  style={{
                    backgroundColor: effective.branding.secondaryAccentHex,
                    borderBottom: `3px solid ${effective.branding.primaryAccentHex}`,
                  }}
                >
                  <div className="flex items-center gap-2.5">
                    {effective.logoUrl ? (
                      <img
                        src={effective.logoUrl}
                        alt=""
                        className="h-8 w-8 rounded object-contain bg-white/10 p-0.5"
                      />
                    ) : (
                      <Palette className="h-5 w-5" style={{ color: effective.branding.primaryAccentHex }} />
                    )}
                    <div className="font-serif text-base font-bold">
                      {effective.companyName || "Your Advocacy Practice"}
                    </div>
                  </div>
                  <div className="mt-2 font-serif text-sm font-semibold">
                    {effective.branding.portalHeadline || "Welcome to Your Family Portal"}
                  </div>
                  <div className="text-[11px] opacity-85 mt-0.5">
                    {effective.branding.portalSubheadline ||
                      "Client-facing welcome message preview."}
                  </div>
                </div>
                <div className="p-4 space-y-2.5 text-xs text-[#223045]">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">Payment Receipt Header Accent</span>
                    <span
                      className="inline-block h-4 w-12 rounded border border-slate-300"
                      style={{ backgroundColor: effective.branding.receiptHeaderAccentHex }}
                    />
                  </div>
                  <div className="italic text-[#576170]">
                    "{effective.branding.emailFooterTagline || "Your email footer tagline"}"
                  </div>
                  <div className="pt-2 border-t border-slate-200 text-[11px] text-slate-500">
                    Internal CRM keeps Waypoint Admiralty styling. Extended white-label theme schema (`themeExtensionJson`) is provisioned for future tiers.
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  /* ── 7. INTEGRATIONS ── */
  if (departmentId === "integrations") {
    return (
      <div className="hq-folder-case">
        <div className="hq-folder-clasp" aria-hidden="true" />
        <HqFolderTabBar
          tabs={[{ id: "integrations", label: "Connected services" }]}
          activeTabId="integrations"
          onSelectTab={() => {}}
        />
        <div className="rounded-md border border-[#3a2c18] bg-[#061329] p-4 sm:p-5 text-slate-100">
          <div className="mb-3 flex items-center justify-between gap-2 border-b border-[#3a2c18] pb-3">
            <div className="flex items-center gap-2">
              <Plug className="h-5 w-5 text-[#e2c275]" />
              <h2 className="font-serif text-xl font-bold text-[#fff4d4]">Integrations</h2>
            </div>
            <span className="text-xs text-[#c6b697]">
              Credentials encrypted per company via AES-256-GCM
            </span>
          </div>
          <Integrations />
        </div>
      </div>
    );
  }

  /* ── 8. AI & DATA PRIVACY (Concise Summary + Prominent Enter Full Routing Room!) ── */
  if (departmentId === "ai_privacy") {
    const ai = bootstrap.aiPrivacySummary;
    const activeTabId = subTab === "ai_buttons" ? "ai_buttons" : "summary";
    return (
      <div className="hq-folder-case" data-testid="hq-ai-privacy-folder">
        <div className="hq-folder-clasp" aria-hidden="true" />
        <HqFolderTabBar
          tabs={[
            { id: "summary", label: "AI & privacy summary" },
            { id: "ai_buttons", label: "Custom AI buttons (PG-032)" },
          ]}
          activeTabId={activeTabId}
          onSelectTab={setSubTab}
        />

        {activeTabId === "summary" ? (
          <div className="hq-ivory-sheet space-y-5">
            <div className="flex items-start justify-between gap-4 flex-wrap">
              <div>
                <h2 className="hq-ivory-title">AI & data privacy</h2>
                <p className="hq-ivory-subtitle">
                  Live company policy overview · Full switches and diagnostics live in the Routing Room
                </p>
              </div>
              <button
                type="button"
                data-testid="hq-enter-routing-room-btn"
                onClick={() => onNavigate("/settings/ai-privacy")}
                className="hq-brass-save-btn"
              >
                <Shield className="h-4 w-4" />
                <span>Enter Full Routing Room</span>
                <ExternalLink className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="rounded-lg border border-[#c8b691] bg-[#faf3e4] p-3.5">
                <div className="text-[11px] uppercase tracking-wider font-bold text-[#6d5932]">
                  Company AI Status
                </div>
                <div className="mt-1 font-serif text-lg font-bold text-[#101c2f]">
                  {ai.globalAiEnabled ? "Enabled" : "Paused / Off"}
                </div>
                <div className="text-[11px] text-[#5c5140] mt-0.5">
                  Default mode: <strong>{ai.defaultProcessingMode.replace(/_/g, " ")}</strong>
                </div>
              </div>

              <div className="rounded-lg border border-[#c8b691] bg-[#faf3e4] p-3.5">
                <div className="text-[11px] uppercase tracking-wider font-bold text-[#6d5932]">
                  Feature Routing Split
                </div>
                <div className="mt-1 font-serif text-lg font-bold text-[#101c2f]">
                  {ai.localOnlyCount} Local · {ai.cloudAllowedCount} Cloud
                </div>
                <div className="text-[11px] text-[#5c5140] mt-0.5">
                  {ai.disabledFeatureCount} disabled feature(s)
                </div>
              </div>

              <div className="rounded-lg border border-[#c8b691] bg-[#faf3e4] p-3.5">
                <div className="text-[11px] uppercase tracking-wider font-bold text-[#6d5932]">
                  Local AI Workers
                </div>
                <div className="mt-1 font-serif text-lg font-bold text-[#101c2f]">
                  {ai.onlineWorkersCount} Online
                </div>
                <div className="text-[11px] text-[#5c5140] mt-0.5">
                  Authenticated outbound pull workers
                </div>
              </div>

              <div className="rounded-lg border border-[#c8b691] bg-[#faf3e4] p-3.5">
                <div className="text-[11px] uppercase tracking-wider font-bold text-[#6d5932]">
                  Local Fail-Closed Guard
                </div>
                <div className="mt-1 font-serif text-lg font-bold text-[#101c2f]">
                  {ai.strictFailClosed ? "Enforced" : "Standard"}
                </div>
                <div className="text-[11px] text-[#5c5140] mt-0.5">
                  Zero silent cloud fallback when Local Only
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-[#b49657] bg-[#0c1d38] text-[#f4ebd8] p-4 flex items-center justify-between gap-4 flex-wrap">
              <div className="space-y-1 max-w-2xl">
                <div className="flex items-center gap-2 font-serif text-base font-bold text-[#f3dc9d]">
                  <Bot className="h-4 w-4" />
                  <span>Full AI & Data Privacy Routing Room (PG-024-AIP)</span>
                </div>
                <p className="text-xs text-[#d6c9ad] leading-relaxed">
                  Open the full-screen Routing Room to adjust per-feature brass toggle switches, data sharing rules, authorized providers, local Ollama/LM Studio workers, budget guards, and FERPA/privacy diagnostics.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate("/settings/ai-privacy")}
                className="hq-brass-save-btn !py-2 !px-4 !text-sm shrink-0"
              >
                <span>Open Routing Room</span>
                <ArrowUpRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        ) : (
          <div className="rounded-md border border-[#3a2c18] bg-[#061329] p-4 text-slate-100">
            <AiConnections />
          </div>
        )}
      </div>
    );
  }

  /* ── 9. AUTOMATIONS (Zero duplicate Company Notes tab — Company Notes stays in /brain-dump!) ── */
  if (departmentId === "automations") {
    return (
      <div className="hq-folder-case">
        <div className="hq-folder-clasp" aria-hidden="true" />
        <HqFolderTabBar
          tabs={[{ id: "overview", label: "Automation safeguards" }]}
          activeTabId="overview"
          onSelectTab={() => {}}
        />
        <div className="hq-ivory-sheet space-y-5">
          <div>
            <h2 className="hq-ivory-title">Automations</h2>
            <p className="hq-ivory-subtitle">
              Automation Factory controls, Locked AI Prompt Vault, and workflow orchestration
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-lg border border-[#c8b691] bg-[#faf3e4] p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-sm font-bold text-[#101c2f]">
                <Sliders className="h-4 w-4 text-[#8c6b32]" />
                <span>Automation Factory</span>
              </div>
              <p className="text-xs text-[#4b4335]">
                Inspect active lines, Assembly Workshop, live simulation tests, and blueprint templates (<code>PG-013</code>).
              </p>
              <button
                type="button"
                onClick={() => onNavigate("/automations")}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#0e1e36] border border-[#c5a059] px-3 py-1.5 text-xs font-semibold text-[#f3dc9d] hover:bg-[#172e50] cursor-pointer"
              >
                <span>Open Automation Factory</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="rounded-lg border border-[#c8b691] bg-[#faf3e4] p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-sm font-bold text-[#101c2f]">
                <KeyRound className="h-4 w-4 text-[#8c6b32]" />
                <span>Locked AI Prompt Vault</span>
              </div>
              <p className="text-xs text-[#4b4335]">
                Manage curated IEP advocacy AI prompts and executive system directives (<code>PG-013-AI</code>).
              </p>
              <button
                type="button"
                onClick={() => onNavigate("/automations/ai-vault")}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#a98c53] bg-[#f4e7c9] px-3 py-1.5 text-xs font-semibold text-[#1a2538] hover:bg-[#ead4a5] cursor-pointer"
              >
                <span>Open Prompt Vault</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="rounded-lg border border-[#c8b691] bg-[#faf3e4] p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-sm font-bold text-[#101c2f]">
                <Workflow className="h-4 w-4 text-[#8c6b32]" />
                <span>Workflow Designer</span>
              </div>
              <p className="text-xs text-[#4b4335]">
                Open the stage pipeline and workflow designer (<code>PG-015</code>). Company Notes now live solely in <code>/brain-dump</code>.
              </p>
              <button
                type="button"
                onClick={() => onNavigate("/workflows")}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#a98c53] bg-[#f4e7c9] px-3 py-1.5 text-xs font-semibold text-[#1a2538] hover:bg-[#ead4a5] cursor-pointer"
              >
                <span>Open Workflows</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  /* ── 10. ADVANCED TOOLS (CRM Import + Live Truthful System Diagnostics) ── */
  const advTab = subTab === "diagnostics" ? "diagnostics" : "import";
  return (
    <div className="hq-folder-case">
      <div className="hq-folder-clasp" aria-hidden="true" />
      <HqFolderTabBar
        tabs={[
          { id: "import", label: "Client CRM import" },
          { id: "diagnostics", label: "System diagnostics" },
        ]}
        activeTabId={advTab}
        onSelectTab={setSubTab}
      />

      {advTab === "import" ? (
        <div className="rounded-md border border-[#3a2c18] bg-[#061329] p-4 sm:p-5 text-slate-100">
          <ClientCrmImportTab />
        </div>
      ) : (
        <div className="hq-ivory-sheet space-y-4">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div>
              <h2 className="hq-ivory-title">System diagnostics</h2>
              <p className="hq-ivory-subtitle">
                Honest live verification of your company's configuration, encryption, and consumer registry
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-md bg-[#0e1e36] px-2.5 py-1 text-[11px] font-semibold text-[#f3dc9d]">
              <Server className="h-3.5 w-3.5" />
              <span>Tenant: {bootstrap.companyId}</span>
            </span>
          </div>

          <div className="space-y-2.5">
            {!diagnostics ? (
              <div className="py-6 text-center text-xs text-[#5d5342]">
                {canEdit
                  ? "Running live diagnostic checks..."
                  : "Company administrator permissions required to view diagnostics."}
              </div>
            ) : (
              diagnostics.checks.map((chk) => (
                <div
                  key={chk.id}
                  className="rounded-lg border border-[#c9b897] bg-[#fcf7ec] p-3.5 flex items-start justify-between gap-3"
                >
                  <div className="flex items-start gap-2.5">
                    {chk.status === "verified" ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
                    ) : chk.status === "attention" ? (
                      <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
                    ) : (
                      <Wrench className="h-4 w-4 text-slate-600 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <div className="text-xs font-bold text-[#101c2f]">{chk.label}</div>
                      <div className="text-xs text-[#4b4335] mt-0.5">{chk.detail}</div>
                      <div className="text-[10px] text-[#7a6d56] mt-0.5">
                        Source: <code>{chk.source}</code>
                      </div>
                    </div>
                  </div>
                  <span className="rounded-full bg-[#ece0c5] px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#3b2c12] shrink-0">
                    {chk.status.replace("_", " ")}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
