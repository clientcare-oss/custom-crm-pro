import React from "react";
import { X, ShieldCheck, ShieldOff, EyeOff, Server, Lock, AlertCircle } from "lucide-react";
import type { SyntheticPayloadPreview } from "@shared/aiPrivacyPolicy";

interface PayloadPreviewModalProps {
  open: boolean;
  preview: SyntheticPayloadPreview | null;
  onClose: () => void;
}

export function PayloadPreviewModal({
  open,
  preview,
  onClose,
}: PayloadPreviewModalProps) {
  if (!open || !preview) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="payload-preview-title"
      data-testid="payload-preview-modal"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-lg bg-[#09182E] border border-[#C5A059]/70 shadow-[0_24px_60px_rgba(0,0,0,0.92)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header */}
        <div className="flex items-start justify-between gap-4 px-6 py-4 bg-[#000820] border-b border-[#C5A059]/35">
          <div>
            <h2
              id="payload-preview-title"
              className="text-xl font-semibold text-[#F5DF9F]"
              style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
            >
              Payload Inspection — {preview.featureName}
            </h2>
            <p className="text-xs text-[#C4B694] mt-0.5">
              Synthetic demonstration only · No live AI call made · Zero real student records read
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close payload preview"
            className="ai-navy-btn px-2.5 py-1 rounded text-xs inline-flex items-center gap-1"
          >
            <X className="w-3.5 h-3.5" />
            <span>Close</span>
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-6 overflow-y-auto space-y-5 text-sm text-[#EAE0CC]">
          {/* Destination & Attribution Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-3 rounded bg-[#122B47]/80 border border-[#C5A059]/30">
              <div className="text-[11px] uppercase tracking-wider text-[#B6A782]">Destination</div>
              <div className="font-semibold text-[#FFF4D6] mt-1 text-xs leading-snug">
                {preview.intendedDestination}
              </div>
            </div>
            <div className="p-3 rounded bg-[#122B47]/80 border border-[#C5A059]/30">
              <div className="text-[11px] uppercase tracking-wider text-[#B6A782]">Provider</div>
              <div className="font-semibold text-[#FFF4D6] mt-1 text-xs">{preview.providerName}</div>
            </div>
            <div className="p-3 rounded bg-[#122B47]/80 border border-[#C5A059]/30">
              <div className="text-[11px] uppercase tracking-wider text-[#B6A782]">Model</div>
              <div className="font-mono text-[#9DE4FF] mt-1 text-xs truncate" title={preview.modelName}>
                {preview.modelName}
              </div>
            </div>
            <div className="p-3 rounded bg-[#122B47]/80 border border-[#C5A059]/30">
              <div className="text-[11px] uppercase tracking-wider text-[#B6A782]">Cost Payer</div>
              <div className="font-semibold text-[#FFF4D6] mt-1 text-xs">{preview.payerLabel}</div>
            </div>
          </div>

          {/* Included / Excluded / Redacted */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded bg-[#051226] border border-[#34A4B8]/40">
              <div className="flex items-center gap-2 font-semibold text-[#8AE8FF] text-xs uppercase tracking-wider mb-2.5">
                <ShieldCheck className="w-4 h-4" />
                <span>Included in Processing ({preview.includedItems.length})</span>
              </div>
              {preview.includedItems.length === 0 ? (
                <p className="text-xs text-[#9AA8B8]">No data items transmitted for this feature.</p>
              ) : (
                <ul className="space-y-2.5">
                  {preview.includedItems.map((item, idx) => (
                    <li key={idx} className="text-xs border-b border-white/5 pb-2 last:border-0 last:pb-0">
                      <div className="font-semibold text-[#F8F0DE]">{item.label}</div>
                      <div className="text-[#C8D6E6] italic mt-0.5">{item.sampleValue}</div>
                      <div className="text-[11px] text-[#7DD3FC] mt-0.5">{item.rule}</div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="space-y-4">
              <div className="p-4 rounded bg-[#051226] border border-[#C5A059]/35">
                <div className="flex items-center gap-2 font-semibold text-[#F5DF9F] text-xs uppercase tracking-wider mb-2.5">
                  <ShieldOff className="w-4 h-4" />
                  <span>Excluded / Withheld ({preview.excludedItems.length})</span>
                </div>
                {preview.excludedItems.length === 0 ? (
                  <p className="text-xs text-[#9AA8B8]">No categories withheld.</p>
                ) : (
                  <ul className="space-y-2">
                    {preview.excludedItems.map((item, idx) => (
                      <li key={idx} className="text-xs">
                        <span className="font-semibold text-[#F8F0DE]">{item.label}:</span>{" "}
                        <span className="text-[#C4B694]">{item.reason}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {preview.redactedItems.length > 0 && (
                <div className="p-4 rounded bg-[#051226] border border-[#7BA566]/45">
                  <div className="flex items-center gap-2 font-semibold text-[#A7E08E] text-xs uppercase tracking-wider mb-2">
                    <EyeOff className="w-4 h-4" />
                    <span>Minimized / Redacted ({preview.redactedItems.length})</span>
                  </div>
                  <ul className="space-y-1.5">
                    {preview.redactedItems.map((item, idx) => (
                      <li key={idx} className="text-xs">
                        <span className="font-semibold text-[#F8F0DE]">{item.label}</span> →{" "}
                        <code className="px-1.5 py-0.5 rounded bg-[#0F243F] text-[#A7E08E]">
                          {item.replacement}
                        </code>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>

          {/* Storage, Retention & Manual Approval Gates */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div className="p-3.5 rounded bg-[#06152B] border border-[#C5A059]/25">
              <div className="flex items-center gap-1.5 font-semibold text-[#F2DC9F] mb-1">
                <Server className="w-3.5 h-3.5" />
                <span>Storage Destination</span>
              </div>
              <p className="text-[#D4CBB6] leading-relaxed">{preview.storageDestination}</p>
            </div>
            <div className="p-3.5 rounded bg-[#06152B] border border-[#C5A059]/25">
              <div className="flex items-center gap-1.5 font-semibold text-[#F2DC9F] mb-1">
                <Lock className="w-3.5 h-3.5" />
                <span>Retention & Permissions</span>
              </div>
              <p className="text-[#D4CBB6] leading-relaxed">{preview.retentionSummary}</p>
              <ul className="mt-1 space-y-0.5 text-[#A9B8CA]">
                {preview.applicablePermissions.map((p, i) => (
                  <li key={i}>• {p}</li>
                ))}
              </ul>
            </div>
            <div className="p-3.5 rounded bg-[#06152B] border border-[#C5A059]/25">
              <div className="flex items-center gap-1.5 font-semibold text-[#F2DC9F] mb-1">
                <AlertCircle className="w-3.5 h-3.5" />
                <span>Required Human Approvals</span>
              </div>
              <ul className="space-y-1 text-[#D4CBB6]">
                {preview.requiredManualApprovals.map((a, i) => (
                  <li key={i}>• {a}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
