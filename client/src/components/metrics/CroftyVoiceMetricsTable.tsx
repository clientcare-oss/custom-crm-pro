import React, { useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  Building2,
  CheckCircle2,
  Clock,
  Layers,
  Repeat,
  Users,
  Volume2,
} from "lucide-react";
import type { CroftyVoiceDashboardPayload, RateStat } from "../../../../server/services/croftyVoiceMetricsAnalytics";

interface CroftyVoiceMetricsTableProps {
  data: CroftyVoiceDashboardPayload;
}

function fmtRateWithCounts(
  stat: RateStat,
  unit: string,
  emptyText = "No eligible visits"
): string {
  if (stat.denominator === 0 || stat.ratePct == null) return emptyText;
  return `${stat.numerator} of ${stat.denominator} ${unit} · ${stat.ratePct}%`;
}

function fmtMs(ms: number | null): string {
  if (ms == null) return "—";
  if (ms < 1000) return `${ms} ms`;
  return `${(ms / 1000).toFixed(2)} s`;
}

function fmtUsd(val: number): string {
  if (val === 0) return "$0.00";
  if (val < 0.01) return `$${val.toFixed(4)}`;
  return `$${val.toFixed(2)}`;
}

function fmtCreditsSource(src: string): string {
  if (src === "provider_reported") return "Provider-reported";
  if (src === "mixed") return "Mixed (reported + est.)";
  if (src === "estimated") return "Estimated";
  return "No usage";
}

type DetailTab = "all_11" | "audience" | "pages" | "cost" | "depth" | "replays";

