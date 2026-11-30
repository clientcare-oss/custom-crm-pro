export interface StationAttachment {
  id?: number;
  fileName: string;
  mimeType: string;
  fileSize: number;
  r2Key?: string | null;
  documentId?: number | null;
}

export interface StationMessageLink {
  id?: number;
  recordType: string;
  recordId: string;
  metadata?: string | null;
  parsedMetadata?: {
    title?: string;
    priority?: string;
    dueDate?: string;
    status?: string;
    name?: string;
  } | null;
}

export interface StationActionRequest {
  id: number;
  conversationId: number;
  messageId?: number | null;
  requestedBy: number;
  assignedApproverId: number;
  requestType: string;
  title: string;
  explanation?: string | null;
  status: string;
  decisionNote?: string | null;
  dueAt?: string | Date | null;
}

export interface StationReaction {
  emoji: string;
  count: number;
  userIds: number[];
  hasReacted: boolean;
}

export interface StationMessage {
  id: number;
  conversationId: number;
  senderUserId: number;
  senderName: string;
  senderAvatarUrl?: string | null;
  senderRole?: string | null;
  messageType?: string | null;
  body: string;
  replyToMessageId?: number | null;
  replySnippet?: { body: string; senderName?: string } | null;
  createdAt: string | Date;
  editedAt?: string | Date | null;
  isSender?: boolean;
  isReadByRecipient?: boolean;
  reactions?: StationReaction[];
  attachments?: StationAttachment[];
  links?: StationMessageLink[];
  actionRequest?: StationActionRequest | null;
}

export interface StationConversation {
  id: number;
  type: "channel" | "direct" | "group" | "case";
  name: string;
  subtitle?: string | null;
  unreadCount: number;
  membersCount?: number;
  partnerUserId?: number;
  linkedStudentId?: number | null;
  initials?: string;
  lastMessageBody?: string | null;
  lastMessageSender?: string | null;
  updatedAt?: string | Date | null;
}

export interface StationLinkedContext {
  conversation?: {
    id: number;
    type: string;
    name?: string | null;
    description?: string | null;
    linkedStudentId?: number | null;
  };
  linkedStudent?: {
    id: number;
    name: string;
    grade?: string;
    focus?: string;
    caseNumber?: string;
  } | null;
  linkedTask?: {
    title?: string;
    priority?: string;
    dueDate?: string;
    status?: string;
  } | null;
  members: Array<{
    id: number;
    name: string;
    role: string;
    initials: string;
  }>;
  messageCount: number;
}

export interface StagedAttachment {
  fileName: string;
  mimeType: string;
  fileSize: number;
  r2Key?: string;
}

export function formatMessageTime(raw: string | Date | null | undefined): string {
  if (!raw) return "";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

export function formatDateGroupHeader(raw: string | Date | null | undefined): string {
  if (!raw) return "Today";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return "Today";
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const target = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diffDays = Math.round((today - target) / 86400000);
  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return "File";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function getInitials(name: string): string {
  return (
    (name || "WA")
      .trim()
      .split(/\s+/)
      .map((part) => part[0] || "")
      .slice(0, 2)
      .join("")
      .toUpperCase() || "WA"
  );
}

// Natural-color portrait tone palette for staff initials when no custom photo exists
const AVATAR_TONES = [
  "linear-gradient(145deg, #3b557a 0%, #243652 100%)",
  "linear-gradient(145deg, #6d4c3d 0%, #483026 100%)",
  "linear-gradient(145deg, #3b6357 0%, #244038 100%)",
  "linear-gradient(145deg, #63496e 0%, #3f2d47 100%)",
  "linear-gradient(145deg, #735a38 0%, #4d3b23 100%)",
];

export function getNaturalAvatarBg(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) | 0;
  }
  return AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length];
}

export interface MappedConversationsResult {
  teamsAll: StationConversation[];
  directMessagesAll: StationConversation[];
  allConversations: StationConversation[];
  totalUnread: number;
}

export function mapConversationsData(conversationsData: any): MappedConversationsResult {
  const channels = (conversationsData?.channels ?? []).map(
    (c: any): StationConversation => ({
      id: Number(c.id),
      type: "channel",
      name: c.name || "Team Channel",
      subtitle: c.description || "Team channel",
      unreadCount: Number(c.unreadCount || 0),
      membersCount: Number(c.membersCount || 0) || undefined,
      lastMessageBody: c.lastMessage?.body || null,
      lastMessageSender: c.lastMessage?.senderName || null,
      updatedAt: c.updatedAt,
    })
  );

  const groups = (conversationsData?.groupMessages ?? []).map(
    (g: any): StationConversation => ({
      id: Number(g.id),
      type: "group",
      name: g.displayName || g.name || "Team Group",
      subtitle: g.description || "Team group",
      unreadCount: Number(g.unreadCount || 0),
      membersCount: Array.isArray(g.members)
        ? g.members.length
        : Number(g.membersCount || 0) || undefined,
      lastMessageBody: g.lastMessage?.body || null,
      lastMessageSender: g.lastMessage?.senderName || null,
      updatedAt: g.updatedAt,
    })
  );

  const caseThreads = (conversationsData?.caseThreads ?? []).map(
    (ct: any): StationConversation => ({
      id: Number(ct.id),
      type: "case",
      name: ct.displayName || ct.name || "Case Thread",
      subtitle: "Student case thread",
      unreadCount: Number(ct.unreadCount || 0),
      linkedStudentId: ct.linkedStudentId ?? null,
      lastMessageBody: ct.lastMessage?.body || null,
      lastMessageSender: ct.lastMessage?.senderName || null,
      updatedAt: ct.updatedAt,
    })
  );

  const dms = (conversationsData?.directMessages ?? []).map(
    (d: any): StationConversation => ({
      id: Number(d.id),
      type: "direct",
      name: d.displayName || d.name || "Direct Message",
      subtitle: d.role || "Direct message",
      unreadCount: Number(d.unreadCount || 0),
      partnerUserId: d.partnerUserId ? Number(d.partnerUserId) : undefined,
      initials: d.initials,
      lastMessageBody: d.lastMessage?.body || null,
      lastMessageSender: d.lastMessage?.senderName || null,
      updatedAt: d.updatedAt,
    })
  );

  const teamsCombined = [...channels, ...groups, ...caseThreads];
  const all = [...teamsCombined, ...dms];
  const totalUnread = all.reduce((acc, c) => acc + (c.unreadCount || 0), 0);

  return {
    teamsAll: teamsCombined,
    directMessagesAll: dms,
    allConversations: all,
    totalUnread,
  };
}
