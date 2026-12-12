import { formatWaypointCalendarEvent, detectItemPatternKey } from "./CalendarPatternStyles";

export type CalendarOrbCategoryKey =
  | "iep"
  | "advocacy"
  | "discovery"
  | "team"
  | "deadline"
  | "other";

export interface CalendarOrbCategoryDef {
  key: CalendarOrbCategoryKey;
  label: string;
  orbClass: string;
  pillClass: string;
  showAlertIcon?: boolean;
}

export const CALENDAR_ORB_CATEGORIES: CalendarOrbCategoryDef[] = [
  {
    key: "iep",
    label: "IEP Meeting",
    orbClass: "wp-cal-orb-blue",
    pillClass: "wp-cal-evt-blue",
  },
  {
    key: "advocacy",
    label: "1:1 Advocacy",
    orbClass: "wp-cal-orb-green",
    pillClass: "wp-cal-evt-green",
  },
  {
    key: "discovery",
    label: "Discovery Call",
    orbClass: "wp-cal-orb-amber",
    pillClass: "wp-cal-evt-amber",
  },
  {
    key: "team",
    label: "Team Meeting",
    orbClass: "wp-cal-orb-purple",
    pillClass: "wp-cal-evt-purple",
  },
  {
    key: "deadline",
    label: "Deadline",
    orbClass: "wp-cal-orb-red",
    pillClass: "wp-cal-evt-red",
    showAlertIcon: true,
  },
  {
    key: "other",
    label: "Other",
    orbClass: "wp-cal-orb-silver",
    pillClass: "wp-cal-evt-silver",
  },
];

export const CALENDAR_ORB_CATEGORY_MAP: Record<CalendarOrbCategoryKey, CalendarOrbCategoryDef> =
  CALENDAR_ORB_CATEGORIES.reduce(
    (acc, item) => {
      acc[item.key] = item;
      return acc;
    },
    {} as Record<CalendarOrbCategoryKey, CalendarOrbCategoryDef>
  );

export interface CalendarPaperPalette {
  /** Matte pastel paper strip background color (confirmed) */
  paperBg: string;
  /** Narrow darker matching pigment strip on left edge (confirmed) */
  paperEdge: string;
  /** Translucent watercolor pigment wash color (tentative holds & active drafts) */
  watercolorColor: string;
  /** Readable human label */
  label: string;
}

export const CALENDAR_PAPER_PALETTES: Record<CalendarOrbCategoryKey, CalendarPaperPalette> = {
  iep: {
    paperBg: "#B5D2EE",
    paperEdge: "#4A7BB0",
    watercolorColor: "#89B7E5",
    label: "IEP Meeting",
  },
  advocacy: {
    paperBg: "#C4D9AA",
    paperEdge: "#628644",
    watercolorColor: "#9EC07C",
    label: "1:1 Advocacy",
  },
  discovery: {
    paperBg: "#F4DF8D",
    paperEdge: "#C59827",
    watercolorColor: "#E8C95E",
    label: "Discovery Call",
  },
  team: {
    paperBg: "#CEB7E3",
    paperEdge: "#7956A3",
    watercolorColor: "#B495D3",
    label: "Team Meeting",
  },
  deadline: {
    paperBg: "#ECABB4",
    paperEdge: "#B84C60",
    watercolorColor: "#DD8290",
    label: "Deadline",
  },
  other: {
    paperBg: "#E6E0D3",
    paperEdge: "#7B7466",
    watercolorColor: "#C8C1B2",
    label: "Other",
  },
};

function parseHexToRgb(hex: string): [number, number, number] | null {
  const clean = hex.trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{3}$|^[0-9a-fA-F]{6}$/.test(clean)) return null;
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return [r, g, b];
}

function rgbToHex(r: number, g: number, b: number): string {
  const toH = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
  return `#${toH(r)}${toH(g)}${toH(b)}`;
}

