import React, { useId } from "react";
import type { ScallopedFrameGeometry } from "./trolleyKinematics";

interface ScallopedBrassFrameOverlayProps {
  width: number;
  height: number;
  deckY: number;
  geometry: ScallopedFrameGeometry;
}

/**
 * 4K aged brushed antique-brass perimeter bezel backed by a real studio-photographed
 * brushed antique-brass metal sheet (`mech-antique-brass-4k.webp`), tracing the exact
 * dynamic U-shaped top viewing windows and straight outer edges with soft cast contact
 * shadows, beveled specular catch-lights, 4 corner rivets, and 4 small rounded inward
 * brass screw tabs (2 left, 2 right) with slotted antique-brass screw heads.
 */
export function ScallopedBrassFrameOverlay({
  width,
  height,
  deckY,
  geometry,
}: ScallopedBrassFrameOverlayProps) {
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, "");

  const w = Math.max(240, width);
  const h = Math.max(deckY + 200, height);

  const leftTabTopY = Math.round(deckY + (h - deckY) * 0.24);
  const leftTabBotY = Math.round(deckY + (h - deckY) * 0.74);

  const renderScrewHead = (cx: number, cy: number, r: number, angleDeg: number) => (
    <g key={`screw-${cx}-${cy}`} transform={`translate(${cx}, ${cy})`}>
      <circle r={r + 1.3} fill="rgba(2, 7, 16, 0.76)" />
      <circle
        r={r}
        fill={`url(#adm-screw-grad-${uid})`}
        stroke="#3e290d"
        strokeWidth="0.95"
      />
      <line
        x1={-r * 0.62}
        y1="0"
        x2={r * 0.62}
        y2="0"
        stroke="#2c1b06"
        strokeWidth="1.25"
        strokeLinecap="round"
        transform={`rotate(${angleDeg})`}
      />
      <line
        x1={-r * 0.54}
        y1="-0.8"
        x2={r * 0.54}
        y2="-0.8"
        stroke="rgba(255, 246, 214, 0.48)"
        strokeWidth="0.6"
        strokeLinecap="round"
        transform={`rotate(${angleDeg})`}
      />
    </g>
  );

  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${w} ${h}`}
      width={w}
      height={h}
      className="adm-mech-brass-frame-svg"
      fill="none"
    >
      <defs>
        {/* Real 4K studio-photographed brushed antique-brass metal texture mapped directly to frame geometry */}
        <pattern
          id={`adm-real-brass-tex-${uid}`}
          patternUnits="userSpaceOnUse"
          width={w}
          height={h}
        >
          <image
            href="/assets/portal-students/mech-antique-brass-4k.webp?v=1"
            x="0"
            y="0"
            width={w}
            height={h}
            preserveAspectRatio="xMidYMid slice"
          />
        </pattern>

        {/* Subtle metallic shading patina overlay giving realistic edge light/shadow variation */}
        <linearGradient id={`adm-brass-patina-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="rgba(255, 242, 198, 0.22)" />
          <stop offset="28%" stopColor="rgba(34, 20, 4, 0.24)" />
          <stop offset="52%" stopColor="rgba(255, 236, 182, 0.20)" />
          <stop offset="76%" stopColor="rgba(26, 15, 3, 0.34)" />
          <stop offset="100%" stopColor="rgba(248, 224, 162, 0.24)" />
        </linearGradient>

        {/* Crisp upper chamfer catch-light along the top scalloped U-windows */}
        <linearGradient id={`adm-brass-highlight-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="rgba(255, 245, 210, 0.58)" />
          <stop offset="28%" stopColor="rgba(255, 249, 226, 0.88)" />
          <stop offset="52%" stopColor="rgba(220, 186, 118, 0.48)" />
          <stop offset="78%" stopColor="rgba(255, 248, 220, 0.84)" />
          <stop offset="100%" stopColor="rgba(248, 224, 168, 0.56)" />
        </linearGradient>

        <radialGradient id={`adm-screw-grad-${uid}`} cx="34%" cy="28%" r="72%">
          <stop offset="0%" stopColor="#fff0c0" />
          <stop offset="48%" stopColor="#c9a054" />
          <stop offset="100%" stopColor="#5e3f15" />
        </radialGradient>

        <filter
          id={`adm-rim-shadow-${uid}`}
          filterUnits="userSpaceOnUse"
          x={-24}
          y={-24}
          width={w + 48}
          height={h + 48}
        >
          <feDropShadow dx="0" dy="3.5" stdDeviation="3.4" floodColor="#020814" floodOpacity="0.72" />
        </filter>
      </defs>

      {/* 1. Soft Cast Contact Shadow From Scalloped Rim Onto the Matte Slate-Blue Card Face */}
      <path
        d={geometry.topScallopPathD}
        stroke="rgba(2, 8, 18, 0.74)"
        strokeWidth="12"
        strokeLinecap="round"
        strokeLinejoin="round"
        transform="translate(0, 3.8)"
        filter={`url(#adm-rim-shadow-${uid})`}
      />

      {/* 2. Dark Machined Outer Chamfer Backing Behind the Antique-Brass Rim */}
      <path
        d={geometry.brassRimPathD}
        stroke="#1d1205"
        strokeWidth="11.5"
        strokeLinejoin="round"
      />

      {/* 3. Main 4K Real Brushed Antique-Brass Perimeter Frame */}
      <path
        d={geometry.brassRimPathD}
        stroke={`url(#adm-real-brass-tex-${uid})`}
        strokeWidth="8.6"
        strokeLinejoin="round"
      />

      {/* 4. Directional Aged Metallic Patina & Bevel Depth Pass */}
      <path
        d={geometry.brassRimPathD}
        stroke={`url(#adm-brass-patina-${uid})`}
        strokeWidth="8.6"
        strokeLinejoin="round"
      />

      {/* 5. Fine Inner Dark Seam Hairline Separating Brass Rim From Matte Slate-Blue Card */}
      <path
        d={geometry.brassRimPathD}
        stroke="rgba(14, 9, 3, 0.70)"
        strokeWidth="1.25"
        strokeLinejoin="round"
      />

      {/* 6. Specular Top Edge Bevel Catch-Light Tracing the Smooth U-Windows */}
      <path
        d={geometry.topScallopPathD}
        stroke={`url(#adm-brass-highlight-${uid})`}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        transform="translate(0, -2.5)"
      />

      {/* 7. Small Rounded Semicircular Inward 4K Brass Screw Tabs (2 Left, 2 Right — Straight Outer Edges Preserved!) */}
      {[
        { side: "left", y: leftTabTopY, angle: -24 },
        { side: "left", y: leftTabBotY, angle: 32 },
        { side: "right", y: leftTabTopY, angle: 18 },
        { side: "right", y: leftTabBotY, angle: -36 },
      ].map(({ side, y, angle }) => {
        const isLeft = side === "left";
        const edgeX = isLeft ? 6.5 : w - 6.5;
        const tabD = isLeft
          ? `M ${edgeX} ${y - 11.5} L ${edgeX + 5.2} ${y - 11} A 11 11 0 0 1 ${edgeX + 5.2} ${y + 11} L ${edgeX} ${y + 11.5} Z`
          : `M ${edgeX} ${y - 11.5} L ${edgeX - 5.2} ${y - 11} A 11 11 0 0 0 ${edgeX - 5.2} ${y + 11} L ${edgeX} ${y + 11.5} Z`;
        const screwCx = isLeft ? edgeX + 4.9 : edgeX - 4.9;

        return (
          <g key={`${side}-${y}`}>
            <path
              d={tabD}
              fill={`url(#adm-real-brass-tex-${uid})`}
              stroke="#2d1c07"
              strokeWidth="1.25"
              filter={`url(#adm-rim-shadow-${uid})`}
            />
            <path
              d={tabD}
              fill={`url(#adm-brass-patina-${uid})`}
              stroke="rgba(255, 240, 198, 0.25)"
              strokeWidth="0.6"
            />
            {renderScrewHead(screwCx, y, 4.1, angle)}
          </g>
        );
      })}

      {/* 8. Four Subtle Corner Antique-Brass Rivet Screws */}
      {renderScrewHead(11, deckY + 6.5, 2.9, 22)}
      {renderScrewHead(w - 11, deckY + 6.5, 2.9, -18)}
      {renderScrewHead(11, h - 10, 2.9, -30)}
      {renderScrewHead(w - 11, h - 10, 2.9, 40)}
    </svg>
  );
}

export default ScallopedBrassFrameOverlay;
