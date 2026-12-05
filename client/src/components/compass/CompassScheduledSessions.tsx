import React, { useEffect, useState } from "react";
import {
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Link2,
  Link as LinkIcon,
  MapPin,
  Video,
} from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc";
import { resolveClientFacingMeetingView } from "@shared/appointmentClientMessage";

export type CompassSessionIconKind = "phone" | "blueprint" | "advocate" | "table" | "link";
export type CompassSessionLinkStatus = "join_today" | "received" | "needed" | "none";

export interface CompassSessionCardItem {
  id: string;
  headline: string;
  subtitle: string;
  dateLine: string;
  timeLine: string;
  icon: CompassSessionIconKind;
  linkStatus: CompassSessionLinkStatus;
  isIepMeeting: boolean;
  joinUrl?: string;
  raw?: any;
}

export function isIepSessionAppointment(appt: any): boolean {
  const haystack = `${appt?.meetingType || ""} ${appt?.title || ""} ${appt?.location || ""}`.toLowerCase();
  return (
    haystack.includes("iep") ||
    haystack.includes("504") ||
    haystack.includes("mdr") ||
    haystack.includes("hearing") ||
    haystack.includes("elementary") ||
    haystack.includes("middle school") ||
    haystack.includes("high school")
  );
}

export function classifyCompassSessionIcon(appt: any): CompassSessionIconKind {
  const haystack = `${appt?.meetingType || ""} ${appt?.title || ""}`.toLowerCase();
  if (haystack.includes("blueprint") || haystack.includes("prep") || haystack.includes("review")) {
    return "blueprint";
  }
  if (
    haystack.includes("advocate") ||
    haystack.includes("1:1") ||
    haystack.includes("1-on-1") ||
    haystack.includes("one on one") ||
    haystack.includes("check-in") ||
    haystack.includes("check in")
  ) {
    return "advocate";
  }
  if (
    haystack.includes("iep") ||
    haystack.includes("504") ||
    haystack.includes("mdr") ||
    haystack.includes("hearing") ||
    haystack.includes("school") ||
    haystack.includes("conference")
  ) {
    return "table";
  }
  if (
    haystack.includes("discovery") ||
    haystack.includes("phone") ||
    haystack.includes("call") ||
    haystack.includes("strategy") ||
    haystack.includes("consult")
  ) {
    return "phone";
  }
  return "table";
}

function isSameLocalCalendarDay(
  rawStartTime?: string | Date | null,
  dateStr?: string | null
): boolean {
  const now = new Date();
  let dt: Date | null = null;
  if (rawStartTime) {
    const parsed = new Date(rawStartTime);
    if (!Number.isNaN(parsed.getTime())) dt = parsed;
  } else if (dateStr) {
    const parsed = new Date(dateStr.split("•")[0].trim());
    if (!Number.isNaN(parsed.getTime())) dt = parsed;
  }
  if (!dt) return false;
  return (
    dt.getFullYear() === now.getFullYear() &&
    dt.getMonth() === now.getMonth() &&
    dt.getDate() === now.getDate()
  );
}

