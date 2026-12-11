import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";
import { __setMockEmailTransportForTests, type EmailPayload } from "./_core/email";
import {
  __resetMediaLibraryMemoryForTests,
  setMediaAssetBinaryMemoryForTests,
} from "./db/mediaLibrary";
import { handleWorkerMediaRequest } from "./mediaRoutes";
import { inMemoryContacts } from "./db/contacts";
import { inMemoryAgreements, inMemoryTemplates } from "./routers/agreements";
import {
  DESTINATION_CROP_RULES,
  buildDestinationImageInlineStyle,
  computeMaskingFrameLayout,
} from "../shared/mediaCropRules";

// Minimal valid 1x1 PNG binary
const TINY_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
const ALT_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const TINY_PDF_BASE64 = Buffer.from(
  "%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n",
  "utf8"
).toString("base64");

function createStaffCtx(overrides?: {
  userId?: number;
  openId?: string;
  email?: string;
  companyId?: string;
}): TrpcContext {
  const userId = overrides?.userId ?? 9060114;
  return {
    user: {
      id: userId,
      openId: overrides?.openId ?? "user_3HamsO4oLoKLKOnDi9BR16e6RZW",
      email: overrides?.email ?? "byron@waypointadvocates.com",
      name: "Byron Honea",
      loginMethod: "clerk",
      role: "admin",
      createdAt: new Date(),
      updatedAt: new Date(),
      lastSignedIn: new Date(),
      ...(overrides?.companyId ? { companyId: overrides.companyId } : {}),
    } as any,
    req: {
      protocol: "https",
      headers: {
        host: "portal.waypointadvocates.test",
        "user-agent": "Vitest-MediaLibrary-E2E",
        ...(overrides?.companyId ? { "x-waypoint-company-id": overrides.companyId } : {}),
      },
      ip: "127.0.0.1",
    } as any,
    res: { clearCookie: () => {} } as any,
  };
}

function createFamilyPortalCtx(familyContactId: number, email: string, name: string): TrpcContext {
  return {
    user: {
      id: familyContactId,
      contactId: familyContactId,
      openId: `client-family-${familyContactId}`,
      email,
      name,
      loginMethod: "clerk",
      role: "client",
      createdAt: new Date(),
      updatedAt: new Date(),
      lastSignedIn: new Date(),
    } as any,
    req: {
      protocol: "https",
      headers: { "user-agent": "Parent-Portal-Browser" },
      ip: "198.51.100.22",
    } as any,
    res: { clearCookie: () => {} } as any,
  };
}

function extractAgreementIdFromHref(href: string): number {
  const url = new URL(href);
  expect(url.pathname).toBe("/portal");
  expect(url.searchParams.get("tab")).toBe("agreements");
  const id = Number(url.searchParams.get("agreementId"));
  expect(Number.isInteger(id) && id > 0).toBe(true);
  return id;
}

function extractCoverAndTextLinks(html: string): {
  coverHref: string;
  coverImgSrc: string;
  textHref: string;
} {
  const coverAnchorMatch = html.match(
    /<a\b[^>]*href="([^"]+)"[^>]*data-agreement-cover-link="true"[^>]*>([\s\S]*?)<\/a>/i
  );
  expect(coverAnchorMatch, `Expected clickable cover link in email HTML:\n${html}`).toBeTruthy();
  const coverHref = coverAnchorMatch![1].replace(/&amp;/g, "&");
  const imgMatch = coverAnchorMatch![2].match(/<img\b[^>]*src="([^"]+)"/i);
  expect(imgMatch, "Expected <img> inside clickable cover link").toBeTruthy();

  const textLinkMatch = html.match(
    /<a\b[^>]*href="([^"]+)"[^>]*data-agreement-text-link="true"[^>]*>([\s\S]*?)<\/a>/i
  );
  expect(textLinkMatch, `Expected visible "Open your service agreement" text link in HTML:\n${html}`).toBeTruthy();
  expect(textLinkMatch![2].replace(/<[^>]+>/g, "").trim()).toBe("Open your service agreement");
  const textHref = textLinkMatch![1].replace(/&amp;/g, "&");

  return {
    coverHref,
    coverImgSrc: imgMatch![1],
    textHref,
  };
}

