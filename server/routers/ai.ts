import { z } from "zod";
import * as db from "../db";
import { TRPCError } from "@trpc/server";
import { router, protectedProcedure } from "../_core/trpc";

const croftyContextSchema = z
  .object({
    pageId: z.string().max(40).optional(),
    pageName: z.string().max(120).optional(),
    workflowId: z.string().max(60).optional(),
    stationNumber: z.number().int().min(1).max(12).optional(),
    operatingMode: z.enum(["guided", "assisted", "fully_automated"]).optional(),
    purpose: z.string().max(260).optional(),
    assignment: z.string().max(260).optional(),
    completedStepCount: z.number().int().min(0).max(50).optional(),
    totalStepCount: z.number().int().min(0).max(50).optional(),
    nextStepTitle: z.string().max(140).optional(),
    outstandingRequirements: z.array(z.string().max(140)).max(8).optional(),
    missingInformation: z.array(z.string().max(160)).max(8).optional(),
    openExceptions: z.array(z.string().max(160)).max(8).optional(),
    activeProcesses: z.array(z.string().max(160)).max(6).optional(),
    studentLabel: z.string().max(60).optional(),
    caseId: z.string().max(60).optional(),
    employeeRole: z.string().max(40).optional(),
    intent: z.enum(["whats_next", "guide_me", "im_stuck", "ask"]).optional(),
  })
  .optional();