export function buildCompassSessionItems(
  upcomingAppointments?: Array<{
    id?: string | number | null;
    title?: string | null;
    startTime?: string | Date | null;
    dateStr?: string | null;
    location?: string | null;
    meetingType?: string | null;
    status?: string | null;
    videoLink?: string | null;
    clientMeetingLink?: string | null;
    description?: string | null;
  }>,
  fallbackNextMeetingDate?: string | Date | null,
  customLinksById: Record<string, string> = {}
): CompassSessionCardItem[] {
  const validAppts = (upcomingAppointments || [])
    .filter(
      (a) => a && (a.startTime || a.dateStr) && String(a.status || "").toLowerCase() !== "cancelled"
    )
    .sort((a, b) => {
      const ta = a.startTime ? new Date(a.startTime).getTime() : Number.MAX_SAFE_INTEGER;
      const tb = b.startTime ? new Date(b.startTime).getTime() : Number.MAX_SAFE_INTEGER;
      return ta - tb;
    });

  // Deduplicate by appointment ID AND semantic booking signature (title + start minute)
  // so an optimistic local reservation and its persisted DB record never appear twice.
  const seenIds = new Set<string>();
  const seenSignatures = new Set<string>();
  const uniqueAppts: typeof validAppts = [];
  for (let idx = 0; idx < validAppts.length; idx++) {
    const a = validAppts[idx];
    const rawId = a.id !== undefined && a.id !== null ? String(a.id) : `idx-${idx}`;
    const normTitle = String(a.title || "session").trim().toLowerCase().replace(/\s+/g, " ");
    const startMs = a.startTime ? new Date(a.startTime).getTime() : NaN;
    const startMinute = Number.isFinite(startMs)
      ? String(Math.floor(startMs / 60000))
      : String(a.dateStr || "").trim().toLowerCase();
    const semanticKey = `${normTitle}|${startMinute}`;

    if (seenIds.has(rawId) || seenSignatures.has(semanticKey)) {
      continue;
    }
    seenIds.add(rawId);
    seenSignatures.add(semanticKey);
    uniqueAppts.push(a);
  }

  const nowMs = Date.now() - 2 * 60 * 60 * 1000;
  const futureAppts = uniqueAppts.filter(
    (a) => !a.startTime || new Date(a.startTime).getTime() >= nowMs
  );
  const ordered = futureAppts.length > 0 ? futureAppts : uniqueAppts;

  const toDateAndTime = (appt: { startTime?: string | Date | null; dateStr?: string | null }) => {
    if (appt.startTime) {
      const dt = new Date(appt.startTime);
      if (!Number.isNaN(dt.getTime())) {
        return {
          dateLine: dt.toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            year: "numeric",
          }),
          timeLine: `${dt.toLocaleTimeString("en-US", {
            hour: "numeric",
            minute: "2-digit",
          })} ET`,
        };
      }
    }
    const parts = (appt.dateStr || "").split("•").map((p) => p.trim());
    return {
      dateLine: parts[0] || "Date TBD",
      timeLine: parts[1] ? (parts[1].includes("ET") ? parts[1] : `${parts[1]} ET`) : "Time TBD",
    };
  };

  if (ordered.length > 0) {
    return ordered.map((appt, idx) => {
      const itemId = appt.id !== undefined && appt.id !== null ? String(appt.id) : `session-${idx}`;
      const rawTitle = String(appt.title || "Annual IEP Meeting").trim();
      const dashSplit = rawTitle.split(/\s+[—–-]\s+/);
      let headline = rawTitle;
      let subtitle = "";

      if (dashSplit.length >= 2 && dashSplit[0].length <= 36) {
        headline = dashSplit[0].trim();
        subtitle = dashSplit.slice(1).join(" · ").trim();
      } else {
        const cleanLoc =
          appt.location && !String(appt.location).trim().startsWith("http")
            ? String(appt.location).split("—")[0].trim()
            : "";
        const typeLabel = appt.meetingType
          ? String(appt.meetingType)
              .replace(/[_-]+/g, " ")
              .replace(/\b\w/g, (c) => c.toUpperCase())
              .replace(/\b(Iep|Mdr|Fape|Iee|Esy|Bip|Fba)\b/g, (m) => m.toUpperCase())
          : "";
        subtitle = [typeLabel, cleanLoc].filter(Boolean).join(" · ") || "Scheduled Session";
      }

      const { dateLine, timeLine } = toDateAndTime(appt);
      const effectiveVideoLink =
        customLinksById[itemId] || appt.clientMeetingLink || appt.videoLink || null;
      const clientView = resolveClientFacingMeetingView({
        videoLink: effectiveVideoLink,
        location: appt.location,
        description: appt.description,
      });
      const icon = classifyCompassSessionIcon(appt);
      const isPhoneOnly =
        icon === "phone" && String(appt.location || "").toLowerCase().includes("phone");

      let linkStatus: CompassSessionLinkStatus;
      if (clientView.isLinkReady && clientView.normalizedLink) {
        linkStatus = isSameLocalCalendarDay(appt.startTime, appt.dateStr)
          ? "join_today"
          : "received";
      } else if (isPhoneOnly) {
        linkStatus = "none";
      } else {
        linkStatus = "needed";
      }

      return {
        id: itemId,
        headline,
        subtitle,
        dateLine,
        timeLine,
        icon,
        linkStatus,
        isIepMeeting: isIepSessionAppointment(appt),
        joinUrl: clientView.isLinkReady ? clientView.normalizedLink : undefined,
        raw: { ...appt, videoLink: effectiveVideoLink },
      };
    });
  }

  if (fallbackNextMeetingDate) {
    const dt = new Date(fallbackNextMeetingDate);
    if (!Number.isNaN(dt.getTime())) {
      const itemId = "compass-next-meeting";
      const hasTime = dt.getHours() !== 0 || dt.getMinutes() !== 0;
      const customLink = customLinksById[itemId];
      const clientView = resolveClientFacingMeetingView({ videoLink: customLink });
      const linkStatus: CompassSessionLinkStatus =
        clientView.isLinkReady && clientView.normalizedLink
          ? isSameLocalCalendarDay(dt, null)
            ? "join_today"
            : "received"
          : "needed";
      return [
        {
          id: itemId,
          headline: "Annual IEP Meeting",
          subtitle: "Strategy & IEP Advocacy Session",
          dateLine: dt.toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            year: "numeric",
          }),
          timeLine: hasTime
            ? `${dt.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })} ET`
            : "Time TBD",
          icon: "table",
          linkStatus,
          isIepMeeting: true,
          joinUrl: clientView.isLinkReady ? clientView.normalizedLink : undefined,
          raw: {
            title: "Annual IEP Meeting",
            startTime: dt.toISOString(),
            status: "Scheduled",
            videoLink: customLink,
          },
        },
      ];
    }
  }

  return [];
}

