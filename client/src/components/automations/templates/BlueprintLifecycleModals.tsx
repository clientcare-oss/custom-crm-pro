/**
 * client/src/components/automations/templates/BlueprintLifecycleModals.tsx
 *
 * Phase 5 — Automation Templates ("The Blueprint Archive" · PG-013-TPL)
 * Waypoint Document Holder (`WaypointWindow`) dialogs for:
 *  1. DuplicateInstallAndDraftModal (Sections 16 & 17) — "Your company already uses this automation."
 *     + Open existing automation / Create another draft / Cancel + Draft creation review
 *  2. SaveAsTemplateModal (Section 18) — Reusable from Factory Floor, Assembly Workshop & Archive;
 *     collects metadata, strips PII/credentials, and reports exactly what was sanitized.
 *  3. TemplateVersionHistoryModal (Section 19) — Version history audit log + diff review + explicit confirmation.
 *  4. ManageBlueprintCategoriesModal (Section 9) — Company-managed custom categories.
 */

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FolderPlus,
  GitBranch,
  History,
  Loader2,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { WaypointWindow } from "@/components/ui/WaypointWindow";
import type {
  BlueprintArchiveEnrichedTemplate,
  BlueprintDuplicateCheckResult,
  SaveAutomationAsTemplateInput,
  SaveAutomationAsTemplateResult,
  TemplateVersionDiffSummary,
} from "@shared/automationBlueprintTemplatesTypes";
import { DEFAULT_BLUEPRINT_CATEGORIES } from "@shared/automationBlueprintTemplatesTypes";
import type { WorkshopWorkflowGraph } from "@shared/automationWorkshopGraph";

// ─── 1. USE TEMPLATE + DUPLICATE PROTECTION MODAL (Sections 16 & 17) ─────────

