/**
 * client/src/components/ui/WaypointDocumentPrimitives.tsx
 *
 * Reusable physical hardware and document primitives for the Waypoint Document Holder system:
 *  - WaypointCornerCaps       (4 machined brushed-brass protective corner brackets)
 *  - WaypointDocumentClip     (centered 4K brushed-brass spring clip straddling header & paper)
 *  - WaypointWindowTitle      (raised champagne-gold serif title + exact-width gold underline)
 *  - WaypointDialogHeader     (raised midnight-navy header assembly + recessed Close x control)
 *  - WaypointDocumentSurface  (illuminated smooth warm-ivory sheet with layered edges)
 *  - WaypointFormSection      (dark-navy serif heading + extending hairline rule + optional action)
 *  - WaypointField            (always-visible dark label + icon-backed accessible error readout)
 *  - WaypointSelectionKeys    (tactile navy-brass active / ivory-beveled inactive radio keys)
 *  - WaypointRepeatableDocument (individual ivory document card with angled navy file tab)
 *  - WaypointActionLedge      (permanent midnight-navy lower ledge + emerald completion lens)
 *  - WaypointPrimaryAction / WaypointBrassButton (substantial brushed champagne-gold CTA)
 *  - WaypointSecondaryButton
 */

import React, { useState } from "react";
import { AlertCircle, Check, ChevronDown, ChevronRight, Loader2, Trash2, X } from "lucide-react";
import { DialogDescription, DialogTitle } from "@/components/ui/dialog";
import {
  WaypointCornerCaps,
  WaypointDocumentClip,
} from "@/components/ui/WaypointHardwareAssets";
import { cn } from "@/lib/utils";

export { WaypointCornerCaps, WaypointDocumentClip };

export type WaypointHolderVariant = "large" | "medium" | "small" | "confirm" | "reader";

/* ── 3. Raised Champagne-Gold Serif Title + Exact-Edge Brushed-Gold Underline */
export function WaypointWindowTitle({
  children,
  size = "default",
  className,
}: {
  children: React.ReactNode;
  size?: "default" | "md" | "sm";
  className?: string;
}) {
  return (
    <span className={cn("wp-window-title-lockup", className)}>
      <span
        className={cn(
          "wp-window-title",
          size === "md" && "wp-window-title--md",
          size === "sm" && "wp-window-title--sm"
        )}
      >
        {children}
      </span>
      <span className="wp-window-title-rule" aria-hidden="true" />
    </span>
  );
}

