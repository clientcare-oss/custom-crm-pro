import { Pencil, RotateCcw, Save, X, Sparkles } from "lucide-react";

export type EditableCompassSectionKey =
  | "currentStatus"
  | "nextStep"
  | "nextMeeting"
  | "whoHasBall"
  | "ideaRiskLevel"
  | "lastUpdated";

interface SectionOption {
  key: EditableCompassSectionKey;
  label: string;
  colorHex: string;
}

interface CompassTextEditorDrawerProps {
  activeSection: EditableCompassSectionKey;
  sections: readonly SectionOption[];
  value: string;
  originalValue: string;
  beamMode: "3oclock" | "5oclock" | "7oclock";
  stageSvgH: number;
  hasScrollbar: boolean;
  isSaving: boolean;
  canPersistToDb: boolean;
  onSelectSection: (key: EditableCompassSectionKey) => void;
  onChangeValue: (nextValue: string) => void;
  onResetSection: () => void;
  onSave: () => void;
  onClose: () => void;
}

const LENGTH_PRESETS: { id: string; label: string; text: string }[] = [
  {
    id: "short",
    label: "Short (3:00)",
    text: "Review draft IEP goals.\n**Waypoint:** Send any final notes before Friday's call.",
  },
  {
    id: "medium",
    label: "Medium (5:00)",
    text: "Prepare for the Annual IEP Review Conference.\n**Advocacy Focus:** Verify Orton-Gillingham reading intervention (4x/week) and measurable quarterly fluency benchmarks are explicitly listed on the service grid.\n**Evaluation & Services:** Cross-check delivered speech-language and occupational therapy logs against required IEP minutes.\n**Waypoint:** Finalize your parent concerns statement ahead of the meeting.",
  },
  {
    id: "long",
    label: "Long (7:00 Wrap)",
    text: "Complete the Pre-IEP Strategy & Documentation Checklist.\n**1. Reading Fluency & Structured Literacy Benchmarks:** Verify that Orton-Gillingham multisensory instruction (4x/week, 45 minutes) is explicitly written into the service delivery grid with baseline oral reading fluency words-correct-per-minute (WCPM) and quarterly mastery checkpoints.\n**2. Accommodations Matrix Lock:** Confirm extended time (1.5x), read-aloud access, graphic organizers, preferential seating, and chunked multi-step directions across both classroom instruction and state assessments.\n**3. Therapy & Service Minutes Audit:** Compare delivered speech-language and occupational therapy logs from August through May against the active IEP service grid to document any missed sessions eligible for compensatory minutes.\n**4. Parent Concerns Statement:** Approve your polished Parent Concerns letter so it is entered verbatim into the official Present Levels (PLAAFP) prior to the meeting.",
  },
  {
    id: "book",
    label: "Book (7:00 + Scroll)",
    text: [
      "Complete the Comprehensive Pre-IEP Advocacy Action Plan.",
      "**Chapter 1 — Reading Fluency & Structured Literacy Benchmarks:** Review every proposed annual reading goal in the draft IEP to verify that Orton-Gillingham multisensory instruction (4x per week, 45 minutes per session) is explicitly written into the service delivery grid rather than buried in general classroom notes. Confirm baseline oral reading fluency words-correct-per-minute (WCPM), decoding accuracy percentiles, and quarterly mastery checkpoints.",
      "**Chapter 2 — Written Expression & Executive Function Supports:** Audit the written expression goals to confirm the district includes measurable targets for paragraph organization, editing mechanics, and independent initiation using visual checklists. Ensure graphic organizers and sentence starters are listed as required daily accommodations across ELA, social studies, and science.",
      "**Chapter 3 — Math Accommodations & Conceptual Mastery:** Verify that extended time (1.5x), chunked problem sets, multiplication reference charts, and step-by-step worked examples are embedded across both daily classroom assignments and district benchmark exams without reducing grade-level rigor.",
      "**Chapter 4 — Independent Educational Evaluation (IEE) at Public Expense:** Finalize and submit the signed written request for an IEE covering psychoeducational processing, speech-language pragmatics, and auditory processing. Track the district's statutory response clock so they either fund the independent evaluator without unnecessary delay or issue formal Prior Written Notice.",
      "**Chapter 5 — Speech-Language & OT Compensatory Minutes Audit:** Compare every delivered therapy session log from August through May against the active IEP service grid. Tally any missed sessions caused by provider vacancies, assemblies, or scheduling conflicts to calculate exact compensatory education hours owed.",
      "**Chapter 6 — Assistive Technology 30-Day Documented Trial:** Request a structured 30-day assistive technology trial pairing text-to-speech (for grade-level informational passages) with speech-to-text drafting tools. Require weekly fidelity data showing how often the tools were offered, used, and whether comprehension and written output improved.",
      "**Chapter 7 — Parent Concerns & Student Vision Statement:** Review and approve your polished Parent Concerns letter so the IEP team enters it verbatim into the official Present Levels of Academic Achievement and Functional Performance (PLAAFP). Highlight your child's strengths, learning profile, home-to-school observations, and non-negotiable priorities.",
      "**Chapter 8 — Prior Written Notice (PWN) Protection Protocol:** Prepare a targeted list of every placement, service-minute, evaluation, and accommodation proposal so that any district refusal or counter-proposal triggers a legally compliant PWN explaining the exact data relied upon and every alternative considered and rejected.",
      "**Chapter 9 — Classroom Observation & Work Sample Portfolio:** Assemble 6 to 8 dated classroom work samples showing the gap between unsupported independent work and scaffolded performance with accommodations. Include standardized reading screening graphs, report card narratives, and teacher email communications in chronological order.",
      "**Chapter 10 — Pre-IEP Strategy Rehearsal with Waypoint:** Join Byron Honea (Lead Special Education Advocate) 48 hours before the conference to walk through our opening statement, finalize talking points for each agenda item, assign note-taking roles, and map out fallback negotiation paths if the district pushes back on service frequency.",
    ].join("\n"),
  },
];

