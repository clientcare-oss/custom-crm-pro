import React, { useId, useState, useEffect } from "react";
import { Plus, CheckCircle2, Send } from "lucide-react";
import {
  WaypointBrassButton,
  WaypointFormSection,
  WaypointSecondaryButton,
  WaypointSelectionKeys,
  WaypointWindow,
} from "@/components/ui/WaypointWindow";

export interface ToolRequestSubmission {
  id: string;
  toolName: string;
  category: string;
  audience: string;
  urgency: string;
  description: string;
  createdAt: string;
}

interface RequestToolModalProps {
  open: boolean;
  onClose: () => void;
}

const STORAGE_KEY = "waypoint_tool_requests_v1";

export function RequestToolModal({ open, onClose }: RequestToolModalProps) {
  const [toolName, setToolName] = useState("");
  const [category, setCategory] = useState("Meeting Support");
  const [audience, setAudience] = useState("Both Parents & Advocates");
  const [urgency, setUrgency] = useState("Needed for upcoming IEP");
  const [description, setDescription] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [savedRequests, setSavedRequests] = useState<ToolRequestSubmission[]>(
    []
  );

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        setSavedRequests(JSON.parse(raw));
      }
    } catch {
      // ignore storage errors
    }
  }, [open]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!toolName.trim() || !description.trim()) {
      import("sonner").then(({ toast }) =>
        toast.error(
          "Please enter a tool name and describe what it should help with."
        )
      );
      return;
    }

    const newEntry: ToolRequestSubmission = {
      id: `req-${Date.now()}`,
      toolName: toolName.trim(),
      category,
      audience,
      urgency,
      description: description.trim(),
      createdAt: new Date().toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      }),
    };

    const next = [newEntry, ...savedRequests];
    setSavedRequests(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }

    setSubmitted(true);
    import("sonner").then(({ toast }) =>
      toast.success(
        `Tool request "${newEntry.toolName}" submitted to the Waypoint product team!`
      )
    );
  };

  const formId = useId();

  const handleResetAndClose = () => {
    setToolName("");
    setDescription("");
    setSubmitted(false);
    onClose();
  };

  return (
    <WaypointWindow
      open={open}
      onOpenChange={(next) => {
        if (!next) handleResetAndClose();
      }}
      title="Request a New Tool"
      description="Tell us what advocacy instrument, calculator, or document builder you want in the cabinet next."
      variant="medium"
      surface="ivory"
      showClip
      usePlaceMarker
      hidePlaceMarker={submitted}
      data-testid="request-tool-window"
      footerLeft={!submitted ? <span>* Required fields</span> : undefined}
      footer={
        !submitted ? (
          <>
            <WaypointSecondaryButton onClick={handleResetAndClose}>
              Cancel
            </WaypointSecondaryButton>
            <WaypointBrassButton type="submit" form={formId}>
              <Send className="h-3.5 w-3.5" />
              <span>Submit tool request</span>
            </WaypointBrassButton>
          </>
        ) : (
          <>
            <WaypointSecondaryButton
              onClick={() => {
                setToolName("");
                setDescription("");
                setSubmitted(false);
              }}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Request another</span>
            </WaypointSecondaryButton>
            <WaypointBrassButton onClick={handleResetAndClose}>
              Done
            </WaypointBrassButton>
          </>
        )
      }
    >
      {!submitted ? (
        <form id={formId} onSubmit={handleSubmit} className="space-y-6 text-left">
          <WaypointFormSection sectionId="tool-basics" heading="Instrument details" showExtendingRule>
            <div data-waypoint-row="tool-name">
              <label htmlFor={`${formId}-name`} className="wp-field-label">
                Instrument or tool name *
              </label>
              <input
                id={`${formId}-name`}
                type="text"
                value={toolName}
                onChange={(e) => setToolName(e.target.value)}
                placeholder="e.g., 504 Plan Builder, FBA Behavior Data Tracker, MDR Prep Guide..."
                className="wp-input"
              />
            </div>

            <div data-waypoint-row="tool-category" className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor={`${formId}-cat`} className="wp-field-label">
                  Category
                </label>
                <select
                  id={`${formId}-cat`}
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="wp-select"
                >
                  <option value="Meeting Support">Meeting Support</option>
                  <option value="Document Review & Analysis">
                    Document Review &amp; Analysis
                  </option>
                  <option value="Concern & Dispute Resolution">
                    Concern &amp; Dispute Resolution
                  </option>
                  <option value="Case Chronology & Timelines">
                    Case Chronology &amp; Timelines
                  </option>
                  <option value="Quick Micro-Tool / Generator">
                    Quick Micro-Tool / Generator
                  </option>
                </select>
              </div>

              <div>
                <label htmlFor={`${formId}-aud`} className="wp-field-label">
                  Primary audience
                </label>
                <select
                  id={`${formId}-aud`}
                  value={audience}
                  onChange={(e) => setAudience(e.target.value)}
                  className="wp-select"
                >
                  <option value="Both Parents & Advocates">
                    Both Parents &amp; Advocates
                  </option>
                  <option value="Parents & Families">Parents &amp; Families</option>
                  <option value="Lead Special Education Advocates">
                    Lead Special Education Advocates
                  </option>
                </select>
              </div>
            </div>

            <div data-waypoint-row="tool-urgency">
              <span className="wp-field-label" id={`${formId}-urgency-label`}>
                Priority / timing
              </span>
              <WaypointSelectionKeys
                ariaLabelledBy={`${formId}-urgency-label`}
                value={urgency}
                onChange={setUrgency}
                options={[
                  { label: "Nice to have", value: "Nice to have" },
                  { label: "Needed for upcoming IEP", value: "Needed for upcoming IEP" },
                  { label: "High practice priority", value: "High practice priority" },
                ]}
              />
            </div>
          </WaypointFormSection>

          <div className="wp-doc-divider" aria-hidden="true" />

          <WaypointFormSection sectionId="tool-workflow" heading="Workflow description" showExtendingRule>
            <div data-waypoint-row="tool-desc">
              <label htmlFor={`${formId}-desc`} className="wp-field-label">
                What should this tool do? *
              </label>
              <textarea
                id={`${formId}-desc`}
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the workflow, inputs (e.g. uploading an evaluation or logging service minutes), and the output you'd like it to generate..."
                className="wp-textarea resize-y leading-relaxed"
              />
            </div>

            {savedRequests.length > 0 && (
              <div className="pt-3 border-t border-[#101A30]/15 space-y-2">
                <span className="text-xs uppercase tracking-wider text-[#4B5870] font-bold block">
                  Your Recent Tool Requests ({savedRequests.length})
                </span>
                <div className="max-h-32 overflow-y-auto space-y-1.5 pr-1">
                  {savedRequests.slice(0, 3).map((req) => (
                    <div
                      key={req.id}
                      className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#FCFAF6] border border-[#101A30]/15 text-xs"
                    >
                      <div className="truncate pr-2">
                        <span className="font-semibold text-[#101A30]">
                          {req.toolName}
                        </span>
                        <span className="text-[#4B5870] ml-2">· {req.category}</span>
                      </div>
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300 shrink-0 font-medium">
                        Submitted {req.createdAt}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </WaypointFormSection>
        </form>
      ) : (
        <div className="py-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-emerald-600/15 border border-emerald-700/35 flex items-center justify-center mx-auto text-emerald-700">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <div className="space-y-1.5 max-w-md mx-auto">
            <h4 className="wp-doc-section-heading text-xl">
              Request logged in workshop
            </h4>
            <p className="text-sm text-[#394761] leading-relaxed">
              We’ve added{" "}
              <span className="text-[#101A30] font-bold">“{toolName}”</span> to our
              instrument roadmap under <span className="font-semibold text-[#101A30]">{category}</span>.
            </p>
          </div>
        </div>
      )}
    </WaypointWindow>
  );
}

