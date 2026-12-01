import { describe, expect, it } from "vitest";
import { buildFamilyPassPresentation } from "../client/src/components/leads/leadPassHelpers";

describe("Lead Center Boarding Pass & Factory LED Synchronization", () => {
  it("returns FLASHING RED + NEW REQUEST when no discovery call is booked", () => {
    const pass = buildFamilyPassPresentation({
      id: 427,
      parentName: "Elena Morgan",
      studentNames: ["Leo Morgan"],
      stage: "inquiry",
      appointmentState: "needs_scheduling",
      discoveryState: "unscheduled",
      scheduledAppointment: null,
      hasStartedDiscovery: false,
      isClosed: false,
    });

    expect(pass.bannerTag).toBe("NEW REQUEST");
    expect(pass.ledState).toBe("flashing_red");
    expect(pass.vfdHoverPrimary).toBe("MORGAN FAMILY");
    expect(pass.vfdHoverStudentLine).toBe("STUDENT: LEO MORGAN");
  });

  it("returns FLASHING RED + NEW REQUEST when a call was canceled with no replacement booking (even with stale discoveryCallDate)", () => {
    const pass = buildFamilyPassPresentation({
      id: 428,
      parentName: "Sarah Martinez",
      studentNames: ["Maya Martinez"],
      stage: "inquiry",
      appointmentState: "needs_rescheduling",
      discoveryState: "unscheduled",
      discoveryOutcome: "cancelled",
      scheduledAppointment: null,
      discoveryCallDate: "2026-12-02T15:00:00.000Z",
      hasStartedDiscovery: false,
      isClosed: false,
    });

    expect(pass.bannerTag).toBe("NEW REQUEST");
    expect(pass.ledState).toBe("flashing_red");
  });

  it("returns STEADY GREEN + CALL SCHEDULED · DEC 2 when booked, even if the scheduled time has already passed", () => {
    const pass = buildFamilyPassPresentation({
      id: 429,
      parentName: "Sarah Martinez",
      studentNames: ["Leo Martinez"],
      stage: "inquiry",
      appointmentState: "scheduled",
      discoveryState: "scheduled",
      scheduledAppointment: {
        startTime: "2020-12-02T15:00:00.000Z", // Past time — must stay steady green until started!
        formattedShort: "Dec 2, 10:00 AM EST",
      },
      hasStartedDiscovery: false,
      isClosed: false,
    });

    expect(pass.bannerTag).toBe("CALL SCHEDULED · DEC 2");
    expect(pass.ledState).toBe("steady_green");
    expect(pass.vfdHoverDateLine).toBe("CALL: DEC 2, 10:00 AM EST");
  });

  it("returns STEADY GREEN + CALL SCHEDULED · DEC 9 when a replacement booking exists after cancellation", () => {
    const pass = buildFamilyPassPresentation({
      id: 430,
      parentName: "Hannah Lee",
      studentNames: ["Noah Lee"],
      stage: "inquiry",
      appointmentState: "scheduled",
      discoveryState: "scheduled",
      discoveryOutcome: "pending",
      scheduledAppointment: {
        startTime: "2026-12-09T18:30:00.000Z",
        formattedShort: "Dec 9, 1:30 PM EST",
      },
      hasStartedDiscovery: false,
      isClosed: false,
    });

    expect(pass.bannerTag).toBe("CALL SCHEDULED · DEC 9");
    expect(pass.ledState).toBe("steady_green");
  });

  it("returns BLINKING BLUE + IN DISCOVERY only when staff actively started discovery", () => {
    const pass = buildFamilyPassPresentation({
      id: 431,
      parentName: "Jordan Reed",
      studentNames: ["Chloe Reed"],
      stage: "discovery",
      appointmentState: "scheduled",
      discoveryState: "in_progress",
      discoveryOutcome: "pending",
      scheduledAppointment: {
        startTime: "2026-12-03T18:30:00.000Z",
        formattedShort: "Dec 3, 1:30 PM EST",
      },
      hasStartedDiscovery: true,
      isClosed: false,
    });

    expect(pass.bannerTag).toBe("IN DISCOVERY");
    expect(pass.ledState).toBe("blinking_blue");
  });

  it("stops blinking blue and follows completion workflow when discovery ends into Decision Stage", () => {
    const pass = buildFamilyPassPresentation({
      id: 432,
      parentName: "Hannah Lee",
      studentNames: ["Noah Lee"],
      stage: "decision",
      appointmentState: "scheduled",
      discoveryState: "completed",
      discoveryOutcome: "completed",
      hasStartedDiscovery: true,
      isClosed: false,
    });

    expect(pass.bannerTag).toBe("DECISION STAGE");
    expect(pass.ledState).toBe("steady_green");
  });
});
