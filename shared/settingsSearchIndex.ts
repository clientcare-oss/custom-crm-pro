import type { SettingsSearchEntry } from "./companyHeadquartersTypes";

const STOP_WORDS = new Set([
  "a",
  "an",
  "and",
  "are",
  "as",
  "at",
  "be",
  "by",
  "can",
  "do",
  "for",
  "from",
  "get",
  "how",
  "i",
  "in",
  "is",
  "it",
  "me",
  "my",
  "of",
  "on",
  "or",
  "our",
  "set",
  "the",
  "this",
  "to",
  "update",
  "change",
  "edit",
  "where",
  "who",
  "with",
]);

const SYNONYM_MAP: Record<string, string[]> = {
  logo: ["brand", "crest", "mark", "icon", "image", "upload"],
  phone: ["number", "telephone", "call", "contact", "line", "quo"],
  billing: ["receipt", "receipts", "invoice", "invoices", "payment", "payments", "reply", "reply-to"],
  email: ["mail", "gmail", "inbox", "reply", "contact", "footer", "care"],
  address: ["mailing", "po", "box", "street", "city", "zip", "location", "office"],
  ai: ["privacy", "local", "cloud", "routing", "crofty", "model", "ollama", "lmstudio", "ferpa"],
  nonprofit: ["501c3", "501(c)(3)", "charity", "ein", "giving", "foundation", "donation"],
  "501c3": ["nonprofit", "charity", "ein", "giving", "foundation", "tax"],
  portal: ["domain", "parent", "family", "subdomain", "experience"],
  pin: ["lock", "security", "password", "idle", "timeout"],
  import: ["csv", "honeybook", "migration", "migrate", "clients"],
  automation: ["automations", "workflow", "workflows", "safeguards", "prompt", "vault"],
  team: ["staff", "advocate", "advocates", "roles", "permissions", "access", "users"],
  color: ["colors", "branding", "theme", "accent", "tokens", "palette"],
  archive: ["archived", "retired", "legacy", "workspaces"],
};

