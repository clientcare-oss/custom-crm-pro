/**
 * client/src/components/automations/factory-floor/BuildAutomationLauncherModal.tsx
 *
 * Single prominent creation entry point launched from "+ Build an automation"
 * using the approved Waypoint Document Holder (`WaypointWindow`) experience.
 *
 * Presents all 3 authorized creation paths honestly:
 *  - Build with Crofty (clearly labeled as Guided Draft Composer — no false LLM claim)
 *  - Start from a template (existing Templates library)
 *  - Build from scratch (existing Assembly Workshop draft)
 */

import React from "react";
import { Compass, Layers, PlusCircle, ArrowRight, Info } from "lucide-react";
import { WaypointWindow } from "@/components/ui/WaypointWindow";

export interface BuildAutomationLauncherModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onBuildWithCrofty: () => void;
  onStartFromTemplate: () => void;
  onBuildFromScratch: () => void;
}

export function BuildAutomationLauncherModal({
  open,
  onOpenChange,
  onBuildWithCrofty,
  onStartFromTemplate,
  onBuildFromScratch,
}: BuildAutomationLauncherModalProps) {
  return (
    <WaypointWindow
      open={open}
      onOpenChange={onOpenChange}
      variant="medium"
      title="Build an automation"
      description="Choose how you want to start your new production line."
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Option 1: Build with Crofty */}
          <button
            type="button"
            onClick={() => {
              onOpenChange(false);
              onBuildWithCrofty();
            }}
            className="group text-left rounded-lg border border-[#c8b38a] bg-[#fcfaf5] hover:bg-[#fffdf8] hover:border-[#b58b3d] p-4 flex flex-col justify-between gap-3 transition-all shadow-sm hover:shadow-md cursor-pointer"
          >
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="w-9 h-9 rounded-lg bg-[#122b47] text-[#efd595] flex items-center justify-center shrink-0">
                  <Compass className="w-5 h-5" />
                </span>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[#ede4cf] border border-[#cbb483] text-[#5e471b]">
                  Guided Draft
                </span>
              </div>
              <div>
                <h3 className="font-serif text-base font-bold text-[#101a30]">
                  Build with Crofty
                </h3>
                <p className="text-xs text-[#3b475e] mt-1 leading-relaxed">
                  Describe the trigger and steps in plain English to draft an editable sequence using Waypoint&apos;s guided draft composer.
                </p>
              </div>
            </div>
            <div className="pt-2 border-t border-[#e5d9bf] flex items-center justify-between text-xs font-bold text-[#122b47] group-hover:text-[#8a631c]">
              <span>Open guided composer</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </div>
          </button>

          {/* Option 2: Start from a template */}
          <button
            type="button"
            onClick={() => {
              onOpenChange(false);
              onStartFromTemplate();
            }}
            className="group text-left rounded-lg border border-[#c8b38a] bg-[#fcfaf5] hover:bg-[#fffdf8] hover:border-[#b58b3d] p-4 flex flex-col justify-between gap-3 transition-all shadow-sm hover:shadow-md cursor-pointer"
          >
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="w-9 h-9 rounded-lg bg-[#122b47] text-[#efd595] flex items-center justify-center shrink-0">
                  <Layers className="w-5 h-5" />
                </span>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[#e2efe7] border border-[#96c4a8] text-[#185231]">
                  Ready Blueprints
                </span>
              </div>
              <div>
                <h3 className="font-serif text-base font-bold text-[#101a30]">
                  Start from a template
                </h3>
                <p className="text-xs text-[#3b475e] mt-1 leading-relaxed">
                  Browse Waypoint&apos;s pre-built IEP advocacy blueprints for intake, meeting prep, PWN tracking, and follow-up.
                </p>
              </div>
            </div>
            <div className="pt-2 border-t border-[#e5d9bf] flex items-center justify-between text-xs font-bold text-[#122b47] group-hover:text-[#8a631c]">
              <span>Browse templates</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </div>
          </button>

          {/* Option 3: Build from scratch */}
          <button
            type="button"
            onClick={() => {
              onOpenChange(false);
              onBuildFromScratch();
            }}
            className="group text-left rounded-lg border border-[#c8b38a] bg-[#fcfaf5] hover:bg-[#fffdf8] hover:border-[#b58b3d] p-4 flex flex-col justify-between gap-3 transition-all shadow-sm hover:shadow-md cursor-pointer"
          >
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="w-9 h-9 rounded-lg bg-[#122b47] text-[#efd595] flex items-center justify-center shrink-0">
                  <PlusCircle className="w-5 h-5" />
                </span>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[#e4ebf5] border border-[#b0c2dc] text-[#1a3357]">
                  Blank Line
                </span>
              </div>
              <div>
                <h3 className="font-serif text-base font-bold text-[#101a30]">
                  Build from scratch
                </h3>
                <p className="text-xs text-[#3b475e] mt-1 leading-relaxed">
                  Open a clean draft in the Assembly Workshop to select your exact trigger, timing delays, filters, and actions.
                </p>
              </div>
            </div>
            <div className="pt-2 border-t border-[#e5d9bf] flex items-center justify-between text-xs font-bold text-[#122b47] group-hover:text-[#8a631c]">
              <span>Open blank workshop</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </div>
          </button>
        </div>

        {/* Honest disclosure about guided composer vs future LLM Workshop (Section 6) */}
        <div className="rounded-md bg-[#f0e7d4] border border-[#d0bc92] px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-[#2d3748]">
          <Info className="w-4 h-4 text-[#8c641e] shrink-0 mt-0.5" aria-hidden="true" />
          <p className="leading-relaxed">
            New automations always open as safe <strong>Drafts</strong> until you review triggers, verify connections, and explicitly enable them. Full Crofty LLM workflow authoring will arrive in the Phase 2 Assembly Workshop uplift.
          </p>
        </div>
      </div>
    </WaypointWindow>
  );
}
