import React, { useEffect, useState } from "react";
import { Mail, FolderPlus, Save, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import RichTextEditor from "@/components/RichTextEditor";
import type { MediaAssetRecord } from "@/components/media/mediaLibraryTypes";

export const FOLDER_COLORS: {
  value: string;
  label: string;
  bg: string;
  text: string;
  dot: string;
}[] = [
  { value: "blue-light", label: "Light Blue", bg: "bg-[#020A17] border border-[#3A2C18]", text: "text-blue-300", dot: "bg-blue-400" },
  { value: "blue", label: "Blue", bg: "bg-[#020A17] border border-[#3A2C18]", text: "text-blue-400", dot: "bg-blue-500" },
  { value: "blue-dark", label: "Dark Blue", bg: "bg-[#020A17] border border-[#3A2C18]", text: "text-blue-500", dot: "bg-blue-700" },
  { value: "green-light", label: "Light Green", bg: "bg-[#020A17] border border-[#3A2C18]", text: "text-emerald-300", dot: "bg-emerald-400" },
  { value: "green", label: "Green", bg: "bg-[#020A17] border border-[#3A2C18]", text: "text-emerald-400", dot: "bg-emerald-500" },
  { value: "green-dark", label: "Dark Green", bg: "bg-[#020A17] border border-[#3A2C18]", text: "text-emerald-500", dot: "bg-emerald-700" },
  { value: "purple-light", label: "Light Purple", bg: "bg-[#020A17] border border-[#3A2C18]", text: "text-purple-300", dot: "bg-purple-400" },
  { value: "purple", label: "Purple", bg: "bg-[#020A17] border border-[#3A2C18]", text: "text-purple-400", dot: "bg-purple-500" },
  { value: "purple-dark", label: "Dark Purple", bg: "bg-[#020A17] border border-[#3A2C18]", text: "text-purple-500", dot: "bg-purple-700" },
  { value: "amber-light", label: "Light Amber", bg: "bg-[#020A17] border border-[#3A2C18]", text: "text-[#FFE394]", dot: "bg-amber-300" },
  { value: "amber", label: "Amber", bg: "bg-[#020A17] border border-[#3A2C18]", text: "text-[#C5A059]", dot: "bg-[#C5A059]" },
  { value: "orange", label: "Orange", bg: "bg-[#020A17] border border-[#3A2C18]", text: "text-amber-500", dot: "bg-amber-600" },
  { value: "rose-light", label: "Light Rose", bg: "bg-[#020A17] border border-[#3A2C18]", text: "text-rose-300", dot: "bg-rose-400" },
  { value: "rose", label: "Rose", bg: "bg-[#020A17] border border-[#3A2C18]", text: "text-rose-400", dot: "bg-rose-500" },
  { value: "red", label: "Red", bg: "bg-[#020A17] border border-[#3A2C18]", text: "text-red-400", dot: "bg-red-500" },
  { value: "teal-light", label: "Light Teal", bg: "bg-[#020A17] border border-[#3A2C18]", text: "text-teal-300", dot: "bg-teal-400" },
  { value: "teal", label: "Teal", bg: "bg-[#020A17] border border-[#3A2C18]", text: "text-teal-400", dot: "bg-teal-500" },
  { value: "cyan", label: "Cyan", bg: "bg-[#020A17] border border-[#3A2C18]", text: "text-cyan-400", dot: "bg-cyan-500" },
];

export type EmailTemplateFormData = {
  name: string;
  subject: string;
  body: string;
  category: string;
  description?: string | null;
  folderId: number | null;
  attachments?: MediaAssetRecord[];
  attachmentPublicIds?: string[];
};

export function EmailTemplateDialog({
  open,
  onClose,
  initial,
  onSave,
  saving,
  folders,
  categories,
}: {
  open: boolean;
  onClose: () => void;
  initial?: EmailTemplateFormData & { id?: number };
  onSave: (data: EmailTemplateFormData) => void;
  saving: boolean;
  folders: any[];
  categories: any[];
}) {
  const [form, setForm] = useState<EmailTemplateFormData>({
    name: initial?.name ?? "",
    subject: initial?.subject ?? "",
    body: initial?.body ?? "",
    category: initial?.category ?? "General",
    description: initial?.description ?? "",
    folderId: initial?.folderId ?? null,
    attachments: initial?.attachments ?? [],
  });

  useEffect(() => {
    if (open) {
      setForm({
        name: initial?.name ?? "",
        subject: initial?.subject ?? "",
        body: initial?.body ?? "",
        category: initial?.category ?? "General",
        description: initial?.description ?? "",
        folderId: initial?.folderId ?? null,
        attachments: initial?.attachments ?? [],
      });
    }
  }, [open, initial]);

  const categoryOptions =
    categories.length > 0
      ? categories.map((c: any) => c.name)
      : [
          "Onboarding",
          "Client Updates",
          "Resources",
          "Meetings & Scheduling",
          "Documents & Records",
          "Billing & Plans",
          "Follow-Ups & Reviews",
          "General",
        ];

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent
        data-testid="email-template-master-dialog"
        className="sm:max-w-[780px] w-[95vw] max-h-[90vh] overflow-y-auto bg-[#05142B] border border-[#C9A457]/60 text-[#FFF4D4] shadow-[0_25px_60px_rgba(0,0,0,0.95)] rounded-2xl"
      >
        <DialogHeader className="border-b border-[#3A2C18] pb-4">
          <DialogTitle className="flex items-center gap-2 font-serif text-xl font-bold text-[#FFF4D4]">
            <div className="h-8 w-8 rounded-lg bg-[#020A17] border border-[#3A2C18] flex items-center justify-center shrink-0">
              <Mail className="h-4 w-4 text-[#FFE394]" />
            </div>
            {initial?.id ? "Edit Master Email Template" : "New Email Template"}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 mt-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold uppercase tracking-wider text-[#C6B697]">
                Template Name
              </Label>
              <Input
                data-testid="email-master-name-input"
                placeholder="e.g. IEP Meeting Reminder"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                className="bg-[#020A17]/90 border-[#3A2C18] text-[#FFF4D4] placeholder:text-[#A69371] focus:border-[#C5A059]"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold uppercase tracking-wider text-[#C6B697]">
                Category
              </Label>
              <Select
                value={form.category || "General"}
                onValueChange={(v) => setForm((f) => ({ ...f, category: v }))}
              >
                <SelectTrigger className="bg-[#020A17]/90 border-[#3A2C18] text-[#FFF4D4]">
                  <SelectValue placeholder="General" />
                </SelectTrigger>
                <SelectContent className="bg-[#05142B] border border-[#3A2C18] text-[#FFF4D4]">
                  {categoryOptions.map((catName: string) => (
                    <SelectItem
                      key={catName}
                      value={catName}
                      className="hover:bg-[#07162B] hover:text-[#FFE394] cursor-pointer"
                    >
                      {catName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold uppercase tracking-wider text-[#C6B697]">
                Folder
              </Label>
              <Select
                value={form.folderId?.toString() ?? "none"}
                onValueChange={(v) =>
                  setForm((f) => ({ ...f, folderId: v === "none" ? null : Number(v) }))
                }
              >
                <SelectTrigger className="bg-[#020A17]/90 border-[#3A2C18] text-[#FFF4D4]">
                  <SelectValue placeholder="No folder (Unfiled)" />
                </SelectTrigger>
                <SelectContent className="bg-[#05142B] border border-[#3A2C18] text-[#FFF4D4]">
                  <SelectItem value="none" className="cursor-pointer">
                    No folder (Unfiled)
                  </SelectItem>
                  {folders.map((folder: any) => (
                    <SelectItem
                      key={folder.id}
                      value={folder.id.toString()}
                      className="cursor-pointer"
                    >
                      {folder.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold uppercase tracking-wider text-[#C6B697]">
                Subject Line
              </Label>
              <Input
                data-testid="email-master-subject-input"
                placeholder="e.g. Reminder: IEP Meeting on {{date}}"
                value={form.subject}
                onChange={(e) => setForm((f) => ({ ...f, subject: e.target.value }))}
                className="bg-[#020A17]/90 border-[#3A2C18] text-[#FFF4D4] placeholder:text-[#A69371]"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold uppercase tracking-wider text-[#C6B697]">
                Description (Optional)
              </Label>
              <Input
                placeholder="Brief summary of when to use this template"
                value={form.description ?? ""}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                className="bg-[#020A17]/90 border-[#3A2C18] text-[#FFF4D4] placeholder:text-[#A69371]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-semibold uppercase tracking-wider text-[#C6B697]">
              Email Body
            </Label>
            <div className="rounded-xl border border-[#3A2C18] overflow-hidden bg-[#020A17]/70">
              <RichTextEditor
                content={form.body}
                onChange={(html: string) => setForm((f) => ({ ...f, body: html }))}
                placeholder="Write your email body here..."
                minHeight="230px"
                showInsertOptions={true}
                attachments={form.attachments ?? []}
                onAttachmentsChange={(nextAttachments) =>
                  setForm((f) => ({
                    ...f,
                    attachments: nextAttachments,
                    attachmentPublicIds: nextAttachments.map((a) => a.publicId),
                  }))
                }
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[#3A2C18]">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={saving}
              className="border-[#3A2C18] bg-[#020A17] text-[#D8C7A5] hover:bg-[#07162B] hover:text-[#FFF4D4]"
            >
              <X className="h-4 w-4 mr-1" /> Cancel
            </Button>
            <Button
              type="button"
              onClick={() => onSave(form)}
              disabled={saving || !form.name.trim() || !form.subject.trim()}
              className="bg-gradient-to-r from-[#DFBE77] via-[#C5A059] to-[#9E7D3B] text-[#07162B] font-bold border border-[#FFE394]/50 shadow-[0_3px_10px_rgba(0,0,0,0.8)] hover:brightness-105"
            >
              <Save className="h-4 w-4 mr-1" />
              {saving ? "Saving..." : "Save Master"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function FolderDialog({
  open,
  onClose,
  initial,
  onSave,
  saving,
}: {
  open: boolean;
  onClose: () => void;
  initial?: { id?: number; name: string; color: string };
  onSave: (name: string, color: string) => void;
  saving: boolean;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [color, setColor] = useState(initial?.color ?? "blue");

  useEffect(() => {
    if (open) {
      setName(initial?.name ?? "");
      setColor(initial?.color ?? "blue");
    }
  }, [open, initial]);

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-sm bg-[#05142B] border border-[#3A2C18] text-[#FFF4D4] shadow-[0_25px_60px_rgba(0,0,0,0.95)] rounded-2xl">
        <DialogHeader className="border-b border-[#3A2C18] pb-3">
          <DialogTitle className="flex items-center gap-2 font-serif text-lg font-bold text-[#FFF4D4]">
            <div className="h-7 w-7 rounded-lg bg-[#020A17] border border-[#3A2C18] flex items-center justify-center shrink-0">
              <FolderPlus className="h-4 w-4 text-[#FFE394]" />
            </div>
            {initial?.id ? "Rename Folder" : "New Folder"}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4 mt-2">
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold uppercase tracking-wider text-[#C6B697]">
              Folder Name
            </Label>
            <Input
              placeholder="e.g. IEP Templates"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
              className="bg-[#020A17]/90 border-[#3A2C18] text-[#FFF4D4]"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold uppercase tracking-wider text-[#C6B697]">
              Color
            </Label>
            <div className="grid grid-cols-6 gap-2 p-2 rounded-xl bg-[#020A17]/80 border border-[#3A2C18]">
              {FOLDER_COLORS.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => setColor(c.value)}
                  className={`h-6 w-6 rounded-full ${c.dot} ring-2 transition-all hover:scale-110 ${
                    color === c.value
                      ? "ring-[#FFE394] ring-offset-2 ring-offset-[#020A17]"
                      : "ring-transparent"
                  }`}
                  title={c.label}
                />
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-[#3A2C18]">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={saving}
              className="border-[#3A2C18] bg-[#020A17] text-[#D8C7A5]"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => onSave(name.trim(), color)}
              disabled={saving || !name.trim()}
              className="bg-gradient-to-r from-[#DFBE77] via-[#C5A059] to-[#9E7D3B] text-[#07162B] font-bold"
            >
              {saving ? "Saving..." : "Save Folder"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
