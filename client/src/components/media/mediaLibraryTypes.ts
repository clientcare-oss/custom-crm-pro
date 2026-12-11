import {
  DESTINATION_CROP_RULES,
  type SharedMediaCropPreset,
} from "@shared/mediaCropRules";

export type MediaCropPreset = SharedMediaCropPreset;

export type MediaPickerMode = "insert_image" | "attach_file" | "set_thumbnail";

export interface MediaFolderRecord {
  id: number;
  companyId: string;
  parentFolderId: number | null;
  name: string;
  createdBy: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface MediaAssetRecord {
  id: number;
  publicId: string;
  companyId: string;
  folderId: number | null;
  name: string;
  originalFileName: string;
  mimeType: string;
  assetKind: "image" | "document";
  fileSize: number;
  storageKey: string;
  url: string;
  width: number | null;
  height: number | null;
  uploadedBy: number | null;
  createdAt: string;
  updatedAt: string;
  usageCount?: number;
}

export function isMediaImage(asset: Pick<MediaAssetRecord, "assetKind" | "mimeType">): boolean {
  return asset.assetKind === "image" || String(asset.mimeType || "").startsWith("image/");
}

export interface ResolvedAgreementCover {
  asset: MediaAssetRecord | null;
  assetPublicId: string | null;
  assetUrl: string | null;
  source: "agreement_override" | "template_default" | "none";
  showInParentPortal: boolean;
  cropPreset: MediaCropPreset;
  templateDefaultAsset: MediaAssetRecord | null;
  templateDefaultShowInPortal: boolean;
  overrideMode: "inherit" | "override" | "none";
  portalVisibilityOverride: "inherit" | "show" | "hide";
}

export const CROP_PRESET_SPECS: Record<
  MediaCropPreset,
  {
    label: string;
    ratioLabel: string;
    aspectClass: string;
    description: string;
  }
> = {
  cover_16_9: {
    label: DESTINATION_CROP_RULES.cover_16_9.shortLabel,
    ratioLabel: DESTINATION_CROP_RULES.cover_16_9.ratioLabel,
    aspectClass: DESTINATION_CROP_RULES.cover_16_9.aspectClass,
    description: DESTINATION_CROP_RULES.cover_16_9.description,
  },
  cover_3_2: {
    label: DESTINATION_CROP_RULES.cover_3_2.shortLabel,
    ratioLabel: DESTINATION_CROP_RULES.cover_3_2.ratioLabel,
    aspectClass: DESTINATION_CROP_RULES.cover_3_2.aspectClass,
    description: DESTINATION_CROP_RULES.cover_3_2.description,
  },
  email_banner: {
    label: DESTINATION_CROP_RULES.email_banner.shortLabel,
    ratioLabel: DESTINATION_CROP_RULES.email_banner.ratioLabel,
    aspectClass: DESTINATION_CROP_RULES.email_banner.aspectClass,
    description: DESTINATION_CROP_RULES.email_banner.description,
  },
  square: {
    label: DESTINATION_CROP_RULES.square.shortLabel,
    ratioLabel: DESTINATION_CROP_RULES.square.ratioLabel,
    aspectClass: DESTINATION_CROP_RULES.square.aspectClass,
    description: DESTINATION_CROP_RULES.square.description,
  },
  natural: {
    label: DESTINATION_CROP_RULES.natural.shortLabel,
    ratioLabel: DESTINATION_CROP_RULES.natural.ratioLabel,
    aspectClass: DESTINATION_CROP_RULES.natural.aspectClass,
    description: DESTINATION_CROP_RULES.natural.description,
  },
};

export function formatMediaBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export async function readFileAsMediaUploadPayload(file: File): Promise<{
  fileName: string;
  mimeType: string;
  base64Data: string;
  width?: number | null;
  height?: number | null;
}> {
  const base64Data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      const idx = result.indexOf(",");
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.readAsDataURL(file);
  });

  let width: number | null = null;
  let height: number | null = null;
  if (file.type.startsWith("image/")) {
    try {
      const dims = await new Promise<{ w: number; h: number }>((resolve, reject) => {
        const img = new Image();
        const objectUrl = URL.createObjectURL(file);
        img.onload = () => {
          URL.revokeObjectURL(objectUrl);
          resolve({ w: img.naturalWidth, h: img.naturalHeight });
        };
        img.onerror = () => {
          URL.revokeObjectURL(objectUrl);
          reject(new Error("Image dimension probe failed"));
        };
        img.src = objectUrl;
      });
      width = dims.w;
      height = dims.h;
    } catch {}
  }

  return {
    fileName: file.name,
    mimeType: file.type || "application/octet-stream",
    base64Data,
    width,
    height,
  };
}
