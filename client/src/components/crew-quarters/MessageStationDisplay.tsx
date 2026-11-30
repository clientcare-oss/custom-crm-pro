import React, { useEffect, useMemo, useRef } from "react";
import { FileText, Info, Loader2, Menu, Paperclip, Search, X } from "lucide-react";
import {
  formatDateGroupHeader,
  formatFileSize,
  type StagedAttachment,
  type StationConversation,
  type StationMessage,
} from "./messageStationTypes";
import { MessageStationMessageRow } from "./MessageStationMessageRow";

interface MessageStationDisplayProps {
  conversation: StationConversation | null;
  memberCount: number | null;
  messages: StationMessage[];
  isLoadingMessages: boolean;
  totalUnread: number;
  currentUserId: number;
  isAdminOrOwner: boolean;
  convSearchOpen: boolean;
  convSearchQuery: string;
  onToggleConvSearch: () => void;
  onConvSearchChange: (q: string) => void;
  detailsOpen: boolean;
  onToggleDetails: () => void;
  onOpenMobileInbox: () => void;
  draftText: string;
  onDraftTextChange: (text: string) => void;
  composerRef: React.RefObject<HTMLTextAreaElement | null>;
  feedScrollRef: React.RefObject<HTMLDivElement | null>;
  stagedAttachments: StagedAttachment[];
  onStageFiles: (files: FileList | null) => void;
  onRemoveStagedAttachment: (idx: number) => void;
  replyToMessage: StationMessage | null;
  onSetReplyToMessage: (msg: StationMessage | null) => void;
  isSending: boolean;
  onSendMessage: () => void;
  onEditMessage: (messageId: number, body: string) => Promise<void>;
  onDeleteMessage: (messageId: number) => void;
  onCreateTaskFromMessage: (msg: StationMessage) => void;
  onDecideActionRequest: (
    actionRequestId: number,
    decision: "approved" | "declined" | "changes_requested"
  ) => void;
  onNavigate: (path: string) => void;
  children?: React.ReactNode;
}

