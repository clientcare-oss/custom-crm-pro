import React from "react";
import { cn } from "@/lib/utils";

/**
 * 4K Waypoint Forms Press Hardware Components
 * - BrassFolderTab: Beveled antique-brass top-shelf collection tab with recessed count pill
 * - BrassPressRoller: Turned cylindrical brushed-brass upper roller with cast side brackets
 *   and tactile rotation animation when advancing a working copy
 * - BrassPaperOutletPull: Machined brass outlet slot bezel, advancing ivory paper tongue,
 *   and centered riveted brushed-brass handle button ("Start email draft" / "Start worksheet")
 */

export interface BrassFolderTabProps {
  active: boolean;
  icon: React.ReactNode;
  label: string;
  count: number;
  onClick: () => void;
  testId?: string;
}

export function BrassFolderTab({
  active,
  icon,
  label,
  count,
  onClick,
  testId,
}: BrassFolderTabProps) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      data-testid={testId}
      onClick={onClick}
      className={cn(
        "relative inline-flex items-center gap-1.5 px-3 sm:px-3.5 xl:px-4 pt-1.5 pb-1.5 text-[12.5px] sm:text-[13px] font-semibold tracking-tight transition-all cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFE394] focus-visible:z-30",
        "rounded-t-[9px] border-t border-x",
        active
          ? "z-20 -mb-[1px] text-[#111926] border-[#F6DF9C] shadow-[0_-4px_14px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,252,235,0.85)]"
          : "z-10 text-[#1D160B] border-[#967536]/80 opacity-85 hover:opacity-100 hover:brightness-105 shadow-[inset_0_1px_0_rgba(255,244,208,0.45),0_-2px_6px_rgba(0,0,0,0.45)]"
      )}
      style={{
        fontFamily: "'Playfair Display', Georgia, serif",
        background: active
          ? "linear-gradient(180deg, #F6E09E 0%, #DFBA66 48%, #C49840 100%)"
          : "linear-gradient(180deg, #C7A866 0%, #9E7F43 55%, #7B602D 100%)",
      }}
    >
      <span className="shrink-0 opacity-90">{icon}</span>
      <span className="whitespace-nowrap">{label}</span>
      <span
        data-testid={testId ? `${testId}-count` : undefined}
        className={cn(
          "inline-flex items-center justify-center min-w-[24px] h-[20px] px-1.5 rounded-full text-[11px] font-sans font-bold tabular-nums",
          active
            ? "bg-[#0D1F38] text-[#FAF2DE] border border-[#3B557A] shadow-[inset_0_1px_2px_rgba(0,0,0,0.8)]"
            : "bg-[#11223A]/90 text-[#E8DEC5] border border-[#2C4261]"
        )}
      >
        {count}
      </span>
    </button>
  );
}

/**
 * Heavy turned brushed-brass upper paper roller mounted inside cast-brass side brackets.
 * Smoothly rotates with a metallic specular sweep when `isTurning` is true.
 */
