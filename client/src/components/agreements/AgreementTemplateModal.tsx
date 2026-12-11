import React, { useState, useEffect } from "react";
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
import { Switch } from "@/components/ui/switch";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { AgreementEditor } from "./AgreementEditor";
import { Plus, Trash2, FileSignature, CheckCircle, ShieldCheck, Image as ImageIcon, Eye, X } from "lucide-react";
import { MediaLibraryPickerModal } from "@/components/media/MediaLibraryPickerModal";
import type { MediaAssetRecord, MediaCropPreset } from "@/components/media/mediaLibraryTypes";

interface AgreementTemplateModalProps {
  isOpen: boolean;
  onClose: () => void;
  templateId?: number | null;
  onSuccess: () => void;
}

export function AgreementTemplateModal({
  isOpen,
  onClose,
  templateId,
  onSuccess,
}: AgreementTemplateModalProps) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [agreementType, setAgreementType] = useState("service_agreement");
  const [status, setStatus] = useState<"active" | "draft">("active");
  const [content, setContent] = useState("");
  const [initialsRequired, setInitialsRequired] = useState(false);
  const [includeSecondParent, setIncludeSecondParent] = useState(false);
  const [requireCounterSignature, setRequireCounterSignature] = useState(false);
  const [coverAsset, setCoverAsset] = useState<MediaAssetRecord | null>(null);
  const [showCoverInParentPortal, setShowCoverInParentPortal] = useState(true);
  const [coverCropPreset, setCoverCropPreset] = useState<MediaCropPreset>("cover_16_9");
  const [coverPickerOpen, setCoverPickerOpen] = useState(false);
  const [acknowledgments, setAcknowledgments] = useState<Array<{ id: string; text: string; required: boolean }>>([
    {
      id: "ack-1",
      text: "I confirm that I am the legal parent/guardian of the student and have authority to execute this agreement.",
      required: true,
    },
    {
      id: "ack-2",
      text: "I consent to conduct this transaction and receive notifications electronically.",
      required: true,
    },
  ]);

  const { data: existingTemplate, isLoading } = trpc.agreements.getTemplate.useQuery(
    { id: templateId! },
    { enabled: !!templateId && isOpen }
  );

  useEffect(() => {
    if (existingTemplate) {
      setName(existingTemplate.name);
      setDescription(existingTemplate.description || "");
      setAgreementType(existingTemplate.agreementType || "service_agreement");
      setStatus(existingTemplate.status === "draft" ? "draft" : "active");
      setContent(existingTemplate.content || "");
      setInitialsRequired(Boolean(existingTemplate.initialsRequired));

      if (existingTemplate.requiredAcknowledgments) {
        try {
          const parsed = JSON.parse(existingTemplate.requiredAcknowledgments);
          if (Array.isArray(parsed)) setAcknowledgments(parsed);
        } catch (e) {}
      }

      if (existingTemplate.signatureConfig) {
        try {
          const cfg = JSON.parse(existingTemplate.signatureConfig);
          setIncludeSecondParent(Boolean(cfg.includeSecondParent));
          setRequireCounterSignature(Boolean(cfg.requireCounterSignature));
        } catch (e) {}
      }

      const existingCover = (existingTemplate as any).cover;
      if (existingCover) {
        setCoverAsset(existingCover.templateDefaultAsset || existingCover.asset || null);
        setShowCoverInParentPortal(
          existingCover.templateDefaultShowInPortal ?? existingCover.showInParentPortal ?? true
        );
        setCoverCropPreset(existingCover.cropPreset || "cover_16_9");
      } else {
        setCoverAsset(null);
        setShowCoverInParentPortal(true);
        setCoverCropPreset("cover_16_9");
      }
    } else if (!templateId && isOpen) {
      // Default initial template text for new templates
      setName("");
      setDescription("");
      setAgreementType("service_agreement");
      setStatus("active");
      setContent(`<h2>ADVOCACY SERVICES AGREEMENT</h2>
<p>This Educational Advocacy Services Agreement ("Agreement") is made effective as of <strong>{{agreement_date}}</strong>, by and between <strong>{{company_name}}</strong> ("Advocate") and <strong>{{client_name}}</strong> ("Parent/Client"), for educational advocacy and consulting services regarding <strong>{{student_name}}</strong> ("Student").</p>

<h3>1. Scope of Advocacy Services</h3>
<p>Advocate agrees to provide professional educational representation, record review, IEP/504 consultation, and meeting strategy support as described under <strong>{{service_name}}</strong>. Services shall commence on <strong>{{start_date}}</strong> and remain active through the term specified herein.</p>

<h3>2. Confidentiality & Student Educational Records</h3>
<p>All information, student records, psychological evaluations, and correspondence provided to Advocate shall be treated as confidential and handled in accordance with professional ethical standards and applicable privacy laws.</p>

<h3>3. Client Representation & Cooperation</h3>
<p>Client agrees to provide accurate, complete educational records and timely notice of all district meetings, school communications, and Prior Written Notices (PWN).</p>

<h3>4. Compensation & Retainer Schedule</h3>
<p>Professional services are provided at the agreed fee of <strong>{{service_fee}}</strong> under the <strong>{{plan_name}}</strong> schedule.</p>
`);
      setInitialsRequired(true);
      setIncludeSecondParent(false);
      setRequireCounterSignature(false);
      setCoverAsset(null);
      setShowCoverInParentPortal(true);
      setCoverCropPreset("cover_16_9");
    }
  }, [existingTemplate, templateId, isOpen]);

  const saveMutation = trpc.agreements.saveTemplate.useMutation({
    onSuccess: () => {
      toast.success(templateId ? "Template updated successfully" : "Template created successfully");
      onSuccess();
      onClose();
    },
    onError: (err) => {
      toast.error(err.message || "Failed to save template");
    },
  });

  const handleAddAck = () => {
    setAcknowledgments([
      ...acknowledgments,
      {
        id: `ack-${Date.now()}`,
        text: "",
        required: true,
      },
    ]);
  };

  const handleRemoveAck = (index: number) => {
    setAcknowledgments(acknowledgments.filter((_, idx) => idx !== index));
  };

  const handleUpdateAckText = (index: number, text: string) => {
    const updated = [...acknowledgments];
    updated[index].text = text;
    setAcknowledgments(updated);
  };

  const handleSave = () => {
    if (!name.trim()) {
      toast.error("Please enter a template name");
      return;
    }
    if (!content.trim()) {
      toast.error("Please provide agreement content");
      return;
    }

    const signatureConfig = JSON.stringify({
      includeSecondParent,
      requireCounterSignature,
    });

    const validAcks = acknowledgments.filter((a) => a.text.trim().length > 0);

    saveMutation.mutate({
      id: templateId || undefined,
      name: name.trim(),
      description: description.trim() || undefined,
      agreementType,
      content,
      requiredAcknowledgments: JSON.stringify(validAcks),
      initialsRequired: initialsRequired ? 1 : 0,
      signatureConfig,
      status,
      coverAssetPublicId: coverAsset ? coverAsset.publicId : null,
      showCoverInParentPortal,
      coverCropPreset,
    });
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-4xl w-[95vw] max-h-[92vh] flex flex-col bg-[#05142B] border border-[#3A2C18] text-[#FFF4D4] rounded-2xl p-0 overflow-hidden shadow-[0_25px_60px_rgba(0,0,0,0.95)] z-[1100]">
        <DialogHeader className="p-6 pb-4 border-b border-[#3A2C18] bg-[#020A17]/80 flex flex-row items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#020A17] border border-[#3A2C18] flex items-center justify-center text-[#FFE394] shadow-md shadow-black/40">
              <FileSignature className="w-5 h-5" />
            </div>
            <div>
              <DialogTitle className="text-lg font-serif font-bold text-[#FFF4D4] tracking-wide">
                {templateId ? "Edit Agreement Template" : "New Agreement Template"}
              </DialogTitle>
              <p className="text-xs text-[#C6B697] mt-0.5">
                Design reusable legal terms with smart merge tags, initials, and required acknowledgments.
              </p>
            </div>
          </div>
        </DialogHeader>

        {isLoading ? (
          <div className="flex-1 flex items-center justify-center py-20 text-[#C6B697]">
            Loading template details...
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {/* Template Basic Info */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-[#C6B697]">Template Title *</Label>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Advocacy Service Agreement (Full Retainer)"
                  className="bg-[#020A17]/90 border-[#3A2C18] text-[#FFF4D4] placeholder:text-[#A69371] focus:border-[#C5A059]"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-[#C6B697]">Agreement Type</Label>
                <select
                  value={agreementType}
                  onChange={(e) => setAgreementType(e.target.value)}
                  className="w-full h-9 rounded-md bg-[#020A17]/90 border border-[#3A2C18] px-3 text-sm text-[#FFF4D4] focus:outline-none focus:border-[#C5A059] cursor-pointer"
                >
                  <option value="service_agreement" className="bg-[#05142B] text-[#FFF4D4]">Advocacy Service Agreement</option>
                  <option value="one_time_service" className="bg-[#05142B] text-[#FFF4D4]">One-Time Service Agreement</option>
                  <option value="authorization_release" className="bg-[#05142B] text-[#FFF4D4]">Authorization & Records Release</option>
                  <option value="policy_acknowledgment" className="bg-[#05142B] text-[#FFF4D4]">Policy Acknowledgment & Consent</option>
                  <option value="amendment" className="bg-[#05142B] text-[#FFF4D4]">Agreement Amendment</option>
                  <option value="custom" className="bg-[#05142B] text-[#FFF4D4]">General Custom Agreement</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-[#C6B697]">Approval Status</Label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as "active" | "draft")}
                  data-testid="agreement-template-status-select"
                  className="w-full h-9 rounded-md bg-[#020A17]/90 border border-[#3A2C18] px-3 text-sm text-[#FFF4D4] focus:outline-none focus:border-[#C5A059] cursor-pointer"
                >
                  <option value="active" className="bg-[#05142B] text-[#FFF4D4]">
                    Approved — Available on Agreements Signing Desk
                  </option>
                  <option value="draft" className="bg-[#05142B] text-[#FFF4D4]">
                    Draft — Internal only (not available for families)
                  </option>
                </select>
                <p className="text-[11px] text-[#A69371]">
                  {templateId
                    ? `Current version: Version ${(existingTemplate as any)?.version || 1}. Updating wording publishes a newer version for future agreements while keeping sent family copies intact.`
                    : "Approving publishes Version 1 for the Agreements Signing Desk."}
                </p>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-[#C6B697]">Internal Description (Optional)</Label>
                <Input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Brief internal note regarding when to use this template..."
                  className="bg-[#020A17]/90 border-[#3A2C18] text-[#FFF4D4] placeholder:text-[#A69371] focus:border-[#C5A059]"
                />
              </div>
            </div>

            {/* Default Cover Thumbnail & Parent Portal Visibility */}
            <div className="p-4 bg-[#020A17]/80 border border-[#3A2C18] rounded-xl space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-serif font-bold text-[#FFF4D4] flex items-center gap-2">
                    <ImageIcon className="w-4 h-4 text-[#FFE394]" />
                    Default Cover Thumbnail
                  </h4>
                  <p className="text-xs text-[#C6B697] mt-0.5">
                    Used on agreements generated from this template and in agreement emails (can be overridden per agreement).
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setCoverPickerOpen(true)}
                    className="h-8 border-[#C5A059]/60 bg-[#05142B] text-[#FFE394] hover:bg-[#07162B] gap-1.5 text-xs cursor-pointer"
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    Set thumbnail
                  </Button>
                  {coverAsset && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setCoverAsset(null)}
                      className="h-8 text-[#A69371] hover:text-rose-400 text-xs gap-1"
                    >
                      <X className="w-3.5 h-3.5" />
                      Clear
                    </Button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                {coverAsset ? (
                  <div className="rounded-lg border border-[#C5A059]/50 bg-[#05142B] overflow-hidden">
                    <div className="aspect-video bg-[#020A17] overflow-hidden">
                      <img
                        src={coverAsset.url}
                        alt={coverAsset.name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="px-2.5 py-1.5 flex items-center justify-between text-[11px]">
                      <span className="text-[#FFF4D4] truncate">{coverAsset.name}</span>
                      <span className="text-[#DFBE77] font-mono text-[10px]">
                        {coverCropPreset === "cover_3_2" ? "3:2" : "16:9"}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-lg border border-dashed border-[#3A2C18] bg-[#05142B]/60 p-4 text-center text-xs text-[#A69371]">
                    No default cover selected. Click <strong className="text-[#FFE394]">Set thumbnail</strong> to choose or upload one from the Company Media Library.
                  </div>
                )}

                <div className="flex items-center justify-between p-3 rounded-lg bg-[#05142B]/90 border border-[#3A2C18]">
                  <div className="pr-3">
                    <p className="text-xs font-semibold text-[#FFF4D4] flex items-center gap-1.5">
                      <Eye className="w-3.5 h-3.5 text-[#DFBE77]" />
                      Show cover in Parent Portal
                    </p>
                    <p className="text-[11px] text-[#C6B697] mt-0.5">
                      Display this cover banner at the top of the agreement in the family&apos;s portal.
                    </p>
                  </div>
                  <Switch
                    checked={showCoverInParentPortal}
                    onCheckedChange={setShowCoverInParentPortal}
                  />
                </div>
              </div>
            </div>

            {/* Rich Text Editor */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold text-[#C6B697]">Agreement Terms & Content *</Label>
                <span className="text-[11px] text-[#A69371]">
                  Use the <strong>Insert Merge Field</strong> button to inject CRM variables.
                </span>
              </div>
              <AgreementEditor content={content} onChange={setContent} minHeight="300px" />
            </div>

            {/* Required Acknowledgments */}
            <div className="p-4 bg-[#020A17]/80 border border-[#3A2C18] rounded-xl space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-serif font-bold text-[#FFF4D4] flex items-center gap-2">
                    <CheckCircle className="w-4 h-4 text-emerald-400" />
                    Required Signer Acknowledgments
                  </h4>
                  <p className="text-xs text-[#C6B697] mt-0.5">
                    Signers must actively check each statement before signing is permitted.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleAddAck}
                  className="h-8 border-[#3A2C18] bg-[#05142B] text-[#D8C7A5] hover:bg-[#07162B] hover:text-[#FFF4D4] gap-1 text-xs cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-[#FFE394]" />
                  Add Item
                </Button>
              </div>

              <div className="space-y-2">
                {acknowledgments.map((ack, idx) => (
                  <div key={ack.id} className="flex items-center gap-2">
                    <span className="text-xs text-[#A69371] font-mono w-4">{idx + 1}.</span>
                    <Input
                      value={ack.text}
                      onChange={(e) => handleUpdateAckText(idx, e.target.value)}
                      placeholder="e.g. I agree to provide school notices within 48 hours..."
                      className="flex-1 bg-[#05142B] border-[#3A2C18] text-[#FFF4D4] text-xs h-8 placeholder:text-[#A69371] focus:border-[#C5A059]"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => handleRemoveAck(idx)}
                      className="h-8 w-8 p-0 text-[#A69371] hover:text-rose-400 hover:bg-rose-950/30 cursor-pointer"
                      title="Remove"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            </div>

            {/* Signature & Verification Controls */}
            <div className="p-4 bg-[#020A17]/80 border border-[#3A2C18] rounded-xl space-y-4">
              <h4 className="text-sm font-serif font-bold text-[#FFF4D4] flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#FFE394]" />
                Signer & Execution Rules
              </h4>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
                <div className="flex items-center justify-between p-3 rounded-lg bg-[#05142B]/90 border border-[#3A2C18]">
                  <div className="pr-3">
                    <p className="text-xs font-semibold text-[#FFF4D4]">Require Initials</p>
                    <p className="text-[11px] text-[#C6B697] mt-0.5">Prompt signer to initial key clauses</p>
                  </div>
                  <Switch checked={initialsRequired} onCheckedChange={setInitialsRequired} />
                </div>

                <div className="flex items-center justify-between p-3 rounded-lg bg-[#05142B]/90 border border-[#3A2C18]">
                  <div className="pr-3">
                    <p className="text-xs font-semibold text-[#FFF4D4]">Second Parent Signer</p>
                    <p className="text-[11px] text-[#C6B697] mt-0.5">Include second parent if registered</p>
                  </div>
                  <Switch checked={includeSecondParent} onCheckedChange={setIncludeSecondParent} />
                </div>

                <div className="flex items-center justify-between p-3 rounded-lg bg-[#05142B]/90 border border-[#3A2C18]">
                  <div className="pr-3">
                    <p className="text-xs font-semibold text-[#FFF4D4]">Staff Counter-Signature</p>
                    <p className="text-[11px] text-[#C6B697] mt-0.5">Require advocate signature block</p>
                  </div>
                  <Switch checked={requireCounterSignature} onCheckedChange={setRequireCounterSignature} />
                </div>
              </div>
            </div>
          </div>
        )}

        <DialogFooter className="p-4 border-t border-[#3A2C18] bg-[#020A17]/80 flex items-center justify-between">
          <Button
            type="button"
            variant="ghost"
            onClick={onClose}
            className="text-[#C6B697] hover:text-[#FFF4D4] hover:bg-[#07162B] cursor-pointer"
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={handleSave}
            disabled={saveMutation.isPending}
            className="bg-gradient-to-r from-[#DFBE77] via-[#C5A059] to-[#9E7D3B] text-[#07162B] font-bold px-6 border border-[#FFE394]/50 shadow-[0_3px_10px_rgba(0,0,0,0.8)] hover:brightness-105 cursor-pointer"
          >
            {saveMutation.isPending ? "Saving..." : templateId ? "Save Changes" : "Create Template"}
          </Button>
        </DialogFooter>

        <MediaLibraryPickerModal
          open={coverPickerOpen}
          onClose={() => setCoverPickerOpen(false)}
          mode="set_thumbnail"
          cropPreset={coverCropPreset}
          selectedPublicIds={coverAsset ? [coverAsset.publicId] : []}
          onSelect={(picked, opts) => {
            if (picked[0]) {
              setCoverAsset(picked[0]);
              setCoverCropPreset(opts.cropPreset);
            }
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
