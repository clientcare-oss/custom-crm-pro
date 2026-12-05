import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  BookmarkPlus,
  Download,
  Loader2,
  Maximize,
  Minimize,
  Search,
  Upload,
  Volume2,
  VolumeX,
} from "lucide-react";
import { toast } from "sonner";
import PageIdBadge from "@/components/PageIdBadge";
import ScopedErrorBoundary from "@/components/ScopedErrorBoundary";
import { broadcastPageId, PORTAL_TAB_IDS } from "@/lib/pageIdRegistry";
import { trpc } from "@/lib/trpc";
import { VoyageProjectionScreen } from "@/components/portal/voyage/VoyageProjectionScreen";
import { VoyageFilmstripScrubber } from "@/components/portal/voyage/VoyageFilmstripScrubber";
import { VoyageMeetingDossier } from "@/components/portal/voyage/VoyageMeetingDossier";
import {
  filterVoyageRecordings,
  formatVoyageSubtitle,
  formatVoyageTime,
  mapDbVoyageLogsToRecordings,
  resolveActiveSavedMoment,
  resolveActiveSlideChapter,
  type RawDbVoyageLog,
  type VoyageSavedMoment,
} from "@/components/portal/voyage/voyageLogTypes";
import {
  computeVoyageViewportMetrics,
  type VoyageViewportMetrics,
} from "@/components/portal/voyage/voyageViewportFit";
import "@/styles/portalVoyageLog.css";

interface PortalVoyageLogTabProps {
  isAdminView?: boolean;
  isLight?: boolean;
  studentId?: number | null;
  studentName?: string;
}

/** 4K Beveled Champagne-Gold Play / Pause Triangle Icon matching Admiralty Cinema Hardware */
function GoldCinemaPlayIcon({ isPlaying }: { isPlaying: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 28 28"
      fill="none"
      className="w-[21px] h-[21px]"
      style={{ filter: "drop-shadow(0 2px 4px rgba(2, 8, 20, 0.88))" }}
    >
      <defs>
        <linearGradient id="admVoyageGoldPlayFace" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFF5D4" />
          <stop offset="46%" stopColor="#E6C377" />
          <stop offset="100%" stopColor="#A67E36" />
        </linearGradient>
        <linearGradient id="admVoyageGoldPlayStroke" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFF9E6" />
          <stop offset="100%" stopColor="#7C5A21" />
        </linearGradient>
      </defs>
      {isPlaying ? (
        <>
          <rect
            x="5.5"
            y="4.5"
            width="6"
            height="19"
            rx="1"
            fill="url(#admVoyageGoldPlayFace)"
            stroke="url(#admVoyageGoldPlayStroke)"
            strokeWidth="1"
          />
          <rect
            x="16.5"
            y="4.5"
            width="6"
            height="19"
            rx="1"
            fill="url(#admVoyageGoldPlayFace)"
            stroke="url(#admVoyageGoldPlayStroke)"
            strokeWidth="1"
          />
        </>
      ) : (
        <path
          d="M6 4.2C6 3.35 6.98 2.86 7.72 3.32L23.2 12.96C23.88 13.38 23.88 14.62 23.2 15.04L7.72 24.68C6.98 25.14 6 24.65 6 23.8V4.2Z"
          fill="url(#admVoyageGoldPlayFace)"
          stroke="url(#admVoyageGoldPlayStroke)"
          strokeWidth="1"
        />
      )}
    </svg>
  );
}

/** Miniature 3D Gold Arrow Marker beside the active meeting row */
function GoldRowArrowIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 14 16" fill="none" className="adm-voyage-active-arrow">
      <defs>
        <linearGradient id="admVoyageRowGold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFF3CE" />
          <stop offset="50%" stopColor="#DFBA6E" />
          <stop offset="100%" stopColor="#9C7430" />
        </linearGradient>
      </defs>
      <path d="M1.5 1.8L12.5 8L1.5 14.2V1.8Z" fill="url(#admVoyageRowGold)" />
    </svg>
  );
}

