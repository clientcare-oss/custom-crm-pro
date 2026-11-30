import React from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ListChecks, Trash2, X, CheckSquare } from "lucide-react";

interface BulkTaskActionBarProps {
  totalSelected: number;
  totalVisible: number;
  allSelected: boolean;
  onSelectAll: () => void;
  onDeselectAll: () => void;
  onOpenDeleteDialog: () => void;
  onExitSelectMode: () => void;
  isDeleting?: boolean;
}

export function BulkTaskActionBar({
  totalSelected,
  totalVisible,
  allSelected,
  onSelectAll,
  onDeselectAll,
  onOpenDeleteDialog,
  onExitSelectMode,
  isDeleting = false,
}: BulkTaskActionBarProps) {
  return (
    <div className="sticky top-3 z-30 mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#c5a059]/55 bg-[#040d24]/95 p-3.5 shadow-[0_14px_32px_rgba(0,0,0,0.78)] backdrop-blur-md transition-all">
      <div className="flex items-center gap-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#c5a059]/45 bg-[#0a1836] text-[#e2c27e] shadow-sm">
          <ListChecks className="h-5 w-5" />
        </span>
        <div>
          <div className="flex items-center gap-2">
            <span className="font-serif text-sm font-bold text-[#f5eedb]">
              {totalSelected} task{totalSelected === 1 ? "" : "s"} selected
            </span>
            <Badge
              variant="outline"
              className="text-xs border-[#9a7b46]/45 bg-[#02091b] text-[#d6c9ae] font-normal"
            >
              {totalVisible} total in view
            </Badge>
          </div>
          <p className="text-xs text-[#9ca7bf]">
            Check or uncheck rows to include in bulk deletion.
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        <Button
          variant="outline"
          size="sm"
          onClick={allSelected ? onDeselectAll : onSelectAll}
          className="text-xs h-8 gap-1.5 border-[#9a7b46]/55 bg-[#030b20] text-[#f0e6d0] hover:bg-[#0b1836] hover:text-white"
        >
          <CheckSquare className="h-3.5 w-3.5 text-[#d8b467]" />
          {allSelected ? "Deselect All" : `Select All (${totalVisible})`}
        </Button>

        {totalSelected > 0 && (
          <Button
            variant="ghost"
            size="sm"
            onClick={onDeselectAll}
            className="text-xs h-8 text-[#b7c2d9] hover:text-white hover:bg-[#0a1836]"
          >
            Clear Selection
          </Button>
        )}

        <Button
          variant="destructive"
          size="sm"
          disabled={totalSelected === 0 || isDeleting}
          onClick={onOpenDeleteDialog}
          className="text-xs h-8 gap-1.5 shadow-sm font-semibold"
        >
          <Trash2 className="h-3.5 w-3.5" />
          Delete Selected ({totalSelected})
        </Button>

        <Button
          variant="outline"
          size="sm"
          onClick={onExitSelectMode}
          className="text-xs h-8 gap-1 border-[#9a7b46]/55 bg-[#030b20] text-[#f0e6d0] hover:bg-[#0b1836] hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
          Done
        </Button>
      </div>
    </div>
  );
}
