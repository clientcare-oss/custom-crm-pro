/**
 * Crofty Voice Usage — Deterministic 11-Metric Analytics Aggregator
 *
 * Pure computation layer operating on persisted `crofty_voice_events`,
 * `crofty_voice_generations`, and `crofty_voice_customer_config` rows.
 *
 * Key guarantees:
 *  - Weighted percentages computed strictly from underlying numerators & denominators
 *    (never averaging daily percentages).
 *  - Zero denominator returns `ratePct: null` (UI renders "No eligible visits").
 *  - A Listen tap alone is NEVER counted as a playback (only `playback_start`).
 *  - Pause/resume stays 1 play (deduplicated by `playbackAttemptId`).
 *  - Saved replays add 0 generations; generation counts strictly respect the date filter.
 *  - Repeat listeners inspect full historical visits predating the active filter.
 *  - Monthly voice cost always reflects the customer's billing cycle with explicit dates.
 */

import {
  buildTimeBuckets,
  resolveCroftyDateRange,
  resolveCurrentBillingCycle,
  type BillingCycleWindow,
  type CroftyDatePreset,
  type CroftyGroupBy,
  type ResolvedDateRange,
} from "./croftyVoiceDateRanges";
import type {
  CroftyVoiceAudience,
  CroftyVoiceCustomerConfigRecord,
  CroftyVoiceEventRecord,
  CroftyVoiceGenerationRecord,
} from "./croftyVoiceMetricsStore";

export interface RateStat {
  numerator: number;
  denominator: number;
  ratePct: number | null; // null => "No eligible visits"
}

export interface LatencyBucketStat {
  count: number;
  medianMs: number | null;
  p90Ms: number | null;
}

export interface StoppingPointBin {
  label: string;
  count: number;
  sharePct: number | null;
}

export interface ListeningDepthBucket {
  count: number;
  avgHeardPct: number | null;
  medianHeardPct: number | null;
  completedCount: number;
  completedRatePct: number | null;
  stoppingPoints: StoppingPointBin[];
}

export interface PageListenStat {
  pageId: string;
  tappedVisits: number;
  visibleVisits: number;
  ratePct: number | null;
  playbacks: number;
  parentTappedVisits: number;
  parentVisibleVisits: number;
  advocateTappedVisits: number;
  advocateVisibleVisits: number;
}

export interface ReplayedInstructionStat {
  instructionKey: string;
  instructionLabel: string;
  pageId: string;
  visitsWithReplay: number;
  totalTaskVisits: number;
  replayRatePct: number | null;
  totalReplayStarts: number;
}

export interface CustomerVoiceCostRow {
  customerId: string;
  customerName: string;
  billingCycleDisplay: string;
  billingCycleIncomplete: boolean;
  generationsInCycle: number;
  creditsUsed: number;
  creditsSource: "provider_reported" | "estimated" | "mixed" | "none";
  monthlyIncludedCredits: number;
  remainingAllowanceCredits: number;
  monthlyIncludedUsd: number;
  estimatedCostUsd: number;
  includedUsageUsd: number;
  extraChargesUsd: number;
  allowanceKnown: boolean;
  providerBillingApiVerified: boolean;
}

export interface AudienceComparisonColumn {
  audience: CroftyVoiceAudience;
  listenRate: RateStat;
  userInitiatedPlaybacks: number;
  automaticGreetingPlaybacks: number;
  newGenerations: number;
  repeatListeners: RateStat;
  taskCompletionWithListen: RateStat;
  taskCompletionVisibleNotPlayed: RateStat;
  medianLatencyMs: number | null;
  avgHeardPct: number | null;
  failedBeforeStart: number;
  abandonedWhileWaiting: number;
}

export interface CroftyTrendPoint {
  key: string;
  label: string;
  startDate: string;
  endDate: string;
  isIncomplete: boolean;
  listenRatePct: number | null;
  listenNumerator: number;
  listenDenominator: number;
  totalPlaybacks: number;
  automaticPlaybacks: number;
  newGenerations: number;
  repeatListenerRatePct: number | null;
  repeatNumerator: number;
  repeatDenominator: number;
  taskCompletionWithListenPct: number | null;
  taskWithListenNumerator: number;
  taskWithListenDenominator: number;
  medianLatencyMs: number | null;
  failedAndAbandonedCount: number;
}

export interface CroftyVoiceDashboardPayload {
  hasAnyRecordedActivity: boolean;
  localOnlyModeActive: boolean;
  exportPermitted: boolean;
  unverifiedNotices: string[];
  range: ResolvedDateRange;
  billingCycle: BillingCycleWindow;
  filters: {
    audience: "all" | CroftyVoiceAudience;
    customerId: string; // "all" or specific customerId
    pageId: string; // "all" or specific PG-XXX
    compareWithPrevious: boolean;
  };
  availableCustomers: Array<{ customerId: string; customerName: string }>;
  availablePages: string[];
  canViewAllCustomers: boolean;

  // 4 Headline KPIs
  headlines: {
    listenRate: RateStat & { previousRatePct: number | null; deltaPts: number | null };
    repeatListeners: RateStat & { previousRatePct: number | null; deltaPts: number | null };
    taskCompletionAfterListening: RateStat & {
      previousRatePct: number | null;
      deltaPts: number | null;
    };
    monthlyVoiceCost: {
      billingCycleDisplay: string;
      billingCycleIncomplete: boolean;
      totalCreditsUsed: number;
      remainingAllowanceCredits: number | null;
      estimatedCostUsd: number;
      includedUsageUsd: number;
      extraChargesUsd: number;
      creditsSource: "provider_reported" | "estimated" | "mixed" | "none";
      previousCycleCostUsd: number | null;
      deltaUsd: number | null;
    };
  };

