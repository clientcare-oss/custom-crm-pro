import React, { useState } from "react";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  FileSignature,
  Pencil,
  PlusCircle,
  Trash2,
} from "lucide-react";
import { AgreementTemplateModal } from "./AgreementTemplateModal";

export function AgreementTemplatesManager({ onBack }: { onBack: () => void }) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);

  const { data: templates = [], isLoading, refetch } =
    trpc.agreements.listTemplates.useQuery();

  const deleteMut = trpc.agreements.deleteTemplate.useMutation({
    onSuccess: () => {
      toast.success("Template archived");
      refetch();
    },
    onError: (e) => toast.error(e.message || "Could not archive template"),
  });

  const visibleTemplates = templates.filter((t: any) => t.status !== "archived");

  return (
    <div data-testid="templates-agreement-manager" className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#3A2C18] pb-5">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={onBack}
            className="mt-1 p-2 rounded-lg bg-[#05142B] border border-[#3A2C18] text-[#D8C7A5] hover:border-[#C5A059] hover:text-[#FFF4D4] cursor-pointer"
            aria-label="Back to Templates hub"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-2xl font-serif font-bold text-[#FFF4D4]">
              Service Agreement Templates
            </h1>
            <p className="text-xs sm:text-sm text-[#C6B697] mt-1">
              Create, edit, and approve versioned service agreements. Approved versions flow directly into the Agreements Signing Desk without altering previously sent family copies.
            </p>
          </div>
        </div>

        <Button
          type="button"
          onClick={() => {
            setEditingId(null);
            setModalOpen(true);
          }}
          data-testid="templates-new-agreement-template-btn"
          className="gap-2 bg-gradient-to-r from-[#DFBE77] via-[#C5A059] to-[#9E7D3B] text-[#07162B] font-bold border border-[#FFE394]/50 cursor-pointer shrink-0"
        >
          <PlusCircle className="w-4 h-4" />
          <span>New Agreement Template</span>
        </Button>
      </div>

      {isLoading ? (
        <div className="py-16 text-center text-sm text-[#C6B697]">
          Loading agreement templates…
        </div>
      ) : visibleTemplates.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#3A2C18] bg-[#05142B]/80 p-12 text-center space-y-3">
          <FileSignature className="w-10 h-10 text-[#C5A059] mx-auto" />
          <h3 className="text-lg font-serif font-bold text-[#FFF4D4]">
            No service agreement templates yet
          </h3>
          <p className="text-xs sm:text-sm text-[#C6B697] max-w-md mx-auto">
            Create and approve your first Service Agreement template here so advocates can prepare family copies from the Agreements Signing Desk.
          </p>
          <Button
            type="button"
            onClick={() => {
              setEditingId(null);
              setModalOpen(true);
            }}
            className="mt-2 bg-gradient-to-r from-[#DFBE77] via-[#C5A059] to-[#9E7D3B] text-[#07162B] font-bold cursor-pointer"
          >
            Create First Agreement Template
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleTemplates.map((tpl: any) => {
            const isApproved = tpl.status === "active";
            return (
              <div
                key={tpl.id}
                data-testid={`agreement-template-card-${tpl.id}`}
                className="rounded-2xl border border-[#3A2C18] bg-[#05142B]/90 p-5 flex flex-col justify-between gap-4 shadow-[0_8px_24px_rgba(0,0,0,0.8)] hover:border-[#C5A059]/60 transition-all"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-serif font-bold text-lg text-[#FFF4D4] leading-snug">
                      {tpl.name}
                    </h3>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Badge className="bg-[#020A17] text-[#FFE394] border border-[#3A2C18] text-[11px] font-mono">
                        Version {tpl.version || 1}
                      </Badge>
                      {isApproved ? (
                        <Badge className="bg-emerald-950/75 text-emerald-300 border border-emerald-500/40 gap-1 text-[11px]">
                          <CheckCircle2 className="w-3 h-3" />
                          Approved
                        </Badge>
                      ) : (
                        <Badge className="bg-slate-800/80 text-slate-300 border border-slate-600 gap-1 text-[11px]">
                          <Clock className="w-3 h-3" />
                          Draft
                        </Badge>
                      )}
                    </div>
                  </div>
                  {tpl.description && (
                    <p className="text-xs text-[#C6B697] leading-relaxed">{tpl.description}</p>
                  )}
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-[#3A2C18]/70">
                  <span className="text-[11px] text-[#A69371]">
                    Updated{" "}
                    {tpl.updatedAt ? new Date(tpl.updatedAt).toLocaleDateString() : "recently"}
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setEditingId(tpl.id);
                        setModalOpen(true);
                      }}
                      className="h-8 text-xs border-[#3A2C18] bg-[#020A17] text-[#FFE394] hover:border-[#C5A059] gap-1.5 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      Edit / New Version
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => deleteMut.mutate({ id: tpl.id })}
                      className="h-8 w-8 p-0 border-rose-500/35 bg-[#020A17] text-rose-400 hover:bg-rose-950 cursor-pointer"
                      title="Archive template"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <AgreementTemplateModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        templateId={editingId}
        onSuccess={() => refetch()}
      />
    </div>
  );
}
