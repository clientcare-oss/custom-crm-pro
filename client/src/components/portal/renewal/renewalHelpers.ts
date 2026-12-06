import type React from "react";
import { Ban, Folder, Scale, ShieldCheck, Wrench } from "lucide-react";
import VaultSafeIcon from "@/components/ui/VaultSafeIcon";

export type TransitionDirective =
  | "vault-only"
  | "tools-suite"
  | "renew-55"
  | "renew-100"
  | "no-plan";

export interface TransitionOption {
  id: TransitionDirective;
  title: string;
  subtitle: string;
  badge: string;
  price: string;
  cadence: string;
  icon: React.ComponentType<{ className?: string }>;
  highlights: string[];
  recommendedFor: string;
}

export const RENEWAL_WINDOW_DAYS = 60;
export const RENEWAL_SCALE_TICK_COUNT = 25;

export const RENEWAL_COPY = {
  title: "Plan Renewal",
  subtitle: "Choose how you’d like to continue.",
  windowCaption: "60-day renewal window",
  coverHeadingLine1: "Keep your records",
  coverHeadingLine2: "and tools",
  coverBody:
    "Tools Access lets you keep using your Document Vault and essential tools after advocacy services end.",
  coverCtaLabel: "Review renewal options",
  accessCardHeadingLine1: "Your current",
  accessCardHeadingLine2: "access",
  accessEndLabel: "Advocacy plan ends",
  accessVaultLabel: "Document Vault",
} as const;

export function isValidTransitionDirective(value: string | null): value is TransitionDirective {
  return (
    value === "vault-only" ||
    value === "tools-suite" ||
    value === "renew-55" ||
    value === "renew-100" ||
    value === "no-plan"
  );
}

/**
 * Computes the horizontal percentage (0–100) for the brass chronometer indicator knob
 * along the 60-day renewal ruler. Clamped cleanly within [4, 96] when active so the
 * brass medallion stays visually crisp between the two gold end-ticks.
 */
export function computeRenewalGaugePercent(
  daysRemaining: number,
  windowDays: number = RENEWAL_WINDOW_DAYS
): number {
  if (!Number.isFinite(daysRemaining) || windowDays <= 0) return 0;
  const ratio = Math.max(0, Math.min(1, daysRemaining / windowDays));
  return Math.round(ratio * 100);
}

export function formatDaysLeftLabel(daysRemaining: number): string {
  const safeDays = Number.isFinite(daysRemaining) ? Math.max(0, Math.round(daysRemaining)) : 0;
  return `${safeDays} ${safeDays === 1 ? "day" : "days"} left`;
}

export function formatStoredRecordsLabel(count: number): string {
  const safeCount = Number.isFinite(count) ? Math.max(0, Math.round(count)) : 0;
  return `${safeCount} stored ${safeCount === 1 ? "record" : "records"}`;
}

