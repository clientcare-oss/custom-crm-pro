import { beforeEach, describe, expect, it } from "vitest";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";
import {
  inMemoryAgreements,
  inMemorySigners,
  inMemoryTemplates,
} from "./routers/agreements";
import {
  __resetAgreementDeliveryHistoryForTests,
  inMemoryVaultFilesByAgreementId,
} from "./db/agreementDeliveryHistory";

const TINY_PNG_BASE64 =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

function makeAdminCtx(userId = 9060114): TrpcContext {
  return {
    user: {
      id: userId,
      openId: "user_3HamsO4oLoKLKOnDi9BR16e6RZW",
      email: "byron@waypointadvocates.com",
      name: "Byron Honea",
      loginMethod: "clerk",
      role: "admin",
      createdAt: new Date(),
      updatedAt: new Date(),
      lastSignedIn: new Date(),
    } as any,
    req: { protocol: "http", headers: { host: "localhost:3000" } } as any,
    res: { clearCookie: () => {} } as any,
  } as any;
}

function makePortalCtx(clientContactId: number): TrpcContext {
  return {
    user: {
      id: clientContactId,
      contactId: clientContactId,
      openId: `client-family-${clientContactId}`,
      email: `parent${clientContactId}@example.com`,
      name: "Claire Mercer",
      loginMethod: "clerk",
      role: "client",
      createdAt: new Date(),
      updatedAt: new Date(),
      lastSignedIn: new Date(),
    } as any,
    req: { protocol: "http", headers: { host: "localhost:3000" } } as any,
    res: { clearCookie: () => {} } as any,
  } as any;
}

