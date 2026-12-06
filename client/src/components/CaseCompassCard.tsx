import { trpc } from "@/lib/trpc";
import { useState, useMemo, useEffect, useLayoutEffect, useRef } from "react";
import { Card } from "@/components/ui/card";
import { Clock, Settings, MapPin, Target, Scale, Dribbble, Sliders, CalendarDays, Pencil, Plus, FlaskConical } from "lucide-react";
import { toast } from "sonner";
import PageIdBadge from "@/components/PageIdBadge";
import CompassSettingsModal from "@/components/students/compass/CompassSettingsModal";
import CompassTextEditorDrawer from "@/components/compass/CompassTextEditorDrawer";
import {
  CompassApptBgTestEditor,
  loadApptBgTestSettings,
  saveApptBgTestSettings,
  type ApptBgTestSettings,
} from "@/components/compass/CompassApptBgTestEditor";
import {
  buildCompassSessionItems,
  buildSessionManifoldBranchPath,
  CompassScheduledSessionCard,
  CompassSessionDetailDialog,
  CompassSessionLinkDialog,
  type CompassSessionCardItem,
} from "@/components/compass/CompassScheduledSessions";
import "@/styles/caseCompass.css";

// ─── 6-Sector Compass Mapped to Exact Measured Spokes & 6 Outer Square Ports ───
// Measured brass spokes in compass-housing-blank.png: 0.8°, 61.3°, 118.0°, 179.0°, 240.5°, 299.5°
// Exact 6 machined square port centers: 330.1°, 31.0°, 89.7° (E), 148.5° (5 o'clock), 209.8° (7 o'clock), 270.0° (W)
const EAST_PORT_ANGLE = 89.7;
const FIVE_PORT_ANGLE = 148.5;
const SEVEN_PORT_ANGLE = 209.8;

type ExitPortMode = "3oclock" | "5oclock" | "7oclock";

function getShortestGrooveSweep(startDeg: number, exitDeg: number): 0 | 1 {
  const cwDelta = (((exitDeg - startDeg) % 360) + 360) % 360;
  return cwDelta <= 180 ? 1 : 0;
}

const SECTIONS = [
  {
    key: "currentStatus" as const,
    label: "Current status",
    shortLabel: ["Current", "status"],
    icon: MapPin,
    startAngle: 299.5,
    endAngle: 360.8,
    angle: 330.1, // 11 o'clock (NW) — aligned 1:1 with 11 o'clock square port
    grooveSweep: 1 as const, // Clockwise 330.1° -> 0° (N) -> 89.7° (E)
    dx: -1,
    dy: 0,
    colorHex: "#3b82f6",
    coreHex: "#dbeafe",
    glowHex: "rgba(59, 130, 246, 0.82)",
    fillActive: "rgba(29, 98, 224, 0.46)",
    fillHover: "rgba(59, 130, 246, 0.16)",
  },
  {
    key: "nextStep" as const,
    label: "Next step",
    shortLabel: ["Next", "step"],
    icon: Target,
    startAngle: 0.8,
    endAngle: 61.3,
    angle: 31.0, // 1 o'clock (NE) — aligned 1:1 with 1 o'clock square port
    grooveSweep: 1 as const, // Clockwise 31.0° -> 89.7° (E)
    dx: 1,
    dy: 0,
    colorHex: "#34d399",
    coreHex: "#d1fae5",
    glowHex: "rgba(52, 211, 153, 0.80)",
    fillActive: "rgba(16, 165, 118, 0.44)",
    fillHover: "rgba(52, 211, 153, 0.16)",
  },
  {
    key: "nextMeeting" as const,
    label: "Next meeting & dates",
    shortLabel: ["Next", "meeting"],
    icon: CalendarDays,
    startAngle: 61.3,
    endAngle: 118.0,
    angle: EAST_PORT_ANGLE, // 3 o'clock (East) — aligned 1:1 with East output square port
    grooveSweep: 1 as const, // Direct East port ignition + groove collar flare
    dx: 2,
    dy: 0,
    colorHex: "#22d3ee",
    coreHex: "#cffafe",
    glowHex: "rgba(34, 211, 238, 0.84)",
    fillActive: "rgba(8, 145, 178, 0.46)",
    fillHover: "rgba(34, 211, 238, 0.16)",
  },
  {
    key: "whoHasBall" as const,
    label: "Who has the ball?",
    shortLabel: ["Who has", "the ball?"],
    icon: Dribbble,
    startAngle: 118.0,
    endAngle: 179.0,
    angle: 148.5, // 5 o'clock (SE) — aligned 1:1 with 5 o'clock square port
    grooveSweep: 0 as const, // Counter-clockwise 148.5° -> 89.7° (E)
    dx: 1,
    dy: 2,
    colorHex: "#f59e0b",
    coreHex: "#fef3c7",
    glowHex: "rgba(245, 158, 11, 0.80)",
    fillActive: "rgba(194, 112, 14, 0.46)",
    fillHover: "rgba(245, 158, 11, 0.16)",
  },
  {
    key: "ideaRiskLevel" as const,
    label: "IDEA risk level",
    shortLabel: ["IDEA", "risk level"],
    icon: Scale,
    startAngle: 179.0,
    endAngle: 240.5,
    angle: 209.8, // 7 o'clock (SW) — aligned 1:1 with 7 o'clock square port
    grooveSweep: 0 as const, // Counter-clockwise 209.8° -> 180° (S) -> 89.7° (E)
    dx: -1,
    dy: 2,
    colorHex: "#fb7185",
    coreHex: "#ffe4e6",
    glowHex: "rgba(251, 113, 133, 0.80)",
    fillActive: "rgba(204, 28, 76, 0.48)",
    fillHover: "rgba(251, 113, 133, 0.16)",
  },
  {
    key: "lastUpdated" as const,
    label: "Last updated",
    shortLabel: ["Last", "updated"],
    icon: Clock,
    startAngle: 240.5,
    endAngle: 299.5,
    angle: 270.0, // 9 o'clock (West) — aligned 1:1 with West square port
    grooveSweep: 1 as const, // Clockwise 270.0° (W) -> 0° (N) -> 89.7° (E)
    dx: -2,
    dy: 0,
    colorHex: "#e843ff",
    coreHex: "#fce7ff",
    glowHex: "rgba(232, 67, 255, 0.84)",
    fillActive: "rgba(132, 28, 156, 0.56)",
    fillHover: "rgba(217, 70, 239, 0.18)",
  },
] as const;

export type SectionKey = (typeof SECTIONS)[number]["key"];

function polarPoint(cx: number, cy: number, radius: number, degFromNorth: number) {
  const rad = ((degFromNorth - 90) * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(rad),
    y: cy + radius * Math.sin(rad),
  };
}

function getSectorPath(
  cx: number,
  cy: number,
  rInner: number,
  rOuter: number,
  startAngle: number,
  endAngle: number
) {
  const p1Out = polarPoint(cx, cy, rOuter, startAngle);
  const p2Out = polarPoint(cx, cy, rOuter, endAngle);
  const p1In = polarPoint(cx, cy, rInner, endAngle);
  const p2In = polarPoint(cx, cy, rInner, startAngle);
  const largeArc = endAngle - startAngle > 180 ? 1 : 0;

  return `M ${p1Out.x} ${p1Out.y} A ${rOuter} ${rOuter} 0 ${largeArc} 1 ${p2Out.x} ${p2Out.y} L ${p1In.x} ${p1In.y} A ${rInner} ${rInner} 0 ${largeArc} 0 ${p2In.x} ${p2In.y} Z`;
}

/**
 * Continuous fiber-optic beam aligned 1-to-1 with the 6 photographed machined outer square ports:
 * Active sector square port (rPort) -> radial feed into recessed groove (rGroove) -> shortest arc
 * around groove -> output square port:
 *   - Tier 1 (3 o'clock, locked at 83px drop): short readouts above y = 368
 *   - Tier 2 (5 o'clock, locked at 92px drop): medium readouts extending below 3 o'clock up to y = 532
 *   - Tier 3 (7 o'clock, y = 532 under-compass sweep): long readouts past 5 o'clock max low + live optical scrollbar
 */
const BASE_STAGE_H = 540;
const SEVEN_MIN_STAGE_H = 680;
const SEVEN_PAINT_H = 828; // Native 1024x731 -> 1160x828 artwork height of compass-bg.jpg
const SEVEN_MAX_STAGE_H = 4200; // Full-card vertical extension so entire long-form text renders without inner mini-scrollbox
const READOUT_TOP_Y = 83.7; // Locked 15.5% of 540px so eyebrow & title never bounce across 3/5/7 o'clock
const COL2_FLOOR_Y = 500; // Column 2 bottom right beside the compass rim
const LOWER_BAY_TOP_Y = 514; // Full-width under-compass continuation starting cleanly below compass
const THREE_OCLOCK_DROP = 83;
const FIVE_OCLOCK_DROP = 92;
const BEAM_CLEARANCE_Y = 12;
const THREE_OCLOCK_ELBOW_X = 562.6; // Exact left edge of readout text (48.5% of 1160)
const FIVE_RAD = ((FIVE_PORT_ANGLE - 90) * Math.PI) / 180;
const FIVE_DX_PER_DY = Math.cos(FIVE_RAD) / Math.sin(FIVE_RAD); // Exact radial slope straight out of 5 o'clock square face
const SEVEN_RAD = ((SEVEN_PORT_ANGLE - 90) * Math.PI) / 180;
const SEVEN_DIAG_LEN = 30; // Radial distance straight out the flat outer face of the 7 o'clock square
const SEVEN_BOTTOM_MARGIN = 16; // Bottom horizontal laser line sits 16 SVG units above extended card bottom

function getScrollParent(el: HTMLElement | null): HTMLElement | Window {
  if (typeof window === "undefined") return undefined as unknown as Window;
  let cur = el?.parentElement || null;
  while (cur && cur !== document.body && cur !== document.documentElement) {
    const oy = window.getComputedStyle(cur).overflowY;
    if (oy === "auto" || oy === "scroll") return cur;
    cur = cur.parentElement;
  }
  return window;
}

function getExitPortAngle(mode: ExitPortMode): number {
  if (mode === "7oclock") return SEVEN_PORT_ANGLE;
  if (mode === "5oclock") return FIVE_PORT_ANGLE;
  return EAST_PORT_ANGLE;
}

function buildGrooveAndLeaderPath(
  cx: number,
  cy: number,
  R: number,
  rGroove: number,
  rPort: number,
  startDeg: number,
  exitPortMode: ExitPortMode,
  includeLeader: boolean,
  sevenUnderY: number = SEVEN_PAINT_H - SEVEN_BOTTOM_MARGIN
) {
  const exitAngle = getExitPortAngle(exitPortMode);
  const exitGroove = polarPoint(cx, cy, rGroove, exitAngle);
  const exitPort = polarPoint(cx, cy, rPort, exitAngle);
  const isDirectExit = Math.abs(startDeg - exitAngle) < 1;
  const sweepFlag = getShortestGrooveSweep(startDeg, exitAngle);

  let basePath: string;
  if (isDirectExit) {
    if (!includeLeader) return "";
    basePath = `M ${exitPort.x.toFixed(2)} ${exitPort.y.toFixed(2)}`;
  } else {
    const startPort = polarPoint(cx, cy, rPort, startDeg);
    const startGroove = polarPoint(cx, cy, rGroove, startDeg);
    basePath = `M ${startPort.x.toFixed(2)} ${startPort.y.toFixed(2)} L ${startGroove.x.toFixed(2)} ${startGroove.y.toFixed(2)} A ${rGroove} ${rGroove} 0 0 ${sweepFlag} ${exitGroove.x.toFixed(2)} ${exitGroove.y.toFixed(2)} L ${exitPort.x.toFixed(2)} ${exitPort.y.toFixed(2)}`;
  }

  if (!includeLeader) return basePath;

  if (exitPortMode === "7oclock") {
    // 1. Diagonal straight perpendicular out the flat side of the 7 o'clock square
    const diagX = exitPort.x + SEVEN_DIAG_LEN * Math.cos(SEVEN_RAD);
    const diagY = exitPort.y + SEVEN_DIAG_LEN * Math.sin(SEVEN_RAD);
    // 2. Crisp vertical line dropping far down along the extended card left edge
    // 3. Long horizontal underline sweeping under the entire extended readout to meet the right optical rail
    const endX = 1026;
    return `${basePath} L ${diagX.toFixed(2)} ${diagY.toFixed(2)} L ${diagX.toFixed(2)} ${sevenUnderY.toFixed(2)} L ${endX} ${sevenUnderY.toFixed(2)}`;
  }

  if (exitPortMode === "5oclock") {
    const elbowX = exitPort.x + FIVE_OCLOCK_DROP * FIVE_DX_PER_DY;
    const elbowY = exitPort.y + FIVE_OCLOCK_DROP;
    const endX = 984;
    return `${basePath} L ${elbowX.toFixed(2)} ${elbowY.toFixed(2)} L ${endX} ${elbowY.toFixed(2)}`;
  }

  const stubX = cx + R + 12;
  const elbowX = THREE_OCLOCK_ELBOW_X;
  const elbowY = exitPort.y + THREE_OCLOCK_DROP;
  const endX = 984;
  return `${basePath} L ${stubX.toFixed(2)} ${exitPort.y.toFixed(2)} L ${elbowX.toFixed(2)} ${elbowY.toFixed(2)} L ${endX} ${elbowY.toFixed(2)}`;
}

