/**
 * client/src/components/complaint/forms/StateComplaintFormsDesk.tsx
 *
 * PG-020 · State Complaint Forms Reference Desk workspace.
 * Straight-on Admiralty reference desk:
 * - Raised champagne-gold serif "State Complaint Forms" title + edge-matched brass underline
 * - Up to 5 real team-usage "Frequently used" states + "Needs attention" filter
 * - Searchable alphabetical "All 50 states" directory with short status labels
 * - Large warm-ivory document preview with page nav, expanded view & "Open saved file"
 * - Right source & verification column (agency, webpage, direct download, link check,
 *   separate human verification "Awaiting review" / advocate + date)
 * - Centered machined brushed-brass "Compare copies" pull, "Upload replacement", and "Version history"
 */

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Filter,
  History,
  Loader2,
  Plus,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { normalizeStateCode50 } from "@shared/stateComplaintForms";
import { broadcastPageId } from "@/lib/pageIdRegistry";
import {
  StateDirectorySidebar,
  StateStatusPill,
} from "./StateDirectorySidebar";
import { FormDocumentPreview } from "./FormDocumentPreview";
import { FormSourceVerificationPanel } from "./FormSourceVerificationPanel";
import { CompareCopiesPull } from "./CompareCopiesPull";
import { FormComparisonModal } from "./FormComparisonModal";
import { FormVersionHistoryModal } from "./FormVersionHistoryModal";
import { AddOrReplaceFormModal } from "./AddOrReplaceFormModal";
import "@/styles/stateComplaintForms.css";

interface StateComplaintFormsDeskProps {
  initialStateCode?: string | null;
  initialFormId?: number | null;
  openedFromDraft?: boolean;
}

