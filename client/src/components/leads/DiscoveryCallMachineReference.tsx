import React, { useEffect } from "react";
import {
  WaypointBrassButton,
  WaypointSecondaryButton,
  WaypointWindow,
} from "@/components/ui/WaypointWindow";
import { FileText, Play, X } from "lucide-react";
import type { FamilyResponsesSheetData } from "./DiscoveryDeskPassSheet";

interface DiscoveryMachineAnswersReferenceProps {
  parentName?: string | null;
  whyReachedOut: string;
  passData: FamilyResponsesSheetData;
  onOpenFullAnswers: () => void;
}

export function DiscoveryMachineAnswersReference({
  parentName,
  whyReachedOut,
  passData,
  onOpenFullAnswers,
}: DiscoveryMachineAnswersReferenceProps) {
  return (
    <aside className="dcm-console-bay justify-between" aria-label="Submitted Answers Reference">
      <div className="space-y-3">
        <div className="flex items-center gap-2 border-b border-[#1c3154] pb-2.5">
          <FileText className="w-4 h-4 text-[#dfc284] shrink-0" />
          <h3 className="font-serif text-[15px] font-semibold text-[#f3e6ca]">
            Submitted Answers (Reference)
          </h3>
        </div>

        <div className="space-y-1.5">
          <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#dfc284] block">
            FAMILY ANSWER
          </span>
          <p className="font-serif text-[13.5px] leading-relaxed text-[#e6eefb]">
            &ldquo;
            {whyReachedOut ||
              passData.concerns[0] ||
              "No intake message recorded yet for this inquiry."}
            &rdquo;
          </p>
        </div>

        <div className="grid grid-cols-2 gap-x-3 gap-y-2 border-t border-[#1c3154] pt-3 text-xs">
          <div className="min-w-0">
            <span className="text-[9.5px] uppercase tracking-wider text-[#8ea6c7] block">
              Parent
            </span>
            <span className="font-semibold text-[#f1f6fe] truncate block">
              {parentName || "Not provided"}
            </span>
          </div>
          <div className="min-w-0">
            <span className="text-[9.5px] uppercase tracking-wider text-[#8ea6c7] block">
              District / State
            </span>
            <span className="font-semibold text-[#f1f6fe] truncate block">
              {passData.district || passData.schoolState || "Not provided"}
            </span>
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={onOpenFullAnswers}
        data-testid="dcm-review-full-answers-btn"
        className="dcm-btn-steel w-full justify-start !py-2.5 !px-3.5 text-[11px] uppercase tracking-[0.11em]"
      >
        <Play className="w-3 h-3 fill-[#d8ba7c] text-[#d8ba7c]" />
        <span>REVIEW FULL ANSWERS</span>
      </button>
    </aside>
  );
}

interface DiscoveryMachineFullAnswersModalProps {
  open: boolean;
  passData: FamilyResponsesSheetData;
  studentDisplay: string;
  whyReachedOut: string;
  onClose: () => void;
  onOpenFullPassSheet: () => void;
}

export function DiscoveryMachineFullAnswersModal({
  open,
  passData,
  studentDisplay,
  whyReachedOut,
  onClose,
  onOpenFullPassSheet,
}: DiscoveryMachineFullAnswersModalProps) {
  return (
    <WaypointWindow
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title={`Submitted Family Answers — ${passData.familyTopLine}${passData.hasFamilySuffix ? " Family" : ""}`}
      description="Reference view (your active call step and notes remain preserved)."
      size="form"
      surface="navy"
      className="sm:max-w-[680px]"
      data-testid="discovery-full-answers-window"
      footer={
        <>
          <WaypointSecondaryButton onClick={onOpenFullPassSheet}>
            Open full boarding pass sheet
          </WaypointSecondaryButton>
          <WaypointBrassButton onClick={onClose}>
            Return to call
          </WaypointBrassButton>
        </>
      }
    >
      <div className="space-y-4">
        <div className="wp-recessed-group grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 text-xs">
          <div>
            <span className="text-[10px] uppercase tracking-wider text-[#8ea6c7] block">
              Parent
            </span>
            <span className="font-semibold text-[#f3f7fd]">{passData.parentName || "—"}</span>
          </div>
          <div>
            <span className="text-[10px] uppercase tracking-wider text-[#8ea6c7] block">
              Student
            </span>
            <span className="font-semibold text-[#f3f7fd]">
              {studentDisplay || "—"}
              {passData.grade ? ` (Grade ${passData.grade})` : ""}
            </span>
          </div>
          <div>
            <span className="text-[10px] uppercase tracking-wider text-[#8ea6c7] block">Phone</span>
            <span className="font-semibold text-[#f3f7fd]">{passData.phone || "—"}</span>
          </div>
          <div>
            <span className="text-[10px] uppercase tracking-wider text-[#8ea6c7] block">Email</span>
            <span className="font-semibold text-[#f3f7fd] break-all">{passData.email || "—"}</span>
          </div>
          <div>
            <span className="text-[10px] uppercase tracking-wider text-[#8ea6c7] block">
              District / State
            </span>
            <span className="font-semibold text-[#f3f7fd]">
              {[passData.district, passData.schoolState].filter(Boolean).join(" · ") || "—"}
            </span>
          </div>
          <div>
            <span className="text-[10px] uppercase tracking-wider text-[#8ea6c7] block">
              Support Requested
            </span>
            <span className="font-semibold text-[#f3f7fd]">{passData.supportRequested}</span>
          </div>
          {passData.bestTimeToCall && (
            <div>
              <span className="text-[10px] uppercase tracking-wider text-[#8ea6c7] block">
                Best Time to Call
              </span>
              <span className="font-semibold text-[#f3f7fd]">
                {passData.bestTimeToCall}
                {passData.timeZone ? ` (${passData.timeZone})` : ""}
              </span>
            </div>
          )}
          {passData.medicalDiagnosis && (
            <div>
              <span className="text-[10px] uppercase tracking-wider text-[#8ea6c7] block">
                Diagnosis / Notes
              </span>
              <span className="font-semibold text-[#f3f7fd]">{passData.medicalDiagnosis}</span>
            </div>
          )}
        </div>

        <div className="space-y-2">
          <span className="text-[10px] font-bold uppercase tracking-widest text-[#dfc284] block">
            Submitted Concerns &amp; Request Details
          </span>
          {passData.concerns.length > 0 ? (
            <ol className="list-decimal pl-5 space-y-1.5 text-sm font-serif text-[#e8effa]">
              {passData.concerns.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ol>
          ) : (
            <p className="text-xs text-[#93a9c7] italic">
              {whyReachedOut || "No detailed concerns submitted yet."}
            </p>
          )}
        </div>
      </div>
    </WaypointWindow>
  );
}
