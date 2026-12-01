import confetti from "canvas-confetti";

let lastCelebrationAt = 0;

/**
 * Fires the signature Waypoint dual-cannon task completion confetti celebration.
 * Uses high zIndex so it always plays above modals, drawers, and workstation surfaces,
 * with a short cooldown guard so auto-complete + status sync never double-fire.
 */
export function fireTaskCompletionAnimation(): void {
  if (typeof window === "undefined") return;
  const now = Date.now();
  if (now - lastCelebrationAt < 450) return;
  lastCelebrationAt = now;

  const end = now + 1200;
  const colors = ["#22c55e", "#3b82f6", "#f59e0b", "#ec4899", "#8b5cf6"];

  (function frame() {
    confetti({
      particleCount: 6,
      angle: 60,
      spread: 55,
      origin: { x: 0 },
      colors,
      zIndex: 9999,
    });
    confetti({
      particleCount: 6,
      angle: 120,
      spread: 55,
      origin: { x: 1 },
      colors,
      zIndex: 9999,
    });
    if (Date.now() < end) {
      window.requestAnimationFrame(frame);
    }
  })();
}
