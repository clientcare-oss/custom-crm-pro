/**
 * client/src/components/automations/workshop/WorkshopWorkbench.tsx
 *
 * Phase 2 — Lower Engineering Workbench (`PG-013-WS`):
 *  - Left (~25%): Physical riveted navy "Add a step" toolbox with 6 brushed-brass
 *                 hardware buttons (Action, Wait, Decision, Approval, Ask Crofty, End)
 *  - Right (~75%): Layered smooth warm-ivory engineering document mounted beneath
 *                 the 4K brushed-brass spring clip (`brass-document-clip-4k.png`)
 *                 with live forms for Trigger, Decision, Action, Wait, Approval,
 *                 Ask Crofty, and End stations + Cancel / Apply changes.
 */

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Clock,
  Copy,
  Diamond,
  Flag,
  GitBranch,
  Maximize2,
  Minimize2,
  Plus,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import {
  CONDITION_OPERATOR_LABELS,
  CROFTY_JOB_PRESETS,
  WORKSHOP_ACTION_CATALOG,
  WORKSHOP_CONDITION_FIELDS,
  WORKSHOP_TRIGGER_CATEGORIES,
  nextWorkshopId,
  type CroftyExecutionLevel,
  type WorkshopActionSubtype,
  type WorkshopBranch,
  type WorkshopConditionOperator,
  type WorkshopEnvironmentContext,
  type WorkshopInsertionTarget,
  type WorkshopStation,
  type WorkshopStationKind,
  type WorkshopValidationIssue,
  type WorkshopWaitMode,
} from "@shared/automationWorkshopGraph";
import { CornerRivets } from "../factory-floor/FactoryHardwarePrimitives";

export interface WorkshopWorkbenchProps {
  station: WorkshopStation;
  canEdit: boolean;
  canMoveEarlier: boolean;
  canMoveLater: boolean;
  stationIssues: WorkshopValidationIssue[];
  environment: WorkshopEnvironmentContext;
  emailTemplates: Array<{ id: string; name: string; subject: string; body: string }>;
  smartFiles: Array<{ id: string; name: string; type: string }>;
  staffDirectory: Array<{ name: string; role: string }>;
  activeInsertionTarget: WorkshopInsertionTarget | null;
  pendingToolboxCategory: Exclude<WorkshopStationKind, "trigger"> | null;
  isWorkbenchExpanded: boolean;
  onToggleWorkbenchExpanded: () => void;
  onPickToolboxCategory: (kind: Exclude<WorkshopStationKind, "trigger">) => void;
  onCancelInsertion: () => void;
  onApplyStationChanges: (updated: WorkshopStation) => void;
  onDuplicateStation: (stationId: string) => void;
  onRemoveStation: (stationId: string) => void;
  onMoveStation: (stationId: string, dir: "earlier" | "later") => void;
  onNavigateRepairHref: (href: string) => void;
  onPendingDirtyChange?: (dirty: boolean) => void;
  /** View State 2: Docked Mini Map slot rendered cleanly as the 3rd column when open */
  miniMapSlot?: React.ReactNode;
}

const TOOLBOX_ITEMS: Array<{
  kind: Exclude<WorkshopStationKind, "trigger">;
  label: string;
  Icon: React.FC<{ className?: string }>;
}> = [
  { kind: "action", label: "Action", Icon: Zap },
  { kind: "wait", label: "Wait", Icon: Clock },
  { kind: "decision", label: "Decision", Icon: Diamond },
  { kind: "approval", label: "Approval", Icon: ShieldCheck },
  { kind: "crofty", label: "Ask Crofty", Icon: Sparkles },
  { kind: "end", label: "End", Icon: Flag },
];

const KIND_HEADING: Record<WorkshopStationKind, string> = {
  trigger: "Edit trigger",
  action: "Edit action",
  wait: "Edit wait",
  decision: "Edit decision",
  approval: "Edit approval",
  crofty: "Edit Crofty assignment",
  end: "Edit completion",
};

const BRANCH_TONES: WorkshopBranch["tone"][] = ["yes", "no", "gold", "teal", "slate"];

