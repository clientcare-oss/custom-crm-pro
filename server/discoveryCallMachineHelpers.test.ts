import { describe, expect, it } from "vitest";
import {
  buildFamilyPortalPreviewUrl,
  buildFollowUpCheckInIso,
  buildMondayFirstMonthGrid,
  buildSessionQuoCallSummary,
  DECLINE_CLOSING_REASONS,
  deriveCallAttemptState,
  evaluateNoAnswerReadiness,
  formatCallDurationMmSs,
  formatCallGapLabel,
  formatDiscoveryTaskCode,
  formatRescheduleDateLong,
  formatRescheduleSummaryChip,
  formatTime24To12,
  formatTimeZoneShort,
  getInitialMachineStep,
  normalizeDialablePhone,
  parseWeeklyAvailableDayIndices,
  resolveApprovalOfferOptions,
  resolveDiscoveryCallScripts,
  STEP_2_ADVOCATE_SCRIPT,
} from "../client/src/components/leads/discoveryCallMachineHelpers";

describe("discoveryCallMachineHelpers", () => {
  describe("resolveDiscoveryCallScripts", () => {
    it("populates real parent, student, and advocate values without leaving template placeholders", () => {
      const result = resolveDiscoveryCallScripts({
        parentName: "Elena Brooks",
        studentName: "Jordan Brooks",
        advocateName: "Byron Honea",
      });

      expect(result.liveAnswer).toBe(
        "Hello, this is Byron Honea from Waypoint Advocates. Is now still a good time for your discovery call?"
      );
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

      expect(result.liveAnswer).toBe(
        "Hello, this is your advocate from Waypoint Advocates. Is now still a good time for your discovery call?"
      );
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
    it("reports Not Yet Attempted accurately while keeping outcome buttons unblocked", () => {
      const state = deriveCallAttemptState({
        journey: { callAttempts: [] },
        sessionAttemptLogged: false,
        isDialing: false,
      });

      expect(state.status).toBe("not_attempted");
      expect(state.telemetryLabel).toBe("Not Yet Attempted");
      expect(state.ticketBadgeLabel).toBe("NOT YET CONTACTED");
      expect(state.canRecordOutcome).toBe(true);
    });

    it("reports In Progress while dialing externally without blocking outcome buttons", () => {
      const state = deriveCallAttemptState({
        journey: { callAttempts: [] },
        sessionAttemptLogged: false,
        isDialing: true,
      });

      expect(state.status).toBe("in_progress");
      expect(state.telemetryLabel).toBe("In Progress");
      expect(state.ticketBadgeLabel).toBe("DIALING...");
      expect(state.canRecordOutcome).toBe(true);
    });

    it("tracks recorded call attempts from session and CRM timeline", () => {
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
    it("starts on Step 1 for fresh leads with no saved step", () => {
      expect(
        getInitialMachineStep({
          savedStepId: null,
          hasAttempted: false,
          hasExistingNotes: false,
        })
      ).toBe(1);
    });

    it("restores saved Step 2 or Step 3 cleanly", () => {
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
          hasAttempted: false,
          hasExistingNotes: false,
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

  describe("No Answer Console Quo Call Log & Task helpers", () => {
    it("formats durations, call spacing, and task codes cleanly", () => {
      expect(formatCallDurationMmSs(38)).toBe("00:38");
      expect(formatCallDurationMmSs(125)).toBe("02:05");
      expect(formatCallDurationMmSs(0)).toBe("00:00");
      expect(formatCallGapLabel(0, 180000)).toBe("3 min apart");
      expect(formatCallGapLabel(0, 35000)).toBe("< 1 min apart");
      expect(formatDiscoveryTaskCode(1482, 22)).toBe("TSK-01482");
      expect(formatDiscoveryTaskCode(null, 47)).toBe("TSK-00047");
    });

    it("filters SMS rows, sorts calls chronologically, and computes session gap status", () => {
      const startIso = "2026-12-01T21:10:00.000Z";
      const summary = buildSessionQuoCallSummary({
        discoveryStartedAt: startIso,
        expectedCallCount: 2,
        nowMs: new Date("2026-12-01T21:25:00.000Z").getTime(),
        callLogs: [
          {
            id: 102,
            eventType: "call.completed",
            createdAt: "2026-12-01T21:19:00.000Z",
            durationSeconds: 44,
          },
          {
            id: 103,
            eventType: "message.received",
            smsBody: "Running 5 mins late",
            createdAt: "2026-12-01T21:18:00.000Z",
          },
          {
            id: 101,
            eventType: "call.completed",
            createdAt: "2026-12-01T21:16:00.000Z",
            durationSeconds: 38,
          },
        ],
      });

      expect(summary.loggedCount).toBe(2);
      expect(summary.isMatched).toBe(true);
      expect(summary.rows.map((r) => [r.attemptLabel, r.durationLabel])).toEqual([
        ["Call 1", "00:38"],
        ["Call 2", "00:44"],
      ]);
      expect(summary.statusLine).toBe("2 of 2 calls logged · 3 min apart");
    });

    it("handles zero Quo calls honestly without fabricating rows", () => {
      const summary = buildSessionQuoCallSummary({
        callLogs: [],
        expectedCallCount: 1,
        nowMs: Date.now(),
      });
      expect(summary.loggedCount).toBe(0);
      expect(summary.rows).toHaveLength(0);
      expect(summary.isMatched).toBe(false);
      expect(summary.statusLine).toBe("No Quo calls logged yet");
    });

    it("blocks Mark Task Complete until called at least 2 times and enforces reason when voicemail is NO", () => {
      const zeroCalls = evaluateNoAnswerReadiness({
        sessionCallCount: 0,
        leftVoicemail: true,
        noVoicemailReason: null,
        customNoVoicemailReason: "",
      });
      expect(zeroCalls.isReady).toBe(false);
      expect(zeroCalls.hasMinimumCalls).toBe(false);
      expect(zeroCalls.dotTone).toBe("error");
      expect(zeroCalls.statusText).toContain("0 of 2");

      const oneCall = evaluateNoAnswerReadiness({
        sessionCallCount: 1,
        leftVoicemail: true,
        noVoicemailReason: null,
        customNoVoicemailReason: "",
      });
      expect(oneCall.isReady).toBe(false);
      expect(oneCall.hasMinimumCalls).toBe(false);
      expect(oneCall.statusText).toContain("1 of 2");

      const twoCallsYes = evaluateNoAnswerReadiness({
        sessionCallCount: 2,
        leftVoicemail: true,
        noVoicemailReason: null,
        customNoVoicemailReason: "",
      });
      expect(twoCallsYes.isReady).toBe(true);
      expect(twoCallsYes.dotTone).toBe("ready");
      expect(twoCallsYes.statusText).toBe("Ready to complete");

      const twoCallsNoMissingReason = evaluateNoAnswerReadiness({
        sessionCallCount: 2,
        leftVoicemail: false,
        noVoicemailReason: null,
        customNoVoicemailReason: "",
      });
      expect(twoCallsNoMissingReason.isReady).toBe(false);
      expect(twoCallsNoMissingReason.needsReason).toBe(true);
      expect(twoCallsNoMissingReason.statusText).toBe("Reason required");

      const twoCallsNoBlankOther = evaluateNoAnswerReadiness({
        sessionCallCount: 2,
        leftVoicemail: false,
        noVoicemailReason: "other",
        customNoVoicemailReason: "   ",
      });
      expect(twoCallsNoBlankOther.isReady).toBe(false);

      const twoCallsNoValidReason = evaluateNoAnswerReadiness({
        sessionCallCount: 2,
        leftVoicemail: false,
        noVoicemailReason: "mailbox_full",
        customNoVoicemailReason: "",
      });
      expect(twoCallsNoValidReason.isReady).toBe(true);
      expect(twoCallsNoValidReason.statusText).toBe("Ready to complete");
    });

    it("provides the exact Step 2 Listen to Their Story advocate script", () => {
      expect(STEP_2_ADVOCATE_SCRIPT).toBe(
        "Fantastic, let’s get started! We’d love to hear your story first. Tell us a little about what you and your child have been through and where things stand today. Once we’ve had a chance to listen, we’ll be honest with you about whether Waypoint is a good fit for your family and how we can help."
      );
    });

    it("resolves Family Portal Sign-Up offers and preview URLs cleanly", () => {
      const defaults = resolveApprovalOfferOptions(null);
      expect(defaults[0].key).toBe("annual_advocacy");
      expect(defaults[0].label).toBe("Annual Advocacy Plan");
      expect(defaults.length).toBeGreaterThanOrEqual(4);

      const merged = resolveApprovalOfferOptions([
        { key: "navigator", name: "Navigator", monthlyPrice: 55 },
        { key: "custom_tier", name: "Bridge Support Plan", monthlyPrice: 89 },
      ]);
      expect(merged.map((m) => m.label)).toEqual([
        "Annual Advocacy Plan",
        "Navigator Plan",
        "Bridge Support Plan",
      ]);

      const url = buildFamilyPortalPreviewUrl({
        leadId: 42,
        studentContactId: 309,
        offerKey: "annual_advocacy",
      });
      expect(url).toContain("/portal?");
      expect(url).toContain("preview=true");
      expect(url).toContain("contactId=309");
      expect(url).toContain("leadId=42");
      expect(url).toContain("plan=annual_advocacy");
    });

    it("formats Follow Up Later timezone codes and check-in timestamps cleanly", () => {
      expect(formatTimeZoneShort("Eastern")).toBe("ET");
      expect(formatTimeZoneShort("Central")).toBe("CT");
      expect(formatTimeZoneShort("Mountain")).toBe("MT");
      expect(formatTimeZoneShort("Pacific")).toBe("PT");
      expect(formatTimeZoneShort(null)).toBe("ET");

      const iso = buildFollowUpCheckInIso("2026-12-08", "10:00");
      expect(iso).toBeTruthy();
      expect(new Date(iso!).getHours()).toBe(10);
      expect(buildFollowUpCheckInIso("invalid", "10:00")).toBeNull();
      expect(DECLINE_CLOSING_REASONS[0]).toBe("Family declined services");
      expect(DECLINE_CLOSING_REASONS.length).toBeGreaterThanOrEqual(5);
    });

    it("formats Needs Rescheduling calendar grid, slot times, availability, and summary chip", () => {
      expect(formatTime24To12("10:00")).toBe("10:00 AM");
      expect(formatTime24To12("14:30")).toBe("2:30 PM");
      expect(formatTime24To12("16:00")).toBe("4:00 PM");

      expect(formatRescheduleDateLong("2026-12-10")).toBe("Thursday, December 10");
      expect(formatRescheduleSummaryChip("2026-12-10", "14:30", "ET")).toBe(
        "Thu, Dec 10 · 2:30 PM ET"
      );

      // Dec 2026 starts on Tuesday -> 1 leading Monday blank + 31 days = 32 cells
      const dec2026 = buildMondayFirstMonthGrid(2026, 11);
      expect(dec2026[0]).toBeNull();
      expect(dec2026[1]).toBe(1);
      expect(dec2026[dec2026.length - 1]).toBe(31);

      const parsed = parseWeeklyAvailableDayIndices(
        JSON.stringify({ tuesday: [{ start: "09:00", end: "17:00" }], thursday: [{ start: "10:00", end: "16:00" }] })
      );
      expect(parsed.has(2)).toBe(true);
      expect(parsed.has(4)).toBe(true);
      expect(parsed.has(0)).toBe(false);
    });
  });
});
