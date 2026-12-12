import React, { useId, useState } from "react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import {
  WaypointField,
  WaypointFormSection,
  WaypointPrimaryAction,
  WaypointSecondaryButton,
  WaypointSelectionKeys,
  WaypointWindow,
} from "@/components/ui/WaypointWindow";

interface AddNewContactModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: (contact: any) => void;
}

export function AddNewContactModal({
  open,
  onOpenChange,
  onSuccess,
}: AddNewContactModalProps) {
  const formId = useId();
  const utils = trpc.useUtils();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("GA");
  const [status, setStatus] = useState<"Client" | "Lead" | "Prospect">("Lead");
  const [completionState, setCompletionState] = useState<"idle" | "saving" | "confirmed">("idle");

  const createMutation = trpc.contacts.create.useMutation({
    onSuccess: (newContact) => {
      setCompletionState("confirmed");
      toast.success("Contact created successfully");
      utils.contacts.list.invalidate();
      if (onSuccess) onSuccess(newContact);
      const reduced =
        typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      window.setTimeout(() => {
        setCompletionState("idle");
        onOpenChange(false);
        setFirstName("");
        setLastName("");
        setPhone("");
        setEmail("");
        setCity("");
      }, reduced ? 80 : 420);
    },
    onError: (err) => {
      setCompletionState("idle");
      toast.error(`Failed to create contact: ${err.message}`);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (createMutation.isPending) return;
    if (!firstName.trim()) {
      toast.error("First name is required");
      return;
    }
    createMutation.mutate({
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      phone: phone.trim() || undefined,
      email: email.trim() || undefined,
      city: city.trim() || undefined,
      state: state.trim() || "GA",
      jobTitle: status === "Client" ? "Client" : status === "Lead" ? "Lead" : "Prospect",
    });
  };

  const isDirty = Boolean(
    firstName.trim() || lastName.trim() || phone.trim() || email.trim() || city.trim()
  );

  return (
    <WaypointWindow
      open={open}
      onOpenChange={(next) => {
        if (next) setCompletionState("idle");
        onOpenChange(next);
      }}
      title="Add New Contact"
      description="Quick entry for inbound callers and new inquiries"
      variant="medium"
      surface="ivory"
      showClip
      usePlaceMarker
      preventClose={createMutation.isPending || completionState === "confirmed"}
      hasUnsavedChanges={isDirty && completionState !== "confirmed"}
      completionState={createMutation.isPending ? "saving" : completionState}
      confirmedText="Contact saved"
      data-testid="add-new-contact-window"
      footerLeft={<span>* Required fields</span>}
      footer={
        <>
          <WaypointSecondaryButton
            onClick={() => onOpenChange(false)}
            disabled={createMutation.isPending}
          >
            Cancel
          </WaypointSecondaryButton>
          <WaypointPrimaryAction
            type="submit"
            form={formId}
            isPending={createMutation.isPending}
            pendingLabel="Saving contact..."
            isConfirmed={completionState === "confirmed"}
            confirmedLabel="Contact saved"
          >
            Save contact
          </WaypointPrimaryAction>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-6">
        <WaypointFormSection sectionId="contact-identity" heading="Contact details" showExtendingRule>
          <div data-waypoint-row="contact-name" className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <WaypointField label="First name" htmlFor={`${formId}-first`} required>
              <input
                id={`${formId}-first`}
                type="text"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="First name"
                className="wp-input"
                required
              />
            </WaypointField>
            <WaypointField label="Last name" htmlFor={`${formId}-last`}>
              <input
                id={`${formId}-last`}
                type="text"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder="Last name"
                className="wp-input"
              />
            </WaypointField>
          </div>

          <div data-waypoint-row="contact-reach" className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <WaypointField label="Phone number" htmlFor={`${formId}-phone`}>
              <input
                id={`${formId}-phone`}
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="(770) 555-0199"
                className="wp-input"
              />
            </WaypointField>
            <WaypointField label="Email address" htmlFor={`${formId}-email`}>
              <input
                id={`${formId}-email`}
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="parent@example.com"
                className="wp-input"
              />
            </WaypointField>
          </div>

          <div data-waypoint-row="contact-location" className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            <WaypointField label="City" htmlFor={`${formId}-city`} className="sm:col-span-2">
              <input
                id={`${formId}-city`}
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="City"
                className="wp-input"
              />
            </WaypointField>
            <WaypointField label="State" htmlFor={`${formId}-state`}>
              <input
                id={`${formId}-state`}
                type="text"
                value={state}
                onChange={(e) => setState(e.target.value.toUpperCase())}
                placeholder="GA"
                maxLength={2}
                className="wp-input uppercase"
              />
            </WaypointField>
          </div>
        </WaypointFormSection>

        <div className="wp-doc-divider" aria-hidden="true" />

        <WaypointFormSection sectionId="contact-status" heading="Classification" showExtendingRule>
          <div data-waypoint-row="contact-classification">
            <span id={`${formId}-status-label`} className="wp-field-label">
              Status classification
            </span>
            <WaypointSelectionKeys
              ariaLabelledBy={`${formId}-status-label`}
              value={status}
              onChange={(v) => setStatus(v as "Client" | "Lead" | "Prospect")}
              options={[
                { label: "Lead", value: "Lead" },
                { label: "Prospect", value: "Prospect" },
                { label: "Client", value: "Client" },
              ]}
            />
          </div>
        </WaypointFormSection>
      </form>
    </WaypointWindow>
  );
}

export default AddNewContactModal;
