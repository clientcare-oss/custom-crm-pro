export interface VoyageTranscriptLine {
  time: string;
  seconds: number;
  speaker?: string;
  text: string;
}

export interface VoyageSavedMoment {
  id: string;
  seconds: number;
  timeLabel: string;
  title: string;
}

export interface VoyageSlideChapter {
  id: string;
  startSeconds: number;
  deckTitle: string;
  sectionTitle: string;
  bullets: string[];
  activeSpeaker: "advocate" | "specialist" | "director";
}

export interface VoyageFilmFrame {
  id: string;
  seconds: number;
  kind: "advocate" | "specialist" | "director" | "slide";
  slideHeading?: string;
  slideSubheading?: string;
  slideMiniBullets?: string[];
  label: string;
}

export interface VoyageRecording {
  id: string;
  title: string;
  date: string;
  duration: string;
  secondsLimit: number;
  initialSeconds: number;
  cloudflareStreamId?: string | null;
  status?: string;
  savedMoments: VoyageSavedMoment[];
  chapters: VoyageSlideChapter[];
  filmFrames: VoyageFilmFrame[];
  highlights: string[];
  actionItems: string[];
  notes: string;
  transcript: VoyageTranscriptLine[];
}

export interface RawDbVoyageLog {
  id: number | string;
  title?: string | null;
  recordingDate?: string | Date | null;
  duration?: string | null;
  cloudflareStreamId?: string | null;
  approvedItems?: string | null;
  crmTaskSuggestions?: string | null;
  executiveSummary?: string | null;
  formattedTranscript?: string | null;
  status?: string | null;
}

export const VOYAGE_PARTICIPANT_ASSETS = {
  advocate: "/assets/portal-voyage/participant-advocate.png?v=1",
  specialist: "/assets/portal-voyage/participant-specialist.png?v=1",
  director: "/assets/portal-voyage/participant-director.png?v=1",
} as const;

export function parseDurationToSeconds(duration?: string | null): number {
  if (!duration) return 2700;
  const parts = duration
    .trim()
    .split(":")
    .map((p) => Number.parseInt(p, 10));
  if (parts.some((n) => Number.isNaN(n) || n < 0)) return 2700;
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }
  if (parts.length === 1 && parts[0] > 0) {
    return parts[0];
  }
  return 2700;
}

export function formatVoyageTime(totalSecs: number): string {
  const safe = Math.max(0, Math.floor(totalSecs));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const paddedSecs = secs.toString().padStart(2, "0");

  if (hrs > 0) {
    return `${hrs}:${mins.toString().padStart(2, "0")}:${paddedSecs}`;
  }
  return `${mins}:${paddedSecs}`;
}

export function extractVoyageStudentFirstName(studentName?: string | null): string | null {
  const trimmed = (studentName || "").trim();
  if (!trimmed || trimmed.toLowerCase() === "student" || trimmed.includes("[DEV Parent]")) {
    return null;
  }
  return trimmed.split(/\s+/)[0] || null;
}

export function formatVoyageSubtitle(studentName?: string | null): string {
  const firstName = extractVoyageStudentFirstName(studentName);
  if (!firstName) return "Your meeting recordings";
  const possessive = firstName.toLowerCase().endsWith("s")
    ? `${firstName}’`
    : `${firstName}’s`;
  return `${possessive} meeting recordings`;
}

export function buildStandardFilmFrames(
  durationSeconds: number,
  primarySlideHeading: string,
  primarySectionTitle: string,
  _focusSeconds?: number
): VoyageFilmFrame[] {
  const safeDur = Math.max(60, durationSeconds);
  const frameDefs: Array<Omit<VoyageFilmFrame, "id" | "seconds">> = [
    { kind: "advocate", label: "Opening check-in" },
    { kind: "specialist", label: "Reading review" },
    { kind: "director", label: "Team overview" },
    {
      kind: "slide",
      slideHeading: primarySlideHeading,
      slideSubheading: primarySlideHeading,
      slideMiniBullets: ["Baseline data", "Review plan"],
      label: primarySlideHeading,
    },
    {
      kind: "slide",
      slideHeading: primarySlideHeading,
      slideSubheading: primarySectionTitle,
      slideMiniBullets: ["Fluency gains", "Grade-level stamina"],
      label: primarySectionTitle,
    },
    { kind: "specialist", label: "Instructional plan" },
    { kind: "advocate", label: "Advocacy recommendations" },
    { kind: "director", label: "Next steps & sign-off" },
  ];

  // Linear frame centers across [0, durationSeconds] matching continuous timeline seeking
  return frameDefs.map((def, idx) => ({
    ...def,
    id: `frame-${idx}`,
    seconds: Math.round(((idx + 0.5) / frameDefs.length) * safeDur),
  }));
}

