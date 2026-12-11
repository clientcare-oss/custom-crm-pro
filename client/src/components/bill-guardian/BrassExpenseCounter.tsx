import React, { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import type { MonthlyTotals } from "@shared/billGuardianMath";

interface BrassExpenseCounterProps {
  monthKey: string;
  monthLabel: string;
  totals: MonthlyTotals;
  onStepMonth: (delta: number) => void;
  onJumpToday: () => void;
  isLoading?: boolean;
}

const DRUM_DIGITS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener?.("change", handler);
    return () => mq.removeEventListener?.("change", handler);
  }, []);
  return reduced;
}

function GoldTriangle({ dir }: { dir: "left" | "right" | "up" | "down" }) {
  const points =
    dir === "left"
      ? "8,1.5 2,6 8,10.5"
      : dir === "right"
        ? "4,1.5 10,6 4,10.5"
        : dir === "up"
          ? "6,2 10.8,9.5 1.2,9.5"
          : "1.2,2.5 10.8,2.5 6,10";
  return (
    <svg
      width="11"
      height="11"
      viewBox="0 0 12 12"
      fill="currentColor"
      aria-hidden="true"
      className="block"
    >
      <polygon points={points} />
    </svg>
  );
}

interface NumberDrumProps {
  char: string;
  prevChar: string;
  rollTrigger: number;
  direction: 1 | -1;
  delayMs: number;
  reducedMotion: boolean;
  compact: boolean;
}

function NumberDrum({
  char,
  prevChar,
  rollTrigger,
  direction,
  delayMs,
  reducedMotion,
  compact,
}: NumberDrumProps) {
  const isDigit = /^[0-9]$/.test(char);
  const [isRolling, setIsRolling] = useState(false);

  useEffect(() => {
    if (rollTrigger === 0 || reducedMotion || !isDigit) {
      setIsRolling(false);
      return;
    }
    setIsRolling(true);
    const timer = window.setTimeout(() => setIsRolling(false), 380 + delayMs);
    return () => window.clearTimeout(timer);
  }, [rollTrigger, char, reducedMotion, isDigit, delayMs]);

  const widthClass =
    char === "." || char === ","
      ? compact
        ? "w-[11px] sm:w-[14px]"
        : "w-[12px] sm:w-[17px]"
      : char === "$"
        ? compact
          ? "w-[22px] sm:w-[28px]"
          : "w-[24px] sm:w-[34px]"
        : compact
          ? "w-[22px] sm:w-[29px]"
          : "w-[25px] sm:w-[36px]";

  const fontSizeClass =
    char === "." || char === ","
      ? compact
        ? "text-[22px] sm:text-[26px] translate-y-[4px]"
        : "text-[24px] sm:text-[32px] translate-y-[4px]"
      : compact
        ? "text-[22px] sm:text-[28px]"
        : "text-[24px] sm:text-[36px]";

  const midDigit = isDigit
    ? DRUM_DIGITS[(Number(char) + (direction > 0 ? 9 : 1)) % 10]
    : char;
  const fromDigit = /^[0-9]$/.test(prevChar) ? prevChar : midDigit;

  const numStyle: React.CSSProperties = {
    fontFamily: "'Playfair Display', Georgia, serif",
    fontVariantNumeric: "lining-nums tabular-nums",
    fontFeatureSettings: '"lnum" 1, "tnum" 1',
    textShadow: "0 2px 4px rgba(0,0,0,0.95), 0 0 8px rgba(246,216,138,0.18)",
  };

  return (
    <div
      className={cn(
        "relative h-[46px] sm:h-[56px] flex items-center justify-center overflow-hidden select-none shrink-0",
        widthClass
      )}
      style={{
        background:
          "linear-gradient(180deg, #04070E 0%, #121824 16%, #242C3B 46%, #1B2230 62%, #0C111B 86%, #03060C 100%)",
        boxShadow:
          "inset 0 7px 9px rgba(0,0,0,0.85), inset 0 -7px 9px rgba(0,0,0,0.9), inset 1px 0 0 rgba(255,232,163,0.12), inset -1px 0 0 rgba(0,0,0,0.92)",
      }}
    >
      <div
        className="pointer-events-none absolute inset-x-0 top-[48%] h-[1px] opacity-25"
        style={{ background: "linear-gradient(90deg, transparent, #FFE9B2, transparent)" }}
      />

      {isRolling && !reducedMotion ? (
        <div
          key={`${rollTrigger}-${char}`}
          className="flex flex-col items-center will-change-transform"
          style={{
            animation: `${direction > 0 ? "bgDrumRollUp" : "bgDrumRollDown"} 340ms cubic-bezier(0.2, 0.9, 0.25, 1) ${delayMs}ms both`,
          }}
        >
          <span
            className={cn(
              "h-[56px] flex items-center justify-center font-bold text-[#F5E4BC]/70 leading-none",
              fontSizeClass
            )}
            style={numStyle}
          >
            {direction > 0 ? fromDigit : char}
          </span>
          <span
            className={cn(
              "h-[56px] flex items-center justify-center font-bold text-[#F5E4BC]/85 leading-none",
              fontSizeClass
            )}
            style={numStyle}
          >
            {midDigit}
          </span>
          <span
            className={cn(
              "h-[56px] flex items-center justify-center font-bold text-[#FFF1CC] leading-none",
              fontSizeClass
            )}
            style={numStyle}
          >
            {direction > 0 ? char : fromDigit}
          </span>
        </div>
      ) : (
        <span
          className={cn(
            "font-bold leading-none tracking-tight text-[#FBF0D2]",
            fontSizeClass
          )}
          style={numStyle}
        >
          {char}
        </span>
      )}
    </div>
  );
}

