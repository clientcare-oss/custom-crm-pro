/**
 * client/src/components/automations/workshop/testing/WorkshopTestConveyorView.tsx
 *
 * Phase 3 — IMAGE 1: Conveyor Testing Experience (`media_1797046583750_7220a03a.jpg`).
 * Subscribes strictly to the single authoritative `SimulationSessionState`:
 *  - 5 hooded brass task lamps overhead + warm spotlight onto active station
 *  - Brushed-brass mounted station sign plaques on vertical stanchions
 *  - Physical navy shipping parcel with brass straps & TEST tag (`test-parcel.png`)
 *  - Mechanical brass decision diamond & pivoting gear switch pointing to active branch
 *  - Cool-blue illuminated execution pathway along active rollers
 *  - Unselected branches visible but subdued
 *  - Maintenance warning flag on failed station / Green jeweled QC pilot on passed completion
 */

import React, { useEffect, useRef } from "react";
import { AlertTriangle, CheckCircle2, Flag } from "lucide-react";
import type { SimulationSessionState } from "@shared/automationSimulationEngine";
import type { WorkshopBranch, WorkshopStation } from "@shared/automationWorkshopGraph";
import {
  BranchSignPlaque,
  BrassFlowArrow,
  DecisionGateAssembly,
  JeweledPilotLight,
  ParcelIcon,
} from "../../factory-floor/FactoryHardwarePrimitives";

export interface WorkshopTestConveyorViewProps {
  session: SimulationSessionState;
  onInspectStation: (stationId: string) => void;
}

function ConveyorStationMount({
  station,
  session,
  isSubdued,
  onInspectStation,
}: {
  station: WorkshopStation;
  session: SimulationSessionState;
  isSubdued: boolean;
  onInspectStation: (stationId: string) => void;
}) {
  const isCurrent = session.currentStationId === station.id;
  const isVisited = session.visitedStationIds.includes(station.id);
  const isFailed = session.status === "failed" && session.failure?.stationId === station.id;
  const isPassedTerminal = session.status === "passed" && isCurrent;
  const isTrigger = station.kind === "trigger";

  return (
    <div
      className="relative flex flex-col items-center shrink-0"
      data-test-conveyor-station={station.id}
      data-test-station-active={isCurrent ? "true" : "false"}
    >
      {/* Warm Overhead Spotlight Cone onto Current Active Station */}
      {isCurrent && !session.skipAnimations && (
        <div className="awt-active-spotlight" aria-hidden="true" />
      )}

      {/* Maintenance Warning Flag on Failure (Section 13) */}
      {isFailed && (
        <div
          className="absolute -top-9 right-1 z-20 flex items-center gap-1 px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-extrabold shadow-lg border border-rose-200"
          data-test-maintenance-flag="true"
        >
          <Flag className="w-3 h-3" />
          <span>FAILED</span>
        </div>
      )}

      {/* Green Jeweled Quality Control Pilot Light on Successful Completion (Section 14) */}
      {isPassedTerminal && (
        <div
          className="absolute -top-10 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#092418]/95 border border-emerald-400/80 shadow-lg"
          data-test-qc-passed="true"
        >
          <JeweledPilotLight color="green" size={16} />
          <span className="text-[10px] font-extrabold tracking-wider text-emerald-200 uppercase whitespace-nowrap">
            QC Passed
          </span>
        </div>
      )}

      {/* Brushed-Brass Station Sign Plaque */}
      <button
        type="button"
        onClick={() => onInspectStation(station.id)}
        className={`awt-station-plaque relative z-10 ${
          isFailed
            ? "is-failed"
            : isPassedTerminal
              ? "is-passed"
              : isCurrent
                ? "is-active"
                : isSubdued
                  ? "is-subdued"
                  : ""
        }`}
        title={`Inspect "${station.name}"`}
      >
        <div className="flex items-center justify-center gap-1.5">
          {isTrigger && <ParcelIcon icon={station.icon} className="w-4 h-4 text-[#11192c] shrink-0" />}
          <span className="font-serif font-bold text-[13px] leading-tight text-[#101829]">
            {station.name}
          </span>
        </div>
        {isVisited && !isFailed && !isCurrent && (
          <CheckCircle2
            className="w-3.5 h-3.5 text-emerald-800 absolute -top-1.5 -right-1.5 bg-[#f7ebd0] rounded-full"
            aria-hidden="true"
          />
        )}
        {isFailed && (
          <AlertTriangle
            className="w-3.5 h-3.5 text-rose-700 absolute -top-1.5 -right-1.5 bg-white rounded-full"
            aria-hidden="true"
          />
        )}
      </button>

      {/* Brass Stanchion Legs OR Traveling 4K Navy Shipping Parcel on Current Station! */}
      {isCurrent ? (
        <div className="awt-traveling-parcel-wrap" data-test-parcel="true">
          <img
            src="/images/automations/workshop/test-parcel.png"
            alt="Synthetic test shipping parcel"
            className="awt-traveling-parcel-img"
            draggable={false}
          />
        </div>
      ) : (
        <div className="awt-stanchion-legs" aria-hidden="true">
          <span className="awt-stanchion-leg" />
          <span className="awt-stanchion-leg" />
        </div>
      )}

      {/* Steel Roller Track Segment beneath station (illuminated cool-blue along completed path!) */}
      <div
        className={`awt-roller-track w-full min-w-[144px] ${
          isVisited && !isSubdued ? "is-lit-path" : ""
        } ${isSubdued ? "is-subdued" : ""}`}
        aria-hidden="true"
      />
    </div>
  );
}