export function StateComplaintFormsDesk({
  initialStateCode,
  initialFormId,
  openedFromDraft = false,
}: StateComplaintFormsDeskProps) {
  const utils = trpc.useUtils();
  const normalizedInitial = normalizeStateCode50(initialStateCode) || "GA";

  const [selectedStateCode, setSelectedStateCode] = useState<string>(normalizedInitial);
  const [selectedFormId, setSelectedFormId] = useState<number | null>(initialFormId ?? null);
  const [searchQuery, setSearchQuery] = useState("");
  const [needsAttentionOnly, setNeedsAttentionOnly] = useState(false);

  const [uploadModalMode, setUploadModalMode] = useState<"add" | "replace" | null>(null);
  const [isCompareOpen, setIsCompareOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [forceEditSourceSeq, setForceEditSourceSeq] = useState(0);

  const recordedInitialRef = useRef<string | null>(null);

  useEffect(() => {
    broadcastPageId({
      id: "PG-020-FRM",
      name: "State Complaint Forms",
      category: "Advocacy",
    });
    return () => {
      broadcastPageId({
        id: "PG-020",
        name: "State Complaint Builder",
        category: "Advocacy",
      });
    };
  }, []);

  // Sync if URL-passed state changes
  useEffect(() => {
    const next = normalizeStateCode50(initialStateCode);
    if (next) {
      setSelectedStateCode(next);
    }
  }, [initialStateCode]);

  const directoryQuery = trpc.stateComplaintForms.getDirectory.useQuery();
  const detailQuery = trpc.stateComplaintForms.getStateDetail.useQuery(
    { stateCode: selectedStateCode, recordUsage: false },
    { enabled: Boolean(selectedStateCode) }
  );

  const recordUsageMutation = trpc.stateComplaintForms.recordUsage.useMutation({
    onSuccess: () => {
      utils.stateComplaintForms.getDirectory.invalidate();
    },
  });

  // Record initial usage when opened from a draft shortcut or initial state visit
  useEffect(() => {
    if (!selectedStateCode) return;
    if (recordedInitialRef.current === selectedStateCode) return;
    recordedInitialRef.current = selectedStateCode;
    recordUsageMutation.mutate({
      stateCode: selectedStateCode,
      action: openedFromDraft ? "view_from_draft" : "open_state",
    });
  }, [selectedStateCode, openedFromDraft]);

  const refreshStateQueries = async () => {
    await Promise.all([
      utils.stateComplaintForms.getDirectory.invalidate(),
      utils.stateComplaintForms.getStateDetail.invalidate({
        stateCode: selectedStateCode,
        recordUsage: false,
      }),
    ]);
  };

  const saveSourceMutation = trpc.stateComplaintForms.saveOfficialSource.useMutation({
    onSuccess: async () => { toast.success("Official source saved."); await refreshStateQueries(); },
    onError: (err) => toast.error(err.message || "Could not save official source."),
  });
  const updateFormMetaMutation = trpc.stateComplaintForms.updateFormMeta.useMutation({
    onSuccess: async () => { toast.success("Form source details updated."); await refreshStateQueries(); },
    onError: (err) => toast.error(err.message || "Could not update form source."),
  });
  const checkLinksMutation = trpc.stateComplaintForms.checkFormLinks.useMutation({
    onSuccess: async (updatedForm) => {
      const broken = updatedForm.webpageLinkStatus === "broken" || updatedForm.downloadLinkStatus === "broken";
      if (broken) toast.warning("Link check found a broken URL. Verification remains separate.");
      else toast.success("Source link responded. Remember to verify the saved copy separately.");
      await refreshStateQueries();
    },
    onError: (err) => toast.error(err.message || "Link check failed."),
  });
  const verifyMutation = trpc.stateComplaintForms.verifyCurrentCopy.useMutation({
    onSuccess: async () => { toast.success("Current saved form verified."); await refreshStateQueries(); },
    onError: (err) => toast.error(err.message || "Could not verify current copy."),
  });
  const createFormMutation = trpc.stateComplaintForms.createForm.useMutation({
    onSuccess: async (created) => {
      toast.success(`Saved "${created.title}".`);
      setUploadModalMode(null);
      setSelectedFormId(created.id);
      await refreshStateQueries();
    },
    onError: (err) => toast.error(err.message || "Could not save state form."),
  });
  const stageReplacementMutation = trpc.stateComplaintForms.stageReplacement.useMutation({
    onSuccess: async () => {
      toast.success("Proposed replacement staged. Pull or click Compare copies to review.");
      setUploadModalMode(null);
      await refreshStateQueries();
    },
    onError: (err) => toast.error(err.message || "Could not upload replacement."),
  });
  const publishReplacementMutation = trpc.stateComplaintForms.publishReplacement.useMutation({
    onSuccess: async () => {
      toast.success("New version published. Previous version archived in Version history.");
      setIsCompareOpen(false);
      await refreshStateQueries();
    },
    onError: (err) => toast.error(err.message || "Could not publish version."),
  });
  const cancelReplacementMutation = trpc.stateComplaintForms.cancelReplacement.useMutation({
    onSuccess: async () => {
      toast.info("Proposed replacement discarded. Current copy remains active.");
      setIsCompareOpen(false);
      await refreshStateQueries();
    },
    onError: (err) => toast.error(err.message || "Could not discard replacement."),
  });

  const allStates = directoryQuery.data?.states ?? [];
  const frequentlyUsed = directoryQuery.data?.frequentlyUsed ?? [];
  const needsAttentionCount = directoryQuery.data?.needsAttentionCount ?? 0;

  const filteredStates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allStates.filter((s) => {
      if (needsAttentionOnly && !s.needsAttention) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.code.toLowerCase() === q ||
        s.defaultAgencyName.toLowerCase().includes(q)
      );
    });
  }, [allStates, searchQuery, needsAttentionOnly]);

  const stateDetail = detailQuery.data ?? null;
  const stateForms = stateDetail?.forms ?? [];

  // Keep selectedFormId synced to valid form for the chosen state
  useEffect(() => {
    if (!stateDetail) return;
    if (stateDetail.forms.length === 0) {
      setSelectedFormId(null);
      return;
    }
    const found = stateDetail.forms.find((f) => f.id === selectedFormId);
    if (!found) {
      setSelectedFormId(stateDetail.forms[0].id);
    }
  }, [stateDetail?.state.code, stateDetail?.forms.length]);

  const selectedForm = useMemo(() => {
    if (!stateForms.length) return null;
    return stateForms.find((f) => f.id === selectedFormId) ?? stateForms[0];
  }, [stateForms, selectedFormId]);

  const handleSelectState = (code: string) => {
    setSelectedStateCode(code);
    setSelectedFormId(null);
    setIsCompareOpen(false);
    setIsHistoryOpen(false);
  };

  return (
    <div
      className="scf-desk-root px-4 sm:px-6 lg:px-7 py-2.5"
      data-testid="scf-desk-root"
    >
      <div className="max-w-[1440px] mx-auto space-y-2.5">
        {/* ── HEADER: CLEAN EYEBROW (NO MOCKUP LOGO) + RAISED CHAMPAGNE-GOLD TITLE ── */}
        <header className="space-y-2">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[10.5px] sm:text-[11px] uppercase tracking-[0.24em] text-[#A8BCD6] font-medium mb-1">
                STATE COMPLIANCE REFERENCE DESK
              </p>
              <div className="scf-title-lockup">
                <h1 className="scf-title">State Complaint Forms</h1>
                <span className="scf-title-underline" aria-hidden="true" />
              </div>
            </div>

            {/* Needs attention filter control */}
            <button
              type="button"
              onClick={() => setNeedsAttentionOnly((prev) => !prev)}
              data-testid="scf-needs-attention-filter"
              aria-pressed={needsAttentionOnly}
              className={cn(
                "px-3.5 py-2 rounded-md text-xs font-semibold inline-flex items-center gap-2 cursor-pointer transition-all",
                needsAttentionOnly ? "scf-gold-plate" : "scf-navy-btn"
              )}
            >
              <Filter className="w-3.5 h-3.5" />
              <span>Needs attention</span>
              <span
                className={cn(
                  "px-1.5 py-0.5 rounded font-mono text-[10.5px]",
                  needsAttentionOnly
                    ? "bg-[#061326]/20 text-[#061326]"
                    : "bg-[#030C1C] text-[#FFE394] border border-[#9A7D48]/50"
                )}
              >
                {needsAttentionCount}
              </span>
            </button>
          </div>

          {/* Frequently used states strip (up to 5 from actual team usage) */}
          <div
            className="flex flex-wrap items-center gap-2"
            data-testid="scf-frequently-used-bar"
          >
            <span className="font-serif text-[14.5px] text-[#E8E0CC] mr-1">
              Frequently used
            </span>
            {frequentlyUsed.length > 0 ? (
              frequentlyUsed.map((st) => {
                const isActive = st.code === selectedStateCode;
                return (
                  <button
                    key={st.code}
                    type="button"
                    onClick={() => handleSelectState(st.code)}
                    data-testid={`scf-freq-state-${st.code}`}
                    className={cn(
                      "px-3.5 py-1.5 rounded-md text-[13px] font-serif font-medium transition-all cursor-pointer",
                      isActive ? "scf-gold-plate font-semibold" : "scf-navy-btn"
                    )}
                    title={`${st.name} · ${st.statusLabel} (${st.usageCount} team uses)`}
                  >
                    {st.name}
                  </button>
                );
              })
            ) : (
              <span className="text-xs italic text-[#8FA5C4]">
                States opened by your team will appear here automatically.
              </span>
            )}
          </div>
        </header>

        {/* ── TWO-COLUMN REFERENCE DESK ─────────────────────────────────── */}
        <div className="flex flex-col lg:flex-row gap-4 items-stretch">
          <StateDirectorySidebar
            states={filteredStates}
            selectedStateCode={selectedStateCode}
            searchQuery={searchQuery}
            isLoading={directoryQuery.isLoading}
            onSearchChange={setSearchQuery}
            onSelectState={handleSelectState}
          />

          {/* RIGHT: Selected State Document Preview, Official Source & Brass Comparison Pull */}
          <section
            aria-label="Selected state form desk"
            className="scf-panel flex-1 min-w-0 p-3 sm:p-3.5 flex flex-col justify-between gap-2.5"
            data-testid="scf-detail-panel"
          >
            {detailQuery.isLoading || !stateDetail ? (
              <div className="flex-1 flex items-center justify-center py-20 gap-2 text-sm text-[#A9BCD6]">
                <Loader2 className="w-5 h-5 animate-spin text-[#DFBE77]" />
                <span>Loading state form record…</span>
              </div>
            ) : (
              <>
                {/* Top State Heading + Multi-Form Selector + Specific Attention Reason */}
                <div className="space-y-1.5 pb-2 border-b border-[#243E63]">
                  <div className="flex flex-wrap items-start justify-between gap-2.5">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h2
                          className="font-serif text-[24px] sm:text-[28px] font-semibold text-[#FFF4D4] leading-none"
                          data-testid="scf-selected-state-heading"
                        >
                          {stateDetail.state.name}
                        </h2>
                        <StateStatusPill
                          status={stateDetail.status}
                          label={stateDetail.statusLabel}
                          isSelected={false}
                        />
                      </div>
                      <p
                        className="text-[13.5px] sm:text-[14.5px] text-[#DCE5F2] mt-1"
                        data-testid="scf-selected-form-subtitle"
                      >
                        {selectedForm ? selectedForm.title : "No state complaint form on file"}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setUploadModalMode("add")}
                      data-testid="scf-header-add-form-btn"
                      className="scf-navy-btn px-3 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5 text-[#DFBE77]" />
                      <span>Add form</span>
                    </button>
                  </div>

                  {/* Multi-form selector strip when a state has multiple forms */}
                  {stateForms.length > 1 && (
                    <div
                      className="flex flex-wrap items-center gap-1.5 pt-1"
                      role="tablist"
                      aria-label={`Forms for ${stateDetail.state.name}`}
                      data-testid="scf-multi-form-selector"
                    >
                      {stateForms.map((f) => {
                        const active = selectedForm?.id === f.id;
                        return (
                          <button
                            key={f.id}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            onClick={() => setSelectedFormId(f.id)}
                            data-testid={`scf-form-tab-${f.id}`}
                            className={cn(
                              "px-3 py-1 rounded text-xs font-medium transition-all cursor-pointer",
                              active ? "scf-gold-plate font-semibold" : "scf-navy-btn"
                            )}
                          >
                            {f.title}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Specific Needs Attention reasons when applicable */}
                  {stateDetail.needsAttention && stateDetail.attentionReasons.length > 0 && (
                    <div
                      className="rounded-md bg-[#121C33] border border-[#9A7D48]/55 px-3 py-2 flex items-start gap-2 text-xs text-[#F5E6BF]"
                      data-testid="scf-attention-reasons"
                    >
                      <AlertCircle className="w-4 h-4 text-[#FFE394] shrink-0 mt-0.5" />
                      <div className="space-y-0.5">
                        <span className="font-semibold text-[#FFE394]">Needs attention: </span>
                        <span>
                          {stateDetail.attentionReasons.map((r) => r.message).join(" · ")}
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Middle Split: Large Document Preview (Center) + Official Source & Verification (Right) */}
                <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_258px] gap-4 items-start flex-1">
                  <FormDocumentPreview
                    version={selectedForm?.currentVersion ?? null}
                    emptyStateNode={
                      <div
                        className="scf-ivory-sheet rounded-md px-6 py-8 max-w-md w-full text-center space-y-4"
                        data-testid="scf-empty-state-card"
                      >
                        <div className="space-y-1.5">
                          <h3 className="font-serif text-lg font-semibold text-[#1A1610]">
                            No form on file for {stateDetail.state.name}
                          </h3>
                          <p className="text-xs text-[#4F4636] leading-relaxed">
                            Save the state’s official complaint webpage now or upload a PDF copy of the form so the team can review and verify it here.
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center justify-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => setUploadModalMode("add")}
                            data-testid="scf-empty-add-form-btn"
                            className="scf-gold-plate px-4 py-2 rounded-md text-xs font-bold cursor-pointer hover:brightness-105 inline-flex items-center gap-1.5"
                          >
                            <Upload className="w-3.5 h-3.5" />
                            <span>Add form</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setForceEditSourceSeq((s) => s + 1)}
                            data-testid="scf-empty-add-source-btn"
                            className="px-4 py-2 rounded-md text-xs font-semibold bg-[#0B1F3C] text-[#FFF4D4] border border-[#9A7D48] hover:brightness-110 cursor-pointer"
                          >
                            Add official source
                          </button>
                        </div>
                      </div>
                    }
                  />

                  <FormSourceVerificationPanel
                    stateName={stateDetail.state.name}
                    stateSource={stateDetail.stateSource}
                    selectedForm={selectedForm}
                    forceOpenEditSeq={forceEditSourceSeq}
                    isSavingSource={
                      saveSourceMutation.isPending || updateFormMetaMutation.isPending
                    }
                    isCheckingLinks={checkLinksMutation.isPending}
                    isVerifying={verifyMutation.isPending}
                    onSaveSource={(payload) => {
                      if (selectedForm) {
                        updateFormMetaMutation.mutate({
                          formId: selectedForm.id,
                          ...payload,
                        });
                      } else {
                        saveSourceMutation.mutate({
                          stateCode: stateDetail.state.code,
                          ...payload,
                        });
                      }
                    }}
                    onCheckLinks={() => {
                      if (selectedForm) {
                        checkLinksMutation.mutate({ formId: selectedForm.id });
                      }
                    }}
                    onVerifyCurrentCopy={() => {
                      if (selectedForm) {
                        verifyMutation.mutate({ formId: selectedForm.id });
                      }
                    }}
                  />
                </div>

                {/* Bottom Action Dock: Centered Brass "Compare copies" Pull + Upload replacement & Version history */}
                <div className="pt-0.5 space-y-2 flex flex-col items-center">
                  <CompareCopiesPull
                    disabled={!selectedForm?.stagedVersion}
                    stagedFileName={selectedForm?.stagedVersion?.fileName}
                    onActivate={() => setIsCompareOpen(true)}
                  />

                  <div className="flex flex-wrap items-center justify-center gap-3 w-full">
                    <button
                      type="button"
                      onClick={() =>
                        setUploadModalMode(selectedForm ? "replace" : "add")
                      }
                      data-testid="scf-upload-replacement-btn"
                      className="scf-navy-btn min-w-[185px] px-4 py-2 rounded-md text-[13px] font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5 text-[#DFBE77]" />
                      <span>
                        {selectedForm ? "Upload replacement" : "Add form"}
                      </span>
                      {selectedForm?.stagedVersion && (
                        <span
                          className="w-2 h-2 rounded-full bg-[#FFE394] shadow-[0_0_6px_#FFE394]"
                          title="Proposed replacement staged"
                        />
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={!selectedForm || selectedForm.historyVersions.length === 0}
                      onClick={() => setIsHistoryOpen(true)}
                      data-testid="scf-version-history-btn"
                      className="scf-navy-btn min-w-[185px] px-4 py-2 rounded-md text-[13px] font-medium inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      <History className="w-3.5 h-3.5 text-[#DFBE77]" />
                      <span>Version history</span>
                      {selectedForm && selectedForm.historyVersions.length > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-[#030C1C] border border-[#2B466C] font-mono text-[10.5px] text-[#FFE394]">
                          {selectedForm.historyVersions.length}
                        </span>
                      )}
                    </button>
                  </div>
                </div>
              </>
            )}
          </section>
        </div>
      </div>

      {/* Modals */}
      {stateDetail && (
        <AddOrReplaceFormModal
          mode={uploadModalMode}
          stateName={stateDetail.state.name}
          defaultAgency={selectedForm?.issuingAgency || stateDetail.stateSource.issuingAgency}
          defaultWebpageUrl={selectedForm ? selectedForm.officialWebpageUrl : stateDetail.stateSource.officialWebpageUrl}
          defaultDownloadUrl={selectedForm ? selectedForm.directDownloadUrl : stateDetail.stateSource.directDownloadUrl}
          existingFormTitle={selectedForm?.title}
          isSubmitting={createFormMutation.isPending || stageReplacementMutation.isPending}
          onSubmitAdd={(payload) => createFormMutation.mutate({ stateCode: stateDetail.state.code, ...payload })}
          onSubmitReplace={(payload) => selectedForm && stageReplacementMutation.mutate({ formId: selectedForm.id, ...payload })}
          onClose={() => setUploadModalMode(null)}
        />
      )}

      {selectedForm && (
        <FormComparisonModal
          isOpen={isCompareOpen}
          form={selectedForm}
          isPublishing={publishReplacementMutation.isPending}
          isCanceling={cancelReplacementMutation.isPending}
          onUseThisVersion={() => publishReplacementMutation.mutate({ formId: selectedForm.id })}
          onCancelReplacement={() => cancelReplacementMutation.mutate({ formId: selectedForm.id })}
          onClose={() => setIsCompareOpen(false)}
        />
      )}

      {selectedForm && (
        <FormVersionHistoryModal isOpen={isHistoryOpen} form={selectedForm} onClose={() => setIsHistoryOpen(false)} />
      )}
    </div>
  );
}
