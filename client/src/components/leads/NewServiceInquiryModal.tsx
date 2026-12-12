/**
 * client/src/components/leads/NewServiceInquiryModal.tsx
 *
 * Waypoint Lead Center — Create Family Service Inquiry (Reference Document Holder Window).
 *
 * Implements the complete approved Waypoint Document Holder experience:
 *  - Raised midnight-navy holder (#000820 / #122B47), 4 brushed-brass corner brackets
 *  - Raised champagne-gold serif title + exact-width underline + recessed Close x control
 *  - Centered 4K brushed-brass spring document clip + illuminated warm-ivory paper (#F4ECDE)
 *  - Recessed left track + fine brass guide rod + 4K row-by-row brass triangular pointer
 *  - Tactile Phone / Email / Text selection keys (accessible radio group)
 *  - Multi-student individual ivory cards with angled navy file folder tabs ("Student 1 · Owen")
 *    plus collapsible completed student tabs (never collapsing cards with validation errors)
 *  - Permanent midnight-navy lower action ledge (* Required fields + brushed-gold "Create inquiry")
 *  - Confirmed server-side completion sequence (emerald jeweled lens + clip lift + smooth withdrawal)
 *  - Preserves ALL existing fields, validation, DoNotServe guard, duplicate matching, & call-center reuse
 */

import React, { useEffect, useId, useRef, useState } from "react";
import { trpc } from "@/lib/trpc";
import { AlertCircle, Plus } from "lucide-react";
import { toast } from "sonner";
import { useLocation } from "wouter";
import { DoNotServeChannelGuard } from "@/components/do-not-serve/DoNotServeChannelGuard";
import { hasUnresolvedMatch } from "@/components/do-not-serve/doNotServeStyles";
import {
  WaypointPrimaryAction,
  WaypointSecondaryButton,
  WaypointWindow,
} from "@/components/ui/WaypointWindow";
import { useWaypointPlaceMarker } from "@/components/ui/WaypointPlaceMarker";
import {
  InquiryConcernsSection,
  InquiryMatchAlertBanner,
  InquiryParentSection,
  InquirySavedConfirmation,
  InquiryStudentCard,
  type InquiryStudentDraft,
} from "./NewServiceInquiryParts";

export type { InquiryStudentDraft };

type FieldErrorKey =
  | "parentFirstName"
  | "parentLastName"
  | "parentContact"
  | "studentFirstName"
  | "concerns";

interface NewServiceInquiryFormProps {
  formId?: string;
  initialPhone?: string;
  initialName?: string;
  originatingCallLogId?: number;
  initialCallNotes?: string;
  onSuccess?: (result: {
    leadId: number;
    parentContactId: number;
    stage: string;
  }) => void;
  onCancel?: () => void;
  /** Hide the inline submit footer when hosted inside WaypointWindow's anchored action ledge. */
  hideInlineFooter?: boolean;
  onPendingChange?: (pending: boolean) => void;
  onDirtyChange?: (dirty: boolean) => void;
  onSavedChange?: (saved: boolean) => void;
  onValidationCountChange?: (count: number) => void;
  compact?: boolean;
}

