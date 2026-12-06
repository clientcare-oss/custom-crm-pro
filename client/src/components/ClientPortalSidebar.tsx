import React, { useId, useLayoutEffect, useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import {
  Compass, MessageSquare, CheckSquare, FolderOpen, Wrench,
  Briefcase, Calendar, StickyNote, Sun, Moon, LogOut, X, Scale,
  Home, Video, Sparkles, CheckCircle2, Lock, PenTool, GraduationCap,
  MapPin, RotateCcw, CreditCard, FileSignature, CircleParking, Gift, Star, PanelLeft, Pencil
} from "lucide-react";
import { VaultSafeIcon } from "@/components/ui/VaultSafeIcon";
import { ActionCenterIcon } from "@/components/ui/ActionCenterIcon";
import {
  TOUR_MODULES,
  ClientStage,
} from "./portal/portalModuleRegistry";
import { cn } from "@/lib/utils";
import "@/styles/admiraltyBridge.css";

const LOGO_URL = "/waypoint-logo.png";

export const NAV_ITEMS = [
  { id: "details",       icon: GraduationCap,    label: "My Students" },
  { id: "appointments",  icon: Calendar,         label: "Book a Session" },
  { id: "compass",       icon: Compass,          label: "Case Compass" },
  { id: "communication", icon: MessageSquare,    label: "Communication" },
  { id: "tasks",         icon: CheckSquare,      label: "Tasks" },
  { id: "parking-lot",   icon: CircleParking,    label: "Parking Lot" },
  { id: "smart-docs",    icon: VaultSafeIcon,    label: "Document Vault" },
  { id: "agreements",    icon: FileSignature,    label: "Agreements" },
  { id: "files",         icon: ActionCenterIcon, label: "Action Center" },
  { id: "tools",         icon: Wrench,           label: "Tools" },
  { id: "cases",         icon: Briefcase,        label: "Cases" },
  { id: "voyage-log",    icon: Video,            label: "Voyage Log" },
  { id: "financials",    icon: CreditCard,       label: "Billing & Payments" },
  { id: "referrals",     icon: Gift,             label: "Referrals" },
  { id: "renewal",       icon: Sparkles,         label: "Plan Renewal" },
  { id: "notes",         icon: StickyNote,       label: "Notes" },
  { id: "attorney",      icon: Scale,            label: "Legal Counsel" },
] as const;

export type NavId = typeof NAV_ITEMS[number]["id"] | string;

interface ClientPortalSidebarProps {
  activeTab: string;
  gentleGlide?: boolean;
  onSelectTab: (tab: any) => void;
  mobile?: boolean;
  onCloseMobile?: () => void;
  displayName: string;
  theme: string;
  onToggleTheme: () => void;
  onLogout: () => void;
  logoUrl?: string | null;
  hasAttorney?: boolean;
  navItems?: readonly { id: string; icon: any; label: string }[];
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  clientStage?: ClientStage;
  completedOnboardingSteps?: string[];
  // Exploration Mode Props
  isExplorationActive?: boolean;
  exploredTourIds?: string[];
  onStartTour?: () => void;
  onEndExploration?: () => void;
  onResetTour?: () => void;
  daysUntilPlanEnd?: number;
  onOpenProfile?: () => void;
}

export function ClientPortalSidebar({
  activeTab,
  gentleGlide = false,
  onSelectTab,
  mobile = false,
  onCloseMobile,
  displayName,
  theme,
  onToggleTheme,
  onLogout,
  logoUrl,
  hasAttorney = false,
  navItems,
  isCollapsed = false,
  onToggleCollapse,
  clientStage = "ACTIVE",
  completedOnboardingSteps = [],
  isExplorationActive = false,
  exploredTourIds = [],
  onStartTour,
  onEndExploration: _onEndExploration,
  onResetTour,
  daysUntilPlanEnd,
  onOpenProfile,
}: ClientPortalSidebarProps) {
  const [location, setLocation] = useLocation();
  const isWorkspace = location.startsWith("/projects/");
  const isLight = theme === "blue";
  const collapsedRail = isCollapsed && !mobile;

  // Per-instance SVG shader IDs (prevents hidden desktop/mobile duplicate-ID collisions)
  const rawUid = useId();
  const shaderUid = `cpb-${rawUid.replace(/[^a-zA-Z0-9]/g, "")}`;

  const navRef = useRef<HTMLElement>(null);
  const menuTrackRef = useRef<HTMLDivElement>(null);
  const monorailRef = useRef<HTMLDivElement>(null);
  const monorailAnimRef = useRef<Animation | null>(null);
  const monorailInitializedRef = useRef(false);
  const monorailGeoRef = useRef<{ x: number; y: number; height: number; width: number }>({
    x: 0,
    y: 0,
    height: 44,
    width: 0,
  });
  const monorailPulseTimerRef = useRef<number | null>(null);
  const navBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const isFirstRender = useRef(true);

  const [hoveredNavId, setHoveredNavId] = useState<string | null>(null);
  const monorailTargetId = hoveredNavId ?? activeTab;

  const triggerMonorailClickPulse = () => {
    const pillEl = monorailRef.current;
    if (!pillEl || isLight) return;
    if (monorailPulseTimerRef.current !== null) {
      window.clearTimeout(monorailPulseTimerRef.current);
      monorailPulseTimerRef.current = null;
    }
    pillEl.classList.remove("adm-nav-click-pulse");
    // Force reflow so rapid consecutive clicks restart the illumination cleanly
    void pillEl.offsetWidth;
    pillEl.classList.add("adm-nav-click-pulse");
    monorailPulseTimerRef.current = window.setTimeout(() => {
      pillEl.classList.remove("adm-nav-click-pulse");
      monorailPulseTimerRef.current = null;
    }, 560);
  };

  useEffect(() => {
    return () => {
      if (monorailPulseTimerRef.current !== null) {
        window.clearTimeout(monorailPulseTimerRef.current);
      }
      if (monorailAnimRef.current) {
        monorailAnimRef.current.cancel();
      }
    };
  }, []);

  // Auto-scroll sidebar to reveal and center whichever tab is activated from internal navigation
  useEffect(() => {
    if (!activeTab || !navRef.current) return;

    const nav = navRef.current;
    const timer = setTimeout(() => {
      const activeBtn = nav.querySelector<HTMLElement>(`[data-nav-id="${activeTab}"]`);
      if (!activeBtn) return;

      const navRect = nav.getBoundingClientRect();
      const btnRect = activeBtn.getBoundingClientRect();

      const isComfortablyVisible =
        btnRect.top >= navRect.top + 36 &&
        btnRect.bottom <= navRect.bottom - 36;

      if (!isComfortablyVisible) {
        const currentScrollTop = nav.scrollTop;
        const relativeTop = btnRect.top - navRect.top;
        const targetScrollTop =
          currentScrollTop + relativeTop - nav.clientHeight / 2 + btnRect.height / 2;

        nav.scrollTo({
          top: Math.max(0, targetScrollTop),
          behavior: isFirstRender.current ? "auto" : "smooth",
        });
      }

      isFirstRender.current = false;
    }, 70);

    return () => clearTimeout(timer);
  }, [activeTab, isCollapsed]);

  const totalTourCount = TOUR_MODULES.length || 6;
  const exploredCount = exploredTourIds.length;
  const isTourAllExplored = exploredCount >= totalTourCount;

  // Build Getting Started items based on clientStage (client sidebar items untouched)
  const isOnboardingOrPreSale =
    clientStage !== "ACTIVE" && clientStage !== "CLOSING" && clientStage !== "INACTIVE";

  const gettingStartedModules: Array<{
    id: string;
    icon: any;
    label: string;
    isCompleted: boolean;
    isCurrent: boolean;
  }> = [];

  if (isOnboardingOrPreSale) {
    if (clientStage === "DISCOVERY_SCHEDULED" || clientStage === "DISCOVERY_INQUIRY") {
      gettingStartedModules.push(
        { id: "discovery-call", icon: Calendar, label: "Discovery Call", isCompleted: false, isCurrent: activeTab === "discovery-call" },
        { id: "your-journey", icon: Sparkles, label: "Your Journey", isCompleted: false, isCurrent: activeTab === "your-journey" },
        { id: "explore-portal", icon: MapPin, label: "Explore Your Portal", isCompleted: isTourAllExplored, isCurrent: activeTab === "explore-portal" }
      );
    } else if (
      clientStage === "DISCOVERY_COMPLETED" ||
      clientStage === "PLAN_SELECTION" ||
      clientStage === "PAYMENT_PENDING"
    ) {
      gettingStartedModules.push(
        { id: "discovery-call", icon: CheckCircle2, label: "Discovery Call", isCompleted: true, isCurrent: activeTab === "discovery-call" },
        { id: "choose-support", icon: Sparkles, label: "Choose Support", isCompleted: false, isCurrent: activeTab === "choose-support" },
        { id: "your-journey", icon: Compass, label: "Your Journey", isCompleted: false, isCurrent: activeTab === "your-journey" },
        { id: "explore-portal", icon: MapPin, label: "Explore Your Portal", isCompleted: isTourAllExplored, isCurrent: activeTab === "explore-portal" }
      );
    } else if (clientStage === "ONBOARDING") {
      const agreementsDone = completedOnboardingSteps.includes("agreements");
      const studentSetupDone = completedOnboardingSteps.includes("student-setup");
      const recordsDone = completedOnboardingSteps.includes("upload-records");
      const intakeDone = completedOnboardingSteps.includes("advocacy-intake");

      gettingStartedModules.push(
        { id: "discovery-call", icon: CheckCircle2, label: "Discovery Call", isCompleted: true, isCurrent: activeTab === "discovery-call" },
        { id: "choose-support", icon: CheckCircle2, label: "Support Selected", isCompleted: true, isCurrent: activeTab === "choose-support" },
        { id: "agreements", icon: agreementsDone ? CheckCircle2 : PenTool, label: "Agreements", isCompleted: agreementsDone, isCurrent: activeTab === "agreements" },
        { id: "student-setup", icon: studentSetupDone ? CheckCircle2 : GraduationCap, label: "Student Setup", isCompleted: studentSetupDone, isCurrent: activeTab === "student-setup" },
        { id: "upload-records", icon: recordsDone ? CheckCircle2 : FolderOpen, label: "Upload Records", isCompleted: recordsDone, isCurrent: activeTab === "upload-records" },
        { id: "advocacy-intake", icon: intakeDone ? CheckCircle2 : CheckSquare, label: "Advocacy Intake", isCompleted: intakeDone, isCurrent: activeTab === "advocacy-intake" },
        { id: "explore-portal", icon: MapPin, label: "Explore Your Portal", isCompleted: isTourAllExplored, isCurrent: activeTab === "explore-portal" }
      );
    }
  }

  // Regular nav items filtered by attorney / custom props - Plan Renewal shown with daysRemaining badge
  const daysRemaining = daysUntilPlanEnd ?? 45;
  const rawItems = navItems || NAV_ITEMS.filter(({ id }) => id !== "attorney" || hasAttorney);
  const baseItems: Array<{ id: string; icon: any; label: string; badge?: string }> = rawItems.map(
    (item) => {
      if (item.id === "renewal") {
        return {
          ...item,
          badge: `${daysRemaining}d`,
        };
      }
      return item;
    }
  );

  // Exact 120fps Web Animations API GPU Monorail Slider synced from Advocate Sidebar
  useLayoutEffect(() => {
    const syncMonorail = (instant = false) => {
      const trackEl = menuTrackRef.current;
      const pillEl = monorailRef.current;
      const btnEl = monorailTargetId ? navBtnRefs.current[monorailTargetId] : null;
      if (!trackEl || !pillEl) return;

      if (isLight || !btnEl || trackEl.offsetWidth === 0) {
        pillEl.style.opacity = "0";
        return;
      }

      const trackRect = trackEl.getBoundingClientRect();
      const btnRect = btnEl.getBoundingClientRect();
      const targetH = btnRect.height;
      const targetW = btnRect.width;
      if (targetH === 0) return;

      const targetX = collapsedRail ? btnRect.left - trackRect.left : 0;
      const targetY = btnRect.top - trackRect.top;

      pillEl.style.height = `${targetH}px`;
      pillEl.style.width = collapsedRail && targetW > 0 ? `${targetW}px` : "";
      pillEl.style.right = collapsedRail ? "auto" : "0";
      pillEl.style.borderRadius = collapsedRail ? "6px" : "2px 0 0 2px";
      pillEl.style.opacity = "1";

      const prefersReduced =
        typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

      // Read LIVE mid-flight GPU position if an animation is already running
      let fromX = monorailGeoRef.current.x;
      let fromY = monorailGeoRef.current.y;
      if (monorailAnimRef.current && monorailInitializedRef.current) {
        try {
          const matrix = new DOMMatrixReadOnly(getComputedStyle(pillEl).transform);
          fromX = matrix.m41;
          fromY = matrix.m42;
        } catch {
          // fallback to last recorded coordinates
        }
      }

      if (monorailAnimRef.current) {
        monorailAnimRef.current.cancel();
        monorailAnimRef.current = null;
      }

      const targetTransform = `translate3d(${targetX}px, ${targetY}px, 0)`;
      const deltaY = Math.abs(targetY - fromY);
      const shouldAnimate =
        !instant &&
        !prefersReduced &&
        monorailInitializedRef.current &&
        deltaY > 1 &&
        typeof pillEl.animate === "function";

      monorailGeoRef.current = { x: targetX, y: targetY, height: targetH, width: targetW };
      pillEl.style.transform = targetTransform;

      if (shouldAnimate) {
        const duration = hoveredNavId
          ? Math.round(Math.min(250, Math.max(145, 130 + deltaY * 0.24)))
          : gentleGlide
            ? Math.round(Math.min(540, Math.max(420, 390 + deltaY * 0.35)))
            : Math.round(Math.min(340, Math.max(200, 180 + deltaY * 0.30)));
        const anim = pillEl.animate(
          [
            { transform: `translate3d(${fromX}px, ${fromY}px, 0)` },
            { transform: targetTransform },
          ],
          {
            duration,
            easing: gentleGlide ? "cubic-bezier(0.25, 0.9, 0.32, 1)" : "cubic-bezier(0.22, 1, 0.36, 1)",
            fill: "none",
          }
        );
        monorailAnimRef.current = anim;
        anim.onfinish = () => {
          if (monorailAnimRef.current === anim) monorailAnimRef.current = null;
        };
      }

      monorailInitializedRef.current = true;
    };

    syncMonorail(false);

    const trackEl = menuTrackRef.current;
    if (!trackEl || typeof ResizeObserver === "undefined") return;
    let prevWidth = trackEl.offsetWidth;
    const ro = new ResizeObserver(() => {
      const nextWidth = trackEl.offsetWidth;
      if (nextWidth > 0 && nextWidth !== prevWidth) {
        const wasHidden = prevWidth === 0;
        prevWidth = nextWidth;
        if (wasHidden) monorailInitializedRef.current = false;
        syncMonorail(true);
      }
    });
    ro.observe(trackEl);
    return () => ro.disconnect();
  }, [
    monorailTargetId,
    hoveredNavId,
    collapsedRail,
    isLight,
    baseItems.length,
    gettingStartedModules.length,
    exploredCount,
  ]);

  const handleSelectItem = (id: string) => {
    triggerMonorailClickPulse();
    onSelectTab(id);
    if (onCloseMobile) onCloseMobile();
  };

  // Exact Advocate 3D Chiseled Solid-Brass Gold Icon Shader style helper
  const getBrassIconStyle = (highlighted: boolean): React.CSSProperties | undefined => {
    if (isLight) return undefined;
    return {
      stroke: `url(#${shaderUid}-${highlighted ? "grad-active" : "grad"})`,
      filter: `url(#${shaderUid}-${highlighted ? "3d-active" : "3d"})`,
    };
  };

  return (
    <div
      className={cn(
        "relative flex flex-col h-full transition-all duration-300 ease-in-out overflow-hidden shadow-2xl select-none",
        isLight ? "bg-white border-r border-slate-200" : "adm-sidebar-surface border-r-0",
        mobile ? "w-[236px]" : isCollapsed ? "w-20" : "w-[216px] shrink-0"
      )}
    >
      {/* Hidden Per-Instance SVG Shader Definitions: 3D Chiseled Solid-Brass Embossed Hardware Icons */}
      {!isLight && (
        <svg
          aria-hidden="true"
          width="0"
          height="0"
          className="fixed pointer-events-none opacity-0"
          style={{ position: "fixed", width: 0, height: 0 }}
        >
          <defs>
            <linearGradient id={`${shaderUid}-grad`} gradientUnits="userSpaceOnUse" x1="0" y1="2" x2="0" y2="22">
              <stop offset="0%" stopColor="#FFF7D6" />
              <stop offset="28%" stopColor="#F5D57E" />
              <stop offset="65%" stopColor="#CF9D42" />
              <stop offset="100%" stopColor="#8A601B" />
            </linearGradient>

            <linearGradient id={`${shaderUid}-grad-active`} gradientUnits="userSpaceOnUse" x1="0" y1="2" x2="0" y2="22">
              <stop offset="0%" stopColor="#FFFDEC" />
              <stop offset="30%" stopColor="#FCE190" />
              <stop offset="68%" stopColor="#E1B14E" />
              <stop offset="100%" stopColor="#A67624" />
            </linearGradient>

            <filter id={`${shaderUid}-3d`} x="-35%" y="-35%" width="170%" height="185%">
              <feDropShadow dx="0" dy="2.4" stdDeviation="1.6" floodColor="#000000" floodOpacity="0.92" result="castShadow" />
              <feOffset in="SourceAlpha" dx="0" dy="1.05" result="extrudeOff" />
              <feFlood floodColor="#3A2406" floodOpacity="0.95" result="extrudeColor" />
              <feComposite in="extrudeColor" in2="extrudeOff" operator="in" result="extrudeLip" />
              <feGaussianBlur in="SourceAlpha" stdDeviation="0.55" result="blurAlpha" />
              <feSpecularLighting
                in="blurAlpha"
                surfaceScale="2.6"
                specularConstant="1.15"
                specularExponent="22"
                lightingColor="#FFF8DC"
                result="specLight"
              >
                <feDistantLight azimuth="238" elevation="56" />
              </feSpecularLighting>
              <feComposite in="specLight" in2="SourceAlpha" operator="in" result="specClipped" />
              <feMerge>
                <feMergeNode in="castShadow" />
                <feMergeNode in="extrudeLip" />
                <feMergeNode in="SourceGraphic" />
                <feMergeNode in="specClipped" />
              </feMerge>
            </filter>

            <filter id={`${shaderUid}-3d-active`} x="-55%" y="-55%" width="210%" height="210%">
              <feGaussianBlur in="SourceAlpha" stdDeviation="3.4" result="haloBlur" />
              <feFlood floodColor="#F6C15A" floodOpacity="0.62" result="haloColor" />
              <feComposite in="haloColor" in2="haloBlur" operator="in" result="warmHalo" />
              <feDropShadow dx="0" dy="2.4" stdDeviation="1.6" floodColor="#000000" floodOpacity="0.92" result="castShadow" />
              <feOffset in="SourceAlpha" dx="0" dy="1.1" result="extrudeOff" />
              <feFlood floodColor="#462B07" floodOpacity="0.96" result="extrudeColor" />
              <feComposite in="extrudeColor" in2="extrudeOff" operator="in" result="extrudeLip" />
              <feGaussianBlur in="SourceAlpha" stdDeviation="0.55" result="blurAlpha" />
              <feSpecularLighting
                in="blurAlpha"
                surfaceScale="2.8"
                specularConstant="1.35"
                specularExponent="20"
                lightingColor="#FFFCE8"
                result="specLight"
              >
                <feDistantLight azimuth="238" elevation="58" />
              </feSpecularLighting>
              <feComposite in="specLight" in2="SourceAlpha" operator="in" result="specClipped" />
              <feMerge>
                <feMergeNode in="warmHalo" />
                <feMergeNode in="castShadow" />
                <feMergeNode in="extrudeLip" />
                <feMergeNode in="SourceGraphic" />
                <feMergeNode in="specClipped" />
              </feMerge>
            </filter>
          </defs>
        </svg>
      )}

      {/* ── Header: Satin-Brass Top Bezel + 3D Moon Medallion + Logo & Wordmark + Leather Crease ── */}
      <div
        data-slot="sidebar-header"
        className={cn(
          "flex flex-col items-center transition-colors duration-300 relative z-40 overflow-visible",
          isLight ? "border-b border-slate-200 bg-slate-50/50 pt-3.5 pb-2.5" : "bg-transparent border-b-0 pt-4 pb-3.5",
          collapsedRail ? "px-2" : "px-4"
        )}
      >
        {/* Top machined satin-brass bezel rail matching Advocate Sidebar */}
        {!isLight && <div aria-hidden="true" className="adm-sidebar-top-bezel" />}

        {!collapsedRail ? (
          <div className="relative w-full flex flex-col items-center justify-center pt-1 pb-0.5">
            {/* Circular 3D Moon Medallion Light/Dark Toggle (exact Advocate Sidebar match) */}
            <button
              onClick={onToggleTheme}
              className={cn(
                "absolute top-0 left-0 w-9 h-9 rounded-full flex items-center justify-center overflow-hidden transition-all duration-300 cursor-pointer z-20",
                isLight
                  ? "border border-amber-500/50 bg-white text-slate-700 hover:bg-slate-50 hover:border-amber-500 shadow-md"
                  : "adm-moon-medallion text-[#E6CE94] hover:brightness-115"
              )}
              title={isLight ? "Switch to dark mode" : "Switch to light mode"}
              aria-label="Toggle theme"
            >
              <Sun
                className={cn(
                  "absolute h-4 w-4 text-amber-500 transition-all duration-300 transform",
                  isLight
                    ? "translate-y-0 rotate-0 scale-100 opacity-100"
                    : "translate-y-6 -rotate-90 scale-50 opacity-0"
                )}
              />
              <Moon
                strokeWidth={0}
                className={cn(
                  "absolute h-[18px] w-[18px] fill-current drop-shadow-[0_1px_4px_rgba(0,0,0,0.75)] transition-all duration-300 transform",
                  !isLight
                    ? "translate-y-0 rotate-0 scale-100 opacity-100"
                    : "-translate-y-6 rotate-90 scale-50 opacity-0"
                )}
              />
            </button>

            {/* Collapse / Close / Back to CRM hardware utility buttons at top right */}
            <div className="absolute top-0.5 right-0 flex items-center gap-1 z-20">
              {isWorkspace && (
                <button
                  onClick={() => setLocation("/projects")}
                  className={cn(
                    "h-7 w-7 flex items-center justify-center rounded-[7px] transition-all cursor-pointer",
                    isLight
                      ? "border bg-amber-500/10 border-amber-500/25 text-amber-700 hover:bg-amber-500/20"
                      : "adm-sidebar-util-btn text-[#E0B86C] hover:text-[#FFF3CC]"
                  )}
                  title="Back to CRM Dashboard"
                  aria-label="Back to CRM Dashboard"
                >
                  <Home className="h-3.5 w-3.5" />
                </button>
              )}

              {mobile ? (
                <button
                  onClick={onCloseMobile}
                  className={cn(
                    "h-7 w-7 flex items-center justify-center rounded-[7px] transition-all cursor-pointer",
                    isLight
                      ? "text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                      : "adm-sidebar-util-btn text-[#dce5f2] hover:text-[#fff3cc]"
                  )}
                  title="Close navigation"
                  aria-label="Close navigation"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : onToggleCollapse ? (
                <button
                  onClick={onToggleCollapse}
                  className={cn(
                    "h-7 w-7 flex items-center justify-center rounded-[7px] transition-all focus:outline-none focus-visible:ring-1 focus-visible:ring-[#D4AF37] cursor-pointer",
                    isLight
                      ? "text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                      : "adm-sidebar-util-btn text-[#dce5f2] hover:text-[#fff3cc]"
                  )}
                  title="Collapse navigation"
                  aria-label="Collapse navigation"
                >
                  <PanelLeft className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </div>

            {/* Waypoint Advocates Crest & Client Portal Wordmark (Exact Advocate 88px Logo Proportions) */}
            <div className="flex flex-col items-center gap-1.5 w-full pt-2">
              <img
                src={logoUrl || LOGO_URL}
                alt="Waypoint Advocates"
                className="h-[88px] w-[88px] object-contain drop-shadow-[0_10px_22px_rgba(0,0,0,0.88)]"
              />
              <div className="flex flex-col items-center leading-none w-full">
                <span
                  className={cn(
                    "font-serif tracking-[0.26em] text-[18px] leading-none font-bold uppercase select-none drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)] pl-1",
                    isLight ? "text-amber-800" : "text-[#FAF5E8]"
                  )}
                >
                  WAYPOINT
                </span>
                <div className="flex items-center justify-center gap-2 select-none leading-none mt-[3px]">
                  {!isLight && (
                    <span aria-hidden="true" className="h-[1px] w-5 bg-gradient-to-r from-transparent to-[#d8c49a]/80" />
                  )}
                  <span
                    className={cn(
                      "tracking-[0.22em] text-[9px] leading-none font-semibold uppercase drop-shadow-[0_1px_4px_rgba(0,0,0,0.75)] pl-0.5 whitespace-nowrap",
                      isLight ? "text-slate-500" : "text-[#D2DCEF]"
                    )}
                  >
                    CLIENT PORTAL
                  </span>
                  {!isLight && (
                    <span aria-hidden="true" className="h-[1px] w-5 bg-gradient-to-l from-transparent to-[#d8c49a]/80" />
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* Collapsed Icon-Rail Header (matching Advocate Sidebar) */
          <div className="flex flex-col items-center justify-center py-0.5 gap-2.5 w-full">
            <img
              src={logoUrl || LOGO_URL}
              alt="Waypoint Advocates"
              className="h-9 w-9 object-contain drop-shadow-[0_4px_10px_rgba(0,0,0,0.75)]"
            />
            <button
              onClick={onToggleTheme}
              className={cn(
                "relative w-8 h-8 rounded-full flex items-center justify-center overflow-hidden transition-all duration-300 cursor-pointer",
                isLight
                  ? "border border-amber-500/50 bg-white text-slate-700 hover:bg-slate-50 shadow-sm"
                  : "adm-moon-medallion text-[#E6CE94] hover:brightness-115"
              )}
              title={isLight ? "Switch to dark mode" : "Switch to light mode"}
              aria-label="Toggle theme"
            >
              <Sun
                className={cn(
                  "absolute h-3.5 w-3.5 text-amber-500 transition-all duration-300 transform",
                  isLight
                    ? "translate-y-0 rotate-0 scale-100 opacity-100"
                    : "translate-y-6 -rotate-90 scale-50 opacity-0"
                )}
              />
              <Moon
                strokeWidth={0}
                className={cn(
                  "absolute h-4 w-4 fill-current drop-shadow-[0_1px_4px_rgba(0,0,0,0.75)] transition-all duration-300 transform",
                  !isLight
                    ? "translate-y-0 rotate-0 scale-100 opacity-100"
                    : "-translate-y-6 rotate-90 scale-50 opacity-0"
                )}
              />
            </button>
            {isWorkspace && (
              <button
                onClick={() => setLocation("/projects")}
                className={cn(
                  "h-7 w-7 rounded-[7px] transition-all flex items-center justify-center cursor-pointer",
                  isLight
                    ? "border bg-amber-500/10 border-amber-500/25 text-amber-700 hover:bg-amber-500/20"
                    : "adm-sidebar-util-btn text-[#E0B86C] hover:text-[#FFF3CC]"
                )}
                title="Back to CRM"
              >
                <Home className="h-3.5 w-3.5" />
              </button>
            )}
            {onToggleCollapse && (
              <button
                onClick={onToggleCollapse}
                className={cn(
                  "h-7 w-7 flex items-center justify-center rounded-[7px] transition-all cursor-pointer",
                  isLight
                    ? "text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                    : "adm-sidebar-util-btn text-[#dce5f2] hover:text-[#fff3cc]"
                )}
                title="Expand navigation"
                aria-label="Expand navigation"
              >
                <PanelLeft className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}

        {/* Sculpted horizontal debossed leather crease below header */}
        {!isLight && <div aria-hidden="true" className="adm-sidebar-leather-crease" />}
      </div>

      {/* ── Nav Bay: Recessed Leather Viewport + Full-Bleed 3D Monorail Sliding Glider ── */}
      <div
        data-slot="sidebar-content"
        className={cn(
          "flex-1 min-h-0 flex flex-col overflow-hidden relative",
          !isLight && "adm-sidebar-nav-bay pt-[10px]"
        )}
      >
        <nav
          ref={navRef}
          className={cn(
            "flex-1 min-h-0 overflow-y-auto scroll-smooth",
            isLight
              ? "px-2.5 py-3 space-y-1 custom-scrollbar"
              : cn(
                  "adm-sidebar-nav-scroll px-0 py-1.5",
                  collapsedRail && "adm-sidebar-nav-scroll-collapsed"
                )
          )}
        >
          <div
            ref={menuTrackRef}
            onMouseLeave={() => setHoveredNavId(null)}
            className="relative"
          >
            {/* Floating Sculpted 3D Monorail Slider Carriage (120fps Web Animations API GPU glide) */}
            {!isLight && (
              <div
                ref={monorailRef}
                aria-hidden="true"
                data-testid="client-portal-monorail-pill"
                className={cn(
                  "adm-nav-active adm-nav-monorail",
                  collapsedRail && "adm-nav-monorail-collapsed"
                )}
              />
            )}

            {/* ── 1. GETTING STARTED CONDITIONAL SIDEBAR GROUP (Client items untouched) ── */}
            {isOnboardingOrPreSale && gettingStartedModules.length > 0 && (
              <div className="space-y-1 pb-2 relative z-10">
                {!collapsedRail && (
                  <div className={cn("py-1 flex items-center justify-between", isLight ? "px-3" : "pl-7 pr-5")}>
                    <span
                      className={cn(
                        "text-[9.5px] font-extrabold uppercase tracking-widest font-mono",
                        isLight ? "text-amber-800" : "text-[#F8D279]"
                      )}
                    >
                      Getting Started
                    </span>
                    <span className="h-1.5 w-1.5 rounded-full bg-[#F8D279] animate-pulse" />
                  </div>
                )}

                {gettingStartedModules.map(({ id, icon: Icon, label, isCompleted }) => {
                  const isActive = activeTab === id;
                  const isHighlighted = !isLight ? monorailTargetId === id : isActive;
                  const isTourItem = id === "explore-portal";

                  if (isTourItem) {
                    return (
                      <button
                        key={id}
                        ref={(el) => {
                          navBtnRefs.current[id] = el;
                        }}
                        data-nav-id={id}
                        onMouseEnter={() => setHoveredNavId(id)}
                        onFocus={() => setHoveredNavId(id)}
                        onBlur={() => setHoveredNavId((prev) => (prev === id ? null : prev))}
                        onClick={() => handleSelectItem(id)}
                        title={collapsedRail ? label : undefined}
                        className={cn(
                          "relative z-10 w-full flex flex-col transition-colors duration-150 text-left cursor-pointer",
                          collapsedRail
                            ? "items-center justify-center w-[38px] h-[38px] mx-auto rounded-[6px] p-0"
                            : isLight
                              ? "rounded-lg px-3 py-2"
                              : "pl-7 pr-5 py-2.5 rounded-none",
                          isLight
                            ? isActive
                              ? "bg-amber-500/15 border border-amber-500/50 text-amber-900 font-semibold shadow-sm"
                              : "border border-slate-200/80 bg-white hover:bg-slate-50 text-slate-800"
                            : isHighlighted
                              ? "text-[#FAF7EE] font-semibold"
                              : "text-[#D7E1F2] font-normal"
                        )}
                      >
                        <div className={cn("w-full flex items-center", collapsedRail ? "justify-center" : "gap-3.5")}>
                          <Icon
                            style={!isLight ? getBrassIconStyle(isHighlighted) : undefined}
                            className={cn(
                              "shrink-0 transition-transform",
                              collapsedRail ? "h-[21px] w-[21px]" : "h-[20px] w-[20px]",
                              isLight
                                ? isActive
                                  ? "text-amber-700"
                                  : "text-emerald-500"
                                : isHighlighted
                                  ? "adm-portal-brass-icon-active"
                                  : "adm-portal-brass-icon"
                            )}
                          />

                          {!collapsedRail && (
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between">
                                <span className="text-[13.5px] font-semibold truncate drop-shadow-[0_1px_3px_rgba(0,0,0,0.8)]">
                                  {label}
                                </span>
                                <div className="flex items-center gap-1 shrink-0">
                                  {isTourAllExplored && (
                                    <span className="text-[10px] text-emerald-400 font-bold ml-1">✓</span>
                                  )}
                                  <span
                                    role="button"
                                    tabIndex={0}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onResetTour?.();
                                    }}
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter" || e.key === " ") {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        onResetTour?.();
                                      }
                                    }}
                                    title="Reset & Replay Tour"
                                    className="p-1 rounded-md hover:bg-white/10 text-white/50 hover:text-amber-300 transition-colors cursor-pointer"
                                  >
                                    <RotateCcw className="h-3 w-3" />
                                  </span>
                                </div>
                              </div>

                              {/* Progress Bar Directly Inside Item */}
                              <div className="mt-1.5 space-y-1">
                                <div className="relative h-1.5 w-full bg-slate-900/90 rounded-full border border-white/10">
                                  <div
                                    className="absolute top-0 left-0 h-full bg-emerald-400/40 rounded-full blur-[2px] transition-all duration-500 pointer-events-none"
                                    style={{
                                      width: `${Math.max(16, Math.min(100, (exploredCount / totalTourCount) * 100))}%`,
                                    }}
                                  />
                                  <div
                                    className="relative h-full bg-gradient-to-r from-emerald-500 to-emerald-400 rounded-full shadow-[0_0_8px_rgba(52,211,153,0.7)] transition-all duration-500"
                                    style={{
                                      width: `${Math.max(16, Math.min(100, (exploredCount / totalTourCount) * 100))}%`,
                                    }}
                                  />
                                </div>
                                <div className="flex items-center justify-between text-[10px]">
                                  <span className={cn("font-mono text-[9.5px]", isLight ? "text-slate-500" : "text-[#B9CDE3]")}>
                                    {isTourAllExplored
                                      ? "Portal Explored ✓"
                                      : `${exploredCount}/${totalTourCount} explored`}
                                  </span>
                                  <span className="text-emerald-400 font-mono text-[9px] font-bold">
                                    {Math.round((exploredCount / totalTourCount) * 100)}%
                                  </span>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  }

                  // Standard Getting Started items
                  return (
                    <button
                      key={id}
                      ref={(el) => {
                        navBtnRefs.current[id] = el;
                      }}
                      data-nav-id={id}
                      onMouseEnter={() => setHoveredNavId(id)}
                      onFocus={() => setHoveredNavId(id)}
                      onBlur={() => setHoveredNavId((prev) => (prev === id ? null : prev))}
                      onClick={() => handleSelectItem(id)}
                      title={collapsedRail ? label : undefined}
                      className={cn(
                        "relative z-10 cursor-pointer transition-colors duration-150 flex items-center select-none",
                        collapsedRail
                          ? "w-[38px] h-[38px] mx-auto justify-center rounded-[6px] p-0"
                          : isLight
                            ? "h-9 w-full rounded-lg gap-2.5 px-3 text-left text-xs"
                            : "h-[42px] w-full pl-7 pr-5 rounded-none gap-3.5 text-left text-[13.5px]",
                        isLight
                          ? isActive
                            ? "bg-amber-500/15 border border-amber-500/50 text-amber-900 font-semibold shadow-sm"
                            : isCompleted
                              ? "text-emerald-700 hover:bg-emerald-50 border border-transparent font-medium"
                              : "text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-transparent font-medium"
                          : isHighlighted
                            ? "text-[#FAF7EE] font-semibold"
                            : isCompleted
                              ? "text-emerald-300/90 font-medium"
                              : "text-[#D7E1F2] font-normal"
                      )}
                    >
                      <Icon
                        style={!isLight && !isCompleted ? getBrassIconStyle(isHighlighted) : undefined}
                        className={cn(
                          "shrink-0 transition-transform",
                          collapsedRail ? "h-[20px] w-[20px]" : "h-[19px] w-[19px]",
                          isCompleted
                            ? "text-emerald-400 drop-shadow-[0_1px_3px_rgba(0,0,0,0.8)]"
                            : isLight
                              ? isActive
                                ? "text-amber-700"
                                : "text-slate-400"
                              : isHighlighted
                                ? "adm-portal-brass-icon-active"
                                : "adm-portal-brass-icon"
                        )}
                      />
                      {!collapsedRail && (
                        <span
                          className={cn(
                            "truncate flex-1 flex items-center justify-between tracking-[0.015em]",
                            !isLight && "drop-shadow-[0_1px_3px_rgba(0,0,0,0.8)]"
                          )}
                        >
                          <span>{label}</span>
                          {isCompleted && <span className="text-[10px] text-emerald-400 font-bold ml-1">✓</span>}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {/* ── 2. PERMANENT WORKSPACE MODULES (Client Sidebar Items 100% Preserved) ── */}
            <div
              className={cn(
                "relative z-10",
                isLight ? "space-y-1" : "space-y-[5px]",
                isOnboardingOrPreSale && gettingStartedModules.length > 0
                  ? isLight
                    ? "pt-1.5 border-t border-slate-200"
                    : "pt-2 border-t border-[#1e3554]/60"
                  : ""
              )}
            >
              {!collapsedRail && isOnboardingOrPreSale && (
                <div className={cn("py-1", isLight ? "px-3" : "pl-7 pr-5")}>
                  <span
                    className={cn(
                      "text-[9.5px] font-bold uppercase tracking-wider font-mono",
                      isLight ? "text-slate-400" : "text-[#A5C1E5]"
                    )}
                  >
                    Workspaces
                  </span>
                </div>
              )}

              {baseItems.map((item) => {
                const { id, icon: Icon, label, badge } = item;
                const isActive = activeTab === id;
                const isHighlighted = !isLight ? monorailTargetId === id : isActive;
                const isTourTarget = isExplorationActive && TOUR_MODULES.some((m) => m.id === id);
                const isUnexplored = isTourTarget && !exploredTourIds.includes(id);

                return (
                  <button
                    key={id}
                    ref={(el) => {
                      navBtnRefs.current[id] = el;
                    }}
                    data-nav-id={id}
                    data-active={isActive ? "true" : undefined}
                    onMouseEnter={() => setHoveredNavId(id)}
                    onFocus={() => setHoveredNavId(id)}
                    onBlur={() => setHoveredNavId((prev) => (prev === id ? null : prev))}
                    onClick={() => handleSelectItem(id)}
                    title={collapsedRail ? label : undefined}
                    className={cn(
                      "relative z-10 cursor-pointer transition-colors duration-150 flex items-center select-none",
                      collapsedRail
                        ? "w-[38px] h-[38px] mx-auto justify-center gap-0 rounded-[6px] p-0"
                        : isLight
                          ? "h-10 w-full rounded-lg gap-3 px-3 text-left"
                          : "h-[44px] w-full pl-6 pr-3.5 rounded-none gap-3 text-left",
                      isLight
                        ? isActive
                          ? "bg-amber-500/15 border border-amber-500/50 text-amber-900 font-semibold shadow-sm"
                          : "text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-transparent font-medium"
                        : isHighlighted
                          ? "text-[#FAF7EE] font-semibold"
                          : "text-[#D7E1F2] font-normal"
                    )}
                  >
                    <Icon
                      style={!isLight ? getBrassIconStyle(isHighlighted) : undefined}
                      className={cn(
                        "shrink-0 transition-transform",
                        collapsedRail ? "h-[21px] w-[21px]" : "h-[21px] w-[21px]",
                        isLight
                          ? isActive
                            ? "text-amber-700 scale-105"
                            : "text-slate-400"
                          : isHighlighted
                            ? "adm-portal-brass-icon-active"
                            : "adm-portal-brass-icon",
                        id === "plan-transition" && isActive ? "animate-spin-slow" : ""
                      )}
                    />
                    {!collapsedRail && (
                      <span
                        className={cn(
                          "truncate flex-1 flex items-center justify-between tracking-[0.015em]",
                          isLight ? "text-[13.5px]" : "text-[14px] drop-shadow-[0_1px_3px_rgba(0,0,0,0.8)]"
                        )}
                      >
                        <span className="truncate">
                          {label === "Details" || label === "Student Workspace" ? "My Students" : label}
                        </span>
                        <span className="flex items-center gap-1.5 shrink-0 ml-1">
                          {badge && (
                            <span
                              className={cn(
                                "text-[10px] px-1.5 py-0.5 rounded-full font-mono font-bold",
                                isLight
                                  ? "bg-amber-100 text-amber-800 border border-amber-300"
                                  : "bg-[#1a2f4d]/90 text-[#F8D279] border border-[#d4af37]/45 shadow-xs"
                              )}
                            >
                              {badge}
                            </span>
                          )}
                          {isUnexplored && (
                            <span className="text-emerald-400 font-bold text-base leading-none" title="Unexplored area">
                              •
                            </span>
                          )}
                          {isOnboardingOrPreSale &&
                            (id === "details" || id === "smart-docs" || id === "files" || id === "tasks" || id === "tools") && (
                              <Lock className={cn("h-3 w-3", isLight ? "text-slate-400" : "text-white/40")} />
                            )}
                        </span>
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </nav>
      </div>

      {/* ── Footer: Machined Admiralty Hardware Switch Deck (Matches Advocate Sidebar Footer) ── */}
      {isLight ? (
        <div
          data-slot="sidebar-footer"
          className="px-3 pb-3 pt-2.5 space-y-2 relative z-20 bg-slate-50 border-t border-slate-200"
        >
          {!isOnboardingOrPreSale && onStartTour && (
            <button
              onClick={onStartTour}
              title="Start Portal Tour"
              className={cn(
                "w-full flex items-center gap-2 rounded-md border border-emerald-500/30 bg-emerald-500/10 text-emerald-800 hover:bg-emerald-500/20 text-xs font-semibold py-1.5 px-2.5 transition-all shadow-sm cursor-pointer",
                collapsedRail ? "justify-center p-2 w-8 h-8 mx-auto shrink-0" : ""
              )}
            >
              <RotateCcw className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
              {!collapsedRail && <span>Portal Tour</span>}
            </button>
          )}

          {!collapsedRail ? (
            <div className="space-y-1.5">
              <div
                role="button"
                tabIndex={0}
                onClick={onOpenProfile}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onOpenProfile?.();
                  }
                }}
                title="Click to view and edit your Parent Profile"
                className="flex items-center h-9 rounded-md border border-slate-300 bg-white hover:border-[#D4AF37] hover:bg-amber-50/40 shadow-sm transition-all flex-1 text-left overflow-hidden group relative cursor-pointer select-none"
              >
                <div className="h-full px-2.5 flex items-center justify-center border-r border-slate-200 bg-slate-50 shrink-0">
                  <Star className="h-3.5 w-3.5 text-[#D8B467] fill-[#D8B467]/25 shrink-0 group-hover:scale-110 transition-transform" />
                </div>
                <div className="flex-1 flex items-center justify-between px-2.5 min-w-0">
                  <span className="text-[12.5px] font-serif font-medium tracking-wide truncate text-slate-800">
                    {displayName}
                  </span>
                  <Pencil className="h-3 w-3 text-[#D8B467] shrink-0 ml-1.5 opacity-0 group-hover:opacity-100 transition-opacity" />
                </div>
              </div>

              <div className="flex items-center justify-between gap-1.5 pt-0.5">
                {isWorkspace && (
                  <button
                    onClick={() => setLocation("/projects")}
                    title="Back to CRM"
                    className="flex items-center gap-1.5 h-8 px-2.5 rounded-md border bg-amber-500/10 border-amber-500/25 text-amber-700 hover:bg-amber-500/20 text-xs font-semibold transition-all cursor-pointer shadow-sm"
                  >
                    <Home className="h-3.5 w-3.5 shrink-0" />
                    <span>Back to CRM</span>
                  </button>
                )}

                <button
                  onClick={onLogout}
                  title="Logout"
                  className="flex items-center gap-1.5 h-8 px-2.5 rounded-md border bg-white border-slate-200 text-rose-600 hover:bg-rose-50 hover:border-rose-300 text-xs font-medium transition-all ml-auto cursor-pointer shadow-sm"
                >
                  <LogOut className="h-3.5 w-3.5 shrink-0" />
                  <span>Logout</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-1.5 w-full">
              <button
                type="button"
                onClick={onOpenProfile}
                title={`My Profile - ${displayName}`}
                className="w-8 h-8 rounded-md border border-slate-300 bg-white text-amber-600 shadow-sm flex items-center justify-center cursor-pointer transition-all"
              >
                <Star className="h-3.5 w-3.5 text-[#D8B467] fill-[#D8B467]/25" />
              </button>
              <button
                onClick={onLogout}
                title="Logout"
                className="w-8 h-8 rounded-md border border-slate-200 bg-white text-rose-600 shadow-sm flex items-center justify-center cursor-pointer transition-all"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      ) : (
        <div
          data-slot="sidebar-footer"
          data-testid="client-portal-footer-deck"
          className="relative z-20 shrink-0"
        >
          {/* Gleaming champagne-brass horizontal rail matching Advocate Sidebar */}
          <div aria-hidden="true" className="adm-sidebar-footer-rule" />

          {!collapsedRail ? (
            <div className="adm-portal-footer-deck">
              {/* Row 1: Sculpted Raised Admiralty Profile Bar (Matches Advocate "Byron Honea" bar) */}
              <button
                type="button"
                onClick={onOpenProfile}
                title="Click to view and edit your Parent Profile"
                className="adm-portal-footer-bar group"
              >
                <span className="relative z-10 w-8 h-full flex items-center justify-center shrink-0">
                  <Star
                    style={getBrassIconStyle(false)}
                    className="adm-portal-brass-icon h-[15px] w-[15px] shrink-0 group-hover:scale-105 transition-transform"
                  />
                </span>
                <span className="relative z-10 flex-1 min-w-0 flex items-center justify-between pr-2.5">
                  <span className="text-[12px] font-semibold tracking-[0.015em] truncate text-[#D7E1F2] group-hover:text-[#FAF7EE] drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)] transition-colors">
                    {displayName}
                  </span>
                  <Pencil
                    className="h-3 w-3 text-[#e4c583] shrink-0 ml-1.5 opacity-65 group-hover:opacity-100 group-hover:text-[#fff2c4] transition-all"
                  />
                </span>
              </button>

              {/* Row 2: Recessed Machined Mechanical Switch Bank (Portal Tour | [Back to CRM] | Logout) */}
              {(() => {
                const showTour = !isOnboardingOrPreSale && !!onStartTour;
                const keyCount = (showTour ? 1 : 0) + (isWorkspace ? 1 : 0) + 1;
                return (
                  <div
                    className="adm-portal-footer-tray"
                    style={{ gridTemplateColumns: `repeat(${keyCount}, minmax(0, 1fr))` }}
                  >
                    {showTour && (
                      <button
                        type="button"
                        onClick={onStartTour}
                        title="Start Portal Tour"
                        className="adm-portal-footer-key group"
                      >
                        <RotateCcw
                          style={getBrassIconStyle(false)}
                          className="adm-portal-brass-icon relative z-10 h-[15px] w-[15px] shrink-0 group-hover:scale-105"
                        />
                        <span className="adm-portal-footer-key-label">Portal Tour</span>
                      </button>
                    )}

                    {isWorkspace && (
                      <button
                        type="button"
                        onClick={() => setLocation("/projects")}
                        title="Back to CRM"
                        className="adm-portal-footer-key group"
                      >
                        <Home
                          style={getBrassIconStyle(false)}
                          className="adm-portal-brass-icon relative z-10 h-[15px] w-[15px] shrink-0 group-hover:scale-105"
                        />
                        <span className="adm-portal-footer-key-label">Back to CRM</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={onLogout}
                      title="Logout"
                      className="adm-portal-footer-key adm-portal-footer-key-danger group"
                    >
                      <LogOut
                        style={getBrassIconStyle(false)}
                        className="adm-portal-brass-icon relative z-10 h-[15px] w-[15px] shrink-0 group-hover:scale-105"
                      />
                      <span className="adm-portal-footer-key-label">Logout</span>
                    </button>
                  </div>
                );
              })()}
            </div>
          ) : (
            /* Collapsed Icon-Rail Machined Keycaps */
            <div className="flex flex-col items-center gap-2 py-2.5 px-2">
              <button
                type="button"
                onClick={onOpenProfile}
                title={`My Profile - ${displayName}`}
                className="adm-portal-footer-key-collapsed group"
              >
                <Star
                  style={getBrassIconStyle(false)}
                  className="adm-portal-brass-icon h-[18px] w-[18px] shrink-0 group-hover:scale-105"
                />
              </button>

              {!isOnboardingOrPreSale && onStartTour && (
                <button
                  type="button"
                  onClick={onStartTour}
                  title="Start Portal Tour"
                  className="adm-portal-footer-key-collapsed group"
                >
                  <RotateCcw
                    style={getBrassIconStyle(false)}
                    className="adm-portal-brass-icon h-[17px] w-[17px] shrink-0 group-hover:scale-105"
                  />
                </button>
              )}

              <button
                type="button"
                onClick={onLogout}
                title="Logout"
                className="adm-portal-footer-key-collapsed group"
              >
                <LogOut
                  style={getBrassIconStyle(false)}
                  className="adm-portal-brass-icon h-[17px] w-[17px] shrink-0 group-hover:scale-105"
                />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
