import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Folder,
  FolderOpen,
  Plus,
  ChevronDown,
  ChevronRight,
  Check,
  X,
  Pencil,
  Trash2,
  FolderPlus,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { MediaFolderRecord } from "./mediaLibraryTypes";
import { buildFolderBreadcrumbs } from "./MediaFolderTree";

interface MediaFolderRailProps {
  folders: MediaFolderRecord[];
  selectedFolderId: number | null | "all";
  onSelectFolder: (folderId: number | null | "all") => void;
  onCreateFolder: (name: string, parentFolderId: number | null) => Promise<void> | void;
  onRenameFolder: (folderId: number, name: string) => Promise<void> | void;
  onDeleteFolder: (folderId: number) => Promise<void> | void;
}

interface FlattenedFolder {
  folder: MediaFolderRecord;
  depth: number;
  pathLabel: string;
}

function flattenFolderHierarchy(folders: MediaFolderRecord[]): FlattenedFolder[] {
  const childrenMap = new Map<number | null, MediaFolderRecord[]>();
  for (const f of folders) {
    const key = f.parentFolderId ?? null;
    const arr = childrenMap.get(key) || [];
    arr.push(f);
    childrenMap.set(key, arr);
  }
  Array.from(childrenMap.values()).forEach((arr) =>
    arr.sort((a, b) => a.name.localeCompare(b.name))
  );

  const out: FlattenedFolder[] = [];
  const visit = (parentId: number | null, depth: number, prefix: string) => {
    const kids = childrenMap.get(parentId) || [];
    for (const f of kids) {
      const pathLabel = prefix ? `${prefix} / ${f.name}` : f.name;
      out.push({ folder: f, depth, pathLabel });
      visit(f.id, depth + 1, pathLabel);
    }
  };
  visit(null, 0, "");
  return out;
}