/**
 * Resolves the physical paper & translucent watercolor palette for a category,
 * translating any optional custom hex category color into a soft pastel paper equivalent
 * with a deeper matching left pigment edge and watercolor wash.
 */
export function getCategoryPaperPalette(
  category: CalendarOrbCategoryKey,
  customColorHex?: string | null
): CalendarPaperPalette {
  const base = CALENDAR_PAPER_PALETTES[category] || CALENDAR_PAPER_PALETTES.other;
  if (!customColorHex) return base;
  const rgb = parseHexToRgb(customColorHex);
  if (!rgb) return base;
  const [r, g, b] = rgb;
  // Blend toward warm paper ivory (#F7F2E6 = 247, 242, 230) for soft pastel paper tone
  const paperBg = rgbToHex(r * 0.42 + 247 * 0.58, g * 0.42 + 242 * 0.58, b * 0.42 + 230 * 0.58);
  // Deepen slightly for the narrow left pigment edge
  const paperEdge = rgbToHex(r * 0.72, g * 0.72, b * 0.72);
  // Slightly softer mid-saturation wash for watercolor brushstroke
  const watercolorColor = rgbToHex(r * 0.62 + 245 * 0.38, g * 0.62 + 240 * 0.38, b * 0.62 + 228 * 0.38);
  return {
    paperBg,
    paperEdge,
    watercolorColor,
    label: base.label,
  };
}

/**
 * Classifies any appointment into one of the 6 Waypoint categories.
 * Preserves the true underlying meeting category even for Tentative Holds / Drafts
 * so an Annual IEP hold renders in Powder Blue watercolor instead of forcing yellow.
 */
export function classifyAppointmentOrbCategory(apt: {
  title?: string | null;
  meetingType?: string | null;
  status?: string | null;
  isHold?: boolean;
}): CalendarOrbCategoryKey {
  const combined = `${apt.meetingType || ""} ${apt.title || ""}`.toLowerCase();
  const status = (apt.status || "").toLowerCase();

  // 1. Soft Rose — Deadlines, Records Due, Needs Coverage, Blackouts
  if (
    status === "needs coverage" ||
    combined.includes("deadline") ||
    combined.includes("records due") ||
    combined.includes("due date") ||
    combined.includes("blackout") ||
    combined.includes("state complaint") ||
    combined.includes("due process") ||
    combined.includes("urgent")
  ) {
    return "deadline";
  }

  // 2. Powder Blue — IEP & 504 Meetings, Eligibility, MDR, Annual Reviews, Reevaluations
  if (
    combined.includes("iep") ||
    combined.includes("504") ||
    combined.includes("eligibility") ||
    combined.includes("manifestation") ||
    combined.includes("mdr") ||
    combined.includes("annual review") ||
    combined.includes("re-eval") ||
    combined.includes("reeval") ||
    combined.includes("mediation") ||
    combined.includes("resolution") ||
    combined.includes("school meeting") ||
    combined.includes("blueprint")
  ) {
    return "iep";
  }

  // 3. Butter Yellow — Discovery Calls, Parent Calls, Intake, Free Consults
  if (
    combined.includes("discovery") ||
    combined.includes("parent call") ||
    combined.includes("callback") ||
    combined.includes("intake") ||
    combined.includes("free consult") ||
    combined.includes("onboarding")
  ) {
    return "discovery";
  }

  // 4. Soft Lavender — Team Meetings, Staff Check-Ins, Case Reviews, Internal Work
  if (
    combined.includes("team") ||
    combined.includes("staff") ||
    combined.includes("sync") ||
    combined.includes("case review") ||
    combined.includes("supervision") ||
    combined.includes("internal") ||
    combined.includes("training") ||
    combined.includes("workshop") ||
    combined.includes("protected") ||
    combined.includes("casework")
  ) {
    return "team";
  }

  // 5. Soft Sage Green — 1:1 Advocacy, Parent Advocacy, Records Review, Progress Updates, Strategy
  if (
    combined.includes("1:1") ||
    combined.includes("one-to-one") ||
    combined.includes("advocate") ||
    combined.includes("advocacy") ||
    combined.includes("parent") ||
    combined.includes("records review") ||
    combined.includes("consultation") ||
    combined.includes("strategy") ||
    combined.includes("progress") ||
    combined.includes("follow-up") ||
    combined.includes("follow up") ||
    combined.includes("session") ||
    combined.includes("debrief")
  ) {
    return "advocacy";
  }

  // Generic untyped tentative hold defaults to Discovery/Amber watercolor
  if (apt.isHold || combined.includes("tentative") || combined.includes("hold")) {
    return "discovery";
  }

  return "other";
}