/* ── 4. Raised Midnight-Navy Header Assembly ─────────────────────────────── */
export function WaypointDialogHeader({
  title,
  description,
  variant = "large",
  headerActions,
  closeLabel = "Close",
  preventClose = false,
  onClose,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  variant?: WaypointHolderVariant;
  headerActions?: React.ReactNode;
  closeLabel?: string;
  preventClose?: boolean;
  onClose: () => void;
}) {
  const titleSize =
    variant === "small" || variant === "confirm"
      ? "sm"
      : variant === "medium"
        ? "md"
        : "default";

  const headerVariantClass =
    variant === "large" || variant === "reader"
      ? "wp-holder-header--large"
      : variant === "medium"
        ? "wp-holder-header--medium"
        : "wp-holder-header--small";

  const isCompactClose = variant === "small" || variant === "confirm";

  return (
    <header className={cn("wp-holder-header", headerVariantClass)}>
      <div className="min-w-0 flex-1">
        <DialogTitle plain className="p-0 m-0 text-left font-normal">
          <WaypointWindowTitle size={titleSize}>{title}</WaypointWindowTitle>
        </DialogTitle>
        {description ? (
          <DialogDescription className="mt-2 text-xs sm:text-[13.5px] text-[#C2D0E3] leading-snug max-w-3xl">
            {description}
          </DialogDescription>
        ) : (
          <DialogDescription className="sr-only">
            {typeof title === "string" ? title : "Interactive window"}
          </DialogDescription>
        )}
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        {headerActions}
        <button
          type="button"
          onClick={onClose}
          disabled={preventClose}
          data-testid="waypoint-window-close-btn"
          className={cn(
            "wp-window-close-btn",
            isCompactClose && "wp-window-close-btn--sm"
          )}
        >
          <span>{closeLabel}</span>
          <X className="w-4 h-4 opacity-90" aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}

/* ── 5. Illuminated Smooth Warm-Ivory Document Surface ───────────────────── */
export function WaypointDocumentSurface({
  children,
  scrollRef,
  hasClip = false,
  sheetPhase = "idle",
  className,
  contentClassName,
}: {
  children: React.ReactNode;
  scrollRef?: React.RefObject<HTMLDivElement | null>;
  hasClip?: boolean;
  sheetPhase?: "entering" | "idle" | "withdrawing";
  className?: string;
  contentClassName?: string;
}) {
  return (
    <div className={cn("wp-holder-bay wp-surface-ivory px-3 sm:px-5", className)}>
      <div
        className={cn(
          "wp-doc-sheet-frame",
          sheetPhase === "entering" && "wp-doc-sheet-frame--entering",
          sheetPhase === "withdrawing" && "wp-doc-sheet-frame--withdrawing"
        )}
      >
        <div
          ref={scrollRef}
          className={cn(
            "wp-doc-scroll",
            hasClip ? "wp-doc-scroll--clipped" : "wp-doc-scroll--unclipped",
            contentClassName
          )}
        >
          {children}
        </div>
      </div>
    </div>
  );
}

/* ── 6. Form Section with Serif Heading & Fine Extending Navy Rule ───────── */
export function WaypointFormSection({
  sectionId,
  heading,
  showExtendingRule = true,
  headerRight,
  className,
  children,
}: {
  sectionId?: string;
  heading: React.ReactNode;
  showExtendingRule?: boolean;
  headerRight?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      data-waypoint-section={sectionId}
      className={cn("space-y-5", className)}
    >
      <div className="wp-doc-section-header">
        <h3 data-waypoint-heading className="wp-doc-section-heading">
          {heading}
        </h3>
        {showExtendingRule && !headerRight && (
          <div className="wp-doc-section-rule" aria-hidden="true" />
        )}
        {headerRight && <div className="ml-auto shrink-0">{headerRight}</div>}
      </div>
      {children}
    </section>
  );
}

/* ── 7. Accessible Document Field Wrapper (Always-Visible Label + Icon Error) */
export function WaypointField({
  label,
  htmlFor,
  required = false,
  error,
  hint,
  className,
  children,
}: {
  label: React.ReactNode;
  htmlFor?: string;
  required?: boolean;
  error?: string;
  hint?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("min-w-0", className)}>
      {htmlFor ? (
        <label htmlFor={htmlFor} className="wp-field-label">
          {label}
          {required ? " *" : ""}
        </label>
      ) : (
        <span className="wp-field-label">
          {label}
          {required ? " *" : ""}
        </span>
      )}
      {children}
      {error ? (
        <p role="alert" className="wp-field-error">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      ) : hint ? (
        <p className="mt-1.5 text-xs text-[#4B5870] leading-snug">{hint}</p>
      ) : null}
    </div>
  );
}

/* ── 8. Tactile Selection Keys (Phone / Email / Text & reusable radio group)  */
export interface WaypointSelectionOption {
  label: string;
  value: string;
  disabled?: boolean;
}

