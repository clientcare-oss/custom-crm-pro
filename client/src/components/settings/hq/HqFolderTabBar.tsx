import React from "react";
import { cn } from "@/lib/utils";

export interface HqFolderTabOption {
  id: string;
  label: string;
  badgeCount?: number;
}

interface HqFolderTabBarProps {
  tabs: readonly HqFolderTabOption[];
  activeTabId: string;
  onSelectTab: (tabId: string) => void;
  ariaLabel?: string;
}

/**
 * Physical overlapping file-folder tabs that weld seamlessly into the illuminated
 * ivory paperwork sheet below inside the brass-framed Executive Office folder.
 */
export function HqFolderTabBar({
  tabs,
  activeTabId,
  onSelectTab,
  ariaLabel = "Folder sections",
}: HqFolderTabBarProps) {
  return (
    <div className="hq-tab-bar" role="tablist" aria-label={ariaLabel}>
      {tabs.map((tab) => {
        const isActive = tab.id === activeTabId;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            data-testid={`hq-folder-tab-${tab.id}`}
            onClick={() => onSelectTab(tab.id)}
            className={cn("hq-folder-tab", isActive && "is-active")}
          >
            <span>{tab.label}</span>
            {typeof tab.badgeCount === "number" && tab.badgeCount > 0 && (
              <span
                className={cn(
                  "ml-1.5 inline-flex items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-sans font-bold",
                  isActive
                    ? "bg-[#9e772d]/20 text-[#5b3e0d]"
                    : "bg-[#c5a059]/25 text-[#f3dc9d]"
                )}
              >
                {tab.badgeCount}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
