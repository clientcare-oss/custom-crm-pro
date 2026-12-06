import React, { useState } from "react";
import { Send, UserPlus } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ScopedErrorBoundary } from "@/components/ScopedErrorBoundary";
import {
  type FamilyHeaderStudentRecord,
  resolveFamilySubtitle,
  resolveFamilyTitle,
  resolveStudentAgeLine,
} from "./familyHeaderHelpers";
import "@/styles/familyPortalHeader.css";

export interface FamilyStudentSwitcherHeaderProps {
  students: FamilyHeaderStudentRecord[];
  activeStudent?: FamilyHeaderStudentRecord | null;
  activeStudentId?: number | string | null;
  activeStudentAgeFallback?: string | number | null;
  parentLastName?: string | null;
  parentFullName?: string | null;
  onSelectStudent?: (studentId: number) => void;
  /** When true, renders only the open-background Family Title, blind-debossed lighthouse, and tagline above the unified mechanical selector assembly. */
  hideDock?: boolean;
}

function FamilyStudentSwitcherHeaderInner({
  students,
  activeStudent,
  activeStudentId,
  activeStudentAgeFallback,
  parentLastName,
  parentFullName,
  onSelectStudent,
  hideDock = false,
}: FamilyStudentSwitcherHeaderProps) {
  const [showAddStudentModal, setShowAddStudentModal] = useState(false);
  const [siblingFirstName, setSiblingFirstName] = useState("");
  const [siblingAgeOrGrade, setSiblingAgeOrGrade] = useState("");
  const [siblingSchool, setSiblingSchool] = useState("");
  const [siblingNotes, setSiblingNotes] = useState("");

  const effectiveStudents: FamilyHeaderStudentRecord[] =
    students.length > 0
      ? students
      : activeStudent
        ? [activeStudent]
        : [{ id: 0, firstName: "Student", lastName: "", age: activeStudentAgeFallback ?? "14" }];

  const resolvedActiveStudent =
    effectiveStudents.find((s) =>
      activeStudentId !== undefined && activeStudentId !== null
        ? String(s.id) === String(activeStudentId)
        : false
    ) ??
    activeStudent ??
    effectiveStudents[0];

  const isSingleStudent = effectiveStudents.length <= 1;
  const familyTitle = resolveFamilyTitle({
    parentLastName,
    studentLastName: resolvedActiveStudent?.lastName,
    parentFullName,
  });
  const familySubtitle = resolveFamilySubtitle(
    effectiveStudents.length,
    resolvedActiveStudent?.firstName
  );

  const gridColumnCount = Math.min(4, Math.max(2, effectiveStudents.length));

  const handleAddStudentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = siblingFirstName.trim();
    if (!trimmedName) {
      toast.error("Please enter your student's first name.");
      return;
    }
    toast.success(`Request received for ${trimmedName}`, {
      description:
        "Your Lead Special Education Advocate has been notified to add this student to your family plan.",
    });
    setSiblingFirstName("");
    setSiblingAgeOrGrade("");
    setSiblingSchool("");
    setSiblingNotes("");
    setShowAddStudentModal(false);
  };

  return (
    <>
      <section
        aria-label="Family Student Switcher Header"
        data-testid="family-portal-header"
        data-page-id="PG-023-STU"
        className="adm-family-header"
      >
        {/* Blind-Debossed 4K Architectural Lighthouse Imprint Floating Directly in Portal Background */}
        <img
          src="/assets/portal-students/family-lighthouse-emboss.png?v=3"
          alt=""
          aria-hidden="true"
          draggable={false}
          className="hidden sm:block adm-family-lighthouse-art"
        />

        <div className="adm-family-header-inner">
          {/* ── TOP BRAND & FAMILY HEADING ROW ── */}
          <div className={`adm-family-header-top ${hideDock ? "adm-family-header-top--compact" : ""}`}>
            <div className="adm-family-title-col">
              <div className="adm-family-title-wrap">
                <h1 data-testid="family-portal-title" className="adm-family-title">
                  {familyTitle}
                </h1>
                <span aria-hidden="true" className="adm-family-title-rule" />
              </div>
              <p data-testid="family-portal-subtitle" className="adm-family-subtitle">
                {familySubtitle}
              </p>
            </div>

            <div className="hidden md:block adm-family-tagline" aria-hidden="true">
              <span className="block">MORE THAN ADVOCACY.</span>
              <span className="block">A BRIGHTER PATH FOR WHAT&apos;S AHEAD.</span>
            </div>
          </div>

          {/* ── CENTERPIECE 4K MACHINED RECESSED STUDENT SWITCHER BEZEL ── */}
          {!hideDock && (
          <div className="adm-family-dock-wrap">
            <span aria-hidden="true" className="adm-family-dock-lug adm-family-dock-lug--left" />
            <span aria-hidden="true" className="adm-family-dock-lug adm-family-dock-lug--right" />

            <div className="adm-family-dock" data-student-switcher-dock="true">
              <div className="adm-family-dock-well">
                <div
                  role="tablist"
                  aria-label="Select a student portal"
                  data-testid="family-student-switcher-dock"
                  className={`adm-family-dock-grid ${
                    isSingleStudent
                      ? "adm-family-dock-grid--single"
                      : "adm-family-dock-grid--multi"
                  }`}
                  style={
                    !isSingleStudent
                      ? ({ "--adm-student-cols": gridColumnCount } as React.CSSProperties)
                      : undefined
                  }
                >
                  {effectiveStudents.map((student, idx) => {
                    const isActive =
                      resolvedActiveStudent !== undefined &&
                      String(student.id) === String(resolvedActiveStudent.id);
                    const firstName = (student.firstName || "Student").trim();
                    const fullName = `${firstName} ${student.lastName || ""}`.trim();
                    const ageLine = resolveStudentAgeLine(
                      student,
                      isActive ? activeStudentAgeFallback : undefined
                    );

                    return (
                      <button
                        key={student.id ?? idx}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        data-testid={`family-student-tile-${student.id}`}
                        data-active={isActive ? "true" : "false"}
                        onClick={() => {
                          const numericId = Number(student.id);
                          if (Number.isFinite(numericId) && numericId > 0) {
                            onSelectStudent?.(numericId);
                          }
                        }}
                        title={`View ${fullName}'s portal`}
                        className={`adm-family-tile ${
                          isActive ? "adm-family-tile--active" : "adm-family-tile--raised"
                        }`}
                      >
                        <span className="adm-family-tile-name">{firstName}</span>
                        {ageLine && <span className="adm-family-tile-age">{ageLine}</span>}
                        <span
                          aria-hidden="true"
                          data-student-led-active={isActive ? "true" : undefined}
                          className={`adm-family-led ${
                            isActive ? "adm-family-led--on" : "adm-family-led--off"
                          }`}
                        />
                      </button>
                    );
                  })}

                  {/* Single-student plan: "+ Add student to your plan" raised machined hardware key */}
                  {isSingleStudent && (
                    <button
                      type="button"
                      data-testid="family-add-student-tile"
                      onClick={() => setShowAddStudentModal(true)}
                      className="adm-family-tile adm-family-tile--raised adm-family-add-tile"
                    >
                      <img
                        src="/assets/portal-students/family-brass-plus.png?v=1"
                        alt=""
                        aria-hidden="true"
                        draggable={false}
                        className="adm-family-add-plus"
                      />
                      <span className="adm-family-add-label">Add student to your plan</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
          )}
        </div>
      </section>

      {/* ── ADD STUDENT TO YOUR PLAN ADMIRALTY DIALOG ── */}
      <Dialog open={showAddStudentModal} onOpenChange={setShowAddStudentModal}>
        <DialogContent className="bg-gradient-to-b from-[#0b213d] via-[#07182f] to-[#041020] border border-[#C5A059]/45 text-white max-w-md shadow-[0_24px_60px_rgba(0,4,14,0.9)] rounded-2xl p-6">
          <DialogHeader className="border-b border-white/10 pb-3.5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#0e2a4c] border border-[#C5A059]/50 flex items-center justify-center shrink-0">
                <UserPlus className="w-5 h-5 text-[#e6cd98]" />
              </div>
              <div>
                <DialogTitle
                  className="text-xl font-medium text-[#e6cd98]"
                  style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                >
                  Add a Student to Your Plan
                </DialogTitle>
                <DialogDescription className="text-xs text-[#b4cee6] mt-0.5">
                  Share a few details and your advocate will link their student dossier under{" "}
                  {familyTitle}.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <form onSubmit={handleAddStudentSubmit} className="space-y-4 mt-2">
            <div>
              <label
                htmlFor="add-student-first-name"
                className="block text-xs font-medium text-[#d8c7a5] mb-1.5"
              >
                Student First Name
              </label>
              <input
                id="add-student-first-name"
                type="text"
                required
                value={siblingFirstName}
                onChange={(e) => setSiblingFirstName(e.target.value)}
                placeholder="e.g., Nora"
                className="w-full rounded-lg bg-[#041122] border border-[#76a8da]/30 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-[#e6cd98]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="add-student-age-grade"
                  className="block text-xs font-medium text-[#d8c7a5] mb-1.5"
                >
                  Age or Grade
                </label>
                <input
                  id="add-student-age-grade"
                  type="text"
                  value={siblingAgeOrGrade}
                  onChange={(e) => setSiblingAgeOrGrade(e.target.value)}
                  placeholder="e.g., Age 11 · 5th Grade"
                  className="w-full rounded-lg bg-[#041122] border border-[#76a8da]/30 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-[#e6cd98]"
                />
              </div>
              <div>
                <label
                  htmlFor="add-student-school"
                  className="block text-xs font-medium text-[#d8c7a5] mb-1.5"
                >
                  School (Optional)
                </label>
                <input
                  id="add-student-school"
                  type="text"
                  value={siblingSchool}
                  onChange={(e) => setSiblingSchool(e.target.value)}
                  placeholder="Current school name"
                  className="w-full rounded-lg bg-[#041122] border border-[#76a8da]/30 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-[#e6cd98]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="add-student-notes"
                className="block text-xs font-medium text-[#d8c7a5] mb-1.5"
              >
                Plan Type or Notes (Optional)
              </label>
              <textarea
                id="add-student-notes"
                rows={2}
                value={siblingNotes}
                onChange={(e) => setSiblingNotes(e.target.value)}
                placeholder="IEP, 504 Plan, or initial evaluation needs..."
                className="w-full rounded-lg bg-[#041122] border border-[#76a8da]/30 px-3.5 py-2 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-[#e6cd98] resize-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-white/10">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setShowAddStudentModal(false)}
                className="text-[#b4cee6] hover:text-white hover:bg-white/5 cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                className="bg-gradient-to-r from-[#DFBE77] via-[#C5A059] to-[#9E7D3B] text-[#07162B] font-bold border border-[#FFE394]/60 hover:brightness-110 cursor-pointer gap-2"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Send Request to Advocate</span>
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function FamilyStudentSwitcherHeader(props: FamilyStudentSwitcherHeaderProps) {
  return (
    <ScopedErrorBoundary moduleName="Family Portal Header">
      <FamilyStudentSwitcherHeaderInner {...props} />
    </ScopedErrorBoundary>
  );
}

export default FamilyStudentSwitcherHeader;
