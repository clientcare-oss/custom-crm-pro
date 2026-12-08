import React, { useRef, useState } from "react";
import { Camera, Loader2, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export interface StudentPolaroidPhotoProps {
  studentId?: number | null;
  studentFirstName?: string;
  studentFullName: string;
  studentInitials?: string;
  variant: "portal" | "advocate" | "binder";
  canUpload?: boolean;
}

/** Compresses and center-crops any selected image to a crisp 640x640 JPEG data URL. */
async function compressImageToDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Please select an image file (JPG, PNG, or WebP).");
  }

  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.onload = () => {
      const src = String(reader.result || "");
      const img = new Image();
      img.onerror = () => reject(new Error("Unsupported or corrupted image file."));
      img.onload = () => {
        const size = 640;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(src);
          return;
        }
        const minSide = Math.min(img.width, img.height);
        const sx = Math.max(0, (img.width - minSide) / 2);
        const sy = Math.max(0, (img.height - minSide) / 2);
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL("image/jpeg", 0.86));
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

/** 4K cast antique-brass bulldog clip gripping the top center edge of the Polaroid. */
function BrassBulldogClip({ className = "" }: { className?: string }) {
  return (
    <img
      src="/assets/polaroid/brass-bulldog-clip-4k.png"
      alt=""
      aria-hidden="true"
      draggable={false}
      className={className}
    />
  );
}

/**
 * Shared Brass-Clipped Polaroid Frame:
 * - On Client Portal (`portal`), invites parents to upload a family photo so their advocate gets to know them.
 * - On Advocate Student Workspace (`advocate`), replaces the gold initials badge when a photo exists.
 * - On Records Review Engine (`binder`), pins cleanly onto the parchment Student Profile page.
 */
