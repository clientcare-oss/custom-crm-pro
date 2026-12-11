import React, { useEffect, useMemo, useState } from "react";
import PageIdBadge from "@/components/PageIdBadge";
import { ScopedErrorBoundary } from "@/components/ScopedErrorBoundary";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { ChevronLeft, FileSignature, Search } from "lucide-react";
import { AgreementPaperDocument } from "@/components/agreements/AgreementPaperDocument";
import { PrepareAgreementModal } from "@/components/agreements/PrepareAgreementModal";
import { ContinueDraftModal } from "@/components/agreements/ContinueDraftModal";
import { AgreementDeliveryHistoryDrawer } from "@/components/agreements/AgreementDeliveryHistoryDrawer";

function readInitialQueryParams(): {
  clientId: number | null;
  studentId: number | null;
  agreementId: number | null;
  prepare: boolean;
} {
  if (typeof window === "undefined") {
    return { clientId: null, studentId: null, agreementId: null, prepare: false };
  }
  const params = new URLSearchParams(window.location.search);
  const parsePosInt = (v: string | null): number | null => {
    const n = Number(v);
    return Number.isInteger(n) && n > 0 ? n : null;
  };
  return {
    clientId: parsePosInt(params.get("clientId")),
    studentId: parsePosInt(params.get("studentId")),
    agreementId: parsePosInt(params.get("agreementId")),
    prepare: params.get("prepare") === "1" || params.get("prepare") === "true",
  };
}

function formatPaperDateMeta(agreement: any): string {
  const fmt = (d: string | Date) =>
    new Date(d).toLocaleDateString("en-US", {
      month: "long",
      day: "numeric",
    });

  if (agreement.status === "Signed" || agreement.status === "Completed" || agreement.signedAt) {
    return agreement.signedAt || agreement.completedAt
      ? `Signed ${fmt(agreement.signedAt || agreement.completedAt)}`
      : "Signed";
  }
  if (agreement.sentAt) {
    return `Sent ${fmt(agreement.sentAt)}`;
  }
  if (agreement.status === "Voided") {
    return "Voided";
  }
  return agreement.createdAt ? `Draft · ${fmt(agreement.createdAt)}` : "Draft";
}

function StatusPill({ status }: { status: string }) {
  switch (status) {
    case "Awaiting signature":
      return (
        <span
          className="inline-flex items-center justify-center px-3 py-1 rounded-full text-[11.5px] font-semibold text-[#121923] whitespace-nowrap shadow-[0_2px_6px_rgba(0,0,0,0.45)]"
          style={{
            background: "linear-gradient(180deg, #E2C686 0%, #BD984B 100%)",
          }}
        >
          Awaiting signature
        </span>
      );
    case "Filed in Vault":
      return (
        <span className="inline-flex items-center justify-center px-3 py-1 rounded-full text-[11.5px] font-medium bg-[#183340] border border-[#446D7D] text-[#D3E8F0] whitespace-nowrap">
          Filed in Vault
        </span>
      );
    case "Signed":
      return (
        <span className="inline-flex items-center justify-center px-3 py-1 rounded-full text-[11.5px] font-semibold bg-[#10382D] border border-[#2E8566] text-[#A7F3D0] whitespace-nowrap">
          Signed
        </span>
      );
    case "Voided":
      return (
        <span className="inline-flex items-center justify-center px-3 py-1 rounded-full text-[11.5px] font-medium bg-[#331721] border border-[#8A3E4D] text-[#FBC5CF] whitespace-nowrap">
          Voided
        </span>
      );
    case "Draft":
    default:
      return (
        <span className="inline-flex items-center justify-center px-3 py-1 rounded-full text-[11.5px] font-medium bg-[#1A2F4A] border border-[#436185] text-[#CBD8EA] whitespace-nowrap">
          Draft
        </span>
      );
  }
}

