import React, { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import RichTextEditor from "@/components/RichTextEditor";
import { FileEdit, Save, Send } from "lucide-react";

interface ContinueDraftModalProps {
  open: boolean;
  agreement: {
    id: number;
    title: string;
    content: string;
    templateVersion?: number;
  } | null;
  familyLabel: string;
  onClose: () => void;
  onUpdated: () => void;
}

export function ContinueDraftModal({
  open,
  agreement,
  familyLabel,
  onClose,
  onUpdated,
}: ContinueDraftModalProps) {
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");

  useEffect(() => {
    if (open && agreement) {
      setTitle(agreement.title || "");
      setContent(agreement.content || "");
    }
  }, [open, agreement]);

  const updateDraftMut = trpc.agreements.updateDraft.useMutation({
    onError: (e) => toast.error(e.message || "Could not save draft"),
  });

  const sendMut = trpc.agreements.send.useMutation({
    onError: (e) => toast.error(e.message || "Could not send agreement"),
  });

  if (!agreement) return null;

  const isBusy = updateDraftMut.isPending || sendMut.isPending;

  const handleSave = async (andSend: boolean) => {
    if (!title.trim() || !content.trim() || isBusy) return;
    await updateDraftMut.mutateAsync({
      id: agreement.id,
      title: title.trim(),
      content,
    });
    if (andSend) {
      await sendMut.mutateAsync({ id: agreement.id });
      toast.success("Agreement sent for signature");
    } else {
      toast.success("Draft updated");
    }
    onUpdated();
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => !nextOpen && onClose()}>
      <DialogContent
        data-testid="agreements-continue-draft-modal"
        className="max-w-4xl sm:max-w-[840px] w-[95vw] max-h-[92vh] flex flex-col bg-[#061326] border border-[#C9A457]/65 text-[#FAF2DE] p-0 overflow-hidden shadow-[0_28px_72px_rgba(0,0,0,0.92)]"
      >
        <DialogHeader
          className="px-6 pt-5 pb-4 border-b border-[#223F66]"
          style={{
            background: "linear-gradient(180deg, #122B47 0%, #091A31 100%)",
          }}
        >
          <DialogTitle
            className="text-[20px] font-bold text-[#FAF2DE] flex items-center gap-2"
            style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
          >
            <FileEdit className="w-5 h-5 text-[#E5C16C]" />
            <span>Continue Draft — {familyLabel}</span>
          </DialogTitle>
          <p className="text-[12.5px] text-[#C8D6E8] mt-0.5">
            Version {agreement.templateVersion || 1} · Changes apply only to this family&apos;s copy and never overwrite the template.
          </p>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          <div className="space-y-1">
            <label htmlFor="draft-agreement-title" className="text-[12px] font-semibold text-[#D6E0EE]">
              Agreement Title
            </label>
            <input
              id="draft-agreement-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-lg bg-[#000820] border border-[#2C4B74] px-3 py-2 text-[14px] text-[#FAF2DE] focus:outline-none focus:border-[#D4B062]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-[12px] font-semibold text-[#D6E0EE]">
              Agreement Wording
            </label>
            <div className="rounded-lg border border-[#2C4B74] overflow-hidden bg-[#000820]">
              <RichTextEditor content={content} onChange={setContent} />
            </div>
          </div>
        </div>

        <DialogFooter className="px-6 py-3.5 border-t border-[#1E3B63] bg-[#040E20] flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-[13px] font-semibold text-[#CBD8EA] hover:text-white cursor-pointer"
          >
            Cancel
          </button>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => handleSave(false)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-[13px] font-semibold bg-[#122B47] border border-[#3B5E8C] text-[#FAF2DE] hover:border-[#D4B062] cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5 text-[#E5C16C]" />
              <span>Save draft</span>
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => handleSave(true)}
              data-testid="continue-draft-send-btn"
              className="inline-flex items-center gap-2 px-5 py-2 rounded-lg text-[13.5px] font-bold text-[#081529] border border-[#F8E0A1] cursor-pointer disabled:opacity-50"
              style={{
                background:
                  "linear-gradient(180deg, #F4DA92 0%, #DBB45F 52%, #B88D3B 100%)",
              }}
            >
              <Send className="w-3.5 h-3.5" />
              <span>{isBusy ? "Sending…" : "Send agreement"}</span>
            </button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
