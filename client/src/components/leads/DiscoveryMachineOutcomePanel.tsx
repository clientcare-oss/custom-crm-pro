import React from "react";
import { ArrowLeft, ChevronDown, ChevronLeft, Loader2, Lock } from "lucide-react";
import type { FinishDiscoveryOutcome } from "./DiscoveryDeskStepPanels";
import {
  DECLINE_CLOSING_REASONS,
  FOLLOW_UP_METHOD_OPTIONS,
  FOLLOW_UP_TIME_OPTIONS,
  type ApprovalOfferOption,
  type DiscoveryMachineStep,
  type FollowUpMethodOption,
} from "./discoveryCallMachineHelpers";
import { DiscoveryMachineRescheduleBay } from "./DiscoveryMachineRescheduleBay";

export interface DiscoveryMachineOutcomePanelProps {
  canRecordOutcome: boolean;
  answeredDisposition: Exclude<FinishDiscoveryOutcome, "no_answer">;
  taskCode: string;
  timeZoneShort: string;
  outcomeNote: string;
  nextActionLabel: string;
  nextActionDate: string;
  followUpTime: string;
  followUpMethod: FollowUpMethodOption;
  rescheduleTime: string;
  declineReason: string;
  offerOptions: ApprovalOfferOption[];
  selectedOfferKey: string;
  notifyFamily: boolean;
  isCompleting: boolean;
  onReturnToStep: (step: DiscoveryMachineStep) => void;
  onSelectDisposition: (disp: Exclude<FinishDiscoveryOutcome, "no_answer">) => void;
  onSwitchToNoAnswer: () => void;
  onChangeOutcomeNote: (val: string) => void;
  onChangeNextActionLabel: (val: string) => void;
  onChangeNextActionDate: (val: string) => void;
  onChangeFollowUpTime: (val: string) => void;
  onChangeFollowUpMethod: (val: FollowUpMethodOption) => void;
  onChangeRescheduleTime: (val: string) => void;
  onChangeDeclineReason: (val: string) => void;
  onChangeOfferKey: (key: string) => void;
  onToggleNotifyFamily: (val: boolean) => void;
  onPreviewFamilyView: () => void;
  onSubmitOutcome: () => void;
}

const DISPOSITION_TABS: ReadonlyArray<{
  id: Exclude<FinishDiscoveryOutcome, "no_answer">;
  title: string;
  subtitle: string;
  nextStageLabel: string;
  ctaLabel: string;
}> = [
    {
      id: "completed",
      title: "Approve for Decision",
      subtitle: "Advance to Decision Stage",
      nextStageLabel: "Next stage · Decision",
      ctaLabel: "Approve & Open Sign-Up",
    },
    {
      id: "follow_up_later",
      title: "Follow Up Later",
      subtitle: "Keep open & schedule check-in",
      nextStageLabel: "Next stage · Follow-Up",
      ctaLabel: "Save & Schedule Check-in",
    },
    {
      id: "reschedule_needed",
      title: "Needs Rescheduling",
      subtitle: "Set new discovery time",
      nextStageLabel: "Next stage · Reschedule",
      ctaLabel: "Save & Reschedule Call",
    },
    {
      id: "declined",
      title: "Not Proceeding",
      subtitle: "Close & archive inquiry",
      nextStageLabel: "Next stage · Archived",
      ctaLabel: "Save & Archive",
    },
  ];

