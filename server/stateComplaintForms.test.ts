import fs from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { US_50_STATES } from "../shared/stateComplaintForms";
import {
  __resetStateComplaintFormsForTests,
  checkStateFormSourceLinks,
  createStateComplaintForm,
  getStateComplaintFormsDetail,
  getStateComplaintFormsDirectory,
  recordStateFormUsage,
  saveStateOfficialSource,
  updateStateComplaintFormMeta,
  verifyCurrentStateFormCopy,
} from "./db/stateComplaintForms";
import {
  attachFormVersionToCase,
  cancelStagedStateFormReplacement,
  getCaseAttachedForm,
  getStateFormVersionByPublicId,
  publishStagedStateFormReplacement,
  stageStateFormReplacement,
} from "./db/stateComplaintFormsVersioning";
import { readStateFormBinary } from "./db/stateComplaintFormsStorage";
import { appRouter } from "./routers";

function makeStaffCaller(name = "Byron Honea", id = 101) {
  return appRouter.createCaller({
    req: {} as any,
    res: {} as any,
    user: {
      id,
      openId: `staff-${id}`,
      name,
      email: "byron@waypointadvocates.com",
      role: "admin",
      isStaff: true,
      accountStatus: "active",
    } as any,
  });
}

function makeParentCaller(id = 9001) {
  return appRouter.createCaller({
    req: {} as any,
    res: {} as any,
    user: {
      id,
      openId: `parent-${id}`,
      name: "Parent User",
      email: "parent@example.com",
      role: "client",
      isStaff: false,
      accountStatus: "active",
    } as any,
  });
}

const SAMPLE_PDF_V1 = Buffer.from(
  "%PDF-1.4\n% V1 ORIGINAL COPY\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n%%EOF\n",
  "utf8"
);
const SAMPLE_PDF_V2 = Buffer.from(
  "%PDF-1.4\n% V2 PROPOSED REPLACEMENT\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n%%EOF\n",
  "utf8"
);