  // All 11 Metrics Detail
  metrics: {
    // 1. Listen-button usage
    listenButtonUsage: RateStat;
    // 2. Total playbacks (automatic separated)
    totalPlaybacks: {
      userInitiated: number;
      automaticGreetings: number;
      savedClips: number;
      newlyGenerated: number;
      intentionalReplays: number;
    };
    // 3. New voice generations (activity period)
    newGenerations: {
      count: number;
      byProvider: Array<{ provider: string; count: number; estimatedCostUsd: number }>;
    };
    // 4. Repeat listeners
    repeatListeners: RateStat;
    // 5. Listen rate by page
    listenRateByPage: PageListenStat[];
    // 6. Time until Crofty speaks
    timeToSpeak: {
      overall: LatencyBucketStat;
      saved: LatencyBucketStat;
      newlyGenerated: LatencyBucketStat;
    };
    // 7. Failed or abandoned plays
    failedOrAbandoned: {
      totalTapAttempts: number;
      startedCount: number;
      failedBeforeStart: number;
      failedRatePct: number | null;
      abandonedWhileWaiting: number;
      abandonedRatePct: number | null;
      unknownOutcome: number;
      unknownRatePct: number | null;
      failureCodes: Array<{ code: string; count: number }>;
    };
    // 8. Voice cost per customer (billing cycle)
    voiceCostByCustomer: CustomerVoiceCostRow[];
    // 9. How much people listen to
    listeningDepth: {
      shortPrompts: ListeningDepthBucket;
      longerExplanations: ListeningDepthBucket;
    };
    // 10. Task completion after listening
    taskCompletion: {
      withListening: RateStat;
      visibleNotPlayed: RateStat;
      liftPts: number | null;
    };
    // 11. Most replayed instructions
    mostReplayedInstructions: ReplayedInstructionStat[];
  };

  // Parents vs. Advocates side-by-side
  audienceComparison: {
    parent: AudienceComparisonColumn;
    advocate: AudienceComparisonColumn;
  };