function BrassRivet({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute w-[10px] h-[10px] rounded-full flex items-center justify-center",
        className
      )}
      style={{
        background: "radial-gradient(circle at 32% 30%, #FCE7A8 0%, #C69A4B 58%, #5D431A 100%)",
        boxShadow: "0 1px 3px rgba(0,0,0,0.9), inset 0 0.5px 1px rgba(255,250,230,0.65)",
      }}
    >
      <span
        className="w-[6px] h-[1.5px] rounded-full rotate-[-32deg]"
        style={{ background: "#3B280D" }}
      />
    </span>
  );
}

function SideBrassGear({ side }: { side: "left" | "right" }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "relative w-[10px] sm:w-[14px] h-[46px] sm:h-[56px] flex items-center shrink-0",
        side === "left" ? "justify-end pr-[1.5px]" : "justify-start pl-[1.5px]"
      )}
      style={{
        background: "linear-gradient(180deg, #040811 0%, #091220 50%, #03060D 100%)",
      }}
    >
      <div
        className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-[7px]"
        style={{
          background: "linear-gradient(180deg, #4B3515 0%, #D9B462 45%, #8D6829 80%, #2D1E09 100%)",
        }}
      />
      <div
        className="relative w-[6px] sm:w-[8px] h-[36px] sm:h-[42px] rounded-[2px] border border-[#6E4F1D]"
        style={{
          background:
            "repeating-linear-gradient(180deg, #EED083 0px, #EED083 3px, #5E4217 3px, #5E4217 6px)",
          boxShadow: "0 2px 6px rgba(0,0,0,0.9)",
        }}
      />
    </div>
  );
}

