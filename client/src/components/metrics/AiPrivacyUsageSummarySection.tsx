import React from "react";
import { Link } from "wouter";
import { ShieldCheck, Cpu, Cloud, ShieldAlert, ExternalLink } from "lucide-react";
import { trpc } from "@/lib/trpc";

export default function AiPrivacyUsageSummarySection() {
  const { data, isLoading, error } = trpc.aiPrivacy.getUsageSummary.useQuery(
    { daysBack: 30 },
    { retry: false }
  );

  if (error) {
    // Non-admin staff viewing Metrics simply won't see company admin AI budget ledger
    return null;
  }

  const usage = data?.usage;
  const budget = data?.budgetConfig;
  const totalCostCents = (usage?.estimatedTotalCostCents ?? 0) + (usage?.verifiedBillingCostCents ?? 0);
  const budgetPct =
    budget && budget.monthlyBudgetCents > 0
      ? Math.min(100, Math.round((totalCostCents / budget.monthlyBudgetCents) * 100))
      : 0;

  return (
    <section
      className="rounded-2xl border border-[#3A2C18] bg-[#05142B]/90 p-5 shadow-[0_8px_24px_rgba(0,0,0,0.85),inset_0_1px_1px_rgba(255,255,255,0.06)] space-y-4"
      data-testid="metrics-ai-privacy-usage-section"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#3A2C18]/70 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-lg bg-[#091F3E] border border-[#C5A059]/40 text-[#FFE394]">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-serif font-bold text-[#FFF4D4]">
              AI Processing &amp; Privacy Budget (30-Day Ledger)
            </h2>
            <p className="text-xs text-[#C6B697]">
              Unified non-PII AI usage accounting shared with Settings → AI &amp; Data Privacy (PG-024-AIP)
            </p>
          </div>
        </div>
        <Link
          href="/settings/ai-privacy"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0A1E3A] border border-[#C5A059]/50 text-xs font-semibold text-[#FFE394] hover:border-[#FFE394] transition-colors"
        >
          <span>Open AI Routing Room</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </Link>
      </div>

      {isLoading || !usage || !budget ? (
        <div className="text-xs text-[#A69371] py-4">Loading company AI usage ledger...</div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-xl bg-[#020A17]/80 border border-[#3A2C18]/70">
            <div className="flex items-center justify-between text-xs text-[#C6B697]">
              <span>Local Worker Ops</span>
              <Cpu className="w-4 h-4 text-[#59D5FF]" />
            </div>
            <div className="text-2xl font-serif font-bold text-[#FFF4D4] mt-1 tabular-nums">
              {usage.localOperations}
            </div>
            <div className="text-[11px] text-[#98A9BD] mt-0.5">
              On-device inference · $0 external API spend
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-[#020A17]/80 border border-[#3A2C18]/70">
            <div className="flex items-center justify-between text-xs text-[#C6B697]">
              <span>Approved Cloud Ops</span>
              <Cloud className="w-4 h-4 text-[#DFBE77]" />
            </div>
            <div className="text-2xl font-serif font-bold text-[#FFF4D4] mt-1 tabular-nums">
              {usage.cloudOperations}
            </div>
            <div className="text-[11px] text-[#98A9BD] mt-0.5">
              {usage.totalPromptTokens + usage.totalCompletionTokens} tokens logged
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-[#020A17]/80 border border-[#3A2C18]/70">
            <div className="flex items-center justify-between text-xs text-[#C6B697]">
              <span>Policy Blocked / Paused</span>
              <ShieldAlert className="w-4 h-4 text-[#F0B429]" />
            </div>
            <div className="text-2xl font-serif font-bold text-[#FFF4D4] mt-1 tabular-nums">
              {usage.blockedOperations + usage.pausedOperations}
            </div>
            <div className="text-[11px] text-[#98A9BD] mt-0.5">
              Fail-closed local &amp; policy enforcement
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-[#020A17]/80 border border-[#3A2C18]/70">
            <div className="flex items-center justify-between text-xs text-[#C6B697]">
              <span>Monthly AI Spend</span>
              <span className="text-[10px] font-semibold text-[#FFE394]">{budgetPct}% of cap</span>
            </div>
            <div className="text-2xl font-serif font-bold text-[#FFE394] mt-1 tabular-nums">
              ${(totalCostCents / 100).toFixed(2)}{" "}
              <span className="text-xs font-sans font-normal text-[#A69371]">
                / ${(budget.monthlyBudgetCents / 100).toFixed(2)}
              </span>
            </div>
            <div className="mt-1.5 h-1.5 rounded-full bg-[#0C1D36] overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#59D5FF] via-[#DFBE77] to-[#E5694B]"
                style={{ width: `${budgetPct}%` }}
              />
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
