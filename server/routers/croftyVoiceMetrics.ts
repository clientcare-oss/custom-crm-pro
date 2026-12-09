/**
 * Crofty Voice Usage tRPC Router (`trpc.croftyVoiceMetrics.*`)
 *
 * Security & tenant boundary rules:
 *  - `recordEvents`: authenticated CRM staff & Parent Portal viewers can record voice
 *    and task completion events; audience ("parent" vs "advocate"), customerId, and
 *    opaque listenerHash are ALWAYS derived server-side from `ctx.user`.
 *  - `getDashboard` / `exportReport` / `updateCustomerConfig`:
 *      * Client/parent users (`role === "client"`) are strictly FORBIDDEN.
 *      * Authorized Waypoint platform staff (`hasAdminAccess` / `isProtectedOwner` /
 *        `role === "admin"` on default platform customer) can view cross-customer data
 *        or filter by any customer.
 *      * Customer-scoped staff (white-label tenant users) are locked server-side to
 *        their own `customerId`; requesting another customer returns FORBIDDEN.
 *  - Local-Only protection: when `local_only_ai` is active and the customer config
 *    has `allowAnalyticsExportInLocalOnly === false`, `exportReport` fails closed.
 */

import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { router, publicProcedure, staffProcedure } from "../_core/trpc";
import type { AuthenticatedUser } from "../_core/context";
import { getDb } from "../db";
import { portalSessions } from "../../drizzle/schema";
import { eq } from "drizzle-orm";
import { getRreAiPolicyConfig } from "../services/aiGateway/policyStore";
import {
  buildOpaqueListenerHash,
  DEFAULT_CUSTOMER_ID,
  insertCroftyVoiceEvents,
  listCroftyCustomerConfigs,
  queryCroftyVoiceEvents,
  queryCroftyVoiceGenerations,
  upsertCroftyCustomerConfig,
  type CroftyVoiceAudience,
  type CroftyVoiceEventRecord,
} from "../services/croftyVoiceMetricsStore";
import { buildCroftyVoiceDashboard } from "../services/croftyVoiceMetricsAnalytics";

export function resolveVoiceCustomerId(user: AuthenticatedUser): string {
  const ext = user as AuthenticatedUser & {
    customerId?: string | null;
    tenantId?: string | null;
    organizationId?: string | number | null;
  };
  const raw = ext.customerId || ext.tenantId || ext.organizationId;
  if (raw != null && String(raw).trim() && String(raw).trim() !== "default" && String(raw).trim() !== "1") {
    return String(raw).trim();
  }
  return DEFAULT_CUSTOMER_ID;
}

export function resolveVoiceAudience(user: AuthenticatedUser): CroftyVoiceAudience {
  return user.role === "client" || user.isStaff === false ? "parent" : "advocate";
}

export function canUserViewAllVoiceCustomers(user: AuthenticatedUser): boolean {
  const cid = resolveVoiceCustomerId(user);
  if (cid !== DEFAULT_CUSTOMER_ID) return false;
  if (user.role === "client") return false;
  return Boolean(
    user.isProtectedOwner || user.hasAdminAccess || user.role === "admin"
  );
}

function assertStaffMetricsAccess(user: AuthenticatedUser): {
  ownCustomerId: string;
  canViewAllCustomers: boolean;
} {
  if (user.role === "client" || user.isStaff === false) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Parent/client users cannot access Crofty voice analytics.",
    });
  }
  return {
    ownCustomerId: resolveVoiceCustomerId(user),
    canViewAllCustomers: canUserViewAllVoiceCustomers(user),
  };
}

function resolveAuthorizedCustomerScope(
  user: AuthenticatedUser,
  requestedCustomerId?: string
): { scopedCustomerId: string; canViewAllCustomers: boolean } {
  const { ownCustomerId, canViewAllCustomers } = assertStaffMetricsAccess(user);
  const req = requestedCustomerId?.trim();

  if (!canViewAllCustomers) {
    if (req && req !== "all" && req !== ownCustomerId) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "Access denied: you may only view Crofty voice metrics for your own customer workspace.",
      });
    }
    return { scopedCustomerId: ownCustomerId, canViewAllCustomers: false };
  }

  return {
    scopedCustomerId: req || "all",
    canViewAllCustomers: true,
  };
}

