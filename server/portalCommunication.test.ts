import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  extractCallCommunicationInsights,
  formatCallDuration,
  formatShortDateHeader,
  formatUnreadLabel,
  groupTimelineChronologically,
  mergeUnifiedTimeline,
  MESSAGE_FILTER_LABELS,
  REPLY_CHANNEL_LABELS,
  resolveChannelIconAsset,
  resolveMessageChannelLabel,
  resolveMessageIconAsset,
  stripHtmlToCleanPreview,
  type CommunicationTimelineItem,
  type DirectPortalMessageInput,
} from "../client/src/components/portal/communication/communicationHelpers";

const ROOT = process.cwd();

describe("Portal Communication (PG-023-COM) unified Messages + Email + Text (SMS) + Calls thread", () => {
  it("resolves distinct labels and 4K hardware icons for Email, Text (SMS), Portal Messages, and Calls", () => {
    expect(resolveMessageIconAsset({ type: "email", isRead: true })).toBe(
      "/assets/portal-communication/comm-icon-email-open.png"
    );
    expect(resolveMessageIconAsset({ type: "email", isRead: false })).toBe(
      "/assets/portal-communication/comm-icon-email-closed.png"
    );
    expect(resolveMessageIconAsset({ type: "sms", isRead: true })).toBe(
      "/assets/portal-communication/comm-icon-text-bubble.png"
    );
    expect(resolveMessageIconAsset({ type: "portal_message", isRead: false })).toBe(
      "/assets/portal-communication/comm-icon-portal-message.png"
    );
    expect(resolveMessageIconAsset({ type: "call", isRead: true })).toBe(
      "/assets/portal-communication/comm-icon-phone-call.png"
    );

    expect(resolveMessageChannelLabel("email")).toBe("Email");
    expect(resolveMessageChannelLabel("sms")).toBe("Text (SMS)");
    expect(resolveMessageChannelLabel("portal_message")).toBe("Message");
    expect(resolveMessageChannelLabel("call")).toBe("Call");
    expect(resolveMessageChannelLabel("call", "Incoming Call")).toBe("Incoming Call");

    expect(resolveChannelIconAsset("email")).toBe(
      "/assets/portal-communication/comm-icon-email-closed.png"
    );
    expect(resolveChannelIconAsset("sms")).toBe(
      "/assets/portal-communication/comm-icon-text-bubble.png"
    );
    expect(resolveChannelIconAsset("portal_message")).toBe(
      "/assets/portal-communication/comm-icon-portal-message.png"
    );

    expect(MESSAGE_FILTER_LABELS.all).toBe("All messages");
    expect(MESSAGE_FILTER_LABELS.portal_message).toBe("Portal messages");
    expect(MESSAGE_FILTER_LABELS.email).toBe("Emails");
    expect(MESSAGE_FILTER_LABELS.sms).toBe("Texts (SMS)");
    expect(MESSAGE_FILTER_LABELS.call).toBe("Calls");
    expect(REPLY_CHANNEL_LABELS).toEqual({
      sms: "Text (SMS)",
      email: "Email",
      portal_message: "Message",
    });
  });

  it("extracts call duration, short summary, tasks needed, and priority items cleanly", () => {
    expect(formatCallDuration(0)).toBeNull();
    expect(formatCallDuration(42)).toBe("42s");
    expect(formatCallDuration(735)).toBe("12m 15s");
    expect(formatCallDuration(480)).toBe("8m");
    expect(formatCallDuration(3900)).toBe("1h 5m");

    const insights = extractCallCommunicationInsights({
      summary: [
        "Reviewed Liam's upcoming Annual IEP meeting agenda and speech therapy minutes.",
        "",
        "Priority:",
        "• Submit Prior Written Notice objection before Friday's IEP meeting",
        "",
        "Action Items:",
        "• Upload the updated psycho-educational evaluation PDF",
        "• Email the school case manager to confirm advocate attendance",
      ].join("\n"),
      durationSeconds: 735,
      direction: "outbound",
    });

    expect(insights.callStatus).toBe("completed");
    expect(insights.callDirectionLabel).toBe("Outgoing Call");
    expect(insights.durationLabel).toBe("12m 15s");
    expect(insights.shortSummary).toContain("Reviewed Liam's upcoming Annual IEP meeting agenda");
    expect(insights.priorityItems).toContain(
      "Submit Prior Written Notice objection before Friday's IEP meeting"
    );
    expect(insights.tasksNeeded).toContain("Upload the updated psycho-educational evaluation PDF");
    expect(insights.tasksNeeded).toContain(
      "Email the school case manager to confirm advocate attendance"
    );

    const callbackInsights = extractCallCommunicationInsights({
      isCallbackRequest: true,
      rawPayload: { preferredTime: "ASAP / Earliest Available", note: "Need urgent IEP review today" },
      direction: "inbound",
    });
    expect(callbackInsights.callStatus).toBe("callback_requested");
    expect(callbackInsights.callDirectionLabel).toBe("Callback Request");
    expect(callbackInsights.priorityItems.length).toBeGreaterThan(0);
    expect(callbackInsights.tasksNeeded.length).toBeGreaterThan(0);
  });

  it("merges Portal Messages, Emails, Texts (SMS), and Calls into one unified thread without duplicates", () => {
    const baseEpoch = new Date("2026-10-23T18:10:00.000Z").getTime();
    const feedTimeline: CommunicationTimelineItem[] = [
      {
        id: "email-10",
        type: "email",
        direction: "outbound",
        senderName: "Waypoint Advocates",
        subject: "Meeting Link Ready",
        body: "Liam's meeting link is ready in your Appointment Registry.",
        timestamp: new Date(baseEpoch).toISOString(),
        dateSortKey: baseEpoch,
        dateLabel: "October 23",
        timeLabel: "2:10 PM",
        isRead: true,
      },
      {
        id: "call-15",
        type: "call",
        direction: "outbound",
        senderName: "Waypoint Advocates",
        body: "Discussed IEP speech hours and evaluation timeline.",
        bodyPreview: "Discussed IEP speech hours and evaluation timeline.",
        timestamp: new Date(baseEpoch + 5 * 60_000).toISOString(),
        dateSortKey: baseEpoch + 5 * 60_000,
        dateLabel: "October 23",
        timeLabel: "2:15 PM",
        isRead: true,
        callDurationSeconds: 510,
        callDurationLabel: "8m 30s",
        callDirectionLabel: "Outgoing Call",
        callTasks: ["Upload evaluation PDF"],
        callPriorities: ["IEP deadline this Friday"],
      },
      {
        id: "sms-20",
        type: "sms",
        direction: "inbound",
        senderName: "Jenkins Family",
        body: "Found it, thank you! Will you be joining us?",
        timestamp: new Date(baseEpoch + 8 * 60_000).toISOString(),
        dateSortKey: baseEpoch + 8 * 60_000,
        dateLabel: "October 23",
        timeLabel: "2:18 PM",
        isRead: true,
      },
    ];

    const directMessages: DirectPortalMessageInput[] = [
      {
        id: 99,
        senderId: 42,
        recipientId: 1,
        content: "Found it, thank you! Will you be joining us?",
        isRead: false,
        createdAt: new Date(baseEpoch + 8 * 60_000 + 3_000).toISOString(),
      },
      {
        id: 100,
        senderId: 1,
        recipientId: 42,
        content: "Yes, I uploaded the pre-meeting notes right here in your portal.",
        isRead: false,
        createdAt: new Date(baseEpoch + 11 * 60_000).toISOString(),
      },
      {
        id: 101,
        senderId: 42,
        recipientId: 1,
        content: "Got the portal notes, see you soon!",
        isRead: false,
        createdAt: new Date(baseEpoch + 13 * 60_000).toISOString(),
      },
    ];

    const unified = mergeUnifiedTimeline(feedTimeline, directMessages, {
      currentUserId: 42,
      parentName: "Jenkins Family",
      filterType: "all",
    });

    expect(unified).toHaveLength(5);
    const groups = groupTimelineChronologically(unified);
    expect(groups).toHaveLength(1);
    expect(groups[0].items.map((i) => `${i.type}:${i.id}`)).toEqual([
      "email:email-10",
      "call:call-15",
      "sms:sms-20",
      "portal_message:msg-100",
      "portal_message:msg-101",
    ]);

    const callsOnly = mergeUnifiedTimeline(
      feedTimeline.filter((i) => i.type === "call"),
      directMessages,
      { currentUserId: 42, parentName: "Jenkins Family", filterType: "call" }
    );
    expect(callsOnly.map((i) => i.id)).toEqual(["call-15"]);
  });

  it("formats unread counts, clean HTML previews, and date labels safely", () => {
    expect(formatUnreadLabel(1)).toBe("1 unread");
    expect(formatUnreadLabel(0)).toBe("0 unread");
    expect(formatUnreadLabel(-4)).toBe("0 unread");
    expect(stripHtmlToCleanPreview("<p>Hello&nbsp;<b>Jenkins</b> &amp; team!</p>")).toBe(
      "Hello Jenkins & team!"
    );
    expect(formatShortDateHeader("October 23", "invalid")).toBe("October 23");
  });

  it("ships all 5 required 4K Communication hardware icons and enforces Rule A & Rule F", () => {
    const assets = [
      "client/public/assets/portal-communication/comm-icon-email-open.png",
      "client/public/assets/portal-communication/comm-icon-email-closed.png",
      "client/public/assets/portal-communication/comm-icon-text-bubble.png",
      "client/public/assets/portal-communication/comm-icon-portal-message.png",
      "client/public/assets/portal-communication/comm-icon-phone-call.png",
      "client/public/assets/portal-billing/billing-page-bg.jpg",
    ];
    for (const rel of assets) {
      const full = path.join(ROOT, rel);
      expect(fs.existsSync(full), `Missing asset: ${rel}`).toBe(true);
      expect(fs.statSync(full).size).toBeGreaterThan(10_000);
    }

    const codeFiles = [
      "client/src/components/portal/PortalCommunicationTab.tsx",
      "client/src/components/portal/communication/communicationHelpers.ts",
      "client/src/components/portal/communication/CommunicationMessageFeed.tsx",
      "client/src/components/portal/communication/CommunicationModals.tsx",
      "client/src/components/portal/communication/CallDetailModal.tsx",
      "client/src/styles/portalCommunication.css",
      "shared/callCommunicationParser.ts",
    ];

    for (const rel of codeFiles) {
      const content = fs.readFileSync(path.join(ROOT, rel), "utf8");
      const lineCount = content.split(/\r?\n/).length;
      expect(lineCount, `${rel} exceeds 500-line Rule A soft limit`).toBeLessThanOrEqual(500);
      expect(content, `${rel} violates Rule F terminology guardrail`).not.toMatch(
        /master\s+(?:iep\s+)?coach/i
      );
    }
  });
});
