import React, { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  HeartHandshake,
  Loader2,
  RefreshCw,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { HqFolderTabBar, type HqFolderTabOption } from "./HqFolderTabBar";
import { CompanyIdentityInspectorInline } from "./CompanyIdentityInspector";
import {
  applyPatchPreviewToProfile,
  getDestinationsForField,
} from "../../../../../shared/companyIdentityRegistry";
import type {
  BusinessProfileTabId,
  CompanyIdentityFieldKey,
  CompanyProfilePatch,
  CompanyProfileRecord,
} from "../../../../../shared/companyHeadquartersTypes";

const BUSINESS_PROFILE_TABS: readonly HqFolderTabOption[] = [
  { id: "contact", label: "Contact" },
  { id: "address", label: "Address" },
  { id: "business_details", label: "Business details" },
  { id: "logo", label: "Logo" },
];

interface HqBusinessProfileFolderProps {
  profile: CompanyProfileRecord;
  draftPatch: CompanyProfilePatch;
  activeTab: BusinessProfileTabId;
  canEdit: boolean;
  onSelectTab: (tab: BusinessProfileTabId) => void;
  onPatchChange: (updater: (prev: CompanyProfilePatch) => CompanyProfilePatch) => void;
  onOpenFullInspector: (initialDestinationId?: string) => void;
  onOpen501c3SyncPreview: () => void;
  onNavigateGiving: () => void;
}

export function HqBusinessProfileFolder({
  profile,
  draftPatch,
  activeTab,
  canEdit,
  onSelectTab,
  onPatchChange,
  onOpenFullInspector,
  onOpen501c3SyncPreview,
  onNavigateGiving,
}: HqBusinessProfileFolderProps) {
  const [focusedField, setFocusedField] =
    useState<CompanyIdentityFieldKey>("billingReplyToEmail");
  const [showExtraContactFields, setShowExtraContactFields] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const effective = useMemo(
    () => applyPatchPreviewToProfile(profile, draftPatch),
    [profile, draftPatch]
  );

  const unresolvedConflicts = profile.legacyMigrationConflicts.filter((c) => !c.resolved);

  const setField = <K extends keyof CompanyProfilePatch>(
    key: K,
    value: CompanyProfilePatch[K]
  ) => {
    onPatchChange((prev) => ({ ...prev, [key]: value }));
  };

  const setLinked501c3Field = (
    key: keyof CompanyProfileRecord["linked501c3"],
    value: string | boolean | null
  ) => {
    onPatchChange((prev) => ({
      ...prev,
      linked501c3: {
        ...(prev.linked501c3 ?? {}),
        [key]: value,
      },
    }));
  };

  const handleLogoFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      toast.error("Logo file exceeds the 4 MB limit.");
      return;
    }
    const lowerName = file.name.toLowerCase();
    if (lowerName.endsWith(".svg") || file.type.includes("svg")) {
      toast.error("SVG files are blocked for security. Upload PNG, JPG, WEBP, or GIF.");
      return;
    }

    setUploadingLogo(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/upload-logo", {
        method: "POST",
        body: formData,
        credentials: "include",
      });
      const data = (await res.json().catch(() => ({}))) as {
        url?: string;
        logoUrl?: string;
        error?: string;
      };
      if (!res.ok || !(data.logoUrl || data.url)) {
        throw new Error(data.error || `Upload failed (${res.status})`);
      }
      const uploadedUrl = data.logoUrl || data.url || null;
      setField("logoUrl", uploadedUrl);
      setFocusedField("logoUrl");
      toast.success("Logo uploaded. Click Save changes to publish across your company.");
    } catch (err: any) {
      toast.error(err?.message || "Failed to upload company logo.");
    } finally {
      setUploadingLogo(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const renderInspectPin = (field: CompanyIdentityFieldKey) => {
    const count = getDestinationsForField(field).length;
    return (
      <button
        type="button"
        onClick={() => {
          setFocusedField(field);
          onOpenFullInspector();
        }}
        title={`Inspect ${count} registered destinations for this field`}
        className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold text-[#775417] hover:bg-[#d8b86a]/30 cursor-pointer"
      >
        <Eye className="h-3 w-3" />
        <span>{count}</span>
      </button>
    );
  };

  return (
    <div className="hq-folder-case" data-testid="hq-business-profile-folder">
      <div className="hq-folder-clasp" aria-hidden="true" />

      <HqFolderTabBar
        tabs={BUSINESS_PROFILE_TABS.map((t) =>
          t.id === "business_details" && unresolvedConflicts.length > 0
            ? { ...t, badgeCount: unresolvedConflicts.length }
            : t
        )}
        activeTabId={activeTab}
        onSelectTab={(id) => onSelectTab(id as BusinessProfileTabId)}
        ariaLabel="Business profile tabs"
      />

      <div className="hq-ivory-sheet">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h2 className="hq-ivory-title">Business profile</h2>
            <p className="hq-ivory-subtitle">Used across your company</p>
          </div>
          {!canEdit && (
            <span className="rounded-md border border-[#9e772d]/45 bg-[#ebdcb8] px-2.5 py-1 text-[11px] font-semibold text-[#4c350d]">
              Read-only · Company Admin required to edit
            </span>
          )}
        </div>

        {/* ── TAB 1: CONTACT ── */}
        {activeTab === "contact" && (
          <div className="mt-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4">
              <div>
                <label htmlFor="hq-field-mainPhone" className="hq-ivory-label">
                  <span>Main phone</span>
                  {renderInspectPin("mainPhone")}
                </label>
                <input
                  id="hq-field-mainPhone"
                  type="text"
                  disabled={!canEdit}
                  value={effective.mainPhone}
                  placeholder="(404) 555-0142"
                  onFocus={() => setFocusedField("mainPhone")}
                  onChange={(e) => setField("mainPhone", e.target.value)}
                  className="hq-ivory-input"
                />
              </div>

              <div>
                <label htmlFor="hq-field-clientCareEmail" className="hq-ivory-label">
                  <span>Client care email</span>
                  {renderInspectPin("clientCareEmail")}
                </label>
                <input
                  id="hq-field-clientCareEmail"
                  type="email"
                  disabled={!canEdit}
                  value={effective.clientCareEmail}
                  placeholder="care@yourpractice.com"
                  onFocus={() => setFocusedField("clientCareEmail")}
                  onChange={(e) => setField("clientCareEmail", e.target.value)}
                  className="hq-ivory-input"
                />
              </div>

              <div>
                <label htmlFor="hq-field-billingReplyToEmail" className="hq-ivory-label">
                  <span>Billing reply-to</span>
                  {renderInspectPin("billingReplyToEmail")}
                </label>
                <input
                  id="hq-field-billingReplyToEmail"
                  type="email"
                  disabled={!canEdit}
                  value={effective.billingReplyToEmail}
                  placeholder="billing@yourpractice.com"
                  onFocus={() => setFocusedField("billingReplyToEmail")}
                  onChange={(e) => setField("billingReplyToEmail", e.target.value)}
                  className="hq-ivory-input"
                />
              </div>

              <div>
                <label htmlFor="hq-field-website" className="hq-ivory-label">
                  <span>Website</span>
                  {renderInspectPin("website")}
                </label>
                <input
                  id="hq-field-website"
                  type="text"
                  disabled={!canEdit}
                  value={effective.website}
                  placeholder="https://yourpractice.com"
                  onFocus={() => setFocusedField("website")}
                  onChange={(e) => setField("website", e.target.value)}
                  className="hq-ivory-input"
                />
              </div>
            </div>

            {/* Clean disclosure for decoupled Billing Email & Support Footer */}
            <div className="mt-3">
              <button
                type="button"
                onClick={() => setShowExtraContactFields((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6e4c14] hover:text-[#111b2b] cursor-pointer"
              >
                {showExtraContactFields ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
                <span>
                  {showExtraContactFields ? "Hide" : "Show"} separate billing email & support footer text
                </span>
              </button>

              {showExtraContactFields && (
                <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-4 rounded-md border border-[#cdb992] bg-[#faf3e4]/80 p-3.5">
                  <div>
                    <label htmlFor="hq-field-billingEmail" className="hq-ivory-label">
                      <span>Primary billing email (decoupled from Client Care)</span>
                      {renderInspectPin("billingEmail")}
                    </label>
                    <input
                      id="hq-field-billingEmail"
                      type="email"
                      disabled={!canEdit}
                      value={effective.billingEmail}
                      placeholder="accounting@yourpractice.com"
                      onFocus={() => setFocusedField("billingEmail")}
                      onChange={(e) => setField("billingEmail", e.target.value)}
                      className="hq-ivory-input"
                    />
                  </div>
                  <div>
                    <label htmlFor="hq-field-supportFooterText" className="hq-ivory-label">
                      <span>Receipt & email support footer line</span>
                      {renderInspectPin("supportFooterText")}
                    </label>
                    <input
                      id="hq-field-supportFooterText"
                      type="text"
                      disabled={!canEdit}
                      value={effective.supportFooterText}
                      placeholder="Questions? Email care@yourpractice.com or call (404) 555-0142"
                      onFocus={() => setFocusedField("supportFooterText")}
                      onChange={(e) => setField("supportFooterText", e.target.value)}
                      className="hq-ivory-input"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Signature "Where this appears" wax-sealed envelope + live torn preview slip */}
            <CompanyIdentityInspectorInline
              currentProfile={profile}
              draftPatch={draftPatch}
              focusedField={focusedField}
              onOpenFullInspector={onOpenFullInspector}
            />
          </div>
        )}

        {/* ── TAB 2: ADDRESS ── */}
        {activeTab === "address" && (
          <div className="mt-5 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <label htmlFor="hq-field-mailingStreet" className="hq-ivory-label">
                  <span>Mailing street address or PO Box</span>
                  {renderInspectPin("mailingStreet")}
                </label>
                <input
                  id="hq-field-mailingStreet"
                  type="text"
                  disabled={!canEdit}
                  value={effective.mailingStreet}
                  placeholder="PO Box 724944"
                  onFocus={() => setFocusedField("mailingStreet")}
                  onChange={(e) => setField("mailingStreet", e.target.value)}
                  className="hq-ivory-input"
                />
              </div>

              <div>
                <label htmlFor="hq-field-mailingCity" className="hq-ivory-label">
                  <span>City</span>
                </label>
                <input
                  id="hq-field-mailingCity"
                  type="text"
                  disabled={!canEdit}
                  value={effective.mailingCity}
                  placeholder="Atlanta"
                  onFocus={() => setFocusedField("mailingCity")}
                  onChange={(e) => setField("mailingCity", e.target.value)}
                  className="hq-ivory-input"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="hq-field-mailingState" className="hq-ivory-label">
                    <span>State</span>
                  </label>
                  <input
                    id="hq-field-mailingState"
                    type="text"
                    disabled={!canEdit}
                    value={effective.mailingState}
                    placeholder="GA"
                    onFocus={() => setFocusedField("mailingState")}
                    onChange={(e) => setField("mailingState", e.target.value)}
                    className="hq-ivory-input"
                  />
                </div>
                <div>
                  <label htmlFor="hq-field-mailingZip" className="hq-ivory-label">
                    <span>ZIP / Postal code</span>
                  </label>
                  <input
                    id="hq-field-mailingZip"
                    type="text"
                    disabled={!canEdit}
                    value={effective.mailingZip}
                    placeholder="31139"
                    onFocus={() => setFocusedField("mailingZip")}
                    onChange={(e) => setField("mailingZip", e.target.value)}
                    className="hq-ivory-input"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="hq-field-mailingCountry" className="hq-ivory-label">
                  <span>Country</span>
                </label>
                <input
                  id="hq-field-mailingCountry"
                  type="text"
                  disabled={!canEdit}
                  value={effective.mailingCountry}
                  placeholder="United States"
                  onFocus={() => setFocusedField("mailingCountry")}
                  onChange={(e) => setField("mailingCountry", e.target.value)}
                  className="hq-ivory-input"
                />
              </div>

              <div>
                <label htmlFor="hq-field-physicalAddress" className="hq-ivory-label">
                  <span>Physical office address (optional)</span>
                </label>
                <input
                  id="hq-field-physicalAddress"
                  type="text"
                  disabled={!canEdit}
                  value={effective.physicalAddress}
                  placeholder="Optional in-person office address"
                  onFocus={() => setFocusedField("physicalAddress")}
                  onChange={(e) => setField("physicalAddress", e.target.value)}
                  className="hq-ivory-input"
                />
              </div>
            </div>

            <div className="rounded-md border border-[#ccb994] bg-[#faf3e4] p-3.5 flex items-center justify-between gap-4 flex-wrap">
              <div>
                <div className="text-xs font-bold text-[#101c2f]">
                  Formatted Mailing Line:{" "}
                  <span className="font-normal text-[#3b4454]">
                    {effective.mailingAddressFormatted || "(Incomplete mailing address)"}
                  </span>
                </div>
                <div className="text-[11px] text-[#5e5545] mt-0.5">
                  Show mailing address on newly issued payment receipts and formal notices.
                </div>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#142136] cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!canEdit}
                  checked={effective.showAddressOnReceipts}
                  onChange={(e) => setField("showAddressOnReceipts", e.target.checked)}
                  className="h-4 w-4 accent-[#9e772d]"
                />
                <span>Show on receipts</span>
              </label>
            </div>
          </div>
        )}

        {/* ── TAB 3: BUSINESS DETAILS (+ Linked 501(c)(3) Entity) ── */}
        {activeTab === "business_details" && (
          <div className="mt-5 space-y-5">
            {unresolvedConflicts.length > 0 && (
              <div className="rounded-lg border border-amber-700/50 bg-amber-950/10 p-3.5 space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="h-4 w-4 text-amber-800 shrink-0 mt-0.5" />
                    <div className="text-xs text-[#2b1f0b]">
                      <div className="font-bold">
                        Legacy settings conflict detected ({unresolvedConflicts.length})
                      </div>
                      <p className="mt-0.5 text-[#54401f]">
                        Earlier settings stored different values across legacy tables. Neither was silently erased — confirm your preferred contact values and mark resolved on save.
                      </p>
                    </div>
                  </div>
                  {canEdit && (
                    <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5b3d0b] shrink-0 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(draftPatch.resolveLegacyConflicts)}
                        onChange={(e) => setField("resolveLegacyConflicts", e.target.checked)}
                        className="h-4 w-4 accent-[#9e772d]"
                      />
                      <span>Mark resolved</span>
                    </label>
                  )}
                </div>
                {unresolvedConflicts.map((c, idx) => (
                  <div
                    key={idx}
                    className="rounded border border-amber-700/25 bg-[#fffaf0] px-2.5 py-1.5 text-[11px] text-[#3a2c16]"
                  >
                    <strong>{c.field}:</strong> {c.sourceA.label} = <code>{c.sourceA.value}</code>{" "}
                    vs. {c.sourceB.label} = <code>{c.sourceB.value}</code> (currently using{" "}
                    <code>{c.keptValue}</code>)
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="hq-field-companyName" className="hq-ivory-label">
                  <span>Company display name</span>
                  {renderInspectPin("companyName")}
                </label>
                <input
                  id="hq-field-companyName"
                  type="text"
                  disabled={!canEdit}
                  value={effective.companyName}
                  placeholder="Your Advocacy Practice Name"
                  onFocus={() => setFocusedField("companyName")}
                  onChange={(e) => setField("companyName", e.target.value)}
                  className="hq-ivory-input"
                />
              </div>

              <div>
                <label htmlFor="hq-field-legalBusinessName" className="hq-ivory-label">
                  <span>Legal business name</span>
                  {renderInspectPin("legalBusinessName")}
                </label>
                <input
                  id="hq-field-legalBusinessName"
                  type="text"
                  disabled={!canEdit}
                  value={effective.legalBusinessName}
                  placeholder="Practice Legal Entity, LLC"
                  onFocus={() => setFocusedField("legalBusinessName")}
                  onChange={(e) => setField("legalBusinessName", e.target.value)}
                  className="hq-ivory-input"
                />
              </div>

              <div>
                <label htmlFor="hq-field-receiptDisplayName" className="hq-ivory-label">
                  <span>Receipt header name</span>
                  {renderInspectPin("receiptDisplayName")}
                </label>
                <input
                  id="hq-field-receiptDisplayName"
                  type="text"
                  disabled={!canEdit}
                  value={effective.receiptDisplayName}
                  placeholder="PRACTICE NAME"
                  onFocus={() => setFocusedField("receiptDisplayName")}
                  onChange={(e) => setField("receiptDisplayName", e.target.value)}
                  className="hq-ivory-input"
                />
              </div>

              <div>
                <label htmlFor="hq-field-timezone" className="hq-ivory-label">
                  <span>Default company timezone</span>
                </label>
                <select
                  id="hq-field-timezone"
                  disabled={!canEdit}
                  value={effective.timezone}
                  onChange={(e) => setField("timezone", e.target.value)}
                  className="hq-ivory-input"
                >
                  <option value="America/New_York">Eastern Time (America/New_York)</option>
                  <option value="America/Chicago">Central Time (America/Chicago)</option>
                  <option value="America/Denver">Mountain Time (America/Denver)</option>
                  <option value="America/Los_Angeles">Pacific Time (America/Los_Angeles)</option>
                  <option value="America/Phoenix">Arizona (America/Phoenix)</option>
                  <option value="Pacific/Honolulu">Hawaii (Pacific/Honolulu)</option>
                </select>
              </div>

              <div>
                <label htmlFor="hq-field-leadAdvocateName" className="hq-ivory-label">
                  <span>Practice owner / Lead Advocate name</span>
                </label>
                <input
                  id="hq-field-leadAdvocateName"
                  type="text"
                  disabled={!canEdit}
                  value={effective.leadAdvocateName}
                  placeholder="Lead Special Education Advocate"
                  onFocus={() => setFocusedField("leadAdvocateName")}
                  onChange={(e) => setField("leadAdvocateName", e.target.value)}
                  className="hq-ivory-input"
                />
              </div>

              <div>
                <label htmlFor="hq-field-leadAdvocateTitle" className="hq-ivory-label">
                  <span>Lead Advocate title</span>
                </label>
                <input
                  id="hq-field-leadAdvocateTitle"
                  type="text"
                  disabled={!canEdit}
                  value={effective.leadAdvocateTitle}
                  placeholder="Lead Special Education Advocate"
                  onFocus={() => setFocusedField("leadAdvocateTitle")}
                  onChange={(e) => setField("leadAdvocateTitle", e.target.value)}
                  className="hq-ivory-input"
                />
              </div>
            </div>

            {/* Approved Optional Linked 501(c)(3) Entity Card */}
            <div
              id="hq-section-linked-501c3"
              data-testid="hq-linked-501c3-card"
              className="rounded-lg border border-[#b69859] bg-[#faf3e2] p-4 space-y-3.5"
            >
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div className="flex items-start gap-2.5">
                  <div className="rounded-md bg-[#0e1e36] p-2 text-[#f3dc9d] shrink-0">
                    <HeartHandshake className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="font-serif text-base font-bold text-[#101c2f]">
                      Linked 501(c)(3) Entity (Optional)
                    </h3>
                    <p className="text-xs text-[#544b3c]">
                      Preserve independent nonprofit legal identity, EIN, tax receipt boilerplate, and financial records. Daily charitable operations stay inside <code>/giving</code>.
                    </p>
                  </div>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-bold text-[#101c2f] cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!canEdit}
                    checked={effective.linked501c3.enabled}
                    onChange={(e) => setLinked501c3Field("enabled", e.target.checked)}
                    className="h-4 w-4 accent-[#9e772d]"
                  />
                  <span>Enable linked 501(c)(3)</span>
                </label>
              </div>

              {effective.linked501c3.enabled && (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    <div>
                      <label className="hq-ivory-label">
                        <span>501(c)(3) Legal Entity Name</span>
                      </label>
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={effective.linked501c3.entityName}
                        placeholder="e.g., Waypoint Education Foundation"
                        onChange={(e) => setLinked501c3Field("entityName", e.target.value)}
                        className="hq-ivory-input"
                      />
                    </div>
                    <div>
                      <label className="hq-ivory-label">
                        <span>Federal Tax ID (EIN)</span>
                      </label>
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={effective.linked501c3.ein}
                        placeholder="XX-XXXXXXX"
                        onChange={(e) => setLinked501c3Field("ein", e.target.value)}
                        className="hq-ivory-input"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="hq-ivory-label">
                        <span>Tax-Deductible Receipt Boilerplate (Independent)</span>
                      </label>
                      <textarea
                        rows={2}
                        disabled={!canEdit}
                        value={effective.linked501c3.taxReceiptBoilerplate}
                        placeholder="No goods or services were provided in exchange for this contribution..."
                        onChange={(e) =>
                          setLinked501c3Field("taxReceiptBoilerplate", e.target.value)
                        }
                        className="hq-ivory-textarea"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 flex-wrap pt-2 border-t border-[#d8cab0]">
                    <div className="text-[11px] text-[#554b3c]">
                      501(c)(3) Mailing Address:{" "}
                      <strong>{effective.linked501c3.mailingAddress || "(Not synced)"}</strong>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={onNavigateGiving}
                        className="rounded-md border border-[#b49b6c] bg-[#f4e8cd] px-3 py-1.5 text-xs font-semibold text-[#1a263a] hover:bg-[#ebdab3] cursor-pointer"
                      >
                        Open Giving & Impact
                      </button>
                      {canEdit && (
                        <button
                          type="button"
                          data-testid="hq-open-501c3-sync-preview"
                          onClick={onOpen501c3SyncPreview}
                          className="inline-flex items-center gap-1.5 rounded-md bg-[#0e1e36] border border-[#c5a059] px-3 py-1.5 text-xs font-semibold text-[#f3dc9d] hover:bg-[#172e50] cursor-pointer"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          Preview Address & Logo Sync
                        </button>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* ── TAB 4: LOGO ── */}
        {activeTab === "logo" && (
          <div id="hq-section-logo-upload" className="mt-5 space-y-4">
            <div className="rounded-lg border border-[#c8b691] bg-[#faf3e4] p-5 flex flex-col md:flex-row items-center gap-6">
              <div className="h-28 w-28 rounded-xl border-2 border-[#b4914a] bg-[#09182e] flex items-center justify-center overflow-hidden shrink-0 shadow-inner">
                {effective.logoUrl ? (
                  <img
                    src={effective.logoUrl}
                    alt="Company logo preview"
                    className="h-full w-full object-contain p-2"
                  />
                ) : (
                  <Building2 className="h-10 w-10 text-[#c5a059]/70" />
                )}
              </div>

              <div className="flex-1 space-y-2.5 min-w-0">
                <h3 className="font-serif text-lg font-bold text-[#101c2f]">
                  Official Company Logo
                </h3>
                <p className="text-xs text-[#4b4335] leading-relaxed">
                  Uploaded directly to secure company-isolated storage via <code>/api/upload-logo</code>. Accepts PNG, JPG, WEBP, or GIF up to 4 MB (SVG blocked for security).
                </p>

                <div className="flex items-center gap-2.5 flex-wrap pt-1">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    onChange={handleLogoFileSelected}
                    className="hidden"
                    disabled={!canEdit || uploadingLogo}
                  />
                  {canEdit && (
                    <button
                      type="button"
                      data-testid="hq-upload-logo-btn"
                      disabled={uploadingLogo}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-2 rounded-md bg-[#0e1e36] border border-[#c5a059] px-4 py-2 text-xs font-semibold text-[#f3dc9d] hover:bg-[#172e50] cursor-pointer"
                    >
                      {uploadingLogo ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Upload className="h-3.5 w-3.5" />
                      )}
                      {uploadingLogo ? "Uploading..." : "Upload logo image"}
                    </button>
                  )}
                  {canEdit && effective.logoUrl && (
                    <button
                      type="button"
                      onClick={() => setField("logoUrl", null)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-rose-800/35 bg-rose-950/10 px-3 py-2 text-xs font-semibold text-rose-900 hover:bg-rose-950/15 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remove logo
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div>
              <label htmlFor="hq-field-logoUrl" className="hq-ivory-label">
                <span>Or paste an HTTPS logo URL directly</span>
                {renderInspectPin("logoUrl")}
              </label>
              <input
                id="hq-field-logoUrl"
                type="url"
                disabled={!canEdit}
                value={effective.logoUrl || ""}
                placeholder="https://..."
                onFocus={() => setFocusedField("logoUrl")}
                onChange={(e) => setField("logoUrl", e.target.value.trim() || null)}
                className="hq-ivory-input"
              />
            </div>

            {effective.logoUrl && (
              <div className="rounded-md border border-emerald-800/30 bg-emerald-950/5 px-3.5 py-2 text-xs text-emerald-950 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
                <span>
                  Logo preview active. Verified connected destinations (Payment Receipts & Intake Forms) will display this logo once saved.
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