const singleEventInputSchema = z.object({
  eventId: z.string().min(4).max(120),
  visitId: z.string().min(2).max(120),
  pageId: z.string().min(2).max(40),
  eventType: z.enum([
    "listen_visible",
    "listen_tap",
    "playback_start",
    "playback_progress",
    "playback_end",
    "playback_failed",
    "playback_abandoned",
    "playback_unknown",
    "task_completed",
  ]),
  playbackAttemptId: z.string().max(120).nullable().optional(),
  clipId: z.string().max(120).nullable().optional(),
  instructionKey: z.string().max(120).nullable().optional(),
  instructionLabel: z.string().max(96).nullable().optional(),
  taskId: z.string().max(120).nullable().optional(),
  sourceKind: z.enum(["saved", "newly_generated"]).nullable().optional(),
  triggerKind: z.enum(["user_initiated", "automatic"]).default("user_initiated"),
  isReplay: z.boolean().default(false),
  latencyMs: z.number().int().min(0).max(300000).nullable().optional(),
  audioDurationMs: z.number().int().min(0).max(3600000).nullable().optional(),
  heardMs: z.number().int().min(0).max(3600000).nullable().optional(),
  heardPct: z.number().min(0).max(100).nullable().optional(),
  stopPointPct: z.number().min(0).max(100).nullable().optional(),
  promptLengthBucket: z.enum(["short_prompt", "longer_explanation"]).nullable().optional(),
  outcome: z
    .enum(["completed", "stopped", "failed", "abandoned", "unknown"])
    .nullable()
    .optional(),
  failureCode: z.string().max(80).nullable().optional(),
  provider: z.string().max(60).nullable().optional(),
  occurredAt: z.string().max(64).optional(),
});

const dashboardQuerySchema = z.object({
  preset: z
    .enum([
      "today",
      "last_7_days",
      "this_week",
      "last_30_days",
      "this_month",
      "last_month",
      "this_year",
      "custom",
    ])
    .default("this_month"),
  groupBy: z.enum(["day", "week", "month"]).default("day"),
  customStartDate: z.string().max(16).optional(),
  customEndDate: z.string().max(16).optional(),
  compareWithPrevious: z.boolean().default(true),
  audience: z.enum(["all", "parent", "advocate"]).default("all"),
  customerId: z.string().max(80).default("all"),
  pageId: z.string().max(40).default("all"),
  nowIso: z.string().max(64).optional(), // optional deterministic clock for testing
});

