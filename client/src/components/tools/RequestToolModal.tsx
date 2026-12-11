import React, { useId, useState, useEffect } from "react";
import { Plus, CheckCircle2, Send } from "lucide-react";
import {
  WaypointBrassButton,
  WaypointSecondaryButton,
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
      size="form"
      usePlaceMarker
      hidePlaceMarker={submitted}
      className="sm:max-w-[680px]"
      data-testid="request-tool-window"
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
        <form id={formId} onSubmit={handleSubmit} className="space-y-5 text-left">
          <section data-waypoint-section="tool-basics" className="space-y-3">
            <h3 data-waypoint-heading className="wp-section-heading">
              Instrument details
            </h3>

            <div>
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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

            <div>
              <span className="wp-field-label">Priority / timing</span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {[
                  "Nice to have",
                  "Needed for upcoming IEP",
                  "High practice priority",
                ].map((level) => {
                  const active = urgency === level;
                  return (
                    <button
                      key={level}
                      type="button"
                      data-selected={active ? "true" : "false"}
                      onClick={() => setUrgency(level)}
                      className="wp-choice-pill !px-2.5 !text-xs text-center"
                    >
                      {level}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          <section
            data-waypoint-section="tool-workflow"
            className="space-y-3 pt-4 border-t border-[rgba(141,171,206,0.24)]"
          >
            <h3 data-waypoint-heading className="wp-section-heading">
              Workflow description
            </h3>

            <div>
              <label htmlFor={`${formId}-desc`} className="wp-field-label">
                What should this tool do? *
              </label>
              <textarea
                id={`${formId}-desc`}
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the workflow, inputs (e.g. uploading an evaluation or logging service minutes), and the output you'd like it to generate..."
                className="wp-textarea resize-none leading-relaxed"
              />
            </div>

            {savedRequests.length > 0 && (
              <div className="pt-2 border-t border-[rgba(141,171,206,0.2)] space-y-2">
                <span className="text-[11px] uppercase tracking-wider text-[#B4C4D8] font-semibold block">
                  Your Recent Tool Requests ({savedRequests.length})
                </span>
                <div className="max-h-28 overflow-y-auto space-y-1.5 pr-1">
                  {savedRequests.slice(0, 3).map((req) => (
                    <div
                      key={req.id}
                      className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-[#061326] border border-[rgba(141,171,206,0.22)] text-xs"
                    >
                      <div className="truncate pr-2">
                        <span className="font-semibold text-[#FFF4D4]">
                          {req.toolName}
                        </span>
                        <span className="text-[#9FB2CA] ml-2">· {req.category}</span>
                      </div>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 shrink-0">
                        Submitted {req.createdAt}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        </form>
      ) : (
        <div className="py-6 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-emerald-500/15 border border-emerald-400/40 flex items-center justify-center mx-auto text-emerald-300">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <div className="space-y-1.5 max-w-md mx-auto">
            <h4 className="wp-section-heading text-xl">
              Request logged in workshop
            </h4>
            <p className="text-sm text-[#C8D0E4] leading-relaxed">
              We’ve added{" "}
              <span className="text-[#FFE394] font-semibold">“{toolName}”</span> to our
              instrument roadmap under <span className="text-white">{category}</span>.
            </p>
          </div>
        </div>
      )}
    </WaypointWindow>
  );
}

