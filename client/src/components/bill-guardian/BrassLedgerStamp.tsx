import React, { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { Check } from "lucide-react";

/**
 * Crisp parchment-and-hunter-green "✓ REVIEWED" ledger ink impression
 * matching the approved Waypoint Realism stamp mockup.
 */
export function ReviewedInkImpression({
  compact = false,
  justStamped = false,
  className,
}: {
  compact?: boolean;
  justStamped?: boolean;
  className?: string;
}) {
  return (
    <div
      data-testid="bg-reviewed-impression"
      className={cn(
        "relative inline-flex items-center justify-center rounded-[5px] select-none motion-safe:transition-transform motion-safe:duration-200",
        compact ? "px-2.5 py-1" : "px-3.5 py-1.5",
        justStamped ? "scale-100" : "scale-100",
        className
      )}
      style={{
        background: "linear-gradient(180deg, #F4E7C5 0%, #E7D4A4 100%)",
        boxShadow:
          "0 4px 12px rgba(0,0,0,0.65), inset 0 1px 0 rgba(255,252,240,0.85), inset 0 -1px 2px rgba(118,91,42,0.35)",
      }}
    >
      <div
        className={cn(
          "inline-flex items-center gap-1.5 rounded-[3px] border-[1.8px] border-[#266B43]",
          compact ? "px-2 py-0.5" : "px-3 py-0.5"
        )}
        style={{
          boxShadow: "inset 0 0 0 0.5px rgba(38,107,67,0.35)",
        }}
      >
        <Check
          className={cn(
            "text-[#1E6A3E] stroke-[3.2]",
            compact ? "w-3.5 h-3.5" : "w-4 h-4"
          )}
        />
        <span
          className={cn(
            "font-extrabold tracking-[0.14em] text-[#1D5E38] uppercase leading-none",
            compact ? "text-[12px]" : "text-[15px]"
          )}
          style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
        >
          REVIEWED
        </span>
      </div>
    </div>
  );
}

interface BrassStampArtworkProps {
  pressed?: boolean;
  size?: "sm" | "md";
}

/**
 * 4K studio-photographed brushed-brass & turned-navy-enamel ledger stamp hardware.
 * When `pressed` is true, the stamp strikes cleanly downward once onto the ledger.
 */
function BrassStampArtwork({ pressed = false, size = "md" }: BrassStampArtworkProps) {
  const dims = size === "sm" ? "w-[52px] h-[64px]" : "w-[92px] h-[112px]";

  return (
    <div
      className={cn(
        dims,
        "relative shrink-0 flex items-end justify-center select-none pointer-events-none"
      )}
      aria-hidden="true"
    >
      {/* Realistic contact desk shadow */}
      <div
        className={cn(
          "absolute bottom-[2px] left-1/2 -translate-x-1/2 rounded-full motion-safe:transition-all motion-safe:duration-200",
          pressed ? "w-[86%] h-[8px] opacity-90" : "w-[78%] h-[10px] opacity-75"
        )}
        style={{
          background:
            "radial-gradient(ellipse at center, rgba(0,0,0,0.92) 0%, rgba(0,0,0,0.45) 58%, transparent 100%)",
          filter: "blur(2px)",
        }}
      />
      <img
        src="/images/bill-guardian/brass-ledger-stamp-4k.png"
        alt=""
        draggable={false}
        className="relative z-10 w-full h-full object-contain drop-shadow-[0_10px_16px_rgba(0,0,0,0.85)] motion-safe:transition-transform motion-safe:duration-200 motion-safe:ease-out"
        style={{
          transform: pressed ? "translateY(8px) scaleY(0.96)" : "translateY(0px) scaleY(1)",
        }}
      />
    </div>
  );
}

interface BrassLedgerStampProps {
  mode: "interactive" | "display";
  label?: string;
  disabled?: boolean;
  isPending?: boolean;
  stamped?: boolean;
  animateStrike?: boolean;
  onStamp?: () => void;
}

export function BrassLedgerStamp({
  mode,
  label = "Stamp reviewed",
  disabled = false,
  isPending = false,
  stamped = false,
  animateStrike = false,
  onStamp,
}: BrassLedgerStampProps) {
  const [striking, setStriking] = useState(false);

  // Trigger a single crisp press-down motion when `animateStrike` fires after save succeeds
  useEffect(() => {
    if (!animateStrike) return;
    setStriking(true);
    const t = window.setTimeout(() => setStriking(false), 260);
    return () => window.clearTimeout(t);
  }, [animateStrike]);

  if (mode === "display") {
    return (
      <div className="flex flex-col items-center justify-center shrink-0">
        <BrassStampArtwork pressed={striking} size="md" />
      </div>
    );
  }

  const isDisabled = disabled || isPending || stamped;

  return (
    <button
      type="button"
      disabled={isDisabled}
      onClick={() => {
        if (!isDisabled && onStamp) onStamp();
      }}
      data-testid="bg-stamp-reviewed-btn"
      aria-busy={isPending}
      className={cn(
        "group relative inline-flex items-center gap-3 rounded-xl px-4 py-2 border transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFE394] focus-visible:ring-offset-2 focus-visible:ring-offset-[#07162B]",
        isDisabled
          ? "opacity-55 cursor-not-allowed border-[#4D3B1D] bg-[#09182E]"
          : "cursor-pointer border-[#E5C16C] hover:border-[#FFF0BA] active:translate-y-[1px]"
      )}
      style={
        isDisabled
          ? undefined
          : {
              background:
                "linear-gradient(180deg, #173255 0%, #0D203A 55%, #071326 100%)",
              boxShadow:
                "0 8px 22px rgba(0,0,0,0.85), inset 0 1px 0 rgba(255,240,190,0.32)",
            }
      }
    >
      <div className="py-0.5">
        <BrassStampArtwork pressed={striking || stamped} size="sm" />
      </div>
      <div className="text-left pr-1">
        <div
          className="text-[15px] font-bold tracking-wide text-[#FFE7A3] group-hover:text-[#FFF4D4]"
          style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
        >
          {isPending ? "Stamping…" : stamped ? "Stamped" : label}
        </div>
        <div className="text-[11px] text-[#B8C7DC] leading-tight mt-0.5">
          {disabled
            ? "Select a resolution first"
            : isPending
              ? "Saving review decision"
              : stamped
                ? "Decision recorded"
                : "Press to stamp ✓ REVIEWED"}
        </div>
      </div>
    </button>
  );
}
