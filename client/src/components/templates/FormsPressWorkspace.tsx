import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import {
  ChevronLeft,
  ChevronRight,
  FilePlus2,
  FileSignature,
  FileText,
  Mail,
  Plus,
  Search,
  ShoppingBag,
  X,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import PageIdBadge from "@/components/PageIdBadge";
import { GmailComposeModal } from "@/components/contact/GmailComposerAndThreadModals";
import { AgreementTemplateModal } from "@/components/agreements/AgreementTemplateModal";
import type { MediaAssetRecord } from "@/components/media/mediaLibraryTypes";
import { BrassFolderTab } from "./FormsPressHardware";
import { FormsPressPaperStage } from "./FormsPressPaperStage";
import {
  EmailTemplateDialog,
  type EmailTemplateFormData,
} from "./EmailTemplateDialogs";
import {
  DEFAULT_PURCHASABLES,
  htmlToEditablePlainText,
  loadSavedWorksheets,
  splitWorksheetIntoPages,
  type PressTabId,
  type SavedWorksheet,
} from "./formsPressTypes";

interface FormsPressWorkspaceProps {
  initialTab?: PressTabId;
  /** Optional embedded modal mode (used when launched from EmailTemplateSelectorDropdown) */
  embeddedOnBack?: () => void;
  embeddedBackLabel?: string;
}

function resolveInitialTab(propTab?: PressTabId): PressTabId {
  if (propTab) return propTab;
  if (typeof window !== "undefined") {
    const params = new URLSearchParams(window.location.search);
    const viewParam = params.get("view") || params.get("tab");
    if (viewParam === "agreement-templates") return "agreement-templates";
    if (viewParam === "saved-worksheets" || viewParam === "worksheets") {
      return "saved-worksheets";
    }
    if (viewParam === "purchasables") return "purchasables";
    if (viewParam === "email-templates") return "email-templates";
  }
  return "email-templates";
}

export function FormsPressWorkspace({
  initialTab,
  embeddedOnBack,
  embeddedBackLabel,
}: FormsPressWorkspaceProps) {
  const [, navigate] = useLocation();
  const utils = trpc.useUtils();

  const [activeTab, setActiveTab] = useState<PressTabId>(() =>
    resolveInitialTab(initialTab)
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [activeEmailCategory, setActiveEmailCategory] = useState<string>("all");

  // Selection state per collection so switching tabs or returning from expanded view preserves selection
  const [selectedEmailId, setSelectedEmailId] = useState<number | null>(null);
  const [selectedWorksheetId, setSelectedWorksheetId] = useState<string | null>(null);
  const [selectedPurchasableId, setSelectedPurchasableId] = useState<number>(
    DEFAULT_PURCHASABLES[0].id
  );
  const [selectedAgreementId, setSelectedAgreementId] = useState<number | null>(null);

  // Expanded worksheet state + pagination + index scroll position preservation
  const [isWorksheetExpanded, setIsWorksheetExpanded] = useState(false);
  const [worksheetPageIndex, setWorksheetPageIndex] = useState(0);
  const indexListRef = useRef<HTMLDivElement | null>(null);
  const savedIndexScrollTopRef = useRef<number>(0);

  // Tactile pull animation state
  const [isPullAnimating, setIsPullAnimating] = useState(false);
  const pullTimerRef = useRef<number | null>(null);

  // Saved Worksheets from localStorage (reactive to focus/storage events)
  const [savedWorksheets, setSavedWorksheets] = useState<SavedWorksheet[]>(() =>
    loadSavedWorksheets()
  );

  useEffect(() => {
    const refreshWorksheets = () => setSavedWorksheets(loadSavedWorksheets());
    refreshWorksheets();
    window.addEventListener("storage", refreshWorksheets);
    window.addEventListener("focus", refreshWorksheets);
    window.addEventListener("waypoint-worksheets-updated", refreshWorksheets);
    return () => {
      window.removeEventListener("storage", refreshWorksheets);
      window.removeEventListener("focus", refreshWorksheets);
      window.removeEventListener("waypoint-worksheets-updated", refreshWorksheets);
    };
  }, []);

  // Queries for real CRM templates
  const { data: emailTemplates = [] } = trpc.emailTemplates.list.useQuery();
  const { data: emailFolders = [] } = trpc.emailTemplates.folders.list.useQuery();
  const { data: emailCategories = [] } = trpc.emailTemplates.categories.list.useQuery();
  const { data: rawAgreementTemplates = [] } = trpc.agreements.listTemplates.useQuery();

  const agreementTemplates = useMemo(
    () => (rawAgreementTemplates as any[]).filter((t) => t.status !== "archived"),
    [rawAgreementTemplates]
  );

  // Master Email Template Edit / Create Dialog state
  const [emailDialogOpen, setEmailDialogOpen] = useState(false);
  const [editingEmailMaster, setEditingEmailMaster] = useState<
    (EmailTemplateFormData & { id?: number }) | null
  >(null);

  // Agreement Template Edit / Create Modal state
  const [agreementModalOpen, setAgreementModalOpen] = useState(false);
  const [editingAgreementId, setEditingAgreementId] = useState<number | null>(null);

  // Unsent Email Draft Composer state (launched by "Start email draft" brass pull)
  const [draftComposer, setDraftComposer] = useState<{
    open: boolean;
    subject: string;
    bodyText: string;
    bodyHtml: string;
    templateId: number | null;
    templateName: string | null;
    attachments: MediaAssetRecord[];
  }>({
    open: false,
    subject: "",
    bodyText: "",
    bodyHtml: "",
    templateId: null,
    templateName: null,
    attachments: [],
  });

  // Mutations for deliberate Master editing (never triggered by preview or working-copy pulls)
  const createEmailMut = trpc.emailTemplates.create.useMutation({
    onSuccess: (created: any) => {
      utils.emailTemplates.list.invalidate();
      utils.emailTemplates.categories.list.invalidate();
      setEmailDialogOpen(false);
      setEditingEmailMaster(null);
      if (created?.id) setSelectedEmailId(Number(created.id));
      toast.success("Master email template created");
    },
    onError: (err) => toast.error(err.message || "Could not create email template"),
  });

  const updateEmailMut = trpc.emailTemplates.update.useMutation({
    onSuccess: () => {
      utils.emailTemplates.list.invalidate();
      utils.emailTemplates.categories.list.invalidate();
      setEmailDialogOpen(false);
      setEditingEmailMaster(null);
      toast.success("Master email template updated");
    },
    onError: (err) => toast.error(err.message || "Could not update email template"),
  });

  const deleteEmailMut = trpc.emailTemplates.delete.useMutation({
    onSuccess: () => {
      utils.emailTemplates.list.invalidate();
      utils.emailTemplates.categories.list.invalidate();
      setSelectedEmailId(null);
      toast.success("Master email template deleted");
    },
    onError: (err) => toast.error(err.message || "Could not delete email template"),
  });

  const markEmailUsedMut = trpc.emailTemplates.markUsed.useMutation();

  const archiveAgreementMut = trpc.agreements.deleteTemplate.useMutation({
    onSuccess: () => {
      utils.agreements.listTemplates.invalidate();
      setSelectedAgreementId(null);
      toast.success("Agreement template archived");
    },
    onError: (err) => toast.error(err.message || "Could not archive agreement template"),
  });

  // ── Filtered Collection Lists ──────────────────────────────────────────────
  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredEmails = useMemo(() => {
    return (emailTemplates as any[]).filter((tpl) => {
      if (
        activeEmailCategory !== "all" &&
        (tpl.category || "General") !== activeEmailCategory
      ) {
        return false;
      }
      if (!normalizedQuery) return true;
      return (
        String(tpl.name || "").toLowerCase().includes(normalizedQuery) ||
        String(tpl.subject || "").toLowerCase().includes(normalizedQuery) ||
        String(tpl.category || "").toLowerCase().includes(normalizedQuery) ||
        String(tpl.description || "").toLowerCase().includes(normalizedQuery)
      );
    });
  }, [emailTemplates, activeEmailCategory, normalizedQuery]);

  const filteredWorksheets = useMemo(() => {
    if (!normalizedQuery) return savedWorksheets;
    return savedWorksheets.filter((ws) => {
      const title = String(ws.name || "").toLowerCase();
      const docTitle = String(ws.worksheet?.docMainTitle || "").toLowerCase();
      return title.includes(normalizedQuery) || docTitle.includes(normalizedQuery);
    });
  }, [savedWorksheets, normalizedQuery]);

  const filteredPurchasables = useMemo(() => {
    if (!normalizedQuery) return DEFAULT_PURCHASABLES;
    return DEFAULT_PURCHASABLES.filter(
      (p) =>
        p.name.toLowerCase().includes(normalizedQuery) ||
        p.description.toLowerCase().includes(normalizedQuery)
    );
  }, [normalizedQuery]);

  const filteredAgreements = useMemo(() => {
    if (!normalizedQuery) return agreementTemplates;
    return agreementTemplates.filter(
      (ag) =>
        String(ag.name || "").toLowerCase().includes(normalizedQuery) ||
        String(ag.description || "").toLowerCase().includes(normalizedQuery)
    );
  }, [agreementTemplates, normalizedQuery]);

  // ── Auto-select first visible item when list updates ───────────────────────
  useEffect(() => {
    if (filteredEmails.length === 0) {
      setSelectedEmailId(null);
    } else if (!filteredEmails.some((e) => e.id === selectedEmailId)) {
      setSelectedEmailId(filteredEmails[0].id);
    }
  }, [filteredEmails, selectedEmailId]);

  useEffect(() => {
    if (filteredWorksheets.length === 0) {
      setSelectedWorksheetId(null);
    } else if (!filteredWorksheets.some((w) => w.id === selectedWorksheetId)) {
      setSelectedWorksheetId(filteredWorksheets[0].id);
      setWorksheetPageIndex(0);
    }
  }, [filteredWorksheets, selectedWorksheetId]);

  useEffect(() => {
    if (filteredAgreements.length === 0) {
      setSelectedAgreementId(null);
    } else if (!filteredAgreements.some((a) => a.id === selectedAgreementId)) {
      setSelectedAgreementId(filteredAgreements[0].id);
    }
  }, [filteredAgreements, selectedAgreementId]);

  // Selected objects
  const selectedEmail = useMemo(
    () => filteredEmails.find((e) => e.id === selectedEmailId) ?? null,
    [filteredEmails, selectedEmailId]
  );

  const selectedWorksheet = useMemo(
    () => filteredWorksheets.find((w) => w.id === selectedWorksheetId) ?? null,
    [filteredWorksheets, selectedWorksheetId]
  );

  const selectedPurchasable = useMemo(
    () =>
      filteredPurchasables.find((p) => p.id === selectedPurchasableId) ??
      filteredPurchasables[0] ??
      null,
    [filteredPurchasables, selectedPurchasableId]
  );

  const selectedAgreement = useMemo(
    () => filteredAgreements.find((a) => a.id === selectedAgreementId) ?? null,
    [filteredAgreements, selectedAgreementId]
  );

  // Reset expanded view if switching away from Saved Worksheets
  const handleSelectTab = (tab: PressTabId) => {
    setActiveTab(tab);
    if (tab !== "saved-worksheets") {
      setIsWorksheetExpanded(false);
    }
  };

  // Expand / Back to templates (preserving exact index scrollTop, search, and selection)
  const handleExpandWorksheet = () => {
    if (indexListRef.current) {
      savedIndexScrollTopRef.current = indexListRef.current.scrollTop;
    }
    setIsWorksheetExpanded(true);
  };

  const handleBackToTemplates = () => {
    setIsWorksheetExpanded(false);
    window.requestAnimationFrame(() => {
      if (indexListRef.current) {
        indexListRef.current.scrollTop = savedIndexScrollTopRef.current;
      }
    });
  };

  // Keyboard page navigation & Escape when expanded worksheet is open
  useEffect(() => {
    if (!isWorksheetExpanded || activeTab !== "saved-worksheets" || !selectedWorksheet) {
      return;
    }
    const totalPages = Math.max(
      1,
      splitWorksheetIntoPages(selectedWorksheet.worksheet).length
    );
    const onKeyDown = (ev: KeyboardEvent) => {
      const tag = (ev.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (ev.key === "ArrowRight") {
        setWorksheetPageIndex((p) => Math.min(totalPages - 1, p + 1));
      } else if (ev.key === "ArrowLeft") {
        setWorksheetPageIndex((p) => Math.max(0, p - 1));
      } else if (ev.key === "Escape") {
        handleBackToTemplates();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isWorksheetExpanded, activeTab, selectedWorksheet]);

  useEffect(() => {
    return () => {
      if (pullTimerRef.current) window.clearTimeout(pullTimerRef.current);
    };
  }, []);

  // ── Tactile Brass Pull Execution (respects prefers-reduced-motion) ─────────
  const runPullAction = useCallback((action: () => void) => {
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

    if (prefersReducedMotion) {
      action();
      return;
    }

    if (pullTimerRef.current) {
      window.clearTimeout(pullTimerRef.current);
    }
    setIsPullAnimating(true);
    pullTimerRef.current = window.setTimeout(() => {
      setIsPullAnimating(false);
      action();
    }, 320);
  }, []);

  const handleActivatePull = () => {
    if (activeTab === "email-templates" && selectedEmail) {
      runPullAction(() => {
        if (selectedEmail.id) {
          markEmailUsedMut.mutate({ id: selectedEmail.id });
        }
        setDraftComposer({
          open: true,
          subject: selectedEmail.subject || "",
          bodyText: htmlToEditablePlainText(selectedEmail.body || ""),
          bodyHtml: selectedEmail.body || "",
          templateId: selectedEmail.id ?? null,
          templateName: selectedEmail.name || "Email Template",
          attachments: Array.isArray(selectedEmail.attachments)
            ? selectedEmail.attachments
            : [],
        });
      });
      return;
    }

    if (activeTab === "saved-worksheets" && selectedWorksheet) {
      runPullAction(() => {
        navigate(
          `/tools/worksheet-builder?mode=start-copy&sourceId=${encodeURIComponent(
            selectedWorksheet.id
          )}`
        );
      });
      return;
    }

    if (activeTab === "agreement-templates" && selectedAgreement) {
      if (selectedAgreement.status !== "active") {
        toast.info("Approve this agreement template via Edit Master before sending.");
        return;
      }
      runPullAction(() => {
        navigate("/agreements?prepare=1");
      });
    }
  };

  // ── Separate, Deliberate "Edit Master" & "+ Build New" Actions ─────────────
  const handleEditMaster = () => {
    if (activeTab === "email-templates" && selectedEmail) {
      setEditingEmailMaster({
        id: selectedEmail.id,
        name: selectedEmail.name || "",
        subject: selectedEmail.subject || "",
        body: selectedEmail.body || "",
        category: selectedEmail.category || "General",
        description: selectedEmail.description || "",
        folderId: selectedEmail.folderId ?? null,
        attachments: Array.isArray(selectedEmail.attachments)
          ? selectedEmail.attachments
          : [],
      });
      setEmailDialogOpen(true);
      return;
    }

    if (activeTab === "saved-worksheets" && selectedWorksheet) {
      navigate(
        `/tools/worksheet-builder?mode=edit-master&worksheetId=${encodeURIComponent(
          selectedWorksheet.id
        )}`
      );
      return;
    }

    if (activeTab === "agreement-templates" && selectedAgreement) {
      setEditingAgreementId(selectedAgreement.id);
      setAgreementModalOpen(true);
      return;
    }

    if (activeTab === "purchasables" && selectedPurchasable) {
      toast.info(`"${selectedPurchasable.name}" pack editing opens in Services & Products.`);
    }
  };

  const handleBuildNew = () => {
    if (activeTab === "email-templates") {
      setEditingEmailMaster({
        name: "",
        subject: "",
        body: "",
        category: activeEmailCategory !== "all" ? activeEmailCategory : "General",
        description: "",
        folderId: null,
        attachments: [],
      });
      setEmailDialogOpen(true);
      return;
    }
    if (activeTab === "agreement-templates") {
      setEditingAgreementId(null);
      setAgreementModalOpen(true);
      return;
    }
    navigate("/tools/worksheet-builder?tab=create");
  };

  const handleDeleteMaster = () => {
    if (activeTab === "email-templates" && selectedEmail) {
      if (window.confirm(`Delete master email template "${selectedEmail.name}"?`)) {
        deleteEmailMut.mutate({ id: selectedEmail.id });
      }
      return;
    }
    if (activeTab === "agreement-templates" && selectedAgreement) {
      if (window.confirm(`Archive agreement template "${selectedAgreement.name}"?`)) {
        archiveAgreementMut.mutate({ id: selectedAgreement.id });
      }
    }
  };

  const handleSaveEmailMaster = (data: EmailTemplateFormData) => {
    const attachmentPublicIds = (data.attachments ?? []).map((a) => a.publicId);
    const payload = {
      name: data.name,
      subject: data.subject,
      body: data.body,
      category: data.category,
      description: data.description,
      folderId: data.folderId,
      attachmentPublicIds,
    };
    if (editingEmailMaster?.id) {
      updateEmailMut.mutate({ id: editingEmailMaster.id, ...payload });
    } else {
      createEmailMut.mutate(payload);
    }
  };

  // Current index rows for the left Master Template Index
  const indexItems: Array<{
    key: string;
    label: string;
    sublabel?: string;
    selected: boolean;
    onSelect: () => void;
  }> = useMemo(() => {
    if (activeTab === "email-templates") {
      return filteredEmails.map((tpl) => ({
        key: `email-${tpl.id}`,
        label: tpl.name,
        sublabel: tpl.category || "General",
        selected: tpl.id === selectedEmailId,
        onSelect: () => setSelectedEmailId(tpl.id),
      }));
    }
    if (activeTab === "saved-worksheets") {
      return filteredWorksheets.map((ws) => {
        const pageCount = splitWorksheetIntoPages(ws.worksheet).length;
        return {
          key: `ws-${ws.id}`,
          label: ws.name,
          sublabel: `${pageCount} ${pageCount === 1 ? "page" : "pages"}`,
          selected: ws.id === selectedWorksheetId,
          onSelect: () => {
            setSelectedWorksheetId(ws.id);
            setWorksheetPageIndex(0);
          },
        };
      });
    }
    if (activeTab === "purchasables") {
      return filteredPurchasables.map((p) => ({
        key: `purch-${p.id}`,
        label: p.name,
        sublabel: p.price,
        selected: p.id === (selectedPurchasable?.id ?? -1),
        onSelect: () => setSelectedPurchasableId(p.id),
      }));
    }
    return filteredAgreements.map((ag) => ({
      key: `ag-${ag.id}`,
      label: ag.name,
      sublabel: `Version ${ag.version || 1} · ${ag.status === "active" ? "Approved" : "Draft"}`,
      selected: ag.id === selectedAgreementId,
      onSelect: () => setSelectedAgreementId(ag.id),
    }));
  }, [
    activeTab,
    filteredEmails,
    selectedEmailId,
    filteredWorksheets,
    selectedWorksheetId,
    filteredPurchasables,
    selectedPurchasable,
    filteredAgreements,
    selectedAgreementId,
  ]);

  return (
    <div
      data-testid="forms-press-page"
      className="min-h-screen w-full overflow-x-clip text-[#FAF2DE]"
      style={{
        backgroundColor: "#000820",
        backgroundImage:
          "radial-gradient(ellipse 85% 45% at 50% 0%, rgba(18,43,71,0.72) 0%, rgba(4,14,34,0.95) 55%, #000820 100%)",
      }}
    >
      <div className="w-full max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-7 pt-3.5 pb-6 space-y-3">
        {/* ── Top Press Header Bar (No Mockup Logo — CRM Sidebar Stays Outside) ── */}
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-1">
          <div className="flex items-center gap-3 flex-wrap min-w-0">
            {embeddedOnBack && (
              <button
                type="button"
                onClick={embeddedOnBack}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#E5C16C] bg-[#07162B] border border-[#3A2C18] hover:border-[#C5A059] cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>{embeddedBackLabel || "Back"}</span>
              </button>
            )}

            <div className="inline-flex flex-col max-w-full">
              <h1
                data-testid="forms-press-title"
                className="text-[24px] sm:text-[31px] font-bold tracking-wide leading-none pb-1.5 text-[#F1D58B]"
                style={{
                  fontFamily: "'Playfair Display', Georgia, serif",
                  textShadow:
                    "0 1px 0 rgba(255,248,220,0.3), 0 3px 6px rgba(0,0,0,0.92)",
                }}
              >
                Document &amp; Email Templates
              </h1>
              <span
                aria-hidden="true"
                className="block w-full h-[1.5px]"
                style={{
                  background:
                    "linear-gradient(90deg, rgba(201,164,87,0.85) 0%, #F5DC93 50%, rgba(201,164,87,0.85) 100%)",
                }}
              />
            </div>
            <PageIdBadge id="PG-011" name="Templates" inline />
          </div>

          {/* Right Top Actions: Smart Files Suite + Build New */}
          <div className="flex items-center gap-3 sm:gap-4 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={() => navigate("/smart-files")}
              data-testid="forms-press-smart-files-btn"
              className="text-[13.5px] sm:text-[14.5px] font-medium text-[#E8DEC5] hover:text-[#FFE394] transition-colors cursor-pointer px-1.5 py-1 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFE394]"
              style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
            >
              Smart Files Suite
            </button>

            <button
              type="button"
              onClick={handleBuildNew}
              data-testid="forms-press-build-new-btn"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[8px] text-[13.5px] font-bold text-[#141A24] border border-[#F5DE9B] hover:brightness-105 cursor-pointer transition-all shadow-[0_6px_16px_rgba(0,0,0,0.72),inset_0_1px_0_rgba(255,252,232,0.85)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFE394]"
              style={{
                fontFamily: "'Playfair Display', Georgia, serif",
                background:
                  "linear-gradient(180deg, #F6E09E 0%, #DFBA66 48%, #B98E38 100%)",
              }}
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>Build New</span>
            </button>
          </div>
        </header>

        {/* ── Brass Folder Tabs Deck & Create Worksheet Action ─────────────── */}
        <div className="w-full">
          <div className="flex flex-wrap lg:flex-nowrap items-end justify-between gap-2 px-1 sm:px-1.5">
            <div
              role="tablist"
              aria-label="Template collections"
              className="flex flex-wrap lg:flex-nowrap items-end gap-1 sm:gap-1.5 min-w-0"
            >
              <BrassFolderTab
                active={activeTab === "email-templates"}
                icon={<Mail className="w-3.5 h-3.5" />}
                label="Email Templates"
                count={(emailTemplates as any[]).length}
                onClick={() => handleSelectTab("email-templates")}
                testId="forms-press-tab-email-templates"
              />
              <BrassFolderTab
                active={activeTab === "saved-worksheets"}
                icon={<FileText className="w-3.5 h-3.5" />}
                label="Saved Worksheets"
                count={savedWorksheets.length}
                onClick={() => handleSelectTab("saved-worksheets")}
                testId="forms-press-tab-saved-worksheets"
              />
              <BrassFolderTab
                active={activeTab === "purchasables"}
                icon={<ShoppingBag className="w-3.5 h-3.5" />}
                label="Purchasables"
                count={DEFAULT_PURCHASABLES.length}
                onClick={() => handleSelectTab("purchasables")}
                testId="forms-press-tab-purchasables"
              />
              <BrassFolderTab
                active={activeTab === "agreement-templates"}
                icon={<FileSignature className="w-3.5 h-3.5" />}
                label="Agreements"
                count={agreementTemplates.length}
                onClick={() => handleSelectTab("agreement-templates")}
                testId="forms-press-tab-agreement-templates"
              />
            </div>

            <div className="flex items-center gap-2.5 pb-1 shrink-0">
              <span
                aria-hidden="true"
                className="hidden lg:inline-block w-[1px] h-5 bg-[#9C7D3F]/65"
              />
              <button
                type="button"
                onClick={() => navigate("/tools/worksheet-builder?tab=create")}
                data-testid="forms-press-create-worksheet-btn"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[7px] text-[12.5px] font-bold text-[#141A24] border border-[#F5DE9B] hover:brightness-105 cursor-pointer transition-all shadow-[0_5px_14px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(255,252,232,0.8)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFE394] whitespace-nowrap"
                style={{
                  fontFamily: "'Playfair Display', Georgia, serif",
                  background:
                    "linear-gradient(180deg, #F6E09E 0%, #DFBA66 48%, #B98E38 100%)",
                }}
              >
                <FilePlus2 className="w-3.5 h-3.5" />
                <span>Create Worksheet</span>
              </button>
            </div>
          </div>

          {/* ── Cast-Navy Forms Press Chassis Body ─────────────────────────── */}
          <div
            data-testid="forms-press-chassis"
            className="relative rounded-[14px] border border-[#2C4E7A] shadow-[0_24px_56px_rgba(0,0,0,0.88),inset_0_1px_0_rgba(190,220,255,0.22)] overflow-hidden"
            style={{
              backgroundColor: "#0B1E37",
              backgroundImage:
                "radial-gradient(ellipse 90% 55% at 50% 0%, rgba(25,57,95,0.72) 0%, rgba(11,30,55,0.96) 55%, #071529 100%)",
            }}
          >
            {/* Gleaming Brushed-Brass Top Press Sill */}
            <div
              aria-hidden="true"
              className="h-[4px] w-full shadow-[0_2px_6px_rgba(0,0,0,0.6)]"
              style={{
                background:
                  "linear-gradient(90deg, #7A5B21 0%, #E8C778 18%, #F8E5A8 50%, #D9B35F 82%, #6E501C 100%)",
              }}
            />

            {/* Main Press Interior: Collapsible Left Index + Right Press Roller Stage */}
            <div
              className={cn(
                "p-3 sm:p-4 lg:p-5 flex flex-col lg:flex-row items-stretch transition-all duration-300 motion-reduce:transition-none",
                isWorksheetExpanded ? "gap-0" : "gap-4 lg:gap-5"
              )}
            >
              {/* ── LEFT RECESSED INDEX BAY: Master Template Index ─────────── */}
              <aside
                aria-label="Master Template Index"
                aria-hidden={isWorksheetExpanded}
                data-testid="forms-press-index-panel"
                className={cn(
                  "rounded-[11px] border border-[#B89245]/70 bg-[#051226]/95 shadow-[inset_0_2px_12px_rgba(0,0,0,0.85),0_8px_22px_rgba(0,0,0,0.55)] flex flex-col overflow-hidden transition-all duration-300 motion-reduce:transition-none",
                  isWorksheetExpanded
                    ? "lg:w-0 lg:min-w-0 lg:opacity-0 lg:border-0 lg:p-0 pointer-events-none hidden"
                    : "w-full lg:w-[298px] xl:w-[322px] shrink-0 p-3.5 max-h-[540px] lg:max-h-[calc(100vh-215px)]"
                )}
              >
                <div className="flex items-center justify-between gap-2 pb-2.5">
                  <h2
                    className="text-[17px] font-bold text-[#FAF2DE] tracking-tight"
                    style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                  >
                    Master Template Index
                  </h2>
                  <span className="text-[11px] font-sans text-[#9EB4CF] tabular-nums">
                    {indexItems.length}
                  </span>
                </div>

                {/* Search Input */}
                <div className="relative mb-2.5">
                  <Search className="w-4 h-4 text-[#9FB5D1] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search templates..."
                    aria-label="Search templates"
                    data-testid="forms-press-search-input"
                    className="w-full h-9 pl-9 pr-8 rounded-[8px] bg-[#081931] border border-[#A58442]/70 text-[13px] text-[#FAF2DE] placeholder:text-[#8CA3C2] focus:outline-none focus:border-[#F0D388] transition-colors"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      aria-label="Clear search"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#9FB5D1] hover:text-[#FAF2DE] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Compact Category Filter on Email Templates */}
                {activeTab === "email-templates" && (emailCategories as any[]).length > 0 && (
                  <div className="mb-2.5">
                    <select
                      aria-label="Filter email templates by category"
                      value={activeEmailCategory}
                      onChange={(e) => setActiveEmailCategory(e.target.value)}
                      data-testid="forms-press-category-filter"
                      className="w-full h-8 px-2.5 rounded-[7px] bg-[#081931] border border-[#2B4973] text-[12px] text-[#D7E2F0] focus:outline-none focus:border-[#D4B062]"
                    >
                      <option value="all">
                        All Categories ({(emailTemplates as any[]).length})
                      </option>
                      {(emailCategories as any[]).map((cat: any) => (
                        <option key={cat.id || cat.name} value={cat.name}>
                          {cat.name} ({cat.templateCount ?? 0})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Scrollable Index Rows */}
                <div
                  ref={indexListRef}
                  onScroll={(e) => {
                    savedIndexScrollTopRef.current = e.currentTarget.scrollTop;
                  }}
                  data-testid="forms-press-index-list"
                  className="flex-1 overflow-y-auto pr-0.5 space-y-1.5"
                >
                  {indexItems.length === 0 ? (
                    <div className="py-10 px-3 text-center text-[12.5px] text-[#9EB4CF]">
                      {searchQuery
                        ? `No matches for "${searchQuery}".`
                        : activeTab === "saved-worksheets"
                          ? "No saved worksheets yet."
                          : "No items in this collection."}
                    </div>
                  ) : (
                    indexItems.map((item) => (
                      <button
                        key={item.key}
                        type="button"
                        onClick={item.onSelect}
                        data-testid={`forms-press-index-item-${item.key}`}
                        aria-current={item.selected ? "true" : undefined}
                        className={cn(
                          "w-full text-left px-3 py-2.5 rounded-[8px] flex items-center gap-2.5 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFE394]",
                          item.selected
                            ? "text-[#141B26] border border-[#F8E2A3] shadow-[0_4px_12px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,252,230,0.85)]"
                            : "text-[#E6ECF5] border border-transparent hover:bg-[#0B203D] hover:border-[#2C4B76]"
                        )}
                        style={
                          item.selected
                            ? {
                                background:
                                  "linear-gradient(180deg, #F6E09E 0%, #DCBA67 52%, #BC913B 100%)",
                              }
                            : undefined
                        }
                      >
                        <FileText
                          className={cn(
                            "w-4 h-4 shrink-0",
                            item.selected ? "text-[#1A212E]" : "text-[#C9A860]"
                          )}
                        />
                        <div className="min-w-0 flex-1">
                          <div
                            className={cn(
                              "text-[13.5px] leading-snug truncate",
                              item.selected ? "font-bold" : "font-medium"
                            )}
                            style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                          >
                            {item.label}
                          </div>
                          {item.sublabel && (
                            <div
                              className={cn(
                                "text-[10.5px] font-sans truncate mt-0.5",
                                item.selected ? "text-[#2A261C]/85" : "text-[#8CA4C4]"
                              )}
                            >
                              {item.sublabel}
                            </div>
                          )}
                        </div>
                        <ChevronRight
                          className={cn(
                            "w-4 h-4 shrink-0",
                            item.selected ? "text-[#141B26]" : "text-[#B89852]"
                          )}
                        />
                      </button>
                    ))
                  )}
                </div>
              </aside>

              {/* ── RIGHT PRESS ROLLER & PREVIEW STAGE ─────────────────────── */}
              <FormsPressPaperStage
                activeTab={activeTab}
                selectedEmail={selectedEmail}
                selectedWorksheet={selectedWorksheet}
                selectedPurchasable={selectedPurchasable}
                selectedAgreement={selectedAgreement}
                isWorksheetExpanded={isWorksheetExpanded}
                worksheetPageIndex={worksheetPageIndex}
                isPullAnimating={isPullAnimating}
                onExpandWorksheet={handleExpandWorksheet}
                onBackToTemplates={handleBackToTemplates}
                onPageChange={(nextIdx) => setWorksheetPageIndex(nextIdx)}
                onEditMaster={handleEditMaster}
                onDeleteMaster={
                  activeTab === "email-templates" || activeTab === "agreement-templates"
                    ? handleDeleteMaster
                    : undefined
                }
                onActivatePull={handleActivatePull}
                onCreateWorksheet={(tplKey) =>
                  navigate(
                    tplKey
                      ? `/tools/worksheet-builder?tab=create&template=${encodeURIComponent(tplKey)}`
                      : "/tools/worksheet-builder?tab=create"
                  )
                }
                onBuildNewMaster={handleBuildNew}
              />
            </div>
          </div>
        </div>
      </div>

      {/* ── Unsent Editable Email Draft Composer (Opened by "Start email draft") ── */}
      <GmailComposeModal
        open={draftComposer.open}
        onClose={() => setDraftComposer((prev) => ({ ...prev, open: false }))}
        defaultSubject={draftComposer.subject}
        defaultBodyText={draftComposer.bodyText}
        defaultBodyHtml={draftComposer.bodyHtml}
        defaultTemplateId={draftComposer.templateId}
        defaultTemplateName={draftComposer.templateName}
        defaultAttachments={draftComposer.attachments}
      />

      {/* ── Deliberate Master Email Template Editor (Opened by "Edit Master" / "+ Build New") ── */}
      <EmailTemplateDialog
        open={emailDialogOpen}
        onClose={() => {
          setEmailDialogOpen(false);
          setEditingEmailMaster(null);
        }}
        initial={editingEmailMaster ?? undefined}
        onSave={handleSaveEmailMaster}
        saving={createEmailMut.isPending || updateEmailMut.isPending}
        folders={emailFolders as any[]}
        categories={emailCategories as any[]}
      />

      {/* ── Deliberate Master Agreement Template Editor (Opened by "Edit Master" / "+ Build New") ── */}
      <AgreementTemplateModal
        isOpen={agreementModalOpen}
        templateId={editingAgreementId}
        onClose={() => {
          setAgreementModalOpen(false);
          setEditingAgreementId(null);
        }}
        onSuccess={() => {
          utils.agreements.listTemplates.invalidate();
        }}
      />
    </div>
  );
}
