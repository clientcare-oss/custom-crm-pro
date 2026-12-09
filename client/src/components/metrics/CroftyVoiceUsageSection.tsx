import React, { useState } from "react";
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import {
  Calendar,
  CheckCircle2,
  Compass,
  DollarSign,
  Download,
  Headphones,
  Info,
  Loader2,
  Repeat,
  ShieldAlert,
  Volume2,
} from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { CroftyVoiceMetricsTable } from "./CroftyVoiceMetricsTable";
import type {
  CroftyDatePreset,
  CroftyGroupBy,
} from "../../../../server/services/croftyVoiceDateRanges";

type TrendMetricKey =
  | "listenRatePct"
  | "totalPlaybacks"
  | "newGenerations"
  | "repeatListenerRatePct"
  | "taskCompletionWithListenPct"
  | "medianLatencyMs"
  | "failedAndAbandonedCount";

const TREND_METRIC_OPTIONS: Array<{
  key: TrendMetricKey;
  label: string;
  unit: string;
  isBar?: boolean;
}> = [
  { key: "listenRatePct", label: "Listen Rate (%)", unit: "%" },
  { key: "totalPlaybacks", label: "Intentional Playbacks", unit: "plays", isBar: true },
  { key: "newGenerations", label: "New Voice Generations", unit: "gens", isBar: true },
  { key: "repeatListenerRatePct", label: "Repeat Listeners (%)", unit: "%" },
  { key: "taskCompletionWithListenPct", label: "Task Completion After Listening (%)", unit: "%" },
  { key: "medianLatencyMs", label: "Median Time to Speak (ms)", unit: "ms" },
  { key: "failedAndAbandonedCount", label: "Failed & Abandoned", unit: "attempts", isBar: true },
];

const DATE_PRESETS: Array<{ value: CroftyDatePreset; label: string }> = [
  { value: "today", label: "Today" },
  { value: "last_7_days", label: "Last 7 Days" },
  { value: "this_week", label: "This Week" },
  { value: "last_30_days", label: "Last 30 Days" },
  { value: "this_month", label: "This Month" },
  { value: "last_month", label: "Last Month" },
  { value: "this_year", label: "This Year" },
  { value: "custom", label: "Custom Range" },
];

function fmtUsd(val: number): string {
  if (val === 0) return "$0.00";
  if (val < 0.01) return `$${val.toFixed(4)}`;
  return `$${val.toFixed(2)}`;
}

function fmtDeltaPts(delta: number | null): string | null {
  if (delta == null) return null;
  const sign = delta > 0 ? "+" : "";
  return `${sign}${delta} pts vs prev`;
}

