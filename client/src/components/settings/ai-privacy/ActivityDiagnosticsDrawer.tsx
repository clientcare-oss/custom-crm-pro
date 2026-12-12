import React from "react";
import { Link } from "wouter";
import {
  Activity,
  ShieldCheck,
  Scale,
  History,
  Cpu,
  Sliders,
  Download,
  RotateCcw,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  X,
} from "lucide-react";
import { ALL_STATE_JURISDICTIONS } from "@shared/stateEducationLawData";
import type {
  CaseOrUserRestriction,
  CompanyAiPolicy,
  LocalWorkerView,
} from "@shared/aiPrivacyPolicy";
import {
  BudgetsAndOverridesTab,
  LocalWorkersTab,
} from "./DiagnosticsWorkersAndBudgetsTabs";

export type DiagnosticsTabKey =
  | "usage"
  | "policy_check"
  | "compliance"
  | "history"
  | "workers"
  | "budgets";

interface ActivityDiagnosticsDrawerProps {
  open: boolean;
  activeTab: DiagnosticsTabKey;
  onSelectTab: (tab: DiagnosticsTabKey) => void;
  onClose: () => void;
  policy: CompanyAiPolicy;
  usage: {
    totalOperations: number;
    localOperations: number;
    cloudOperations: number;
    succeededOperations: number;
    failedOperations: number;
    blockedOperations: number;
    pausedOperations: number;
    parentPortalOperations: number;
    croftyOperations: number;
    voiceOperations: number;
    estimatedTotalCostCents: number;
    verifiedBillingCostCents: number;
    byFeature: Record<
      string,
      { total: number; local: number; cloud: number; blocked: number; failed: number; costCents: number }
    >;
    recentEvents: Array<{
      id: number;
      featureId: string;
      executionTarget: string;
      providerId: string;
      model: string;
      status: string;
      blockReason: string | null;
      estimatedCostCents: number;
      createdAt: string;
    }>;
  };
  diagnostics: {
    policyCheckScore: { passed: number; warnings: number; critical: number };
    policyChecks: Array<{
      id: string;
      title: string;
      severity: "ok" | "warning" | "critical";
      summary: string;
      evidence: string;
      recommendedAction: string;
    }>;
    complianceReview: {
      jurisdictionCode: string;
      jurisdictionLabel: string;
      disclaimer: string;
      items: Array<{
        id: string;
        controlName: string;
        status: string;
        ruleSource: string;
        jurisdiction: string;
        ruleVersion: string;
        lastReviewedDate: string;
        evidence: string;
        disclaimer: string;
      }>;
    };
  };
  history: Array<{
    id: number;
    version: number;
    changedByName: string;
    expandedExternalExposure: boolean;
    approvalConfirmed: boolean;
    changeNote: string | null;
    createdAt: string;
    diffSummary: { affectedFeatures: Array<{ displayName: string; beforeRoute: string; afterRoute: string }> };
  }>;
  workers: LocalWorkerView[];
  caseOverrides: CaseOrUserRestriction[];
  assistanceRequests: Array<{
    id: number;
    userName: string;
    featureId: string;
    reason: string;
    status: string;
    createdAt: string;
  }>;
  jurisdictionCode: string;
  onChangeJurisdiction: (code: string) => void;
  onExportAudit: (format: "json" | "csv") => Promise<void>;
  onRestoreVersion: (targetVersion: number) => Promise<void>;
  onRegisterWorker: (input: {
    deviceName: string;
    deviceOwner: string;
    markOnlineNow?: boolean;
  }) => Promise<{ worker: LocalWorkerView; oneTimeBearerToken: string }>;
  onUpdateWorkerStatus: (
    workerId: string,
    status: "online" | "offline" | "paused" | "revoked"
  ) => Promise<void>;
  onUpdateDraftPolicy: (updater: (prev: CompanyAiPolicy) => CompanyAiPolicy) => void;
  onAddRestriction: (input: {
    studentContactId?: number | null;
    featureId?: string | null;
    maxAllowedRoute: "off" | "on_device_only";
    reason: string;
  }) => Promise<void>;
  onRemoveRestriction: (id: number) => Promise<void>;
}

const TABS: Array<{ id: DiagnosticsTabKey; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: "usage", label: "Actual Usage", icon: Activity },
  { id: "policy_check", label: "Company Policy Check", icon: ShieldCheck },
  { id: "compliance", label: "Privacy & Compliance", icon: Scale },
  { id: "history", label: "Change History", icon: History },
  { id: "workers", label: "Local Workers", icon: Cpu },
  { id: "budgets", label: "Budgets & Overrides", icon: Sliders },
];