function AgreementsSigningDeskContent() {
  const initialQuery = useMemo(() => readInitialQueryParams(), []);

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(initialQuery.agreementId);
  const [mobileShowReader, setMobileShowReader] = useState(Boolean(initialQuery.agreementId));
  const [prepareOpen, setPrepareOpen] = useState(initialQuery.prepare);
  const [continueDraftOpen, setContinueDraftOpen] = useState(false);
  const [deliveryHistoryOpen, setDeliveryHistoryOpen] = useState(false);

  const utils = trpc.useUtils();
  const listQuery = trpc.agreements.list.useQuery();
  const agreements = listQuery.data || [];

  const filteredAgreements = useMemo(() => {
    if (!searchQuery.trim()) return agreements;
    const q = searchQuery.toLowerCase();
    return agreements.filter((ag: any) => {
      const family = String(ag.clientName || "").toLowerCase();
      const title = String(ag.title || "").toLowerCase();
      const status = String(ag.displayStatus || ag.status || "").toLowerCase();
      return family.includes(q) || title.includes(q) || status.includes(q);
    });
  }, [agreements, searchQuery]);

  // Auto-select deep-linked agreement/client or first matching agreement on desktop
  // Wait for listQuery to finish loading so initialQuery.agreementId is never cleared prematurely
  useEffect(() => {
    if (listQuery.isLoading) return;
    if (agreements.length === 0) {
      setSelectedId(null);
      return;
    }
    if (selectedId && agreements.some((a: any) => a.id === selectedId)) {
      return;
    }
    if (initialQuery.agreementId && agreements.some((a: any) => a.id === initialQuery.agreementId)) {
      setSelectedId(initialQuery.agreementId);
      return;
    }
    if (initialQuery.clientId) {
      const clientMatch = agreements.find((a: any) => a.clientId === initialQuery.clientId);
      if (clientMatch) {
        setSelectedId(clientMatch.id);
        return;
      }
    }
    setSelectedId(agreements[0].id);
  }, [listQuery.isLoading, agreements, selectedId, initialQuery.agreementId, initialQuery.clientId]);

  const detailQuery = trpc.agreements.get.useQuery(
    { id: selectedId! },
    { enabled: Boolean(selectedId) }
  );

  const sendReminderMut = trpc.agreements.sendReminder.useMutation({
    onSuccess: (res) => {
      utils.agreements.get.invalidate({ id: selectedId! });
      utils.agreements.list.invalidate();
      toast.success(
        res.recipientEmail
          ? `Reminder sent to ${res.recipientEmail}`
          : "Signature reminder recorded"
      );
    },
    onError: (err) => toast.error(err.message || "Could not send reminder"),
  });

  const voidMut = trpc.agreements.void.useMutation({
    onSuccess: () => {
      utils.agreements.get.invalidate({ id: selectedId! });
      utils.agreements.list.invalidate();
      toast.success("Agreement voided");
    },
    onError: (err) => toast.error(err.message || "Could not void agreement"),
  });

  const selectedSummary = useMemo(
    () => agreements.find((a: any) => a.id === selectedId) || null,
    [agreements, selectedId]
  );

  const detail = detailQuery.data;
  const activeAgreement = detail?.agreement || selectedSummary;
  const activeDisplayStatus: string =
    detail?.displayStatus || selectedSummary?.displayStatus || "Draft";
  const activeVaultFiled = Boolean(detail?.vaultFiled ?? selectedSummary?.vaultFiled);
  const activeVaultUrl: string | null =
    detail?.vaultFileUrl || selectedSummary?.vaultFileUrl || activeAgreement?.signedPdfUrl || null;
  const activeTemplateVersion: number =
    detail?.templateVersion ?? selectedSummary?.templateVersion ?? 1;

  const activeFamilyLabel = useMemo(() => {
    if (detail?.client) {
      const full = `${detail.client.firstName || ""} ${detail.client.lastName || ""}`.trim();
      if (full) return full;
    }
    return selectedSummary?.clientName || "Family";
  }, [detail?.client, selectedSummary?.clientName]);

  const activeSigner = useMemo(() => {
    const signers = detail?.signers || [];
    return signers.find((s: any) => s.role === "client") || signers[0] || null;
  }, [detail?.signers]);

  const isExecuted =
    activeAgreement?.status === "Signed" ||
    activeAgreement?.status === "Completed" ||
    Boolean(activeAgreement?.contentLocked);

  const isDraft = activeDisplayStatus === "Draft";
  const isAwaiting = activeDisplayStatus === "Awaiting signature";

  const handleSelectFamilyRow = (id: number) => {
    setSelectedId(id);
    setMobileShowReader(true);
  };

  const handlePrimaryNextAction = () => {
    if (!activeAgreement) return;
    if (isDraft) {
      setContinueDraftOpen(true);
      return;
    }
    if (isAwaiting) {
      sendReminderMut.mutate({
        id: activeAgreement.id,
        origin: typeof window !== "undefined" ? window.location.origin : undefined,
      });
      return;
    }
    if (isExecuted) {
      if (activeVaultFiled && activeVaultUrl) {
        window.open(activeVaultUrl, "_blank", "noopener,noreferrer");
      } else {
        toast.info("This agreement is signed, and its Document Vault copy is still finalizing.");
      }
    }
  };

  const primaryActionLabel = isDraft
    ? "Continue draft"
    : isAwaiting
      ? sendReminderMut.isPending
        ? "Sending reminder…"
        : "Send reminder"
      : isExecuted
        ? "Open signed copy"
        : null;

  const deskActionBtnCls =
    "min-w-[210px] px-6 py-2.5 rounded-[9px] text-[14.5px] font-medium text-[#FAF2DE] border border-[#D4B062]/85 hover:border-[#FFE4A0] hover:text-[#FFE4A0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFE394] disabled:opacity-45 cursor-pointer transition-all shadow-[0_6px_18px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(255,244,212,0.18)]";

  return (
    <div
      data-testid="agreements-signing-desk"
      className="min-h-screen w-full overflow-x-clip text-[#FAF2DE]"
      style={{
        backgroundColor: "#000820",
        backgroundImage:
          "radial-gradient(ellipse 85% 45% at 50% 0%, rgba(18,43,71,0.68) 0%, rgba(4,14,34,0.94) 55%, #000820 100%)",
      }}
    >
      <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-7 pt-3.5 pb-8 lg:pb-6 space-y-4">
        {/* ── Signing Desk Header ───────────────────────────────────────────── */}
        <header className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-3 flex-wrap">
              <div className="inline-flex flex-col">
                <h1
                  className="text-[30px] sm:text-[36px] font-bold tracking-wide leading-none pb-1.5 text-[#F0D388]"
                  style={{
                    fontFamily: "'Playfair Display', Georgia, serif",
                    textShadow:
                      "0 1px 0 rgba(255,248,220,0.28), 0 3px 6px rgba(0,0,0,0.9)",
                  }}
                >
                  Agreements
                </h1>
                <span
                  aria-hidden="true"
                  className="block w-full h-[1.5px]"
                  style={{
                    background:
                      "linear-gradient(90deg, rgba(201,164,87,0.82) 0%, #F4DA92 50%, rgba(201,164,87,0.82) 100%)",
                  }}
                />
              </div>
              <PageIdBadge id="PG-046" name="Agreements" inline />
            </div>
            <p className="text-[14px] sm:text-[15px] text-[#DCE5F2] mt-1.5 font-normal">
              Track family signatures and open signed copies.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setPrepareOpen(true)}
            data-testid="agreements-prepare-btn"
            className="self-start sm:self-center px-6 py-2.5 rounded-[10px] text-[15.5px] sm:text-[16.5px] font-medium text-[#FAF2DE] border border-[#D8B464] hover:border-[#FFF0BA] hover:text-[#FFF4D4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFE394] cursor-pointer transition-all shadow-[0_8px_22px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,244,212,0.24),inset_0_-2px_0_rgba(181,137,52,0.55)]"
            style={{
              background: "linear-gradient(180deg, #132C4B 0%, #0A1D36 58%, #051123 100%)",
              fontFamily: "'Playfair Display', Georgia, serif",
            }}
          >
            Prepare agreement
          </button>
        </header>

        {/* ── Desk Body: Empty State OR Two-Column Signing Desk ─────────────── */}
        {listQuery.isLoading ? (
          <div className="rounded-xl border border-[#233E66] bg-[#040E21]/90 py-20 text-center text-[14px] text-[#B8CBE0]">
            Loading family agreements…
          </div>
        ) : agreements.length === 0 ? (
          <section
            data-testid="agreements-empty-desk"
            className="rounded-[14px] border border-[#2B4B74] bg-[#122B47]/90 px-6 py-16 text-center shadow-[0_18px_42px_rgba(0,0,0,0.8)] space-y-4"
          >
            <div className="w-14 h-14 rounded-2xl bg-[#040E21] border border-[#C9A457]/60 flex items-center justify-center mx-auto text-[#E5C16C] shadow-lg">
              <FileSignature className="w-7 h-7" />
            </div>
            <div className="space-y-1.5 max-w-md mx-auto">
              <h2
                className="text-[24px] font-bold text-[#FAF2DE]"
                style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
              >
                Your signing desk is ready
              </h2>
              <p className="text-[14px] text-[#CBD8EA] leading-relaxed">
                Prepare an approved service agreement from Templates, preview the family&apos;s filled copy, and track signatures through Document Vault filing.
              </p>
            </div>
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setPrepareOpen(true)}
                data-testid="agreements-empty-prepare-btn"
                className="px-7 py-2.5 rounded-[10px] text-[15.5px] font-medium text-[#FAF2DE] border border-[#D8B464] hover:border-[#FFF0BA] hover:text-[#FFF4D4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFE394] cursor-pointer transition-all shadow-[0_8px_22px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,244,212,0.24)]"
                style={{
                  background:
                    "linear-gradient(180deg, #132C4B 0%, #0A1D36 58%, #051123 100%)",
                  fontFamily: "'Playfair Display', Georgia, serif",
                }}
              >
                Prepare your first agreement
              </button>
            </div>
          </section>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-[316px_minmax(0,1fr)] xl:grid-cols-[340px_minmax(0,1fr)] gap-4 lg:gap-5 items-start">
            {/* ── Left Column: Searchable Family List ───────────────────────── */}
            <aside
              aria-label="Family agreements list"
              data-testid="agreements-family-list"
              className={cn(
                "rounded-[12px] border border-[#24416B] bg-[#040E21]/92 p-3.5 shadow-[0_14px_34px_rgba(0,0,0,0.75)] flex flex-col gap-3 min-h-[380px] lg:min-h-[540px]",
                mobileShowReader ? "hidden lg:flex" : "flex"
              )}
            >
              {/* Search Box */}
              <div className="relative">
                <Search className="w-4 h-4 text-[#8DA8CB] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Find a family"
                  aria-label="Find a family"
                  data-testid="agreements-family-search"
                  className="w-full h-10 pl-9 pr-3 rounded-[8px] bg-[#07162B] border border-[#2B4973] text-[14px] text-[#FAF2DE] placeholder:text-[#8CA3C2] focus:outline-none focus:border-[#D4B062] transition-colors"
                />
              </div>

              {/* Family Agreement Rows */}
              <div className="flex-1 overflow-y-auto divide-y divide-[#1C3354]/80 pr-0.5">
                {filteredAgreements.length === 0 ? (
                  <div className="py-12 px-3 text-center text-[13px] text-[#9EB4CF]">
                    No families match &ldquo;{searchQuery}&rdquo;.
                  </div>
                ) : (
                  filteredAgreements.map((ag: any) => {
                    const isSelected = ag.id === selectedId;
                    const rowStatus = ag.displayStatus || ag.status;
                    return (
                      <div key={ag.id} className="py-1 first:pt-0">
                        <button
                          type="button"
                          onClick={() => handleSelectFamilyRow(ag.id)}
                          data-testid={`agreements-family-row-${ag.id}`}
                          aria-current={isSelected ? "true" : undefined}
                          className={cn(
                            "w-full text-left px-3 py-3 rounded-[8px] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C16C]",
                            isSelected
                              ? "bg-[#0D223F]/95 border border-[#DFBA67] shadow-[0_0_0_1px_rgba(223,186,103,0.18),0_6px_16px_rgba(0,0,0,0.45)]"
                              : "border border-transparent hover:bg-[#091A33]/85"
                          )}
                        >
                          <div className="flex items-center justify-between gap-2.5">
                            <div className="min-w-0 flex-1">
                              <div
                                className="text-[16px] font-semibold text-[#FAF2DE] truncate leading-snug"
                                style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                              >
                                {ag.clientName}
                              </div>
                              <div className="text-[11.5px] text-[#9EB4CF] truncate mt-0.5">
                                {ag.title} · v{ag.templateVersion || 1}
                              </div>
                            </div>

                            <span
                              aria-hidden="true"
                              className="w-[1px] h-6 bg-[#324F76] shrink-0"
                            />

                            <div className="shrink-0">
                              <StatusPill status={rowStatus} />
                            </div>
                          </div>
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </aside>

            {/* ── Right Column: Desk Blotter + Ivory Reader + Action Bar ────── */}
            <section
              aria-label="Selected agreement reader"
              className={cn(
                "min-w-0 flex flex-col gap-3.5",
                mobileShowReader ? "flex" : "hidden lg:flex"
              )}
            >
              {/* Mobile Back-to-List Control */}
              <div className="flex lg:hidden items-center justify-between">
                <button
                  type="button"
                  onClick={() => setMobileShowReader(false)}
                  data-testid="agreements-mobile-back"
                  className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-[#E5C16C] hover:text-[#FFF4D4] cursor-pointer py-1"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Back to families</span>
                </button>
                {activeDisplayStatus && <StatusPill status={activeDisplayStatus} />}
              </div>

              {activeAgreement ? (
                <>
                  <AgreementPaperDocument
                    mode="advocate"
                    title={activeAgreement.title}
                    familyLabel={activeFamilyLabel}
                    templateVersion={activeTemplateVersion}
                    dateMetaLabel={formatPaperDateMeta(activeAgreement)}
                    contentHtml={activeAgreement.content || ""}
                    isExecuted={isExecuted}
                    vaultFiled={activeVaultFiled}
                    signerName={activeAgreement.signerName || activeSigner?.name}
                    pendingSignerName={activeSigner?.name || activeFamilyLabel}
                    pendingSignerEmail={activeSigner?.email || detail?.client?.email}
                    signedAt={activeAgreement.signedAt || activeAgreement.completedAt}
                    signatureUrl={activeAgreement.signatureUrl || activeSigner?.signatureUrl}
                  />

                  {/* Centered Bottom Controls: View Delivery History + Single Next Action */}
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 pt-0.5 pr-0 lg:pr-12">
                    <button
                      type="button"
                      onClick={() => setDeliveryHistoryOpen(true)}
                      data-testid="agreements-view-delivery-history-btn"
                      className={deskActionBtnCls}
                      style={{
                        background:
                          "linear-gradient(180deg, #132C4B 0%, #091B32 58%, #040E1F 100%)",
                        fontFamily: "'Playfair Display', Georgia, serif",
                      }}
                    >
                      View delivery history
                    </button>

                    {primaryActionLabel && (
                      <button
                        type="button"
                        disabled={
                          (isAwaiting && sendReminderMut.isPending) ||
                          (isExecuted && !activeVaultFiled && !activeVaultUrl)
                        }
                        onClick={handlePrimaryNextAction}
                        data-testid="agreements-primary-next-action"
                        className={deskActionBtnCls}
                        style={{
                          background:
                            "linear-gradient(180deg, #132C4B 0%, #091B32 58%, #040E1F 100%)",
                          fontFamily: "'Playfair Display', Georgia, serif",
                        }}
                      >
                        {primaryActionLabel}
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <div className="rounded-[14px] border border-[#2B4B74] bg-[#122B47]/90 py-24 text-center text-[14px] text-[#CBD8EA]">
                  Select a family on the left to inspect their agreement copy.
                </div>
              )}
            </section>
          </div>
        )}
      </div>

      {/* ── Modals & Drawers ────────────────────────────────────────────────── */}
      <PrepareAgreementModal
        open={prepareOpen}
        onClose={() => setPrepareOpen(false)}
        initialClientId={initialQuery.clientId}
        initialStudentId={initialQuery.studentId}
        onCreated={(newAgreementId) => {
          utils.agreements.list.invalidate();
          setSelectedId(newAgreementId);
          setMobileShowReader(true);
        }}
      />

      <ContinueDraftModal
        open={continueDraftOpen}
        agreement={
          activeAgreement
            ? {
                id: activeAgreement.id,
                title: activeAgreement.title,
                content: activeAgreement.content || "",
                templateVersion: activeTemplateVersion,
              }
            : null
        }
        familyLabel={activeFamilyLabel}
        onClose={() => setContinueDraftOpen(false)}
        onUpdated={() => {
          utils.agreements.list.invalidate();
          if (selectedId) utils.agreements.get.invalidate({ id: selectedId });
        }}
      />

      <AgreementDeliveryHistoryDrawer
        open={deliveryHistoryOpen}
        onClose={() => setDeliveryHistoryOpen(false)}
        agreementTitle={activeAgreement?.title || "Service Agreement"}
        familyLabel={activeFamilyLabel}
        templateVersion={activeTemplateVersion}
        displayStatus={activeDisplayStatus}
        events={detail?.deliveryHistory || []}
        vaultFiled={activeVaultFiled}
        vaultFileUrl={activeVaultUrl}
        documentHash={activeAgreement?.documentHash}
        canVoid={Boolean(activeAgreement && !isExecuted && activeAgreement.status !== "Voided")}
        isVoiding={voidMut.isPending}
        onVoid={async (reason) => {
          if (!activeAgreement) return;
          await voidMut.mutateAsync({ id: activeAgreement.id, reason: reason || undefined });
        }}
      />
    </div>
  );
}

export default function Agreements() {
  return (
    <ScopedErrorBoundary moduleName="Agreements">
      <AgreementsSigningDeskContent />
    </ScopedErrorBoundary>
  );
}