function renderConveyorSequence(
  stations: WorkshopStation[],
  session: SimulationSessionState,
  isSubduedBranch: boolean,
  onInspectStation: (stationId: string) => void
): React.ReactNode {
  return (
    <div className="flex items-center gap-0">
      {stations.map((st, idx) => {
        const prevVisited = idx === 0 || session.visitedStationIds.includes(stations[idx - 1].id);
        const curVisited = session.visitedStationIds.includes(st.id);

        if (st.kind === "decision") {
          const decisionSel = session.selectedBranchByDecision[st.id];
          const branches: WorkshopBranch[] = st.config.branches || [];
          const isCurrent = session.currentStationId === st.id;
          const isFailed = session.status === "failed" && session.failure?.stationId === st.id;

          return (
            <React.Fragment key={st.id}>
              {idx > 0 && (
                <div
                  className={`flex flex-col items-center justify-end self-end mb-[4px] px-1 ${
                    isSubduedBranch ? "opacity-40" : ""
                  }`}
                >
                  <BrassFlowArrow />
                </div>
              )}

              <div className="flex items-center gap-0 shrink-0">
                {/* Mechanical Brass Decision Diamond + Pivoting Gear Pedestal */}
                <div
                  className="relative flex flex-col items-center cursor-pointer"
                  data-test-conveyor-station={st.id}
                  data-test-station-active={isCurrent ? "true" : "false"}
                  onClick={() => onInspectStation(st.id)}
                >
                  {isCurrent && !session.skipAnimations && (
                    <div className="awt-active-spotlight" aria-hidden="true" />
                  )}
                  <div
                    className={`rounded-lg p-1 transition-all ${
                      isFailed
                        ? "ring-2 ring-rose-400 shadow-[0_0_24px_rgba(239,68,68,0.65)]"
                        : isCurrent || Boolean(decisionSel)
                          ? "drop-shadow-[0_0_16px_rgba(104,232,255,0.52)]"
                          : isSubduedBranch
                            ? "opacity-45"
                            : ""
                    }`}
                  >
                    <DecisionGateAssembly question={st.config.question || st.name} />
                  </div>
                  {/* Mechanical Switch Direction Indicator showing actual selected branch pivot */}
                  {decisionSel && (
                    <div
                      className="mt-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold tracking-wide bg-[#081a34] border border-[#6ce8ff]/70 text-[#8ff0ff] shadow"
                      data-test-switch-direction={decisionSel.branchLabel}
                    >
                      Gate → {decisionSel.branchLabel}
                    </div>
                  )}
                </div>

                {/* Branching Fork & Parallel Steel Conveyor Tracks */}
                <div className="flex flex-col justify-center gap-4 ml-3">
                  {branches.map((br) => {
                    const isSelectedBranch = decisionSel?.branchId === br.id;
                    const isUnselectedBranch =
                      isSubduedBranch ||
                      session.unselectedBranchIds.includes(br.id) ||
                      (Boolean(decisionSel) && !isSelectedBranch);

                    return (
                      <div
                        key={br.id}
                        className={`flex items-center gap-2 transition-opacity ${
                          isUnselectedBranch ? "opacity-45" : "opacity-100"
                        }`}
                        data-test-branch-id={br.id}
                        data-test-branch-selected={isSelectedBranch ? "true" : "false"}
                      >
                        {/* Illuminated Branch Entry Pipe */}
                        <div className="flex flex-col items-center gap-1 shrink-0">
                          <BranchSignPlaque label={br.label} tone={br.tone} />
                          <div
                            className={`awt-roller-track w-16 ${
                              isSelectedBranch ? "is-lit-path" : ""
                            } ${isUnselectedBranch ? "is-subdued" : ""}`}
                            aria-hidden="true"
                          />
                        </div>

                        {br.stations.length > 0 ? (
                          renderConveyorSequence(
                            br.stations,
                            session,
                            isUnselectedBranch,
                            onInspectStation
                          )
                        ) : (
                          <div className="text-xs italic text-[#8da5c4] px-3 py-1 rounded border border-dashed border-[#34507a]">
                            End of {br.label} path
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </React.Fragment>
          );
        }

        return (
          <React.Fragment key={st.id}>
            {idx > 0 && (
              <div
                className={`flex flex-col items-center justify-end self-end mb-[28px] px-1 shrink-0 ${
                  isSubduedBranch
                    ? "opacity-35"
                    : prevVisited && curVisited
                      ? "drop-shadow-[0_0_8px_rgba(104,232,255,0.8)]"
                      : ""
                }`}
              >
                <BrassFlowArrow />
              </div>
            )}
            <ConveyorStationMount
              station={st}
              session={session}
              isSubdued={isSubduedBranch}
              onInspectStation={onInspectStation}
            />
          </React.Fragment>
        );
      })}
    </div>
  );
}

export function WorkshopTestConveyorView({
  session,
  onInspectStation,
}: WorkshopTestConveyorViewProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);

  // Smoothly keep the traveling test package centered inside the conveyor viewport
  useEffect(() => {
    const container = scrollRef.current;
    if (!container || !session.currentStationId) return;
    const el = container.querySelector(
      `[data-test-conveyor-station="${CSS.escape(session.currentStationId)}"]`
    ) as HTMLElement | null;
    if (el) {
      el.scrollIntoView({
        behavior: session.skipAnimations ? "auto" : "smooth",
        block: "nearest",
        inline: "center",
      });
    }
  }, [session.currentStationId, session.skipAnimations]);

  const topSequence: WorkshopStation[] = [
    session.graphSnapshot.trigger,
    ...session.graphSnapshot.stations,
  ];

  return (
    <section
      className="awt-conveyor-stage"
      aria-label="Conveyor Testing Experience"
      data-test-conveyor-view="true"
    >
      {/* 5 Hooded Brass Workshop Task Lamps Overhead (exact Phase 2 lamp bar!) */}
      <div className="awp-lamp-bar-5" aria-hidden="true">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="af-lamp-unit">
            <img
              src="/images/automations/factory-floor/task-lamp.png"
              alt=""
              className="af-lamp-img"
              draggable={false}
            />
            <div className="af-lamp-pool" />
          </div>
        ))}
      </div>

      {/* Live Mechanical Conveyor Track with Traveling Navy Test Parcel */}
      <div ref={scrollRef} className="awt-conveyor-scroll">
        <div className="mx-auto flex items-center">
          {renderConveyorSequence(topSequence, session, false, onInspectStation)}
        </div>
      </div>

      {/* Brushed Steel & Brass Counter Ledge separating Conveyor from Lower 3-Panel Console */}
      <div className="awp-counter-ledge" aria-hidden="true" />
    </section>
  );
}