export const aiRouter = router({
  chat: protectedProcedure
    .input(
      z.object({
        messages: z.array(
          z.object({
            role: z.enum(["user", "assistant", "system"]),
            content: z.string(),
          })
        ),
        croftyContext: croftyContextSchema,
      })
    )
    .mutation(async ({ ctx, input }) => {
      const { invokeLLM } = await import("../_core/llm");
      const { getRreAiPolicyConfig } = await import("../services/aiGateway/policyStore");
      const database = await db.getDb();
      if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });

      const isStaff = ctx.user.role !== "client";
      const aiPolicy = await getRreAiPolicyConfig().catch(() => null);
      const dateStr = new Date().toLocaleDateString("en-US", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
      });

      let todayAppts: Array<{
        id: number;
        title: string;
        startTime: string | Date;
        endTime: string | Date;
        status: string | null;
      }> = [];
      let overdueTasks: Array<{
        id: number;
        title: string;
        status: string | null;
        dueDate: string | Date | null;
        linkedStudentName: string | null;
      }> = [];
      let openTasks: Array<{
        id: number;
        title: string;
        status: string | null;
        dueDate: string | Date | null;
        linkedStudentName: string | null;
      }> = [];
      let students: Array<{
        id: number;
        firstName: string;
        lastName: string;
        caseId: string | null;
      }> = [];

      if (isStaff) {
        const { contacts, internalTasks, appointments } = await import("../../drizzle/schema");
        const { eq: dbEq, and: dbAnd } = await import("drizzle-orm");
        const todayStart = new Date();
        todayStart.setHours(0, 0, 0, 0);
        const todayEnd = new Date();
        todayEnd.setHours(23, 59, 59, 999);

        const allAppts = await database
          .select({
            id: appointments.id,
            title: appointments.title,
            startTime: appointments.startTime,
            endTime: appointments.endTime,
            status: appointments.status,
          })
          .from(appointments)
          .where(dbEq(appointments.ownerId, ctx.user.id))
          .limit(30);
        todayAppts = allAppts.filter((a) => {
          const d = new Date(a.startTime);
          return d >= todayStart && d <= todayEnd;
        });

        const allTasks = await database
          .select({
            id: internalTasks.id,
            title: internalTasks.title,
            status: internalTasks.status,
            dueDate: internalTasks.dueDate,
            linkedStudentName: internalTasks.linkedStudentName,
          })
          .from(internalTasks)
          .where(dbEq(internalTasks.createdBy, ctx.user.id))
          .limit(100);
        overdueTasks = allTasks.filter(
          (t) => t.dueDate && new Date(t.dueDate) < new Date() && t.status !== "complete"
        );
        openTasks = allTasks.filter((t) => t.status !== "complete");

        students = await database
          .select({
            id: contacts.id,
            firstName: contacts.firstName,
            lastName: contacts.lastName,
            caseId: contacts.caseId,
          })
          .from(contacts)
          .where(dbAnd(dbEq(contacts.ownerId, ctx.user.id), dbEq(contacts.jobTitle, "Student")))
          .limit(30);
      }

      const cCtx = input.croftyContext;

      // Fail-closed privacy enforcement: when local_only_ai is configured, NEVER transmit queries to cloud LLM!
      if (aiPolicy?.aiRoutingMode === "local_only_ai") {
        const parts: string[] = [
          `**Crofty (Local-Only AI Policy Active)** — External cloud AI inference is blocked by your workspace policy, so this guidance is generated strictly from live local CRM context with zero external transmission.`,
        ];
        if (cCtx?.pageId) {
          parts.push(
            `**Current View:** ${cCtx.pageName || cCtx.pageId} (\`${cCtx.pageId}\`)${cCtx.operatingMode ? ` · Mode: \`${cCtx.operatingMode}\`` : ""}`
          );
        }
        if (cCtx?.openExceptions && cCtx.openExceptions.length > 0) {
          parts.push(`**Open Exceptions:**\n${cCtx.openExceptions.map((e) => `- ${e}`).join("\n")}`);
        }
        if (cCtx?.nextStepTitle) {
          parts.push(`**Next Action:** ${cCtx.nextStepTitle}`);
        }
        if (isStaff && overdueTasks.length > 0) {
          parts.push(
            `**Overdue Tasks (${overdueTasks.length}):** ${overdueTasks
              .slice(0, 3)
              .map((t) => t.title)
              .join("; ")}`
          );
        }
        if (isStaff && todayAppts.length > 0) {
          parts.push(
            `**Today's Schedule (${todayAppts.length}):** ${todayAppts
              .slice(0, 3)
              .map((a) => a.title)
              .join("; ")}`
          );
        }
        parts.push(
          "Use **What's Next?**, **Guide Me**, or **I'm Stuck** for instant local step-by-step navigation without external AI calls."
        );
        return { reply: parts.join("\n\n"), aiPolicyMode: "local_only_ai" as const };
      }

      const apptLines =
        todayAppts.length === 0
          ? "None scheduled today."
          : todayAppts
              .map(
                (a) =>
                  `- ${a.title} at ${new Date(a.startTime).toLocaleTimeString("en-US", {
                    hour: "numeric",
                    minute: "2-digit",
                  })} [${a.status}]`
              )
              .join("\n");
      const overdueLines =
        overdueTasks.length === 0
          ? "No overdue tasks."
          : overdueTasks
              .slice(0, 10)
              .map(
                (t) =>
                  `- ${t.title}${t.dueDate ? ` (due ${new Date(t.dueDate).toLocaleDateString()})` : ""}`
              )
              .join("\n");
      const openLines =
        openTasks.length === 0
          ? "No open tasks."
          : openTasks
              .slice(0, 15)
              .map(
                (t) =>
                  `- [${t.status}] ${t.title}${t.dueDate ? ` (due ${new Date(t.dueDate).toLocaleDateString()})` : ""}`
              )
              .join("\n");
      // Minimize confidential student PII sent to cloud LLM: pass first name & case ID only
      const studentLines =
        students.length === 0
          ? "None listed."
          : students.map((s) => `- ${s.firstName} (Case: ${s.caseId ?? "N/A"})`).join("\n");

      const screenLines: string[] = [];
      if (cCtx) {
        if (cCtx.pageId) screenLines.push(`Page: ${cCtx.pageName || cCtx.pageId} (${cCtx.pageId})`);
        if (cCtx.workflowId) {
          screenLines.push(
            `Workflow: ${cCtx.workflowId}${cCtx.stationNumber ? ` · Station 0${cCtx.stationNumber}` : ""}`
          );
        }
        if (cCtx.operatingMode) screenLines.push(`Operating Mode: ${cCtx.operatingMode}`);
        if (cCtx.purpose) screenLines.push(`Purpose: ${cCtx.purpose}`);
        if (cCtx.assignment) screenLines.push(`Assignment: ${cCtx.assignment}`);
        if (cCtx.totalStepCount && cCtx.totalStepCount > 0) {
          screenLines.push(
            `Progress: ${cCtx.completedStepCount ?? 0} of ${cCtx.totalStepCount} steps complete${
              cCtx.nextStepTitle ? ` · Next: ${cCtx.nextStepTitle}` : ""
            }`
          );
        }
        if (cCtx.studentLabel || cCtx.caseId) {
          screenLines.push(
            `Active Case Context: ${cCtx.studentLabel || "Student"}${cCtx.caseId ? ` (Case ${cCtx.caseId})` : ""}`
          );
        }
        if (cCtx.missingInformation?.length) {
          screenLines.push(`Missing Information: ${cCtx.missingInformation.join("; ")}`);
        }
        if (cCtx.openExceptions?.length) {
          screenLines.push(`Open Exceptions: ${cCtx.openExceptions.join("; ")}`);
        }
        if (cCtx.activeProcesses?.length) {
          screenLines.push(`Active Background Processes: ${cCtx.activeProcesses.join("; ")}`);
        }
      }

      const crmBlock = isStaff
        ? `Today is ${dateStr}.\n\nTODAY'S APPOINTMENTS (${todayAppts.length}):\n${apptLines}\n\nOVERDUE TASKS (${overdueTasks.length}):\n${overdueLines}\n\nALL OPEN TASKS (${openTasks.length}):\n${openLines}\n\nACTIVE CASE ROSTER (${students.length}):\n${studentLines}`
        : `Today is ${dateStr}. Authenticated user role: Parent/Client Portal viewer (internal staff caseload hidden).`;

      const screenBlock =
        screenLines.length > 0 ? `\n\nCURRENT SCREEN CONTEXT:\n${screenLines.join("\n")}` : "";

      const systemPrompt =
        "You are Crofty the Compass, the unified CRM-wide AI guide and assistant for Waypoint Advocates (special education IEP advocacy CRM).\n\n" +
        "Personality & Guardrails:\n" +
        "- Friendly, concise, reassuring, and professionally helpful—never overwhelm with lengthy unsolicited explanations.\n" +
        "- Base answers strictly on the live CRM and current screen context below. NEVER fabricate workflow progress, completed actions, or missing records.\n" +
        "- Always use approved terminology: Lead Special Education Advocate, Special Education Advocate, Advocate, or Waypoint Advocates — never refer to advocates as coaches.\n" +
        "- Prioritize concrete next actions, blockers, overdue items, and today's meetings when helping an employee decide what to do next.\n" +
        "- If asked about something not in the live data, say so honestly.\n\n" +
        crmBlock +
        screenBlock;

      const llmMessages = [
        { role: "system" as const, content: systemPrompt },
        ...input.messages.map((m) => ({
          role: m.role as "user" | "assistant",
          content: m.content,
        })),
      ];
      const { resolveOrgAuthContext } = await import("../services/aiPrivacy/orgAuth");
      const { AiGatewayError } = await import("../services/aiGateway/types");
      const org = resolveOrgAuthContext(ctx.user);
      try {
        const response = await invokeLLM({
          messages: llmMessages,
          companyId: org.companyId,
          featureId: "crofty_general_help",
          actorUserId: org.userId,
          actorRole: org.orgRole,
          surface: isStaff ? "staff_crm" : "parent_portal",
        });
        const reply =
          (response.choices?.[0]?.message?.content as string) ??
          "I couldn't generate a response right now. Please try again in a moment.";
        return { reply, aiPolicyMode: (aiPolicy?.aiRoutingMode ?? "cloud_approved") as string };
      } catch (err) {
        if (err instanceof AiGatewayError) {
          return {
            reply: isStaff
              ? `Crofty AI assistance is currently restricted under your company's AI & Data Privacy policy (${err.message}). Non-AI navigation and guided checklist tools remain available, or you can request assistance from your company administrator in Settings → AI & Data Privacy.`
              : "Crofty live AI answers are currently paused by your advocacy practice's privacy settings. Your records and guided tools remain available, and your advocate is ready to assist you.",
            aiPolicyMode: "restricted",
            blockedByPolicy: true,
          };
        }
        throw err;
      }
    }),

  dailyBriefing: protectedProcedure.query(async ({ ctx }) => {
    const database = await db.getDb();
    if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
    if (ctx.user.role === "client") {
      return {
        todayAppointments: [],
        overdueTasks: [],
        dueTodayTasks: [],
        openTaskCount: 0,
        date: new Date().toLocaleDateString("en-US", {
          weekday: "long",
          year: "numeric",
          month: "long",
          day: "numeric",
        }),
      };
    }
    const { internalTasks, appointments } = await import("../../drizzle/schema");
    const { eq: dbEq } = await import("drizzle-orm");
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayEnd = new Date();
    todayEnd.setHours(23, 59, 59, 999);
    const allAppts = await database
      .select({
        id: appointments.id,
        title: appointments.title,
        startTime: appointments.startTime,
        endTime: appointments.endTime,
        status: appointments.status,
      })
      .from(appointments)
      .where(dbEq(appointments.ownerId, ctx.user.id))
      .limit(30);
    const todayAppts = allAppts.filter((a) => {
      const d = new Date(a.startTime);
      return d >= todayStart && d <= todayEnd;
    });
    const allTasks = await database
      .select({
        id: internalTasks.id,
        title: internalTasks.title,
        status: internalTasks.status,
        dueDate: internalTasks.dueDate,
        linkedStudentName: internalTasks.linkedStudentName,
      })
      .from(internalTasks)
      .where(dbEq(internalTasks.createdBy, ctx.user.id))
      .limit(100);
    const overdueTasks = allTasks.filter(
      (t) => t.dueDate && new Date(t.dueDate) < new Date() && t.status !== "complete"
    );
    const dueTodayTasks = allTasks.filter((t) => {
      if (!t.dueDate || t.status === "complete") return false;
      const d = new Date(t.dueDate);
      return d >= todayStart && d <= todayEnd;
    });
    const openCount = allTasks.filter((t) => t.status !== "complete").length;
    return {
      todayAppointments: todayAppts,
      overdueTasks,
      dueTodayTasks,
      openTaskCount: openCount,
      date: new Date().toLocaleDateString("en-US", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
      }),
    };
  }),

  rewriteText: protectedProcedure
    .input(
      z.object({
        text: z.string().min(1),
        mode: z.enum(["rewrite", "rephrase"]),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const { invokeLLM } = await import("../_core/llm");
      const { resolveOrgAuthContext } = await import("../services/aiPrivacy/orgAuth");
      const org = resolveOrgAuthContext(ctx.user);
      const systemPrompt =
        input.mode === "rewrite"
          ? "You are a professional writing assistant. Rewrite the following text to be clearer, more professional, and well-structured. Keep the same meaning and intent. Return only the rewritten text, no explanations."
          : "You are a professional writing assistant. Rephrase the following sentence to be clearer and more professional while keeping the same meaning. Return only the rephrased sentence, no explanations.";
      const response = await invokeLLM({
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: input.text },
        ],
        companyId: org.companyId,
        featureId: "general_email_drafts",
        actorUserId: org.userId,
        actorRole: org.orgRole,
        surface: org.orgRole === "parent" ? "parent_portal" : "staff_crm",
      });
      const result = response.choices?.[0]?.message?.content ?? input.text;
      return { text: result };
    }),

  croftySpeak: protectedProcedure
    .input(
      z.object({
        text: z.string().min(1).max(1600),
        preferredProvider: z
          .enum(["auto", "openai", "cloudflare_aura", "elevenlabs"])
          .optional(),
        visitId: z.string().max(120).optional(),
        playbackAttemptId: z.string().max(120).optional(),
        pageId: z.string().max(40).optional(),
        instructionKey: z.string().max(120).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const { synthesizeCroftyVoice } = await import("../services/croftyVoiceService");
      const { buildOpaqueListenerHash } = await import("../services/croftyVoiceMetricsStore");
      const { resolveVoiceAudience, resolveVoiceCustomerId } = await import(
        "./croftyVoiceMetrics"
      );
      const customerId = resolveVoiceCustomerId(ctx.user);
      const audience = resolveVoiceAudience(ctx.user);
      const subject = ctx.user.openId || `uid:${ctx.user.id}`;
      const listenerHash = buildOpaqueListenerHash(customerId, subject);

      return synthesizeCroftyVoice(input.text, input.preferredProvider ?? "auto", {
        customerId,
        audience,
        listenerHash,
        visitId: input.visitId ?? null,
        playbackAttemptId: input.playbackAttemptId ?? null,
        pageId: input.pageId || "PG-001",
        instructionKey: input.instructionKey ?? null,
      });
    }),
});