export function DuplicateInstallAndDraftModal({
  open,
  onOpenChange,
  template,
  duplicateCheck,
  isInstalling,
  onOpenExistingAutomation,
  onConfirmCreateDraft,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  template: BlueprintArchiveEnrichedTemplate | null;
  duplicateCheck: BlueprintDuplicateCheckResult | null;
  isInstalling: boolean;
  onOpenExistingAutomation: (automationId: number) => void;
  onConfirmCreateDraft: (customName?: string) => void;
}) {
  const [customName, setCustomName] = useState("");

  useEffect(() => {
    if (open && template) {
      const hasDup = Boolean(duplicateCheck?.hasExactTemplateMatch);
      setCustomName(hasDup ? `${template.name} (Draft Copy)` : template.name);
    }
  }, [open, template?.id, duplicateCheck?.hasExactTemplateMatch]);

  if (!template) return null;
  const hasNotice = Boolean(
    duplicateCheck?.hasExactTemplateMatch || duplicateCheck?.hasOverlappingTriggerMatch
  );
  const firstMatch = duplicateCheck?.matches[0] || null;

  return (
    <WaypointWindow
      open={open}
      onOpenChange={onOpenChange}
      variant="large"
      title={
        duplicateCheck?.hasExactTemplateMatch
          ? "Your company already uses this automation"
          : `Create Draft · ${template.name}`
      }
      description="Creates an independent, inactive company draft in the Assembly Workshop. Nothing runs until you explicitly activate it."
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2 w-full">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="af-navy-btn px-4 py-2 text-xs"
            disabled={isInstalling}
          >
            Cancel
          </button>
          <div className="flex flex-wrap items-center gap-2">
            {firstMatch && (
              <button
                type="button"
                onClick={() => {
                  onOpenChange(false);
                  onOpenExistingAutomation(firstMatch.automationId);
                }}
                className="atp-preview-test-btn !h-9 !px-4 !text-xs"
                data-dup-open-existing-btn="true"
                disabled={isInstalling}
              >
                Open existing automation
              </button>
            )}
            <button
              type="button"
              onClick={() => onConfirmCreateDraft(customName.trim() || undefined)}
              disabled={isInstalling}
              className="atp-use-template-btn !h-9 !px-5 !text-sm"
              data-confirm-create-draft-btn="true"
            >
              {isInstalling && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>
                {duplicateCheck?.hasExactTemplateMatch ? "Create another draft" : "Create draft & open workshop"}
              </span>
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-4" data-draft-creation-modal="true">
        {hasNotice && duplicateCheck?.noticeTitle && (
          <div
            className="rounded-lg border-2 border-amber-600/70 bg-amber-50 p-3.5 text-[#2b1f05]"
            data-duplicate-automation-notice="true"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-serif font-bold text-sm m-0">{duplicateCheck.noticeTitle}</p>
                <p className="text-xs leading-relaxed m-0">{duplicateCheck.noticeBody}</p>
                {duplicateCheck.matches.length > 0 && (
                  <ul className="mt-2 space-y-1 text-xs pl-4 list-disc">
                    {duplicateCheck.matches.map((m) => (
                      <li key={m.automationId}>
                        <strong>{m.automationName}</strong> ({m.isActive ? "Active" : "Draft"}) —{" "}
                        {m.warningDetail}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="space-y-1.5">
          <label className="block text-xs font-bold text-[#142541]" htmlFor="atp-draft-name-input">
            Draft workflow name
          </label>
          <input
            id="atp-draft-name-input"
            type="text"
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
            className="w-full h-10 px-3 rounded-md border border-[#bca87f] bg-white text-sm text-[#0f1f3a] focus:outline-none focus:ring-2 focus:ring-[#1c4276]"
          />
          <p className="text-[11px] text-[#4c5f7b] m-0">
            Preserves originating template reference ({template.name} · v{template.version}) without altering the original blueprint.
          </p>
        </div>

        {/* Dynamic requirements summary before creating draft */}
        <div className="rounded-lg border border-[#d2c19b] bg-[#f7efe0] p-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#0e1d36]">
              Configuration checklist for this company
            </span>
            <span className="text-[11px] font-semibold text-[#3c506f]">
              {template.requirements.summaryLine}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {template.requirements.items.map((req) => (
              <div
                key={req.id}
                className="flex items-center justify-between gap-2 rounded bg-white/80 px-2.5 py-1.5 border border-[#e0d2b2] text-xs"
              >
                <span className="font-semibold text-[#0f203b]">{req.label}</span>
                <span
                  className={
                    req.status === "ready"
                      ? "text-emerald-800 font-semibold"
                      : "text-amber-800 font-semibold"
                  }
                >
                  {req.statusText}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </WaypointWindow>
  );
}

// ─── 2. SANITIZED "SAVE AS TEMPLATE" MODAL (Section 18) ─────────────────────

export function SaveAsTemplateModal({
  open,
  onOpenChange,
  sourceAutomationId,
  sourceName,
  sourceDescription,
  sourceGraph,
  categories,
  reviseTemplate,
  isSaving,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sourceAutomationId?: number | null;
  sourceName: string;
  sourceDescription?: string;
  sourceGraph?: WorkshopWorkflowGraph;
  categories?: string[];
  reviseTemplate?: { id: string; version: number; category: string } | null;
  isSaving: boolean;
  onSubmit: (payload: SaveAutomationAsTemplateInput) => Promise<SaveAutomationAsTemplateResult | void>;
}) {
  const allCats = categories && categories.length > 0 ? categories : [...DEFAULT_BLUEPRINT_CATEGORIES];
  const [name, setName] = useState(sourceName);
  const [category, setCategory] = useState(reviseTemplate?.category || allCats[0]);
  const [description, setDescription] = useState(sourceDescription || "");
  const [intendedPurpose, setIntendedPurpose] = useState("");
  const [instructions, setInstructions] = useState("");
  const [tagsText, setTagsText] = useState("company, reusable");
  const [reqIntegrations, setReqIntegrations] = useState<string[]>(["email", "tasks"]);
  const [visibility, setVisibility] = useState<"company_private" | "company_admins">("company_private");
  const [changeSummary, setChangeSummary] = useState("");
  const [savedResult, setSavedResult] = useState<SaveAutomationAsTemplateResult | null>(null);

  useEffect(() => {
    if (open) {
      setName(sourceName || "");
      setDescription(sourceDescription || "Reusable company automation blueprint.");
      setIntendedPurpose(sourceDescription || "");
      setCategory(reviseTemplate?.category || allCats[0]);
      setInstructions("Review email templates and staff assignments before activating.");
      setChangeSummary(
        reviseTemplate ? `Revision v${reviseTemplate.version + 1} update` : "Saved from live workflow"
      );
      setSavedResult(null);
    }
  }, [open, sourceName, sourceDescription, reviseTemplate?.id]);

  const toggleIntegration = (key: string) => {
    setReqIntegrations((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleSave = async () => {
    if (!name.trim() || !description.trim()) return;
    const res = await onSubmit({
      automationId: sourceAutomationId ?? null,
      graph: sourceGraph,
      reviseTemplateId: reviseTemplate?.id ?? null,
      name: name.trim(),
      category,
      description: description.trim(),
      intendedPurpose: intendedPurpose.trim() || description.trim(),
      requiredIntegrations: reqIntegrations,
      instructions: instructions.trim(),
      tags: tagsText
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
      visibility,
      changeSummary: changeSummary.trim() || undefined,
    });
    if (res) setSavedResult(res);
  };

  return (
    <WaypointWindow
      open={open}
      onOpenChange={onOpenChange}
      variant="large"
      title={reviseTemplate ? `Save New Template Version (v${reviseTemplate.version + 1})` : "Save Automation as Company Blueprint"}
      description="Automatically strips student names, parent contact info, record IDs, and credentials before saving privately to your company's Blueprint Archive."
      footer={
        savedResult ? (
          <div className="flex items-center justify-end gap-2 w-full">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="atp-use-template-btn !h-9 !px-5 !text-sm"
            >
              Done
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2 w-full">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="af-navy-btn px-4 py-2 text-xs"
              disabled={isSaving}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={isSaving || !name.trim() || !description.trim()}
              className="atp-use-template-btn !h-9 !px-5 !text-sm"
              data-save-as-template-submit="true"
            >
              {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{reviseTemplate ? `Publish v${reviseTemplate.version + 1}` : "Save to My Company"}</span>
            </button>
          </div>
        )
      }
    >
      {savedResult ? (
        <div className="space-y-3" data-save-template-success="true">
          <div className="rounded-lg border border-emerald-600/50 bg-emerald-50 p-4 text-emerald-950">
            <div className="flex items-center gap-2 font-serif font-bold text-base mb-1">
              <ShieldCheck className="w-5 h-5 text-emerald-700" />
              <span>
                Saved &ldquo;{savedResult.template.name}&rdquo; (v{savedResult.template.version}) to My Company
              </span>
            </div>
            <p className="text-xs m-0">
              Private to your organization. Previously installed workflows remain untouched.
            </p>
          </div>

          <div className="rounded-lg border border-[#d1c099] bg-[#f7efe0] p-3.5 text-xs text-[#162742]">
            <strong className="block mb-1">
              Privacy sanitization check ({savedResult.sanitizedCount} protected item
              {savedResult.sanitizedCount === 1 ? "" : "s"} cleaned):
            </strong>
            {savedResult.sanitizedItems.length > 0 ? (
              <ul className="pl-4 list-disc space-y-1 m-0">
                {savedResult.sanitizedItems.map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            ) : (
              <p className="m-0 text-emerald-900">
                No hardcoded client emails, phone numbers, credentials, or record IDs were present.
              </p>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-3.5" data-save-as-template-form="true">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" data-waypoint-row="tpl-meta">
            <div>
              <label className="block text-xs font-bold text-[#142541] mb-1">Template name *</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                data-save-tpl-name="true"
                className="w-full h-9 px-3 rounded border border-[#bca87f] bg-white text-sm text-[#0f1f3a]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#142541] mb-1">Category *</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full h-9 px-2.5 rounded border border-[#bca87f] bg-white text-sm text-[#0f1f3a]"
              >
                {allCats.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div data-waypoint-row="tpl-desc">
            <label className="block text-xs font-bold text-[#142541] mb-1">Plain-language description *</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              data-save-tpl-desc="true"
              className="w-full p-2.5 rounded border border-[#bca87f] bg-white text-sm text-[#0f1f3a]"
            />
          </div>

          <div data-waypoint-row="tpl-purpose">
            <label className="block text-xs font-bold text-[#142541] mb-1">Intended purpose & setup instructions</label>
            <textarea
              rows={2}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              className="w-full p-2.5 rounded border border-[#bca87f] bg-white text-xs text-[#0f1f3a]"
            />
          </div>

          <div data-waypoint-row="tpl-reqs">
            <span className="block text-xs font-bold text-[#142541] mb-1.5">Required integrations</span>
            <div className="flex flex-wrap gap-2">
              {[
                { key: "calendar", label: "Calendar" },
                { key: "email", label: "Email" },
                { key: "sms", label: "SMS" },
                { key: "smart_files", label: "Smart Files" },
                { key: "tasks", label: "Tasks" },
                { key: "ai", label: "Crofty AI" },
                { key: "approval", label: "Human Approval" },
              ].map((opt) => {
                const active = reqIntegrations.includes(opt.key);
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => toggleIntegration(opt.key)}
                    className={`px-2.5 py-1 rounded text-xs font-semibold border ${
                      active
                        ? "bg-[#122b47] text-[#f5dfaa] border-[#122b47]"
                        : "bg-white text-[#23395c] border-[#c4b28a]"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" data-waypoint-row="tpl-vis">
            <div>
              <label className="block text-xs font-bold text-[#142541] mb-1">Optional tags (comma separated)</label>
              <input
                type="text"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                className="w-full h-9 px-3 rounded border border-[#bca87f] bg-white text-xs text-[#0f1f3a]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#142541] mb-1">Company visibility</label>
              <select
                value={visibility}
                onChange={(e) => setVisibility(e.target.value as "company_private" | "company_admins")}
                className="w-full h-9 px-2.5 rounded border border-[#bca87f] bg-white text-xs text-[#0f1f3a]"
              >
                <option value="company_private">All permitted staff in my company</option>
                <option value="company_admins">Company administrators only</option>
              </select>
            </div>
          </div>

          {reviseTemplate && (
            <div data-waypoint-row="tpl-change">
              <label className="block text-xs font-bold text-[#142541] mb-1">Change summary</label>
              <input
                type="text"
                value={changeSummary}
                onChange={(e) => setChangeSummary(e.target.value)}
                className="w-full h-9 px-3 rounded border border-[#bca87f] bg-white text-xs text-[#0f1f3a]"
              />
            </div>
          )}
        </div>
      )}
    </WaypointWindow>
  );
}

// ─── 3. TEMPLATE VERSION HISTORY & DIFF UPDATE MODAL (Section 19) ────────────

export function TemplateVersionHistoryModal({
  open,
  onOpenChange,
  template,
  diffSummary,
  isApplying,
  onRequestCompare,
  onConfirmApplyUpdate,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  template: BlueprintArchiveEnrichedTemplate | null;
  diffSummary: TemplateVersionDiffSummary | null;
  isApplying: boolean;
  onRequestCompare: (automationId: number) => void;
  onConfirmApplyUpdate: (automationId: number) => void;
}) {
  if (!template) return null;

  return (
    <WaypointWindow
      open={open}
      onOpenChange={onOpenChange}
      variant="large"
      title={`Version History · ${template.name} (v${template.version})`}
      description="Updating a blueprint never silently overwrites previously installed company workflows."
      footer={
        <div className="flex items-center justify-end w-full">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="atp-use-template-btn !h-9 !px-5 !text-sm"
          >
            Done
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="space-y-2">
          <h4 className="font-serif text-sm font-bold text-[#0e1d36] flex items-center gap-1.5 m-0">
            <History className="w-4 h-4 text-[#9e7729]" />
            <span>Revision log</span>
          </h4>
          {template.versionHistory.map((v) => (
            <div
              key={v.version}
              className="rounded border border-[#d6c6a2] bg-white/85 px-3.5 py-2.5 text-xs flex items-start justify-between gap-3"
            >
              <div>
                <div className="font-bold text-[#10203a]">
                  Version {v.version} · {v.authorName}
                </div>
                <p className="text-[#354a69] m-0 mt-0.5">{v.changeSummary}</p>
              </div>
              <span className="text-[11px] text-[#5c6f8c] whitespace-nowrap">
                {new Date(v.updatedAtIso).toLocaleDateString()}
              </span>
            </div>
          ))}
        </div>

        {template.existingInstallations.length > 0 && (
          <div className="space-y-2">
            <h4 className="font-serif text-sm font-bold text-[#0e1d36] flex items-center gap-1.5 m-0">
              <GitBranch className="w-4 h-4 text-[#9e7729]" />
              <span>Installed company workflows derived from this blueprint</span>
            </h4>
            {template.existingInstallations.map((inst) => (
              <div
                key={inst.automationId}
                className="rounded-lg border border-[#cbb78c] bg-[#f7efe0] p-3 text-xs flex flex-wrap items-center justify-between gap-2"
              >
                <div>
                  <strong className="text-[#0e1d36]">{inst.automationName}</strong>{" "}
                  <span className="text-[#4a5c78]">
                    ({inst.isActive ? "Active" : "Draft"} · installed v{inst.installedTemplateVersion ?? 1})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onRequestCompare(inst.automationId)}
                  className="af-navy-btn px-3 py-1 text-xs"
                >
                  Review differences
                </button>
              </div>
            ))}
          </div>
        )}

        {diffSummary && (
          <div className="rounded-lg border-2 border-[#9e7729] bg-white p-3.5 text-xs space-y-2">
            <div className="font-bold text-[#0e1d36]">
              Comparison: {diffSummary.automationName} (v{diffSummary.installedVersion ?? 1}) vs.{" "}
              {diffSummary.templateName} (v{diffSummary.latestVersion})
            </div>
            {diffSummary.hasDifferences ? (
              <>
                <ul className="list-disc pl-4 space-y-1 text-[#263a57] m-0">
                  {diffSummary.changes.map((c, idx) => (
                    <li key={idx}>{c}</li>
                  ))}
                </ul>
                <button
                  type="button"
                  disabled={isApplying}
                  onClick={() => onConfirmApplyUpdate(diffSummary.automationId)}
                  className="atp-use-template-btn !h-8 !px-4 !text-xs mt-2"
                >
                  {isApplying && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Confirm & apply v{diffSummary.latestVersion} update</span>
                </button>
              </>
            ) : (
              <p className="text-emerald-800 flex items-center gap-1.5 m-0">
                <CheckCircle2 className="w-4 h-4" />
                <span>This workflow is already aligned with the latest template version.</span>
              </p>
            )}
          </div>
        )}
      </div>
    </WaypointWindow>
  );
}

// ─── 4. MANAGE COMPANY CATEGORIES MODAL (Section 9) ──────────────────────────

export function ManageBlueprintCategoriesModal({
  open,
  onOpenChange,
  customCategories,
  isBusy,
  onAddCategory,
  onRemoveCategory,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  customCategories: string[];
  isBusy: boolean;
  onAddCategory: (name: string) => void;
  onRemoveCategory: (name: string) => void;
}) {
  const [newCat, setNewCat] = useState("");

  return (
    <WaypointWindow
      open={open}
      onOpenChange={onOpenChange}
      variant="large"
      title="Manage Company Blueprint Categories"
      description="Add organization-specific blueprint categories. Standard platform categories are always preserved."
      footer={
        <div className="flex justify-end w-full">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="atp-use-template-btn !h-9 !px-5 !text-sm"
          >
            Done
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={newCat}
            onChange={(e) => setNewCat(e.target.value)}
            placeholder="e.g., Transition & Adult Services"
            className="flex-1 h-9 px-3 rounded border border-[#bca87f] bg-white text-sm text-[#0f1f3a]"
          />
          <button
            type="button"
            disabled={isBusy || !newCat.trim()}
            onClick={() => {
              onAddCategory(newCat.trim());
              setNewCat("");
            }}
            className="atp-use-template-btn !h-9 !px-4 !text-xs"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            <span>Add category</span>
          </button>
        </div>

        <div className="space-y-1.5">
          <strong className="text-xs text-[#142541]">Your company custom categories</strong>
          {customCategories.length === 0 ? (
            <p className="text-xs text-[#546885] m-0">No custom categories added yet.</p>
          ) : (
            <div className="space-y-1.5">
              {customCategories.map((cat) => (
                <div
                  key={cat}
                  className="flex items-center justify-between rounded border border-[#d4c39e] bg-white px-3 py-2 text-xs"
                >
                  <span className="font-semibold text-[#10203a]">{cat}</span>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onRemoveCategory(cat)}
                    className="text-rose-700 hover:text-rose-900 inline-flex items-center gap-1 font-semibold"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </WaypointWindow>
  );
}
