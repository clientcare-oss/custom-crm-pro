import React, { useId, useLayoutEffect, useState } from "react";
import { buildStudentToDossierBeamPath } from "./dossierBeamGeometry";

interface StudentSwitcherBeamOverlayProps {
  stageRef: React.RefObject<HTMLDivElement | null>;
  plateRef: React.RefObject<HTMLDivElement | null>;
  portRef: React.RefObject<HTMLDivElement | null>;
  activeStudentKey: string;
}

interface MeasuredBeam {
  width: number;
  height: number;
  pathD: string;
}

/**
 * Live 3-layer photonic fiber-optic conduit dynamically measured from the
 * active student tile's glowing LED bar down across the switcher gap, along
 * the left gear channel, and straight into the dossier plate's crystal LED port.
 */
export function StudentSwitcherBeamOverlay({
  stageRef,
  plateRef,
  portRef,
  activeStudentKey,
}: StudentSwitcherBeamOverlayProps) {
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, "");
  const [beam, setBeam] = useState<MeasuredBeam | null>(null);

  useLayoutEffect(() => {
    const stageEl = stageRef.current;
    if (!stageEl || typeof window === "undefined") return;

    const measure = () => {
      // Only show the left-channel photonic conduit on md+ viewports where the left gear bay & port are visible
      if (window.innerWidth < 768) {
        setBeam(null);
        return;
      }

      const ledEl = stageEl.querySelector<HTMLElement>('[data-student-led-active="true"]');
      const dockEl = stageEl.querySelector<HTMLElement>('[data-student-switcher-dock="true"]');
      const plateEl = plateRef.current;
      const portEl = portRef.current;

      if (!ledEl || !dockEl || !plateEl || !portEl) {
        setBeam(null);
        return;
      }

      const stageRect = stageEl.getBoundingClientRect();
      if (stageRect.width < 100 || stageRect.height < 100) return;

      const ledRect = ledEl.getBoundingClientRect();
      const dockRect = dockEl.getBoundingClientRect();
      const plateRect = plateEl.getBoundingClientRect();
      const portRect = portEl.getBoundingClientRect();

      const { pathD } = buildStudentToDossierBeamPath({
        ledCenterX: ledRect.left + ledRect.width / 2 - stageRect.left,
        ledExitY: ledRect.top + ledRect.height / 2 - stageRect.top,
        dockBottomY: dockRect.bottom - stageRect.top,
        plateTopY: plateRect.top - stageRect.top,
        plateLeftX: plateRect.left - stageRect.left,
        portCenterX: portRect.left + portRect.width / 2 - stageRect.left,
        portCenterY: portRect.top + portRect.height / 2 - stageRect.top,
      });

      setBeam({
        width: Math.ceil(stageRect.width),
        height: Math.ceil(stageRect.height),
        pathD,
      });
    };

    const raf = window.requestAnimationFrame(measure);
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    if (ro) {
      ro.observe(stageEl);
      if (plateRef.current) ro.observe(plateRef.current);
    }
    window.addEventListener("resize", measure);

    return () => {
      window.cancelAnimationFrame(raf);
      ro?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [stageRef, plateRef, portRef, activeStudentKey]);

  if (!beam) return null;

  return (
    <svg
      aria-hidden="true"
      data-testid="student-dossier-photonic-beam"
      viewBox={`0 0 ${beam.width} ${beam.height}`}
      className="hidden md:block adm-dossier-beam-svg"
      fill="none"
    >
      <defs>
        <filter id={`sd-glow-${uid}`} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="4.2" result="blur1" />
          <feGaussianBlur in="SourceGraphic" stdDeviation="1.6" result="blur2" />
          <feMerge>
            <feMergeNode in="blur1" />
            <feMergeNode in="blur2" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      <g key={activeStudentKey}>
        {/* Layer 1: Wide soft cyan atmospheric bloom */}
        <path
          d={beam.pathD}
          pathLength={100}
          stroke="#26e2ff"
          strokeWidth="9.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeOpacity="0.34"
          filter={`url(#sd-glow-${uid})`}
          className="adm-dossier-beam-draw"
        />

        {/* Layer 2: Crisp luminous cyan glass fiber tube */}
        <path
          d={beam.pathD}
          pathLength={100}
          stroke="#4cf0ff"
          strokeWidth="3.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          filter={`url(#sd-glow-${uid})`}
          className="adm-dossier-beam-draw"
        />

        {/* Layer 3: White-hot inner laser core */}
        <path
          d={beam.pathD}
          pathLength={100}
          stroke="#f4feff"
          strokeWidth="1.35"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="adm-dossier-beam-draw"
        />

        {/* Continuous travelling white-hot energy pulse flowing from active LED into powered brass gear port */}
        <path
          d={beam.pathD}
          pathLength={100}
          stroke="#ffffff"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          filter={`url(#sd-glow-${uid})`}
          className="adm-dossier-beam-pulse"
        />
      </g>
    </svg>
  );
}