export const SETTINGS_SEARCH_CATALOG: readonly SettingsSearchEntry[] = [
  // ── Company Settings: Business Profile ──
  {
    id: "bp-main-phone",
    title: "Main phone number",
    description: "Primary company phone shown on intake forms, receipts, and client communications",
    tier: "company_settings",
    tierLabel: "Company settings",
    departmentId: "business_profile",
    departmentLabel: "Business profile",
    tabId: "contact",
    fieldId: "hq-field-mainPhone",
    keywords: ["phone", "main", "number", "call", "contact", "telephone", "save our number"],
    requiredRole: "staff",
  },
  {
    id: "bp-client-care-email",
    title: "Client care email",
    description: "Primary email address families reach out to for advocacy support",
    tier: "company_settings",
    tierLabel: "Company settings",
    departmentId: "business_profile",
    departmentLabel: "Business profile",
    tabId: "contact",
    fieldId: "hq-field-clientCareEmail",
    keywords: ["client", "care", "email", "support", "contact", "family", "inbox"],
    requiredRole: "staff",
  },
  {
    id: "bp-billing-email",
    title: "Billing email & Billing reply-to",
    description: "Separate billing email and receipt reply-to address for payment inquiries",
    tier: "company_settings",
    tierLabel: "Company settings",
    departmentId: "business_profile",
    departmentLabel: "Business profile",
    tabId: "contact",
    fieldId: "hq-field-billingReplyToEmail",
    keywords: ["billing", "reply", "reply-to", "email", "receipt", "receipts", "invoice", "payment"],
    requiredRole: "staff",
  },
  {
    id: "bp-website",
    title: "Company website & support footer",
    description: "Public practice URL and support contact line for client footers",
    tier: "company_settings",
    tierLabel: "Company settings",
    departmentId: "business_profile",
    departmentLabel: "Business profile",
    tabId: "contact",
    fieldId: "hq-field-website",
    keywords: ["website", "url", "web", "footer", "support", "contact"],
    requiredRole: "staff",
  },
  {
    id: "bp-mailing-address",
    title: "Mailing & physical office address",
    description: "PO Box or street address shown on receipts, contracts, and letterheads",
    tier: "company_settings",
    tierLabel: "Company settings",
    departmentId: "business_profile",
    departmentLabel: "Business profile",
    tabId: "address",
    fieldId: "hq-field-mailingStreet",
    keywords: ["address", "mailing", "street", "po box", "city", "state", "zip", "physical", "office"],
    requiredRole: "staff",
  },
  {
    id: "bp-business-details",
    title: "Company legal name, lead advocate & timezone",
    description: "Legal entity name, display name, receipt name, lead advocate, and default timezone",
    tier: "company_settings",
    tierLabel: "Company settings",
    departmentId: "business_profile",
    departmentLabel: "Business profile",
    tabId: "business_details",
    fieldId: "hq-field-companyName",
    keywords: ["company", "name", "legal", "business", "details", "advocate", "owner", "timezone", "terminology"],
    requiredRole: "staff",
  },
  {
    id: "bp-linked-501c3",
    title: "Linked 501(c)(3) Entity",
    description: "Independent nonprofit identity, EIN, tax receipt language, and optional address/logo sync",
    tier: "company_settings",
    tierLabel: "Company settings",
    departmentId: "business_profile",
    departmentLabel: "Business profile",
    tabId: "business_details",
    fieldId: "hq-section-linked-501c3",
    keywords: ["501c3", "501(c)(3)", "nonprofit", "charity", "ein", "giving", "sync", "tax", "donation"],
    requiredRole: "company_admin",
  },
  {
    id: "bp-logo",
    title: "Company logo upload",
    description: "Upload PNG, JPG, WEBP, or GIF logo for portal, receipts, and intake forms",
    tier: "company_settings",
    tierLabel: "Company settings",
    departmentId: "business_profile",
    departmentLabel: "Business profile",
    tabId: "logo",
    fieldId: "hq-section-logo-upload",
    keywords: ["logo", "upload", "brand", "image", "crest", "mark", "picture"],
    requiredRole: "company_admin",
  },
  // ── Remaining 9 Company Settings Plates ──
  {
    id: "dept-team-access",
    title: "Team & access",
    description: "Staff seats, company admin roles, permissions, and team console",
    tier: "company_settings",
    tierLabel: "Company settings",
    departmentId: "team_access",
    departmentLabel: "Team & access",
    keywords: ["team", "staff", "users", "roles", "permissions", "access", "advocates", "members"],
    requiredRole: "company_admin",
  },
  {
    id: "dept-scheduling",
    title: "Scheduling & availability policies",
    description: "Booking rules, session types, working hours, and calendar defaults",
    tier: "company_settings",
    tierLabel: "Company settings",
    departmentId: "scheduling",
    departmentLabel: "Scheduling",
    keywords: ["scheduling", "calendar", "booking", "availability", "session", "hours", "appointments"],
    requiredRole: "staff",
  },
  {
    id: "dept-payments-receipts",
    title: "Payments, receipts & referral program",
    description: "Payment receipt numbering, formatting, Stripe/payment status, and referral credits",
    tier: "company_settings",
    tierLabel: "Company settings",
    departmentId: "payments_receipts",
    departmentLabel: "Payments & receipts",
    keywords: ["payments", "receipts", "receipt", "billing", "stripe", "referrals", "refund", "tax"],
    requiredRole: "company_admin",
  },
  {
    id: "dept-client-portal",
    title: "Client portal & custom domain",
    description: "Parent portal domain, stage experience controls, and family access",
    tier: "company_settings",
    tierLabel: "Company settings",
    departmentId: "client_portal",
    departmentLabel: "Client portal",
    keywords: ["client", "portal", "parent", "domain", "custom domain", "experience", "stages"],
    requiredRole: "company_admin",
  },
  {
    id: "dept-branding",
    title: "Client-facing branding",
    description: "Customize client portal colors, headlines, email footers, and receipt styling",
    tier: "company_settings",
    tierLabel: "Company settings",
    departmentId: "branding",
    departmentLabel: "Branding",
    keywords: ["branding", "brand", "colors", "accent", "white-label", "theme", "portal", "emails"],
    requiredRole: "company_admin",
  },
  {
    id: "dept-integrations",
    title: "Integrations (Gmail, Quo, Myco, Webhooks)",
    description: "Connected mailboxes, phone webhooks, collective memory, and API keys",
    tier: "company_settings",
    tierLabel: "Company settings",
    departmentId: "integrations",
    departmentLabel: "Integrations",
    keywords: ["integrations", "gmail", "quo", "openphone", "myco", "webhooks", "smtp", "api", "calendar"],
    requiredRole: "company_admin",
  },
  {
    id: "dept-ai-privacy",
    title: "AI & data privacy Routing Room",
    description: "Company AI policy summary, Local Only fail-closed controls, and full Routing Room",
    tier: "company_settings",
    tierLabel: "Company settings",
    departmentId: "ai_privacy",
    departmentLabel: "AI & data privacy",
    keywords: ["ai", "privacy", "routing", "room", "local", "only", "cloud", "ollama", "ferpa", "models", "custom ai buttons"],
    requiredRole: "company_admin",
  },
  {
    id: "dept-automations",
    title: "Automations & safeguards",
    description: "Automation Factory operational limits, quiet hours, Locked AI Prompt Vault, and workflows",
    tier: "company_settings",
    tierLabel: "Company settings",
    departmentId: "automations",
    departmentLabel: "Automations",
    keywords: ["automations", "automation", "safeguards", "workflows", "prompt", "vault", "quiet hours"],
    requiredRole: "company_admin",
  },
  {
    id: "dept-advanced-tools",
    title: "Advanced tools, CRM import & diagnostics",
    description: "Client CRM data importer, revision history, and live system diagnostics",
    tier: "company_settings",
    tierLabel: "Company settings",
    departmentId: "advanced_tools",
    departmentLabel: "Advanced tools",
    keywords: ["advanced", "import", "csv", "honeybook", "diagnostics", "history", "rollback", "subscription"],
    requiredRole: "company_admin",
  },
  // ── My Settings ──
  {
    id: "my-profile",
    title: "My profile & personal signature",
    description: "Personal advocate name, job title, direct phone, and email signature",
    tier: "my_settings",
    tierLabel: "My settings",
    departmentId: "profile_account",
    departmentLabel: "Profile & account",
    keywords: ["my", "profile", "account", "signature", "personal", "title", "direct phone"],
    requiredRole: "any",
  },
  {
    id: "my-security-lock",
    title: "Workspace privacy lock & PIN",
    description: "Screen inactivity timeout and personal 4–8 digit unlock PIN",
    tier: "my_settings",
    tierLabel: "My settings",
    departmentId: "security_lock",
    departmentLabel: "Security & privacy lock",
    keywords: ["pin", "lock", "security", "privacy", "inactivity", "timeout", "screen"],
    requiredRole: "any",
  },
  {
    id: "my-availability",
    title: "My availability & working hours",
    description: "Personal advocate booking hours and time-off preferences",
    tier: "my_settings",
    tierLabel: "My settings",
    departmentId: "availability",
    departmentLabel: "My availability",
    keywords: ["my", "availability", "hours", "schedule", "pto", "time off"],
    requiredRole: "staff",
  },
  {
    id: "my-crofty-workshop",
    title: "Crofty assistant & Workshop preferences",
    description: "Personal Crofty voice, guidance style, and Conveyor vs. Grid workshop default",
    tier: "my_settings",
    tierLabel: "My settings",
    departmentId: "crofty_workshop",
    departmentLabel: "Crofty & workshop",
    keywords: ["crofty", "voice", "assistant", "conveyor", "grid", "workshop", "guidance"],
    requiredRole: "any",
  },
  {
    id: "my-notifications",
    title: "My notification preferences",
    description: "Personal email, SMS, and desktop alert settings",
    tier: "my_settings",
    tierLabel: "My settings",
    departmentId: "notifications",
    departmentLabel: "Notifications",
    keywords: ["notifications", "alerts", "email", "sms", "desktop"],
    requiredRole: "any",
  },
  // ── Platform Admin (Platform Owner Only) ──
  {
    id: "plat-tenants",
    title: "Tenant organizations & white-label overview",
    description: "Inspect registered companies, active AI modes, and isolation state",
    tier: "platform_admin",
    tierLabel: "Platform admin",
    departmentId: "tenant_organizations",
    departmentLabel: "Tenant organizations",
    keywords: ["tenants", "organizations", "companies", "white-label", "platform", "multi-tenant"],
    requiredRole: "platform_owner",
  },
  {
    id: "plat-ai-defaults",
    title: "Platform AI provider defaults & safeguards",
    description: "Platform-wide AI compliance posture and default routing safeguards",
    tier: "platform_admin",
    tierLabel: "Platform admin",
    departmentId: "platform_ai_defaults",
    departmentLabel: "Platform AI safeguards",
    keywords: ["platform", "ai", "providers", "safeguards", "defaults", "global"],
    requiredRole: "platform_owner",
  },
  {
    id: "plat-design-tokens",
    title: "Platform design tokens & Admiralty palette",
    description: "Internal Waypoint Admiralty color system reference (PG-024-TOK)",
    tier: "platform_admin",
    tierLabel: "Platform admin",
    departmentId: "design_tokens",
    departmentLabel: "Design tokens",
    keywords: ["tokens", "color", "palette", "admiralty", "navy", "brass", "design"],
    requiredRole: "platform_owner",
  },
  {
    id: "plat-archived-workspaces",
    title: "Archived workspaces & legacy routes",
    description: "Platform-level retired pages and legacy module archive (PG-030-ARC)",
    tier: "platform_admin",
    tierLabel: "Platform admin",
    departmentId: "archived_workspaces",
    departmentLabel: "Archived workspaces",
    keywords: ["archived", "workspaces", "legacy", "retired", "pages"],
    requiredRole: "platform_owner",
  },
] as const;

