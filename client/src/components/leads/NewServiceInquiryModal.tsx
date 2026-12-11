/**
 * client/src/components/leads/NewServiceInquiryModal.tsx
 *
 * Waypoint Lead Center — Create Family Service Inquiry interactive window.
 * Matches the approved Precision Family Service Inquiry Form design:
 *  - Deep navy #000820 frame, matte #122B47 work surface, brushed-gold corner caps
 *  - Anchored champagne-gold serif title + edge-matched rule + top-right Close control
 *  - Recessed vertical track + sliding brushed-brass right-pointing place marker
 *  - Always-visible sans-serif field labels, multi-student focus & marker tracking
 *  - Controlled validation that focuses the offending field & moves the brass marker
 *  - Slim anchored footer with right-aligned brushed-brass "Create inquiry" press tab
 */

import React, { useEffect, useId, useRef, useState } from "react";
import { trpc } from "@/lib/trpc";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { useLocation } from "wouter";
import { DoNotServeChannelGuard } from "@/components/do-not-serve/DoNotServeChannelGuard";
import { hasUnresolvedMatch } from "@/components/do-not-serve/doNotServeStyles";
import {
  WaypointBrassButton,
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
  /** Hide the inline submit footer when hosted inside WaypointWindow's anchored footer. */
  hideInlineFooter?: boolean;
  onPendingChange?: (pending: boolean) => void;
  onDirtyChange?: (dirty: boolean) => void;
  onSavedChange?: (saved: boolean) => void;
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

  // Field refs for deterministic focus & marker alignment on validation / add student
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

  // Focus newly added student's first field & bring brass marker alongside its heading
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
      marker?.setActiveSection(`student-${uid}`, { instant: false });
      window.setTimeout(() => {
        marker?.recalculatePosition({ instant: true });
      }, 220);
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
      setSavedResult({
        leadId: res.leadId,
        parentContactId: res.parentContactId,
        stage: res.stage || "inquiry",
        confirmation: res.confirmation || "Inquiry saved · Ready for discovery",
      });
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

  const focusFieldWithMarker = (
    el: HTMLElement | null,
    sectionId: string
  ) => {
    if (!el) return;
    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({
      block: "nearest",
      behavior: reducedMotion ? "auto" : "smooth",
    });
    el.focus({ preventScroll: true });
    marker?.setActiveSection(sectionId, { instant: false });
    window.setTimeout(() => {
      marker?.recalculatePosition({ instant: true });
    }, 180);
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
    }
    if (fallback) {
      requestAnimationFrame(() => {
        marker?.setActiveSection(`student-${fallback.uid}`, { instant: false });
      });
    }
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
        focusFieldWithMarker(parentFirstNameRef.current, "parent");
      } else if (nextErrors.parentLastName) {
        toast.error(nextErrors.parentLastName);
        focusFieldWithMarker(parentLastNameRef.current, "parent");
      } else if (nextErrors.parentContact) {
        toast.error(nextErrors.parentContact);
        focusFieldWithMarker(parentPhoneRef.current, "parent");
      } else if (nextErrors.studentFirstName) {
        toast.error(nextErrors.studentFirstName);
        const firstStu = students[0];
        if (firstStu) {
          focusFieldWithMarker(
            studentFirstNameRefs.current[firstStu.uid] ?? null,
            `student-${firstStu.uid}`
          );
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
      <InquirySavedConfirmation
        parentFirstName={parentFirstName}
        parentLastName={parentLastName}
        studentCount={students.filter((s) => s.firstName.trim()).length}
        leadId={savedResult.leadId}
        stage={savedResult.stage}
        onOpenLeadCenter={(path) => setLocation(path)}
        onDone={onCancel}
      />
    );
  }

  return (
    <form
      id={formId}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        submitInquiry();
      }}
      data-testid="new-service-inquiry-form"
      className={compact ? "space-y-4" : "space-y-5"}
    >
      {/* Shared Do Not Serve Match Guard */}
      {hasUnresolvedMatch(dnsEvaluation) && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-[#D4AE5E]/40 bg-[#061326] px-3.5 py-2.5">
          <span className="text-xs text-[#D5E0EE]">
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

      {/* ── SECTION 1: Parent or guardian ─────────────────────────────────── */}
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

      {/* ── SECTION 2: Student information (multi-student tracked headings) ── */}
      <div className="pt-4 border-t border-[rgba(141,171,206,0.24)] space-y-3">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <h3 className="wp-section-heading">Student information</h3>
          <button
            type="button"
            data-testid="add-student-btn"
            onClick={handleAddStudent}
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#F5EFE0] hover:text-[#FFE394] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B9DCFF] rounded px-1.5 py-0.5"
          >
            <Plus className="w-3.5 h-3.5 text-[#DFBE77]" />
            <span>Add another student</span>
          </button>
        </div>

        <div className="space-y-3">
          {students.map((stu, idx) => (
            <InquiryStudentCard
              key={stu.uid}
              formId={formId}
              student={stu}
              index={idx}
              canRemove={students.length > 1}
              defaultLastName={parentLastName}
              firstNameError={idx === 0 ? fieldErrors.studentFirstName : undefined}
              firstNameRef={(el) => {
                studentFirstNameRefs.current[stu.uid] = el;
              }}
              onChange={(field, value) => handleStudentChange(idx, field, value)}
              onRemove={() => handleRemoveStudent(idx)}
            />
          ))}
        </div>
      </div>

      {/* ── SECTION 3: Main concerns & Desired outcome ────────────────────── */}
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

      {/* Inline footer ONLY when rendered outside WaypointWindow (e.g. Call Center NewLeadFlow) */}
      {!hideInlineFooter && (
        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[rgba(141,171,206,0.24)]">
          {onCancel && (
            <WaypointSecondaryButton
              onClick={onCancel}
              disabled={createInquiryMutation.isPending}
            >
              Cancel
            </WaypointSecondaryButton>
          )}
          <WaypointBrassButton
            type="submit"
            data-testid="save-inquiry-btn"
            isPending={createInquiryMutation.isPending}
            pendingLabel="Creating inquiry..."
          >
            Create inquiry
          </WaypointBrassButton>
        </div>
      )}
    </form>
  );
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
  const [isSaved, setIsSaved] = useState(false);

  // Reset modal tracking state whenever reopened
  useEffect(() => {
    if (open) {
      setIsPending(false);
      setIsDirty(false);
      setIsSaved(false);
    }
  }, [open]);

  return (
    <WaypointWindow
      open={open}
      onOpenChange={onOpenChange}
      title="Create Family Service Inquiry"
      size="form"
      usePlaceMarker
      hidePlaceMarker={isSaved}
      preventClose={isPending}
      hasUnsavedChanges={isDirty && !isSaved}
      data-testid="create-family-service-inquiry-window"
      footer={
        !isSaved ? (
          <WaypointBrassButton
            type="submit"
            form={modalFormId}
            data-testid="save-inquiry-btn"
            isPending={isPending}
            pendingLabel="Creating inquiry..."
          >
            Create inquiry
          </WaypointBrassButton>
        ) : undefined
      }
    >
      <NewServiceInquiryForm
        formId={modalFormId}
        hideInlineFooter
        onPendingChange={setIsPending}
        onDirtyChange={setIsDirty}
        onSavedChange={setIsSaved}
        onCancel={() => onOpenChange(false)}
        onSuccess={(res) => {
          onSuccess?.(res);
        }}
      />
    </WaypointWindow>
  );
}
