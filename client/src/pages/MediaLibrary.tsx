import React, { useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import PageIdBadge from "@/components/PageIdBadge";
import { ScopedErrorBoundary } from "@/components/ScopedErrorBoundary";
import { MediaFolderRail } from "@/components/media/MediaFolderRail";
import { MediaContactSheet } from "@/components/media/MediaContactSheet";
import { MediaMaskingPreview } from "@/components/media/MediaMaskingPreview";
import {
  readFileAsMediaUploadPayload,
  type MediaAssetRecord,
  type MediaFolderRecord,
} from "@/components/media/mediaLibraryTypes";
import type { SharedMediaCropPreset } from "@shared/mediaCropRules";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  ChevronLeft,
  Upload,
  Search,
  LayoutGrid,
  List as ListIcon,
  Loader2,
  X,
} from "lucide-react";

function buildIndentedFolderOptions(
  folders: MediaFolderRecord[]
): Array<{ id: number; label: string }> {
  const byParent = new Map<number | null, MediaFolderRecord[]>();
  for (const f of folders) {
    const key = f.parentFolderId ?? null;
    const arr = byParent.get(key) || [];
    arr.push(f);
    byParent.set(key, arr);
  }
  Array.from(byParent.values()).forEach((arr) =>
    arr.sort((a, b) => a.name.localeCompare(b.name))
  );

  const out: Array<{ id: number; label: string }> = [];
  const walk = (parentId: number | null, depth: number) => {
    for (const f of byParent.get(parentId) || []) {
      const prefix = depth > 0 ? `${"— ".repeat(depth)}` : "";
      out.push({ id: f.id, label: `${prefix}${f.name}` });
      walk(f.id, depth + 1);
    }
  };
  walk(null, 0);
  return out;
}

