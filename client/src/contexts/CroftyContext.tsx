import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { resolvePageId } from "@/lib/pageIdRegistry";
import type {
  CroftyPageDirective,
  CroftyPreferences,
  CroftySanitizedAiContext,
  CroftySpeechBubbleState,
  CroftyStepDirective,
  CroftyVoiceProviderId,
} from "@/components/crofty/croftyTypes";
import {
  buildDefaultCrmDirective,
  type CroftyDailyBriefingSnapshot,
} from "@/components/crofty/croftyDefaultDirectives";
import {
  resolveGuideMeBubble,
  resolveImStuckBubble,
  resolveWhatsNextBubble,
} from "@/components/crofty/croftyGuidanceResolvers";
import {
  getCroftyVoiceAdapter,
  setCroftyRemoteSynthesizer,
  type CroftySpeakMetadata,
} from "@/components/crofty/croftyVoice";
import {
  recordCroftyListenVisible,
  recordCroftyTaskCompleted,
  setCroftyTelemetrySender,
} from "@/components/crofty/croftyVoiceTelemetry";

const PREFS_STORAGE_KEY = "waypoint_crofty_preferences_v1";
const LEGACY_DOCK_EXPANDED_KEY = "waypoint_utility_dock_expanded";

const DEFAULT_PREFS: CroftyPreferences = {
  dockExpanded: false,
  guidanceActive: false,
  voiceEnabled: false,
  voiceMuted: false,
  chatOpen: false,
  voiceProvider: "neural_scottish",
};

const VALID_VOICE_PROVIDERS: CroftyVoiceProviderId[] = [
  "neural_scottish",
  "cloudflare_aura",
  "elevenlabs",
  "browser_tts",
];

function loadInitialPreferences(): CroftyPreferences {
  if (typeof window === "undefined") return DEFAULT_PREFS;
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<CroftyPreferences> & {
        voiceProviderExplicit?: boolean;
      };
      const rawProv = parsed.voiceProvider;
      const resolvedProv: CroftyVoiceProviderId =
        rawProv && VALID_VOICE_PROVIDERS.includes(rawProv)
          ? rawProv === "browser_tts" && !parsed.voiceProviderExplicit
            ? "neural_scottish"
            : rawProv
          : "neural_scottish";
      return {
        dockExpanded: Boolean(parsed.dockExpanded),
        guidanceActive: Boolean(parsed.guidanceActive),
        voiceEnabled: Boolean(parsed.voiceEnabled),
        voiceMuted: Boolean(parsed.voiceMuted),
        chatOpen: Boolean(parsed.chatOpen),
        voiceProvider: resolvedProv,
      };
    }
    const legacyExpanded = window.localStorage.getItem(LEGACY_DOCK_EXPANDED_KEY) === "true";
    return { ...DEFAULT_PREFS, dockExpanded: legacyExpanded };
  } catch {
    return DEFAULT_PREFS;
  }
}

function savePreferences(prefs: CroftyPreferences) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
    window.localStorage.setItem(LEGACY_DOCK_EXPANDED_KEY, String(prefs.dockExpanded));
  } catch {
    // ignore quota/private mode errors
  }
}

