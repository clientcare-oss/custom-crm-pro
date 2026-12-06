import React, { useEffect, useMemo, useState } from "react";
import { ArrowRight, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import PageIdBadge from "@/components/PageIdBadge";
import ScopedErrorBoundary from "@/components/ScopedErrorBoundary";
import { broadcastPageId } from "@/lib/pageIdRegistry";
import { ActionDetailModal } from "./action-center/ActionDetailModal";
import { StartActionModal } from "./action-center/StartActionModal";
import {
  ACTION_CENTER_ICONS,
  computeActionCounts,
  DEFAULT_ACTION_ITEMS,
  filterActionItems,
  itemNeedsClientAttention,
  resolveActionCtaLabel,
  resolveActionItemIcon,
  resolveActionStatusMeta,
  resolveResponsibilityCopy,
  type ActionFilterKey,
  type ActionItem,
  type PermittedClientAction,
} from "./action-center/actionCenterTypes";
import "@/styles/portalActionCenter.css";

export type { ActionItem, ActionResponsibility, ActionStatus } from "./action-center/actionCenterTypes";

interface PortalActionCenterTabProps {
  effectiveStudent?: {
    id?: number | string;
    firstName?: string;
    lastName?: string;
    gradeLevel?: string | null;
    grade?: string | null;
    schoolName?: string | null;
  } | null;
  displayName: string;
  onNavigateTab: (tab: string) => void;
  isLight?: boolean;
}

export default function PortalActionCenterTab({
  effectiveStudent,
  displayName,
  onNavigateTab,
}: PortalActionCenterTabProps) {
  const studentKey = effectiveStudent?.id
    ? `waypoint_action_center_${effectiveStudent.id}`
    : "waypoint_action_center_default";

  const [items, setItems] = useState<ActionItem[]>(() => {
    try {
      const saved = localStorage.getItem(studentKey);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore storage unavailability
    }
    return DEFAULT_ACTION_ITEMS;
  });

  const [filter, setFilter] = useState<ActionFilterKey>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedAction, setSelectedAction] = useState<ActionItem | null>(null);
  const [isActionModalOpen, setIsActionModalOpen] = useState(false);
  const [isStartActionOpen, setIsStartActionOpen] = useState(false);
  const [clientComment, setClientComment] = useState("");
  const [signatureName, setSignatureName] = useState(displayName || "");

  useEffect(() => {
    broadcastPageId({ id: "PG-023-ACT", name: "Action Center", category: "Portal" });
  }, []);

  const saveItems = (updated: ActionItem[]) => {
    setItems(updated);
    try {
      localStorage.setItem(studentKey, JSON.stringify(updated));
    } catch {
      // ignore storage unavailability
    }
  };

  const counts = useMemo(() => computeActionCounts(items), [items]);
  const filteredItems = useMemo(
    () => filterActionItems(items, filter, searchQuery),
    [items, filter, searchQuery]
  );

  const handleOpenAction = (action: ActionItem) => {
    setSelectedAction(action);
    setClientComment(action.clientNotes || "");
    setIsActionModalOpen(true);
  };

  const handleApproveAction = () => {
    if (!selectedAction) return;
    const updated = items.map((item) =>
      item.id === selectedAction.id
        ? {
            ...item,
            status: "READY_TO_SEND" as const,
            responsibility: "WAYPOINT" as const,
            lastUpdated: "Just now",
            clientNotes: clientComment,
          }
        : item
    );
    saveItems(updated);
    toast.success("Approved! Waypoint has been notified to proceed.");
    setIsActionModalOpen(false);
  };

  const handleSignAction = () => {
    if (!selectedAction) return;
    if (!signatureName.trim()) {
      toast.error("Please enter your signature name.");
      return;
    }
    const updated = items.map((item) =>
      item.id === selectedAction.id
        ? {
            ...item,
            status: "COMPLETED" as const,
            responsibility: "NONE" as const,
            isCompleted: true,
            savedToVault: true,
            vaultDocumentTitle: `${item.title} (Signed)`,
            lastUpdated: "Just now",
            signedAt: "Just now",
          }
        : item
    );
    saveItems(updated);
    toast.success("Document signed and saved to your Document Vault.");
    setIsActionModalOpen(false);
  };

  const handleSaveNotes = () => {
    if (!selectedAction) return;
    const updated = items.map((item) =>
      item.id === selectedAction.id
        ? { ...item, clientNotes: clientComment, lastUpdated: "Just now" }
        : item
    );
    saveItems(updated);
    toast.success("Your notes were saved.");
    setIsActionModalOpen(false);
  };

  const handleStartPermittedAction = (template: PermittedClientAction) => {
    const newItem: ActionItem = {
      id: `act-${Date.now()}`,
      title: template.title,
      category: template.category,
      description: template.description,
      status: "DRAFT_IN_PROGRESS",
      responsibility: "CLIENT",
      lastUpdated: "Just now",
      isCompleted: false,
      savedToVault: false,
      contentDraft: `Draft started for ${effectiveStudent?.firstName || "your student"}. Add your notes and details below so Waypoint Advocates can finalize this document with you.`,
    };
    saveItems([newItem, ...items]);
    setIsStartActionOpen(false);
    toast.success(`Started "${template.title}".`);
    handleOpenAction(newItem);
  };

  const filterTabs: Array<{ key: ActionFilterKey; label: string; count: number }> = [
    { key: "ALL", label: "All", count: counts.total },
    { key: "NEEDS_YOU", label: "Needs You", count: counts.needsYou },
    { key: "IN_PROGRESS", label: "In Progress", count: counts.inProgress },
    { key: "COMPLETED", label: "Completed", count: counts.completed },
  ];

  return (
    <ScopedErrorBoundary moduleName="Action Center">
      <div className="adm-act-page" data-testid="portal-action-center-page">
        <div className="adm-act-stage">
          {/* Header Row */}
          <header className="adm-act-header-row">
            <div className="adm-act-title-block">
              <div className="flex items-center gap-3 flex-wrap">
                <div className="adm-act-title-wrap">
                  <h1 className="adm-act-title">Action Center</h1>
                  <span className="adm-act-title-rule" aria-hidden="true" />
                </div>
                <PageIdBadge id="PG-023-ACT" name="Action Center" />
              </div>
              <p className="adm-act-subtitle">
                Documents, requests, and forms we’re working on together for{" "}
                {effectiveStudent?.firstName || "your student"}.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setIsStartActionOpen(true)}
              className="adm-act-gold-btn"
              data-testid="action-center-start-btn"
            >
              <Plus className="w-4 h-4" strokeWidth={2.5} />
              <span>Start an Action</span>
            </button>
          </header>

          {/* Document Vault Preservation Plaque */}
          <div className="adm-act-vault-bar">
            <div className="flex items-center gap-3.5 min-w-0 flex-1">
              <img
                src={ACTION_CENTER_ICONS.vault}
                alt=""
                aria-hidden="true"
                className="adm-act-vault-icon"
                draggable={false}
              />
              <p className="adm-act-vault-copy">
                <strong>Safe automatic archiving:</strong> Every finalized letter and signed form is
                stored directly in your Document Vault so nothing is ever lost.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab("smart-docs")}
              className="adm-act-navy-btn"
            >
              <span>Open Vault</span>
              <ArrowRight className="w-3.5 h-3.5 text-[#E8CA82]" />
            </button>
          </div>

          {/* Filter Rail + Search */}
          <div className="adm-act-controls">
            <div className="adm-act-filter-rail" role="tablist" aria-label="Filter action items">
              {filterTabs.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={filter === tab.key}
                  onClick={() => setFilter(tab.key)}
                  className={`adm-act-filter-btn${filter === tab.key ? " is-active" : ""}`}
                  data-testid={`action-filter-${tab.key.toLowerCase()}`}
                >
                  <span>{tab.label}</span>
                  <span className="adm-act-filter-count">{tab.count}</span>
                </button>
              ))}
            </div>

            <div className="adm-act-search-wrap">
              <Search className="w-4 h-4 text-[#DFBE76] pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search actions..."
                aria-label="Search action center items"
                className="adm-act-search-input"
              />
            </div>
          </div>

          {/* Action Dossier Plaques Grid */}
          {filteredItems.length === 0 ? (
            <div className="adm-act-card items-center text-center py-12">
              <img
                src={ACTION_CENTER_ICONS.briefcase}
                alt=""
                aria-hidden="true"
                className="w-14 h-14 object-contain"
                draggable={false}
              />
              <div className="space-y-1 max-w-md">
                <h3 className="adm-act-card-title">No actions match this view</h3>
                <p className="adm-act-card-desc">
                  {filter === "NEEDS_YOU"
                    ? "You’re all caught up — nothing currently needs your review."
                    : "Try clearing your search or start a new request above."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setFilter("ALL");
                  setSearchQuery("");
                }}
                className="adm-act-navy-btn"
              >
                Show All Actions
              </button>
            </div>
          ) : (
            <div className="adm-act-grid" data-testid="action-center-grid">
              {filteredItems.map((item) => {
                const isAttention = itemNeedsClientAttention(item);
                const statusMeta = resolveActionStatusMeta(item.status, item.isCompleted);
                const iconSrc = resolveActionItemIcon(item);

                return (
                  <article
                    key={item.id}
                    className={`adm-act-card${isAttention ? " is-attention" : ""}`}
                    data-testid={`action-card-${item.id}`}
                  >
                    <div>
                      <div className="adm-act-card-top">
                        <img
                          src={iconSrc}
                          alt=""
                          aria-hidden="true"
                          className="adm-act-card-icon"
                          draggable={false}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="adm-act-card-category">{item.category}</span>
                            <span className={`adm-act-status-pill is-${statusMeta.tone}`}>
                              {statusMeta.label}
                            </span>
                          </div>
                          <h3 className="adm-act-card-title">{item.title}</h3>
                        </div>
                      </div>

                      <p className="adm-act-card-desc">{item.description}</p>

                      {item.notesFromAdvocate && !item.isCompleted && (
                        <div className="adm-act-note">
                          <strong>Advocate note:</strong> {item.notesFromAdvocate}
                        </div>
                      )}
                    </div>

                    <div className="space-y-3.5">
                      <div className="adm-act-brass-rule" aria-hidden="true" />
                      <div className="adm-act-card-foot">
                        <div>
                          <p
                            className={`adm-act-resp${
                              item.isCompleted ? " is-done" : !isAttention ? " is-calm" : ""
                            }`}
                          >
                            {resolveResponsibilityCopy(item)}
                          </p>
                          <p className="adm-act-date">
                            {item.isCompleted && item.signedAt
                              ? `Completed ${item.signedAt}`
                              : `Updated ${item.lastUpdated}`}
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          {item.savedToVault && (
                            <button
                              type="button"
                              onClick={() => onNavigateTab("smart-docs")}
                              className="adm-act-navy-btn"
                              title="Open saved file in Document Vault"
                            >
                              <span>Vault</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleOpenAction(item)}
                            className={
                              isAttention ? "adm-act-gold-btn is-sm" : "adm-act-navy-btn"
                            }
                            data-testid={`action-open-${item.id}`}
                          >
                            <span>{resolveActionCtaLabel(item)}</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>

        <ActionDetailModal
          action={selectedAction}
          isOpen={isActionModalOpen}
          onOpenChange={setIsActionModalOpen}
          clientComment={clientComment}
          onChangeClientComment={setClientComment}
          signatureName={signatureName}
          onChangeSignatureName={setSignatureName}
          onApprove={handleApproveAction}
          onSign={handleSignAction}
          onSaveDraft={handleSaveNotes}
          onOpenVault={() => {
            setIsActionModalOpen(false);
            onNavigateTab("smart-docs");
          }}
        />

        <StartActionModal
          isOpen={isStartActionOpen}
          onOpenChange={setIsStartActionOpen}
          onSelectTemplate={handleStartPermittedAction}
        />
      </div>
    </ScopedErrorBoundary>
  );
}
