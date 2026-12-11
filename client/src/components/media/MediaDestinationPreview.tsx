import React from "react";
import { FileText, Image as ImageIcon, Paperclip, Sparkles, ExternalLink } from "lucide-react";
import {
  CROP_PRESET_SPECS,
  formatMediaBytes,
  isMediaImage,
  type MediaAssetRecord,
  type MediaCropPreset,
  type MediaPickerMode,
} from "./mediaLibraryTypes";

interface MediaDestinationPreviewProps {
  asset: MediaAssetRecord | null;
  mode: MediaPickerMode;
  cropPreset: MediaCropPreset;
  onCropPresetChange?: (preset: MediaCropPreset) => void;
  showCropSelector?: boolean;
}

export function MediaDestinationPreview({
  asset,
  mode,
  cropPreset,
  onCropPresetChange,
  showCropSelector = true,
}: MediaDestinationPreviewProps) {
  const spec = CROP_PRESET_SPECS[cropPreset] || CROP_PRESET_SPECS.cover_16_9;

  if (!asset) {
    return (
      <div className="rounded-xl border border-[#3A2C18] bg-[#020A17]/85 p-4 flex flex-col items-center justify-center text-center min-h-[220px]">
        <div className="w-11 h-11 rounded-full border border-[#3A2C18] bg-[#07162B] flex items-center justify-center mb-3">
          {mode === "attach_file" ? (
            <Paperclip className="w-5 h-5 text-[#C5A059]/70" />
          ) : (
            <ImageIcon className="w-5 h-5 text-[#C5A059]/70" />
          )}
        </div>
        <p className="text-xs font-semibold text-[#FFF4D4]">
          Destination Crop Preview
        </p>
        <p className="text-[11px] text-[#A69371] mt-1 max-w-[210px]">
          Select an asset from the gallery or upload a new file to preview how it renders at its destination.
        </p>
      </div>
    );
  }

  const assetIsImage = isMediaImage(asset);

  return (
    <div className="rounded-xl border border-[#3A2C18] bg-[#020A17]/90 p-3.5 space-y-3 shadow-[inset_0_1px_1px_rgba(255,255,255,0.04)]">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Sparkles className="w-3.5 h-3.5 text-[#DFBE77] shrink-0" />
          <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#DFBE77] truncate">
            {mode === "set_thumbnail"
              ? "Agreement Cover Crop"
              : mode === "insert_image"
              ? "Email Destination Frame"
              : "Attachment Preview"}
          </span>
        </div>
        {assetIsImage && (
          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#07162B] border border-[#3A2C18] text-[#FFE394] shrink-0">
            {spec.ratioLabel}
          </span>
        )}
      </div>

      {/* Actual destination crop frame */}
      {assetIsImage ? (
        <div className="rounded-lg border border-[#C5A059]/50 bg-[#05142B] p-2 space-y-2">
          <div
            className={`relative w-full overflow-hidden rounded-md border border-[#3A2C18] bg-[#020A17] ${
              cropPreset === "natural" ? "max-h-[210px]" : spec.aspectClass
            }`}
            data-testid="media-destination-crop-frame"
            data-crop-preset={cropPreset}
          >
            <img
              src={asset.url}
              alt={asset.name}
              className={
                cropPreset === "natural"
                  ? "w-full h-auto max-h-[210px] object-contain mx-auto"
                  : "w-full h-full object-cover object-center"
              }
            />
            {mode === "set_thumbnail" && (
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#030D1A]/90 via-[#030D1A]/45 to-transparent px-2.5 py-2 flex items-end justify-between">
                <span className="text-[10px] font-serif font-semibold text-[#FFF4D4] truncate">
                  Service Agreement Cover
                </span>
                <span className="text-[9px] uppercase tracking-wider text-[#FFE394] px-1.5 py-0.5 rounded bg-[#07162B]/85 border border-[#C5A059]/50">
                  Clickable
                </span>
              </div>
            )}
          </div>

          {mode === "set_thumbnail" && (
            <div className="rounded-md bg-[#07162B]/90 border border-[#3A2C18]/80 px-2.5 py-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[10px] text-[#A69371] truncate">
                  Agreement Email Link Preview
                </p>
                <p className="text-[11px] font-semibold text-[#FFE394] underline truncate">
                  Open your service agreement
                </p>
              </div>
              <ExternalLink className="w-3.5 h-3.5 text-[#C5A059] shrink-0" />
            </div>
          )}

          {mode === "insert_image" && (
            <div className="rounded-md bg-[#0B1B34]/80 border border-[#3A2C18]/60 px-2.5 py-2 space-y-1">
              <div className="h-1.5 w-3/4 rounded bg-[#C6B697]/30" />
              <div className="h-1.5 w-1/2 rounded bg-[#C6B697]/20" />
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-lg border border-[#C5A059]/40 bg-[#05142B] p-3 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-[#07162B] border border-[#3A2C18] flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5 text-[#DFBE77]" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-[#FFF4D4] truncate">
              {asset.name}
            </p>
            <p className="text-[11px] text-[#A69371] truncate">
              {asset.mimeType} · {formatMediaBytes(asset.fileSize)}
            </p>
          </div>
        </div>
      )}

      {assetIsImage && showCropSelector && onCropPresetChange && (
        <div className="space-y-1">
          <p className="text-[10px] uppercase tracking-wider text-[#A69371]">
            Preview Frame Aspect
          </p>
          <div className="grid grid-cols-2 gap-1">
            {(["cover_16_9", "cover_3_2", "email_banner", "square"] as MediaCropPreset[]).map(
              (preset) => {
                const pSpec = CROP_PRESET_SPECS[preset];
                const active = cropPreset === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => onCropPresetChange(preset)}
                    className={`px-2 py-1 rounded text-[10px] font-medium border transition-all text-left truncate ${
                      active
                        ? "bg-gradient-to-r from-[#DFBE77] via-[#C5A059] to-[#9E7D3B] text-[#07162B] font-bold border-[#FFE394]/60"
                        : "bg-[#05142B] text-[#C6B697] border-[#3A2C18] hover:border-[#C5A059]/60"
                    }`}
                  >
                    {pSpec.label} ({pSpec.ratioLabel})
                  </button>
                );
              }
            )}
          </div>
        </div>
      )}

      {/* Asset metadata */}
      <div className="border-t border-[#3A2C18]/70 pt-2.5 space-y-1 text-[11px]">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[#A69371]">File Name</span>
          <span className="text-[#FFF4D4] font-medium truncate max-w-[165px]" title={asset.name}>
            {asset.name}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[#A69371]">Size</span>
          <span className="text-[#C6B697]">{formatMediaBytes(asset.fileSize)}</span>
        </div>
        {asset.width && asset.height ? (
          <div className="flex items-center justify-between gap-2">
            <span className="text-[#A69371]">Dimensions</span>
            <span className="text-[#C6B697]">
              {asset.width} × {asset.height}px
            </span>
          </div>
        ) : null}
        <div className="flex items-center justify-between gap-2">
          <span className="text-[#A69371]">Stable ID</span>
          <span className="font-mono text-[10px] text-[#DFBE77] truncate">
            {asset.publicId}
          </span>
        </div>
      </div>
    </div>
  );
}
