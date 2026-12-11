import React, { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { DoNotServeChannelGuard } from "@/components/do-not-serve/DoNotServeChannelGuard";
import { isDoNotServeReviewError } from "@/components/do-not-serve/doNotServeStyles";
import {
  AlertTriangle,
  ExternalLink,
  FileSignature,
  Search,
  Send,
  Save,
  CheckCircle2,
} from "lucide-react";

interface PrepareAgreementModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (agreementId: number) => void;
  initialClientId?: number | null;
  initialStudentId?: number | null;
}

export function PrepareAgreementModal({
  open,
  onClose,
  onCreated,
  initialClientId = null,
  initialStudentId = null,
}: PrepareAgreementModalProps) {
  const [, setLocation] = useLocation();
  const [familySearch, setFamilySearch] = useState("");
  const [selectedClientId, setSelectedClientId] = useState<number | null>(initialClientId);
  const [selectedStudentId, setSelectedStudentId] = useState<number | null>(initialStudentId);
  const [selectedTemplateId, setSelectedTemplateId] = useState<number | null>(null);
  const [selectedServiceId, setSelectedServiceId] = useState<number | null>(null);
  const [dnsForceOpenKey, setDnsForceOpenKey] = useState(0);

  useEffect(() => {
    if (open) {
      if (initialClientId) setSelectedClientId(initialClientId);
      if (initialStudentId) setSelectedStudentId(initialStudentId);
    }
  }, [open, initialClientId, initialStudentId]);

  const { data: allTemplates = [], isLoading: loadingTemplates } =
    trpc.agreements.listTemplates.useQuery(undefined, { enabled: open });

  const { data: contactsData = [], isLoading: loadingContacts } =
    trpc.contacts.list.useQuery(undefined, { enabled: open });

  const { data: servicesData = [] } = trpc.services.list.useQuery(undefined, {
    enabled: open,
  });

  // Only approved ("active") templates from Templates can be prepared for families
  const approvedTemplates = useMemo(
    () => allTemplates.filter((t: any) => t.status === "active"),
    [allTemplates]
  );

  // Auto-select default approved service agreement template
  useEffect(() => {
    if (!open) return;
    if (approvedTemplates.length === 0) {
      setSelectedTemplateId(null);
      return;
    }
    if (!selectedTemplateId || !approvedTemplates.some((t: any) => t.id === selectedTemplateId)) {
      const preferred =
        approvedTemplates.find((t: any) => t.agreementType === "service_agreement") ||
        approvedTemplates[0];
      setSelectedTemplateId(preferred.id);
    }
  }, [open, approvedTemplates, selectedTemplateId]);

  const families = useMemo(() => {
    const parents = contactsData.filter((c: any) => !c.parentContactId);
    if (!familySearch.trim()) return parents;
    const q = familySearch.toLowerCase();
    return parents.filter((c: any) => {
      const name = `${c.firstName || ""} ${c.lastName || ""}`.toLowerCase();
      return name.includes(q) || String(c.email || "").toLowerCase().includes(q);
    });
  }, [contactsData, familySearch]);

  const studentsForFamily = useMemo(() => {
    if (!selectedClientId) return [];
    return contactsData.filter((c: any) => c.parentContactId === selectedClientId);
  }, [contactsData, selectedClientId]);

  // Auto-select sole student for convenience when a family has 1 child
  useEffect(() => {
    if (!selectedClientId) {
      setSelectedStudentId(null);
      return;
    }
    if (studentsForFamily.length === 1 && !selectedStudentId) {
      setSelectedStudentId(studentsForFamily[0].id);
    } else if (
      selectedStudentId &&
      !studentsForFamily.some((s: any) => s.id === selectedStudentId)
    ) {
      setSelectedStudentId(null);
    }
  }, [selectedClientId, studentsForFamily, selectedStudentId]);

  const activeTemplate = useMemo(
    () => approvedTemplates.find((t: any) => t.id === selectedTemplateId) || null,
    [approvedTemplates, selectedTemplateId]
  );

  const previewQuery = trpc.agreements.previewFromTemplate.useQuery(
    {
      templateId: selectedTemplateId!,
      clientId: selectedClientId!,
      studentContactId: selectedStudentId || undefined,
      serviceId: selectedServiceId || undefined,
    },
    {
      enabled: open && Boolean(selectedTemplateId) && Boolean(selectedClientId),
    }
  );

  const targetContactId = selectedStudentId || selectedClientId || null;
  const { data: dnsEval } = trpc.doNotServe.evaluateCandidate.useQuery(
    {
      contactId: targetContactId || undefined,
      channel: "agreements",
      targetEntityType: "contact",
      targetEntityId: String(targetContactId || "agreement"),
    },
    { enabled: open && Boolean(targetContactId) }
  );

  const createMut = trpc.agreements.createFromTemplate.useMutation({
    onSuccess: (res, vars) => {
      toast.success(
        vars.sendImmediately
          ? `Agreement sent (Version ${res.templateVersion})`
          : `Draft saved (Version ${res.templateVersion})`
      );
      onCreated(res.id);
      onClose();
    },
    onError: (err) => {
      if (isDoNotServeReviewError(err)) {
        setDnsForceOpenKey((k) => k + 1);
        toast.info("Review Do Not Serve restriction before sending agreement.");
        return;
      }
      toast.error(err.message || "Could not prepare agreement");
    },
  });

  const handleCreate = (sendImmediately: boolean) => {
    if (!selectedTemplateId || !selectedClientId || createMut.isPending) return;
    createMut.mutate({
      templateId: selectedTemplateId,
      clientId: selectedClientId,
      studentContactId: selectedStudentId || undefined,
      serviceId: selectedServiceId || undefined,
      title: activeTemplate?.name,
      sendImmediately,
      dispatchEmail: sendImmediately,
      requireApproved: true,
    });
  };

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => !nextOpen && onClose()}>
      <DialogContent
        data-testid="agreements-prepare-modal"
        className="max-w-5xl sm:max-w-[960px] w-[96vw] max-h-[92vh] flex flex-col bg-[#061326] border border-[#C9A457]/65 text-[#FAF2DE] p-0 overflow-hidden shadow-[0_28px_72px_rgba(0,0,0,0.92)]"
      >
        <DialogHeader
          className="px-6 pt-5 pb-4 border-b border-[#223F66]"
          style={{
            background: "linear-gradient(180deg, #122B47 0%, #091A31 100%)",
          }}
        >
          <DialogTitle
            className="text-[22px] font-bold text-[#FAF2DE] flex items-center gap-2.5"
            style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
          >
            <FileSignature className="w-5 h-5 text-[#E5C16C]" />
            <span>Prepare Agreement</span>
          </DialogTitle>
          <p className="text-[13px] text-[#C8D6E8] mt-0.5">
            Select a family, review the approved service agreement from Templates with their filled fields, then save a draft or send for signature.
          </p>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          {loadingTemplates ? (
            <div className="py-12 text-center text-[13px] text-[#B8CBE0]">
              Loading approved agreement templates from Templates…
            </div>
          ) : approvedTemplates.length === 0 ? (
            <div
              data-testid="agreements-missing-template-notice"
              className="rounded-xl border border-[#C9A457]/55 bg-[#0B1E38] p-6 text-center space-y-3"
            >
              <AlertTriangle className="w-8 h-8 text-[#E5C16C] mx-auto" />
              <h3
                className="text-lg font-bold text-[#FAF2DE]"
                style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
              >
                No Approved Service Agreement Found
              </h3>
              <p className="text-[13px] text-[#C8D6E8] max-w-md mx-auto leading-relaxed">
                Approve a Service Agreement template in Templates before preparing an agreement for a family. Template authoring and approval live exclusively in Templates.
              </p>
              <div className="pt-1">
                <button
                  type="button"
                  data-testid="agreements-open-templates-btn"
                  onClick={() => {
                    onClose();
                    setLocation("/templates?view=agreement-templates");
                  }}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-[13.5px] font-bold text-[#081529] border border-[#F8E0A1] cursor-pointer hover:brightness-105 transition-all"
                  style={{
                    background:
                      "linear-gradient(180deg, #F4DA92 0%, #DBB45F 52%, #B88D3B 100%)",
                  }}
                >
                  <span>Open Templates</span>
                  <ExternalLink className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-[340px_1fr] gap-5 items-start">
              {/* Left Configuration Column */}
              <div className="space-y-4">
                {/* Approved Template Info Box */}
                <div className="rounded-xl bg-[#0B1E38] border border-[#2C4B74] p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] uppercase tracking-wider font-semibold text-[#D4B062]">
                      Approved Template
                    </span>
                    {activeTemplate && (
                      <span
                        data-testid="prepare-template-version-badge"
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-[#10382D] border border-[#2E8566] text-[#A7F3D0]"
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        Version {activeTemplate.version || 1}
                      </span>
                    )}
                  </div>

                  {approvedTemplates.length === 1 ? (
                    <div className="text-[15px] font-bold text-[#FAF2DE]">
                      {activeTemplate?.name}
                    </div>
                  ) : (
                    <select
                      value={selectedTemplateId ?? ""}
                      onChange={(e) => setSelectedTemplateId(Number(e.target.value) || null)}
                      data-testid="prepare-template-select"
                      className="w-full rounded-lg bg-[#000820] border border-[#2C4B74] px-3 py-2 text-[13px] text-[#FAF2DE] focus:outline-none focus:border-[#D4B062]"
                    >
                      {approvedTemplates.map((tpl: any) => (
                        <option key={tpl.id} value={tpl.id}>
                          {tpl.name} (Version {tpl.version || 1})
                        </option>
                      ))}
                    </select>
                  )}

                  <div className="text-[11.5px] text-[#9EB4CF] flex items-center justify-between pt-0.5">
                    <span>Managed in Templates</span>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        setLocation("/templates?view=agreement-templates");
                      }}
                      className="text-[#E5C16C] hover:text-[#FFF4D4] underline underline-offset-2 cursor-pointer"
                    >
                      Open Templates
                    </button>
                  </div>
                </div>

                {/* Family Picker */}
                <div className="rounded-xl bg-[#0B1E38] border border-[#2C4B74] p-3.5 space-y-2.5">
                  <label
                    htmlFor="prepare-family-select"
                    className="block text-[11px] uppercase tracking-wider font-semibold text-[#D4B062]"
                  >
                    Select Family *
                  </label>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#8AAEDB] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={familySearch}
                      onChange={(e) => setFamilySearch(e.target.value)}
                      placeholder="Filter families by name or email…"
                      className="w-full h-9 pl-8 pr-3 rounded-lg bg-[#000820] border border-[#24436D] text-[12.5px] text-[#FAF2DE] placeholder:text-[#6680A3] focus:outline-none focus:border-[#D4B062]"
                    />
                  </div>

                  <select
                    id="prepare-family-select"
                    value={selectedClientId ?? ""}
                    onChange={(e) => setSelectedClientId(Number(e.target.value) || null)}
                    data-testid="prepare-family-select"
                    className="w-full rounded-lg bg-[#000820] border border-[#2C4B74] px-3 py-2 text-[13px] text-[#FAF2DE] focus:outline-none focus:border-[#D4B062]"
                  >
                    <option value="">
                      {loadingContacts ? "Loading families…" : "Choose a family…"}
                    </option>
                    {families.map((c: any) => (
                      <option key={c.id} value={c.id}>
                        {`${c.firstName || ""} ${c.lastName || ""}`.trim() || c.email || `Family #${c.id}`}
                        {c.email ? ` (${c.email})` : ""}
                      </option>
                    ))}
                  </select>

                  {studentsForFamily.length > 0 && (
                    <div className="space-y-1 pt-1">
                      <label
                        htmlFor="prepare-student-select"
                        className="block text-[11px] uppercase tracking-wider font-semibold text-[#9EB4CF]"
                      >
                        Student (optional)
                      </label>
                      <select
                        id="prepare-student-select"
                        value={selectedStudentId ?? ""}
                        onChange={(e) => setSelectedStudentId(Number(e.target.value) || null)}
                        className="w-full rounded-lg bg-[#000820] border border-[#24436D] px-3 py-1.5 text-[12.5px] text-[#FAF2DE] focus:outline-none focus:border-[#D4B062]"
                      >
                        <option value="">General family agreement</option>
                        {studentsForFamily.map((s: any) => (
                          <option key={s.id} value={s.id}>
                            {`${s.firstName || ""} ${s.lastName || ""}`.trim()}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {servicesData.length > 0 && (
                    <div className="space-y-1 pt-1">
                      <label
                        htmlFor="prepare-service-select"
                        className="block text-[11px] uppercase tracking-wider font-semibold text-[#9EB4CF]"
                      >
                        Service / Fee Schedule (optional)
                      </label>
                      <select
                        id="prepare-service-select"
                        value={selectedServiceId ?? ""}
                        onChange={(e) => setSelectedServiceId(Number(e.target.value) || null)}
                        className="w-full rounded-lg bg-[#000820] border border-[#24436D] px-3 py-1.5 text-[12.5px] text-[#FAF2DE] focus:outline-none focus:border-[#D4B062]"
                      >
                        <option value="">Default template scope</option>
                        {servicesData.map((svc: any) => (
                          <option key={svc.id} value={svc.id}>
                            {svc.name}
                            {svc.price ? ` ($${svc.price})` : ""}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                <DoNotServeChannelGuard
                  evaluation={dnsEval}
                  channel="agreements"
                  targetEntityType="contact"
                  targetEntityId={String(targetContactId || "agreement")}
                  forceOpenKey={dnsForceOpenKey}
                />
              </div>

              {/* Right Full-Document Ivory Preview */}
              <div className="rounded-xl bg-[#122B47] border border-[#2C4B74] p-4 shadow-inner">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <span className="text-[11.5px] uppercase tracking-wider font-semibold text-[#E5C16C]">
                    Full-Document Preview Before Sending
                  </span>
                  {previewQuery.data && (
                    <span className="text-[11.5px] text-[#D6E0EE]">
                      {previewQuery.data.templateName} · Version {previewQuery.data.templateVersion}
                    </span>
                  )}
                </div>

                {!selectedClientId ? (
                  <div className="rounded-lg bg-[#07162B]/80 border border-dashed border-[#345682] py-16 px-6 text-center text-[13px] text-[#B8CBE0]">
                    Choose a family on the left to fill their fields and preview the full agreement before sending.
                  </div>
                ) : previewQuery.isLoading ? (
                  <div className="rounded-lg bg-[#F5EFE2] text-[#334155] py-16 text-center text-[13px]">
                    Filling family fields into approved template…
                  </div>
                ) : previewQuery.data ? (
                  <div
                    data-testid="prepare-full-document-preview"
                    className="rounded-[4px] bg-[#F5EFE2] text-[#1A222E] border border-[#C7B89A] p-6 sm:p-8 max-h-[50vh] overflow-y-auto shadow-[0_12px_28px_rgba(0,0,0,0.65)]"
                  >
                    <div className="text-center pb-4 border-b border-[#B9AB92]/75">
                      <h3
                        className="text-[22px] font-bold text-[#121A26]"
                        style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                      >
                        {previewQuery.data.title}
                      </h3>
                      <p
                        className="text-[16px] italic text-[#1E293B] mt-0.5"
                        style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                      >
                        {previewQuery.data.familyName}
                      </p>
                      <p className="text-[12px] text-[#475569] mt-1">
                        Version {previewQuery.data.templateVersion} · Ready to prepare
                      </p>
                    </div>
                    <div
                      className="mt-5 text-[14px] leading-[1.68] text-[#1D2533] [&_p]:mb-3 [&_h1]:text-lg [&_h1]:font-bold [&_h2]:text-base [&_h2]:font-bold [&_ul]:list-disc [&_ul]:pl-5"
                      style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}
                      dangerouslySetInnerHTML={{ __html: previewQuery.data.renderedContent }}
                    />
                  </div>
                ) : null}
              </div>
            </div>
          )}
        </div>

        {approvedTemplates.length > 0 && (
          <DialogFooter className="px-6 py-3.5 border-t border-[#1E3B63] bg-[#040E20] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-[13px] font-semibold text-[#CBD8EA] hover:text-white cursor-pointer"
            >
              Cancel
            </button>
            <div className="flex items-center gap-2.5 flex-wrap justify-end">
              <button
                type="button"
                disabled={!selectedClientId || !selectedTemplateId || createMut.isPending}
                onClick={() => handleCreate(false)}
                data-testid="prepare-save-draft-btn"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-[13px] font-semibold bg-[#122B47] border border-[#3B5E8C] text-[#FAF2DE] hover:border-[#D4B062] disabled:opacity-45 cursor-pointer transition-colors"
              >
                <Save className="w-3.5 h-3.5 text-[#E5C16C]" />
                <span>Save draft</span>
              </button>
              <button
                type="button"
                disabled={!selectedClientId || !selectedTemplateId || createMut.isPending}
                onClick={() => handleCreate(true)}
                data-testid="prepare-send-agreement-btn"
                className="inline-flex items-center gap-2 px-5 py-2 rounded-lg text-[13.5px] font-bold text-[#081529] border border-[#F8E0A1] disabled:opacity-45 hover:brightness-105 cursor-pointer transition-all"
                style={{
                  background:
                    "linear-gradient(180deg, #F4DA92 0%, #DBB45F 52%, #B88D3B 100%)",
                }}
              >
                <Send className="w-3.5 h-3.5" />
                <span>{createMut.isPending ? "Sending…" : "Send agreement"}</span>
              </button>
            </div>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