/**
 * Classifies an operational block into one of the 6 orb categories (non-holiday/closure blocks).
 */
export function classifyBlockOrbCategory(block: {
  blockType?: string | null;
  title?: string | null;
  scope?: string | null;
}): CalendarOrbCategoryKey {
  const pKey = detectItemPatternKey({
    blockType: block.blockType,
    title: block.title,
    isClosure: block.scope === "ENTIRE_COMPANY" || (block.blockType || "").toLowerCase().includes("closed"),
  });

  if (pKey === "blackout" || pKey === "sick_out" || pKey === "office_closed" || pKey === "office_closure") {
    return "deadline";
  }
  if (
    pKey === "team_meeting" ||
    pKey === "internal_event" ||
    pKey === "staff_training" ||
    pKey === "protected_work"
  ) {
    return "team";
  }
  if (pKey === "proposed_hold") {
    return "discovery";
  }
  return "other";
}

/**
 * Formats an appointment into a crisp single-line parchment pill string matching Waypoint Calendar style:
 * e.g. "10:00 IEP – Emma C." or "11:00 1:1 – Noah D." or "2:00 Discovery – Cooper"
 */
export function formatParchmentPillLabel(
  apt: {
    startTime?: string | Date | null;
    endTime?: string | Date | null;
    title?: string | null;
    studentName?: string | null;
    parentName?: string | null;
    meetingType?: string | null;
    assignedAdvocateName?: string | null;
    isHold?: boolean;
  },
  loggedInAdvocateName = "Byron Honea"
): string {
  const fmt = formatWaypointCalendarEvent(apt, loggedInAdvocateName);
  const startDate = apt.startTime ? new Date(apt.startTime) : null;

  // Compact time: "10:00" or "2:30" (strip AM/PM for crisp single-line readability on Month parchment pills)
  let shortTime = "";
  if (startDate && !isNaN(startDate.getTime())) {
    const h = startDate.getHours() % 12 || 12;
    const m = String(startDate.getMinutes()).padStart(2, "0");
    shortTime = `${h}:${m}`;
  }

  // Shorten student/client name cleanly: "Emma Carter" -> "Emma C."
  let shortPerson = "";
  if (fmt.studentLabel) {
    const parts = fmt.studentLabel.trim().split(/\s+/);
    if (parts.length >= 2) {
      shortPerson = `${parts[0]} ${parts[parts.length - 1][0]}.`;
    } else {
      shortPerson = parts[0];
    }
  }

  // Build concise type label (watercolor Hold badge is rendered separately so we keep ink concise)
  let shortType = fmt.sessionTypeShort;
  if (shortType === "1:1 Advocate") shortType = "1:1";

  // If no student name (e.g. "Team Sync", "Staff Check-In", "Records Due"), show time + title directly
  if (!shortPerson) {
    const cleanTitle = (apt.title || fmt.sessionTypeFull || "Event").trim();
    const isDeadline = cleanTitle.toLowerCase().includes("due") || cleanTitle.toLowerCase().includes("deadline");
    return shortTime && !isDeadline ? `${shortTime} ${cleanTitle}` : cleanTitle;
  }

  return shortTime ? `${shortTime} ${shortType} – ${shortPerson}` : `${shortType} – ${shortPerson}`;
}
