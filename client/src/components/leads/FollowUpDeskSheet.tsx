import React, { useMemo, useState } from "react";
import {
  ArrowLeft,
  Calendar,
  Check,
  ExternalLink,
  Loader2,
  PhoneCall,
  SlidersHorizontal,
  X,
} from "lucide-react";
import {
  buildFollowUpDeskState,
  type FollowUpStepItem,
} from "./leadPassHelpers";
import { extractFamilyResponsesData } from "./DiscoveryDeskPassSheet";
import { FollowUpAutomationsModal } from "./FollowUpAutomationsModal";
import type { DeskBookingInput } from "./DiscoveryDeskStepPanels";
import "@/styles/discoveryDeskPassSheet.css";
import "@/styles/followUpDeskSheet.css";

interface FollowUpDeskSheetProps {
  workspace: any;
  defaultDate: string;
  defaultTime: string;
  timeZone: string;
  assignedAdvocate: string;
  isBooking: boolean;
  isSendingLink: boolean;
  isStartingCall: boolean;
  onBackToRack: () => void;
  onReturnToDiscovery?: () => void;
  onSwitchToFullPass: () => void;
  onBookOrReschedule: (input: DeskBookingInput) => void;
  onSendSchedulingLink: () => void;
  onStartDiscoveryCall: () => void;
  onRefresh?: () => void;
  onOpenDecisionWorkspace?: () => void;
}

