export const DEFAULT_DOCUMENT_VAULT_CODE = "1148";
export const PORTAL_VAULT_UNLOCK_SESSION_KEY = "waypoint_portal_document_vault_unlocked_v1";
export const PORTAL_VAULT_CUSTOM_CODE_KEY = "waypoint_portal_document_vault_code_v1";

/**
 * Returns the active passcode for the Client Portal Document Vault (PG-023-VAULT).
 * Defaults to "1148" unless explicitly customized.
 */
export function getActiveDocumentVaultCode(): string {
  if (typeof window === "undefined") return DEFAULT_DOCUMENT_VAULT_CODE;
  try {
    const custom = window.localStorage.getItem(PORTAL_VAULT_CUSTOM_CODE_KEY)?.trim();
    if (custom && /^\d{4,6}$/.test(custom)) {
      return custom;
    }
  } catch {
    // Ignore storage read errors in restricted contexts
  }
  return DEFAULT_DOCUMENT_VAULT_CODE;
}

export function isDocumentVaultSessionUnlocked(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.sessionStorage.getItem(PORTAL_VAULT_UNLOCK_SESSION_KEY) === "true";
  } catch {
    return false;
  }
}

export function setDocumentVaultSessionUnlocked(unlocked: boolean): void {
  if (typeof window === "undefined") return;
  try {
    if (unlocked) {
      window.sessionStorage.setItem(PORTAL_VAULT_UNLOCK_SESSION_KEY, "true");
    } else {
      window.sessionStorage.removeItem(PORTAL_VAULT_UNLOCK_SESSION_KEY);
    }
  } catch {
    // Ignore storage write errors in restricted contexts
  }
}
