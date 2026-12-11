import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import {
  Search,
  Upload,
  LayoutGrid,
  List as ListIcon,
  FileText,
  Image as ImageIcon,
  Check,
  ChevronRight,
  FolderInput,
  Pencil,
  Loader2,
  ShieldCheck,
  X,
} from "lucide-react";
import { MediaFolderTree, buildFolderBreadcrumbs } from "./MediaFolderTree";
import { MediaDestinationPreview } from "./MediaDestinationPreview";
import {
  formatMediaBytes,
  isMediaImage,
  readFileAsMediaUploadPayload,
  type MediaAssetRecord,
  type MediaCropPreset,
  type MediaPickerMode,
} from "./mediaLibraryTypes";

export interface MediaLibraryPickerModalProps {
  open: boolean;
  onClose: () => void;
  mode: MediaPickerMode;
  title?: string;
  cropPreset?: MediaCropPreset;
  multiple?: boolean;
  selectedPublicIds?: string[];
  initialFolderId?: number | null | "all";
  onSelect: (
    assets: MediaAssetRecord[],
    options: { cropPreset: MediaCropPreset }
  ) => void;
}

export function MediaLibraryPickerModal({
  open,
  onClose,
  mode,
  title,
  cropPreset: initialCropPreset,
  multiple = false,
  selectedPublicIds = [],
  initialFolderId = "all",
  onSelect,
}: MediaLibraryPickerModalProps) {
  const defaultCrop: MediaCropPreset =
    initialCropPreset ||
    (mode === "set_thumbnail"
      ? "cover_16_9"
      : mode === "insert_image"
      ? "email_banner"
      : "natural");

  const [selectedFolderId, setSelectedFolderId] = useState<number | null | "all">(
    initialFolderId
  );
  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [cropPreset, setCropPreset] = useState<MediaCropPreset>(defaultCrop);
  const [selectedIds, setSelectedIds] = useState<string[]>(selectedPublicIds);
  const [activePreviewId, setActivePreviewId] = useState<string | null>(
    selectedPublicIds[0] || null
  );
  const [isUploading, setIsUploading] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [renamingAsset, setRenamingAsset] = useState<MediaAssetRecord | null>(null);
  const [renameText, setRenameText] = useState("");
  const [movingAsset, setMovingAsset] = useState<MediaAssetRecord | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setCropPreset(defaultCrop);
      setSelectedIds(selectedPublicIds);
      setActivePreviewId(selectedPublicIds[0] || null);
    }
  }, [open, defaultCrop]);

  const utils = trpc.useUtils();
  const kindFilter = mode === "attach_file" ? "all" : "image";

  const { data: folders = [] } = trpc.mediaLibrary.listFolders.useQuery(undefined, {
    enabled: open,
  });

  const { data: assetsResponse, isLoading: loadingAssets } =
    trpc.mediaLibrary.listAssets.useQuery(
      {
        folderId: selectedFolderId === "all" ? undefined : selectedFolderId,
        includeAllFolders: selectedFolderId === "all",
        search: search.trim() || undefined,
        kind: kindFilter,
      },
      { enabled: open }
    );
  const assets = (assetsResponse?.assets || []) as MediaAssetRecord[];

  const createFolderMut = trpc.mediaLibrary.createFolder.useMutation({
    onSuccess: (created) => {
      utils.mediaLibrary.listFolders.invalidate();
      setSelectedFolderId(created.id);
      toast.success(`Folder "${created.name}" created`);
    },
    onError: (err) => toast.error(err.message || "Could not create folder"),
  });

  const uploadFilesMut = trpc.mediaLibrary.uploadFiles.useMutation({
    onSuccess: (res) => {
      utils.mediaLibrary.listAssets.invalidate();
      const uploaded = (res.assets || []) as MediaAssetRecord[];
      if (uploaded.length > 0) {
        const eligible =
          kindFilter === "image" ? uploaded.filter((a) => isMediaImage(a)) : uploaded;
        const nextPick = eligible.length > 0 ? eligible : uploaded;
        if (multiple) {
          setSelectedIds((prev) =>
            Array.from(new Set([...prev, ...nextPick.map((a) => a.publicId)]))
          );
        } else {
          setSelectedIds([nextPick[0].publicId]);
        }
        setActivePreviewId(nextPick[0].publicId);
        toast.success(
          `Uploaded ${uploaded.length} file${uploaded.length === 1 ? "" : "s"} into current folder`
        );
      }
    },
    onError: (err) => toast.error(err.message || "Upload failed"),
  });

  const renameAssetMut = trpc.mediaLibrary.renameAsset.useMutation({
    onSuccess: () => {
      utils.mediaLibrary.listAssets.invalidate();
      setRenamingAsset(null);
      toast.success("Asset renamed — existing links preserved");
    },
    onError: (err) => toast.error(err.message || "Rename failed"),
  });

  const moveAssetMut = trpc.mediaLibrary.moveAsset.useMutation({
    onSuccess: () => {
      utils.mediaLibrary.listAssets.invalidate();
      setMovingAsset(null);
      toast.success("Asset moved — existing links preserved");
    },
    onError: (err) => toast.error(err.message || "Move failed"),
  });

  const breadcrumbs = useMemo(
    () => buildFolderBreadcrumbs(folders, selectedFolderId),
    [folders, selectedFolderId]
  );

  const assetByPublicId = useMemo(() => {
    const map = new Map<string, MediaAssetRecord>();
    for (const a of assets as MediaAssetRecord[]) {
      map.set(a.publicId, a);
    }
    return map;
  }, [assets]);

  const activePreviewAsset = useMemo(() => {
    if (activePreviewId && assetByPublicId.has(activePreviewId)) {
      return assetByPublicId.get(activePreviewId) || null;
    }
    if (selectedIds[0] && assetByPublicId.has(selectedIds[0])) {
      return assetByPublicId.get(selectedIds[0]) || null;
    }
    return null;
  }, [activePreviewId, selectedIds, assetByPublicId]);

  const handleToggleSelect = (asset: MediaAssetRecord) => {
    setActivePreviewId(asset.publicId);
    if (multiple) {
      setSelectedIds((prev) =>
        prev.includes(asset.publicId)
          ? prev.filter((id) => id !== asset.publicId)
          : [...prev, asset.publicId]
      );
    } else {
      setSelectedIds([asset.publicId]);
    }
  };

  const handleFilesSelected = async (fileList: FileList | File[]) => {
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
      toast.error(err?.message || "Unable to upload selected file(s)");
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleConfirm = () => {
    const chosen = selectedIds
      .map((pid) => assetByPublicId.get(pid))
      .filter((a): a is MediaAssetRecord => Boolean(a));
    if (chosen.length === 0) {
      toast.error("Please choose an item from the Media Library first.");
      return;
    }
    onSelect(chosen, { cropPreset });
    onClose();
  };

  const modalTitle =
    title ||
    (mode === "set_thumbnail"
      ? "Choose Agreement Cover from Media Library"
      : mode === "insert_image"
      ? "Insert Image from Media Library"
      : "Attach File from Media Library");

  const confirmLabel =
    mode === "set_thumbnail"
      ? "Set Cover Thumbnail"
      : mode === "insert_image"
      ? "Insert Image"
      : selectedIds.length > 1
      ? `Attach ${selectedIds.length} Files`
      : "Attach File";

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent
        className="max-w-5xl w-[95vw] p-0 overflow-hidden border border-[#C5A059]/60 bg-[#05142B] text-[#FFF4D4] shadow-[0_24px_64px_rgba(0,0,0,0.9)]"
        style={{
          background:
            "radial-gradient(ellipse at 50% 0%, #102B4E 0%, #07162B 55%, #030D1A 100%)",
        }}
      >
        {/* Header */}
        <DialogHeader className="px-5 py-3.5 border-b border-[#3A2C18] bg-[#040E1F]/90">
          <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
            <div>
              <DialogTitle
                className="text-base font-bold text-[#FFF4D4] tracking-wide"
                style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
              >
                {modalTitle}
              </DialogTitle>
              <p className="text-[11px] text-[#C6B697] mt-0.5 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#DFBE77] shrink-0" />
                Company Media Library · Upload directly into the current folder without losing your draft · Student Vault records stay private
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept={kindFilter === "image" ? "image/*" : undefined}
                className="hidden"
                onChange={(e) => {
                  if (e.target.files) void handleFilesSelected(e.target.files);
                }}
              />
              <button
                type="button"
                disabled={isUploading}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-gradient-to-r from-[#DFBE77] via-[#C5A059] to-[#9E7D3B] text-[#07162B] border border-[#FFE394]/60 shadow-[0_3px_10px_rgba(0,0,0,0.6)] hover:brightness-105 transition-all disabled:opacity-60"
              >
                {isUploading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                Upload to Folder
              </button>
            </div>
          </div>
        </DialogHeader>

        {/* Main 3-column Body */}
        <div className="grid grid-cols-1 md:grid-cols-12 h-[540px] max-h-[72vh]">
          {/* Left: Folder Tree */}
          <div className="md:col-span-3 border-b md:border-b-0 md:border-r border-[#3A2C18] bg-[#030C1B]/80 p-3 overflow-y-auto">
            <MediaFolderTree
              folders={folders}
              selectedFolderId={selectedFolderId}
              onSelectFolder={setSelectedFolderId}
              onCreateFolder={async (name, parentFolderId) => {
                await createFolderMut.mutateAsync({ name, parentFolderId });
              }}
              compact
            />
          </div>

          {/* Center: Gallery / List + Direct Dropzone */}
          <div
            className={`md:col-span-6 flex flex-col min-h-0 border-b md:border-b-0 md:border-r border-[#3A2C18] transition-colors ${
              isDragOver ? "bg-[#102B4E]/60 ring-2 ring-inset ring-[#DFBE77]" : ""
            }`}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragOver(true);
            }}
            onDragLeave={() => setIsDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragOver(false);
              if (e.dataTransfer.files?.length) {
                void handleFilesSelected(e.dataTransfer.files);
              }
            }}
          >
            {/* Search & View Toolbar */}
            <div className="px-3.5 py-2.5 border-b border-[#3A2C18]/80 bg-[#041022]/80 flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-[#A69371] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by filename…"
                  className="w-full bg-[#020A17] border border-[#3A2C18] focus:border-[#C5A059] rounded-lg pl-8 pr-2.5 py-1.5 text-xs text-[#FFF4D4] placeholder:text-[#A69371]/70 outline-none"
                />
              </div>
              <div className="inline-flex rounded-lg border border-[#3A2C18] bg-[#020A17] p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode("grid")}
                  className={`p-1.5 rounded ${
                    viewMode === "grid"
                      ? "bg-[#C5A059] text-[#07162B]"
                      : "text-[#C6B697] hover:text-white"
                  }`}
                  title="Thumbnail grid view"
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("list")}
                  className={`p-1.5 rounded ${
                    viewMode === "list"
                      ? "bg-[#C5A059] text-[#07162B]"
                      : "text-[#C6B697] hover:text-white"
                  }`}
                  title="List view"
                >
                  <ListIcon className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Breadcrumbs */}
            <div className="px-3.5 py-1.5 border-b border-[#3A2C18]/50 bg-[#030D1B]/60 flex items-center gap-1 text-[11px] text-[#A69371] overflow-x-auto">
              <button
                type="button"
                onClick={() => setSelectedFolderId("all")}
                className="hover:text-[#FFE394] shrink-0"
              >
                Library
              </button>
              {selectedFolderId === null && (
                <>
                  <ChevronRight className="w-3 h-3 shrink-0" />
                  <span className="text-[#FFF4D4] font-medium">Root (Unfiled)</span>
                </>
              )}
              {breadcrumbs.map((crumb) => (
                <React.Fragment key={crumb.id}>
                  <ChevronRight className="w-3 h-3 shrink-0" />
                  <button
                    type="button"
                    onClick={() => setSelectedFolderId(crumb.id)}
                    className="hover:text-[#FFE394] text-[#FFF4D4] font-medium truncate"
                  >
                    {crumb.name}
                  </button>
                </React.Fragment>
              ))}
            </div>

            {/* Inline rename / move bar */}
            {renamingAsset && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!renameText.trim()) return;
                  await renameAssetMut.mutateAsync({
                    publicId: renamingAsset.publicId,
                    name: renameText.trim(),
                  });
                }}
                className="px-3.5 py-2 bg-[#0B2040] border-b border-[#C5A059]/60 flex items-center gap-2"
              >
                <span className="text-[11px] text-[#FFE394] font-semibold shrink-0">
                  Rename:
                </span>
                <input
                  value={renameText}
                  onChange={(e) => setRenameText(e.target.value)}
                  autoFocus
                  className="flex-1 bg-[#020A17] border border-[#C5A059] rounded px-2 py-1 text-xs text-[#FFF4D4] outline-none"
                />
                <button
                  type="submit"
                  className="px-2 py-1 rounded bg-[#C5A059] text-[#07162B] text-xs font-bold"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => setRenamingAsset(null)}
                  className="text-[#C6B697] hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </form>
            )}

            {movingAsset && (
              <div className="px-3.5 py-2 bg-[#0B2040] border-b border-[#C5A059]/60 flex items-center gap-2">
                <span className="text-[11px] text-[#FFE394] font-semibold shrink-0">
                  Move "{movingAsset.name}" to:
                </span>
                <select
                  defaultValue={movingAsset.folderId === null ? "root" : String(movingAsset.folderId)}
                  onChange={(e) => {
                    const val = e.target.value;
                    void moveAssetMut.mutateAsync({
                      publicId: movingAsset.publicId,
                      targetFolderId: val === "root" ? null : Number(val),
                    });
                  }}
                  className="flex-1 bg-[#020A17] border border-[#C5A059] rounded px-2 py-1 text-xs text-[#FFF4D4] outline-none"
                >
                  <option value="root">Root (Unfiled)</option>
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setMovingAsset(null)}
                  className="text-[#C6B697] hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Assets list/grid */}
            <div className="flex-1 overflow-y-auto p-3.5">
              {loadingAssets ? (
                <div className="h-full flex items-center justify-center text-[#C6B697] text-xs gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-[#DFBE77]" />
                  Loading media library…
                </div>
              ) : (assets as MediaAssetRecord[]).length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center py-8 px-4 border border-dashed border-[#3A2C18] rounded-xl bg-[#020A17]/50">
                  <Upload className="w-7 h-7 text-[#C5A059]/80 mb-2" />
                  <p className="text-xs font-semibold text-[#FFF4D4]">
                    No matching files in this folder
                  </p>
                  <p className="text-[11px] text-[#A69371] mt-1 max-w-[260px]">
                    Drop files here or click <strong className="text-[#FFE394]">Upload to Folder</strong> to add assets right into this folder without leaving your draft.
                  </p>
                </div>
              ) : viewMode === "grid" ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {(assets as MediaAssetRecord[]).map((asset) => {
                    const isPicked = selectedIds.includes(asset.publicId);
                    return (
                      <div
                        key={asset.publicId}
                        onClick={() => handleToggleSelect(asset)}
                        onDoubleClick={() => {
                          onSelect([asset], { cropPreset });
                          onClose();
                        }}
                        className={`group relative rounded-xl border overflow-hidden cursor-pointer transition-all bg-[#020A17]/90 ${
                          isPicked
                            ? "border-[#FFE394] ring-2 ring-[#C5A059]/60 shadow-[0_6px_18px_rgba(197,160,89,0.25)]"
                            : "border-[#3A2C18] hover:border-[#C5A059]/70"
                        }`}
                      >
                        <div className="aspect-video bg-[#07162B] relative overflow-hidden flex items-center justify-center">
                          {isMediaImage(asset) ? (
                            <img
                              src={asset.url}
                              alt={asset.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <FileText className="w-7 h-7 text-[#DFBE77]/80" />
                          )}
                          {isPicked && (
                            <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-gradient-to-br from-[#FFE394] to-[#C5A059] text-[#07162B] flex items-center justify-center shadow">
                              <Check className="w-3 h-3 stroke-[3]" />
                            </span>
                          )}
                          <div
                            className="absolute top-1.5 left-1.5 hidden group-hover:flex items-center gap-1"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setRenamingAsset(asset);
                                setRenameText(asset.name);
                              }}
                              title="Rename asset"
                              className="p-1 rounded bg-[#030D1A]/85 border border-[#3A2C18] text-[#FFE394] hover:border-[#C5A059]"
                            >
                              <Pencil className="w-2.5 h-2.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setMovingAsset(asset)}
                              title="Move asset"
                              className="p-1 rounded bg-[#030D1A]/85 border border-[#3A2C18] text-[#FFE394] hover:border-[#C5A059]"
                            >
                              <FolderInput className="w-2.5 h-2.5" />
                            </button>
                          </div>
                        </div>
                        <div className="p-2">
                          <p
                            className="text-[11px] font-medium text-[#FFF4D4] truncate"
                            title={asset.name}
                          >
                            {asset.name}
                          </p>
                          <p className="text-[10px] text-[#A69371] truncate">
                            {formatMediaBytes(asset.fileSize)}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-1.5">
                  {(assets as MediaAssetRecord[]).map((asset) => {
                    const isPicked = selectedIds.includes(asset.publicId);
                    return (
                      <div
                        key={asset.publicId}
                        onClick={() => handleToggleSelect(asset)}
                        className={`group flex items-center gap-2.5 rounded-lg border px-2.5 py-2 cursor-pointer transition-all ${
                          isPicked
                            ? "bg-[#102B4E]/75 border-[#FFE394]"
                            : "bg-[#020A17]/80 border-[#3A2C18] hover:border-[#C5A059]/60"
                        }`}
                      >
                        <div className="w-11 h-8 rounded overflow-hidden bg-[#07162B] border border-[#3A2C18] flex items-center justify-center shrink-0">
                          {isMediaImage(asset) ? (
                            <img
                              src={asset.url}
                              alt={asset.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <FileText className="w-4 h-4 text-[#DFBE77]" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-medium text-[#FFF4D4] truncate">
                            {asset.name}
                          </p>
                          <p className="text-[10px] text-[#A69371] truncate">
                            {asset.mimeType} · {formatMediaBytes(asset.fileSize)}
                          </p>
                        </div>
                        <div
                          className="flex items-center gap-1"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setRenamingAsset(asset);
                              setRenameText(asset.name);
                            }}
                            title="Rename"
                            className="p-1 rounded text-[#A69371] hover:text-[#FFE394]"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setMovingAsset(asset)}
                            title="Move"
                            className="p-1 rounded text-[#A69371] hover:text-[#FFE394]"
                          >
                            <FolderInput className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        {isPicked && (
                          <Check className="w-4 h-4 text-[#FFE394] shrink-0" />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right: Destination Crop Preview Frame */}
          <div className="md:col-span-3 bg-[#030C1B]/90 p-3.5 overflow-y-auto">
            <MediaDestinationPreview
              asset={activePreviewAsset}
              mode={mode}
              cropPreset={cropPreset}
              onCropPresetChange={setCropPreset}
              showCropSelector={mode !== "attach_file"}
            />
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-[#3A2C18] bg-[#040E1F]/95 flex items-center justify-between gap-3">
          <div className="text-xs text-[#C6B697]">
            {selectedIds.length > 0 ? (
              <span>
                <strong className="text-[#FFE394]">{selectedIds.length}</strong>{" "}
                item{selectedIds.length === 1 ? "" : "s"} selected
              </span>
            ) : (
              <span>Select a file or drag-and-drop to upload into the active folder</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg text-xs font-medium border border-[#3A2C18] bg-[#020A17] text-[#D8C7A5] hover:bg-[#07162B] hover:text-[#FFF4D4] transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={selectedIds.length === 0}
              onClick={handleConfirm}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-bold bg-gradient-to-r from-[#DFBE77] via-[#C5A059] to-[#9E7D3B] text-[#07162B] border border-[#FFE394]/60 shadow-[0_3px_10px_rgba(0,0,0,0.75)] hover:brightness-105 transition-all disabled:opacity-45"
            >
              <ImageIcon className="w-3.5 h-3.5" />
              {confirmLabel}
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
