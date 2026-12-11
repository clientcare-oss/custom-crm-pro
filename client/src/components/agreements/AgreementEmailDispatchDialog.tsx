import React, { useEffect, useMemo, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import {
  AlertTriangle,
  CheckCircle2,
  FileSignature,
  Image as ImageIcon,
  Loader2,
  Mail,
  Paperclip,
  Send,
  Users,
  X,
} from "lucide-react";
import { MediaLibraryPickerModal } from "@/components/media/MediaLibraryPickerModal";
import type { MediaAssetRecord } from "@/components/media/mediaLibraryTypes";

interface AgreementEmailDispatchDialogProps {
  open: boolean;
  onClose: () => void;
  defaultFamilyContactId?: number | null;
  defaultAgreementId?: number | null;
  defaultCoverAsset?: MediaAssetRecord | null;
  onSent?: () => void;
}

export function AgreementEmailDispatchDialog({
  open,
  onClose,
  defaultFamilyContactId = null,
  defaultAgreementId = null,
  defaultCoverAsset = null,
  onSent,
}: AgreementEmailDispatchDialogProps) {
  const [selectedFamilyIds, setSelectedFamilyIds] = useState<number[]>(
    defaultFamilyContactId ? [defaultFamilyContactId] : []
  );
  const [emailTemplateId, setEmailTemplateId] = useState<number | null>(null);
  const [subject, setSubject] = useState("");
  const [bodyHtml, setBodyHtml] = useState("");
  const [coverAsset, setCoverAsset] = useState<MediaAssetRecord | null>(
    defaultCoverAsset
  );
  const [attachments, setAttachments] = useState<MediaAssetRecord[]>([]);
  const [pickerMode, setPickerMode] = useState<"set_thumbnail" | "attach_file" | null>(
    null
  );

  useEffect(() => {
    if (open) {
      setSelectedFamilyIds(defaultFamilyContactId ? [defaultFamilyContactId] : []);
      setCoverAsset(defaultCoverAsset || null);
      setAttachments([]);
      setEmailTemplateId(null);
      setSubject("");
      setBodyHtml("");
    }
  }, [open, defaultFamilyContactId, defaultCoverAsset]);

  const { data: contactsData = [] } = trpc.contacts.list.useQuery(undefined, {
    enabled: open,
  });
  const { data: emailTemplates = [] } = trpc.emailTemplates.list.useQuery(undefined, {
    enabled: open,
  });

  const families = useMemo(
    () => (contactsData as any[]).filter((c) => !c.parentContactId),
    [contactsData]
  );

  const recipientsPayload = useMemo(
    () =>
      selectedFamilyIds.map((fid) => ({
        familyContactId: fid,
        agreementId:
          defaultFamilyContactId && fid === defaultFamilyContactId
            ? defaultAgreementId
            : null,
      })),
    [selectedFamilyIds, defaultFamilyContactId, defaultAgreementId]
  );

  const { data: precheck, isLoading: checking } =
    trpc.agreements.precheckAgreementEmail.useQuery(
      {
        recipients: recipientsPayload,
        origin: typeof window !== "undefined" ? window.location.origin : undefined,
      },
      { enabled: open && recipientsPayload.length > 0 }
    );

  const sendMutation = trpc.agreements.sendAgreementEmail.useMutation({
    onSuccess: (res) => {
      if (!res.success) {
        const missingNames = res.flaggedMissing
          .map((m) => `${m.familyName} (${m.warning || "No agreement"})`)
          .join("; ");
        toast.error(`Blocked send — missing agreement: ${missingNames}`);
        return;
      }
      toast.success(
        `Sent ${res.sent.length} personalized service agreement email${
          res.sent.length === 1 ? "" : "s"
        }!`
      );
      onSent?.();
      onClose();
    },
    onError: (err) => toast.error(err.message || "Failed to send agreement email"),
  });

  const handleSelectEmailTemplate = (tplId: number | null) => {
    setEmailTemplateId(tplId);
    if (!tplId) return;
    const found = (emailTemplates as any[]).find((t) => t.id === tplId);
    if (found) {
      setSubject(found.subject || "");
      setBodyHtml(found.body || "");
      if (Array.isArray(found.attachments) && found.attachments.length > 0) {
        setAttachments(found.attachments);
      }
    }
  };

  const toggleFamily = (id: number) => {
    setSelectedFamilyIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const flaggedItems = precheck?.items?.filter((i) => !i.canSend) || [];
  const canSendNow =
    selectedFamilyIds.length > 0 &&
    !checking &&
    Boolean(precheck?.allReady) &&
    flaggedItems.length === 0;

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-2xl w-[95vw] max-h-[90vh] flex flex-col bg-[#05142B] border border-[#C5A059]/60 text-[#FFF4D4] rounded-2xl p-0 overflow-hidden shadow-[0_25px_60px_rgba(0,0,0,0.95)] z-[1150]">
        <DialogHeader className="px-6 py-4 border-b border-[#3A2C18] bg-[#020A17]/85">
          <DialogTitle className="flex items-center gap-2 font-serif text-lg font-bold text-[#FFF4D4]">
            <Mail className="w-5 h-5 text-[#FFE394]" />
            Send Service Agreement Email
          </DialogTitle>
          <p className="text-xs text-[#C6B697]">
            Resolves each family&apos;s actual agreement before sending. Both the cover image and the visible &ldquo;Open your service agreement&rdquo; text link open that recipient&apos;s own agreement.
          </p>
        </DialogHeader>

        <div className="p-6 space-y-4 overflow-y-auto flex-1 text-xs">
          {/* Recipient Families */}
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-[#C6B697] flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-[#FFE394]" />
              Recipient Families *
            </Label>
            <div className="max-h-32 overflow-y-auto rounded-xl border border-[#3A2C18] bg-[#020A17]/90 p-2 space-y-1">
              {families.length === 0 ? (
                <p className="text-[11px] text-[#A69371] px-2 py-1">No parent contacts found.</p>
              ) : (
                families.map((fam: any) => {
                  const checked = selectedFamilyIds.includes(fam.id);
                  return (
                    <label
                      key={fam.id}
                      className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg cursor-pointer transition-colors ${
                        checked
                          ? "bg-[#102B4E]/80 border border-[#C5A059]/50 text-[#FFF4D4]"
                          : "hover:bg-[#07162B] text-[#C6B697]"
                      }`}
                    >
                      <span className="flex items-center gap-2 truncate">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleFamily(fam.id)}
                          className="rounded border-[#C5A059]"
                        />
                        <span className="font-medium truncate">
                          {fam.firstName} {fam.lastName}
                        </span>
                      </span>
                      <span className="text-[11px] text-[#A69371] truncate">
                        {fam.email || "No email"}
                      </span>
                    </label>
                  );
                })
              )}
            </div>
          </div>

          {/* Live Pre-Send Agreement Resolution & Missing Flag */}
          {selectedFamilyIds.length > 0 && (
            <div className="rounded-xl border border-[#3A2C18] bg-[#020A17]/90 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#DFBE77] flex items-center gap-1.5">
                  <FileSignature className="w-3.5 h-3.5" />
                  Pre-Send Agreement Resolution
                </span>
                {checking && <Loader2 className="w-3.5 h-3.5 animate-spin text-[#DFBE77]" />}
              </div>

              {precheck?.items.map((item) => (
                <div
                  key={item.familyContactId}
                  className={`rounded-lg border px-3 py-2 flex items-start justify-between gap-2 ${
                    item.canSend
                      ? "border-emerald-500/40 bg-emerald-950/25 text-emerald-200"
                      : "border-amber-500/60 bg-amber-950/40 text-amber-100"
                  }`}
                >
                  <div className="flex items-start gap-2 min-w-0">
                    {item.canSend ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <p className="font-semibold truncate">{item.familyName}</p>
                      {item.canSend ? (
                        <p className="text-[11px] text-emerald-200/80 truncate">
                          Ready → <strong>{item.agreementTitle}</strong> (AG-
                          {String(item.agreementId).padStart(5, "0")})
                        </p>
                      ) : (
                        <p className="text-[11px] text-amber-200">
                          {item.warning || "Missing service agreement — flagged before sending."}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Email Template */}
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-[#C6B697]">
              Enrollment / Agreement Email Template (Optional)
            </Label>
            <select
              value={emailTemplateId ?? ""}
              onChange={(e) =>
                handleSelectEmailTemplate(e.target.value ? Number(e.target.value) : null)
              }
              className="w-full h-9 rounded-lg bg-[#020A17]/90 border border-[#3A2C18] px-3 text-xs text-[#FFF4D4] focus:border-[#C5A059] outline-none"
            >
              <option value="">Default Waypoint Service Agreement Email</option>
              {(emailTemplates as any[]).map((tpl) => (
                <option key={tpl.id} value={tpl.id}>
                  {tpl.name} ({tpl.category || "General"})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-[#C6B697]">Subject</Label>
            <Input
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="{{agreement_title}} — Ready for Your Review"
              className="bg-[#020A17]/90 border-[#3A2C18] text-[#FFF4D4] h-9 text-xs"
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-[#C6B697]">
              Message Body (Optional — &ldquo;Open your service agreement&rdquo; link &amp; clickable cover included automatically)
            </Label>
            <Textarea
              value={bodyHtml}
              onChange={(e) => setBodyHtml(e.target.value)}
              placeholder="Write or customize your enrollment message…"
              className="bg-[#020A17]/90 border-[#3A2C18] text-[#FFF4D4] min-h-[95px] text-xs"
            />
          </div>

          {/* Optional Cover Override & Attachments */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setPickerMode("set_thumbnail")}
              className="border-[#C5A059]/60 bg-[#07162B] text-[#FFE394] hover:bg-[#0E274A] text-xs h-8 gap-1.5"
            >
              <ImageIcon className="w-3.5 h-3.5" />
              {coverAsset ? `Cover: ${coverAsset.name}` : "Choose Cover from Library"}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setPickerMode("attach_file")}
              className="border-[#C5A059]/60 bg-[#07162B] text-[#FFE394] hover:bg-[#0E274A] text-xs h-8 gap-1.5"
            >
              <Paperclip className="w-3.5 h-3.5" />
              Attach file ({attachments.length})
            </Button>
          </div>

          {attachments.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {attachments.map((att) => (
                <span
                  key={att.publicId}
                  className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#07162B] border border-[#C5A059]/50 text-[#FFE394] text-[11px]"
                >
                  {att.name}
                  <button
                    type="button"
                    onClick={() =>
                      setAttachments((prev) =>
                        prev.filter((a) => a.publicId !== att.publicId)
                      )
                    }
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        <DialogFooter className="px-6 py-3.5 border-t border-[#3A2C18] bg-[#020A17]/85 flex items-center justify-between gap-2">
          <Button
            type="button"
            variant="ghost"
            onClick={onClose}
            className="text-[#C6B697] hover:text-[#FFF4D4] text-xs"
          >
            Cancel
          </Button>
          <Button
            type="button"
            disabled={!canSendNow || sendMutation.isPending}
            onClick={() =>
              sendMutation.mutate({
                recipients: recipientsPayload,
                emailTemplateId,
                subject: subject.trim() || null,
                bodyHtml: bodyHtml.trim() || null,
                coverAssetPublicId: coverAsset?.publicId || null,
                attachmentPublicIds: attachments.map((a) => a.publicId),
                origin:
                  typeof window !== "undefined" ? window.location.origin : undefined,
              })
            }
            className="bg-gradient-to-r from-[#DFBE77] via-[#C5A059] to-[#9E7D3B] text-[#07162B] font-bold text-xs h-9 gap-1.5 border border-[#FFE394]/60 disabled:opacity-45"
          >
            {sendMutation.isPending ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Send className="w-3.5 h-3.5" />
            )}
            Send Personalized Agreement Email
            {selectedFamilyIds.length > 1 ? `s (${selectedFamilyIds.length})` : ""}
          </Button>
        </DialogFooter>

        <MediaLibraryPickerModal
          open={pickerMode !== null}
          onClose={() => setPickerMode(null)}
          mode={pickerMode || "set_thumbnail"}
          cropPreset={pickerMode === "set_thumbnail" ? "cover_16_9" : "natural"}
          multiple={pickerMode === "attach_file"}
          selectedPublicIds={
            pickerMode === "attach_file"
              ? attachments.map((a) => a.publicId)
              : coverAsset
              ? [coverAsset.publicId]
              : []
          }
          onSelect={(picked) => {
            if (pickerMode === "set_thumbnail" && picked[0]) {
              setCoverAsset(picked[0]);
            } else if (pickerMode === "attach_file") {
              setAttachments(picked);
            }
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
