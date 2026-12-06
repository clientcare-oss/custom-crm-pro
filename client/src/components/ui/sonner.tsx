import type React from "react";
import { useId } from "react";
import { Toaster as Sonner, type ToasterProps } from "sonner";
import "@/styles/waypointToast.css";

type ToastVariant = "info" | "success" | "warning" | "error" | "loading";

interface ToastPortPalette {
  beam: string;
  core: string;
  glow: string;
  socketTint: string;
}

const TOAST_PORT_PALETTE: Record<ToastVariant, ToastPortPalette> = {
  info: {
    beam: "#34e4ff",
    core: "#f2feff",
    glow: "rgba(44, 224, 255, 0.92)",
    socketTint: "#12b8e6",
  },
  success: {
    beam: "#48f4c8",
    core: "#f2fffb",
    glow: "rgba(64, 242, 196, 0.92)",
    socketTint: "#1cc89b",
  },
  warning: {
    beam: "#ffc958",
    core: "#fffaf0",
    glow: "rgba(255, 196, 74, 0.92)",
    socketTint: "#d99824",
  },
  error: {
    beam: "#ff5a6c",
    core: "#fff2f4",
    glow: "rgba(255, 76, 96, 0.94)",
    socketTint: "#d6293e",
  },
  loading: {
    beam: "#34e4ff",
    core: "#f2feff",
    glow: "rgba(44, 224, 255, 0.92)",
    socketTint: "#12b8e6",
  },
};

/**
 * Exact macro-accurate inward U-notch weathered-brass socket + glowing square
 * crystal LED + animated L-shaped fiber-optic light stream coming up from the
 * bottom edge into the left U-notch port while the notification is active.
 */
function ToastOpticalPortAndStream({ variant }: { variant: ToastVariant }) {
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, "");
  const palette = TOAST_PORT_PALETTE[variant];

  // Coordinate system: 46px wide x 200px tall.
  // Positioned on .waypoint-toast at left: -30px, top: calc(50% - 16px).
  // So y = 16 in SVG = exact 50% vertical center of the toast plaque,
  // and x = 30 in SVG = exact left outer brass edge (x = 0) of the toast plaque!
  // Path rises straight up at x = 9 from y = 198 -> smooth 9px rounded bend -> plugs into crystal LED at x = 35, y = 16!
  const streamPath = "M 9 198 L 9 25 Q 9 16 18 16 L 35 16";

  return (
    <svg
      viewBox="0 0 46 200"
      width="46"
      height="200"
      fill="none"
      aria-hidden="true"
      className={`waypoint-toast-port-svg waypoint-toast-port-svg--${variant}`}
    >
      <defs>
        <filter id={`wt-glow-${uid}`} x="-80%" y="-20%" width="260%" height="140%">
          <feGaussianBlur stdDeviation="3.4" result="blur1" />
          <feGaussianBlur in="SourceGraphic" stdDeviation="1.3" result="blur2" />
          <feMerge>
            <feMergeNode in="blur1" />
            <feMergeNode in="blur2" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>

        <linearGradient id={`wt-brass-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#d8ba7c" />
          <stop offset="32%" stopColor="#9e7c44" />
          <stop offset="58%" stopColor="#6a4b1f" />
          <stop offset="84%" stopColor="#c9a86c" />
          <stop offset="100%" stopColor="#dfc082" />
        </linearGradient>

        <linearGradient id={`wt-led-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={palette.beam} />
          <stop offset="50%" stopColor={palette.core} />
          <stop offset="100%" stopColor={palette.socketTint} />
        </linearGradient>

        <linearGradient id={`wt-stream-fade-${uid}`} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stopColor={palette.beam} stopOpacity="0.28" />
          <stop offset="18%" stopColor={palette.beam} stopOpacity="0.95" />
          <stop offset="100%" stopColor={palette.beam} stopOpacity="1" />
        </linearGradient>
      </defs>

      {/* 1. LIVE FIBER-OPTIC L-SHAPED LIGHT STREAM (rises from bottom edge, rounds 90deg corner into LED socket) */}
      <g className="waypoint-toast-stream-group">
        {/* Soft wide outer cyan/status optical aura */}
        <path
          d={streamPath}
          pathLength={100}
          stroke={palette.beam}
          strokeWidth="8.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeOpacity="0.34"
          filter={`url(#wt-glow-${uid})`}
          className="waypoint-toast-stream-draw"
        />

        {/* Crisp luminous glass fiber body */}
        <path
          d={streamPath}
          pathLength={100}
          stroke={`url(#wt-stream-fade-${uid})`}
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          filter={`url(#wt-glow-${uid})`}
          className="waypoint-toast-stream-draw"
        />

        {/* Hot-white razor inner filament */}
        <path
          d={streamPath}
          pathLength={100}
          stroke={palette.core}
          strokeWidth="1.25"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeOpacity="0.95"
          className="waypoint-toast-stream-draw"
        />

        {/* Continuous travelling bright photonic energy pulse streaming UP into the LED socket while in use */}
        <path
          d={streamPath}
          pathLength={100}
          stroke="#ffffff"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          filter={`url(#wt-glow-${uid})`}
          className="waypoint-toast-stream-pulse"
        />
      </g>

      {/* 2. EXACT MACRO INWARD U-NOTCH WEATHERED-BRASS SOCKET & GLOWING SQUARE CRYSTAL LED */}
      <g className="waypoint-toast-socket-group">
        {/* Masks the plaque's outer 2px vertical brass edge (SVG x=29..31) cleanly so the rim bends INWARD into a true U-bay */}
        <rect x="28.4" y="7.8" width="13.4" height="16.4" rx="2.6" fill="#051123" />

        {/* Continuous 2px weathered antique-brass U-collar aligned 1:1 with the plaque's left brass border centerline (x=30.0) */}
        <path
          d="M 30.0 3.5 L 30.0 6.2 Q 30.0 7.6 31.4 7.6 L 39.0 7.6 Q 42.2 7.6 42.2 10.8 L 42.2 21.2 Q 42.2 24.4 39.0 24.4 L 31.4 24.4 Q 30.0 24.4 30.0 25.8 L 30.0 28.5"
          stroke={`url(#wt-brass-${uid})`}
          strokeWidth="2.05"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Recessed dark machined socket housing inside the U-bay */}
        <rect
          x="29.2"
          y="9.2"
          width="11.2"
          height="13.6"
          rx="2.1"
          fill="#030c1a"
          stroke="rgba(1, 5, 14, 0.96)"
          strokeWidth="1"
        />

        {/* Radiant outer crystal LED bloom */}
        <rect
          x="30.8"
          y="10.4"
          width="8.4"
          height="11.2"
          rx="1.6"
          fill={palette.beam}
          filter={`url(#wt-glow-${uid})`}
          className="waypoint-toast-led-crystal"
        />

        {/* Faceted square crystal LED body */}
        <rect
          x="31.2"
          y="10.8"
          width="7.6"
          height="10.4"
          rx="1.3"
          fill={`url(#wt-led-${uid})`}
          stroke={palette.beam}
          strokeWidth="0.6"
        />

        {/* Intense white-hot inner diode core (matches macro zoom photo!) */}
        <rect
          x="32.9"
          y="12.4"
          width="4.2"
          height="7.2"
          rx="0.8"
          fill="#ffffff"
          fillOpacity="0.96"
        />
      </g>
    </svg>
  );
}

