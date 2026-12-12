/**
 * Multi-Tenant Organization Auth & Credential Security (`server/services/aiPrivacy/orgAuth.ts`)
 *
 * - Strictly derives organization identity (`companyId`) from authenticated server-side
 *   session/membership context. NEVER trusts a browser-supplied `companyId` unless the
 *   authenticated caller is verified as a Platform Owner.
 * - Enforces 4-tier RBAC: `platform_owner` > `company_admin` > `staff` > `parent`.
 * - Provides AES-256-GCM encryption + masking for company-owned provider credentials so
 *   full secrets are never exposed to browsers, logs, exports, or other organizations.
 */
import crypto from "crypto";
import { TRPCError } from "@trpc/server";
import type { AuthenticatedUser } from "../../_core/context";
import {
  decryptCompanySecret,
  encryptCompanySecret,
  maskCompanySecret,
} from "../../_core/credentialVault";
import { ENV } from "../../_core/env";
import type { AiOrgRole } from "../../../shared/aiPrivacyPolicy";

export const DEFAULT_PLATFORM_COMPANY_ID = "waypoint-advocates";
export const DEFAULT_PLATFORM_COMPANY_NAME = "Waypoint Advocates";

export interface ResolvedOrgAuthContext {
  companyId: string;
  ownCompanyId: string;
  orgRole: AiOrgRole;
  isPlatformOwner: boolean;
  canAdminCompany: boolean;
  userId: number | null;
  userName: string;
}

/**
 * Derives the authenticated user's authoritative organization ID purely from server context.
 */
export function resolveAuthenticatedCompanyId(user: AuthenticatedUser): string {
  const ext = user as AuthenticatedUser & {
    companyId?: string | null;
    customerId?: string | null;
    tenantId?: string | null;
    organizationId?: string | number | null;
  };
  const candidate = ext.companyId || ext.customerId || ext.tenantId || ext.organizationId;
  if (
    candidate != null &&
    String(candidate).trim() &&
    String(candidate).trim() !== "default" &&
    String(candidate).trim() !== "1"
  ) {
    return String(candidate).trim();
  }
  return DEFAULT_PLATFORM_COMPANY_ID;
}

export function resolveUserOrgRole(user: AuthenticatedUser, ownCompanyId?: string): AiOrgRole {
  const resolvedCompanyId = ownCompanyId || resolveAuthenticatedCompanyId(user);
  if (user.role === "client" || user.isStaff === false) {
    return "parent";
  }
  const ext = user as AuthenticatedUser & { platformRole?: string | null };
  const isDefaultPlatform = resolvedCompanyId === DEFAULT_PLATFORM_COMPANY_ID;
  const isExplicitPlatformOwner =
    ext.platformRole === "platform_owner" ||
    (isDefaultPlatform && Boolean(user.isProtectedOwner)) ||
    (isDefaultPlatform && Boolean(ENV.ownerOpenId) && user.openId === ENV.ownerOpenId);

  if (isExplicitPlatformOwner) {
    return "platform_owner";
  }
  if (Boolean(user.hasAdminAccess) || user.role === "admin" || user.staffRole === "management") {
    return "company_admin";
  }
  return "staff";
}

/**
 * Authorizes an incoming request against a target companyId.
 * - Regular company admins, staff, and parents are strictly locked to their own `ownCompanyId`.
 * - Requesting another company's `companyId` throws `FORBIDDEN` immediately.
 * - Platform Owners on the platform tenant may inspect/configure any requested company.
 */
export function resolveOrgAuthContext(
  user: AuthenticatedUser,
  requestedCompanyId?: string | null
): ResolvedOrgAuthContext {
  const ownCompanyId = resolveAuthenticatedCompanyId(user);
  const orgRole = resolveUserOrgRole(user, ownCompanyId);
  const isPlatformOwner = orgRole === "platform_owner";
  const canAdminCompany = orgRole === "platform_owner" || orgRole === "company_admin";

  const trimmedReq = requestedCompanyId?.trim() || "";
  let targetCompanyId = ownCompanyId;

  if (trimmedReq && trimmedReq !== ownCompanyId) {
    if (!isPlatformOwner) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message:
          "Tenant isolation violation: you are not authorized to access another company's AI & Data Privacy configuration.",
      });
    }
    targetCompanyId = trimmedReq;
  }

  return {
    companyId: targetCompanyId,
    ownCompanyId,
    orgRole,
    isPlatformOwner,
    canAdminCompany,
    userId: typeof user.id === "number" ? user.id : null,
    userName: user.name || user.email || "Authorized User",
  };
}

export function assertCompanyAdminAccess(
  user: AuthenticatedUser,
  requestedCompanyId?: string | null
): ResolvedOrgAuthContext {
  const ctx = resolveOrgAuthContext(user, requestedCompanyId);
  if (!ctx.canAdminCompany) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message:
        ctx.orgRole === "parent"
          ? "Parent portal users cannot access company AI administration."
          : "Company administrator permissions are required to modify AI & Data Privacy settings.",
    });
  }
  return ctx;
}

export function assertPlatformOwnerAccess(user: AuthenticatedUser): ResolvedOrgAuthContext {
  const ctx = resolveOrgAuthContext(user);
  if (!ctx.isPlatformOwner) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Platform owner authorization is required for platform-level AI safeguards.",
    });
  }
  return ctx;
}

export function assertStaffOrAdminAccess(
  user: AuthenticatedUser,
  requestedCompanyId?: string | null
): ResolvedOrgAuthContext {
  const ctx = resolveOrgAuthContext(user, requestedCompanyId);
  if (ctx.orgRole === "parent") {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Parent portal accounts cannot access staff AI operations.",
    });
  }
  return ctx;
}

// ── Server-Side Credential Encryption & Masking (Delegated to shared credentialVault.ts) ──

export function maskApiKey(rawKey: string): string {
  return maskCompanySecret(rawKey);
}

export function encryptProviderCredential(companyId: string, rawKey: string): {
  encrypted: string;
  masked: string;
} {
  return encryptCompanySecret(companyId, rawKey);
}

export function decryptProviderCredential(
  companyId: string,
  encryptedPayload: string | null | undefined
): string | null {
  return decryptCompanySecret(companyId, encryptedPayload);
}

export function hashWorkerToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken.trim(), "utf8").digest("hex");
}

export function generateWorkerToken(): { rawToken: string; tokenHash: string; tokenPrefix: string } {
  const randomPart = crypto.randomBytes(24).toString("base64url");
  const rawToken = `wk_${randomPart}`;
  return {
    rawToken,
    tokenHash: hashWorkerToken(rawToken),
    tokenPrefix: rawToken.slice(0, 10),
  };
}
