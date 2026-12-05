import React from "react";
import {
  Calendar,
  Clock,
  ExternalLink,
  FileText,
  Folder,
  Info,
  Link2,
  Loader2,
  Mail,
  MessageSquare,
  Paperclip,
  Phone,
  Send,
  User,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import PageIdBadge from "@/components/PageIdBadge";
import type {
  CommunicationAttachment,
  CommunicationChannel,
  CommunicationTimelineItem,
} from "./communicationHelpers";

interface StudentChoice {
  id: number;
  fullName: string;
}

interface PrimaryContactInfo {
  id: number;
  name: string;
  email?: string | null;
  phone?: string | null;
}

interface ConnectedChannelsInfo {
  emailConnected: boolean;
  smsConnected: boolean;
  primaryPhone?: string | null;
}

interface NewMessageModalProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  composerType: CommunicationChannel;
  onChangeComposerType: (channel: CommunicationChannel) => void;
  studentList: StudentChoice[];
  composerStudentId: number | null;
  onChangeStudentId: (id: number | null) => void;
  composerSubject: string;
  onChangeSubject: (val: string) => void;
  composerBody: string;
  onChangeBody: (val: string) => void;
  isSending: boolean;
  onSubmit: (e: React.FormEvent) => void;
}

export function NewMessageModal({
  isOpen,
  onOpenChange,
  composerType,
  onChangeComposerType,
  studentList,
  composerStudentId,
  onChangeStudentId,
  composerSubject,
  onChangeSubject,
  composerBody,
  onChangeBody,
  isSending,
  onSubmit,
}: NewMessageModalProps) {
  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg bg-[#06152B] border border-[#C5A059]/45 text-[#F4EBDA] rounded-xl shadow-[0_22px_50px_rgba(2,8,18,0.92)] p-6">
        <DialogHeader>
          <DialogTitle
            className="text-xl font-semibold text-[#FFF4D4] flex items-center gap-2"
            style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
          >
            <Send className="w-4 h-4 text-[#DFBE76]" />
            <span>New Message to Waypoint</span>
          </DialogTitle>
          <DialogDescription className="text-xs text-[#B6C5D8]">
            Reach out directly to your Waypoint advocacy team by Portal Message, Email, or Text (SMS).
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4 pt-2">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#D8C7A5]">Delivery channel</label>
            <div className="grid grid-cols-3 gap-2">
              {([
                { id: "portal_message", label: "Message", icon: Send },
                { id: "email", label: "Email", icon: Mail },
                { id: "sms", label: "Text (SMS)", icon: MessageSquare },
              ] as const).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => onChangeComposerType(id)}
                  className={`py-2 px-2.5 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                    composerType === id
                      ? "bg-gradient-to-b from-[#EED596] to-[#C7A054] text-[#07162B] border-[#EED596]"
                      : "bg-[#030C1C] text-[#C6D4E5] border-[#C5A059]/30 hover:border-[#DFBE76]/60"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </div>

          {studentList.length > 0 && (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#D8C7A5]">Related student (optional)</label>
              <select
                value={composerStudentId ?? ""}
                onChange={(e) => onChangeStudentId(e.target.value ? parseInt(e.target.value, 10) : null)}
                className="w-full rounded-lg bg-[#030C1C] border border-[#C5A059]/35 text-[#F4EBDA] text-xs p-2.5 focus:border-[#DFBE76] focus:outline-none"
              >
                <option value="">General family message</option>
                {studentList.map((stu) => (
                  <option key={stu.id} value={stu.id}>
                    {stu.fullName}
                  </option>
                ))}
              </select>
            </div>
          )}

          {composerType === "email" && (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#D8C7A5]">Subject</label>
              <Input
                type="text"
                value={composerSubject}
                onChange={(e) => onChangeSubject(e.target.value)}
                placeholder="e.g. Question regarding upcoming IEP meeting"
                className="bg-[#030C1C] border-[#C5A059]/35 text-[#F4EBDA] placeholder:text-[#7E94AE] text-xs rounded-lg"
                required
              />
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#D8C7A5]">Message</label>
            <Textarea
              value={composerBody}
              onChange={(e) => onChangeBody(e.target.value)}
              placeholder="Write your message to Waypoint..."
              rows={4}
              className="bg-[#030C1C] border-[#C5A059]/35 text-[#F4EBDA] placeholder:text-[#7E94AE] text-xs rounded-lg resize-none leading-relaxed"
              required
            />
          </div>

          <DialogFooter className="pt-2 border-t border-[#C5A059]/20 flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="border-[#C5A059]/35 bg-[#081A33] text-[#D8C7A5] hover:bg-[#0F2749] hover:text-[#FFF7E8] text-xs rounded-md"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSending || !composerBody.trim()}
              className="bg-gradient-to-b from-[#EED596] to-[#C7A054] hover:brightness-110 text-[#07162B] font-bold text-xs px-5 rounded-md gap-1.5 cursor-pointer"
            >
              {isSending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              <span>
                Send {composerType === "email" ? "Email" : composerType === "sms" ? "Text (SMS)" : "Message"}
              </span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface EmailDetailModalProps {
  email: CommunicationTimelineItem | null;
  onClose: () => void;
  onReply: (email: CommunicationTimelineItem) => void;
}

export function EmailDetailModal({ email, onClose, onReply }: EmailDetailModalProps) {
  return (
    <Dialog open={Boolean(email)} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-w-2xl bg-[#06152B] border border-[#C5A059]/45 text-[#F4EBDA] rounded-xl shadow-[0_22px_50px_rgba(2,8,18,0.92)] p-6 max-h-[85vh] overflow-y-auto">
        {email && (
          <div className="space-y-4">
            <DialogHeader className="pb-3 border-b border-[#C5A059]/20">
              <div className="flex items-center gap-2 mb-1 flex-wrap">
                <span className="px-2.5 py-0.5 rounded text-[10px] font-mono font-bold uppercase tracking-wider bg-[#0B203B] text-[#FCE7B2] border border-[#C5A059]/40">
                  Email Thread
                </span>
                {email.studentName && (
                  <span className="px-2.5 py-0.5 rounded text-[10px] font-medium bg-[#0B203B] text-[#C6D6E8] border border-[#9AB4D2]/30 flex items-center gap-1">
                    <User className="w-2.5 h-2.5" />
                    <span>{email.studentName}</span>
                  </span>
                )}
                <span className="text-xs text-[#9BB0C8] font-mono ml-auto">
                  {email.dateLabel}, {email.timeLabel}
                </span>
              </div>
              <DialogTitle
                className="text-lg sm:text-xl font-semibold text-[#FFF4D4] leading-snug"
                style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
              >
                {email.subject || "Waypoint Advocates Update"}
              </DialogTitle>
              <div className="text-xs text-[#B6C5D8] pt-1 flex items-center gap-4 flex-wrap">
                <div>From: <strong className="text-[#FAF3E3]">{email.senderName}</strong></div>
                {email.recipientName && (
                  <div>To: <strong className="text-[#FAF3E3]">{email.recipientName}</strong></div>
                )}
              </div>
            </DialogHeader>

            <div className="p-4 rounded-lg bg-[#030C1C] border border-[#C5A059]/25 text-xs sm:text-sm text-[#EAF0F7] leading-relaxed whitespace-pre-wrap">
              {email.body}
            </div>

            {email.attachments && email.attachments.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-[#C5A059]/20">
                <span className="text-xs font-semibold text-[#DFBE76] flex items-center gap-1.5">
                  <Paperclip className="w-3.5 h-3.5" />
                  <span>Attachments ({email.attachments.length})</span>
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {email.attachments.map((att) => (
                    <a
                      key={att.id}
                      href={att.url}
                      target="_blank"
                      rel="noreferrer"
                      className="p-2.5 rounded-lg bg-[#0B203B] hover:bg-[#122D52] border border-[#C5A059]/30 text-xs text-[#F4EBDA] flex items-center gap-2 transition-colors"
                    >
                      <FileText className="w-4 h-4 text-[#DFBE76] shrink-0" />
                      <span className="truncate font-medium">{att.name}</span>
                      <ExternalLink className="w-3 h-3 text-[#9BB2CA] ml-auto shrink-0" />
                    </a>
                  ))}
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
                onClick={() => onReply(email)}
                className="bg-gradient-to-b from-[#EED596] to-[#C7A054] hover:brightness-110 text-[#07162B] font-bold text-xs gap-1.5 rounded-md cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Reply</span>
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

interface CommunicationInfoModalProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  primaryContact: PrimaryContactInfo;
  channels: ConnectedChannelsInfo;
  recentAttachments: CommunicationAttachment[];
  callbackPhone: string;
  onChangeCallbackPhone: (val: string) => void;
  callbackTime: string;
  onChangeCallbackTime: (val: string) => void;
  callbackNote: string;
  onChangeCallbackNote: (val: string) => void;
  isSubmittingCallback: boolean;
  onSubmitCallback: (e: React.FormEvent) => void;
  onOpenScheduler?: () => void;
  onOpenVault?: () => void;
}

export function CommunicationInfoModal({
  isOpen,
  onOpenChange,
  primaryContact,
  channels,
  recentAttachments,
  callbackPhone,
  onChangeCallbackPhone,
  callbackTime,
  onChangeCallbackTime,
  callbackNote,
  onChangeCallbackNote,
  isSubmittingCallback,
  onSubmitCallback,
  onOpenScheduler,
  onOpenVault,
}: CommunicationInfoModalProps) {
  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl bg-[#06152B] border border-[#C5A059]/45 text-[#F4EBDA] rounded-xl shadow-[0_22px_50px_rgba(2,8,18,0.92)] p-6 max-h-[85vh] overflow-y-auto">
        <DialogHeader className="pb-3 border-b border-[#C5A059]/20">
          <div className="flex items-center justify-between gap-2">
            <DialogTitle
              className="text-xl font-semibold text-[#FFF4D4] flex items-center gap-2"
              style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
            >
              <Info className="w-4 h-4 text-[#DFBE76]" />
              <span>Communication Info</span>
            </DialogTitle>
            <PageIdBadge id="PG-023-COM" name="Communication" />
          </div>
          <DialogDescription className="text-xs text-[#B6C5D8]">
            Your portal messages, emails, texts (SMS), and phone calls with Waypoint stay unified in one thread. Typical response time is within 1 business day.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 pt-2 text-xs">
          {/* Primary Contact & Channels */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-lg bg-[#030C1C] border border-[#C5A059]/25 space-y-1.5">
              <div className="flex items-center gap-1.5 text-[#DFBE76] font-semibold uppercase tracking-wider text-[10px]">
                <User className="w-3.5 h-3.5" />
                <span>Primary contact</span>
              </div>
              <p className="font-semibold text-[#FAF3E3]">{primaryContact.name}</p>
              {primaryContact.email && <p className="text-[#AFC2D8] truncate">{primaryContact.email}</p>}
              {primaryContact.phone && <p className="text-[#AFC2D8]">{primaryContact.phone}</p>}
            </div>

            <div className="p-3.5 rounded-lg bg-[#030C1C] border border-[#C5A059]/25 space-y-2">
              <div className="flex items-center gap-1.5 text-[#DFBE76] font-semibold uppercase tracking-wider text-[10px]">
                <Link2 className="w-3.5 h-3.5" />
                <span>Connected channels</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#C8D6E6]">Portal Messages</span>
                <span className="text-emerald-300 font-semibold">Connected</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#C8D6E6]">Email</span>
                <span className={channels.emailConnected ? "text-emerald-300 font-semibold" : "text-[#8DA2BA]"}>
                  {channels.emailConnected ? "Connected" : "Offline"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#C8D6E6]">SMS / Text</span>
                <span className={channels.smsConnected ? "text-emerald-300 font-semibold" : "text-[#8DA2BA]"}>
                  {channels.smsConnected ? "Connected" : "Offline"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#C8D6E6]">Phone Calls</span>
                <span className={channels.smsConnected ? "text-emerald-300 font-semibold" : "text-[#8DA2BA]"}>
                  {channels.smsConnected ? "Connected" : "Offline"}
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-[#9EB2C8] pt-0.5">
                <Clock className="w-3 h-3 text-[#DFBE76]" />
                <span>Replies usually within 1 business day</span>
              </div>
            </div>
          </div>

          {/* Quick Shortcuts */}
          <div className="flex flex-wrap gap-2">
            {onOpenScheduler && (
              <Button
                type="button"
                variant="outline"
                onClick={() => { onOpenChange(false); onOpenScheduler(); }}
                className="border-[#C5A059]/35 bg-[#0A1E3A] text-[#F2E8D5] hover:bg-[#132E54] text-xs h-9 rounded-md gap-1.5"
              >
                <Calendar className="w-3.5 h-3.5 text-[#DFBE76]" />
                <span>Schedule Meeting</span>
              </Button>
            )}
            {onOpenVault && (
              <Button
                type="button"
                variant="outline"
                onClick={() => { onOpenChange(false); onOpenVault(); }}
                className="border-[#C5A059]/35 bg-[#0A1E3A] text-[#F2E8D5] hover:bg-[#132E54] text-xs h-9 rounded-md gap-1.5"
              >
                <Folder className="w-3.5 h-3.5 text-[#DFBE76]" />
                <span>Open Document Vault</span>
              </Button>
            )}
          </div>

          {/* Recent Attachments */}
          {recentAttachments.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[10.5px] uppercase tracking-wider font-semibold text-[#DFBE76]">
                Recent attachments
              </p>
              <div className="space-y-1.5">
                {recentAttachments.slice(0, 4).map((att) => (
                  <a
                    key={att.id}
                    href={att.url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-[#030C1C] border border-[#C5A059]/25 hover:border-[#DFBE76]/55 transition-colors"
                  >
                    <span className="truncate text-[#EAE2D0] font-medium">{att.name}</span>
                    <span className="text-[10.5px] font-mono text-[#94AAC2] shrink-0">
                      {att.dateLabel || ""}
                    </span>
                  </a>
                ))}
              </div>
            </div>
          )}

          {/* Request a Callback Form */}
          <form onSubmit={onSubmitCallback} className="p-4 rounded-lg bg-[#030C1C] border border-[#C5A059]/30 space-y-3">
            <div className="flex items-center gap-1.5 text-[#FCE7B2] font-semibold">
              <Phone className="w-3.5 h-3.5 text-[#DFBE76]" />
              <span>Request a callback from Waypoint</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <Input
                type="tel"
                value={callbackPhone}
                onChange={(e) => onChangeCallbackPhone(e.target.value)}
                placeholder="(704) 555-0187"
                className="bg-[#07172E] border-[#C5A059]/35 text-[#F4EBDA] text-xs h-9 rounded-md"
                required
              />
              <select
                value={callbackTime}
                onChange={(e) => onChangeCallbackTime(e.target.value)}
                className="rounded-md bg-[#07172E] border border-[#C5A059]/35 text-[#F4EBDA] text-xs px-2.5 h-9 focus:outline-none"
              >
                <option value="Morning (9am - 12pm)">Morning (9am - 12pm)</option>
                <option value="Early Afternoon (12pm - 3pm)">Early Afternoon (12pm - 3pm)</option>
                <option value="Late Afternoon (3pm - 5pm)">Late Afternoon (3pm - 5pm)</option>
                <option value="ASAP / Earliest Available">ASAP / Earliest Available</option>
              </select>
            </div>
            <Textarea
              value={callbackNote}
              onChange={(e) => onChangeCallbackNote(e.target.value)}
              placeholder="Optional note (e.g. IEP meeting follow-up)"
              rows={2}
              className="bg-[#07172E] border-[#C5A059]/35 text-[#F4EBDA] text-xs rounded-md resize-none"
            />
            <div className="flex justify-end">
              <Button
                type="submit"
                disabled={isSubmittingCallback || !callbackPhone.trim()}
                className="bg-gradient-to-b from-[#EED596] to-[#C7A054] text-[#07162B] font-bold text-xs h-8 px-4 rounded-md cursor-pointer"
              >
                {isSubmittingCallback ? "Submitting..." : "Request Call"}
              </Button>
            </div>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
}
