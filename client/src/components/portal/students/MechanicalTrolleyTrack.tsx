import React, { forwardRef, useCallback, useImperativeHandle, useLayoutEffect, useRef } from "react";
import {
  type MechanicalKinematicState,
  type StudentWindowSlot,
} from "./trolleyKinematics";

export interface MechanicalTrackHandle {
  /** Applies exact kinematic position, spiral-rod helical phase, and gear rotations in one frame. */
  applyState: (state: MechanicalKinematicState) => void;
}

interface MechanicalTrolleyTrackProps {
  width: number;
  /** Top Y (px) where the mechanical trough begins directly beneath the student button tray. */
  troughTopY: number;
  /** Total height (px) of the recessed mechanical trough spanning down behind the U-windows. */
  troughHeight: number;
  /** Y offset (px, relative to troughTopY) of the horizontal spiral-threaded rod centerline. */
  rodCenterY: number;
  /** Y offset (px, relative to troughTopY) of the lowest point of the curved U-shaped viewing windows. */
  windowDipOffsetY: number;
  /** Measured horizontal window slots centered beneath each student button. */
  windows: StudentWindowSlot[];
  /** Solid navy support pillars positioned IN FRONT of the rod & trolley to conceal them between windows. */
  supportPillars: Array<{ x: number; width: number }>;
  /** Initial resting kinematic state applied on mount before imperative updates take over. */
  initialState: MechanicalKinematicState;
}

/** Exact seamless horizontal repeat width (px) of the 4K lathe-turned brass screw tile at 15px height. */
const ROD_TILE_REPEAT_PX = 56;
/** Exact measured normalized geometry of 4K mech-trolley-yoke.png (collar centerline & bearing hub). */
const YOKE_COLLAR_CENTER_RATIO = 0.1811;
const YOKE_HUB_CENTER_RATIO = 0.7669;

/**
 * 4K photorealistic mechanical clockwork trough behind all U-shaped viewing windows:
 * 1. Deep dark oiled machined interior cavity.
 * 2. Stationary partially-visible 4K antique-brass background gears centered in EVERY window.
 * 3. One continuous horizontal 4K lathe-turned spiral-threaded brass rod (fixed ends, slow helical rotation).
 * 4. One rigid traveling gear trolley (4K machined brass collar & V-yoke bracket + 4K spoked main gear + counter-rotating pinions).
 * 5. Fixed solid navy inter-button supports IN FRONT of the rod & trolley to conceal them between windows.
 */
