import React, { useState } from "react";
import {
  Check,
  CheckSquare,
  CornerUpLeft,
  Download,
  FileText,
  Pencil,
  Square,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  formatFileSize,
  formatMessageTime,
  getInitials,
  getNaturalAvatarBg,
  type StationAttachment,
  type StationMessage,
} from "./messageStationTypes";

interface MessageStationMessageRowProps {
  msg: StationMessage;
  currentUserId: number;
  isAdminOrOwner: boolean;
  onReply: (msg: StationMessage) => void;
  onCreateTask: (msg: StationMessage) => void;
  onEdit: (messageId: number, body: string) => Promise<void>;
  onDelete: (messageId: number) => void;
  onDecideActionRequest: (
    actionRequestId: number,
    decision: "approved" | "declined" | "changes_requested"
  ) => void;
  onNavigate: (path: string) => void;
}

export function MessageStationMessageRow({
  msg,
  currentUserId,
  isAdminOrOwner,
  onReply,
  onCreateTask,
  onEdit,
  onDelete,
  onDecideActionRequest,
  onNavigate,
}: MessageStationMessageRowProps) {
  const [editing, setEditing] = useState(false);
  const [editingBody, setEditingBody] = useState(msg.body);
  const [saving, setSaving] = useState(false);

  const isOwn = msg.isSender || msg.senderUserId === currentUserId;
  const isSystem = msg.messageType === "system";

  const openAttachment = (att: StationAttachment) => {
    if (
      att.r2Key &&
      (att.r2Key.startsWith("http") || att.r2Key.startsWith("/") || att.r2Key.startsWith("data:"))
    ) {
      window.open(att.r2Key, "_blank", "noopener,noreferrer");
    } else {
      toast.info(`${att.fileName} (${formatFileSize(att.fileSize)})`);
    }
  };

  const handleSave = async () => {
    const trimmed = editingBody.trim();
    if (!trimmed) return;
    setSaving(true);
    try {
      await onEdit(msg.id, trimmed);
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  if (isSystem) {
    return (
      <div className="py-2.5 text-xs text-[#a5b6d6] italic flex items-center gap-3">
        <span className="text-[11px] text-[#7f93ba] w-[62px] shrink-0">
          {formatMessageTime(msg.createdAt)}
        </span>
        <span>{msg.body}</span>
      </div>
    );
  }

  return (
    <article className="group py-3.5 flex items-start gap-3 sm:gap-4">
      <time
        className="hidden sm:block w-[66px] pt-1 text-[12.5px] text-[#a5b1c7] shrink-0 tabular-nums"
        dateTime={String(msg.createdAt)}
      >
        {formatMessageTime(msg.createdAt)}
      </time>

      {msg.senderAvatarUrl ? (
        <img
          src={msg.senderAvatarUrl}
          alt={msg.senderName}
          className="w-10 h-10 sm:w-12 sm:h-12 rounded-[6px] border border-[#5f76a8]/40 object-cover shrink-0 shadow-[0_3px_10px_rgba(0,0,0,0.6)] select-none"
        />
      ) : (
        <div
          style={{ background: getNaturalAvatarBg(msg.senderName) }}
          className="w-10 h-10 sm:w-12 sm:h-12 rounded-[6px] border border-[#5f76a8]/40 text-sm sm:text-base font-bold text-[#f4f1e6] flex items-center justify-center shrink-0 shadow-[0_3px_10px_rgba(0,0,0,0.6)] select-none"
          aria-hidden="true"
        >
          {getInitials(msg.senderName)}
        </div>
      )}

      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-2 min-w-0 flex-wrap">
            <span className="text-[14.5px] sm:text-[15.5px] font-bold text-[#f6f3e8]">
              {msg.senderName}
            </span>
            <time className="sm:hidden text-[11px] text-[#9aa8c2] tabular-nums">
              {formatMessageTime(msg.createdAt)}
            </time>
            {msg.editedAt && <span className="text-[10.5px] text-[#8497bd]">(edited)</span>}
          </div>

          <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
            <button
              type="button"
              onClick={() => onReply(msg)}
              className="p-1 rounded text-[#9eb1d4] hover:text-white hover:bg-white/10 cursor-pointer"
              title="Reply to message"
              aria-label={`Reply to ${msg.senderName}`}
            >
              <CornerUpLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onCreateTask(msg)}
              className="p-1 rounded text-[#9eb1d4] hover:text-[#93c5fd] hover:bg-white/10 cursor-pointer"
              title="Create linked CRM task"
              aria-label="Create task from message"
            >
              <CheckSquare className="w-3.5 h-3.5" />
            </button>
            {isOwn && (
              <button
                type="button"
                onClick={() => {
                  setEditingBody(msg.body);
                  setEditing(true);
                }}
                className="p-1 rounded text-[#9eb1d4] hover:text-white hover:bg-white/10 cursor-pointer"
                title="Edit message"
                aria-label="Edit message"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
            )}
            {(isOwn || isAdminOrOwner) && (
              <button
                type="button"
                onClick={() => onDelete(msg.id)}
                className="p-1 rounded text-[#9eb1d4] hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                title="Delete message"
                aria-label="Delete message"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {msg.replySnippet && (
          <div className="mt-1 mb-1.5 pl-2.5 border-l-2 border-[#60a5fa]/65 text-xs text-[#9cb0d4] line-clamp-1">
            <span className="font-semibold text-[#c9daf8]">
              {msg.replySnippet.senderName || "Reply"}:
            </span>{" "}
            {msg.replySnippet.body}
          </div>
        )}

        {editing ? (
          <div className="mt-1.5 space-y-2">
            <textarea
              rows={2}
              autoFocus
              value={editingBody}
              onChange={(e) => setEditingBody(e.target.value)}
              className="w-full rounded bg-[#040c20] border border-[#60a5fa]/70 p-2 text-sm text-[#f4f1e6] focus:outline-none resize-none"
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSave}
                disabled={saving || !editingBody.trim()}
                className="vms-screen-btn !h-7 !text-xs"
              >
                <Check className="w-3 h-3" />
                <span>Save</span>
              </button>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="text-xs text-[#9eb1d4] hover:text-white px-2 py-1 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <p className="text-[14px] sm:text-[15px] text-[#ece8dc] leading-snug mt-0.5 whitespace-pre-wrap break-words">
            {msg.body}
          </p>
        )}

        {(msg.attachments || []).length > 0 && (
          <div className="flex flex-col items-start gap-1.5 mt-1 w-full min-w-0">
            {(msg.attachments || []).map((att, idx) => (
              <button
                key={`${att.fileName}-${idx}`}
                type="button"
                onClick={() => openAttachment(att)}
                className="vms-inline-card cursor-pointer text-left min-w-0"
              >
                <span className="inline-flex items-center gap-2.5 min-w-0">
                  <FileText className="w-4 h-4 text-[#c4b5fd] shrink-0" />
                  <span className="truncate font-medium">{att.fileName}</span>
                </span>
                <Download className="w-4 h-4 text-[#cbd5e1] shrink-0" />
              </button>
            ))}
          </div>
        )}

        {(msg.links || []).length > 0 && (
          <div className="flex flex-col items-start gap-1.5 mt-1 w-full min-w-0">
            {(msg.links || []).map((link, idx) => {
              const title =
                link.parsedMetadata?.title ||
                link.parsedMetadata?.name ||
                `${link.recordType} #${link.recordId}`;
              const isDoneTask =
                (link.parsedMetadata?.status || "").toLowerCase() === "done" ||
                (link.parsedMetadata?.status || "").toLowerCase() === "complete";
              return (
                <button
                  key={`${link.recordId}-${idx}`}
                  type="button"
                  onClick={() =>
                    onNavigate(
                      link.recordType === "student" ? `/students/${link.recordId}` : "/tasks"
                    )
                  }
                  className="vms-inline-card w-full max-w-[460px] !justify-start gap-2.5 cursor-pointer text-left min-w-0"
                >
                  {isDoneTask ? (
                    <CheckSquare className="w-4 h-4 text-[#6ee7b7] shrink-0" />
                  ) : (
                    <Square className="w-4 h-4 text-[#d8dce6] shrink-0" />
                  )}
                  <span className="truncate">{title}</span>
                </button>
              );
            })}
          </div>
        )}

        {msg.actionRequest && (
          <div className="mt-2 max-w-[460px] rounded-md bg-[#06112b] border border-[#526da6]/60 p-2.5 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-white">{msg.actionRequest.title}</span>
              <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-[#1a2b52] text-[#cbd8f2]">
                {msg.actionRequest.status}
              </span>
            </div>
            {msg.actionRequest.explanation && (
              <p className="text-[#a8b8d6]">{msg.actionRequest.explanation}</p>
            )}
            {msg.actionRequest.status === "pending" &&
              Number(msg.actionRequest.assignedApproverId) === currentUserId && (
                <div className="flex items-center gap-1.5 pt-1 flex-wrap">
                  <button
                    type="button"
                    onClick={() => onDecideActionRequest(msg.actionRequest!.id, "approved")}
                    className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => onDecideActionRequest(msg.actionRequest!.id, "changes_requested")}
                    className="px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-500 text-white font-semibold cursor-pointer"
                  >
                    Request Changes
                  </button>
                  <button
                    type="button"
                    onClick={() => onDecideActionRequest(msg.actionRequest!.id, "declined")}
                    className="px-2.5 py-1 rounded bg-rose-700 hover:bg-rose-600 text-white font-semibold cursor-pointer"
                  >
                    Decline
                  </button>
                </div>
              )}
          </div>
        )}
      </div>
    </article>
  );
}
