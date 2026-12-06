import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  BOOK_RETURN_VIEWPORT_RATIO,
  COMPASS_ENTER_VIEWPORT_RATIO,
  resolveBookingCompassScrollSection,
} from "../client/src/components/portal/bookingCompassScrollSpy";

describe("Portal Continuous Scroll-Spy — Book a Session ↔ Case Compass", () => {
  const viewportHeight = 800;
  const scrollHeight = 2000;

  it("stays on Book a Session near the top and gently transitions to Case Compass once scrolled far enough down", () => {
    // At top of Book a Session: Case Compass is far below the fold
    expect(
      resolveBookingCompassScrollSection({
        currentSection: "appointments",
        compassTopOffset: 920,
        viewportHeight,
        scrollTop: 0,
        scrollHeight,
      })
    ).toBe("appointments");

    // Just peeking in the lower half (55% down viewport) — still on Book a Session
    expect(
      resolveBookingCompassScrollSection({
        currentSection: "appointments",
        compassTopOffset: viewportHeight * 0.55,
        viewportHeight,
        scrollTop: 480,
        scrollHeight,
      })
    ).toBe("appointments");

    // Crossed the 42% viewport entry threshold — switches smoothly to Case Compass
    expect(
      resolveBookingCompassScrollSection({
        currentSection: "appointments",
        compassTopOffset: viewportHeight * COMPASS_ENTER_VIEWPORT_RATIO,
        viewportHeight,
        scrollTop: 620,
        scrollHeight,
      })
    ).toBe("compass");
  });

  it("maintains hysteresis deadband and glides back to Book a Session once scrolled clearly above Case Compass", () => {
    // Inside Case Compass, scrolled slightly up into deadband (52% of viewport) — stays calmly on Case Compass (no jitter!)
    expect(
      resolveBookingCompassScrollSection({
        currentSection: "compass",
        compassTopOffset: viewportHeight * 0.52,
        viewportHeight,
        scrollTop: 500,
        scrollHeight,
      })
    ).toBe("compass");

    // Scrolled all the way above Case Compass into Book a Session area (>= 62% of viewport) — glides back up to Book a Session
    expect(
      resolveBookingCompassScrollSection({
        currentSection: "compass",
        compassTopOffset: viewportHeight * BOOK_RETURN_VIEWPORT_RATIO,
        viewportHeight,
        scrollTop: 320,
        scrollHeight,
      })
    ).toBe("appointments");

    // Near top of scroll container always returns cleanly to Book a Session
    expect(
      resolveBookingCompassScrollSection({
        currentSection: "compass",
        compassTopOffset: 200,
        viewportHeight,
        scrollTop: 24,
        scrollHeight,
      })
    ).toBe("appointments");
  });

  it("wires passive scroll-spy and gentle monorail glide without hijacking manual scroll", () => {
    const root = process.cwd();
    const tabSrc = fs.readFileSync(
      path.join(root, "client/src/components/portal/PortalAppointmentsTab.tsx"),
      "utf8"
    );
    const portalSrc = fs.readFileSync(path.join(root, "client/src/pages/ClientPortal.tsx"), "utf8");
    const sidebarSrc = fs.readFileSync(
      path.join(root, "client/src/components/ClientPortalSidebar.tsx"),
      "utf8"
    );

    expect(tabSrc).toContain("resolveBookingCompassScrollSection");
    expect(tabSrc).toContain("onScrollSpySectionChange");
    expect(tabSrc).toContain("programmaticLockUntilRef");
    expect(portalSrc).toContain("handleBookingCompassScrollSpy");
    expect(portalSrc).toContain("onScrollSpySectionChange={handleBookingCompassScrollSpy}");
    expect(portalSrc).toContain("gentleGlide={gentleSidebarGlide}");
    expect(sidebarSrc).toContain("gentleGlide?: boolean");
    expect(sidebarSrc).toContain("gentleGlide");
  });
});