export function ActivityDiagnosticsDrawer({
  open,
  activeTab,
  onSelectTab,
  onClose,
  policy,
  usage,
  diagnostics,
  history,
  workers,
  caseOverrides,
  assistanceRequests,
  jurisdictionCode,
  onChangeJurisdiction,
  onExportAudit,
  onRestoreVersion,
  onRegisterWorker,
  onUpdateWorkerStatus,
  onUpdateDraftPolicy,
  onAddRestriction,
  onRemoveRestriction,
}: ActivityDiagnosticsDrawerProps) {
  if (!open) return null;

  const totalCostDollars = (
    (usage.estimatedTotalCostCents + usage.verifiedBillingCostCents) /
    100
  ).toFixed(2);
  const budgetDollars = (policy.budgetConfig.monthlyBudgetCents / 100).toFixed(2);

  return (
    <section
      className="ai-diagnostics-drawer"
      aria-label="Activity and Diagnostics Drawer"
      data-testid="activity-diagnostics-drawer"
    >
      {/* Drawer Header & Tab Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-[#000820] border-b border-[#C5A059]/35">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`diagnostics-tab-${t.id}`}
                onClick={() => onSelectTab(t.id)}
                className={`px-3 py-1.5 rounded text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                  active
                    ? "bg-gradient-to-b from-[#EED59B] to-[#C09441] text-[#071428] font-bold shadow"
                    : "bg-[#091A33] text-[#DDD1B6] border border-[#C5A059]/25 hover:border-[#DFBE77]/60"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="ai-navy-btn px-2.5 py-1 rounded text-xs inline-flex items-center gap-1"
        >
          <X className="w-3.5 h-3.5" />
          <span>Close drawer</span>
        </button>
      </div>

      {/* Drawer Content Panel */}
      <div className="p-5 max-h-[520px] overflow-y-auto text-[#EAE0CC]">
        {/* TAB 1: ACTUAL USAGE */}
        {activeTab === "usage" && (
          <div className="space-y-4" data-testid="drawer-tab-usage">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs text-[#C8BA98]">
                Rolling 30-day non-PII AI usage ledger for <strong>{policy.companyName}</strong> ·
                Zero student records or spoken text stored in usage metrics.
              </div>
              <Link
                href="/metrics"
                className="inline-flex items-center gap-1 text-xs text-[#8CE8FF] hover:underline"
              >
                <span>Open PG-042 Waypoint Metrics</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5 text-xs">
              <div className="p-3 rounded bg-[#051226] border border-[#C5A059]/25">
                <div className="text-[#A89B7B]">Total Ops (30d)</div>
                <div className="text-lg font-bold text-[#FFF4D6] tabular-nums">{usage.totalOperations}</div>
              </div>
              <div className="p-3 rounded bg-[#051226] border border-[#34A4B8]/35">
                <div className="text-[#8CE8FF]">Local Worker</div>
                <div className="text-lg font-bold text-[#FFF4D6] tabular-nums">{usage.localOperations}</div>
              </div>
              <div className="p-3 rounded bg-[#051226] border border-[#DFBE77]/35">
                <div className="text-[#F3D88C]">Cloud AI</div>
                <div className="text-lg font-bold text-[#FFF4D6] tabular-nums">{usage.cloudOperations}</div>
              </div>
              <div className="p-3 rounded bg-[#051226] border border-[#E05A47]/35">
                <div className="text-[#FFA69A]">Blocked / Paused</div>
                <div className="text-lg font-bold text-[#FFF4D6] tabular-nums">
                  {usage.blockedOperations + usage.pausedOperations}
                </div>
              </div>
              <div className="p-3 rounded bg-[#051226] border border-[#C5A059]/25">
                <div className="text-[#A89B7B]">Crofty &amp; Voice</div>
                <div className="text-lg font-bold text-[#FFF4D6] tabular-nums">
                  {usage.croftyOperations} / {usage.voiceOperations}
                </div>
              </div>
              <div className="p-3 rounded bg-[#051226] border border-[#C5A059]/35">
                <div className="text-[#A89B7B]">Spend vs Budget</div>
                <div className="text-base font-bold text-[#F5DF9F] tabular-nums">
                  ${totalCostDollars} / ${budgetDollars}
                </div>
                <div className="text-[10px] text-[#9AA8B8]">
                  {usage.verifiedBillingCostCents > 0 ? "Includes verified billing" : "Estimated cost"}
                </div>
              </div>
            </div>

            {/* Recent Events Table */}
            <div className="rounded bg-[#051022] border border-[#C5A059]/25 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#0A1C35] text-[#C8BA98] border-b border-[#C5A059]/25">
                  <tr>
                    <th className="py-2 px-3">Feature</th>
                    <th className="py-2 px-3">Target</th>
                    <th className="py-2 px-3">Provider / Model</th>
                    <th className="py-2 px-3">Status</th>
                    <th className="py-2 px-3">Detail</th>
                    <th className="py-2 px-3 text-right">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {usage.recentEvents.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-[#9AA8B8]">
                        No AI processing events recorded yet for this organization.
                      </td>
                    </tr>
                  ) : (
                    usage.recentEvents.slice(0, 12).map((ev) => (
                      <tr key={ev.id}>
                        <td className="py-2 px-3 font-medium text-[#FFF4D6]">{ev.featureId}</td>
                        <td className="py-2 px-3 text-[#9FDDF0]">{ev.executionTarget}</td>
                        <td className="py-2 px-3 font-mono text-[11px]">
                          {ev.providerId} · {ev.model}
                        </td>
                        <td className="py-2 px-3">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] uppercase font-semibold ${
                              ev.status === "succeeded"
                                ? "bg-[#0F3522] text-[#7EF0A9]"
                                : ev.status === "blocked" || ev.status === "paused"
                                ? "bg-[#3A280E] text-[#FAD47A]"
                                : "bg-[#3A1717] text-[#FFA69A]"
                            }`}
                          >
                            {ev.status}
                          </span>
                        </td>
                        <td className="py-2 px-3 text-[#B6C2D1] max-w-[260px] truncate">
                          {ev.blockReason || "Authorized execution"}
                        </td>
                        <td className="py-2 px-3 text-right text-[#9AA8B8] whitespace-nowrap">
                          {new Date(ev.createdAt).toLocaleTimeString()}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2: COMPANY POLICY CHECK */}
        {activeTab === "policy_check" && (
          <div className="space-y-3" data-testid="drawer-tab-policy-check">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span>
                Automated internal verification across{" "}
                <strong>{diagnostics.policyChecks.length} operational guardrails</strong> (zero
                external AI calls).
              </span>
              <span className="flex items-center gap-3 font-semibold">
                <span className="text-[#5AE693]">✓ {diagnostics.policyCheckScore.passed} Passed</span>
                <span className="text-[#F0B429]">
                  ⚠ {diagnostics.policyCheckScore.warnings} Warnings
                </span>
                <span className="text-[#FF8573]">
                  ✕ {diagnostics.policyCheckScore.critical} Critical
                </span>
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {diagnostics.policyChecks.map((chk) => (
                <div
                  key={chk.id}
                  className={`p-3.5 rounded border text-xs space-y-1 ${
                    chk.severity === "critical"
                      ? "bg-[#2C1212] border-[#E05A47]/65"
                      : chk.severity === "warning"
                      ? "bg-[#251E0E] border-[#E0B14B]/55"
                      : "bg-[#061829] border-[#3FA875]/40"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#FFF4D6]">{chk.title}</span>
                    {chk.severity === "ok" ? (
                      <CheckCircle2 className="w-4 h-4 text-[#52D485] shrink-0" />
                    ) : (
                      <AlertTriangle
                        className={`w-4 h-4 shrink-0 ${
                          chk.severity === "critical" ? "text-[#FF7A66]" : "text-[#F0B429]"
                        }`}
                      />
                    )}
                  </div>
                  <p className="text-[#DFD5BE] leading-snug">{chk.summary}</p>
                  <div className="text-[11px] text-[#9DB0C4]">Evidence: {chk.evidence}</div>
                  {chk.severity !== "ok" && (
                    <div className="text-[11px] text-[#F5DF9F]">Action: {chk.recommendedAction}</div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 3: PRIVACY & COMPLIANCE REVIEW */}
        {activeTab === "compliance" && (
          <div className="space-y-3" data-testid="drawer-tab-compliance">
            <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded bg-[#051428] border border-[#C5A059]/35 text-xs">
              <p className="text-[#E6DAC0] max-w-2xl">{diagnostics.complianceReview.disclaimer}</p>
              <label className="inline-flex items-center gap-2 shrink-0">
                <span className="text-[#C8BA98]">State Jurisdiction:</span>
                <select
                  aria-label="State compliance jurisdiction"
                  value={jurisdictionCode}
                  onChange={(e) => onChangeJurisdiction(e.target.value)}
                  className="px-2.5 py-1 rounded bg-[#0A1E3B] border border-[#C5A059]/50 text-[#FFF4D6] text-xs"
                >
                  {ALL_STATE_JURISDICTIONS.map((st) => (
                    <option key={st.code} value={st.code}>
                      {st.code} — {st.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="space-y-2">
              {diagnostics.complianceReview.items.map((item) => (
                <div
                  key={item.id}
                  className="p-3.5 rounded bg-[#07172D] border border-[#C5A059]/30 text-xs space-y-1"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[#FFF4D6]">{item.controlName}</span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] uppercase font-semibold ${
                        item.status === "verified_technical_control"
                          ? "bg-[#103824] text-[#7EF0A9]"
                          : item.status === "not_applicable"
                          ? "bg-[#1A2434] text-[#B8C4D4]"
                          : "bg-[#382A0E] text-[#FAD47A]"
                      }`}
                    >
                      {item.status.replace(/_/g, " ")}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#C8BA98]">
                    {item.jurisdiction} · {item.ruleSource} · Rule v{item.ruleVersion} · Checked{" "}
                    {item.lastReviewedDate}
                  </div>
                  <p className="text-[#DFE6EE]">{item.evidence}</p>
                  <p className="text-[11px] italic text-[#9AA8B8]">{item.disclaimer}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 4: CHANGE HISTORY */}
        {activeTab === "history" && (
          <div className="space-y-3" data-testid="drawer-tab-history">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span>
                Immutable company policy audit history (current active version:{" "}
                <strong>v{policy.version}</strong>).
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void onExportAudit("json")}
                  className="ai-navy-btn px-2.5 py-1 rounded text-xs inline-flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export JSON</span>
                </button>
                <button
                  type="button"
                  onClick={() => void onExportAudit("csv")}
                  className="ai-navy-btn px-2.5 py-1 rounded text-xs inline-flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export CSV</span>
                </button>
              </div>
            </div>

            {history.length === 0 ? (
              <div className="p-6 rounded bg-[#051022] border border-[#C5A059]/25 text-center text-xs text-[#9AA8B8]">
                Policy is at initial baseline v1. Saved policy changes will appear here with full diff
                and restore controls.
              </div>
            ) : (
              <div className="space-y-2">
                {history.map((h) => (
                  <div
                    key={h.id}
                    className="p-3.5 rounded bg-[#07172D] border border-[#C5A059]/30 flex flex-wrap items-start justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-[#142D4C] text-[#F5DF9F] font-bold">
                          v{h.version}
                        </span>
                        <span className="font-semibold text-[#FFF4D6]">{h.changedByName}</span>
                        <span className="text-[#9AA8B8]">
                          {new Date(h.createdAt).toLocaleString()}
                        </span>
                        {h.expandedExternalExposure && (
                          <span className="px-1.5 py-0.5 rounded bg-[#4A1F14] text-[#FFA68F] text-[10px]">
                            Expanded exposure {h.approvalConfirmed ? "· Confirmed" : ""}
                          </span>
                        )}
                      </div>
                      {h.changeNote && (
                        <div className="text-[#E6DAC0] italic">“{h.changeNote}”</div>
                      )}
                      {h.diffSummary.affectedFeatures.length > 0 && (
                        <div className="text-[11px] text-[#A8B8CA]">
                          Changed:{" "}
                          {h.diffSummary.affectedFeatures
                            .map((f) => `${f.displayName} (${f.beforeRoute} → ${f.afterRoute})`)
                            .join(", ")}
                        </div>
                      )}
                    </div>
                    {h.version !== policy.version && (
                      <button
                        type="button"
                        onClick={() => void onRestoreVersion(h.version)}
                        className="ai-navy-btn px-2.5 py-1 rounded text-[11px] inline-flex items-center gap-1"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Restore v{h.version}</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 5: LOCAL WORKERS */}
        {activeTab === "workers" && (
          <LocalWorkersTab
            workers={workers}
            onRegisterWorker={onRegisterWorker}
            onUpdateWorkerStatus={onUpdateWorkerStatus}
          />
        )}

        {/* TAB 6: BUDGETS & OVERRIDES */}
        {activeTab === "budgets" && (
          <BudgetsAndOverridesTab
            policy={policy}
            caseOverrides={caseOverrides}
            assistanceRequests={assistanceRequests}
            onUpdateDraftPolicy={onUpdateDraftPolicy}
            onAddRestriction={onAddRestriction}
            onRemoveRestriction={onRemoveRestriction}
          />
        )}
      </div>
    </section>
  );
}
