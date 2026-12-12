/**
 * client/src/components/ui/WaypointWindow.tsx
 *
 * Waypoint Document Holder — Shared CRM Interactive Window System.
 *
 * Three-row physical layout (never overlaps content):
 *  1. Raised midnight-navy header assembly + champagne-gold serif title + Close x
 *  2. Optional centered 4K brass spring clip + recessed left row-tracking rail + illuminated ivory sheet
 *  3. Permanent midnight-navy lower action ledge + emerald completion lens + brushed champagne-gold CTA
 *
 * Variants (Section 16):
 *  - large   (alias: size="form")    — 1560–1620px (max 90vw, 94dvh), full clip + row tracker + ivory doc
 *  - medium  (alias: size="wide")    — 960–1080px, clip + ivory doc + action ledge
 *  - small   (alias: size="compact") — 520–620px, simplified navy holder + ivory working surface
 *  - confirm (alias: size="confirm") — 480–560px, clean restrained navy decision window (no oversized clip/track)
 *  - reader  (alias: size="reader")  — 1220–1440px expandable document/worksheet reader
 */

import React, { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
} from "@/components/ui/dialog";
import { WaypointSectionTracker } from "@/components/ui/WaypointPlaceMarker";
import {
  WaypointPositionIndicator,
  useWaypointPositionTracker,
  type WaypointPositionIndicatorProps,
  type WaypointPositionIndicatorSize,
  type WaypointPositionTrackingMode,
} from "@/components/ui/WaypointPositionIndicator";
import {
  WaypointActionLedge,
  WaypointBrassButton,
  WaypointCornerCaps,
  WaypointDialogHeader,
  WaypointDocumentClip,
  WaypointDocumentSurface,
  WaypointField,
  WaypointFormSection,
  WaypointPrimaryAction,
  WaypointRepeatableDocument,
  WaypointSecondaryButton,
  WaypointSelectionKeys,
  WaypointWindowTitle,
  type WaypointBrassButtonProps,
  type WaypointHolderVariant,
  type WaypointSelectionOption,
} from "@/components/ui/WaypointDocumentPrimitives";
import { cn } from "@/lib/utils";

export {
  WaypointActionLedge,
  WaypointBrassButton,
  WaypointCornerCaps,
  WaypointDialogHeader,
  WaypointDocumentClip,
  WaypointDocumentSurface,
  WaypointField,
  WaypointFormSection,
  WaypointPositionIndicator,
  WaypointPrimaryAction,
  WaypointRepeatableDocument,
  WaypointSecondaryButton,
  WaypointSelectionKeys,
  WaypointWindowTitle,
  useWaypointPositionTracker,
  type WaypointBrassButtonProps,
  type WaypointHolderVariant,
  type WaypointPositionIndicatorProps,
  type WaypointPositionIndicatorSize,
  type WaypointPositionTrackingMode,
  type WaypointSelectionOption,
};

export type WaypointWindowSize = "compact" | "confirm" | "form" | "wide" | "reader";

function resolveVariant(
  variant?: WaypointHolderVariant,
  size?: WaypointWindowSize
): WaypointHolderVariant {
  if (variant) return variant;
  switch (size) {
    case "confirm":
      return "confirm";
    case "compact":
      return "small";
    case "wide":
      return "medium";
    case "reader":
      return "reader";
    case "form":
    default:
      return "large";
  }
}

const VARIANT_SIZE_CLASSES: Record<WaypointHolderVariant, string> = {
  large: "sm:max-w-[min(1580px,90vw)] max-h-[94dvh]",
  medium: "sm:max-w-[min(1020px,92vw)] max-h-[92dvh]",
  small: "sm:max-w-[min(600px,92vw)] max-h-[90dvh]",
  confirm: "sm:max-w-[min(540px,92vw)] max-h-[88dvh]",
  reader: "sm:max-w-[min(1440px,94vw)] h-[min(92dvh,920px)] max-h-[94dvh]",
};