export function MessageStationDisplay({
  conversation,
  memberCount,
  messages,
  isLoadingMessages,
  totalUnread,
  currentUserId,
  isAdminOrOwner,
  convSearchOpen,
  convSearchQuery,
  onToggleConvSearch,
  onConvSearchChange,
  detailsOpen,
  onToggleDetails,
  onOpenMobileInbox,
  draftText,
  onDraftTextChange,
  composerRef,
  feedScrollRef,
  stagedAttachments,
  onStageFiles,
  onRemoveStagedAttachment,
  replyToMessage,
  onSetReplyToMessage,
  isSending,
  onSendMessage,
  onEditMessage,
  onDeleteMessage,
  onCreateTaskFromMessage,
  onDecideActionRequest,
  onNavigate,
  children,
}: MessageStationDisplayProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const filteredMessages = useMemo(() => {
    const q = convSearchQuery.trim().toLowerCase();
    if (!q) return messages;
    return messages.filter(
      (m) =>
        m.body.toLowerCase().includes(q) ||
        m.senderName.toLowerCase().includes(q) ||
        (m.attachments || []).some((a) => a.fileName.toLowerCase().includes(q))
    );
  }, [messages, convSearchQuery]);

  const groupedByDate = useMemo(() => {
    const groups: Array<{ label: string; items: StationMessage[] }> = [];
    for (const msg of filteredMessages) {
      const label = formatDateGroupHeader(msg.createdAt);
      const last = groups[groups.length - 1];
      if (!last || last.label !== label) {
        groups.push({ label, items: [msg] });
      } else {
        last.items.push(msg);
      }
    }
    return groups;
  }, [filteredMessages]);

  useEffect(() => {
    if (!convSearchQuery && feedScrollRef.current) {
      feedScrollRef.current.scrollTop = feedScrollRef.current.scrollHeight;
    }
  }, [conversation?.id, messages.length, convSearchQuery, feedScrollRef]);

  const subtitleText = useMemo(() => {
    if (!conversation) return "";
    if (conversation.type === "channel" || conversation.type === "group") {
      const count = memberCount ?? conversation.membersCount;
      return count
        ? `${count} member${count === 1 ? "" : "s"}`
        : conversation.subtitle || "Team channel";
    }
    return (
      conversation.subtitle ||
      (conversation.type === "case" ? "Student case thread" : "Direct message")
    );
  }, [conversation, memberCount]);

  const canSend = Boolean(draftText.trim() || stagedAttachments.length > 0);

  return (
    <div className="relative flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
      {/* Top Conversation Bar */}
      <header className="px-4 sm:px-5 pt-3.5 pb-2.5 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileInbox}
            className="min-[900px]:hidden vms-screen-btn !px-2.5 shrink-0"
            aria-label="Open inbox"
          >
            <Menu className="w-4 h-4" />
            <span className="text-xs">Inbox</span>
            {totalUnread > 0 && <span className="vms-unread-badge">{totalUnread}</span>}
          </button>

          <div className="min-w-0 select-text">
            <h2 className="text-lg sm:text-[21px] font-bold text-[#f6f3e8] leading-tight truncate">
              {conversation ? conversation.name : "Select a conversation"}
            </h2>
            {subtitleText && (
              <p className="text-xs sm:text-[13px] text-[#aeb9cf] truncate mt-0.5">
                {subtitleText}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleConvSearch}
            disabled={!conversation}
            aria-expanded={convSearchOpen}
            className={`vms-screen-btn ${convSearchOpen ? "vms-screen-btn-active" : ""}`}
            title="Search messages in this conversation"
          >
            <Search className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Search</span>
          </button>

          <button
            type="button"
            onClick={onToggleDetails}
            disabled={!conversation}
            aria-expanded={detailsOpen}
            className={`vms-screen-btn ${detailsOpen ? "vms-screen-btn-active" : ""}`}
            title="Open conversation details drawer"
          >
            <Info className="w-3.5 h-3.5 sm:hidden" />
            <span>Details</span>
          </button>
        </div>
      </header>

      {/* Collapsible In-Conversation Search Bar */}
      {convSearchOpen && conversation && (
        <div className="px-4 sm:px-5 py-2 bg-[#030b1e]/95 border-y border-[#3a5286]/45 flex items-center gap-2 shrink-0">
          <Search className="w-3.5 h-3.5 text-[#93c5fd] shrink-0" />
          <input
            type="text"
            autoFocus
            value={convSearchQuery}
            onChange={(e) => onConvSearchChange(e.target.value)}
            placeholder={`Search messages in ${conversation.name}...`}
            aria-label={`Search messages in ${conversation.name}`}
            className="flex-1 bg-transparent text-xs sm:text-sm text-[#f4f1e6] placeholder:text-[#7c90b6] focus:outline-none min-w-0"
          />
          {convSearchQuery && (
            <span className="text-[11px] text-[#9eb1d4] shrink-0">
              {filteredMessages.length} match{filteredMessages.length === 1 ? "" : "es"}
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              onConvSearchChange("");
              onToggleConvSearch();
            }}
            className="p-1 rounded text-[#9eb1d4] hover:text-white cursor-pointer"
            aria-label="Close conversation search"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Scrollable Message History */}
      <div ref={feedScrollRef} className="vms-feed-scroll select-text">
        {!conversation ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-6 py-12">
            <p className="text-base font-semibold text-[#ede9dc]">
              Select a conversation from the Inbox
            </p>
            <p className="text-xs text-[#90a3c6] mt-1 max-w-sm">
              Choose a team channel or direct message on the left faceplate, or click New message to start a thread.
            </p>
          </div>
        ) : isLoadingMessages ? (
          <div className="h-full flex items-center justify-center gap-2.5 text-[#a9b9d6] py-12">
            <Loader2 className="w-5 h-5 animate-spin text-[#93c5fd]" />
            <span className="text-sm">Loading conversation...</span>
          </div>
        ) : groupedByDate.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-6 py-12">
            <div className="vms-date-bar w-full max-w-md rounded mb-5">Today</div>
            <p className="text-sm font-semibold text-[#ede9dc]">
              {convSearchQuery
                ? `No messages matching "${convSearchQuery}"`
                : `No messages in ${conversation.name} yet`}
            </p>
            <p className="text-xs text-[#8ea2c8] mt-1">
              {convSearchQuery
                ? "Try another keyword or clear the search filter."
                : "Press Reply or type below to post the first message."}
            </p>
          </div>
        ) : (
          <div className="pb-3">
            {groupedByDate.map((group) => (
              <div key={group.label}>
                <div className="vms-date-bar">{group.label}</div>
                <div className="divide-y divide-[#2b3f6b]/55 px-4 sm:px-5">
                  {group.items.map((msg) => (
                    <MessageStationMessageRow
                      key={msg.id}
                      msg={msg}
                      currentUserId={currentUserId}
                      isAdminOrOwner={isAdminOrOwner}
                      onReply={onSetReplyToMessage}
                      onCreateTask={onCreateTaskFromMessage}
                      onEdit={onEditMessage}
                      onDelete={onDeleteMessage}
                      onDecideActionRequest={onDecideActionRequest}
                      onNavigate={onNavigate}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Anchored Bottom Composer Inside Monitor Screen */}
      <div className="shrink-0">
        {replyToMessage && (
          <div className="mx-3.5 px-3 py-1.5 rounded-t-md bg-[#0d1c3f] border border-b-0 border-[#4b6399]/50 flex items-center justify-between gap-2 text-xs text-[#c7d6f2]">
            <span className="truncate">
              Replying to <strong>{replyToMessage.senderName}</strong>: {replyToMessage.body}
            </span>
            <button
              type="button"
              onClick={() => onSetReplyToMessage(null)}
              className="text-[#9eb1d4] hover:text-white cursor-pointer shrink-0"
              aria-label="Cancel reply"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {stagedAttachments.length > 0 && (
          <div className="mx-3.5 mb-1 flex items-center gap-1.5 flex-wrap">
            {stagedAttachments.map((att, idx) => (
              <span
                key={`${att.fileName}-${idx}`}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#0c1a3c] border border-[#5a73a8]/55 text-xs text-[#e8ecf5]"
              >
                <FileText className="w-3.5 h-3.5 text-[#c4b5fd]" />
                <span className="max-w-[180px] truncate">{att.fileName}</span>
                <span className="text-[10px] text-[#9eb1d4]">({formatFileSize(att.fileSize)})</span>
                <button
                  type="button"
                  onClick={() => onRemoveStagedAttachment(idx)}
                  className="text-[#9eb1d4] hover:text-white cursor-pointer"
                  aria-label={`Remove ${att.fileName}`}
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        )}

        <div className="vms-composer-bar">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            onChange={(e) => {
              onStageFiles(e.target.files);
              e.target.value = "";
            }}
            className="hidden"
            aria-hidden="true"
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={!conversation}
            className="p-1.5 rounded text-[#d6dce8] hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0 disabled:opacity-40"
            title="Attach file to message"
            aria-label="Attach file"
          >
            <Paperclip className="w-4 h-4 -rotate-45" />
          </button>

          <span className="w-[1px] h-5 bg-[#4d6291]/55 shrink-0" aria-hidden="true" />

          <textarea
            ref={composerRef}
            rows={1}
            value={draftText}
            disabled={!conversation}
            onChange={(e) => onDraftTextChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                if (canSend && !isSending) onSendMessage();
              }
            }}
            placeholder={
              conversation ? `Message ${conversation.name}...` : "Select a conversation..."
            }
            aria-label={conversation ? `Message ${conversation.name}` : "Message composer"}
            className="flex-1 bg-transparent text-sm text-[#f4f1e6] placeholder:text-[#b2bdd3] focus:outline-none resize-none leading-snug py-1 max-h-24 min-w-0"
          />

          <button
            type="button"
            onClick={onSendMessage}
            disabled={!conversation || !canSend || isSending}
            className="vms-send-btn"
          >
            {isSending ? "Sending..." : "Send"}
          </button>
        </div>
      </div>

      {/* Slide-Over Details Drawer Mounted Inside Monitor */}
      {children}
    </div>
  );
}