const ROLE_WEIGHT: Record<"any" | "staff" | "company_admin" | "platform_owner", number> = {
  any: 0,
  staff: 1,
  company_admin: 2,
  platform_owner: 3,
};

const ACTOR_WEIGHT: Record<"client" | "staff" | "company_admin" | "platform_owner", number> = {
  client: 0,
  staff: 1,
  company_admin: 2,
  platform_owner: 3,
};

function tokenizeQuery(raw: string): string[] {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9()\-/\s]+/g, " ")
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 0 && !STOP_WORDS.has(t));
}

export interface SettingsSearchMatch {
  entry: SettingsSearchEntry;
  score: number;
}

/**
 * Deterministic, zero-AI-credit settings search with synonym expansion and RBAC filtering.
 */
export function searchSettingsCatalog(
  rawQuery: string,
  actorRole: "client" | "staff" | "company_admin" | "platform_owner",
  limit = 8
): SettingsSearchMatch[] {
  const actorRank = ACTOR_WEIGHT[actorRole] ?? 0;
  const accessible = SETTINGS_SEARCH_CATALOG.filter(
    (entry) => ROLE_WEIGHT[entry.requiredRole] <= actorRank
  );

  const trimmed = rawQuery.trim().toLowerCase();
  if (!trimmed) {
    return accessible.slice(0, limit).map((entry) => ({ entry, score: 1 }));
  }

  const tokens = tokenizeQuery(trimmed);
  const queryTerms = tokens.length > 0 ? tokens : [trimmed];

  const scored: SettingsSearchMatch[] = [];

  for (const entry of accessible) {
    const titleLower = entry.title.toLowerCase();
    const descLower = entry.description.toLowerCase();
    const deptLower = entry.departmentLabel.toLowerCase();
    const keywordsLower = entry.keywords.map((k) => k.toLowerCase());

    let score = 0;

    if (titleLower.includes(trimmed)) score += 45;
    if (deptLower.includes(trimmed)) score += 25;
    if (descLower.includes(trimmed)) score += 18;

    for (const term of queryTerms) {
      let termScore = 0;
      if (titleLower.includes(term)) termScore = Math.max(termScore, 24);
      if (keywordsLower.some((k) => k === term)) termScore = Math.max(termScore, 22);
      else if (keywordsLower.some((k) => k.includes(term) || term.includes(k))) {
        termScore = Math.max(termScore, 14);
      }
      if (deptLower.includes(term)) termScore = Math.max(termScore, 12);
      if (descLower.includes(term)) termScore = Math.max(termScore, 10);

      // Expand synonyms deterministically
      const syns = SYNONYM_MAP[term] || [];
      if (termScore === 0 && syns.length > 0) {
        for (const syn of syns) {
          if (
            titleLower.includes(syn) ||
            keywordsLower.some((k) => k.includes(syn)) ||
            deptLower.includes(syn)
          ) {
            termScore = Math.max(termScore, 9);
          }
        }
      }
      score += termScore;
    }

    if (score > 0) {
      scored.push({ entry, score });
    }
  }

  return scored
    .sort((a, b) => b.score - a.score || a.entry.title.localeCompare(b.entry.title))
    .slice(0, limit);
}
