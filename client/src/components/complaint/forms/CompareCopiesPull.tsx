/**
 * client/src/components/complaint/forms/CompareCopiesPull.tsx
 *
 * Signature machined brushed-brass "Compare copies" pull bar centered beneath
 * the State Complaint Forms document preview.
 * Supports click, keyboard (Enter / Space / ArrowRight), and touch/pointer drag.
 */

import React, { useRef, useState } from "react";
import { cn } from "@/lib/utils";

interface CompareCopiesPullProps {
  disabled: boolean;
  stagedFileName?: string | null;
  onActivate: () => void;
}

export function CompareCopiesPull({
  disabled,
  stagedFileName,
  onActivate,
}: CompareCopiesPullProps) {
  const [dragOffsetPx, setDragOffsetPx] = useState(0);
  const [isAnimatingPull, setIsAnimatingPull] = useState(false);
  const pointerStartX = useRef<number | null>(null);
  const draggedRef = useRef(false);

  const triggerCompare = () => {
    if (disabled) return;
    setIsAnimatingPull(true);
    window.setTimeout(() => {
      setIsAnimatingPull(false);
      onActivate();
    }, 150);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled) return;
    pointerStartX.current = e.clientX;
    draggedRef.current = false;
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled || pointerStartX.current == null) return;
    const delta = e.clientX - pointerStartX.current;
    if (Math.abs(delta) > 6) {
      draggedRef.current = true;
    }
    const clamped = Math.max(-28, Math.min(44, delta));
    setDragOffsetPx(clamped);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled || pointerStartX.current == null) return;
    const delta = e.clientX - pointerStartX.current;
    pointerStartX.current = null;
    e.currentTarget.releasePointerCapture?.(e.pointerId);
    setDragOffsetPx(0);
    if (draggedRef.current && Math.abs(delta) >= 22) {
      triggerCompare();
    }
  };

  const handleClick = () => {
    if (disabled) return;
    if (draggedRef.current) {
      draggedRef.current = false;
      return;
    }
    triggerCompare();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (e.key === "Enter" || e.key === " " || e.key === "ArrowRight") {
      e.preventDefault();
      triggerCompare();
    }
  };

  const effectiveTranslate = isAnimatingPull ? 20 : dragOffsetPx;

  return (
    <div className="flex flex-col items-center w-full">
      <button
        type="button"
        disabled={disabled}
        onClick={handleClick}
        onKeyDown={handleKeyDown}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => {
          pointerStartX.current = null;
          setDragOffsetPx(0);
        }}
        data-testid="scf-compare-copies-pull"
        aria-label={
          disabled
            ? "Compare copies (upload a replacement first)"
            : `Compare current copy with proposed replacement ${stagedFileName || ""}`
        }
        title={
          disabled
            ? "Upload a replacement file to enable side-by-side comparison"
            : "Click, slide, or press Enter to compare current copy and proposed replacement"
        }
        className={cn("scf-brass-pull px-4")}
      >
        {/* Left machined recessed track slot */}
        <span
          className="scf-brass-slot left-4 hidden sm:block"
          style={{ width: "20%" }}
          aria-hidden="true"
        />

        {/* Center label + tactile ridged brass knob matching approved mockup */}
        <span className="relative z-10 flex items-center justify-center gap-4 sm:gap-5">
          <span className="scf-brass-label">Compare copies</span>
          <span
            className="scf-brass-knob"
            style={{
              transform: effectiveTranslate
                ? `translateX(${effectiveTranslate}px)`
                : undefined,
            }}
            aria-hidden="true"
          >
            <span className="scf-brass-knob-ridge" />
            <span className="scf-brass-knob-ridge" />
            <span className="scf-brass-knob-ridge" />
          </span>
        </span>

        {/* Right machined recessed track slot */}
        <span
          className="scf-brass-slot right-4 hidden sm:block"
          style={{ width: "24%" }}
          aria-hidden="true"
        />
      </button>

      {!disabled && stagedFileName && (
        <p
          className="mt-1.5 text-[11.5px] text-[#FFE394] text-center"
          data-testid="scf-staged-ready-hint"
        >
          Proposed replacement staged: <span className="font-semibold">{stagedFileName}</span> — pull or click to compare
        </p>
      )}
    </div>
  );
}
