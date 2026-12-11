import React from "react";
import {
  FileText,
  Upload,
  MoreHorizontal,
  Pencil,
  FolderInput,
  Copy,
  Download,
  Trash2,
  Loader2,
  Folder,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  formatMediaBytes,
  isMediaImage,
  type MediaAssetRecord,
  type MediaFolderRecord,
} from "./mediaLibraryTypes";

interface MediaContactSheetProps {
  assets: MediaAssetRecord[];
  folders: MediaFolderRecord[];
  isLoading: boolean;
  viewMode: "grid" | "list";
  selectedPublicId: string | null;
  isDragOver: boolean;
  isUploading: boolean;
  hasActiveFilter: boolean;
  onSelectAsset: (asset: MediaAssetRecord) => void;
  onTriggerUpload: () => void;
  onRenameAsset: (asset: MediaAssetRecord) => void;
  onMoveAsset: (asset: MediaAssetRecord) => void;
  onCopyStableLink: (asset: MediaAssetRecord) => void;
  onDeleteAsset: (asset: MediaAssetRecord) => void;
  onDragOver: (e: React.DragEvent) => void;
  onDragLeave: () => void;
  onDrop: (e: React.DragEvent) => void;
}

function getFileExtBadge(asset: MediaAssetRecord): string {
  const match = asset.name.match(/\.([a-z0-9]{2,5})$/i);
  if (match?.[1]) return match[1].toUpperCase();
  if (asset.mimeType.includes("pdf")) return "PDF";
  return "FILE";
}

