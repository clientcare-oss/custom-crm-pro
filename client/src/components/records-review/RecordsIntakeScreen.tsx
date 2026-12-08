import React, { useMemo, useState } from "react";
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  FileText,
  FolderOpen,
  History,
  RefreshCw,
  Settings,
  TrendingUp,
  Users,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { PreparedStudentRecordsBundle } from "../../../../server/services/recordsReviewBundle";
import {
  RreMasterAutomationConsole,
  type MasterOperatingMode,
} from "./RreMasterAutomationConsole";

const LAMP_ASSET_VERSION = "20261208-unified4k";

export type TubeLedStatus = "ready" | "processing" | "attention" | "missing" | "inactive";

interface PneumaticBucket {
  id: string;
  label: string;
  shortLabel: string;
  centerXPct: number;
  targetBinderStep: number;
  icon: React.ComponentType<{ className?: string }>;
  count: number;
  status: TubeLedStatus;
  files: Array<{
    fileId: number;
    fileName: string;
    documentType: string;
    documentDate: string | null;
    readablePages?: number;
    unreadablePages?: number;
  }>;
  statusNote: string;
}

interface RecordsIntakeScreenProps {
  studentId: number;
  studentFullName: string;
  activePageId: string;
  session: {
    status?: string | null;
    startedByName?: string | null;
    lastEditedByName?: string | null;
    lastEditedAt?: string | Date | null;
    updatedAt?: string | Date | null;
    linkedTaskId?: number | null;
    contributorHistoryJson?: string | null;
  } | null | undefined;
  bundle: PreparedStudentRecordsBundle | undefined;
  isLoadingBundle: boolean;
  isRefreshingBundle?: boolean;
  onRefreshBundle?: () => void;
  onSelectStep: (step: number) => void;
  onBackToStudent: () => void;
  onOpenDocumentsTab: () => void;
  operatingMode?: MasterOperatingMode;
  onSelectOperatingMode?: (mode: MasterOperatingMode) => void;
  onRunFullReview?: () => void;
  isSwitchingMode?: boolean;
  isRunningFullReview?: boolean;
  isLockedReadOnly?: boolean;
  livingConcernsCount?: number;
  openExceptionsCount?: number;
  aiRoutingMode?: string;
  activeJob?: {
    id: number;
    status: string;
    currentStage: number;
    progressPercent: number;
    progressLabel: string;
    aiPolicyMode: string;
  } | null;
}

// Pixel-verified 4K coordinates for the 5 Left Indicator Key brass plates & lamp sockets
const INDICATOR_KEY_ITEMS: Array<{
  status: TubeLedStatus;
  label: string;
  plateTopPct: number;
  socketCenterYPct: number;
}> = [
  { status: "ready", label: "Ready", plateTopPct: 34.4, socketCenterYPct: 38.95 },
  { status: "processing", label: "Processing", plateTopPct: 43.4, socketCenterYPct: 47.85 },
  { status: "attention", label: "Attention Required", plateTopPct: 52.5, socketCenterYPct: 56.95 },
  { status: "missing", label: "Missing", plateTopPct: 61.6, socketCenterYPct: 66.15 },
  { status: "inactive", label: "Inactive", plateTopPct: 70.8, socketCenterYPct: 75.25 },
];

// Pixel-verified horizontal centers of the 6 pneumatic glass tubes & collar lamp sockets
const TUBE_CENTER_XPCTS = [26.35, 35.0, 43.8, 52.55, 61.25, 69.9];

const LAMP_STATUS_TITLES: Record<TubeLedStatus, string> = {
  ready: "Ready",
  processing: "Processing",
  attention: "Attention Required",
  missing: "Missing",
  inactive: "Inactive",
};

