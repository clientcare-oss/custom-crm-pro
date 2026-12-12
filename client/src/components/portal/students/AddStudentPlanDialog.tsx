import React, { useId, useState } from "react";
import { Send } from "lucide-react";
import { toast } from "sonner";
import {
  WaypointField,
  WaypointFormSection,
  WaypointPrimaryAction,
  WaypointSecondaryButton,
  WaypointWindow,
} from "@/components/ui/WaypointWindow";

export interface AddStudentPlanDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  familyTitle: string;
}

/**
 * Waypoint Document Holder dialog allowing single-student families to request
 * adding another student to their Waypoint Advocates family plan.
 */
export function AddStudentPlanDialog({
  open,
  onOpenChange,
  familyTitle,
}: AddStudentPlanDialogProps) {
  const formId = useId();
  const [firstName, setFirstName] = useState("");
  const [ageOrGrade, setAgeOrGrade] = useState("");
  const [school, setSchool] = useState("");
  const [notes, setNotes] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = firstName.trim();
    if (!trimmed) {
      toast.error("Please enter your student's first name.");
      return;
    }
    toast.success(`Request received for ${trimmed}`, {
      description:
        "Your Lead Special Education Advocate has been notified to add this student to your family plan.",
    });
    setFirstName("");
    setAgeOrGrade("");
    setSchool("");
    setNotes("");
    onOpenChange(false);
  };

  return (
    <WaypointWindow
      open={open}
      onOpenChange={onOpenChange}
      title="Add a Student to Your Plan"
      description={`Share a few details and your advocate will link their student dossier under ${familyTitle}.`}
      variant="medium"
      surface="ivory"
      showClip
      usePlaceMarker
      data-testid="add-student-plan-window"
      footerLeft={<span>* Required fields</span>}
      footer={
        <>
          <WaypointSecondaryButton onClick={() => onOpenChange(false)}>
            Cancel
          </WaypointSecondaryButton>
          <WaypointPrimaryAction type="submit" form={formId}>
            <Send className="w-4 h-4" />
            <span>Send request to advocate</span>
          </WaypointPrimaryAction>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-6">
        <WaypointFormSection sectionId="add-student" heading="Student details" showExtendingRule>
          <div data-waypoint-row="student-first-name">
            <WaypointField
              label="Student first name"
              htmlFor="mech-add-student-first-name"
              required
            >
              <input
                id="mech-add-student-first-name"
                type="text"
                required
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="Student first name"
                className="wp-input"
              />
            </WaypointField>
          </div>

          <div data-waypoint-row="student-school" className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <WaypointField label="Age or grade" htmlFor="mech-add-student-age">
              <input
                id="mech-add-student-age"
                type="text"
                value={ageOrGrade}
                onChange={(e) => setAgeOrGrade(e.target.value)}
                placeholder="e.g., Age 11 · 5th Grade"
                className="wp-input"
              />
            </WaypointField>
            <WaypointField label="School (optional)" htmlFor="mech-add-student-school">
              <input
                id="mech-add-student-school"
                type="text"
                value={school}
                onChange={(e) => setSchool(e.target.value)}
                placeholder="Current school name"
                className="wp-input"
              />
            </WaypointField>
          </div>

          <div data-waypoint-row="student-notes">
            <WaypointField
              label="Plan type or notes (optional)"
              htmlFor="mech-add-student-notes"
            >
              <textarea
                id="mech-add-student-notes"
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="IEP, 504 Plan, or initial evaluation needs..."
                className="wp-textarea resize-y"
              />
            </WaypointField>
          </div>
        </WaypointFormSection>
      </form>
    </WaypointWindow>
  );
}

export default AddStudentPlanDialog;
