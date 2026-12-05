import {
  extractCallCommunicationInsights,
  formatCallDuration,
  type CallLogStatusKind,
} from "../../../../../shared/callCommunicationParser";

export { extractCallCommunicationInsights, formatCallDuration, type CallLogStatusKind };

export type CommunicationFilterType =
  | "all"
  | "portal_message"
  | "email"
  | "sms"
  | "call"
  | "unread";
export type CommunicationChannel = "sms" | "email" | "portal_message";

export interface CommunicationAttachment {
  id: string;
  name: string;
  url: string;
  size?: string;
  mimeType?: string;
  dateLabel?: string;
  timeLabel?: string;
}

export interface CommunicationTimelineItem {
  id: string;
  type: "email" | "sms" | "portal_message" | "call";
  direction: "inbound" | "outbound";
  senderName: string;
  recipientName?: string;
  subject?: string | null;
  body: string;
  bodyPreview?: string;
  timestamp: string;
  dateSortKey: number;
  dateLabel: string;
  timeLabel: string;
  isRead: boolean;
  deliveryStatus?: string | null;
  studentId?: number | null;
  studentName?: string | null;
  hasAttachments?: boolean;
  attachments?: CommunicationAttachment[];
  rawThreadId?: string | null;
  callDurationSeconds?: number | null;
  callDurationLabel?: string | null;
  callStatus?: CallLogStatusKind | null;
  callDirectionLabel?: string | null;
  callPhoneNumber?: string | null;
  callTasks?: string[];
  callPriorities?: string[];
  recordingUrl?: string | null;
  callTranscript?: string | null;
}

export interface DirectPortalMessageInput {
  id: number | string;
  senderId?: number | null;
  recipientId?: number | null;
  content?: string | null;
  isRead?: boolean | null;
  createdAt?: string | Date | null;
}

export interface CommunicationDateGroup {
  dateLabel: string;
  items: CommunicationTimelineItem[];
}

export const COMMUNICATION_COPY = {
  title: "Communication",
  subtitle: "Your messages, emails, texts, and calls with Waypoint.",
  newMessageLabel: "New Message",
  allStudentsLabel: "All Students",
  replyPlaceholder: "Write a reply...",
  sendLabel: "Send",
} as const;

export const MESSAGE_FILTER_LABELS: Record<CommunicationFilterType, string> = {
  all: "All messages",
  portal_message: "Portal messages",
  email: "Emails",
  sms: "Texts (SMS)",
  call: "Calls",
  unread: "Unread",
};

export const REPLY_CHANNEL_LABELS: Record<CommunicationChannel, string> = {
  sms: "Text (SMS)",
  email: "Email",
  portal_message: "Message",
};

export function formatUnreadLabel(unreadCount: number): string {
  const safe = Number.isFinite(unreadCount) ? Math.max(0, Math.round(unreadCount)) : 0;
  return `${safe} unread`;
}

export function resolveMessageChannelLabel(
  type: CommunicationTimelineItem["type"],
  callDirectionLabel?: string | null
): string {
  if (type === "email") return "Email";
  if (type === "sms") return "Text (SMS)";
  if (type === "call") return callDirectionLabel?.trim() || "Call";
  return "Message";
}

export function resolveMessageIconAsset(
  item: Pick<CommunicationTimelineItem, "type" | "isRead">
): string {
  if (item.type === "email") {
    return item.isRead
      ? "/assets/portal-communication/comm-icon-email-open.png"
      : "/assets/portal-communication/comm-icon-email-closed.png";
  }
  if (item.type === "sms") {
    return "/assets/portal-communication/comm-icon-text-bubble.png";
  }
  if (item.type === "call") {
    return "/assets/portal-communication/comm-icon-phone-call.png";
  }
  return "/assets/portal-communication/comm-icon-portal-message.png";
}

export function resolveChannelIconAsset(channel: CommunicationChannel): string {
  if (channel === "email") return "/assets/portal-communication/comm-icon-email-closed.png";
  if (channel === "sms") return "/assets/portal-communication/comm-icon-text-bubble.png";
  return "/assets/portal-communication/comm-icon-portal-message.png";
}

export function formatShortDateHeader(dateLabel: string | undefined, timestamp?: string): string {
  if (timestamp) {
    const parsed = new Date(timestamp);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toLocaleDateString("en-US", { month: "long", day: "numeric" });
    }
  }
  if (!dateLabel || dateLabel.trim().length === 0) return "Recent";
  return dateLabel;
}

function normalizeBodyForDedup(raw: string | null | undefined): string {
  return stripHtmlToCleanPreview(raw).toLowerCase();
}

