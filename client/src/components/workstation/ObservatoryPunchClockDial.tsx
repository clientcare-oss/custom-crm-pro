import React, { useEffect, useState } from "react";

const CLOCK_NUMERALS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] as const;
const MINUTE_TICKS = Array.from({ length: 60 }, (_, idx) => idx);

/**
 * Live Photorealistic Vintage Enamel Analog Clock Dial
 * Precisely seated inside the antique brass bezel of the mechanical punch clock
 * on My Workstation (PG-052). Renders authentic 1–12 numerals and live real-time
 * hour, minute, and second hands synchronized to the employee's local clock.
 */
export function ObservatoryPunchClockDial() {
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    // Align updates tightly to the top of each second for crisp mechanical ticking
    let intervalId: number | null = null;
    const msUntilNextSec = 1000 - (Date.now() % 1000);
    const timeoutId = window.setTimeout(() => {
      setNow(new Date());
      intervalId = window.setInterval(() => {
        setNow(new Date());
      }, 1000);
    }, msUntilNextSec);

    return () => {
      window.clearTimeout(timeoutId);
      if (intervalId !== null) window.clearInterval(intervalId);
    };
  }, []);

  const hours = now.getHours() % 12;
  const minutes = now.getMinutes();
  const seconds = now.getSeconds();

  const hourDeg = hours * 30 + minutes * 0.5 + seconds * (0.5 / 60);
  const minuteDeg = minutes * 6 + seconds * 0.1;
  const secondDeg = seconds * 6;

  return (
    <div
      className="absolute pointer-events-none select-none z-[5] rounded-full overflow-hidden"
      style={{
        left: "12.00%",
        top: "74.20%",
        width: "4.05%",
        height: "7.25%",
        boxShadow:
          "inset 0 2px 5px rgba(20, 10, 2, 0.88), inset 1.5px 1px 4px rgba(24, 12, 3, 0.65), inset 0 -1px 2px rgba(255, 224, 152, 0.25), 0 0 0 0.8px rgba(42, 22, 7, 0.82)",
      }}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 200 200"
        preserveAspectRatio="none"
        className="w-full h-full block"
      >
        <defs>
          {/* Warm aged ivory enamel face matching the Observatory tungsten desk lamp */}
          <radialGradient id="wp-clock-enamel" cx="46%" cy="44%" r="58%">
            <stop offset="0%" stopColor="#FAF1D6" />
            <stop offset="56%" stopColor="#F2E2B9" />
            <stop offset="84%" stopColor="#DEC28A" />
            <stop offset="100%" stopColor="#A98249" />
          </radialGradient>

          {/* Subtle curved glass dome reflection from warm lamp above */}
          <linearGradient id="wp-clock-glass" x1="18%" y1="8%" x2="82%" y2="92%">
            <stop offset="0%" stopColor="#FFF9E6" stopOpacity="0.34" />
            <stop offset="32%" stopColor="#FFF5D6" stopOpacity="0.08" />
            <stop offset="60%" stopColor="#000000" stopOpacity="0" />
            <stop offset="100%" stopColor="#1A0E04" stopOpacity="0.22" />
          </linearGradient>

          {/* Center antique-brass hand cap */}
          <radialGradient id="wp-clock-cap" cx="38%" cy="35%" r="65%">
            <stop offset="0%" stopColor="#FFF2C2" />
            <stop offset="55%" stopColor="#C89640" />
            <stop offset="100%" stopColor="#4A2D0B" />
          </radialGradient>

          {/* Soft cast drop shadow for hands onto the enamel face */}
          <filter id="wp-clock-hand-shadow" x="-25%" y="-25%" width="150%" height="150%">
            <feDropShadow dx="1.4" dy="2.2" stdDeviation="1.6" floodColor="#1C0E03" floodOpacity="0.48" />
          </filter>
        </defs>

        {/* Enamel dial background */}
        <circle cx="100" cy="100" r="99" fill="url(#wp-clock-enamel)" />

        {/* Subtle inner vintage chapter ring */}
        <circle
          cx="100"
          cy="100"
          r="91.5"
          fill="none"
          stroke="#2E1D0C"
          strokeOpacity="0.45"
          strokeWidth="1.2"
        />

        {/* 60 mechanical minute / hour tick marks */}
        {MINUTE_TICKS.map((tick) => {
          const isHour = tick % 5 === 0;
          const angle = (tick * 6 - 90) * (Math.PI / 180);
          const outerR = 92;
          const innerR = isHour ? 82.5 : 86.5;
          const x1 = 100 + innerR * Math.cos(angle);
          const y1 = 100 + innerR * Math.sin(angle);
          const x2 = 100 + outerR * Math.cos(angle);
          const y2 = 100 + outerR * Math.sin(angle);
          return (
            <line
              key={tick}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke="#1C1208"
              strokeOpacity={isHour ? 0.92 : 0.56}
              strokeWidth={isHour ? 2.6 : 1.15}
              strokeLinecap="round"
            />
          );
        })}

        {/* Crisp real 1–12 vintage serif numerals */}
        {CLOCK_NUMERALS.map((num, index) => {
          const angle = (index * 30 - 90) * (Math.PI / 180);
          const radius = 66.5;
          const x = 100 + radius * Math.cos(angle);
          const y = 100 + radius * Math.sin(angle);
          return (
            <text
              key={num}
              x={x}
              y={y}
              fill="#191007"
              fontFamily="Georgia, 'Playfair Display', serif"
              fontWeight="700"
              fontSize="24.5"
              textAnchor="middle"
              dominantBaseline="central"
              letterSpacing="-0.5"
            >
              {num}
            </text>
          );
        })}

        {/* Live real-time hands */}
        <g filter="url(#wp-clock-hand-shadow)">
          {/* Hour hand — classic vintage tapered blackened steel */}
          <g transform={`rotate(${hourDeg} 100 100)`}>
            <polygon
              points="96.4,113 95.6,100 97.6,55 100,48.5 102.4,55 104.4,100 103.6,113"
              fill="#140D06"
            />
          </g>

          {/* Minute hand — slender vintage blackened steel */}
          <g transform={`rotate(${minuteDeg} 100 100)`}>
            <polygon
              points="97.4,115 96.8,100 98.4,34 100,26 101.6,34 103.2,100 102.6,115"
              fill="#140D06"
            />
          </g>

          {/* Second hand — fine antique bronze-crimson sweep needle */}
          <g transform={`rotate(${secondDeg} 100 100)`}>
            <line
              x1="100"
              y1="119"
              x2="100"
              y2="24"
              stroke="#8C2618"
              strokeWidth="2.1"
              strokeLinecap="round"
            />
            <circle cx="100" cy="116" r="2.8" fill="#8C2618" />
          </g>
        </g>

        {/* Central brass pinion cap */}
        <circle cx="100" cy="100" r="6.8" fill="url(#wp-clock-cap)" stroke="#241407" strokeWidth="1.2" />
        <circle cx="100" cy="100" r="2.3" fill="#2A1708" />

        {/* Subtle warm domed watch-glass sheen */}
        <circle cx="100" cy="100" r="99" fill="url(#wp-clock-glass)" />
      </svg>
    </div>
  );
}
