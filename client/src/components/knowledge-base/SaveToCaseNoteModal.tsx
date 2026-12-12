import { useId, useState } from "react";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { CheckCircle2, UserCheck } from "lucide-react";
import {
  WaypointField,
  WaypointFormSection,
  WaypointPrimaryAction,
  WaypointSecondaryButton,
  WaypointWindow,
} from "@/components/ui/WaypointWindow";
import type { LegalReference } from "../../../../shared/stateEducationLawData";

interface SaveToCaseNoteModalProps {
  reference: LegalReference | null;
  isOpen: boolean;
  onClose: () => void;
  onSaved?: () => void;
}

export default function SaveToCaseNoteModal({
  reference,
  isOpen,
  onClose,
  onSaved,
}: SaveToCaseNoteModalProps) {
  const formId = useId();
  const [selectedContactId, setSelectedContactId] = useState<number | "">("");
  const [advocateNote, setAdvocateNote] = useState("");
  const [searchContact, setSearchContact] = useState("");

  const { data: contacts = [], isLoading: loadingContacts } = trpc.contacts.list.useQuery();
  const utils = trpc.useUtils();

  const saveMutation = trpc.stateLaw.saveToCaseNote.useMutation({
    onSuccess: (res) => {
      toast.success(`Legal citation attached to ${res.studentName}'s case record and timeline.`);
      utils.contacts.invalidate();
      onSaved?.();
      onClose();
      setAdvocateNote("");
      setSelectedContactId("");
    },
    onError: (err) => {
      toast.error(err.message || "Failed to attach legal citation to case notes");
    },
  });

  if (!reference) return null;

  const filteredContacts = contacts.filter((c: any) => {
    const fullName = `${c.firstName || ""} ${c.lastName || ""}`.toLowerCase();
    const search = searchContact.toLowerCase();
    return fullName.includes(search) || (c.schoolDistrict || "").toLowerCase().includes(search);
  });

  const selectedContact = contacts.find((c: any) => c.id === selectedContactId);

  const handleSave = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!selectedContactId) {
      toast.error("Please select a student or client record");
      return;
    }

    saveMutation.mutate({
      referenceId: reference.id,
      studentContactId: Number(selectedContactId),
      advocateCustomNote: advocateNote.trim() || undefined,
    });
  };

  return (
    <WaypointWindow
      open={isOpen}
      onOpenChange={(open) => !open && onClose()}
      title="Save Citation to Student Case Notes"
      description="Attach this verified statutory citation and advocacy guidance directly to a student's case timeline and notes."
      variant="medium"
      surface="ivory"
      showClip
      usePlaceMarker
      preventClose={saveMutation.isPending}
      data-testid="save-citation-case-note-window"
      footerLeft={
        selectedContact ? (
          <span className="inline-flex items-center gap-2 text-[#F3D68A]">
            <UserCheck className="w-4 h-4 shrink-0" />
            <span>
              Selected: {selectedContact.firstName} {selectedContact.lastName}
            </span>
          </span>
        ) : (
          <span>Select a student case to continue</span>
        )
      }
      footer={
        <>
          <WaypointSecondaryButton onClick={onClose} disabled={saveMutation.isPending}>
            Cancel
          </WaypointSecondaryButton>
          <WaypointPrimaryAction
            type="submit"
            form={formId}
            disabled={!selectedContactId}
            isPending={saveMutation.isPending}
            pendingLabel="Attaching..."
          >
            Save to case file
          </WaypointPrimaryAction>
        </>
      }
    >
      <form id={formId} onSubmit={handleSave} className="space-y-6">
        {/* Reference Preview Card */}
        <div className="wp-repeatable-card space-y-1.5">
          <div className="flex items-center justify-between gap-2 flex-wrap text-xs">
            <span className="font-mono text-[#8A631B] font-bold">
              {reference.state} · {reference.citation}
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-[#122B47] text-[#FFE394] text-[11px] font-semibold">
              {reference.category}
            </span>
          </div>
          <div className="text-base font-serif font-bold text-[#101A30]">
            {reference.title}
          </div>
          <p className="text-xs sm:text-sm text-[#394761] line-clamp-2 leading-relaxed">
            {reference.plainLanguageExplanation}
          </p>
        </div>

        <WaypointFormSection sectionId="select-case" heading="Select student case" showExtendingRule>
          <div data-waypoint-row="citation-student-search" className="space-y-3">
            <WaypointField label="Search student or district" htmlFor={`${formId}-search`}>
              <input
                id={`${formId}-search`}
                type="text"
                value={searchContact}
                onChange={(e) => setSearchContact(e.target.value)}
                placeholder="Search student or district..."
                className="wp-input"
              />
            </WaypointField>

            <div className="max-h-44 overflow-y-auto space-y-1.5 rounded-lg border border-[#101A30]/20 bg-[#FCFAF6] p-2">
              {loadingContacts ? (
                <div className="p-3 text-center text-xs text-[#4B5870]">
                  Loading student records...
                </div>
              ) : filteredContacts.length === 0 ? (
                <div className="p-3 text-center text-xs text-[#4B5870]">
                  No matching students found
                </div>
              ) : (
                filteredContacts.slice(0, 15).map((contact: any) => {
                  const isSelected = selectedContactId === contact.id;
                  return (
                    <button
                      key={contact.id}
                      type="button"
                      onClick={() => setSelectedContactId(contact.id)}
                      className={`w-full text-left px-3.5 py-2.5 rounded-lg text-sm flex items-center justify-between transition-colors cursor-pointer ${
                        isSelected
                          ? "bg-[#122B47] text-[#FFF4D4] border border-[#C5A059] shadow-xs"
                          : "hover:bg-[#EFE6D6] text-[#101A30] border border-transparent"
                      }`}
                    >
                      <div className="flex flex-col">
                        <span className="font-semibold">
                          {contact.firstName} {contact.lastName}
                        </span>
                        <span
                          className={`text-xs ${
                            isSelected ? "text-[#C8D4E6]" : "text-[#4B5870]"
                          }`}
                        >
                          {contact.schoolDistrict || contact.email || "Student Case"}
                        </span>
                      </div>
                      {isSelected && <CheckCircle2 className="w-4 h-4 text-[#F3D68A]" />}
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <div data-waypoint-row="citation-advocate-note">
            <WaypointField label="Advocate note / context (optional)" htmlFor={`${formId}-note`}>
              <textarea
                id={`${formId}-note`}
                rows={3}
                value={advocateNote}
                onChange={(e) => setAdvocateNote(e.target.value)}
                placeholder="e.g. Cite during next week's IEP meeting regarding the 60-day psychological reevaluation timeline."
                className="wp-textarea resize-y"
              />
            </WaypointField>
          </div>
        </WaypointFormSection>
      </form>
    </WaypointWindow>
  );
}
