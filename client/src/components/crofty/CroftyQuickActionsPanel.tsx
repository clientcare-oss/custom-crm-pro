import React from "react";
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronsRight,
  Clock,
  Copy,
  Hash,
  Headphones,
  LifeBuoy,
  Loader2,
  MessageCircle,
  Minimize2,
  Pause,
  Square,
  Volume2,
  VolumeX,
} from "lucide-react";
import { RadarReticleIcon } from "@/components/firstMate/RadarReticleIcon";
import { cn } from "@/lib/utils";
import type { CroftyQuickIntent } from "./croftyTypes";

interface CroftyQuickActionsPanelProps {
  activeIntent: CroftyQuickIntent | null;
  guidanceActive: boolean;
  chatOpen: boolean;
  voiceEnabled: boolean;
  voiceMuted: boolean;
  voiceSupported: boolean;
  pageId: string;
  pageName: string;
  pageCopied: boolean;
  isAdvocate: boolean;
  isPopout: boolean;
  firstMateState: "ALERT" | "LIVE" | "PAUSED" | "READY";
  firstMateDurationLabel: string;
  activeTimer: {
    workType: string;
    studentName?: string | null;
  } | null | undefined;
  elapsedLabel: string;
  isStoppingTimer: boolean;
  onWhatsNext: () => void;
  onGuideMe: () => void;
  onImStuck: () => void;
  onAskCrofty: () => void;
  onCopyPageId: () => void;
  onNavigateBack: () => void;
  onOpenTimeTracker: () => void;
  onStopTimer: () => void;
  onFirstMateClick: () => void;
  onToggleVoice: () => void;
  onOpenVoiceStudio?: () => void;
  onCollapse: () => void;
}

/**
 * Waypoint Realism Expanded Quick-Actions Panel beside Crofty the Compass.
 * Styled in deep obsidian navy + aged brushed-brass double bezel with subtle rivets,
 * visually separating Crofty's 4 workflow actions from CRM developer & session utilities.
 */
