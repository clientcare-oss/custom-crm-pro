import React, { useMemo, useState } from "react";
import {
  ChevronRight,
  ChevronDown,
  Folder,
  FolderOpen,
  FolderPlus,
  Pencil,
  Trash2,
  Layers,
  Check,
  X,
} from "lucide-react";
import type { MediaFolderRecord } from "./mediaLibraryTypes";

interface MediaFolderTreeProps {
  folders: MediaFolderRecord[];
  selectedFolderId: number | null | "all";
  onSelectFolder: (folderId: number | null | "all") => void;
  onCreateFolder: (name: string, parentId: number | null) => Promise<void> | void;
  onRenameFolder?: (folderId: number, name: string) => Promise<void> | void;
  onDeleteFolder?: (folderId: number) => Promise<void> | void;
  compact?: boolean;
}

export function buildFolderBreadcrumbs(
  folders: MediaFolderRecord[],
  selectedFolderId: number | null | "all"
): MediaFolderRecord[] {
  if (selectedFolderId === "all" || selectedFolderId === null) return [];
  const byId = new Map(folders.map((f) => [f.id, f]));
  const chain: MediaFolderRecord[] = [];
  let current = byId.get(selectedFolderId);
  const visited = new Set<number>();
  while (current && !visited.has(current.id)) {
    visited.add(current.id);
    chain.unshift(current);
    current = current.parentFolderId ? byId.get(current.parentFolderId) : undefined;
  }
  return chain;
}