export function buildDefaultVoyageRecordings(studentName?: string | null): VoyageRecording[] {
  const firstName = extractVoyageStudentFirstName(studentName) || "Liam";
  const possessive = firstName.toLowerCase().endsWith("s") ? `${firstName}'` : `${firstName}'s`;

  return [
    {
      id: "rec_strategy",
      title: "IEP Strategy Session",
      date: "Aug 17, 2026",
      duration: "42:15",
      secondsLimit: 2535,
      initialSeconds: 845,
      savedMoments: [
        { id: "sm_strat_1", seconds: 845, timeLabel: "14:05", title: "Fall accommodation priorities" },
        { id: "sm_strat_2", seconds: 1710, timeLabel: "28:30", title: "Parent talking points review" },
      ],
      chapters: [
        {
          id: "ch_strat_1",
          startSeconds: 0,
          deckTitle: "IEP strategy prep",
          sectionTitle: "Back-to-school readiness",
          bullets: [
            `Review ${possessive} updated classroom schedule and resource blocks.`,
            "Confirm teacher receipt of the current IEP accommodation snapshot.",
            "Identify early progress checkpoints for the first six weeks.",
          ],
          activeSpeaker: "advocate",
        },
        {
          id: "ch_strat_2",
          startSeconds: 660,
          deckTitle: "IEP strategy prep",
          sectionTitle: "Fall accommodation priorities",
          bullets: [
            "Maintain small-group reading instruction 4 days per week.",
            "Keep visual check-in cues and structured movement breaks in place.",
            "Request bi-weekly fluency probes shared directly with family.",
          ],
          activeSpeaker: "specialist",
        },
        {
          id: "ch_strat_3",
          startSeconds: 1500,
          deckTitle: "IEP strategy prep",
          sectionTitle: "Parent talking points review",
          bullets: [
            "Open with recent reading confidence gains at home.",
            "Ask for written prior notice on any proposed service minute adjustments.",
            "Confirm follow-up data review date before October conferences.",
          ],
          activeSpeaker: "director",
        },
      ],
      filmFrames: buildStandardFilmFrames(2535, "IEP strategy prep", "Fall accommodation priorities", 845),
      highlights: [
        "Aligned on top 3 parent talking points ahead of fall school meeting",
        "Confirmed bi-weekly reading fluency data sharing request",
        "Reviewed classroom accommodation snapshot for new teachers",
      ],
      actionItems: [
        "Email introductory note and accommodation summary to homeroom teacher",
        "Review final talking points sheet in your Tasks docket",
      ],
      notes: `Waypoint advocate met with family to prepare for ${possessive} fall transition and ensure all approved accommodations are implemented from day one.`,
      transcript: [
        { time: "04:18", seconds: 258, speaker: "Advocate", text: `Let's make sure every teacher has ${possessive} one-page accommodations snapshot before the first full week.` },
        { time: "14:05", seconds: 845, speaker: "Advocate", text: "Our top fall priority is keeping small-group reading support consistent and receiving bi-weekly fluency check-ins." },
        { time: "28:30", seconds: 1710, speaker: "Parent", text: "Having the exact parent talking points outlined makes me feel so much more confident walking into the meeting." },
      ],
    },
    {
      id: "rec_summer",
      title: "Summer Planning Call",
      date: "Jun 8, 2026",
      duration: "28:40",
      secondsLimit: 1720,
      initialSeconds: 690,
      savedMoments: [
        { id: "sm_sum_1", seconds: 690, timeLabel: "11:30", title: "ESY reading routine" },
        { id: "sm_sum_2", seconds: 1280, timeLabel: "21:20", title: "Private OT documentation" },
      ],
      chapters: [
        {
          id: "ch_sum_1",
          startSeconds: 0,
          deckTitle: "Summer continuity plan",
          sectionTitle: "End-of-year wrap-up",
          bullets: [
            `Celebrate ${possessive} spring growth in reading accuracy and confidence.`,
            "Verify final fourth-quarter IEP progress report is archived in Vault.",
            "Outline light summer momentum goals without burnout.",
          ],
          activeSpeaker: "advocate",
        },
        {
          id: "ch_sum_2",
          startSeconds: 540,
          deckTitle: "Summer continuity plan",
          sectionTitle: "ESY reading routine",
          bullets: [
            "Short 15-minute paired reading sessions four mornings per week.",
            "Audiobook pairing for grade-level chapter books to build vocabulary.",
            "Track fluency confidence milestones for the August baseline check.",
          ],
          activeSpeaker: "specialist",
        },
        {
          id: "ch_sum_3",
          startSeconds: 1140,
          deckTitle: "Summer continuity plan",
          sectionTitle: "Private OT documentation",
          bullets: [
            "Collect private occupational therapy evaluation summary by late July.",
            "Upload clinical recommendations directly to the Document Vault.",
            "Prepare formal written request for school sensory review in August.",
          ],
          activeSpeaker: "director",
        },
      ],
      filmFrames: buildStandardFilmFrames(1720, "Summer continuity plan", "ESY reading routine", 690),
      highlights: [
        "Set low-stress summer reading routine to preserve spring fluency gains",
        "Confirmed timeline for submitting private OT clinical report",
        "Archived Q4 IEP progress report in Document Vault",
      ],
      actionItems: [
        "Upload private OT clinic summary once received in July",
        "Keep brief weekly reading notes for August strategy session",
      ],
      notes: "Focused on preventing summer slide while preparing clean clinical documentation ahead of the August IEP Strategy Session.",
      transcript: [
        { time: "03:45", seconds: 225, speaker: "Advocate", text: "Summer is all about keeping reading light and enjoyable so those hard-earned spring gains stick." },
        { time: "11:30", seconds: 690, speaker: "Specialist", text: "Fifteen minutes of paired reading paired with audiobooks keeps comprehension soaring without fatigue." },
        { time: "21:20", seconds: 1280, speaker: "Advocate", text: "As soon as the private OT report arrives, upload it to your Vault and we will send it to the district team." },
      ],
    },
    {
      id: "rec_annual_iep",
      title: "Annual IEP Meeting",
      date: "May 14, 2026",
      duration: "1:42:18",
      secondsLimit: 6138,
      initialSeconds: 1122, // 18:42 — Reading progress saved moment
      savedMoments: [
        { id: "sm_iep_1", seconds: 1122, timeLabel: "18:42", title: "Reading progress" },
        { id: "sm_iep_2", seconds: 1675, timeLabel: "27:55", title: "OT evaluation discussion" },
        { id: "sm_iep_3", seconds: 2892, timeLabel: "48:12", title: "Sensory break accommodation" },
        { id: "sm_iep_4", seconds: 4340, timeLabel: "1:12:20", title: "Service minutes confirmation" },
      ],
      chapters: [
        {
          id: "ch_iep_1",
          startSeconds: 0,
          deckTitle: "Annual IEP review",
          sectionTitle: "Meeting overview & team strengths",
          bullets: [
            `${firstName} demonstrates strong curiosity and verbal reasoning in class.`,
            "Positive peer collaboration during structured hands-on projects.",
            "Reviewing annual goals, service minutes, and classroom supports.",
          ],
          activeSpeaker: "advocate",
        },
        {
          id: "ch_iep_2",
          startSeconds: 900,
          deckTitle: "Annual IEP review",
          sectionTitle: "Reading progress",
          bullets: [
            "Current reading level is above last review.",
            "Improved fluency and accuracy on grade-level text.",
            "Continues to build reading stamina with support.",
          ],
          activeSpeaker: "specialist",
        },
        {
          id: "ch_iep_3",
          startSeconds: 1620,
          deckTitle: "Annual IEP review",
          sectionTitle: "Occupational therapy & sensory supports",
          bullets: [
            "Added structured 5-minute sensory regulation breaks during writing blocks.",
            "District deferred direct OT pending updated school-based assessment.",
            "Team agreed to review family's private OT evaluation upon submission.",
          ],
          activeSpeaker: "director",
        },
        {
          id: "ch_iep_4",
          startSeconds: 3600,
          deckTitle: "Annual IEP review",
          sectionTitle: "Updated service minutes & next steps",
          bullets: [
            "Direct reading intervention increased by 15 minutes per week.",
            "Extended testing time and quiet setting carried forward cleanly.",
            "Prior Written Notice and finalized IEP due within 5 school days.",
          ],
          activeSpeaker: "advocate",
        },
      ],
      filmFrames: buildStandardFilmFrames(6138, "Annual IEP review", "Reading progress", 1122),
      highlights: [
        "Direct reading minutes increased by 15 minutes per week",
        "Reading fluency and accuracy improved above last review benchmark",
        "New structured sensory break accommodation added to IEP",
        "OT request deferred pending updated school assessment and private report review",
      ],
      actionItems: [
        "Send private OT evaluation to district team once finalized",
        "Review Prior Written Notice and draft IEP goals with Waypoint advocate",
        "Confirm June follow-up transition check-in on calendar",
      ],
      notes: `Lead Special Education Advocate noted that the IEP team agreed to increase direct reading instruction by 15 minutes weekly based on ${possessive} documented fluency progress. Occupational therapy remains under review pending fresh assessment; family will submit private clinical documentation to accelerate review.`,
      transcript: [
        { time: "14:31", seconds: 871, speaker: "Specialist", text: "We've seen measurable improvement in reading fluency over the past semester, and continued stamina support will lock in those gains." },
        { time: "18:42", seconds: 1122, speaker: "Specialist", text: "Current reading level is above last review, with improved fluency and accuracy on grade-level text while building stamina with support." },
        { time: "27:55", seconds: 1675, speaker: "IEP Chair", text: "The district will need a fresh school-based sensory assessment before finalizing direct occupational therapy minutes." },
        { time: "48:12", seconds: 2892, speaker: "Advocate", text: "Let's formalize the structured sensory breaks in the accommodations page today and revisit OT as soon as the clinical report is on file." },
        { time: "1:12:20", seconds: 4340, speaker: "IEP Chair", text: "Confirmed: we are adding 15 minutes per week of direct reading intervention and issuing the Prior Written Notice this week." },
      ],
    },
    {
      id: "rec_blueprint",
      title: "Blueprint Meeting",
      date: "Apr 30, 2026",
      duration: "46:10",
      secondsLimit: 2770,
      initialSeconds: 920,
      savedMoments: [
        { id: "sm_bp_1", seconds: 920, timeLabel: "15:20", title: "Advocacy roadmap priorities" },
        { id: "sm_bp_2", seconds: 1940, timeLabel: "32:20", title: "Evaluation timeline" },
      ],
      chapters: [
        {
          id: "ch_bp_1",
          startSeconds: 0,
          deckTitle: "Advocacy blueprint",
          sectionTitle: "Case baseline & records audit",
          bullets: [
            `Completed comprehensive audit of ${possessive} prior IEP and progress reports.`,
            "Identified measurable goal gaps in reading stamina and written expression.",
            "Organized supporting school work samples for the May IEP table.",
          ],
          activeSpeaker: "advocate",
        },
        {
          id: "ch_bp_2",
          startSeconds: 780,
          deckTitle: "Advocacy blueprint",
          sectionTitle: "Advocacy roadmap priorities",
          bullets: [
            "Request 15-minute weekly boost in structured reading intervention.",
            "Document sensory regulation breaks clearly in accommodations.",
            "Establish objective quarterly fluency benchmarks in writing.",
          ],
          activeSpeaker: "advocate",
        },
        {
          id: "ch_bp_3",
          startSeconds: 1800,
          deckTitle: "Advocacy blueprint",
          sectionTitle: "Evaluation timeline",
          bullets: [
            "Send 10-day written notice confirming advocate attendance.",
            "Submit parent concerns letter 5 business days prior to Annual IEP.",
            "Prepare post-meeting Prior Written Notice checklist.",
          ],
          activeSpeaker: "director",
        },
      ],
      filmFrames: buildStandardFilmFrames(2770, "Advocacy blueprint", "Advocacy roadmap priorities", 920),
      highlights: [
        "Finalized step-by-step advocacy roadmap ahead of the May Annual IEP",
        "Mapped specific service-minute requests backed by progress data",
        "Drafted parent concerns statement for the official IEP record",
      ],
      actionItems: [
        "Send school notice confirming Waypoint advocate attendance",
        "Upload parent concerns letter for advocate review",
      ],
      notes: "Established the full advocacy blueprint and prioritized the data-backed proposals presented during the May 14 Annual IEP Meeting.",
      transcript: [
        { time: "06:10", seconds: 370, speaker: "Advocate", text: "Looking across the last three progress reports, the data clearly supports strengthening reading stamina minutes." },
        { time: "15:20", seconds: 920, speaker: "Advocate", text: "Here is our exact three-point advocacy roadmap so everyone walks into May 14 calm, prepared, and aligned." },
        { time: "32:20", seconds: 1940, speaker: "Parent", text: "Having the notice letter and timeline mapped out takes so much weight off our shoulders." },
      ],
    },
  ];
}