export default function PortalVoyageLogTab({
  isAdminView = false,
  studentId = null,
  studentName = "Student",
}: PortalVoyageLogTabProps) {
  // Query backend voyage logs from database
  const { data: dbLogs, refetch } = trpc.voyageLog.list.useQuery(
    { contactId: studentId ?? undefined },
    {
      refetchInterval: (queryResult) => {
        const hasProcessing = queryResult?.state?.data?.some(
          (d: { status?: string }) => d.status === "uploading" || d.status === "processing"
        );
        return hasProcessing ? 5000 : false;
      },
      refetchIntervalInBackground: false,
    }
  );

  const recordings = useMemo(
    () => mapDbVoyageLogsToRecordings(dbLogs as RawDbVoyageLog[] | undefined, studentName),
    [dbLogs, studentName]
  );

  // Default to "Annual IEP Meeting" when available, matching the approved reference view
  const [activeRecId, setActiveRecId] = useState<string>("rec_annual_iep");
  const [meetingSearch, setMeetingSearch] = useState<string>("");

  // Player state
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isScrubbing, setIsScrubbing] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(1122); // 18:42 Reading progress
  const wasPlayingBeforeScrubRef = useRef<boolean>(false);
  const [volume, setVolume] = useState<number>(80);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [showVolumePopover, setShowVolumePopover] = useState<boolean>(false);
  const [showMomentsMenu, setShowMomentsMenu] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [customMomentsByRec, setCustomMomentsByRec] = useState<Record<string, VoyageSavedMoment[]>>(
    {}
  );

  // Admin upload state
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const pageRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const screenContainerRef = useRef<HTMLDivElement>(null);
  const stageTopRef = useRef<HTMLDivElement>(null);
  const momentsRef = useRef<HTMLDivElement>(null);
  const volumeRef = useRef<HTMLDivElement>(null);

  const [viewportMetrics, setViewportMetrics] = useState<VoyageViewportMetrics | null>(null);

  // Measure live portal content area (.adm-portal-scroller) so the 1/3 list + 2/3 viewer
  // fit completely from title row through playback controls in the first desktop view.
  useLayoutEffect(() => {
    const pageEl = pageRef.current;
    if (!pageEl || typeof window === "undefined") return;

    const scroller = pageEl.closest(".adm-portal-scroller") as HTMLElement | null;

    const recompute = () => {
      const viewportHeight = scroller ? scroller.clientHeight : window.innerHeight - 76;
      const viewportWidth = scroller ? scroller.clientWidth : pageEl.clientWidth;
      const horizontalPadding = viewportWidth >= 1200 ? 56 : 36;
      const verticalPadding = viewportHeight < 520 ? 12 : 24;
      const columnGap = viewportWidth >= 1200 ? 38 : 26;

      const next = computeVoyageViewportMetrics({
        viewportHeight,
        viewportWidth,
        horizontalPadding,
        verticalPadding,
        columnGap,
      });

      setViewportMetrics((prev) =>
        prev &&
        prev.isDesktopSplit === next.isDesktopSplit &&
        prev.listColumnWidth === next.listColumnWidth &&
        prev.viewerWidth === next.viewerWidth &&
        prev.screenHeight === next.screenHeight &&
        prev.beamZoneHeight === next.beamZoneHeight &&
        prev.filmstripHeight === next.filmstripHeight &&
        prev.isCompactHeight === next.isCompactHeight &&
        prev.firstViewMinHeight === next.firstViewMinHeight
          ? prev
          : next
      );
    };

    recompute();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(recompute) : null;
    if (ro) {
      ro.observe(pageEl);
      if (scroller) ro.observe(scroller);
    }
    window.addEventListener("resize", recompute);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", recompute);
    };
  }, []);

  // Register PG-023-VOY Page ID
  useEffect(() => {
    broadcastPageId(
      PORTAL_TAB_IDS["voyage-log"] || {
        id: "PG-023-VOY",
        name: "Voyage Meeting Logs",
        category: "Portal",
      }
    );
  }, []);

  const filteredRecordings = useMemo(
    () => filterVoyageRecordings(recordings, meetingSearch),
    [recordings, meetingSearch]
  );

  const activeRec = useMemo(() => {
    return (
      recordings.find((r) => r.id === activeRecId) ||
      recordings.find((r) => r.id === "rec_annual_iep") ||
      recordings[0]
    );
  }, [activeRecId, recordings]);

  const combinedSavedMoments = useMemo(() => {
    const custom = customMomentsByRec[activeRec.id] || [];
    return [...activeRec.savedMoments, ...custom].sort((a, b) => a.seconds - b.seconds);
  }, [activeRec, customMomentsByRec]);

  const activeChapter = useMemo(
    () => resolveActiveSlideChapter(activeRec, currentTime),
    [activeRec, currentTime]
  );

  const featuredMoment = useMemo(
    () =>
      resolveActiveSavedMoment(
        { ...activeRec, savedMoments: combinedSavedMoments },
        currentTime
      ) ||
      combinedSavedMoments[0] ||
      null,
    [activeRec, combinedSavedMoments, currentTime]
  );

  const handleSelectRecording = (recId: string) => {
    const next = recordings.find((r) => r.id === recId);
    setActiveRecId(recId);
    setIsPlaying(false);
    setShowMomentsMenu(false);
    if (next) {
      setCurrentTime(next.initialSeconds);
    }
  };

  // Playback clock (pauses cleanly while dragging the projector scrubber and resumes on release if it was playing)
  useEffect(() => {
    if (!isPlaying || isScrubbing) return;
    const timer = window.setInterval(() => {
      setCurrentTime((prev) => {
        if (prev >= activeRec.secondsLimit) {
          setIsPlaying(false);
          return activeRec.initialSeconds;
        }
        return prev + 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isPlaying, isScrubbing, activeRec]);

  const handleScrubStart = () => {
    wasPlayingBeforeScrubRef.current = isPlaying;
    setIsScrubbing(true);
  };

  const handleScrubEnd = (finalSeconds: number) => {
    setCurrentTime(finalSeconds);
    setIsScrubbing(false);
    if (wasPlayingBeforeScrubRef.current) {
      setIsPlaying(true);
    }
  };

  // Close popovers on outside click
  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (momentsRef.current && !momentsRef.current.contains(target)) {
        setShowMomentsMenu(false);
      }
      if (volumeRef.current && !volumeRef.current.contains(target)) {
        setShowVolumePopover(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  // Track browser fullscreen state
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const handleToggleFullscreen = async () => {
    const el = screenContainerRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement && el.requestFullscreen) {
        await el.requestFullscreen();
      } else if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {
      toast.info("Fullscreen mode is unavailable in this window.");
    }
  };

  const handleJumpToTime = (seconds: number, autoScroll = false) => {
    const clamped = Math.min(Math.max(0, Math.round(seconds)), activeRec.secondsLimit);
    setCurrentTime(clamped);
    setShowMomentsMenu(false);
    if (autoScroll) {
      stageTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const handleSaveCurrentMoment = () => {
    const timeLabel = formatVoyageTime(currentTime);
    const alreadyExists = combinedSavedMoments.some((m) => Math.abs(m.seconds - currentTime) < 6);
    if (alreadyExists) {
      toast.info(`Moment already saved near ${timeLabel}`);
      setShowMomentsMenu(true);
      return;
    }
    const newMoment: VoyageSavedMoment = {
      id: `custom_${Date.now()}`,
      seconds: currentTime,
      timeLabel,
      title: activeChapter.sectionTitle,
    };
    setCustomMomentsByRec((prev) => ({
      ...prev,
      [activeRec.id]: [...(prev[activeRec.id] || []), newMoment],
    }));
    toast.success(`Saved moment at ${timeLabel}`, {
      description: activeChapter.sectionTitle,
    });
  };

  const handleDownloadTranscript = () => {
    const content = [
      `VOYAGE MEETING LOG — WAYPOINT ADVOCATES`,
      `Meeting: ${activeRec.title}`,
      `Date: ${activeRec.date} | Duration: ${activeRec.duration}`,
      `\nHIGHLIGHTS:`,
      ...activeRec.highlights.map((h) => `- ${h}`),
      `\nACTION ITEMS:`,
      ...activeRec.actionItems.map((a) => `- ${a}`),
      `\nADVOCATE NOTES:`,
      activeRec.notes,
      `\nTRANSCRIPT:`,
      ...activeRec.transcript.map(
        (t) => `[${t.time}] ${t.speaker ? `${t.speaker}: ` : ""}${t.text}`
      ),
    ].join("\n");

    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${activeRec.title.replace(/\s+/g, "_")}_Transcript.txt`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Transcript downloaded for ${activeRec.title}`);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    toast.loading("Generating Cloudflare Stream upload link...", { id: "voyage-upload" });

    try {
      const response = await fetch("/api/voyage-log/upload-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: studentId || 3,
          portalId: 1,
          title: file.name.replace(/\.[^/.]+$/, ""),
        }),
      });

      if (!response.ok) throw new Error("Failed to get upload link");
      const { uploadURL } = await response.json();

      toast.loading("Uploading session recording to Cloudflare Stream...", { id: "voyage-upload" });

      const uploadFormData = new FormData();
      uploadFormData.append("file", file);

      const uploadRes = await fetch(uploadURL, {
        method: "POST",
        body: uploadFormData,
      });

      if (!uploadRes.ok) throw new Error("Upload failed");

      toast.success("Recording uploaded! AI pipeline running in the background.", {
        id: "voyage-upload",
      });
      refetch();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Upload failed";
      toast.error(`Upload error: ${message}`, { id: "voyage-upload" });
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const isDesktopSplit = viewportMetrics ? viewportMetrics.isDesktopSplit : true;
  const isCompactHeight = viewportMetrics?.isCompactHeight ?? false;

  return (
    <div
      ref={pageRef}
      data-testid="portal-voyage-log-page"
      data-page-id="PG-023-VOY"
      className={`adm-voyage-page text-white animate-in fade-in duration-300 ${
        isCompactHeight ? "is-compact" : ""
      }`}
    >
      {/* Hidden Page ID registration hook (global badge reads broadcastPageId PG-023-VOY) */}
      <div className="sr-only">
        <PageIdBadge id="PG-023-VOY" name="Voyage Log" />
      </div>

      {/* Hidden Admin File Upload Input */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        accept="video/*,audio/*"
        className="hidden"
      />

      {/* ── FIRST-VIEW CINEMA STAGE: 1/3 MEETING LIST + 2/3 COMPLETE PLAYER ABOVE THE FOLD ── */}
      <div
        ref={stageTopRef}
        data-testid="voyage-first-view-stage"
        className="adm-voyage-first-view"
        style={
          viewportMetrics ? { minHeight: `${viewportMetrics.firstViewMinHeight}px` } : undefined
        }
      >
        <div
          className={`adm-voyage-grid ${isDesktopSplit ? "is-desktop-split" : ""}`}
          style={
            isDesktopSplit && viewportMetrics
              ? { gridTemplateColumns: `${viewportMetrics.listColumnWidth}px minmax(0, 1fr)` }
              : undefined
          }
        >
          {/* LEFT 1/3 COLUMN: Raised Champagne-Gold Title, Fine Rule, Snug Subtitle & 4 Meetings */}
          <aside className="adm-voyage-sidebar" aria-label="Meeting recordings list">
            <div className="adm-voyage-brand-wrap">
              <h1 data-testid="voyage-log-heading" className="adm-voyage-brand-title">
                Voyage Log
              </h1>
              <span aria-hidden="true" className="adm-voyage-brand-rule" />
            </div>

            <p data-testid="voyage-log-subtitle" className="adm-voyage-subtitle">
              {formatVoyageSubtitle(studentName)}
            </p>

            {/* Minimalist Hairline Search */}
            <label className="adm-voyage-search-wrap">
              <Search className="adm-voyage-search-icon" aria-hidden="true" />
              <input
                type="text"
                data-testid="voyage-meeting-search"
                value={meetingSearch}
                onChange={(e) => setMeetingSearch(e.target.value)}
                placeholder="Find a meeting"
                aria-label="Find a meeting"
                className="adm-voyage-search-input"
              />
            </label>

            {/* Tightened Editorial Meeting List (4 rows fit cleanly at Pic 1 viewport) */}
            <nav className="adm-voyage-list" aria-label="Recorded meetings">
              {filteredRecordings.map((rec) => {
                const isActive = rec.id === activeRec.id;
                return (
                  <button
                    key={rec.id}
                    type="button"
                    data-testid={`voyage-meeting-row-${rec.id}`}
                    data-active={isActive ? "true" : "false"}
                    onClick={() => handleSelectRecording(rec.id)}
                    className={`adm-voyage-row ${isActive ? "is-active" : ""}`}
                  >
                    <div className="adm-voyage-row-left">
                      {isActive && (
                        <span className="adm-voyage-active-marker" aria-hidden="true">
                          <span className="adm-voyage-active-bar" />
                          <GoldRowArrowIcon />
                        </span>
                      )}
                      <div className="adm-voyage-row-text">
                        <span className="adm-voyage-row-title">{rec.title}</span>
                        <span className="adm-voyage-row-date">{rec.date}</span>
                      </div>
                    </div>

                    <span className="adm-voyage-row-duration">{rec.duration}</span>
                  </button>
                );
              })}

              {filteredRecordings.length === 0 && (
                <p className="py-5 text-sm text-[#A5BED9]">
                  No recordings match &ldquo;{meetingSearch}&rdquo;.
                </p>
              )}
            </nav>

            {/* Quiet Admin-Only Upload Trigger */}
            {isAdminView && (
              <div className="mt-3 pt-3 border-t border-white/10">
                <button
                  type="button"
                  disabled={isUploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 text-xs font-medium text-[#DFBE77] hover:text-[#FFF4D4] transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isUploading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  <span>{isUploading ? "Uploading recording..." : "Upload meeting recording"}</span>
                </button>
              </div>
            )}
          </aside>

          {/* RIGHT 2/3 COLUMN: Complete Player Fitted Edge-to-Edge Inside First Desktop View */}
          <main className="adm-voyage-stage">
            <div
              className="adm-voyage-viewer-unit"
              style={
                viewportMetrics ? { maxWidth: `${viewportMetrics.viewerWidth}px` } : undefined
              }
            >
              {/* Title Row: Warm Ivory Title + Date Beneath + Download Icon Just Inside Screen's Right Edge */}
              <header className="adm-voyage-active-header">
                <div>
                  <h2 data-testid="voyage-active-title" className="adm-voyage-active-title">
                    {activeRec.title}
                  </h2>
                  <p data-testid="voyage-active-date" className="adm-voyage-active-date">
                    {activeRec.date}
                  </p>
                </div>

                <button
                  type="button"
                  data-testid="voyage-header-download-btn"
                  title="Download meeting transcript"
                  aria-label="Download meeting transcript"
                  onClick={handleDownloadTranscript}
                  className="adm-voyage-download-btn"
                >
                  <Download className="w-[18px] h-[18px]" strokeWidth={1.7} />
                </button>
              </header>

              {/* Straight Navy & Angled Old-Gold Pull-Down Projection Screen */}
              <ScopedErrorBoundary moduleName="Voyage Projection Screen">
                <VoyageProjectionScreen
                  recording={activeRec}
                  activeChapter={activeChapter}
                  isPlaying={isPlaying}
                  screenHeightPx={viewportMetrics?.screenHeight}
                  onTogglePlay={() => setIsPlaying((p) => !p)}
                  screenContainerRef={screenContainerRef}
                />
              </ScopedErrorBoundary>

              {/* Draggable Champagne-Brass Projector Scrubber + Full-Screen Anchored Translucent Beam & 8-Frame Filmstrip */}
              <ScopedErrorBoundary moduleName="Voyage Filmstrip Scrubber">
                <VoyageFilmstripScrubber
                  frames={activeRec.filmFrames}
                  currentTime={currentTime}
                  durationSeconds={activeRec.secondsLimit}
                  beamZoneHeight={viewportMetrics?.beamZoneHeight}
                  filmstripHeight={viewportMetrics?.filmstripHeight}
                  onSeek={(sec) => setCurrentTime(sec)}
                  onScrubStart={handleScrubStart}
                  onScrubEnd={handleScrubEnd}
                />
              </ScopedErrorBoundary>

              {/* Playback Controls Directly Below Timestamp (No "Open Transcript" Line) */}
              <div className="adm-voyage-controls" data-testid="voyage-control-rail">
                {/* Left: 3D Gold Play/Pause + Total Duration */}
                <div className="adm-voyage-controls-left">
                  <button
                    type="button"
                    data-testid="voyage-play-toggle"
                    aria-label={isPlaying ? "Pause recording" : "Play recording"}
                    onClick={() => setIsPlaying((p) => !p)}
                    className="adm-voyage-play-btn"
                  >
                    <GoldCinemaPlayIcon isPlaying={isPlaying} />
                  </button>
                  <span data-testid="voyage-duration-readout" className="adm-voyage-duration-label">
                    {activeRec.duration}
                  </span>
                </div>

                {/* Center: Saved moment + 4K Beveled Gold Ribbon Bookmark + Golden-Underlined Jump Link */}
                {featuredMoment && (
                  <div ref={momentsRef} className="adm-voyage-moment-cluster">
                    <span className="adm-voyage-moment-kicker">Saved moment</span>

                    <button
                      type="button"
                      data-testid="voyage-save-moment-btn"
                      title="Save current moment"
                      aria-label="Save current moment"
                      onClick={handleSaveCurrentMoment}
                      className="adm-voyage-bookmark-btn"
                    >
                      <img
                        src="/assets/portal-voyage/voyage-bookmark-gold.png?v=1"
                        alt=""
                        draggable={false}
                      />
                    </button>

                    <button
                      type="button"
                      data-testid="voyage-saved-moment-link"
                      onClick={() => {
                        if (combinedSavedMoments.length > 1) {
                          setShowMomentsMenu((prev) => !prev);
                        } else {
                          handleJumpToTime(featuredMoment.seconds);
                        }
                      }}
                      className="adm-voyage-moment-link"
                    >
                      <span className="adm-voyage-moment-link-time">
                        {featuredMoment.timeLabel}
                      </span>
                      <span>{featuredMoment.title}</span>
                    </button>

                    {showMomentsMenu && (
                      <div
                        role="menu"
                        className="absolute bottom-9 left-1/2 -translate-x-1/2 z-40 w-68 rounded-lg border border-[#DFBE77]/45 bg-[#0A1E38]/98 backdrop-blur-md p-2 shadow-[0_18px_40px_rgba(2,8,20,0.92)]"
                      >
                        <div className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#DFBE77] border-b border-white/10 mb-1">
                          Saved Moments ({combinedSavedMoments.length})
                        </div>
                        <div className="max-h-48 overflow-y-auto space-y-0.5">
                          {combinedSavedMoments.map((moment) => {
                            const isCurrent = Math.abs(moment.seconds - currentTime) < 12;
                            return (
                              <button
                                key={moment.id}
                                type="button"
                                onClick={() => handleJumpToTime(moment.seconds)}
                                className={`w-full text-left flex items-center justify-between gap-2 px-2.5 py-1.5 rounded text-xs transition-colors cursor-pointer ${
                                  isCurrent
                                    ? "bg-[#DFBE77]/18 text-[#FFF4D4] font-semibold"
                                    : "text-[#C8D8EA] hover:bg-white/5 hover:text-white"
                                }`}
                              >
                                <span className="truncate">{moment.title}</span>
                                <span className="font-mono text-[11px] text-[#DFBE77] shrink-0">
                                  {moment.timeLabel}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                        <button
                          type="button"
                          onClick={handleSaveCurrentMoment}
                          className="mt-1.5 w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded border border-[#DFBE77]/35 bg-[#122B47] hover:bg-[#193A5E] text-xs font-medium text-[#F5DE9B] transition-colors cursor-pointer"
                        >
                          <BookmarkPlus className="w-3.5 h-3.5" />
                          <span>Bookmark {formatVoyageTime(currentTime)}</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Far Right: Volume & Fullscreen Buttons */}
                <div ref={volumeRef} className="adm-voyage-controls-right">
                  <button
                    type="button"
                    data-testid="voyage-volume-btn"
                    aria-label={isMuted || volume === 0 ? "Unmute audio" : "Audio volume"}
                    onClick={() => setShowVolumePopover((prev) => !prev)}
                    className="adm-voyage-icon-btn"
                  >
                    {isMuted || volume === 0 ? (
                      <VolumeX className="w-[18px] h-[18px]" strokeWidth={1.7} />
                    ) : (
                      <Volume2 className="w-[18px] h-[18px]" strokeWidth={1.7} />
                    )}
                  </button>

                  {showVolumePopover && (
                    <div className="absolute bottom-9 right-8 z-40 rounded-lg border border-[#DFBE77]/35 bg-[#0A1E38]/98 backdrop-blur-md px-3 py-2 shadow-[0_14px_30px_rgba(2,8,20,0.88)] flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => setIsMuted((m) => !m)}
                        className="text-xs text-[#DFBE77] hover:text-[#FFF4D4] cursor-pointer"
                      >
                        {isMuted ? "Unmute" : "Mute"}
                      </button>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={isMuted ? 0 : volume}
                        onChange={(e) => {
                          const val = Number.parseInt(e.target.value, 10);
                          setVolume(val);
                          setIsMuted(val === 0);
                        }}
                        aria-label="Volume level"
                        className="w-24 h-1.5 accent-[#DFBE77] cursor-pointer"
                      />
                    </div>
                  )}

                  <button
                    type="button"
                    data-testid="voyage-fullscreen-btn"
                    aria-label={isFullscreen ? "Exit fullscreen" : "Fullscreen view"}
                    onClick={handleToggleFullscreen}
                    className="adm-voyage-icon-btn"
                  >
                    {isFullscreen ? (
                      <Minimize className="w-[17px] h-[17px]" strokeWidth={1.7} />
                    ) : (
                      <Maximize className="w-[17px] h-[17px]" strokeWidth={1.7} />
                    )}
                  </button>
                </div>
              </div>
            </div>
          </main>
        </div>
      </div>

      {/* ── BELOW THE FOLD: QUIET ADMIRALTY MEETING DOSSIER (HIGHLIGHTS, NOTES & SEARCHABLE TRANSCRIPT) ── */}
      <ScopedErrorBoundary moduleName="Voyage Meeting Dossier">
        <VoyageMeetingDossier
          recording={activeRec}
          onJumpToTime={(sec) => handleJumpToTime(sec, true)}
          onDownloadTranscript={handleDownloadTranscript}
        />
      </ScopedErrorBoundary>
    </div>
  );
}
