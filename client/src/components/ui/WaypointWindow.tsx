/**
 * client/src/components/ui/WaypointWindow.tsx
 *
 * Shared Waypoint Interactive Window primitives built directly on Radix Dialog:
 *  - Precision #000820 frame, matte #122B47 work surface, 4 brushed-gold corner caps
 *  - Anchored header with Communication-style champagne-gold serif title + flush rule + Close control
 *  - Optional recessed brass place marker body for multi-section forms
 *  - Anchored slim footer aligned to the exact right edge of the form fields above
 *  - Shallow brushed-brass press tab primary action with click/keyboard tactile response
 *  - Size presets matched to each job: compact, confirm, form, wide, reader
 */

import React, { useState } from "react";
import { Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { WaypointMarkerBody } from "@/components/ui/WaypointPlaceMarker";
import { cn } from "@/lib/utils";

export type WaypointWindowSize = "compact" | "confirm" | "form" | "wide" | "reader";

const SIZE_CLASSES: Record<WaypointWindowSize, string> = {
  compact: "sm:max-w-[440px]",
  confirm: "sm:max-w-[480px]",
  form: "sm:max-w-[920px]",
  wide: "sm:max-w-[1060px]",
  reader: "sm:max-w-[1160px] h-[min(90dvh,880px)]",
};

/** Four small machined brushed-gold corner brackets hugging the outer frame corners. */
export function WaypointCornerCaps() {
  return (
    <>
      {/* Top-Left */}
      <svg
        className="wp-corner-cap top-0 left-0"
        viewBox="0 0 18 18"
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="wpCapTL" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FFF2C8" />
            <stop offset="48%" stopColor="#D4AE5E" />
            <stop offset="100%" stopColor="#8C6725" />
          </linearGradient>
        </defs>
        <path
          d="M0 15V6C0 2.686 2.686 0 6 0h9v2.75H6.4C4.4 2.75 2.75 4.4 2.75 6.4V15H0z"
          fill="url(#wpCapTL)"
        />
      </svg>

      {/* Top-Right */}
      <svg
        className="wp-corner-cap top-0 right-0"
        viewBox="0 0 18 18"
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="wpCapTR" x1="1" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFF2C8" />
            <stop offset="48%" stopColor="#D4AE5E" />
            <stop offset="100%" stopColor="#8C6725" />
          </linearGradient>
        </defs>
        <path
          d="M18 15V6c0-3.314-2.686-6-6-6H3v2.75h8.6c2 0 3.65 1.65 3.65 3.65V15H18z"
          fill="url(#wpCapTR)"
        />
      </svg>

      {/* Bottom-Left */}
      <svg
        className="wp-corner-cap bottom-0 left-0"
        viewBox="0 0 18 18"
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="wpCapBL" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0%" stopColor="#FFF2C8" />
            <stop offset="48%" stopColor="#D4AE5E" />
            <stop offset="100%" stopColor="#8C6725" />
          </linearGradient>
        </defs>
        <path
          d="M0 3v9c0 3.314 2.686 6 6 6h9v-2.75H6.4c-2 0-3.65-1.65-3.65-3.65V3H0z"
          fill="url(#wpCapBL)"
        />
      </svg>

      {/* Bottom-Right */}
      <svg
        className="wp-corner-cap bottom-0 right-0"
        viewBox="0 0 18 18"
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="wpCapBR" x1="1" y1="1" x2="0" y2="0">
            <stop offset="0%" stopColor="#FFF2C8" />
            <stop offset="48%" stopColor="#D4AE5E" />
            <stop offset="100%" stopColor="#8C6725" />
          </linearGradient>
        </defs>
        <path
          d="M18 3v9c0 3.314-2.686 6-6 6H3v-2.75h8.6c2 0 3.65-1.65 3.65-3.65V3H18z"
          fill="url(#wpCapBR)"
        />
      </svg>
    </>
  );
}

/** Gently raised champagne-gold serif title with fine underline ending at exact title edge. */
export function WaypointWindowTitle({
  children,
  size = "default",
  className,
}: {
  children: React.ReactNode;
  size?: "default" | "sm";
  className?: string;
}) {
  return (
    <span className={cn("wp-window-title-lockup", className)}>
      <span
        className={cn(
          "wp-window-title",
          size === "sm" && "wp-window-title--sm"
        )}
      >
        {children}
      </span>
      <span className="wp-window-title-rule" aria-hidden="true" />
    </span>
  );
}

export interface WaypointBrassButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  isPending?: boolean;
  pendingLabel?: string;
  tone?: "brass" | "destructive";
}

/** Shallow brushed-brass engraved press tab button with click & keyboard press feedback. */
export const WaypointBrassButton = React.forwardRef<
  HTMLButtonElement,
  WaypointBrassButtonProps