export function MediaFolderTree({
  folders,
  selectedFolderId,
  onSelectFolder,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
  compact = false,
}: MediaFolderTreeProps) {
  const [expandedIds, setExpandedIds] = useState<Set<number>>(() => new Set());
  const [creatingParentId, setCreatingParentId] = useState<number | null | undefined>(undefined);
  const [newFolderName, setNewFolderName] = useState("");
  const [renamingId, setRenamingId] = useState<number | null>(null);
  const [renameValue, setRenameValue] = useState("");

  const childrenByParent = useMemo(() => {
    const map = new Map<number | null, MediaFolderRecord[]>();
    for (const f of folders) {
      const key = f.parentFolderId ?? null;
      const list = map.get(key) || [];
      list.push(f);
      map.set(key, list);
    }
    Array.from(map.values()).forEach((list) => {
      list.sort((a, b) => a.name.localeCompare(b.name));
    });
    return map;
  }, [folders]);

  const toggleExpand = (id: number) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSubmitCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newFolderName.trim();
    if (!trimmed || creatingParentId === undefined) return;
    await onCreateFolder(trimmed, creatingParentId);
    if (creatingParentId !== null) {
      setExpandedIds((prev) => new Set(prev).add(creatingParentId));
    }
    setNewFolderName("");
    setCreatingParentId(undefined);
  };

  const handleSubmitRename = async (e: React.FormEvent, folderId: number) => {
    e.preventDefault();
    const trimmed = renameValue.trim();
    if (!trimmed || !onRenameFolder) return;
    await onRenameFolder(folderId, trimmed);
    setRenamingId(null);
    setRenameValue("");
  };

  const renderNode = (folder: MediaFolderRecord, depth: number) => {
    const kids = childrenByParent.get(folder.id) || [];
    const isSelected = selectedFolderId === folder.id;
    const isExpanded = expandedIds.has(folder.id) || kids.some((k) => k.id === selectedFolderId);

    return (
      <div key={folder.id}>
        <div
          className={`group flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs transition-all cursor-pointer ${
            isSelected
              ? "bg-gradient-to-r from-[#DFBE77]/20 via-[#C5A059]/15 to-transparent border border-[#C5A059]/60 text-[#FFF4D4] font-semibold"
              : "border border-transparent text-[#C6B697] hover:bg-[#0B2040]/70 hover:text-[#FFF4D4]"
          }`}
          style={{ paddingLeft: `${8 + depth * 14}px` }}
          onClick={() => onSelectFolder(folder.id)}
        >
          <button
            type="button"
            className="w-4 h-4 flex items-center justify-center text-[#A69371] hover:text-[#FFE394] shrink-0"
            onClick={(e) => {
              e.stopPropagation();
              if (kids.length > 0) toggleExpand(folder.id);
            }}
            aria-label={isExpanded ? "Collapse folder" : "Expand folder"}
          >
            {kids.length > 0 ? (
              isExpanded ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )
            ) : (
              <span className="w-3.5" />
            )}
          </button>

          {isSelected ? (
            <FolderOpen className="w-3.5 h-3.5 text-[#DFBE77] shrink-0" />
          ) : (
            <Folder className="w-3.5 h-3.5 text-[#C5A059]/80 shrink-0" />
          )}

          {renamingId === folder.id ? (
            <form
              onSubmit={(e) => handleSubmitRename(e, folder.id)}
              className="flex items-center gap-1 flex-1 min-w-0"
              onClick={(e) => e.stopPropagation()}
            >
              <input
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
                autoFocus
                className="w-full bg-[#020A17] border border-[#C5A059] rounded px-1.5 py-0.5 text-xs text-[#FFF4D4] outline-none"
              />
              <button
                type="submit"
                className="text-emerald-400 hover:text-emerald-300"
                title="Save folder name"
              >
                <Check className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setRenamingId(null)}
                className="text-[#A69371] hover:text-white"
                title="Cancel"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </form>
          ) : (
            <>
              <span className="truncate flex-1">{folder.name}</span>
              <div
                className="hidden group-hover:flex items-center gap-0.5 shrink-0"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => {
                    setCreatingParentId(folder.id);
                    setNewFolderName("");
                    setExpandedIds((prev) => new Set(prev).add(folder.id));
                  }}
                  title="New subfolder"
                  className="p-0.5 rounded text-[#A69371] hover:text-[#FFE394] hover:bg-[#020A17]"
                >
                  <FolderPlus className="w-3 h-3" />
                </button>
                {onRenameFolder && (
                  <button
                    type="button"
                    onClick={() => {
                      setRenamingId(folder.id);
                      setRenameValue(folder.name);
                    }}
                    title="Rename folder"
                    className="p-0.5 rounded text-[#A69371] hover:text-[#FFE394] hover:bg-[#020A17]"
                  >
                    <Pencil className="w-3 h-3" />
                  </button>
                )}
                {onDeleteFolder && (
                  <button
                    type="button"
                    onClick={() => onDeleteFolder(folder.id)}
                    title="Delete folder"
                    className="p-0.5 rounded text-[#A69371] hover:text-rose-400 hover:bg-[#020A17]"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            </>
          )}
        </div>

        {creatingParentId === folder.id && (
          <form
            onSubmit={handleSubmitCreate}
            className="flex items-center gap-1 my-1 pr-2"
            style={{ paddingLeft: `${24 + depth * 14}px` }}
          >
            <input
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="Subfolder name…"
              autoFocus
              className="flex-1 min-w-0 bg-[#020A17] border border-[#C5A059]/70 rounded px-2 py-1 text-xs text-[#FFF4D4] placeholder:text-[#A69371]/60 outline-none"
            />
            <button
              type="submit"
              className="p-1 rounded bg-[#C5A059] text-[#07162B] hover:bg-[#DFBE77]"
              title="Create subfolder"
            >
              <Check className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => setCreatingParentId(undefined)}
              className="p-1 rounded text-[#A69371] hover:text-white"
              title="Cancel"
            >
              <X className="w-3 h-3" />
            </button>
          </form>
        )}

        {isExpanded && kids.map((child) => renderNode(child, depth + 1))}
      </div>
    );
  };

  const rootFolders = childrenByParent.get(null) || [];

  return (
    <div className={`flex flex-col h-full ${compact ? "gap-1.5" : "gap-2"}`}>
      <div className="flex items-center justify-between px-1">
        <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#C5A059]">
          Folders
        </span>
        <button
          type="button"
          onClick={() => {
            setCreatingParentId(
              typeof selectedFolderId === "number" ? selectedFolderId : null
            );
            setNewFolderName("");
          }}
          className="inline-flex items-center gap-1 text-[11px] font-medium text-[#DFBE77] hover:text-[#FFF4D4] px-1.5 py-0.5 rounded border border-[#3A2C18] bg-[#020A17]/80 hover:border-[#C5A059]/60 transition-colors"
          title={
            typeof selectedFolderId === "number"
              ? "New subfolder inside current folder"
              : "New top-level folder"
          }
        >
          <FolderPlus className="w-3 h-3" />
          New
        </button>
      </div>

      <div className="space-y-0.5 overflow-y-auto flex-1 pr-0.5">
        <button
          type="button"
          onClick={() => onSelectFolder("all")}
          className={`w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs transition-all text-left ${
            selectedFolderId === "all"
              ? "bg-gradient-to-r from-[#DFBE77]/20 via-[#C5A059]/15 to-transparent border border-[#C5A059]/60 text-[#FFF4D4] font-semibold"
              : "border border-transparent text-[#C6B697] hover:bg-[#0B2040]/70 hover:text-[#FFF4D4]"
          }`}
        >
          <Layers className="w-3.5 h-3.5 text-[#DFBE77] shrink-0" />
          <span className="truncate">All Company Media</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectFolder(null)}
          className={`w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs transition-all text-left ${
            selectedFolderId === null
              ? "bg-gradient-to-r from-[#DFBE77]/20 via-[#C5A059]/15 to-transparent border border-[#C5A059]/60 text-[#FFF4D4] font-semibold"
              : "border border-transparent text-[#C6B697] hover:bg-[#0B2040]/70 hover:text-[#FFF4D4]"
          }`}
        >
          <Folder className="w-3.5 h-3.5 text-[#A69371] shrink-0" />
          <span className="truncate">Root (Unfiled)</span>
        </button>

        {creatingParentId === null && (
          <form onSubmit={handleSubmitCreate} className="flex items-center gap-1 px-1 py-1">
            <input
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="Folder name…"
              autoFocus
              className="flex-1 min-w-0 bg-[#020A17] border border-[#C5A059]/70 rounded px-2 py-1 text-xs text-[#FFF4D4] placeholder:text-[#A69371]/60 outline-none"
            />
            <button
              type="submit"
              className="p-1 rounded bg-[#C5A059] text-[#07162B] hover:bg-[#DFBE77]"
              title="Create folder"
            >
              <Check className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => setCreatingParentId(undefined)}
              className="p-1 rounded text-[#A69371] hover:text-white"
              title="Cancel"
            >
              <X className="w-3 h-3" />
            </button>
          </form>
        )}

        <div className="pt-1 space-y-0.5">
          {rootFolders.map((folder) => renderNode(folder, 0))}
        </div>
      </div>
    </div>
  );
}
