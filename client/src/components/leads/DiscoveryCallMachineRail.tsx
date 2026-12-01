import React from "react";
import { Check, ClipboardCheck, Ear, Phone } from "lucide-react";
import type { FamilyResponsesSheetData } from "./DiscoveryDeskPassSheet";
import type { CallAttemptStateSummary, DiscoveryMachineStep } from "./discoveryCallMachineHelpers";

export const THREE_CALL_STAGES: ReadonlyArray<{
  step: DiscoveryMachineStep;
  labelLine1: string;
  labelLine2: string;
  ariaLabel: string;
}> = [
  { step: 1, labelLine1: "CALL", labelLine2: "THE FAMILY", ariaLabel: "Step 1: Call the family" },
  {
    step: 2,
    labelLine1: "LISTEN TO",
    labelLine2: "THEIR STORY",
    ariaLabel: "Step 2: Listen to their story",
  },
  {
    step: 3,
    labelLine1: "RECORD",
    labelLine2: "THE OUTCOME",
    ariaLabel: "Step 3: Record the outcome",
  },
];

interface DiscoveryCallMachineRailProps {
  activeStep: DiscoveryMachineStep;
  callState: CallAttemptStateSummary;
  passData: FamilyResponsesSheetData;
  studentDisplay: string;
  hasNotes: boolean;
  onOpenFullAnswers: () => void;
  onSelectStep: (step: DiscoveryMachineStep) => void;
}

/**
 * Photorealistic desktop hardware ticket bay + 3 swappable chamfered stage bezel slots
 * seated directly onto dm-chassis-shell.jpg at sub-pixel coordinates.
 */
export function DiscoveryCallMachineRail({
  activeStep,
  callState,
  passData,
  studentDisplay,
  hasNotes,
  onOpenFullAnswers,
  onSelectStep,
}: DiscoveryCallMachineRailProps) {
  return (
    <>
      {/* Built-In Notched Parchment Ticket seated directly inside physical brass L-clamps */}
      <button
        type="button"
        onClick={onOpenFullAnswers}
        data-testid="dcm-ticket-bay"
        className="dcm-hw-ticket-hotspot"
        title="Click to inspect full family details and submitted answers"
      >
        <div className="dcm-hw-ticket-top">
          <div className="dcm-hw-ticket-brand">
            W &nbsp;FAMILY
            <br />
            BOARDING PASS
          </div>
          <div className="dcm-hw-ticket-code">
            LEAD
            <br />#{passData.passCode}
          </div>
        </div>

        <div className="dcm-hw-ticket-family-row">
          <span className="dcm-hw-ticket-family">
            {passData.familyTopLine}
            {passData.hasFamilySuffix ? " FAMILY" : ""}
          </span>
          <span className="dcm-hw-ticket-barcode" aria-hidden="true" />
        </div>

        <div className="dcm-hw-ticket-meta">
          <span className="dcm-hw-ticket-k">Student:</span>
          <span className="dcm-hw-ticket-v" title={studentDisplay || "Not specified yet"}>
            {studentDisplay || "Not specified yet"}
          </span>
          <span className="dcm-hw-ticket-k">Request:</span>
          <span className="dcm-hw-ticket-v" title={passData.supportRequested}>
            {passData.supportRequested}
          </span>
          <span className="dcm-hw-ticket-k">Status:</span>
          <span>
            <span
              className={`dcm-hw-ticket-pill ${
                callState.status === "in_progress"
                  ? "is-in-progress"
                  : callState.status === "attempted"
                    ? "is-attempted"
                    : "is-idle"
              }`}
            >
              {callState.ticketBadgeLabel}
            </span>
          </span>
        </div>
      </button>

      {/* ONLY THE 3 REAL CALL STAGES (Photorealistic Swappable Active/Idle Bezels) */}
      <nav aria-label="Discovery Call Steps">
        {THREE_CALL_STAGES.map((s) => {
          const isActive = activeStep === s.step;
          const isDone =
            (s.step === 1 && callState.canRecordOutcome && activeStep > 1) ||
            (s.step === 2 && hasNotes && activeStep > 2);
          const isLocked = s.step === 3 && !callState.canRecordOutcome;

          return (
            <button
              key={s.step}
              type="button"
              onClick={() => onSelectStep(s.step)}
              aria-current={isActive ? "step" : undefined}
              aria-label={s.ariaLabel}
              aria-disabled={isLocked}
              data-testid={`dcm-stage-${s.step}`}
              className={`dcm-hw-stage-slot is-step-${s.step} ${
                isActive ? "is-active" : isDone ? "is-done" : ""
              } ${isLocked ? "opacity-85" : ""}`}
            >
              <img
                src={
                  isActive
                    ? "/images/discovery-machine/dm-stage-active.png"
                    : "/images/discovery-machine/dm-stage-idle.png"
                }
                alt=""
                aria-hidden="true"
                draggable={false}
                className="dcm-hw-stage-img"
              />
              <span className="dcm-hw-stage-num" aria-hidden="true">
                {isDone ? <Check className="w-[1.2cqw] h-[1.2cqw]" strokeWidth={3} /> : s.step}
              </span>
              <span className="dcm-hw-stage-inner">
                {s.step === 1 && <Phone className="dcm-hw-stage-icon" aria-hidden="true" />}
                {s.step === 2 && <Ear className="dcm-hw-stage-icon" aria-hidden="true" />}
                {s.step === 3 && <ClipboardCheck className="dcm-hw-stage-icon" aria-hidden="true" />}
                <span className="dcm-hw-stage-text">
                  {s.labelLine1}
                  <br />
                  {s.labelLine2}
                </span>
              </span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
