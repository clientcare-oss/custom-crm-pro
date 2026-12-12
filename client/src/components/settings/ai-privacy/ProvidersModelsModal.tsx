import React, { useState } from "react";
import { X, KeyRound, CheckCircle2, AlertTriangle, RefreshCw, Trash2, Server, Cloud } from "lucide-react";
import type { CostPayer, ProviderSummaryView } from "@shared/aiPrivacyPolicy";

interface ProvidersModelsModalProps {
  open: boolean;
  providers: ProviderSummaryView[];
  onClose: () => void;
  onSaveProvider: (input: {
    providerId: string;
    enabled: boolean;
    deploymentType: "platform_managed" | "company_api_key" | "company_local";
    payer: CostPayer;
    endpointUrl: string | null;
    defaultModel: string | null;
    contextLimit: number;
    monthlySpendLimitCents: number | null;
    newApiKey?: string | null;
    revokeCredential?: boolean;
  }) => Promise<void>;
  onTestProvider: (providerId: string) => Promise<void>;
}

const PAYER_LABELS: Record<CostPayer, string> = {
  crm_platform: "CRM Platform Included",
  purchasing_company: "Purchasing Company",
  company_provider_account: "Company Provider Account",
  local_infrastructure: "Company Local Hardware",
};

export function ProvidersModelsModal({
  open,
  providers,
  onClose,
  onSaveProvider,
  onTestProvider,
}: ProvidersModelsModalProps) {
  const [filterCat, setFilterCat] = useState<"all" | "llm" | "supporting">("all");
  const [editingKeyFor, setEditingKeyFor] = useState<string | null>(null);
  const [apiKeyDraft, setApiKeyDraft] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  if (!open) return null;

  const filtered = providers.filter((p) => {
    if (filterCat === "llm") return p.category === "llm";
    if (filterCat === "supporting") return p.category !== "llm";
    return true;
  });

  const handleToggleEnabled = async (p: ProviderSummaryView) => {
    setBusyId(p.providerId);
    try {
      await onSaveProvider({
        providerId: p.providerId,
        enabled: !p.enabled,
        deploymentType: p.deploymentType,
        payer: p.payer,
        endpointUrl: p.endpointUrl,
        defaultModel: p.defaultModel,
        contextLimit: p.contextLimit,
        monthlySpendLimitCents: p.monthlySpendLimitCents,
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveKey = async (p: ProviderSummaryView) => {
    if (!apiKeyDraft.trim()) return;
    setBusyId(p.providerId);
    try {
      await onSaveProvider({
        providerId: p.providerId,
        enabled: p.enabled,
        deploymentType: "company_api_key",
        payer: "company_provider_account",
        endpointUrl: p.endpointUrl,
        defaultModel: p.defaultModel,
        contextLimit: p.contextLimit,
        monthlySpendLimitCents: p.monthlySpendLimitCents,
        newApiKey: apiKeyDraft.trim(),
      });
      setApiKeyDraft("");
      setEditingKeyFor(null);
    } finally {
      setBusyId(null);
    }
  };

  const handleRevokeKey = async (p: ProviderSummaryView) => {
    setBusyId(p.providerId);
    try {
      await onSaveProvider({
        providerId: p.providerId,
        enabled: p.enabled,
        deploymentType: p.deploymentType,
        payer: p.payer,
        endpointUrl: p.endpointUrl,
        defaultModel: p.defaultModel,
        contextLimit: p.contextLimit,
        monthlySpendLimitCents: p.monthlySpendLimitCents,
        revokeCredential: true,
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleModelChange = async (p: ProviderSummaryView, model: string) => {
    setBusyId(p.providerId);
    try {
      await onSaveProvider({
        providerId: p.providerId,
        enabled: p.enabled,
        deploymentType: p.deploymentType,
        payer: p.payer,
        endpointUrl: p.endpointUrl,
        defaultModel: model,
        contextLimit: p.contextLimit,
        monthlySpendLimitCents: p.monthlySpendLimitCents,
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="providers-models-title"
      data-testid="providers-models-modal"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl max-h-[88vh] flex flex-col rounded-lg bg-[#09182E] border border-[#C5A059]/70 shadow-[0_24px_60px_rgba(0,0,0,0.92)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 bg-[#000820] border-b border-[#C5A059]/35">
          <div>
            <h2
              id="providers-models-title"
              className="text-xl font-semibold text-[#F5DF9F]"
              style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
            >
              Providers &amp; Models
            </h2>
            <p className="text-xs text-[#C4B694] mt-0.5">
              Company-isolated provider credentials (AES-256-GCM encrypted server-side, never returned
              unmasked). Supporting OCR, STT, TTS, and embedding engines are separated from core LLMs.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded bg-[#0A1930] border border-[#C5A059]/40 p-0.5 text-xs">
              {(
                [
                  { id: "all", label: `All (${providers.length})` },
                  {
                    id: "llm",
                    label: `Core LLMs (${providers.filter((p) => p.category === "llm").length})`,
                  },
                  {
                    id: "supporting",
                    label: `OCR · STT · TTS (${providers.filter((p) => p.category !== "llm").length})`,
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterCat(tab.id)}
                  className={`px-2.5 py-1 rounded transition-colors ${
                    filterCat === tab.id
                      ? "bg-[#C5A059]/25 text-[#F6E1A9] font-semibold"
                      : "text-[#B4C0CF] hover:text-[#FFF4D6]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="ai-navy-btn px-2.5 py-1.5 rounded text-xs inline-flex items-center gap-1"
            >
              <X className="w-3.5 h-3.5" />
              <span>Close</span>
            </button>
          </div>
        </div>

        <div className="p-5 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {filtered.map((p) => {
            const isBusy = busyId === p.providerId;
            return (
              <div
                key={p.providerId}
                data-testid={`provider-card-${p.providerId}`}
                className="p-4 rounded-md bg-[#0C1F3B]/90 border border-[#C5A059]/35 flex flex-col gap-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      {p.location === "local" ? (
                        <Server className="w-4 h-4 text-[#59D5FF]" />
                      ) : (
                        <Cloud className="w-4 h-4 text-[#DFBE77]" />
                      )}
                      <span className="font-semibold text-[#FFF4D6] text-sm">{p.displayName}</span>
                      <span className="px-1.5 py-0.5 rounded text-[10px] uppercase tracking-wider bg-[#041022] border border-[#C5A059]/30 text-[#C8B996]">
                        {p.category}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#9FB1C5] mt-0.5">
                      {p.adapterStatusLabel} · Payer: {PAYER_LABELS[p.payer]}
                    </div>
                  </div>
                  <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={p.enabled}
                      disabled={isBusy}
                      onChange={() => void handleToggleEnabled(p)}
                      className="accent-[#DFBE77]"
                    />
                    <span className={p.enabled ? "text-[#5AE693] font-medium" : "text-[#9AA8B8]"}>
                      {p.enabled ? "Enabled" : "Off"}
                    </span>
                  </label>
                </div>

                {/* Model & Context Selector */}
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <label className="block text-[10px] uppercase text-[#A89A78] mb-0.5">
                      Default Model
                    </label>
                    <select
                      value={p.defaultModel || ""}
                      disabled={isBusy}
                      onChange={(e) => void handleModelChange(p, e.target.value)}
                      className="w-full px-2 py-1 rounded bg-[#051022] border border-[#C5A059]/35 text-[#F5EAD6] text-xs"
                    >
                      {p.authorizedModels.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] uppercase text-[#A89A78] mb-0.5">
                      Deployment / Credential
                    </label>
                    <div className="px-2 py-1 rounded bg-[#051022] border border-[#C5A059]/25 text-[#D8CCA8] text-xs truncate">
                      {p.location === "local"
                        ? "Local Device Worker"
                        : p.hasCredential
                        ? `Key: ${p.maskedApiKey}`
                        : p.deploymentType === "platform_managed"
                        ? "Platform Managed"
                        : "No API key stored"}
                    </div>
                  </div>
                </div>

                {/* Credential Input Row (Cloud Providers) */}
                {p.location === "cloud" && editingKeyFor === p.providerId && (
                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="password"
                      value={apiKeyDraft}
                      onChange={(e) => setApiKeyDraft(e.target.value)}
                      placeholder="Paste company API key (stored AES-256-GCM encrypted)"
                      className="flex-1 px-2.5 py-1.5 text-xs rounded bg-[#030B18] border border-[#DFBE77]/60 text-[#FFF4D6]"
                    />
                    <button
                      type="button"
                      disabled={isBusy || !apiKeyDraft.trim()}
                      onClick={() => void handleSaveKey(p)}
                      className="ai-brass-btn px-3 py-1.5 rounded text-xs"
                    >
                      Save Key
                    </button>
                  </div>
                )}

                {/* Status & Action Strip */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/5 text-[11px]">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {p.lastTestStatus === "ok" && (
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#52D485] shrink-0" />
                    )}
                    {p.lastTestStatus === "error" && (
                      <AlertTriangle className="w-3.5 h-3.5 text-[#F0886B] shrink-0" />
                    )}
                    <span className="text-[#B8C4D4] truncate" title={p.lastTestMessage || ""}>
                      {p.lastTestMessage || "Not yet tested"}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {p.location === "cloud" && (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setEditingKeyFor(editingKeyFor === p.providerId ? null : p.providerId);
                            setApiKeyDraft("");
                          }}
                          className="ai-navy-btn px-2 py-1 rounded text-[11px] inline-flex items-center gap-1"
                        >
                          <KeyRound className="w-3 h-3" />
                          <span>{p.hasCredential ? "Replace key" : "Add key"}</span>
                        </button>
                        {p.hasCredential && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleRevokeKey(p)}
                            title="Revoke stored credential"
                            className="px-2 py-1 rounded text-[11px] bg-[#2C1414] border border-[#E05A47]/50 text-[#FFC6BC] hover:bg-[#3F1C1C]"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </>
                    )}
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={async () => {
                        setBusyId(p.providerId);
                        try {
                          await onTestProvider(p.providerId);
                        } finally {
                          setBusyId(null);
                        }
                      }}
                      className="ai-navy-btn px-2.5 py-1 rounded text-[11px] inline-flex items-center gap-1"
                    >
                      <RefreshCw className={`w-3 h-3 ${isBusy ? "animate-spin" : ""}`} />
                      <span>Test</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