>(function WaypointBrassButton(
  {
    children,
    isPending = false,
    pendingLabel,
    tone = "brass",
    disabled,
    onKeyDown,
    onKeyUp,
    onBlur,
    className,
    type = "button",
    ...props
  },
  ref
) {
  const [keyPressed, setKeyPressed] = useState(false);

  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || isPending}
      aria-busy={isPending || undefined}
      data-pressed={keyPressed ? "true" : undefined}
      onKeyDown={(e) => {
        if ((e.key === "Enter" || e.key === " ") && !disabled && !isPending) {
          setKeyPressed(true);
        }
        onKeyDown?.(e);
      }}
      onKeyUp={(e) => {
        if (keyPressed) setKeyPressed(false);
        onKeyUp?.(e);
      }}
      onBlur={(e) => {
        if (keyPressed) setKeyPressed(false);
        onBlur?.(e);
      }}
      className={cn(
        "wp-brass-press-btn",
        tone === "destructive" && "wp-brass-press-btn--destructive",
        className
      )}
      {...props}
    >
      {isPending ? (
        <>
          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
          <span>{pendingLabel || children}</span>
        </>
      ) : (
        children
      )}
    </button>
  );
});

export const WaypointSecondaryButton = React.forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement>
>(function WaypointSecondaryButton({ className, type = "button", ...props }, ref) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn("wp-window-close-btn", className)}
      {...props}
    />
  );
});

export interface WaypointWindowProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  size?: WaypointWindowSize;
  /** Enable the recessed left vertical track and sliding brass place marker. */
  usePlaceMarker?: boolean;
  /** Temporarily hide the brass place marker (e.g. confirmation state after saving). */
  hidePlaceMarker?: boolean;
  /** Optional header actions rendered beside the Close button. */
  headerActions?: React.ReactNode;
  /** Optional anchored slim footer aligned with form fields above. */
  footer?: React.ReactNode;
  /** Prevent accidental dismissal while busy or submitting. */
  preventClose?: boolean;
  /** Guard unsaved entries before closing when true. */
  hasUnsavedChanges?: boolean;
  /** Label for top-right close button (defaults to "Close"). */
  closeLabel?: string;
  className?: string;
  bodyClassName?: string;
  scrollRef?: React.RefObject<HTMLDivElement | null>;
  "data-testid"?: string;
  children: React.ReactNode;
}

