import React, { useEffect, useState } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileText,
  Link2,
  Mail,
  Paperclip,
  Upload,
  Video,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import type { ClientTaskItem } from "./portalTaskTypes";

interface TaskActionDrawerModalProps {
  task: ClientTaskItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onToggleComplete: (taskId: string) => void;
  onUploadFile: (taskId: string, file: File) => void;
  onSaveMeetingLink: (taskId: string, url: string) => void;
  onCopyEmail: (subject?: string, body?: string) => void;
}

/**
 * Admiralty Action Modal triggered by clicking the photorealistic navy CTA plate
 * on any task card (Open email template, Upload documents, Add meeting link, etc.).
 */
export function TaskActionDrawerModal({
  task,
  open,
  onOpenChange,
  onToggleComplete,
  onUploadFile,
  onSaveMeetingLink,
  onCopyEmail,
}: TaskActionDrawerModalProps) {
  const [meetingUrl, setMeetingUrl] = useState("");
  const [emailSubject, setEmailSubject] = useState("");
  const [emailBody, setEmailBody] = useState("");

  useEffect(() => {
    if (!task) return;
    setMeetingUrl(task.payload?.meetingUrl || "");
    setEmailSubject(task.payload?.emailSubject || "");
    setEmailBody(task.payload?.emailBody || "");
  }, [task]);

  if (!task) return null;

  const mailtoHref = `mailto:?subject=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(emailBody)}`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-testid="task-action-modal"
        className="max-w-xl bg-[#06152B] border border-[#C5A059]/45 text-[#F4EFE6] rounded-2xl shadow-[0_24px_60px_rgba(0,2,10,0.92)] p-6"
      >
        <DialogHeader className="space-y-1.5">
          <div className="flex items-center gap-2 text-[11px] uppercase tracking-[0.14em] text-[#E6C780] font-semibold">
            {task.type === "email" && <Mail className="w-3.5 h-3.5" />}
            {task.type === "upload" && <Upload className="w-3.5 h-3.5" />}
            {task.type === "meeting_link" && <Video className="w-3.5 h-3.5" />}
            {task.type === "general" && <FileText className="w-3.5 h-3.5" />}
            <span>{task.category}</span>
            <span className="text-[#8DA4C2]/60">•</span>
            <span className="text-[#B8CAE2]">Due {task.dueDate}</span>
          </div>

          <DialogTitle
            className="text-xl sm:text-2xl text-[#FFF4D4] leading-snug"
            style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
          >
            {task.title}
          </DialogTitle>

          {task.subtitle && (
            <DialogDescription className="text-sm text-[#C4D3E6] leading-relaxed">
              {task.subtitle}
            </DialogDescription>
          )}
        </DialogHeader>

        <div className="space-y-4 pt-2">
          {/* ── EMAIL TEMPLATE WORKSPACE ── */}
          {task.type === "email" && (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <label className="text-[11px] uppercase tracking-[0.1em] text-[#D4BE8D] font-semibold block">
                  Subject Line
                </label>
                <input
                  type="text"
                  value={emailSubject}
                  onChange={(e) => setEmailSubject(e.target.value)}
                  className="w-full rounded-xl bg-[#020B18] border border-[#3A2C18]/90 focus:border-[#E5C57B] px-3.5 py-2.5 text-sm text-[#FFF7E2] outline-none transition-colors"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] uppercase tracking-[0.1em] text-[#D4BE8D] font-semibold block">
                  Prepared School Notice
                </label>
                <textarea
                  rows={7}
                  value={emailBody}
                  onChange={(e) => setEmailBody(e.target.value)}
                  className="w-full rounded-xl bg-[#020B18] border border-[#3A2C18]/90 focus:border-[#E5C57B] px-3.5 py-2.5 text-sm text-[#E5EDF8] leading-relaxed outline-none resize-none transition-colors"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <Button
                  type="button"
                  onClick={() => onCopyEmail(emailSubject, emailBody)}
                  className="bg-gradient-to-r from-[#E6C77E] via-[#C8A155] to-[#9E7835] text-[#07152B] font-bold hover:brightness-105 rounded-xl gap-1.5 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy Email Template
                </Button>

                <a
                  href={mailtoHref}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl border border-[#C5A059]/45 bg-[#0A1F3D] hover:bg-[#102B52] text-xs font-semibold text-[#F4E6C3] transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-[#E8C57B]" />
                  Open in Mail App
                </a>
              </div>
            </div>
          )}

          {/* ── DOCUMENT UPLOAD WORKSPACE ── */}
          {task.type === "upload" && (
            <div className="space-y-3">
              {task.payload?.uploadedFileName && (
                <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-emerald-950/45 border border-emerald-500/40">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span className="text-sm text-emerald-100 truncate">
                      {task.payload.uploadedFileName}
                    </span>
                  </div>
                  <Paperclip className="w-4 h-4 text-emerald-300 shrink-0" />
                </div>
              )}

              <label className="flex flex-col items-center justify-center gap-2.5 rounded-2xl border border-dashed border-[#C5A059]/55 bg-[#030D1E]/90 hover:bg-[#081A35] px-6 py-8 text-center cursor-pointer transition-colors">
                <div className="w-11 h-11 rounded-full bg-[#C5A059]/15 border border-[#E5C57B]/45 flex items-center justify-center text-[#F0D185]">
                  <Upload className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-[#FFF4D4]">
                    {task.payload?.uploadedFileName
                      ? "Replace or upload another document"
                      : "Select a file to upload to your Document Vault"}
                  </p>
                  <p className="text-xs text-[#9CB3D1]">
                    PDF, DOCX, JPG, or PNG — shared securely with your Waypoint advocate
                  </p>
                </div>
                <input
                  type="file"
                  accept=".pdf,.doc,.docx,.png,.jpg,.jpeg"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      onUploadFile(task.id, file);
                      onOpenChange(false);
                    }
                  }}
                />
              </label>
            </div>
          )}

          {/* ── VIRTUAL MEETING LINK WORKSPACE ── */}
          {task.type === "meeting_link" && (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <label className="text-[11px] uppercase tracking-[0.1em] text-[#D4BE8D] font-semibold flex items-center gap-1.5">
                  <Link2 className="w-3.5 h-3.5" />
                  School Video Conference Link
                </label>
                <input
                  type="url"
                  value={meetingUrl}
                  onChange={(e) => setMeetingUrl(e.target.value)}
                  placeholder="https://zoom.us/j/... or https://meet.google.com/..."
                  className="w-full rounded-xl bg-[#020B18] border border-[#3A2C18]/90 focus:border-[#E5C57B] px-3.5 py-2.5 text-sm text-[#FFF7E2] font-mono outline-none transition-colors"
                />
              </div>

              <Button
                type="button"
                onClick={() => {
                  onSaveMeetingLink(task.id, meetingUrl);
                  if (meetingUrl.trim()) onOpenChange(false);
                }}
                className="bg-gradient-to-r from-[#E6C77E] via-[#C8A155] to-[#9E7835] text-[#07152B] font-bold hover:brightness-105 rounded-xl gap-1.5 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                Save Meeting Link
              </Button>
            </div>
          )}

          {/* ── TALKING POINTS / GENERAL TASK WORKSPACE ── */}
          {task.type === "general" && (
            <div className="space-y-3">
              <div className="rounded-xl bg-[#020B18] border border-[#3A2C18]/90 p-4 space-y-2.5">
                <p className="text-[11px] uppercase tracking-[0.12em] text-[#D4BE8D] font-semibold">
                  Advocacy Preparation Notes
                </p>
                {task.payload?.talkingPoints && task.payload.talkingPoints.length > 0 ? (
                  <ul className="space-y-2 text-sm text-[#DCE7F6]">
                    {task.payload.talkingPoints.map((point, idx) => (
                      <li key={idx} className="flex items-start gap-2.5 leading-relaxed">
                        <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#E5C57B] shrink-0" />
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-[#DCE7F6] leading-relaxed">
                    {task.subtitle || "Review this item and mark it complete once finished."}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="pt-3 border-t border-white/10 flex-col sm:flex-row gap-2 sm:justify-between">
          <Button
            type="button"
            variant="ghost"
            onClick={() => onOpenChange(false)}
            className="text-[#B8CAE2] hover:text-white hover:bg-white/5 rounded-xl cursor-pointer"
          >
            Close
          </Button>

          <Button
            type="button"
            onClick={() => {
              onToggleComplete(task.id);
              onOpenChange(false);
            }}
            className={
              task.isCompleted
                ? "border border-[#C5A059]/45 bg-[#0A1F3D] hover:bg-[#112D56] text-[#F4E6C3] rounded-xl cursor-pointer"
                : "bg-emerald-500 hover:bg-emerald-400 text-[#04140E] font-bold rounded-xl gap-1.5 cursor-pointer"
            }
          >
            <Check className="w-4 h-4" />
            {task.isCompleted ? "Mark Incomplete" : "Mark Complete"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
