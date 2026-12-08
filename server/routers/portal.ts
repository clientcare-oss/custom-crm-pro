import { z } from "zod";
import * as db from "../db";
import { eq, and, asc, desc, inArray, isNull, or, type SQL } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { router, publicProcedure, protectedProcedure, adminProcedure, portalProcedure } from "../_core/trpc";
import { ENV } from "../_core/env";
import { storagePut } from "../storage";
import { notifyOwner } from "../_core/notification";
import { brainDumpItems, brainDumpImages } from "../../drizzle/schema";
import { extractCallCommunicationInsights } from "../../shared/callCommunicationParser";

export const portalRouter = router({

    // Parent portal: returns all students linked to the logged-in portal parent
    getMyStudents: portalProcedure.query(async ({ ctx }) => {
      // Admin preview: no portal contact, return empty (preview uses getStudentsForParent)
      if ((ctx as any).isAdminPreview) return [];
      return await db.getStudentsByParentContactId((ctx as any).portalContactId);
    }),

    // Parent portal: get compass for a specific student caseId (must belong to parent, or admin)
    getStudentCompass: portalProcedure
      .input(z.object({ caseId: z.string() }))
      .query(async ({ ctx, input }) => {
        if (!(ctx as any).isAdminPreview) {
          const students = await db.getStudentsByParentContactId((ctx as any).portalContactId);
          const isOwned = students.some((s) => s.caseId === input.caseId);
          if (!isOwned) throw new TRPCError({ code: "FORBIDDEN" });
        }
        return await db.getCaseCompass(input.caseId) ?? null;
      }),

    // Parent portal: get history for a specific student caseId (must belong to parent, or admin)
    getStudentHistory: portalProcedure
      .input(z.object({ caseId: z.string() }))
      .query(async ({ ctx, input }) => {
        if (!(ctx as any).isAdminPreview) {
          const students = await db.getStudentsByParentContactId((ctx as any).portalContactId);
          const isOwned = students.some((s) => s.caseId === input.caseId);
          if (!isOwned) throw new TRPCError({ code: "FORBIDDEN" });
        }
        return await db.getCaseCompassHistory(input.caseId);
      }),

    // Admin: get students for a specific parent contact (for preview mode)
    getStudentsForParent: adminProcedure
      .input(z.object({ parentContactId: z.number() }))
      .query(async ({ input }) => {
        return await db.getStudentsByParentContactId(input.parentContactId);
      }),

    // Temporary Development Helper: auto-creates or resolves a dev parent contact for a student lacking one
    ensureDevParentForStudent: adminProcedure
      .input(z.object({ studentContactId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        // Disallow when production deployment flag is set
        const isAutoParentAllowed = process.env.NODE_ENV !== "production" && process.env.DISABLE_DEV_AUTO_PARENT !== "true";
        if (!isAutoParentAllowed) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Automatic parent creation is disabled in production. A verified parent contact must be linked manually."
          });
        }

        const student = await db.getContactById(input.studentContactId);
        if (!student) {
          throw new TRPCError({ code: "NOT_FOUND", message: `Student contact #${input.studentContactId} not found` });
        }

        // 1. If student already has a valid linked parent, return it
        if (student.parentContactId) {
          const existingParent = await db.getContactById(student.parentContactId);
          if (existingParent) {
            return {
              parentId: existingParent.id,
              studentId: student.id,
              parentName: `${existingParent.firstName} ${existingParent.lastName}`.trim(),
              isDevPlaceholder: Boolean(existingParent.isDemoData || (existingParent.notes && existingParent.notes.includes("Development Parent"))),
              created: false,
            };
          }
        }

        // 2. Check if a development parent for this student already exists (to prevent duplicates on repeated previews)
        const allContacts = await db.getContactsByOwner(ctx.user?.id || 1);
        const existingDevParent = allContacts.find((c: any) =>
          c.referredBy === `DEV_PARENT_AUTO_${student.id}` ||
          (c.notes && c.notes.includes(`Temporary Development Parent for Student #${student.id}`))
        );

        if (existingDevParent) {
          // Link student to this existing dev parent if not already linked
          if (student.parentContactId !== existingDevParent.id) {
            await db.updateContact(student.id, ctx.user?.id || 1, { parentContactId: existingDevParent.id });
          }
          return {
            parentId: existingDevParent.id,
            studentId: student.id,
            parentName: `${existingDevParent.firstName} ${existingDevParent.lastName}`.trim(),
            isDevPlaceholder: true,
            created: false,
          };
        }

        // 3. Create a clearly marked temporary development parent contact
        const devParentFirstName = "[DEV Parent]";
        const devParentLastName = `${student.lastName || student.firstName || "Family"}`;
        const devParentEmail = `dev.parent.${student.id}@waypointadvocates.dev`;

        const newParent = await db.createContact(
          {
            firstName: devParentFirstName,
            lastName: devParentLastName,
            email: devParentEmail,
            phone: "555-0199",
            address: student.address || "100 Waypoint Dev Lane",
            city: student.city || "Atlanta",
            state: student.state || "GA",
            zipCode: student.zipCode || "30301",
            notes: `Temporary Development Parent for Student #${student.id} (${student.firstName} ${student.lastName || ""}). Automatically generated for preview testing.`,
            referredBy: `DEV_PARENT_AUTO_${student.id}`,
            isDemoData: true,
            planTier: (student as any).planTier || "$55",
            accountStatus: "active",
            billingStatus: "current",
            contractStatus: "active",
          },
          ctx.user?.id || 1
        );

        // 4. Link the new parent to the student
        await db.updateContact(student.id, ctx.user?.id || 1, { parentContactId: newParent.id });

        return {
          parentId: newParent.id,
          studentId: student.id,
          parentName: `${newParent.firstName} ${newParent.lastName}`.trim(),
          isDevPlaceholder: true,
          created: true,
        };
      }),

    // Portal: get appointments for a specific student (by their contact id)
    getStudentAppointments: portalProcedure
      .input(z.object({ studentContactId: z.number() }))
      .query(async ({ ctx, input }) => {
        if (!(ctx as any).isAdminPreview) {
          const students = await db.getStudentsByParentContactId((ctx as any).portalContactId);
          const isOwned = students.some((s) => s.id === input.studentContactId);
          if (!isOwned) throw new TRPCError({ code: "FORBIDDEN" });
        }
        const { stripPrivateInternalNotes } = await import("../../shared/appointmentClientMessage");
        const rows = await db.getAppointmentsByClient(input.studentContactId);
        return (rows || []).map((r: any) => ({
          ...r,
          description: r.description ? stripPrivateInternalNotes(r.description) : null,
        }));
      }),

    // Portal: get files for a specific student (by their contact id) — strictly filters internal-only staff files
    getStudentFiles: portalProcedure
      .input(z.object({ studentContactId: z.number() }))
      .query(async ({ ctx, input }) => {
        if (!(ctx as any).isAdminPreview) {
          const students = await db.getStudentsByParentContactId((ctx as any).portalContactId);
          const isOwned = students.some((s) => s.id === input.studentContactId);
          if (!isOwned) throw new TRPCError({ code: "FORBIDDEN" });
        }
        const files = await db.getClientFilesByClient(input.studentContactId);
        if ((ctx as any).isAdminPreview) {
          return files;
        }
        return await db.filterFilesVisibleToClient(files);
      }),

    // Portal: get billing (invoices + contracts) for a specific student
    getStudentBilling: portalProcedure
      .input(z.object({ studentContactId: z.number() }))
      .query(async ({ ctx, input }) => {
        if (!(ctx as any).isAdminPreview) {
          const students = await db.getStudentsByParentContactId((ctx as any).portalContactId);
          const isOwned = students.some((s) => s.id === input.studentContactId);
          if (!isOwned) throw new TRPCError({ code: "FORBIDDEN" });
        }
        const invoicesList = await db.getInvoicesByClient(input.studentContactId);
        const contractsList = await db.getContractsByClient(input.studentContactId);
        return { invoices: invoicesList, contracts: contractsList };
      }),

    // Portal: get tasks explicitly assigned to a student (client-facing — not all project tasks)
    getAssignedTasks: portalProcedure
      .input(z.object({ studentContactId: z.number() }))
      .query(async ({ ctx, input }) => {
        if (!(ctx as any).isAdminPreview) {
          const students = await db.getStudentsByParentContactId((ctx as any).portalContactId);
          const isOwned = students.some((s) => s.id === input.studentContactId);
          if (!isOwned) throw new TRPCError({ code: "FORBIDDEN" });
        }
        return await db.getTasksAssignedToStudent(input.studentContactId);
      }),

    // Portal: toggle a task step complete/incomplete (strictly verifies step belongs to an owned client-assigned task)
    toggleTaskStep: portalProcedure
      .input(z.object({ stepId: z.number(), isComplete: z.boolean(), studentContactId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        if (!(ctx as any).isAdminPreview) {
          const students = await db.getStudentsByParentContactId((ctx as any).portalContactId);
          const isOwned = students.some((s) => s.id === input.studentContactId);
          if (!isOwned) throw new TRPCError({ code: "FORBIDDEN" });
          const assignedTasks = await db.getTasksAssignedToStudent(input.studentContactId);
          const ownsStep = assignedTasks.some((t: any) =>
            Array.isArray(t.steps) && t.steps.some((st: any) => Number(st.id) === input.stepId)
          );
          if (!ownsStep) {
            throw new TRPCError({
              code: "FORBIDDEN",
              message: "You do not have permission to update this task step.",
            });
          }
        }
        return await db.toggleTaskStep(input.stepId, input.isComplete);
      }),

    // Portal: update task status (strictly verifies task is explicitly assigned to the owned student/parent)
    updateTaskStatus: portalProcedure
      .input(z.object({ taskId: z.number(), status: z.enum(["Todo", "In Progress", "Done"]), studentContactId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        if (!(ctx as any).isAdminPreview) {
          const students = await db.getStudentsByParentContactId((ctx as any).portalContactId);
          const isOwned = students.some((s) => s.id === input.studentContactId);
          if (!isOwned) throw new TRPCError({ code: "FORBIDDEN" });
          const assignedTasks = await db.getTasksAssignedToStudent(input.studentContactId);
          const ownsTask = assignedTasks.some((t: any) => Number(t.id) === input.taskId);
          if (!ownsTask) {
            throw new TRPCError({
              code: "FORBIDDEN",
              message: "You do not have permission to modify this task.",
            });
          }
        }
        return await db.updateTask(input.taskId, { status: input.status });
      }),

    markTaskSeen: portalProcedure
      .input(z.object({ taskId: z.number(), studentContactId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        if (!(ctx as any).isAdminPreview) {
          const students = await db.getStudentsByParentContactId((ctx as any).portalContactId);
          const isOwned = students.some((s) => s.id === input.studentContactId);
          if (!isOwned) throw new TRPCError({ code: "FORBIDDEN" });
          const assignedTasks = await db.getTasksAssignedToStudent(input.studentContactId);
          const ownsTask = assignedTasks.some((t: any) => Number(t.id) === input.taskId);
          if (!ownsTask) {
            throw new TRPCError({
              code: "FORBIDDEN",
              message: "You do not have permission to acknowledge this task.",
            });
          }
        }
        return await db.updateTask(input.taskId, { seenByClient: true });
      }),

    // Portal: get projects/cases linked to a student (by their contact id)
    getStudentProjects: portalProcedure
      .input(z.object({ studentContactId: z.number() }))
      .query(async ({ ctx, input }) => {
        if (!(ctx as any).isAdminPreview) {
          const students = await db.getStudentsByParentContactId((ctx as any).portalContactId);
          const isOwned = students.some((s) => s.id === input.studentContactId);
          if (!isOwned) throw new TRPCError({ code: "FORBIDDEN" });
        }
        return await db.getProjectsByClient(input.studentContactId);
      }),
    // Portal: client submits their IEP meeting link to attach to an appointment
    submitMeetingLink: portalProcedure
      .input(z.object({
        appointmentId: z.number(),
        studentContactId: z.number(),
        meetingLink: z.string().url("Please enter a valid URL"),
      }))
      .mutation(async ({ ctx, input }) => {
        if (!(ctx as any).isAdminPreview) {
          const students = await db.getStudentsByParentContactId((ctx as any).portalContactId);
          const isOwned = students.some((s) => s.id === input.studentContactId);
          if (!isOwned) throw new TRPCError({ code: "FORBIDDEN" });
        }
        const { appointments: apptTable } = await import("../../drizzle/schema");
        const dbConn = await db.getDb();
        if (!dbConn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
        if (!(ctx as any).isAdminPreview) {
          const [apptRow] = await dbConn
            .select()
            .from(apptTable)
            .where(eq(apptTable.id, input.appointmentId))
            .limit(1);
          const portalParentId = Number((ctx as any).portalContactId || 0);
          const apptContactId = Number(apptRow?.contactId || 0);
          if (
            !apptRow ||
            (apptContactId !== input.studentContactId && apptContactId !== portalParentId)
          ) {
            throw new TRPCError({
              code: "FORBIDDEN",
              message: "You do not have permission to update this appointment.",
            });
          }
        }
        await dbConn.update(apptTable)
          .set({ clientMeetingLink: input.meetingLink })
          .where(eq(apptTable.id, input.appointmentId));
        return { success: true };
      }),

    // Portal: parent submits school-proposed IEP/504 meeting dates (1-3 candidate dates/times)
    submitSchoolProposedDates: portalProcedure
      .input(z.object({
        studentContactId: z.number().optional(),
        studentName: z.string().min(1),
        caseId: z.string().optional(),
        parentName: z.string().optional(),
        meetingType: z.string().optional().default("Annual IEP Meeting"),
        location: z.string().optional(),
        virtualMeetingLink: z.string().optional(),
        notes: z.string().optional(),
        clientTimeZone: z.string().optional(),
        candidateSlots: z.array(
          z.object({
            startTime: z.union([z.date(), z.string()]),
            endTime: z.union([z.date(), z.string()]),
            durationMinutes: z.number().optional(),
            notes: z.string().optional(),
          })
        ).min(1, "At least one proposed date is required"),
      }))
      .mutation(async ({ ctx, input }) => {
        if (!(ctx as any).isAdminPreview && input.studentContactId) {
          const students = await db.getStudentsByParentContactId((ctx as any).portalContactId);
          const isOwned = students.some((s) => s.id === input.studentContactId);
          if (!isOwned) throw new TRPCError({ code: "FORBIDDEN" });
        }

        const { users: usersTable } = await import("../../drizzle/schema");
        const dbConn = await db.getDb();
        let owner = await db.getUserByOpenId(ENV.ownerOpenId);
        if (!owner && dbConn) {
          const [firstAdmin] = await dbConn.select().from(usersTable).where(eq(usersTable.role, "admin")).limit(1);
          owner = firstAdmin ?? null;
        }
        const ownerId = owner?.id || (ctx as any).user?.id || 1;

        const created = await db.createProposedMeeting({
          ownerId,
          assignedAdvocateName: owner?.name || "Byron Honea",
          clientId: input.studentContactId,
          parentContactId: (ctx as any).portalContactId || undefined,
          caseId: input.caseId,
          studentName: input.studentName,
          parentName: input.parentName,
          meetingType: input.meetingType || "Annual IEP Meeting",
          location: input.location,
          virtualMeetingLink: input.virtualMeetingLink || undefined,
          notes: input.notes || "School-proposed IEP meeting dates submitted via Waypoint Client Portal.",
          clientTimeZone: input.clientTimeZone || "America/New_York",
          waitingOn: "Waypoint",
          finalDateProcess: "WAYPOINT_CONFIRMS",
          candidateSlots: input.candidateSlots,
        });

        try {
          await notifyOwner({
            title: `School-Proposed IEP Dates Submitted (${input.studentName})`,
            content: `${input.parentName || "Parent"} submitted ${input.candidateSlots.length} school-proposed date option(s) for ${input.studentName} (${input.meetingType || "Annual IEP Meeting"}).`,
          });
        } catch (err) {
          console.error("[Portal] Failed to notify owner of proposed dates:", err);
        }

        return {
          success: true,
          proposedMeetingId: (created as any)?.id,
          slotCount: input.candidateSlots.length,
        };
      }),

    // Portal: get all upcoming appointments for ALL of the parent's students (for selector cards)
    getAllMyAppointments: portalProcedure.query(async ({ ctx }) => {
      let studentIds: number[] = [];
      // Note: In preview mode, we still return appointments so admins can see and refine the display
      const students = await db.getStudentsByParentContactId((ctx as any).portalContactId);
      console.log('[getAllMyAppointments] portalContactId:', (ctx as any).portalContactId, 'students found:', students.length);
      studentIds = students.map((s: any) => s.id);
      if (studentIds.length === 0) {
        console.log('[getAllMyAppointments] no students found, returning empty');
        return [];
      }
      const { appointments: apptTable } = await import("../../drizzle/schema");
      const dbConn = await db.getDb();
      if (!dbConn) return [];
      const now = new Date();
      const rows = await dbConn
        .select()
        .from(apptTable)
        .where(inArray(apptTable.clientId, studentIds))
        .orderBy(asc(apptTable.startTime));
      console.log('[getAllMyAppointments] found', rows.length, 'appointments for studentIds:', studentIds);
      const { stripPrivateInternalNotes } = await import("../../shared/appointmentClientMessage");
      const filtered = rows
        .filter((r: any) => new Date(r.startTime) >= now && r.status !== 'Cancelled')
        .map((r: any) => ({
          ...r,
          description: r.description ? stripPrivateInternalNotes(r.description) : null,
        }));
      console.log('[getAllMyAppointments] after filtering future/non-cancelled:', filtered.length);
      return filtered;
    }),

    // Portal: get list of smart files bookable/assigned for a student
    getSmartFilesForStudent: portalProcedure
      .input(z.object({ studentContactId: z.number() }))
      .query(async ({ ctx, input }) => {
        if (!(ctx as any).isAdminPreview) {
          const students = await db.getStudentsByParentContactId((ctx as any).portalContactId);
          const isOwned = students.some((s) => s.id === input.studentContactId);
          if (!isOwned) throw new TRPCError({ code: "FORBIDDEN" });
        }
        const { smartFileAssignments: sfTable, smartFileTemplates: templateTable } = await import("../../drizzle/schema");
        const dbConn = await db.getDb();
        if (!dbConn) return [];
        return await dbConn
          .select({
            id: sfTable.id,
            templateId: sfTable.templateId,
            status: sfTable.status,
            createdAt: sfTable.createdAt,
            name: templateTable.name,
          })
          .from(sfTable)
          .leftJoin(templateTable, eq(sfTable.templateId, templateTable.id))
          .where(eq(sfTable.studentContactId, input.studentContactId));
      }),

    // Portal: create a task for a student contact (Advocate View)
    createPortalTask: adminProcedure
      .input(z.object({
        projectId: z.number(),
        title: z.string().min(1),
        description: z.string().optional(),
        dueDate: z.string().optional(),
        assignedTo: z.number(), // student contact ID
        priority: z.enum(["High", "Medium", "Low"]).default("Medium"),
        smartFileAssignmentId: z.number().optional().nullable(),
      }))
      .mutation(async ({ input }) => {
        const { projectTasks: taskTable } = await import("../../drizzle/schema");
        const dbConn = await db.getDb();
        if (!dbConn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
        await dbConn.insert(taskTable).values({
          projectId: input.projectId,
          title: input.title,
          description: input.description,
          status: "Todo",
          dueDate: input.dueDate ? new Date(input.dueDate) : null,
          assignedTo: input.assignedTo,
          priority: input.priority,
          smartFileAssignmentId: input.smartFileAssignmentId,
        });
        return { success: true };
      }),

    // Portal: update a task for a student contact (Advocate View)
    updatePortalTask: adminProcedure
      .input(z.object({
        id: z.number(),
        title: z.string().min(1),
        description: z.string().optional(),
        dueDate: z.string().optional(),
        priority: z.enum(["High", "Medium", "Low"]),
        status: z.enum(["Todo", "In Progress", "Done"]),
        smartFileAssignmentId: z.number().optional().nullable(),
      }))
      .mutation(async ({ input }) => {
        const { projectTasks: taskTable } = await import("../../drizzle/schema");
        const dbConn = await db.getDb();
        if (!dbConn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
        await dbConn.update(taskTable)
          .set({
            title: input.title,
            description: input.description,
            dueDate: input.dueDate ? new Date(input.dueDate) : null,
            priority: input.priority,
            status: input.status,
            smartFileAssignmentId: input.smartFileAssignmentId,
            completedAt: input.status === "Done" ? new Date() : null,
          })
          .where(eq(taskTable.id, input.id));
        return { success: true };
      }),

    // Portal: delete a task for a student contact (Advocate View)
    deletePortalTask: adminProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input }) => {
        const { projectTasks: taskTable } = await import("../../drizzle/schema");
        const dbConn = await db.getDb();
        if (!dbConn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
        await dbConn.delete(taskTable).where(eq(taskTable.id, input.id));
        return { success: true };
      }),

    // Portal: complete a task for a student contact (Client View)
    completePortalTask: portalProcedure
      .input(z.object({
        taskId: z.number(),
        studentContactId: z.number()
      }))
      .mutation(async ({ ctx, input }) => {
        if (!(ctx as any).isAdminPreview) {
          const students = await db.getStudentsByParentContactId((ctx as any).portalContactId);
          const isOwned = students.some((s) => s.id === input.studentContactId);
          if (!isOwned) throw new TRPCError({ code: "FORBIDDEN" });
        }

        const { projectTasks: taskTable, smartFileAssignments: sfTable } = await import("../../drizzle/schema");
        const dbConn = await db.getDb();
        if (!dbConn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });

        const [task] = await dbConn.select().from(taskTable).where(eq(taskTable.id, input.taskId));
        if (!task) throw new TRPCError({ code: "NOT_FOUND", message: "Task not found" });

        if (task.smartFileAssignmentId) {
          const [sf] = await dbConn.select().from(sfTable).where(eq(sfTable.id, task.smartFileAssignmentId));
          if (sf && sf.status !== "completed") {
            throw new TRPCError({ code: "BAD_REQUEST", message: "Must complete attached smart file first" });
          }
        }

        await dbConn.update(taskTable)
          .set({ status: "Done", completedAt: new Date() })
          .where(eq(taskTable.id, input.taskId));

        return { success: true };
      }),

    // Portal: get developer rules/guidelines for all tabs
    getDevRules: portalProcedure.query(async () => {
      const { developerRules: rulesTable } = await import("../../drizzle/schema");
      const dbConn = await db.getDb();
      if (!dbConn) return [];
      return await dbConn.select().from(rulesTable);
    }),

    // Portal: save developer guidelines for a specific tab (Advocate View only)
    saveDevRules: adminProcedure
      .input(z.object({
        tabKey: z.string(),
        content: z.string(),
      }))
      .mutation(async ({ input }) => {
        const { developerRules: rulesTable } = await import("../../drizzle/schema");
        const dbConn = await db.getDb();
        if (!dbConn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
        await dbConn.insert(rulesTable)
          .values({ tabKey: input.tabKey, content: input.content })
          .onConflictDoUpdate({
            target: rulesTable.tabKey,
            set: { content: input.content }
          });
        return { success: true };
      }),

    // ── Parking Lot (PG-023-PRK) Procedures (Authenticated & Family-Scoped) ─
    getParkingLotItems: portalProcedure
      .input(z.object({
        studentContactId: z.number().nullable().optional(),
      }).optional())
      .query(async ({ ctx, input }) => {
        const isAdminPreview = Boolean((ctx as any).isAdminPreview);
        const portalParentId = Number((ctx as any).portalContactId || 0);
        if (!isAdminPreview) {
          const ownedStudents = portalParentId
            ? await db.getStudentsByParentContactId(portalParentId)
            : [];
          const ownedStudentIds = new Set<number>(ownedStudents.map((s) => Number(s.id)));
          if (input?.studentContactId != null) {
            if (!ownedStudentIds.has(Number(input.studentContactId))) {
              throw new TRPCError({
                code: "FORBIDDEN",
                message: "You do not have permission to view another family's parking lot items.",
              });
            }
            return await db.getParkingLotItems(input.studentContactId);
          }
          const combined: any[] = [];
          for (const sid of Array.from(ownedStudentIds)) {
            const rows = await db.getParkingLotItems(sid).catch(() => []);
            combined.push(...rows);
          }
          return combined;
        }
        try {
          return await db.getParkingLotItems(input?.studentContactId);
        } catch (e) {
          console.error("Failed to query parking lot items from DB", e);
          return [];
        }
      }),

    parkItem: portalProcedure
      .input(z.object({
        studentContactId: z.number().nullable().optional(),
        title: z.string().min(1),
        notes: z.string().optional(),
        category: z.string().optional(),
        priority: z.string().optional(),
        spotNumber: z.number().min(1).max(18).optional(),
        carColor: z.string().optional(),
        addedBy: z.string().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const isAdminPreview = Boolean((ctx as any).isAdminPreview);
        const portalParentId = Number((ctx as any).portalContactId || 0);
        let targetStudentId = input.studentContactId ?? null;
        if (!isAdminPreview) {
          const ownedStudents = portalParentId
            ? await db.getStudentsByParentContactId(portalParentId)
            : [];
          const ownedStudentIds = new Set<number>(ownedStudents.map((s) => Number(s.id)));
          if (targetStudentId == null) {
            targetStudentId = ownedStudents[0]?.id ?? null;
          }
          if (!targetStudentId || !ownedStudentIds.has(Number(targetStudentId))) {
            throw new TRPCError({
              code: "FORBIDDEN",
              message: "You do not have permission to park items on another family's student record.",
            });
          }
        }
        try {
          const res = await db.createParkingLotItem({
            studentContactId: targetStudentId,
            title: input.title,
            notes: input.notes,
            category: input.category || "Other",
            priority: input.priority || "Normal",
            status: "Parked",
            spotNumber: input.spotNumber || 1,
            carColor: input.carColor || "blue",
            addedBy: isAdminPreview ? (input.addedBy || "Advocate") : "Parent",
          });
          return { success: true, res };
        } catch (e: any) {
          console.error("Failed to save parking lot item to DB", e);
          return { success: false, error: e?.message || "Failed to persist to DB" };
        }
      }),

    updateParkingLotItem: portalProcedure
      .input(z.object({
        id: z.number(),
        title: z.string().optional(),
        notes: z.string().optional(),
        category: z.string().optional(),
        priority: z.string().optional(),
        status: z.string().optional(),
        spotNumber: z.number().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const isAdminPreview = Boolean((ctx as any).isAdminPreview);
        if (!isAdminPreview) {
          const portalParentId = Number((ctx as any).portalContactId || 0);
          const ownedStudents = portalParentId
            ? await db.getStudentsByParentContactId(portalParentId)
            : [];
          const ownedStudentIds = new Set<number>(ownedStudents.map((s) => Number(s.id)));
          const { parkingLotItems: parkingTable } = await import("../../drizzle/schema");
          const dbConn = await db.getDb();
          const [existing] = dbConn
            ? await dbConn.select().from(parkingTable).where(eq(parkingTable.id, input.id)).limit(1)
            : [];
          if (!existing || !ownedStudentIds.has(Number(existing.studentContactId))) {
            throw new TRPCError({
              code: "FORBIDDEN",
              message: "You do not have permission to update this parking lot item.",
            });
          }
        }
        try {
          await db.updateParkingLotItem(input.id, {
            title: input.title,
            notes: input.notes,
            category: input.category,
            priority: input.priority,
            status: input.status,
            spotNumber: input.spotNumber,
          });
          return { success: true };
        } catch (e: any) {
          console.error("Failed to update parking lot item in DB", e);
          return { success: false, error: e?.message };
        }
      }),

    deleteParkingLotItem: portalProcedure
      .input(z.object({
        id: z.number(),
      }))
      .mutation(async ({ ctx, input }) => {
        const isAdminPreview = Boolean((ctx as any).isAdminPreview);
        if (!isAdminPreview) {
          const portalParentId = Number((ctx as any).portalContactId || 0);
          const ownedStudents = portalParentId
            ? await db.getStudentsByParentContactId(portalParentId)
            : [];
          const ownedStudentIds = new Set<number>(ownedStudents.map((s) => Number(s.id)));
          const { parkingLotItems: parkingTable } = await import("../../drizzle/schema");
          const dbConn = await db.getDb();
          const [existing] = dbConn
            ? await dbConn.select().from(parkingTable).where(eq(parkingTable.id, input.id)).limit(1)
            : [];
          if (!existing || !ownedStudentIds.has(Number(existing.studentContactId))) {
            throw new TRPCError({
              code: "FORBIDDEN",
              message: "You do not have permission to delete this parking lot item.",
            });
          }
        }
        try {
          await db.deleteParkingLotItem(input.id);
          return { success: true };
        } catch (e: any) {
          console.error("Failed to delete parking lot item in DB", e);
          return { success: false, error: e?.message };
        }
      }),

    // ── PG-023-COM: UNIFIED PARENT PORTAL COMMUNICATION CENTER ──────────────
    getCommunicationFeed: portalProcedure
      .input(z.object({
        studentContactId: z.number().optional().nullable(),
        filterType: z.enum(["all", "email", "sms", "portal_message", "call", "unread"]).default("all"),
        searchQuery: z.string().optional(),
        parentContactId: z.number().optional().nullable(),
      }).optional())
      .query(async ({ ctx, input }) => {
        const dbConn = await db.getDb();
        if (!dbConn || process.env.VITEST) {
          // Isolated / In-Memory Vitest mode: return portal-authorized emails only for owned family/students
          const { getPortalAuthorizedEmails } = await import("../services/gmailCommunicationHub");
          const activeParentId = (ctx as any).isAdminPreview ? (input?.parentContactId ?? 1) : ((ctx as any).portalContactId ?? 0);
          const ownedStudents = activeParentId ? await db.getStudentsByParentContactId(activeParentId) : [];
          const ownedIds = ownedStudents.map((s: any) => s.id);
          if (!(ctx as any).isAdminPreview && input?.studentContactId && !ownedIds.includes(input.studentContactId)) {
            throw new TRPCError({ code: "FORBIDDEN", message: "Access denied to another family's student communication feed." });
          }
          const authorizedEmails = await getPortalAuthorizedEmails({
            parentContactId: activeParentId,
            ownedStudentIds: ownedIds,
            filterStudentId: input?.studentContactId,
          });
          let items: Array<{ id: string; type: "email" | "sms" | "portal_message" | "call"; direction: "inbound" | "outbound"; senderName: string; senderAvatar?: string | null; senderRole?: string | null; recipientName?: string; subject?: string | null; body: string; bodyPreview?: string; timestamp: string; dateSortKey: number; dateLabel: string; timeLabel: string; isRead: boolean; deliveryStatus?: string | null; studentId?: number | null; studentName?: string | null; hasAttachments: boolean; attachments?: Array<{ id: string; name: string; url: string; size?: string; mimeType?: string }>; rawThreadId?: string | null; callDurationSeconds?: number | null; callDurationLabel?: string | null; callStatus?: "completed" | "missed" | "voicemail" | "callback_requested" | null; callDirectionLabel?: string | null; callPhoneNumber?: string | null; callTasks?: string[]; callPriorities?: string[]; recordingUrl?: string | null; callTranscript?: string | null; }> = authorizedEmails.map((e) => ({
            id: e.id,
            type: "email" as "email" | "sms" | "portal_message" | "call",
            direction: e.direction,
            senderName: e.fromName || e.fromEmail,
            senderAvatar: null as string | null | undefined,
            senderRole: (e.direction === "outbound" ? "Advocate" : "Parent") as string | null | undefined,
            recipientName: e.toEmails.join(", "),
            subject: (e.subject || null) as string | null,
            body: e.bodyHtml || e.bodyText,
            bodyPreview: e.snippet,
            timestamp: e.timestamp,
            dateSortKey: e.epochMs,
            dateLabel: "Recent",
            timeLabel: new Date(e.timestamp).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }),
            isRead: e.isRead,
            deliveryStatus: "Delivered" as string | null | undefined,
            studentId: e.studentContactId,
            studentName: e.studentName,
            hasAttachments: e.hasAttachments,
            attachments: e.attachments.map((a) => ({ id: a.id, name: a.fileName, url: a.url || "#", mimeType: a.mimeType })),
            rawThreadId: (e.gmailThreadId || null) as string | null | undefined,
          }));
          if (input?.filterType === "sms" || input?.filterType === "portal_message" || input?.filterType === "call") items = [];
          if (input?.filterType === "unread") items = items.filter((i) => !i.isRead);
          if (input?.searchQuery?.trim()) {
            const q = input.searchQuery.toLowerCase().trim();
            items = items.filter((i) => i.body.toLowerCase().includes(q) || (i.subject && i.subject.toLowerCase().includes(q)));
          }
          return {
            primaryContact: { id: activeParentId, name: "Family Account", firstName: "Family", lastName: "Account", email: null, phone: null },
            students: ownedStudents.map((s: any) => ({ id: s.id, firstName: s.firstName, lastName: s.lastName, fullName: `${s.firstName} ${s.lastName}`.trim(), gradeLevel: s.gradeLevel })),
            channels: { emailConnected: true, smsConnected: true, primaryPhone: null },
            timeline: items,
            recentAttachments: [],
            totalUnreadCount: items.filter((i) => !i.isRead).length,
          };
        }

        const {
          contacts: contactsTable,
          callLogs: callLogsTable,
          messages: messagesTable,
          users: usersTable,
          quoSettings: quoSettingsTable,
          clientFiles: clientFilesTable
        } = await import("../../drizzle/schema");

        // 1. Resolve active parent contact ID
        let parentContactId: number | null = (ctx as any).portalContactId;

        if ((ctx as any).isAdminPreview) {
          if (input?.parentContactId) {
            parentContactId = input.parentContactId;
          } else if (input?.studentContactId) {
            const [student] = await dbConn
              .select({ parentContactId: contactsTable.parentContactId })
              .from(contactsTable)
              .where(eq(contactsTable.id, input.studentContactId))
              .limit(1);
            if (student?.parentContactId) {
              parentContactId = student.parentContactId;
            }
          }
          // Fallback in admin preview: find first parent contact or fallback to 1
          if (!parentContactId) {
            const [firstParent] = await dbConn
              .select({ id: contactsTable.id })
              .from(contactsTable)
              .where(or(eq(contactsTable.jobTitle, "Parent"), eq(contactsTable.jobTitle, "parent")))
              .limit(1);
            parentContactId = firstParent?.id ?? 1;
          }
        }

        if (!parentContactId) {
          return {
            primaryContact: { id: 0, name: "Family Account", firstName: "Family", lastName: "Account", email: null, phone: null },
            students: [],
            channels: { emailConnected: false, smsConnected: false, primaryPhone: null },
            timeline: [],
            recentAttachments: [],
            totalUnreadCount: 0,
          };
        }

        // 2. Fetch primary contact details
        const [parentContact] = await dbConn
          .select()
          .from(contactsTable)
          .where(eq(contactsTable.id, parentContactId))
          .limit(1);

        const parentName = parentContact ? `${parentContact.firstName} ${parentContact.lastName}`.trim() : "Family Account";
        const parentFirstName = parentContact?.firstName || "Family";
        const parentLastName = parentContact?.lastName || "";
        const parentEmail = parentContact?.email || null;
        const parentPhone = parentContact?.phone || null;

        // 3. Fetch linked students
        const linkedStudents = await dbConn
          .select({
            id: contactsTable.id,
            firstName: contactsTable.firstName,
            lastName: contactsTable.lastName,
            gradeLevel: contactsTable.gradeLevel,
          })
          .from(contactsTable)
          .where(eq(contactsTable.parentContactId, parentContactId));

        const studentIds = linkedStudents.map((s) => s.id);
        const studentMap = new Map<number, { id: number; firstName: string; lastName: string; fullName: string; gradeLevel?: string | null }>(
          linkedStudents.map((s) => [s.id, { ...s, fullName: `${s.firstName} ${s.lastName}`.trim() }])
        );

        // 4. Verify connected communication channels
        const [ownerUser] = await dbConn
          .select({
            id: usersTable.id,
            name: usersTable.name,
            email: usersTable.email,
            phone: usersTable.phone,
            gmailUser: usersTable.gmailUser,
            gmailAppPassword: usersTable.gmailAppPassword,
          })
          .from(usersTable)
          .where(eq(usersTable.role, "admin"))
          .limit(1);

        const emailConnected = !!(ownerUser?.gmailUser && ownerUser?.gmailAppPassword);

        const [quoSetting] = await dbConn.select().from(quoSettingsTable).limit(1);
        const smsConnected = quoSetting?.status === "connected" || !!quoSetting?.primaryPhoneNumber;
        const primaryPhone = quoSetting?.primaryPhoneNumber || ownerUser?.phone || "+1 (770) 555-0199";

        // 5. Staff users map for sender attribution
        const staffUsers = await dbConn
          .select({
            id: usersTable.id,
            name: usersTable.name,
            email: usersTable.email,
            role: usersTable.role,
          })
          .from(usersTable);
        const staffMap = new Map<number, { id: number; name: string | null; email: string | null; role: string }>(
          staffUsers.map((u) => [u.id, u])
        );

        // 6. Query CallLogs for SMS and Email records (associated IDs + unassigned family phone SMS)
        const allAssociatedIds = [parentContactId, ...studentIds];
        const rawCallLogs = await dbConn
          .select()
          .from(callLogsTable)
          .where(
            or(
              inArray(callLogsTable.contactId, allAssociatedIds),
              inArray(callLogsTable.studentId, allAssociatedIds)
            )
          )
          .orderBy(desc(callLogsTable.createdAt))
          .limit(200);

        const normalizeDigits = (val?: string | null) => (val || "").replace(/\D/g, "").slice(-10);
        const parentPhoneDigits = normalizeDigits(parentPhone);
        if (parentPhoneDigits.length === 10) {
          const existingLogIds = new Set(rawCallLogs.map((r) => r.id));
          const unassignedSmsLogs = await dbConn
            .select()
            .from(callLogsTable)
            .where(and(isNull(callLogsTable.contactId), isNull(callLogsTable.studentId)))
            .orderBy(desc(callLogsTable.createdAt))
            .limit(100);
          for (const log of unassignedSmsLogs) {
            if (existingLogIds.has(log.id)) continue;
            const looksSmsOrCall =
              Boolean(log.smsBody) ||
              log.eventType?.startsWith("message") ||
              log.eventType === "sms" ||
              log.eventType?.startsWith("call") ||
              log.eventType === "callback.requested" ||
              Boolean(log.isVoicemail) ||
              Boolean(log.isMissed) ||
              Boolean(log.recordingUrl) ||
              (Number(log.durationSeconds) || 0) > 0;
            if (!looksSmsOrCall) continue;
            if (
              normalizeDigits(log.fromNumber) === parentPhoneDigits ||
              normalizeDigits(log.toNumber) === parentPhoneDigits
            ) {
              rawCallLogs.push(log);
            }
          }
        }

        // 7. Query Messages for direct portal messages (matching parent's user account AND legacy contact ID safely)
        const clientUserIdSet = new Set<number>();
        const normalizedParentEmail = parentEmail?.trim().toLowerCase() || null;
        if (normalizedParentEmail) {
          for (const u of staffUsers) {
            if (u.id === ownerUser?.id) continue;
            if (u.role === "admin") continue;
            if (u.email?.trim().toLowerCase() === normalizedParentEmail) {
              clientUserIdSet.add(u.id);
            }
          }
        }
        const ctxUserId = !(ctx as any).isAdminPreview ? Number((ctx as any).user?.id) : NaN;
        if (Number.isFinite(ctxUserId) && ctxUserId > 0 && ctxUserId !== ownerUser?.id) {
          clientUserIdSet.add(ctxUserId);
        }
        const clientUserIds = Array.from(clientUserIdSet);
        const messageConditions: Array<SQL | undefined> = [];
        if (clientUserIds.length > 0) {
          messageConditions.push(
            inArray(messagesTable.senderId, clientUserIds),
            inArray(messagesTable.recipientId, clientUserIds)
          );
        }
        const parentIdMatchesStaff = staffMap.has(parentContactId) && staffMap.get(parentContactId)?.role !== "client";
        if (!parentIdMatchesStaff) {
          messageConditions.push(
            eq(messagesTable.senderId, parentContactId),
            eq(messagesTable.recipientId, parentContactId)
          );
        } else if (ownerUser?.id && parentContactId === ownerUser.id) {
          messageConditions.push(
            and(eq(messagesTable.senderId, parentContactId), eq(messagesTable.recipientId, ownerUser.id))
          );
        }

        const rawMessages = messageConditions.length > 0
          ? await dbConn
              .select()
              .from(messagesTable)
              .where(or(...messageConditions))
              .orderBy(desc(messagesTable.createdAt))
              .limit(150)
          : [];

        // Helper date formatters
        const now = new Date();
        const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const startOfYesterday = new Date(startOfToday.getTime() - 24 * 60 * 60 * 1000);

        const formatDateLabel = (date: Date): string => {
          if (date >= startOfToday) return "Today";
          if (date >= startOfYesterday) return "Yesterday";
          return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: date.getFullYear() !== now.getFullYear() ? "numeric" : undefined });
        };

        const formatTimeLabel = (date: Date): string => {
          return date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true });
        };

        const normalizeDedupText = (val: string | null | undefined): string =>
          (val || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().toLowerCase();

        // 8. Normalize into unified timeline (Messages + Email + Text/SMS + Calls in one thread)
        const timelineItems: Array<{
          id: string;
          type: "email" | "sms" | "portal_message" | "call";
          direction: "inbound" | "outbound";
          senderName: string;
          senderAvatar?: string | null;
          senderRole?: string | null;
          recipientName?: string;
          subject?: string | null;
          body: string;
          bodyPreview?: string;
          timestamp: string;
          dateSortKey: number;
          dateLabel: string;
          timeLabel: string;
          isRead: boolean;
          deliveryStatus?: string | null;
          studentId?: number | null;
          studentName?: string | null;
          hasAttachments: boolean;
          attachments?: Array<{ id: string; name: string; url: string; size?: string; mimeType?: string }>;
          rawThreadId?: string | null;
          callDurationSeconds?: number | null;
          callDurationLabel?: string | null;
          callStatus?: "completed" | "missed" | "voicemail" | "callback_requested" | null;
          callDirectionLabel?: string | null;
          callPhoneNumber?: string | null;
          callTasks?: string[];
          callPriorities?: string[];
          recordingUrl?: string | null;
          callTranscript?: string | null;
        }> = [];

        const seenGmailMessageIds = new Set<string>();
        const callLogSignatures: Array<{ normBody: string; normWithSubject: string; epochMs: number }> = [];

        // Process callLogs (Email, SMS/Text, Phone Calls, and any legacy portal_message logs)
        for (const log of rawCallLogs) {
          let payload: any = log.rawPayload || {};
          if (typeof payload === "string" && payload.trim().startsWith("{")) {
            try { payload = JSON.parse(payload); } catch { payload = {}; }
          }
          const isEmail = log.eventType?.startsWith("email") || payload?.channel === "email";
          const isPortalMessageLog = !isEmail && payload?.channel === "portal_message";
          const isSms =
            !isEmail &&
            !isPortalMessageLog &&
            (Boolean(log.smsBody) || log.eventType?.startsWith("message") || log.eventType === "sms" || payload?.channel === "sms");
          const isCall =
            !isEmail &&
            !isPortalMessageLog &&
            !isSms &&
            (Boolean(log.eventType?.startsWith("call")) ||
              log.eventType === "callback.requested" ||
              Boolean(log.isVoicemail) ||
              Boolean(log.isMissed) ||
              Boolean(log.recordingUrl) ||
              Boolean(log.summary) ||
              Boolean(log.transcript) ||
              (Number(log.durationSeconds) || 0) > 0 ||
              payload?.type === "callback_request" ||
              payload?.channel === "call" ||
              payload?.channel === "voice");

          if (!isEmail && !isPortalMessageLog && !isSms && !isCall) continue;

          const createdAtDate = log.createdAt ? new Date(log.createdAt) : new Date();
          const direction = log.direction === "outbound" ? "outbound" : "inbound";
          const linkedStudent = log.studentId ? studentMap.get(log.studentId) : null;
          const parentIsRead = direction === "inbound" ? true : (payload?.isRead ?? true);

          let senderName = direction === "inbound" ? parentName : (ownerUser?.name || "Waypoint Advocates");
          if (direction === "outbound" && payload?.senderEmployeeName) {
            senderName = payload.senderEmployeeName;
          } else if (direction === "outbound" && payload?.senderEmployeeId) {
            const matchedStaff = staffMap.get(payload.senderEmployeeId);
            if (matchedStaff?.name) senderName = matchedStaff.name;
          }

          if (isEmail) {
            // WAP 1B.1 Section 8: Synchronized Gmail messages default to internal-only and must not appear in Parent Portal unless explicitly portalVisible
            const isGmailSynced = Boolean(payload?.gmailMessageId || (log.quoCallId && log.quoCallId.startsWith("gmail:")));
            if (isGmailSynced && payload?.portalVisible !== true) {
              continue;
            }
            if (payload?.gmailMessageId) seenGmailMessageIds.add(String(payload.gmailMessageId));
            if (log.quoCallId && log.quoCallId.startsWith("gmail:")) {
              seenGmailMessageIds.add(log.quoCallId.replace(/^gmail:/, ""));
            }
            const subject = payload?.subject || log.summary || "Waypoint Update";
            const body = payload?.body || log.transcript || log.smsBody || "";
            const attachments = Array.isArray(payload?.attachments) ? payload.attachments : [];

            callLogSignatures.push({
              normBody: normalizeDedupText(body),
              normWithSubject: normalizeDedupText(`[${subject}] ${body}`),
              epochMs: createdAtDate.getTime(),
            });

            timelineItems.push({
              id: `email-${log.id}`,
              type: "email",
              direction,
              senderName,
              senderAvatar: null,
              senderRole: direction === "outbound" ? "Advocate" : "Parent",
              recipientName: direction === "outbound" ? parentName : (ownerUser?.name || "Waypoint Advocates"),
              subject,
              body,
              bodyPreview: body.length > 180 ? `${body.slice(0, 180)}...` : body,
              timestamp: createdAtDate.toISOString(),
              dateSortKey: createdAtDate.getTime(),
              dateLabel: formatDateLabel(createdAtDate),
              timeLabel: formatTimeLabel(createdAtDate),
              isRead: parentIsRead,
              deliveryStatus: "Delivered",
              studentId: linkedStudent?.id || null,
              studentName: linkedStudent?.fullName || null,
              hasAttachments: attachments.length > 0,
              attachments,
              rawThreadId: payload?.threadId || String(log.id),
            });
          } else if (isPortalMessageLog) {
            const body = log.smsBody || payload?.body || "";
            callLogSignatures.push({
              normBody: normalizeDedupText(body),
              normWithSubject: normalizeDedupText(body),
              epochMs: createdAtDate.getTime(),
            });
            timelineItems.push({
              id: `msg-log-${log.id}`,
              type: "portal_message",
              direction,
              senderName,
              senderAvatar: null,
              senderRole: direction === "outbound" ? "Advocate" : "Parent",
              recipientName: direction === "outbound" ? parentName : (ownerUser?.name || "Waypoint Advocates"),
              subject: null,
              body,
              bodyPreview: body,
              timestamp: createdAtDate.toISOString(),
              dateSortKey: createdAtDate.getTime(),
              dateLabel: formatDateLabel(createdAtDate),
              timeLabel: formatTimeLabel(createdAtDate),
              isRead: parentIsRead,
              deliveryStatus: direction === "inbound" ? "Delivered" : null,
              studentId: linkedStudent?.id || null,
              studentName: linkedStudent?.fullName || null,
              hasAttachments: false,
              attachments: [],
              rawThreadId: String(log.id),
            });
          } else if (isSms) {
            const body = log.smsBody || payload?.body || "";
            callLogSignatures.push({
              normBody: normalizeDedupText(body),
              normWithSubject: normalizeDedupText(body),
              epochMs: createdAtDate.getTime(),
            });
            timelineItems.push({
              id: `sms-${log.id}`,
              type: "sms",
              direction,
              senderName,
              senderAvatar: null,
              senderRole: direction === "outbound" ? "Advocate" : "Parent",
              recipientName: direction === "outbound" ? parentName : (ownerUser?.name || "Waypoint Advocates"),
              subject: null,
              body,
              bodyPreview: body,
              timestamp: createdAtDate.toISOString(),
              dateSortKey: createdAtDate.getTime(),
              dateLabel: formatDateLabel(createdAtDate),
              timeLabel: formatTimeLabel(createdAtDate),
              isRead: parentIsRead,
              deliveryStatus: direction === "inbound" ? "Delivered" : null,
              studentId: linkedStudent?.id || null,
              studentName: linkedStudent?.fullName || null,
              hasAttachments: false,
              attachments: [],
              rawThreadId: String(log.id),
            });
          } else if (isCall) {
            const callData =
              payload?.data?.resource ||
              payload?.data?.object ||
              payload?.data ||
              payload?.call ||
              {};
            const voicemailData = callData?.voicemail || payload?.voicemail;
            const isCallbackRequest =
              log.eventType === "callback.requested" || payload?.type === "callback_request";
            const isVoicemailCall = Boolean(
              log.isVoicemail || voicemailData || callData?.isVoicemail || payload?.isVoicemail || log.voicemailTranscript
            );
            const isMissedCall = Boolean(
              log.isMissed ||
                log.eventType === "call.missed" ||
                ["missed", "no-answer", "unanswered", "busy", "canceled"].includes(callData?.status) ||
                callData?.answered === false
            );

            let durationSeconds = Number(log.durationSeconds) || 0;
            if (durationSeconds === 0) {
              if (typeof voicemailData?.duration === "number" && voicemailData.duration > 0) {
                durationSeconds = Math.round(voicemailData.duration);
              } else if (
                Array.isArray(callData?.media) &&
                typeof callData.media[0]?.duration === "number" &&
                callData.media[0].duration > 0
              ) {
                durationSeconds = Math.round(callData.media[0].duration);
              } else if (callData?.answeredAt && callData?.completedAt) {
                const diff = Math.round(
                  (new Date(callData.completedAt).getTime() - new Date(callData.answeredAt).getTime()) / 1000
                );
                if (diff > 0 && !Number.isNaN(diff)) durationSeconds = diff;
              }
            }

            let recordingUrl: string | null = log.recordingUrl || null;
            if (!recordingUrl && typeof voicemailData?.url === "string" && voicemailData.url) {
              recordingUrl = voicemailData.url;
            } else if (!recordingUrl && Array.isArray(callData?.media) && callData.media[0]?.url) {
              recordingUrl = String(callData.media[0].url);
            }

            const insights = extractCallCommunicationInsights({
              summary: log.summary,
              transcript: log.transcript,
              voicemailTranscript: log.voicemailTranscript,
              rawPayload: payload,
              isMissed: isMissedCall,
              isVoicemail: isVoicemailCall,
              isCallbackRequest,
              callbackStatus: log.callbackStatus,
              durationSeconds,
              direction,
            });

            const fullBody = (log.summary || log.voicemailTranscript || insights.shortSummary || "").trim();
            const phoneDisplay =
              direction === "inbound"
                ? log.fromNumber || parentPhone || null
                : log.toNumber || parentPhone || null;

            timelineItems.push({
              id: `call-${log.id}`,
              type: "call",
              direction,
              senderName,
              senderAvatar: null,
              senderRole: direction === "outbound" ? "Advocate" : "Parent",
              recipientName: direction === "outbound" ? parentName : (ownerUser?.name || "Waypoint Advocates"),
              subject: insights.callDirectionLabel,
              body: fullBody || insights.shortSummary,
              bodyPreview: insights.shortSummary,
              timestamp: createdAtDate.toISOString(),
              dateSortKey: createdAtDate.getTime(),
              dateLabel: formatDateLabel(createdAtDate),
              timeLabel: formatTimeLabel(createdAtDate),
              isRead: parentIsRead,
              deliveryStatus: insights.callDirectionLabel,
              studentId: linkedStudent?.id || null,
              studentName: linkedStudent?.fullName || null,
              hasAttachments: false,
              attachments: [],
              rawThreadId: log.quoCallId || String(log.id),
              callDurationSeconds: durationSeconds > 0 ? durationSeconds : null,
              callDurationLabel: insights.durationLabel,
              callStatus: insights.callStatus,
              callDirectionLabel: insights.callDirectionLabel,
              callPhoneNumber: phoneDisplay,
              callTasks: insights.tasksNeeded,
              callPriorities: insights.priorityItems,
              recordingUrl,
              callTranscript: log.transcript || log.voicemailTranscript || null,
            });
          }
        }

        // Merge portal-authorized emails from Gmail Communication Hub (deduped against callLogs)
        try {
          const { getPortalAuthorizedEmails } = await import("../services/gmailCommunicationHub");
          const hubEmails = await getPortalAuthorizedEmails({
            parentContactId,
            ownedStudentIds: studentIds,
            filterStudentId: null,
          });
          for (const e of hubEmails) {
            if (seenGmailMessageIds.has(e.gmailMessageId) || seenGmailMessageIds.has(e.id)) continue;
            const normHubBody = normalizeDedupText(e.bodyText || e.bodyHtml || e.snippet);
            const alreadyInLogs = callLogSignatures.some(
              (sig) =>
                Math.abs(sig.epochMs - e.epochMs) <= 15_000 &&
                sig.normBody.length > 0 &&
                (sig.normBody === normHubBody || normHubBody.startsWith(sig.normBody.slice(0, 80)))
            );
            if (alreadyInLogs) continue;
            seenGmailMessageIds.add(e.gmailMessageId);
            const emailDate = new Date(e.timestamp);
            timelineItems.push({
              id: `gmail-${e.gmailMessageId || e.id}`,
              type: "email",
              direction: e.direction,
              senderName: e.fromName || e.fromEmail,
              senderAvatar: null,
              senderRole: e.direction === "outbound" ? "Advocate" : "Parent",
              recipientName: e.toEmails.join(", "),
              subject: e.subject || "Waypoint Update",
              body: e.bodyHtml || e.bodyText,
              bodyPreview: e.snippet,
              timestamp: emailDate.toISOString(),
              dateSortKey: e.epochMs,
              dateLabel: formatDateLabel(emailDate),
              timeLabel: formatTimeLabel(emailDate),
              isRead: e.direction === "inbound" ? true : e.isRead,
              deliveryStatus: "Delivered",
              studentId: e.studentContactId,
              studentName: e.studentName,
              hasAttachments: e.hasAttachments,
              attachments: e.attachments.map((a) => ({ id: a.id, name: a.fileName, url: a.url || "#", mimeType: a.mimeType })),
              rawThreadId: e.gmailThreadId || e.id,
            });
          }
        } catch (hubErr) {
          console.warn("[Communication] Gmail hub merge warning:", hubErr);
        }

        // Process messages (direct portal messages, deduplicating legacy mirrored callLog writes)
        for (const msg of rawMessages) {
          const createdAtDate = msg.createdAt ? new Date(msg.createdAt) : new Date();
          const epochMs = createdAtDate.getTime();
          const normMsg = normalizeDedupText(msg.content);

          const isLegacyMirroredCopy = callLogSignatures.some(
            (sig) =>
              Math.abs(sig.epochMs - epochMs) <= 15_000 &&
              normMsg.length > 0 &&
              (normMsg === sig.normBody || normMsg === sig.normWithSubject)
          );
          if (isLegacyMirroredCopy) continue;

          const isFromClientUser = clientUserIdSet.has(msg.senderId);
          const senderStaff = staffMap.get(msg.senderId);
          const isOutbound =
            !isFromClientUser &&
            ((Boolean(ownerUser?.id) && msg.senderId === ownerUser!.id && msg.recipientId !== ownerUser!.id) ||
              (Boolean(senderStaff) && senderStaff!.role !== "client" && msg.senderId !== parentContactId));
          const direction = isOutbound ? "outbound" : "inbound";
          const senderName = isOutbound ? (senderStaff?.name || ownerUser?.name || "Waypoint Advocates") : parentName;

          timelineItems.push({
            id: `msg-${msg.id}`,
            type: "portal_message",
            direction,
            senderName,
            senderAvatar: null,
            senderRole: isOutbound ? "Advocate" : "Parent",
            recipientName: isOutbound ? parentName : (ownerUser?.name || "Waypoint Advocates"),
            subject: null,
            body: msg.content,
            bodyPreview: msg.content,
            timestamp: createdAtDate.toISOString(),
            dateSortKey: epochMs,
            dateLabel: formatDateLabel(createdAtDate),
            timeLabel: formatTimeLabel(createdAtDate),
            isRead: isOutbound ? Boolean(msg.isRead) : true,
            deliveryStatus: !isOutbound ? "Delivered" : null,
            studentId: null,
            studentName: null,
            hasAttachments: false,
            attachments: [],
            rawThreadId: String(msg.id),
          });
        }

        // Sort timeline items newest first (client reverses into chronological chat thread)
        timelineItems.sort((a, b) => b.dateSortKey - a.dateSortKey);

        // 9. Query recent attachments across communication & student files
        const recentAttachments: Array<{
          id: string;
          name: string;
          url: string;
          uploadedAt: string;
          dateLabel: string;
          timeLabel: string;
          studentId?: number | null;
          studentName?: string | null;
        }> = [];

        // Attachments from timeline
        for (const item of timelineItems) {
          if (item.attachments && item.attachments.length > 0) {
            for (const att of item.attachments) {
              recentAttachments.push({
                id: att.id,
                name: att.name,
                url: att.url,
                uploadedAt: item.timestamp,
                dateLabel: item.dateLabel,
                timeLabel: item.timeLabel,
                studentId: item.studentId,
                studentName: item.studentName,
              });
            }
          }
        }

        // Also include real client-visible files from clientFiles for linked students (strictly filtering internal advocate files)
        if (studentIds.length > 0) {
          const rawClientFiles = await dbConn
            .select()
            .from(clientFilesTable)
            .where(inArray(clientFilesTable.clientId, studentIds))
            .orderBy(desc(clientFilesTable.uploadedAt))
            .limit(20);

          const visibleClientFiles = (ctx as any).isAdminPreview
            ? rawClientFiles
            : await db.filterFilesVisibleToClient(rawClientFiles);

          for (const cf of visibleClientFiles.slice(0, 10)) {
            const cfDate = cf.uploadedAt ? new Date(cf.uploadedAt) : new Date();
            const student = studentMap.get(cf.clientId);
            recentAttachments.push({
              id: `cf-${cf.id}`,
              name: cf.fileName,
              url: cf.fileUrl,
              uploadedAt: cfDate.toISOString(),
              dateLabel: formatDateLabel(cfDate),
              timeLabel: formatTimeLabel(cfDate),
              studentId: cf.clientId,
              studentName: student?.fullName || null,
            });
          }
        }

        // Deduplicate attachments by name
        const seenAttachmentNames = new Set<string>();
        const uniqueAttachments = recentAttachments.filter((att) => {
          if (seenAttachmentNames.has(att.name)) return false;
          seenAttachmentNames.add(att.name);
          return true;
        }).slice(0, 8);

        // 10. Filter timeline if filters applied (retaining family-wide items when viewing a student)
        let filteredTimeline = timelineItems;

        if (input?.studentContactId) {
          filteredTimeline = filteredTimeline.filter(
            (item) => item.studentId === input.studentContactId || item.studentId == null
          );
        }

        if (input?.filterType === "email") {
          filteredTimeline = filteredTimeline.filter((item) => item.type === "email");
        } else if (input?.filterType === "sms") {
          filteredTimeline = filteredTimeline.filter((item) => item.type === "sms");
        } else if (input?.filterType === "portal_message") {
          filteredTimeline = filteredTimeline.filter((item) => item.type === "portal_message");
        } else if (input?.filterType === "call") {
          filteredTimeline = filteredTimeline.filter((item) => item.type === "call");
        } else if (input?.filterType === "unread") {
          filteredTimeline = filteredTimeline.filter((item) => !item.isRead);
        }

        if (input?.searchQuery?.trim()) {
          const q = input.searchQuery.toLowerCase().trim();
          filteredTimeline = filteredTimeline.filter((item) => {
            const channelText =
              item.type === "email"
                ? "email"
                : item.type === "sms"
                  ? "text sms"
                  : item.type === "call"
                    ? `call phone ${item.callDirectionLabel || ""}`.toLowerCase()
                    : "portal message";
            return (
              item.body.toLowerCase().includes(q) ||
              (item.bodyPreview && item.bodyPreview.toLowerCase().includes(q)) ||
              (item.subject && item.subject.toLowerCase().includes(q)) ||
              item.senderName.toLowerCase().includes(q) ||
              channelText.includes(q) ||
              (item.callTasks && item.callTasks.some((t) => t.toLowerCase().includes(q))) ||
              (item.callPriorities && item.callPriorities.some((p) => p.toLowerCase().includes(q))) ||
              (item.studentName && item.studentName.toLowerCase().includes(q)) ||
              (item.attachments && item.attachments.some((a) => a.name.toLowerCase().includes(q)))
            );
          });
        }

        const totalUnreadCount = timelineItems.filter((i) => !i.isRead).length;

        return {
          primaryContact: {
            id: parentContactId,
            name: parentName,
            firstName: parentFirstName,
            lastName: parentLastName,
            email: parentEmail,
            phone: parentPhone,
          },
          students: linkedStudents.map((s) => ({
            id: s.id,
            firstName: s.firstName,
            lastName: s.lastName,
            fullName: `${s.firstName} ${s.lastName}`.trim(),
            gradeLevel: s.gradeLevel,
          })),
          channels: {
            emailConnected,
            smsConnected,
            primaryPhone,
          },
          timeline: filteredTimeline,
          recentAttachments: uniqueAttachments,
          totalUnreadCount,
        };
      }),

    sendCommunication: portalProcedure
      .input(z.object({
        type: z.enum(["email", "sms", "portal_message"]),
        studentContactId: z.number().optional().nullable(),
        subject: z.string().optional(),
        body: z.string().min(1, "Message cannot be empty"),
        parentContactId: z.number().optional().nullable(),
      }))
      .mutation(async ({ ctx, input }) => {
        const dbConn = await db.getDb();
        if (!dbConn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Database unavailable" });

        const {
          contacts: contactsTable,
          callLogs: callLogsTable,
          messages: messagesTable,
          users: usersTable,
        } = await import("../../drizzle/schema");

        let parentContactId: number | null = (ctx as any).portalContactId;
        if ((ctx as any).isAdminPreview) {
          parentContactId = input.parentContactId || 1;
        }

        if (!parentContactId) throw new TRPCError({ code: "UNAUTHORIZED", message: "Portal parent identity required" });

        const [parent] = await dbConn.select().from(contactsTable).where(eq(contactsTable.id, parentContactId)).limit(1);
        const parentName = parent ? `${parent.firstName} ${parent.lastName}`.trim() : "Parent Client";
        const [ownerUser] = await dbConn.select().from(usersTable).where(eq(usersTable.role, "admin")).limit(1);

        const isEmail = input.type === "email";
        const isPortalMessage = input.type === "portal_message";
        let createdRecordId = "ok";

        if (isPortalMessage) {
          // Canonical single write to messages table for direct portal messages (no duplicate SMS mirror)
          let senderParticipantId = parentContactId;
          const ctxUserId = !(ctx as any).isAdminPreview ? Number((ctx as any).user?.id) : NaN;
          if (Number.isFinite(ctxUserId) && ctxUserId > 0 && ctxUserId !== ownerUser?.id) {
            senderParticipantId = ctxUserId;
          } else if (parent?.email) {
            const [matchedUser] = await dbConn
              .select({ id: usersTable.id, role: usersTable.role })
              .from(usersTable)
              .where(eq(usersTable.email, parent.email))
              .limit(1);
            if (matchedUser?.id && matchedUser.id !== ownerUser?.id && matchedUser.role !== "admin") {
              senderParticipantId = matchedUser.id;
            }
          }

          const [msgRecord] = await dbConn
            .insert(messagesTable)
            .values({
              senderId: senderParticipantId,
              recipientId: ownerUser?.id || 1,
              content: input.body,
              isRead: false,
            })
            .returning();
          if (msgRecord?.id) createdRecordId = `msg-${msgRecord.id}`;
        } else {
          // Canonical single write to callLogs for Email and Text (SMS) (no duplicate mirror in messages table)
          const eventType = isEmail ? "email.received" : "message.received";
          const [record] = await dbConn.insert(callLogsTable).values({
            ownerId: ownerUser?.id || 1,
            contactId: parentContactId,
            studentId: input.studentContactId || undefined,
            fromNumber: parent?.phone || undefined,
            toNumber: ownerUser?.phone || undefined,
            direction: "inbound",
            eventType,
            smsBody: input.body,
            summary: input.subject || `${isEmail ? "Email" : "Text (SMS)"} from ${parentName}`,
            status: "assigned",
            rawPayload: {
              channel: input.type,
              subject: input.subject || null,
              body: input.body,
              fromName: parentName,
              fromEmail: parent?.email || null,
              fromPhone: parent?.phone || null,
              isRead: false,
              parentRead: true,
              portalVisible: true,
              sentAt: new Date().toISOString(),
            },
          }).returning();
          if (record?.id) createdRecordId = `${isEmail ? "email" : "sms"}-${record.id}`;
        }

        // Notify owner
        const channelTitle = isEmail ? "Email" : isPortalMessage ? "Portal Message" : "Text (SMS)";
        try {
          await notifyOwner({
            title: `New ${channelTitle} from ${parentName}`,
            content: (input.subject ? `Subject: ${input.subject}\n` : "") + input.body.slice(0, 180),
          });
        } catch (err) {
          console.warn("[Communication] Notification to owner warning:", err);
        }

        return { success: true, id: createdRecordId };
      }),

    requestCallback: portalProcedure
      .input(z.object({
        phone: z.string().optional(),
        preferredTime: z.string().optional(),
        note: z.string().optional(),
        studentContactId: z.number().optional().nullable(),
        parentContactId: z.number().optional().nullable(),
      }))
      .mutation(async ({ ctx, input }) => {
        const dbConn = await db.getDb();
        if (!dbConn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Database unavailable" });

        const { contacts: contactsTable, callLogs: callLogsTable, users: usersTable } = await import("../../drizzle/schema");

        let parentContactId: number | null = (ctx as any).portalContactId;
        if ((ctx as any).isAdminPreview) {
          parentContactId = input.parentContactId || 1;
        }

        const [parent] = parentContactId
          ? await dbConn.select().from(contactsTable).where(eq(contactsTable.id, parentContactId)).limit(1)
          : [null];

        const parentName = parent ? `${parent.firstName} ${parent.lastName}`.trim() : "Parent Client";
        const callbackPhone = input.phone || parent?.phone || "(Not provided)";
        const [ownerUser] = await dbConn.select().from(usersTable).where(eq(usersTable.role, "admin")).limit(1);

        await dbConn.insert(callLogsTable).values({
          ownerId: ownerUser?.id || 1,
          contactId: parentContactId || undefined,
          studentId: input.studentContactId || undefined,
          fromNumber: callbackPhone,
          direction: "inbound",
          eventType: "callback.requested",
          isMissed: true,
          callbackStatus: "pending",
          summary: `Callback requested by ${parentName}: ${input.preferredTime || "ASAP"} — ${input.note || "General Inquiry"}`,
          rawPayload: {
            type: "callback_request",
            preferredTime: input.preferredTime,
            note: input.note,
            phone: callbackPhone,
            requestedAt: new Date().toISOString(),
          },
        });

        try {
          await notifyOwner({
            title: `Callback Request from ${parentName}`,
            content: `Phone: ${callbackPhone} | Time: ${input.preferredTime || "ASAP"} | Note: ${input.note || "None"}`,
          });
        } catch (err) {
          console.warn("[Communication] Callback notification warning:", err);
        }

        return { success: true, message: "Callback request submitted! Our team will reach out within 1 business day." };
      }),

    markCommunicationRead: portalProcedure
      .input(z.object({
        id: z.string(),
      }))
      .mutation(async ({ input }) => {
        const dbConn = await db.getDb();
        if (!dbConn) return { success: false };

        const { callLogs: callLogsTable, messages: messagesTable } = await import("../../drizzle/schema");

        if (input.id.startsWith("msg-log-")) {
          const numId = parseInt(input.id.replace("msg-log-", ""), 10);
          if (!isNaN(numId)) {
            const [log] = await dbConn.select().from(callLogsTable).where(eq(callLogsTable.id, numId)).limit(1);
            if (log) {
              const payload = (log.rawPayload as any) || {};
              await dbConn.update(callLogsTable).set({ rawPayload: { ...payload, isRead: true } }).where(eq(callLogsTable.id, numId));
            }
          }
        } else if (input.id.startsWith("msg-")) {
          const numId = parseInt(input.id.replace("msg-", ""), 10);
          if (!isNaN(numId)) {
            await dbConn.update(messagesTable).set({ isRead: true }).where(eq(messagesTable.id, numId));
          }
        } else if (input.id.startsWith("email-") || input.id.startsWith("sms-") || input.id.startsWith("call-")) {
          const numId = parseInt(input.id.replace(/^(email|sms|call)-/, ""), 10);
          if (!isNaN(numId)) {
            // Updated rawPayload isRead
            const [log] = await dbConn.select().from(callLogsTable).where(eq(callLogsTable.id, numId)).limit(1);
            if (log) {
              const payload = (log.rawPayload as any) || {};
              await dbConn.update(callLogsTable).set({ rawPayload: { ...payload, isRead: true } }).where(eq(callLogsTable.id, numId));
            }
          }
        } else if (input.id.startsWith("gmail-")) {
          try {
            const { markEmailOrThreadRead } = await import("../services/gmailCommunicationHub");
            await markEmailOrThreadRead({ gmailMessageId: input.id.replace("gmail-", ""), isRead: true });
          } catch (err) {
            console.warn("[Communication] Gmail mark read warning:", err);
          }
        }
        return { success: true };
      }),

});