export function WaypointWindow({
  open,
  onOpenChange,
  title,
  description,
  size = "form",
  usePlaceMarker = false,
  hidePlaceMarker = false,
  headerActions,
  footer,
  preventClose = false,
  hasUnsavedChanges = false,
  closeLabel = "Close",
  className,
  bodyClassName,
  scrollRef,
  "data-testid": testId,
  children,
}: WaypointWindowProps) {
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);

  const requestClose = () => {
    if (preventClose) return;
    if (hasUnsavedChanges && !confirmDiscardOpen) {
      setConfirmDiscardOpen(true);
      return;
    }
    setConfirmDiscardOpen(false);
    onOpenChange(false);
  };

  const handleOpenChange = (next: boolean) => {
    if (next) {
      setConfirmDiscardOpen(false);
      onOpenChange(true);
      return;
    }
    requestClose();
  };

  const isCompactTitle = size === "compact" || size === "confirm";

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        showCloseButton={false}
        frameVariant="unstyled"
        data-testid={testId}
        onOpenAutoFocus={(e) => {
          if (size === "form" || size === "wide" || usePlaceMarker) {
            const contentEl = e.currentTarget as HTMLElement | null;
            const firstField = contentEl?.querySelector<HTMLElement>(
              "[data-waypoint-section] input:not([disabled]):not([type='hidden']), [data-waypoint-section] textarea:not([disabled]), [data-waypoint-section] select:not([disabled]), form input:not([disabled]):not([type='hidden'])"
            );
            if (firstField) {
              e.preventDefault();
              firstField.focus();
            }
          }
        }}
        onEscapeKeyDown={(e) => {
          if (preventClose) {
            e.preventDefault();
            return;
          }
          if (hasUnsavedChanges && !confirmDiscardOpen) {
            e.preventDefault();
            setConfirmDiscardOpen(true);
          }
        }}
        onPointerDownOutside={(e) => {
          if (preventClose) {
            e.preventDefault();
            return;
          }
          if (hasUnsavedChanges && !confirmDiscardOpen) {
            e.preventDefault();
            setConfirmDiscardOpen(true);
          }
        }}
        className={cn(
          "wp-window-shell p-0 gap-0 overflow-hidden flex flex-col w-[calc(100vw-1rem)] sm:w-[calc(100vw-2rem)] max-h-[92dvh]",
          SIZE_CLASSES[size],
          className
        )}
      >
        <WaypointCornerCaps />

        {/* Anchored Top Header */}
        <header className="shrink-0 px-4 sm:px-7 pt-4 pb-3 border-b border-[rgba(141,171,206,0.24)] flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <DialogTitle plain className="p-0 m-0 text-left font-normal">
              <WaypointWindowTitle size={isCompactTitle ? "sm" : "default"}>
                {title}
              </WaypointWindowTitle>
            </DialogTitle>
            {description ? (
              <DialogDescription className="mt-1.5 text-xs sm:text-[13px] text-[#B4C4D8] leading-snug">
                {description}
              </DialogDescription>
            ) : (
              <DialogDescription className="sr-only">
                {typeof title === "string" ? title : "Interactive window"}
              </DialogDescription>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0 pt-0.5">
            {headerActions}
            <button
              type="button"
              onClick={requestClose}
              disabled={preventClose}
              data-testid="waypoint-window-close-btn"
              className="wp-window-close-btn"
            >
              {closeLabel}
            </button>
          </div>
        </header>

        {/* Inline Unsaved-Changes Guard Banner */}
        {confirmDiscardOpen && (
          <div
            role="alert"
            data-testid="waypoint-unsaved-guard"
            className="shrink-0 mx-4 sm:mx-7 mt-3 rounded-lg border border-[#D4AE5E]/60 bg-[#071528] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5"
          >
            <p className="text-xs text-[#F5E6BF]">
              You have unsaved entries in this window. Keep editing or discard your changes?
            </p>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmDiscardOpen(false)}
                className="wp-window-close-btn !h-7 !px-3 !text-xs"
              >
                Keep editing
              </button>
              <button
                type="button"
                data-testid="waypoint-discard-changes-btn"
                onClick={() => {
                  setConfirmDiscardOpen(false);
                  onOpenChange(false);
                }}
                className="h-7 px-3 rounded-md text-xs font-semibold bg-rose-900/70 hover:bg-rose-800/80 text-rose-100 border border-rose-400/40 cursor-pointer"
              >
                Discard changes
              </button>
            </div>
          </div>
        )}

        {/* Scrollable Body (with or without Brass Place Marker) */}
        {usePlaceMarker ? (
          <WaypointMarkerBody
            scrollRef={scrollRef}
            hideMarker={hidePlaceMarker}
            contentClassName={bodyClassName}
          >
            {children}
          </WaypointMarkerBody>
        ) : (
          <div
            ref={scrollRef}
            className={cn(
              "wp-window-scroll flex-1 min-h-0 overflow-y-auto px-4 sm:px-7 py-4",
              bodyClassName
            )}
          >
            {children}
          </div>
        )}

        {/* Anchored Slim Footer (right edge aligned seamlessly with body fields above) */}
        {footer && (
          <footer
            data-testid="waypoint-window-footer"
            className="shrink-0 px-4 sm:px-7 py-3 border-t border-[rgba(141,171,206,0.24)] bg-[#061326]/72 flex items-center justify-end gap-2.5 flex-wrap"
          >
            {footer}
          </footer>
        )}
      </DialogContent>
    </Dialog>
  );
}

export interface WaypointConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  consequence?: React.ReactNode;
  confirmLabel: string;
  pendingLabel?: string;
  cancelLabel?: string;
  tone?: "brass" | "destructive";
  isPending?: boolean;
  onConfirm: () => void;
  children?: React.ReactNode;
  "data-testid"?: string;
}

/** Standard Waypoint confirmation window with generous space for choice and consequence. */
export function WaypointConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  consequence,
  confirmLabel,
  pendingLabel,
  cancelLabel = "Cancel",
  tone = "brass",
  isPending = false,
  onConfirm,
  children,
  "data-testid": testId,
}: WaypointConfirmDialogProps) {
  return (
    <WaypointWindow
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      size="confirm"
      preventClose={isPending}
      data-testid={testId}
      footer={
        <>
          <WaypointSecondaryButton
            onClick={() => onOpenChange(false)}
            disabled={isPending}
          >
            {cancelLabel}
          </WaypointSecondaryButton>
          <WaypointBrassButton
            tone={tone}
            isPending={isPending}
            pendingLabel={pendingLabel}
            onClick={onConfirm}
          >
            {confirmLabel}
          </WaypointBrassButton>
        </>
      }
    >
      <div className="space-y-3 text-sm text-[#DCE5F2]">
        {consequence && (
          <div
            className={cn(
              "rounded-lg px-3.5 py-2.5 text-xs leading-relaxed border",
              tone === "destructive"
                ? "bg-rose-950/45 border-rose-400/35 text-rose-100"
                : "bg-[#071528] border-[#C5A059]/40 text-[#F5E6BF]"
            )}
          >
            {consequence}
          </div>
        )}
        {children}
      </div>
    </WaypointWindow>
  );
}