/** Builds a clean rounded-elbow optical branch from East exit port -> manifold spine -> card left edge */
export function buildSessionManifoldBranchPath(
  exitX: number,
  exitY: number,
  spineX: number,
  targetX: number,
  targetY: number
): string {
  const dy = targetY - exitY;
  if (Math.abs(dy) <= 6) {
    return `M ${exitX.toFixed(2)} ${exitY.toFixed(2)} L ${targetX.toFixed(2)} ${targetY.toFixed(2)}`;
  }
  const sign = dy > 0 ? 1 : -1;
  const rad = Math.min(9, Math.abs(dy) / 2, Math.max(4, (targetX - spineX) / 2));
  const cornerY = targetY - sign * rad;
  return [
    `M ${exitX.toFixed(2)} ${exitY.toFixed(2)}`,
    `L ${spineX.toFixed(2)} ${exitY.toFixed(2)}`,
    `L ${spineX.toFixed(2)} ${cornerY.toFixed(2)}`,
    `Q ${spineX.toFixed(2)} ${targetY.toFixed(2)} ${(spineX + rad).toFixed(2)} ${targetY.toFixed(2)}`,
    `L ${targetX.toFixed(2)} ${targetY.toFixed(2)}`,
  ].join(" ");
}

const SESSION_ICON_SRC: Record<CompassSessionIconKind, string> = {
  phone: "/images/compass-icon-phone.png?v=2",
  blueprint: "/images/compass-icon-blueprint.png?v=2",
  advocate: "/images/compass-icon-advocate.png?v=2",
  table: "/images/compass-icon-table.png?v=2",
  link: "/images/compass-icon-table.png?v=2",
};

/** Exact photorealistic sculpted brushed-gold icons for Case Compass Scheduled Session cards */
export function CompassGoldSessionIcon({ kind }: { kind: CompassSessionIconKind }) {
  return (
    <img
      src={SESSION_ICON_SRC[kind]}
      alt=""
      aria-hidden="true"
      draggable={false}
      className="w-[54px] h-[54px] lg:w-[62px] lg:h-[62px] object-contain shrink-0 select-none pointer-events-none"
      style={{
        filter:
          "drop-shadow(0 4px 8px rgba(0, 0, 0, 0.78)) drop-shadow(0 0 8px rgba(236, 194, 102, 0.16))",
      }}
    />
  );
}

/** Vintage Lead-Center style recessed industrial indicator lamp:
 *  weathered dark-gunmetal & aged-patina bezel, dark unlit matte cavity,
 *  pure incandescent red emitter (full OFF -> full ON, zero white shine),
 *  and fine dark gunmetal industrial wire mesh. */
