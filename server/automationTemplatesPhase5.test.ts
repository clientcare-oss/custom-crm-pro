/**
 * server/automationTemplatesPhase5.test.ts
 *
 * Phase 5 — Automation Factory: Automation Templates ("The Blueprint Archive" · PG-013-TPL)
 * Verification suite covering:
 *  1. Preservation of all 11 existing legacy prebuilt/suggested templates + starter inventory
 *  2. Live dynamic company requirements inspection (Email disconnected, Local-Only AI offline, Ready)
 *  3. Per-user + per-organization favorites & preferences isolation
 *  4. Independent inactive draft installation ("Use template") + original template immutability
 *  5. Duplicate template & overlapping trigger protection ("Your company already uses this automation.")
 *  6. Sanitized "Save as template" (strips PII, emails, phones, credentials, case IDs) + multi-tenant isolation
 *  7. Template version management (revising a template increments version without silently overwriting active workflows, explicit confirmation required)
 */

import { beforeEach, describe, expect, it } from "vitest";
import {
  __resetBlueprintArchiveForTests,
  applyTemplateUpdateToWorkflow,
  checkBlueprintDuplicateInstallations,
  compareTemplateVersionToWorkflow,
  evaluateBlueprintRequirements,
  getBlueprintArchiveSnapshot,
  getRawBlueprintByIdForCompany,
  installBlueprintAsDraft,
  manageCompanyBlueprintCategory,
  saveAutomationAsCompanyTemplate,
  setCompanyAiRecommendationsEnabled,
  toggleBlueprintFavorite,
  updateBlueprintUserPreferences,
} from "./db/automationBlueprintArchive";
import { PLATFORM_BLUEPRINT_CATALOG } from "./db/automationBlueprintCatalog";
import { deleteAutomation, getAutomationById, saveAutomation } from "./db/automations";
import type { FactoryConnectionSnapshot } from "./db/automationFactoryHealth";

const LEGACY_TEMPLATE_IDS = [
  "tpl-discovery-intake",
  "tpl-contract-onboarding",
  "tpl-pre-iep-countdown",
  "tpl-post-iep-pwn-audit",
  "tpl-proposal-followup",
  "tpl-first-payment-receipt",
  "tpl-annual-iep-60day",
  "tpl-google-review-milestone",
  "tpl-ferpa-followup",
  "tpl-discovery-prep",
  "tpl-30day-implementation",
];

