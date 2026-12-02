import React, { useMemo } from "react";
import { Loader2, Minus, Plus, RefreshCw } from "lucide-react";
import {
  buildSessionQuoCallSummary,
  evaluateNoAnswerReadiness,
  formatDiscoveryTaskCode,
  REQUIRED_NO_ANSWER_CALLS,
} from "./discoveryCallMachineHelpers";

export type NoVoicemailReasonKey = "mailbox_full" | "not_set_up" | "other";

/** 5×7 Square-Pixel LED Matrix bitmaps for digits 0–9 (hollow 0, authentic VFD/LED matrix) */
const DOT_MATRIX_DIGITS: Record<string, string[]> = {
  "0": ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
  "3": ["01110", "10001", "00001", "00110", "00001", "10001", "01110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
};

function DotMatrixLedCounter({ value }: { value: number }) {
  const clamped = Math.max(0, Math.min(99, Math.floor(value)));
  const str = String(clamped).padStart(2, "0");
  const d0 = DOT_MATRIX_DIGITS[str[0]] || DOT_MATRIX_DIGITS["0"];
  const d1 = DOT_MATRIX_DIGITS[str[1]] || DOT_MATRIX_DIGITS["0"];

  const renderDigit = (grid: string[], offsetX: number) =>
    grid.flatMap((row, rIdx) =>
      row.split("").map((cell, cIdx) => {
        if (cell !== "1") return null;
        const x = offsetX + cIdx * 7.6;
        const y = 7.5 + rIdx * 7.6;
        return (
          <rect
            key={`${offsetX}-${rIdx}-${cIdx}`}
            x={x}
            y={y}
            width={6.15}
            height={6.15}
            rx={0.75}
            fill="url(#dcmPixelGrad)"
            filter="url(#dcmCyanMatrixGlow)"
          />
        );
      })
    );

  return (
    <svg
      className="dcm-na-led-svg"
      viewBox="0 0 132 68"
      role="img"
      aria-label={`${clamped} ${clamped === 1 ? "call" : "calls"} this session`}
    >
      <defs>
        <radialGradient id="dcmPixelGrad" cx="45%" cy="42%" r="65%">
          <stop offset="0%" stopColor="#d8feff" />
          <stop offset="48%" stopColor="#4bf6ff" />
          <stop offset="100%" stopColor="#08d4f4" />
        </radialGradient>
        <filter id="dcmCyanMatrixGlow" x="-70%" y="-70%" width="240%" height="240%">
          <feDropShadow dx="0" dy="0" stdDeviation="2.4" floodColor="#22eeff" floodOpacity="0.95" />
          <feDropShadow dx="0" dy="0" stdDeviation="5.5" floodColor="#00b8e6" floodOpacity="0.62" />
        </filter>
      </defs>
      {renderDigit(d0, 22)}
      {renderDigit(d1, 74)}
    </svg>
  );
}

export interface DiscoveryMachineNoAnswerPanelProps {
  leadId: number;
  callLogs?: any[];
  discoveryStartedAt?: string | null;
  activeDiscoveryTask?: {
    id: number;
    taskCode: string;
    title: string;
    status: string;
  } | null;
  sessionCallCount: number;
  leftVoicemail: boolean;
  noVoicemailReason: NoVoicemailReasonKey | null;
  customNoVoicemailReason: string;
  isCompleting: boolean;
  onChangeSessionCallCount: (next: number) => void;
  onSelectLeftVoicemail: (val: boolean) => void;
  onSelectNoVoicemailReason: (reason: NoVoicemailReasonKey) => void;
  onChangeCustomNoVoicemailReason: (val: string) => void;
  onRefreshQuoLogs: () => void;
  onTrackFollowUpProgress: () => void;
  onMarkTaskComplete: (structuredSummaryNote: string, taskId: number | null) => void;
}

const NO_VOICEMAIL_REASON_LABELS: Record<NoVoicemailReasonKey, string> = {
  mailbox_full: "Mailbox full",
  not_set_up: "Voicemail not set up",
  other: "Other reason",
};

export function DiscoveryMachineNoAnswerPanel({
  leadId,
  callLogs,
  discoveryStartedAt,
  activeDiscoveryTask,
  sessionCallCount,
  leftVoicemail,
  noVoicemailReason,
  customNoVoicemailReason,
  isCompleting,
  onChangeSessionCallCount,
  onSelectLeftVoicemail,
  onSelectNoVoicemailReason,
  onChangeCustomNoVoicemailReason,
  onRefreshQuoLogs,
  onTrackFollowUpProgress,
  onMarkTaskComplete,
}: DiscoveryMachineNoAnswerPanelProps) {
  const quoSummary = useMemo(
    () =>
      buildSessionQuoCallSummary({
        callLogs,
        discoveryStartedAt,
        expectedCallCount: Math.max(REQUIRED_NO_ANSWER_CALLS, sessionCallCount),
      }),
    [callLogs, discoveryStartedAt, sessionCallCount]
  );

  const taskCode = activeDiscoveryTask?.taskCode || formatDiscoveryTaskCode(null, leadId);

  const readiness = evaluateNoAnswerReadiness({
    sessionCallCount,
    leftVoicemail,
    noVoicemailReason,
    customNoVoicemailReason,
    isCompleting,
  });

  const isReady = readiness.isReady;
  const statusText = readiness.statusText;

  const handleCompleteClick = () => {
    if (!isReady) return;
    const countLabel = String(Math.max(REQUIRED_NO_ANSWER_CALLS, sessionCallCount)).padStart(
      2,
      "0"
    );
    let vmPart = "Voicemail left: Yes";
    if (!leftVoicemail) {
      const reasonText =
        noVoicemailReason === "other"
          ? customNoVoicemailReason.trim()
          : noVoicemailReason
            ? NO_VOICEMAIL_REASON_LABELS[noVoicemailReason]
            : "Not specified";
      vmPart = `Voicemail left: No (${reasonText})`;
    }
    const quoPart = quoSummary.loggedCount > 0 ? ` · Quo: ${quoSummary.statusLine}` : "";
    const summaryNote = `No Answer (${countLabel} ${sessionCallCount === 1 ? "call" : "calls"
      } this session · ${vmPart}${quoPart})`;
    onMarkTaskComplete(summaryNote, activeDiscoveryTask?.id ?? null);
  };

  return (
    <div
      className={`dcm-na-console ${leftVoicemail ? "is-vm-yes" : "is-vm-no"}`}
      data-testid="dcm-no-answer-console"
    >
      {/* 4 Machined Corner Bolts */}
      <span className="dcm-na-bolt is-tl" aria-hidden="true" />
      <span className="dcm-na-bolt is-tr" aria-hidden="true" />
      <span className="dcm-na-bolt is-bl" aria-hidden="true" />
      <span className="dcm-na-bolt is-br" aria-hidden="true" />

      {/* Glowing Neon Circuit Trace Overlay (Blue → QUO CALL LOG when YES | Red → Reason Bar when NO) */}
      <svg
        className="dcm-na-trace-svg"
        viewBox="0 0 1000 340"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <filter
            id="dcmBlueTraceGlow"
            filterUnits="userSpaceOnUse"
            x="500"
            y="100"
            width="170"
            height="84"
          >
            <feDropShadow dx="0" dy="0" stdDeviation="4" floodColor="#38bdf8" floodOpacity="0.98" />
            <feDropShadow dx="0" dy="0" stdDeviation="9" floodColor="#2563eb" floodOpacity="0.88" />
          </filter>
          <filter
            id="dcmRedTraceGlow"
            filterUnits="userSpaceOnUse"
            x="20"
            y="105"
            width="380"
            height="145"
          >
            <feDropShadow dx="0" dy="0" stdDeviation="4" floodColor="#ff3b30" floodOpacity="0.98" />
            <feDropShadow dx="0" dy="0" stdDeviation="9" floodColor="#dc2626" floodOpacity="0.88" />
          </filter>
        </defs>

        {leftVoicemail ? (
          <g filter="url(#dcmBlueTraceGlow)">
            <line
              x1="544"
              y1="142"
              x2="619"
              y2="142"
              stroke="#38bdf8"
              strokeWidth="4.4"
              strokeLinecap="round"
            />
            <line
              x1="544"
              y1="142"
              x2="619"
              y2="142"
              stroke="#e6f9ff"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </g>
        ) : (
          <g filter="url(#dcmRedTraceGlow)">
            <path
              d="M 358 142 L 336 142 Q 328 142 328 150 L 328 190 Q 328 198 320 198 L 62 198 Q 54 198 54 206 L 54 214"
              fill="none"
              stroke="#ff3b30"
              strokeWidth="3.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M 358 142 L 336 142 Q 328 142 328 150 L 328 190 Q 328 198 320 198 L 62 198 Q 54 198 54 206 L 54 214"
              fill="none"
              stroke="#ffd8d4"
              strokeWidth="1.35"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="54" cy="215" r="4.8" fill="#ff3b30" />
            <circle cx="54" cy="215" r="2.2" fill="#ffe8e5" />
          </g>
        )}
      </svg>

      {/* Top Riveted Brass Header Bar */}
      <div className="dcm-na-header">
        <div className="dcm-na-brass-plaque">
          <span className="dcm-na-rivet" aria-hidden="true" />
          <span className="dcm-na-plaque-text">NO ANSWER</span>
          <span className="dcm-na-rivet" aria-hidden="true" />
        </div>
        <span className="dcm-na-header-sep" aria-hidden="true" />
        <span className="dcm-na-header-sub">Discovery Desk</span>
      </div>

      {/* Upper 3-Column Machined Instrument Bay */}
      <div className="dcm-na-deck">
        {/* Column 1: How many times did you call? */}
        <div className="dcm-na-col dcm-na-col-counter">
          <div className="dcm-na-heading">
            How many times
            <br />
            did you call?
          </div>

          <div className="dcm-na-counter-wrap">
            <button
              type="button"
              aria-label="Decrease call count"
              data-testid="dcm-na-count-minus"
              onClick={() => onChangeSessionCallCount(Math.max(0, sessionCallCount - 1))}
              disabled={sessionCallCount <= 0}
              className="dcm-na-step-btn"
            >
              <Minus className="w-[0.9cqw] h-[0.9cqw]" />
            </button>

            <button
              type="button"
              onClick={() => onChangeSessionCallCount(Math.min(99, sessionCallCount + 1))}
              title="Click to increment session call count"
              data-testid="dcm-na-count-display"
              className="dcm-na-led-bezel"
            >
              <span className="dcm-na-led-glass">
                <DotMatrixLedCounter value={sessionCallCount} />
              </span>
            </button>

            <button
              type="button"
              aria-label="Increase call count"
              data-testid="dcm-na-count-plus"
              onClick={() => onChangeSessionCallCount(Math.min(99, sessionCallCount + 1))}
              disabled={sessionCallCount >= 99}
              className="dcm-na-step-btn"
            >
              <Plus className="w-[0.9cqw] h-[0.9cqw]" />
            </button>
          </div>

          <div className="dcm-na-caption">This session</div>
        </div>

        {/* Column 2: Rectangular Two-Facet Mechanical Rocker Switch (— YES | O NO) */}
        <div className="dcm-na-col dcm-na-col-voicemail">
          <div className="dcm-na-heading">Did you leave a voicemail?</div>

          <div
            className={`dcm-na-rocker-well ${leftVoicemail ? "is-yes" : "is-no"}`}
            role="radiogroup"
            aria-label="Did you leave a voicemail?"
          >
            {/* Left Crimson-Red Undercut Edge LED (exposed behind raised YES sidewall when NO is pressed) */}
            <span className="dcm-na-rocker-glow is-left-red" aria-hidden="true" />
            {/* Right Electric-Blue Undercut Edge LED (exposed behind raised NO sidewall when YES is pressed) */}
            <span className="dcm-na-rocker-glow is-right-blue" aria-hidden="true" />

            {/* Two-Facet Rectangular Hinged Rocker Paddle (Flat Lighter ON | Tilted Darker OFF w/ 3D Sidewall) */}
            <div className={`dcm-na-rocker-paddle ${leftVoicemail ? "is-yes" : "is-no"}`}>
              <button
                type="button"
                role="radio"
                aria-checked={leftVoicemail}
                data-testid="dcm-na-voicemail-yes"
                onClick={() => onSelectLeftVoicemail(true)}
                className={`dcm-na-rocker-half is-yes ${leftVoicemail ? "is-pressed" : ""}`}
                title="Yes — left a voicemail"
              >
                <span className="dcm-na-rocker-cap">
                  <span className="dcm-na-rocker-bar" aria-hidden="true" />
                  <span className="dcm-na-rocker-lbl">YES</span>
                </span>
              </button>

              <button
                type="button"
                role="radio"
                aria-checked={!leftVoicemail}
                data-testid="dcm-na-voicemail-no"
                onClick={() => onSelectLeftVoicemail(false)}
                className={`dcm-na-rocker-half is-no ${!leftVoicemail ? "is-pressed" : ""}`}
                title="No — could not leave a voicemail"
              >
                <span className="dcm-na-rocker-cap">
                  <span className="dcm-na-rocker-ring" aria-hidden="true" />
                  <span className="dcm-na-rocker-lbl">NO</span>
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Column 3: QUO CALL LOG recessed dark glass display */}
        <div className="dcm-na-col dcm-na-col-quo">
          <div className="dcm-na-quo-screen" data-testid="dcm-na-quo-log">
            <div className="dcm-na-quo-title-row">
              <span className="dcm-na-quo-title">QUO CALL LOG</span>
              <button
                type="button"
                onClick={onRefreshQuoLogs}
                className="dcm-na-quo-refresh"
                title="Refresh Quo call log"
                aria-label="Refresh Quo call log"
              >
                <RefreshCw className="w-[0.82cqw] h-[0.82cqw]" />
              </button>
            </div>

            <div className="dcm-na-quo-cols" aria-hidden="true">
              <span>Attempt</span>
              <span>Started</span>
              <span className="text-right">Duration</span>
            </div>

            <div className="dcm-na-quo-rows">
              {quoSummary.rows.length > 0 ? (
                quoSummary.rows.slice(0, 3).map((row) => (
                  <div key={row.id} className="dcm-na-quo-row">
                    <span>{row.attemptLabel}</span>
                    <span>{row.startedLabel}</span>
                    <span className="text-right font-mono">{row.durationLabel}</span>
                  </div>
                ))
              ) : (
                <div className="dcm-na-quo-empty">
                  No Quo calls synced yet — dial via Quo or set count on left.
                </div>
              )}
            </div>

            <div className="dcm-na-quo-footer">
              <span
                className={`dcm-na-quo-dot ${quoSummary.isMatched
                  ? "is-green"
                  : quoSummary.loggedCount > 0
                    ? "is-cyan"
                    : "is-idle"
                  }`}
                aria-hidden="true"
              />
              <span className="dcm-na-quo-status-txt">{quoSummary.statusLine}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Permanent Fixed-Height Middle Strip (Zero Layout Shift when toggling YES ↔ NO) */}
      <div
        className={`dcm-na-reason-strip ${leftVoicemail ? "is-confirmed" : "is-active-no"}`}
        data-testid="dcm-na-reason-strip"
      >
        {leftVoicemail ? (
          <div className="dcm-na-vm-confirmed-row">
            <span
              className={`dcm-na-vm-confirmed-dot ${readiness.hasMinimumCalls ? "" : "is-warning"
                }`}
              aria-hidden="true"
            />
            <span className="dcm-na-vm-confirmed-txt">
              {readiness.hasMinimumCalls ? (
                <>
                  Voicemail confirmed for this session — click <strong>Mark Task Complete</strong>{" "}
                  when ready.
                </>
              ) : (
                <>
                  Place at least <strong>{REQUIRED_NO_ANSWER_CALLS} calls</strong> this session (
                  {sessionCallCount} of {REQUIRED_NO_ANSWER_CALLS}) to unlock{" "}
                  <strong>Mark Task Complete</strong>.
                </>
              )}
            </span>
          </div>
        ) : (
          <>
            <span className="dcm-na-reason-prompt">
              Leave a voicemail or record why you couldn&apos;t.
            </span>
            <span className="dcm-na-reason-sep" aria-hidden="true" />

            <div
              className="dcm-na-reason-radios"
              role="radiogroup"
              aria-label="Reason voicemail was not left"
            >
              {(["mailbox_full", "not_set_up", "other"] as NoVoicemailReasonKey[]).map((key) => {
                const checked = noVoicemailReason === key;
                return (
                  <button
                    key={key}
                    type="button"
                    role="radio"
                    aria-checked={checked}
                    data-testid={`dcm-na-reason-${key}`}
                    onClick={() => onSelectNoVoicemailReason(key)}
                    className={`dcm-na-reason-opt ${checked ? "is-checked" : ""}`}
                  >
                    <span className="dcm-na-reason-circle" aria-hidden="true" />
                    <span>{NO_VOICEMAIL_REASON_LABELS[key]}</span>
                  </button>
                );
              })}
            </div>

            <input
              type="text"
              value={customNoVoicemailReason}
              onFocus={() => onSelectNoVoicemailReason("other")}
              onChange={(e) => {
                if (noVoicemailReason !== "other") onSelectNoVoicemailReason("other");
                onChangeCustomNoVoicemailReason(e.target.value);
              }}
              placeholder="Write a reason..."
              aria-label="Custom reason voicemail could not be left"
              data-testid="dcm-na-reason-input"
              className="dcm-na-reason-input"
            />
          </>
        )}
      </div>

      {/* Bottom Machined Control & Task Bar */}
      <div className="dcm-na-footer">
        <button
          type="button"
          onClick={onTrackFollowUpProgress}
          data-testid="dcm-na-track-followup-btn"
          className="dcm-na-followup-btn"
        >
          Track Follow-Up Progress
        </button>

        <div className="dcm-na-task-readout" data-testid="dcm-na-task-readout">
          <div className="dcm-na-task-id-row">
            <span className="dcm-na-task-id-lbl">TASK ID</span>
            <span className="dcm-na-task-id-val">{taskCode}</span>
          </div>
          <div className="dcm-na-task-status-row">
            <span
              className={`dcm-na-task-dot ${readiness.dotTone === "error" ? "is-error" : "is-ready"
                }`}
              aria-hidden="true"
            />
            <span className="dcm-na-task-status-txt">{statusText}</span>
          </div>
        </div>

        <button
          type="button"
          disabled={isCompleting || !isReady}
          onClick={handleCompleteClick}
          data-testid="dcm-save-outcome-btn"
          className={`dcm-na-complete-btn ${isReady ? "is-ready" : "is-locked"}`}
        >
          {isCompleting ? (
            <Loader2 className="w-[1.25cqw] h-[1.25cqw] animate-spin shrink-0" />
          ) : (
            <svg
              className="dcm-na-check-icon"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.3"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect x="3" y="3" width="18" height="18" rx="2.5" />
              <path d="M8 12.5l3 3 6.5-6.5" />
            </svg>
          )}
          <span>Mark Task Complete</span>
        </button>
      </div>
    </div>
  );
}
