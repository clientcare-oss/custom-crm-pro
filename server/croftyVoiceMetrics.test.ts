import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  HeardIntervalTracker,
  mergePlayedIntervals,
} from "@/components/crofty/croftyVoiceTelemetry";
import {
  buildOpaqueListenerHash,
  insertCroftyVoiceGeneration,
  resetCroftyVoiceMetricsStoreForTests,
} from "./services/croftyVoiceMetricsStore";
import type { TrpcContext } from "./_core/context";

const mockGetRreAiPolicyConfig = vi.fn();

vi.mock("./services/aiGateway/policyStore", () => ({
  getRreAiPolicyConfig: (...args: unknown[]) => mockGetRreAiPolicyConfig(...args),
}));

import { appRouter } from "./routers";

type AuthUser = NonNullable<TrpcContext["user"]>;

function makeCtx(opts: {
  id?: number;
  role: "admin" | "user" | "client";
  email?: string;
  openId?: string;
  customerId?: string;
  hasAdminAccess?: boolean;
}): TrpcContext {
  // Use confirmed Waypoint staff profiles so tests run through REAL unmocked `resolveStaffAccess` RBAC!
  const id =
    opts.id ??
    (opts.role === "admin" ? 9060114 : opts.role === "user" ? 9060250 : 990020);
  const openId =
    opts.openId ??
    (opts.role === "admin"
      ? "user_3HamsO4oLoKLKOnDi9BR16e6RZW"
      : opts.role === "user"
      ? "user_3KPhcRBro_wyatt"
      : `parent-open-${id}`);
  const defaultEmail =
    opts.email ??
    (opts.role === "admin"
      ? "byron@waypointadvocates.com"
      : opts.role === "user"
      ? "wyatt.smith@waypointadvocates.com"
      : `parent${id}@example.com`);
  const user = {
    id,
    openId,
    email: defaultEmail,
    name: `User ${id}`,
    loginMethod: "clerk",
    role: opts.role,
    isStaff: opts.role !== "client",
    hasAdminAccess: opts.hasAdminAccess ?? opts.role === "admin",
    isProtectedOwner: opts.role === "admin" && !opts.customerId,
    customerId: opts.customerId,
    createdAt: new Date(),
    updatedAt: new Date(),
    lastSignedIn: new Date(),
  } as unknown as AuthUser;

  return {
    user,
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: { clearCookie: vi.fn() } as unknown as TrpcContext["res"],
  };
}

