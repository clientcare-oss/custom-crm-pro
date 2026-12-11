/**
 * client/src/components/complaint/forms/AddOrReplaceFormModal.tsx
 *
 * Modal supporting two safe workflows:
 * 1. "add" — Add a new State Complaint Form to a state (with title, agency,
 *    separate official webpage & direct download links, and file upload).
 * 2. "replace" — Stage a proposed replacement file on an existing form while
 *    keeping the active copy live until the advocate compares and confirms.
 */

import React, { useEffect, useState } from "react";
import { FileUp, Loader2, Upload, X } from "lucide-react";

interface AddOrReplaceFormModalProps {
  mode: "add" | "replace" | null;
  stateName: string;
  defaultAgency: string;
  defaultWebpageUrl: string | null;
  defaultDownloadUrl: string | null;
  existingFormTitle?: string;
  isSubmitting: boolean;
  onSubmitAdd: (payload: {
    title: string;
    issuingAgency: string;
    officialWebpageUrl: string | null;
    directDownloadUrl: string | null;
    notes: string | null;
    file: { fileName: string; mimeType: string; base64Data: string } | null;
  }) => void;
  onSubmitReplace: (payload: {
    fileName: string;
    mimeType: string;
    base64Data: string;
    notes: string | null;
    officialWebpageUrl: string | null;
    directDownloadUrl: string | null;
  }) => void;
  onClose: () => void;
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      const idx = result.indexOf(",");
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error("Could not read selected file."));
    reader.readAsDataURL(file);
  });
}

