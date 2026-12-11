import React, { useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { CheckCircle2, Clock, ShieldCheck } from "lucide-react";
import {
  BrassPaperCorner,
  BrassSignatureTab,
  JumpToSignatureButton,
} from "./BrassSignatureTab";

export interface AgreementPaperDocumentProps {
  mode: "advocate" | "parent";
  title: string;
  familyLabel: string;
  templateVersion: number;
  dateMetaLabel: string;
  contentHtml: string;
  isExecuted: boolean;
  vaultFiled?: boolean;
  signerName?: string | null;
  pendingSignerName?: string | null;
  pendingSignerEmail?: string | null;
  signedAt?: string | Date | null;
  signatureUrl?: string | null;
  /** Parent mode: custom signature execution controls rendered cleanly inside/below the signature block */
  onActivateSignature?: () => void;
  /** Optional external ref to scroll/focus for parent signature input */
  signatureTargetRef?: React.RefObject<HTMLElement | null>;
  className?: string;
}

export function AgreementPaperDocument({
  mode,
  title,
  familyLabel,
  templateVersion,
  dateMetaLabel,
  contentHtml,
  isExecuted,
  vaultFiled = false,
  signerName,
  pendingSignerName,
  pendingSignerEmail,
  signedAt,
  signatureUrl,
  onActivateSignature,
  signatureTargetRef,
  className,
}: AgreementPaperDocumentProps) {
  const internalSigSectionRef = useRef<HTMLDivElement | null>(null);
  const [highlightSig, setHighlightSig] = useState(false);

  const handleJumpOrActivate = () => {
    const target = signatureTargetRef?.current || internalSigSectionRef.current;
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "center" });
      if (mode === "parent" && onActivateSignature) {
        onActivateSignature();
      } else {
        target.focus?.({ preventScroll: true });
      }
    } else if (onActivateSignature) {
      onActivateSignature();
    }
    setHighlightSig(true);
    window.setTimeout(() => setHighlightSig(false), 1400);
  };

  const formattedSignedDate = signedAt
    ? new Date(signedAt).toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
      })
    : null;

  return (
    <div
      data-testid="agreements-desk-blotter"
      className={cn(
        "relative rounded-[14px] border border-[#2B4B74] p-3.5 sm:p-5 lg:p-5 shadow-[0_20px_50px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(180,214,250,0.16)] flex flex-col items-center",
        className
      )}
      style={{
        backgroundColor: "#122B47",
        backgroundImage:
          "radial-gradient(ellipse 85% 60% at 50% 10%, rgba(28,63,104,0.68) 0%, rgba(14,35,61,0.92) 60%, rgba(8,22,42,0.98) 100%)",
      }}
    >
      {/* Subtle 4K pebbled-leather blotter texture overlay */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[14px] opacity-[0.16] mix-blend-overlay"
        style={{
          backgroundImage: "url('/assets/admiralty/pebbled-leather.png')",
          backgroundSize: "360px 360px",
          backgroundRepeat: "repeat",
        }}
      />

      {/* Centered "Jump to signature" pill straddling top blotter margin */}
      <div className="relative z-20 mb-3">
        <JumpToSignatureButton
          onClick={handleJumpOrActivate}
          label={
            isExecuted
              ? "Jump to signature"
              : mode === "parent"
                ? "Jump to signature"
                : "Jump to signature"
          }
        />
      </div>

      {/* Straight-On Warm Ivory Paper Sheet pinned by 4 Riveted Brass Corner Brackets */}
      <article
        data-testid="agreements-ivory-paper"
        className="relative z-10 w-full rounded-[4px] border border-[#C7B89A] text-[#1A222E] shadow-[0_18px_42px_rgba(0,0,0,0.78),0_2px_6px_rgba(0,0,0,0.45)]"
        style={{
          backgroundColor: "#F5EFE2",
          backgroundImage:
            "radial-gradient(ellipse at 50% 0%, rgba(255,253,247,0.75) 0%, rgba(244,236,220,0.92) 65%, rgba(235,225,204,0.98) 100%)",
        }}
      >
        {/* Subtle fine paper grain */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[4px] opacity-[0.14] mix-blend-multiply"
          style={{
            backgroundImage: "url('/decor/parchment-paper-clean.jpg')",
            backgroundSize: "cover",
          }}
        />

        {/* 4 Antique Brushed-Brass Riveted Corner Brackets */}
        <BrassPaperCorner position="top-left" />
        <BrassPaperCorner position="top-right" />
        <BrassPaperCorner position="bottom-left" />
        <BrassPaperCorner position="bottom-right" />

        {/* Paper Content Area */}
        <div className="relative z-10 px-6 sm:px-10 lg:px-12 pt-6 sm:pt-7 pb-6 sm:pb-7">
          {/* Document Header */}
          <header className="text-center pb-4 border-b border-[#B9AB92]/75">
            <h2
              data-testid="agreements-paper-title"
              className="text-[23px] sm:text-[28px] font-bold tracking-tight text-[#121A26] leading-tight"
              style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
            >
              {title}
            </h2>
            {familyLabel && (
              <p
                data-testid="agreements-paper-family"
                className="text-[16px] sm:text-[19px] italic text-[#1E293B] mt-0.5"
                style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
              >
                {familyLabel}
              </p>
            )}
            <div
              data-testid="agreements-paper-meta"
              className="mt-1.5 inline-flex items-center justify-center gap-3 text-[12.5px] sm:text-[13px] text-[#3F4A5C] font-medium flex-wrap"
            >
              <span>Version {templateVersion}</span>
              <span aria-hidden="true" className="text-[#9E8F75]">|</span>
              <span>{dateMetaLabel}</span>
            </div>
          </header>

          {/* Preserved Exact Agreement Wording */}
          <div
            data-testid="agreements-paper-body"
            className={cn(
              "mt-4 sm:mt-5 text-[14.5px] sm:text-[15px] leading-[1.68] text-[#1D2533]",
              "max-h-[340px] overflow-y-auto pr-2",
              "[&_h1]:text-[20px] [&_h1]:font-bold [&_h1]:text-[#121A26] [&_h1]:mt-4 [&_h1]:mb-2",
              "[&_h2]:text-[17px] [&_h2]:font-bold [&_h2]:text-[#121A26] [&_h2]:mt-4 [&_h2]:mb-2",
              "[&_h3]:text-[15px] [&_h3]:font-bold [&_h3]:text-[#121A26] [&_h3]:mt-3 [&_h3]:mb-1.5",
              "[&_p]:mb-3 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:mb-3 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:mb-3 [&_li]:mb-1.5 [&_strong]:text-[#0F172A]"
            )}
            style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}
            dangerouslySetInnerHTML={{
              __html: contentHtml || "<p>No agreement wording available.</p>",
            }}
          />

          {/* Signature Block — Targeted by "Jump to signature" and Brass "SIGN HERE" Tab */}
          <div
            ref={internalSigSectionRef}
            tabIndex={-1}
            data-testid="agreements-signature-block"
            className={cn(
              "mt-6 pt-4 border-t border-[#CBBFA7]/70 rounded-lg transition-all focus:outline-none",
              highlightSig
                ? "bg-[#EFE3C5]/80 ring-2 ring-[#C59B42] px-3 pb-3 -mx-3"
                : ""
            )}
          >
            {isExecuted ? (
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-end gap-3 sm:gap-4">
                  <div className="shrink-0">
                    <BrassSignatureTab
                      label="SIGNED"
                      onActivate={handleJumpOrActivate}
                      ariaLabel="Recorded electronic signature"
                    />
                  </div>
                  <div className="flex-1 min-w-0 border-b-[1.5px] border-[#2C3544] pb-1.5 flex items-end justify-between gap-3">
                    {signatureUrl ? (
                      <img
                        src={signatureUrl}
                        alt={`Signature of ${signerName || familyLabel}`}
                        className="h-11 max-w-[230px] object-contain"
                      />
                    ) : (
                      <span
                        className="text-[22px] italic text-[#12243D] leading-none"
                        style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                      >
                        {signerName || familyLabel}
                      </span>
                    )}
                    {formattedSignedDate && (
                      <span className="text-[12px] text-[#475569] font-medium shrink-0">
                        {formattedSignedDate}
                      </span>
                    )}
                  </div>
                </div>

                <div
                  data-testid="agreements-signature-status"
                  className="flex items-center justify-between gap-2 flex-wrap text-[12.5px] text-[#264638]"
                >
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <CheckCircle2 className="w-4 h-4 text-[#1E7A50] shrink-0" />
                    <span>
                      Signed by <strong>{signerName || familyLabel}</strong>
                      {formattedSignedDate ? ` on ${formattedSignedDate}` : ""}
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11.5px] font-semibold px-2 py-0.5 rounded bg-[#E2EFE8] border border-[#96C7AE] text-[#17593A]">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    {vaultFiled ? "Filed in Document Vault" : "Signed (Vault archival pending)"}
                  </span>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
                  <div className="shrink-0">
                    <BrassSignatureTab
                      label="SIGN HERE"
                      onActivate={handleJumpOrActivate}
                      ariaLabel={
                        mode === "parent"
                          ? "Sign here — move focus to signature field"
                          : "Jump to pending signer details"
                      }
                    />
                  </div>
                  <div
                    data-testid="agreements-signature-line"
                    className="flex-1 min-w-0 border-b-[1.5px] border-[#333C4A] min-h-[28px] flex items-end pb-1"
                    aria-hidden="true"
                  >
                    <span className="text-[11.5px] italic text-[#6B7280] select-none">
                      {mode === "parent"
                        ? "Complete your signature below"
                        : "Pending family electronic signature"}
                    </span>
                  </div>
                </div>

                {mode === "advocate" && (
                  <div
                    data-testid="agreements-signature-status"
                    className="flex items-center gap-1.5 text-[12.5px] text-[#4B5563]"
                  >
                    <Clock className="w-3.5 h-3.5 text-[#9C7628] shrink-0" />
                    <span>
                      Pending signer:{" "}
                      <strong className="text-[#1A222E]">
                        {pendingSignerName || familyLabel}
                      </strong>
                      {pendingSignerEmail ? ` (${pendingSignerEmail})` : ""}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </article>
    </div>
  );
}
