import React, { useMemo } from "react";
import { Compass, RotateCcw, Volume2, VolumeX, X, ArrowRight } from "lucide-react";
import type { CroftySpeechBubbleState } from "./croftyTypes";
import type { CroftyTargetRect } from "@/contexts/CroftyContext";
import { cn } from "@/lib/utils";

interface CroftySpeechBubbleProps {
  bubble: CroftySpeechBubbleState;
  dockExpanded: boolean;
  chatOpen: boolean;
  highlightedTargetRect: CroftyTargetRect | null;
  voiceEnabled: boolean;
  voiceMuted: boolean;
  voiceSupported: boolean;
  isSpeaking: boolean;
  onDismiss: () => void;
  onRepeat: () => void;
  onToggleVoiceMuted: () => void;
}

/**
 * Compact Warm-Parchment & Aged-Brass Contextual Speech Bubble for Crofty the Compass.
 * Styled directly from the Waypoint Realism Crofty reference concept, with dynamic
 * collision avoidance so it NEVER covers the highlighted control Crofty is directing toward.
 */
export function CroftySpeechBubble({
  bubble,
  dockExpanded,
  chatOpen,
  highlightedTargetRect,
  voiceEnabled,
  voiceMuted,
  voiceSupported,
  isSpeaking,
  onDismiss,
  onRepeat,
  onToggleVoiceMuted,
}: CroftySpeechBubbleProps) {
  // Compute non-overlapping anchor coordinates relative to viewport & highlighted control
  const positionStyle = useMemo<React.CSSProperties>(() => {
    const bubbleWidth = 310;
    const bubbleHeight = 148;
    const defaultBottom = dockExpanded ? 256 : 108;
    const defaultRight = chatOpen ? 416 : 18;

    if (typeof window === "undefined" || !highlightedTargetRect) {
      return {
        bottom: `${defaultBottom}px`,
        right: `${defaultRight}px`,
      };
    }

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const defaultRect = {
      left: vw - defaultRight - bubbleWidth,
      right: vw - defaultRight,
      top: vh - defaultBottom - bubbleHeight,
      bottom: vh - defaultBottom,
    };

    const pad = 16;
    const overlaps =
      defaultRect.left < highlightedTargetRect.right + pad &&
      defaultRect.right > highlightedTargetRect.left - pad &&
      defaultRect.top < highlightedTargetRect.bottom + pad &&
      defaultRect.bottom > highlightedTargetRect.top - pad;

    if (!overlaps) {
      return {
        bottom: `${defaultBottom}px`,
        right: `${defaultRight}px`,
      };
    }

    // Relocate cleanly above the highlighted target if room permits; otherwise anchor bottom-left away from target
    if (highlightedTargetRect.top > bubbleHeight + 36) {
      const safeRight = Math.max(
        18,
        Math.min(vw - bubbleWidth - 18, vw - highlightedTargetRect.right)
      );
      return {
        bottom: `${Math.min(vh - bubbleHeight - 18, vh - highlightedTargetRect.top + 18)}px`,
        right: `${safeRight}px`,
      };
    }

    return {
      bottom: `${defaultBottom}px`,
      left: "20px",
    };
  }, [dockExpanded, chatOpen, highlightedTargetRect]);

  const voiceActive = voiceEnabled && !voiceMuted;
  const showPointerTail = !positionStyle.left && !highlightedTargetRect;

  return (
    <div
      role="status"
      aria-live="polite"
      style={positionStyle}
      className={cn(
        "wp-crofty-parchment-bubble fixed z-[55] w-[308px] max-w-[calc(100vw-2rem)] rounded-[14px] px-3.5 py-2.5 text-[#1A1004]",
        "animate-in fade-in zoom-in-95 duration-200"
      )}
    >
      {/* Header Row: Compass emblem + Title + Step Counter + Voice / Repeat / Dismiss */}
      <div className="flex items-start gap-2.5">
        <div
          className={cn(
            "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border shadow-inner",
            bubble.severity === "blocker"
              ? "border-rose-800/60 bg-rose-900/15 text-rose-900"
              : bubble.severity === "attention"
              ? "border-amber-800/60 bg-amber-900/15 text-amber-900"
              : bubble.severity === "success"
              ? "border-emerald-800/60 bg-emerald-900/15 text-emerald-900"
              : "border-[#8C6426]/65 bg-[#C5A059]/25 text-[#3B2608]"
          )}
        >
          <Compass className={cn("h-4.5 w-4.5 stroke-[2.2]", isSpeaking && "animate-spin")} />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-1.5">
            <h4
              className="truncate text-[13.5px] font-extrabold leading-tight text-[#1A1004]"
              style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
            >
              {bubble.heading}
            </h4>

            <div className="flex items-center gap-0.5 shrink-0">
              {voiceSupported && (
                <>
                  <button
                    type="button"
                    onClick={onRepeat}
                    title="Repeat instruction aloud"
                    aria-label="Repeat instruction"
                    className="flex h-6 w-6 items-center justify-center rounded-md text-[#4A3210] hover:bg-[#3B2608]/12 hover:text-[#1A1004] cursor-pointer transition-colors"
                  >
                    <RotateCcw className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={onToggleVoiceMuted}
                    title={voiceActive ? "Mute voice guidance" : "Unmute voice guidance"}
                    aria-label={voiceActive ? "Mute voice" : "Unmute voice"}
                    className="flex h-6 w-6 items-center justify-center rounded-md text-[#4A3210] hover:bg-[#3B2608]/12 hover:text-[#1A1004] cursor-pointer transition-colors"
                  >
                    {voiceActive ? (
                      <Volume2 className="h-3 w-3 text-[#0C4A6E]" />
                    ) : (
                      <VolumeX className="h-3 w-3" />
                    )}
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={onDismiss}
                title="Dismiss message"
                aria-label="Dismiss Crofty speech bubble"
                className="flex h-6 w-6 items-center justify-center rounded-md text-[#4A3210] hover:bg-[#3B2608]/12 hover:text-[#1A1004] cursor-pointer transition-colors"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Concise Conversational Instruction */}
          <p className="mt-1 text-[12px] font-medium leading-[1.38] text-[#281906]">
            {bubble.message}
          </p>

          {/* Footer: Step Counter + Action Buttons */}
          {(bubble.stepIndex != null || bubble.actionLabel || bubble.secondaryActionLabel) && (
            <div className="mt-2 flex items-center justify-between gap-2 flex-wrap">
              {bubble.stepIndex != null && bubble.totalSteps != null && bubble.totalSteps > 0 ? (
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#6B4A1B]">
                  Step {bubble.stepIndex} of {bubble.totalSteps}
                </span>
              ) : (
                <span />
              )}

              <div className="flex items-center gap-1.5">
                {bubble.secondaryActionLabel && bubble.onSecondaryAction && (
                  <button
                    type="button"
                    onClick={bubble.onSecondaryAction}
                    className="rounded-md border border-[#8C6426]/65 bg-[#FFF7E2]/80 hover:bg-[#FFFDF5] px-2 py-1 text-[11px] font-bold text-[#2A1906] cursor-pointer transition-colors"
                  >
                    {bubble.secondaryActionLabel}
                  </button>
                )}
                {bubble.actionLabel && bubble.onAction && (
                  <button
                    type="button"
                    onClick={bubble.onAction}
                    className="inline-flex items-center gap-1 rounded-md border border-[#0E4A7B] bg-gradient-to-b from-[#0F3D6E] to-[#082444] hover:brightness-115 px-2.5 py-1 text-[11px] font-bold text-[#FFF6DC] shadow-sm cursor-pointer transition-all"
                  >
                    <span>{bubble.actionLabel}</span>
                    <ArrowRight className="h-3 w-3 text-[#7DD3FC]" />
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Speech Pointer Tail anchored toward Crofty */}
      {showPointerTail && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-[9px] right-8 h-4 w-4 rotate-45 border-b-2 border-r-2 border-[#B4873B] bg-[#E8CC95]"
        />
      )}
    </div>
  );
}
