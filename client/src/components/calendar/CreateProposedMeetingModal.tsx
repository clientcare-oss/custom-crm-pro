import { useId, useState, useMemo } from "react";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import {
  WaypointField,
  WaypointFormSection,
  WaypointPrimaryAction,
  WaypointRepeatableDocument,
  WaypointSecondaryButton,
  WaypointSelectionKeys,
  WaypointWindow,
} from "@/components/ui/WaypointWindow";
import {
  Plus,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  CalendarClock,
} from "lucide-react";

interface CandidateSlotState {
  id: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  durationMinutes: number;
  notes?: string;
  conflictWarning?: string | null;
}

interface CreateProposedMeetingModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  initialDate?: Date;
  advocateList?: { id: string; name: string }[];
}

const DEFAULT_ADVOCATES = [
  { id: "byron-honea", name: "Byron Honea" },
  { id: "wyatt-smith", name: "Wyatt Smith" },
  { id: "sarah-jenkins", name: "Sarah Jenkins" },
  { id: "abby-miller", name: "Abby Miller" },
  { id: "marcus-robin", name: "Marcus Robin" },
];

const COMMON_MEETING_TYPES = [
  "Annual IEP Meeting",
  "Triennial Re-evaluation / MET",
  "Initial IEP / Eligibility Meeting",
  "IEP Amendment / Addendum",
  "Manifestation Determination (MDR)",
  "Section 504 Plan Meeting",
  "1:1 Advocate Strategy Session",
  "Parent Pre-Meeting Consultation",
  "School District Resolution Session",
  "Meeting Type Not Yet Determined",
];