export function mapDbVoyageLogsToRecordings(
  dbLogs: RawDbVoyageLog[] | undefined,
  studentName?: string | null
): VoyageRecording[] {
  const defaults = buildDefaultVoyageRecordings(studentName);
  const mapped: VoyageRecording[] = [];

  if (Array.isArray(dbLogs) && dbLogs.length > 0) {
    dbLogs.forEach((log) => {
      let highlights: string[] = [];
      let actionItems: string[] = [];
      try {
        highlights = log.approvedItems ? JSON.parse(log.approvedItems) : [];
      } catch {
        highlights = [];
      }
      try {
        const parsedTasks = log.crmTaskSuggestions ? JSON.parse(log.crmTaskSuggestions) : [];
        actionItems = Array.isArray(parsedTasks)
          ? parsedTasks.map((t: { title?: string }) => t.title || "").filter(Boolean)
          : [];
      } catch {
        actionItems = [];
      }

      const transcript: VoyageTranscriptLine[] = [];
      if (log.formattedTranscript) {
        log.formattedTranscript.split("\n").forEach((line, idx) => {
          const clean = line.trim();
          if (clean.includes(": ")) {
            const seconds = idx * 45;
            transcript.push({
              time: formatVoyageTime(seconds),
              seconds,
              text: clean,
            });
          }
        });
      }

      const secondsLimit = parseDurationToSeconds(log.duration || "45:00");
      const title = (log.title || "Voyage Session Recording").trim();
      const dateObj = log.recordingDate ? new Date(log.recordingDate) : new Date();
      const formattedDate = Number.isNaN(dateObj.getTime())
        ? "Recent"
        : dateObj.toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            year: "numeric",
          });

      const primaryMomentSeconds = Math.min(Math.round(secondsLimit * 0.25), Math.max(0, secondsLimit - 10));
      const primaryMomentTitle = highlights[0] ? highlights[0].slice(0, 38) : "Key discussion";

      mapped.push({
        id: `db_${String(log.id)}`,
        title,
        date: formattedDate,
        duration: log.duration || formatVoyageTime(secondsLimit),
        secondsLimit,
        initialSeconds: primaryMomentSeconds,
        cloudflareStreamId: log.cloudflareStreamId ?? null,
        status: log.status ?? undefined,
        savedMoments: [
          {
            id: `db_sm_${String(log.id)}`,
            seconds: primaryMomentSeconds,
            timeLabel: formatVoyageTime(primaryMomentSeconds),
            title: primaryMomentTitle,
          },
        ],
        chapters: [
          {
            id: `db_ch_${String(log.id)}`,
            startSeconds: 0,
            deckTitle: title,
            sectionTitle: primaryMomentTitle,
            bullets:
              highlights.length > 0
                ? highlights.slice(0, 3)
                : [log.executiveSummary || "Meeting summary and transcript ready for review."],
            activeSpeaker: "advocate",
          },
        ],
        filmFrames: buildStandardFilmFrames(secondsLimit, title, primaryMomentTitle, primaryMomentSeconds),
        highlights: highlights.length > 0 ? highlights : ["Ready for advocate review"],
        actionItems: actionItems.length > 0 ? actionItems : ["Review session summary with your advocate"],
        notes: log.executiveSummary || "Processing meeting transcript with Waypoint AI...",
        transcript:
          transcript.length > 0
            ? transcript
            : [{ time: "0:00", seconds: 0, text: "Awaiting audio transcript processing..." }],
      });
    });
  }

  // Merge defaults cleanly without duplicating by title
  defaults.forEach((rec) => {
    if (!mapped.some((existing) => existing.title.toLowerCase() === rec.title.toLowerCase())) {
      mapped.push(rec);
    }
  });

  return mapped;
}