export function BrassPressRoller({
  isTurning = false,
  className,
}: {
  isTurning?: boolean;
  className?: string;
}) {
  return (
    <div
      data-testid="forms-press-roller"
      data-turning={isTurning ? "true" : "false"}
      className={cn("relative w-full select-none", className)}
      aria-hidden="true"
    >
      {/* Inline scoped keyframes for tactile roller spin & paper feed */}
      <style>{`
        @keyframes waypointRollerSpin {
          0%   { background-position: 0% 0%; transform: scaleY(1); }
          45%  { background-position: 0% 100%; transform: scaleY(0.985); }
          100% { background-position: 0% 200%; transform: scaleY(1); }
        }
        @keyframes waypointSheetAdvance {
          0%   { transform: translateY(0px); }
          55%  { transform: translateY(10px); }
          100% { transform: translateY(0px); }
        }
        @media (prefers-reduced-motion: reduce) {
          .waypoint-roller-turning,
          .waypoint-sheet-advancing {
            animation: none !important;
            transition: none !important;
          }
        }
      `}</style>

      <div className="relative flex items-center w-full px-1 sm:px-2">
        {/* Left Cast-Brass Roller Mount Bracket */}
        <div
          className="relative z-20 w-[22px] sm:w-[26px] h-[44px] rounded-[5px] border border-[#4E3712] shrink-0 flex flex-col items-center justify-between py-1.5 shadow-[0_6px_14px_rgba(0,0,0,0.82),inset_0_1px_0_rgba(255,244,205,0.65)]"
          style={{
            background:
              "linear-gradient(90deg, #74551E 0%, #D9B35F 38%, #F4DC94 55%, #8B6524 100%)",
          }}
        >
          <span
            className="w-[6px] h-[6px] rounded-full border border-[#3B2608]"
            style={{
              background: "radial-gradient(circle at 35% 30%, #FFF2C2 0%, #8A6522 70%, #3E290A 100%)",
            }}
          />
          <span className="w-[10px] h-[2px] rounded-full bg-[#3D290A]/70" />
          <span
            className="w-[6px] h-[6px] rounded-full border border-[#3B2608]"
            style={{
              background: "radial-gradient(circle at 35% 30%, #FFF2C2 0%, #8A6522 70%, #3E290A 100%)",
            }}
          />
        </div>

        {/* Turned Cylindrical Brushed-Brass Roller Shaft */}
        <div className="relative flex-1 -mx-1 z-10">
          {/* Dark recessed roller housing trough behind bar */}
          <div className="absolute -inset-x-1 -top-1.5 -bottom-1 rounded-[4px] bg-[#040D1B] border-y border-[#1A3558] shadow-[inset_0_4px_10px_rgba(0,0,0,0.95)]" />

          {/* Main metallic cylinder */}
          <div
            className={cn(
              "relative h-[22px] sm:h-[25px] w-full rounded-[3px] border-y border-[#583E14] shadow-[0_8px_18px_rgba(0,0,0,0.72),0_2px_4px_rgba(0,0,0,0.55)] overflow-hidden",
              isTurning && "waypoint-roller-turning"
            )}
            style={{
              backgroundImage:
                "linear-gradient(180deg, #6E511E 0%, #C8A14D 16%, #FFF1BE 30%, #E7C36E 46%, #8F6A26 70%, #48320D 88%, #8A6728 100%)",
              backgroundSize: "100% 200%",
              animation: isTurning ? "waypointRollerSpin 340ms cubic-bezier(0.22, 1, 0.36, 1)" : undefined,
            }}
          >
            {/* Subtle brushed metal grain overlay */}
            <div
              className="absolute inset-0 opacity-20 mix-blend-multiply"
              style={{
                backgroundImage: "url('/assets/pos/brushed-brass-grain.png')",
                backgroundSize: "240px 60px",
              }}
            />
            {/* Lathe specular groove lines */}
            <div className="absolute inset-x-0 top-[28%] h-[2px] bg-[#FFF8DC]/55 blur-[0.5px]" />
            <div className="absolute inset-x-0 bottom-[18%] h-[1px] bg-[#2D1D06]/60" />
          </div>
        </div>

        {/* Right Cast-Brass Roller Mount Bracket */}
        <div
          className="relative z-20 w-[22px] sm:w-[26px] h-[44px] rounded-[5px] border border-[#4E3712] shrink-0 flex flex-col items-center justify-between py-1.5 shadow-[0_6px_14px_rgba(0,0,0,0.82),inset_0_1px_0_rgba(255,244,205,0.65)]"
          style={{
            background:
              "linear-gradient(90deg, #8B6524 0%, #F4DC94 45%, #D9B35F 62%, #74551E 100%)",
          }}
        >
          <span
            className="w-[6px] h-[6px] rounded-full border border-[#3B2608]"
            style={{
              background: "radial-gradient(circle at 35% 30%, #FFF2C2 0%, #8A6522 70%, #3E290A 100%)",
            }}
          />
          <span className="w-[10px] h-[2px] rounded-full bg-[#3D290A]/70" />
          <span
            className="w-[6px] h-[6px] rounded-full border border-[#3B2608]"
            style={{
              background: "radial-gradient(circle at 35% 30%, #FFF2C2 0%, #8A6522 70%, #3E290A 100%)",
            }}
          />
        </div>
      </div>
    </div>
  );
}

/**
 * Centered riveted brushed-brass handle button ("Start email draft" / "Start worksheet")
 * Reusable in both the standard press paper outlet and the expanded worksheet bottom rail.
 */
export interface BrassPullButtonProps {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  isPulling?: boolean;
  testId?: string;
  className?: string;
}

