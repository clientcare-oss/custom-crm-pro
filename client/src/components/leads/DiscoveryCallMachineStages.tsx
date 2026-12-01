import React, { useLayoutEffect, useRef } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Ear,
  Loader2,
  Lock,
  Phone,
  PhoneCall,
  Save,
  X,
} from "lucide-react";
import type { FinishDiscoveryOutcome } from "./DiscoveryDeskStepPanels";
import type { CallAttemptStateSummary, DiscoveryMachineStep } from "./discoveryCallMachineHelpers";

export interface DiscoveryStep1Props {
  parentPhone?: string | null;
  dialablePhone: string | null;
  hasQuoHandoff: boolean;
  isSendingQuo: boolean;
  isLoggingAttempt: boolean;
  isDialingExternal: boolean;
  callState: CallAttemptStateSummary;
  scriptMode: "live" | "voicemail";
  activeScriptText: string;
  saveState: "saved" | "dirty" | "saving" | "error";
  copiedScript: boolean;
  onCallFamily: () => void;
  onSelectScriptMode: (mode: "live" | "voicemail") => void;
  onRecordAttempt: () => void;
  onCopyScript: () => void;
  onChangeScript: (val: string) => void;
  onBlurScript: () => void;
  onContinueToStep2: () => void;
}

/**
 * Step 1 seated directly on the photorealistic desktop hardware keys:
 * CALL SCRIPT label + glowing blue square phone key + CALL FAMILY gold-bevel plate
 * + LIVE ANSWER / VOICEMAIL LED radio bay + recessed script screen with honest attempt recording.
 */