export interface WaypointWindowProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  /** Semantic Document Holder variant (preferred for new & migrated windows). */
  variant?: WaypointHolderVariant;
  /** Backwards-compatible size prop mapped to Document Holder variants. */
  size?: WaypointWindowSize;
  /**
   * Working surface treatment:
   *  - "ivory" (default for large/medium/small/reader): illuminated smooth warm-ivory paper (#F4ECDE)
   *  - "navy"  (default for confirm, or explicit dark-content compatibility): matte navy holder interior
   */
  surface?: "ivory" | "navy";
  /** Show centered 4K brushed-brass spring clip straddling header & ivory paper. */
  showClip?: boolean;
  /** Enable the recessed left vertical track and sliding 4K row-tracking brass pointer. */
  usePlaceMarker?: boolean;
  /** Temporarily hide the brass place marker (e.g. confirmation state after saving). */
  hidePlaceMarker?: boolean;
  /** Optional header actions rendered beside the Close x button. */
  headerActions?: React.ReactNode;
  /** Supporting left-side content on the permanent midnight-navy lower action ledge (e.g. "* Required fields"). */
  footerLeft?: React.ReactNode;
  /** Right-side action buttons on the permanent lower action ledge. */
  footer?: React.ReactNode;
  /** Confirmed server-side completion animation state (Section 15). */
  completionState?: "idle" | "saving" | "confirmed";
  /** Text displayed beside the green jeweled lens during confirmed completion. */
  confirmedText?: string;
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
  variant,
  size = "form",
  surface,
  showClip,
  usePlaceMarker = false,
  hidePlaceMarker = false,
  headerActions,
  footerLeft,
  footer,
  completionState = "idle",
  confirmedText = "Saved",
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
  const [entering, setEntering] = useState(false);

  const resolvedVariant = resolveVariant(variant, size);
  const resolvedSurface: "ivory" | "navy" =
    surface ?? (resolvedVariant === "confirm" ? "navy" : "ivory");
  const resolvedShowClip =
    showClip ??
    (resolvedSurface === "ivory" &&
      (resolvedVariant === "large" ||
        resolvedVariant === "medium" ||
        resolvedVariant === "reader"));

  // Signature restrained opening interaction (~360ms, no delayed input availability)
  useEffect(() => {
    if (!open) {
      setEntering(false);
      setConfirmDiscardOpen(false);
      return;
    }
    setEntering(true);
    const t = window.setTimeout(() => setEntering(false), 420);
    return () => window.clearTimeout(t);
  }, [open]);

  const requestClose = () => {
    if (preventClose || completionState === "confirmed") return;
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

  const clipPhase: "entering" | "idle" | "releasing" =
    completionState === "confirmed"
      ? "releasing"
      : entering
        ? "entering"
        : "idle";

  const sheetPhase: "entering" | "idle" | "withdrawing" =
    completionState === "confirmed"
      ? "withdrawing"
      : entering
        ? "entering"
        : "idle";

  const isCompactCorners =
    resolvedVariant === "confirm" || resolvedVariant === "small";

  const hasFooterLedge = Boolean(footer || footerLeft || completionState === "confirmed");

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        showCloseButton={false}
        frameVariant="unstyled"
        data-testid={testId}
        data-waypoint-variant={resolvedVariant}
        data-waypoint-surface={resolvedSurface}
        onOpenAutoFocus={(e) => {
          if (
            resolvedVariant === "large" ||
            resolvedVariant === "medium" ||
            usePlaceMarker
          ) {
            const contentEl = e.currentTarget as HTMLElement | null;
            const firstField = contentEl?.querySelector<HTMLElement>(
              "[data-waypoint-row] input:not([disabled]):not([type='hidden']), [data-waypoint-section] input:not([disabled]):not([type='hidden']), [data-waypoint-section] textarea:not([disabled]), [data-waypoint-section] select:not([disabled]), form input:not([disabled]):not([type='hidden'])"
            );
            if (firstField) {
              e.preventDefault();
              firstField.focus();
            }
          }
        }}
        onEscapeKeyDown={(e) => {
          if (preventClose || completionState === "confirmed") {
            e.preventDefault();
            return;
          }
          if (hasUnsavedChanges && !confirmDiscardOpen) {
            e.preventDefault();
            setConfirmDiscardOpen(true);
          }
        }}
        onPointerDownOutside={(e) => {
          if (preventClose || completionState === "confirmed") {
            e.preventDefault();
            return;
          }
          if (hasUnsavedChanges && !confirmDiscardOpen) {
            e.preventDefault();
            setConfirmDiscardOpen(true);
          }
        }}
        className={cn(
          "wp-window-shell p-0 gap-0 overflow-hidden flex flex-col w-[calc(100vw-0.75rem)] sm:w-[calc(100vw-2rem)]",
          VARIANT_SIZE_CLASSES[resolvedVariant],
          className
        )}
      >
        {/* 4 Machined Brushed-Brass Protective Corner Brackets */}
        <WaypointCornerCaps compact={isCompactCorners} />

        {/* Row 1: Raised Midnight-Navy Header Assembly */}
        <WaypointDialogHeader
          title={title}
          description={description}
          variant={resolvedVariant}
          headerActions={headerActions}
          closeLabel={closeLabel}
          preventClose={preventClose || completionState === "confirmed"}
          onClose={requestClose}
        />

        {/* Centered 4K Brushed-Brass Spring Document Clip */}
        {resolvedShowClip && (
          <WaypointDocumentClip
            size={resolvedVariant === "medium" ? "medium" : "large"}
            phase={clipPhase}
          />
        )}

        {/* Inline Unsaved-Changes Guard Banner */}
        {confirmDiscardOpen && (
          <div
            role="alert"
            data-testid="waypoint-unsaved-guard"
            className="shrink-0 z-30 mx-4 sm:mx-8 mt-2.5 mb-1 rounded-lg border border-[#D4AE5E]/70 bg-[#071528] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5 shadow-lg"
          >
            <p className="text-xs sm:text-[13px] text-[#F5E6BF]">
              You have unsaved entries in this document. Keep editing or discard your changes?
            </p>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmDiscardOpen(false)}
                className="wp-window-close-btn wp-window-close-btn--sm !h-8 !px-3 !text-xs"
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
                className="h-8 px-3 rounded-md text-xs font-semibold bg-rose-900/80 hover:bg-rose-800 text-rose-100 border border-rose-400/45 cursor-pointer"
              >
                Discard changes
              </button>
            </div>
          </div>
        )}

        {/* Row 2: Working Document Bay (flex-1 min-h-0; never overlaps header or ledge) */}
        {usePlaceMarker ? (
          <WaypointSectionTracker
            scrollRef={scrollRef}
            ivorySurface={resolvedSurface === "ivory"}
            hasClip={resolvedShowClip}
            sheetPhase={sheetPhase}
            hideMarker={hidePlaceMarker}
            contentClassName={bodyClassName}
          >
            {children}
          </WaypointSectionTracker>
        ) : resolvedSurface === "ivory" ? (
          <WaypointDocumentSurface
            scrollRef={scrollRef}
            hasClip={resolvedShowClip}
            sheetPhase={sheetPhase}
            contentClassName={bodyClassName}
          >
            {children}
          </WaypointDocumentSurface>
        ) : (
          <div
            ref={scrollRef}
            className={cn(
              "wp-surface-navy wp-window-scroll flex-1 min-h-0 overflow-y-auto px-5 sm:px-7 py-5",
              bodyClassName
            )}
          >
            {children}
          </div>
        )}

        {/* Row 3: Permanent Independent Midnight-Navy Lower Action Ledge */}
        {hasFooterLedge && (
          <WaypointActionLedge
            variant={resolvedVariant}
            leftContent={footerLeft}
            confirmed={completionState === "confirmed"}
            confirmedText={confirmedText}
          >
            {footer}
          </WaypointActionLedge>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Canonical Section 16 alias */
export const WaypointDialog = WaypointWindow;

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

/** Restrained Waypoint confirmation window (no oversized clip or tracking rail). */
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
      variant="confirm"
      surface="navy"
      showClip={false}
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
          <WaypointPrimaryAction
            tone={tone}
            isPending={isPending}
            pendingLabel={pendingLabel}
            onClick={onConfirm}
          >
            {confirmLabel}
          </WaypointPrimaryAction>
        </>
      }
    >
      <div className="space-y-3 text-sm text-[#DCE5F2]">
        {consequence && (
          <div
            className={cn(
              "rounded-lg px-4 py-3 text-xs sm:text-[13px] leading-relaxed border",
              tone === "destructive"
                ? "bg-rose-950/50 border-rose-400/35 text-rose-100"
                : "bg-[#071528] border-[#C5A059]/45 text-[#F5E6BF]"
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
