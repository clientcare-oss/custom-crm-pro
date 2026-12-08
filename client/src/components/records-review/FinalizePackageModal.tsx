import React, { useState } from "react";
import { CheckCircle2, Compass, Eye, FileText, Printer, Shield, X } from "lucide-react";
import {
  RELEASE_CONTROL_DEFS,
  type CompiledReviewPackageSummary,
  type Step9FinalizeState,
} from "./finalizeData";

interface FinalizePackageModalProps {
  open: boolean;
  onClose: () => void;
  summary: CompiledReviewPackageSummary;
  finalizeState: Step9FinalizeState;
  studentSchool: string;
  studentDistrict: string;
  studentGrade: string;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Admiralty Preview & Print Modal for the compiled Comprehensive Records Review Package.
 * Triggered by clicking the 3D leather "WAYPOINT RECORDS REVIEW" portfolio book or Deliverables preview.
 */
export function FinalizePackageModal({
  open,
  onClose,
  summary,
  finalizeState,
  studentSchool,
  studentDistrict,
  studentGrade,
}: FinalizePackageModalProps) {
  const [viewMode, setViewMode] = useState<"advocate" | "parent_presentation">("advocate");
  if (!open) return null;

  const isParentMode = viewMode === "parent_presentation";
  const includedDeliverables = finalizeState.deliverables.filter((d) => d.included);
  const activeRoutes = RELEASE_CONTROL_DEFS.filter((r) => finalizeState.releases[r.id]);
  const sanitizeParentText = (s: string) =>
    String(s || "")
      .replace(/\b(AI[- ]generated|AI[- ]prepared|LLM|human[- ]verified|automated\s+pipeline|local\s+worker|QA\s+exception)\b/gi, "")
      .replace(/\s{2,}/g, " ")
      .trim();

  const handlePrintPdf = () => {
    const win = window.open("", "_blank", "noopener,noreferrer,width=920,height=760");
    if (!win) {
      window.print();
      return;
    }

    const deliverablesHtml = includedDeliverables
      .map((d) => `<li>${escapeHtml(d.label)}</li>`)
      .join("");
    const routesHtml = activeRoutes
      .map((r) => `<li><strong>${escapeHtml(r.title)}</strong> ${escapeHtml(r.subtitle)}</li>`)
      .join("");
    const findingsHtml =
      summary.topFindings.length > 0
        ? summary.topFindings
            .map(
              (f) =>
                `<div class="finding"><div><strong>${escapeHtml(f.code)} · ${escapeHtml(f.title)}</strong></div><p>${escapeHtml(f.recommendation)}</p></div>`
            )
            .join("")
        : `<p>No discrete findings logged yet.</p>`;

    win.document.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Waypoint Records Review — ${escapeHtml(summary.studentName)} (${escapeHtml(finalizeState.reviewId)})</title>
  <style>
    body { font-family: Georgia, "Times New Roman", serif; color: #16120c; margin: 36px; line-height: 1.45; }
    .hdr { border-bottom: 2px solid #9e7d3b; padding-bottom: 12px; margin-bottom: 18px; display: flex; justify-content: space-between; align-items: baseline; }
    .hdr h1 { margin: 0; font-size: 22px; color: #07162b; }
    .meta { font-family: Arial, sans-serif; font-size: 12px; color: #4a3a22; }
    .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 18px; font-family: Arial, sans-serif; }
    .stat { border: 1px solid #cbb488; background: #faf5e8; border-radius: 6px; padding: 8px 10px; }
    .stat .lbl { font-size: 11px; text-transform: uppercase; color: #5f4a28; }
    .stat .val { font-size: 16px; font-weight: 700; color: #07162b; margin-top: 2px; }
    h2 { font-size: 15px; color: #07162b; border-bottom: 1px solid #d9c7a3; padding-bottom: 4px; margin-top: 18px; }
    ul { margin: 6px 0 12px 20px; font-family: Arial, sans-serif; font-size: 13px; }
    .finding { border-left: 3px solid #9e7d3b; padding: 4px 10px; margin: 8px 0; font-family: Arial, sans-serif; font-size: 13px; }
    .finding p { margin: 4px 0 0; color: #30261a; }
    .foot { margin-top: 26px; padding-top: 10px; border-top: 1px solid #cbb488; font-family: Arial, sans-serif; font-size: 11px; color: #5a4829; }
  </style>
</head>
<body>
  <div class="hdr">
    <div>
      <h1>Waypoint Advocates — Comprehensive Records Review</h1>
      <div class="meta">Student: <strong>${escapeHtml(summary.studentName)}</strong> · Grade ${escapeHtml(studentGrade)} · ${escapeHtml(studentSchool)} (${escapeHtml(studentDistrict)})</div>
    </div>
    <div class="meta"><strong>Review ID:</strong> ${escapeHtml(finalizeState.reviewId)}</div>
  </div>
  <div class="grid">
    <div class="stat"><div class="lbl">Vault Records</div><div class="val">${summary.totalVaultDocs}</div></div>
    <div class="stat"><div class="lbl">Parent Concerns</div><div class="val">${summary.concernsCount}</div></div>
    <div class="stat"><div class="lbl">Alignment Score</div><div class="val">${summary.alignmentScorePct !== null ? `${summary.alignmentScorePct}%` : "Pending"}</div></div>
    <div class="stat"><div class="lbl">Verified Findings</div><div class="val">${summary.findingsCount}${summary.urgentFindingsCount > 0 ? ` (${summary.urgentFindingsCount} Urgent)` : ""}</div></div>
  </div>
  <h2>Included Deliverables (${includedDeliverables.length})</h2>
  <ul>${deliverablesHtml}</ul>
  <h2>Key Findings &amp; Advocacy Recommendations</h2>
  ${findingsHtml}
  <h2>Release &amp; Dispatch Destinations (${activeRoutes.length})</h2>
  <ul>${routesHtml}</ul>
  <div class="foot">
    Approved By: ${escapeHtml(summary.approvedByName || "Pending Advocate Sign-Off")} · Status: ${finalizeState.finalized ? "Finalized & Released" : "Ready for Final Release"} · Waypoint Advocates
  </div>
  <script>window.onload = function(){ window.print(); };</script>
</body>
</html>`);
    win.document.close();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Comprehensive Records Review Package Preview"
    >
      <div className="w-full max-w-3xl max-h-[86vh] flex flex-col rounded-xl bg-[#05142B] border border-[#C5A059]/75 shadow-[0_24px_64px_rgba(0,0,0,0.9)] text-[#FFF4D4] overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 bg-[#07162B] border-b border-[#3A2C18]">
          <div className="flex items-center gap-2.5 min-w-0">
            <Compass className="w-5 h-5 text-[#FFE394] shrink-0" />
            <div className="min-w-0">
              <h2 className="wp-rre-serif font-bold text-lg text-[#FFF4D4] truncate">
                Waypoint Records Review Package — {summary.studentName}
              </h2>
              <p className="text-xs text-[#C6B697]">
                Review ID: <span className="font-mono text-[#FFE394]">{finalizeState.reviewId}</span> ·{" "}
                {studentGrade} · {studentSchool} ({studentDistrict})
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                setViewMode((m) => (m === "advocate" ? "parent_presentation" : "advocate"))
              }
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-bold cursor-pointer transition-colors ${
                isParentMode
                  ? "border-emerald-400/60 bg-emerald-950/80 text-emerald-200"
                  : "border-[#C5A059]/60 bg-[#020A17] text-[#FFE394] hover:bg-[#0D2547]"
              }`}
            >
              {isParentMode ? <Shield className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              {isParentMode ? "Exit Parent Presentation" : "Parent Presentation Mode"}
            </button>
            <button
              type="button"
              onClick={handlePrintPdf}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-gradient-to-r from-[#DFBE77] via-[#C5A059] to-[#9E7D3B] text-[#07162B] text-xs font-bold cursor-pointer hover:brightness-110"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / Save PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close package preview"
              className="p-1.5 rounded-md border border-[#3A2C18] bg-[#020A17] text-[#D8C7A5] hover:text-[#FFF4D4] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {isParentMode ? (
            <div className="space-y-4">
              <div className="rounded-lg bg-emerald-950/35 border border-emerald-500/40 p-4 space-y-1">
                <div className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                  Blueprint Call Discussion Guide · {summary.studentName}
                </div>
                <p className="text-sm text-[#EADBB9]">
                  Below are proposed discussion topics and recommendations prepared for our upcoming conversation. Items remain <strong>Proposed Recommendations</strong> until reviewed and confirmed together as <strong>Agreed Decisions</strong>.
                </p>
              </div>

              <div className="rounded-lg bg-[#020A17]/80 border border-[#3A2C18] p-4 space-y-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#FFE394]">
                  Proposed Recommendations for Discussion ({summary.topFindings.length})
                </h3>
                {summary.topFindings.length === 0 ? (
                  <p className="text-sm text-[#C6B697]">
                    Discussion topics are being prepared from {summary.studentName}&apos;s school records.
                  </p>
                ) : (
                  summary.topFindings.map((f, idx) => (
                    <div
                      key={f.code}
                      className="rounded-md bg-[#05142B] border border-[#3A2C18]/80 px-3.5 py-2.5 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-[#FFF4D4]">
                          {idx + 1}. {sanitizeParentText(f.title)}
                        </span>
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded border border-amber-400/50 bg-amber-950/50 text-amber-200 shrink-0">
                          Proposed Recommendation
                        </span>
                      </div>
                      <p className="text-xs text-[#D8C7A5]">
                        {sanitizeParentText(f.recommendation)}
                      </p>
                    </div>
                  ))
                )}
              </div>

              <div className="rounded-lg bg-[#020A17]/80 border border-emerald-500/35 p-4 space-y-1.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                  Agreed Decisions (Confirmed Together)
                </h3>
                <p className="text-xs text-[#C6B697]">
                  {finalizeState.finalized
                    ? "Confirmed family priorities from this finalized review are recorded in your Blueprint plan."
                    : "No decisions have been finalized yet — we will confirm which recommendations to include during our Blueprint Call."}
                </p>
              </div>
            </div>
          ) : (
            <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-lg bg-[#020A17]/85 border border-[#3A2C18] p-3">
              <div className="text-[11px] uppercase tracking-wider text-[#A69371]">Vault Records</div>
              <div className="wp-rre-serif text-xl font-bold text-[#FFE394] mt-0.5">
                {summary.totalVaultDocs}
              </div>
            </div>
            <div className="rounded-lg bg-[#020A17]/85 border border-[#3A2C18] p-3">
              <div className="text-[11px] uppercase tracking-wider text-[#A69371]">Parent Concerns</div>
              <div className="wp-rre-serif text-xl font-bold text-[#FFE394] mt-0.5">
                {summary.concernsCount}
              </div>
            </div>
            <div className="rounded-lg bg-[#020A17]/85 border border-[#3A2C18] p-3">
              <div className="text-[11px] uppercase tracking-wider text-[#A69371]">Alignment Score</div>
              <div className="wp-rre-serif text-xl font-bold text-[#FFE394] mt-0.5">
                {summary.alignmentScorePct !== null ? `${summary.alignmentScorePct}%` : "Pending"}
              </div>
            </div>
            <div className="rounded-lg bg-[#020A17]/85 border border-[#3A2C18] p-3">
              <div className="text-[11px] uppercase tracking-wider text-[#A69371]">Findings</div>
              <div className="wp-rre-serif text-xl font-bold text-[#FFE394] mt-0.5">
                {summary.findingsCount}
                {summary.urgentFindingsCount > 0 ? (
                  <span className="text-xs font-sans font-semibold text-amber-300 ml-1.5">
                    ({summary.urgentFindingsCount} Urgent)
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div className="rounded-lg bg-[#020A17]/80 border border-[#3A2C18] p-3.5 space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#FFE394] flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5" />
                Included Deliverables ({includedDeliverables.length} / {finalizeState.deliverables.length})
              </h3>
              <ul className="space-y-1.5 text-sm text-[#EADBB9]">
                {includedDeliverables.map((d) => (
                  <li key={d.id} className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>{d.label}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-lg bg-[#020A17]/80 border border-[#3A2C18] p-3.5 space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#FFE394]">
                Active Release &amp; Dispatch Routes ({activeRoutes.length} / {RELEASE_CONTROL_DEFS.length})
              </h3>
              <ul className="space-y-1.5 text-sm text-[#EADBB9]">
                {activeRoutes.map((r) => (
                  <li key={r.id} className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>
                      <strong className="text-[#FFF4D4]">{r.title}</strong>{" "}
                      <span className="text-[#C6B697] text-xs">{r.subtitle}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="rounded-lg bg-[#020A17]/80 border border-[#3A2C18] p-3.5 space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#FFE394]">
              Compiled Findings &amp; Advocacy Recommendations
            </h3>
            {summary.topFindings.length === 0 ? (
              <p className="text-sm text-[#C6B697]">
                No findings recorded yet in Step 07. You can still release the package or return to Step 07 to add findings.
              </p>
            ) : (
              <div className="space-y-2">
                {summary.topFindings.map((f) => (
                  <div
                    key={f.code}
                    className="rounded-md bg-[#05142B] border border-[#3A2C18]/80 px-3 py-2"
                  >
                    <div className="text-sm font-semibold text-[#FFF4D4]">
                      <span className="font-mono text-[#FFE394] mr-1.5">{f.code}</span>
                      {f.title}
                    </div>
                    <p className="text-xs text-[#C6B697] mt-0.5">{f.recommendation}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