/** Splits live Case Compass field text into an editorial serif headline + concise supporting lines */
function splitCompassReadout(
  key: SectionKey,
  rawValue: string
): { headline: string; bodyLines: string[] } {
  const clean = (rawValue || "").trim();
  if (!clean) {
    return {
      headline: "Awaiting advocate update.",
      bodyLines: ["Your lead advocate will update this section as the case progresses."],
    };
  }

  if (key === "lastUpdated" && !clean.includes("\n")) {
    const [datePart] = clean.split(" at ");
    return {
      headline: datePart || clean,
      bodyLines: ["Your advocate last updated this case summary on this date."],
    };
  }

  const lines = clean
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length > 1) {
    return {
      headline: lines[0].replace(/^\*\*|\*\*$/g, ""),
      bodyLines: lines.slice(1),
    };
  }

  const dashIdx = clean.indexOf(" — ");
  if (dashIdx > 0 && dashIdx <= 64) {
    return {
      headline: clean.slice(0, dashIdx).trim(),
      bodyLines: [clean.slice(dashIdx + 3).trim()],
    };
  }

  const sentenceMatch = clean.match(/^(.+?[.!?])(?:\s+(.+))$/);
  if (sentenceMatch && sentenceMatch[1].length <= 82) {
    return {
      headline: sentenceMatch[1].trim(),
      bodyLines: [sentenceMatch[2].trim()],
    };
  }

  if (clean.length <= 72) {
    return { headline: clean, bodyLines: [] };
  }

  return {
    headline:
      key === "whoHasBall"
        ? "Action ownership updated."
        : key === "nextStep"
          ? "Next advocacy milestone."
          : key === "nextMeeting"
            ? "Upcoming case schedule."
            : key === "ideaRiskLevel"
              ? "IDEA compliance assessment."
              : "Active advocacy status.",
    bodyLines: [clean],
  };
}

function RichLine({ value }: { value: string }) {
  if (value.trim() === "---") return <hr className="my-2 border-white/15" />;
  const parts = value.split(/(\*\*[^*]+\*\*)/g);
  return (
    <>
      {parts.map((part, pi) =>
        part.startsWith("**") && part.endsWith("**") ? (
          <strong key={pi} className="font-semibold text-[#FFFDF5]">
            {part.slice(2, -2)}
          </strong>
        ) : (
          <span key={pi}>{part}</span>
        )
      )}
    </>
  );
}

/** Splits a single long opening paragraph cleanly on a sentence or word boundary without breaking **bold** pairs */
function splitLongParagraphForCol2(text: string, ratio: number): { topPart: string; bottomPart: string } | null {
  const clean = text.trim();
  if (clean.length < 90) return null;
  const target = Math.floor(clean.length * Math.max(0.22, Math.min(0.86, ratio)));
  const hasBalancedBold = (s: string) => ((s.match(/\*\*/g) || []).length % 2 === 0);

  // 1) Prefer a clean sentence end (. / ! / ?) within 42%..100% of target
  let bestSentence = -1;
  const re = /[.!?]\s+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(clean)) !== null) {
    const end = m.index + 1;
    if (end <= target && end >= Math.floor(target * 0.42) && hasBalancedBold(clean.slice(0, end))) {
      bestSentence = end;
    }
  }
  if (bestSentence > 0 && bestSentence < clean.length - 18) {
    return { topPart: clean.slice(0, bestSentence).trim(), bottomPart: clean.slice(bestSentence).trim() };
  }

  // 2) Fallback: clean word space <= target with balanced bold markers
  let idx = clean.lastIndexOf(" ", target);
  while (idx > 24 && !hasBalancedBold(clean.slice(0, idx))) {
    idx = clean.lastIndexOf(" ", idx - 1);
  }
  if (idx > 24 && idx < clean.length - 18) {
    return { topPart: clean.slice(0, idx).trim(), bottomPart: clean.slice(idx).trim() };
  }
  return null;
}

export interface CompassUpcomingAppointment {
  id?: string | number | null;
  clientId?: number | null;
  title?: string | null;
  startTime?: string | Date | null;
  location?: string | null;
  meetingType?: string | null;
  status?: string | null;
  videoLink?: string | null;
  clientMeetingLink?: string | null;
  description?: string | null;
  dateStr?: string | null;
}

export interface CompassUpcomingDeadline {
  title?: string | null;
  dueDate?: string | Date | null;
}

interface CaseCompassCardProps {
  caseId?: string;
  studentContactId?: number;
  isAdminView?: boolean;
  seamlessPortal?: boolean;
  upcomingAppointments?: CompassUpcomingAppointment[];
  upcomingDeadline?: CompassUpcomingDeadline | null;
  defaultSection?: SectionKey;
  sectionTrigger?: { section: SectionKey; nonce: number } | null;
  onAddMeeting?: () => void;
  onLinkUpdated?: () => void;
  addMeetingLabel?: string;
  sessionsHeading?: string;
}