export function AddOrReplaceFormModal({
  mode,
  stateName,
  defaultAgency,
  defaultWebpageUrl,
  defaultDownloadUrl,
  existingFormTitle,
  isSubmitting,
  onSubmitAdd,
  onSubmitReplace,
  onClose,
}: AddOrReplaceFormModalProps) {
  const [title, setTitle] = useState("State Complaint Form");
  const [agency, setAgency] = useState(defaultAgency);
  const [webpageUrl, setWebpageUrl] = useState(defaultWebpageUrl || "");
  const [downloadUrl, setDownloadUrl] = useState(defaultDownloadUrl || "");
  const [notes, setNotes] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);

  useEffect(() => {
    if (!mode) return;
    setTitle(mode === "add" ? `${stateName} State Complaint Form` : existingFormTitle || "");
    setAgency(defaultAgency);
    setWebpageUrl(defaultWebpageUrl || "");
    setDownloadUrl(defaultDownloadUrl || "");
    setNotes("");
    setSelectedFile(null);
    setFileError(null);
  }, [mode, stateName, defaultAgency, defaultWebpageUrl, defaultDownloadUrl, existingFormTitle]);

  if (!mode) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFileError(null);

    if (mode === "replace" && !selectedFile) {
      setFileError("Please select the proposed replacement PDF or document file.");
      return;
    }

    try {
      let encoded: { fileName: string; mimeType: string; base64Data: string } | null = null;
      if (selectedFile) {
        const base64Data = await readFileAsBase64(selectedFile);
        encoded = {
          fileName: selectedFile.name,
          mimeType: selectedFile.type || "application/pdf",
          base64Data,
        };
      }

      if (mode === "add") {
        onSubmitAdd({
          title: title.trim() || `${stateName} State Complaint Form`,
          issuingAgency: agency.trim() || defaultAgency,
          officialWebpageUrl: webpageUrl.trim() || null,
          directDownloadUrl: downloadUrl.trim() || null,
          notes: notes.trim() || null,
          file: encoded,
        });
      } else if (encoded) {
        onSubmitReplace({
          ...encoded,
          notes: notes.trim() || null,
          officialWebpageUrl: webpageUrl.trim() || null,
          directDownloadUrl: downloadUrl.trim() || null,
        });
      }
    } catch (err: any) {
      setFileError(err?.message || "Failed to read file.");
    }
  };

  return (
    <div
      className="fixed inset-0 z-[130] bg-[#000616]/90 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={mode === "add" ? `Add form for ${stateName}` : "Upload proposed replacement"}
      data-testid={mode === "add" ? "scf-add-form-modal" : "scf-replace-form-modal"}
    >
      <div className="scf-panel w-full max-w-lg overflow-hidden">
        <div className="flex items-center justify-between gap-2 px-5 py-3.5 border-b border-[#2B466C] bg-[#06162E]">
          <div className="flex items-center gap-2">
            <FileUp className="w-4 h-4 text-[#DFBE77]" />
            <h2 className="font-serif text-lg font-semibold text-[#FFF4D4]">
              {mode === "add"
                ? `Add form — ${stateName}`
                : `Upload replacement — ${existingFormTitle || stateName}`}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="scf-navy-btn p-1.5 rounded-md cursor-pointer"
          >
            <X className="w-4 h-4 text-[#DFBE77]" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-3.5 bg-[#041024]">
          {mode === "replace" && (
            <p className="text-xs text-[#C7D4E6] bg-[#081A36] border border-[#2B466C] rounded-md px-3 py-2">
              This stages a proposed replacement while the current copy remains active. Use the brass <strong className="text-[#FFE394]">Compare copies</strong> pull to review both copies side by side before publishing.
            </p>
          )}

          {mode === "add" && (
            <>
              <div>
                <label className="block text-xs text-[#C4D3E7] mb-1">Form title</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  data-testid="scf-add-title-input"
                  placeholder="e.g., Special Education Formal Complaint Form"
                  className="w-full px-3 py-2 rounded bg-[#020A18] border border-[#2B466C] text-xs sm:text-sm text-[#FFF4D4] focus:outline-none focus:border-[#DFBE77]"
                />
              </div>

              <div>
                <label className="block text-xs text-[#C4D3E7] mb-1">Issuing agency</label>
                <input
                  type="text"
                  required
                  value={agency}
                  onChange={(e) => setAgency(e.target.value)}
                  data-testid="scf-add-agency-input"
                  className="w-full px-3 py-2 rounded bg-[#020A18] border border-[#2B466C] text-xs sm:text-sm text-[#FFF4D4] focus:outline-none focus:border-[#DFBE77]"
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-xs text-[#C4D3E7] mb-1">
              {mode === "add" ? "Saved form file (PDF, image, or document)" : "Proposed replacement file"}
            </label>
            <label className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-md border border-dashed border-[#9A7D48]/70 bg-[#020A18] hover:border-[#DFBE77] cursor-pointer transition-colors">
              <div className="flex items-center gap-2 min-w-0">
                <Upload className="w-4 h-4 text-[#DFBE77] shrink-0" />
                <span className="text-xs text-[#E8E0CC] truncate">
                  {selectedFile
                    ? `${selectedFile.name} (${Math.max(1, Math.round(selectedFile.size / 1024))} KB)`
                    : "Choose PDF or document file…"}
                </span>
              </div>
              <span className="text-[11px] font-semibold text-[#FFE394] shrink-0">
                Browse
              </span>
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,application/pdf,image/*"
                data-testid={mode === "add" ? "scf-add-file-input" : "scf-replace-file-input"}
                onChange={(e) => {
                  setSelectedFile(e.target.files?.[0] ?? null);
                  setFileError(null);
                }}
                className="sr-only"
              />
            </label>
            {fileError && <p className="text-xs text-rose-300 mt-1">{fileError}</p>}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#C4D3E7] mb-1">
                Official complaint webpage
              </label>
              <input
                type="text"
                value={webpageUrl}
                onChange={(e) => setWebpageUrl(e.target.value)}
                data-testid="scf-modal-webpage-input"
                placeholder="https://agency.gov/complaints"
                className="w-full px-2.5 py-1.5 rounded bg-[#020A18] border border-[#2B466C] text-xs text-[#FFF4D4] placeholder:text-[#637B9B] focus:outline-none focus:border-[#DFBE77]"
              />
            </div>

            <div>
              <label className="block text-xs text-[#C4D3E7] mb-1">
                Direct download link (optional)
              </label>
              <input
                type="text"
                value={downloadUrl}
                onChange={(e) => setDownloadUrl(e.target.value)}
                data-testid="scf-modal-download-input"
                placeholder="https://agency.gov/form.pdf"
                className="w-full px-2.5 py-1.5 rounded bg-[#020A18] border border-[#2B466C] text-xs text-[#FFF4D4] placeholder:text-[#637B9B] focus:outline-none focus:border-[#DFBE77]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-[#C4D3E7] mb-1">
              Notes (optional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={
                mode === "replace"
                  ? "e.g., Updated 2026 revision downloaded from SEA webpage"
                  : "e.g., English fillable PDF"
              }
              className="w-full px-2.5 py-1.5 rounded bg-[#020A18] border border-[#2B466C] text-xs text-[#FFF4D4] placeholder:text-[#637B9B] focus:outline-none focus:border-[#DFBE77]"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#1D3558]">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="scf-navy-btn px-4 py-2 rounded-md text-xs font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              data-testid={mode === "add" ? "scf-add-submit-btn" : "scf-replace-submit-btn"}
              className="scf-gold-plate px-4 py-2 rounded-md text-xs font-bold cursor-pointer hover:brightness-105 disabled:opacity-50 inline-flex items-center gap-1.5"
            >
              {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{mode === "add" ? "Save form" : "Stage replacement"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