export function DiscoveryMachineOutcomePanel({
  canRecordOutcome,
  answeredDisposition,
  taskCode,
  timeZoneShort,
  outcomeNote,
  nextActionLabel,
  nextActionDate,
  followUpTime,
  followUpMethod,
  rescheduleTime,
  declineReason,
  offerOptions,
  selectedOfferKey,
  notifyFamily,
  isCompleting,
  onReturnToStep,
  onSelectDisposition,
  onSwitchToNoAnswer,
  onChangeOutcomeNote,
  onChangeNextActionLabel,
  onChangeNextActionDate,
  onChangeFollowUpTime,
  onChangeFollowUpMethod,
  onChangeRescheduleTime,
  onChangeDeclineReason,
  onChangeOfferKey,
  onToggleNotifyFamily,
  onPreviewFamilyView,
  onSubmitOutcome,
}: DiscoveryMachineOutcomePanelProps) {
  const activeTab =
    DISPOSITION_TABS.find((t) => t.id === answeredDisposition) || DISPOSITION_TABS[0];

  const isApproveView = answeredDisposition === "completed";
  const isFollowUpView = answeredDisposition === "follow_up_later";
  const isRescheduleView = answeredDisposition === "reschedule_needed";
  const isDeclinedView = answeredDisposition === "declined";
  const showTopOutcomeHeader = isFollowUpView || isRescheduleView || isDeclinedView;

  return (
    <div
      className={`dcm-out-console ${showTopOutcomeHeader ? "is-followup-mode" : ""} ${isRescheduleView ? "is-reschedule-mode" : ""
        }`}
      data-testid="dcm-panel-step-3"
    >
      {/* Top Machined Header Bar shown on Follow Up Later & Not Proceeding views */}
      {showTopOutcomeHeader && (
        <div className="dcm-out-topbar">
          <div className="dcm-out-topbar-left">
            <h2 className="dcm-out-topbar-title">Record the Call Outcome</h2>
            <span className="dcm-out-topbar-sep" aria-hidden="true" />
            <span className="dcm-out-topbar-task">TASK {taskCode}</span>
          </div>

          <div className="dcm-out-ans-group" role="group" aria-label="Call answered state">
            <button
              type="button"
              aria-pressed={true}
              data-testid="dcm-result-answered-btn"
              className="dcm-out-ans-pill is-answered-active"
            >
              <span className="dcm-out-ans-orb is-green" aria-hidden="true" />
              <span>Answered</span>
            </button>
            <button
              type="button"
              aria-pressed={false}
              data-testid="dcm-result-no-answer-btn"
              onClick={onSwitchToNoAnswer}
              className="dcm-out-ans-pill"
            >
              <span className="dcm-out-ans-orb" aria-hidden="true" />
              <span>No Answer</span>
            </button>
          </div>
        </div>
      )}

      {/* Row 1: 4 Machined Hardware Disposition Tabs */}
      <div className="dcm-out-tabs-tray" role="tablist" aria-label="Call outcome disposition">
        {DISPOSITION_TABS.map((tab) => {
          const isSelected = answeredDisposition === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              disabled={!canRecordOutcome}
              data-testid={`dcm-disposition-${tab.id}`}
              onClick={() => onSelectDisposition(tab.id)}
              className={`dcm-out-tab ${isSelected ? "is-selected" : ""}`}
            >
              <span className="dcm-out-tab-orb" aria-hidden="true" />
              <span className="dcm-out-tab-copy">
                <span className="dcm-out-tab-title">{tab.title}</span>
                <span className="dcm-out-tab-sub">{tab.subtitle}</span>
              </span>
            </button>
          );
        })}
      </div>

      {!canRecordOutcome ? (
        <div className="dcm-out-locked-box">
          <div className="flex items-center gap-2 text-xs text-[#d6e2f2]">
            <Lock className="w-4 h-4 text-[#d8ba7c] shrink-0" />
            <span>Outcome options are enabled after a call attempt is recorded.</span>
          </div>
          <button type="button" onClick={() => onReturnToStep(1)} className="dcm-btn-gold">
            Return to Step 1
          </button>
        </div>
      ) : (
        <>
          {/* Follow Up Later: Single Sleek 4-Field Recessed Scheduling & Note Strip */}
          {isFollowUpView && (
            <div className="dcm-out-followup-bar" data-testid="dcm-followup-later-bar">
              <div className="dcm-out-fup-col is-date">
                <label htmlFor="dcm-next-action-date" className="dcm-out-fup-lbl">
                  Check-in date
                </label>
                <input
                  id="dcm-next-action-date"
                  type="date"
                  value={nextActionDate}
                  onChange={(e) => onChangeNextActionDate(e.target.value)}
                  className="dcm-out-fup-input is-date-input"
                />
              </div>

              <div className="dcm-out-fup-col is-time">
                <label htmlFor="dcm-followup-time" className="dcm-out-fup-lbl">
                  Time ({timeZoneShort})
                </label>
                <div className="dcm-out-select-wrap is-compact">
                  <select
                    id="dcm-followup-time"
                    data-testid="dcm-followup-time-select"
                    value={followUpTime}
                    onChange={(e) => onChangeFollowUpTime(e.target.value)}
                    className="dcm-out-fup-select"
                  >
                    {FOLLOW_UP_TIME_OPTIONS.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="dcm-out-select-caret" aria-hidden="true" />
                </div>
              </div>

              <div className="dcm-out-fup-col is-method">
                <label htmlFor="dcm-followup-method" className="dcm-out-fup-lbl">
                  Method
                </label>
                <div className="dcm-out-select-wrap is-compact">
                  <select
                    id="dcm-followup-method"
                    data-testid="dcm-followup-method-select"
                    value={followUpMethod}
                    onChange={(e) => onChangeFollowUpMethod(e.target.value as FollowUpMethodOption)}
                    className="dcm-out-fup-select"
                  >
                    {FOLLOW_UP_METHOD_OPTIONS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="dcm-out-select-caret" aria-hidden="true" />
                </div>
              </div>

              <span className="dcm-out-fup-vsep" aria-hidden="true" />

              <div className="dcm-out-fup-col is-note">
                <label htmlFor="dcm-outcome-note" className="dcm-out-fup-lbl">
                  Follow-up note
                </label>
                <input
                  id="dcm-outcome-note"
                  type="text"
                  value={outcomeNote}
                  onChange={(e) => onChangeOutcomeNote(e.target.value)}
                  placeholder="Call after the family meets with the school."
                  aria-label="Follow-up note"
                  className="dcm-out-fup-input"
                />
              </div>
            </div>
          )}

          {/* Approve for Decision: Dedicated "| Outcome note" Slot */}
          {isApproveView && (
            <div className="dcm-out-note-slot">
              <label htmlFor="dcm-outcome-note" className="dcm-out-note-label">
                <span className="dcm-out-note-bar" aria-hidden="true" />
                <span>Outcome note</span>
              </label>
              <input
                id="dcm-outcome-note"
                type="text"
                value={outcomeNote}
                onChange={(e) => onChangeOutcomeNote(e.target.value)}
                placeholder={
                  isApproveView
                    ? "Parent requested the service agreement to review before deciding."
                    : "Outcome summary note or next commitment..."
                }
                aria-label="Outcome note"
                className="dcm-out-note-input"
              />
            </div>
          )}

          {/* Approve for Decision: Engraved "— Family Portal Sign-Up —" Panel */}
          {isApproveView && (
            <div className="dcm-out-fieldset" data-testid="dcm-family-portal-signup-card">
              <div className="dcm-out-fieldset-legend">
                <span className="dcm-out-legend-dash" aria-hidden="true" />
                <span className="dcm-out-legend-text">Family Portal Sign-Up</span>
                <span className="dcm-out-legend-rule" aria-hidden="true" />
              </div>

              <div className="dcm-out-signup-row">
                <div className="dcm-out-offer-group">
                  <label htmlFor="dcm-offer-select" className="dcm-out-inline-lbl">
                    Offer
                  </label>
                  <div className="dcm-out-select-wrap">
                    <select
                      id="dcm-offer-select"
                      data-testid="dcm-offer-select"
                      value={selectedOfferKey}
                      onChange={(e) => onChangeOfferKey(e.target.value)}
                      className="dcm-out-select"
                    >
                      {offerOptions.map((opt) => (
                        <option key={opt.key} value={opt.key}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="dcm-out-select-caret" aria-hidden="true" />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onPreviewFamilyView}
                  data-testid="dcm-preview-family-view-btn"
                  className="dcm-out-preview-btn"
                >
                  Preview Family View
                </button>

                <span className="dcm-out-vsep" aria-hidden="true" />

                <div className="dcm-out-notify-group">
                  <span className="dcm-out-inline-lbl">Notify Family</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={notifyFamily}
                    aria-label="Notify Family"
                    data-testid="dcm-notify-family-toggle"
                    onClick={() => onToggleNotifyFamily(!notifyFamily)}
                    className={`dcm-out-toggle ${notifyFamily ? "is-on" : "is-off"}`}
                  >
                    <span className="dcm-out-toggle-thumb">
                      {notifyFamily ? "ON" : "OFF"}
                    </span>
                  </button>
                </div>
              </div>

              <p className="dcm-out-signup-caption">
                Opens agreement review, signing, and payment in the family portal.
              </p>
            </div>
          )}

          {/* Needs Rescheduling: 3-Column Machined Discovery Call Session Calendar + Available Times + Note */}
          {isRescheduleView && (
            <DiscoveryMachineRescheduleBay
              selectedDate={nextActionDate}
              selectedTime={rescheduleTime}
              timeZoneShort={timeZoneShort}
              rescheduleNote={outcomeNote}
              onChangeDate={onChangeNextActionDate}
              onChangeTime={onChangeRescheduleTime}
              onChangeNote={onChangeOutcomeNote}
            />
          )}

          {/* Not Proceeding: Split Two-Card Recessed "Reason for closing" + "Closing note" Bay */}
          {isDeclinedView && (
            <div className="dcm-out-decline-grid" data-testid="dcm-not-proceeding-grid">
              <div className="dcm-out-decline-card is-reason">
                <label htmlFor="dcm-decline-reason" className="dcm-out-fup-lbl">
                  Reason for closing
                </label>
                <div className="dcm-out-select-wrap is-compact">
                  <select
                    id="dcm-decline-reason"
                    data-testid="dcm-decline-reason-select"
                    value={
                      DECLINE_CLOSING_REASONS.includes(declineReason)
                        ? declineReason
                        : DECLINE_CLOSING_REASONS[0]
                    }
                    onChange={(e) => onChangeDeclineReason(e.target.value)}
                    className="dcm-out-fup-select"
                  >
                    {DECLINE_CLOSING_REASONS.map((reason) => (
                      <option key={reason} value={reason}>
                        {reason}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="dcm-out-select-caret" aria-hidden="true" />
                </div>
              </div>

              <div className="dcm-out-decline-card is-note">
                <label htmlFor="dcm-outcome-note" className="dcm-out-fup-lbl">
                  Closing note
                </label>
                <input
                  id="dcm-outcome-note"
                  type="text"
                  aria-label="Closing note"
                  value={outcomeNote}
                  onChange={(e) => onChangeOutcomeNote(e.target.value)}
                  placeholder="Parent will contact us if their needs change."
                  className="dcm-out-fup-input"
                />
              </div>
            </div>
          )}

          {/* Row 4: Machined Bottom Footer Rail */}
          <div className="dcm-out-footer">
            <button
              type="button"
              onClick={() => onReturnToStep(2)}
              data-testid="dcm-back-to-notes-btn"
              className="dcm-out-back-btn"
            >
              {showTopOutcomeHeader ? (
                <ArrowLeft className="w-[1.0cqw] h-[1.0cqw] text-[#9eb8dc]" aria-hidden="true" />
              ) : (
                <ChevronLeft className="w-[1.05cqw] h-[1.05cqw] text-[#9eb8dc]" aria-hidden="true" />
              )}
              <span>Back to Notes</span>
            </button>

            <div className="dcm-out-footer-right">
              {isDeclinedView && (
                <span className="dcm-out-footer-hint">Closes &amp; archives this inquiry.</span>
              )}

              <div className="dcm-out-cta-col">
                {!showTopOutcomeHeader && (
                  <div className="dcm-out-next-stage">
                    <span className="dcm-out-next-rule" aria-hidden="true" />
                    <span className="dcm-out-next-text">{activeTab.nextStageLabel}</span>
                    <span className="dcm-out-next-rule" aria-hidden="true" />
                  </div>
                )}

                <button
                  type="button"
                  disabled={isCompleting}
                  onClick={onSubmitOutcome}
                  data-testid="dcm-save-outcome-btn"
                  className="dcm-out-approve-btn"
                >
                  <span className="dcm-out-approve-label">
                    {isCompleting && (
                      <Loader2 className="w-[1.05cqw] h-[1.05cqw] animate-spin shrink-0" />
                    )}
                    <span>{activeTab.ctaLabel}</span>
                  </span>
                  <span className="dcm-out-approve-grip" aria-hidden="true">
                    <span />
                    <span />
                    <span />
                    <span />
                  </span>
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
