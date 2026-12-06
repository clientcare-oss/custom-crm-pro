import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

describe("Waypoint System Popups — 4K Appointment-Box Toast Realism", () => {
  it("bundles all 5 alpha-keyed 4K antique-gold Admiralty toast medallions", () => {
    const root = process.cwd();
    const icons = [
      "toast-icon-info.png",
      "toast-icon-success.png",
      "toast-icon-warning.png",
      "toast-icon-error.png",
      "toast-icon-loading.png",
    ];

    for (const file of icons) {
      const fullPath = path.join(root, "client/public/assets/portal-toasts", file);
      expect(fs.existsSync(fullPath)).toBe(true);
      expect(fs.statSync(fullPath).size).toBeGreaterThan(5_000);
    }
  });

  it("wires all 5 4K medallions in sonner.tsx and applies Appointment-box patina & weathered-brass realism in waypointToast.css", () => {
    const root = process.cwd();
    const sonnerSrc = fs.readFileSync(path.join(root, "client/src/components/ui/sonner.tsx"), "utf8");
    const cssSrc = fs.readFileSync(path.join(root, "client/src/styles/waypointToast.css"), "utf8");

    expect(sonnerSrc).toContain("/assets/portal-toasts/toast-icon-info.png");
    expect(sonnerSrc).toContain("/assets/portal-toasts/toast-icon-success.png");
    expect(sonnerSrc).toContain("/assets/portal-toasts/toast-icon-warning.png");
    expect(sonnerSrc).toContain("/assets/portal-toasts/toast-icon-error.png");
    expect(sonnerSrc).toContain("/assets/portal-toasts/toast-icon-loading.png");
    expect(sonnerSrc).toContain("ToastOpticalPortAndStream");
    expect(sonnerSrc).toContain("waypoint-toast-stream-pulse");
    expect(sonnerSrc).toContain("waypoint-toast-socket-group");
    expect(sonnerSrc).not.toContain("SuccessNeonRing");

    expect(cssSrc).toContain("/images/admiralty-navy-patina.png");
    expect(cssSrc).toContain("#c8a870");
    expect(cssSrc).toContain("Playfair Display");
    expect(cssSrc).toContain("waypoint-toast-photon-flow");
    expect(cssSrc).toContain("waypoint-toast-stream-ignite");
    expect(cssSrc).toContain(".waypoint-toast-action::before");
  });
});
