export interface PortalToolItem {
  id: "waypoint-scan" | "waypoint-compare" | "waypoint-vault" | "waypoint-briefing";
  title: string;
  description: string;
  ctaLabel: string;
  iconSrc?: string;
  pageId: string;
  featuredInPrimaryRow: boolean;
}

export const TOOLS_COPY = {
  title: "Tools",
  heroAppTitle: "Waypoint Scan",
  heroAppSubtitle: "Scan, sign, and send documents.",
  heroCtaLabel: "Open Scanner",
  browseHeading: "Browse apps",
  moreAppsHeading: "More portal apps",
} as const;

export function extractStudentFirstName(studentName: string | undefined | null): string {
  const cleaned = (studentName || "").trim();
  if (!cleaned) return "your student";
  const firstToken = cleaned.split(/\s+/)[0];
  return firstToken || "your student";
}

export function formatToolsSubtitle(studentName: string | undefined | null): string {
  const first = extractStudentFirstName(studentName);
  return `Choose an app for ${first}.`;
}

export function buildPrimaryPortalTools(): PortalToolItem[] {
  return [
    {
      id: "waypoint-scan",
      title: "Waypoint Scan",
      description: "Scan and sign documents.",
      ctaLabel: "Open",
      iconSrc: "/assets/portal-tools/tools-icon-waypoint-scan.png",
      pageId: "PG-023-SCAN",
      featuredInPrimaryRow: true,
    },
    {
      id: "waypoint-compare",
      title: "Waypoint Compare",
      description: "Compare two IEPs or 504 plans.",
      ctaLabel: "View",
      iconSrc: "/assets/portal-tools/tools-icon-waypoint-compare.png",
      pageId: "PG-010-IEP",
      featuredInPrimaryRow: true,
    },
  ];
}

export function buildSecondaryPortalTools(studentName: string | undefined | null): PortalToolItem[] {
  const first = extractStudentFirstName(studentName);
  return [
    {
      id: "waypoint-vault",
      title: "Document Vault",
      description: `Encrypted storage for ${first}’s IEPs, evaluations, and notices.`,
      ctaLabel: "Open",
      pageId: "PG-023-VAULT",
      featuredInPrimaryRow: false,
    },
    {
      id: "waypoint-briefing",
      title: "Meeting Prep",
      description: "Upcoming conferences, agendas, and parent checklists.",
      ctaLabel: "View",
      pageId: "PG-023-PREP",
      featuredInPrimaryRow: false,
    },
  ];
}

export function resolveCompareTargetPath(
  contactId: number,
  hasBothVersions: boolean
): { mode: "comparator" | "vault"; path: string } {
  if (hasBothVersions) {
    return {
      mode: "comparator",
      path: `/tools/iep-comparator?contactId=${contactId}`,
    };
  }
  return {
    mode: "vault",
    path: "/portal?tab=smart-docs",
  };
}