function formatShortDate(raw: string | Date | null | undefined): string {
  if (!raw) {
    return new Date().toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  }
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return String(raw);
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

/** 4K photorealistic slim-bezel faceted Fresnel-grid nautical pilot lamp */
function FacetedPilotLamp({
  status,
  className = "",
  style,
}: {
  status: TubeLedStatus;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <img
      src={`/assets/records-review/lamps/lamp-${status}.png?v=${LAMP_ASSET_VERSION}`}
      alt={LAMP_STATUS_TITLES[status]}
      draggable={false}
      style={style}
      className={`wp-rre-lamp wp-rre-lamp-${status} ${className}`}
    />
  );
}

/** Precision machined 3D brass instrument needle pivoted over the semicircular readiness gauge */
function BrassGaugeNeedle({ angleDeg }: { angleDeg: number }) {
  return (
    <div
      style={{
        left: "85.82%",
        top: "41.80%",
        width: "min(1.6cqw, 2.84cqh)",
        height: "min(1.6cqw, 2.84cqh)",
      }}
      className="pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-1/2"
    >
      <div
        className="w-full h-full transition-transform duration-700 ease-out"
        style={{ transform: `rotate(${angleDeg}deg)` }}
      >
        <svg
          viewBox="-14 -92 28 112"
          className="overflow-visible w-full h-full"
          style={{
            position: "absolute",
            left: "50%",
            top: "50%",
            width: "min(2.0cqw, 3.55cqh)",
            height: "min(7.8cqw, 13.86cqh)",
            transform: "translate(-50%, -82%)",
            filter: "drop-shadow(0 3px 4px rgba(0, 0, 0, 0.85))",
          }}
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="wpRreNeedleBright" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#FFF8D6" />
              <stop offset="55%" stopColor="#F0C765" />
              <stop offset="100%" stopColor="#B8832A" />
            </linearGradient>
            <linearGradient id="wpRreNeedleShade" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#B07A22" />
              <stop offset="100%" stopColor="#4A2E07" />
            </linearGradient>
            <radialGradient id="wpRreHubCap" cx="38%" cy="32%" r="68%">
              <stop offset="0%" stopColor="#FFF5C8" />
              <stop offset="45%" stopColor="#D8A94B" />
              <stop offset="85%" stopColor="#7C5416" />
              <stop offset="100%" stopColor="#3B2406" />
            </radialGradient>
          </defs>
          {/* Left polished chamfer facet */}
          <polygon points="0,-88 -4.4,10 0,14" fill="url(#wpRreNeedleBright)" />
          {/* Right burnished shadow facet */}
          <polygon points="0,-88 0,14 4.4,10" fill="url(#wpRreNeedleShade)" />
          {/* Fine center specular ridge */}
          <line x1="0" y1="-85" x2="0" y2="8" stroke="#FFFCE8" strokeOpacity="0.6" strokeWidth="0.7" />
          {/* Domed brass center pivot boss */}
          <circle cx="0" cy="0" r="8.2" fill="url(#wpRreHubCap)" stroke="#3D2607" strokeWidth="1.2" />
          <circle cx="0" cy="0" r="3.4" fill="#2A1905" fillOpacity="0.45" />
        </svg>
      </div>
    </div>
  );
}

/**
 * Step 01: 4K Photorealistic Pneumatic Records Intake Cockpit (PG-056-S01)
 * Precision-calibrated over `rre-intake-shell-4k.webp` with slim-bezel faceted Fresnel-grid
 * pilot lamps, machined brass needle gauge, live vault buckets, and advocate handoff history.
 */
export function RecordsIntakeScreen({
  studentFullName,
  activePageId,
  session,
  bundle,
  isLoadingBundle,
  isRefreshingBundle = false,
  onRefreshBundle,
  onSelectStep,
  onBackToStudent,
  onOpenDocumentsTab,
  operatingMode = "guided",
  onSelectOperatingMode,
  onRunFullReview,
  isSwitchingMode = false,
  isRunningFullReview = false,
  isLockedReadOnly = false,
  livingConcernsCount = 0,
  openExceptionsCount = 0,
  aiRoutingMode = "cloud_approved",
  activeJob = null,
}: RecordsIntakeScreenProps) {
  const [highlightFilter, setHighlightFilter] = useState<TubeLedStatus | null>(null);
  const [inspectedBucket, setInspectedBucket] = useState<PneumaticBucket | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [rightPanelView, setRightPanelView] = useState<"inventory" | "summary">("inventory");

  const buckets = useMemo<PneumaticBucket[]>(() => {
    const docs = bundle?.documents ?? [];
    const indexedByFile = new Map(
      (bundle?.indexedDocuments ?? []).map((idx) => [idx.fileId, idx])
    );

    const mapFiles = (list: typeof docs) =>
      list.map((d) => {
        const idx = indexedByFile.get(d.fileId);
        return {
          fileId: d.fileId,
          fileName: d.fileName,
          documentType: d.documentType,
          documentDate: d.documentDate,
          readablePages: idx?.readablePageCount,
          unreadablePages: idx?.unreadablePageCount,
        };
      });

    const evalStatus = (
      list: typeof docs,
      required: boolean,
      optionalLabel: string
    ): { status: TubeLedStatus; note: string } => {
      if (isLoadingBundle || isRefreshingBundle) {
        return { status: "processing", note: "Scanning & indexing vault files…" };
      }
      if (list.length === 0) {
        return required
          ? { status: "missing", note: "No file uploaded yet — upload in Documents" }
          : { status: "inactive", note: optionalLabel };
      }
      const relatedIdx = list
        .map((d) => indexedByFile.get(d.fileId))
        .filter((x): x is NonNullable<typeof x> => Boolean(x));

      const hasWarning = relatedIdx.some(
        (idx) =>
          idx.status === "unavailable" ||
          idx.unreadablePageCount > 0 ||
          idx.overallStatus === "failed"
      );
      if (hasWarning) {
        return {
          status: "attention",
          note: "Some pages/files need verification or OCR check",
        };
      }
      return { status: "ready", note: `${list.length} record(s) indexed & ready` };
    };

    const currentIepDocs = docs.filter((d) => d.recordGroup === "current_iep");
    const prevIepDocs = docs.filter((d) => d.recordGroup === "historical_iep");
    const evalDocs = docs.filter(
      (d) =>
        (d.recordGroup === "school_evaluation" || d.recordGroup === "outside_evaluation") &&
        !/progress/i.test(d.fileName) &&
        !/progress/i.test(d.documentType)
    );
    const progressDocs = docs.filter(
      (d) => /progress/i.test(d.fileName) || /progress/i.test(d.documentType)
    );
    const concernDocs = docs.filter(
      (d) => /concern|parent/i.test(d.fileName) || /concern/i.test(d.documentType)
    );
    const usedIds = new Set([
      ...currentIepDocs.map((d) => d.fileId),
      ...prevIepDocs.map((d) => d.fileId),
      ...evalDocs.map((d) => d.fileId),
      ...progressDocs.map((d) => d.fileId),
      ...concernDocs.map((d) => d.fileId),
    ]);
    const otherDocs = docs.filter((d) => !usedIds.has(d.fileId));

    const st0 = evalStatus(currentIepDocs, true, "Missing Current IEP");
    const st1 = evalStatus(prevIepDocs, false, "No previous IEPs on file");
    const st2 = evalStatus(evalDocs, false, "No evaluations uploaded yet");
    const st3 = evalStatus(progressDocs, false, "No progress reports uploaded");
    const st4 =
      isLoadingBundle || isRefreshingBundle || isRunningFullReview
        ? { status: "processing" as TubeLedStatus, note: "Aggregating living parent concerns across CRM…" }
        : livingConcernsCount > 0 || concernDocs.length > 0
        ? {
            status: "ready" as TubeLedStatus,
            note: `${livingConcernsCount} living registry concern(s) · ${concernDocs.length} uploaded file(s)`,
          }
        : { status: "inactive" as TubeLedStatus, note: "Auto-aggregates on Step 03 or Run Full Review" };
    const st5 = evalStatus(otherDocs, false, "No uncategorized records");

    return [
      {
        id: "current_iep",
        label: "Current IEP",
        shortLabel: "Current IEP (Latest)",
        centerXPct: TUBE_CENTER_XPCTS[0],
        targetBinderStep: 5,
        icon: FileText,
        count: currentIepDocs.length,
        status: st0.status,
        files: mapFiles(currentIepDocs),
        statusNote: st0.note,
      },
      {
        id: "previous_ieps",
        label: "Previous IEPs",
        shortLabel: `Previous IEPs (${prevIepDocs.length})`,
        centerXPct: TUBE_CENTER_XPCTS[1],
        targetBinderStep: 5,
        icon: FileText,
        count: prevIepDocs.length,
        status: st1.status,
        files: mapFiles(prevIepDocs),
        statusNote: st1.note,
      },
      {
        id: "evaluations",
        label: "Evaluations & Reports",
        shortLabel: `Evaluations (${evalDocs.length})`,
        centerXPct: TUBE_CENTER_XPCTS[2],
        targetBinderStep: 4,
        icon: ClipboardCheck,
        count: evalDocs.length,
        status: st2.status,
        files: mapFiles(evalDocs),
        statusNote: st2.note,
      },
      {
        id: "progress_data",
        label: "Progress Data",
        shortLabel: `Progress Reports (${progressDocs.length})`,
        centerXPct: TUBE_CENTER_XPCTS[3],
        targetBinderStep: 4,
        icon: TrendingUp,
        count: progressDocs.length,
        status: st3.status,
        files: mapFiles(progressDocs),
        statusNote: st3.note,
      },
      {
        id: "parent_concerns",
        label: "Parent Concerns",
        shortLabel:
          livingConcernsCount + concernDocs.length > 0
            ? `Parent Concerns (${Math.max(livingConcernsCount, concernDocs.length)})`
            : "Parent Concerns (Living)",
        centerXPct: TUBE_CENTER_XPCTS[4],
        targetBinderStep: 3,
        icon: Users,
        count: Math.max(livingConcernsCount, concernDocs.length),
        status: st4.status,
        files: mapFiles(concernDocs),
        statusNote: st4.note,
      },
      {
        id: "other_records",
        label: "Other Records",
        shortLabel: `Other Records (${otherDocs.length})`,
        centerXPct: TUBE_CENTER_XPCTS[5],
        targetBinderStep: 4,
        icon: FolderOpen,
        count: otherDocs.length,
        status: st5.status,
        files: mapFiles(otherDocs),
        statusNote: st5.note,
      },
    ];
  }, [bundle, isLoadingBundle, isRefreshingBundle, livingConcernsCount, isRunningFullReview]);

  const readiness = useMemo<{
    label: string;
    angleDeg: number;
    lampStatus: TubeLedStatus;
  }>(() => {
    if (isLoadingBundle || isRefreshingBundle) {
      return {
        label: "PROCESSING…",
        angleDeg: -20,
        lampStatus: "processing",
      };
    }
    const readyCount = buckets.filter((b) => b.status === "ready").length;
    const missingCount = buckets.filter((b) => b.status === "missing").length;
    const attentionCount = buckets.filter((b) => b.status === "attention").length;

    if (missingCount > 0 && readyCount === 0) {
      return {
        label: "UPLOAD RECORDS",
        angleDeg: -56,
        lampStatus: "missing",
      };
    }
    if (attentionCount > 0) {
      return {
        label: "ATTENTION REQUIRED",
        angleDeg: 18,
        lampStatus: "attention",
      };
    }
    if (missingCount > 0) {
      return {
        label: "PARTIAL RECORDS",
        angleDeg: 8,
        lampStatus: "attention",
      };
    }
    return {
      label: "READY FOR REVIEW",
      angleDeg: 54,
      lampStatus: "ready",
    };
  }, [buckets, isLoadingBundle, isRefreshingBundle]);

  const bucketStatusCounts = useMemo(() => {
    const counts: Record<TubeLedStatus, number> = {
      ready: 0,
      processing: 0,
      attention: 0,
      missing: 0,
      inactive: 0,
    };
    for (const b of buckets) counts[b.status] += 1;
    return counts;
  }, [buckets]);

  const totalReadablePages = bundle?.summary.totalReadablePages ?? 0;

  const ocrRecoveredPages = useMemo(
    () =>
      (bundle?.indexedDocuments ?? []).reduce(
        (sum, idx) => sum + (idx.ocrRecoveredPageCount || 0),
        0
      ),
    [bundle?.indexedDocuments]
  );

  const historyEntries = useMemo(() => {
    if (!session?.contributorHistoryJson) return [];
    try {
      const parsed = JSON.parse(session.contributorHistoryJson);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }, [session?.contributorHistoryJson]);

  const lastUpdatedText = formatShortDate(session?.lastEditedAt || session?.updatedAt);
  const totalDocs = bundle?.summary.totalDocuments ?? 0;
  const readyDocs = bundle?.summary.readyCount ?? 0;
  const preparedLabel =
    isLoadingBundle || isRefreshingBundle
      ? "Scanning Vault Records…"
      : totalDocs === 0
      ? "No Records Prepared Yet"
      : `Records Prepared · ${readyDocs}/${totalDocs} Indexed`;

  return (
    <>
        {/* ── LEFT PANEL: INDICATOR KEY (Obsidian Navy Header + 5 Brushed Brass Lamp Plates) ── */}
        <div
          style={{ left: "2.1%", top: "25.2%", width: "15.1%", height: "5.8%" }}
          className="pointer-events-none absolute z-20 flex items-center justify-center"
        >
          <span className="wp-rre-serif font-bold text-[clamp(14px,1.32cqw,26px)] tracking-[0.06em] text-[#FCE6AA] drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]">
            INDICATOR KEY
          </span>
        </div>

        {INDICATOR_KEY_ITEMS.map((item) => {
          const isActiveFilter = highlightFilter === item.status;
          const matchCount = bucketStatusCounts[item.status];
          return (
            <React.Fragment key={item.status}>
              {/* 4K Slim-Bezel Faceted Fresnel-Grid Pilot Lamp seated directly over socket */}
              <div
                style={{
                  left: "4.78%",
                  top: `${item.socketCenterYPct}%`,
                  width: "min(3.05cqw, 5.42cqh)",
                  height: "min(3.05cqw, 5.42cqh)",
                  transform: "translate(-50%, -50%)",
                }}
                className="pointer-events-none absolute z-20"
              >
                <FacetedPilotLamp status={item.status} className="w-full h-full" />
              </div>

              {/* Clickable Brushed Brass Indicator Key Plate */}
              <button
                type="button"
                onClick={() =>
                  setHighlightFilter((curr) => (curr === item.status ? null : item.status))
                }
                style={{
                  left: "2.1%",
                  top: `${item.plateTopPct}%`,
                  width: "15.1%",
                  height: "8.6%",
                }}
                className={`absolute z-20 flex items-center cursor-pointer transition-all rounded-xs ${
                  isActiveFilter
                    ? "ring-2 ring-[#FFE598] bg-amber-300/18 shadow-[inset_0_0_12px_rgba(255,229,152,0.35)]"
                    : "hover:bg-amber-200/[0.08]"
                }`}
                title={`Filter pneumatic tubes matching ${item.label} (${matchCount})`}
              >
                <span
                  style={{ left: "32.5%", width: "63%" }}
                  className="absolute text-left wp-rre-serif font-extrabold text-[clamp(13.5px,1.2cqw,23px)] leading-[1.05] text-[#1C1104] drop-shadow-[0_1px_0_rgba(255,244,210,0.6)]"
                >
                  = {item.label}
                </span>
                {matchCount > 0 && (
                  <span
                    className={`absolute right-[0.4cqw] top-[0.3cqw] px-[0.36cqw] py-[0.06cqw] rounded-full font-mono text-[clamp(11px,0.82cqw,15px)] font-bold leading-none ${
                      isActiveFilter
                        ? "bg-[#1C1104] text-[#FFE598]"
                        : "bg-[#1C1104]/15 text-[#2D1C08]"
                    }`}
                  >
                    {matchCount}
                  </span>
                )}
              </button>
            </React.Fragment>
          );
        })}

        {/* ── CENTER HEADER & STUDENT NAMEPLATE ── */}
        <div
          style={{ left: "34.8%", top: "23.0%", width: "26.2%", height: "5.0%" }}
          className="pointer-events-none absolute z-20 flex items-center justify-center text-center"
        >
          <h1 className="wp-rre-serif font-bold text-[clamp(22px,2.2cqw,42px)] text-[#FFF4D2] tracking-wide drop-shadow-[0_2px_5px_rgba(0,0,0,0.95)]">
            Records Intake
          </h1>
        </div>

        <div
          style={{ left: "37.7%", top: "29.0%", width: "20.6%", height: "3.7%" }}
          className="pointer-events-none absolute z-20 flex items-center justify-center text-center"
        >
          <span className="wp-rre-serif font-extrabold text-[clamp(17px,1.68cqw,32px)] text-[#1A1004] truncate px-[0.65cqw] drop-shadow-[0_1px_0_rgba(255,246,216,0.65)]">
            {studentFullName}
          </span>
        </div>

        {/* High-Contrast Smoked Translucent Date Strip Below Student Nameplate */}
        <div
          style={{ left: "37.7%", top: "33.3%", width: "20.6%", height: "2.8%" }}
          className="pointer-events-none absolute z-20 flex items-center justify-center"
        >
          <div className="inline-flex items-center gap-[0.38cqw] px-[0.75cqw] py-[0.16cqw] rounded-full bg-[#040D1B]/76 border border-[#DFBE77]/28 text-[clamp(12.5px,1.05cqw,20px)] text-[#F2E6C9] drop-shadow">
            <Calendar className="w-[1.05cqw] h-[1.05cqw] text-[#E6C574] shrink-0" />
            <span className="truncate">Last updated {lastUpdatedText}</span>
          </div>
        </div>

        {/* ── MECHANICAL MASTER AUTOMATION KEY (GUIDED | ASSISTED | FULLY AUTOMATED) + RUN FULL REVIEW ── */}
        {onSelectOperatingMode && onRunFullReview && (
          <RreMasterAutomationConsole
            operatingMode={operatingMode}
            onSelectMode={onSelectOperatingMode}
            onRunFullReview={onRunFullReview}
            isSwitchingMode={isSwitchingMode}
            isRunningFullReview={isRunningFullReview}
            isLockedReadOnly={isLockedReadOnly}
            activeJob={activeJob}
            openExceptionsCount={openExceptionsCount}
            aiRoutingMode={aiRoutingMode}
          />
        )}

        {/* ── 6 GLASS PNEUMATIC TUBES + SLIM-BEZEL FACETED FRESNEL PILOT LAMPS ── */}
        {buckets.map((bucket) => {
          const Icon = bucket.icon;
          const dimmed = highlightFilter && bucket.status !== highlightFilter;
          const isEmpty = bucket.count === 0;
          return (
            <React.Fragment key={bucket.id}>
              {/* Parchment Canister Ink-Printed Category & Live Count */}
              <button
                type="button"
                onClick={() => setInspectedBucket(bucket)}
                style={{
                  left: `${bucket.centerXPct - 3.4}%`,
                  top: "53.5%",
                  width: "6.8%",
                  height: "17.5%",
                }}
                title={`${bucket.label}: ${bucket.statusNote}`}
                className={`group absolute z-20 rounded-sm flex flex-col items-center justify-center px-[0.2cqw] text-center cursor-pointer transition-all hover:bg-amber-950/[0.08] ${
                  dimmed ? "opacity-30" : isEmpty ? "opacity-80 hover:opacity-100" : "opacity-100"
                }`}
              >
                <Icon className="w-[2.1cqw] h-[2.1cqw] stroke-[1.9] text-[#221608] mb-[0.32cqw] group-hover:scale-105 transition-transform drop-shadow-[0_1px_0_rgba(255,248,225,0.5)]" />
                <span className="wp-rre-serif font-extrabold text-[clamp(12.5px,1.1cqw,21px)] leading-[1.08] text-[#1A1004]">
                  {bucket.label}
                </span>
                <span className="mt-[0.28cqw] text-[clamp(11.5px,0.9cqw,17px)] font-bold tracking-wide text-[#4E3514]">
                  {bucket.count > 0
                    ? `${bucket.count} ${bucket.count === 1 ? "file" : "files"}`
                    : "None yet"}
                </span>
              </button>

              {/* 4K Slim-Bezel Faceted Fresnel-Grid Pilot Lamp Centered Over Collar Socket */}
              <div
                style={{
                  left: `${bucket.centerXPct}%`,
                  top: "79.35%",
                  width: "min(2.55cqw, 4.53cqh)",
                  height: "min(2.55cqw, 4.53cqh)",
                  transform: "translate(-50%, -50%)",
                }}
                className={`pointer-events-none absolute z-20 transition-opacity ${
                  dimmed ? "opacity-25" : "opacity-100"
                }`}
              >
                <FacetedPilotLamp status={bucket.status} className="w-full h-full" />
              </div>
            </React.Fragment>
          );
        })}

        {/* Bottom Manifold Engraved Brass Base Plate */}
        <div
          style={{ left: "36.2%", top: "82.8%", width: "24.8%", height: "2.8%" }}
          className="pointer-events-none absolute z-20 flex items-center justify-center"
        >
          <span className="wp-rre-serif font-extrabold text-[clamp(13.5px,1.18cqw,22px)] text-[#1B1105] drop-shadow-[0_1px_0_rgba(255,245,214,0.6)]">
            {preparedLabel}
          </span>
        </div>

        {/* ── RIGHT PANEL: RECORDS READINESS GAUGE + REVIEW INVENTORY ── */}
        {/* Top Navy Header Box with Interactive < and > View Chevrons */}
        <button
          type="button"
          onClick={() =>
            setRightPanelView((v) => (v === "inventory" ? "summary" : "inventory"))
          }
          title="Switch right panel view"
          style={{ left: "74.6%", top: "24.7%", width: "2.4%", height: "3.4%" }}
          className="absolute z-20 flex items-center justify-center text-[#F2D58B] hover:text-white cursor-pointer transition-colors"
        >
          <ChevronLeft className="w-[1.05cqw] h-[1.05cqw] stroke-[2.5]" />
        </button>

        <div
          style={{ left: "77.6%", top: "24.7%", width: "16.4%", height: "3.4%" }}
          className="pointer-events-none absolute z-20 flex items-center justify-center"
        >
          <span className="wp-rre-serif font-bold text-[clamp(13px,1.18cqw,23px)] tracking-[0.06em] text-[#FCE6AA] drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]">
            RECORDS READINESS
          </span>
        </div>

        <button
          type="button"
          onClick={() =>
            setRightPanelView((v) => (v === "inventory" ? "summary" : "inventory"))
          }
          title="Switch right panel view"
          style={{ left: "94.6%", top: "24.7%", width: "2.4%", height: "3.4%" }}
          className="absolute z-20 flex items-center justify-center text-[#F2D58B] hover:text-white cursor-pointer transition-colors"
        >
          <ChevronRight className="w-[1.05cqw] h-[1.05cqw] stroke-[2.5]" />
        </button>

        {/* Precision 3D Machined Brass Needle Pivoted Over Brass Rivet Hub */}
        <BrassGaugeNeedle angleDeg={readiness.angleDeg} />

        {/* Readiness Status Lamp Socket + Brushed Brass Plaque Label */}
        <div
          style={{
            left: "78.70%",
            top: "45.85%",
            width: "min(2.55cqw, 4.53cqh)",
            height: "min(2.55cqw, 4.53cqh)",
            transform: "translate(-50%, -50%)",
          }}
          className="pointer-events-none absolute z-20"
        >
          <FacetedPilotLamp status={readiness.lampStatus} className="w-full h-full" />
        </div>

        <div
          style={{ left: "80.5%", top: "43.3%", width: "14.5%", height: "4.9%" }}
          className="pointer-events-none absolute z-20 flex items-center justify-center"
        >
          <span className="wp-rre-serif font-extrabold text-[clamp(13px,1.16cqw,22px)] tracking-wide text-[#1A1004] drop-shadow-[0_1px_0_rgba(255,245,214,0.6)] truncate">
            {readiness.label}
          </span>
        </div>

        {/* Review Inventory / Readiness Summary Brass Header Bar */}
        <div
          style={{ left: "77.2%", top: "51.4%", width: "17.0%", height: "3.5%" }}
          className="pointer-events-none absolute z-20 flex items-center justify-center"
        >
          <span className="wp-rre-serif font-extrabold text-[clamp(13px,1.16cqw,22px)] tracking-[0.06em] text-[#1A1004] drop-shadow-[0_1px_0_rgba(255,245,214,0.6)]">
            {rightPanelView === "inventory" ? "REVIEW INVENTORY" : "READINESS SUMMARY"}
          </span>
        </div>

        {/* Lower-Right Obsidian Navy Console Interior */}
        <div
          style={{ left: "74.9%", top: "55.8%", width: "23.3%", height: "25.0%" }}
          className="absolute z-20 flex flex-col justify-between py-[0.35cqw] px-[0.45cqw]"
        >
          {rightPanelView === "inventory" ? (
            <div className="flex-1 flex flex-col justify-between divide-y divide-[#C5A059]/18">
              {buckets.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setInspectedBucket(b)}
                  className="w-full flex-1 flex items-center justify-between gap-[0.45cqw] px-[0.45cqw] hover:bg-white/[0.08] text-left cursor-pointer transition-colors"
                >
                  <span className="wp-rre-serif text-[clamp(13.5px,1.2cqw,22px)] font-medium text-[#F4EBD6] truncate drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]">
                    {b.shortLabel}
                  </span>
                  <FacetedPilotLamp
                    status={b.status}
                    className="w-[1.52cqw] h-[1.52cqw] shrink-0"
                  />
                </button>
              ))}
            </div>
          ) : (
            <div className="flex-1 flex flex-col justify-between px-[0.4cqw] py-[0.3cqw] text-[#EFE6D2]">
              <div className="space-y-[0.4cqw] text-[clamp(13px,1.08cqw,20px)]">
                <div className="flex items-center justify-between border-b border-[#C5A059]/18 pb-[0.26cqw]">
                  <span className="text-[#C8B99B]">Indexed Documents</span>
                  <span className="font-mono font-bold text-[#8CF5B8]">
                    {readyDocs} / {totalDocs}
                  </span>
                </div>
                <div className="flex items-center justify-between border-b border-[#C5A059]/18 pb-[0.26cqw]">
                  <span className="text-[#C8B99B]">Readable Pages</span>
                  <span className="font-mono font-bold text-[#FFF3D1]">
                    {totalReadablePages}
                  </span>
                </div>
                <div className="flex items-center justify-between border-b border-[#C5A059]/18 pb-[0.26cqw]">
                  <span className="text-[#C8B99B]">OCR Scanned Pages</span>
                  <span className="font-mono font-bold text-[#93C5FD]">
                    {ocrRecoveredPages}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#C8B99B]">Last Advocate</span>
                  <span className="font-semibold text-[#FFE394] truncate max-w-[55%]">
                    {session?.lastEditedByName || session?.startedByName || "Unassigned"}
                  </span>
                </div>
              </div>

              {onRefreshBundle && (
                <button
                  type="button"
                  onClick={onRefreshBundle}
                  disabled={isRefreshingBundle}
                  className="w-full h-[2.45cqw] rounded border border-[#C5A059]/60 bg-[#081C38] hover:bg-[#102E57] text-[#FFE394] font-semibold text-[clamp(12.5px,1.02cqw,19px)] flex items-center justify-center gap-[0.35cqw] cursor-pointer transition-colors"
                >
                  <RefreshCw
                    className={`w-[0.95cqw] h-[0.95cqw] ${isRefreshingBundle ? "animate-spin" : ""}`}
                  />
                  <span>{isRefreshingBundle ? "Re-scanning Vault…" : "Re-scan Vault PDFs"}</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* ── BOTTOM COMMAND BAR ── */}
        <button
          type="button"
          data-crofty-target="rre-upload-records"
          onClick={onOpenDocumentsTab}
          style={{ left: "20.0%", top: "89.2%", width: "11.4%", height: "7.4%" }}
          className="absolute z-20 flex items-center justify-center gap-[0.42cqw] rounded-full hover:brightness-110 hover:bg-white/[0.06] active:scale-[0.98] transition-all cursor-pointer px-[0.45cqw]"
        >
          <Settings className="w-[1.55cqw] h-[1.55cqw] text-[#1A1004] shrink-0" />
          <span className="wp-rre-serif font-extrabold text-[clamp(12.5px,1.08cqw,20px)] leading-[1.06] text-[#1A1004] text-left drop-shadow-[0_1px_0_rgba(255,245,214,0.55)]">
            Manage
            <br />
            Documents
          </span>
        </button>

        <button
          type="button"
          data-crofty-target="rre-begin-review"
          onClick={() => {
            if (operatingMode === "fully_automated" && onRunFullReview && !isLockedReadOnly) {
              onRunFullReview();
            } else {
              onSelectStep(2);
            }
          }}
          disabled={isRunningFullReview}
          style={{ left: "32.5%", top: "88.2%", width: "36.2%", height: "9.2%" }}
          className="wp-rre-begin-btn absolute z-20 flex items-center justify-center gap-[0.6cqw] rounded-full active:scale-[0.99] transition-all cursor-pointer disabled:opacity-70"
        >
          <span className="wp-rre-serif font-extrabold text-[clamp(18px,1.65cqw,32px)] tracking-[0.06em] text-[#FFF9E4] drop-shadow-[0_2px_5px_rgba(0,0,0,0.95)]">
            {isRunningFullReview
              ? `RUNNING PIPELINE (${activeJob?.progressPercent ?? 10}%)`
              : operatingMode === "fully_automated"
              ? "RUN FULL REVIEW"
              : operatingMode === "assisted"
              ? "START ASSISTED REVIEW"
              : "BEGIN RECORDS REVIEW"}
          </span>
          <ChevronRight className="w-[1.75cqw] h-[1.75cqw] text-[#FFF9E4] stroke-[2.6] drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]" />
        </button>

        <button
          type="button"
          onClick={() => setHistoryOpen(true)}
          style={{ left: "70.0%", top: "89.2%", width: "13.0%", height: "7.4%" }}
          className="absolute z-20 flex items-center justify-center gap-[0.42cqw] rounded-full hover:brightness-110 hover:bg-white/[0.06] active:scale-[0.98] transition-all cursor-pointer px-[0.45cqw]"
        >
          <History className="w-[1.55cqw] h-[1.55cqw] text-[#1A1004] shrink-0" />
          <span className="wp-rre-serif font-extrabold text-[clamp(12.5px,1.08cqw,20px)] leading-[1.06] text-[#1A1004] text-left drop-shadow-[0_1px_0_rgba(255,245,214,0.55)]">
            Review
            <br />
            History
          </span>
        </button>

      {/* Pneumatic Tube Category Inspector Dialog */}
      <Dialog open={Boolean(inspectedBucket)} onOpenChange={(o) => !o && setInspectedBucket(null)}>
        <DialogContent className="bg-[#06152B] border border-[#C5A059]/60 text-[#FFF4D4] max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-serif text-xl text-[#FFF4D4] flex items-center gap-2.5">
              {inspectedBucket && (
                <FacetedPilotLamp status={inspectedBucket.status} className="w-6 h-6 shrink-0" />
              )}
              <span>
                {inspectedBucket?.label} ({inspectedBucket?.count ?? 0})
              </span>
            </DialogTitle>
            <DialogDescription className="text-sm text-[#C6B697]">
              {inspectedBucket?.statusNote}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
            {inspectedBucket && inspectedBucket.files.length > 0 ? (
              inspectedBucket.files.map((f) => (
                <div
                  key={f.fileId}
                  className="p-3 rounded-lg bg-[#030D1C] border border-[#3A2C18] flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-base font-medium text-[#FFF4D4] truncate">
                      {f.fileName}
                    </div>
                    <div className="text-sm text-[#C6B697]">
                      {f.documentType}
                      {f.documentDate ? ` · ${f.documentDate}` : ""}
                      {typeof f.readablePages === "number"
                        ? ` · ${f.readablePages} readable page(s)`
                        : ""}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const target = inspectedBucket.targetBinderStep || 4;
                      setInspectedBucket(null);
                      onSelectStep(target);
                    }}
                    className="px-3 py-1.5 rounded bg-[#DFBE77] text-[#07162B] font-bold text-sm cursor-pointer shrink-0 hover:brightness-105"
                  >
                    Read in Binder
                  </button>
                </div>
              ))
            ) : (
              <div className="p-4 rounded-lg bg-[#030D1C] border border-[#3A2C18] text-sm text-[#C6B697]">
                No files in this pneumatic vault tube yet. Click Manage Documents to upload files into {studentFullName}&apos;s vault.
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 pt-2">
            {onRefreshBundle ? (
              <button
                type="button"
                onClick={onRefreshBundle}
                disabled={isRefreshingBundle}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-white/15 text-sm text-[#C8D6E8] hover:bg-white/10 cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${isRefreshingBundle ? "animate-spin" : ""}`} />
                Re-scan Vault
              </button>
            ) : (
              <span />
            )}

            <button
              type="button"
              onClick={onOpenDocumentsTab}
              className="px-3.5 py-2 rounded-lg border border-[#C5A059]/60 text-sm text-[#FFE394] hover:bg-white/10 cursor-pointer"
            >
              Open Student Documents
            </button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Multi-Advocate Handoff History Dialog */}
      <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
        <DialogContent className="bg-[#06152B] border border-[#C5A059]/60 text-[#FFF4D4] max-w-md">
          <DialogHeader>
            <DialogTitle className="font-serif text-xl text-[#FFF4D4]">
              Review History &amp; Advocate Handoff
            </DialogTitle>
            <DialogDescription className="text-sm text-[#C6B697]">
              {studentFullName} · Started by {session?.startedByName || "Advocate"} · Last updated by{" "}
              {session?.lastEditedByName || "Advocate"}
              {session?.linkedTaskId ? ` · Linked Task #${session.linkedTaskId}` : ""}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2 max-h-64 overflow-y-auto">
            {historyEntries.length > 0 ? (
              [...historyEntries].reverse().map((h: any, idx: number) => (
                <div
                  key={idx}
                  className="px-3 py-2.5 rounded-lg bg-[#030D1C] border border-[#3A2C18] flex items-center justify-between gap-2 text-sm"
                >
                  <div>
                    <span className="font-semibold text-[#FFE394]">{h.userName}</span>
                    <span className="text-[#C6B697]">
                      {" "}
                      · Step {String(h.step).padStart(2, "0")} ({h.status})
                    </span>
                  </div>
                  <span className="text-xs text-[#94A3B8] shrink-0">
                    {formatShortDate(h.at)}
                  </span>
                </div>
              ))
            ) : (
              <p className="text-sm text-[#C6B697] py-3">
                Initial session created for {studentFullName}. Step transitions save automatically for seamless advocate handoff.
              </p>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
