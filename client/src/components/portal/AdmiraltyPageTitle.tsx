import React from "react";
import { cn } from "@/lib/utils";
import "@/styles/admiraltyTitles.css";

interface AdmiraltyPageTitleProps {
  children: React.ReactNode;
  as?: "h1" | "h2";
  size?: "md" | "lg" | "xl";
  className?: string;
  wrapperClassName?: string;
  testId?: string;
}

const SIZE_CLASSES: Record<NonNullable<AdmiraltyPageTitleProps["size"]>, string> = {
  md: "text-[28px] sm:text-[34px] lg:text-[40px]",
  lg: "text-[34px] sm:text-[42px] lg:text-[48px]",
  xl: "text-[38px] sm:text-[48px] lg:text-[56px]",
};

/**
 * Shared Waypoint Client Portal Admiralty engraved champagne-gold serif heading
 * with sculpted beveled antique-brass underline bar spanning the title width.
 */
export function AdmiraltyPageTitle({
  children,
  as = "h1",
  size = "lg",
  className,
  wrapperClassName,
  testId,
}: AdmiraltyPageTitleProps) {
  const Tag = as;
  return (
    <div className={cn("inline-flex flex-col items-stretch max-w-full", wrapperClassName)}>
      <Tag
        data-testid={testId}
        className={cn("adm-portal-engraved-title", SIZE_CLASSES[size], className)}
      >
        {children}
      </Tag>
      <span aria-hidden="true" className="adm-portal-engraved-rule" />
    </div>
  );
}
