import { describe, expect, it } from "vitest";
import {
  decideVaultExitNavigation,
  VAULT_EXIT_FADE_IN_MS,
  VAULT_EXIT_FADE_OUT_MS,
  VAULT_EXIT_POST_LOCK_HOLD_MS,
} from "../client/src/components/portal/vault/vaultExitTransition";

describe("Document Vault Exit Transition Guard (PG-023-VAULT -> Sidebar Tab)", () => {
  it("intercepts navigation with scroll-and-lock sequence when leaving an unlocked Document Vault", () => {
    expect(
      decideVaultExitNavigation({
        activeTab: "smart-docs",
        nextTab: "tasks",
        vaultExitPhase: "idle",
        canLockBeforeExit: true,
      })
    ).toEqual({ action: "lock-and-exit" });
  });

  it("navigates immediately when Document Vault is already locked", () => {
    expect(
      decideVaultExitNavigation({
        activeTab: "smart-docs",
        nextTab: "tasks",
        vaultExitPhase: "idle",
        canLockBeforeExit: false,
      })
    ).toEqual({ action: "navigate-now" });
  });

  it("navigates immediately when switching between non-vault tabs", () => {
    expect(
      decideVaultExitNavigation({
        activeTab: "tasks",
        nextTab: "compass",
        vaultExitPhase: "idle",
        canLockBeforeExit: false,
      })
    ).toEqual({ action: "navigate-now" });
  });

  it("updates destination cleanly if user selects a different sidebar tab mid-seal or mid-fade", () => {
    expect(
      decideVaultExitNavigation({
        activeTab: "smart-docs",
        nextTab: "communication",
        vaultExitPhase: "sealing",
        canLockBeforeExit: true,
      })
    ).toEqual({ action: "redirect-pending" });

    expect(
      decideVaultExitNavigation({
        activeTab: "smart-docs",
        nextTab: "details",
        vaultExitPhase: "fading-out",
        canLockBeforeExit: false,
      })
    ).toEqual({ action: "redirect-pending" });
  });

  it("cancels leaving if user clicks Document Vault again during sealing or fading out", () => {
    expect(
      decideVaultExitNavigation({
        activeTab: "smart-docs",
        nextTab: "smart-docs",
        vaultExitPhase: "sealing",
        canLockBeforeExit: true,
      })
    ).toEqual({ action: "cancel-exit" });

    expect(
      decideVaultExitNavigation({
        activeTab: "smart-docs",
        nextTab: "smart-docs",
        vaultExitPhase: "fading-out",
        canLockBeforeExit: false,
      })
    ).toEqual({ action: "cancel-exit" });
  });

  it("exposes positive smooth transition timings for post-lock hold, fade-out, and fade-in", () => {
    expect(VAULT_EXIT_POST_LOCK_HOLD_MS).toBeGreaterThan(0);
    expect(VAULT_EXIT_FADE_OUT_MS).toBeGreaterThan(0);
    expect(VAULT_EXIT_FADE_IN_MS).toBeGreaterThan(0);
  });
});
