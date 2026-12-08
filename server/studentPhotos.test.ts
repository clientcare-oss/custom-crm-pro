import { beforeEach, describe, expect, it } from "vitest";
import { appRouter } from "./routers";
import { clearInMemoryStudentPhotosForTest } from "./db/studentPhotos";
import { inMemoryContacts } from "./db/contacts";

const VALID_PNG_DATA_URL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

describe("Student Polaroid Photos (PG-023-STU ↔ PG-030)", () => {
  beforeEach(() => {
    clearInMemoryStudentPhotosForTest();
    inMemoryContacts.clear();

    inMemoryContacts.set(1001, {
      id: 1001,
      firstName: "Sarah",
      lastName: "Jenkins",
      email: "sarah@jenkinsfamily.example",
      jobTitle: "Parent",
      parentContactId: null,
      portalUserId: 7001,
    });
    inMemoryContacts.set(1002, {
      id: 1002,
      firstName: "Liam",
      lastName: "Jenkins",
      jobTitle: "Student",
      parentContactId: 1001,
    });
    inMemoryContacts.set(2002, {
      id: 2002,
      firstName: "Other",
      lastName: "Student",
      jobTitle: "Student",
      parentContactId: 2001,
    });
  });

  it("allows parent to upload student photo on portal and syncs it to advocate dossier", async () => {
    const parentCaller = appRouter.createCaller({
      req: { headers: {} } as never,
      res: {} as never,
      user: {
        id: 7001,
        openId: "clerk-parent-sarah",
        name: "Sarah Jenkins",
        email: "sarah@jenkinsfamily.example",
        role: "client",
      } as never,
    });

    const uploadRes = await parentCaller.studentPhotos.upload({
      studentContactId: 1002,
      dataUrl: VALID_PNG_DATA_URL,
      fileName: "liam-smile.png",
    });

    expect(uploadRes.photo.studentContactId).toBe(1002);
    expect(uploadRes.photo.uploadedByRole).toBe("parent");
    expect(uploadRes.photo.photoUrl.startsWith("/storage/student-photos/")).toBe(true);

    // Advocate reads the exact same uploaded photo for PG-030 Student Profile
    const advocateCaller = appRouter.createCaller({
      req: { headers: {} } as never,
      res: {} as never,
      user: {
        id: 1,
        openId: "user_3HamsO4oLoKLKOnDi9BR16e6RZW",
        name: "Byron Honea",
        email: "byron@waypointadvocates.com",
        role: "admin",
      } as never,
    });

    const fetched = await advocateCaller.studentPhotos.get({ studentContactId: 1002 });
    expect(fetched.photo?.photoUrl).toBe(uploadRes.photo.photoUrl);
    expect(fetched.photo?.uploadedByName).toBe("Sarah Jenkins");
  });

  it("blocks parent from uploading or reading another family's student photo", async () => {
    const parentCaller = appRouter.createCaller({
      req: { headers: {} } as never,
      res: {} as never,
      user: {
        id: 7001,
        openId: "clerk-parent-sarah",
        name: "Sarah Jenkins",
        email: "sarah@jenkinsfamily.example",
        role: "client",
      } as never,
    });

    await expect(
      parentCaller.studentPhotos.upload({
        studentContactId: 2002,
        dataUrl: VALID_PNG_DATA_URL,
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    await expect(
      parentCaller.studentPhotos.get({ studentContactId: 2002 })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("rejects invalid mime types cleanly and allows advocate upload & remove", async () => {
    const advocateCaller = appRouter.createCaller({
      req: { headers: {} } as never,
      res: {} as never,
      user: {
        id: 1,
        openId: "user_3HamsO4oLoKLKOnDi9BR16e6RZW",
        name: "Byron Honea",
        email: "byron@waypointadvocates.com",
        role: "admin",
      } as never,
    });

    await expect(
      advocateCaller.studentPhotos.upload({
        studentContactId: 1002,
        dataUrl: "data:application/pdf;base64,JVBERi0xLjQ=",
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });

    const up = await advocateCaller.studentPhotos.upload({
      studentContactId: 1002,
      dataUrl: VALID_PNG_DATA_URL,
    });
    expect(up.photo.uploadedByRole).toBe("advocate");

    const rem = await advocateCaller.studentPhotos.remove({ studentContactId: 1002 });
    expect(rem.success).toBe(true);

    const after = await advocateCaller.studentPhotos.get({ studentContactId: 1002 });
    expect(after.photo).toBeNull();
  });
});
