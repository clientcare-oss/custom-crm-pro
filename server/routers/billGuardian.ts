import { z } from "zod";
import * as db from "../db";
import { TRPCError } from "@trpc/server";
import { router, protectedProcedure } from "../_core/trpc";
import {
  buildResolutionSummary,
  computeMonthlyBillGuardianState,
  formatMonthKey,
  getLocalTodayIso,
  parseMoneyCents,
  formatMoneyDecimalString,
  runDeterministicBillMatching,
  type BillingIssueType,
  type BillingResolutionCode,
} from "../../shared/billGuardianMath";
import {
  bgVitestMemory,
  createManualIssue,
  isBillGuardianVitestMemoryMode,
  listManualIssuesForMonth,
  listReviewDecisionsForMonth,
  undoReviewDecision,
  upsertReviewDecision,
} from "../db/billGuardianReviews";

function parseCsvTransactionDate(raw: string): Date {
  const trimmed = String(raw || "").trim();
  const iso = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) {
    const y = Number(iso[1]);
    const m = Number(iso[2]);
    const d = Number(iso[3]);
    return new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  }
  const us = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (us) {
    const m = Number(us[1]);
    const d = Number(us[2]);
    let y = Number(us[3]);
    if (y < 100) y += 2000;
    return new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  }
  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) return parsed;
  return new Date();
}

const issueTypeEnum = z.enum([
  "price_increase",
  "duplicate",
  "needs_review",
  "past_due",
  "manual_issue",
]);

const resolutionCodeEnum = z.enum([
  "accept_increase",
  "one_time_charge",
  "dispute_vendor",
  "duplicate_error",
  "paid_elsewhere",
  "rescheduled_waived",
  "confirmed_resolved",
]);

