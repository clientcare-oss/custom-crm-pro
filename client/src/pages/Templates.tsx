import React from "react";
import { ScopedErrorBoundary } from "@/components/ScopedErrorBoundary";
import { FormsPressWorkspace } from "@/components/templates/FormsPressWorkspace";

/**
 * Re-exported for EmailTemplateSelectorDropdown ("Manage Templates" in-composer modal)
 * so existing callers keep working seamlessly inside the unified Forms Press experience.
 */
export function EmailTemplates({
  onBack,
  backLabel = "Back to Templates",
}: {
  onBack: () => void;
  backLabel?: string;
}) {
  return (
    <FormsPressWorkspace
      initialTab="email-templates"
      embeddedOnBack={onBack}
      embeddedBackLabel={backLabel}
    />
  );
}

/**
 * PG-011 · Document & Email Templates (Waypoint Forms Press)
 * Thin top-level controller mounting the Forms Press inside ScopedErrorBoundary.
 */
export default function Templates() {
  return (
    <ScopedErrorBoundary moduleName="Document & Email Templates">
      <FormsPressWorkspace />
    </ScopedErrorBoundary>
  );
}
