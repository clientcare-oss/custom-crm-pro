import React, { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { ArrowUpRight, ExternalLink, Square } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { useFirstMate } from "@/contexts/FirstMateContext";
import { useCrofty } from "@/contexts/CroftyContext";
import { CroftyStandbyBadge } from "@/components/crofty/CroftyStandbyBadge";
import { CroftyQuickActionsPanel } from "@/components/crofty/CroftyQuickActionsPanel";
import { CroftySpeechBubble } from "@/components/crofty/CroftySpeechBubble";
import { CroftyChatDrawer } from "@/components/crofty/CroftyChatDrawer";
import { CroftyTimeTrackerModal } from "@/components/crofty/CroftyTimeTrackerModal";
import { CroftyVoiceAuditionModal } from "@/components/crofty/CroftyVoiceAuditionModal";

function formatFirstMateTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
}

function formatElapsedStopwatch(sec: number): string {
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (hrs > 0) return `${hrs}h ${mins.toString().padStart(2, "0")}m`;
  return `${mins}:${s.toString().padStart(2, "0")}`;
}

/**
 * Unified Bottom-Right Utility & AI Control Suite: Crofty the Compass.
 *
 * Replaces the legacy 5-orb utility dock without losing any existing functionality:
 *  - Standby: Official Crofty circular character badge (~84px desktop / 68px mobile).
 *  - Expanded: Compact navy & brushed-gold Quick Actions panel (What's Next?, Guide Me,
 *    I'm Stuck, Ask Crofty) visually separated from preserved utilities (Page ID copy,
 *    History back, Advocate Time Tracker, First Mate live controls, Voice & Collapse).
 *  - Speech Bubble: Warm parchment & brass contextual guidance with target collision avoidance.
 *  - Ask Crofty: Responsive docked conversation panel powered by live CRM `trpc.ai.chat`.
 */