function AssetActionMenu({
  asset,
  onRenameAsset,
  onMoveAsset,
  onCopyStableLink,
  onDeleteAsset,
}: {
  asset: MediaAssetRecord;
  onRenameAsset: (a: MediaAssetRecord) => void;
  onMoveAsset: (a: MediaAssetRecord) => void;
  onCopyStableLink: (a: MediaAssetRecord) => void;
  onDeleteAsset: (a: MediaAssetRecord) => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          onClick={(e) => e.stopPropagation()}
          aria-label={`Actions for ${asset.name}`}
          data-testid={`asset-menu-${asset.publicId}`}
          className="p-1 rounded-[5px] bg-[#000820]/85 border border-[#2C4868]/80 text-[#EAE2CF] hover:text-[#FFE394] hover:border-[#DFBE77] transition-colors cursor-pointer"
        >
          <MoreHorizontal className="w-3.5 h-3.5" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        onClick={(e) => e.stopPropagation()}
        className="w-48 bg-[#061529] border border-[#C5A059]/45 text-[#F4ECE0] shadow-[0_14px_34px_rgba(0,0,0,0.85)]"
      >
        <DropdownMenuItem
          onClick={() => onRenameAsset(asset)}
          className="text-xs gap-2 focus:bg-[#122B47] focus:text-[#FFE59C] cursor-pointer"
        >
          <Pencil className="w-3.5 h-3.5 text-[#DFBE77]" />
          Rename
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => onMoveAsset(asset)}
          className="text-xs gap-2 focus:bg-[#122B47] focus:text-[#FFE59C] cursor-pointer"
        >
          <FolderInput className="w-3.5 h-3.5 text-[#DFBE77]" />
          Move to folder
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => onCopyStableLink(asset)}
          className="text-xs gap-2 focus:bg-[#122B47] focus:text-[#FFE59C] cursor-pointer"
        >
          <Copy className="w-3.5 h-3.5 text-[#DFBE77]" />
          Copy stable link
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => window.open(`${asset.url}?download=1`, "_blank")}
          className="text-xs gap-2 focus:bg-[#122B47] focus:text-[#FFE59C] cursor-pointer"
        >
          <Download className="w-3.5 h-3.5 text-[#DFBE77]" />
          Download original
        </DropdownMenuItem>
        <DropdownMenuSeparator className="bg-[#233B57]" />
        <DropdownMenuItem
          onClick={() => onDeleteAsset(asset)}
          className="text-xs gap-2 text-rose-300 focus:bg-rose-950/60 focus:text-rose-200 cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" />
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function MediaContactSheet({
  assets,
  folders,
  isLoading,
  viewMode,
  selectedPublicId,
  isDragOver,
  isUploading,
  hasActiveFilter,
  onSelectAsset,
  onTriggerUpload,
  onRenameAsset,
  onMoveAsset,
  onCopyStableLink,
  onDeleteAsset,
  onDragOver,
  onDragLeave,
  onDrop,
}: MediaContactSheetProps) {
  const folderNameById = React.useMemo(
    () => new Map(folders.map((f) => [f.id, f.name])),
    [folders]
  );

  return (
    <section
      aria-label="Media Contact Sheet"
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      className={`w-full rounded-[10px] bg-[#000820] border transition-all shadow-[inset_0_3px_14px_rgba(0,0,0,0.78),0_2px_0_rgba(255,255,255,0.03)] ${
        isDragOver
          ? "border-[#E8C87A] ring-2 ring-[#DFBE77]/45"
          : "border-[#284363]/85"
      }`}
    >
      {isLoading ? (
        <div className="min-h-[210px] flex items-center justify-center gap-2.5 text-sm text-[#D7CBB2]">
          <Loader2 className="w-5 h-5 animate-spin text-[#DFBE77]" />
          <span>Loading company media...</span>
        </div>
      ) : assets.length === 0 ? (
        <div
          data-testid="media-empty-dropzone"
          className="min-h-[300px] sm:min-h-[340px] flex flex-col items-center justify-center text-center px-6 py-12 m-4 rounded-[8px] border border-dashed border-[#C5A059]/45 bg-[#061529]/55"
        >
          <div className="w-14 h-14 rounded-full bg-[#122B47] border border-[#C5A059]/55 flex items-center justify-center mb-4 shadow-[0_6px_18px_rgba(0,0,0,0.6)]">
            {isUploading ? (
              <Loader2 className="w-6 h-6 text-[#FFE59C] animate-spin" />
            ) : (
              <Upload className="w-6 h-6 text-[#FFE59C]" />
            )}
          </div>
          <h2
            className="text-xl sm:text-2xl font-semibold text-[#F6EBD0]"
            style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
          >
            {hasActiveFilter ? "No matching files found" : "Drop files here"}
          </h2>
          <p className="text-xs sm:text-sm text-[#D7CBB2]/85 mt-1.5 max-w-md">
            {hasActiveFilter
              ? "Try clearing your search or switching filters, or upload new assets directly into this folder."
              : "Upload email banners, agreement covers, logos, and reusable company files. Student Vault records stay private and separate."}
          </p>
          <button
            type="button"
            disabled={isUploading}
            onClick={onTriggerUpload}
            className="mt-5 inline-flex items-center gap-2 px-5 h-10 rounded-[6px] text-sm font-semibold bg-gradient-to-b from-[#EED28E] via-[#D4AE60] to-[#B68E42] text-[#081322] border border-[#FFF1C7]/75 shadow-[0_4px_14px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,252,238,0.65)] hover:brightness-105 transition-all cursor-pointer disabled:opacity-60"
          >
            <Upload className="w-4 h-4" />
            Upload Files
          </button>
        </div>
      ) : viewMode === "grid" ? (
        <div
          data-testid="media-contact-grid"
          className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4 p-3 sm:p-4"
        >
          {assets.map((asset) => {
            const isSelected = asset.publicId === selectedPublicId;
            const img = isMediaImage(asset);
            return (
              <div
                key={asset.publicId}
                role="button"
                tabIndex={0}
                data-testid={`media-card-${asset.publicId}`}
                data-selected={isSelected ? "true" : "false"}
                onClick={() => onSelectAsset(asset)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectAsset(asset);
                  }
                }}
                className="group min-w-0 flex flex-col items-center cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-[#E8C87A] rounded-[6px]"
              >
                {/* Photographic Print Mount + Fine Brushed-Gold Selection Outline (pure unobstructed print) */}
                <div
                  className={`relative w-full p-[3px] rounded-[5px] transition-all duration-200 ${
                    isSelected
                      ? "border-[1.5px] border-[#EAC978] bg-[#122B47]/40 shadow-[0_0_16px_rgba(223,190,119,0.34),0_6px_14px_rgba(0,0,0,0.7)]"
                      : "border-[1.5px] border-transparent hover:border-[#C5A059]/45"
                  }`}
                >
                  {/* Crisp warm-ivory archival print border */}
                  <div className="relative w-full aspect-[16/10] p-[2px] bg-[#E8DFC8] rounded-[2px] shadow-[0_4px_12px_rgba(0,0,0,0.75)] overflow-hidden">
                    {img ? (
                      <img
                        src={asset.url}
                        alt={asset.name}
                        loading="lazy"
                        className="w-full h-full object-cover object-center block"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-[#0F243D] via-[#09182C] to-[#040E1C] flex flex-col items-center justify-center gap-1.5 px-2">
                        <FileText className="w-7 h-7 text-[#DFBE77]" />
                        <span className="px-2 py-0.5 rounded-[3px] bg-[#000820] border border-[#C5A059]/45 text-[10px] font-mono font-bold tracking-wider text-[#F4E6C1]">
                          {getFileExtBadge(asset)}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Clear Filename + Accessible Asset Menu below print (keeps photo 100% pure) */}
                <div className="mt-1.5 w-full min-w-0 flex items-center justify-center gap-1 px-0.5">
                  <p
                    className={`text-xs sm:text-[13px] leading-snug text-center truncate transition-colors ${
                      isSelected
                        ? "text-[#FFF6DD] font-medium"
                        : "text-[#EAE2CF] group-hover:text-[#FFF6DD]"
                    }`}
                    title={asset.name}
                  >
                    {asset.name}
                  </p>
                  <span
                    className={`shrink-0 transition-opacity ${
                      isSelected
                        ? "opacity-90"
                        : "opacity-75 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100"
                    }`}
                  >
                    <AssetActionMenu
                      asset={asset}
                      onRenameAsset={onRenameAsset}
                      onMoveAsset={onMoveAsset}
                      onCopyStableLink={onCopyStableLink}
                      onDeleteAsset={onDeleteAsset}
                    />
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div
          data-testid="media-contact-list"
          className="divide-y divide-[#1A314D]/80 p-2 sm:p-3"
        >
          {assets.map((asset) => {
            const isSelected = asset.publicId === selectedPublicId;
            const img = isMediaImage(asset);
            const folderLabel =
              asset.folderId != null
                ? folderNameById.get(asset.folderId) || "Folder"
                : "Unfiled";

            return (
              <div
                key={asset.publicId}
                role="button"
                tabIndex={0}
                data-testid={`media-row-${asset.publicId}`}
                data-selected={isSelected ? "true" : "false"}
                onClick={() => onSelectAsset(asset)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectAsset(asset);
                  }
                }}
                className={`flex items-center gap-3.5 px-3 py-2.5 rounded-[6px] cursor-pointer transition-all ${
                  isSelected
                    ? "bg-[#122B47]/90 border border-[#EAC978] shadow-[0_0_12px_rgba(223,190,119,0.22)]"
                    : "border border-transparent hover:bg-[#0B1E35]"
                }`}
              >
                <div className="w-16 aspect-[16/10] p-[1.5px] bg-[#E8DFC8] rounded-[2px] shrink-0 overflow-hidden">
                  {img ? (
                    <img
                      src={asset.url}
                      alt={asset.name}
                      className="w-full h-full object-cover object-center"
                    />
                  ) : (
                    <div className="w-full h-full bg-[#09182C] flex items-center justify-center">
                      <FileText className="w-4 h-4 text-[#DFBE77]" />
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-[#F5EFE0] truncate">
                    {asset.name}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[#B9B09D] mt-0.5">
                    <span className="inline-flex items-center gap-1">
                      <Folder className="w-3 h-3 text-[#C5A059]" />
                      {folderLabel}
                    </span>
                    <span>{formatMediaBytes(asset.fileSize)}</span>
                    {asset.width && asset.height ? (
                      <span>
                        {asset.width} × {asset.height}px
                      </span>
                    ) : (
                      <span>{asset.mimeType}</span>
                    )}
                    {(asset.usageCount ?? 0) > 0 && (
                      <span className="text-[#FFE394]">
                        Used in {asset.usageCount} place{asset.usageCount === 1 ? "" : "s"}
                      </span>
                    )}
                  </div>
                </div>

                <AssetActionMenu
                  asset={asset}
                  onRenameAsset={onRenameAsset}
                  onMoveAsset={onMoveAsset}
                  onCopyStableLink={onCopyStableLink}
                  onDeleteAsset={onDeleteAsset}
                />
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
