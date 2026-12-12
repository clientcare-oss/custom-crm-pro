/**
 * client/src/components/automations/templates/BlueprintExpandedAndExplainModals.tsx
 *
 * Phase 5 — Automation Templates ("The Blueprint Archive" · PG-013-TPL)
 *  1. ExpandedBlueprintModal (Section 12):
 *     Full read-only drafting table inspection for complex blueprints with:
 *       - Expand / Fit workflow / Zoom controls
 *       - Interactive Phase 2 WorkshopMiniMap
 *       - Search for a step
 *       - Collapse & expand decision branches
 *       - Click any block to inspect its exact configuration
 *  2. BlueprintExplainModal (Section 14):
 *     Deterministic 8-question plain-language breakdown + optional Explain with Crofty
 */

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  Compass,
  Crosshair,
  HelpCircle,
  Map as MapIcon,
  Minus,
  Plus,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { WaypointWindow } from "@/components/ui/WaypointWindow";
import {
  findStationById,
  flattenAllStations,
  type WorkshopStation,
} from "@shared/automationWorkshopGraph";
import type { BlueprintArchiveEnrichedTemplate } from "@shared/automationBlueprintTemplatesTypes";
import { WorkshopMiniMap } from "../workshop/WorkshopMiniMap";
import type { CanvasViewportMetrics } from "../workshop/WorkshopConveyorCanvas";
import { BlueprintFlowchartPreview } from "./BlueprintFlowchartPreview";

