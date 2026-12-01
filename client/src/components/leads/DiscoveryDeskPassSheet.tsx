import React, { useMemo, useState } from "react";
import { ArrowLeft, Calendar, Check, ExternalLink, Loader2, PhoneCall, X } from "lucide-react";
import type { PassLedState } from "./leadPassHelpers";
import { formatFamilyPassTitle } from "./leadPassHelpers";
import type { DeskBookingInput } from "./DiscoveryDeskStepPanels";
import "@/styles/discoveryDeskPassSheet.css";

export interface FamilyResponsesSheetData {
  passCode: string;
  familyTopLine: string;
  hasFamilySuffix: boolean;
  stageTag: string;
  supportRequested: string;
  schoolState: string;
  nextStep: string;
  parentName: string;
  studentName: string;
  grade: string;
  state: string;
  email: string;
  phone: string;
  bestTimeToCall: string;
  timeZone: string;
  heardAboutUs: string;
  referredBy: string;
  age: string;
  medicalDiagnosis: string;
  district: string;
  concerns: string[];
}

function formatPassNumber(leadId: number): string {
  const num = Number.isFinite(leadId) && leadId > 0 ? 10000 + leadId : 10001;
  return `WP-${num}`;
}

function computeAgeFromDob(dobRaw: unknown): string {
  const str = String(dobRaw || "").trim();
  if (!str) return "";
  const dt = new Date(str);
  if (Number.isNaN(dt.getTime())) return "";
  const now = new Date();
  let age = now.getFullYear() - dt.getFullYear();
  const m = now.getMonth() - dt.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < dt.getDate())) age -= 1;
  return age > 0 && age < 30 ? String(age) : "";
}

function formatSupportRequested(iepOr504: unknown, desiredOutcome: unknown): string {
  const raw = String(iepOr504 || "").trim();
  if (raw) {
    const low = raw.toLowerCase();
    if (low === "iep") return "IEP support";
    if (low === "504") return "504 support";
    if (low.includes("no iep") || low.includes("not yet") || low.includes("unsure")) {
      return "IEP or 504 support";
    }
    return raw.toLowerCase().includes("support") ? raw : `${raw} support`;
  }
  const desired = String(desiredOutcome || "").trim();
  if (desired) return desired.length > 34 ? `${desired.slice(0, 32)}…` : desired;
  return "IEP or 504 support";
}

function parseBiggestConcerns(rawConcerns: unknown, fallbackNotes?: unknown): string[] {
  const primary = String(rawConcerns || "").trim() || String(fallbackNotes || "").trim();
  if (!primary) return [];

  // 1. Split explicit line breaks or inline numbered markers ("1. ... 2. ... 3. ...")
  const normalized = primary
    .replace(/\r\n/g, "\n")
    .replace(/\s+(?=\d+[.)]\s+)/g, "\n");
  const lines = normalized
    .split(/\n+/)
    .map((line) => line.replace(/^\s*(?:\d+[.)]|[-•*])\s*/, "").trim())
    .filter((line) => line.length >= 4);

  if (lines.length >= 2) {
    return lines.slice(0, 3);
  }

  // 2. Single paragraph: split cleanly on sentence boundaries if multiple sentences exist
  const single = lines[0] || primary;
  const sentences = single
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 6);

  if (sentences.length >= 2) {
    return sentences.slice(0, 3);
  }

  return [single];
}

