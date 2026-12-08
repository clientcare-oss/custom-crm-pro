import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { eq } from "drizzle-orm";
import { router, publicProcedure } from "../_core/trpc";
import { resolveStaffAccess } from "../_core/staffAccess";
import { storagePut } from "../storage";
import { contacts, portalSessions } from "../../drizzle/schema";
import { inMemoryContacts } from "../db/contacts";
import * as db from "../db";

const MAX_PHOTO_BYTES = 3 * 1024 * 1024;
const ALLOWED_MIME_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

function extractPortalToken(req: any): string | undefined {
  const cookieToken = req?.cookies?.portal_session;
  if (cookieToken) return cookieToken;

  const cookieHeader =
    typeof req?.headers?.get === "function"
      ? req.headers.get("cookie")
      : req?.headers?.cookie;

  if (cookieHeader) {
    const match = String(cookieHeader).match(/portal_session=([^;]+)/);
    if (match?.[1]) return match[1];
  }

  if (typeof req?.headers?.get === "function") {
    const hdr = req.headers.get("x-portal-token");
    if (hdr) return hdr;
  }
  if (req?.headers?.["x-portal-token"]) {
    return String(req.headers["x-portal-token"]);
  }
  return undefined;
}

async function resolveCallerPortalContactId(ctx: any): Promise<number | null> {
  if (ctx.user) {
    const explicitContactId = Number((ctx.user as any).contactId || 0);
    if (explicitContactId > 0) return explicitContactId;

    const userEmail = String(ctx.user.email || "").trim().toLowerCase();
    for (const mc of Array.from(inMemoryContacts.values())) {
      if (!mc || !mc.id) continue;
      if (Number(mc.portalUserId) === Number(ctx.user.id)) return Number(mc.id);
      if (userEmail && mc.email && String(mc.email).trim().toLowerCase() === userEmail) {
        return Number(mc.id);
      }
    }

    const conn = await db.getDb();
    if (conn) {
      const rows = await conn
        .select()
        .from(contacts)
        .where(eq(contacts.portalUserId, ctx.user.id))
        .limit(1);
      if (rows[0]?.id) return Number(rows[0].id);
    }

    return Number(ctx.user.id);
  }

  const token = extractPortalToken(ctx.req);
  if (!token) return null;

  const conn = await db.getDb();
  if (!conn) return null;
  const now = new Date();
  const [session] = await conn
    .select()
    .from(portalSessions)
    .where(eq(portalSessions.token, token))
    .limit(1);

  if (!session || session.expiresAt < now) return null;
  return Number(session.contactId);
}

async function assertPhotoAccess(
  ctx: any,
  studentContactId: number
): Promise<{ actorRole: "parent" | "advocate"; actorName: string }> {
  if (!studentContactId || !Number.isFinite(studentContactId) || studentContactId <= 0) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "Invalid studentContactId." });
  }

  if (ctx.user) {
    const staffAccess = await resolveStaffAccess(ctx.user);
    if (staffAccess.accountStatus === "inactive" || ctx.user.id === 9060031) {
      throw new TRPCError({ code: "FORBIDDEN", message: "Account is deactivated." });
    }
    if (staffAccess.isStaff && staffAccess.accountStatus === "active") {
      return {
        actorRole: "advocate",
        actorName: ctx.user.name?.trim() || ctx.user.email?.trim() || "Advocate",
      };
    }
  }

  const portalContactId = await resolveCallerPortalContactId(ctx);
  if (!portalContactId) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: "Authentication required." });
  }

  let authorized = Number(portalContactId) === Number(studentContactId);
  if (!authorized) {
    const familyStudents = await db.getStudentsByParentContactId(portalContactId);
    authorized = familyStudents.some((s) => Number(s.id) === Number(studentContactId));
  }
  if (!authorized) {
    const student = await db.getContactById(studentContactId);
    if (student && Number(student.parentContactId) === Number(portalContactId)) {
      authorized = true;
    }
  }

  if (!authorized) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "You do not have permission to access photos for another family's student.",
    });
  }

  return {
    actorRole: "parent",
    actorName: ctx.user?.name?.trim() || "Family Member",
  };
}

export const studentPhotosRouter = router({
  /** Fetches the stored Polaroid/profile photo for an authorized student. */
  get: publicProcedure
    .input(z.object({ studentContactId: z.number() }))
    .query(async ({ ctx, input }) => {
      await assertPhotoAccess(ctx, input.studentContactId);
      const photo = await db.getStudentPhoto(input.studentContactId);
      return { photo };
    }),

  /** Uploads/replaces a student's photo from either Client Portal or Advocate Dossier. */
  upload: publicProcedure
    .input(
      z.object({
        studentContactId: z.number(),
        dataUrl: z.string(),
        fileName: z.string().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const { actorRole, actorName } = await assertPhotoAccess(ctx, input.studentContactId);

      const match = input.dataUrl
        .trim()
        .match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\r\n]+)$/i);
      if (!match) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Please upload a valid JPG, PNG, or WebP image.",
        });
      }

      const rawMime = match[1].toLowerCase();
      const mimeType = rawMime === "image/jpg" ? "image/jpeg" : rawMime;
      const ext = ALLOWED_MIME_EXT[mimeType] || "jpg";
      const cleanB64 = match[2].replace(/\s+/g, "");
      const buffer = Buffer.from(cleanB64, "base64");

      if (buffer.length === 0 || buffer.length > MAX_PHOTO_BYTES) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Photo must be non-empty and under 3 MB.",
        });
      }

      const relKey = `student-photos/student_${input.studentContactId}_${Date.now()}.${ext}`;
      const { key, url } = await storagePut(relKey, buffer, mimeType);
      const photo = await db.upsertStudentPhoto({
        studentContactId: input.studentContactId,
        photoKey: key,
        photoUrl: url,
        mimeType,
        uploadedByRole: actorRole,
        uploadedByName: actorName,
      });

      return { photo };
    }),

  /** Removes the student's uploaded photo and restores default initials fallback. */
  remove: publicProcedure
    .input(z.object({ studentContactId: z.number() }))
    .mutation(async ({ ctx, input }) => {
      await assertPhotoAccess(ctx, input.studentContactId);
      await db.deleteStudentPhoto(input.studentContactId);
      return { success: true };
    }),
});