export default function CaseCompassCard({
  caseId,
  studentContactId,
  isAdminView = false,
  seamlessPortal = false,
  upcomingAppointments,
  upcomingDeadline,
  defaultSection = "lastUpdated",
  sectionTrigger = null,
  onAddMeeting,
  onLinkUpdated,
  addMeetingLabel = "Add Meeting",
  sessionsHeading = "Scheduled sessions",
}: CaseCompassCardProps) {
  const [activeSection, setActiveSection] = useState<SectionKey>(defaultSection);

  useEffect(() => {
    if (sectionTrigger?.section) {
      setActiveSection(sectionTrigger.section);
    }
  }, [sectionTrigger?.nonce, sectionTrigger?.section]);
  const [hoveredSection, setHoveredSection] = useState<SectionKey | null>(null);
  const [showSourcesModal, setShowSourcesModal] = useState(false);
  const [isEditingText, setIsEditingText] = useState(false);
  const [liveTextOverrides, setLiveTextOverrides] = useState<Partial<Record<SectionKey, string>>>({});
  const [desktopExitMode, setDesktopExitMode] = useState<ExitPortMode>("3oclock");
  const canEditText = isAdminView;
  const trpcUtils = trpc.useUtils();
  const saveCompassMutation = trpc.caseCompass.upsert.useMutation({
    onSuccess: () => {
      toast.success("Case Compass text saved");
      if (caseId) {
        trpcUtils.portal.getStudentCompass.invalidate({ caseId });
        trpcUtils.caseCompass.get.invalidate({ caseId });
      }
      trpcUtils.caseCompass.myCompass.invalidate();
      setLiveTextOverrides({});
    },
    onError: (err) => {
      toast.error(err.message || "Could not save to database — live preview remains active.");
    },
  });
  const [stageSvgH, setStageSvgH] = useState<number>(BASE_STAGE_H);
  const [sevenSplit, setSevenSplit] = useState<{ topLines: string[]; bottomLines: string[] }>({
    topLines: [],
    bottomLines: [],
  });
  const [scrollState, setScrollState] = useState({
    canScroll: false,
    thumbPct: 100,
    topPct: 0,
    progress: 0,
    elevatorVisible: false,
  });
  const [isElevatorRiding, setIsElevatorRiding] = useState(false);
  const [sessionBranchTargets, setSessionBranchTargets] = useState<Array<{ x: number; y: number }>>([]);
  const [sessionsTopSvg, setSessionsTopSvg] = useState<number>(198);
  const [selectedSessionDetail, setSelectedSessionDetail] = useState<CompassSessionCardItem | null>(null);
  const [linkEditSession, setLinkEditSession] = useState<CompassSessionCardItem | null>(null);
  const [customSessionLinks, setCustomSessionLinks] = useState<Record<string, string>>({});
  const desktopStageRef = useRef<HTMLDivElement>(null);
  const col2MirrorRef = useRef<HTMLDivElement>(null);
  const lowerContentRef = useRef<HTMLDivElement>(null);
  const sessionCardsStackRef = useRef<HTMLDivElement>(null);
  const scrollTrackRef = useRef<HTMLDivElement>(null);
  const elevatorLatchedRef = useRef(false);
  const elevatorRideRafRef = useRef<number | null>(null);
  const elevatorEdgeGlintRef = useRef<HTMLSpanElement>(null);
  const elevatorShimmerRef = useRef<HTMLSpanElement>(null);
  const scrollBoundsRef = useRef<{
    scroller: HTMLElement | Window;
    scrollMin: number;
    maxScroll: number;
  } | null>(null);
  const dragThumbRef = useRef<{
    startClientY: number;
    startProgress: number;
    trackTravel: number;
  } | null>(null);

  const [bgSettings, setBgSettings] = useState({
    yOffset: 44,
    xOffset: 50,
    zoom: 102,
    bgOpacity: 52,
  });
  const [isEditingBg, setIsEditingBg] = useState(false);
  const [isApptBgTestOpen, setIsApptBgTestOpen] = useState(false);
  const [apptBgTest, setApptBgTest] = useState<ApptBgTestSettings>(() => loadApptBgTestSettings());

  const handleApptBgTestChange = (next: ApptBgTestSettings) => {
    setApptBgTest(next);
    saveApptBgTestSettings(next);
  };

  const handleToggleApptBgTest = () => {
    setIsApptBgTestOpen((wasOpen) => {
      const nextOpen = !wasOpen;
      if (nextOpen && activeSection !== "nextMeeting") {
        setActiveSection("nextMeeting");
      }
      return nextOpen;
    });
  };

  useEffect(() => {
    const saved = localStorage.getItem("crm_compass_bg_settings");
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        setBgSettings((prev) => ({
          yOffset: typeof parsed.yOffset === "number" ? parsed.yOffset : prev.yOffset,
          xOffset: typeof parsed.xOffset === "number" ? parsed.xOffset : prev.xOffset,
          zoom: typeof parsed.zoom === "number" ? parsed.zoom : prev.zoom,
          bgOpacity: typeof parsed.bgOpacity === "number" ? parsed.bgOpacity : prev.bgOpacity,
        }));
      } catch (e) {
        console.error(e);
      }
    }
  }, []);

  const saveSettings = (newSettings: typeof bgSettings) => {
    setBgSettings(newSettings);
    localStorage.setItem("crm_compass_bg_settings", JSON.stringify(newSettings));
  };

  const DEFAULT_DEMO_COMPASS = {
    id: 1,
    caseId: caseId || "demo-case",
    currentStatus:
      "IEP Annual Review Preparation.\n**Advocacy Focus:** Independent Educational Evaluation (IEE) review, 1:1 paraprofessional support, and measurable reading fluency benchmarks.\n**Evaluation & Services:** Auditing current speech-language therapy minutes and assistive technology accommodations against baseline progress data.\n**Waypoint:** Finalizing your parent concerns letter ahead of the upcoming IEP conference.",
    nextStep:
      "Complete the Comprehensive Pre-IEP Advocacy Action Plan.\n**Chapter 1 — Reading Fluency & Structured Literacy Benchmarks:** Review every proposed annual reading goal in the draft IEP to verify that Orton-Gillingham multisensory instruction (4x per week, 45 minutes per session) is explicitly written into the service delivery grid rather than buried in general classroom notes. Confirm baseline oral reading fluency words-correct-per-minute (WCPM), decoding accuracy percentiles, and quarterly mastery checkpoints.\n**Chapter 2 — Written Expression & Executive Function Supports:** Audit the written expression goals to confirm the district includes measurable targets for paragraph organization, editing mechanics, and independent initiation using visual checklists. Ensure graphic organizers and sentence starters are listed as required daily accommodations across ELA, social studies, and science.\n**Chapter 3 — Math Accommodations & Conceptual Mastery:** Verify that extended time (1.5x), chunked problem sets, multiplication reference charts, and step-by-step worked examples are embedded across both daily classroom assignments and district benchmark exams without reducing grade-level rigor.\n**Chapter 4 — Independent Educational Evaluation (IEE) at Public Expense:** Finalize and submit the signed written request for an IEE covering psychoeducational processing, speech-language pragmatics, and auditory processing. Track the district's statutory response clock so they either fund the independent evaluator without unnecessary delay or issue formal Prior Written Notice.\n**Chapter 5 — Speech-Language & OT Compensatory Minutes Audit:** Compare every delivered therapy session log from August through May against the active IEP service grid. Tally any missed sessions caused by provider vacancies, assemblies, or scheduling conflicts to calculate exact compensatory education hours owed.\n**Chapter 6 — Assistive Technology 30-Day Documented Trial:** Request a structured 30-day assistive technology trial pairing text-to-speech (for grade-level informational passages) with speech-to-text drafting tools. Require weekly fidelity data showing how often the tools were offered, used, and whether comprehension and written output improved.\n**Chapter 7 — Parent Concerns & Student Vision Statement:** Review and approve your polished Parent Concerns letter so the IEP team enters it verbatim into the official Present Levels of Academic Achievement and Functional Performance (PLAAFP). Highlight your child's strengths, learning profile, home-to-school observations, and non-negotiable priorities.\n**Chapter 8 — Prior Written Notice (PWN) Protection Protocol:** Prepare a targeted list of every placement, service-minute, evaluation, and accommodation proposal so that any district refusal or counter-proposal triggers a legally compliant PWN explaining the exact data relied upon and every alternative considered and rejected.\n**Chapter 9 — Classroom Observation & Work Sample Portfolio:** Assemble 6 to 8 dated classroom work samples showing the gap between unsupported independent work and scaffolded performance with accommodations. Include standardized reading screening graphs, report card narratives, and teacher email communications in chronological order.\n**Chapter 10 — Pre-IEP Strategy Rehearsal with Waypoint:** Join Byron Honea (Lead Special Education Advocate) 48 hours before the May 22nd conference to walk through our opening statement, finalize talking points for each agenda item, assign note-taking roles, and map out fallback negotiation paths if the district pushes back on service frequency.\n**Chapter 11 — Meeting Recording Notice & Agenda Lock:** Deliver written advance notice of our intent to audio-record the IEP meeting in accordance with district policy at least 72 hours beforehand. Send our prioritized parent agenda to the LEA representative so high-stakes items (reading intervention, accommodations matrix, and compensatory time) are addressed before time runs out.\n**Chapter 12 — Post-Meeting Compliance & 10-Day Review Window:** Do not sign consent on the spot if new language is introduced at the table. Take the finalized draft IEP and PWN home for a line-by-line review with Waypoint within 10 calendar days to verify every verbal agreement made in the room is accurately captured in writing.\n**Chapter 13 — Implementation Launch & 30-Day Check-In:** Once the finalized IEP takes effect, confirm that every general education teacher, paraprofessional, and related service provider receives a signed copy of the accommodations snapshot. Schedule a 30-day implementation check-in to confirm services are running smoothly from day one.",
    whoHasBall:
      "The school has the next move.\n**School/District:** Send three dates for the IEP meeting.\n**Waypoint:** Once the dates arrive, we'll check availability and follow up with you.",
    lastMeetingSummary:
      "Moderate to High.\n**Compliance Watch:** School district delaying Assistive Technology assessment response past the statutory 30-day timeline.\n**Waypoint:** Preparing written PWN follow-up if no written response arrives this week.",
    nextMeetingDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const { data: studentCompass, isLoading: loadingStudent } =
    trpc.portal.getStudentCompass.useQuery(
      { caseId: caseId! },
      { enabled: !!caseId && !isAdminView }
    );

  const { data: adminCompass, isLoading: loadingAdmin } = trpc.caseCompass.get.useQuery(
    { caseId: caseId! },
    { enabled: !!caseId && isAdminView }
  );

  const { data: myCompass, isLoading: loadingMy } = trpc.caseCompass.myCompass.useQuery(
    undefined,
    { enabled: !caseId }
  );

  const rawCompass = caseId ? (isAdminView ? adminCompass : studentCompass) : myCompass;
  const isLoading = caseId ? (isAdminView ? loadingAdmin : loadingStudent) : loadingMy;
  const compass = rawCompass || DEFAULT_DEMO_COMPASS;
  const isSampleCase = !rawCompass;

  const resolvedStudentId =
    (compass as any)?.studentId ||
    (caseId?.startsWith("CASE-") ? Number(caseId.replace("CASE-", "")) : undefined);
  const { data: transcriptsData } = trpc.caseCompass.getAvailableTranscripts.useQuery(
    { studentId: resolvedStudentId || 0 },
    { enabled: !!resolvedStudentId && isAdminView }
  );

  const activeSectionObj = useMemo(() => {
    return SECTIONS.find((s) => s.key === activeSection) || SECTIONS[0];
  }, [activeSection]);

  const scheduledSessions = useMemo(
    () => buildCompassSessionItems(upcomingAppointments, compass?.nextMeetingDate, customSessionLinks),
    [upcomingAppointments, compass?.nextMeetingDate, customSessionLinks]
  );
  const isSessionCardsView = activeSection === "nextMeeting";

  const needleTargetObj = useMemo(() => {
    const targetKey = hoveredSection ?? activeSection;
    return SECTIONS.find((s) => s.key === targetKey) || SECTIONS[0];
  }, [hoveredSection, activeSection]);

  // Cumulative shortest-path needle angle so sweeping across North (330° <-> 31°) never spins the long way
  const [needleDeg, setNeedleDeg] = useState<number>(activeSectionObj.angle);
  useEffect(() => {
    setNeedleDeg((prev) => {
      const delta = ((((needleTargetObj.angle - prev) % 360) + 540) % 360) - 180;
      return prev + delta;
    });
  }, [needleTargetObj.angle]);

  const getSectionValue = (key: SectionKey) => {
    if (!compass) return "";
    switch (key) {
      case "currentStatus":
        return compass.currentStatus || "";
      case "nextStep":
        return compass.nextStep || "";
      case "nextMeeting": {
        const formatLongDate = (d: Date) =>
          d.toLocaleDateString("en-US", {
            month: "long",
            day: "numeric",
            year: "numeric",
          });
        const formatTime = (d: Date) =>
          d.toLocaleTimeString("en-US", {
            hour: "numeric",
            minute: "2-digit",
          });

        const validAppts = (upcomingAppointments || [])
          .filter((a) => a && (a.startTime || a.dateStr))
          .sort((a, b) => {
            const ta = a.startTime ? new Date(a.startTime).getTime() : Number.MAX_SAFE_INTEGER;
            const tb = b.startTime ? new Date(b.startTime).getTime() : Number.MAX_SAFE_INTEGER;
            return ta - tb;
          });

        const nowMs = Date.now() - 2 * 60 * 60 * 1000;
        const futureAppts = validAppts.filter(
          (a) => !a.startTime || new Date(a.startTime).getTime() >= nowMs
        );
        const orderedAppts = futureAppts.length > 0 ? futureAppts : validAppts;

        if (orderedAppts.length > 0) {
          const primary = orderedAppts[0];
          const primaryDt = primary.startTime ? new Date(primary.startTime) : null;
          const validDt = primaryDt && !Number.isNaN(primaryDt.getTime()) ? primaryDt : null;
          const dateHeadline = validDt
            ? formatLongDate(validDt)
            : primary.dateStr?.split("•")[0]?.trim() || "Upcoming Meeting";
          const timeSuffix = validDt
            ? formatTime(validDt)
            : primary.dateStr?.split("•")[1]?.trim() || "";
          const locSuffix = primary.location ? ` — ${primary.location}` : "";
          const lines = [
            dateHeadline,
            `**${primary.title || "Annual IEP Meeting"}:** ${timeSuffix || "Time TBD"}${locSuffix}`,
          ];

          if (orderedAppts.length > 1) {
            const second = orderedAppts[1];
            const secDt = second.startTime ? new Date(second.startTime) : null;
            const secDate =
              secDt && !Number.isNaN(secDt.getTime())
                ? secDt.toLocaleDateString("en-US", { month: "short", day: "numeric" })
                : second.dateStr || "Scheduled";
            lines.push(`**Also Upcoming:** ${second.title || "Strategy Check-In"} on ${secDate}.`);
          } else if (upcomingDeadline?.title) {
            const dueDt = upcomingDeadline.dueDate ? new Date(upcomingDeadline.dueDate) : null;
            const dueTxt =
              dueDt && !Number.isNaN(dueDt.getTime())
                ? `Due ${dueDt.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`
                : "Upcoming";
            lines.push(`**Key Deadline:** ${upcomingDeadline.title} (${dueTxt}).`);
          } else {
            lines.push(
              `**Waypoint:** We'll confirm your pre-meeting strategy prep and join link ahead of the session.`
            );
          }
          return lines.join("\n");
        }

        if (compass.nextMeetingDate) {
          const dt = new Date(compass.nextMeetingDate);
          if (!Number.isNaN(dt.getTime())) {
            const hasTime = dt.getHours() !== 0 || dt.getMinutes() !== 0;
            const lines = [
              formatLongDate(dt),
              `**Annual IEP & Strategy Session:** ${hasTime ? formatTime(dt) : "Time to be confirmed"} with your Waypoint Advocate.`,
            ];
            if (upcomingDeadline?.title) {
              const dueDt = upcomingDeadline.dueDate ? new Date(upcomingDeadline.dueDate) : null;
              const dueTxt =
                dueDt && !Number.isNaN(dueDt.getTime())
                  ? `Due ${dueDt.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`
                  : "Upcoming";
              lines.push(`**Upcoming Deadline:** ${upcomingDeadline.title} (${dueTxt}).`);
            } else {
              lines.push(
                `**Upcoming Dates:** Pre-IEP document review & written agenda lock 48 hours prior.`
              );
            }
            return lines.join("\n");
          }
        }

        return "No meeting scheduled yet.\n**Upcoming Dates:** Waiting on proposed IEP meeting dates from the school district.\n**Waypoint:** As soon as dates arrive, your next meeting and statutory deadlines will appear here.";
      }
      case "whoHasBall":
        return compass.whoHasBall || "";
      case "lastUpdated": {
        if (!compass.updatedAt) return "";
        const dt = new Date(compass.updatedAt);
        if (Number.isNaN(dt.getTime())) return "";
        const datePart = dt.toLocaleDateString("en-US", {
          month: "long",
          day: "numeric",
          year: "numeric",
        });
        const timePart = dt.toLocaleTimeString("en-US", {
          hour: "numeric",
          minute: "2-digit",
        });
        return `${datePart} at ${timePart}`;
      }
      case "ideaRiskLevel":
        return (compass as any).ideaRiskLevel || compass.lastMeetingSummary || "Moderate";
      default:
        return "";
    }
  };

  const savedSectionValue = getSectionValue(activeSectionObj.key);
  const displayValue =
    liveTextOverrides[activeSectionObj.key] !== undefined
      ? liveTextOverrides[activeSectionObj.key]!
      : savedSectionValue;
  const { headline, bodyLines } = splitCompassReadout(activeSectionObj.key, displayValue);
  const bodySignature = bodyLines.join("\n");

  const handleSaveLiveText = () => {
    const targetCaseId = caseId || (compass as any)?.caseId;
    if (!targetCaseId || targetCaseId === "demo-case") {
      toast.success("Updated live preview text");
      return;
    }
    const nextCurrentStatus =
      liveTextOverrides.currentStatus !== undefined
        ? liveTextOverrides.currentStatus
        : compass.currentStatus || "";
    const nextNextStep =
      liveTextOverrides.nextStep !== undefined
        ? liveTextOverrides.nextStep
        : compass.nextStep || "";
    const nextWhoHasBall =
      liveTextOverrides.whoHasBall !== undefined
        ? liveTextOverrides.whoHasBall
        : compass.whoHasBall || "";
    const nextIdeaRiskLevel =
      liveTextOverrides.ideaRiskLevel !== undefined
        ? liveTextOverrides.ideaRiskLevel
        : (compass as any).ideaRiskLevel || compass.lastMeetingSummary || "Moderate";

    saveCompassMutation.mutate({
      caseId: targetCaseId,
      studentId: resolvedStudentId,
      currentStatus: nextCurrentStatus,
      nextStep: nextNextStep,
      whoHasBall: nextWhoHasBall,
      ideaRiskLevel: nextIdeaRiskLevel,
    });
  };

  // 3-Tier Automatic Optical Routing:
  // 1) Fits above locked 3 o'clock beam (83px drop) -> 3 o'clock exit (compact 1160x540 card)
  // 2) Extends below 3 o'clock line, fits above locked 5 o'clock max low (92px drop) -> 5 o'clock exit (1160x540 card)
  // 3) Extends below 5 o'clock max low -> 7 o'clock exit: ENTIRE card extends down to hold all text
  //    (Column 2 beside compass -> full-width Column 1 under compass), and the right-side pulsing optical
  //    scrollbar highlights & tracks scrolling down the entire card inside the viewport!
  const desktopThreeY = polarPoint(310, 286, 192 * 0.943, EAST_PORT_ANGLE).y + THREE_OCLOCK_DROP;
  const desktopFiveY = polarPoint(310, 286, 192 * 0.943, FIVE_PORT_ANGLE).y + FIVE_OCLOCK_DROP;
  const desktopSevenY = stageSvgH - SEVEN_BOTTOM_MARGIN;

  const syncCardScrollMetrics = () => {
    const stageEl = desktopStageRef.current;
    if (!stageEl || desktopExitMode !== "7oclock") {
      scrollBoundsRef.current = null;
      elevatorLatchedRef.current = false;
      setScrollState((prev) =>
        !prev.canScroll && !prev.elevatorVisible
          ? prev
          : { canScroll: false, thumbPct: 100, topPct: 0, progress: 0, elevatorVisible: false }
      );
      return;
    }

    const scroller = getScrollParent(stageEl);
    const cardRect = stageEl.getBoundingClientRect();
    const isWin = scroller === window;
    const viewTop = isWin ? 0 : (scroller as HTMLElement).getBoundingClientRect().top;
    const viewH = isWin ? window.innerHeight : (scroller as HTMLElement).clientHeight;
    const curScroll = isWin ? window.scrollY : (scroller as HTMLElement).scrollTop;
    const totalScrollMax = isWin
      ? Math.max(0, document.documentElement.scrollHeight - window.innerHeight)
      : Math.max(0, (scroller as HTMLElement).scrollHeight - (scroller as HTMLElement).clientHeight);

    const cardTopInScroll = curScroll + (cardRect.top - viewTop);
    const scrollMin = Math.max(0, Math.min(totalScrollMax, cardTopInScroll - 16));
    const desiredScrollMax = cardTopInScroll + cardRect.height - viewH + 28;
    const scrollMax = Math.max(scrollMin, Math.min(totalScrollMax, desiredScrollMax));
    const maxScroll = Math.max(0, scrollMax - scrollMin);
    const canScroll = maxScroll > 24 && cardRect.height > viewH * 0.85;

    scrollBoundsRef.current = { scroller, scrollMin, maxScroll };

    const progress = canScroll ? Math.max(0, Math.min(1, (curScroll - scrollMin) / maxScroll)) : 0;
    const estRailH = Math.max(1, cardRect.height * 0.9);
    const idealThumbPx = Math.min(210, Math.max(96, viewH * 0.26));
    const thumbPct = canScroll
      ? Math.max(8, Math.min(36, (idealThumbPx / estRailH) * 100))
      : 100;
    const topPct = canScroll ? progress * (100 - thumbPct) : 0;

    // Latch elevator buttons ON as soon as the 7 o'clock bottom horizontal bar enters view,
    // keep them following smoothly as the user travels upward, and fade them away upon reaching the top!
    const bottomBarScreenY = cardRect.bottom - (SEVEN_BOTTOM_MARGIN / stageSvgH) * cardRect.height;
    const bottomBarInView =
      canScroll && bottomBarScreenY <= viewTop + viewH + 10 && bottomBarScreenY >= viewTop;
    if (bottomBarInView) {
      elevatorLatchedRef.current = true;
    } else if (!canScroll || curScroll <= scrollMin + 28) {
      elevatorLatchedRef.current = false;
    }

    const elevatorVisible = canScroll && elevatorLatchedRef.current;

    setScrollState((prev) =>
      prev.canScroll === canScroll &&
      prev.elevatorVisible === elevatorVisible &&
      Math.abs(prev.progress - progress) < 0.005 &&
      Math.abs(prev.thumbPct - thumbPct) < 0.3 &&
      Math.abs(prev.topPct - topPct) < 0.3
        ? prev
        : { canScroll, thumbPct, topPct, progress, elevatorVisible }
    );
  };

  // Pass 1: Measure pure Column 2 text height from the invisible Column 2 mirror to decide 3oc / 5oc / 7oc
  // and compute exact Column 2 -> under-compass Column 1 split point for 7oclock.
  // When Next meeting is active, measure the stacked Admiralty session cards for the cyan manifold bus!
  useLayoutEffect(() => {
    const evaluateBeamSlot = () => {
      const stageEl = desktopStageRef.current;
      if (!stageEl) return;
      const stageW = stageEl.clientWidth;
      if (stageW <= 0) return;

      if (activeSectionObj.key === "nextMeeting") {
        setDesktopExitMode((prev) => (prev === "3oclock" ? prev : "3oclock"));
        setSevenSplit((prev) =>
          prev.topLines.length === 0 && prev.bottomLines.length === 0 ? prev : { topLines: [], bottomLines: [] }
        );
        const stackEl = sessionCardsStackRef.current;
        if (!stackEl) {
          setStageSvgH((prev) => (prev === BASE_STAGE_H ? prev : BASE_STAGE_H));
          return;
        }
        const stageRect = stageEl.getBoundingClientRect();
        const svgPerPx = 1160 / stageRect.width;
        const headingEl = stackEl.querySelector<HTMLElement>("[data-compass-sessions-heading]");
        const listEl = stackEl.querySelector<HTMLElement>("[data-compass-sessions-list]");
        const headingRect = headingEl?.getBoundingClientRect();
        const listRect = listEl?.getBoundingClientRect();
        const headingSvgH = headingRect && listRect
          ? Math.max(0, (listRect.top - headingRect.top) * svgPerPx)
          : 44;
        const listSvgH = listRect ? listRect.height * svgPerPx : 88;

        // Symmetrically center 1, 2, or 3 cards right around the East (3:00) port Y=286!
        // For 4+ cards, clamp safely at top=98 below the gilded title and extend stage smoothly downward.
        const nextTopSvg = Math.max(98, 286 - listSvgH / 2 - headingSvgH);
        setSessionsTopSvg((prev) => (Math.abs(prev - nextTopSvg) <= 0.5 ? prev : nextTopSvg));

        const neededH = Math.max(BASE_STAGE_H, Math.ceil(nextTopSvg + headingSvgH + listSvgH + 56));
        setStageSvgH((prev) => (Math.abs(prev - neededH) <= 2 ? prev : neededH));

        const cardEls = Array.from(stackEl.querySelectorAll<HTMLElement>("[data-compass-session-idx]"));
        const listOriginTop = listRect ? listRect.top : stackEl.getBoundingClientRect().top;
        const nextTargets = cardEls.map((el) => {
          const r = el.getBoundingClientRect();
          // Plug directly into the measured cyan square center inside compass-session-card-plate.png (x=1.06%, y=52.13%)
          const cardPortOffsetInList = (r.top + r.height * 0.5213 - listOriginTop) * svgPerPx;
          return {
            x: (r.left - stageRect.left + r.width * 0.0106) * svgPerPx,
            y: nextTopSvg + headingSvgH + cardPortOffsetInList,
          };
        });
        setSessionBranchTargets((prev) => {
          if (
            prev.length === nextTargets.length &&
            prev.every(
              (p, idx) =>
                Math.abs(p.x - nextTargets[idx].x) < 0.8 && Math.abs(p.y - nextTargets[idx].y) < 0.8
            )
          ) {
            return prev;
          }
          return nextTargets;
        });
        return;
      }

      const mirrorEl = col2MirrorRef.current;
      if (!mirrorEl) return;

      const baseStageH = stageW * (BASE_STAGE_H / 1160);
      const maxThreeOclockPx = baseStageH * ((desktopThreeY - BEAM_CLEARANCE_Y) / BASE_STAGE_H - 0.155) - 8;
      const maxFiveOclockPx = baseStageH * ((desktopFiveY - BEAM_CLEARANCE_Y) / BASE_STAGE_H - 0.155) - 8;
      const naturalCol2Px = mirrorEl.offsetHeight;

      const nextMode: ExitPortMode =
        naturalCol2Px <= maxThreeOclockPx
          ? "3oclock"
          : naturalCol2Px <= maxFiveOclockPx
            ? "5oclock"
            : "7oclock";

      setDesktopExitMode((prev) => (prev === nextMode ? prev : nextMode));

      if (nextMode !== "7oclock") {
        setStageSvgH((prev) => (prev === BASE_STAGE_H ? prev : BASE_STAGE_H));
        setSevenSplit((prev) =>
          prev.topLines.length === 0 && prev.bottomLines.length === 0 ? prev : { topLines: [], bottomLines: [] }
        );
        return;
      }

      // Compute exact Column 2 -> Column 1 (under-compass) continuation split!
      const col2MaxPx = baseStageH * ((COL2_FLOOR_Y - READOUT_TOP_Y) / BASE_STAGE_H);
      const paraEls = Array.from(mirrorEl.querySelectorAll<HTMLElement>("[data-compass-para]"));
      let splitIdx = bodyLines.length;
      for (let i = 0; i < paraEls.length; i++) {
        const p = paraEls[i];
        if (p.offsetTop + p.offsetHeight > col2MaxPx) {
          splitIdx = i;
          break;
        }
      }

      let topLines: string[];
      let bottomLines: string[];
      if (splitIdx === 0 && bodyLines.length > 0 && paraEls[0]) {
        const firstP = paraEls[0];
        const remainingPx = col2MaxPx - firstP.offsetTop;
        if (remainingPx >= 52 && firstP.offsetHeight > 0) {
          const split = splitLongParagraphForCol2(bodyLines[0], (remainingPx - 8) / firstP.offsetHeight);
          if (split) {
            topLines = [split.topPart];
            bottomLines = [split.bottomPart, ...bodyLines.slice(1)];
          } else {
            topLines = [];
            bottomLines = bodyLines;
          }
        } else {
          topLines = [];
          bottomLines = bodyLines;
        }
      } else {
        topLines = bodyLines.slice(0, splitIdx);
        bottomLines = bodyLines.slice(splitIdx);
      }

      setSevenSplit((prev) => {
        if (
          prev.topLines.length === topLines.length &&
          prev.bottomLines.length === bottomLines.length &&
          prev.topLines.every((l, idx) => l === topLines[idx]) &&
          prev.bottomLines.every((l, idx) => l === bottomLines[idx])
        ) {
          return prev;
        }
        return { topLines, bottomLines };
      });
    };

    evaluateBeamSlot();
    const raf = requestAnimationFrame(evaluateBeamSlot);

    const stageEl = desktopStageRef.current;
    const stackEl = sessionCardsStackRef.current;
    if (!stageEl || typeof ResizeObserver === "undefined") {
      return () => cancelAnimationFrame(raf);
    }
    const ro = new ResizeObserver(evaluateBeamSlot);
    ro.observe(stageEl);
    if (stackEl) ro.observe(stackEl);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [activeSectionObj.key, headline, bodySignature, scheduledSessions, isLoading, desktopThreeY, desktopFiveY]);

  // Pass 2: When in 7 o'clock mode, dynamically extend the ENTIRE card height so all under-compass text
  // renders cleanly inside the 7 o'clock optical frame (no clipped inner scrollbox!).
  useLayoutEffect(() => {
    if (desktopExitMode !== "7oclock") return;
    const stageEl = desktopStageRef.current;
    const lowerEl = lowerContentRef.current;
    if (!stageEl || !lowerEl) return;
    const stageW = stageEl.clientWidth;
    if (stageW <= 0) return;

    const stageScale = stageW / 1160;
    const lowerSvgH = lowerEl.offsetHeight / stageScale;
    const neededSvgH = Math.ceil(LOWER_BAY_TOP_Y + lowerSvgH + 46);
    const clampedSvgH = Math.max(SEVEN_MIN_STAGE_H, Math.min(SEVEN_MAX_STAGE_H, neededSvgH));
    setStageSvgH((prev) => (Math.abs(prev - clampedSvgH) <= 2 ? prev : clampedSvgH));
    const raf = requestAnimationFrame(syncCardScrollMetrics);
    return () => cancelAnimationFrame(raf);
  }, [desktopExitMode, sevenSplit, activeSectionObj.key, scrollState.canScroll, isLoading]);

  // Listen to the portal page scroll container so the full-card right-side optical scrollbar & elevator buttons track live!
  useEffect(() => {
    const stageEl = desktopStageRef.current;
    if (!stageEl) return;
    elevatorLatchedRef.current = false;
    const scroller = getScrollParent(stageEl);
    const onScroll = () => syncCardScrollMetrics();
    const onResize = () => syncCardScrollMetrics();
    const cancelRide = () => {
      if (elevatorRideRafRef.current !== null) {
        cancelAnimationFrame(elevatorRideRafRef.current);
        elevatorRideRafRef.current = null;
        setIsElevatorRiding(false);
      }
    };

    scroller.addEventListener("scroll", onScroll, { passive: true });
    scroller.addEventListener("wheel", cancelRide, { passive: true });
    scroller.addEventListener("touchstart", cancelRide, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });
    const raf = requestAnimationFrame(syncCardScrollMetrics);

    return () => {
      cancelAnimationFrame(raf);
      cancelRide();
      scroller.removeEventListener("scroll", onScroll);
      scroller.removeEventListener("wheel", cancelRide);
      scroller.removeEventListener("touchstart", cancelRide);
      window.removeEventListener("resize", onResize);
    };
  }, [activeSectionObj.key, desktopExitMode, stageSvgH, isLoading]);

  // Phase-lock the elevator button's tiny beam-arrival shimmer to the exact 0.00ms clock of .cc-optical-pulse
  useEffect(() => {
    if (desktopExitMode !== "7oclock" || !scrollState.canScroll) return;
    const syncPhase = () => {
      const stageEl = desktopStageRef.current;
      if (!stageEl) return;
      const pulseEl = stageEl.querySelector<SVGPathElement>('[data-optical-pulse="cc-desk"]');
      const pulseAnim = pulseEl?.getAnimations?.()[0];
      if (!pulseAnim || pulseAnim.startTime === null) return;
      [elevatorEdgeGlintRef.current, elevatorShimmerRef.current].forEach((el) => {
        const anim = el?.getAnimations?.()[0];
        if (anim && anim.startTime !== pulseAnim.startTime) {
          anim.startTime = pulseAnim.startTime;
        }
      });
    };
    const raf = requestAnimationFrame(syncPhase);
    const t = window.setTimeout(syncPhase, 60);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(t);
    };
  }, [activeSectionObj.key, desktopExitMode, scrollState.canScroll, scrollState.elevatorVisible, isLoading]);

  if (isLoading) {
    return (
      <Card className="rounded-2xl border border-[#C5A059]/30 bg-[#051224] p-8 shadow-xl animate-pulse min-h-[440px]">
        <div className="h-8 w-56 rounded bg-white/10 mb-6" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
          <div className="h-72 w-72 mx-auto rounded-full bg-white/10" />
          <div className="space-y-4">
            <div className="h-10 w-3/4 rounded bg-white/10" />
            <div className="h-5 w-full rounded bg-white/10" />
            <div className="h-5 w-5/6 rounded bg-white/10" />
          </div>
        </div>
      </Card>
    );
  }

  const activeBeamY =
    desktopExitMode === "7oclock"
      ? desktopSevenY
      : desktopExitMode === "5oclock"
        ? desktopFiveY
        : desktopThreeY;
  const readoutTopPct = (READOUT_TOP_Y / stageSvgH) * 100;
  const readoutBottomPct = Math.max(2, Math.min(55, 100 - ((activeBeamY - BEAM_CLEARANCE_Y) / stageSvgH) * 100));
  const col2SevenBottomPct = 100 - (COL2_FLOOR_Y / stageSvgH) * 100;
  const lowerBayTopPct = (LOWER_BAY_TOP_Y / stageSvgH) * 100;
  const lowerBayBottomPct = ((SEVEN_BOTTOM_MARGIN + 14) / stageSvgH) * 100;
  const cardScrollRailBottomPct = ((SEVEN_BOTTOM_MARGIN + 10) / stageSvgH) * 100;

  // Interactive full-card right-side optical scrollbar & measured elevator ride handlers
  const scrollPageToProgress = (progress: number, smooth = false, lockElevatorLamp = false) => {
    const bounds = scrollBoundsRef.current;
    if (!bounds || bounds.maxScroll <= 0) return;
    if (elevatorRideRafRef.current !== null) {
      cancelAnimationFrame(elevatorRideRafRef.current);
      elevatorRideRafRef.current = null;
    }
    const clamped = Math.max(0, Math.min(1, progress));
    const targetTop = bounds.scrollMin + clamped * bounds.maxScroll;
    if (!smooth) {
      setIsElevatorRiding(false);
      if (bounds.scroller === window) {
        window.scrollTo({ top: targetTop, behavior: "auto" });
      } else {
        (bounds.scroller as HTMLElement).scrollTop = targetTop;
      }
      return;
    }

    // Smooth, measured elevator glide (cubic ease-in-out — never an abrupt jump!)
    const startTop =
      bounds.scroller === window ? window.scrollY : (bounds.scroller as HTMLElement).scrollTop;
    const delta = targetTop - startTop;
    if (Math.abs(delta) < 2) {
      setIsElevatorRiding(false);
      return;
    }
    if (lockElevatorLamp) setIsElevatorRiding(true);
    const durationMs = Math.max(750, Math.min(1450, Math.abs(delta) * 1.05));
    const t0 = performance.now();

    const step = (now: number) => {
      const elapsed = now - t0;
      const t = Math.min(1, elapsed / durationMs);
      const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      const nextTop = startTop + delta * eased;
      if (bounds.scroller === window) {
        window.scrollTo(0, nextTop);
      } else {
        (bounds.scroller as HTMLElement).scrollTop = nextTop;
      }
      syncCardScrollMetrics();
      if (t < 1) {
        elevatorRideRafRef.current = requestAnimationFrame(step);
      } else {
        elevatorRideRafRef.current = null;
        setIsElevatorRiding(false);
      }
    };
    elevatorRideRafRef.current = requestAnimationFrame(step);
  };

  const handleScrollTrackClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const track = scrollTrackRef.current;
    if (!track || e.target !== track) return;
    const rect = track.getBoundingClientRect();
    const clickRatio = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    scrollPageToProgress(clickRatio, true);
  };

  const handleScrollThumbPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const track = scrollTrackRef.current;
    const bounds = scrollBoundsRef.current;
    if (!track || !bounds || bounds.maxScroll <= 0) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const trackRect = track.getBoundingClientRect();
    const thumbPx = (scrollState.thumbPct / 100) * trackRect.height;
    const curScroll =
      bounds.scroller === window ? window.scrollY : (bounds.scroller as HTMLElement).scrollTop;
    const startProgress = Math.max(0, Math.min(1, (curScroll - bounds.scrollMin) / bounds.maxScroll));
    dragThumbRef.current = {
      startClientY: e.clientY,
      startProgress,
      trackTravel: Math.max(1, trackRect.height - thumbPx),
    };
  };

  const handleScrollThumbPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const sess = dragThumbRef.current;
    if (!sess) return;
    const deltaY = e.clientY - sess.startClientY;
    scrollPageToProgress(sess.startProgress + deltaY / sess.trackTravel, false);
    syncCardScrollMetrics();
  };

  const handleScrollThumbPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragThumbRef.current) return;
    dragThumbRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const bgOverlayAlpha = Math.min(0.86, Math.max(0.30, (bgSettings.bgOpacity ?? 52) / 100));

  /**
   * Renders the photorealistic studio-lit 6-sector compass housing PNG + exact wedge glow overlays
   * + animated optical light racing from the active outer square port around the recessed groove
   * into the East (3 o'clock) square port & across the nautical background graphic
   * + photorealistic 3D solid antique-brass rotating needle + all 6 always-visible sector labels!
   */
  const renderPhotorealisticCompass = (
    centerX: number,
    centerY: number,
    R: number,
    includeLeader: boolean,
    idPrefix: string,
    exitPortMode: ExitPortMode = "3oclock"
  ) => {
    // Exact measured ratios from 6-sector compass-housing-blank.png
    const rInner = R * 0.159;
    const rOuter = R * 0.695;
    const rGroove = R * 0.897;
    const rPort = R * 0.943;
    const labelDist = R * 0.458;
    const needleHalf = R * 0.715;

    const exitAngle = getExitPortAngle(exitPortMode);
    const isDirectExit = Math.abs(activeSectionObj.angle - exitAngle) < 1;
    const startPort = polarPoint(centerX, centerY, rPort, activeSectionObj.angle);
    const exitPort = polarPoint(centerX, centerY, rPort, exitAngle);
    const opticalPathD = buildGrooveAndLeaderPath(
      centerX,
      centerY,
      R,
      rGroove,
      rPort,
      activeSectionObj.angle,
      exitPortMode,
      includeLeader,
      desktopSevenY
    );
    const glintCx = includeLeader
      ? exitPortMode === "7oclock"
        ? exitPort.x + 19 * Math.cos(SEVEN_RAD)
        : exitPortMode === "5oclock"
          ? exitPort.x + 19 * Math.cos(FIVE_RAD)
          : centerX + R * 1.03
      : centerX + R * 0.98;
    const glintCy = includeLeader
      ? exitPortMode === "7oclock"
        ? exitPort.y + 19 * Math.sin(SEVEN_RAD)
        : exitPortMode === "5oclock"
          ? exitPort.y + 19 * Math.sin(FIVE_RAD)
          : exitPort.y
      : exitPort.y;

    return (
      <>
        <defs>
          <radialGradient id={`${idPrefix}-ocean-bloom`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={activeSectionObj.colorHex} stopOpacity="0.52" />
            <stop offset="48%" stopColor={activeSectionObj.colorHex} stopOpacity="0.20" />
            <stop offset="100%" stopColor={activeSectionObj.colorHex} stopOpacity="0" />
          </radialGradient>

          <filter id={`${idPrefix}-housing-shadow`} x="-22%" y="-22%" width="144%" height="144%">
            <feDropShadow dx="0" dy="10" stdDeviation="12" floodColor="#00040E" floodOpacity="0.88" />
          </filter>

          <filter
            id={`${idPrefix}-neon-glow`}
            filterUnits="userSpaceOnUse"
            x="-120"
            y="-120"
            width={includeLeader ? 1400 : 640}
            height={includeLeader ? stageSvgH + 240 : 640}
          >
            <feGaussianBlur stdDeviation="3.2" result="wideBlur" />
            <feGaussianBlur stdDeviation="1.3" result="tightBlur" />
            <feMerge>
              <feMergeNode in="wideBlur" />
              <feMergeNode in="tightBlur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>

          <filter id={`${idPrefix}-needle-shadow`} x="-30%" y="-30%" width="160%" height="160%">
            <feDropShadow dx="0" dy="4" stdDeviation="4" floodColor="#000000" floodOpacity="0.72" />
          </filter>
        </defs>

        {/* Soft glint of light at the active exit port: turns off cleanly and ignites on (never slides) */}
        <ellipse
          key={`${idPrefix}-glint-${activeSection}-${exitPortMode}`}
          cx={glintCx}
          cy={glintCy}
          rx={includeLeader ? R * 0.34 : R * 0.24}
          ry={includeLeader ? R * 0.22 : R * 0.18}
          fill={`url(#${idPrefix}-ocean-bloom)`}
          className="pointer-events-none cc-glint-ignite"
        />

        {/* 1. REAL STUDIO-LIT PHOTOREALISTIC GUNMETAL & ANTIQUE-BRASS COMPASS HOUSING */}
        <image
          href="/images/case-compass/compass-housing-blank.png?v=6"
          x={centerX - R}
          y={centerY - R}
          width={R * 2}
          height={R * 2}
          preserveAspectRatio="xMidYMid meet"
          filter={`url(#${idPrefix}-housing-shadow)`}
          className="pointer-events-none select-none"
        />

        {/* 2. INTERACTIVE 6-SECTOR WEDGE GLOWS (Fitted flush between the 6 real photographed gold spokes!) */}
        <g>
          {SECTIONS.map((sec) => {
            const isActive = activeSection === sec.key;
            const isHovered = hoveredSection === sec.key;
            const pathStr = getSectorPath(
              centerX,
              centerY,
              rInner,
              rOuter,
              sec.startAngle,
              sec.endAngle
            );
            return (
              <path
                key={sec.key}
                d={pathStr}
                data-testid={`compass-sector-${sec.key}`}
                role="button"
                tabIndex={0}
                aria-label={sec.label}
                aria-pressed={isActive}
                fill={
                  isActive
                    ? sec.fillActive
                    : isHovered
                      ? sec.fillHover
                      : "rgba(0, 0, 0, 0)"
                }
                stroke={isActive ? sec.colorHex : "transparent"}
                strokeWidth={isActive ? "1.6" : "0"}
                className="cursor-pointer transition-all duration-200 ease-out outline-none"
                onClick={() => setActiveSection(sec.key)}
                onMouseEnter={() => setHoveredSection(sec.key)}
                onMouseLeave={() => setHoveredSection((prev) => (prev === sec.key ? null : prev))}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setActiveSection(sec.key);
                  }
                }}
              />
            );
          })}
        </g>

        {/* 3. ENERGIZED LIGHT BEAM FROM ACTIVE SQUARE PORT -> GROOVE -> OUTPUT SQUARE PORT -> BACKGROUND TRACE / SESSION MANIFOLD */}
        <g
          key={`${idPrefix}-beam-${activeSection}-${exitPortMode}-${isSessionCardsView ? sessionBranchTargets.length : 0}`}
          data-exit-port={exitPortMode}
          className="pointer-events-none"
        >
          {includeLeader && isSessionCardsView ? (
            (() => {
              const targets =
                sessionBranchTargets.length > 0
                  ? sessionBranchTargets
                  : scheduledSessions.length > 0
                    ? scheduledSessions.slice(0, 3).map((_, idx) => ({ x: 554, y: 204 + idx * 102 }))
                    : [{ x: 554, y: centerY }];
              const spineX = 524;
              return (
                <>
                  {targets.map((pt, idx) => {
                    const bp = buildSessionManifoldBranchPath(exitPort.x, exitPort.y, spineX, pt.x, pt.y);
                    return (
                      <g key={`sess-branch-${idx}`}>
                        <path
                          d={bp}
                          pathLength={100}
                          fill="none"
                          stroke={activeSectionObj.colorHex}
                          strokeWidth="4.4"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          opacity="0.42"
                          filter={`url(#${idPrefix}-neon-glow)`}
                          className="cc-optical-beam"
                        />
                        <path
                          d={bp}
                          pathLength={100}
                          fill="none"
                          stroke={activeSectionObj.colorHex}
                          strokeWidth="2.1"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          filter={`url(#${idPrefix}-neon-glow)`}
                          className="cc-optical-beam"
                        />
                        <path
                          d={bp}
                          pathLength={100}
                          fill="none"
                          stroke={activeSectionObj.coreHex}
                          strokeWidth="0.95"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          opacity="0.94"
                          className="cc-optical-beam"
                        />
                        <path
                          d={bp}
                          pathLength={100}
                          fill="none"
                          stroke="#FFFFFF"
                          strokeWidth="2.1"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          filter={`url(#${idPrefix}-neon-glow)`}
                          className="cc-optical-pulse"
                        />
                      </g>
                    );
                  })}
                </>
              );
            })()
          ) : (
            opticalPathD && (
              <>
                {/* Controlled neon aura seated crisply inside the recessed gunmetal groove */}
                <path
                  d={opticalPathD}
                  pathLength={100}
                  fill="none"
                  stroke={activeSectionObj.colorHex}
                  strokeWidth="4.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity="0.42"
                  filter={`url(#${idPrefix}-neon-glow)`}
                  className="cc-optical-beam"
                />
                {/* Razor-sharp colored optical fiber beam */}
                <path
                  d={opticalPathD}
                  pathLength={100}
                  fill="none"
                  stroke={activeSectionObj.colorHex}
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  filter={`url(#${idPrefix}-neon-glow)`}
                  className="cc-optical-beam"
                />
                {/* Bright hot inner fiber filament */}
                <path
                  d={opticalPathD}
                  pathLength={100}
                  fill="none"
                  stroke={activeSectionObj.coreHex}
                  strokeWidth="0.95"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity="0.92"
                  className="cc-optical-beam"
                />
                {/* Subtle continuous luminous pulse flowing around the energized circuit */}
                <path
                  d={opticalPathD}
                  pathLength={100}
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  filter={`url(#${idPrefix}-neon-glow)`}
                  data-optical-pulse={idPrefix}
                  className="cc-optical-pulse"
                />
              </>
            )
          )}

          {/* Glowing Square Emitter Node seated dead-center inside the active photographed square port! */}
          {!isDirectExit && (
            <g
              transform={`translate(${startPort.x}, ${startPort.y}) rotate(${activeSectionObj.angle})`}
              filter={`url(#${idPrefix}-neon-glow)`}
            >
              <rect
                x="-5.4"
                y="-5.4"
                width="10.8"
                height="10.8"
                rx="1.6"
                fill={activeSectionObj.colorHex}
              />
              <rect
                x="-2.8"
                y="-2.8"
                width="5.6"
                height="5.6"
                rx="0.9"
                fill={activeSectionObj.coreHex}
              />
            </g>
          )}

          {/* Glowing Square Output Port seated dead-center inside the active 3 o'clock or 5 o'clock square port! */}
          <g
            transform={`translate(${exitPort.x}, ${exitPort.y}) rotate(${exitAngle})`}
            filter={`url(#${idPrefix}-neon-glow)`}
          >
            <rect
              x="-5.6"
              y="-5.6"
              width="11.2"
              height="11.2"
              rx="1.6"
              fill={activeSectionObj.colorHex}
            />
            <rect
              x="-2.9"
              y="-2.9"
              width="5.8"
              height="5.8"
              rx="0.9"
              fill={activeSectionObj.coreHex}
            />
          </g>
        </g>

        {/* 4. REAL STUDIO-LIT 3D SOLID ANTIQUE-BRASS ROTATING NEEDLE (Tracks mouse hover; results lock on click) */}
        <g
          className="pointer-events-none"
          style={{
            transform: `rotate(${needleDeg}deg)`,
            transformOrigin: `${centerX}px ${centerY}px`,
            transition: "transform 520ms cubic-bezier(0.22, 1, 0.36, 1)",
          }}
        >
          <image
            href="/images/case-compass/compass-needle-3d.png"
            x={centerX - needleHalf}
            y={centerY - needleHalf}
            width={needleHalf * 2}
            height={needleHalf * 2}
            preserveAspectRatio="xMidYMid meet"
            filter={`url(#${idPrefix}-needle-shadow)`}
          />
        </g>

        {/* 5. ALL 6 ALWAYS-VISIBLE CRISP SECTOR LABELS (Layered cleanly on top for 100% legibility!) */}
        <g className="pointer-events-none select-none">
          {SECTIONS.map((sec) => {
            const isActive = activeSection === sec.key;
            const isHovered = hoveredSection === sec.key;
            const lblPt = polarPoint(centerX, centerY, labelDist, sec.angle);
            const lx = lblPt.x + sec.dx;
            const ly = lblPt.y + sec.dy;

            return (
              <text
                key={`lbl-${sec.key}`}
                x={lx}
                y={ly}
                textAnchor="middle"
                dominantBaseline="middle"
                fill={isActive ? "#FFFFFF" : isHovered ? "#FFF9E6" : "#F0E8D4"}
                opacity={isActive ? 1 : isHovered ? 0.98 : 0.94}
                fontSize={R * 0.066}
                fontWeight={isActive ? 700 : 600}
                style={{
                  fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
                  paintOrder: "stroke",
                  stroke: "rgba(3, 10, 22, 0.90)",
                  strokeWidth: "3.0px",
                  strokeLinejoin: "round",
                }}
              >
                {sec.shortLabel.map((word, wIdx, arr) => (
                  <tspan
                    key={word}
                    x={lx}
                    textAnchor="middle"
                    dy={
                      wIdx === 0
                        ? `${-((arr.length - 1) * (R * 0.040))}px`
                        : `${R * 0.080}px`
                    }
                  >
                    {word}
                  </tspan>
                ))}
              </text>
            );
          })}
        </g>
      </>
    );
  };

  // Immutable top-locked nautical painting overlay: ALWAYS maintains the exact same 1160/540 crop, scale,
  // position, and bottom fade whether the card is short (3/5 o'clock) or extended long (7 o'clock) —
  // ZERO shift, ZERO stretch, ZERO jump when switching sectors!
  const overlayOpacity = Math.min(0.88, Math.max(0.35, 1.18 - bgOverlayAlpha));
  const heroBgFadeMask =
    "linear-gradient(180deg, rgba(0,0,0,0.94) 0%, black 12%, black 80%, transparent 100%)";
  const seamlessOverlayStyle: React.CSSProperties = {
    backgroundImage: "url('/compass-bg.jpg')",
    backgroundPosition: `${bgSettings.xOffset}% ${bgSettings.yOffset}%`,
    backgroundSize: bgSettings.zoom <= 105 ? "cover" : `${bgSettings.zoom}%`,
    backgroundRepeat: "no-repeat",
    opacity: overlayOpacity,
    WebkitMaskImage: heroBgFadeMask,
    maskImage: heroBgFadeMask,
  };

  const boxedBgLayerStyle: React.CSSProperties = {
    backgroundImage: `radial-gradient(ellipse 64% 78% at 64% 48%, rgba(4, 15, 32, ${Math.min(
      0.82,
      bgOverlayAlpha + 0.14
    )}) 0%, rgba(4, 15, 32, ${bgOverlayAlpha}) 56%, rgba(2, 9, 20, ${Math.min(
      0.76,
      bgOverlayAlpha + 0.06
    )}) 100%), url('/compass-bg.jpg')`,
    backgroundPosition: `${bgSettings.xOffset}% ${bgSettings.yOffset}%`,
    backgroundSize: bgSettings.zoom <= 105 ? "cover" : `${bgSettings.zoom}%`,
    backgroundRepeat: "no-repeat",
    WebkitMaskImage: heroBgFadeMask,
    maskImage: heroBgFadeMask,
  };

  const HeroShell = seamlessPortal ? "div" : Card;
  const isApptBgTuned =
    apptBgTest.brightness !== 100 || apptBgTest.saturate !== 100 || apptBgTest.contrast !== 100;

  return (
    <div
      className="w-full"
      data-testid="portal-case-compass-card"
      data-appt-bg-mode={apptBgTest.variant}
      data-appt-bg-scope={apptBgTest.scope}
      data-appt-bg-tuned={isApptBgTuned ? "true" : "false"}
      style={
        {
          "--cc-appt-test-brightness": String((apptBgTest.brightness / 100).toFixed(2)),
          "--cc-appt-test-saturate": String((apptBgTest.saturate / 100).toFixed(2)),
          "--cc-appt-test-contrast": String((apptBgTest.contrast / 100).toFixed(2)),
        } as React.CSSProperties
      }
    >
      <HeroShell
        className={seamlessPortal ? "cc-hero-seamless" : "cc-hero-card p-0 gap-0"}
        style={seamlessPortal ? undefined : { backgroundColor: "#041020" }}
      >
        {/* Top-locked nautical painting overlay (fixed 1160/540 frame — never shifts, stretches, or jumps on long cards) */}
        {seamlessPortal ? (
          <div aria-hidden="true" className="cc-seamless-overlay" style={seamlessOverlayStyle} />
        ) : (
          <div aria-hidden="true" className="cc-boxed-bg-layer" style={boxedBgLayerStyle} />
        )}

        {/* ═══ DESKTOP UNIFIED PHOTOREALISTIC STAGE ═══ */}
        <div className={seamlessPortal ? "relative z-10 w-full max-w-[1480px] mx-auto" : "relative z-10 w-full"}>
        <div
          ref={desktopStageRef}
          className="cc-desktop-stage"
          style={{ aspectRatio: `1160 / ${stageSvgH}` }}
        >
          {/* Top Bar: Quiet Top-Left Page ID, Dead-Centered Gilded "Waypoint Case Compass" Lockup, Top-Right Controls */}
          <div className="absolute inset-x-0 top-0 z-20 px-6 lg:px-10 pt-3.5 lg:pt-4 pointer-events-none">
            <div className="relative flex items-start justify-between min-h-[54px]">
              {/* Left slot: Page ID badge (only renders when enabled; never shifts center title) */}
              <div className="flex items-center pt-1 pointer-events-auto">
                <PageIdBadge id="PG-023-CMP" name="Case Compass" />
              </div>

              {/* Dead-Center Gilded Admiralty Title Lockup */}
              <div className="absolute left-1/2 -translate-x-1/2 top-1 flex flex-col items-center text-center whitespace-nowrap">
                <div className="flex items-center gap-3">
                  <span aria-hidden="true" className="cc-title-flank-left hidden sm:block" />
                  <h2
                    data-testid="case-compass-heading"
                    className="cc-title-gilded text-[22px] sm:text-[26px] lg:text-[31px] font-semibold tracking-[0.1em] leading-none"
                  >
                    Waypoint Case Compass
                  </h2>
                  <span aria-hidden="true" className="cc-title-flank-right hidden sm:block" />
                </div>
              </div>

              {/* Right slot: Test Editor & Admin / Sample Controls */}
              <div className="flex items-center gap-2.5 pt-0.5 pointer-events-auto">
              <button
                type="button"
                data-testid="compass-appt-bg-test-btn"
                onClick={handleToggleApptBgTest}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all shadow-sm cursor-pointer border ${
                  isApptBgTestOpen || apptBgTest.variant === "new-blue"
                    ? "bg-gradient-to-r from-[#DFBE77] via-[#C5A059] to-[#9E7D3B] text-[#07162B] border-[#FFE394]/60 shadow-[0_3px_10px_rgba(0,0,0,0.75)]"
                    : "bg-[#08172E]/85 hover:bg-[#0D2345] text-[#F5D98E] border-[#C5A059]/45 hover:border-[#FFE394]/65"
                }`}
                title="Experiment with Current vs New Blue appointment box backgrounds"
              >
                <FlaskConical className="h-3.5 w-3.5" />
                <span>
                  {apptBgTest.variant === "new-blue" ? "Test Editor · New Blue" : "Test Editor"}
                </span>
              </button>

              {isSampleCase && !isAdminView && (
                <span className="text-xs lg:text-sm font-medium tracking-wide text-[#DDE6F4]/85">
                  Sample case
                </span>
              )}

              {canEditText && (
                <button
                  type="button"
                  data-testid="compass-edit-text-btn"
                  onClick={() => setIsEditingText((v) => !v)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all shadow-sm cursor-pointer border ${
                    isEditingText
                      ? "bg-gradient-to-r from-[#DFBE77] via-[#C5A059] to-[#9E7D3B] text-[#07162B] border-[#FFE394]/60 shadow-[0_3px_10px_rgba(0,0,0,0.75)]"
                      : "bg-[#08172E]/85 hover:bg-[#0D2345] text-[#F5D98E] border-[#C5A059]/45 hover:border-[#FFE394]/65"
                  }`}
                  title="Edit text on this Case Compass live"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span>{isEditingText ? "Close Editor" : "Edit Text"}</span>
                </button>
              )}

              {isAdminView && resolvedStudentId && (
                <button
                  type="button"
                  onClick={() => setShowSourcesModal(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#08172E]/80 hover:bg-[#0D2345] text-[#F5D98E] border border-[#C5A059]/40 transition-colors shadow-sm cursor-pointer"
                  title="View Connected Intake & Meeting Transcripts"
                >
                  <Sliders className="h-3.5 w-3.5 text-[#E5BD67]" />
                  <span>Settings &amp; Sources</span>
                  {transcriptsData && transcriptsData.totalAvailable > 0 && (
                    <span className="ml-0.5 px-1.5 py-0.2 rounded-full bg-[#C5A059]/25 text-[10px] text-[#FFF1C4] font-bold border border-[#C5A059]/40">
                      {transcriptsData.totalAvailable}
                    </span>
                  )}
                </button>
              )}

              {isAdminView && (
                <button
                  type="button"
                  onClick={() => setIsEditingBg((v) => !v)}
                  className="p-2 rounded-lg bg-[#08172E]/80 hover:bg-[#0D2345] border border-[#C5A059]/35 text-[#D8C7A5] hover:text-[#FFF4D4] transition-colors cursor-pointer"
                  title="Adjust background layout crop"
                  aria-label="Adjust background layout crop"
                >
                  <Settings className="h-4 w-4" />
                </button>
              )}
              </div>
            </div>
          </div>

          {/* Unified Full-Stage SVG: Photorealistic Grooved Compass + Continuous Optical Beam */}
          <svg
            viewBox={`0 0 1160 ${stageSvgH}`}
            preserveAspectRatio="xMidYMin meet"
            className="cc-desktop-svg"
            role="group"
            aria-label="Case Compass interactive 6-area dial"
          >
            {renderPhotorealisticCompass(310, 286, 192, true, "cc-desk", desktopExitMode)}
          </svg>

          {/* Invisible Column-2 Width Measurement Mirror (clipped to h-0 so it NEVER adds empty scroll space below the green bar!) */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-0 overflow-hidden"
          >
            <div
              ref={col2MirrorRef}
              className="invisible absolute left-[48.5%] right-[14.8%] top-0 pr-1"
            >
              <div className="mb-3.5 w-fit">
                <p className="cc-sessions-heading text-[25px] lg:text-[29px] font-bold tracking-[0.015em] leading-tight">
                  {activeSectionObj.label}
                </p>
                <span aria-hidden="true" className="cc-sessions-heading-rule" />
              </div>
              <h3
                className="text-3xl lg:text-[46px] font-bold leading-[1.08] tracking-tight mb-3.5"
                style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
              >
                {headline}
              </h3>
              {bodyLines.length > 0 && (
                <div className="space-y-2.5 text-sm lg:text-[17px] leading-snug pb-3">
                  {bodyLines.map((line, idx) => (
                    <p key={idx} data-compass-para={idx} className="m-0">
                      <RichLine value={line} />
                    </p>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Column 2 Readout: Admiralty Brass-Rimmed Scheduled Session Cards on Next meeting, Editorial Readout on other wedges */}
          {isSessionCardsView ? (
            <div
              ref={sessionCardsStackRef}
              key="nextMeeting-sessions"
              className="cc-readout-animate absolute left-[47.6%] right-[4.5%] z-20 flex flex-col"
              style={{ top: `${((sessionsTopSvg / stageSvgH) * 100).toFixed(3)}%` }}
              data-testid="compass-scheduled-sessions"
            >
              <div
                data-compass-sessions-heading
                className="mb-4 flex items-end justify-between gap-3"
              >
                <div className="w-fit min-w-0">
                  <h3 className="cc-sessions-heading text-[25px] lg:text-[29px] font-bold tracking-[0.015em] leading-tight">
                    {sessionsHeading}
                  </h3>
                  <span aria-hidden="true" className="cc-sessions-heading-rule" />
                </div>

                {onAddMeeting && (
                  <button
                    type="button"
                    data-testid="compass-add-meeting-btn"
                    onClick={onAddMeeting}
                    className="adm-add-meeting-btn shrink-0 mb-0.5 cursor-pointer"
                    title="Schedule a new appointment"
                  >
                    <Plus className="w-3.5 h-3.5 text-[#F5D27B] stroke-[2.6] shrink-0" />
                    <span>{addMeetingLabel}</span>
                  </button>
                )}
              </div>

              <div data-compass-sessions-list>
                {scheduledSessions.length > 0 ? (
                  <div className="space-y-3.5">
                    {scheduledSessions.map((item, idx) => (
                      <CompassScheduledSessionCard
                        key={item.id}
                        item={item}
                        index={idx}
                        glowHex={activeSectionObj.glowHex}
                        showLeftConnector
                        onSelect={(picked) => setSelectedSessionDetail(picked)}
                        onRequestLink={(picked) => setLinkEditSession(picked)}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="relative w-full">
                    <div
                      data-compass-session-idx={0}
                      className="adm-appt-card pl-7 pr-5 py-4 flex items-center justify-between gap-4"
                    >
                      <div className="min-w-0">
                        <h4
                          className="text-[20px] font-semibold text-[#FCF7EB] leading-snug"
                          style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                        >
                          No upcoming sessions yet
                        </h4>
                        <p className="text-[13px] text-[#C8D6E8]/85 mt-0.5">
                          Your Waypoint advocate will confirm your upcoming meetings here.
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div
              key={activeSectionObj.key}
              className={`cc-desktop-readout cc-readout-animate${desktopExitMode !== "3oclock" ? " cc-desktop-readout-extended" : ""}`}
              style={{
                top: `${readoutTopPct.toFixed(3)}%`,
                bottom: `${(desktopExitMode === "7oclock" ? col2SevenBottomPct : readoutBottomPct).toFixed(3)}%`,
              }}
              data-testid="compass-live-readout"
              data-beam-port={desktopExitMode}
            >
              <div className="flex-1 min-h-0 overflow-hidden pr-2">
                <div className="mb-3.5 w-fit">
                  <p className="cc-sessions-heading text-[25px] lg:text-[29px] font-bold tracking-[0.015em] leading-tight">
                    {activeSectionObj.label}
                  </p>
                  <span aria-hidden="true" className="cc-sessions-heading-rule" />
                </div>
                <h3
                  className="text-3xl lg:text-[46px] font-bold text-[#FCF7EB] leading-[1.08] tracking-tight mb-3.5 drop-shadow-[0_3px_14px_rgba(0,0,0,0.92)]"
                  style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                >
                  {headline}
                </h3>
                {(desktopExitMode === "7oclock" ? sevenSplit.topLines : bodyLines).length > 0 && (
                  <div className="space-y-2.5 text-sm lg:text-[17px] leading-snug text-[#E6EEF9]/92 pb-2 drop-shadow-[0_2px_6px_rgba(0,0,0,0.92)]">
                    {(desktopExitMode === "7oclock" ? sevenSplit.topLines : bodyLines).map((line, idx) => (
                      <p key={idx} className="m-0">
                        <RichLine value={line} />
                      </p>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 7 o'clock Full-Width Under-Compass Continuation Bay (Starts in Column 1 inside 7oc vertical beam, renders ALL text cleanly!) */}
          {desktopExitMode === "7oclock" && sevenSplit.bottomLines.length > 0 && (
            <div
              key={`lower-${activeSectionObj.key}`}
              className="cc-desktop-lower-bay cc-readout-animate"
              style={{
                top: `${lowerBayTopPct.toFixed(3)}%`,
                bottom: `${lowerBayBottomPct.toFixed(3)}%`,
              }}
              data-testid="compass-lower-continuation"
            >
              <div
                ref={lowerContentRef}
                className="space-y-3 text-sm lg:text-[17px] leading-snug text-[#EAF1FB]/94 pb-3 pr-2 drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)]"
              >
                {sevenSplit.bottomLines.map((line, idx) => (
                  <p key={idx} className="m-0">
                    <RichLine value={line} />
                  </p>
                ))}
              </div>
            </div>
          )}

          {/* Full-Card Right-Side Live Optical Scrollbar (Highlights & tracks scrolling down the ENTIRE extended 7 o'clock card!) */}
          {desktopExitMode === "7oclock" && scrollState.canScroll && (
            <div
              className="absolute right-[10.8%] z-20 flex flex-col items-center w-4 select-none"
              style={{
                top: `${((READOUT_TOP_Y + 6) / stageSvgH * 100).toFixed(3)}%`,
                bottom: `${cardScrollRailBottomPct.toFixed(3)}%`,
              }}
              data-testid="compass-optical-scrollbar"
            >
              {/* First-second eye-catching "Scroll ↓" micro-cue right at the top-right (visible above the fold!) */}
              <div
                key={`cue-${activeSectionObj.key}`}
                className="cc-scroll-cue-badge pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-wide"
                style={{
                  color: activeSectionObj.coreHex,
                  background: "rgba(4, 15, 32, 0.90)",
                  border: `1px solid ${activeSectionObj.colorHex}`,
                  boxShadow: `0 0 12px ${activeSectionObj.glowHex}`,
                }}
              >
                Scroll ↓
              </div>

              {/* Interactive Full-Card Optical Rail Track */}
              <div
                key={`rail-${activeSectionObj.key}`}
                ref={scrollTrackRef}
                onClick={handleScrollTrackClick}
                className="cc-scroll-rail-intro relative w-[6px] h-full rounded-full cursor-pointer"
                style={{
                  color: activeSectionObj.glowHex,
                  background: "rgba(255, 255, 255, 0.12)",
                  boxShadow: `inset 0 0 0 1px rgba(255, 255, 255, 0.16), 0 0 8px rgba(0, 0, 0, 0.65)`,
                }}
                title="Scroll down to read full card"
              >
                {/* Live Glowing Draggable Thumb synced to page scroll */}
                <div
                  key={`thumb-${activeSectionObj.key}`}
                  onPointerDown={handleScrollThumbPointerDown}
                  onPointerMove={handleScrollThumbPointerMove}
                  onPointerUp={handleScrollThumbPointerUp}
                  onPointerCancel={handleScrollThumbPointerUp}
                  className="cc-scroll-thumb-intro absolute inset-x-[-1px] rounded-full cursor-grab active:cursor-grabbing"
                  style={{
                    top: `${scrollState.topPct}%`,
                    height: `${scrollState.thumbPct}%`,
                    color: activeSectionObj.glowHex,
                    background: `linear-gradient(180deg, ${activeSectionObj.coreHex} 0%, ${activeSectionObj.colorHex} 50%, ${activeSectionObj.coreHex} 100%)`,
                    boxShadow: `0 0 12px ${activeSectionObj.glowHex}, 0 0 4px ${activeSectionObj.coreHex}`,
                  }}
                />
              </div>
            </div>
          )}

          {/* Art Deco Brushed Brass "Back to top" Elevator Call Button: GPU-sticky right rail — fades in when 7 o'clock
              bottom bar appears, rests with its bottom-left corner aligned flush to the end of the horizontal light beam,
              catches a synchronized shimmer, lights up when clicked to ride smoothly up, and fades away on arrival */}
          {desktopExitMode === "7oclock" && scrollState.canScroll && (
            <div
              className="pointer-events-none absolute right-[1.4%] z-30"
              style={{
                top: `${(((READOUT_TOP_Y + 24) / stageSvgH) * 100).toFixed(3)}%`,
                bottom: `${(((SEVEN_BOTTOM_MARGIN - 2) / stageSvgH) * 100).toFixed(3)}%`,
              }}
            >
              <div
                data-testid="compass-elevator-panel"
                data-visible={scrollState.elevatorVisible ? "true" : "false"}
                className="cc-brass-elevator-anchor select-none"
                style={{
                  opacity: scrollState.elevatorVisible ? 1 : 0,
                  transform: scrollState.elevatorVisible ? "translateY(0) scale(1)" : "translateY(10px) scale(0.94)",
                  pointerEvents: scrollState.elevatorVisible ? "auto" : "none",
                }}
              >
                <button
                  type="button"
                  data-testid="compass-back-to-top-btn"
                  data-riding={isElevatorRiding ? "true" : "false"}
                  onClick={() => scrollPageToProgress(0, true, true)}
                  disabled={!scrollState.elevatorVisible}
                  className="cc-brass-elevator-btn focus:outline-none"
                  style={
                    {
                      "--cc-beam-color": activeSectionObj.colorHex,
                      "--cc-beam-core": activeSectionObj.coreHex,
                      "--cc-beam-glow": activeSectionObj.glowHex,
                    } as React.CSSProperties
                  }
                  aria-label="Back to top"
                  title="Back to top"
                >
                  <img
                    src="/images/compass-elevator-btn-unlit.png"
                    alt="Back to top"
                    className="cc-brass-elevator-img"
                    draggable={false}
                  />
                  {/* Silhouette-clipped tiny beam-colored shimmer synced to exact arrival of .cc-optical-pulse */}
                  <span
                    key={`shimmer-${activeSectionObj.key}-${desktopExitMode}`}
                    aria-hidden="true"
                    className="cc-brass-elevator-shimmer-mask"
                  >
                    <span
                      ref={elevatorEdgeGlintRef}
                      data-testid="compass-elevator-edge-glint"
                      className="cc-brass-elevator-edge-glint"
                    />
                    <span
                      ref={elevatorShimmerRef}
                      data-testid="compass-elevator-shimmer-sweep"
                      className="cc-brass-elevator-shimmer-sweep"
                    />
                  </span>
                  <img
                    src="/images/compass-elevator-btn-lit.png"
                    alt=""
                    aria-hidden="true"
                    className="cc-brass-elevator-img-lit"
                    draggable={false}
                  />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* ═══ MOBILE / NARROW VIEW (< 900px) ═══ */}
        <div className="cc-mobile-stage">
          <div className="flex flex-col items-center gap-2">
            <div className="w-full flex items-center justify-between gap-2">
              <PageIdBadge id="PG-023-CMP" name="Case Compass" />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="compass-appt-bg-test-btn-mobile"
                  onClick={handleToggleApptBgTest}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer border ${
                    isApptBgTestOpen || apptBgTest.variant === "new-blue"
                      ? "bg-gradient-to-r from-[#DFBE77] via-[#C5A059] to-[#9E7D3B] text-[#07162B] border-[#FFE394]/60"
                      : "bg-[#08172E]/85 text-[#F5D98E] border-[#C5A059]/45"
                  }`}
                >
                  <FlaskConical className="h-3 w-3" />
                  <span>{apptBgTest.variant === "new-blue" ? "New Blue" : "Test Editor"}</span>
                </button>
                {isSampleCase && !isAdminView && (
                  <span className="text-xs text-[#DDE6F4]/80">Sample case</span>
                )}
                {canEditText && (
                  <button
                    type="button"
                    onClick={() => setIsEditingText((v) => !v)}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer border ${
                      isEditingText
                        ? "bg-gradient-to-r from-[#DFBE77] via-[#C5A059] to-[#9E7D3B] text-[#07162B] border-[#FFE394]/60"
                        : "bg-[#08172E]/85 text-[#F5D98E] border-[#C5A059]/45"
                    }`}
                  >
                    <Pencil className="h-3 w-3" />
                    <span>{isEditingText ? "Close" : "Edit"}</span>
                  </button>
                )}
              </div>
            </div>
            <h2 className="cc-title-gilded text-[20px] font-semibold tracking-[0.09em] leading-tight text-center">
              Waypoint Case Compass
            </h2>
          </div>

          <div className="w-full max-w-[330px] mx-auto aspect-square">
            <svg viewBox="0 0 400 400" className="w-full h-full overflow-visible">
              {renderPhotorealisticCompass(200, 200, 186, false, "cc-mob")}
            </svg>
          </div>

          {isSessionCardsView ? (
            <div key="mob-nextMeeting" className="cc-readout-animate space-y-3 text-left">
              <div className="flex items-end justify-between gap-3">
                <div className="w-fit">
                  <h3 className="cc-sessions-heading text-xl font-bold tracking-[0.015em] leading-tight">
                    {sessionsHeading}
                  </h3>
                  <span aria-hidden="true" className="cc-sessions-heading-rule" />
                </div>
                {onAddMeeting && (
                  <button
                    type="button"
                    onClick={onAddMeeting}
                    className="adm-add-meeting-btn shrink-0 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 text-[#F5D27B] stroke-[2.6] shrink-0" />
                    <span>{addMeetingLabel}</span>
                  </button>
                )}
              </div>
              {scheduledSessions.length > 0 ? (
                <div className="space-y-3">
                  {scheduledSessions.map((item, idx) => (
                    <CompassScheduledSessionCard
                      key={item.id}
                      item={item}
                      index={idx}
                      glowHex={activeSectionObj.glowHex}
                      onSelect={(picked) => setSelectedSessionDetail(picked)}
                      onRequestLink={(picked) => setLinkEditSession(picked)}
                    />
                  ))}
                </div>
              ) : (
                <p className="text-sm text-[#E6EEF9]/85">
                  Your Waypoint advocate will confirm your upcoming meetings here.
                </p>
              )}
            </div>
          ) : (
            <div key={`mob-${activeSectionObj.key}`} className="cc-readout-animate space-y-2 text-left">
              <div className="w-fit mb-1">
                <p className="cc-sessions-heading text-xl font-bold tracking-[0.015em] leading-tight">
                  {activeSectionObj.label}
                </p>
                <span aria-hidden="true" className="cc-sessions-heading-rule" />
              </div>
              <h3
                className="text-2xl font-bold text-[#FCF7EB] leading-tight"
                style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
              >
                {headline}
              </h3>
              {bodyLines.map((line, idx) => (
                <p key={idx} className="text-sm text-[#E6EEF9]/90 leading-relaxed m-0">
                  <RichLine value={line} />
                </p>
              ))}
              <div
                className="h-[2.5px] w-full rounded-full mt-3"
                style={{
                  background: `linear-gradient(90deg, ${activeSectionObj.colorHex} 0%, ${activeSectionObj.glowHex} 70%, transparent 100%)`,
                  boxShadow: `0 0 12px ${activeSectionObj.glowHex}`,
                }}
              />
            </div>
          )}
        </div>

        {/* Appointment Box Background A/B Test Editor */}
        {isApptBgTestOpen && (
          <CompassApptBgTestEditor
            settings={apptBgTest}
            isShowingAppointmentBoxes={isSessionCardsView}
            onChange={handleApptBgTestChange}
            onShowAppointmentBoxes={() => setActiveSection("nextMeeting")}
            onClose={() => setIsApptBgTestOpen(false)}
          />
        )}

        {/* Admin-Only Background Crop Editor */}
        {isAdminView && isEditingBg && (
          <div className="absolute right-4 top-16 z-30 w-72 rounded-xl border border-[#C5A059]/45 bg-[#041022]/95 p-4 backdrop-blur-md shadow-2xl space-y-3">
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[#F0D38C]">
                Background Layout
              </span>
              <button
                type="button"
                onClick={() => setIsEditingBg(false)}
                className="text-xs font-semibold text-white/80 hover:text-white cursor-pointer"
              >
                Done
              </button>
            </div>
            {(
              [
                { label: "Vertical (Y)", key: "yOffset" as const, min: 0, max: 100 },
                { label: "Horizontal (X)", key: "xOffset" as const, min: 0, max: 100 },
                { label: "Zoom", key: "zoom" as const, min: 100, max: 200 },
                { label: "Navy Tint", key: "bgOpacity" as const, min: 30, max: 86 },
              ] as const
            ).map((ctrl) => (
              <div key={ctrl.key} className="space-y-1">
                <div className="flex justify-between text-[11px] text-slate-300">
                  <span>{ctrl.label}</span>
                  <span className="font-mono">{bgSettings[ctrl.key]}%</span>
                </div>
                <input
                  type="range"
                  min={ctrl.min}
                  max={ctrl.max}
                  value={bgSettings[ctrl.key]}
                  onChange={(e) =>
                    saveSettings({ ...bgSettings, [ctrl.key]: Number(e.target.value) })
                  }
                  className="w-full h-1.5 bg-white/20 rounded-lg appearance-none cursor-pointer accent-amber-400"
                />
              </div>
            ))}
          </div>
        )}
        </div>
      </HeroShell>

      {canEditText && isEditingText && (
        <div className={seamlessPortal ? "px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto" : "w-full"}>
          <CompassTextEditorDrawer
            activeSection={activeSectionObj.key}
            sections={SECTIONS}
            value={displayValue}
            originalValue={savedSectionValue}
            beamMode={desktopExitMode}
            stageSvgH={stageSvgH}
            hasScrollbar={scrollState.canScroll}
            isSaving={saveCompassMutation.isPending}
            canPersistToDb={!!(caseId || (compass as any)?.caseId) && (caseId || (compass as any)?.caseId) !== "demo-case"}
            onSelectSection={(key) => setActiveSection(key)}
            onChangeValue={(nextVal) =>
              setLiveTextOverrides((prev) => ({
                ...prev,
                [activeSectionObj.key]: nextVal,
              }))
            }
            onResetSection={() =>
              setLiveTextOverrides((prev) => {
                const next = { ...prev };
                delete next[activeSectionObj.key];
                return next;
              })
            }
            onSave={handleSaveLiveText}
            onClose={() => setIsEditingText(false)}
          />
        </div>
      )}

      {resolvedStudentId && (
        <CompassSettingsModal
          open={showSourcesModal}
          onOpenChange={setShowSourcesModal}
          studentId={resolvedStudentId}
          transcripts={transcriptsData?.sessions || []}
        />
      )}

      <CompassSessionDetailDialog
        session={selectedSessionDetail}
        onClose={() => setSelectedSessionDetail(null)}
        onEditLink={(target) => setLinkEditSession(target)}
      />

      <CompassSessionLinkDialog
        session={linkEditSession}
        studentContactId={studentContactId || resolvedStudentId}
        onClose={() => setLinkEditSession(null)}
        onLinkSaved={(sessionId, url) => {
          setCustomSessionLinks((prev) => ({ ...prev, [sessionId]: url }));
          onLinkUpdated?.();
        }}
      />
    </div>
  );
}
