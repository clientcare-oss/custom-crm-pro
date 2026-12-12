import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Compass,
  Eye,
  History,
  Info,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import { WaypointWindow } from "@/components/ui/WaypointWindow";
import {
  COMPANY_IDENTITY_DESTINATIONS,
  COMPANY_IDENTITY_FIELD_LABELS,
  applyPatchPreviewToProfile,
  computeIdentityImpactReport,
  getDestinationsForField,
} from "../../../../../shared/companyIdentityRegistry";
import type {
  CompanyIdentityDestination,
  CompanyIdentityFieldKey,
  CompanyProfilePatch,
  CompanyProfileRecord,
  SettingsRevisionRecord,
} from "../../../../../shared/companyHeadquartersTypes";
import { cn } from "@/lib/utils";

type QuickPreviewSurface = "client_portal" | "payment_receipts" | "email_footer";

interface CompanyIdentityInspectorInlineProps {
  currentProfile: CompanyProfileRecord;
  draftPatch: CompanyProfilePatch;
  focusedField: CompanyIdentityFieldKey;
  onOpenFullInspector: (initialDestinationId?: string) => void;
}

/**
 * Inline "Where this appears" wax-sealed envelope + torn-edge live preview slip
 * matching the approved Executive Office reference, backed by real consumer registry data.
 */
