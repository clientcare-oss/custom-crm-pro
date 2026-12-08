import React, { useMemo, useState } from "react";
import {
  Calendar,
  ChevronRight,
  ClipboardCheck,
  FileText,
  FolderOpen,
  History,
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
import { RecordsReviewTopRail } from "./RecordsReviewTopRail";
import type { PreparedStudentRecordsBundle } from "../../../../server/services/recordsReviewBundle";

export type TubeLedStatus = "ready" | "processing" | "attention" | "missing" | "inactive";

interface PneumaticBucket {
  id: string;
  label: string;
  shortLabel: string;
  centerXPct: number;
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
  onSelectStep: (step: number) => void;
  onBackToStudent: () => void;
  onOpenDocumentsTab: () => void;
}

// Calibrated 4K coordinates for Left Indicator Key plates & socket centers on rre-intake-shell-4k.webp
const INDICATOR_KEY_ITEMS: Array<{
  status: TubeLedStatus;
  label: string;
  plateTopPct: number;
  socketCenterYPct: number;
}> = [
  { status: "ready", label: "Ready", plateTopPct: 34.4, socketCenterYPct: 38.55 },
  { status: "processing", label: "Processing", plateTopPct: 43.5, socketCenterYPct: 47.7 },
  { status: "attention", label: "Attention Required", plateTopPct: 52.6, socketCenterYPct: 56.9 },
  { status: "missing", label: "Missing", plateTopPct: 61.8, socketCenterYPct: 66.1 },
  { status: "inactive", label: "Inactive", plateTopPct: 71.0, socketCenterYPct: 75.3 },
];

// Horizontal centers of the 6 pneumatic tubes & base collar lamp sockets on rre-intake-shell-4k.webp
const TUBE_CENTER_XPCTS = [26.3, 35.05, 43.8, 52.55, 61.25, 70.0];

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

/** 4K photorealistic faceted Fresnel-grid nautical pilot lamp */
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
      src={`/assets/records-review/lamps/lamp-${status}.png`}
      alt={LAMP_STATUS_TITLES[status]}
      draggable={false}
      style={style}
      className={`wp-rre-lamp wp-rre-lamp-${status} ${className}`}
    />
  );
}

/**
 * Step 01: 4K Photorealistic Pneumatic Records Intake Cockpit (PG-056-S01)
 * Precision-calibrated over `rre-intake-shell-4k.webp` with faceted Fresnel-grid
 * pilot lamps, etched antique brass gauges, live vault buckets, and advocate handoff history.
 */
