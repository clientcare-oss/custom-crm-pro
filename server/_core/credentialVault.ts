/**
 * server/_core/credentialVault.ts
 *
 * Shared Company-Scoped Encrypted Credential Vault & Secret Redaction Utility.
 *
 * - Per-company AES-256-GCM encryption (`v1:<iv>:<tag>:<ciphertext>`)
 * - Non-destructive `decryptCompanySecretOrLegacy` so legacy plaintext dev values
 *   continue reading cleanly until next save re-encrypts them
 * - `maskCompanySecret` for UI display (`sk-p••••••••••••9x2a`)
 * - `redactSecretsFromObject` guarantees raw secrets/passwords/tokens NEVER enter
 *   previews, revision histories, audit diffs, logs, or diagnostics
 */

import crypto from "crypto";

const ENCRYPTED_PREFIX = "v1:";

const SECRET_KEY_PATTERN =
  /(secret|password|passwd|token|api[_-]?key|credential|refresh[_-]?token|access[_-]?token|private[_-]?key|signing[_-]?key|appPassword|webhookSecret)/i;

const SECRET_VALUE_PATTERN =
  /^(?:v1:[A-Za-z0-9+/=]+:[A-Za-z0-9+/=]+:[A-Za-z0-9+/=]+|sk-[A-Za-z0-9_-]{12,}|pk_(?:live|test)_[A-Za-z0-9_-]{12,}|whsec_[A-Za-z0-9_-]{12,}|ghp_[A-Za-z0-9]{20,}|Bearer\s+[A-Za-z0-9._-]{12,})$/;

function deriveCompanyEncryptionKey(companyId: string): Buffer {
  const masterSecret =
    process.env.AI_CREDENTIALS_MASTER_KEY ||
    process.env.CLERK_SECRET_KEY ||
    process.env.JWT_SECRET ||
    "waypoint-crm-local-dev-credential-salt-v1";
  const scope = (companyId || "waypoint-advocates").trim() || "waypoint-advocates";
  return crypto
    .createHash("sha256")
    .update(`${masterSecret}::company::${scope}`, "utf8")
    .digest();
}

export function isEncryptedSecret(value: string | null | undefined): boolean {
  return typeof value === "string" && value.startsWith(ENCRYPTED_PREFIX) && value.split(":").length === 4;
}

export function maskCompanySecret(rawValue: string | null | undefined): string {
  const trimmed = (rawValue || "").trim();
  if (!trimmed) return "";
  if (isEncryptedSecret(trimmed)) return "•••••••• (encrypted)";
  if (trimmed.length <= 8) return "••••••••";
  return `${trimmed.slice(0, 4)}••••••••••••${trimmed.slice(-4)}`;
}

export function encryptCompanySecret(
  companyId: string,
  rawSecret: string
): { encrypted: string; masked: string } {
  const trimmed = rawSecret.trim();
  if (!trimmed) {
    return { encrypted: "", masked: "" };
  }
  if (isEncryptedSecret(trimmed)) {
    return { encrypted: trimmed, masked: "•••••••• (encrypted)" };
  }
  const key = deriveCompanyEncryptionKey(companyId);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const enc = Buffer.concat([cipher.update(trimmed, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  const payload = `${ENCRYPTED_PREFIX}${iv.toString("base64")}:${tag.toString("base64")}:${enc.toString("base64")}`;
  return {
    encrypted: payload,
    masked: maskCompanySecret(trimmed),
  };
}

export function decryptCompanySecret(
  companyId: string,
  encryptedPayload: string | null | undefined
): string | null {
  if (!isEncryptedSecret(encryptedPayload)) return null;
  try {
    const [, ivB64, tagB64, dataB64] = encryptedPayload!.split(":");
    if (!ivB64 || !tagB64 || !dataB64) return null;
    const key = deriveCompanyEncryptionKey(companyId);
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(ivB64, "base64"));
    decipher.setAuthTag(Buffer.from(tagB64, "base64"));
    const plain = Buffer.concat([
      decipher.update(Buffer.from(dataB64, "base64")),
      decipher.final(),
    ]);
    return plain.toString("utf8");
  } catch {
    return null;
  }
}

/**
 * Non-destructive helper: decrypts `v1:` envelopes using the company's key,
 * or returns legacy plaintext values untouched until re-saved.
 */
export function decryptCompanySecretOrLegacy(
  companyId: string,
  storedValue: string | null | undefined
): string | null {
  if (!storedValue) return null;
  if (isEncryptedSecret(storedValue)) {
    return decryptCompanySecret(companyId, storedValue);
  }
  return storedValue;
}

/**
 * Recursively redacts any secret/credential/password/token fields before writing
 * revision snapshots, audit logs, diagnostic summaries, or live previews.
 */
export function redactSecretsFromObject<T>(value: T): T {
  if (value === null || value === undefined) return value;
  if (typeof value === "string") {
    if (SECRET_VALUE_PATTERN.test(value.trim())) {
      return "[REDACTED_CREDENTIAL]" as unknown as T;
    }
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactSecretsFromObject(item)) as unknown as T;
  }
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SECRET_KEY_PATTERN.test(k)) {
        out[k] = v ? "[REDACTED_CREDENTIAL]" : null;
      } else {
        out[k] = redactSecretsFromObject(v);
      }
    }
    return out as T;
  }
  return value;
}
