import { beforeEach, describe, expect, it } from "vitest";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";
import { resetCompanyHeadquartersStoreForTests } from "./db/companyHeadquarters";
import { resetAiPrivacyPolicyStoreForTests } from "./db/aiPrivacyPolicy";
import {
  decryptCompanySecret,
  decryptCompanySecretOrLegacy,
  encryptCompanySecret,
  isEncryptedSecret,
  maskCompanySecret,
  redactSecretsFromObject,
} from "./_core/credentialVault";
import { searchSettingsCatalog } from "../shared/settingsSearchIndex";

function makeCtx(overrides: Record<string, unknown> = {}): TrpcContext {
  const role = (overrides.role as string) ?? "admin";
  const isClient = role === "client";
  const isAdmin = role === "admin";
  const user: NonNullable<TrpcContext["user"]> = {
    id: (overrides.id as number) ?? 1,
    openId: (overrides.openId as string) ?? "owner-byron",
    email: (overrides.email as string) ?? "byron@waypointadvocates.com",
    name: (overrides.name as string) ?? "Byron Honea",
    loginMethod: "test",
    role: role as any,
    isStaff: overrides.isStaff !== undefined ? Boolean(overrides.isStaff) : !isClient,
    hasAdminAccess:
      overrides.hasAdminAccess !== undefined ? Boolean(overrides.hasAdminAccess) : isAdmin,
    staffRole:
      (overrides.staffRole as string) ??
      (isClient ? "none" : isAdmin ? "management" : "advocate"),
    companyId: (overrides.companyId as string) ?? "waypoint-advocates",
    organizationId: overrides.organizationId,
    platformRole: overrides.platformRole,
    isProtectedOwner: overrides.isProtectedOwner ?? false,
    phone: null,
    logoUrl: null,
    quoWebhookSecret: null,
    portalDomain: null,
    gmailUser: null,
    gmailAppPassword: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    lastSignedIn: new Date(),
    ...overrides,
  } as any;

  return {
    user,
    req: { protocol: "https", headers: {} } as any,
    res: {} as any,
  };
}