interface AdmiraltyToastMedallionProps {
  src: string;
  variant: ToastVariant;
}

function AdmiraltyToastMedallion({ src, variant }: AdmiraltyToastMedallionProps) {
  return (
    <>
      <ToastOpticalPortAndStream variant={variant} />
      <img
        src={src}
        alt=""
        aria-hidden="true"
        draggable={false}
        className={`waypoint-toast-medallion waypoint-toast-medallion--${variant}`}
      />
    </>
  );
}

const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      theme="dark"
      position="bottom-right"
      className="waypoint-toaster toaster group"
      icons={{
        success: (
          <AdmiraltyToastMedallion
            src="/assets/portal-toasts/toast-icon-success.png?v=1"
            variant="success"
          />
        ),
        error: (
          <AdmiraltyToastMedallion
            src="/assets/portal-toasts/toast-icon-error.png?v=1"
            variant="error"
          />
        ),
        warning: (
          <AdmiraltyToastMedallion
            src="/assets/portal-toasts/toast-icon-warning.png?v=1"
            variant="warning"
          />
        ),
        info: (
          <AdmiraltyToastMedallion
            src="/assets/portal-toasts/toast-icon-info.png?v=1"
            variant="info"
          />
        ),
        loading: (
          <AdmiraltyToastMedallion
            src="/assets/portal-toasts/toast-icon-loading.png?v=1"
            variant="loading"
          />
        ),
      }}
      toastOptions={{
        classNames: {
          toast: "waypoint-toast",
          title: "waypoint-toast-title",
          description: "waypoint-toast-description",
          icon: "waypoint-toast-icon",
          actionButton: "waypoint-toast-action",
          cancelButton: "waypoint-toast-cancel",
          closeButton: "waypoint-toast-close",
        },
        ...props.toastOptions,
      }}
      style={
        {
          "--normal-bg": "#061428",
          "--normal-text": "#faf6ec",
          "--normal-border": "transparent",
          ...props.style,
        } as React.CSSProperties
      }
      {...props}
    />
  );
};

export { Toaster };
