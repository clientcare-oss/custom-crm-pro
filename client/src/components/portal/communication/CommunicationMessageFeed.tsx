import React from "react";
import { AlertTriangle, CheckSquare, Clock, Loader2, Paperclip, RefreshCw } from "lucide-react";
import {
  formatCallDuration,
  resolveMessageChannelLabel,
  resolveMessageIconAsset,
  stripHtmlToCleanPreview,
  type CommunicationDateGroup,
  type CommunicationTimelineItem,
} from "./communicationHelpers";

interface CommunicationMessageFeedProps {
  feedContainerRef: React.RefObject<HTMLDivElement | null>;
  isLoading: boolean;
  isError: boolean;
  searchQuery: string;
  groupedTimeline: CommunicationDateGroup[];
  onRetry: () => void;
  onOpenBubble: (item: CommunicationTimelineItem) => void;
  onOpenTasks?: () => void;
}

export function CommunicationMessageFeed({
  feedContainerRef,
  isLoading,
  isError,
  searchQuery,
  groupedTimeline,
  onRetry,
  onOpenBubble,
  onOpenTasks,
}: CommunicationMessageFeedProps) {
  return (
    <div ref={feedContainerRef} className="adm-com-feed" data-testid="comm-timeline-feed">
      {isLoading && (
        <div className="adm-com-empty flex flex-col items-center gap-2.5">
          <Loader2 className="w-6 h-6 text-[#DFBE76] animate-spin" />
          <p className="text-xs text-[#C2D1E2]">Loading your messages and calls with Waypoint...</p>
        </div>
      )}

      {!isLoading && isError && (
        <div className="adm-com-empty flex flex-col items-center gap-3">
          <p className="text-sm font-semibold text-[#F4EBDA]">Unable to load messages</p>
          <button type="button" onClick={onRetry} className="adm-com-gold-btn h-8 px-4 text-xs">
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {!isLoading && !isError && groupedTimeline.length === 0 && (
        <div className="adm-com-empty space-y-2">
          <p
            className="text-base font-semibold text-[#F4EBDA]"
            style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
          >
            {searchQuery ? "No matching messages or calls" : "Your conversation starts here"}
          </p>
          <p className="text-xs text-[#AFC2D8] leading-relaxed">
            {searchQuery
              ? `No messages, emails, texts, or calls matched "${searchQuery}".`
              : "Write a reply below or click New Message to send a portal message, email, or text (SMS) to Waypoint Advocates."}
          </p>
        </div>
      )}

      {!isLoading &&
        !isError &&
        groupedTimeline.map((group) => (
          <div key={group.dateLabel} className="adm-com-date-group">
            <div className="adm-com-date-divider">
              <span className="adm-com-date-line" aria-hidden="true" />
              <span className="adm-com-date-label">{group.dateLabel}</span>
              <span className="adm-com-date-line is-right" aria-hidden="true" />
            </div>

            {group.items.map((item) => {
              const isFamily = item.direction === "inbound";
              const isEmail = item.type === "email";
              const isCall = item.type === "call";
              const cleanBody = stripHtmlToCleanPreview(item.bodyPreview || item.body);
              const iconSrc = resolveMessageIconAsset(item);
              const channelLabel = resolveMessageChannelLabel(item.type, item.callDirectionLabel);
              const channelToneClass =
                item.type === "email"
                  ? "is-email"
                  : item.type === "sms"
                    ? "is-sms"
                    : item.type === "call"
                      ? "is-call"
                      : "is-portal";
              const durationText =
                item.callDurationLabel || formatCallDuration(item.callDurationSeconds);
              const callPriorities = item.callPriorities || [];
              const callTasks = item.callTasks || [];
              const isClickable = isEmail || isCall || !item.isRead;

              return (
                <div
                  key={item.id}
                  className={`adm-com-bubble-row ${isFamily ? "is-family" : "is-waypoint"}`}
                >
                  <article
                    onClick={isClickable ? () => onOpenBubble(item) : undefined}
                    className={`adm-com-bubble${isFamily ? " is-family" : ""}${
                      isCall ? " is-call" : ""
                    }${isClickable ? " is-clickable" : ""}`}
                    data-testid={`comm-bubble-${item.id}`}
                    data-channel={item.type}
                  >
                    <div className="adm-com-bubble-meta">
                      <img
                        src={iconSrc}
                        alt=""
                        aria-hidden="true"
                        className="adm-com-bubble-icon"
                        draggable={false}
                      />
                      <span className="adm-com-bubble-pipe" aria-hidden="true" />
                      <span className="adm-com-bubble-sender">{item.senderName}</span>
                      <span className="adm-com-bubble-dot" aria-hidden="true">•</span>
                      <span className={`adm-com-bubble-channel ${channelToneClass}`}>
                        {channelLabel}
                      </span>
                      <span className="adm-com-bubble-dot" aria-hidden="true">•</span>
                      <span className="adm-com-bubble-time">{item.timeLabel}</span>
                      {isCall && durationText && (
                        <span className="adm-com-call-duration" data-testid={`call-duration-${item.id}`}>
                          <Clock className="w-3 h-3" aria-hidden="true" />
                          <span>{durationText}</span>
                        </span>
                      )}
                      {!item.isRead && (
                        <>
                          <span className="adm-com-bubble-dot" aria-hidden="true">•</span>
                          <span className="adm-com-bubble-unread">Unread</span>
                        </>
                      )}
                      {item.hasAttachments && (
                        <Paperclip
                          className="w-3.5 h-3.5 text-[#DFBE76] ml-auto shrink-0"
                          aria-label="Has attachments"
                        />
                      )}
                    </div>

                    {isEmail &&
                      item.subject &&
                      item.subject.trim() &&
                      !cleanBody.startsWith(item.subject.trim()) && (
                        <p className="adm-com-bubble-subject">{item.subject}</p>
                      )}

                    <p className="adm-com-bubble-body">{cleanBody}</p>

                    {isCall && callPriorities.length > 0 && (
                      <div
                        className="adm-com-call-section is-priority"
                        data-testid={`call-priorities-${item.id}`}
                      >
                        <div className="adm-com-call-section-head">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>Priority</span>
                        </div>
                        <ul className="adm-com-call-list">
                          {callPriorities.slice(0, 3).map((priorityText, idx) => (
                            <li key={idx}>{priorityText}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {isCall && callTasks.length > 0 && (
                      <div
                        className="adm-com-call-section is-tasks"
                        data-testid={`call-tasks-${item.id}`}
                      >
                        <div className="adm-com-call-section-head">
                          <CheckSquare className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>Tasks needed</span>
                          {onOpenTasks && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onOpenTasks();
                              }}
                              className="adm-com-call-tasks-link"
                            >
                              View Tasks →
                            </button>
                          )}
                        </div>
                        <ul className="adm-com-call-list">
                          {callTasks.slice(0, 4).map((taskText, idx) => (
                            <li key={idx}>{taskText}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </article>
                </div>
              );
            })}
          </div>
        ))}
    </div>
  );
}