export function WaypointSelectionKeys({
  options,
  value,
  onChange,
  ariaLabelledBy,
  ariaLabel,
  className,
  testIdPrefix,
}: {
  options: WaypointSelectionOption[];
  value: string;
  onChange: (value: string) => void;
  ariaLabelledBy?: string;
  ariaLabel?: string;
  className?: string;
  testIdPrefix?: string;
}) {
  const handleKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    idx: number
  ) => {
    const enabled = options
      .map((opt, i) => ({ opt, i }))
      .filter((item) => !item.opt.disabled);
    if (enabled.length === 0) return;

    const currentPos = enabled.findIndex((item) => item.i === idx);
    let nextPos = -1;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      nextPos = (currentPos + 1) % enabled.length;
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      nextPos = (currentPos - 1 + enabled.length) % enabled.length;
    } else if (e.key === "Home") {
      nextPos = 0;
    } else if (e.key === "End") {
      nextPos = enabled.length - 1;
    }
    if (nextPos === -1) return;

    e.preventDefault();
    const nextOption = enabled[nextPos];
    onChange(nextOption.opt.value);
    const parent = e.currentTarget.parentElement;
    const buttons = parent?.querySelectorAll<HTMLButtonElement>('[role="radio"]');
    buttons?.[nextOption.i]?.focus();
  };

  return (
    <div
      role="radiogroup"
      aria-labelledby={ariaLabelledBy}
      aria-label={ariaLabel}
      className={cn("wp-selection-keys", className)}
    >
      {options.map((option, idx) => {
        const selected = value === option.value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            disabled={option.disabled}
            data-selected={selected ? "true" : "false"}
            data-testid={
              testIdPrefix ? `${testIdPrefix}-${option.label.toLowerCase()}` : undefined
            }
            onClick={() => onChange(option.value)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            className="wp-selection-key"
          >
            {selected && (
              <Check
                className="w-4 h-4 text-[#F3D68A] stroke-[2.75] shrink-0"
                aria-hidden="true"
              />
            )}
            <span>{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/* ── 9. Individual Repeatable Document Card with Angled Navy File Tab ────── */
export function WaypointRepeatableDocument({
  rowId,
  tabLabel,
  summaryText,
  collapsible = false,
  collapsed = false,
  onToggleCollapse,
  hasError = false,
  canRemove = false,
  removeLabel = "Remove",
  onRemove,
  testId,
  tabTestId,
  removeTestId,
  children,
}: {
  rowId: string;
  tabLabel: React.ReactNode;
  summaryText?: React.ReactNode;
  collapsible?: boolean;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  hasError?: boolean;
  canRemove?: boolean;
  removeLabel?: string;
  onRemove?: () => void;
  testId?: string;
  tabTestId?: string;
  removeTestId?: string;
  children: React.ReactNode;
}) {
  // Never keep collapsed when validation errors exist inside this document card
  const isCollapsed = collapsed && collapsible && !hasError;

  return (
    <section
      data-waypoint-row={rowId}
      data-waypoint-section={rowId}
      data-testid={testId}
      className="wp-repeatable-doc"
    >
      <div className="wp-repeatable-tab-bar">
        {collapsible && onToggleCollapse ? (
          <button
            type="button"
            data-waypoint-heading
            data-testid={tabTestId}
            aria-expanded={!isCollapsed}
            onClick={onToggleCollapse}
            className={cn(
              "wp-repeatable-tab wp-repeatable-tab--interactive",
              hasError && "wp-repeatable-tab--error"
            )}
          >
            {isCollapsed ? (
              <ChevronRight className="w-3.5 h-3.5 text-[#F3D68A] shrink-0" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 text-[#F3D68A] shrink-0" aria-hidden="true" />
            )}
            <span>{tabLabel}</span>
          </button>
        ) : (
          <div
            data-waypoint-heading
            data-testid={tabTestId}
            className={cn(
              "wp-repeatable-tab",
              hasError && "wp-repeatable-tab--error"
            )}
          >
            <span>{tabLabel}</span>
          </div>
        )}

        {canRemove && onRemove && (
          <button
            type="button"
            onClick={onRemove}
            aria-label={removeLabel}
            data-testid={removeTestId}
            className="pointer-events-auto mb-1 inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-semibold text-[#4B5870] hover:text-[#991B1B] hover:bg-[#991B1B]/10 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="sr-only sm:not-sr-only">Remove</span>
          </button>
        )}
      </div>

      <div
        className={cn(
          "wp-repeatable-card",
          isCollapsed && "wp-repeatable-card--collapsed"
        )}
      >
        {isCollapsed ? (
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <span className="text-sm font-medium text-[#2A3750]">
              {summaryText || "Saved details — select tab to expand"}
            </span>
            {onToggleCollapse && (
              <button
                type="button"
                onClick={onToggleCollapse}
                className="text-xs font-semibold text-[#122B47] underline underline-offset-2 hover:text-[#08172B] cursor-pointer"
              >
                Edit details
              </button>
            )}
          </div>
        ) : (
          children
        )}
      </div>
    </section>
  );
}

/* ── 10. Primary Brushed Champagne-Gold Physical Action Button ─────────────── */
export interface WaypointBrassButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  isPending?: boolean;
  pendingLabel?: string;
  isConfirmed?: boolean;
  confirmedLabel?: string;
  tone?: "brass" | "destructive";
  buttonSize?: "default" | "lg";
}

export const WaypointPrimaryAction = React.forwardRef<
  HTMLButtonElement,
  WaypointBrassButtonProps
>(function WaypointPrimaryAction(
  {
    children,
    isPending = false,
    pendingLabel,
    isConfirmed = false,
    confirmedLabel,
    tone = "brass",
    buttonSize = "default",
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
      disabled={disabled || isPending || isConfirmed}
      aria-busy={isPending || undefined}
      data-pressed={keyPressed ? "true" : undefined}
      data-confirmed={isConfirmed ? "true" : undefined}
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
        buttonSize === "lg" && "wp-brass-press-btn--lg",
        tone === "destructive" && "wp-brass-press-btn--destructive",
        isConfirmed && "wp-brass-press-btn--confirmed",
        className
      )}
      {...props}
    >
      {isConfirmed ? (
        <>
          <Check className="w-4 h-4 stroke-[2.75] shrink-0" aria-hidden="true" />
          <span>{confirmedLabel || "Saved"}</span>
        </>
      ) : isPending ? (
        <>
          <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
          <span>{pendingLabel || children}</span>
        </>
      ) : (
        children
      )}
    </button>
  );
});

/** Backwards-compatible export alias */
export const WaypointBrassButton = WaypointPrimaryAction;

export const WaypointSecondaryButton = React.forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement>
>(function WaypointSecondaryButton({ className, type = "button", ...props }, ref) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn("wp-window-close-btn wp-window-close-btn--sm", className)}
      {...props}
    />
  );
});

/* ── 11. Independent Permanent Midnight-Navy Lower Action Ledge ──────────── */
export function WaypointActionLedge({
  variant = "large",
  leftContent,
  confirmed = false,
  confirmedText = "Saved",
  children,
  className,
}: {
  variant?: WaypointHolderVariant;
  leftContent?: React.ReactNode;
  confirmed?: boolean;
  confirmedText?: string;
  children?: React.ReactNode;
  className?: string;
}) {
  const ledgeSizeClass =
    variant === "large" || variant === "reader"
      ? "wp-action-ledge--large"
      : variant === "medium"
        ? "wp-action-ledge--medium"
        : "wp-action-ledge--small";

  return (
    <footer
      data-testid="waypoint-window-footer"
      className={cn("wp-action-ledge", ledgeSizeClass, className)}
    >
      <div className="wp-ledge-status min-w-0">
        {confirmed ? (
          <span
            data-testid="waypoint-completion-lens"
            className="inline-flex items-center gap-2.5 text-[#D5FAE9]"
          >
            <span className="wp-emerald-lens" aria-hidden="true" />
            <span>{confirmedText}</span>
          </span>
        ) : (
          leftContent
        )}
      </div>

      <div className="flex items-center justify-end gap-3 flex-wrap ml-auto">
        {children}
      </div>
    </footer>
  );
}