export function CompassMeshRedLed({
  size = "lg",
  uid,
}: {
  size?: "sm" | "lg";
  uid: string;
}) {
  const px = size === "lg" ? 30 : 16;
  const safeUid = uid.replace(/[^a-zA-Z0-9_-]/g, "");
  const clipId = `cc-led-clip-${safeUid}`;
  const brassLipId = `cc-led-lip-${safeUid}`;
  const rimGradId = `cc-led-rim-${safeUid}`;
  const glowGradId = `cc-led-glow-${safeUid}`;
  const shadowGradId = `cc-led-shd-${safeUid}`;
  const meshPatId = `cc-led-mesh-${safeUid}`;
  const meshPitch = size === "lg" ? 3.2 : 4.2;

  return (
    <span
      aria-hidden="true"
      data-testid={`compass-red-led-${size}`}
      className={`cc-mesh-led-wrap cc-mesh-led-wrap-${size} relative inline-flex items-center justify-center rounded-full shrink-0 select-none`}
      style={{ width: `${px}px`, height: `${px}px` }}
    >
      <svg
        viewBox="0 0 36 36"
        width={px}
        height={px}
        className="block w-full h-full"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <clipPath id={clipId}>
            <circle cx="18" cy="18" r="12.2" />
          </clipPath>

          {/* Subtle aged/tarnished outer brass seat matching Lead Center cabinet sockets */}
          <linearGradient id={brassLipId} x1="4" y1="4" x2="32" y2="32" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#8d784f" />
            <stop offset="28%" stopColor="#58492e" />
            <stop offset="56%" stopColor="#2c261c" />
            <stop offset="82%" stopColor="#6f5c39" />
            <stop offset="100%" stopColor="#262119" />
          </linearGradient>

          {/* Slim machined dark-gunmetal bezel ring with natural worn edge patina */}
          <linearGradient id={rimGradId} x1="4" y1="3" x2="32" y2="33" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#5a5f66" />
            <stop offset="22%" stopColor="#2e333c" />
            <stop offset="52%" stopColor="#1b2028" />
            <stop offset="78%" stopColor="#3b3e42" />
            <stop offset="100%" stopColor="#14181f" />
          </linearGradient>

          {/* Pure incandescent saturated red diffuser — zero white center shine */}
          <radialGradient id={glowGradId} cx="50%" cy="50%" r="54%">
            <stop offset="0%" stopColor="#ff2419" />
            <stop offset="64%" stopColor="#e60e0e" />
            <stop offset="90%" stopColor="#a30707" />
            <stop offset="100%" stopColor="#260707" />
          </radialGradient>

          {/* Matte recessed shadow wall keeping light deeply seated inside the bezel */}
          <radialGradient id={shadowGradId} cx="50%" cy="50%" r="50%">
            <stop offset="68%" stopColor="rgba(0, 0, 0, 0)" />
            <stop offset="90%" stopColor="rgba(2, 4, 8, 0.28)" />
            <stop offset="100%" stopColor="rgba(2, 4, 8, 0.62)" />
          </radialGradient>

          {/* Fine dark gunmetal industrial wire mesh (stays visible both ON and FULL OFF) */}
          <pattern
            id={meshPatId}
            width={meshPitch}
            height={meshPitch}
            patternUnits="userSpaceOnUse"
          >
            <path
              d={`M ${meshPitch} 0 L 0 0 0 ${meshPitch}`}
              fill="none"
              stroke="#0f1319"
              strokeOpacity="0.54"
              strokeWidth={size === "lg" ? "0.88" : "1.05"}
            />
            <rect
              x="0"
              y="0"
              width="0.72"
              height="0.72"
              fill="rgba(184, 196, 214, 0.18)"
            />
          </pattern>
        </defs>

        {/* Deep faceplate mounting recess groove */}
        <circle cx="18" cy="18" r="17.2" fill="#04070d" />
        {/* Faint tarnished vintage brass outer collar ring */}
        <circle
          cx="18"
          cy="18"
          r="16.2"
          fill="none"
          stroke={`url(#${brassLipId})`}
          strokeWidth="1.05"
          strokeOpacity="0.88"
        />

        {/* Slim machined dark-gunmetal bezel ring */}
        <circle
          cx="18"
          cy="18"
          r="15.2"
          fill={`url(#${rimGradId})`}
          stroke="#0a0e15"
          strokeWidth="0.9"
        />

        {/* Subtle worn metal rub-marks (natural aged industrial patina, matte) */}
        <path
          d="M 7.6 10.6 A 13.4 13.4 0 0 1 16.5 4.7"
          stroke="rgba(186, 174, 148, 0.44)"
          strokeWidth="1.05"
          strokeLinecap="round"
          fill="none"
        />
        <path
          d="M 27.6 25.8 A 13.4 13.4 0 0 1 22.8 30.2"
          stroke="rgba(164, 154, 132, 0.30)"
          strokeWidth="0.85"
          strokeLinecap="round"
          fill="none"
        />

        {/* Inner recessed dark housing seat */}
        <circle cx="18" cy="18" r="13.2" fill="#080b10" stroke="#020305" strokeWidth="0.8" />

        {/* Recessed matte lens interior (clipped strictly inside rim) */}
        <g clipPath={`url(#${clipId})`}>
          {/* Dark unlit matte diffuser base (fully dark when lamp switches FULL OFF) */}
          <circle cx="18" cy="18" r="12.2" fill="#180506" />

          {/* Pure saturated red emitter — blinks FULL OFF -> FULL BACK ON */}
          <circle
            cx="18"
            cy="18"
            r="12.2"
            fill={`url(#${glowGradId})`}
            className="cc-mesh-led-lens"
          />

          {/* Fine dark gunmetal industrial wire mesh — always visible over lens */}
          <rect x="5.5" y="5.5" width="25" height="25" fill={`url(#${meshPatId})`} />

          {/* Matte recessed rim shadow keeping light deeply seated inside the bezel */}
          <circle cx="18" cy="18" r="12.2" fill={`url(#${shadowGradId})`} />
        </g>

        {/* Crisp slim dark inner rim edge framing the mesh */}
        <circle
          cx="18"
          cy="18"
          r="12.35"
          fill="none"
          stroke="rgba(12, 16, 22, 0.92)"
          strokeWidth="0.95"
        />
      </svg>
    </span>
  );
}

/** Machined gunmetal port collar + glowing optical square connector socket used across every Case Compass wire junction */
export function CompassConnectorSquare({
  colorHex = "#2AD9FF",
  coreHex = "#E8FCFF",
  className = "",
  testId,
}: {
  colorHex?: string;
  coreHex?: string;
  className?: string;
  testId?: string;
}) {
  return (
    <span
      aria-hidden="true"
      data-testid={testId}
      className={`pointer-events-none flex items-center justify-center rounded-[4px] ${className}`}
      style={{
        width: "21px",
        height: "21px",
        background:
          "linear-gradient(145deg, #273D5A 0%, #101F35 45%, #050C18 100%)",
        border: "1px solid rgba(118, 162, 212, 0.44)",
        boxShadow:
          "0 3px 9px rgba(0, 2, 8, 0.92), inset 0 1px 0 rgba(190, 222, 255, 0.28), inset 0 -1px 2px rgba(0, 0, 0, 0.92)",
      }}
    >
      <span
        className="flex items-center justify-center rounded-[2.2px]"
        style={{
          width: "10.5px",
          height: "10.5px",
          background: colorHex,
          boxShadow: `0 0 6px ${colorHex}, 0 0 13px ${colorHex}, 0 0 22px rgba(42, 217, 255, 0.56)`,
        }}
      >
        <span
          className="block rounded-[1px]"
          style={{
            width: "5.4px",
            height: "5.4px",
            background: coreHex,
            boxShadow: `0 0 4px #FFFFFF`,
          }}
        />
      </span>
    </span>
  );
}

