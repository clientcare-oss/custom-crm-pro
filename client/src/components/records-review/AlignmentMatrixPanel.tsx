import React from "react";
import {
  BookOpen,
  Brain,
  ClipboardCheck,
  Headphones,
  Link2,
  MessageSquare,
  Pencil,
  Settings,
  Target,
  TrendingUp,
  Users,
} from "lucide-react";
import {
  ALIGNMENT_PILLARS,
  computeOverallAlignment,
  mapAlignmentStatusToLamp,
  type AlignmentNeedRow,
  type AlignmentPillarKey,
} from "./alignmentData";

const LAMP_V = "20261208-unified4k";

export function renderNeedIcon(
  key: AlignmentNeedRow["iconKey"],
  cls = "w-[1.25cqw] h-[1.25cqw] text-[#2A1906] shrink-0"
) {
  switch (key) {
    case "reading":
      return <BookOpen className={cls} />;
    case "writing":
      return <Pencil className={cls} />;
    case "emotional":
      return <Brain className={cls} />;
    case "sensory":
      return <Headphones className={cls} />;
    case "speech":
      return <MessageSquare className={cls} />;
    default:
      return <ClipboardCheck className={cls} />;
  }
}

function renderPillarIcon(key: AlignmentPillarKey, isSelected: boolean) {
  const cls = `w-[1.15cqw] h-[1.15cqw] shrink-0 ${
    isSelected ? "text-[#1A1004]" : "text-[#F0D182]"
  }`;
  switch (key) {
    case "presentLevels":
      return <ClipboardCheck className={cls} />;
    case "goals":
      return <Target className={cls} />;
    case "services":
      return <Users className={cls} />;
    case "accommodations":
      return <Settings className={cls} />;
    case "progressData":
      return <TrendingUp className={cls} />;
  }
}

interface AlignmentMatrixPanelProps {
  style: React.CSSProperties;
  needs: AlignmentNeedRow[];
  selectedNeedId: string;
  selectedPillar: AlignmentPillarKey;
  onSelectNeed: (id: string) => void;
  onSelectPillar: (pillar: AlignmentPillarKey) => void;
  onCycleCell: (needId: string, pillar: AlignmentPillarKey) => void;
}

/**
 * Interactive 6-column electric-blue conduit Alignment Matrix for PG-056-S06.
 * Click any Fresnel lamp cell to cycle Addressed -> Partial -> Not Addressed -> N/A
 * and dynamically recompute Overall Alignment + live Alignment Score gauge.
 */