export default function CroftyVoiceUsageSection() {
  const [preset, setPreset] = useState<CroftyDatePreset>("this_month");
  const [groupBy, setGroupBy] = useState<CroftyGroupBy>("day");
  const [customStartDate, setCustomStartDate] = useState<string>(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
  });
  const [customEndDate, setCustomEndDate] = useState<string>(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  });
  const [audience, setAudience] = useState<"all" | "parent" | "advocate">("all");
  const [customerId, setCustomerId] = useState<string>("all");
  const [pageId, setPageId] = useState<string>("all");
  const [compareWithPrevious, setCompareWithPrevious] = useState<boolean>(true);
  const [selectedTrend, setSelectedTrend] = useState<TrendMetricKey>("listenRatePct");

  const queryInput = {
    preset,
    groupBy,
    customStartDate: preset === "custom" ? customStartDate : undefined,
    customEndDate: preset === "custom" ? customEndDate : undefined,
    audience,
    customerId,
    pageId,
    compareWithPrevious,
  };

  const { data, isLoading, error } = trpc.croftyVoiceMetrics.getDashboard.useQuery(queryInput, {
    refetchInterval: 30000,
  });
  const utils = trpc.useUtils();

  const handleExportCsv = async () => {
    try {
      const res = await utils.croftyVoiceMetrics.exportReport.fetch(queryInput);
      const blob = new Blob([res.csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = res.filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      toast.success("Exported Crofty Voice Usage CSV");
    } catch (err: any) {
      toast.error(err?.message || "Export blocked or unavailable");
    }
  };

  const activeTrendDef =
    TREND_METRIC_OPTIONS.find((m) => m.key === selectedTrend) ?? TREND_METRIC_OPTIONS[0]!;

  return (
    <section aria-label="Crofty Voice Usage" className="space-y-5">
      {/* ── Section Header ── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-[#3A2C18] pb-3">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <Compass className="w-5 h-5 text-[#FFE394]" />
            <h2 className="text-lg sm:text-xl font-serif font-bold text-[#FFF4D4] tracking-wide">
              Crofty Voice Usage
            </h2>
            <span className="text-[10px] font-mono text-[#FFE394] bg-[#020A17] px-2 py-0.5 rounded-full border border-[#3A2C18] font-bold">
              PG-042 · VOICE
            </span>
            {data?.range.isIncomplete && (
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full border border-amber-400/50 bg-amber-950/60 text-amber-200">
                Period in progress
              </span>
            )}
          </div>
          <p className="text-xs text-[#C6B697] mt-0.5">
            Live CRM &amp; Parent Portal instrumentation across all 11 voice adoption, latency, listening-depth, task-completion, and billing metrics.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {data?.localOnlyModeActive && (
            <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/50 bg-emerald-950/60 px-2.5 py-1 text-[10.5px] font-mono font-bold text-emerald-300">
              <ShieldAlert className="w-3.5 h-3.5" />
              LOCAL-ONLY POLICY
            </span>
          )}
          <Button
            size="sm"
            variant="outline"
            onClick={() => void handleExportCsv()}
            disabled={!data || !data.exportPermitted}
            title={
              data && !data.exportPermitted
                ? "Analytics export is disabled under Local-Only AI policy"
                : "Download Crofty Voice Usage CSV"
            }
            className="h-8 px-3 rounded-xl border border-[#3A2C18] bg-[#020A17] text-[#D8C7A5] hover:bg-[#07162B] hover:text-[#FFF4D4] text-xs font-semibold gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5 text-[#DFBE77]" />
            <span>Export Voice CSV</span>
          </Button>
        </div>
      </div>

      {/* ── Dedicated Voice Filters Bar (Range, Independent Day/Week/Month Group, Audience, Customer, Page) ── */}
      <div className="bg-[#05142B]/90 border border-[#3A2C18] rounded-xl p-3 shadow-[0_8px_24px_rgba(0,0,0,0.85),inset_0_1px_1px_rgba(255,255,255,0.06)] space-y-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {/* Date Preset */}
          <Select value={preset} onValueChange={(v) => setPreset(v as CroftyDatePreset)}>
            <SelectTrigger className="h-8 w-36 bg-[#020A17] border border-[#3A2C18] text-xs text-[#FFF4D4] rounded-xl">
              <Calendar className="w-3.5 h-3.5 text-[#FFE394] mr-1 shrink-0" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="bg-[#05142B] border border-[#3A2C18] text-[#FFF4D4]">
              {DATE_PRESETS.map((p) => (
                <SelectItem key={p.value} value={p.value} className="text-xs">
                  {p.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* Custom Start/End Dates */}
          {preset === "custom" && (
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={customStartDate}
                onChange={(e) => setCustomStartDate(e.target.value)}
                className="h-8 rounded-xl border border-[#3A2C18] bg-[#020A17] px-2 text-xs text-[#FFF4D4]"
              />
              <span className="text-xs text-[#A69371]">to</span>
              <input
                type="date"
                value={customEndDate}
                onChange={(e) => setCustomEndDate(e.target.value)}
                className="h-8 rounded-xl border border-[#3A2C18] bg-[#020A17] px-2 text-xs text-[#FFF4D4]"
              />
            </div>
          )}

          {/* Independent Group By: Day / Week / Month */}
          <div className="inline-flex items-center rounded-xl border border-[#3A2C18] bg-[#020A17] p-0.5">
            {(["day", "week", "month"] as CroftyGroupBy[]).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGroupBy(g)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold capitalize cursor-pointer transition-all ${
                  groupBy === g
                    ? "bg-[#C5A059] text-[#07162B]"
                    : "text-[#C6B697] hover:text-[#FFF4D4]"
                }`}
              >
                {g}
              </button>
            ))}
          </div>

          {/* Audience Filter */}
          <Select
            value={audience}
            onValueChange={(v) => setAudience(v as "all" | "parent" | "advocate")}
          >
            <SelectTrigger className="h-8 w-36 bg-[#020A17] border border-[#3A2C18] text-xs text-[#FFF4D4] rounded-xl">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="bg-[#05142B] border border-[#3A2C18] text-[#FFF4D4]">
              <SelectItem value="all" className="text-xs">All Audiences</SelectItem>
              <SelectItem value="parent" className="text-xs">Parents (Portal)</SelectItem>
              <SelectItem value="advocate" className="text-xs">Advocates (CRM)</SelectItem>
            </SelectContent>
          </Select>

          {/* Customer Filter (cross-customer only for authorized Waypoint staff) */}
          {data?.canViewAllCustomers ? (
            <Select value={customerId} onValueChange={setCustomerId}>
              <SelectTrigger className="h-8 w-44 bg-[#020A17] border border-[#3A2C18] text-xs text-[#FFF4D4] rounded-xl">
                <SelectValue placeholder="All Customers" />
              </SelectTrigger>
              <SelectContent className="bg-[#05142B] border border-[#3A2C18] text-[#FFF4D4]">
                <SelectItem value="all" className="text-xs">All Customers</SelectItem>
                {(data?.availableCustomers ?? []).map((c) => (
                  <SelectItem key={c.customerId} value={c.customerId} className="text-xs">
                    {c.customerName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : data?.availableCustomers[0] ? (
            <span className="px-2.5 py-1 rounded-xl border border-[#3A2C18] bg-[#020A17] text-xs text-[#FFE394] font-semibold">
              {data.availableCustomers[0].customerName}
            </span>
          ) : null}

          {/* Page Filter */}
          <Select value={pageId} onValueChange={setPageId}>
            <SelectTrigger className="h-8 w-36 bg-[#020A17] border border-[#3A2C18] text-xs text-[#FFF4D4] rounded-xl">
              <SelectValue placeholder="All Pages" />
            </SelectTrigger>
            <SelectContent className="bg-[#05142B] border border-[#3A2C18] text-[#FFF4D4]">
              <SelectItem value="all" className="text-xs">All Pages</SelectItem>
              {(data?.availablePages ?? []).map((pid) => (
                <SelectItem key={pid} value={pid} className="text-xs font-mono">
                  {pid}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* Previous Period Comparison Toggle */}
          <button
            type="button"
            onClick={() => setCompareWithPrevious((v) => !v)}
            className={`h-8 px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 cursor-pointer ml-auto transition-all ${
              compareWithPrevious
                ? "bg-[#071E3D] text-[#FFE394] border-[#FFE394]/60"
                : "bg-[#020A17] text-[#A69371] border-[#3A2C18] hover:text-[#FFF4D4]"
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                compareWithPrevious ? "bg-[#FFE394]" : "bg-[#A69371]"
              }`}
            />
            <span>Compare Previous</span>
          </button>
        </div>

        {/* Active Date Window & Equal-Elapsed Comparison Readout */}
        {data && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#C6B697] pt-1 border-t border-[#3A2C18]/50">
            <span>
              Activity range:{" "}
              <strong className="text-[#FFF4D4]">{data.range.displayRange}</strong> ({data.range.timezone}, week starts Sunday)
              {data.range.isIncomplete && (
                <span className="ml-1.5 text-amber-300 font-semibold">· Incomplete</span>
              )}
            </span>
            {compareWithPrevious && (
              <span>
                Previous comparison:{" "}
                <strong className="text-[#E6D5B0]">{data.range.previousPeriod.displayRange}</strong>
                {data.range.previousPeriod.isEqualElapsed && " (equal elapsed time)"}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Loading / Error States */}
      {isLoading ? (
        <div className="h-44 rounded-xl bg-[#05142B]/90 border border-[#3A2C18] flex items-center justify-center gap-2 text-xs text-[#C6B697]">
          <Loader2 className="w-4 h-4 animate-spin text-[#FFE394]" />
          <span>Loading live Crofty Voice Usage metrics...</span>
        </div>
      ) : error || !data ? (
        <div className="rounded-xl bg-[#05142B]/90 border border-rose-500/40 p-5 text-xs text-rose-200">
          Unable to load Crofty Voice Usage metrics: {error?.message || "Unknown error"}
        </div>
      ) : !data.hasAnyRecordedActivity ? (
        /* Honest Empty State Before Tracking Begins — NEVER backfills fake data */
        <div className="rounded-xl bg-[#05142B]/90 border border-[#3A2C18] p-6 text-center space-y-2.5 shadow-[0_8px_24px_rgba(0,0,0,0.85)]">
          <Headphones className="w-8 h-8 text-[#DFBE77] mx-auto opacity-85" />
          <h3 className="font-serif text-base font-bold text-[#FFF4D4]">
            No Crofty Voice Activity Recorded Yet
          </h3>
          <p className="text-xs text-[#C6B697] max-w-xl mx-auto leading-relaxed">
            Tracking is live across both the CRM and Parent Portal. Metrics will populate automatically as Listen controls become visible, users tap Listen, audio plays, generations run, and linked tasks are completed. No sample or backfilled numbers are shown.
          </p>
          <div className="pt-1 text-[11px] font-mono text-[#A69371]">
            Billing cycle: {data.billingCycle.displayRange} · Monthly cost: $0.00 (0 generations)
          </div>
        </div>
      ) : (
        <>
          {/* ── 4 Headline Cards ── */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {/* 1. Listen Rate */}
            <div className="bg-[#05142B]/90 border border-[#3A2C18] hover:border-[#C5A059]/60 rounded-xl p-4 shadow-[0_8px_24px_rgba(0,0,0,0.85),inset_0_1px_1px_rgba(255,255,255,0.06)] space-y-2">
              <div className="flex items-center justify-between text-xs text-[#C6B697]">
                <span className="font-semibold">Listen Rate</span>
                <Volume2 className="w-4 h-4 text-[#DFBE77]" />
              </div>
              <div className="text-2xl font-serif font-black text-[#FFF4D4]">
                {data.headlines.listenRate.ratePct != null
                  ? `${data.headlines.listenRate.ratePct}%`
                  : "No eligible visits"}
              </div>
              <div className="text-[11px] font-mono text-[#FFE394]">
                {data.headlines.listenRate.denominator > 0
                  ? `${data.headlines.listenRate.numerator} of ${data.headlines.listenRate.denominator} visits`
                  : "0 eligible visits"}
              </div>
              {compareWithPrevious && fmtDeltaPts(data.headlines.listenRate.deltaPts) && (
                <div className="text-[11px] text-[#C6B697]">
                  {fmtDeltaPts(data.headlines.listenRate.deltaPts)}
                </div>
              )}
            </div>

            {/* 2. Repeat Listeners */}
            <div className="bg-[#05142B]/90 border border-[#3A2C18] hover:border-[#C5A059]/60 rounded-xl p-4 shadow-[0_8px_24px_rgba(0,0,0,0.85),inset_0_1px_1px_rgba(255,255,255,0.06)] space-y-2">
              <div className="flex items-center justify-between text-xs text-[#C6B697]">
                <span className="font-semibold">Repeat Listeners</span>
                <Repeat className="w-4 h-4 text-[#DFBE77]" />
              </div>
              <div className="text-2xl font-serif font-black text-[#FFF4D4]">
                {data.headlines.repeatListeners.ratePct != null
                  ? `${data.headlines.repeatListeners.ratePct}%`
                  : "No eligible visits"}
              </div>
              <div className="text-[11px] font-mono text-[#FFE394]">
                {data.headlines.repeatListeners.denominator > 0
                  ? `${data.headlines.repeatListeners.numerator} of ${data.headlines.repeatListeners.denominator} listeners`
                  : "0 unique listeners"}
              </div>
              {compareWithPrevious && fmtDeltaPts(data.headlines.repeatListeners.deltaPts) && (
                <div className="text-[11px] text-[#C6B697]">
                  {fmtDeltaPts(data.headlines.repeatListeners.deltaPts)}
                </div>
              )}
            </div>

            {/* 3. Task Completion After Listening */}
            <div className="bg-[#05142B]/90 border border-[#3A2C18] hover:border-[#C5A059]/60 rounded-xl p-4 shadow-[0_8px_24px_rgba(0,0,0,0.85),inset_0_1px_1px_rgba(255,255,255,0.06)] space-y-2">
              <div className="flex items-center justify-between text-xs text-[#C6B697]">
                <span className="font-semibold">Task Completion After Listening</span>
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="text-2xl font-serif font-black text-[#FFF4D4]">
                {data.headlines.taskCompletionAfterListening.ratePct != null
                  ? `${data.headlines.taskCompletionAfterListening.ratePct}%`
                  : "No eligible visits"}
              </div>
              <div className="text-[11px] font-mono text-emerald-300">
                {data.headlines.taskCompletionAfterListening.denominator > 0
                  ? `${data.headlines.taskCompletionAfterListening.numerator} of ${data.headlines.taskCompletionAfterListening.denominator} completed`
                  : "0 listened task visits"}
              </div>
              <div className="text-[11px] text-[#C6B697]">
                {data.metrics.taskCompletion.visibleNotPlayed.denominator > 0
                  ? `No listen: ${data.metrics.taskCompletion.visibleNotPlayed.numerator} of ${data.metrics.taskCompletion.visibleNotPlayed.denominator} (${data.metrics.taskCompletion.visibleNotPlayed.ratePct}%)`
                  : "No non-listen baseline yet"}
              </div>
            </div>

            {/* 4. Monthly Voice Cost (ALWAYS labeled with billing-cycle dates!) */}
            <div className="bg-[#05142B]/90 border border-[#C5A059]/55 hover:border-[#FFE394]/70 rounded-xl p-4 shadow-[0_8px_24px_rgba(0,0,0,0.85),inset_0_1px_1px_rgba(255,255,255,0.06)] space-y-2">
              <div className="flex items-center justify-between text-xs text-[#C6B697]">
                <span className="font-semibold">Monthly Voice Cost</span>
                <DollarSign className="w-4 h-4 text-[#FFE394]" />
              </div>
              <div className="text-2xl font-serif font-black text-[#FFE394]">
                {fmtUsd(data.headlines.monthlyVoiceCost.estimatedCostUsd)}
              </div>
              <div className="text-[11px] font-mono text-[#FFF4D4]">
                Cycle: {data.headlines.monthlyVoiceCost.billingCycleDisplay}
              </div>
              <div className="text-[11px] text-[#C6B697]">
                {data.headlines.monthlyVoiceCost.totalCreditsUsed.toLocaleString()} credits (
                {data.headlines.monthlyVoiceCost.creditsSource === "provider_reported"
                  ? "provider"
                  : "est."}
                ) · Extra: {fmtUsd(data.headlines.monthlyVoiceCost.extraChargesUsd)}
              </div>
            </div>
          </div>

          {/* ── One Selectable Trend Chart ── */}
          <div className="bg-[#05142B]/90 border border-[#3A2C18] rounded-xl p-4 shadow-[0_8px_24px_rgba(0,0,0,0.85),inset_0_1px_1px_rgba(255,255,255,0.06)] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-serif text-sm font-bold text-[#FFF4D4]">
                  Trend: {activeTrendDef.label}
                </h3>
                <p className="text-[11px] text-[#C6B697]">
                  Grouped by {groupBy} · Weighted from underlying counts · Incomplete buckets marked in tooltip
                </p>
              </div>
              <Select
                value={selectedTrend}
                onValueChange={(v) => setSelectedTrend(v as TrendMetricKey)}
              >
                <SelectTrigger className="h-8 w-64 bg-[#020A17] border border-[#3A2C18] text-xs text-[#FFF4D4] rounded-xl">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-[#05142B] border border-[#3A2C18] text-[#FFF4D4]">
                  {TREND_METRIC_OPTIONS.map((opt) => (
                    <SelectItem key={opt.key} value={opt.key} className="text-xs">
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={data.trend} margin={{ top: 10, right: 20, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E3354" />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: "#C6B697", fontSize: 11 }}
                    axisLine={{ stroke: "#3A2C18" }}
                  />
                  <YAxis
                    tick={{ fill: "#C6B697", fontSize: 11 }}
                    axisLine={{ stroke: "#3A2C18" }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#040E1E",
                      border: "1px solid #C5A059",
                      borderRadius: "10px",
                      fontSize: "12px",
                      color: "#FFF4D4",
                    }}
                    formatter={(value: unknown, _name: unknown, props: any) => {
                      const pt = props?.payload;
                      const suffix = pt?.isIncomplete ? " (incomplete)" : "";
                      if (value == null) return ["No eligible visits", activeTrendDef.label];
                      if (selectedTrend === "listenRatePct" && pt) {
                        return [
                          `${pt.listenNumerator} of ${pt.listenDenominator} · ${value}%${suffix}`,
                          activeTrendDef.label,
                        ];
                      }
                      if (selectedTrend === "repeatListenerRatePct" && pt) {
                        return [
                          `${pt.repeatNumerator} of ${pt.repeatDenominator} · ${value}%${suffix}`,
                          activeTrendDef.label,
                        ];
                      }
                      if (selectedTrend === "taskCompletionWithListenPct" && pt) {
                        return [
                          `${pt.taskWithListenNumerator} of ${pt.taskWithListenDenominator} · ${value}%${suffix}`,
                          activeTrendDef.label,
                        ];
                      }
                      return [`${value} ${activeTrendDef.unit}${suffix}`, activeTrendDef.label];
                    }}
                  />
                  {activeTrendDef.isBar ? (
                    <Bar
                      dataKey={selectedTrend}
                      fill="#C5A059"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={36}
                    />
                  ) : (
                    <Line
                      type="monotone"
                      dataKey={selectedTrend}
                      stroke="#FFE394"
                      strokeWidth={2.5}
                      dot={{ r: 3.5, fill: "#07162B", stroke: "#FFE394", strokeWidth: 2 }}
                      connectNulls={false}
                    />
                  )}
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* ── All 11 Metrics Detail Table + Sub-Views (Parents vs Advocates, Pages, Cost, Depth, Replays) ── */}
          <CroftyVoiceMetricsTable data={data} />
        </>
      )}

      {/* ── Transparent Unverified Billing / Policy Footnote ── */}
      {data && data.unverifiedNotices.length > 0 && (
        <div className="rounded-xl border border-[#3A2C18]/70 bg-[#020A17]/60 px-3.5 py-2.5 flex items-start gap-2 text-[11px] text-[#A69371]">
          <Info className="w-3.5 h-3.5 text-[#DFBE77] mt-0.5 shrink-0" />
          <div className="space-y-1">
            {data.unverifiedNotices.map((note, idx) => (
              <p key={idx}>{note}</p>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
