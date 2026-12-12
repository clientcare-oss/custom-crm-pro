import React, { useEffect, useState } from "react";
import {
  Archive,
  ArrowUpRight,
  Bell,
  Building2,
  Calendar,
  Compass,
  Lock,
  Palette,
  Save,
  Shield,
  User,
} from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { HqFolderTabBar } from "./HqFolderTabBar";
import { ColorPaletteTokensTab } from "@/components/settings/ColorPaletteTokensTab";
import { ArchivedPagesSettingsTab } from "@/components/settings/ArchivedPagesSettingsTab";
import type {
  HqMySettingsSectionId,
  HqPlatformAdminSectionId,
  UserSettingsRecord,
} from "../../../../../shared/companyHeadquartersTypes";

/* ── MY SETTINGS FOLDER (Personal, synced to `(companyId, userId)`) ── */
interface HqMySettingsFolderProps {
  activeSection: HqMySettingsSectionId;
  userSettings: UserSettingsRecord;
  onSaved: () => void;
  onNavigate: (path: string) => void;
}

export function HqMySettingsFolder({
  activeSection,
  userSettings,
  onSaved,
  onNavigate,
}: HqMySettingsFolderProps) {
  const [form, setForm] = useState(userSettings);

  useEffect(() => {
    setForm(userSettings);
  }, [userSettings]);

  const updateUserMut = trpc.companyHq.updateUserSettings.useMutation({
    onSuccess: () => {
      toast.success("Personal preferences saved across devices.");
      onSaved();
    },
    onError: (err) => {
      toast.error(err.message || "Failed to save personal settings.");
    },
  });

  const handleSave = () => {
    updateUserMut.mutate({
      displayName: form.displayName,
      jobTitle: form.jobTitle,
      directPhone: form.directPhone,
      personalEmailSignature: form.personalEmailSignature,
      preferredTimezone: form.preferredTimezone,
      croftyVoiceEnabled: form.croftyVoiceEnabled,
      croftyGuidanceMode: form.croftyGuidanceMode,
      workshopDefaultView: form.workshopDefaultView,
      emailNotifications: form.emailNotifications,
      smsNotifications: form.smsNotifications,
      desktopAlerts: form.desktopAlerts,
    });
  };

  return (
    <div className="hq-folder-case" data-testid="hq-my-settings-folder">
      <div className="hq-folder-clasp" aria-hidden="true" />
      <HqFolderTabBar
        tabs={[{ id: activeSection, label: "My preferences" }]}
        activeTabId={activeSection}
        onSelectTab={() => {}}
      />

      <div className="hq-ivory-sheet space-y-5">
        {activeSection === "profile_account" && (
          <>
            <div>
              <h2 className="hq-ivory-title flex items-center gap-2">
                <User className="h-6 w-6 text-[#8c6b32]" />
                <span>Profile & personal signature</span>
              </h2>
              <p className="hq-ivory-subtitle">
                Personal advocate details stored for your account only (never overwrites company identity)
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="hq-ivory-label">Display name</label>
                <input
                  type="text"
                  value={form.displayName}
                  onChange={(e) => setForm((p) => ({ ...p, displayName: e.target.value }))}
                  className="hq-ivory-input"
                />
              </div>
              <div>
                <label className="hq-ivory-label">Role / job title</label>
                <input
                  type="text"
                  value={form.jobTitle}
                  placeholder="Special Education Advocate"
                  onChange={(e) => setForm((p) => ({ ...p, jobTitle: e.target.value }))}
                  className="hq-ivory-input"
                />
              </div>
              <div>
                <label className="hq-ivory-label">Direct phone / extension</label>
                <input
                  type="text"
                  value={form.directPhone}
                  placeholder="(404) 555-0199"
                  onChange={(e) => setForm((p) => ({ ...p, directPhone: e.target.value }))}
                  className="hq-ivory-input"
                />
              </div>
              <div>
                <label className="hq-ivory-label">Preferred timezone</label>
                <select
                  value={form.preferredTimezone}
                  onChange={(e) => setForm((p) => ({ ...p, preferredTimezone: e.target.value }))}
                  className="hq-ivory-input"
                >
                  <option value="America/New_York">Eastern Time</option>
                  <option value="America/Chicago">Central Time</option>
                  <option value="America/Denver">Mountain Time</option>
                  <option value="America/Los_Angeles">Pacific Time</option>
                </select>
              </div>
              <div className="md:col-span-2">
                <label className="hq-ivory-label">Personal email signature</label>
                <textarea
                  rows={3}
                  value={form.personalEmailSignature}
                  placeholder="Warm regards, ..."
                  onChange={(e) =>
                    setForm((p) => ({ ...p, personalEmailSignature: e.target.value }))
                  }
                  className="hq-ivory-textarea"
                />
              </div>
            </div>
          </>
        )}

        {activeSection === "security_lock" && (
          <>
            <div>
              <h2 className="hq-ivory-title flex items-center gap-2">
                <Lock className="h-6 w-6 text-[#8c6b32]" />
                <span>Security & workspace privacy lock</span>
              </h2>
              <p className="hq-ivory-subtitle">
                Protect FERPA-sensitive student screens when stepping away from your workstation
              </p>
            </div>
            <div className="rounded-lg border border-[#c8b691] bg-[#faf3e4] p-4 space-y-2.5 text-xs text-[#3b3327]">
              <p>
                Your personal 4-digit unlock PIN and automatic screen lock timeout are managed on the Start & Privacy Lock screen (<code>PG-000</code>).
              </p>
              <button
                type="button"
                onClick={() => onNavigate("/start")}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#0e1e36] border border-[#c5a059] px-3.5 py-2 text-xs font-semibold text-[#f3dc9d] hover:bg-[#172e50] cursor-pointer"
              >
                <span>Open Privacy Lock Controls</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </>
        )}

        {activeSection === "availability" && (
          <>
            <div>
              <h2 className="hq-ivory-title flex items-center gap-2">
                <Calendar className="h-6 w-6 text-[#8c6b32]" />
                <span>My availability & working hours</span>
              </h2>
              <p className="hq-ivory-subtitle">
                Personal advocate booking hours and leave requests live in Crew Quarters
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate("/crew-quarters?tab=availability")}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#0e1e36] border border-[#c5a059] px-3.5 py-2 text-xs font-semibold text-[#f3dc9d] hover:bg-[#172e50] cursor-pointer"
              >
                <span>Open My Availability (PG-038-AVL)</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate("/crew-quarters?tab=time-off")}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#a98c53] bg-[#f4e7c9] px-3.5 py-2 text-xs font-semibold text-[#1a2538] cursor-pointer"
              >
                <span>Time Off & Leave (PG-038-PTO)</span>
              </button>
            </div>
          </>
        )}

        {activeSection === "crofty_workshop" && (
          <>
            <div>
              <h2 className="hq-ivory-title flex items-center gap-2">
                <Compass className="h-6 w-6 text-[#8c6b32]" />
                <span>Crofty assistant & Workshop preferences</span>
              </h2>
              <p className="hq-ivory-subtitle">
                Syncs your personal Crofty voice, guidance behavior, and Automation Workshop default view across devices
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="hq-ivory-label">Crofty guidance style</label>
                <select
                  value={form.croftyGuidanceMode}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      croftyGuidanceMode: e.target.value as UserSettingsRecord["croftyGuidanceMode"],
                    }))
                  }
                  className="hq-ivory-input"
                >
                  <option value="proactive">Proactive suggestions</option>
                  <option value="on_request">Only when I click Crofty</option>
                  <option value="minimal">Minimal standby badge</option>
                </select>
              </div>
              <div>
                <label className="hq-ivory-label">Automation Assembly Workshop default</label>
                <select
                  value={form.workshopDefaultView}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      workshopDefaultView: e.target.value as UserSettingsRecord["workshopDefaultView"],
                    }))
                  }
                  className="hq-ivory-input"
                >
                  <option value="conveyor">Conveyor View (Guided Visual Line)</option>
                  <option value="grid">Grid View (Engineering Flowchart)</option>
                </select>
              </div>
              <label className="md:col-span-2 inline-flex items-center gap-2.5 text-sm font-semibold text-[#142136] cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.croftyVoiceEnabled}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, croftyVoiceEnabled: e.target.checked }))
                  }
                  className="h-4 w-4 accent-[#9e772d]"
                />
                <span>Enable Crofty Scottish voice playback button</span>
              </label>
            </div>
          </>
        )}

        {activeSection === "notifications" && (
          <>
            <div>
              <h2 className="hq-ivory-title flex items-center gap-2">
                <Bell className="h-6 w-6 text-[#8c6b32]" />
                <span>My notification preferences</span>
              </h2>
              <p className="hq-ivory-subtitle">Choose how Waypoint alerts you about assigned tasks and messages</p>
            </div>
            <div className="space-y-3">
              {(
                [
                  { key: "emailNotifications", label: "Email alerts for assigned cases & parent updates" },
                  { key: "smsNotifications", label: "SMS reminders for urgent IEP deadlines" },
                  { key: "desktopAlerts", label: "In-app desktop toast notifications" },
                ] as const
              ).map((opt) => (
                <label
                  key={opt.key}
                  className="flex items-center gap-3 rounded-md border border-[#d1c1a3] bg-[#faf3e4] px-3.5 py-2.5 text-sm font-medium text-[#142136] cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={form[opt.key]}
                    onChange={(e) => setForm((p) => ({ ...p, [opt.key]: e.target.checked }))}
                    className="h-4 w-4 accent-[#9e772d]"
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </>
        )}

        {(activeSection === "profile_account" ||
          activeSection === "crofty_workshop" ||
          activeSection === "notifications") && (
          <div className="pt-3 border-t border-[#d6c8ad] flex justify-end">
            <button
              type="button"
              data-testid="hq-save-my-settings-btn"
              disabled={updateUserMut.isPending}
              onClick={handleSave}
              className="hq-brass-save-btn !py-2 !px-5 !text-sm"
            >
              <Save className="h-4 w-4" />
              <span>{updateUserMut.isPending ? "Saving..." : "Save personal preferences"}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/* ── PLATFORM ADMIN FOLDER (Strictly Platform Owner Only!) ── */
interface HqPlatformAdminFolderProps {
  activeSection: HqPlatformAdminSectionId;
  onNavigate: (path: string) => void;
}

export function HqPlatformAdminFolder({
  activeSection,
  onNavigate,
}: HqPlatformAdminFolderProps) {
  const { data: overview } = trpc.companyHq.getPlatformAdminOverview.useQuery(undefined, {
    enabled: activeSection === "tenant_organizations",
  });

  if (activeSection === "design_tokens") {
    return (
      <div className="hq-folder-case" data-testid="hq-platform-design-tokens">
        <div className="hq-folder-clasp" aria-hidden="true" />
        <HqFolderTabBar
          tabs={[{ id: "design_tokens", label: "Platform design tokens (PG-024-TOK)" }]}
          activeTabId="design_tokens"
          onSelectTab={() => {}}
        />
        <div className="rounded-md border border-[#3a2c18] bg-[#061329] p-4 sm:p-5 text-slate-100">
          <div className="mb-3 flex items-center gap-2 border-b border-[#3a2c18] pb-3">
            <Palette className="h-5 w-5 text-[#e2c275]" />
            <h2 className="font-serif text-xl font-bold text-[#fff4d4]">
              Internal Waypoint Admiralty Design Tokens
            </h2>
          </div>
          <ColorPaletteTokensTab />
        </div>
      </div>
    );
  }

  if (activeSection === "archived_workspaces") {
    return (
      <div className="hq-folder-case" data-testid="hq-platform-archived-workspaces">
        <div className="hq-folder-clasp" aria-hidden="true" />
        <HqFolderTabBar
          tabs={[{ id: "archived_workspaces", label: "Archived workspaces (PG-030-ARC)" }]}
          activeTabId="archived_workspaces"
          onSelectTab={() => {}}
        />
        <div className="rounded-md border border-[#3a2c18] bg-[#061329] p-4 sm:p-5 text-slate-100">
          <div className="mb-3 flex items-center gap-2 border-b border-[#3a2c18] pb-3">
            <Archive className="h-5 w-5 text-[#e2c275]" />
            <h2 className="font-serif text-xl font-bold text-[#fff4d4]">
              Platform Archived Workspaces & Legacy Routes
            </h2>
          </div>
          <ArchivedPagesSettingsTab />
        </div>
      </div>
    );
  }

  if (activeSection === "platform_ai_defaults") {
    return (
      <div className="hq-folder-case">
        <div className="hq-folder-clasp" aria-hidden="true" />
        <HqFolderTabBar
          tabs={[{ id: "platform_ai_defaults", label: "Platform AI safeguards" }]}
          activeTabId="platform_ai_defaults"
          onSelectTab={() => {}}
        />
        <div className="hq-ivory-sheet space-y-4">
          <div>
            <h2 className="hq-ivory-title flex items-center gap-2">
              <Shield className="h-6 w-6 text-[#8c6b32]" />
              <span>Platform AI safeguards</span>
            </h2>
            <p className="hq-ivory-subtitle">
              Platform-owner minimum safety guardrails across all licensed organizations
            </p>
          </div>
          <p className="text-xs text-[#4b4335] leading-relaxed">
            Configure platform-wide fail-closed local enforcement, disallowed providers, and retention ceilings directly inside the Routing Room's Platform Admin view.
          </p>
          <button
            type="button"
            onClick={() => onNavigate("/settings/ai-privacy")}
            className="hq-brass-save-btn !py-2 !px-4 !text-sm"
          >
            <span>Open Full Routing Room (Platform Controls)</span>
            <ArrowUpRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="hq-folder-case" data-testid="hq-platform-tenants-folder">
      <div className="hq-folder-clasp" aria-hidden="true" />
      <HqFolderTabBar
        tabs={[{ id: "tenant_organizations", label: "Tenant organizations" }]}
        activeTabId="tenant_organizations"
        onSelectTab={() => {}}
      />
      <div className="hq-ivory-sheet space-y-4">
        <div>
          <h2 className="hq-ivory-title flex items-center gap-2">
            <Building2 className="h-6 w-6 text-[#8c6b32]" />
            <span>Tenant organizations</span>
          </h2>
          <p className="hq-ivory-subtitle">
            Strictly visible to Platform Owner · Isolated per-company configurations
          </p>
        </div>

        <div className="divide-y divide-[#d5c6a8] rounded-lg border border-[#c8b691] bg-[#fcf7ec]">
          {!overview ? (
            <div className="p-5 text-center text-xs text-[#5d5342]">
              Loading registered organizations...
            </div>
          ) : (
            overview.companies.map((c) => (
              <div key={c.companyId} className="p-3.5 flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <div className="text-sm font-bold text-[#101c2f]">{c.displayName}</div>
                  <div className="text-[11px] text-[#5c5140]">
                    ID: <code>{c.companyId}</code> · Plan: {c.planTier} · Profile v{c.profileVersion} · AI Mode:{" "}
                    <strong>{c.aiMode}</strong>
                  </div>
                </div>
                <div className="flex items-center gap-2 text-[11px]">
                  <span className="rounded bg-[#0e1e36] text-[#f3dc9d] px-2 py-0.5 font-semibold">
                    {c.hasCoreContact ? "Identity set" : "Neutral / setup pending"}
                  </span>
                  <span className="rounded border border-[#bfa97d] bg-[#f4e9cf] px-2 py-0.5 text-[#3b2c12] font-medium">
                    {c.status}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