export function RecordsIntakeScreen({
  studentFullName,
  activePageId,
  session,
  bundle,
  isLoadingBundle,
  onSelectStep,
  onBackToStudent,
  onOpenDocumentsTab,
}: RecordsIntakeScreenProps) {
  const [highlightFilter, setHighlightFilter] = useState<TubeLedStatus | null>(null);
  const [inspectedBucket, setInspectedBucket] = useState<PneumaticBucket | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);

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
      if (isLoadingBundle) {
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
    const st4 = evalStatus(concernDocs, false, "Completed inside Step 03 or upload notes");
    const st5 = evalStatus(otherDocs, false, "No uncategorized records");

    return [
      {
        id: "current_iep",
        label: "Current IEP",
        shortLabel: "Current IEP (Latest)",
        centerXPct: TUBE_CENTER_XPCTS[0],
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
          concernDocs.length > 0
            ? `Parent Concerns (${concernDocs.length})`
            : "Parent Concerns (Intake)",
        centerXPct: TUBE_CENTER_XPCTS[4],
        icon: Users,
        count: concernDocs.length,
        status: st4.status,
        files: mapFiles(concernDocs),
        statusNote: st4.note,
      },
      {
        id: "other_records",
        label: "Other Records",
        shortLabel: `Other Records (${otherDocs.length})`,
        centerXPct: TUBE_CENTER_XPCTS[5],
        icon: FolderOpen,
        count: otherDocs.length,
        status: st5.status,
        files: mapFiles(otherDocs),
        statusNote: st5.note,
      },
    ];
  }, [bundle, isLoadingBundle]);

  const readiness = useMemo<{
    label: string;
    angleDeg: number;
    lampStatus: TubeLedStatus;
  }>(() => {
    if (isLoadingBundle) {
      return {
        label: "PROCESSING…",
        angleDeg: -22,
        lampStatus: "processing",
      };
    }
    const readyCount = buckets.filter((b) => b.status === "ready").length;
    const missingCount = buckets.filter((b) => b.status === "missing").length;
    const attentionCount = buckets.filter((b) => b.status === "attention").length;

    if (missingCount > 0 && readyCount === 0) {
      return {
        label: "UPLOAD RECORDS",
        angleDeg: -58,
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
    return {
      label: "READY FOR REVIEW",
      angleDeg: 52,
      lampStatus: "ready",
    };
  }, [buckets, isLoadingBundle]);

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
  const preparedLabel = isLoadingBundle
    ? "Scanning Vault Records…"
    : `${bundle?.summary.readyCount ?? 0} Indexed · ${bundle?.summary.totalDocuments ?? 0} Total Records`;

  return (
    <div className="wp-rre-viewport">
      <div className="wp-rre-stage">
        <img
          src="/assets/records-review/rre-intake-shell-4k.webp"
          alt="Waypoint Advocates Records Intake Pneumatic Cockpit"
          className="wp-rre-backdrop-img"
          draggable={false}
        />

        <RecordsReviewTopRail
          mode="intake"
          activeStep={1}
          activePageId={activePageId}
          onSelectStep={onSelectStep}
          onBackToStudent={onBackToStudent}
        />

        {/* ── LEFT PANEL: INDICATOR KEY (Brushed Brass Plaque + 5 Lamp Nameplates) ── */}
        <div
          style={{ left: "1.9%", top: "24.5%", width: "15.2%", height: "6.2%" }}
          className="pointer-events-none absolute z-20 flex items-center justify-center"
        >
          <span className="wp-rre-serif font-extrabold text-[1.02cqw] tracking-[0.07em] text-[#1C1206] drop-shadow-[0_1px_0_rgba(255,244,212,0.55)]">
            INDICATOR KEY
          </span>
        </div>

        {INDICATOR_KEY_ITEMS.map((item) => {
          const isActiveFilter = highlightFilter === item.status;
          return (
            <React.Fragment key={item.status}>
              {/* 4K Faceted Fresnel-Grid Pilot Lamp seated directly inside each recessed socket */}
              <div
                style={{
                  left: "4.85%",
                  top: `${item.socketCenterYPct}%`,
                  width: "2.55cqw",
                  height: "2.55cqw",
                  transform: "translate(-50%, -50%)",
                }}
                className="pointer-events-none absolute z-20"
              >
                <FacetedPilotLamp status={item.status} className="w-full h-full" />
              </div>

              {/* Clickable Brushed Brass Plate Overlay */}
              <button
                type="button"
                onClick={() =>
                  setHighlightFilter((curr) => (curr === item.status ? null : item.status))
                }
                style={{
                  left: "2.2%",
                  top: `${item.plateTopPct}%`,
                  width: "14.8%",
                  height: "8.6%",
                }}
                className={`absolute z-20 flex items-center cursor-pointer transition-all rounded-xs ${
                  isActiveFilter
                    ? "ring-1 ring-[#FFE394] bg-amber-300/15"
                    : "hover:bg-amber-200/[0.08]"
                }`}
                title={`Filter pneumatic tubes matching ${item.label}`}
              >
                <span
                  style={{ left: "30.5%", width: "66%" }}
                  className="absolute text-left wp-rre-serif font-extrabold text-[0.88cqw] leading-[1.08] text-[#1A1005] drop-shadow-[0_1px_0_rgba(255,245,215,0.55)]"
                >
                  = {item.label}
                </span>
              </button>
            </React.Fragment>
          );
        })}

        {/* ── CENTER HEADER & STUDENT NAMEPLATE ── */}
        <div
          style={{ left: "35.0%", top: "23.0%", width: "25.8%", height: "5.2%" }}
          className="pointer-events-none absolute z-20 flex items-center justify-center text-center"
        >
          <h1 className="wp-rre-serif font-bold text-[1.58cqw] text-[#FFF1CC] tracking-wide drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]">
            Records Intake
          </h1>
        </div>

        <div
          style={{ left: "37.6%", top: "28.9%", width: "20.8%", height: "3.9%" }}
          className="pointer-events-none absolute z-20 flex items-center justify-center text-center"
        >
          <span className="wp-rre-serif font-extrabold text-[1.2cqw] text-[#1C1206] truncate px-[0.7cqw] drop-shadow-[0_1px_0_rgba(255,245,215,0.6)]">
            {studentFullName}
          </span>
        </div>

        <div
          style={{ left: "37.6%", top: "33.2%", width: "20.8%", height: "2.6%" }}
          className="pointer-events-none absolute z-20 flex items-center justify-center gap-[0.35cqw] text-[0.72cqw] text-[#EFE2C2] drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]"
        >
          <Calendar className="w-[0.78cqw] h-[0.78cqw] text-[#DFBE77] shrink-0" />
          <span className="truncate">Last updated {lastUpdatedText}</span>
        </div>

        {/* ── 6 GLASS PNEUMATIC TUBES + FACETED FRESNEL PILOT LAMPS ── */}
        {buckets.map((bucket) => {
          const Icon = bucket.icon;
          const dimmed = highlightFilter && bucket.status !== highlightFilter;
          return (
            <React.Fragment key={bucket.id}>
              {/* Parchment Canister Ink-Stamped Title & File Count */}
              <button
                type="button"
                onClick={() => setInspectedBucket(bucket)}
                style={{
                  left: `${bucket.centerXPct - 3.1}%`,
                  top: "53.5%",
                  width: "6.2%",
                  height: "17.8%",
                }}
                title={`${bucket.label}: ${bucket.statusNote}`}
                className={`absolute z-20 rounded-sm flex flex-col items-center justify-center px-[0.25cqw] text-center cursor-pointer transition-all hover:bg-amber-900/[0.08] ${
                  dimmed ? "opacity-35" : "opacity-100"
                }`}
              >
                <Icon className="w-[1.55cqw] h-[1.55cqw] stroke-[1.9] text-[#281B0B] mb-[0.35cqw] drop-shadow-[0_1px_0_rgba(255,250,235,0.5)]" />
                <span className="wp-rre-serif font-extrabold text-[0.78cqw] leading-[1.12] text-[#1A1005]">
                  {bucket.label}
                </span>
                <span className="mt-[0.32cqw] px-[0.42cqw] py-[0.06cqw] rounded-full border border-[#5B3E17]/35 bg-[#3A270F]/10 text-[#2E1E0B] font-mono font-bold text-[0.64cqw]">
                  {bucket.count}
                </span>
              </button>

              {/* 4K Faceted Fresnel-Grid Pilot Lamp Centered Inside Bottom Brass Collar Socket */}
              <div
                style={{
                  left: `${bucket.centerXPct}%`,
                  top: "78.95%",
                  width: "2.25cqw",
                  height: "2.25cqw",
                  transform: "translate(-50%, -50%)",
                }}
                className={`pointer-events-none absolute z-20 transition-opacity ${
                  dimmed ? "opacity-30" : "opacity-100"
                }`}
              >
                <FacetedPilotLamp status={bucket.status} className="w-full h-full" />
              </div>
            </React.Fragment>
          );
        })}

        {/* Bottom Manifold Engraved Brass Base Plate */}
        <div
          style={{ left: "35.8%", top: "82.9%", width: "25.4%", height: "2.8%" }}
          className="pointer-events-none absolute z-20 flex items-center justify-center"
        >
          <span className="wp-rre-serif font-bold text-[0.82cqw] text-[#1D1206] drop-shadow-[0_1px_0_rgba(255,244,212,0.55)]">
            {preparedLabel}
          </span>
        </div>

        {/* ── RIGHT PANEL: RECORDS READINESS GAUGE + REVIEW INVENTORY ── */}
        {/* Right Top Brass Plaque: RECORDS READINESS */}
        <div
          style={{ left: "78.2%", top: "24.4%", width: "15.6%", height: "3.6%" }}
          className="pointer-events-none absolute z-20 flex items-center justify-center"
        >
          <span className="wp-rre-serif font-extrabold text-[0.86cqw] tracking-[0.06em] text-[#1B1105] drop-shadow-[0_1px_0_rgba(255,244,212,0.55)]">
            RECORDS READINESS
          </span>
        </div>

        {/* Machined Brass Tapered Needle Pivoted Exactly Over Gauge Brass Center Rivet */}
        <div
          style={{ left: "85.85%", top: "41.2%", width: "0.9cqw", height: "0.9cqw" }}
          className="pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-1/2"
        >
          <div
            className="origin-bottom transition-transform duration-700 ease-out"
            style={{
              width: "0.38cqw",
              height: "5.2cqw",
              marginLeft: "0.26cqw",
              marginTop: "-4.75cqw",
              transform: `rotate(${readiness.angleDeg}deg)`,
            }}
          >
            <div
              className="w-full h-full drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)]"
              style={{
                background: "linear-gradient(90deg, #FEF3C7 0%, #D97706 58%, #451A03 100%)",
                clipPath: "polygon(50% 0%, 100% 100%, 0% 100%)",
              }}
            />
          </div>
          {/* Machined Brass Hub Cap */}
          <div className="absolute inset-[0.12cqw] rounded-full bg-gradient-to-br from-[#FDE68A] via-[#C59B41] to-[#6B4B16] border border-[#3B2606] shadow-sm" />
        </div>

        {/* Readiness Status Lamp Socket + Brass Plaque Label */}
        <div
          style={{
            left: "78.7%",
            top: "47.0%",
            width: "2.2cqw",
            height: "2.2cqw",
            transform: "translate(-50%, -50%)",
          }}
          className="pointer-events-none absolute z-20"
        >
          <FacetedPilotLamp status={readiness.lampStatus} className="w-full h-full" />
        </div>

        <div
          style={{ left: "80.5%", top: "43.8%", width: "14.3%", height: "4.5%" }}
          className="pointer-events-none absolute z-20 flex items-center justify-center"
        >
          <span className="wp-rre-serif font-extrabold text-[0.86cqw] tracking-wide text-[#1A1005] drop-shadow-[0_1px_0_rgba(255,244,212,0.55)] truncate">
            {readiness.label}
          </span>
        </div>

        {/* Review Inventory Brass Header Bar */}
        <div
          style={{ left: "77.3%", top: "51.4%", width: "17.0%", height: "3.7%" }}
          className="pointer-events-none absolute z-20 flex items-center justify-center"
        >
          <span className="wp-rre-serif font-extrabold text-[0.85cqw] tracking-[0.06em] text-[#1A1005] drop-shadow-[0_1px_0_rgba(255,244,212,0.55)]">
            REVIEW INVENTORY
          </span>
        </div>

        {/* Live 6-Bucket Inventory Checklist inside Navy Frame */}
        <div
          style={{ left: "75.2%", top: "56.5%", width: "22.8%", height: "24.0%" }}
          className="absolute z-20 flex flex-col justify-between py-[0.35cqw] px-[0.35cqw]"
        >
          {buckets.map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => setInspectedBucket(b)}
              className="w-full flex items-center justify-between gap-[0.4cqw] px-[0.45cqw] py-[0.14cqw] rounded hover:bg-white/10 text-left cursor-pointer transition-colors"
            >
              <span className="text-[0.8cqw] font-medium text-[#EFE6D2] truncate">
                {b.shortLabel}
              </span>
              <FacetedPilotLamp
                status={b.status}
                className="w-[1.28cqw] h-[1.28cqw] shrink-0"
              />
            </button>
          ))}
        </div>

        {/* ── BOTTOM COMMAND BAR ── */}
        <button
          type="button"
          onClick={onOpenDocumentsTab}
          style={{ left: "20.1%", top: "89.2%", width: "11.3%", height: "7.4%" }}
          className="absolute z-20 flex items-center justify-center gap-[0.38cqw] rounded-full hover:brightness-110 hover:bg-white/[0.06] active:scale-[0.98] transition-all cursor-pointer px-[0.55cqw]"
        >
          <Settings className="w-[1.2cqw] h-[1.2cqw] text-[#1D1205] shrink-0" />
          <span className="wp-rre-serif font-extrabold text-[0.74cqw] leading-[1.08] text-[#1C1104] text-left drop-shadow-[0_1px_0_rgba(255,244,212,0.45)]">
            Manage Documents
          </span>
        </button>

        <button
          type="button"
          onClick={() => onSelectStep(2)}
          style={{ left: "32.5%", top: "88.2%", width: "36.2%", height: "9.2%" }}
          className="absolute z-20 flex items-center justify-center gap-[0.55cqw] rounded-full hover:brightness-115 active:scale-[0.99] transition-all cursor-pointer"
        >
          <span className="wp-rre-serif font-extrabold text-[1.28cqw] tracking-[0.06em] text-[#FFF8E1] drop-shadow-[0_2px_4px_rgba(0,0,0,0.92)]">
            BEGIN RECORDS REVIEW
          </span>
          <ChevronRight className="w-[1.35cqw] h-[1.35cqw] text-[#FFF8E1] stroke-[2.6]" />
        </button>

        <button
          type="button"
          onClick={() => setHistoryOpen(true)}
          style={{ left: "70.0%", top: "89.2%", width: "12.6%", height: "7.4%" }}
          className="absolute z-20 flex items-center justify-center gap-[0.38cqw] rounded-full hover:brightness-110 hover:bg-white/[0.06] active:scale-[0.98] transition-all cursor-pointer px-[0.55cqw]"
        >
          <History className="w-[1.2cqw] h-[1.2cqw] text-[#1D1205] shrink-0" />
          <span className="wp-rre-serif font-extrabold text-[0.74cqw] leading-[1.08] text-[#1C1104] text-left drop-shadow-[0_1px_0_rgba(255,244,212,0.45)]">
            Review History
          </span>
        </button>
      </div>

      {/* Pneumatic Tube Category Inspector Dialog */}
      <Dialog open={Boolean(inspectedBucket)} onOpenChange={(o) => !o && setInspectedBucket(null)}>
        <DialogContent className="bg-[#06152B] border border-[#C5A059]/60 text-[#FFF4D4] max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-serif text-lg text-[#FFF4D4] flex items-center gap-2.5">
              {inspectedBucket && (
                <FacetedPilotLamp status={inspectedBucket.status} className="w-6 h-6 shrink-0" />
              )}
              <span>
                {inspectedBucket?.label} ({inspectedBucket?.count ?? 0})
              </span>
            </DialogTitle>
            <DialogDescription className="text-xs text-[#C6B697]">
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
                    <div className="text-sm font-medium text-[#FFF4D4] truncate">
                      {f.fileName}
                    </div>
                    <div className="text-xs text-[#C6B697]">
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
                      setInspectedBucket(null);
                      onSelectStep(4);
                    }}
                    className="px-2.5 py-1 rounded bg-[#DFBE77] text-[#07162B] font-bold text-xs cursor-pointer shrink-0"
                  >
                    Inspect
                  </button>
                </div>
              ))
            ) : (
              <div className="p-4 rounded-lg bg-[#030D1C] border border-[#3A2C18] text-xs text-[#C6B697]">
                No files in this pneumatic vault tube yet. Click Manage Documents to upload files into {studentFullName}'s vault.
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onOpenDocumentsTab}
              className="px-3 py-1.5 rounded-lg border border-[#C5A059]/60 text-xs text-[#FFE394] hover:bg-white/10 cursor-pointer"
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
            <DialogTitle className="font-serif text-lg text-[#FFF4D4]">
              Review History & Advocate Handoff
            </DialogTitle>
            <DialogDescription className="text-xs text-[#C6B697]">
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
                  className="px-3 py-2 rounded-lg bg-[#030D1C] border border-[#3A2C18] flex items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <span className="font-semibold text-[#FFE394]">{h.userName}</span>
                    <span className="text-[#C6B697]"> · Step {String(h.step).padStart(2, "0")} ({h.status})</span>
                  </div>
                  <span className="text-[11px] text-[#94A3B8] shrink-0">
                    {formatShortDate(h.at)}
                  </span>
                </div>
              ))
            ) : (
              <p className="text-xs text-[#C6B697] py-3">
                Initial session created for {studentFullName}. Step transitions save automatically for seamless advocate handoff.
              </p>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
