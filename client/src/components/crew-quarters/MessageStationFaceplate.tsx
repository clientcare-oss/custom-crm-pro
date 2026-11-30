import React, { useState } from "react";
import { ArrowLeft, Mail, Paperclip, Search, X } from "lucide-react";
import type { StationConversation } from "./messageStationTypes";

interface MessageStationFaceplateProps {
  teams: StationConversation[];
  directMessages: StationConversation[];
  activeConversationId: number | null;
  totalUnread: number;
  filterMode: "all" | "unread";
  onFilterModeChange: (mode: "all" | "unread") => void;
  inboxSearch: string;
  onInboxSearchChange: (q: string) => void;
  onSelectConversation: (conv: StationConversation) => void;
  onNewMessageClick: () => void;
  onGoBack?: () => void;
  mode: "chassis-overlay" | "drawer";
  onCloseDrawer?: () => void;
}

export function MessageStationFaceplate({
  teams,
  directMessages,
  activeConversationId,
  totalUnread,
  filterMode,
  onFilterModeChange,
  inboxSearch,
  onInboxSearchChange,
  onSelectConversation,
  onNewMessageClick,
  onGoBack,
  mode,
  onCloseDrawer,
}: MessageStationFaceplateProps) {
  const [searchExpanded, setSearchExpanded] = useState(false);

  const paddedUnread = String(Math.min(99, Math.max(0, totalUnread))).padStart(2, "0");
  const hasUnread = totalUnread > 0;

  const renderThreadRow = (conv: StationConversation) => {
    const isActive = conv.id === activeConversationId;
    const isUnread = conv.unreadCount > 0;

    return (
      <button
        key={conv.id}
        type="button"
        onClick={() => {
          onSelectConversation(conv);
          onCloseDrawer?.();
        }}
        className={`vms-thread-row ${isActive ? "vms-thread-row-active" : ""}`}
        aria-current={isActive ? "true" : undefined}
        aria-label={`${conv.name}${isUnread ? `, ${conv.unreadCount} unread` : ""}`}
      >
        <span
          aria-hidden="true"
          className={`vms-led ${isActive ? "vms-led-blue" : isUnread ? "vms-led-violet" : "vms-led-off"
            }`}
        />
        <span
          className={`flex-1 min-w-0 truncate ${isUnread && !isActive ? "font-semibold text-white" : ""
            }`}
        >
          {conv.name}
        </span>
        {isUnread && (
          <span
            className="vms-unread-badge"
            title={`${conv.unreadCount} unread message${conv.unreadCount === 1 ? "" : "s"}`}
          >
            {conv.unreadCount} new
          </span>
        )}
      </button>
    );
  };

  const inboxInner = (
    <>
      <div className="flex items-center justify-between gap-2 pb-1 mb-1 border-b border-[#3a4d78]/45 shrink-0">
        <span className="font-serif italic text-[13.5px] font-semibold text-[#e5ebf8] tracking-wide">
          Inbox
        </span>
        <button
          type="button"
          onClick={() => {
            setSearchExpanded((v) => {
              if (v) onInboxSearchChange("");
              return !v;
            });
          }}
          className={`p-1 rounded transition-colors cursor-pointer ${searchExpanded || inboxSearch
            ? "text-[#93c5fd] bg-[#1e3a8a]/40"
            : "text-[#aebbd6] hover:text-white hover:bg-white/10"
            }`}
          title="Search inbox conversations"
          aria-label="Toggle inbox search"
          aria-expanded={searchExpanded || Boolean(inboxSearch)}
        >
          <Search className="w-3.5 h-3.5" />
        </button>
      </div>

      {(searchExpanded || inboxSearch) && (
        <div className="relative mb-1.5 shrink-0">
          <input
            type="text"
            autoFocus
            value={inboxSearch}
            onChange={(e) => onInboxSearchChange(e.target.value)}
            placeholder="Filter inbox..."
            aria-label="Filter inbox conversations"
            className="w-full h-7 rounded bg-[#07112a] border border-[#4a639c]/55 px-2 pr-6 text-xs text-[#f2efe4] placeholder:text-[#7e91b6] focus:outline-none focus:border-[#7da8f8]"
          />
          {inboxSearch && (
            <button
              type="button"
              onClick={() => onInboxSearchChange("")}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[#8ca0c8] hover:text-white cursor-pointer"
              aria-label="Clear inbox filter"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      )}

      <div className="vms-inbox-scroll space-y-2">
        <div>
          <div className="flex items-center gap-2 px-1 mb-1">
            <span className="text-[9.5px] font-bold tracking-[0.14em] uppercase text-[#9eb0d2] whitespace-nowrap">
              Teams
            </span>
            <span className="flex-1 h-[1px] bg-[#364974]/60" aria-hidden="true" />
          </div>
          {teams.length === 0 ? (
            <p className="px-2 py-1 text-[11px] text-[#788ab0] italic">
              {filterMode === "unread" ? "No unread team channels" : "No matching channels"}
            </p>
          ) : (
            <div className="space-y-0.5">{teams.map(renderThreadRow)}</div>
          )}
        </div>

        <div>
          <div className="flex items-center gap-2 px-1 mb-1">
            <span className="text-[9.5px] font-bold tracking-[0.12em] uppercase text-[#9eb0d2] whitespace-nowrap">
              Direct Messages
            </span>
            <span className="flex-1 h-[1px] bg-[#364974]/60" aria-hidden="true" />
          </div>
          {directMessages.length === 0 ? (
            <p className="px-2 py-1 text-[11px] text-[#788ab0] italic">
              {filterMode === "unread"
                ? "No unread direct messages"
                : inboxSearch
                  ? "No matching direct messages"
                  : "Click New message below"}
            </p>
          ) : (
            <div className="space-y-0.5">{directMessages.map(renderThreadRow)}</div>
          )}
        </div>
      </div>
    </>
  );

  // Desktop mode: sub-pixel overlays mapped straight into the photorealistic blank chassis slots
  if (mode === "chassis-overlay") {
    return (
      <>
        {/* Clickable hotspot on physical /// WAYPOINT nameplate to return to Crew Quarters */}
        {onGoBack && (
          <button
            type="button"
            onClick={onGoBack}
            style={{ left: "5.4%", top: "4.4%", width: "16.1%", height: "5.4%" }}
            className="absolute z-15 rounded bg-transparent hover:bg-white/[0.08] cursor-pointer transition-colors"
            title="Return to Crew Quarters Overview"
            aria-label="Return to Crew Quarters Overview"
          />
        )}

        {/* Engraved "— Message Station —" subtitle */}
        <div className="vms-slot-subtitle">Message Station</div>

        {/* Recessed VFD Unread Module (envelope + violet LED + phosphor counter) */}
        <div className="vms-slot-vfd-left" aria-hidden="true">
          <Mail className="w-[1.35cqw] h-[1.35cqw] min-w-[13px] min-h-[13px] text-[#ccd8f2]" />
          <span className={`vms-led ${hasUnread ? "vms-led-violet" : "vms-led-off"}`} />
        </div>
        <div
          role="status"
          aria-live="polite"
          className={`vms-slot-vfd-screen ${!hasUnread ? "vms-slot-vfd-screen-zero" : ""}`}
        >
          {paddedUnread} UNREAD
        </div>

        {/* Tactile All & Unread Hardware Keycaps */}
        <button
          type="button"
          onClick={() => onFilterModeChange("all")}
          aria-pressed={filterMode === "all"}
          style={{ left: "3.8%", width: "9.1%" }}
          className={`vms-slot-filter-key ${filterMode === "all" ? "vms-slot-filter-key-active" : ""}`}
        >
          All
        </button>
        <button
          type="button"
          onClick={() => onFilterModeChange("unread")}
          aria-pressed={filterMode === "unread"}
          style={{ left: "13.8%", width: "8.9%" }}
          className={`vms-slot-filter-key ${filterMode === "unread" ? "vms-slot-filter-key-active" : ""
            }`}
        >
          Unread
        </button>

        {/* Recessed Inbox Well */}
        <aside aria-label="Message Station Inbox" className="vms-slot-inbox-well">
          {inboxInner}
        </aside>

        {/* Bottom Molded "New message" Hardware Keycap */}
        <button type="button" onClick={onNewMessageClick} className="vms-slot-new-msg">
          <span className="w-[24%] h-full flex items-center justify-center border-r border-[#556791]/45 text-[#d4def2]">
            <Paperclip className="w-[1.25cqw] h-[1.25cqw] min-w-[13px] min-h-[13px] -rotate-45" />
          </span>
          <span className="flex-1 text-center pr-1">New message</span>
        </button>
      </>
    );
  }

  // Mobile / Narrow Drawer mode
  return (
    <aside aria-label="Message Station Inbox" className="vms-drawer-faceplate">
      <div className="flex items-center justify-between gap-2 shrink-0">
        {onGoBack ? (
          <button
            type="button"
            onClick={onGoBack}
            className="inline-flex items-center gap-1 text-xs text-[#9fb2d4] hover:text-white cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Crew Quarters</span>
          </button>
        ) : (
          <span />
        )}
        {onCloseDrawer && (
          <button
            type="button"
            onClick={onCloseDrawer}
            className="p-1 rounded text-[#9fb2d4] hover:text-white hover:bg-white/10 cursor-pointer"
            aria-label="Close inbox drawer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="flex flex-col items-center gap-1 shrink-0">
        <div className="vms-nameplate">/// WAYPOINT</div>
        <span className="font-serif italic text-xs text-[#cdd7ec]">— Message Station —</span>
      </div>

      <div className="vms-vfd-housing shrink-0" role="status" aria-live="polite">
        <Mail className="w-4 h-4 text-[#c7d4ee] shrink-0" />
        <span aria-hidden="true" className={`vms-led ${hasUnread ? "vms-led-violet" : "vms-led-off"}`} />
        <div className="vms-vfd-window">{paddedUnread} UNREAD</div>
      </div>

      <div className="grid grid-cols-2 gap-1.5 shrink-0" role="group" aria-label="Filter conversations">
        <button
          type="button"
          onClick={() => onFilterModeChange("all")}
          aria-pressed={filterMode === "all"}
          className={`vms-tactile-tab ${filterMode === "all" ? "vms-tactile-tab-active" : ""}`}
        >
          All
        </button>
        <button
          type="button"
          onClick={() => onFilterModeChange("unread")}
          aria-pressed={filterMode === "unread"}
          className={`vms-tactile-tab ${filterMode === "unread" ? "vms-tactile-tab-active" : ""}`}
        >
          Unread{totalUnread > 0 ? ` (${totalUnread})` : ""}
        </button>
      </div>

      <div className="vms-inbox-well">{inboxInner}</div>

      <button
        type="button"
        onClick={() => {
          onNewMessageClick();
          onCloseDrawer?.();
        }}
        className="vms-new-msg-btn shrink-0"
      >
        <span className="w-9 h-full flex items-center justify-center border-r border-[#495a84]/55 text-[#c8d4ec]">
          <Paperclip className="w-3.5 h-3.5 -rotate-45" />
        </span>
        <span className="flex-1 text-center pr-2">New message</span>
      </button>
    </aside>
  );
}