export const croftyVoiceMetricsRouter = router({
  /**
   * Records a batch of idempotent Crofty voice & task-completion events.
   * Supports BOTH authenticated CRM/Clerk users (`ctx.user`) AND email-link Parent Portal
   * visitors (`portal_session` cookie / `x-portal-token` header).
   * Audience, customerId, and opaque listenerHash are computed strictly on the server.
   */
  recordEvents: publicProcedure
    .input(
      z.object({
        events: z.array(singleEventInputSchema).min(1).max(50),
      })
    )
    .mutation(async ({ ctx, input }) => {
      let customerId = DEFAULT_CUSTOMER_ID;
      let audience: CroftyVoiceAudience = "parent";
      let subject = "";

      if (ctx.user) {
        const { resolveStaffAccess } = await import("../_core/staffAccess");
        const staff = await resolveStaffAccess(ctx.user);
        customerId = resolveVoiceCustomerId(ctx.user);
        audience = staff.isStaff && staff.accountStatus !== "inactive" ? "advocate" : "parent";
        subject = ctx.user.openId || `uid:${ctx.user.id}`;
      } else {
        // Check portal_session cookie or x-portal-token header for email-link Parent Portal visitors
        const reqAny = ctx.req as any;
        const cookieHeader =
          typeof reqAny?.headers?.get === "function"
            ? reqAny.headers.get("cookie")
            : reqAny?.headers?.cookie;
        const cookieToken =
          reqAny?.cookies?.portal_session ||
          (typeof cookieHeader === "string"
            ? cookieHeader.match(/portal_session=([^;]+)/)?.[1]
            : undefined);
        const headerToken =
          typeof reqAny?.headers?.get === "function"
            ? reqAny.headers.get("x-portal-token")
            : reqAny?.headers?.["x-portal-token"];
        const token = cookieToken || headerToken;
        if (!token) {
          throw new TRPCError({ code: "UNAUTHORIZED", message: "Authentication required to record voice events." });
        }
        const conn = await getDb();
        if (!conn) {
          throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
        }
        const [session] = await conn
          .select()
          .from(portalSessions)
          .where(eq(portalSessions.token, String(token)))
          .limit(1);
        if (!session || session.expiresAt < new Date()) {
          throw new TRPCError({ code: "UNAUTHORIZED", message: "Invalid or expired portal session." });
        }
        audience = "parent";
        customerId = DEFAULT_CUSTOMER_ID;
        subject = `portal_contact:${session.contactId}`;
      }

      const listenerHash = buildOpaqueListenerHash(customerId, subject);
      const nowIso = new Date().toISOString();

      const records: CroftyVoiceEventRecord[] = input.events.map((ev) => ({
        eventId: ev.eventId,
        customerId,
        audience,
        listenerHash,
        visitId: ev.visitId,
        pageId: ev.pageId,
        eventType: ev.eventType,
        playbackAttemptId: ev.playbackAttemptId ?? null,
        clipId: ev.clipId ?? null,
        instructionKey: ev.instructionKey ?? null,
        instructionLabel: ev.instructionLabel ?? null,
        taskId: ev.taskId ?? null,
        sourceKind: ev.sourceKind ?? null,
        triggerKind: ev.triggerKind,
        isReplay: ev.isReplay,
        latencyMs: ev.latencyMs ?? null,
        audioDurationMs: ev.audioDurationMs ?? null,
        heardMs: ev.heardMs ?? null,
        heardPct: ev.heardPct ?? null,
        stopPointPct: ev.stopPointPct ?? null,
        promptLengthBucket: ev.promptLengthBucket ?? null,
        outcome: ev.outcome ?? null,
        failureCode: ev.failureCode ?? null,
        provider: ev.provider ?? null,
        occurredAt:
          ev.occurredAt && !Number.isNaN(Date.parse(ev.occurredAt))
            ? new Date(ev.occurredAt).toISOString()
            : nowIso,
      }));

      return await insertCroftyVoiceEvents(records);
    }),

  /**
   * Main PG-042 Crofty Voice Usage dashboard query returning all 11 metrics,
   * 4 headline cards, billing-cycle cost, Parents vs Advocates breakdown, and trend series.
   */
  getDashboard: staffProcedure
    .input(dashboardQuerySchema.optional())
    .query(async ({ ctx, input }) => {
      const req = input ?? {
        preset: "this_month" as const,
        groupBy: "day" as const,
        compareWithPrevious: true,
        audience: "all" as const,
        customerId: "all",
        pageId: "all",
      };

      const { scopedCustomerId, canViewAllCustomers } = resolveAuthorizedCustomerScope(
        ctx.user,
        req.customerId
      );

      const [allEvents, allGenerations, customerConfigs, aiPolicy] = await Promise.all([
        queryCroftyVoiceEvents({ customerId: scopedCustomerId }),
        queryCroftyVoiceGenerations({ customerId: scopedCustomerId }),
        listCroftyCustomerConfigs(),
        getRreAiPolicyConfig().catch(() => null),
      ]);

      const localOnlyModeActive = aiPolicy?.aiRoutingMode === "local_only_ai";
      const now =
        req.nowIso && !Number.isNaN(Date.parse(req.nowIso))
          ? new Date(req.nowIso)
          : new Date();

      return buildCroftyVoiceDashboard({
        allEvents,
        allGenerations,
        customerConfigs,
        scopedCustomerId,
        canViewAllCustomers,
        audience: req.audience,
        pageId: req.pageId,
        preset: req.preset,
        groupBy: req.groupBy,
        customStartDate: req.customStartDate,
        customEndDate: req.customEndDate,
        compareWithPrevious: req.compareWithPrevious,
        localOnlyModeActive,
        now,
      });
    }),

  /**
   * Export Crofty Voice Usage summary as CSV (enforces Local-Only export protection!).
   */
  exportReport: staffProcedure
    .input(dashboardQuerySchema.optional())
    .query(async ({ ctx, input }) => {
      const req = input ?? {
        preset: "this_month" as const,
        groupBy: "day" as const,
        compareWithPrevious: true,
        audience: "all" as const,
        customerId: "all",
        pageId: "all",
      };

      const { scopedCustomerId, canViewAllCustomers } = resolveAuthorizedCustomerScope(
        ctx.user,
        req.customerId
      );

      const [allEvents, allGenerations, customerConfigs, aiPolicy] = await Promise.all([
        queryCroftyVoiceEvents({ customerId: scopedCustomerId }),
        queryCroftyVoiceGenerations({ customerId: scopedCustomerId }),
        listCroftyCustomerConfigs(),
        getRreAiPolicyConfig().catch(() => null),
      ]);

      const localOnlyModeActive = aiPolicy?.aiRoutingMode === "local_only_ai";
      const dashboard = buildCroftyVoiceDashboard({
        allEvents,
        allGenerations,
        customerConfigs,
        scopedCustomerId,
        canViewAllCustomers,
        audience: req.audience,
        pageId: req.pageId,
        preset: req.preset,
        groupBy: req.groupBy,
        customStartDate: req.customStartDate,
        customEndDate: req.customEndDate,
        compareWithPrevious: req.compareWithPrevious,
        localOnlyModeActive,
      });

      if (!dashboard.exportPermitted) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message:
            "Analytics export is blocked under Local-Only AI policy unless explicitly permitted by workspace configuration.",
        });
      }

      const lines = [
        ["Crofty Voice Usage Report (PG-042)"],
        ["Activity Range", dashboard.range.displayRange, dashboard.range.timezone],
        ["Billing Cycle", dashboard.billingCycle.displayRange],
        ["Audience", dashboard.filters.audience],
        ["Customer Scope", dashboard.filters.customerId],
        [],
        ["Metric", "Value", "Counts"],
        [
          "Listen-button usage",
          dashboard.metrics.listenButtonUsage.ratePct != null
            ? `${dashboard.metrics.listenButtonUsage.ratePct}%`
            : "No eligible visits",
          `${dashboard.metrics.listenButtonUsage.numerator} of ${dashboard.metrics.listenButtonUsage.denominator}`,
        ],
        [
          "User-initiated playbacks",
          String(dashboard.metrics.totalPlaybacks.userInitiated),
          `Saved: ${dashboard.metrics.totalPlaybacks.savedClips} / New: ${dashboard.metrics.totalPlaybacks.newlyGenerated} / Automatic: ${dashboard.metrics.totalPlaybacks.automaticGreetings}`,
        ],
        [
          "New voice generations",
          String(dashboard.metrics.newGenerations.count),
          "Activity range only",
        ],
        [
          "Repeat listeners",
          dashboard.metrics.repeatListeners.ratePct != null
            ? `${dashboard.metrics.repeatListeners.ratePct}%`
            : "No eligible visits",
          `${dashboard.metrics.repeatListeners.numerator} of ${dashboard.metrics.repeatListeners.denominator}`,
        ],
        [
          "Task completion after listening",
          dashboard.metrics.taskCompletion.withListening.ratePct != null
            ? `${dashboard.metrics.taskCompletion.withListening.ratePct}%`
            : "No eligible visits",
          `${dashboard.metrics.taskCompletion.withListening.numerator} of ${dashboard.metrics.taskCompletion.withListening.denominator}`,
        ],
        [
          "Monthly voice cost (billing cycle)",
          `$${dashboard.headlines.monthlyVoiceCost.estimatedCostUsd.toFixed(4)}`,
          `Credits: ${dashboard.headlines.monthlyVoiceCost.totalCreditsUsed} (${dashboard.headlines.monthlyVoiceCost.creditsSource})`,
        ],
      ];

      return {
        filename: `crofty_voice_usage_${dashboard.range.startDateLabel}_${dashboard.range.endDateLabel}.csv`,
        csv: lines
          .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
          .join("\n"),
      };
    }),

  /**
   * Configure customer billing-cycle allowance, timezone, or Local-Only export permission.
   */
  updateCustomerConfig: staffProcedure
    .input(
      z.object({
        customerId: z.string().min(1).max(80).optional(),
        customerName: z.string().min(1).max(120).optional(),
        timezone: z.string().min(3).max(64).optional(),
        weekStartDay: z.number().int().min(0).max(6).optional(),
        billingCycleAnchorDay: z.number().int().min(1).max(28).optional(),
        monthlyIncludedCredits: z.number().min(0).max(100000000).optional(),
        monthlyIncludedUsd: z.number().min(0).max(100000).optional(),
        overageUsdPer1kCredits: z.number().min(0).max(100).optional(),
        allowAnalyticsExportInLocalOnly: z.boolean().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const { scopedCustomerId } = resolveAuthorizedCustomerScope(ctx.user, input.customerId);
      const targetId =
        scopedCustomerId === "all"
          ? input.customerId || DEFAULT_CUSTOMER_ID
          : scopedCustomerId;
      return await upsertCroftyCustomerConfig({
        ...input,
        customerId: targetId,
      });
    }),
});
