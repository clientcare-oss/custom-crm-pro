import React, { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Info, Loader2, Search, Send, X } from "lucide-react";
import { toast } from "sonner";
import ScopedErrorBoundary from "@/components/ScopedErrorBoundary";
import { broadcastPageId } from "@/lib/pageIdRegistry";
import { trpc } from "@/lib/trpc";
import {
  COMMUNICATION_COPY,
  formatUnreadLabel,
  groupTimelineChronologically,
  mergeUnifiedTimeline,
  MESSAGE_FILTER_LABELS,
  REPLY_CHANNEL_LABELS,
  resolveChannelIconAsset,
  type CommunicationAttachment,
  type CommunicationChannel,
  type CommunicationFilterType,
  type CommunicationTimelineItem,
  type DirectPortalMessageInput,
} from "./communication/communicationHelpers";
import { CommunicationMessageFeed } from "./communication/CommunicationMessageFeed";
import { CallDetailModal } from "./communication/CallDetailModal";
import {
  CommunicationInfoModal,
  EmailDetailModal,
  NewMessageModal,
} from "./communication/CommunicationModals";
import "@/styles/portalCommunication.css";

interface StudentRef {
  id: number;
  firstName?: string;
  lastName?: string;
  fullName?: string;
  gradeLevel?: string;
  parentContactId?: number | null;
}

export interface PortalCommunicationTabProps {
  effectiveStudent?: StudentRef | null;
  portalUser?: { contactId?: number; name?: string; email?: string | null } | null;
  user?: { id?: number | string; name?: string; primaryEmailAddress?: { emailAddress?: string } } | null;
  portalStudents?: StudentRef[];
  selectedStudentId?: number | null;
  onSelectStudent?: (studentId: number | null) => void;
  onNavigateTab?: (tab: string) => void;
  onOpenScheduler?: () => void;
  messages?: DirectPortalMessageInput[];
  currentUserId?: number;
  onSendMessage?: (content: string) => void;
}

