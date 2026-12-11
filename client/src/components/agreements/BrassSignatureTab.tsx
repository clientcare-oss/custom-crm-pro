import React from "react";
import { cn } from "@/lib/utils";
import { ChevronDown } from "lucide-react";

/**
 * 4K antique brushed-brass L-shaped desk corner mount with miniature rivets,
 * matching the Waypoint Signing Desk reference aesthetic.
 */
export function BrassPaperCorner({
  position,
}: {
  position: "top-left" | "top-right" | "bottom-left" | "bottom-right";
}) {
  const posClasses: Record<typeof position, string> = {
    "top-left": "-top-[3px] -left-[3px] rotate-0",
    "top-right": "-top-[3px] -right-[3px] rotate-90",
    "bottom-right": "-bottom-[3px] -right-[3px] rotate-180",
    "bottom-left": "-bottom-[3px] -left-[3px] -rotate-90",
  };

  return (
    <svg
      width="34"
      height="34"
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute z-20 drop-shadow-[0_3px_5px_rgba(0,0,0,0.65)]",
        posClasses[position]
      )}
    >
      <defs>
        <linearGradient id={`bgCorner-${position}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#F5DC93" />
          <stop offset="38%" stopColor="#C89E4A" />
          <stop offset="72%" stopColor="#8E6826" />
          <stop offset="100%" stopColor="#D7B25E" />
        </linearGradient>
        <radialGradient id={`bgRivet-${position}`} cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#FFF4C8" />
          <stop offset="60%" stopColor="#B88B38" />
          <stop offset="100%" stopColor="#4A320D" />
        </radialGradient>
      </defs>
      {/* Stepped antique brass L-bracket */}
      <path
        d="M2 5 C2 3.34 3.34 2 5 2 L32 2 C33.1 2 34 2.9 34 4 L34 8.5 C34 9.6 33.1 10.5 32 10.5 L14.5 10.5 C12.3 10.5 10.5 12.3 10.5 14.5 L10.5 32 C10.5 33.1 9.6 34 8.5 34 L4 34 C2.9 34 2 33.1 2 32 Z"
        fill={`url(#bgCorner-${position})`}
        stroke="#4B3411"
        strokeWidth="1.15"
      />
      {/* Top chamfer highlight */}
      <path
        d="M4.2 4.2 L31.5 4.2 M4.2 4.2 L4.2 31.5"
        stroke="rgba(255,248,220,0.58)"
        strokeWidth="0.9"
        strokeLinecap="round"
      />
      {/* Two miniature brass dome rivets */}
      <circle cx="26.5" cy="6.2" r="2.2" fill={`url(#bgRivet-${position})`} stroke="#3B2608" strokeWidth="0.7" />
      <circle cx="6.2" cy="26.5" r="2.2" fill={`url(#bgRivet-${position})`} stroke="#3B2608" strokeWidth="0.7" />
    </svg>
  );
}

interface BrassSignatureTabProps {
  label?: string;
  onActivate: () => void;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
}

/**
 * Tactile brushed-brass pointed "SIGN HERE" ribbon tab aligned cleanly with the
 * signature field. Keyboard focusable and never obscures text or signature strokes.
 */
export function BrassSignatureTab({
  label = "SIGN HERE",
  onActivate,
  disabled = false,
  ariaLabel = "Sign here — focus signature field",
  className,
}: BrassSignatureTabProps) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onActivate}
      aria-label={ariaLabel}
      data-testid="agreements-brass-sign-tab"
      className={cn(
        "group relative inline-flex items-center shrink-0 select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B1E38] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F5EFE2] transition-transform",
        disabled ? "opacity-65 cursor-default" : "cursor-pointer hover:translate-x-[2px] active:translate-x-[3px]",
        className
      )}
    >
      <span
        className="relative inline-flex items-center gap-2 pl-2.5 pr-4 py-1.5 text-[11px] font-extrabold tracking-[0.14em] uppercase text-[#1A1308]"
        style={{
          clipPath: "polygon(0 0, calc(100% - 10px) 0, 100% 50%, calc(100% - 10px) 100%, 0 100%)",
          background:
            "linear-gradient(180deg, #F4DC96 0%, #D4AC57 46%, #B48A37 82%, #D1AA58 100%)",
          boxShadow:
            "inset 0 1px 0 rgba(255,250,228,0.85), inset 0 -1px 0 rgba(70,46,12,0.55)",
          fontFamily: "'Playfair Display', Georgia, serif",
        }}
      >
        {/* Subtle brushed brass grain */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-20 mix-blend-multiply"
          style={{
            backgroundImage: "url('/assets/pos/brushed-brass-grain.png')",
            backgroundSize: "cover",
          }}
        />
        {/* Left antique rivet dot */}
        <span
          aria-hidden="true"
          className="relative z-10 w-[5px] h-[5px] rounded-full shrink-0"
          style={{
            background: "radial-gradient(circle at 35% 35%, #5D4115 0%, #241604 100%)",
            boxShadow: "0 0.5px 0 rgba(255,244,205,0.65)",
          }}
        />
        <span className="relative z-10 whitespace-nowrap">{label}</span>
        {/* Right pointer-side antique rivet dot */}
        <span
          aria-hidden="true"
          className="relative z-10 w-[4.5px] h-[4.5px] rounded-full shrink-0 -mr-0.5"
          style={{
            background: "radial-gradient(circle at 35% 35%, #5D4115 0%, #241604 100%)",
            boxShadow: "0 0.5px 0 rgba(255,244,205,0.65)",
          }}
        />
      </span>
      {/* Soft cast shadow under pointed brass tab */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 translate-y-[2px] blur-[2px] opacity-40"
        style={{
          clipPath: "polygon(0 0, calc(100% - 10px) 0, 100% 50%, calc(100% - 10px) 100%, 0 100%)",
          background: "#1B1206",
        }}
      />
    </button>
  );
}

interface JumpToSignatureButtonProps {
  onClick: () => void;
  label?: string;
  className?: string;
}

export function JumpToSignatureButton({
  onClick,
  label = "Jump to signature",
  className,
}: JumpToSignatureButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-testid="agreements-jump-to-signature"
      className={cn(
        "inline-flex items-center gap-2 px-4 py-1.5 rounded-[8px] text-[13px] font-medium text-[#FAF2DE] border border-[#D4B062]/85 hover:border-[#FFE4A0] hover:text-[#FFE4A0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFE394] cursor-pointer transition-all shadow-[0_6px_16px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,244,212,0.18)]",
        className
      )}
      style={{
        background: "linear-gradient(180deg, #132C4B 0%, #091B32 58%, #040E1F 100%)",
        fontFamily: "'Playfair Display', Georgia, serif",
      }}
    >
      <span>{label}</span>
      <ChevronDown className="w-3.5 h-3.5 text-[#E5C16C]" />
    </button>
  );
}