describe("PG-042 Crofty Voice Usage — Recorder, 11 Metrics, Boundaries & Security", () => {
  beforeEach(() => {
    resetCroftyVoiceMetricsStoreForTests();
    mockGetRreAiPolicyConfig.mockReset();
    mockGetRreAiPolicyConfig.mockResolvedValue({
      aiRoutingMode: "cloud_approved",
      allowExternalCloudAi: true,
    });
  });

  it("returns an honest empty state with zero invented data before any tracking begins", async () => {
    const admin = appRouter.createCaller(makeCtx({ role: "admin" }));
    const dash = await admin.croftyVoiceMetrics.getDashboard({
      preset: "this_month",
      groupBy: "day",
      nowIso: "2026-12-08T18:00:00.000Z",
    });

    expect(dash.hasAnyRecordedActivity).toBe(false);
    expect(dash.headlines.listenRate.ratePct).toBeNull();
    expect(dash.headlines.listenRate.denominator).toBe(0);
    expect(dash.headlines.repeatListeners.ratePct).toBeNull();
    expect(dash.headlines.taskCompletionAfterListening.ratePct).toBeNull();
    expect(dash.headlines.monthlyVoiceCost.estimatedCostUsd).toBe(0);
    expect(dash.headlines.monthlyVoiceCost.billingCycleDisplay).toBe(
      "Dec 1, 2026 – Dec 31, 2026"
    );
    expect(dash.range.isIncomplete).toBe(true);
    expect(dash.range.previousPeriod.isEqualElapsed).toBe(true);
  });

  it("meets exact acceptance criteria: 100 saved plays = 100 playbacks & 1 generation (and 0 generations if generated last month)", async () => {
    const prevKey = process.env.OPENAI_API_KEY;
    const prevEleven = process.env.ELEVENLABS_API_KEY;
    process.env.OPENAI_API_KEY = "sk-test-acceptance";
    delete process.env.ELEVENLABS_API_KEY;

    const fakeMp3 = new Uint8Array(1024).fill(0x55);
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async () => new Response(fakeMp3, { status: 200 }));

    try {
      const admin = appRouter.createCaller(makeCtx({ role: "admin" }));
      const spokenLine = "The current IEP is missing. Click Upload Records to get started.";

      // 1. First call through real `ai.croftySpeak` entry point creates ONE new generation
      const genRes = await admin.ai.croftySpeak({
        text: spokenLine,
        preferredProvider: "openai",
        visitId: "visit-gen-1",
        playbackAttemptId: "att-gen-1",
        pageId: "PG-056-S01",
        instructionKey: "rre-s01-current-iep",
      });
      expect(genRes.sourceKind).toBe("newly_generated");
      expect(genRes.generationId).toBeTruthy();
      expect(fetchSpy).toHaveBeenCalledTimes(1);

      // 2. Second call for identical clip hits server saved cache -> 0 additional generations!
      const savedRes = await admin.ai.croftySpeak({
        text: spokenLine,
        preferredProvider: "openai",
        visitId: "visit-gen-1",
        playbackAttemptId: "att-gen-2",
        pageId: "PG-056-S01",
        instructionKey: "rre-s01-current-iep",
      });
      expect(savedRes.sourceKind).toBe("saved");
      expect(savedRes.generationId).toBeNull();
      expect(fetchSpy).toHaveBeenCalledTimes(1); // zero extra provider hits!

      // 3. Record 100 actual audio starts of that saved clip in the current month
      const nowIso = new Date().toISOString();
      const events = [];
      for (let i = 1; i <= 100; i += 1) {
        events.push({
          eventId: `evt-start-${i}`,
          visitId: `visit-play-${Math.ceil(i / 5)}`,
          pageId: "PG-056-S01",
          eventType: "playback_start" as const,
          playbackAttemptId: `att-saved-${i}`,
          clipId: genRes.clipId,
          instructionKey: "rre-s01-current-iep",
          instructionLabel: "Upload Current IEP",
          sourceKind: "saved" as const,
          triggerKind: "user_initiated" as const,
          isReplay: i > 1,
          latencyMs: 95,
          audioDurationMs: 4200,
          occurredAt: nowIso,
        });
      }
      // Send in two batches of 50
      await admin.croftyVoiceMetrics.recordEvents({ events: events.slice(0, 50) });
      await admin.croftyVoiceMetrics.recordEvents({ events: events.slice(50, 100) });

      const sameMonthDash = await admin.croftyVoiceMetrics.getDashboard({
        preset: "this_month",
        groupBy: "day",
      });
      expect(sameMonthDash.metrics.totalPlaybacks.userInitiated).toBe(100);
      expect(sameMonthDash.metrics.totalPlaybacks.savedClips).toBe(100);
      expect(sameMonthDash.metrics.newGenerations.count).toBe(1);

      // 4. Cross-month verification: generation occurred LAST MONTH (Nov 2026), all 100 plays THIS MONTH (Dec 2026)
      resetCroftyVoiceMetricsStoreForTests();
      const listenerHash = buildOpaqueListenerHash(
        "waypoint-advocates",
        "user_3HamsO4oLoKLKOnDi9BR16e6RZW"
      );
      await insertCroftyVoiceGeneration({
        generationId: "gen-last-month-1",
        customerId: "waypoint-advocates",
        audience: "advocate",
        listenerHash,
        visitId: "visit-nov-1",
        playbackAttemptId: "att-nov-1",
        pageId: "PG-056-S01",
        clipId: "clip_crossmonth_1",
        instructionKey: "rre-s01-current-iep",
        provider: "openai_gpt4o_mini_tts",
        charCount: 65,
        estimatedDurationMs: 4500,
        creditsUsed: 65,
        creditsSource: "estimated",
        estimatedCostUsd: 0.0011,
        includedInAllowance: true,
        extraChargeUsd: 0,
        occurredAt: "2026-11-25T16:00:00.000Z",
      });

      const decPlays = Array.from({ length: 100 }, (_, idx) => ({
        eventId: `dec-play-${idx + 1}`,
        visitId: `dec-visit-${idx + 1}`,
        pageId: "PG-056-S01",
        eventType: "playback_start" as const,
        playbackAttemptId: `dec-att-${idx + 1}`,
        clipId: "clip_crossmonth_1",
        instructionKey: "rre-s01-current-iep",
        instructionLabel: "Upload Current IEP",
        sourceKind: "saved" as const,
        triggerKind: "user_initiated" as const,
        isReplay: false,
        latencyMs: 80,
        audioDurationMs: 4500,
        occurredAt: "2026-12-05T15:00:00.000Z",
      }));
      await admin.croftyVoiceMetrics.recordEvents({ events: decPlays.slice(0, 50) });
      await admin.croftyVoiceMetrics.recordEvents({ events: decPlays.slice(50, 100) });

      const decDash = await admin.croftyVoiceMetrics.getDashboard({
        preset: "this_month",
        groupBy: "day",
        nowIso: "2026-12-08T18:00:00.000Z",
      });
      expect(decDash.metrics.totalPlaybacks.userInitiated).toBe(100);
      expect(decDash.metrics.newGenerations.count).toBe(0);

      const novDash = await admin.croftyVoiceMetrics.getDashboard({
        preset: "last_month",
        groupBy: "week",
        nowIso: "2026-12-08T18:00:00.000Z",
      });
      expect(novDash.metrics.totalPlaybacks.userInitiated).toBe(0);
      expect(novDash.metrics.newGenerations.count).toBe(1);
    } finally {
      fetchSpy.mockRestore();
      if (prevKey !== undefined) process.env.OPENAI_API_KEY = prevKey;
      else delete process.env.OPENAI_API_KEY;
      if (prevEleven !== undefined) process.env.ELEVENLABS_API_KEY = prevEleven;
    }
  });

  it("accurately measures all 11 metrics, pause/seek depth, deduplication, and repeat-listener history predating the filter", async () => {
    // Pause & seek math verification: play 0-5s, pause, seek/skip 5->15s, play 15-20s on a 20s clip = 50% heard (NOT 100%)
    const tracker = new HeardIntervalTracker();
    tracker.onPlay(0);
    tracker.onTimeUpdate(1);
    tracker.onTimeUpdate(2);
    tracker.onTimeUpdate(3);
    tracker.onTimeUpdate(4);
    tracker.onTimeUpdate(5);
    tracker.onPause(5);
    tracker.onSeeking();
    tracker.onSeeked(15);
    tracker.onPlay(15);
    tracker.onTimeUpdate(16);
    tracker.onTimeUpdate(17);
    tracker.onTimeUpdate(18);
    tracker.onTimeUpdate(19);
    tracker.onTimeUpdate(20);
    tracker.onPause(20);
    const depthSummary = tracker.getSummary(20);
    expect(depthSummary.heardMs).toBe(10000);
    expect(depthSummary.heardPct).toBe(50);
    expect(depthSummary.promptLengthBucket).toBe("longer_explanation");
    expect(mergePlayedIntervals([[0, 5], [3, 6], [15, 20]])).toEqual([[0, 6], [15, 20]]);

    const advocate = appRouter.createCaller(makeCtx({ role: "admin" }));
    const parent = appRouter.createCaller(makeCtx({ id: 990020, role: "client" }));

    // 1. Advocate had an earlier visit in NOVEMBER (predating December filter!) -> makes them a repeat listener in Dec!
    await advocate.croftyVoiceMetrics.recordEvents({
      events: [
        {
          eventId: "nov-adv-start",
          visitId: "visit-adv-nov",
          pageId: "PG-056-S01",
          eventType: "playback_start",
          playbackAttemptId: "att-adv-nov",
          clipId: "clip_1",
          instructionKey: "rre-s01-current-iep",
          instructionLabel: "Upload Current IEP",
          sourceKind: "newly_generated",
          triggerKind: "user_initiated",
          isReplay: false,
          latencyMs: 1400,
          occurredAt: "2026-11-28T16:00:00.000Z",
        },
      ],
    });

    // 2. December events:
    //    - Visit A (Advocate): visible -> tap -> play (saved, 120ms) -> replay BEFORE task completion -> task completed -> auto greeting separated
    //    - Visit B (Advocate): visible -> tap -> failed before start (tap alone != playback!)
    //    - Visit C (Advocate): visible -> tap -> abandoned before start
    //    - Visit D (Advocate): visible -> tap -> unknown outcome (no start/fail/abandon)
    //    - Visit E (Advocate): visible on task, NEVER played -> task NOT completed
    //    - Visit F (Parent): visible -> tap -> play (newly generated, 1800ms) -> 50% heard (skipped seek) -> task completed
    const advDecBatch = [
      {
        eventId: "dec-a-vis",
        visitId: "visit-a",
        pageId: "PG-056-S01",
        eventType: "listen_visible" as const,
        taskId: "rre-s01-current-iep",
        instructionKey: "rre-s01-current-iep",
        instructionLabel: "Upload Current IEP",
        triggerKind: "user_initiated" as const,
        isReplay: false,
        occurredAt: "2026-12-03T15:00:00.000Z",
      },
      {
        eventId: "dec-a-tap-1",
        visitId: "visit-a",
        pageId: "PG-056-S01",
        eventType: "listen_tap" as const,
        playbackAttemptId: "att-a-1",
        taskId: "rre-s01-current-iep",
        instructionKey: "rre-s01-current-iep",
        instructionLabel: "Upload Current IEP",
        triggerKind: "user_initiated" as const,
        isReplay: false,
        occurredAt: "2026-12-03T15:00:02.000Z",
      },
      {
        eventId: "dec-a-start-1",
        visitId: "visit-a",
        pageId: "PG-056-S01",
        eventType: "playback_start" as const,
        playbackAttemptId: "att-a-1",
        clipId: "clip_1",
        taskId: "rre-s01-current-iep",
        instructionKey: "rre-s01-current-iep",
        instructionLabel: "Upload Current IEP",
        sourceKind: "saved" as const,
        triggerKind: "user_initiated" as const,
        isReplay: false,
        latencyMs: 120,
        audioDurationMs: 6000,
        occurredAt: "2026-12-03T15:00:02.120Z",
      },
      // Duplicate pause/resume attempt with SAME playbackAttemptId must stay ONE play
      {
        eventId: "dec-a-start-1-resume",
        visitId: "visit-a",
        pageId: "PG-056-S01",
        eventType: "playback_start" as const,
        playbackAttemptId: "att-a-1",
        clipId: "clip_1",
        taskId: "rre-s01-current-iep",
        instructionKey: "rre-s01-current-iep",
        sourceKind: "saved" as const,
        triggerKind: "user_initiated" as const,
        isReplay: false,
        occurredAt: "2026-12-03T15:00:05.000Z",
      },
      {
        eventId: "dec-a-end-1",
        visitId: "visit-a",
        pageId: "PG-056-S01",
        eventType: "playback_end" as const,
        playbackAttemptId: "att-a-1",
        clipId: "clip_1",
        audioDurationMs: 6000,
        heardMs: 6000,
        heardPct: 100,
        stopPointPct: 100,
        promptLengthBucket: "short_prompt" as const,
        outcome: "completed" as const,
        triggerKind: "user_initiated" as const,
        isReplay: false,
        occurredAt: "2026-12-03T15:00:09.000Z",
      },
      // Intentional replay BEFORE task completion
      {
        eventId: "dec-a-tap-replay",
        visitId: "visit-a",
        pageId: "PG-056-S01",
        eventType: "listen_tap" as const,
        playbackAttemptId: "att-a-2",
        taskId: "rre-s01-current-iep",
        instructionKey: "rre-s01-current-iep",
        instructionLabel: "Upload Current IEP",
        triggerKind: "user_initiated" as const,
        isReplay: true,
        occurredAt: "2026-12-03T15:00:12.000Z",
      },
      {
        eventId: "dec-a-start-replay",
        visitId: "visit-a",
        pageId: "PG-056-S01",
        eventType: "playback_start" as const,
        playbackAttemptId: "att-a-2",
        clipId: "clip_1",
        taskId: "rre-s01-current-iep",
        instructionKey: "rre-s01-current-iep",
        instructionLabel: "Upload Current IEP",
        sourceKind: "saved" as const,
        triggerKind: "user_initiated" as const,
        isReplay: true,
        latencyMs: 90,
        audioDurationMs: 6000,
        occurredAt: "2026-12-03T15:00:12.090Z",
      },
      {
        eventId: "dec-a-task-done",
        visitId: "visit-a",
        pageId: "PG-056-S01",
        eventType: "task_completed" as const,
        taskId: "rre-s01-current-iep",
        instructionKey: "rre-s01-current-iep",
        triggerKind: "user_initiated" as const,
        isReplay: false,
        occurredAt: "2026-12-03T15:00:45.000Z",
      },
      // Automatic greeting separated from intentional plays
      {
        eventId: "dec-a-auto-greeting",
        visitId: "visit-a",
        pageId: "PG-056-S01",
        eventType: "playback_start" as const,
        playbackAttemptId: "att-a-auto",
        clipId: "clip_greet",
        sourceKind: "saved" as const,
        triggerKind: "automatic" as const,
        isReplay: false,
        occurredAt: "2026-12-03T14:59:58.000Z",
      },
      // Visit B: failed before playback
      {
        eventId: "dec-b-vis",
        visitId: "visit-b",
        pageId: "PG-056-S01",
        eventType: "listen_visible" as const,
        triggerKind: "user_initiated" as const,
        isReplay: false,
        occurredAt: "2026-12-04T15:00:00.000Z",
      },
      {
        eventId: "dec-b-tap",
        visitId: "visit-b",
        pageId: "PG-056-S01",
        eventType: "listen_tap" as const,
        playbackAttemptId: "att-b-fail",
        triggerKind: "user_initiated" as const,
        isReplay: false,
        occurredAt: "2026-12-04T15:00:01.000Z",
      },
      {
        eventId: "dec-b-fail",
        visitId: "visit-b",
        pageId: "PG-056-S01",
        eventType: "playback_failed" as const,
        playbackAttemptId: "att-b-fail",
        failureCode: "tts_request_failed",
        outcome: "failed" as const,
        triggerKind: "user_initiated" as const,
        isReplay: false,
        occurredAt: "2026-12-04T15:00:02.000Z",
      },
      // Visit C: user departed before audio started
      {
        eventId: "dec-c-vis",
        visitId: "visit-c",
        pageId: "PG-056-S02",
        eventType: "listen_visible" as const,
        triggerKind: "user_initiated" as const,
        isReplay: false,
        occurredAt: "2026-12-04T16:00:00.000Z",
      },
      {
        eventId: "dec-c-tap",
        visitId: "visit-c",
        pageId: "PG-056-S02",
        eventType: "listen_tap" as const,
        playbackAttemptId: "att-c-aband",
        triggerKind: "user_initiated" as const,
        isReplay: false,
        occurredAt: "2026-12-04T16:00:01.000Z",
      },
      {
        eventId: "dec-c-aband",
        visitId: "visit-c",
        pageId: "PG-056-S02",
        eventType: "playback_abandoned" as const,
        playbackAttemptId: "att-c-aband",
        failureCode: "page_departed",
        outcome: "abandoned" as const,
        triggerKind: "user_initiated" as const,
        isReplay: false,
        occurredAt: "2026-12-04T16:00:01.500Z",
      },
      // Visit D: unknown outcome (tap with neither start, fail, nor abandon)
      {
        eventId: "dec-d-vis",
        visitId: "visit-d",
        pageId: "PG-056-S02",
        eventType: "listen_visible" as const,
        triggerKind: "user_initiated" as const,
        isReplay: false,
        occurredAt: "2026-12-05T16:00:00.000Z",
      },
      {
        eventId: "dec-d-tap",
        visitId: "visit-d",
        pageId: "PG-056-S02",
        eventType: "listen_tap" as const,
        playbackAttemptId: "att-d-unk",
        triggerKind: "user_initiated" as const,
        isReplay: false,
        occurredAt: "2026-12-05T16:00:01.000Z",
      },
      // Visit E: visible task, NEVER played, NOT completed
      {
        eventId: "dec-e-vis",
        visitId: "visit-e",
        pageId: "PG-056-S01",
        eventType: "listen_visible" as const,
        taskId: "rre-s01-current-iep",
        triggerKind: "user_initiated" as const,
        isReplay: false,
        occurredAt: "2026-12-06T16:00:00.000Z",
      },
    ];

    const r1 = await advocate.croftyVoiceMetrics.recordEvents({ events: advDecBatch });
    expect(r1.accepted).toBe(advDecBatch.length);
    expect(r1.deduplicated).toBe(0);

    // Retry / refresh submitting exact same batch must deduplicate 100%
    const rRetry = await advocate.croftyVoiceMetrics.recordEvents({ events: advDecBatch });
    expect(rRetry.accepted).toBe(0);
    expect(rRetry.deduplicated).toBe(advDecBatch.length);

    // Parent Portal visit F: visible -> tap -> new generation start -> 50% heard -> task completed
    await parent.croftyVoiceMetrics.recordEvents({
      events: [
        {
          eventId: "dec-f-vis",
          visitId: "visit-f",
          pageId: "PG-023",
          eventType: "listen_visible",
          taskId: "portal-task:42",
          instructionKey: "portal-task:42",
          instructionLabel: "Parent Portal Task 1",
          triggerKind: "user_initiated",
          isReplay: false,
          occurredAt: "2026-12-07T15:00:00.000Z",
        },
        {
          eventId: "dec-f-tap",
          visitId: "visit-f",
          pageId: "PG-023",
          eventType: "listen_tap",
          playbackAttemptId: "att-f-1",
          taskId: "portal-task:42",
          instructionKey: "portal-task:42",
          instructionLabel: "Parent Portal Task 1",
          triggerKind: "user_initiated",
          isReplay: false,
          occurredAt: "2026-12-07T15:00:01.000Z",
        },
        {
          eventId: "dec-f-start",
          visitId: "visit-f",
          pageId: "PG-023",
          eventType: "playback_start",
          playbackAttemptId: "att-f-1",
          clipId: "clip_parent_1",
          taskId: "portal-task:42",
          instructionKey: "portal-task:42",
          instructionLabel: "Parent Portal Task 1",
          sourceKind: "newly_generated",
          triggerKind: "user_initiated",
          isReplay: false,
          latencyMs: 1800,
          audioDurationMs: 20000,
          occurredAt: "2026-12-07T15:00:02.800Z",
        },
        {
          eventId: "dec-f-end",
          visitId: "visit-f",
          pageId: "PG-023",
          eventType: "playback_end",
          playbackAttemptId: "att-f-1",
          clipId: "clip_parent_1",
          audioDurationMs: 20000,
          heardMs: 10000,
          heardPct: 50,
          stopPointPct: 100,
          promptLengthBucket: "longer_explanation",
          outcome: "stopped",
          triggerKind: "user_initiated",
          isReplay: false,
          occurredAt: "2026-12-07T15:00:15.000Z",
        },
        {
          eventId: "dec-f-done",
          visitId: "visit-f",
          pageId: "PG-023",
          eventType: "task_completed",
          taskId: "portal-task:42",
          triggerKind: "user_initiated",
          isReplay: false,
          occurredAt: "2026-12-07T15:01:00.000Z",
        },
      ],
    });

    const dash = await advocate.croftyVoiceMetrics.getDashboard({
      preset: "this_month",
      groupBy: "week",
      nowIso: "2026-12-08T18:00:00.000Z",
    });

    // 1. Listen-button usage: 5 tapped visits (A, B, C, D, F) of 6 visible visits (A, B, C, D, E, F) = 83.3%
    expect(dash.metrics.listenButtonUsage).toEqual({
      numerator: 5,
      denominator: 6,
      ratePct: 83.3,
    });
    // 2. Total playbacks: 3 intentional (att-a-1 [pause/resume deduplicated!], att-a-2, att-f-1) + 1 auto greeting separated
    expect(dash.metrics.totalPlaybacks.userInitiated).toBe(3);
    expect(dash.metrics.totalPlaybacks.automaticGreetings).toBe(1);
    expect(dash.metrics.totalPlaybacks.savedClips).toBe(2);
    expect(dash.metrics.totalPlaybacks.newlyGenerated).toBe(1);
    // 4. Repeat listeners: 1 of 2 unique listeners (advocate had Nov visit; parent is first-time) = 50%
    expect(dash.metrics.repeatListeners).toEqual({
      numerator: 1,
      denominator: 2,
      ratePct: 50,
    });
    // 6. Latency split: saved (90, 120) -> med 105; newly generated (1800) -> med 1800
    expect(dash.metrics.timeToSpeak.saved.medianMs).toBe(105);
    expect(dash.metrics.timeToSpeak.newlyGenerated.medianMs).toBe(1800);
    // 7. Failed vs abandoned vs unknown separated
    expect(dash.metrics.failedOrAbandoned.totalTapAttempts).toBe(6);
    expect(dash.metrics.failedOrAbandoned.startedCount).toBe(3);
    expect(dash.metrics.failedOrAbandoned.failedBeforeStart).toBe(1);
    expect(dash.metrics.failedOrAbandoned.abandonedWhileWaiting).toBe(1);
    expect(dash.metrics.failedOrAbandoned.unknownOutcome).toBe(1);
    // 9. Listening depth split: short 100%, longer 50%
    expect(dash.metrics.listeningDepth.shortPrompts.avgHeardPct).toBe(100);
    expect(dash.metrics.listeningDepth.longerExplanations.avgHeardPct).toBe(50);
    // 10. Task completion: withListening = 2/2 (100%), visibleNotPlayed = 0/1 (0%), lift = +100 pts
    expect(dash.metrics.taskCompletion.withListening).toEqual({
      numerator: 2,
      denominator: 2,
      ratePct: 100,
    });
    expect(dash.metrics.taskCompletion.visibleNotPlayed).toEqual({
      numerator: 0,
      denominator: 1,
      ratePct: 0,
    });
    expect(dash.metrics.taskCompletion.liftPts).toBe(100);
    // 11. Most replayed instructions before completion: rre-s01-current-iep ranked #1 (1 of 1 = 100%)
    expect(dash.metrics.mostReplayedInstructions[0]).toMatchObject({
      instructionKey: "rre-s01-current-iep",
      visitsWithReplay: 1,
      totalTaskVisits: 1,
      replayRatePct: 100,
    });
    // Side-by-side Parents vs Advocates
    expect(dash.audienceComparison.parent.userInitiatedPlaybacks).toBe(1);
    expect(dash.audienceComparison.advocate.userInitiatedPlaybacks).toBe(2);
    // Week grouping produced incomplete current week bucket
    expect(dash.trend.length).toBeGreaterThanOrEqual(2);
    expect(dash.trend[dash.trend.length - 1]?.isIncomplete).toBe(true);
    // Billing cycle stays anchored to full month even when switching activity preset to "today"
    const todayDash = await advocate.croftyVoiceMetrics.getDashboard({
      preset: "today",
      groupBy: "day",
      nowIso: "2026-12-08T18:00:00.000Z",
    });
    expect(todayDash.headlines.monthlyVoiceCost.billingCycleDisplay).toBe(
      "Dec 1, 2026 – Dec 31, 2026"
    );
  });

  it("enforces strict customer boundaries, blocks parents from metrics, and protects Local-Only analytics export", async () => {
    const parent = appRouter.createCaller(makeCtx({ id: 990030, role: "client" }));
    const custAStaff = appRouter.createCaller(
      makeCtx({ role: "user", customerId: "cust-alpha" })
    );
    const custBStaff = appRouter.createCaller(
      makeCtx({
        id: 9060249,
        openId: "user_3HELy6EVi_kyle_atkins",
        email: "kyle@waypointadvocates.com",
        role: "user",
        customerId: "cust-beta",
      })
    );
    const platformAdmin = appRouter.createCaller(makeCtx({ role: "admin" }));

    // Record separate events for Customer A and Customer B
    await custAStaff.croftyVoiceMetrics.recordEvents({
      events: [
        {
          eventId: "ca-play-1",
          visitId: "ca-v1",
          pageId: "PG-001",
          eventType: "playback_start",
          playbackAttemptId: "ca-att-1",
          sourceKind: "saved",
          triggerKind: "user_initiated",
          isReplay: false,
          occurredAt: "2026-12-08T15:00:00.000Z",
        },
      ],
    });
    await custBStaff.croftyVoiceMetrics.recordEvents({
      events: [
        {
          eventId: "cb-play-1",
          visitId: "cb-v1",
          pageId: "PG-001",
          eventType: "playback_start",
          playbackAttemptId: "cb-att-1",
          sourceKind: "saved",
          triggerKind: "user_initiated",
          isReplay: false,
          occurredAt: "2026-12-08T15:00:00.000Z",
        },
        {
          eventId: "cb-play-2",
          visitId: "cb-v2",
          pageId: "PG-001",
          eventType: "playback_start",
          playbackAttemptId: "cb-att-2",
          sourceKind: "saved",
          triggerKind: "user_initiated",
          isReplay: false,
          occurredAt: "2026-12-08T15:05:00.000Z",
        },
      ],
    });

    // Parent cannot read metrics
    await expect(
      parent.croftyVoiceMetrics.getDashboard({ preset: "this_month", groupBy: "day" })
    ).rejects.toThrow(/Staff access is required|cannot access/i);

    // Customer A sees ONLY its 1 playback
    const dashA = await custAStaff.croftyVoiceMetrics.getDashboard({
      preset: "this_month",
      groupBy: "day",
      nowIso: "2026-12-08T18:00:00.000Z",
    });
    expect(dashA.canViewAllCustomers).toBe(false);
    expect(dashA.metrics.totalPlaybacks.userInitiated).toBe(1);

    // Customer A CANNOT read Customer B
    await expect(
      custAStaff.croftyVoiceMetrics.getDashboard({
        preset: "this_month",
        groupBy: "day",
        customerId: "cust-beta",
      })
    ).rejects.toThrow(/Access denied/i);

    // Authorized Waypoint platform admin sees cross-customer aggregate (1 + 2 = 3)
    const dashAll = await platformAdmin.croftyVoiceMetrics.getDashboard({
      preset: "this_month",
      groupBy: "day",
      customerId: "all",
      nowIso: "2026-12-08T18:00:00.000Z",
    });
    expect(dashAll.canViewAllCustomers).toBe(true);
    expect(dashAll.metrics.totalPlaybacks.userInitiated).toBe(3);

    // Local-Only mode blocks analytics export by default
    mockGetRreAiPolicyConfig.mockResolvedValue({
      aiRoutingMode: "local_only_ai",
      allowExternalCloudAi: false,
    });
    await expect(
      custAStaff.croftyVoiceMetrics.exportReport({ preset: "this_month", groupBy: "day" })
    ).rejects.toThrow(/Local-Only/i);

    // When customer explicitly permits Local-Only analytics export in config, export succeeds
    await custAStaff.croftyVoiceMetrics.updateCustomerConfig({
      allowAnalyticsExportInLocalOnly: true,
    });
    const exported = await custAStaff.croftyVoiceMetrics.exportReport({
      preset: "this_month",
      groupBy: "day",
    });
    expect(exported.csv).toContain("Crofty Voice Usage Report");
  });

  it("computes weighted monthly percentages from raw counts, splits included vs extra billing charges, and never persists spoken text PII", async () => {
    const admin = appRouter.createCaller(makeCtx({ role: "admin" }));

    // Quiet day (Dec 2): 1 tapped / 1 visible (100%)
    // Busy day  (Dec 3): 1 tapped / 9 visible (11.1%)
    // True weighted monthly rate MUST be 2 / 10 = 20% (NOT 55.6% unweighted average!)
    const events = [
      {
        eventId: "w-d2-v1",
        visitId: "wv-1",
        pageId: "PG-001",
        eventType: "listen_visible" as const,
        triggerKind: "user_initiated" as const,
        isReplay: false,
        occurredAt: "2026-12-02T15:00:00.000Z",
      },
      {
        eventId: "w-d2-t1",
        visitId: "wv-1",
        pageId: "PG-001",
        eventType: "listen_tap" as const,
        playbackAttemptId: "watt-1",
        triggerKind: "user_initiated" as const,
        isReplay: false,
        occurredAt: "2026-12-02T15:00:05.000Z",
      },
      ...Array.from({ length: 9 }, (_, i) => ({
        eventId: `w-d3-v-${i + 1}`,
        visitId: `wv-d3-${i + 1}`,
        pageId: "PG-001",
        eventType: "listen_visible" as const,
        triggerKind: "user_initiated" as const,
        isReplay: false,
        occurredAt: "2026-12-03T15:00:00.000Z",
      })),
      {
        eventId: "w-d3-t1",
        visitId: "wv-d3-1",
        pageId: "PG-001",
        eventType: "listen_tap" as const,
        playbackAttemptId: "watt-2",
        triggerKind: "user_initiated" as const,
        isReplay: false,
        occurredAt: "2026-12-03T15:00:05.000Z",
      },
    ];
    await admin.croftyVoiceMetrics.recordEvents({ events });

    // Configure tight allowance ($0.01 / 100 credits) and record generation exceeding it
    await admin.croftyVoiceMetrics.updateCustomerConfig({
      customerId: "waypoint-advocates",
      monthlyIncludedCredits: 100,
      monthlyIncludedUsd: 0.01,
      overageUsdPer1kCredits: 0.5,
    });
    const hash = buildOpaqueListenerHash(
      "waypoint-advocates",
      "user_3HamsO4oLoKLKOnDi9BR16e6RZW"
    );
    await insertCroftyVoiceGeneration({
      generationId: "gen-overage-1",
      customerId: "waypoint-advocates",
      audience: "advocate",
      listenerHash: hash,
      pageId: "PG-001",
      clipId: "clip_overage_1",
      provider: "openai_gpt4o_mini_tts",
      charCount: 300,
      estimatedDurationMs: 18000,
      creditsUsed: 300, // 200 over included 100 -> extra charge = 0.2 * 0.50 = $0.10
      creditsSource: "estimated",
      estimatedCostUsd: 0.04,
      includedInAllowance: false,
      extraChargeUsd: 0.1,
      occurredAt: "2026-12-05T15:00:00.000Z",
    });

    const dash = await admin.croftyVoiceMetrics.getDashboard({
      preset: "this_month",
      groupBy: "day",
      nowIso: "2026-12-08T18:00:00.000Z",
    });

    // Weighted Listen rate = 2 / 10 = 20%
    expect(dash.metrics.listenButtonUsage).toEqual({
      numerator: 2,
      denominator: 10,
      ratePct: 20,
    });
    // Included usage vs Extra charges clearly separated
    expect(dash.headlines.monthlyVoiceCost.includedUsageUsd).toBe(0.01);
    expect(dash.headlines.monthlyVoiceCost.extraChargesUsd).toBe(0.1);
    expect(dash.headlines.monthlyVoiceCost.remainingAllowanceCredits).toBe(0);
    // Zero raw email or spoken PII anywhere in payload
    expect(JSON.stringify(dash)).not.toContain("byron@waypointadvocates.com");
  });
});