describe("Company Headquarters — Phase 0 Foundation, Multi-Tenancy & Security", () => {
  beforeEach(() => {
    resetCompanyHeadquartersStoreForTests();
    resetAiPrivacyPolicyStoreForTests();
  });

  const platformOwner = makeCtx({
    id: 1,
    openId: "owner-byron",
    name: "Byron Honea",
    role: "admin",
    companyId: "waypoint-advocates",
    isProtectedOwner: true,
    platformRole: "platform_owner",
  } as any);

  const defaultTenantNonOwnerAdmin = makeCtx({
    id: 50,
    openId: "waypoint-ops-admin",
    email: "ops@waypointadvocates.com",
    name: "Operations Admin",
    role: "admin",
    companyId: "waypoint-advocates",
    isProtectedOwner: false,
  });

  const meridianAdmin = makeCtx({
    id: 101,
    openId: "meridian-admin",
    email: "director@meridianadvocacy.org",
    name: "Elena Vance",
    role: "admin",
    companyId: "meridian-advocacy",
  });

  const meridianStaff = makeCtx({
    id: 102,
    openId: "meridian-staff",
    email: "advocate@meridianadvocacy.org",
    name: "Marcus Reid",
    role: "user",
    staffRole: "advocate",
    isStaff: true,
    hasAdminAccess: false,
    companyId: "meridian-advocacy",
  });

  const meridianClient = makeCtx({
    id: 103,
    openId: "meridian-parent",
    email: "parent@example.com",
    name: "Jordan Parent",
    role: "client",
    companyId: "meridian-advocacy",
  } as any);

  const summitAdmin = makeCtx({
    id: 201,
    openId: "summit-admin",
    email: "hello@summitiep.com",
    name: "Devon Brooks",
    role: "admin",
    companyId: "summit-iep",
  } as any);

  it("initializes purchasing companies with neutral empty identity (zero Waypoint Advocates fallbacks)", async () => {
    const meridianCaller = appRouter.createCaller(meridianAdmin);
    const bootstrap = await meridianCaller.companyHq.getBootstrap();

    expect(bootstrap.companyId).toBe("meridian-advocacy");
    expect(bootstrap.isDefaultTenant).toBe(false);
    expect(bootstrap.canEditCompanySettings).toBe(true);
    expect(bootstrap.canAccessPlatformAdmin).toBe(false);

    // Verify ZERO Waypoint defaults leaked into purchasing tenant
    expect(bootstrap.profile.companyName).toBe("");
    expect(bootstrap.profile.mainPhone).toBe("");
    expect(bootstrap.profile.clientCareEmail).toBe("");
    expect(bootstrap.profile.billingEmail).toBe("");
    expect(bootstrap.profile.billingReplyToEmail).toBe("");
    expect(bootstrap.profile.mailingStreet).toBe("");
    expect(bootstrap.profile.website).toBe("");
    expect(bootstrap.profile.logoUrl).toBeNull();
    expect(bootstrap.profile.linked501c3.enabled).toBe(false);
    expect(JSON.stringify(bootstrap.profile)).not.toMatch(/waypoint|724944|919-8664|byron/i);
  });

  it("enforces strict multi-tenant isolation across Meridian, Summit, and Waypoint", async () => {
    const meridianCaller = appRouter.createCaller(meridianAdmin);
    const summitCaller = appRouter.createCaller(summitAdmin);
    const waypointCaller = appRouter.createCaller(platformOwner);

    const updatedMeridian = await meridianCaller.companyHq.updateCompanyProfile({
      expectedVersion: 1,
      patch: {
        companyName: "Meridian Advocacy Group",
        mainPhone: "(312) 555-0188",
        clientCareEmail: "care@meridianadvocacy.org",
        billingEmail: "accounting@meridianadvocacy.org",
        billingReplyToEmail: "billing-reply@meridianadvocacy.org",
        mailingStreet: "400 W Madison St",
        mailingCity: "Chicago",
        mailingState: "IL",
        mailingZip: "60606",
      },
    });

    expect(updatedMeridian.profile.version).toBe(2);
    // Decoupled emails stay completely distinct
    expect(updatedMeridian.profile.clientCareEmail).toBe("care@meridianadvocacy.org");
    expect(updatedMeridian.profile.billingEmail).toBe("accounting@meridianadvocacy.org");
    expect(updatedMeridian.profile.billingReplyToEmail).toBe("billing-reply@meridianadvocacy.org");

    // Summit IEP remains completely untouched and isolated
    const summitProfile = await summitCaller.companyHq.getCompanyProfile();
    expect(summitProfile.companyId).toBe("summit-iep");
    expect(summitProfile.companyName).toBe("");
    expect(summitProfile.mainPhone).toBe("");

    // Waypoint Advocates remains untouched
    const waypointProfile = await waypointCaller.companyHq.getCompanyProfile();
    expect(waypointProfile.companyName).toBe("Waypoint Advocates");
    expect(waypointProfile.mainPhone).toBe("(404) 919-8664");

    // Summit cannot see or roll back Meridian's revision
    const meridianRevs = await meridianCaller.companyHq.listSettingsRevisions({});
    expect(meridianRevs.length).toBe(1);
    const summitRevs = await summitCaller.companyHq.listSettingsRevisions({});
    expect(summitRevs.length).toBe(0);

    await expect(
      summitCaller.companyHq.rollbackSettingsRevision({ revisionId: meridianRevs[0].id })
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("enforces strict RBAC: Platform Owner vs non-owner Admin vs Staff vs Client", async () => {
    const ownerCaller = appRouter.createCaller(platformOwner);
    const nonOwnerDefaultAdminCaller = appRouter.createCaller(defaultTenantNonOwnerAdmin);
    const staffCaller = appRouter.createCaller(meridianStaff);
    const clientCaller = appRouter.createCaller(meridianClient);

    // Only Platform Owner gets Platform Admin
    const ownerBoot = await ownerCaller.companyHq.getBootstrap();
    expect(ownerBoot.actorRole).toBe("platform_owner");
    expect(ownerBoot.canAccessPlatformAdmin).toBe(true);
    const platOverview = await ownerCaller.companyHq.getPlatformAdminOverview();
    expect(platOverview.companies.length).toBeGreaterThanOrEqual(1);

    // Non-owner admin on default tenant is company_admin, NOT platform_owner
    const opsBoot = await nonOwnerDefaultAdminCaller.companyHq.getBootstrap();
    expect(opsBoot.actorRole).toBe("company_admin");
    expect(opsBoot.canAccessPlatformAdmin).toBe(false);
    await expect(nonOwnerDefaultAdminCaller.companyHq.getPlatformAdminOverview()).rejects.toMatchObject({
      code: "FORBIDDEN",
    });

    // Staff can read profile and update own My Settings, but CANNOT mutate company settings
    const staffProfile = await staffCaller.companyHq.getCompanyProfile();
    expect(staffProfile.companyId).toBe("meridian-advocacy");
    const staffUserSettings = await staffCaller.companyHq.updateUserSettings({
      jobTitle: "Senior Advocate",
      workshopDefaultView: "grid",
    });
    expect(staffUserSettings.jobTitle).toBe("Senior Advocate");
    expect(staffUserSettings.workshopDefaultView).toBe("grid");

    await expect(
      staffCaller.companyHq.updateCompanyProfile({ patch: { mainPhone: "(555) 000-0000" } })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    // Hardened Phase 0 routes reject staff & client mutations
    await expect(
      staffCaller.system.updateBusinessProfile({ phone: "(555) 999-9999" })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      staffCaller.system.setBusinessPhone({ phone: "(555) 999-9999" })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      staffCaller.waypointPlaces.savePublicSubpageToggles({ toggles: { home: true } })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    // Client is blocked from company settings entirely
    await expect(clientCaller.companyHq.getCompanyProfile()).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(clientCaller.companyHq.getSetupChecklist()).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(clientCaller.myco.getStatus()).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("enforces optimistic concurrency locking, truthful impact inspection, and revision rollback", async () => {
    const meridianCaller = appRouter.createCaller(meridianAdmin);

    const preview = await meridianCaller.companyHq.reviewCompanyProfileChanges({
      patch: {
        companyName: "Meridian IEP Advocacy",
        billingReplyToEmail: "billing@meridianadvocacy.org",
      },
    });
    expect(preview.impact.diffs.length).toBe(2);
    expect(preview.impact.totalAffectedDestinations).toBeGreaterThan(0);
    // Must truthfully distinguish verified connected vs disconnected pending Phase 3
    expect(preview.impact.verifiedConnectedCount).toBeGreaterThan(0);
    expect(preview.impact.disconnectedPendingPhase3Count).toBeGreaterThan(0);
    expect(preview.impact.prospectiveNotice).toMatch(/Previously issued receipts/i);

    const saved = await meridianCaller.companyHq.updateCompanyProfile({
      expectedVersion: 1,
      patch: {
        companyName: "Meridian IEP Advocacy",
        billingReplyToEmail: "billing@meridianadvocacy.org",
      },
    });
    expect(saved.profile.version).toBe(2);
    expect(saved.revision).not.toBeNull();

    // Stale expectedVersion triggers CONFLICT
    await expect(
      meridianCaller.companyHq.updateCompanyProfile({
        expectedVersion: 1,
        patch: { mainPhone: "(312) 555-0199" },
      })
    ).rejects.toMatchObject({ code: "CONFLICT" });

    // Rollback restores original values cleanly
    const rolledBack = await meridianCaller.companyHq.rollbackSettingsRevision({
      revisionId: saved.revision!.id,
      expectedVersion: 2,
    });
    expect(rolledBack.profile.version).toBe(3);
    expect(rolledBack.profile.companyName).toBe("");
    expect(rolledBack.profile.billingReplyToEmail).toBe("");
    expect(rolledBack.revision.rolledBackFromRevisionId).toBe(saved.revision!.id);
  });

  it("previews and safely syncs Linked 501(c)(3) address & logo without touching EIN or legal identity", async () => {
    const meridianCaller = appRouter.createCaller(meridianAdmin);

    await meridianCaller.companyHq.updateCompanyProfile({
      expectedVersion: 1,
      patch: {
        companyName: "Meridian Advocacy LLC",
        mailingStreet: "500 Lake Shore Dr",
        mailingCity: "Chicago",
        mailingState: "IL",
        mailingZip: "60611",
        logoUrl: "https://cdn.example.com/meridian-logo.png",
        linked501c3: {
          enabled: true,
          entityName: "Meridian Family Scholarship Fund",
          ein: "84-1234567",
          taxReceiptBoilerplate: "Meridian Family Scholarship Fund is a 501(c)(3) public charity.",
          mailingAddress: "Old Suite 100, Chicago, IL 60601",
          logoUrl: null,
        },
      },
    });

    const preview = await meridianCaller.companyHq.getLinked501c3SyncPreview();
    expect(preview.addressChange.willChange).toBe(true);
    expect(preview.addressChange.proposedFromCompanyAddress).toBe("500 Lake Shore Dr, Chicago, IL 60611");
    expect(preview.logoChange.willChange).toBe(true);
    expect(preview.preservedIndependentFields.some((f) => f.currentValue === "84-1234567")).toBe(true);

    const synced = await meridianCaller.companyHq.applyLinked501c3Sync({
      syncAddress: true,
      syncLogo: true,
      expectedVersion: 2,
    });
    expect(synced.profile.linked501c3.mailingAddress).toBe("500 Lake Shore Dr, Chicago, IL 60611");
    expect(synced.profile.linked501c3.logoUrl).toBe("https://cdn.example.com/meridian-logo.png");
    // Independent legal fields untouched!
    expect(synced.profile.linked501c3.entityName).toBe("Meridian Family Scholarship Fund");
    expect(synced.profile.linked501c3.ein).toBe("84-1234567");
    expect(synced.profile.linked501c3.taxReceiptBoilerplate).toContain("501(c)(3) public charity");
  });

  it("reports truthful DB-verified Setup Checklist progress with zero artificial green states", async () => {
    const meridianCaller = appRouter.createCaller(meridianAdmin);

    const initialChecklist = await meridianCaller.companyHq.getSetupChecklist();
    const contactItem = initialChecklist.items.find((i) => i.id === "business-contact");
    const logoItem = initialChecklist.items.find((i) => i.id === "company-logo");
    const emailItem = initialChecklist.items.find((i) => i.id === "email-integration");
    expect(contactItem?.status).toBe("incomplete");
    expect(logoItem?.status).toBe("not_configured");
    expect(emailItem?.status).toBe("not_configured");

    await meridianCaller.companyHq.updateCompanyProfile({
      patch: {
        companyName: "Meridian Advocacy",
        mainPhone: "(312) 555-0100",
        clientCareEmail: "care@meridian.org",
        billingReplyToEmail: "billing@meridian.org",
        mailingStreet: "100 Main St",
        mailingCity: "Chicago",
        mailingState: "IL",
        mailingZip: "60601",
      },
    });

    const updatedChecklist = await meridianCaller.companyHq.getSetupChecklist();
    expect(updatedChecklist.items.find((i) => i.id === "business-contact")?.status).toBe("complete");
    expect(updatedChecklist.items.find((i) => i.id === "mailing-address")?.status).toBe("complete");
    // Logo & email MUST remain truthfully not_configured
    expect(updatedChecklist.items.find((i) => i.id === "company-logo")?.status).toBe("not_configured");
    expect(updatedChecklist.items.find((i) => i.id === "email-integration")?.status).toBe(
      "not_configured"
    );
  });

  it("encrypts company credentials with per-tenant keys and redacts secrets from revision snapshots", () => {
    const secret = "sk-live-secret-token-987654";
    const { encrypted: enc, masked } = encryptCompanySecret("meridian-advocacy", secret);
    expect(isEncryptedSecret(enc)).toBe(true);
    expect(enc).not.toContain(secret);
    expect(masked).toMatch(/•+7654$/);
    expect(decryptCompanySecret("meridian-advocacy", enc)).toBe(secret);

    // Cross-tenant decryption MUST return null (cannot decrypt with another company's key)
    expect(decryptCompanySecret("summit-iep", enc)).toBeNull();

    // Legacy plaintext fallback works seamlessly during migration
    expect(decryptCompanySecretOrLegacy("waypoint-advocates", "legacy-plain-secret")).toBe(
      "legacy-plain-secret"
    );
    expect(maskCompanySecret(secret)).toMatch(/•+7654$/);

    const redacted = redactSecretsFromObject({
      companyName: "Meridian",
      gmailAppPassword: "plain-password-123",
      nested: { webhookSecret: "whsec_xyz999", safeLabel: "ok" },
    });
    expect(redacted.companyName).toBe("Meridian");
    expect(redacted.gmailAppPassword).toBe("[REDACTED_CREDENTIAL]");
    expect((redacted.nested as any).webhookSecret).toBe("[REDACTED_CREDENTIAL]");
    expect((redacted.nested as any).safeLabel).toBe("ok");
  });

  it("runs deterministic zero-AI-credit settings search with strict RBAC filtering", () => {
    const billingHits = searchSettingsCatalog("update billing email", "company_admin");
    expect(billingHits[0]?.entry.id).toBe("bp-billing-email");

    const logoHits = searchSettingsCatalog("change my logo", "company_admin");
    expect(logoHits[0]?.entry.id).toBe("bp-logo");

    const nonprofitHits = searchSettingsCatalog("501c3 ein", "company_admin");
    expect(nonprofitHits[0]?.entry.id).toBe("bp-linked-501c3");

    // Platform Admin entries visible ONLY to platform_owner
    const tokenHitsOwner = searchSettingsCatalog("design tokens", "platform_owner");
    expect(tokenHitsOwner.some((m) => m.entry.tier === "platform_admin")).toBe(true);

    const tokenHitsAdmin = searchSettingsCatalog("design tokens", "company_admin");
    expect(tokenHitsAdmin.some((m) => m.entry.tier === "platform_admin")).toBe(false);
  });
});
