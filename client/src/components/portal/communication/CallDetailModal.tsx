import React from "react";
import {
  AlertTriangle,
  CheckSquare,
  Clock,
  Phone,
  Send,
  User,
  Volume2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  formatCallDuration,
  type CommunicationTimelineItem,
} from "./communicationHelpers";

interface CallDetailModalProps {
  call: CommunicationTimelineItem | null;
  onClose: () => void;
  onFollowUp: (call: CommunicationTimelineItem) => void;
  onOpenTasks?: () => void;
}

export function CallDetailModal({
  call,
  onClose,
  onFollowUp,
  onOpenTasks,
}: CallDetailModalProps) {
  const durationText =
    call?.callDurationLabel || formatCallDuration(call?.callDurationSeconds);
  const priorities = call?.callPriorities || [];
  const tasks = call?.callTasks || [];

  return (
    <Dialog open={Boolean(call)} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-w-2xl bg-[#06152B] border border-[#C5A059]/45 text-[#F4EBDA] rounded-xl shadow-[0_22px_50px_rgba(2,8,18,0.92)] p-6 max-h-[85vh] overflow-y-auto">
        {call && (
          <div className="space-y-4">
            <DialogHeader className="pb-3 border-b border-[#C5A059]/20">
              <div className="flex items-center gap-2 mb-1 flex-wrap">
                <span className="px-2.5 py-0.5 rounded text-[10px] font-mono font-bold uppercase tracking-wider bg-[#0B203B] text-[#FCE7B2] border border-[#C5A059]/45 inline-flex items-center gap-1">
                  <Phone className="w-2.5 h-2.5" />
                  <span>{call.callDirectionLabel || "Phone Call"}</span>
                </span>
                {durationText && (
                  <span className="px-2.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-[#0B203B] text-[#E6C782] border border-[#C5A059]/35 inline-flex items-center gap-1">
                    <Clock className="w-2.5 h-2.5" />
                    <span>{durationText}</span>
                  </span>
                )}
                {call.studentName && (
                  <span className="px-2.5 py-0.5 rounded text-[10px] font-medium bg-[#0B203B] text-[#C6D6E8] border border-[#9AB4D2]/30 inline-flex items-center gap-1">
                    <User className="w-2.5 h-2.5" />
                    <span>{call.studentName}</span>
                  </span>
                )}
                <span className="text-xs text-[#9BB0C8] font-mono ml-auto">
                  {call.dateLabel}, {call.timeLabel}
                </span>
              </div>

              <DialogTitle
                className="text-lg sm:text-xl font-semibold text-[#FFF4D4] leading-snug"
                style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
              >
                {call.callDirectionLabel || "Phone Call"} with {call.senderName}
              </DialogTitle>

              <div className="text-xs text-[#B6C5D8] pt-1 flex items-center gap-4 flex-wrap">
                {call.callPhoneNumber && (
                  <div>
                    Number: <strong className="text-[#FAF3E3] font-mono">{call.callPhoneNumber}</strong>
                  </div>
                )}
                <div>
                  Time: <strong className="text-[#FAF3E3]">{call.timeLabel}</strong>
                </div>
                {durationText && (
                  <div>
                    Length: <strong className="text-[#FAF3E3]">{durationText}</strong>
                  </div>
                )}
              </div>
            </DialogHeader>

            <div className="space-y-1.5">
              <p className="text-[10.5px] uppercase tracking-wider font-semibold text-[#DFBE76]">
                Call summary
              </p>
              <div className="p-4 rounded-lg bg-[#030C1C] border border-[#C5A059]/25 text-xs sm:text-sm text-[#EAF0F7] leading-relaxed whitespace-pre-wrap">
                {call.body}
              </div>
            </div>

            {priorities.length > 0 && (
              <div className="p-3.5 rounded-lg bg-[#1C1609]/85 border border-[#E5B85B]/45 space-y-2">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#F4D078]">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>Priority items</span>
                </div>
                <ul className="space-y-1.5 text-xs text-[#FBEFD2] list-disc pl-5">
                  {priorities.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>
            )}

            {tasks.length > 0 && (
              <div className="p-3.5 rounded-lg bg-[#071830] border border-[#C5A059]/35 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#DFBE76]">
                    <CheckSquare className="w-3.5 h-3.5 shrink-0" />
                    <span>Tasks needed from this call</span>
                  </div>
                  {onOpenTasks && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenTasks();
                      }}
                      className="text-[11px] font-semibold text-[#F4D078] hover:underline cursor-pointer"
                    >
                      Open Tasks →
                    </button>
                  )}
                </div>
                <ul className="space-y-1.5 text-xs text-[#E8F0FA] list-disc pl-5">
                  {tasks.map((task, idx) => (
                    <li key={idx}>{task}</li>
                  ))}
                </ul>
              </div>
            )}

            {call.recordingUrl && (
              <div className="p-3.5 rounded-lg bg-[#030C1C] border border-[#C5A059]/25 space-y-2">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#DFBE76]">
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Call recording</span>
                </div>
                <audio controls src={call.recordingUrl} className="w-full h-9" />
              </div>
            )}

            {call.callTranscript && call.callTranscript !== call.body && (
              <div className="space-y-1.5">
                <p className="text-[10.5px] uppercase tracking-wider font-semibold text-[#9BB2CA]">
                  Transcript notes
                </p>
                <div className="p-3.5 rounded-lg bg-[#030C1C] border border-[#9AB4D2]/20 text-xs text-[#C6D5E6] leading-relaxed whitespace-pre-wrap max-h-48 overflow-y-auto">
                  {call.callTranscript}
                </div>
              </div>
            )}

            <DialogFooter className="pt-2 flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={onClose}
                className="border-[#C5A059]/35 bg-[#081A33] text-[#D8C7A5] hover:bg-[#0F2749] hover:text-[#FFF7E8] text-xs rounded-md"
              >
                Close
              </Button>
              <Button
                type="button"
                onClick={() => onFollowUp(call)}
                className="bg-gradient-to-b from-[#EED596] to-[#C7A054] hover:brightness-110 text-[#07162B] font-bold text-xs gap-1.5 rounded-md cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Send Follow-Up</span>
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
