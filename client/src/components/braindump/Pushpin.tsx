import React, { useId } from "react";

export type PinColor = "blue" | "yellow" | "magenta" | "purple" | "green" | "red";

interface PushpinProps {
  color?: PinColor | string;
  className?: string;
  size?: number;
}

interface PinPalette {
  light: string;
  mid: string;
  deep: string;
  rim: string;
  neckLight: string;
  neckDark: string;
}

const PIN_PALETTES: Record<PinColor, PinPalette> = {
  blue: {
    light: "#7db8ff",
    mid: "#2368e0",
    deep: "#123688",
    rim: "#1848ad",
    neckLight: "#3b82f6",
    neckDark: "#143782",
  },
  yellow: {
    light: "#fff199",
    mid: "#eab322",
    deep: "#9a6405",
    rim: "#be7e09",
    neckLight: "#f5c23b",
    neckDark: "#8f5b04",
  },
  magenta: {
    light: "#ff8cc8",
    mid: "#df2574",
    deep: "#831043",
    rim: "#a91756",
    neckLight: "#ec4899",
    neckDark: "#7e1240",
  },
  purple: {
    light: "#caa3ff",
    mid: "#7d45de",
    deep: "#421a88",
    rim: "#5b29b4",
    neckLight: "#9363eb",
    neckDark: "#3f1a80",
  },
  green: {
    light: "#86f0a5",
    mid: "#1e9b4a",
    deep: "#0d5225",
    rim: "#157335",
    neckLight: "#2bb55c",
    neckDark: "#0e5427",
  },
  red: {
    light: "#ff8c8c",
    mid: "#dc2626",
    deep: "#7f1111",
    rim: "#a81818",
    neckLight: "#ef4444",
    neckDark: "#7a1212",
  },
};

export default function Pushpin({ color = "blue", className = "", size = 28 }: PushpinProps) {
  const uid = useId().replace(/:/g, "");
  const palette = PIN_PALETTES[color as PinColor] || PIN_PALETTES.blue;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 pointer-events-none select-none ${className}`}
    >
      <defs>
        <radialGradient id={`pin-head-${uid}`} cx="36%" cy="28%" r="68%">
          <stop offset="0%" stopColor={palette.light} />
          <stop offset="46%" stopColor={palette.mid} />
          <stop offset="100%" stopColor={palette.deep} />
        </radialGradient>
        <linearGradient id={`pin-neck-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor={palette.neckDark} />
          <stop offset="35%" stopColor={palette.neckLight} />
          <stop offset="75%" stopColor={palette.mid} />
          <stop offset="100%" stopColor={palette.neckDark} />
        </linearGradient>
        <radialGradient id={`pin-shadow-${uid}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="rgba(22, 12, 4, 0.56)" />
          <stop offset="62%" stopColor="rgba(22, 12, 4, 0.24)" />
          <stop offset="100%" stopColor="rgba(22, 12, 4, 0)" />
        </radialGradient>
      </defs>

      {/* Angled realistic studio drop shadow cast down-right onto sticky paper */}
      <ellipse
        cx="21.5"
        cy="26.5"
        rx="9.5"
        ry="4.2"
        transform="rotate(24 21.5 26.5)"
        fill={`url(#pin-shadow-${uid})`}
      />

      {/* Steel pin puncture point shadow */}
      <ellipse cx="16.5" cy="24.8" rx="3.4" ry="1.6" fill="rgba(18, 10, 2, 0.48)" />
      <path d="M16.5 20.5 L16.5 25.2" stroke="#64748b" strokeWidth="1.6" strokeLinecap="round" />

      {/* Base acrylic flange sitting above paper */}
      <ellipse cx="16.5" cy="20.4" rx="6.2" ry="2.6" fill={palette.deep} />
      <ellipse cx="16.5" cy="19.6" rx="5.8" ry="2.2" fill={palette.rim} />

      {/* Tapered cylindrical plastic body */}
      <path
        d="M12.6 11.4 C12.6 14.5 13.3 17.5 13.8 19.6 L19.2 19.6 C19.7 17.5 20.4 14.5 20.4 11.4 Z"
        fill={`url(#pin-neck-${uid})`}
      />

      {/* Spherical translucent glossy thumbtack head */}
      <circle cx="16.5" cy="10.2" r="6.8" fill={`url(#pin-head-${uid})`} />

      {/* Soft upper-left studio specular gleam */}
      <ellipse
        cx="14.2"
        cy="7.6"
        rx="2.6"
        ry="1.5"
        transform="rotate(-28 14.2 7.6)"
        fill="#ffffff"
        opacity="0.72"
      />
      {/* Subtle lower-right bounce rim */}
      <path
        d="M12.8 14.4 C15.2 16.0 19.0 15.6 20.8 13.6"
        stroke={palette.light}
        strokeWidth="0.9"
        strokeLinecap="round"
        opacity="0.45"
      />
    </svg>
  );
}