describe("Company Media Library (PG-010-MED) — Full End-to-End Workflow", () => {
  const sentEmails: EmailPayload[] = [];

  beforeEach(() => {
    sentEmails.length = 0;
    __resetMediaLibraryMemoryForTests();
    inMemoryContacts.clear();
    inMemoryAgreements.clear();
    inMemoryTemplates.clear();
    __setMockEmailTransportForTests(async (payload) => {
      sentEmails.push(payload);
      return {
        sent: true,
        provider: "smtp",
        providerMessageId: `mock-msg-${sentEmails.length}`,
      };
    });
  });

  afterEach(() => {
    __setMockEmailTransportForTests(null);
  });

  it("uploads a cover, files it in nested folders, uses it in enrollment template & contract template, sends to two test families (flagging missing agreements), and preserves every link after moving & renaming", async () => {
    const staffCaller = appRouter.createCaller(createStaffCtx({ companyId: "company-waypoint" }));
    const otherCompanyCaller = appRouter.createCaller(
      createStaffCtx({
        userId: 9060115,
        openId: "user_3HEhAHIdXNwvbiK5NSR6RPkTInD",
        email: "clientcare@waypointadvocates.com",
        companyId: "company-other-practice",
      })
    );

    // 1. Multi-file upload into Company Media Library
    const uploadRes = await staffCaller.mediaLibrary.uploadFiles({
      folderId: null,
      files: [
        {
          fileName: "enrollment-cover-v1.png",
          mimeType: "image/png",
          base64Data: TINY_PNG_BASE64,
          width: 1600,
          height: 900,
        },
        {
          fileName: "parent-welcome-guide.pdf",
          mimeType: "application/pdf",
          base64Data: TINY_PDF_BASE64,
        },
      ],
    });
    expect(uploadRes.assets).toHaveLength(2);
    const coverAsset = uploadRes.assets.find((a) => a.assetKind === "image")!;
    const pdfAsset = uploadRes.assets.find((a) => a.assetKind !== "image")!;
    expect(coverAsset.url).toBe(`/api/media/asset/${coverAsset.publicId}`);
    expect(coverAsset.storageKey.startsWith("media-library/company-waypoint/")).toBe(true);

    // 2. Create nested folder + subfolder and file the cover inside subfolder
    const enrollmentFolder = await staffCaller.mediaLibrary.createFolder({
      name: "Enrollment",
      parentFolderId: null,
    });
    const coversSubfolder = await staffCaller.mediaLibrary.createFolder({
      name: "2026 Covers",
      parentFolderId: enrollmentFolder.id,
    });
    expect(coversSubfolder.parentFolderId).toBe(enrollmentFolder.id);

    const movedIntoCovers = await staffCaller.mediaLibrary.moveAsset({
      publicId: coverAsset.publicId,
      targetFolderId: coversSubfolder.id,
    });
    expect(movedIntoCovers.folderId).toBe(coversSubfolder.id);

    // Direct upload into the current subfolder (as when uploading inside the picker)
    const altUpload = await staffCaller.mediaLibrary.uploadFiles({
      folderId: coversSubfolder.id,
      files: [
        {
          fileName: "custom-family-cover.png",
          mimeType: "image/png",
          base64Data: ALT_PNG_BASE64,
          width: 1200,
          height: 675,
        },
      ],
    });
    const altCoverAsset = altUpload.assets[0];
    expect(altCoverAsset.folderId).toBe(coversSubfolder.id);

    // Filename search across folders
    const searchHits = await staffCaller.mediaLibrary.listAssets({
      includeAllFolders: true,
      search: "enrollment-cover",
    });
    expect(searchHits.assets.map((a) => a.publicId)).toEqual([coverAsset.publicId]);

    // 3. Verify Company Isolation & Student Document Vault Exclusion
    const otherCompanyFolders = await otherCompanyCaller.mediaLibrary.listFolders();
    const otherCompanyAssetsRes = await otherCompanyCaller.mediaLibrary.listAssets({
      includeAllFolders: true,
    });
    expect(otherCompanyFolders).toHaveLength(0);
    expect(otherCompanyAssetsRes.assets).toHaveLength(0);
    await expect(
      otherCompanyCaller.mediaLibrary.renameAsset({
        publicId: coverAsset.publicId,
        name: "hijacked.png",
      })
    ).rejects.toThrow();

    // Seed a confidential Student Vault binary key to verify Media Library never lists or serves it
    setMediaAssetBinaryMemoryForTests(
      "client-files/950001/private-iep.pdf",
      Buffer.from("CONFIDENTIAL STUDENT IEP"),
      "application/pdf"
    );
    const allWaypointAssetsRes = await staffCaller.mediaLibrary.listAssets({
      includeAllFolders: true,
    });
    expect(allWaypointAssetsRes.assets.some((a) => a.storageKey.startsWith("client-files/"))).toBe(false);
    const blockedVaultRes = await handleWorkerMediaRequest(
      new Request("https://portal.waypointadvocates.test/api/media/asset/client-files/950001/private-iep.pdf")
    );
    expect(blockedVaultRes?.status).toBe(404);

    // 4. Set uploaded cover as default thumbnail on an Enrollment Contract Template
    const savedTpl = await staffCaller.agreements.saveTemplate({
      name: "Enrollment Advocacy Service Agreement",
      description: "Primary enrollment agreement with branded cover",
      agreementType: "service_agreement",
      content:
        "<h2>SERVICE AGREEMENT</h2><p>Prepared for {{client_name}} regarding {{student_name}}.</p>",
      requiredAcknowledgments: JSON.stringify([
        { id: "ack-1", text: "I confirm legal authority to sign.", required: true },
      ]),
      coverAssetPublicId: coverAsset.publicId,
      showCoverInParentPortal: true,
      coverCropPreset: "cover_16_9",
    });
    expect(savedTpl.cover?.asset?.publicId).toBe(coverAsset.publicId);
    expect(savedTpl.cover?.showInParentPortal).toBe(true);

    // 5. Create synthetic Test Family A, Test Family B, and Test Family C (no agreement)
    const familyAId = 8801;
    const familyBId = 8802;
    const familyCId = 8803;
    inMemoryContacts.set(familyAId, {
      id: familyAId,
      firstName: "Maya",
      lastName: "Lin",
      email: "maya.lin@example.com",
      jobTitle: "Parent",
    });
    inMemoryContacts.set(familyBId, {
      id: familyBId,
      firstName: "David",
      lastName: "Okafor",
      email: "david.okafor@example.com",
      jobTitle: "Parent",
    });
    inMemoryContacts.set(familyCId, {
      id: familyCId,
      firstName: "Hannah",
      lastName: "MissingAgreement",
      email: "hannah.missing@example.com",
      jobTitle: "Parent",
    });

    // Generate individual agreements for Family A and Family B (NOT Family C!)
    const agrA = await staffCaller.agreements.createFromTemplate({
      templateId: savedTpl.id,
      clientId: familyAId,
      title: "Enrollment Service Agreement — Lin Family",
      sendImmediately: true,
    });
    const agrB = await staffCaller.agreements.createFromTemplate({
      templateId: savedTpl.id,
      clientId: familyBId,
      title: "Enrollment Service Agreement — Okafor Family",
      sendImmediately: true,
    });
    expect(agrA.id).not.toBe(agrB.id);
    expect(agrA.cover?.asset?.publicId).toBe(coverAsset.publicId);
    expect(agrB.cover?.asset?.publicId).toBe(coverAsset.publicId);

    // Test individual agreement cover override + Parent Portal hide toggle on Family B
    await staffCaller.mediaLibrary.setAgreementCover({
      agreementId: agrB.id,
      templateId: savedTpl.id,
      overrideMode: "override",
      assetPublicId: altCoverAsset.publicId,
      portalVisibilityOverride: "hide",
      cropPreset: "cover_3_2",
    });
    const familyACaller = appRouter.createCaller(
      createFamilyPortalCtx(familyAId, "maya.lin@example.com", "Maya Lin")
    );
    const familyBCaller = appRouter.createCaller(
      createFamilyPortalCtx(familyBId, "david.okafor@example.com", "David Okafor")
    );
    const familyAViewBefore = await familyACaller.agreements.clientGet({ id: agrA.id });
    const familyBViewHidden = await familyBCaller.agreements.clientGet({ id: agrB.id });
    expect(familyAViewBefore.cover?.showInParentPortal).toBe(true);
    expect(familyAViewBefore.cover?.asset?.publicId).toBe(coverAsset.publicId);
    expect(familyBViewHidden.cover?.showInParentPortal).toBe(false);
    expect(familyBViewHidden.cover?.asset).toBeNull();

    // Reset Family B back to inherit the shared template cover for the two-family send test
    await staffCaller.mediaLibrary.setAgreementCover({
      agreementId: agrB.id,
      templateId: savedTpl.id,
      overrideMode: "inherit",
      assetPublicId: null,
      portalVisibilityOverride: "inherit",
    });

    // 6. Create an Enrollment Email Template using the uploaded cover image & PDF attachment
    const enrollmentEmailTpl = await staffCaller.emailTemplates.create({
      name: "Enrollment Welcome & Service Agreement",
      subject: "Welcome {{first_name}} — Your Waypoint Service Agreement",
      category: "Onboarding",
      body: `<p>Hello {{parent_name}},</p><p><img src="${coverAsset.url}" alt="Enrollment Cover" /></p><p>Please review your service agreement and handbook attached below.</p><p>{{agreement_link}}</p>`,
      attachmentPublicIds: [pdfAsset.publicId],
    });
    expect(enrollmentEmailTpl.attachments.map((a) => a.publicId)).toEqual([pdfAsset.publicId]);

    // 7. Verify missing-agreement pre-send flag blocks sending when Family C has no agreement
    const precheckWithMissing = await staffCaller.agreements.precheckAgreementEmail({
      recipients: [
        { familyContactId: familyAId },
        { familyContactId: familyCId },
      ],
      origin: "https://portal.waypointadvocates.test",
    });
    expect(precheckWithMissing.allReady).toBe(false);
    expect(precheckWithMissing.items.find((i) => i.familyContactId === familyAId)?.canSend).toBe(true);
    expect(precheckWithMissing.items.find((i) => i.familyContactId === familyCId)?.canSend).toBe(false);
    expect(precheckWithMissing.items.find((i) => i.familyContactId === familyCId)?.warning).toMatch(
      /no active service agreement/i
    );

    const blockedSend = await staffCaller.agreements.sendAgreementEmail({
      recipients: [
        { familyContactId: familyAId },
        { familyContactId: familyCId },
      ],
      emailTemplateId: enrollmentEmailTpl.id,
      origin: "https://portal.waypointadvocates.test",
    });
    expect(blockedSend.success).toBe(false);
    expect(blockedSend.flaggedMissing).toHaveLength(1);
    expect(blockedSend.flaggedMissing[0].familyContactId).toBe(familyCId);
    expect(sentEmails).toHaveLength(0);

    // 8. Send personalized agreement emails to Test Family A and Test Family B
    const sendResult = await staffCaller.agreements.sendAgreementEmail({
      recipients: [
        { familyContactId: familyAId },
        { familyContactId: familyBId },
      ],
      emailTemplateId: enrollmentEmailTpl.id,
      origin: "https://portal.waypointadvocates.test",
    });
    expect(sendResult.success).toBe(true);
    expect(sendResult.flaggedMissing).toHaveLength(0);
    expect(sendResult.sent).toHaveLength(2);
    expect(sentEmails).toHaveLength(2);

    const emailToA = sentEmails.find((e) => e.to === "maya.lin@example.com")!;
    const emailToB = sentEmails.find((e) => e.to === "david.okafor@example.com")!;
    expect(emailToA).toBeTruthy();
    expect(emailToB).toBeTruthy();
    expect(emailToA.attachments?.[0]?.filename).toBe("parent-welcome-guide.pdf");
    expect(emailToB.attachments?.[0]?.filename).toBe("parent-welcome-guide.pdf");

    const linksA = extractCoverAndTextLinks(emailToA.html);
    const linksB = extractCoverAndTextLinks(emailToB.html);

    // Both cover image link and visible "Open your service agreement" text link resolve to each family's OWN agreement
    expect(extractAgreementIdFromHref(linksA.coverHref)).toBe(agrA.id);
    expect(extractAgreementIdFromHref(linksA.textHref)).toBe(agrA.id);
    expect(extractAgreementIdFromHref(linksB.coverHref)).toBe(agrB.id);
    expect(extractAgreementIdFromHref(linksB.textHref)).toBe(agrB.id);
    expect(linksA.coverImgSrc).toBe(
      `https://portal.waypointadvocates.test/api/media/asset/${coverAsset.publicId}`
    );
    expect(linksB.coverImgSrc).toBe(linksA.coverImgSrc);

    // Confirm each family opens its OWN agreement through the existing portal access flow & cannot open the other's
    const openedAFromCover = await familyACaller.agreements.clientGet({
      id: extractAgreementIdFromHref(linksA.coverHref),
    });
    const openedAFromText = await familyACaller.agreements.clientGet({
      id: extractAgreementIdFromHref(linksA.textHref),
    });
    expect(openedAFromCover.agreement.id).toBe(agrA.id);
    expect(openedAFromText.agreement.id).toBe(agrA.id);

    const openedBFromCover = await familyBCaller.agreements.clientGet({
      id: extractAgreementIdFromHref(linksB.coverHref),
    });
    const openedBFromText = await familyBCaller.agreements.clientGet({
      id: extractAgreementIdFromHref(linksB.textHref),
    });
    expect(openedBFromCover.agreement.id).toBe(agrB.id);
    expect(openedBFromText.agreement.id).toBe(agrB.id);

    // Cross-family access strictly denied
    await expect(
      familyACaller.agreements.clientGet({ id: agrB.id })
    ).rejects.toThrow(/not authorized/i);
    await expect(
      familyBCaller.agreements.clientGet({ id: agrA.id })
    ).rejects.toThrow(/not authorized/i);

    // 9. MOVE AND RENAME the asset, then verify EVERY existing email image, text link, template, and portal view still works!
    const archivedSubfolder = await staffCaller.mediaLibrary.createFolder({
      name: "Archived Covers",
      parentFolderId: coversSubfolder.id,
    });
    await staffCaller.mediaLibrary.moveAsset({
      publicId: coverAsset.publicId,
      targetFolderId: archivedSubfolder.id,
    });
    const renamedCover = await staffCaller.mediaLibrary.renameAsset({
      publicId: coverAsset.publicId,
      name: "Spring-2026-Enrollment-Hero-Final.png",
    });
    expect(renamedCover.folderId).toBe(archivedSubfolder.id);
    expect(renamedCover.name).toBe("Spring-2026-Enrollment-Hero-Final.png");
    expect(renamedCover.url).toBe(coverAsset.url); // Immutable stable URL preserved!

    await staffCaller.mediaLibrary.renameAsset({
      publicId: pdfAsset.publicId,
      name: "2026-Family-Onboarding-Packet.pdf",
    });

    // HTTP delivery of the ORIGINAL URL embedded in the already-sent emails still serves HTTP 200 + exact bytes + new filename
    const httpAssetRes = await handleWorkerMediaRequest(new Request(linksA.coverImgSrc));
    expect(httpAssetRes?.status).toBe(200);
    expect(httpAssetRes?.headers.get("Content-Type")).toBe("image/png");
    expect(httpAssetRes?.headers.get("Content-Disposition")).toContain(
      "Spring-2026-Enrollment-Hero-Final.png"
    );
    const returnedBytes = Buffer.from(await httpAssetRes!.arrayBuffer());
    expect(returnedBytes.equals(Buffer.from(TINY_PNG_BASE64, "base64"))).toBe(true);

    // Both families STILL open their own agreements from both the original cover & text links,
    // and both Parent Portal views + contract template + email template still reflect the moved/renamed asset!
    const postMoveA = await familyACaller.agreements.clientGet({
      id: extractAgreementIdFromHref(linksA.coverHref),
    });
    const postMoveB = await familyBCaller.agreements.clientGet({
      id: extractAgreementIdFromHref(linksB.textHref),
    });
    expect(postMoveA.agreement.id).toBe(agrA.id);
    expect(postMoveA.cover?.asset?.publicId).toBe(coverAsset.publicId);
    expect(postMoveA.cover?.asset?.name).toBe("Spring-2026-Enrollment-Hero-Final.png");
    expect(postMoveA.cover?.asset?.url).toBe(coverAsset.url);

    expect(postMoveB.agreement.id).toBe(agrB.id);
    expect(postMoveB.cover?.asset?.publicId).toBe(coverAsset.publicId);
    expect(postMoveB.cover?.asset?.name).toBe("Spring-2026-Enrollment-Hero-Final.png");

    const updatedTpl = await staffCaller.agreements.getTemplate({ id: savedTpl.id });
    expect(updatedTpl.cover?.asset?.publicId).toBe(coverAsset.publicId);
    expect(updatedTpl.cover?.asset?.name).toBe("Spring-2026-Enrollment-Hero-Final.png");

    const listedEmailTemplates = await staffCaller.emailTemplates.list();
    const refreshedEmailTpl = listedEmailTemplates.find((t) => t.id === enrollmentEmailTpl.id);
    expect(refreshedEmailTpl?.attachments?.[0]?.name).toBe(
      "2026-Family-Onboarding-Packet.pdf"
    );
  });

  it("blocks parent access to Company Media Library and flags missing agreements in messages.composeAndSendEmail before sending", async () => {
    const staffCaller = appRouter.createCaller(createStaffCtx({ companyId: "company-waypoint" }));
    const parentCaller = appRouter.createCaller(
      createFamilyPortalCtx(8899, "parent.only@example.com", "Parent Only")
    );

    await expect(parentCaller.mediaLibrary.listAssets({ includeAllFolders: true })).rejects.toThrow();

    inMemoryContacts.set(8899, {
      id: 8899,
      firstName: "Parent",
      lastName: "NoAgreement",
      email: "parent.only@example.com",
      jobTitle: "Parent",
    });

    await expect(
      staffCaller.messages.composeAndSendEmail({
        toEmails: ["parent.only@example.com"],
        subject: "Your Service Agreement",
        bodyHtml: "<p>Please sign your agreement {{agreement_link}}</p>",
        parentContactId: 8899,
        isAgreementEmail: true,
      })
    ).rejects.toThrow(/MISSING_AGREEMENT/i);
    expect(sentEmails).toHaveLength(0);
  });

  it("matches masking-frame crop geometry to real email banner and agreement cover renderers", () => {
    const bannerLayout = computeMaskingFrameLayout({
      stageWidth: 1200,
      stageHeight: 360,
      naturalWidth: 1600,
      naturalHeight: 900,
      preset: "email_banner",
    });
    const coverLayout = computeMaskingFrameLayout({
      stageWidth: 1200,
      stageHeight: 360,
      naturalWidth: 1600,
      naturalHeight: 900,
      preset: "cover_16_9",
    });

    // Email banner (16:6) is wider than Agreement cover (16:9) at the same stage height
    expect(bannerLayout.frameWidth / bannerLayout.frameHeight).toBeCloseTo(16 / 6, 2);
    expect(coverLayout.frameWidth / coverLayout.frameHeight).toBeCloseTo(16 / 9, 2);
    expect(bannerLayout.frameWidth).toBeGreaterThan(coverLayout.frameWidth);

    // 16:9 photo fits 16:9 cover with 100% visible, and center-crops vertically for 16:6 email banner
    expect(coverLayout.visibleWidthFraction).toBeCloseTo(1, 2);
    expect(coverLayout.visibleHeightFraction).toBeCloseTo(1, 2);
    expect(bannerLayout.visibleWidthFraction).toBeCloseTo(1, 2);
    expect(bannerLayout.visibleHeightFraction).toBeCloseTo(6 / 9, 2);

    // Real email inline CSS matches exact shared crop & center-positioning rules
    expect(buildDestinationImageInlineStyle("email_banner")).toContain(
      `aspect-ratio:${DESTINATION_CROP_RULES.email_banner.cssAspectRatio};object-fit:cover;object-position:center center;`
    );
    expect(buildDestinationImageInlineStyle("cover_16_9")).toContain(
      `aspect-ratio:${DESTINATION_CROP_RULES.cover_16_9.cssAspectRatio};object-fit:cover;object-position:center center;`
    );
  });
});