export interface CroftyTargetRect {
  top: number;
  left: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

interface CroftyContextValue {
  activePage: { id: string; name: string };
  directive: CroftyPageDirective;
  hasRegisteredPageDirective: boolean;
  activeStep: CroftyStepDirective | null;
  activeStepIndex: number;
  completedStepCount: number;
  totalStepCount: number;
  prefs: CroftyPreferences;
  bubble: CroftySpeechBubbleState | null;
  highlightedTargetId: string | null;
  highlightedTargetRect: CroftyTargetRect | null;
  isSpeaking: boolean;
  voiceSupported: boolean;
  chatSeedPrompt: string | null;
  registerPageDirective: (directive: CroftyPageDirective | null) => void;
  setDockExpanded: (expanded: boolean) => void;
  setChatOpen: (open: boolean, seedPrompt?: string | null) => void;
  clearChatSeedPrompt: () => void;
  triggerWhatsNext: () => void;
  toggleGuideMe: () => void;
  triggerImStuck: () => void;
  dismissBubble: () => void;
  repeatSpeech: () => void;
  speakText: (text: string, meta?: CroftySpeakMetadata) => void;
  toggleVoiceEnabled: () => void;
  toggleVoiceMuted: () => void;
  setVoiceProvider: (provider: CroftyVoiceProviderId) => void;
  buildSanitizedAiContext: (intent?: "whats_next" | "guide_me" | "im_stuck" | "ask") => CroftySanitizedAiContext;
}

const CroftyContext = createContext<CroftyContextValue | null>(null);

export function CroftyProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [location, setLocation] = useLocation();

  // Track live active Page ID & Name
  const [activePage, setActivePage] = useState<{ id: string; name: string }>(() =>
    resolvePageId(location, typeof window !== "undefined" ? window.location.search : "")
  );

  useEffect(() => {
    setActivePage(
      resolvePageId(location, typeof window !== "undefined" ? window.location.search : "")
    );
  }, [location]);

