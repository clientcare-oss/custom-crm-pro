import { trpc } from "@/lib/trpc";
import { useState, useMemo, useEffect } from "react";
import { Card } from "@/components/ui/card";
import { Clock, Settings, MapPin, Target, Scale, Dribbble, Sliders, CalendarDays } from "lucide-react";
import PageIdBadge from "@/components/PageIdBadge";
import CompassSettingsModal from "@/components/students/compass/CompassSettingsModal";
import "@/styles/caseCompass.css";

// ─── 6-Sector Compass Mapped to Exact Measured Spokes & 6 Outer Square Ports ───
// Measured brass spokes in compass-housing-blank.png: 0.8°, 61.3°, 118.0°, 179.0°, 240.5°, 299.5°
// Exact 6 machined square port centers: 330.1°, 31.0°, 89.7° (E), 148.5°, 209.8°, 270.0° (W)
const EAST_PORT_ANGLE = 89.7;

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

type SectionKey = (typeof SECTIONS)[number]["key"];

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
 * around groove -> East (89.7°) square port -> crisp stub & 45° elbow -> horizontal background trace.
 */
function buildGrooveAndLeaderPath(
  cx: number,
  cy: number,
  R: number,
  rGroove: number,
  rPort: number,
  startDeg: number,
  sweepFlag: 0 | 1,
  includeLeader: boolean
) {
  const eastGroove = polarPoint(cx, cy, rGroove, EAST_PORT_ANGLE);
  const eastPort = polarPoint(cx, cy, rPort, EAST_PORT_ANGLE);
  const isDirectEast = Math.abs(startDeg - EAST_PORT_ANGLE) < 1;

  let basePath: string;
  if (isDirectEast) {
    basePath = `M ${eastGroove.x.toFixed(2)} ${eastGroove.y.toFixed(2)} L ${eastPort.x.toFixed(2)} ${eastPort.y.toFixed(2)}`;
  } else {
    const startPort = polarPoint(cx, cy, rPort, startDeg);
    const startGroove = polarPoint(cx, cy, rGroove, startDeg);
    basePath = `M ${startPort.x.toFixed(2)} ${startPort.y.toFixed(2)} L ${startGroove.x.toFixed(2)} ${startGroove.y.toFixed(2)} A ${rGroove} ${rGroove} 0 0 ${sweepFlag} ${eastGroove.x.toFixed(2)} ${eastGroove.y.toFixed(2)} L ${eastPort.x.toFixed(2)} ${eastPort.y.toFixed(2)}`;
  }

  if (!includeLeader) return basePath;

  const stubX = cx + R + 12;
  const elbowDrop = 46;
  const elbowX = stubX + elbowDrop;
  const elbowY = eastPort.y + elbowDrop;
  const endX = 984;
  return `${basePath} L ${stubX.toFixed(2)} ${eastPort.y.toFixed(2)} L ${elbowX.toFixed(2)} ${elbowY.toFixed(2)} L ${endX} ${elbowY.toFixed(2)}`;
}