  // Selectable Trend Time-Series
  trend: CroftyTrendPoint[];
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function round4(val: number): number {
  return Math.round(val * 10000) / 10000;
}

function makeRate(numerator: number, denominator: number): RateStat {
  if (denominator <= 0) return { numerator: 0, denominator: 0, ratePct: null };
  return {
    numerator,
    denominator,
    ratePct: round1((numerator / denominator) * 100),
  };
}

function percentile(sortedAsc: number[], p: number): number | null {
  if (sortedAsc.length === 0) return null;
  if (sortedAsc.length === 1) return Math.round(sortedAsc[0]!);
  const rank = (p / 100) * (sortedAsc.length - 1);
  const low = Math.floor(rank);
  const high = Math.ceil(rank);
  const frac = rank - low;
  const val = sortedAsc[low]! + (sortedAsc[high]! - sortedAsc[low]!) * frac;
  return Math.round(val);
}

function computeLatencyBucket(values: number[]): LatencyBucketStat {
  if (values.length === 0) return { count: 0, medianMs: null, p90Ms: null };
  const sorted = [...values].sort((a, b) => a - b);
  return {
    count: sorted.length,
    medianMs: percentile(sorted, 50),
    p90Ms: percentile(sorted, 90),
  };
}

function computeDepthBucket(
  rows: Array<{ heardMs: number; durationMs: number; heardPct: number; stopPct: number; outcome: string | null }>
): ListeningDepthBucket {
  const binLabels = [
    "0–25%",
    "25–50%",
    "50–75%",
    "75–90%",
    "90–100% (Completed)",
  ];
  const binCounts = [0, 0, 0, 0, 0];

  if (rows.length === 0) {
    return {
      count: 0,
      avgHeardPct: null,
      medianHeardPct: null,
      completedCount: 0,
      completedRatePct: null,
      stoppingPoints: binLabels.map((label) => ({ label, count: 0, sharePct: null })),
    };
  }

  let sumHeardMs = 0;
  let sumDurMs = 0;
  let completedCount = 0;
  const pctList: number[] = [];

  for (const r of rows) {
    const clampedHeardPct = Math.max(0, Math.min(100, r.heardPct));
    const clampedStop = Math.max(0, Math.min(100, r.stopPct));
    sumHeardMs += Math.max(0, Math.min(r.durationMs, r.heardMs));
    sumDurMs += Math.max(1, r.durationMs);
    pctList.push(clampedHeardPct);

    const isDone = r.outcome === "completed" || clampedHeardPct >= 90;
    if (isDone) completedCount += 1;

    if (isDone || clampedStop >= 90) binCounts[4] += 1;
    else if (clampedStop >= 75) binCounts[3] += 1;
    else if (clampedStop >= 50) binCounts[2] += 1;
    else if (clampedStop >= 25) binCounts[1] += 1;
    else binCounts[0] += 1;
  }

  const sortedPcts = [...pctList].sort((a, b) => a - b);
  const weightedAvg = sumDurMs > 0 ? round1((sumHeardMs / sumDurMs) * 100) : null;
  const med = percentile(sortedPcts, 50);

  return {
    count: rows.length,
    avgHeardPct: weightedAvg,
    medianHeardPct: med != null ? round1(med) : null,
    completedCount,
    completedRatePct: round1((completedCount / rows.length) * 100),
    stoppingPoints: binLabels.map((label, idx) => ({
      label,
      count: binCounts[idx]!,
      sharePct: round1((binCounts[idx]! / rows.length) * 100),
    })),
  };
}

/**
 * Core slice calculator used for overall period, previous period, each audience column,
 * and each time-series bucket—guaranteeing 100% mathematical consistency everywhere.
 */
function computeWindowSlice(
  periodEvents: CroftyVoiceEventRecord[],
  allHistoricalEventsUpToEnd: CroftyVoiceEventRecord[],
  periodGenerations: CroftyVoiceGenerationRecord[]
) {
  // 1. Listen-button usage (eligible visits = visits with listen_visible OR intentional listen_tap)
  const visibleVisits = new Set<string>();
  const tappedVisits = new Set<string>();
  const pageVisibleVisits = new Map<string, Set<string>>();
  const pageTappedVisits = new Map<string, Set<string>>();
  const pageParentVisible = new Map<string, Set<string>>();
  const pageParentTapped = new Map<string, Set<string>>();
  const pageAdvVisible = new Map<string, Set<string>>();
  const pageAdvTapped = new Map<string, Set<string>>();
  const pagePlaybacks = new Map<string, Set<string>>();

  const addSet = (m: Map<string, Set<string>>, k: string, v: string) => {
    let s = m.get(k);
    if (!s) {
      s = new Set<string>();
      m.set(k, s);
    }
    s.add(v);
  };

  // 2. Playback starts (deduplicated by playbackAttemptId so pause/resume stays 1 play!)
  const seenPlayAttempts = new Map<string, CroftyVoiceEventRecord>();
  // Track all intentional tap attempts for Metric 7 (failed vs abandoned vs unknown)
  const tapAttempts = new Map<
    string,
    {
      started: boolean;
      failed: boolean;
      failureCode: string | null;
      abandoned: boolean;
      unknown: boolean;
    }
  >();

  // 9. Latest listening progress/end per playback attempt
  const attemptListening = new Map<
    string,
    {
      durationMs: number;
      heardMs: number;
      heardPct: number;
      stopPct: number;
      bucket: "short_prompt" | "longer_explanation";
      outcome: string | null;
    }
  >();

  // 10. Task completion after listening: track per (visitId, taskId)
  const taskVisitState = new Map<
    string,
    {
      visible: boolean;
      firstPlayAt: string | null;
      completedAt: string | null;
    }
  >();

  // 11. Most replayed instructions: track per (instructionKey, visitId, taskId)
  const instrVisits = new Map<
    string,
    {
      instructionKey: string;
      instructionLabel: string;
      pageId: string;
      visitId: string;
      taskId: string | null;
      playTimestamps: string[];
      explicitReplayTimestamps: string[];
    }
  >();

  // First pass: register events
  for (const ev of periodEvents) {
    const visitKey = `${ev.customerId}::${ev.visitId}`;
    const attemptKey = ev.playbackAttemptId
      ? `${ev.customerId}::${ev.playbackAttemptId}`
      : `${ev.customerId}::ev::${ev.eventId}`;

    if (ev.eventType === "listen_visible") {
      visibleVisits.add(visitKey);
      addSet(pageVisibleVisits, ev.pageId, visitKey);
      if (ev.audience === "parent") addSet(pageParentVisible, ev.pageId, visitKey);
      else addSet(pageAdvVisible, ev.pageId, visitKey);

      if (ev.taskId) {
        const tk = `${visitKey}::${ev.taskId}`;
        const cur = taskVisitState.get(tk) ?? {
          visible: false,
          firstPlayAt: null,
          completedAt: null,
        };
        cur.visible = true;
        taskVisitState.set(tk, cur);
      }
    } else if (ev.eventType === "listen_tap" && ev.triggerKind === "user_initiated") {
      visibleVisits.add(visitKey);
      tappedVisits.add(visitKey);
      addSet(pageVisibleVisits, ev.pageId, visitKey);
      addSet(pageTappedVisits, ev.pageId, visitKey);
      if (ev.audience === "parent") {
        addSet(pageParentVisible, ev.pageId, visitKey);
        addSet(pageParentTapped, ev.pageId, visitKey);
      } else {
        addSet(pageAdvVisible, ev.pageId, visitKey);
        addSet(pageAdvTapped, ev.pageId, visitKey);
      }

      if (!tapAttempts.has(attemptKey)) {
        tapAttempts.set(attemptKey, {
          started: false,
          failed: false,
          failureCode: null,
          abandoned: false,
          unknown: false,
        });
      }
    } else if (ev.eventType === "playback_start") {
      if (!seenPlayAttempts.has(attemptKey)) {
        seenPlayAttempts.set(attemptKey, ev);
      }
      addSet(pagePlaybacks, ev.pageId, attemptKey);
      const tap = tapAttempts.get(attemptKey);
      if (tap) tap.started = true;

      if (ev.taskId) {
        const tk = `${visitKey}::${ev.taskId}`;
        const cur = taskVisitState.get(tk) ?? {
          visible: true,
          firstPlayAt: null,
          completedAt: null,
        };
        if (!cur.firstPlayAt || ev.occurredAt < cur.firstPlayAt) {
          cur.firstPlayAt = ev.occurredAt;
        }
        taskVisitState.set(tk, cur);
      }

      if (ev.triggerKind === "user_initiated" && ev.instructionKey) {
        const scopeTask = ev.taskId || ev.instructionKey;
        const ik = `${ev.instructionKey}::${visitKey}::${scopeTask}`;
        let entry = instrVisits.get(ik);
        if (!entry) {
          entry = {
            instructionKey: ev.instructionKey,
            instructionLabel: ev.instructionLabel || ev.instructionKey,
            pageId: ev.pageId,
            visitId: visitKey,
            taskId: ev.taskId ?? null,
            playTimestamps: [],
            explicitReplayTimestamps: [],
          };
          instrVisits.set(ik, entry);
        }
        entry.playTimestamps.push(ev.occurredAt);
        if (ev.isReplay) {
          entry.explicitReplayTimestamps.push(ev.occurredAt);
        }
      }
    } else if (ev.eventType === "playback_failed") {
      const tap = tapAttempts.get(attemptKey) ?? {
        started: false,
        failed: false,
        failureCode: null,
        abandoned: false,
        unknown: false,
      };
      tap.failed = true;
      tap.failureCode = ev.failureCode || "audio_error";
      tapAttempts.set(attemptKey, tap);
    } else if (ev.eventType === "playback_abandoned") {
      const tap = tapAttempts.get(attemptKey) ?? {
        started: false,
        failed: false,
        failureCode: null,
        abandoned: false,
        unknown: false,
      };
      tap.abandoned = true;
      tapAttempts.set(attemptKey, tap);
    } else if (ev.eventType === "playback_unknown") {
      const tap = tapAttempts.get(attemptKey) ?? {
        started: false,
        failed: false,
        failureCode: null,
        abandoned: false,
        unknown: false,
      };
      tap.unknown = true;
      tapAttempts.set(attemptKey, tap);
    } else if (
      (ev.eventType === "playback_end" || ev.eventType === "playback_progress") &&
      ev.audioDurationMs &&
      ev.audioDurationMs > 0
    ) {
      const dur = ev.audioDurationMs;
      const heardMs = Math.max(0, Math.min(dur, ev.heardMs ?? 0));
      const heardPct =
        ev.heardPct != null ? ev.heardPct : round1((heardMs / dur) * 100);
      const stopPct = ev.stopPointPct != null ? ev.stopPointPct : heardPct;
      const bucket: "short_prompt" | "longer_explanation" =
        ev.promptLengthBucket || (dur <= 15000 ? "short_prompt" : "longer_explanation");
      const prev = attemptListening.get(attemptKey);
      // Prefer playback_end or higher heardMs snapshot
      if (!prev || ev.eventType === "playback_end" || heardMs >= prev.heardMs) {
        attemptListening.set(attemptKey, {
          durationMs: dur,
          heardMs,
          heardPct,
          stopPct,
          bucket,
          outcome: ev.outcome ?? (ev.eventType === "playback_end" ? "stopped" : null),
        });
      }
    } else if (ev.eventType === "task_completed" && ev.taskId) {
      const tk = `${visitKey}::${ev.taskId}`;
      const cur = taskVisitState.get(tk) ?? {
        visible: false,
        firstPlayAt: null,
        completedAt: null,
      };
      if (!cur.completedAt || ev.occurredAt < cur.completedAt) {
        cur.completedAt = ev.occurredAt;
      }
      taskVisitState.set(tk, cur);
    }
  }

  // Metric 2 & 6 aggregation over deduplicated playback starts
  let userInitiatedPlaybacks = 0;
  let automaticGreetingPlaybacks = 0;
  let savedClipPlaybacks = 0;
  let newlyGeneratedPlaybacks = 0;
  let intentionalReplayPlaybacks = 0;
  const latenciesAll: number[] = [];
  const latenciesSaved: number[] = [];
  const latenciesNew: number[] = [];
  const periodListeners = new Map<string, Set<string>>(); // listenerKey -> visitKeys in period

  for (const ev of Array.from(seenPlayAttempts.values())) {
    if (ev.triggerKind === "automatic") {
      automaticGreetingPlaybacks += 1;
    } else {
      userInitiatedPlaybacks += 1;
      if (ev.isReplay) intentionalReplayPlaybacks += 1;
      if (ev.sourceKind === "saved") savedClipPlaybacks += 1;
      else if (ev.sourceKind === "newly_generated") newlyGeneratedPlaybacks += 1;

      if (ev.latencyMs != null && ev.latencyMs >= 0 && ev.latencyMs <= 120000) {
        latenciesAll.push(ev.latencyMs);
        if (ev.sourceKind === "saved") latenciesSaved.push(ev.latencyMs);
        else if (ev.sourceKind === "newly_generated") latenciesNew.push(ev.latencyMs);
      }

      const lKey = `${ev.customerId}::${ev.listenerHash}`;
      const vKey = `${ev.customerId}::${ev.visitId}`;
      addSet(periodListeners, lKey, vKey);
    }
  }

  // Metric 4: Repeat listeners (checks full history up to range end!)
  // Build earliest intentional playback timestamp per (listenerKey, visitKey) across ALL history
  const historyVisitsByListener = new Map<string, Map<string, string>>();
  for (const ev of allHistoricalEventsUpToEnd) {
    if (ev.eventType !== "playback_start" || ev.triggerKind !== "user_initiated") continue;
    const lKey = `${ev.customerId}::${ev.listenerHash}`;
    const vKey = `${ev.customerId}::${ev.visitId}`;
    let vMap = historyVisitsByListener.get(lKey);
    if (!vMap) {
      vMap = new Map<string, string>();
      historyVisitsByListener.set(lKey, vMap);
    }
    const existing = vMap.get(vKey);
    if (!existing || ev.occurredAt < existing) {
      vMap.set(vKey, ev.occurredAt);
    }
  }

  let repeatListenerCount = 0;
  for (const [lKey, periodVisitSet] of Array.from(periodListeners.entries())) {
    const allVisits = historyVisitsByListener.get(lKey);
    if (!allVisits || allVisits.size < 2) continue;
    // Did this listener have any distinct earlier visit before at least one of their period visits?
    let latestPeriodVisitFirstTs = "";
    let latestPeriodVisitKey = "";
    for (const pv of Array.from(periodVisitSet)) {
      const ts = allVisits.get(pv) || "";
      if (ts >= latestPeriodVisitFirstTs) {
        latestPeriodVisitFirstTs = ts;
        latestPeriodVisitKey = pv;
      }
    }
    const hasEarlierDistinctVisit = Array.from(allVisits.entries()).some(
      ([vk, ts]) => vk !== latestPeriodVisitKey && ts <= latestPeriodVisitFirstTs
    );
    if (hasEarlierDistinctVisit) {
      repeatListenerCount += 1;
    }
  }
  const repeatListeners = makeRate(repeatListenerCount, periodListeners.size);

  // Metric 5: Listen rate by page
  const allPageIds = Array.from(
    new Set([...Array.from(pageVisibleVisits.keys()), ...Array.from(pageTappedVisits.keys())])
  ).sort();
  const listenRateByPage: PageListenStat[] = allPageIds
    .map((pid) => {
      const vis = pageVisibleVisits.get(pid)?.size ?? 0;
      const tap = pageTappedVisits.get(pid)?.size ?? 0;
      return {
        pageId: pid,
        tappedVisits: tap,
        visibleVisits: vis,
        ratePct: vis > 0 ? round1((tap / vis) * 100) : null,
        playbacks: pagePlaybacks.get(pid)?.size ?? 0,
        parentTappedVisits: pageParentTapped.get(pid)?.size ?? 0,
        parentVisibleVisits: pageParentVisible.get(pid)?.size ?? 0,
        advocateTappedVisits: pageAdvTapped.get(pid)?.size ?? 0,
        advocateVisibleVisits: pageAdvVisible.get(pid)?.size ?? 0,
      };
    })
    .sort((a, b) => b.visibleVisits - a.visibleVisits || a.pageId.localeCompare(b.pageId));

  // Metric 7: Failed, abandoned, unknown
  let startedTapCount = 0;
  let failedBeforeStart = 0;
  let abandonedWhileWaiting = 0;
  let unknownOutcome = 0;
  const failureCodeCounts = new Map<string, number>();

  for (const st of Array.from(tapAttempts.values())) {
    if (st.started) {
      startedTapCount += 1;
    } else if (st.failed) {
      failedBeforeStart += 1;
      const code = st.failureCode || "unknown_error";
      failureCodeCounts.set(code, (failureCodeCounts.get(code) ?? 0) + 1);
    } else if (st.abandoned) {
      abandonedWhileWaiting += 1;
    } else {
      unknownOutcome += 1;
    }
  }
  const totalTapAttempts = tapAttempts.size;
  const failedOrAbandoned = {
    totalTapAttempts,
    startedCount: startedTapCount,
    failedBeforeStart,
    failedRatePct:
      totalTapAttempts > 0 ? round1((failedBeforeStart / totalTapAttempts) * 100) : null,
    abandonedWhileWaiting,
    abandonedRatePct:
      totalTapAttempts > 0 ? round1((abandonedWhileWaiting / totalTapAttempts) * 100) : null,
    unknownOutcome,
    unknownRatePct:
      totalTapAttempts > 0 ? round1((unknownOutcome / totalTapAttempts) * 100) : null,
    failureCodes: Array.from(failureCodeCounts.entries())
      .map(([code, count]) => ({ code, count }))
      .sort((a, b) => b.count - a.count),
  };

  // Metric 9: Listening depth
  const shortRows: Array<{
    heardMs: number;
    durationMs: number;
    heardPct: number;
    stopPct: number;
    outcome: string | null;
  }> = [];
  const longRows: Array<{
    heardMs: number;
    durationMs: number;
    heardPct: number;
    stopPct: number;
    outcome: string | null;
  }> = [];
  for (const row of Array.from(attemptListening.values())) {
    if (row.bucket === "short_prompt") shortRows.push(row);
    else longRows.push(row);
  }
  const listeningDepth = {
    shortPrompts: computeDepthBucket(shortRows),
    longerExplanations: computeDepthBucket(longRows),
  };

  // Metric 10: Task completion after listening vs visible-not-played
  let withListenDenom = 0;
  let withListenNum = 0;
  let noListenDenom = 0;
  let noListenNum = 0;

  for (const st of Array.from(taskVisitState.values())) {
    const playedBeforeCompletion =
      Boolean(st.firstPlayAt) && (!st.completedAt || st.firstPlayAt! <= st.completedAt);
    if (playedBeforeCompletion) {
      withListenDenom += 1;
      if (st.completedAt) withListenNum += 1;
    } else if (st.visible) {
      noListenDenom += 1;
      if (st.completedAt) noListenNum += 1;
    }
  }
  const withListening = makeRate(withListenNum, withListenDenom);
  const visibleNotPlayed = makeRate(noListenNum, noListenDenom);
  const taskLiftPts =
    withListening.ratePct != null && visibleNotPlayed.ratePct != null
      ? round1(withListening.ratePct - visibleNotPlayed.ratePct)
      : null;

  // Metric 11: Most replayed instructions (intentional replay before task completion)
  const instrRollup = new Map<
    string,
    {
      instructionKey: string;
      instructionLabel: string;
      pageId: string;
      totalTaskVisits: number;
      visitsWithReplay: number;
      totalReplayStarts: number;
    }
  >();

  for (const entry of Array.from(instrVisits.values())) {
    let agg = instrRollup.get(entry.instructionKey);
    if (!agg) {
      agg = {
        instructionKey: entry.instructionKey,
        instructionLabel: entry.instructionLabel,
        pageId: entry.pageId,
        totalTaskVisits: 0,
        visitsWithReplay: 0,
        totalReplayStarts: 0,
      };
      instrRollup.set(entry.instructionKey, agg);
    }
    agg.totalTaskVisits += 1;

    const completedAt = entry.taskId
      ? taskVisitState.get(`${entry.visitId}::${entry.taskId}`)?.completedAt ?? null
      : null;

    const sortedPlays = [...entry.playTimestamps].sort();
    // 2nd+ play in same visit OR explicit isReplay flag, strictly before task completion if completed
    const preCompletionReplays = sortedPlays.slice(1).filter((ts) => !completedAt || ts < completedAt);
    const explicitPreReplays = entry.explicitReplayTimestamps.filter(
      (ts) => !completedAt || ts < completedAt
    );
    const replayCount = Math.max(preCompletionReplays.length, explicitPreReplays.length);
    if (replayCount > 0) {
      agg.visitsWithReplay += 1;
      agg.totalReplayStarts += replayCount;
    }
  }

  const mostReplayedInstructions: ReplayedInstructionStat[] = Array.from(instrRollup.values())
    .map((item) => ({
      instructionKey: item.instructionKey,
      instructionLabel: item.instructionLabel,
      pageId: item.pageId,
      visitsWithReplay: item.visitsWithReplay,
      totalTaskVisits: item.totalTaskVisits,
      replayRatePct:
        item.totalTaskVisits > 0
          ? round1((item.visitsWithReplay / item.totalTaskVisits) * 100)
          : null,
      totalReplayStarts: item.totalReplayStarts,
    }))
    .sort(
      (a, b) =>
        (b.replayRatePct ?? -1) - (a.replayRatePct ?? -1) ||
        b.visitsWithReplay - a.visitsWithReplay ||
        b.totalTaskVisits - a.totalTaskVisits
    )
    .slice(0, 15);

  // Metric 3: New generations in period
  const genByProvider = new Map<string, { count: number; estimatedCostUsd: number }>();
  for (const g of periodGenerations) {
    const cur = genByProvider.get(g.provider) ?? { count: 0, estimatedCostUsd: 0 };
    cur.count += 1;
    cur.estimatedCostUsd += g.estimatedCostUsd;
    genByProvider.set(g.provider, cur);
  }

  const allDepthRows = [...shortRows, ...longRows];
  const combinedDepth = computeDepthBucket(allDepthRows);

  return {
    listenRate: makeRate(tappedVisits.size, visibleVisits.size),
    totalPlaybacks: {
      userInitiated: userInitiatedPlaybacks,
      automaticGreetings: automaticGreetingPlaybacks,
      savedClips: savedClipPlaybacks,
      newlyGenerated: newlyGeneratedPlaybacks,
      intentionalReplays: intentionalReplayPlaybacks,
    },
    newGenerations: {
      count: periodGenerations.length,
      byProvider: Array.from(genByProvider.entries())
        .map(([provider, v]) => ({
          provider,
          count: v.count,
          estimatedCostUsd: round4(v.estimatedCostUsd),
        }))
        .sort((a, b) => b.count - a.count),
    },
    repeatListeners,
    listenRateByPage,
    timeToSpeak: {
      overall: computeLatencyBucket(latenciesAll),
      saved: computeLatencyBucket(latenciesSaved),
      newlyGenerated: computeLatencyBucket(latenciesNew),
    },
    failedOrAbandoned,
    listeningDepth,
    combinedAvgHeardPct: combinedDepth.avgHeardPct,
    taskCompletion: {
      withListening,
      visibleNotPlayed,
      liftPts: taskLiftPts,
    },
    mostReplayedInstructions,
  };
}

function computeCustomerBillingRows(
  cycleGenerations: CroftyVoiceGenerationRecord[],
  customerConfigs: CroftyVoiceCustomerConfigRecord[],
  billingCycle: BillingCycleWindow
): CustomerVoiceCostRow[] {
  const byCustomer = new Map<string, CroftyVoiceGenerationRecord[]>();
  for (const g of cycleGenerations) {
    const arr = byCustomer.get(g.customerId) ?? [];
    arr.push(g);
    byCustomer.set(g.customerId, arr);
  }

  return customerConfigs.map((cfg) => {
    const gens = byCustomer.get(cfg.customerId) ?? [];
    const creditsUsed = round1(gens.reduce((sum, g) => sum + g.creditsUsed, 0));
    const estimatedCostUsd = round4(gens.reduce((sum, g) => sum + g.estimatedCostUsd, 0));
    const hasProviderReported = gens.some((g) => g.creditsSource === "provider_reported");
    const hasEstimated = gens.some((g) => g.creditsSource === "estimated");
    const creditsSource: CustomerVoiceCostRow["creditsSource"] =
      gens.length === 0
        ? "none"
        : hasProviderReported && hasEstimated
        ? "mixed"
        : hasProviderReported
        ? "provider_reported"
        : "estimated";

    const remainingAllowanceCredits = round1(
      Math.max(0, cfg.monthlyIncludedCredits - creditsUsed)
    );
    const overageCredits = Math.max(0, creditsUsed - cfg.monthlyIncludedCredits);
    const computedExtraFromCredits = round4((overageCredits / 1000) * cfg.overageUsdPer1kCredits);
    const extraChargesUsd = round4(
      Math.max(
        computedExtraFromCredits,
        Math.max(0, estimatedCostUsd - cfg.monthlyIncludedUsd)
      )
    );
    const includedUsageUsd = round4(Math.min(estimatedCostUsd, cfg.monthlyIncludedUsd));

    return {
      customerId: cfg.customerId,
      customerName: cfg.customerName,
      billingCycleDisplay: billingCycle.displayRange,
      billingCycleIncomplete: billingCycle.isIncomplete,
      generationsInCycle: gens.length,
      creditsUsed,
      creditsSource,
      monthlyIncludedCredits: cfg.monthlyIncludedCredits,
      remainingAllowanceCredits,
      monthlyIncludedUsd: cfg.monthlyIncludedUsd,
      estimatedCostUsd,
      includedUsageUsd,
      extraChargesUsd,
      allowanceKnown: cfg.monthlyIncludedCredits > 0 || cfg.monthlyIncludedUsd > 0,
      providerBillingApiVerified: false, // Provider real-time billing API not connected
    };
  });
}

export function buildCroftyVoiceDashboard(params: {
  allEvents: CroftyVoiceEventRecord[];
  allGenerations: CroftyVoiceGenerationRecord[];
  customerConfigs: CroftyVoiceCustomerConfigRecord[];
  scopedCustomerId: string; // "all" or specific customerId (already permission-enforced)
  canViewAllCustomers: boolean;
  audience: "all" | CroftyVoiceAudience;
  pageId: string; // "all" or specific pageId
  preset: CroftyDatePreset;
  groupBy: CroftyGroupBy;
  customStartDate?: string;
  customEndDate?: string;
  compareWithPrevious: boolean;
  localOnlyModeActive: boolean;
  now?: Date;
}): CroftyVoiceDashboardPayload {
  const now = params.now ?? new Date();
  const primaryConfig =
    params.customerConfigs.find((c) => c.customerId === params.scopedCustomerId) ??
    params.customerConfigs[0] ?? {
      customerId: "waypoint-advocates",
      customerName: "Waypoint Advocates",
      timezone: "America/New_York",
      weekStartDay: 0,
      billingCycleAnchorDay: 1,
      monthlyIncludedCredits: 100000,
      monthlyIncludedUsd: 15.0,
      overageUsdPer1kCredits: 0.15,
      allowAnalyticsExportInLocalOnly: false,
      updatedAt: now.toISOString(),
    };

  const range = resolveCroftyDateRange({
    preset: params.preset,
    groupBy: params.groupBy,
    customStartDate: params.customStartDate,
    customEndDate: params.customEndDate,
    timezone: primaryConfig.timezone,
    weekStartDay: primaryConfig.weekStartDay,
    now,
  });

  const billingCycle = resolveCurrentBillingCycle({
    anchorDay: primaryConfig.billingCycleAnchorDay,
    timezone: primaryConfig.timezone,
    now,
  });

  // Compute previous billing cycle window for monthly cost comparison
  const prevCycleAnchorNow = new Date(new Date(billingCycle.startUtcIso).getTime() - 24 * 3600 * 1000);
  const prevBillingCycle = resolveCurrentBillingCycle({
    anchorDay: primaryConfig.billingCycleAnchorDay,
    timezone: primaryConfig.timezone,
    now: prevCycleAnchorNow,
  });

  // Scope customer configs
  const visibleConfigs =
    params.scopedCustomerId === "all"
      ? params.customerConfigs
      : params.customerConfigs.filter((c) => c.customerId === params.scopedCustomerId);

  const exportPermitted = !params.localOnlyModeActive || visibleConfigs.every((c) => c.allowAnalyticsExportInLocalOnly);

  // Filter helper for customer/audience/page
  const matchesCustomer = (cid: string) =>
    params.scopedCustomerId === "all" || cid === params.scopedCustomerId;
  const matchesAudience = (aud: CroftyVoiceAudience) =>
    params.audience === "all" || aud === params.audience;
  const matchesPage = (pid: string) =>
    params.pageId === "all" || pid === params.pageId;

  const customerEvents = params.allEvents.filter((e) => matchesCustomer(e.customerId));
  const customerGens = params.allGenerations.filter((g) => matchesCustomer(g.customerId));

  const availablePages = Array.from(
    new Set([
      ...customerEvents.map((e) => e.pageId),
      ...customerGens.map((g) => g.pageId),
    ])
  ).sort();

  const filteredEventsAllTime = customerEvents.filter(
    (e) => matchesAudience(e.audience) && matchesPage(e.pageId)
  );
  const filteredGensAllTime = customerGens.filter(
    (g) => matchesAudience(g.audience) && matchesPage(g.pageId)
  );

  const hasAnyRecordedActivity =
    customerEvents.length > 0 || customerGens.length > 0;

  // Current activity window
  const currentEvents = filteredEventsAllTime.filter(
    (e) => e.occurredAt >= range.startUtcIso && e.occurredAt <= range.endUtcIso
  );
  const historyUpToCurrentEnd = filteredEventsAllTime.filter(
    (e) => e.occurredAt <= range.endUtcIso
  );
  const currentGens = filteredGensAllTime.filter(
    (g) => g.occurredAt >= range.startUtcIso && g.occurredAt <= range.endUtcIso
  );

  const currentSlice = computeWindowSlice(currentEvents, historyUpToCurrentEnd, currentGens);

  // Previous period (equal elapsed time when active period is incomplete)
  const prevEvents = filteredEventsAllTime.filter(
    (e) =>
      e.occurredAt >= range.previousPeriod.startUtcIso &&
      e.occurredAt <= range.previousPeriod.endUtcIso
  );
  const historyUpToPrevEnd = filteredEventsAllTime.filter(
    (e) => e.occurredAt <= range.previousPeriod.endUtcIso
  );
  const prevGens = filteredGensAllTime.filter(
    (g) =>
      g.occurredAt >= range.previousPeriod.startUtcIso &&
      g.occurredAt <= range.previousPeriod.endUtcIso
  );
  const prevSlice = params.compareWithPrevious
    ? computeWindowSlice(prevEvents, historyUpToPrevEnd, prevGens)
    : null;

  // Parents vs Advocates side-by-side (ignores audience filter so side-by-side comparison always works!)
  const pageEventsInRange = customerEvents.filter(
    (e) => matchesPage(e.pageId) && e.occurredAt >= range.startUtcIso && e.occurredAt <= range.endUtcIso
  );
  const pageEventsHistory = customerEvents.filter(
    (e) => matchesPage(e.pageId) && e.occurredAt <= range.endUtcIso
  );
  const pageGensInRange = customerGens.filter(
    (g) => matchesPage(g.pageId) && g.occurredAt >= range.startUtcIso && g.occurredAt <= range.endUtcIso
  );

  const buildAudienceCol = (aud: CroftyVoiceAudience): AudienceComparisonColumn => {
    const s = computeWindowSlice(
      pageEventsInRange.filter((e) => e.audience === aud),
      pageEventsHistory.filter((e) => e.audience === aud),
      pageGensInRange.filter((g) => g.audience === aud)
    );
    return {
      audience: aud,
      listenRate: s.listenRate,
      userInitiatedPlaybacks: s.totalPlaybacks.userInitiated,
      automaticGreetingPlaybacks: s.totalPlaybacks.automaticGreetings,
      newGenerations: s.newGenerations.count,
      repeatListeners: s.repeatListeners,
      taskCompletionWithListen: s.taskCompletion.withListening,
      taskCompletionVisibleNotPlayed: s.taskCompletion.visibleNotPlayed,
      medianLatencyMs: s.timeToSpeak.overall.medianMs,
      avgHeardPct: s.combinedAvgHeardPct,
      failedBeforeStart: s.failedOrAbandoned.failedBeforeStart,
      abandonedWhileWaiting: s.failedOrAbandoned.abandonedWhileWaiting,
    };
  };

  // Billing-cycle voice cost per customer (always billing-cycle scoped!)
  const billingCycleGens = customerGens.filter(
    (g) => g.occurredAt >= billingCycle.startUtcIso && g.occurredAt <= billingCycle.endUtcIso
  );
  const prevBillingCycleGens = customerGens.filter(
    (g) =>
      g.occurredAt >= prevBillingCycle.startUtcIso &&
      g.occurredAt <= prevBillingCycle.endUtcIso
  );
  const voiceCostByCustomer = computeCustomerBillingRows(
    billingCycleGens,
    visibleConfigs,
    billingCycle
  );
  const prevBillingRows = computeCustomerBillingRows(
    prevBillingCycleGens,
    visibleConfigs,
    prevBillingCycle
  );

  const totalCycleCredits = round1(
    voiceCostByCustomer.reduce((s, r) => s + r.creditsUsed, 0)
  );
  const totalRemainingCredits =
    voiceCostByCustomer.length > 0
      ? round1(voiceCostByCustomer.reduce((s, r) => s + r.remainingAllowanceCredits, 0))
      : null;
  const totalCycleUsd = round4(
    voiceCostByCustomer.reduce((s, r) => s + r.estimatedCostUsd, 0)
  );
  const totalIncludedUsd = round4(
    voiceCostByCustomer.reduce((s, r) => s + r.includedUsageUsd, 0)
  );
  const totalExtraUsd = round4(
    voiceCostByCustomer.reduce((s, r) => s + r.extraChargesUsd, 0)
  );
  const prevCycleUsd = params.compareWithPrevious
    ? round4(prevBillingRows.reduce((s, r) => s + r.estimatedCostUsd, 0))
    : null;
  const cycleCreditSources = new Set(
    voiceCostByCustomer.map((r) => r.creditsSource).filter((s) => s !== "none")
  );
  const headlineCreditsSource: CustomerVoiceCostRow["creditsSource"] =
    cycleCreditSources.size === 0
      ? "none"
      : cycleCreditSources.size > 1
      ? "mixed"
      : Array.from(cycleCreditSources)[0]!;

  // Selectable Time-Series Trend Buckets
  const buckets = buildTimeBuckets(range, now);
  const trend: CroftyTrendPoint[] = buckets.map((b) => {
    const bEvents = currentEvents.filter(
      (e) => e.occurredAt >= b.startUtcIso && e.occurredAt <= b.endUtcIso
    );
    const bHistory = historyUpToCurrentEnd.filter((e) => e.occurredAt <= b.endUtcIso);
    const bGens = currentGens.filter(
      (g) => g.occurredAt >= b.startUtcIso && g.occurredAt <= b.endUtcIso
    );
    const bs = computeWindowSlice(bEvents, bHistory, bGens);
    return {
      key: b.key,
      label: b.label,
      startDate: b.startDate,
      endDate: b.endDate,
      isIncomplete: b.isIncomplete,
      listenRatePct: bs.listenRate.ratePct,
      listenNumerator: bs.listenRate.numerator,
      listenDenominator: bs.listenRate.denominator,
      totalPlaybacks: bs.totalPlaybacks.userInitiated,
      automaticPlaybacks: bs.totalPlaybacks.automaticGreetings,
      newGenerations: bs.newGenerations.count,
      repeatListenerRatePct: bs.repeatListeners.ratePct,
      repeatNumerator: bs.repeatListeners.numerator,
      repeatDenominator: bs.repeatListeners.denominator,
      taskCompletionWithListenPct: bs.taskCompletion.withListening.ratePct,
      taskWithListenNumerator: bs.taskCompletion.withListening.numerator,
      taskWithListenDenominator: bs.taskCompletion.withListening.denominator,
      medianLatencyMs: bs.timeToSpeak.overall.medianMs,
      failedAndAbandonedCount:
        bs.failedOrAbandoned.failedBeforeStart + bs.failedOrAbandoned.abandonedWhileWaiting,
    };
  });

  const deltaPts = (curr: number | null, prev: number | null): number | null =>
    curr != null && prev != null ? round1(curr - prev) : null;

  const unverifiedNotices: string[] = [
    "Real-time upstream provider billing invoices (OpenAI / Cloudflare / ElevenLabs) are not polled via billing APIs—costs and credit usage are calculated transparently from server-metered characters/audio unless the provider returns a character-cost response header.",
  ];
  if (params.localOnlyModeActive && !exportPermitted) {
    unverifiedNotices.push(
      "Local-Only AI policy is active: external voice generation is blocked and CSV/analytics export is disabled unless explicitly permitted in customer configuration."
    );
  }

  return {
    hasAnyRecordedActivity,
    localOnlyModeActive: params.localOnlyModeActive,
    exportPermitted,
    unverifiedNotices,
    range,
    billingCycle,
    filters: {
      audience: params.audience,
      customerId: params.scopedCustomerId,
      pageId: params.pageId,
      compareWithPrevious: params.compareWithPrevious,
    },
    availableCustomers: visibleConfigs.map((c) => ({
      customerId: c.customerId,
      customerName: c.customerName,
    })),
    availablePages,
    canViewAllCustomers: params.canViewAllCustomers,
    headlines: {
      listenRate: {
        ...currentSlice.listenRate,
        previousRatePct: prevSlice?.listenRate.ratePct ?? null,
        deltaPts: deltaPts(
          currentSlice.listenRate.ratePct,
          prevSlice?.listenRate.ratePct ?? null
        ),
      },
      repeatListeners: {
        ...currentSlice.repeatListeners,
        previousRatePct: prevSlice?.repeatListeners.ratePct ?? null,
        deltaPts: deltaPts(
          currentSlice.repeatListeners.ratePct,
          prevSlice?.repeatListeners.ratePct ?? null
        ),
      },
      taskCompletionAfterListening: {
        ...currentSlice.taskCompletion.withListening,
        previousRatePct: prevSlice?.taskCompletion.withListening.ratePct ?? null,
        deltaPts: deltaPts(
          currentSlice.taskCompletion.withListening.ratePct,
          prevSlice?.taskCompletion.withListening.ratePct ?? null
        ),
      },
      monthlyVoiceCost: {
        billingCycleDisplay: billingCycle.displayRange,
        billingCycleIncomplete: billingCycle.isIncomplete,
        totalCreditsUsed: totalCycleCredits,
        remainingAllowanceCredits: totalRemainingCredits,
        estimatedCostUsd: totalCycleUsd,
        includedUsageUsd: totalIncludedUsd,
        extraChargesUsd: totalExtraUsd,
        creditsSource: headlineCreditsSource,
        previousCycleCostUsd: prevCycleUsd,
        deltaUsd: prevCycleUsd != null ? round4(totalCycleUsd - prevCycleUsd) : null,
      },
    },
    metrics: {
      listenButtonUsage: currentSlice.listenRate,
      totalPlaybacks: currentSlice.totalPlaybacks,
      newGenerations: currentSlice.newGenerations,
      repeatListeners: currentSlice.repeatListeners,
      listenRateByPage: currentSlice.listenRateByPage,
      timeToSpeak: currentSlice.timeToSpeak,
      failedOrAbandoned: currentSlice.failedOrAbandoned,
      voiceCostByCustomer,
      listeningDepth: currentSlice.listeningDepth,
      taskCompletion: currentSlice.taskCompletion,
      mostReplayedInstructions: currentSlice.mostReplayedInstructions,
    },
    audienceComparison: {
      parent: buildAudienceCol("parent"),
      advocate: buildAudienceCol("advocate"),
    },
    trend,
  };
}