export function AlignmentMatrixPanel({
  style,
  needs,
  selectedNeedId,
  selectedPillar,
  onSelectNeed,
  onSelectPillar,
  onCycleCell,
}: AlignmentMatrixPanelProps) {
  return (
    <section
      style={style}
      className="absolute z-20 flex flex-col overflow-hidden p-[0.35cqw] gap-[0.28cqw]"
    >
      {/* Matrix Header Row */}
      <div className="grid grid-cols-[1.55fr_repeat(6,1fr)] gap-[0.22cqw] shrink-0">
        <div className="rounded-[4px] bg-[#06152B]/90 border border-[#C5A059]/55 flex items-center justify-center px-[0.3cqw] py-[0.3cqw]">
          <span className="wp-rre-serif font-extrabold text-[clamp(10.5px,0.88cqw,16.5px)] tracking-[0.04em] text-[#FFE598] text-center">
            STUDENT NEED
          </span>
        </div>

        {ALIGNMENT_PILLARS.map((pillar) => {
          const isAct = selectedPillar === pillar.key;
          return (
            <button
              key={pillar.key}
              type="button"
              onClick={() => onSelectPillar(pillar.key)}
              className={`rounded-[4px] px-[0.2cqw] py-[0.24cqw] flex flex-col items-center justify-center gap-[0.14cqw] text-center cursor-pointer transition-all ${
                isAct
                  ? "wp-rre-s02-plaque text-[#1A1004]"
                  : "bg-[#06152B]/90 border border-[#C5A059]/55 text-[#EFE6D2] hover:border-[#FFE394]"
              }`}
            >
              {renderPillarIcon(pillar.key, isAct)}
              <span className="wp-rre-serif font-bold text-[clamp(9px,0.72cqw,13.5px)] leading-[1.06]">
                {pillar.shortLabel}
              </span>
            </button>
          );
        })}

        <div className="rounded-[4px] bg-[#06152B]/90 border border-[#C5A059]/55 px-[0.2cqw] py-[0.24cqw] flex flex-col items-center justify-center gap-[0.14cqw] text-center">
          <Link2 className="w-[1.12cqw] h-[1.12cqw] text-[#F0D182] shrink-0" />
          <span className="wp-rre-serif font-bold text-[clamp(9px,0.72cqw,13.5px)] leading-[1.06] text-[#EFE6D2]">
            Overall Alignment
          </span>
        </div>
      </div>

      {/* Matrix Rows Connected by Glowing Cyan-Blue Electric Conduit Tubes */}
      <div className="wp-rre-dark-scroll flex-1 overflow-y-auto flex flex-col justify-between gap-[0.26cqw] pr-[0.12cqw]">
        {needs.map((row) => {
          const isRowSelected = row.id === selectedNeedId;
          const overallStatus = computeOverallAlignment(row.pillars);
          const overallLamp = mapAlignmentStatusToLamp(overallStatus);

          return (
            <div
              key={row.id}
              className={`relative flex-1 min-h-[3.2cqw] grid grid-cols-[1.55fr_repeat(6,1fr)] gap-[0.22cqw] items-center rounded-[5px] p-[0.18cqw] transition-all ${
                isRowSelected
                  ? "bg-[#241908]/85 ring-1 ring-[#FFE394]/85"
                  : "bg-[#151008]/65 hover:bg-[#1E160A]/80"
              }`}
            >
              {/* Luminous Electric-Blue Conduit Bar Spanning Behind All 6 Lamps */}
              <div
                aria-hidden="true"
                style={{ left: "21.5%", right: "5.2%" }}
                className="wp-rre-s06-conduit pointer-events-none absolute top-1/2 -translate-y-1/2 h-[0.38cqw] rounded-full z-0"
              />

              {/* Left Need Nameplate */}
              <button
                type="button"
                onClick={() => onSelectNeed(row.id)}
                className={`relative z-10 h-full rounded-[4px] px-[0.42cqw] flex items-center gap-[0.34cqw] text-left cursor-pointer transition-all ${
                  isRowSelected ? "wp-rre-s03-reg-row-active" : "wp-rre-s03-reg-row"
                }`}
              >
                {renderNeedIcon(row.iconKey, "w-[1.3cqw] h-[1.3cqw] text-[#2A1906] shrink-0")}
                <span className="wp-rre-serif font-extrabold text-[clamp(10.5px,0.86cqw,16px)] text-[#1A1004] leading-[1.12] line-clamp-2">
                  {row.label}
                </span>
              </button>

              {/* 5 Interactive Pillar Fresnel Pilot Lamps */}
              {ALIGNMENT_PILLARS.map((pillar) => {
                const st = row.pillars[pillar.key];
                const lamp = mapAlignmentStatusToLamp(st);
                const isColSelected = selectedPillar === pillar.key;
                return (
                  <button
                    key={pillar.key}
                    type="button"
                    onClick={() => {
                      onSelectNeed(row.id);
                      onSelectPillar(pillar.key);
                      onCycleCell(row.id, pillar.key);
                    }}
                    title={`${row.label} · ${pillar.label}: ${st.replace("_", " ")} (click to cycle)`}
                    className={`relative z-10 h-full rounded-[4px] flex items-center justify-center cursor-pointer transition-transform hover:scale-105 active:scale-95 ${
                      isColSelected ? "bg-[#FFE394]/10 border border-[#DFBE77]/40" : "border border-[#5A401B]/45"
                    }`}
                  >
                    <img
                      src={`/assets/records-review/lamps/lamp-${lamp}.png?v=${LAMP_V}`}
                      alt={`${pillar.label} ${st}`}
                      draggable={false}
                      className={`wp-rre-lamp wp-rre-lamp-${lamp} w-[2.35cqw] h-[2.35cqw]`}
                    />
                  </button>
                );
              })}

              {/* 6th Column: Auto-Computed Overall Alignment Fresnel Pilot Lamp */}
              <button
                type="button"
                onClick={() => onSelectNeed(row.id)}
                title={`${row.label} Overall Alignment: ${overallStatus.replace("_", " ")} (auto-computed)`}
                className="relative z-10 h-full rounded-[4px] border border-[#C5A059]/45 bg-[#09192F]/45 flex items-center justify-center cursor-pointer"
              >
                <img
                  src={`/assets/records-review/lamps/lamp-${overallLamp}.png?v=${LAMP_V}`}
                  alt={`Overall ${overallStatus}`}
                  draggable={false}
                  className={`wp-rre-lamp wp-rre-lamp-${overallLamp} w-[2.45cqw] h-[2.45cqw]`}
                />
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
