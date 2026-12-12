import React, { useId, useState } from "react";
import { Calendar, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import VoiceInput from "@/components/VoiceInput";
import {
  WaypointField,
  WaypointFormSection,
  WaypointPrimaryAction,
  WaypointSecondaryButton,
  WaypointWindow,
} from "@/components/ui/WaypointWindow";
import { LEAD_STATUSES, format12Hour, type LeadFormData, type LeadStatus } from "./types";
import { FamilyEnrollmentApprovalModal } from "@/components/enrollment/FamilyEnrollmentApprovalModal";

interface LeadModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingId: number | null;
  formData: LeadFormData;
  setFormData: React.Dispatch<React.SetStateAction<LeadFormData>>;
  onSubmit: (e: React.FormEvent) => void;
  isPending: boolean;
}

export function LeadModal({
  open,
  onOpenChange,
  editingId,
  formData,
  setFormData,
  onSubmit,
  isPending,
}: LeadModalProps) {
  const formId = useId();
  const [isApprovalModalOpen, setIsApprovalModalOpen] = useState(false);

  return (
    <>
      <WaypointWindow
        open={open}
        onOpenChange={onOpenChange}
        title={editingId ? "Edit Lead Record" : "Add New Prospective Lead"}
        variant="medium"
        surface="ivory"
        showClip
        usePlaceMarker
        preventClose={isPending}
        data-testid="lead-editor-window"
        footerLeft={<span>Lead Center Record</span>}
        footer={
          <>
            <WaypointSecondaryButton
              onClick={() => onOpenChange(false)}
              disabled={isPending}
            >
              Cancel
            </WaypointSecondaryButton>
            <WaypointPrimaryAction
              type="submit"
              form={formId}
              isPending={isPending}
              pendingLabel={editingId ? "Updating..." : "Creating..."}
            >
              {editingId ? "Update lead" : "Create lead"}
            </WaypointPrimaryAction>
          </>
        }
      >
        <form id={formId} onSubmit={onSubmit} className="space-y-6">
          {/* Parent Info */}
          <WaypointFormSection sectionId="lead-parent" heading="Parent or guardian" showExtendingRule>
            <div data-waypoint-row="lead-parent-row" className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <WaypointField label="Parent name" htmlFor={`${formId}-pname`}>
                <VoiceInput
                  id={`${formId}-pname`}
                  value={formData.parentName}
                  onChange={(e) => setFormData({ ...formData, parentName: e.target.value })}
                  placeholder="Parent name"
                  className="wp-input"
                />
              </WaypointField>
              <WaypointField label="Parent phone" htmlFor={`${formId}-pphone`}>
                <VoiceInput
                  id={`${formId}-pphone`}
                  value={formData.parentPhone}
                  onChange={(e) => setFormData({ ...formData, parentPhone: e.target.value })}
                  placeholder="(555) 000-0000"
                  className="wp-input"
                />
              </WaypointField>
            </div>
          </WaypointFormSection>

          <div className="wp-doc-divider" aria-hidden="true" />

          {/* Student Info */}
          <WaypointFormSection sectionId="lead-student" heading="Student details" showExtendingRule>
            <div data-waypoint-row="lead-student-row" className="grid grid-cols-1 sm:grid-cols-4 gap-5">
              <WaypointField
                label="Student name"
                htmlFor={`${formId}-sname`}
                className="sm:col-span-2"
              >
                <VoiceInput
                  id={`${formId}-sname`}
                  value={formData.studentName}
                  onChange={(e) => setFormData({ ...formData, studentName: e.target.value })}
                  placeholder="Student name"
                  className="wp-input"
                />
              </WaypointField>
              <WaypointField label="Age" htmlFor={`${formId}-sage`}>
                <input
                  id={`${formId}-sage`}
                  type="number"
                  value={formData.studentAge}
                  onChange={(e) => setFormData({ ...formData, studentAge: e.target.value })}
                  placeholder="10"
                  min={1}
                  max={25}
                  className="wp-input"
                />
              </WaypointField>
              <WaypointField label="Grade" htmlFor={`${formId}-sgrade`}>
                <VoiceInput
                  id={`${formId}-sgrade`}
                  value={formData.studentGrade}
                  onChange={(e) => setFormData({ ...formData, studentGrade: e.target.value })}
                  placeholder="4th Grade"
                  className="wp-input"
                />
              </WaypointField>
            </div>
          </WaypointFormSection>

          <div className="wp-doc-divider" aria-hidden="true" />

          {/* Discovery Call Schedule */}
          <WaypointFormSection
            sectionId="lead-discovery"
            heading="Discovery call schedule"
            headerRight={
              formData.discoveryCallDate ? (
                <button
                  type="button"
                  onClick={() =>
                    setFormData({ ...formData, discoveryCallDate: "", discoveryCallTime: "" })
                  }
                  className="text-xs font-semibold text-[#4B5870] hover:text-[#991B1B] underline underline-offset-2 cursor-pointer"
                >
                  Clear schedule
                </button>
              ) : undefined
            }
          >
            <div data-waypoint-row="lead-call-datetime" className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label htmlFor={`${formId}-cdate`} className="wp-field-label !mb-0">
                      Call date
                    </label>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const today = new Date();
                          const y = today.getFullYear();
                          const m = String(today.getMonth() + 1).padStart(2, "0");
                          const d = String(today.getDate()).padStart(2, "0");
                          setFormData({ ...formData, discoveryCallDate: `${y}-${m}-${d}` });
                        }}
                        className="text-[11px] font-semibold px-2 py-0.5 rounded bg-[#122B47] text-[#F6DF9D] hover:bg-[#1B3A5E] cursor-pointer"
                      >
                        Today
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const tmrw = new Date();
                          tmrw.setDate(tmrw.getDate() + 1);
                          const y = tmrw.getFullYear();
                          const m = String(tmrw.getMonth() + 1).padStart(2, "0");
                          const d = String(tmrw.getDate()).padStart(2, "0");
                          setFormData({ ...formData, discoveryCallDate: `${y}-${m}-${d}` });
                        }}
                        className="text-[11px] font-semibold px-2 py-0.5 rounded bg-[#EFE6D6] text-[#101A30] border border-[#101A30]/20 hover:bg-[#E5D8C1] cursor-pointer"
                      >
                        Tomorrow
                      </button>
                    </div>
                  </div>
                  <input
                    id={`${formId}-cdate`}
                    type="date"
                    value={formData.discoveryCallDate}
                    onChange={(e) => setFormData({ ...formData, discoveryCallDate: e.target.value })}
                    className="wp-input"
                  />
                </div>

                <WaypointField label="Call time (local)" htmlFor={`${formId}-ctime`}>
                  <input
                    id={`${formId}-ctime`}
                    type="time"
                    value={formData.discoveryCallTime}
                    onChange={(e) => setFormData({ ...formData, discoveryCallTime: e.target.value })}
                    className="wp-input"
                  />
                </WaypointField>
              </div>

              {/* Quick Time Presets */}
              <div className="flex items-center gap-1.5 flex-wrap pt-1">
                <span className="text-xs font-medium text-[#4B5870] mr-1">Time presets:</span>
                {[
                  { label: "9:00 AM", value: "09:00" },
                  { label: "10:00 AM", value: "10:00" },
                  { label: "11:30 AM", value: "11:30" },
                  { label: "1:00 PM", value: "13:00" },
                  { label: "2:00 PM", value: "14:00" },
                  { label: "3:30 PM", value: "15:30" },
                  { label: "4:30 PM", value: "16:30" },
                ].map((preset) => (
                  <button
                    key={preset.value}
                    type="button"
                    onClick={() => {
                      let dateVal = formData.discoveryCallDate;
                      if (!dateVal) {
                        const today = new Date();
                        const y = today.getFullYear();
                        const m = String(today.getMonth() + 1).padStart(2, "0");
                        const d = String(today.getDate()).padStart(2, "0");
                        dateVal = `${y}-${m}-${d}`;
                      }
                      setFormData({
                        ...formData,
                        discoveryCallDate: dateVal,
                        discoveryCallTime: preset.value,
                      });
                    }}
                    className={cn(
                      "px-2.5 py-1 text-xs font-semibold rounded-md border transition-all cursor-pointer",
                      formData.discoveryCallTime === preset.value
                        ? "bg-[#122B47] text-[#F6DF9D] border-[#C5A059] shadow-xs"
                        : "bg-[#FCFAF6] hover:bg-[#EFE6D6] text-[#101A30] border-[#101A30]/25"
                    )}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              {/* Live scheduling feedback banner */}
              {formData.discoveryCallDate &&
                (() => {
                  const today = new Date();
                  const y = today.getFullYear();
                  const m = String(today.getMonth() + 1).padStart(2, "0");
                  const d = String(today.getDate()).padStart(2, "0");
                  const isTodayDate = formData.discoveryCallDate === `${y}-${m}-${d}`;

                  return isTodayDate ? (
                    <div className="flex items-center gap-2 p-3 rounded-lg bg-[#FDF7E8] border border-[#C5A059]/65 text-xs text-[#5A3D0A] font-medium">
                      <span className="flex h-2 w-2 rounded-full bg-emerald-600" />
                      <span>
                        Will appear in <strong>Today’s Discovery Calls</strong>
                        {formData.discoveryCallTime
                          ? ` at ${format12Hour(formData.discoveryCallTime)}`
                          : " (Time TBD)"}
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 p-3 rounded-lg bg-[#FCFAF6] border border-[#101A30]/20 text-xs text-[#394761]">
                      <Calendar className="w-3.5 h-3.5 text-[#122B47]" />
                      <span>
                        Will appear in <strong>Upcoming Discovery Calls</strong>:{" "}
                        {formData.discoveryCallDate}
                        {formData.discoveryCallTime
                          ? ` at ${format12Hour(formData.discoveryCallTime)}`
                          : ""}
                      </span>
                    </div>
                  );
                })()}
            </div>
          </WaypointFormSection>

          <div className="wp-doc-divider" aria-hidden="true" />

          {/* Lead Details */}
          <WaypointFormSection sectionId="lead-details" heading="Lead details" showExtendingRule>
            <div data-waypoint-row="lead-source-value" className="grid grid-cols-1 sm:grid-cols-3 gap-5">
              <WaypointField label="Source" htmlFor={`${formId}-source`}>
                <VoiceInput
                  id={`${formId}-source`}
                  value={formData.source}
                  onChange={(e) => setFormData({ ...formData, source: e.target.value })}
                  placeholder="Referral, Website..."
                  className="wp-input"
                />
              </WaypointField>
              <WaypointField label="Deal value ($)" htmlFor={`${formId}-val`}>
                <VoiceInput
                  id={`${formId}-val`}
                  type="number"
                  value={formData.value}
                  onChange={(e) => setFormData({ ...formData, value: e.target.value })}
                  placeholder="10000"
                  className="wp-input"
                />
              </WaypointField>
              <WaypointField label="Status" htmlFor={`${formId}-status`}>
                <select
                  id={`${formId}-status`}
                  value={String(formData.status) || "New"}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      status: e.target.value as LeadStatus,
                    })
                  }
                  className="wp-select"
                >
                  {LEAD_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
              </WaypointField>
            </div>

            <div data-waypoint-row="lead-notes">
              <WaypointField label="Notes" htmlFor={`${formId}-notes`}>
                <VoiceInput
                  id={`${formId}-notes`}
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  placeholder="Add any notes about this lead..."
                  className="wp-input"
                />
              </WaypointField>
            </div>

            {/* Phase 2 Enrollment Approval Action Placement */}
            {editingId && (
              <div className="wp-repeatable-card flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <span className="text-sm font-bold text-[#101A30] block">
                    Enrollment Pipeline
                  </span>
                  <span className="text-xs text-[#4B5870]">
                    {formData.status === "Discovery Completed"
                      ? "Discovery completed — ready for Phase 2 approval"
                      : "Shared enrollment trigger placement"}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsApprovalModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#122B47] text-[#F6DF9D] border border-[#C5A059] text-xs font-semibold hover:bg-[#1A395D] cursor-pointer shadow-sm"
                >
                  <ShieldCheck className="w-4 h-4 text-[#DFBE77]" />
                  <span>Approve for enrollment</span>
                </button>
              </div>
            )}
          </WaypointFormSection>
        </form>
      </WaypointWindow>

      {editingId && (
        <FamilyEnrollmentApprovalModal
          isOpen={isApprovalModalOpen}
          onClose={() => setIsApprovalModalOpen(false)}
          parentContactId={0}
          leadId={editingId}
          familyName={formData.parentName || "Family"}
          studentName={formData.studentName || undefined}
        />
      )}
    </>
  );
}