export default function CreateProposedMeetingModal({
  isOpen,
  onClose,
  onSuccess,
  initialDate,
  advocateList = DEFAULT_ADVOCATES,
}: CreateProposedMeetingModalProps) {
  const formId = useId();
  // Primary Choice: Confirmed Appointment vs Proposed Meeting / Hold Dates
  const [modalMode, setModalMode] = useState<"PROPOSED_HOLDS" | "CONFIRMED_APPOINTMENT">("PROPOSED_HOLDS");

  // Client / Student Connection State
  const [sourceType, setSourceType] = useState<"CLIENT" | "LEAD">("CLIENT");
  const [selectedParentContactId, setSelectedParentContactId] = useState<string>("");
  const [selectedStudentId, setSelectedStudentId] = useState<string>("");
  const [selectedLeadId, setSelectedLeadId] = useState<string>("");

  // Meeting Details
  const [meetingType, setMeetingType] = useState<string>("Annual IEP Meeting");
  const [customMeetingType, setCustomMeetingType] = useState<string>("");
  const [assignedAdvocateName, setAssignedAdvocateName] = useState<string>("Byron Honea");
  const [clientTimeZone, setClientTimeZone] = useState<string>("America/New_York");

  // Proposed Meeting Specific Fields
  const [waitingOn, setWaitingOn] = useState<"Parent / Client" | "School" | "Waypoint" | "Multiple Parties" | "Other">("School");
  const [waitingOnOtherExplanation, setWaitingOnOtherExplanation] = useState<string>("");
  const [finalDateProcess, setFinalDateProcess] = useState<"WAYPOINT_CONFIRMS" | "PARENT_CAN_CONFIRM" | "PARENT_PREFERENCE_THEN_WAYPOINT">("WAYPOINT_CONFIRMS");
  
  // Follow Up By default 2 business days out
  const defaultFollowUp = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 2);
    return d.toISOString().slice(0, 10);
  }, []);
  const [followUpBy, setFollowUpBy] = useState<string>(defaultFollowUp);

  // Progressive disclosure
  const [showMoreDetails, setShowMoreDetails] = useState<boolean>(false);
  const [schoolDistrict, setSchoolDistrict] = useState<string>("");
  const [location, setLocation] = useState<string>("");
  const [virtualMeetingLink, setVirtualMeetingLink] = useState<string>("");
  const [notes, setNotes] = useState<string>("");
  const [internalNotes, setInternalNotes] = useState<string>("");

  // Candidate Slots
  const initialDateStr = initialDate ? new Date(initialDate).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10);
  const [candidateSlots, setCandidateSlots] = useState<CandidateSlotState[]>([
    {
      id: "slot-1",
      date: initialDateStr,
      startTime: "10:00",
      durationMinutes: 60,
    },
  ]);

  // Confirmed Appointment Single Slot State
  const [confirmedDate, setConfirmedDate] = useState<string>(initialDateStr);
  const [confirmedStartTime, setConfirmedStartTime] = useState<string>("10:00");
  const [confirmedDuration, setConfirmedDuration] = useState<number>(60);

  // Load Contacts & Leads for selectors
  const { data: contactsData } = trpc.contacts.list.useQuery();
  const { data: leadsData } = trpc.leads.list.useQuery(undefined, { enabled: sourceType === "LEAD" });

  // Separate parent contacts and student contacts
  const { parentsList, studentsList, parentMap } = useMemo(() => {
    const contacts: any[] = (contactsData as any)?.contacts || (Array.isArray(contactsData) ? contactsData : []);

    const isStudent = (c: any) => {
      if (!c) return false;
      const title = (c.jobTitle || "").toLowerCase().trim();
      if (title.includes("student")) return true;
      if (c.contactType === "student") return true;
      if (c.parentContactId != null && Number(c.parentContactId) > 0) return true;
      if (c.studentStatus || c.gradeLevel || c.schoolName || c.caseId) return true;
      if (c.planType && c.planType !== "") return true;
      return false;
    };

    const isParent = (c: any) => {
      if (!c) return false;
      const title = (c.jobTitle || "").toLowerCase().trim();
      if (title.includes("parent") || title.includes("client")) return true;
      if (c.contactType === "parent" || c.contactType === "client") return true;
      return !isStudent(c);
    };

    const rawStudents = contacts.filter(isStudent);
    const students = rawStudents.length > 0 ? rawStudents : contacts;

    const rawParents = contacts.filter(isParent);
    const parents = rawParents.length > 0 ? rawParents : contacts;

    const pMap = new Map<number, any>();
    contacts.forEach((c) => {
      if (c.id) pMap.set(Number(c.id), c);
    });

    return { parentsList: parents, studentsList: students, parentMap: pMap };
  }, [contactsData]);

  // Filter students if parent is selected (or show all students)
  const filteredStudents = useMemo(() => {
    if (!selectedParentContactId) return studentsList;
    const parentIdNum = Number(selectedParentContactId);
    const matching = studentsList.filter((s: any) => Number(s.parentContactId) === parentIdNum || Number(s.parentId) === parentIdNum);
    if (matching.length > 0) return matching;
    return studentsList;
  }, [studentsList, selectedParentContactId]);

  // Handle Parent Selection
  const handleParentSelect = (parentIdStr: string) => {
    setSelectedParentContactId(parentIdStr);
    const parent = parentsList.find((p: any) => String(p.id) === parentIdStr);
    if (parent?.timeZone) {
      setClientTimeZone(parent.timeZone);
    }
    // Auto-select student if only one student belongs to this parent
    const matches = studentsList.filter((s: any) => s.parentContactId === Number(parentIdStr) || s.parentId === Number(parentIdStr));
    if (matches.length === 1) {
      setSelectedStudentId(String(matches[0].id));
      if (matches[0].schoolDistrict) setSchoolDistrict(matches[0].schoolDistrict);
    } else {
      setSelectedStudentId("");
    }
  };

  // Handle Student Selection
  const handleStudentSelect = (studentIdStr: string) => {
    setSelectedStudentId(studentIdStr);
    const student = studentsList.find((s: any) => String(s.id) === studentIdStr);
    if (student) {
      if (student.schoolDistrict) setSchoolDistrict(student.schoolDistrict);
      if (student.parentContactId && !selectedParentContactId) {
        setSelectedParentContactId(String(student.parentContactId));
      }
    }
  };

  // Add Candidate Slot
  const handleAddCandidateSlot = () => {
    const nextSlotNum = candidateSlots.length + 1;
    // Default next slot to following day or different time
    const lastSlot = candidateSlots[candidateSlots.length - 1];
    let nextDate = lastSlot?.date || initialDateStr;
    try {
      const d = new Date(nextDate + "T12:00:00");
      d.setDate(d.getDate() + 1);
      nextDate = d.toISOString().slice(0, 10);
    } catch {}

    setCandidateSlots([
      ...candidateSlots,
      {
        id: `slot-${Date.now()}-${nextSlotNum}`,
        date: nextDate,
        startTime: lastSlot?.startTime || "10:00",
        durationMinutes: lastSlot?.durationMinutes || 60,
      },
    ]);
  };

  // Remove Candidate Slot
  const handleRemoveCandidateSlot = (slotId: string) => {
    if (candidateSlots.length <= 1) {
      toast.error("A proposed meeting must contain at least one candidate time slot.");
      return;
    }
    setCandidateSlots(candidateSlots.filter((s) => s.id !== slotId));
  };

  // Update Candidate Slot
  const handleUpdateSlot = (slotId: string, field: keyof CandidateSlotState, value: any) => {
    setCandidateSlots((slots) =>
      slots.map((s) => (s.id === slotId ? { ...s, [field]: value } : s))
    );
  };

  // Mutations
  const utils = trpc.useUtils();
  const createProposedMeetingMutation = trpc.proposedMeetings.create.useMutation({
    onSuccess: () => {
      toast.success("Proposed meeting created! Candidate slots are held on the calendar.");
      utils.proposedMeetings.invalidate();
      utils.appointments.invalidate();
      onSuccess();
      onClose();
    },
    onError: (err) => {
      toast.error(`Failed to create proposed meeting: ${err.message}`);
    },
  });

  const createAppointmentMutation = trpc.appointments.create.useMutation({
    onSuccess: () => {
      toast.success("Confirmed appointment scheduled!");
      utils.appointments.invalidate();
      utils.proposedMeetings.invalidate();
      onSuccess();
      onClose();
    },
    onError: (err) => {
      toast.error(`Failed to create appointment: ${err.message}`);
    },
  });

  // Submission handler
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // Resolve student and parent names
    let resolvedStudentName = "";
    let resolvedParentName = "";
    let resolvedParentEmail = "";
    let resolvedParentPhone = "";
    let resolvedClientId: number | undefined;
    let resolvedLeadId: number | undefined;

    if (sourceType === "CLIENT") {
      if (!selectedStudentId && studentsList.length > 0) {
        toast.error("Please select a student for this meeting.");
        return;
      }
      const student = studentsList.find((s: any) => String(s.id) === selectedStudentId);
      resolvedStudentName = student ? `${student.firstName} ${student.lastName}`.trim() : "Student";
      resolvedClientId = student?.id;

      const parent = parentsList.find((p: any) => String(p.id) === selectedParentContactId);
      resolvedParentName = parent ? `${parent.firstName} ${parent.lastName}`.trim() : "";
      resolvedParentEmail = parent?.email || "";
      resolvedParentPhone = parent?.phone || "";
    } else {
      // Lead mode
      if (!selectedLeadId) {
        toast.error("Please select a lead/prospect.");
        return;
      }
      const lead = (leadsData as any[])?.find((l: any) => String(l.id) === selectedLeadId);
      resolvedStudentName = lead?.studentName || "Prospect Student";
      resolvedParentName = lead?.parentName || lead?.contactName || "Parent";
      resolvedParentEmail = lead?.email || "";
      resolvedParentPhone = lead?.phone || "";
      resolvedLeadId = lead?.id;
    }

    const effectiveMeetingType = meetingType === "Other" ? customMeetingType : meetingType;
    if (!effectiveMeetingType) {
      toast.error("Please specify a meeting type.");
      return;
    }

    if (modalMode === "PROPOSED_HOLDS") {
      // Validate candidate slots
      if (candidateSlots.length === 0) {
        toast.error("Please add at least one candidate date slot.");
        return;
      }

      const formattedSlots = candidateSlots.map((s, idx) => {
        const start = new Date(`${s.date}T${s.startTime}:00`);
        const end = new Date(start.getTime() + s.durationMinutes * 60000);
        return {
          startTime: start,
          endTime: end,
          durationMinutes: s.durationMinutes,
          slotOrder: idx + 1,
          notes: s.notes,
        };
      });

      createProposedMeetingMutation.mutate({
        clientId: resolvedClientId,
        parentContactId: selectedParentContactId ? Number(selectedParentContactId) : undefined,
        leadId: resolvedLeadId,
        studentName: resolvedStudentName,
        parentName: resolvedParentName || undefined,
        parentEmail: resolvedParentEmail || undefined,
        parentPhone: resolvedParentPhone || undefined,
        meetingType: effectiveMeetingType,
        assignedAdvocateName,
        waitingOn,
        waitingOnOtherExplanation: waitingOn === "Other" ? waitingOnOtherExplanation : undefined,
        finalDateProcess,
        followUpBy: followUpBy || undefined,
        schoolDistrict: schoolDistrict || undefined,
        location: location || undefined,
        virtualMeetingLink: virtualMeetingLink || undefined,
        notes: notes || undefined,
        internalNotes: internalNotes || undefined,
        clientTimeZone,
        candidateSlots: formattedSlots,
      });
    } else {
      // Confirmed Appointment Mode
      const start = new Date(`${confirmedDate}T${confirmedStartTime}:00`);
      const end = new Date(start.getTime() + confirmedDuration * 60000);

      createAppointmentMutation.mutate({
        clientId: resolvedClientId || 0,
        title: `${resolvedStudentName} — ${effectiveMeetingType}`,
        description: notes || undefined,
        startTime: start,
        endTime: end,
        location: location || undefined,
        videoLink: virtualMeetingLink || undefined,
        meetingType: effectiveMeetingType,
        parentName: resolvedParentName || undefined,
        parentPhone: resolvedParentPhone || undefined,
        studentName: resolvedStudentName,
        clientTimeZone,
        assignedAdvocateName,
      });
    }
  };

  const isSaving =
    createProposedMeetingMutation.isPending || createAppointmentMutation.isPending;

  return (
    <WaypointWindow
      open={isOpen}
      onOpenChange={(open) => !open && onClose()}
      title="Schedule Client Meeting"
      description="Place a confirmed appointment or protect multiple proposed meeting dates until confirmed."
      variant="large"
      surface="ivory"
      showClip
      usePlaceMarker
      preventClose={isSaving}
      data-testid="schedule-client-meeting-window"
      footerLeft={<span>* Required fields · PG-007 Calendar</span>}
      footer={
        <>
          <WaypointSecondaryButton onClick={onClose} disabled={isSaving}>
            Cancel
          </WaypointSecondaryButton>
          <WaypointPrimaryAction
            type="submit"
            form={formId}
            buttonSize="lg"
            isPending={isSaving}
            pendingLabel={modalMode === "PROPOSED_HOLDS" ? "Holding dates..." : "Confirming..."}
          >
            {modalMode === "PROPOSED_HOLDS"
              ? `Hold ${candidateSlots.length} candidate ${candidateSlots.length === 1 ? "date" : "dates"}`
              : "Confirm appointment"}
          </WaypointPrimaryAction>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-6">
        {/* Mode Switcher */}
        <div data-waypoint-row="meeting-mode" className="space-y-3">
          <span id={`${formId}-mode-label`} className="wp-field-label">
            Scheduling mode
          </span>
          <WaypointSelectionKeys
            ariaLabelledBy={`${formId}-mode-label`}
            value={modalMode}
            onChange={(v) => setModalMode(v as "PROPOSED_HOLDS" | "CONFIRMED_APPOINTMENT")}
            options={[
              { label: "Proposed Meeting / Hold Dates", value: "PROPOSED_HOLDS" },
              { label: "Confirmed Appointment", value: "CONFIRMED_APPOINTMENT" },
            ]}
          />

          {modalMode === "PROPOSED_HOLDS" ? (
            <div className="p-3.5 rounded-lg bg-[#FDF7E8] border border-[#C5A059]/60 flex items-start gap-3 text-xs text-[#3C4A63]">
              <CalendarClock className="w-4 h-4 text-[#9A6B16] shrink-0 mt-0.5" />
              <div>
                <span className="font-bold text-[#101A30] block">
                  One Proposed Meeting · Multiple Candidate Slots
                </span>
                <span>
                  All candidate dates temporarily protect your calendar. When any date is confirmed later, sibling holds release automatically.
                </span>
              </div>
            </div>
          ) : (
            <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-700/30 flex items-start gap-3 text-xs text-emerald-950">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold block">Confirmed Client Appointment</span>
                <span>
                  Use this when the meeting time has already been finalized with the family and school district.
                </span>
              </div>
            </div>
          )}
        </div>

        <div className="wp-doc-divider" aria-hidden="true" />

        {/* SECTION 1: CLIENT & STUDENT CONNECTION */}
        <WaypointFormSection
          sectionId="meeting-client"
          heading="Client & student"
          headerRight={
            <WaypointSelectionKeys
              ariaLabel="Record source"
              value={sourceType}
              onChange={(v) => setSourceType(v as "CLIENT" | "LEAD")}
              options={[
                { label: "Active Client", value: "CLIENT" },
                { label: "Lead / Prospect", value: "LEAD" },
              ]}
            />
          }
        >
          <div data-waypoint-row="meeting-participants">
            {sourceType === "CLIENT" ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <WaypointField label="Family / parent contact" htmlFor={`${formId}-parent`}>
                  <select
                    id={`${formId}-parent`}
                    value={selectedParentContactId}
                    onChange={(e) => handleParentSelect(e.target.value)}
                    className="wp-select"
                  >
                    <option value="">Select parent / family...</option>
                    {parentsList.map((p: any) => (
                      <option key={p.id} value={String(p.id)}>
                        {p.firstName} {p.lastName} {p.company ? `(${p.company})` : ""}
                      </option>
                    ))}
                  </select>
                </WaypointField>

                <WaypointField label="Student" htmlFor={`${formId}-student`} required>
                  <select
                    id={`${formId}-student`}
                    value={selectedStudentId}
                    onChange={(e) => handleStudentSelect(e.target.value)}
                    className="wp-select"
                  >
                    <option value="">Select student...</option>
                    {filteredStudents.map((s: any) => (
                      <option key={s.id} value={String(s.id)}>
                        {s.firstName} {s.lastName} {s.grade ? `· Grade ${s.grade}` : ""}
                      </option>
                    ))}
                  </select>
                </WaypointField>
              </div>
            ) : (
              <WaypointField label="Lead / prospect" htmlFor={`${formId}-lead`} required>
                <select
                  id={`${formId}-lead`}
                  value={selectedLeadId}
                  onChange={(e) => setSelectedLeadId(e.target.value)}
                  className="wp-select"
                >
                  <option value="">Select intake lead / prospect...</option>
                  {((leadsData as any[]) || []).map((l: any) => (
                    <option key={l.id} value={String(l.id)}>
                      {l.studentName || l.contactName} ({l.parentName || "Parent"}) — {l.status || "Lead"}
                    </option>
                  ))}
                </select>
              </WaypointField>
            )}
          </div>

          {/* Meeting Type & Assigned Advocate */}
          <div data-waypoint-row="meeting-type-advocate" className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <WaypointField label="Meeting type" htmlFor={`${formId}-type`}>
              <select
                id={`${formId}-type`}
                value={meetingType}
                onChange={(e) => setMeetingType(e.target.value)}
                className="wp-select"
              >
                {COMMON_MEETING_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
                <option value="Other">Other / Custom Type...</option>
              </select>
              {meetingType === "Other" && (
                <input
                  type="text"
                  placeholder="Enter meeting type..."
                  value={customMeetingType}
                  onChange={(e) => setCustomMeetingType(e.target.value)}
                  className="wp-input mt-2"
                />
              )}
            </WaypointField>

            <WaypointField label="Assigned Waypoint team member" htmlFor={`${formId}-advocate`}>
              <select
                id={`${formId}-advocate`}
                value={assignedAdvocateName}
                onChange={(e) => setAssignedAdvocateName(e.target.value)}
                className="wp-select"
              >
                {advocateList.map((adv) => (
                  <option key={adv.id} value={adv.name}>
                    {adv.name}
                  </option>
                ))}
              </select>
            </WaypointField>
          </div>
        </WaypointFormSection>

        {/* SECTION 2: PROPOSED MEETING GOVERNANCE */}
        {modalMode === "PROPOSED_HOLDS" && (
          <>
            <div className="wp-doc-divider" aria-hidden="true" />
            <WaypointFormSection
              sectionId="meeting-governance"
              heading="Proposed meeting governance"
              showExtendingRule
            >
              <div data-waypoint-row="meeting-waiting" className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <WaypointField label="Who are we waiting on?" htmlFor={`${formId}-waiting`}>
                  <select
                    id={`${formId}-waiting`}
                    value={waitingOn}
                    onChange={(e) => setWaitingOn(e.target.value as any)}
                    className="wp-select"
                  >
                    <option value="School">School District</option>
                    <option value="Parent / Client">Parent / Client</option>
                    <option value="Waypoint">Waypoint Staff</option>
                    <option value="Multiple Parties">Multiple Parties</option>
                    <option value="Other">Other</option>
                  </select>
                  {waitingOn === "Other" && (
                    <input
                      type="text"
                      placeholder="Explain who we are waiting on..."
                      value={waitingOnOtherExplanation}
                      onChange={(e) => setWaitingOnOtherExplanation(e.target.value)}
                      className="wp-input mt-2"
                    />
                  )}
                </WaypointField>

                <WaypointField
                  label="Follow up by date"
                  htmlFor={`${formId}-followup`}
                  hint="Surfaces in Holds Needing Attention if not finalized by this date."
                >
                  <input
                    id={`${formId}-followup`}
                    type="date"
                    value={followUpBy}
                    onChange={(e) => setFollowUpBy(e.target.value)}
                    className="wp-input"
                  />
                </WaypointField>
              </div>

              <div data-waypoint-row="meeting-process">
                <span className="wp-field-label" id={`${formId}-process-label`}>
                  Final date determination process
                </span>
                <WaypointSelectionKeys
                  ariaLabelledBy={`${formId}-process-label`}
                  value={finalDateProcess}
                  onChange={(v) => setFinalDateProcess(v as any)}
                  options={[
                    { label: "Waypoint Confirms", value: "WAYPOINT_CONFIRMS" },
                    { label: "Parent Selects Preference", value: "PARENT_PREFERENCE_THEN_WAYPOINT" },
                    { label: "Parent Can Confirm", value: "PARENT_CAN_CONFIRM" },
                  ]}
                />
              </div>
            </WaypointFormSection>
          </>
        )}

        <div className="wp-doc-divider" aria-hidden="true" />

        {/* SECTION 3: CANDIDATE DATES / APPOINTMENT TIME */}
        {modalMode === "PROPOSED_HOLDS" ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <h3 className="wp-doc-section-heading">
                Candidate time slots ({candidateSlots.length} held)
              </h3>
              <button
                type="button"
                onClick={handleAddCandidateSlot}
                className="wp-doc-add-btn"
              >
                <Plus className="w-4 h-4 text-[#9C7327] stroke-[2.5]" aria-hidden="true" />
                <span>Add possible date</span>
              </button>
            </div>

            <div className="space-y-5">
              {candidateSlots.map((slot, idx) => (
                <WaypointRepeatableDocument
                  key={slot.id}
                  rowId={`slot-${slot.id}`}
                  tabLabel={`Possible Date ${idx + 1}${slot.date ? ` · ${slot.date}` : ""}`}
                  canRemove={candidateSlots.length > 1}
                  removeLabel={`Remove Possible Date ${idx + 1}`}
                  onRemove={() => handleRemoveCandidateSlot(slot.id)}
                >
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
                    <WaypointField label="Date" htmlFor={`${formId}-slot-date-${slot.id}`}>
                      <input
                        id={`${formId}-slot-date-${slot.id}`}
                        type="date"
                        value={slot.date}
                        onChange={(e) => handleUpdateSlot(slot.id, "date", e.target.value)}
                        className="wp-input"
                      />
                    </WaypointField>

                    <WaypointField label="Start time" htmlFor={`${formId}-slot-time-${slot.id}`}>
                      <input
                        id={`${formId}-slot-time-${slot.id}`}
                        type="time"
                        value={slot.startTime}
                        onChange={(e) => handleUpdateSlot(slot.id, "startTime", e.target.value)}
                        className="wp-input"
                      />
                    </WaypointField>

                    <WaypointField label="Duration" htmlFor={`${formId}-slot-dur-${slot.id}`}>
                      <select
                        id={`${formId}-slot-dur-${slot.id}`}
                        value={String(slot.durationMinutes)}
                        onChange={(e) => handleUpdateSlot(slot.id, "durationMinutes", Number(e.target.value))}
                        className="wp-select"
                      >
                        <option value="30">30 mins</option>
                        <option value="45">45 mins</option>
                        <option value="60">60 mins (1 hr)</option>
                        <option value="90">90 mins (1.5 hrs)</option>
                        <option value="120">120 mins (2 hrs)</option>
                      </select>
                    </WaypointField>
                  </div>
                </WaypointRepeatableDocument>
              ))}
            </div>
          </div>
        ) : (
          <WaypointFormSection
            sectionId="confirmed-datetime"
            heading="Appointment date & time"
            showExtendingRule
          >
            <div data-waypoint-row="confirmed-slot" className="grid grid-cols-1 sm:grid-cols-3 gap-5">
              <WaypointField label="Date" htmlFor={`${formId}-conf-date`}>
                <input
                  id={`${formId}-conf-date`}
                  type="date"
                  value={confirmedDate}
                  onChange={(e) => setConfirmedDate(e.target.value)}
                  className="wp-input"
                />
              </WaypointField>

              <WaypointField label="Start time" htmlFor={`${formId}-conf-time`}>
                <input
                  id={`${formId}-conf-time`}
                  type="time"
                  value={confirmedStartTime}
                  onChange={(e) => setConfirmedStartTime(e.target.value)}
                  className="wp-input"
                />
              </WaypointField>

              <WaypointField label="Expected duration" htmlFor={`${formId}-conf-dur`}>
                <select
                  id={`${formId}-conf-dur`}
                  value={String(confirmedDuration)}
                  onChange={(e) => setConfirmedDuration(Number(e.target.value))}
                  className="wp-select"
                >
                  <option value="30">30 mins</option>
                  <option value="45">45 mins</option>
                  <option value="60">60 mins (1 hr)</option>
                  <option value="90">90 mins (1.5 hrs)</option>
                  <option value="120">120 mins (2 hrs)</option>
                </select>
              </WaypointField>
            </div>
          </WaypointFormSection>
        )}

        {/* PROGRESSIVE DISCLOSURE: MORE DETAILS */}
        <div className="pt-1 space-y-4">
          <button
            type="button"
            onClick={() => setShowMoreDetails(!showMoreDetails)}
            className="wp-doc-add-btn"
          >
            <span>
              {showMoreDetails
                ? "Hide additional details"
                : "+ More details (school, video link, notes)"}
            </span>
            {showMoreDetails ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </button>

          {showMoreDetails && (
            <div className="wp-repeatable-card space-y-5">
              <div data-waypoint-row="meeting-location" className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <WaypointField label="School / district" htmlFor={`${formId}-district`}>
                  <input
                    id={`${formId}-district`}
                    type="text"
                    placeholder="e.g. Fulton County Schools"
                    value={schoolDistrict}
                    onChange={(e) => setSchoolDistrict(e.target.value)}
                    className="wp-input"
                  />
                </WaypointField>

                <WaypointField label="Virtual meeting link" htmlFor={`${formId}-vlink`}>
                  <input
                    id={`${formId}-vlink`}
                    type="text"
                    placeholder="Google Meet, Zoom, or Teams link"
                    value={virtualMeetingLink}
                    onChange={(e) => setVirtualMeetingLink(e.target.value)}
                    className="wp-input"
                  />
                </WaypointField>
              </div>

              <div data-waypoint-row="meeting-room">
                <WaypointField label="Physical location / room (optional)" htmlFor={`${formId}-loc`}>
                  <input
                    id={`${formId}-loc`}
                    type="text"
                    placeholder="e.g. Conference Room B"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    className="wp-input"
                  />
                </WaypointField>
              </div>

              <div data-waypoint-row="meeting-notes" className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <WaypointField label="Client notes (visible in portal)" htmlFor={`${formId}-cnotes`}>
                  <textarea
                    id={`${formId}-cnotes`}
                    rows={3}
                    placeholder="Preparation notes or documents to bring..."
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="wp-textarea resize-y"
                  />
                </WaypointField>

                <WaypointField label="Internal staff notes" htmlFor={`${formId}-inotes`}>
                  <textarea
                    id={`${formId}-inotes`}
                    rows={3}
                    placeholder="Private advocate strategy or coordinator notes..."
                    value={internalNotes}
                    onChange={(e) => setInternalNotes(e.target.value)}
                    className="wp-textarea resize-y"
                  />
                </WaypointField>
              </div>
            </div>
          )}
        </div>
      </form>
    </WaypointWindow>
  );
}