export function filterVoyageRecordings(
  recordings: VoyageRecording[],
  query: string
): VoyageRecording[] {
  const q = query.trim().toLowerCase();
  if (!q) return recordings;
  return recordings.filter((rec) => {
    if (rec.title.toLowerCase().includes(q)) return true;
    if (rec.date.toLowerCase().includes(q)) return true;
    if (rec.savedMoments.some((m) => m.title.toLowerCase().includes(q) || m.timeLabel.includes(q))) {
      return true;
    }
    if (rec.highlights.some((h) => h.toLowerCase().includes(q))) return true;
    if (rec.transcript.some((t) => t.text.toLowerCase().includes(q))) return true;
    return false;
  });
}

export function resolveActiveSlideChapter(
  recording: VoyageRecording,
  currentTime: number
): VoyageSlideChapter {
  const chapters = recording.chapters;
  if (!chapters.length) {
    return {
      id: "fallback",
      startSeconds: 0,
      deckTitle: recording.title,
      sectionTitle: "Meeting overview",
      bullets: recording.highlights.slice(0, 3),
      activeSpeaker: "advocate",
    };
  }
  let active = chapters[0];
  for (const ch of chapters) {
    if (currentTime >= ch.startSeconds) {
      active = ch;
    }
  }
  return active;
}

