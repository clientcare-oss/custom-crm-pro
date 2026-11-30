import React, { useEffect } from "react";
import {
  CheckSquare,
  Download,
  ExternalLink,
  FileText,
  GraduationCap,
  Plus,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  formatFileSize,
  getNaturalAvatarBg,
  type StationAttachment,
  type StationConversation,
  type StationLinkedContext,
  type StationMessage,
} from "./messageStationTypes";

interface MessageStationDetailsDrawerProps {
  open: boolean;
  onClose: () => void;
  conversation: StationConversation | null;
  linkedContext: StationLinkedContext | null | undefined;
  messages: StationMessage[];
  onCreateTaskFromThread: () => void;
  onOpenActionRequest: () => void;
  onNavigate: (path: string) => void;
}

export function MessageStationDetailsDrawer({
  open,
  onClose,
  conversation,
  linkedContext,
  messages,
  onCreateTaskFromThread,
  onOpenActionRequest,
  onNavigate,
}: MessageStationDetailsDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open || !conversation) return null;

  const sharedAttachments: Array<StationAttachment & { senderName: string }> = [];
  const linkedTasks: Array<{ id: string; title: string; status?: string }> = [];

  for (const m of messages) {
    for (const att of m.attachments || []) {
      sharedAttachments.push({ ...att, senderName: m.senderName });
    }
    for (const link of m.links || []) {
      if (link.recordType === "task") {
        linkedTasks.push({
          id: link.recordId,
          title: link.parsedMetadata?.title || `Task #${link.recordId}`,
          status: link.parsedMetadata?.status,
        });
      }
    }
  }

  if (linkedTasks.length === 0 && linkedContext?.linkedTask?.title) {
    linkedTasks.push({
      id: "latest",
      title: linkedContext.linkedTask.title,
      status: linkedContext.linkedTask.status,
    });
  }

  const members = linkedContext?.members ?? [];

  return (
    <div className="absolute inset-0 z-40 flex justify-end">
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="absolute inset-0 bg-[#000412]/70 backdrop-blur-[2px]"
        aria-hidden="true"
      />

      {/* Slide-Over Details Panel */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`Details for ${conversation.name}`}
        className="relative z-10 w-[min(340px,92%)] h-full bg-gradient-to-b from-[#091533] via-[#061028] to-[#040a1c] border-l border-[#4e6aa8]/45 shadow-[-14px_0_36px_rgba(0,0,0,0.85)] flex flex-col overflow-hidden text-[#f1eee2] select-text"
      >
        <div className="px-4 py-3 border-b border-[#3a4f82]/45 flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-white truncate">Conversation Details</h3>
            <p className="text-[11px] text-[#9eb1d4] truncate">{conversation.name}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-[#9eb1d4] hover:text-white hover:bg-white/10 cursor-pointer"
            aria-label="Close details drawer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-5 text-xs">
          {/* Description / Overview */}
          <div className="space-y-1.5">
            <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#8fa4cc]">
              About
            </div>
            <div className="rounded-lg bg-[#040b1d]/85 border border-[#324675]/45 p-3 space-y-1">
              <div className="font-semibold text-[#f3efe2]">{conversation.name}</div>
              <p className="text-[11.5px] text-[#a7b7d4] leading-relaxed">
                {linkedContext?.conversation?.description ||
                  conversation.subtitle ||
                  "Internal Waypoint Advocates team conversation."}
              </p>
              <div className="text-[11px] text-[#7f93ba] pt-1">
                {linkedContext?.messageCount ?? messages.length} total message
                {(linkedContext?.messageCount ?? messages.length) === 1 ? "" : "s"}
              </div>
            </div>
          </div>

          {/* Linked Student Record (Case Threads) */}
          {linkedContext?.linkedStudent && (
            <div className="space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#8fa4cc]">
                Linked Student Case
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNavigate(`/students/${linkedContext.linkedStudent!.id}`);
                }}
                className="w-full rounded-lg bg-[#071534] hover:bg-[#0d204b] border border-[#4a69a8]/55 p-3 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <GraduationCap className="w-4 h-4 text-[#93c5fd] shrink-0" />
                  <div className="min-w-0">
                    <div className="font-semibold text-white truncate">
                      {linkedContext.linkedStudent.name}
                    </div>
                    <div className="text-[11px] text-[#9eb1d4] truncate">
                      {linkedContext.linkedStudent.caseNumber} · {linkedContext.linkedStudent.grade}
                    </div>
                  </div>
                </div>
                <ExternalLink className="w-3.5 h-3.5 text-[#93c5fd] shrink-0" />
              </button>
            </div>
          )}

          {/* Members */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#8fa4cc] inline-flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5" />
                Members ({members.length || conversation.membersCount || 0})
              </span>
            </div>

            {members.length === 0 ? (
              <p className="text-[11.5px] text-[#7f93ba]">
                {conversation.membersCount
                  ? `${conversation.membersCount} team members`
                  : "Direct conversation participants"}
              </p>
            ) : (
              <div className="space-y-1.5">
                {members.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center gap-2.5 p-2 rounded-lg bg-[#040b1d]/75 border border-[#2d406b]/45"
                  >
                    <span
                      style={{ background: getNaturalAvatarBg(m.name) }}
                      className="w-7 h-7 rounded-[6px] text-[11px] font-bold text-[#f4f1e6] flex items-center justify-center shrink-0"
                    >
                      {m.initials}
                    </span>
                    <div className="min-w-0">
                      <div className="font-semibold text-[#f3efe2] truncate">{m.name}</div>
                      <div className="text-[10.5px] text-[#8ea2c8] truncate">{m.role}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Shared Files */}
          <div className="space-y-2">
            <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#8fa4cc]">
              Shared Files ({sharedAttachments.length})
            </div>
            {sharedAttachments.length === 0 ? (
              <p className="text-[11.5px] text-[#7f93ba]">No files shared in this conversation yet.</p>
            ) : (
              <div className="space-y-1.5">
                {sharedAttachments.map((att, idx) => (
                  <button
                    key={`${att.fileName}-${idx}`}
                    type="button"
                    onClick={() => {
                      if (att.r2Key && (att.r2Key.startsWith("http") || att.r2Key.startsWith("/") || att.r2Key.startsWith("data:"))) {
                        window.open(att.r2Key, "_blank", "noopener,noreferrer");
                      } else {
                        toast.info(`Attachment: ${att.fileName} (${formatFileSize(att.fileSize)})`);
                      }
                    }}
                    className="w-full p-2.5 rounded-lg bg-[#050e26] hover:bg-[#0d1d42] border border-[#455c8f]/50 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className="w-4 h-4 text-[#c4b5fd] shrink-0" />
                      <div className="min-w-0">
                        <div className="font-medium text-white truncate">{att.fileName}</div>
                        <div className="text-[10.5px] text-[#8ea2c8] truncate">
                          {formatFileSize(att.fileSize)} · {att.senderName}
                        </div>
                      </div>
                    </div>
                    <Download className="w-3.5 h-3.5 text-[#a9bce0] shrink-0" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Linked Tasks */}
          <div className="space-y-2">
            <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#8fa4cc]">
              Linked Tasks ({linkedTasks.length})
            </div>
            {linkedTasks.length === 0 ? (
              <p className="text-[11.5px] text-[#7f93ba]">No tasks linked to this thread yet.</p>
            ) : (
              <div className="space-y-1.5">
                {linkedTasks.map((t, idx) => (
                  <button
                    key={`${t.id}-${idx}`}
                    type="button"
                    onClick={() => {
                      onClose();
                      onNavigate("/tasks");
                    }}
                    className="w-full p-2.5 rounded-lg bg-[#050e26] hover:bg-[#0d1d42] border border-[#455c8f]/50 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <CheckSquare className="w-3.5 h-3.5 text-[#93c5fd] shrink-0" />
                      <span className="font-medium text-white truncate">{t.title}</span>
                    </span>
                    <ExternalLink className="w-3 h-3 text-[#8ea2c8] shrink-0" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Drawer Action Footer */}
        <div className="p-3 border-t border-[#3a4f82]/45 bg-[#040a1a] grid grid-cols-2 gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              onClose();
              onCreateTaskFromThread();
            }}
            className="vms-screen-btn justify-center text-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create Task</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenActionRequest();
            }}
            className="vms-screen-btn justify-center text-xs"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-[#93c5fd]" />
            <span>Action Req</span>
          </button>
        </div>
      </aside>
    </div>
  );
}