export function FollowUpDeskSheet({
  workspace,
  defaultDate,
  defaultTime,
  timeZone,
  assignedAdvocate,
  isBooking,
  isSendingLink,
  isStartingCall,
  onBackToRack,
  onReturnToDiscovery,
  onSwitchToFullPass,
  onBookOrReschedule,
  onSendSchedulingLink,
  onStartDiscoveryCall,
  onRefresh,
  onOpenDecisionWorkspace,
}: FollowUpDeskSheetProps) {
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [automationsModalOpen, setAutomationsModalOpen] = useState(false);
  const [dateStr, setDateStr] = useState(defaultDate);
  const [timeStr, setTimeStr] = useState(defaultTime);
  const [tz, setTz] = useState(timeZone || "Eastern");
  const [advocate, setAdvocate] = useState(assignedAdvocate || "Byron Honea");
  const [localCompletedIds, setLocalCompletedIds] = useState<string[]>([]);

  const followUp = useMemo(
    () => buildFollowUpDeskState(workspace, localCompletedIds),
    [workspace, localCompletedIds]
  );

  const passData = useMemo(
    () => extractFamilyResponsesData(workspace, "flashing_red", "ON HOLD"),
    [workspace]
  );

  const isLongSurname = passData.familyTopLine.length > 9;

  const handleScheduleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = new Date(`${dateStr}T${timeStr}:00`);
    if (Number.isNaN(parsed.getTime())) return;
    onBookOrReschedule({
      startTime: parsed,
      timeZone: tz,
      assignedAdvocateName: advocate.trim() || "Byron Honea",
    });
    setScheduleOpen(false);
  };

  const handleNextStepClick = () => {
    if (followUp.scenario === "no_purchase_14_days" && onOpenDecisionWorkspace) {
      onOpenDecisionWorkspace();
      return;
    }
    setScheduleOpen(true);
  };

  const handleStepClick = (step: FollowUpStepItem) => {
    if (step.id === "send_reschedule_link" && step.status !== "complete") {
      onSendSchedulingLink();
      setLocalCompletedIds((prev) => (prev.includes(step.id) ? prev : [...prev, step.id]));
      return;
    }
    if (step.id === "record_unanswered" || step.id === "confirm_14d") {
      return;
    }
    setLocalCompletedIds((prev) =>
      prev.includes(step.id) ? prev.filter((id) => id !== step.id) : [...prev, step.id]
    );
  };

  return (
    <div className="ddp-stage-outer" data-testid="follow-up-desk-sheet">
      {/* ═══════════════════════════════════════════════════════════════════
          DESKTOP: IDENTICAL 16:9 TRAY OUTLINE AS FULL PASS (0PX LAYOUT SHIFT)
          ═══════════════════════════════════════════════════════════════════ */}
      <section className="ddp-stage" aria-label="Follow-Up Desk — On-Hold Automation Console">
        <div className="ddp-bg-frame">
          <img
            src="/images/lead-center/discovery-desk-empty-tray-bg-v2.jpg"
            alt=""
            aria-hidden="true"
            draggable={false}
            className="ddp-bg-img"
          />
        </div>

        {/* Top-left engraved "< Lead Rack" or "< Back to Call" button (identical coordinate to Full Pass) */}
        <button
          type="button"
          onClick={onReturnToDiscovery || onBackToRack}
          data-testid="desk-back-to-rack-btn"
          aria-label={onReturnToDiscovery ? "Back to Discovery Call" : "Back to Lead Rack"}
          title={
            onReturnToDiscovery
              ? "Return to Discovery Call (No Answer)"
              : "Return to Lead Center Rack"
          }
          className="ddp-back-hotspot"
        >
          <svg className="ddp-back-chevron" viewBox="0 0 14 20" fill="none" aria-hidden="true">
            <path
              d="M10.5 3.2L3.5 10L10.5 16.8"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span className="ddp-back-label">
            {onReturnToDiscovery ? "Back to Call" : "Lead Rack"}
          </span>
        </button>

        {/* Center razor-sharp engraved-into-leather "FOLLOW-UP DESK" marquee (identical 50% center anchor) */}
        <div className="ddp-header-engraved-marquee" aria-hidden="true">
          <svg
            className="ddp-header-engraved-svg"
            viewBox="0 0 1200 112"
            preserveAspectRatio="xMidYMid meet"
          >
            <defs>
              <linearGradient id="fupBrassFace" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#fffbe8" />
                <stop offset="22%" stopColor="#f6e0a6" />
                <stop offset="50%" stopColor="#d4a253" />
                <stop offset="72%" stopColor="#edd18e" />
                <stop offset="88%" stopColor="#a97831" />
                <stop offset="100%" stopColor="#dfc07a" />
              </linearGradient>
              <linearGradient id="fupBrassSpec" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#fffef4" stopOpacity="0.82" />
                <stop offset="45%" stopColor="#f4d898" stopOpacity="0.18" />
                <stop offset="100%" stopColor="#5e3d12" stopOpacity="0.55" />
              </linearGradient>
              <linearGradient id="fupRuleBrass" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#8c6730" stopOpacity="0.45" />
                <stop offset="18%" stopColor="#d8b068" stopOpacity="0.92" />
                <stop offset="50%" stopColor="#fff4d2" stopOpacity="1" />
                <stop offset="82%" stopColor="#d8b068" stopOpacity="0.92" />
                <stop offset="100%" stopColor="#8c6730" stopOpacity="0.45" />
              </linearGradient>
              <linearGradient id="fupShoulderBrass" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#9c7538" stopOpacity="0.15" />
                <stop offset="35%" stopColor="#d8b26a" stopOpacity="0.92" />
                <stop offset="88%" stopColor="#fff3cf" stopOpacity="1" />
                <stop offset="100%" stopColor="#b88d46" stopOpacity="0.95" />
              </linearGradient>
              <linearGradient id="fupShoulderBrassR" x1="100%" y1="0%" x2="0%" y2="0%">
                <stop offset="0%" stopColor="#9c7538" stopOpacity="0.15" />
                <stop offset="35%" stopColor="#d8b26a" stopOpacity="0.92" />
                <stop offset="88%" stopColor="#fff3cf" stopOpacity="1" />
                <stop offset="100%" stopColor="#b88d46" stopOpacity="0.95" />
              </linearGradient>
              <filter id="fupDebossBlur" x="-10%" y="-25%" width="120%" height="160%">
                <feGaussianBlur stdDeviation="1.45" />
              </filter>
            </defs>

            {/* Symmetrical brushed-brass flanking rules sized cleanly clear of top-right toggle pills */}
            <rect x="172" y="55.4" width="110" height="3.2" rx="1.6" fill="#01050d" opacity="0.94" filter="url(#fupDebossBlur)" />
            <rect x="172" y="57.2" width="110" height="1.15" rx="0.55" fill="#7aa6e2" opacity="0.38" />
            <rect x="172" y="53.2" width="110" height="2.6" rx="1.3" fill="url(#fupRuleBrass)" />

            <rect x="918" y="55.4" width="110" height="3.2" rx="1.6" fill="#01050d" opacity="0.94" filter="url(#fupDebossBlur)" />
            <rect x="918" y="57.2" width="110" height="1.15" rx="0.55" fill="#7aa6e2" opacity="0.38" />
            <rect x="918" y="53.2" width="110" height="2.6" rx="1.3" fill="url(#fupRuleBrass)" />

            <text
              x="600"
              y="70.8"
              textAnchor="middle"
              className="ddp-engraved-svg-text"
              fill="#01040b"
              stroke="#01040b"
              strokeWidth="4.8"
              strokeLinejoin="round"
              opacity="0.96"
              filter="url(#fupDebossBlur)"
            >
              FOLLOW-UP DESK
            </text>
            <text
              x="600"
              y="72.2"
              textAnchor="middle"
              className="ddp-engraved-svg-text"
              fill="none"
              stroke="#84b0ec"
              strokeWidth="1.2"
              strokeLinejoin="round"
              opacity="0.42"
            >
              FOLLOW-UP DESK
            </text>
            <text
              x="600"
              y="67.5"
              textAnchor="middle"
              className="ddp-engraved-svg-text"
              fill="#02060f"
              stroke="#02060f"
              strokeWidth="2.6"
              strokeLinejoin="round"
              opacity="0.98"
            >
              FOLLOW-UP DESK
            </text>
            <text
              x="600"
              y="67.1"
              textAnchor="middle"
              className="ddp-engraved-svg-text"
              fill="url(#fupBrassFace)"
              stroke="url(#fupBrassSpec)"
              strokeWidth="0.7"
              strokeLinejoin="round"
            >
              FOLLOW-UP DESK
            </text>

            <rect x="336" y="100.6" width="246" height="4.4" rx="1.2" fill="#01050d" opacity="0.90" />
            <rect x="336" y="99.8" width="246" height="3.0" rx="1.0" fill="url(#fupShoulderBrass)" />
            <rect x="618" y="100.6" width="246" height="4.4" rx="1.2" fill="#01050d" opacity="0.90" />
            <rect x="618" y="99.8" width="246" height="3.0" rx="1.0" fill="url(#fupShoulderBrassR)" />
            <polygon points="600,88.8 612.2,101.2 600,113.6 587.8,101.2" fill="#02060f" opacity="0.95" />
            <polygon points="600,91.2 609.6,101.2 600,111.2 590.4,101.2" fill="url(#fupBrassFace)" />
            <polygon points="600,91.2 609.6,101.2 600,101.2" fill="#fffdf2" opacity="0.88" />
            <polygon points="600,91.2 590.4,101.2 600,101.2" fill="#f7e2a8" opacity="0.85" />
            <polygon points="600,111.2 590.4,101.2 600,101.2" fill="#b48336" opacity="0.72" />
            <polygon points="600,111.2 609.6,101.2 600,101.2" fill="#e6c478" opacity="0.82" />
          </svg>
        </div>

        {/* Top-right machined hardware view toggle: Full Pass | Follow-Up Desk (exact same anchor on both views) */}
        <div className="fup-header-toggle-group" role="tablist" aria-label="Lead view switch">
          <button
            type="button"
            role="tab"
            aria-selected={false}
            data-testid="follow-up-switch-full-pass-btn"
            onClick={onSwitchToFullPass}
            className="fup-hdr-pill"
          >
            <span>Full Pass</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={true}
            data-testid="follow-up-switch-desk-btn"
            className="fup-hdr-pill is-active"
          >
            <span className="fup-hdr-pill-led" aria-hidden="true" />
            <span>Follow-Up Desk</span>
          </button>
        </div>

        {/* Full-Tray Continuous Connected Boarding Pass + Bolted Automation Plate (EXACT same .ddp-connected-sheet-wrap bounds) */}
        <div className="ddp-connected-sheet-wrap">
          <img
            src="/images/lead-center/follow-up-connected-sheet.png"
            alt=""
            aria-hidden="true"
            draggable={false}
            className="ddp-connected-sheet-img"
          />

          {/* Left Upright Banknote Boarding Pass ("ON HOLD") — locked to exact same 21.78% column as Full Pass */}
          <div className="ddp-boarding-pass-wrap" data-testid="follow-up-boarding-pass">
            <div className="ddp-boarding-pass">
              <div className="ddp-bp-crest">
                <div className="ddp-bp-eyebrow">WAYPOINT ADVOCATES</div>
                <div className="ddp-bp-family-stack">
                  <div
                    className={`ddp-bp-family-primary ${isLongSurname ? "is-long" : ""}`}
                    title={passData.familyTopLine}
                  >
                    {passData.familyTopLine}
                  </div>
                  {passData.hasFamilySuffix && (
                    <div className="ddp-bp-family-secondary">FAMILY</div>
                  )}
                </div>
                <div className="ddp-bp-stage-row">
                  <span className="ddp-bp-stage-dash" aria-hidden="true" />
                  <span className="ddp-bp-stage-text" data-testid="desk-plaque-stage-label">
                    ON HOLD
                  </span>
                  <span className="ddp-bp-stage-dash" aria-hidden="true" />
                </div>
              </div>

              <div className="ddp-bp-body">
                <div className="ddp-bp-heading-wrap">
                  <div className="ddp-bp-heading">BOARDING PASS</div>
                  <div className="ddp-bp-diamond-rule" aria-hidden="true">
                    <span className="ddp-bp-rule-line" />
                    <span className="ddp-bp-rule-diamond" />
                    <span className="ddp-bp-rule-line" />
                  </div>
                </div>

                <div className="ddp-bp-meta-block">
                  <span className="ddp-bp-meta-label">SUPPORT REQUESTED</span>
                  <span className="ddp-bp-meta-value" title={passData.supportRequested}>
                    {passData.supportRequested}
                  </span>
                </div>

                <div className="ddp-bp-meta-block">
                  <span className="ddp-bp-meta-label">SCHOOL STATE</span>
                  <span className="ddp-bp-meta-value" title={passData.schoolState}>
                    {passData.schoolState}
                  </span>
                </div>

                <div className="ddp-bp-meta-block">
                  <span className="ddp-bp-meta-label">NEXT STEP</span>
                  <button
                    type="button"
                    onClick={handleNextStepClick}
                    className="ddp-bp-meta-value ddp-bp-next-step-btn"
                    title={followUp.nextStepLabel}
                  >
                    {followUp.nextStepLabel}
                  </button>
                </div>
              </div>

              <div className="ddp-bp-stub">
                <div className="ddp-bp-pass-eyebrow">PASS NO.</div>
                <div className="ddp-bp-pass-code">{passData.passCode}</div>
                <div className="ddp-bp-stub-bottom-rule" aria-hidden="true" />
              </div>
            </div>
          </div>

          {/* Right Bolted Dark-Navy Steel Automation Console */}
          <div className="fup-plate-content" data-testid="follow-up-automation-plate">
            {/* Top Header Strip: ON-HOLD REASON | NEXT AUTOMATION */}
            <header className="fup-plate-header">
              <div className="fup-reason-col">
                <div className="fup-reason-eyebrow">ON-HOLD REASON</div>
                <h2 className="fup-reason-title" data-testid="follow-up-on-hold-reason">
                  {followUp.onHoldReason}
                </h2>
              </div>

              <div className="fup-right-status-col" data-testid="follow-up-next-automation-action">
                <span className="fup-date-col-heading">NEXT AUTOMATION</span>
              </div>
            </header>

            {/* 4 Horizontal Automation Step Rows — dates aligned strictly under NEXT AUTOMATION */}
            <div className="fup-steps-list" role="list" aria-label="Follow-up automation steps">
              {followUp.steps.map((step) => (
                <button
                  key={step.id}
                  type="button"
                  role="listitem"
                  onClick={() => handleStepClick(step)}
                  data-testid={`follow-up-step-${step.id}`}
                  data-step-status={step.status}
                  className={`fup-step-row is-${step.status}`}
                  title={
                    step.status === "complete"
                      ? `${step.label} — Complete (${step.actionDate})`
                      : `Click to execute or mark "${step.label}" complete (${step.actionDate})`
                  }
                >
                  <div className="fup-step-main-col">
                    <span className="fup-step-icon-wrap" aria-hidden="true">
                      <img
                        src={
                          step.status === "complete"
                            ? "/images/lead-center/follow-up-step-complete.png"
                            : "/images/lead-center/follow-up-step-pending.png"
                        }
                        alt=""
                        draggable={false}
                        className="fup-step-icon-img"
                      />
                    </span>

                    <span className="fup-step-label">{step.label}</span>
                  </div>

                  <div className="fup-step-right-col">
                    <span className={`fup-step-date-text is-${step.status}`}>
                      {step.actionDate}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Bottom-left brushed-brass electronic desk key: Manage Automations (matches Schedule / Start Call keys) */}
        <div className="fup-bottom-left-actions">
          <button
            type="button"
            onClick={() => setAutomationsModalOpen(true)}
            data-testid="follow-up-manage-automations-btn"
            className="ddp-btn-desk-brass fup-btn-manage-automations"
            title="Quick-adjust queued follow-up automations, timing, and rules"
          >
            <SlidersHorizontal className="ddp-btn-icon" aria-hidden="true" />
            <span>Manage Automations</span>
          </button>
        </div>

        {/* Bottom-right paired photorealistic brushed-brass electronic desk keys (exact same rail as Full Pass) */}
        <div className="ddp-bottom-actions">
          <button
            type="button"
            onClick={() => setScheduleOpen((prev) => !prev)}
            data-testid="desk-schedule-discovery-btn"
            aria-expanded={scheduleOpen}
            className="ddp-btn-desk-brass ddp-btn-schedule"
          >
            <Calendar className="ddp-btn-icon" aria-hidden="true" />
            <span>Schedule Discovery Call</span>
          </button>

          <button
            type="button"
            disabled={isStartingCall}
            onClick={onReturnToDiscovery || onStartDiscoveryCall}
            data-testid="desk-start-discovery-btn"
            className="ddp-btn-desk-brass ddp-btn-start-now"
          >
            {isStartingCall ? (
              <Loader2 className="ddp-btn-icon animate-spin" aria-hidden="true" />
            ) : (
              <PhoneCall className="ddp-btn-icon" aria-hidden="true" />
            )}
            <span>{onReturnToDiscovery ? "Return to Call" : "Start Call Now"}</span>
          </button>
        </div>

        {/* Floating Reschedule Discovery Call Popover */}
        {scheduleOpen && (
          <div className="ddp-schedule-popover" role="dialog" aria-label="Schedule Discovery Call">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#e8c678] flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5" />
                Reschedule Discovery Call
              </span>
              <button
                type="button"
                onClick={() => setScheduleOpen(false)}
                className="text-[#9cb2d4] hover:text-[#fff2cc] p-0.5 cursor-pointer"
                aria-label="Close scheduler"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleScheduleSubmit} className="flex flex-col gap-2.5">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="dd-field-label" htmlFor="fup-sched-date">Date</label>
                  <input
                    id="fup-sched-date"
                    type="date"
                    required
                    value={dateStr}
                    onChange={(e) => setDateStr(e.target.value)}
                    className="dd-field-input"
                  />
                </div>
                <div>
                  <label className="dd-field-label" htmlFor="fup-sched-time">Time</label>
                  <input
                    id="fup-sched-time"
                    type="time"
                    required
                    value={timeStr}
                    onChange={(e) => setTimeStr(e.target.value)}
                    className="dd-field-input"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="dd-field-label" htmlFor="fup-sched-tz">Time Zone</label>
                  <select
                    id="fup-sched-tz"
                    value={tz}
                    onChange={(e) => setTz(e.target.value)}
                    className="dd-field-input"
                  >
                    <option value="Eastern">Eastern (ET)</option>
                    <option value="Central">Central (CT)</option>
                    <option value="Mountain">Mountain (MT)</option>
                    <option value="Pacific">Pacific (PT)</option>
                  </select>
                </div>
                <div>
                  <label className="dd-field-label" htmlFor="fup-sched-adv">Advocate</label>
                  <input
                    id="fup-sched-adv"
                    type="text"
                    value={advocate}
                    onChange={(e) => setAdvocate(e.target.value)}
                    className="dd-field-input"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="submit"
                  disabled={isBooking}
                  className="dd-btn-brass !min-h-[38px] !text-[13px] flex-1"
                >
                  {isBooking ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                  <span>Confirm Booking</span>
                </button>
                <button
                  type="button"
                  disabled={isSendingLink}
                  onClick={() => {
                    onSendSchedulingLink();
                    setScheduleOpen(false);
                  }}
                  className="dd-btn-dark !min-h-[38px] !text-[12px] !px-3"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Send Link</span>
                </button>
              </div>
            </form>
          </div>
        )}
      </section>

      {/* ═══════════════════════════════════════════════════════════════════
          MOBILE (< 820px): STACKED FOLLOW-UP DESK AUTOMATION CARD
          ═══════════════════════════════════════════════════════════════════ */}
      <section className="fup-mobile-view" aria-label="Follow-Up Desk Mobile">
        <div className="flex items-center justify-between gap-2 border-b border-[#c5a059]/30 pb-3">
          <button
            type="button"
            onClick={onReturnToDiscovery || onBackToRack}
            className="dd-back-btn"
          >
            <ArrowLeft className="w-4 h-4 text-[#e8c678]" />
            <span>{onReturnToDiscovery ? "Back to Call" : "Lead Rack"}</span>
          </button>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onSwitchToFullPass}
              className="rounded-md border border-[#3a4d6d] bg-[#071428] px-2.5 py-1 text-xs font-serif text-[#d9e4f5]"
            >
              Full Pass
            </button>
            <span className="rounded-md border border-[#5ac4ff]/70 bg-[#0d2240] px-2.5 py-1 text-xs font-serif text-[#fff4d4]">
              Follow-Up Desk
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-[#c5a059]/70 bg-[#0a182e] p-4 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#c5a059]/45 pb-3">
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-widest text-[#d8b468]">
                ON-HOLD REASON · {passData.familyTopLine} {passData.hasFamilySuffix ? "FAMILY" : ""}
              </div>
              <h2 className="font-serif text-lg font-bold text-[#f6e6c2] mt-0.5">
                {followUp.onHoldReason}
              </h2>
            </div>
            <div className="text-right">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#d8b468]">
                NEXT AUTOMATION
              </div>
              <button
                type="button"
                onClick={() => setAutomationsModalOpen(true)}
                className="mt-1.5 inline-flex items-center gap-1 rounded-md border border-[#c5a059]/60 bg-[#07162B] px-2.5 py-1 text-[11px] font-semibold text-[#ffe394]"
              >
                <SlidersHorizontal className="h-3 w-3" />
                <span>Manage Automations</span>
              </button>
            </div>
          </div>

          <div className="divide-y divide-[#253b5e]/70">
            {followUp.steps.map((step) => (
              <button
                key={step.id}
                type="button"
                onClick={() => handleStepClick(step)}
                className="w-full py-2.5 flex items-center gap-3 text-left"
              >
                <img
                  src={
                    step.status === "complete"
                      ? "/images/lead-center/follow-up-step-complete.png"
                      : "/images/lead-center/follow-up-step-pending.png"
                  }
                  alt=""
                  className="w-8 h-8 shrink-0 object-contain"
                />
                <span className="flex-1 font-serif text-sm text-[#f4e8cd]">{step.label}</span>
                <span
                  className={`text-right shrink-0 font-serif text-xs ${
                    step.status === "up_next" ? "text-[#ffe08c] font-semibold" : "text-[#d4c4a2]"
                  }`}
                >
                  {step.actionDate}
                </span>
              </button>
            ))}
          </div>
        </div>
      </section>

      <FollowUpAutomationsModal
        open={automationsModalOpen}
        onClose={() => setAutomationsModalOpen(false)}
        familyLabel={`${passData.familyTopLine}${passData.hasFamilySuffix ? " Family" : ""}`}
        contactId={workspace?.parentContact?.id ?? null}
        initialJobs={Array.isArray(workspace?.automationJobs) ? workspace.automationJobs : []}
        onRefresh={() => onRefresh?.()}
      />
    </div>
  );
}