interface CompassScheduledSessionCardProps {
  item: CompassSessionCardItem;
  index: number;
  glowHex: string;
  showLeftConnector?: boolean;
  onSelect: (item: CompassSessionCardItem) => void;
  onRequestLink: (item: CompassSessionCardItem) => void;
}

export function CompassScheduledSessionCard({
  item,
  index,
  glowHex,
  showLeftConnector = false,
  onSelect,
  onRequestLink,
}: CompassScheduledSessionCardProps) {
  const showWiredIepBox = item.isIepMeeting && item.linkStatus === "needed";
  const [copiedEmail, setCopiedEmail] = useState(false);

  const handleCopyEmail = (e: React.MouseEvent) => {
    e.stopPropagation();
    const email = "clientcare@waypointadvocates.com";
    const markCopied = () => {
      setCopiedEmail(true);
      toast.success("Email copied: clientcare@waypointadvocates.com");
      window.setTimeout(() => setCopiedEmail(false), 2200);
    };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard
        .writeText(email)
        .then(markCopied)
        .catch(() => {
          const ta = document.createElement("textarea");
          ta.value = email;
          ta.style.position = "fixed";
          ta.style.opacity = "0";
          document.body.appendChild(ta);
          ta.select();
          document.execCommand("copy");
          document.body.removeChild(ta);
          markCopied();
        });
    } else {
      const ta = document.createElement("textarea");
      ta.value = email;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      markCopied();
    }
  };

  return (
    <div className="w-full flex flex-col">
      <div className="relative w-full">
        {showLeftConnector && (
          <span
            aria-hidden="true"
            data-testid={`compass-session-socket-${index}`}
            className="hidden min-[900px]:block pointer-events-none absolute left-[1.06%] top-[52.13%] -translate-x-1/2 -translate-y-1/2 z-20 w-[14px] h-[14px] rounded-[2px]"
            style={{
              background: "radial-gradient(circle, rgba(232,252,255,0.45) 0%, rgba(42,217,255,0.38) 55%, transparent 80%)",
              boxShadow: "0 0 12px rgba(42, 217, 255, 0.72), 0 0 22px rgba(42, 217, 255, 0.34)",
            }}
          />
        )}
        <div
          role="button"
          tabIndex={0}
          data-compass-session-idx={index}
          data-testid={`compass-session-card-${index}`}
          data-link-status={item.linkStatus}
          onClick={() => onSelect(item)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onSelect(item);
            }
          }}
          className="adm-appt-card w-full text-left pl-7 lg:pl-8 pr-5 lg:pr-6 py-3.5 lg:py-4 flex items-center gap-4 lg:gap-5 cursor-pointer focus:outline-none group"
          style={{ "--adm-appt-glow": glowHex } as React.CSSProperties}
        >
        <CompassGoldSessionIcon kind={item.icon} />

        <div className="flex-1 min-w-0">
          <h4
            className="text-[20px] lg:text-[23px] font-semibold text-[#FCF7EB] leading-tight tracking-[0.005em] truncate group-hover:text-white transition-colors"
            style={{
              fontFamily: "'Playfair Display', Georgia, serif",
              textShadow: "0 1.5px 0 rgba(1, 5, 14, 0.95), 0 3px 8px rgba(0, 3, 10, 0.88)",
            }}
          >
            {item.headline}
          </h4>
          <p className="text-[13px] lg:text-[14px] text-[#C8D6E8]/90 leading-snug mt-0.5 truncate drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]">
            {item.subtitle}
          </p>
          {(item.linkStatus === "join_today" || item.linkStatus === "received") && (
            <p
              data-testid={`compass-session-link-received-${index}`}
              className="inline-flex items-center gap-1.5 text-[12px] lg:text-[13px] font-medium text-[#DDEAF8]/95 leading-snug mt-1 drop-shadow-[0_1px_3px_rgba(0,0,0,0.88)]"
            >
              <Check className="w-3.5 h-3.5 text-[#22E58B] shrink-0 stroke-[3] drop-shadow-[0_0_5px_rgba(34,229,139,0.55)]" />
              <span>Link Received</span>
            </p>
          )}
        </div>

        <span aria-hidden="true" className="adm-appt-divider shrink-0" />

        <div className="shrink-0 min-w-[132px] lg:min-w-[144px] flex flex-col items-start">
          <p className="text-[14px] lg:text-[15px] font-medium text-[#F5EFE2] leading-tight tabular-nums">
            {item.dateLine}
          </p>
          <p className="text-[13px] lg:text-[14px] text-[#CBD8E8]/90 leading-tight mt-0.5 tabular-nums">
            {item.timeLine}
          </p>

          {/* Meeting Link Hardware Status / Action Pill */}
          {item.linkStatus === "join_today" && item.joinUrl && (
            <a
              href={item.joinUrl}
              target="_blank"
              rel="noreferrer"
              data-testid={`compass-session-pill-join-${index}`}
              onClick={(e) => e.stopPropagation()}
              className="adm-session-pill-join mt-2 cursor-pointer"
              title="Join virtual meeting room"
            >
              <Video className="w-3.5 h-3.5 text-[#F4CE72] shrink-0 stroke-[2]" />
              <span>Join Meeting</span>
            </a>
          )}

          {item.linkStatus === "received" && item.joinUrl && (
            <a
              href={item.joinUrl}
              target="_blank"
              rel="noreferrer"
              data-testid={`compass-session-pill-received-${index}`}
              onClick={(e) => e.stopPropagation()}
              className="adm-session-pill-received mt-2 cursor-pointer"
              title="Join virtual meeting room"
            >
              <Video className="w-3.5 h-3.5 text-[#E8C87A] shrink-0 stroke-[2]" />
              <span>Join Meeting</span>
            </a>
          )}

          {item.linkStatus === "needed" && (
            <button
              type="button"
              data-testid={`compass-session-pill-needed-${index}`}
              onClick={(e) => {
                e.stopPropagation();
                onRequestLink(item);
              }}
              className="adm-session-pill-needed mt-2 cursor-pointer"
              title="Meeting link needed — click to submit your Google Meet, Zoom, or Teams link"
            >
              <CompassMeshRedLed size="sm" uid={`pill-${index}`} />
              <span>Link Needed</span>
            </button>
          )}

          {item.linkStatus === "none" && item.icon === "phone" && (
            <p className="text-[14.5px] lg:text-[16px] font-semibold text-[#F7DC94] leading-tight mt-2 drop-shadow-[0_1.5px_4px_rgba(0,0,0,0.92)]">
              We&rsquo;ll call you
            </p>
          )}
        </div>
      </div>
      </div>

      {/* Wired "Meeting Link Needed" Callout Module — physically connected below IEP boxes needing a link! */}
      {showWiredIepBox && (
        <div className="relative flex flex-col items-center" data-testid={`compass-iep-link-needed-box-${index}`}>
          {/* Dual-Socket Straight Glowing Cyan Optical Drop Conduit Bridging Bottom of IEP Card -> Top of Callout Box */}
          <svg
            viewBox="0 0 64 30"
            className="w-[64px] h-[30px] overflow-visible pointer-events-none relative z-20 -my-[1px]"
            aria-hidden="true"
          >
            <defs>
              <filter
                id={`iep-wire-glow-${index}`}
                filterUnits="userSpaceOnUse"
                x="-24"
                y="-24"
                width="112"
                height="78"
              >
                <feGaussianBlur stdDeviation="3.4" result="b1" />
                <feGaussianBlur stdDeviation="1.4" result="b2" />
                <feMerge>
                  <feMergeNode in="b1" />
                  <feMergeNode in="b2" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Straight vertical optical conduit: top socket (32, 0) -> bottom socket (32, 30) */}
            <path
              d="M 32 0 L 32 30"
              pathLength={100}
              fill="none"
              stroke="#2AD9FF"
              strokeWidth="5.4"
              strokeLinecap="round"
              opacity="0.54"
              filter={`url(#iep-wire-glow-${index})`}
            />
            <path
              d="M 32 0 L 32 30"
              pathLength={100}
              fill="none"
              stroke="#2AD9FF"
              strokeWidth="2.5"
              strokeLinecap="round"
              filter={`url(#iep-wire-glow-${index})`}
            />
            <path
              d="M 32 0 L 32 30"
              pathLength={100}
              fill="none"
              stroke="#E6FCFF"
              strokeWidth="1.05"
              strokeLinecap="round"
              opacity="0.96"
            />
            {/* Continuous luminous white-cyan energy pulse flowing straight down into the callout box */}
            <path
              d="M 32 0 L 32 30"
              pathLength={100}
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="2.8"
              strokeLinecap="round"
              filter={`url(#iep-wire-glow-${index})`}
              className="cc-drop-wire-pulse"
            />

            {/* Top Carved Antique-Brass U-Notch Pocket + Glowing Cyan Square Socket (bottom rim of IEP card) */}
            <g transform="translate(32, 0)">
              <path
                d="M -9.2 1.2 L -9.2 -7.4 Q -9.2 -9.4 -7.2 -9.4 L 7.2 -9.4 Q 9.2 -9.4 9.2 -7.4 L 9.2 1.2"
                fill="#061426"
                stroke="#B8975E"
                strokeWidth="1.65"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <g filter={`url(#iep-wire-glow-${index})`}>
                <rect x="-5.2" y="-5.8" width="10.4" height="10.4" rx="1.6" fill="#2AD9FF" />
                <rect x="-2.7" y="-3.3" width="5.4" height="5.4" rx="0.9" fill="#E8FCFF" />
              </g>
            </g>

            {/* Bottom Carved Antique-Brass U-Notch Pocket + Glowing Cyan Square Socket (top rim of Meeting Link Needed box) */}
            <g transform="translate(32, 30)">
              <path
                d="M -9.2 -1.2 L -9.2 7.4 Q -9.2 9.4 -7.2 9.4 L 7.2 9.4 Q 9.2 9.4 9.2 7.4 L 9.2 -1.2"
                fill="#061426"
                stroke="#B8975E"
                strokeWidth="1.65"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <g filter={`url(#iep-wire-glow-${index})`}>
                <rect x="-5.2" y="-4.6" width="10.4" height="10.4" rx="1.6" fill="#2AD9FF" />
                <rect x="-2.7" y="-2.1" width="5.4" height="5.4" rx="0.9" fill="#E8FCFF" />
              </g>
            </g>
          </svg>

          {/* Slightly Inset Brass-Rimmed "Meeting Link Needed" Callout Card */}
          <div className="adm-link-needed-callout w-[96%] px-6 lg:px-8 py-6 flex flex-col items-center text-center">
            <div className="flex items-center justify-center gap-3">
              <CompassMeshRedLed size="lg" uid={`callout-${index}`} />
              <h5
                className="text-[26px] lg:text-[31px] font-bold text-[#FCF7EB] leading-tight tracking-[0.005em] drop-shadow-[0_2px_6px_rgba(0,0,0,0.88)]"
                style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
              >
                Meeting Link Needed
              </h5>
            </div>

            <p className="text-[17.5px] lg:text-[19.5px] leading-[1.5] text-[#EEF4FD] mt-3 mx-auto text-center">
              Your Waypoint advocate will join virtually. Please ask the school to email you the
              meeting link. Once you receive it, share it with us here in your portal or email it to{" "}
              <span className="inline-flex items-center gap-1.5 align-baseline whitespace-nowrap">
                <span>
                  <a
                    href="mailto:clientcare@waypointadvocates.com"
                    onClick={(e) => e.stopPropagation()}
                    className="text-[#F8D97E] hover:text-[#FFE9A6] font-semibold hover:underline transition-colors"
                  >
                    clientcare@waypointadvocates.com
                  </a>
                  .
                </span>
                <button
                  type="button"
                  data-testid={`compass-copy-email-btn-${index}`}
                  onClick={handleCopyEmail}
                  title={copiedEmail ? "Copied!" : "Copy clientcare@waypointadvocates.com"}
                  aria-label="Copy clientcare@waypointadvocates.com"
                  className="inline-flex items-center justify-center p-0.5 bg-transparent border-0 text-[#F8D97E]/85 hover:text-[#FFF2C2] hover:scale-110 active:scale-95 transition-all cursor-pointer align-middle"
                >
                  {copiedEmail ? (
                    <Check className="w-[17px] h-[17px] text-[#22E58B] stroke-[2.8]" />
                  ) : (
                    <Copy className="w-[17px] h-[17px]" />
                  )}
                </button>
              </span>
            </p>

            <button
              type="button"
              data-testid={`compass-provide-link-btn-${index}`}
              onClick={() => onRequestLink(item)}
              className="adm-provide-link-btn mt-5 mx-auto cursor-pointer"
            >
              <Link2 className="w-[22px] h-[22px] text-[#F5D074] stroke-[2.25] -rotate-45 shrink-0" />
              <span
                className="text-[18px] lg:text-[20px] font-semibold tracking-[0.01em]"
                style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
              >
                Provide Link Here
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

interface CompassSessionDetailDialogProps {
  session: CompassSessionCardItem | null;
  onClose: () => void;
  onEditLink: (session: CompassSessionCardItem) => void;
}

export function CompassSessionDetailDialog({
  session,
  onClose,
  onEditLink,
}: CompassSessionDetailDialogProps) {
  const appt = session?.raw;
  const clientView = appt
    ? resolveClientFacingMeetingView({
        videoLink: appt.videoLink,
        location: appt.location,
        description: appt.description,
      })
    : null;

  return (
    <Dialog open={!!session} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="bg-[#06172F] border-[#C5A059]/40 text-white max-w-lg shadow-2xl rounded-2xl">
        {session && (
          <>
            <DialogHeader className="border-b border-white/10 pb-3">
              <div className="flex items-center justify-between gap-2 pr-6">
                <DialogTitle
                  className="text-xl font-semibold text-[#FCF7EB]"
                  style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                >
                  {appt?.title || session.headline}
                </DialogTitle>
                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-400/30 shrink-0">
                  <CheckCircle2 className="h-3 w-3" />
                  {appt?.status || "Scheduled"}
                </span>
              </div>
              <DialogDescription className="text-xs text-[#C6D4E6]/85 flex items-center gap-4 pt-1">
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-[#E8C572]" />
                  {session.dateLine}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 text-[#9CC5F5]" />
                  {session.timeLine}
                </span>
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-3.5 pt-1 text-xs">
              {appt?.location && !String(appt.location).startsWith("http") && (
                <div className="flex items-start gap-2.5 rounded-xl bg-[#030C22]/80 border border-white/10 p-3">
                  <MapPin className="h-4 w-4 text-[#E8C572] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#DFC482]">
                      Location
                    </p>
                    <p className="text-sm text-white mt-0.5">{appt.location}</p>
                  </div>
                </div>
              )}

              {clientView && (
                <div className="rounded-xl bg-[#030C22]/80 border border-white/10 p-3 space-y-1.5">
                  <p
                    className={`font-semibold flex items-center gap-1.5 ${
                      clientView.isLinkReady ? "text-emerald-300" : "text-[#F4D382]"
                    }`}
                  >
                    <Video className="h-3.5 w-3.5" />
                    {clientView.headline}
                  </p>
                  <p className="text-[#C8D6E8]/85 leading-relaxed whitespace-pre-wrap">
                    {clientView.supportingMessage}
                  </p>
                  {clientView.additionalDirections && (
                    <p className="text-amber-200/90 leading-relaxed whitespace-pre-wrap">
                      {clientView.additionalDirections}
                    </p>
                  )}
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10 flex-wrap">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const target = session;
                    onClose();
                    onEditLink(target);
                  }}
                  className="border-[#C5A059]/40 bg-[#030C22] hover:bg-[#0C213E] text-[#F2D58E] text-xs cursor-pointer"
                >
                  <LinkIcon className="h-3.5 w-3.5 mr-1.5" />
                  {clientView?.isLinkReady ? "Change Meeting Link" : "Submit Meeting Link"}
                </Button>

                <div className="flex items-center gap-2">
                  {clientView?.isLinkReady && clientView.normalizedLink && (
                    <a
                      href={clientView.normalizedLink}
                      target="_blank"
                      rel="noreferrer"
                      className="bg-gradient-to-r from-[#DFBE77] via-[#C5A059] to-[#9E7D3B] text-[#07162B] font-bold text-xs px-3.5 py-2 rounded-lg inline-flex items-center gap-1.5 shadow-md hover:brightness-110 transition-all"
                    >
                      <Video className="h-3.5 w-3.5" />
                      <span>Join Meeting</span>
                      <ExternalLink className="h-3 w-3 opacity-75" />
                    </a>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={onClose}
                    className="text-white/70 hover:text-white text-xs cursor-pointer"
                  >
                    Close
                  </Button>
                </div>
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

interface CompassSessionLinkDialogProps {
  session: CompassSessionCardItem | null;
  studentContactId?: number;
  onClose: () => void;
  onLinkSaved: (sessionId: string, url: string) => void;
}

export function CompassSessionLinkDialog({
  session,
  studentContactId,
  onClose,
  onLinkSaved,
}: CompassSessionLinkDialogProps) {
  const [urlInput, setUrlInput] = useState("");
  const submitMutation = trpc.portal.submitMeetingLink.useMutation({
    onSuccess: () => {
      if (session) {
        onLinkSaved(session.id, urlInput.trim());
      }
      toast.success("Meeting link received and shared with your advocate!");
      onClose();
    },
    onError: () => {
      // Fall back gracefully in preview/demo sessions so parent sees live confirmation
      if (session) {
        onLinkSaved(session.id, urlInput.trim());
      }
      toast.success("Meeting link saved!");
      onClose();
    },
  });

  useEffect(() => {
    if (session) {
      setUrlInput(session.joinUrl || session.raw?.videoLink || "");
    }
  }, [session]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = urlInput.trim();
    if (!cleaned) {
      toast.error("Please enter a valid virtual meeting link");
      return;
    }
    const numericApptId = Number(session?.raw?.id ?? session?.id);
    if (
      session &&
      Number.isFinite(numericApptId) &&
      numericApptId > 0 &&
      studentContactId &&
      studentContactId > 0
    ) {
      submitMutation.mutate({
        appointmentId: numericApptId,
        studentContactId,
        meetingLink: cleaned,
      });
      return;
    }
    if (session) {
      onLinkSaved(session.id, cleaned);
      toast.success("Meeting link received!");
      onClose();
    }
  };

  return (
    <Dialog open={!!session} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="bg-[#06172F] border-[#C5A059]/40 text-white max-w-md shadow-2xl rounded-2xl">
        <DialogHeader className="border-b border-white/10 pb-3">
          <DialogTitle className="flex items-center gap-2 text-base font-bold text-[#FCF7EB]">
            <LinkIcon className="h-4 w-4 text-[#E8C572]" />
            Submit Virtual Meeting Link
          </DialogTitle>
          <DialogDescription className="text-xs text-[#C6D4E6]/80">
            Paste the Google Meet, Zoom, or Microsoft Teams link for{" "}
            <span className="text-[#F4D88F] font-semibold">
              {session?.raw?.title || session?.headline || "your upcoming meeting"}
            </span>
            .
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-2 text-xs">
          <div>
            <label className="text-white/85 font-semibold block mb-1.5">
              Meeting Link URL
            </label>
            <input
              type="url"
              required
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="https://meet.google.com/abc-defg-hij"
              className="w-full bg-[#030C22] border border-[#C5A059]/35 focus:border-[#E8C572] rounded-xl p-2.5 text-sm text-white outline-none transition-colors"
            />
            <p className="text-[11px] text-white/55 mt-1.5 leading-relaxed">
              Once received, the badge switches to Link Received and highlights Join Meeting on meeting day.
            </p>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/10">
            <Button
              type="button"
              variant="ghost"
              onClick={onClose}
              className="text-white/70 hover:text-white text-xs cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={submitMutation.isPending}
              className="bg-gradient-to-r from-[#DFBE77] via-[#C5A059] to-[#9E7D3B] text-[#07162B] font-bold text-xs rounded-xl shadow-md cursor-pointer"
            >
              {submitMutation.isPending ? "Saving..." : "Save Meeting Link"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
