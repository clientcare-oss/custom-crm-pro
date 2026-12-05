/**
 * PortalToolsContent — PG-023-TLS
 * 4K Admiralty Tools Suite featuring the debossed woven-linen Waypoint Scan
 * hero banner, 4K gold-rimmed squircle app icons, and clean open Browse apps grid.
 */

import React, { useEffect, useMemo } from "react";
import { Calendar, FolderLock } from "lucide-react";
import { useLocation } from "wouter";
import PageIdBadge from "@/components/PageIdBadge";
import ScopedErrorBoundary from "@/components/ScopedErrorBoundary";
import { broadcastPageId } from "@/lib/pageIdRegistry";
import { trpc } from "@/lib/trpc";
import { openWaypointScan } from "@/lib/waypointScanEvents";
import {
  buildPrimaryPortalTools,
  buildSecondaryPortalTools,
  formatToolsSubtitle,
  TOOLS_COPY,
} from "./tools/toolsHelpers";
import "@/styles/portalTools.css";

interface PortalToolsContentProps {
  contactId: number;
  studentName?: string;
  isAdminView?: boolean;
  isLight?: boolean;
  onNavigateTab?: (tab: string) => void;
}

export function PortalToolsContent({
  contactId,
  studentName = "Student",
  isAdminView: _isAdminView = false,
  isLight: _isLight = false,
  onNavigateTab,
}: PortalToolsContentProps) {
  const [, setLocation] = useLocation();
  const { data: iepDoc } = trpc.iep.get.useQuery({ contactId }, { enabled: !!contactId });
  const hasBothVersions = Boolean(iepDoc?.currentFileKey && iepDoc?.previousFileKey);

  useEffect(() => {
    broadcastPageId({ id: "PG-023-TLS", name: "Tools", category: "Portal" });
  }, []);

  const primaryTools = useMemo(() => buildPrimaryPortalTools(), []);
  const secondaryTools = useMemo(() => buildSecondaryPortalTools(studentName), [studentName]);

  const handleOpenScanner = () => {
    openWaypointScan({ studentId: contactId, studentName, category: "ieps-504s" });
  };

  const handleOpenCompare = () => {
    const query = contactId > 0 ? `?contactId=${contactId}` : "";
    setLocation(`/tools/iep-comparator${query}`);
  };

  const handleNavigatePortalTab = (tab: string, fallbackUrl: string) => {
    if (onNavigateTab) {
      onNavigateTab(tab);
    } else {
      setLocation(fallbackUrl);
    }
  };

  const scanTool = primaryTools[0];
  const compareTool = primaryTools[1];
  const vaultTool = secondaryTools[0];
  const briefingTool = secondaryTools[1];

  return (
    <ScopedErrorBoundary moduleName="Tools">
      <div className="adm-tls-page" data-testid="portal-tools-page">
        {/* ── FIRST-VIEW 4K ADMIRALTY STAGE ── */}
        <div className="adm-tls-stage">
          {/* Top Header: Raised Champagne-Gold Serif "Tools" + Subtitle */}
          <header className="adm-tls-header">
            <div className="adm-tls-title-wrap">
              <h1 className="adm-tls-title">{TOOLS_COPY.title}</h1>
              <span className="adm-tls-title-rule" aria-hidden="true" />
            </div>
            <p className="adm-tls-subtitle" data-testid="tools-student-subtitle">
              {formatToolsSubtitle(studentName)}
            </p>
          </header>

          {/* Centerpiece Hero: Woven Slate-Linen Debossed Banner ("Waypoint Scan") */}
          <section className="adm-tls-hero-banner" aria-label="Featured app: Waypoint Scan">
            <div className="adm-tls-hero-copy">
              <h2 className="adm-tls-hero-title">{TOOLS_COPY.heroAppTitle}</h2>
              <p className="adm-tls-hero-desc">{TOOLS_COPY.heroAppSubtitle}</p>
              <button
                type="button"
                onClick={handleOpenScanner}
                className="adm-tls-gold-btn"
                data-testid="tools-hero-open-scanner-btn"
              >
                {TOOLS_COPY.heroCtaLabel}
              </button>
            </div>

            <button
              type="button"
              onClick={handleOpenScanner}
              className="adm-tls-hero-icon-wrap"
              aria-label="Open Waypoint Scan"
            >
              <img
                src="/assets/portal-tools/tools-icon-waypoint-scan.png"
                alt="Waypoint Scan app icon"
                className="adm-tls-hero-icon"
                draggable={false}
              />
            </button>
          </section>

          {/* Bottom Section: "Browse apps" + Open 2-Column App Row */}
          <section className="adm-tls-browse" aria-label="Browse apps">
            <div className="adm-tls-browse-header">
              <h2 className="adm-tls-browse-heading">{TOOLS_COPY.browseHeading}</h2>
              <div className="adm-tls-hdivider" aria-hidden="true" />
            </div>

            <div className="adm-tls-apps-row">
              {/* App 1: Waypoint Scan */}
              <article className="adm-tls-app-entry" data-testid="tools-app-scan">
                <button
                  type="button"
                  onClick={handleOpenScanner}
                  className="adm-tls-app-icon-btn"
                  aria-label="Open Waypoint Scan"
                >
                  <img
                    src={scanTool.iconSrc}
                    alt="Waypoint Scan"
                    className="adm-tls-app-icon"
                    draggable={false}
                  />
                </button>
                <div className="adm-tls-app-meta">
                  <h3 className="adm-tls-app-name">{scanTool.title}</h3>
                  <p className="adm-tls-app-desc">{scanTool.description}</p>
                  <button
                    type="button"
                    onClick={handleOpenScanner}
                    className="adm-tls-gold-btn is-compact"
                    data-testid="tools-browse-scan-btn"
                  >
                    {scanTool.ctaLabel}
                  </button>
                </div>
              </article>

              <div className="adm-tls-vdivider" aria-hidden="true" />

              {/* App 2: Waypoint Compare */}
              <article className="adm-tls-app-entry" data-testid="tools-app-compare">
                <button
                  type="button"
                  onClick={handleOpenCompare}
                  className="adm-tls-app-icon-btn"
                  aria-label="View Waypoint Compare"
                >
                  <img
                    src={compareTool.iconSrc}
                    alt="Waypoint Compare"
                    className="adm-tls-app-icon"
                    draggable={false}
                  />
                </button>
                <div className="adm-tls-app-meta">
                  <h3 className="adm-tls-app-name">{compareTool.title}</h3>
                  <p className="adm-tls-app-desc">{compareTool.description}</p>
                  <button
                    type="button"
                    onClick={handleOpenCompare}
                    title={
                      hasBothVersions
                        ? "Compare your linked IEP document versions"
                        : "Open Waypoint Compare"
                    }
                    className="adm-tls-gold-btn is-compact"
                    data-testid="tools-browse-compare-btn"
                  >
                    {compareTool.ctaLabel}
                  </button>
                </div>
              </article>
            </div>
          </section>
        </div>

        {/* ── QUIET BELOW-THE-FOLD ADDITIONAL PORTAL APPS ── */}
        <section className="adm-tls-below-fold" aria-label="Additional portal tools">
          <div className="adm-tls-browse-header">
            <h2 className="adm-tls-browse-heading text-[18px]">{TOOLS_COPY.moreAppsHeading}</h2>
            <div className="adm-tls-hdivider" aria-hidden="true" />
          </div>

          <div className="adm-tls-apps-row">
            <article className="adm-tls-app-entry">
              <div className="adm-tls-secondary-tile" aria-hidden="true">
                <FolderLock className="w-7 h-7" strokeWidth={1.7} />
              </div>
              <div className="adm-tls-app-meta">
                <h3 className="adm-tls-app-name text-[17px]">{vaultTool.title}</h3>
                <p className="adm-tls-app-desc">{vaultTool.description}</p>
                <button
                  type="button"
                  onClick={() => handleNavigatePortalTab("smart-docs", "/portal?tab=smart-docs")}
                  className="adm-tls-gold-btn is-compact"
                >
                  {vaultTool.ctaLabel}
                </button>
              </div>
            </article>

            <div className="adm-tls-vdivider" aria-hidden="true" />

            <article className="adm-tls-app-entry">
              <div className="adm-tls-secondary-tile" aria-hidden="true">
                <Calendar className="w-7 h-7" strokeWidth={1.7} />
              </div>
              <div className="adm-tls-app-meta">
                <h3 className="adm-tls-app-name text-[17px]">{briefingTool.title}</h3>
                <p className="adm-tls-app-desc">{briefingTool.description}</p>
                <button
                  type="button"
                  onClick={() => handleNavigatePortalTab("appointments", "/portal?tab=appointments")}
                  className="adm-tls-gold-btn is-compact"
                >
                  {briefingTool.ctaLabel}
                </button>
              </div>
            </article>
          </div>

          <div className="flex justify-end pt-2">
            <PageIdBadge id="PG-023-TLS" name="Tools" />
          </div>
        </section>
      </div>
    </ScopedErrorBoundary>
  );
}
