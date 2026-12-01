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
 * Left upright Boarding Pass live typography overlay seated on the left panel of the
 * continuous connected banknote sheet (`/images/lead-center/discovery-connected-pass-sheet.png`).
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
          <div className="ddp-bp-stub-bottom-rule" aria-hidden="true" />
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
  /** Only provided when viewing Full Pass from a Follow-Up / On-Hold lead */
  onReturnToFollowUpDesk?: () => void;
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
  onReturnToFollowUpDesk,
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
  const isCallNotScheduled = ledState === "flashing_red";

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
            src="/images/lead-center/discovery-desk-empty-tray-bg-v2.jpg"
            alt=""
            aria-hidden="true"
            draggable={false}
            className="ddp-bg-img"
          />
        </div>

        {/* Top-left engraved "< Lead Rack" button seated right beside the machined brass screw */}
        <button
          type="button"
          onClick={onBackToRack}
          data-testid="desk-back-to-rack-btn"
          aria-label="Back to Lead Rack"
          title="Return to Lead Center Rack"
          className="ddp-back-hotspot"
        >
          <svg
            className="ddp-back-chevron"
            viewBox="0 0 14 20"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M10.5 3.2L3.5 10L10.5 16.8"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span className="ddp-back-label">Lead Rack</span>
        </button>

        {/* Center razor-sharp vector engraved-into-leather "DISCOVERY DESK" brass inlay + flanking bars + lower diamond */}
        <div className="ddp-header-engraved-marquee" aria-hidden="true">
          <svg
            className="ddp-header-engraved-svg"
            viewBox="0 0 1200 112"
            preserveAspectRatio="xMidYMid meet"
          >
            <defs>
              {/* Multi-stop brushed antique-brass metallic face gradient */}
              <linearGradient id="ddpBrassFace" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#fffbe8" />
                <stop offset="22%" stopColor="#f6e0a6" />
                <stop offset="50%" stopColor="#d4a253" />
                <stop offset="72%" stopColor="#edd18e" />
                <stop offset="88%" stopColor="#a97831" />
                <stop offset="100%" stopColor="#dfc07a" />
              </linearGradient>

              {/* Subtle champagne-ivory specular bevel along top edge of each chiseled serif */}
              <linearGradient id="ddpBrassSpec" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#fffef4" stopOpacity="0.82" />
                <stop offset="45%" stopColor="#f4d898" stopOpacity="0.18" />
                <stop offset="100%" stopColor="#5e3d12" stopOpacity="0.55" />
              </linearGradient>

              {/* Horizontal brushed brass bar sheen */}
              <linearGradient id="ddpRuleBrass" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#8c6730" stopOpacity="0.45" />
                <stop offset="18%" stopColor="#d8b068" stopOpacity="0.92" />
                <stop offset="50%" stopColor="#fff4d2" stopOpacity="1" />
                <stop offset="82%" stopColor="#d8b068" stopOpacity="0.92" />
                <stop offset="100%" stopColor="#8c6730" stopOpacity="0.45" />
              </linearGradient>

              {/* Lower header shoulder bar brass sheen */}
              <linearGradient id="ddpShoulderBrass" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#9c7538" stopOpacity="0.15" />
                <stop offset="35%" stopColor="#d8b26a" stopOpacity="0.92" />
                <stop offset="88%" stopColor="#fff3cf" stopOpacity="1" />
                <stop offset="100%" stopColor="#b88d46" stopOpacity="0.95" />
              </linearGradient>
              <linearGradient id="ddpShoulderBrassR" x1="100%" y1="0%" x2="0%" y2="0%">
                <stop offset="0%" stopColor="#9c7538" stopOpacity="0.15" />
                <stop offset="35%" stopColor="#d8b26a" stopOpacity="0.92" />
                <stop offset="88%" stopColor="#fff3cf" stopOpacity="1" />
                <stop offset="100%" stopColor="#b88d46" stopOpacity="0.95" />
              </linearGradient>

              {/* Soft shadow blur for deep debossed leather impression */}
              <filter id="ddpDebossBlur" x="-10%" y="-25%" width="120%" height="160%">
                <feGaussianBlur stdDeviation="1.45" />
              </filter>
            </defs>

            {/* Symmetrical brushed-brass flanking bars (slightly shorter when Follow-Up toggle pills sit on top-right) */}
            <rect x={onReturnToFollowUpDesk ? 172 : 106} y="55.4" width={onReturnToFollowUpDesk ? 110 : 170} height="3.2" rx="1.6" fill="#01050d" opacity="0.94" filter="url(#ddpDebossBlur)" />
            <rect x={onReturnToFollowUpDesk ? 172 : 106} y="57.2" width={onReturnToFollowUpDesk ? 110 : 170} height="1.15" rx="0.55" fill="#7aa6e2" opacity="0.38" />
            <rect x={onReturnToFollowUpDesk ? 172 : 106} y="53.2" width={onReturnToFollowUpDesk ? 110 : 170} height="2.6" rx="1.3" fill="url(#ddpRuleBrass)" />

            {/* Right engraved flanking brass bar */}
            <rect x={onReturnToFollowUpDesk ? 918 : 924} y="55.4" width={onReturnToFollowUpDesk ? 110 : 170} height="3.2" rx="1.6" fill="#01050d" opacity="0.94" filter="url(#ddpDebossBlur)" />
            <rect x={onReturnToFollowUpDesk ? 918 : 924} y="57.2" width={onReturnToFollowUpDesk ? 110 : 170} height="1.15" rx="0.55" fill="#7aa6e2" opacity="0.38" />
            <rect x={onReturnToFollowUpDesk ? 918 : 924} y="53.2" width={onReturnToFollowUpDesk ? 110 : 170} height="2.6" rx="1.3" fill="url(#ddpRuleBrass)" />

            {/* Layer 1: Deep debossed stamped leather cavity beneath header title */}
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
              filter="url(#ddpDebossBlur)"
            >
              {onReturnToFollowUpDesk ? "FOLLOW-UP DESK" : "DISCOVERY DESK"}
            </text>

            {/* Layer 2: Crisp compressed-leather lower rim catch-light (gives authentic hot-stamped depth) */}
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
              {onReturnToFollowUpDesk ? "FOLLOW-UP DESK" : "DISCOVERY DESK"}
            </text>

            {/* Layer 3: Sharp recessed dark leather pocket rim immediately hugging each serif */}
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
              {onReturnToFollowUpDesk ? "FOLLOW-UP DESK" : "DISCOVERY DESK"}
            </text>

            {/* Layer 4: Razor-sharp brushed antique-brass inlaid letter face + subtle chiseled bevel */}
            <text
              x="600"
              y="67.1"
              textAnchor="middle"
              className="ddp-engraved-svg-text"
              fill="url(#ddpBrassFace)"
              stroke="url(#ddpBrassSpec)"
              strokeWidth="0.7"
              strokeLinejoin="round"
            >
              {onReturnToFollowUpDesk ? "FOLLOW-UP DESK" : "DISCOVERY DESK"}
            </text>

            {/* Bottom header rail raised antique-brass center shoulders + faceted 4-point ivory-gold diamond (seated flush ON lower rail) */}
            <rect x="336" y="100.6" width="246" height="4.4" rx="1.2" fill="#01050d" opacity="0.90" />
            <rect x="336" y="99.8" width="246" height="3.0" rx="1.0" fill="url(#ddpShoulderBrass)" />
            <rect x="618" y="100.6" width="246" height="4.4" rx="1.2" fill="#01050d" opacity="0.90" />
            <rect x="618" y="99.8" width="246" height="3.0" rx="1.0" fill="url(#ddpShoulderBrassR)" />

            {/* Recessed dark diamond socket */}
            <polygon points="600,88.8 612.2,101.2 600,113.6 587.8,101.2" fill="#02060f" opacity="0.95" />
            {/* Faceted 4-point champagne-ivory antique-brass diamond inlay */}
            <polygon points="600,91.2 609.6,101.2 600,111.2 590.4,101.2" fill="url(#ddpBrassFace)" />
            <polygon points="600,91.2 609.6,101.2 600,101.2" fill="#fffdf2" opacity="0.88" />
            <polygon points="600,91.2 590.4,101.2 600,101.2" fill="#f7e2a8" opacity="0.85" />
            <polygon points="600,111.2 590.4,101.2 600,101.2" fill="#b48336" opacity="0.72" />
            <polygon points="600,111.2 609.6,101.2 600,101.2" fill="#e6c478" opacity="0.82" />
          </svg>
        </div>

        {/* Top-right: Normal New Lead Pass shows live LED + status readout; Follow-Up Full Pass shows Full Pass | Follow-Up Desk switcher */}
        {onReturnToFollowUpDesk ? (
          <div
            className="fup-header-toggle-group"
            role="tablist"
            aria-label="Lead view switch"
          >
            <button
              type="button"
              role="tab"
              aria-selected={true}
              className="fup-hdr-pill is-active"
            >
              <span className="fup-hdr-pill-led" aria-hidden="true" />
              <span>Full Pass</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={false}
              data-testid="full-pass-return-follow-up-btn"
              onClick={onReturnToFollowUpDesk}
              className="fup-hdr-pill"
            >
              <span>Follow-Up Desk</span>
            </button>
          </div>
        ) : (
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
            <span
              className="ddp-top-led-anchor"
              data-testid="desk-led-status"
              data-led-state={ledState}
              aria-hidden="true"
            >
              <img
                src="/images/lead-center/desk-header-led-bezel.png"
                alt=""
                aria-hidden="true"
                draggable={false}
                className="ddp-top-led-bezel-img"
              />
              <span className={`ddp-top-led-core is-${ledState}`} />
            </span>
            <span className="ddp-status-text">{statusReadout}</span>
          </button>
        )}

        {/* Full-tray continuous connected banknote Ticket + Family Responses Pass */}
        <div className="ddp-connected-sheet-wrap">
          <img
            src="/images/lead-center/discovery-connected-pass-sheet.png"
            alt=""
            aria-hidden="true"
            draggable={false}
            className="ddp-connected-sheet-img"
          />

          {/* Left upright vintage banknote Boarding Pass (physically attached along perforated seam) */}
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
        </div>

        {/* Bottom-right paired photorealistic brushed-brass electronic desk keys */}
        <div className="ddp-bottom-actions">
          <button
            type="button"
            onClick={() => setScheduleOpen((prev) => !prev)}
            data-testid="desk-schedule-discovery-btn"
            data-needs-schedule={isCallNotScheduled ? "true" : "false"}
            aria-expanded={scheduleOpen}
            className={`ddp-btn-desk-brass ddp-btn-schedule ${
              isCallNotScheduled ? "is-needs-schedule" : ""
            }`}
          >
            {isCallNotScheduled && (
              <span className="ddp-btn-schedule-led" aria-hidden="true" />
            )}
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
            className={`dd-btn-brass w-full ${
              isCallNotScheduled ? "ddp-mobile-schedule-blink" : ""
            }`}
          >
            {isCallNotScheduled && (
              <span className="ddp-btn-schedule-led is-mobile" aria-hidden="true" />
            )}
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
