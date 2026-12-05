export type PortalVaultExitPhase = "idle" | "sealing" | "fading-out" | "fading-in";

export interface VaultExitController {
  /** Returns true when the Document Vault is open/unlocked or actively mid-seal/mid-swing. */
  canLockBeforeExit: () => boolean;
  /**
   * Smoothly scrolls the vault back to top (if scrolled), runs the full mechanical
   * door-close + 8-bolt engage lock sequence, and invokes `onLocked` once sealed.
   * Returns false if the vault is already locked and navigation may proceed immediately.
   */
  triggerLockForExit: (onLocked: () => void) => boolean;
  /** Clears any queued exit continuation (e.g. if the user re-selects Document Vault). */
  cancelExitCallback: () => void;
}

/** Brief pause after the 8 bolts lock shut so the sealed vault registers before fading out. */
export const VAULT_EXIT_POST_LOCK_HOLD_MS = 260;

/** Smooth fade-out duration of the locked Document Vault prior to mounting the target page. */
export const VAULT_EXIT_FADE_OUT_MS = 360;

/** Smooth fade-in duration of the user's selected sidebar page. */
export const VAULT_EXIT_FADE_IN_MS = 380;

export type VaultNavigationDecision =
  | { action: "navigate-now" }
  | { action: "cancel-exit" }
  | { action: "redirect-pending" }
  | { action: "lock-and-exit" };

/**
 * Pure navigation guard determining how ClientPortal should respond when the user
 * selects a sidebar tab relative to the Document Vault (`smart-docs`) lock state.
 */
export function decideVaultExitNavigation(params: {
  activeTab: string;
  nextTab: string;
  vaultExitPhase: PortalVaultExitPhase;
  canLockBeforeExit: boolean;
}): VaultNavigationDecision {
  const { activeTab, nextTab, vaultExitPhase, canLockBeforeExit } = params;

  // Already running a leave-vault sequence (scrolling, sealing, or fading out)
  if (vaultExitPhase === "sealing" || vaultExitPhase === "fading-out") {
    if (nextTab === "smart-docs") {
      return { action: "cancel-exit" };
    }
    return { action: "redirect-pending" };
  }

  // Leaving Document Vault for another sidebar item while vault is open/unlocked
  if (activeTab === "smart-docs" && nextTab !== "smart-docs" && canLockBeforeExit) {
    return { action: "lock-and-exit" };
  }

  return { action: "navigate-now" };
}
