import { describe, expect, it } from "vitest";
import {
  buildDefaultVoyageRecordings,
  computeFilmstripPositionPct,
  filterVoyageRecordings,
  formatVoyageSubtitle,
  formatVoyageTime,
  mapDbVoyageLogsToRecordings,
  parseDurationToSeconds,
  resolveActiveFilmFrameIndex,
  resolveActiveSavedMoment,
  resolveActiveSlideChapter,
  secondsFromFilmstripRatio,
} from "../client/src/components/portal/voyage/voyageLogTypes";
import { computeVoyageViewportMetrics } from "../client/src/components/portal/voyage/voyageViewportFit";

describe("Portal Voyage Log — Admiralty Cinema & 35mm Filmstrip Helpers (PG-023-VOY)", () => {
  it("builds the 4 curated meetings with Annual IEP Meeting centered on the 18:42 Reading progress saved moment", () => {
    const recordings = buildDefaultVoyageRecordings("Liam Jenkins");
    expect(recordings.map((r) => r.title)).toEqual([
      "IEP Strategy Session",
      "Summer Planning Call",
      "Annual IEP Meeting",
      "Blueprint Meeting",
    ]);

    const annualIep = recordings.find((r) => r.id === "rec_annual_iep");
    expect(annualIep).toBeDefined();
    expect(annualIep?.date).toBe("May 14, 2026");
    expect(annualIep?.duration).toBe("1:42:18");
    expect(annualIep?.secondsLimit).toBe(6138);
    expect(annualIep?.initialSeconds).toBe(1122);

    const activeChapter = resolveActiveSlideChapter(annualIep!, 1122);
    expect(activeChapter.deckTitle).toBe("Annual IEP review");
    expect(activeChapter.sectionTitle).toBe("Reading progress");
    expect(activeChapter.bullets).toEqual([
      "Current reading level is above last review.",
      "Improved fluency and accuracy on grade-level text.",
      "Continues to build reading stamina with support.",
    ]);

    const moment = resolveActiveSavedMoment(annualIep!, 1122);
    expect(moment).toMatchObject({ timeLabel: "18:42", title: "Reading progress" });
  });

  it("formats student recording subtitles cleanly for regular names, names ending in 's', and generic fallback", () => {
    expect(formatVoyageSubtitle("Liam Jenkins")).toBe("Liam’s meeting recordings");
    expect(formatVoyageSubtitle("Lucas Brooks")).toBe("Lucas’ meeting recordings");
    expect(formatVoyageSubtitle("Student")).toBe("Your meeting recordings");
    expect(formatVoyageSubtitle("")).toBe("Your meeting recordings");
  });

  it("parses and formats meeting durations accurately", () => {
    expect(parseDurationToSeconds("1:42:18")).toBe(6138);
    expect(parseDurationToSeconds("42:15")).toBe(2535);
    expect(parseDurationToSeconds("28:40")).toBe(1720);
    expect(formatVoyageTime(1122)).toBe("18:42");
    expect(formatVoyageTime(6138)).toBe("1:42:18");
    expect(formatVoyageTime(0)).toBe("0:00");
  });

  it("maps playback linearly across the 8-frame filmstrip for precise continuous seeking between thumbnails", () => {
    const annualIep = buildDefaultVoyageRecordings("Liam Jenkins").find(
      (r) => r.id === "rec_annual_iep"
    )!;
    expect(annualIep.filmFrames).toHaveLength(8);

    // 18:42 (1122s / 6138s = 18.28%) sits cleanly in Frame 1 (12.5%..25%)
    const idxAt1842 = resolveActiveFilmFrameIndex(
      1122,
      annualIep.secondsLimit,
      annualIep.filmFrames.length
    );
    expect(idxAt1842).toBe(1);
    expect(computeFilmstripPositionPct(1122, annualIep.secondsLimit)).toBeCloseTo(18.28, 1);

    // 1:16:44 (4604s / 6138s = 75.01%) agrees linearly with the gold pointer position
    expect(computeFilmstripPositionPct(4604, annualIep.secondsLimit)).toBeCloseTo(75.01, 1);

    // Precise seeking between thumbnail boundaries round-trips cleanly
    const betweenSec = secondsFromFilmstripRatio(0.312, annualIep.secondsLimit);
    expect(betweenSec).toBe(Math.round(0.312 * annualIep.secondsLimit));
    expect(computeFilmstripPositionPct(betweenSec, annualIep.secondsLimit)).toBeCloseTo(31.2, 0.2);

    // Full first-frame (0:00) to last-frame (1:42:18) monotonic sweep
    const samples = [0, 0.125, 0.1828, 0.5, 0.7501, 1].map((r) =>
      secondsFromFilmstripRatio(r, annualIep.secondsLimit)
    );
    expect(samples[0]).toBe(0);
    expect(samples[samples.length - 1]).toBe(annualIep.secondsLimit);
    for (let i = 1; i < samples.length; i++) {
      expect(samples[i]).toBeGreaterThan(samples[i - 1]);
    }
  });

  it("fits the complete Voyage Log player inside Pic 1's exact desktop scroller (~960x421) and wider/4K displays without scrolling", () => {
    const viewports = [
      { viewportWidth: 960, viewportHeight: 421 },  // Pic 1 exact portal content scroller
      { viewportWidth: 1120, viewportHeight: 540 }, // Standard desktop laptop
      { viewportWidth: 1440, viewportHeight: 780 }, // Large desktop / 4K@200%
    ];

    for (const vp of viewports) {
      const m = computeVoyageViewportMetrics(vp);
      expect(m.isDesktopSplit).toBe(true);
      // Meeting list takes ~1/3 of content width and viewer fills the ~2/3 viewer column
      expect(m.listColumnWidth / vp.viewportWidth).toBeGreaterThan(0.24);
      expect(m.listColumnWidth / vp.viewportWidth).toBeLessThan(0.36);
      expect(m.viewerWidth / vp.viewportWidth).toBeGreaterThan(0.58);
      // Soft beam zone and 35mm filmstrip both have clear positive heights
      expect(m.beamZoneHeight).toBeGreaterThanOrEqual(22);
      expect(m.filmstripHeight).toBeGreaterThanOrEqual(40);
      // Screen height maximizes available space inside the first view
      expect(m.screenHeight).toBeGreaterThanOrEqual(240);
      // First-view minHeight covers the full visible viewport so below-the-fold dossier never peeks in
      expect(m.firstViewMinHeight).toBeGreaterThanOrEqual(vp.viewportHeight);
    }
  });

  it("filters meetings by title, date, saved moments, and transcript text", () => {
    const recordings = buildDefaultVoyageRecordings("Liam Jenkins");
    expect(filterVoyageRecordings(recordings, "")).toHaveLength(4);
    expect(filterVoyageRecordings(recordings, "blueprint")).toHaveLength(1);
    expect(filterVoyageRecordings(recordings, "reading progress")[0]?.id).toBe("rec_annual_iep");
    expect(filterVoyageRecordings(recordings, "Jun 8")[0]?.id).toBe("rec_summer");
    expect(filterVoyageRecordings(recordings, "xyznonexistent")).toHaveLength(0);
  });

  it("hydrates live DB voyageLogs with Cloudflare Stream IDs and deduplicates matching default titles", () => {
    const merged = mapDbVoyageLogsToRecordings(
      [
        {
          id: 42,
          title: "Annual IEP Meeting",
          duration: "1:10:05",
          cloudflareStreamId: "cf-stream-abc123",
          recordingDate: "2026-05-14T15:00:00.000Z",
          approvedItems: JSON.stringify(["Added 20 mins weekly speech support"]),
          executiveSummary: "Team approved additional speech therapy.",
          status: "ready",
        },
      ],
      "Liam Jenkins"
    );

    expect(merged[0]).toMatchObject({
      id: "db_42",
      title: "Annual IEP Meeting",
      cloudflareStreamId: "cf-stream-abc123",
      secondsLimit: 4205,
    });
    // Annual IEP Meeting should not appear twice
    expect(merged.filter((r) => r.title === "Annual IEP Meeting")).toHaveLength(1);
    expect(merged).toHaveLength(4);
  });

  it("strictly respects Rule F — never outputs prohibited 'Master Coach' terminology", () => {
    const recordings = buildDefaultVoyageRecordings("Liam Jenkins");
    const serialized = JSON.stringify(recordings).toLowerCase();
    expect(serialized).not.toContain("master coach");
    expect(serialized).not.toContain("master iep coach");
  });
});
