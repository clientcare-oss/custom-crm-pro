import React from "react";

interface AdmiraltyProgressPlaqueProps {
  completedCount: number;
  totalCount: number;
  /** "embedded" renders flush inside the Task Docket's machined bottom-right bar; "standalone" renders outside. */
  variant?: "embedded" | "standalone";
}

/**
 * Photorealistic Machined Anodized-Navy Backlit Segmented Progress Plaque (PG-023-TSK)
 * Keeps a fixed outer track width and dynamically divides it into one equal-width slot
 * per task (halves for 2, thirds for 3, fifths for 5, etc.). Completed slots illuminate
 * left-to-right with a warm frosted tungsten-ivory glow; remaining slots stay matte dark navy.
 */
export function AdmiraltyProgressPlaque({
  completedCount,
  totalCount,
  variant = "embedded",
}: AdmiraltyProgressPlaqueProps) {
  const safeTotal = Math.max(0, totalCount);
  const safeCompleted = Math.min(Math.max(0, completedCount), safeTotal);
  const slotCount = Math.max(1, safeTotal);

  const label =
    safeTotal === 0
      ? "0 tasks"
      : `${safeCompleted} of ${safeTotal} complete`;

  return (
    <div
      role="progressbar"
      aria-label="Parent task completion progress"
      aria-valuemin={0}
      aria-valuemax={safeTotal}
      aria-valuenow={safeCompleted}
      aria-valuetext={label}
      data-testid="admiralty-progress-plaque"
      data-variant={variant}
      data-slot-count={slotCount}
      data-lit-count={safeCompleted}
      className={
        variant === "embedded"
          ? "adm-seg-progress-embedded"
          : "adm-seg-progress-plaque"
      }
    >
      <span data-testid="admiralty-progress-label" className="adm-seg-progress-label">
        {label}
      </span>

      <div
        className="adm-seg-progress-track"
        style={{
          gridTemplateColumns: `repeat(${slotCount}, minmax(0, 1fr))`,
        }}
      >
        {Array.from({ length: slotCount }).map((_, idx) => {
          const isLit = safeTotal > 0 && idx < safeCompleted;
          return (
            <span
              key={idx}
              data-testid={`admiralty-progress-slot-${idx}`}
              data-slot-lit={isLit ? "true" : "false"}
              className={`adm-seg-progress-slot ${isLit ? "is-lit" : "is-unlit"}`}
            />
          );
        })}
      </div>
    </div>
  );
}
