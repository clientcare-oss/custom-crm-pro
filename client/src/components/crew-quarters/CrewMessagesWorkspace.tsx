import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { uploadImageFile } from "@/components/braindump/uploadImage";
import ActionRequestModal from "./ActionRequestModal";
import MessageToTaskModal from "./MessageToTaskModal";
import { MessageStationFaceplate } from "./MessageStationFaceplate";
import { MessageStationDisplay } from "./MessageStationDisplay";
import { MessageStationHardwareDeck } from "./MessageStationHardwareDeck";
import { MessageStationDetailsDrawer } from "./MessageStationDetailsDrawer";
import { NewConversationModal } from "./NewConversationModal";
import type {
  StagedAttachment,
  StationConversation,
  StationLinkedContext,
  StationMessage,
} from "./messageStationTypes";
import "@/styles/vintageMessageStation.css";

interface CrewMessagesWorkspaceProps {
  initialConversationId?: number | null;
  onGoBack?: () => void;
}

export default function CrewMessagesWorkspace({
  initialConversationId = null,
  onGoBack,
}: CrewMessagesWorkspaceProps) {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const utils = trpc.useUtils();

  const currentUserId = typeof user?.id === "number" ? user.id : Number(user?.id) || 1;
  const isAdminOrOwner = Boolean(user && (user.role === "admin" || currentUserId === 1));

  // UI & Filter State
  const [activeConversationId, setActiveConversationId] = useState<number | null>(
    initialConversationId ?? null
  );
  const [filterMode, setFilterMode] = useState<"all" | "unread">("all");
  const [inboxSearch, setInboxSearch] = useState("");
  const [convSearchOpen, setConvSearchOpen] = useState(false);
  const [convSearchQuery, setConvSearchQuery] = useState("");
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [mobileInboxOpen, setMobileInboxOpen] = useState(false);
  const [isNarrowViewport, setIsNarrowViewport] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth < 900 : false
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(max-width: 899px)");
    const onChange = () => setIsNarrowViewport(mq.matches);
    onChange();
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  // Composer & Voice Dictation State
  const [draftText, setDraftText] = useState("");
  const [stagedAttachments, setStagedAttachments] = useState<StagedAttachment[]>([]);
  const [replyToMessage, setReplyToMessage] = useState<StationMessage | null>(null);
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [isTranscribingVoice, setIsTranscribingVoice] = useState(false);

  // Modals
  const [newMessageModalOpen, setNewMessageModalOpen] = useState(false);
  const [showActionModal, setShowActionModal] = useState(false);
  const [taskModalMessage, setTaskModalMessage] = useState<{
    id: number;
    body: string;
    senderName?: string | null;
  } | null>(null);

  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const feedScrollRef = useRef<HTMLDivElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const markedReadKeyRef = useRef<string>("");

  // Real Live CRM Queries
  const { data: conversationsData } = trpc.crewMessages.listConversations.useQuery(undefined, {
    enabled: Boolean(user && user.role !== "client"),
    refetchInterval: 15000,
  });

  const { data: employees = [] } = trpc.crewMessages.listEmployees.useQuery(undefined, {
    enabled: Boolean(user && user.role !== "client"),
  });

  const { data: contactsList = [] } = trpc.contacts.list.useQuery(undefined, {
    enabled: Boolean(user && user.role !== "client"),
  });

  const { teamsAll, directMessagesAll, allConversations, totalUnread } = useMemo(() => {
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
        membersCount: Array.isArray(g.members) ? g.members.length : Number(g.membersCount || 0) || undefined,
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
    const unreadSum = all.reduce((acc, c) => acc + (c.unreadCount || 0), 0);

    return {
      teamsAll: teamsCombined,
      directMessagesAll: dms,
      allConversations: all,
      totalUnread: unreadSum,
    };
  }, [conversationsData]);

  // Apply All/Unread + Inbox Search filters
  const { filteredTeams, filteredDms, filteredOrdered } = useMemo(() => {
    const q = inboxSearch.trim().toLowerCase();
    const matches = (c: StationConversation) => {
      if (filterMode === "unread" && c.unreadCount <= 0) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        (c.subtitle || "").toLowerCase().includes(q) ||
        (c.lastMessageBody || "").toLowerCase().includes(q)
      );
    };
    const fTeams = teamsAll.filter(matches);
    const fDms = directMessagesAll.filter(matches);
    return {
      filteredTeams: fTeams,
      filteredDms: fDms,
      filteredOrdered: [...fTeams, ...fDms],
    };
  }, [teamsAll, directMessagesAll, filterMode, inboxSearch]);

  // Sync initialConversationId prop or auto-select first available conversation
  useEffect(() => {
    if (initialConversationId && allConversations.some((c) => c.id === initialConversationId)) {
      setActiveConversationId(initialConversationId);
      return;
    }
    if (activeConversationId === null && allConversations.length > 0) {
      setActiveConversationId(allConversations[0].id);
    }
  }, [initialConversationId, allConversations, activeConversationId]);

  const activeConversation = useMemo(
    () => allConversations.find((c) => c.id === activeConversationId) ?? null,
    [allConversations, activeConversationId]
  );

  const { data: rawMessages = [], isLoading: isLoadingMessages } =
    trpc.crewMessages.getMessages.useQuery(
      { conversationId: activeConversationId ?? 0, limit: 100 },
      {
        enabled: Boolean(activeConversationId),
        refetchInterval: 10000,
      }
    );

  const { data: linkedContext } = trpc.crewMessages.getLinkedContext.useQuery(
    { conversationId: activeConversationId ?? 0 },
    { enabled: Boolean(activeConversationId) }
  );

  const messages = rawMessages as StationMessage[];

  // Live Mutations
  const markReadMutation = trpc.crewMessages.markRead.useMutation({
    onSuccess: () => {
      utils.crewMessages.listConversations.invalidate();
      utils.crewMessages.getOverviewStats.invalidate();
    },
  });

  const sendMutation = trpc.crewMessages.sendMessage.useMutation({
    onSuccess: () => {
      setDraftText("");
      setStagedAttachments([]);
      setReplyToMessage(null);
      utils.crewMessages.getMessages.invalidate();
      utils.crewMessages.listConversations.invalidate();
      utils.crewMessages.getLinkedContext.invalidate();
      utils.crewMessages.getOverviewStats.invalidate();
    },
    onError: (err) => toast.error(err.message || "Failed to send message"),
  });

  const editMutation = trpc.crewMessages.editMessage.useMutation({
    onSuccess: () => {
      toast.success("Message updated");
      utils.crewMessages.getMessages.invalidate();
      utils.crewMessages.listConversations.invalidate();
    },
    onError: (err) => toast.error(err.message || "Could not edit message"),
  });

  const deleteMutation = trpc.crewMessages.deleteMessage.useMutation({
    onSuccess: () => {
      toast.success("Message removed");
      utils.crewMessages.getMessages.invalidate();
      utils.crewMessages.listConversations.invalidate();
    },
    onError: (err) => toast.error(err.message || "Could not delete message"),
  });

  const decideActionMutation = trpc.crewMessages.decideActionRequest.useMutation({
    onSuccess: () => {
      toast.success("Decision recorded");
      utils.crewMessages.getMessages.invalidate();
      utils.crewMessages.getOverviewStats.invalidate();
    },
    onError: (err) => toast.error(err.message || "Could not record decision"),
  });

  const transcribeMutation = trpc.voice.transcribe.useMutation({
    onSuccess: (data) => {
      if (data.text) {
        setDraftText((prev) => (prev ? `${prev} ${data.text}` : data.text));
        composerRef.current?.focus();
      }
      setIsTranscribingVoice(false);
      setIsRecordingVoice(false);
    },
    onError: (err) => {
      toast.error(`Voice transcription failed: ${err.message}`);
      setIsTranscribingVoice(false);
      setIsRecordingVoice(false);
    },
  });

  // Mark active conversation as read once messages load if it has unread items
  useEffect(() => {
    if (!activeConversation || activeConversation.unreadCount <= 0) return;
    const latestId = messages.length > 0 ? messages[messages.length - 1].id : undefined;
    const readKey = `${activeConversation.id}:${latestId ?? "open"}`;
    if (markedReadKeyRef.current === readKey) return;
    markedReadKeyRef.current = readKey;
    markReadMutation.mutate({ conversationId: activeConversation.id, messageId: latestId });
  }, [activeConversation, messages]); // eslint-disable-line react-hooks/exhaustive-deps

  // Hardware Prev / Next navigation in current filtered inbox order
  const currentFilteredIndex = useMemo(
    () => filteredOrdered.findIndex((c) => c.id === activeConversationId),
    [filteredOrdered, activeConversationId]
  );

  const canPrev = filteredOrdered.length > 1 && (currentFilteredIndex > 0 || currentFilteredIndex === -1);
  const canNext =
    filteredOrdered.length > 1 &&
    (currentFilteredIndex === -1 || currentFilteredIndex < filteredOrdered.length - 1);

  const handleSelectConversation = useCallback((conv: StationConversation) => {
    setActiveConversationId(conv.id);
    setConvSearchOpen(false);
    setConvSearchQuery("");
    setReplyToMessage(null);
  }, []);

  const handlePrev = useCallback(() => {
    if (filteredOrdered.length === 0) return;
    const nextIdx = currentFilteredIndex > 0 ? currentFilteredIndex - 1 : 0;
    handleSelectConversation(filteredOrdered[nextIdx]);
  }, [filteredOrdered, currentFilteredIndex, handleSelectConversation]);

  const handleNext = useCallback(() => {
    if (filteredOrdered.length === 0) return;
    const nextIdx =
      currentFilteredIndex === -1
        ? 0
        : Math.min(filteredOrdered.length - 1, currentFilteredIndex + 1);
    handleSelectConversation(filteredOrdered[nextIdx]);
  }, [filteredOrdered, currentFilteredIndex, handleSelectConversation]);

  const handleReplyKey = useCallback(() => {
    composerRef.current?.focus();
    if (feedScrollRef.current) {
      feedScrollRef.current.scrollTo({ top: feedScrollRef.current.scrollHeight, behavior: "smooth" });
    }
  }, []);

  const handleSendMessage = useCallback(() => {
    if (!activeConversationId) return;
    const trimmed = draftText.trim();
    if (!trimmed && stagedAttachments.length === 0) return;

    const bodyText =
      trimmed ||
      `Shared ${stagedAttachments.length === 1 ? stagedAttachments[0].fileName : `${stagedAttachments.length} files`}`;

    sendMutation.mutate({
      conversationId: activeConversationId,
      body: bodyText,
      messageType: stagedAttachments.length > 0 ? "attachment" : "text",
      replyToMessageId: replyToMessage?.id,
      attachments: stagedAttachments.length > 0 ? stagedAttachments : undefined,
    });
  }, [activeConversationId, draftText, stagedAttachments, replyToMessage, sendMutation]);

  const handleStageFiles = useCallback(async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const added: StagedAttachment[] = [];
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      let uploadedUrl: string | undefined;
      if (f.type.startsWith("image/")) {
        try {
          uploadedUrl = await uploadImageFile(f);
        } catch {
          uploadedUrl = undefined;
        }
      }
      added.push({
        fileName: f.name,
        mimeType: f.type || "application/octet-stream",
        fileSize: f.size,
        r2Key: uploadedUrl,
      });
    }
    setStagedAttachments((prev) => [...prev, ...added]);
    composerRef.current?.focus();
  }, []);

  const handleToggleVoiceMic = useCallback(async () => {
    if (isRecordingVoice) {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        mediaRecorderRef.current.stop();
      }
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: "audio/webm" });
        if (blob.size === 0) {
          setIsRecordingVoice(false);
          return;
        }
        setIsTranscribingVoice(true);
        const ab = await blob.arrayBuffer();
        const base64 = btoa(
          new Uint8Array(ab).reduce((acc, b) => acc + String.fromCharCode(b), "")
        );
        transcribeMutation.mutate({ audioBase64: base64, mimeType: "audio/webm" });
      };
      recorder.start(250);
      setIsRecordingVoice(true);
    } catch {
      toast.error("Microphone access denied or unavailable.");
      setIsRecordingVoice(false);
    }
  }, [isRecordingVoice, transcribeMutation]);

  // Close mobile inbox drawer on Escape
  useEffect(() => {
    if (!mobileInboxOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileInboxOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileInboxOpen]);

  const students = useMemo(
    () => (contactsList as any[]).filter((c) => c.jobTitle === "Student" || !c.parentContactId),
    [contactsList]
  );

  const canSendNow = Boolean(activeConversation && (draftText.trim() || stagedAttachments.length > 0));
  const resolvedMemberCount =
    (linkedContext as StationLinkedContext | null | undefined)?.members?.length ??
    activeConversation?.membersCount ??
    null;

  const displayElement = (
    <MessageStationDisplay
      conversation={activeConversation}
      memberCount={resolvedMemberCount}
      messages={messages}
      isLoadingMessages={isLoadingMessages}
      totalUnread={totalUnread}
      currentUserId={currentUserId}
      isAdminOrOwner={isAdminOrOwner}
      convSearchOpen={convSearchOpen}
      convSearchQuery={convSearchQuery}
      onToggleConvSearch={() => {
        setConvSearchOpen((v) => {
          if (v) setConvSearchQuery("");
          return !v;
        });
      }}
      onConvSearchChange={setConvSearchQuery}
      detailsOpen={detailsOpen}
      onToggleDetails={() => setDetailsOpen((v) => !v)}
      onOpenMobileInbox={() => setMobileInboxOpen(true)}
      draftText={draftText}
      onDraftTextChange={setDraftText}
      composerRef={composerRef}
      feedScrollRef={feedScrollRef}
      stagedAttachments={stagedAttachments}
      onStageFiles={handleStageFiles}
      onRemoveStagedAttachment={(idx) =>
        setStagedAttachments((prev) => prev.filter((_, i) => i !== idx))
      }
      replyToMessage={replyToMessage}
      onSetReplyToMessage={setReplyToMessage}
      isSending={sendMutation.isPending}
      onSendMessage={handleSendMessage}
      onEditMessage={async (messageId, body) => {
        await editMutation.mutateAsync({ messageId, body });
      }}
      onDeleteMessage={(messageId) => deleteMutation.mutate({ messageId })}
      onCreateTaskFromMessage={(msg) =>
        setTaskModalMessage({ id: msg.id, body: msg.body, senderName: msg.senderName })
      }
      onDecideActionRequest={(actionRequestId, decision) =>
        decideActionMutation.mutate({ actionRequestId, decision })
      }
      onNavigate={setLocation}
    >
      <MessageStationDetailsDrawer
        open={detailsOpen}
        onClose={() => setDetailsOpen(false)}
        conversation={activeConversation}
        linkedContext={linkedContext as StationLinkedContext | null | undefined}
        messages={messages}
        onCreateTaskFromThread={() => {
          const target = messages[messages.length - 1];
          if (!target) {
            toast.info("Send a message first to link a task to this conversation.");
            return;
          }
          setTaskModalMessage({
            id: target.id,
            body: target.body,
            senderName: target.senderName,
          });
        }}
        onOpenActionRequest={() => setShowActionModal(true)}
        onNavigate={setLocation}
      />
    </MessageStationDisplay>
  );

  return (
    <div className="vms-shell antialiased">
      {!isNarrowViewport ? (
        /* ── DESKTOP (>= 900px): Photorealistic Blank Widescreen Hardware Chassis ── */
        <div className="vms-desktop-stage">
          <img
            src="/images/crew-messages/vintage-station-chassis.jpg"
            alt="Waypoint Vintage Widescreen Message Station chassis"
            className="vms-chassis-bg"
            draggable={false}
          />

          <MessageStationFaceplate
            mode="chassis-overlay"
            teams={filteredTeams}
            directMessages={filteredDms}
            activeConversationId={activeConversationId}
            totalUnread={totalUnread}
            filterMode={filterMode}
            onFilterModeChange={setFilterMode}
            inboxSearch={inboxSearch}
            onInboxSearchChange={setInboxSearch}
            onSelectConversation={handleSelectConversation}
            onNewMessageClick={() => setNewMessageModalOpen(true)}
            onGoBack={onGoBack}
          />

          <div className="vms-slot-display">{displayElement}</div>

          <MessageStationHardwareDeck
            mode="chassis-overlay"
            hasUnread={totalUnread > 0}
            canPrev={canPrev}
            canNext={canNext}
            canSend={canSendNow}
            isSending={sendMutation.isPending}
            isRecordingVoice={isRecordingVoice}
            isTranscribingVoice={isTranscribingVoice}
            onPrev={handlePrev}
            onNext={handleNext}
            onReply={handleReplyKey}
            onEnterSend={handleSendMessage}
            onToggleVoiceMic={handleToggleVoiceMic}
          />
        </div>
      ) : (
        /* ── MOBILE / NARROW (< 900px): Responsive Display + Slide-Over Inbox Drawer ── */
        <div className="vms-mobile-shell">
          <div className="vms-mobile-monitor">{displayElement}</div>
          <MessageStationHardwareDeck
            mode="mobile"
            hasUnread={totalUnread > 0}
            canPrev={canPrev}
            canNext={canNext}
            canSend={canSendNow}
            isSending={sendMutation.isPending}
            isRecordingVoice={isRecordingVoice}
            isTranscribingVoice={isTranscribingVoice}
            onPrev={handlePrev}
            onNext={handleNext}
            onReply={handleReplyKey}
            onEnterSend={handleSendMessage}
            onToggleVoiceMic={handleToggleVoiceMic}
          />
        </div>
      )}

      {/* Mobile / Narrow-Width Slide-Over Inbox Drawer */}
      {mobileInboxOpen && (
        <div className="fixed inset-0 z-50 flex min-[900px]:hidden">
          <div
            onClick={() => setMobileInboxOpen(false)}
            className="absolute inset-0 bg-[#000412]/75 backdrop-blur-[2px]"
            aria-hidden="true"
          />
          <div className="relative z-10 w-[min(300px,86vw)] h-full bg-[#020920] border-r border-[#4a649e]/45 shadow-2xl">
            <MessageStationFaceplate
              mode="drawer"
              teams={filteredTeams}
              directMessages={filteredDms}
              activeConversationId={activeConversationId}
              totalUnread={totalUnread}
              filterMode={filterMode}
              onFilterModeChange={setFilterMode}
              inboxSearch={inboxSearch}
              onInboxSearchChange={setInboxSearch}
              onSelectConversation={handleSelectConversation}
              onNewMessageClick={() => setNewMessageModalOpen(true)}
              onGoBack={onGoBack}
              onCloseDrawer={() => setMobileInboxOpen(false)}
            />
          </div>
        </div>
      )}

      {/* Live Modals */}
      <NewConversationModal
        open={newMessageModalOpen}
        onOpenChange={setNewMessageModalOpen}
        employees={employees as any[]}
        students={students}
        currentUserId={currentUserId}
        onConversationOpened={(convId) => {
          setFilterMode("all");
          setInboxSearch("");
          setActiveConversationId(convId);
        }}
      />

      {activeConversation && (
        <ActionRequestModal
          open={showActionModal}
          onOpenChange={setShowActionModal}
          conversationId={activeConversation.id}
          partnerUserId={activeConversation.partnerUserId}
          linkedStudentId={activeConversation.linkedStudentId ?? undefined}
        />
      )}

      <MessageToTaskModal
        open={Boolean(taskModalMessage)}
        onOpenChange={(open) => {
          if (!open) setTaskModalMessage(null);
        }}
        message={taskModalMessage}
        linkedStudentId={activeConversation?.linkedStudentId ?? undefined}
      />
    </div>
  );
}
