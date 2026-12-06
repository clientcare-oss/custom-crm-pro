import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  resolveFamilyBillingNotice,
  resolveFamilySubtitle,
  resolveFamilyTitle,
  resolveRepresentationSummary,
  resolveStudentAgeLine,
} from "../client/src/components/portal/students/familyHeaderHelpers";

describe("Portal My Students — 4K Admiralty Family Header (PG-023-STU)", () => {
  it("resolves stately family title and strips dev placeholders cleanly", () => {
    expect(
      resolveFamilyTitle({
        parentLastName: "Jenkins",
        studentLastName: "Jenkins",
        parentFullName: "Jennifer Jenkins",
      })
    ).toBe("The Jenkins Family");

    expect(
      resolveFamilyTitle({
        parentLastName: "[DEV Parent] Mitchell",
        studentLastName: "Mitchell",
      })
    ).toBe("The Mitchell Family");

    expect(
      resolveFamilyTitle({
        parentLastName: "",
        studentLastName: "",
        parentFullName: "",
      })
    ).toBe("Your Family");
  });

  it("switches subtitle cleanly between multi-student and single-student states", () => {
    expect(resolveFamilySubtitle(3, "Liam")).toBe("Choose a student to view their portal.");
    expect(resolveFamilySubtitle(1, "Liam")).toBe("You’re viewing Liam’s portal.");
    expect(resolveFamilySubtitle(1, "Lucas")).toBe("You’re viewing Lucas’ portal.");
  });

  it("computes age display, enforces Rule F on representation summary, and resolves billing notice states", () => {
    expect(resolveStudentAgeLine({ id: 1, firstName: "Liam", age: 14 })).toBe("Age 14");
    expect(resolveStudentAgeLine({ id: 2, firstName: "Nora", gradeLevel: "5th Grade" })).toBe(
      "5th Grade"
    );

    expect(
      resolveRepresentationSummary(
        { id: 1, planType: "IEP", caseType: "Student Support" },
        "IEP",
        "Student Support"
      )
    ).toBe("IEP · Full representation");

    // Rule F: prohibited "Master Coach" terminology is strictly sanitized
    const sanitized = resolveRepresentationSummary(
      { id: 1, planType: "IEP", serviceTier: "Master IEP Coach" },
      "IEP"
    );
    expect(sanitized.toLowerCase()).not.toContain("master coach");
    expect(sanitized.toLowerCase()).not.toContain("master iep coach");

    expect(resolveFamilyBillingNotice({ paymentDeclined: true })).toMatchObject({
      visible: true,
      label: "Family billing",
      statusText: "Payment declined",
      actionText: "Update payment method",
      mode: "declined",
    });

    expect(
      resolveFamilyBillingNotice({
        paymentDeclined: false,
        balanceData: {
          count: 1,
          totalBalance: 450,
          hasOverdue: true,
          invoices: [{ id: 88, remainingBalance: 450, isOverdue: true }],
        },
      })
    ).toMatchObject({
      visible: true,
      mode: "overdue",
      statusText: "Invoice overdue · $450.00",
      primaryInvoiceId: 88,
    });

    expect(resolveFamilyBillingNotice({ paymentDeclined: false, balanceData: null }).visible).toBe(
      false
    );
  });

  it("verifies 4K assets exist, keeps component modular (Rule A), and mounts directly above the Student Docket Book", () => {
    const root = process.cwd();
    const headerPath = path.join(
      root,
      "client/src/components/portal/students/FamilyStudentSwitcherHeader.tsx"
    );
    const tabPath = path.join(root, "client/src/components/portal/PortalStudentDetailsTab.tsx");
    const cssPath = path.join(root, "client/src/styles/familyPortalHeader.css");
    const bgAssetPath = path.join(
      root,
      "client/public/assets/portal-students/family-lighthouse-emboss.png"
    );
    const plusAssetPath = path.join(
      root,
      "client/public/assets/portal-students/family-brass-plus.png"
    );

    const headerSrc = fs.readFileSync(headerPath, "utf8");
    const tabSrc = fs.readFileSync(tabPath, "utf8");
    const cssSrc = fs.readFileSync(cssPath, "utf8");

    expect(headerSrc.split(/\r?\n/).length).toBeLessThanOrEqual(500);
    expect(headerSrc).toContain("ScopedErrorBoundary");
    expect(headerSrc).toContain('data-page-id="PG-023-STU"');
    expect(headerSrc).toContain("Add student to your plan");
    expect(headerSrc).toContain("/assets/portal-students/family-brass-plus.png");
    expect(headerSrc).toContain("/assets/portal-students/family-lighthouse-emboss.png");
    expect(headerSrc).not.toContain("family-profile-status-bar");
    expect(headerSrc).not.toContain("family-billing-notice-row");
    expect(cssSrc).toContain("background: transparent;");
    expect(cssSrc).toContain("border: 0;");
    expect(cssSrc).toContain("adm-family-dock-lug--left");
    expect(cssSrc).toContain("adm-family-led--on");
    expect(cssSrc).toContain("adm-family-led--off");

    // Mounted strictly above the unified StudentMechanicalAssembly with redundant book index tabs removed
    const headerIdx = tabSrc.indexOf("<FamilyStudentSwitcherHeader");
    const assemblyIdx = tabSrc.indexOf("<StudentMechanicalAssembly");
    expect(headerIdx).toBeGreaterThan(-1);
    expect(assemblyIdx).toBeGreaterThan(headerIdx);
    expect(tabSrc).not.toContain("<StudentBookTabs");

    // 4K studio assets exist and are substantial
    expect(fs.existsSync(bgAssetPath)).toBe(true);
    expect(fs.statSync(bgAssetPath).size).toBeGreaterThan(30_000);
    expect(fs.existsSync(plusAssetPath)).toBe(true);
    expect(fs.statSync(plusAssetPath).size).toBeGreaterThan(10_000);
  });
});
