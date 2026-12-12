import React, { useState, useRef, useEffect, useCallback } from "react";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import VoiceInput from "@/components/VoiceInput";
import VoiceTextarea from "@/components/VoiceTextarea";
import {
  WaypointField,
  WaypointFormSection,
  WaypointPrimaryAction,
  WaypointSecondaryButton,
  WaypointSelectionKeys,
  WaypointWindow,
} from "@/components/ui/WaypointWindow";
import {
  Brain,
  X,
  Tag,
  ArrowRight,
  Loader2,
  ImagePlus,
  Image as ImageIcon,
} from "lucide-react";
import BrainDumpImageStrip from "./BrainDumpImageStrip";
import { BrainItem, Status, Priority, STATUS_CONFIG, PRIORITY_CONFIG, DEFAULT_CATEGORIES } from "./types";
import { uploadImageFile } from "./uploadImage";

export default function BrainDumpEditDialog({
  item,
  open,
  onClose,
  onSave,
  allCategories,
}: {
  item: BrainItem | null;
  open: boolean;
  onClose: () => void;
  onSave: (data: Partial<BrainItem> & { id: number }) => void;
  allCategories: string[];
}) {
  const [title, setTitle] = useState(item?.title ?? "");
  const [body, setBody] = useState(item?.body ?? "");
  const [category, setCategory] = useState(item?.category ?? "General");
  const [customCat, setCustomCat] = useState("");
  const [status, setStatus] = useState<Status>(item?.status ?? "not_started");
  const [priority, setPriority] = useState<Priority>(item?.priority ?? "medium");
  const [nextStep, setNextStep] = useState(item?.nextStep ?? "");
  const [tagInput, setTagInput] = useState("");
  const [tags, setTags] = useState<string[]>(item?.tags ?? []);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const utils = trpc.useUtils();

  const { data: images = [], refetch: refetchImages } = trpc.brainDumpImages.listByItem.useQuery(
    { brainDumpItemId: item?.id ?? 0 },
    { enabled: !!item && open, refetchOnWindowFocus: false }
  );

  const uploadImageMutation = trpc.brainDumpImages.upload.useMutation({
    onSuccess: () => {
      refetchImages();
      utils.brainDumpImages.listByItem.invalidate({ brainDumpItemId: item?.id ?? 0 });
    },
    onError: (e) => toast.error(`Failed to save image: ${e.message}`),
  });

  const deleteImageMutation = trpc.brainDumpImages.delete.useMutation({
    onSuccess: () => {
      refetchImages();
      utils.brainDumpImages.listByItem.invalidate({ brainDumpItemId: item?.id ?? 0 });
    },
    onError: (e) => toast.error(`Failed to delete image: ${e.message}`),
  });

  useEffect(() => {
    if (item) {
      setTitle(item.title);
      setBody(item.body ?? "");
      setCategory(item.category);
      setStatus(item.status);
      setPriority(item.priority);
      setNextStep(item.nextStep ?? "");
      setTags(item.tags ?? []);
      setCustomCat("");
      setTagInput("");
    }
  }, [item, open]);

  const handleImageFiles = useCallback(
    async (files: FileList | File[]) => {
      if (!item) return;
      const imageFiles = Array.from(files).filter((f) => f.type.startsWith("image/"));
      if (!imageFiles.length) return;
      setIsUploadingImage(true);
      try {
        for (const file of imageFiles) {
          const url = await uploadImageFile(file);
          await uploadImageMutation.mutateAsync({ brainDumpItemId: item.id, imageUrl: url });
        }
        toast.success(`${imageFiles.length} image${imageFiles.length > 1 ? "s" : ""} attached`);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Image upload failed");
      } finally {
        setIsUploadingImage(false);
      }
    },
    [item, uploadImageMutation]
  );

  const handlePaste = useCallback(
    (e: React.ClipboardEvent) => {
      const files = e.clipboardData?.files;
      if (files && files.length > 0) {
        const imageFiles = Array.from(files).filter((f) => f.type.startsWith("image/"));
        if (imageFiles.length > 0) {
          e.preventDefault();
          handleImageFiles(imageFiles);
        }
      }
    },
    [handleImageFiles]
  );

  const addTag = () => {
    const t = tagInput.trim();
    if (t && !tags.includes(t)) setTags([...tags, t]);
    setTagInput("");
  };

  const handleSave = () => {
    if (!item) return;
    const finalCategory = customCat.trim() || category;
    onSave({
      id: item.id,
      title,
      body: body || null,
      category: finalCategory,
      status,
      priority,
      nextStep: nextStep || null,
      tags,
    });
    onClose();
  };

  if (!item) return null;

  const cats = Array.from(new Set([...DEFAULT_CATEGORIES, ...allCategories]));

  return (
    <WaypointWindow
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title="Edit Idea"
      variant="medium"
      surface="ivory"
      showClip
      usePlaceMarker
      data-testid="braindump-edit-window"
      footerLeft={<span>Ctrl+V pastes screenshots directly into this idea</span>}
      footer={
        <>
          <WaypointSecondaryButton onClick={onClose}>Cancel</WaypointSecondaryButton>
          <WaypointPrimaryAction onClick={handleSave} disabled={!title.trim()}>
            Save changes
          </WaypointPrimaryAction>
        </>
      }
    >
      <div className="space-y-6" onPaste={handlePaste}>
        <WaypointFormSection sectionId="idea-core" heading="Idea details" showExtendingRule>
          <div data-waypoint-row="idea-title">
            <WaypointField label="Title" required>
              <VoiceInput
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Idea title…"
                className="wp-input"
                autoFocus
              />
            </WaypointField>
          </div>

          <div data-waypoint-row="idea-body">
            <WaypointField label="Details & context">
              <VoiceTextarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Details, context, or notes… (optional)"
                className="wp-textarea min-h-[85px] leading-relaxed"
              />
            </WaypointField>
          </div>

          <div data-waypoint-row="idea-classification" className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div className="space-y-2">
              <WaypointField label="Category">
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="wp-select"
                >
                  {cats.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </WaypointField>
              <VoiceInput
                value={customCat}
                onChange={(e) => setCustomCat(e.target.value)}
                placeholder="Or custom category…"
                className="wp-input !h-10 text-sm"
              />
            </div>

            <WaypointField label="Priority">
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as Priority)}
                className="wp-select"
              >
                {(["low", "medium", "high", "urgent"] as Priority[]).map((p) => (
                  <option key={p} value={p}>
                    {PRIORITY_CONFIG[p].label}
                  </option>
                ))}
              </select>
            </WaypointField>
          </div>

          <div data-waypoint-row="idea-status">
            <span className="wp-field-label">Status</span>
            <WaypointSelectionKeys
              ariaLabel="Status"
              value={status}
              onChange={(v) => setStatus(v as Status)}
              options={(["not_started", "in_progress", "done", "archived"] as Status[]).map((s) => ({
                label: STATUS_CONFIG[s].label,
                value: s,
              }))}
            />
          </div>
        </WaypointFormSection>

        <div className="wp-doc-divider" aria-hidden="true" />

        <WaypointFormSection sectionId="idea-action" heading="Next step & attachments" showExtendingRule>
          <div data-waypoint-row="idea-next-step">
            <WaypointField label="Next step">
              <VoiceInput
                value={nextStep}
                onChange={(e) => setNextStep(e.target.value)}
                placeholder="What's the immediate next action?"
                className="wp-input"
              />
            </WaypointField>
          </div>

          <div data-waypoint-row="idea-tags" className="space-y-2">
            <span className="wp-field-label flex items-center gap-1.5">
              <Tag className="h-3.5 w-3.5 text-[#8A631B]" /> Tags
            </span>
            <div className="flex gap-2.5">
              <VoiceInput
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addTag())}
                placeholder="Add tag, press Enter…"
                className="wp-input"
              />
              <Button
                type="button"
                variant="outline"
                onClick={addTag}
                className="h-12 px-4 bg-[#FCFAF6] border-[#101A30]/35 text-[#101A30] hover:bg-[#EFE6D6]"
              >
                Add
              </Button>
            </div>
            {tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {tags.map((t) => (
                  <span
                    key={t}
                    className="inline-flex items-center gap-1 text-xs bg-[#122B47] text-[#FFF4D4] border border-[#C5A059]/50 px-2.5 py-1 rounded-md font-medium"
                  >
                    #{t}
                    <button
                      type="button"
                      onClick={() => setTags(tags.filter((x) => x !== t))}
                      className="text-[#C8D4E6] hover:text-rose-300 ml-0.5 cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Image Attachments */}
          <div data-waypoint-row="idea-images" className="space-y-2.5 pt-2 border-t border-[#101A30]/15">
            <div className="flex items-center justify-between">
              <span className="wp-field-label !mb-0 flex items-center gap-1.5">
                <ImageIcon className="h-4 w-4 text-[#122B47]" /> Images &amp; screenshots
              </span>
              <span className="text-xs text-[#4B5870]">Paste image with Ctrl+V</span>
            </div>

            <BrainDumpImageStrip
              images={images as { id: number; imageUrl: string }[]}
              onDelete={(id) => deleteImageMutation.mutate({ imageId: id })}
            />

            <div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="text-xs gap-1.5 h-9 bg-[#FCFAF6] border-[#101A30]/30 text-[#101A30] hover:bg-[#EFE6D6]"
                disabled={isUploadingImage}
                onClick={() => fileInputRef.current?.click()}
              >
                {isUploadingImage ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ImagePlus className="h-3.5 w-3.5" />
                )}
                {isUploadingImage ? "Uploading…" : "Add image file"}
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => e.target.files && handleImageFiles(e.target.files)}
              />
            </div>
          </div>
        </WaypointFormSection>
      </div>
    </WaypointWindow>
  );
}