describe("PG-020 · State Complaint Forms Reference Desk", () => {
  beforeEach(() => {
    __resetStateComplaintFormsForTests();
  });

  it("lists all 50 U.S. states alphabetically and connects existing Georgia GaDOE PDF as Awaiting review", async () => {
    expect(US_50_STATES).toHaveLength(50);
    expect(US_50_STATES[0].name).toBe("Alabama");
    expect(US_50_STATES[49].name).toBe("Wyoming");

    const dir = await getStateComplaintFormsDirectory();
    expect(dir.states).toHaveLength(50);
    expect(dir.states.map((s) => s.name)).toEqual(US_50_STATES.map((s) => s.name));
    expect(dir.frequentlyUsed).toHaveLength(0);

    const ga = dir.states.find((s) => s.code === "GA")!;
    expect(ga.formCount).toBe(1);
    expect(ga.status).toBe("needs_review");
    expect(ga.statusLabel).toBe("Needs review");
    expect(ga.needsAttention).toBe(true);
    expect(ga.attentionReasons.some((r) => r.code === "awaiting_verification")).toBe(true);

    const gaDetail = await getStateComplaintFormsDetail("GA");
    expect(gaDetail.forms).toHaveLength(1);
    expect(gaDetail.forms[0].currentVersion?.fileName).toBe("gadoe-formal-complaint-form.pdf");
    expect(gaDetail.forms[0].currentVersion?.verifiedAt).toBeNull();

    const bin = await readStateFormBinary(gaDetail.forms[0].currentVersion!.storageKey);
    expect(bin).not.toBeNull();
    expect(bin!.data.byteLength).toBeGreaterThan(100);
  });

  it("ranks up to 5 Frequently used states from real team usage while preserving alphabetical directory order", async () => {
    for (let i = 0; i < 4; i++) await recordStateFormUsage({ stateCode: "FL", action: "open_state", userId: 1 });
    for (let i = 0; i < 6; i++) await recordStateFormUsage({ stateCode: "GA", action: "open_state", userId: 1 });
    for (let i = 0; i < 2; i++) await recordStateFormUsage({ stateCode: "TX", action: "open_state", userId: 1 });
    for (let i = 0; i < 3; i++) await recordStateFormUsage({ stateCode: "NC", action: "open_state", userId: 1 });
    await recordStateFormUsage({ stateCode: "CA", action: "open_state", userId: 1 });
    await recordStateFormUsage({ stateCode: "OH", action: "open_state", userId: 1 });

    const dir = await getStateComplaintFormsDirectory();
    expect(dir.frequentlyUsed).toHaveLength(5);
    expect(dir.frequentlyUsed.map((s) => s.code).slice(0, 4)).toEqual(["GA", "FL", "NC", "TX"]);
    // Frequently used states still hold their exact alphabetical slots in the 50-state directory
    expect(dir.states.findIndex((s) => s.code === "FL")).toBe(8);
    expect(dir.states.findIndex((s) => s.code === "GA")).toBe(9);
  });

  it("allows saving official source before file upload and supports multiple forms per state", async () => {
    const emptyTx = await getStateComplaintFormsDetail("TX");
    expect(emptyTx.status).toBe("no_form_on_file");
    expect(emptyTx.statusLabel).toBe("No form on file");
    expect(emptyTx.needsAttention).toBe(true);
    expect(emptyTx.attentionReasons.some((r) => r.code === "missing_form")).toBe(true);

    // Save official source BEFORE uploading any file
    const savedSrc = await saveStateOfficialSource({
      stateCode: "TX",
      issuingAgency: "Texas Education Agency (TEA) — Special Education Dispute Resolution",
      officialWebpageUrl: "https://tea.texas.gov/academics/special-student-populations/special-education/dispute-resolution",
      directDownloadUrl: "https://tea.texas.gov/forms/special-ed-complaint.pdf",
      userName: "Byron Honea",
    });
    expect(savedSrc.officialWebpageUrl).toContain("tea.texas.gov");
    expect(savedSrc.directDownloadUrl).toContain("special-ed-complaint.pdf");

    // Add two distinct forms to Texas
    const formA = await createStateComplaintForm({
      stateCode: "TX",
      title: "Special Education Complaint Form (English)",
      file: { fileName: "tea-complaint-en.pdf", mimeType: "application/pdf", data: SAMPLE_PDF_V1 },
      userName: "Byron Honea",
    });
    const formB = await createStateComplaintForm({
      stateCode: "TX",
      title: "Special Education Complaint Form (Spanish)",
      file: { fileName: "tea-complaint-es.pdf", mimeType: "application/pdf", data: SAMPLE_PDF_V1 },
      userName: "Byron Honea",
    });

    const txDetail = await getStateComplaintFormsDetail("TX");
    expect(txDetail.forms).toHaveLength(2);
    expect(txDetail.forms.map((f) => f.title)).toEqual([
      "Special Education Complaint Form (English)",
      "Special Education Complaint Form (Spanish)",
    ]);
    expect(formA.officialWebpageUrl).toContain("tea.texas.gov");
    expect(formB.directDownloadUrl).toContain("special-ed-complaint.pdf");
  });

  it("tracks link availability separately from human verification and updates Needs attention accurately", async () => {
    const gaDetail = await getStateComplaintFormsDetail("GA");
    const gaFormId = gaDetail.forms[0].id;

    // 1. Link check returns 200 OK — MUST NOT mark the form human-verified!
    const checkedOk = await checkStateFormSourceLinks(gaFormId, async () => ({
      status: "reachable",
      httpStatus: 200,
    }));
    expect(checkedOk.webpageLinkStatus).toBe("reachable");
    expect(checkedOk.currentVersion?.verifiedAt).toBeNull();
    expect(checkedOk.status).toBe("needs_review");
    expect(checkedOk.attentionReasons.some((r) => r.code === "awaiting_verification")).toBe(true);

    // 2. Human advocate verifies current copy WITHOUT uploading a replacement
    const verified = await verifyCurrentStateFormCopy({
      formId: gaFormId,
      userId: 101,
      userName: "Byron Honea",
    });
    expect(verified.currentVersion?.verifiedByName).toBe("Byron Honea");
    expect(verified.currentVersion?.verifiedAt).toBeTruthy();
    expect(verified.status).toBe("on_file");
    expect(verified.attentionReasons).toHaveLength(0);

    // 3. Broken source link puts state back into Needs attention even when previously verified
    const broken = await updateStateComplaintFormMeta({
      formId: gaFormId,
      officialWebpageUrl: "https://www.gadoe.org/broken-form-page",
      webpageLinkStatus: "broken",
    });
    expect(broken.status).toBe("needs_review");
    expect(broken.attentionReasons.some((r) => r.code === "broken_webpage_link")).toBe(true);

    // 4. Correcting the source URL clears the broken flag and restores On file
    const repaired = await updateStateComplaintFormMeta({
      formId: gaFormId,
      officialWebpageUrl: "https://www.gadoe.org/special-education/dispute-resolution",
    });
    expect(repaired.webpageLinkStatus).toBe("unchecked");
    expect(repaired.status).toBe("on_file");
    expect(repaired.attentionReasons).toHaveLength(0);

    // 5. Overdue review date flags review_due in Needs attention
    const overdue = await updateStateComplaintFormMeta({
      formId: gaFormId,
      reviewDueAt: "2020-01-01T00:00:00.000Z",
    });
    expect(overdue.status).toBe("needs_review");
    expect(overdue.attentionReasons.some((r) => r.code === "review_due")).toBe(true);
  });

  it("stages, cancels, and publishes replacements safely while preserving version history & older case attachments", async () => {
    const gaDetail = await getStateComplaintFormsDetail("GA");
    const gaForm = gaDetail.forms[0];
    const v1 = gaForm.currentVersion!;

    // Verify v1 first so its verification metadata is recorded before replacement
    await verifyCurrentStateFormCopy({ formId: gaForm.id, userId: 101, userName: "Byron Honea" });

    // Attach v1 to an existing older complaint case (Case A)
    const caseA = await attachFormVersionToCase({
      draftKey: "draft_student_120042",
      studentId: 120042,
      stateCode: "GA",
      formId: gaForm.id,
      userId: 101,
      userName: "Byron Honea",
    });
    expect(caseA.versionNumber).toBe(1);
    expect(caseA.versionPublicId).toBe(v1.publicId);

    // 1. Stage a replacement -> current active copy MUST remain v1
    const staged1 = await stageStateFormReplacement({
      formId: gaForm.id,
      fileName: "gadoe-2026-draft.pdf",
      mimeType: "application/pdf",
      data: SAMPLE_PDF_V2,
      userId: 101,
      userName: "Byron Honea",
    });
    expect(staged1.currentVersion?.id).toBe(v1.id);
    expect(staged1.stagedVersion?.fileName).toBe("gadoe-2026-draft.pdf");

    // 2. Cancel replacement -> staged discarded, v1 remains active
    const canceled = await cancelStagedStateFormReplacement(gaForm.id);
    expect(canceled.currentVersion?.id).toBe(v1.id);
    expect(canceled.stagedVersion).toBeNull();

    // 3. Stage and publish ("Use this version")
    await stageStateFormReplacement({
      formId: gaForm.id,
      fileName: "gadoe-2026-official.pdf",
      mimeType: "application/pdf",
      data: SAMPLE_PDF_V2,
      officialWebpageUrl: "https://www.gadoe.org/special-ed/formal-complaint-2026",
      directDownloadUrl: "https://www.gadoe.org/forms/gadoe-2026-official.pdf",
      notes: "2026 Georgia SEA form update",
      userId: 101,
      userName: "Byron Honea",
    });

    const published = await publishStagedStateFormReplacement({
      formId: gaForm.id,
      userId: 101,
      userName: "Byron Honea",
    });
    expect(published.currentVersion?.fileName).toBe("gadoe-2026-official.pdf");
    expect(published.stagedVersion).toBeNull();
    expect(published.historyVersions).toHaveLength(2);

    // Previous version (v1) retained in Version history with verification, source snapshot, replacement date & original file!
    const archivedV1 = published.historyVersions.find((v) => v.id === v1.id)!;
    expect(archivedV1.status).toBe("archived");
    expect(archivedV1.replacedAt).toBeTruthy();
    expect(archivedV1.verifiedByName).toBe("Byron Honea");
    expect(archivedV1.verifiedAt).toBeTruthy();
    expect(archivedV1.officialWebpageUrlSnapshot).toContain("gadoe.org");

    const v1Lookup = await getStateFormVersionByPublicId(archivedV1.publicId);
    expect(v1Lookup?.fileName).toBe("gadoe-formal-complaint-form.pdf");

    // Older Case A STILL opens v1 even after v2 is published!
    const caseAAfter = await getCaseAttachedForm({ draftKey: "draft_student_120042" });
    expect(caseAAfter?.versionId).toBe(v1.id);
    expect(caseAAfter?.versionPublicId).toBe(v1.publicId);
    expect(caseAAfter?.versionNumber).toBe(1);
    expect(caseAAfter?.hasNewerVersion).toBe(true);

    // New Case B automatically gets the newly published v2!
    const caseB = await attachFormVersionToCase({
      draftKey: "draft_student_999001",
      studentId: 999001,
      stateCode: "GA",
      formId: gaForm.id,
      userId: 101,
      userName: "Byron Honea",
    });
    expect(caseB.versionId).toBe(published.currentVersion!.id);
    expect(caseB.fileName).toBe("gadoe-2026-official.pdf");
    expect(caseB.hasNewerVersion).toBe(false);
  });

  it("enforces staff-only tRPC access and Rule A / Rule F guardrails on all State Complaint Forms files", async () => {
    const parentCaller = makeParentCaller();
    await expect(parentCaller.stateComplaintForms.getDirectory()).rejects.toThrow(/FORBIDDEN|staff|permission/i);

    const staffCaller = makeStaffCaller();
    const dir = await staffCaller.stateComplaintForms.getDirectory();
    expect(dir.states).toHaveLength(50);

    const filesToCheck = [
      "shared/stateComplaintForms.ts",
      "server/db/stateComplaintFormsStorage.ts",
      "server/db/stateComplaintForms.ts",
      "server/db/stateComplaintFormsMutations.ts",
      "server/db/stateComplaintFormsVersioning.ts",
      "server/db/stateComplaintFormsCaseLinks.ts",
      "server/routers/stateComplaintForms.ts",
      "server/stateComplaintFormRoutes.ts",
      "client/src/styles/stateComplaintForms.css",
      "client/src/components/complaint/forms/CompareCopiesPull.tsx",
      "client/src/components/complaint/forms/FormDocumentPreview.tsx",
      "client/src/components/complaint/forms/FormComparisonModal.tsx",
      "client/src/components/complaint/forms/FormSourceVerificationPanel.tsx",
      "client/src/components/complaint/forms/FormVersionHistoryModal.tsx",
      "client/src/components/complaint/forms/AddOrReplaceFormModal.tsx",
      "client/src/components/complaint/forms/StateDirectorySidebar.tsx",
      "client/src/components/complaint/forms/StateComplaintFormsDesk.tsx",
    ];

    for (const rel of filesToCheck) {
      const full = path.join(process.cwd(), rel);
      const content = fs.readFileSync(full, "utf8");
      const lines = content.split(/\r?\n/).length;
      expect(lines, `${rel} exceeds soft file size limit (620)`).toBeLessThanOrEqual(620);
      expect(content, `${rel} violates Rule F terminology guardrail`).not.toMatch(
        /master\s+(?:iep\s+)?coach/i
      );
      expect(content, `${rel} should not embed a mockup logo`).not.toContain("/waypoint-logo.png");
    }
  });
});
