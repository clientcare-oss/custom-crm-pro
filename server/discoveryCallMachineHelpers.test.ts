import { describe, expect, it } from "vitest";
import {
  deriveCallAttemptState,
  getInitialMachineStep,
  normalizeDialablePhone,
  resolveDiscoveryCallScripts,
} from "../client/src/components/leads/discoveryCallMachineHelpers";

describe("discoveryCallMachineHelpers", () => {
  describe("resolveDiscoveryCallScripts", () => {
    it("populates real parent, student, and advocate values without leaving template placeholders", () => {
      const result = resolveDiscoveryCallScripts({
        parentName: "Elena Brooks",
        studentName: "Jordan Brooks",
        advocateName: "Byron Honea",
      });

      expect(result.liveAnswer).toContain("Hi Elena, this is Byron Honea with Waypoint Advocates.");
      expect(result.liveAnswer).toContain("Jordan Brooks");
      expect(result.liveAnswer).not.toMatch(/\[.*?\]/);

      expect(result.voicemail).toContain("Hi Elena, this is Byron Honea with Waypoint Advocates");
      expect(result.voicemail).toContain("Jordan Brooks");
      expect(result.voicemail).not.toMatch(/\[.*?\]/);
    });

    it("falls back gracefully when optional names are missing or placeholder-like", () => {
      const result = resolveDiscoveryCallScripts({
        parentName: "",
        studentName: "Not specified",
        advocateName: "[Advocate Name]",
      });

      expect(result.liveAnswer).toContain("Hi, this is your advocate with Waypoint Advocates.");
      expect(result.liveAnswer).toContain("your child");
      expect(result.liveAnswer).not.toMatch(/\[.*?\]/);
      expect(result.voicemail).not.toMatch(/\[.*?\]/);
    });

    it("preserves custom saved scripts while substituting any remaining placeholders", () => {
      const result = resolveDiscoveryCallScripts({
        savedOpeningScript: "Hello [Parent Name], [Your Name] calling regarding [Student Name].",
        savedVoicemailScript: "Custom voicemail for [Family Name] — call us back anytime.",
        parentName: "Marcus Vance",
        studentName: "Liam Vance",
        advocateName: "Byron Honea",
      });

      expect(result.liveAnswer).toBe(
        "Hello Marcus Vance, Byron Honea calling regarding Liam Vance."
      );
      expect(result.voicemail).toBe("Custom voicemail for Marcus Vance — call us back anytime.");
    });
  });

  describe("deriveCallAttemptState", () => {
    it("stays locked and Not Yet Attempted when no CRM call attempt exists", () => {
      const state = deriveCallAttemptState({
        journey: { callAttempts: [] },
        sessionAttemptLogged: false,
        isDialing: false,
      });

      expect(state.status).toBe("not_attempted");
      expect(state.telemetryLabel).toBe("Not Yet Attempted");
      expect(state.ticketBadgeLabel).toBe("NOT YET CONTACTED");
      expect(state.canRecordOutcome).toBe(false);
    });

    it("keeps outcomes locked while an external dialer is merely open without a logged attempt", () => {
      const state = deriveCallAttemptState({
        journey: { callAttempts: [] },
        sessionAttemptLogged: false,
        isDialing: true,
      });

      expect(state.status).toBe("in_progress");
      expect(state.telemetryLabel).toBe("In Progress");
      expect(state.ticketBadgeLabel).toBe("DIALING...");
      expect(state.canRecordOutcome).toBe(false);
    });

    it("unlocks outcomes once a call attempt is recorded in session or CRM timeline", () => {
      const sessionOnly = deriveCallAttemptState({
        journey: { callAttempts: [] },
        sessionAttemptLogged: true,
        isDialing: false,
      });
      expect(sessionOnly.status).toBe("attempted");
      expect(sessionOnly.telemetryLabel).toBe("Call Attempted");
      expect(sessionOnly.ticketBadgeLabel).toBe("CALL ATTEMPTED");
      expect(sessionOnly.canRecordOutcome).toBe(true);

      const multiCrm = deriveCallAttemptState({
        journey: {
          callAttempts: [
            { timestamp: "2026-12-01T15:30:00.000Z" },
            { timestamp: "2026-11-30T14:00:00.000Z" },
          ],
        },
        sessionAttemptLogged: false,
        isDialing: false,
      });
      expect(multiCrm.status).toBe("attempted");
      expect(multiCrm.attemptCount).toBe(2);
      expect(multiCrm.ticketBadgeLabel).toBe("ATTEMPTED (2)");
      expect(multiCrm.canRecordOutcome).toBe(true);
      expect(multiCrm.lastAttemptText).toBeTruthy();
    });
  });

  describe("getInitialMachineStep", () => {
    it("starts on Step 1 and never silently skips to Step 3 without an attempt", () => {
      expect(
        getInitialMachineStep({
          savedStepId: 3,
          hasAttempted: false,
          hasExistingNotes: false,
        })
      ).toBe(1);
    });

    it("restores Step 2 when reopening with saved notes or Step 3 when attempted", () => {
      expect(
        getInitialMachineStep({
          savedStepId: 2,
          hasAttempted: true,
          hasExistingNotes: true,
        })
      ).toBe(2);

      expect(
        getInitialMachineStep({
          savedStepId: 3,
          hasAttempted: true,
          hasExistingNotes: true,
        })
      ).toBe(3);
    });
  });

  describe("normalizeDialablePhone", () => {
    it("strips formatting and rejects too-short strings", () => {
      expect(normalizeDialablePhone("(404) 555-0192")).toBe("4045550192");
      expect(normalizeDialablePhone("+1 404-555-0192")).toBe("+14045550192");
      expect(normalizeDialablePhone("123")).toBeNull();
      expect(normalizeDialablePhone(null)).toBeNull();
    });
  });
});
