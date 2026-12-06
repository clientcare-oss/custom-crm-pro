export interface ExploreModuleSummary {
  id: string;
  name: string;
  tourTitle?: string;
  tourDescription?: string;
}

export const EXPLORE_HERO_BG = "/assets/portal-explore/explore-compass-hero-bg.jpg";
export const EXPLORE_SCALE_TICK_COUNT = 25;

export const EXPLORE_MODULE_ICONS: Record<string, string> = {
  compass: "/assets/portal-renewal/renewal-icon-advocate.png",
  "explore-portal": "/assets/portal-renewal/renewal-icon-advocate.png",
  communication: "/assets/portal-communication/comm-icon-portal-message.png",
  tasks: "/assets/portal-explore/explore-icon-tasks.png",
  "smart-docs": "/assets/portal-renewal/renewal-icon-vault.png",
  files: "/assets/portal-explore/explore-icon-action-center.png",
  "parking-lot": "/assets/portal-explore/explore-icon-parking-lot.png",
  tools: "/assets/portal-tools/tools-icon-waypoint-scan.png",
};

export function resolveExploreModuleIcon(moduleId: string): string {
  return EXPLORE_MODULE_ICONS[moduleId] || "/assets/portal-renewal/renewal-icon-advocate.png";
}

export function computeExplorationProgress(
  exploredModuleIds: string[],
  totalCount: number
): {
  exploredCount: number;
  safeTotal: number;
  percent: number;
  knobPercent: number;
  isAllComplete: boolean;
} {
  const safeTotal = Number.isFinite(totalCount) && totalCount > 0 ? Math.round(totalCount) : 1;
  const uniqueExplored = new Set(exploredModuleIds || []).size;
  const exploredCount = Math.min(safeTotal, Math.max(0, uniqueExplored));
  const percent = Math.round((exploredCount / safeTotal) * 100);
  const knobPercent = Math.max(4, Math.min(96, percent));
  return {
    exploredCount,
    safeTotal,
    percent,
    knobPercent,
    isAllComplete: exploredCount >= safeTotal,
  };
}

export function findNextUnexploredModule<T extends ExploreModuleSummary>(
  modules: T[],
  exploredModuleIds: string[]
): T | null {
  const visited = new Set(exploredModuleIds || []);
  return modules.find((m) => m.id !== "explore-portal" && !visited.has(m.id)) || null;
}

export function formatExploredCountLabel(exploredCount: number, totalCount: number): string {
  const safeExplored = Math.max(0, Math.round(exploredCount));
  const safeTotal = Math.max(1, Math.round(totalCount));
  return `${safeExplored} of ${safeTotal} areas visited`;
}