/**
 * Merges the backend unified feed (emails, SMS/texts, calls, portal messages) with any direct
 * portal messages passed from `trpc.messages.list`, deduplicating mirrored entries so every
 * channel displays cleanly together in a single chronological conversation thread.
 */
export function mergeUnifiedTimeline(
  feedTimeline: CommunicationTimelineItem[],
  directMessages: DirectPortalMessageInput[] | undefined,
  opts: {
    currentUserId?: number;
    parentName: string;
    filterType: CommunicationFilterType;
    searchQuery?: string;
  }
): CommunicationTimelineItem[] {
  const merged: CommunicationTimelineItem[] = [...feedTimeline];
  if (!directMessages || directMessages.length === 0) return merged;

  const existingIds = new Set(merged.map((item) => item.id));
  const existingSignatures = merged.map((item) => ({
    normBody: normalizeBodyForDedup(item.body || item.bodyPreview),
    epochMs: item.dateSortKey || new Date(item.timestamp).getTime() || 0,
  }));

  const normalizedQuery = opts.searchQuery?.trim().toLowerCase() || "";

  for (const raw of directMessages) {
    const body = typeof raw?.content === "string" ? raw.content.trim() : "";
    if (!body) continue;

    const candidateId = `msg-${raw.id}`;
    if (existingIds.has(candidateId)) continue;

    const createdAt = raw.createdAt ? new Date(raw.createdAt) : new Date();
    const epochMs = Number.isNaN(createdAt.getTime()) ? Date.now() : createdAt.getTime();
    const normCandidate = normalizeBodyForDedup(body);

    const isDuplicate = existingSignatures.some(
      (sig) =>
        Math.abs(sig.epochMs - epochMs) <= 15_000 &&
        sig.normBody.length > 0 &&
        (sig.normBody === normCandidate || normCandidate.endsWith(sig.normBody))
    );
    if (isDuplicate) continue;

    const isParentSender =
      typeof opts.currentUserId === "number" && raw.senderId === opts.currentUserId;
    const direction: "inbound" | "outbound" = isParentSender ? "inbound" : "outbound";
    const isRead = direction === "inbound" ? true : Boolean(raw.isRead);

    if (opts.filterType === "email" || opts.filterType === "sms" || opts.filterType === "call") {
      continue;
    }
    if (opts.filterType === "unread" && isRead) continue;

    const senderName = isParentSender ? opts.parentName : "Waypoint Advocates";
    if (
      normalizedQuery &&
      !body.toLowerCase().includes(normalizedQuery) &&
      !senderName.toLowerCase().includes(normalizedQuery) &&
      !"portal message".includes(normalizedQuery)
    ) {
      continue;
    }

    existingIds.add(candidateId);
    existingSignatures.push({ normBody: normCandidate, epochMs });

    merged.push({
      id: candidateId,
      type: "portal_message",
      direction,
      senderName,
      recipientName: isParentSender ? "Waypoint Advocates" : opts.parentName,
      subject: null,
      body,
      bodyPreview: body,
      timestamp: createdAt.toISOString(),
      dateSortKey: epochMs,
      dateLabel: createdAt.toLocaleDateString("en-US", { month: "long", day: "numeric" }),
      timeLabel: createdAt.toLocaleTimeString("en-US", {
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      }),
      isRead,
      deliveryStatus: isParentSender ? "Delivered" : null,
      studentId: null,
      studentName: null,
      hasAttachments: false,
      attachments: [],
      rawThreadId: String(raw.id),
    });
  }

  return merged;
}

/**
 * Sorts messages chronologically oldest-to-newest (matching conversational flow above
 * the bottom reply composer) and groups them into clean date-divider sections.
 */
export function groupTimelineChronologically(
  items: CommunicationTimelineItem[]
): CommunicationDateGroup[] {
  const sorted = [...items].sort((a, b) => (a.dateSortKey || 0) - (b.dateSortKey || 0));
  const groups = new Map<string, CommunicationTimelineItem[]>();

  for (const item of sorted) {
    const label = formatShortDateHeader(item.dateLabel, item.timestamp);
    const existing = groups.get(label);
    if (existing) {
      existing.push(item);
    } else {
      groups.set(label, [item]);
    }
  }

  return Array.from(groups.entries()).map(([dateLabel, groupItems]) => ({
    dateLabel,
    items: groupItems,
  }));
}

export function stripHtmlToCleanPreview(rawBody: string | undefined | null): string {
  if (!rawBody) return "";
  return rawBody
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}