  useEffect(() => {
    const onPageIdChange = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (detail?.id) {
        setActivePage({ id: String(detail.id), name: String(detail.name || "Waypoint View") });
      }
    };
    window.addEventListener("waypoint:page-id-change", onPageIdChange);
    return () => window.removeEventListener("waypoint:page-id-change", onPageIdChange);
  }, []);

  // Live authorized CRM briefing for CRM-wide fallback context (staff/advocates only)
  const isAuthenticatedStaff = Boolean(user && user.role !== "client");
  const briefingQuery = trpc.ai.dailyBriefing.useQuery(undefined, {
    enabled: isAuthenticatedStaff,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });

  const briefingSnapshot: CroftyDailyBriefingSnapshot | null = useMemo(() => {
    const data = briefingQuery.data;
    if (!data) return null;
    return {
      todayAppointmentsCount: data.todayAppointments?.length ?? 0,
      nextAppointmentTitle: data.todayAppointments?.[0]?.title ?? null,
      overdueTaskCount: data.overdueTasks?.length ?? 0,
      firstOverdueTaskTitle: data.overdueTasks?.[0]?.title ?? null,
      dueTodayTaskCount: data.dueTodayTasks?.length ?? 0,
      openTaskCount: data.openTaskCount ?? 0,
    };
  }, [briefingQuery.data]);

  // Registered live page directive (overrides default fallback while page is mounted)
  const [registeredDirective, setRegisteredDirective] = useState<CroftyPageDirective | null>(null);
  const registerPageDirective = useCallback((directive: CroftyPageDirective | null) => {
    setRegisteredDirective(directive);
  }, []);

  const directive: CroftyPageDirective = useMemo(() => {
    if (registeredDirective) return registeredDirective;
    return buildDefaultCrmDirective({
      pageId: activePage.id,
      pageName: activePage.name,
      location,
      briefing: briefingSnapshot,
      employeeName: user?.name ?? null,
      isClientPortal: user?.role === "client",
    });
  }, [registeredDirective, activePage.id, activePage.name, location, briefingSnapshot, user?.name, user?.role]);

  // Compute real step progress strictly from `directive.steps`
  const { activeStep, activeStepIndex, completedStepCount, totalStepCount } = useMemo(() => {
    const steps = directive.steps || [];
    const completed = steps.filter((s) => s.completed).length;
    const firstIncompleteIdx = steps.findIndex((s) => !s.completed);
    return {
      activeStep: firstIncompleteIdx >= 0 ? steps[firstIncompleteIdx] : null,
      activeStepIndex: firstIncompleteIdx,
      completedStepCount: completed,
      totalStepCount: steps.length,
    };
  }, [directive.steps]);

  // Persisted employee preferences
  const [prefs, setPrefs] = useState<CroftyPreferences>(loadInitialPreferences);
  const updatePrefs = useCallback((updater: (prev: CroftyPreferences) => CroftyPreferences) => {
    setPrefs((prev) => {
      const next = updater(prev);
      savePreferences(next);
      return next;
    });
  }, []);

  const [bubble, setBubble] = useState<CroftySpeechBubbleState | null>(null);
  const [chatSeedPrompt, setChatSeedPrompt] = useState<string | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const lastSpokenRef = useRef<string>("");
  const lastProactiveKeyRef = useRef<string>("");
  const prevStepStateRef = useRef<{ pageId: string; stepId: string | null; completedCount: number } | null>(null);

  const voiceAdapter = useMemo(
    () => getCroftyVoiceAdapter(prefs.voiceProvider),
    [prefs.voiceProvider]
  );
  const voiceSupported = voiceAdapter.isSupported();

  // Connect authenticated realistic Scottish neural voice synthesizer (`trpc.ai.croftySpeak`)
  const croftySpeakMutation = trpc.ai.croftySpeak.useMutation();
  const speakMutateRef = useRef(croftySpeakMutation.mutateAsync);
  speakMutateRef.current = croftySpeakMutation.mutateAsync;

  const voiceMetricsMutation = trpc.croftyVoiceMetrics.recordEvents.useMutation();
  const metricsMutateRef = useRef(voiceMetricsMutation.mutateAsync);
  metricsMutateRef.current = voiceMetricsMutation.mutateAsync;

  const isPortalSessionRoute =
    location.startsWith("/portal") ||
    location.startsWith("/client-portal") ||
    location.startsWith("/project-workspace");

  useEffect(() => {
    if (!user && !isPortalSessionRoute) {
      setCroftyRemoteSynthesizer(null);
      setCroftyTelemetrySender(null);
      return;
    }
    if (user) {
      setCroftyRemoteSynthesizer((req) => speakMutateRef.current(req));
    } else {
      setCroftyRemoteSynthesizer(null);
    }
    setCroftyTelemetrySender((events) => metricsMutateRef.current({ events }));
    return () => {
      setCroftyRemoteSynthesizer(null);
      setCroftyTelemetrySender(null);
    };
  }, [user, isPortalSessionRoute]);

  // Record idempotent `listen_visible` strictly when a Listen/Voice control is actually visible
  useEffect(() => {
    if ((!user && !isPortalSessionRoute) || !voiceSupported) return;
    if (!bubble && !prefs.dockExpanded && !prefs.chatOpen) return;
    recordCroftyListenVisible({
      pageId: directive.pageId,
      taskId: activeStep?.id ?? null,
      instructionKey: activeStep?.id ?? `${directive.workflowId}:${directive.pageId}`,
      instructionLabel: activeStep?.title ?? directive.pageName,
    });
  }, [
    user,
    isPortalSessionRoute,
    voiceSupported,
    bubble,
    prefs.dockExpanded,
    prefs.chatOpen,
    directive.pageId,
    directive.pageName,
    directive.workflowId,
    activeStep?.id,
    activeStep?.title,
  ]);

  const speakIfAllowed = useCallback(
    (text: string, force = false, meta?: CroftySpeakMetadata) => {
      lastSpokenRef.current = text;
      if (!force && (!prefs.voiceEnabled || prefs.voiceMuted)) return;
      if (!voiceAdapter.isSupported()) return;
      setIsSpeaking(true);
      voiceAdapter.speak(text, () => setIsSpeaking(false), {
        pageId: meta?.pageId || directive.pageId,
        instructionKey:
          meta?.instructionKey ??
          activeStep?.id ??
          `${directive.workflowId}:${directive.pageId}`,
        instructionLabel: meta?.instructionLabel ?? activeStep?.title ?? directive.pageName,
        taskId: meta?.taskId ?? activeStep?.id ?? null,
        triggerKind: meta?.triggerKind ?? (force ? "user_initiated" : "automatic"),
        isReplay: Boolean(meta?.isReplay),
      });
    },
    [
      prefs.voiceEnabled,
      prefs.voiceMuted,
      voiceAdapter,
      directive.pageId,
      directive.pageName,
      directive.workflowId,
      activeStep?.id,
      activeStep?.title,
    ]
  );

  const showBubble = useCallback(
    (next: Omit<CroftySpeechBubbleState, "createdAt">, speak = true) => {
      setBubble({ ...next, createdAt: Date.now() });
      if (speak) {
        const isAuto = next.intent === "proactive" || next.intent === "notification";
        speakIfAllowed(next.message, false, {
          pageId: directive.pageId,
          instructionKey: activeStep?.id ?? next.id,
          instructionLabel: activeStep?.title ?? next.heading,
          taskId: activeStep?.id ?? null,
          triggerKind: isAuto ? "automatic" : "user_initiated",
        });
      }
    },
    [speakIfAllowed, directive.pageId, activeStep?.id, activeStep?.title]
  );

  const setDockExpanded = useCallback(
    (expanded: boolean) => {
      updatePrefs((p) => ({ ...p, dockExpanded: expanded }));
    },
    [updatePrefs]
  );

  const setChatOpen = useCallback(
    (open: boolean, seedPrompt?: string | null) => {
      updatePrefs((p) => ({ ...p, chatOpen: open }));
      if (open && seedPrompt) {
        setChatSeedPrompt(seedPrompt);
      } else if (!open) {
        setChatSeedPrompt(null);
      }
    },
    [updatePrefs]
  );

  const clearChatSeedPrompt = useCallback(() => setChatSeedPrompt(null), []);

  const dismissBubble = useCallback(() => {
    voiceAdapter.stop();
    setIsSpeaking(false);
    setBubble(null);
  }, [voiceAdapter]);

  const repeatSpeech = useCallback(() => {
    const text = bubble?.message || lastSpokenRef.current;
    if (!text) return;
    if (prefs.voiceMuted) {
      updatePrefs((p) => ({ ...p, voiceMuted: false, voiceEnabled: true }));
    }
    speakIfAllowed(text, true, {
      pageId: directive.pageId,
      instructionKey: activeStep?.id ?? bubble?.id ?? `${directive.workflowId}:${directive.pageId}`,
      instructionLabel: activeStep?.title ?? bubble?.heading ?? directive.pageName,
      taskId: activeStep?.id ?? null,
      triggerKind: "user_initiated",
      isReplay: true,
    });
  }, [
    bubble?.message,
    bubble?.id,
    bubble?.heading,
    prefs.voiceMuted,
    speakIfAllowed,
    updatePrefs,
    directive.pageId,
    directive.pageName,
    directive.workflowId,
    activeStep?.id,
    activeStep?.title,
  ]);

  const speakText = useCallback(
    (text: string, meta?: CroftySpeakMetadata) => {
      if (!text.trim()) return;
      if (prefs.voiceMuted) {
        updatePrefs((p) => ({ ...p, voiceMuted: false, voiceEnabled: true }));
      }
      speakIfAllowed(text, true, {
        triggerKind: "user_initiated",
        ...meta,
      });
    },
    [prefs.voiceMuted, speakIfAllowed, updatePrefs]
  );

  const setVoiceProvider = useCallback(
    (provider: CroftyVoiceProviderId) => {
      voiceAdapter.stop();
      setIsSpeaking(false);
      setPrefs((prev) => {
        const next: CroftyPreferences = {
          ...prev,
          voiceProvider: provider,
          voiceEnabled: true,
          voiceMuted: false,
        };
        if (typeof window !== "undefined") {
          try {
            window.localStorage.setItem(
              PREFS_STORAGE_KEY,
              JSON.stringify({ ...next, voiceProviderExplicit: true })
            );
          } catch {
            // ignore
          }
        }
        return next;
      });
    },
    [voiceAdapter]
  );

  const toggleVoiceEnabled = useCallback(() => {
    const currentlyOn = prefs.voiceEnabled && !prefs.voiceMuted;
    const nextEnabled = !currentlyOn;
    updatePrefs((p) => ({
      ...p,
      voiceEnabled: nextEnabled,
      voiceMuted: !nextEnabled,
    }));
    if (!nextEnabled) {
      voiceAdapter.stop();
      setIsSpeaking(false);
    } else {
      const sample =
        bubble?.message ||
        lastSpokenRef.current ||
        "Crofty here! Ready when you are.";
      speakIfAllowed(sample, true, {
        pageId: directive.pageId,
        instructionKey: bubble?.id || activeStep?.id || "crofty_voice_greeting",
        instructionLabel: bubble?.heading || activeStep?.title || "Crofty voice greeting",
        taskId: activeStep?.id ?? null,
        triggerKind: "user_initiated",
      });
    }
  }, [
    prefs.voiceEnabled,
    prefs.voiceMuted,
    bubble?.message,
    bubble?.id,
    bubble?.heading,
    directive.pageId,
    activeStep?.id,
    activeStep?.title,
    updatePrefs,
    voiceAdapter,
    speakIfAllowed,
  ]);

  const toggleVoiceMuted = useCallback(() => {
    const currentlyOn = prefs.voiceEnabled && !prefs.voiceMuted;
    if (currentlyOn) {
      updatePrefs((p) => ({ ...p, voiceMuted: true }));
      voiceAdapter.stop();
      setIsSpeaking(false);
    } else {
      updatePrefs((p) => ({ ...p, voiceEnabled: true, voiceMuted: false }));
      const text = bubble?.message || lastSpokenRef.current;
      if (text) {
        speakIfAllowed(text, true, {
          pageId: directive.pageId,
          instructionKey: activeStep?.id ?? bubble?.id ?? `${directive.workflowId}:${directive.pageId}`,
          instructionLabel: activeStep?.title ?? bubble?.heading ?? directive.pageName,
          taskId: activeStep?.id ?? null,
          triggerKind: "user_initiated",
        });
      }
    }
  }, [
    prefs.voiceEnabled,
    prefs.voiceMuted,
    bubble?.message,
    bubble?.id,
    bubble?.heading,
    directive.pageId,
    directive.pageName,
    directive.workflowId,
    activeStep?.id,
    activeStep?.title,
    updatePrefs,
    voiceAdapter,
    speakIfAllowed,
  ]);

  // ── Quick Action 1: WHAT'S NEXT? ──
  const triggerWhatsNext = useCallback(() => {
    showBubble(
      resolveWhatsNextBubble({
        directive,
        activeStep,
        activeStepIndex,
        totalStepCount,
        onNavigate: setLocation,
        onOpenChat: (prompt) => setChatOpen(true, prompt),
      })
    );
  }, [directive, activeStep, activeStepIndex, totalStepCount, showBubble, setLocation, setChatOpen]);

  // ── Quick Action 2: GUIDE ME (Toggle step-by-step live guidance) ──
  const toggleGuideMe = useCallback(() => {
    updatePrefs((p) => {
      const nextGuidance = !p.guidanceActive;
      if (!nextGuidance) {
        voiceAdapter.stop();
        setIsSpeaking(false);
        setBubble(null);
      } else {
        const draft = resolveGuideMeBubble({
          directive,
          activeStep,
          activeStepIndex,
          totalStepCount,
          onNavigate: setLocation,
          onOpenChat: (prompt) => setChatOpen(true, prompt),
        });
        setBubble({ ...draft, createdAt: Date.now() });
      }
      return { ...p, guidanceActive: nextGuidance };
    });
  }, [activeStep, activeStepIndex, totalStepCount, directive, setLocation, setChatOpen, updatePrefs, voiceAdapter]);

  // ── Quick Action 3: I'M STUCK (Diagnose actual obstacle + actionable options) ──
  const triggerImStuck = useCallback(() => {
    showBubble(
      resolveImStuckBubble({
        directive,
        activeStep,
        activeStepIndex,
        totalStepCount,
        onNavigate: setLocation,
        onOpenChat: (prompt) => setChatOpen(true, prompt),
      })
    );
  }, [directive, activeStep, activeStepIndex, totalStepCount, showBubble, setChatOpen, setLocation]);

  // ── Real-Time Step-Completion Advancement & Operating Mode Proactivity ──
  useEffect(() => {
    const mode = directive.operatingMode ?? "assisted";
    const prev = prevStepStateRef.current;
    const currentStepId = activeStep?.id ?? null;

    // 1. Detect genuine real-state step completion and record task_completed + auto-advance
    const stepJustCompleted =
      prev &&
      prev.pageId === directive.pageId &&
      completedStepCount > prev.completedCount;

    if (stepJustCompleted && prev?.stepId) {
      const completedStepObj = directive.steps.find((s) => s.id === prev.stepId);
      recordCroftyTaskCompleted({
        pageId: directive.pageId,
        taskId: prev.stepId,
        instructionKey: prev.stepId,
        instructionLabel: completedStepObj?.title ?? prev.stepId,
      });
    }

    prevStepStateRef.current = {
      pageId: directive.pageId,
      stepId: currentStepId,
      completedCount: completedStepCount,
    };

    const isGuiding = prefs.guidanceActive || (registeredDirective !== null && mode === "guided");

    if (stepJustCompleted && isGuiding) {
      if (activeStep) {
        showBubble({
          id: `auto-advance-${directive.pageId}-${activeStep.id}`,
          heading: `Nice! Next: Step ${activeStepIndex + 1} of ${totalStepCount}`,
          message: activeStep.instruction,
          intent: "guide_me",
          severity: activeStep.severity ?? "normal",
          stepIndex: activeStepIndex + 1,
          totalSteps: totalStepCount,
          targetControlId: activeStep.targetControlId,
          actionLabel: activeStep.actionLabel || activeStep.nextDestination?.label,
          onAction:
            activeStep.onAction ||
            (activeStep.nextDestination
              ? () => setLocation(activeStep.nextDestination!.path)
              : undefined),
        });
      } else {
        const dest = directive.nextWorkflowDestination;
        showBubble({
          id: `auto-done-${directive.pageId}`,
          heading: "Station Complete!",
          message: dest
            ? `Great work—${directive.pageName} is complete. Continue to ${dest.label}.`
            : `Great work—all actions on ${directive.pageName} are complete.`,
          intent: "guide_me",
          severity: "success",
          actionLabel: dest?.label,
          onAction: dest ? () => setLocation(dest.path) : undefined,
        });
      }
      return;
    }

    // 2. Mode-aware proactive prompts upon entering a registered workflow station or state change
    if (!registeredDirective) return;

    if (mode === "guided" || prefs.guidanceActive) {
      const key = `guided:${directive.pageId}:${currentStepId ?? "done"}`;
      if (lastProactiveKeyRef.current !== key) {
        lastProactiveKeyRef.current = key;
        if (activeStep) {
          showBubble({
            id: key,
            heading: "Crofty Here!",
            message: activeStep.instruction,
            intent: "proactive",
            severity: activeStep.severity ?? "normal",
            stepIndex: activeStepIndex + 1,
            totalSteps: totalStepCount,
            targetControlId: activeStep.targetControlId,
            actionLabel: activeStep.actionLabel || activeStep.nextDestination?.label,
            onAction:
              activeStep.onAction ||
              (activeStep.nextDestination
                ? () => setLocation(activeStep.nextDestination!.path)
                : undefined),
          });
        }
      }
      return;
    }

    if (mode === "assisted") {
      const importantEx = (directive.exceptions || []).find(
        (e) => e.severity === "blocker" || e.severity === "attention"
      );
      if (importantEx) {
        const key = `assisted:${directive.pageId}:${importantEx.id}`;
        if (lastProactiveKeyRef.current !== key) {
          lastProactiveKeyRef.current = key;
          showBubble({
            id: key,
            heading: "Human Judgment Needed",
            message: `${importantEx.title}. ${importantEx.detail}`,
            intent: "proactive",
            severity: importantEx.severity === "blocker" ? "blocker" : "attention",
            targetControlId: importantEx.targetControlId,
            actionLabel: importantEx.actionLabel,
            onAction: importantEx.onAction,
          });
        }
      }
      return;
    }

    if (mode === "fully_automated") {
      // Unobtrusive while running; speak up ONLY on genuine exceptions or completed preparation!
      const bgProcesses = directive.activeBackgroundProcesses || [];
      const running = bgProcesses.some((p) => p.status === "running" || p.status === "queued");
      if (running) return;

      const doneBg = bgProcesses.find(
        (p) =>
          p.status === "completed" ||
          p.status === "completed_with_exceptions" ||
          p.status === "failed"
      );
      const blocker = (directive.exceptions || []).find((e) => e.severity === "blocker");
      if (blocker) {
        const key = `auto-blocker:${directive.pageId}:${blocker.id}`;
        if (lastProactiveKeyRef.current !== key) {
          lastProactiveKeyRef.current = key;
          showBubble({
            id: key,
            heading: "Automated Review Exception",
            message: `${blocker.title}. ${blocker.detail}`,
            intent: "notification",
            severity: "blocker",
            targetControlId: blocker.targetControlId,
            actionLabel: blocker.actionLabel,
            onAction: blocker.onAction,
          });
        }
      } else if (doneBg) {
        const key = `auto-done:${directive.pageId}:${doneBg.id}:${doneBg.status}`;
        if (lastProactiveKeyRef.current !== key) {
          lastProactiveKeyRef.current = key;
          const isWarn = doneBg.status === "completed_with_exceptions" || doneBg.status === "failed";
          showBubble({
            id: key,
            heading: isWarn ? "Preparation Needs Attention" : "Automated Preparation Ready",
            message: isWarn
              ? `${doneBg.label} finished with open exceptions for advocate verification.`
              : `${doneBg.label} is complete and awaiting your human verification.`,
            intent: "notification",
            severity: isWarn ? "attention" : "success",
            actionLabel: directive.nextWorkflowDestination?.label,
            onAction: directive.nextWorkflowDestination
              ? () => setLocation(directive.nextWorkflowDestination!.path)
              : undefined,
          });
        }
      }
    }
  }, [
    directive,
    registeredDirective,
    activeStep,
    activeStepIndex,
    completedStepCount,
    totalStepCount,
    prefs.guidanceActive,
    showBubble,
    setLocation,
  ]);

  // Clear stale proactive bubbles from a previous page without wiping a newly registered station bubble
  useEffect(() => {
    setBubble((curr) =>
      curr && curr.intent === "proactive" && !curr.id.includes(activePage.id) ? null : curr
    );
  }, [location, activePage.id]);

  // ── Restrained Blue Control Spotlight (`data-crofty-target`) & Live Bounding Rect ──
  const highlightedTargetId = bubble?.targetControlId ?? null;
  const [highlightedTargetRect, setHighlightedTargetRect] = useState<CroftyTargetRect | null>(null);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const clearAllSpotlights = () => {
      document.querySelectorAll(".wp-crofty-spotlight").forEach((el) => {
        el.classList.remove("wp-crofty-spotlight");
      });
    };
    clearAllSpotlights();

    if (!highlightedTargetId) {
      setHighlightedTargetRect(null);
      return;
    }

    const safeId = highlightedTargetId.replace(/"/g, '\\"');
    let activeEl: HTMLElement | null = null;
    let rafId = 0;

    const syncRect = () => {
      if (!activeEl) return;
      const r = activeEl.getBoundingClientRect();
      setHighlightedTargetRect({
        top: r.top,
        left: r.left,
        right: r.right,
        bottom: r.bottom,
        width: r.width,
        height: r.height,
      });
    };

    const attach = () => {
      activeEl = document.querySelector(`[data-crofty-target="${safeId}"]`) as HTMLElement | null;
      if (!activeEl) {
        setHighlightedTargetRect(null);
        return false;
      }
      activeEl.classList.add("wp-crofty-spotlight");
      syncRect();
      return true;
    };

    if (!attach()) {
      rafId = window.requestAnimationFrame(() => {
        attach();
      });
    }

    window.addEventListener("resize", syncRect);
    window.addEventListener("scroll", syncRect, true);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      if (activeEl) activeEl.classList.remove("wp-crofty-spotlight");
      window.removeEventListener("resize", syncRect);
      window.removeEventListener("scroll", syncRect, true);
    };
  }, [highlightedTargetId, location, activePage.id, directive.stationNumber]);

  // Build strictly sanitized AI chat context (never includes raw IEP/medical text!)
  const buildSanitizedAiContext = useCallback(
    (intent?: "whats_next" | "guide_me" | "im_stuck" | "ask"): CroftySanitizedAiContext => {
      const firstNameOnly = directive.student?.displayName
        ? directive.student.displayName.trim().split(/\s+/)[0]
        : undefined;
      return {
        pageId: directive.pageId,
        pageName: directive.pageName,
        workflowId: directive.workflowId,
        stationNumber: directive.stationNumber,
        operatingMode: directive.operatingMode,
        purpose: directive.purpose,
        assignment: directive.assignment,
        completedStepCount,
        totalStepCount,
        nextStepTitle: activeStep?.title,
        outstandingRequirements: (directive.steps || [])
          .filter((s) => !s.completed)
          .slice(0, 6)
          .map((s) => s.title),
        missingInformation: (directive.missingInformation || []).slice(0, 6),
        openExceptions: (directive.exceptions || []).slice(0, 6).map((e) => e.title),
        activeProcesses: (directive.activeBackgroundProcesses || [])
          .slice(0, 4)
          .map((p) => `${p.label} (${p.status}${p.progressPercent != null ? ` ${p.progressPercent}%` : ""})`),
        studentLabel: firstNameOnly,
        caseId: directive.student?.caseId ?? undefined,
        employeeRole: user?.role ?? undefined,
        intent,
      };
    },
    [directive, completedStepCount, totalStepCount, activeStep, user?.role]
  );

  const value: CroftyContextValue = {
    activePage,
    directive,
    hasRegisteredPageDirective: Boolean(registeredDirective),
    activeStep,
    activeStepIndex,
    completedStepCount,
    totalStepCount,
    prefs,
    bubble,
    highlightedTargetId,
    highlightedTargetRect,
    isSpeaking,
    voiceSupported,
    chatSeedPrompt,
    registerPageDirective,
    setDockExpanded,
    setChatOpen,
    clearChatSeedPrompt,
    triggerWhatsNext,
    toggleGuideMe,
    triggerImStuck,
    dismissBubble,
    repeatSpeech,
    speakText,
    toggleVoiceEnabled,
    toggleVoiceMuted,
    setVoiceProvider,
    buildSanitizedAiContext,
  };

  return <CroftyContext.Provider value={value}>{children}</CroftyContext.Provider>;
}

export function useCrofty(): CroftyContextValue {
  const ctx = useContext(CroftyContext);
  if (!ctx) {
    throw new Error("useCrofty must be used within a CroftyProvider");
  }
  return ctx;
}

/**
 * Reusable hook allowing any CRM page to register live Crofty directives,
 * required steps, completion flags, control targets, and genuine exceptions.
 */
export function useRegisterCroftyDirective(directive: CroftyPageDirective | null): void {
  const ctx = useContext(CroftyContext);
  const register = ctx?.registerPageDirective;

  useEffect(() => {
    if (!register) return;
    register(directive);
  }, [register, directive]);

  useEffect(() => {
    return () => {
      register?.(null);
    };
  }, [register]);
}
