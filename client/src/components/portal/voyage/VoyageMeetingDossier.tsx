import React, { useState } from "react";
import {
  CheckCircle2,
  ClipboardList,
  Download,
  Play,
  Search,
  Sparkles,
  UserCheck,
} from "lucide-react";
import type { VoyageRecording } from "./voyageLogTypes";

interface VoyageMeetingDossierProps {
  recording: VoyageRecording;
  onJumpToTime: (seconds: number) => void;
  onDownloadTranscript: () => void;
}

/**
 * Below-the-Fold Quiet Admiralty Meeting Dossier (PG-023-VOY)
 * Preserves full searchable transcript, highlights, action items, advocate notes,
 * and transcript download strictly beneath the clean first-view cinema stage.
 */
export function VoyageMeetingDossier({
  recording,
  onJumpToTime,
  onDownloadTranscript,
}: VoyageMeetingDossierProps) {
  const [activeTab, setActiveTab] = useState<"transcript" | "notes">("transcript");
  const [transcriptQuery, setTranscriptQuery] = useState("");

  const filteredTranscript = recording.transcript.filter((row) =>
    transcriptQuery.trim()
      ? row.text.toLowerCase().includes(transcriptQuery.trim().toLowerCase()) ||
        (row.speaker || "").toLowerCase().includes(transcriptQuery.trim().toLowerCase())
      : true
  );

  return (
    <section
      aria-label="Meeting notes and transcript"
      data-testid="voyage-meeting-dossier"
      className="adm-voyage-dossier space-y-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif text-lg sm:text-xl font-semibold text-[#FAF4E4]">
            Meeting Dossier &amp; Transcript
          </h2>
          <p className="text-xs sm:text-sm text-[#9FB7D4] mt-0.5">
            {recording.title} &middot; {recording.date}
          </p>
        </div>

        <button
          type="button"
          onClick={onDownloadTranscript}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold border border-[#C5A059]/45 bg-[#081A33]/90 text-[#F4E6C3] hover:border-[#FFE394]/75 hover:bg-[#0E274A] transition-colors cursor-pointer"
        >
          <Download className="w-3.5 h-3.5 text-[#DFBE77]" />
          <span>Download Transcript</span>
        </button>
      </div>

      {/* Highlights & Action Items */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="adm-voyage-dossier-card p-5 space-y-3">
          <h3 className="text-sm font-serif font-semibold text-[#FAF4E4] flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#DFBE77]" />
            <span>Key Highlights</span>
          </h3>
          <ul className="space-y-2.5">
            {recording.highlights.map((item, idx) => (
              <li
                key={idx}
                className="text-xs sm:text-[13px] text-[#C8D7E8] flex items-start gap-2.5 leading-relaxed"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-[#DFBE77] shrink-0 mt-0.5" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="adm-voyage-dossier-card p-5 space-y-3">
          <h3 className="text-sm font-serif font-semibold text-[#FAF4E4] flex items-center gap-2">
            <ClipboardList className="w-4 h-4 text-[#DFBE77]" />
            <span>Follow-Up Action Items</span>
          </h3>
          <ul className="space-y-2.5">
            {recording.actionItems.map((item, idx) => (
              <li
                key={idx}
                className="text-xs sm:text-[13px] text-[#C8D7E8] flex items-start gap-2.5 leading-relaxed"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-[#DFBE77] shrink-0 mt-1.5" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Transcript & Advocate Review Notes */}
      <div className="adm-voyage-dossier-card overflow-hidden">
        <div className="flex items-center justify-between border-b border-white/10 px-5 pt-3">
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => setActiveTab("transcript")}
              className={`pb-3 text-xs sm:text-sm font-medium border-b-2 transition-colors cursor-pointer ${
                activeTab === "transcript"
                  ? "border-[#DFBE77] text-[#FAF4E4]"
                  : "border-transparent text-[#9FB7D4] hover:text-[#DFECFA]"
              }`}
            >
              Searchable Transcript
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("notes")}
              className={`pb-3 text-xs sm:text-sm font-medium border-b-2 transition-colors cursor-pointer ${
                activeTab === "notes"
                  ? "border-[#DFBE77] text-[#FAF4E4]"
                  : "border-transparent text-[#9FB7D4] hover:text-[#DFECFA]"
              }`}
            >
              Advocate Notes
            </button>
          </div>
        </div>

        <div className="p-5">
          {activeTab === "transcript" ? (
            <div className="space-y-4">
              <div className="relative max-w-md">
                <Search className="w-4 h-4 text-[#93AECB] absolute left-0 top-2.5" />
                <input
                  type="text"
                  value={transcriptQuery}
                  onChange={(e) => setTranscriptQuery(e.target.value)}
                  placeholder="Search this transcript..."
                  className="w-full bg-transparent border-b border-white/25 focus:border-[#DFBE77] pl-6 pb-2 pt-1.5 text-sm text-[#FAF4E4] placeholder:text-[#8CA6C5] outline-none transition-colors"
                />
              </div>

              <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
                {filteredTranscript.map((row, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => onJumpToTime(row.seconds)}
                    className="w-full text-left flex items-start justify-between gap-4 p-3 rounded-xl bg-[#041022]/65 hover:bg-[#0D2445]/75 border border-white/5 hover:border-[#DFBE77]/35 transition-colors group cursor-pointer"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <span className="text-xs font-mono font-semibold text-[#DFBE77] shrink-0 pt-0.5">
                        {row.time}
                      </span>
                      <p className="text-xs sm:text-[13px] text-[#DCE6F3] leading-relaxed">
                        {row.speaker && (
                          <span className="text-[#9AB5D4] font-semibold mr-1.5">
                            {row.speaker}:
                          </span>
                        )}
                        {row.text}
                      </p>
                    </div>
                    <span className="p-1.5 rounded-full bg-[#DFBE77]/15 text-[#F4D993] opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                      <Play className="w-3 h-3 fill-current" />
                    </span>
                  </button>
                ))}

                {filteredTranscript.length === 0 && (
                  <p className="text-xs text-[#9AB5D4] text-center py-6">
                    No transcript lines match &ldquo;{transcriptQuery}&rdquo;.
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-sm font-serif font-semibold text-[#FAF4E4]">
                <UserCheck className="w-4 h-4 text-[#DFBE77]" />
                <span>Lead Special Education Advocate Review Notes</span>
              </div>
              <p className="text-xs sm:text-sm text-[#C8D7E8] leading-relaxed whitespace-pre-wrap">
                {recording.notes}
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