export function BrassPullButton({
  label,
  onClick,
  disabled = false,
  isPulling = false,
  testId = "forms-press-brass-pull",
  className,
}: BrassPullButtonProps) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      data-testid={testId}
      data-pulling={isPulling ? "true" : "false"}
      className={cn(
        "group relative inline-flex items-center justify-center gap-3 px-6 sm:px-8 py-2 rounded-full border border-[#543A11]",
        "text-[14px] sm:text-[15px] font-bold tracking-wide text-[#171208] select-none",
        "shadow-[0_8px_20px_rgba(0,0,0,0.75),0_2px_4px_rgba(0,0,0,0.6),inset_0_1.5px_0_rgba(255,250,226,0.9),inset_0_-2px_0_rgba(92,63,16,0.65)]",
        "transition-transform duration-150 motion-reduce:transition-none",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFE394] focus-visible:ring-offset-2 focus-visible:ring-offset-[#091A30]",
        disabled
          ? "opacity-45 cursor-not-allowed"
          : "cursor-pointer hover:brightness-105 hover:-translate-y-[0.5px] active:translate-y-[1.5px]",
        isPulling && "translate-y-[2px] motion-reduce:translate-y-0",
        className
      )}
      style={{
        fontFamily: "'Playfair Display', Georgia, serif",
        background:
          "linear-gradient(180deg, #FAF0C8 0%, #E7C677 26%, #C89B45 64%, #9A7228 86%, #CCA24E 100%)",
      }}
    >
      {/* Subtle brushed grain */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-full opacity-20 mix-blend-multiply"
        style={{
          backgroundImage: "url('/assets/pos/brushed-brass-grain.png')",
          backgroundSize: "cover",
        }}
      />
      {/* Left brass rivet */}
      <span
        aria-hidden="true"
        className="relative z-10 w-[8px] h-[8px] rounded-full border border-[#47300B] shrink-0"
        style={{
          background:
            "radial-gradient(circle at 35% 30%, #FFF7D6 0%, #B88B36 55%, #4A320C 100%)",
          boxShadow: "0 1px 1px rgba(255,248,215,0.65)",
        }}
      />
      <span className="relative z-10 whitespace-nowrap">{label}</span>
      {/* Right brass rivet */}
      <span
        aria-hidden="true"
        className="relative z-10 w-[8px] h-[8px] rounded-full border border-[#47300B] shrink-0"
        style={{
          background:
            "radial-gradient(circle at 35% 30%, #FFF7D6 0%, #B88B36 55%, #4A320C 100%)",
          boxShadow: "0 1px 1px rgba(255,248,215,0.65)",
        }}
      />
    </button>
  );
}

/**
 * Full paper-outlet slot assembly with machined brass bezel, advancing warm-ivory sheet tongue,
 * and centered clickable BrassPullButton.
 */
export function BrassPaperOutletPull({
  label,
  onClick,
  disabled = false,
  isAdvancing = false,
  testId = "forms-press-brass-pull",
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  isAdvancing?: boolean;
  testId?: string;
}) {
  return (
    <div className="relative w-full flex flex-col items-center pt-1 pb-2 select-none">
      {/* Machined Brushed-Brass Paper Outlet Slot Frame */}
      <div
        className="relative z-20 w-full rounded-[6px] p-[5px] border border-[#4E3611] shadow-[0_10px_22px_rgba(0,0,0,0.82),inset_0_1px_0_rgba(255,245,205,0.65)]"
        style={{
          background:
            "linear-gradient(180deg, #E7C678 0%, #BA8F3E 48%, #7F5C1E 100%)",
        }}
      >
        {/* Corner pins */}
        <span
          aria-hidden="true"
          className="absolute left-2 top-1/2 -translate-y-1/2 w-[5px] h-[5px] rounded-full bg-[#4A320C] shadow-[0_0.5px_0_rgba(255,245,205,0.5)]"
        />
        <span
          aria-hidden="true"
          className="absolute right-2 top-1/2 -translate-y-1/2 w-[5px] h-[5px] rounded-full bg-[#4A320C] shadow-[0_0.5px_0_rgba(255,245,205,0.5)]"
        />
        {/* Recessed dark paper outlet slit */}
        <div className="h-[10px] mx-4 rounded-[3px] bg-[#040B16] shadow-[inset_0_3px_6px_rgba(0,0,0,0.98)] border border-[#2C1E08]/75" />
      </div>

      {/* Fresh Ivory Paper Tongue Emerging From Outlet Slot + Centered Brass Pull */}
      <div
        className={cn(
          "relative z-10 w-[94%] -mt-[8px] pt-4 pb-3.5 px-4 flex items-center justify-center shadow-[0_14px_26px_rgba(0,0,0,0.72)]",
          isAdvancing && "waypoint-sheet-advancing"
        )}
        style={{
          clipPath: "polygon(1.5% 0%, 98.5% 0%, 100% 100%, 0% 100%)",
          background:
            "linear-gradient(180deg, #DFD2B8 0%, #F5EEE0 26%, #EFE6D2 88%, #E1D5BC 100%)",
          animation: isAdvancing
            ? "waypointSheetAdvance 340ms cubic-bezier(0.22, 1, 0.36, 1)"
            : undefined,
        }}
      >
        {/* Top cast shadow where sheet exits the brass slit */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-3 bg-gradient-to-b from-black/30 to-transparent"
        />
        <BrassPullButton
          label={label}
          onClick={onClick}
          disabled={disabled}
          isPulling={isAdvancing}
          testId={testId}
        />
      </div>
    </div>
  );
}
