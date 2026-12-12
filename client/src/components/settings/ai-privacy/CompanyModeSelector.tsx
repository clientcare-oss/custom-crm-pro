import React from "react";
import { ShieldAlert, HardDrive, Info } from "lucide-react";
import type {
  CompanyAiPolicy,
  CompanyOperatingMode,
  EitherPreference,
} from "@shared/aiPrivacyPolicy";

interface CompanyModeSelectorProps {
  policy: CompanyAiPolicy;
  selectedFeatureIsEither?: boolean;
  onChangeOperatingMode: (mode: CompanyOperatingMode) => void;
  onToggleStrictLocalSync: (strict: boolean) => void;
  onChangeEitherPreference: (pref: EitherPreference) => void;
  onToggleAutoFallback: (allow: boolean) => void;
  disabled?: boolean;
}

const MODES: Array<{ id: CompanyOperatingMode; label: string }> = [
  { id: "on_device_only", label: "On-device only" },
  { id: "cloud_ai", label: "Cloud AI" },
  { id: "choose_by_feature", label: "Choose by feature" },
];

export function CompanyModeSelector({
  policy,
  selectedFeatureIsEither,
  onChangeOperatingMode,
  onToggleStrictLocalSync,
  onChangeEitherPreference,
  onToggleAutoFallback,
  disabled,
}: CompanyModeSelectorProps) {
  const showStrictLocalBar = policy.operatingMode === "on_device_only";
  const showEitherBar =
    policy.operatingMode === "choose_by_feature" && Boolean(selectedFeatureIsEither);

  return (
    <div className="flex flex-col gap-1.5">
      <div
        className="ai-mode-bar"
        role="radiogroup"
        aria-label="Company AI operating mode"
        data-testid="company-mode-selector"
      >
        {MODES.map((m) => {
          const active = policy.operatingMode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={active}
              data-active={active ? "true" : "false"}
              data-testid={`mode-btn-${m.id}`}
              disabled={disabled}
              onClick={() => onChangeOperatingMode(m.id)}
              className="ai-mode-segment"
            >
              {m.label}
            </button>
          );
        })}
      </div>

      {/* Explicit Scope A vs Scope B transparency & strict local sync option when On-device only */}
      {showStrictLocalBar && (
        <div
          className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-md bg-[#041226]/90 border border-[#34A4B8]/40 text-xs text-[#DDECF2]"
          data-testid="on-device-policy-banner"
        >
          <div className="flex items-center gap-2">
            <HardDrive className="w-3.5 h-3.5 text-[#59D5FF] shrink-0" />
            <span>
              <strong>On-device AI Inference (Scope A):</strong> Zero cloud AI fallback. CRM records
              remain in hosted company storage unless strict local-only sync block is enabled.
            </span>
          </div>
          <label className="inline-flex items-center gap-2 cursor-pointer select-none font-medium text-[#F5E0A6]">
            <input
              type="checkbox"
              checked={policy.strictFullyLocalSyncBlock}
              disabled={disabled}
              onChange={(e) => onToggleStrictLocalSync(e.target.checked)}
              className="accent-[#DFBE77] rounded"
            />
            <span>Stricter fully local mode (block CRM sync of derived findings)</span>
          </label>
        </div>
      )}

      {/* Compact Either preference & cloud fallback guardrail when an Either feature is selected */}
      {showEitherBar && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1 rounded-md bg-[#041022]/80 border border-[#C5A059]/25 text-[11px] text-[#D8CCA8]">
          <div className="flex items-center gap-2">
            <Info className="w-3.5 h-3.5 text-[#DFBE77] shrink-0" />
            <span>
              <strong>“Either” routing behavior:</strong>
            </span>
            <select
              aria-label="Either feature preference"
              value={policy.eitherPreference}
              disabled={disabled}
              onChange={(e) => onChangeEitherPreference(e.target.value as EitherPreference)}
              className="bg-[#091A33] text-[#F5EAD6] border border-[#C5A059]/45 rounded px-2 py-0.5 text-[11px]"
            >
              <option value="prefer_local">Prefer local processor</option>
              <option value="prefer_cloud">Prefer approved cloud AI</option>
              <option value="ask_before_switch">Ask before switching destination</option>
            </select>
          </div>
          <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={policy.allowAutomaticCloudFallback}
              disabled={disabled}
              onChange={(e) => onToggleAutoFallback(e.target.checked)}
              className="accent-[#DFBE77]"
            />
            <span>
              Allow automatic cloud fallback if local processor disconnects{" "}
              <span className="text-[#A99B7A]">(off by default)</span>
            </span>
          </label>
        </div>
      )}

      {/* Company-wide Disabled or Emergency Pause live banner */}
      {(!policy.aiEnabled || policy.emergencyPaused) && (
        <div
          className="flex items-center gap-2 px-3 py-1.5 rounded-md bg-[#2A0E12]/92 border border-[#E05A47]/65 text-xs text-[#FFE5E0]"
          data-testid="ai-halt-banner"
        >
          <ShieldAlert className="w-4 h-4 text-[#FF7A66] shrink-0" />
          <span>
            {policy.emergencyPaused
              ? `Emergency AI Pause is active${
                  policy.emergencyPauseReason ? ` — ${policy.emergencyPauseReason}` : ""
                }. All new and queued AI processing is halted immediately.`
              : "AI is disabled company-wide. Non-AI CRM workflows remain fully available."}
          </span>
        </div>
      )}
    </div>
  );
}
