import { describe, it, expect, beforeAll, afterEach } from "vitest";
import fs from "fs";
import path from "path";
import worker from "./worker";
import { appRouter } from "./routers";
import * as db from "./db";
import { inMemoryContacts } from "./db/contacts";
import { inMemoryVaultFiles } from "./routers/clientFiles";
import { resetStaffAccessMemoryToDefaults } from "./_core/staffAccess";
import { authorizeStorageKeyAccess } from "./_core/storageProxy";
import { authorizeFileUploadRequest } from "./fileUpload";
import { getR2Client, getR2Config } from "./_core/r2Client";
import { getClerkSecretKey, requireClerkSecretKey } from "./_core/clerkSecret";
import { getCookieSecret } from "./_core/env";
import {
  clearInMemoryFileVisibilityForTest,
  filterFilesVisibleToClient,
  isFileVisibleToClient,
  setClientFileVisibility,
} from "./db/fileVisibility";
import { clearInMemoryRecordsReviewSessionsForTest } from "./db/recordsReviewEngine";
import { acceptStaffInvitation, onboardStaffEmployee } from "./_core/staffOnboarding";
import { upsertStaffAccessProfile } from "./_core/staffAccess";
import { lockEmployeeWorkspace, setupEmployeePin } from "./db/workspaceLock";
import type { TrpcContext, AuthenticatedUser } from "./_core/trpc";

function makeAnonymousCtx(): TrpcContext {
  return {
    user: null,
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: { clearCookie: () => {} } as unknown as TrpcContext["res"],
  };
}

function makeParentCtx(parentContactId: number, email: string, name: string): TrpcContext {
  const user: AuthenticatedUser = {
    id: parentContactId,
    openId: `user_parent_${parentContactId}`,
    email,
    name,
    loginMethod: "clerk",
    role: "client",
    createdAt: new Date(),
    updatedAt: new Date(),
    lastSignedIn: new Date(),
  };
  return {
    user,
    portalContactId: parentContactId,
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: { clearCookie: () => {} } as unknown as TrpcContext["res"],
  } as any;
}

function makeStaffCtx(params: {
  id: number;
  openId: string;
  name: string;
  email: string;
  role?: "admin" | "user";
}): TrpcContext {
  const user: AuthenticatedUser = {
    id: params.id,
    openId: params.openId,
    email: params.email,
    name: params.name,
    loginMethod: "clerk",
    role: (params.role ?? "user") as any,
    createdAt: new Date(),
    updatedAt: new Date(),
    lastSignedIn: new Date(),
  };
  return {
    user,
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: { clearCookie: () => {} } as unknown as TrpcContext["res"],
  };
}