export default function FloatingUtilityDock() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const {
    activePage,
    directive,
    prefs,
    bubble,
    highlightedTargetRect,
    isSpeaking,
    voiceSupported,
    setDockExpanded,
    setChatOpen,
    triggerWhatsNext,
    toggleGuideMe,
    triggerImStuck,
    dismissBubble,
    repeatSpeech,
    toggleVoiceEnabled,
    toggleVoiceMuted,
  } = useCrofty();

  // ── Preserved First Mate Live Session Controls ──
  const { session, openPopoutWindow, isPopout, stopListening } = useFirstMate();
  const [firstMateMenuOpen, setFirstMateMenuOpen] = useState(false);
  const [voiceStudioOpen, setVoiceStudioOpen] = useState(false);

  const hasActiveFirstMateAlert = (session.alerts || []).some((a) => !a.dismissed);
  const isFirstMateLive = session.status === "ACTIVE";
  const isFirstMatePaused = session.status === "PAUSED";

  let firstMateState: "ALERT" | "LIVE" | "PAUSED" | "READY" = "READY";
  if (hasActiveFirstMateAlert && (isFirstMateLive || isFirstMatePaused)) {
    firstMateState = "ALERT";
  } else if (isFirstMateLive) {
    firstMateState = "LIVE";
  } else if (isFirstMatePaused) {
    firstMateState = "PAUSED";
  }

  const handleFirstMateClick = () => {
    if (isFirstMateLive || isFirstMatePaused) {
      setFirstMateMenuOpen((prev) => !prev);
    } else {
      setLocation("/first-mate");
    }
  };

  // ── Preserved Page ID Click-to-Copy ──
  const [pageCopied, setPageCopied] = useState(false);
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleCopyPageId = () => {
    const text = `${activePage.id} · ${activePage.name}`;
    navigator.clipboard.writeText(text).then(() => {
      setPageCopied(true);
      toast.success(`Copied ${text}`);
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = setTimeout(() => setPageCopied(false), 2000);
    });
  };

  // ── Preserved Advocate Time Tracker ──
  const isAdvocate = Boolean(user && user.role !== "client");
  const [timerModalOpen, setTimerModalOpen] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const utils = trpc.useUtils();

  const { data: activeTimer } = trpc.timeTracking.getActiveTimer.useQuery(undefined, {
    enabled: isAdvocate,
    refetchInterval: 5000,
  });

  const stopTimerMutation = trpc.timeTracking.stopTimer.useMutation({
    onSuccess: (data) => {
      toast.success(`Timer stopped! Logged ${data?.durationMinutes || 0} minutes.`);
      utils.timeTracking.getActiveTimer.invalidate();
      utils.timeTracking.getTimeEntries.invalidate();
      utils.metrics.getTimeWorkload.invalidate();
      utils.metrics.getSnapshot.invalidate();
      setElapsedSeconds(0);
    },
    onError: (err) => toast.error(err.message || "Failed to stop timer"),
  });

  useEffect(() => {
    if (!activeTimer?.startedAt) {
      setElapsedSeconds(0);
      return;
    }
    const update = () => {
      const start = new Date(activeTimer.startedAt).getTime();
      setElapsedSeconds(Math.max(0, Math.floor((Date.now() - start) / 1000)));
    };
    update();
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  }, [activeTimer?.startedAt]);

  // Operational state telemetry for Crofty's restrained standby illumination
  const hasAttentionException = (directive.exceptions || []).some(
    (e) => e.severity === "blocker" || e.severity === "attention"
  );
  const isBackgroundProcessing = (directive.activeBackgroundProcesses || []).some(
    (p) => p.status === "running" || p.status === "queued"
  );

  const activeIntent =
    bubble?.intent === "whats_next" ||
    bubble?.intent === "guide_me" ||
    bubble?.intent === "im_stuck"
      ? bubble.intent
      : prefs.chatOpen
      ? "ask"
      : null;

  const elapsedLabel = formatElapsedStopwatch(elapsedSeconds);

  return (
    <>
      {/* ── Contextual Parchment & Brass Speech Bubble (never covers highlighted target!) ── */}
      {bubble && (
        <CroftySpeechBubble
          bubble={bubble}
          dockExpanded={prefs.dockExpanded}
          chatOpen={prefs.chatOpen}
          highlightedTargetRect={highlightedTargetRect}
          voiceEnabled={prefs.voiceEnabled}
          voiceMuted={prefs.voiceMuted}
          voiceSupported={voiceSupported}
          isSpeaking={isSpeaking}
          onDismiss={dismissBubble}
          onRepeat={repeatSpeech}
          onToggleVoiceMuted={toggleVoiceMuted}
        />
      )}

      {/* ── Upgraded Ask Crofty Responsive Docked Panel ── */}
      <CroftyChatDrawer />

      {/* ── Unified Bottom-Right Crofty Control Cluster ── */}
      <aside
        aria-label="Crofty the Compass Assistant"
        className="fixed bottom-3 right-3 z-50 flex items-end select-none"
      >
        {prefs.dockExpanded && (
          <CroftyQuickActionsPanel
            activeIntent={activeIntent}
            guidanceActive={prefs.guidanceActive}
            chatOpen={prefs.chatOpen}
            voiceEnabled={prefs.voiceEnabled}
            voiceMuted={prefs.voiceMuted}
            voiceSupported={voiceSupported}
            pageId={activePage.id}
            pageName={activePage.name}
            pageCopied={pageCopied}
            isAdvocate={isAdvocate}
            isPopout={isPopout}
            firstMateState={firstMateState}
            firstMateDurationLabel={formatFirstMateTime(session.durationSeconds)}
            activeTimer={activeTimer}
            elapsedLabel={elapsedLabel}
            isStoppingTimer={stopTimerMutation.isPending}
            onWhatsNext={triggerWhatsNext}
            onGuideMe={toggleGuideMe}
            onImStuck={triggerImStuck}
            onAskCrofty={() => setChatOpen(!prefs.chatOpen)}
            onCopyPageId={handleCopyPageId}
            onNavigateBack={() => {
              if (typeof window !== "undefined") window.history.back();
            }}
            onOpenTimeTracker={() => setTimerModalOpen(true)}
            onStopTimer={() => stopTimerMutation.mutate({})}
            onFirstMateClick={handleFirstMateClick}
            onToggleVoice={toggleVoiceEnabled}
            onOpenVoiceStudio={() => setVoiceStudioOpen(true)}
            onCollapse={() => {
              setDockExpanded(false);
              setFirstMateMenuOpen(false);
            }}
          />
        )}

        <CroftyStandbyBadge
          isExpanded={prefs.dockExpanded}
          isActiveGuidance={prefs.guidanceActive || Boolean(bubble)}
          isChatOpen={prefs.chatOpen}
          hasAttentionAlert={hasAttentionException}
          isProcessing={isBackgroundProcessing}
          hasActiveTimer={Boolean(activeTimer)}
          firstMateState={firstMateState}
          onClick={() => setDockExpanded(!prefs.dockExpanded)}
        />
      </aside>

      {/* ── Preserved First Mate Active Session Menu ── */}
      {firstMateMenuOpen && (
        <div className="wp-crofty-brass-frame fixed bottom-[106px] right-3 z-[56] w-68 rounded-2xl p-3 text-xs animate-in fade-in slide-in-from-bottom-2 duration-150">
          <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#4E3B1D]">
            <div className="flex items-center gap-1.5">
              <span className="relative flex h-2 w-2">
                <span
                  className={`animate-ping absolute inline-flex h-full w-full rounded-full ${
                    isFirstMateLive ? "bg-emerald-400" : "bg-amber-400"
                  } opacity-75`}
                />
                <span
                  className={`relative inline-flex rounded-full h-2 w-2 ${
                    isFirstMateLive ? "bg-emerald-500" : "bg-amber-500"
                  }`}
                />
              </span>
              <span className="font-bold text-[#FFF4D4] uppercase tracking-wider text-[10px]">
                {isFirstMateLive ? "First Mate Live" : "First Mate Paused"}
              </span>
            </div>
            <span className="font-mono text-cyan-300 text-[10px] font-bold">
              {formatFirstMateTime(session.durationSeconds)}
            </span>
          </div>

          <div className="text-[11px] text-[#C6B697] mb-2 truncate">
            <span>Target: </span>
            <span className="font-semibold text-[#FFF4D4]">
              {session.attachedName || "Active Session"}
            </span>
          </div>

          {session.liveAssist?.currentIssue && (
            <div className="p-1.5 bg-cyan-950/50 border border-cyan-500/25 rounded-lg text-[10px] text-cyan-200 mb-2">
              <span className="font-bold text-cyan-400 uppercase tracking-wider">Issue: </span>
              {session.liveAssist.currentIssue}
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            {(isFirstMateLive || isFirstMatePaused) && (
              <button
                type="button"
                onClick={async () => {
                  setFirstMateMenuOpen(false);
                  await stopListening();
                  toast.success("Recording stopped immediately for compliance.");
                }}
                className="w-full h-8 px-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-extrabold text-[11px] flex items-center justify-between transition-colors cursor-pointer border border-rose-400/40"
              >
                <span className="flex items-center gap-1.5">
                  <Square className="w-3 h-3 fill-white" />
                  Stop Listening
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setFirstMateMenuOpen(false);
                openPopoutWindow();
              }}
              className="w-full h-8 px-2.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 border border-cyan-400/40 font-semibold flex items-center justify-between transition-colors cursor-pointer"
            >
              <span>Pop Out Floating Window</span>
              <ExternalLink className="w-3.5 h-3.5 text-cyan-300" />
            </button>

            <button
              type="button"
              onClick={() => {
                setFirstMateMenuOpen(false);
                setLocation("/first-mate");
              }}
              className="w-full h-8 px-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-[#E6D3AA] font-semibold flex items-center justify-between transition-colors cursor-pointer"
            >
              <span>Open Full First Mate Page</span>
              <ArrowUpRight className="w-3.5 h-3.5 text-[#C5A059]" />
            </button>
          </div>
        </div>
      )}

      {/* ── Preserved Advocate Time Tracker Dialog ── */}
      <CroftyTimeTrackerModal
        open={timerModalOpen}
        onOpenChange={setTimerModalOpen}
        activeTimer={activeTimer}
        elapsedLabel={elapsedLabel}
        onStopTimer={() => stopTimerMutation.mutate({})}
        isStoppingTimer={stopTimerMutation.isPending}
      />

      {/* ── Crofty Voice Audition Studio (Cloudflare Free / Local Neural / Browser / OpenAI) ── */}
      <CroftyVoiceAuditionModal
        open={voiceStudioOpen}
        onOpenChange={setVoiceStudioOpen}
      />
    </>
  );
}
