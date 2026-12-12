import { describe, expect, it } from "vitest";
import {
  DEFAULT_PENDING_LINK_MESSAGE,
  parseAppointmentDescription,
  resolveClientFacingMeetingView,
  serializeAppointmentDescription,
  stripPrivateInternalNotes,
} from "../shared/appointmentClientMessage";

describe("appointmentClientMessage internal notes separation", () => {
  it("parses legacy HTML comment WAYPOINT_INTERNAL_NOTES without leaking markup", () => {
    const raw =
      "Please log on 5 minutes early so we can do a quick pre-meeting check.\n<!--WAYPOINT_INTERNAL_NOTES-->\nReview OT evaluation and push for 2x30 pull-out sensory support.";
    const parsed = parseAppointmentDescription(raw);

    expect(parsed.customClientMessage).toBe(
      "Please log on 5 minutes early so we can do a quick pre-meeting check."
    );
    expect(parsed.internalNotes).toBe(
      "Review OT evaluation and push for 2x30 pull-out sensory support."
    );
    expect(parsed.customClientMessage).not.toContain("WAYPOINT_INTERNAL_NOTES");
    expect(parsed.internalNotes).not.toContain("WAYPOINT_INTERNAL_NOTES");
  });

  it("handles CRLF, spaced comment tags, and private bracket delimiters cleanly", () => {
    const htmlWithCrlf =
      "Bring reading log.\r\n<!-- WAYPOINT_PRIVATE_INTERNAL_NOTES -->\r\nCheck FAPE timeline before meeting.";
    const parsedHtml = parseAppointmentDescription(htmlWithCrlf);
    expect(parsedHtml.customClientMessage).toBe("Bring reading log.");
    expect(parsedHtml.internalNotes).toBe("Check FAPE timeline before meeting.");

    const serialized = serializeAppointmentDescription(
      "Join 5 minutes before start.",
      "Advocate-only strategy notes."
    );
    const parsedSerialized = parseAppointmentDescription(serialized);
    expect(parsedSerialized.customClientMessage).toBe("Join 5 minutes before start.");
    expect(parsedSerialized.internalNotes).toBe("Advocate-only strategy notes.");
  });

  it("strips private internal notes completely for client portal and notifications", () => {
    const raw =
      "Meeting link pending. Please forward the virtual meeting link to Waypoint Advocates as soon as the school sends it to you. Please do not assume the school will send it directly to us.\n<!--WAYPOINT_INTERNAL_NOTES-->\nAwaiting Microsoft Teams invite from Fulton County IEP chair.";

    const clientSafe = stripPrivateInternalNotes(raw);
    expect(clientSafe).toBe(DEFAULT_PENDING_LINK_MESSAGE);
    expect(clientSafe).not.toContain("WAYPOINT_INTERNAL_NOTES");
    expect(clientSafe).not.toContain("Fulton County");

    const view = resolveClientFacingMeetingView({
      description: raw,
      videoLink: null,
    });
    expect(view.isLinkReady).toBe(false);
    expect(view.primaryMessage).toBe(DEFAULT_PENDING_LINK_MESSAGE);
    expect(view.primaryMessage).not.toContain("WAYPOINT_INTERNAL_NOTES");
    expect(view.primaryMessage).not.toContain("Fulton County");
  });

  it("keeps plain legacy descriptions private as internal notes by default", () => {
    const parsed = parseAppointmentDescription("Internal prep notes only");
    expect(parsed.customClientMessage).toBe("");
    expect(parsed.internalNotes).toBe("Internal prep notes only");
    expect(stripPrivateInternalNotes("Internal prep notes only")).toBe("");
  });
});