export function DiscoveryMachineStep1Call({
  parentPhone,
  dialablePhone,
  hasQuoHandoff,
  isSendingQuo,
  isLoggingAttempt,
  isDialingExternal,
  callState,
  scriptMode,
  activeScriptText,
  saveState,
  copiedScript,
  onCallFamily,
  onSelectScriptMode,
  onRecordAttempt,
  onCopyScript,
  onChangeScript,
  onBlurScript,
  onContinueToStep2,
}: DiscoveryStep1Props) {
  const scriptTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Auto-fit script font size so Live Answer, Voicemail, and custom scripts NEVER require scrolling.
  useLayoutEffect(() => {
    const el = scriptTextareaRef.current;
    if (!el) return;

    const fitTextWithoutScroll = () => {
      el.style.fontSize = "";
      el.style.overflowY = "hidden";
      const available = el.clientHeight;
      if (available <= 0) return;

      const computedPx = parseFloat(window.getComputedStyle(el).fontSize) || 26;
      let size = Math.min(30, Math.max(18, computedPx));
      el.style.fontSize = `${size}px`;

      while (el.scrollHeight > el.clientHeight + 2 && size > 13) {
        size -= 0.75;
        el.style.fontSize = `${size}px`;
      }
      el.style.overflowY = el.scrollHeight > el.clientHeight + 2 ? "auto" : "hidden";
    };

    fitTextWithoutScroll();

    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(fitTextWithoutScroll);
    ro.observe(el);
    return () => ro.disconnect();
  }, [activeScriptText, scriptMode]);

  return (
    <div data-testid="dcm-panel-step-1">
      <div className="dcm-hw-call-script-lbl" aria-hidden="true">
        CALL
        <br />
        SCRIPT
      </div>

      {/* Unified Clickable Hero Key spanning Glowing Sapphire Square + Gold-Bevel CALL FAMILY Plate */}
      <button
        type="button"
        onClick={onCallFamily}
        disabled={isSendingQuo}
        data-testid="dcm-call-family-btn"
        className="dcm-hw-call-family-btn"
        aria-label={
          dialablePhone ? `Call family at ${parentPhone || dialablePhone}` : "Call family"
        }
      >
        <span className="dcm-hw-call-sq-icon" aria-hidden="true">
          {isSendingQuo ? (
            <Loader2 className="w-[1.9cqw] h-[1.9cqw] animate-spin" />
          ) : (
            <PhoneCall className="w-[1.95cqw] h-[1.95cqw]" />
          )}
        </span>
        <span className="dcm-hw-call-label-wrap">
          <span className="dcm-hw-call-label">CALL FAMILY</span>
          <span className="dcm-hw-call-sub">
            {parentPhone || "No phone on file"}
            {hasQuoHandoff ? " · Quo" : dialablePhone ? " · Dialer" : ""}
          </span>
        </span>
      </button>

      {/* Machined Sapphire-LED Rotary Selector Module (LIVE ANSWER ↔ VOICEMAIL) */}
      <div
        className={`dcm-rotary-switch-unit ${scriptMode === "voicemail" ? "is-voicemail" : "is-live"
          }`}
        role="radiogroup"
        aria-label="Call script type"
      >
        {/* Left Illuminated Wing: LIVE ANSWER */}
        <button
          type="button"
          role="radio"
          aria-checked={scriptMode === "live"}
          data-testid="dcm-script-radio-live"
          onClick={() => onSelectScriptMode("live")}
          className={`dcm-rotary-side-btn is-left ${scriptMode === "live" ? "is-active" : ""
            }`}
          title="Select Live Answer script"
        >
          <span className="dcm-rotary-led-orb" aria-hidden="true" />
          <span className="dcm-rotary-side-label">LIVE ANSWER</span>
        </button>

        {/* Center Machined Brass Dial + Sapphire LED Arc + Blue-Slit Pointer Knob */}
        <div className="dcm-rotary-dial-stage">
          <svg
            className="dcm-rotary-arc-svg"
            viewBox="0 0 200 200"
            fill="none"
            aria-hidden="true"
          >
            <defs>
              <filter id="dcmBlueLedGlow" x="-40%" y="-40%" width="180%" height="180%">
                <feDropShadow
                  dx="0"
                  dy="0"
                  stdDeviation="4.5"
                  floodColor="#3b82f6"
                  floodOpacity="0.95"
                />
              </filter>
            </defs>
            {/* Base curved selector track */}
            <path
              d="M 52 38 A 78 78 0 0 1 148 38"
              stroke="rgba(148, 178, 218, 0.35)"
              strokeWidth="2.6"
              strokeLinecap="round"
            />
            {/* Illuminated electric sapphire active half-arc */}
            <path
              d={
                scriptMode === "live"
                  ? "M 100 22 A 78 78 0 0 0 52 38"
                  : "M 100 22 A 78 78 0 0 1 148 38"
              }
              stroke="#60a5fa"
              strokeWidth="3.2"
              strokeLinecap="round"
              filter="url(#dcmBlueLedGlow)"
            />
            {/* Left detent tick (-46deg) */}
            <line
              x1="47"
              y1="49"
              x2="33"
              y2="35"
              stroke={scriptMode === "live" ? "#bae6fd" : "rgba(132, 160, 198, 0.42)"}
              strokeWidth={scriptMode === "live" ? "5.2" : "3.6"}
              strokeLinecap="round"
              filter={scriptMode === "live" ? "url(#dcmBlueLedGlow)" : undefined}
            />
            {/* Right detent tick (+46deg) */}
            <line
              x1="153"
              y1="49"
              x2="167"
              y2="35"
              stroke={scriptMode === "voicemail" ? "#bae6fd" : "rgba(132, 160, 198, 0.42)"}
              strokeWidth={scriptMode === "voicemail" ? "5.2" : "3.6"}
              strokeLinecap="round"
              filter={scriptMode === "voicemail" ? "url(#dcmBlueLedGlow)" : undefined}
            />
          </svg>

          <button
            type="button"
            onClick={() => onSelectScriptMode(scriptMode === "live" ? "voicemail" : "live")}
            aria-label={
              scriptMode === "live"
                ? "Live Answer script selected — turn switch to Voicemail"
                : "Voicemail script selected — turn switch to Live Answer"
            }
            title={
              scriptMode === "live"
                ? "Click to switch to Voicemail script"
                : "Click to switch to Live Answer script"
            }
            className="dcm-rotary-dial-btn"
          >
            <span className="dcm-rotary-halo-ring" aria-hidden="true" />
            <img
              src="/images/lead-center/lead-center-rotary-bezel.png"
              alt=""
              aria-hidden="true"
              draggable={false}
              className="dcm-rotary-bezel-img"
            />
            <img
              src="/images/discovery-machine/dm-rotary-knob-blue.png"
              alt=""
              aria-hidden="true"
              draggable={false}
              className="dcm-rotary-knob-img"
            />
          </button>
        </div>

        {/* Right Illuminated Wing: VOICEMAIL */}
        <button
          type="button"
          role="radio"
          aria-checked={scriptMode === "voicemail"}
          data-testid="dcm-script-radio-voicemail"
          onClick={() => onSelectScriptMode("voicemail")}
          className={`dcm-rotary-side-btn is-right ${scriptMode === "voicemail" ? "is-active" : ""
            }`}
          title="Select Voicemail script"
        >
          <span className="dcm-rotary-side-label">VOICEMAIL</span>
          <span className="dcm-rotary-led-orb" aria-hidden="true" />
        </button>
      </div>

      {/* Right-Shoulder Script Actions & Status Strip (keeps recessed script screen 100% unobstructed) */}
      <div className="dcm-hw-script-toolbar">
        <div className="dcm-hw-script-toolbar-meta">
          <span className="dcm-hw-script-title">
            <Phone className="w-[0.92cqw] h-[0.92cqw] text-[#93c5fd] shrink-0" aria-hidden="true" />
            <span>{scriptMode === "live" ? "LIVE SCRIPT" : "VOICEMAIL"}</span>
            <span className="dcm-hw-script-save-tag">
              ·{" "}
              {saveState === "saving"
                ? "Saving…"
                : saveState === "dirty"
                  ? "Unsaved"
                  : saveState === "error"
                    ? "Error"
                    : "Saved"}
            </span>
          </span>
          <button
            type="button"
            onClick={onCopyScript}
            data-testid="dcm-copy-script-btn"
            className="dcm-btn-steel !py-[0.18cqw] !px-[0.52cqw] !text-[0.72cqw]"
          >
            {copiedScript ? (
              <Check className="w-[0.8cqw] h-[0.8cqw] text-emerald-300" />
            ) : (
              <Copy className="w-[0.8cqw] h-[0.8cqw] text-[#d8ba7c]" />
            )}
            <span>{copiedScript ? "Copied" : "Copy"}</span>
          </button>
        </div>

        <div className="dcm-hw-script-toolbar-btns">
          <button
            type="button"
            disabled={isLoggingAttempt}
            onClick={onRecordAttempt}
            data-testid="dcm-record-attempt-btn"
            className={`${callState.attemptCount > 0 ? "dcm-btn-steel" : "dcm-btn-gold"
              } flex-1 !py-[0.26cqw] !px-[0.52cqw] !text-[0.74cqw] whitespace-nowrap`}
            title={
              isDialingExternal
                ? "Log external call attempt on the family timeline"
                : "Record call attempt on CRM timeline"
            }
          >
            {isLoggingAttempt ? (
              <Loader2 className="w-[0.82cqw] h-[0.82cqw] animate-spin" />
            ) : (
              <CheckCircle2 className="w-[0.82cqw] h-[0.82cqw]" />
            )}
            <span>{callState.attemptCount > 0 ? "Log Attempt" : "Log Call"}</span>
          </button>

          <button
            type="button"
            onClick={onContinueToStep2}
            data-testid="dcm-continue-step-2-btn"
            className="dcm-btn-steel flex-1 !py-[0.26cqw] !px-[0.52cqw] !text-[0.74cqw] whitespace-nowrap"
          >
            <span>Next: Story</span>
            <ArrowRight className="w-[0.82cqw] h-[0.82cqw]" />
          </button>
        </div>
      </div>

      {/* Full-Height Unobstructed Recessed Bevel-Framed Script Screen (Zero Scroll) */}
      <div className="dcm-hw-script-bay">
        <textarea
          ref={scriptTextareaRef}
          value={activeScriptText}
          onChange={(e) => onChangeScript(e.target.value)}
          onBlur={onBlurScript}
          aria-label={scriptMode === "live" ? "Live answer call script" : "Voicemail call script"}
          data-testid="dcm-script-textarea"
          className="dcm-hw-script-textarea"
        />
      </div>
    </div>
  );
}

