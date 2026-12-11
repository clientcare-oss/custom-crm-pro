import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  FileText,
  Download,
  ExternalLink,
  Copy,
  Pencil,
  FolderInput,
  Link2,
  ChevronDown,
} from "lucide-react";
import {
  DESTINATION_CROP_RULES,
  computeMaskingFrameLayout,
  type SharedMediaCropPreset,
} from "@shared/mediaCropRules";
import {
  formatMediaBytes,
  isMediaImage,
  type MediaAssetRecord,
} from "./mediaLibraryTypes";

interface MediaMaskingPreviewProps {
  asset: MediaAssetRecord;
  destination: SharedMediaCropPreset;
  onDestinationChange: (preset: SharedMediaCropPreset) => void;
  onRenameAsset: (asset: MediaAssetRecord) => void;
  onMoveAsset: (asset: MediaAssetRecord) => void;
  onCopyStableLink: (asset: MediaAssetRecord) => void;
}

const DESTINATION_OPTIONS: SharedMediaCropPreset[] = [
  "email_banner",
  "cover_16_9",
  "cover_3_2",
  "square",
];

export function MediaMaskingPreview({
  asset,
  destination,
  onDestinationChange,
  onRenameAsset,
  onMoveAsset,
  onCopyStableLink,
}: MediaMaskingPreviewProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [stageSize, setStageSize] = useState({ width: 1120, height: 340 });
  const [measuredNatural, setMeasuredNatural] = useState<{ w: number; h: number }>({
    w: asset.width || 1600,
    h: asset.height || 900,
  });

  useEffect(() => {
    setMeasuredNatural({
      w: asset.width || 1600,
      h: asset.height || 900,
    });
  }, [asset.publicId, asset.width, asset.height]);

  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const update = () => {
      if (el.clientWidth > 0 && el.clientHeight > 0) {
        setStageSize({ width: el.clientWidth, height: el.clientHeight });
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [asset.publicId]);

  const assetIsImage = isMediaImage(asset);
  const isPdf =
    asset.mimeType === "application/pdf" || /\.pdf$/i.test(asset.name);
  const activeRule =
    DESTINATION_CROP_RULES[destination] || DESTINATION_CROP_RULES.email_banner;

  const layout = useMemo(
    () =>
      computeMaskingFrameLayout({
        stageWidth: stageSize.width,
        stageHeight: stageSize.height,
        naturalWidth: measuredNatural.w,
        naturalHeight: measuredNatural.h,
        preset: destination,
      }),
    [stageSize.width, stageSize.height, measuredNatural.w, measuredNatural.h, destination]
  );

  // Smooth photographer-glide transition that respects prefers-reduced-motion
  const glideClass =
    "transition-[left,top,width,height] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none";

  return (
    <section
      aria-label="Destination preview"
      data-testid="media-destination-preview"
      className="w-full rounded-[10px] bg-[#122B47]/92 border border-[#2C4868]/85 p-3.5 sm:p-4 space-y-3 shadow-[0_12px_30px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.06)]"
    >
      {/* Single-Row Top Preview Controls Bar (positioned top-left/top-right, completely clear of bottom-right Crofty) */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 min-w-0">
          <h2
            className="text-base sm:text-[17px] font-semibold text-[#F6EFE0] tracking-wide shrink-0"
            style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
          >
            Destination preview
          </h2>

          <span className="h-4 w-px bg-[#C5A059]/35 shrink-0" aria-hidden="true" />

          {assetIsImage ? (
            <div className="relative inline-flex items-center">
              <select
                aria-label="Destination preview crop"
                data-testid="destination-preview-select"
                value={destination}
                onChange={(e) =>
                  onDestinationChange(e.target.value as SharedMediaCropPreset)
                }
                className="appearance-none h-8 sm:h-9 pl-3 pr-8 rounded-[6px] bg-[#000820] border border-[#2E4B6C] hover:border-[#C5A059]/75 focus:border-[#E8C87A] text-xs sm:text-[13px] font-medium text-[#F4ECE0] outline-none cursor-pointer shadow-[inset_0_2px_6px_rgba(0,0,0,0.65)] transition-colors"
              >
                {DESTINATION_OPTIONS.map((key) => {
                  const rule = DESTINATION_CROP_RULES[key];
                  return (
                    <option
                      key={key}
                      value={key}
                      className="bg-[#061529] text-[#F4ECE0]"
                    >
                      {rule.label}
                    </option>
                  );
                })}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-[#DFBE77] pointer-events-none absolute right-2.5" />
            </div>
          ) : (
            <span className="text-xs font-medium text-[#DFBE77] px-2.5 py-1 rounded-[5px] bg-[#000820] border border-[#284363]">
              {isPdf ? "PDF Document Preview" : "File Details"}
            </span>
          )}

          {assetIsImage && (
            <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded bg-[#000820] border border-[#284363] text-[11px] font-mono text-[#FFE394] shrink-0">
              {activeRule.ratioLabel}
            </span>
          )}
        </div>

        {/* Compact Asset Quick Actions (top-right, clear of Crofty) */}
        <div className="flex flex-wrap items-center gap-1.5 text-xs shrink-0">
          {(asset.usageCount ?? 0) > 0 && (
            <span className="inline-flex items-center gap-1 px-2 h-8 rounded-[5px] bg-[#000820] border border-[#C5A059]/40 text-[11px] text-[#FFE394]">
              <Link2 className="w-3 h-3" />
              {asset.usageCount}
            </span>
          )}
          <button
            type="button"
            onClick={() => onRenameAsset(asset)}
            className="inline-flex items-center gap-1 px-2.5 h-8 rounded-[5px] bg-[#000820] border border-[#284363] text-[#EAE2CF] hover:border-[#C5A059] hover:text-[#FFE394] transition-colors cursor-pointer"
          >
            <Pencil className="w-3 h-3" />
            <span>Rename</span>
          </button>
          <button
            type="button"
            onClick={() => onMoveAsset(asset)}
            className="inline-flex items-center gap-1 px-2.5 h-8 rounded-[5px] bg-[#000820] border border-[#284363] text-[#EAE2CF] hover:border-[#C5A059] hover:text-[#FFE394] transition-colors cursor-pointer"
          >
            <FolderInput className="w-3 h-3" />
            <span>Move</span>
          </button>
          <button
            type="button"
            onClick={() => onCopyStableLink(asset)}
            className="inline-flex items-center gap-1 px-2.5 h-8 rounded-[5px] bg-[#000820] border border-[#284363] text-[#EAE2CF] hover:border-[#C5A059] hover:text-[#FFE394] transition-colors cursor-pointer"
            title="Copy stable asset link (survives rename & move)"
          >
            <Copy className="w-3 h-3" />
            <span className="hidden sm:inline">Copy Link</span>
          </button>
        </div>
      </div>

      {/* Stage Area */}
      {assetIsImage ? (
        <div
          ref={stageRef}
          data-testid="masking-frame-stage"
          data-destination={destination}
          data-aspect-ratio={activeRule.cssAspectRatio}
          className="relative w-full h-[220px] sm:h-[245px] xl:h-[295px] rounded-[8px] bg-[#000820] border border-[#233B57] overflow-hidden select-none shadow-[inset_0_4px_20px_rgba(0,0,0,0.88)]"
        >
          {/* Ambient dimmed stage backdrop when photo is narrower than full stage */}
          <img
            src={asset.url}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover object-center opacity-20 blur-[10px] scale-105 pointer-events-none"
          />
          <div
            className="absolute inset-0 bg-[#000820]/70 pointer-events-none"
            aria-hidden="true"
          />

          {/* Layer 1: Full uncropped original photo, dimmed outside the brass masking frame */}
          <img
            src={asset.url}
            alt={asset.name}
            onLoad={(e) => {
              const el = e.currentTarget;
              if (el.naturalWidth > 0 && el.naturalHeight > 0) {
                setMeasuredNatural({ w: el.naturalWidth, h: el.naturalHeight });
              }
            }}
            style={{
              left: `${layout.imageLeft}px`,
              top: `${layout.imageTop}px`,
              width: `${layout.imageWidth}px`,
              height: `${layout.imageHeight}px`,
            }}
            className={`absolute max-w-none pointer-events-none brightness-[0.38] saturate-[0.72] ${glideClass}`}
          />

          {/* Subtle vertical brass alignment guide hairlines extending top-to-bottom from the frame rails */}
          <div
            aria-hidden="true"
            style={{ left: `${layout.frameLeft}px` }}
            className={`absolute top-0 bottom-0 w-px bg-gradient-to-b from-[#DFBE77]/15 via-[#DFBE77]/45 to-[#DFBE77]/15 pointer-events-none ${glideClass}`}
          />
          <div
            aria-hidden="true"
            style={{ left: `${layout.frameLeft + layout.frameWidth}px` }}
            className={`absolute top-0 bottom-0 w-px bg-gradient-to-b from-[#DFBE77]/15 via-[#DFBE77]/45 to-[#DFBE77]/15 pointer-events-none ${glideClass}`}
          />

          {/* Layer 2: Illuminated destination crop aperture (pixel-identical to real renderer) */}
          <div
            data-testid="masking-frame-aperture"
            data-preset={destination}
            style={{
              left: `${layout.frameLeft}px`,
              top: `${layout.frameTop}px`,
              width: `${layout.frameWidth}px`,
              height: `${layout.frameHeight}px`,
            }}
            className={`absolute overflow-hidden ${glideClass}`}
          >
            <img
              src={asset.url}
              alt={`${asset.name} — ${activeRule.label} preview`}
              style={{
                left: `${layout.imageLeft - layout.frameLeft}px`,
                top: `${layout.imageTop - layout.frameTop}px`,
                width: `${layout.imageWidth}px`,
                height: `${layout.imageHeight}px`,
              }}
              className={`absolute max-w-none pointer-events-none ${glideClass}`}
            />
          </div>

          {/* Layer 3: Slim Brushed-Brass Photographer's Masking Frame + Side Grips */}
          <div
            aria-hidden="true"
            data-testid="masking-frame-brass-rails"
            style={{
              left: `${layout.frameLeft}px`,
              top: `${layout.frameTop}px`,
              width: `${layout.frameWidth}px`,
              height: `${layout.frameHeight}px`,
            }}
            className={`absolute pointer-events-none border-[1.5px] border-[#E7C97D] shadow-[0_0_24px_rgba(223,190,119,0.22),inset_0_0_0_1px_rgba(255,248,220,0.22)] ${glideClass}`}
          >
            {/* Left tactile fluted brass rail grip */}
            <div className="absolute -left-[6px] top-1/2 -translate-y-1/2 w-[11px] h-[34px] rounded-[4px] bg-gradient-to-r from-[#B89042] via-[#F2D896] to-[#A67F34] border border-[#FFF3CD]/80 shadow-[0_2px_8px_rgba(0,0,0,0.85)] flex items-center justify-center gap-[2px]">
              <span className="w-[1px] h-4 bg-[#5E4416]/75 rounded-full" />
              <span className="w-[1px] h-4 bg-[#5E4416]/75 rounded-full" />
            </div>

            {/* Right tactile fluted brass rail grip */}
            <div className="absolute -right-[6px] top-1/2 -translate-y-1/2 w-[11px] h-[34px] rounded-[4px] bg-gradient-to-r from-[#B89042] via-[#F2D896] to-[#A67F34] border border-[#FFF3CD]/80 shadow-[0_2px_8px_rgba(0,0,0,0.85)] flex items-center justify-center gap-[2px]">
              <span className="w-[1px] h-4 bg-[#5E4416]/75 rounded-full" />
              <span className="w-[1px] h-4 bg-[#5E4416]/75 rounded-full" />
            </div>
          </div>

          {/* Subtle bottom-left technical badge (stays clear of bottom-right Crofty) */}
          <div className="absolute bottom-2.5 left-3 px-2.5 py-1 rounded-[5px] bg-[#000820]/80 border border-[#284363]/80 text-[11px] text-[#DFD5BE] backdrop-blur-[2px] pointer-events-none">
            <span>{measuredNatural.w} × {measuredNatural.h}px</span>
            <span className="mx-1.5 text-[#C5A059]/60">·</span>
            <span>{formatMediaBytes(asset.fileSize)}</span>
            <span className="mx-1.5 text-[#C5A059]/60">·</span>
            <span className="text-[#FFE394]">Original intact</span>
          </div>
        </div>
      ) : (
        /* Document Preview / File Details */
        <div
          data-testid="media-document-preview"
          className="rounded-[8px] bg-[#000820] border border-[#233B57] overflow-hidden"
        >
          {isPdf ? (
            <div className="flex flex-col">
              <div className="px-4 py-2.5 border-b border-[#1E3550] bg-[#061529] flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-[#EAE2CF]">
                  <FileText className="w-4 h-4 text-[#DFBE77]" />
                  <span className="font-medium">{asset.name}</span>
                  <span className="text-[#9AA8BA]">
                    · {formatMediaBytes(asset.fileSize)} · {asset.publicId}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href={asset.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[5px] bg-[#122B47] border border-[#C5A059]/50 text-[#FFE394] hover:brightness-110"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Open PDF
                  </a>
                  <a
                    href={`${asset.url}?download=1`}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[5px] bg-[#000820] border border-[#284363] text-[#EAE2CF] hover:border-[#C5A059]"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download
                  </a>
                </div>
              </div>
              <iframe
                src={asset.url}
                title={asset.name}
                className="w-full h-[320px] sm:h-[380px] bg-white"
              />
            </div>
          ) : (
            <div className="p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4 min-w-0">
                <div className="w-14 h-14 rounded-[8px] bg-[#122B47] border border-[#C5A059]/45 flex items-center justify-center shrink-0">
                  <FileText className="w-7 h-7 text-[#DFBE77]" />
                </div>
                <div className="min-w-0 space-y-1">
                  <p className="text-base font-semibold text-[#F6EFE0] truncate">
                    {asset.name}
                  </p>
                  <p className="text-xs text-[#C6B697]">
                    {asset.mimeType} · {formatMediaBytes(asset.fileSize)} · Stable ID:{" "}
                    <code className="text-[#FFE394]">{asset.publicId}</code>
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0 pr-16 sm:pr-20">
                <a
                  href={`${asset.url}?download=1`}
                  className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-[6px] text-xs font-semibold bg-gradient-to-b from-[#EED28E] via-[#D4AE60] to-[#B68E42] text-[#081322]"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download File
                </a>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
