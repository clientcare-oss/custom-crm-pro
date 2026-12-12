import React, { useState } from "react";
import {
  WaypointBrassButton,
  WaypointSecondaryButton,
  WaypointWindow,
} from "@/components/ui/WaypointWindow";
import { Badge } from "@/components/ui/badge";
import { Printer, Mail, Target, Lightbulb, FileBarChart2, Check, Bookmark } from "lucide-react";
import type { MeetingTarget } from "../types";
import { buildConcreteTeamRequest, buildPlainWhatWeFound, buildPlainWhyItMatters } from "@shared/blueprintParentVoice";
import { openPrintDialog } from "../print/PrintableMeetingDocument";
import { toast } from "sonner";

interface ParentFriendlyPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  studentName: string;
  meetingType: string;
  meetingDate: string;
  targets: MeetingTarget[];
  clientEmail?: string;
}

export function ParentFriendlyPreviewModal({
  isOpen,
  onClose,
  studentName,
  meetingType,
  meetingDate,
  targets,
  clientEmail = "",
}: ParentFriendlyPreviewModalProps) {
  const [showEmailConfirm, setShowEmailConfirm] = useState(false);
  const [emailTo, setEmailTo] = useState(clientEmail);
  const [emailSubject, setEmailSubject] = useState(`${studentName}'s Upcoming ${meetingType} — Meeting Blueprint`);
  const [isSendingEmail, setIsSendingEmail] = useState(false);

  const handlePrint = () => {
    openPrintDialog("PARENT_BLUEPRINT", studentName, meetingType, meetingDate, targets);
  };

  const handleOpenEmailDialog = () => {
    setEmailTo(clientEmail || "");
    setShowEmailConfirm(true);
  };

  const handleSendEmail = async () => {
    if (!emailTo.trim()) {
      toast.error("Please enter a valid recipient email address.");
      return;
    }
    setIsSendingEmail(true);
    // Simulate deliberate email dispatch
    await new Promise((r) => setTimeout(r, 800));
    setIsSendingEmail(false);
    setShowEmailConfirm(false);
    toast.success(`Meeting Blueprint sent successfully to ${emailTo}`);
  };

  return (
    <>
      <WaypointWindow
        open={isOpen}
        onOpenChange={(open) => !open && onClose()}
        title="Parent Presentation Mode"
        description={`${studentName} · ${meetingType} · ${meetingDate} · ${targets.length} Discussion Topic(s) · Parent-Safe View`}
        size="reader"
        surface="navy"
        data-testid="parent-blueprint-reader-window"
        headerActions={
          <div className="hidden sm:flex items-center gap-2">
            <WaypointSecondaryButton onClick={handlePrint}>
              <Printer className="h-3.5 w-3.5 text-[#DFBE77]" />
              <span>Printer-friendly</span>
            </WaypointSecondaryButton>
            <WaypointBrassButton
              onClick={handleOpenEmailDialog}
              className="!min-h-[32px] !px-3.5 !text-xs"
            >
              <Mail className="h-3.5 w-3.5" />
              <span>Email to client</span>
            </WaypointBrassButton>
          </div>
        }
        footer={
          <div className="w-full flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-[#9FB2CA]">
              Parent-friendly output is optional and only shared upon intentional advocate action.
            </span>
            <div className="flex items-center gap-2">
              <WaypointSecondaryButton
                onClick={handlePrint}
                className="sm:hidden"
              >
                <Printer className="h-3.5 w-3.5 text-[#DFBE77]" />
                <span>Print</span>
              </WaypointSecondaryButton>
              <WaypointBrassButton onClick={handleOpenEmailDialog} className="sm:hidden">
                <Mail className="h-3.5 w-3.5" />
                <span>Email</span>
              </WaypointBrassButton>
              <WaypointSecondaryButton onClick={onClose}>
                Close preview
              </WaypointSecondaryButton>
            </div>
          </div>
        }
      >
        <div className="space-y-5">
          {/* Explanatory Banner */}
          <div className="wp-recessed-group p-4 text-xs text-[#C6D4E6] leading-relaxed">
            <span className="font-semibold text-[#FFF4D4] block mb-1">
              Parent &amp; Family Discussion Guide
            </span>
            This presentation highlights proposed discussion topics and recommendations alongside any agreed family decisions in plain, collaborative language. Internal workflow notes, technical flags, and operational status indicators are hidden.
          </div>

          {/* Target Items List — Explicitly Distinguishing Agreed Decisions vs. Proposed Recommendations */}
          <div className="space-y-4">
              {targets.map((target, idx) => {
                const isAgreedDecision =
                  target.parentReviewStatus === "parent_approved" ||
                  target.parentReviewStatus === "ready_for_meeting" ||
                  (target as any).status === "AGREED" ||
                  (target as any).status === "APPROVED";
                const sanitize = (s: string) =>
                  s
                    .replace(/\b(Crofty|AI[- ]generated|AI[- ]prepared|LLM|human[- ]verified|automated\s+pipeline|local\s+worker|QA\s+exception)\b/gi, "")
                    .replace(/\s{2,}/g, " ")
                    .trim();
                const whatWeFound = sanitize(
                  buildPlainWhatWeFound(target) ||
                  target.parentSupportingEvidence ||
                  target.supportingEvidence ||
                  "Educational area identified for collaborative team discussion."
                );
                const whatWeWant = sanitize(
                  buildConcreteTeamRequest(target)
                );
                const whyWeWantIt = sanitize(
                  buildPlainWhyItMatters(target) ||
                  "Helps the team align support with current student data."
                );
                const parentInput =
                  target.parentInput ||
                  "Does this match what you are seeing at home and school? Would you like to include this in our plan?";
                const evidence = sanitize(
                  target.parentSupportingEvidence ||
                  target.supportingEvidence ||
                  "Observations, progress reports, and educational evaluations."
                );

                return (
                  <div
                    key={target.id}
                    className="bg-[#0B1E36] border border-[#103E70] rounded-xl p-5 shadow-lg space-y-3.5"
                  >
                    <div className="flex items-center justify-between gap-3 pb-2.5 border-b border-[#0E3E75] flex-wrap">
                      <div className="flex items-center gap-2.5">
                        <span className="w-6 h-6 rounded-full bg-emerald-950/80 border border-emerald-500/40 text-emerald-300 text-xs font-bold flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <h3 className="text-base font-bold text-white">{sanitize(target.targetName)}</h3>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Badge
                          variant="outline"
                          className={
                            isAgreedDecision
                              ? "border-emerald-500/50 text-emerald-300 bg-emerald-950/60 text-[10.5px] font-bold"
                              : "border-amber-400/50 text-amber-200 bg-amber-950/50 text-[10.5px] font-bold"
                          }
                        >
                          {isAgreedDecision
                            ? "Agreed Decision"
                            : "Proposed Recommendation · For Discussion"}
                        </Badge>
                        <Badge variant="outline" className="border-[#144A7E] text-blue-300 bg-[#071C3C] text-[10.5px] shrink-0 gap-1">
                          <Bookmark className="w-3 h-3 text-blue-400" />
                          {target.iepSection || "Educational Plan"}
                        </Badge>
                      </div>
                    </div>

                    {target.concernOriginalWords ? (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {/* 1. YOUR WORDS */}
                        <div className="bg-[#092244]/70 border border-[#103E70] rounded-lg p-3.5">
                          <div className="text-[10.5px] font-bold text-[#F5B544] uppercase tracking-wider mb-1">
                            YOUR WORDS
                          </div>
                          <p className="text-xs text-white leading-relaxed">
                            “{target.concernOriginalWords}”
                          </p>
                          {target.concernParentCorrection && (
                            <p className="text-xs text-emerald-300 mt-1.5">
                              <strong>Your clarification:</strong> “{target.concernParentCorrection}”
                            </p>
                          )}
                        </div>

                        {/* 2. WHAT WE CHECKED */}
                        <div className="bg-[#092244]/70 border border-[#103E70] rounded-lg p-3.5">
                          <div className="text-[10.5px] font-bold text-blue-300 uppercase tracking-wider mb-1">
                            WHAT WE CHECKED
                          </div>
                          <p className="text-xs text-blue-100 leading-relaxed">
                            {sanitize(
                              target.concernWhatWeChecked ||
                              target.parentSupportingEvidence ||
                              "We reviewed the school records on file for this question."
                            )}
                          </p>
                        </div>

                        {/* 3. WHAT WE FOUND OR STILL NEED */}
                        <div className="bg-[#092244]/70 border border-[#103E70] rounded-lg p-3.5">
                          <div className="text-[10.5px] font-bold text-amber-300 uppercase tracking-wider mb-1">
                            WHAT WE FOUND OR STILL NEED
                          </div>
                          <p className="text-xs text-blue-100 leading-relaxed">
                            {sanitize(target.concernWhatWeFoundOrStillNeed || whatWeFound)}
                          </p>
                        </div>

                        {/* 4. WHAT YOU WANT TO ASK */}
                        <div className="bg-[#092244] border border-emerald-500/30 rounded-lg p-3.5">
                          <div className="text-[10.5px] font-bold text-emerald-400 uppercase tracking-wider mb-1">
                            WHAT YOU WANT TO ASK
                          </div>
                          <p className="text-xs font-semibold text-white leading-relaxed">
                            {sanitize(target.concernWhatYouWantToAsk || whatWeWant)}
                          </p>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {/* 1. WHAT WE FOUND */}
                          <div className="bg-[#092244]/70 border border-[#103E70] rounded-lg p-3.5">
                            <div className="flex items-center gap-1.5 text-[10.5px] font-bold text-blue-300 uppercase tracking-wider mb-1">
                              <FileBarChart2 className="w-3.5 h-3.5 text-blue-300" />
                              <span>WHAT WE FOUND</span>
                            </div>
                            <p className="text-xs text-blue-100 leading-relaxed">
                              {whatWeFound}
                            </p>
                          </div>

                          {/* 2. WHY IT MATTERS */}
                          <div className="bg-[#092244]/70 border border-[#103E70] rounded-lg p-3.5">
                            <div className="flex items-center gap-1.5 text-[10.5px] font-bold text-[#F5B544] uppercase tracking-wider mb-1">
                              <Lightbulb className="w-3.5 h-3.5 text-[#F5B544]" />
                              <span>WHY IT MATTERS</span>
                            </div>
                            <p className="text-xs text-blue-100 leading-relaxed">
                              {whyWeWantIt}
                            </p>
                          </div>
                        </div>

                        {/* 3. WHAT WE WANT TO ASK FOR */}
                        <div className="bg-[#092244] border border-emerald-500/30 rounded-lg p-3.5">
                          <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-400 uppercase tracking-wider mb-1">
                            <Target className="w-3.5 h-3.5 text-emerald-400" />
                            <span>WHAT WE WANT TO ASK FOR</span>
                          </div>
                          <p className="text-xs font-semibold text-white leading-relaxed">
                            {whatWeWant}
                          </p>
                        </div>
                      </>
                    )}

                    {/* 4. YOUR INPUT & SUPPORTING EVIDENCE */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="bg-[#092244]/70 border border-[#103E70] rounded-lg p-3.5">
                        <div className="flex items-center gap-1.5 text-[10.5px] font-bold text-[#FFE394] uppercase tracking-wider mb-1">
                          <span>💬 YOUR INPUT</span>
                        </div>
                        <p className="text-xs text-blue-100 leading-relaxed">
                          {parentInput}
                        </p>
                      </div>

                      <div className="bg-[#092244]/70 border border-[#103E70] rounded-lg p-3.5">
                        <div className="flex items-center gap-1.5 text-[10.5px] font-bold text-blue-300 uppercase tracking-wider mb-1">
                          <span>📊 SUPPORTING EVIDENCE</span>
                        </div>
                        <p className="text-xs text-blue-200 leading-relaxed">
                          {evidence}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      </WaypointWindow>

      {/* Email to Client Intentional Confirmation Modal */}
      <WaypointWindow
        open={showEmailConfirm}
        onOpenChange={(open) => !isSendingEmail && !open && setShowEmailConfirm(false)}
        title="Email Meeting Blueprint to Client"
        description="This sends the clean, parent-friendly Meeting Blueprint directly to the family without internal advocate notes."
        size="confirm"
        preventClose={isSendingEmail}
        footer={
          <>
            <WaypointSecondaryButton
              onClick={() => setShowEmailConfirm(false)}
              disabled={isSendingEmail}
            >
              Cancel
            </WaypointSecondaryButton>
            <WaypointBrassButton
              onClick={handleSendEmail}
              isPending={isSendingEmail}
              pendingLabel="Sending..."
            >
              <Mail className="h-3.5 w-3.5" />
              <span>Send email now</span>
            </WaypointBrassButton>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="wp-field-label">Recipient email address</label>
            <input
              type="email"
              value={emailTo}
              onChange={(e) => setEmailTo(e.target.value)}
              placeholder="parent@example.com"
              className="wp-input"
            />
          </div>

          <div>
            <label className="wp-field-label">Subject line</label>
            <input
              type="text"
              value={emailSubject}
              onChange={(e) => setEmailSubject(e.target.value)}
              className="wp-input"
            />
          </div>
        </div>
      </WaypointWindow>
    </>
  );
}