describe("Phase 5 — Automation Templates (The Blueprint Archive · PG-013-TPL)", () => {
  beforeEach(() => {
    __resetBlueprintArchiveForTests();
  });

  it("1. Preserves all 11 legacy templates, exposes 24 verified starter blueprints, and supports search/category/collection filters", async () => {
    expect(PLATFORM_BLUEPRINT_CATALOG.length).toBeGreaterThanOrEqual(24);
    for (const legacyId of LEGACY_TEMPLATE_IDS) {
      const found = getRawBlueprintByIdForCompany("waypoint-advocates", legacyId);
      expect(found, `Expected preserved legacy template ${legacyId}`).not.toBeNull();
    }

    const snapAll = await getBlueprintArchiveSnapshot({
      companyId: "waypoint-advocates",
      userId: "user-a",
      canEdit: true,
      page: 1,
      pageSize: 6,
    });
    expect(snapAll.totalMatching).toBe(24);
    expect(snapAll.templates.length).toBe(6);
    expect(snapAll.totalPages).toBe(4);
    expect(snapAll.collectionCounts.platform).toBe(24);
    expect(snapAll.collectionCounts.getting_started).toBeGreaterThanOrEqual(5);

    const searchSnap = await getBlueprintArchiveSnapshot({
      companyId: "waypoint-advocates",
      userId: "user-a",
      canEdit: true,
      search: "Meeting link",
    });
    expect(searchSnap.templates.some((t) => t.id === "tpl-meeting-link-reminder")).toBe(true);
    expect(searchSnap.templates[0].explanation.whenDoesItStart).toContain("Meeting tomorrow");

    const catSnap = await getBlueprintArchiveSnapshot({
      companyId: "waypoint-advocates",
      userId: "user-a",
      canEdit: true,
      category: "Crofty assignments",
    });
    expect(catSnap.totalMatching).toBeGreaterThanOrEqual(1);
    expect(catSnap.templates.every((t) => t.category === "Crofty assignments")).toBe(true);

    // Company can disable AI-powered recommendations cleanly
    setCompanyAiRecommendationsEnabled("waypoint-advocates", false);
    const noAiRecs = await getBlueprintArchiveSnapshot({
      companyId: "waypoint-advocates",
      userId: "user-a",
      canEdit: true,
      collection: "crofty_recommended",
    });
    expect(noAiRecs.aiRecommendationsEnabled).toBe(false);
    expect(noAiRecs.totalMatching).toBe(0);
  });

  it("2. Evaluates company requirements dynamically (Calendar connected, Email missing, Local-Only AI worker offline) without blocking draft creation", () => {
    const meetingLink = getRawBlueprintByIdForCompany("waypoint-advocates", "tpl-meeting-link-reminder")!;
    const croftyTpl = getRawBlueprintByIdForCompany("waypoint-advocates", "tpl-crofty-records-readiness")!;

    const disconnectedConn: FactoryConnectionSnapshot = {
      emailConfigured: false,
      emailSender: null,
      emailProvider: "none",
      smsConfigured: false,
      calendarStatus: "connected",
      localAiWorkersOnline: 0,
      knownEmailTemplateIds: new Set(["tpl_prep_checklist"]),
      knownSmartFileIds: new Set(["1", "2", "3", "4", "5"]),
    };

    const evalMlr = evaluateBlueprintRequirements({
      template: meetingLink,
      conn: disconnectedConn,
      aiEnabled: true,
      aiMode: "hybrid",
    });
    expect(evalMlr.canCreateDraft).toBe(true);
    expect(evalMlr.readyForImmediateActivation).toBe(false);
    expect(evalMlr.items.find((i) => i.label === "Calendar")?.status).toBe("ready");
    expect(evalMlr.items.find((i) => i.label === "Email")?.status).toBe("missing_connection");
    expect(evalMlr.items.find((i) => i.label === "Email")?.statusText).toBe("Connect email");

    // Local-Only AI mode with 0 online workers MUST fail closed as Unavailable / Offline
    const evalCroftyOffline = evaluateBlueprintRequirements({
      template: croftyTpl,
      conn: disconnectedConn,
      aiEnabled: true,
      aiMode: "local_only",
    });
    expect(evalCroftyOffline.canCreateDraft).toBe(true);
    expect(evalCroftyOffline.readyForImmediateActivation).toBe(false);
    const workerReq = evalCroftyOffline.items.find((i) => i.label === "Local AI worker");
    expect(workerReq?.status).toBe("unavailable");
    expect(workerReq?.statusText).toBe("Offline");

    // AI paused/disabled shows Company approval required / restricted_by_policy
    const evalCroftyDisabled = evaluateBlueprintRequirements({
      template: croftyTpl,
      conn: disconnectedConn,
      aiEnabled: false,
      aiMode: "off",
    });
    expect(evalCroftyDisabled.items.find((i) => i.label === "AI processing")?.status).toBe(
      "restricted_by_policy"
    );
  });

  it("3. Isolates per-user favorites, preferences, and custom categories across employees and companies", async () => {
    toggleBlueprintFavorite({
      companyId: "org-alpha",
      userId: "emp-1",
      templateId: "tpl-meeting-link-reminder",
    });
    updateBlueprintUserPreferences({
      companyId: "org-alpha",
      userId: "emp-1",
      lastSelectedCategory: "Meeting reminders",
      preferredWorkshopView: "grid",
    });

    const emp1Snap = await getBlueprintArchiveSnapshot({
      companyId: "org-alpha",
      userId: "emp-1",
      canEdit: true,
      favoritesOnly: true,
    });
    expect(emp1Snap.totalMatching).toBe(1);
    expect(emp1Snap.templates[0].id).toBe("tpl-meeting-link-reminder");
    expect(emp1Snap.preferences.preferredWorkshopView).toBe("grid");

    // Employee 2 in same org must NOT inherit Employee 1's favorites
    const emp2Snap = await getBlueprintArchiveSnapshot({
      companyId: "org-alpha",
      userId: "emp-2",
      canEdit: true,
      favoritesOnly: true,
    });
    expect(emp2Snap.totalMatching).toBe(0);

    // Company custom category stays isolated to org-alpha
    manageCompanyBlueprintCategory({
      companyId: "org-alpha",
      action: "add",
      categoryName: "Transition & Post-Secondary",
    });
    const alphaSnap = await getBlueprintArchiveSnapshot({
      companyId: "org-alpha",
      userId: "emp-1",
      canEdit: true,
    });
    const betaSnap = await getBlueprintArchiveSnapshot({
      companyId: "org-beta",
      userId: "emp-9",
      canEdit: true,
    });
    expect(alphaSnap.categories).toContain("Transition & Post-Secondary");
    expect(betaSnap.categories).not.toContain("Transition & Post-Secondary");
  });

  it("4. Installs an independent inactive draft, preserves source template, and warns on duplicate installation", async () => {
    const createdIds: number[] = [];
    try {
      const firstInstall = await installBlueprintAsDraft({
        companyId: "org-install-test",
        userId: "emp-1",
        templateId: "tpl-meeting-link-reminder",
        actorName: "Byron Honea",
      });
      createdIds.push(firstInstall.automation.id);

      expect(firstInstall.automation.isActive).toBe(false);
      expect(firstInstall.originTemplateId).toBe("tpl-meeting-link-reminder");
      expect(firstInstall.originTemplateVersion).toBe(1);

      // Duplicate detection now flags "Your company already uses this automation."
      const dupCheck = await checkBlueprintDuplicateInstallations({
        companyId: "org-install-test",
        templateId: "tpl-meeting-link-reminder",
      });
      expect(dupCheck.hasExactTemplateMatch).toBe(true);
      expect(dupCheck.noticeTitle).toBe("Your company already uses this automation.");
      expect(dupCheck.matches[0].automationId).toBe(firstInstall.automation.id);

      // Mutating the installed draft must NOT mutate the original platform template
      await saveAutomation(
        {
          id: firstInstall.automation.id,
          name: "Customized Meeting Link Draft",
          description: "Custom org description",
          triggerEvent: firstInstall.automation.triggerEvent,
          isActive: false,
          triggerConfig: firstInstall.automation.triggerConfig || undefined,
          steps: firstInstall.automation.steps,
        },
        { companyId: "org-install-test" }
      );
      const sourceTpl = getRawBlueprintByIdForCompany("org-install-test", "tpl-meeting-link-reminder")!;
      expect(sourceTpl.name).toBe("Meeting link reminder");
    } finally {
      for (const id of createdIds) {
        await deleteAutomation(id, { companyId: "org-install-test" }).catch(() => {});
      }
    }
  });

  it("5. Sanitizes protected client/secret data on Save as Template, isolates company templates, and versions safely without silent overwrites", async () => {
    const createdIds: number[] = [];
    try {
      const savedTplResult = await saveAutomationAsCompanyTemplate({
        companyId: "org-private-a",
        actorName: "Byron Honea",
        protectedNamesToStrip: ["Owen Mercer"],
        input: {
          name: "Custom Transition Prep for WP-104920",
          category: "Blueprint preparation",
          description: "Reach out to nadia.mercer@example.com or (404) 555-0192 with sk-live_secretkey1234567890",
          intendedPurpose: "Reusable transition prep checklist.",
          requiredIntegrations: ["email", "tasks"],
          instructions: "Assign to lead advocate.",
          tags: ["transition", "iep"],
          visibility: "company_private",
          graph: {
            version: 2,
            name: "Owen Mercer Transition",
            description: "Call (404) 555-0192",
            trigger: {
              id: "tr-1",
              kind: "trigger",
              name: "Transition meeting scheduled",
              icon: "calendar",
              config: { triggerEvent: "before_meeting_starts" },
            },
            stations: [
              {
                id: "st-1",
                kind: "action",
                name: "Email Owen Mercer family",
                icon: "mail",
                config: {
                  actionSubtype: "send_email",
                  emailSubject: "Transition plan for Owen Mercer (WP-104920)",
                  emailBody: "Contact nadia.mercer@example.com or (404) 555-0192 using Bearer abcdefghijklmnop",
                },
              },
            ],
          },
        },
      });

      // Protected info stripped cleanly
      expect(savedTplResult.sanitizedCount).toBeGreaterThanOrEqual(4);
      const serialized = JSON.stringify(savedTplResult.template);
      expect(serialized).not.toContain("nadia.mercer@example.com");
      expect(serialized).not.toContain("(404) 555-0192");
      expect(serialized).not.toContain("sk-live_secretkey1234567890");
      expect(serialized).not.toContain("WP-104920");
      expect(serialized).not.toContain("Owen Mercer");
      expect(serialized).toContain("{{parent.email}}");
      expect(serialized).toContain("{{parent.phone}}");
      expect(serialized).toContain("{{student.caseId}}");
      expect(serialized).toContain("[REDACTED_CREDENTIAL]");

      // Strict company isolation: org-private-b MUST NOT see org-private-a's template
      const orgASnap = await getBlueprintArchiveSnapshot({
        companyId: "org-private-a",
        userId: "u-a",
        canEdit: true,
        collection: "company",
      });
      const orgBSnap = await getBlueprintArchiveSnapshot({
        companyId: "org-private-b",
        userId: "u-b",
        canEdit: true,
        collection: "company",
      });
      expect(orgASnap.totalMatching).toBe(1);
      expect(orgBSnap.totalMatching).toBe(0);

      // Install v1 draft into org-private-a
      const installed = await installBlueprintAsDraft({
        companyId: "org-private-a",
        userId: "u-a",
        templateId: savedTplResult.template.id,
        actorName: "Byron Honea",
      });
      createdIds.push(installed.automation.id);

      // Revise template to v2 -> adds a 2nd station
      const revised = await saveAutomationAsCompanyTemplate({
        companyId: "org-private-a",
        actorName: "Sarah Jenkins",
        input: {
          reviseTemplateId: savedTplResult.template.id,
          name: savedTplResult.template.name,
          category: "Blueprint preparation",
          description: "Added advocate review task in v2.",
          intendedPurpose: "Reusable transition prep checklist.",
          requiredIntegrations: ["email", "tasks"],
          instructions: "Assign to lead advocate.",
          tags: ["transition", "iep"],
          visibility: "company_private",
          changeSummary: "Added advocate verification task.",
          graph: {
            ...savedTplResult.template.graph,
            stations: [
              ...savedTplResult.template.graph.stations,
              {
                id: "st-2-v2",
                kind: "action",
                name: "Verify transition goals",
                icon: "check",
                config: { actionSubtype: "create_task", taskTitle: "Verify transition goals" },
              },
            ],
          },
        },
      });
      expect(revised.template.version).toBe(2);
      expect(revised.template.versionHistory.length).toBe(2);
      expect(revised.template.versionHistory[0].authorName).toBe("Sarah Jenkins");

      // Existing installed workflow MUST NOT have been silently overwritten!
      const untouchedWorkflow = await getAutomationById(installed.automation.id, {
        companyId: "org-private-a",
      });
      expect((untouchedWorkflow?.triggerConfig as any)?.originTemplateVersion).toBe(1);
      expect(untouchedWorkflow?.steps.length).toBe(1);

      // Diff inspection detects v1 → v2 changes cleanly
      const diff = await compareTemplateVersionToWorkflow({
        companyId: "org-private-a",
        templateId: revised.template.id,
        automationId: installed.automation.id,
      });
      expect(diff.hasDifferences).toBe(true);
      expect(diff.latestVersion).toBe(2);
      expect(diff.installedVersion).toBe(1);
      expect(diff.changes.some((c) => c.includes("Verify transition goals"))).toBe(true);

      // Unconfirmed apply MUST fail
      await expect(
        applyTemplateUpdateToWorkflow({
          companyId: "org-private-a",
          templateId: revised.template.id,
          automationId: installed.automation.id,
          actorName: "Byron Honea",
          confirmed: false,
        })
      ).rejects.toThrow(/Explicit confirmation/i);

      // Confirmed apply updates workflow to v2 while preserving custom name
      const updatedWf = await applyTemplateUpdateToWorkflow({
        companyId: "org-private-a",
        templateId: revised.template.id,
        automationId: installed.automation.id,
        actorName: "Byron Honea",
        confirmed: true,
      });
      expect((updatedWf.triggerConfig as any)?.originTemplateVersion).toBe(2);
      expect(updatedWf.steps.length).toBe(2);
    } finally {
      for (const id of createdIds) {
        await deleteAutomation(id, { companyId: "org-private-a" }).catch(() => {});
      }
    }
  });
});
