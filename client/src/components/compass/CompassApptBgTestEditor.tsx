import React from "react";
import { ArrowLeftRight, Check, Copy, FlaskConical, RotateCcw, X } from "lucide-react";
import { toast } from "sonner";
import { ScopedErrorBoundary } from "@/components/ScopedErrorBoundary";

export type ApptBgVariant = "current" | "new-blue";
export type ApptBgScope = "all" | "cards";

export interface ApptBgTestSettings {
  variant: ApptBgVariant;
  scope: ApptBgScope;
  brightness: number;
  saturate: number;
  contrast: number;
}

export const APPT_BG_TEST_STORAGE_KEY = "waypoint_compass_appt_bg_test_v1";

export const DEFAULT_APPT_BG_TEST_SETTINGS: ApptBgTestSettings = {
  variant: "current",
  scope: "all",
  brightness: 100,
  saturate: 100,
  contrast: 100,
};

export function loadApptBgTestSettings(): ApptBgTestSettings {
  if (typeof window === "undefined") return DEFAULT_APPT_BG_TEST_SETTINGS;
  try {
    const raw = window.localStorage.getItem(APPT_BG_TEST_STORAGE_KEY);
    if (!raw) return DEFAULT_APPT_BG_TEST_SETTINGS;
    const parsed = JSON.parse(raw);
    return {
      variant: parsed?.variant === "new-blue" ? "new-blue" : "current",
      scope: parsed?.scope === "cards" ? "cards" : "all",
      brightness:
        typeof parsed?.brightness === "number"
          ? Math.max(75, Math.min(140, parsed.brightness))
          : 100,
      saturate:
        typeof parsed?.saturate === "number"
          ? Math.max(75, Math.min(155, parsed.saturate))
          : 100,
      contrast:
        typeof parsed?.contrast === "number"
          ? Math.max(80, Math.min(135, parsed.contrast))
          : 100,
    };
  } catch {
    return DEFAULT_APPT_BG_TEST_SETTINGS;
  }
}

export function saveApptBgTestSettings(settings: ApptBgTestSettings): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(APPT_BG_TEST_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors in private sessions
  }
}

export interface CompassApptBgTestEditorProps {
  settings: ApptBgTestSettings;
  isShowingAppointmentBoxes: boolean;
  onChange: (next: ApptBgTestSettings) => void;
  onShowAppointmentBoxes: () => void;
  onClose: () => void;
}