export function CompanyIdentityInspectorInline({
  currentProfile,
  draftPatch,
  focusedField,
  onOpenFullInspector,
}: CompanyIdentityInspectorInlineProps) {
  const [surface, setSurface] = useState<QuickPreviewSurface>("payment_receipts");

  const previewProfile = useMemo(
    () => applyPatchPreviewToProfile(currentProfile, draftPatch),
    [currentProfile, draftPatch]
  );

  const impact = useMemo(
    () => computeIdentityImpactReport(currentProfile, draftPatch),
    [currentProfile, draftPatch]
  );

  const fieldDestinations = useMemo(
    () => getDestinationsForField(focusedField),
    [focusedField]
  );

  const activeDest = useMemo(
    () => COMPANY_IDENTITY_DESTINATIONS.find((d) => d.id === surface)!,
    [surface]
  );

  const companyDisplay = previewProfile.companyName || "Your Company Name";
  const careEmailDisplay = previewProfile.clientCareEmail || "Not set yet";
  const billingReplyDisplay =
    previewProfile.billingReplyToEmail || previewProfile.billingEmail || "Not set yet";
  const phoneDisplay = previewProfile.mainPhone || "Not set yet";

  const isFieldDirty = impact.diffs.some((d) => d.field === focusedField);

  return (
    <div className="hq-impact-stage" data-testid="hq-where-this-appears">
      {/* Left: Wax-sealed envelope selector */}
      <div className="hq-wax-envelope">
        <img
          src="/images/company-hq/compass-wax-seal.png"
          alt="Waypoint brass compass wax seal"
          className="hq-wax-seal-img"
        />
        <h3 className="hq-envelope-heading">Where this appears</h3>

        <div className="flex flex-wrap items-center justify-center gap-2 relative z-10">
          {(
            [
              { id: "client_portal", label: "Client portal" },
              { id: "payment_receipts", label: "Receipts" },
              { id: "email_footer", label: "Email footer" },
            ] as const
          ).map((btn) => (
            <button
              key={btn.id}
              type="button"
              data-testid={`hq-preview-tab-${btn.id}`}
              onClick={() => setSurface(btn.id)}
              className={cn("hq-preview-pill", surface === btn.id && "is-active")}
            >
              {btn.label}
            </button>
          ))}
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-[11px] text-[#3a3328] relative z-10">
          <span>
            Inspecting{" "}
            <strong className="text-[#111b2b]">
              {COMPANY_IDENTITY_FIELD_LABELS[focusedField]}
            </strong>{" "}
            · {fieldDestinations.length} registered{" "}
            {fieldDestinations.length === 1 ? "destination" : "destinations"}
          </span>
          <button
            type="button"
            data-testid="hq-open-full-inspector"
            onClick={() => onOpenFullInspector(surface)}
            className="inline-flex items-center gap-1 rounded px-2 py-0.5 font-semibold text-[#6e4c14] underline decoration-[#a8823a] underline-offset-2 hover:text-[#111b2b] cursor-pointer"
          >
            <Eye className="h-3 w-3" />
            Inspect all {COMPANY_IDENTITY_DESTINATIONS.length}
          </button>
        </div>
      </div>

      {/* Right: Torn-edge live preview slip + brass callout pointer */}
      <div className="hq-preview-slip-wrap">
        <div className="hq-preview-slip" data-testid="hq-live-preview-slip">
          <div className="flex items-start justify-between gap-2 border-b border-[#d6c9b0] pb-2.5 mb-3">
            <div className="flex items-center gap-2 min-w-0">
              {previewProfile.logoUrl ? (
                <img
                  src={previewProfile.logoUrl}
                  alt=""
                  className="h-6 w-6 rounded object-contain border border-[#d6c9b0] bg-white p-0.5 shrink-0"
                />
              ) : null}
              <div className="font-serif text-[1.08rem] font-bold text-[#101c2f] truncate">
                {surface === "payment_receipts" && previewProfile.receiptDisplayName
                  ? previewProfile.companyName || previewProfile.receiptDisplayName
                  : companyDisplay}
              </div>
            </div>
            <ConnectionPill status={activeDest.connectionStatus} compact />
          </div>

          {surface === "payment_receipts" && (
            <div className="space-y-1.5 text-[0.84rem] text-[#2c3442]">
              <div className="text-[#596170] text-xs">Billing questions?</div>
              <div
                className={cn(
                  "font-semibold text-[#101c2f] underline decoration-[#8c6b32] underline-offset-2 break-all pr-6",
                  isFieldDirty &&
                    (focusedField === "billingReplyToEmail" || focusedField === "billingEmail") &&
                    "bg-[#f6e3a8]/70 px-1 rounded"
                )}
              >
                {billingReplyDisplay}
              </div>
              {previewProfile.showAddressOnReceipts && previewProfile.mailingAddressFormatted && (
                <div className="text-[11px] text-[#596170] pt-1">
                  {previewProfile.mailingAddressFormatted}
                </div>
              )}
            </div>
          )}

          {surface === "client_portal" && (
            <div className="space-y-1.5 text-[0.84rem] text-[#2c3442]">
              <div className="text-[11px] uppercase tracking-wider text-[#6e5627] font-semibold">
                Parent Portal Support Card
              </div>
              <div className="text-xs text-[#3b4554]">
                Need help? Contact{" "}
                <span className="font-semibold text-[#101c2f] underline decoration-[#8c6b32]">
                  {careEmailDisplay}
                </span>
              </div>
              <div className="text-xs text-[#3b4554]">Phone: {phoneDisplay}</div>
              {previewProfile.portalDomain && (
                <div className="text-[11px] text-[#6e5627] font-medium">
                  https://{previewProfile.portalDomain}
                </div>
              )}
            </div>
          )}

          {surface === "email_footer" && (
            <div className="space-y-1.5 text-[0.82rem] text-[#2c3442]">
              <div className="text-xs text-[#3b4554] leading-snug">
                {previewProfile.supportFooterText ||
                  `Questions? Reach out to ${careEmailDisplay} or call ${phoneDisplay}`}
              </div>
              <div className="text-[11px] text-[#596170] break-all">
                {previewProfile.website || "Website not configured"} · Reply-to:{" "}
                <span className="font-semibold text-[#101c2f]">{billingReplyDisplay}</span>
              </div>
            </div>
          )}
        </div>

        {/* Horizontal machined brass inspection pointer matching reference */}
        <div
          className="hq-brass-callout-pointer"
          aria-hidden="true"
          title="Live preview callout"
        >
          <svg width="60" height="22" viewBox="0 0 60 22" fill="none">
            <defs>
              <linearGradient id="hqBrassArrow" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#f5de9c" />
                <stop offset="50%" stopColor="#c79f4b" />
                <stop offset="100%" stopColor="#7c5b1e" />
              </linearGradient>
            </defs>
            <polygon points="0,11 16,2 16,20" fill="url(#hqBrassArrow)" stroke="#5b4112" strokeWidth="1" />
            <rect x="15" y="9" width="38" height="4" rx="1.5" fill="url(#hqBrassArrow)" stroke="#5b4112" strokeWidth="0.7" />
            <circle cx="53" cy="11" r="5" fill="url(#hqBrassArrow)" stroke="#5b4112" strokeWidth="1" />
          </svg>
        </div>
      </div>
    </div>
  );
}

function ConnectionPill({
  status,
  compact = false,
  onDark = false,
}: {
  status: CompanyIdentityDestination["connectionStatus"];
  compact?: boolean;
  onDark?: boolean;
}) {
  if (status === "verified_connected") {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap",
          onDark
            ? "bg-emerald-500/20 border-emerald-400/50 text-emerald-200"
            : "bg-emerald-900/15 border-emerald-700/35 text-emerald-900"
        )}
      >
        <CheckCircle2 className="h-3 w-3 shrink-0" />
        {compact ? "Connected" : "Verified connected"}
      </span>
    );
  }
  if (status === "partially_connected") {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap",
          onDark
            ? "bg-amber-400/20 border-amber-300/50 text-amber-200"
            : "bg-amber-900/15 border-amber-700/40 text-amber-950"
        )}
      >
        <Clock className="h-3 w-3 shrink-0" />
        {compact ? "Partial" : "Partially connected"}
      </span>
    );
  }
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap",
        onDark
          ? "bg-slate-400/20 border-slate-300/45 text-slate-200"
          : "bg-slate-800/12 border-slate-600/35 text-slate-700"
      )}
    >
      <Info className="h-3 w-3 shrink-0" />
      {compact ? "Phase 3" : "Not yet connected (Phase 3)"}
    </span>
  );
}

interface CompanyIdentityInspectorModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentProfile: CompanyProfileRecord;
  draftPatch: CompanyProfilePatch;
  initialDestinationId?: string;
  canEdit: boolean;
  isSaving: boolean;
  revisions: SettingsRevisionRecord[];
  onApplyChanges: () => void;
  onDiscardDraft: () => void;
  onRollbackRevision: (revisionId: string) => void;
}

/**
 * Full Interactive Company Identity Inspector Window:
 * - Current vs. Proposed values
 * - Exact number & breakdown of affected registered destinations (verified connected vs. Phase 3)
 * - Destination-by-destination preview with brass inspection callout
 * - Explicit prospective-only notice preserving historical receipts & signed agreements
 * - Revision History & one-click Rollback
 */
export function CompanyIdentityInspectorModal({
  open,
  onOpenChange,
  currentProfile,
  draftPatch,
  initialDestinationId,
  canEdit,
  isSaving,
  revisions,
  onApplyChanges,
  onDiscardDraft,
  onRollbackRevision,
}: CompanyIdentityInspectorModalProps) {
  const [selectedDestId, setSelectedDestId] = useState<string>(
    initialDestinationId || COMPANY_IDENTITY_DESTINATIONS[0].id
  );
  const [inspectorTab, setInspectorTab] = useState<"destinations" | "history">("destinations");

  const impact = useMemo(
    () => computeIdentityImpactReport(currentProfile, draftPatch),
    [currentProfile, draftPatch]
  );

  const proposedProfile = useMemo(
    () => applyPatchPreviewToProfile(currentProfile, draftPatch),
    [currentProfile, draftPatch]
  );

  const selectedDest = useMemo(
    () =>
      COMPANY_IDENTITY_DESTINATIONS.find((d) => d.id === selectedDestId) ||
      COMPANY_IDENTITY_DESTINATIONS[0],
    [selectedDestId]
  );

  const hasPendingDiffs = impact.diffs.length > 0;

  return (
    <WaypointWindow
      open={open}
      onOpenChange={onOpenChange}
      variant="large"
      title="Company Identity Inspector"
      description="Verify exactly where your company information appears across client documents, portals, and notices."
      footerLeft={
        <div className="flex items-center gap-2 text-xs text-[#d6c9ad]">
          <ShieldCheck className="h-4 w-4 text-[#e2c275] shrink-0" />
          <span>
            Prospective only: previously issued receipts and signed agreements stay unchanged.
          </span>
        </div>
      }
      footer={
        <div className="flex items-center gap-2.5 flex-wrap">
          {hasPendingDiffs && (
            <button
              type="button"
              onClick={onDiscardDraft}
              className="rounded-md border border-[#3a4d6b] bg-[#0b1b33] px-3.5 py-2 text-xs font-semibold text-[#e6dcc6] hover:bg-[#142a4a] cursor-pointer"
            >
              Cancel draft edits
            </button>
          )}
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="rounded-md border border-[#4a3a21] bg-[#09162b] px-3.5 py-2 text-xs font-semibold text-[#f4ebd8] hover:bg-[#122544] cursor-pointer"
          >
            Close inspector
          </button>
          {canEdit && hasPendingDiffs && (
            <button
              type="button"
              data-testid="hq-inspector-apply-btn"
              disabled={isSaving}
              onClick={onApplyChanges}
              className="hq-brass-save-btn !py-2 !px-4 !text-sm"
            >
              {isSaving ? "Applying..." : `Apply ${impact.diffs.length} change${impact.diffs.length === 1 ? "" : "s"}`}
            </button>
          )}
        </div>
      }
    >
      <div className="space-y-5 text-[#142136]">
        {/* Top Inspector Mode Switch + Honest Connection Summary */}
        <div className="flex items-center justify-between gap-3 flex-wrap border-b border-[#cfc0a2] pb-3">
          <div className="inline-flex rounded-md border border-[#b9a582] bg-[#eadcc0] p-0.5">
            <button
              type="button"
              onClick={() => setInspectorTab("destinations")}
              className={cn(
                "px-3 py-1.5 rounded text-xs font-semibold cursor-pointer",
                inspectorTab === "destinations"
                  ? "bg-[#0e1e36] text-[#fff4d4]"
                  : "text-[#2c3748] hover:text-[#0e1e36]"
              )}
            >
              <Compass className="inline h-3.5 w-3.5 mr-1.5" />
              Destinations & Impact ({COMPANY_IDENTITY_DESTINATIONS.length})
            </button>
            <button
              type="button"
              data-testid="hq-inspector-history-tab"
              onClick={() => setInspectorTab("history")}
              className={cn(
                "px-3 py-1.5 rounded text-xs font-semibold cursor-pointer",
                inspectorTab === "history"
                  ? "bg-[#0e1e36] text-[#fff4d4]"
                  : "text-[#2c3748] hover:text-[#0e1e36]"
              )}
            >
              <History className="inline h-3.5 w-3.5 mr-1.5" />
              Revision History & Rollback ({revisions.length})
            </button>
          </div>

          <div className="flex items-center gap-2 flex-wrap text-xs">
            <span className="rounded bg-[#0e1e36] text-[#f4dfaa] px-2.5 py-1 font-semibold">
              {hasPendingDiffs
                ? `${impact.totalAffectedDestinations} affected destination${impact.totalAffectedDestinations === 1 ? "" : "s"}`
                : `${COMPANY_IDENTITY_DESTINATIONS.length} registered destinations`}
            </span>
            <span className="rounded bg-emerald-900/12 border border-emerald-800/30 text-emerald-950 px-2 py-1 font-medium">
              {hasPendingDiffs
                ? impact.verifiedConnectedCount
                : COMPANY_IDENTITY_DESTINATIONS.filter((d) => d.connectionStatus === "verified_connected").length}{" "}
              verified connected
            </span>
            <span className="rounded bg-amber-900/12 border border-amber-800/30 text-amber-950 px-2 py-1 font-medium">
              {hasPendingDiffs
                ? impact.partiallyConnectedCount
                : COMPANY_IDENTITY_DESTINATIONS.filter((d) => d.connectionStatus === "partially_connected").length}{" "}
              partial
            </span>
            <span className="rounded bg-slate-900/10 border border-slate-700/30 text-slate-800 px-2 py-1 font-medium">
              {hasPendingDiffs
                ? impact.disconnectedPendingPhase3Count
                : COMPANY_IDENTITY_DESTINATIONS.filter((d) => d.connectionStatus === "disconnected_pending_phase3").length}{" "}
              pending Phase 3
            </span>
          </div>
        </div>

        {inspectorTab === "destinations" ? (
          <>
            {/* Pending Diff Table (Current vs Proposed) */}
            {hasPendingDiffs ? (
              <div className="rounded-lg border border-[#b49657] bg-[#fbf4e4] p-3.5 space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-[#6e4c14]">
                  Proposed Changes Ready to Review ({impact.diffs.length})
                </div>
                <div className="divide-y divide-[#dfd2b7]">
                  {impact.diffs.map((diff) => (
                    <div
                      key={diff.field}
                      className="py-2 grid grid-cols-1 md:grid-cols-12 gap-2 items-center text-xs"
                    >
                      <div className="md:col-span-3 font-bold text-[#101c2f]">{diff.label}</div>
                      <div className="md:col-span-4 text-[#695e4c] line-through break-all">
                        {diff.currentValue || "(empty)"}
                      </div>
                      <div className="md:col-span-5 font-semibold text-[#0d3c26] bg-emerald-900/10 rounded px-2 py-1 break-all">
                        {diff.proposedValue || "(empty)"}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="rounded-lg border border-[#cfc0a2] bg-[#f7efde] px-3.5 py-2.5 text-xs text-[#443d30] flex items-center gap-2">
                <Info className="h-4 w-4 text-[#8c6b32] shrink-0" />
                <span>
                  Showing your currently saved company identity (v{currentProfile.version}). Edit any field on the Business Profile folder to preview proposed changes here before saving.
                </span>
              </div>
            )}

            {/* Two-column destination directory + live visual card */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-5 space-y-1.5 max-h-[360px] overflow-y-auto pr-1">
                {COMPANY_IDENTITY_DESTINATIONS.map((dest) => {
                  const isAffected = impact.affectedDestinations.some((a) => a.id === dest.id);
                  const isSelected = dest.id === selectedDest.id;
                  return (
                    <button
                      key={dest.id}
                      type="button"
                      onClick={() => setSelectedDestId(dest.id)}
                      className={cn(
                        "w-full text-left rounded-md border px-3 py-2.5 transition cursor-pointer",
                        isSelected
                          ? "bg-[#0e1e36] border-[#c5a059] text-[#fff6df] shadow"
                          : "bg-[#faf3e4] border-[#d3c4a5] text-[#142136] hover:border-[#a8823a]"
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-xs">{dest.name}</span>
                        <span
                          className={cn(
                            "text-[10px] font-mono px-1.5 py-0.5 rounded",
                            isSelected ? "bg-[#c5a059]/25 text-[#f3dc9d]" : "bg-[#e7dac0] text-[#5c4820]"
                          )}
                        >
                          {dest.pageId}
                        </span>
                      </div>
                      <div className="mt-1.5 flex items-center justify-between gap-2">
                        <ConnectionPill status={dest.connectionStatus} compact onDark={isSelected} />
                        {isAffected && (
                          <span
                            className={cn(
                              "text-[10px] font-bold",
                              isSelected ? "text-[#f3dc9d]" : "text-[#7a5411]"
                            )}
                          >
                            Updated by draft
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="lg:col-span-7 rounded-lg border border-[#c6b593] bg-[#fdf9f0] p-4 space-y-3">
                <div className="flex items-start justify-between gap-2 border-b border-[#dfd2b7] pb-2.5">
                  <div>
                    <h4 className="font-serif text-lg font-bold text-[#101c2f]">
                      {selectedDest.name}
                    </h4>
                    <div className="text-[11px] text-[#5e5545]">
                      Route: <code>{selectedDest.route}</code> · Page ID:{" "}
                      <strong>{selectedDest.pageId}</strong>
                    </div>
                  </div>
                  <ConnectionPill status={selectedDest.connectionStatus} />
                </div>

                {/* Truthful connection status notice */}
                <div
                  className={cn(
                    "rounded-md border px-3 py-2 text-xs leading-relaxed flex items-start gap-2",
                    selectedDest.connectionStatus === "verified_connected"
                      ? "bg-emerald-950/5 border-emerald-700/30 text-emerald-950"
                      : selectedDest.connectionStatus === "partially_connected"
                        ? "bg-amber-950/5 border-amber-700/35 text-amber-950"
                        : "bg-slate-900/5 border-slate-600/30 text-slate-800"
                  )}
                >
                  {selectedDest.connectionStatus === "verified_connected" ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
                  )}
                  <span>{selectedDest.connectionNote}</span>
                </div>

                {/* Live field mapping preview */}
                <div className="rounded-md border border-[#d6c9ae] bg-white p-3.5 space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#6e5627]">
                    Fields Rendered in This Destination (Preview)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    {selectedDest.consumedFields.slice(0, 8).map((fk) => {
                      const val =
                        fk === "primaryAccentHex"
                          ? proposedProfile.branding.primaryAccentHex
                          : fk === "secondaryAccentHex"
                            ? proposedProfile.branding.secondaryAccentHex
                            : fk === "portalHeadline"
                              ? proposedProfile.branding.portalHeadline
                              : fk === "showAddressOnReceipts"
                                ? proposedProfile.showAddressOnReceipts
                                  ? "Shown"
                                  : "Hidden"
                                : String((proposedProfile as unknown as Record<string, unknown>)[fk] ?? "");
                      const changed = impact.diffs.some((d) => d.field === fk);
                      return (
                        <div
                          key={fk}
                          className={cn(
                            "rounded border px-2.5 py-1.5",
                            changed
                              ? "border-[#b88f3b] bg-[#fbf0cf]/70"
                              : "border-[#e6dcc6] bg-[#faf7f0]"
                          )}
                        >
                          <div className="text-[10px] uppercase tracking-wide text-[#6b5d44] font-semibold">
                            {COMPANY_IDENTITY_FIELD_LABELS[fk]}
                          </div>
                          <div className="font-semibold text-[#111b2b] break-all mt-0.5">
                            {val || <span className="italic text-[#7c7467]">(Not set)</span>}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="text-[11px] text-[#554d3f] bg-[#f4ebda] rounded px-3 py-2 border border-[#ded1b5]">
                  <strong>Historical Record Protection:</strong> {selectedDest.prospectivePolicyNote}
                </div>
              </div>
            </div>
          </>
        ) : (
          /* Revision History & One-Click Rollback Tab */
          <div className="space-y-3 max-h-[430px] overflow-y-auto pr-1">
            {revisions.length === 0 ? (
              <div className="rounded-lg border border-[#d3c4a5] bg-[#faf3e4] p-6 text-center text-sm text-[#574d3d]">
                No saved profile revisions recorded yet for this company. Every future save is logged here with secret redaction and one-click rollback.
              </div>
            ) : (
              revisions.map((rev) => (
                <div
                  key={rev.id}
                  className="rounded-lg border border-[#ccbba0] bg-[#fcf7ec] p-3.5 flex items-start justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="rounded bg-[#0e1e36] text-[#f3dc9d] text-[10px] font-mono px-2 py-0.5 font-semibold">
                        v{rev.versionBefore} → v{rev.versionAfter}
                      </span>
                      <span className="font-semibold text-xs text-[#101c2f]">{rev.summary}</span>
                      {rev.rolledBackFromRevisionId && (
                        <span className="rounded bg-amber-900/15 text-amber-950 text-[10px] px-1.5 py-0.5 font-semibold">
                          Rollback
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[#5e5545]">
                      By <strong>{rev.actorName}</strong> ({rev.actorRole}) ·{" "}
                      {new Date(rev.createdAt).toLocaleString()} · Fields:{" "}
                      {rev.changedFields.join(", ")}
                    </div>
                  </div>
                  {canEdit && (
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => onRollbackRevision(rev.id)}
                      className="shrink-0 inline-flex items-center gap-1.5 rounded-md border border-[#9e772d] bg-[#f3e5c5] px-3 py-1.5 text-xs font-semibold text-[#2d1e07] hover:bg-[#ead4a1] cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Restore prior state
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </WaypointWindow>
  );
}
