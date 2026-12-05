import { z } from "zod";
import * as db from "../db";
import { eq, and, asc, desc, inArray } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { router, publicProcedure, protectedProcedure, adminProcedure, portalProcedure } from "../_core/trpc";
import { ENV } from "../_core/env";
import { storagePut } from "../storage";
import { notifyOwner } from "../_core/notification";
import { brainDumpItems, brainDumpImages } from "../../drizzle/schema";
import {
  getStaffRoster,
  updateStaffStatus,
  updateStaffWeeklyHours,
  addStaffBlockedTime,
  removeStaffBlockedTime,
  getAdvocateAvailabilitySummary,
  reassignAppointment,
  StaffStatus,
} from "../services/staffAvailabilityService";
import {
  assertAuthorizedServiceProceedOrOverride,
  checkAndHoldAutomatedSend,
} from "../services/doNotServeService";

export const appointmentsRouter = router({

    list: adminProcedure.query(async ({ ctx }) => {
      return await db.getAppointmentsByOwner(ctx.user.id);
    }),

    // Public booking endpoint - no auth required
    book: publicProcedure
      .input(
        z.object({
          title: z.string().min(1),
          clientId: z.number().optional(),
          description: z.string().optional(),
          startTime: z.date(),
          endTime: z.date(),
          sessionTypeId: z.number().optional(), // used to recompute endTime server-side
          location: z.string().optional(),
          videoLink: z.string().optional(),
          meetingType: z.string().optional(),
          parentName: z.string().optional(),
          studentName: z.string().optional(),
          clientTimeZone: z.string().optional(),
          originalTimeZone: z.string().optional(),
        })
      )
      .mutation(async ({ input }) => {
        const { users: usersTable, sessionTypes: sessionTypesTable } = await import("../../drizzle/schema");
        const dbConn2 = await db.getDb();
        let owner = await db.getUserByOpenId(ENV.ownerOpenId);
        if (!owner && dbConn2) {
          const [firstAdmin] = await dbConn2.select().from(usersTable).where(eq(usersTable.role, 'admin')).limit(1);
          owner = firstAdmin ?? null;
        }
        if (!owner) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Owner not found" });

        // Recompute endTime server-side from session type to prevent client-side duration bugs
        let computedEndTime = input.endTime;
        let isBlueprintSessionType = false;
        if (input.sessionTypeId && dbConn2) {
          const [st] = await dbConn2.select().from(sessionTypesTable).where(eq(sessionTypesTable.id, input.sessionTypeId)).limit(1);
          if (st) {
            if (st.name && st.name.toLowerCase().includes("blueprint")) {
              isBlueprintSessionType = true;
            }
            const durationMin = String(st.durationUnit).trim() === 'hours' ? Number(st.duration) * 60 : Number(st.duration);
            computedEndTime = new Date(input.startTime.getTime() + durationMin * 60 * 1000);
            console.log('[book] sessionType:', st.name, 'duration:', st.duration, st.durationUnit, '-> durationMin:', durationMin, 'endTime:', computedEndTime);
          }
        } else {
          console.log('[book] no sessionTypeId, using client endTime, diff_min:', (input.endTime.getTime() - input.startTime.getTime()) / 60000);
        }

        // Phase 2F.1: Enforce Document Review Gating for IEP Blueprint Strategy Calls
        const isBlueprintSession = 
          isBlueprintSessionType ||
          input.title.toLowerCase().includes("blueprint") ||
          (input.meetingType && input.meetingType.toLowerCase().includes("blueprint"));

        if (isBlueprintSession && input.clientId && dbConn2) {
          try {
            const { familyEnrollmentOffers, contacts: contactsTable } = await import("../../drizzle/schema");
            const { eq, or, desc, sql } = await import("drizzle-orm");
            const [student] = await dbConn2.select().from(contactsTable).where(eq(contactsTable.id, input.clientId)).limit(1);
            const parentContactId: number | null = student ? (student as any).parentContactId : null;

            const [offer] = await dbConn2
              .select()
              .from(familyEnrollmentOffers)
              .where(
                or(
                  eq(familyEnrollmentOffers.studentContactId, input.clientId),
                  parentContactId ? eq(familyEnrollmentOffers.parentContactId, parentContactId) : sql`0=1`
                )
              )
              .orderBy(desc(familyEnrollmentOffers.id))
              .limit(1);

            if (offer && offer.status === "active" && offer.documentReviewStatus !== "approved") {
              throw new TRPCError({
                code: "FORBIDDEN",
                message: "IEP Blueprint Strategy Session scheduling is locked. Lead advocate document review must be completed before booking.",
              });
            }
          } catch (gateErr: any) {
            if (gateErr instanceof TRPCError) throw gateErr;
          }
        }

        // Auto-fill parentPhone and clientTimeZone from the linked contact (student's parent or student)
        let resolvedParentPhone: string | undefined = undefined;
        let resolvedClientTz: string | undefined = input.clientTimeZone;
        if (input.clientId && dbConn2) {
          try {
            const { contacts: contactsTable } = await import("../../drizzle/schema");
            const [student] = await dbConn2.select().from(contactsTable).where(eq(contactsTable.id, input.clientId)).limit(1);
            if (student) {
              if (!resolvedClientTz) {
                resolvedClientTz = (student as any).confirmedTimeZone || (student as any).timezone;
              }
              // If student has a parentContactId, get the parent's phone
              if ((student as any).parentContactId) {
                const [parent] = await dbConn2.select().from(contactsTable).where(eq(contactsTable.id, (student as any).parentContactId)).limit(1);
                if (parent?.phone) resolvedParentPhone = parent.phone;
                if (!resolvedClientTz && parent) {
                  resolvedClientTz = (parent as any).confirmedTimeZone || (parent as any).timezone;
                }
              } else if (student.phone) {
                // No parent link — use the contact's own phone
                resolvedParentPhone = student.phone;
              }
            }
          } catch { /* ignore */ }
        }
        const appointment = await db.createAppointment({
          ...input,
          videoLink: input.videoLink || undefined,
          clientMeetingLink: input.videoLink || undefined,
          clientTimeZone: resolvedClientTz || "America/New_York",
          originalTimeZone: input.originalTimeZone || "America/New_York",
          endTime: computedEndTime,
          status: "Scheduled",
          parentPhone: resolvedParentPhone ?? input.parentName ? resolvedParentPhone : undefined,
        }, owner.id);
        // Evaluate Do Not Serve for internal review & automated send holds (never exposed publicly)
        const rawInsertId =
          (appointment as any)?.insertId ??
          (appointment as any)?.id ??
          ((appointment as any)?.lastInsertRowid !== undefined
            ? Number((appointment as any).lastInsertRowid)
            : undefined);
        const bookedAptId =
          typeof rawInsertId === "number" && Number.isFinite(rawInsertId) && rawInsertId > 0
            ? rawInsertId
            : new Date(input.startTime).getTime();
        const dnsHold = await checkAndHoldAutomatedSend({
          ownerId: owner.id,
          channel: "public_booking",
          targetEntityType: "appointment",
          targetEntityId: String(bookedAptId),
          contactIds: [input.clientId],
          phones: [resolvedParentPhone],
          names: [input.parentName],
          description: `Public booking submitted for "${input.title}" — automated confirmation held pending Do Not Serve review.`,
        }).catch(() => ({ hold: false, evaluation: null as any }));

        // Notify owner of new booking
        try {
          const dnsPrefix = dnsHold.evaluation?.hasActiveMatch ? "[Do Not Serve Review Required] " : "";
          await notifyOwner({
            title: `${dnsPrefix}New Appointment Booking`,
            content: `${input.title} scheduled for ${new Date(input.startTime).toLocaleString()}`,
          });
        } catch (e) {
          console.error("[Notification] Failed to notify owner of booking:", e);
        }
        if (input.clientId && !dnsHold.hold) {
          try {
            const { triggerAutomationFlow } = await import("../db/automations");
            const aptKey = `apt_book_${bookedAptId}_${input.clientId}`;
            await triggerAutomationFlow("meeting_scheduled", input.clientId, false, {
              eventKey: aptKey,
              appointmentId: typeof bookedAptId === "number" ? bookedAptId : undefined,
              meetingType: input.meetingType,
              meetingTitle: input.title,
              eventDate: input.startTime,
            });
            await triggerAutomationFlow("session_scheduled", input.clientId, false, {
              eventKey: aptKey,
              appointmentId: typeof bookedAptId === "number" ? bookedAptId : undefined,
              meetingType: input.meetingType,
              meetingTitle: input.title,
              eventDate: input.startTime,
            });
          } catch (autoErr) {
            console.warn("[Appointment] Automation trigger warning on bookPublic:", autoErr);
          }
        }
        return {
          ...(appointment && typeof appointment === "object" ? appointment : {}),
          id:
            typeof rawInsertId === "number" && Number.isFinite(rawInsertId) && rawInsertId > 0
              ? rawInsertId
              : undefined,
        };
      }),

    get: adminProcedure
      .input(z.object({ id: z.number() }))
      .query(async ({ ctx, input }) => {
        return await db.getAppointmentsByOwner(ctx.user.id);
      }),

    create: adminProcedure
      .input(
        z.object({
          clientId: z.number().optional(),
          parentContactId: z.number().optional(),
          leadId: z.number().optional(),
          discoveryCallId: z.number().optional(),
          caseId: z.string().optional(),
          title: z.string().min(1),
          description: z.string().optional(),
          startTime: z.date(),
          endTime: z.date(),
          location: z.string().optional(),
          videoLink: z.string().optional(),
          meetingType: z.string().optional(),
          parentName: z.string().optional(),
          parentPhone: z.string().optional(),
          studentName: z.string().optional(),
          assignedAdvocateName: z.string().optional(),
          status: z.enum(["Scheduled", "Confirmed", "Completed", "Cancelled", "Needs Coverage"]).optional(),
          clientTimeZone: z.string().optional(),
          originalTimeZone: z.string().optional(),
          adminOverride: z.boolean().optional(),
          doNotServeOverrideReason: z.string().optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        await assertAuthorizedServiceProceedOrOverride({
          ctx,
          channel: "appointments_create",
          targetEntityType: input.clientId
            ? "contact"
            : input.leadId
            ? "lead"
            : "appointment_draft",
          targetEntityId: String(input.clientId || input.leadId || input.parentPhone || input.title),
          contactIds: [input.clientId, input.parentContactId],
          phones: [input.parentPhone],
          names: [input.parentName],
          overrideReason: input.doNotServeOverrideReason,
        });

        // Enforce Operational Hard Block check unless adminOverride is provided
        if (!input.adminOverride) {
          try {
            const availCheck = await db.checkOperationalAvailability({
              startTime: input.startTime,
              endTime: input.endTime,
              advocateName: input.assignedAdvocateName,
            });
            if (availCheck.isHardBlocked) {
              throw new TRPCError({
                code: "BAD_REQUEST",
                message: `Scheduling blocked: ${availCheck.hardBlockReason}. Please select another time or use Admin Override.`,
              });
            }
          } catch (e: any) {
            if (e instanceof TRPCError) throw e;
          }
        }

        let clientTz = input.clientTimeZone;
        let parentContactId = input.parentContactId;
        let leadId = input.leadId;
        let discoveryCallId = input.discoveryCallId;

        if (input.clientId) {
          try {
            const contact = await db.getContactById(input.clientId, ctx.user.id);
            if (contact) {
              if (!clientTz) {
                clientTz = (contact as any).confirmedTimeZone || (contact as any).timezone;
              }
              if (!parentContactId) {
                if (contact.jobTitle === "Student" && contact.parentContactId) {
                  parentContactId = contact.parentContactId;
                } else if (contact.jobTitle === "Parent") {
                  parentContactId = contact.id;
                }
              }
            }
          } catch { /* ignore */ }
        }

        // Connect discovery appointment to lead and discoveryCalls
        if (input.meetingType === "Discovery Call" || leadId) {
          try {
            const { discoveryCalls, leads } = await import("../../drizzle/schema");
            const { eq: deq, and: dand } = await import("drizzle-orm");
            const dbConn = await db.getDb();

            // Look up open lead if not provided
            if (!leadId && parentContactId && dbConn) {
              const [openLead] = await dbConn.select().from(leads)
                .where(dand(deq(leads.contactId, parentContactId), deq(leads.ownerId, ctx.user.id)))
                .limit(1);
              if (openLead) {
                leadId = openLead.id;
              }
            }

            if (leadId && dbConn) {
              const [existingCall] = await dbConn.select().from(discoveryCalls)
                .where(dand(deq(discoveryCalls.leadId, leadId), deq(discoveryCalls.ownerId, ctx.user.id)))
                .limit(1);
              if (existingCall) {
                discoveryCallId = existingCall.id;
                await dbConn.update(discoveryCalls).set({
                  scheduledAt: input.startTime,
                  contactId: parentContactId || existingCall.contactId,
                  studentContactId: input.clientId || existingCall.studentContactId,
                }).where(deq(discoveryCalls.id, existingCall.id));
              } else {
                const res = await dbConn.insert(discoveryCalls).values({
                  leadId,
                  ownerId: ctx.user.id,
                  contactId: parentContactId || null,
                  studentContactId: input.clientId || null,
                  scheduledAt: input.startTime,
                });
                discoveryCallId = (res as any).insertId;
              }

              // Synchronize discovery call date to lead
              await dbConn.update(leads).set({
                discoveryCallDate: input.startTime,
              }).where(deq(leads.id, leadId));
            }
          } catch (dErr) {
            console.warn("[Appointment] Discovery sync notice:", dErr);
          }
        }

        const created = await db.createAppointment({
          clientId: input.clientId,
          parentContactId,
          leadId,
          discoveryCallId,
          caseId: input.caseId,
          title: input.title,
          description: input.description,
          startTime: input.startTime,
          endTime: input.endTime,
          location: input.location,
          videoLink: input.videoLink,
          meetingType: input.meetingType,
          parentName: input.parentName,
          parentPhone: input.parentPhone,
          studentName: input.studentName,
          assignedAdvocateName: input.assignedAdvocateName,
          status: input.status,
          clientTimeZone: clientTz || "America/New_York",
          originalTimeZone: input.originalTimeZone || "America/New_York",
        }, ctx.user.id);

        const createdAptId = (created as any)?.insertId || (created as any)?.id;
        if (createdAptId && discoveryCallId) {
          try {
            const { discoveryCalls } = await import("../../drizzle/schema");
            const { eq: deq } = await import("drizzle-orm");
            const dbConn = await db.getDb();
            if (dbConn) {
              await dbConn.update(discoveryCalls).set({ appointmentId: createdAptId }).where(deq(discoveryCalls.id, discoveryCallId));
            }
          } catch {}
        }

        if (input.adminOverride && input.clientId) {
          try {
            const { recordCaseActivity } = await import("../services/caseActivityService");
            await recordCaseActivity({
              studentContactId: input.clientId,
              eventType: "admin_override",
              title: `Admin Override: Appointment Scheduled into Blocked Time`,
              description: `Appointment "${input.title}" was scheduled by ${ctx.user.name || "Admin"} overriding active calendar operational availability restrictions.`,
              ownerName: ctx.user.name || "Waypoint Admin",
              ownerRole: ctx.user.role || "admin",
              isCompleted: true,
              categoryColor: "amber",
            });
          } catch {}
        }

        const targetContactForAuto = input.clientId || parentContactId;
        if (targetContactForAuto) {
          try {
            const { triggerAutomationFlow } = await import("../db/automations");
            const stableAptRef = createdAptId || `${targetContactForAuto}_${new Date(input.startTime).toISOString()}`;
            const schedKey = `apt_create_${stableAptRef}_${targetContactForAuto}`;
            await triggerAutomationFlow("meeting_scheduled", targetContactForAuto, false, {
              eventKey: schedKey,
              appointmentId: createdAptId ? Number(createdAptId) : undefined,
              meetingType: input.meetingType,
              meetingTitle: input.title,
              eventDate: input.startTime,
            });
            await triggerAutomationFlow("session_scheduled", targetContactForAuto, false, {
              eventKey: schedKey,
              appointmentId: createdAptId ? Number(createdAptId) : undefined,
              meetingType: input.meetingType,
              meetingTitle: input.title,
              eventDate: input.startTime,
            });
          } catch (autoErr) {
            console.warn("[Appointment] Automation trigger warning on create:", autoErr);
          }
        }

        return created;
      }),
    update: adminProcedure
      .input(
        z.object({
          id: z.number(),
          clientId: z.number().optional(),
          parentContactId: z.number().optional(),
          leadId: z.number().optional(),
          discoveryCallId: z.number().optional(),
          caseId: z.string().optional(),
          title: z.string().optional(),
          description: z.string().optional(),
          startTime: z.date().optional(),
          endTime: z.date().optional(),
          location: z.string().optional(),
          videoLink: z.string().optional(),
          meetingType: z.string().optional(),
          parentName: z.string().optional(),
          parentPhone: z.string().optional(),
          studentName: z.string().optional(),
          assignedAdvocateName: z.string().optional(),
          status: z.enum(["Scheduled", "Confirmed", "Completed", "Cancelled", "Needs Coverage"]).optional(),
          clientTimeZone: z.string().optional(),
          originalTimeZone: z.string().optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const { id, ...data } = input;
        const result = await db.updateAppointment(id, ctx.user.id, data);

        // Recalculate or cancel pending appointment-anchored automation jobs on reschedule or cancellation
        if (data.startTime || data.status) {
          try {
            const { handleAppointmentScheduleChange } = await import("../db/automations");
            await handleAppointmentScheduleChange({
              appointmentId: id,
              contactId: data.clientId || data.parentContactId || null,
              newScheduledAt: data.startTime || null,
              status: data.status || null,
            });
          } catch (qErr) {
            console.warn("[Appointment] Queued automation job update warning:", qErr);
          }
        }

        // Synchronize inMemoryLeadAppointments and discoveryCall journey when appointment is rescheduled or cancelled
        try {
          const {
            inMemoryLeadAppointments,
            inMemoryDiscoveryCalls,
            serializeDiscoveryPricingBlob,
            parseDiscoveryPricingBlob,
          } = await import("../services/leadJourneyService");
          const existingMemApt = inMemoryLeadAppointments.get(id);
          if (existingMemApt) {
            inMemoryLeadAppointments.set(id, { ...existingMemApt, ...data });
          }
          const targetLeadId = data.leadId || existingMemApt?.leadId;
          if (targetLeadId && (data.status === "Cancelled" || data.startTime)) {
            const memCall = inMemoryDiscoveryCalls.get(targetLeadId);
            const isCancelled = data.status === "Cancelled";
            if (memCall) {
              const { journey } = parseDiscoveryPricingBlob(memCall.pricingNotes);
              const updatedPricing = serializeDiscoveryPricingBlob(memCall.pricingNotes, {
                discoveryState: isCancelled
                  ? "unscheduled"
                  : journey.discoveryStartedAt
                  ? "in_progress"
                  : "scheduled",
                discoveryOutcome: isCancelled ? "cancelled" : "pending",
                appointmentStatus: isCancelled ? "cancelled" : "scheduled",
              });
              inMemoryDiscoveryCalls.set(targetLeadId, {
                ...memCall,
                ...(data.startTime ? { scheduledAt: data.startTime } : {}),
                pricingNotes: updatedPricing,
              });
            }
          }
        } catch {}

        // When rescheduling or updating relationships, synchronize discovery calls and lead
        if (data.startTime || data.leadId || data.discoveryCallId || data.status === "Cancelled") {
          try {
            const { appointments, discoveryCalls, leads } = await import("../../drizzle/schema");
            const { eq: deq, and: dand } = await import("drizzle-orm");
            const dbConn = await db.getDb();
            if (dbConn) {
              const [apt] = await dbConn.select().from(appointments).where(deq(appointments.id, id)).limit(1);
              if (apt) {
                const targetLeadId = data.leadId || apt.leadId;
                const targetDiscoveryId = data.discoveryCallId || apt.discoveryCallId;
                const newScheduledAt = data.startTime || apt.startTime;

                if (targetDiscoveryId) {
                  await dbConn.update(discoveryCalls).set({
                    scheduledAt: newScheduledAt,
                    appointmentId: id,
                  }).where(deq(discoveryCalls.id, targetDiscoveryId));
                } else if (targetLeadId) {
                  const [disc] = await dbConn.select().from(discoveryCalls)
                    .where(dand(deq(discoveryCalls.leadId, targetLeadId), deq(discoveryCalls.ownerId, ctx.user.id)))
                    .limit(1);
                  if (disc) {
                    await dbConn.update(discoveryCalls).set({
                      scheduledAt: newScheduledAt,
                      appointmentId: id,
                    }).where(deq(discoveryCalls.id, disc.id));
                    await dbConn.update(appointments).set({ discoveryCallId: disc.id }).where(deq(appointments.id, id));
                  }
                }

                if (targetLeadId && newScheduledAt) {
                  await dbConn.update(leads).set({
                    discoveryCallDate: newScheduledAt,
                  }).where(deq(leads.id, targetLeadId));
                }
              }
            }
          } catch (syncErr) {
            console.warn("[Appointment] Reschedule sync warning:", syncErr);
          }
        }

        // When appointment is marked Completed, evaluate Review Opportunity trigger (Trigger A) & session_ends automations
        if (data.status === "Completed") {
          try {
            const apts = await db.getAppointmentsByOwner(ctx.user.id);
            const apt = (apts as any[]).find((a: any) => a.id === id);
            const targetContactId = data.clientId || apt?.clientId || data.parentContactId || apt?.parentContactId;
            if (targetContactId) {
              const resolvedTitle = data.title || apt?.title || "Advocacy Session";
              const resolvedType = data.meetingType || apt?.meetingType || "";
              const reviewRes = await db.evaluateAndTriggerMeetingReviewOpportunity({
                studentContactId: targetContactId,
                appointmentId: id,
                meetingTitle: resolvedTitle,
                meetingType: resolvedType,
                assignedAdvocate: data.assignedAdvocateName || apt?.assignedAdvocateName || "Byron Honea",
              });

              const { triggerAutomationFlow } = await import("../db/automations");
              const endKey = `apt_done_${id}_${targetContactId}`;
              await triggerAutomationFlow("session_ends", targetContactId, false, {
                eventKey: endKey,
                meetingType: resolvedType,
                meetingTitle: resolvedTitle,
                eventDate: data.endTime || apt?.endTime || new Date(),
              });
              if (reviewRes?.triggered) {
                await triggerAutomationFlow("review_request_point", targetContactId, false, {
                  eventKey: `apt_review_${id}_${targetContactId}`,
                  meetingType: resolvedType || "First IEP Meeting",
                  meetingTitle: resolvedTitle,
                  eventDate: data.endTime || apt?.endTime || new Date(),
                });
              }
            }
          } catch (revErr) {
            console.warn("[Appointment] Review opportunity / session_ends evaluation warning:", revErr);
          }
        }

        return result;
      }),

    delete: adminProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ ctx, input }) => {
        try {
          const { handleAppointmentScheduleChange } = await import("../db/automations");
          await handleAppointmentScheduleChange({
            appointmentId: input.id,
            status: "Cancelled",
          });
        } catch {}
        return await db.deleteAppointment(input.id, ctx.user.id);
      }),

    cancelWithNotify: adminProcedure
      .input(z.object({
        id: z.number(),
        notifyParent: z.boolean().default(false),
      }))
      .mutation(async ({ ctx, input }) => {
        // Mark appointment as Cancelled
        await db.updateAppointment(input.id, ctx.user.id, { status: "Cancelled" });
        try {
          const { handleAppointmentScheduleChange } = await import("../db/automations");
          await handleAppointmentScheduleChange({
            appointmentId: input.id,
            status: "Cancelled",
          });
        } catch {}

        if (input.notifyParent) {
          // Fetch the appointment to get parent email / name / time
          const apts = await db.getAppointmentsByOwner(ctx.user.id);
          const apt = (apts as any[]).find((a: any) => a.id === input.id);
          if (apt) {
            // Try to find parent email from contacts
            let parentEmail: string | null = null;
            if (apt.clientId) {
              try {
                const contact = await db.getContactById(apt.clientId, ctx.user.id);
                if (contact) parentEmail = (contact as any).email ?? null;
              } catch { /* ignore */ }
            }
            if (parentEmail) {
              const { sendEmail } = await import("../_core/email");
              const dateStr = new Date(apt.startTime).toLocaleString("en-US", {
                weekday: "long", month: "long", day: "numeric", year: "numeric",
                hour: "2-digit", minute: "2-digit",
              });
              await sendEmail({
                to: parentEmail,
                subject: `Appointment Cancelled: ${apt.title}`,
                html: `
                  <p>Hello${apt.parentName ? ` ${apt.parentName}` : ""},</p>
                  <p>We wanted to let you know that the following appointment has been <strong>cancelled</strong>:</p>
                  <ul>
                    <li><strong>Meeting:</strong> ${apt.title}</li>
                    <li><strong>Date &amp; Time:</strong> ${dateStr}</li>
                    ${apt.studentName ? `<li><strong>Student:</strong> ${apt.studentName}</li>` : ""}
                  </ul>
                  <p>Please reach out if you have any questions or would like to reschedule.</p>
                  <p>Thank you,<br/>Waypoint Advocacy</p>
                `,
              });
            }
          }
        }

        return { success: true };
      }),

    // Reassign appointment to another advocate with human confirmation & activity timeline logging
    reassign: protectedProcedure
      .input(
        z.object({
          appointmentId: z.number(),
          newAdvocateName: z.string().min(1),
          reason: z.string().optional(),
          adminOverride: z.boolean().optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        return await reassignAppointment({
          appointmentId: input.appointmentId,
          newAdvocateName: input.newAdvocateName,
          reason: input.reason,
          changedByName: ctx.user.name || "Advocate",
          changedByRole: ctx.user.role === "admin" ? "Admin" : "Advocate",
          adminOverride: input.adminOverride,
        });
      }),

    // Get staff roster with operational statuses and weekly availability
    getStaffRoster: protectedProcedure.query(async () => {
      return await getStaffRoster();
    }),

    // Update staff temporary status (Available, Limited, Out Today, PTO)
    // If set to Out Today or PTO, flags scheduled appointments as Needs Coverage
    updateStaffStatus: protectedProcedure
      .input(
        z.object({
          staffId: z.string(),
          status: z.enum(["Available", "Limited", "Out Today", "PTO"]),
          statusNote: z.string().optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        return await updateStaffStatus(input.staffId, input.status, input.statusNote, ctx.user.id);
      }),

    // Check availability across all advocates for a given appointment time window
    checkAvailability: protectedProcedure
      .input(
        z.object({
          startTime: z.date(),
          endTime: z.date(),
          excludeAppointmentId: z.number().optional(),
        })
      )
      .query(async ({ input }) => {
        return await getAdvocateAvailabilitySummary(input.startTime, input.endTime, input.excludeAppointmentId);
      }),

    // Update staff weekly hours
    updateStaffWeeklyHours: protectedProcedure
      .input(
        z.object({
          staffId: z.string(),
          weeklyHours: z.record(
            z.string(),
            z.array(z.object({ start: z.string(), end: z.string() }))
          ),
        })
      )
      .mutation(async ({ input }) => {
        const hoursRecord: Record<number, any> = {};
        for (const [k, v] of Object.entries(input.weeklyHours)) {
          hoursRecord[parseInt(k)] = v;
        }
        return await updateStaffWeeklyHours(input.staffId, hoursRecord);
      }),

    // Add blocked time / PTO / Training / Lunch
    addBlockedTime: protectedProcedure
      .input(
        z.object({
          staffId: z.string(),
          type: z.enum(["Blocked", "PTO", "Training", "Lunch", "Unavailable"]),
          startTime: z.string(),
          endTime: z.string(),
          reason: z.string(),
        })
      )
      .mutation(async ({ input }) => {
        const { staffId, ...data } = input;
        return await addStaffBlockedTime(staffId, data);
      }),

    // Remove blocked time
    removeBlockedTime: protectedProcedure
      .input(
        z.object({
          staffId: z.string(),
          blockedId: z.string(),
        })
      )
      .mutation(async ({ input }) => {
        return await removeStaffBlockedTime(input.staffId, input.blockedId);
      }),


    // Public: get available time slots for a session type on a given date
    getAvailableSlots: publicProcedure
      .input(z.object({
        sessionTypeId: z.number(),
        date: z.string(), // YYYY-MM-DD
      }))
      .query(async ({ input }) => {
        const { sessionTypes } = await import("../../drizzle/schema");
        const dbConn = await db.getDb();
        if (!dbConn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
        const rows = await dbConn.select().from(sessionTypes).where(eq(sessionTypes.id, input.sessionTypeId)).limit(1);
        const st = rows[0];
        if (!st) throw new TRPCError({ code: "NOT_FOUND", message: "Session type not found" });
        // Parse weekly hours
        const weeklyHours: Record<string, { start: string; end: string }[]> = st.weeklyHours ? JSON.parse(st.weeklyHours) : {};
        const dayNames = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
        const dateObj = new Date(input.date + "T00:00:00");
        const dayKey = dayNames[dateObj.getDay()];
        const daySlots = weeklyHours[dayKey] || [];
        if (daySlots.length === 0) return [];
        // Generate slots based on duration and increment
        const durationMin = st.durationUnit === "hours" ? st.duration * 60 : st.duration;
        const increment = st.customIncrements || durationMin;
        const slots: string[] = [];
        for (const range of daySlots) {
          const [startH, startM] = range.start.split(":").map(Number);
          const [endH, endM] = range.end.split(":").map(Number);
          let current = startH * 60 + startM;
          const end = endH * 60 + endM;
          while (current + durationMin <= end) {
            const h = Math.floor(current / 60);
            const m = current % 60;
            slots.push(`${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`);
            current += increment;
          }
        }
        // ── Double-booking prevention ──────────────────────────────────────
        // The slots are generated as local "wall clock" times (e.g. "09:00").
        // Appointments are stored as UTC datetime values in the DB.
        // Strategy: convert each slot to an absolute UTC timestamp for the
        // requested date, then do a proper timestamp-based overlap check.
        // We treat the slot times as America/New_York (Eastern) because that
        // is the business timezone.  The UTC offset is determined at runtime
        // so it handles EST (-5) vs EDT (-4) automatically.
        const { appointments } = await import("../../drizzle/schema");
        const { gte: aGte, lte: aLte, sql: aSql } = await import("drizzle-orm");

        // Helper: convert a "HH:MM" wall-clock time on input.date to a UTC ms timestamp.
        // We use the Intl API to find the UTC offset for America/New_York on that date.
        function localToUtcMs(dateStr: string, timeStr: string, tz = "America/New_York"): number {
          const [h, m] = timeStr.split(":").map(Number);
          // Use noon UTC as reference — noon UTC always falls on the same calendar day
          // in Eastern time (UTC-4 to UTC-5), avoiding the midnight off-by-one-day bug.
          const noonUtc = Date.UTC(
            Number(dateStr.slice(0,4)),
            Number(dateStr.slice(5,7)) - 1,
            Number(dateStr.slice(8,10)),
            12, 0, 0
          );
          const formatter = new Intl.DateTimeFormat("en-US", {
            timeZone: tz,
            year: "numeric", month: "2-digit", day: "2-digit",
            hour: "2-digit", minute: "2-digit", second: "2-digit",
            hour12: false,
          });
          const parts = formatter.formatToParts(new Date(noonUtc));
          const p: Record<string,string> = {};
          parts.forEach(x => { p[x.type] = x.value; });
          // tzNoonMs = the UTC timestamp that corresponds to noon in this tz
          const tzNoonMs = Date.UTC(
            Number(p.year), Number(p.month)-1, Number(p.day),
            Number(p.hour === '24' ? '0' : p.hour), Number(p.minute), Number(p.second)
          );
          const offsetMs = noonUtc - tzNoonMs; // positive = tz is behind UTC
          const utcMidnight = Date.UTC(
            Number(dateStr.slice(0,4)),
            Number(dateStr.slice(5,7)) - 1,
            Number(dateStr.slice(8,10))
          );
          return utcMidnight + h * 3600000 + m * 60000 + offsetMs;
        }

        // Fetch ALL appointments that could overlap this day (±1 day buffer for timezone edge cases)
        const bufferDayStart = new Date(input.date + "T00:00:00Z");
        bufferDayStart.setUTCDate(bufferDayStart.getUTCDate() - 1);
        const bufferDayEnd = new Date(input.date + "T23:59:59Z");
        bufferDayEnd.setUTCDate(bufferDayEnd.getUTCDate() + 1);

        const booked = await dbConn
          .select({ startTime: appointments.startTime, endTime: appointments.endTime })
          .from(appointments)
          .where(
            and(
              aGte(appointments.startTime, bufferDayStart),
              aLte(appointments.startTime, bufferDayEnd),
              aSql`${appointments.status} NOT IN ('Cancelled', 'No-Show')`
            )
          );

        console.log(`[scheduler] date=${input.date} booked appointments:`, booked.map(b => ({ start: b.startTime, end: b.endTime })));

        const availableSlots = slots.filter((slot) => {
          const slotStartMs = localToUtcMs(input.date, slot);
          const slotEndMs   = slotStartMs + durationMin * 60000;
          const blocked = booked.some((appt) => {
            const apptStartMs = new Date(appt.startTime).getTime();
            let apptEndMs: number;
            const apptEndDate = new Date(appt.endTime);
            if (apptEndDate.getTime() > apptStartMs) {
              apptEndMs = apptEndDate.getTime();
            } else {
              apptEndMs = apptStartMs + durationMin * 60000;
            }
            // Overlap: slot starts before appt ends AND slot ends after appt starts
            return slotStartMs < apptEndMs && slotEndMs > apptStartMs;
          });
          return !blocked;
        });
        console.log(`[scheduler] date=${input.date} slots generated=${slots.length} available=${availableSlots.length}`);
        return availableSlots;
      }),
  
});
