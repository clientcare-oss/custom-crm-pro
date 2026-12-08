import React from "react";
import { Briefcase, ClipboardCheck, Compass, FileText, Users } from "lucide-react";
import { DISPATCH_ROUTES, type DispatchRouteId } from "./findingsData";

export interface FindingsDispatchCoords {
  headerTab: React.CSSProperties;
  trolleyPlate: React.CSSProperties;
  chutesRow: React.CSSProperties;
}

interface FindingsDispatchConsoleProps {
  coords: FindingsDispatchCoords;
  activeFindingCode: string;
  dispatchedTo: DispatchRouteId[];
  isCarriagePulsing: boolean;
  onToggleRoute: (route: DispatchRouteId) => void;
}

function renderRouteIcon(route: DispatchRouteId) {
  const cls = "w-[1.25cqw] h-[1.25cqw] text-[#1A1004] stroke-[2.0] shrink-0";
  switch (route) {
    case "blueprint_call":
      return <Compass className={cls} />;
    case "parent_concerns_statement":
      return <FileText className={cls} />;
    case "meeting_runner":
      return <Users className={cls} />;
    case "follow_up_tasks":
      return <ClipboardCheck className={cls} />;
    default:
      return <Briefcase className={cls} />;
  }
}

/**
 * Lower mechanical DISPATCH & ACTION ROUTING rail console for PG-056-S07:
 * - Animated brass trolley plate stamped with active Finding ID (e.g. F-037)
 * - 5 glowing sapphire-cyan backlit brass routing chutes
 */
export function FindingsDispatchConsole({
  coords,
  activeFindingCode,
  dispatchedTo,
  isCarriagePulsing,
  onToggleRoute,
}: FindingsDispatchConsoleProps) {
  return (
    <>
      <div
        style={coords.headerTab}
        className="pointer-events-none absolute z-20 flex items-center justify-center text-center"
      >
        <span className="wp-rre-serif font-extrabold text-[clamp(10.5px,0.9cqw,17px)] tracking-[0.05em] text-[#1A1004] drop-shadow-[0_1px_0_rgba(255,246,216,0.6)]">
          DISPATCH &amp; ACTION ROUTING
        </span>
      </div>

      {/* Active Finding Code Engraved on the Miniature Brass Rail Carriage */}
      <div
        style={coords.trolleyPlate}
        className={`pointer-events-none absolute z-20 flex items-center justify-center transition-transform duration-300 ${
          isCarriagePulsing ? "translate-x-[1.2cqw] scale-105" : ""
        }`}
      >
        <span className="font-mono font-black text-[clamp(11px,0.98cqw,18px)] tracking-[0.06em] text-[#1A1004] drop-shadow-[0_1px_0_rgba(255,244,205,0.7)]">
          {activeFindingCode}
        </span>
      </div>

      {/* 5 Interactive Glowing Brass Routing Chutes */}
      <div
        style={coords.chutesRow}
        className="absolute z-20 grid grid-cols-5 gap-[0.65cqw] items-stretch"
      >
        {DISPATCH_ROUTES.map((route) => {
          const isRouted = dispatchedTo.includes(route.id);
          return (
            <button
              key={route.id}
              type="button"
              onClick={() => onToggleRoute(route.id)}
              title={`${isRouted ? "Remove" : "Route"} ${activeFindingCode} → ${route.fullLabel}`}
              className={`group relative rounded-[6px] flex flex-col items-center justify-between py-[0.35cqw] px-[0.22cqw] text-center cursor-pointer transition-all active:scale-[0.97] ${
                isRouted
                  ? "ring-2 ring-[#7DD3FC] bg-[#FFE8A3]/18 shadow-[0_0_16px_rgba(56,189,248,0.65)]"
                  : "hover:bg-white/[0.06]"
              }`}
            >
              <div className="flex flex-col items-center justify-center gap-[0.14cqw] flex-1">
                {renderRouteIcon(route.id)}
                <span className="wp-rre-serif font-extrabold text-[clamp(9.5px,0.78cqw,14.5px)] leading-[1.06] text-[#1A1004] drop-shadow-[0_1px_0_rgba(255,248,220,0.65)]">
                  {route.line1}
                  <br />
                  {route.line2}
                </span>
              </div>

              {/* Luminous Blue Pneumatic Chute Slot Indicator */}
              <span
                className={`w-[72%] h-[0.42cqw] rounded-full transition-all ${
                  isRouted
                    ? "bg-[#7DD3FC] shadow-[0_0_12px_rgba(56,189,248,1),0_0_4px_#FFFFFF]"
                    : "bg-[#38BDF8]/35 group-hover:bg-[#38BDF8]/70"
                }`}
              />
            </button>
          );
        })}
      </div>
    </>
  );
}
