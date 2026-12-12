import React, { useState } from "react";
import {
  Cpu,
  Plus,
  Copy,
  Check,
  PauseCircle,
  PlayCircle,
  Trash2,
  ShieldAlert,
  DollarSign,
} from "lucide-react";
import { AI_FEATURE_REGISTRY } from "@shared/aiFeatureRegistry";
import type {
  CaseOrUserRestriction,
  CompanyAiPolicy,
  LocalWorkerView,
} from "@shared/aiPrivacyPolicy";
import { toast } from "sonner";

interface LocalWorkersTabProps {
  workers: LocalWorkerView[];
  onRegisterWorker: (input: {
    deviceName: string;
    deviceOwner: string;
    markOnlineNow?: boolean;
  }) => Promise<{ worker: LocalWorkerView; oneTimeBearerToken: string }>;
  onUpdateWorkerStatus: (
    workerId: string,
    status: "online" | "offline" | "paused" | "revoked"
  ) => Promise<void>;
}

export function LocalWorkersTab({
  workers,
  onRegisterWorker,
  onUpdateWorkerStatus,
}: LocalWorkersTabProps) {
  const [deviceName, setDeviceName] = useState("");
  const [deviceOwner, setDeviceOwner] = useState("");
  const [markOnlineNow, setMarkOnlineNow] = useState(true);
  const [issuedToken, setIssuedToken] = useState<{ workerId: string; token: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deviceName.trim() || !deviceOwner.trim()) return;
    setBusy(true);
    try {
      const res = await onRegisterWorker({
        deviceName: deviceName.trim(),
        deviceOwner: deviceOwner.trim(),
        markOnlineNow,
      });
      setIssuedToken({ workerId: res.worker.workerId, token: res.oneTimeBearerToken });
      setDeviceName("");
      setDeviceOwner("");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4" data-testid="drawer-tab-workers">
      <div className="p-3.5 rounded bg-[#06152B] border border-[#34A4B8]/35 text-xs text-[#D5E9F2] leading-relaxed">
        <strong>Authenticated Outbound Pull-Worker Architecture:</strong> Company local workstations
        connect outbound over HTTPS using a SHA-256 hashed Bearer token bound strictly to this
        organization. No inbound port is ever opened on your office machine, and if all local
        workers go offline, On-device only tasks pause safely with <strong>zero cloud fallback</strong>.
      </div>

      {/* One-time Token Banner */}
      {issuedToken && (
        <div className="p-4 rounded bg-[#0D2722] border border-[#4AE38A]/65 space-y-2 text-xs">
          <div className="font-semibold text-[#A7F7C7]">
            Local Worker Registered — Copy One-Time Token Now (Shown Once)
          </div>
          <div className="flex items-center gap-2">
            <code className="flex-1 px-2.5 py-1.5 rounded bg-[#041016] text-[#8CE8FF] font-mono text-[11px] overflow-x-auto">
              {issuedToken.token}
            </code>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(issuedToken.token).catch(() => {});
                setCopied(true);
                toast.success("Worker Bearer token copied");
                setTimeout(() => setCopied(false), 2000);
              }}
              className="ai-brass-btn px-3 py-1.5 rounded text-xs inline-flex items-center gap-1"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? "Copied" : "Copy"}</span>
            </button>
          </div>
          <div className="text-[11px] text-[#BFE5CE] font-mono">
            RRE_CRM_BASE_URL=&quot;{window.location.origin}&quot; RRE_LOCAL_WORKER_TOKEN=&quot;{issuedToken.token}&quot; node scripts/rre-local-worker.mjs
          </div>
        </div>
      )}

      {/* Register Device Form */}
      <form
        onSubmit={handleRegister}
        className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end p-3.5 rounded bg-[#07162C] border border-[#C5A059]/30"
      >
        <div className="md:col-span-4">
          <label className="block text-[11px] text-[#C8BA98] mb-1">Workstation Name</label>
          <input
            type="text"
            required
            value={deviceName}
            onChange={(e) => setDeviceName(e.target.value)}
            placeholder="e.g., Atlanta Office Mac Studio"
            className="w-full px-2.5 py-1.5 text-xs rounded bg-[#030B18] border border-[#C5A059]/40 text-[#FFF4D6]"
          />
        </div>
        <div className="md:col-span-4">
          <label className="block text-[11px] text-[#C8BA98] mb-1">Device Owner / Custodian</label>
          <input
            type="text"
            required
            value={deviceOwner}
            onChange={(e) => setDeviceOwner(e.target.value)}
            placeholder="e.g., Practice Operations"
            className="w-full px-2.5 py-1.5 text-xs rounded bg-[#030B18] border border-[#C5A059]/40 text-[#FFF4D6]"
          />
        </div>
        <div className="md:col-span-2 flex items-center gap-1.5 text-[11px] text-[#D8CCA8] pb-1.5">
          <input
            id="mark-worker-online"
            type="checkbox"
            checked={markOnlineNow}
            onChange={(e) => setMarkOnlineNow(e.target.checked)}
            className="accent-[#DFBE77]"
          />
          <label htmlFor="mark-worker-online">Mark ready</label>
        </div>
        <div className="md:col-span-2">
          <button
            type="submit"
            disabled={busy}
            data-testid="register-local-worker-btn"
            className="ai-brass-btn w-full py-1.5 px-3 rounded text-xs inline-flex items-center justify-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Register</span>
          </button>
        </div>
      </form>

      {/* Registered Devices List */}
      <div className="space-y-2">
        {workers.length === 0 ? (
          <div className="p-5 rounded bg-[#051022] border border-[#C5A059]/25 text-center text-xs text-[#A3B1C2]">
            No local processing devices registered yet for this company.
          </div>
        ) : (
          workers.map((w) => (
            <div
              key={w.workerId}
              className="p-3.5 rounded bg-[#081931] border border-[#C5A059]/30 flex flex-wrap items-center justify-between gap-3 text-xs"
            >
              <div className="flex items-start gap-2.5">
                <Cpu
                  className={`w-4 h-4 mt-0.5 shrink-0 ${
                    w.status === "online"
                      ? "text-[#4AE38A]"
                      : w.status === "paused"
                      ? "text-[#F0B429]"
                      : "text-[#EF6C57]"
                  }`}
                />
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-[#FFF4D6]">{w.deviceName}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] uppercase font-semibold ${
                        w.status === "online"
                          ? "bg-[#103824] text-[#7EF0A9]"
                          : w.status === "paused"
                          ? "bg-[#382A0E] text-[#FAD47A]"
                          : "bg-[#3A1717] text-[#FFA69A]"
                      }`}
                    >
                      {w.status}
                    </span>
                    <span className="text-[11px] text-[#9AA8B8]">Owner: {w.deviceOwner}</span>
                  </div>
                  <div className="text-[11px] text-[#A8B8CA] mt-0.5">
                    Models: {w.availableModels.join(", ")} · Workload: {w.currentWorkload} · v{w.workerVersion}
                    {w.lastHeartbeatAt
                      ? ` · Last heartbeat: ${new Date(w.lastHeartbeatAt).toLocaleTimeString()}`
                      : " · Awaiting heartbeat"}
                  </div>
                </div>
              </div>

              {w.status !== "revoked" && (
                <div className="flex items-center gap-1.5">
                  {w.status === "online" ? (
                    <button
                      type="button"
                      onClick={() => void onUpdateWorkerStatus(w.workerId, "paused")}
                      className="ai-navy-btn px-2.5 py-1 rounded text-[11px] inline-flex items-center gap-1"
                    >
                      <PauseCircle className="w-3.5 h-3.5 text-[#F0B429]" />
                      <span>Pause</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void onUpdateWorkerStatus(w.workerId, "online")}
                      className="ai-navy-btn px-2.5 py-1 rounded text-[11px] inline-flex items-center gap-1"
                    >
                      <PlayCircle className="w-3.5 h-3.5 text-[#52D485]" />
                      <span>Mark Online</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void onUpdateWorkerStatus(w.workerId, "revoked")}
                    title="Revoke worker credentials permanently"
                    className="px-2 py-1 rounded text-[11px] bg-[#2D1414] border border-[#E05A47]/50 text-[#FFC4BA] hover:bg-[#3F1C1C]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

interface BudgetsAndOverridesTabProps {
  policy: CompanyAiPolicy;
  caseOverrides: CaseOrUserRestriction[];
  assistanceRequests: Array<{
    id: number;
    userName: string;
    featureId: string;
    reason: string;
    status: string;
    createdAt: string;
  }>;
  onUpdateDraftPolicy: (updater: (prev: CompanyAiPolicy) => CompanyAiPolicy) => void;
  onAddRestriction: (input: {
    studentContactId?: number | null;
    featureId?: string | null;
    maxAllowedRoute: "off" | "on_device_only";
    reason: string;
  }) => Promise<void>;
  onRemoveRestriction: (id: number) => Promise<void>;
}

export function BudgetsAndOverridesTab({
  policy,
  caseOverrides,
  assistanceRequests,
  onUpdateDraftPolicy,
  onAddRestriction,
  onRemoveRestriction,
}: BudgetsAndOverridesTabProps) {
  const [studentIdStr, setStudentIdStr] = useState("");
  const [featureId, setFeatureId] = useState("");
  const [maxRoute, setMaxRoute] = useState<"on_device_only" | "off">("on_device_only");
  const [reason, setReason] = useState("");

  return (
    <div className="space-y-5 text-xs" data-testid="drawer-tab-budgets">
      {/* Spending Limits & Retention (edits draft policy — saved via Save company policy) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-4 rounded bg-[#07162C] border border-[#C5A059]/30 space-y-3">
          <div className="flex items-center gap-2 font-semibold text-[#F5DF9F] text-sm">
            <DollarSign className="w-4 h-4" />
            <span>Spending &amp; Rate Guardrails (Draft)</span>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <label className="block">
              <span className="text-[11px] text-[#C8BA98]">Monthly AI Budget ($)</span>
              <input
                type="number"
                min={0}
                step={5}
                value={Math.round(policy.budgetConfig.monthlyBudgetCents / 100)}
                onChange={(e) =>
                  onUpdateDraftPolicy((p) => ({
                    ...p,
                    budgetConfig: {
                      ...p.budgetConfig,
                      monthlyBudgetCents: Math.max(0, Number(e.target.value || 0)) * 100,
                    },
                  }))
                }
                className="mt-1 w-full px-2.5 py-1.5 rounded bg-[#030B18] border border-[#C5A059]/40 text-[#FFF4D6]"
              />
            </label>
            <label className="block">
              <span className="text-[11px] text-[#C8BA98]">Monthly Voice Cap ($)</span>
              <input
                type="number"
                min={0}
                step={5}
                value={Math.round(policy.budgetConfig.voiceMonthlyBudgetCents / 100)}
                onChange={(e) =>
                  onUpdateDraftPolicy((p) => ({
                    ...p,
                    budgetConfig: {
                      ...p.budgetConfig,
                      voiceMonthlyBudgetCents: Math.max(0, Number(e.target.value || 0)) * 100,
                    },
                  }))
                }
                className="mt-1 w-full px-2.5 py-1.5 rounded bg-[#030B18] border border-[#C5A059]/40 text-[#FFF4D6]"
              />
            </label>
            <label className="block">
              <span className="text-[11px] text-[#C8BA98]">Daily Request Limit</span>
              <input
                type="number"
                min={0}
                step={50}
                value={policy.budgetConfig.dailyRequestLimit}
                onChange={(e) =>
                  onUpdateDraftPolicy((p) => ({
                    ...p,
                    budgetConfig: {
                      ...p.budgetConfig,
                      dailyRequestLimit: Math.max(0, Number(e.target.value || 0)),
                    },
                  }))
                }
                className="mt-1 w-full px-2.5 py-1.5 rounded bg-[#030B18] border border-[#C5A059]/40 text-[#FFF4D6]"
              />
            </label>
            <label className="block">
              <span className="text-[11px] text-[#C8BA98]">Retention (Days)</span>
              <input
                type="number"
                min={1}
                max={365}
                value={policy.retentionDays}
                onChange={(e) =>
                  onUpdateDraftPolicy((p) => ({
                    ...p,
                    retentionDays: Math.max(1, Math.min(365, Number(e.target.value || 90))),
                  }))
                }
                className="mt-1 w-full px-2.5 py-1.5 rounded bg-[#030B18] border border-[#C5A059]/40 text-[#FFF4D6]"
              />
            </label>
          </div>
          <label className="flex items-center gap-2 text-[#E8DEC8] cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={policy.budgetConfig.hardLimitEnforced}
              onChange={(e) =>
                onUpdateDraftPolicy((p) => ({
                  ...p,
                  budgetConfig: { ...p.budgetConfig, hardLimitEnforced: e.target.checked },
                }))
              }
              className="accent-[#DFBE77]"
            />
            <span>Enforce hard stop when monthly budget or daily request cap is reached</span>
          </label>
        </div>

        {/* Monotonic Stricter Case/User Restrictions */}
        <div className="p-4 rounded bg-[#07162C] border border-[#C5A059]/30 space-y-3">
          <div className="flex items-center gap-2 font-semibold text-[#F5DF9F] text-sm">
            <ShieldAlert className="w-4 h-4" />
            <span>Stricter Case Overrides (Monotonic Only)</span>
          </div>
          <p className="text-[11px] text-[#B8C4D4]">
            Case-level restrictions can only tighten processing (lock to On-device only or Off) —
            they can never expand beyond company or platform policy.
          </p>
          <div className="grid grid-cols-3 gap-2">
            <input
              type="number"
              placeholder="Student ID"
              value={studentIdStr}
              onChange={(e) => setStudentIdStr(e.target.value)}
              className="px-2 py-1.5 rounded bg-[#030B18] border border-[#C5A059]/40 text-[#FFF4D6]"
            />
            <select
              value={featureId}
              onChange={(e) => setFeatureId(e.target.value)}
              className="px-2 py-1.5 rounded bg-[#030B18] border border-[#C5A059]/40 text-[#FFF4D6]"
            >
              <option value="">All features</option>
              {AI_FEATURE_REGISTRY.map((f) => (
                <option key={f.featureId} value={f.featureId}>
                  {f.shortLabel}
                </option>
              ))}
            </select>
            <select
              value={maxRoute}
              onChange={(e) => setMaxRoute(e.target.value as "on_device_only" | "off")}
              className="px-2 py-1.5 rounded bg-[#030B18] border border-[#C5A059]/40 text-[#FFF4D6]"
            >
              <option value="on_device_only">Lock On-device</option>
              <option value="off">Disable AI</option>
            </select>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="Reason (e.g., Due process legal hold)"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="flex-1 px-2.5 py-1.5 rounded bg-[#030B18] border border-[#C5A059]/40 text-[#FFF4D6]"
            />
            <button
              type="button"
              onClick={async () => {
                await onAddRestriction({
                  studentContactId: studentIdStr ? Number(studentIdStr) : null,
                  featureId: featureId || null,
                  maxAllowedRoute: maxRoute,
                  reason: reason.trim() || "Case-specific privacy restriction",
                });
                setStudentIdStr("");
                setReason("");
              }}
              className="ai-brass-btn px-3 py-1.5 rounded text-xs"
            >
              Add Lock
            </button>
          </div>

          {caseOverrides.length > 0 && (
            <div className="space-y-1.5 max-h-28 overflow-y-auto pt-1">
              {caseOverrides.map((ov) => (
                <div
                  key={ov.id}
                  className="flex items-center justify-between px-2.5 py-1.5 rounded bg-[#041022] border border-[#C5A059]/25"
                >
                  <span>
                    {ov.studentContactId ? `Student #${ov.studentContactId}` : "All Cases"} ·{" "}
                    <strong>{ov.featureId || "All Features"}</strong> →{" "}
                    <span className="text-[#8CE8FF]">{ov.maxAllowedRoute}</span>
                    {ov.reason ? ` (${ov.reason})` : ""}
                  </span>
                  <button
                    type="button"
                    onClick={() => void onRemoveRestriction(ov.id)}
                    className="text-[#FFA69A] hover:underline ml-2"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Staff Assistance Requests */}
      {assistanceRequests.length > 0 && (
        <div className="p-4 rounded bg-[#07162C] border border-[#C5A059]/30 space-y-2">
          <div className="font-semibold text-[#F5DF9F]">
            Staff AI Assistance Requests ({assistanceRequests.length})
          </div>
          {assistanceRequests.map((req) => (
            <div
              key={req.id}
              className="flex items-center justify-between px-3 py-2 rounded bg-[#041022] border border-white/5"
            >
              <div>
                <span className="font-semibold text-[#FFF4D6]">{req.userName}</span> requested{" "}
                <code className="text-[#8CE8FF]">{req.featureId}</code>: {req.reason}
              </div>
              <span className="text-[10px] uppercase text-[#C4B694]">{req.status}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
