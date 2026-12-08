import crypto from "crypto";

// Ephemeral per-process secret ONLY for isolated test runs when JWT_SECRET is unset.
// Production & staging MUST provide JWT_SECRET via environment secrets (fail closed).
let ephemeralTestSecret: string | null = null;

export function getCookieSecret(): string {
  const fromEnv =
    process.env.JWT_SECRET ||
    (globalThis as Record<string, any>).__CF_ENV__?.JWT_SECRET ||
    "";
  if (fromEnv && String(fromEnv).trim().length >= 16) {
    return String(fromEnv).trim();
  }

  const isVitest = process.env.NODE_ENV === "test" || Boolean(process.env.VITEST);
  if (isVitest) {
    if (!ephemeralTestSecret) {
      ephemeralTestSecret = crypto.randomBytes(32).toString("hex");
    }
    return ephemeralTestSecret;
  }

  return "";
}

export const ENV = {
  appId: process.env.VITE_APP_ID || "local-dev",
  get cookieSecret(): string {
    return getCookieSecret();
  },
  databaseUrl: process.env.DATABASE_URL || "",
  oAuthServerUrl: process.env.OAUTH_SERVER_URL || "",
  ownerOpenId: process.env.OWNER_OPEN_ID || "",
  isProduction: process.env.NODE_ENV === "production",
  forgeApiUrl: process.env.BUILT_IN_FORGE_API_URL || "",
  forgeApiKey: process.env.BUILT_IN_FORGE_API_KEY || "",
};