export function MediaFolderRail({
  folders,
  selectedFolderId,
  onSelectFolder,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
}: MediaFolderRailProps) {
  const railRef = useRef<HTMLDivElement | null>(null);
  const [railWidth, setRailWidth] = useState(1100);
  const [creatingOpen, setCreatingOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [createUnderCurrent, setCreateUnderCurrent] = useState(false);
  const [renamingFolder, setRenamingFolder] = useState<MediaFolderRecord | null>(null);
  const [renameValue, setRenameValue] = useState("");

  useEffect(() => {
    const el = railRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect?.width;
      if (w && w > 0) setRailWidth(w);
    });
    ro.observe(el);
    setRailWidth(el.clientWidth || 1100);
    return () => ro.disconnect();
  }, []);

  const topLevelFolders = useMemo(
    () =>
      folders
        .filter((f) => f.parentFolderId === null)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [folders]
  );

  const flattenedFolders = useMemo(() => flattenFolderHierarchy(folders), [folders]);

  const breadcrumbs = useMemo(
    () => buildFolderBreadcrumbs(folders, selectedFolderId),
    [folders, selectedFolderId]
  );

  const childFoldersOfSelected = useMemo(() => {
    if (typeof selectedFolderId !== "number") return [];
    return folders
      .filter((f) => f.parentFolderId === selectedFolderId)
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [folders, selectedFolderId]);

  // Compute how many company folder tabs fit comfortably beside All Media, Unfiled, More Folders, and + New Folder
  const { visibleFolders, overflowFolders } = useMemo(() => {
    const isNarrow = railWidth < 540;
    const fixedWidth = isNarrow ? 260 : 115 + 105 + 145 + 135;
    const available = Math.max(0, railWidth - fixedWidth);
    const maxVisible = isNarrow ? 0 : 8;
    const visible: MediaFolderRecord[] = [];
    const overflow: MediaFolderRecord[] = [];
    let used = 0;

    for (const folder of topLevelFolders) {
      const est = Math.min(200, Math.max(110, folder.name.length * 8.2 + 52));
      if (visible.length < maxVisible && used + est <= available) {
        visible.push(folder);
        used += est + 10;
      } else {
        overflow.push(folder);
      }
    }

    // If a top-level ancestor of the currently selected folder ended up in overflow, show it on desktop
    const activeTopId = breadcrumbs[0]?.id ?? null;
    if (!isNarrow && activeTopId && overflow.some((f) => f.id === activeTopId)) {
      const activeIdx = overflow.findIndex((f) => f.id === activeTopId);
      const [activeFolder] = overflow.splice(activeIdx, 1);
      if (visible.length > 0) {
        const bumped = visible.pop()!;
        overflow.unshift(bumped);
      }
      visible.push(activeFolder);
    }

    return { visibleFolders: visible, overflowFolders: overflow };
  }, [topLevelFolders, railWidth, breadcrumbs]);

  const hasSubfolders = folders.some((f) => f.parentFolderId !== null);
  const showMoreMenu = overflowFolders.length > 0 || hasSubfolders;

  const activePillClass =
    "bg-gradient-to-b from-[#EED28E] via-[#D4AE60] to-[#B68E42] text-[#081322] font-semibold border border-[#FFF1C7]/75 shadow-[0_3px_10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,252,238,0.65)]";
  const inactivePillClass =
    "bg-[#07182E]/90 text-[#F0E7D4] border border-[#2C4868]/85 hover:border-[#C5A059]/70 hover:bg-[#0D2340] shadow-[inset_0_1px_0_rgba(255,255,255,0.05),0_2px_6px_rgba(0,0,0,0.45)]";

  const handleSubmitNewFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newFolderName.trim();
    if (!trimmed) return;
    const parentId =
      createUnderCurrent && typeof selectedFolderId === "number"
        ? selectedFolderId
        : null;
    await onCreateFolder(trimmed, parentId);
    setNewFolderName("");
    setCreatingOpen(false);
    setCreateUnderCurrent(false);
  };

  const handleSubmitRename = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renamingFolder || !renameValue.trim()) return;
    await onRenameFolder(renamingFolder.id, renameValue.trim());
    setRenamingFolder(null);
    setRenameValue("");
  };

  return (
    <div className="space-y-2">
      {/* Main Horizontal Folder Rail */}
      <div
        ref={railRef}
        className="flex flex-wrap items-center gap-2 w-full min-w-0"
        role="tablist"
        aria-label="Company Media Folders"
      >
        <button
          type="button"
          role="tab"
          aria-selected={selectedFolderId === "all"}
          onClick={() => onSelectFolder("all")}
          className={`inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 h-[35px] sm:h-[36px] rounded-[6px] text-xs sm:text-[13px] transition-all cursor-pointer shrink-0 ${
            selectedFolderId === "all" ? activePillClass : inactivePillClass
          }`}
        >
          {selectedFolderId === "all" ? (
            <FolderOpen className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
          ) : (
            <Folder className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#DFBE77] shrink-0" />
          )}
          <span>All Media</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={selectedFolderId === null}
          onClick={() => onSelectFolder(null)}
          className={`inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 h-[35px] sm:h-[36px] rounded-[6px] text-xs sm:text-[13px] transition-all cursor-pointer shrink-0 ${
            selectedFolderId === null ? activePillClass : inactivePillClass
          }`}
        >
          <Folder
            className={`w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 ${
              selectedFolderId === null ? "text-[#081322]" : "text-[#C6B697]"
            }`}
          />
          <span>Unfiled</span>
        </button>

        {visibleFolders.map((folder) => {
          const isSelected =
            selectedFolderId === folder.id || breadcrumbs[0]?.id === folder.id;
          return (
            <button
              key={folder.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => onSelectFolder(folder.id)}
              className={`inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 h-[35px] sm:h-[36px] rounded-[6px] text-xs sm:text-[13px] transition-all cursor-pointer max-w-[195px] ${
                isSelected ? activePillClass : inactivePillClass
              }`}
              title={folder.name}
            >
              {isSelected ? (
                <FolderOpen className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              ) : (
                <Folder className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#C6B697] shrink-0" />
              )}
              <span className="truncate">{folder.name}</span>
            </button>
          );
        })}

        {showMoreMenu && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                data-testid="more-folders-trigger"
                className={`inline-flex items-center gap-1.5 px-3 h-[35px] sm:h-[36px] rounded-[6px] text-xs sm:text-[13px] transition-all cursor-pointer shrink-0 ${inactivePillClass}`}
              >
                <span>
                  More Folders
                  {overflowFolders.length > 0 ? ` (${overflowFolders.length})` : ""}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-[#DFBE77]" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="start"
              className="w-72 bg-[#061529] border border-[#C5A059]/45 text-[#F4ECE0] shadow-[0_18px_40px_rgba(0,0,0,0.85)]"
            >
              <div className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#DFBE77]">
                All Company Folders
              </div>
              <DropdownMenuSeparator className="bg-[#233B57]" />
              <div className="max-h-64 overflow-y-auto py-1">
                {flattenedFolders.map(({ folder, depth }) => {
                  const active = selectedFolderId === folder.id;
                  return (
                    <div
                      key={folder.id}
                      className={`group flex items-center justify-between gap-1 px-2 py-1.5 rounded mx-1 text-xs cursor-pointer ${
                        active
                          ? "bg-[#153154] text-[#FFE59C] font-semibold"
                          : "text-[#EAE2CF] hover:bg-[#0D2340]"
                      }`}
                      style={{ paddingLeft: `${10 + depth * 14}px` }}
                      onClick={() => onSelectFolder(folder.id)}
                    >
                      <span className="flex items-center gap-1.5 min-w-0">
                        <Folder className="w-3.5 h-3.5 text-[#DFBE77] shrink-0" />
                        <span className="truncate">{folder.name}</span>
                      </span>
                      <span
                        className="flex items-center gap-0.5 opacity-75 group-hover:opacity-100 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          title="New subfolder"
                          onClick={() => {
                            onSelectFolder(folder.id);
                            setCreateUnderCurrent(true);
                            setCreatingOpen(true);
                          }}
                          className="p-1 rounded hover:bg-[#000820] text-[#DFBE77]"
                        >
                          <FolderPlus className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          title="Rename folder"
                          onClick={() => {
                            setRenamingFolder(folder);
                            setRenameValue(folder.name);
                          }}
                          className="p-1 rounded hover:bg-[#000820] text-[#DFBE77]"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          title="Delete folder"
                          onClick={() => onDeleteFolder(folder.id)}
                          className="p-1 rounded hover:bg-[#000820] text-rose-300"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </span>
                    </div>
                  );
                })}
              </div>
              {flattenedFolders.length === 0 && (
                <DropdownMenuItem disabled className="text-xs text-[#A89B82]">
                  No folders created yet
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}

        <div className="hidden sm:block h-5 w-px bg-[#C5A059]/25 mx-0.5" aria-hidden="true" />

        <button
          type="button"
          onClick={() => {
            setCreateUnderCurrent(typeof selectedFolderId === "number");
            setCreatingOpen((v) => !v);
            setNewFolderName("");
          }}
          className={`inline-flex items-center gap-1.5 px-3 h-[35px] sm:h-[36px] rounded-[6px] text-xs sm:text-[13px] transition-all cursor-pointer shrink-0 ${inactivePillClass}`}
        >
          <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#DFBE77]" />
          <span>New Folder</span>
        </button>
      </div>

      {/* Subfolder / Active Folder Breadcrumb Bar when inside a specific folder */}
      {typeof selectedFolderId === "number" && breadcrumbs.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-[6px] bg-[#000820]/75 border border-[#233B57]/70 text-xs">
          <div className="flex flex-wrap items-center gap-1.5 text-[#C6B697]">
            <button
              type="button"
              onClick={() => onSelectFolder("all")}
              className="hover:text-[#FFE394] transition-colors cursor-pointer"
            >
              All Media
            </button>
            {breadcrumbs.map((crumb, idx) => (
              <React.Fragment key={crumb.id}>
                <ChevronRight className="w-3.5 h-3.5 text-[#C5A059]/60" />
                <button
                  type="button"
                  onClick={() => onSelectFolder(crumb.id)}
                  className={`cursor-pointer ${
                    idx === breadcrumbs.length - 1
                      ? "text-[#F7EED8] font-semibold"
                      : "hover:text-[#FFE394]"
                  }`}
                >
                  {crumb.name}
                </button>
              </React.Fragment>
            ))}

            {childFoldersOfSelected.length > 0 && (
              <>
                <span className="text-[#C5A059]/35 mx-1">|</span>
                <span className="text-[11px] text-[#A89B82]">Subfolders:</span>
                {childFoldersOfSelected.map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => onSelectFolder(sub.id)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#0C213B] border border-[#2C4868] text-[#F0E7D4] hover:border-[#DFBE77] text-[11px] cursor-pointer"
                  >
                    <Folder className="w-3 h-3 text-[#DFBE77]" />
                    {sub.name}
                  </button>
                ))}
              </>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setCreateUnderCurrent(true);
                setCreatingOpen(true);
                setNewFolderName("");
              }}
              className="inline-flex items-center gap-1 text-[11px] text-[#DFBE77] hover:text-[#FFF3CD] cursor-pointer"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              Subfolder
            </button>
            <button
              type="button"
              onClick={() => {
                const cur = breadcrumbs[breadcrumbs.length - 1];
                if (cur) {
                  setRenamingFolder(cur);
                  setRenameValue(cur.name);
                }
              }}
              className="inline-flex items-center gap-1 text-[11px] text-[#C6B697] hover:text-[#FFF3CD] cursor-pointer"
            >
              <Pencil className="w-3 h-3" />
              Rename
            </button>
            <button
              type="button"
              onClick={() => {
                const cur = breadcrumbs[breadcrumbs.length - 1];
                if (cur) void onDeleteFolder(cur.id);
              }}
              className="inline-flex items-center gap-1 text-[11px] text-rose-300/80 hover:text-rose-200 cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              Delete
            </button>
          </div>
        </div>
      )}

      {/* Inline Create Folder Bar */}
      {creatingOpen && (
        <form
          onSubmit={handleSubmitNewFolder}
          className="flex flex-wrap items-center gap-2 px-3.5 py-2.5 rounded-[7px] bg-[#000820] border border-[#C5A059]/60 shadow-[0_6px_18px_rgba(0,0,0,0.65)]"
        >
          <FolderPlus className="w-4 h-4 text-[#DFBE77] shrink-0" />
          <input
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            placeholder={
              createUnderCurrent && breadcrumbs.length > 0
                ? `New subfolder inside "${breadcrumbs[breadcrumbs.length - 1].name}"...`
                : "New folder name (e.g. Email Banners, Agreement Covers)..."
            }
            autoFocus
            className="flex-1 min-w-[200px] bg-[#07182E] border border-[#2C4868] focus:border-[#DFBE77] rounded-[5px] px-3 py-1.5 text-xs text-[#F7EED8] placeholder:text-[#9AA8BA] outline-none"
          />
          {typeof selectedFolderId === "number" && breadcrumbs.length > 0 && (
            <label className="inline-flex items-center gap-1.5 text-[11px] text-[#D7CBB2] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={createUnderCurrent}
                onChange={(e) => setCreateUnderCurrent(e.target.checked)}
                className="rounded border-[#C5A059]"
              />
              <span>Inside &ldquo;{breadcrumbs[breadcrumbs.length - 1].name}&rdquo;</span>
            </label>
          )}
          <button
            type="submit"
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[5px] text-xs font-semibold bg-gradient-to-b from-[#EED28E] via-[#D4AE60] to-[#B68E42] text-[#081322] cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            Create
          </button>
          <button
            type="button"
            onClick={() => setCreatingOpen(false)}
            className="p-1.5 rounded text-[#C6B697] hover:text-white cursor-pointer"
            aria-label="Cancel folder creation"
          >
            <X className="w-4 h-4" />
          </button>
        </form>
      )}

      {/* Inline Rename Folder Bar */}
      {renamingFolder && (
        <form
          onSubmit={handleSubmitRename}
          className="flex flex-wrap items-center gap-2 px-3.5 py-2 rounded-[7px] bg-[#000820] border border-[#C5A059]/60"
        >
          <span className="text-xs font-medium text-[#DFBE77]">Rename folder:</span>
          <input
            value={renameValue}
            onChange={(e) => setRenameValue(e.target.value)}
            autoFocus
            className="flex-1 min-w-[180px] bg-[#07182E] border border-[#C5A059] rounded-[5px] px-2.5 py-1 text-xs text-[#F7EED8] outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 px-3 py-1 rounded-[5px] text-xs font-semibold bg-gradient-to-b from-[#EED28E] to-[#B68E42] text-[#081322] cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            Save
          </button>
          <button
            type="button"
            onClick={() => setRenamingFolder(null)}
            className="p-1 rounded text-[#C6B697] hover:text-white cursor-pointer"
            aria-label="Cancel folder rename"
          >
            <X className="w-4 h-4" />
          </button>
        </form>
      )}
    </div>
  );
}