export function WorkshopWorkbench({
  station,
  canEdit,
  canMoveEarlier,
  canMoveLater,
  stationIssues,
  environment,
  emailTemplates,
  smartFiles,
  staffDirectory,
  activeInsertionTarget,
  pendingToolboxCategory,
  isWorkbenchExpanded,
  onToggleWorkbenchExpanded,
  onPickToolboxCategory,
  onCancelInsertion,
  onApplyStationChanges,
  onDuplicateStation,
  onRemoveStation,
  onMoveStation,
  onNavigateRepairHref,
  onPendingDirtyChange,
  miniMapSlot,
}: WorkshopWorkbenchProps) {
  const [localStation, setLocalStation] = useState<WorkshopStation>(station);
  const [isDirty, setIsDirty] = useState(false);

  // Sync local editing copy when the user switches stations or undo/redo fires
  useEffect(() => {
    setLocalStation(station);
    setIsDirty(false);
    onPendingDirtyChange?.(false);
  }, [station]);

  const patchStation = (updater: (cur: WorkshopStation) => WorkshopStation) => {
    setLocalStation((prev) => {
      const next = updater(prev);
      setIsDirty(true);
      onPendingDirtyChange?.(true);
      return next;
    });
  };

  const patchConfig = (patch: Partial<WorkshopStation["config"]>, newName?: string, newIcon?: WorkshopStation["icon"]) => {
    patchStation((cur) => ({
      ...cur,
      name: newName !== undefined ? newName : cur.name,
      icon: newIcon !== undefined ? newIcon : cur.icon,
      config: { ...cur.config, ...patch },
    }));
  };

  const handleApply = () => {
    onApplyStationChanges(localStation);
    setIsDirty(false);
    onPendingDirtyChange?.(false);
  };

  const handleCancel = () => {
    setLocalStation(station);
    setIsDirty(false);
    onPendingDirtyChange?.(false);
  };

  const displaySubtitle =
    localStation.kind === "decision"
      ? localStation.config.question || localStation.name
      : localStation.name;

  return (
    <section
      className="awp-workbench-bay"
      aria-label="Engineering workbench and station configuration"
    >
      <div className={`awp-workbench-grid ${miniMapSlot ? "has-minimap" : ""}`}>
        {/* ═══ LEFT (~25%) — PHYSICAL "ADD A STEP" TOOLBOX ═══ */}
        <aside className="awp-toolbox-panel" aria-label="Add a step toolbox">
          <CornerRivets />
          <h2 className="awp-toolbox-title">Add a step</h2>

          {/* Active Insertion Context Banner (prevents accidental insertion into wrong branch!) */}
          {(activeInsertionTarget || pendingToolboxCategory) && (
            <div className="rounded-md bg-[#091830] border border-[#7ce8ff]/65 px-2.5 py-2 text-[11px] text-[#e8f6ff] flex items-start justify-between gap-2">
              <div className="leading-snug">
                {activeInsertionTarget ? (
                  <>
                    <div className="font-bold text-[#8bf0ff]">Insertion point ready</div>
                    <div>
                      Target: <strong>{activeInsertionTarget.branchLabel}</strong>. Pick a tool below.
                    </div>
                  </>
                ) : (
                  <>
                    <div className="font-bold text-[#f4d78b]">
                      Choose a + slot on the conveyor
                    </div>
                    <div>
                      Selected <strong>{pendingToolboxCategory}</strong>. Click any glowing{" "}
                      <strong>+</strong> on the desired branch.
                    </div>
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={onCancelInsertion}
                className="text-[#9cb6d8] hover:text-white p-0.5 cursor-pointer"
                aria-label="Cancel insertion"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="awp-toolbox-grid">
            {TOOLBOX_ITEMS.map(({ kind, label, Icon }) => {
              const isActive = pendingToolboxCategory === kind;
              return (
                <button
                  key={kind}
                  type="button"
                  disabled={!canEdit}
                  onClick={() => onPickToolboxCategory(kind)}
                  className={`awp-tool-btn ${isActive ? "is-active" : ""}`}
                  data-toolbox-kind={kind}
                >
                  <Icon className="w-4 h-4 shrink-0 text-[#122038]" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          <p className="text-[11px] text-[#a7bad4] leading-snug pt-1">
            Click a circular <strong>+</strong> on any conveyor path, then choose a station above—or pick a tool first to highlight valid slots.
          </p>
        </aside>

        {/* ═══ RIGHT (~75%) — LAYERED IVORY DOCUMENT UNDER 4K BRASS CLIP ═══ */}
        <div className="awp-doc-holder">
          <CornerRivets />
          {/* 4K Photorealistic Brushed-Brass Document Spring Clip */}
          <img
            src="/images/waypoint-window/brass-document-clip-4k.png"
            alt=""
            aria-hidden="true"
            className="awp-doc-clip-img"
            draggable={false}
          />

          <div className={`awp-ivory-sheet ${isWorkbenchExpanded ? "min-h-[420px]" : ""}`}>
            {/* Document Top Header ("Edit decision | Link received?") */}
            <div className="awp-ivory-header">
              <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                <Settings className="w-5 h-5 text-[#172846] shrink-0" aria-hidden="true" />
                <span className="awp-ivory-title">{KIND_HEADING[localStation.kind]}</span>
                <span className="w-px h-5 bg-[#a69068]" aria-hidden="true" />
                <span className="font-serif text-[1.12rem] font-semibold text-[#1a2946] truncate">
                  {displaySubtitle}
                </span>
                {isDirty && (
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[#f5deb0] border border-[#b88d3a] text-[#453008]">
                    Unapplied edits
                  </span>
                )}
              </div>

              {/* Station Management Controls (Accessible alternatives to drag-and-drop) */}
              <div className="flex items-center gap-1.5 shrink-0">
                {localStation.kind !== "trigger" && canEdit && (
                  <>
                    <button
                      type="button"
                      disabled={!canMoveEarlier}
                      onClick={() => onMoveStation(localStation.id, "earlier")}
                      title="Move station earlier in path"
                      aria-label="Move station earlier"
                      className="p-1.5 rounded border border-[#b9a37a] bg-[#fbf7ee] hover:bg-white text-[#1a2946] disabled:opacity-35 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={!canMoveLater}
                      onClick={() => onMoveStation(localStation.id, "later")}
                      title="Move station later in path"
                      aria-label="Move station later"
                      className="p-1.5 rounded border border-[#b9a37a] bg-[#fbf7ee] hover:bg-white text-[#1a2946] disabled:opacity-35 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDuplicateStation(localStation.id)}
                      title="Duplicate station"
                      aria-label="Duplicate station"
                      className="p-1.5 rounded border border-[#b9a37a] bg-[#fbf7ee] hover:bg-white text-[#1a2946] cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveStation(localStation.id)}
                      title="Remove station"
                      aria-label="Remove station"
                      className="p-1.5 rounded border border-[#d6a3a3] bg-[#fdf4f4] hover:bg-[#fee2e2] text-[#991b1b] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={onToggleWorkbenchExpanded}
                  title={isWorkbenchExpanded ? "Standard workbench height" : "Expand workbench"}
                  aria-label={isWorkbenchExpanded ? "Collapse workbench" : "Expand workbench"}
                  className="p-1.5 rounded border border-[#b9a37a] bg-[#fbf7ee] hover:bg-white text-[#1a2946] cursor-pointer"
                >
                  {isWorkbenchExpanded ? (
                    <Minimize2 className="w-3.5 h-3.5" />
                  ) : (
                    <Maximize2 className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>

            {/* Inline Station Validation Guidance Banner */}
            {stationIssues.length > 0 && (
              <div className="rounded-md bg-[#fff5db] border border-[#cf9c3a] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[#3b2706]">
                <div className="flex items-start gap-2 min-w-0">
                  <AlertTriangle className="w-4 h-4 text-[#b4690e] shrink-0 mt-0.5" />
                  <div>
                    <strong className="font-bold">{stationIssues[0].title}:</strong>{" "}
                    <span>{stationIssues[0].message}</span>{" "}
                    <span className="text-[#664914]">{stationIssues[0].remediation}</span>
                  </div>
                </div>
                {stationIssues[0].actionHref && (
                  <button
                    type="button"
                    onClick={() => onNavigateRepairHref(stationIssues[0].actionHref!)}
                    className="px-2.5 py-1 rounded bg-[#142c50] text-[#f9f1de] font-semibold hover:bg-[#1e3d6e] cursor-pointer"
                  >
                    {stationIssues[0].actionLabel || "Fix now"}
                  </button>
                )}
              </div>
            )}

            {/* ── DYNAMIC STATION CONFIGURATION BODY ── */}
            <div className="flex-1 space-y-3.5">
              {localStation.kind === "decision" && (
                <DecisionEditorForm
                  station={localStation}
                  canEdit={canEdit}
                  compactLayout={Boolean(miniMapSlot)}
                  patchStation={patchStation}
                  patchConfig={patchConfig}
                />
              )}

              {localStation.kind === "trigger" && (
                <TriggerEditorForm
                  station={localStation}
                  canEdit={canEdit}
                  patchConfig={patchConfig}
                />
              )}

              {localStation.kind === "action" && (
                <ActionEditorForm
                  station={localStation}
                  canEdit={canEdit}
                  environment={environment}
                  emailTemplates={emailTemplates}
                  smartFiles={smartFiles}
                  staffDirectory={staffDirectory}
                  patchStation={patchStation}
                  patchConfig={patchConfig}
                />
              )}

              {localStation.kind === "wait" && (
                <WaitEditorForm
                  station={localStation}
                  canEdit={canEdit}
                  patchStation={patchStation}
                  patchConfig={patchConfig}
                />
              )}

              {localStation.kind === "approval" && (
                <ApprovalEditorForm
                  station={localStation}
                  canEdit={canEdit}
                  staffDirectory={staffDirectory}
                  patchStation={patchStation}
                  patchConfig={patchConfig}
                />
              )}

              {localStation.kind === "crofty" && (
                <CroftyEditorForm
                  station={localStation}
                  canEdit={canEdit}
                  environment={environment}
                  staffDirectory={staffDirectory}
                  patchStation={patchStation}
                  patchConfig={patchConfig}
                />
              )}

              {localStation.kind === "end" && (
                <EndEditorForm
                  station={localStation}
                  canEdit={canEdit}
                  staffDirectory={staffDirectory}
                  patchStation={patchStation}
                  patchConfig={patchConfig}
                />
              )}
            </div>

            {/* Bottom-right Cancel & Apply changes (matches reference layout) */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#cbb68d]/75">
              <span className="text-[11px] text-[#556178]">
                Applying changes updates your working draft only — it will not publish live changes.
              </span>
              <div className="flex items-center gap-2.5 ml-auto">
                <button
                  type="button"
                  onClick={handleCancel}
                  className="awp-ivory-cancel-btn"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!canEdit}
                  onClick={handleApply}
                  className="awp-ivory-apply-btn"
                >
                  Apply changes
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* ═══ RIGHT COLUMN (VIEW STATE 2 ONLY) — DOCKED BRUSHED-BRASS MINI MAP ═══ */}
        {miniMapSlot}
      </div>
    </section>
  );
}

// ─── Sub-Editor 1: Decision Station (Matches Reference Layout + Multi/Nested)

function DecisionEditorForm({
  station,
  canEdit,
  compactLayout = false,
  patchStation,
  patchConfig,
}: {
  station: WorkshopStation;
  canEdit: boolean;
  compactLayout?: boolean;
  patchStation: (u: (s: WorkshopStation) => WorkshopStation) => void;
  patchConfig: (p: Partial<WorkshopStation["config"]>, n?: string) => void;
}) {
  const criteria = station.config.criteria || [
    { id: "c0", field: "meeting_link", operator: "is_present" as WorkshopConditionOperator, value: "" },
  ];
  const branches = station.config.branches || [];
  const primaryCriterion = criteria[0];
  const fieldDef =
    WORKSHOP_CONDITION_FIELDS.find((f) => f.id === primaryCriterion.field) ||
    WORKSHOP_CONDITION_FIELDS[0];
  const needsValue =
    primaryCriterion.operator !== "is_present" && primaryCriterion.operator !== "is_missing";

  const updateCriterion = (idx: number, patch: Partial<typeof primaryCriterion>) => {
    const next = criteria.map((c, i) => (i === idx ? { ...c, ...patch } : c));
    patchConfig({ criteria: next });
  };

  const addCriterion = () => {
    patchConfig({
      criteria: [
        ...criteria,
        {
          id: nextWorkshopId("crit"),
          field: "contact_status",
          operator: "equals",
          value: "",
        },
      ],
    });
  };

  const removeCriterion = (idx: number) => {
    if (criteria.length <= 1) return;
    patchConfig({ criteria: criteria.filter((_, i) => i !== idx) });
  };

  const updateBranchLabel = (brId: string, label: string) => {
    patchConfig({
      branches: branches.map((b) => (b.id === brId ? { ...b, label } : b)),
    });
  };

  const updateBranchFirstActionName = (brId: string, name: string) => {
    patchConfig({
      branches: branches.map((b) => {
        if (b.id !== brId) return b;
        if (b.stations.length === 0) {
          return {
            ...b,
            stations: [
              {
                id: nextWorkshopId("act"),
                kind: "action",
                name,
                icon: "check",
                config: { actionSubtype: "create_task", taskTitle: name },
              },
            ],
          };
        }
        return {
          ...b,
          stations: b.stations.map((s, i) => (i === 0 ? { ...s, name } : s)),
        };
      }),
    });
  };

  const addOutcomeBranch = () => {
    const nextTone = BRANCH_TONES[branches.length % BRANCH_TONES.length];
    const newBranch: WorkshopBranch = {
      id: nextWorkshopId("br"),
      label: `Outcome ${branches.length + 1}`,
      tone: nextTone,
      stations: [
        {
          id: nextWorkshopId("act"),
          kind: "action",
          name: "Follow up",
          icon: "task",
          config: { actionSubtype: "create_task", taskTitle: "Follow up with family" },
        },
      ],
    };
    patchConfig({
      branchMode: "multi",
      branches: [...branches, newBranch],
    });
  };

  const removeOutcomeBranch = (brId: string) => {
    if (branches.length <= 2) return;
    const next = branches.filter((b) => b.id !== brId);
    patchConfig({
      branchMode: next.length > 2 ? "multi" : "binary",
      branches: next,
    });
  };

  const addNestedDecisionToBranch = (brId: string) => {
    const nested: WorkshopStation = {
      id: nextWorkshopId("dec"),
      kind: "decision",
      name: "Follow-up replied?",
      icon: "link",
      config: {
        question: "Follow-up replied?",
        branchMode: "binary",
        criteriaLogic: "AND",
        criteria: [
          {
            id: nextWorkshopId("crit"),
            field: "parent_response",
            operator: "is_present",
            value: "",
          },
        ],
        branches: [
          {
            id: nextWorkshopId("br-yes"),
            label: "YES",
            tone: "yes",
            stations: [
              {
                id: nextWorkshopId("act"),
                kind: "action",
                name: "Book next call",
                icon: "calendar",
                config: { actionSubtype: "create_task", taskTitle: "Book follow-up call" },
              },
            ],
          },
          {
            id: nextWorkshopId("br-no"),
            label: "NO",
            tone: "no",
            stations: [
              {
                id: nextWorkshopId("end"),
                kind: "end",
                name: "Close sequence",
                icon: "stop",
                config: { endOutcome: "end_branch" },
              },
            ],
          },
        ],
      },
    };
    patchConfig({
      branches: branches.map((b) =>
        b.id === brId ? { ...b, stations: [...b.stations, nested] } : b
      ),
    });
  };

  return (
    <div className="space-y-3">
      {/* Row 1: Primary Condition Field + Operator (matches reference image directly!) */}
      <div className={`grid gap-2.5 items-end ${compactLayout ? "grid-cols-2" : "grid-cols-1 md:grid-cols-12"}`}>
        {!compactLayout && (
          <div className="md:col-span-4">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#4e596e] mb-1">
              Decision question
            </label>
            <input
              type="text"
              disabled={!canEdit}
              value={station.config.question || station.name}
              onChange={(e) =>
                patchStation((cur) => ({
                  ...cur,
                  name: e.target.value,
                  config: { ...cur.config, question: e.target.value },
                }))
              }
              placeholder="e.g. Link received?"
              className="awp-ivory-input w-full"
            />
          </div>
        )}

        <div className={compactLayout ? "" : "md:col-span-4"}>
          <label className="block text-[11px] font-bold uppercase tracking-wider text-[#4e596e] mb-1">
            Check this field
          </label>
          <select
            disabled={!canEdit}
            value={primaryCriterion.field}
            onChange={(e) => {
              const nextField =
                WORKSHOP_CONDITION_FIELDS.find((f) => f.id === e.target.value) ||
                WORKSHOP_CONDITION_FIELDS[0];
              updateCriterion(0, {
                field: nextField.id,
                operator: nextField.operators[0],
              });
            }}
            className="awp-ivory-select w-full"
          >
            {WORKSHOP_CONDITION_FIELDS.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </select>
        </div>

        <div className={compactLayout ? "" : needsValue ? "md:col-span-2" : "md:col-span-4"}>
          <label className="block text-[11px] font-bold uppercase tracking-wider text-[#4e596e] mb-1">
            Condition
          </label>
          <select
            disabled={!canEdit}
            value={primaryCriterion.operator}
            onChange={(e) =>
              updateCriterion(0, { operator: e.target.value as WorkshopConditionOperator })
            }
            className="awp-ivory-select w-full"
          >
            {fieldDef.operators.map((op) => (
              <option key={op} value={op}>
                {CONDITION_OPERATOR_LABELS[op]}
              </option>
            ))}
          </select>
        </div>

        {needsValue && (
          <div className={compactLayout ? "col-span-2" : "md:col-span-2"}>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#4e596e] mb-1">
              Matches value
            </label>
            <input
              type="text"
              disabled={!canEdit}
              value={primaryCriterion.value}
              onChange={(e) => updateCriterion(0, { value: e.target.value })}
              placeholder={fieldDef.placeholder}
              className="awp-ivory-input w-full"
            />
          </div>
        )}
      </div>

      {/* Additional AND / OR Criteria */}
      {criteria.length > 1 && (
        <div className="space-y-2 pl-2 border-l-2 border-[#c5a059]">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#33415c]">
            <span>Match logic:</span>
            <select
              disabled={!canEdit}
              value={station.config.criteriaLogic || "AND"}
              onChange={(e) => patchConfig({ criteriaLogic: e.target.value as "AND" | "OR" })}
              className="awp-ivory-select py-1 px-2 text-xs"
            >
              <option value="AND">ALL conditions (AND)</option>
              <option value="OR">ANY condition (OR)</option>
            </select>
          </div>
          {criteria.slice(1).map((crit, offset) => {
            const idx = offset + 1;
            const cField =
              WORKSHOP_CONDITION_FIELDS.find((f) => f.id === crit.field) ||
              WORKSHOP_CONDITION_FIELDS[0];
            return (
              <div key={crit.id} className="grid grid-cols-12 gap-2 items-center">
                <select
                  disabled={!canEdit}
                  value={crit.field}
                  onChange={(e) => updateCriterion(idx, { field: e.target.value })}
                  className="awp-ivory-select col-span-4 py-1.5 text-xs"
                >
                  {WORKSHOP_CONDITION_FIELDS.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.label}
                    </option>
                  ))}
                </select>
                <select
                  disabled={!canEdit}
                  value={crit.operator}
                  onChange={(e) =>
                    updateCriterion(idx, {
                      operator: e.target.value as WorkshopConditionOperator,
                    })
                  }
                  className="awp-ivory-select col-span-3 py-1.5 text-xs"
                >
                  {cField.operators.map((op) => (
                    <option key={op} value={op}>
                      {CONDITION_OPERATOR_LABELS[op]}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={crit.value}
                  onChange={(e) => updateCriterion(idx, { value: e.target.value })}
                  placeholder={cField.placeholder}
                  className="awp-ivory-input col-span-4 py-1.5 text-xs"
                />
                <button
                  type="button"
                  disabled={!canEdit}
                  onClick={() => removeCriterion(idx)}
                  className="col-span-1 text-[#9b2c2c] hover:text-[#742a2a] flex justify-center cursor-pointer"
                  aria-label="Remove criterion"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Row 2: Branch Outcomes (YES -> Confirm meeting | NO -> Email parent | + Additional Outcomes) */}
      <div className={`grid gap-2.5 pt-1 ${compactLayout ? "grid-cols-1" : "grid-cols-1 md:grid-cols-2"}`}>
        {branches.map((br) => {
          const firstStepName = br.stations[0]?.name || "(No action yet)";
          const toneStyle =
            br.tone === "yes"
              ? "bg-[#1d6f3f] text-white"
              : br.tone === "no"
                ? "bg-[#1c4b85] text-white"
                : "bg-[#2a3f63] text-[#f7ebd1]";
          return (
            <div
              key={br.id}
              className="flex items-center gap-2 rounded-md bg-[#efe4cc]/70 border border-[#cbb68d] p-2"
            >
              <input
                type="text"
                disabled={!canEdit}
                value={br.label}
                onChange={(e) => updateBranchLabel(br.id, e.target.value)}
                aria-label={`Outcome label for ${br.label}`}
                className={`px-2.5 py-1.5 rounded text-xs font-extrabold uppercase tracking-wide w-24 shrink-0 border border-[#c5a059] ${toneStyle}`}
              />
              <input
                type="text"
                disabled={!canEdit}
                value={firstStepName}
                onChange={(e) => updateBranchFirstActionName(br.id, e.target.value)}
                aria-label={`First station on ${br.label} branch`}
                className="awp-ivory-input flex-1 min-w-0 py-1.5 text-xs"
              />
              {canEdit && (
                <button
                  type="button"
                  onClick={() => addNestedDecisionToBranch(br.id)}
                  title={`Add nested decision inside ${br.label} path`}
                  className="p-1.5 rounded border border-[#b9a37a] bg-[#fbf7ee] hover:bg-white text-[#1a2946] cursor-pointer shrink-0"
                >
                  <GitBranch className="w-3.5 h-3.5" />
                </button>
              )}
              {canEdit && branches.length > 2 && (
                <button
                  type="button"
                  onClick={() => removeOutcomeBranch(br.id)}
                  title={`Remove ${br.label} path`}
                  className="p-1 text-[#991b1b] hover:bg-[#fee2e2] rounded cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Add Criterion & Add Multi-Outcome Controls */}
      {canEdit && (
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <button
            type="button"
            onClick={addCriterion}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#b69f74] bg-[#fbf7ee] hover:bg-white text-xs font-semibold text-[#182640] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add AND/OR condition</span>
          </button>
          <button
            type="button"
            onClick={addOutcomeBranch}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#b69f74] bg-[#fbf7ee] hover:bg-white text-xs font-semibold text-[#182640] cursor-pointer"
          >
            <GitBranch className="w-3.5 h-3.5" />
            <span>Add another outcome path</span>
          </button>
        </div>
      )}
    </div>
  );
}

// ─── Sub-Editor 2: Trigger Station ───────────────────────────────────────────

function TriggerEditorForm({
  station,
  canEdit,
  patchConfig,
}: {
  station: WorkshopStation;
  canEdit: boolean;
  patchConfig: (p: Partial<WorkshopStation["config"]>, n?: string, i?: WorkshopStation["icon"]) => void;
}) {
  const currentEvent = station.config.triggerEvent || "";
  const isMeeting = [
    "meeting_scheduled",
    "session_scheduled",
    "session_starts",
    "session_ends",
  ].includes(currentEvent);

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
      <div>
        <label className="block text-[11px] font-bold uppercase tracking-wider text-[#4e596e] mb-1">
          Starting CRM trigger
        </label>
        <select
          disabled={!canEdit}
          value={currentEvent}
          onChange={(e) => {
            const val = e.target.value;
            let matchedLabel = "Start trigger";
            let matchedIcon: WorkshopStation["icon"] = "zap";
            for (const cat of WORKSHOP_TRIGGER_CATEGORIES) {
              const found = cat.triggers.find((t) => t.id === val);
              if (found) {
                matchedLabel = found.compactLabel;
                matchedIcon = found.icon;
              }
            }
            patchConfig({ triggerEvent: val }, matchedLabel, matchedIcon);
          }}
          className="awp-ivory-select w-full"
        >
          <option value="">Choose what starts this automation...</option>
          {WORKSHOP_TRIGGER_CATEGORIES.map((cat) => (
            <optgroup key={cat.id} label={cat.category}>
              {cat.triggers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-[11px] font-bold uppercase tracking-wider text-[#4e596e] mb-1">
          Conveyor parcel label
        </label>
        <input
          type="text"
          disabled={!canEdit}
          value={station.name}
          onChange={(e) => patchConfig({}, e.target.value)}
          placeholder="e.g. Meeting tomorrow"
          className="awp-ivory-input w-full"
        />
      </div>

      {isMeeting && (
        <div>
          <label className="block text-[11px] font-bold uppercase tracking-wider text-[#4e596e] mb-1">
            Meeting type filter
          </label>
          <select
            disabled={!canEdit}
            value={station.config.meetingType || "Any Meeting"}
            onChange={(e) => patchConfig({ meetingType: e.target.value })}
            className="awp-ivory-select w-full"
          >
            <option value="Any Meeting">Any scheduled meeting</option>
            <option value="Discovery Call">Discovery Call</option>
            <option value="Blueprint Call">Blueprint Call</option>
            <option value="IEP Meeting">IEP / 504 School Meeting</option>
          </select>
        </div>
      )}

      {currentEvent === "project_date" && (
        <div>
          <label className="block text-[11px] font-bold uppercase tracking-wider text-[#4e596e] mb-1">
            Key date source *
          </label>
          <select
            disabled={!canEdit}
            value={station.config.projectDateSource || ""}
            onChange={(e) => patchConfig({ projectDateSource: e.target.value })}
            className="awp-ivory-select w-full"
          >
            <option value="">Select date anchor...</option>
            <option value="project_start_date">Case start date</option>
            <option value="project_end_date">Case end date</option>
            <option value="student_renewal_date">Student annual renewal date</option>
            <option value="service_term_ends_at">Service term end date</option>
            <option value="plan_expires_at">IEP / 504 plan expiration date</option>
          </select>
        </div>
      )}

      {currentEvent === "stage_changed" && (
        <div>
          <label className="block text-[11px] font-bold uppercase tracking-wider text-[#4e596e] mb-1">
            Target pipeline stage
          </label>
          <input
            type="text"
            disabled={!canEdit}
            value={station.config.stageTo || ""}
            onChange={(e) => patchConfig({ stageTo: e.target.value })}
            placeholder="e.g. Not yet, Ready to enroll, Active"
            className="awp-ivory-input w-full"
          />
        </div>
      )}
    </div>
  );
}

// ─── Sub-Editor 3: Action Station ────────────────────────────────────────────

function ActionEditorForm({
  station,
  canEdit,
  environment,
  emailTemplates,
  smartFiles,
  staffDirectory,
  patchStation,
  patchConfig,
}: {
  station: WorkshopStation;
  canEdit: boolean;
  environment: WorkshopEnvironmentContext;
  emailTemplates: Array<{ id: string; name: string; subject: string; body: string }>;
  smartFiles: Array<{ id: string; name: string; type: string }>;
  staffDirectory: Array<{ name: string; role: string }>;
  patchStation: (u: (s: WorkshopStation) => WorkshopStation) => void;
  patchConfig: (p: Partial<WorkshopStation["config"]>, n?: string, i?: WorkshopStation["icon"]) => void;
}) {
  const subtype = station.config.actionSubtype || "create_task";
  const spec = WORKSHOP_ACTION_CATALOG.find((a) => a.subtype === subtype);

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div>
          <label className="block text-[11px] font-bold uppercase tracking-wider text-[#4e596e] mb-1">
            Action operation
          </label>
          <select
            disabled={!canEdit}
            value={subtype}
            onChange={(e) => {
              const nextSub = e.target.value as WorkshopActionSubtype;
              const nextSpec = WORKSHOP_ACTION_CATALOG.find((a) => a.subtype === nextSub);
              patchConfig(
                { actionSubtype: nextSub },
                nextSpec?.shortLabel || station.name,
                nextSpec?.icon || "task"
              );
            }}
            className="awp-ivory-select w-full"
          >
            {WORKSHOP_ACTION_CATALOG.map((item) => (
              <option key={item.subtype} value={item.subtype}>
                {item.label}
                {!item.engineSupported ? " (Unavailable — pending engine wiring)" : ""}
              </option>
            ))}
          </select>
          {spec && !spec.engineSupported && spec.unavailableReason && (
            <p className="text-[11px] text-[#92400e] mt-1 font-medium">
              Note: {spec.unavailableReason}
            </p>
          )}
        </div>

        <div>
          <label className="block text-[11px] font-bold uppercase tracking-wider text-[#4e596e] mb-1">
            Station display name
          </label>
          <input
            type="text"
            disabled={!canEdit}
            value={station.name}
            onChange={(e) => patchStation((s) => ({ ...s, name: e.target.value }))}
            className="awp-ivory-input w-full"
          />
        </div>
      </div>

      {subtype === "send_email" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#4e596e] mb-1">
              Email template
            </label>
            <select
              disabled={!canEdit}
              value={station.config.templateId || ""}
              onChange={(e) => {
                const tpl = emailTemplates.find((t) => t.id === e.target.value);
                patchConfig({
                  templateId: e.target.value,
                  templateName: tpl?.name || e.target.value,
                });
              }}
              className="awp-ivory-select w-full"
            >
              <option value="">Choose an email template...</option>
              {emailTemplates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#4e596e] mb-1">
              Recipient
            </label>
            <select
              disabled={!canEdit}
              value={station.config.recipientScope || "parent"}
              onChange={(e) =>
                patchConfig({ recipientScope: e.target.value as any })
              }
              className="awp-ivory-select w-full"
            >
              <option value="parent">Parent / Guardian (primary contact)</option>
              <option value="assigned_advocate">Assigned Lead Advocate</option>
              <option value="team_admin">Practice Administrator</option>
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#4e596e] mb-1">
              Optional custom subject override
            </label>
            <input
              type="text"
              disabled={!canEdit}
              value={station.config.emailSubject || ""}
              onChange={(e) => patchConfig({ emailSubject: e.target.value })}
              placeholder="Leave blank to use template subject"
              className="awp-ivory-input w-full"
            />
          </div>
        </div>
      )}

      {subtype === "assign_smart_file" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-center">
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#4e596e] mb-1">
              Smart File / Portal Packet
            </label>
            <select
              disabled={!canEdit}
              value={station.config.fileId || ""}
              onChange={(e) => {
                const sf = smartFiles.find((f) => f.id === e.target.value);
                patchConfig({
                  fileId: e.target.value,
                  fileName: sf?.name || e.target.value,
                });
              }}
              className="awp-ivory-select w-full"
            >
              <option value="">Choose a Smart File...</option>
              {smartFiles.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>
          <label className="flex items-center gap-2 text-xs font-semibold text-[#182640] pt-4 cursor-pointer">
            <input
              type="checkbox"
              disabled={!canEdit}
              checked={Boolean(station.config.notifyParentByEmail)}
              onChange={(e) => patchConfig({ notifyParentByEmail: e.target.checked })}
            />
            <span>Notify parent by email when assigned</span>
          </label>
        </div>
      )}

      {(subtype === "create_task" ||
        subtype === "update_appointment" ||
        subtype === "update_lead" ||
        subtype === "update_case" ||
        subtype === "notify_staff") && (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-6">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#4e596e] mb-1">
              Action / Task description
            </label>
            <input
              type="text"
              disabled={!canEdit}
              value={station.config.taskTitle || station.name}
              onChange={(e) => patchConfig({ taskTitle: e.target.value })}
              className="awp-ivory-input w-full"
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#4e596e] mb-1">
              Assigned staff
            </label>
            <select
              disabled={!canEdit}
              value={station.config.assigneeName || "Assigned Lead Advocate"}
              onChange={(e) => patchConfig({ assigneeName: e.target.value })}
              className="awp-ivory-select w-full"
            >
              {staffDirectory.map((s) => (
                <option key={s.name} value={s.name}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-3">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#4e596e] mb-1">
              Priority
            </label>
            <select
              disabled={!canEdit}
              value={station.config.taskPriority || "medium"}
              onChange={(e) => patchConfig({ taskPriority: e.target.value as any })}
              className="awp-ivory-select w-full"
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </div>
        </div>
      )}

      {subtype === "send_sms" && (
        <div className="space-y-2">
          <p className="text-xs text-[#6d4912] bg-[#fff4d4] border border-[#d6aa4d] rounded px-3 py-1.5">
            {environment.smsConfigured
              ? "Quo SMS line is connected. Automated workflow SMS delivery currently logs an advocate follow-up task until Phase 4 SMS dispatch is enabled."
              : "Quo SMS is disconnected. Connect Quo under Integrations before enabling SMS automations."}
          </p>
          <textarea
            rows={2}
            disabled={!canEdit}
            value={station.config.smsBody || ""}
            onChange={(e) => patchConfig({ smsBody: e.target.value })}
            placeholder="Draft SMS reminder text..."
            className="awp-ivory-textarea w-full"
          />
        </div>
      )}
    </div>
  );
}

// ─── Sub-Editor 4: Wait Station ──────────────────────────────────────────────

function WaitEditorForm({
  station,
  canEdit,
  patchStation,
  patchConfig,
}: {
  station: WorkshopStation;
  canEdit: boolean;
  patchStation: (u: (s: WorkshopStation) => WorkshopStation) => void;
  patchConfig: (p: Partial<WorkshopStation["config"]>, n?: string) => void;
}) {
  const mode = station.config.waitMode || "duration";
  const val = Number(station.config.delayValue ?? 1);
  const unit = station.config.delayUnit || "days";

  const recomputeLabel = (nextMode: WorkshopWaitMode, nextVal: number, nextUnit: string) => {
    if (nextMode === "before_event") return `${nextVal} ${nextUnit} before`;
    if (nextMode === "business_hours") return "Wait for business hrs";
    if (nextMode === "for_document") return "Wait for document";
    if (nextMode === "for_response") return "Wait for response";
    if (nextMode === "until_date") return "Wait until date";
    return `Wait ${nextVal} ${nextUnit}`;
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
      <div>
        <label className="block text-[11px] font-bold uppercase tracking-wider text-[#4e596e] mb-1">
          Wait condition
        </label>
        <select
          disabled={!canEdit}
          value={mode}
          onChange={(e) => {
            const m = e.target.value as WorkshopWaitMode;
            patchConfig(
              {
                waitMode: m,
                delayAnchor:
                  m === "before_event"
                    ? "before_event"
                    : m === "after_event"
                      ? "after_event"
                      : "after_prev",
              },
              recomputeLabel(m, val, unit)
            );
          }}
          className="awp-ivory-select w-full"
        >
          <option value="duration">Wait a specified duration</option>
          <option value="before_event">Wait until before scheduled meeting</option>
          <option value="after_event">Wait until after scheduled meeting</option>
          <option value="until_date">Wait until a specific date</option>
          <option value="business_hours">Wait until business hours</option>
          <option value="for_document">Wait for a document upload</option>
          <option value="for_response">Wait for a parent response</option>
          <option value="for_record_change">Wait for a record change</option>
        </select>
      </div>

      {(mode === "duration" || mode === "before_event" || mode === "after_event") && (
        <>
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#4e596e] mb-1">
              Duration
            </label>
            <input
              type="number"
              min={0}
              disabled={!canEdit}
              value={val}
              onChange={(e) => {
                const n = Math.max(0, Number(e.target.value || 0));
                patchConfig({ delayValue: n }, recomputeLabel(mode, n, unit));
              }}
              className="awp-ivory-input w-full"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#4e596e] mb-1">
              Unit
            </label>
            <select
              disabled={!canEdit}
              value={unit}
              onChange={(e) => {
                const u = e.target.value as any;
                patchConfig({ delayUnit: u }, recomputeLabel(mode, val, u));
              }}
              className="awp-ivory-select w-full"
            >
              <option value="minutes">Minutes</option>
              <option value="hours">Hours</option>
              <option value="days">Days</option>
              <option value="weeks">Weeks</option>
            </select>
          </div>
        </>
      )}

      {mode === "until_date" && (
        <div>
          <label className="block text-[11px] font-bold uppercase tracking-wider text-[#4e596e] mb-1">
            Target date
          </label>
          <input
            type="date"
            disabled={!canEdit}
            value={station.config.untilDate || ""}
            onChange={(e) => patchConfig({ untilDate: e.target.value })}
            className="awp-ivory-input w-full"
          />
        </div>
      )}

      <div className="md:col-span-3">
        <label className="block text-[11px] font-bold uppercase tracking-wider text-[#4e596e] mb-1">
          Station parcel label
        </label>
        <input
          type="text"
          disabled={!canEdit}
          value={station.name}
          onChange={(e) => patchStation((s) => ({ ...s, name: e.target.value }))}
          className="awp-ivory-input w-full max-w-md"
        />
      </div>
    </div>
  );
}

// ─── Sub-Editor 5: Approval Station ──────────────────────────────────────────

function ApprovalEditorForm({
  station,
  canEdit,
  staffDirectory,
  patchStation,
  patchConfig,
}: {
  station: WorkshopStation;
  canEdit: boolean;
  staffDirectory: Array<{ name: string; role: string }>;
  patchStation: (u: (s: WorkshopStation) => WorkshopStation) => void;
  patchConfig: (p: Partial<WorkshopStation["config"]>) => void;
}) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
      <div>
        <label className="block text-[11px] font-bold uppercase tracking-wider text-[#4e596e] mb-1">
          Approval role
        </label>
        <select
          disabled={!canEdit}
          value={station.config.approverRole || "advocate"}
          onChange={(e) => patchConfig({ approverRole: e.target.value as any })}
          className="awp-ivory-select w-full"
        >
          <option value="advocate">Advocate approval</option>
          <option value="supervisor">Supervisor approval</option>
          <option value="business_owner">Practice owner approval</option>
          <option value="authorized_staff">Authorized staff review</option>
        </select>
      </div>

      <div>
        <label className="block text-[11px] font-bold uppercase tracking-wider text-[#4e596e] mb-1">
          Designated reviewer
        </label>
        <select
          disabled={!canEdit}
          value={station.config.approverName || ""}
          onChange={(e) => patchConfig({ approverName: e.target.value })}
          className="awp-ivory-select w-full"
        >
          <option value="">Select reviewer...</option>
          {staffDirectory.map((s) => (
            <option key={s.name} value={s.name}>
              {s.name}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-[11px] font-bold uppercase tracking-wider text-[#4e596e] mb-1">
          Station label
        </label>
        <input
          type="text"
          disabled={!canEdit}
          value={station.name}
          onChange={(e) => patchStation((s) => ({ ...s, name: e.target.value }))}
          className="awp-ivory-input w-full"
        />
      </div>

      <div className="md:col-span-3">
        <label className="block text-[11px] font-bold uppercase tracking-wider text-[#4e596e] mb-1">
          Reviewer instructions
        </label>
        <input
          type="text"
          disabled={!canEdit}
          value={station.config.approvalInstructions || ""}
          onChange={(e) => patchConfig({ approvalInstructions: e.target.value })}
          placeholder="Describe what the advocate should verify before releasing the next step"
          className="awp-ivory-input w-full"
        />
      </div>
    </div>
  );
}

// ─── Sub-Editor 6: Ask Crofty Structured Job Assignment (Section 20) ─────────

function CroftyEditorForm({
  station,
  canEdit,
  environment,
  staffDirectory,
  patchStation,
  patchConfig,
}: {
  station: WorkshopStation;
  canEdit: boolean;
  environment: WorkshopEnvironmentContext;
  staffDirectory: Array<{ name: string; role: string }>;
  patchStation: (u: (s: WorkshopStation) => WorkshopStation) => void;
  patchConfig: (p: Partial<WorkshopStation["config"]>, n?: string) => void;
}) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] bg-[#efe5cf] border border-[#c8ae7b] rounded px-3 py-1.5 text-[#22304b]">
        <span>
          <strong>AI Governance Policy:</strong>{" "}
          {environment.aiMode === "off"
            ? "AI Disabled by Company Policy (this station will fail closed)"
            : environment.aiMode === "local_only"
              ? `Local-Only Mode (${environment.localAiWorkersOnline} worker online)`
              : `Authorized (${environment.aiMode.replace(/_/g, " ")})`}
        </span>
        <span className="font-semibold text-[#6b4d16]">
          Crofty obeys organization privacy &amp; approval rules
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div>
          <label className="block text-[11px] font-bold uppercase tracking-wider text-[#4e596e] mb-1">
            Reusable company job preset
          </label>
          <select
            disabled={!canEdit}
            value={station.config.croftyInstructionPreset || ""}
            onChange={(e) => {
              const p = CROFTY_JOB_PRESETS.find((x) => x.id === e.target.value);
              if (p) {
                patchConfig(
                  {
                    croftyInstructionPreset: p.id,
                    croftyGoal: p.goal,
                    croftyOutputFormat: p.outputFormat,
                    croftyExecutionLevel: p.recommendedLevel,
                  },
                  p.label.slice(0, 24)
                );
              }
            }}
            className="awp-ivory-select w-full"
          >
            <option value="">Custom Crofty assignment</option>
            {CROFTY_JOB_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-bold uppercase tracking-wider text-[#4e596e] mb-1">
            Execution authority level
          </label>
          <select
            disabled={!canEdit}
            value={station.config.croftyExecutionLevel || "prepare"}
            onChange={(e) =>
              patchConfig({ croftyExecutionLevel: e.target.value as CroftyExecutionLevel })
            }
            className="awp-ivory-select w-full"
          >
            <option value="observe">Observe (read &amp; log only)</option>
            <option value="prepare">Prepare (create internal draft)</option>
            <option value="request_approval">Request human approval before acting</option>
            <option value="execute_authorized">Execute specifically authorized action</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-bold uppercase tracking-wider text-[#4e596e] mb-1">
            Who reviews the result?
          </label>
          <select
            disabled={!canEdit}
            value={station.config.croftyReviewer || "Assigned Lead Advocate"}
            onChange={(e) => patchConfig({ croftyReviewer: e.target.value })}
            className="awp-ivory-select w-full"
          >
            {staffDirectory.map((s) => (
              <option key={s.name} value={s.name}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div>
          <label className="block text-[11px] font-bold uppercase tracking-wider text-[#4e596e] mb-1">
            What should Crofty do?
          </label>
          <textarea
            rows={2}
            disabled={!canEdit}
            value={station.config.croftyGoal || ""}
            onChange={(e) => patchConfig({ croftyGoal: e.target.value })}
            className="awp-ivory-textarea w-full"
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#4e596e] mb-1">
              What should Crofty produce?
            </label>
            <input
              type="text"
              disabled={!canEdit}
              value={station.config.croftyOutputFormat || ""}
              onChange={(e) => patchConfig({ croftyOutputFormat: e.target.value })}
              placeholder="e.g. Advocate prep brief"
              className="awp-ivory-input w-full"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#4e596e] mb-1">
              Where should it go?
            </label>
            <input
              type="text"
              disabled={!canEdit}
              value={station.config.croftyDestination || ""}
              onChange={(e) => patchConfig({ croftyDestination: e.target.value })}
              placeholder="e.g. Case task note"
              className="awp-ivory-input w-full"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#4e596e] mb-1">
              If Crofty is uncertain
            </label>
            <select
              disabled={!canEdit}
              value={station.config.croftyUncertainAction || "hold_for_human"}
              onChange={(e) => patchConfig({ croftyUncertainAction: e.target.value as any })}
              className="awp-ivory-select w-full py-1.5 text-xs"
            >
              <option value="hold_for_human">Hold for advocate review</option>
              <option value="notify_advocate">Notify advocate &amp; pause</option>
              <option value="flag_and_continue">Flag note &amp; continue</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#4e596e] mb-1">
              If AI is unavailable
            </label>
            <select
              disabled={!canEdit}
              value={station.config.croftyUnavailableAction || "route_to_advocate"}
              onChange={(e) => patchConfig({ croftyUnavailableAction: e.target.value as any })}
              className="awp-ivory-select w-full py-1.5 text-xs"
            >
              <option value="route_to_advocate">Route task to advocate</option>
              <option value="pause_and_notify">Pause line &amp; notify admin</option>
              <option value="skip_with_warning">Skip with warning logged</option>
            </select>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div>
          <label className="block text-[11px] font-bold uppercase tracking-wider text-[#4e596e] mb-1">
            Permitted inputs (comma-separated)
          </label>
          <input
            type="text"
            disabled={!canEdit}
            value={(station.config.croftyAllowedInputs || []).join(", ")}
            onChange={(e) =>
              patchConfig({
                croftyAllowedInputs: e.target.value
                  .split(",")
                  .map((s) => s.trim())
                  .filter(Boolean),
              })
            }
            className="awp-ivory-input w-full py-1.5 text-xs"
          />
        </div>
        <div>
          <label className="block text-[11px] font-bold uppercase tracking-wider text-[#4e596e] mb-1">
            Allowed company resources
          </label>
          <input
            type="text"
            disabled={!canEdit}
            value={(station.config.croftyAllowedResources || []).join(", ")}
            onChange={(e) =>
              patchConfig({
                croftyAllowedResources: e.target.value
                  .split(",")
                  .map((s) => s.trim())
                  .filter(Boolean),
              })
            }
            className="awp-ivory-input w-full py-1.5 text-xs"
          />
        </div>
      </div>

      <div className="flex items-center gap-2">
        <label className="text-[11px] font-bold uppercase tracking-wider text-[#4e596e]">
          Parcel label:
        </label>
        <input
          type="text"
          disabled={!canEdit}
          value={station.name}
          onChange={(e) => patchStation((s) => ({ ...s, name: e.target.value }))}
          className="awp-ivory-input py-1 text-xs w-56"
        />
      </div>
    </div>
  );
}

// ─── Sub-Editor 7: End / Completion Station ──────────────────────────────────

function EndEditorForm({
  station,
  canEdit,
  staffDirectory,
  patchStation,
  patchConfig,
}: {
  station: WorkshopStation;
  canEdit: boolean;
  staffDirectory: Array<{ name: string; role: string }>;
  patchStation: (u: (s: WorkshopStation) => WorkshopStation) => void;
  patchConfig: (p: Partial<WorkshopStation["config"]>, n?: string) => void;
}) {
  const outcome = station.config.endOutcome || "complete_success";
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
      <div>
        <label className="block text-[11px] font-bold uppercase tracking-wider text-[#4e596e] mb-1">
          Completion behavior
        </label>
        <select
          disabled={!canEdit}
          value={outcome}
          onChange={(e) => {
            const o = e.target.value as any;
            const labelMap: Record<string, string> = {
              complete_success: "Complete line",
              stop_processing: "Stop processing",
              end_branch: "End branch",
              escalate_human: "Escalate to staff",
            };
            patchConfig({ endOutcome: o }, labelMap[o] || "End path");
          }}
          className="awp-ivory-select w-full"
        >
          <option value="complete_success">Complete successfully</option>
          <option value="stop_processing">Stop processing immediately</option>
          <option value="end_branch">End this branch only</option>
          <option value="escalate_human">Escalate for human attention</option>
        </select>
      </div>

      <div>
        <label className="block text-[11px] font-bold uppercase tracking-wider text-[#4e596e] mb-1">
          Station label
        </label>
        <input
          type="text"
          disabled={!canEdit}
          value={station.name}
          onChange={(e) => patchStation((s) => ({ ...s, name: e.target.value }))}
          className="awp-ivory-input w-full"
        />
      </div>

      {outcome === "escalate_human" ? (
        <div>
          <label className="block text-[11px] font-bold uppercase tracking-wider text-[#4e596e] mb-1">
            Escalate to
          </label>
          <select
            disabled={!canEdit}
            value={station.config.escalateTo || "Assigned Lead Advocate"}
            onChange={(e) => patchConfig({ escalateTo: e.target.value })}
            className="awp-ivory-select w-full"
          >
            {staffDirectory.map((s) => (
              <option key={s.name} value={s.name}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      ) : (
        <div>
          <label className="block text-[11px] font-bold uppercase tracking-wider text-[#4e596e] mb-1">
            Completion note
          </label>
          <input
            type="text"
            disabled={!canEdit}
            value={station.config.endSummaryNote || ""}
            onChange={(e) => patchConfig({ endSummaryNote: e.target.value })}
            placeholder="Optional summary recorded in activity log"
            className="awp-ivory-input w-full"
          />
        </div>
      )}
    </div>
  );
}
