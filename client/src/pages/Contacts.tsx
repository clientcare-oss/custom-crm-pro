import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import VoiceInput from "@/components/VoiceInput";
import {
  WaypointField,
  WaypointFormSection,
  WaypointPrimaryAction,
  WaypointSecondaryButton,
  WaypointWindow,
} from "@/components/ui/WaypointWindow";
import { Loader2, Search, X, Clock, Sparkles, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useState } from "react";
import { useLocation } from "wouter";
import { toast } from "sonner";
import { PhoneInput } from "@/components/PhoneInput";
import { validatePhone, formatPhone } from "@/lib/phone";
import PageIdBadge from "@/components/PageIdBadge";
import { ScopedErrorBoundary } from "@/components/ScopedErrorBoundary";
import MetalPlaqueButton from "@/components/ui/MetalPlaqueButton";
import ContactsLedgerView from "@/components/contact/ledger/ContactsLedgerView";
import ContactImportModal from "@/components/contact/ContactImportModal";
import type { DoNotServeMatchEvaluation } from "@shared/doNotServe";
import { DoNotServeChannelGuard } from "@/components/do-not-serve/DoNotServeChannelGuard";
import { DoNotServeMatchModal } from "@/components/do-not-serve/DoNotServeAlertComponents";
import { DoNotServeDetailDrawer } from "@/components/do-not-serve/DoNotServeDetailDrawer";
import { hasUnresolvedMatch } from "@/components/do-not-serve/doNotServeStyles";