export function buildTransitionOptions(expirationDate: string): Record<TransitionDirective, TransitionOption> {
  return {
    "renew-100": {
      id: "renew-100",
      title: "Full Meeting Representation",
      subtitle: "Live Advocate Attendance at All School Conferences & Dispute Defense",
      badge: "Comprehensive · $100/mo",
      price: "$100.00",
      cadence: "/ month per student",
      icon: Scale,
      highlights: [
        "Full access to all Waypoint tools & Case Compass portfolio",
        "Live advocate attendance & co-chairing at all IEP, 504 & MDR school conferences",
        "Direct priority messaging & strategic advisory with Waypoint Advocates",
        "Pre-meeting parent strategy agendas & talking point roadmaps delivered 48h prior",
        "Priority rapid document turnarounds (PWNs, evaluation requests, dissents)",
        "Uninterrupted advocacy continuity with zero gap in student defense",
      ],
      recommendedFor:
        "Families with active disputes, upcoming annual reviews, grade transitions, or complex clinical needs.",
    },
    "renew-55": {
      id: "renew-55",
      title: "Essential IEP Advisory",
      subtitle: "Ongoing Special Education Advisory & Document Review Checks",
      badge: "Advisory · $55/mo",
      price: "$55.00",
      cadence: "/ month per student",
      icon: ShieldCheck,
      highlights: [
        "Full access to Document Vault and all Advocacy Tools & AI Utilities",
        "Advocate meeting attendance & special education advisory included",
        "Unlimited IEP & 504 document audits, draft review checks, and amendment analyses",
        "Quarterly IEP goal progress audit & school compliance monitoring",
        "Direct strategic advisory with Waypoint Advocates",
        "Parent meeting prep briefs and customized strategy roadmaps",
      ],
      recommendedFor:
        "Families wanting ongoing advocate guidance, draft audits, and goal monitoring between school meetings.",
    },
    "tools-suite": {
      id: "tools-suite",
      title: "Tools & AI Suite",
      subtitle: "Full Access to Document Vault & All Self-Service AI Utilities",
      badge: "Tools Access · $35/mo",
      price: "$35.00",
      cadence: "/ month per student",
      icon: Wrench,
      highlights: [
        "Document Vault with all existing historical records preserved",
        "Upload new records, report cards, and provider evaluations anytime",
        "Scan documents directly from phone or device camera",
        "Past reports and verified audit trail retention",
        "Instant downloads & encrypted complete ZIP archive exports",
        "Selected self-service tools (IEP Comparator, Worksheet Studio, First Mate AI)",
      ],
      recommendedFor:
        "Parents wanting self-directed advocacy backed by Waypoint’s professional software & AI tools.",
    },
    "vault-only": {
      id: "vault-only",
      title: "Document Vault Only",
      subtitle: "Permanent Zero-Trust Storage & Unlimited Downloads",
      badge: "Vault Continuity · $15/mo",
      price: "$15.00",
      cadence: "/ month per student",
      icon: VaultSafeIcon,
      highlights: [
        "Permanent zero-trust encrypted storage for all student records",
        "Continued parent upload capabilities for new school documents",
        "Full download portability & export anytime without limits",
        "Waypoint verified provenance audit tags remain sealed and protected",
        "Preserves your family’s records without a monthly advocacy retainer",
      ],
      recommendedFor:
        "Families who have reached stable accommodations and want permanent encrypted records preservation.",
    },
    "no-plan": {
      id: "no-plan",
      title: "No Plan Selected",
      subtitle: "If you do nothing, access will conclude on the term date.",
      badge: "Access Expires",
      price: "$0.00",
      cadence: "access ends",
      icon: Ban,
      highlights: [
        `Advocacy services end on ${expirationDate}`,
        "Access to your Document Vault and tools may expire",
        "You may not be able to view, download, or upload new records",
        "To keep your records and tools, choose a continuation option before your plan ends",
      ],
      recommendedFor:
        "Families voluntarily discontinuing all special education services and records storage.",
    },
  };
}

export const RENEWAL_CHOICE_ICONS = {
  advocate: "/assets/portal-renewal/renewal-icon-advocate.png",
  vault: "/assets/portal-renewal/renewal-icon-vault.png",
  end: "/assets/portal-renewal/renewal-icon-end.png",
} as const;

export const ADVOCACY_TIER_POINTS: Record<"renew-100" | "renew-55", readonly string[]> = {
  "renew-100": [
    "Your advocate attends IEP and 504 meetings with you",
    "Direct messaging and meeting prep whenever you need help",
    "Full Document Vault and all Waypoint tools included",
  ],
  "renew-55": [
    "Ongoing advocate advice and IEP document reviews",
    "Help preparing for school meetings and reviewing drafts",
    "Full Document Vault and all Waypoint tools included",
  ],
};

export const TOOLS_TIER_POINTS: Record<"tools-suite" | "vault-only", readonly string[]> = {
  "tools-suite": [
    "Keep every stored IEP, evaluation, and school record safe",
    "Upload, scan, and download documents anytime",
    "Includes Waypoint Scan and IEP Compare tools",
  ],
  "vault-only": [
    "Keep every stored IEP, evaluation, and school record safe",
    "Upload new files and download copies anytime",
    "Simple record storage with no advocacy retainer",
  ],
};

export const TOOLS_ACCESS_HIGHLIGHTS = TOOLS_TIER_POINTS["tools-suite"];
export const ADVOCACY_RENEWAL_HIGHLIGHTS = ADVOCACY_TIER_POINTS["renew-100"];

export const RENEWAL_FALLBACK_ICON = Folder;
