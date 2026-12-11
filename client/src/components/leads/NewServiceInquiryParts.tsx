/**
 * client/src/components/leads/NewServiceInquiryParts.tsx
 *
 * Modular UI sub-sections for Create Family Service Inquiry:
 *  - Saved confirmation view ("Inquiry saved · Ready for discovery")
 *  - Existing Contact / Lead duplicate match review panel
 *  - Tracked Student card row (each student card exposes its own brass marker heading)
 */

import React from "react";
import { AlertTriangle, CheckCircle2, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  WaypointBrassButton,
  WaypointSecondaryButton,
} from "@/components/ui/WaypointWindow";

export interface InquiryStudentDraft {
  uid: string;
  firstName: string;
  lastName: string;
  gradeLevel: string;
  schoolName: string;
  iepOr504: string;
}

export interface InquiryPotentialMatch {
  contactId: number;
  parentName: string;
  stageLabel: string;
  currentStage?: string | null;
  leadId?: number | null;
  isAmbiguous?: boolean;
  reason: string;
  students: Array<{ name: string }>;
}

const CONTACT_METHODS: Array<{ label: string; value: string }> = [
  { label: "Phone", value: "Phone" },
  { label: "Email", value: "Email" },
  { label: "Text", value: "Text / SMS" },
];

