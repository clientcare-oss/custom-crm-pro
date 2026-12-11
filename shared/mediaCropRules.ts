/**
 * shared/mediaCropRules.ts
 *
 * Single source of truth for Company Media Library destination crop ratios,
 * CSS aspect-ratio / object-fit rules, and photographer's masking-frame geometry.
 *
 * Shared across:
 * - PG-010-MED Company Media Library Destination Preview (MediaMaskingPreview)
 * - Shared "Choose from Library" Picker (MediaDestinationPreview)
 * - Rich-text Email & Template inline banner insertion (RichTextEditor, GmailComposeModal)
 * - Service Agreement Email HTML renderer (server/services/agreementEmailService.ts)
 * - Parent Portal Agreement Cover banner (AgreementsExperience.tsx)
 */

export const MEDIA_CROP_PRESET_KEYS = [
  "email_banner",
  "cover_16_9",
  "cover_3_2",
  "square",
  "natural",
] as const;

export type SharedMediaCropPreset = (typeof MEDIA_CROP_PRESET_KEYS)[number];

export interface DestinationCropRule {
  preset: SharedMediaCropPreset;
  label: string;
  shortLabel: string;
  ratioLabel: string;
  widthRatio: number;
  heightRatio: number;
  /** CSS aspect-ratio string used verbatim by real email & portal renderers */
  cssAspectRatio: string;
  /** Tailwind aspect utility class */
  aspectClass: string;
  /** CSS object-fit rule used verbatim by real renderers */
  objectFit: "cover" | "contain";
  /** CSS object-position rule used verbatim by real renderers */
  objectPosition: "center center";
  /** Reference rendered width in email/portal containers (px) */
  referenceWidthPx: number;
  description: string;
}

export const DESTINATION_CROP_RULES: Record<SharedMediaCropPreset, DestinationCropRule> = {
  email_banner: {
    preset: "email_banner",
    label: "Email banner",
    shortLabel: "Email Banner",
    ratioLabel: "16:6",
    widthRatio: 16,
    heightRatio: 6,
    cssAspectRatio: "16 / 6",
    aspectClass: "aspect-[16/6]",
    objectFit: "cover",
    objectPosition: "center center",
    referenceWidthPx: 600,
    description: "Wide email header & inline banner (600×225px, center-cropped)",
  },
  cover_16_9: {
    preset: "cover_16_9",
    label: "Agreement cover",
    shortLabel: "Agreement Cover",
    ratioLabel: "16:9",
    widthRatio: 16,
    heightRatio: 9,
    cssAspectRatio: "16 / 9",
    aspectClass: "aspect-video",
    objectFit: "cover",
    objectPosition: "center center",
    referenceWidthPx: 600,
    description: "Service Agreement email hero & Parent Portal cover (16:9, center-cropped)",
  },
  cover_3_2: {
    preset: "cover_3_2",
    label: "Compact cover (3:2)",
    shortLabel: "Compact Cover",
    ratioLabel: "3:2",
    widthRatio: 3,
    heightRatio: 2,
    cssAspectRatio: "3 / 2",
    aspectClass: "aspect-[3/2]",
    objectFit: "cover",
    objectPosition: "center center",
    referenceWidthPx: 600,
    description: "Compact agreement card cover (3:2, center-cropped)",
  },
  square: {
    preset: "square",
    label: "Square emblem (1:1)",
    shortLabel: "Square",
    ratioLabel: "1:1",
    widthRatio: 1,
    heightRatio: 1,
    cssAspectRatio: "1 / 1",
    aspectClass: "aspect-square",
    objectFit: "cover",
    objectPosition: "center center",
    referenceWidthPx: 320,
    description: "Square logo or badge crop (1:1, center-cropped)",
  },
  natural: {
    preset: "natural",
    label: "Original (uncropped)",
    shortLabel: "Original",
    ratioLabel: "Original",
    widthRatio: 16,
    heightRatio: 9,
    cssAspectRatio: "auto",
    aspectClass: "aspect-auto",
    objectFit: "contain",
    objectPosition: "center center",
    referenceWidthPx: 600,
    description: "Original uncropped dimensions",
  },
};

/**
 * Generates the exact inline CSS string applied to rendered <img> tags in outbound
 * emails so the email output matches the light-table masking preview pixel-for-pixel.
 */