describe("Phase 00.5 Security Hardening & Authorization Regression Suite", () => {
  const familyAParentId = 99101;
  const familyAStudentId = 99102;
  const familyBParentId = 99201;
  const familyBStudentId = 99202;

  const sharedFileKeyA = "iep-documents/99102_shared_iep.pdf";
  const internalFileKeyA = "iep-documents/99102_internal_rre_dossier.pdf";
  const sharedFileKeyB = "iep-documents/99202_family_b_iep.pdf";
  const braindumpKey = "braindump-images/99102_internal_screenshot.png";

  const byronAdminCtx = makeStaffCtx({
    id: 9060114,
    openId: "user_3BYRON_PROTECTED_OWNER",
    name: "Byron Honea",
    email: "byron@waypointadvocates.com",
    role: "admin",
  });

  // Confirmed call_center profile (files: "none")
  const callCenterStaffCtx = makeStaffCtx({
    id: 9060250,
    openId: "user_3KPhcRBroWyattTest",
    name: "Wyatt T.",
    email: "wyatt@waypointadvocates.com",
    role: "user",
  });

  const parentACtx = makeParentCtx(familyAParentId, "parentA@phase005.test", "Parent A");
  const parentBCtx = makeParentCtx(familyBParentId, "parentB@phase005.test", "Parent B");

  beforeAll(async () => {
    await resetStaffAccessMemoryToDefaults();
    clearInMemoryFileVisibilityForTest();
    clearInMemoryRecordsReviewSessionsForTest();

    inMemoryContacts.set(familyAParentId, {
      id: familyAParentId,
      ownerId: 9060114,
      firstName: "Alice",
      lastName: "FamilyA",
      email: "parentA@phase005.test",
      jobTitle: "Parent",
      parentContactId: null,
    });
    inMemoryContacts.set(familyAStudentId, {
      id: familyAStudentId,
      ownerId: 9060114,
      firstName: "Noah",
      lastName: "FamilyA",
      jobTitle: "Student",
      parentContactId: familyAParentId,
      gradeLevel: "5th",
      caseId: "WP-2026-9102",
    });

    inMemoryContacts.set(familyBParentId, {
      id: familyBParentId,
      ownerId: 9060114,
      firstName: "Brian",
      lastName: "FamilyB",
      email: "parentB@phase005.test",
      jobTitle: "Parent",
      parentContactId: null,
    });
    inMemoryContacts.set(familyBStudentId, {
      id: familyBStudentId,
      ownerId: 9060114,
      firstName: "Maya",
      lastName: "FamilyB",
      jobTitle: "Student",
      parentContactId: familyBParentId,
      gradeLevel: "7th",
      caseId: "WP-2026-9202",
    });

    inMemoryVaultFiles.set(familyAStudentId, [
      {
        id: 99501,
        clientId: familyAParentId,
        studentContactId: familyAStudentId,
        fileName: "Noah_Current_IEP.pdf",
        fileKey: sharedFileKeyA,
        fileUrl: `/storage/${sharedFileKeyA}`,
        category: "ieps-504s",
        visibleToClient: true,
      },
      {
        id: 99502,
        clientId: familyAParentId,
        studentContactId: familyAStudentId,
        fileName: "Noah_Internal_Records_Review_Dossier.pdf",
        fileKey: internalFileKeyA,
        fileUrl: `/storage/${internalFileKeyA}`,
        category: "records-review-internal",
        visibleToClient: false,
      },
    ]);

    inMemoryVaultFiles.set(familyBStudentId, [
      {
        id: 99601,
        clientId: familyBParentId,
        studentContactId: familyBStudentId,
        fileName: "Maya_Current_IEP.pdf",
        fileKey: sharedFileKeyB,
        fileUrl: `/storage/${sharedFileKeyB}`,
        category: "ieps-504s",
        visibleToClient: true,
      },
    ]);

    await setClientFileVisibility({
      fileId: 99502,
      fileKey: internalFileKeyA,
      studentContactId: familyAStudentId,
      visibleToClient: false,
      classification: "records_review_internal",
      updatedByUserId: 9060114,
    });
  });

  afterEach(() => {
    delete (globalThis as any).__CF_ENV_DB__;
    delete (globalThis as any).__CF_ENV__;
  });

  // ── 1. Production Worker HTTP Routes: Unauthenticated Blocking ─────────────
  describe("1. Cloudflare Worker HTTP Route Authentication (server/worker.ts)", () => {
    const emptyEnv = {};
    const dummyCtx = { waitUntil: () => {} };

    it("rejects unauthenticated GET /storage/* with 401 and no-store header", async () => {
      const req = new Request(
        `https://custom-crm-pro-staging.clientcare-fa6.workers.dev/storage/${sharedFileKeyA}`,
        { method: "GET" }
      );
      const res = await worker.fetch(req, emptyEnv, dummyCtx);
      expect(res.status).toBe(401);
      expect(res.headers.get("cache-control")).toContain("no-store");
    });

    it("rejects unauthenticated GET /storage/Waypoint Radio/* with 401", async () => {
      const req = new Request(
        "https://custom-crm-pro-staging.clientcare-fa6.workers.dev/storage/Waypoint%20Radio/01%20-%20The%20Lobby/sample.mp3",
        { method: "GET" }
      );
      const res = await worker.fetch(req, emptyEnv, dummyCtx);
      expect(res.status).toBe(401);
    });

    it("rejects unauthenticated POST /api/files/presign and /api/files/iep-presign with 401", async () => {
      for (const route of ["/api/files/presign", "/api/files/iep-presign"]) {
        const req = new Request(
          `https://custom-crm-pro-staging.clientcare-fa6.workers.dev${route}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ fileName: "test.pdf", clientId: familyAStudentId }),
          }
        );
        const res = await worker.fetch(req, emptyEnv, dummyCtx);
        expect(res.status).toBe(401);
      }
    });

    it("rejects unauthenticated POST /api/images/upload with 401", async () => {
      const req = new Request(
        "https://custom-crm-pro-staging.clientcare-fa6.workers.dev/api/images/upload",
        { method: "POST" }
      );
      const res = await worker.fetch(req, emptyEnv, dummyCtx);
      expect(res.status).toBe(401);
    });

    it("rejects unauthenticated GET /api/first-mate/assembly-token with 401", async () => {
      const req = new Request(
        "https://custom-crm-pro-staging.clientcare-fa6.workers.dev/api/first-mate/assembly-token",
        { method: "GET" }
      );
      const res = await worker.fetch(req, emptyEnv, dummyCtx);
      expect(res.status).toBe(401);
    });

    it("never auto-authenticates as local_dev admin inside Cloudflare Worker even if NODE_ENV is 'development'", async () => {
      const prevNodeEnv = process.env.NODE_ENV;
      const prevDisable = process.env.DISABLE_DEV_AUTH_FALLBACK;
      try {
        process.env.NODE_ENV = "development";
        delete process.env.DISABLE_DEV_AUTH_FALLBACK;

        const req = new Request(
          "https://custom-crm-pro-staging.clientcare-fa6.workers.dev/api/trpc/auth.me",
          { method: "GET" }
        );
        const res = await worker.fetch(req, { NODE_ENV: "staging" }, dummyCtx);
        const body = (await res.json()) as any;
        expect(body?.result?.data?.json ?? null).toBeNull();

        const storageReq = new Request(
          `https://custom-crm-pro-staging.clientcare-fa6.workers.dev/storage/${sharedFileKeyA}`,
          { method: "GET" }
        );
        const storageRes = await worker.fetch(storageReq, { NODE_ENV: "staging" }, dummyCtx);
        expect(storageRes.status).toBe(401);
      } finally {
        if (prevNodeEnv !== undefined) process.env.NODE_ENV = prevNodeEnv;
        else delete process.env.NODE_ENV;
        if (prevDisable !== undefined) process.env.DISABLE_DEV_AUTH_FALLBACK = prevDisable;
        else delete process.env.DISABLE_DEV_AUTH_FALLBACK;
      }
    });
  });

  // ── 2. Signed URL, Storage Key & Presign Authorization Boundaries ──────────
  describe("2. Storage Proxy, Signed URL & Upload Presign Authorization", () => {
    it("blocks path traversal on storage key access", async () => {
      const res = await authorizeStorageKeyAccess(
        { user: byronAdminCtx.user, headers: {} },
        {},
        "../../etc/passwd"
      );
      expect(res.status).toBe(403);
    });

    it("allows Parent A to access own child's shared IEP, blocks Family B's IEP", async () => {
      const ownRes = await authorizeStorageKeyAccess(
        { user: parentACtx.user, headers: {} },
        {},
        sharedFileKeyA
      );
      expect(ownRes.status).toBe(200);

      const crossFamilyRes = await authorizeStorageKeyAccess(
        { user: parentACtx.user, headers: {} },
        {},
        sharedFileKeyB
      );
      expect(crossFamilyRes.status).toBe(403);
    });

    it("blocks Parent A from downloading internal-only advocate files even on own child", async () => {
      const internalDossierRes = await authorizeStorageKeyAccess(
        { user: parentACtx.user, headers: {} },
        {},
        internalFileKeyA
      );
      expect(internalDossierRes.status).toBe(403);

      const braindumpRes = await authorizeStorageKeyAccess(
        { user: parentACtx.user, headers: {} },
        {},
        braindumpKey
      );
      expect(braindumpRes.status).toBe(403);
    });

    it("blocks call_center staff (files='none') from student document downloads & uploads, allows authorized owner", async () => {
      const deniedRead = await authorizeStorageKeyAccess(
        { user: callCenterStaffCtx.user, headers: {} },
        {},
        sharedFileKeyA
      );
      expect(deniedRead.status).toBe(403);

      const deniedUpload = await authorizeFileUploadRequest(
        { user: callCenterStaffCtx.user, headers: {} },
        {},
        { targetContactId: familyAStudentId }
      );
      expect(deniedUpload.status).toBe(403);

      const allowedOwnerRead = await authorizeStorageKeyAccess(
        { user: byronAdminCtx.user, headers: {} },
        {},
        internalFileKeyA
      );
      expect(allowedOwnerRead.status).toBe(200);

      const allowedOwnerUpload = await authorizeFileUploadRequest(
        { user: byronAdminCtx.user, headers: {} },
        {},
        { targetContactId: familyAStudentId }
      );
      expect(allowedOwnerUpload.status).toBe(200);
    });

    it("blocks cross-family file presign uploads from Parent A targeting Family B", async () => {
      const res = await authorizeFileUploadRequest(
        { user: parentACtx.user, headers: {} },
        {},
        { targetContactId: familyBStudentId, requireTargetOwnershipForClient: true }
      );
      expect(res.status).toBe(403);
    });
  });

  // ── 3. Client File Visibility Enforcement ──────────────────────────────────
  describe("3. Client File Visibility Boundary (Server-Side)", () => {
    it("filters internal-only files from clientFiles.listVault for parents while exposing them to staff", async () => {
      const parentCaller = appRouter.createCaller(parentACtx);
      const staffCaller = appRouter.createCaller(byronAdminCtx);

      const parentFiles = await parentCaller.clientFiles.listVault({
        studentId: familyAStudentId,
      });
      expect(parentFiles.some((f) => f.fileKey === sharedFileKeyA)).toBe(true);
      expect(parentFiles.some((f) => f.fileKey === internalFileKeyA)).toBe(false);

      const staffFiles = await staffCaller.clientFiles.listVault({
        studentId: familyAStudentId,
      });
      expect(staffFiles.some((f) => f.fileKey === sharedFileKeyA)).toBe(true);
      const internalRow = staffFiles.find((f) => f.fileKey === internalFileKeyA);
      expect(internalRow).toBeDefined();
      expect(internalRow?.visibleToClient).toBe(false);
    });

    it("blocks parents and files='none' staff from calling clientFiles.setVisibility", async () => {
      const parentCaller = appRouter.createCaller(parentACtx);
      const ccCaller = appRouter.createCaller(callCenterStaffCtx);

      await expect(
        parentCaller.clientFiles.setVisibility({
          fileKey: internalFileKeyA,
          visibleToClient: true,
        })
      ).rejects.toThrow();

      await expect(
        ccCaller.clientFiles.setVisibility({
          fileKey: internalFileKeyA,
          visibleToClient: true,
        })
      ).rejects.toThrow();
    });

    it("always treats intrinsic internal categories and prefixes as non-client-visible", async () => {
      expect(
        await isFileVisibleToClient({
          fileKey: "advocate-internal/draft.pdf",
          category: "ieps-504s",
        })
      ).toBe(false);

      expect(
        await isFileVisibleToClient({
          fileKey: "client-files/notes.pdf",
          category: "lawyer-prep",
        })
      ).toBe(false);

      const filtered = await filterFilesVisibleToClient([
        { id: 1, fileKey: sharedFileKeyA, category: "ieps-504s" },
        { id: 2, fileKey: internalFileKeyA, category: "records-review-internal" },
        { id: 3, fileKey: "braindump-images/img.png", category: "other" },
      ]);
      expect(filtered.map((f) => f.id)).toEqual([1]);
    });
  });

  // ── 4. Staff-Only Router Authorization (Meeting Workspace, RRE, Complaints, Lawyer Prep) ──
  describe("4. Staff-Only Router Authorization & RBAC Boundaries", () => {
    it("blocks parents and anonymous callers from Meeting Workspace (PG-043)", async () => {
      const anonCaller = appRouter.createCaller(makeAnonymousCtx());
      const parentCaller = appRouter.createCaller(parentACtx);

      await expect(
        anonCaller.meetingWorkspace.getOrCreate({ studentContactId: familyAStudentId })
      ).rejects.toThrow();

      await expect(
        parentCaller.meetingWorkspace.getOrCreate({ studentContactId: familyAStudentId })
      ).rejects.toThrow();

      await expect(
        parentCaller.meetingWorkspace.listByStudent({ studentContactId: familyAStudentId })
      ).rejects.toThrow();

      await expect(
        parentCaller.meetingWorkspace.save({ id: 1, title: "Tampered" })
      ).rejects.toThrow();
    });

    it("blocks call_center (files='none') from Meeting Workspace & Records Review Engine", async () => {
      const ccCaller = appRouter.createCaller(callCenterStaffCtx);

      await expect(
        ccCaller.meetingWorkspace.getOrCreate({ studentContactId: familyAStudentId })
      ).rejects.toThrow();

      await expect(
        ccCaller.recordsReviewEngine.getOrCreate({ studentContactId: familyAStudentId })
      ).rejects.toThrow();

      await expect(
        ccCaller.recordsReviewEngine.getParentConcernSources({ studentContactId: familyAStudentId })
      ).rejects.toThrow();

      await expect(
        ccCaller.recordsReviewEngine.saveProgress({
          studentContactId: familyAStudentId,
          currentStep: 2,
        })
      ).rejects.toThrow();
    });

    it("allows read-only operations staff (files='view') to view RRE sessions but blocks mutations", async () => {
      await upsertStaffAccessProfile({
        userId: 9060991,
        openId: "user_ops_readonly_phase005",
        employeeId: "emp-ops-phase005",
        name: "Ops Viewer",
        email: "ops.viewer@waypointadvocates.com",
        primaryRole: "operations",
        additionalRoles: [],
        isProtectedOwner: false,
        hasAdminAccess: false,
        isStaff: true,
        accountStatus: "active",
        modulePermissions: {},
        caseWorkspaceAccess: { files: "view" },
        permissionOverrides: {},
      });
      const opsCtx = makeStaffCtx({
        id: 9060991,
        openId: "user_ops_readonly_phase005",
        name: "Ops Viewer",
        email: "ops.viewer@waypointadvocates.com",
        role: "user",
      });
      const opsCaller = appRouter.createCaller(opsCtx);

      const listRes = await opsCaller.recordsReviewEngine.listActive();
      expect(Array.isArray(listRes.sessions)).toBe(true);

      await expect(
        opsCaller.recordsReviewEngine.saveProgress({
          studentContactId: familyAStudentId,
          currentStep: 2,
        })
      ).rejects.toThrow(/edit permission/i);
    });

    it("enforces Workspace Privacy Lock on adminProcedure (parity with protectedProcedure)", async () => {
      await upsertStaffAccessProfile({
        userId: 9060992,
        openId: "user_admin_lock_phase005",
        employeeId: "emp-admin-lock-phase005",
        name: "Locked Admin",
        email: "locked.admin@waypointadvocates.com",
        primaryRole: "management",
        additionalRoles: [],
        isProtectedOwner: false,
        hasAdminAccess: true,
        isStaff: true,
        accountStatus: "active",
        modulePermissions: {},
        caseWorkspaceAccess: { files: "manage" },
        permissionOverrides: {},
      });
      const lockedAdminCtx = makeStaffCtx({
        id: 9060992,
        openId: "user_admin_lock_phase005",
        name: "Locked Admin",
        email: "locked.admin@waypointadvocates.com",
        role: "admin",
      });
      await setupEmployeePin(lockedAdminCtx.user!, "4829", "4829");
      await lockEmployeeWorkspace(lockedAdminCtx.user!, "manual");

      const lockedAdminCaller = appRouter.createCaller(lockedAdminCtx);
      await expect(
        lockedAdminCaller.clientFiles.listForAdmin({ clientId: familyAStudentId })
      ).rejects.toThrow(/WORKSPACE_LOCKED/i);
    });

    it("blocks anonymous and parent callers from State Complaint drafts, Complaint Engine, and Lawyer Prep", async () => {
      const anonCaller = appRouter.createCaller(makeAnonymousCtx());
      const parentCaller = appRouter.createCaller(parentACtx);

      await expect(anonCaller.stateComplaint.listDrafts()).rejects.toThrow();
      await expect(
        anonCaller.stateComplaint.saveDraft({ studentId: familyAStudentId, draftJson: "{}" })
      ).rejects.toThrow();
      await expect(
        parentCaller.stateComplaint.getDraft({ studentId: familyAStudentId })
      ).rejects.toThrow();
      await expect(parentCaller.complaintEngine.listCases()).rejects.toThrow();
      await expect(
        parentCaller.lawyerPrep.getLegalStatus({ studentContactId: familyAStudentId })
      ).rejects.toThrow();
      await expect(
        parentCaller.lawyerPrep.updateLegalStatus({
          studentContactId: familyAStudentId,
          lawyerInvolved: true,
        })
      ).rejects.toThrow();
    });
  });

  // ── 5. Client Portal Cross-Family Isolation & Project Task Boundary ────────
  describe("5. Client Portal Isolation & Project Task Boundary", () => {
    it("rejects unauthenticated and cross-family Parking Lot (PG-023-PRK) access", async () => {
      const anonCaller = appRouter.createCaller(makeAnonymousCtx());
      const parentACaller = appRouter.createCaller(parentACtx);

      await expect(
        anonCaller.portal.getParkingLotItems({ studentContactId: familyAStudentId })
      ).rejects.toThrow();

      await expect(
        anonCaller.portal.parkItem({ studentContactId: familyAStudentId, title: "Anon item" })
      ).rejects.toThrow();

      await expect(
        parentACaller.portal.getParkingLotItems({ studentContactId: familyBStudentId })
      ).rejects.toThrow();

      await expect(
        parentACaller.portal.parkItem({ studentContactId: familyBStudentId, title: "Cross-family" })
      ).rejects.toThrow();
    });

    it("getTasksAssignedToStudent strictly filters to client-assigned non-staff tasks (no project-wide leakage)", async () => {
      const capturedSql: string[] = [];
      const mockD1 = {
        prepare(sql: string) {
          capturedSql.push(sql);
          return {
            bind() {
              return this;
            },
            async all() {
              return { results: [] };
            },
            async raw() {
              return [];
            },
            async first() {
              return null;
            },
            async run() {
              return { meta: {} };
            },
          };
        },
      };
      (globalThis as any).__CF_ENV_DB__ = mockD1;

      await db.getTasksAssignedToStudent(familyAStudentId);

      const taskSelectSql = capturedSql.find((s) =>
        s.toLowerCase().includes("projecttasks")
      );
      expect(taskSelectSql).toBeDefined();
      expect(taskSelectSql!.toLowerCase()).toContain("assignedto");
      expect(taskSelectSql!.toLowerCase()).toContain("assignedtouserid");
      expect(taskSelectSql!.toLowerCase()).toContain("is null");
      // Must NEVER include project-wide OR fallback (`projectId in (...)`) that leaked internal staff tasks
      expect(taskSelectSql!.toLowerCase()).not.toContain("projectid\" in");
      expect(taskSelectSql!.toLowerCase()).not.toContain("projectid` in");
    });

    it("blocks Parent A from mutating another family's or internal task ID via portal task endpoints", async () => {
      const parentACaller = appRouter.createCaller(parentACtx);

      await expect(
        parentACaller.portal.updateTaskStatus({
          taskId: 88888,
          status: "Done",
          studentContactId: familyAStudentId,
        })
      ).rejects.toThrow();

      await expect(
        parentACaller.portal.markTaskSeen({
          taskId: 88888,
          studentContactId: familyAStudentId,
        })
      ).rejects.toThrow();

      await expect(
        parentACaller.portal.toggleTaskStep({
          stepId: 88888,
          isComplete: true,
          studentContactId: familyAStudentId,
        })
      ).rejects.toThrow();
    });
  });

  // ── 6. Fail-Closed Credentials & Onboarding Email Verification ─────────────
  describe("6. Fail-Closed Secrets & Hardcoded Credential Elimination", () => {
    it("contains zero hardcoded R2 keys, Clerk secret keys, or static JWT secrets in source files", () => {
      const filesToScan = [
        "server/_core/r2Client.ts",
        "server/_core/context.ts",
        "server/_core/env.ts",
        "server/_core/clerkSecret.ts",
        "server/routers/portalAuth.ts",
        "server/routers/portalProvisioning.ts",
        "server/db/myco.ts",
        ".github/workflows/deploy.yml",
      ];
      for (const rel of filesToScan) {
        const content = fs.readFileSync(path.resolve(process.cwd(), rel), "utf8");
        expect(content).not.toMatch(/sk_test_[A-Za-z0-9]{15,}/);
        expect(content).not.toMatch(/sk_live_[A-Za-z0-9]{15,}/);
        expect(content).not.toMatch(/pk_test_[A-Za-z0-9]{15,}/);
        expect(content).not.toMatch(/dev-secret-change-me-in-production/i);
        expect(content).not.toMatch(/whsec_waypoint_myco_local/i);
        expect(content).not.toMatch(/accessKeyId\s*:\s*["'][0-9a-f]{20,}["']/i);
        expect(content).not.toMatch(/secretAccessKey\s*:\s*["'][0-9a-f]{32,}["']/i);
        expect(content).not.toMatch(/["'][0-9a-f]{64}["']/i);
      }
    });

    it("fails closed when R2 or Clerk secrets are missing from environment", () => {
      const prevR2Id = process.env.R2_ACCESS_KEY_ID;
      const prevR2Sec = process.env.R2_SECRET_ACCESS_KEY;
      const prevClerk = process.env.CLERK_SECRET_KEY;
      try {
        delete process.env.R2_ACCESS_KEY_ID;
        delete process.env.R2_SECRET_ACCESS_KEY;
        delete process.env.CLERK_SECRET_KEY;

        expect(getR2Config().configured).toBe(false);
        expect(() => getR2Client()).toThrow(/R2 storage credentials/i);
        expect(getClerkSecretKey()).toBe("");
        expect(() => requireClerkSecretKey()).toThrow(/CLERK_SECRET_KEY/i);
      } finally {
        if (prevR2Id !== undefined) process.env.R2_ACCESS_KEY_ID = prevR2Id;
        if (prevR2Sec !== undefined) process.env.R2_SECRET_ACCESS_KEY = prevR2Sec;
        if (prevClerk !== undefined) process.env.CLERK_SECRET_KEY = prevClerk;
      }
    });

    it("getCookieSecret fails closed (empty) outside test mode when JWT_SECRET is unset", () => {
      const prevJwt = process.env.JWT_SECRET;
      const prevEnv = process.env.NODE_ENV;
      const prevVitest = process.env.VITEST;
      try {
        delete process.env.JWT_SECRET;
        process.env.NODE_ENV = "production";
        delete process.env.VITEST;
        expect(getCookieSecret()).toBe("");
      } finally {
        if (prevJwt !== undefined) process.env.JWT_SECRET = prevJwt;
        if (prevEnv !== undefined) process.env.NODE_ENV = prevEnv;
        if (prevVitest !== undefined) process.env.VITEST = prevVitest;
      }
    });

    it("rejects staff invitation acceptance when acceptingEmail is omitted", async () => {
      const created = await onboardStaffEmployee({
        name: "Test New Staff",
        email: `newstaff.phase005.${Date.now()}@waypointadvocates.com`,
        jobTitle: "Special Education Advocate",
        primaryRole: "advocate",
        actorUser: byronAdminCtx.user,
      });
      await expect(
        acceptStaffInvitation({
          token: created.invitation.token,
          // intentionally omitting acceptingEmail
        })
      ).rejects.toThrow(/matching the invited employee email/i);
    });
  });
});
