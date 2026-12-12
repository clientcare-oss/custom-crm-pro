import React, { useRef, useState } from "react";
import {
  PRIMARY_ROUTING_FEATURES,
  getRegisteredAiFeature,
  type FeatureRouteMode,
} from "@shared/aiFeatureRegistry";
import {
  resolveEffectiveFeatureRoute,
  type CompanyAiPolicy,
  type PlatformSafeguards,
} from "@shared/aiPrivacyPolicy";

interface RoutingEquipmentBayProps {
  policy: CompanyAiPolicy;
  safeguards: PlatformSafeguards;
  selectedFeatureId: string;
  localWorkerOnline: boolean;
  onChangeFeatureRoute: (featureId: string, mode: FeatureRouteMode) => void;
  disabled?: boolean;
}

const LEVER_POSITIONS: Array<{
  mode: FeatureRouteMode;
  label: string;
  pct: number;
}> = [
  { mode: "on_device_only", label: "Local", pct: 12 },
  { mode: "either", label: "Either", pct: 37 },
  { mode: "cloud_only", label: "Cloud", pct: 63 },
  { mode: "off", label: "Off", pct: 88 },
];

export function RoutingEquipmentBay({
  policy,
  safeguards,
  selectedFeatureId,
  localWorkerOnline,
  onChangeFeatureRoute,
  disabled,
}: RoutingEquipmentBayProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const feature =
    getRegisteredAiFeature(selectedFeatureId) ?? PRIMARY_ROUTING_FEATURES[0];
  const effectiveRoute = resolveEffectiveFeatureRoute(
    feature.featureId,
    policy,
    safeguards
  );

  // Calculate normalized Y start (in SVG 0..240 viewBox) matching the selected feature row position
  const primaryIdx = PRIMARY_ROUTING_FEATURES.findIndex(
    (f) => f.featureId === feature.featureId
  );
  const startY =
    primaryIdx >= 0 ? Math.min(220, Math.max(24, 34 + primaryIdx * 20)) : 52;

  const isLocalActive =
    effectiveRoute === "on_device_only" || effectiveRoute === "either";
  const isCloudActive =
    effectiveRoute === "cloud_only" || effectiveRoute === "either";
  const isPrimaryCloud =
    effectiveRoute === "cloud_only" ||
    (effectiveRoute === "either" && policy.eitherPreference === "prefer_cloud");
  const isEitherFallbackAllowed =
    effectiveRoute === "either" && policy.allowAutomaticCloudFallback;

  const leverPos =
    LEVER_POSITIONS.find((p) => p.mode === effectiveRoute) ?? LEVER_POSITIONS[0];

  const modeHeadingSuffix =
    effectiveRoute === "on_device_only"
      ? "Local only"
      : effectiveRoute === "cloud_only"
      ? "Cloud AI"
      : effectiveRoute === "either"
      ? "Either"
      : "Off";

  const statusExplanation = (() => {
    if (policy.emergencyPaused) return "Emergency AI pause — all routes halted";
    if (!policy.aiEnabled) return "AI disabled company-wide";
    if (effectiveRoute === "on_device_only") {
      return localWorkerOnline
        ? "Cloud AI disconnected for this feature"
        : "Local processor offline — queued work paused safely";
    }
    if (effectiveRoute === "cloud_only") {
      return "Routed to company-approved Cloud AI provider";
    }
    if (effectiveRoute === "either") {
      if (policy.eitherPreference === "prefer_cloud") {
        return "Prefers Cloud AI · Local backup available";
      }
      if (policy.eitherPreference === "ask_before_switch") {
        return "Prefers Local · Prompts before switching to Cloud";
      }
      return isEitherFallbackAllowed
        ? "Local first · Cloud fallback authorized if offline"
        : "Local first · Cloud fallback blocked unless approved";
    }
    return "AI processing disconnected for this feature";
  })();

  const applyNearestDetent = (clientX: number) => {
    if (disabled || !trackRef.current) return;
    const rect = trackRef.current.getBoundingClientRect();
    const relPct = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
    const supported = LEVER_POSITIONS.filter((p) =>
      feature.supportedModes.includes(p.mode)
    );
    let best = supported[0] ?? LEVER_POSITIONS[0];
    let minDist = Infinity;
    for (const candidate of supported) {
      const d = Math.abs(candidate.pct - relPct);
      if (d < minDist) {
        minDist = d;
        best = candidate;
      }
    }
    if (best.mode !== effectiveRoute) {
      onChangeFeatureRoute(feature.featureId, best.mode);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;
    const supported = LEVER_POSITIONS.filter((p) =>
      feature.supportedModes.includes(p.mode)
    );
    const idx = supported.findIndex((p) => p.mode === effectiveRoute);
    if (e.key === "ArrowRight" || e.key === "ArrowUp") {
      e.preventDefault();
      const next = supported[(idx + 1) % supported.length];
      if (next) onChangeFeatureRoute(feature.featureId, next.mode);
    } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
      e.preventDefault();
      const prev = supported[(idx - 1 + supported.length) % supported.length];
      if (prev) onChangeFeatureRoute(feature.featureId, prev.mode);
    } else if (["1", "2", "3", "4"].includes(e.key)) {
      const target = LEVER_POSITIONS[Number(e.key) - 1];
      if (target && feature.supportedModes.includes(target.mode)) {
        e.preventDefault();
        onChangeFeatureRoute(feature.featureId, target.mode);
      }
    }
  };

  return (
    <div className="flex flex-col h-full justify-between" data-testid="routing-equipment-bay">
      {/* Upper Hardware Shelf with Live Illuminated SVG Routing Conduit */}
      <div className="ai-equipment-upper">
        {/* Live SVG Routing Conduit Overlay */}
        <svg
          viewBox="0 0 460 240"
          preserveAspectRatio="none"
          className="hidden lg:block absolute inset-0 w-full h-full pointer-events-none z-10"
          aria-hidden="true"
        >
          <defs>
            <filter id="cyanGlow" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="3.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Subtle unlit base conduit tracks */}
          <path
            d={`M 0 ${startY} L 28 ${startY} Q 38 ${startY} 38 ${startY < 118 ? startY + 10 : startY - 10} L 38 110 Q 38 120 48 120 L 92 120`}
            fill="none"
            stroke="rgba(79,209,255,0.12)"
            strokeWidth="2.2"
          />

          {/* Active Route Trace -> Local Processor */}
          {isLocalActive && (
            <>
              <path
                d={`M 0 ${startY} L 26 ${startY} Q 38 ${startY} 38 ${
                  startY < 115 ? startY + 12 : startY - 12
                } L 38 ${startY < 115 ? 108 : 132} Q 38 120 50 120 L 92 120`}
                fill="none"
                stroke="#4FD1FF"
                strokeWidth={isPrimaryCloud ? 2 : 3.2}
                strokeDasharray={isPrimaryCloud ? "6 5" : undefined}
                opacity={isPrimaryCloud ? 0.65 : 1}
                filter="url(#cyanGlow)"
              />
              <circle cx="92" cy="120" r="4.5" fill="#9BF0FF" filter="url(#cyanGlow)" />
            </>
          )}

          {/* Active Route Trace -> Cloud AI Satellite Dish */}
          {isCloudActive && (
            <>
              <path
                d={`M 0 ${startY} L 22 ${startY} Q 32 ${startY} 32 18 Q 32 10 42 10 L 296 10 Q 308 10 308 22 L 308 98 Q 308 108 320 108 L 336 108`}
                fill="none"
                stroke={effectiveRoute === "cloud_only" ? "#F3D37E" : "#59D5FF"}
                strokeWidth={effectiveRoute === "cloud_only" || isPrimaryCloud ? 3.2 : 2.1}
                strokeDasharray={
                  effectiveRoute === "either" && !isPrimaryCloud
                    ? isEitherFallbackAllowed
                      ? "7 4"
                      : "3 7"
                    : undefined
                }
                opacity={
                  effectiveRoute === "either" && !isPrimaryCloud
                    ? isEitherFallbackAllowed
                      ? 0.85
                      : 0.42
                    : 1
                }
                filter="url(#cyanGlow)"
              />
              <circle
                cx="336"
                cy="108"
                r="4.5"
                fill={effectiveRoute === "cloud_only" ? "#FFE8A8" : "#9BF0FF"}
                filter="url(#cyanGlow)"
              />
            </>
          )}
        </svg>

        {/* Left Equipment Unit: Local Processor Glass Rack */}
        <div className="relative z-20 flex flex-col items-center justify-end">
          <div className="relative flex items-end justify-center h-[214px]">
            <img
              src="/images/ai-privacy/local-processor-rack-4k.png"
              alt="Local processor server vitrine"
              data-active={isLocalActive && localWorkerOnline ? "true" : "false"}
              className="ai-rack-img max-h-[214px] w-auto object-contain select-none"
            />
          </div>
          <div className="ai-brass-plaque -mt-6 mb-1 relative z-30">Local processor</div>
        </div>

        {/* Right Equipment Unit: Cloud AI Satellite Dish */}
        <div className="relative z-20 flex flex-col items-center justify-end">
          <div className="relative flex items-end justify-center h-[214px]">
            <img
              src="/images/ai-privacy/cloud-satellite-dish-4k.png"
              alt="Cloud AI satellite dish"
              data-active={isCloudActive ? "true" : "false"}
              className="ai-satellite-img max-h-[208px] w-auto object-contain select-none"
            />
          </div>
          <div className="ai-brass-plaque -mt-6 mb-1 relative z-30">Cloud AI</div>
        </div>
      </div>

      {/* Horizontal Brass Cabinet Shelf Divider */}
      <div className="ai-shelf-divider" />

      {/* Lower Mechanical Isolation Lever Bay */}
      <div className="grid grid-cols-1 sm:grid-cols-2 items-center gap-4 px-5 py-5 flex-1">
        {/* Interactive Brass Isolation Lever */}
        <div className="flex flex-col gap-3">
          <div
            ref={trackRef}
            role="slider"
            tabIndex={disabled ? -1 : 0}
            aria-label={`Routing isolation lever for ${feature.displayName}`}
            aria-valuemin={1}
            aria-valuemax={4}
            aria-valuenow={
              LEVER_POSITIONS.findIndex((p) => p.mode === effectiveRoute) + 1
            }
            aria-valuetext={`${feature.displayName}: ${modeHeadingSuffix}`}
            data-testid="brass-isolation-lever"
            onKeyDown={handleKeyDown}
            onPointerDown={(e) => {
              if (disabled) return;
              setIsDragging(true);
              (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
              applyNearestDetent(e.clientX);
            }}
            onPointerMove={(e) => {
              if (isDragging) applyNearestDetent(e.clientX);
            }}
            onPointerUp={() => setIsDragging(false)}
            onPointerCancel={() => setIsDragging(false)}
            className="ai-lever-track cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#DFBE77]/70 mt-4"
          >
            {/* Detent notch dots */}
            {LEVER_POSITIONS.map((pos) => {
              const supported = feature.supportedModes.includes(pos.mode);
              return (
                <button
                  key={pos.mode}
                  type="button"
                  tabIndex={-1}
                  disabled={disabled || !supported}
                  title={
                    supported
                      ? `Switch ${feature.shortLabel} to ${pos.label}`
                      : `${pos.label} is not supported for ${feature.shortLabel}`
                  }
                  onClick={(e) => {
                    e.stopPropagation();
                    if (supported && !disabled) {
                      onChangeFeatureRoute(feature.featureId, pos.mode);
                    }
                  }}
                  style={{ left: `${pos.pct}%` }}
                  className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full transition-colors ${
                    pos.mode === effectiveRoute
                      ? "bg-[#FFE29C] shadow-[0_0_6px_#FFE29C]"
                      : supported
                      ? "bg-[#8C6D32]/75 hover:bg-[#DFBE77]"
                      : "bg-[#2C3748]/40 cursor-not-allowed"
                  }`}
                />
              );
            })}

            {/* Machined 4K Brass Lever Knob Handle */}
            <img
              src="/images/ai-privacy/brass-lever-knob-4k.png"
              alt=""
              aria-hidden="true"
              style={{ left: `${leverPos.pct}%` }}
              className="ai-lever-handle select-none"
            />
          </div>

          {/* Crisp Detent Labels under track */}
          <div className="grid grid-cols-4 text-[10px] text-center tracking-wide">
            {LEVER_POSITIONS.map((pos) => {
              const supported = feature.supportedModes.includes(pos.mode);
              const active = pos.mode === effectiveRoute;
              return (
                <button
                  key={pos.mode}
                  type="button"
                  disabled={disabled || !supported}
                  data-testid={`lever-detent-${pos.mode}`}
                  onClick={() => {
                    if (supported && !disabled) {
                      onChangeFeatureRoute(feature.featureId, pos.mode);
                    }
                  }}
                  className={`py-0.5 rounded transition-colors ${
                    active
                      ? "text-[#F7E0A3] font-bold"
                      : supported
                      ? "text-[#A7B4C4] hover:text-[#F3E6C4]"
                      : "text-[#516075] line-through cursor-not-allowed"
                  }`}
                >
                  {pos.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Live Right-Side Status Readout (matches reference serif styling) */}
        <div className="flex flex-col justify-center sm:pl-2" data-testid="lever-status-readout">
          <div
            className="text-[1.08rem] leading-snug text-[#F6EBCE] font-semibold"
            style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
          >
            {feature.shortLabel} · {modeHeadingSuffix}
          </div>
          <div
            className="text-[0.84rem] italic text-[#C5B99D] mt-0.5 leading-snug"
            style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
          >
            {statusExplanation}
          </div>
        </div>
      </div>
    </div>
  );
}