export function PortalCommunicationTab({
  effectiveStudent,
  portalUser,
  user,
  portalStudents = [],
  selectedStudentId,
  onSelectStudent,
  onNavigateTab,
  onOpenScheduler,
  messages = [],
  currentUserId,
}: PortalCommunicationTabProps) {
  const [filterType, setFilterType] = useState<CommunicationFilterType>("all");
  const [filterStudentId, setFilterStudentId] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [isSearchOpen, setIsSearchOpen] = useState(false);

  const [replyChannel, setReplyChannel] = useState<CommunicationChannel>("sms");
  const [replyDraft, setReplyDraft] = useState("");

  const [showNewMessageModal, setShowNewMessageModal] = useState(false);
  const [showInfoModal, setShowInfoModal] = useState(false);
  const [selectedEmail, setSelectedEmail] = useState<CommunicationTimelineItem | null>(null);
  const [selectedCall, setSelectedCall] = useState<CommunicationTimelineItem | null>(null);

  const [composerType, setComposerType] = useState<CommunicationChannel>("email");
  const [composerStudentId, setComposerStudentId] = useState<number | null>(selectedStudentId ?? null);
  const [composerSubject, setComposerSubject] = useState("");
  const [composerBody, setComposerBody] = useState("");

  const [callbackPhone, setCallbackPhone] = useState("");
  const [callbackTime, setCallbackTime] = useState("Morning (9am - 12pm)");
  const [callbackNote, setCallbackNote] = useState("");

  const feedContainerRef = useRef<HTMLDivElement>(null);
  const replyInputRef = useRef<HTMLInputElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    broadcastPageId({ id: "PG-023-COM", name: "Communication", category: "Portal" });
  }, []);

  useEffect(() => {
    if (isSearchOpen) searchInputRef.current?.focus();
  }, [isSearchOpen]);

  const utils = trpc.useUtils();
  const parentContactId = portalUser?.contactId ?? effectiveStudent?.parentContactId ?? undefined;

  const { data: feedData, isLoading, isError, refetch } = trpc.portal.getCommunicationFeed.useQuery(
    {
      studentContactId: filterStudentId,
      filterType,
      searchQuery: searchQuery.trim() || undefined,
      parentContactId: typeof parentContactId === "number" ? parentContactId : undefined,
    },
    { refetchInterval: 60000, refetchIntervalInBackground: false }
  );

  const sendMutation = trpc.portal.sendCommunication.useMutation({
    onSuccess: (_res, vars) => {
      const label =
        vars.type === "email"
          ? "Email sent to Waypoint."
          : vars.type === "portal_message"
            ? "Portal message sent to Waypoint."
            : "Text (SMS) sent to Waypoint.";
      toast.success(label);
      setShowNewMessageModal(false);
      setComposerSubject("");
      setComposerBody("");
      setReplyDraft("");
      void utils.portal.getCommunicationFeed.invalidate();
      void utils.messages.list.invalidate();
    },
    onError: (err) => toast.error(err.message || "Unable to send message right now."),
  });

  const callbackMutation = trpc.portal.requestCallback.useMutation({
    onSuccess: (res) => {
      toast.success(res.message);
      setCallbackNote("");
      setShowInfoModal(false);
      void utils.portal.getCommunicationFeed.invalidate();
    },
    onError: (err) => toast.error(err.message || "Unable to submit callback request."),
  });

  const markReadMutation = trpc.portal.markCommunicationRead.useMutation({
    onSuccess: () => void utils.portal.getCommunicationFeed.invalidate(),
  });

  const primaryContact = feedData?.primaryContact || {
    id: 0,
    name: portalUser?.name || user?.name || "Family Account",
    email: portalUser?.email || user?.primaryEmailAddress?.emailAddress || null,
    phone: null,
  };

  const studentList = useMemo(() => {
    const source = feedData?.students?.length
      ? feedData.students
      : portalStudents.length
        ? portalStudents
        : effectiveStudent?.id
          ? [effectiveStudent]
          : [];
    return source.map((s) => ({
      id: s.id,
      fullName: s.fullName || `${s.firstName || ""} ${s.lastName || ""}`.trim(),
    }));
  }, [feedData?.students, portalStudents, effectiveStudent]);

  const channels = feedData?.channels || { emailConnected: true, smsConnected: true, primaryPhone: null };
  const timeline = useMemo(
    () =>
      mergeUnifiedTimeline((feedData?.timeline || []) as CommunicationTimelineItem[], messages, {
        currentUserId,
        parentName: primaryContact.name,
        filterType,
        searchQuery,
      }),
    [feedData?.timeline, messages, currentUserId, primaryContact.name, filterType, searchQuery]
  );
  const recentAttachments = (feedData?.recentAttachments || []) as CommunicationAttachment[];
  const unreadCount = Math.max(
    feedData?.totalUnreadCount || 0,
    timeline.filter((item) => !item.isRead).length
  );
  const groupedTimeline = useMemo(() => groupTimelineChronologically(timeline), [timeline]);

  useEffect(() => {
    const el = feedContainerRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [timeline.length]);

  const resolvedParentId =
    typeof primaryContact.id === "number" && primaryContact.id > 0
      ? primaryContact.id
      : typeof parentContactId === "number"
        ? parentContactId
        : undefined;

  const handleOpenBubble = (item: CommunicationTimelineItem) => {
    if (!item.isRead) markReadMutation.mutate({ id: item.id });
    if (item.type === "email") setSelectedEmail(item);
    else if (item.type === "call") setSelectedCall(item);
  };

  const handleQuickReplySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = replyDraft.trim();
    if (!trimmed) { replyInputRef.current?.focus(); return; }
    if (sendMutation.isPending) return;
    sendMutation.mutate({
      type: replyChannel,
      studentContactId: filterStudentId ?? effectiveStudent?.id ?? null,
      subject: replyChannel === "email" ? "Reply from Waypoint Client Portal" : undefined,
      body: trimmed,
      parentContactId: resolvedParentId,
    });
  };

  const handleNewMessageSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = composerBody.trim();
    if (!trimmed || sendMutation.isPending) return;
    sendMutation.mutate({
      type: composerType,
      studentContactId: composerStudentId,
      subject: composerType === "email" ? composerSubject.trim() || "Message from Waypoint Client Portal" : undefined,
      body: trimmed,
      parentContactId: resolvedParentId,
    });
  };

  const handleCallbackSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    callbackMutation.mutate({
      phone: callbackPhone.trim() || primaryContact.phone || undefined,
      preferredTime: callbackTime,
      note: callbackNote.trim() || undefined,
      studentContactId: filterStudentId || studentList[0]?.id || undefined,
      parentContactId: resolvedParentId,
    });
  };

  return (
    <ScopedErrorBoundary moduleName="Communication">
      <div className="adm-com-page" data-testid="portal-communication-page">
        <div className="adm-com-stage">
          <header className="adm-com-header-row">
            <div className="adm-com-title-block">
              <div className="adm-com-title-wrap">
                <h1 className="adm-com-title">{COMMUNICATION_COPY.title}</h1>
                <span className="adm-com-title-rule" aria-hidden="true" />
              </div>
              <p className="adm-com-subtitle">{COMMUNICATION_COPY.subtitle}</p>
            </div>

            <button
              type="button"
              onClick={() => setShowNewMessageModal(true)}
              className="adm-com-gold-btn"
              data-testid="comm-new-message-btn"
            >
              <Send className="w-4 h-4" strokeWidth={2} />
              <span>{COMMUNICATION_COPY.newMessageLabel}</span>
            </button>
          </header>

          <div className="adm-com-toolbar">
            <div className="adm-com-toolbar-left">
              <div className="adm-com-select-wrap">
                <select
                  aria-label="Filter by student"
                  value={filterStudentId ?? ""}
                  onChange={(e) => {
                    const nextVal = e.target.value ? parseInt(e.target.value, 10) : null;
                    setFilterStudentId(nextVal);
                    onSelectStudent?.(nextVal);
                  }}
                  className="adm-com-select"
                  data-testid="comm-student-filter"
                >
                  <option value="">{COMMUNICATION_COPY.allStudentsLabel}</option>
                  {studentList.map((stu) => (
                    <option key={stu.id} value={stu.id}>
                      {stu.fullName}
                    </option>
                  ))}
                </select>
                <ChevronDown className="adm-com-select-chevron" />
              </div>

              <div className="adm-com-select-wrap">
                <select
                  aria-label="Filter by message type"
                  value={filterType}
                  onChange={(e) => setFilterType(e.target.value as CommunicationFilterType)}
                  className="adm-com-select"
                  data-testid="comm-type-filter"
                >
                  {(Object.keys(MESSAGE_FILTER_LABELS) as CommunicationFilterType[]).map((key) => (
                    <option key={key} value={key}>
                      {MESSAGE_FILTER_LABELS[key]}
                    </option>
                  ))}
                </select>
                <ChevronDown className="adm-com-select-chevron" />
              </div>

              <button
                type="button"
                onClick={() => setFilterType(filterType === "unread" ? "all" : "unread")}
                className={`adm-com-unread-pill${filterType === "unread" ? " is-active" : ""}`}
                data-testid="comm-unread-toggle"
              >
                <span className={`adm-com-unread-dot${unreadCount === 0 ? " is-zero" : ""}`} />
                <span>{formatUnreadLabel(unreadCount)}</span>
              </button>
            </div>

            <div className="adm-com-toolbar-right">
              {isSearchOpen && (
                <div className="adm-com-search-inline">
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search messages..."
                    className="adm-com-search-input"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      aria-label="Clear search"
                      className="absolute right-2 text-[#9EB2C8] hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={() => setIsSearchOpen((prev) => !prev)}
                className={`adm-com-icon-btn${isSearchOpen || searchQuery ? " is-active" : ""}`}
                aria-label="Search messages"
                title="Search messages"
              >
                <Search className="w-[18px] h-[18px]" strokeWidth={1.9} />
              </button>

              <button
                type="button"
                onClick={() => {
                  setCallbackPhone(primaryContact.phone || "");
                  setShowInfoModal(true);
                }}
                className="adm-com-icon-btn"
                aria-label="Communication info"
                title="Communication info & callback"
              >
                <Info className="w-[18px] h-[18px]" strokeWidth={1.8} />
              </button>
            </div>
          </div>

          <CommunicationMessageFeed
            feedContainerRef={feedContainerRef}
            isLoading={isLoading}
            isError={isError}
            searchQuery={searchQuery}
            groupedTimeline={groupedTimeline}
            onRetry={() => void refetch()}
            onOpenBubble={handleOpenBubble}
            onOpenTasks={onNavigateTab ? () => onNavigateTab("tasks") : undefined}
          />

          <form onSubmit={handleQuickReplySubmit} className="adm-com-dock" data-testid="comm-reply-dock">
            <div className="adm-com-channel-btn" data-testid="comm-channel-toggle">
              <img
                src={resolveChannelIconAsset(replyChannel)}
                alt=""
                aria-hidden="true"
                className="adm-com-channel-icon"
                draggable={false}
              />
              <select
                aria-label="Reply channel"
                value={replyChannel}
                onChange={(e) => setReplyChannel(e.target.value as CommunicationChannel)}
                className="adm-com-channel-select"
                data-testid="comm-channel-select"
              >
                {(Object.keys(REPLY_CHANNEL_LABELS) as CommunicationChannel[]).map((ch) => (
                  <option key={ch} value={ch}>
                    {REPLY_CHANNEL_LABELS[ch]}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-[#C5D5E8] pointer-events-none shrink-0" />
            </div>

            <span className="adm-com-dock-pipe" aria-hidden="true" />

            <input
              ref={replyInputRef}
              type="text"
              value={replyDraft}
              onChange={(e) => setReplyDraft(e.target.value)}
              placeholder={COMMUNICATION_COPY.replyPlaceholder}
              className="adm-com-reply-input"
              aria-label="Write a reply"
              data-testid="comm-reply-input"
            />

            <button
              type="submit"
              disabled={sendMutation.isPending}
              className="adm-com-gold-btn is-send"
              data-testid="comm-reply-send-btn"
            >
              {sendMutation.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <span>{COMMUNICATION_COPY.sendLabel}</span>
              )}
            </button>
          </form>
        </div>

        <NewMessageModal
          isOpen={showNewMessageModal}
          onOpenChange={setShowNewMessageModal}
          composerType={composerType}
          onChangeComposerType={setComposerType}
          studentList={studentList}
          composerStudentId={composerStudentId}
          onChangeStudentId={setComposerStudentId}
          composerSubject={composerSubject}
          onChangeSubject={setComposerSubject}
          composerBody={composerBody}
          onChangeBody={setComposerBody}
          isSending={sendMutation.isPending}
          onSubmit={handleNewMessageSubmit}
        />

        <EmailDetailModal
          email={selectedEmail}
          onClose={() => setSelectedEmail(null)}
          onReply={(email) => {
            setSelectedEmail(null);
            setComposerType("email");
            setComposerSubject(email.subject ? `Re: ${email.subject}` : "Re: Waypoint Advocates");
            setComposerStudentId(email.studentId ?? null);
            setShowNewMessageModal(true);
          }}
        />

        <CallDetailModal
          call={selectedCall}
          onClose={() => setSelectedCall(null)}
          onFollowUp={(call) => {
            setSelectedCall(null);
            setComposerType("portal_message");
            setComposerStudentId(call.studentId ?? null);
            setShowNewMessageModal(true);
          }}
          onOpenTasks={onNavigateTab ? () => onNavigateTab("tasks") : undefined}
        />

        <CommunicationInfoModal
          isOpen={showInfoModal}
          onOpenChange={setShowInfoModal}
          primaryContact={primaryContact}
          channels={channels}
          recentAttachments={recentAttachments}
          callbackPhone={callbackPhone}
          onChangeCallbackPhone={setCallbackPhone}
          callbackTime={callbackTime}
          onChangeCallbackTime={setCallbackTime}
          callbackNote={callbackNote}
          onChangeCallbackNote={setCallbackNote}
          isSubmittingCallback={callbackMutation.isPending}
          onSubmitCallback={handleCallbackSubmit}
          onOpenScheduler={
            onOpenScheduler || (onNavigateTab ? () => onNavigateTab("appointments") : undefined)
          }
          onOpenVault={onNavigateTab ? () => onNavigateTab("smart-docs") : undefined}
        />
      </div>
    </ScopedErrorBoundary>
  );
}

export default PortalCommunicationTab;
