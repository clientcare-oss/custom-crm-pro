import React from "react";
import { FileBox } from "lucide-react";

export interface LeadBoardingPassCardProps {
  variant: "desktop" | "mobile";
  idKey: string;
  familyTitle: string;
  bannerRightTag: string;
  passCode: string;
  studentName?: string;
  subtitle?: string;
  restricted?: boolean;
  leadId?: number;
  titleAttr?: string;
  ariaLabel: string;
  onClick: () => void;
  onHoverChange?: (hovering: boolean) => void;
}

/**
 * Splits "Morgan Family" into ["MORGAN", "FAMILY"] for authentic stacked upright
 * boarding-pass typography while gracefully keeping custom titles on 1-2 lines.
 */
function splitUprightFamilyTitle(title: string): { line1: string; line2: string | null } {
  const clean = title.trim();
  const match = clean.match(/^(.+?)\s+(family)$/i);
  if (match) {
    return { line1: match[1].trim().toUpperCase(), line2: "FAMILY" };
  }
  const words = clean.split(/\s+/);
  if (words.length >= 2) {
    return {
      line1: words.slice(0, -1).join(" ").toUpperCase(),
      line2: words[words.length - 1].toUpperCase(),
    };
  }
  return { line1: clean.toUpperCase(), line2: null };
}

/**
 * Upright vertical banknote-engraved Waypoint Advocates Boarding Pass SVG frame (200×206):
 * - Top third (y=0..69): Chamfered 45° cream cardstock top + sculpted midnight-navy cartouche
 *   with continuous double antique-gold hairlines (100% visible at rest on all 6 rows)
 * - Lower two-thirds (y=73.5..200): Engraved cream parchment body with double-navy border &
 *   woven guilloché filigree (unveiled smoothly as the ticket slides upward out of its pocket)
 */
function UprightBoardingPassSvg({ gradId }: { gradId: string }) {
  return (
    <svg
      className="lpd-bp-svg-frame"
      viewBox="0 0 200 206"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#132c4c" />
          <stop offset="50%" stopColor="#07182e" />
          <stop offset="100%" stopColor="#040d1c" />
        </linearGradient>
      </defs>

      {/* Crisp chamfered outer cardstock rim catchlight + antique sepia trace */}
      <path
        d="M 0.8,12.8 L 12.8,0.8 L 187.2,0.8 L 199.2,12.8"
        fill="none"
        stroke="rgba(255,250,235,0.88)"
        strokeWidth="1.4"
      />
      <path
        d="M 2,13.4 L 13.4,2 L 186.6,2 L 198,13.4 L 198,204 L 2,204 Z"
        fill="none"
        stroke="rgba(128,96,50,0.44)"
        strokeWidth="0.9"
      />

      {/* Top Sculpted Midnight-Navy Header Cartouche (y=4.5..69 — 100% visible on all 6 rows) */}
      <path
        d="M 14.5,4.5 L 185.5,4.5 L 193.5,12.5 L 193.5,63 A 6,6 0 0 0 187.5,69 L 12.5,69 A 6,6 0 0 0 6.5,63 L 6.5,12.5 Z"
        fill={`url(#${gradId})`}
      />
      {/* Continuous Outer Antique-Gold Hairline Border */}
      <path
        d="M 15.6,6.5 L 184.4,6.5 L 191.4,13.5 L 191.4,62 A 5,5 0 0 0 186.4,67 L 13.6,67 A 5,5 0 0 0 8.6,62 L 8.6,13.5 Z"
        fill="none"
        stroke="#d8af58"
        strokeWidth="1.2"
      />
      {/* Continuous Inner Antique-Gold Hairline Border */}
      <path
        d="M 16.8,8.7 L 183.2,8.7 L 189.2,14.7 L 189.2,60.8 A 4.2,4.2 0 0 0 185,65 L 15,65 A 4.2,4.2 0 0 0 10.8,60.8 L 10.8,14.7 Z"
        fill="none"
        stroke="#f2d68d"
        strokeWidth="0.7"
        opacity="0.9"
      />

      {/* Lower Engraved Cream Parchment Body Frame (y=73.5..200) */}
      <path
        d="M 8,73.5 L 192,73.5 L 192,200 L 8,200 Z"
        fill="none"
        stroke="#162a47"
        strokeWidth="1.05"
        opacity="0.82"
      />
      <path
        d="M 11,76.5 L 189,76.5 L 189,197 L 11,197 Z"
        fill="none"
        stroke="#162a47"
        strokeWidth="0.6"
        opacity="0.52"
      />

      {/* Subtle Banknote Guilloché Wave Accent along Lower Left, Right & Bottom Margins */}
      <path
        d="M 13.5,82 Q 17.5,91 13.5,100 T 13.5,118 T 13.5,136 T 13.5,154 T 13.5,172 T 13.5,190"
        fill="none"
        stroke="#1a3150"
        strokeWidth="0.6"
        opacity="0.32"
      />
      <path
        d="M 186.5,82 Q 182.5,91 186.5,100 T 186.5,118 T 186.5,136 T 186.5,154 T 186.5,172 T 186.5,190"
        fill="none"
        stroke="#1a3150"
        strokeWidth="0.6"
        opacity="0.32"
      />
      <path
        d="M 18,192 Q 30,187.5 42,192 T 66,192 T 90,192 T 114,192 T 138,192 T 162,192 T 182,192"
        fill="none"
        stroke="#1a3150"
        strokeWidth="0.55"
        opacity="0.32"
      />

      {/* Gold Diamond Divider Rule beneath BOARDING PASS */}
      <line x1="28" y1="129" x2="94" y2="129" stroke="#b98d3c" strokeWidth="1.05" />
      <polygon points="100,125.6 103.4,129 100,132.4 96.6,129" fill="#c69842" />
      <line x1="106" y1="129" x2="172" y2="129" stroke="#b98d3c" strokeWidth="1.05" />
    </svg>
  );
}