export interface DiscoveryStep2Props {
  parentName?: string | null;
  studentDisplay: string;
  storyNotes: string;
  saveState: "saved" | "dirty" | "saving" | "error";
  isSaving: boolean;
  onChangeNotes: (val: string) => void;
  onBlurNotes: () => void;
  onSaveNow: () => void;
  onBackToStep1: () => void;
  onContinueToStep3: () => void;
}

export function DiscoveryMachineStep2Notes({
  parentName,
  studentDisplay,
  storyNotes,
  saveState,
  isSaving,
  onChangeNotes,
  onBlurNotes,
  onSaveNow,
  onBackToStep1,
  onContinueToStep3,
}: DiscoveryStep2Props) {
  return (
    <div className="flex flex-col justify-between gap-2.5 h-full" data-testid="dcm-panel-step-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-serif text-sm sm:text-base font-bold text-[#f4e6c6] leading-tight">
            Listen to Their Story
          </h2>
          <p className="text-[11px] text-[#9cb2cf]">
            Capture {parentName || "the parent"}&apos;s concerns, school history, and goals for{" "}
            {studentDisplay || "their child"} in their own words.
          </p>
        </div>

        <span className="text-[10.5px] font-mono text-[#b2c5df]" data-testid="desk-notes-save-status">
          {isSaving || saveState === "saving"
            ? "Saving notes…"
            : saveState === "dirty"
              ? "Unsaved changes…"
              : saveState === "error"
                ? "Save failed"
                : "Notes saved"}
        </span>
      </div>

      <div className="dcm-recessed-screen flex-1 flex flex-col min-h-0">
        <div className="dcm-screen-header">
          <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-[#d6e4f7]">
            <Ear className="w-3.5 h-3.5 text-[#93c5fd]" />
            <span>DISCOVERY CALL NOTES</span>
          </span>
          <button
            type="button"
            disabled={isSaving}
            onClick={onSaveNow}
            className="dcm-btn-steel !py-1 !px-2.5 !text-[10.5px]"
          >
            <Save className="w-3 h-3 text-[#d8ba7c]" />
            <span>Save Notes</span>
          </button>
        </div>
        <textarea
          value={storyNotes}
          onChange={(e) => onChangeNotes(e.target.value)}
          onBlur={onBlurNotes}
          data-testid="desk-discovery-notes-textarea"
          aria-label="Parent story and discovery call notes"
          className="dcm-notes-textarea flex-1"
          placeholder="Write what the family shares about their child, upcoming IEP/504 timelines, school concerns, and desired outcome..."
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" onClick={onBackToStep1} className="dcm-btn-steel !py-1.5 !text-[11px]">
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Call &amp; Script</span>
        </button>

        <span className="hidden md:inline text-[11px] italic text-[#d8ba7c]">
          &ldquo;Is that something you would be interested in?&rdquo;
        </span>

        <button
          type="button"
          onClick={onContinueToStep3}
          data-testid="dcm-continue-step-3-btn"
          className="dcm-btn-gold !py-1.5 !text-[11px]"
        >
          <span>Record Outcome</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

export interface DiscoveryStep3Props {
  canRecordOutcome: boolean;
  callResult: "answered" | "no_answer" | null;
  answeredDisposition: Exclude<FinishDiscoveryOutcome, "no_answer">;
  outcomeNote: string;
  nextActionLabel: string;
  nextActionDate: string;
  rescheduleTime: string;
  declineReason: string;
  isCompleting: boolean;
  onReturnToStep: (step: DiscoveryMachineStep) => void;
  onSelectCallResult: (result: "answered" | "no_answer") => void;
  onSelectDisposition: (disp: Exclude<FinishDiscoveryOutcome, "no_answer">) => void;
  onChangeOutcomeNote: (val: string) => void;
  onChangeNextActionLabel: (val: string) => void;
  onChangeNextActionDate: (val: string) => void;
  onChangeRescheduleTime: (val: string) => void;
  onChangeDeclineReason: (val: string) => void;
  onSubmitOutcome: () => void;
}

const ANSWERED_DISPOSITIONS: ReadonlyArray<{
  id: Exclude<FinishDiscoveryOutcome, "no_answer">;
  title: string;
  desc: string;
}> = [
    { id: "completed", title: "Approve for Decision", desc: "Advance to Decision Stage" },
    { id: "follow_up_later", title: "Follow Up Later", desc: "Keep open & schedule check-in" },
    { id: "reschedule_needed", title: "Needs Rescheduling", desc: "Set new discovery time" },
    { id: "declined", title: "Not Proceeding", desc: "Close inquiry with reason" },
  ];

export function DiscoveryMachineStep3Outcome({
  canRecordOutcome,
  callResult,
  answeredDisposition,
  outcomeNote,
  nextActionLabel,
  nextActionDate,
  rescheduleTime,
  declineReason,
  isCompleting,
  onReturnToStep,
  onSelectCallResult,
  onSelectDisposition,
  onChangeOutcomeNote,
  onChangeNextActionLabel,
  onChangeNextActionDate,
  onChangeRescheduleTime,
  onChangeDeclineReason,
  onSubmitOutcome,
}: DiscoveryStep3Props) {
  const showNextActionFields =
    callResult === "no_answer" ||
    (callResult === "answered" &&
      (answeredDisposition === "follow_up_later" || answeredDisposition === "reschedule_needed"));

  return (
    <div className="flex flex-col justify-between gap-2.5 h-full" data-testid="dcm-panel-step-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-serif text-sm sm:text-base font-bold text-[#f4e6c6] leading-tight">
          Record the Call Outcome
        </h2>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!canRecordOutcome}
            onClick={() => onSelectCallResult("answered")}
            data-testid="dcm-result-answered-btn"
            className={`dcm-outcome-key !py-1 !px-3 !text-[10.5px] ${callResult === "answered" ? "is-selected-answered" : ""
              }`}
          >
            <PhoneCall className="w-3.5 h-3.5" />
            <span>Answered</span>
          </button>
          <button
            type="button"
            disabled={!canRecordOutcome}
            onClick={() => onSelectCallResult("no_answer")}
            data-testid="dcm-result-no-answer-btn"
            className={`dcm-outcome-key !py-1 !px-3 !text-[10.5px] ${callResult === "no_answer" ? "is-selected-no-answer" : ""
              }`}
          >
            <X className="w-3.5 h-3.5" />
            <span>No Answer</span>
          </button>
        </div>
      </div>

      {!canRecordOutcome ? (
        <div className="rounded border border-[#c5a059]/45 bg-[#040c1f] p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-[#d6e2f2]">
            <Lock className="w-4 h-4 text-[#d8ba7c] shrink-0" />
            <span>Outcome options are enabled after a call attempt is recorded.</span>
          </div>
          <button type="button" onClick={() => onReturnToStep(1)} className="dcm-btn-gold">
            Return to Step 1
          </button>
        </div>
      ) : (
        <div className="space-y-2 flex-1 overflow-y-auto pr-0.5">
          {callResult === "answered" && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {ANSWERED_DISPOSITIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSelectDisposition(opt.id)}
                  className={`text-left rounded border p-2 transition cursor-pointer ${answeredDisposition === opt.id
                    ? "border-[#e5cb90] bg-[#172949] text-[#fff6de]"
                    : "border-[#23385b] bg-[#040c1f] text-[#b4c6df] hover:border-[#c5a059]/50"
                    }`}
                >
                  <div className="text-[11px] font-bold leading-tight">{opt.title}</div>
                  <div className="text-[9.5px] text-[#8ea5c4] mt-0.5 leading-tight">{opt.desc}</div>
                </button>
              ))}
            </div>
          )}

          {showNextActionFields && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 rounded border border-[#23385b] bg-[#040c1f]/90 p-2">
              <div>
                <label
                  htmlFor="dcm-next-action-label"
                  className="block text-[9.5px] font-bold uppercase tracking-wider text-[#9db1cc] mb-0.5"
                >
                  Next Action
                </label>
                <input
                  id="dcm-next-action-label"
                  type="text"
                  value={nextActionLabel}
                  onChange={(e) => onChangeNextActionLabel(e.target.value)}
                  className="w-full rounded border border-[#243b61] bg-[#02091b] px-2 py-1 text-[11px] text-[#f1f6fe]"
                />
              </div>
              <div>
                <label
                  htmlFor="dcm-next-action-date"
                  className="block text-[9.5px] font-bold uppercase tracking-wider text-[#9db1cc] mb-0.5"
                >
                  {answeredDisposition === "reschedule_needed" && callResult === "answered"
                    ? "Reschedule Date & Time"
                    : "Follow-Up Date"}
                </label>
                <div className="flex gap-1.5">
                  <input
                    id="dcm-next-action-date"
                    type="date"
                    value={nextActionDate}
                    onChange={(e) => onChangeNextActionDate(e.target.value)}
                    className="flex-1 rounded border border-[#243b61] bg-[#02091b] px-2 py-1 text-[11px] text-[#f1f6fe]"
                  />
                  {answeredDisposition === "reschedule_needed" && callResult === "answered" && (
                    <input
                      type="time"
                      aria-label="Reschedule time"
                      value={rescheduleTime}
                      onChange={(e) => onChangeRescheduleTime(e.target.value)}
                      className="w-20 rounded border border-[#243b61] bg-[#02091b] px-1.5 py-1 text-[11px] text-[#f1f6fe]"
                    />
                  )}
                </div>
              </div>
            </div>
          )}

          {callResult === "answered" && answeredDisposition === "declined" && (
            <input
              id="dcm-decline-reason"
              type="text"
              aria-label="Reason not proceeding"
              value={declineReason}
              onChange={(e) => onChangeDeclineReason(e.target.value)}
              placeholder="Reason not proceeding (optional)..."
              className="w-full rounded border border-[#243b61] bg-[#02091b] px-2.5 py-1.5 text-[11px] text-[#f1f6fe]"
            />
          )}

          <textarea
            id="dcm-outcome-note"
            rows={2}
            aria-label="Outcome summary note"
            value={outcomeNote}
            onChange={(e) => onChangeOutcomeNote(e.target.value)}
            placeholder={
              callResult === "no_answer"
                ? "Outcome note (e.g., Left voicemail using script; queued for Follow-Up Desk)..."
                : "Outcome summary note or next commitment..."
            }
            className="w-full rounded border border-[#243b61] bg-[#02091b] px-2.5 py-1.5 text-[11.5px] text-[#f1f6fe]"
          />
        </div>
      )}

      {canRecordOutcome && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onReturnToStep(2)}
            className="dcm-btn-steel !py-1.5 !text-[11px]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Notes</span>
          </button>

          <button
            type="button"
            disabled={!callResult || isCompleting}
            onClick={onSubmitOutcome}
            data-testid="dcm-save-outcome-btn"
            className="dcm-btn-gold !py-1.5 !text-[11px]"
          >
            {isCompleting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5" />
            )}
            <span>
              {callResult === "no_answer"
                ? "Save Outcome · No Answer"
                : answeredDisposition === "completed"
                  ? "Save & Move to Decision"
                  : "Save Call Outcome"}
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