const PERSISTABLE_KEYS = new Set<EditableCompassSectionKey>([
  "currentStatus",
  "nextStep",
  "whoHasBall",
  "ideaRiskLevel",
]);

export default function CompassTextEditorDrawer({
  activeSection,
  sections,
  value,
  originalValue,
  beamMode,
  stageSvgH,
  hasScrollbar,
  isSaving,
  canPersistToDb,
  onSelectSection,
  onChangeValue,
  onResetSection,
  onSave,
  onClose,
}: CompassTextEditorDrawerProps) {
  const activeObj = sections.find((s) => s.key === activeSection) || sections[0];
  const isDirty = value !== originalValue;
  const isPersistable = PERSISTABLE_KEYS.has(activeSection);
  const tierLabel =
    beamMode === "7oclock"
      ? hasScrollbar
        ? "7:00 Extended · Scroll Card"
        : "7:00 Extended Wrap"
      : beamMode === "5oclock"
        ? "5:00 Exit (92px)"
        : "3:00 Exit (83px)";

  return (
    <div
      data-testid="compass-live-text-editor"
      className="mt-3 rounded-xl border border-[#3A2C18] bg-[#05142B]/95 p-4 shadow-[0_10px_28px_rgba(0,0,0,0.85),inset_0_1px_1px_rgba(255,255,255,0.06)] space-y-3"
    >
      {/* Top Bar: Active Wedge + Live Tier Readout + Close */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#3A2C18]/70 pb-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2">
            <Pencil className="h-3.5 w-3.5 text-[#FAD77B]" />
            <span
              className="text-sm font-semibold text-[#FFF4D4]"
              style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
            >
              Live Compass Text Editor
            </span>
          </div>

          <span
            className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold"
            style={{
              borderColor: `${activeObj.colorHex}80`,
              background: "rgba(2, 10, 23, 0.85)",
              color: "#FFF4D4",
            }}
          >
            <span
              className="h-2 w-2 rounded-full"
              style={{
                backgroundColor: activeObj.colorHex,
                boxShadow: `0 0 8px ${activeObj.colorHex}`,
              }}
            />
            {activeObj.label}
          </span>

          <span className="rounded-md border border-[#3A2C18] bg-[#020A17]/90 px-2 py-0.5 text-[11px] font-mono text-[#FFE394]">
            {tierLabel}
          </span>
          <span className="rounded-md border border-[#3A2C18]/70 bg-[#020A17]/80 px-2 py-0.5 text-[11px] font-mono text-[#C6B697]">
            1160 × {stageSvgH} · {value.length} chars
          </span>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1 rounded-lg border border-[#3A2C18] bg-[#020A17] px-2.5 py-1 text-xs font-medium text-[#D8C7A5] hover:border-[#C5A059]/60 hover:text-[#FFF4D4] transition-colors cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
          Done
        </button>
      </div>

      {/* Section Switcher + Quick Length Presets */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {sections.map((sec) => {
            const selected = sec.key === activeSection;
            return (
              <button
                key={sec.key}
                type="button"
                onClick={() => onSelectSection(sec.key)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-all cursor-pointer border ${
                  selected
                    ? "bg-gradient-to-r from-[#DFBE77] via-[#C5A059] to-[#9E7D3B] text-[#07162B] font-bold border-[#FFE394]/50 shadow-sm"
                    : "border-[#3A2C18] bg-[#020A17] text-[#D8C7A5] hover:border-[#C5A059]/50 hover:text-[#FFF4D4]"
                }`}
              >
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: selected ? "#07162B" : sec.colorHex }}
                />
                {sec.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-[11px] text-[#A69371] mr-0.5">
            <Sparkles className="h-3 w-3 text-[#C5A059]" />
            Test length:
          </span>
          {LENGTH_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => onChangeValue(preset.text)}
              className="rounded-md border border-[#3A2C18] bg-[#020A17] px-2 py-1 text-[11px] font-medium text-[#E7D8B6] hover:border-[#C5A059]/60 hover:bg-[#0B2040] hover:text-[#FFF4D4] transition-colors cursor-pointer"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      {/* Live Textarea */}
      <textarea
        data-testid="compass-live-textarea"
        value={value}
        onChange={(e) => onChangeValue(e.target.value)}
        rows={6}
        placeholder="Line 1 is the serif headline. Add new lines for paragraphs and wrap **bold** words in double asterisks..."
        className="w-full rounded-lg border border-[#3A2C18] bg-[#020A17]/90 px-3.5 py-2.5 text-sm leading-relaxed text-[#F8F3E6] placeholder:text-[#7D8AA3] focus:border-[#C5A059] focus:outline-none focus:ring-1 focus:ring-[#C5A059]/50 resize-y"
      />

      {/* Footer Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <p className="text-[11px] text-[#A69371] m-0">
          {isPersistable
            ? "Line 1 becomes the serif headline. Type or paste to watch 3:00 → 5:00 → 7:00 react live above."
            : "Live preview mode — this wedge normally auto-syncs from case dates & appointments."}
        </p>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onResetSection}
            disabled={!isDirty}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#3A2C18] bg-[#020A17] px-3 py-1.5 text-xs font-medium text-[#D8C7A5] hover:border-[#C5A059]/60 hover:text-[#FFF4D4] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>

          {isPersistable && canPersistToDb && (
            <button
              type="button"
              onClick={onSave}
              disabled={isSaving || !isDirty}
              className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#DFBE77] via-[#C5A059] to-[#9E7D3B] px-3.5 py-1.5 text-xs font-bold text-[#07162B] border border-[#FFE394]/50 shadow-[0_3px_10px_rgba(0,0,0,0.65)] hover:brightness-105 disabled:opacity-45 disabled:cursor-not-allowed transition-all cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" />
              {isSaving ? "Saving..." : "Save to Case"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