/**
 * Compact horizontal Boarding Pass SVG frame for narrow mobile screens (< 860px).
 */
function MobileBoardingPassSvg({ gradId }: { gradId: string }) {
  return (
    <svg
      className="lpd-bp-svg-frame"
      viewBox="0 0 360 66"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#122b4a" />
          <stop offset="52%" stopColor="#07172d" />
          <stop offset="100%" stopColor="#040d1c" />
        </linearGradient>
      </defs>
      <path
        d="M 0.6,10.6 L 10.6,0.6 L 260.5,0.6 A 7,7 0 0 0 274.5,0.6 L 349.4,0.6 L 359.4,10.6"
        fill="none"
        stroke="rgba(255,250,234,0.78)"
        strokeWidth="1.1"
      />
      <path
        d="M 13,4.5 L 252.5,4.5 A 6.5,6.5 0 0 0 259,11 L 259,51.5 A 6.5,6.5 0 0 0 252.5,58 L 13,58 A 6.5,6.5 0 0 0 6.5,51.5 L 6.5,11 Z"
        fill={`url(#${gradId})`}
      />
      <path
        d="M 13.8,6.2 L 251.7,6.2 A 5.6,5.6 0 0 0 257.3,11.8 L 257.3,50.7 A 5.6,5.6 0 0 0 251.7,56.3 L 13.8,56.3 A 5.6,5.6 0 0 0 8.2,50.7 L 8.2,11.8 Z"
        fill="none"
        stroke="#d7ae58"
        strokeWidth="1.05"
      />
      <path
        d="M 14.8,8 L 250.7,8 A 4.8,4.8 0 0 0 255.5,12.8 L 255.5,49.7 A 4.8,4.8 0 0 0 250.7,54.5 L 14.8,54.5 A 4.8,4.8 0 0 0 10,49.7 L 10,12.8 Z"
        fill="none"
        stroke="#f0d38a"
        strokeWidth="0.65"
        opacity="0.88"
      />
      <line x1="12" y1="61.5" x2="254" y2="61.5" stroke="#152844" strokeWidth="0.85" opacity="0.68" />
      {[12, 18, 24, 30, 36, 42, 48, 54, 60].map((cy) => (
        <circle key={cy} cx="267.5" cy={cy} r="1.3" fill="#1e150c" opacity="0.78" />
      ))}
      <path
        d="M 276,65 L 276,11 A 6.5,6.5 0 0 0 282.5,4.5 L 347,4.5 L 353.5,11 L 353.5,65"
        fill="none"
        stroke="#152844"
        strokeWidth="1.15"
        opacity="0.85"
      />
      <path
        d="M 278.3,65 L 278.3,12.1 A 5.3,5.3 0 0 0 283.6,6.8 L 346,6.8 L 351.2,12.1 L 351.2,65"
        fill="none"
        stroke="#152844"
        strokeWidth="0.65"
        opacity="0.65"
      />
      <line x1="286" y1="52.5" x2="343.5" y2="52.5" stroke="#b88c3e" strokeWidth="0.95" />
      <line x1="286" y1="54.6" x2="343.5" y2="54.6" stroke="#b88c3e" strokeWidth="0.7" />
    </svg>
  );
}

