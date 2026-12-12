import React, { useState } from "react";
import { X, AlertTriangle, CheckCircle2, ArrowRight, ShieldCheck } from "lucide-react";
import { FEATURE_ROUTE_LABELS } from "@shared/aiFeatureRegistry";
import type { PolicyReviewDiff } from "@shared/aiPrivacyPolicy";

interface ReviewChangesModalProps {
  open: boolean;
  diff: PolicyReviewDiff | null;
  companyName: string;
  currentVersion: number;
  isSaving: boolean;
  onClose: () => void;
  onDiscardChanges: () => void;
  onConfirmSave: (opts: { confirmExternalExposureExpansion: boolean; changeNote: string }) => void;
}

export function ReviewChangesModal({
  open,
  diff,
  companyName,
  currentVersion,
  isSaving,
  onClose,
  onDiscardChanges,
  onConfirmSave,
}: ReviewChangesModalProps) {
  const [confirmedExpansion, setConfirmedExpansion] = useState(false);
  const [changeNote, setChangeNote] = useState("");

  if (!open || !diff) return null;

  const needsConfirmation = diff.requiresExplicitConfirmation;
  const canSave = diff.hasAnyChange && (!needsConfirmation || confirmedExpansion) && !isSaving;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="review-changes-title"
      data-testid="review-changes-modal"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-lg bg-[#09182E] border border-[#C5A059]/75 shadow-[0_24px_60px_rgba(0,0,0,0.92)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 px-6 py-4 bg-[#000820] border-b border-[#C5A059]/35">
          <div>
            <h2
              id="review-changes-title"
              className="text-xl font-semibold text-[#F5DF9F]"
              style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
            >
              Review Company Policy Changes
            </h2>
            <p className="text-xs text-[#C4B694] mt-0.5">
              {companyName} · Active policy v{currentVersion} → Proposed v{currentVersion + 1}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="ai-navy-btn px-2.5 py-1 rounded text-xs inline-flex items-center gap-1"
          >
            <X className="w-3.5 h-3.5" />
            <span>Close</span>
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-4 text-sm text-[#EAE0CC]">
          {!diff.hasAnyChange ? (
            <div className="p-5 rounded bg-[#061428] border border-[#C5A059]/30 text-center space-y-2">
              <CheckCircle2 className="w-8 h-8 text-[#52D485] mx-auto" />
              <p className="font-medium text-[#FFF4D6]">
                No pending changes. Live company policy v{currentVersion} is up to date.
              </p>
            </div>
          ) : (
            <>
              {/* External Exposure Warning Banner */}
              {diff.increasesExternalExposure ? (
                <div
                  className="p-4 rounded bg-[#2B1410] border border-[#E5694B]/75 flex items-start gap-3"
                  data-testid="exposure-expansion-warning"
                >
                  <AlertTriangle className="w-5 h-5 text-[#FF886B] shrink-0 mt-0.5" />
                  <div className="text-xs space-y-1">
                    <div className="font-semibold text-[#FFE0D6] text-sm">
                      External data exposure increases under these changes
                    </div>
                    <p className="text-[#F5C7BC] leading-relaxed">
                      One or more features or protected data categories will become eligible for
                      external cloud AI routing or synchronization. Explicit administrator
                      confirmation is required before saving.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="p-3.5 rounded bg-[#082221] border border-[#40C476]/45 flex items-center gap-2.5 text-xs text-[#D4F5E0]">
                  <ShieldCheck className="w-4 h-4 text-[#4AE38A] shrink-0" />
                  <span>
                    These changes maintain or tighten external data privacy boundaries.
                  </span>
                </div>
              )}

              {/* Feature-by-Feature Diff */}
              {diff.affectedFeatures.length > 0 && (
                <div className="rounded bg-[#051226] border border-[#C5A059]/30 overflow-hidden">
                  <div className="px-4 py-2 bg-[#0D213D] border-b border-[#C5A059]/25 text-xs font-semibold text-[#F2DC9F] uppercase tracking-wider">
                    Affected Features ({diff.affectedFeatures.length})
                  </div>
                  <div className="divide-y divide-white/5">
                    {diff.affectedFeatures.map((chg) => (
                      <div key={chg.featureId} className="px-4 py-2.5 text-xs space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-[#FFF4D6]">{chg.displayName}</span>
                          <span className="inline-flex items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded bg-[#122640] text-[#B8C6D6]">
                              {FEATURE_ROUTE_LABELS[chg.beforeRoute]}
                            </span>
                            <ArrowRight className="w-3.5 h-3.5 text-[#DFBE77]" />
                            <span
                              className={`px-2 py-0.5 rounded font-semibold ${
                                chg.increasesExternalExposure
                                  ? "bg-[#4A1F14] text-[#FFA68F] border border-[#E5694B]/50"
                                  : "bg-[#123842] text-[#8CE8FF] border border-[#4FD1FF]/40"
                              }`}
                            >
                              {FEATURE_ROUTE_LABELS[chg.afterRoute]}
                            </span>
                          </span>
                        </div>
                        {chg.dataRuleChanges.length > 0 && (
                          <div className="pl-2 text-[11px] text-[#C4B694] space-y-0.5">
                            {chg.dataRuleChanges.map((d) => (
                              <div key={d.category}>
                                • {d.label}: <span>{d.beforeRule}</span> →{" "}
                                <strong className="text-[#F5E0A6]">{d.afterRule}</strong>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Operational & Cost Impact */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded bg-[#061428] border border-[#C5A059]/25">
                  <div className="text-[#B6A782] uppercase tracking-wider text-[10px]">
                    Queued Background Jobs Affected
                  </div>
                  <div className="font-semibold text-[#FFF4D6] mt-1">
                    {diff.queuedJobsAffectedCount} active/queued step(s) will revalidate live policy
                  </div>
                </div>
                <div className="p-3 rounded bg-[#061428] border border-[#C5A059]/25">
                  <div className="text-[#B6A782] uppercase tracking-wider text-[10px]">
                    Estimated Monthly Cloud Cost Delta
                  </div>
                  <div className="font-semibold text-[#FFF4D6] mt-1">
                    {diff.estimatedMonthlyDeltaCents === 0
                      ? "$0.00 / mo (unchanged)"
                      : `${diff.estimatedMonthlyDeltaCents > 0 ? "+" : "-"}$${(
                          Math.abs(diff.estimatedMonthlyDeltaCents) / 100
                        ).toFixed(2)} / mo (estimated)`}
                  </div>
                </div>
              </div>

              {diff.newlyAuthorizedDestinations.length > 0 && (
                <div className="p-3 rounded bg-[#1E1410] border border-[#DFBE77]/40 text-xs space-y-1">
                  <div className="font-semibold text-[#F7DC94]">Newly Authorized Destinations</div>
                  <ul className="list-disc pl-4 space-y-0.5 text-[#E8D5B0]">
                    {diff.newlyAuthorizedDestinations.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}

              {diff.capabilitiesBecomingUnavailable.length > 0 && (
                <div className="p-3 rounded bg-[#171D2A] border border-[#C5A059]/30 text-xs space-y-1">
                  <div className="font-semibold text-[#F5DF9F]">
                    Capabilities Becoming Paused / Unavailable
                  </div>
                  <ul className="list-disc pl-4 space-y-0.5 text-[#C8D4E4]">
                    {diff.capabilitiesBecomingUnavailable.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Optional Change Audit Note */}
              <div>
                <label className="block text-xs font-medium text-[#D6C7A3] mb-1">
                  Audit change note (optional)
                </label>
                <input
                  type="text"
                  value={changeNote}
                  onChange={(e) => setChangeNote(e.target.value)}
                  placeholder="e.g., Locked IEP comparison to company workstation before parent review"
                  className="w-full px-3 py-2 text-xs rounded bg-[#040E1F] border border-[#C5A059]/40 text-[#F5EAD6] placeholder:text-[#76869E] focus:outline-none focus:border-[#DFBE77]"
                />
              </div>

              {/* Mandatory Confirmation Checkbox for External Exposure Expansion */}
              {needsConfirmation && (
                <label
                  className="flex items-start gap-2.5 p-3 rounded bg-[#2A1610] border border-[#E5694B]/65 cursor-pointer text-xs text-[#FFE5DC]"
                  data-testid="confirm-exposure-checkbox-label"
                >
                  <input
                    type="checkbox"
                    checked={confirmedExpansion}
                    onChange={(e) => setConfirmedExpansion(e.target.checked)}
                    data-testid="confirm-exposure-checkbox"
                    className="mt-0.5 accent-[#DFBE77]"
                  />
                  <span>
                    I confirm as an authorized company administrator that expanding external AI
                    processing or data sharing for <strong>{companyName}</strong> is approved under
                    our organization’s privacy and vendor agreements.
                  </span>
                </label>
              )}
            </>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-3.5 bg-[#000820] border-t border-[#C5A059]/35">
          <button
            type="button"
            onClick={() => {
              onDiscardChanges();
              onClose();
            }}
            className="text-xs text-[#C6B697] hover:text-[#FFF4D6] underline underline-offset-4"
          >
            Discard pending draft
          </button>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="ai-navy-btn px-4 py-2 rounded text-xs font-medium"
            >
              Keep editing
            </button>
            <button
              type="button"
              disabled={!canSave}
              data-testid="modal-confirm-save-policy-btn"
              onClick={() =>
                onConfirmSave({
                  confirmExternalExposureExpansion: confirmedExpansion,
                  changeNote,
                })
              }
              className="ai-brass-btn px-5 py-2 rounded text-sm"
            >
              {isSaving ? "Saving policy..." : "Confirm & Save Policy"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
