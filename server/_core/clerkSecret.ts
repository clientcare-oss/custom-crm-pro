/**
 * Centralized Fail-Closed Clerk Secret & Client Resolver (Phase 00.5)
 *
 * Eliminates hardcoded fallback Clerk secret keys across auth and portal provisioning modules.
 * Resolves CLERK_SECRET_KEY lazily from runtime process.env or Cloudflare Worker env bindings.
 */
import { createClerkClient } from "@clerk/backend";

export function getClerkSecretKey(): string {
  const fromEnv =
    process.env.CLERK_SECRET_KEY ||
    (globalThis as Record<string, any>).__CF_ENV__?.CLERK_SECRET_KEY ||
    "";
  return String(fromEnv).trim();
}

export function requireClerkSecretKey(): string {
  const key = getClerkSecretKey();
  if (!key) {
    throw new Error(
      "CLERK_SECRET_KEY is not configured in environment secrets. Authentication cannot proceed fail-open."
    );
  }
  return key;
}

let cachedSecret: string | null = null;
let cachedClient: ReturnType<typeof createClerkClient> | null = null;

export function getClerkClient(): ReturnType<typeof createClerkClient> {
  const secretKey = requireClerkSecretKey();
  if (!cachedClient || cachedSecret !== secretKey) {
    cachedSecret = secretKey;
    cachedClient = createClerkClient({ secretKey });
  }
  return cachedClient;
}