export function extractFamilyResponsesData(
  workspace: any,
  ledState: PassLedState,
  stageTag: string
): FamilyResponsesSheetData {
  const lead = workspace?.lead || {};
  const parentContact = workspace?.parentContact || {};
  const students: any[] = Array.isArray(workspace?.students) ? workspace.students : [];
  const primaryStudent = students[0] || {};
  const journey = workspace?.journey || {};

  const parentName =
    String(lead.parentName || "").trim() ||
    [parentContact.firstName, parentContact.lastName].filter(Boolean).join(" ").trim() ||
    "Family Contact";

  const studentName =
    students.length > 0
      ? students
          .map((s) => [s.firstName, s.lastName].filter(Boolean).join(" ").trim())
          .filter(Boolean)
          .join(", ")
      : String(lead.studentName || "").trim();

  const familyTitle = formatFamilyPassTitle(parentName).toUpperCase();
  const hasFamilySuffix = familyTitle.endsWith(" FAMILY");
  const familyTopLine = hasFamilySuffix
    ? familyTitle.slice(0, -" FAMILY".length).trim()
    : familyTitle;

  const grade =
    String(primaryStudent.gradeLevel || lead.studentGrade || "").trim();
  const state =
    String(primaryStudent.state || parentContact.state || "").trim();
  const email =
    String(lead.parentEmail || parentContact.email || "").trim();
  const phone =
    String(lead.parentPhone || parentContact.phone || "").trim();
  const bestTimeToCall =
    String(journey.availability || parentContact.bestTimeToCall || "").trim();
  const timeZone =
    String(journey.timeZone || parentContact.timezone || "").trim();
  const heardAboutUs =
    String(parentContact.howHeardAboutUs || lead.source || "").trim();
  const referredBy =
    String(parentContact.referredBy || "").trim();

  const rawAge =
    lead.studentAge != null && Number(lead.studentAge) > 0
      ? String(lead.studentAge)
      : computeAgeFromDob(primaryStudent.dateOfBirth);

  const medicalDiagnosis =
    String(primaryStudent.medicalDiagnoses || primaryStudent.diagnosis || "").trim();
  const district =
    String(
      primaryStudent.countyDistrict ||
        primaryStudent.schoolName ||
        parentContact.countyDistrict ||
        ""
    ).trim();

  const supportRequested = formatSupportRequested(
    primaryStudent.iepOr504,
    journey.desiredOutcome
  );

  const nextStep =
    ledState === "blinking_blue"
      ? "Complete discovery call"
      : ledState === "steady_green"
        ? "Start discovery call"
        : "Schedule discovery call";

  const concerns = parseBiggestConcerns(
    journey.concerns || primaryStudent.challenges,
    lead.notes
  );

  return {
    passCode: formatPassNumber(Number(lead.id)),
    familyTopLine: familyTopLine || "FAMILY",
    hasFamilySuffix,
    stageTag,
    supportRequested,
    schoolState: state || "Not specified",
    nextStep,
    parentName,
    studentName,
    grade,
    state,
    email,
    phone,
    bestTimeToCall,
    timeZone,
    heardAboutUs,
    referredBy,
    age: rawAge,
    medicalDiagnosis,
    district,
    concerns,
  };
}

/**
 * Photorealistic upright banknote-engraved Boarding Pass card positioned in the left
 * dark navy recess of the Discovery Desk tray using the real chroma-keyed banknote
 * cardstock artwork (`/images/lead-center/discovery-boarding-pass-blank.png`).
 */
function DiscoveryDeskBoardingPass({
  data,
  onClickNextStep,
}: {
  data: FamilyResponsesSheetData;
  onClickNextStep: () => void;
}) {
  const isLongSurname = data.familyTopLine.length > 9;

  return (
    <div className="ddp-boarding-pass-wrap" data-testid="discovery-desk-boarding-pass">
      <div className="ddp-boarding-pass">
        <img
          src="/images/lead-center/discovery-boarding-pass-blank.png"
          alt=""
          aria-hidden="true"
          draggable={false}
          className="ddp-bp-photo-img"
        />

        {/* Top midnight-navy gold-ruled crest live typography */}
        <div className="ddp-bp-crest">
          <div className="ddp-bp-eyebrow">WAYPOINT ADVOCATES</div>
          <div className="ddp-bp-family-stack">
            <div
              className={`ddp-bp-family-primary ${isLongSurname ? "is-long" : ""}`}
              title={data.familyTopLine}
            >
              {data.familyTopLine}
            </div>
            {data.hasFamilySuffix && (
              <div className="ddp-bp-family-secondary">FAMILY</div>
            )}
          </div>
          <div className="ddp-bp-stage-row">
            <span className="ddp-bp-stage-dash" aria-hidden="true" />
            <span className="ddp-bp-stage-text" data-testid="desk-plaque-stage-label">
              {data.stageTag}
            </span>
            <span className="ddp-bp-stage-dash" aria-hidden="true" />
          </div>
        </div>

        {/* Middle cream banknote body live typography */}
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
            <span className="ddp-bp-meta-value" title={data.supportRequested}>
              {data.supportRequested}
            </span>
          </div>

          <div className="ddp-bp-meta-block">
            <span className="ddp-bp-meta-label">SCHOOL STATE</span>
            <span className="ddp-bp-meta-value" title={data.schoolState}>
              {data.schoolState}
            </span>
          </div>

          <div className="ddp-bp-meta-block">
            <span className="ddp-bp-meta-label">NEXT STEP</span>
            <button
              type="button"
              onClick={onClickNextStep}
              className="ddp-bp-meta-value ddp-bp-next-step-btn"
              title={data.nextStep}
            >
              {data.nextStep}
            </button>
          </div>
        </div>

        {/* Bottom tear-off stub live typography */}
        <div className="ddp-bp-stub">
          <div className="ddp-bp-pass-eyebrow">PASS NO.</div>
          <div className="ddp-bp-pass-code">{data.passCode}</div>
        </div>
      </div>
    </div>
  );
}