export function buildDestinationImageInlineStyle(
  preset: SharedMediaCropPreset = "cover_16_9"
): string {
  const rule = DESTINATION_CROP_RULES[preset] || DESTINATION_CROP_RULES.cover_16_9;
  if (preset === "natural") {
    return `display:block;width:100%;max-width:${rule.referenceWidthPx}px;height:auto;object-fit:contain;object-position:center center;border:0;`;
  }
  return `display:block;width:100%;max-width:${rule.referenceWidthPx}px;height:auto;aspect-ratio:${rule.cssAspectRatio};object-fit:${rule.objectFit};object-position:${rule.objectPosition};border:0;`;
}

export interface MaskingFrameLayout {
  /** Brass aperture rectangle inside the stage (px) */
  frameWidth: number;
  frameHeight: number;
  frameLeft: number;
  frameTop: number;
  /** Full uncropped source image geometry centered behind & inside the aperture (px) */
  imageWidth: number;
  imageHeight: number;
  imageLeft: number;
  imageTop: number;
  /** Normalized crop ratios (0..1) representing how much of the original is visible */
  visibleWidthFraction: number;
  visibleHeightFraction: number;
  /** Target aspect ratio applied to the aperture */
  targetAspectRatio: number;
}

/**
 * Computes exact pixel geometry for the photographer's masking frame so that:
 * 1. The illuminated region inside the brass rails is mathematically identical
 *    to `aspect-ratio: targetRatio; object-fit: cover; object-position: center center`.
 * 2. The dimmed surrounding image aligns pixel-for-pixel across the brass rails.
 * 3. Both horizontal (wide-to-narrow) and vertical (tall-to-wide) crops are revealed cleanly.
 */
export function computeMaskingFrameLayout(params: {
  stageWidth: number;
  stageHeight: number;
  naturalWidth: number;
  naturalHeight: number;
  preset: SharedMediaCropPreset;
  horizontalMarginPx?: number;
  verticalMarginPx?: number;
}): MaskingFrameLayout {
  const stageW = Math.max(240, params.stageWidth);
  const stageH = Math.max(180, params.stageHeight);
  const natW = Math.max(1, params.naturalWidth || 1600);
  const natH = Math.max(1, params.naturalHeight || 900);
  const natAspect = natW / natH;

  const rule = DESTINATION_CROP_RULES[params.preset] || DESTINATION_CROP_RULES.cover_16_9;
  const targetAspect =
    params.preset === "natural" ? natAspect : rule.widthRatio / rule.heightRatio;

  const padX = params.horizontalMarginPx ?? (stageW < 640 ? 28 : 72);
  const padY = params.verticalMarginPx ?? (stageH < 260 ? 22 : 34);
  const maxW = Math.max(120, stageW - padX * 2);
  const maxH = Math.max(96, stageH - padY * 2);

  // Largest aperture matching targetAspect inside (maxW, maxH)
  let frameW = maxW;
  let frameH = frameW / targetAspect;
  if (frameH > maxH) {
    frameH = maxH;
    frameW = frameH * targetAspect;
  }

  const frameLeft = (stageW - frameW) / 2;
  const frameTop = (stageH - frameH) / 2;

  // Exact `object-fit: cover; object-position: center` scale for the source image relative to the aperture
  const coverScale = Math.max(frameW / natW, frameH / natH);
  const imageWidth = natW * coverScale;
  const imageHeight = natH * coverScale;
  const imageLeft = (stageW - imageWidth) / 2;
  const imageTop = (stageH - imageHeight) / 2;

  return {
    frameWidth: Math.round(frameW * 10) / 10,
    frameHeight: Math.round(frameH * 10) / 10,
    frameLeft: Math.round(frameLeft * 10) / 10,
    frameTop: Math.round(frameTop * 10) / 10,
    imageWidth: Math.round(imageWidth * 10) / 10,
    imageHeight: Math.round(imageHeight * 10) / 10,
    imageLeft: Math.round(imageLeft * 10) / 10,
    imageTop: Math.round(imageTop * 10) / 10,
    visibleWidthFraction: Math.min(1, frameW / imageWidth),
    visibleHeightFraction: Math.min(1, frameH / imageHeight),
    targetAspectRatio: targetAspect,
  };
}