function MediaLibraryContent() {
  const [, setLocation] = useLocation();
  const [selectedFolderId, setSelectedFolderId] = useState<number | null | "all">("all");
  const [search, setSearch] = useState("");
  const [kindFilter, setKindFilter] = useState<"all" | "image" | "document">("all");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [selectedPublicId, setSelectedPublicId] = useState<string | null>(null);
  const [destination, setDestination] = useState<SharedMediaCropPreset>("email_banner");
  const [isUploading, setIsUploading] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);

  // Clean rename & move modal states
  const [renamingAsset, setRenamingAsset] = useState<MediaAssetRecord | null>(null);
  const [renameText, setRenameText] = useState("");
  const [movingAsset, setMovingAsset] = useState<MediaAssetRecord | null>(null);
  const [moveTargetValue, setMoveTargetValue] = useState<string>("root");

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const utils = trpc.useUtils();
  const { data: folders = [] } = trpc.mediaLibrary.listFolders.useQuery();
  const { data: assetsResponse, isLoading } = trpc.mediaLibrary.listAssets.useQuery({
    folderId: selectedFolderId === "all" ? undefined : selectedFolderId,
    includeAllFolders: selectedFolderId === "all",
    search: search.trim() || undefined,
    kind: kindFilter,
  });

  const assets = (assetsResponse?.assets || []) as MediaAssetRecord[];
  const folderOptions = useMemo(
    () => buildIndentedFolderOptions(folders as MediaFolderRecord[]),
    [folders]
  );

  // Auto-select the first visible asset when a populated library loads, and clear selection when empty
  useEffect(() => {
    if (assets.length === 0) {
      setSelectedPublicId(null);
      return;
    }
    if (!selectedPublicId || !assets.some((a) => a.publicId === selectedPublicId)) {
      setSelectedPublicId(assets[0].publicId);
    }
  }, [assets, selectedPublicId]);

  const selectedAsset = useMemo(
    () => assets.find((a) => a.publicId === selectedPublicId) || null,
    [assets, selectedPublicId]
  );

  const createFolderMut = trpc.mediaLibrary.createFolder.useMutation({
    onSuccess: (created) => {
      utils.mediaLibrary.listFolders.invalidate();
      setSelectedFolderId(created.id);
      toast.success(`Folder "${created.name}" created`);
    },
    onError: (err) => toast.error(err.message || "Could not create folder"),
  });

  const renameFolderMut = trpc.mediaLibrary.renameFolder.useMutation({
    onSuccess: () => {
      utils.mediaLibrary.listFolders.invalidate();
      toast.success("Folder renamed");
    },
    onError: (err) => toast.error(err.message || "Could not rename folder"),
  });

  const deleteFolderMut = trpc.mediaLibrary.deleteFolder.useMutation({
    onSuccess: () => {
      utils.mediaLibrary.listFolders.invalidate();
      utils.mediaLibrary.listAssets.invalidate();
      setSelectedFolderId("all");
      toast.success("Folder deleted — files moved safely to parent folder");
    },
    onError: (err) => toast.error(err.message || "Could not delete folder"),
  });

  const uploadFilesMut = trpc.mediaLibrary.uploadFiles.useMutation({
    onSuccess: (res) => {
      utils.mediaLibrary.listAssets.invalidate();
      const uploaded = (res.assets || []) as MediaAssetRecord[];
      if (uploaded[0]) {
        setSelectedPublicId(uploaded[0].publicId);
      }
      toast.success(
        `Uploaded ${uploaded.length} file${uploaded.length === 1 ? "" : "s"} to Company Media Library`
      );
    },
    onError: (err) => toast.error(err.message || "Upload failed"),
  });

  const renameAssetMut = trpc.mediaLibrary.renameAsset.useMutation({
    onSuccess: () => {
      utils.mediaLibrary.listAssets.invalidate();
      setRenamingAsset(null);
      toast.success("Asset renamed — existing email, template & agreement links preserved");
    },
    onError: (err) => toast.error(err.message || "Rename failed"),
  });

  const moveAssetMut = trpc.mediaLibrary.moveAsset.useMutation({
    onSuccess: () => {
      utils.mediaLibrary.listAssets.invalidate();
      setMovingAsset(null);
      toast.success("Asset moved — existing email, template & agreement links preserved");
    },
    onError: (err) => toast.error(err.message || "Move failed"),
  });

  const deleteAssetMut = trpc.mediaLibrary.deleteAsset.useMutation({
    onSuccess: () => {
      utils.mediaLibrary.listAssets.invalidate();
      setSelectedPublicId(null);
      toast.success("Asset deleted from Company Media Library");
    },
    onError: (err) => toast.error(err.message || "Delete failed"),
  });

  const handleUploadFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;
    setIsUploading(true);
    try {
      const payloads = await Promise.all(
        files.map((f) => readFileAsMediaUploadPayload(f))
      );
      const targetFolderId =
        typeof selectedFolderId === "number" ? selectedFolderId : null;
      await uploadFilesMut.mutateAsync({
        folderId: targetFolderId,
        files: payloads,
      });
    } catch (err: any) {
      toast.error(err?.message || "Failed to upload selected file(s)");
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleCopyStableLink = (asset: MediaAssetRecord) => {
    const fullUrl =
      typeof window !== "undefined"
        ? `${window.location.origin}${asset.url}`
        : asset.url;
    navigator.clipboard?.writeText(fullUrl);
    toast.success("Copied stable asset link (survives rename & move)");
  };

  const openRenameDialog = (asset: MediaAssetRecord) => {
    setRenamingAsset(asset);
    setRenameText(asset.name);
  };

  const openMoveDialog = (asset: MediaAssetRecord) => {
    setMovingAsset(asset);
    setMoveTargetValue(asset.folderId === null ? "root" : String(asset.folderId));
  };

  const handleDeleteAsset = (asset: MediaAssetRecord) => {
    const usageWarn =
      (asset.usageCount ?? 0) > 0
        ? ` This asset is currently linked in ${asset.usageCount} template or agreement location(s).`
        : "";
    if (
      window.confirm(
        `Delete "${asset.name}" from the Company Media Library?${usageWarn}`
      )
    ) {
      deleteAssetMut.mutate({ publicId: asset.publicId });
    }
  };

  const hasActiveFilter =
    Boolean(search.trim()) || kindFilter !== "all" || selectedFolderId !== "all";

  return (
    <div
      className="min-h-screen w-full overflow-x-hidden text-[#F4ECE0]"
      style={{
        backgroundColor: "#122B47",
        backgroundImage:
          "radial-gradient(ellipse 90% 52% at 50% 0%, #1A3A5F 0%, #122B47 52%, #0C2038 100%)",
      }}
    >
      {/* Broadcast PG-010-MED to Crofty utility dock without cluttering header */}
      <PageIdBadge id="PG-010-MED" name="Company Media Library" />

      <input
        ref={fileInputRef}
        type="file"
        multiple
        data-testid="media-file-input"
        className="hidden"
        onChange={(e) => {
          if (e.target.files) void handleUploadFiles(e.target.files);
        }}
      />

      <div className="w-full max-w-[1680px] mx-auto px-3 sm:px-6 lg:px-8 pt-3.5 pb-24 sm:pb-12 space-y-3">
        {/* Top Bar: ‹ Tools | Company Media Library (left) & Upload Files (right) */}
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0 max-w-full">
            <button
              type="button"
              onClick={() => setLocation("/tools")}
              className="inline-flex items-center gap-1 text-sm sm:text-[15px] font-medium text-[#F2E9D6] hover:text-[#FFE59C] transition-colors cursor-pointer shrink-0"
            >
              <ChevronLeft className="w-4 h-4 text-[#DFBE77]" />
              <span>Tools</span>
            </button>

            <span
              className="h-5 sm:h-6 w-px bg-[#C5A059]/35 shrink-0"
              aria-hidden="true"
            />

            <div className="inline-flex flex-col w-fit max-w-full min-w-0">
              <h1
                className="text-lg sm:text-[28px] leading-tight font-bold tracking-[0.01em] bg-gradient-to-b from-[#FFF5D4] via-[#E8C57B] to-[#C2994A] bg-clip-text text-transparent drop-shadow-[0_2px_5px_rgba(0,0,0,0.68)] truncate"
                style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
              >
                Company Media Library
              </h1>
              {/* Fine brass underline ending cleanly at the title's edge */}
              <span
                aria-hidden="true"
                className="mt-1 h-[1.5px] w-full bg-gradient-to-r from-[#DFBE77]/90 via-[#F0D48F] to-[#B68E42]/80"
              />
            </div>
          </div>

          <button
            type="button"
            disabled={isUploading}
            onClick={() => fileInputRef.current?.click()}
            data-testid="upload-files-button"
            className="inline-flex items-center gap-2 px-4 sm:px-5 h-[38px] sm:h-[40px] rounded-[6px] text-xs sm:text-sm font-semibold bg-gradient-to-b from-[#EED28E] via-[#D4AE60] to-[#B68E42] text-[#081322] border border-[#FFF1C7]/80 shadow-[0_4px_14px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,252,238,0.68)] hover:brightness-105 active:translate-y-[0.5px] transition-all cursor-pointer disabled:opacity-60 shrink-0"
          >
            {isUploading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Upload className="w-4 h-4" />
            )}
            <span>Upload Files</span>
          </button>
        </header>

        {/* 1. Horizontal Folder Rail */}
        <MediaFolderRail
          folders={folders as MediaFolderRecord[]}
          selectedFolderId={selectedFolderId}
          onSelectFolder={setSelectedFolderId}
          onCreateFolder={async (name, parentFolderId) => {
            await createFolderMut.mutateAsync({ name, parentFolderId });
          }}
          onRenameFolder={async (folderId, name) => {
            await renameFolderMut.mutateAsync({ folderId, name });
          }}
          onDeleteFolder={async (folderId) => {
            if (
              window.confirm(
                "Delete this folder? Any files inside will be moved safely to its parent folder."
              )
            ) {
              await deleteFolderMut.mutateAsync({ folderId });
            }
          }}
        />

        {/* 2. Compact Recessed Search, Type Filter & Grid/List Switch Toolbar */}
        <div className="w-full min-w-0 rounded-[8px] bg-[#000820] border border-[#284363]/85 px-2.5 sm:px-3 py-1.5 flex flex-col sm:flex-row sm:items-center gap-2 shadow-[inset_0_2px_8px_rgba(0,0,0,0.75)]">
          <div className="relative w-full sm:flex-1 min-w-0 flex items-center">
            <Search className="w-4 h-4 text-[#B8AE98] absolute left-2 pointer-events-none" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search media by filename..."
              aria-label="Search media by filename"
              data-testid="media-search-input"
              className="w-full min-w-0 bg-transparent pl-8 pr-7 py-1.5 text-[13px] text-[#F5EFE0] placeholder:text-[#9CA8B8] outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Clear search"
                className="absolute right-1.5 text-[#9CA8B8] hover:text-[#FFF5D4] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
            <div
              className="hidden sm:block h-5 w-px bg-[#284363]"
              aria-hidden="true"
            />

            {/* All / Images / Files Segmented Filter */}
            <div
              role="group"
              aria-label="Filter media by type"
              className="inline-flex items-center rounded-[6px] bg-[#061529] border border-[#284363]/90 p-0.5"
            >
              {(
                [
                  { id: "all", label: "All" },
                  { id: "image", label: "Images" },
                  { id: "document", label: "Files" },
                ] as const
              ).map((tab) => {
                const active = kindFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setKindFilter(tab.id)}
                    className={`px-3 sm:px-3.5 h-[28px] sm:h-[30px] rounded-[5px] text-xs transition-all cursor-pointer ${
                      active
                        ? "bg-gradient-to-b from-[#EED28E] via-[#D4AE60] to-[#B68E42] text-[#081322] font-semibold shadow-[inset_0_1px_0_rgba(255,252,238,0.65)]"
                        : "text-[#EAE2CF] hover:text-[#FFE59C]"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div
              className="hidden sm:block h-5 w-px bg-[#284363]"
              aria-hidden="true"
            />

            {/* Existing Grid / List Switch */}
            <div
              role="group"
              aria-label="Toggle gallery view"
              className="inline-flex items-center rounded-[6px] bg-[#061529] border border-[#284363]/90 p-0.5"
            >
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                aria-label="Contact sheet grid view"
                aria-pressed={viewMode === "grid"}
                className={`w-8 h-[28px] sm:h-[30px] rounded-[5px] flex items-center justify-center transition-all cursor-pointer ${
                  viewMode === "grid"
                    ? "bg-gradient-to-b from-[#EED28E] via-[#D4AE60] to-[#B68E42] text-[#081322] shadow-[inset_0_1px_0_rgba(255,252,238,0.65)]"
                    : "text-[#EAE2CF] hover:text-[#FFE59C]"
                }`}
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode("list")}
                aria-label="List view"
                aria-pressed={viewMode === "list"}
                className={`w-8 h-[28px] sm:h-[30px] rounded-[5px] flex items-center justify-center transition-all cursor-pointer ${
                  viewMode === "list"
                    ? "bg-gradient-to-b from-[#EED28E] via-[#D4AE60] to-[#B68E42] text-[#081322] shadow-[inset_0_1px_0_rgba(255,252,238,0.65)]"
                    : "text-[#EAE2CF] hover:text-[#FFE59C]"
                }`}
              >
                <ListIcon className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* 3. Photographic Contact Sheet (or Empty Dropzone) */}
        <MediaContactSheet
          assets={assets}
          folders={folders as MediaFolderRecord[]}
          isLoading={isLoading}
          viewMode={viewMode}
          selectedPublicId={selectedPublicId}
          isDragOver={isDragOver}
          isUploading={isUploading}
          hasActiveFilter={hasActiveFilter}
          onSelectAsset={(asset) => setSelectedPublicId(asset.publicId)}
          onTriggerUpload={() => fileInputRef.current?.click()}
          onRenameAsset={openRenameDialog}
          onMoveAsset={openMoveDialog}
          onCopyStableLink={handleCopyStableLink}
          onDeleteAsset={handleDeleteAsset}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragOver(true);
          }}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragOver(false);
            if (e.dataTransfer.files?.length) {
              void handleUploadFiles(e.dataTransfer.files);
            }
          }}
        />

        {/* 4. Full-Width Destination Preview (revealed after asset selection) */}
        {selectedAsset && (
          <MediaMaskingPreview
            asset={selectedAsset}
            destination={destination}
            onDestinationChange={setDestination}
            onRenameAsset={openRenameDialog}
            onMoveAsset={openMoveDialog}
            onCopyStableLink={handleCopyStableLink}
          />
        )}
      </div>

      {/* Rename Asset Dialog */}
      <Dialog
        open={Boolean(renamingAsset)}
        onOpenChange={(open) => !open && setRenamingAsset(null)}
      >
        <DialogContent className="max-w-md bg-[#0B1E36] border border-[#C5A059]/55 text-[#F4ECE0] rounded-[10px]">
          <DialogHeader>
            <DialogTitle
              className="text-lg font-semibold text-[#FFF4D4]"
              style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
            >
              Rename Media Asset
            </DialogTitle>
          </DialogHeader>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!renamingAsset || !renameText.trim()) return;
              await renameAssetMut.mutateAsync({
                publicId: renamingAsset.publicId,
                name: renameText.trim(),
              });
            }}
            className="space-y-4 pt-1"
          >
            <div className="space-y-1.5">
              <label className="text-xs text-[#D7CBB2] block">Display Filename</label>
              <input
                value={renameText}
                onChange={(e) => setRenameText(e.target.value)}
                autoFocus
                className="w-full h-10 rounded-[6px] bg-[#000820] border border-[#2C4868] focus:border-[#E8C87A] px-3 text-sm text-[#F5EFE0] outline-none"
              />
              <p className="text-[11px] text-[#B9B09D]">
                Existing templates, agreement covers, and sent emails use the asset&apos;s permanent ID and will keep working automatically.
              </p>
            </div>
            <DialogFooter className="gap-2">
              <button
                type="button"
                onClick={() => setRenamingAsset(null)}
                className="px-3.5 h-9 rounded-[6px] text-xs bg-[#000820] border border-[#284363] text-[#EAE2CF] hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={renameAssetMut.isPending || !renameText.trim()}
                className="px-4 h-9 rounded-[6px] text-xs font-semibold bg-gradient-to-b from-[#EED28E] via-[#D4AE60] to-[#B68E42] text-[#081322] cursor-pointer disabled:opacity-50"
              >
                {renameAssetMut.isPending ? "Saving..." : "Save Name"}
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Move Asset Dialog */}
      <Dialog
        open={Boolean(movingAsset)}
        onOpenChange={(open) => !open && setMovingAsset(null)}
      >
        <DialogContent className="max-w-md bg-[#0B1E36] border border-[#C5A059]/55 text-[#F4ECE0] rounded-[10px]">
          <DialogHeader>
            <DialogTitle
              className="text-lg font-semibold text-[#FFF4D4]"
              style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
            >
              Move Asset to Folder
            </DialogTitle>
          </DialogHeader>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!movingAsset) return;
              await moveAssetMut.mutateAsync({
                publicId: movingAsset.publicId,
                targetFolderId:
                  moveTargetValue === "root" ? null : Number(moveTargetValue),
              });
            }}
            className="space-y-4 pt-1"
          >
            <div className="space-y-1.5">
              <label className="text-xs text-[#D7CBB2] block">
                Destination Folder for &ldquo;{movingAsset?.name}&rdquo;
              </label>
              <select
                value={moveTargetValue}
                onChange={(e) => setMoveTargetValue(e.target.value)}
                className="w-full h-10 rounded-[6px] bg-[#000820] border border-[#2C4868] focus:border-[#E8C87A] px-3 text-sm text-[#F5EFE0] outline-none"
              >
                <option value="root">Unfiled (Root)</option>
                {folderOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-[#B9B09D]">
                Moving this asset preserves every existing email, template, and agreement reference.
              </p>
            </div>
            <DialogFooter className="gap-2">
              <button
                type="button"
                onClick={() => setMovingAsset(null)}
                className="px-3.5 h-9 rounded-[6px] text-xs bg-[#000820] border border-[#284363] text-[#EAE2CF] hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={moveAssetMut.isPending}
                className="px-4 h-9 rounded-[6px] text-xs font-semibold bg-gradient-to-b from-[#EED28E] via-[#D4AE60] to-[#B68E42] text-[#081322] cursor-pointer disabled:opacity-50"
              >
                {moveAssetMut.isPending ? "Moving..." : "Move Asset"}
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function MediaLibrary() {
  return (
    <ScopedErrorBoundary moduleName="Company Media Library">
      <MediaLibraryContent />
    </ScopedErrorBoundary>
  );
}
