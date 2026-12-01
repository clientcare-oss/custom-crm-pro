import React, { useEffect, useRef, useState } from "react";
import { Calendar, Check, ExternalLink, Loader2, Pencil, X } from "lucide-react";

export interface DeskBookingInput {
  startTime: Date;
  timeZone: string;
  assignedAdvocateName: string;
}

export type FinishDiscoveryOutcome =
  | "completed"
  | "follow_up_later"
  | "reschedule_needed"
  | "no_answer"
  | "declined";

/** Formats elapsed seconds since discoveryStartedAt into crisp MM:SS or H:MM:SS */
export function formatElapsedTimer(startedAtIso: string | Date | null | undefined, nowMs: number): string {
  if (!startedAtIso) return "00:00";
  const startMs = new Date(startedAtIso).getTime();
  if (Number.isNaN(startMs)) return "00:00";
  const elapsedSec = Math.max(0, Math.floor((nowMs - startMs) / 1000));
  const hrs = Math.floor(elapsedSec / 3600);
  const mins = Math.floor((elapsedSec % 3600) / 60);
  const secs = elapsedSec % 60;
  const mm = String(mins).padStart(2, "0");
  const ss = String(secs).padStart(2, "0");
  return hrs > 0 ? `${hrs}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** Formats a booked appointment like "Wed, Dec 2 · 10:30 AM ET" */
export function formatScheduledDeskTime(
  rawStart: string | Date | null | undefined,
  timeZone?: string | null
): string {
  if (!rawStart) return "Discovery Call Scheduled";
  const dt = new Date(rawStart);
  if (Number.isNaN(dt.getTime())) return "Discovery Call Scheduled";
  const dayPart = dt.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
  const timePart = dt.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
  const tzRaw = String(timeZone || "Eastern").toLowerCase();
  const tzAbbr = tzRaw.includes("central")
    ? "CT"
    : tzRaw.includes("mountain")
      ? "MT"
      : tzRaw.includes("pacific")
        ? "PT"
        : "ET";
  return `${dayPart} · ${timePart} ${tzAbbr}`;
}

/** Derives a human-readable "Last contact" summary from journey history / attempts / scheduling link */
export function formatLastContact(journey: any): string {
  const candidates: Array<{ ts: number; label: string }> = [];

  if (journey?.schedulingLinkSentAt) {
    const ts = new Date(journey.schedulingLinkSentAt).getTime();
    if (!Number.isNaN(ts)) {
      candidates.push({ ts, label: `Link sent · ${shortStamp(ts)}` });
    }
  }
  if (Array.isArray(journey?.callAttempts)) {
    for (const att of journey.callAttempts) {
      const ts = new Date(att?.timestamp || "").getTime();
      if (!Number.isNaN(ts)) {
        candidates.push({
          ts,
          label: `${att.outcomeLabel || "Contacted"} · ${shortStamp(ts)}`,
        });
      }
    }
  }
  if (Array.isArray(journey?.sharedHistory)) {
    for (const h of journey.sharedHistory) {
      if (h?.type === "call" || String(h?.title || "").toLowerCase().includes("link")) {
        const ts = new Date(h?.timestamp || "").getTime();
        if (!Number.isNaN(ts)) {
          candidates.push({ ts, label: `${h.title} · ${shortStamp(ts)}` });
        }
      }
    }
  }

  if (candidates.length === 0) return "No contact yet";
  candidates.sort((a, b) => b.ts - a.ts);
  return candidates[0].label;
}

function shortStamp(ts: number): string {
  return new Date(ts).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

/** Builds clean "For the call" prep bullets from the lead's intake concerns, desired outcome, and student data */
export function buildCallPrepBullets(workspace: any): string[] {
  const bullets: string[] = [];
  const concerns = String(workspace?.journey?.concerns || "").trim();
  const desired = String(workspace?.journey?.desiredOutcome || "").trim();
  const students: any[] = Array.isArray(workspace?.students) ? workspace.students : [];

  if (desired) {
    const parts = desired
      .split(/[.;\n]+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 6);
    for (const p of parts.slice(0, 2)) {
      bullets.push(p.charAt(0).toUpperCase() + p.slice(1));
    }
  }

  if (concerns && bullets.length < 3) {
    const parts = concerns
      .split(/[.;\n]+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 6);
    for (const p of parts) {
      if (bullets.length >= 3) break;
      const cap = p.charAt(0).toUpperCase() + p.slice(1);
      if (!bullets.some((b) => b.toLowerCase() === cap.toLowerCase())) {
        bullets.push(cap);
      }
    }
  }

  if (students.length > 0 && bullets.length < 3) {
    const first = students[0];
    const planLabel = first.iepOr504 || "IEP";
    const meta = [first.gradeLevel, first.schoolName].filter(Boolean).join(" · ");
    bullets.push(
      meta
        ? `Review ${planLabel} support needs (${meta})`
        : `Review current ${planLabel} plan and parent concerns`
    );
  }

  if (bullets.length === 0) {
    return [
      "Upcoming IEP meeting and timeline",
      "Review the current plan and parent concerns",
    ];
  }
  return bullets.slice(0, 4);
}

/** Clean inline date/time scheduler reused for Book Discovery (Step 1) and Reschedule (Step 2) */
function InlineScheduleForm({
  mode,
  initialDate,
  initialTime,
  initialTimeZone,
  initialAdvocate,
  isSaving,
  isCanceling,
  onSubmit,
  onCancelBooking,
  onClose,
}: {
  mode: "book" | "reschedule";
  initialDate: string;
  initialTime: string;
  initialTimeZone: string;
  initialAdvocate: string;
  isSaving: boolean;
  isCanceling?: boolean;
  onSubmit: (input: DeskBookingInput) => void;
  onCancelBooking?: () => void;
  onClose: () => void;
}) {
  const [dateStr, setDateStr] = useState(initialDate);
  const [timeStr, setTimeStr] = useState(initialTime);
  const [timeZone, setTimeZone] = useState(initialTimeZone || "Eastern");
  const [advocate, setAdvocate] = useState(initialAdvocate || "Byron Honea");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = new Date(`${dateStr}T${timeStr}:00`);
    if (Number.isNaN(parsed.getTime())) return;
    onSubmit({
      startTime: parsed,
      timeZone,
      assignedAdvocateName: advocate.trim() || "Byron Honea",
    });
  };

  return (
    <form onSubmit={handleSubmit} className="dd-inline-panel" data-testid="desk-schedule-form">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-[#e8c678] flex items-center gap-1.5">
          <Calendar className="w-3.5 h-3.5" />
          {mode === "book" ? "Book Discovery Call" : "Reschedule Discovery Call"}
        </span>
        <button
          type="button"
          onClick={onClose}
          className="text-[#9cb2d4] hover:text-[#fff2cc] p-0.5 cursor-pointer"
          aria-label="Close scheduler"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="dd-field-label" htmlFor="dd-sched-date">Date</label>
          <input
            id="dd-sched-date"
            type="date"
            required
            value={dateStr}
            onChange={(e) => setDateStr(e.target.value)}
            className="dd-field-input"
          />
        </div>
        <div>
          <label className="dd-field-label" htmlFor="dd-sched-time">Time</label>
          <input
            id="dd-sched-time"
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
          <label className="dd-field-label" htmlFor="dd-sched-tz">Time Zone</label>
          <select
            id="dd-sched-tz"
            value={timeZone}
            onChange={(e) => setTimeZone(e.target.value)}
            className="dd-field-input"
          >
            <option value="Eastern">Eastern (ET)</option>
            <option value="Central">Central (CT)</option>
            <option value="Mountain">Mountain (MT)</option>
            <option value="Pacific">Pacific (PT)</option>
          </select>
        </div>
        <div>
          <label className="dd-field-label" htmlFor="dd-sched-adv">Advocate</label>
          <input
            id="dd-sched-adv"
            type="text"
            value={advocate}
            onChange={(e) => setAdvocate(e.target.value)}
            className="dd-field-input"
          />
        </div>
      </div>

      <div className="flex items-center gap-2 pt-1">
        <button type="submit" disabled={isSaving} className="dd-btn-brass !min-h-[38px] !text-[14px]">
          {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
          <span>{mode === "book" ? "Confirm Booking" : "Save New Time"}</span>
        </button>
      </div>

      {mode === "reschedule" && onCancelBooking && (
        <button
          type="button"
          disabled={isCanceling}
          onClick={onCancelBooking}
          className="text-xs text-[#f08b7e] hover:text-[#ffb4aa] underline underline-offset-4 self-center pt-0.5 cursor-pointer"
        >
          {isCanceling ? "Canceling booking..." : "Cancel booking (return to New Request)"}
        </button>
      )}
    </form>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   STEP 1: NEW REQUEST (Flashing Red — No Discovery Call Booked)
   ═══════════════════════════════════════════════════════════════════════════ */
export function DiscoveryDeskNewRequestPanel({
  whyReachedOut,
  parentName,
  parentEmail,
  parentPhone,
  studentSummary,
  lastContactLabel,
  defaultDate,
  defaultTime,
  timeZone,
  assignedAdvocate,
  isBooking,
  isSendingLink,
  isSavingIntake,
  onSaveWhyReachedOut,
  onBookDiscovery,
  onSendSchedulingLink,
}: {
  whyReachedOut: string;
  parentName: string;
  parentEmail?: string | null;
  parentPhone?: string | null;
  studentSummary: string;
  lastContactLabel: string;
  defaultDate: string;
  defaultTime: string;
  timeZone: string;
  assignedAdvocate: string;
  isBooking: boolean;
  isSendingLink: boolean;
  isSavingIntake: boolean;
  onSaveWhyReachedOut: (text: string) => void;
  onBookDiscovery: (input: DeskBookingInput) => void;
  onSendSchedulingLink: () => void;
}) {
  const [showBookForm, setShowBookForm] = useState(false);
  const [editingWhy, setEditingWhy] = useState(false);
  const [draftWhy, setDraftWhy] = useState(whyReachedOut);

  useEffect(() => {
    setDraftWhy(whyReachedOut);
  }, [whyReachedOut]);

  return (
    <div className="dd-body-grid" data-testid="discovery-desk-step-new-request">
      <div className="dd-left-pane">
        <div className="flex items-center justify-between gap-3">
          <h2 className="dd-section-heading">Why they reached out</h2>
          {!editingWhy && (
            <button
              type="button"
              onClick={() => setEditingWhy(true)}
              className="text-xs text-[#c7b285] hover:text-[#fff1cc] inline-flex items-center gap-1 cursor-pointer"
            >
              <Pencil className="w-3 h-3" />
              <span>Edit</span>
            </button>
          )}
        </div>

        {editingWhy ? (
          <div className="flex flex-col gap-3">
            <textarea
              value={draftWhy}
              onChange={(e) => setDraftWhy(e.target.value)}
              rows={5}
              className="dd-notes-textarea !min-h-[150px]"
              placeholder="Summarize why the family reached out..."
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isSavingIntake}
                onClick={() => {
                  onSaveWhyReachedOut(draftWhy);
                  setEditingWhy(false);
                }}
                className="dd-btn-brass !w-auto !min-h-[38px] !px-5 !text-[14px]"
              >
                {isSavingIntake ? <Loader2 className="w-4 h-4 animate-spin" /> : "Save"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setDraftWhy(whyReachedOut);
                  setEditingWhy(false);
                }}
                className="dd-btn-navy !min-h-[38px] !px-4 !text-[13.5px]"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <p className="dd-intake-copy">
            {whyReachedOut ||
              "No intake summary recorded yet. Click Edit to capture why the family reached out."}
          </p>
        )}
      </div>

      <aside className="dd-right-rail">
        <div className="dd-meta-stack">
          <div className="dd-meta-block">
            <span className="dd-meta-label">Parent</span>
            <span className="dd-meta-value">{parentName}</span>
            {parentEmail && (
              <a href={`mailto:${parentEmail}`} className="dd-meta-link">
                {parentEmail}
              </a>
            )}
            {parentPhone && (
              <a href={`tel:${parentPhone}`} className="dd-meta-link">
                {parentPhone}
              </a>
            )}
          </div>

          <div className="dd-meta-block">
            <span className="dd-meta-label">Student</span>
            <span className="dd-meta-value">{studentSummary || "Not specified yet"}</span>
          </div>

          <div className="dd-meta-block">
            <span className="dd-meta-label">Last contact</span>
            <span className="dd-meta-value !text-[18px]">{lastContactLabel}</span>
          </div>
        </div>

        {showBookForm ? (
          <InlineScheduleForm
            mode="book"
            initialDate={defaultDate}
            initialTime={defaultTime}
            initialTimeZone={timeZone}
            initialAdvocate={assignedAdvocate}
            isSaving={isBooking}
            onSubmit={(payload) => {
              onBookDiscovery(payload);
              setShowBookForm(false);
            }}
            onClose={() => setShowBookForm(false)}
          />
        ) : (
          <div className="dd-actions-row">
            <button
              type="button"
              onClick={() => setShowBookForm(true)}
              data-testid="desk-book-discovery-btn"
              className="dd-btn-navy"
            >
              Book Discovery
            </button>
            <button
              type="button"
              disabled={isSendingLink}
              onClick={onSendSchedulingLink}
              data-testid="desk-send-scheduling-link-btn"
              className="dd-btn-brass"
            >
              {isSendingLink && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Send Scheduling Link</span>
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   STEP 2: CALL SCHEDULED (Steady Green — Booked & Waiting to Start)
   ═══════════════════════════════════════════════════════════════════════════ */
export function DiscoveryDeskScheduledPanel({
  whyReachedOut,
  prepBullets,
  parentName,
  parentEmail,
  parentPhone,
  studentSummary,
  assignedAdvocate,
  defaultDate,
  defaultTime,
  timeZone,
  isRescheduling,
  isCanceling,
  isStarting,
  onReschedule,
  onCancelBooking,
  onStartDiscovery,
}: {
  whyReachedOut: string;
  prepBullets: string[];
  parentName: string;
  parentEmail?: string | null;
  parentPhone?: string | null;
  studentSummary: string;
  assignedAdvocate: string;
  defaultDate: string;
  defaultTime: string;
  timeZone: string;
  isRescheduling: boolean;
  isCanceling: boolean;
  isStarting: boolean;
  onReschedule: (input: DeskBookingInput) => void;
  onCancelBooking: () => void;
  onStartDiscovery: () => void;
}) {
  const [showRescheduleForm, setShowRescheduleForm] = useState(false);

  return (
    <div className="dd-body-grid" data-testid="discovery-desk-step-scheduled">
      <div className="dd-left-pane">
        <h2 className="dd-section-heading">Why they reached out</h2>
        <p className="dd-intake-copy">
          {whyReachedOut ||
            "Family booked a discovery call to review their child's support plan and next steps."}
        </p>

        <div className="dd-gold-rule" />

        <h3 className="dd-section-heading">For the call</h3>
        <ul className="dd-prep-list">
          {prepBullets.map((item, idx) => (
            <li key={idx} className="dd-prep-item">
              <span className="dd-prep-bullet" aria-hidden="true" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>

      <aside className="dd-right-rail">
        <div className="dd-meta-stack">
          <div className="dd-meta-block">
            <span className="dd-meta-label">Parent</span>
            <span className="dd-meta-value">{parentName}</span>
            {parentEmail && (
              <a href={`mailto:${parentEmail}`} className="dd-meta-link">
                {parentEmail}
              </a>
            )}
            {parentPhone && (
              <a href={`tel:${parentPhone}`} className="dd-meta-link">
                {parentPhone}
              </a>
            )}
          </div>

          <div className="dd-meta-block">
            <span className="dd-meta-label">Student</span>
            <span className="dd-meta-value">{studentSummary || "Not specified yet"}</span>
          </div>

          <div className="dd-meta-block">
            <span className="dd-meta-label">Assigned advocate</span>
            <span className="dd-meta-value">{assignedAdvocate}</span>
          </div>
        </div>

        {showRescheduleForm ? (
          <InlineScheduleForm
            mode="reschedule"
            initialDate={defaultDate}
            initialTime={defaultTime}
            initialTimeZone={timeZone}
            initialAdvocate={assignedAdvocate}
            isSaving={isRescheduling}
            isCanceling={isCanceling}
            onSubmit={(payload) => {
              onReschedule(payload);
              setShowRescheduleForm(false);
            }}
            onCancelBooking={() => {
              onCancelBooking();
              setShowRescheduleForm(false);
            }}
            onClose={() => setShowRescheduleForm(false)}
          />
        ) : (
          <div className="dd-actions-row">
            <button
              type="button"
              onClick={() => setShowRescheduleForm(true)}
              data-testid="desk-reschedule-btn"
              className="dd-btn-navy"
            >
              Reschedule
            </button>
            <button
              type="button"
              disabled={isStarting}
              onClick={onStartDiscovery}
              data-testid="desk-start-discovery-btn"
              className="dd-btn-brass"
            >
              {isStarting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Start Discovery</span>
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   STEP 3: IN DISCOVERY (Blinking Blue — Active Live Call + Auto-Saved Notes)
   ═══════════════════════════════════════════════════════════════════════════ */
export function DiscoveryDeskInProgressPanel({
  initialNotes,
  whyReachedOut,
  parentName,
  studentSummary,
  isSavingNotes,
  isCompleting,
  onPersistNotes,
  onApproveForDecision,
  onFinishWithOutcome,
  onOpenFullWorksheet,
}: {
  initialNotes: string;
  whyReachedOut: string;
  parentName: string;
  studentSummary: string;
  isSavingNotes: boolean;
  isCompleting: boolean;
  onPersistNotes: (notes: string) => void;
  onApproveForDecision: (latestNotes: string) => void;
  onFinishWithOutcome: (outcome: FinishDiscoveryOutcome, latestNotes: string) => void;
  onOpenFullWorksheet: () => void;
}) {
  const [notes, setNotes] = useState(initialNotes);
  const [saveState, setSaveState] = useState<"saved" | "dirty" | "saving">("saved");
  const [showFinishOptions, setShowFinishOptions] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setNotes(initialNotes);
    setSaveState("saved");
  }, [initialNotes]);

  useEffect(() => {
    if (!isSavingNotes && saveState === "saving") {
      setSaveState("saved");
    }
  }, [isSavingNotes, saveState]);

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  const handleNotesChange = (val: string) => {
    setNotes(val);
    setSaveState("dirty");
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setSaveState("saving");
      onPersistNotes(val);
    }, 600);
  };

  const flushNotesNow = () => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    if (saveState === "dirty") {
      setSaveState("saving");
      onPersistNotes(notes);
    }
  };

  return (
    <div className="dd-body-grid" data-testid="discovery-desk-step-in-discovery">
      <div className="dd-left-pane">
        <h2 className="dd-section-heading">Discovery notes</h2>
        <textarea
          value={notes}
          onChange={(e) => handleNotesChange(e.target.value)}
          onBlur={flushNotesNow}
          data-testid="desk-discovery-notes-textarea"
          className="dd-notes-textarea"
          placeholder="Capture key IEP timeline details, school concerns, and parent goals during the call..."
        />
        <div className="dd-notes-footer">
          <span data-testid="desk-notes-save-status">
            {isSavingNotes || saveState === "saving"
              ? "Saving notes…"
              : saveState === "dirty"
                ? "Unsaved changes…"
                : "Notes saved"}
          </span>
          <button
            type="button"
            onClick={onOpenFullWorksheet}
            className="not-italic text-xs text-[#cbb483] hover:text-[#fff2cc] inline-flex items-center gap-1 cursor-pointer"
          >
            <span>Open full 7-step worksheet</span>
            <ExternalLink className="w-3 h-3" />
          </button>
        </div>
      </div>

      <aside className="dd-right-rail">
        <div>
          <h3 className="dd-section-heading-sm">Why they reached out</h3>
          <p className="dd-quote-copy">
            “
            {whyReachedOut ||
              "Parent requested help reviewing their child's IEP plan and next steps."}
            ”
          </p>

          <div className="dd-gold-rule-tight" />

          <div className="dd-meta-stack !gap-3">
            <div className="dd-meta-block">
              <span className="dd-meta-label">Parent</span>
              <span className="dd-meta-value !text-[18.5px]">{parentName}</span>
            </div>
            <div className="dd-meta-block">
              <span className="dd-meta-label">Student</span>
              <span className="dd-meta-value !text-[18.5px]">
                {studentSummary || "Not specified yet"}
              </span>
            </div>
          </div>

          <div className="dd-gold-rule-tight" />

          <div>
            <div className="dd-pricing-prompt-title">After discussing pricing</div>
            <p className="dd-pricing-prompt-quote">
              “Is that something you would be interested in?”
            </p>
          </div>
        </div>

        {showFinishOptions ? (
          <div className="dd-inline-panel" data-testid="desk-finish-outcomes-panel">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#e8c678]">
                Finish Discovery — Select Outcome
              </span>
              <button
                type="button"
                onClick={() => setShowFinishOptions(false)}
                className="text-[#9cb2d4] hover:text-[#fff2cc] p-0.5 cursor-pointer"
                aria-label="Close outcomes"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              disabled={isCompleting}
              onClick={() => {
                flushNotesNow();
                onFinishWithOutcome("completed", notes);
              }}
              className="dd-outcome-btn"
            >
              <span className="font-semibold text-[#f7dca0]">Move to Decision Stage</span>
              <span className="text-[11.5px] text-[#9eb4d4]">
                Call completed — ready to review options &amp; pricing
              </span>
            </button>

            <button
              type="button"
              disabled={isCompleting}
              onClick={() => {
                flushNotesNow();
                onFinishWithOutcome("follow_up_later", notes);
              }}
              className="dd-outcome-btn"
            >
              <span className="font-semibold text-[#eef3fb]">Follow up later</span>
              <span className="text-[11.5px] text-[#9eb4d4]">
                Ends live session and schedules a follow-up check-in
              </span>
            </button>

            <button
              type="button"
              disabled={isCompleting}
              onClick={() => {
                flushNotesNow();
                onFinishWithOutcome("reschedule_needed", notes);
              }}
              className="dd-outcome-btn"
            >
              <span className="font-semibold text-[#eef3fb]">Needs rescheduling / No answer</span>
              <span className="text-[11.5px] text-[#9eb4d4]">
                Stops blinking blue and returns ticket to New Request
              </span>
            </button>

            <button
              type="button"
              disabled={isCompleting}
              onClick={() => {
                flushNotesNow();
                onFinishWithOutcome("declined", notes);
              }}
              className="dd-outcome-btn"
            >
              <span className="font-semibold text-[#f3a39a]">Not proceeding (Close lead)</span>
              <span className="text-[11.5px] text-[#9eb4d4]">
                Closes the inquiry and turns off the slot LED
              </span>
            </button>
          </div>
        ) : (
          <div className="dd-actions-stack">
            <button
              type="button"
              disabled={isCompleting}
              onClick={() => {
                flushNotesNow();
                onApproveForDecision(notes);
              }}
              data-testid="desk-approve-decision-btn"
              className="dd-btn-brass"
            >
              {isCompleting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Approve for Decision</span>
            </button>

            <button
              type="button"
              disabled={isCompleting}
              onClick={() => setShowFinishOptions(true)}
              data-testid="desk-finish-discovery-btn"
              className="dd-finish-link"
            >
              Finish Discovery
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