export function CroftyQuickActionsPanel({
  activeIntent,
  guidanceActive,
  chatOpen,
  voiceEnabled,
  voiceMuted,
  voiceSupported,
  pageId,
  pageName,
  pageCopied,
  isAdvocate,
  isPopout,
  firstMateState,
  firstMateDurationLabel,
  activeTimer,
  elapsedLabel,
  isStoppingTimer,
  onWhatsNext,
  onGuideMe,
  onImStuck,
  onAskCrofty,
  onCopyPageId,
  onNavigateBack,
  onOpenTimeTracker,
  onStopTimer,
  onFirstMateClick,
  onToggleVoice,
  onOpenVoiceStudio,
  onCollapse,
}: CroftyQuickActionsPanelProps) {
  const voiceOn = voiceEnabled && !voiceMuted;

  const actions: Array<{
    id: CroftyQuickIntent;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    active: boolean;
    onClick: () => void;
    title: string;
  }> = [
    {
      id: "whats_next",
      label: "What's Next?",
      icon: ChevronsRight,
      active: activeIntent === "whats_next",
      onClick: onWhatsNext,
      title: "Identify your next actionable responsibility from real workflow state",
    },
    {
      id: "guide_me",
      label: guidanceActive ? "Guiding Active" : "Guide Me",
      icon: BookOpen,
      active: guidanceActive,
      onClick: onGuideMe,
      title: "Toggle step-by-step live guidance that advances as you complete actions",
    },
    {
      id: "im_stuck",
      label: "I'm Stuck",
      icon: LifeBuoy,
      active: activeIntent === "im_stuck",
      onClick: onImStuck,
      title: "Diagnose what is blocking progress and see actionable options",
    },
    {
      id: "ask",
      label: "Ask Crofty",
      icon: MessageCircle,
      active: chatOpen,
      onClick: onAskCrofty,
      title: "Open Ask Crofty full AI conversation panel",
    },
  ];

  return (
    <div
      role="region"
      aria-label="Crofty the Compass Quick Actions"
      className={cn(
        "wp-crofty-brass-frame relative mr-2.5 w-[228px] sm:w-[244px] rounded-[14px] p-2.5",
        "animate-in fade-in slide-in-from-right-3 duration-200"
      )}
    >
      {/* Subtle 4-corner brass rivets */}
      <span aria-hidden="true" className="pointer-events-none absolute top-1.5 left-1.5 h-1 w-1 rounded-full bg-[#D9B66B]/70" />
      <span aria-hidden="true" className="pointer-events-none absolute top-1.5 right-1.5 h-1 w-1 rounded-full bg-[#D9B66B]/70" />
      <span aria-hidden="true" className="pointer-events-none absolute bottom-1.5 left-1.5 h-1 w-1 rounded-full bg-[#D9B66B]/70" />
      <span aria-hidden="true" className="pointer-events-none absolute bottom-1.5 right-1.5 h-1 w-1 rounded-full bg-[#D9B66B]/70" />

      {/* ── SECTION 1: WORKFLOW ASSISTANCE (4 Stacked Brushed-Brass Pills) ── */}
      <div className="flex flex-col gap-1.5">
        {actions.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              title={item.title}
              data-crofty-action={item.id}
              className={cn(
                "group relative flex w-full items-center gap-2.5 rounded-full px-3.5 py-2 text-left cursor-pointer transition-all duration-150",
                item.active
                  ? "bg-gradient-to-b from-[#0D325B] via-[#092342] to-[#06172D] border-[1.5px] border-[#56C8FF] text-[#FFFDF5] shadow-[0_0_12px_rgba(56,189,248,0.45),inset_0_1px_1px_rgba(186,230,253,0.4)]"
                  : "bg-gradient-to-b from-[#111E31] via-[#0A1322] to-[#050B14] border border-[#9E7B3B]/80 hover:border-[#DFBE77] text-[#F5E6C4] hover:text-[#FFF8E6] shadow-[inset_0_1px_0_rgba(255,232,168,0.16),0_2px_6px_rgba(0,0,0,0.65)]"
              )}
            >
              <Icon
                className={cn(
                  "h-4 w-4 shrink-0 transition-transform duration-150 group-hover:scale-105",
                  item.active ? "text-[#7DD3FC]" : "text-[#DFBE77]"
                )}
              />
              <span
                className="flex-1 truncate text-[13px] font-bold tracking-[0.015em]"
                style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
              >
                {item.label}
              </span>
              {item.id === "guide_me" && guidanceActive && (
                <span className="h-2 w-2 rounded-full bg-sky-300 shadow-[0_0_6px_rgba(125,211,252,0.9)] shrink-0" />
              )}
            </button>
          );
        })}
      </div>

      {/* ── ENGRAVED BRASS SEPARATOR: WORKFLOW vs. UTILITIES & DEV TOOLS ── */}
      <div className="my-2 flex items-center gap-2">
        <span className="h-px flex-1 bg-gradient-to-r from-transparent via-[#9E7B3B]/70 to-[#9E7B3B]/40" />
        <span className="text-[9px] font-semibold uppercase tracking-[0.14em] text-[#B89D6A]">
          Utilities
        </span>
        <span className="h-px flex-1 bg-gradient-to-l from-transparent via-[#9E7B3B]/70 to-[#9E7B3B]/40" />
      </div>

      {/* ── SECTION 2: PRESERVED CRM UTILITIES (Page ID Copy, Back, Timer, First Mate, Voice, Collapse) ── */}
      <div className="space-y-1.5">
        {/* Page ID click-to-copy brass plate */}
        <button
          type="button"
          onClick={onCopyPageId}
          title={pageCopied ? "Copied!" : `Click to copy "${pageId} · ${pageName}"`}
          data-crofty-utility="page-id-copy"
          className={cn(
            "flex w-full items-center justify-between gap-1.5 rounded-lg px-2 py-1 text-left cursor-pointer transition-colors border",
            pageCopied
              ? "bg-emerald-950/75 border-emerald-400/60 text-emerald-200"
              : "bg-[#030C1A]/90 border-[#5B4521]/75 hover:border-[#C5A059] text-[#E6D3AA]"
          )}
        >
          <span className="flex items-center gap-1.5 min-w-0">
            <Hash className="h-3 w-3 shrink-0 text-[#C5A059]" />
            <span className="font-mono text-[10.5px] font-bold text-[#FFE394] shrink-0">
              {pageId}
            </span>
            <span className="truncate text-[10px] text-[#C6B697]">
              {pageName}
            </span>
          </span>
          {pageCopied ? (
            <Check className="h-3 w-3 shrink-0 text-emerald-300" />
          ) : (
            <Copy className="h-3 w-3 shrink-0 text-[#B89D6A]" />
          )}
        </button>

        {/* Active Running Stopwatch Bar (preserved live timer readout + Stop) */}
        {isAdvocate && activeTimer && (
          <div className="flex items-center justify-between gap-1.5 rounded-lg border border-emerald-400/45 bg-emerald-950/55 px-2 py-1">
            <button
              type="button"
              onClick={onOpenTimeTracker}
              className="flex items-center gap-1.5 min-w-0 text-left cursor-pointer"
              title="Open active time tracker"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
              <span className="font-mono text-[10.5px] font-bold text-emerald-200 shrink-0">
                {elapsedLabel}
              </span>
              <span className="truncate text-[10px] text-emerald-100/80">
                {activeTimer.studentName || activeTimer.workType}
              </span>
            </button>
            <button
              type="button"
              onClick={onStopTimer}
              disabled={isStoppingTimer}
              title="Stop & save timer"
              className="inline-flex items-center gap-1 rounded bg-rose-600/80 hover:bg-rose-500 px-1.5 py-0.5 text-[9.5px] font-bold text-white cursor-pointer shrink-0"
            >
              {isStoppingTimer ? (
                <Loader2 className="h-2.5 w-2.5 animate-spin" />
              ) : (
                <Square className="h-2.5 w-2.5 fill-current" />
              )}
              Stop
            </button>
          </div>
        )}

        {/* Compact Icon Utilities Row: Back · First Mate · Time Tracker · Voice · Collapse */}
        <div className="flex items-center justify-between gap-1 pt-0.5">
          <button
            type="button"
            onClick={onNavigateBack}
            title="Navigate Back (History)"
            aria-label="Navigate Back"
            className="flex h-7 flex-1 items-center justify-center rounded-lg border border-[#4E3B1D] bg-[#040E1D] text-[#D8C59E] hover:border-[#C5A059] hover:text-[#FFF4D4] cursor-pointer transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
          </button>

          {!isPopout && (
            <button
              type="button"
              onClick={onFirstMateClick}
              title={
                firstMateState === "ALERT"
                  ? "First Mate: Alert Detected"
                  : firstMateState === "LIVE"
                  ? `First Mate Live (${firstMateDurationLabel})`
                  : firstMateState === "PAUSED"
                  ? "First Mate: Paused"
                  : "First Mate Live Meeting Copilot"
              }
              aria-label="First Mate Copilot"
              className={cn(
                "relative flex h-7 flex-1 items-center justify-center rounded-lg border cursor-pointer transition-colors",
                firstMateState === "ALERT"
                  ? "border-rose-400/70 bg-rose-950/60 text-rose-200"
                  : firstMateState === "LIVE"
                  ? "border-cyan-400/70 bg-cyan-950/60 text-cyan-200"
                  : firstMateState === "PAUSED"
                  ? "border-amber-400/70 bg-amber-950/60 text-amber-200"
                  : "border-[#4E3B1D] bg-[#040E1D] text-cyan-300 hover:border-[#C5A059]"
              )}
            >
              <RadarReticleIcon className="h-4 w-4" pulse={firstMateState === "LIVE"} />
              {firstMateState === "PAUSED" && (
                <Pause className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 text-amber-300 fill-amber-300" />
              )}
            </button>
          )}

          {isAdvocate && (
            <button
              type="button"
              onClick={onOpenTimeTracker}
              title={activeTimer ? `Timer Running (${elapsedLabel})` : "Advocate Time Tracker"}
              aria-label="Advocate Time Tracker"
              className={cn(
                "flex h-7 flex-1 items-center justify-center rounded-lg border cursor-pointer transition-colors",
                activeTimer
                  ? "border-emerald-400/70 bg-emerald-950/60 text-emerald-300"
                  : "border-[#4E3B1D] bg-[#040E1D] text-[#D8C59E] hover:border-[#C5A059] hover:text-[#FFF4D4]"
              )}
            >
              <Clock className="h-3.5 w-3.5" />
            </button>
          )}

          {voiceSupported && (
            <button
              type="button"
              onClick={onToggleVoice}
              title={voiceOn ? "Voice Guidance On (Click to mute)" : "Voice Guidance Off (Click to enable)"}
              aria-label={voiceOn ? "Mute Crofty voice" : "Enable Crofty voice"}
              className={cn(
                "flex h-7 flex-1 items-center justify-center rounded-lg border cursor-pointer transition-colors",
                voiceOn
                  ? "border-sky-400/70 bg-sky-950/60 text-sky-200"
                  : "border-[#4E3B1D] bg-[#040E1D] text-[#A89674] hover:border-[#C5A059] hover:text-[#FFF4D4]"
              )}
            >
              {voiceOn ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            </button>
          )}

          {onOpenVoiceStudio && (
            <button
              type="button"
              onClick={onOpenVoiceStudio}
              title="Audition & Switch Crofty Voice (Cloudflare Free / Local Neural / Browser)"
              aria-label="Crofty Voice Audition Studio"
              data-crofty-utility="voice-audition"
              className="flex h-7 flex-1 items-center justify-center rounded-lg border border-[#4E3B1D] bg-[#040E1D] text-[#DFBE77] hover:border-[#C5A059] hover:text-[#FFF4D4] cursor-pointer transition-colors"
            >
              <Headphones className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={onCollapse}
            title="Collapse to Crofty Standby Badge"
            aria-label="Collapse Crofty Panel"
            className="flex h-7 flex-1 items-center justify-center rounded-lg border border-[#4E3B1D] bg-[#040E1D] text-[#A89674] hover:border-[#C5A059] hover:text-[#FFF4D4] cursor-pointer transition-colors"
          >
            <Minimize2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