function CompassApptBgTestEditorInner({
  settings,
  isShowingAppointmentBoxes,
  onChange,
  onShowAppointmentBoxes,
  onClose,
}: CompassApptBgTestEditorProps) {
  const isNewBlue = settings.variant === "new-blue";
  const isCustomized =
    settings.variant !== DEFAULT_APPT_BG_TEST_SETTINGS.variant ||
    settings.scope !== DEFAULT_APPT_BG_TEST_SETTINGS.scope ||
    settings.brightness !== 100 ||
    settings.saturate !== 100 ||
    settings.contrast !== 100;

  const handleFlip = () => {
    onChange({
      ...settings,
      variant: isNewBlue ? "current" : "new-blue",
    });
  };

  const handleReset = () => {
    onChange({ ...DEFAULT_APPT_BG_TEST_SETTINGS });
    toast.info("Appointment box background reset to Current default");
  };

  const handleCopyChoice = () => {
    const summary = `Appointment Box Background: ${
      isNewBlue ? "New Blue" : "Current"
    } | Scope: ${settings.scope === "all" ? "All appointment boxes" : "Session cards only"} | Brightness: ${
      settings.brightness
    }% | Blue Richness: ${settings.saturate}% | Contrast: ${settings.contrast}%`;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard
        .writeText(summary)
        .then(() => toast.success("Copied background test settings"))
        .catch(() => toast.info(summary));
    } else {
      toast.info(summary);
    }
  };

  return (
    <div
      role="dialog"
      aria-label="Appointment Box Background Test Editor"
      data-testid="compass-appt-bg-test-editor"
      className="absolute right-4 top-16 lg:right-auto lg:left-7 lg:top-[472px] z-40 w-[308px] sm:w-[332px] rounded-2xl border border-[#C5A059]/55 bg-[#041022]/96 p-4 backdrop-blur-md shadow-[0_24px_60px_rgba(0,4,14,0.92),inset_0_1px_0_rgba(255,236,184,0.18)] text-[#F6F0E2] space-y-3.5"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-7 h-7 rounded-lg bg-[#0B2240] border border-[#C5A059]/50 flex items-center justify-center shrink-0">
            <FlaskConical className="w-3.5 h-3.5 text-[#F4D27B]" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-[0.09em] text-[#F4D27B] leading-tight">
              Test Editor · Box Fill
            </p>
            <p className="text-[11px] text-[#B8CCE4] leading-tight mt-0.5 truncate">
              Compare appointment box backgrounds live
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Test Editor"
          className="p-1.5 rounded-lg text-[#B8CCE4] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {!isShowingAppointmentBoxes && (
        <button
          type="button"
          data-testid="compass-bg-test-jump-appts"
          onClick={onShowAppointmentBoxes}
          className="w-full py-1.5 px-3 rounded-lg text-xs font-semibold bg-sky-500/18 hover:bg-sky-500/28 border border-sky-400/45 text-sky-100 transition-colors cursor-pointer"
        >
          Switch to Next Meeting to view appointment boxes →
        </button>
      )}

      {/* A/B Swatch Picker */}
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          data-testid="compass-bg-option-current"
          aria-pressed={!isNewBlue}
          onClick={() => onChange({ ...settings, variant: "current" })}
          className={`group text-left rounded-xl p-2 border transition-all cursor-pointer ${
            !isNewBlue
              ? "border-[#F4D27B] bg-[#0B2240]/90 shadow-[0_0_14px_rgba(244,210,123,0.22)]"
              : "border-white/15 bg-[#06152A]/80 hover:border-[#C5A059]/50"
          }`}
        >
          <div
            className="h-10 w-full rounded-lg border border-[#C5A059]/45 relative overflow-hidden mb-1.5"
            style={{
              backgroundImage: "url('/images/admiralty-navy-patina.png')",
              backgroundSize: "cover",
              backgroundPosition: "center",
            }}
          >
            {!isNewBlue && (
              <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-[#F4D27B] text-[#07162B] flex items-center justify-center shadow">
                <Check className="w-2.5 h-2.5 stroke-[3]" />
              </span>
            )}
          </div>
          <span className="block text-[12px] font-semibold text-[#FCF7EB] leading-tight">
            Current Dark
          </span>
          <span className="block text-[10.5px] text-[#A8BFD8] leading-tight mt-0.5">
            Original mottled patina
          </span>
        </button>

        <button
          type="button"
          data-testid="compass-bg-option-new-blue"
          aria-pressed={isNewBlue}
          onClick={() => onChange({ ...settings, variant: "new-blue" })}
          className={`group text-left rounded-xl p-2 border transition-all cursor-pointer ${
            isNewBlue
              ? "border-[#F4D27B] bg-[#0B2240]/90 shadow-[0_0_14px_rgba(244,210,123,0.22)]"
              : "border-white/15 bg-[#06152A]/80 hover:border-[#C5A059]/50"
          }`}
        >
          <div
            className="h-10 w-full rounded-lg border border-[#C5A059]/45 relative overflow-hidden mb-1.5"
            style={{
              backgroundImage: "url('/images/admiralty-blue-swatch-test.png')",
              backgroundSize: "cover",
              backgroundPosition: "center",
            }}
          >
            {isNewBlue && (
              <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-[#F4D27B] text-[#07162B] flex items-center justify-center shadow">
                <Check className="w-2.5 h-2.5 stroke-[3]" />
              </span>
            )}
          </div>
          <span className="block text-[12px] font-semibold text-[#FCF7EB] leading-tight">
            New Blue
          </span>
          <span className="block text-[10.5px] text-[#A8BFD8] leading-tight mt-0.5">
            Uploaded velvet swatch
          </span>
        </button>
      </div>

      {/* Rapid A <-> B Quick Flip */}
      <button
        type="button"
        data-testid="compass-bg-quick-flip-btn"
        onClick={handleFlip}
        className="w-full py-2 px-3 rounded-xl text-xs font-bold bg-gradient-to-r from-[#DFBE77] via-[#C5A059] to-[#9E7D3B] text-[#07162B] border border-[#FFE394]/60 shadow-[0_3px_10px_rgba(0,0,0,0.72)] hover:brightness-110 transition-all flex items-center justify-center gap-2 cursor-pointer"
      >
        <ArrowLeftRight className="w-3.5 h-3.5" />
        <span>Flip to {isNewBlue ? "Current Dark" : "New Blue"}</span>
      </button>

      {/* Scope Toggle */}
      <div className="space-y-1.5">
        <span className="block text-[10.5px] font-semibold uppercase tracking-wider text-[#C6B697]">
          Apply To
        </span>
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-[#020B18] border border-white/10">
          <button
            type="button"
            data-testid="compass-bg-scope-all"
            onClick={() => onChange({ ...settings, scope: "all" })}
            className={`py-1.5 px-2 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
              settings.scope === "all"
                ? "bg-[#133258] text-[#FFF4D4] border border-[#C5A059]/45"
                : "text-[#9EB7D4] hover:text-white"
            }`}
          >
            All Appt Boxes
          </button>
          <button
            type="button"
            data-testid="compass-bg-scope-cards"
            onClick={() => onChange({ ...settings, scope: "cards" })}
            className={`py-1.5 px-2 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
              settings.scope === "cards"
                ? "bg-[#133258] text-[#FFF4D4] border border-[#C5A059]/45"
                : "text-[#9EB7D4] hover:text-white"
            }`}
          >
            Cards Only
          </button>
        </div>
      </div>

      {/* Live Fine-Tuning Sliders (Applied ONLY to box background plate — keeps text/icons crisp!) */}
      <div className="space-y-2.5 pt-1 border-t border-white/10">
        {(
          [
            { label: "Brightness", key: "brightness" as const, min: 75, max: 140 },
            { label: "Blue Richness", key: "saturate" as const, min: 75, max: 155 },
            { label: "Contrast", key: "contrast" as const, min: 80, max: 135 },
          ] as const
        ).map((ctrl) => (
          <div key={ctrl.key} className="space-y-1">
            <div className="flex items-center justify-between text-[11px] text-[#C8D7EA]">
              <span>{ctrl.label}</span>
              <span className="font-mono text-[#F4D27B]">{settings[ctrl.key]}%</span>
            </div>
            <input
              type="range"
              aria-label={ctrl.label}
              min={ctrl.min}
              max={ctrl.max}
              value={settings[ctrl.key]}
              onChange={(e) =>
                onChange({ ...settings, [ctrl.key]: Number(e.target.value) })
              }
              className="w-full h-1.5 bg-white/20 rounded-lg appearance-none cursor-pointer accent-amber-400"
            />
          </div>
        ))}
      </div>

      {/* Footer Actions */}
      <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
        <button
          type="button"
          data-testid="compass-bg-reset-btn"
          onClick={handleReset}
          disabled={!isCustomized}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium border border-[#3A2C18] bg-[#020A17] text-[#D8C7A5] hover:bg-[#07162B] hover:text-[#FFF4D4] disabled:opacity-45 transition-colors cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Reset</span>
        </button>

        <button
          type="button"
          data-testid="compass-bg-copy-btn"
          onClick={handleCopyChoice}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold border border-[#C5A059]/45 bg-[#091F3B] text-[#F4D27B] hover:bg-[#103057] transition-colors cursor-pointer"
        >
          <Copy className="w-3 h-3" />
          <span>Copy Choice</span>
        </button>
      </div>
    </div>
  );
}

export function CompassApptBgTestEditor(props: CompassApptBgTestEditorProps) {
  return (
    <ScopedErrorBoundary moduleName="Case Compass Background Test Editor">
      <CompassApptBgTestEditorInner {...props} />
    </ScopedErrorBoundary>
  );
}

export default CompassApptBgTestEditor;