export function InquiryParentSection({
  formId,
  parentFirstName,
  parentLastName,
  parentPhone,
  parentEmail,
  preferredContactMethod,
  availability,
  errors,
  firstNameRef,
  lastNameRef,
  phoneRef,
  onFirstNameChange,
  onLastNameChange,
  onPhoneChange,
  onEmailChange,
  onMethodChange,
  onAvailabilityChange,
}: {
  formId: string;
  parentFirstName: string;
  parentLastName: string;
  parentPhone: string;
  parentEmail: string;
  preferredContactMethod: string;
  availability: string;
  errors: { parentFirstName?: string; parentLastName?: string; parentContact?: string };
  firstNameRef: React.RefObject<HTMLInputElement | null>;
  lastNameRef: React.RefObject<HTMLInputElement | null>;
  phoneRef: React.RefObject<HTMLInputElement | null>;
  onFirstNameChange: (v: string) => void;
  onLastNameChange: (v: string) => void;
  onPhoneChange: (v: string) => void;
  onEmailChange: (v: string) => void;
  onMethodChange: (v: string) => void;
  onAvailabilityChange: (v: string) => void;
}) {
  return (
    <section data-waypoint-section="parent" className="space-y-3">
      <h3 data-waypoint-heading className="wp-section-heading">
        Parent or guardian
      </h3>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <label htmlFor={`${formId}-parent-first`} className="wp-field-label">
            First name *
          </label>
          <input
            ref={firstNameRef}
            id={`${formId}-parent-first`}
            type="text"
            value={parentFirstName}
            onChange={(e) => onFirstNameChange(e.target.value)}
            placeholder="e.g. Sarah"
            autoComplete="given-name"
            required
            aria-required="true"
            aria-invalid={Boolean(errors.parentFirstName) || undefined}
            data-testid="inquiry-parent-first-name"
            className="wp-input"
          />
          {errors.parentFirstName && (
            <p role="alert" className="mt-1 text-[11px] text-amber-300">
              {errors.parentFirstName}
            </p>
          )}
        </div>

        <div>
          <label htmlFor={`${formId}-parent-last`} className="wp-field-label">
            Last name *
          </label>
          <input
            ref={lastNameRef}
            id={`${formId}-parent-last`}
            type="text"
            value={parentLastName}
            onChange={(e) => onLastNameChange(e.target.value)}
            placeholder="e.g. Sheep"
            autoComplete="family-name"
            required
            aria-required="true"
            aria-invalid={Boolean(errors.parentLastName) || undefined}
            data-testid="inquiry-parent-last-name"
            className="wp-input"
          />
          {errors.parentLastName && (
            <p role="alert" className="mt-1 text-[11px] text-amber-300">
              {errors.parentLastName}
            </p>
          )}
        </div>

        <div>
          <label htmlFor={`${formId}-parent-phone`} className="wp-field-label">
            Phone number
          </label>
          <input
            ref={phoneRef}
            id={`${formId}-parent-phone`}
            type="tel"
            value={parentPhone}
            onChange={(e) => onPhoneChange(e.target.value)}
            placeholder="(404) 555-0192"
            autoComplete="tel"
            aria-invalid={Boolean(errors.parentContact) || undefined}
            data-testid="inquiry-parent-phone"
            className="wp-input"
          />
          {errors.parentContact && (
            <p role="alert" className="mt-1 text-[11px] text-amber-300">
              {errors.parentContact}
            </p>
          )}
        </div>

        <div>
          <label htmlFor={`${formId}-parent-email`} className="wp-field-label">
            Email address
          </label>
          <input
            id={`${formId}-parent-email`}
            type="email"
            value={parentEmail}
            onChange={(e) => onEmailChange(e.target.value)}
            placeholder="parent@example.com"
            autoComplete="email"
            aria-invalid={Boolean(errors.parentContact) || undefined}
            data-testid="inquiry-parent-email"
            className="wp-input"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
        <div>
          <span className="wp-field-label" id={`${formId}-contact-method-label`}>
            Preferred contact method
          </span>
          <div
            role="group"
            aria-labelledby={`${formId}-contact-method-label`}
            className="flex flex-wrap items-center gap-2"
          >
            {CONTACT_METHODS.map((m) => {
              const selected = preferredContactMethod === m.value;
              return (
                <button
                  key={m.value}
                  type="button"
                  aria-pressed={selected}
                  data-selected={selected ? "true" : "false"}
                  onClick={() => onMethodChange(m.value)}
                  className="wp-choice-pill"
                >
                  {m.label}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label htmlFor={`${formId}-availability`} className="wp-field-label">
            Best time to reach
          </label>
          <input
            id={`${formId}-availability`}
            type="text"
            value={availability}
            onChange={(e) => onAvailabilityChange(e.target.value)}
            placeholder="e.g. Weekday mornings before 11am"
            data-testid="inquiry-availability"
            className="wp-input"
          />
        </div>
      </div>
    </section>
  );
}

export function InquiryStudentCard({
  formId,
  student,
  index,
  canRemove,
  defaultLastName,
  firstNameError,
  firstNameRef,
  onChange,
  onRemove,
}: {
  formId: string;
  student: InquiryStudentDraft;
  index: number;
  canRemove: boolean;
  defaultLastName: string;
  firstNameError?: string;
  firstNameRef: (el: HTMLInputElement | null) => void;
  onChange: (field: keyof Omit<InquiryStudentDraft, "uid">, value: string) => void;
  onRemove: () => void;
}) {
  return (
    <section
      data-waypoint-section={`student-${student.uid}`}
      data-testid={`inquiry-student-card-${index + 1}`}
      className="wp-recessed-group p-3.5 space-y-2.5"
    >
      <div className="flex items-center justify-between gap-2">
        <h4
          data-waypoint-heading
          data-testid={`inquiry-student-heading-${index + 1}`}
          className="wp-subsection-heading"
        >
          Student {index + 1}
        </h4>
        {canRemove && (
          <button
            type="button"
            onClick={onRemove}
            aria-label={`Remove Student ${index + 1}`}
            data-testid={`remove-student-btn-${index + 1}`}
            className="inline-flex items-center gap-1 text-xs text-[#9FB2CA] hover:text-rose-300 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span className="sr-only sm:not-sr-only">Remove</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <label
            htmlFor={`${formId}-stu-first-${student.uid}`}
            className="wp-field-label"
          >
            First name{index === 0 ? " *" : ""}
          </label>
          <input
            ref={firstNameRef}
            id={`${formId}-stu-first-${student.uid}`}
            type="text"
            value={student.firstName}
            onChange={(e) => onChange("firstName", e.target.value)}
            placeholder="Student First Name"
            required={index === 0}
            aria-required={index === 0 || undefined}
            aria-invalid={Boolean(firstNameError) || undefined}
            data-testid={`inquiry-student-first-name-${index + 1}`}
            className="wp-input"
          />
          {firstNameError && (
            <p role="alert" className="mt-1 text-[11px] text-amber-300">
              {firstNameError}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor={`${formId}-stu-last-${student.uid}`}
            className="wp-field-label"
          >
            Last name
          </label>
          <input
            id={`${formId}-stu-last-${student.uid}`}
            type="text"
            value={student.lastName}
            onChange={(e) => onChange("lastName", e.target.value)}
            placeholder={defaultLastName.trim() ? defaultLastName.trim() : "Last Name"}
            data-testid={`inquiry-student-last-name-${index + 1}`}
            className="wp-input"
          />
        </div>

        <div>
          <label
            htmlFor={`${formId}-stu-grade-${student.uid}`}
            className="wp-field-label"
          >
            Grade
          </label>
          <input
            id={`${formId}-stu-grade-${student.uid}`}
            type="text"
            value={student.gradeLevel}
            onChange={(e) => onChange("gradeLevel", e.target.value)}
            placeholder="Grade (e.g. Grade 5)"
            data-testid={`inquiry-student-grade-${index + 1}`}
            className="wp-input"
          />
        </div>

        <div>
          <label
            htmlFor={`${formId}-stu-plan-${student.uid}`}
            className="wp-field-label"
          >
            Plan type
          </label>
          <select
            id={`${formId}-stu-plan-${student.uid}`}
            value={student.iepOr504}
            onChange={(e) => onChange("iepOr504", e.target.value)}
            data-testid={`inquiry-student-plan-${index + 1}`}
            className="wp-select"
          >
            <option value="IEP">IEP</option>
            <option value="504 Plan">504 Plan</option>
            <option value="Evaluation Needed">Seeking Evaluation</option>
            <option value="General">Unsure / Other</option>
          </select>
        </div>
      </div>
    </section>
  );
}

export function InquiryConcernsSection({
  formId,
  concerns,
  desiredOutcome,
  concernsError,
  concernsRef,
  onConcernsChange,
  onDesiredOutcomeChange,
}: {
  formId: string;
  concerns: string;
  desiredOutcome: string;
  concernsError?: string;
  concernsRef: React.RefObject<HTMLTextAreaElement | null>;
  onConcernsChange: (v: string) => void;
  onDesiredOutcomeChange: (v: string) => void;
}) {
  return (
    <div className="pt-4 border-t border-[rgba(141,171,206,0.24)] grid grid-cols-1 md:grid-cols-2 gap-4">
      <section data-waypoint-section="concerns" className="space-y-2">
        <label
          htmlFor={`${formId}-concerns`}
          data-waypoint-heading
          className="wp-section-heading block cursor-pointer"
        >
          Main concerns *
        </label>
        <textarea
          ref={concernsRef}
          id={`${formId}-concerns`}
          value={concerns}
          onChange={(e) => onConcernsChange(e.target.value)}
          placeholder="What is happening at school right now? What prompted the family to reach out?"
          rows={3}
          required
          aria-required="true"
          aria-invalid={Boolean(concernsError) || undefined}
          data-testid="inquiry-main-concerns"
          className="wp-textarea resize-none"
        />
        {concernsError && (
          <p role="alert" className="text-[11px] text-amber-300">
            {concernsError}
          </p>
        )}
      </section>

      <section data-waypoint-section="outcome" className="space-y-2">
        <label
          htmlFor={`${formId}-desired-outcome`}
          data-waypoint-heading
          className="wp-section-heading block cursor-pointer"
        >
          Desired outcome
        </label>
        <textarea
          id={`${formId}-desired-outcome`}
          value={desiredOutcome}
          onChange={(e) => onDesiredOutcomeChange(e.target.value)}
          placeholder="What is the family hoping changes or gets resolved?"
          rows={3}
          data-testid="inquiry-desired-outcome"
          className="wp-textarea resize-none"
        />
      </section>
    </div>
  );
}

export function InquirySavedConfirmation({
  parentFirstName,
  parentLastName,
  studentCount,
  leadId,
  stage,
  onOpenLeadCenter,
  onDone,
}: {
  parentFirstName: string;
  parentLastName: string;
  studentCount: number;
  leadId: number;
  stage: string;
  onOpenLeadCenter: (path: string) => void;
  onDone?: () => void;
}) {
  return (
    <div
      data-testid="inquiry-saved-confirmation"
      className="wp-recessed-group p-6 text-[#F5F0E3] space-y-5"
    >
      <div className="flex items-start gap-3.5">
        <div className="w-10 h-10 rounded-full bg-emerald-500/15 border border-emerald-400/45 flex items-center justify-center shrink-0 mt-0.5">
          <CheckCircle2 className="w-5 h-5 text-emerald-400" />
        </div>
        <div className="space-y-1">
          <h3 className="wp-section-heading text-lg">
            Inquiry saved · Ready for discovery
          </h3>
          <p className="text-xs sm:text-sm text-[#B8C7DC] leading-relaxed">
            {parentFirstName} {parentLastName} and {studentCount} student
            {studentCount === 1 ? "" : "s"} are connected to a single Lead Center workspace.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-[rgba(141,171,206,0.2)]">
        {onDone && (
          <WaypointSecondaryButton onClick={onDone}>
            Done
          </WaypointSecondaryButton>
        )}
        <WaypointBrassButton
          data-testid="open-in-lead-center-btn"
          onClick={() => onOpenLeadCenter(`/leads/${leadId}/${stage || "inquiry"}`)}
        >
          Go to Lead Center →
        </WaypointBrassButton>
      </div>
    </div>
  );
}

export function InquiryMatchAlertBanner({
  matches,
  onOpenLead,
  onUseExistingFamily,
  onBypass,
}: {
  matches: InquiryPotentialMatch[];
  onOpenLead: (leadId: number, stage: string) => void;
  onUseExistingFamily: (contactId: number) => void;
  onBypass: () => void;
}) {
  return (
    <div
      data-testid="inquiry-match-alert"
      className="rounded-lg border border-[#D4AE5E]/55 bg-[#081A33] p-3.5 space-y-3"
    >
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="w-4 h-4 text-[#FFE394] shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="text-xs font-semibold text-[#FFE394]">
            Matching family or lead record found
          </p>
          <p className="text-xs text-[#C6D4E6]">
            Review the matching record below. Choose to open or update the existing family record, or keep them separate if this is a different family.
          </p>
        </div>
      </div>

      <div className="space-y-2">
        {matches.map((m) => (
          <div
            key={m.contactId}
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-lg border border-[rgba(141,171,206,0.28)] bg-[#061326] p-3"
          >
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-semibold text-[#FFF4D4]">
                  {m.parentName}
                </span>
                <Badge className="bg-[#102347] text-[#FFE394] border-[#D4AF37]/40 text-[10px]">
                  Stage: {m.stageLabel}
                </Badge>
                {m.isAmbiguous && (
                  <Badge className="bg-blue-950/70 text-blue-200 border-blue-400/30 text-[10px]">
                    Ambiguous match — verify before merging
                  </Badge>
                )}
              </div>
              <p className="text-[11px] text-[#9FB2CA]">
                {m.reason}
                {m.students.length > 0
                  ? ` · Students: ${m.students.map((s) => s.name).join(", ")}`
                  : ""}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {m.leadId ? (
                <WaypointBrassButton
                  data-testid={`match-open-lead-${m.leadId}`}
                  onClick={() => onOpenLead(m.leadId!, m.currentStage || "inquiry")}
                  className="!min-h-[30px] !px-3 !text-xs"
                >
                  Open in Lead Center →
                </WaypointBrassButton>
              ) : (
                <WaypointBrassButton
                  onClick={() => onUseExistingFamily(m.contactId)}
                  className="!min-h-[30px] !px-3 !text-xs"
                >
                  Use Existing Family
                </WaypointBrassButton>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="flex items-center justify-end">
        <button
          type="button"
          data-testid="create-separate-inquiry-btn"
          onClick={onBypass}
          className="text-xs text-[#C6D4E6] hover:text-[#FFF4D4] underline underline-offset-2 cursor-pointer"
        >
          Not the same family — create separate record
        </button>
      </div>
    </div>
  );
}
