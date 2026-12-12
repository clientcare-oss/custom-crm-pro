import { useState } from "react";
import {
  User,
  Briefcase,
  Crown,
  Key,
  Calendar,
  DollarSign,
  Send,
  Check,
  ChevronRight,
  ChevronLeft,
  X,
  Shield,
  Layers,
} from "lucide-react";
import {
  WaypointField,
  WaypointFormSection,
  WaypointPrimaryAction,
  WaypointSecondaryButton,
  WaypointSelectionKeys,
  WaypointWindow,
} from "@/components/ui/WaypointWindow";
import {
  EmployeeRecord,
  RoleId,
  ROLE_DEFINITIONS,
  PERMISSION_DEFINITIONS,
} from "./teamTypes";
import { toast } from "sonner";

interface AddEmployeeModalProps {
  open: boolean;
  onClose: () => void;
  onAddEmployee: (
    emp: Omit<EmployeeRecord, "id"> & { id?: string; sendInvite?: boolean }
  ) => Promise<void> | void;
}

export default function AddEmployeeModal({
  open,
  onClose,
  onAddEmployee,
}: AddEmployeeModalProps) {
  const [step, setStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Step 1: Person
  const [name, setName] = useState("");
  const [preferredName, setPreferredName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");

  // Step 2: Employment
  const [jobTitle, setJobTitle] = useState("");
  const [employmentType, setEmploymentType] = useState<"Full-Time" | "Part-Time" | "Contractor">("Full-Time");
  const [startDate, setStartDate] = useState(
    new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
  );
  const [manager, setManager] = useState("Byron Honea");
  const [department, setDepartment] = useState("Advocacy Casework");

  // Step 3: Role
  const [primaryRole, setPrimaryRole] = useState<RoleId>("advocate");
  const [additionalRoles, setAdditionalRoles] = useState<RoleId[]>([]);

  // Step 4: Access
  const [grantFullModuleAccess, setGrantFullModuleAccess] = useState(true);

  // Step 5: Schedule
  const [scheduleSummary, setScheduleSummary] = useState("Mon–Fri 9:00 AM – 4:00 PM");

  // Step 6: Pay
  const [payType, setPayType] = useState<"Salary" | "Hourly" | "Contractor">("Salary");
  const [amount, setAmount] = useState("$75,000 / yr");
  const [frequency, setFrequency] = useState<"Bi-Weekly" | "Semi-Monthly" | "Monthly">("Semi-Monthly");

  // Step 7: Invite
  const [sendInviteEmail, setSendInviteEmail] = useState(true);

  const resetForm = () => {
    setStep(1);
    setName("");
    setPreferredName("");
    setEmail("");
    setPhone("");
    setJobTitle("");
    setEmploymentType("Full-Time");
    setPrimaryRole("advocate");
    setAdditionalRoles([]);
    setAmount("$75,000 / yr");
    setSendInviteEmail(true);
  };

  const handleNext = () => {
    if (step === 1) {
      if (!name.trim() || !email.trim()) {
        toast.error("Name and work email are required");
        return;
      }
    }
    if (step === 2) {
      if (!jobTitle.trim()) {
        toast.error("Job title is required");
        return;
      }
    }
    setStep((prev) => Math.min(prev + 1, 7));
  };

  const handleBack = () => {
    setStep((prev) => Math.max(prev - 1, 1));
  };

  const handleComplete = async () => {
    if (isSubmitting) return;
    const avatarColors = [
      "bg-sky-600 text-white",
      "bg-emerald-600 text-white",
      "bg-purple-600 text-white",
      "bg-cyan-600 text-white",
      "bg-amber-600 text-slate-950",
    ];
    const chosenColor = avatarColors[Math.floor(Math.random() * avatarColors.length)];

    const newEmp: Omit<EmployeeRecord, "id"> & { sendInvite?: boolean } = {
      name: name.trim(),
      preferredName: preferredName.trim() || undefined,
      email: email.trim().toLowerCase(),
      phone: phone.trim() || undefined,
      avatarColor: chosenColor,
      jobTitle: jobTitle.trim(),
      primaryRole,
      additionalRoles,
      status: "inactive",
      invitationStatus: "pending",
      sendInvite: sendInviteEmail,
      employmentType,
      startDate,
      manager,
      department,
      workLocation: "Atlanta, GA (Metro & Hybrid)",
      emergencyContact: "On file in HR records",
      availabilityStatus: "Offline",
      normalScheduleSummary: scheduleSummary,
      activeCaseloadCount: 0,
      weeklySchedule: [
        { day: "Monday", isAvailable: true, start: "9:00 AM", end: "4:00 PM" },
        { day: "Tuesday", isAvailable: true, start: "9:00 AM", end: "4:00 PM" },
        { day: "Wednesday", isAvailable: true, start: "9:00 AM", end: "4:00 PM" },
        { day: "Thursday", isAvailable: true, start: "9:00 AM", end: "4:00 PM" },
        { day: "Friday", isAvailable: true, start: "9:00 AM", end: "4:00 PM" },
        { day: "Saturday", isAvailable: false, start: "Unavailable", end: "Unavailable" },
        { day: "Sunday", isAvailable: false, start: "Unavailable", end: "Unavailable" },
      ],
      compensation: {
        payType,
        amount,
        frequency,
        effectiveDate: startDate,
        history: [],
      },
      directDeposit: {
        maskedAccount: "•••• Pending",
        accountType: "Checking",
        routingMasked: "•••• Pending",
        bankName: "Pending Verification",
        active: false,
        lastUpdated: startDate,
      },
      modulePermissions: {},
      caseWorkspaceAccess: {},
      permissionOverrides: {},
      documents: [],
      equipment: [],
      training: [],
      notes: [],
      activity: [
        {
          id: `act-${Date.now()}`,
          timestamp: new Date().toLocaleString(),
          actor: "Byron Honea",
          action: "Employee Invitation Sent",
          details: `Created onboarding record and sent invitation for ${name} (${jobTitle}).`,
        },
      ],
    };

    try {
      setIsSubmitting(true);
      await onAddEmployee(newEmp);
      resetForm();
      onClose();
    } catch {
      // Error toast is handled by the parent mutation handler; keep wizard open so user can correct input
    } finally {
      setIsSubmitting(false);
    }
  };

  const STEPS = [
    { num: 1, label: "Person", icon: User },
    { num: 2, label: "Employment", icon: Briefcase },
    { num: 3, label: "Role", icon: Crown },
    { num: 4, label: "Access", icon: Key },
    { num: 5, label: "Schedule", icon: Calendar },
    { num: 6, label: "Pay", icon: DollarSign },
    { num: 7, label: "Invite", icon: Send },
  ];

  return (
    <WaypointWindow
      open={open}
      onOpenChange={(v) => {
        if (!v) {
          resetForm();
          onClose();
        }
      }}
      title="Add New Team Member"
      description={`Onboarding step ${step} of 7 · ${STEPS[step - 1]?.label}`}
      variant="medium"
      surface="ivory"
      showClip
      usePlaceMarker
      preventClose={isSubmitting}
      data-testid="add-employee-window"
      footerLeft={
        <span>
          Step {step} of 7 · {STEPS[step - 1]?.label}
        </span>
      }
      footer={
        <>
          {step > 1 && (
            <WaypointSecondaryButton onClick={handleBack} disabled={isSubmitting}>
              <ChevronLeft className="w-4 h-4" />
              <span>Back</span>
            </WaypointSecondaryButton>
          )}
          {step < 7 ? (
            <WaypointPrimaryAction onClick={handleNext}>
              <span>Continue</span>
              <ChevronRight className="w-4 h-4" />
            </WaypointPrimaryAction>
          ) : (
            <WaypointPrimaryAction
              isPending={isSubmitting}
              pendingLabel="Sending invitation..."
              onClick={handleComplete}
            >
              <Check className="w-4 h-4 stroke-[2.5]" />
              <span>Create employee &amp; send invite</span>
            </WaypointPrimaryAction>
          )}
        </>
      }
    >
      <div className="space-y-6">
        {/* Compact Stepper Progress Rail on Ivory Document */}
        <div className="flex items-center justify-between gap-2 pb-4 border-b border-[#101A30]/15">
          {STEPS.map((s) => {
            const Icon = s.icon;
            const isPast = step > s.num;
            const isCurrent = step === s.num;
            return (
              <div key={s.num} className="flex-1 flex flex-col items-center gap-1.5">
                <div
                  className={`w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold transition-all ${
                    isPast
                      ? "bg-emerald-700 text-white shadow-xs"
                      : isCurrent
                        ? "bg-[#122B47] text-[#F6DF9D] border border-[#C5A059] shadow-sm"
                        : "bg-[#EFE6D6] border border-[#101A30]/20 text-[#5B677C]"
                  }`}
                >
                  {isPast ? (
                    <Check className="w-4 h-4 stroke-[2.75]" />
                  ) : (
                    <Icon className="w-4 h-4" />
                  )}
                </div>
                <span
                  className={`text-[11px] hidden sm:block ${
                    isCurrent ? "text-[#101A30] font-bold" : "text-[#5B677C] font-medium"
                  }`}
                >
                  {s.label}
                </span>
              </div>
            );
          })}
        </div>

        {/* Step 1: Person */}
        {step === 1 && (
          <WaypointFormSection sectionId="emp-person" heading="Personal details" showExtendingRule>
            <div data-waypoint-row="emp-names" className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <WaypointField label="Full legal name" htmlFor="emp-name" required>
                <input
                  id="emp-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Full legal name"
                  className="wp-input"
                  autoFocus
                />
              </WaypointField>
              <WaypointField label="Preferred name (optional)" htmlFor="emp-pref">
                <input
                  id="emp-pref"
                  type="text"
                  value={preferredName}
                  onChange={(e) => setPreferredName(e.target.value)}
                  placeholder="Preferred name"
                  className="wp-input"
                />
              </WaypointField>
            </div>

            <div data-waypoint-row="emp-contact" className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <WaypointField label="Work email address" htmlFor="emp-email" required>
                <input
                  id="emp-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@waypointadvocates.com"
                  className="wp-input"
                />
              </WaypointField>
              <WaypointField label="Work / mobile phone" htmlFor="emp-phone">
                <input
                  id="emp-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="(404) 555-0155"
                  className="wp-input"
                />
              </WaypointField>
            </div>
          </WaypointFormSection>
        )}

        {/* Step 2: Employment */}
        {step === 2 && (
          <WaypointFormSection sectionId="emp-job" heading="Employment details" showExtendingRule>
            <div data-waypoint-row="emp-title">
              <WaypointField label="Job title" htmlFor="emp-title" required>
                <input
                  id="emp-title"
                  type="text"
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  placeholder="e.g. Special Education Advocate, Intake Specialist"
                  className="wp-input"
                  autoFocus
                />
              </WaypointField>
            </div>

            <div data-waypoint-row="emp-type">
              <span className="wp-field-label" id="emp-type-label">
                Employment type
              </span>
              <WaypointSelectionKeys
                ariaLabelledBy="emp-type-label"
                value={employmentType}
                onChange={(v) => setEmploymentType(v as "Full-Time" | "Part-Time" | "Contractor")}
                options={[
                  { label: "Full-Time", value: "Full-Time" },
                  { label: "Part-Time", value: "Part-Time" },
                  { label: "Contractor", value: "Contractor" },
                ]}
              />
            </div>

            <div data-waypoint-row="emp-start" className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <WaypointField label="Start date" htmlFor="emp-start-date">
                <input
                  id="emp-start-date"
                  type="text"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="wp-input"
                />
              </WaypointField>
              <WaypointField label="Manager / supervisor" htmlFor="emp-mgr">
                <input
                  id="emp-mgr"
                  type="text"
                  value={manager}
                  onChange={(e) => setManager(e.target.value)}
                  className="wp-input"
                />
              </WaypointField>
            </div>
          </WaypointFormSection>
        )}

        {/* Step 3: Role */}
        {step === 3 && (
          <WaypointFormSection sectionId="emp-role" heading="Select primary role" showExtendingRule>
            <div data-waypoint-row="emp-role-grid" className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {Object.values(ROLE_DEFINITIONS).map((r) => {
                const isSelected = primaryRole === r.id;
                const Icon = r.icon;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setPrimaryRole(r.id)}
                    className={`p-3.5 rounded-xl border flex items-center gap-3 text-left transition-all cursor-pointer ${
                      isSelected
                        ? "border-[#C5A059] bg-[#122B47] text-[#FFF4D4] shadow-md"
                        : "border-[#101A30]/20 bg-[#FCFAF6] text-[#101A30] hover:border-[#122B47]/50"
                    }`}
                  >
                    <div className={`p-2 rounded-lg shrink-0 ${r.badgeClass}`}>
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-sm">{r.label}</div>
                      <div
                        className={`text-xs line-clamp-1 ${
                          isSelected ? "text-[#C8D4E6]" : "text-[#4B5870]"
                        }`}
                      >
                        {r.description}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </WaypointFormSection>
        )}

        {/* Step 4: Access */}
        {step === 4 && (
          <WaypointFormSection sectionId="emp-access" heading="Default permissions" showExtendingRule>
            <div data-waypoint-row="emp-perms" className="space-y-4">
              <div className="wp-repeatable-card space-y-2">
                <div className="flex items-center gap-2">
                  <Key className="w-4 h-4 text-emerald-700" />
                  <span className="font-bold text-[#101A30] text-sm">
                    Role-Default Permissions
                  </span>
                </div>
                <p className="text-sm text-[#394761] leading-relaxed">
                  Permissions will automatically inherit from the{" "}
                  <strong>{ROLE_DEFINITIONS[primaryRole]?.label}</strong> role. You can customize
                  granular overrides or individual module access at any time in their profile.
                </p>
              </div>

              <div className="rounded-lg border border-[#101A30]/15 bg-[#FCFAF6] p-4 text-sm text-[#394761] space-y-1">
                <span className="font-bold text-[#101A30]">Default Module Grants:</span>
                <p>
                  {ROLE_DEFINITIONS[primaryRole]?.defaultModules.includes("all")
                    ? "Full CRM access across all operational modules."
                    : `${ROLE_DEFINITIONS[primaryRole]?.defaultModules.length} assigned modules based on role responsibilities.`}
                </p>
              </div>
            </div>
          </WaypointFormSection>
        )}

        {/* Step 5: Schedule */}
        {step === 5 && (
          <WaypointFormSection sectionId="emp-schedule" heading="Standard schedule" showExtendingRule>
            <div data-waypoint-row="emp-hours" className="space-y-3">
              <WaypointField label="Standard working hours summary" htmlFor="emp-hours-input">
                <input
                  id="emp-hours-input"
                  type="text"
                  value={scheduleSummary}
                  onChange={(e) => setScheduleSummary(e.target.value)}
                  placeholder="e.g. Mon–Fri 9:00 AM – 4:00 PM"
                  className="wp-input"
                />
              </WaypointField>
              <p className="text-xs text-[#4B5870]">
                Detailed day-by-day availability slots can be fine-tuned in the Schedule tab or
                modified directly by the employee in Crew Quarters → My Availability.
              </p>
            </div>
          </WaypointFormSection>
        )}

        {/* Step 6: Pay */}
        {step === 6 && (
          <WaypointFormSection sectionId="emp-pay" heading="Compensation" showExtendingRule>
            <div data-waypoint-row="emp-pay-type" className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <WaypointField label="Pay type" htmlFor="emp-pay-select">
                <select
                  id="emp-pay-select"
                  value={payType}
                  onChange={(e) => setPayType(e.target.value as any)}
                  className="wp-select"
                >
                  <option value="Salary">Annual Salary</option>
                  <option value="Hourly">Hourly Rate</option>
                  <option value="Contractor">Contractor Rate</option>
                </select>
              </WaypointField>

              <WaypointField label="Compensation amount" htmlFor="emp-amount">
                <input
                  id="emp-amount"
                  type="text"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="$75,000 / yr or $32.00 / hr"
                  className="wp-input"
                />
              </WaypointField>
            </div>

            <div data-waypoint-row="emp-pay-freq">
              <WaypointField label="Disbursement frequency" htmlFor="emp-freq">
                <select
                  id="emp-freq"
                  value={frequency}
                  onChange={(e) => setFrequency(e.target.value as any)}
                  className="wp-select"
                >
                  <option value="Semi-Monthly">Semi-Monthly (1st &amp; 15th)</option>
                  <option value="Bi-Weekly">Bi-Weekly (26 Paychecks)</option>
                  <option value="Monthly">Monthly</option>
                </select>
              </WaypointField>
            </div>
          </WaypointFormSection>
        )}

        {/* Step 7: Invite */}
        {step === 7 && (
          <div data-waypoint-row="emp-invite" className="space-y-5 text-center py-3">
            <div className="w-12 h-12 rounded-2xl bg-emerald-700/15 border border-emerald-700/35 text-emerald-700 flex items-center justify-center mx-auto">
              <Send className="w-6 h-6" />
            </div>

            <div className="space-y-1">
              <h4 className="wp-doc-section-heading text-2xl">Ready to onboard {name}</h4>
              <p className="text-sm text-[#394761] max-w-md mx-auto">
                A new employee profile will be generated and connected to Crew Quarters, Calendar,
                and the employee directory.
              </p>
            </div>

            <div className="wp-repeatable-card text-left text-sm space-y-2 max-w-md mx-auto">
              <div className="flex justify-between">
                <span className="text-[#4B5870]">Role:</span>
                <span className="font-bold text-[#101A30]">
                  {ROLE_DEFINITIONS[primaryRole]?.label}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#4B5870]">Email:</span>
                <span className="font-mono text-[#122B47]">{email}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#4B5870]">Pay:</span>
                <span className="font-mono font-semibold text-emerald-800">{amount}</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </WaypointWindow>
  );
}
