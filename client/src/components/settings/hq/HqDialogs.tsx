import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  CircleDashed,
  HeartHandshake,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import { WaypointWindow } from "@/components/ui/WaypointWindow";
import { searchSettingsCatalog } from "../../../../../shared/settingsSearchIndex";
import type {
  CompanyIdentityImpactReport,
  Linked501c3SyncPreview,
  SettingsSearchEntry,
  SetupChecklistSummary,
} from "../../../../../shared/companyHeadquartersTypes";
import { cn } from "@/lib/utils";

/* ── 1. Deterministic Zero-AI-Credit Universal Settings Search ── */
interface UniversalSettingsSearchProps {
  actorRole: "client" | "staff" | "company_admin" | "platform_owner";
  onSelectEntry: (entry: SettingsSearchEntry) => void;
}

export function UniversalSettingsSearch({
  actorRole,
  onSelectEntry,
}: UniversalSettingsSearchProps) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const matches = useMemo(
    () => searchSettingsCatalog(query, actorRole, 8),
    [query, actorRole]
  );

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const choose = (entry: SettingsSearchEntry) => {
    onSelectEntry(entry);
    setOpen(false);
    setQuery("");
  };

  return (
    <div ref={containerRef} className="hq-search-shell">
      <div className="hq-search-input-wrap">
        <Search className="h-4 w-4 text-[#d8b86a] shrink-0" />
        <input
          type="text"
          data-testid="hq-find-setting-input"
          aria-label="Find a setting"
          placeholder="Find a setting"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (!open) return;
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActiveIndex((i) => Math.min(matches.length - 1, i + 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActiveIndex((i) => Math.max(0, i - 1));
            } else if (e.key === "Enter" && matches[activeIndex]) {
              e.preventDefault();
              choose(matches[activeIndex].entry);
            } else if (e.key === "Escape") {
              setOpen(false);
            }
          }}
          className="w-full bg-transparent text-sm text-[#f5ebd6] placeholder:text-[#b5a98d] focus:outline-none"
        />
        {query && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => setQuery("")}
            className="text-[#b5a98d] hover:text-[#fff4d4] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {open && (
        <div
          data-testid="hq-find-setting-results"
          className="absolute right-0 mt-1.5 w-full rounded-lg border border-[#b89246] bg-[#07152c] shadow-[0_18px_40px_rgba(0,0,0,0.82)] z-40 overflow-hidden"
        >
          <div className="px-3 py-1.5 border-b border-[#3a2d18] flex items-center justify-between text-[10px] uppercase tracking-wider text-[#c9b386]">
            <span>Instant Settings Index</span>
            <span>Deterministic · 0 AI credits</span>
          </div>
          {matches.length === 0 ? (
            <div className="px-4 py-5 text-center text-xs text-[#b5a98d]">
              No matching settings found for "{query}". Try "logo", "billing email", "501c3", or "AI privacy".
            </div>
          ) : (
            <div className="max-h-72 overflow-y-auto divide-y divide-[#1a2e4d]">
              {matches.map(({ entry }, idx) => (
                <button
                  key={entry.id}
                  type="button"
                  data-testid={`hq-search-result-${entry.id}`}
                  onClick={() => choose(entry)}
                  className={cn(
                    "w-full text-left px-3.5 py-2.5 flex items-start justify-between gap-2 cursor-pointer transition",
                    idx === activeIndex
                      ? "bg-[#152d52] text-[#fff6df]"
                      : "text-[#dfd5be] hover:bg-[#102342]"
                  )}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold">{entry.title}</div>
                    <div className="text-[11px] text-[#a99c82] truncate mt-0.5">
                      {entry.description}
                    </div>
                  </div>
                  <span className="shrink-0 rounded bg-[#0c1d38] border border-[#564221] px-2 py-0.5 text-[10px] text-[#e6c87e] whitespace-nowrap">
                    {entry.tierLabel} · {entry.departmentLabel}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ── 2. Truthful DB-Verified Setup Checklist Window ── */
interface SetupChecklistModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  checklist: SetupChecklistSummary | undefined;
  onJumpToItem: (item: SetupChecklistSummary["items"][number]) => void;
}

export function SetupChecklistModal({
  open,
  onOpenChange,
  checklist,
  onJumpToItem,
}: SetupChecklistModalProps) {
  return (
    <WaypointWindow
      open={open}
      onOpenChange={onOpenChange}
      variant="medium"
      title="Company Setup Checklist"
      description="Verified directly from live database records — never local browser storage."
      footerLeft={
        <span className="text-xs text-[#d6c9ad]">
          {checklist
            ? `${checklist.completedCount} of ${checklist.totalCount} items verified complete`
            : "Loading verification status..."}
        </span>
      }
      footer={
        <button
          type="button"
          onClick={() => onOpenChange(false)}
          className="hq-brass-save-btn !py-1.5 !px-4 !text-xs"
        >
          Done
        </button>
      }
    >
      <div className="space-y-3 text-[#142136]" data-testid="hq-setup-checklist-body">
        {!checklist ? (
          <div className="py-8 text-center text-sm text-[#5b5241]">
            Verifying live company records...
          </div>
        ) : (
          checklist.items.map((item) => (
            <div
              key={item.id}
              className="rounded-lg border border-[#cdbda0] bg-[#fcf7ec] p-3.5 flex items-start justify-between gap-3"
            >
              <div className="flex items-start gap-3 min-w-0">
                <div className="mt-0.5 shrink-0">
                  {item.status === "complete" ? (
                    <CheckCircle2 className="h-5 w-5 text-emerald-700" />
                  ) : item.status === "needs_attention" ? (
                    <AlertTriangle className="h-5 w-5 text-amber-700" />
                  ) : item.status === "incomplete" ? (
                    <AlertCircle className="h-5 w-5 text-rose-700" />
                  ) : (
                    <CircleDashed className="h-5 w-5 text-slate-500" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-sm text-[#101c2f]">{item.title}</span>
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide",
                        item.status === "complete"
                          ? "bg-emerald-900/12 text-emerald-900"
                          : item.status === "needs_attention"
                            ? "bg-amber-900/15 text-amber-950"
                            : item.status === "incomplete"
                              ? "bg-rose-900/12 text-rose-900"
                              : "bg-slate-800/12 text-slate-700"
                      )}
                    >
                      {item.status.replace("_", " ")}
                    </span>
                  </div>
                  <p className="text-xs text-[#4b4335] mt-0.5">{item.statusDetail}</p>
                  <div className="text-[10px] text-[#786b54] mt-1">
                    Verified source: <code>{item.verifiedSource}</code>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onJumpToItem(item);
                  onOpenChange(false);
                }}
                className="shrink-0 inline-flex items-center gap-1 rounded-md border border-[#9e772d] bg-[#f4e6c7] px-2.5 py-1.5 text-xs font-semibold text-[#231908] hover:bg-[#ebd4a3] cursor-pointer"
              >
                <span>Open</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          ))
        )}
      </div>
    </WaypointWindow>
  );
}

/* ── 3. Review Changes Before Save Modal ── */
interface ReviewChangesModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  impact: CompanyIdentityImpactReport;
  isSaving: boolean;
  onConfirmSave: () => void;
  onDiscard: () => void;
}

export function SettingsReviewChangesModal({
  open,
  onOpenChange,
  impact,
  isSaving,
  onConfirmSave,
  onDiscard,
}: ReviewChangesModalProps) {
  return (
    <WaypointWindow
      open={open}
      onOpenChange={onOpenChange}
      variant="medium"
      title="Review Company Changes"
      description="Confirm exact field updates and downstream impact before saving."
      footer={
        <div className="flex items-center justify-between w-full gap-3 flex-wrap">
          <button
            type="button"
            onClick={onDiscard}
            className="rounded-md border border-[#4a3a21] bg-[#0a182e] px-3.5 py-2 text-xs font-semibold text-[#e2d6bc] hover:bg-[#142848] cursor-pointer"
          >
            Discard edits
          </button>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="rounded-md border border-[#3a4d6b] bg-[#0b1b33] px-3.5 py-2 text-xs font-semibold text-[#f4ebd8] hover:bg-[#142a4a] cursor-pointer"
            >
              Keep editing
            </button>
            <button
              type="button"
              data-testid="hq-review-confirm-save"
              disabled={isSaving || impact.diffs.length === 0}
              onClick={onConfirmSave}
              className="hq-brass-save-btn !py-2 !px-5 !text-sm"
            >
              {isSaving ? "Saving..." : "Save changes"}
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-4 text-[#142136]" data-testid="hq-review-changes-body">
        {impact.diffs.length === 0 ? (
          <div className="rounded-lg border border-[#d1c2a5] bg-[#faf3e4] p-5 text-center text-sm text-[#574d3d]">
            No unsaved edits to review.
          </div>
        ) : (
          <>
            <div className="rounded-lg border border-[#c5a059] bg-[#fbf4e4] divide-y divide-[#dfd2b7]">
              {impact.diffs.map((d) => (
                <div key={d.field} className="p-3 grid grid-cols-1 md:grid-cols-12 gap-2 text-xs">
                  <div className="md:col-span-3 font-bold text-[#101c2f]">{d.label}</div>
                  <div className="md:col-span-4 text-[#695e4c] line-through break-all">
                    {d.currentValue || "(empty)"}
                  </div>
                  <div className="md:col-span-5 font-semibold text-emerald-950 bg-emerald-900/10 rounded px-2 py-0.5 break-all">
                    {d.proposedValue || "(empty)"}
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-lg border border-[#cbb995] bg-[#f7efde] p-3.5 space-y-2 text-xs">
              <div className="font-bold text-[#101c2f]">
                Affected Destinations ({impact.totalAffectedDestinations} registered):{" "}
                <span className="text-emerald-900">{impact.verifiedConnectedCount} verified connected</span>
                {impact.partiallyConnectedCount > 0 && (
                  <span className="text-amber-900"> · {impact.partiallyConnectedCount} partial</span>
                )}
                {impact.disconnectedPendingPhase3Count > 0 && (
                  <span className="text-slate-700">
                    {" "}
                    · {impact.disconnectedPendingPhase3Count} pending Phase 3
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {impact.affectedDestinations.map((dest) => (
                  <span
                    key={dest.id}
                    className="rounded border border-[#bfa97d] bg-white px-2 py-0.5 text-[11px] font-medium text-[#1b283d]"
                  >
                    {dest.name} ({dest.pageId})
                  </span>
                ))}
              </div>
              <div className="flex items-start gap-2 pt-1 text-[11px] text-[#574d3d]">
                <ShieldCheck className="h-4 w-4 text-[#8c6b32] shrink-0 mt-0.5" />
                <span>{impact.prospectiveNotice}</span>
              </div>
            </div>
          </>
        )}
      </div>
    </WaypointWindow>
  );
}

/* ── 4. Linked 501(c)(3) Safe Address & Logo Sync Preview Modal ── */
interface Linked501c3SyncPreviewModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  preview: Linked501c3SyncPreview | undefined;
  isApplying: boolean;
  onApplySync: (opts: { syncAddress: boolean; syncLogo: boolean }) => void;
}

export function Linked501c3SyncPreviewModal({
  open,
  onOpenChange,
  preview,
  isApplying,
  onApplySync,
}: Linked501c3SyncPreviewModalProps) {
  const [syncAddress, setSyncAddress] = useState(true);
  const [syncLogo, setSyncLogo] = useState(true);

  return (
    <WaypointWindow
      open={open}
      onOpenChange={onOpenChange}
      variant="medium"
      title="Preview Linked 501(c)(3) Sync"
      description="Explicitly review address and logo updates before syncing to your linked nonprofit record."
      footer={
        <div className="flex items-center justify-end gap-2.5 w-full">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="rounded-md border border-[#3a4d6b] bg-[#0b1b33] px-3.5 py-2 text-xs font-semibold text-[#f4ebd8] hover:bg-[#142a4a] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            data-testid="hq-501c3-apply-sync-btn"
            disabled={isApplying || (!syncAddress && !syncLogo) || !preview?.linkedEntityEnabled}
            onClick={() => onApplySync({ syncAddress, syncLogo })}
            className="hq-brass-save-btn !py-2 !px-4 !text-sm"
          >
            {isApplying ? "Syncing..." : "Apply selected sync"}
          </button>
        </div>
      }
    >
      {!preview ? (
        <div className="py-6 text-center text-sm text-[#5b5241]">Loading 501(c)(3) preview...</div>
      ) : (
        <div className="space-y-4 text-[#142136]" data-testid="hq-501c3-sync-preview-body">
          <div className="rounded-lg border border-[#c5a059] bg-[#fbf4e4] p-3.5 space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#6e4c14]">
              <HeartHandshake className="h-4 w-4" />
              <span>Optional Fields Available to Sync</span>
            </div>

            <label className="flex items-start gap-3 rounded-md border border-[#d6c8ad] bg-white p-3 cursor-pointer">
              <input
                type="checkbox"
                checked={syncAddress}
                onChange={(e) => setSyncAddress(e.target.checked)}
                className="mt-1 h-4 w-4 accent-[#9e772d]"
              />
              <div className="text-xs space-y-1 flex-1">
                <div className="font-bold text-[#101c2f]">Sync Mailing Address</div>
                <div className="text-[#695e4c]">
                  Current 501(c)(3): <code>{preview.addressChange.current501c3Address || "(none)"}</code>
                </div>
                <div className="font-semibold text-emerald-950">
                  Proposed from Company:{" "}
                  <code>{preview.addressChange.proposedFromCompanyAddress || "(none)"}</code>
                </div>
              </div>
            </label>

            <label className="flex items-start gap-3 rounded-md border border-[#d6c8ad] bg-white p-3 cursor-pointer">
              <input
                type="checkbox"
                checked={syncLogo}
                onChange={(e) => setSyncLogo(e.target.checked)}
                className="mt-1 h-4 w-4 accent-[#9e772d]"
              />
              <div className="text-xs space-y-1 flex-1">
                <div className="font-bold text-[#101c2f]">Sync Company Logo</div>
                <div className="text-[#695e4c]">
                  Current 501(c)(3): {preview.logoChange.current501c3LogoUrl ? "Logo set" : "(none)"}
                </div>
                <div className="font-semibold text-emerald-950">
                  Proposed from Company:{" "}
                  {preview.logoChange.proposedFromCompanyLogoUrl ? "Company logo URL" : "(none)"}
                </div>
              </div>
            </label>
          </div>

          <div className="rounded-lg border border-emerald-800/30 bg-emerald-950/5 p-3.5 space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-emerald-950">
              <ShieldCheck className="h-4 w-4 text-emerald-700" />
              <span>Independent 501(c)(3) Fields Guaranteed Untouched</span>
            </div>
            <div className="space-y-1.5">
              {preview.preservedIndependentFields.map((item) => (
                <div key={item.label} className="text-xs text-[#233329]">
                  <strong>{item.label}:</strong> {item.currentValue} —{" "}
                  <span className="text-[#4a5c50]">{item.reason}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </WaypointWindow>
  );
}

/* ── 5. Unsaved Changes Navigation Guard Modal ── */
interface UnsavedChangesModalProps {
  open: boolean;
  onStay: () => void;
  onDiscardAndContinue: () => void;
  onReviewChanges: () => void;
}

export function SettingsUnsavedChangesModal({
  open,
  onStay,
  onDiscardAndContinue,
  onReviewChanges,
}: UnsavedChangesModalProps) {
  return (
    <WaypointWindow
      open={open}
      onOpenChange={(v) => {
        if (!v) onStay();
      }}
      variant="confirm"
      title="Unsaved Company Settings"
      description="You have edited fields that have not been saved yet."
      footer={
        <div className="flex items-center justify-end gap-2 w-full">
          <button
            type="button"
            onClick={onDiscardAndContinue}
            className="rounded-md border border-rose-500/40 bg-rose-950/40 px-3 py-1.5 text-xs font-semibold text-rose-100 hover:bg-rose-900/50 cursor-pointer"
          >
            Discard & leave
          </button>
          <button
            type="button"
            onClick={onStay}
            className="rounded-md border border-[#3a4d6b] bg-[#0b1b33] px-3 py-1.5 text-xs font-semibold text-[#f4ebd8] cursor-pointer"
          >
            Stay here
          </button>
          <button
            type="button"
            onClick={onReviewChanges}
            className="hq-brass-save-btn !py-1.5 !px-4 !text-xs"
          >
            Review changes
          </button>
        </div>
      }
    >
      <p className="text-sm text-[#2c3442]">
        Review and save your changes to persist them across your company, or discard your draft to switch sections without saving.
      </p>
    </WaypointWindow>
  );
}