export const MechanicalTrolleyTrack = forwardRef<MechanicalTrackHandle, MechanicalTrolleyTrackProps>(
  function MechanicalTrolleyTrack(
    {
      troughTopY,
      troughHeight,
      rodCenterY,
      windowDipOffsetY,
      windows,
      supportPillars,
      initialState,
    },
    ref
  ) {
    const rodScrollStripRef = useRef<HTMLDivElement | null>(null);
    const trolleyLayerRef = useRef<HTMLDivElement | null>(null);
    const mainGearRef = useRef<HTMLImageElement | null>(null);
    const leftPinionRef = useRef<HTMLImageElement | null>(null);
    const rightPinionRef = useRef<HTMLImageElement | null>(null);
    const windowGearRefs = useRef<Array<HTMLImageElement | null>>([]);
    const lastStateRef = useRef<MechanicalKinematicState>(initialState);

    const applyStateToDom = useCallback((state: MechanicalKinematicState) => {
      lastStateRef.current = state;

      // 1. Rotate the continuous 4K spiral-threaded brass rod visually around its horizontal axis (fixed ends)
      if (rodScrollStripRef.current) {
        const wrappedPhase =
          ((state.rodPhasePx % ROD_TILE_REPEAT_PX) + ROD_TILE_REPEAT_PX) % ROD_TILE_REPEAT_PX;
        rodScrollStripRef.current.style.transform = `translate3d(${(
          wrappedPhase - ROD_TILE_REPEAT_PX
        ).toFixed(2)}px, 0, 0)`;
      }

      // 2. Translate the ENTIRE rigid trolley assembly (collar, V-yoke bracket, axle caps, and 3 gears)
      if (trolleyLayerRef.current) {
        trolleyLayerRef.current.style.transform = `translate3d(${state.x.toFixed(2)}px, 0, 0)`;
      }

      // 3. Spin trolley's main gear & counter-rotating meshed pinions on their own fixed axles
      if (mainGearRef.current) {
        mainGearRef.current.style.transform = `rotate(${state.mainGearDeg.toFixed(2)}deg)`;
      }
      if (leftPinionRef.current) {
        leftPinionRef.current.style.transform = `rotate(${state.pinionGearDeg.toFixed(2)}deg)`;
      }
      if (rightPinionRef.current) {
        rightPinionRef.current.style.transform = `rotate(${state.pinionGearDeg.toFixed(2)}deg)`;
      }

      // 4. Spin every partially visible stationary background gear in the other windows on its own axle
      for (let i = 0; i < windowGearRefs.current.length; i++) {
        const el = windowGearRefs.current[i];
        if (el) {
          el.style.transform = `rotate(${state.windowGearDeg.toFixed(2)}deg)`;
        }
      }
    }, []);

    useImperativeHandle(
      ref,
      () => ({
        applyState: applyStateToDom,
      }),
      [applyStateToDom]
    );

    useLayoutEffect(() => {
      applyStateToDom(lastStateRef.current);
    }, [applyStateToDom, windows.length]);

    const rodHeight = 15;
    const rodTop = Math.round(rodCenterY - rodHeight / 2);

    // Align 4K horological collar & V-yoke dead-on the spiral rod and concentric with the main gear hub
    const yokeSize = 62;
    const yokeTop = rodCenterY - yokeSize * YOKE_COLLAR_CENTER_RATIO;
    const mainGearHubY = yokeTop + yokeSize * YOKE_HUB_CENTER_RATIO;
    const mainGearSize = 58;

    // Flanking counter-rotating meshed pinions sit cleanly on left & right of the main gear
    const pinionSize = 36;
    const pinionOffsetX = 36;
    const pinionHubY = mainGearHubY - 12;

    // Stationary partially-visible 4K brass gears peek up inside the lower crescent of EVERY U-window
    const windowGearSize = 68;
    const windowGearCenterY = windowDipOffsetY + 7;

    return (
      <div
        aria-hidden="true"
        data-testid="mechanical-trolley-track"
        className="adm-mech-trough"
        style={{
          top: `${troughTopY}px`,
          height: `${troughHeight}px`,
        }}
      >
        {/* LAYER 1: Deep Recessed Dark Machined Cavity Behind All Windows */}
        <div className="adm-mech-cavity-bg" />

        {/* LAYER 2: Stationary Partially-Visible 4K Brass Window Gears (Centered Under Every Student Window) */}
        <div className="adm-mech-window-gears-layer">
          {windows.map((win, idx) => (
            <div
              key={win.id}
              data-testid={`window-idler-gear-${win.id}`}
              className="adm-mech-window-gear-mount"
              style={{
                left: `${win.centerX - windowGearSize / 2}px`,
                top: `${windowGearCenterY - windowGearSize / 2}px`,
                width: `${windowGearSize}px`,
                height: `${windowGearSize}px`,
              }}
            >
              <img
                ref={(el) => {
                  windowGearRefs.current[idx] = el;
                }}
                src="/assets/portal-students/dossier-brass-gear.png?v=1"
                alt=""
                draggable={false}
                className="adm-mech-gear-wheel adm-mech-gear-wheel--bg"
              />
              <span className="adm-mech-fixed-axle-pin" />
            </div>
          ))}
        </div>

        {/* LAYER 3: One Continuous Horizontal 4K Lathe-Turned Spiral-Threaded Antique-Brass Rod */}
        <div
          data-testid="spiral-rod-track"
          className="adm-mech-rod-viewport"
          style={{
            top: `${rodTop}px`,
            height: `${rodHeight}px`,
          }}
        >
          <div
            ref={rodScrollStripRef}
            data-testid="spiral-rod-pattern"
            className="adm-mech-rod-strip"
            style={{
              backgroundSize: `${ROD_TILE_REPEAT_PX}px ${rodHeight}px`,
            }}
          />
          <div className="adm-mech-rod-specular" />
        </div>

        {/* LAYER 4: Shared Rigid 4K Traveling Gear Trolley (Passes Physically Behind Fixed Navy Supports!) */}
        <div
          ref={trolleyLayerRef}
          data-testid="traveling-gear-trolley"
          className="adm-mech-trolley"
        >
          {/* Left Meshing Counter-Rotating 4K Brass Pinion Gear */}
          <div
            data-testid="trolley-left-pinion"
            className="adm-mech-trolley-gear-slot"
            style={{
              left: `${-pinionOffsetX - pinionSize / 2}px`,
              top: `${pinionHubY - pinionSize / 2}px`,
              width: `${pinionSize}px`,
              height: `${pinionSize}px`,
            }}
          >
            <img
              ref={leftPinionRef}
              src="/assets/portal-students/dossier-brass-gear.png?v=1"
              alt=""
              draggable={false}
              className="adm-mech-gear-wheel adm-mech-gear-wheel--pinion"
            />
            <span className="adm-mech-pinion-axle-cap" />
          </div>

          {/* Right Meshing Counter-Rotating 4K Brass Pinion Gear */}
          <div
            data-testid="trolley-right-pinion"
            className="adm-mech-trolley-gear-slot"
            style={{
              left: `${pinionOffsetX - pinionSize / 2}px`,
              top: `${pinionHubY - pinionSize / 2}px`,
              width: `${pinionSize}px`,
              height: `${pinionSize}px`,
            }}
          >
            <img
              ref={rightPinionRef}
              src="/assets/portal-students/dossier-brass-gear.png?v=1"
              alt=""
              draggable={false}
              className="adm-mech-gear-wheel adm-mech-gear-wheel--pinion"
            />
            <span className="adm-mech-pinion-axle-cap" />
          </div>

          {/* Center Main 4K Spoked Brass Gear (Hub Strictly Centered Under Collar at x = 0) */}
          <div
            data-testid="trolley-main-gear"
            className="adm-mech-trolley-gear-slot"
            style={{
              left: `${-mainGearSize / 2}px`,
              top: `${mainGearHubY - mainGearSize / 2}px`,
              width: `${mainGearSize}px`,
              height: `${mainGearSize}px`,
            }}
          >
            <img
              ref={mainGearRef}
              src="/assets/portal-students/dossier-brass-gear.png?v=1"
              alt=""
              draggable={false}
              className="adm-mech-gear-wheel adm-mech-gear-wheel--main"
            />
          </div>

          {/* Rigid 4K Studio-Photographed Brass Collar, V-Yoke Bracket & Concentric Bearing Hub (Never Rotates!) */}
          <div
            data-testid="trolley-collar-yoke"
            className="adm-mech-trolley-yoke-slot"
            style={{
              left: `${-yokeSize / 2}px`,
              top: `${yokeTop}px`,
              width: `${yokeSize}px`,
              height: `${yokeSize}px`,
            }}
          >
            <img
              src="/assets/portal-students/mech-trolley-yoke.png?v=1"
              alt=""
              draggable={false}
              className="adm-mech-trolley-yoke-img"
            />
          </div>
        </div>

        {/* LAYER 5: Fixed Solid Navy Inter-Button Supports (In Front of Rod & Trolley — Physically Conceal Between Windows!) */}
        {supportPillars.map((pillar, idx) => (
          <div
            key={idx}
            data-testid={`trolley-occlusion-pillar-${idx}`}
            className="adm-mech-support-pillar"
            style={{
              left: `${pillar.x}px`,
              width: `${pillar.width}px`,
            }}
          />
        ))}
      </div>
    );
  }
);

export default MechanicalTrolleyTrack;
