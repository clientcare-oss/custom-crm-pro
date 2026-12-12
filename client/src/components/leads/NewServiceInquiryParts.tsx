/**
 * client/src/components/leads/NewServiceInquiryParts.tsx
 *
 * Waypoint Document Holder sub-sections for Create Family Service Inquiry:
 *  - InquiryParentSection   (Parent or guardian + extending rule, Row 1 & Row 2 tracked individually)
 *  - InquiryStudentCard     (Individual ivory document card with angled navy file tab "Student 1 · Owen")
 *  - InquiryConcernsSection (Main concerns * & Desired outcome row, cleanly tracked)
 *  - InquiryMatchAlertBanner (Warm-ivory compatible duplicate family/lead review banner)
 *  - InquirySavedConfirmation (Saved confirmation card for inline Call Center mode)
 */

import React from "react";
import { AlertCircle, AlertTriangle, CheckCircle2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  WaypointField,
  WaypointFormSection,
  WaypointPrimaryAction,
  WaypointRepeatableDocument,
  WaypointSecondaryButton,
  WaypointSelectionKeys,
  type WaypointSelectionOption,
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

const CONTACT_METHODS: WaypointSelectionOption[] = [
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
    <WaypointFormSection
      sectionId="parent"
      heading="Parent or guardian"
      showExtendingRule
    >
      {/* Row 1: Parent Identity & Direct Contact */}
      <div
        data-waypoint-row="parent-identity"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 lg:gap-6"
      >
        <WaypointField
          label="First name"
          htmlFor={`${formId}-parent-first`}
          required
          error={errors.parentFirstName}
        >
          <input
            ref={firstNameRef}
            id={`${formId}-parent-first`}
            type="text"
            value={parentFirstName}
            onChange={(e) => onFirstNameChange(e.target.value)}
            placeholder="First name"
            autoComplete="given-name"
            required
            aria-required="true"
            aria-invalid={Boolean(errors.parentFirstName) || undefined}
            data-testid="inquiry-parent-first-name"
            className="wp-input"
          />
        </WaypointField>

        <WaypointField
          label="Last name"
          htmlFor={`${formId}-parent-last`}
          required
          error={errors.parentLastName}
        >
          <input
            ref={lastNameRef}
            id={`${formId}-parent-last`}
            type="text"
            value={parentLastName}
            onChange={(e) => onLastNameChange(e.target.value)}
            placeholder="Last name"
            autoComplete="family-name"
            required
            aria-required="true"
            aria-invalid={Boolean(errors.parentLastName) || undefined}
            data-testid="inquiry-parent-last-name"
            className="wp-input"
          />
        </WaypointField>

        <WaypointField
          label="Phone number"
          htmlFor={`${formId}-parent-phone`}
          error={errors.parentContact}
        >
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
        </WaypointField>

        <WaypointField
          label="Email address"
          htmlFor={`${formId}-parent-email`}
        >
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
        </WaypointField>
      </div>

      {/* Row 2: Preferred Contact Method Keys & Best Time to Reach */}
      <div
        data-waypoint-row="parent-reach"
        className="grid grid-cols-1 lg:grid-cols-2 gap-5 lg:gap-6 items-start pt-1"
      >
        <div className="min-w-0">
          <span className="wp-field-label" id={`${formId}-contact-method-label`}>
            Preferred contact method
          </span>
          <WaypointSelectionKeys
            options={CONTACT_METHODS}
            value={preferredContactMethod}
            onChange={onMethodChange}
            ariaLabelledBy={`${formId}-contact-method-label`}
            testIdPrefix="inquiry-contact-method"
          />
        </div>

        <WaypointField
          label="Best time to reach"
          htmlFor={`${formId}-availability`}
        >
          <input
            id={`${formId}-availability`}
            type="text"
            value={availability}
            onChange={(e) => onAvailabilityChange(e.target.value)}
            placeholder="Weekdays after 3 PM"
            data-testid="inquiry-availability"
            className="wp-input"
          />
        </WaypointField>
      </div>
    </WaypointFormSection>
  );
}