export function ExpandedBlueprintModal({
  open,
  onOpenChange,
  template,
  onPreviewTest,
  onUseTemplate,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  template: BlueprintArchiveEnrichedTemplate | null;
  onPreviewTest: () => void;
  onUseTemplate: () => void;
}) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [stepQuery, setStepQuery] = useState("");
  const [showMiniMap, setShowMiniMap] = useState(true);
  const [selectedStationId, setSelectedStationId] = useState<string | null>(null);
  const [collapsedDecisions, setCollapsedDecisions] = useState<Set<string>>(new Set());
  const [viewportMetrics, setViewportMetrics] = useState<CanvasViewportMetrics>({
    scrollLeft: 0,
    scrollTop: 0,
    clientWidth: 900,
    clientHeight: 360,
    scrollWidth: 1100,
    scrollHeight: 380,
  });

  useEffect(() => {
    if (open && template) {
      setZoom(1);
      setStepQuery("");
      setCollapsedDecisions(new Set());
      setSelectedStationId(template.graph.trigger.id);
    }
  }, [open, template?.id]);

  const flatStations = useMemo(
    () => (template ? flattenAllStations(template.graph) : []),
    [template]
  );

  const highlightedNodeIds = useMemo(() => {
    const q = stepQuery.trim().toLowerCase();
    if (!q || !template) return undefined;
    const matched = new Set<string>();
    if (template.graph.trigger.name.toLowerCase().includes(q)) {
      matched.add(template.graph.trigger.id);
    }
    for (const item of flatStations) {
      const hay = `${item.station.name} ${item.station.kind} ${item.station.config.question || ""} ${item.station.config.templateName || ""} ${item.station.config.taskTitle || ""}`.toLowerCase();
      if (hay.includes(q)) matched.add(item.station.id);
    }
    return matched;
  }, [stepQuery, template, flatStations]);

  const inspectedStation: WorkshopStation | null = useMemo(() => {
    if (!template || !selectedStationId) return null;
    if (template.graph.trigger.id === selectedStationId) return template.graph.trigger;
    return findStationById(template.graph, selectedStationId);
  }, [template, selectedStationId]);

  if (!template) return null;

  const syncMetrics = () => {
    const el = viewportRef.current;
    if (!el) return;
    setViewportMetrics({
      scrollLeft: el.scrollLeft,
      scrollTop: el.scrollTop,
      clientWidth: el.clientWidth,
      clientHeight: el.clientHeight,
      scrollWidth: Math.max(el.scrollWidth, el.clientWidth),
      scrollHeight: Math.max(el.scrollHeight, el.clientHeight),
    });
  };

  const handleFitWorkflow = () => {
    setZoom(1);
    if (viewportRef.current) {
      viewportRef.current.scrollTo({ left: 0, top: 0, behavior: "smooth" });
    }
  };

  const handleToggleDecisionCollapse = (decId: string) => {
    setCollapsedDecisions((prev) => {
      const next = new Set(prev);
      if (next.has(decId)) next.delete(decId);
      else next.add(decId);
      return next;
    });
  };

  return (
    <WaypointWindow
      open={open}
      onOpenChange={onOpenChange}
      variant="large"
      title={`Expanded Blueprint · ${template.name}`}
      description={`Read-only engineering schematic (${flatStations.length + 1} stations · v${template.version}). Inspect steps before creating an editable draft.`}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3 w-full">
          <span className="text-xs text-[#cbb88b]">
            Read-only blueprint preview · Closing returns directly to your archive selection.
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onOpenChange(false);
                onPreviewTest();
              }}
              className="atp-preview-test-btn !h-9 !px-4 !text-xs"
            >
              Preview test
            </button>
            <button
              type="button"
              onClick={() => {
                onOpenChange(false);
                onUseTemplate();
              }}
              className="atp-use-template-btn !h-9 !px-5 !text-sm"
            >
              Use template
            </button>
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="af-navy-btn px-3.5 py-1.5 text-xs"
            >
              Back to archive
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-4" data-expanded-blueprint-modal="true">
        {/* Blueprint Toolbar: Search Step | Fit | Zoom | Mini Map */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#071936] border border-[#b4924f]/40 px-3 py-2 text-[#f4ecde]">
          <div className="relative flex items-center flex-1 min-w-[200px] max-w-xs">
            <Search className="w-3.5 h-3.5 text-[#d9ba74] absolute left-2.5 pointer-events-none" />
            <input
              type="text"
              value={stepQuery}
              onChange={(e) => setStepQuery(e.target.value)}
              placeholder="Find a step in blueprint..."
              aria-label="Find a step in blueprint"
              data-expanded-step-search="true"
              className="w-full h-8 pl-8 pr-7 rounded bg-[#030d1f] border border-[#b4924f]/40 text-xs text-[#f4ecde] placeholder:text-[#90a6c7] focus:outline-none focus:border-[#f0d48f]"
            />
            {stepQuery && (
              <button
                type="button"
                onClick={() => setStepQuery("")}
                aria-label="Clear step search"
                className="absolute right-2 text-[#a7bad4] hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.65, Number((z - 0.15).toFixed(2))))}
              className="atp-blueprint-tool-btn !h-8 !px-2.5"
              aria-label="Zoom out blueprint"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="text-xs font-mono text-[#e8cf91] min-w-[44px] text-center">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(1.6, Number((z + 0.15).toFixed(2))))}
              className="atp-blueprint-tool-btn !h-8 !px-2.5"
              aria-label="Zoom in blueprint"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleFitWorkflow}
              className="atp-blueprint-tool-btn !h-8"
              data-expanded-fit-btn="true"
            >
              <Crosshair className="w-3.5 h-3.5 text-[#ebd08e]" />
              <span>Fit workflow</span>
            </button>
            <button
              type="button"
              onClick={() => setShowMiniMap((v) => !v)}
              className={`atp-blueprint-tool-btn !h-8 ${showMiniMap ? "border-[#f4d88f] text-[#fff6dc]" : ""}`}
            >
              <MapIcon className="w-3.5 h-3.5 text-[#ebd08e]" />
              <span>{showMiniMap ? "Hide Mini Map" : "Mini Map"}</span>
            </button>
          </div>
        </div>

        {/* Full Engineering Blueprint Drafting Canvas */}
        <div
          ref={viewportRef}
          onScroll={syncMetrics}
          className="rounded-lg border-2 border-[#8c6b2f] overflow-auto p-5 min-h-[300px] max-h-[420px]"
          style={{
            backgroundColor: "#0a2247",
            backgroundImage:
              "linear-gradient(rgba(182, 216, 255, 0.12) 1px, transparent 1px), linear-gradient(90deg, rgba(182, 216, 255, 0.12) 1px, transparent 1px)",
            backgroundSize: "48px 48px",
          }}
        >
          <BlueprintFlowchartPreview
            graph={template.graph}
            compact={false}
            zoom={zoom}
            selectedNodeId={selectedStationId}
            highlightedNodeIds={highlightedNodeIds}
            collapsedDecisionIds={collapsedDecisions}
            onSelectStation={(stId) => setSelectedStationId(stId)}
            onToggleDecisionCollapse={handleToggleDecisionCollapse}
          />
        </div>

        {/* Bottom Split: Selected Operation Inspector + Interactive Phase 2 Mini Map */}
        <div className={`grid gap-4 ${showMiniMap ? "grid-cols-1 lg:grid-cols-12" : "grid-cols-1"}`}>
          <div
            className={`${showMiniMap ? "lg:col-span-7" : ""} rounded-lg border border-[#c7b48b] bg-[#faf3e4] p-4 text-[#0e1d36]`}
            data-expanded-operation-inspector="true"
          >
            <div className="flex items-center justify-between gap-2 mb-2">
              <h4 className="font-serif text-base font-bold text-[#0e1d36] m-0">
                Inspect operation:{" "}
                <span className="text-[#1a3e72]">
                  {inspectedStation?.name || "Select any station above"}
                </span>
              </h4>
              {inspectedStation && (
                <span className="text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[#122b47] text-[#f5dfaa]">
                  {inspectedStation.kind}
                </span>
              )}
            </div>

            {inspectedStation ? (
              <div className="space-y-1.5 text-xs text-[#1d314f]">
                {inspectedStation.kind === "trigger" && (
                  <p className="m-0">
                    <strong>Starts on event:</strong>{" "}
                    {String(inspectedStation.config.triggerEvent || "scheduled_event").replace(/_/g, " ")}
                    {inspectedStation.config.meetingType
                      ? ` · Meeting type: ${inspectedStation.config.meetingType}`
                      : ""}
                  </p>
                )}
                {inspectedStation.kind === "decision" && (
                  <p className="m-0">
                    <strong>Decision evaluated:</strong>{" "}
                    {inspectedStation.config.question || inspectedStation.name} — splits into{" "}
                    {(inspectedStation.config.branches || []).map((b) => b.label).join(" / ")} branches.
                  </p>
                )}
                {inspectedStation.kind === "action" && (
                  <>
                    <p className="m-0">
                      <strong>Action type:</strong>{" "}
                      {String(inspectedStation.config.actionSubtype || "action").replace(/_/g, " ")}
                    </p>
                    {inspectedStation.config.emailSubject && (
                      <p className="m-0">
                        <strong>Email subject:</strong> {inspectedStation.config.emailSubject}
                      </p>
                    )}
                    {inspectedStation.config.taskTitle && (
                      <p className="m-0">
                        <strong>Task title:</strong> {inspectedStation.config.taskTitle}
                      </p>
                    )}
                    {inspectedStation.config.fileName && (
                      <p className="m-0">
                        <strong>Smart File:</strong> {inspectedStation.config.fileName}
                      </p>
                    )}
                  </>
                )}
                {inspectedStation.kind === "wait" && (
                  <p className="m-0">
                    <strong>Waiting period:</strong>{" "}
                    {inspectedStation.config.delayValue} {inspectedStation.config.delayUnit} (
                    {String(inspectedStation.config.delayAnchor || "after_prev").replace(/_/g, " ")})
                  </p>
                )}
                {inspectedStation.kind === "approval" && (
                  <p className="m-0">
                    <strong>Human approval required:</strong>{" "}
                    {inspectedStation.config.approverName || "Assigned Lead Advocate"} —{" "}
                    {inspectedStation.config.approvalInstructions || "Workflow pauses until reviewed."}
                  </p>
                )}
                {inspectedStation.kind === "crofty" && (
                  <p className="m-0">
                    <strong>Crofty assignment:</strong>{" "}
                    {inspectedStation.config.croftyGoal || "Prepares structured draft under company AI rules."}
                  </p>
                )}
                {inspectedStation.kind === "end" && (
                  <p className="m-0">
                    <strong>Completion:</strong>{" "}
                    {inspectedStation.config.endSummaryNote || "Workflow finishes cleanly on this path."}
                  </p>
                )}
              </div>
            ) : (
              <p className="text-xs text-[#4a5b75] m-0">
                Click any station or decision diamond on the blueprint above to inspect its exact configuration.
              </p>
            )}
          </div>

          {showMiniMap && (
            <div className="lg:col-span-5">
              <WorkshopMiniMap
                graph={template.graph}
                issues={[]}
                selectedStationId={selectedStationId || template.graph.trigger.id}
                viewportMetrics={viewportMetrics}
                zoom={zoom}
                onZoomIn={() => setZoom((z) => Math.min(1.6, Number((z + 0.15).toFixed(2))))}
                onZoomOut={() => setZoom((z) => Math.max(0.65, Number((z - 0.15).toFixed(2))))}
                onZoomReset={handleFitWorkflow}
                onPanToNormalized={(nx, ny) => {
                  const el = viewportRef.current;
                  if (!el) return;
                  el.scrollTo({
                    left: nx * Math.max(0, el.scrollWidth - el.clientWidth),
                    top: ny * Math.max(0, el.scrollHeight - el.clientHeight),
                    behavior: "smooth",
                  });
                }}
                onSelectAndCenterStation={(stId) => setSelectedStationId(stId)}
                onJumpToStart={() => setSelectedStationId(template.graph.trigger.id)}
                onOpenFullMap={handleFitWorkflow}
                onCollapse={() => setShowMiniMap(false)}
              />
            </div>
          )}
        </div>
      </div>
    </WaypointWindow>
  );
}