export function LeadBoardingPassCard({
  variant,
  idKey,
  familyTitle,
  bannerRightTag,
  passCode,
  studentName,
  subtitle,
  restricted,
  leadId,
  titleAttr,
  ariaLabel,
  onClick,
  onHoverChange,
}: LeadBoardingPassCardProps) {
  const gradId = `bp-navy-${variant}-${idKey}`;

  if (variant === "mobile") {
    return (
      <button
        type="button"
        onClick={onClick}
        className="lpd-mobile-card-btn"
        aria-label={ariaLabel}
      >
        <MobileBoardingPassSvg gradId={gradId} />
        <div className="lpd-mobile-bp-grid">
          <div className="lpd-mobile-bp-banner">
            <div className="lpd-mobile-bp-micro">
              <span className="lpd-mobile-bp-brand">WAYPOINT</span>
              <span className="lpd-mobile-bp-rule" aria-hidden="true" />
              <span className="lpd-mobile-bp-tag">{bannerRightTag}</span>
            </div>
            <div className="lpd-mobile-bp-family">{familyTitle}</div>
            {subtitle && <div className="lpd-mobile-bp-sub">{subtitle}</div>}
          </div>
          <div className="lpd-mobile-bp-stub">
            <span className="lpd-mobile-bp-stub-eyebrow">PASS NO.</span>
            <span className="lpd-mobile-bp-stub-code">{passCode}</span>
          </div>
        </div>
      </button>
    );
  }

  const { line1, line2 } = splitUprightFamilyTitle(familyTitle);

  return (
    <button
      type="button"
      onClick={onClick}
      onMouseEnter={() => onHoverChange?.(true)}
      onMouseLeave={() => onHoverChange?.(false)}
      onFocus={() => onHoverChange?.(true)}
      onBlur={() => onHoverChange?.(false)}
      className="lpd-rack-card-btn"
      title={titleAttr}
      aria-label={ariaLabel}
    >
      <UprightBoardingPassSvg gradId={gradId} />

      {/* Upper Midnight-Navy Cartouche (Always visible at rest inside pocket) */}
      <div className="lpd-up-navy-top">
        <div className="lpd-up-brand-row">
          <span className="lpd-up-rule" aria-hidden="true" />
          <span className="lpd-up-brand">WAYPOINT ADVOCATES</span>
          <span className="lpd-up-rule" aria-hidden="true" />
        </div>

        <div className="lpd-up-family-stack">
          <span className="lpd-up-family-line1">
            {line1}
            {restricted && (
              <FileBox
                className="inline-block w-[0.82cqw] h-[0.82cqw] min-w-[9px] min-h-[9px] text-[#f4cc6a] ml-1 align-middle"
                aria-label="Restricted record alert"
              />
            )}
          </span>
          {line2 && <span className="lpd-up-family-line2">{line2}</span>}
        </div>

        <div className="lpd-up-stage-row">
          <span className="lpd-up-stage-dash" aria-hidden="true" />
          <span
            className="lpd-up-stage-tag"
            data-testid={leadId ? `lead-status-pill-${leadId}` : undefined}
          >
            {bannerRightTag}
          </span>
          <span className="lpd-up-stage-dash" aria-hidden="true" />
        </div>
      </div>

      {/* Lower Engraved Cream Parchment Body (Revealed smoothly as card slides up on hover) */}
      <div className="lpd-up-cream-body" aria-hidden="true">
        <div className="lpd-up-bp-heading">BOARDING PASS</div>
        <div className="lpd-up-bp-meta">
          <span className="lpd-up-bp-student">
            {studentName ? studentName.toUpperCase() : "IEP ADVOCACY PASS"}
          </span>
          <span className="lpd-up-bp-passno">PASS NO. {passCode}</span>
        </div>
      </div>
    </button>
  );
}