export function BrassExpenseCounter({
  monthKey,
  monthLabel,
  totals,
  onStepMonth,
  onJumpToday,
  isLoading,
}: BrassExpenseCounterProps) {
  const reducedMotion = usePrefersReducedMotion();
  const [rollTrigger, setRollTrigger] = useState(0);
  const [rollDirection, setRollDirection] = useState<1 | -1>(1);
  const [wheelOffsetPx, setWheelOffsetPx] = useState(0);

  const prevMonthKeyRef = useRef<string>(monthKey);
  const prevFormattedRef = useRef<string>(totals.projectedFormatted);
  const lastWheelTsRef = useRef<number>(0);
  const dragStartYRef = useRef<number | null>(null);
  const dragAccumStepsRef = useRef<number>(0);

  useEffect(() => {
    if (prevMonthKeyRef.current !== monthKey) {
      const dir: 1 | -1 = monthKey > prevMonthKeyRef.current ? 1 : -1;
      setRollDirection(dir);
      setRollTrigger((n) => n + 1);
      setWheelOffsetPx((prev) => prev + (dir > 0 ? -12 : 12));
      prevMonthKeyRef.current = monthKey;
    }
  }, [monthKey]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      prevFormattedRef.current = totals.projectedFormatted;
    }, 360);
    return () => window.clearTimeout(timer);
  }, [totals.projectedFormatted]);

  const chars = totals.projectedFormatted.split("");
  const prevChars = prevFormattedRef.current
    .padStart(chars.length, "0")
    .slice(-chars.length)
    .split("");
  const compact = chars.length > 8;

  const triggerStep = (delta: 1 | -1) => {
    setWheelOffsetPx((prev) => prev + (delta > 0 ? -12 : 12));
    onStepMonth(delta);
  };

  const handleThumbWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const now = Date.now();
    if (now - lastWheelTsRef.current < 180) return;
    if (Math.abs(e.deltaY) < 4) return;
    lastWheelTsRef.current = now;
    triggerStep(e.deltaY < 0 ? 1 : -1);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartYRef.current = e.clientY;
    dragAccumStepsRef.current = 0;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartYRef.current === null) return;
    const dy = dragStartYRef.current - e.clientY;
    const steps = Math.trunc(dy / 26);
    if (steps !== dragAccumStepsRef.current) {
      const stepDelta = steps > dragAccumStepsRef.current ? 1 : -1;
      dragAccumStepsRef.current = steps;
      triggerStep(stepDelta);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartYRef.current !== null) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
    dragStartYRef.current = null;
    dragAccumStepsRef.current = 0;
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowUp" || e.key === "ArrowRight" || e.key === "PageUp") {
      e.preventDefault();
      triggerStep(1);
    } else if (e.key === "ArrowDown" || e.key === "ArrowLeft" || e.key === "PageDown") {
      e.preventDefault();
      triggerStep(-1);
    } else if (e.key === "Home") {
      e.preventDefault();
      onJumpToday();
    }
  };

  const hasPastDue = totals.pastDueCents > 0;
  const hasUpcoming = totals.upcomingCents > 0;

  return (
    <div className="relative pt-2.5">
      <style>{`
        @keyframes bgDrumRollUp {
          0% { transform: translateY(56px); }
          100% { transform: translateY(-56px); }
        }
        @keyframes bgDrumRollDown {
          0% { transform: translateY(-56px); }
          100% { transform: translateY(56px); }
        }
      `}</style>

      {/* Top overlapping brushed-brass Month Pill */}
      <div className="relative z-20 flex justify-center -mb-[14px]">
        <div
          className="inline-flex items-center gap-2.5 px-2.5 h-[28px] rounded-full border border-[#D4B062] shadow-[0_4px_14px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,244,212,0.3)]"
          style={{
            background: "linear-gradient(180deg, #132A47 0%, #071426 55%, #030A16 100%)",
          }}
        >
          <button
            type="button"
            onClick={() => triggerStep(-1)}
            aria-label="Previous month"
            data-testid="bg-month-prev"
            className="w-6 h-6 rounded-full flex items-center justify-center text-[#E6C374] hover:text-[#FFF4D4] hover:bg-[#193458] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E6C374] transition-colors cursor-pointer"
          >
            <GoldTriangle dir="left" />
          </button>

          <button
            type="button"
            onClick={onJumpToday}
            title="Click to return to current month"
            data-testid="bg-month-label"
            className="min-w-[132px] text-center text-[14.5px] font-semibold tracking-wide text-[#FAF0D7] hover:text-[#FFE4A0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E6C374] rounded px-1 cursor-pointer transition-colors"
            style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
          >
            {monthLabel}
          </button>

          <button
            type="button"
            onClick={() => triggerStep(1)}
            aria-label="Next month"
            data-testid="bg-month-next"
            className="w-6 h-6 rounded-full flex items-center justify-center text-[#E6C374] hover:text-[#FFF4D4] hover:bg-[#193458] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E6C374] transition-colors cursor-pointer"
          >
            <GoldTriangle dir="right" />
          </button>
        </div>
      </div>

      {/* Mechanical Brass-Trimmed Faceplate */}
      <div
        className="relative rounded-[14px] border border-[#C9A457]/80 px-3 sm:px-5 pt-5 pb-3"
        style={{
          background:
            "linear-gradient(180deg, #162E4B 0%, #0D1F37 42%, #071427 100%)",
          boxShadow:
            "0 10px 26px rgba(0,0,0,0.85), inset 0 1px 0 rgba(255,235,180,0.28), inset 0 -1px 0 rgba(0,0,0,0.85)",
        }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-[3px] rounded-[11px] border border-[#9E7D3B]/45"
        />

        <BrassRivet className="top-[8px] left-[8px]" />
        <BrassRivet className="top-[8px] right-[8px]" />
        <BrassRivet className="bottom-[8px] left-[8px]" />
        <BrassRivet className="bottom-[8px] right-[8px]" />

        {/* Center Row: Glass Drum Window + Projected expenses + Brass Thumbwheel */}
        <div className="relative z-10 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex-1 min-w-0 flex flex-col items-center">
            <div
              data-testid="bg-projected-total"
              aria-label={`Projected expenses for ${monthLabel}: ${totals.projectedFormatted}`}
              className="relative inline-flex items-center rounded-[10px] p-[2.5px] sm:p-[3px]"
              style={{
                background:
                  "linear-gradient(180deg, #E5C16C 0%, #8C692B 48%, #C69E4B 100%)",
                boxShadow:
                  "0 6px 16px rgba(0,0,0,0.9), inset 0 1px 1px rgba(255,248,220,0.65)",
              }}
            >
              <div className="relative flex items-center rounded-[7px] overflow-hidden bg-[#02060E] border border-[#1E180E]">
                <SideBrassGear side="left" />

                <div className="flex items-center divide-x divide-[#3C2F1A]/75">
                  {chars.map((ch, idx) => (
                    <NumberDrum
                      key={idx}
                      char={ch}
                      prevChar={prevChars[idx] || "0"}
                      rollTrigger={rollTrigger}
                      direction={rollDirection}
                      delayMs={idx * 22}
                      reducedMotion={reducedMotion}
                      compact={compact}
                    />
                  ))}
                </div>

                <SideBrassGear side="right" />

                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-[7px]"
                  style={{
                    background:
                      "linear-gradient(180deg, rgba(255,250,235,0.20) 0%, rgba(255,250,235,0.06) 24%, transparent 45%, rgba(0,0,0,0.38) 88%, rgba(255,232,170,0.08) 100%)",
                    boxShadow: "inset 0 2px 6px rgba(0,0,0,0.85), inset 0 -3px 8px rgba(0,0,0,0.9)",
                  }}
                />
              </div>
            </div>

            {/* Paid + Upcoming (+ Past due) breakdown directly under glass */}
            <div
              data-testid="bg-totals-breakdown"
              className="mt-2 flex items-center justify-center gap-2 w-full text-[12px] sm:text-[13px] font-medium text-[#EFE3C8]"
            >
              <span
                aria-hidden="true"
                className="hidden sm:block h-[1px] flex-1 max-w-[32px]"
                style={{
                  background: "linear-gradient(90deg, transparent, rgba(201,164,87,0.65))",
                }}
              />
              <span className="text-center leading-snug">
                <span>{totals.paidFormatted} paid</span>
                {hasUpcoming && hasPastDue ? (
                  <>
                    <span className="mx-1.5 text-[#C9A457]">·</span>
                    <span>{totals.upcomingFormatted} upcoming</span>
                    <span className="mx-1.5 text-[#C9A457]">·</span>
                    <span className="text-[#F5B09B] font-semibold">
                      {totals.pastDueFormatted} past due
                    </span>
                  </>
                ) : hasPastDue ? (
                  <>
                    <span className="mx-1.5 text-[#C9A457]">+</span>
                    <span className="text-[#F5B09B] font-semibold">
                      {totals.pastDueFormatted} past due
                    </span>
                  </>
                ) : (
                  <>
                    <span className="mx-1.5 text-[#C9A457]">+</span>
                    <span>{totals.upcomingFormatted} upcoming</span>
                  </>
                )}
              </span>
              <span
                aria-hidden="true"
                className="hidden sm:block h-[1px] flex-1 max-w-[32px]"
                style={{
                  background: "linear-gradient(90deg, rgba(201,164,87,0.65), transparent)",
                }}
              />
            </div>
          </div>

          {/* "Projected expenses" label */}
          <div className="shrink-0 text-right sm:text-left">
            <div
              className="text-[13px] sm:text-[17px] leading-[1.12] font-semibold text-[#F8EED6]"
              style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
            >
              Projected
              <br />
              expenses
            </div>
            {isLoading && (
              <div className="text-[10px] uppercase tracking-wider text-[#C9A457] mt-0.5">
                Updating…
              </div>
            )}
          </div>

          {/* Ridged Vertical Knurled Brass Thumbwheel */}
          <div className="shrink-0 flex flex-col items-center gap-0.5">
            <button
              type="button"
              onClick={() => triggerStep(1)}
              aria-label="Next month (wheel up)"
              data-testid="bg-wheel-up"
              className="w-7 h-5 flex items-center justify-center rounded text-[#E5C16C] hover:text-[#FFF4D4] hover:bg-[#193458]/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C16C] cursor-pointer transition-colors"
            >
              <GoldTriangle dir="up" />
            </button>

            <div
              role="spinbutton"
              tabIndex={0}
              aria-label="Brass month wheel. Drag, scroll, or use arrow keys to change month."
              aria-valuetext={monthLabel}
              data-testid="bg-brass-thumbwheel"
              onWheel={handleThumbWheel}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onKeyDown={handleKeyDown}
              className="relative w-[30px] sm:w-[34px] h-[56px] sm:h-[64px] rounded-[7px] p-[3px] cursor-ns-resize touch-none select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFE394] focus-visible:ring-offset-1 focus-visible:ring-offset-[#071427]"
              style={{
                background: "#02060F",
                border: "1px solid rgba(212,176,98,0.8)",
                boxShadow: "inset 0 6px 12px rgba(0,0,0,0.95), 0 1px 0 rgba(255,236,184,0.2)",
              }}
              title="Drag, scroll, or use Arrow keys — one step moves one month"
            >
              <div className="relative w-full h-full rounded-[4px] overflow-hidden bg-[#1D1408]">
                <div
                  className={cn(
                    "absolute inset-0",
                    reducedMotion ? "" : "transition-[background-position] duration-200 ease-out"
                  )}
                  style={{
                    backgroundImage: "url('/images/bill-guardian/brass-thumbwheel-4k.png')",
                    backgroundSize: "100% auto",
                    backgroundRepeat: "repeat-y",
                    backgroundPosition: `center ${wheelOffsetPx}px`,
                  }}
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      "linear-gradient(180deg, rgba(2,6,15,0.82) 0%, rgba(2,6,15,0.18) 20%, transparent 44%, transparent 56%, rgba(2,6,15,0.22) 80%, rgba(2,6,15,0.86) 100%)",
                  }}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => triggerStep(-1)}
              aria-label="Previous month (wheel down)"
              data-testid="bg-wheel-down"
              className="w-7 h-5 flex items-center justify-center rounded text-[#E5C16C] hover:text-[#FFF4D4] hover:bg-[#193458]/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C16C] cursor-pointer transition-colors"
            >
              <GoldTriangle dir="down" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