describe("Waypoint Agreements Signing Desk (PG-046)", () => {
  beforeEach(() => {
    inMemoryTemplates.clear();
    inMemoryAgreements.clear();
    inMemorySigners.clear();
    __resetAgreementDeliveryHistoryForTests();
  });

  it("enforces approved template status, previews filled wording, preserves frozen Version 1 after Version 2 approval, tracks delivery & reminders, and distinguishes Signed vs Filed in Vault", async () => {
    const admin = appRouter.createCaller(makeAdminCtx());

    // 1. Draft template is rejected when requireApproved=true
    const draftTpl = await admin.agreements.saveTemplate({
      name: "Unapproved Draft Service Agreement",
      agreementType: "service_agreement",
      content: "<p>Draft wording for {{client_name}}</p>",
      status: "draft",
    });
    expect(draftTpl.version).toBe(1);

    await expect(
      admin.agreements.createFromTemplate({
        templateId: draftTpl.id,
        clientId: 9101,
        sendImmediately: true,
        requireApproved: true,
      })
    ).rejects.toThrow(/Only approved agreement templates/);

    // 2. Create an approved Version 1 Service Agreement in Templates
    const approvedV1 = await admin.agreements.saveTemplate({
      name: "Service Agreement",
      agreementType: "service_agreement",
      content:
        "<p>This Service Agreement (Version 1 baseline clause) outlines Waypoint Advocates services for <strong>{{client_name}}</strong> effective {{agreement_date}}.</p>",
      status: "active",
      initialsRequired: 0,
      requiredAcknowledgments: JSON.stringify([]),
    });
    expect(approvedV1.version).toBe(1);
    expect(approvedV1.status).toBe("active");

    // 3. Full-document preview fills fields cleanly before creating/sending
    const preview = await admin.agreements.previewFromTemplate({
      templateId: approvedV1.id,
      clientId: 9101,
    });
    expect(preview.templateVersion).toBe(1);
    expect(preview.templateName).toBe("Service Agreement");
    expect(preview.renderedContent).toContain("Version 1 baseline clause");
    expect(preview.renderedContent).not.toContain("{{client_name}}");

    // 4. Prepare and send agreement to Family A (9101)
    const sentA = await admin.agreements.createFromTemplate({
      templateId: approvedV1.id,
      clientId: 9101,
      sendImmediately: true,
      requireApproved: true,
    });
    expect(sentA.success).toBe(true);
    expect(sentA.templateVersion).toBe(1);

    const listAfterSend = await admin.agreements.list();
    const rowA = listAfterSend.find((a: any) => a.id === sentA.id);
    expect(rowA).toBeDefined();
    expect(rowA.displayStatus).toBe("Awaiting signature");
    expect(rowA.templateVersion).toBe(1);
    expect(rowA.vaultFiled).toBe(false);

    // 5. Send a reminder and confirm delivery history records prepared, sent, and reminder_sent
    const remRes = await admin.agreements.sendReminder({ id: sentA.id });
    expect(remRes.success).toBe(true);

    const historyBeforeSign = await admin.agreements.getDeliveryHistory({ id: sentA.id });
    const typesBefore = historyBeforeSign.map((e) => e.eventType);
    expect(typesBefore).toContain("created");
    expect(typesBefore).toContain("sent");
    expect(typesBefore).toContain("reminder_sent");

    // 6. Parent opens and signs through existing Parent Portal flow
    const portalFamilyA = appRouter.createCaller(makePortalCtx(9101));
    const clientView = await portalFamilyA.agreements.clientGet({ id: sentA.id });
    expect(clientView.templateVersion).toBe(1);
    expect(clientView.agreement.content).toContain("Version 1 baseline clause");

    const signRes = await portalFamilyA.agreements.clientSign({
      id: sentA.id,
      signerName: "Claire Mercer",
      signaturePngBase64: TINY_PNG_BASE64,
      acknowledgments: [],
      eSignConsent: true,
    });
    expect(signRes.success).toBe(true);
    expect(signRes.vaultFiled).toBe(true);
    expect(signRes.pdfUrl).toContain("signed-agreement-");

    // Verify advocate view now shows "Filed in Vault" with openable Vault PDF & complete delivery history
    const detailAfterSign = await admin.agreements.get({ id: sentA.id });
    expect(detailAfterSign.displayStatus).toBe("Filed in Vault");
    expect(detailAfterSign.vaultFiled).toBe(true);
    expect(detailAfterSign.vaultFileUrl).toBe(signRes.pdfUrl);
    const typesAfter = detailAfterSign.deliveryHistory.map((e) => e.eventType);
    expect(typesAfter).toContain("viewed");
    expect(typesAfter).toContain("signed");
    expect(typesAfter).toContain("filed_in_vault");

    // 7. Verify honest "Signed" vs "Filed in Vault" distinction when Vault file is not yet available
    inMemoryVaultFilesByAgreementId.delete(sentA.id);
    const detailWithoutVaultFile = await admin.agreements.get({ id: sentA.id });
    expect(detailWithoutVaultFile.vaultFiled).toBe(false);
    expect(detailWithoutVaultFile.displayStatus).toBe("Signed");

    // 8. Approve a newer Version 2 in Templates — verify Family A's copy stays Version 1 intact!
    const approvedV2 = await admin.agreements.saveTemplate({
      id: approvedV1.id,
      name: "Service Agreement",
      agreementType: "service_agreement",
      content:
        "<p>This Service Agreement (Version 2 revised terms) applies to new engagements for <strong>{{client_name}}</strong>.</p>",
      status: "active",
      initialsRequired: 0,
      requiredAcknowledgments: JSON.stringify([]),
    });
    expect(approvedV2.version).toBe(2);

    // Family A's previously sent/signed agreement MUST remain Version 1 with original wording
    const familyACopy = await admin.agreements.get({ id: sentA.id });
    expect(familyACopy.templateVersion).toBe(1);
    expect(familyACopy.agreement.content).toContain("Version 1 baseline clause");
    expect(familyACopy.agreement.content).not.toContain("Version 2 revised terms");

    // New agreement prepared for Family B pulls Version 2 cleanly
    const draftB = await admin.agreements.createFromTemplate({
      templateId: approvedV1.id,
      clientId: 9102,
      sendImmediately: false,
      requireApproved: true,
    });
    expect(draftB.templateVersion).toBe(2);
    const familyBCopy = await admin.agreements.get({ id: draftB.id });
    expect(familyBCopy.displayStatus).toBe("Draft");
    expect(familyBCopy.templateVersion).toBe(2);
    expect(familyBCopy.agreement.content).toContain("Version 2 revised terms");
  });
});