export function BlueprintExplainModal({
  open,
  onOpenChange,
  template,
  aiEnabled,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  template: BlueprintArchiveEnrichedTemplate | null;
  aiEnabled: boolean;
}) {
  const [showCroftyTips, setShowCroftyTips] = useState(false);

  useEffect(() => {
    if (open) setShowCroftyTips(false);
  }, [open, template?.id]);

  if (!template) return null;
  const ex = template.explanation;

  const qaRows = [
    { q: "When does this start?", a: ex.whenDoesItStart },
    { q: "What information does it check?", a: ex.whatInfoDoesItCheck },
    { q: "Who will be contacted?", a: ex.whoWillBeContacted },
    { q: "What will be sent?", a: ex.whatWillBeSent },
    { q: "What happens if the condition is met?", a: ex.ifConditionMet },
    { q: "What happens if it is not met?", a: ex.ifConditionNotMet },
    { q: "Does someone need to approve anything?", a: ex.requiresApproval },
    { q: "When does the automation stop?", a: ex.whenDoesItStop },
  ];

  return (
    <WaypointWindow
      open={open}
      onOpenChange={onOpenChange}
      variant="large"
      title={`Plain-Language Guide · ${template.name}`}
      description={template.intendedPurpose || template.description}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2 w-full">
          <span className="text-xs text-[#cbb88b]">
            Deterministic explanation generated directly from live blueprint steps ($0 AI credits).
          </span>
          <div className="flex items-center gap-2">
            {aiEnabled && (
              <button
                type="button"
                onClick={() => setShowCroftyTips((v) => !v)}
                className="af-navy-btn px-3.5 py-1.5 text-xs"
              >
                <Compass className="w-3.5 h-3.5 text-[#ebd08e]" />
                <span>{showCroftyTips ? "Hide Crofty walkthrough" : "Explain with Crofty"}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="atp-use-template-btn !h-9 !px-5 !text-sm"
            >
              Done
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {qaRows.map((row) => (
            <div
              key={row.q}
              className="rounded-lg border border-[#d6c6a2] bg-white/80 p-3.5 shadow-sm"
            >
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#14305c] mb-1">
                <HelpCircle className="w-3.5 h-3.5 text-[#a17828] shrink-0" />
                <span>{row.q}</span>
              </div>
              <p className="text-xs text-[#1f304d] leading-relaxed m-0">{row.a}</p>
            </div>
          ))}
        </div>

        {template.instructions && (
          <div className="rounded-lg border border-[#c9b382] bg-[#f4ead2] p-3.5 text-xs text-[#142541]">
            <strong className="font-serif text-sm block mb-1">Setup instructions</strong>
            <p className="m-0 leading-relaxed">{template.instructions}</p>
          </div>
        )}

        {showCroftyTips && (
          <div className="rounded-lg border border-[#967332] bg-[#091c3a] p-4 text-xs text-[#f4ecde] space-y-2">
            <div className="flex items-center gap-2 text-[#f3d997] font-bold">
              <Sparkles className="w-4 h-4" />
              <span>Crofty&apos;s Practical Walkthrough</span>
            </div>
            <p className="m-0 leading-relaxed text-[#dfe8f6]">
              Think of <strong>{template.name}</strong> as an automatic safety checklist for your team.{" "}
              {ex.whenDoesItStart} Before anything external happens, you can click{" "}
              <strong>Preview test</strong> to watch a synthetic family travel through every branch without sending a single real message.
            </p>
            <div className="flex items-center gap-1.5 text-emerald-300 text-[11px] font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>
                {template.requirements.summaryLine}
              </span>
            </div>
          </div>
        )}
      </div>
    </WaypointWindow>
  );
}