export function StudentPolaroidPhoto({
  studentId,
  studentFirstName,
  studentFullName,
  studentInitials = "S",
  variant,
  canUpload = true,
}: StudentPolaroidPhotoProps) {
  const validId = Number(studentId);
  const enabled = Number.isFinite(validId) && validId > 0;
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  const utils = trpc.useUtils();
  const { data } = trpc.studentPhotos.get.useQuery(
    { studentContactId: validId },
    { enabled }
  );
  const photo = data?.photo ?? null;

  const uploadMutation = trpc.studentPhotos.upload.useMutation({
    onSuccess: () => {
      if (enabled) {
        utils.studentPhotos.get.invalidate({ studentContactId: validId });
      }
      toast.success(
        variant === "portal"
          ? `Photo saved! Your advocate can now see ${studentFirstName || studentFullName}'s picture.`
          : `Student photo updated for ${studentFirstName || studentFullName}.`
      );
    },
    onError: (err) => {
      toast.error(err.message || "Could not save student photo.");
    },
  });

  const removeMutation = trpc.studentPhotos.remove.useMutation({
    onSuccess: () => {
      if (enabled) {
        utils.studentPhotos.get.invalidate({ studentContactId: validId });
      }
      setPreviewOpen(false);
      toast.success("Student photo removed.");
    },
    onError: (err) => {
      toast.error(err.message || "Could not remove photo.");
    },
  });

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !enabled) return;
    try {
      const dataUrl = await compressImageToDataUrl(file);
      uploadMutation.mutate({
        studentContactId: validId,
        dataUrl,
        fileName: file.name,
      });
    } catch (err: any) {
      toast.error(err?.message || "Invalid image selected.");
    }
  };

  const triggerPicker = () => {
    if (!enabled) {
      toast.info("Select a saved student record first to attach a photo.");
      return;
    }
    inputRef.current?.click();
  };

  const firstName = studentFirstName || studentFullName.split(" ")[0] || "your child";

  // Advocate Dossier Initials Fallback when NO photo is uploaded yet
  if (variant === "advocate" && !photo) {
    return (
      <>
        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={handleFileChange}
        />
        <button
          type="button"
          onClick={triggerPicker}
          disabled={uploadMutation.isPending}
          title={`Upload photo for ${studentFullName}`}
          className="group relative mb-1.5 mt-0.5 cursor-pointer focus:outline-none"
        >
          <div className="w-16 h-16 sm:w-18 sm:h-18 rounded-full border-2 border-[#D4AF37] bg-gradient-to-br from-[#122847] to-[#081628] flex items-center justify-center text-[#F4D068] font-bold text-xl shadow-[0_0_20px_rgba(212,175,55,0.4)] ring-4 ring-[#081b35]/50 transition-transform group-hover:scale-105">
            {uploadMutation.isPending ? (
              <Loader2 className="w-5 h-5 animate-spin text-[#F4D068]" />
            ) : (
              studentInitials
            )}
          </div>
          {canUpload && (
            <span className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-[#091b34] border border-[#D4AF37] flex items-center justify-center text-[#FFE394] shadow-md group-hover:bg-[#143463]">
              <Camera className="w-3 h-3" />
            </span>
          )}
        </button>
      </>
    );
  }

  const sizeClass =
    variant === "portal"
      ? "w-[116px] sm:w-[132px]"
      : variant === "advocate"
      ? "w-[104px] sm:w-[114px]"
      : "w-[8.2cqw]";

  const isBinder = variant === "binder";

  const promptTitle =
    variant === "portal"
      ? `Help your advocate learn your student — upload a photo of ${firstName}`
      : `View or update ${firstName}'s photo`;

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={handleFileChange}
      />

      <div
        className={`relative shrink-0 ${
          isBinder ? "pt-[1.15cqw]" : "pt-4"
        } ${variant === "advocate" ? "mb-2 mt-1" : ""}`}
      >
        {/* 4K Antique Brass Clip gripping the top center edge of the square Polaroid frame */}
        <BrassBulldogClip
          className={`pointer-events-none absolute left-1/2 -translate-x-1/2 z-20 object-contain drop-shadow-[0_3px_5px_rgba(0,0,0,0.7)] ${
            isBinder ? "-top-[0.25cqw] w-[2.3cqw] h-[2.3cqw]" : "-top-1 w-8 h-8"
          }`}
        />

        <button
          type="button"
          onClick={() => (photo ? setPreviewOpen(true) : triggerPicker())}
          disabled={uploadMutation.isPending}
          title={promptTitle}
          data-testid={`student-polaroid-${variant}`}
          className={`group relative block ${sizeClass} wp-rre-polaroid-paper ${
            isBinder ? "p-[0.38cqw] pb-[0.95cqw]" : "p-[6px] pb-[18px]"
          } border border-[#C6B18B] shadow-[0_14px_28px_rgba(0,0,0,0.65),0_2px_6px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.88)] -rotate-2 hover:rotate-0 transition-transform duration-200 cursor-pointer text-left rounded-none`}
        >
          <div className="relative w-full aspect-square bg-[#18273D] border border-[#3E301B]/45 overflow-hidden flex items-center justify-center rounded-none">
            {uploadMutation.isPending ? (
              <div className="flex flex-col items-center gap-1 text-[#FFE394] p-2 text-center">
                <Loader2 className="w-5 h-5 animate-spin" />
                <span className="text-[9px] font-medium">Saving…</span>
              </div>
            ) : photo ? (
              <>
                <img
                  src={photo.photoUrl}
                  alt={studentFullName}
                  className="w-full h-full object-cover"
                />
                {canUpload && (
                  <span className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-1 text-[10px] font-semibold text-[#FFF4D4]">
                    <Camera className="w-4 h-4" />
                    <span>View / Change</span>
                  </span>
                )}
              </>
            ) : (
              <div className="w-full h-full bg-gradient-to-b from-[#0E2444] to-[#081529] flex flex-col items-center justify-center px-2 text-center gap-1.5">
                <div className="w-7 h-7 rounded-full border border-[#D4AF37]/75 bg-[#122E57] flex items-center justify-center text-[#FFE394] shadow-sm">
                  <Upload className="w-3.5 h-3.5" />
                </div>
                <span className="text-[9.5px] leading-tight font-medium text-[#F5E6C4]">
                  {variant === "portal"
                    ? "Help your advocate learn your student"
                    : "Upload student photo"}
                </span>
                <span className="px-2 py-0.5 bg-[#D4AF37] text-[#07162B] font-bold text-[8.5px] uppercase tracking-wider">
                  Add Photo
                </span>
              </div>
            )}
          </div>

          {/* Warm handwritten Polaroid bottom chin */}
          {!isBinder && (
            <div className="mt-1.5 px-0.5 flex items-center justify-center">
              <span className="font-serif italic text-[9.5px] leading-none text-[#4A3B22] truncate">
                {photo ? studentFirstName || studentFullName : "Upload Student Photo"}
              </span>
            </div>
          )}
        </button>
      </div>

      {/* Preview / Replace / Remove Modal */}
      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="bg-[#06152B] border border-[#C5A059]/60 text-[#FFF4D4] max-w-sm">
          <DialogHeader>
            <DialogTitle className="font-serif text-lg text-[#FFF4D4]">
              {studentFullName}
            </DialogTitle>
            <DialogDescription className="text-xs text-[#C6B697]">
              {photo?.uploadedByName
                ? `Uploaded by ${photo.uploadedByName} (${photo.uploadedByRole === "parent" ? "Family Portal" : "Advocate Team"})`
                : "Shared across Parent Portal & Advocate Student Profile"}
            </DialogDescription>
          </DialogHeader>

          {photo && (
            <div className="mx-auto my-2 bg-gradient-to-b from-[#FAF5EA] to-[#E4D7BB] p-3 pb-7 border border-[#C6B18B] shadow-xl max-w-[260px] w-full rounded-none">
              <img
                src={photo.photoUrl}
                alt={studentFullName}
                className="w-full aspect-square object-cover border border-[#3E301B]/30"
              />
              <p className="text-center font-serif italic text-xs text-[#4A3B22] mt-2">
                {studentFullName}
              </p>
            </div>
          )}

          {canUpload && (
            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={triggerPicker}
                disabled={uploadMutation.isPending}
                className="flex-1 inline-flex items-center justify-center gap-1.5 h-9 rounded-lg bg-gradient-to-r from-[#DFBE77] via-[#C5A059] to-[#9E7D3B] text-[#07162B] font-bold text-xs cursor-pointer hover:brightness-105"
              >
                <Camera className="w-3.5 h-3.5" />
                Change Photo
              </button>
              <button
                type="button"
                onClick={() => enabled && removeMutation.mutate({ studentContactId: validId })}
                disabled={removeMutation.isPending}
                className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg border border-rose-500/40 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20 text-xs font-medium cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Remove
              </button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
