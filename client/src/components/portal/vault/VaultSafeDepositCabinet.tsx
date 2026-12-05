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
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {visibleDrawers.map((folder) => {
            const plaqueTitle = DRAWER_DISPLAY_TITLES[folder.id] || folder.name;
            return (
              <button
                key={folder.id}
                type="button"
                data-testid={`vault-drawer-${folder.id}`}
                onClick={() => onOpenFolder(folder)}
                title={`${plaqueTitle} (${folder.fileCount} ${folder.fileCount === 1 ? "document" : "documents"}) — ${folder.description}`}
                className="adm-vault-drawer group"
              >
                {/* Riveted Brushed-Brass Nameplate Plaque */}
                <span className="adm-vault-nameplate">
                  <span aria-hidden="true" className="adm-vault-rivet top-[5px] left-[5px]" />
                  <span aria-hidden="true" className="adm-vault-rivet top-[5px] right-[5px]" />
                  <span aria-hidden="true" className="adm-vault-rivet bottom-[5px] left-[5px]" />
                  <span aria-hidden="true" className="adm-vault-rivet bottom-[5px] right-[5px]" />
                  <span className="truncate">{plaqueTitle}</span>
                </span>

                {/* Right Side: Subtle Count Whisper on Hover + Machined Brushed-Brass Pull Handle */}
                <span className="flex items-center gap-3 shrink-0">
                  <span className="hidden sm:inline-block text-[11px] font-mono text-[#9CB4D4]/75 group-hover:text-[#F0CF82] transition-colors tabular-nums">
                    {folder.fileCount} {folder.fileCount === 1 ? "file" : "files"}
                  </span>
                  <span aria-hidden="true" className="adm-vault-handle">
                    <span className="adm-vault-handle-recess block" />
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