function createStudentDraft(defaultLastName = ""): InquiryStudentDraft {
  return {
    uid: `stu_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    firstName: "",
    lastName: defaultLastName,
    gradeLevel: "",
    schoolName: "",
    iepOr504: "IEP",
  };
}

export function NewServiceInquiryForm({
  formId: externalFormId,
  initialPhone = "",
  initialName = "",
  originatingCallLogId,
  initialCallNotes = "",
  onSuccess,
  onCancel,
  hideInlineFooter = false,
  onPendingChange,
  onDirtyChange,
  onSavedChange,
  onValidationCountChange,
  compact = false,
}: NewServiceInquiryFormProps) {
  const generatedId = useId();
  const formId = externalFormId || `family-inquiry-form-${generatedId}`;
  const [, setLocation] = useLocation();
  const utils = trpc.useUtils();
  const marker = useWaypointPlaceMarker();

  const nameParts = initialName.trim().split(/\s+/);
  const [parentFirstName, setParentFirstName] = useState(nameParts[0] || "");
  const [parentLastName, setParentLastName] = useState(
    nameParts.slice(1).join(" ") || ""
  );
  const [parentPhone, setParentPhone] = useState(initialPhone);
  const [parentEmail, setParentEmail] = useState("");
  const [preferredContactMethod, setPreferredContactMethod] = useState("Phone");
  const [availability, setAvailability] = useState("");

  const [students, setStudents] = useState<InquiryStudentDraft[]>(() => [
    createStudentDraft(""),
  ]);
  const [collapsedStudentUids, setCollapsedStudentUids] = useState<Record<string, boolean>>({});

  const [concerns, setConcerns] = useState("");
  const [desiredOutcome, setDesiredOutcome] = useState("");
  const [callNotes] = useState(initialCallNotes);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<FieldErrorKey, string>>>({});
  const [bypassMatchCheck, setBypassMatchCheck] = useState(false);
  const [savedResult, setSavedResult] = useState<{
    leadId: number;
    parentContactId: number;
    stage: string;
    confirmation: string;
  } | null>(null);

  // Field refs for deterministic focus & row-by-row marker alignment
  const parentFirstNameRef = useRef<HTMLInputElement | null>(null);
  const parentLastNameRef = useRef<HTMLInputElement | null>(null);
  const parentPhoneRef = useRef<HTMLInputElement | null>(null);
  const concernsRef = useRef<HTMLTextAreaElement | null>(null);
  const studentFirstNameRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const pendingFocusStudentUidRef = useRef<string | null>(null);

  const isDirty = Boolean(
    parentFirstName.trim() !== (nameParts[0] || "") ||
      parentLastName.trim() !== (nameParts.slice(1).join(" ") || "") ||
      parentPhone.trim() !== initialPhone.trim() ||
      parentEmail.trim() ||
      availability.trim() ||
      concerns.trim() ||
      desiredOutcome.trim() ||
      students.length > 1 ||
      students.some(
        (s) => s.firstName.trim() || s.lastName.trim() || s.gradeLevel.trim()
      )
  );

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  useEffect(() => {
    onSavedChange?.(Boolean(savedResult));
  }, [savedResult, onSavedChange]);

  useEffect(() => {
    onValidationCountChange?.(Object.keys(fieldErrors).length);
  }, [fieldErrors, onValidationCountChange]);

  // Focus newly added student's first field & glide brass pointer straight to that student's row
  useEffect(() => {
    const uid = pendingFocusStudentUidRef.current;
    if (!uid) return;
    pendingFocusStudentUidRef.current = null;
    requestAnimationFrame(() => {
      const input = studentFirstNameRefs.current[uid];
      if (!input) return;
      const reducedMotion =
        typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      input.scrollIntoView({
        block: "nearest",
        behavior: reducedMotion ? "auto" : "smooth",
      });
      input.focus({ preventScroll: true });
      marker?.setActiveTarget(`student-${uid}`, { instant: false });
      window.setTimeout(() => {
        marker?.recalculatePosition({ instant: true });
      }, 240);
    });
  }, [students, marker]);

  const shouldCheckMatches = Boolean(
    (parentEmail.trim().length > 4 ||
      parentPhone.replace(/\D/g, "").length >= 10 ||
      (parentFirstName.trim().length > 1 && parentLastName.trim().length > 1)) &&
      !savedResult
  );

  const { data: matchData } = trpc.leads.checkMatches.useQuery(
    {
      parentFirstName: parentFirstName.trim(),
      parentLastName: parentLastName.trim(),
      parentEmail: parentEmail.trim(),
      parentPhone: parentPhone.trim(),
      studentName: students[0]?.firstName?.trim(),
    },
    { enabled: shouldCheckMatches }
  );

  const potentialMatches = matchData?.matches || [];

  const candidateFullName = `${parentFirstName} ${parentLastName}`.trim();
  const { data: dnsEvaluation } = trpc.doNotServe.evaluateCandidate.useQuery(
    {
      fullName: candidateFullName || undefined,
      phone: parentPhone.trim() || undefined,
      email: parentEmail.trim() || undefined,
      channel: "new_inquiry_form",
      targetEntityType: "inquiry_draft",
      targetEntityId:
        parentPhone.trim() || parentEmail.trim() || candidateFullName || "inquiry",
    },
    { enabled: shouldCheckMatches }
  );

  const createInquiryMutation = trpc.leads.createInquiry.useMutation({
    onSuccess: (res) => {
      utils.leads.list.invalidate();
      utils.leads.listHydrated.invalidate();
      utils.contacts.list.invalidate();
      utils.callLogs.listAll.invalidate();
      utils.callLogs.listUnassigned.invalidate();
      utils.callLogs.unassignedCount.invalidate();
      if (!hideInlineFooter) {
        setSavedResult({
          leadId: res.leadId,
          parentContactId: res.parentContactId,
          stage: res.stage || "inquiry",
          confirmation: res.confirmation || "Inquiry saved · Ready for discovery",
        });
      }
      toast.success("Inquiry saved · Ready for discovery");
      onSuccess?.({
        leadId: res.leadId,
        parentContactId: res.parentContactId,
        stage: res.stage || "inquiry",
      });
    },
    onError: (err) => {
      toast.error(err.message || "Failed to save service inquiry");
    },
  });

  useEffect(() => {
    onPendingChange?.(createInquiryMutation.isPending);
  }, [createInquiryMutation.isPending, onPendingChange]);

  const clearFieldError = (key: FieldErrorKey) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const focusFieldWithMarker = (el: HTMLElement | null, rowId: string) => {
    if (!el) return;
    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({
      block: "nearest",
      behavior: reducedMotion ? "auto" : "smooth",
    });
    el.focus({ preventScroll: true });
    marker?.setActiveTarget(rowId, { instant: false });
    window.setTimeout(() => {
      marker?.recalculatePosition({ instant: true });
    }, 200);
  };

  const handleAddStudent = () => {
    const nextStudent = createStudentDraft(parentLastName.trim());
    pendingFocusStudentUidRef.current = nextStudent.uid;
    setStudents((prev) => [...prev, nextStudent]);
  };

  const handleRemoveStudent = (idx: number) => {
    if (students.length <= 1) return;
    const removed = students[idx];
    const fallback = students[Math.max(0, idx - 1)];
    setStudents((prev) => prev.filter((_, i) => i !== idx));
    if (removed) {
      delete studentFirstNameRefs.current[removed.uid];
      setCollapsedStudentUids((prev) => {
        if (!prev[removed.uid]) return prev;
        const next = { ...prev };
        delete next[removed.uid];
        return next;
      });
    }
    if (fallback) {
      requestAnimationFrame(() => {
        marker?.setActiveTarget(`student-${fallback.uid}`, { instant: false });
      });
    }
  };

  const handleToggleStudentCollapse = (uid: string) => {
    setCollapsedStudentUids((prev) => ({
      ...prev,
      [uid]: !prev[uid],
    }));
    requestAnimationFrame(() => {
      marker?.setActiveTarget(`student-${uid}`, { instant: false });
      window.setTimeout(() => marker?.recalculatePosition({ instant: true }), 180);
    });
  };

  const handleStudentChange = (
    idx: number,
    field: keyof Omit<InquiryStudentDraft, "uid">,
    value: string
  ) => {
    if (field === "firstName" && value.trim()) {
      clearFieldError("studentFirstName");
    }
    setStudents((prev) =>
      prev.map((s, i) => (i === idx ? { ...s, [field]: value } : s))
    );
  };

  const submitInquiry = (options?: {
    existingContactId?: number;
    forceCreateSeparate?: boolean;
  }) => {
    if (createInquiryMutation.isPending) return;

    const nextErrors: Partial<Record<FieldErrorKey, string>> = {};
    if (!parentFirstName.trim()) {
      nextErrors.parentFirstName = "Enter the parent or guardian's first name.";
    }
    if (!parentLastName.trim()) {
      nextErrors.parentLastName = "Enter the parent or guardian's last name.";
    }
    if (!parentPhone.trim() && !parentEmail.trim()) {
      nextErrors.parentContact = "Provide a phone number or email address.";
    }

    const validStudents = students
      .filter((s) => s.firstName.trim())
      .map((s) => ({
        firstName: s.firstName.trim(),
        lastName: (s.lastName || parentLastName || "").trim(),
        gradeLevel: s.gradeLevel.trim() || undefined,
        schoolName: s.schoolName.trim() || undefined,
        iepOr504: s.iepOr504 || "IEP",
      }));

    if (validStudents.length === 0) {
      nextErrors.studentFirstName = "Enter at least one student's first name.";
    }
    if (!concerns.trim()) {
      nextErrors.concerns = "Describe the family's main concerns.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      if (nextErrors.parentFirstName) {
        toast.error(nextErrors.parentFirstName);
        focusFieldWithMarker(parentFirstNameRef.current, "parent-identity");
      } else if (nextErrors.parentLastName) {
        toast.error(nextErrors.parentLastName);
        focusFieldWithMarker(parentLastNameRef.current, "parent-identity");
      } else if (nextErrors.parentContact) {
        toast.error(nextErrors.parentContact);
        focusFieldWithMarker(parentPhoneRef.current, "parent-identity");
      } else if (nextErrors.studentFirstName) {
        toast.error(nextErrors.studentFirstName);
        const firstStu = students[0];
        if (firstStu) {
          // Ensure Student 1 is expanded when it has a validation error
          setCollapsedStudentUids((prev) => ({ ...prev, [firstStu.uid]: false }));
          requestAnimationFrame(() => {
            focusFieldWithMarker(
              studentFirstNameRefs.current[firstStu.uid] ?? null,
              `student-${firstStu.uid}`
            );
          });
        }
      } else if (nextErrors.concerns) {
        toast.error(nextErrors.concerns);
        focusFieldWithMarker(concernsRef.current, "concerns");
      }
      return;
    }

    setFieldErrors({});
    createInquiryMutation.mutate({
      existingContactId: options?.existingContactId,
      forceCreateSeparate: options?.forceCreateSeparate || bypassMatchCheck,
      parent: {
        firstName: parentFirstName.trim(),
        lastName: parentLastName.trim() || "Family",
        phone: parentPhone.trim() || undefined,
        email: parentEmail.trim() || undefined,
        preferredContactMethod,
        availability: availability.trim() || undefined,
      },
      students: validStudents,
      concerns: concerns.trim(),
      desiredOutcome: desiredOutcome.trim(),
      source: originatingCallLogId ? "Call Center Inquiry" : "Lead Center Inquiry",
      originatingCallLogId,
      callNotes: callNotes.trim() || undefined,
    });
  };

  if (savedResult) {
    return (
      <div className={!hideInlineFooter ? "wp-surface-ivory" : undefined}>
        <InquirySavedConfirmation
          parentFirstName={parentFirstName}
          parentLastName={parentLastName}
          studentCount={students.filter((s) => s.firstName.trim()).length}
          leadId={savedResult.leadId}
          stage={savedResult.stage}
          onOpenLeadCenter={(path) => setLocation(path)}
          onDone={onCancel}
        />
      </div>
    );
  }

  const formContent = (
    <form
      id={formId}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        submitInquiry();
      }}
      data-testid="new-service-inquiry-form"
      className={compact ? "space-y-6" : "space-y-7"}
    >
      {/* Shared Do Not Serve Match Guard */}
      {hasUnresolvedMatch(dnsEvaluation) && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-[#B88D3D]/65 bg-[#FDF7E8] px-4 py-3 shadow-sm">
          <span className="text-xs sm:text-sm font-medium text-[#5A3D0A]">
            Restricted record alert detected. Verify details before saving or scheduling.
          </span>
          <DoNotServeChannelGuard
            evaluation={dnsEvaluation}
            channel="new_inquiry_form"
            targetEntityType="inquiry_draft"
            targetEntityId={
              parentPhone.trim() || parentEmail.trim() || candidateFullName || "inquiry"
            }
          />
        </div>
      )}

      {/* Existing Contact / Lead Match Warning Banner */}
      {potentialMatches.length > 0 && !bypassMatchCheck && (
        <InquiryMatchAlertBanner
          matches={potentialMatches}
          onOpenLead={(leadId, stage) => setLocation(`/leads/${leadId}/${stage}`)}
          onUseExistingFamily={(contactId) => submitInquiry({ existingContactId: contactId })}
          onBypass={() => setBypassMatchCheck(true)}
        />
      )}

      {/* ── SECTION 1: Parent or guardian (Row 1 + Row 2 independently tracked) ── */}
      <InquiryParentSection
        formId={formId}
        parentFirstName={parentFirstName}
        parentLastName={parentLastName}
        parentPhone={parentPhone}
        parentEmail={parentEmail}
        preferredContactMethod={preferredContactMethod}
        availability={availability}
        errors={fieldErrors}
        firstNameRef={parentFirstNameRef}
        lastNameRef={parentLastNameRef}
        phoneRef={parentPhoneRef}
        onFirstNameChange={(v) => {
          setParentFirstName(v);
          if (v.trim()) clearFieldError("parentFirstName");
        }}
        onLastNameChange={(v) => {
          setParentLastName(v);
          if (v.trim()) clearFieldError("parentLastName");
        }}
        onPhoneChange={(v) => {
          setParentPhone(v);
          if (v.trim()) clearFieldError("parentContact");
        }}
        onEmailChange={(v) => {
          setParentEmail(v);
          if (v.trim()) clearFieldError("parentContact");
        }}
        onMethodChange={setPreferredContactMethod}
        onAvailabilityChange={setAvailability}
      />

      {/* ── SECTION 2: Student information (file-tabbed repeatable document cards) ── */}
      <div className="space-y-4">
        <div className="wp-doc-divider" aria-hidden="true" />

        <div className="flex items-center justify-between gap-3 flex-wrap pt-1">
          <h3 className="wp-doc-section-heading">Student information</h3>
          <button
            type="button"
            data-testid="add-student-btn"
            onClick={handleAddStudent}
            className="wp-doc-add-btn"
          >
            <Plus className="w-4 h-4 text-[#9C7327] stroke-[2.5]" aria-hidden="true" />
            <span>Add another student</span>
          </button>
        </div>

        <div className="space-y-5">
          {students.map((stu, idx) => {
            const stuHasError = idx === 0 && Boolean(fieldErrors.studentFirstName);
            const canCollapse =
              students.length > 1 && Boolean(stu.firstName.trim()) && !stuHasError;
            return (
              <InquiryStudentCard
                key={stu.uid}
                formId={formId}
                student={stu}
                index={idx}
                canRemove={students.length > 1}
                collapsible={canCollapse}
                collapsed={Boolean(collapsedStudentUids[stu.uid])}
                onToggleCollapse={() => handleToggleStudentCollapse(stu.uid)}
                defaultLastName={parentLastName}
                firstNameError={idx === 0 ? fieldErrors.studentFirstName : undefined}
                firstNameRef={(el) => {
                  studentFirstNameRefs.current[stu.uid] = el;
                }}
                onChange={(field, value) => handleStudentChange(idx, field, value)}
                onRemove={() => handleRemoveStudent(idx)}
              />
            );
          })}
        </div>
      </div>

      {/* ── SECTION 3: Main concerns & Desired outcome ─────────────────────────── */}
      <InquiryConcernsSection
        formId={formId}
        concerns={concerns}
        desiredOutcome={desiredOutcome}
        concernsError={fieldErrors.concerns}
        concernsRef={concernsRef}
        onConcernsChange={(v) => {
          setConcerns(v);
          if (v.trim()) clearFieldError("concerns");
        }}
        onDesiredOutcomeChange={setDesiredOutcome}
      />

      {/* Inline footer ONLY when rendered standalone (e.g. Call Center NewLeadFlow) */}
      {!hideInlineFooter && (
        <div className="flex items-center justify-between gap-3 pt-4 border-t border-[#101A30]/15 flex-wrap">
          <span className="text-xs font-medium text-[#4B5870]">* Required fields</span>
          <div className="flex items-center gap-2.5">
            {onCancel && (
              <WaypointSecondaryButton
                onClick={onCancel}
                disabled={createInquiryMutation.isPending}
              >
                Cancel
              </WaypointSecondaryButton>
            )}
            <WaypointPrimaryAction
              type="submit"
              data-testid="save-inquiry-btn"
              isPending={createInquiryMutation.isPending}
              pendingLabel="Creating inquiry..."
            >
              Create inquiry
            </WaypointPrimaryAction>
          </div>
        </div>
      )}
    </form>
  );

  // When rendered standalone inside Call Center dark panel, wrap in clean ivory document card
  if (!hideInlineFooter) {
    return (
      <div className="wp-surface-ivory rounded-xl bg-[#F4ECDE] border border-[#C5A059]/40 p-5 sm:p-6 shadow-md">
        {formContent}
      </div>
    );
  }

  return formContent;
}

export function NewServiceInquiryModal({
  open,
  onOpenChange,
  onSuccess,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: (result: {
    leadId: number;
    parentContactId: number;
    stage: string;
  }) => void;
}) {
  const modalFormId = useId();
  const [isPending, setIsPending] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [validationCount, setValidationCount] = useState(0);
  const [completionState, setCompletionState] = useState<
    "idle" | "saving" | "confirmed"
  >("idle");
  const closeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (open) {
      setIsPending(false);
      setIsDirty(false);
      setValidationCount(0);
      setCompletionState("idle");
    }
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
  }, [open]);

  const handleConfirmedSuccess = (result: {
    leadId: number;
    parentContactId: number;
    stage: string;
  }) => {
    // Section 15: animate completion ONLY after confirmed server-side success
    setCompletionState("confirmed");
    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const delayMs = reducedMotion ? 100 : 540;
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      onSuccess?.(result);
    }, delayMs);
  };

  return (
    <WaypointWindow
      open={open}
      onOpenChange={onOpenChange}
      title="Create Family Service Inquiry"
      variant="large"
      surface="ivory"
      showClip
      usePlaceMarker
      preventClose={isPending || completionState === "confirmed"}
      hasUnsavedChanges={isDirty && completionState !== "confirmed"}
      completionState={isPending ? "saving" : completionState}
      confirmedText="Inquiry saved · Ready for discovery"
      data-testid="create-family-service-inquiry-window"
      footerLeft={
        validationCount > 0 ? (
          <span
            role="status"
            data-testid="inquiry-validation-summary"
            className="inline-flex items-center gap-2 text-[#FFE394]"
          >
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              Please complete {validationCount} required{" "}
              {validationCount === 1 ? "field" : "fields"}
            </span>
          </span>
        ) : (
          <span>* Required fields</span>
        )
      }
      footer={
        <WaypointPrimaryAction
          type="submit"
          form={modalFormId}
          buttonSize="lg"
          data-testid="save-inquiry-btn"
          isPending={isPending}
          pendingLabel="Creating inquiry..."
          isConfirmed={completionState === "confirmed"}
          confirmedLabel="Inquiry created"
        >
          Create inquiry
        </WaypointPrimaryAction>
      }
    >
      <NewServiceInquiryForm
        formId={modalFormId}
        hideInlineFooter
        onPendingChange={setIsPending}
        onDirtyChange={setIsDirty}
        onValidationCountChange={setValidationCount}
        onCancel={() => onOpenChange(false)}
        onSuccess={handleConfirmedSuccess}
      />
    </WaypointWindow>
  );
}