export function CroftyVoiceMetricsTable({ data }: CroftyVoiceMetricsTableProps) {
  const [activeTab, setActiveTab] = useState<DetailTab>("all_11");
  const { metrics, audienceComparison, billingCycle } = data;

  const elevenRows: Array<{
    num: string;
    metric: string;
    primary: string;
    detail: string;
  }> = [
    {
      num: "01",
      metric: "Listen-button usage",
      primary: fmtRateWithCounts(metrics.listenButtonUsage, "visits"),
      detail: "Eligible visits with ≥1 intentional Listen tap (each visit counted once)",
    },
    {
      num: "02",
      metric: "Total playbacks",
      primary: `${metrics.totalPlaybacks.userInitiated.toLocaleString()} intentional`,
      detail: `Saved: ${metrics.totalPlaybacks.savedClips} · New: ${metrics.totalPlaybacks.newlyGenerated} · Replays: ${metrics.totalPlaybacks.intentionalReplays} · Auto greetings (separate): ${metrics.totalPlaybacks.automaticGreetings}`,
    },
    {
      num: "03",
      metric: "New voice generations",
      primary: `${metrics.newGenerations.count.toLocaleString()} created`,
      detail:
        metrics.newGenerations.byProvider.length > 0
          ? metrics.newGenerations.byProvider
              .map((p) => `${p.provider}: ${p.count} (${fmtUsd(p.estimatedCostUsd)} est.)`)
              .join(" · ")
          : "Saved clip replays add 0 generations",
    },
    {
      num: "04",
      metric: "Repeat listeners",
      primary: fmtRateWithCounts(metrics.repeatListeners, "listeners", "No eligible listeners"),
      detail: "Unique intentional listeners who also listened on an earlier distinct visit (full history)",
    },
    {
      num: "05",
      metric: "Listen rate by page",
      primary:
        metrics.listenRateByPage.length > 0
          ? `${metrics.listenRateByPage.length} active page${metrics.listenRateByPage.length === 1 ? "" : "s"}`
          : "No eligible visits",
      detail:
        metrics.listenRateByPage.length > 0
          ? metrics.listenRateByPage
              .slice(0, 3)
              .map(
                (p) =>
                  `${p.pageId}: ${p.tappedVisits}/${p.visibleVisits} (${p.ratePct != null ? `${p.ratePct}%` : "—"})`
              )
              .join(" · ")
          : "Per-page breakdown populates once Listen appears on a screen",
    },
    {
      num: "06",
      metric: "Time until Crofty speaks",
      primary:
        metrics.timeToSpeak.overall.count > 0
          ? `Median ${fmtMs(metrics.timeToSpeak.overall.medianMs)} · P90 ${fmtMs(metrics.timeToSpeak.overall.p90Ms)}`
          : "No playbacks yet",
      detail: `Saved (${metrics.timeToSpeak.saved.count}): med ${fmtMs(metrics.timeToSpeak.saved.medianMs)}, p90 ${fmtMs(metrics.timeToSpeak.saved.p90Ms)} · New (${metrics.timeToSpeak.newlyGenerated.count}): med ${fmtMs(metrics.timeToSpeak.newlyGenerated.medianMs)}, p90 ${fmtMs(metrics.timeToSpeak.newlyGenerated.p90Ms)}`,
    },
    {
      num: "07",
      metric: "Failed or abandoned plays",
      primary:
        metrics.failedOrAbandoned.totalTapAttempts > 0
          ? `${metrics.failedOrAbandoned.failedBeforeStart} failed · ${metrics.failedOrAbandoned.abandonedWhileWaiting} abandoned`
          : "No tap attempts",
      detail: `Of ${metrics.failedOrAbandoned.totalTapAttempts} tap attempts: ${metrics.failedOrAbandoned.startedCount} started · ${metrics.failedOrAbandoned.failedBeforeStart} technical fail (${metrics.failedOrAbandoned.failedRatePct ?? 0}%) · ${metrics.failedOrAbandoned.abandonedWhileWaiting} abandoned (${metrics.failedOrAbandoned.abandonedRatePct ?? 0}%) · ${metrics.failedOrAbandoned.unknownOutcome} unknown`,
    },
    {
      num: "08",
      metric: `Voice cost per customer (${billingCycle.displayRange})`,
      primary: `${fmtUsd(data.headlines.monthlyVoiceCost.estimatedCostUsd)} (${fmtCreditsSource(data.headlines.monthlyVoiceCost.creditsSource)})`,
      detail: `Credits: ${data.headlines.monthlyVoiceCost.totalCreditsUsed.toLocaleString()} · Included: ${fmtUsd(data.headlines.monthlyVoiceCost.includedUsageUsd)} · Extra charges: ${fmtUsd(data.headlines.monthlyVoiceCost.extraChargesUsd)} · Remaining allowance: ${data.headlines.monthlyVoiceCost.remainingAllowanceCredits != null ? data.headlines.monthlyVoiceCost.remainingAllowanceCredits.toLocaleString() : "Unknown"}`,
    },
    {
      num: "09",
      metric: "How much people listen to",
      primary:
        metrics.listeningDepth.shortPrompts.count + metrics.listeningDepth.longerExplanations.count > 0
          ? `Short: ${metrics.listeningDepth.shortPrompts.avgHeardPct ?? "—"}% · Longer: ${metrics.listeningDepth.longerExplanations.avgHeardPct ?? "—"}%`
          : "No completed plays yet",
      detail: `Short prompts ≤15s (${metrics.listeningDepth.shortPrompts.count}): ${metrics.listeningDepth.shortPrompts.completedCount} completed · Longer >15s (${metrics.listeningDepth.longerExplanations.count}): ${metrics.listeningDepth.longerExplanations.completedCount} completed (skipped seek audio excluded)`,
    },
    {
      num: "10",
      metric: "Task completion after listening",
      primary: fmtRateWithCounts(metrics.taskCompletion.withListening, "completed"),
      detail: `Visible, never played: ${fmtRateWithCounts(metrics.taskCompletion.visibleNotPlayed, "completed")}${metrics.taskCompletion.liftPts != null ? ` · Lift: ${metrics.taskCompletion.liftPts >= 0 ? "+" : ""}${metrics.taskCompletion.liftPts} pts` : ""}`,
    },
    {
      num: "11",
      metric: "Most replayed instructions",
      primary:
        metrics.mostReplayedInstructions.length > 0
          ? `${metrics.mostReplayedInstructions[0]!.instructionLabel} (${metrics.mostReplayedInstructions[0]!.visitsWithReplay} of ${metrics.mostReplayedInstructions[0]!.totalTaskVisits} · ${metrics.mostReplayedInstructions[0]!.replayRatePct}%)`
          : "No replays recorded",
      detail: "Ranked by share of task visits with an intentional replay before task completion",
    },
  ];

  const tabs: Array<{ id: DetailTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: "all_11", label: "All 11 Metrics", icon: BarChart3 },
    { id: "audience", label: "Parents vs. Advocates", icon: Users },
    { id: "pages", label: `By Page (${metrics.listenRateByPage.length})`, icon: Layers },
    { id: "cost", label: "Customer Cost", icon: Building2 },
    { id: "depth", label: "Listening Depth", icon: Volume2 },
    { id: "replays", label: "Most Replayed", icon: Repeat },
  ];

  return (
    <div className="bg-[#05142B]/90 border border-[#3A2C18] rounded-xl shadow-[0_8px_24px_rgba(0,0,0,0.85),inset_0_1px_1px_rgba(255,255,255,0.06)] overflow-hidden">
      {/* Sub-navigation tabs */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-[#3A2C18] bg-[#020A17]/80 px-3 py-2.5">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                isActive
                  ? "bg-gradient-to-r from-[#DFBE77] via-[#C5A059] to-[#9E7D3B] text-[#07162B] border border-[#FFE394]/50 shadow-sm"
                  : "border border-[#3A2C18] bg-[#05142B] text-[#C6B697] hover:text-[#FFF4D4] hover:border-[#C5A059]/60"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: All 11 Metrics Master Detail Table */}
      {activeTab === "all_11" && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#3A2C18] bg-[#020A17]/60 text-[10px] uppercase tracking-wider text-[#A69371]">
                <th className="py-2.5 px-3 w-10">#</th>
                <th className="py-2.5 px-3">Metric</th>
                <th className="py-2.5 px-3">Observed Value</th>
                <th className="py-2.5 px-3">Counts &amp; Breakdown</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#3A2C18]/60">
              {elevenRows.map((row) => (
                <tr key={row.num} className="hover:bg-[#081C38]/60 transition-colors">
                  <td className="py-2.5 px-3 font-mono font-bold text-[#C5A059]">{row.num}</td>
                  <td className="py-2.5 px-3 font-semibold text-[#FFF4D4] whitespace-nowrap">
                    {row.metric}
                  </td>
                  <td className="py-2.5 px-3 font-mono font-bold text-[#FFE394]">
                    {row.primary}
                  </td>
                  <td className="py-2.5 px-3 text-[#C6B697]">{row.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 2: Parents vs. Advocates Side-by-Side */}
      {activeTab === "audience" && (
        <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
          {([audienceComparison.parent, audienceComparison.advocate] as const).map((col) => {
            const isParent = col.audience === "parent";
            return (
              <div
                key={col.audience}
                className="rounded-xl border border-[#3A2C18] bg-[#020A17]/80 p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between border-b border-[#3A2C18]/70 pb-2">
                  <span className="font-serif text-base font-bold text-[#FFF4D4]">
                    {isParent ? "Parents (Portal)" : "Advocates (CRM)"}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold border ${
                      isParent
                        ? "border-sky-400/50 bg-sky-950/60 text-sky-200"
                        : "border-amber-400/50 bg-amber-950/60 text-amber-200"
                    }`}
                  >
                    {isParent ? "Parent Portal" : "Staff Workspace"}
                  </span>
                </div>
                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between gap-2">
                    <span className="text-[#C6B697]">Listen rate</span>
                    <strong className="font-mono text-[#FFE394]">
                      {fmtRateWithCounts(col.listenRate, "visits")}
                    </strong>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[#C6B697]">Intentional playbacks</span>
                    <strong className="font-mono text-[#FFF4D4]">
                      {col.userInitiatedPlaybacks} (auto: {col.automaticGreetingPlaybacks})
                    </strong>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[#C6B697]">New voice generations</span>
                    <strong className="font-mono text-[#FFF4D4]">{col.newGenerations}</strong>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[#C6B697]">Repeat listeners</span>
                    <strong className="font-mono text-[#FFE394]">
                      {fmtRateWithCounts(col.repeatListeners, "listeners", "No eligible listeners")}
                    </strong>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[#C6B697]">Task completion (listened)</span>
                    <strong className="font-mono text-emerald-300">
                      {fmtRateWithCounts(col.taskCompletionWithListen, "completed")}
                    </strong>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[#C6B697]">Task completion (visible, not played)</span>
                    <strong className="font-mono text-[#C6B697]">
                      {fmtRateWithCounts(col.taskCompletionVisibleNotPlayed, "completed")}
                    </strong>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[#C6B697]">Median time to speak</span>
                    <strong className="font-mono text-[#FFF4D4]">{fmtMs(col.medianLatencyMs)}</strong>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[#C6B697]">Avg audio heard</span>
                    <strong className="font-mono text-[#FFF4D4]">
                      {col.avgHeardPct != null ? `${col.avgHeardPct}%` : "—"}
                    </strong>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[#C6B697]">Failed / abandoned</span>
                    <strong className="font-mono text-amber-300">
                      {col.failedBeforeStart} failed · {col.abandonedWhileWaiting} abandoned
                    </strong>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 3: Listen Rate by Page */}
      {activeTab === "pages" && (
        <div className="overflow-x-auto">
          {metrics.listenRateByPage.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#C6B697]">No eligible visits recorded for any page in this range.</div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#3A2C18] bg-[#020A17]/60 text-[10px] uppercase tracking-wider text-[#A69371]">
                  <th className="py-2.5 px-3">Page ID</th>
                  <th className="py-2.5 px-3">Listen Rate</th>
                  <th className="py-2.5 px-3">Playbacks</th>
                  <th className="py-2.5 px-3">Parents</th>
                  <th className="py-2.5 px-3">Advocates</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#3A2C18]/60">
                {metrics.listenRateByPage.map((p) => (
                  <tr key={p.pageId} className="hover:bg-[#081C38]/60">
                    <td className="py-2 px-3 font-mono font-bold text-[#FFE394]">{p.pageId}</td>
                    <td className="py-2 px-3 font-mono text-[#FFF4D4]">
                      {p.visibleVisits > 0
                        ? `${p.tappedVisits} of ${p.visibleVisits} visits · ${p.ratePct}%`
                        : "No eligible visits"}
                    </td>
                    <td className="py-2 px-3 font-mono text-[#C6B697]">{p.playbacks}</td>
                    <td className="py-2 px-3 font-mono text-sky-200">
                      {p.parentVisibleVisits > 0
                        ? `${p.parentTappedVisits} of ${p.parentVisibleVisits}`
                        : "—"}
                    </td>
                    <td className="py-2 px-3 font-mono text-amber-200">
                      {p.advocateVisibleVisits > 0
                        ? `${p.advocateTappedVisits} of ${p.advocateVisibleVisits}`
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* TAB 4: Voice Cost Per Customer (Billing Cycle) */}
      {activeTab === "cost" && (
        <div className="overflow-x-auto">
          <div className="px-4 py-2 bg-[#020A17]/60 border-b border-[#3A2C18] text-[11px] text-[#C6B697] flex flex-wrap items-center justify-between gap-2">
            <span>
              Billing Cycle: <strong className="text-[#FFE394]">{billingCycle.displayRange}</strong>
              {billingCycle.isIncomplete ? " (In progress)" : ""}
            </span>
            <span className="text-[10px] text-amber-300/90">
              Cost &amp; credits labeled with source (Estimate vs. Provider-reported)
            </span>
          </div>
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#3A2C18] bg-[#020A17]/40 text-[10px] uppercase tracking-wider text-[#A69371]">
                <th className="py-2.5 px-3">Customer</th>
                <th className="py-2.5 px-3">Generations</th>
                <th className="py-2.5 px-3">Credits Used</th>
                <th className="py-2.5 px-3">Remaining Allowance</th>
                <th className="py-2.5 px-3">Included Usage</th>
                <th className="py-2.5 px-3">Extra Charges</th>
                <th className="py-2.5 px-3">Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#3A2C18]/60">
              {metrics.voiceCostByCustomer.map((c) => (
                <tr key={c.customerId} className="hover:bg-[#081C38]/60">
                  <td className="py-2.5 px-3 font-semibold text-[#FFF4D4]">{c.customerName}</td>
                  <td className="py-2.5 px-3 font-mono text-[#C6B697]">{c.generationsInCycle}</td>
                  <td className="py-2.5 px-3 font-mono text-[#FFE394]">
                    {c.creditsUsed.toLocaleString()}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-emerald-300">
                    {c.allowanceKnown
                      ? `${c.remainingAllowanceCredits.toLocaleString()} / ${c.monthlyIncludedCredits.toLocaleString()}`
                      : "Allowance not set"}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-[#FFF4D4]">
                    {fmtUsd(c.includedUsageUsd)}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-rose-300">
                    {fmtUsd(c.extraChargesUsd)}
                  </td>
                  <td className="py-2.5 px-3 text-[11px] text-[#C6B697]">
                    {fmtCreditsSource(c.creditsSource)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 5: How Much People Listen To (Short vs Longer + Stopping Points) */}
      {activeTab === "depth" && (
        <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
          {[
            { title: "Short Prompts (≤ 15s)", bucket: metrics.listeningDepth.shortPrompts },
            { title: "Longer Explanations (> 15s)", bucket: metrics.listeningDepth.longerExplanations },
          ].map(({ title, bucket }) => (
            <div
              key={title}
              className="rounded-xl border border-[#3A2C18] bg-[#020A17]/80 p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h4 className="font-serif text-sm font-bold text-[#FFF4D4]">{title}</h4>
                <span className="font-mono text-xs text-[#FFE394]">
                  {bucket.count > 0
                    ? `Avg ${bucket.avgHeardPct}% · ${bucket.completedCount} of ${bucket.count} completed`
                    : "No plays yet"}
                </span>
              </div>
              <div className="space-y-1.5">
                {bucket.stoppingPoints.map((bin) => (
                  <div key={bin.label} className="space-y-0.5">
                    <div className="flex justify-between text-[11px] text-[#C6B697]">
                      <span>{bin.label}</span>
                      <span className="font-mono text-[#FFF4D4]">
                        {bin.count} {bin.sharePct != null ? `(${bin.sharePct}%)` : ""}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[#0A1D3A] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#C5A059] to-[#FFE394]"
                        style={{ width: `${bin.sharePct ?? 0}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 6: Most Replayed Instructions Before Completion */}
      {activeTab === "replays" && (
        <div className="overflow-x-auto">
          {metrics.mostReplayedInstructions.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#C6B697]">
              No instruction playbacks recorded yet in this range.
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#3A2C18] bg-[#020A17]/60 text-[10px] uppercase tracking-wider text-[#A69371]">
                  <th className="py-2.5 px-3">Instruction</th>
                  <th className="py-2.5 px-3">Page</th>
                  <th className="py-2.5 px-3">Pre-Completion Replay Rate</th>
                  <th className="py-2.5 px-3">Total Replay Starts</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#3A2C18]/60">
                {metrics.mostReplayedInstructions.map((item) => (
                  <tr key={item.instructionKey} className="hover:bg-[#081C38]/60">
                    <td className="py-2 px-3 font-semibold text-[#FFF4D4]">
                      {item.instructionLabel}
                      <span className="ml-2 font-mono text-[10px] text-[#A69371]">
                        {item.instructionKey}
                      </span>
                    </td>
                    <td className="py-2 px-3 font-mono text-[#FFE394]">{item.pageId}</td>
                    <td className="py-2 px-3 font-mono text-[#FFF4D4]">
                      {item.visitsWithReplay} of {item.totalTaskVisits} visits ·{" "}
                      {item.replayRatePct != null ? `${item.replayRatePct}%` : "—"}
                    </td>
                    <td className="py-2 px-3 font-mono text-[#C6B697]">{item.totalReplayStarts}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Compact Latency + Failure Footer Strip */}
      <div className="border-t border-[#3A2C18] bg-[#020A17]/70 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-[11px] text-[#C6B697]">
        <div className="flex items-center gap-2">
          <Clock className="w-3.5 h-3.5 text-[#DFBE77]" />
          <span>
            Saved latency: <strong className="text-[#FFF4D4] font-mono">{fmtMs(metrics.timeToSpeak.saved.medianMs)}</strong> med / <strong className="text-[#FFF4D4] font-mono">{fmtMs(metrics.timeToSpeak.saved.p90Ms)}</strong> p90 · New gen: <strong className="text-[#FFF4D4] font-mono">{fmtMs(metrics.timeToSpeak.newlyGenerated.medianMs)}</strong> med / <strong className="text-[#FFF4D4] font-mono">{fmtMs(metrics.timeToSpeak.newlyGenerated.p90Ms)}</strong> p90
          </span>
        </div>
        <div className="flex items-center gap-2">
          {metrics.failedOrAbandoned.failedBeforeStart > 0 ? (
            <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
          ) : (
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
          )}
          <span>
            Unknown outcomes kept separate: <strong className="text-[#FFF4D4] font-mono">{metrics.failedOrAbandoned.unknownOutcome}</strong>
          </span>
        </div>
      </div>
    </div>
  );
}
