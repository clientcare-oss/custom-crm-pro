import React, { useId, useState, useEffect } from "react";
import { Archive } from "lucide-react";
import {
  WaypointField,
  WaypointPrimaryAction,
  WaypointSecondaryButton,
  WaypointWindow,
} from "@/components/ui/WaypointWindow";
import type { CatalogFolderItem } from "./serviceTypes";

interface CategoryModalProps {
  open: boolean;
  onClose: () => void;
  folder?: CatalogFolderItem | null;
  onSave: (data: { name: string; slug?: string; description?: string; color?: string; icon?: string }) => Promise<void>;
  onArchive?: (folderId: number) => Promise<void>;
  saving: boolean;
}

export const CategoryModal: React.FC<CategoryModalProps> = ({
  open,
  onClose,
  folder,
  onSave,
  onArchive,
  saving,
}) => {
  const formId = useId();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [icon, setIcon] = useState("folder");
  const [color, setColor] = useState("blue");

  useEffect(() => {
    if (open) {
      if (folder) {
        setName(folder.name);
        setSlug(folder.slug);
        setIcon(folder.icon || "folder");
        setColor(folder.color || "blue");
      } else {
        setName("");
        setSlug("");
        setIcon("folder");
        setColor("blue");
      }
    }
  }, [open, folder]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || saving) return;
    await onSave({
      name: name.trim(),
      slug: slug.trim() || undefined,
      icon,
      color,
    });
  };

  return (
    <WaypointWindow
      open={open}
      onOpenChange={(v) => !v && onClose()}
      title={folder ? "Edit Service Category" : "New Service Category"}
      variant="small"
      surface="ivory"
      showClip={false}
      preventClose={saving}
      data-testid="service-category-window"
      footerLeft={
        folder && onArchive ? (
          <button
            type="button"
            onClick={() => onArchive(folder.id)}
            disabled={saving}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F3D68A] hover:text-[#FFF4D4] cursor-pointer disabled:opacity-50"
          >
            <Archive className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Archive category</span>
          </button>
        ) : (
          <span>* Required fields</span>
        )
      }
      footer={
        <>
          <WaypointSecondaryButton onClick={onClose} disabled={saving}>
            Cancel
          </WaypointSecondaryButton>
          <WaypointPrimaryAction
            type="submit"
            form={formId}
            disabled={!name.trim()}
            isPending={saving}
            pendingLabel="Saving..."
          >
            {folder ? "Save changes" : "Create category"}
          </WaypointPrimaryAction>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-5">
        <WaypointField label="Category name" htmlFor={`${formId}-cat-name`} required>
          <input
            id={`${formId}-cat-name`}
            type="text"
            placeholder="e.g. State Complaints & Legal"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (!folder) {
                setSlug(
                  e.target.value
                    .toLowerCase()
                    .replace(/[^a-z0-9]+/g, "_")
                    .replace(/^_+|_+$/g, "")
                );
              }
            }}
            className="wp-input"
            required
          />
        </WaypointField>

        <WaypointField label="Slug identifier" htmlFor={`${formId}-cat-slug`}>
          <input
            id={`${formId}-cat-slug`}
            type="text"
            placeholder="e.g. state_complaints"
            value={slug}
            onChange={(e) =>
              setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))
            }
            className="wp-input font-mono text-sm"
          />
        </WaypointField>
      </form>
    </WaypointWindow>
  );
};
