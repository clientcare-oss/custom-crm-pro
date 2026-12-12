import React, { useState, useMemo } from "react";
import { ChevronDown, Search, AlertTriangle, Layers } from "lucide-react";
import {
  AI_FEATURE_REGISTRY,
  FEATURE_ROUTE_LABELS,
  PRIMARY_ROUTING_FEATURES,
  type FeatureRouteMode,
} from "@shared/aiFeatureRegistry";
import {
  resolveEffectiveFeatureRoute,
  type CompanyAiPolicy,
  type PlatformSafeguards,
} from "@shared/aiPrivacyPolicy";

interface FeatureRoutingBankProps {
  policy: CompanyAiPolicy;
  safeguards: PlatformSafeguards;
  selectedFeatureId: string;
  activeRouteFilter: FeatureRouteMode | "all";
  localWorkerOnline: boolean;
  onSelectFeature: (featureId: string) => void;
  onChangeFeatureRoute: (featureId: string, mode: FeatureRouteMode) => void;
  onClearRouteFilter: () => void;
  disabled?: boolean;
}

export function FeatureRoutingBank({
  policy,
  safeguards,
  selectedFeatureId,
  activeRouteFilter,
  localWorkerOnline,
  onSelectFeature,
  onChangeFeatureRoute,
  onClearRouteFilter,
  disabled,
}: FeatureRoutingBankProps) {
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [showSecondary, setShowSecondary] = useState(false);

  const secondaryFeatures = useMemo(
    () => AI_FEATURE_REGISTRY.filter((f) => !f.primaryInRoutingBank),
    []
  );

  const visibleFeatures = useMemo(() => {
    const base = showSecondary ? AI_FEATURE_REGISTRY : PRIMARY_ROUTING_FEATURES;
    return base.filter((f) => {
      if (activeRouteFilter !== "all") {
        const eff = resolveEffectiveFeatureRoute(f.featureId, policy, safeguards);
        if (eff !== activeRouteFilter) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          f.displayName.toLowerCase().includes(q) ||
          f.shortLabel.toLowerCase().includes(q) ||
          f.category.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [showSecondary, activeRouteFilter, searchQuery, policy, safeguards]);

  const isGlobalLock = policy.operatingMode !== "choose_by_feature";

  return (
    <div className="flex flex-col h-full" data-testid="feature-routing-bank">
      <div className="flex items-center justify-between gap-2">
        <h2 className="ai-section-heading">Feature routing</h2>
        <div className="flex items-center gap-1.5">
          {activeRouteFilter !== "all" && (
            <button
              type="button"
              onClick={onClearRouteFilter}
              className="px-1.5 py-0.5 rounded text-[10px] bg-[#17365B] text-[#8CE6FF] border border-[#59D5FF]/50 hover:bg-[#1E4472]"
            >
              {FEATURE_ROUTE_LABELS[activeRouteFilter]} ×
            </button>
          )}
          <button
            type="button"
            title="Search features"
            aria-label="Search features"
            onClick={() => setShowSearch((v) => !v)}
            className={`p-1 rounded border transition-colors ${
              showSearch
                ? "bg-[#153152] border-[#DFBE77]/70 text-[#F6E1A9]"
                : "bg-[#061327] border-[#C5A059]/30 text-[#BFB398] hover:text-[#F6E1A9]"
            }`}
          >
            <Search className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Show supporting CRM AI features"
            onClick={() => setShowSecondary((v) => !v)}
            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] transition-colors ${
              showSecondary
                ? "bg-[#153152] border-[#DFBE77]/70 text-[#F6E1A9]"
                : "bg-[#061327] border-[#C5A059]/30 text-[#BFB398] hover:text-[#F6E1A9]"
            }`}
          >
            <Layers className="w-3 h-3" />
            <span>{showSecondary ? "Primary 10" : `+${secondaryFeatures.length} more`}</span>
          </button>
        </div>
      </div>
      <div className="ai-section-rule" />

      {showSearch && (
        <div className="mb-2">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter AI features..."
            className="w-full px-2.5 py-1 text-xs rounded bg-[#040E1F] border border-[#C5A059]/45 text-[#F5EAD6] placeholder:text-[#7D8BA0] focus:outline-none focus:border-[#59D5FF]"
          />
        </div>
      )}

      {/* Primary 10-Row Routing Bank */}
      <div
        className={`flex flex-col gap-1.5 flex-1 ${
          showSecondary ? "max-h-[346px] overflow-y-auto pr-1" : ""
        }`}
        role="listbox"
        aria-label="AI Feature Routing Bank"
      >
        {visibleFeatures.map((feat) => {
          const isSelected = feat.featureId === selectedFeatureId;
          const effectiveMode = resolveEffectiveFeatureRoute(
            feat.featureId,
            policy,
            safeguards
          );
          const needsWorkerWarning =
            effectiveMode === "on_device_only" && !localWorkerOnline;

          return (
            <div
              key={feat.featureId}
              role="option"
              aria-selected={isSelected}
              data-selected={isSelected ? "true" : "false"}
              data-testid={`feature-row-${feat.featureId}`}
              tabIndex={0}
              onClick={() => onSelectFeature(feat.featureId)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelectFeature(feat.featureId);
                }
              }}
              className="ai-feature-row"
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className={`text-[13px] truncate ${
                    isSelected ? "text-[#FFFFFF] font-semibold" : "text-[#EAE0CC]"
                  }`}
                >
                  {feat.shortLabel}
                </span>
                {!feat.primaryInRoutingBank && (
                  <span className="text-[9px] uppercase tracking-wider px-1 py-0.2 rounded bg-[#142D4C] text-[#AFC3DB] shrink-0">
                    Extra
                  </span>
                )}
                {needsWorkerWarning && (
                  <span
                    title="Local worker offline — tasks for this feature will pause without cloud fallback"
                    className="text-[#F0B429] shrink-0"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                  </span>
                )}
              </div>

              <div
                className="relative shrink-0"
                onClick={(e) => e.stopPropagation()}
              >
                <select
                  aria-label={`${feat.displayName} processing route`}
                  data-testid={`feature-select-${feat.featureId}`}
                  value={effectiveMode}
                  disabled={disabled || !policy.aiEnabled || policy.emergencyPaused}
                  onChange={(e) =>
                    onChangeFeatureRoute(
                      feat.featureId,
                      e.target.value as FeatureRouteMode
                    )
                  }
                  className="ai-feature-select"
                  title={
                    isGlobalLock
                      ? `Company mode is '${policy.operatingMode}'. Changing a feature switches to Choose by feature.`
                      : feat.description
                  }
                >
                  {feat.supportedModes.map((m) => (
                    <option key={m} value={m} className="bg-[#07152B] text-[#F5EAD6]">
                      {FEATURE_ROUTE_LABELS[m]}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-[#DFBE77] pointer-events-none absolute right-2 top-1/2 -translate-y-1/2" />
              </div>

              {/* Illuminated right-edge terminal dot for the live SVG conduit */}
              {isSelected && effectiveMode !== "off" && (
                <span
                  aria-hidden="true"
                  className="hidden lg:block absolute -right-[5px] top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-[#7EE6FF] shadow-[0_0_10px_#4FD1FF] z-10"
                />
              )}
            </div>
          );
        })}

        {visibleFeatures.length === 0 && (
          <div className="py-8 text-center text-xs text-[#9AA8B8]">
            No features match the current filter.
          </div>
        )}
      </div>
    </div>
  );
}