interface DiscoveryDeskPassSheetProps {
  workspace: any;
  ledState: PassLedState;
  stageTag: string;
  statusReadout: string;
  defaultDate: string;
  defaultTime: string;
  timeZone: string;
  assignedAdvocate: string;
  isBooking: boolean;
  isSendingLink: boolean;
  isCanceling: boolean;
  isStartingCall: boolean;
  onBackToRack: () => void;
  onBookOrReschedule: (input: DeskBookingInput) => void;
  onSendSchedulingLink: () => void;
  onCancelBooking?: () => void;
  onStartDiscoveryCall: () => void;
}

export function DiscoveryDeskPassSheet({
  workspace,
  ledState,
  stageTag,
  statusReadout,
  defaultDate,
  defaultTime,
  timeZone,
  assignedAdvocate,
  isBooking,
  isSendingLink,
  isCanceling,
  isStartingCall,
  onBackToRack,
  onBookOrReschedule,
  onSendSchedulingLink,
  onCancelBooking,
  onStartDiscoveryCall,
}: DiscoveryDeskPassSheetProps) {
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [dateStr, setDateStr] = useState(defaultDate);
  const [timeStr, setTimeStr] = useState(defaultTime);
  const [tz, setTz] = useState(timeZone || "Eastern");
  const [advocate, setAdvocate] = useState(assignedAdvocate || "Byron Honea");

  const data = useMemo(
    () => extractFamilyResponsesData(workspace, ledState, stageTag),
    [workspace, ledState, stageTag]
  );

  const isScheduled = ledState === "steady_green";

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
    if (ledState === "steady_green") {
      onStartDiscoveryCall();
    } else {
      setScheduleOpen(true);
    }
  };

  const renderValue = (val: string, emptyFallback = "—") =>
    val ? val : <span className="ddp-parch-empty">{emptyFallback}</span>;

  return (
    <div className="ddp-stage-outer" data-testid="discovery-desk-pass-sheet">
      {/* ═══════════════════════════════════════════════════════════════════
          DESKTOP: PHOTOREALISTIC 16:9 DISCOVERY DESK TRAY + BOARDING PASS
          ═══════════════════════════════════════════════════════════════════ */}
      <section className="ddp-stage" aria-label="Discovery Desk — Boarding Pass and Family Responses">
        <div className="ddp-bg-frame">
          <img
            src="/images/lead-center/discovery-desk-clean-parchment-bg-v3.jpg"
            alt=""
            aria-hidden="true"
            draggable={false}
            className="ddp-bg-img"
          />
        </div>

        {/* Top-left "< Lead Rack" hotspot */}
        <button
          type="button"
          onClick={onBackToRack}
          data-testid="desk-back-to-rack-btn"
          aria-label="Back to Lead Rack"
          title="Return to Lead Center Rack"
          className="ddp-back-hotspot"
        />

        {/* Top-right live status LED seated directly inside the backdrop's circular brass ring */}
        <span
          className="ddp-top-led-anchor"
          data-testid="desk-led-status"
          data-led-state={ledState}
          aria-hidden="true"
        >
          <span className={`ddp-top-led-core is-${ledState}`} />
        </span>

        {/* Top-right clickable italic status readout ("Call not scheduled" / scheduled time) */}
        <button
          type="button"
          onClick={() => setScheduleOpen((prev) => !prev)}
          data-testid="desk-status-schedule-trigger"
          title={
            isScheduled
              ? "Click to reschedule or manage discovery call"
              : "Click to book discovery call or send scheduling link"
          }
          className="ddp-status-trigger"
        >
          {statusReadout}
        </button>

        {/* Left upright vintage banknote Boarding Pass */}
        <DiscoveryDeskBoardingPass data={data} onClickNextStep={handleNextStepClick} />

        {/* Right archival parchment: 100% razor-sharp native vector headings, labels, rules & live values */}
        <div className="ddp-parchment-sheet" data-testid="discovery-desk-family-responses">
          <div className="ddp-sheet-header">
            <h2 className="ddp-sheet-title">Family responses</h2>
            <div className="ddp-sheet-diamond-rule" aria-hidden="true">
              <span className="ddp-rule-line" />
              <span className="ddp-rule-diamond" />
              <span className="ddp-rule-line" />
            </div>
          </div>

          {/* 4-column top summary band */}
          <div className="ddp-sheet-summary-grid">
            <div className="ddp-sheet-summary-cell">
              <span className="ddp-sheet-label">PARENT</span>
              <span className="ddp-sheet-summary-val" title={data.parentName}>
                {renderValue(data.parentName)}
              </span>
            </div>
            <div className="ddp-sheet-summary-cell">
              <span className="ddp-sheet-label">STUDENT</span>
              <span className="ddp-sheet-summary-val" title={data.studentName}>
                {renderValue(data.studentName, "Not listed")}
              </span>
            </div>
            <div className="ddp-sheet-summary-cell">
              <span className="ddp-sheet-label">GRADE</span>
              <span className="ddp-sheet-summary-val" title={data.grade}>
                {renderValue(data.grade)}
              </span>
            </div>
            <div className="ddp-sheet-summary-cell">
              <span className="ddp-sheet-label">STATE</span>
              <span className="ddp-sheet-summary-val" title={data.state}>
                {renderValue(data.state)}
              </span>
            </div>
          </div>

          {/* 2-column detail band: Parent & contact | Student & school */}
          <div className="ddp-sheet-details-grid">
            <div className="ddp-sheet-col">
              <h3 className="ddp-sheet-subhead">Parent &amp; contact</h3>
              <dl className="ddp-sheet-dl ddp-sheet-dl-left">
                <dt className="ddp-sheet-label">EMAIL</dt>
                <dd className="ddp-sheet-kv-val" title={data.email}>
                  {data.email ? (
                    <a href={`mailto:${data.email}`} className="ddp-parch-link">
                      {data.email}
                    </a>
                  ) : (
                    <span className="ddp-parch-empty">—</span>
                  )}
                </dd>

                <dt className="ddp-sheet-label">PHONE</dt>
                <dd className="ddp-sheet-kv-val" title={data.phone}>
                  {data.phone ? (
                    <a href={`tel:${data.phone}`} className="ddp-parch-link">
                      {data.phone}
                    </a>
                  ) : (
                    <span className="ddp-parch-empty">—</span>
                  )}
                </dd>

                <dt className="ddp-sheet-label">BEST TIME TO CALL</dt>
                <dd className="ddp-sheet-kv-val" title={data.bestTimeToCall}>
                  {renderValue(data.bestTimeToCall)}
                </dd>

                <dt className="ddp-sheet-label">TIME ZONE</dt>
                <dd className="ddp-sheet-kv-val" title={data.timeZone}>
                  {renderValue(data.timeZone)}
                </dd>

                <dt className="ddp-sheet-label">HEARD ABOUT US</dt>
                <dd className="ddp-sheet-kv-val" title={data.heardAboutUs}>
                  {renderValue(data.heardAboutUs)}
                </dd>

                <dt className="ddp-sheet-label">REFERRED BY</dt>
                <dd className="ddp-sheet-kv-val" title={data.referredBy}>
                  {renderValue(data.referredBy)}
                </dd>
              </dl>
            </div>

            <div className="ddp-sheet-col ddp-sheet-col-right">
              <h3 className="ddp-sheet-subhead">Student &amp; school</h3>
              <dl className="ddp-sheet-dl ddp-sheet-dl-right">
                <dt className="ddp-sheet-label">AGE</dt>
                <dd className="ddp-sheet-kv-val" title={data.age}>
                  {renderValue(data.age)}
                </dd>

                <dt className="ddp-sheet-label">MEDICAL DIAGNOSIS</dt>
                <dd className="ddp-sheet-kv-val" title={data.medicalDiagnosis}>
                  {renderValue(data.medicalDiagnosis)}
                </dd>

                <dt className="ddp-sheet-label">DISTRICT</dt>
                <dd className="ddp-sheet-kv-val" title={data.district}>
                  {renderValue(data.district)}
                </dd>
              </dl>
            </div>
          </div>

          {/* Bottom numbered concerns section */}
          <div className="ddp-sheet-concerns-section">
            <h3 className="ddp-sheet-subhead ddp-sheet-concerns-title">
              What are your three biggest concerns right now?
            </h3>
            <div className="ddp-sheet-concerns-scroll">
              {data.concerns.length > 0 ? (
                <ol className="ddp-concerns-list">
                  {data.concerns.map((item, idx) => (
                    <li key={idx} className="ddp-concerns-item">
                      <span className="ddp-concerns-num">{idx + 1}.</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="ddp-concerns-item ddp-parch-empty">
                  No intake concerns recorded yet. Click Start Discovery Call to capture live notes.
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Bottom-right paired photorealistic brushed-brass electronic desk keys */}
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
            onClick={onStartDiscoveryCall}
            data-testid="desk-start-discovery-btn"
            className="ddp-btn-desk-brass ddp-btn-start-now"
          >
            {isStartingCall ? (
              <Loader2 className="ddp-btn-icon animate-spin" aria-hidden="true" />
            ) : (
              <PhoneCall className="ddp-btn-icon" aria-hidden="true" />
            )}
            <span>Start Call Now</span>
          </button>
        </div>

        {/* Floating Schedule / Reschedule / Send Link Popover */}
        {scheduleOpen && (
          <div className="ddp-schedule-popover" role="dialog" aria-label="Schedule Discovery Call">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#e8c678] flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5" />
                {isScheduled ? "Reschedule Discovery Call" : "Schedule Discovery Call"}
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
                  <label className="dd-field-label" htmlFor="ddp-sched-date">Date</label>
                  <input
                    id="ddp-sched-date"
                    type="date"
                    required
                    value={dateStr}
                    onChange={(e) => setDateStr(e.target.value)}
                    className="dd-field-input"
                  />
                </div>
                <div>
                  <label className="dd-field-label" htmlFor="ddp-sched-time">Time</label>
                  <input
                    id="ddp-sched-time"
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
                  <label className="dd-field-label" htmlFor="ddp-sched-tz">Time Zone</label>
                  <select
                    id="ddp-sched-tz"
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
                  <label className="dd-field-label" htmlFor="ddp-sched-adv">Advocate</label>
                  <input
                    id="ddp-sched-adv"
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
                  <span>{isScheduled ? "Save New Time" : "Confirm Booking"}</span>
                </button>
                {!isScheduled && (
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
                )}
              </div>

              {isScheduled && onCancelBooking && (
                <button
                  type="button"
                  disabled={isCanceling}
                  onClick={() => {
                    onCancelBooking();
                    setScheduleOpen(false);
                  }}
                  className="text-xs text-[#f08b7e] hover:text-[#ffb4aa] underline underline-offset-4 self-center cursor-pointer"
                >
                  {isCanceling ? "Canceling..." : "Cancel booking (return to New Request)"}
                </button>
              )}
            </form>
          </div>
        )}
      </section>

      {/* ═══════════════════════════════════════════════════════════════════
          MOBILE (< 820px): STACKED BOARDING PASS & FAMILY RESPONSES
          ═══════════════════════════════════════════════════════════════════ */}
      <section className="ddp-mobile-view" aria-label="Discovery Desk Mobile">
        <div className="flex items-center justify-between gap-2 border-b border-[#c5a059]/30 pb-3">
          <button type="button" onClick={onBackToRack} className="dd-back-btn">
            <ArrowLeft className="w-4 h-4 text-[#e8c678]" />
            <span>Lead Rack</span>
          </button>
          <span className="text-xs italic text-[#f3e4c3]">{statusReadout}</span>
        </div>

        <div className="rounded-xl bg-[#efe0c2] text-[#131c2e] p-4 border border-[#c5a059]/70 space-y-3">
          <div className="flex items-center justify-between gap-2 border-b border-[#b89350]/50 pb-2">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-widest text-[#6a5226]">
                {data.stageTag} · {data.passCode}
              </div>
              <h2 className="font-serif text-lg font-bold">{data.parentName}</h2>
            </div>
            <span className="text-xs font-semibold text-[#1b2940]">{data.schoolState}</span>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div><strong>Student:</strong> {data.studentName || "—"}</div>
            <div><strong>Grade:</strong> {data.grade || "—"}</div>
            <div><strong>Phone:</strong> {data.phone || "—"}</div>
            <div><strong>Email:</strong> {data.email || "—"}</div>
            <div><strong>Diagnosis:</strong> {data.medicalDiagnosis || "—"}</div>
            <div><strong>District:</strong> {data.district || "—"}</div>
          </div>

          {data.concerns.length > 0 && (
            <div className="border-t border-[#b89350]/50 pt-2">
              <div className="font-serif text-xs font-bold mb-1">
                What are your three biggest concerns right now?
              </div>
              <ol className="list-decimal list-inside text-xs space-y-1">
                {data.concerns.map((c, idx) => (
                  <li key={idx}>{c}</li>
                ))}
              </ol>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => setScheduleOpen((prev) => !prev)}
            className="dd-btn-brass w-full"
          >
            <Calendar className="w-4 h-4" />
            <span>Schedule Discovery Call</span>
          </button>

          <button
            type="button"
            disabled={isStartingCall}
            onClick={onStartDiscoveryCall}
            className="dd-btn-brass w-full"
          >
            {isStartingCall ? <Loader2 className="w-4 h-4 animate-spin" /> : <PhoneCall className="w-4 h-4" />}
            <span>Start Call Now</span>
          </button>
        </div>
      </section>
    </div>
  );
}