export function resolveActiveFilmFrameIndex(
  currentTime: number,
  durationSeconds: number,
  frameCount: number
): number {
  if (frameCount <= 1 || durationSeconds <= 0) return 0;
  const ratio = Math.min(1, Math.max(0, currentTime / durationSeconds));
  if (ratio >= 1) return frameCount - 1;
  return Math.min(frameCount - 1, Math.floor(ratio * frameCount));
}

/**
 * Maps current playback seconds linearly onto 0-100% across the 8-frame 35mm
 * filmstrip so the brass projector's downward gold tip aligns continuously with
 * exact playback position—including precise seeking between thumbnails.
 */
export function computeFilmstripPositionPct(
  currentTime: number,
  durationSeconds: number
): number {
  if (durationSeconds <= 0) return 0;
  const clamped = Math.min(Math.max(0, currentTime), durationSeconds);
  return (clamped / durationSeconds) * 100;
}

/**
 * Inverse linear mapping from a 0..1 horizontal scrub ratio across the filmstrip
 * back to exact recording seconds.
 */
export function secondsFromFilmstripRatio(
  ratio: number,
  durationSeconds: number
): number {
  if (durationSeconds <= 0) return 0;
  const clampedRatio = Math.min(1, Math.max(0, ratio));
  return Math.round(clampedRatio * durationSeconds);
}

export function resolveActiveSavedMoment(
  recording: VoyageRecording,
  currentTime: number
): VoyageSavedMoment | null {
  if (!recording.savedMoments.length) return null;
  let closest = recording.savedMoments[0];
  let bestDiff = Math.abs(currentTime - closest.seconds);
  for (const moment of recording.savedMoments) {
    const diff = Math.abs(currentTime - moment.seconds);
    if (diff < bestDiff) {
      closest = moment;
      bestDiff = diff;
    }
  }
  return closest;
}