export const billGuardianRouter = router({
  // ── Accounts ────────────────────────────────────────────────────────────────
  listAccounts: protectedProcedure.query(async ({ ctx }) => {
    if (isBillGuardianVitestMemoryMode()) {
      return Array.from(bgVitestMemory.accounts.values())
        .filter((a) => a.ownerId === ctx.user.id)
        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    }
    const { billGuardianAccounts: bga } = await import("../../drizzle/schema");
    const { eq: geq } = await import("drizzle-orm");
    const dbConn = await db.getDb();
    if (!dbConn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
    return dbConn
      .select()
      .from(bga)
      .where(geq(bga.ownerId, ctx.user.id))
      .orderBy(bga.createdAt);
  }),

  addAccount: protectedProcedure
    .input(
      z.object({
        bankName: z.string().min(1),
        accountName: z.string().min(1),
        accountType: z.string().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      if (isBillGuardianVitestMemoryMode()) {
        const id = bgVitestMemory.nextAccountId();
        bgVitestMemory.accounts.set(id, {
          id,
          ownerId: ctx.user.id,
          bankName: input.bankName,
          accountName: input.accountName,
          accountType: input.accountType || "checking",
          createdAt: new Date(),
        });
        return { ok: true, id };
      }
      const { billGuardianAccounts: bga } = await import("../../drizzle/schema");
      const dbConn = await db.getDb();
      if (!dbConn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      await dbConn.insert(bga).values({
        ownerId: ctx.user.id,
        bankName: input.bankName,
        accountName: input.accountName,
        accountType: input.accountType || "checking",
      });
      return { ok: true };
    }),

  deleteAccount: protectedProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      if (isBillGuardianVitestMemoryMode()) {
        const acc = bgVitestMemory.accounts.get(input.id);
        if (acc && acc.ownerId === ctx.user.id) {
          bgVitestMemory.accounts.delete(input.id);
        }
        return { ok: true };
      }
      const { billGuardianAccounts: bga } = await import("../../drizzle/schema");
      const { eq: geq, and: gand } = await import("drizzle-orm");
      const dbConn = await db.getDb();
      if (!dbConn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      await dbConn
        .delete(bga)
        .where(gand(geq(bga.id, input.id), geq(bga.ownerId, ctx.user.id)));
      return { ok: true };
    }),

  // ── Bills ───────────────────────────────────────────────────────────────────
  listBills: protectedProcedure.query(async ({ ctx }) => {
    if (isBillGuardianVitestMemoryMode()) {
      return Array.from(bgVitestMemory.bills.values())
        .filter((b) => b.ownerId === ctx.user.id)
        .sort((a, b) => a.dueDay - b.dueDay);
    }
    const { billGuardianBills: bgb } = await import("../../drizzle/schema");
    const { eq: beq } = await import("drizzle-orm");
    const dbConn = await db.getDb();
    if (!dbConn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
    return dbConn
      .select()
      .from(bgb)
      .where(beq(bgb.ownerId, ctx.user.id))
      .orderBy(bgb.dueDay);
  }),

  createBill: protectedProcedure
    .input(
      z.object({
        vendorName: z.string().min(1),
        vendorAliases: z.array(z.string()).optional(),
        expectedAmount: z.string(),
        dueDay: z.number().min(1).max(31),
        frequency: z.enum(["monthly", "quarterly", "annual", "weekly"]).default("monthly"),
        category: z.string().default("General"),
        autopay: z.boolean().default(false),
        priority: z.enum(["critical", "high", "medium", "low"]).default("medium"),
        notes: z.string().optional(),
        paymentLink: z.string().optional(),
        paymentLinkNote: z.string().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      if (isBillGuardianVitestMemoryMode()) {
        const id = bgVitestMemory.nextBillId();
        bgVitestMemory.bills.set(id, {
          id,
          ownerId: ctx.user.id,
          vendorName: input.vendorName,
          vendorAliases: input.vendorAliases ? JSON.stringify(input.vendorAliases) : null,
          expectedAmount: formatMoneyDecimalString(parseMoneyCents(input.expectedAmount)),
          dueDay: input.dueDay,
          frequency: input.frequency,
          category: input.category,
          autopay: input.autopay,
          priority: input.priority,
          notes: input.notes ?? null,
          paymentLink: input.paymentLink ?? null,
          paymentLinkNote: input.paymentLinkNote ?? null,
          manuallyPaid: false,
          paymentStatus: "unpaid",
          isActive: true,
          createdAt: new Date(),
        });
        return { ok: true, id };
      }
      const { billGuardianBills: bgb } = await import("../../drizzle/schema");
      const dbConn = await db.getDb();
      if (!dbConn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const { vendorAliases, ...rest } = input;
      await dbConn.insert(bgb).values({
        ...rest,
        expectedAmount: rest.expectedAmount,
        ownerId: ctx.user.id,
        vendorAliases: vendorAliases ? JSON.stringify(vendorAliases) : null,
      });
      return { ok: true };
    }),

  updateBill: protectedProcedure
    .input(
      z.object({
        id: z.number(),
        vendorName: z.string().optional(),
        vendorAliases: z.array(z.string()).optional(),
        expectedAmount: z.string().optional(),
        dueDay: z.number().min(1).max(31).optional(),
        frequency: z.enum(["monthly", "quarterly", "annual", "weekly"]).optional(),
        category: z.string().optional(),
        autopay: z.boolean().optional(),
        priority: z.enum(["critical", "high", "medium", "low"]).optional(),
        notes: z.string().optional(),
        paymentLink: z.string().optional(),
        paymentLinkNote: z.string().optional(),
        manuallyPaid: z.boolean().optional(),
        paymentStatus: z.enum(["unpaid", "paid", "autopay_on", "disputed", "skipped"]).optional(),
        isActive: z.boolean().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      if (isBillGuardianVitestMemoryMode()) {
        const existing = bgVitestMemory.bills.get(input.id);
        if (existing && existing.ownerId === ctx.user.id) {
          const { id: _id, vendorAliases, ...rest } = input;
          bgVitestMemory.bills.set(input.id, {
            ...existing,
            ...rest,
            expectedAmount:
              rest.expectedAmount !== undefined
                ? formatMoneyDecimalString(parseMoneyCents(rest.expectedAmount))
                : existing.expectedAmount,
            vendorAliases:
              vendorAliases !== undefined
                ? JSON.stringify(vendorAliases)
                : existing.vendorAliases,
          });
        }
        return { ok: true };
      }
      const { billGuardianBills: bgb } = await import("../../drizzle/schema");
      const { eq: beq, and: band } = await import("drizzle-orm");
      const dbConn = await db.getDb();
      if (!dbConn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const { id, vendorAliases, ...rest } = input;
      const updateData: Record<string, any> = { ...rest };
      if (vendorAliases !== undefined) updateData.vendorAliases = JSON.stringify(vendorAliases);
      await dbConn
        .update(bgb)
        .set(updateData)
        .where(band(beq(bgb.id, id), beq(bgb.ownerId, ctx.user.id)));
      return { ok: true };
    }),

  deleteBill: protectedProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      if (isBillGuardianVitestMemoryMode()) {
        const existing = bgVitestMemory.bills.get(input.id);
        if (existing && existing.ownerId === ctx.user.id) {
          bgVitestMemory.bills.delete(input.id);
        }
        return { ok: true };
      }
      const { billGuardianBills: bgb } = await import("../../drizzle/schema");
      const { eq: beq, and: band } = await import("drizzle-orm");
      const dbConn = await db.getDb();
      if (!dbConn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      await dbConn
        .delete(bgb)
        .where(band(beq(bgb.id, input.id), beq(bgb.ownerId, ctx.user.id)));
      return { ok: true };
    }),

  // ── Transactions ────────────────────────────────────────────────────────────
  listTransactions: protectedProcedure
    .input(
      z
        .object({
          bankAccountId: z.number().optional(),
          matchStatus: z.string().optional(),
        })
        .optional()
    )
    .query(async ({ ctx, input }) => {
      if (isBillGuardianVitestMemoryMode()) {
        return Array.from(bgVitestMemory.transactions.values())
          .filter((t) => {
            if (t.ownerId !== ctx.user.id) return false;
            if (input?.bankAccountId && t.bankAccountId !== input.bankAccountId) return false;
            if (input?.matchStatus && t.matchStatus !== input.matchStatus) return false;
            return true;
          })
          .sort((a, b) => b.transactionDate.getTime() - a.transactionDate.getTime())
          .slice(0, 500);
      }
      const { billGuardianTransactions: bgt } = await import("../../drizzle/schema");
      const { eq: teq, and: tand, desc: tdesc } = await import("drizzle-orm");
      const dbConn = await db.getDb();
      if (!dbConn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const conditions: any[] = [teq(bgt.ownerId, ctx.user.id)];
      if (input?.bankAccountId) conditions.push(teq(bgt.bankAccountId, input.bankAccountId));
      return dbConn
        .select()
        .from(bgt)
        .where(tand(...conditions))
        .orderBy(tdesc(bgt.transactionDate))
        .limit(500);
    }),

  importTransactions: protectedProcedure
    .input(
      z.object({
        transactions: z.array(
          z.object({
            description: z.string(),
            amount: z.string(),
            transactionDate: z.string(),
            category: z.string().optional(),
            bankAccountId: z.number().optional(),
            externalId: z.string().optional(),
          })
        ),
      })
    )
    .mutation(async ({ ctx, input }) => {
      if (isBillGuardianVitestMemoryMode()) {
        const createdIds: number[] = [];
        for (const t of input.transactions) {
          const id = bgVitestMemory.nextTxId();
          bgVitestMemory.transactions.set(id, {
            id,
            ownerId: ctx.user.id,
            description: t.description,
            amount: formatMoneyDecimalString(parseMoneyCents(t.amount)),
            transactionDate: parseCsvTransactionDate(t.transactionDate),
            category: t.category ?? null,
            bankAccountId: t.bankAccountId ?? null,
            externalId: t.externalId ?? null,
            matchedBillId: null,
            matchStatus: "unmatched",
            matchConfidence: 0,
            matchNotes: null,
            isManuallyVerified: false,
            createdAt: new Date(),
          });
          createdIds.push(id);
        }
        return { ok: true, count: createdIds.length, ids: createdIds };
      }
      const { billGuardianTransactions: bgt } = await import("../../drizzle/schema");
      const dbConn = await db.getDb();
      if (!dbConn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const rows = input.transactions.map((t) => ({
        ownerId: ctx.user.id,
        description: t.description,
        amount: t.amount.toString(),
        transactionDate: parseCsvTransactionDate(t.transactionDate),
        category: t.category,
        bankAccountId: t.bankAccountId,
        externalId: t.externalId,
        matchStatus: "unmatched" as const,
      }));
      await dbConn.insert(bgt).values(rows);
      return { ok: true, count: rows.length };
    }),

  deleteTransaction: protectedProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      if (isBillGuardianVitestMemoryMode()) {
        const tx = bgVitestMemory.transactions.get(input.id);
        if (tx && tx.ownerId === ctx.user.id) {
          bgVitestMemory.transactions.delete(input.id);
        }
        return { ok: true };
      }
      const { billGuardianTransactions: bgt } = await import("../../drizzle/schema");
      const { eq: teq, and: tand } = await import("drizzle-orm");
      const dbConn = await db.getDb();
      if (!dbConn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      await dbConn
        .delete(bgt)
        .where(tand(teq(bgt.id, input.id), teq(bgt.ownerId, ctx.user.id)));
      return { ok: true };
    }),

  overrideMatch: protectedProcedure
    .input(
      z.object({
        transactionId: z.number(),
        billId: z.number().optional(),
        matchStatus: z.enum([
          "matched",
          "duplicate",
          "increased",
          "needs_review",
          "ignored",
          "unmatched",
        ]),
        matchNotes: z.string().optional(),
        isManuallyVerified: z.boolean().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      if (isBillGuardianVitestMemoryMode()) {
        const tx = bgVitestMemory.transactions.get(input.transactionId);
        if (tx && tx.ownerId === ctx.user.id) {
          bgVitestMemory.transactions.set(input.transactionId, {
            ...tx,
            matchedBillId: input.billId ?? null,
            matchStatus: input.matchStatus,
            matchNotes: input.matchNotes ?? tx.matchNotes,
            isManuallyVerified: input.isManuallyVerified ?? true,
            matchConfidence: 100,
          });
        }
        return { ok: true };
      }
      const { billGuardianTransactions: bgt } = await import("../../drizzle/schema");
      const { eq: teq, and: tand } = await import("drizzle-orm");
      const dbConn = await db.getDb();
      if (!dbConn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      await dbConn
        .update(bgt)
        .set({
          matchedBillId: input.billId ?? null,
          matchStatus: input.matchStatus,
          matchNotes: input.matchNotes,
          isManuallyVerified: input.isManuallyVerified ?? true,
          matchConfidence: 100,
        })
        .where(tand(teq(bgt.id, input.transactionId), teq(bgt.ownerId, ctx.user.id)));
      return { ok: true };
    }),

  // ── Deterministic + AI Matching Engine ──────────────────────────────────────
  runMatching: protectedProcedure.mutation(async ({ ctx }) => {
    const validStatuses = [
      "matched",
      "duplicate",
      "increased",
      "needs_review",
      "unmatched",
      "ignored",
    ];

    if (isBillGuardianVitestMemoryMode()) {
      const bills = Array.from(bgVitestMemory.bills.values()).filter(
        (b) => b.ownerId === ctx.user.id && b.isActive
      );
      const transactions = Array.from(bgVitestMemory.transactions.values()).filter(
        (t) => t.ownerId === ctx.user.id
      );
      if (bills.length === 0 || transactions.length === 0) {
        return { ok: true, matched: 0, total: 0 };
      }
      const deterministic = runDeterministicBillMatching(bills, transactions);
      let matchedCount = 0;
      for (const m of deterministic) {
        const existing = bgVitestMemory.transactions.get(m.transactionId);
        if (!existing || existing.ownerId !== ctx.user.id || existing.isManuallyVerified) continue;
        if (m.matchStatus === "matched" || m.matchStatus === "increased" || m.matchStatus === "duplicate") {
          matchedCount++;
        }
        bgVitestMemory.transactions.set(m.transactionId, {
          ...existing,
          matchedBillId: m.billId,
          matchStatus: m.matchStatus,
          matchConfidence: m.confidence,
          matchNotes: m.notes,
        });
      }
      return { ok: true, matched: matchedCount, total: deterministic.length };
    }

    const { billGuardianBills: bgb, billGuardianTransactions: bgt } = await import(
      "../../drizzle/schema"
    );
    const { eq: meq, and: mand, desc: mdesc } = await import("drizzle-orm");
    const dbConn = await db.getDb();
    if (!dbConn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

    const bills = await dbConn
      .select()
      .from(bgb)
      .where(mand(meq(bgb.ownerId, ctx.user.id), meq(bgb.isActive, true)));
    const transactions = await dbConn
      .select()
      .from(bgt)
      .where(meq(bgt.ownerId, ctx.user.id))
      .orderBy(mdesc(bgt.transactionDate))
      .limit(300);

    if (bills.length === 0 || transactions.length === 0) {
      return { ok: true, matched: 0, total: 0 };
    }

    // 1) Run deterministic vendor-alias + fee-increase + duplicate reconciliation first
    const deterministic = runDeterministicBillMatching(bills, transactions);
    const finalMatches = new Map(deterministic.map((m) => [m.transactionId, m]));

    // 2) Optionally ask Cloudflare Workers AI / LLM to resolve any remaining unmatched rows
    const stillUnmatched = transactions.filter((t) => {
      if (t.isManuallyVerified || t.matchStatus === "ignored") return false;
      const d = finalMatches.get(t.id);
      return !d || d.billId === null;
    });

    if (stillUnmatched.length > 0 && stillUnmatched.length <= 60) {
      try {
        const billList = bills
          .map(
            (b) =>
              `ID:${b.id} vendor:"${b.vendorName}" aliases:${b.vendorAliases || "[]"} amount:$${b.expectedAmount} dueDay:${b.dueDay} freq:${b.frequency}`
          )
          .join("\n");
        const txList = stillUnmatched
          .map(
            (t) =>
              `ID:${t.id} desc:"${t.description}" amount:$${t.amount} date:${new Date(t.transactionDate).toISOString().slice(0, 10)}`
          )
          .join("\n");
        const prompt = `You are a financial bill-matching AI. Match bank transactions to expected recurring bills.\n\nEXPECTED BILLS:\n${billList}\n\nBANK TRANSACTIONS:\n${txList}\n\nFor each transaction determine: which bill it matches (if any) using vendor name similarity, amount proximity (within 25%), and date proximity to dueDay. Match status options: matched, duplicate, increased, needs_review, unmatched. Return ONLY JSON: {"matches":[{"transactionId":number,"billId":number|null,"matchStatus":string,"confidence":number,"notes":string}]}`;
        const { invokeLLM } = await import("../_core/llm");
        const response = await invokeLLM({
          messages: [{ role: "user", content: prompt }],
          response_format: {
            type: "json_schema",
            json_schema: {
              name: "bill_matches",
              strict: true,
              schema: {
                type: "object",
                properties: {
                  matches: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        transactionId: { type: "number" },
                        billId: { type: ["number", "null"] },
                        matchStatus: { type: "string" },
                        confidence: { type: "number" },
                        notes: { type: "string" },
                      },
                      required: ["transactionId", "billId", "matchStatus", "confidence", "notes"],
                      additionalProperties: false,
                    },
                  },
                },
                required: ["matches"],
                additionalProperties: false,
              },
            },
          },
        });
        const raw = response?.choices?.[0]?.message?.content as string;
        if (raw) {
          const parsed = JSON.parse(raw);
          const aiMatches = Array.isArray(parsed?.matches) ? parsed.matches : [];
          for (const m of aiMatches) {
            if (!m || typeof m.transactionId !== "number") continue;
            if (m.billId != null || m.matchStatus === "needs_review") {
              finalMatches.set(m.transactionId, {
                transactionId: m.transactionId,
                billId: m.billId ?? null,
                matchStatus: (validStatuses.includes(m.matchStatus)
                  ? m.matchStatus
                  : "needs_review") as any,
                confidence: Math.min(100, Math.max(0, Number(m.confidence) || 75)),
                notes: String(m.notes || "AI matched"),
              });
            }
          }
        }
      } catch {
        // Deterministic results remain authoritative when offline or LLM unavailable
      }
    }

    let matchedCount = 0;
    const txById = new Map<number, (typeof transactions)[number]>(
      transactions.map((t) => [t.id, t])
    );
    await Promise.all(
      Array.from(finalMatches.values()).map(async (m) => {
        const existing = txById.get(m.transactionId);
        if (!existing || existing.isManuallyVerified) return;
        const status = validStatuses.includes(m.matchStatus) ? (m.matchStatus as any) : "needs_review";
        if (status === "matched" || status === "increased" || status === "duplicate") {
          matchedCount++;
        }
        await dbConn
          .update(bgt)
          .set({
            matchedBillId: m.billId ?? null,
            matchStatus: status,
            matchConfidence: Math.min(100, Math.max(0, m.confidence)),
            matchNotes: m.notes,
            isManuallyVerified: false,
          })
          .where(mand(meq(bgt.id, m.transactionId), meq(bgt.ownerId, ctx.user.id)));
      })
    );

    return { ok: true, matched: matchedCount, total: finalMatches.size };
  }),

  // ── Monthly Mechanical Dashboard Workspace ──────────────────────────────────
  getMonthlyWorkspace: protectedProcedure
    .input(
      z
        .object({
          year: z.number().int().min(2000).max(2100).optional(),
          month: z.number().int().min(1).max(12).optional(),
          todayIso: z
            .string()
            .regex(/^\d{4}-\d{2}-\d{2}$/)
            .optional(),
        })
        .optional()
    )
    .query(async ({ ctx, input }) => {
      const now = new Date();
      const todayIso = input?.todayIso || getLocalTodayIso(now);
      const year = input?.year ?? Number(todayIso.slice(0, 4));
      const month = input?.month ?? Number(todayIso.slice(5, 7));
      const monthKey = formatMonthKey(year, month);

      let accounts: any[] = [];
      let bills: any[] = [];
      let transactions: any[] = [];

      if (isBillGuardianVitestMemoryMode()) {
        accounts = Array.from(bgVitestMemory.accounts.values()).filter(
          (a) => a.ownerId === ctx.user.id
        );
        bills = Array.from(bgVitestMemory.bills.values()).filter(
          (b) => b.ownerId === ctx.user.id
        );
        transactions = Array.from(bgVitestMemory.transactions.values()).filter(
          (t) => t.ownerId === ctx.user.id
        );
      } else {
        const {
          billGuardianAccounts: bga,
          billGuardianBills: bgb,
          billGuardianTransactions: bgt,
        } = await import("../../drizzle/schema");
        const { eq: meq, desc: mdesc } = await import("drizzle-orm");
        const dbConn = await db.getDb();
        if (!dbConn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

        [accounts, bills, transactions] = await Promise.all([
          dbConn.select().from(bga).where(meq(bga.ownerId, ctx.user.id)),
          dbConn.select().from(bgb).where(meq(bgb.ownerId, ctx.user.id)).orderBy(bgb.dueDay),
          dbConn
            .select()
            .from(bgt)
            .where(meq(bgt.ownerId, ctx.user.id))
            .orderBy(mdesc(bgt.transactionDate))
            .limit(1000),
        ]);
      }

      const [reviewDecisions, manualIssues] = await Promise.all([
        listReviewDecisionsForMonth(ctx.user.id, monthKey),
        listManualIssuesForMonth(ctx.user.id, monthKey),
      ]);

      return computeMonthlyBillGuardianState({
        year,
        month,
        todayIso,
        bills,
        transactions,
        accounts,
        reviewDecisions,
        manualIssues,
      });
    }),

  // ── Brass Ledger Stamp Review Decision ──────────────────────────────────────
  stampReview: protectedProcedure
    .input(
      z.object({
        monthKey: z.string().regex(/^\d{4}-\d{2}$/),
        issueKey: z.string().min(1).max(200),
        billId: z.number().nullable().optional(),
        transactionId: z.number().nullable().optional(),
        issueType: issueTypeEnum,
        vendorName: z.string().optional(),
        diffCents: z.number().nullable().optional(),
        resolutionCode: resolutionCodeEnum,
        resolutionSummary: z.string().max(400).optional(),
        notes: z.string().max(1000).optional(),
        expectedAmount: z.string().nullable().optional(),
        chargedAmount: z.string().nullable().optional(),
        /** Explicit separate opt-in to update recurring bill's future expected price. Defaults false. */
        updateRecurringExpectedAmount: z.boolean().default(false),
        newExpectedAmount: z.string().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const summary =
        input.resolutionSummary?.trim() ||
        buildResolutionSummary(
          input.resolutionCode as BillingResolutionCode,
          input.vendorName || "this vendor",
          input.diffCents ?? null,
          input.notes
        );

      let priceUpdated = false;
      if (
        input.updateRecurringExpectedAmount === true &&
        input.billId &&
        input.newExpectedAmount &&
        parseMoneyCents(input.newExpectedAmount) > 0
      ) {
        const cleanExpected = formatMoneyDecimalString(parseMoneyCents(input.newExpectedAmount));
        if (isBillGuardianVitestMemoryMode()) {
          const existing = bgVitestMemory.bills.get(input.billId);
          if (existing && existing.ownerId === ctx.user.id) {
            bgVitestMemory.bills.set(input.billId, {
              ...existing,
              expectedAmount: cleanExpected,
            });
            priceUpdated = true;
          }
        } else {
          const { billGuardianBills: bgb } = await import("../../drizzle/schema");
          const { eq: beq, and: band } = await import("drizzle-orm");
          const dbConn = await db.getDb();
          if (!dbConn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
          await dbConn
            .update(bgb)
            .set({ expectedAmount: cleanExpected })
            .where(band(beq(bgb.id, input.billId), beq(bgb.ownerId, ctx.user.id)));
          priceUpdated = true;
        }
      }

      const decision = await upsertReviewDecision({
        ownerId: ctx.user.id,
        monthKey: input.monthKey,
        issueKey: input.issueKey,
        billId: input.billId ?? null,
        transactionId: input.transactionId ?? null,
        issueType: input.issueType as BillingIssueType,
        status: "reviewed",
        resolutionCode: input.resolutionCode as BillingResolutionCode,
        resolutionSummary: summary,
        notes: input.notes?.trim() || null,
        expectedAmount: input.expectedAmount ?? null,
        chargedAmount: input.chargedAmount ?? null,
        priceUpdatedFlag: priceUpdated,
        reviewedBy: ctx.user.id,
      });

      return {
        ok: true,
        decision,
        priceUpdated,
      };
    }),

  markFollowUp: protectedProcedure
    .input(
      z.object({
        monthKey: z.string().regex(/^\d{4}-\d{2}$/),
        issueKey: z.string().min(1).max(200),
        billId: z.number().nullable().optional(),
        transactionId: z.number().nullable().optional(),
        issueType: issueTypeEnum,
        notes: z.string().max(1000).optional(),
        expectedAmount: z.string().nullable().optional(),
        chargedAmount: z.string().nullable().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const decision = await upsertReviewDecision({
        ownerId: ctx.user.id,
        monthKey: input.monthKey,
        issueKey: input.issueKey,
        billId: input.billId ?? null,
        transactionId: input.transactionId ?? null,
        issueType: input.issueType as BillingIssueType,
        status: "follow_up",
        resolutionCode: null,
        resolutionSummary: null,
        notes: input.notes?.trim() || null,
        expectedAmount: input.expectedAmount ?? null,
        chargedAmount: input.chargedAmount ?? null,
        priceUpdatedFlag: false,
        reviewedBy: ctx.user.id,
      });

      return { ok: true, decision };
    }),

  undoReview: protectedProcedure
    .input(
      z.object({
        monthKey: z.string().regex(/^\d{4}-\d{2}$/),
        issueKey: z.string().min(1).max(200),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const decision = await undoReviewDecision(ctx.user.id, input.monthKey, input.issueKey);
      return { ok: true, decision };
    }),

  reportIssue: protectedProcedure
    .input(
      z.object({
        monthKey: z.string().regex(/^\d{4}-\d{2}$/),
        title: z.string().min(2).max(180),
        description: z.string().max(1000).optional(),
        billId: z.number().nullable().optional(),
        transactionId: z.number().nullable().optional(),
        expectedAmount: z.string().nullable().optional(),
        chargedAmount: z.string().nullable().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const created = await createManualIssue({
        ownerId: ctx.user.id,
        monthKey: input.monthKey,
        title: input.title,
        description: input.description ?? null,
        billId: input.billId ?? null,
        transactionId: input.transactionId ?? null,
        expectedAmount: input.expectedAmount ?? null,
        chargedAmount: input.chargedAmount ?? null,
        createdBy: ctx.user.id,
      });
      return { ok: true, issue: created, issueKey: `manual:${created.id}` };
    }),

  // ── Legacy Dashboard (kept backward-compatible for any callers) ─────────────
  getDashboard: protectedProcedure.query(async ({ ctx }) => {
    let bills: any[] = [];
    let transactions: any[] = [];

    if (isBillGuardianVitestMemoryMode()) {
      bills = Array.from(bgVitestMemory.bills.values()).filter(
        (b) => b.ownerId === ctx.user.id && b.isActive
      );
      const since = new Date();
      since.setDate(since.getDate() - 60);
      transactions = Array.from(bgVitestMemory.transactions.values()).filter(
        (t) => t.ownerId === ctx.user.id && t.transactionDate >= since
      );
    } else {
      const { billGuardianBills: bgb, billGuardianTransactions: bgt } = await import(
        "../../drizzle/schema"
      );
      const { eq: deq, and: dand, gte: dgte } = await import("drizzle-orm");
      const dbConn = await db.getDb();
      if (!dbConn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      bills = await dbConn
        .select()
        .from(bgb)
        .where(dand(deq(bgb.ownerId, ctx.user.id), deq(bgb.isActive, true)));
      const since = new Date();
      since.setDate(since.getDate() - 60);
      transactions = await dbConn
        .select()
        .from(bgt)
        .where(dand(deq(bgt.ownerId, ctx.user.id), dgte(bgt.transactionDate, since)));
    }

    const currentDay = new Date().getDate();
    const billStatuses = bills.map((bill) => {
      const matchedTx = transactions.filter(
        (t) => t.matchedBillId === bill.id && t.matchStatus === "matched"
      );
      const duplicateTx = transactions.filter(
        (t) => t.matchedBillId === bill.id && t.matchStatus === "duplicate"
      );
      const increasedTx = transactions.filter(
        (t) => t.matchedBillId === bill.id && t.matchStatus === "increased"
      );
      const daysUntilDue = bill.dueDay - currentDay;
      let status: string;
      if (
        matchedTx.length > 0 ||
        transactions.some((t) => t.matchedBillId === bill.id && t.isManuallyVerified)
      )
        status = "paid";
      else if (duplicateTx.length > 0) status = "duplicate";
      else if (increasedTx.length > 0) status = "increased";
      else if (daysUntilDue >= 0 && daysUntilDue <= 5) status = "due_soon";
      else if (daysUntilDue < 0) status = "missing";
      else status = "upcoming";
      return { bill, status, matchedTx, duplicateTx, increasedTx };
    });
    return {
      bills: billStatuses,
      summary: {
        paid: billStatuses.filter((b) => b.status === "paid").length,
        dueSoon: billStatuses.filter((b) => b.status === "due_soon").length,
        missing: billStatuses.filter((b) => b.status === "missing").length,
        duplicate: billStatuses.filter((b) => b.status === "duplicate").length,
        increased: billStatuses.filter((b) => b.status === "increased").length,
        needsReview: transactions.filter((t) => t.matchStatus === "needs_review").length,
        unmatched: transactions.filter((t) => t.matchStatus === "unmatched").length,
        totalBills: bills.length,
        totalTransactions: transactions.length,
      },
    };
  }),

  // ── Alert Summary (no bill details exposed — dashboard use only) ────────────
  getAlertSummary: protectedProcedure.query(async ({ ctx }) => {
    const todayIso = getLocalTodayIso();
    const year = Number(todayIso.slice(0, 4));
    const month = Number(todayIso.slice(5, 7));
    const monthKey = formatMonthKey(year, month);

    let bills: any[] = [];
    let transactions: any[] = [];

    if (isBillGuardianVitestMemoryMode()) {
      bills = Array.from(bgVitestMemory.bills.values()).filter(
        (b) => b.ownerId === ctx.user.id && b.isActive
      );
      transactions = Array.from(bgVitestMemory.transactions.values()).filter(
        (t) => t.ownerId === ctx.user.id
      );
    } else {
      const { billGuardianBills: bgb, billGuardianTransactions: bgt } = await import(
        "../../drizzle/schema"
      );
      const { eq: aeq, and: aand, gte: agte } = await import("drizzle-orm");
      const dbConn = await db.getDb();
      if (!dbConn) return { needsAttention: false, count: 0, severity: "info" as const };
      bills = await dbConn
        .select()
        .from(bgb)
        .where(aand(aeq(bgb.ownerId, ctx.user.id), aeq(bgb.isActive, true)));
      if (bills.length === 0) return { needsAttention: false, count: 0, severity: "info" as const };
      const since = new Date();
      since.setDate(since.getDate() - 60);
      transactions = await dbConn
        .select()
        .from(bgt)
        .where(aand(aeq(bgt.ownerId, ctx.user.id), agte(bgt.transactionDate, since)));
    }

    const [reviewDecisions, manualIssues] = await Promise.all([
      listReviewDecisionsForMonth(ctx.user.id, monthKey),
      listManualIssuesForMonth(ctx.user.id, monthKey),
    ]);

    const workspace = computeMonthlyBillGuardianState({
      year,
      month,
      todayIso,
      bills,
      transactions,
      accounts: [],
      reviewDecisions,
      manualIssues,
    });

    const critical = workspace.openIssues.filter(
      (i) => i.issueType === "past_due" || i.issueType === "duplicate"
    ).length;
    const warning = workspace.openIssues.length - critical;
    const count = workspace.openIssueCount;
    const severity = critical > 0 ? "critical" : warning > 0 ? "warning" : "info";
    return {
      needsAttention: count > 0,
      count,
      severity: severity as "critical" | "warning" | "info",
    };
  }),
});
