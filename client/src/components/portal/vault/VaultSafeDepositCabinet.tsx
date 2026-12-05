import React from "react";
import { ArrowRight } from "lucide-react";
import type { VaultWorkspace } from "@/components/portal/PortalDocumentVaultTab";

interface VaultSafeDepositCabinetProps {
  workspaces: VaultWorkspace[];
  showAllDrawers: boolean;
  onToggleShowAll: () => void;
  onOpenFolder: (workspace: VaultWorkspace) => void;
}

const DRAWER_DISPLAY_TITLES: Record<string, string> = {
  "ieps-504s": "IEPs & 504 Plans",
  evaluations: "Evaluations",
  "school-records": "School Records",
  communication: "Meeting Documents",
  "medical-therapy": "Medical & Therapy",
  "behavior-fba": "Behavior / FBA / BIP",
  "progress-reports": "Progress Reports",
  "data-work-samples": "Data & Work Samples",
};

export function VaultSafeDepositCabinet({
  workspaces,
  showAllDrawers,
  onToggleShowAll,
  onOpenFolder,
}: VaultSafeDepositCabinetProps) {
  const visibleDrawers = showAllDrawers ? workspaces : workspaces.slice(0, 4);

  return (
    <section className="space-y-3.5" data-testid="vault-safe-deposit-section">
      {/* Header Row: "Document folders" | "View all folders →" */}
      <div className="flex items-baseline justify-between gap-4 flex-wrap px-0.5">
        <h2
          className="text-[26px] sm:text-[30px] font-bold text-[#F7F4EC] tracking-[0.005em] leading-none drop-shadow-[0_2px_10px_rgba(0,0,0,0.82)]"
          style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
        >
          Document folders
        </h2>

        <button
          type="button"
          data-testid="vault-view-all-folders-btn"
          onClick={onToggleShowAll}
          className="inline-flex items-center gap-1.5 text-[14px] sm:text-[15px] font-medium text-[#E4ECF8] hover:text-[#F4D284] transition-colors cursor-pointer group"
        >
          <span className="underline underline-offset-4 decoration-[#B9CBE3]/65 group-hover:decoration-[#F4D284]">
            {showAllDrawers ? "Show core folders" : "View all folders"}
          </span>
          <ArrowRight className="w-4 h-4 text-[#DCE7F6] group-hover:text-[#F4D284] group-hover:translate-x-0.5 transition-all" />
        </button>
      </div>

      {/* Machined Navy-Steel Safe Deposit Cabinet Framing 2-Column Vault Drawers */}
      <div className="adm-vault-cabinet" data-testid="vault-safe-deposit-cabinet">
        <div className="adm-vault-cabinet-grid">
          {visibleDrawers.map((folder) => {
            const plaqueTitle = DRAWER_DISPLAY_TITLES[folder.id] || folder.name;
            const fileCountLabel = `${folder.fileCount} ${folder.fileCount === 1 ? "document" : "documents"}`;
            return (
              <button
                key={folder.id}
                type="button"
                data-testid={`vault-drawer-${folder.id}`}
                onClick={() => onOpenFolder(folder)}
                aria-label={`${plaqueTitle} (${fileCountLabel})`}
                title={`${plaqueTitle} (${fileCountLabel}) — ${folder.description}`}
                className="adm-vault-drawer group"
              >
                {/* Riveted Satin Antique-Brass Nameplate Plaque (2 centered side rivets) */}
                <span className="adm-vault-nameplate">
                  <span aria-hidden="true" className="adm-vault-rivet adm-vault-rivet-left" />
                  <span aria-hidden="true" className="adm-vault-rivet adm-vault-rivet-right" />
                  <span className="adm-vault-nameplate-label">{plaqueTitle}</span>
                </span>

                {/* Recessed Machined Antique-Brass Finger-Pull Handle */}
                <span aria-hidden="true" className="adm-vault-handle">
                  <span className="adm-vault-handle-recess block" />
                </span>
              </button>
            );
          })}

          {/* Keep 2-column steel cabinet symmetrical when expanded to an odd drawer count */}
          {visibleDrawers.length % 2 === 1 && (
            <div aria-hidden="true" className="adm-vault-drawer adm-vault-drawer-reserve" />
          )}
        </div>
      </div>
    </section>
  );
}