export function InquiryStudentCard({
  formId,
  student,
  index,
  canRemove,
  collapsible,
  collapsed,
  onToggleCollapse,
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
  collapsible: boolean;
  collapsed: boolean;
  onToggleCollapse: () => void;
  defaultLastName: string;
  firstNameError?: string;
  firstNameRef: (el: HTMLInputElement | null) => void;
  onChange: (field: keyof Omit<InquiryStudentDraft, "uid">, value: string) => void;
  onRemove: () => void;
}) {
  const cleanFirst = student.firstName.trim();
  const tabLabel = cleanFirst
    ? `Student ${index + 1} · ${cleanFirst}`
    : `Student ${index + 1}`;

  const summaryParts = [
    [cleanFirst, (student.lastName || defaultLastName).trim()].filter(Boolean).join(" "),
    student.gradeLevel.trim() ? `Grade ${student.gradeLevel.trim().replace(/^grade\s+/i, "")}` : "",
    student.iepOr504 || "IEP",
  ].filter(Boolean);

  return (
    <WaypointRepeatableDocument
      rowId={`student-${student.uid}`}
      tabLabel={tabLabel}
      summaryText={summaryParts.join(" · ")}
      collapsible={collapsible}
      collapsed={collapsed}
      onToggleCollapse={onToggleCollapse}
      hasError={Boolean(firstNameError)}
      canRemove={canRemove}
      removeLabel={`Remove Student ${index + 1}`}
      onRemove={onRemove}
      testId={`inquiry-student-card-${index + 1}`}
      tabTestId={`inquiry-student-heading-${index + 1}`}
      removeTestId={`remove-student-btn-${index + 1}`}
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 lg:gap-6">
        <WaypointField
          label="First name"
          htmlFor={`${formId}-stu-first-${student.uid}`}
          required={index === 0}
          error={firstNameError}
        >
          <input
            ref={firstNameRef}
            id={`${formId}-stu-first-${student.uid}`}
            type="text"
            value={student.firstName}
            onChange={(e) => onChange("firstName", e.target.value)}
            placeholder="Student first name"
            required={index === 0}
            aria-required={index === 0 || undefined}
            aria-invalid={Boolean(firstNameError) || undefined}
            data-testid={`inquiry-student-first-name-${index + 1}`}
            className="wp-input"
          />
        </WaypointField>

        <WaypointField
          label="Last name"
          htmlFor={`${formId}-stu-last-${student.uid}`}
        >
          <input
            id={`${formId}-stu-last-${student.uid}`}
            type="text"
            value={student.lastName}
            onChange={(e) => onChange("lastName", e.target.value)}
            placeholder={defaultLastName.trim() ? defaultLastName.trim() : "Last name"}
            data-testid={`inquiry-student-last-name-${index + 1}`}
            className="wp-input"
          />
        </WaypointField>

        <WaypointField
          label="Grade"
          htmlFor={`${formId}-stu-grade-${student.uid}`}
        >
          <input
            id={`${formId}-stu-grade-${student.uid}`}
            type="text"
            value={student.gradeLevel}
            onChange={(e) => onChange("gradeLevel", e.target.value)}
            placeholder="e.g. 5"
            data-testid={`inquiry-student-grade-${index + 1}`}
            className="wp-input"
          />
        </WaypointField>

        <WaypointField
          label="Plan type"
          htmlFor={`${formId}-stu-plan-${student.uid}`}
        >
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
        </WaypointField>
      </div>
    </WaypointRepeatableDocument>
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
    <div className="pt-2 space-y-5">
      <div className="wp-doc-divider" aria-hidden="true" />

      <div
        data-waypoint-row="concerns"
        data-waypoint-section="concerns"
        className="grid grid-cols-1 md:grid-cols-2 gap-6 pb-2"
      >
        <div className="space-y-2.5 min-w-0">
          <label
            htmlFor={`${formId}-concerns`}
            data-waypoint-heading
            className="wp-doc-section-heading block cursor-pointer"
          >
            Main concerns *
          </label>
          <textarea
            ref={concernsRef}
            id={`${formId}-concerns`}
            value={concerns}
            onChange={(e) => onConcernsChange(e.target.value)}
            placeholder="What is happening at school right now? What prompted the family to reach out?"
            rows={4}
            required
            aria-required="true"
            aria-invalid={Boolean(concernsError) || undefined}
            data-testid="inquiry-main-concerns"
            className="wp-textarea resize-y"
          />
          {concernsError && (
            <p role="alert" className="wp-field-error">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{concernsError}</span>
            </p>
          )}
        </div>

        <div className="space-y-2.5 min-w-0">
          <label
            htmlFor={`${formId}-desired-outcome`}
            className="wp-doc-section-heading block cursor-pointer"
          >
            Desired outcome
          </label>
          <textarea
            id={`${formId}-desired-outcome`}
            value={desiredOutcome}
            onChange={(e) => onDesiredOutcomeChange(e.target.value)}
            placeholder="What is the family hoping changes or gets resolved?"
            rows={4}
            data-testid="inquiry-desired-outcome"
            className="wp-textarea resize-y"
          />
        </div>
      </div>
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
      className="wp-repeatable-card p-6 sm:p-7 text-[#101A30] space-y-5"
    >
      <div className="flex items-start gap-4">
        <div className="w-11 h-11 rounded-full bg-emerald-600/15 border border-emerald-700/35 flex items-center justify-center shrink-0 mt-0.5">
          <CheckCircle2 className="w-6 h-6 text-emerald-700" />
        </div>
        <div className="space-y-1">
          <h3 className="wp-doc-section-heading text-xl">
            Inquiry saved · Ready for discovery
          </h3>
          <p className="text-sm text-[#394761] leading-relaxed">
            {parentFirstName} {parentLastName} and {studentCount} student
            {studentCount === 1 ? "" : "s"} are connected to a single Lead Center workspace.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-3 pt-3 border-t border-[#101A30]/15">
        {onDone && (
          <WaypointSecondaryButton onClick={onDone}>
            Done
          </WaypointSecondaryButton>
        )}
        <WaypointPrimaryAction
          data-testid="open-in-lead-center-btn"
          onClick={() => onOpenLeadCenter(`/leads/${leadId}/${stage || "inquiry"}`)}
        >
          Go to Lead Center →
        </WaypointPrimaryAction>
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
      className="rounded-lg border border-[#B88D3D]/70 bg-[#FDF7E8] p-4 space-y-3 shadow-sm"
    >
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="w-4 h-4 text-[#9A6B16] shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="text-xs sm:text-sm font-bold text-[#6E490A]">
            Matching family or lead record found
          </p>
          <p className="text-xs text-[#3C4A63] leading-relaxed">
            Review the matching record below. Choose to open or update the existing family record, or keep them separate if this is a different family.
          </p>
        </div>
      </div>

      <div className="space-y-2">
        {matches.map((m) => (
          <div
            key={m.contactId}
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-[#101A30]/15 bg-[#FCFAF6] p-3"
          >
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-bold text-[#101A30]">
                  {m.parentName}
                </span>
                <Badge className="bg-[#122B47] text-[#FFE394] border-[#C5A059]/60 text-[11px]">
                  Stage: {m.stageLabel}
                </Badge>
                {m.isAmbiguous && (
                  <Badge className="bg-blue-100 text-blue-900 border-blue-300 text-[11px]">
                    Ambiguous match — verify before merging
                  </Badge>
                )}
              </div>
              <p className="text-xs text-[#4B5870]">
                {m.reason}
                {m.students.length > 0
                  ? ` · Students: ${m.students.map((s) => s.name).join(", ")}`
                  : ""}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {m.leadId ? (
                <WaypointPrimaryAction
                  data-testid={`match-open-lead-${m.leadId}`}
                  onClick={() => onOpenLead(m.leadId!, m.currentStage || "inquiry")}
                  className="!min-h-[34px] !px-3.5 !text-xs"
                >
                  Open in Lead Center →
                </WaypointPrimaryAction>
              ) : (
                <WaypointPrimaryAction
                  onClick={() => onUseExistingFamily(m.contactId)}
                  className="!min-h-[34px] !px-3.5 !text-xs"
                >
                  Use Existing Family
                </WaypointPrimaryAction>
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
          className="text-xs font-semibold text-[#122B47] hover:text-[#08172B] underline underline-offset-2 cursor-pointer"
        >
          Not the same family — create separate record
        </button>
      </div>
    </div>
  );
}