export default function Contacts() {
  const { user } = useAuth();
  const utils = trpc.useUtils();
  const [, setLocation] = useLocation();
  const [open, setOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [formData, setFormData] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    company: "",
    jobTitle: "",
    bestTimeToCall: "",
    secondParentName: "",
    secondParentPhone: "",
    newStudentName: "",
    schoolName: "",
    gradeLevel: "",
    planType: "IEP",
  });

  const { data: contacts, isLoading, refetch } = trpc.contacts.list.useQuery();

  const [searchQuery, setSearchQuery] = useState("");
  const [postCreateDns, setPostCreateDns] = useState<{
    evaluation: DoNotServeMatchEvaluation;
    contactId: number;
  } | null>(null);
  const [dnsDetailEntryId, setDnsDetailEntryId] = useState<number | null>(null);

  const formFullName = `${formData.firstName} ${formData.lastName}`.trim();
  const shouldEvalDraft =
    open &&
    Boolean(
      formData.email.trim().length > 4 ||
        formData.phone.replace(/\D/g, "").length >= 10 ||
        formFullName.split(/\s+/).filter(Boolean).length >= 2
    );

  const { data: draftDnsEval } = trpc.doNotServe.evaluateCandidate.useQuery(
    {
      contactId: editingId || undefined,
      fullName: formFullName || undefined,
      phone: formData.phone.trim() || undefined,
      email: formData.email.trim() || undefined,
      aliases: formData.secondParentName.trim() ? [formData.secondParentName.trim()] : undefined,
      channel: "contact_form",
      targetEntityType: editingId ? "contact" : "contact_draft",
      targetEntityId: String(editingId || formData.phone || formData.email || formFullName || "draft"),
    },
    { enabled: shouldEvalDraft }
  );

  const createMutation = trpc.contacts.create.useMutation({
    onSuccess: (data: any) => {
      toast.success(
        data?.createdStudentId
          ? "Contact & linked student file created!"
          : "Contact created successfully"
      );
      if (hasUnresolvedMatch(data?.doNotServeEvaluation)) {
        setPostCreateDns({
          evaluation: data.doNotServeEvaluation,
          contactId: Number(data?.id || 0),
        });
      }
      setSearchQuery("");
      utils.contacts.list.invalidate();
      utils.pipeline.cards.list.invalidate();
      refetch();
      setOpen(false);
      setFormData({
        firstName: "",
        lastName: "",
        email: "",
        phone: "",
        company: "",
        jobTitle: "",
        bestTimeToCall: "",
        secondParentName: "",
        secondParentPhone: "",
        newStudentName: "",
        schoolName: "",
        gradeLevel: "",
        planType: "IEP",
      });
    },
    onError: (error) => {
      toast.error(error.message || "Failed to create contact");
    },
  });

  const createSamplePairMutation = trpc.contacts.createSamplePair.useMutation({
    onSuccess: (data) => {
      toast.success(data.message || "Sample student & parent pair created!");
      setSearchQuery("");
      utils.contacts.list.invalidate();
      utils.pipeline.cards.list.invalidate();
      refetch();
      setOpen(false);
    },
    onError: (e) => toast.error(e.message || "Failed to create sample pair"),
  });

  const handleFillSample = () => {
    const SAMPLE_FAMILIES = [
      {
        firstName: "Sarah",
        lastName: "Sterling",
        email: "sarah.sterling@sample.waypointadvocates.com",
        phone: "(404) 555-0182",
        company: "Sterling Family",
        jobTitle: "Parent / Guardian",
        bestTimeToCall: "Mornings before 11:00 AM",
        secondParentName: "Jonathan Sterling",
        secondParentPhone: "(404) 555-8834",
        newStudentName: "Lucas Sterling",
        schoolName: "North Atlanta High",
        gradeLevel: "10th Grade",
        planType: "IEP",
      },
      {
        firstName: "David",
        lastName: "Robin",
        email: "david.robin@sample.waypointadvocates.com",
        phone: "(404) 555-0194",
        company: "Robin Family",
        jobTitle: "Parent / Guardian",
        bestTimeToCall: "Afternoons after 2:00 PM",
        secondParentName: "Rachel Robin",
        secondParentPhone: "(404) 555-0192",
        newStudentName: "Maya Robin",
        schoolName: "Decatur High School",
        gradeLevel: "8th Grade",
        planType: "504",
      },
      {
        firstName: "Kendra",
        lastName: "Mitchell",
        email: "kendra.mitchell@sample.waypointadvocates.com",
        phone: "(770) 555-0138",
        company: "Mitchell Family",
        jobTitle: "Parent / Guardian",
        bestTimeToCall: "Mid-day 12:00 PM - 1:00 PM",
        secondParentName: "Marcus Mitchell",
        secondParentPhone: "(770) 555-0140",
        newStudentName: "Elijah Mitchell",
        schoolName: "Walton High School",
        gradeLevel: "11th Grade",
        planType: "IEP",
      },
    ];
    const pick = SAMPLE_FAMILIES[Math.floor(Math.random() * SAMPLE_FAMILIES.length)];
    setFormData(pick);
    toast.info(`Filled sample parent (${pick.firstName} ${pick.lastName}) & student (${pick.newStudentName})`);
  };

  const updateMutation = trpc.contacts.update.useMutation({
    onSuccess: () => {
      toast.success("Contact updated successfully");
      utils.contacts.list.invalidate();
      refetch();
      setOpen(false);
      setEditingId(null);
      setFormData({
        firstName: "",
        lastName: "",
        email: "",
        phone: "",
        company: "",
        jobTitle: "",
        bestTimeToCall: "",
        secondParentName: "",
        secondParentPhone: "",
        newStudentName: "",
        schoolName: "",
        gradeLevel: "",
        planType: "IEP",
      });
    },
    onError: (error) => {
      toast.error(error.message || "Failed to update contact");
    },
  });

  const deleteMutation = trpc.contacts.delete.useMutation({
    onSuccess: () => {
      toast.success("Contact deleted successfully");
      utils.contacts.list.invalidate();
      refetch();
    },
    onError: (error) => {
      toast.error(error.message || "Failed to delete contact");
    },
  });

  const resendPortalLinkMutation = trpc.portalProvisioning.resendPortalLink.useMutation({
    onSuccess: (data) => {
      toast.success(data.message || "Invitation link sent successfully");
    },
    onError: (error) => {
      toast.error(error.message || "Failed to resend portal link");
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.firstName.trim()) {
      toast.error("Please enter a name");
      return;
    }
    const phoneErr = validatePhone(formData.phone);
    if (phoneErr) {
      toast.error(phoneErr);
      return;
    }
    let firstName = formData.firstName.trim();
    let lastName = formData.lastName.trim();
    if (!lastName && firstName.includes(" ")) {
      const parts = firstName.split(/\s+/);
      firstName = parts[0] || firstName;
      lastName = parts.slice(1).join(" ");
    }
    if (!lastName && formData.newStudentName.trim().includes(" ")) {
      const sParts = formData.newStudentName.trim().split(/\s+/);
      lastName = sParts.slice(1).join(" ");
    }
    if (!lastName) {
      lastName = "Client";
    }
    // Auto-format phone before saving
    const { newStudentName, schoolName, gradeLevel, planType, ...rest } = formData;
    const data = {
      ...rest,
      firstName,
      lastName,
      phone: formatPhone(formData.phone),
      secondParentName: formData.secondParentName.trim() || undefined,
      secondParentPhone: formData.secondParentPhone.trim()
        ? formatPhone(formData.secondParentPhone.trim())
        : undefined,
    };
    if (editingId) {
      updateMutation.mutate({ id: editingId, ...data });
    } else {
      createMutation.mutate({
        ...data,
        ...(newStudentName.trim()
          ? {
              newStudentName: newStudentName.trim(),
              schoolName: schoolName.trim() || undefined,
              gradeLevel: gradeLevel.trim() || undefined,
              planType: planType || "IEP",
            }
          : {}),
      });
    }
  };

  const handleOpenAddContact = () => {
    setEditingId(null);
    setFormData({
      firstName: "",
      lastName: "",
      email: "",
      phone: "",
      company: "",
      jobTitle: "",
      bestTimeToCall: "",
      secondParentName: "",
      secondParentPhone: "",
      newStudentName: "",
      schoolName: "",
      gradeLevel: "",
      planType: "IEP",
    });
    setOpen(true);
  };

  const handleEdit = (contact: any) => {
    setEditingId(contact.id);
    setFormData({
      firstName: contact.firstName,
      lastName: contact.lastName,
      email: contact.email || "",
      phone: contact.phone || "",
      company: contact.company || "",
      jobTitle: contact.jobTitle || "",
      bestTimeToCall: contact.bestTimeToCall || "",
      secondParentName: contact.secondParentName || "",
      secondParentPhone: contact.secondParentPhone || "",
      newStudentName: "",
      schoolName: "",
      gradeLevel: "",
      planType: "IEP",
    });
    setOpen(true);
  };

  const handleDelete = (id: number) => {
    if (confirm("Are you sure you want to delete this contact?")) {
      deleteMutation.mutate({ id });
    }
  };

  return (
    <ScopedErrorBoundary moduleName="Contacts">
      <div className="min-h-screen w-full relative bg-[#07152B] text-[#F0DFC5] flex flex-col">
        {/* Fixed Viewport Desk Background: Locks to screen viewport so the full desk, lamp, books, and pen fit 100% in view */}
        <div
          className="fixed inset-0 pointer-events-none z-0"
          style={{
            backgroundImage: "url('/decor/contacts-desk-bg.png?v=20261001-v4')",
            backgroundSize: "100% 100%",
            backgroundPosition: "center center",
            backgroundRepeat: "no-repeat",
          }}
        />

        {/* ─── Top Header Deck: Title, Search Bar, Add Contact Button, Page ID Badge ─── */}
        <div className="w-full relative z-20 px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-2 select-none">
          {/* Rule E: Page ID Badge in top-right */}
          <div className="absolute top-4 right-4 sm:right-6 z-30">
            <PageIdBadge id="PG-002" name="Contacts Directory" />
          </div>

          <div className="flex flex-col gap-3 sm:gap-3.5 max-w-7xl">
            {/* Crisp Gold Typography for Contacts & Subtitle */}
            <div className="flex flex-col justify-start">
              <h1 className="font-serif text-2xl sm:text-3xl lg:text-[36px] font-bold tracking-wide leading-none bg-gradient-to-b from-[#FFF2D9] via-[#F3D193] to-[#C79641] bg-clip-text text-transparent drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]">
                Contacts
              </h1>
              <p className="font-serif text-xs sm:text-sm lg:text-[14px] font-medium text-[#E8D1A7] mt-1.5 leading-none tracking-normal drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">
                Everyone connected to Waypoint.
              </p>
            </div>

            {/* Search Bar + Gold Add Contact Button */}
            <div className="flex items-center gap-2.5 max-w-2xl">
              <div className="relative flex-1 h-10 sm:h-11 flex items-center min-w-0">
                <Search className="absolute left-3.5 sm:left-4 h-4 w-4 text-[#7E97B8] pointer-events-none z-10" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Find a person, school, district, organization..."
                  className="w-full h-full pl-10 pr-9 rounded-xl bg-[#030917]/95 border border-[#1e3250] text-xs sm:text-sm lg:text-[14px] text-[#F0F6FC] placeholder:text-[#647C9D] focus:outline-none focus:border-[#4B70A6] focus:ring-1 focus:ring-[#4B70A6]/40 transition-all shadow-[inset_0_2px_4px_rgba(0,0,0,0.6)] cursor-text select-text"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="absolute right-3 p-1 rounded-full hover:bg-white/10 text-[#7E97B8] hover:text-white transition-colors cursor-pointer z-10"
                    title="Clear search"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {/* Import Contacts Button (.csv, .vcf, .xlsx) */}
              <Button
                type="button"
                onClick={() => setImportModalOpen(true)}
                size="sm"
                className="h-10 sm:h-11 px-3 sm:px-3.5 rounded-xl text-xs sm:text-sm font-serif font-semibold gap-1.5 cursor-pointer bg-[#000820] text-[#FFF4D4] border border-[#C5A059]/65 shadow-[0_2px_8px_rgba(0,0,0,0.8)] hover:border-[#FFE394] hover:bg-[#07162B] transition-all shrink-0"
                title="Import contacts from CSV, Google Contacts, Outlook, vCard (.vcf), or Excel (.xlsx)"
              >
                <Upload className="w-3.5 h-3.5 text-[#C5A059] shrink-0" />
                <span>Import Contacts</span>
              </Button>

              {/* Old-World Forged Brass Plaque Add Contact Button */}
              <MetalPlaqueButton
                onClick={handleOpenAddContact}
                className="h-10 sm:h-11"
                title="Add New Contact"
              >
                Add Contact
              </MetalPlaqueButton>
            </div>
          </div>
        </div>

        {/* Contact Create / Edit Document Holder Window */}
        <WaypointWindow
          open={open}
          onOpenChange={setOpen}
          title={editingId ? "Edit Contact" : "Add New Contact"}
          variant="medium"
          surface="ivory"
          showClip
          usePlaceMarker
          preventClose={createMutation.isPending || updateMutation.isPending}
          data-testid="contacts-editor-window"
          headerActions={
            !editingId ? (
              <div className="hidden sm:flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={createSamplePairMutation.isPending}
                  onClick={() => {
                    createSamplePairMutation.mutate(
                      {},
                      {
                        onSuccess: () => setOpen(false),
                      }
                    );
                  }}
                  className="wp-window-close-btn wp-window-close-btn--sm !text-xs"
                  title="Quickly create a realistic sample student & parent pair"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#F3C876]" />
                  <span>{createSamplePairMutation.isPending ? "Adding..." : "Add Sample Pair"}</span>
                </button>
                <button
                  type="button"
                  onClick={handleFillSample}
                  className="wp-window-close-btn wp-window-close-btn--sm !text-xs"
                  title="Autofill realistic sample contact data"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#FCE09E]" />
                  <span>Fill Form</span>
                </button>
              </div>
            ) : undefined
          }
          footerLeft={<span>* Required fields</span>}
          footer={
            <>
              <WaypointSecondaryButton
                onClick={() => setOpen(false)}
                disabled={createMutation.isPending || updateMutation.isPending}
              >
                Cancel
              </WaypointSecondaryButton>
              <WaypointPrimaryAction
                type="submit"
                form="contacts-editor-form"
                isPending={createMutation.isPending || updateMutation.isPending}
                pendingLabel="Saving..."
              >
                {editingId ? "Update contact" : "Create contact"}
              </WaypointPrimaryAction>
            </>
          }
        >
          <form id="contacts-editor-form" onSubmit={handleSubmit} className="space-y-6">
            {hasUnresolvedMatch(draftDnsEval) && (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-[#B88D3D]/65 bg-[#FDF7E8] px-4 py-3">
                <span className="text-xs sm:text-sm font-medium text-[#5A3D0A]">
                  Restricted record match detected on these contact details.
                </span>
                <DoNotServeChannelGuard
                  evaluation={draftDnsEval}
                  channel="contact_form"
                  targetEntityType={editingId ? "contact" : "contact_draft"}
                  targetEntityId={String(
                    editingId || formData.phone || formData.email || formFullName || "draft"
                  )}
                />
              </div>
            )}

            <WaypointFormSection sectionId="contact-core" heading="Contact information" showExtendingRule>
              <div data-waypoint-row="contact-names" className="grid gap-5 md:grid-cols-2">
                <WaypointField label="First / full name" required>
                  <VoiceInput
                    value={formData.firstName}
                    onChange={(e) =>
                      setFormData({ ...formData, firstName: e.target.value })
                    }
                    placeholder="First or full name"
                    className="wp-input"
                    required
                  />
                </WaypointField>
                <WaypointField label="Last name" hint="Auto-split if entered above">
                  <VoiceInput
                    value={formData.lastName}
                    onChange={(e) =>
                      setFormData({ ...formData, lastName: e.target.value })
                    }
                    placeholder="Last name"
                    className="wp-input"
                  />
                </WaypointField>
              </div>

              <div data-waypoint-row="contact-email-phone" className="grid gap-5 md:grid-cols-2">
                <WaypointField label="Email address">
                  <VoiceInput
                    type="email"
                    value={formData.email}
                    onChange={(e) =>
                      setFormData({ ...formData, email: e.target.value })
                    }
                    placeholder="parent@example.com"
                    className="wp-input"
                  />
                </WaypointField>
                <WaypointField label="Phone number">
                  <PhoneInput
                    value={formData.phone}
                    onChange={(val) => setFormData({ ...formData, phone: val })}
                    className="wp-input"
                  />
                </WaypointField>
              </div>
            </WaypointFormSection>

            {!editingId && (
              <>
                <div className="wp-doc-divider" aria-hidden="true" />
                <div data-waypoint-row="contact-linked-student" className="wp-repeatable-card space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="wp-field-label !mb-0">
                      Linked student name (optional — creates &amp; links student file)
                    </span>
                    <span className="text-xs text-[#4B5870]">Simultaneous setup</span>
                  </div>
                  <VoiceInput
                    value={formData.newStudentName}
                    onChange={(e) =>
                      setFormData({ ...formData, newStudentName: e.target.value })
                    }
                    placeholder="Leave blank if no student"
                    className="wp-input"
                  />
                  {formData.newStudentName.trim() && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                      <VoiceInput
                        value={formData.schoolName}
                        onChange={(e) =>
                          setFormData({ ...formData, schoolName: e.target.value })
                        }
                        placeholder="School name"
                        className="wp-input"
                      />
                      <VoiceInput
                        value={formData.gradeLevel}
                        onChange={(e) =>
                          setFormData({ ...formData, gradeLevel: e.target.value })
                        }
                        placeholder="Grade level"
                        className="wp-input"
                      />
                    </div>
                  )}
                </div>
              </>
            )}

            <div className="wp-doc-divider" aria-hidden="true" />

            <WaypointFormSection sectionId="contact-family-org" heading="Family & organization" showExtendingRule>
              <div data-waypoint-row="contact-spouse" className="grid gap-5 md:grid-cols-2">
                <WaypointField label="Connected spouse name">
                  <VoiceInput
                    value={formData.secondParentName}
                    onChange={(e) =>
                      setFormData({ ...formData, secondParentName: e.target.value })
                    }
                    placeholder="Spouse / co-parent name"
                    className="wp-input"
                  />
                </WaypointField>
                <WaypointField label="Connected spouse phone">
                  <PhoneInput
                    value={formData.secondParentPhone}
                    onChange={(val) =>
                      setFormData({ ...formData, secondParentPhone: val })
                    }
                    className="wp-input"
                  />
                </WaypointField>
              </div>

              <div data-waypoint-row="contact-org" className="grid gap-5 md:grid-cols-2">
                <WaypointField label="Company / household">
                  <VoiceInput
                    value={formData.company}
                    onChange={(e) =>
                      setFormData({ ...formData, company: e.target.value })
                    }
                    placeholder="Household or company"
                    className="wp-input"
                  />
                </WaypointField>
                <WaypointField label="Role / title">
                  <VoiceInput
                    value={formData.jobTitle}
                    onChange={(e) =>
                      setFormData({ ...formData, jobTitle: e.target.value })
                    }
                    placeholder="Parent, Guardian, etc."
                    className="wp-input"
                  />
                </WaypointField>
              </div>

              <div data-waypoint-row="contact-best-time" className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="wp-field-label !mb-0 flex items-center gap-1.5">
                    <Clock className="h-4 w-4 text-[#8A631B]" />
                    <span>Preferred contact time</span>
                  </span>
                  <span className="text-xs text-[#4B5870]">e.g., Weekdays before 1pm</span>
                </div>
                <VoiceInput
                  value={formData.bestTimeToCall}
                  onChange={(e) =>
                    setFormData({ ...formData, bestTimeToCall: e.target.value })
                  }
                  placeholder="Weekdays before 1:00 PM, Mornings 9am–11am"
                  className="wp-input"
                />
                <div className="flex items-center gap-2 flex-wrap pt-1">
                  {[
                    "Weekdays before 1:00 PM",
                    "Mornings (9am – 12pm)",
                    "Afternoons (1pm – 5pm)",
                    "Evenings after 5:00 PM",
                    "Anytime (Standard Hours)",
                  ].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setFormData({ ...formData, bestTimeToCall: preset })}
                      className={cn(
                        "text-xs px-3 py-1 rounded-md border transition-all cursor-pointer font-medium",
                        formData.bestTimeToCall === preset
                          ? "bg-[#122B47] text-[#F6DF9D] border-[#C5A059] shadow-xs"
                          : "bg-[#FCFAF6] text-[#101A30] border-[#101A30]/25 hover:bg-[#EFE6D6]"
                      )}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>
            </WaypointFormSection>
          </form>
        </WaypointWindow>

        {/* ─── 5-Step Contact Import Modal (.csv, .vcf, .xlsx) ─── */}
        <ContactImportModal
          open={importModalOpen}
          onOpenChange={setImportModalOpen}
          existingContacts={contacts || []}
          onImportComplete={() => {
            utils.contacts.list.invalidate();
            refetch();
          }}
        />

        {/* ─── Main Content: Ledger Book Resting on Executive Desk ─── */}
        <div className="w-full relative z-10 -mt-4 sm:-mt-6 lg:-mt-7 pb-6 drop-shadow-[0_12px_32px_rgba(0,0,0,0.85)]">
          <ContactsLedgerView
            contacts={contacts || []}
            searchQuery={searchQuery}
            onEditContact={handleEdit}
            onDeleteContact={handleDelete}
            onOpenAddContact={handleOpenAddContact}
          />
        </div>

        {postCreateDns && (
          <DoNotServeMatchModal
            open={Boolean(postCreateDns)}
            onOpenChange={(next) => {
              if (!next) setPostCreateDns(null);
            }}
            evaluation={postCreateDns.evaluation}
            channel="contact_create"
            targetEntityType="contact"
            targetEntityId={String(postCreateDns.contactId)}
            onViewRestriction={(entryId) => {
              setPostCreateDns(null);
              setDnsDetailEntryId(entryId);
            }}
          />
        )}

        <DoNotServeDetailDrawer
          entryId={dnsDetailEntryId}
          open={Boolean(dnsDetailEntryId)}
          onOpenChange={(next) => {
            if (!next) setDnsDetailEntryId(null);
          }}
        />
      </div>
    </ScopedErrorBoundary>
  );
}