/** Symmetric groove arc right behind the East sector when Next meeting (3 o'clock) is active */
function buildEastGrooveCollar(cx: number, cy: number, rGroove: number) {
  const top = polarPoint(cx, cy, rGroove, 62.5);
  const bot = polarPoint(cx, cy, rGroove, 116.8);
  return `M ${top.x.toFixed(2)} ${top.y.toFixed(2)} A ${rGroove} ${rGroove} 0 0 1 ${bot.x.toFixed(2)} ${bot.y.toFixed(2)}`;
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

  if (key === "lastUpdated") {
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

export interface CompassUpcomingAppointment {
  title?: string | null;
  startTime?: string | Date | null;
  location?: string | null;
  meetingType?: string | null;
  videoLink?: string | null;
  dateStr?: string | null;
}

export interface CompassUpcomingDeadline {
  title?: string | null;
  dueDate?: string | Date | null;
}

interface CaseCompassCardProps {
  caseId?: string;
  isAdminView?: boolean;
  upcomingAppointments?: CompassUpcomingAppointment[];
  upcomingDeadline?: CompassUpcomingDeadline | null;
}

export default function CaseCompassCard({
  caseId,
  isAdminView = false,
  upcomingAppointments,
  upcomingDeadline,
}: CaseCompassCardProps) {
  const [activeSection, setActiveSection] = useState<SectionKey>("lastUpdated");
  const [hoveredSection, setHoveredSection] = useState<SectionKey | null>(null);
  const [showSourcesModal, setShowSourcesModal] = useState(false);

  const [bgSettings, setBgSettings] = useState({
    yOffset: 44,
    xOffset: 50,
    zoom: 102,
    bgOpacity: 52,
  });
  const [isEditingBg, setIsEditingBg] = useState(false);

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
      "IEP Annual Review Preparation.\n**Advocacy Focus:** Independent Evaluation Review & 1:1 paraprofessional support.\n**Waypoint:** Reviewing baseline data and speech-language therapy minutes ahead of the team meeting.",
    nextStep:
      "Confirm the IEP meeting window.\n**Next Milestone:** Submit formal written request for Independent Educational Evaluation (IEE).\n**Waypoint:** Schedule your pre-IEP strategy session with Byron Honea (Lead Special Education Advocate).",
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

  const displayValue = getSectionValue(activeSectionObj.key);
  const { headline, bodyLines } = splitCompassReadout(activeSectionObj.key, displayValue);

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
    idPrefix: string
  ) => {
    // Exact measured ratios from 6-sector compass-housing-blank.png
    const rInner = R * 0.159;
    const rOuter = R * 0.695;
    const rGroove = R * 0.897;
    const rPort = R * 0.943;
    const labelDist = R * 0.458;
    const needleHalf = R * 0.715;

    const isDirectEast = Math.abs(activeSectionObj.angle - EAST_PORT_ANGLE) < 1;
    const startPort = polarPoint(centerX, centerY, rPort, activeSectionObj.angle);
    const eastPort = polarPoint(centerX, centerY, rPort, EAST_PORT_ANGLE);
    const opticalPathD = buildGrooveAndLeaderPath(
      centerX,
      centerY,
      R,
      rGroove,
      rPort,
      activeSectionObj.angle,
      activeSectionObj.grooveSweep,
      includeLeader
    );
    const eastCollarD = isDirectEast ? buildEastGrooveCollar(centerX, centerY, rGroove) : null;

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

          <filter id={`${idPrefix}-neon-glow`} x="-40%" y="-40%" width="180%" height="180%">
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

        {/* Soft glint of light centered right on the 3 o'clock exit line next to the light square */}
        <ellipse
          cx={includeLeader ? centerX + R * 1.03 : centerX + R * 0.98}
          cy={eastPort.y}
          rx={includeLeader ? R * 0.34 : R * 0.24}
          ry={includeLeader ? R * 0.22 : R * 0.18}
          fill={`url(#${idPrefix}-ocean-bloom)`}
          className="pointer-events-none transition-all duration-500"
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
                onMouseEnter={() => {
                  setHoveredSection(sec.key);
                  setActiveSection(sec.key);
                }}
                onMouseLeave={() => setHoveredSection(null)}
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

        {/* 3. ENERGIZED LIGHT BEAM FROM ACTIVE SQUARE PORT -> GROOVE -> EAST SQUARE PORT -> BACKGROUND TRACE */}
        <g key={`${idPrefix}-beam-${activeSection}`} className="pointer-events-none">
          {/* East groove collar flare when Next meeting (East 3 o'clock) is active */}
          {eastCollarD && (
            <>
              <path
                d={eastCollarD}
                fill="none"
                stroke={activeSectionObj.colorHex}
                strokeWidth="4.2"
                strokeLinecap="round"
                opacity="0.44"
                filter={`url(#${idPrefix}-neon-glow)`}
              />
              <path
                d={eastCollarD}
                fill="none"
                stroke={activeSectionObj.colorHex}
                strokeWidth="2.0"
                strokeLinecap="round"
                filter={`url(#${idPrefix}-neon-glow)`}
              />
              <path
                d={eastCollarD}
                fill="none"
                stroke={activeSectionObj.coreHex}
                strokeWidth="0.9"
                strokeLinecap="round"
                opacity="0.9"
              />
            </>
          )}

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
            className="cc-optical-pulse"
          />

          {/* Glowing Square Emitter Node seated dead-center inside the active photographed square port! */}
          {!isDirectEast && (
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

          {/* Glowing Square Output Port seated dead-center inside the photographed East (3 o'clock) square port! */}
          <g
            transform={`translate(${eastPort.x}, ${eastPort.y}) rotate(${EAST_PORT_ANGLE})`}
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

        {/* 4. REAL STUDIO-LIT 3D SOLID ANTIQUE-BRASS ROTATING NEEDLE */}
        <g
          className="pointer-events-none"
          style={{
            transform: `rotate(${activeSectionObj.angle}deg)`,
            transformOrigin: `${centerX}px ${centerY}px`,
            transition: "transform 850ms cubic-bezier(0.22, 1, 0.36, 1)",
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

  return (
    <div className="w-full" data-testid="portal-case-compass-card">
      <Card
        className="cc-hero-card p-0 gap-0"
        style={{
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
        }}
      >
        {/* ═══ DESKTOP UNIFIED PHOTOREALISTIC STAGE ═══ */}
        <div className="cc-desktop-stage">
          {/* Top-Left Title + PG-023-CMP Badge & Top-Right Admin / Sample Indicator */}
          <div className="absolute inset-x-0 top-0 z-20 flex items-center justify-between px-8 lg:px-12 pt-5 lg:pt-7 pointer-events-none">
            <div className="flex items-center gap-3 pointer-events-auto">
              <h2
                className="text-3xl lg:text-[42px] font-semibold tracking-tight text-[#F6ECDA] leading-none drop-shadow-[0_3px_12px_rgba(0,0,0,0.9)]"
                style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
              >
                Case Compass
              </h2>
              <PageIdBadge id="PG-023-CMP" name="Case Compass" />
            </div>

            <div className="flex items-center gap-2.5 pointer-events-auto">
              {isSampleCase && !isAdminView && (
                <span className="text-xs lg:text-sm font-medium tracking-wide text-[#DDE6F4]/85">
                  Sample case
                </span>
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

          {/* Unified Full-Stage SVG: Photorealistic Grooved Compass + Continuous Optical Beam */}
          <svg
            viewBox="0 0 1160 540"
            preserveAspectRatio="xMidYMid meet"
            className="cc-desktop-svg"
            role="group"
            aria-label="Case Compass interactive 6-area dial"
          >
            {renderPhotorealisticCompass(310, 286, 192, true, "cc-desk")}
          </svg>

          {/* Answer Typography Floating Directly on the Nautical Background Graphic (NO popup window!) */}
          <div
            key={activeSectionObj.key}
            className="cc-desktop-readout cc-readout-animate"
            data-testid="compass-live-readout"
          >
            <p className="text-sm lg:text-[17px] font-medium tracking-wide text-[#E7E0CC]/92 mb-2 drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
              {activeSectionObj.label}
            </p>
            <h3
              className="text-3xl lg:text-[46px] font-bold text-[#FCF7EB] leading-[1.08] tracking-tight mb-3.5 drop-shadow-[0_3px_14px_rgba(0,0,0,0.92)]"
              style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
            >
              {headline}
            </h3>
            {bodyLines.length > 0 && (
              <div className="space-y-2.5 text-sm lg:text-[17px] leading-snug text-[#E6EEF9]/92 max-h-[120px] overflow-y-auto pr-1 drop-shadow-[0_2px_6px_rgba(0,0,0,0.92)]">
                {bodyLines.map((line, idx) => (
                  <p key={idx} className="m-0">
                    <RichLine value={line} />
                  </p>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* ═══ MOBILE / NARROW VIEW (< 900px) ═══ */}
        <div className="cc-mobile-stage">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <h2
                className="text-2xl font-semibold text-[#F6ECDA]"
                style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
              >
                Case Compass
              </h2>
              <PageIdBadge id="PG-023-CMP" name="Case Compass" />
            </div>
            {isSampleCase && !isAdminView && (
              <span className="text-xs text-[#DDE6F4]/80">Sample case</span>
            )}
          </div>

          <div className="w-full max-w-[330px] mx-auto aspect-square">
            <svg viewBox="0 0 400 400" className="w-full h-full overflow-visible">
              {renderPhotorealisticCompass(200, 200, 186, false, "cc-mob")}
            </svg>
          </div>

          <div key={`mob-${activeSectionObj.key}`} className="cc-readout-animate space-y-2 text-left">
            <p className="text-xs font-medium text-[#E7E0CC]/90">{activeSectionObj.label}</p>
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
        </div>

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
      </Card>

      {resolvedStudentId && (
        <CompassSettingsModal
          open={showSourcesModal}
          onOpenChange={setShowSourcesModal}
          studentId={resolvedStudentId}
          transcripts={transcriptsData?.sessions || []}
        />
      )}
    </div>
  );
}
