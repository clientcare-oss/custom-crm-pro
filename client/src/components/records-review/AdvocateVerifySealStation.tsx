import React from "react";
import { formatShortAuditDate } from "./advocateVerifyData";

export interface VerifyGaugeAndSealCoords {
  gaugeTitle: React.CSSProperties;
  gaugePivot: React.CSSProperties;
  gaugeScore: React.CSSProperties;
  pressButton: React.CSSProperties;
  certificateBox: React.CSSProperties;
}

interface AdvocateVerifySealStationProps {
  coords: VerifyGaugeAndSealCoords;
  scorePct: number;
  needleAngleDeg: number;
  reviewId: string;
  approved: boolean;
  approvedByName: string;
  approvedAt: string | null;
  isEmbossing: boolean;
  onTriggerSealPress: () => void;
  onChangeApproverName: (name: string, commit?: boolean) => void;
}

/**
 * Modular instrument suite for PG-056-S08 Advocate Verification Station:
 * - Live REVIEW VERIFICATION semicircular brass needle gauge & % readout
 * - Animated WAYPOINT SEAL OF REVIEW brass embossing press
 * - Signed vintage parchment REVIEW APPROVED certificate with circular nautical seal
 */
export function AdvocateVerifySealStation({
  coords,
  scorePct,
  needleAngleDeg,
  reviewId,
  approved,
  approvedByName,
  approvedAt,
  isEmbossing,
  onTriggerSealPress,
  onChangeApproverName,
}: AdvocateVerifySealStationProps) {
  return (
    <>
      {/* ── REVIEW VERIFICATION GAUGE LABEL, 3D BRASS NEEDLE & LIVE % ── */}
      <div
        style={coords.gaugeTitle}
        className="pointer-events-none absolute z-20 flex items-center justify-center text-center"
      >
        <span className="wp-rre-serif font-extrabold text-[clamp(9.5px,0.78cqw,14.5px)] tracking-[0.04em] text-[#1A1004] drop-shadow-[0_1px_0_rgba(255,246,216,0.6)]">
          REVIEW VERIFICATION
        </span>
      </div>

      <div
        style={coords.gaugePivot}
        className="pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-1/2"
      >
        <div
          className="w-full h-full transition-transform duration-700 ease-out"
          style={{ transform: `rotate(${needleAngleDeg}deg)` }}
        >
          <svg
            viewBox="-14 -88 28 106"
            className="overflow-visible w-full h-full"
            style={{
              position: "absolute",
              left: "50%",
              top: "50%",
              width: "min(1.8cqw, 3.2cqh)",
              height: "min(6.4cqw, 11.4cqh)",
              transform: "translate(-50%, -82%)",
              filter: "drop-shadow(0 2px 4px rgba(0, 0, 0, 0.85))",
            }}
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="wpRreVerNeedleL" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#FFF9DC" />
                <stop offset="60%" stopColor="#F0C765" />
                <stop offset="100%" stopColor="#B8832A" />
              </linearGradient>
              <linearGradient id="wpRreVerNeedleR" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#A8721D" />
                <stop offset="100%" stopColor="#422806" />
              </linearGradient>
              <radialGradient id="wpRreVerHub" cx="38%" cy="32%" r="68%">
                <stop offset="0%" stopColor="#FFF5C8" />
                <stop offset="50%" stopColor="#D8A94B" />
                <stop offset="100%" stopColor="#3B2406" />
              </radialGradient>
            </defs>
            <polygon points="0,-82 -4.2,10 0,14" fill="url(#wpRreVerNeedleL)" />
            <polygon points="0,-82 0,14 4.2,10" fill="url(#wpRreVerNeedleR)" />
            <circle cx="0" cy="0" r="8" fill="url(#wpRreVerHub)" stroke="#3D2607" strokeWidth="1.2" />
          </svg>
        </div>
      </div>

      <div
        style={coords.gaugeScore}
        className="pointer-events-none absolute z-30 flex items-center justify-center text-center"
      >
        <span className="wp-rre-serif font-extrabold text-[clamp(15px,1.46cqw,27px)] leading-none text-[#FFF4D2] tabular-nums drop-shadow-[0_2px_5px_rgba(0,0,0,0.95)]">
          {scorePct}%
        </span>
      </div>

      {/* ── INTERACTIVE MECHANICAL "WAYPOINT SEAL OF REVIEW" EMBOSSING PRESS ── */}
      <button
        type="button"
        onClick={onTriggerSealPress}
        title="Click to stamp the official Waypoint Seal of Review"
        style={coords.pressButton}
        className="group absolute z-20 cursor-pointer focus:outline-none"
      >
        <div
          style={{ left: "8%", top: "17.0%", width: "84%", height: "11.4%" }}
          className={`absolute flex flex-col items-center justify-center text-center leading-none transition-transform duration-250 ${
            isEmbossing ? "translate-y-[1.1cqw] scale-95" : "group-hover:translate-y-[0.18cqw]"
          }`}
        >
          <span className="wp-rre-serif font-extrabold text-[clamp(8.5px,0.74cqw,14px)] tracking-[0.12em] text-[#241404] drop-shadow-[0_1px_0_rgba(255,244,205,0.65)] whitespace-nowrap">
            WAYPOINT
          </span>
          <span className="wp-rre-serif mt-[0.18cqw] font-extrabold text-[clamp(6.8px,0.55cqw,10.5px)] tracking-[0.09em] text-[#2E1B06] drop-shadow-[0_1px_0_rgba(255,244,205,0.55)] whitespace-nowrap">
            SEAL OF REVIEW
          </span>
        </div>

        {/* Golden Emboss Flash Beam Pulse */}
        {isEmbossing && (
          <div
            aria-hidden="true"
            style={{ left: "18%", top: "40%", width: "64%", height: "42%" }}
            className="pointer-events-none absolute rounded-full bg-amber-300/45 blur-md animate-pulse"
          />
        )}
      </button>

      {/* ── RIGHT VINTAGE PARCHMENT "REVIEW APPROVED" CERTIFICATE & COMPASS SEAL ── */}
      <div
        style={coords.certificateBox}
        className="absolute z-20 flex items-center justify-between gap-[0.45cqw] px-[0.6cqw] py-[0.45cqw] text-[#1F1406]"
      >
        {/* Circular Nautical Approval Seal */}
        <div
          className={`w-[46%] aspect-square flex items-center justify-center transition-all duration-300 ${
            approved || isEmbossing ? "opacity-95 scale-100" : "opacity-35 scale-95"
          }`}
        >
          <svg viewBox="0 0 120 120" className="w-full h-full drop-shadow-[0_1px_1px_rgba(92,58,14,0.35)]">
            <defs>
              <path id="wpSealTopArc" d="M 18,60 A 42,42 0 1,1 102,60" />
              <path id="wpSealBotArc" d="M 102,60 A 42,42 0 1,1 18,60" />
            </defs>
            <circle cx="60" cy="60" r="54" fill="none" stroke="#5A3A12" strokeWidth="2.4" />
            <circle cx="60" cy="60" r="48" fill="none" stroke="#5A3A12" strokeWidth="1" strokeDasharray="2 2" />
            <circle cx="60" cy="60" r="30" fill="none" stroke="#5A3A12" strokeWidth="1.2" />
            <text fill="#3F270A" fontSize="9.5" fontWeight="700" fontFamily="Georgia, serif" letterSpacing="1.2">
              <textPath href="#wpSealTopArc" startOffset="50%" textAnchor="middle">
                WAYPOINT ADVOCATES
              </textPath>
            </text>
            <text fill="#3F270A" fontSize="8.8" fontWeight="700" fontFamily="Georgia, serif" letterSpacing="1.1">
              <textPath href="#wpSealBotArc" startOffset="50%" textAnchor="middle">
                RECORDS REVIEW
              </textPath>
            </text>
            {/* 8-Point Compass Star */}
            <polygon points="60,34 65,55 86,60 65,65 60,86 55,65 34,60 55,55" fill="#5A3A12" />
            <polygon points="60,42 63,57 78,60 63,63 60,78 57,63 42,60 57,57" fill="#C99A44" />
            <circle cx="60" cy="60" r="4" fill="#3B2307" />
          </svg>
        </div>

        {/* Right Signed Approval Text Block */}
        <div className="flex-1 min-w-0 flex flex-col items-center justify-center text-center leading-[1.15]">
          <div
            className={`wp-rre-serif font-extrabold text-[clamp(11px,0.96cqw,18px)] tracking-[0.04em] leading-[1.08] ${
              approved ? "text-[#1A1004]" : "text-[#6E5228]"
            }`}
          >
            {approved ? (
              <>
                REVIEW
                <br />
                APPROVED
              </>
            ) : (
              <>
                PENDING
                <br />
                APPROVAL
              </>
            )}
          </div>

          <input
            type="text"
            value={approvedByName}
            onChange={(e) => onChangeApproverName(e.target.value, false)}
            onBlur={() => onChangeApproverName(approvedByName, true)}
            aria-label="Approving Advocate Signature"
            className="w-full mt-[0.28cqw] bg-transparent hover:bg-[#FFF9EB]/65 focus:bg-white rounded text-center font-serif italic font-bold text-[clamp(12px,1.08cqw,20px)] text-[#261706] border-b border-[#6C4C1C]/45 pb-[0.06cqw] focus:outline-none"
          />

          <div className="text-[clamp(9.5px,0.74cqw,13.5px)] font-bold text-[#4B3212] mt-[0.1cqw]">
            Advocate
          </div>

          <div className="mt-[0.22cqw] font-mono font-extrabold text-[clamp(9.5px,0.76cqw,14px)] text-[#1A1004]">
            {reviewId}
          </div>

          <div className="text-[clamp(9.5px,0.74cqw,13.5px)] font-semibold text-[#3B260A]">
            {approved ? formatShortAuditDate(approvedAt) : "Press Seal to Sign"}
          </div>
        </div>
      </div>
    </>
  );
}
